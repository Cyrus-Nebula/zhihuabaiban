/**
 * 立体画板「Cayley 三次直纹面 / Cayley's ruled cubic surface」（cayleyruledcubic3d · D131 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（射影模型 F: X₀X₁X₂ − X₁³ − X₀²X₃ = 0 在仿射片 X₀ = 1 上的直纹三次曲面）：
 *   P(u,v) = (a·u, b·v, c·(u·v − u³))，u∈[−U,U]，v∈[−V,V]；
 *   等价三次隐式：a²c·x·y − b·c·x³ − a³b·z = 0；
 *   直母线（u=const）：过准线 B(u)=(a·u, 0, −c·u³)、方向 δ(u)=(0, b, c·u) 的整条直线，
 *   故 P_vv≡0 与 P(u,v)=B(u)+v·δ(u) 严格成立；所有直母线方向均平行于 x=0 平面，
 *   其射影奇线 X₀=X₁=0 位于无穷远，仿射片因 ∂F/∂z=−a³b≠0 处处正则。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. 严格直纹性：P_vv≡0，P(u,v)=B(u)+v·δ(u)，u=const 每条恰好 1 条直线图元；
 *   2. 三次隐式：a²c·x·y − b·c·x³ − a³b·z ≡ 0（相对残差 ≈1e−16），
 *      梯度 ∇F=(a²c·y−3bc·x², a²c·x, −a³b) 与参数法向 N₀=P_u×P_v 满足 ∇F(P(u,v))=−a²·N₀；
 *   3. 解析一/二阶导 P_u=(a,0,c(v−3u²))、P_v=(0,b,c·u)、P_uu=(0,0,−6cu)、
 *      P_uv=(0,0,c)、P_vv=(0,0,0)，与中心差分一致；
 *   4. 第一基本形式 E=a²+c²(v−3u²)²、F=c²u(v−3u²)、G=b²+c²u²，
 *      EG−F²=|N₀|²=b²c²(v−3u²)²+a²c²u²+a²b²；
 *   5. 第二基本形式 e=−6abc·u/|N₀|、f=abc/|N₀|、g≡0，
 *      ⇒ K=−(abc)²/|N₀|⁴≤0 恒成立，H=−abc·u·(3b²+c²v)/|N₀|³，与中心差分曲率交叉核对；
 *   6. 面积元 |N₀|=√((bc)²(v−3u²)² + a²(c²u²+b²))，
 *      内层 v 积分有闭式（含 asinh），与两级中点积分 + Richardson 交叉核对；
 *   7. 参数化单射：x=a·u ⇒ u=x/a 唯一，再由 y=b·v ⇒ v=y/b 唯一；
 *      去掉 −u³ 项即退化为双曲抛物面（已有 hyperbolicparaboloid3d），三次项决定其本质。
 *   与 Whitney 伞 whitneyumbrella3d（隐式 x²−y²z=0、pinch 点）、Plücker 锥面
 *   pluckerconoid3d（正交网 F≡0、扭母线）、双曲抛物面 hyperbolicparaboloid3d 严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

export const CAYLEY_A_DEFAULT = 1.2;
export const CAYLEY_A_MIN = 0.3;
export const CAYLEY_A_MAX = 4;
export const CAYLEY_B_DEFAULT = 1.2;
export const CAYLEY_B_MIN = 0.3;
export const CAYLEY_B_MAX = 4;
export const CAYLEY_C_DEFAULT = 0.9;
export const CAYLEY_C_MIN = 0.2;
export const CAYLEY_C_MAX = 3;
export const CAYLEY_U_RANGE_DEFAULT = 1.5;
export const CAYLEY_U_RANGE_MIN = 0.5;
export const CAYLEY_U_RANGE_MAX = 3;
export const CAYLEY_V_RANGE_DEFAULT = 1.5;
export const CAYLEY_V_RANGE_MIN = 0.5;
export const CAYLEY_V_RANGE_MAX = 3;
export const CAYLEY_U_LINES_DEFAULT = 12;
export const CAYLEY_U_LINES_MIN = 3;
export const CAYLEY_U_LINES_MAX = 32;
export const CAYLEY_V_LINES_DEFAULT = 9;
export const CAYLEY_V_LINES_MIN = 3;
export const CAYLEY_V_LINES_MAX = 28;
export const CAYLEY_U_STEPS_DEFAULT = 24;
export const CAYLEY_U_STEPS_MIN = 8;
export const CAYLEY_U_STEPS_MAX = 64;
export const CAYLEY_FRAME_U_DEFAULT = 0.6;
export const CAYLEY_FRAME_V_DEFAULT = 0.5;
export const CAYLEY_FRAME_SCALE_DEFAULT = 0.35;
export const CAYLEY_FRAME_SCALE_MIN = 0.1;
export const CAYLEY_FRAME_SCALE_MAX = 2;
export const CAYLEY_QUAD_LO = 128;
export const CAYLEY_QUAD_HI = 256;
export const CAYLEY_DIFF_H = 1e-4;
export const CAYLEY_DERIV_TOL = 3e-4;
export const CAYLEY_CURV_TOL = 2e-2;
export const CAYLEY_RULED_TOL = 1e-10;
export const CAYLEY_IMPLICIT_TOL = 1e-8;
export const CAYLEY_GRAD_TOL = 1e-8;
export const CAYLEY_AREA_TOL = 1e-4;
export const CAYLEY_MODE_DEFAULT = 'both';
export const CAYLEY_MODES = Object.freeze(['both', 'surface', 'generators', 'features']);
export const CAYLEY_AXES = Object.freeze(['x', 'y', 'z']);
export const CAYLEY_VERTEX_SIZE_DEFAULT = 0.09;
export const CAYLEY_VERTEX_SIZE_MIN = 0.01;
export const CAYLEY_VERTEX_SIZE_MAX = 1;
export const CAYLEY_LABEL_LIFT_DEFAULT = 0.15;
export const CAYLEY_COLORS = Object.freeze([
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

/** 参数点 P(u,v)=(a·u, b·v, c·(u·v − u³)) */
export function cayleyPoint(a, b, c, u, v) {
  return [a * u, b * v, c * (u * v - u * u * u)];
}

