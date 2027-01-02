/**
 * 路线B · 普惠 AI 后端核心（Pages Function / 本地 Node 代理共用）
 *
 * 与 ai/ai-backend.js（路线A的 SSE 翻译层）相互独立，互不影响。
 *
 * 流程：
 *   1. 接收画板页发来的 {message, context, history, model?, image?}
 *   2. 调用任意当前 LLM（默认智谱 GLM-4.7-Flash，OpenAI 兼容协议）
 *   3. 从回复中提取 {"message": "...", "commands": [...]}（多层容错：围栏/裸JSON/
 *      多候选/截断修复/命令级打捞，模型输出不完整也尽量救回已完成部分）
 *   4. 返回 {ok, message, commands}
 *
 * model：前端下拉框可切换（白名单见 ai/models.js），非法值回退默认。
 * image：视觉模型（白名单里 vision:true 的 3 款）可传 dataURL，按 OpenAI 多模态格式发送，
 *        实现"上传图片 -> 按图复原几何图形"；非视觉模型自动忽略图片。
 *
 * 环境变量：
 *   LLM_BASE_URL  默认 https://open.bigmodel.cn/api/paas/v4
 *   LLM_API_KEY   当前 LLM 的 Key（只放服务端）
 *   LLM_MODEL     默认 glm-4.7-flash
 */

