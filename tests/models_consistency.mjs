/**
 * 模型清单一致性回归（AI-05 / C-05）
 *
 * 单一来源：ai/models.catalog.json
 * 生成产物：ai/models.js（后端 ES module）、js/models.js（前端经典脚本）
 *
 * 校验：catalog 自洽 → 后端产物与 catalog 一致 → 前端产物与后端一致 →
 *       白名单函数行为 → README 模型清单与 catalog 不矛盾。
 *
 * 运行：node tests/models_consistency.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import * as backend from '../ai/models.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

let passed = 0;
let failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; console.log('  ✓ ' + msg); }
  else { failed++; console.error('  ✗ ' + msg); }
}
function section(t) { console.log('\n' + t); }

const catalog = JSON.parse(read('ai/models.catalog.json'));
const chat = catalog.models.filter((m) => m.kind === 'chat');
const gen = catalog.models.filter((m) => m.kind !== 'chat');

section('1. catalog 自洽');
{
  const ids = catalog.models.map((m) => m.id);
  ok(new Set(ids).size === ids.length, 'catalog 模型 id 无重复');
  ok(catalog.models.every((m) => ['chat', 'image', 'video'].includes(m.kind)), '每个模型 kind 合法');
  ok(chat.some((m) => m.id === catalog.defaultChat), 'defaultChat 在对话模型里');
  ok(gen.some((m) => m.id === catalog.defaultGeneration), 'defaultGeneration 在生成模型里');
  ok(catalog.models.every((m) => typeof m.vision === 'boolean' && typeof m.async === 'boolean'),
    '每个模型都有 vision / async 布尔字段');
  ok((catalog.retired || []).every((r) => !ids.includes(r)), 'retired 列表与在售清单不重叠');
  ok(gen.every((m) => typeof m.endpoint === 'string' && m.endpoint.startsWith('/')),
    '生成模型都有绝对 endpoint');
}

section('2. 后端产物 ai/models.js 与 catalog 一致');
{
  ok(/自动生成/.test(read('ai/models.js')), 'ai/models.js 带「自动生成」标记（禁止手改）');
  ok(
    backend.FREE_MODELS.map((m) => m.id).join(',') === chat.map((m) => m.id).join(','),
    'FREE_MODELS 的 id 序列 == catalog 对话模型'
  );
  ok(
    backend.GENERATION_MODELS.map((m) => m.id).join(',') === gen.map((m) => m.id).join(','),
    'GENERATION_MODELS 的 id 序列 == catalog 生成模型'
  );
  for (const m of chat) {
    const b = backend.FREE_MODELS.find((x) => x.id === m.id);
    ok(!!b && b.name === m.label && b.vision === m.vision && b.kind === 'chat'
      && (b.maxInputTokens || null) === (m.maxInputTokens || null),
      `后端对话模型字段对齐：${m.id}`);
  }
  for (const m of gen) {
    const b = backend.GENERATION_MODELS.find((x) => x.id === m.id);
    ok(!!b && b.name === m.label && b.kind === m.kind && b.async === m.async
      && b.path === m.endpoint && (b.resultPath || null) === (m.resultEndpoint || null),
      `后端生成模型字段对齐：${m.id}`);
  }
  ok(backend.DEFAULT_MODEL === catalog.defaultChat, 'DEFAULT_MODEL 与 catalog 一致');
  ok(backend.DEFAULT_GENERATION_MODEL === catalog.defaultGeneration, 'DEFAULT_GENERATION_MODEL 与 catalog 一致');
  ok(typeof backend.MODEL_CATALOG_VERSION === 'string' && backend.MODEL_CATALOG_VERSION === catalog.version,
    'MODEL_CATALOG_VERSION 与 catalog.version 一致');
}

section('3. 前端产物 js/models.js 与后端一致');
{
  const jsSrc = read('js/models.js');
  ok(/自动生成/.test(jsSrc), 'js/models.js 带「自动生成」标记（禁止手改）');
  const win = {};
  vm.runInNewContext(jsSrc, { window: win }, { filename: 'js/models.js' });

  ok(Array.isArray(win.DAJIAO_MODELS), 'DAJIAO_MODELS 存在且为数组');
  ok(Array.isArray(win.DAJIAO_GENERATION_MODELS), 'DAJIAO_GENERATION_MODELS 存在且为数组');
  ok(win.DAJIAO_MODELS.length === backend.FREE_MODELS.length,
    `前端对话模型数量 == 后端（${backend.FREE_MODELS.length}）`);
  ok(win.DAJIAO_GENERATION_MODELS.length === backend.GENERATION_MODELS.length,
    `前端生成模型数量 == 后端（${backend.GENERATION_MODELS.length}）`);

  for (const b of backend.FREE_MODELS) {
    const f = win.DAJIAO_MODELS.find((x) => x.id === b.id);
    ok(!!f && f.name === b.name && f.vision === b.vision
      && (f.maxInputTokens || null) === (b.maxInputTokens || null),
      `前端对话模型字段对齐：${b.id}（vision=${b.vision}）`);
  }
  for (const b of backend.GENERATION_MODELS) {
    const f = win.DAJIAO_GENERATION_MODELS.find((x) => x.id === b.id);
    ok(!!f && f.name === b.name && f.kind === b.kind && f.async === b.async,
      `前端生成模型字段对齐：${b.id}（kind=${b.kind}, async=${b.async}）`);
  }
  ok(win.DAJIAO_DEFAULT_MODEL === backend.DEFAULT_MODEL, '前端默认对话模型 == 后端');
  ok(win.DAJIAO_DEFAULT_GENERATION_MODEL === backend.DEFAULT_GENERATION_MODEL, '前端默认生成模型 == 后端');
}

section('4. 白名单函数行为（含已下线模型拒绝）');
{
  ok(backend.resolveModel(backend.DEFAULT_MODEL) === backend.DEFAULT_MODEL, '默认模型可解析');
  ok(backend.resolveModel('  glm-4v-flash  ') === 'glm-4v-flash', '模型 id 两端空白被裁剪后仍可解析');
  for (const r of catalog.retired || []) {
    ok(backend.resolveModel(r) === null, `已下线模型被拒绝：${r}`);
    ok(backend.findModel(r) === null, `findModel 不返回已下线模型：${r}`);
  }
  ok(backend.resolveModel('not-a-model') === null, '未知模型返回 null');
  ok(backend.resolveModel(null) === null && backend.resolveModel(123) === null, '非字符串入参返回 null');
  ok(backend.supportsVision('glm-4v-flash') === true, 'glm-4v-flash 支持视觉');
  ok(backend.supportsVision('glm-4.7-flash') === false, 'glm-4.7-flash 不支持视觉');
  ok(backend.resolveGenerationModel('cogview-3-flash') === 'cogview-3-flash', '生成模型可解析');
  ok(backend.resolveGenerationModel('glm-4.7-flash') === null, '对话模型不能当生成模型用');
  const visionCount = backend.FREE_MODELS.filter((m) => m.vision).length;
  ok(visionCount === chat.filter((m) => m.vision).length, `视觉模型数量 == catalog（${visionCount} 款）`);
  ok(backend.FREE_MODELS.every((m) => backend.DEFAULT_MODEL !== undefined && m.id !== 'glm-4-flash'),
    '对话清单里不存在已移除的 glm-4-flash');
}

section('5. README 模型清单与 catalog 不矛盾');
{
  const readme = read('README.md');
  const total = catalog.models.length;
  ok(readme.includes(`全部 ${total} 款模型`), `README 写明「全部 ${total} 款模型」与 catalog 一致`);
  ok(!readme.includes(`全部 ${total - 1} 款模型`), `README 不再出现旧计数「全部 ${total - 1} 款模型」`);
  ok(readme.includes(`${chat.length} 款对话模型`), `README 写明「${chat.length} 款对话模型」`);
  ok(readme.includes(`${gen.length} 款生成模型`), `README 写明「${gen.length} 款生成模型」`);
  for (const m of catalog.models) {
    ok(readme.includes('`' + m.id + '`'), `README 列出在售模型：${m.id}`);
  }
  for (const r of catalog.retired || []) {
    // glm-4-flash 作为 glm-4-flash-250414 的前缀出现是允许的，这里只看“独立成词”的引用
    const re = new RegExp('`' + r + '`|' + r + '(?![\\w-])', 'g');
    const hits = (readme.match(re) || []).filter((t) => t === '`' + r + '`' || t === r);
    ok(hits.length === 0, `README 不再引用已移除模型：${r}`);
  }
  ok(/models\.catalog\.json/.test(readme), 'README 指明模型单一来源 ai/models.catalog.json');
}

console.log(`\n结果：通过 ${passed}，失败 ${failed}`);
process.exit(failed === 0 ? 0 : 1);
