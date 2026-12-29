/**
 * 立体画板「Dupin 圆纹曲面 / Dupin cyclide」（dupincyclide3d · D129 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（标准无自交环面关于内孔中一点作球面反演，得到 Dupin 圆纹曲面）：
 *   基础环面 T(u,v) = ((R+r cos v)cos u, (R+r cos v)sin u, r sin v)，R>r>0；
 *   反演中心 Q=(q,0,0)，0≤q<R−r（保证 Q 不在环面上且环面不经反演球奇点），反演半径 k>0：
 *     Inv(X) = Q + k²(X−Q)/|X−Q|²,   C(u,v) = Inv(T(u,v))。
 *   Inv 为对合（Inv∘Inv=id），故 C 的每一点反算回环面：((√(x'²+y'²)−R)²+z'²−r²)=0。
 *
 *   核心结构不变式（全部纳入纯函数原子校验）：
 *     1. 反演保角：C_u·C_v ≡ 0（两族坐标曲线正交，且环面无脐点 ⇒ 曲面处处 κ₁≠κ₂，
 *        由 Dupin 定理两族坐标曲线即主曲率线）；
 *     2. 两族曲率线全为圆弧：环面 u=const 经线圆、v=const 纬线圆均不过 Q，
 *        球面反演把圆映为圆，三点定圆 + 全点共圆/共面残差原子校验；
 *     3. 四次隐式方程：令 Y=X−Q=(x−q,y,z)、s=|Y|²，则
 *        [ (q²+R²−r²)s + 2k²q(x−q) + k⁴ ]²
 *          = 4R² [ (q²s + 2k²q(x−q) + k⁴)s − k⁴z² ]；
 *     4. 面积两级中点积分与保角积分一致：
 *        |C_u×C_v| = [k⁴/|T−Q|⁴]·r(R+r cos v)，A = ∫∫ |C_u×C_v| du dv；
 *     5. 镜像对称：C(u,−v)=(x,y,−z)、C(−u,v)=(x,−y,z)，且处处无脐点
 *        （环面 |κ_u−κ_v| = R/[r(R+r cos v)] > 0，保角变换保持主曲率差零点）。
 *   与 torus3d（未反演的标准环面）、villarceau3d（环面斜截圆）、
 *   torusgeodesic3d / toruslink3d 及 2D 圆/圆锥曲线严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

export const DUPIN_R_DEFAULT = 2;
export const DUPIN_R_MIN = 0.6;
export const DUPIN_R_MAX = 5;
export const DUPIN_R_TUBE_DEFAULT = 0.7;
export const DUPIN_R_TUBE_MIN = 0.1;
export const DUPIN_R_TUBE_MAX = 2;
export const DUPIN_Q_DEFAULT = 0.6;
export const DUPIN_Q_MIN = 0;
export const DUPIN_Q_GAP = 0.05;
export const DUPIN_K_DEFAULT = 1.6;
export const DUPIN_K_MIN = 0.3;
export const DUPIN_K_MAX = 5;
export const DUPIN_U_LINES_DEFAULT = 10;
export const DUPIN_U_LINES_MIN = 3;
export const DUPIN_U_LINES_MAX = 30;
export const DUPIN_V_LINES_DEFAULT = 8;
export const DUPIN_V_LINES_MIN = 3;
export const DUPIN_V_LINES_MAX = 24;
export const DUPIN_U_STEPS_DEFAULT = 36;
export const DUPIN_U_STEPS_MIN = 8;
export const DUPIN_U_STEPS_MAX = 96;
export const DUPIN_V_STEPS_DEFAULT = 36;
export const DUPIN_V_STEPS_MIN = 8;
export const DUPIN_V_STEPS_MAX = 96;
export const DUPIN_FRAME_U_DEFAULT = 0.7;
export const DUPIN_FRAME_V_DEFAULT = 0.9;
export const DUPIN_FRAME_SCALE_DEFAULT = 0.35;
export const DUPIN_FRAME_SCALE_MIN = 0.1;
export const DUPIN_FRAME_SCALE_MAX = 2;
export const DUPIN_QUAD_LO = 64;
export const DUPIN_QUAD_HI = 128;
export const DUPIN_CIRCLE_SAMPLES = 48;
export const DUPIN_DIFF_H = 1e-4;
export const DUPIN_DERIV_TOL = 3e-4;
export const DUPIN_CURV_TOL = 2e-2;
export const DUPIN_ORTHO_TOL = 1e-8;
export const DUPIN_CIRCLE_TOL = 1e-7;
export const DUPIN_QUARTIC_TOL = 1e-8;
export const DUPIN_INVOL_TOL = 1e-8;
export const DUPIN_SYMM_TOL = 1e-9;
export const DUPIN_UMBILIC_MIN = 1e-3;
export const DUPIN_AREA_TOL = 1e-5;
export const DUPIN_MODE_DEFAULT = 'both';
export const DUPIN_MODES = Object.freeze(['both', 'surface', 'curvature', 'inversion']);
export const DUPIN_AXES = Object.freeze(['x', 'y', 'z']);
export const DUPIN_VERTEX_SIZE_DEFAULT = 0.09;
export const DUPIN_VERTEX_SIZE_MIN = 0.01;
export const DUPIN_VERTEX_SIZE_MAX = 1;
export const DUPIN_LABEL_LIFT_DEFAULT = 0.15;
export const DUPIN_COLORS = Object.freeze([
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
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const wrap01 = (x) => {
  let t = x % TAU;
  if (t < 0) t += TAU;
  return t;
};

/** 局部坐标 (x,y,z) 依轴映射到世界坐标（反演中心 Q 位于局部 x 轴上） */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/** 基础环面 T(u,v) 及其解析一、二阶偏导 */
export function torusPoint(R, tube, u, v) {
  const rho = R + tube * Math.cos(v);
  return [rho * Math.cos(u), rho * Math.sin(u), tube * Math.sin(v)];
}
export function torusPartialU(R, tube, u, v) {
  const rho = R + tube * Math.cos(v);
  return [-rho * Math.sin(u), rho * Math.cos(u), 0];
}
export function torusPartialV(R, tube, u, v) {
  return [-tube * Math.sin(v) * Math.cos(u), -tube * Math.sin(v) * Math.sin(u), tube * Math.cos(v)];
}
export function torusPartialUU(R, tube, u, v) {
  const rho = R + tube * Math.cos(v);
  return [-rho * Math.cos(u), -rho * Math.sin(u), 0];
}
export function torusPartialUV(R, tube, u, v) {
  return [tube * Math.sin(v) * Math.sin(u), -tube * Math.sin(v) * Math.cos(u), 0];
}
export function torusPartialVV(R, tube, u, v) {
  return [-tube * Math.cos(v) * Math.cos(u), -tube * Math.cos(v) * Math.sin(u), -tube * Math.sin(v)];
}

