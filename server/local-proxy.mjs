/**
 * 本地 AI 代理（零依赖，Node.js 18+）——当前 LLM 版
 *
 * 运行：
 *   LLM_API_KEY=你的key node server/local-proxy.mjs
 * 可选：LLM_BASE_URL / GENERATION_BASE_URL / LLM_MODEL / PORT（默认 8787）
 *      ALLOWED_ORIGINS（CORS 白名单，逗号分隔，默认 http://localhost:8000,http://127.0.0.1:8000）
 *      PROXY_BODY_TIMEOUT_MS（读取请求体超时，默认 30000）
 *      PROXY_TOTAL_TIMEOUT_MS（单请求总处理超时，默认 120000）
 *
 * 安全边界（A-02 / SEC-02）：
 *   - 只监听 loopback 127.0.0.1，局域网其他设备无法访问
 *   - CORS 使用白名单（默认仅本地静态服务 8000 端口），带 Origin 但不在白名单的请求一律 403（含 OPTIONS）
 *   - 请求体按路由设上限：普通 JSON 1 MB，可能携带图片 dataURL 的 /api/ai/run、/api/ai/board 8 MB，超限 413
 *   - 仅接受 POST + Content-Type: application/json
 *   - 读取超时 408、总处理超时 504；客户端断开时中止上游 fetch
 *   - 错误只记录在本地日志，响应体不返回堆栈或内部异常信息
 *
 * 当前 LLM 示例：
 *   智谱 GLM-4.7-Flash（默认，普惠，200K 上下文）:
 *     LLM_API_KEY=xxx node server/local-proxy.mjs
 *   Google Gemini（当前档位）:
 *     LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/ \
 *     LLM_MODEL=gemini-2.5-flash LLM_API_KEY=xxx node server/local-proxy.mjs
 *   生成模型（CogView / CogVideoX）另配前缀：
 *     GENERATION_BASE_URL=https://open.bigmodel.cn/api/paas/v4
 *
 * 前端（画板页/编辑器顶栏）还能在请求里带 model 覆盖（白名单见 ai/models.js）。
 * 对话模型 6 款：glm-4.7-flash / glm-4.5-flash / glm-4-flash-250414 /
 * glm-4.6v-flash / glm-4.1v-thinking-flash / glm-4v-flash，
 * 其中带 V 的 3 款支持图片输入；生成模型 2 款：cogview-3-flash / cogvideox-flash。
 * 全部智谱普惠当前档位，一个 Key 通用。
 *
 * 静态页另起一个端口：
 *   python3 -m http.server 8000
 * 浏览器打开 http://localhost:8000
 * js/config.js 的三个端点可指向 http://127.0.0.1:8787/...
 */
import http from 'node:http';
import { once } from 'node:events';
import { handleAiRun } from '../ai/ai-backend.js';
import { handleBoardAi } from '../ai/board-backend.js';
import { handleGenerate } from '../ai/generate-backend.js';

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT || 8787);

// CORS 白名单：只允许预期的本地静态服务来源，不再使用 '*'
const DEFAULT_ALLOWED_ORIGINS = ['http://localhost:8000', 'http://127.0.0.1:8000'];
const ALLOWED_ORIGINS = new Set(
  String(process.env.ALLOWED_ORIGINS || DEFAULT_ALLOWED_ORIGINS.join(','))
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean)
);

// 请求体上限：普通 JSON 1 MB；可能携带图片 dataURL 的接口 8 MB
const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;
const IMAGE_MAX_BODY_BYTES = 8 * 1024 * 1024;
const ROUTE_MAX_BODY_BYTES = {
  '/api/ai/run': IMAGE_MAX_BODY_BYTES,
  '/api/ai/board': IMAGE_MAX_BODY_BYTES,
};
const bodyLimitFor = (pathname) => ROUTE_MAX_BODY_BYTES[pathname] || DEFAULT_MAX_BODY_BYTES;

