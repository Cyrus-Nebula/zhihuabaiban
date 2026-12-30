/**
 * 立体画板「波希米亚穹顶 / Bohemian dome」（bohemiandome3d · D133 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（一族圆在垂直于定圆所在平面的平面内平移、圆心沿定圆运动）：
 *   P(u,v) = (a·cos u, a·sin u + r·cos v, r·sin v)，u,v∈[0,2π)，要求 a − r ≥ 0.05；
 *   固定 u：圆心 C_u=(a·cos u, a·sin u, 0) 在 xy 平面半径 a 的定圆上，
 *           动圆位于平面 x=a·cos u（垂直于定圆所在平面）、法向 e_x、半径 r；
 *   固定 v：圆心 C_v=(0, r·cos v, r·sin v) 在 yz 平面半径 r 的圆上，
 *           截圆位于水平面 z=r·sin v、法向 e_z、半径 a。
 *   两族坐标曲线全为圆，但不是正交网（F = P_u·P_v = −a·r·cos u·sin v）。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. 两族圆：|P−C_u|≡r、(P−C_u)·e_x≡0；|P−C_v|≡a、(P−C_v)·e_z≡0；
 *   2. 四次隐式：F(x,y,z) = (y²+z²−x²+a²−r²)² − 4y²(a²−x²) = 0，
 *      令 A = y²+z²−x²+a²−r²，则 ∇F = (4Ax+8xy², 4Ay−8y(a²−x²), 4Az) = 8y·(P_u×P_v)；
 *      y=0 上 ∇F=0 为隐式奇线（两叶自交），且参数化上对应自交双曲线 x²−z²=a²−r²；
 *   3. 第一基本形式：E=a²、F=−a·r·cos u·sin v、G=r²，
 *      D² = 1−cos²u·sin²v = (EG−F²)/(a²r²)，面积元 |N₀| = a·r·D；
 *   4. 第二基本形式：e=−a·cos v/D、f≡0、g=−r·sin u/D，
 *      故 H = −(a·sin u+r·cos v)/(2ar·D³) = −y/(2ar·D³)、K = sin u·cos v/(ar·D⁴)；
 *   5. 四个参数奇点 D=0：(u,v)∈{0,π}×{π/2,3π/2} ⇔ (±a,0,±r)，解析曲率取 0 并带 FD 防护；
 *   6. 面积 a·r∫∫D du dv：128²/256² 两级中点积分 + Richardson 与
 *      「内层第二类完全椭圆积分 4·E(cos²u) + 外层 Simpson」交叉核对；
 *   7. 三个坐标面镜像：P(−u,π−v)=(x,−y,z)、P(π−u,v)=(−x,y,z)、P(u,−v)=(x,y,−z)。
 *   与 Dupin 圆纹曲面 dupincyclide3d（球面反演、两族曲率线皆圆且正交网）、环面 torus3d
 *   （两族圆且正交网 F≡0）、Wallis 锥刃 wallisconicaledge3d（直纹、水平直母线）、
 *   Plücker 锥面 pluckerconoid3d（直纹三次、扭母线）及 2D 圆锥曲线严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

export const BOHEMIAN_A_DEFAULT = 2;
export const BOHEMIAN_A_MIN = 0.5;
export const BOHEMIAN_A_MAX = 4;
export const BOHEMIAN_R_DEFAULT = 1.2;
export const BOHEMIAN_R_MIN = 0.1;
export const BOHEMIAN_R_MAX = 3;
export const BOHEMIAN_AR_GAP_MIN = 0.05;
export const BOHEMIAN_U_LINES_DEFAULT = 12;
export const BOHEMIAN_U_LINES_MIN = 3;
export const BOHEMIAN_U_LINES_MAX = 36;
export const BOHEMIAN_V_LINES_DEFAULT = 10;
export const BOHEMIAN_V_LINES_MIN = 3;
export const BOHEMIAN_V_LINES_MAX = 32;
export const BOHEMIAN_STEPS_DEFAULT = 36;
export const BOHEMIAN_STEPS_MIN = 8;
export const BOHEMIAN_STEPS_MAX = 96;
export const BOHEMIAN_FRAME_U_DEFAULT = 0.7;
export const BOHEMIAN_FRAME_V_DEFAULT = 0.8;
export const BOHEMIAN_FRAME_SCALE_DEFAULT = 0.35;
export const BOHEMIAN_FRAME_SCALE_MIN = 0.1;
export const BOHEMIAN_FRAME_SCALE_MAX = 2;
export const BOHEMIAN_QUAD_LO = 128;
export const BOHEMIAN_QUAD_HI = 256;
export const BOHEMIAN_AREA_NU = 800;
export const BOHEMIAN_AREA_INNER_STEPS = 1000;
export const BOHEMIAN_DIFF_H = 1e-4;
export const BOHEMIAN_DERIV_TOL = 3e-4;
export const BOHEMIAN_CURV_TOL = 2e-2;
export const BOHEMIAN_CIRCLE_TOL = 1e-10;
export const BOHEMIAN_IMPLICIT_TOL = 1e-8;
export const BOHEMIAN_GRAD_TOL = 1e-8;
export const BOHEMIAN_AREA_TOL = 1e-4;
export const BOHEMIAN_MODE_DEFAULT = 'both';
export const BOHEMIAN_MODES = Object.freeze(['both', 'surface', 'circles', 'features']);
export const BOHEMIAN_AXES = Object.freeze(['x', 'y', 'z']);
export const BOHEMIAN_VERTEX_SIZE_DEFAULT = 0.09;
export const BOHEMIAN_VERTEX_SIZE_MIN = 0.01;
export const BOHEMIAN_VERTEX_SIZE_MAX = 1;
export const BOHEMIAN_LABEL_LIFT_DEFAULT = 0.15;
export const BOHEMIAN_COLORS = Object.freeze([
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

/* ---------- 参数点、解析偏导与中心差分 ---------- */

