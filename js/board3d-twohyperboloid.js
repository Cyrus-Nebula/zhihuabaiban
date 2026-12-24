/**
 * 立体画板「双叶双曲面」（twohyperboloid3d · D111 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（旋转双叶双曲面 / two-sheet hyperboloid of revolution，
 *   口半径尺度 a>0、顶点半距 c>0，局部坐标 (a,b,w) 依轴映射到世界坐标，轴为 w）：
 *   隐式方程 w²/c² − (a²+b²)/a² = 1（即 ρ² = a²(w²/c² − 1)，|w| ≥ c），
 *   双曲参数 P(s,u,v) = (a sinh u cos v, a sinh u sin v, s c cosh u)，
 *   s=+1 上叶、s=−1 下叶，u∈[0,U]，v∈[0,2π)（整周旋转）。记
 *   W = a² cosh²u + c² sinh²u = a² + (a²+c²) sinh²u，ρ = a sinh u，
 *   P_u = (a cosh u cos v, a cosh u sin v, s c sinh u)、
 *   P_v = (−a sinh u sin v, a sinh u cos v, 0)，
 *   第一基本形式 E = W、F = 0、G = a² sinh²u（正交参数网），
 *   EG − F² = a² sinh²u · W，面积元 a sinh u √W。
 *   外法向（凸面朝外：上叶顶点指向 −ẑ、下叶顶点指向 +ẑ、径向分量朝外）
 *   N_out = (c sinh u cos v, c sinh u sin v, −s a cosh u)/√W
 *         = −s (P_u × P_v)/|P_u × P_v|。
 *   第二基本形式 e = −ac/√W、f = 0、g = −ac sinh²u/√W，
 *   主曲率 k₁ = e/E = −ac/W^{3/2}、k₂ = g/G = −c/(a√W)，
 *   平均曲率 H = −c(a²+W)/(2a W^{3/2}) < 0（外法向约定下凸面），
 *   高斯曲率 K = (eg − f²)/(EG − F²) = c²/W² > 0（处处正曲率，与 D107 单叶双曲面
 *   K = −c²/W_1² < 0 严格对偶）；顶点 u→0 处 W=a²，k₁=k₂=−c/a²、
 *   K(O_±)=c²/a⁴、H(O_±)=−c/a²，顶点主曲率半径 a²/c。
 *
 * 渐近锥（原子校验核心，与 D107 单叶双曲面共渐近锥）：
 *   渐近锥 w²/c² − ρ²/a² = 0 即 ρ = (a/c)|w|，半角 arctan(a/c)。
 *   双叶双曲面上点 ρ/|w| = (a/c) tanh u，随 U 增大依 1 − 2/(e^{2U}+1) 收敛到渐近锥；
 *   边界圆半径 R = a sinh U、顶高 halfHeight = c cosh U，
 *   相对渐近锥偏离 1 − tanh U = 2/(e^{2U}+1)
 *   （与 D107 单叶双曲面边界偏离 coth U − 1 = 2/(e^{2U}−1) 构成对偶恒等式）。
 *
 * 面积（全周 v∈[0,2π)）：令 y = cosh u ∈ [1, cosh U]，则 W = (a²+c²)y² − c²，
 *   A₁ = 2πa ∫₁^{cosh U} √((a²+c²)y² − c²) dy，双叶 A = 2A₁；记 A=√(a²+c²)，
 *   ∫√(A²y²−c²) dy = (y/2)√(A²y²−c²) − (c²/(2A)) ln(Ay + √(A²y²−c²))，
 *   下限 y=1 处 √(A²−c²)=a。纬圆周长 C(u) = 2πa sinh u。
 *
 * 与既有命令区别：hyperboloid3d（D107 单叶双曲面，K<0、双族直母线）、
 * conefrustum3d / cone3d / cylinder3d（实体旋转体）、revolve3d（一般旋转面）、
 * catenoid3d（旋转极小曲面 H≡0）、ellipsoid3d（椭球，闭合正曲率）、
 * spherezone3d / sphericalcap3d（球面正曲率）、paraboloid3d（旋转抛物体）、
 * 2D 双曲线均不是带上下两叶、共渐近锥、K=c²/W²>0 的旋转双叶双曲面；
 * twohyperboloid3d 专补「双叶双曲面 / 旋转凸面正曲率 / 渐近锥对偶 / 顶点主曲率半径」考点。
 */

