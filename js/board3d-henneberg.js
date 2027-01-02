/**
 * 立体画板「Henneberg 极小曲面：不可定向 / 两条正交直母线 / Neile 半立方抛物线测地线」
 * （henneberg3d · D145 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（L. Henneberg 1875/1876；MathWorld "Henneberg Surface"；
 * Dierkes–Hildebrandt–Sauvigny, Minimal Surfaces Vol.1）：
 *   令 ζ = u + i·v，全纯零导曲线
 *     Φ(ζ) = ( 2 sinh ζ − (2/3) sinh 3ζ,
 *              −2i cosh ζ − (2i/3) cosh 3ζ,
 *               2 cosh 2ζ ),
 *   Henneberg 曲面为 X(u,v) = Re Φ(u + iv)，即
 *     x = 2 cos v sinh u − (2/3) cos 3v sinh 3u,
 *     y = 2 sin v sinh u + (2/3) sin 3v sinh 3u,
 *     z = 2 cos 2v cosh 2u。
 *
 *   Φ'(ζ)·Φ'(ζ) ≡ 0（解析恒等式，逐点原子校验），故
 *     Φ'₁ = −4 sinh 2ζ · sinh ζ，
 *     Φ'₂ = −4i sinh 2ζ · cosh ζ，
 *     Φ'₃ =  4 sinh 2ζ，
 *   从而 ∂uX、∂vX 共形正交：E = G = 16 cosh²u(sinh²2u + sin²2v)、F ≡ 0，且 ΔX ≡ 0（H ≡ 0）。
 *   Gauss 映射 g(w) = w，其中 w = −e^{−ζ} = −e^{−u−iv}；于是
 *     K dA = −4|g'(ζ)|²/(1+|g|²)² du dv = −sech²u du dv，
 *     K = −1/[16 cosh⁴u (sinh²2u + sin²2v)]，
 *     ∫_{u∈[−U,U],v∈[0,2π]} K dA = −4π tanh U（可定向二重覆盖）→ −4π；
 *   不可定向 RP² 去点商（由 (u,v) ~ (−u,v+π) 给出）全曲率 −2π tanh U → −2π。
 *
 *   两条正交直母线（过原点且互相垂直）：
 *     v = π/4 → y = x, z = 0；v = 3π/4 → y = −x, z = 0；
 *     令 S = sinh u，t = √2·S + (√2/3)·sinh 3u = √2(2S + 4S³/3)，
 *     分别有 X(u,π/4) = (t,t,0)、X(u,3π/4) = (−t,t,0)。
 *   u = 0 的像为 z 轴线段 [−2,2]（x = y = 0，z = 2 cos 2v），为曲面二重点集。
 *
 *   两条 Neile 半立方抛物线测地线（Björling 问题经典解，尖点在 z = ±2）：
 *     v = 0    → y = 0, x = −(8/3)S³, z = 2 + 4S² ⇒ 9x² = (z − 2)³，尖点 (0,0,2)；
 *     v = π/2  → x = 0, y = −(8/3)S³, z = −2 − 4S² ⇒ 9y² = −(z + 2)³，尖点 (0,0,−2)。
 *
 *   不可定向性与对称性：
 *     X(−u, v) = (−x, −y, z) = X(u, v + π)（RP² 去点商，由 orientable 二重覆盖商出），
 *     X(u, −v) = (x, −y, z)（关于 y = 0 镜像）。
 *   代数次数 15；Weierstrass 数据（w 坐标）g = w，f = 2(1 − w^{−4})。
 *   第一基本形式在 u = 0、v = kπ/2（k=0..3）四点退化，为曲面分支/尖点处，采样需避开。
 *
 * 核心结构不变式（全部纳入纯函数原子校验，解析量误差 < 1e-9；任一脏输入整条原子拒绝）：
 *   1. 零导 Φ'·Φ' ≡ 0；
 *   2. 不可定向商 X(−u,v) = X(u,v+π) 与镜像对称；
 *   3. 两条直母线精确落在 y=±x, z=0 且方向正交；
 *   4. 两条 Neile 半立方抛物线 9x²=(z−2)³ 与 9y²=−(z+2)³；
 *   5. 有限差分与解析第一基本形式、H≡0、K 闭式及 K dA=−sech²u 交叉核对。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;
const SQRT2 = Math.SQRT2;

export const HENNEBERG_U_DEFAULT = 1.1;
export const HENNEBERG_U_MIN = 0.4;
export const HENNEBERG_U_MAX = 1.8;
export const HENNEBERG_USTEPS_DEFAULT = 20;
export const HENNEBERG_USTEPS_MIN = 8;
export const HENNEBERG_USTEPS_MAX = 40;
export const HENNEBERG_VSTEPS_DEFAULT = 40;
export const HENNEBERG_VSTEPS_MIN = 16;
export const HENNEBERG_VSTEPS_MAX = 96;
export const HENNEBERG_SCALE_DEFAULT = 0.45;
export const HENNEBERG_SCALE_MIN = 0.1;
export const HENNEBERG_SCALE_MAX = 2;
export const HENNEBERG_MODE_DEFAULT = 'full';
export const HENNEBERG_MODES = Object.freeze(['full', 'rulings', 'geodesics', 'analysis']);
export const HENNEBERG_AXES = Object.freeze(['x', 'y', 'z']);
export const HENNEBERG_POINT_SIZE_DEFAULT = 0.06;
export const HENNEBERG_POINT_SIZE_MIN = 0.01;
export const HENNEBERG_POINT_SIZE_MAX = 1;
export const HENNEBERG_FRAME_SCALE_DEFAULT = 0.25;
export const HENNEBERG_FRAME_SCALE_MIN = 0.05;
export const HENNEBERG_FRAME_SCALE_MAX = 2;
export const HENNEBERG_LABEL_LIFT_DEFAULT = 0.12;
export const HENNEBERG_TOL = 1e-9;
export const HENNEBERG_FD_TOL = 1e-4;
export const HENNEBERG_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#f59e0b', '#7c3aed', '#22c55e', '#64748b', '#0ea5e9', '#d97706', '#222222',
]);

/* ------------------------------ 基础数值工具 ------------------------------ */