export function bohemianPoint(a, r, u, v) {
  return [a * Math.cos(u), a * Math.sin(u) + r * Math.cos(v), r * Math.sin(v)];
}
export function bohemianPartialU(a, r, u) {
  return [-a * Math.sin(u), a * Math.cos(u), 0];
}
export function bohemianPartialV(a, r, v) {
  return [0, -r * Math.sin(v), r * Math.cos(v)];
}
export function bohemianPartialUU(a, r, u) {
  return [-a * Math.cos(u), -a * Math.sin(u), 0];
}
export function bohemianPartialUV() {
  return [0, 0, 0];
}
export function bohemianPartialVV(a, r, v) {
  return [0, -r * Math.cos(v), -r * Math.sin(v)];
}
export function bohemianPartialUFD(a, r, u, v, h = BOHEMIAN_DIFF_H) {
  const p1 = bohemianPoint(a, r, u + h, v);
  const p0 = bohemianPoint(a, r, u - h, v);
  return mul3(sub3(p1, p0), 1 / (2 * h));
}
export function bohemianPartialVFD(a, r, u, v, h = BOHEMIAN_DIFF_H) {
  const p1 = bohemianPoint(a, r, u, v + h);
  const p0 = bohemianPoint(a, r, u, v - h);
  return mul3(sub3(p1, p0), 1 / (2 * h));
}
export function bohemianSecondFD(a, r, u, v, h = BOHEMIAN_DIFF_H) {
  const puu = mul3(sub3(add3(bohemianPoint(a, r, u + h, v), bohemianPoint(a, r, u - h, v)), mul3(bohemianPoint(a, r, u, v), 2)), 1 / (h * h));
  const pvv = mul3(sub3(add3(bohemianPoint(a, r, u, v + h), bohemianPoint(a, r, u, v - h)), mul3(bohemianPoint(a, r, u, v), 2)), 1 / (h * h));
  const puv = mul3(
    sub3(
      add3(bohemianPoint(a, r, u + h, v + h), bohemianPoint(a, r, u - h, v - h)),
      add3(bohemianPoint(a, r, u + h, v - h), bohemianPoint(a, r, u - h, v + h)),
    ),
    1 / (4 * h * h),
  );
  return { puu, puv, pvv };
}

/* ---------- 两族圆、隐式方程与奇点 / 自交线 ---------- */

