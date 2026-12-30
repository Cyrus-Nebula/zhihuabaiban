/**
 * 立体画板「猴鞍面 / Monkey saddle」（monkeysaddle3d · D134 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（三次 Monge 图，原点为指数 −2 的退化鞍点）：
 *   z = f(x,y) = a·(x³ − 3xy²) = a·Re((x+iy)³)，
 *   极坐标 P(r,θ) = (r·cos θ, r·sin θ, a·r³·cos 3θ)，r∈[0,R]、θ∈[0,2π)。
 *   三条过原点直母线（同时是渐近线与 H=0 曲线）：x(x²−3y²)=0，
 *   即 θ = π/6 + kπ/3（k=0..5 六条射线），其上 z≡0、P_rr≡0、H≡0 而 K<0（r>0）。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. 隐式 F(x,y,z) = z − a(x³−3xy²) = 0，梯度 ∇F=(−3a(x²−y²), 6axy, 1)
 *      与参数法向 N₀=P_r×P_θ 逐点满足 ∇F = N₀ / r（r>0）；
 *   2. 第一基本形式 E=1+9a²r⁴cos²3θ、F=−(9/2)a²r⁵sin6θ、G=r²+9a²r⁶sin²3θ，
 *      W²=1+9a²r⁴=1+f_x²+f_y²，EG−F²=r²W² 与 θ 无关；
 *   3. 第二基本形式（法向 n=N₀/(rW)）：e=6ar·cos3θ/W、f=−6ar²·sin3θ/W、g=−6ar³·cos3θ/W；
 *   4. H = −27a³r⁵cos3θ/W³（与 Monge 公式独立交叉核对）、K = −36a²r²/W⁴ ≤ 0，
 *      仅原点 r=0 为平点 K=0，解析 H/K 与中心差分曲率一致；
 *   5. 三重旋转 P(r,θ+2π/3)=Rot_{2π/3}P、镜像 P(r,−θ)=(x,−y,z)、
 *      中心反演 P(r,θ+π)=−P(r,θ)；峰谷 z=±aR³ 各 3 个，交错于 θ=kπ/3；
 *   6. 面积元 r·W 有闭式 A(R)=2π[(R²/4)√(1+9a²R⁴)+asinh(3aR²)/(12a)]，
 *      128²/256² 两级中点积分 + Richardson 与解析闭式交叉核对；
 *   7. 水平截线 z=level·aR³（0<|level|<1）三瓣，端点恰落边界圆 r=R。
 *   与双曲抛物面 hyperbolicparaboloid3d（二次 z=xy，普通鞍点指数 −1）、
 *   Enneper 极小曲面 enneper3d（H≡0 但 K<0）、Whitney 伞 whitneyumbrella3d
 *   （参数奇线与自交半直线）及 2D 三次函数严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

export const MONKEY_A_DEFAULT = 0.35;
export const MONKEY_A_MIN = 0.05;
export const MONKEY_A_MAX = 1.5;
export const MONKEY_R_DEFAULT = 2;
export const MONKEY_R_MIN = 0.5;
export const MONKEY_R_MAX = 4;
export const MONKEY_RADIAL_LINES_DEFAULT = 12;
export const MONKEY_RADIAL_LINES_MIN = 3;
export const MONKEY_RADIAL_LINES_MAX = 36;
export const MONKEY_RING_LINES_DEFAULT = 8;
export const MONKEY_RING_LINES_MIN = 3;
export const MONKEY_RING_LINES_MAX = 24;
export const MONKEY_RADIAL_STEPS_DEFAULT = 24;
export const MONKEY_RADIAL_STEPS_MIN = 8;
export const MONKEY_RADIAL_STEPS_MAX = 96;
export const MONKEY_RING_STEPS_DEFAULT = 48;
export const MONKEY_RING_STEPS_MIN = 8;
export const MONKEY_RING_STEPS_MAX = 128;
export const MONKEY_SECTION_STEPS_DEFAULT = 16;
export const MONKEY_SECTION_STEPS_MIN = 4;
export const MONKEY_SECTION_STEPS_MAX = 64;
export const MONKEY_FRAME_R_DEFAULT = 1.2;
export const MONKEY_FRAME_THETA_DEFAULT = 0.7;
export const MONKEY_FRAME_SCALE_DEFAULT = 0.35;
export const MONKEY_FRAME_SCALE_MIN = 0.1;
export const MONKEY_FRAME_SCALE_MAX = 2;
export const MONKEY_QUAD_LO = 128;
export const MONKEY_QUAD_HI = 256;
export const MONKEY_DIFF_H = 1e-4;
export const MONKEY_DERIV_TOL = 3e-4;
export const MONKEY_CURV_TOL = 2e-2;
export const MONKEY_IMPLICIT_TOL = 1e-8;
export const MONKEY_GRAD_TOL = 1e-8;
export const MONKEY_AREA_TOL = 1e-4;
export const MONKEY_MODE_DEFAULT = 'both';
export const MONKEY_MODES = Object.freeze(['both', 'surface', 'features', 'analysis']);
export const MONKEY_AXES = Object.freeze(['x', 'y', 'z']);
export const MONKEY_VERTEX_SIZE_DEFAULT = 0.09;
export const MONKEY_VERTEX_SIZE_MIN = 0.01;
export const MONKEY_VERTEX_SIZE_MAX = 1;
export const MONKEY_LABEL_LIFT_DEFAULT = 0.15;
export const MONKEY_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#22c55e', '#f59e0b', '#7c3aed', '#64748b', '#222222', '#0ea5e9', '#d97706',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/* ---------- 参数点、Monge 高度与解析 / 差分偏导 ---------- */

