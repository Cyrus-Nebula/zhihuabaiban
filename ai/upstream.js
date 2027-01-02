/**
 * 上游请求治理（AI-03 / 泳道 C2）—— 三个 AI 后端共用
 *
 * 目标：LLM / 生成服务的 fetch 调用统一具备
 *   1. 超时：每次尝试都有明确时限（默认 30s，可用环境变量覆盖），到点 abort；
 *   2. 取消传播：把浏览器 request.signal 接到上游 AbortController 上，用户关页/点取消
 *      时真正中止上游连接与响应体读取；
 *   3. 有限重试：只对可重试的上游状态（408/425/429/502/503/504）重试，次数上限 1~2，
 *      退避优先采用上游 Retry-After（有上限），非幂等请求（视频 create）严禁自动重放；
 *   4. 结构化错误：抛 UpstreamError，带 code（upstream_timeout / client_aborted /
 *      upstream_network / upstream_body_timeout）与建议 HTTP 状态（504 / 499 / 502），
 *      由调用方统一映射（错误码口径见 ai/upstream.js 顶部 → C-06）。
 *
 * 说明：重试只针对「已收到响应且状态可重试」的情况；连接层失败/超时直接抛出，
 * 因为再等一轮只会把用户可感知延迟翻倍（视频类请求更不能重放）。
 */

export const DEFAULT_TIMEOUT_MS = 30000;
export const DEFAULT_BODY_TIMEOUT_MS = 15000;
export const DEFAULT_MAX_BODY_CHARS = 2 * 1024 * 1024;

/** 可安全重放的上游状态码（请求级幂等时） */
export const RETRYABLE_STATUSES = [408, 425, 429, 502, 503, 504];

/** 上游错误的 code → 建议 HTTP 状态 + 面向用户的文案 */
const ERROR_TABLE = {
  upstream_timeout: { status: 504, message: 'AI 上游服务响应超时，请稍后重试' },
  upstream_body_timeout: { status: 504, message: 'AI 上游返回结果超时，请重试' },
  client_aborted: { status: 499, message: '请求已取消' },
  upstream_network: { status: 502, message: 'AI 服务连接失败，请稍后重试' },
  upstream_body_too_large: { status: 502, message: 'AI 上游返回内容异常（超长），请重试' },
};

export class UpstreamError extends Error {
  /**
   * @param {string} code 见 ERROR_TABLE
   * @param {object} [detail] { cause, upstreamStatus, retryable, retryAfterMs }
   */
  constructor(code, detail = {}) {
    const meta = ERROR_TABLE[code] || { status: 502, message: 'AI 上游请求失败，请稍后重试' };
    super(meta.message);
    this.name = 'UpstreamError';
    this.code = code;
    this.httpStatus = meta.status;
    this.retryable = !!detail.retryable;
    this.upstreamStatus = detail.upstreamStatus || 0;
    this.retryAfterMs = detail.retryAfterMs || 0;
    if (detail.cause) this.cause = detail.cause;
  }
}

/** 统一成可直接返回给前端的错误体（code 稳定，便于日志/监控聚合） */
export function upstreamErrorBody(err) {
  if (err instanceof UpstreamError) {
    return { error: err.message, code: err.code };
  }
  return { error: 'AI 上游请求失败，请稍后重试', code: 'upstream_error' };
}

export function upstreamErrorStatus(err) {
  return err instanceof UpstreamError ? err.httpStatus : 502;
}

export function isRetryableStatus(status, list = RETRYABLE_STATUSES) {
  return list.includes(Number(status));
}

/**
 * 解析 Retry-After：支持「秒数」与 HTTP 日期两种写法；非法/缺失返回 0。
 * 结果按 maxMs 截断，避免上游给出离谱等待时间把请求挂死。
 */
export function retryAfterMs(value, maxMs = 10000) {
  if (value === undefined || value === null) return 0;
  const raw = String(value).trim();
  if (!raw) return 0;
  let ms = 0;
  if (/^\d+$/.test(raw)) {
    ms = Number(raw) * 1000;
  } else {
    const at = Date.parse(raw);
    if (Number.isFinite(at)) ms = at - Date.now();
  }
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.min(ms, maxMs);
}

/** 把外部 signal（如 request.signal）接到自有 controller；返回解绑函数 */
export function linkSignal(external, controller) {
  if (!external) return () => {};
  if (external.aborted) {
    try { controller.abort(external.reason); } catch { /* 已终止 */ }
    return () => {};
  }
  const onAbort = () => { try { controller.abort(external.reason); } catch { /* 已终止 */ } };
  external.addEventListener('abort', onAbort, { once: true });
  return () => {
    try { external.removeEventListener('abort', onAbort); } catch { /* 忽略 */ }
  };
}

function backoffMs(attempt, baseDelayMs, maxDelayMs) {
  return Math.min(baseDelayMs * Math.pow(2, attempt), maxDelayMs);
}

