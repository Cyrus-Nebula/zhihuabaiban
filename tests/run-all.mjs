#!/usr/bin/env node
/**
 * 全量测试聚合入口（泳道 B · B-02 / TEST-01）。
 *
 * 一条命令跑齐 tests/ 下全部无头套件（架构约束、2D 协议、3D 纯函数与几何、
 * 3D 持久化、AI 鉴权/限额/上游、模型一致性、WebGL 浏览器渲染），逐套件汇总
 * 通过/失败/跳过断言数，任一失败在结尾以非零退出码结束：
 *
 *   npm test                              # 等价 node tests/run-all.mjs
 *   node tests/run-all.mjs --list         # 只列出将被执行的套件，不执行
 *   node tests/run-all.mjs --filter=2d    # 只跑文件名含子串的套件（调试/分批）
 *   node tests/run-all.mjs --bail         # 首个失败即停
 *   TEST_TIMEOUT_MS=600000 node tests/run-all.mjs
 *
 * 约定：
 *   - tests/ 下以 `run-` 开头的文件是运行器/聚合器（含本文件与 run-2d-specs.mjs），
 *     自身不作为套件被发现；其余 `*.mjs` 每个都是可单独 `node` 运行的套件，
 *     以退出码 0 / 非 0 表达成败，并在输出末尾打印通过/失败/跳过统计。
 *   - 统计数字由套件自身输出解析得到；解析不到的套件仍按退出码判定成败，
 *     只在汇总里标注“未输出可解析汇总”，不会篡改通过口径。
 *   - 子进程输出全量捕获，成功套件只落一行摘要，失败套件回放尾部输出便于定位。
 */
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const listOnly = argv.includes('--list');
const bail = argv.includes('--bail');
const filterArg = argv.find((a) => a.startsWith('--filter='));
const filter = filterArg ? filterArg.slice('--filter='.length) : '';
const TIMEOUT_MS = Number(process.env.TEST_TIMEOUT_MS || 300000);
const OUTPUT_TAIL_LINES = 60;

function discover() {
  return readdirSync(HERE)
    .filter((f) => f.endsWith('.mjs') && !f.startsWith('run-') && !f.startsWith('.'))
    .sort()
    .filter((f) => !filter || f.includes(filter));
}

/** 从套件尾部输出解析断言统计；解析不到返回 null 字段。 */
function parseSummary(out) {
  const res = { passed: null, failed: null, skipped: null };
  let m;
  // 中文：通过 N，失败 M[，跳过 K]（兼容“通过 N 项，失败 M 项。”）
  const zh = /通过\s*(\d+)\s*项?\s*[，,]\s*失败\s*(\d+)\s*项?(?:\s*[，,]\s*跳过\s*(\d+))?/g;
  while ((m = zh.exec(out))) {
    res.passed = Number(m[1]);
    res.failed = Number(m[2]);
    res.skipped = m[3] == null ? 0 : Number(m[3]);
  }
  // 中文：N 通过 / M 失败
  const cnSlash = /(\d+)\s*通过\s*\/\s*(\d+)\s*失败/g;
  while ((m = cnSlash.exec(out))) {
    res.passed = Number(m[1]);
    res.failed = Number(m[2]);
    if (res.skipped == null) res.skipped = 0;
  }
  // 英文：passed N, failed M | N passed, M failed | passed N, M failed
  const en = /passed\s*(\d+)\s*[，,]\s*(\d+)\s*failed|(\d+)\s*passed\s*[，,]\s*(\d+)\s*failed|passed\s*(\d+)\s*[，,]\s*failed\s*(\d+)/gi;
  while ((m = en.exec(out))) {
    res.passed = Number(m[1] ?? m[3] ?? m[5]);
    res.failed = Number(m[2] ?? m[4] ?? m[6]);
    if (res.skipped == null) res.skipped = 0;
  }
  // 中文比值：N/M 项断言通过 · N/M 断言通过 · N/M 个脚本通过
  const ratio = /(\d+)\s*\/\s*(\d+)\s*(?:项)?(?:断言|脚本)通过/g;
  while ((m = ratio.exec(out))) {
    res.passed = Number(m[1]);
    res.failed = Number(m[2]) - Number(m[1]);
    if (res.skipped == null) res.skipped = 0;
  }
  return res;
}