export function monkeyHeight(a, x, y) {
  return a * (x * x * x - 3 * x * y * y);
}
export function monkeyPoint(a, r, t) {
  return [r * Math.cos(t), r * Math.sin(t), a * r * r * r * Math.cos(3 * t)];
}
export function monkeyPartialR(a, r, t) {
  return [Math.cos(t), Math.sin(t), 3 * a * r * r * Math.cos(3 * t)];
}
export function monkeyPartialTheta(a, r, t) {
  return [-r * Math.sin(t), r * Math.cos(t), -3 * a * r * r * r * Math.sin(3 * t)];
}
export function monkeyPartialRR(a, r, t) {
  return [0, 0, 6 * a * r * Math.cos(3 * t)];
}
export function monkeyPartialRTheta(a, r, t) {
  return [-Math.sin(t), Math.cos(t), -9 * a * r * r * Math.sin(3 * t)];
}
export function monkeyPartialThetaTheta(a, r, t) {
  return [-r * Math.cos(t), -r * Math.sin(t), -9 * a * r * r * r * Math.cos(3 * t)];
}
export function monkeyPartialRFD(a, r, t, h = MONKEY_DIFF_H) {
  return mul3(sub3(monkeyPoint(a, r + h, t), monkeyPoint(a, r - h, t)), 1 / (2 * h));
}
export function monkeyPartialThetaFD(a, r, t, h = MONKEY_DIFF_H) {
  return mul3(sub3(monkeyPoint(a, r, t + h), monkeyPoint(a, r, t - h)), 1 / (2 * h));
}
export function monkeySecondFD(a, r, t, h = MONKEY_DIFF_H) {
  const p = monkeyPoint(a, r, t);
  const prr = mul3(sub3(add3(monkeyPoint(a, r + h, t), monkeyPoint(a, r - h, t)), mul3(p, 2)), 1 / (h * h));
  const ptt = mul3(sub3(add3(monkeyPoint(a, r, t + h), monkeyPoint(a, r, t - h)), mul3(p, 2)), 1 / (h * h));
  const prt = mul3(
    sub3(
      add3(monkeyPoint(a, r + h, t + h), monkeyPoint(a, r - h, t - h)),
      add3(monkeyPoint(a, r + h, t - h), monkeyPoint(a, r - h, t + h)),
    ),
    1 / (4 * h * h),
  );
  return { prr, prt, ptt };
}

/* ---------- 隐式、法向、第一/第二基本形式与解析曲率 ---------- */

