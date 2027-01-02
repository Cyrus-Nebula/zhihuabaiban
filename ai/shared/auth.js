/**
 * AI API 统一服务端身份验证（A-01 / SEC-01）
 *
 * 规则：
 *   - 仅接受 `Authorization: Bearer <Supabase access_token>`；
 *   - 通过 Supabase Auth 受信任接口 GET /auth/v1/user 校验令牌（不是仅解码 JWT）；
 *   - 调 Supabase 时：用户令牌放 Authorization: Bearer，服务密钥放 apikey 请求头；
 *     sb_secret_... 是新版 secret key（不是 JWT），绝不能放进 Authorization: Bearer；
 *   - 未配置 SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 时 fail-closed（503），
 *     不允许降级成「跳过鉴权」。
 */
import { fetchWithTimeout } from '../upstream.js';
import { jsonError } from './request.js';

export function supabaseConfig(env) {
  const url = String((env && env.SUPABASE_URL) || '').trim().replace(/\/+$/, '');
  const key = String((env && env.SUPABASE_SERVICE_ROLE_KEY) || '').trim();
  if (!url || !key) return null;
  if (!/^https?:\/\//i.test(url)) return null;
  return { url, key };
}

export function bearerToken(request) {
  const header = request.headers.get('authorization') || request.headers.get('Authorization') || '';
  const m = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return m ? m[1] : '';
}

/**
 * @returns {Promise<{ok:true, userId:string, token:string} | {ok:false, response:Response}>}
 */
export async function authenticateRequest(request, env) {
  const cfg = supabaseConfig(env);
  if (!cfg) {
    return {
      ok: false,
      response: jsonError(
        503,
        'SECURITY_NOT_CONFIGURED',
        '服务端未配置鉴权环境变量（SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY），AI 接口已按 fail-closed 拒绝请求'
      ),
    };
  }

  const token = bearerToken(request);
  if (!token) {
    return {
      ok: false,
      response: jsonError(
        401,
        'UNAUTHENTICATED',
        '请先登录后再使用 AI 功能',
        { 'WWW-Authenticate': 'Bearer' }
      ),
    };
  }
  if (token.length > 4096) {
    return {
      ok: false,
      response: jsonError(401, 'TOKEN_INVALID', '登录令牌格式无效，请重新登录', { 'WWW-Authenticate': 'Bearer' }),
    };
  }

  let res;
  try {
    res = await fetchWithTimeout(
      cfg.url + '/auth/v1/user',
      {
        method: 'GET',
        headers: {
          apikey: cfg.key,
          Authorization: 'Bearer ' + token,
          Accept: 'application/json',
        },
      },
      { timeoutMs: 8000, retries: 0 }
    );
  } catch {
    return {
      ok: false,
      response: jsonError(503, 'AUTH_UNAVAILABLE', '身份验证服务暂时不可用，请稍后重试'),
    };
  }

  if (!res.ok) {
    let detail = '';
    try { detail = await res.text(); } catch { /* 忽略 */ }
    const expired = /expir/i.test(detail);
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        response: jsonError(
          401,
          expired ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID',
          expired ? '登录已过期，请重新登录' : '登录状态无效，请重新登录',
          { 'WWW-Authenticate': 'Bearer' }
        ),
      };
    }
    return {
      ok: false,
      response: jsonError(503, 'AUTH_UNAVAILABLE', '身份验证服务暂时不可用，请稍后重试'),
    };
  }

  let user = null;
  try { user = await res.json(); } catch { /* 下面统一处理 */ }
  const userId = user && typeof user === 'object'
    ? (typeof user.id === 'string' ? user.id : (user.user && typeof user.user.id === 'string' ? user.user.id : ''))
    : '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
    return {
      ok: false,
      response: jsonError(401, 'TOKEN_INVALID', '登录令牌无效，请重新登录', { 'WWW-Authenticate': 'Bearer' }),
    };
  }

  return { ok: true, userId, token };
}
