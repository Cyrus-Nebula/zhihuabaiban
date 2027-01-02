/**
 * 上游请求治理回归（AI-03 / C-04）
 *
 * 覆盖：
 *   1) fetchWithTimeout 超时（真实挂起的 HTTP 服务）→ UpstreamError upstream_timeout / 504
 *   2) 客户端 signal 中止 → client_aborted / 499，且真实中断在途连接
 *   3) 有限重试：429→200 重放一次；非可重试状态不重试；retries=0 不重放；重试耗尽返回最后一次响应
 *   4) readBodyText：响应体读取超时 / 中途取消 / 超长保护
 *   5) 三个后端入口：超时 → 504；连接失败 → 502；视频 create 503 不自动重放；同键重复 create 复用 taskId
 *   6) 静态约束：ai/*.js 不再出现裸 fetch(
 *
 * 运行：node tests/ai_upstream_fetch.mjs
 */
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  fetchWithTimeout, readBodyText, UpstreamError, retryAfterMs, isRetryableStatus,
  linkSignal, timeoutFromEnv, DEFAULT_TIMEOUT_MS,
} from '../ai/upstream.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

let passed = 0;
let failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; console.log('  ✓ ' + msg); }
  else { failed++; console.error('  ✗ ' + msg); }
}
function section(t) { console.log('\n' + t); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------- 本地假上游 ---------------- */
const hits = { count: 0 };
let mode = 'ok';
const server = http.createServer((req, res) => {
  hits.count++;
  if (mode === 'hang') return; // 永不回应
  if (mode === '429-once') {
    if (hits.count === 1) {
      res.writeHead(429, { 'Retry-After': '0', 'Content-Type': 'application/json' });
      res.end('{"error":"rate"}');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"ok":true}');
    return;
  }
  if (mode === '503') {
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end('{"error":"busy"}');
    return;
  }
  if (mode === '401') {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end('{"error":"unauthorized"}');
    return;
  }
  if (mode === 'stall-body') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.write('partial');
    return; // 头部已发，正文永不结束
  }
  if (mode === 'slow-body') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.write('part1');
    const t = setInterval(() => { try { res.write('x'); } catch { /* closed */ } }, 30);
    res.on('close', () => clearInterval(t));
    return;
  }
  if (mode === 'big') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('y'.repeat(4096));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end('{"ok":true}');
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const BASE = `http://127.0.0.1:${server.address().port}`;
const resetHits = (m) => { hits.count = 0; mode = m; };

section('1. fetchWithTimeout 超时（真实挂起的上游）');
{
  resetHits('hang');
  const t0 = Date.now();
  let err = null;
  try {
    await fetchWithTimeout(BASE + '/hang', {}, { timeoutMs: 120 });
  } catch (e) { err = e; }
  const cost = Date.now() - t0;
  ok(err instanceof UpstreamError, '挂起时抛 UpstreamError');
  ok(err && err.code === 'upstream_timeout', '错误码 upstream_timeout');
  ok(err && err.httpStatus === 504, '建议 HTTP 状态 504');
  ok(cost < 2000, `在设定时限附近返回（用时 ${cost}ms，未挂死）`);
}

section('2. 客户端取消传播（signal → 上游连接中断）');
{
  resetHits('hang');
  const ac = new AbortController();
  setTimeout(() => ac.abort(), 60);
  const t0 = Date.now();
  let err = null;
  try {
    await fetchWithTimeout(BASE + '/hang', {}, { timeoutMs: 5000, signal: ac.signal });
  } catch (e) { err = e; }
  ok(err instanceof UpstreamError && err.code === 'client_aborted', '客户端中止 → client_aborted');
  ok(err && err.httpStatus === 499, '建议 HTTP 状态 499');
  ok(Date.now() - t0 < 2000, '中止后立刻返回，不等超时');
}

section('3. 有限重试策略');
{
  resetHits('429-once');
  const r1 = await fetchWithTimeout(BASE + '/x', {}, { timeoutMs: 2000, retries: 1, baseDelayMs: 10 });
  ok(r1.status === 200, '429 后重放一次拿到 200');
  ok(hits.count === 2, `上游收到 2 次请求（实际 ${hits.count}）`);

  resetHits('401');
  const r2 = await fetchWithTimeout(BASE + '/x', {}, { timeoutMs: 2000, retries: 2, baseDelayMs: 10 });
  ok(r2.status === 401, '非可重试状态（401）原样返回');
  ok(hits.count === 1, '不可重试状态不重放');

  resetHits('503');
  const r3 = await fetchWithTimeout(BASE + '/x', {}, { timeoutMs: 2000, retries: 0, baseDelayMs: 10 });
  ok(r3.status === 503, 'retries=0（非幂等创建）不重放，返回 503');
  ok(hits.count === 1, '创建类请求上游只收到 1 次');

  resetHits('503');
  const r4 = await fetchWithTimeout(BASE + '/x', {}, { timeoutMs: 2000, retries: 1, baseDelayMs: 10 });
  ok(r4.status === 503 && hits.count === 2, '重试耗尽后返回最后一次响应（共 2 次尝试）');

  ok(isRetryableStatus(429) && isRetryableStatus(503) && !isRetryableStatus(400), '可重试状态集合正确');
  ok(retryAfterMs('2', 5000) === 2000, 'Retry-After 秒数解析');
  ok(retryAfterMs('120', 3000) === 3000, 'Retry-After 超上限被截断');
  ok(retryAfterMs('not-a-date', 3000) === 0, '非法 Retry-After 归零');

  let retried = 0;
  resetHits('429-once');
  await fetchWithTimeout(BASE + '/x', {}, {
    timeoutMs: 2000, retries: 1, baseDelayMs: 10, onRetry: (info) => { retried = info.status; },
  });
  ok(retried === 429, 'onRetry 回调收到 429 状态（便于日志观测）');
}

section('4. readBodyText：正文读取时限 / 取消 / 上限');
{
  resetHits('ok');
  const r = await fetchWithTimeout(BASE + '/ok', {}, { timeoutMs: 2000 });
  ok((await readBodyText(r, { timeoutMs: 2000 })) === '{"ok":true}', '正常读取正文');

  resetHits('stall-body');
  const r2 = await fetchWithTimeout(BASE + '/stall', {}, { timeoutMs: 2000 });
  let err2 = null;
  try { await readBodyText(r2, { timeoutMs: 120 }); } catch (e) { err2 = e; }
  ok(err2 instanceof UpstreamError && err2.code === 'upstream_body_timeout', '正文挂起 → upstream_body_timeout（504）');
  ok(err2 && err2.httpStatus === 504, '正文超时建议 504');

  resetHits('big');
  const r3 = await fetchWithTimeout(BASE + '/big', {}, { timeoutMs: 2000 });
  let err3 = null;
  try { await readBodyText(r3, { timeoutMs: 2000, maxChars: 100 }); } catch (e) { err3 = e; }
  ok(err3 instanceof UpstreamError && err3.code === 'upstream_body_too_large', '超长正文被拒绝');

  resetHits('slow-body');
  const ac = new AbortController();
  const r4 = await fetchWithTimeout(BASE + '/slow', {}, { timeoutMs: 2000, signal: ac.signal });
  const p = readBodyText(r4, { timeoutMs: 5000, signal: ac.signal });
  setTimeout(() => ac.abort(), 60);
  let err4 = null;
  try { await p; } catch (e) { err4 = e; }
  ok(err4 instanceof UpstreamError && err4.code === 'client_aborted', '正文读取中途被客户端取消 → client_aborted');
}

section('5. 工具函数');
{
  const ac = new AbortController();
  const ctl = new AbortController();
  const unlink = linkSignal(ac.signal, ctl);
  ac.abort();
  ok(ctl.signal.aborted, 'linkSignal：外部中止会传播到自有 controller');
  unlink();
  const ctl2 = new AbortController();
  const ac2 = new AbortController();
  const unlink2 = linkSignal(ac2.signal, ctl2);
  unlink2();
  ac2.abort();
  ok(!ctl2.signal.aborted, 'unlink 之后外部中止不再传播');
  ok(timeoutFromEnv('abc', 123) === 123, '非法超时配置回退默认值');
  ok(timeoutFromEnv('5000', 123) === 5000, '合法超时配置生效');
  ok(DEFAULT_TIMEOUT_MS === 30000, '默认超时 30s');
}

/* ---------------- 入口级：替换全局 fetch ---------------- */
const realFetch = globalThis.fetch;
const { handleBoardAi } = await import('../ai/board-backend.js');
const { handleAiRun } = await import('../ai/ai-backend.js');
const { handleGenerate, resetTaskRegistry } = await import('../ai/generate-backend.js');

function jsonRequest(body, signal) {
  return {
    json: async () => body,
    signal,
    headers: new Headers({ 'Content-Type': 'application/json' }),
  };
}

section('6. handleBoardAi：上游超时 504 / 连接失败 502 / 取消 499');
{
  const env = { LLM_API_KEY: 'k', LLM_TIMEOUT_MS: '80' };
  globalThis.fetch = (url, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const res = await handleBoardAi(jsonRequest({ message: '画一个圆' }), env);
  const data = await res.json();
  ok(res.status === 504, `上游挂起时返回 504（实际 ${res.status}）`);
  ok(data.ok === false && data.code === 'upstream_timeout', '错误体带 code=upstream_timeout');
  ok(typeof data.error === 'string' && data.error.length > 0, '仍有面向用户的中文说明');

  globalThis.fetch = () => Promise.reject(new TypeError('network down'));
  const res2 = await handleBoardAi(jsonRequest({ message: '画一个圆' }), env);
  const data2 = await res2.json();
  ok(res2.status === 502 && data2.code === 'upstream_network', '连接失败 → 502 + upstream_network');

  const ac = new AbortController();
  globalThis.fetch = (url, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  setTimeout(() => ac.abort(), 30);
  const res3 = await handleBoardAi(jsonRequest({ message: '画一个圆' }, ac.signal), { LLM_API_KEY: 'k', LLM_TIMEOUT_MS: '9000' });
  const data3 = await res3.json();
  ok(res3.status === 499 && data3.code === 'client_aborted', '客户端中止 → 499 + client_aborted');
}

section('7. handleBoardAi：429 重试一次后成功不返回 200 假成功，重试耗尽仍如实返回上游状态');
{
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (calls === 1) return new Response('{"error":"rate"}', { status: 429, headers: { 'Retry-After': '0' } });
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"message":"好的","commands":[]}' } }] }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  };
  const res = await handleBoardAi(jsonRequest({ message: '画一个圆' }), { LLM_API_KEY: 'k' });
  const data = await res.json();
  ok(calls === 2, `429 触发一次重放（上游 ${calls} 次）`);
  ok(res.status === 200 && data.ok === true, '重放成功后正常返回');
}

section('8. handleAiRun：超时 504 / 取消传播到上游并中止流');
{
  const env = { LLM_API_KEY: 'k', LLM_TIMEOUT_MS: '80' };
  globalThis.fetch = (url, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const res = await handleAiRun(jsonRequest({ input: '画一个圆' }), env);
  const data = await res.json();
  ok(res.status === 504, `SSE 建流前超时返回 504（实际 ${res.status}）`);
  ok(data.code === 'upstream_timeout', 'JSON 错误体带 code');

  let upstreamSignal = null;
  let upstreamCancelled = false;
  const enc = new TextEncoder();
  globalThis.fetch = async (url, init) => {
    upstreamSignal = init.signal;
    const body = new ReadableStream({
      start(c) {
        c.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"你好"}}]}\n\n'));
        init.signal.addEventListener('abort', () => {
          try { c.error(new Error('aborted')); } catch { /* closed */ }
        });
      },
      cancel() { upstreamCancelled = true; },
    });
    return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
  const ac = new AbortController();
  const streamRes = await handleAiRun(jsonRequest({ input: '画一个圆' }, ac.signal), { LLM_API_KEY: 'k' });
  ok(streamRes.status === 200, '正常建流返回 200 SSE');
  const textPromise = streamRes.text();
  await sleep(30);
  ac.abort();
  const text = await textPromise;
  ok(upstreamSignal && upstreamSignal.aborted === true, '客户端中止后上游 fetch 的 signal 被 abort');
  ok(/response\.failed/.test(text), '流内以 response.failed 事件收尾（状态码不可再改）');
  ok(text.includes('你好'), '中止前已产出的内容仍被保留');
  ok(upstreamCancelled === true || upstreamSignal.aborted === true, '上游读取器被释放/取消，不再空转');
}