/** 球面反演 Inv(X) = Q + k²(X−Q)/|X−Q|²，Q=(q,0,0) */
export function invertPoint(q, k, p) {
  const w = [p[0] - q, p[1], p[2]];
  const d2 = dot3(w, w);
  const f = (k * k) / d2;
  return [q + f * w[0], f * w[1], f * w[2]];
}

/** Dupin 圆纹曲面参数化 C(u,v) = Inv(T(u,v)) */
export function cyclidePoint(R, tube, q, k, u, v) {
  return invertPoint(q, k, torusPoint(R, tube, u, v));
}

/** 反演链式法则：由基础环面 T 及其偏导给出 C 的解析一、二阶偏导 */
export function cyclidePartialChain(q, k, T, Tu, Tv, Tuu, Tuv, Tvv) {
  const W = [T[0] - q, T[1], T[2]];
  const D = dot3(W, W);
  const Du = 2 * dot3(W, Tu);
  const Dv = 2 * dot3(W, Tv);
  const Duu = 2 * (dot3(Tu, Tu) + dot3(W, Tuu));
  const Dvv = 2 * (dot3(Tv, Tv) + dot3(W, Tvv));
  const Duv = 2 * (dot3(Tu, Tv) + dot3(W, Tuv));
  const kk = k * k;
  const Cu = mul3(sub3(mul3(Tu, D), mul3(W, Du)), kk / (D * D));
  const Cv = mul3(sub3(mul3(Tv, D), mul3(W, Dv)), kk / (D * D));
  const Cuu = mul3(
    add3(sub3(mul3(Tuu, D), add3(mul3(Tu, 2 * Du), mul3(W, Duu))), mul3(W, (2 * Du * Du) / D)),
    kk / (D * D),
  );
  const Cvv = mul3(
    add3(sub3(mul3(Tvv, D), add3(mul3(Tv, 2 * Dv), mul3(W, Dvv))), mul3(W, (2 * Dv * Dv) / D)),
    kk / (D * D),
  );
  const Cuv = mul3(
    add3(sub3(mul3(Tuv, D), add3(add3(mul3(Tu, Dv), mul3(Tv, Du)), mul3(W, Duv))), mul3(W, (2 * Du * Dv) / D)),
    kk / (D * D),
  );
  return { Cu, Cv, Cuu, Cuv, Cvv };
}