function sleep(ms) {
  if (!(ms > 0)) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 带超时 / 取消 / 有限重试的上游 fetch。
 *
 * @param {string} url
 * @param {RequestInit} [init]
 * @param {object} [opts]
 *   timeoutMs        单次尝试（到响应头为止）的时限，0 表示不限时
 *   signal           客户端 signal（request.signal），中止时抛 client_aborted
 *   controller       复用调用方的 AbortController（流式场景需要长期持有，此时不重试）
 *   retries          可重试状态下的最大重试次数（默认 0）
 *   retryStatuses    覆盖默认可重试状态集合
 *   baseDelayMs/maxDelayMs    指数退避区间
 *   maxRetryAfterMs  上游 Retry-After 的采纳上限（默认 10000ms，重试场景建议调小）
 *   onRetry          回调 ({ attempt, status, waitMs }) 供日志
 * @returns {Promise<Response>} 任何 HTTP 状态都原样返回（状态码映射由调用方负责）
 */
export async function fetchWithTimeout(url, init = {}, opts = {}) {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal: externalSignal,
    controller: sharedController,
    retries = 0,
    retryStatuses = RETRYABLE_STATUSES,
    baseDelayMs = 400,
    maxDelayMs = 4000,
    maxRetryAfterMs = 10000,
    onRetry,
  } = opts;
  const maxAttempts = sharedController ? 1 : Math.max(1, Math.min(retries, 3) + 1);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const controller = sharedController || new AbortController();
    const unlink = sharedController ? () => {} : linkSignal(externalSignal, controller);
    let timedOut = false;
    let timer = null;
    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        try { controller.abort(new Error('upstream timeout')); } catch { /* 已终止 */ }
      }, timeoutMs);
    }

    let res;
    try {
      res = await fetch(url, { ...init, signal: controller.signal });
    } catch (e) {
      if (timer) clearTimeout(timer);
      unlink();
      if (externalSignal && externalSignal.aborted && !timedOut) {
        throw new UpstreamError('client_aborted', { cause: e, upstreamStatus: 0 });
      }
      if (timedOut) {
        throw new UpstreamError('upstream_timeout', { cause: e, retryable: false });
      }
      throw new UpstreamError('upstream_network', { cause: e, retryable: false });
    }
    if (timer) clearTimeout(timer);
    unlink();

    const canRetry = attempt + 1 < maxAttempts && isRetryableStatus(res.status, retryStatuses);
    if (!canRetry) return res;

    // 放弃本次响应体（释放连接），按 Retry-After 或指数退避等待后重放
    const wait = retryAfterMs(res.headers.get('retry-after'), maxRetryAfterMs)
      || backoffMs(attempt, baseDelayMs, maxDelayMs);
    try { await res.body?.cancel?.(); } catch { /* 忽略 */ }
    if (typeof onRetry === 'function') {
      try { onRetry({ attempt: attempt + 1, status: res.status, waitMs: wait }); } catch { /* 忽略 */ }
    }
    await sleep(wait);
  }
  /* 理论上不可达：循环内必定 return 或 throw */
  return fetch(url, { ...init, ...(externalSignal ? { signal: externalSignal } : {}) });
}

/**
 * 读取响应体文本，带独立的读取时限与客户端取消传播。
 * 与 fetchWithTimeout 的超时分开：超时管「多久没响应头」，这里管「响应体多久没收完」。
 *
 * @param {Response} res
 * @param {object} [opts] { timeoutMs, signal, maxChars }
 * @returns {Promise<string>}
 */
export async function readBodyText(res, opts = {}) {
  const {
    timeoutMs = DEFAULT_BODY_TIMEOUT_MS,
    signal: externalSignal,
    maxChars = DEFAULT_MAX_BODY_CHARS,
  } = opts;
  if (!res) return '';
  if (!res.body || typeof res.body.getReader !== 'function') {
    try {
      return await res.text();
    } catch (e) {
      if (externalSignal && externalSignal.aborted) throw new UpstreamError('client_aborted', { cause: e });
      throw new UpstreamError('upstream_network', { cause: e });
    }
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let out = '';
  let timer = null;
  let onAbort = null;
  // 超时 / 取消都以“竞速失败”的方式打断 reader.read()，随后 cancel 释放上游连接
  const guard = new Promise((_, reject) => {
    if (timeoutMs > 0) {
      timer = setTimeout(() => reject(new UpstreamError('upstream_body_timeout', { retryable: false })), timeoutMs);
    }
    if (externalSignal) {
      if (externalSignal.aborted) reject(new UpstreamError('client_aborted'));
      else {
        onAbort = () => reject(new UpstreamError('client_aborted'));
        externalSignal.addEventListener('abort', onAbort, { once: true });
      }
    }
  });
  guard.catch(() => { /* 避免未处理的 rejection；真正的错误在下面 race 中抛出 */ });

  try {
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), guard]);
      if (done) break;
      out += decoder.decode(value, { stream: true });
      if (out.length > maxChars) {
        throw new UpstreamError('upstream_body_too_large', { retryable: false });
      }
    }
    out += decoder.decode();
    return out;
  } catch (e) {
    try { await reader.cancel(); } catch { /* 已关闭 */ }
    if (e instanceof UpstreamError) throw e;
    if (externalSignal && externalSignal.aborted) throw new UpstreamError('client_aborted', { cause: e });
    throw new UpstreamError('upstream_network', { cause: e });
  } finally {
    if (timer) clearTimeout(timer);
    if (onAbort && externalSignal) {
      try { externalSignal.removeEventListener('abort', onAbort); } catch { /* 忽略 */ }
    }
  }
}

/** 从环境变量读超时配置（毫秒）；非法或未配则用默认值 */
export function timeoutFromEnv(value, fallback = DEFAULT_TIMEOUT_MS) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 120000) : fallback;
}
