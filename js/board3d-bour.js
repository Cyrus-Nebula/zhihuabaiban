/**
 * 立体画板「Bour 极小曲面 / Bour minimal surface (k=2)」（bour3d · D128 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（Weierstrass 数据 f=1、g=w²，k=2 阶 Bour 曲面；k=1 即 D109 Enneper 曲面，
 *   但本命令是 k=2 的不同曲面：总曲率 −8π 而非 −4π、三阶旋转对称而非二阶）：
 *   令复参数 w=u+iv，尺度 a>0，Weierstrass 表示
 *     Φ(w) = a·((1−w⁴)/2, i(1+w⁴)/2, w²) dw,   P = 2 Re ∫₀^w Φ,
 *   闭式为
 *     x = a·Re(w − w̄⁵/5) = a·(u − Re(w⁵)/5),
 *     y = −a·Im(w + w⁵/5) = −a·(v + Im(w⁵)/5),
 *     z = (2a/3)·Re(w³)。
 *   记 ρ=|w|，则
 *     E = G = a²(1+ρ⁴)²,  F = 0  （等温 / 共形参数网），
 *     N = (2Re(w²), 2Im(w²), ρ⁴−1)/(1+ρ⁴)  （高斯映射 = g=w²，次数 2），
 *     H ≡ 0  （ΔP = P_uu + P_vv ≡ 0 的调和极小性），
 *     K = −16ρ² / [a²(1+ρ⁴)⁴] ≤ 0，仅在平点 w=0 取 0，
 *     ∫∫ K dA = −4π·deg(g) = −8π  （有限总曲率 −8π）。
 *   其中无量纲 σ=ρ⁴/(1+ρ⁴) 下 K dA = −8π dσ，两级中点积分原子核对。
 *
 *   精确结构不变式：
 *     · 直线渐近射线：θ_k = π/6 + kπ/3 (k=0..5) 时 w=ρe^{iθ_k} 映到 z=0 平面内
 *       ζ=x−iy=e^{iθ_k}(ρ+ρ⁵/5)，即 6 条从原点出发的直线射线，两两对消成 3 条过原点直线；
 *     · 三重旋转对称：w→ωw (ω=e^{2πi/3}) 对应 (x,y,z) 绕 z 轴旋转 −2π/3；
 *     · 中心反演 P(−w)=−P(w) 与镜像 P(ū)=(x,−y,z)；
 *     · 平点 O=P(0)=(0,0,0)，此处 K=0、H=0、法向 N=(0,0,−1)。
 *   与 enneper3d（k=1）、conjugateenneper3d（Enneper 伴随族）、catenoid3d /
 *   helicoid3d / scherk3d / scherk2nd3d（其它极小曲面）、2D 参数曲线严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

export const BOUR_A_DEFAULT = 1;
export const BOUR_A_MIN = 0.2;
export const BOUR_A_MAX = 5;
export const BOUR_RADIUS_DEFAULT = 1.3;
export const BOUR_RADIUS_MIN = 0.4;
export const BOUR_RADIUS_MAX = 2.5;
export const BOUR_RADIAL_DEFAULT = 12;
export const BOUR_RADIAL_MIN = 3;
export const BOUR_RADIAL_MAX = 36;
export const BOUR_RING_DEFAULT = 9;
export const BOUR_RING_MIN = 3;
export const BOUR_RING_MAX = 30;
export const BOUR_RADIAL_STEPS_DEFAULT = 24;
export const BOUR_RADIAL_STEPS_MIN = 8;
export const BOUR_RADIAL_STEPS_MAX = 72;
export const BOUR_RING_STEPS_DEFAULT = 36;
export const BOUR_RING_STEPS_MIN = 12;
export const BOUR_RING_STEPS_MAX = 96;
export const BOUR_FRAME_U_DEFAULT = 0.55;
export const BOUR_FRAME_V_DEFAULT = 0.25;
export const BOUR_FRAME_SCALE_DEFAULT = 0.35;
export const BOUR_FRAME_SCALE_MIN = 0.1;
export const BOUR_FRAME_SCALE_MAX = 2;
export const BOUR_QUAD_LO = 128;
export const BOUR_QUAD_HI = 256;
export const BOUR_QUAD_SIGMA_MAX = 0.999999;
export const BOUR_FD_SIGMA_MAX = 0.98;
export const BOUR_DIFF_H = 1e-5;
export const BOUR_H_TOL = 5e-6;
export const BOUR_CONFORMAL_TOL = 1e-9;
export const BOUR_CURV_TOL = 3e-3;
export const BOUR_DERIV_TOL = 1e-4;
export const BOUR_SYMM_TOL = 1e-9;
export const BOUR_TOTAL_K_TOL = 1e-5;
export const BOUR_MODE_DEFAULT = 'both';
export const BOUR_MODES = Object.freeze(['both', 'surface', 'lines', 'features']);
export const BOUR_AXES = Object.freeze(['x', 'y', 'z']);
export const BOUR_VERTEX_SIZE_DEFAULT = 0.09;
export const BOUR_VERTEX_SIZE_MIN = 0.01;
export const BOUR_VERTEX_SIZE_MAX = 1;
export const BOUR_LABEL_LIFT_DEFAULT = 0.15;
export const BOUR_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#22c55e', '#f59e0b', '#7c3aed', '#64748b', '#222222', '#0ea5e9', '#d97706',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** 局部坐标 (x,y,z) 依轴映射到世界坐标（对称面 z=0 与三重旋转轴均为局部 z 轴） */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/** 复数乘法（返回 [实, 虚]） */
function cMul(ar, ai, br, bi) {
  return [ar * br - ai * bi, ar * bi + ai * br];
}

