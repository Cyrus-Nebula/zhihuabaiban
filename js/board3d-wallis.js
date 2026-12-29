/**
 * 立体画板「Wallis 锥刃 / Wallis's conical edge」（wallisconicaledge3d · D132 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（右直纹锥面 right conoid，所有直母线水平且与 z 轴相交）：
 *   P(u,v) = (v·cos u, v·sin u, ρ(u))，ρ(u) = c·√(a² − b²cos²u)，
 *   u∈[0,2π)、v∈[−V,V]，参数域要求 a − b ≥ 0.05 保证 ρ(u)>0 且处处光滑；
 *   直母线 u=const：过 z 轴点 A(u)=(0,0,ρ(u))、水平方向 δ(u)=(cos u, sin u, 0)，
 *   与半径 R 圆柱交出的准线 B(u)=(R·cos u, R·sin u, ρ(u)) 满足 P=A+v·δ=B+(v−R)·δ。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. 严格直纹性：P_vv≡0、P(u,v)=A(u)+v·δ(u)=B(u)+(v−R)·δ(u)，每条 u=const 恰好 1 条直线；
 *   2. 四次隐式：(x²+y²)z² − c²[(a²−b²)x² + a²y²] = 0；
 *      梯度 ∇F=(2xz²−2c²(a²−b²)x, 2yz²−2c²a²y, 2z(x²+y²)) 与参数法向 N₀=P_u×P_v
 *      逐点满足 ∇F(P(u,v)) = −2·v·ρ(u)·N₀；z 轴为四次曲面的二重直线；
 *   3. 解析一/二阶导：ρ' = c·b²·sin u·cos u / D，D=√(a²−b²cos²u)，
 *      ρ'' = c·b²·(a²cos2u − b²cos⁴u)/D³，与中心差分一致；
 *   4. 正交网：F = P_u·P_v ≡ 0，E = v²+ρ'²，G = 1，EG−F² = |N₀|² = v²+ρ'²；
 *   5. 第二基本形式 e = −v·ρ''/√E、f = ρ'/√E、g ≡ 0 ⇒ K = −ρ'²/E² ≤ 0、H = −v·ρ''/(2E^{3/2})；
 *      K=0 恰在 4 条扭直母线 u=kπ/2（k=0..3），v=0 的 z 轴段 H=0；
 *   6. 面积元 |N₀| = √(v²+ρ'²)，内层 v 积分有解析原函数
 *      V√(V²+ρ'²) + ρ'²·asinh(V/|ρ'|)，与两级中点积分 + Richardson 交叉核对；
 *   7. 镜像 P(−u,v)=(x,−y,z)、半转 P(u+π,v)=(−x,−y,z)、P(π−u,v)=(−x,y,z) 对称性。
 *   与 Plücker 锥面 pluckerconoid3d（三角波 z=c·sin(f·u)、三次隐式、扭母线切触平面）、
 *   Dupin 圆纹曲面 dupincyclide3d（球面反演、两族曲率线皆圆）、Cayley 三次直纹面
 *   cayleyruledcubic3d（抛物准线、三次隐式）及 2D 圆锥曲线严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

export const WALLIS_A_DEFAULT = 1.4;
export const WALLIS_A_MIN = 0.5;
export const WALLIS_A_MAX = 4;
export const WALLIS_B_DEFAULT = 0.9;
export const WALLIS_B_MIN = 0.1;
export const WALLIS_B_MAX = 3;
export const WALLIS_AB_GAP_MIN = 0.05;
export const WALLIS_C_DEFAULT = 1;
export const WALLIS_C_MIN = 0.2;
export const WALLIS_C_MAX = 3;
export const WALLIS_V_RANGE_DEFAULT = 1.6;
export const WALLIS_V_RANGE_MIN = 0.5;
export const WALLIS_V_RANGE_MAX = 4;
export const WALLIS_DIRECTRIX_RADIUS_DEFAULT = 1.2;
export const WALLIS_DIRECTRIX_RADIUS_MIN = 0.1;
export const WALLIS_DIRECTRIX_RADIUS_MAX = 4;
export const WALLIS_U_LINES_DEFAULT = 14;
export const WALLIS_U_LINES_MIN = 3;
export const WALLIS_U_LINES_MAX = 48;
export const WALLIS_V_LINES_DEFAULT = 7;
export const WALLIS_V_LINES_MIN = 3;
export const WALLIS_V_LINES_MAX = 24;
export const WALLIS_U_STEPS_DEFAULT = 48;
export const WALLIS_U_STEPS_MIN = 8;
export const WALLIS_U_STEPS_MAX = 128;
export const WALLIS_FRAME_U_DEFAULT = 0.7;
export const WALLIS_FRAME_V_DEFAULT = 0.8;
export const WALLIS_FRAME_SCALE_DEFAULT = 0.35;
export const WALLIS_FRAME_SCALE_MIN = 0.1;
export const WALLIS_FRAME_SCALE_MAX = 2;
export const WALLIS_QUAD_LO = 128;
export const WALLIS_QUAD_HI = 256;
export const WALLIS_DIFF_H = 1e-4;
export const WALLIS_DERIV_TOL = 3e-4;
export const WALLIS_CURV_TOL = 2e-2;
export const WALLIS_RULED_TOL = 1e-10;
export const WALLIS_IMPLICIT_TOL = 1e-8;
export const WALLIS_GRAD_TOL = 1e-8;
export const WALLIS_TORSAL_TOL = 1e-10;
export const WALLIS_AREA_TOL = 1e-4;
export const WALLIS_MODE_DEFAULT = 'both';
export const WALLIS_MODES = Object.freeze(['both', 'surface', 'generators', 'features']);
export const WALLIS_AXES = Object.freeze(['x', 'y', 'z']);
export const WALLIS_VERTEX_SIZE_DEFAULT = 0.09;
export const WALLIS_VERTEX_SIZE_MIN = 0.01;
export const WALLIS_VERTEX_SIZE_MAX = 1;
export const WALLIS_LABEL_LIFT_DEFAULT = 0.15;
export const WALLIS_COLORS = Object.freeze([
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

/** D² = a² − b²cos²u（a>b 保证严格正） */
export function wallisD2(a, b, u) {
  return a * a - b * b * Math.cos(u) ** 2;
}
export function wallisD(a, b, u) {
  return Math.sqrt(wallisD2(a, b, u));
}
/** 高度 ρ(u) = c·√(a²−b²cos²u) */
export function wallisHeight(a, b, c, u) {
  return c * wallisD(a, b, u);
}
/** ρ'(u) = c·b²·sin u·cos u / D */
export function wallisHeightDeriv(a, b, c, u) {
  const D = wallisD(a, b, u);
  return (c * b * b * Math.sin(u) * Math.cos(u)) / D;
}
/** ρ''(u) = c·b²·(a²cos2u − b²cos⁴u) / D³ */
export function wallisHeightSecond(a, b, c, u) {
  const D = wallisD(a, b, u);
  const cu = Math.cos(u);
  return (c * b * b * (a * a * Math.cos(2 * u) - b * b * cu ** 4)) / (D ** 3);
}
/** 参数点 P(u,v)=(v·cos u, v·sin u, ρ(u)) */
export function wallisPoint(a, b, c, u, v) {
  return [v * Math.cos(u), v * Math.sin(u), wallisHeight(a, b, c, u)];
}