export function add3(p, q) { return [p[0] + q[0], p[1] + q[1], p[2] + q[2]]; }
export function sub3(p, q) { return [p[0] - q[0], p[1] - q[1], p[2] + 0 - q[2]]; }
export function mul3(p, s) { return [p[0] * s, p[1] * s, p[2] * s]; }
export function dot3(p, q) { return p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; }
export function norm3(p) { return Math.sqrt(dot3(p, p)); }
export function cross3(p, q) {
  return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
}
export function normalize3(p) {
  const n = norm3(p);
  return n > 0 ? mul3(p, 1 / n) : [0, 0, 0];
}
export function r4Vec(p) { return p.map((x) => r4(x)); }

const cMul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cScale = (a, s) => [a[0] * s, a[1] * s];
const cSinh = (z) => [Math.sinh(z[0]) * Math.cos(z[1]), Math.cosh(z[0]) * Math.sin(z[1])];
const cCosh = (z) => [Math.cosh(z[0]) * Math.cos(z[1]), Math.sinh(z[0]) * Math.sin(z[1])];
const cAbs2 = (a) => a[0] * a[0] + a[1] * a[1];

/* ------------------------------ 解析几何核心 ------------------------------ */

/** 直接参数化 X(u,v) = Re Φ(u+iv)。 */
export function hennebergX(u, v) {
  const su = Math.sinh(u), s3u = Math.sinh(3 * u);
  const cv = Math.cos(v), c3v = Math.cos(3 * v), c2v = Math.cos(2 * v);
  const sv = Math.sin(v), s3v = Math.sin(3 * v);
  return [
    2 * cv * su - (2 / 3) * c3v * s3u,
    2 * sv * su + (2 / 3) * s3v * s3u,
    2 * c2v * Math.cosh(2 * u),
  ];
}

/** 全纯原函数 Φ(ζ) 的复 3 向量（X = Re Φ）。 */
export function hennebergPhi(zeta) {
  const s1 = cSinh(zeta), s3 = cSinh(cScale(zeta, 3));
  const c1 = cCosh(zeta), c3 = cCosh(cScale(zeta, 3)), c2 = cCosh(cScale(zeta, 2));
  return [
    cScale(cSubComplex(s1, cScale(s3, 1 / 3)), 2),
    cScale([c1[1] + c3[1] / 3, -(c1[0] + c3[0] / 3)], 2),
    cScale(c2, 2),
  ];
}
function cSubComplex(a, b) { return [a[0] - b[0], a[1] - b[1]]; }

