/**
 * AI Functions 入口统一闸门（A-01 / SEC-01，A-03 在其上挂字段校验）
 *
 * 顺序：鉴权（Supabase /auth/v1/user）→ 限流读取请求体 → （字段校验）→ 配额/熔断 → 放行。
 * 任一步失败即返回统一错误结构；未配置 Supabase 环境变量时全部 fail-closed。
 */
import { authenticateRequest } from './auth.js';
import {
  readJsonLimited, PayloadError, payloadErrorResponse, jsonError,
} from './request.js';
import {
  consumeAiQuota, resolveLimits, clientIp, hashId, makeRequestId, logAiEvent,
} from './limits.js';

/** 纯文本请求上限 */
export const MAX_TEXT_REQUEST_BYTES = 256 * 1024;
/** 带图片（base64 dataURL）请求上限约 8MB（解码前 base64 比原图大约 4/3，图片本体另限 5MB） */
export const MAX_IMAGE_REQUEST_BYTES = 8 * 1024 * 1024;
/** 生成接口请求上限 */
export const MAX_GENERATE_REQUEST_BYTES = 64 * 1024;

/**
 * @param {Request} request
 * @param {object} env
 * @param {object} opts
 *   endpoint   'run' | 'board' | 'generate'
 *   maxBytes   读取上限
 *   validate   (payload, rawBytes) => void，失败抛 PayloadError
 *   kindOf     (payload) => { kind: 'chat2d'|'chat3d'|'image'|'video', chargeUser?: boolean }
 * @returns {Promise<{ok:true, ctx:object} | {ok:false, response:Response}>}
 */
export async function gateAiRequest(request, env, opts = {}) {
  const start = Date.now();
  const requestId = makeRequestId();
  const endpoint = opts.endpoint || 'ai';
  const ipHash = hashId(clientIp(request));

  const auth = await authenticateRequest(request, env);
  if (!auth.ok) {
    logAiEvent({
      requestId, endpoint, ipHash, status: auth.response.status, durationMs: Date.now() - start,
    });
    return { ok: false, response: auth.response };
  }

  let parsed;
  try {
    parsed = await readJsonLimited(request, opts.maxBytes || MAX_TEXT_REQUEST_BYTES);
    if (typeof opts.validate === 'function') {
      opts.validate(parsed.payload, parsed.rawBytes);
    }
  } catch (e) {
    const err = e instanceof PayloadError
      ? e
      : new PayloadError(400, 'INVALID_PAYLOAD', '请求格式不正确');
    const response = payloadErrorResponse(err);
    logAiEvent({
      requestId, endpoint, ipHash, userIdHash: hashId(auth.userId), status: response.status, durationMs: Date.now() - start,
    });
    return { ok: false, response };
  }

  let spec;
  try {
    spec = (typeof opts.kindOf === 'function' ? opts.kindOf(parsed.payload) : null) || { kind: 'chat2d' };
  } catch {
    spec = { kind: 'chat2d' };
  }
  const kind = spec.kind || 'chat2d';
  const model = typeof parsed.payload.model === 'string' ? parsed.payload.model.slice(0, 64) : '';

  const limits = resolveLimits(env);
  const quota = await consumeAiQuota(env, {
    userId: auth.userId,
    ipHash,
    kind,
    chargeUser: spec.chargeUser !== false,
    limits,
    requestId,
  });
  if (!quota.ok) {
    logAiEvent({
      requestId, endpoint, kind, model, ipHash,
      userIdHash: hashId(auth.userId), status: quota.response.status, durationMs: Date.now() - start,
    });
    return { ok: false, response: quota.response };
  }

  return {
    ok: true,
    ctx: {
      requestId,
      endpoint,
      kind,
      model,
      userId: auth.userId,
      userIdHash: hashId(auth.userId),
      ipHash,
      payload: parsed.payload,
      rawBytes: parsed.rawBytes,
      startedAt: start,
    },
  };
}

/** 入口处理完成后补一条脱敏审计日志（只含白名单字段） */
export function logAiResult(ctx, response, start) {
  if (!ctx) return;
  logAiEvent({
    requestId: ctx.requestId,
    endpoint: ctx.endpoint,
    kind: ctx.kind,
    model: ctx.model,
    userIdHash: ctx.userIdHash || (ctx.userId ? hashId(ctx.userId) : ''),
    ipHash: ctx.ipHash,
    status: response ? response.status : 0,
    durationMs: Date.now() - (start || ctx.startedAt || Date.now()),
  });
}

/** 供入口遇到非预期异常时统一兜底（不泄露内部堆栈/请求原文） */
export function internalErrorResponse(requestId = '') {
  return jsonError(500, 'INTERNAL_ERROR', '服务暂时不可用，请稍后重试', {}, requestId ? { requestId } : {});
}
