/**
 * 立体画板「惠特尼伞」（whitneyumbrella3d · D125 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（惠特尼伞 / Whitney umbrella —— RP² 浸入奇点的局部规范形，
 *   Hassler Whitney 1943；亦为 D122 交叉帽 pinch 点的标准局部模型）：
 *   参数化（无量纲坐标再乘尺度 a）：
 *     P(u, v) = ( a u,  a u v,  a v² ),   u ∈ [−U, U], v ∈ [−V, V]。
 *
 *   隐式三次方程（a 任意正尺度）：
 *     a y² − x² z = 0。
 *   代入 x=au, y=auv, z=av² 得 a³u²v² − a³u²v² = 0，逐点归属。
 *
 *   自交二重线（半直线）：P(0, v) = P(0, −v) = (0, 0, a v²)，
 *   像为 z 轴非负半直线 H = {(0,0,z) : 0 ≤ z ≤ a V²}；
 *   在 (0, ±v)（v>0）两叶切平面均正则（法向 ∝ (v, ∓1, 0)），
 *   两叶法向夹角 ψ(v) = 2 arctan(1/v)，cos ψ = (v²−1)/(v²+1)，
 *   v=1 时两叶正交（ψ=π/2）。
 *
 *   唯一 pinch 点：r_u × r_v = a²(2v², −2v, u)，
 *   其范数 λ = √(u² + 4v² + 4v⁴)；λ=0 当且仅当 (u,v)=(0,0)，
 *   即 O=(0,0,0) 是全曲面唯一切映射秩退化点（Whitney 伞奇点，
 *   局部切像为 x 轴，与 D122 crosscap 两处 pinch 点同属 RP² 奇点规范形）。
 *
 *   第一 / 第二基本形式（无量纲，λ² = u²+4v²+4v⁴）：
 *     E=1+v², F=uv, G=u²+4v², EG−F²=λ²；
 *     e=0, f=−2v/λ, g=2u/λ；
 *     K(u,v) = −4v²/(a² λ⁴) ≤ 0（仅 v=0 取 0），
 *     H(u,v) = u(1+3v²)/(a λ³)。
 *   与中心差分独立复算逐点核对。
 *
 *   截面 z=c（0<c≤a V²）：两叶为过原点的两条直线 y = ±x√(c/a)，
 *   交角 2 arctan√(c/a)；c=a 时正交（π/2）；z=0 退化为 x 轴，
 *   z<0 无交。面积由两级中点积分 + Richardson 收敛核对。
 *
 *   与既有命令区别：boysurface3d（D121 RP² 无 pinch 浸入、三重点、
 *   Willmore 12π）、crosscap3d（D122 紧致四次交叉帽、两处 pinch、
 *   唯一自交线段）、romansurface3d（D114 6 个 pinch）、kleinbottle3d、
 *   mobius3d、2D 曲线均非「非紧致局部规范形 + 一条自交半直线 + 唯一 pinch」
 *   的三次惠特尼伞。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

export const WHITNEY_A_DEFAULT = 1;
export const WHITNEY_A_MIN = 0.2;
export const WHITNEY_A_MAX = 5;
export const WHITNEY_URANGE_DEFAULT = 1.6;
export const WHITNEY_URANGE_MIN = 0.5;
export const WHITNEY_URANGE_MAX = 4;
export const WHITNEY_VRANGE_DEFAULT = 1.4;
export const WHITNEY_VRANGE_MIN = 0.3;
export const WHITNEY_VRANGE_MAX = 3;
export const WHITNEY_ULINES_DEFAULT = 9;
export const WHITNEY_ULINES_MIN = 3;
export const WHITNEY_ULINES_MAX = 30;
export const WHITNEY_VLINES_DEFAULT = 9;
export const WHITNEY_VLINES_MIN = 3;
export const WHITNEY_VLINES_MAX = 30;
export const WHITNEY_USTEPS_DEFAULT = 24;
export const WHITNEY_USTEPS_MIN = 8;
export const WHITNEY_USTEPS_MAX = 72;
export const WHITNEY_VSTEPS_DEFAULT = 24;
export const WHITNEY_VSTEPS_MIN = 8;
export const WHITNEY_VSTEPS_MAX = 72;
export const WHITNEY_SECTION_COUNT_DEFAULT = 4;
export const WHITNEY_SECTION_COUNT_MIN = 1;
export const WHITNEY_SECTION_COUNT_MAX = 12;
export const WHITNEY_QUAD_LO = 128;
export const WHITNEY_QUAD_HI = 256;
export const WHITNEY_DIFF_H = 1e-4;
export const WHITNEY_CHECK_U = 8;
export const WHITNEY_CHECK_V = 6;
export const WHITNEY_REGULAR_TOL = 0.05;
export const WHITNEY_PINCH_TOL = 1e-9;
export const WHITNEY_IMPLICIT_TOL = 1e-9;
export const WHITNEY_CURV_TOL = 2e-3;
export const WHITNEY_AREA_TOL = 5e-4;
export const WHITNEY_MODE_DEFAULT = 'both';
export const WHITNEY_MODES = Object.freeze(['both', 'surface', 'sections', 'singular']);
export const WHITNEY_AXES = Object.freeze(['x', 'y', 'z']);
export const WHITNEY_VERTEX_SIZE_DEFAULT = 0.09;
export const WHITNEY_VERTEX_SIZE_MIN = 0.01;
export const WHITNEY_VERTEX_SIZE_MAX = 1;
export const WHITNEY_LABEL_LIFT_DEFAULT = 0.15;
export const WHITNEY_FRAME_U_DEFAULT = 0.65;
export const WHITNEY_FRAME_V_DEFAULT = 0.55;
export const WHITNEY_FRAME_SCALE_DEFAULT = 0.4;
export const WHITNEY_FRAME_SCALE_MIN = 0.1;
export const WHITNEY_FRAME_SCALE_MAX = 2;
export const WHITNEY_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#22c55e', '#f59e0b', '#7c3aed', '#64748b', '#222222', '#0ea5e9', '#d97706',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);

/** 局部坐标 (x,y,z) 依轴映射到世界坐标；中心为 center */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/** 局部参数点 P(u,v) = (a u, a u v, a v²) */
export function whitneyPoint(a, u, v) {
  return [a * u, a * u * v, a * v * v];
}