const BODY_TIMEOUT_MS = Number(process.env.PROXY_BODY_TIMEOUT_MS || 30000);
const TOTAL_TIMEOUT_MS = Number(process.env.PROXY_TOTAL_TIMEOUT_MS || 120000);

if (!process.env.LLM_API_KEY) {
  console.warn('[local-proxy] 未设置 LLM_API_KEY，AI 功能不可用。');
  console.warn('[local-proxy] 用法：LLM_API_KEY=你的key node server/local-proxy.mjs');
}

// 路由表：run = 路线A（SDK编辑器，SSE流）；board = 路线B（自建画板，JSON）；
// generate = 生成模型（文生图 / 文生视频，JSON）
const ROUTES = {
  '/api/ai/run': handleAiRun,
  '/api/ai/board': handleBoardAi,
  '/api/ai/generate': handleGenerate,
};

class ProxyError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

function corsHeaders(origin) {
  const headers = { Vary: 'Origin' };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Access-Control-Max-Age'] = '600';
  }
  return headers;
}

function sendJson(res, status, payload, extra = {}) {
  if (res.writableEnded || res.destroyed) return;
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(body.length),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extra,
  });
  res.end(body);
}

/** 带上限读取请求体：Content-Length 仅作快速拒绝，真实字节以流计数为准，超限立即停止读取 */
function readBody(req, limit, timeoutMs) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > limit) {
      reject(new ProxyError('PAYLOAD_TOO_LARGE', 413));
      return;
    }
    const chunks = [];
    let total = 0;
    let settled = false;
    const cleanup = () => {
      clearTimeout(timer);
      req.removeListener('data', onData);
      req.removeListener('end', onEnd);
      req.removeListener('error', onError);
      req.removeListener('aborted', onAborted);
    };
    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      req.pause();
      reject(err);
    };
    const onData = (chunk) => {
      total += chunk.length;
      if (total > limit) {
        fail(new ProxyError('PAYLOAD_TOO_LARGE', 413));
        return;
      }
      chunks.push(chunk);
    };
    const onEnd = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(Buffer.concat(chunks));
    };
    const onError = () => fail(new ProxyError('BAD_REQUEST', 400));
    const onAborted = () => fail(new ProxyError('CLIENT_ABORTED', 499));
    const timer = setTimeout(() => fail(new ProxyError('BODY_TIMEOUT', 408)), timeoutMs);
    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
    req.on('aborted', onAborted);
  });
}

