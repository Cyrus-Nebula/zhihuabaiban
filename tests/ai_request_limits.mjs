/**
 * A-03 / SEC-03 回归：三条 AI API 统一请求大小限制与字段校验
 *
 * 运行：node tests/ai_request_limits.mjs
 *
 * 覆盖：
 *   1) readJsonLimited：流式实际字节统计（不信任 Content-Length）、超限 cancel、400/413
 *   2) /api/ai/board：超大 JSON、超长 message/context/history、过多 history、非法 MIME、
 *      空/非法 dataURL、嵌套深度、非对象 payload
 *   3) /api/ai/run：超长 input、过多条目、非法类型、图片 MIME、纯文本超 256KB
 *   4) /api/ai/generate：超大请求、超长 prompt、非法 size/action/taskId
 *   5) 合法图片路径仍可运行；所有拒绝路径均在调用上游前发生且不泄露请求原文
 */
const { handleBoardAi } = await import('../ai/board-backend.js');
const { handleAiRun } = await import('../ai/ai-backend.js');
const { handleGenerate, resetTaskRegistry } = await import('../ai/generate-backend.js');
const {
  readJsonLimited, validateBoardPayload, validateRunPayload, validateGeneratePayload,
  PayloadError, MAX_IMAGE_DECODED_BYTES,
} = await import('../ai/shared/request.js');

let passed = 0;
let failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; console.log('  ✓ ' + msg); }
  else { failed++; console.error('  ✗ ' + msg); }
}
function section(t) { console.log('\n' + t); }