/** 一阶偏导 r_u = (a, a v, 0) */
export function whitneyPartialU(a, u, v) {
  return [a, a * v, 0];
}

/** 一阶偏导 r_v = (0, a u, 2 a v) */
export function whitneyPartialV(a, u, v) {
  return [0, a * u, 2 * a * v];
}

/** 未归一化法向 r_u × r_v = a²(2v², −2v, u) */
export function whitneyNormalVec(a, u, v) {
  return [2 * a * a * v * v, -2 * a * a * v, a * a * u];
}

/** 无量纲切映射最小奇异值 λ = |r_u × r_v| / a² = √(u²+4v²+4v⁴) */
export function whitneyTangentRank(u, v) {
  return Math.sqrt(u * u + 4 * v * v + 4 * v * v * v * v);
}

/** 单位法向（pinch 点返回 [0,0,0]） */
export function whitneyNormal(a, u, v) {
  const w = whitneyNormalVec(a, u, v);
  const n = norm3(w);
  return n < WHITNEY_PINCH_TOL ? [0, 0, 0] : [w[0] / n, w[1] / n, w[2] / n];
}

/** 隐式三次方程残差 a y² − x² z（归一化除以 a³） */
export function whitneyImplicitResidual(a, p) {
  return (a * p[1] * p[1] - p[0] * p[0] * p[2]) / (a * a * a);
}

/** 自交二重线配对残差 |P(0,v) − P(0,−v)| / a */
export function whitneyDoubleLinePairResidual(a, v) {
  const p1 = whitneyPoint(a, 0, v);
  const p2 = whitneyPoint(a, 0, -v);
  return norm3(sub3(p1, p2)) / a;
}

/** 自交半直线 (0,±v) 两叶法向夹角 ψ(v) = 2 arctan(1/v)（v>0） */
export function whitneyDoubleAngle(v) {
  return 2 * Math.atan(1 / Math.abs(v));
}

