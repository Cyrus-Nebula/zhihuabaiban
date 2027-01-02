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

/* ============================================================================
 * A-03 / SEC-03 字段级校验：三接口统一请求边界
 * ========================================================================== */

export const MAX_TEXT_REQUEST_BYTES = 256 * 1024;
export const MAX_IMAGE_DECODED_BYTES = 5 * 1024 * 1024;
export const MAX_BOARD_MESSAGE_CHARS = 8000;
export const MAX_BOARD_CONTEXT_CHARS = 8000;
export const MAX_HISTORY_ITEMS = 20;
export const MAX_HISTORY_ITEM_CHARS = 4000;
export const MAX_RUN_INPUT_CHARS = 20000;
export const MAX_RUN_INPUT_ITEMS = 100;
export const MAX_RUN_INSTRUCTIONS_CHARS = 4000;
export const MAX_RUN_ARGUMENTS_CHARS = 16000;
export const MAX_RUN_OUTPUT_CHARS = 16000;
export const MAX_MODEL_CHARS = 64;
export const MAX_JSON_DEPTH = 8;
export const MAX_GENERATE_PROMPT_CHARS = 2000;

const IMAGE_MIME_WHITELIST = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_RUN_ITEM_TYPES = new Set([
  'message', 'function_call', 'function_call_output', 'reasoning', 'image_generation_call',
]);
const ALLOWED_RUN_ROLES = new Set(['user', 'assistant', 'system']);
const ALLOWED_PART_TYPES = new Set(['text', 'input_text', 'image_url', 'input_image']);

function fail(status, code, message) {
  throw new PayloadError(status, code, message);
}

export function assertMaxDepth(value, maxDepth = MAX_JSON_DEPTH) {
  const stack = [{ v: value, d: 0 }];
  let seen = 0;
  while (stack.length) {
    const { v, d } = stack.pop();
    if (++seen > 5000) fail(400, 'PAYLOAD_TOO_COMPLEX', '请求结构过于复杂');
    if (v && typeof v === 'object') {
      if (d >= maxDepth) fail(400, 'DEPTH_EXCEEDED', '请求嵌套层级过深');
      const vals = Array.isArray(v) ? v : Object.values(v);
      for (const child of vals) {
        if (child && typeof child === 'object') stack.push({ v: child, d: d + 1 });
      }
    }
  }
}

/**
 * 校验图片 dataURL：仅允许 JPEG / PNG / WebP 的 base64 dataURL，
 * 拒绝 SVG、未知 MIME、空内容、非法 base64 与超过 5MB（解码后）的图片。
 */
export function validateDataUrlImage(value, field = 'image') {
  if (typeof value !== 'string' || !value) fail(400, 'INVALID_IMAGE', `${field} 必须是非空 dataURL 字符串`);
  if (value.length > 8 * 1024 * 1024) fail(413, 'PAYLOAD_TOO_LARGE', `${field} 过大（上限 5MB）`);
  const m = /^data:image\/([a-z0-9.+-]+);base64,([\s\S]*)$/i.exec(value);
  if (!m) fail(400, 'INVALID_IMAGE', `${field} 只支持 data:image/(jpeg|png|webp);base64,... 格式`);
  const mimeRaw = m[1].toLowerCase();
  const mime = mimeRaw === 'jpg' ? 'image/jpeg' : `image/${mimeRaw}`;
  if (!IMAGE_MIME_WHITELIST.has(mime)) {
    fail(400, 'UNSUPPORTED_IMAGE_TYPE', `${field} 仅支持 JPEG/PNG/WebP，拒绝 ${mimeRaw}`);
  }
  const body = m[2].replace(/\s+/g, '');
  if (!body) fail(400, 'INVALID_IMAGE', `${field} 内容为空`);
  if (body.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) {
    fail(400, 'INVALID_IMAGE', `${field} 不是有效的 base64 数据`);
  }
  const pad = body.endsWith('==') ? 2 : (body.endsWith('=') ? 1 : 0);
  const decodedBytes = Math.floor(body.length * 3 / 4) - pad;
  if (decodedBytes <= 0) fail(400, 'INVALID_IMAGE', `${field} 内容为空`);
  if (decodedBytes > MAX_IMAGE_DECODED_BYTES) {
    fail(413, 'IMAGE_TOO_LARGE', `${field} 解码后超过 5MB 上限`);
  }
  return { mime, bytes: decodedBytes };
}

function isHttpUrl(s) {
  return typeof s === 'string' && /^https?:\/\/[^\s]+$/i.test(s) && s.length <= 2048;
}

