/**
 * 立体画板「单叶双曲面」（hyperboloid3d · D107 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（旋转单叶双曲面 / one-sheet hyperboloid of revolution，
 *   喉半径 a>0、张角尺度 c>0，局部坐标 (a,b,w) 依轴映射到世界坐标，轴为 w）：
 *   隐式方程 a²+b² / a² − w² / c² = 1（即 ρ² = a²(1 + w²/c²)），
 *   双曲参数 P(u,v) = (a cosh u cos v, a cosh u sin v, c sinh u)，
 *   u∈[−U,U]，v∈[−V,V]（V=π 为整周）。记
 *   W = a² sinh²u + c² cosh²u = c² + (a²+c²) sinh²u，ρ = a cosh u，
 *   P_u = (a sinh u cos v, a sinh u sin v, c cosh u)、
 *   P_v = (−a cosh u sin v, a cosh u cos v, 0)，
 *   第一基本形式 E = W、F = 0、G = a² cosh²u（正交参数网），
 *   单位法向 N = (c cosh u cos v, c cosh u sin v, −a sinh u)/√W。
 *   第二基本形式 e = ac/√W、f = 0、g = −ac cosh²u/√W，
 *   平均曲率 H = c(a² − W)/(2 a W^{3/2})（喉圆 u=0 处 H=(a²−c²)/(2ac²)），
 *   高斯曲率 K = (eg − f²)/(EG − F²) = −c²/W² < 0（处处负曲率），
 *   面积元 a cosh u √W，面积
 *   A(a,c,U,V) = 2 V a [ sinh U · √W_U + c²/√(a²+c²) · asinh(√(a²+c²) sinh U / c) ]。
 *
 * 双族直母线（双直纹面 / doubly ruled surface，原子校验核心）：
 *   令 t∈[0,2π)、s∈[−sinh U, sinh U]（z = c s，故端点恰在上下边界圆上），
 *   两族直母线 L_±(t,s) = (a(cos t ∓ s sin t), a(sin t ± s cos t), c s)，
 *   逐点满足隐式方程 (x²+y²)/a² − z²/c² = 1；方向向量 ∓a(sin t,−cos t,0) + c ẑ
 *   与轴 ẑ 的夹角恒为 arccos(c/√(a²+c²))（与 s、t 无关，等角直纹面）。
 *   过曲面上任意点 P(u,v) 恰有每族各一条直母线：
 *   s = sinh u，t = v ∓ arctan(sinh u)（族 + 取 −、族 − 取 ＋）。
 *   同族异线为异面直线、两族在曲面每点相交，即「双直纹面」。
 *   渐近锥 (x²+y²)/a² − z²/c² = 0 即 ρ = (a/c)|z|，半角 arctan(a/c)；
 *   边界圆半径/半高 = (a cosh U)/(c sinh U) = (a/c)·coth U，随 U 增大依 2/(e^{2U}−1) 收敛到渐近锥。
 *
 * 与既有命令区别：conefrustum3d / cone3d / cylinder3d（实体旋转体）、
 * revolve3d（一般旋转面）、catenoid3d（旋转极小曲面 H≡0）、
 * helicoid3d（正螺旋面极小直纹面，单族直母线）、mobius3d（单侧单边界直纹面）、
 * torus3d（环面）、ellipsoid3d（椭球）、conicdirectrix3d（2D 圆锥曲线第二定义）
 * 都不是带双族直母线的单叶双曲面；hyperboloid3d 专补「单叶双曲面 / 双直纹面 /
 * 双族直母线 / 等角直纹面 / 负高斯曲率 / 喉圆与渐近锥」考点。
 * 2D 双曲线、双叶双曲面、双曲抛物面（马鞍面）在本分支不认识。
 */

import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