let upstreamHits = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  upstreamHits++;
  const path = new URL(String(url)).pathname;
  let body = {};
  try { body = init && init.body ? JSON.parse(String(init.body)) : {}; } catch { /* ignore */ }
  if (path.endsWith('/chat/completions')) {
    if (body.stream) {
      return new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n', {
        status: 200, headers: { 'Content-Type': 'text/event-stream' },
      });
    }
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"message":"好的","commands":[]}' } }] }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
  if (path.endsWith('/images/generations')) {
    return new Response(JSON.stringify({ data: [{ url: 'https://img.example.com/x.png' }] }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
  return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
};

const env = {
  LLM_API_KEY: 'k',
  LLM_BASE_URL: 'https://upstream.test/v4',
  GENERATION_BASE_URL: 'https://upstream.test/v4',
  LLM_TIMEOUT_MS: '2000',
};

function req(path, body, extraHeaders = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return new Request('https://geora.test' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
    body: text,
  });
}
async function jsonOf(res) {
  try { return await res.json(); } catch { return {}; }
}

/* ---------------- 1. readJsonLimited ---------------- */
section('1. readJsonLimited：按实际流字节限制，不信任 Content-Length');
{
  let cancelled = false;
  const chunk = new TextEncoder().encode('x'.repeat(1024));
  const stream = new ReadableStream({
    pull(c) { c.enqueue(chunk); },
    cancel() { cancelled = true; },
  });
  const fake = {
    headers: new Headers({ 'content-length': '10' }), // 伪造小 Content-Length
    body: stream,
    signal: new AbortController().signal,
  };
  let err = null;
  try { await readJsonLimited(fake, 4096); } catch (e) { err = e; }
  ok(err instanceof PayloadError && err.status === 413 && err.code === 'PAYLOAD_TOO_LARGE', '伪造 Content-Length 仍按真实字节 413');
  ok(cancelled === true, '超限后立即 cancel 流');

  const hugeHeader = {
    headers: new Headers({ 'content-length': String(999999) }),
    body: null,
    signal: new AbortController().signal,
  };
  err = null;
  try { await readJsonLimited(hugeHeader, 1024); } catch (e) { err = e; }
  ok(err instanceof PayloadError && err.status === 413, '声明的 Content-Length 超限直接 413');

  const badJson = req('/api/ai/board', '{bad json');
  err = null;
  try { await readJsonLimited(badJson, 1024); } catch (e) { err = e; }
  ok(err instanceof PayloadError && err.status === 400 && err.code === 'INVALID_JSON', '非法 JSON → 400 INVALID_JSON');
}

/* ---------------- 2. board 字段校验 ---------------- */
section('2. /api/ai/board 字段与尺寸校验（均不触达上游）');
{
  upstreamHits = 0;
  const r1 = await handleBoardAi(req('/api/ai/board', { message: '画一个圆', padding: 'x'.repeat(300 * 1024) }), env);
  const d1 = await jsonOf(r1);
  ok(r1.status === 413 && d1.code === 'PAYLOAD_TOO_LARGE', `纯文本请求超过 256KB → 413（实际 ${r1.status} ${d1.code}）`);

  const r2 = await handleBoardAi(req('/api/ai/board', { message: 'a'.repeat(8001) }), env);
  const d2 = await jsonOf(r2);
  ok(r2.status === 400 && d2.code === 'FIELD_TOO_LONG', 'message 超过 8000 字 → 400');

  const r3 = await handleBoardAi(req('/api/ai/board', {
    message: '画一个圆', history: Array.from({ length: 21 }, () => ({ role: 'user', content: 'hi' })),
  }), env);
  const d3 = await jsonOf(r3);
  ok(r3.status === 400 && d3.code === 'TOO_MANY_ITEMS', 'history 超过 20 条 → 400');

  const r4 = await handleBoardAi(req('/api/ai/board', {
    message: '画一个圆', history: [{ role: 'user', content: 'b'.repeat(4001) }],
  }), env);
  const d4 = await jsonOf(r4);
  ok(r4.status === 400 && d4.code === 'FIELD_TOO_LONG', '单条 history 超过 4000 字 → 400');

  const r5 = await handleBoardAi(req('/api/ai/board', { message: '画一个圆', context: 'c'.repeat(8001) }), env);
  const d5 = await jsonOf(r5);
  ok(r5.status === 400 && d5.code === 'FIELD_TOO_LONG', 'context 超过 8000 字 → 400');

  const r6 = await handleBoardAi(req('/api/ai/board', { message: '画', image: 'data:image/svg+xml;base64,PHN2Zz4=' }), env);
  const d6 = await jsonOf(r6);
  ok(r6.status === 400 && d6.code === 'UNSUPPORTED_IMAGE_TYPE', 'SVG 图片 MIME 被拒 → 400');

  const r7 = await handleBoardAi(req('/api/ai/board', { message: '画', image: 'data:image/png;base64,' }), env);
  const d7 = await jsonOf(r7);
  ok(r7.status === 400 && d7.code === 'INVALID_IMAGE', '空 dataURL 被拒 → 400');

  const r8 = await handleBoardAi(req('/api/ai/board', { message: '画', image: 'data:image/png;base64,@@@@' }), env);
  const d8 = await jsonOf(r8);
  ok(r8.status === 400 && d8.code === 'INVALID_IMAGE', '非法 base64 被拒 → 400');

  // 嵌套深度 9（超过上限 8）
  let deep = { leaf: 1 };
  for (let i = 0; i < 9; i++) deep = { n: deep };
  const r9 = await handleBoardAi(req('/api/ai/board', { message: '画', extra: deep }), env);
  const d9 = await jsonOf(r9);
  ok(r9.status === 400 && d9.code === 'DEPTH_EXCEEDED', '嵌套深度超限 → 400');

  const r10 = await handleBoardAi(req('/api/ai/board', '[1,2,3]'), env);
  const d10 = await jsonOf(r10);
  ok(r10.status === 400 && d10.code === 'INVALID_PAYLOAD', '顶层数组（非普通对象）→ 400');

  const r11 = await handleBoardAi(req('/api/ai/board', { message: '画一个圆', mode: '4d' }), env);
  const d11 = await jsonOf(r11);
  ok(r11.status === 400 && d11.code === 'INVALID_FIELD', '非法 mode → 400');

  // 合法图片路径（1x1 PNG 级 base64 占位，字节合法）
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const r12 = await handleBoardAi(req('/api/ai/board', { message: '按图复原', image: tinyPng, model: 'glm-4v-flash' }), env);
  ok(r12.status === 200, `合法 PNG dataURL 仍可放行（实际 ${r12.status}）`);
  ok(upstreamHits === 1, '前 11 个非法请求均未触达上游，仅合法图片请求调用上游 1 次');

  // 超出 5MB 解码上限
  const bigB64 = 'A'.repeat(Math.ceil((MAX_IMAGE_DECODED_BYTES + 1024) / 3) * 4);
  let err = null;
  try { validateBoardPayload({ message: '画', image: 'data:image/jpeg;base64,' + bigB64 }); } catch (e) { err = e; }
  ok(err instanceof PayloadError && err.status === 413 && err.code === 'IMAGE_TOO_LARGE', '图片解码后超过 5MB → 413 IMAGE_TOO_LARGE');
}

/* ---------------- 3. run 字段校验 ---------------- */
section('3. /api/ai/run 字段校验');
{
  upstreamHits = 0;
  const r1 = await handleAiRun(req('/api/ai/run', { input: 'a'.repeat(20001) }), env);
  const d1 = await jsonOf(r1);
  ok(r1.status === 400 && d1.code === 'FIELD_TOO_LONG', 'input 超过 20000 字 → 400');

  const r2 = await handleAiRun(req('/api/ai/run', {
    input: Array.from({ length: 101 }, () => ({ role: 'user', content: 'hi' })),
  }), env);
  const d2 = await jsonOf(r2);
  ok(r2.status === 400 && d2.code === 'TOO_MANY_ITEMS', 'input 条目超过 100 → 400');

  const r3 = await handleAiRun(req('/api/ai/run', {
    input: [{ role: 'user', content: [{ type: 'input_image', image_url: 'data:image/gif;base64,R0lGODlh' }] }],
  }), env);
  const d3 = await jsonOf(r3);
  ok(r3.status === 400 && d3.code === 'UNSUPPORTED_IMAGE_TYPE', 'run 图片 GIF MIME 被拒');

  const r4 = await handleAiRun(req('/api/ai/run', { input: 'hi', padding: 'p'.repeat(300 * 1024) }), env);
  const d4 = await jsonOf(r4);
  ok(r4.status === 413 && d4.code === 'PAYLOAD_TOO_LARGE', 'run 纯文本请求超 256KB → 413');

  const r5 = await handleAiRun(req('/api/ai/run', { input: [{ type: 'unknown_type', role: 'user', content: 'x' }] }), env);
  const d5 = await jsonOf(r5);
  ok(r5.status === 400 && d5.code === 'INVALID_FIELD', 'run 未知 item.type 被拒');

  ok(upstreamHits === 0, '所有非法 run 请求均在调用上游前被拒');

  const okRes = await handleAiRun(req('/api/ai/run', { input: '画一个圆' }), env);
  ok(okRes.status === 200 && upstreamHits === 1, '合法 run 请求正常返回 200 SSE');
}

/* ---------------- 4. generate 字段校验 ---------------- */
section('4. /api/ai/generate 字段校验');
{
  resetTaskRegistry();
  upstreamHits = 0;
  const r1 = await handleGenerate(req('/api/ai/generate', { action: 'create', model: 'cogview-3-flash', prompt: 'p'.repeat(2001) }), env);
  const d1 = await jsonOf(r1);
  ok(r1.status === 400 && d1.code === 'FIELD_TOO_LONG', 'prompt 超过 2000 字 → 400');

  const r2 = await handleGenerate(req('/api/ai/generate', { action: 'delete', prompt: 'x' }), env);
  const d2 = await jsonOf(r2);
  ok(r2.status === 400 && d2.code === 'INVALID_FIELD', '非法 action → 400');

  const r3 = await handleGenerate(req('/api/ai/generate', { action: 'create', prompt: '正方形', size: 'big' }), env);
  const d3 = await jsonOf(r3);
  ok(r3.status === 400 && d3.code === 'INVALID_FIELD', '非法 size 格式 → 400');

  const r4 = await handleGenerate(req('/api/ai/generate', { action: 'query', model: 'cogvideox-flash' }), env);
  const d4 = await jsonOf(r4);
  ok(r4.status === 400 && d4.code === 'INVALID_FIELD', 'query 缺少 taskId → 400');

  const huge = JSON.stringify({ action: 'create', model: 'cogview-3-flash', prompt: '圆', pad: 'z'.repeat(70 * 1024) });
  const r5 = await handleGenerate(req('/api/ai/generate', huge), env);
  const d5 = await jsonOf(r5);
  ok(r5.status === 413 && d5.code === 'PAYLOAD_TOO_LARGE', 'generate 请求超 64KB → 413');

  ok(upstreamHits === 0, '所有非法 generate 请求均在调用上游前被拒');

  const okRes = await handleGenerate(req('/api/ai/generate', { action: 'create', model: 'cogview-3-flash', prompt: '正方形', size: '1024x1024' }), env);
  ok(okRes.status === 200 && upstreamHits === 1, '合法生成请求仍可运行');
}

/* ---------------- 5. 错误响应不泄露请求原文 + 校验函数直测 ---------------- */
section('5. 拒绝响应不包含请求原文；三个 Functions 入口已接入校验');
{
  const marker = 'SECRET_BODY_MARKER_424242';
  const res = await handleBoardAi(req('/api/ai/board', { message: 'a'.repeat(8001) + marker }), env);
  const text = await res.text();
  ok(!text.includes(marker), '400 响应体不含请求原文');
  ok(text.includes('"code"') && text.includes('"ok":false'), '错误响应为统一结构');

  const { readFileSync } = await import('node:fs');
  const read = (p) => readFileSync(new URL('..' + p, import.meta.url), 'utf8');
  ok(read('/functions/api/ai/run.js').includes('validateRunPayload'), 'run 入口接入 validateRunPayload');
  ok(read('/functions/api/ai/board.js').includes('validateBoardPayload'), 'board 入口接入 validateBoardPayload');
  ok(read('/functions/api/ai/generate.js').includes('validateGeneratePayload'), 'generate 入口接入 validateGeneratePayload');
  ok(read('/ai/ai-backend.js').includes('validateRunPayload'), 'handleAiRun 直接调用同样校验');
  ok(read('/ai/board-backend.js').includes('validateBoardPayload'), 'handleBoardAi 直接调用同样校验');
  ok(read('/ai/generate-backend.js').includes('validateGeneratePayload'), 'handleGenerate 直接调用同样校验');

  // 直测字段校验器
  let err = null;
  try { validateRunPayload({ input: [{ type: 'function_call', name: 'a'.repeat(65) }] }); } catch (e) { err = e; }
  ok(err instanceof PayloadError && err.status === 400, 'validateRunPayload 校验 function_call.name 长度');
  err = null;
  try { validateGeneratePayload({ action: 'create', prompt: '圆', taskId: 123 }); } catch (e) { err = e; }
  ok(err instanceof PayloadError && err.status === 400, 'validateGeneratePayload 校验 taskId 类型');
  err = null;
  try { validateBoardPayload({ message: '画', history: [{ role: 'tool', content: 'x' }] }); } catch (e) { err = e; }
  ok(err instanceof PayloadError && err.status === 400, 'validateBoardPayload 校验 history.role');
}

globalThis.fetch = realFetch;

console.log(`\nA-03 请求限额与字段校验：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exit(1);