export function cyclideDerivatives(R, tube, q, k, u, v) {
  return cyclidePartialChain(q, k,
    torusPoint(R, tube, u, v),
    torusPartialU(R, tube, u, v), torusPartialV(R, tube, u, v),
    torusPartialUU(R, tube, u, v), torusPartialUV(R, tube, u, v), torusPartialVV(R, tube, u, v));
}
export function cyclidePartialU(R, tube, q, k, u, v) { return cyclideDerivatives(R, tube, q, k, u, v).Cu; }
export function cyclidePartialV(R, tube, q, k, u, v) { return cyclideDerivatives(R, tube, q, k, u, v).Cv; }

/** 中心差分一阶导（独立核对解析链式导数） */
export function cyclidePartialUFD(R, tube, q, k, u, v, h = DUPIN_DIFF_H) {
  return mul3(sub3(cyclidePoint(R, tube, q, k, u + h, v), cyclidePoint(R, tube, q, k, u - h, v)), 1 / (2 * h));
}
export function cyclidePartialVFD(R, tube, q, k, u, v, h = DUPIN_DIFF_H) {
  return mul3(sub3(cyclidePoint(R, tube, q, k, u, v + h), cyclidePoint(R, tube, q, k, u, v - h)), 1 / (2 * h));
}

/** 第一、第二基本形式与高斯曲率、平均曲率（反演保角 ⇒ F≡0） */
export function cyclideFirstForm(R, tube, q, k, u, v) {
  const { Cu, Cv } = cyclideDerivatives(R, tube, q, k, u, v);
  return { E: dot3(Cu, Cu), F: dot3(Cu, Cv), G: dot3(Cv, Cv) };
}
export function cyclideNormal(R, tube, q, k, u, v) {
  const { Cu, Cv } = cyclideDerivatives(R, tube, q, k, u, v);
  const n = cross3(Cu, Cv);
  const len = norm3(n);
  return len > 0 ? mul3(n, 1 / len) : [0, 0, 1];
}
export function cyclideSecondForm(R, tube, q, k, u, v) {
  const { Cuu, Cuv, Cvv } = cyclideDerivatives(R, tube, q, k, u, v);
  const n = cyclideNormal(R, tube, q, k, u, v);
  return { L: dot3(Cuu, n), M: dot3(Cuv, n), N: dot3(Cvv, n) };
}
export function cyclideCurvature(R, tube, q, k, u, v) {
  const { E, F, G } = cyclideFirstForm(R, tube, q, k, u, v);
  const { L, M, N } = cyclideSecondForm(R, tube, q, k, u, v);
  const den = 2 * (E * G - F * F);
  const H = (E * N - 2 * F * M + G * L) / den;
  const K = (L * N - M * M) / (E * G - F * F);
  return { H, K, k1: H + Math.sqrt(Math.max(0, H * H - K)), k2: H - Math.sqrt(Math.max(0, H * H - K)) };
}
/** 纯中心差分独立曲率（不复用任何解析导数） */
export function cyclideCurvatureFD(R, tube, q, k, u, v, h = DUPIN_DIFF_H) {
  const p = (a, b) => cyclidePoint(R, tube, q, k, a, b);
  const Cu = mul3(sub3(p(u + h, v), p(u - h, v)), 1 / (2 * h));
  const Cv = mul3(sub3(p(u, v + h), p(u, v - h)), 1 / (2 * h));
  const Cuu = mul3(add3(sub3(p(u + h, v), mul3(p(u, v), 2)), p(u - h, v)), 1 / (h * h));
  const Cvv = mul3(add3(sub3(p(u, v + h), mul3(p(u, v), 2)), p(u, v - h)), 1 / (h * h));
  const Cuv = mul3(
    sub3(sub3(p(u + h, v + h), p(u + h, v - h)), sub3(p(u - h, v + h), p(u - h, v - h))),
    1 / (4 * h * h),
  );
  const n = cross3(Cu, Cv);
  const len = norm3(n);
  if (len === 0) return { H: NaN, K: NaN };
  const nn = mul3(n, 1 / len);
  const E = dot3(Cu, Cu), F = dot3(Cu, Cv), G = dot3(Cv, Cv);
  const L = dot3(Cuu, nn), M = dot3(Cuv, nn), N = dot3(Cvv, nn);
  const den = 2 * (E * G - F * F);
  const H = (E * N - 2 * F * M + G * L) / den;
  const K = (L * N - M * M) / (E * G - F * F);
  return { H, K };
}