function validateImageRef(ref, field) {
  if (typeof ref === 'string') {
    if (/^data:/i.test(ref)) return validateDataUrlImage(ref, field);
    if (isHttpUrl(ref)) return { url: ref };
    fail(400, 'INVALID_IMAGE', `${field} 只支持受支持的 dataURL 或 http(s) 地址`);
  }
  if (isPlainObject(ref) && typeof ref.url === 'string') {
    return validateImageRef(ref.url, field);
  }
  fail(400, 'INVALID_IMAGE', `${field} 格式不正确`);
  return null;
}

function validateRunContent(content, field, ctx) {
  if (typeof content === 'string') {
    if (content.length > MAX_RUN_INPUT_CHARS) fail(400, 'FIELD_TOO_LONG', `${field} 过长（上限 ${MAX_RUN_INPUT_CHARS} 字）`);
    return;
  }
  if (!Array.isArray(content)) fail(400, 'INVALID_FIELD', `${field} 必须是字符串或数组`);
  if (content.length > 10) fail(400, 'TOO_MANY_ITEMS', `${field} 分片过多（上限 10）`);
  for (const part of content) {
    if (!isPlainObject(part)) fail(400, 'INVALID_FIELD', `${field} 分片必须是对象`);
    const type = part.type;
    if (type !== undefined && !ALLOWED_PART_TYPES.has(type)) {
      fail(400, 'INVALID_FIELD', `${field} 含不支持的 part 类型`);
    }
    if (type === 'text' || type === 'input_text' || type === undefined) {
      if (part.text !== undefined && typeof part.text !== 'string') fail(400, 'INVALID_FIELD', `${field}.text 必须是字符串`);
      if (typeof part.text === 'string' && part.text.length > MAX_RUN_INPUT_CHARS) {
        fail(400, 'FIELD_TOO_LONG', `${field}.text 过长`);
      }
    }
    if (type === 'image_url' || type === 'input_image') {
      const ref = type === 'input_image' ? (part.image_url !== undefined ? part.image_url : part.url) : part.image_url;
      validateImageRef(ref, field + '.image_url');
      ctx.hasImage = true;
    }
  }
}

/** 校验 /api/ai/run 请求体（OpenAI Responses 风格） */
export function validateRunPayload(payload, rawBytes = 0) {
  assertMaxDepth(payload, MAX_JSON_DEPTH);
  if (payload.model !== undefined && payload.model !== null) {
    if (typeof payload.model !== 'string' || payload.model.length > MAX_MODEL_CHARS) {
      fail(400, 'INVALID_FIELD', `model 必须是长度不超过 ${MAX_MODEL_CHARS} 的字符串`);
    }
  }
  if (payload.instructions !== undefined && payload.instructions !== null) {
    if (typeof payload.instructions !== 'string' || payload.instructions.length > MAX_RUN_INSTRUCTIONS_CHARS) {
      fail(400, 'FIELD_TOO_LONG', `instructions 过长（上限 ${MAX_RUN_INSTRUCTIONS_CHARS} 字）`);
    }
  }
  const input = payload.input;
  const ctx = { hasImage: false };
  if (typeof input === 'string') {
    if (!input.trim()) fail(400, 'INVALID_FIELD', 'input 不能为空');
    if (input.length > MAX_RUN_INPUT_CHARS) fail(400, 'FIELD_TOO_LONG', `input 过长（上限 ${MAX_RUN_INPUT_CHARS} 字）`);
  } else if (Array.isArray(input)) {
    if (input.length === 0) fail(400, 'INVALID_FIELD', 'input 不能为空数组');
    if (input.length > MAX_RUN_INPUT_ITEMS) fail(400, 'TOO_MANY_ITEMS', `input 条目过多（上限 ${MAX_RUN_INPUT_ITEMS}）`);
    for (let i = 0; i < input.length; i++) {
      const item = input[i];
      const f = `input[${i}]`;
      if (!isPlainObject(item)) fail(400, 'INVALID_FIELD', `${f} 必须是对象`);
      if (item.type !== undefined) {
        if (typeof item.type !== 'string' || !ALLOWED_RUN_ITEM_TYPES.has(item.type)) {
          fail(400, 'INVALID_FIELD', `${f}.type 不支持`);
        }
      }
      if (item.role !== undefined && !ALLOWED_RUN_ROLES.has(item.role)) {
        fail(400, 'INVALID_FIELD', `${f}.role 不支持`);
      }
      if (item.type === 'function_call') {
        if (item.name !== undefined && (typeof item.name !== 'string' || item.name.length > 64)) {
          fail(400, 'INVALID_FIELD', `${f}.name 不合法`);
        }
        if (item.arguments !== undefined && (typeof item.arguments !== 'string' || item.arguments.length > MAX_RUN_ARGUMENTS_CHARS)) {
          fail(400, 'FIELD_TOO_LONG', `${f}.arguments 过长`);
        }
        if (item.call_id !== undefined && (typeof item.call_id !== 'string' || item.call_id.length > 128)) {
          fail(400, 'INVALID_FIELD', `${f}.call_id 不合法`);
        }
      } else if (item.type === 'function_call_output') {
        const out = item.output;
        if (out !== undefined && out !== null) {
          if (typeof out !== 'string' && typeof out !== 'number') fail(400, 'INVALID_FIELD', `${f}.output 类型不合法`);
          if (String(out).length > MAX_RUN_OUTPUT_CHARS) fail(400, 'FIELD_TOO_LONG', `${f}.output 过长`);
        }
      } else if (item.content !== undefined) {
        validateRunContent(item.content, `${f}.content`, ctx);
      }
    }
  } else {
    fail(400, 'INVALID_FIELD', 'input 必须是字符串或消息数组');
  }
  if (!ctx.hasImage && rawBytes > MAX_TEXT_REQUEST_BYTES) {
    fail(413, 'PAYLOAD_TOO_LARGE', `纯文本请求体上限 ${Math.floor(MAX_TEXT_REQUEST_BYTES / 1024)} KB`);
  }
  return payload;
}