/** D² = (EG−F²)/(a²r²) = 1 − cos²u·sin²v；D=0 恰为四个参数奇点 */
export function bohemianD2(u, v) {
  return 1 - Math.cos(u) ** 2 * Math.sin(v) ** 2;
}
export function bohemianD(u, v) {
  return Math.sqrt(Math.max(0, bohemianD2(u, v)));
}
/** 动圆（固定 u）圆心：xy 平面半径 a 定圆上 */
export function bohemianCenterU(a, r, u) {
  return [a * Math.cos(u), a * Math.sin(u), 0];
}
/** 水平截圆（固定 v）圆心：yz 平面半径 r 圆上 */
export function bohemianCenterV(a, r, v) {
  return [0, r * Math.cos(v), r * Math.sin(v)];
}
/** 两族圆的半径与共面残差 */
export function bohemianCircleResidual(a, r, u, v) {
  const p = bohemianPoint(a, r, u, v);
  const du = sub3(p, bohemianCenterU(a, r, u));
  const dv = sub3(p, bohemianCenterV(a, r, v));
  return Math.max(
    Math.abs(norm3(du) - r),
    Math.abs(du[0]),
    Math.abs(norm3(dv) - a),
    Math.abs(dv[2]),
  );
}
/** 三点定圆 + 全点共圆 / 共面校验（两族各取 count 点） */
export function bohemianCircleFit(a, r, u, v, count = 12) {
  const n = Math.max(6, Math.floor(count));
  const fitCircle = (pts, expectedRadius, planeIdx) => {
    const p0 = pts[0], p1 = pts[1], p2 = pts[2];
    const e1 = sub3(p1, p0), e2 = sub3(p2, p0);
    const nrm = cross3(e1, e2);
    const len = norm3(nrm);
    if (len < 1e-9) return { radiusErr: Infinity, planeErr: Infinity, coplanarErr: Infinity };
    const nn = mul3(nrm, 1 / len);
    const mid1 = mul3(add3(p0, p1), 0.5);
    const mid2 = mul3(add3(p0, p2), 0.5);
    // 圆心为两条弦垂直平分面与圆平面的交点（解析 3×3 线性方程，Cramer 法则）
    const d1 = sub3(p1, p0), d2 = sub3(p2, p0);
    const b1 = dot3(mid1, d1), b2 = dot3(mid2, d2), b3 = dot3(p0, nn);
    const M = [d1, d2, nn];
    const detM = M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1])
      - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0])
      + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
    if (Math.abs(detM) < 1e-9) return { radiusErr: Infinity, planeErr: Infinity, coplanarErr: Infinity };
    const sol = [
      (b1 * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (b2 * M[2][2] - M[1][2] * b3) + M[0][2] * (b2 * M[2][1] - M[1][1] * b3)) / detM,
      (M[0][0] * (b2 * M[2][2] - M[1][2] * b3) - b1 * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * b3 - b2 * M[2][0])) / detM,
      (M[0][0] * (M[1][1] * b3 - b2 * M[2][1]) - M[0][1] * (M[1][0] * b3 - b2 * M[2][0]) + b1 * (M[1][0] * M[2][1] - M[1][1] * M[2][0])) / detM,
    ];
    let radiusErr = 0, coplanarErr = 0;
    for (const p of pts) {
      radiusErr = Math.max(radiusErr, Math.abs(norm3(sub3(p, sol)) - expectedRadius));
      coplanarErr = Math.max(coplanarErr, Math.abs(p[planeIdx] - sol[planeIdx]));
    }
    return { radiusErr, planeErr: Math.abs(nn[planeIdx]) - 1, coplanarErr };
  };
  const ptsU = [], ptsV = [];
  for (let k = 0; k < n; k++) {
    const t = (TAU * k) / n;
    ptsU.push(bohemianPoint(a, r, u, t));
    ptsV.push(bohemianPoint(a, r, t, v));
  }
  const fu = fitCircle(ptsU, r, 0);
  const fv = fitCircle(ptsV, a, 2);
  return { u: fu, v: fv };
}

/** 非正交度量：F = P_u·P_v = −a·r·cos u·sin v */
export function bohemianOrthogonality(a, r, u, v) {
  return dot3(bohemianPartialU(a, r, u), bohemianPartialV(a, r, v));
}
export function bohemianFirstForm(a, r, u, v) {
  const F = bohemianOrthogonality(a, r, u, v);
  const E = a * a;
  const G = r * r;
  return { E, F, G, EG_F2: E * G - F * F, D2: bohemianD2(u, v) };
}
export function bohemianNormalRaw(a, r, u, v) {
  return cross3(bohemianPartialU(a, r, u), bohemianPartialV(a, r, v));
}

/** 四次隐式相对残差：(y²+z²−x²+a²−r²)² − 4y²(a²−x²) = 0 */
export function bohemianImplicitResidual(a, r, p) {
  const [x, y, z] = p;
  const A = y * y + z * z - x * x + a * a - r * r;
  const f = A * A - 4 * y * y * (a * a - x * x);
  const scale = Math.max(1, (y * y + z * z + x * x + a * a + r * r) ** 2, 4 * y * y * (a * a + x * x));
  return Math.abs(f) / scale;
}
export function bohemianImplicitGradient(a, r, p) {
  const [x, y, z] = p;
  const A = y * y + z * z - x * x + a * a - r * r;
  return [-4 * A * x + 8 * x * y * y, 4 * A * y - 8 * y * (a * a - x * x), 4 * A * z];
}
/** ∇F(P(u,v)) = 8y·(P_u×P_v)，在 y=0 自交线上两侧同为 0 */
export function bohemianGradNormalResidual(a, r, u, v) {
  const p = bohemianPoint(a, r, u, v);
  const g = bohemianImplicitGradient(a, r, p);
  const n8 = mul3(bohemianNormalRaw(a, r, u, v), 8 * p[1]);
  const scale = Math.max(1, norm3(g), norm3(n8), 8 * Math.abs(p[1]) * a * r);
  return norm3(sub3(g, n8)) / scale;
}

