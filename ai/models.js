/**
 * ⚠️ 本文件为自动生成，请勿手改。
 * 单一来源：ai/models.catalog.json（版本 2027-01-02，核对日期 2026-11-28）
 * 重新生成：node ai/models.gen.mjs
 * 一致性校验：node tests/models_consistency.mjs
 */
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
export const MODEL_CATALOG_VERSION = "2027-01-02";

export const FREE_MODELS = [{"id":"glm-4.7-flash","name":"GLM-4.7-Flash","kind":"chat","vision":false,"async":false,"status":"active","deprecatedAt":null},{"id":"glm-4.5-flash","name":"GLM-4.5-Flash","kind":"chat","vision":false,"async":false,"status":"active","deprecatedAt":null},{"id":"glm-4-flash-250414","name":"GLM-4-Flash-250414","kind":"chat","vision":false,"async":false,"status":"active","deprecatedAt":null},{"id":"glm-4.6v-flash","name":"GLM-4.6V-Flash（视觉）","kind":"chat","vision":true,"async":false,"status":"active","deprecatedAt":null},{"id":"glm-4.1v-thinking-flash","name":"GLM-4.1V-Thinking-Flash（视觉）","kind":"chat","vision":true,"async":false,"status":"active","deprecatedAt":null},{"id":"glm-4v-flash","name":"GLM-4V-Flash（视觉）","kind":"chat","vision":true,"async":false,"maxInputTokens":16384,"status":"active","deprecatedAt":null}];

export const DEFAULT_MODEL = "glm-4.7-flash";

export const GENERATION_MODELS = [{"id":"cogview-3-flash","name":"CogView-3-Flash（文生图）","kind":"image","vision":false,"async":false,"path":"/images/generations","sizes":["1024x1024","768x1344","864x1152","1344x768","1152x864","1440x720","720x1440"],"status":"active","deprecatedAt":null},{"id":"cogvideox-flash","name":"CogVideoX-Flash（文生视频）","kind":"video","vision":false,"async":true,"path":"/videos/generations","resultPath":"/async-result/","status":"active","deprecatedAt":null}];

export const DEFAULT_GENERATION_MODEL = "cogview-3-flash";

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