import {
  BOARD_SYSTEM_PROMPT, BOARD3D_SYSTEM_PROMPT, BOARD3D_MEASURE_PROMPT, BOARD3D_MEASURE_LABEL_PROMPT,
  BOARD3D_TRANSFORM_PROMPT, BOARD3D_BATCH_PROMPT, BOARD3D_DUPLICATE_PROMPT, BOARD3D_RADIAL_PROMPT,
  BOARD3D_MIRROR_PROMPT, BOARD3D_GRID_PROMPT, BOARD3D_ALIGN_PROMPT, BOARD3D_HELIX_PROMPT,
  BOARD3D_BEZIER_PROMPT, BOARD3D_ARC_PROMPT, BOARD3D_POLYHEDRON_PROMPT, BOARD3D_ALIGN_MULTI_PROMPT,
  BOARD3D_REVOLVE_PROMPT, BOARD3D_TORUS_PROMPT, BOARD3D_ELLIPSOID_PROMPT, BOARD3D_CAPSULE_PROMPT, BOARD3D_TUBE_PROMPT, BOARD3D_PRISM_PROMPT, BOARD3D_PYRAMID_PROMPT, BOARD3D_FRUSTUM_PROMPT, BOARD3D_VECTOR_PROMPT, BOARD3D_CONE_PROMPT, BOARD3D_CYLINDER_PROMPT, BOARD3D_PLANE_PROMPT, BOARD3D_CONEFRUSTUM_PROMPT, BOARD3D_DIHEDRAL_PROMPT, BOARD3D_LINEPLANE_PROMPT, BOARD3D_POINT_PLANE_PROMPT, BOARD3D_SKEWLINE_PROMPT, BOARD3D_LINE_ANGLE_PROMPT, BOARD3D_POINT_LINE_PROMPT, BOARD3D_RELATION_PROMPT, BOARD3D_CIRCUMSPHERE_PROMPT, BOARD3D_INSPHERE_PROMPT, BOARD3D_EULER_PROMPT, BOARD3D_CENTROID_PROMPT, BOARD3D_SOLIDMETRICS_PROMPT, BOARD3D_SECTIONSPHERE_PROMPT, BOARD3D_CIRCUMCIRCLE_PROMPT, BOARD3D_SPHERICALCAP_PROMPT, BOARD3D_SPHERESECTOR_PROMPT, BOARD3D_SPHERICALWEDGE_PROMPT, BOARD3D_SPHERESPHERE_PROMPT, BOARD3D_SECTIONCYLINDER_PROMPT, BOARD3D_SECTIONCONE_PROMPT, BOARD3D_SECTIONPYRAMID_PROMPT, BOARD3D_SECTIONPRISM_PROMPT, BOARD3D_SECTIONCUBOID_PROMPT, isBoard3DIntent, isSkewline3DIntent, isLineangle3DIntent, isPointline3DIntent, isRelation3DIntent, isCircumsphere3DIntent, isInsphere3DIntent, isEuler3DIntent, isCentroid3DIntent, isSolidmetrics3DIntent, isSectionsphere3DIntent, isCircumcircle3DIntent, isSphericalcap3DIntent, isSpheresector3DIntent, isSphericalwedge3DIntent, isSpheresphere3DIntent, isSectioncylinder3DIntent, isSectioncone3DIntent, isSectionpyramid3DIntent, isSectionprism3DIntent, isSectioncuboid3DIntent, BOARD3D_SECTIONOCTAHEDRON_PROMPT, isSectionoctahedron3DIntent, BOARD3D_SECTIONTETRAHEDRON_PROMPT, isSectiontetrahedron3DIntent, BOARD3D_SECTIONICOSAHEDRON_PROMPT, isSectionicosahedron3DIntent, BOARD3D_SECTIONDODECAHEDRON_PROMPT, isSectiondodecahedron3DIntent, BOARD3D_SECTIONPLATONIC_PROMPT, isSectionplatonic3DIntent, BOARD3D_GREATCIRCLE_PROMPT, isGreatcircle3DIntent, BOARD3D_SPHERICALTRIANGLE_PROMPT, isSphericaltriangle3DIntent, BOARD3D_PLANEPLANE_PROMPT, isPlaneplane3DIntent, BOARD3D_THREEVIEW_PROMPT, isThreeview3DIntent, BOARD3D_BISECTORPLANE_PROMPT, isBisectorplane3DIntent,   BOARD3D_DEGUATETRAHEDRON_PROMPT, isDeguatetrahedron3DIntent, BOARD3D_THREEPERP_PROMPT, isThreeperp3DIntent, BOARD3D_TETRAHEDRONVOLUME_PROMPT, isTetrahedronvolume3DIntent, BOARD3D_TETRAHEDRONORTHO_PROMPT, isTetrahedronortho3DIntent, BOARD3D_CUBEBALLS_PROMPT, isCubeballs3DIntent, BOARD3D_MEDIALTETRAHEDRON_PROMPT, isMedialtetrahedron3DIntent, BOARD3D_TETRABALLS_PROMPT, isTetraballs3DIntent, BOARD3D_OCTABALLS_PROMPT, isOctaballs3DIntent, BOARD3D_EXSPHERE_PROMPT, isExsphere3DIntent, BOARD3D_PRISMATOID_PROMPT, isPrismatoid3DIntent, BOARD3D_ICOBALLS_PROMPT, isIcoballs3DIntent, BOARD3D_DODECABALLS_PROMPT, isDodecaballs3DIntent, BOARD3D_DUALPOLYHEDRON_PROMPT, isDualpolyhedron3DIntent, BOARD3D_SURFACEPATH_PROMPT, isSurfacepath3DIntent, BOARD3D_CYLUNFOLD_PROMPT, isCylunfold3DIntent,   BOARD3D_CONEUNFOLD_PROMPT, isConeunfold3DIntent, BOARD3D_INSCRIBEDTETRA_PROMPT, isInscribedtetra3DIntent,   BOARD3D_VARIGNON_PROMPT, isVarignon3DIntent, BOARD3D_FRUSTUNFOLD_PROMPT, isFrustunfold3DIntent, BOARD3D_DISPHENOID_PROMPT, isDisphenoid3DIntent, BOARD3D_PLATONICDIHEDRAL_PROMPT, isPlatonicdihedral3DIntent, BOARD3D_APOLLONIUS_PROMPT, isApollonius3DIntent, BOARD3D_ZUHENG_PROMPT, isZuheng3DIntent, BOARD3D_ZUHENGZONE_PROMPT, isZuhengzone3DIntent, BOARD3D_ZUHENGWEDGE_PROMPT, isZuhengwedge3DIntent, BOARD3D_ZUHENGSECTOR_PROMPT, isZuhengsector3DIntent, BOARD3D_ARCHIMEDES_PROMPT, isArchimedes3DIntent, BOARD3D_PARABOLOID_PROMPT, isParaboloid3DIntent, BOARD3D_PAPPUS_PROMPT, isPappus3DIntent, BOARD3D_STEINMETZ_PROMPT, isSteinmetz3DIntent, BOARD3D_TRICYLINDER_PROMPT, isTricylinder3DIntent, BOARD3D_SPHEREZONE_PROMPT, isSpherezone3DIntent, BOARD3D_DANDELIN_PROMPT, isDandelin3DIntent, BOARD3D_DANDELINHYPER_PROMPT, isDandelinHyper3DIntent, BOARD3D_DANDELINPARA_PROMPT, isDandelinPara3DIntent, BOARD3D_VIVIANI_PROMPT, isViviani3DIntent, BOARD3D_LOXODROME_PROMPT, isLoxodrome3DIntent, BOARD3D_CONICDIRECTRIX_PROMPT, isConicdirectrix3DIntent, BOARD3D_TORUSKNOT_PROMPT, isTorusKnot3DIntent, BOARD3D_HELICOID_PROMPT, isHelicoid3DIntent, BOARD3D_CATENOID_PROMPT, isCatenoid3DIntent, BOARD3D_MOBIUS_PROMPT, isMobius3DIntent, BOARD3D_HYPERBOLOID_PROMPT, isHyperboloid3DIntent, BOARD3D_SADDLE_PROMPT, isSaddle3DIntent, BOARD3D_ENNEPER_PROMPT, isEnneper3DIntent, BOARD3D_PSEUDOSPHERE_PROMPT, isPseudosphere3DIntent, BOARD3D_TWOHYPERBOLOID_PROMPT, isTwohyperboloid3DIntent, BOARD3D_DINI_PROMPT, isDini3DIntent, BOARD3D_KLEINBOTTLE_PROMPT, isKleinBottle3DIntent, BOARD3D_ROMANSURFACE_PROMPT, isRomanSurface3DIntent, BOARD3D_SCHERK_PROMPT, isScherk3DIntent, BOARD3D_SCHERK2ND_PROMPT, isScherk2nd3DIntent, BOARD3D_CLELIA_PROMPT, isClelia3DIntent, BOARD3D_VILLARCEAU_PROMPT, isVillarceau3DIntent, BOARD3D_TORUSLINK_PROMPT, isTorusLink3DIntent, BOARD3D_CONJ_ENNEPER_PROMPT, isConjugateEnneper3DIntent, BOARD3D_BOY_PROMPT, isBoy3DIntent, BOARD3D_CROSSCAP_PROMPT, isCrossCap3DIntent, BOARD3D_TORUSGEODESIC_PROMPT, isTorusGeodesic3DIntent, BOARD3D_TORUSGEODESICLINK_PROMPT, isTorusGeodesicLink3DIntent, BOARD3D_WHITNEY_PROMPT, isWhitneyUmbrella3DIntent, BOARD3D_UNDULOID_PROMPT, isUnduloid3DIntent, BOARD3D_NODOID_PROMPT, isNodoid3DIntent,   BOARD3D_BOUR_PROMPT, isBour3DIntent, BOARD3D_DUPINCYCLIDE_PROMPT, isDupinCyclide3DIntent, BOARD3D_PLUCKERCONOID_PROMPT, isPluckerConoid3DIntent,   BOARD3D_CAYLEY_PROMPT, isCayley3DIntent, BOARD3D_WALLIS_PROMPT, isWallis3DIntent, BOARD3D_BOHEMIAN_PROMPT, isBohemian3DIntent, BOARD3D_MONKEY_PROMPT, isMonkeySaddle3DIntent, BOARD3D_TESSERACT_PROMPT, isTesseract3DIntent, BOARD3D_SIXTEENCELL_PROMPT, isSixteencell3DIntent, BOARD3D_TWENTYFOURCELL_PROMPT, isTwentyfourcell3DIntent, BOARD3D_SIXHUNDREDCELL_PROMPT, isSixhundredcell3DIntent, BOARD3D_ONEHUNDREDTWENTYCELL_PROMPT, isOnehundredtwentycell3DIntent, BOARD3D_CLEBSCH_PROMPT, isClebsch3DIntent, BOARD3D_HOPF_PROMPT, isHopf3DIntent, BOARD3D_PENTACHORON_PROMPT, isPentachoron3DIntent, BOARD3D_DARBOUX_PROMPT, isDarboux3DIntent, BOARD3D_KUSNER_PROMPT, isKusner3DIntent, BOARD3D_HENNEBERG_PROMPT, isHenneberg3DIntent
    } from './board-prompt.js';