export function bohemianSingularParams() {
  return Object.freeze([[0, Math.PI / 2], [0, (3 * Math.PI) / 2], [Math.PI, Math.PI / 2], [Math.PI, (3 * Math.PI) / 2]]);
}
export function bohemianSingularPoints(a, r) {
  return [[a, 0, r], [a, 0, -r], [-a, 0, r], [-a, 0, -r]];
}
export function bohemianSingularResidual(a, r, u, v) {
  return bohemianD2(u, v);
}
/** y=0 自交双曲线 x²−z²=a²−r²：给定 v 取 x=±√(a²−r²cos²v)、z=r·sin v */
export function bohemianSelfIntersectionCurve(a, r, count = 32) {
  const n = Math.max(4, Math.floor(count));
  const out = [];
  for (const sign of [1, -1]) {
    for (let k = 0; k <= n; k++) {
      const v = -Math.PI / 2 + (Math.PI * k) / n;
      out.push([sign * Math.sqrt(Math.max(0, a * a - r * r * Math.cos(v) ** 2)), 0, r * Math.sin(v)]);
    }
  }
  return out;
}
/** 自交线上满足隐式梯度=0 与 H=0 */
export function bohemianSelfIntersectionResidual(a, r, u, v) {
  const p = bohemianPoint(a, r, u, v);
  if (Math.abs(p[1]) > 1e-9) return 0;
  const g = bohemianImplicitGradient(a, r, p);
  return Math.abs(bohemianImplicitResidual(a, r, p)) + norm3(g) / Math.max(1, a * a * r);
}

/** 三个坐标平面镜像残差：P(−u,π−v)=(x,−y,z)、P(π−u,v)=(−x,y,z)、P(u,−v)=(x,y,−z) */
export function bohemianSymmetryResidual(a, r, u, v) {
  const p = bohemianPoint(a, r, u, v);
  const mx = bohemianPoint(a, r, Math.PI - u, v);
  const my = bohemianPoint(a, r, -u, Math.PI - v);
  const mz = bohemianPoint(a, r, u, -v);
  return Math.max(
    norm3(sub3(mx, [-p[0], p[1], p[2]])),
    norm3(sub3(my, [p[0], -p[1], p[2]])),
    norm3(sub3(mz, [p[0], p[1], -p[2]])),
  );
}

/* ---------- 第二基本形式、H/K 与独立中心差分曲率 ---------- */

export function bohemianSecondForm(a, r, u, v) {
  const D = bohemianD(u, v);
  if (D < 1e-9) return { e: 0, f: 0, g: 0, singular: true };
  return { e: (-a * Math.cos(v)) / D, f: 0, g: (-r * Math.sin(u)) / D, singular: false };
}
export function bohemianCurvature(a, r, u, v) {
  const ff = bohemianFirstForm(a, r, u, v);
  const D = Math.sqrt(Math.max(0, ff.D2));
  if (D < 1e-9) return { H: 0, K: 0, singular: true };
  const sf = bohemianSecondForm(a, r, u, v);
  const H = (ff.E * sf.g - 2 * ff.F * sf.f + ff.G * sf.e) / (2 * ff.EG_F2);
  const K = (sf.e * sf.g - sf.f * sf.f) / ff.EG_F2;
  return { H, K, singular: false };
}
/** 用中心差分一阶/二阶导独立重建第一/第二基本形式与 H/K，与解析闭式交叉核对 */
export function bohemianCurvatureFD(a, r, u, v, h = BOHEMIAN_DIFF_H) {
  const pu = bohemianPartialUFD(a, r, u, v, h);
  const pv = bohemianPartialVFD(a, r, u, v, h);
  const { puu, puv, pvv } = bohemianSecondFD(a, r, u, v, h);
  const n0 = cross3(pu, pv);
  const len = norm3(n0);
  if (len < 1e-9) return { H: 0, K: 0, singular: true };
  const n = mul3(n0, 1 / len);
  const E = dot3(pu, pu), F = dot3(pu, pv), G = dot3(pv, pv);
  const e = dot3(puu, n), f = dot3(puv, n), g = dot3(pvv, n);
  return { H: (E * g - 2 * F * f + G * e) / (2 * (E * G - F * F)), K: (e * g - f * f) / (E * G - F * F), singular: false };
}