/** 解析一阶偏导 */
export function wallisPartialU(a, b, c, u, v) {
  return [-v * Math.sin(u), v * Math.cos(u), wallisHeightDeriv(a, b, c, u)];
}
export function wallisPartialV(a, b, c, u, v) {
  return [Math.cos(u), Math.sin(u), 0];
}
/** 解析二阶偏导（P_vv ≡ 0 即直纹性） */
export function wallisPartialUU(a, b, c, u, v) {
  return [-v * Math.cos(u), -v * Math.sin(u), wallisHeightSecond(a, b, c, u)];
}
export function wallisPartialUV(a, b, c, u, v) {
  return [-Math.sin(u), Math.cos(u), 0];
}
export function wallisPartialVV(a, b, c, u, v) {
  return [0, 0, 0];
}

/** 中心差分一/二阶导（独立交叉核对） */
export function wallisPartialUFD(a, b, c, u, v, h = WALLIS_DIFF_H) {
  return mul3(sub3(wallisPoint(a, b, c, u + h, v), wallisPoint(a, b, c, u - h, v)), 1 / (2 * h));
}
export function wallisPartialVFD(a, b, c, u, v, h = WALLIS_DIFF_H) {
  return mul3(sub3(wallisPoint(a, b, c, u, v + h), wallisPoint(a, b, c, u, v - h)), 1 / (2 * h));
}
export function wallisSecondFD(a, b, c, u, v, h = WALLIS_DIFF_H) {
  const p0 = wallisPoint(a, b, c, u, v);
  return {
    puu: mul3(add3(wallisPoint(a, b, c, u + h, v), sub3(wallisPoint(a, b, c, u - h, v), mul3(p0, 2))), 1 / (h * h)),
    puv: mul3(
      sub3(
        add3(wallisPoint(a, b, c, u + h, v + h), wallisPoint(a, b, c, u - h, v - h)),
        add3(wallisPoint(a, b, c, u + h, v - h), wallisPoint(a, b, c, u - h, v + h)),
      ),
      1 / (4 * h * h),
    ),
    pvv: mul3(add3(wallisPoint(a, b, c, u, v + h), sub3(wallisPoint(a, b, c, u, v - h), mul3(p0, 2))), 1 / (h * h)),
  };
}