import { DEFAULT_MODEL, resolveModel, supportsVision, findModel } from './models.js';
import {
  fetchWithTimeout, readBodyText, UpstreamError, upstreamErrorBody, upstreamErrorStatus,
  timeoutFromEnv, DEFAULT_TIMEOUT_MS, DEFAULT_BODY_TIMEOUT_MS,
} from './upstream.js';
import { readJsonLimited, validateBoardPayload, payloadErrorResponse } from './shared/request.js';

// 3D 分支（独立自主 3D 画板任务）：/api/ai/board 同时服务 2D 与 3D 画板，
// 按 mode 选用不同的系统提示词；2D 主干（BOARD_SYSTEM_PROMPT / extractResult）保持原语义。

const DEFAULT_BASE_URL = 'https://open.bigmodel.cn/api/paas/v4';

// 图片 dataURL 长度上限（约 5MB 文件 base64 后的量级），超出直接拒绝
const MAX_IMAGE_CHARS = 7 * 1024 * 1024;

/* ---------- 短上下文模型输入预算 ---------- */
// 少数可用模型（GLM-4V-Flash 16K）会被 2D 系统提示词撑爆，上游报
// "inputs tokens + max_new_tokens must be <= 16384"。按中文约 1.9 字符/token 估算，
// 留 2048 tokens 给输出与余量；超限时保留系统提示词头尾（输出格式/命令协议在头部，
// 图片规则/对话式修改在尾部），省略中间示例与细则。
// 未标注 maxInputTokens 的模型一律不裁剪——现有 7 款里只有 1 款走这条分支，零回归。
const CHARS_PER_TOKEN = 1.9;
function inputBudget(modelId) {
  const m = findModel(modelId);
  return m && m.maxInputTokens ? Math.floor((m.maxInputTokens - 2048) * CHARS_PER_TOKEN) : null;
}
function fitPrompt(prompt, budget) {
  if (!budget || prompt.length <= budget) return prompt;
  const head = Math.floor(budget * 0.68);
  const tail = budget - head - 90;
  return prompt.slice(0, head)
    + '\n\n…（为适配短上下文模型，此处省略部分示例与细则；输出格式、命令协议与图片规则见前后文）…\n\n'
    + prompt.slice(-tail);
}

/* ---------- 万能 JSON 提取（多层容错） ---------- */

// 去掉 markdown 代码围栏（```json ... ``` / ``` ... ```）
function stripFences(text) {
  return String(text || '').replace(/```[a-zA-Z0-9_-]*\s*/g, '').replace(/```/g, '');
}

// 清洗字符串字面量里的裸控制字符（JSON.parse 不接受字符串内出现字面 \n \r \t）
function sanitizeControlChars(s) {
  let out = '';
  let inStr = false;
  let esc = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) { out += ch; esc = false; continue; }
      if (ch === '\\') { out += ch; esc = true; continue; }
      if (ch === '"') { out += ch; inStr = false; continue; }
      if (ch === '\n') { out += '\\n'; continue; }
      if (ch === '\r') { out += '\\r'; continue; }
      if (ch === '\t') { out += '\\t'; continue; }
      if (s.charCodeAt(i) < 0x20) continue; // 其他控制字符直接剔除
      out += ch;
    } else {
      if (ch === '"') inStr = true;
      out += ch;
    }
  }
  return out;
}

// 修掉 } ] 前面的尾随逗号
function fixTrailingCommas(s) {
  return s.replace(/,\s*([}\]])/g, '$1');
}

// 宽松 parse：先原样，再清洗控制字符 + 修尾随逗号
function tryParseLoose(text) {
  const s = String(text || '').trim();
  if (!s) return null;
  try { return JSON.parse(s); } catch (_) { /* 继续 */ }
  try { return JSON.parse(fixTrailingCommas(sanitizeControlChars(s))); } catch (_) { /* 继续 */ }
  return null;
}