/** 解析高斯曲率 K = −4v²/(a² λ⁴) 与平均曲率 H = u(1+3v²)/(a λ³) */
export function whitneyCurvature(a, u, v) {
  const lam = whitneyTangentRank(u, v);
  const lam2 = lam * lam;
  return {
    K: -4 * v * v / (a * a * lam2 * lam2),
    H: u * (1 + 3 * v * v) / (a * lam2 * lam),
  };
}

/** 中心差分独立复算第一 / 第二基本形式与 K、H（不直接套解析式） */
export function whitneyCurvatureFD(a, u, v, h = WHITNEY_DIFF_H) {
  const P = (x, y) => whitneyPoint(a, x, y);
  const pu = (x, y) => sub3(P(x + h, y), P(x - h, y)).map((z) => z / (2 * h));
  const pv = (x, y) => sub3(P(x, y + h), P(x, y - h)).map((z) => z / (2 * h));
  const puu = P(u + h, v).map((z, i) => (z - 2 * P(u, v)[i] + P(u - h, v)[i]) / (h * h));
  const pvv = P(u, v + h).map((z, i) => (z - 2 * P(u, v)[i] + P(u, v - h)[i]) / (h * h));
  const puv = sub3(P(u + h, v + h), P(u + h, v - h))
    .map((z, i) => (z - P(u - h, v + h)[i] + P(u - h, v - h)[i]) / (4 * h * h));
  const ru = pu(u, v);
  const rv = pv(u, v);
  const n = whitneyNormal(a, u, v);
  const E = dot3(ru, ru);
  const F = dot3(ru, rv);
  const G = dot3(rv, rv);
  const e = dot3(puu, n);
  const f = dot3(puv, n);
  const g = dot3(pvv, n);
  const den = E * G - F * F;
  return {
    E, F, G, e, f, g,
    K: (e * g - f * f) / den,
    H: (e * G - 2 * f * F + g * E) / (2 * den),
  };
}

/** 截面 z=c 的两条直线斜率 ±√(c/a) 与交角 2 arctan√(c/a) */
export function whitneySectionSpec(a, c) {
  const slope = Math.sqrt(c / a);
  return { c, slope, angle: 2 * Math.atan(slope), orthogonal: Math.abs(2 * Math.atan(slope) - Math.PI / 2) < 1e-9 };
}

/** 截面 z=c 上参数 x 对应的两叶局部点 [x, ±x√(c/a), c] */
export function whitneySectionPoint(a, c, x, side) {
  return [x, side * x * Math.sqrt(c / a), c];
}

/** 矩形域 [-U,U]×[-V,V] 上面积元 a²λ 的中点法积分 */
export function whitneyMidpointArea(a, U, V, nu, nv) {
  const du = (2 * U) / nu;
  const dv = (2 * V) / nv;
  let sum = 0;
  for (let i = 0; i < nu; i++) {
    const u = -U + (i + 0.5) * du;
    for (let j = 0; j < nv; j++) {
      const v = -V + (j + 0.5) * dv;
      sum += whitneyTangentRank(u, v);
    }
  }
  return a * a * sum * du * dv;
}

/** 两级中点法 + Richardson 外推面积 */
export function whitneyRichardsonArea(a, U, V, lo = WHITNEY_QUAD_LO, hi = WHITNEY_QUAD_HI) {
  const low = whitneyMidpointArea(a, U, V, lo, lo);
  const high = whitneyMidpointArea(a, U, V, hi, hi);
  return { low, high, richardson: (4 * high - low) / 3, diff: Math.abs(high - low) };
}

