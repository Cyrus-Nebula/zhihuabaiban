/**
 * AI 接口配额 / IP 限流 / 全局熔断 / 视频任务归属（A-01 / SEC-01）
 *
 * 存储：Supabase 表 + 原子 RPC（见 supabase/setup.sql 第 7 节，RLS 开启且不向
 * anon/authenticated 开放任何策略，只允许 service_role 调用）。
 *
 * 调用 Supabase 的硬规则：
 *   - 新版 service key 形如 sb_secret_...（不是 JWT），只能放 apikey 请求头；
 *   - 绝不把该 key 放进 Authorization: Bearer（会 401 且泄露到日志/网关）。
 *
 * 默认策略（均可被环境变量覆盖）：
 *   - 登录用户每日：2D 对话 100 / 3D 对话 100 / 图片 20 / 视频 5
 *   - 单 IP 每分钟 20 次
 *   - 全站每日 2000 次熔断
 */
import { fetchWithTimeout } from '../upstream.js';
import { jsonError, PayloadError } from './request.js';
import { supabaseConfig } from './auth.js';

export const DEFAULT_LIMITS = {
  chat2d: 100,
  chat3d: 100,
  image: 20,
  video: 5,
  ipPerMinute: 20,
  globalDaily: 2000,
};

function parsePositiveInt(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback;
}

export function resolveLimits(env) {
  const e = env || {};
  return {
    chat2d: parsePositiveInt(e.AI_QUOTA_DAILY_2D, DEFAULT_LIMITS.chat2d),
    chat3d: parsePositiveInt(e.AI_QUOTA_DAILY_3D, DEFAULT_LIMITS.chat3d),
    image: parsePositiveInt(e.AI_QUOTA_DAILY_IMAGE, DEFAULT_LIMITS.image),
    video: parsePositiveInt(e.AI_QUOTA_DAILY_VIDEO, DEFAULT_LIMITS.video),
    ipPerMinute: parsePositiveInt(e.AI_IP_RATE_PER_MINUTE, DEFAULT_LIMITS.ipPerMinute),
    globalDaily: parsePositiveInt(e.AI_GLOBAL_DAILY_LIMIT, DEFAULT_LIMITS.globalDaily),
  };
}

export function clientIp(request) {
  const h = request.headers;
  const cf = h.get('cf-connecting-ip');
  if (cf && cf.trim()) return cf.trim();
  const xff = h.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0].trim();
    if (first) return first;
  }
  const real = h.get('x-real-ip');
  return real && real.trim() ? real.trim() : 'unknown';
}

/** 不可逆短摘要，用于日志与桶键（不保存原始 IP） */
export function hashId(value, salt = 'zhjh-ai-2027') {
  const s = String(value == null ? '' : value) + '|' + salt;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < s.length; i++) {
    h1 ^= s.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= s.charCodeAt(s.length - 1 - i);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function makeRequestId() {
  try {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      return 'req_' + globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    }
  } catch { /* 回退 */ }
  return 'req_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/**
 * 审计日志：只记录白名单字段（requestId / userId 摘要 / IP 摘要 / 模型 / 用量 / 耗时 / 状态），
 * 绝不记录提示词原文、邮箱、图片 base64 或激活码。
 */
export function logAiEvent(fields) {
  const safe = {
    tag: 'ai_audit',
    ts: new Date().toISOString(),
    requestId: fields.requestId || '',
    endpoint: fields.endpoint || '',
    kind: fields.kind || '',
    userIdHash: fields.userIdHash || '',
    ipHash: fields.ipHash || '',
    model: fields.model || '',
    status: fields.status || 0,
    durationMs: Number.isFinite(fields.durationMs) ? fields.durationMs : 0,
  };
  if (fields.tokens && typeof fields.tokens === 'object') {
    safe.tokens = {
      input: Number(fields.tokens.input) || 0,
      output: Number(fields.tokens.output) || 0,
    };
  }
  try { console.log(JSON.stringify(safe)); } catch { /* 忽略日志异常 */ }
}

export async function supabaseRpc(env, fnName, body, opts = {}) {
  const cfg = supabaseConfig(env);
  if (!cfg) throw new Error('supabase_not_configured');
  const res = await fetchWithTimeout(
    cfg.url + '/rest/v1/rpc/' + encodeURIComponent(fnName),
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.key,
        Accept: 'application/json',
      },
      body: JSON.stringify(body || {}),
    },
    { timeoutMs: opts.timeoutMs || 6000, retries: 0, signal: opts.signal }
  );
  let text = '';
  try { text = await res.text(); } catch { /* 忽略 */ }
  if (!res.ok) {
    const err = new Error('supabase_rpc_failed_' + res.status);
    err.status = res.status;
    throw err;
  }
  if (!text) return null;
  try { return JSON.parse(text); } catch { throw new Error('supabase_rpc_bad_json'); }
}

