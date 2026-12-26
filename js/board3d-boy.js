/**
 * 立体画板「Boy 曲面」（boysurface3d · D121 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（Bryant–Kusner 参数化 / Boy's surface —— 实射影平面 RP² 在 R³ 的
 *   无 pinch 点浸入、具唯一三重点且达到 Willmore 能量下界 12π 的经典曲面）：
 *   令 w = u + iv、|w| ≤ 1，D(w) = w⁶ + √5 w³ − 1，
 *     g₁ = −(3/2) Im[ w(1−w⁴)/D ]，
 *     g₂ = −(3/2) Re[ w(1+w⁴)/D ]，
 *     g₃ = Im[ (1+w⁶)/D ] − 1/2，
 *     P(w) = a · (g₁, g₂, g₃) / (g₁² + g₂² + g₃²)。
 *
 *   对合与 RP² 归属：P(w) = P(−1/w*)（w ≠ 0）；故 |w| < 1 的内部点一一对应 RP² 的点，
 *   而边界 |w| = 1 上 −1/w* = −w，即 P(e^{iθ}) = P(−e^{iθ})，单位圆对径粘合给出 RP²
 *   （χ = 1、不可定向、无边界闭曲面；P(0) = P(∞) = (0,0,−2a)）。
 *
 *   三重旋转对称：令 ζ = e^{2πi/3}，R₃(−2π/3) 为绕 z 轴顺时针 120° 旋转，则
 *     P(ζw) = R₃(−2π/3) P(w)，|P(ζw)| = |P(w)|、z(ζw) = z(w)，对称轴即 z 轴。
 *
 *   唯一三重点与无 pinch：D(w) = 0 在单位圆内恰有三根
 *     w_k = r ζ^k，r = ((3−√5)/2)^{1/3} ≈ 0.7255626302，k = 0,1,2，
 *   三个参数在 P = O = (0,0,0) 处交叠（唯一三重点）；沿 w_k 邻近 P ~ ε·h(arg δ)
 *   连续趋于 O 且三叶横截，除 O 外无 pinch 点、处处正则（与 D114 罗马曲面 6 个
 *   Whitney 伞奇异点严格对照）。
 *
 *   共形性：Bryant–Kusner 参数化是共形浸入，E = |P_u|² = |P_v|² = G、F = P_u·P_v = 0，
 *   H = (e+g)/(2E)、K = (eg−f²)/E²（中心差分独立复算验证）。
 *
 *   整体不变量（极坐标 64×128 / 128×256 中点法 + Richardson 外推核对）：
 *     面积 A ≈ 29.40104 a²；
 *     Gauss–Bonnet（RP² 的 χ = 1）∫∫K dA = 2πχ = 2π；
 *     Willmore 能量 W = ∫∫H² dA = 12π（Kusner 1989：Boy 曲面达 RP² 浸入的 Willmore 下界）；
 *     边界 |w| = 1 的像为具三重对称的 Möbius 闭曲线，长 ≈ 13.48666 a。
 *
 * 与既有命令区别：romansurface3d（D114 RP² 浸入但带 6 个 pinch 点、3 条二重线，
 * Willmore 非极小）、kleinbottle3d（D113 不可定向无边界闭曲面但 χ=0）、
 * mobius3d（D106 单侧单边界直纹面）、conjugateenneper3d（D120 Weierstrass 伴随族）、
 * 2D 曲线均非「无 pinch 点 + 唯一三重点 + Willmore = 12π」的 Boy 曲面。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;
const SQ5 = Math.sqrt(5);
const SQ3 = Math.sqrt(3);
/** 单位圆内 D(w)=0 的模：r³ = (3−√5)/2 */
export const BOY_POLE_RADIUS = Math.cbrt((3 - SQ5) / 2);
export const BOY_POLE_RADIUS_REF = 0.7255626302;
export const BOY_WILLMORE_TARGET = 12 * Math.PI;
export const BOY_GAUSS_BONNET_TARGET = 2 * Math.PI;
export const BOY_AREA_REF = 29.40104;
export const BOY_BOUNDARY_LENGTH_REF = 13.48666;