function tailLines(text, n) {
  const lines = String(text || '').replace(/\s+$/, '').split('\n');
  return lines.slice(-n).join('\n');
}

const suites = discover();
if (listOnly) {
  if (!suites.length) {
    console.error(`没有匹配的套件（filter=${JSON.stringify(filter)}）`);
    process.exit(1);
  }
  for (const f of suites) console.log(f);
  console.log(`共 ${suites.length} 个套件`);
  process.exit(0);
}
if (!suites.length) {
  console.error(`没有匹配的套件（filter=${JSON.stringify(filter)}）`);
  process.exit(1);
}

console.log(`测试聚合入口：发现 ${suites.length} 个套件 · Node ${process.version} · 单套件超时 ${TIMEOUT_MS}ms`);
const startedAt = Date.now();
const results = [];

for (let i = 0; i < suites.length; i++) {
  const file = suites[i];
  const tag = `[${String(i + 1).padStart(3)}/${suites.length}]`;
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [join(HERE, file)], {
    encoding: 'utf8',
    timeout: TIMEOUT_MS,
    maxBuffer: 64 * 1024 * 1024,
    env: process.env,
  });
  const ms = Date.now() - t0;
  const out = `${r.stdout || ''}\n${r.stderr || ''}`;
  const stats = parseSummary(out);
  const timedOut = r.error && r.error.code === 'ETIMEDOUT';
  const spawnFailed = !!r.error && !timedOut;
  const badExit = r.status !== 0;
  const ok = !timedOut && !spawnFailed && !badExit;
  const entry = { file, ok, status: r.status, timedOut, spawnFailed, ms, stats };
  results.push(entry);

  const statText =
    stats.passed == null
      ? '统计未解析'
      : `通过 ${stats.passed} / 失败 ${stats.failed} / 跳过 ${stats.skipped ?? 0}`;
  const line = `${tag} ${ok ? 'PASS' : 'FAIL'} ${file.padEnd(42)} ${(ms / 1000).toFixed(1).padStart(6)}s  ${statText}`;
  console.log(line);

  if (!ok) {
    const reason = timedOut
      ? `超时 ${TIMEOUT_MS}ms`
      : spawnFailed
        ? `无法启动：${r.error.message}`
        : `exit ${r.status}${r.signal ? ` signal ${r.signal}` : ''}`;
    console.error(`\n--- FAIL 输出尾部：${file}（${reason}）---`);
    console.error(tailLines(out, OUTPUT_TAIL_LINES));
    console.error(`--- end ${file} ---\n`);
    if (bail) break;
  }
}

const failed = results.filter((x) => !x.ok);
const timedOutCount = results.filter((x) => x.timedOut).length;
const spawnFailCount = results.filter((x) => x.spawnFailed).length;
const sum = (key) => results.reduce((a, x) => a + (x.stats[key] ?? 0), 0);
const unparsed = results.filter((x) => x.stats.passed == null).length;
const totalSec = ((Date.now() - startedAt) / 1000).toFixed(1);

console.log('\n================ 测试聚合结果 ================');
console.log(`套件：${results.length} 个 · 通过 ${results.length - failed.length} · 失败 ${failed.length}（含超时 ${timedOutCount}、无法启动 ${spawnFailCount}）`);
console.log(`断言：通过 ${sum('passed')} · 失败 ${sum('failed')} · 跳过 ${sum('skipped')}${unparsed ? `（${unparsed} 个套件未输出可解析汇总，按退出码判定）` : ''}`);
console.log(`耗时：${totalSec}s`);
if (failed.length) {
  console.log('\n失败套件：');
  for (const x of failed) console.log(`  ✗ tests/${x.file}`);
  console.log('\n结论：存在失败，退出码 1');
  process.exit(1);
}
console.log('\n结论：全部通过');