/** 保角正交残差 |C_u·C_v|/(|C_u||C_v|)（理论 0） */
export function cyclideOrthogonality(R, tube, q, k, u, v) {
  const { Cu, Cv } = cyclideDerivatives(R, tube, q, k, u, v);
  return Math.abs(dot3(Cu, Cv)) / (norm3(Cu) * norm3(Cv));
}
/** 反演对合自洽：Inv(C(u,v)) 必须落在基础环面上 */
export function cyclideInvolutiveResidual(R, tube, q, k, u, v) {
  const T = invertPoint(q, k, cyclidePoint(R, tube, q, k, u, v));
  return Math.abs((Math.hypot(T[0], T[1]) - R) ** 2 + T[2] ** 2 - tube ** 2);
}
/** 四次隐式方程归一化残差（Dupin cyclide 四次代数曲面归属） */
export function cyclideImplicitResidual(R, tube, q, k, p) {
  const Y = [p[0] - q, p[1], p[2]];
  const s = dot3(Y, Y);
  const lin = q * q * s + 2 * k * k * q * Y[0] + k ** 4;
  const A = (lin + (R * R - tube * tube) * s) ** 2;
  const B = 4 * R * R * (lin * s - k ** 4 * Y[2] ** 2);
  return Math.abs(A - B) / (1 + Math.abs(A) + Math.abs(B));
}
/** 镜像对称残差：z→−z 与 y→−y */
export function cyclideSymmetryResidual(R, tube, q, k, u, v) {
  const p = cyclidePoint(R, tube, q, k, u, v);
  const mz = cyclidePoint(R, tube, q, k, u, -v);
  const my = cyclidePoint(R, tube, q, k, -u, v);
  return Math.max(
    norm3([mz[0] - p[0], mz[1] - p[1], mz[2] + p[2]]),
    norm3([my[0] - p[0], my[1] + p[1], my[2] - p[2]]),
  );
}
/** 主曲率差 |κ₁−κ₂|（理论处处 > 0，无脐点） */
export function cyclideUmbilicGap(R, tube, q, k, u, v) {
  const c = cyclideCurvature(R, tube, q, k, u, v);
  return Math.abs(c.k1 - c.k2);
}

/** 三点定圆检验：family='u' 固定 u 沿 v 扫描；family='v' 固定 v 沿 u 扫描 */
export function cyclideCircleFit(R, tube, q, k, fixed, family, steps = DUPIN_CIRCLE_SAMPLES) {
  const pts = [];
  for (let j = 0; j <= steps; j++) {
    const t = (TAU * j) / steps;
    pts.push(family === 'u'
      ? cyclidePoint(R, tube, q, k, fixed, t)
      : cyclidePoint(R, tube, q, k, t, fixed));
  }
  const p1 = pts[0];
  const p2 = pts[Math.floor(pts.length / 3)];
  const p3 = pts[Math.floor((2 * pts.length) / 3)];
  const e1 = sub3(p2, p1), e2 = sub3(p3, p1);
  const a11 = dot3(e1, e1), a12 = dot3(e1, e2), a22 = dot3(e2, e2);
  const det = a11 * a22 - a12 * a12;
  if (!(det > 1e-24)) return { ok: false, error: '三点共线，无法定圆' };
  const b1 = a11 / 2, b2 = a22 / 2;
  const alpha = (b1 * a22 - b2 * a12) / det;
  const beta = (a11 * b2 - a12 * b1) / det;
  const center = add3(p1, add3(mul3(e1, alpha), mul3(e2, beta)));
  const radius = norm3(sub3(center, p1));
  if (!(radius > 1e-12)) return { ok: false, error: '退化圆' };
  const n = cross3(e1, e2);
  const nLen = norm3(n);
  const nn = mul3(n, 1 / nLen);
  let radialErr = 0, planeErr = 0;
  for (const p of pts) {
    const v = sub3(p, center);
    radialErr = Math.max(radialErr, Math.abs(norm3(v) - radius));
    planeErr = Math.max(planeErr, Math.abs(dot3(v, nn)));
  }
  return {
    ok: true, center, radius,
    relativeError: radialErr / radius,
    planeError: planeErr / radius,
  };
}