/** 解析一阶偏导 */
export function cayleyPartialU(a, b, c, u, v) {
  return [a, 0, c * (v - 3 * u * u)];
}
export function cayleyPartialV(a, b, c, u, v) {
  return [0, b, c * u];
}

/** 解析二阶偏导（P_vv ≡ 0 即直纹性） */
export function cayleyPartialUU(a, b, c, u, v) {
  return [0, 0, -6 * c * u];
}
export function cayleyPartialUV(a, b, c, u, v) {
  return [0, 0, c];
}
export function cayleyPartialVV(a, b, c, u, v) {
  return [0, 0, 0];
}

/** 中心差分一/二阶导（独立交叉核对） */
export function cayleyPartialUFD(a, b, c, u, v, h = CAYLEY_DIFF_H) {
  const p1 = cayleyPoint(a, b, c, u + h, v);
  const p0 = cayleyPoint(a, b, c, u - h, v);
  return mul3(sub3(p1, p0), 1 / (2 * h));
}
export function cayleyPartialVFD(a, b, c, u, v, h = CAYLEY_DIFF_H) {
  const p1 = cayleyPoint(a, b, c, u, v + h);
  const p0 = cayleyPoint(a, b, c, u, v - h);
  return mul3(sub3(p1, p0), 1 / (2 * h));
}
export function cayleySecondFD(a, b, c, u, v, h = CAYLEY_DIFF_H) {
  const p0 = cayleyPoint(a, b, c, u, v);
  return {
    puu: mul3(add3(cayleyPoint(a, b, c, u + h, v), sub3(cayleyPoint(a, b, c, u - h, v), mul3(p0, 2))), 1 / (h * h)),
    puv: mul3(
      sub3(
        add3(cayleyPoint(a, b, c, u + h, v + h), cayleyPoint(a, b, c, u - h, v - h)),
        add3(cayleyPoint(a, b, c, u + h, v - h), cayleyPoint(a, b, c, u - h, v + h)),
      ),
      1 / (4 * h * h),
    ),
    pvv: mul3(add3(cayleyPoint(a, b, c, u, v + h), sub3(cayleyPoint(a, b, c, u, v - h), mul3(p0, 2))), 1 / (h * h)),
  };
}