// 收集文本中完整配对的 {...} 候选（字符串感知）。
// isGood(cand) 为真的候选整段跳过；不好的候选从起点后一位继续往里扫，
// 这样外层坏了（未转义引号等）也能把内部完整的子对象捞出来。
function collectJsonCandidates(s, isGood) {
  const cands = [];
  const n = s.length;
  const good = typeof isGood === 'function' ? isGood : () => true;
  for (let i = 0; i < n; i++) {
    if (s[i] !== '{') continue;
    let depth = 0;
    let inStr = false;
    let esc = false;
    let end = -1;
    for (let j = i; j < n; j++) {
      const ch = s[j];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) { end = j; break; }
      }
    }
    if (end > 0) {
      const cand = s.slice(i, end + 1);
      cands.push(cand);
      if (good(cand)) i = end; // 整段跳过，继续找下一个
      // 候选不好：不从 end 跳，从 i+1 继续往里找完整子对象
    }
    // 找不到配对（截断）：同样从 i+1 继续
  }
  return cands;
}

// 截断修复：按扫描结果补齐未闭合的字符串/数组/对象
function repairTruncated(s) {
  const stack = [];
  let inStr = false;
  let esc = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{' || ch === '[') stack.push(ch);
    else if (ch === '}' || ch === ']') stack.pop();
  }
  let out = s;
  if (inStr) out += '"';
  while (stack.length) {
    const c = stack.pop();
    out += c === '{' ? '}' : ']';
  }
  return out;
}

// 从任意文本里提取 message 字段（字符串感知的懒匹配）
function salvageMessage(s) {
  const m = /"message"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(s);
  if (!m) return '';
  try { return JSON.parse('"' + m[1] + '"'); } catch (_) { return m[1]; }
}

// 点类命令坐标不全的一律丢弃（AI 截断最常见的残缺就是最后一个点缺 x/y）
function commandUsable(c) {
  if (!c || typeof c !== 'object' || typeof c.op !== 'string') return false;
  if ((c.op === 'point' || c.op === 'glider') && !(typeof c.x === 'number' && typeof c.y === 'number')) return false;
  return true;
}

// 提取 message + commands，按容错等级逐层降级：
//   1. 全文直接 parse → 2. 去围栏 → 3. 平衡候选逐个 parse →
//   4. 截断修复 → 5. 命令级打捞（救回多少算多少）
export function extractResult(text) {
  const raw = String(text || '');
  let obj = null;

  obj = tryParseLoose(raw);
  if (!obj) obj = tryParseLoose(stripFences(raw));
  if (!obj) {
    const parses = (c) => tryParseLoose(c) !== null;
    const cand = collectJsonCandidates(raw, parses).find(parses);
    if (cand) obj = tryParseLoose(cand);
  }
  if (!obj) {
    for (const cand of collectJsonCandidates(raw)) {
      obj = tryParseLoose(repairTruncated(cand));
      if (obj) break;
    }
  }
  if (!obj) obj = tryParseLoose(repairTruncated(stripFences(raw)));

  let message = '';
  let commands = null; // null = 没找到 commands 字段
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    message = typeof obj.message === 'string' ? obj.message : '';
    if (Array.isArray(obj.commands)) commands = obj.commands;
    else {
      // 容忍 {"cmds": [...]} / {"ops": [...]} 等变体键
      for (const k of ['cmds', 'ops', 'actions', 'steps']) {
        if (Array.isArray(obj[k])) { commands = obj[k]; break; }
      }
    }
  }

  // 没救到对象，或对象里既无 message 也无 commands → 命令级打捞
  if (!obj || (!message && (!commands || !commands.length))) {
    const salvaged = collectJsonCandidates(stripFences(raw), (c) => {
      const o = tryParseLoose(c);
      return !!o && typeof o.op === 'string';
    })
      .map((cand) => tryParseLoose(cand))
      .filter((o) => o && typeof o.op === 'string');
    if (salvaged.length) {
      commands = salvaged;
      if (!message) message = salvageMessage(raw);
      obj = { message, commands };
    }
  }

  if (!obj || typeof obj !== 'object') return null;
  if (!Array.isArray(commands)) commands = [];
  commands = commands.filter(commandUsable);

  if (!message && !commands.length) return null;
  return { message, commands };
}

/* ---------- 3D 分支：协议选择（纯函数，便于无头回归） ---------- */

/**
 * 决定本次请求用 2D 还是 3D 命令协议。
 *
 * 设计原则：默认行为与 3D 分支落地前完全一致（2D），避免影响既有 2D 画板：
 *   - payload.mode 显式给 '3d' / '2d' → 直接采用（3D 画板前端固定传 '3d'）；
 *   - 未显式给 mode 时，只有前端同时显式开启 detect3d:true 且命中立体意图才切 3D。
 * 即「检测 3D 意图 → 使用 3D 命令集」这条链路存在且可用，但不会误伤 2D 请求。
 */