/** 参数边界与默认 */
export const HYPERBOLOID_A_DEFAULT = 1.5;
export const HYPERBOLOID_A_MIN = 0.2;
export const HYPERBOLOID_A_MAX = 8;
export const HYPERBOLOID_C_DEFAULT = 1.2;
export const HYPERBOLOID_C_MIN = 0.2;
export const HYPERBOLOID_C_MAX = 8;
export const HYPERBOLOID_U_DEFAULT = 1;
export const HYPERBOLOID_U_MIN = 0.1;
export const HYPERBOLOID_U_MAX = 3;
export const HYPERBOLOID_V_DEFAULT = Math.PI;
export const HYPERBOLOID_V_MIN = 0.5;
export const HYPERBOLOID_V_MAX = TAU;
export const HYPERBOLOID_ULINES_DEFAULT = 7;
export const HYPERBOLOID_ULINES_MIN = 3;
export const HYPERBOLOID_ULINES_MAX = 25;
export const HYPERBOLOID_VLINES_DEFAULT = 12;
export const HYPERBOLOID_VLINES_MIN = 4;
export const HYPERBOLOID_VLINES_MAX = 48;
export const HYPERBOLOID_USTEPS_DEFAULT = 16;
export const HYPERBOLOID_USTEPS_MIN = 4;
export const HYPERBOLOID_USTEPS_MAX = 64;
export const HYPERBOLOID_VSTEPS_DEFAULT = 24;
export const HYPERBOLOID_VSTEPS_MIN = 4;
export const HYPERBOLOID_VSTEPS_MAX = 96;
export const HYPERBOLOID_RULINGS_DEFAULT = 6;
export const HYPERBOLOID_RULINGS_MIN = 2;
export const HYPERBOLOID_RULINGS_MAX = 16;
export const HYPERBOLOID_AREA_U_STEPS = 512;
export const HYPERBOLOID_AREA_CHECK_U = 256;
export const HYPERBOLOID_AREA_CHECK_V = 128;
export const HYPERBOLOID_DIFF_H = 1e-4;
export const HYPERBOLOID_CHECK_U = 10;
export const HYPERBOLOID_CHECK_V = 8;
export const HYPERBOLOID_CHECK_EPS = 1e-6;
export const HYPERBOLOID_CURV_TOL = 1e-5;
export const HYPERBOLOID_MODE_DEFAULT = 'both';
export const HYPERBOLOID_MODES = Object.freeze(['both', 'surface', 'rulings']);
export const HYPERBOLOID_AXES = Object.freeze(['x', 'y', 'z']);
export const HYPERBOLOID_VERTEX_SIZE_DEFAULT = 0.09;
export const HYPERBOLOID_VERTEX_SIZE_MIN = 0.01;
export const HYPERBOLOID_VERTEX_SIZE_MAX = 1;
export const HYPERBOLOID_LABEL_LIFT_DEFAULT = 0.15;
export const HYPERBOLOID_COLORS = Object.freeze([
  '#38bdf8', '#f59e0b', '#e11d48', '#16a34a', '#7c3aed', '#64748b', '#222222', '#0ea5e9',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);

/** 局部坐标 (a,b,w) 依轴映射到世界坐标；中心为 center */
function localToWorld(axis, center, a, b, w) {
  if (axis === 'x') return [center[0] + w, center[1] + a, center[2] + b];
  if (axis === 'y') return [center[0] + b, center[1] + w, center[2] + a];
  return [center[0] + a, center[1] + b, center[2] + w];
}

/** 单叶双曲面局部点 P(u,v)=(a cosh u cos v, a cosh u sin v, c sinh u) */
export function hyperboloidPoint(a, c, u, v) {
  return [a * Math.cosh(u) * Math.cos(v), a * Math.cosh(u) * Math.sin(v), c * Math.sinh(u)];
}

/** 隐式方程 (x²+y²)/a² − z²/c² − 1 的残差 */
export function hyperboloidImplicit(a, c, p) {
  return (p[0] * p[0] + p[1] * p[1]) / (a * a) - (p[2] * p[2]) / (c * c) - 1;
}

/** 解析活动标架与第一/第二基本形式、H、K、面积密度 */
export function hyperboloidFrame(a, c, u, v) {
  const cu = Math.cos(v), su = Math.sin(v);
  const sh = Math.sinh(u), ch = Math.cosh(u);
  const rho = a * ch;
  const W = a * a * sh * sh + c * c * ch * ch;
  const sqW = Math.sqrt(W);
  const Pu = [a * sh * cu, a * sh * su, c * ch];
  const Pv = [-rho * su, rho * cu, 0];
  const E = W, F = 0, G = rho * rho;
  const N = [c * ch * cu / sqW, c * ch * su / sqW, -a * sh / sqW];
  const e = a * c / sqW, f = 0, g = -a * c * ch * ch / sqW;
  const den = E * G - F * F;
  const H = (e * G - 2 * f * F + g * E) / (2 * den);
  const K = (e * g - f * f) / den;
  return { P: hyperboloidPoint(a, c, u, v), Pu, Pv, N, E, F, G, e, f, g, H, K, areaDensity: rho * sqW, W, rho };
}

/** 固定步长中心差分独立复算第一/第二基本形式与 H/K（不复用解析 e/f/g） */
export function hyperboloidCurvatureFD(a, c, u, v, h = HYPERBOLOID_DIFF_H) {
  const P = hyperboloidPoint(a, c, u, v);
  const Pu = mul3(sub3(hyperboloidPoint(a, c, u + h, v), hyperboloidPoint(a, c, u - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(hyperboloidPoint(a, c, u, v + h), hyperboloidPoint(a, c, u, v - h)), 1 / (2 * h));
  const Puu = mul3(add3(sub3(hyperboloidPoint(a, c, u + h, v), mul3(P, 2)), hyperboloidPoint(a, c, u - h, v)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(hyperboloidPoint(a, c, u, v + h), mul3(P, 2)), hyperboloidPoint(a, c, u, v - h)), 1 / (h * h));
  const Puv = mul3(
    sub3(sub3(hyperboloidPoint(a, c, u + h, v + h), hyperboloidPoint(a, c, u + h, v - h)),
      sub3(hyperboloidPoint(a, c, u - h, v + h), hyperboloidPoint(a, c, u - h, v - h))),
    1 / (4 * h * h)
  );
  // 取 Pv×Pu 与解析外法向 N 同向（喉圆处指向径向外侧）
  const nRaw = [
    Pv[1] * Pu[2] - Pv[2] * Pu[1],
    Pv[2] * Pu[0] - Pv[0] * Pu[2],
    Pv[0] * Pu[1] - Pv[1] * Pu[0],
  ];
  const N = mul3(nRaw, 1 / norm3(nRaw));
  const E = dot3(Pu, Pu), F = dot3(Pu, Pv), G = dot3(Pv, Pv);
  const e = dot3(Puu, N), f = dot3(Puv, N), g = dot3(Pvv, N);
  const den = E * G - F * F;
  return { e, f, g, H: (e * G - 2 * f * F + g * E) / (2 * den), K: (e * g - f * f) / den, E, F, G, N };
}

/** 双族直母线 L_±(t,s)=(a(cos t ∓ s sin t), a(sin t ± s cos t), c s) */
export function hyperboloidRuling(a, c, t, s, family) {
  const sgn = family >= 0 ? 1 : -1;
  return [a * (Math.cos(t) - sgn * s * Math.sin(t)), a * (Math.sin(t) + sgn * s * Math.cos(t)), c * s];
}

/** 双族直母线方向向量（与轴夹角恒为 arccos(c/√(a²+c²))） */
export function hyperboloidRulingDir(a, c, t, family) {
  const sgn = family >= 0 ? 1 : -1;
  return [-sgn * a * Math.sin(t), sgn * a * Math.cos(t), c];
}

/** 过曲面点 P(u,v) 的两族直母线参数：s=sinh u、t=v∓arctan(sinh u) */
export function hyperboloidRulingThrough(a, c, u, v, family) {
  const sgn = family >= 0 ? 1 : -1;
  const s = Math.sinh(u);
  return { s, t: v - sgn * Math.atan(s) };
}

/** 复合 Simpson 一维积分（步数须为偶数） */
function simpson1(fn, lo, hi, steps) {
  const h = (hi - lo) / steps;
  let sum = fn(lo) + fn(hi);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * fn(lo + i * h);
  return sum * h / 3;
}

/** 面积解析闭式：A=2Va[sinh U·√W_U + c²/√(a²+c²)·asinh(√(a²+c²)sinh U/c)] */
export function hyperboloidAnalyticArea(a, c, U, V) {
  const shU = Math.sinh(U);
  const WU = c * c + (a * a + c * c) * shU * shU;
  const root = Math.sqrt(a * a + c * c);
  return 2 * V * a * (shU * Math.sqrt(WU) + c * c / root * Math.asinh(root * shU / c));
}

/** 独立二维 Simpson 面积核对（与用户网格密度解耦） */
export function hyperboloidSimpsonArea(
  a, c, U, V, uSteps = HYPERBOLOID_AREA_CHECK_U, vSteps = HYPERBOLOID_AREA_CHECK_V
) {
  return simpson1(
    (u) => simpson1(
      (v) => a * Math.cosh(u) * Math.sqrt(c * c + (a * a + c * c) * Math.sinh(u) ** 2),
      -V, V, vSteps
    ),
    -U, U, uSteps
  );
}

/**
 * 纯几何解：单叶双曲面 hyperboloid3d。
 * 返回 { ok, a, c, U, V, axis, center, mode, ... , checks, ... }。
 */
export function hyperboloidGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !HYPERBOLOID_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? HYPERBOLOID_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !HYPERBOLOID_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/rulings' };

  const a = c0.a === undefined ? HYPERBOLOID_A_DEFAULT : num(c0.a);
  if (a === null || !Number.isFinite(a) || a < HYPERBOLOID_A_MIN || a > HYPERBOLOID_A_MAX) {
    return { ok: false, error: `a 需为 ${HYPERBOLOID_A_MIN}~${HYPERBOLOID_A_MAX}` };
  }
  const c = c0.c === undefined ? HYPERBOLOID_C_DEFAULT : num(c0.c);
  if (c === null || !Number.isFinite(c) || c < HYPERBOLOID_C_MIN || c > HYPERBOLOID_C_MAX) {
    return { ok: false, error: `c 需为 ${HYPERBOLOID_C_MIN}~${HYPERBOLOID_C_MAX}` };
  }
  const U = c0.U === undefined ? HYPERBOLOID_U_DEFAULT : num(c0.U);
  if (U === null || !Number.isFinite(U) || U < HYPERBOLOID_U_MIN || U > HYPERBOLOID_U_MAX) {
    return { ok: false, error: `U 需为 ${HYPERBOLOID_U_MIN}~${HYPERBOLOID_U_MAX}` };
  }
  const V = c0.V === undefined ? HYPERBOLOID_V_DEFAULT : num(c0.V);
  if (V === null || !Number.isFinite(V) || V < HYPERBOLOID_V_MIN || V > HYPERBOLOID_V_MAX) {
    return { ok: false, error: `V 需为 ${HYPERBOLOID_V_MIN}~${HYPERBOLOID_V_MAX}（0.5~2π）` };
  }

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const uLines = intParam('uLines', HYPERBOLOID_ULINES_DEFAULT, HYPERBOLOID_ULINES_MIN, HYPERBOLOID_ULINES_MAX);
  if (!uLines.ok) return uLines;
  const vLines = intParam('vLines', HYPERBOLOID_VLINES_DEFAULT, HYPERBOLOID_VLINES_MIN, HYPERBOLOID_VLINES_MAX);
  if (!vLines.ok) return vLines;
  const uSteps = intParam('uSteps', HYPERBOLOID_USTEPS_DEFAULT, HYPERBOLOID_USTEPS_MIN, HYPERBOLOID_USTEPS_MAX);
  if (!uSteps.ok) return uSteps;
  const vSteps = intParam('vSteps', HYPERBOLOID_VSTEPS_DEFAULT, HYPERBOLOID_VSTEPS_MIN, HYPERBOLOID_VSTEPS_MAX);
  if (!vSteps.ok) return vSteps;
  if (uSteps.val % 2 !== 0 || vSteps.val % 2 !== 0) return { ok: false, error: 'uSteps/vSteps 需为偶数（Simpson 积分）' };
  const rulingCount = intParam('rulingCount', HYPERBOLOID_RULINGS_DEFAULT, HYPERBOLOID_RULINGS_MIN, HYPERBOLOID_RULINGS_MAX);
  if (!rulingCount.ok) return rulingCount;

  // 逐内部网格点：正交网、隐式方程、第一/第二基本形式、中心差分曲率
  let orthErr = 0, implicitErr = 0, metricErr = 0, normalErr = 0, curvErr = 0;
  let kMin = Infinity, kMax = -Infinity;
  for (let i = 0; i <= HYPERBOLOID_CHECK_U; i++) {
    const u = -U + 2 * U * i / HYPERBOLOID_CHECK_U;
    for (let j = 0; j <= HYPERBOLOID_CHECK_V; j++) {
      const v = -V + 2 * V * j / HYPERBOLOID_CHECK_V;
      const fr = hyperboloidFrame(a, c, u, v);
      const fd = hyperboloidCurvatureFD(a, c, u, v);
      orthErr = Math.max(orthErr, Math.abs(fr.F) / Math.sqrt(fr.E * fr.G),
        Math.abs(fr.E - (c * c + (a * a + c * c) * Math.sinh(u) ** 2)) / fr.E,
        Math.abs(fr.G - (a * a * Math.cosh(u) ** 2)) / fr.G);
      implicitErr = Math.max(implicitErr, Math.abs(hyperboloidImplicit(a, c, fr.P)));
      metricErr = Math.max(metricErr,
        Math.abs(fd.E - fr.E) / fr.E, Math.abs(fd.F - fr.F), Math.abs(fd.G - fr.G) / fr.G);
      normalErr = Math.max(normalErr, Math.abs(norm3(fr.N) - 1),
        Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu), Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv));
      const kAna = -c * c / (fr.W * fr.W);
      const hAna = c * (a * a - fr.W) / (2 * a * fr.W ** 1.5);
      curvErr = Math.max(curvErr,
        Math.abs(fd.e - fr.e), Math.abs(fd.f - fr.f), Math.abs(fd.g - fr.g) / Math.abs(fr.g),
        Math.abs(fd.H - hAna), Math.abs(fr.H - hAna),
        Math.abs(fd.K - kAna) / Math.abs(kAna), Math.abs(fr.K - kAna) / Math.abs(kAna));
      kMin = Math.min(kMin, kAna);
      kMax = Math.max(kMax, kAna);
    }
  }

  // 双族直母线：逐点隐式归属、与轴夹角恒定、过曲面点反算回 P
  const sMax = Math.sinh(U);
  const axisAngle = Math.acos(c / Math.hypot(a, c));
  let rulingErr = 0;
  for (const family of [1, -1]) {
    for (let k = 0; k < 8; k++) {
      const t = TAU * k / 8;
      const dir = hyperboloidRulingDir(a, c, t, family);
      const cosAngle = dot3(dir, [0, 0, 1]) / norm3(dir);
      rulingErr = Math.max(rulingErr, Math.abs(cosAngle - c / Math.hypot(a, c)));
      for (let m = 0; m <= 8; m++) {
        const s = -sMax + 2 * sMax * m / 8;
        rulingErr = Math.max(rulingErr, Math.abs(hyperboloidImplicit(a, c, hyperboloidRuling(a, c, t, s, family))));
      }
    }
    for (const u of [-U, -U / 2, 0, U / 2, U]) {
      for (const v of [-V, 0, V]) {
        const { s, t } = hyperboloidRulingThrough(a, c, u, v, family);
        const p0 = hyperboloidPoint(a, c, u, v);
        rulingErr = Math.max(rulingErr, norm3(sub3(hyperboloidRuling(a, c, t, s, family), p0)) / a);
      }
    }
  }
  // 渐近锥收敛恒等式：边界圆半径/半高 = (a/c)·coth U，相对渐近锥 (a/c) 的偏离 = 2/(e^{2U}−1)
  const halfHeight = c * Math.sinh(U);
  const rimRadius = a * Math.cosh(U);
  const asymptoteAngle = Math.atan(a / c);
  const asymptoteDev = rimRadius / halfHeight / (a / c) - 1;
  const asymptoteDevClosed = 2 / (Math.exp(2 * U) - 1);
  const asymptoteErr = Math.abs(asymptoteDev - asymptoteDevClosed) / Math.max(asymptoteDevClosed, 1e-12);

  // 面积：解析闭式与独立二维 Simpson 核对
  const area = hyperboloidAnalyticArea(a, c, U, V);
  const simpsonArea = hyperboloidSimpsonArea(a, c, U, V);
  const areaErr = Math.abs(area - simpsonArea) / area;

  const checks = { orthErr, implicitErr, metricErr, normalErr, curvErr, rulingErr, asymptoteErr, areaErr };
  for (const [key, val] of Object.entries(checks)) {
    const limit = key === 'curvErr' ? HYPERBOLOID_CURV_TOL : HYPERBOLOID_CHECK_EPS;
    if (val > limit) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, a, c, U, V, axis, center, mode,
    uLines: uLines.val, vLines: vLines.val, uSteps: uSteps.val, vSteps: vSteps.val,
    rulingCount: rulingCount.val, sMax,
    halfHeight, rimRadius, throatRadius: a,
    axisAngle, asymptoteAngle, asymptoteDev,
    area, simpsonArea,
    kMin, kMax, throatH: (a * a - c * c) / (2 * a * c * c),
    checks,
  };
}