/** Φ'(ζ) 的复 3 向量（解析化简：Φ'₁=−4sinh2ζ·sinhζ，Φ'₂=−4i·sinh2ζ·coshζ，Φ'₃=4sinh2ζ）。 */
export function hennebergPhiPrime(zeta) {
  const s1 = cSinh(zeta), c1 = cCosh(zeta), s2 = cSinh(cScale(zeta, 2));
  return [
    cScale(cMul(s2, s1), -4),
    cScale([cMul(s2, c1)[1], -cMul(s2, c1)[0]], -4),
    cScale(s2, 4),
  ];
}

/** 零导残差 |Φ'·Φ'| / |Φ'|²（解析恒为 0）。 */
export function hennebergNullError(u, v) {
  const d = hennebergPhiPrime([u, v]);
  const dot = cMul(d[0], d[0])[0] + cMul(d[1], d[1])[0] + cMul(d[2], d[2])[0];
  const imag = cMul(d[0], d[0])[1] + cMul(d[1], d[1])[1] + cMul(d[2], d[2])[1];
  const norm = cAbs2(d[0]) + cAbs2(d[1]) + cAbs2(d[2]);
  // u=0, v=kπ/2 为 Φ'=0 的可去奇点（第一基本形式退化点），此时零导恒等式平凡成立
  if (norm < 1e-300) return 0;
  return Math.hypot(dot, imag) / norm;
}

/** 解析第一基本形式：E = G = 16cosh²u(sinh²2u+sin²2v)、F = 0。 */
export function hennebergFirstForm(u, v) {
  const s2u = Math.sinh(2 * u), s2v = Math.sin(2 * v);
  const E = 16 * Math.cosh(u) ** 2 * (s2u * s2u + s2v * s2v);
  return { E, F: 0, G: E };
}

/** 解析高斯曲率 K = −1/[16cosh⁴u(sinh²2u+sin²2v)]（退化点返回 ±Infinity）。 */
export function hennebergGaussianCurvature(u, v) {
  const s2u = Math.sinh(2 * u), s2v = Math.sin(2 * v);
  const denom = 16 * Math.cosh(u) ** 4 * (s2u * s2u + s2v * s2v);
  return denom === 0 ? -Infinity : -1 / denom;
}

/** 曲率形式 K dA = −sech²u du dv（与 Gauss 映射面积拉回一致）。 */
export function hennebergCurvatureForm(u) { return -1 / (Math.cosh(u) ** 2); }

/** Gauss 映射 g = w = −e^{−u−iv}（w 平面坐标 [Re,Im]）。 */
export function hennebergGaussMap(u, v) { return [-Math.exp(-u) * Math.cos(v), Math.exp(-u) * Math.sin(v)]; }

/** 可定向二重覆盖上 u∈[−U,U] 的全曲率 ∫K dA = −4π tanh U。 */
export function hennebergTotalCurvature(uMax) { return -4 * Math.PI * Math.tanh(uMax); }

/** 不可定向 RP² 去点商的全曲率 −2π tanh U（U→∞ 时趋于 −2π）。 */
export function hennebergNonorientableCurvature(uMax) { return -2 * Math.PI * Math.tanh(uMax); }

/** v=π/4 直母线上的线性参数 t(u) = √2 sinh u + (√2/3) sinh 3u。 */
export function hennebergLineParam(u) {
  return SQRT2 * Math.sinh(u) + (SQRT2 / 3) * Math.sinh(3 * u);
}
export function hennebergLinePlus(u) { const t = hennebergLineParam(u); return [t, t, 0]; }
export function hennebergLineMinus(u) { const t = hennebergLineParam(u); return [-t, t, 0]; }

/** v=0 与 v=π/2 上的 Neile 半立方抛物线测地线。 */
export function hennebergNeilePlus(u) {
  const S = Math.sinh(u);
  return [-(8 / 3) * S ** 3, 0, 2 + 4 * S * S];
}
export function hennebergNeileMinus(u) {
  const S = Math.sinh(u);
  return [0, -(8 / 3) * S ** 3, -2 - 4 * S * S];
}