/* ---------- 面积：两级中点 + Richardson 与内层椭圆积分 ---------- */

export function bohemianAreaElement(a, r, u, v) {
  return a * r * bohemianD(u, v);
}
/** 内层 ∫₀^{2π}√(1−cos²u·sin²v) dv = 4·E(cos²u)（第二类完全椭圆积分，复合 Simpson） */
export function bohemianAreaInnerExact(u, steps = BOHEMIAN_AREA_INNER_STEPS) {
  const n = Math.max(8, Math.floor(steps / 2) * 2);
  const m = Math.cos(u) ** 2;
  const h = TAU / n;
  let s = 0;
  for (let j = 0; j <= n; j++) {
    const w = j === 0 || j === n ? 1 : j % 2 === 1 ? 4 : 2;
    s += w * Math.sqrt(Math.max(0, 1 - m * Math.sin(j * h) ** 2));
  }
  return (h / 3) * s;
}
export function bohemianAreaQuadrature(a, r, nu = BOHEMIAN_QUAD_LO, nv = BOHEMIAN_QUAD_LO) {
  const raw = (n) => {
    let sum = 0;
    const du = TAU / n, dv = TAU / n;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) * du;
      for (let j = 0; j < n; j++) sum += bohemianAreaElement(a, r, u, (j + 0.5) * dv);
    }
    return sum * du * dv;
  };
  return { lo: raw(nu), hi: raw(nv) };
}
export function bohemianAreaRichardson(a, r, lo = BOHEMIAN_QUAD_LO, hi = BOHEMIAN_QUAD_HI) {
  const q = bohemianAreaQuadrature(a, r, lo, hi);
  return { ...q, richardson: (4 * q.hi - q.lo) / 3 };
}
/** 独立路径：内层 4·E(cos²u) + 外层复合 Simpson */
export function bohemianAreaAnalyticInner(a, r, nu = BOHEMIAN_AREA_NU, innerSteps = BOHEMIAN_AREA_INNER_STEPS) {
  const n = Math.max(8, Math.floor(nu / 2) * 2);
  const h = TAU / n;
  let s = 0;
  for (let i = 0; i <= n; i++) {
    const w = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    s += w * bohemianAreaInnerExact(i * h, innerSteps);
  }
  return a * r * (h / 3) * s;
}

/* ---------- 纯几何解 + 原子不变量自检 ---------- */