export function resolveHyperboloid3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'rulingAColor', 'rulingBColor', 'edgeColor',
    'axisColor', 'frameColor', 'pointColor', 'labelColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = hyperboloidGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? HYPERBOLOID_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < HYPERBOLOID_VERTEX_SIZE_MIN || vertexSize > HYPERBOLOID_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${HYPERBOLOID_VERTEX_SIZE_MIN}~${HYPERBOLOID_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? HYPERBOLOID_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = cmd0.frameScale === undefined ? 0.6 : num(cmd0.frameScale);
  if (frameScale === null || frameScale < 0.1 || frameScale > 3) {
    return { ok: false, error: 'frameScale 需为 0.1~3' };
  }
  const frameU = cmd0.frameU === undefined ? 0 : num(cmd0.frameU);
  if (frameU === null || !Number.isFinite(frameU) || frameU < -geo.U || frameU > geo.U) {
    return { ok: false, error: `frameU 需为 −U~U（−${r4(geo.U)}~${r4(geo.U)}）` };
  }
  const frameV = cmd0.frameV === undefined ? 0 : num(cmd0.frameV);
  if (frameV === null || !Number.isFinite(frameV) || frameV < -geo.V || frameV > geo.V) {
    return { ok: false, error: `frameV 需为 −V~V（−${r4(geo.V)}~${r4(geo.V)}）` };
  }

  const modeDefaults = {
    asSurface: geo.mode !== 'rulings',
    asRulings: geo.mode !== 'surface',
    asEdges: geo.mode !== 'surface',
    asAxis: true,
    asFrame: geo.mode === 'both',
    asPoints: geo.mode !== 'surface',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'hyperboloid3d' : cmd0.id;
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

  const pal = HYPERBOLOID_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const rulingAColor = color(cmd0.rulingAColor !== undefined ? cmd0.rulingAColor : colors[1], pal[1]);
  const rulingBColor = color(cmd0.rulingBColor !== undefined ? cmd0.rulingBColor : colors[2], pal[2]);
  const edgeColor = color(cmd0.edgeColor !== undefined ? cmd0.edgeColor : colors[3], pal[3]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[4], pal[4]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[5], pal[5]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[6], pal[6]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[7], DEFAULT_LABEL_COLOR);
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
  const { a, c, U, V, axis, center, uLines, vLines, uSteps, vSteps, rulingCount, sMax } = geo;
  const W = (aa, bb, ww) => localToWorld(axis, center, aa, bb, ww);
  const surf = (u, v) => r4Vec(W(...hyperboloidPoint(a, c, u, v)));
  const rul = (family, t, s) => r4Vec(W(...hyperboloidRuling(a, c, t, s, family)));

  // 正交参数网曲面：v=const 经线（u 分段）与 u=const 纬圆（v 分段）
  if (flags.asSurface) {
    for (let j = 0; j < vLines; j++) {
      const v = -V + 2 * V * (j + 1) / (vLines + 1);
      for (let i = 0; i < uSteps; i++) {
        const u1 = -U + 2 * U * i / uSteps, u2 = -U + 2 * U * (i + 1) / uSteps;
        items.push(mkLine(nextId(`${stem}_ml_${j}_${i}`.slice(0, 64)), surf(u1, v), surf(u2, v), surfaceColor));
      }
    }
    for (let i = 0; i < uLines; i++) {
      const u = -U + 2 * U * (i + 1) / (uLines + 1);
      for (let j = 0; j < vSteps; j++) {
        const v1 = -V + 2 * V * j / vSteps, v2 = -V + 2 * V * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_cl_${i}_${j}`.slice(0, 64)), surf(u, v1), surf(u, v2), surfaceColor));
      }
    }
  }

  // 双族直母线（双直纹面）：端点恰在上下边界圆，两族各 rulingCount 条
  if (flags.asRulings) {
    const segs = Math.max(4, uSteps);
    for (const [family, tag, col] of [[1, 'p', rulingAColor], [-1, 'n', rulingBColor]]) {
      for (let k = 0; k < rulingCount; k++) {
        const t = -V + 2 * V * k / rulingCount;
        for (let m = 0; m < segs; m++) {
          const s1 = -sMax + 2 * sMax * m / segs, s2 = -sMax + 2 * sMax * (m + 1) / segs;
          items.push(mkLine(nextId(`${stem}_r${tag}_${k}_${m}`.slice(0, 64)), rul(family, t, s1), rul(family, t, s2), col));
        }
      }
    }
  }

  // 喉圆（u=0）与上下边界圆（u=±U）、渐近锥过轴截面两条渐近线
  if (flags.asEdges) {
    for (const [tag, u0] of [['throat', 0], ['top', U], ['bot', -U]]) {
      for (let j = 0; j < vSteps; j++) {
        const v1 = -V + 2 * V * j / vSteps, v2 = -V + 2 * V * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_e_${tag}_${j}`.slice(0, 64)), surf(u0, v1), surf(u0, v2), edgeColor));
      }
    }
    const zFar = geo.halfHeight + a + c;
    const rhoFar = (a / c) * zFar;
    for (const [tag, sg] of [['pos', 1], ['neg', -1]]) {
      items.push(mkLine(nextId(`${stem}_asym_${tag}`.slice(0, 64)),
        r4Vec(W(0, 0, 0)), r4Vec(W(sg * rhoFar, 0, sg * zFar)), edgeColor));
    }
  }

  // 中心轴与 O
  if (flags.asAxis) {
    const half = geo.halfHeight + Math.max(a, c);
    items.push(mkLine(nextId(`${stem}_wn`.slice(0, 64)), r4Vec(W(0, 0, -half)), r4Vec(W(0, 0, half)), axisColor));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
  }

  // (frameU, frameV) 处正交活动标架：ê_u、ê_v、N 两两正交
  const fr = hyperboloidFrame(a, c, frameU, frameV);
  const frameBase = r4Vec(W(fr.P[0], fr.P[1], fr.P[2]));
  if (flags.asFrame) {
    for (const [tag, dir] of [['u', fr.Pu], ['v', fr.Pv], ['n', fr.N]]) {
      const unit = mul3(dir, 1 / norm3(dir));
      const tip = r4Vec(W(fr.P[0] + frameScale * unit[0], fr.P[1] + frameScale * unit[1], fr.P[2] + frameScale * unit[2]));
      items.push(mkLine(nextId(`${stem}_f${tag}`.slice(0, 64)), frameBase, tip, frameColor));
    }
  }

  // 特征点：喉圆上 T、上下边界圆上 B/T、标架基点 F、直母线与喉圆交点
  const featurePts = [
    { tag: 'F', pos: frameBase },
    { tag: 'T', pos: surf(0, 0) },
    { tag: 'B', pos: surf(U, 0) },
    { tag: 'D', pos: surf(-U, 0) },
  ];
  if (flags.asPoints) {
    for (const fp of featurePts) {
      items.push(mkPoint(nextId(`${stem}_${fp.tag}`.slice(0, 64)), fp.pos, pointColor, vertexSize));
    }
  }

  // 标注
  const lift = (q0, n) => {
    const q = q0.slice();
    q[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
    return r4Vec(q);
  };
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lT`.slice(0, 64)), `喉圆半径 a=${r4(a)}，(x²+y²)/a²−z²/c²=1`, lift(featurePts[1].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lB`.slice(0, 64)), `上边界圆半径 a cosh U=${r4(geo.rimRadius)}，z=${r4(geo.halfHeight)}`, lift(featurePts[2].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lD`.slice(0, 64)), `下边界圆 z=−${r4(geo.halfHeight)}，直母线端点恰落上下边界圆`, lift(featurePts[3].pos, -1)));
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(u=${r4(frameU)},v=${r4(frameV)})，K=−c²/W²<0`, lift(featurePts[0].pos, 1)));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = r4Vec(W(geo.rimRadius + 0.8, 0, geo.halfHeight + 0.8));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `单叶双曲面 (x²+y²)/${r4(a)}²−z²/${r4(c)}²=1（a=${r4(a)}、c=${r4(c)}、U=${r4(U)}、V=${r4(V)}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rmetric`), `P(u,v)=(a cosh u cos v,a cosh u sin v,c sinh u)，E=W=c²+(a²+c²)sinh²u、F=0、G=a²cosh²u`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rcurv`), `e=ac/√W、f=0、g=−ac cosh²u/√W，H=c(a²−W)/(2aW^{3/2})、K=−c²/W²<0∈[${r4(geo.kMin)},${r4(geo.kMax)}]`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rruling`), `双族直母线 L±(t,s)=(a(cos t∓s sin t),a(sin t±s cos t),cs)，与轴恒角 arccos(c/√(a²+c²))=${r4(geo.axisAngle * 180 / Math.PI)}°`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rasym`), `渐近锥 ρ=(a/c)|z|，半角 arctan(a/c)=${r4(geo.asymptoteAngle * 180 / Math.PI)}°，边界偏离 coth U−1=${r4(geo.asymptoteDev)}`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `曲面面积 A=${r4(geo.area)}（二维 Simpson=${r4(geo.simpsonArea)}），喉圆处 H=${r4(geo.throatH)}`, at(5)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `正交/隐式/度量/差分曲率/双族直母线/渐近锥/面积逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(6)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, a: r4(a), c: r4(c), U: r4(U), V: r4(V), axis, center: r4Vec(center), mode: geo.mode,
      uLines, vLines, uSteps, vSteps, rulingCount, frameU: r4(frameU), frameV: r4(frameV), frameScale: r4(frameScale),
      throatRadius: r4(geo.throatRadius), rimRadius: r4(geo.rimRadius), halfHeight: r4(geo.halfHeight),
      axisAngle: r4(geo.axisAngle), asymptoteAngle: r4(geo.asymptoteAngle), asymptoteDev: r4(geo.asymptoteDev),
      throatH: r4(geo.throatH), area: r4(geo.area), simpsonArea: r4(geo.simpsonArea),
      kMin: r4(geo.kMin), kMax: r4(geo.kMax),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      surfaceColor, rulingAColor, rulingBColor, edgeColor, axisColor, frameColor, pointColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
