/**
 * A-01 / SEC-01 回归：AI API 服务端鉴权、每日配额、IP 限流、全局熔断、视频任务归属
 *
 * 运行：node tests/ai_auth_guard.mjs
 *
 * 做法：本地拦截 globalThis.fetch，用内存实现模拟 Supabase Auth/RPC 与上游 LLM，
 * 直接调用三个 Pages Functions 入口（functions/api/ai/*.js），在无网络依赖下验证：
 *   1) 匿名请求三个入口均 401（不触达上游）
 *   2) 有效 JWT 放行，且 /auth/v1/user 用 apikey=service key + Authorization=Bearer 用户令牌
 *   3) 过期 JWT → 401 TOKEN_EXPIRED；非法 JWT → 401 TOKEN_INVALID
 *   4) 用户每日额度耗尽 → 429 QUOTA_EXCEEDED + Retry-After
 *   5) 单 IP 每分钟限流 → 429 RATE_LIMITED + Retry-After
 *   6) 全站每日熔断 → 503 CIRCUIT_OPEN + Retry-After
 *   7) 视频 create/query 归属绑定：跨用户 taskId → 404 且不查询上游
 *   8) Supabase 环境变量缺失 / RPC 失败 → fail-closed 503
 *   9) service key 绝不放入 Authorization: Bearer；审计日志不含提示词原文与原始用户 ID
 */
const SUPABASE_URL = 'https://supabase.test';
const SERVICE_KEY = 'sb_secret_test_key_do_not_leak';
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const TOKENS = {
  'token-a': USER_A,
  'token-b': USER_B,
};

let passed = 0;
let failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; console.log('  ✓ ' + msg); }
  else { failed++; console.error('  ✗ ' + msg); }
}
function section(t) { console.log('\n' + t); }

/* ---------------- 内存态模拟 ---------------- */
let buckets = new Map();
let videoTasks = new Map();
let calls = [];
let upstreamHits = 0;
let failNextRpc = false;
let failNextAuth = false;

function resetState() {
  buckets = new Map();
  videoTasks = new Map();
  calls = [];
  upstreamHits = 0;
  failNextRpc = false;
  failNextAuth = false;
}

function jsonRes(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
}

function mockSupabaseRpc(fn, args) {
  if (failNextRpc) {
    failNextRpc = false;
    return jsonRes({ message: 'boom' }, 500);
  }
  if (fn === 'ai_consume_request') {
    const now = Date.now();
    const get = (bucket, win) => {
      let row = buckets.get(bucket);
      if (!row || row.window !== win) row = { window: win, count: 0 };
      return row;
    };
    let rGlobal, rIp, rUser;
    if (args.p_global_limit > 0) {
      rGlobal = get(args.p_global_bucket, args.p_global_window);
      if (rGlobal.count >= args.p_global_limit) {
        return jsonRes({ ok: false, scope: 'global', retry_after: args.p_global_retry });
      }
    }
    if (args.p_ip_limit > 0 && args.p_ip_bucket) {
      rIp = get(args.p_ip_bucket, args.p_ip_window);
      if (rIp.count >= args.p_ip_limit) {
        return jsonRes({ ok: false, scope: 'ip', retry_after: args.p_ip_retry });
      }
    }
    if (args.p_user_limit > 0 && args.p_user_bucket) {
      rUser = get(args.p_user_bucket, args.p_user_window);
      if (rUser.count >= args.p_user_limit) {
        return jsonRes({ ok: false, scope: 'user', retry_after: args.p_user_retry });
      }
    }
    if (rGlobal) { rGlobal.count++; buckets.set(args.p_global_bucket, rGlobal); }
    if (rIp) { rIp.count++; buckets.set(args.p_ip_bucket, rIp); }
    if (rUser) { rUser.count++; buckets.set(args.p_user_bucket, rUser); }
    return jsonRes({
      ok: true,
      ip: rIp ? rIp.count : 0,
      user: rUser ? rUser.count : 0,
      global: rGlobal ? rGlobal.count : 0,
    });
  }
  if (fn === 'ai_video_task_bind') {
    if (!videoTasks.has(args.p_task_id)) {
      videoTasks.set(args.p_task_id, { user_id: args.p_user_id, model: args.p_model });
    }
    return jsonRes({ ok: true, owner: videoTasks.get(args.p_task_id).user_id });
  }
  if (fn === 'ai_video_task_owner') {
    const t = videoTasks.get(args.p_task_id);
    return jsonRes({ owner: t ? t.user_id : null });
  }
  return jsonRes({ error: 'unknown rpc ' }, 404);
}