/**
 * 原子消费一次配额：
 *   1) 全局每日熔断（超限 → 503 CIRCUIT_OPEN，含 Retry-After）
 *   2) 单 IP 每分钟（超限 → 429 RATE_LIMITED，含 Retry-After）
 *   3) 登录用户按类型每日额度（超限 → 429 QUOTA_EXCEEDED，含 Retry-After）
 *
 * 任一环节失败（Supabase 不可用 / RPC 报错）都 fail-closed。
 */
export async function consumeAiQuota(env, { userId, ipHash, kind, chargeUser = true, limits = resolveLimits(env), nowMs = Date.now(), requestId = '' }) {
  const cfg = supabaseConfig(env);
  if (!cfg) {
    return {
      ok: false,
      response: jsonError(503, 'SECURITY_NOT_CONFIGURED', '服务端未配置配额存储（SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY），已按 fail-closed 拒绝请求'),
    };
  }
  const lim = limits || resolveLimits(env);
  const minute = Math.floor(nowMs / 60000);
  const day = Math.floor(nowMs / 86400000);
  const dayStart = day * 86400000;
  const minuteStart = minute * 60000;
  const retryIp = Math.max(1, Math.ceil((minuteStart + 60000 - nowMs) / 1000));
  const retryDay = Math.max(1, Math.ceil((dayStart + 86400000 - nowMs) / 1000));

  const userLimit = chargeUser ? (lim[kind] || 0) : 0;
  const userBucket = chargeUser ? `user:${userId}:${kind}:${day}` : '';

  let result;
  try {
    result = await supabaseRpc(env, 'ai_consume_request', {
      p_ip_bucket: `ip:${ipHash}:${minute}`,
      p_user_bucket: userBucket,
      p_global_bucket: `global:${day}`,
      p_ip_limit: lim.ipPerMinute,
      p_user_limit: userLimit,
      p_global_limit: lim.globalDaily,
      p_ip_window: minuteStart,
      p_user_window: dayStart,
      p_global_window: dayStart,
      p_ip_retry: retryIp,
      p_user_retry: retryDay,
      p_global_retry: retryDay,
    });
  } catch {
    return {
      ok: false,
      response: jsonError(503, 'SECURITY_BACKEND_UNAVAILABLE', '配额服务暂时不可用，请稍后重试（已 fail-closed）'),
    };
  }

  if (result && result.ok === true) return { ok: true, usage: result };

  const scope = result && result.scope;
  const retry = Math.max(1, Math.min(86400, Number(result && result.retry_after) || 60));
  if (scope === 'global') {
    return {
      ok: false,
      response: jsonError(
        503,
        'CIRCUIT_OPEN',
        '今日 AI 服务配额已达全站上限，请明天再试',
        { 'Retry-After': String(retry) }
      ),
    };
  }
  if (scope === 'ip') {
    return {
      ok: false,
      response: jsonError(
        429,
        'RATE_LIMITED',
        '请求过于频繁，请稍后再试',
        { 'Retry-After': String(retry) }
      ),
    };
  }
  return {
    ok: false,
    response: jsonError(
      429,
      'QUOTA_EXCEEDED',
      '今日 AI 使用额度已用完，请明天再试',
      { 'Retry-After': String(retry) }
    ),
  };
}

/* ---------- 视频任务与用户绑定 ---------- */

export async function bindVideoTask(env, { taskId, userId, model }) {
  const result = await supabaseRpc(env, 'ai_video_task_bind', {
    p_task_id: String(taskId),
    p_user_id: String(userId),
    p_model: model ? String(model) : null,
  });
  if (!result || result.ok !== true) throw new Error('task_bind_failed');
  if (result.owner && String(result.owner).toLowerCase() !== String(userId).toLowerCase()) {
    throw new PayloadError(409, 'TASK_CONFLICT', '任务归属冲突');
  }
  return true;
}

export async function getVideoTaskOwner(env, taskId) {
  const result = await supabaseRpc(env, 'ai_video_task_owner', { p_task_id: String(taskId) });
  const owner = result && typeof result === 'object' ? result.owner : result;
  return typeof owner === 'string' && owner ? owner : '';
}