/** z 轴锚点 A(u)、水平直母线方向 δ(u)、半径 R 圆柱上的准线 B(u) */
export function wallisAxisPoint(a, b, c, u) {
  return [0, 0, wallisHeight(a, b, c, u)];
}
export function wallisGeneratorDir(u) {
  return [Math.cos(u), Math.sin(u), 0];
}
export function wallisDirectrix(a, b, c, R, u) {
  return [R * Math.cos(u), R * Math.sin(u), wallisHeight(a, b, c, u)];
}
/** 直纹残差 max(|P−(A+vδ)|, |P−(B+(v−R)δ)|) */
export function wallisRuledResidual(a, b, c, R, u, v) {
  const p = wallisPoint(a, b, c, u, v);
  const d = wallisGeneratorDir(u);
  const r1 = norm3(sub3(p, add3(wallisAxisPoint(a, b, c, u), mul3(d, v))));
  const r2 = norm3(sub3(p, add3(wallisDirectrix(a, b, c, R, u), mul3(d, v - R))));
  return Math.max(r1, r2);
}

/** 四次隐式 F=(x²+y²)z² − c²[(a²−b²)x² + a²y²] 的相对残差 */
export function wallisImplicitResidual(a, b, c, p) {
  const [x, y, z] = p;
  const t1 = (x * x + y * y) * z * z;
  const t2 = c * c * (a * a - b * b) * x * x;
  const t3 = c * c * a * a * y * y;
  return Math.abs(t1 - t2 - t3) / Math.max(1, Math.abs(t1), Math.abs(t2), Math.abs(t3));
}
/** 四次隐式梯度 ∇F */
export function wallisImplicitGradient(a, b, c, p) {
  const [x, y, z] = p;
  return [
    2 * x * z * z - 2 * c * c * (a * a - b * b) * x,
    2 * y * z * z - 2 * c * c * a * a * y,
    2 * z * (x * x + y * y),
  ];
}
/** 未归一化法向 N₀ = P_u × P_v = (−ρ' sin u, ρ' cos u, −v) */
export function wallisNormalRaw(a, b, c, u, v) {
  const rp = wallisHeightDeriv(a, b, c, u);
  return [-rp * Math.sin(u), rp * Math.cos(u), -v];
}
/** 梯度-法向恒等式 ∇F(P(u,v)) = −2·v·ρ(u)·N₀ 的相对残差 */
export function wallisGradNormalResidual(a, b, c, u, v) {
  const g = wallisImplicitGradient(a, b, c, wallisPoint(a, b, c, u, v));
  const target = mul3(wallisNormalRaw(a, b, c, u, v), -2 * v * wallisHeight(a, b, c, u));
  return norm3(sub3(g, target)) / Math.max(1, norm3(g), norm3(target));
}