/** w², w³, w⁴, w⁵ 的实部与虚部 */
export function bourW2(u, v) { return [u * u - v * v, 2 * u * v]; }
export function bourW3(u, v) {
  return cMul(u, v, ...bourW2(u, v));
}
export function bourW4(u, v) { return cMul(...bourW2(u, v), ...bourW2(u, v)); }
export function bourW5(u, v) { return cMul(...bourW3(u, v), ...bourW2(u, v)); }

/** Weierstrass 积分闭式：P = a·(Re(w−w̄⁵/5), −Im(w+w⁵/5), (2/3)Re(w³)) */
export function bourPoint(a, u, v) {
  const w5 = bourW5(u, v);
  const w3 = bourW3(u, v);
  return [a * (u - w5[0] / 5), -a * (v + w5[1] / 5), (2 * a / 3) * w3[0]];
}

/** Φ(w)=a·((1−w⁴)/2, i(1+w⁴)/2, w²)，满足 ΣΦ_j²=0（共形极小） */
export function bourWeierstrass(a, u, v) {
  const w4 = bourW4(u, v);
  const w2 = bourW2(u, v);
  return [
    [a * (1 - w4[0]) / 2, -a * w4[1] / 2],
    [-a * w4[1] / 2, a * (1 + w4[0]) / 2],
    [a * w2[0], a * w2[1]],
  ];
}

/** 解析一阶导 P_u = 2Re Φ, P_v = −2Im Φ */
export function bourPartialU(a, u, v) {
  const w4 = bourW4(u, v);
  const w2 = bourW2(u, v);
  return [a * (1 - w4[0]), -a * w4[1], 2 * a * w2[0]];
}
export function bourPartialV(a, u, v) {
  const w4 = bourW4(u, v);
  const w2 = bourW2(u, v);
  return [a * w4[1], -a * (1 + w4[0]), -2 * a * w2[1]];
}

/** 解析二阶导（满足调和性 P_uu + P_vv ≡ 0 ⇒ H≡0） */
export function bourPartialUU(a, u, v) {
  return [
    a * (-4 * u ** 3 + 12 * u * v * v),
    a * (-12 * u * u * v + 4 * v ** 3),
    4 * a * u,
  ];
}
export function bourPartialUV(a, u, v) {
  return [
    a * (12 * u * u * v - 4 * v ** 3),
    a * (-4 * u ** 3 + 12 * u * v * v),
    -4 * a * v,
  ];
}
export function bourPartialVV(a, u, v) {
  return [
    a * (4 * u ** 3 - 12 * u * v * v),
    a * (12 * u * u * v - 4 * v ** 3),
    -4 * a * u,
  ];
}