function errorResponse(res, err, extraHeaders = {}) {
  if (res.writableEnded || res.destroyed) return;
  if (err instanceof ProxyError) {
    const map = {
      PAYLOAD_TOO_LARGE: 'request body too large',
      BAD_REQUEST: 'bad request',
      CLIENT_ABORTED: 'client closed request',
      BODY_TIMEOUT: 'request body read timeout',
      TOTAL_TIMEOUT: 'gateway timeout',
    };
    const status = err.status;
    sendJson(
      res,
      status,
      { ok: false, code: err.code, error: map[err.code] || 'request failed' },
      { ...extraHeaders, ...(status === 413 ? { Connection: 'close' } : {}) }
    );
    return;
  }
  // 未预期的内部错误：只在本机日志打印完整异常，响应不泄露堆栈或异常原文
  console.error('[local-proxy] 处理失败:', (err && err.stack) || err);
  sendJson(res, 500, { ok: false, code: 'PROXY_ERROR', error: 'internal proxy error' }, extraHeaders);
}

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://${HOST}:${PORT}`);
  } catch (_) {
    sendJson(res, 400, { ok: false, code: 'BAD_REQUEST', error: 'bad request url' });
    return;
  }

  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const originAllowed = Boolean(originHeader) && ALLOWED_ORIGINS.has(originHeader);
  const cors = corsHeaders(originAllowed ? originHeader : null);

  // Origin 校验：浏览器带 Origin 时必须命中白名单，否则 403（不返回任何 CORS 头）
  if (originHeader && !originAllowed) {
    console.warn(`[local-proxy] 拒绝非白名单 Origin: ${originHeader}`);
    sendJson(res, 403, { ok: false, code: 'FORBIDDEN_ORIGIN', error: 'origin not allowed' });
    return;
  }

  if (req.method === 'OPTIONS') {
    // 预检同样要求 Origin 在白名单内（无 Origin 的 OPTIONS 也拒绝）
    if (!originAllowed) {
      sendJson(res, 403, { ok: false, code: 'FORBIDDEN_ORIGIN', error: 'origin not allowed' });
      return;
    }
    res.writeHead(204, cors);
    res.end();
    return;
  }

  const handler = ROUTES[url.pathname];
  if (!handler) {
    sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: 'not found, use POST /api/ai/run / /api/ai/board / /api/ai/generate' }, cors);
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', error: 'use POST' }, { ...cors, Allow: 'POST, OPTIONS' });
    return;
  }

  const contentType = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    sendJson(res, 415, { ok: false, code: 'UNSUPPORTED_MEDIA_TYPE', error: 'Content-Type must be application/json' }, cors);
    return;
  }

  const ac = new AbortController();
  let clientGone = false;
  let totalTimer = null;
  const onResClose = () => {
    if (!res.writableEnded) {
      clientGone = true;
      ac.abort();
    }
  };
  res.on('close', onResClose);

  try {
    const body = await readBody(req, bodyLimitFor(url.pathname), BODY_TIMEOUT_MS);

    totalTimer = setTimeout(() => {
      if (!res.headersSent) {
        sendJson(res, 504, { ok: false, code: 'TOTAL_TIMEOUT', error: 'gateway timeout' }, cors);
      }
      ac.abort();
      if (!res.writableEnded) res.end();
    }, TOTAL_TIMEOUT_MS);

    // 收集好的 body 转成 Web Request，复用同一核心（携带 abort 信号，客户端断开可中止上游）
    const request = new Request(`http://${HOST}:${PORT}${url.pathname}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: ac.signal,
    });
    const response = await handler(request, process.env, {});
    if (clientGone) return;

    res.writeHead(response.status, {
      'Content-Type': response.headers.get('Content-Type') || 'text/event-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      ...cors,
    });
    if (response.body) {
      const reader = response.body.getReader();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (clientGone) { try { await reader.cancel(); } catch (_) {} break; }
          if (!res.write(Buffer.from(value))) {
            await once(res, 'drain');
          }
        }
      } finally {
        try { reader.releaseLock(); } catch (_) {}
      }
    }
    if (!res.writableEnded) res.end();
  } catch (e) {
    if (clientGone || (e && e.code === 'CLIENT_ABORTED')) return;
    errorResponse(res, e, cors);
  } finally {
    if (totalTimer) clearTimeout(totalTimer);
    res.removeListener('close', onResClose);
  }
});

server.requestTimeout = BODY_TIMEOUT_MS + 5000;
server.headersTimeout = 15000;
server.keepAliveTimeout = 5000;

server.listen(PORT, HOST, () => {
  console.log(`[local-proxy] 普惠 AI 代理已启动（仅监听 loopback）: http://${HOST}:${PORT}`);
  console.log(`[local-proxy] 监听地址: ${HOST}:${PORT}（不对外网/局域网开放）`);
  console.log(`[local-proxy] CORS 白名单: ${Array.from(ALLOWED_ORIGINS).join(', ') || '(空)'}`);
  console.log(`[local-proxy] 请求体上限: 普通 ${DEFAULT_MAX_BODY_BYTES} 字节，/api/ai/run、/api/ai/board ${IMAGE_MAX_BODY_BYTES} 字节`);
  console.log(`[local-proxy] 超时: 请求体读取 ${BODY_TIMEOUT_MS}ms，总处理 ${TOTAL_TIMEOUT_MS}ms`);
  console.log(`[local-proxy] 路线A(SDK编辑器): POST /api/ai/run`);
  console.log(`[local-proxy] 路线B(自建画板):  POST /api/ai/board`);
  console.log(`[local-proxy] 生成模型(文生图/视频): POST /api/ai/generate`);
});
