/**
 * AI 入口共用请求读取与统一错误响应（A-01 / A-03）
 *
 * 设计目标：
 *   - 所有拒绝路径都返回统一结构 { ok:false, code, message, error }，并带正确 HTTP 状态；
 *   - readJsonLimited 按「实际流读取字节数」统计请求大小，不信任 Content-Length；
 *   - 超出上限立刻 cancel 流，不把请求体缓存在内存里；
 *   - 绝不把请求原文写进日志或错误响应。
 */

export const DEFAULT_JSON_MAX_BYTES = 256 * 1024; // 纯文本请求上限 256KB

/** 统一 JSON 响应（客户端同时兼容 ok/error 两个字段名） */
export function jsonResponse(obj, status = 200, headers = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

/** 统一错误结构：{ ok:false, code, message, error } */
export function jsonError(status, code, message, headers = {}, extra = {}) {
  return jsonResponse({ ok: false, code, message, error: message, ...extra }, status, headers);
}

export class PayloadError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'PayloadError';
    this.status = status;
    this.code = code;
  }
}

export function payloadErrorResponse(err) {
  if (err instanceof PayloadError) {
    return jsonError(err.status, err.code, err.message);
  }
  return jsonError(400, 'INVALID_PAYLOAD', '请求格式不正确');
}

/** 判断是否为普通对象（非 null、非数组） */
export function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/**
 * 按流读取 JSON，限制真实字节数。
 *
 * @param {Request} request
 * @param {number} maxBytes 允许的最大请求体字节数
 * @returns {Promise<{ payload: object, rawBytes: number }>}
 * @throws {PayloadError} 413 / 400
 */
export async function readJsonLimited(request, maxBytes = DEFAULT_JSON_MAX_BYTES) {
  const limit = Number.isFinite(maxBytes) && maxBytes > 0 ? maxBytes : DEFAULT_JSON_MAX_BYTES;

  // 先看 Content-Length：明显超限直接拒绝，但最终仍以实际读取字节为准
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) {
    try { await request.body?.cancel?.(); } catch { /* 忽略 */ }
    throw new PayloadError(413, 'PAYLOAD_TOO_LARGE', `请求体过大（上限 ${Math.floor(limit / 1024)} KB）`);
  }

  let rawBytes = 0;
  const chunks = [];
  const decoder = new TextDecoder('utf-8');

  try {
    if (request.body && typeof request.body.getReader === 'function') {
      const reader = request.body.getReader();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;
          rawBytes += value.byteLength;
          if (rawBytes > limit) {
            try { await reader.cancel(); } catch { /* 忽略 */ }
            throw new PayloadError(413, 'PAYLOAD_TOO_LARGE', `请求体过大（上限 ${Math.floor(limit / 1024)} KB）`);
          }
          chunks.push(value);
        }
      } finally {
        try { reader.releaseLock(); } catch { /* 已释放 */ }
      }
    } else if (typeof request.arrayBuffer === 'function') {
      // 退化路径（非流式 Request）：按字节数组读取后再校验上限
      const buf = new Uint8Array(await request.arrayBuffer());
      rawBytes = buf.byteLength;
      if (rawBytes > limit) {
        throw new PayloadError(413, 'PAYLOAD_TOO_LARGE', `请求体过大（上限 ${Math.floor(limit / 1024)} KB）`);
      }
      chunks.push(buf);
    } else if (typeof request.json === 'function') {
      // 兼容仅有 json() 的非标准请求对象（测试/本地模拟）
      let obj;
      try { obj = await request.json(); } catch { throw new PayloadError(400, 'INVALID_JSON', '请求体不是有效的 JSON'); }
      const encoded = new TextEncoder().encode(JSON.stringify(obj ?? null));
      rawBytes = encoded.byteLength;
      if (rawBytes > limit) {
        throw new PayloadError(413, 'PAYLOAD_TOO_LARGE', `请求体过大（上限 ${Math.floor(limit / 1024)} KB）`);
      }
      if (!isPlainObject(obj)) {
        throw new PayloadError(400, 'INVALID_PAYLOAD', '请求体必须是 JSON 对象');
      }
      return { payload: obj, rawBytes };
    } else {
      throw new PayloadError(400, 'INVALID_BODY', '请求体为空');
    }
  } catch (e) {
    if (e instanceof PayloadError) throw e;
    if (request.signal && request.signal.aborted) {
      throw new PayloadError(499, 'CLIENT_ABORTED', '请求已取消');
    }
    throw new PayloadError(400, 'INVALID_BODY', '请求体读取失败');
  }

  const total = new Uint8Array(rawBytes);
  let offset = 0;
  for (const c of chunks) {
    total.set(c, offset);
    offset += c.byteLength;
  }

  let text = '';
  try {
    text = decoder.decode(total);
  } catch {
    throw new PayloadError(400, 'INVALID_ENCODING', '请求体不是有效的 UTF-8 文本');
  }
  if (!text.trim()) throw new PayloadError(400, 'INVALID_JSON', '请求体不能为空');

  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new PayloadError(400, 'INVALID_JSON', '请求体不是有效的 JSON');
  }
  if (!isPlainObject(payload)) {
    throw new PayloadError(400, 'INVALID_PAYLOAD', '请求体必须是 JSON 对象');
  }
  return { payload, rawBytes };
}