/** W² = 1 + 9a²r⁴ = 1 + f_x² + f_y² */
export function monkeyW2(a, r) {
  return 1 + 9 * a * a * r ** 4;
}
export function monkeyW(a, r) {
  return Math.sqrt(monkeyW2(a, r));
}
export function monkeyFirstForm(a, r, t) {
  const c = Math.cos(3 * t), s = Math.sin(3 * t);
  const a2r4 = 9 * a * a * r ** 4;
  const E = 1 + a2r4 * c * c;
  const F = -(9 / 2) * a * a * r ** 5 * Math.sin(6 * t);
  const G = r * r + 9 * a * a * r ** 6 * s * s;
  const W2 = monkeyW2(a, r);
  return { E, F, G, EG_F2: r * r * W2, W2, W: Math.sqrt(W2) };
}
export function monkeyNormalRaw(a, r, t) {
  return cross3(monkeyPartialR(a, r, t), monkeyPartialTheta(a, r, t));
}
export function monkeyImplicitResidual(a, p) {
  const [x, y, z] = p;
  const f = z - a * (x * x * x - 3 * x * y * y);
  const scale = Math.max(1, Math.abs(z), Math.abs(a) * Math.hypot(x, y) ** 3);
  return Math.abs(f) / scale;
}
export function monkeyImplicitGradient(a, p) {
  const [x, y] = p;
  return [-3 * a * (x * x - y * y), 6 * a * x * y, 1];
}
/** 隐式梯度 = N₀ / r（r>0） */
export function monkeyGradNormalResidual(a, r, t) {
  if (r < 1e-9) return norm3(monkeyImplicitGradient(a, monkeyPoint(a, r, t)));
  const p = monkeyPoint(a, r, t);
  const g = monkeyImplicitGradient(a, p);
  const nDiv = mul3(monkeyNormalRaw(a, r, t), 1 / r);
  return norm3(sub3(g, nDiv)) / Math.max(1, norm3(g), norm3(nDiv));
}
export function monkeySecondForm(a, r, t) {
  if (r < 1e-9) return { e: 0, f: 0, g: 0, singular: true };
  const W = monkeyW(a, r);
  const c = Math.cos(3 * t), s = Math.sin(3 * t);
  return { e: (6 * a * r * c) / W, f: (-6 * a * r * r * s) / W, g: (-6 * a * r * r * r * c) / W, singular: false };
}
/** 极坐标闭式：H=−27a³r⁵cos3θ/W³，K=−36a²r²/W⁴≤0 */
export function monkeyCurvature(a, r, t) {
  if (r < 1e-9) return { H: 0, K: 0, singular: true };
  const W = monkeyW(a, r);
  return { H: (-27 * a ** 3 * r ** 5 * Math.cos(3 * t)) / W ** 3, K: (-36 * a * a * r * r) / W ** 4, singular: false };
}
/** Monge 图独立公式交叉核对：H=[(1+f_y²)f_xx−2f_xf_yf_xy+(1+f_x²)f_yy]/(2W³) */
export function monkeyCurvatureMonge(a, x, y) {
  const fx = 3 * a * (x * x - y * y), fy = -6 * a * x * y;
  const fxx = 6 * a * x, fxy = -6 * a * y, fyy = -6 * a * x;
  const W = Math.sqrt(1 + fx * fx + fy * fy);
  const H = ((1 + fy * fy) * fxx - 2 * fx * fy * fxy + (1 + fx * fx) * fyy) / (2 * W ** 3);
  const K = (fxx * fyy - fxy * fxy) / W ** 4;
  return { H, K, W };
}
/** 中心差分独立重建第一/第二基本形式与 H/K */
export function monkeyCurvatureFD(a, r, t, h = MONKEY_DIFF_H) {
  if (r < 2 * h) return { H: 0, K: 0, singular: true };
  const pr = monkeyPartialRFD(a, r, t, h);
  const pt = monkeyPartialThetaFD(a, r, t, h);
  const { prr, prt, ptt } = monkeySecondFD(a, r, t, h);
  const n0 = cross3(pr, pt);
  const len = norm3(n0);
  if (len < 1e-9) return { H: 0, K: 0, singular: true };
  const n = mul3(n0, 1 / len);
  const E = dot3(pr, pr), F = dot3(pr, pt), G = dot3(pt, pt);
  const e = dot3(prr, n), f = dot3(prt, n), g = dot3(ptt, n);
  return { H: (E * g - 2 * F * f + G * e) / (2 * (E * G - F * F)), K: (e * g - f * f) / (E * G - F * F), singular: false };
}

/* ---------- 三条直母线、对称性、峰谷与水平截线 ---------- */