/** 校验 /api/ai/board 请求体 */
export function validateBoardPayload(payload, rawBytes = 0) {
  assertMaxDepth(payload, MAX_JSON_DEPTH);
  if (payload.model !== undefined && payload.model !== null) {
    if (typeof payload.model !== 'string' || payload.model.length > MAX_MODEL_CHARS) {
      fail(400, 'INVALID_FIELD', `model 必须是长度不超过 ${MAX_MODEL_CHARS} 的字符串`);
    }
  }
  if (payload.mode !== undefined && payload.mode !== null && payload.mode !== '2d' && payload.mode !== '3d') {
    fail(400, 'INVALID_FIELD', 'mode 只能是 2d 或 3d');
  }
  if (payload.detect3d !== undefined && typeof payload.detect3d !== 'boolean') {
    fail(400, 'INVALID_FIELD', 'detect3d 必须是布尔值');
  }
  let hasImage = false;
  if (payload.image !== undefined && payload.image !== null && payload.image !== '') {
    if (typeof payload.image !== 'string') fail(400, 'INVALID_IMAGE', 'image 必须是 dataURL 字符串');
    validateDataUrlImage(payload.image, 'image');
    hasImage = true;
  }
  let message = '';
  if (payload.message !== undefined && payload.message !== null) {
    if (typeof payload.message !== 'string') fail(400, 'INVALID_FIELD', 'message 必须是字符串');
    if (payload.message.length > MAX_BOARD_MESSAGE_CHARS) {
      fail(400, 'FIELD_TOO_LONG', `message 过长（上限 ${MAX_BOARD_MESSAGE_CHARS} 字）`);
    }
    message = payload.message.trim();
  }
  if (!message && !hasImage) fail(400, 'INVALID_FIELD', 'message 不能为空');
  if (payload.context !== undefined && payload.context !== null) {
    if (typeof payload.context !== 'string') fail(400, 'INVALID_FIELD', 'context 必须是字符串');
    if (payload.context.length > MAX_BOARD_CONTEXT_CHARS) {
      fail(400, 'FIELD_TOO_LONG', `context 过长（上限 ${MAX_BOARD_CONTEXT_CHARS} 字）`);
    }
  }
  if (payload.history !== undefined && payload.history !== null) {
    if (!Array.isArray(payload.history)) fail(400, 'INVALID_FIELD', 'history 必须是数组');
    if (payload.history.length > MAX_HISTORY_ITEMS) {
      fail(400, 'TOO_MANY_ITEMS', `history 条数过多（上限 ${MAX_HISTORY_ITEMS}）`);
    }
    for (let i = 0; i < payload.history.length; i++) {
      const h = payload.history[i];
      const f = `history[${i}]`;
      if (!isPlainObject(h)) fail(400, 'INVALID_FIELD', `${f} 必须是对象`);
      if (h.role !== 'user' && h.role !== 'assistant') fail(400, 'INVALID_FIELD', `${f}.role 只能是 user 或 assistant`);
      if (typeof h.content === 'string') {
        if (h.content.length > MAX_HISTORY_ITEM_CHARS) fail(400, 'FIELD_TOO_LONG', `${f}.content 过长（上限 ${MAX_HISTORY_ITEM_CHARS} 字）`);
      } else if (Array.isArray(h.content)) {
        if (h.content.length > 10) fail(400, 'TOO_MANY_ITEMS', `${f}.content 分片过多`);
        for (const part of h.content) {
          if (!isPlainObject(part)) fail(400, 'INVALID_FIELD', `${f}.content 分片必须是对象`);
          if (part.type !== 'text' && part.type !== 'input_text') {
            fail(400, 'INVALID_FIELD', `${f}.content 仅允许文本分片`);
          }
          if (part.text !== undefined && typeof part.text !== 'string') fail(400, 'INVALID_FIELD', `${f}.content.text 必须是字符串`);
          if (typeof part.text === 'string' && part.text.length > MAX_HISTORY_ITEM_CHARS) {
            fail(400, 'FIELD_TOO_LONG', `${f}.content.text 过长`);
          }
        }
      } else {
        fail(400, 'INVALID_FIELD', `${f}.content 必须是字符串或数组`);
      }
    }
  }
  if (!hasImage && rawBytes > MAX_TEXT_REQUEST_BYTES) {
    fail(413, 'PAYLOAD_TOO_LARGE', `纯文本请求体上限 ${Math.floor(MAX_TEXT_REQUEST_BYTES / 1024)} KB`);
  }
  return payload;
}