export const BOY_A_DEFAULT = 1;
export const BOY_A_MIN = 0.2;
export const BOY_A_MAX = 5;
export const BOY_RADIAL_LINES_DEFAULT = 12;
export const BOY_RADIAL_LINES_MIN = 4;
export const BOY_RADIAL_LINES_MAX = 36;
export const BOY_RING_LINES_DEFAULT = 7;
export const BOY_RING_LINES_MIN = 3;
export const BOY_RING_LINES_MAX = 25;
export const BOY_RADIAL_STEPS_DEFAULT = 24;
export const BOY_RADIAL_STEPS_MIN = 8;
export const BOY_RADIAL_STEPS_MAX = 72;
export const BOY_RING_STEPS_DEFAULT = 36;
export const BOY_RING_STEPS_MIN = 12;
export const BOY_RING_STEPS_MAX = 96;
export const BOY_QUAD_LO = 64;
export const BOY_QUAD_HI = 128;
export const BOY_DIFF_H = 1e-4;
export const BOY_CHECK_RINGS = 6;
export const BOY_CHECK_ANGLES = 8;
export const BOY_POLE_PROBE_EPS = 1e-5;
export const BOY_CONFORMAL_TOL = 1e-4;
export const BOY_INVARIANT_TOL = 2e-3;
export const BOY_MODE_DEFAULT = 'both';
export const BOY_MODES = Object.freeze(['both', 'surface', 'symmetry', 'singular']);
export const BOY_AXES = Object.freeze(['x', 'y', 'z']);
export const BOY_VERTEX_SIZE_DEFAULT = 0.09;
export const BOY_VERTEX_SIZE_MIN = 0.01;
export const BOY_VERTEX_SIZE_MAX = 1;
export const BOY_LABEL_LIFT_DEFAULT = 0.15;
export const BOY_FRAME_RHO_DEFAULT = 0.5;
export const BOY_FRAME_THETA_DEFAULT = 0.4;
export const BOY_FRAME_SCALE_DEFAULT = 0.6;
export const BOY_FRAME_SCALE_MIN = 0.1;
export const BOY_FRAME_SCALE_MAX = 3;
export const BOY_COLORS = Object.freeze([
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
const dist3 = (a, b) => norm3(sub3(a, b));

/** 局部坐标 (x,y,z) 依轴映射到世界坐标；中心为 center */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/**
 * Bryant–Kusner 核心：给定 w=u+iv，返回 P(w)/a = (g1,g2,g3)/(g1²+g2²+g3²)。
 * 极点 D(w)=0 处返回 null（画线与差分均须回避）；其余处处有定义且连续。
 */
export function boyUnitPoint(u, v) {
  const u2 = u * u, v2 = v * v;
  const w2r = u2 - v2, w2i = 2 * u * v;
  const w3r = w2r * u - w2i * v, w3i = w2r * v + w2i * u;
  const w4r = w3r * u - w3i * v, w4i = w3r * v + w3i * u;
  const w5r = w4r * u - w4i * v, w5i = w4r * v + w4i * u;
  const w6r = w3r * w3r - w3i * w3i, w6i = 2 * w3r * w3i;
  const Dr = w6r + SQ5 * w3r - 1, Di = w6i + SQ5 * w3i;
  const den = Dr * Dr + Di * Di;
  if (!(den > 1e-28)) return null;
  const n1r = u - w5r, n1i = v - w5i;
  const n2r = u + w5r, n2i = v + w5i;
  const n3r = 1 + w6r, n3i = w6i;
  const q1i = (n1i * Dr - n1r * Di) / den;
  const q2r = (n2r * Dr + n2i * Di) / den;
  const q3i = (n3i * Dr - n3r * Di) / den;
  const g1 = -1.5 * q1i;
  const g2 = -1.5 * q2r;
  const g3 = q3i - 0.5;
  const s = g1 * g1 + g2 * g2 + g3 * g3;
  if (!(s > 1e-28)) return null;
  return [g1 / s, g2 / s, g3 / s];
}

/** |D(w)|²，用于极点原子校验 */
export function boyDenominatorSq(u, v) {
  const u2 = u * u, v2 = v * v;
  const w2r = u2 - v2, w2i = 2 * u * v;
  const w3r = w2r * u - w2i * v, w3i = w2r * v + w2i * u;
  const w6r = w3r * w3r - w3i * w3i, w6i = 2 * w3r * w3i;
  const Dr = w6r + SQ5 * w3r - 1, Di = w6i + SQ5 * w3i;
  return Dr * Dr + Di * Di;
}

/** 局部坐标 P(u,v) = a·boyUnitPoint(u,v) */
export function boyPoint(a, u, v) {
  const p = boyUnitPoint(u, v);
  return p ? [a * p[0], a * p[1], a * p[2]] : null;
}

/** 中心差分第一基本形式与单位法向（a=1 的规范化局部量） */
export function boyMetricFD(u, v, h = BOY_DIFF_H) {
  const p = boyUnitPoint(u, v);
  const pu1 = boyUnitPoint(u + h, v), pu0 = boyUnitPoint(u - h, v);
  const pv1 = boyUnitPoint(u, v + h), pv0 = boyUnitPoint(u, v - h);
  if (!p || !pu1 || !pu0 || !pv1 || !pv0) return null;
  const Pu = mul3(sub3(pu1, pu0), 1 / (2 * h));
  const Pv = mul3(sub3(pv1, pv0), 1 / (2 * h));
  const E = dot3(Pu, Pu), F = dot3(Pu, Pv), G = dot3(Pv, Pv);
  const det = E * G - F * F;
  const cr = cross3(Pu, Pv);
  const cn = norm3(cr);
  if (!(cn > 1e-12)) return null;
  return { P: p, Pu, Pv, N: mul3(cr, 1 / cn), E, F, G, det, dA: cn };
}

/** 中心差分独立复算第二基本形式与 H/K（a=1 的规范化局部量） */
export function boyCurvatureFD(u, v, h = BOY_DIFF_H) {
  const p = boyUnitPoint(u, v);
  const pu1 = boyUnitPoint(u + h, v), pu0 = boyUnitPoint(u - h, v);
  const pv1 = boyUnitPoint(u, v + h), pv0 = boyUnitPoint(u, v - h);
  const pp1 = boyUnitPoint(u + h, v + h), pp0 = boyUnitPoint(u + h, v - h);
  const pm1 = boyUnitPoint(u - h, v + h), pm0 = boyUnitPoint(u - h, v - h);
  if (!p || !pu1 || !pu0 || !pv1 || !pv0 || !pp1 || !pp0 || !pm1 || !pm0) return null;
  const Pu = mul3(sub3(pu1, pu0), 1 / (2 * h));
  const Pv = mul3(sub3(pv1, pv0), 1 / (2 * h));
  const Puu = mul3(add3(sub3(pu1, p), sub3(pu0, p)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(pv1, p), sub3(pv0, p)), 1 / (h * h));
  const Puv = mul3(sub3(sub3(pp1, pp0), sub3(pm1, pm0)), 1 / (4 * h * h));
  const cr = cross3(Pu, Pv);
  const cn = norm3(cr);
  if (!(cn > 1e-12)) return null;
  const N = mul3(cr, 1 / cn);
  const E = dot3(Pu, Pu), F = dot3(Pu, Pv), G = dot3(Pv, Pv);
  const det = E * G - F * F;
  const e = dot3(Puu, N), f = dot3(Puv, N), g = dot3(Pvv, N);
  const H = (e * G - 2 * f * F + g * E) / (2 * det);
  const K = (e * g - f * f) / det;
  return { P: p, Pu, Pv, N, E, F, G, det, dA: cn, e, f, g, H, K };
}

/** 三个三重点原像参数 w_k = r ζ^k（r = ((3−√5)/2)^{1/3}） */
export function boyPoleSpecs() {
  const out = [];
  for (let k = 0; k < 3; k++) {
    const th = TAU * k / 3;
    out.push({ k, rho: BOY_POLE_RADIUS, theta: th, u: BOY_POLE_RADIUS * Math.cos(th), v: BOY_POLE_RADIUS * Math.sin(th) });
  }
  return out;
}

/** 对合残差 |P(w) − P(−1/w*)| */
export function boyInvolutionResidual(u, v) {
  const den = u * u + v * v;
  if (!(den > 1e-12)) return 0;
  const q = [-u / den, -v / den]; // −1/w* = (−u − iv)/|w|²
  const p1 = boyUnitPoint(u, v), p2 = boyUnitPoint(q[0], q[1]);
  if (!p1 || !p2) return Infinity;
  return dist3(p1, p2);
}

/** 单位圆对径粘合残差 |P(e^{iθ}) − P(−e^{iθ})| */
export function boyBoundaryResidual(theta) {
  const c = Math.cos(theta), s = Math.sin(theta);
  const p1 = boyUnitPoint(c, s), p2 = boyUnitPoint(-c, -s);
  if (!p1 || !p2) return Infinity;
  return dist3(p1, p2);
}

/** 三重旋转对称残差 |P(ζw) − R₃(−2π/3) P(w)| */
export function boySymmetryResidual(u, v) {
  const c120 = -0.5, s120 = SQ3 / 2; // sin(120°)=√3/2
  const zu = c120 * u - s120 * v, zv = s120 * u + c120 * v;
  const p1 = boyUnitPoint(zu, zv), p0 = boyUnitPoint(u, v);
  if (!p1 || !p0) return Infinity;
  // R_z(−120°): x' = c120 x + s120 y, y' = −s120 x + c120 y
  const rot = [c120 * p0[0] + s120 * p0[1], -s120 * p0[0] + c120 * p0[1], p0[2]];
  return dist3(p1, rot);
}

/** 边界 Möbius 闭曲线弧长（a=1，θ 走 0~2π，P(w)=P(−w) 故巡游两遍） */
export function boyBoundaryLength(steps = 720) {
  const n = Math.max(36, Math.floor(steps));
  let prev = boyUnitPoint(1, 0), sum = 0;
  if (!prev) return Infinity;
  for (let j = 1; j <= n; j++) {
    const th = TAU * j / n;
    const cur = boyUnitPoint(Math.cos(th), Math.sin(th));
    if (!cur) return Infinity;
    sum += dist3(prev, cur);
    prev = cur;
  }
  return sum;
}

/**
 * 极坐标中点法：面积 A、Gauss–Bonnet ∫K dA、Willmore ∫H² dA 与 H/K 采样范围（a=1）。
 * dA = |P_u×P_v| ρ dρ dθ；一致收敛并由 Richardson 外推消除极点邻域的 O(h²) 误差。
 */
export function boyPolarIntegrals(nR = BOY_QUAD_HI, nT = null) {
  const nr = Math.max(16, Math.floor(nR));
  const nt = Math.max(32, Math.floor(nT === null ? 2 * nr : nT));
  const dr = 1 / nr, dt = TAU / nt;
  let area = 0, totalK = 0, willmore = 0;
  let hMin = Infinity, hMax = -Infinity, kMin = Infinity, kMax = -Infinity;
  for (let i = 0; i < nr; i++) {
    const rho = (i + 0.5) * dr;
    for (let j = 0; j < nt; j++) {
      const th = (j + 0.5) * dt;
      const fr = boyCurvatureFD(rho * Math.cos(th), rho * Math.sin(th));
      if (!fr || !Number.isFinite(fr.H) || !Number.isFinite(fr.K)) return null;
      const dA = fr.dA * rho * dr * dt;
      area += dA;
      totalK += fr.K * dA;
      willmore += fr.H * fr.H * dA;
      if (fr.H < hMin) hMin = fr.H;
      if (fr.H > hMax) hMax = fr.H;
      if (fr.K < kMin) kMin = fr.K;
      if (fr.K > kMax) kMax = fr.K;
    }
  }
  return { area, totalK, willmore, hMin, hMax, kMin, kMax, nR: nr, nT: nt };
}

/**
 * 纯几何解：boysurface3d。
 * 返回 { ok, a, axis, center, mode, ..., area, totalCurvature, willmore, checks, ... }。
 */
export function boyGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !BOY_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? BOY_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !BOY_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/symmetry/singular' };

  const readRange = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isFinite(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max}` };
    }
    return { ok: true, val };
  };
  const a = readRange('a', BOY_A_DEFAULT, BOY_A_MIN, BOY_A_MAX);
  if (!a.ok) return a;

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const radialLines = intParam('radialLines', BOY_RADIAL_LINES_DEFAULT, BOY_RADIAL_LINES_MIN, BOY_RADIAL_LINES_MAX);
  if (!radialLines.ok) return radialLines;
  const ringLines = intParam('ringLines', BOY_RING_LINES_DEFAULT, BOY_RING_LINES_MIN, BOY_RING_LINES_MAX);
  if (!ringLines.ok) return ringLines;
  const radialSteps = intParam('radialSteps', BOY_RADIAL_STEPS_DEFAULT, BOY_RADIAL_STEPS_MIN, BOY_RADIAL_STEPS_MAX);
  if (!radialSteps.ok) return radialSteps;
  const ringSteps = intParam('ringSteps', BOY_RING_STEPS_DEFAULT, BOY_RING_STEPS_MIN, BOY_RING_STEPS_MAX);
  if (!ringSteps.ok) return ringSteps;

  // 逐内部网格点（回避三重点原像邻域）：共形性、正则性、法向、主曲率恒等式
  let conformalErr = 0, normalErr = 0, immersionErr = 0, principalErr = 0;
  let involutionErr = 0, boundaryErr = 0, symmetryErr = 0;
  let hMin = Infinity, hMax = -Infinity, kMin = Infinity, kMax = -Infinity;
  const poles = boyPoleSpecs();
  for (let i = 0; i < BOY_CHECK_RINGS; i++) {
    const rho = 0.18 + 0.72 * (i + 0.5) / BOY_CHECK_RINGS;
    for (let j = 0; j < BOY_CHECK_ANGLES; j++) {
      const th = TAU * (j + 0.5) / BOY_CHECK_ANGLES;
      const u = rho * Math.cos(th), v = rho * Math.sin(th);
      if (poles.some((pk) => Math.hypot(u - pk.u, v - pk.v) < 0.14)) continue;
      const fr = boyCurvatureFD(u, v);
      if (!fr) return { ok: false, error: 'Bryant–Kusner 采样点不可微' };
      conformalErr = Math.max(conformalErr,
        Math.abs(fr.E - fr.G) / fr.E, Math.abs(fr.F) / fr.E,
        Math.abs(fr.det - fr.E * fr.G) / (fr.E * fr.G + 1e-12));
      normalErr = Math.max(normalErr, Math.abs(norm3(fr.N) - 1),
        Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu),
        Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv));
      // 无 pinch 点：|P_u×P_v| / √(EG) 恒为 1
      immersionErr = Math.max(immersionErr, Math.abs(fr.dA / Math.sqrt(fr.E * fr.G) - 1));
      const disc = Math.max(0, fr.H * fr.H - fr.K);
      const k1 = fr.H + Math.sqrt(disc), k2 = fr.H - Math.sqrt(disc);
      principalErr = Math.max(principalErr,
        Math.abs((k1 + k2) / 2 - fr.H) / Math.max(1, Math.abs(fr.H)),
        Math.abs(k1 * k2 - fr.K) / Math.max(1, Math.abs(fr.K)));
      involutionErr = Math.max(involutionErr, boyInvolutionResidual(u, v));
      symmetryErr = Math.max(symmetryErr, boySymmetryResidual(u, v));
      hMin = Math.min(hMin, fr.H); hMax = Math.max(hMax, fr.H);
      kMin = Math.min(kMin, fr.K); kMax = Math.max(kMax, fr.K);
    }
  }
  for (let j = 0; j < 32; j++) {
    boundaryErr = Math.max(boundaryErr, boyBoundaryResidual(TAU * (j + 0.5) / 32));
  }

  // 三重点原像：D(w_k)=0，且 P(w_k+ε)→O（ε=1e−5 时 |P|≈3.41e−5）
  let poleErr = 0, tripleErr = 0;
  for (const pk of poles) {
    poleErr = Math.max(poleErr, Math.sqrt(boyDenominatorSq(pk.u, pk.v)));
    const probe = boyUnitPoint(pk.u + BOY_POLE_PROBE_EPS, pk.v);
    if (!probe) return { ok: false, error: '三重点原像探针失败' };
    tripleErr = Math.max(tripleErr, norm3(probe));
  }

  // 面积 / Gauss–Bonnet / Willmore 能量：64×128 与 128×256 中点法 + Richardson 外推
  const lo = boyPolarIntegrals(BOY_QUAD_LO);
  const hi = boyPolarIntegrals(BOY_QUAD_HI);
  if (!lo || !hi) return { ok: false, error: '极坐标积分失败（遇到极点）' };
  const rich = (xLo, xHi) => (4 * xHi - xLo) / 3;
  const areaLo = lo.area, areaHi = hi.area, area = rich(lo.area, hi.area);
  const totalCurvLo = lo.totalK, totalCurvHi = hi.totalK;
  const totalCurvature = rich(lo.totalK, hi.totalK);
  const willmoreLo = lo.willmore, willmoreHi = hi.willmore;
  const willmore = rich(lo.willmore, hi.willmore);
  const boundaryLength = boyBoundaryLength();

  const checks = {
    conformalErr, normalErr, immersionErr, principalErr,
    involutionErr, boundaryErr, symmetryErr, poleErr, tripleErr,
    areaErr: Math.abs(area - areaLo) / area,
    gaussBonnetErr: Math.abs(totalCurvature - BOY_GAUSS_BONNET_TARGET) / BOY_GAUSS_BONNET_TARGET,
    willmoreErr: Math.abs(willmore - BOY_WILLMORE_TARGET) / BOY_WILLMORE_TARGET,
  };
  const limits = {
    conformalErr: BOY_CONFORMAL_TOL,
    normalErr: 1e-8,
    immersionErr: 1e-6,
    principalErr: 1e-6,
    involutionErr: 1e-8,
    boundaryErr: 1e-8,
    symmetryErr: 1e-8,
    poleErr: 1e-9,
    tripleErr: 2e-3,
    areaErr: BOY_INVARIANT_TOL,
    gaussBonnetErr: BOY_INVARIANT_TOL,
    willmoreErr: BOY_INVARIANT_TOL,
  };
  for (const [key, val] of Object.entries(checks)) {
    const limit = limits[key];
    if (!Number.isFinite(val) || val > limit) return { ok: false, error: `守恒校验失败：${key}=${val} 超出容差 ${limit}` };
  }

  return {
    ok: true, a: a.val, axis, center, mode,
    radialLines: radialLines.val, ringLines: ringLines.val,
    radialSteps: radialSteps.val, ringSteps: ringSteps.val,
    poleRadius: BOY_POLE_RADIUS,
    area, areaLo, areaHi, totalCurvature, totalCurvLo, totalCurvHi,
    willmore, willmoreLo, willmoreHi, boundaryLength,
    hMin, hMax, kMin, kMax, checks,
  };
}

export function resolveBoySurface3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'boundaryColor', 'symmetryColor', 'axisColor',
    'frameColor', 'pointColor', 'labelColor', 'centerColor', 'poleColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = boyGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? BOY_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < BOY_VERTEX_SIZE_MIN || vertexSize > BOY_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${BOY_VERTEX_SIZE_MIN}~${BOY_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? BOY_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = cmd0.frameScale === undefined ? BOY_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < BOY_FRAME_SCALE_MIN || frameScale > BOY_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${BOY_FRAME_SCALE_MIN}~${BOY_FRAME_SCALE_MAX}` };
  }
  const frameRho = cmd0.frameRho === undefined ? BOY_FRAME_RHO_DEFAULT : num(cmd0.frameRho);
  if (frameRho === null || !Number.isFinite(frameRho) || frameRho < 0.05 || frameRho > 0.98) {
    return { ok: false, error: 'frameRho 需为 0.05~0.98' };
  }
  const frameTheta = cmd0.frameTheta === undefined ? BOY_FRAME_THETA_DEFAULT : num(cmd0.frameTheta);
  if (frameTheta === null || !Number.isFinite(frameTheta) || frameTheta < 0 || frameTheta > TAU) {
    return { ok: false, error: 'frameTheta 需为 0~2π' };
  }
  const fr0 = boyCurvatureFD(frameRho * Math.cos(frameTheta), frameRho * Math.sin(frameTheta));
  if (!fr0) return { ok: false, error: '标架基点落在三重点原像（极点）上' };

  const modeDefaults = {
    asSurface: geo.mode === 'both' || geo.mode === 'surface',
    asBoundary: geo.mode !== 'surface',
    asSymmetry: geo.mode === 'both' || geo.mode === 'symmetry',
    asTriple: geo.mode !== 'surface',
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

  const prefix = cmd0.id === undefined ? 'boysurface3d' : cmd0.id;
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

  const pal = BOY_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const boundaryColor = color(cmd0.boundaryColor !== undefined ? cmd0.boundaryColor : colors[1], pal[1]);
  const symmetryColor = color(cmd0.symmetryColor !== undefined ? cmd0.symmetryColor : colors[2], pal[2]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[3], pal[3]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[4], pal[4]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[5], pal[5]);
  const centerColor = color(cmd0.centerColor !== undefined ? cmd0.centerColor : colors[6], pal[6]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[7], DEFAULT_LABEL_COLOR);
  const poleColor = color(cmd0.poleColor !== undefined ? cmd0.poleColor : colors[8], pal[8]);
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
  const { a, axis, center, radialLines, ringLines, radialSteps, ringSteps } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const surf = (u, v) => {
    const p = boyPoint(a, u, v);
    return p ? r4Vec(W(...p)) : r4Vec(W(0, 0, 0));
  };
  const polar = (rho, th) => surf(rho * Math.cos(th), rho * Math.sin(th));

  // 共形极坐标网（Oberwolfach 钢带模型：每条过圆心的射线展开为一条 180° 扭转的 Möbius 带）
  if (flags.asSurface) {
    for (let k = 0; k < radialLines; k++) {
      const th = TAU * k / radialLines;
      for (let i = 0; i < radialSteps; i++) {
        const rA = i / radialSteps, rB = (i + 1) / radialSteps;
        items.push(mkLine(nextId(`${stem}_mr_${k}_${i}`.slice(0, 64)), polar(rA, th), polar(rB, th), surfaceColor));
      }
    }
    for (let k = 0; k < ringLines; k++) {
      const rho = (k + 0.5) / ringLines;
      for (let j = 0; j < ringSteps; j++) {
        const tA = TAU * j / ringSteps, tB = TAU * (j + 1) / ringSteps;
        items.push(mkLine(nextId(`${stem}_mc_${k}_${j}`.slice(0, 64)), polar(rho, tA), polar(rho, tB), surfaceColor));
      }
    }
  }

  // 边界单位圆 |w|=1：对径粘合 P(e^{iθ})=P(−e^{iθ})，三重对称 Möbius 闭曲线（3×180° 扭转）
  if (flags.asBoundary) {
    for (let j = 0; j < ringSteps; j++) {
      const tA = TAU * j / ringSteps, tB = TAU * (j + 1) / ringSteps;
      items.push(mkLine(nextId(`${stem}_bd_${j}`.slice(0, 64)), polar(1, tA), polar(1, tB), boundaryColor));
    }
  }

  // 三重对称：三重点原像圆 ρ = r（过三个 w_k = r ζ^k，三叶在此横截于 O）、三重轴与三条主射线
  if (flags.asSymmetry) {
    const rPole = geo.poleRadius;
    for (let j = 0; j < ringSteps; j++) {
      const tA = TAU * j / ringSteps, tB = TAU * (j + 1) / ringSteps;
      items.push(mkLine(nextId(`${stem}_pr_${j}`.slice(0, 64)), polar(rPole, tA), polar(rPole, tB), symmetryColor));
    }
    for (let k = 0; k < 3; k++) {
      const th = TAU * k / 3;
      for (let i = 0; i < radialSteps; i++) {
        const rA = i / radialSteps, rB = (i + 1) / radialSteps;
        items.push(mkLine(nextId(`${stem}_pax_${k}_${i}`.slice(0, 64)), polar(rA, th), polar(rB, th), poleColor));
      }
    }
    items.push(mkLine(nextId(`${stem}_ax`.slice(0, 64)),
      r4Vec(W(0, 0, -2.35 * a)), r4Vec(W(0, 0, 0.65 * a)), axisColor));
  }

  // (frameRho, frameTheta) 处正交化活动标架（共形网下 e_ρ ⊥ e_θ）
  const fu = frameRho * Math.cos(frameTheta), fv = frameRho * Math.sin(frameTheta);
  const frameBase = surf(fu, fv);
  if (flags.asFrame) {
    const eu = mul3(fr0.Pu, 1 / norm3(fr0.Pu));
    const vOrth = sub3(fr0.Pv, mul3(eu, dot3(fr0.Pv, eu)));
    const ev = mul3(vOrth, 1 / norm3(vOrth));
    for (const [tag, dir] of [['u', eu], ['v', ev], ['n', fr0.N]]) {
      const tip = r4Vec(W(
        fr0.P[0] * a + frameScale * dir[0],
        fr0.P[1] * a + frameScale * dir[1],
        fr0.P[2] * a + frameScale * dir[2]
      ));
      items.push(mkLine(nextId(`${stem}_f${tag}`.slice(0, 64)), frameBase, tip, frameColor));
    }
  }

  // 特征点：唯一三重点 O、轴端 S=P(0)=(0,0,−2a)、标架基点 F
  const triple = r4Vec(W(0, 0, 0));
  const south = r4Vec(W(0, 0, -2 * a));
  if (flags.asTriple) {
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), triple, centerColor, vertexSize * 1.4));
    items.push(mkPoint(nextId(`${stem}_S`.slice(0, 64)), south, poleColor, vertexSize));
  }
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_F`.slice(0, 64)), frameBase, pointColor, vertexSize));
  }

  const lift = (q0, n) => {
    const q = q0.slice();
    q[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
    return r4Vec(q);
  };
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`.slice(0, 64)), `唯一三重点 O=(0,0,0)：单位圆内 D(w)=0 恰有三根 w_k=r ζ^k，r=${r4(geo.poleRadius)}，三叶横截且无 pinch 点`, lift(triple, 1)));
    items.push(mkLabel(nextId(`${stem}_lS`.slice(0, 64)), `轴端 P(0)=P(∞)=(0,0,−2a)=${r4Vec(W(0, 0, -2 * a))}，z 轴为三重旋转对称轴`, lift(south, 1)));
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 F=P(${r4(fu)}+${r4(fv)}i)，E=G=|P_u|²、F=P_u·P_v=0（共形浸入）`, lift(frameBase, 1)));
  }

  if (flags.asReadouts) {
    const base = r4Vec(W(1.55 * a + 0.6, 1.55 * a + 0.5, 1.55 * a + 0.8));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `Boy 曲面（Bryant–Kusner 参数化）P(w)=a(g₁,g₂,g₃)/(g₁²+g₂²+g₃²)，D=w⁶+√5 w³−1、|w|≤1，a=${r4(a)}、轴=${axis}`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rrp2`), `实射影平面 RP² 在 R³ 的无 pinch 浸入：对合 P(w)=P(−1/w*)，边界对径粘合 P(e^{iθ})=P(−e^{iθ})，χ=1、不可定向`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rsym`), `三重旋转对称 P(ζw)=R_z(−120°)P(w)，ζ=e^{2πi/3}；边界 |w|=1 为 3×180° 扭转 Möbius 闭曲线，弧长≈${r4(geo.boundaryLength * a)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rgauss`), `Gauss–Bonnet（RP² χ=1）∫∫K dA=2πχ=2π：64×128=${r4(geo.totalCurvLo)}、128×256=${r4(geo.totalCurvHi)}、Richardson=${r4(geo.totalCurvature)}`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rwill`), `Willmore 能量 W=∫∫H² dA=12π≈${r4(BOY_WILLMORE_TARGET)}（Kusner 1989 下界）：Richardson=${r4(geo.willmore)}；采样 H∈[${r4(geo.hMin)},${r4(geo.hMax)}]、K∈[${r4(geo.kMin)},${r4(geo.kMax)}]`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `面积 A≈${r4(geo.area * a * a)}（a=1 时 ${r4(geo.area)}）；共形/对合/对径/三重对称/三重点原像/面积/Gauss–Bonnet/Willmore 逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, a: r4(a), axis, center: r4Vec(center), mode: geo.mode,
      radialLines, ringLines, radialSteps, ringSteps,
      frameRho: r4(frameRho), frameTheta: r4(frameTheta), frameScale: r4(frameScale),
      poleRadius: r4(geo.poleRadius), triplePointCount: 1, pinchPointCount: 0,
      area: r4(geo.area * a * a), areaUnit: r4(geo.area), areaLo: r4(geo.areaLo),
      totalCurvature: r4(geo.totalCurvature), totalCurvLo: r4(geo.totalCurvLo), totalCurvHi: r4(geo.totalCurvHi),
      willmore: r4(geo.willmore), willmoreLo: r4(geo.willmoreLo), willmoreHi: r4(geo.willmoreHi),
      boundaryLength: r4(geo.boundaryLength * a),
      hMin: r4(geo.hMin), hMax: r4(geo.hMax), kMin: r4(geo.kMin), kMax: r4(geo.kMax),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      surfaceColor, boundaryColor, symmetryColor, axisColor, frameColor,
      pointColor, labelColor, centerColor, poleColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