/** 直接 |C_u×C_v| 两级中点积分 + Richardson */
export function cyclideAreaQuadrature(R, tube, q, k, n = DUPIN_QUAD_LO) {
  let sum = 0;
  const h = TAU / n;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * h;
    for (let j = 0; j < n; j++) {
      const v = (j + 0.5) * h;
      const { Cu, Cv } = cyclideDerivatives(R, tube, q, k, u, v);
      sum += norm3(cross3(Cu, Cv));
    }
  }
  return sum * h * h;
}
export function cyclideAreaRichardson(R, tube, q, k, lo = DUPIN_QUAD_LO, hi = DUPIN_QUAD_HI) {
  const aLo = cyclideAreaQuadrature(R, tube, q, k, lo);
  const aHi = cyclideAreaQuadrature(R, tube, q, k, hi);
  return { lo: aLo, hi: aHi, richardson: (4 * aHi - aLo) / 3, diff: Math.abs(aHi - aLo) };
}
/** 独立保角口径：|C_u×C_v| = k⁴/(|T−Q|⁴)·r(R+r cos v) */
export function cyclideAreaConformal(R, tube, q, k, n = DUPIN_QUAD_LO) {
  let sum = 0;
  const h = TAU / n;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * h;
    for (let j = 0; j < n; j++) {
      const v = (j + 0.5) * h;
      const T = torusPoint(R, tube, u, v);
      const W = [T[0] - q, T[1], T[2]];
      const d2 = dot3(W, W);
      sum += ((k * k * k * k) / (d2 * d2)) * tube * (R + tube * Math.cos(v));
    }
  }
  return sum * h * h;
}