export function bohemianGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const a = num(cmd.a === undefined ? BOHEMIAN_A_DEFAULT : cmd.a);
  if (a === null || a < BOHEMIAN_A_MIN || a > BOHEMIAN_A_MAX) return { ok: false, error: `a 需为 ${BOHEMIAN_A_MIN}~${BOHEMIAN_A_MAX}` };
  const r = num(cmd.r === undefined ? BOHEMIAN_R_DEFAULT : cmd.r);
  if (r === null || r < BOHEMIAN_R_MIN || r > BOHEMIAN_R_MAX) return { ok: false, error: `r 需为 ${BOHEMIAN_R_MIN}~${BOHEMIAN_R_MAX}` };
  if (a - r < BOHEMIAN_AR_GAP_MIN) return { ok: false, error: `需满足 a−r ≥ ${BOHEMIAN_AR_GAP_MIN}` };
  const uLines = num(cmd.uLines === undefined ? BOHEMIAN_U_LINES_DEFAULT : cmd.uLines);
  if (uLines === null || !Number.isInteger(uLines) || uLines < BOHEMIAN_U_LINES_MIN || uLines > BOHEMIAN_U_LINES_MAX) {
    return { ok: false, error: `uLines 需为 ${BOHEMIAN_U_LINES_MIN}~${BOHEMIAN_U_LINES_MAX} 整数` };
  }
  const vLines = num(cmd.vLines === undefined ? BOHEMIAN_V_LINES_DEFAULT : cmd.vLines);
  if (vLines === null || !Number.isInteger(vLines) || vLines < BOHEMIAN_V_LINES_MIN || vLines > BOHEMIAN_V_LINES_MAX) {
    return { ok: false, error: `vLines 需为 ${BOHEMIAN_V_LINES_MIN}~${BOHEMIAN_V_LINES_MAX} 整数` };
  }
  const steps = num(cmd.steps === undefined ? BOHEMIAN_STEPS_DEFAULT : cmd.steps);
  if (steps === null || !Number.isInteger(steps) || steps < BOHEMIAN_STEPS_MIN || steps > BOHEMIAN_STEPS_MAX) {
    return { ok: false, error: `steps 需为 ${BOHEMIAN_STEPS_MIN}~${BOHEMIAN_STEPS_MAX} 整数` };
  }
  const frameU = num(cmd.frameU === undefined ? BOHEMIAN_FRAME_U_DEFAULT : cmd.frameU);
  const frameV = num(cmd.frameV === undefined ? BOHEMIAN_FRAME_V_DEFAULT : cmd.frameV);
  if (frameU === null || frameV === null) return { ok: false, error: 'frameU/frameV 必须是数字' };
  const frameScale = num(cmd.frameScale === undefined ? BOHEMIAN_FRAME_SCALE_DEFAULT : cmd.frameScale);
  if (frameScale === null || frameScale < BOHEMIAN_FRAME_SCALE_MIN || frameScale > BOHEMIAN_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${BOHEMIAN_FRAME_SCALE_MIN}~${BOHEMIAN_FRAME_SCALE_MAX}` };
  }
  const mode = cmd.mode === undefined ? BOHEMIAN_MODE_DEFAULT : cmd.mode;
  if (!BOHEMIAN_MODES.includes(mode)) return { ok: false, error: `mode 需为 ${BOHEMIAN_MODES.join('/')}` };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!BOHEMIAN_AXES.includes(axis)) return { ok: false, error: `axis 需为 ${BOHEMIAN_AXES.join('/')}` };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  // 7×7 原子不变量抽样（避开 D=0 的 4 个参数奇点附近做曲率差分）
  let maxDerivErr = 0, maxCurvErr = 0, maxCircle = 0, maxImplicit = 0, maxGrad = 0, maxSym = 0, maxSelfInt = 0;
  const h = BOHEMIAN_DIFF_H;
  for (let i = 0; i < 7; i++) {
    const u = (TAU * (i + 0.17)) / 7;
    for (let j = 0; j < 7; j++) {
      const v = (TAU * (j + 0.31)) / 7;
      const pu = bohemianPartialU(a, r, u);
      const pv = bohemianPartialV(a, r, v);
      const puFD = bohemianPartialUFD(a, r, u, v, h);
      const pvFD = bohemianPartialVFD(a, r, u, v, h);
      for (let d = 0; d < 3; d++) {
        maxDerivErr = Math.max(maxDerivErr, Math.abs(pu[d] - puFD[d]), Math.abs(pv[d] - pvFD[d]));
      }
      if (bohemianD(u, v) > 0.05) {
        const ca = bohemianCurvature(a, r, u, v);
        const fd = bohemianCurvatureFD(a, r, u, v, h);
        maxCurvErr = Math.max(maxCurvErr,
          Math.abs(ca.H - fd.H) / Math.max(1e-6, Math.abs(ca.H)),
          Math.abs(ca.K - fd.K) / Math.max(1e-6, Math.abs(ca.K)));
      }
      maxCircle = Math.max(maxCircle, bohemianCircleResidual(a, r, u, v));
      maxImplicit = Math.max(maxImplicit, bohemianImplicitResidual(a, r, bohemianPoint(a, r, u, v)));
      maxGrad = Math.max(maxGrad, bohemianGradNormalResidual(a, r, u, v));
      maxSym = Math.max(maxSym, bohemianSymmetryResidual(a, r, u, v));
      maxSelfInt = Math.max(maxSelfInt, bohemianSelfIntersectionResidual(a, r, u, v));
    }
  }
  for (const [su, sv] of bohemianSingularParams()) {
    maxCircle = Math.max(maxCircle, bohemianCircleResidual(a, r, su, sv));
    maxImplicit = Math.max(maxImplicit, bohemianImplicitResidual(a, r, bohemianPoint(a, r, su, sv)));
    maxGrad = Math.max(maxGrad, bohemianGradNormalResidual(a, r, su, sv));
  }
  const areaQuad = bohemianAreaRichardson(a, r, BOHEMIAN_QUAD_LO, BOHEMIAN_QUAD_HI);
  const areaAnalytic = bohemianAreaAnalyticInner(a, r);
  const areaDiff = Math.abs(areaQuad.richardson - areaAnalytic) / Math.max(1e-9, areaAnalytic);
  if (!(maxDerivErr < BOHEMIAN_DERIV_TOL && maxCurvErr < BOHEMIAN_CURV_TOL
    && maxCircle < BOHEMIAN_CIRCLE_TOL && maxImplicit < BOHEMIAN_IMPLICIT_TOL
    && maxGrad < BOHEMIAN_GRAD_TOL && maxSym < BOHEMIAN_CIRCLE_TOL
    && maxSelfInt < BOHEMIAN_GRAD_TOL && areaDiff < BOHEMIAN_AREA_TOL)) {
    return { ok: false, error: '波希米亚穹顶不变量自检失败' };
  }

  return {
    ok: true, a, r, uLines, vLines, steps,
    frameU: ((frameU % TAU) + TAU) % TAU, frameV: ((frameV % TAU) + TAU) % TAU, frameScale,
    mode, axis, center,
    area: areaQuad.richardson, areaAnalytic, areaDiff,
    maxDerivErr, maxCurvErr, maxCircle, maxImplicit, maxGrad, maxSym, maxSelfInt,
    extent: Math.max(a + r, 0.5),
    selfX: Math.sqrt(Math.max(0, a * a - r * r)),
  };
}

/** 命令执行器入口：纯几何解 + 图元产出；失败整条原子拒绝、零副作用 */
export function resolveBohemian3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'circleColor', 'axisColor', 'frameColor', 'singularColor',
    'pointColor', 'labelColor', 'symmetryColor', 'accentColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = bohemianGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? BOHEMIAN_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < BOHEMIAN_VERTEX_SIZE_MIN || vertexSize > BOHEMIAN_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${BOHEMIAN_VERTEX_SIZE_MIN}~${BOHEMIAN_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? BOHEMIAN_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };

  const modeDefaults = {
    asSurface: geo.mode === 'both' || geo.mode === 'surface',
    asCircles: geo.mode !== 'surface',
    asSingular: geo.mode !== 'surface',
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

  const prefix = cmd0.id === undefined ? 'bohemiandome3d' : cmd0.id;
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

  const pal = BOHEMIAN_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const circleColor = color(cmd0.circleColor !== undefined ? cmd0.circleColor : colors[1], pal[1]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[2], pal[2]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[3], pal[3]);
  const singularColor = color(cmd0.singularColor !== undefined ? cmd0.singularColor : colors[4], pal[4]);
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
  const { a, r, uLines, vLines, steps, frameU, frameV, frameScale, extent } = geo;
  const W = (p) => r4Vec(localToWorld(geo.axis, geo.center, p[0], p[1], p[2]));
  const P = (u, v) => W(bohemianPoint(a, r, u, v));
  const addCurve = (idPrefix, fn, n, col) => {
    let prev = fn(0);
    for (let j = 1; j <= n; j++) {
      const cur = fn(j / n);
      items.push(mkLine(nextId(`${idPrefix}_${j}`), prev, cur, col));
      prev = cur;
    }
  };

  // 两族圆网：固定 u 为半径 r 的动圆（法向 e_x），固定 v 为半径 a 的水平圆（法向 e_z）
  if (flags.asSurface) {
    for (let j = 0; j < uLines; j++) {
      const u = (TAU * j) / uLines;
      addCurve(`${stem}_cu${j}`, (t) => P(u, TAU * t), steps, surfaceColor);
    }
    for (let j = 0; j < vLines; j++) {
      const v = (TAU * j) / vLines;
      addCurve(`${stem}_cv${j}`, (t) => P(TAU * t, v), steps, circleColor);
    }
  }

  // 4 条主圆（u=0,π 与 v=±π/2）与 y=0 自交双曲线 x²−z²=a²−r² 两分支
  if (flags.asCircles) {
    for (const [k, u] of [0, Math.PI].entries()) {
      addCurve(`${stem}_mu${k}`, (t) => P(u, TAU * t), steps, accentColor);
    }
    for (const [k, v] of [Math.PI / 2, -Math.PI / 2].entries()) {
      addCurve(`${stem}_mv${k}`, (t) => P(TAU * t, v), steps, symmetryColor);
    }
    for (const sign of [1, -1]) {
      addCurve(`${stem}_si${sign > 0 ? 'p' : 'n'}`, (t) => {
        const z = -r + 2 * r * t;
        return W([sign * Math.sqrt(Math.max(0, a * a - r * r + z * z)), 0, z]);
      }, steps, singularColor);
    }
  }

  // 4 个参数奇点 (±a,0,±r) 的 y=0 平面方框与两顶点 (±√(a²−r²),0,0)
  if (flags.asSingular) {
    const sp = bohemianSingularPoints(a, r);
    items.push(mkLine(nextId(`${stem}_sb1`), W(sp[0]), W(sp[2]), singularColor));
    items.push(mkLine(nextId(`${stem}_sb2`), W(sp[2]), W(sp[3]), singularColor));
    items.push(mkLine(nextId(`${stem}_sb3`), W(sp[3]), W(sp[1]), singularColor));
    items.push(mkLine(nextId(`${stem}_sb4`), W(sp[1]), W(sp[0]), singularColor));
    items.push(mkLine(nextId(`${stem}_sv`), W([-geo.selfX, 0, 0]), W([geo.selfX, 0, 0]), accentColor));
  }

  // 局部坐标轴
  const axisLen = Math.min(2.5 * extent, 10);
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`), W([0, 0, 0]), W([axisLen, 0, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, 0, 0]), W([0, axisLen, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, 0]), W([0, 0, axisLen]), axisColor));
  }

  // 非正交活动标架：P_u / P_v / N₀ 经 Gram–Schmidt 正交化
  if (flags.asFrame) {
    const pu = bohemianPartialU(a, r, frameU);
    const pv = bohemianPartialV(a, r, frameV);
    const nRaw = bohemianNormalRaw(a, r, frameU, frameV);
    const e1 = mul3(pu, 1 / (norm3(pu) || 1));
    const orth = sub3(pv, mul3(e1, dot3(pv, e1)));
    const e2 = mul3(orth, 1 / (norm3(orth) || 1));
    const e3 = mul3(nRaw, 1 / (norm3(nRaw) || 1));
    const base = bohemianPoint(a, r, frameU, frameV);
    const s = frameScale * Math.max(extent, 0.5);
    items.push(mkLine(nextId(`${stem}_fe1`), W(base), W(add3(base, mul3(e1, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fe2`), W(base), W(add3(base, mul3(e2, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fe3`), W(base), W(add3(base, mul3(e3, s))), frameColor));
  }

  // 特征点：原点、两族圆心、基点、4 个奇点、自交双曲线两顶点
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_pO`), W([0, 0, 0]), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pCu`), W(bohemianCenterU(a, r, frameU)), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pCv`), W(bohemianCenterV(a, r, frameV)), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pF`), W(bohemianPoint(a, r, frameU, frameV)), pointColor, vertexSize));
    bohemianSingularPoints(a, r).forEach((q, k) => items.push(mkPoint(nextId(`${stem}_pS${k}`), W(q), singularColor, vertexSize)));
    items.push(mkPoint(nextId(`${stem}_pVp`), W([geo.selfX, 0, 0]), accentColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pVn`), W([-geo.selfX, 0, 0]), accentColor, vertexSize));
  }

  // 标注与读数
  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lU`), `动圆 u=const：圆心 (a·cos u, a·sin u, 0)，法向 e_x，半径 r=${r4(r)}`, W([lift, lift, r + lift])));
    items.push(mkLabel(nextId(`${stem}_lV`), `水平圆 v=const：圆心 (0, r·cos v, r·sin v)，法向 e_z，半径 a=${r4(a)}`, W([0, -a - lift, -r - lift])));
    items.push(mkLabel(nextId(`${stem}_lS`), '4 个奇点 (±a,0,±r)；y=0 自交双曲线 x²−z²=a²−r²，其上 H=0，∇F=0', W([geo.selfX + lift, -lift, lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `波希米亚穹顶 a=${r4(a)} r=${r4(r)}（a−r≥${BOHEMIAN_AR_GAP_MIN}）；P(u,v)=(a·cos u, a·sin u+r·cos v, r·sin v)`,
      `四次隐式 (y²+z²−x²+a²−r²)² − 4y²(a²−x²) = 0；∇F = 8y·(P_u×P_v)`,
      '两族坐标曲线均为圆但非正交网：F=−a·r·cos u·sin v；D²=1−cos²u·sin²v=(EG−F²)/(a²r²)',
      `e=−a·cos v/D、f≡0、g=−r·sin u/D ⇒ H=−y/(2ar·D³)、K=sin u·cos v/(ar·D⁴)`,
      `三坐标面镜像对称；自交双曲线 y=0、x²−z²=${r4(a * a - r * r)}，顶点 (±${r4(geo.selfX)},0,0)`,
      `隐式残差 ${geo.maxImplicit.toExponential(2)}  梯度法向残差 ${geo.maxGrad.toExponential(2)}  两族圆残差 ${geo.maxCircle.toExponential(2)}`,
      `解析/差分导残差 ${geo.maxDerivErr.toExponential(2)}  曲率差分残差 ${geo.maxCurvErr.toExponential(2)}  面积≈${r4(geo.area)}`,
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], W([0, -0.12 * a, (n + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      a, r, uLines, vLines, steps,
      frameU: geo.frameU, frameV: geo.frameV, axis: geo.axis, mode: geo.mode,
      itemCount: items.length, area: geo.area, areaAnalytic: geo.areaAnalytic, areaDiff: geo.areaDiff,
      maxDerivErr: geo.maxDerivErr, maxCurvErr: geo.maxCurvErr, maxCircle: geo.maxCircle,
      maxImplicit: geo.maxImplicit, maxGrad: geo.maxGrad, maxSym: geo.maxSym, maxSelfInt: geo.maxSelfInt,
      selfX: geo.selfX, extent: geo.extent,
    },
  };
}