/** θ = π/6 + kπ/3（k=0..5）六条射线 = 三条过原点直线，cos3θ=0 */
export function monkeyRidgeParams() {
  return Object.freeze(Array.from({ length: 6 }, (_, k) => Math.PI / 6 + (Math.PI * k) / 3));
}
export function monkeyRidgeLines() {
  return Object.freeze([Math.PI / 6, Math.PI / 2, (5 * Math.PI) / 6]);
}
/** 直母线上 z≡0、P_rr≡0、H≡0 */
export function monkeyRidgeResidual(a, r, t) {
  const p = monkeyPoint(a, r, t);
  const prr = monkeyPartialRR(a, r, t);
  const H = monkeyCurvature(a, r, t).H;
  return Math.max(Math.abs(p[2]), norm3(prr) / Math.max(1, 6 * a * r), Math.abs(H));
}
export function monkeyStraightLineResidual(a, r, t, h = MONKEY_DIFF_H) {
  const p = monkeyPoint(a, r, t);
  const dir = monkeyPartialR(a, 1, t);
  const linearErr = norm3(sub3(p, mul3(dir, r))) / Math.max(1, r);
  const { prr } = monkeySecondFD(a, r, t, h);
  return Math.max(linearErr, norm3(prr));
}
/** 三重旋转 + y 镜像 + 中心反演 */
export function monkeySymmetryResidual(a, r, t) {
  const p = monkeyPoint(a, r, t);
  const rot = monkeyPoint(a, r, t + (2 * Math.PI) / 3);
  const c = Math.cos((2 * Math.PI) / 3), s = Math.sin((2 * Math.PI) / 3);
  const rotExpect = [c * p[0] - s * p[1], s * p[0] + c * p[1], p[2]];
  const mir = monkeyPoint(a, r, -t);
  const inv = monkeyPoint(a, r, t + Math.PI);
  return Math.max(
    norm3(sub3(rot, rotExpect)),
    norm3(sub3(mir, [p[0], -p[1], p[2]])),
    norm3(sub3(inv, mul3(p, -1))),
  );
}
/** 边界圆 r=R 上的 3 峰（+aR³）与 3 谷（−aR³） */
export function monkeyPeakValley(a, R) {
  const z = a * R ** 3;
  return {
    peaks: [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((t) => monkeyPoint(a, R, t)),
    valleys: [Math.PI / 3, Math.PI, (5 * Math.PI) / 3].map((t) => monkeyPoint(a, R, t)),
    amplitude: z,
  };
}
/** 水平截线 z=level·aR³ 的三瓣极坐标曲线（0<|level|<1），端点落在 r=R */
export function monkeyHorizontalSection(a, R, level, steps = MONKEY_SECTION_STEPS_DEFAULT) {
  if (!(level > 0 && level < 1) && !(level < 0 && level > -1)) return [];
  const n = Math.max(4, Math.floor(steps));
  const sign = level > 0 ? 1 : -1;
  const q = Math.abs(level);
  const delta = Math.acos(q) / 3;
  const centers = sign > 0
    ? [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]
    : [Math.PI / 3, Math.PI, (5 * Math.PI) / 3];
  return centers.map((tc) => {
    const out = [];
    for (let j = 0; j <= n; j++) {
      const th = tc - delta + (2 * delta * j) / n;
      const c3 = sign * Math.cos(3 * th);
      const r = R * Math.cbrt(q / Math.max(1e-12, c3));
      out.push([r * Math.cos(th), r * Math.sin(th), sign * q * a * R ** 3]);
    }
    return out;
  });
}

/* ---------- 面积：两级中点 + Richardson 与解析闭式 ---------- */

export function monkeyAreaElement(a, r, t) {
  return r * monkeyW(a, r);
}
/** 内层解析原函数 ∫₀^R r√(1+9a²r⁴)dr = (R²/4)√(1+9a²R⁴)+asinh(3aR²)/(12a) */
export function monkeyAreaInnerClosed(a, R) {
  const w = Math.sqrt(1 + 9 * a * a * R ** 4);
  return (R * R / 4) * w + Math.asinh(3 * a * R * R) / (12 * a);
}
export function monkeyAreaClosed(a, R) {
  return 2 * Math.PI * monkeyAreaInnerClosed(a, R);
}
export function monkeyAreaQuadrature(a, R, nr = MONKEY_QUAD_LO, nt = MONKEY_QUAD_LO) {
  const raw = (n) => {
    let sum = 0;
    const dr = R / n, dt = TAU / n;
    for (let i = 0; i < n; i++) {
      const r = (i + 0.5) * dr;
      for (let j = 0; j < n; j++) {
        sum += monkeyAreaElement(a, r, (j + 0.5) * dt);
      }
    }
    return sum * dr * dt;
  };
  return { lo: raw(nr), hi: raw(nt) };
}
export function monkeyAreaRichardson(a, R, lo = MONKEY_QUAD_LO, hi = MONKEY_QUAD_HI) {
  const q = monkeyAreaQuadrature(a, R, lo, hi);
  return { ...q, richardson: (4 * q.hi - q.lo) / 3 };
}

/* ---------- 纯几何解 + 原子不变量自检 ---------- */

export function monkeyGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const a = num(cmd.a === undefined ? MONKEY_A_DEFAULT : cmd.a);
  if (a === null || a < MONKEY_A_MIN || a > MONKEY_A_MAX) return { ok: false, error: `a 需为 ${MONKEY_A_MIN}~${MONKEY_A_MAX}` };
  const R = num(cmd.R === undefined ? MONKEY_R_DEFAULT : cmd.R);
  if (R === null || R < MONKEY_R_MIN || R > MONKEY_R_MAX) return { ok: false, error: `R 需为 ${MONKEY_R_MIN}~${MONKEY_R_MAX}` };
  const radialLines = num(cmd.radialLines === undefined ? MONKEY_RADIAL_LINES_DEFAULT : cmd.radialLines);
  if (radialLines === null || !Number.isInteger(radialLines) || radialLines < MONKEY_RADIAL_LINES_MIN || radialLines > MONKEY_RADIAL_LINES_MAX) {
    return { ok: false, error: `radialLines 需为 ${MONKEY_RADIAL_LINES_MIN}~${MONKEY_RADIAL_LINES_MAX} 整数` };
  }
  const ringLines = num(cmd.ringLines === undefined ? MONKEY_RING_LINES_DEFAULT : cmd.ringLines);
  if (ringLines === null || !Number.isInteger(ringLines) || ringLines < MONKEY_RING_LINES_MIN || ringLines > MONKEY_RING_LINES_MAX) {
    return { ok: false, error: `ringLines 需为 ${MONKEY_RING_LINES_MIN}~${MONKEY_RING_LINES_MAX} 整数` };
  }
  const radialSteps = num(cmd.radialSteps === undefined ? MONKEY_RADIAL_STEPS_DEFAULT : cmd.radialSteps);
  if (radialSteps === null || !Number.isInteger(radialSteps) || radialSteps < MONKEY_RADIAL_STEPS_MIN || radialSteps > MONKEY_RADIAL_STEPS_MAX) {
    return { ok: false, error: `radialSteps 需为 ${MONKEY_RADIAL_STEPS_MIN}~${MONKEY_RADIAL_STEPS_MAX} 整数` };
  }
  const ringSteps = num(cmd.ringSteps === undefined ? MONKEY_RING_STEPS_DEFAULT : cmd.ringSteps);
  if (ringSteps === null || !Number.isInteger(ringSteps) || ringSteps < MONKEY_RING_STEPS_MIN || ringSteps > MONKEY_RING_STEPS_MAX) {
    return { ok: false, error: `ringSteps 需为 ${MONKEY_RING_STEPS_MIN}~${MONKEY_RING_STEPS_MAX} 整数` };
  }
  const sectionSteps = num(cmd.sectionSteps === undefined ? MONKEY_SECTION_STEPS_DEFAULT : cmd.sectionSteps);
  if (sectionSteps === null || !Number.isInteger(sectionSteps) || sectionSteps < MONKEY_SECTION_STEPS_MIN || sectionSteps > MONKEY_SECTION_STEPS_MAX) {
    return { ok: false, error: `sectionSteps 需为 ${MONKEY_SECTION_STEPS_MIN}~${MONKEY_SECTION_STEPS_MAX} 整数` };
  }
  const frameR = num(cmd.frameR === undefined ? MONKEY_FRAME_R_DEFAULT : cmd.frameR);
  const frameTheta = num(cmd.frameTheta === undefined ? MONKEY_FRAME_THETA_DEFAULT : cmd.frameTheta);
  if (frameR === null || frameR < 0 || frameR > R) return { ok: false, error: `frameR 需为 0~${R}` };
  if (frameTheta === null) return { ok: false, error: 'frameTheta 必须是数字' };
  const frameScale = num(cmd.frameScale === undefined ? MONKEY_FRAME_SCALE_DEFAULT : cmd.frameScale);
  if (frameScale === null || frameScale < MONKEY_FRAME_SCALE_MIN || frameScale > MONKEY_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${MONKEY_FRAME_SCALE_MIN}~${MONKEY_FRAME_SCALE_MAX}` };
  }
  const mode = cmd.mode === undefined ? MONKEY_MODE_DEFAULT : cmd.mode;
  if (!MONKEY_MODES.includes(mode)) return { ok: false, error: `mode 需为 ${MONKEY_MODES.join('/')}` };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!MONKEY_AXES.includes(axis)) return { ok: false, error: `axis 需为 ${MONKEY_AXES.join('/')}` };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  // 7×7 原子不变量抽样（r 避开原点与 FD 步长带）
  let maxDerivErr = 0, maxCurvErr = 0, maxMongeErr = 0, maxImplicit = 0, maxGrad = 0, maxSym = 0, maxRidge = 0, maxKPos = 0;
  const h = MONKEY_DIFF_H;
  for (let i = 0; i < 7; i++) {
    const r = R * (0.15 + (0.8 * i) / 6);
    for (let j = 0; j < 7; j++) {
      const t = (TAU * (j + 0.17)) / 7;
      const pr = monkeyPartialR(a, r, t), pt = monkeyPartialTheta(a, r, t);
      const prFD = monkeyPartialRFD(a, r, t, h), ptFD = monkeyPartialThetaFD(a, r, t, h);
      for (let d = 0; d < 3; d++) {
        maxDerivErr = Math.max(maxDerivErr, Math.abs(pr[d] - prFD[d]), Math.abs(pt[d] - ptFD[d]));
      }
      const ca = monkeyCurvature(a, r, t);
      const fd = monkeyCurvatureFD(a, r, t, h);
      const mg = monkeyCurvatureMonge(a, r * Math.cos(t), r * Math.sin(t));
      maxCurvErr = Math.max(maxCurvErr,
        Math.abs(ca.H - fd.H) / Math.max(1e-6, Math.abs(ca.H)),
        Math.abs(ca.K - fd.K) / Math.max(1e-6, Math.abs(ca.K)));
      maxMongeErr = Math.max(maxMongeErr,
        Math.abs(ca.H - mg.H) / Math.max(1e-6, Math.abs(ca.H)),
        Math.abs(ca.K - mg.K) / Math.max(1e-6, Math.abs(ca.K)));
      maxImplicit = Math.max(maxImplicit, monkeyImplicitResidual(a, monkeyPoint(a, r, t)));
      maxGrad = Math.max(maxGrad, monkeyGradNormalResidual(a, r, t));
      maxSym = Math.max(maxSym, monkeySymmetryResidual(a, r, t));
      maxKPos = Math.max(maxKPos, ca.K);
    }
  }
  for (const t of monkeyRidgeParams()) {
    for (const r of [0.25 * R, 0.5 * R, R]) {
      maxRidge = Math.max(maxRidge, monkeyRidgeResidual(a, r, t), monkeyStraightLineResidual(a, r, t));
      maxImplicit = Math.max(maxImplicit, monkeyImplicitResidual(a, monkeyPoint(a, r, t)));
    }
  }
  const areaQuad = monkeyAreaRichardson(a, R, MONKEY_QUAD_LO, MONKEY_QUAD_HI);
  const areaExact = monkeyAreaClosed(a, R);
  const areaDiff = Math.abs(areaQuad.richardson - areaExact) / Math.max(1e-9, areaExact);
  if (!(maxDerivErr < MONKEY_DERIV_TOL && maxCurvErr < MONKEY_CURV_TOL && maxMongeErr < MONKEY_IMPLICIT_TOL
    && maxImplicit < MONKEY_IMPLICIT_TOL && maxGrad < MONKEY_GRAD_TOL && maxSym < MONKEY_IMPLICIT_TOL
    && maxRidge < MONKEY_DERIV_TOL && maxKPos <= 1e-12 && areaDiff < MONKEY_AREA_TOL)) {
    return { ok: false, error: '猴鞍面不变量自检失败' };
  }

  return {
    ok: true, a, R, radialLines, ringLines, radialSteps, ringSteps, sectionSteps,
    frameR, frameTheta: ((frameTheta % TAU) + TAU) % TAU, frameScale,
    mode, axis, center,
    area: areaQuad.richardson, areaExact, areaDiff,
    maxDerivErr, maxCurvErr, maxMongeErr, maxImplicit, maxGrad, maxSym, maxRidge, maxKPos,
    amplitude: a * R ** 3,
    extent: Math.max(R, a * R ** 3, 0.5),
  };
}

/** 命令执行器入口：纯几何解 + 图元产出；失败整条原子拒绝、零副作用 */
export function resolveMonkeySaddle3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'radialColor', 'ridgeColor', 'sectionColor', 'axisColor',
    'frameColor', 'pointColor', 'labelColor', 'accentColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = monkeyGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? MONKEY_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < MONKEY_VERTEX_SIZE_MIN || vertexSize > MONKEY_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${MONKEY_VERTEX_SIZE_MIN}~${MONKEY_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? MONKEY_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };

  const modeDefaults = {
    asSurface: geo.mode === 'both' || geo.mode === 'surface',
    asRidges: geo.mode !== 'surface',
    asSections: geo.mode === 'both' || geo.mode === 'analysis',
    asAxis: geo.mode === 'both' || geo.mode === 'features',
    asFrame: geo.mode === 'both' || geo.mode === 'features',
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

  const prefix = cmd0.id === undefined ? 'monkeysaddle3d' : cmd0.id;
  if (!isId(prefix)) return { ok: false, error: 'id 非法' };
  const stem = prefix.slice(0, 48);
  const used = new Set(
    (state && Array.isArray(state.objects) ? state.objects : [])
      .map((o) => o && o.id).filter(Boolean)
  );
  const nextId = (want) => {
    if (!used.has(want)) { used.add(want); return want; }
    let n = 2;
    let cand = `${want.slice(0, 56)}_${n}`.slice(0, 64);
    while (used.has(cand)) { cand = `${want.slice(0, 56)}_${++n}`.slice(0, 64); }
    used.add(cand);
    return cand;
  };

  const pal = MONKEY_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const radialColor = color(cmd0.radialColor !== undefined ? cmd0.radialColor : colors[1], pal[1]);
  const ridgeColor = color(cmd0.ridgeColor !== undefined ? cmd0.ridgeColor : colors[2], pal[2]);
  const sectionColor = color(cmd0.sectionColor !== undefined ? cmd0.sectionColor : colors[3], pal[3]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[4], pal[4]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[5], pal[5]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[6], DEFAULT_LABEL_COLOR);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[7], pal[7]);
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
  const {
    a, R, radialLines, ringLines, radialSteps, ringSteps, sectionSteps,
    frameR, frameTheta, frameScale, extent, amplitude,
  } = geo;
  const W = (p) => r4Vec(localToWorld(geo.axis, geo.center, p[0], p[1], p[2]));
  const P = (r, t) => W(monkeyPoint(a, r, t));
  const addCurve = (idPrefix, fn, n, col) => {
    let prev = fn(0);
    for (let j = 1; j <= n; j++) {
      const cur = fn(j / n);
      items.push(mkLine(nextId(`${idPrefix}_${j}`), prev, cur, col));
      prev = cur;
    }
  };

  // 极坐标网：同心圆环 + 径向三次曲线
  if (flags.asSurface) {
    for (let j = 1; j <= ringLines; j++) {
      const r = (R * j) / ringLines;
      addCurve(`${stem}_ring${j}`, (s) => P(r, TAU * s), ringSteps, surfaceColor);
    }
    for (let j = 0; j < radialLines; j++) {
      const t = (TAU * j) / radialLines;
      addCurve(`${stem}_rad${j}`, (s) => P(R * s, t), radialSteps, radialColor);
    }
  }

  // 3 条过原点直母线（同时是渐近线与 H=0 曲线），每条跨 −R..R
  if (flags.asRidges) {
    monkeyRidgeLines().forEach((t, k) => {
      addCurve(`${stem}_ridge${k}`, (s) => P(-R + 2 * R * s, t), 2 * radialSteps, ridgeColor);
    });
  }

  // 两条水平截线 z = ±0.5·aR³，各 3 瓣
  if (flags.asSections) {
    for (const [k, level] of [0.5, -0.5].entries()) {
      monkeyHorizontalSection(a, R, level, sectionSteps).forEach((arc, lobe) => {
        addCurve(`${stem}_sec${k}_${lobe}`, (s) => W(arc[Math.round(s * (arc.length - 1))]), arc.length - 1, sectionColor);
      });
    }
  }

  // 局部坐标轴与峰谷竖标尺
  const axisLen = Math.min(2.5 * extent, 10);
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`), W([0, 0, 0]), W([axisLen, 0, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, 0, 0]), W([0, axisLen, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, 0]), W([0, 0, axisLen]), axisColor));
    const pv = monkeyPeakValley(a, R);
    for (let k = 0; k < 3; k++) {
      items.push(mkLine(nextId(`${stem}_pv${k}`), W([pv.peaks[k][0], pv.peaks[k][1], 0]), W(pv.peaks[k]), accentColor));
      items.push(mkLine(nextId(`${stem}_nv${k}`), W([pv.valleys[k][0], pv.valleys[k][1], 0]), W(pv.valleys[k]), accentColor));
    }
  }

  // 正交活动标架：P_r / P_θ / N₀ 经 Gram–Schmidt 正交化
  if (flags.asFrame) {
    const pr = monkeyPartialR(a, frameR, frameTheta);
    const pt = monkeyPartialTheta(a, frameR, frameTheta);
    const nRaw = monkeyNormalRaw(a, frameR, frameTheta);
    const e1 = mul3(pr, 1 / (norm3(pr) || 1));
    const orth = sub3(pt, mul3(e1, dot3(pt, e1)));
    const e2 = mul3(orth, 1 / (norm3(orth) || 1));
    const e3 = mul3(nRaw, 1 / (norm3(nRaw) || 1));
    const base = monkeyPoint(a, frameR, frameTheta);
    const s = frameScale * Math.max(extent, 0.5);
    items.push(mkLine(nextId(`${stem}_fe1`), W(base), W(add3(base, mul3(e1, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fe2`), W(base), W(add3(base, mul3(e2, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fe3`), W(base), W(add3(base, mul3(e3, s))), frameColor));
  }

  // 特征点：原点退化鞍点、3 峰、3 谷、标架基点
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_pO`), W([0, 0, 0]), pointColor, vertexSize));
    const pv = monkeyPeakValley(a, R);
    pv.peaks.forEach((q, k) => items.push(mkPoint(nextId(`${stem}_pPk${k}`), W(q), accentColor, vertexSize)));
    pv.valleys.forEach((q, k) => items.push(mkPoint(nextId(`${stem}_pVl${k}`), W(q), ridgeColor, vertexSize)));
    items.push(mkPoint(nextId(`${stem}_pF`), W(monkeyPoint(a, frameR, frameTheta)), pointColor, vertexSize));
  }

  // 标注与读数
  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`), '原点 O 为指数 −2 退化鞍点（Hessian≡0，非普通双曲鞍点）', W([lift, lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lR`), `三条过原点直母线 x(x²−3y²)=0（θ=π/6+kπ/3）：z≡0、P_rr≡0、H≡0，同时为渐近线`, W([R + lift, -lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lP`), `三重旋转对称与中心反演；边界 3 峰 +aR³=${r4(amplitude)}、3 谷 −aR³，水平截线三瓣`, W([-R - lift, lift, amplitude + lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `猴鞍面 a=${r4(a)} R=${r4(R)}；z=a(x³−3xy²)=a·Re((x+iy)³)，P(r,θ)=(r·cosθ, r·sinθ, a·r³·cos3θ)`,
      `隐式 F=z−a(x³−3xy²)=0，∇F=(−3a(x²−y²), 6axy, 1)=N₀/r`,
      'W²=1+9a²r⁴=1+f_x²+f_y²，EG−F²=r²W² 与 θ 无关',
      'H=−27a³r⁵cos3θ/W³，K=−36a²r²/W⁴≤0（仅原点 r=0 为平点）',
      `面积闭式 A=2π[(R²/4)√(1+9a²R⁴)+asinh(3aR²)/(12a)]≈${r4(geo.areaExact)}`,
      `隐式残差 ${geo.maxImplicit.toExponential(2)}  梯度法向残差 ${geo.maxGrad.toExponential(2)}  对称残差 ${geo.maxSym.toExponential(2)}`,
      `解析/差分导残差 ${geo.maxDerivErr.toExponential(2)}  曲率差分残差 ${geo.maxCurvErr.toExponential(2)}  面积交叉差 ${geo.areaDiff.toExponential(2)}`,
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], W([0, -0.12 * R, (n + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      a, R, radialLines, ringLines, radialSteps, ringSteps, sectionSteps,
      frameR: geo.frameR, frameTheta: geo.frameTheta, axis: geo.axis, mode: geo.mode,
      itemCount: items.length, area: geo.area, areaExact: geo.areaExact, areaDiff: geo.areaDiff,
      maxDerivErr: geo.maxDerivErr, maxCurvErr: geo.maxCurvErr, maxMongeErr: geo.maxMongeErr,
      maxImplicit: geo.maxImplicit, maxGrad: geo.maxGrad, maxSym: geo.maxSym, maxRidge: geo.maxRidge,
      maxKPos: geo.maxKPos, amplitude: geo.amplitude, extent: geo.extent,
    },
  };
}