/** 纯几何解 + 原子不变量自检；任一失败整条拒绝、零副作用 */
export function cyclideGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const R = num(cmd.R === undefined ? DUPIN_R_DEFAULT : cmd.R);
  if (R === null || R < DUPIN_R_MIN || R > DUPIN_R_MAX) return { ok: false, error: `R 需为 ${DUPIN_R_MIN}~${DUPIN_R_MAX}` };
  const tube = num(cmd.tube === undefined ? DUPIN_R_TUBE_DEFAULT : cmd.tube);
  if (tube === null || tube < DUPIN_R_TUBE_MIN || tube > DUPIN_R_TUBE_MAX) {
    return { ok: false, error: `tube 需为 ${DUPIN_R_TUBE_MIN}~${DUPIN_R_TUBE_MAX}` };
  }
  const qMax = R - tube - DUPIN_Q_GAP;
  if (qMax <= DUPIN_Q_MIN) return { ok: false, error: '需满足 R−tube > 0.05 以容纳反演中心' };
  let q;
  if (cmd.q === undefined) {
    q = Math.min(DUPIN_Q_DEFAULT, Math.max(DUPIN_Q_MIN, qMax * 0.5));
  } else {
    q = num(cmd.q);
    if (q === null || q < DUPIN_Q_MIN || q > qMax) {
      return { ok: false, error: `q 需为 ${DUPIN_Q_MIN}~${r4(qMax)}（须避开环面）` };
    }
  }
  const k = num(cmd.k === undefined ? DUPIN_K_DEFAULT : cmd.k);
  if (k === null || k < DUPIN_K_MIN || k > DUPIN_K_MAX) return { ok: false, error: `k 需为 ${DUPIN_K_MIN}~${DUPIN_K_MAX}` };
  const uLines = num(cmd.uLines === undefined ? DUPIN_U_LINES_DEFAULT : cmd.uLines);
  if (uLines === null || !Number.isInteger(uLines) || uLines < DUPIN_U_LINES_MIN || uLines > DUPIN_U_LINES_MAX) {
    return { ok: false, error: `uLines 需为 ${DUPIN_U_LINES_MIN}~${DUPIN_U_LINES_MAX} 整数` };
  }
  const vLines = num(cmd.vLines === undefined ? DUPIN_V_LINES_DEFAULT : cmd.vLines);
  if (vLines === null || !Number.isInteger(vLines) || vLines < DUPIN_V_LINES_MIN || vLines > DUPIN_V_LINES_MAX) {
    return { ok: false, error: `vLines 需为 ${DUPIN_V_LINES_MIN}~${DUPIN_V_LINES_MAX} 整数` };
  }
  const uSteps = num(cmd.uSteps === undefined ? DUPIN_U_STEPS_DEFAULT : cmd.uSteps);
  if (uSteps === null || !Number.isInteger(uSteps) || uSteps < DUPIN_U_STEPS_MIN || uSteps > DUPIN_U_STEPS_MAX) {
    return { ok: false, error: `uSteps 需为 ${DUPIN_U_STEPS_MIN}~${DUPIN_U_STEPS_MAX} 整数` };
  }
  const vSteps = num(cmd.vSteps === undefined ? DUPIN_V_STEPS_DEFAULT : cmd.vSteps);
  if (vSteps === null || !Number.isInteger(vSteps) || vSteps < DUPIN_V_STEPS_MIN || vSteps > DUPIN_V_STEPS_MAX) {
    return { ok: false, error: `vSteps 需为 ${DUPIN_V_STEPS_MIN}~${DUPIN_V_STEPS_MAX} 整数` };
  }
  const frameU = num(cmd.frameU === undefined ? DUPIN_FRAME_U_DEFAULT : cmd.frameU);
  const frameV = num(cmd.frameV === undefined ? DUPIN_FRAME_V_DEFAULT : cmd.frameV);
  if (frameU === null || frameV === null) return { ok: false, error: 'frameU/frameV 必须是数字' };
  const frameScale = num(cmd.frameScale === undefined ? DUPIN_FRAME_SCALE_DEFAULT : cmd.frameScale);
  if (frameScale === null || frameScale < DUPIN_FRAME_SCALE_MIN || frameScale > DUPIN_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${DUPIN_FRAME_SCALE_MIN}~${DUPIN_FRAME_SCALE_MAX}` };
  }
  const mode = cmd.mode === undefined ? DUPIN_MODE_DEFAULT : cmd.mode;
  if (!DUPIN_MODES.includes(mode)) return { ok: false, error: `mode 需为 ${DUPIN_MODES.join('/')}` };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!DUPIN_AXES.includes(axis)) return { ok: false, error: `axis 需为 ${DUPIN_AXES.join('/')}` };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  // 7×7 原子不变量抽样：解析导数、曲率、保角正交、四次隐式、反演自反、镜像对称、无脐点
  let maxDerivErr = 0, maxCurvErr = 0, maxOrtho = 0, maxQuartic = 0, maxInvol = 0, maxSymm = 0;
  let minUmbilicGap = Infinity;
  const h = DUPIN_DIFF_H;
  for (let i = 0; i < 7; i++) {
    const v = (TAU * i) / 7 + 0.07;
    for (let j = 0; j < 7; j++) {
      const u = (TAU * j) / 7 + 0.13;
      const pu = cyclidePartialU(R, tube, q, k, u, v);
      const pv = cyclidePartialV(R, tube, q, k, u, v);
      const puFD = cyclidePartialUFD(R, tube, q, k, u, v, h);
      const pvFD = cyclidePartialVFD(R, tube, q, k, u, v, h);
      for (let c = 0; c < 3; c++) {
        maxDerivErr = Math.max(maxDerivErr, Math.abs(pu[c] - puFD[c]), Math.abs(pv[c] - pvFD[c]));
      }
      const ca = cyclideCurvature(R, tube, q, k, u, v);
      const fd = cyclideCurvatureFD(R, tube, q, k, u, v, h);
      maxCurvErr = Math.max(maxCurvErr,
        Math.abs(ca.H - fd.H) / Math.max(1e-6, Math.abs(ca.H)),
        Math.abs(ca.K - fd.K) / Math.max(1e-6, Math.abs(ca.K)));
      maxOrtho = Math.max(maxOrtho, cyclideOrthogonality(R, tube, q, k, u, v));
      maxInvol = Math.max(maxInvol, cyclideInvolutiveResidual(R, tube, q, k, u, v));
      maxQuartic = Math.max(maxQuartic, cyclideImplicitResidual(R, tube, q, k, cyclidePoint(R, tube, q, k, u, v)));
      maxSymm = Math.max(maxSymm, cyclideSymmetryResidual(R, tube, q, k, u, v));
      minUmbilicGap = Math.min(minUmbilicGap, cyclideUmbilicGap(R, tube, q, k, u, v));
    }
  }
  // 两族曲率线共圆校验（各 5 条）
  let maxCircle = 0;
  for (let j = 0; j < 5; j++) {
    const fittedU = cyclideCircleFit(R, tube, q, k, (TAU * j) / 5 + 0.19, 'u', DUPIN_CIRCLE_SAMPLES);
    const fittedV = cyclideCircleFit(R, tube, q, k, (TAU * j) / 5 + 0.11, 'v', DUPIN_CIRCLE_SAMPLES);
    if (!fittedU.ok || !fittedV.ok) return { ok: false, error: '曲率线圆拟合退化' };
    maxCircle = Math.max(maxCircle, fittedU.relativeError, fittedU.planeError,
      fittedV.relativeError, fittedV.planeError);
  }
  const areaQuad = cyclideAreaRichardson(R, tube, q, k, DUPIN_QUAD_LO, DUPIN_QUAD_HI);
  const areaConfLo = cyclideAreaConformal(R, tube, q, k, DUPIN_QUAD_LO);
  const areaConfHi = cyclideAreaConformal(R, tube, q, k, DUPIN_QUAD_HI);
  const areaConf = (4 * areaConfHi - areaConfLo) / 3;
  const areaDiff = Math.abs(areaQuad.richardson - areaConf) / Math.max(1e-9, areaConf);
  if (!(maxDerivErr < DUPIN_DERIV_TOL && maxCurvErr < DUPIN_CURV_TOL && maxOrtho < DUPIN_ORTHO_TOL
    && maxCircle < DUPIN_CIRCLE_TOL && maxQuartic < DUPIN_QUARTIC_TOL && maxInvol < DUPIN_INVOL_TOL
    && maxSymm < DUPIN_SYMM_TOL && minUmbilicGap > DUPIN_UMBILIC_MIN && areaDiff < DUPIN_AREA_TOL)) {
    return { ok: false, error: 'Dupin 圆纹曲面不变量自检失败' };
  }

  // 曲面伸展半径（用于轴长与标架尺度）
  let extent = 0;
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 12; j++) {
      const p = cyclidePoint(R, tube, q, k, (TAU * i) / 12, (TAU * j) / 12);
      extent = Math.max(extent, norm3(p));
    }
  }
  return {
    ok: true, R, tube, q, k, qMax, uLines, vLines, uSteps, vSteps,
    frameU: wrap01(frameU), frameV: wrap01(frameV), frameScale, mode, axis, center,
    area: areaQuad.richardson, areaDiff,
    maxDerivErr, maxCurvErr, maxOrtho, maxCircle, maxQuartic, maxInvol, maxSymm, minUmbilicGap,
    extent: Math.max(extent, k, 0.5),
  };
}

/** 命令执行器入口：纯几何解 + 图元产出；失败整条原子拒绝、零副作用 */
export function resolveDupinCyclide3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'lineColor', 'axisColor', 'frameColor', 'inversionColor',
    'pointColor', 'labelColor', 'symmetryColor', 'accentColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = cyclideGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? DUPIN_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < DUPIN_VERTEX_SIZE_MIN || vertexSize > DUPIN_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${DUPIN_VERTEX_SIZE_MIN}~${DUPIN_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? DUPIN_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };

  const modeDefaults = {
    asSurface: geo.mode === 'both' || geo.mode === 'surface',
    asCurvature: geo.mode !== 'surface',
    asAxis: geo.mode === 'both' || geo.mode === 'curvature',
    asFrame: geo.mode === 'both' || geo.mode === 'curvature',
    asInversion: geo.mode === 'both' || geo.mode === 'inversion',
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

  const prefix = cmd0.id === undefined ? 'dupincyclide3d' : cmd0.id;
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

  const pal = DUPIN_COLORS;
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
  const inversionColor = color(cmd0.inversionColor !== undefined ? cmd0.inversionColor : colors[4], pal[4]);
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
  const { R, tube, q, k, uLines, vLines, uSteps, vSteps, frameU, frameV, frameScale, extent } = geo;
  const W = (p) => r4Vec(localToWorld(geo.axis, geo.center, p[0], p[1], p[2]));
  const S = (u, v) => W(cyclidePoint(R, tube, q, k, u, v));
  const addCurve = (idPrefix, fn, steps, col) => {
    let prev = fn(0);
    for (let j = 1; j <= steps; j++) {
      const cur = fn(j / steps);
      items.push(mkLine(nextId(`${idPrefix}_${j}`), prev, cur, col));
      prev = cur;
    }
  };

  // 两族主曲率线（反演下的圆）：v=const 纬线族 + u=const 经线族
  if (flags.asSurface) {
    for (let j = 0; j < vLines; j++) {
      const v = (TAU * j) / vLines;
      addCurve(`${stem}_v${j}`, (t) => S(TAU * t, v), uSteps, surfaceColor);
    }
    for (let j = 0; j < uLines; j++) {
      const u = (TAU * j) / uLines;
      addCurve(`${stem}_u${j}`, (t) => S(u, TAU * t), vSteps, lineColor);
    }
  }

  // 四条对称主圆（v=0、v=π 与 u=0、u=π）突出显示
  if (flags.asCurvature) {
    addCurve(`${stem}_cv0`, (t) => S(TAU * t, 0), uSteps, accentColor);
    addCurve(`${stem}_cvp`, (t) => S(TAU * t, Math.PI), uSteps, symmetryColor);
    addCurve(`${stem}_cu0`, (t) => S(0, TAU * t), vSteps, symmetryColor);
    addCurve(`${stem}_cup`, (t) => S(Math.PI, TAU * t), vSteps, accentColor);
  }

  // 反演构造：反演球在 z=0 平面的截圆 + 反演中心 Q 到对称极值点的配对射线
  const qWorld = W([q, 0, 0]);
  if (flags.asInversion) {
    addCurve(`${stem}_invBall`, (t) => W([q + k * Math.cos(TAU * t), k * Math.sin(TAU * t), 0]), uSteps, inversionColor);
    for (const [u, v] of [[0, 0], [0, Math.PI], [Math.PI, 0], [Math.PI, Math.PI]]) {
      items.push(mkLine(nextId(`${stem}_iray_${u}_${v}`), qWorld, S(u, v), inversionColor));
    }
  }

  // 局部坐标轴 x/y/z
  if (flags.asAxis) {
    const L = extent * 1.15;
    items.push(mkLine(nextId(`${stem}_ax`), W([-L, 0, 0]), W([L, 0, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, -L, 0]), W([0, L, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, -L]), W([0, 0, L]), axisColor));
  }

  // 正交活动标架 T_u, T_v, N（保角正交，在参数基点 (frameU, frameV)）
  if (flags.asFrame) {
    const { Cu, Cv } = cyclideDerivatives(R, tube, q, k, frameU, frameV);
    const lu = norm3(Cu) || 1, lv = norm3(Cv) || 1;
    const tu = mul3(Cu, 1 / lu), tv = mul3(Cv, 1 / lv);
    const nrm = cyclideNormal(R, tube, q, k, frameU, frameV);
    const base = cyclidePoint(R, tube, q, k, frameU, frameV);
    const L = k * frameScale;
    for (const [suffix, dir] of [['tu', tu], ['tv', tv], ['n', nrm]]) {
      items.push(mkLine(nextId(`${stem}_f${suffix}`), W(base), W(add3(base, mul3(dir, L))), frameColor));
    }
  }

  // 特征点：反演中心 Q、四个对称极值点、标架基点
  const specials = [
    ['in', 0, 0], ['out', 0, Math.PI], ['negIn', Math.PI, 0], ['negOut', Math.PI, Math.PI],
  ].map(([tag, u, v]) => ({ tag, p: S(u, v) }));
  const basePt = S(frameU, frameV);
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_Q`), qWorld, inversionColor, vertexSize * 1.3));
    for (const sp of specials) items.push(mkPoint(nextId(`${stem}_P${sp.tag}`), sp.p, pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_F`), basePt, frameColor, vertexSize));
  }

  // 标注与读数
  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lQ`), '反演中心 Q', [qWorld[0] + lift, qWorld[1] + lift, qWorld[2] + lift]));
    for (const sp of specials) {
      items.push(mkLabel(nextId(`${stem}_l${sp.tag}`), `C(${sp.tag})`, [
        sp.p[0] + lift, sp.p[1] + lift, sp.p[2] + lift,
      ]));
    }
    items.push(mkLabel(nextId(`${stem}_lAx`), '局部 z 轴', W([0, 0, extent * 1.15 + lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `Dupin 圆纹曲面 (环面反演) R=${r4(R)} r=${r4(tube)} q=${r4(q)} k=${r4(k)}`,
      'C(u,v)=Inv(T(u,v)),  Inv(X)=Q+k²(X−Q)/|X−Q|²',
      '两族曲率线全为圆弧，且 C_u·C_v≡0（保角正交）',
      '四次隐式：[ (q²+R²−r²)s+2k²q(x−q)+k⁴ ]²=4R²[(q²s+2k²q(x−q)+k⁴)s−k⁴z²]',
      's=(x−q)²+y²+z²；处处 κ₁≠κ₂（保角于无脐点环面）',
      `正交残差 ${geo.maxOrtho.toExponential(2)}  共圆残差 ${geo.maxCircle.toExponential(2)}`,
      `四次隐式残差 ${geo.maxQuartic.toExponential(2)}  反演自反残差 ${geo.maxInvol.toExponential(2)}`,
      `解析/差分导残差 ${geo.maxDerivErr.toExponential(2)}  曲率残差 ${geo.maxCurvErr.toExponential(2)}`,
      `最小主曲率差 ${r4(geo.minUmbilicGap)}（无脐点）  面积≈${r4(geo.area)}`,
      '镜像对称 C(u,−v)=(x,y,−z)、C(−u,v)=(x,−y,z)',
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], W([0, -0.12 * k, (n + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      R, tube, q, k, qMax: geo.qMax, uLines, vLines, uSteps, vSteps,
      frameU: geo.frameU, frameV: geo.frameV, axis: geo.axis, mode: geo.mode,
      itemCount: items.length, area: geo.area, areaDiff: geo.areaDiff,
      maxOrtho: geo.maxOrtho, maxCircle: geo.maxCircle, maxQuartic: geo.maxQuartic,
      maxInvol: geo.maxInvol, maxSymm: geo.maxSymm, maxDerivErr: geo.maxDerivErr,
      maxCurvErr: geo.maxCurvErr, minUmbilicGap: geo.minUmbilicGap, extent: geo.extent,
    },
  };
}