/** 三次抛物准线 B(u) 与直母线方向 δ(u) */
export function cayleyDirectrix(a, c, u) {
  return [a * u, 0, -c * u * u * u];
}
export function cayleyGeneratorDir(b, c, u) {
  return [0, b, c * u];
}
/** 直纹残差 |P(u,v) − (B(u) + v·δ(u))| */
export function cayleyRuledResidual(a, b, c, u, v) {
  return norm3(sub3(cayleyPoint(a, b, c, u, v), add3(cayleyDirectrix(a, c, u), mul3(cayleyGeneratorDir(b, c, u), v))));
}

/** 三次隐式 F(x,y,z)=a²c·x·y − b·c·x³ − a³b·z 的相对残差 */
export function cayleyImplicitResidual(a, b, c, p) {
  const [x, y, z] = p;
  const t1 = a * a * c * x * y;
  const t2 = b * c * x * x * x;
  const t3 = a * a * a * b * z;
  return Math.abs(t1 - t2 - t3) / Math.max(1, Math.abs(t1), Math.abs(t2), Math.abs(t3));
}
/** 隐式梯度 ∇F=(a²c·y−3bc·x², a²c·x, −a³b)，第三分量恒非零 ⇒ 仿射片正则 */
export function cayleyGradient(a, b, c, p) {
  const [x, y] = p;
  return [a * a * c * y - 3 * b * c * x * x, a * a * c * x, -a * a * a * b];
}
/** 未归一化法向 N₀ = P_u × P_v */
export function cayleyNormalRaw(a, b, c, u, v) {
  return [-b * c * (v - 3 * u * u), -a * c * u, a * b];
}
/** 梯度与参数法向一致性 |∇F(P(u,v)) + a²·N₀|（相对尺度） */
export function cayleyGradNormalResidual(a, b, c, u, v) {
  const g = cayleyGradient(a, b, c, cayleyPoint(a, b, c, u, v));
  const n = mul3(cayleyNormalRaw(a, b, c, u, v), -(a * a));
  return norm3(sub3(g, n)) / Math.max(1, norm3(g));
}

/** 第一基本形式（EG−F² = |N₀|²） */
export function cayleyFirstForm(a, b, c, u, v) {
  const E = a * a + c * c * (v - 3 * u * u) ** 2;
  const F = c * c * u * (v - 3 * u * u);
  const G = b * b + c * c * u * u;
  return { E, F, G, W2: E * G - F * F };
}
/** 第二基本形式（e=−6abc·u/|N₀|，f=abc/|N₀|，g≡0） */
export function cayleySecondForm(a, b, c, u, v) {
  const L = norm3(cayleyNormalRaw(a, b, c, u, v));
  return { e: (-6 * a * b * c * u) / L, f: (a * b * c) / L, g: 0 };
}
/** 解析高斯/平均曲率：K=−(abc)²/|N₀|⁴≤0，H=−abc·u(3b²+c²v)/|N₀|³ */
export function cayleyCurvature(a, b, c, u, v) {
  const L = norm3(cayleyNormalRaw(a, b, c, u, v));
  return {
    K: -((a * b * c) ** 2) / (L ** 4),
    H: (-a * b * c * u * (3 * b * b + c * c * v)) / (L ** 3),
  };
}
/** 独立中心差分发计算 H/K（交叉核对解析式） */
export function cayleyCurvatureFD(a, b, c, u, v, h = CAYLEY_DIFF_H) {
  const pu = cayleyPartialUFD(a, b, c, u, v, h);
  const pv = cayleyPartialVFD(a, b, c, u, v, h);
  const { puu, puv, pvv } = cayleySecondFD(a, b, c, u, v, h);
  const E = dot3(pu, pu), F = dot3(pu, pv), G = dot3(pv, pv);
  const n = cross3(pu, pv);
  const L = norm3(n) || 1;
  const N = mul3(n, 1 / L);
  const e = dot3(N, puu), s = dot3(N, puv), g = dot3(N, pvv);
  const den = E * G - F * F;
  return { H: (e * G - 2 * s * F + g * E) / (2 * den), K: (e * g - s * s) / den };
}

/** 面积元 |N₀| = √((bc)²(v−3u²)² + a²(c²u²+b²)) */
export function cayleyAreaElement(a, b, c, u, v) {
  return norm3(cayleyNormalRaw(a, b, c, u, v));
}