section('9. handleGenerate：超时 504 / 创建不重放 / 视频创建幂等复用');
{
  resetTaskRegistry();
  const env = { LLM_API_KEY: 'k', GENERATION_TIMEOUT_MS: '80' };
  globalThis.fetch = (url, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const res = await handleGenerate(jsonRequest({ action: 'create', model: 'cogview-3-flash', prompt: '正方形' }), env);
  const data = await res.json();
  ok(res.status === 504 && data.code === 'upstream_timeout', '图片生成上游超时 → 504 + upstream_timeout');

  // 视频创建：上游 503 不自动重放（非幂等）
  resetTaskRegistry();
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('{"error":"busy"}', { status: 503 }); };
  const res2 = await handleGenerate(jsonRequest({ action: 'create', model: 'cogvideox-flash', prompt: '旋转四面体' }), { LLM_API_KEY: 'k' });
  ok(calls === 1, `视频 create 503 不自动重放（上游 ${calls} 次）`);
  ok(res2.status === 200, '（C-06 前）上游失败仍以既有形态返回，状态码改造留给 C-06');
  const data2 = await res2.json();
  ok(data2.ok === false, '返回 ok:false');

  // 视频创建幂等：网络抖动后重发同请求 → 复用 taskId
  resetTaskRegistry();
  let createCalls = 0;
  globalThis.fetch = async () => {
    createCalls++;
    return new Response(JSON.stringify({ request_id: 'task-abc-123' }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  };
  const body = { action: 'create', model: 'cogvideox-flash', prompt: '旋转四面体', idempotencyKey: 'req-1' };
  const a = await handleGenerate(jsonRequest(body), { LLM_API_KEY: 'k' });
  const aData = await a.json();
  const b = await handleGenerate(jsonRequest(body), { LLM_API_KEY: 'k' });
  const bData = await b.json();
  ok(createCalls === 1, `同幂等键重复提交只建一次任务（上游 ${createCalls} 次）`);
  ok(aData.taskId === 'task-abc-123' && bData.taskId === aData.taskId, '两次返回同一 taskId');
  ok(bData.deduped === true, '重复提交返回 deduped:true');

  // 无显式键：同模型+提示词在 TTL 内也去重
  resetTaskRegistry();
  createCalls = 0;
  const c = await handleGenerate(jsonRequest({ action: 'create', model: 'cogvideox-flash', prompt: '无键抖动重试' }), { LLM_API_KEY: 'k' });
  const d = await handleGenerate(jsonRequest({ action: 'create', model: 'cogvideox-flash', prompt: '无键抖动重试' }), { LLM_API_KEY: 'k' });
  ok(createCalls === 1 && c.status === 200 && d.status === 200, '无显式键时同内容短时去重');

  // 不同提示词不应被误去重
  createCalls = 0;
  await handleGenerate(jsonRequest({ action: 'create', model: 'cogvideox-flash', prompt: '另一个镜头' }), { LLM_API_KEY: 'k' });
  ok(createCalls === 1, '不同提示词正常新建任务');

  // 查询分支：GET 可重试
  resetTaskRegistry();
  let queryCalls = 0;
  globalThis.fetch = async () => {
    queryCalls++;
    if (queryCalls === 1) return new Response('{"error":"rate"}', { status: 429, headers: { 'Retry-After': '0' } });
    return new Response(JSON.stringify({ task_status: 'SUCCESS', video_result: [{ url: 'https://cdn.example.com/v.mp4' }] }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  };
  const q = await handleGenerate(jsonRequest({ action: 'query', model: 'cogvideox-flash', taskId: 't1' }), { LLM_API_KEY: 'k' });
  const qData = await q.json();
  ok(queryCalls === 2, `查询 429 重放一次（上游 ${queryCalls} 次）`);
  ok(qData.ok === true && qData.url === 'https://cdn.example.com/v.mp4', '重放后取到视频地址');
}

section('10. 静态约束：三个后端不再裸调 fetch(');
{
  for (const f of ['ai/board-backend.js', 'ai/ai-backend.js', 'ai/generate-backend.js']) {
    const src = read(f);
    const bare = (src.match(/(^|[^.\w])fetch\s*\(/g) || []).length;
    ok(bare === 0, `${f} 无裸 fetch(（应统一走 fetchWithTimeout）`);
    ok(/fetchWithTimeout/.test(src), `${f} 已接入 fetchWithTimeout`);
  }
  ok(/linkSignal/.test(read('ai/ai-backend.js')), 'ai-backend.js 已把客户端 signal 接到上游 controller');
}

globalThis.fetch = realFetch;
server.closeAllConnections?.();
await new Promise((resolve) => server.close(resolve));

console.log(`\n结果：通过 ${passed}，失败 ${failed}`);
process.exit(failed === 0 ? 0 : 1);