export function resolveBoardMode(payload, message) {
  const p = payload && typeof payload === 'object' ? payload : {};
  if (p.mode === '3d' || p.mode === '2d') return p.mode;
  return p.detect3d === true && (isBoard3DIntent(message) || isSkewline3DIntent(message) || isLineangle3DIntent(message) || isPointline3DIntent(message) || isRelation3DIntent(message) || isCircumsphere3DIntent(message) || isInsphere3DIntent(message) || isEuler3DIntent(message) || isCentroid3DIntent(message) || isSolidmetrics3DIntent(message) || isSectionsphere3DIntent(message) || isCircumcircle3DIntent(message) || isSphericalcap3DIntent(message) || isSpheresector3DIntent(message) || isSphericalwedge3DIntent(message) || isSpheresphere3DIntent(message) || isSectioncylinder3DIntent(message) || isSectioncone3DIntent(message) || isSectionpyramid3DIntent(message) || isSectionprism3DIntent(message) || isSectioncuboid3DIntent(message) || isSectionoctahedron3DIntent(message) || isSectiontetrahedron3DIntent(message) || isSectionicosahedron3DIntent(message) || isSectiondodecahedron3DIntent(message) || isSectionplatonic3DIntent(message) || isGreatcircle3DIntent(message) || isSphericaltriangle3DIntent(message) || isPlaneplane3DIntent(message) || isThreeview3DIntent(message) || isBisectorplane3DIntent(message) || isDeguatetrahedron3DIntent(message) || isThreeperp3DIntent(message) || isTetrahedronvolume3DIntent(message) || isTetrahedronortho3DIntent(message) || isCubeballs3DIntent(message) || isMedialtetrahedron3DIntent(message) || isTetraballs3DIntent(message) || isOctaballs3DIntent(message) || isExsphere3DIntent(message) || isPrismatoid3DIntent(message) || isIcoballs3DIntent(message) || isDodecaballs3DIntent(message) || isDualpolyhedron3DIntent(message) || isSurfacepath3DIntent(message) || isCylunfold3DIntent(message) || isConeunfold3DIntent(message) || isInscribedtetra3DIntent(message) || isVarignon3DIntent(message) || isFrustunfold3DIntent(message) || isDisphenoid3DIntent(message) || isPlatonicdihedral3DIntent(message) || isApollonius3DIntent(message) || isZuheng3DIntent(message) || isZuhengzone3DIntent(message) || isZuhengwedge3DIntent(message) || isZuhengsector3DIntent(message) || isArchimedes3DIntent(message) || isParaboloid3DIntent(message) || isPappus3DIntent(message) || isSteinmetz3DIntent(message) || isTricylinder3DIntent(message) || isSpherezone3DIntent(message) || isDandelin3DIntent(message) || isDandelinHyper3DIntent(message) || isDandelinPara3DIntent(message) || isViviani3DIntent(message) || isLoxodrome3DIntent(message) || isConicdirectrix3DIntent(message) || isTorusKnot3DIntent(message) || isHelicoid3DIntent(message) || isCatenoid3DIntent(message) || isMobius3DIntent(message) || isHyperboloid3DIntent(message) || isSaddle3DIntent(message) || isEnneper3DIntent(message) || isPseudosphere3DIntent(message) || isTwohyperboloid3DIntent(message) || isDini3DIntent(message) || isKleinBottle3DIntent(message) || isRomanSurface3DIntent(message) || isScherk3DIntent(message) || isScherk2nd3DIntent(message) || isClelia3DIntent(message) || isVillarceau3DIntent(message) || isTorusLink3DIntent(message) || isConjugateEnneper3DIntent(message) || isBoy3DIntent(message) || isCrossCap3DIntent(message) || isTorusGeodesic3DIntent(message) || isTorusGeodesicLink3DIntent(message) || isWhitneyUmbrella3DIntent(message) || isUnduloid3DIntent(message) || isNodoid3DIntent(message) || isBour3DIntent(message) || isDupinCyclide3DIntent(message) || isPluckerConoid3DIntent(message) || isCayley3DIntent(message) || isWallis3DIntent(message) || isBohemian3DIntent(message) || isMonkeySaddle3DIntent(message) || isTesseract3DIntent(message) || isSixteencell3DIntent(message) || isTwentyfourcell3DIntent(message) || isSixhundredcell3DIntent(message) || isOnehundredtwentycell3DIntent(message) || isClebsch3DIntent(message) || isHopf3DIntent(message) || isPentachoron3DIntent(message) || isDarboux3DIntent(message) || isKusner3DIntent(message) || isHenneberg3DIntent(message)) ? '3d' : '2d';
}