/** u=0 像为 z 轴线段 [−2,2]。 */
export function hennebergAxisSegment(v) { return [0, 0, 2 * Math.cos(2 * v)]; }

/** 不可定向商与镜像对称残差（归一化）。 */
export function hennebergSymmetryError(u, v) {
  const X = hennebergX(u, v);
  const neg = hennebergX(-u, v);
  const shift = hennebergX(u, v + Math.PI);
  const mirror = hennebergX(u, -v);
  const scale = 1 + norm3(X);
  const e1 = norm3(sub3(neg, [-X[0], -X[1], X[2]])) / scale;
  const e2 = norm3(sub3(shift, neg)) / scale;
  const e3 = norm3(sub3(mirror, [X[0], -X[1], X[2]])) / scale;
  return Math.max(e1, e2, e3);
}

/** 有限差分第一基本形式（与解析闭式交叉核对）。 */
export function hennebergFirstFormFD(u, v, h = 1e-5) {
  const up = hennebergX(u + h, v), um = hennebergX(u - h, v);
  const vp = hennebergX(u, v + h), vm = hennebergX(u, v - h);
  const Xu = mul3(sub3(up, um), 1 / (2 * h));
  const Xv = mul3(sub3(vp, vm), 1 / (2 * h));
  return { E: dot3(Xu, Xu), F: dot3(Xu, Xv), G: dot3(Xv, Xv), Xu, Xv };
}

/** 有限差分平均曲率 H 与高斯曲率 K（与解析闭式交叉核对）。 */
export function hennebergCurvatureFD(u, v, h = 1e-4) {
  const X0 = hennebergX(u, v);
  const Xu = mul3(sub3(hennebergX(u + h, v), hennebergX(u - h, v)), 1 / (2 * h));
  const Xv = mul3(sub3(hennebergX(u, v + h), hennebergX(u, v - h)), 1 / (2 * h));
  const Xuu = mul3(sub3(add3(hennebergX(u + h, v), hennebergX(u - h, v)), mul3(X0, 2)), 1 / (h * h));
  const Xvv = mul3(sub3(add3(hennebergX(u, v + h), hennebergX(u, v - h)), mul3(X0, 2)), 1 / (h * h));
  const Xuv = mul3(
    sub3(sub3(hennebergX(u + h, v + h), hennebergX(u + h, v - h)),
      sub3(hennebergX(u - h, v + h), hennebergX(u - h, v - h))),
    1 / (4 * h * h)
  );
  const E = dot3(Xu, Xu), F = dot3(Xu, Xv), G = dot3(Xv, Xv);
  const N = cross3(Xu, Xv), nn = norm3(N), n = mul3(N, 1 / nn);
  const e = dot3(Xuu, n), f = dot3(Xuv, n), g = dot3(Xvv, n);
  const det = E * G - F * F;
  return { H: (e * G - 2 * f * F + g * E) / (2 * det), K: (e * g - f * f) / det, dA: nn };
}

/** 解析不变量对有限差分的相对残差（只在正则点调用）。 */
export function hennebergAnalyticCheck(u, v) {
  const an = hennebergFirstForm(u, v);
  const fd = hennebergFirstFormFD(u, v);
  const cur = hennebergCurvatureFD(u, v);
  const K = hennebergGaussianCurvature(u, v);
  const dAForm = hennebergCurvatureForm(u);
  return {
    metricErr: Math.max(Math.abs(fd.E - an.E) / an.E, Math.abs(fd.F) / an.E, Math.abs(fd.G - an.E) / an.E),
    H: cur.H,
    K,
    KErr: Math.abs(cur.K - K) / Math.abs(K),
    curvatureFormErr: Math.abs(cur.K * cur.dA - dAForm) / Math.abs(dAForm),
  };
}

/** 共形正交活动标架 {∂uX/√E, ∂vX/√E, n}。 */
export function hennebergFrame(u, v) {
  const { Xu, Xv, E } = hennebergFirstFormFD(u, v);
  const lam = Math.sqrt(E);
  const du = mul3(Xu, 1 / lam);
  const dv = mul3(Xv, 1 / lam);
  const n = normalize3(cross3(Xu, Xv));
  return { du, dv, n, lam };
}