function mockUpstream(url, init) {
  upstreamHits++;
  const path = url.pathname;
  let body = {};
  try { body = init && init.body ? JSON.parse(String(init.body)) : {}; } catch { /* ignore */ }
  if (path.endsWith('/chat/completions')) {
    if (body.stream) {
      const sse = 'data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n';
      return new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    }
    return jsonRes({ choices: [{ message: { content: '{"message":"好的","commands":[]}' } }] });
  }
  if (path.endsWith('/images/generations')) {
    return jsonRes({ data: [{ url: 'https://img.example.com/x.png' }] });
  }
  if (path.endsWith('/videos/generations')) {
    return jsonRes({ request_id: 'task-video-1' });
  }
  if (path.includes('/async-result/')) {
    return jsonRes({ task_status: 'SUCCESS', video_result: [{ url: 'https://vid.example.com/v.mp4' }] });
  }
  return jsonRes({ error: 'not found' }, 404);
}

globalThis.fetch = async (input, init = {}) => {
  const rawUrl = typeof input === 'string' ? input : input.url;
  const url = new URL(rawUrl);
  const headers = {};
  if (init.headers) {
    for (const [k, v] of Object.entries(init.headers)) headers[k] = v;
  }
  calls.push({ url: rawUrl, headers, body: init && init.body ? String(init.body) : '' });

  if (url.origin === SUPABASE_URL) {
    if (url.pathname === '/auth/v1/user') {
      if (failNextAuth) {
        failNextAuth = false;
        return jsonRes({ msg: 'upstream auth down' }, 500);
      }
      const auth = headers.Authorization || headers.authorization || '';
      const token = auth.replace(/^Bearer\s+/i, '');
      if (token === 'token-expired') return jsonRes({ msg: 'token is expired' }, 401);
      if (!TOKENS[token]) return jsonRes({ msg: 'invalid JWT' }, 401);
      return jsonRes({ id: TOKENS[token], email: TOKENS[token] === USER_A ? 'a@example.com' : 'b@example.com' });
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const fn = url.pathname.slice('/rest/v1/rpc/'.length);
      let args = {};
      try { args = JSON.parse(String(init.body || '{}')); } catch { /* ignore */ }
      return mockSupabaseRpc(fn, args);
    }
    return jsonRes({ error: 'not found' }, 404);
  }
  return mockUpstream(url, init);
};

const env = {
  LLM_API_KEY: 'test-llm-key',
  LLM_BASE_URL: 'https://upstream.test/v4',
  GENERATION_BASE_URL: 'https://upstream.test/v4',
  LLM_TIMEOUT_MS: '3000',
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
};

const runMod = await import('../functions/api/ai/run.js');
const boardMod = await import('../functions/api/ai/board.js');
const generateMod = await import('../functions/api/ai/generate.js');
const { resetTaskRegistry } = await import('../ai/generate-backend.js');