/** 纯几何解（带域校验 + 守恒原子校验），不产出任何图元 */
export function whitneyGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const int = (v, name, lo, hi, def) => {
    if (v === undefined) return def;
    const x = num(v);
    if (x === null || !Number.isInteger(x) || x < lo || x > hi) {
      return { error: `${name} 需为 ${lo}~${hi} 整数` };
    }
    return x;
  };
  const real = (v, name, lo, hi, def) => {
    if (v === undefined) return def;
    const x = num(v);
    if (x === null || !Number.isFinite(x) || x < lo || x > hi) {
      return { error: `${name} 需为 ${lo}~${hi}` };
    }
    return x;
  };

  const a = real(cmd.a, 'a', WHITNEY_A_MIN, WHITNEY_A_MAX, WHITNEY_A_DEFAULT);
  if (a.error) return { ok: false, error: a.error };
  const uRange = real(cmd.uRange, 'uRange', WHITNEY_URANGE_MIN, WHITNEY_URANGE_MAX, WHITNEY_URANGE_DEFAULT);
  if (uRange.error) return { ok: false, error: uRange.error };
  const vRange = real(cmd.vRange, 'vRange', WHITNEY_VRANGE_MIN, WHITNEY_VRANGE_MAX, WHITNEY_VRANGE_DEFAULT);
  if (vRange.error) return { ok: false, error: vRange.error };
  const uLines = int(cmd.uLines, 'uLines', WHITNEY_ULINES_MIN, WHITNEY_ULINES_MAX, WHITNEY_ULINES_DEFAULT);
  if (uLines.error) return { ok: false, error: uLines.error };
  const vLines = int(cmd.vLines, 'vLines', WHITNEY_VLINES_MIN, WHITNEY_VLINES_MAX, WHITNEY_VLINES_DEFAULT);
  if (vLines.error) return { ok: false, error: vLines.error };
  const uSteps = int(cmd.uSteps, 'uSteps', WHITNEY_USTEPS_MIN, WHITNEY_USTEPS_MAX, WHITNEY_USTEPS_DEFAULT);
  if (uSteps.error) return { ok: false, error: uSteps.error };
  const vSteps = int(cmd.vSteps, 'vSteps', WHITNEY_VSTEPS_MIN, WHITNEY_VSTEPS_MAX, WHITNEY_VSTEPS_DEFAULT);
  if (vSteps.error) return { ok: false, error: vSteps.error };
  const sectionCount = int(cmd.sectionCount, 'sectionCount', WHITNEY_SECTION_COUNT_MIN, WHITNEY_SECTION_COUNT_MAX, WHITNEY_SECTION_COUNT_DEFAULT);
  if (sectionCount.error) return { ok: false, error: sectionCount.error };
  const frameU = real(cmd.frameU, 'frameU', -uRange, uRange, WHITNEY_FRAME_U_DEFAULT);
  if (frameU.error) return { ok: false, error: frameU.error };
  const frameV = real(cmd.frameV, 'frameV', -vRange, vRange, WHITNEY_FRAME_V_DEFAULT);
  if (frameV.error) return { ok: false, error: frameV.error };
  const frameScale = real(cmd.frameScale, 'frameScale', WHITNEY_FRAME_SCALE_MIN, WHITNEY_FRAME_SCALE_MAX, WHITNEY_FRAME_SCALE_DEFAULT);
  if (frameScale.error) return { ok: false, error: frameScale.error };

  const mode = cmd.mode === undefined ? WHITNEY_MODE_DEFAULT : cmd.mode;
  if (!WHITNEY_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!WHITNEY_AXES.includes(axis)) return { ok: false, error: 'axis 非法' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  if (whitneyTangentRank(frameU, frameV) <= WHITNEY_REGULAR_TOL) {
    return { ok: false, error: '标架基点落在 pinch 点附近' };
  }

  // 守恒原子校验：隐式逐点、自交配对、唯一 pinch 秩退化、中心差分 K/H、截面归属、面积收敛
  let maxImplicit = 0;
  let maxDoublePair = 0;
  let minRegular = Infinity;
  let maxCurvErr = 0;
  for (let i = -WHITNEY_CHECK_U; i <= WHITNEY_CHECK_U; i++) {
    const u = (uRange * i) / WHITNEY_CHECK_U;
    for (let j = -WHITNEY_CHECK_V; j <= WHITNEY_CHECK_V; j++) {
      const v = (vRange * j) / WHITNEY_CHECK_V;
      const p = whitneyPoint(a, u, v);
      maxImplicit = Math.max(maxImplicit, Math.abs(whitneyImplicitResidual(a, p)));
      const lam = whitneyTangentRank(u, v);
      if (lam > WHITNEY_PINCH_TOL) minRegular = Math.min(minRegular, lam);
      if (Math.abs(u) > 0.2 || Math.abs(v) > 0.2) {
        const an = whitneyCurvature(a, u, v);
        const fd = whitneyCurvatureFD(a, u, v);
        maxCurvErr = Math.max(maxCurvErr, Math.abs(an.K - fd.K) * a * a, Math.abs(an.H - fd.H) * a);
      }
    }
  }
  for (let j = 1; j <= WHITNEY_CHECK_V; j++) {
    maxDoublePair = Math.max(maxDoublePair, whitneyDoubleLinePairResidual(a, (vRange * j) / WHITNEY_CHECK_V));
  }
  const pinchRank = whitneyTangentRank(0, 0);
  const area = whitneyRichardsonArea(a, uRange, vRange);
  const sections = [];
  for (let k = 1; k <= sectionCount; k++) {
    const c = (a * vRange * vRange * k) / (sectionCount + 1);
    const sp = whitneySectionSpec(a, c);
    for (const side of [-1, 1]) {
      const p = whitneySectionPoint(a, c, a * uRange * 0.5, side);
      maxImplicit = Math.max(maxImplicit, Math.abs(whitneyImplicitResidual(a, p)));
    }
    sections.push(sp);
  }
  if (!(maxImplicit < WHITNEY_IMPLICIT_TOL)) return { ok: false, error: '隐式方程守恒校验失败' };
  if (!(maxDoublePair < WHITNEY_IMPLICIT_TOL)) return { ok: false, error: '自交二重线配对校验失败' };
  if (!(pinchRank < WHITNEY_PINCH_TOL)) return { ok: false, error: 'pinch 点秩退化校验失败' };
  if (!(minRegular > WHITNEY_REGULAR_TOL)) return { ok: false, error: '内部正则性校验失败' };
  if (!(maxCurvErr < WHITNEY_CURV_TOL)) return { ok: false, error: '中心差分曲率校验失败' };
  if (!(area.diff / area.high < WHITNEY_AREA_TOL)) return { ok: false, error: '面积收敛校验失败' };

  return {
    ok: true, a, uRange, vRange, uLines, vLines, uSteps, vSteps, sectionCount,
    frameU, frameV, frameScale, mode, axis, center, sections,
    maxImplicit, maxDoublePair, pinchRank, minRegular, maxCurvErr,
    area: area.richardson, areaDiff: area.diff,
    doubleAngle: whitneyDoubleAngle(1),
  };
}

