/**
 * 立体画板「罗马曲面」（romansurface3d · D114 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（Steiner 罗马曲面 / Steiner's Roman surface —— 实射影平面 RP² 在 R³ 的经典浸入，
 *   局部坐标 (x,y,z)，a>0 为尺度、A=a/2）：
 *   P(u,v) = A (sin 2u cos v, sin 2u sin v, sin²u sin 2v)，
 *   参数基本域 u∈[0,π/2]、v∈[0,2π)（单次覆盖）：
 *     取 p=sin u cos v、q=sin u sin v、r=cos u ≥ 0（S² 半球基本域），则
 *     P = a (pr, qr, pq)，即 [p:q:r]∈RP² 经 (p,q,r) ↦ (pr, qr, pq) 映入 R³；
 *     S² 对径 (u,v) ↦ (π−u, v+π) 给 P(π−u, v+π) = P(u,v)（二重覆盖 RP²，χ=1、不可定向）。
 *
 *   隐式方程：x²y² + y²z² + z²x² = a xyz（把 u=x/a、v=y/a、w=z/a 代入 u²v²+v²w²+w²u²=uvw）。
 *
 *   奇异结构：3 条二重线（x/y/z 轴线段 |t|≤A）与 6 个 pinch 点（Whitney 伞，
 *   (±A,0,0)、(0,±A,0)、(0,0,±A)），原点 O 为三重点（u=0 整条边塌缩到 O，
 *   且 u=π/2 上 v=0,π/2,π,3π/2 四参数同落到 O）；除二重线外单射。
 *
 *   第一基本形式（记 s=sin u、c=cos u、S2=sin 2u、C2=cos 2u、s2v=sin 2v、c2v=cos 2v）：
 *     E = A² (4C2² + S2² sin²2v)
 *     F = A² S2 s² sin 4v
 *     G = A² (S2² + 4 s⁴ cos²2v)
 *     EG − F² = 4 A⁴ (C2²S2² + 4 C2² s⁴ cos²2v + 4 s⁴c⁴ sin²2v) ≥ 0
 *   （仅 s=0 的塌缩边与 6 个 pinch 点处为 0，其余处处正则，面积元 √(EG−F²)）。
 *   P_uu/P_uv/P_vv 与 e/f/g/H/K 取解析式，并用固定步长中心差分独立复算对照：
 *     K = (eg−f²)/(EG−F²) 为内蕴量（与定向无关）；H 依赖定向。
 *
 *   Gauss–Bonnet（闭曲面，含不可定向）：∫∫K dA = 2πχ，RP² 的 χ = 1 ⇒ 2π。
 *   pinch 点处被积函数有对称奇性，取 128²/256² 中点法并 Richardson 外推核对 2π；
 *   面积同为 128²/256² 中点法收敛核对。
 *
 * 与既有命令区别：kleinbottle3d（D113 不可定向无边界闭曲面、8 字浸入）、
 * mobius3d（D106 单侧单边界直纹面）、torus3d（可定向闭环面）、spherezone3d/ellipsoid3d
 * （可定向闭曲面）、enneper3d 等均非实射影平面浸入；romansurface3d 专补
 * 「RP² 浸入 / 3 条二重线 / 6 个 pinch 点（Whitney 伞）/ 原点三重点 / 隐式方程」考点。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;
const U_MAX = Math.PI / 2;

/** 参数边界与默认 */
export const ROMAN_A_DEFAULT = 2;
export const ROMAN_A_MIN = 0.5;
export const ROMAN_A_MAX = 6;
export const ROMAN_ULINES_DEFAULT = 8;
export const ROMAN_ULINES_MIN = 2;
export const ROMAN_ULINES_MAX = 24;
export const ROMAN_VLINES_DEFAULT = 12;
export const ROMAN_VLINES_MIN = 4;
export const ROMAN_VLINES_MAX = 32;
export const ROMAN_SECTIONS_DEFAULT = 4;
export const ROMAN_SECTIONS_MIN = 2;
export const ROMAN_SECTIONS_MAX = 8;
export const ROMAN_USTEPS_DEFAULT = 16;
export const ROMAN_USTEPS_MIN = 6;
export const ROMAN_USTEPS_MAX = 64;
export const ROMAN_VSTEPS_DEFAULT = 32;
export const ROMAN_VSTEPS_MIN = 8;
export const ROMAN_VSTEPS_MAX = 96;
export const ROMAN_QUAD_LO = 128;
export const ROMAN_QUAD_HI = 256;
export const ROMAN_DIFF_H = 1e-5;
export const ROMAN_CHECK_U = 8;
export const ROMAN_CHECK_V = 8;
export const ROMAN_CHECK_EPS = 1e-6;
export const ROMAN_CURV_TOL = 1e-4;
export const ROMAN_IMPLICIT_TOL = 1e-9;
export const ROMAN_AREA_TOL = 1e-4;
export const ROMAN_GB_TOL = 2e-3;
export const ROMAN_MODE_DEFAULT = 'both';
export const ROMAN_MODES = Object.freeze(['both', 'surface', 'sections', 'singular']);
export const ROMAN_AXES = Object.freeze(['x', 'y', 'z']);
export const ROMAN_VERTEX_SIZE_DEFAULT = 0.09;
export const ROMAN_VERTEX_SIZE_MIN = 0.01;
export const ROMAN_VERTEX_SIZE_MAX = 1;
export const ROMAN_LABEL_LIFT_DEFAULT = 0.15;
export const ROMAN_FRAME_U_DEFAULT = 0.6;
export const ROMAN_FRAME_V_DEFAULT = 0.9;
export const ROMAN_FRAME_SCALE_DEFAULT = 0.6;
export const ROMAN_FRAME_SCALE_MIN = 0.1;
export const ROMAN_FRAME_SCALE_MAX = 3;
export const ROMAN_DOUBLE_SEGS = 24;
export const ROMAN_COLORS = Object.freeze([
  '#38bdf8', '#f59e0b', '#22c55e', '#e11d48', '#7c3aed', '#64748b', '#222222', '#0ea5e9', '#d97706',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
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

/** 罗马曲面参数点 P(u,v) = (a/2)(sin2u cos v, sin2u sin v, sin²u sin2v) */
export function romanPoint(a, u, v) {
  const A = a / 2;
  const S2 = Math.sin(2 * u);
  const su = Math.sin(u);
  return [A * S2 * Math.cos(v), A * S2 * Math.sin(v), A * su * su * Math.sin(2 * v)];
}

/** 解析第一基本形式 E/F/G、EG−F² 与面积元 √(EG−F²) */
export function romanMetric(a, u, v) {
  const A = a / 2;
  const s = Math.sin(u), c = Math.cos(u);
  const S2 = Math.sin(2 * u), C2 = Math.cos(2 * u);
  const s2v = Math.sin(2 * v), c2v = Math.cos(2 * v);
  const E = A * A * (4 * C2 * C2 + S2 * S2 * s2v * s2v);
  const F = A * A * S2 * s * s * Math.sin(4 * v);
  const G = A * A * (S2 * S2 + 4 * s * s * s * s * c2v * c2v);
  const den = 4 * A * A * A * A * (C2 * C2 * S2 * S2 + 4 * C2 * C2 * Math.pow(s, 4) * c2v * c2v
    + 4 * Math.pow(s * c, 4) * s2v * s2v);
  return { E, F, G, den, areaDensity: Math.sqrt(den) };
}

/** 解析切向、二阶偏导、单位法向与第一/第二基本形式、H/K（解析展开） */
export function romanFrame(a, u, v) {
  const A = a / 2;
  const s = Math.sin(u), c = Math.cos(u);
  const S2 = Math.sin(2 * u), C2 = Math.cos(2 * u);
  const sv = Math.sin(v), cv = Math.cos(v);
  const s2v = Math.sin(2 * v), c2v = Math.cos(2 * v);
  const P = [A * S2 * cv, A * S2 * sv, A * s * s * s2v];
  const Pu = [2 * A * C2 * cv, 2 * A * C2 * sv, A * S2 * s2v];
  const Pv = [-A * S2 * sv, A * S2 * cv, 2 * A * s * s * c2v];
  const Puu = [-4 * A * S2 * cv, -4 * A * S2 * sv, 2 * A * C2 * s2v];
  const Puv = [-2 * A * C2 * sv, 2 * A * C2 * cv, 2 * A * S2 * c2v];
  const Pvv = [-A * S2 * cv, -A * S2 * sv, -4 * A * s * s * s2v];
  const metric = romanMetric(a, u, v);
  const nRaw = cross3(Pu, Pv);
  const nLen = norm3(nRaw);
  if (!(nLen > 1e-12)) {
    return { P, Pu, Pv, Puu, Puv, Pvv, N: null, e: null, f: null, g: null, H: null, K: null, singular: true, nLen, ...metric };
  }
  const N = mul3(nRaw, 1 / nLen);
  const e = dot3(Puu, N), ff = dot3(Puv, N), g = dot3(Pvv, N);
  const H = (e * metric.G - 2 * ff * metric.F + g * metric.E) / (2 * metric.den);
  const K = (e * g - ff * ff) / metric.den;
  return {
    P, Pu, Pv, Puu, Puv, Pvv, N, e, f: ff, g, H, K, singular: false, ...metric,
    nLen,
  };
}

/** 固定步长中心差分独立复算第一/第二基本形式与 H/K（不复用解析 e/f/g） */
export function romanCurvatureFD(a, u, v, h = ROMAN_DIFF_H) {
  const P = romanPoint(a, u, v);
  const Pu = mul3(sub3(romanPoint(a, u + h, v), romanPoint(a, u - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(romanPoint(a, u, v + h), romanPoint(a, u, v - h)), 1 / (2 * h));
  const Puu = mul3(add3(sub3(romanPoint(a, u + h, v), mul3(P, 2)), romanPoint(a, u - h, v)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(romanPoint(a, u, v + h), mul3(P, 2)), romanPoint(a, u, v - h)), 1 / (h * h));
  const Puv = mul3(
    sub3(sub3(romanPoint(a, u + h, v + h), romanPoint(a, u + h, v - h)),
      sub3(romanPoint(a, u - h, v + h), romanPoint(a, u - h, v - h))),
    1 / (4 * h * h)
  );
  const nRaw = cross3(Pu, Pv);
  const nLen = norm3(nRaw);
  const N = mul3(nRaw, 1 / nLen);
  const E = dot3(Pu, Pu), F = dot3(Pu, Pv), G = dot3(Pv, Pv);
  const e = dot3(Puu, N), f = dot3(Puv, N), g = dot3(Pvv, N);
  const den = E * G - F * F;
  return {
    e, f, g, H: (e * G - 2 * f * F + g * E) / (2 * den), K: (e * g - f * f) / den,
    E, F, G, den, N, Pu, Pv, nLen,
  };
}

/** 隐式方程残差：|x²y² + y²z² + z²x² − a xyz|（以 a⁴ 归一） */
export function romanImplicitResidual(a, x, y, z) {
  return Math.abs(x * x * y * y + y * y * z * z + z * z * x * x - a * x * y * z) / Math.pow(a, 4);
}

/** S² 对径二重覆盖 RP²：P(π−u, v+π) = P(u,v) 的逐点残差 */
export function romanAntipodalResidual(a, u, v) {
  return norm3(sub3(romanPoint(a, Math.PI - u, v + Math.PI), romanPoint(a, u, v)));
}

/** 6 个 pinch 点（Whitney 伞）：参数对与目标坐标 (±A,0,0)、(0,±A,0)、(0,0,±A) */
export function romanPinchSpecs(a) {
  const A = a / 2;
  const P4 = Math.PI / 4;
  return [
    { u: P4, v: 0, target: [A, 0, 0] },
    { u: P4, v: Math.PI / 2, target: [0, A, 0] },
    { u: P4, v: Math.PI, target: [-A, 0, 0] },
    { u: P4, v: 3 * Math.PI / 2, target: [0, -A, 0] },
    { u: Math.PI / 2, v: P4, target: [0, 0, A] },
    { u: Math.PI / 2, v: 3 * P4, target: [0, 0, -A] },
  ];
}

/** pinch 点校验：|P_u×P_v| 归零（退化）且参数点落于 6 个顶点，并确认 EG−F²=0 */
export function romanPinchResidual(a) {
  const A = a / 2;
  let crossErr = 0, posErr = 0, denErr = 0;
  for (const spec of romanPinchSpecs(a)) {
    const fr = romanFrame(a, spec.u, spec.v);
    const p = romanPoint(a, spec.u, spec.v);
    crossErr = Math.max(crossErr, fr.nLen / (A * A));
    posErr = Math.max(posErr, norm3(sub3(p, spec.target)) / A);
    denErr = Math.max(denErr, Math.abs(fr.den) / Math.pow(a, 4));
  }
  return { crossErr, posErr, denErr };
}

/** 三条二重线的参数对重影残差：同一几何点有两组 (u,v) 参数 */
export function romanDoubleLineResidual(a) {
  let err = 0;
  for (let i = 1; i <= 9; i++) {
    const t = i / 10;
    const u = t * Math.PI / 4;
    const v = t * Math.PI / 2;
    // x 轴：v=0 上 u 与 π/2−u 同点；y 轴：v=π/2 同理
    err = Math.max(err,
      norm3(sub3(romanPoint(a, u, 0), romanPoint(a, Math.PI / 2 - u, 0))) / a,
      norm3(sub3(romanPoint(a, u, Math.PI / 2), romanPoint(a, Math.PI / 2 - u, Math.PI / 2))) / a,
      // z 轴：u=π/2 上 v 与 π/2−v 同点（sin 2v = sin(π−2v)）
      norm3(sub3(romanPoint(a, Math.PI / 2, v), romanPoint(a, Math.PI / 2, Math.PI / 2 - v))) / a);
  }
  return err;
}

/** 原点三重点残差：u=0 整条边 + u=π/2 上 v=0,π/2,π,3π/2 四参数都落到原点 O */
export function romanTripleResidual(a) {
  let err = 0;
  for (let i = 0; i <= 8; i++) {
    err = Math.max(err, norm3(romanPoint(a, 0, TAU * i / 8)) / a);
  }
  for (const v of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
    err = Math.max(err, norm3(romanPoint(a, Math.PI / 2, v)) / a);
  }
  return err;
}

/** 二维中点法面积（基本域 u∈[0,π/2]、v∈[0,2π)，节点取网格中心避开 pinch 奇点） */
export function romanMidArea(a, steps = ROMAN_QUAD_HI) {
  const du = U_MAX / steps, dv = TAU / steps;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const u = (i + 0.5) * du;
    for (let j = 0; j < steps; j++) {
      const v = (j + 0.5) * dv;
      sum += romanMetric(a, u, v).areaDensity;
    }
  }
  return sum * du * dv;
}

/** 二维中点法 ∫∫K dA（K 为内蕴量；pinch 点为对称奇性，中点法 128²/256² + Richardson 外推） */
export function romanMidTotalCurvature(a, steps = ROMAN_QUAD_HI) {
  const du = U_MAX / steps, dv = TAU / steps;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const u = (i + 0.5) * du;
    for (let j = 0; j < steps; j++) {
      const v = (j + 0.5) * dv;
      const fr = romanFrame(a, u, v);
      if (fr.singular) continue;
      sum += fr.K * fr.areaDensity;
    }
  }
  return sum * du * dv;
}

/**
 * 纯几何解：罗马曲面 romansurface3d。
 * 返回 { ok, a, axis, center, mode, ..., area, totalCurvature, checks, ... }。
 */
export function romanGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !ROMAN_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? ROMAN_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !ROMAN_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/sections/singular' };

  const readRange = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isFinite(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max}` };
    }
    return { ok: true, val };
  };
  const a = readRange('a', ROMAN_A_DEFAULT, ROMAN_A_MIN, ROMAN_A_MAX);
  if (!a.ok) return a;

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const uLines = intParam('uLines', ROMAN_ULINES_DEFAULT, ROMAN_ULINES_MIN, ROMAN_ULINES_MAX);
  if (!uLines.ok) return uLines;
  const vLines = intParam('vLines', ROMAN_VLINES_DEFAULT, ROMAN_VLINES_MIN, ROMAN_VLINES_MAX);
  if (!vLines.ok) return vLines;
  const sectionCount = intParam('sectionCount', ROMAN_SECTIONS_DEFAULT, ROMAN_SECTIONS_MIN, ROMAN_SECTIONS_MAX);
  if (!sectionCount.ok) return sectionCount;
  const uSteps = intParam('uSteps', ROMAN_USTEPS_DEFAULT, ROMAN_USTEPS_MIN, ROMAN_USTEPS_MAX);
  if (!uSteps.ok) return uSteps;
  const vSteps = intParam('vSteps', ROMAN_VSTEPS_DEFAULT, ROMAN_VSTEPS_MIN, ROMAN_VSTEPS_MAX);
  if (!vSteps.ok) return vSteps;

  const A = a.val / 2;

  // 逐内部网格点（取网格中心避开 pinch 奇点）：解析度量/法向、差分曲率、隐式方程、对径恒等式
  let metricErr = 0, normalErr = 0, curvErr = 0, implicitErr = 0, antipodalErr = 0;
  let kMin = Infinity, kMax = -Infinity, hMin = Infinity, hMax = -Infinity;
  for (let i = 0; i < ROMAN_CHECK_U; i++) {
    const u = U_MAX * (i + 0.5) / ROMAN_CHECK_U;
    for (let j = 0; j < ROMAN_CHECK_V; j++) {
      const v = TAU * (j + 0.5) / ROMAN_CHECK_V;
      const fr = romanFrame(a.val, u, v);
      const fd = romanCurvatureFD(a.val, u, v);
      metricErr = Math.max(metricErr,
        Math.abs(fd.E - fr.E) / Math.max(1e-12, fr.E),
        Math.abs(fd.F - fr.F) / Math.max(1e-12, Math.abs(fr.F)),
        Math.abs(fd.G - fr.G) / Math.max(1e-12, fr.G));
      const closedDen = 4 * Math.pow(A, 4) * (
        Math.pow(Math.cos(2 * u), 2) * Math.pow(Math.sin(2 * u), 2)
        + 4 * Math.pow(Math.cos(2 * u), 2) * Math.pow(Math.sin(u), 4) * Math.pow(Math.cos(2 * v), 2)
        + 4 * Math.pow(Math.sin(u) * Math.cos(u), 4) * Math.pow(Math.sin(2 * v), 2));
      metricErr = Math.max(metricErr,
        Math.abs(fr.den - closedDen) / Math.pow(a.val, 4),
        Math.abs(fr.den - (fr.E * fr.G - fr.F * fr.F)) / Math.pow(a.val, 4));
      normalErr = Math.max(normalErr, Math.abs(norm3(fr.N) - 1),
        Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu),
        Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv));
      curvErr = Math.max(curvErr,
        Math.abs(fd.e - fr.e) / Math.max(1, Math.abs(fr.e)),
        Math.abs(fd.f - fr.f) / Math.max(1, Math.abs(fr.f)),
        Math.abs(fd.g - fr.g) / Math.max(1, Math.abs(fr.g)),
        Math.abs(fd.H - fr.H) / Math.max(1, Math.abs(fr.H)),
        Math.abs(fd.K - fr.K) / Math.max(1, Math.abs(fr.K)));
      implicitErr = Math.max(implicitErr, romanImplicitResidual(a.val, fr.P[0], fr.P[1], fr.P[2]));
      antipodalErr = Math.max(antipodalErr, romanAntipodalResidual(a.val, u, v) / a.val);
      kMin = Math.min(kMin, fr.K);
      kMax = Math.max(kMax, fr.K);
      hMin = Math.min(hMin, fr.H);
      hMax = Math.max(hMax, fr.H);
    }
  }

  // 奇异结构：6 个 pinch 点、3 条二重线、原点三重点
  const pinch = romanPinchResidual(a.val);
  const pinchErr = Math.max(pinch.crossErr, pinch.posErr, pinch.denErr);
  const doubleLineErr = romanDoubleLineResidual(a.val);
  const tripleErr = romanTripleResidual(a.val);

  // 面积与总曲率：128²/256² 中点法；∫∫K dA 以 Richardson 外推核对 Gauss–Bonnet 2πχ=2π
  const areaLo = romanMidArea(a.val, ROMAN_QUAD_LO);
  const area = romanMidArea(a.val, ROMAN_QUAD_HI);
  const areaErr = Math.abs(area - areaLo) / area;
  const totalCurvLo = romanMidTotalCurvature(a.val, ROMAN_QUAD_LO);
  const totalCurvHi = romanMidTotalCurvature(a.val, ROMAN_QUAD_HI);
  const totalCurvature = 2 * totalCurvHi - totalCurvLo;
  const gaussBonnetErr = Math.abs(totalCurvature - TAU) / TAU;

  const checks = {
    metricErr, normalErr, curvErr, implicitErr, antipodalErr,
    pinchErr, doubleLineErr, tripleErr, areaErr, gaussBonnetErr,
  };
  const limits = {
    curvErr: ROMAN_CURV_TOL,
    implicitErr: ROMAN_IMPLICIT_TOL,
    areaErr: ROMAN_AREA_TOL,
    gaussBonnetErr: ROMAN_GB_TOL,
  };
  for (const [key, val] of Object.entries(checks)) {
    const limit = limits[key] !== undefined ? limits[key] : ROMAN_CHECK_EPS;
    if (!Number.isFinite(val) || val > limit) return { ok: false, error: `守恒校验失败：${key}=${val} 超出容差` };
  }

  return {
    ok: true, a: a.val, axis, center, mode,
    uLines: uLines.val, vLines: vLines.val, sectionCount: sectionCount.val,
    uSteps: uSteps.val, vSteps: vSteps.val,
    area, areaLo, totalCurvature, totalCurvLo, totalCurvHi,
    kMin, kMax, hMin, hMax,
    checks,
  };
}

export function resolveRomanSurface3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'sectionColor', 'butterflyColor', 'doubleColor', 'pinchColor',
    'frameColor', 'pointColor', 'labelColor', 'centerColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = romanGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? ROMAN_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < ROMAN_VERTEX_SIZE_MIN || vertexSize > ROMAN_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${ROMAN_VERTEX_SIZE_MIN}~${ROMAN_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? ROMAN_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = cmd0.frameScale === undefined ? ROMAN_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < ROMAN_FRAME_SCALE_MIN || frameScale > ROMAN_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${ROMAN_FRAME_SCALE_MIN}~${ROMAN_FRAME_SCALE_MAX}` };
  }
  const frameU = cmd0.frameU === undefined ? ROMAN_FRAME_U_DEFAULT : num(cmd0.frameU);
  if (frameU === null || !Number.isFinite(frameU) || frameU < 0 || frameU > U_MAX) {
    return { ok: false, error: 'frameU 需为 0~π/2' };
  }
  const frameV = cmd0.frameV === undefined ? ROMAN_FRAME_V_DEFAULT : num(cmd0.frameV);
  if (frameV === null || !Number.isFinite(frameV) || frameV < 0 || frameV > TAU) {
    return { ok: false, error: 'frameV 需为 0~2π' };
  }
  // 标架基点必须落在正则点（6 个 pinch 点与塌缩边处切平面退化，无法归一化标架）
  const fr0 = romanFrame(geo.a, frameU, frameV);
  if (fr0.singular || fr0.nLen < 1e-6 * geo.a * geo.a) {
    return { ok: false, error: '标架基点落在奇异点（pinch）上，切平面退化' };
  }

  const modeDefaults = {
    asSurface: geo.mode === 'both' || geo.mode === 'surface',
    asSections: geo.mode === 'both' || geo.mode === 'sections',
    asDoubleLines: geo.mode !== 'surface',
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

  const prefix = cmd0.id === undefined ? 'romansurface3d' : cmd0.id;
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

  const pal = ROMAN_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const sectionColor = color(cmd0.sectionColor !== undefined ? cmd0.sectionColor : colors[1], pal[1]);
  const butterflyColor = color(cmd0.butterflyColor !== undefined ? cmd0.butterflyColor : colors[2], pal[2]);
  const doubleColor = color(cmd0.doubleColor !== undefined ? cmd0.doubleColor : colors[3], pal[3]);
  const pinchColor = color(cmd0.pinchColor !== undefined ? cmd0.pinchColor : colors[4], pal[4]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[5], pal[5]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[6], pal[6]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[7], DEFAULT_LABEL_COLOR);
  const centerColor = color(cmd0.centerColor !== undefined ? cmd0.centerColor : colors[8], pal[8]);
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
  const { a, axis, center, uLines, vLines, sectionCount, uSteps, vSteps } = geo;
  const A = a / 2;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const surf = (u, v) => r4Vec(W(...romanPoint(a, u, v)));

  // 单次覆盖参数网：u=const 闭曲线（v 走 0~2π）+ v=const 弧（u 走 0~π/2，原点→二重线）
  if (flags.asSurface) {
    for (let k = 0; k < uLines; k++) {
      const u0 = U_MAX * (k + 0.5) / uLines;
      for (let j = 0; j < vSteps; j++) {
        const vA = TAU * j / vSteps, vB = TAU * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_mu_${k}_${j}`.slice(0, 64)), surf(u0, vA), surf(u0, vB), surfaceColor));
      }
    }
    for (let k = 0; k < vLines; k++) {
      const vk = TAU * (k + 0.5) / vLines;
      for (let i = 0; i < uSteps; i++) {
        const uA = U_MAX * i / uSteps, uB = U_MAX * (i + 1) / uSteps;
        items.push(mkLine(nextId(`${stem}_mv_${k}_${i}`.slice(0, 64)), surf(uA, vk), surf(uB, vk), surfaceColor));
      }
    }
  }

  // 高亮 u=const 闭合截面 + u=π/4 蝶形环 P(π/4,v)=(a/2)(cos v,sin v,½sin 2v)（过 4 个 pinch 点）
  if (flags.asSections) {
    for (let k = 0; k < sectionCount; k++) {
      const u0 = U_MAX * (k + 0.5) / sectionCount;
      for (let j = 0; j < vSteps; j++) {
        const vA = TAU * j / vSteps, vB = TAU * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_sec_${k}_${j}`.slice(0, 64)), surf(u0, vA), surf(u0, vB), sectionColor));
      }
    }
    for (let j = 0; j < vSteps; j++) {
      const vA = TAU * j / vSteps, vB = TAU * (j + 1) / vSteps;
      items.push(mkLine(nextId(`${stem}_bf_${j}`.slice(0, 64)), surf(Math.PI / 4, vA), surf(Math.PI / 4, vB), butterflyColor));
    }
  }

  // 3 条二重线：x/y/z 轴线段 [−A,A]（各有 2 支参数重影）
  if (flags.asDoubleLines) {
    for (let i = 0; i < ROMAN_DOUBLE_SEGS; i++) {
      const t0 = -A + 2 * A * i / ROMAN_DOUBLE_SEGS;
      const t1 = -A + 2 * A * (i + 1) / ROMAN_DOUBLE_SEGS;
      items.push(mkLine(nextId(`${stem}_dlx_${i}`.slice(0, 64)), r4Vec(W(t0, 0, 0)), r4Vec(W(t1, 0, 0)), doubleColor));
      items.push(mkLine(nextId(`${stem}_dly_${i}`.slice(0, 64)), r4Vec(W(0, t0, 0)), r4Vec(W(0, t1, 0)), doubleColor));
      items.push(mkLine(nextId(`${stem}_dlz_${i}`.slice(0, 64)), r4Vec(W(0, 0, t0)), r4Vec(W(0, 0, t1)), doubleColor));
    }
  }

  // 6 个 pinch 点（Whitney 伞）+ 原点三重点 O
  const pinchPts = romanPinchSpecs(a).map((sp) => r4Vec(W(...sp.target)));
  if (flags.asPinch) {
    for (let k = 0; k < pinchPts.length; k++) {
      items.push(mkPoint(nextId(`${stem}_pk${k}`.slice(0, 64)), pinchPts[k], pinchColor, vertexSize));
    }
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), centerColor, vertexSize));
  }

  // (frameU, frameV) 处正交化活动标架
  const fr = romanFrame(a, frameU, frameV);
  const frameBase = surf(frameU, frameV);
  if (flags.asFrame) {
    const eu = mul3(fr.Pu, 1 / norm3(fr.Pu));
    const vOrth = sub3(fr.Pv, mul3(eu, dot3(fr.Pv, eu)));
    const ev = mul3(vOrth, 1 / norm3(vOrth));
    for (const [tag, dir] of [['u', eu], ['v', ev], ['n', fr.N]]) {
      const tip = r4Vec(W(
        fr.P[0] + frameScale * dir[0],
        fr.P[1] + frameScale * dir[1],
        fr.P[2] + frameScale * dir[2]
      ));
      items.push(mkLine(nextId(`${stem}_f${tag}`.slice(0, 64)), frameBase, tip, frameColor));
    }
  }

  // 特征点：标架基点 F
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_F`.slice(0, 64)), frameBase, pointColor, vertexSize));
  }

  const lift = (q0, n) => {
    const q = q0.slice();
    q[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
    return r4Vec(q);
  };
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(u=${r4(frameU)},v=${r4(frameV)})：E=A²(4cos²2u+sin²2u sin²2v)，F=A² sin2u sin²u sin4v，A=a/2`, lift(frameBase, 1)));
    items.push(mkLabel(nextId(`${stem}_lbf`.slice(0, 64)), `蝶形环 u=π/4：P=(a/2)(cos v,sin v,½sin 2v)，过 4 个 pinch 点 (±a/2,0,0)、(0,±a/2,0)`, lift(surf(Math.PI / 4, Math.PI / 4), 1)));
    items.push(mkLabel(nextId(`${stem}_lpk`.slice(0, 64)), `pinch 点（Whitney 伞）(a/2,0,0)：P_u×P_v=0，EG−F²=0；共 6 个`, lift(pinchPts[0], 1)));
  }

  if (flags.asReadouts) {
    const base = r4Vec(W(A + 1.2, A + 0.8, A + 1.4));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `罗马曲面（Steiner 罗马曲面）P(u,v)=(a/2)(sin2u cos v, sin2u sin v, sin²u sin2v)，u∈[0,π/2]、v∈[0,2π)，a=${r4(a)}、轴=${axis}；隐式 x²y²+y²z²+z²x²=a xyz`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rrp2`), `实射影平面 RP² 在 R³ 的经典浸入：χ=1、不可定向；对径二重覆盖 P(π−u,v+π)=P(u,v)`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rsing`), `3 条二重线（x/y/z 轴线段 |t|≤a/2=${r4(A)}）、6 个 pinch 点 (±a/2,0,0),(0,±a/2,0),(0,0,±a/2)、原点 O 三重点`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rmetric`), `E=A²(4cos²2u+sin²2u sin²2v)、F=A² sin2u sin²u sin4v、G=A²(sin²2u+4sin⁴u cos²2v)，EG−F²=4A⁴(C2²S2²+4C2²s⁴c2v²+4s⁴c⁴s2v²)`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rgauss`), `Gauss–Bonnet（闭曲面含不可定向）∫∫K dA=2πχ=2π，256² 中点法=${r4(geo.totalCurvHi)}、128²=${r4(geo.totalCurvLo)}、Richardson=${r4(geo.totalCurvature)}；校验网格 K∈[${r4(geo.kMin)},${r4(geo.kMax)}]、H∈[${r4(geo.hMin)},${r4(geo.hMax)}]（pinch 附近 K 无界）`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `单次覆盖面积 A=${r4(geo.area)}（128² 中点法=${r4(geo.areaLo)}）；度量/法向/差分曲率/隐式/对径/pinch/二重线/三重点/面积/总曲率逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, a: r4(a), axis, center: r4Vec(center), mode: geo.mode,
      uLines, vLines, sectionCount, uSteps, vSteps,
      frameU: r4(frameU), frameV: r4(frameV), frameScale: r4(frameScale),
      area: r4(geo.area), areaLo: r4(geo.areaLo),
      totalCurvature: r4(geo.totalCurvature), totalCurvHi: r4(geo.totalCurvHi), totalCurvLo: r4(geo.totalCurvLo),
      kMin: r4(geo.kMin), kMax: r4(geo.kMax), hMin: r4(geo.hMin), hMax: r4(geo.hMax),
      pinchCount: 6, doubleLineCount: 3, triplePointCount: 1,
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      surfaceColor, sectionColor, butterflyColor, doubleColor, pinchColor, frameColor,
      pointColor, labelColor, centerColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