/** 中心差分一阶导（独立于解析式的数值核对） */
export function bourPartialUFD(a, u, v, h = BOUR_DIFF_H) {
  return [1, 2, 3].map((k) => (bourPoint(a, u + h, v)[k - 1] - bourPoint(a, u - h, v)[k - 1]) / (2 * h));
}
export function bourPartialVFD(a, u, v, h = BOUR_DIFF_H) {
  return [1, 2, 3].map((k) => (bourPoint(a, u, v + h)[k - 1] - bourPoint(a, u, v - h)[k - 1]) / (2 * h));
}
/** 中心差分二阶导 */
export function bourSecondFD(a, u, v, kind, h = BOUR_DIFF_H) {
  const f = bourPoint;
  const g = (du, dv) => f(a, u + du, v + dv);
  if (kind === 'uu') return [1, 2, 3].map((k) => (g(h, 0)[k - 1] - 2 * g(0, 0)[k - 1] + g(-h, 0)[k - 1]) / (h * h));
  if (kind === 'vv') return [1, 2, 3].map((k) => (g(0, h)[k - 1] - 2 * g(0, 0)[k - 1] + g(0, -h)[k - 1]) / (h * h));
  return [1, 2, 3].map((k) => (g(h, h)[k - 1] - g(h, -h)[k - 1] - g(-h, h)[k - 1] + g(-h, -h)[k - 1]) / (4 * h * h));
}

/** 第一基本形式：E=G=a²(1+ρ⁴)²、F=0 */
export function bourFirstForm(a, u, v) {
  const pu = bourPartialU(a, u, v);
  const pv = bourPartialV(a, u, v);
  return { E: dot3(pu, pu), F: dot3(pu, pv), G: dot3(pv, pv), rho2: u * u + v * v };
}

/** 解析高斯映射 N = (2Re(w²), 2Im(w²), ρ⁴−1)/(1+ρ⁴)，次数 2 */
export function bourNormal(a, u, v) {
  const w2 = bourW2(u, v);
  const r4v = (u * u + v * v) ** 2;
  const inv = 1 / (1 + r4v);
  return [2 * w2[0] * inv, 2 * w2[1] * inv, (r4v - 1) * inv];
}
/** 中心差分法向 N = (P_u×P_v)/|P_u×P_v| */
export function bourNormalFD(a, u, v, h = BOUR_DIFF_H) {
  const cr = cross3(bourPartialUFD(a, u, v, h), bourPartialVFD(a, u, v, h));
  const L = norm3(cr) || 1;
  return cr.map((x) => x / L);
}

/** 第二基本形式 e=N·P_uu, f=N·P_uv, g=N·P_vv */
export function bourSecondForm(a, u, v) {
  const N = bourNormal(a, u, v);
  return {
    e: dot3(N, bourPartialUU(a, u, v)),
    f: dot3(N, bourPartialUV(a, u, v)),
    g: dot3(N, bourPartialVV(a, u, v)),
  };
}

/** 解析平均曲率 H≡0 与高斯曲率 K=−16ρ²/[a²(1+ρ⁴)⁴] */
export function bourCurvature(a, u, v) {
  const r2 = u * u + v * v;
  const q = 1 + r2 * r2;
  return { H: 0, K: (-16 * r2) / (a * a * q ** 4) };
}
/** 由中心差分导数独立计算的 H、K（不复用解析曲率公式） */
export function bourCurvatureFD(a, u, v, h = BOUR_DIFF_H) {
  const pu = bourPartialUFD(a, u, v, h);
  const pv = bourPartialVFD(a, u, v, h);
  const E = dot3(pu, pu), F = dot3(pu, pv), G = dot3(pv, pv);
  const cr = cross3(pu, pv);
  const cr2 = dot3(cr, cr) || 1;
  const N = cr.map((x) => x / Math.sqrt(cr2));
  const e = dot3(N, bourSecondFD(a, u, v, 'uu', h));
  const f = dot3(N, bourSecondFD(a, u, v, 'uv', h));
  const g = dot3(N, bourSecondFD(a, u, v, 'vv', h));
  const den = E * G - F * F;
  return { H: (e * G - 2 * f * F + g * E) / (2 * den), K: (e * g - f * f) / den };
}