/** 与 darbouxOrient / kusnerOrient 一致的轴向定向与平移（再乘显示尺度）。 */
export function hennebergOrient(axis, center, p, scale) {
  let q;
  if (axis === 'x') q = [p[1], p[2], p[0]];
  else if (axis === 'y') q = [p[2], p[0], p[1]];
  else q = [p[0], p[1], p[2]];
  return add3(center, mul3(q, scale));
}

/* ------------------------------ 几何核算与原子校验 ------------------------------ */

/** 完整几何核算与不变量校验（所有解析误差均需 < 1e-9）。 */
export function hennebergGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const uMax = cmd.uMax === undefined ? HENNEBERG_U_DEFAULT : num(cmd.uMax);
  if (uMax === null || uMax < HENNEBERG_U_MIN || uMax > HENNEBERG_U_MAX) {
    return { ok: false, error: `uMax 需为 ${HENNEBERG_U_MIN}~${HENNEBERG_U_MAX}` };
  }
  const uSteps = cmd.uSteps === undefined ? HENNEBERG_USTEPS_DEFAULT : num(cmd.uSteps);
  if (uSteps === null || !Number.isInteger(uSteps) || uSteps < HENNEBERG_USTEPS_MIN || uSteps > HENNEBERG_USTEPS_MAX) {
    return { ok: false, error: `uSteps 需为 ${HENNEBERG_USTEPS_MIN}~${HENNEBERG_USTEPS_MAX} 的整数` };
  }
  const vSteps = cmd.vSteps === undefined ? HENNEBERG_VSTEPS_DEFAULT : num(cmd.vSteps);
  if (vSteps === null || !Number.isInteger(vSteps) || vSteps < HENNEBERG_VSTEPS_MIN || vSteps > HENNEBERG_VSTEPS_MAX) {
    return { ok: false, error: `vSteps 需为 ${HENNEBERG_VSTEPS_MIN}~${HENNEBERG_VSTEPS_MAX} 的整数` };
  }
  const scale = cmd.scale === undefined ? HENNEBERG_SCALE_DEFAULT : num(cmd.scale);
  if (scale === null || scale < HENNEBERG_SCALE_MIN || scale > HENNEBERG_SCALE_MAX) {
    return { ok: false, error: `scale 需为 ${HENNEBERG_SCALE_MIN}~${HENNEBERG_SCALE_MAX}` };
  }
  const mode = cmd.mode === undefined ? HENNEBERG_MODE_DEFAULT : cmd.mode;
  if (!HENNEBERG_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!HENNEBERG_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  let maxNullErr = 0, maxSymErr = 0, maxLineErr = 0, maxNeileErr = 0;
  let maxMetricErr = 0, maxH = 0, maxKErr = 0, maxCurvFormErr = 0;
  let samples = 0;
  for (let i = 0; i <= 16; i++) {
    const u = -uMax + 2 * uMax * i / 16;
    for (let j = 0; j < 24; j++) {
      const v = TAU * j / 24;
      maxNullErr = Math.max(maxNullErr, hennebergNullError(u, v));
      maxSymErr = Math.max(maxSymErr, hennebergSymmetryError(u, v));
      // 避开第一基本形式四个退化点 (u=0, v=kπ/2)
      if (Math.abs(u) < 0.08 && Math.abs(Math.sin(2 * v)) < 0.12) continue;
      const chk = hennebergAnalyticCheck(u, v);
      maxMetricErr = Math.max(maxMetricErr, chk.metricErr);
      maxH = Math.max(maxH, Math.abs(chk.H));
      maxKErr = Math.max(maxKErr, chk.KErr);
      maxCurvFormErr = Math.max(maxCurvFormErr, chk.curvatureFormErr);
      samples++;
    }
  }
  // 两条正交直母线：v=π/4 与 3π/4 精确落在 y=±x, z=0 且方向正交
  for (let i = 0; i <= 20; i++) {
    const u = -uMax + 2 * uMax * i / 20;
    const p1 = hennebergX(u, Math.PI / 4), p2 = hennebergX(u, 3 * Math.PI / 4);
    const l1 = hennebergLinePlus(u), l2 = hennebergLineMinus(u);
    maxLineErr = Math.max(maxLineErr, norm3(sub3(p1, l1)), norm3(sub3(p2, l2)));
    const q1 = hennebergNeilePlus(u), q2 = hennebergNeileMinus(u);
    maxNeileErr = Math.max(maxNeileErr, norm3(sub3(hennebergX(u, 0), q1)), norm3(sub3(hennebergX(u, Math.PI / 2), q2)));
    maxNeileErr = Math.max(maxNeileErr, Math.abs(9 * q1[0] * q1[0] - (q1[2] - 2) ** 3), Math.abs(9 * q2[1] * q2[1] + (q2[2] + 2) ** 3));
  }
  const dirPlus = normalize3(hennebergLinePlus(0.3));
  const dirMinus = normalize3(hennebergLineMinus(0.3));
  const lineAngleErr = Math.abs(dot3(dirPlus, dirMinus));

  const maxErr = Math.max(maxNullErr, maxSymErr, maxLineErr, maxNeileErr, lineAngleErr);
  if (!Number.isFinite(maxErr) || maxErr > HENNEBERG_TOL) return { ok: false, error: `几何不变量残差过大（${maxErr}）` };
  if (maxMetricErr > HENNEBERG_FD_TOL || maxH > HENNEBERG_FD_TOL || maxKErr > HENNEBERG_FD_TOL || maxCurvFormErr > HENNEBERG_FD_TOL) {
    return { ok: false, error: '有限差分与解析曲率闭式核对失败' };
  }
  if (samples < 200) return { ok: false, error: '正则采样点不足' };

  const extent = Math.max(2, 2 * Math.cosh(2 * uMax), (8 / 3) * Math.sinh(uMax) ** 3);
  return {
    ok: true, uMax, uSteps, vSteps, scale, mode, axis, center: center.slice(),
    extent, samples,
    totalCurvatureDouble: hennebergTotalCurvature(uMax),
    totalCurvatureQuotient: hennebergNonorientableCurvature(uMax),
    lineAngle: Math.PI / 2,
    maxNullErr, maxSymErr, maxLineErr, maxNeileErr, lineAngleErr,
    maxMetricErr, maxH, maxKErr, maxCurvFormErr, maxErr,
  };
}