/** 第一基本形式（F≡0 正交网，EG−F² = |N₀|²） */
export function wallisFirstForm(a, b, c, u, v) {
  const rp = wallisHeightDeriv(a, b, c, u);
  const E = v * v + rp * rp;
  const F = 0;
  const G = 1;
  return { E, F, G, W2: E * G - F * F };
}
/** 第二基本形式（e=−v·ρ''/√E、f=ρ'/√E、g≡0） */
export function wallisSecondForm(a, b, c, u, v) {
  const rp = wallisHeightDeriv(a, b, c, u);
  const rpp = wallisHeightSecond(a, b, c, u);
  const L = Math.sqrt(v * v + rp * rp);
  if (L < 1e-14) return { e: 0, f: 0, g: 0 };
  return { e: (-v * rpp) / L, f: rp / L, g: 0 };
}
/** 解析高斯/平均曲率 K=−ρ'²/E²≤0，H=−v·ρ''/(2E^{3/2})；4 个参数奇点 (u=kπ/2,v=0) 取 0 */
export function wallisCurvature(a, b, c, u, v) {
  const rp = wallisHeightDeriv(a, b, c, u);
  const rpp = wallisHeightSecond(a, b, c, u);
  const E = v * v + rp * rp;
  if (E < 1e-14) return { K: 0, H: 0 };
  return { K: -(rp * rp) / (E * E), H: (-v * rpp) / (2 * E ** 1.5) };
}
/** 独立中心差分发计算 H/K（交叉核对解析式） */
export function wallisCurvatureFD(a, b, c, u, v, h = WALLIS_DIFF_H) {
  const pu = wallisPartialUFD(a, b, c, u, v, h);
  const pv = wallisPartialVFD(a, b, c, u, v, h);
  const { puu, puv, pvv } = wallisSecondFD(a, b, c, u, v, h);
  const E = dot3(pu, pu), F = dot3(pu, pv), G = dot3(pv, pv);
  const n = cross3(pu, pv);
  const L = norm3(n) || 1;
  const N = mul3(n, 1 / L);
  const e = dot3(N, puu), s = dot3(N, puv), g = dot3(N, pvv);
  const den = E * G - F * F;
  if (den < 1e-14) return { H: 0, K: 0 };
  return { H: (e * G - 2 * s * F + g * E) / (2 * den), K: (e * g - s * s) / den };
}

/** 面积元 |N₀| = √(v²+ρ'²) */
export function wallisAreaElement(a, b, c, u, v) {
  const rp = wallisHeightDeriv(a, b, c, u);
  return Math.hypot(v, rp);
}
/** 固定 u，v 从 −V 积到 +V 的解析面积分量 */
export function wallisAreaInnerExact(a, b, c, u, V) {
  const rp = Math.abs(wallisHeightDeriv(a, b, c, u));
  if (rp < 1e-14) return V * V;
  return V * Math.hypot(V, rp) + rp * rp * Math.asinh(V / rp);
}
/** 两级中点积分（u∈[0,2π), v∈[−V,V]） */
export function wallisAreaQuadrature(a, b, c, V, nu = WALLIS_QUAD_LO, nv = WALLIS_QUAD_LO) {
  const du = TAU / nu;
  const dv = (2 * V) / nv;
  let sum = 0;
  for (let i = 0; i < nu; i++) {
    const u = (i + 0.5) * du;
    for (let j = 0; j < nv; j++) {
      sum += wallisAreaElement(a, b, c, u, -V + (j + 0.5) * dv);
    }
  }
  return sum * du * dv;
}
/** Richardson 外推 */
export function wallisAreaRichardson(a, b, c, V, lo = WALLIS_QUAD_LO, hi = WALLIS_QUAD_HI) {
  const low = wallisAreaQuadrature(a, b, c, V, lo, lo);
  const high = wallisAreaQuadrature(a, b, c, V, hi, hi);
  return { lo: low, hi: high, richardson: (4 * high - low) / 3 };
}
/** 外层 Simpson × 内层解析（独立核对面积） */
export function wallisAreaAnalyticInner(a, b, c, V, nu = 4000) {
  const h = TAU / nu;
  let s = wallisAreaInnerExact(a, b, c, 0, V);
  for (let i = 1; i < nu; i++) {
    s += (i % 2 === 0 ? 2 : 4) * wallisAreaInnerExact(a, b, c, i * h, V);
  }
  s += wallisAreaInnerExact(a, b, c, TAU, V);
  return (s * h) / 3;
}