/** 参数圆盘 [0,R] 的精确面积 πa²(R² + 2R⁶/3 + R¹⁰/5) */
export function bourAreaDisk(a, R) {
  return Math.PI * a * a * (R * R + (2 * R ** 6) / 3 + R ** 10 / 5);
}
/** 两级中点积分 + Richardson（直接 ρ 变量，面积被积函数是多项式） */
export function bourAreaQuadrature(a, R, steps = BOUR_QUAD_LO) {
  const f = (rho) => 2 * Math.PI * rho * (a * a * (1 + rho ** 4) ** 2);
  const mid = (n) => {
    let s = 0;
    for (let j = 0; j < n; j++) s += f(((j + 0.5) / n) * R) * (R / n);
    return s;
  };
  const lo = mid(steps), hi = mid(steps * 2);
  return { lo, hi, richardson: (4 * hi - lo) / 3, diff: Math.abs(hi - lo) };
}

/** 无量纲 σ=ρ⁴/(1+ρ⁴) 下 K dA ≡ −8π dσ（解析） */
export function bourTotalCurvature(steps = BOUR_QUAD_LO, sigMax = BOUR_QUAD_SIGMA_MAX) {
  const f = (sig) => {
    const rho = (sig / Math.max(1e-300, 1 - sig)) ** 0.25;
    const drhoDsig = rho / (4 * sig * (1 - sig));
    const E = (1 + rho ** 4) ** 2;
    const K = bourCurvature(1, rho, 0).K;
    return 2 * Math.PI * rho * K * Math.sqrt(E * E) * drhoDsig;
  };
  const mid = (n) => {
    let s = 0;
    for (let j = 0; j < n; j++) s += f(((j + 0.5) / n) * sigMax) * (sigMax / n);
    return s;
  };
  const lo = mid(steps), hi = mid(steps * 2);
  return { lo, hi, richardson: (4 * hi - lo) / 3, exact: -8 * Math.PI * sigMax };
}

/** 用中心差分 K 独立积分 ∫∫K dA → −8π */
export function bourTotalCurvatureFD(a, steps = BOUR_QUAD_LO, sigMax = BOUR_FD_SIGMA_MAX) {
  const f = (sig) => {
    const rho = (sig / Math.max(1e-300, 1 - sig)) ** 0.25;
    const drhoDsig = rho / (4 * sig * (1 - sig));
    const E = a * a * (1 + rho ** 4) ** 2;
    const K = bourCurvatureFD(a, rho, 0).K;
    return 2 * Math.PI * rho * K * Math.sqrt(E * E) * drhoDsig;
  };
  const mid = (n) => {
    let s = 0;
    for (let j = 0; j < n; j++) s += f(((j + 0.5) / n) * sigMax) * (sigMax / n);
    return s;
  };
  const lo = mid(steps), hi = mid(steps * 2);
  return { lo, hi, richardson: (4 * hi - lo) / 3, exact: -8 * Math.PI * sigMax };
}

/** 6 条渐近直线射线的参数角 θ_k = π/6 + kπ/3 */
export function bourRayAngle(k) { return Math.PI / 6 + (k * Math.PI) / 3; }
/** 射线方向（ζ=x−iy=e^{iθ}s ⇒ (x,y)=(s cosθ, −s sinθ)） */
export function bourRayDir(k) {
  const th = bourRayAngle(k);
  return [Math.cos(th), -Math.sin(th), 0];
}
/** 沿第 k 条射线、参数半径 ρ 的精确点（s=ρ+ρ⁵/5，z=0） */
export function bourRayPoint(a, k, rho) {
  const s = rho + rho ** 5 / 5;
  const d = bourRayDir(k);
  return [a * s * d[0], a * s * d[1], 0];
}
/** w→ω^turn·w 的参数域旋转（ω=e^{2πi/3}） */
export function bourSymmetryParam(u, v, turn = 1) {
  let ar = 1, ai = 0;
  const wr = Math.cos((2 * Math.PI) / 3), wi = Math.sin((2 * Math.PI) / 3);
  for (let k = 0; k < ((turn % 3) + 3) % 3; k++) [ar, ai] = cMul(ar, ai, wr, wi);
  return cMul(ar, ai, u, v);
}
/** (x,y) 平面绕局部 z 轴旋转 −2π·turn/3 */
export function bourRotateXYZ(p, turn = 1) {
  const ang = (-2 * Math.PI * turn) / 3;
  const c = Math.cos(ang), s = Math.sin(ang);
  return [c * p[0] - s * p[1], s * p[0] + c * p[1], p[2]];
}