import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

/** 参数边界与默认 */
export const TWOHYPERBOLOID_A_DEFAULT = 1.5;
export const TWOHYPERBOLOID_A_MIN = 0.2;
export const TWOHYPERBOLOID_A_MAX = 8;
export const TWOHYPERBOLOID_C_DEFAULT = 1.2;
export const TWOHYPERBOLOID_C_MIN = 0.2;
export const TWOHYPERBOLOID_C_MAX = 8;
export const TWOHYPERBOLOID_U_DEFAULT = 1;
export const TWOHYPERBOLOID_U_MIN = 0.1;
export const TWOHYPERBOLOID_U_MAX = 3;
export const TWOHYPERBOLOID_ULINES_DEFAULT = 8;
export const TWOHYPERBOLOID_ULINES_MIN = 3;
export const TWOHYPERBOLOID_ULINES_MAX = 25;
export const TWOHYPERBOLOID_VLINES_DEFAULT = 7;
export const TWOHYPERBOLOID_VLINES_MIN = 3;
export const TWOHYPERBOLOID_VLINES_MAX = 25;
export const TWOHYPERBOLOID_USTEPS_DEFAULT = 16;
export const TWOHYPERBOLOID_USTEPS_MIN = 4;
export const TWOHYPERBOLOID_USTEPS_MAX = 64;
export const TWOHYPERBOLOID_VSTEPS_DEFAULT = 32;
export const TWOHYPERBOLOID_VSTEPS_MIN = 8;
export const TWOHYPERBOLOID_VSTEPS_MAX = 96;
export const TWOHYPERBOLOID_CONE_LINES_DEFAULT = 8;
export const TWOHYPERBOLOID_CONE_LINES_MIN = 3;
export const TWOHYPERBOLOID_CONE_LINES_MAX = 24;
export const TWOHYPERBOLOID_AREA_U_STEPS = 256;
export const TWOHYPERBOLOID_AREA_V_STEPS = 128;
export const TWOHYPERBOLOID_DIFF_H = 1e-4;
export const TWOHYPERBOLOID_CHECK_U = 10;
export const TWOHYPERBOLOID_CHECK_V = 8;
export const TWOHYPERBOLOID_CHECK_EPS = 1e-6;
export const TWOHYPERBOLOID_CURV_TOL = 1e-5;
export const TWOHYPERBOLOID_MODE_DEFAULT = 'both';
export const TWOHYPERBOLOID_MODES = Object.freeze(['both', 'surface', 'cone']);
export const TWOHYPERBOLOID_LEAVES = Object.freeze(['upper', 'both']);
export const TWOHYPERBOLOID_AXES = Object.freeze(['x', 'y', 'z']);
export const TWOHYPERBOLOID_VERTEX_SIZE_DEFAULT = 0.09;
export const TWOHYPERBOLOID_VERTEX_SIZE_MIN = 0.01;
export const TWOHYPERBOLOID_VERTEX_SIZE_MAX = 1;
export const TWOHYPERBOLOID_LABEL_LIFT_DEFAULT = 0.15;
export const TWOHYPERBOLOID_COLORS = Object.freeze([
  '#38bdf8', '#f59e0b', '#e11d48', '#16a34a', '#7c3aed', '#64748b', '#222222', '#0ea5e9',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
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

/** 双叶双曲面局部点 P(s,u,v)=(a sinh u cos v, a sinh u sin v, s c cosh u) */
export function twohyperboloidPoint(a, c, s, u, v) {
  return [a * Math.sinh(u) * Math.cos(v), a * Math.sinh(u) * Math.sin(v), s * c * Math.cosh(u)];
}

/** 隐式方程 z²/c² − (x²+y²)/a² − 1 的残差 */
export function twohyperboloidImplicit(a, c, p) {
  return (p[2] * p[2]) / (c * c) - (p[0] * p[0] + p[1] * p[1]) / (a * a) - 1;
}

/** 共渐近锥半径 ρ=(a/c)|z| */
export function twohyperboloidAsymptoteCone(a, c, z) {
  return (a / c) * Math.abs(z);
}

/** 解析活动标架与第一/第二基本形式、主曲率、平均/高斯曲率（外法向约定） */
export function twohyperboloidFrame(a, c, s, u, v) {
  const sh = Math.sinh(u), ch = Math.cosh(u), cv = Math.cos(v), sv = Math.sin(v);
  const W = a * a * ch * ch + c * c * sh * sh;
  const sqrtW = Math.sqrt(W);
  const P = [a * sh * cv, a * sh * sv, s * c * ch];
  const Pu = [a * ch * cv, a * ch * sv, s * c * sh];
  const Pv = [-a * sh * sv, a * sh * cv, 0];
  const N = [(c * sh * cv) / sqrtW, (c * sh * sv) / sqrtW, (-s * a * ch) / sqrtW];
  const E = W, F = 0, G = a * a * sh * sh;
  const e = -(a * c) / sqrtW, f = 0, g = -(a * c * sh * sh) / sqrtW;
  const denom = E * G - F * F;
  const H = (e * G - 2 * f * F + g * E) / (2 * denom);
  const K = (e * g - f * f) / denom;
  return { P, Pu, Pv, N, W, sqrtW, E, F, G, e, f, g, H, K, k1: e / E, k2: g / G };
}

/** 顶点 (0,0,±c) 处解析主曲率、平均/高斯曲率与主曲率半径 */
export function twohyperboloidVertexCurvature(a, c) {
  return { k1: -c / (a * a), k2: -c / (a * a), H: -c / (a * a), K: (c * c) / (a * a * a * a), radius: (a * a) / c };
}

/** 固定步长中心差分独立复算第一/第二基本形式、法向与曲率（法向取外法向 −s·(Pu×Pv)/|·|） */
export function twohyperboloidCurvatureFD(a, c, s, u, v, h = TWOHYPERBOLOID_DIFF_H) {
  const P = (uu, vv) => twohyperboloidPoint(a, c, s, uu, vv);
  const Pu = mul3(sub3(P(u + h, v), P(u - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(P(u, v + h), P(u, v - h)), 1 / (2 * h));
  const Puv0 = P(u, v);
  const Puu = mul3(add3(sub3(P(u + h, v), Puv0), sub3(P(u - h, v), Puv0)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(P(u, v + h), Puv0), sub3(P(u, v - h), Puv0)), 1 / (h * h));
  const Puv = mul3(
    sub3(sub3(P(u + h, v + h), P(u + h, v - h)), sub3(P(u - h, v + h), P(u - h, v - h))),
    1 / (4 * h * h)
  );
  const E = dot3(Pu, Pu), F = dot3(Pu, Pv), G = dot3(Pv, Pv);
  const cross = cross3(Pu, Pv);
  const N = mul3(cross, -s / norm3(cross));
  const e = dot3(Puu, N), f = dot3(Puv, N), g = dot3(Pvv, N);
  const denom = E * G - F * F;
  return { E, F, G, N, e, f, g, H: (e * G - 2 * f * F + g * E) / (2 * denom), K: (e * g - f * f) / denom };
}

/** 单叶 / 双叶全周面积解析闭式：A₁=2πa∫₁^{cosh U}√((a²+c²)y²−c²)dy，A=leaves·A₁ */
export function twohyperboloidAnalyticArea(a, c, U, leaves = 2) {
  const A = Math.hypot(a, c);
  const y1 = Math.cosh(U);
  const w1 = Math.sqrt((a * a + c * c) * y1 * y1 - c * c);
  const F = (y, w) => (y / 2) * w - (c * c / (2 * A)) * Math.log(A * y + w);
  const A1 = 2 * Math.PI * a * (F(y1, w1) - F(1, a));
  return leaves * A1;
}

/** 二维 Simpson 独立核对全周面积（u∈[0,U]、v∈[0,2π)） */
export function twohyperboloidSimpsonArea(a, c, U, uSteps = TWOHYPERBOLOID_AREA_U_STEPS, vSteps = TWOHYPERBOLOID_AREA_V_STEPS) {
  const hu = U / uSteps, hv = TAU / vSteps;
  const wu = (i) => (i === 0 || i === uSteps ? 1 : i % 2 ? 4 : 2);
  const wv = (j) => (j === 0 || j === vSteps ? 1 : j % 2 ? 4 : 2);
  let sum = 0;
  for (let i = 0; i <= uSteps; i++) {
    const u = i * hu, sh = Math.sinh(u), ch = Math.cosh(u);
    const radial = a * sh * Math.sqrt(a * a * ch * ch + c * c * sh * sh);
    for (let j = 0; j <= vSteps; j++) {
      sum += wu(i) * wv(j) * radial;
    }
  }
  return sum * (hu / 3) * (hv / 3);
}

/** 纬圆周长 C(u)=2πa sinh u */
export function twohyperboloidCircumference(a, u) {
  return TAU * a * Math.sinh(u);
}

/** 几何校验 + 守恒原子校验，返回纯参数对象或 {ok:false,error} */
export function twohyperboloidGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !TWOHYPERBOLOID_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? TWOHYPERBOLOID_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !TWOHYPERBOLOID_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/cone' };

  const leaves = c0.leaves === undefined ? 'both' : c0.leaves;
  if (typeof leaves !== 'string' || !TWOHYPERBOLOID_LEAVES.includes(leaves)) return { ok: false, error: 'leaves 需为 upper/both' };

  const a = c0.a === undefined ? TWOHYPERBOLOID_A_DEFAULT : num(c0.a);
  if (a === null || !Number.isFinite(a) || a < TWOHYPERBOLOID_A_MIN || a > TWOHYPERBOLOID_A_MAX) {
    return { ok: false, error: `a 需为 ${TWOHYPERBOLOID_A_MIN}~${TWOHYPERBOLOID_A_MAX}` };
  }
  const c = c0.c === undefined ? TWOHYPERBOLOID_C_DEFAULT : num(c0.c);
  if (c === null || !Number.isFinite(c) || c < TWOHYPERBOLOID_C_MIN || c > TWOHYPERBOLOID_C_MAX) {
    return { ok: false, error: `c 需为 ${TWOHYPERBOLOID_C_MIN}~${TWOHYPERBOLOID_C_MAX}` };
  }
  const U = c0.U === undefined ? TWOHYPERBOLOID_U_DEFAULT : num(c0.U);
  if (U === null || !Number.isFinite(U) || U < TWOHYPERBOLOID_U_MIN || U > TWOHYPERBOLOID_U_MAX) {
    return { ok: false, error: `U 需为 ${TWOHYPERBOLOID_U_MIN}~${TWOHYPERBOLOID_U_MAX}` };
  }

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const uLines = intParam('uLines', TWOHYPERBOLOID_ULINES_DEFAULT, TWOHYPERBOLOID_ULINES_MIN, TWOHYPERBOLOID_ULINES_MAX);
  if (!uLines.ok) return uLines;
  const vLines = intParam('vLines', TWOHYPERBOLOID_VLINES_DEFAULT, TWOHYPERBOLOID_VLINES_MIN, TWOHYPERBOLOID_VLINES_MAX);
  if (!vLines.ok) return vLines;
  const uSteps = intParam('uSteps', TWOHYPERBOLOID_USTEPS_DEFAULT, TWOHYPERBOLOID_USTEPS_MIN, TWOHYPERBOLOID_USTEPS_MAX);
  if (!uSteps.ok) return uSteps;
  const vSteps = intParam('vSteps', TWOHYPERBOLOID_VSTEPS_DEFAULT, TWOHYPERBOLOID_VSTEPS_MIN, TWOHYPERBOLOID_VSTEPS_MAX);
  if (!vSteps.ok) return vSteps;
  if (uSteps.val % 2 !== 0 || vSteps.val % 2 !== 0) return { ok: false, error: 'uSteps/vSteps 需为偶数（Simpson 积分）' };
  const coneLines = intParam('coneLines', TWOHYPERBOLOID_CONE_LINES_DEFAULT, TWOHYPERBOLOID_CONE_LINES_MIN, TWOHYPERBOLOID_CONE_LINES_MAX);
  if (!coneLines.ok) return coneLines;

  // 逐内部网格点（避开 u=0 极点退化）：正交网、隐式方程、法向、中心差分曲率、正曲率凸性
  const signs = leaves === 'both' ? [1, -1] : [1];
  let orthErr = 0, implicitErr = 0, metricErr = 0, normalErr = 0, curvErr = 0;
  let kMin = Infinity, kMax = -Infinity;
  for (const s of signs) {
    for (let i = 1; i <= TWOHYPERBOLOID_CHECK_U; i++) {
      const u = (U * i) / TWOHYPERBOLOID_CHECK_U;
      for (let j = 0; j <= TWOHYPERBOLOID_CHECK_V; j++) {
        const v = (TAU * j) / TWOHYPERBOLOID_CHECK_V;
        const fr = twohyperboloidFrame(a, c, s, u, v);
        const fd = twohyperboloidCurvatureFD(a, c, s, u, v);
        orthErr = Math.max(orthErr, Math.abs(fr.F) / Math.sqrt(fr.E * fr.G),
          Math.abs(fr.E - (a * a + (a * a + c * c) * Math.sinh(u) ** 2)) / fr.E,
          Math.abs(fr.G - (a * a * Math.sinh(u) ** 2)) / fr.G);
        implicitErr = Math.max(implicitErr, Math.abs(twohyperboloidImplicit(a, c, fr.P)));
        metricErr = Math.max(metricErr,
          Math.abs(fd.E - fr.E) / fr.E, Math.abs(fd.F - fr.F), Math.abs(fd.G - fr.G) / fr.G);
        normalErr = Math.max(normalErr, Math.abs(norm3(fr.N) - 1),
          Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu), Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv),
          Math.abs(dot3(fr.N, mul3(cross3(fr.Pu, fr.Pv), -s / norm3(cross3(fr.Pu, fr.Pv)))) - 1));
        const kAna = (c * c) / (fr.W * fr.W);
        const hAna = (-c * (a * a + fr.W)) / (2 * a * fr.W ** 1.5);
        curvErr = Math.max(curvErr,
          Math.abs(fd.e - fr.e), Math.abs(fd.f - fr.f), Math.abs(fd.g - fr.g) / Math.abs(fr.g),
          Math.abs(fd.H - hAna), Math.abs(fr.H - hAna),
          Math.abs(fd.K - kAna) / kAna, Math.abs(fr.K - kAna) / kAna,
          Math.abs(fr.k1 - (-a * c / fr.W ** 1.5)) / Math.abs(fr.k1),
          Math.abs(fr.k2 - (-c / (a * fr.sqrtW))) / Math.abs(fr.k2));
        kMin = Math.min(kMin, kAna);
        kMax = Math.max(kMax, kAna);
      }
    }
  }

  // 顶点解析曲率（外法向凸面：k₁=k₂=−c/a²、K=c²/a⁴、H=−c/a²、主曲率半径 a²/c）
  const vtx = twohyperboloidVertexCurvature(a, c);
  const vertexErr = Math.abs(vtx.K - (c * c) / (a ** 4)) / vtx.K + Math.abs(vtx.H + c / (a * a)) / Math.abs(vtx.H)
    + Math.abs(vtx.radius - (a * a) / c) / vtx.radius;

  // 渐近锥收敛恒等式：边界 ρ/|z| / (a/c) = tanh U，偏离 1−tanh U = 2/(e^{2U}+1)
  const halfHeight = c * Math.cosh(U);
  const rimRadius = a * Math.sinh(U);
  const asymptoteAngle = Math.atan(a / c);
  const coneDev = 1 - rimRadius / halfHeight / (a / c);
  const coneDevClosed = 2 / (Math.exp(2 * U) + 1);
  const coneErr = Math.abs(coneDev - coneDevClosed) / coneDevClosed;
  const conePointErr = Math.abs(twohyperboloidAsymptoteCone(a, c, halfHeight) - rimRadius / (1 - coneDev)) / halfHeight;

  // 面积：解析闭式与独立二维 Simpson 核对
  const leafCount = leaves === 'both' ? 2 : 1;
  const area = twohyperboloidAnalyticArea(a, c, U, leafCount);
  const simpsonArea = leafCount * twohyperboloidSimpsonArea(a, c, U);
  const areaErr = Math.abs(area - simpsonArea) / area;
  const rimCircumference = twohyperboloidCircumference(a, U);

  const checks = { orthErr, implicitErr, metricErr, normalErr, curvErr, vertexErr, coneErr, conePointErr, areaErr };
  for (const [key, val] of Object.entries(checks)) {
    const limit = key === 'curvErr' ? TWOHYPERBOLOID_CURV_TOL : TWOHYPERBOLOID_CHECK_EPS;
    if (val > limit) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, a, c, U, axis, center, mode, leaves, signs,
    uLines: uLines.val, vLines: vLines.val, uSteps: uSteps.val, vSteps: vSteps.val,
    coneLines: coneLines.val, halfHeight, rimRadius, rimCircumference,
    asymptoteAngle, coneDev, area, simpsonArea, kMin, kMax, vertex: vtx, checks,
  };
}

export function resolveTwohyperboloid3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'coneColor', 'edgeColor',
    'axisColor', 'frameColor', 'pointColor', 'labelColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = twohyperboloidGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? TWOHYPERBOLOID_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < TWOHYPERBOLOID_VERTEX_SIZE_MIN || vertexSize > TWOHYPERBOLOID_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${TWOHYPERBOLOID_VERTEX_SIZE_MIN}~${TWOHYPERBOLOID_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? TWOHYPERBOLOID_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = cmd0.frameScale === undefined ? 0.6 : num(cmd0.frameScale);
  if (frameScale === null || frameScale < 0.1 || frameScale > 3) {
    return { ok: false, error: 'frameScale 需为 0.1~3' };
  }
  const frameU = cmd0.frameU === undefined ? geo.U / 2 : num(cmd0.frameU);
  if (frameU === null || !Number.isFinite(frameU) || frameU < 0 || frameU > geo.U) {
    return { ok: false, error: `frameU 需为 0~U（0~${r4(geo.U)}）` };
  }
  const frameV = cmd0.frameV === undefined ? 0 : num(cmd0.frameV);
  if (frameV === null || !Number.isFinite(frameV) || frameV < 0 || frameV > TAU) {
    return { ok: false, error: 'frameV 需为 0~2π' };
  }

  const modeDefaults = {
    asSurface: geo.mode !== 'cone',
    asCone: geo.mode !== 'surface',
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

  const prefix = cmd0.id === undefined ? 'twohyperboloid3d' : cmd0.id;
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

  const pal = TWOHYPERBOLOID_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const coneColor = color(cmd0.coneColor !== undefined ? cmd0.coneColor : colors[1], pal[1]);
  const edgeColor = color(cmd0.edgeColor !== undefined ? cmd0.edgeColor : colors[2], pal[2]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[3], pal[3]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[4], pal[4]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[5], pal[5]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[6], DEFAULT_LABEL_COLOR);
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
  const { a, c, U, axis, center, uLines, vLines, uSteps, vSteps, coneLines, signs, halfHeight, rimRadius } = geo;
  const W = (aa, bb, ww) => localToWorld(axis, center, aa, bb, ww);
  const surf = (s, u, v) => r4Vec(W(...twohyperboloidPoint(a, c, s, u, v)));

  // 正交参数网曲面：每叶 v=const 经线（双曲线支）与 u=const 纬圆
  if (flags.asSurface) {
    for (const s of signs) {
      const tag = s > 0 ? 'u' : 'd';
      for (let j = 0; j < vLines; j++) {
        const v = (TAU * (j + 1)) / (vLines + 1);
        for (let i = 0; i < uSteps; i++) {
          const u1 = (U * i) / uSteps, u2 = (U * (i + 1)) / uSteps;
          items.push(mkLine(nextId(`${stem}_ml_${tag}_${j}_${i}`.slice(0, 64)), surf(s, u1, v), surf(s, u2, v), surfaceColor));
        }
      }
      for (let i = 1; i <= uLines; i++) {
        const u = (U * i) / (uLines + 1);
        for (let j = 0; j < vSteps; j++) {
          const v1 = (TAU * j) / vSteps, v2 = (TAU * (j + 1)) / vSteps;
          items.push(mkLine(nextId(`${stem}_cl_${tag}_${i}_${j}`.slice(0, 64)), surf(s, u, v1), surf(s, u, v2), surfaceColor));
        }
      }
    }
  }

  // 共渐近锥 ρ=(a/c)|z|：过轴截面两条渐近线 + 若干锥面母线（与 D107 单叶双曲面同一锥）
  if (flags.asCone) {
    const zFar = halfHeight + Math.max(a, c);
    const rhoFar = twohyperboloidAsymptoteCone(a, c, zFar);
    for (const [tag, sg] of [['pos', 1], ['neg', -1]]) {
      items.push(mkLine(nextId(`${stem}_asym_${tag}`.slice(0, 64)),
        r4Vec(W(0, 0, 0)), r4Vec(W(sg * rhoFar, 0, sg * zFar)), coneColor));
      for (let k = 1; k < coneLines; k++) {
        const v = (TAU * k) / coneLines;
        items.push(mkLine(nextId(`${stem}_cone_${tag}_${k}`.slice(0, 64)),
          r4Vec(W(0, 0, 0)), r4Vec(W(rhoFar * Math.cos(v), rhoFar * Math.sin(v), sg * zFar)), coneColor));
      }
    }
  }

  // 上下边界圆与顶点（上叶顶点 +c、下叶顶点 −c）
  if (flags.asEdges) {
    for (const s of signs) {
      const tag = s > 0 ? 'u' : 'd';
      for (let j = 0; j < vSteps; j++) {
        const v1 = (TAU * j) / vSteps, v2 = (TAU * (j + 1)) / vSteps;
        items.push(mkLine(nextId(`${stem}_e_${tag}_${j}`.slice(0, 64)), surf(s, U, v1), surf(s, U, v2), edgeColor));
      }
    }
  }

  // 中心轴与原点 O（两叶之间间隙的中点）
  if (flags.asAxis) {
    const half = halfHeight + Math.max(a, c);
    items.push(mkLine(nextId(`${stem}_wn`.slice(0, 64)), r4Vec(W(0, 0, -half)), r4Vec(W(0, 0, half)), axisColor));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
  }

  // 上叶 (frameU, frameV) 处正交活动标架：ê_u、ê_v、N_out 两两正交
  const fr = twohyperboloidFrame(a, c, 1, frameU, frameV);
  const frameBase = r4Vec(W(fr.P[0], fr.P[1], fr.P[2]));
  if (flags.asFrame) {
    for (const [tag, dir] of [['u', fr.Pu], ['v', fr.Pv], ['n', fr.N]]) {
      const unit = mul3(dir, 1 / norm3(dir));
      const tip = r4Vec(W(fr.P[0] + frameScale * unit[0], fr.P[1] + frameScale * unit[1], fr.P[2] + frameScale * unit[2]));
      items.push(mkLine(nextId(`${stem}_f${tag}`.slice(0, 64)), frameBase, tip, frameColor));
    }
  }

  // 特征点：上/下顶点、上/下边界圆点、标架基点 F
  const featurePts = [
    { tag: 'F', pos: frameBase },
    { tag: 'Vp', pos: r4Vec(W(0, 0, c)) },
    { tag: 'Vn', pos: r4Vec(W(0, 0, -c)) },
    { tag: 'Bp', pos: surf(1, U, 0) },
    { tag: 'Bn', pos: surf(-1, U, 0) },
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
    items.push(mkLabel(nextId(`${stem}_lVp`.slice(0, 64)), `上叶顶点 V₊=(0,0,${r4(c)})，K=${r4(geo.vertex.K)}，主曲率半径 a²/c=${r4(geo.vertex.radius)}`, lift(featurePts[1].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lVn`.slice(0, 64)), `下叶顶点 V₋=(0,0,−${r4(c)})，两叶关于 xy 平面对称`, lift(featurePts[2].pos, -1)));
    items.push(mkLabel(nextId(`${stem}_lBp`.slice(0, 64)), `上边界圆半径 a sinh U=${r4(rimRadius)}，|z|=c cosh U=${r4(halfHeight)}`, lift(featurePts[3].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(u=${r4(frameU)},v=${r4(frameV)})，K=c²/W²>0`, lift(featurePts[0].pos, 1)));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = r4Vec(W(rimRadius + 0.8, 0, halfHeight + 0.8));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `双叶双曲面 z²/${r4(c)}²−(x²+y²)/${r4(a)}²=1（a=${r4(a)}、c=${r4(c)}、U=${r4(U)}、叶=${geo.leaves}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rmetric`), `P(s,u,v)=(a sinh u cos v,a sinh u sin v,s c cosh u)，E=W=a²+(a²+c²)sinh²u、F=0、G=a²sinh²u`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rcurv`), `外法向 N=(c sinh u cos v,c sinh u sin v,−s a cosh u)/√W，H=−c(a²+W)/(2aW^{3/2})<0、K=c²/W²>0∈[${r4(geo.kMin)},${r4(geo.kMax)}]`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rapex`), `顶点主曲率 k₁=k₂=−c/a²=${r4(geo.vertex.k1)}、K(O)=c²/a⁴=${r4(geo.vertex.K)}、主曲率半径 a²/c=${r4(geo.vertex.radius)}`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rcone`), `共渐近锥 ρ=(a/c)|z|，半角 arctan(a/c)=${r4(geo.asymptoteAngle * 180 / Math.PI)}°，边界偏离 1−tanh U=${r4(geo.coneDev)}（单叶双曲面对偶 coth U−1）`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `曲面面积 A=${r4(geo.area)}（二维 Simpson=${r4(geo.simpsonArea)}），边界圆周长=${r4(geo.rimCircumference)}`, at(5)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `正交/隐式/度量/差分曲率/顶点曲率/渐近锥/面积逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(6)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, a: r4(a), c: r4(c), U: r4(U), axis, center: r4Vec(center), mode: geo.mode, leaves: geo.leaves,
      uLines, vLines, uSteps, vSteps, coneLines, frameU: r4(frameU), frameV: r4(frameV), frameScale: r4(frameScale),
      halfHeight: r4(halfHeight), rimRadius: r4(rimRadius), rimCircumference: r4(geo.rimCircumference),
      asymptoteAngle: r4(geo.asymptoteAngle), coneDev: r4(geo.coneDev),
      vertexK: r4(geo.vertex.K), vertexH: r4(geo.vertex.H), vertexRadius: r4(geo.vertex.radius),
      area: r4(geo.area), simpsonArea: r4(geo.simpsonArea),
      kMin: r4(geo.kMin), kMax: r4(geo.kMax),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      surfaceColor, coneColor, edgeColor, axisColor, frameColor, pointColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