/** 命令执行器入口：纯几何解 + 图元产出；失败整条原子拒绝、零副作用 */
export function resolveWhitneyUmbrella3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'doubleColor', 'sectionColor', 'axisColor',
    'frameColor', 'pointColor', 'labelColor', 'pinchColor', 'equatorColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = whitneyGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? WHITNEY_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < WHITNEY_VERTEX_SIZE_MIN || vertexSize > WHITNEY_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${WHITNEY_VERTEX_SIZE_MIN}~${WHITNEY_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? WHITNEY_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const modeDefaults = {
    asSurface: geo.mode === 'both' || geo.mode === 'surface',
    asDoubleLine: geo.mode !== 'surface',
    asSections: geo.mode === 'both' || geo.mode === 'sections',
    asPinch: geo.mode !== 'surface',
    asFrame: geo.mode === 'both',
    asPoints: geo.mode === 'both' || geo.mode === 'singular',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'whitneyumbrella3d' : cmd0.id;
  if (!isId(prefix)) return { ok: false, error: 'id 非法' };
  const stem = prefix.slice(0, 48);
  const used = new Set(
    (state && Array.isArray(state.objects) ? state.objects : [])
      .map((o) => o && o.id).filter(Boolean)
  );
  const nextId = (want) => {
    if (!used.has(want)) { used.add(want); return want; }
    let k = 2;
    let cand = `${want.slice(0, 56)}_${k}`.slice(0, 64);
    while (used.has(cand)) { cand = `${want.slice(0, 56)}_${++k}`.slice(0, 64); }
    used.add(cand);
    return cand;
  };

  const pal = WHITNEY_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const doubleColor = color(cmd0.doubleColor !== undefined ? cmd0.doubleColor : colors[1], pal[1]);
  const sectionColor = color(cmd0.sectionColor !== undefined ? cmd0.sectionColor : colors[2], pal[2]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[3], pal[3]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[4], pal[4]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[5], pal[5]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[6], DEFAULT_LABEL_COLOR);
  const pinchColor = color(cmd0.pinchColor !== undefined ? cmd0.pinchColor : colors[7], pal[7]);
  const equatorColor = color(cmd0.equatorColor !== undefined ? cmd0.equatorColor : colors[8], pal[8]);
  const lineOpacity = opacity(cmd0.opacity);

  const mkLine = (id, p1, p2, col) => ({
    id, type: 'line', text: '', color: col, opacity: lineOpacity,
    pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1],
    p: { x1: p1[0], y1: p1[1], z1: p1[2], x2: p2[0], y2: p2[1], z2: p2[2] },
  });
  const mkPoint = (id, q, col, s) => ({
    id, type: 'point', text: '', color: col, opacity: lineOpacity,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: { s },
  });
  const mkLabel = (id, text, q) => ({
    id, type: 'label', text, color: labelColor, opacity: 1,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: {},
  });

  const items = [];
  const { a, uRange, vRange, uLines, vLines, uSteps, vSteps, sectionCount, frameU, frameV, frameScale, mode, axis, center } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const surf = (u, v) => r4Vec(W(...whitneyPoint(a, u, v)));
  const addCurve = (idPrefix, fn, steps, col) => {
    let prev = fn(0);
    for (let j = 1; j <= steps; j++) {
      const cur = fn(j / steps);
      items.push(mkLine(nextId(`${idPrefix}_${j}`), prev, cur, col));
      prev = cur;
    }
  };

  // 参数网：u=const（v 从 −V 到 V）与 v=const（u 从 −U 到 U）
  if (flags.asSurface) {
    for (let i = 0; i < uLines; i++) {
      const u = -uRange + (2 * uRange * i) / (uLines - 1);
      addCurve(`${stem}_u${i}`, (t) => surf(u, -vRange + 2 * vRange * t), vSteps, surfaceColor);
    }
    for (let j = 0; j < vLines; j++) {
      const v = -vRange + (2 * vRange * j) / (vLines - 1);
      addCurve(`${stem}_v${j}`, (t) => surf(-uRange + 2 * uRange * t, v), uSteps, surfaceColor);
    }
  }

  // 自交二重线：z 轴非负半直线 H = {(0,0,z): 0≤z≤a V²} 与 z=0 截线（x 轴）
  if (flags.asDoubleLine) {
    items.push(mkLine(nextId(`${stem}_dbl`), r4Vec(W(0, 0, 0)), r4Vec(W(0, 0, a * vRange * vRange)), doubleColor));
    items.push(mkLine(nextId(`${stem}_eq`), r4Vec(W(-a * uRange, 0, 0)), r4Vec(W(a * uRange, 0, 0)), equatorColor));
  }

  // 截面 z=c_k：两叶直线 y = ±x√(c/a)
  if (flags.asSections) {
    for (let k = 0; k < sectionCount; k++) {
      const c = (a * vRange * vRange * (k + 1)) / (sectionCount + 1);
      for (const side of [-1, 1]) {
        const p1 = whitneySectionPoint(a, c, -a * uRange, side);
        const p2 = whitneySectionPoint(a, c, a * uRange, side);
        items.push(mkLine(nextId(`${stem}_sec${k}_${side < 0 ? 'm' : 'p'}`), r4Vec(W(...p1)), r4Vec(W(...p2)), sectionColor));
      }
    }
  }

  // 对称轴（z 轴）
  if (flags.asPinch) {
    items.push(mkLine(nextId(`${stem}_ax`), r4Vec(W(0, 0, -0.25 * a)), r4Vec(W(0, 0, a * vRange * vRange + 0.25 * a)), axisColor));
  }

  // 正交活动标架：T1 = r_u/|r_u|、T2 = n×T1、n
  if (flags.asFrame) {
    const ru = whitneyPartialU(a, frameU, frameV);
    const nrm = whitneyNormal(a, frameU, frameV);
    const t1 = [ru[0] / norm3(ru), ru[1] / norm3(ru), ru[2] / norm3(ru)];
    const t2 = cross3(nrm, t1);
    const base = whitneyPoint(a, frameU, frameV);
    const L = a * frameScale;
    items.push(mkLine(nextId(`${stem}_f1`), r4Vec(W(...base)), r4Vec(W(base[0] + L * t1[0], base[1] + L * t1[1], base[2] + L * t1[2])), frameColor));
    items.push(mkLine(nextId(`${stem}_f2`), r4Vec(W(...base)), r4Vec(W(base[0] + L * t2[0], base[1] + L * t2[1], base[2] + L * t2[2])), frameColor));
    items.push(mkLine(nextId(`${stem}_fn`), r4Vec(W(...base)), r4Vec(W(base[0] + L * nrm[0], base[1] + L * nrm[1], base[2] + L * nrm[2])), frameColor));
  }

  // 特征点：唯一 pinch 点 O、自交半直线代表点 D 与两叶正则点 P±、正交截口点 S
  const vHalf = vRange * 0.5;
  const pO = r4Vec(W(0, 0, 0));
  const pD = r4Vec(W(0, 0, a * vHalf * vHalf));
  const pPlus = r4Vec(W(...whitneyPoint(a, uRange * 0.4, vHalf)));
  const pMinus = r4Vec(W(...whitneyPoint(a, uRange * 0.4, -vHalf)));
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_O`), pO, pinchColor, vertexSize * 1.3));
    items.push(mkPoint(nextId(`${stem}_D`), pD, doubleColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_Pp`), pPlus, pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_Pm`), pMinus, pointColor, vertexSize));
  }

  // 标注与读数
  if (flags.asLabels) {
    const lift = labelLift;
    items.push(mkLabel(nextId(`${stem}_lO`), 'O(pinch)', [pO[0] + lift, pO[1], pO[2] + lift]));
    items.push(mkLabel(nextId(`${stem}_lD`), '自交半直线 H', [pD[0], pD[1], pD[2] + lift]));
    items.push(mkLabel(nextId(`${stem}_lPp`), 'P(u,v)', [pPlus[0], pPlus[1], pPlus[2] + lift]));
    items.push(mkLabel(nextId(`${stem}_lPm`), 'P(u,−v)', [pMinus[0], pMinus[1], pMinus[2] + lift]));
    items.push(mkLabel(nextId(`${stem}_lAx`), 'z 轴', r4Vec(W(0, 0, a * vRange * vRange + 0.3 * a))));
  }
  if (flags.asReadouts) {
    const cOrtho = a;
    const lines = [
      `惠特尼伞 a=${r4(a)}`,
      '隐式 a·y² = x²·z',
      'P(u,v)=(au,auv,av²)',
      '唯一 pinch O=(0,0,0)',
      '自交半直线 P(0,v)=P(0,−v)',
      'K=−4v²/(a²λ⁴)≤0',
      'H=u(1+3v²)/(aλ³)',
      `λ=√(u²+4v²+4v⁴)`,
      `z=a 截口正交 ψ=${r4(whitneyDoubleAngle(1))}rad`,
      `面积≈${r4(geo.area)} a²`,
    ];
    for (let k = 0; k < lines.length; k++) {
      items.push(mkLabel(nextId(`${stem}_r${k}`), lines[k], r4Vec(W(0, -a * uRange * 0.15, (k + 0.5) * labelLift * 0.9))));
    }
    if (cOrtho > 0) { /* 正交截口 z=a 的读数已固定显示 */ }
  }

  return {
    ok: true,
    items,
    meta: {
      a, uRange, vRange, axis, mode,
      itemCount: items.length,
      maxImplicit: geo.maxImplicit, maxDoublePair: geo.maxDoublePair,
      pinchRank: geo.pinchRank, minRegular: geo.minRegular, maxCurvErr: geo.maxCurvErr,
      area: geo.area, areaDiff: geo.areaDiff, doubleAngle: geo.doubleAngle,
      sectionCount,
    },
  };
}