/** 纯几何解 + 原子不变量自检；失败整条拒绝、零副作用 */
export function bourGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const a = num(cmd.a === undefined ? BOUR_A_DEFAULT : cmd.a);
  if (a === null || a < BOUR_A_MIN || a > BOUR_A_MAX) return { ok: false, error: `a 需为 ${BOUR_A_MIN}~${BOUR_A_MAX}` };
  const radius = num(cmd.radius === undefined ? BOUR_RADIUS_DEFAULT : cmd.radius);
  if (radius === null || radius < BOUR_RADIUS_MIN || radius > BOUR_RADIUS_MAX) return { ok: false, error: `radius 需为 ${BOUR_RADIUS_MIN}~${BOUR_RADIUS_MAX}` };
  const radialLines = num(cmd.radialLines === undefined ? BOUR_RADIAL_DEFAULT : cmd.radialLines);
  if (radialLines === null || !Number.isInteger(radialLines) || radialLines < BOUR_RADIAL_MIN || radialLines > BOUR_RADIAL_MAX) {
    return { ok: false, error: `radialLines 需为 ${BOUR_RADIAL_MIN}~${BOUR_RADIAL_MAX} 整数` };
  }
  const ringLines = num(cmd.ringLines === undefined ? BOUR_RING_DEFAULT : cmd.ringLines);
  if (ringLines === null || !Number.isInteger(ringLines) || ringLines < BOUR_RING_MIN || ringLines > BOUR_RING_MAX) {
    return { ok: false, error: `ringLines 需为 ${BOUR_RING_MIN}~${BOUR_RING_MAX} 整数` };
  }
  const radialSteps = num(cmd.radialSteps === undefined ? BOUR_RADIAL_STEPS_DEFAULT : cmd.radialSteps);
  if (radialSteps === null || !Number.isInteger(radialSteps) || radialSteps < BOUR_RADIAL_STEPS_MIN || radialSteps > BOUR_RADIAL_STEPS_MAX) {
    return { ok: false, error: `radialSteps 需为 ${BOUR_RADIAL_STEPS_MIN}~${BOUR_RADIAL_STEPS_MAX} 整数` };
  }
  const ringSteps = num(cmd.ringSteps === undefined ? BOUR_RING_STEPS_DEFAULT : cmd.ringSteps);
  if (ringSteps === null || !Number.isInteger(ringSteps) || ringSteps < BOUR_RING_STEPS_MIN || ringSteps > BOUR_RING_STEPS_MAX) {
    return { ok: false, error: `ringSteps 需为 ${BOUR_RING_STEPS_MIN}~${BOUR_RING_STEPS_MAX} 整数` };
  }
  let frameU = num(cmd.frameU === undefined ? BOUR_FRAME_U_DEFAULT : cmd.frameU);
  let frameV = num(cmd.frameV === undefined ? BOUR_FRAME_V_DEFAULT : cmd.frameV);
  if (frameU === null || frameV === null) return { ok: false, error: 'frameU/frameV 必须是数字' };
  const frameR = Math.hypot(frameU, frameV);
  if (frameR > radius) {
    // 默认基点自动收进参数圆盘，保证小半径下仍合法；显式超大基点同样归一到盘内
    frameU *= radius / frameR;
    frameV *= radius / frameR;
  }
  const frameScale = num(cmd.frameScale === undefined ? BOUR_FRAME_SCALE_DEFAULT : cmd.frameScale);
  if (frameScale === null || frameScale < BOUR_FRAME_SCALE_MIN || frameScale > BOUR_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${BOUR_FRAME_SCALE_MIN}~${BOUR_FRAME_SCALE_MAX}` };
  }
  const mode = cmd.mode === undefined ? BOUR_MODE_DEFAULT : cmd.mode;
  if (!BOUR_MODES.includes(mode)) return { ok: false, error: `mode 需为 ${BOUR_MODES.join('/')}` };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!BOUR_AXES.includes(axis)) return { ok: false, error: `axis 需为 ${BOUR_AXES.join('/')}` };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  // 原子不变量抽样校验：解析导数/共形/曲率/法向/调和性/三重对称/渐近射线/总曲率/面积
  let maxH = 0, maxK = 0, maxConformal = 0, maxDerivErr = 0, maxSymmErr = 0, maxRayErr = 0, maxNormalErr = 0;
  const samples = [];
  for (let i = 0; i < 6; i++) {
    const rr = radius * (0.15 + (0.8 * i) / 5);
    for (let j = 0; j < 6; j++) {
      const th = (2 * Math.PI * j) / 6 + 0.11;
      samples.push([rr * Math.cos(th), rr * Math.sin(th)]);
    }
  }
  samples.push([0, 0]);
  for (const [u, v] of samples) {
    const h = BOUR_DIFF_H;
    const f = bourFirstForm(a, u, v);
    const q = 1 + (u * u + v * v) ** 2;
    const E0 = a * a * q * q;
    maxConformal = Math.max(maxConformal, Math.abs(f.E - E0) / E0, Math.abs(f.G - E0) / E0, Math.abs(f.F) / E0);
    const pu = bourPartialU(a, u, v), pv = bourPartialV(a, u, v);
    for (let k = 0; k < 3; k++) {
      maxDerivErr = Math.max(maxDerivErr,
        Math.abs(pu[k] - bourPartialUFD(a, u, v, h)[k]),
        Math.abs(pv[k] - bourPartialVFD(a, u, v, h)[k]));
    }
    const puu = bourPartialUU(a, u, v), pvv = bourPartialVV(a, u, v);
    for (let k = 0; k < 3; k++) maxH = Math.max(maxH, Math.abs(puu[k] + pvv[k]) / Math.max(1, a));
    const ca = bourCurvature(a, u, v), fd = bourCurvatureFD(a, u, v, h);
    maxK = Math.max(maxK, Math.abs(ca.K - fd.K) / Math.max(1e-12, Math.abs(ca.K)));
    const nA = bourNormal(a, u, v), nF = bourNormalFD(a, u, v, h);
    maxNormalErr = Math.max(maxNormalErr, norm3([nA[0] - nF[0], nA[1] - nF[1], nA[2] - nF[2]]));
    const p = bourPoint(a, u, v);
    const [u1, v1] = bourSymmetryParam(u, v, 1);
    const pRot = bourRotateXYZ(p, 1);
    const qRot = bourPoint(a, u1, v1);
    maxSymmErr = Math.max(maxSymmErr, norm3([pRot[0] - qRot[0], pRot[1] - qRot[1], pRot[2] - qRot[2]]) / Math.max(1, a));
    const pInv = bourPoint(a, -u, -v), pMir = bourPoint(a, u, -v);
    maxSymmErr = Math.max(maxSymmErr, norm3([p[0] + pInv[0], p[1] + pInv[1], p[2] + pInv[2]]) / Math.max(1, a));
    maxSymmErr = Math.max(maxSymmErr, Math.abs(pMir[0] - p[0]) + Math.abs(pMir[1] + p[1]) + Math.abs(pMir[2] - p[2]));
  }
  for (let k = 0; k < 6; k++) {
    for (const rho of [0.1 * radius, 0.55 * radius, radius]) {
      const [u, v] = [rho * Math.cos(bourRayAngle(k)), rho * Math.sin(bourRayAngle(k))];
      const p = bourPoint(a, u, v), q = bourRayPoint(a, k, rho);
      maxRayErr = Math.max(maxRayErr, norm3([p[0] - q[0], p[1] - q[1], p[2] - q[2]]) / Math.max(1, a));
    }
  }
  const area = bourAreaDisk(a, radius);
  const quad = bourAreaQuadrature(a, radius, BOUR_QUAD_LO);
  const totalK = bourTotalCurvature(BOUR_QUAD_LO);
  const totalKFD = bourTotalCurvatureFD(a, BOUR_QUAD_LO);

  if (!(maxH < BOUR_H_TOL && maxConformal < BOUR_CONFORMAL_TOL && maxDerivErr < BOUR_DERIV_TOL
    && maxNormalErr < BOUR_CONFORMAL_TOL && maxK < BOUR_CURV_TOL && maxSymmErr < BOUR_SYMM_TOL
    && maxRayErr < BOUR_SYMM_TOL)) return { ok: false, error: 'Bour 曲面不变量自检失败' };
  if (!(quad.diff / Math.max(1e-12, area) < 5e-4 && Math.abs(quad.richardson - area) / area < 1e-5)) {
    return { ok: false, error: '面积两级积分收敛校验失败' };
  }
  if (!(Math.abs(totalK.richardson - totalK.exact) / Math.abs(totalK.exact) < BOUR_TOTAL_K_TOL
    && Math.abs(totalKFD.richardson - totalKFD.exact) / Math.abs(totalKFD.exact) < 2e-3)) {
    return { ok: false, error: '总曲率 ∫∫K dA=−8π 校验失败' };
  }

  return {
    ok: true, a, radius, radialLines, ringLines, radialSteps, ringSteps,
    frameU, frameV, frameScale, mode, axis, center,
    area, areaDiff: quad.diff, totalCurvature: totalKFD.richardson / BOUR_FD_SIGMA_MAX,
    totalKExact: -8 * Math.PI,
    maxH, maxK, maxConformal, maxDerivErr, maxNormalErr, maxSymmErr, maxRayErr,
    reach: a * (radius + radius ** 5 / 5),
  };
}

/** 命令执行器入口：纯几何解 + 图元产出；失败整条原子拒绝、零副作用 */
export function resolveBour3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'lineColor', 'axisColor', 'frameColor', 'normalColor',
    'pointColor', 'labelColor', 'symmetryColor', 'accentColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = bourGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? BOUR_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < BOUR_VERTEX_SIZE_MIN || vertexSize > BOUR_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${BOUR_VERTEX_SIZE_MIN}~${BOUR_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? BOUR_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };

  const modeDefaults = {
    asSurface: geo.mode === 'both' || geo.mode === 'surface',
    asLines: geo.mode !== 'surface',
    asAxis: geo.mode === 'both' || geo.mode === 'lines',
    asFrame: geo.mode === 'both' || geo.mode === 'features',
    asNormals: geo.mode === 'features',
    asPoints: geo.mode === 'both' || geo.mode === 'features' || geo.mode === 'lines',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'bour3d' : cmd0.id;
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

  const pal = BOUR_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const lineColor = color(cmd0.lineColor !== undefined ? cmd0.lineColor : colors[1], pal[1]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[2], pal[2]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[3], pal[3]);
  const normalColor = color(cmd0.normalColor !== undefined ? cmd0.normalColor : colors[4], pal[4]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[5], DEFAULT_LABEL_COLOR);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[6], pal[6]);
  const symmetryColor = color(cmd0.symmetryColor !== undefined ? cmd0.symmetryColor : colors[7], pal[7]);
  const accentColor = color(cmd0.accentColor !== undefined ? cmd0.accentColor : colors[8], pal[8]);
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
  const { a, radius, radialLines, ringLines, radialSteps, ringSteps, frameU, frameV, frameScale, reach } = geo;
  const T = 2 * Math.PI;
  const W = (p) => r4Vec(localToWorld(geo.axis, geo.center, p[0], p[1], p[2]));
  const surf = (rho, theta) => W(bourPoint(a, rho * Math.cos(theta), rho * Math.sin(theta)));
  const addCurve = (idPrefix, fn, steps, col) => {
    let prev = fn(0);
    for (let j = 1; j <= steps; j++) {
      const cur = fn(j / steps);
      items.push(mkLine(nextId(`${idPrefix}_${j}`), prev, cur, col));
      prev = cur;
    }
  };

  // 等温参数网：径向线 θ=常数 与同心圆 ρ=常数
  if (flags.asSurface) {
    for (let j = 0; j < radialLines; j++) {
      const theta = (T * j) / radialLines;
      addCurve(`${stem}_u${j}`, (t) => surf(radius * t, theta), radialSteps, surfaceColor);
    }
    for (let k = 1; k <= ringLines; k++) {
      const rho = (radius * k) / ringLines;
      addCurve(`${stem}_v${k}`, (t) => surf(rho, T * t), ringSteps, surfaceColor);
    }
  }

  // 6 条渐近直线射线（z=0 平面内三条过原点直线）
  if (flags.asLines) {
    for (let k = 0; k < 6; k++) {
      addCurve(`${stem}_l${k}`, (t) => W(bourRayPoint(a, k, radius * t)), ringSteps, lineColor);
    }
  }

  // 局部坐标轴 x/y/z
  if (flags.asAxis) {
    const L = Math.max(reach, 0.5 * a);
    items.push(mkLine(nextId(`${stem}_ax`), W([-L, 0, 0]), W([L, 0, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, -L, 0]), W([0, L, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, -L]), W([0, 0, L]), axisColor));
  }

  // 正交活动标架 T_u, T_v, N（在参数基点 (frameU, frameV)）
  if (flags.asFrame) {
    const pu = bourPartialU(a, frameU, frameV);
    const pv = bourPartialV(a, frameU, frameV);
    const lu = norm3(pu) || 1, lv = norm3(pv) || 1;
    const tu = pu.map((x) => x / lu), tv = pv.map((x) => x / lv);
    const nrm = bourNormal(a, frameU, frameV);
    const base = bourPoint(a, frameU, frameV);
    const L = a * frameScale;
    for (const [suffix, dir] of [['tu', tu], ['tv', tv], ['n', nrm]]) {
      items.push(mkLine(nextId(`${stem}_f${suffix}`), W(base), W([
        base[0] + L * dir[0], base[1] + L * dir[1], base[2] + L * dir[2],
      ]), frameColor));
    }
  }

  // 高斯映射法向短针（三重对称轨道 3 点）
  if (flags.asNormals) {
    for (let k = 0; k < 3; k++) {
      const [u, v] = bourSymmetryParam(radius * 0.7, 0, k);
      const p = bourPoint(a, u, v);
      const nrm = bourNormal(a, u, v);
      const L = a * frameScale;
      items.push(mkLine(nextId(`${stem}_n${k}`), W(p), W([
        p[0] + L * nrm[0], p[1] + L * nrm[1], p[2] + L * nrm[2],
      ]), normalColor));
    }
  }

  // 特征点：平点 O 与三重旋转轨道 P0/P1/P2
  const pO = W([0, 0, 0]);
  const orbit = [0, 1, 2].map((k) => {
    const [u, v] = bourSymmetryParam(radius, 0, k);
    return W(bourPoint(a, u, v));
  });
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_O`), pO, accentColor, vertexSize * 1.3));
    for (let k = 0; k < 3; k++) items.push(mkPoint(nextId(`${stem}_P${k}`), orbit[k], symmetryColor, vertexSize));
  }

  // 标注与读数
  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`), '平点 O(K=0, H=0)', [pO[0] + lift, pO[1] + lift, pO[2] + lift]));
    items.push(mkLabel(nextId(`${stem}_lP0`), '三重对称轨道 P₀', [orbit[0][0] + lift, orbit[0][1] + lift, orbit[0][2] + lift]));
    items.push(mkLabel(nextId(`${stem}_lAx`), '三重旋转轴 z', W([0, 0, Math.max(reach, 0.5 * a) + lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `Bour 极小曲面 k=2 (f=1, g=w²) a=${r4(a)} R=${r4(radius)}`,
      'Weierstrass: x=a·Re(w−w̄⁵/5), y=−a·Im(w+w⁵/5), z=(2a/3)Re(w³)',
      'H≡0  ΔP=P_uu+P_vv≡0  (调和极小曲面)',
      `E=G=a²(1+|w|⁴)²  F=0  共形参数网`,
      'K=−16|w|²/[a²(1+|w|⁴)⁴]≤0  唯一平点 w=0',
      '高斯映射 g=w² 次数 2 ⇒ ∫∫K dA=−8π',
      '三重旋转对称 + 中心反演 + 镜像 y→−y',
      'z=0 含 3 条过原点直线（6 条渐近射线 θ=π/6+kπ/3）',
      `圆盘面积≈${r4(geo.area)}  曲面伸展≈${r4(reach)}`,
      `H 残差 ${geo.maxH.toExponential(2)}  总曲率≈${r4(geo.totalCurvature)}`,
    ];
    for (let k = 0; k < lines.length; k++) {
      items.push(mkLabel(nextId(`${stem}_r${k}`), lines[k], W([0, -0.12 * a, (k + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      a, radius, radialLines, ringLines, radialSteps, ringSteps,
      frameU: geo.frameU, frameV: geo.frameV,
      axis: geo.axis, mode: geo.mode, itemCount: items.length,
      area: geo.area, areaDiff: geo.areaDiff,
      totalCurvature: geo.totalCurvature, totalKExact: geo.totalKExact,
      maxH: geo.maxH, maxK: geo.maxK, maxConformal: geo.maxConformal,
      maxDerivErr: geo.maxDerivErr, maxNormalErr: geo.maxNormalErr,
      maxSymmErr: geo.maxSymmErr, maxRayErr: geo.maxRayErr,
      reach: geo.reach,
      gaussDegree: 2, totalCurvatureExact: -8 * Math.PI,
    },
  };
}