/* ---------- 主入口 ---------- */
export async function handleBoardAi(request, env, ctx = {}) {
  // 入口 guard 已读取并校验过请求体时直接复用，避免重复消费流
  let payload;
  if (ctx && ctx.payload && typeof ctx.payload === 'object') {
    payload = ctx.payload;
  } else {
    try {
      const parsed = await readJsonLimited(request, 8 * 1024 * 1024);
      validateBoardPayload(parsed.payload, parsed.rawBytes);
      payload = parsed.payload;
    } catch (e) {
      return payloadErrorResponse(e);
    }
  }

  // 模型优先级：前端下拉框（白名单校验）> 环境变量 LLM_MODEL > 内置默认
  const cfg = {
    baseUrl: (env.LLM_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, ''),
    apiKey: env.LLM_API_KEY || '',
    model: resolveModel(payload.model) || env.LLM_MODEL || DEFAULT_MODEL,
  };

  if (!cfg.apiKey) {
    return json({ ok: false, error: 'LLM_API_KEY 未配置：请在部署环境变量中填入当前 LLM 的 Key（智谱/GLM、Gemini 等）' }, 500);
  }

  const message = String(payload.message || '').trim();
  if (!message && !payload.image) return json({ ok: false, error: 'message 不能为空' }, 400);

  // 3D 分支：按显式 mode（或显式开启的意图检测）选择 2D / 3D 命令协议。
  // 3D 提示词 = 既有 7 条命令（BOARD3D_SYSTEM_PROMPT）+ 2026-11-14 追加段
  // （measure3d 空间量测 / 结果回注标注）+ 2026-11-15 追加段（transform3d 相对变换）
  // + 2026-11-15 追加段（transform3d 的 ids 批量写法）
  // + 2026-11-16 追加段（duplicate3d 复制对象）
  // + 2026-11-16 追加段（radial3d 环形阵列）
  // + 2026-11-16 追加段（mirror3d 镜像复制）
  // + 2026-11-17 追加段（grid3d 矩形 / 立体网格阵列）；
  // + 2026-11-17 追加段（align3d 多对象对齐 / 等距分布）；
  // + 2026-11-17 追加段（helix3d 空间螺旋线 / 弹簧）；
  // + 2026-11-17 追加段（bezier3d 空间贝塞尔曲线）；
  // + 2026-11-19 追加段（align3d 多轴同时对齐）；
  // + 2026-11-19 追加段（revolve3d 旋转体 / 回转面）；
  // + 2026-11-19 追加段（torus3d 圆环面 / 轮胎面）；
  // + 2026-11-20 追加段（ellipsoid3d 椭球）；
  // + 2026-11-22 追加段（pyramid3d 通用棱锥 / 斜棱锥）；
  // + 2026-11-24 追加段（pointplane3d 点到平面的距离）；
  // + 2026-11-25 追加段（skewline3d 两条空间直线的公垂线与距离）；
  // + 2026-11-25 追加段（lineangle3d 两空间直线夹角 / 异面直线所成角）；
  // + 2026-11-25 追加段（pointline3d 点到空间直线的距离）；+ 2026-11-26 追加段（circumsphere3d / insphere3d / euler3d 外接球、内切球与欧拉不等式）；
  // 新段一律拼在末尾：fitPrompt 按短上下文裁剪时保留尾部，追加段不会被截掉。+ 2026-11-27 solidmetrics3d 正多面体内外接球 / 棱长 / 欧拉公式。
  // 2D 主干提示词逐字不变、零回归。
  const mode = resolveBoardMode(payload, message);
  const budget = inputBudget(cfg.model);
  const systemPrompt = fitPrompt(
    mode === '3d'
      ? BOARD3D_SYSTEM_PROMPT + BOARD3D_MEASURE_PROMPT + BOARD3D_MEASURE_LABEL_PROMPT + BOARD3D_TRANSFORM_PROMPT + BOARD3D_BATCH_PROMPT + BOARD3D_DUPLICATE_PROMPT + BOARD3D_RADIAL_PROMPT + BOARD3D_MIRROR_PROMPT + BOARD3D_GRID_PROMPT + BOARD3D_ALIGN_PROMPT + BOARD3D_HELIX_PROMPT + BOARD3D_BEZIER_PROMPT + BOARD3D_ARC_PROMPT + BOARD3D_POLYHEDRON_PROMPT + BOARD3D_ALIGN_MULTI_PROMPT + BOARD3D_REVOLVE_PROMPT + BOARD3D_TORUS_PROMPT + BOARD3D_ELLIPSOID_PROMPT + BOARD3D_CAPSULE_PROMPT + BOARD3D_TUBE_PROMPT + BOARD3D_PRISM_PROMPT + BOARD3D_PYRAMID_PROMPT + BOARD3D_FRUSTUM_PROMPT + BOARD3D_VECTOR_PROMPT + BOARD3D_CONE_PROMPT + BOARD3D_CYLINDER_PROMPT + BOARD3D_PLANE_PROMPT + BOARD3D_CONEFRUSTUM_PROMPT + BOARD3D_DIHEDRAL_PROMPT + BOARD3D_LINEPLANE_PROMPT + BOARD3D_POINT_PLANE_PROMPT + BOARD3D_SKEWLINE_PROMPT + BOARD3D_LINE_ANGLE_PROMPT + BOARD3D_POINT_LINE_PROMPT + BOARD3D_RELATION_PROMPT + BOARD3D_CIRCUMSPHERE_PROMPT + BOARD3D_INSPHERE_PROMPT + BOARD3D_EULER_PROMPT + BOARD3D_CENTROID_PROMPT + BOARD3D_SOLIDMETRICS_PROMPT + BOARD3D_SECTIONSPHERE_PROMPT + BOARD3D_CIRCUMCIRCLE_PROMPT + BOARD3D_SPHERICALCAP_PROMPT + BOARD3D_SPHERESECTOR_PROMPT + BOARD3D_SPHERICALWEDGE_PROMPT + BOARD3D_SPHERESPHERE_PROMPT + BOARD3D_SECTIONCYLINDER_PROMPT + BOARD3D_SECTIONCONE_PROMPT + BOARD3D_SECTIONPYRAMID_PROMPT + BOARD3D_SECTIONPRISM_PROMPT + BOARD3D_SECTIONCUBOID_PROMPT + BOARD3D_SECTIONOCTAHEDRON_PROMPT + BOARD3D_SECTIONTETRAHEDRON_PROMPT + BOARD3D_SECTIONICOSAHEDRON_PROMPT + BOARD3D_SECTIONDODECAHEDRON_PROMPT + BOARD3D_SECTIONPLATONIC_PROMPT + BOARD3D_GREATCIRCLE_PROMPT + BOARD3D_SPHERICALTRIANGLE_PROMPT + BOARD3D_PLANEPLANE_PROMPT + BOARD3D_THREEVIEW_PROMPT + BOARD3D_BISECTORPLANE_PROMPT + BOARD3D_DEGUATETRAHEDRON_PROMPT + BOARD3D_THREEPERP_PROMPT + BOARD3D_TETRAHEDRONVOLUME_PROMPT + BOARD3D_TETRAHEDRONORTHO_PROMPT + BOARD3D_CUBEBALLS_PROMPT + BOARD3D_MEDIALTETRAHEDRON_PROMPT + BOARD3D_TETRABALLS_PROMPT + BOARD3D_OCTABALLS_PROMPT + BOARD3D_EXSPHERE_PROMPT + BOARD3D_PRISMATOID_PROMPT + BOARD3D_ICOBALLS_PROMPT + BOARD3D_DODECABALLS_PROMPT + BOARD3D_DUALPOLYHEDRON_PROMPT + BOARD3D_SURFACEPATH_PROMPT + BOARD3D_CYLUNFOLD_PROMPT + BOARD3D_CONEUNFOLD_PROMPT + BOARD3D_INSCRIBEDTETRA_PROMPT + BOARD3D_VARIGNON_PROMPT + BOARD3D_FRUSTUNFOLD_PROMPT + BOARD3D_DISPHENOID_PROMPT + BOARD3D_PLATONICDIHEDRAL_PROMPT + BOARD3D_APOLLONIUS_PROMPT + BOARD3D_ZUHENG_PROMPT + BOARD3D_ZUHENGZONE_PROMPT + BOARD3D_ZUHENGWEDGE_PROMPT + BOARD3D_ZUHENGSECTOR_PROMPT + BOARD3D_ARCHIMEDES_PROMPT + BOARD3D_PARABOLOID_PROMPT + BOARD3D_PAPPUS_PROMPT + BOARD3D_STEINMETZ_PROMPT + BOARD3D_TRICYLINDER_PROMPT + BOARD3D_SPHEREZONE_PROMPT + BOARD3D_DANDELIN_PROMPT + BOARD3D_DANDELINHYPER_PROMPT + BOARD3D_DANDELINPARA_PROMPT + BOARD3D_VIVIANI_PROMPT + BOARD3D_LOXODROME_PROMPT + BOARD3D_CONICDIRECTRIX_PROMPT + BOARD3D_TORUSKNOT_PROMPT + BOARD3D_HELICOID_PROMPT + BOARD3D_CATENOID_PROMPT + BOARD3D_MOBIUS_PROMPT + BOARD3D_HYPERBOLOID_PROMPT + BOARD3D_SADDLE_PROMPT + BOARD3D_ENNEPER_PROMPT + BOARD3D_PSEUDOSPHERE_PROMPT + BOARD3D_TWOHYPERBOLOID_PROMPT + BOARD3D_DINI_PROMPT + BOARD3D_KLEINBOTTLE_PROMPT + BOARD3D_ROMANSURFACE_PROMPT + BOARD3D_SCHERK_PROMPT + BOARD3D_SCHERK2ND_PROMPT + BOARD3D_CLELIA_PROMPT + BOARD3D_VILLARCEAU_PROMPT + BOARD3D_TORUSLINK_PROMPT + BOARD3D_CONJ_ENNEPER_PROMPT + BOARD3D_BOY_PROMPT + BOARD3D_CROSSCAP_PROMPT + BOARD3D_TORUSGEODESIC_PROMPT + BOARD3D_TORUSGEODESICLINK_PROMPT + BOARD3D_WHITNEY_PROMPT + BOARD3D_UNDULOID_PROMPT + BOARD3D_NODOID_PROMPT + BOARD3D_BOUR_PROMPT + BOARD3D_DUPINCYCLIDE_PROMPT + BOARD3D_PLUCKERCONOID_PROMPT + BOARD3D_CAYLEY_PROMPT + BOARD3D_WALLIS_PROMPT + BOARD3D_BOHEMIAN_PROMPT + BOARD3D_MONKEY_PROMPT + BOARD3D_TESSERACT_PROMPT + BOARD3D_SIXTEENCELL_PROMPT + BOARD3D_TWENTYFOURCELL_PROMPT + BOARD3D_SIXHUNDREDCELL_PROMPT + BOARD3D_ONEHUNDREDTWENTYCELL_PROMPT + BOARD3D_CLEBSCH_PROMPT + BOARD3D_HOPF_PROMPT + BOARD3D_PENTACHORON_PROMPT + BOARD3D_DARBOUX_PROMPT + BOARD3D_KUSNER_PROMPT + BOARD3D_HENNEBERG_PROMPT
        : BOARD_SYSTEM_PROMPT,
    budget
  );

  // ---- 图片（视觉模型专用）----
  let image = null;
  if (typeof payload.image === 'string' && /^data:image\//i.test(payload.image)) {
    if (payload.image.length > MAX_IMAGE_CHARS) {
      return json({ ok: false, error: '图片太大（上限约 5MB），请压缩后再试' }, 400);
    }
    if (supportsVision(cfg.model)) image = payload.image;
    // 非视觉模型：忽略图片（前端也会隐藏上传按钮，这里兜底）
  }

  const messages = [{ role: 'system', content: systemPrompt }];
  if (Array.isArray(payload.history)) {
    for (const h of payload.history.slice(-10)) {
      if (h && (h.role === 'user' || h.role === 'assistant') && h.content) {
        // 历史可能是多模态数组，只取文本部分，避免 dataURL 把上下文撑爆
        let c = h.content;
        if (Array.isArray(c)) {
          c = c.map((p) => (p && typeof p === 'object' && p.type === 'text' ? p.text : '')).filter(Boolean).join('\n');
        }
        if (c) messages.push({ role: h.role, content: String(c).slice(0, 2000) });
      }
    }
  }
  // 2D 状态快照带坐标/半径/端点/定义域，比旧的 id(类型) 列表长，上限 1000→2400 避免后半段被截断
  // （executor.describe() 自身还有 60 元素 / 2200 字符上限，两道保险）。3D 分支的 context 很短，不受影响。
  const contextLimit = budget ? 800 : 2400;
  const context = payload.context ? `\n\n【${mode === '3d' ? '当前画板对象' : '当前画板元素'}】${String(payload.context).slice(0, contextLimit)}` : '';
  let userText = (message || '请按这张图片复原几何图形') + context;
  if (image) {
    userText += '\n\n【用户上传了图片】请仔细观察图片中的几何图形，按原样用命令复原：先识别元素类型（点/线段/直线/圆/多边形/函数曲线/标注）与相互关系，再输出命令；坐标取近似值即可。';
  } else if (payload.image) {
    userText += '\n\n（注：当前模型不支持图片输入，图片已忽略；请切换到名称里带「视觉」的模型后再试）';
  }
  messages.push({
    role: 'user',
    content: image
      ? [{ type: 'text', text: userText }, { type: 'image_url', image_url: { url: image } }]
      : userText,
  });

  // 智谱文本模型支持 response_format json_object，能显著提升 JSON 合规率；
  // 视觉模型（GLM-4V 系）不支持该参数，不发；个别模型/代理仍报 400 时自动去掉重试一次
  const buildBody = (withJsonFormat) => {
    const b = { model: cfg.model, messages, temperature: 0.2, stream: false };
    if (budget) b.max_tokens = 1024; // 短上下文模型显式封顶输出，避免上游默认更大挤占输入预算
    if (withJsonFormat && !supportsVision(cfg.model) && /bigmodel\.cn/i.test(cfg.baseUrl)) {
      b.response_format = { type: 'json_object' };
    }
    return b;
  };

  // 上游请求治理（AI-03 / C-04）：统一超时 + 客户端取消传播 + 有限重试（仅可重试状态，最多 1 次）
  const timeoutMs = timeoutFromEnv(env.LLM_TIMEOUT_MS, DEFAULT_TIMEOUT_MS);
  const bodyOpts = { timeoutMs: timeoutFromEnv(env.LLM_BODY_TIMEOUT_MS, DEFAULT_BODY_TIMEOUT_MS), signal: request.signal };
  const chatInit = (body) => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.apiKey },
    body: JSON.stringify(body),
  });

  let upstream;
  try {
    upstream = await fetchWithTimeout(cfg.baseUrl + '/chat/completions', chatInit(buildBody(true)), {
      timeoutMs,
      signal: request.signal,
      retries: 1, // 对话请求无副作用：429/502/503 等可重试状态允许重放一次
      retryStatuses: [429, 502, 503, 504],
      maxRetryAfterMs: 2000, // 上游 Retry-After 最多采纳 2s，别把用户挂太久
    });
    if (upstream.status === 400) {
      const errText = await readBodyText(upstream.clone(), bodyOpts).catch(() => '');
      if (/response_format/i.test(errText)) {
        upstream = await fetchWithTimeout(cfg.baseUrl + '/chat/completions', chatInit(buildBody(false)), {
          timeoutMs,
          signal: request.signal,
          retries: 0, // 已因参数降级重来过一次，不再重放，避免 400 循环
        });
      }
    }
  } catch (e) {
    if (e instanceof UpstreamError) {
      return json({ ok: false, ...upstreamErrorBody(e) }, upstreamErrorStatus(e));
    }
    return json({ ok: false, error: 'AI 服务连接失败，请稍后重试', code: 'upstream_network' }, 502);
  }

  let raw = '';
  try {
    raw = await readBodyText(upstream, bodyOpts);
  } catch (e) {
    if (e instanceof UpstreamError) {
      return json({ ok: false, ...upstreamErrorBody(e) }, upstreamErrorStatus(e));
    }
  }
  if (!upstream.ok) {
    // 429 是当前档位的常见限流（并发 1），给用户可操作的提示而不是原始 JSON
    if (upstream.status === 429) {
      console.error('LLM 429 限流：', raw.slice(0, 200));
      return json({ ok: false, error: 'AI 当前访问量过大（当前档位限流），请稍等十几秒重试，或在面板上方切换其他模型' }, 200);
    }
    return json({ ok: false, error: `LLM ${upstream.status}: ${raw.slice(0, 300)}` }, 200);
  }

  let content = '';
  try {
    const data = JSON.parse(raw);
    content = data.choices && data.choices[0] && data.choices[0].message
      ? String(data.choices[0].message.content || '')
      : '';
  } catch (_) {
    content = raw; // 某些代理返回纯文本
  }

  const result = extractResult(content);
  if (!result) {
    // 面向用户的友好提示（原始回复只进服务端日志，不暴露给前端）
    console.error('AI 回复解析失败，原文前 300 字：', content.slice(0, 300));
    return json({ ok: false, error: 'AI 这次没有按格式作答，请重试或换一种描述' }, 200);
  }
  return json({ ok: true, message: result.message, commands: result.commands, mode }, 200);
}

function json(obj, status) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
