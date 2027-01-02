/**
 * 模型清单生成器（唯一入口）
 *
 *   node ai/models.gen.mjs
 *
 * 读 ai/models.catalog.json（单一来源），生成：
 *   - ai/models.js  后端 ES module（白名单 / 默认模型 / 查询函数）
 *   - js/models.js  前端经典脚本（window.DAJIAO_MODELS 等）
 *
 * 两个产物都是「生成文件」，不要手改；改模型只改 catalog.json 再跑本脚本。
 * 一致性由 tests/models_consistency.mjs 兜底校验（CI/本地均可跑）。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');

const catalog = JSON.parse(readFileSync(join(HERE, 'models.catalog.json'), 'utf8'));

function validate(cat) {
  const ids = new Set();
  for (const m of cat.models) {
    if (!m.id || typeof m.id !== 'string') throw new Error('模型缺少 id');
    if (ids.has(m.id)) throw new Error('模型 id 重复：' + m.id);
    ids.add(m.id);
    if (!['chat', 'image', 'video'].includes(m.kind)) throw new Error('未知模型类型：' + m.kind);
    if (typeof m.vision !== 'boolean') throw new Error(m.id + ' 缺少 vision 布尔值');
    if (typeof m.async !== 'boolean') throw new Error(m.id + ' 缺少 async 布尔值');
    if (m.kind !== 'chat' && !m.endpoint) throw new Error(m.id + ' 缺少 endpoint');
  }
  const chat = cat.models.filter((m) => m.kind === 'chat');
  const gen = cat.models.filter((m) => m.kind !== 'chat');
  if (!chat.some((m) => m.id === cat.defaultChat)) throw new Error('defaultChat 不在对话模型清单内');
  if (!gen.some((m) => m.id === cat.defaultGeneration)) throw new Error('defaultGeneration 不在生成模型清单内');
  for (const r of cat.retired || []) {
    if (ids.has(r)) throw new Error('已下线模型仍在清单中：' + r);
  }
  return { chat, gen };
}

const { chat, gen } = validate(catalog);

/** 后端对象：字段向后兼容（name / vision / maxInputTokens / path / resultPath / async） */
function backendModel(m) {
  const o = { id: m.id, name: m.label, kind: m.kind, vision: !!m.vision, async: !!m.async };
  if (m.endpoint) o.path = m.endpoint;
  if (m.resultEndpoint) o.resultPath = m.resultEndpoint;
  if (m.maxInputTokens) o.maxInputTokens = m.maxInputTokens;
  if (Array.isArray(m.sizes) && m.sizes.length) o.sizes = m.sizes;
  o.status = m.status || 'active';
  o.deprecatedAt = m.deprecatedAt || null;
  return o;
}

/** 前端对象：只暴露渲染下拉框需要的字段（与既有 js/models.js 形状一致） */
function frontendChat(m) {
  const o = { id: m.id, name: m.label, vision: !!m.vision };
  if (m.maxInputTokens) o.maxInputTokens = m.maxInputTokens;
  return o;
}
function frontendGen(m) {
  return { id: m.id, name: m.label, kind: m.kind, async: !!m.async };
}

const j = (v) => JSON.stringify(v);
const header = `/**
 * ⚠️ 本文件为自动生成，请勿手改。
 * 单一来源：ai/models.catalog.json（版本 ${catalog.version}，核对日期 ${catalog.checkedAt}）
 * 重新生成：node ai/models.gen.mjs
 * 一致性校验：node tests/models_consistency.mjs
 */`;

const aiOut = `${header}
/**
 * 可用模型清单（智谱 · 普惠档位）——后端白名单
 *
 * 分两类，端点与协议不同，不能混用：
 *   A. 对话模型 FREE_MODELS —— 走 {baseUrl}/chat/completions，
 *      供首页 / 2D 画板 / SDK 编辑器 / 3D 画板的作图与查询链路使用。
 *   B. 生成模型 GENERATION_MODELS —— 走独立的文生图 / 文生视频端点，
 *      由 ai/generate-backend.js 单独封装，绝不塞进对话下拉框。
 *
 * vision: true 表示可接收图片输入（前端据此显示上传按钮）。
 */
export const MODEL_CATALOG_VERSION = ${j(catalog.version)};

export const FREE_MODELS = ${j(chat.map(backendModel))};

export const DEFAULT_MODEL = ${j(catalog.defaultChat)};

export const GENERATION_MODELS = ${j(gen.map(backendModel))};

export const DEFAULT_GENERATION_MODEL = ${j(catalog.defaultGeneration)};

export function findModel(id) {
  return FREE_MODELS.find((m) => m.id === id) || null;
}

export function supportsVision(id) {
  const m = findModel(id);
  return !!(m && m.vision);
}

// 前端传来的 model 只接受白名单内的 id；非法值返回 null，由调用方回退默认模型
export function resolveModel(requested) {
  if (typeof requested !== 'string') return null;
  const id = requested.trim();
  return findModel(id) ? id : null;
}

export function findGenerationModel(id) {
  return GENERATION_MODELS.find((m) => m.id === id) || null;
}

// 生成模型同样只接受白名单内的 id；非法值返回 null
export function resolveGenerationModel(requested) {
  if (typeof requested !== 'string') return null;
  const id = requested.trim();
  return findGenerationModel(id) ? id : null;
}
`;

const jsOut = `${header}
/**
 * 前端 AI 模型清单（经典脚本，挂 window.DAJIAO_MODELS）
 * 由 ai/models.catalog.json 生成，与后端 ai/models.js 同源。
 *
 * vision: true 的模型才显示「📷 图片」上传按钮（看图复原几何图形）。
 * 生成模型单独挂 window.DAJIAO_GENERATION_MODELS，不进作图下拉框——
 * 它们走的是文生图 / 文生视频端点，不是对话端点。
 */
window.DAJIAO_MODELS = ${j(chat.map(frontendChat))};
window.DAJIAO_DEFAULT_MODEL = ${j(catalog.defaultChat)};

window.DAJIAO_GENERATION_MODELS = ${j(gen.map(frontendGen))};
window.DAJIAO_DEFAULT_GENERATION_MODEL = ${j(catalog.defaultGeneration)};
`;

writeFileSync(join(HERE, 'models.js'), aiOut);
writeFileSync(join(ROOT, 'js', 'models.js'), jsOut);
console.log(
  `已生成 ai/models.js 与 js/models.js：对话 ${chat.length} 款、生成 ${gen.length} 款（catalog ${catalog.version}）`
);