/* ------------------------------ 图元生成 ------------------------------ */

export function resolveHenneberg3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'meridianColor', 'rulingColor', 'geodesicColor',
    'axisColor', 'frameColor', 'pointColor', 'labelColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = hennebergGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const pointSize = cmd0.pointSize === undefined ? HENNEBERG_POINT_SIZE_DEFAULT : num(cmd0.pointSize);
  if (pointSize === null || pointSize < HENNEBERG_POINT_SIZE_MIN || pointSize > HENNEBERG_POINT_SIZE_MAX) {
    return { ok: false, error: `pointSize 需为 ${HENNEBERG_POINT_SIZE_MIN}~${HENNEBERG_POINT_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? HENNEBERG_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };
  const frameScale = cmd0.frameScale === undefined ? HENNEBERG_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < HENNEBERG_FRAME_SCALE_MIN || frameScale > HENNEBERG_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${HENNEBERG_FRAME_SCALE_MIN}~${HENNEBERG_FRAME_SCALE_MAX}` };
  }

  const modeDefaults = {
    asMeridians: geo.mode === 'full' || geo.mode === 'rulings',
    asParallels: geo.mode === 'full',
    asRulings: geo.mode === 'full' || geo.mode === 'rulings',
    asGeodesics: geo.mode === 'full' || geo.mode === 'geodesics',
    asAxisSegment: geo.mode !== 'geodesics',
    asAxis: geo.mode === 'analysis',
    asFrame: true,
    asPoints: true,
    asLabels: true,
    asReadouts: geo.mode === 'full' || geo.mode === 'analysis',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'henneberg3d' : cmd0.id;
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

  const pal = HENNEBERG_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const meridianColor = color(cmd0.meridianColor !== undefined ? cmd0.meridianColor : colors[1], pal[1]);
  const rulingColor = color(cmd0.rulingColor !== undefined ? cmd0.rulingColor : colors[2], pal[2]);
  const geodesicColor = color(cmd0.geodesicColor !== undefined ? cmd0.geodesicColor : colors[3], pal[3]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[4], pal[4]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[5], pal[5]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[6], pal[6]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[8], DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd0.opacity);

  const mkLine = (id, p1, p2, col, op = lineOpacity) => ({
    id, type: 'line', text: '', color: col, opacity: op,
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
  const W = (q) => r4Vec(hennebergOrient(geo.axis, geo.center, q, geo.scale));
  const { uMax, uSteps, vSteps, scale, extent } = geo;

  // (u,v) 参数网格采样；跳过第一基本形式四个退化邻域以免出现零长线
  const grid = [];
  const regular = (u, v) => !(Math.abs(u) < 0.02 && Math.abs(Math.sin(2 * v)) < 0.03);
  for (let i = 0; i <= uSteps; i++) {
    const u = -uMax + 2 * uMax * i / uSteps;
    const row = [];
    for (let j = 0; j <= vSteps; j++) {
      const v = TAU * j / vSteps;
      row.push(regular(u, v) ? hennebergX(u, v) : null);
    }
    grid.push(row);
  }

  // 经线（固定 v，沿 u）与纬线（固定 u，沿 v）
  if (flags.asMeridians) {
    for (let j = 0; j < vSteps; j++) {
      const col = j % 4 === 0 ? meridianColor : surfaceColor;
      for (let i = 0; i < uSteps; i++) {
        const a = grid[i][j], b = grid[i + 1][j];
        if (!a || !b) continue;
        items.push(mkLine(nextId(`${stem}_mu_${i}_${j}`), W(a), W(b), col, lineOpacity * 0.92));
      }
    }
  }
  if (flags.asParallels) {
    for (let i = 0; i <= uSteps; i++) {
      for (let j = 0; j < vSteps; j++) {
        const a = grid[i][j], b = grid[i][(j + 1) % vSteps];
        if (!a || !b) continue;
        items.push(mkLine(nextId(`${stem}_pv_${i}_${j}`), W(a), W(b), surfaceColor, lineOpacity * 0.72));
      }
    }
  }

  // 两条正交直母线：v=π/4（y=x,z=0）与 v=3π/4（y=−x,z=0）
  if (flags.asRulings) {
    const tMax = hennebergLineParam(uMax);
    for (const [tag, dir] of [['p', [1, 1, 0]], ['m', [-1, 1, 0]]]) {
      items.push(mkLine(nextId(`${stem}_rl${tag}`), W(mul3(dir, -tMax * 1.15)), W(mul3(dir, tMax * 1.15)), rulingColor));
      let prev = null;
      for (let i = 0; i <= 36; i++) {
        const u = -uMax + 2 * uMax * i / 36;
        const q = tag === 'p' ? hennebergLinePlus(u) : hennebergLineMinus(u);
        if (prev) items.push(mkLine(nextId(`${stem}_rs${tag}_${i}`), W(prev), W(q), rulingColor, lineOpacity * 0.55));
        prev = q;
      }
    }
  }

  // 两条 Neile 半立方抛物线测地线：9x²=(z−2)³ 与 9y²=−(z+2)³
  if (flags.asGeodesics) {
    for (const [tag, fn] of [['p', hennebergNeilePlus], ['m', hennebergNeileMinus]]) {
      let prev = null;
      for (let i = 0; i <= 40; i++) {
        const u = -uMax + 2 * uMax * i / 40;
        const q = fn(u);
        if (prev) items.push(mkLine(nextId(`${stem}_gd${tag}_${i}`), W(prev), W(q), geodesicColor));
        prev = q;
      }
    }
  }

  // u=0 的像：z 轴线段 [−2,2]
  if (flags.asAxisSegment) {
    items.push(mkLine(nextId(`${stem}_aseg`), W([0, 0, -2]), W([0, 0, 2]), axisColor, lineOpacity * 0.9));
  }

  // 三坐标轴
  if (flags.asAxis) {
    const L = 1.25 * extent;
    items.push(mkLine(nextId(`${stem}_ax`), W([-L, 0, 0]), W([L, 0, 0]), axisColor, lineOpacity * 0.6));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, -L, 0]), W([0, L, 0]), axisColor, lineOpacity * 0.6));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, -L]), W([0, 0, L]), axisColor, lineOpacity * 0.6));
  }

  // 正则点 (u,v)=(0.6,0.3) 处的共形正交活动标架 {du/√E, dv/√E, n}
  if (flags.asFrame) {
    const u0 = 0.6, v0 = 0.3;
    const X0 = hennebergX(u0, v0);
    const fr = hennebergFrame(u0, v0);
    const s = frameScale * Math.max(extent * 0.5, 0.5);
    items.push(mkLine(nextId(`${stem}_fdu`), W(X0), W(add3(X0, mul3(fr.du, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fdv`), W(X0), W(add3(X0, mul3(fr.dv, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fn`), W(X0), W(add3(X0, mul3(fr.n, s))), frameColor));
    items.push(mkPoint(nextId(`${stem}_fb`), W(X0), frameColor, pointSize * 0.9));
  }

  // 特征点：两条直线交点 O、Neile 尖点 C±=(0,0,±2)、正则点 P
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_o`), W([0, 0, 0]), pointColor, pointSize));
    items.push(mkPoint(nextId(`${stem}_cp`), W([0, 0, 2]), geodesicColor, pointSize));
    items.push(mkPoint(nextId(`${stem}_cm`), W([0, 0, -2]), geodesicColor, pointSize));
    items.push(mkPoint(nextId(`${stem}_p0`), W(hennebergX(0.6, 0.3)), pointColor, pointSize * 0.75));
  }

  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_l0`),
      `Henneberg 极小曲面（1875）·不可定向 RP² 去点商：x=2cos v·sinh u−(2/3)cos3v·sinh3u，y=2sin v·sinh u+(2/3)sin3v·sinh3u，z=2cos2v·cosh2u；Φ'·Φ'≡0 ⇒ E=G、F=0、H≡0`,
      W([extent + lift, lift, lift])));
    items.push(mkLabel(nextId(`${stem}_l1`),
      `两条正交直母线：v=π/4 → y=x,z=0；v=3π/4 → y=−x,z=0；Gauss 映射 g=−e^{−u−iv}，K dA=−sech²u du dv`,
      W([-extent - lift, -lift, lift])));
    items.push(mkLabel(nextId(`${stem}_l2`),
      `两条 Neile 半立方抛物线测地线：v=0 → 9x²=(z−2)³（尖点 (0,0,2)）；v=π/2 → 9y²=−(z+2)³（尖点 (0,0,−2)）；u=0 像为 z 轴线段 [−2,2]`,
      W([lift, extent + lift, -lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `Henneberg henneberg3d：uMax=${r4(uMax)}、mode=${geo.mode}、轴=${geo.axis}；栅格 ${uSteps}×${vSteps}、scale=${r4(scale)}`,
      `解析 E=G=16cosh²u(sinh²2u+sin²2v)、F=0、H≡0、K=−1/[16cosh⁴u(sinh²2u+sin²2v)]、K dA=−sech²u`,
      `全曲率 ∫K dA=−4πtanh(${r4(uMax)})=${r4(geo.totalCurvatureDouble)}（二重覆盖）；RP² 商 =${r4(geo.totalCurvatureQuotient)}，U→∞ 时趋于 −2π`,
      `零导 ${geo.maxNullErr.toExponential(2)}  不可定向/镜像 ${geo.maxSymErr.toExponential(2)}  直母线 ${geo.maxLineErr.toExponential(2)}  Neile ${geo.maxNeileErr.toExponential(2)}`,
      `有限差分核对：度量 ${geo.maxMetricErr.toExponential(2)}  |H| ${geo.maxH.toExponential(2)}  K ${geo.maxKErr.toExponential(2)}  KdA ${geo.maxCurvFormErr.toExponential(2)}（${geo.samples} 个正则点）`,
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], W([0, -0.12 * extent, (n + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      uMax, uSteps, vSteps, scale, mode: geo.mode, axis: geo.axis,
      extent: geo.extent, samples: geo.samples,
      totalCurvatureDouble: geo.totalCurvatureDouble,
      totalCurvatureQuotient: geo.totalCurvatureQuotient,
      lineAngle: geo.lineAngle,
      maxNullErr: geo.maxNullErr, maxSymErr: geo.maxSymErr,
      maxLineErr: geo.maxLineErr, maxNeileErr: geo.maxNeileErr,
      maxMetricErr: geo.maxMetricErr, maxH: geo.maxH,
      maxKErr: geo.maxKErr, maxCurvFormErr: geo.maxCurvFormErr,
      itemCount: items.length,
    },
  };
}