/** 面积内层对 v 的解析原函数（∫√(A²s²+B²) ds，s=v−3u²） */
function areaPrimitive(A, B, s) {
  return 0.5 * s * Math.sqrt(A * A * s * s + B * B) + ((B * B) / (2 * A)) * Math.asinh((A * s) / B);
}
/** 固定 u，v 从 −V 积到 +V 的解析面积分量 */
export function cayleyAreaInnerExact(a, b, c, u, V) {
  const A = b * c;
  const B = a * Math.sqrt(c * c * u * u + b * b);
  return areaPrimitive(A, B, V - 3 * u * u) - areaPrimitive(A, B, -V - 3 * u * u);
}

/** 两级中点积分（u∈[−U,U], v∈[−V,V]） */
export function cayleyAreaQuadrature(a, b, c, U, V, nu = CAYLEY_QUAD_LO, nv = CAYLEY_QUAD_LO) {
  const du = (2 * U) / nu;
  const dv = (2 * V) / nv;
  let sum = 0;
  for (let i = 0; i < nu; i++) {
    const u = -U + (i + 0.5) * du;
    for (let j = 0; j < nv; j++) {
      sum += cayleyAreaElement(a, b, c, u, -V + (j + 0.5) * dv);
    }
  }
  return sum * du * dv;
}
/** Richardson 外推 */
export function cayleyAreaRichardson(a, b, c, U, V, lo = CAYLEY_QUAD_LO, hi = CAYLEY_QUAD_HI) {
  const low = cayleyAreaQuadrature(a, b, c, U, V, lo, lo);
  const high = cayleyAreaQuadrature(a, b, c, U, V, hi, hi);
  return { lo: low, hi: high, richardson: (4 * high - low) / 3 };
}
/** 外层 Simpson × 内层解析（独立核对面积） */
export function cayleyAreaAnalyticInner(a, b, c, U, V, nu = 4000) {
  const h = (2 * U) / nu;
  let s = cayleyAreaInnerExact(a, b, c, -U, V);
  for (let i = 1; i < nu; i++) {
    s += (i % 2 === 0 ? 2 : 4) * cayleyAreaInnerExact(a, b, c, -U + i * h, V);
  }
  s += cayleyAreaInnerExact(a, b, c, U, V);
  return (s * h) / 3;
}