function post(path, body, token, extraHeaders = {}) {
  const headers = { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.7', ...extraHeaders };
  if (token) headers.Authorization = 'Bearer ' + token;
  return new Request('https://geora.test' + path, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

async function callRun(body, token, e = env, extraHeaders) {
  return runMod.onRequestPost({ request: post('/api/ai/run', body, token, extraHeaders), env: e });
}
async function callBoard(body, token, e = env, extraHeaders) {
  return boardMod.onRequestPost({ request: post('/api/ai/board', body, token, extraHeaders), env: e });
}
async function callGenerate(body, token, e = env, extraHeaders) {
  return generateMod.onRequestPost({ request: post('/api/ai/generate', body, token, extraHeaders), env: e });
}
async function readJson(res) {
  try { return await res.json(); } catch { return {}; }
}

/* ---------------- 1. fail-closed：环境变量缺失 ---------------- */
section('1. 未配置 Supabase 环境变量时 fail-closed');
{
  resetState();
  const badEnv = { ...env };
  delete badEnv.SUPABASE_URL;
  const res = await callRun({ input: '你好' }, 'token-a', badEnv);
  const data = await readJson(res);
  ok(res.status === 503 && data.code === 'SECURITY_NOT_CONFIGURED', `缺少 SUPABASE_URL → 503 SECURITY_NOT_CONFIGURED（实际 ${res.status}）`);
  ok(upstreamHits === 0, '未调用上游');
}

/* ---------------- 2. 匿名请求 ---------------- */
section('2. 匿名请求三个入口全部 401');
{
  resetState();
  const r1 = await callRun({ input: '画一个圆' });
  const r2 = await callBoard({ message: '画一个圆' });
  const r3 = await callGenerate({ action: 'create', model: 'cogview-3-flash', prompt: '圆' });
  const d1 = await readJson(r1);
  const d2 = await readJson(r2);
  const d3 = await readJson(r3);
  ok(r1.status === 401 && d1.ok === false && d1.code === 'UNAUTHENTICATED', 'run 匿名 → 401 + 统一结构');
  ok(r2.status === 401 && d2.code === 'UNAUTHENTICATED', 'board 匿名 → 401');
  ok(r3.status === 401 && d3.code === 'UNAUTHENTICATED', 'generate 匿名 → 401');
  ok(typeof d1.message === 'string' && d1.error === d1.message, '包含 message 与兼容字段 error');
  ok(r1.headers.get('www-authenticate') === 'Bearer', '401 带 WWW-Authenticate: Bearer');
  ok(upstreamHits === 0, '三个入口均未触达上游 LLM');
  ok(calls.length === 0, '匿名请求未调用 Supabase（省去无效 token 验证）');
}

/* ---------------- 3. 有效 JWT ---------------- */
section('3. 有效 JWT 放行 + 鉴权头约定');
{
  resetState();
  const res = await callRun({ input: '画一个圆' }, 'token-a');
  ok(res.status === 200, `有效 JWT 调 run 放行（实际 ${res.status}）`);
  const authCall = calls.find((c) => c.url === SUPABASE_URL + '/auth/v1/user');
  ok(!!authCall, '调用 Supabase /auth/v1/user 服务端校验令牌');
  ok(authCall && authCall.headers.apikey === SERVICE_KEY, '验证令牌时 apikey 头携带 service key');
  ok(authCall && authCall.headers.Authorization === 'Bearer token-a', 'Authorization 头携带用户令牌');
  const rpcCall = calls.find((c) => c.url.includes('/rest/v1/rpc/ai_consume_request'));
  ok(!!rpcCall, '放行前调用 ai_consume_request 原子扣减配额');
  const rpcHeaders = rpcCall ? Object.keys(rpcCall.headers) : [];
  ok(rpcCall && rpcCall.headers.apikey === SERVICE_KEY, 'RPC 请求 apikey 头携带 service key');
  ok(!rpcHeaders.some((k) => /^authorization$/i.test(k)), 'RPC 请求不含 Authorization 头（service key 不放进 Bearer）');
  const args = rpcCall ? JSON.parse(rpcCall.body) : {};
  ok(String(args.p_user_bucket || '').includes(USER_A) && String(args.p_user_bucket || '').includes('chat2d'), 'run 计入 chat2d 每日额度桶');
  ok(args.p_ip_limit === 20 && args.p_global_limit === 2000 && args.p_user_limit === 100, '默认配额 100/20/2000 生效');
  ok(upstreamHits === 1, '有效请求触达上游一次');
}

/* ---------------- 4. 过期 / 非法 JWT ---------------- */
section('4. 过期与非法 JWT');
{
  resetState();
  const expired = await callRun({ input: '画一个圆' }, 'token-expired');
  const dExp = await readJson(expired);
  ok(expired.status === 401 && dExp.code === 'TOKEN_EXPIRED', `过期 JWT → 401 TOKEN_EXPIRED（实际 ${expired.status} ${dExp.code}）`);
  const bad = await callRun({ input: '画一个圆' }, 'not-a-real-token');
  const dBad = await readJson(bad);
  ok(bad.status === 401 && dBad.code === 'TOKEN_INVALID', '非法 JWT → 401 TOKEN_INVALID');
  ok(upstreamHits === 0, '未触达上游');
}

/* ---------------- 5. 用户每日额度耗尽 ---------------- */
section('5. 每日额度耗尽 → 429 + Retry-After');
{
  resetState();
  const tight = { ...env, AI_QUOTA_DAILY_2D: '1' };
  const first = await callRun({ input: '第一次' }, 'token-a', tight);
  ok(first.status === 200, '首次请求放行');
  const second = await callRun({ input: '第二次' }, 'token-a', tight);
  const d = await readJson(second);
  ok(second.status === 429 && d.code === 'QUOTA_EXCEEDED', `超额 → 429 QUOTA_EXCEEDED（实际 ${second.status}）`);
  ok(Number(second.headers.get('retry-after')) > 0, '带 Retry-After（秒）');
  ok(upstreamHits === 1, '超额请求在调用上游前被拒');
  // 换一个用户仍有独立额度
  const other = await callRun({ input: '换用户' }, 'token-b', tight);
  ok(other.status === 200, '不同用户额度互不影响');
}

/* ---------------- 6. 单 IP 每分钟限流 ---------------- */
section('6. 单 IP 每分钟限流 → 429 + Retry-After');
{
  resetState();
  const tightIp = { ...env, AI_IP_RATE_PER_MINUTE: '2' };
  const a = await callBoard({ message: '画一个圆' }, 'token-a', tightIp);
  const b = await callBoard({ message: '画一个正方形' }, 'token-a', tightIp);
  const c = await callBoard({ message: '画一个三角形' }, 'token-a', tightIp);
  const d = await readJson(c);
  ok(a.status === 200 && b.status === 200, '同 IP 前两次放行');
  ok(c.status === 429 && d.code === 'RATE_LIMITED', `同 IP 第三次 → 429 RATE_LIMITED（实际 ${c.status}）`);
  ok(Number(c.headers.get('retry-after')) > 0, 'IP 限流带 Retry-After');
  const otherIp = await callBoard(
    { message: '换个 IP' }, 'token-a', tightIp, { 'CF-Connecting-IP': '198.51.100.9' }
  );
  ok(otherIp.status === 200, '不同 IP 不受影响');
}

/* ---------------- 7. 全站每日熔断 ---------------- */
section('7. 全站每日熔断 → 503 + Retry-After');
{
  resetState();
  const tightGlobal = { ...env, AI_GLOBAL_DAILY_LIMIT: '1' };
  const a = await callGenerate({ action: 'create', model: 'cogview-3-flash', prompt: '圆' }, 'token-a', tightGlobal);
  ok(a.status === 200, '熔断阈值内首次放行');
  const b = await callGenerate({ action: 'create', model: 'cogview-3-flash', prompt: '方' }, 'token-b', tightGlobal);
  const d = await readJson(b);
  ok(b.status === 503 && d.code === 'CIRCUIT_OPEN', `超过全站上限 → 503 CIRCUIT_OPEN（实际 ${b.status} ${d.code}）`);
  ok(Number(b.headers.get('retry-after')) > 0, '熔断带 Retry-After');
  ok(upstreamHits === 1, '熔断后不再调用上游');
}

/* ---------------- 8. 生成链路配额类型 + 视频任务归属 ---------------- */
section('8. 视频 create/query 鉴权与任务归属绑定');
{
  resetState();
  resetTaskRegistry();
  const createA = await callGenerate(
    { action: 'create', model: 'cogvideox-flash', prompt: '旋转四面体' },
    'token-a'
  );
  const dA = await readJson(createA);
  ok(createA.status === 200 && dA.taskId === 'task-video-1', '用户 A 创建视频任务成功');
  const bind = calls.find((c) => c.url.includes('/rpc/ai_video_task_bind'));
  ok(!!bind && JSON.parse(bind.body).p_user_id === USER_A, '创建后登记 taskId 与用户 A 绑定');
  const videoRpc = calls.find((c) => c.url.includes('/rpc/ai_consume_request') && c.body.includes('video'));
  ok(!!videoRpc && JSON.parse(videoRpc.body).p_user_limit === 5, '视频计入每日 5 次额度桶');

  const cross = await callGenerate(
    { action: 'query', model: 'cogvideox-flash', taskId: 'task-video-1' },
    'token-b'
  );
  const dCross = await readJson(cross);
  ok(cross.status === 404 && dCross.code === 'TASK_NOT_FOUND', `用户 B 查询 A 的 taskId → 404 TASK_NOT_FOUND（实际 ${cross.status}）`);
  const queryHitsAfterCross = calls.filter((c) => c.url.includes('/async-result/')).length;
  ok(queryHitsAfterCross === 0, '跨用户查询未触达上游任务查询接口');

  const own = await callGenerate(
    { action: 'query', model: 'cogvideox-flash', taskId: 'task-video-1' },
    'token-a'
  );
  const dOwn = await readJson(own);
  ok(own.status === 200 && dOwn.ok === true && dOwn.status === 'done', '用户 A 查询自己的任务成功');

  const unknown = await callGenerate(
    { action: 'query', model: 'cogvideox-flash', taskId: 'never-created' },
    'token-a'
  );
  const dUnknown = await readJson(unknown);
  ok(unknown.status === 404 && dUnknown.code === 'TASK_NOT_FOUND', '未登记 taskId → 404（fail-closed）');
}

/* ---------------- 9. 后端异常 fail-closed ---------------- */
section('9. Supabase 鉴权/RPC 异常时 fail-closed');
{
  resetState();
  failNextAuth = true;
  const authDown = await callRun({ input: '你好' }, 'token-a');
  const d1 = await readJson(authDown);
  ok(authDown.status === 503 && d1.code === 'AUTH_UNAVAILABLE', 'Auth 服务 500 → 503 AUTH_UNAVAILABLE');

  resetState();
  failNextRpc = true;
  const rpcDown = await callRun({ input: '你好' }, 'token-a');
  const d2 = await readJson(rpcDown);
  ok(rpcDown.status === 503 && d2.code === 'SECURITY_BACKEND_UNAVAILABLE', '配额 RPC 失败 → 503 SECURITY_BACKEND_UNAVAILABLE');
  ok(upstreamHits === 0, '异常时不放行到上游');
}

/* ---------------- 10. 日志脱敏 ---------------- */
section('10. 审计日志脱敏（不含提示词/原始用户 ID/邮箱）');
{
  resetState();
  const logs = [];
  const origLog = console.log;
  console.log = (...args) => { logs.push(args.join(' ')); };
  try {
    await callRun({ input: 'SUPER_SECRET_PROMPT_MARKER_98765' }, 'token-a');
    await callBoard({ message: 'ANOTHER_SECRET_MARKER_54321' }, 'token-b');
  } finally {
    console.log = origLog;
  }
  const joined = logs.join('\n');
  ok(logs.length > 0, '写入审计日志');
  ok(!joined.includes('SUPER_SECRET_PROMPT_MARKER_98765'), '日志不含提示词原文（run）');
  ok(!joined.includes('ANOTHER_SECRET_MARKER_54321'), '日志不含提示词原文（board）');
  ok(!joined.includes(USER_A) && !joined.includes(USER_B), '日志不含原始用户 UUID');
  ok(!joined.includes('a@example.com'), '日志不含邮箱');
  ok(!joined.includes(SERVICE_KEY), '日志不含 service key');
  const sample = logs.map((l) => { try { return JSON.parse(l); } catch { return null; } }).find(Boolean);
  ok(sample && sample.tag === 'ai_audit' && typeof sample.userIdHash === 'string' && sample.userIdHash.length >= 8, '日志字段白名单：userIdHash 摘要存在');
}

/* ---------------- 11. 静态约束 ---------------- */
section('11. 静态约束：service key 不写死、不放进 Bearer');
{
  const { readFileSync } = await import('node:fs');
  const read = (p) => readFileSync(new URL('..' + p, import.meta.url), 'utf8');
  for (const p of ['/ai/shared/auth.js', '/ai/shared/limits.js']) {
    const src = read(p);
    ok(/apikey\s*:/.test(src), `${p} 用 apikey 头传 service key`);
    ok(!/Authorization\s*:\s*['"]Bearer\s*['"]\s*\+\s*cfg\.key/.test(src) && !/Authorization[^\n]*service/i.test(src), `${p} 不把 service key 放进 Authorization: Bearer`);
  }
  const sql = read('/supabase/setup.sql');
  ok(/create table if not exists public\.ai_rate_limits/.test(sql), 'setup.sql 建 ai_rate_limits 表');
  ok(/create table if not exists public\.ai_video_tasks/.test(sql), 'setup.sql 建 ai_video_tasks 表');
  ok(/function public\.ai_consume_request/.test(sql), 'setup.sql 建原子消费 RPC');
  ok(/enable row level security/.test(sql), 'AI 表开启 RLS');
  const aiSection = sql.slice(sql.indexOf('7) AI 接口限流'));
  ok(!/create policy/i.test(aiSection), 'AI 表不给 anon/authenticated 任何 RLS policy');
  ok(/revoke all on table public\.ai_rate_limits from public, anon, authenticated/.test(aiSection), 'AI 表对客户端撤权');
}

console.log(`\nA-01 鉴权/配额/限流/熔断：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exit(1);