/** 校验 /api/ai/generate 请求体 */
export function validateGeneratePayload(payload) {
  assertMaxDepth(payload, MAX_JSON_DEPTH);
  if (payload.action !== undefined && payload.action !== null && payload.action !== 'create' && payload.action !== 'query') {
    fail(400, 'INVALID_FIELD', 'action 只能是 create 或 query');
  }
  const action = payload.action === 'query' ? 'query' : 'create';
  if (payload.model !== undefined && payload.model !== null) {
    if (typeof payload.model !== 'string' || payload.model.length > MAX_MODEL_CHARS) {
      fail(400, 'INVALID_FIELD', `model 必须是长度不超过 ${MAX_MODEL_CHARS} 的字符串`);
    }
  }
  if (payload.prompt !== undefined && payload.prompt !== null) {
    if (typeof payload.prompt !== 'string') fail(400, 'INVALID_FIELD', 'prompt 必须是字符串');
    if (payload.prompt.length > MAX_GENERATE_PROMPT_CHARS) {
      fail(400, 'FIELD_TOO_LONG', `prompt 过长（上限 ${MAX_GENERATE_PROMPT_CHARS} 字）`);
    }
  }
  if (action === 'create' && !String(payload.prompt || '').trim()) {
    fail(400, 'INVALID_FIELD', 'prompt 不能为空');
  }
  if (payload.size !== undefined && payload.size !== null && payload.size !== '') {
    if (typeof payload.size !== 'string' || payload.size.length > 16 || !/^\d{2,4}x\d{2,4}$/.test(payload.size)) {
      fail(400, 'INVALID_FIELD', 'size 格式不正确（示例 1024x1024）');
    }
  }
  if (payload.taskId !== undefined && payload.taskId !== null) {
    if (typeof payload.taskId !== 'string' || payload.taskId.length > 200) {
      fail(400, 'INVALID_FIELD', 'taskId 必须是长度不超过 200 的字符串');
    }
  }
  if (action === 'query' && !String(payload.taskId || '').trim()) {
    fail(400, 'INVALID_FIELD', 'taskId 不能为空');
  }
  if (payload.idempotencyKey !== undefined && payload.idempotencyKey !== null) {
    if (typeof payload.idempotencyKey !== 'string' || payload.idempotencyKey.length > 128) {
      fail(400, 'INVALID_FIELD', 'idempotencyKey 必须是长度不超过 128 的字符串');
    }
  }
  return payload;
}

/** run 请求是否包含图片分片（用于按图片请求类型计配额） */
export function runPayloadHasImage(payload) {
  const input = payload && payload.input;
  if (!Array.isArray(input)) return false;
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    if (!Array.isArray(item.content)) continue;
    for (const part of item.content) {
      if (part && typeof part === 'object' && (part.type === 'image_url' || part.type === 'input_image')) return true;
    }
  }
  return false;
}