/** 参数带域与全量不变量原子自检 */
export function cayleyGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const a = num(cmd.a === undefined ? CAYLEY_A_DEFAULT : cmd.a);
  if (a === null || a < CAYLEY_A_MIN || a > CAYLEY_A_MAX) return { ok: false, error: `a 需为 ${CAYLEY_A_MIN}~${CAYLEY_A_MAX}` };
  const b = num(cmd.b === undefined ? CAYLEY_B_DEFAULT : cmd.b);
  if (b === null || b < CAYLEY_B_MIN || b > CAYLEY_B_MAX) return { ok: false, error: `b 需为 ${CAYLEY_B_MIN}~${CAYLEY_B_MAX}` };
  const c = num(cmd.c === undefined ? CAYLEY_C_DEFAULT : cmd.c);
  if (c === null || c < CAYLEY_C_MIN || c > CAYLEY_C_MAX) return { ok: false, error: `c 需为 ${CAYLEY_C_MIN}~${CAYLEY_C_MAX}` };
  const U = num(cmd.uRange === undefined ? CAYLEY_U_RANGE_DEFAULT : cmd.uRange);
  if (U === null || U < CAYLEY_U_RANGE_MIN || U > CAYLEY_U_RANGE_MAX) return { ok: false, error: `uRange 需为 ${CAYLEY_U_RANGE_MIN}~${CAYLEY_U_RANGE_MAX}` };
  const V = num(cmd.vRange === undefined ? CAYLEY_V_RANGE_DEFAULT : cmd.vRange);
  if (V === null || V < CAYLEY_V_RANGE_MIN || V > CAYLEY_V_RANGE_MAX) return { ok: false, error: `vRange 需为 ${CAYLEY_V_RANGE_MIN}~${CAYLEY_V_RANGE_MAX}` };
  const uLines = num(cmd.uLines === undefined ? CAYLEY_U_LINES_DEFAULT : cmd.uLines);
  if (uLines === null || !Number.isInteger(uLines) || uLines < CAYLEY_U_LINES_MIN || uLines > CAYLEY_U_LINES_MAX) {
    return { ok: false, error: `uLines 需为 ${CAYLEY_U_LINES_MIN}~${CAYLEY_U_LINES_MAX} 整数` };
  }
  const vLines = num(cmd.vLines === undefined ? CAYLEY_V_LINES_DEFAULT : cmd.vLines);
  if (vLines === null || !Number.isInteger(vLines) || vLines < CAYLEY_V_LINES_MIN || vLines > CAYLEY_V_LINES_MAX) {
    return { ok: false, error: `vLines 需为 ${CAYLEY_V_LINES_MIN}~${CAYLEY_V_LINES_MAX} 整数` };
  }
  const uSteps = num(cmd.uSteps === undefined ? CAYLEY_U_STEPS_DEFAULT : cmd.uSteps);
  if (uSteps === null || !Number.isInteger(uSteps) || uSteps < CAYLEY_U_STEPS_MIN || uSteps > CAYLEY_U_STEPS_MAX) {
    return { ok: false, error: `uSteps 需为 ${CAYLEY_U_STEPS_MIN}~${CAYLEY_U_STEPS_MAX} 整数` };
  }
  const frameU = num(cmd.frameU === undefined ? CAYLEY_FRAME_U_DEFAULT : cmd.frameU);
  const frameV = num(cmd.frameV === undefined ? CAYLEY_FRAME_V_DEFAULT : cmd.frameV);
  if (frameU === null || frameV === null) return { ok: false, error: 'frameU/frameV 必须是数字' };
  const frameScale = num(cmd.frameScale === undefined ? CAYLEY_FRAME_SCALE_DEFAULT : cmd.frameScale);
  if (frameScale === null || frameScale < CAYLEY_FRAME_SCALE_MIN || frameScale > CAYLEY_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${CAYLEY_FRAME_SCALE_MIN}~${CAYLEY_FRAME_SCALE_MAX}` };
  }
  const mode = cmd.mode === undefined ? CAYLEY_MODE_DEFAULT : cmd.mode;
  if (!CAYLEY_MODES.includes(mode)) return { ok: false, error: `mode 需为 ${CAYLEY_MODES.join('/')}` };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!CAYLEY_AXES.includes(axis)) return { ok: false, error: `axis 需为 ${CAYLEY_AXES.join('/')}` };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  // 7×7 原子不变量抽样：解析导数 / 曲率 / 直纹 / 隐式 / 梯度-法向 / K≤0
  let maxDerivErr = 0, maxCurvErr = 0, maxRuled = 0, maxImplicit = 0, maxGrad = 0, maxK = 0;
  const h = CAYLEY_DIFF_H;
  for (let i = 0; i < 7; i++) {
    const u = -U + (2 * U * (i + 0.5)) / 7;
    for (let j = 0; j < 7; j++) {
      const v = -V + (2 * V * (j + 0.5)) / 7;
      const pu = cayleyPartialU(a, b, c, u, v);
      const pv = cayleyPartialV(a, b, c, u, v);
      const puFD = cayleyPartialUFD(a, b, c, u, v, h);
      const pvFD = cayleyPartialVFD(a, b, c, u, v, h);
      for (let d = 0; d < 3; d++) {
        maxDerivErr = Math.max(maxDerivErr, Math.abs(pu[d] - puFD[d]), Math.abs(pv[d] - pvFD[d]));
      }
      const ca = cayleyCurvature(a, b, c, u, v);
      const fd = cayleyCurvatureFD(a, b, c, u, v, h);
      maxCurvErr = Math.max(maxCurvErr,
        Math.abs(ca.H - fd.H) / Math.max(1e-6, Math.abs(ca.H)),
        Math.abs(ca.K - fd.K) / Math.max(1e-6, Math.abs(ca.K)));
      maxK = Math.max(maxK, ca.K);
      maxRuled = Math.max(maxRuled, cayleyRuledResidual(a, b, c, u, v));
      maxImplicit = Math.max(maxImplicit, cayleyImplicitResidual(a, b, c, cayleyPoint(a, b, c, u, v)));
      maxGrad = Math.max(maxGrad, cayleyGradNormalResidual(a, b, c, u, v));
    }
  }
  const areaQuad = cayleyAreaRichardson(a, b, c, U, V, CAYLEY_QUAD_LO, CAYLEY_QUAD_HI);
  const areaAnalytic = cayleyAreaAnalyticInner(a, b, c, U, V, 4000);
  const areaDiff = Math.abs(areaQuad.richardson - areaAnalytic) / Math.max(1e-9, areaAnalytic);
  if (!(maxDerivErr < CAYLEY_DERIV_TOL && maxCurvErr < CAYLEY_CURV_TOL && maxRuled < CAYLEY_RULED_TOL
    && maxImplicit < CAYLEY_IMPLICIT_TOL && maxGrad < CAYLEY_GRAD_TOL && maxK < CAYLEY_IMPLICIT_TOL
    && areaDiff < CAYLEY_AREA_TOL)) {
    return { ok: false, error: 'Cayley 三次直纹面不变量自检失败' };
  }

  return {
    ok: true, a, b, c, U, V, uLines, vLines, uSteps,
    frameU: clamp(frameU, -U, U), frameV: clamp(frameV, -V, V), frameScale,
    mode, axis, center,
    area: areaQuad.richardson, areaAnalytic, areaDiff,
    maxDerivErr, maxCurvErr, maxRuled, maxImplicit, maxGrad, maxK,
    extent: Math.max(a * U, b * V, Math.abs(c) * (U * V + U ** 3), 0.5),
  };
}

/** 命令执行器入口：纯几何解 + 图元产出；失败整条原子拒绝、零副作用 */
export function resolveCayley3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'lineColor', 'axisColor', 'frameColor', 'directrixColor',
    'pointColor', 'labelColor', 'symmetryColor', 'accentColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = cayleyGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? CAYLEY_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < CAYLEY_VERTEX_SIZE_MIN || vertexSize > CAYLEY_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${CAYLEY_VERTEX_SIZE_MIN}~${CAYLEY_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? CAYLEY_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };

  const modeDefaults = {
    asSurface: geo.mode === 'both' || geo.mode === 'surface',
    asGenerators: geo.mode !== 'surface',
    asDirectrix: geo.mode !== 'surface',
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

  const prefix = cmd0.id === undefined ? 'cayleyruledcubic3d' : cmd0.id;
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

  const pal = CAYLEY_COLORS;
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
  const directrixColor = color(cmd0.directrixColor !== undefined ? cmd0.directrixColor : colors[4], pal[4]);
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
  const { a, b, c, U, V, uLines, vLines, uSteps, frameU, frameV, frameScale, extent } = geo;
  const W = (p) => r4Vec(localToWorld(geo.axis, geo.center, p[0], p[1], p[2]));
  const P = (u, v) => W(cayleyPoint(a, b, c, u, v));
  const addCurve = (idPrefix, fn, steps, col) => {
    let prev = fn(0);
    for (let j = 1; j <= steps; j++) {
      const cur = fn(j / steps);
      items.push(mkLine(nextId(`${idPrefix}_${j}`), prev, cur, col));
      prev = cur;
    }
  };

  // 横截曲线 v=const（u 从 −U 到 U，受 −u³ 三次项影响呈空间三次型曲线）
  if (flags.asSurface) {
    for (let j = 0; j < vLines; j++) {
      const v = -V + (2 * V * j) / Math.max(1, vLines - 1);
      addCurve(`${stem}_v${j}`, (t) => P(-U + 2 * U * t, v), uSteps, surfaceColor);
    }
  }

  // 直母线族 u=const：每条恰好 1 条直线段（体现严格直纹性 P_vv≡0）
  if (flags.asGenerators) {
    for (let j = 0; j < uLines; j++) {
      const u = -U + (2 * U * j) / Math.max(1, uLines - 1);
      items.push(mkLine(nextId(`${stem}_g${j}`), P(u, -V), P(u, V), lineColor));
    }
    // 中央直母线 u=0（沿 y 轴方向，z≡0）
    items.push(mkLine(nextId(`${stem}_g0`), P(0, -V), P(0, V), accentColor));
  }

  // 三次抛物准线 B(u)=(a·u, 0, −c·u³) 与两条边界直母线
  if (flags.asDirectrix) {
    addCurve(`${stem}_d`, (t) => W(cayleyDirectrix(a, c, -U + 2 * U * t)), uSteps, directrixColor);
    items.push(mkLine(nextId(`${stem}_bLo`), P(-U, -V), P(-U, V), symmetryColor));
    items.push(mkLine(nextId(`${stem}_bHi`), P(U, -V), P(U, V), symmetryColor));
  }

  // 局部坐标轴
  const axisLen = Math.min(2.5 * extent, 10);
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`), W([0, 0, 0]), W([axisLen, 0, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, 0, 0]), W([0, axisLen, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, 0]), W([0, 0, axisLen]), axisColor));
  }

  // 正交活动标架：P_u 与 P_v 经 Gram-Schmidt 正交化 + 单位法向 N
  if (flags.asFrame) {
    const pu = cayleyPartialU(a, b, c, frameU, frameV);
    const pv = cayleyPartialV(a, b, c, frameU, frameV);
    const nRaw = cayleyNormalRaw(a, b, c, frameU, frameV);
    const e1 = mul3(pu, 1 / (norm3(pu) || 1));
    const vPerp = sub3(pv, mul3(e1, dot3(pv, e1)));
    const e2 = mul3(vPerp, 1 / (norm3(vPerp) || 1));
    const e3 = mul3(nRaw, 1 / (norm3(nRaw) || 1));
    const base = cayleyPoint(a, b, c, frameU, frameV);
    const s = frameScale * Math.max(a, b, c, 0.5);
    items.push(mkLine(nextId(`${stem}_fe1`), W(base), W(add3(base, mul3(e1, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fe2`), W(base), W(add3(base, mul3(e2, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fe3`), W(base), W(add3(base, mul3(e3, s))), frameColor));
  }

  // 特征点
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_pO`), W([0, 0, 0]), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pD0`), W(cayleyDirectrix(a, c, -U)), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pD1`), W(cayleyDirectrix(a, c, U)), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pF`), W(cayleyPoint(a, b, c, frameU, frameV)), pointColor, vertexSize));
  }

  // 标注与读数
  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`), '原点 O（仿射片正则）', W([lift, lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lD`), '三次抛物准线 B(u)=(au,0,−cu³)', W([0, lift, -c * U * U * U + lift])));
    items.push(mkLabel(nextId(`${stem}_lG`), '直母线 u=const：P_vv≡0', W([0, b * V + lift, c * U * V - c * U ** 3 + lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `Cayley 三次直纹面 a=${r4(a)} b=${r4(b)} c=${r4(c)} u∈[−${r4(U)},${r4(U)}] v∈[−${r4(V)},${r4(V)}]`,
      'P(u,v)=(a·u, b·v, c·(u·v−u³))；准线 B(u)=(a·u,0,−c·u³)，直母线方向 δ=(0,b,c·u)',
      `三次隐式 a²c·x·y − b·c·x³ − a³b·z = 0；∇F = −a²(P_u×P_v)，仿射片 ∂F/∂z=−${r4(a ** 3 * b)}≠0`,
      `P_vv≡0（直纹），K=−(abc)²/|N₀|⁴≤0，H=−abc·u·(3b²+c²v)/|N₀|³`,
      '去掉 −u³ 即退化为双曲抛物面；奇线 X₀=X₁=0 位于无穷远平面',
      `隐式残差 ${geo.maxImplicit.toExponential(2)}  梯度法向残差 ${geo.maxGrad.toExponential(2)}  直纹残差 ${geo.maxRuled.toExponential(2)}`,
      `解析/差分导残差 ${geo.maxDerivErr.toExponential(2)}  曲率差分残差 ${geo.maxCurvErr.toExponential(2)}  面积≈${r4(geo.area)}`,
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], W([0, -0.12 * b * V, (n + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      a, b, c, uRange: U, vRange: V, uLines, vLines, uSteps,
      frameU: geo.frameU, frameV: geo.frameV, axis: geo.axis, mode: geo.mode,
      itemCount: items.length, area: geo.area, areaAnalytic: geo.areaAnalytic, areaDiff: geo.areaDiff,
      maxDerivErr: geo.maxDerivErr, maxCurvErr: geo.maxCurvErr, maxRuled: geo.maxRuled,
      maxImplicit: geo.maxImplicit, maxGrad: geo.maxGrad, maxK: geo.maxK, extent: geo.extent,
    },
  };
}