/** 4 条扭直母线的参数 u_k = kπ/2（K=0、ρ'=0） */
export function wallisTorsalParams() {
  return [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
}
export function wallisTorsalResidual(a, b, c, u) {
  return Math.abs(wallisHeightDeriv(a, b, c, u));
}
/** 水平截面 z=z₀ 的 cos²u 值（|z₀|/c ∈ [√(a²−b²), a] 时有四条过轴射线） */
export function wallisHorizontalSection(a, b, c, z0) {
  const q = a * a - (z0 * z0) / (c * c);
  return q >= -1e-12 && q <= b * b + 1e-12 ? clamp(q / (b * b), 0, 1) : null;
}
/** 镜像 P(−u,v)=(x,−y,z) 与半转 P(u+π,v)=(−x,−y,z) 的联合对称残差 */
export function wallisSymmetryResidual(a, b, c, u, v) {
  const p = wallisPoint(a, b, c, u, v);
  const mir = wallisPoint(a, b, c, -u, v);
  const half = wallisPoint(a, b, c, u + Math.PI, v);
  const refl = wallisPoint(a, b, c, Math.PI - u, v);
  return Math.max(
    norm3(sub3(mir, [p[0], -p[1], p[2]])),
    norm3(sub3(half, [-p[0], -p[1], p[2]])),
    norm3(sub3(refl, [-p[0], p[1], p[2]])),
  );
}

/** 参数带域与全量不变量原子自检 */
export function wallisGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const a = num(cmd.a === undefined ? WALLIS_A_DEFAULT : cmd.a);
  if (a === null || a < WALLIS_A_MIN || a > WALLIS_A_MAX) return { ok: false, error: `a 需为 ${WALLIS_A_MIN}~${WALLIS_A_MAX}` };
  const b = num(cmd.b === undefined ? WALLIS_B_DEFAULT : cmd.b);
  if (b === null || b < WALLIS_B_MIN || b > WALLIS_B_MAX) return { ok: false, error: `b 需为 ${WALLIS_B_MIN}~${WALLIS_B_MAX}` };
  if (a - b < WALLIS_AB_GAP_MIN) return { ok: false, error: `需满足 a−b ≥ ${WALLIS_AB_GAP_MIN}` };
  const c = num(cmd.c === undefined ? WALLIS_C_DEFAULT : cmd.c);
  if (c === null || c < WALLIS_C_MIN || c > WALLIS_C_MAX) return { ok: false, error: `c 需为 ${WALLIS_C_MIN}~${WALLIS_C_MAX}` };
  const V = num(cmd.vRange === undefined ? WALLIS_V_RANGE_DEFAULT : cmd.vRange);
  if (V === null || V < WALLIS_V_RANGE_MIN || V > WALLIS_V_RANGE_MAX) return { ok: false, error: `vRange 需为 ${WALLIS_V_RANGE_MIN}~${WALLIS_V_RANGE_MAX}` };
  const R = num(cmd.directrixRadius === undefined ? WALLIS_DIRECTRIX_RADIUS_DEFAULT : cmd.directrixRadius);
  if (R === null || R < WALLIS_DIRECTRIX_RADIUS_MIN || R > WALLIS_DIRECTRIX_RADIUS_MAX) {
    return { ok: false, error: `directrixRadius 需为 ${WALLIS_DIRECTRIX_RADIUS_MIN}~${WALLIS_DIRECTRIX_RADIUS_MAX}` };
  }
  const uLines = num(cmd.uLines === undefined ? WALLIS_U_LINES_DEFAULT : cmd.uLines);
  if (uLines === null || !Number.isInteger(uLines) || uLines < WALLIS_U_LINES_MIN || uLines > WALLIS_U_LINES_MAX) {
    return { ok: false, error: `uLines 需为 ${WALLIS_U_LINES_MIN}~${WALLIS_U_LINES_MAX} 整数` };
  }
  const vLines = num(cmd.vLines === undefined ? WALLIS_V_LINES_DEFAULT : cmd.vLines);
  if (vLines === null || !Number.isInteger(vLines) || vLines < WALLIS_V_LINES_MIN || vLines > WALLIS_V_LINES_MAX) {
    return { ok: false, error: `vLines 需为 ${WALLIS_V_LINES_MIN}~${WALLIS_V_LINES_MAX} 整数` };
  }
  const uSteps = num(cmd.uSteps === undefined ? WALLIS_U_STEPS_DEFAULT : cmd.uSteps);
  if (uSteps === null || !Number.isInteger(uSteps) || uSteps < WALLIS_U_STEPS_MIN || uSteps > WALLIS_U_STEPS_MAX) {
    return { ok: false, error: `uSteps 需为 ${WALLIS_U_STEPS_MIN}~${WALLIS_U_STEPS_MAX} 整数` };
  }
  const frameU = num(cmd.frameU === undefined ? WALLIS_FRAME_U_DEFAULT : cmd.frameU);
  const frameV = num(cmd.frameV === undefined ? WALLIS_FRAME_V_DEFAULT : cmd.frameV);
  if (frameU === null || frameV === null) return { ok: false, error: 'frameU/frameV 必须是数字' };
  const frameScale = num(cmd.frameScale === undefined ? WALLIS_FRAME_SCALE_DEFAULT : cmd.frameScale);
  if (frameScale === null || frameScale < WALLIS_FRAME_SCALE_MIN || frameScale > WALLIS_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${WALLIS_FRAME_SCALE_MIN}~${WALLIS_FRAME_SCALE_MAX}` };
  }
  const mode = cmd.mode === undefined ? WALLIS_MODE_DEFAULT : cmd.mode;
  if (!WALLIS_MODES.includes(mode)) return { ok: false, error: `mode 需为 ${WALLIS_MODES.join('/')}` };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!WALLIS_AXES.includes(axis)) return { ok: false, error: `axis 需为 ${WALLIS_AXES.join('/')}` };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  // 7×7 原子不变量抽样：解析导数 / 曲率 / 直纹 / 四次隐式 / 梯度-法向 / 正交网 / K≤0 / 对称
  let maxDerivErr = 0, maxCurvErr = 0, maxRuled = 0, maxImplicit = 0, maxGrad = 0, maxK = 0, maxSym = 0;
  const h = WALLIS_DIFF_H;
  for (let i = 0; i < 7; i++) {
    const u = (TAU * (i + 0.15)) / 7;
    for (let j = 0; j < 7; j++) {
      const v = -V + (2 * V * (j + 0.35)) / 7;
      const pu = wallisPartialU(a, b, c, u, v);
      const pv = wallisPartialV(a, b, c, u, v);
      const puFD = wallisPartialUFD(a, b, c, u, v, h);
      const pvFD = wallisPartialVFD(a, b, c, u, v, h);
      for (let d = 0; d < 3; d++) {
        maxDerivErr = Math.max(maxDerivErr, Math.abs(pu[d] - puFD[d]), Math.abs(pv[d] - pvFD[d]));
      }
      const ca = wallisCurvature(a, b, c, u, v);
      const fd = wallisCurvatureFD(a, b, c, u, v, h);
      maxCurvErr = Math.max(maxCurvErr,
        Math.abs(ca.H - fd.H) / Math.max(1e-6, Math.abs(ca.H)),
        Math.abs(ca.K - fd.K) / Math.max(1e-6, Math.abs(ca.K)));
      maxK = Math.max(maxK, ca.K);
      maxRuled = Math.max(maxRuled, wallisRuledResidual(a, b, c, R, u, v));
      maxImplicit = Math.max(maxImplicit, wallisImplicitResidual(a, b, c, wallisPoint(a, b, c, u, v)));
      maxGrad = Math.max(maxGrad, wallisGradNormalResidual(a, b, c, u, v));
      maxSym = Math.max(maxSym, wallisSymmetryResidual(a, b, c, u, v));
    }
  }
  let maxTorsal = 0;
  for (const u of wallisTorsalParams()) maxTorsal = Math.max(maxTorsal, wallisTorsalResidual(a, b, c, u));
  const areaQuad = wallisAreaRichardson(a, b, c, V, WALLIS_QUAD_LO, WALLIS_QUAD_HI);
  const areaAnalytic = wallisAreaAnalyticInner(a, b, c, V, 4000);
  const areaDiff = Math.abs(areaQuad.richardson - areaAnalytic) / Math.max(1e-9, areaAnalytic);
  if (!(maxDerivErr < WALLIS_DERIV_TOL && maxCurvErr < WALLIS_CURV_TOL && maxRuled < WALLIS_RULED_TOL
    && maxImplicit < WALLIS_IMPLICIT_TOL && maxGrad < WALLIS_GRAD_TOL && maxSym < WALLIS_IMPLICIT_TOL
    && maxTorsal < WALLIS_TORSAL_TOL && maxK < WALLIS_IMPLICIT_TOL && areaDiff < WALLIS_AREA_TOL)) {
    return { ok: false, error: 'Wallis 锥刃不变量自检失败' };
  }

  return {
    ok: true, a, b, c, V, R, uLines, vLines, uSteps,
    frameU: ((frameU % TAU) + TAU) % TAU, frameV: clamp(frameV, -V, V), frameScale,
    mode, axis, center,
    area: areaQuad.richardson, areaAnalytic, areaDiff,
    maxDerivErr, maxCurvErr, maxRuled, maxImplicit, maxGrad, maxSym, maxTorsal, maxK,
    zMin: c * Math.sqrt(a * a - b * b), zMax: c * a,
    extent: Math.max(a * c, V, R, 0.5),
  };
}

/** 命令执行器入口：纯几何解 + 图元产出；失败整条原子拒绝、零副作用 */
export function resolveWallis3D(cmd, state) {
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

  const geo = wallisGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? WALLIS_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < WALLIS_VERTEX_SIZE_MIN || vertexSize > WALLIS_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${WALLIS_VERTEX_SIZE_MIN}~${WALLIS_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? WALLIS_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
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

  const prefix = cmd0.id === undefined ? 'wallisconicaledge3d' : cmd0.id;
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

  const pal = WALLIS_COLORS;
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
  const { a, b, c, V, R, uLines, vLines, uSteps, frameU, frameV, frameScale, extent } = geo;
  const W = (p) => r4Vec(localToWorld(geo.axis, geo.center, p[0], p[1], p[2]));
  const P = (u, v) => W(wallisPoint(a, b, c, u, v));
  const addCurve = (idPrefix, fn, steps, col) => {
    let prev = fn(0);
    for (let j = 1; j <= steps; j++) {
      const cur = fn(j / steps);
      items.push(mkLine(nextId(`${idPrefix}_${j}`), prev, cur, col));
      prev = cur;
    }
  };

  // 横截曲线 v=const（闭合方位圈，高度 ρ(u)=c√(a²−b²cos²u)）
  if (flags.asSurface) {
    for (let j = 0; j < vLines; j++) {
      const v = -V + (2 * V * j) / Math.max(1, vLines - 1);
      addCurve(`${stem}_v${j}`, (t) => P(TAU * t, v), uSteps, surfaceColor);
    }
  }

  // 直母线族 u=const：每条恰好 1 条水平线段（严格直纹性 P_vv≡0）
  if (flags.asGenerators) {
    for (let j = 0; j < uLines; j++) {
      const u = (TAU * j) / uLines;
      items.push(mkLine(nextId(`${stem}_g${j}`), P(u, -V), P(u, V), lineColor));
    }
    items.push(mkLine(nextId(`${stem}_ga`), P(frameU, -V), P(frameU, V), accentColor));
  }

  // 准线 B(u)（半径 R 圆柱上）、4 条扭直母线 u=kπ/2（K=0）与 z 轴高度段
  if (flags.asDirectrix) {
    addCurve(`${stem}_d`, (t) => W(wallisDirectrix(a, b, c, R, TAU * t)), uSteps, directrixColor);
    for (let k = 0; k < 4; k++) {
      const u = (k * Math.PI) / 2;
      items.push(mkLine(nextId(`${stem}_t${k}`), P(u, -V), P(u, V), symmetryColor));
    }
    items.push(mkLine(nextId(`${stem}_za`), W([0, 0, geo.zMin]), W([0, 0, geo.zMax]), symmetryColor));
  }

  // 局部坐标轴
  const axisLen = Math.min(2.5 * extent, 10);
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`), W([0, 0, 0]), W([axisLen, 0, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, 0, 0]), W([0, axisLen, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, 0]), W([0, 0, axisLen]), axisColor));
  }

  // 正交活动标架：P_u 与 P_v 已正交（F≡0），直接单位化 + 单位法向 N
  if (flags.asFrame) {
    const pu = wallisPartialU(a, b, c, frameU, frameV);
    const pv = wallisPartialV(a, b, c, frameU, frameV);
    const nRaw = wallisNormalRaw(a, b, c, frameU, frameV);
    const e1 = mul3(pu, 1 / (norm3(pu) || 1));
    const e2 = mul3(pv, 1 / (norm3(pv) || 1));
    const e3 = mul3(nRaw, 1 / (norm3(nRaw) || 1));
    const base = wallisPoint(a, b, c, frameU, frameV);
    const s = frameScale * Math.max(a, c, V, 0.5);
    items.push(mkLine(nextId(`${stem}_fe1`), W(base), W(add3(base, mul3(e1, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fe2`), W(base), W(add3(base, mul3(e2, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fe3`), W(base), W(add3(base, mul3(e3, s))), frameColor));
  }

  // 特征点
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_pO`), W([0, 0, 0]), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pLo`), W([0, 0, geo.zMin]), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pHi`), W([0, 0, geo.zMax]), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pF`), W(wallisPoint(a, b, c, frameU, frameV)), pointColor, vertexSize));
  }

  // 标注与读数
  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lA`), 'z 轴段 A(u)=(0,0,ρ(u))，H=0', W([lift, lift, geo.zMin + lift])));
    items.push(mkLabel(nextId(`${stem}_lB`), '准线 B(u)=(R·cos u, R·sin u, ρ(u))', W([R + lift, lift, geo.zMax + lift])));
    items.push(mkLabel(nextId(`${stem}_lT`), '4 条扭直母线 u=kπ/2：ρ′=0、K=0', W([0, V + lift, geo.zMax + lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `Wallis 锥刃 a=${r4(a)} b=${r4(b)} c=${r4(c)} v∈[−${r4(V)},${r4(V)}] R=${r4(R)}（a−b≥${WALLIS_AB_GAP_MIN}）`,
      'P(u,v)=(v·cos u, v·sin u, c·√(a²−b²cos²u))；直母线 u=const 水平且过 z 轴',
      `四次隐式 (x²+y²)z² − c²[(a²−b²)x² + a²y²] = 0；∇F = −2vρ·(P_u×P_v)`,
      '正交网 F≡0；K=−ρ′²/E²≤0，H=−vρ″/(2E^{3/2})；扭直母线 u=kπ/2',
      `z 轴段 z∈[${r4(geo.zMin)},${r4(geo.zMax)}] 为 H=0 的极小直线；截面 z=z₀ 给出最多 4 条过轴射线`,
      `隐式残差 ${geo.maxImplicit.toExponential(2)}  梯度法向残差 ${geo.maxGrad.toExponential(2)}  直纹残差 ${geo.maxRuled.toExponential(2)}`,
      `解析/差分导残差 ${geo.maxDerivErr.toExponential(2)}  曲率差分残差 ${geo.maxCurvErr.toExponential(2)}  面积≈${r4(geo.area)}`,
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], W([0, -0.12 * V, (n + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      a, b, c, vRange: V, directrixRadius: R, uLines, vLines, uSteps,
      frameU: geo.frameU, frameV: geo.frameV, axis: geo.axis, mode: geo.mode,
      itemCount: items.length, area: geo.area, areaAnalytic: geo.areaAnalytic, areaDiff: geo.areaDiff,
      maxDerivErr: geo.maxDerivErr, maxCurvErr: geo.maxCurvErr, maxRuled: geo.maxRuled,
      maxImplicit: geo.maxImplicit, maxGrad: geo.maxGrad, maxSym: geo.maxSym, maxTorsal: geo.maxTorsal, maxK: geo.maxK,
      zMin: geo.zMin, zMax: geo.zMax, extent: geo.extent,
    },
  };
}
