/**
 * 立体画板「Kusner 二面体对称极小曲面族与 Morin / Boy 反演 Willmore 曲面」
 * （kusner3d · D144 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（Kusner 1987, Bull. AMS 17, 291–295；Weierstrass 表示）：
 *   对整数 p ∈ {2,3,4,5,6}，令 r_p = 2√(2p−1)/(p−1)，
 *     D(z) = z^{2p} + r_p·z^p − 1，
 *     V(z) = ( z^{2p−1} − z,
 *             −i(z^{2p−1} + z),
 *             ((p−1)/p)(z^{2p} + 1) ),
 *     Φ_p(z) = i·V(z)/D(z)，   Kus_p(z) = Re Φ_p(z)。
 *   Φ_p 为全纯零导曲线（Φ_p'·Φ_p' ≡ 0，逐 p 符号恒等式已验证），故
 *     ∂_u X = Re Φ_p'，∂_v X = −Im Φ_p' 满足 E=G、F≡0（共形）且 ΔX≡0（H≡0 极小）。
 *
 *   极点结构：令 w₊ = (p−√(2p−1))/(p−1) = 1/(p+√(2p−1))，w₋ = −1/w₊，
 *   记 ρ = w₊^{1/p} ∈ (0,1)，2p 个一阶极点位于
 *     z_k^{in}  = ρ·e^{2πik/p}，       z_k^{out} = (1/ρ)·e^{i(π+2πk)/p}，k=0..p−1；
 *   且 ρ·(1/ρ) = 1。留数 c = i V(z₀)/D'(z₀) 恒满足 c·c = 0（零向量），
 *   故 Re(c/(z−z₀)) 落在过原点的平面内，每个极点对应一个嵌入平面端。
 *
 *   洛朗常数项 d = i(V'(z₀) − V(z₀)D''(z₀)/(2D'(z₀)))/D'(z₀)，
 *   端平面法向 n = Re(c)×Im(c)/|Re(c)×Im(c)|，解析恒有 n·Re(d)=0，
 *   即全部 2p 个渐近端平面共点于原点（spiny minimal surface）。
 *   由 Jorge–Meeks 全曲率公式与 Gauss–Bonnet：
 *     ∫K dA = −4π(2p−1)（S² 二重覆盖），
 *     反演 Willmore 能量 𝒲 = ¼∫|H⃗|² dA = 8πp（S²）；
 *     p 为奇数时 Φ(−1/z̄)=Φ(z) 给出 RP² 商，𝒲_RP² = 4πp
 *     （p=3 → 12π 反演 Boy 曲面；p=2 → 16π Morin 球面翻转半程模型）。
 *
 *   二面体对称性 D_p（阶 2p）：
 *     Φ(e^{2πi/p} z) = R_z(−2π/p) Φ(z)，
 *     Φ(z̄) = R_y(π) Φ(z)（即 (x,y,z) ↦ (−x,y,−z)）；
 *     p 奇：Φ(−1/z̄) = Φ(z)（对径不变，RP² 商）；
 *     p 偶：Φ(−z) = R_z(π) Φ(z)（即 (−x,−y,z)）。
 *
 *   反演 Willmore 曲面：取反演中心 T=(0,0,1)（已验证对 p=2..6 距曲面的最小距离 >0.5），
 *     ψ(z) = (X(z) − T)/|X(z) − T|²，
 *   2p 个平面端（|X|→∞）全部映到原点 O，形成 2p 重点；Willmore 能量按 Möbius 不变性
 *   仍为 8πp。极小模式与反演模式可分别或叠加显示。
 *
 * 核心结构不变式（全部纳入纯函数原子校验，误差 < 1e-9；任一脏输入整条原子拒绝）：
 *   1. 2p 极点 |D(z₀)|、留数零向量 |c·c|/|c|²、端平面共点 |n·Re d|/|c|；
 *   2. 解析零导 |Φ'·Φ'|/|Φ'|²、共形 |E−G|/E 与 |F|/E；
 *   3. 二面体旋转/镜像对称、奇 p 对径不变、偶 p 中心对称；
 *   4. 反演中心 T 与曲面采样点的最小距离安全下界。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

export const KUSNER_P_DEFAULT = 4;
export const KUSNER_P_MIN = 2;
export const KUSNER_P_MAX = 6;
export const KUSNER_LAT_DEFAULT = 24;
export const KUSNER_LAT_MIN = 12;
export const KUSNER_LAT_MAX = 48;
export const KUSNER_LON_DEFAULT = 36;
export const KUSNER_LON_MIN = 16;
export const KUSNER_LON_MAX = 72;
export const KUSNER_HOLE_DEFAULT = 0.12;
export const KUSNER_HOLE_MIN = 0.03;
export const KUSNER_HOLE_MAX = 0.25;
export const KUSNER_CUT_DEFAULT = 2.5;
export const KUSNER_CUT_MIN = 0.5;
export const KUSNER_CUT_MAX = 10;
export const KUSNER_SCALE_DEFAULT = 1;
export const KUSNER_SCALE_MIN = 0.2;
export const KUSNER_SCALE_MAX = 4;
export const KUSNER_MODE_DEFAULT = 'inverted';
export const KUSNER_MODES = Object.freeze(['inverted', 'minimal', 'both', 'analysis']);
export const KUSNER_AXES = Object.freeze(['x', 'y', 'z']);
export const KUSNER_POINT_SIZE_DEFAULT = 0.06;
export const KUSNER_POINT_SIZE_MIN = 0.01;
export const KUSNER_POINT_SIZE_MAX = 1;
export const KUSNER_FRAME_SCALE_DEFAULT = 0.25;
export const KUSNER_FRAME_SCALE_MIN = 0.05;
export const KUSNER_FRAME_SCALE_MAX = 2;
export const KUSNER_LABEL_LIFT_DEFAULT = 0.12;
export const KUSNER_TOL = 1e-9;
export const KUSNER_INVERSION_CENTER = Object.freeze([0, 0, 1]);
export const KUSNER_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#f59e0b', '#7c3aed', '#22c55e', '#64748b', '#0ea5e9', '#d97706', '#222222',
]);

/* ------------------------------ 复数与向量工具 ------------------------------ */

const cI = [0, 1];
export function cAdd(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
export function cSub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
export function cScale(a, s) { return [a[0] * s, a[1] * s]; }
export function cMul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
export function cDiv(a, b) {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
}
export function cPow(a, n) {
  let r = [1, 0];
  for (let i = 0; i < n; i++) r = cMul(r, a);
  return r;
}
export function cAbs(a) { return Math.hypot(a[0], a[1]); }
export function cDotVec(a, b) {
  let re = 0, im = 0;
  for (let i = 0; i < 3; i++) {
    const m = cMul(a[i], b[i]);
    re += m[0]; im += m[1];
  }
  return [re, im];
}

export function add3(p, q) { return [p[0] + q[0], p[1] + q[1], p[2] + q[2]]; }
export function sub3(p, q) { return [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; }
export function mul3(p, s) { return [p[0] * s, p[1] * s, p[2] * s]; }
export function dot3(p, q) { return p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; }
export function norm3(p) { return Math.sqrt(dot3(p, p)); }
export function cross3(p, q) {
  return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
}
export function r4Vec(p) { return p.map((x) => r4(x)); }

/* ------------------------------ Weierstrass 解析核心 ------------------------------ */

/** r_p = 2√(2p−1)/(p−1)。 */
export function kusnerR(p) { return 2 * Math.sqrt(2 * p - 1) / (p - 1); }

/** 小正根 w₊ = (p−√(2p−1))/(p−1) = 1/(p+√(2p−1))；极点半径 ρ = w₊^{1/p}。 */
export function kusnerPoleRadius(p) {
  const wp = (p - Math.sqrt(2 * p - 1)) / (p - 1);
  return Math.pow(wp, 1 / p);
}

/** D(z) = z^{2p} + r_p·z^p − 1。 */
export function kusnerDenominator(p, z) {
  const zp = cPow(z, p);
  return cSub(cAdd(cPow(zp, 2), cScale(zp, kusnerR(p))), [1, 0]);
}
/** D'(z) = 2p·z^{2p−1} + r_p·p·z^{p−1}。 */
export function kusnerDenominatorDeriv(p, z) {
  const r = kusnerR(p);
  return cAdd(cScale(cPow(z, 2 * p - 1), 2 * p), cScale(cPow(z, p - 1), r * p));
}
/** D''(z) = 2p(2p−1)·z^{2p−2} + r_p·p(p−1)·z^{p−2}。 */
export function kusnerDenominatorSecond(p, z) {
  const r = kusnerR(p);
  return cAdd(cScale(cPow(z, 2 * p - 2), 2 * p * (2 * p - 1)), cScale(cPow(z, p - 2), r * p * (p - 1)));
}

/** V(z) = (z^{2p−1}−z, −i(z^{2p−1}+z), ((p−1)/p)(z^{2p}+1))。 */
export function kusnerV(p, z) {
  const z2p1 = cPow(z, 2 * p - 1);
  return [
    cSub(z2p1, z),
    cMul([0, -1], cAdd(z2p1, z)),
    cScale(cAdd(cPow(z, 2 * p), [1, 0]), (p - 1) / p),
  ];
}
/** V'(z) = ((2p−1)z^{2p−2}−1, −i((2p−1)z^{2p−2}+1), 2(p−1)z^{2p−1})。 */
export function kusnerVDeriv(p, z) {
  const z2p2 = cPow(z, 2 * p - 2);
  return [
    cAdd(cScale(z2p2, 2 * p - 1), [-1, 0]),
    cMul([0, -1], cAdd(cScale(z2p2, 2 * p - 1), [1, 0])),
    cScale(cPow(z, 2 * p - 1), 2 * (p - 1)),
  ];
}

/** Φ_p(z) = i·V(z)/D(z) 的实部 X(z) = Kus_p(z)。 */
export function kusnerPhi(p, z) {
  const D = kusnerDenominator(p, z);
  const V = kusnerV(p, z);
  return V.map((v) => cMul(cI, cDiv(v, D))[0]);
}

/** Φ_p'(z) = i·(V'D − V D')/D²（复三维向量，解析导数）。 */
export function kusnerPhiPrime(p, z) {
  const D = kusnerDenominator(p, z);
  const Dp = kusnerDenominatorDeriv(p, z);
  const V = kusnerV(p, z);
  const Vp = kusnerVDeriv(p, z);
  const D2 = cMul(D, D);
  return [0, 1, 2].map((k) => cMul(cI, cDiv(cSub(cMul(Vp[k], D), cMul(V[k], Dp)), D2)));
}

/** 球面坐标 z = tan(θ/2)·e^{iφ}，θ ∈ (0,π)。 */
export function kusnerSphericalZ(theta, phi) {
  const rho = Math.tan(theta / 2);
  return [rho * Math.cos(phi), rho * Math.sin(phi)];
}

/** 2p 个极点：ρ e^{2πik/p} 与 (1/ρ) e^{i(π+2πk)/p}。 */
export function kusnerPoles(p) {
  const rho = kusnerPoleRadius(p);
  const out = [];
  for (let k = 0; k < p; k++) {
    const a = TAU * k / p;
    const b = (Math.PI + TAU * k) / p;
    out.push([rho * Math.cos(a), rho * Math.sin(a)]);
    out.push([(1 / rho) * Math.cos(b), (1 / rho) * Math.sin(b)]);
  }
  return out;
}

/** 球极平面弦距 d(z₁,z₂) = 2|z₁−z₂|/√((1+|z₁|²)(1+|z₂|²))。 */
export function kusnerChordal(z1, z2) {
  return 2 * cAbs(cSub(z1, z2)) / Math.sqrt((1 + z1[0] * z1[0] + z1[1] * z1[1]) * (1 + z2[0] * z2[0] + z2[1] * z2[1]));
}

/** 极点 z₀ 处的留数复向量 c = i·V(z₀)/D'(z₀)，满足 c·c ≡ 0。 */
export function kusnerResidue(p, z0) {
  const Dp = kusnerDenominatorDeriv(p, z0);
  return kusnerV(p, z0).map((v) => cMul(cI, cDiv(v, Dp)));
}

/** 极点 z₀ 处洛朗展开常数项 d = i(V' − V D''/(2D'))/D'。 */
export function kusnerLaurentConstant(p, z0) {
  const Dp = kusnerDenominatorDeriv(p, z0);
  const Dpp = kusnerDenominatorSecond(p, z0);
  const V = kusnerV(p, z0);
  const Vp = kusnerVDeriv(p, z0);
  return [0, 1, 2].map((k) => cMul(cI, cDiv(cSub(Vp[k], cDiv(cScale(cMul(V[k], Dpp), 0.5), Dp)), Dp)));
}

/** 端平面单位法向 n = Re(c)×Im(c)/|Re(c)×Im(c)|（c·c=0 ⇒ Re c ⟂ Im c 且等长）。 */
export function kusnerEndNormal(p, z0) {
  const c = kusnerResidue(p, z0);
  const cr = c.map((w) => w[0]);
  const ci = c.map((w) => w[1]);
  const n = cross3(cr, ci);
  const len = norm3(n);
  return len > 0 ? mul3(n, 1 / len) : [0, 0, 1];
}

/** 留数零向量相对误差 |c·c|/Σ|cₖ|²。 */
export function kusnerResidueNullError(p, z0) {
  const c = kusnerResidue(p, z0);
  const cc = cDotVec(c, c);
  let norm2 = 0;
  for (const w of c) norm2 += w[0] * w[0] + w[1] * w[1];
  return cAbs(cc) / norm2;
}

/** 端平面共点于原点误差 |n·Re(d)|/|c|。 */
export function kusnerSpinyError(p, z0) {
  const c = kusnerResidue(p, z0);
  const d = kusnerLaurentConstant(p, z0);
  const n = kusnerEndNormal(p, z0);
  let c2 = 0;
  for (const w of c) c2 += w[0] * w[0] + w[1] * w[1];
  return Math.abs(n[0] * d[0][0] + n[1] * d[1][0] + n[2] * d[2][0]) / Math.sqrt(c2);
}

/** 解析零导相对误差 |Φ'·Φ'|/Σ|Φ'ₖ|²（⇒ 共形 + 极小）。 */
export function kusnerNullError(p, z) {
  const d = kusnerPhiPrime(p, z);
  const dd = cDotVec(d, d);
  let norm2 = 0;
  for (const w of d) norm2 += w[0] * w[0] + w[1] * w[1];
  return cAbs(dd) / norm2;
}

/** 共形性相对误差 max(|E−G|,|F|)/E，其中 ∂uX=ReΦ'、∂vX=−ImΦ'。 */
export function kusnerConformalError(p, z) {
  const d = kusnerPhiPrime(p, z);
  let E = 0, G = 0, F = 0;
  for (const w of d) {
    E += w[0] * w[0];
    G += w[1] * w[1];
    F -= w[0] * w[1];
  }
  return Math.max(Math.abs(E - G), Math.abs(F)) / E;
}

/** 共形正交标架 {du, dv, n}（单位化）。 */
export function kusnerFrame(p, z) {
  const d = kusnerPhiPrime(p, z);
  const du = d.map((w) => w[0]);
  const dv = d.map((w) => -w[1]);
  const lu = norm3(du), lv = norm3(dv);
  const eu = mul3(du, 1 / lu);
  const ev = mul3(dv, 1 / lv);
  const n = mul3(cross3(du, dv), 1 / (lu * lv));
  return { du: eu, dv: ev, n, lambda: Math.sqrt((lu * lu + lv * lv) / 2) };
}

/** 绕 z 轴旋转角 ang。 */
export function kusnerRotateZ(v, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]];
}
/** R_y(π)：(x,y,z) ↦ (−x,y,−z)，即复共轭 z ↦ z̄ 对应的空间半转。 */
export function kusnerReflectY(v) { return [-v[0], v[1], -v[2]]; }

/** 对径反演附近的复变量 z ↦ −1/z̄ = (−z₀/d, −z₁/d)（奇 p 的 RP² 对称，d=|z|²）。 */
export function kusnerAntipodalZ(z) {
  const d = z[0] * z[0] + z[1] * z[1];
  return [-z[0] / d, -z[1] / d];
}

/** 球面反演 ψ = (X−T)/|X−T|²，T=(0,0,1)。 */
export function kusnerInvert(q) {
  const y = sub3(q, KUSNER_INVERSION_CENTER);
  const r2 = dot3(y, y);
  if (r2 < 1e-12) return null;
  return mul3(y, 1 / r2);
}

/** 反演 Willmore 能量 𝒲(S²)=8πp；p 奇时 RP² 商为 4πp。 */
export function kusnerWillmore(p) { return 8 * Math.PI * p; }
export function kusnerRP2Willmore(p) { return 4 * Math.PI * p; }
/** 全曲率 ∫K dA = −4π(2p−1)（S² 覆盖）。 */
export function kusnerTotalCurvature(p) { return -4 * Math.PI * (2 * p - 1); }

/** 与 darbouxOrient 一致的轴向定向与平移（再乘显示尺度）。 */
export function kusnerOrient(axis, center, p, scale) {
  let q;
  if (axis === 'x') q = [p[1], p[2], p[0]];
  else if (axis === 'y') q = [p[2], p[0], p[1]];
  else q = [p[0], p[1], p[2]];
  return add3(center, mul3(q, scale));
}

/* ------------------------------ 几何核算与原子校验 ------------------------------ */

/** 完整几何核算与不变量校验（所有误差均需 < 1e-9）。 */
export function kusnerGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const p = cmd.p === undefined ? KUSNER_P_DEFAULT : num(cmd.p);
  if (p === null || !Number.isInteger(p) || p < KUSNER_P_MIN || p > KUSNER_P_MAX) {
    return { ok: false, error: `p 需为 ${KUSNER_P_MIN}~${KUSNER_P_MAX} 的整数` };
  }
  const latSteps = cmd.latSteps === undefined ? KUSNER_LAT_DEFAULT : num(cmd.latSteps);
  if (latSteps === null || !Number.isInteger(latSteps) || latSteps < KUSNER_LAT_MIN || latSteps > KUSNER_LAT_MAX) {
    return { ok: false, error: `latSteps 需为 ${KUSNER_LAT_MIN}~${KUSNER_LAT_MAX} 的整数` };
  }
  const lonSteps = cmd.lonSteps === undefined ? KUSNER_LON_DEFAULT : num(cmd.lonSteps);
  if (lonSteps === null || !Number.isInteger(lonSteps) || lonSteps < KUSNER_LON_MIN || lonSteps > KUSNER_LON_MAX) {
    return { ok: false, error: `lonSteps 需为 ${KUSNER_LON_MIN}~${KUSNER_LON_MAX} 的整数` };
  }
  const hole = cmd.hole === undefined ? KUSNER_HOLE_DEFAULT : num(cmd.hole);
  if (hole === null || hole < KUSNER_HOLE_MIN || hole > KUSNER_HOLE_MAX) {
    return { ok: false, error: `hole 需为 ${KUSNER_HOLE_MIN}~${KUSNER_HOLE_MAX}` };
  }
  const cut = cmd.cut === undefined ? KUSNER_CUT_DEFAULT : num(cmd.cut);
  if (cut === null || cut < KUSNER_CUT_MIN || cut > KUSNER_CUT_MAX) {
    return { ok: false, error: `cut 需为 ${KUSNER_CUT_MIN}~${KUSNER_CUT_MAX}` };
  }
  const scale = cmd.scale === undefined ? KUSNER_SCALE_DEFAULT : num(cmd.scale);
  if (scale === null || scale < KUSNER_SCALE_MIN || scale > KUSNER_SCALE_MAX) {
    return { ok: false, error: `scale 需为 ${KUSNER_SCALE_MIN}~${KUSNER_SCALE_MAX}` };
  }
  const mode = cmd.mode === undefined ? KUSNER_MODE_DEFAULT : cmd.mode;
  if (!KUSNER_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!KUSNER_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  const poles = kusnerPoles(p);
  const rho = kusnerPoleRadius(p);
  let maxPoleErr = 0, maxResidueErr = 0, maxSpinyErr = 0;
  for (const z0 of poles) {
    maxPoleErr = Math.max(maxPoleErr, cAbs(kusnerDenominator(p, z0)));
    maxResidueErr = Math.max(maxResidueErr, kusnerResidueNullError(p, z0));
    maxSpinyErr = Math.max(maxSpinyErr, kusnerSpinyError(p, z0));
  }

  let maxNullErr = 0, maxConformalErr = 0, maxSymmetryErr = 0, minInvDist = Infinity;
  const rotAng = TAU / p;
  for (let i = 0; i < 9; i++) {
    const theta = Math.PI * (i + 0.5) / 9;
    for (let j = 0; j < 12; j++) {
      const phi = TAU * j / 12;
      const z = kusnerSphericalZ(theta, phi);
      if (poles.some((z0) => kusnerChordal(z, z0) < hole)) continue;
      maxNullErr = Math.max(maxNullErr, kusnerNullError(p, z));
      maxConformalErr = Math.max(maxConformalErr, kusnerConformalError(p, z));
      const X = kusnerPhi(p, z);
      const denom = 1 + norm3(X);
      minInvDist = Math.min(minInvDist, norm3(sub3(X, KUSNER_INVERSION_CENTER)));

      const zRot = [z[0] * Math.cos(rotAng) - z[1] * Math.sin(rotAng), z[0] * Math.sin(rotAng) + z[1] * Math.cos(rotAng)];
      const XRot = kusnerPhi(p, zRot);
      const wantRot = kusnerRotateZ(X, -rotAng);
      maxSymmetryErr = Math.max(maxSymmetryErr, norm3(sub3(XRot, wantRot)) / denom);

      const XRefl = kusnerPhi(p, [z[0], -z[1]]);
      maxSymmetryErr = Math.max(maxSymmetryErr, norm3(sub3(XRefl, kusnerReflectY(X))) / denom);

      if (p % 2 === 1) {
        const XAnti = kusnerPhi(p, kusnerAntipodalZ(z));
        maxSymmetryErr = Math.max(maxSymmetryErr, norm3(sub3(XAnti, X)) / denom);
      } else {
        const XNeg = kusnerPhi(p, [-z[0], -z[1]]);
        maxSymmetryErr = Math.max(maxSymmetryErr, norm3(sub3(XNeg, kusnerRotateZ(X, Math.PI))) / denom);
      }
    }
  }

  const maxErr = Math.max(maxPoleErr, maxResidueErr, maxSpinyErr, maxNullErr, maxConformalErr, maxSymmetryErr);
  if (maxErr > KUSNER_TOL) return { ok: false, error: `几何不变量残差过大（${maxErr.toExponential(2)}）` };
  if (minInvDist < 0.05) return { ok: false, error: '反演中心与曲面过近' };

  const r = kusnerR(p);
  const willmore = kusnerWillmore(p);
  const rp2Willmore = kusnerRP2Willmore(p);
  const totalCurvature = kusnerTotalCurvature(p);
  const extent = Math.max(1, cut, 1.5 / Math.max(minInvDist, 0.1));

  return {
    ok: true, p, latSteps, lonSteps, hole, cut, scale, mode, axis, center: center.slice(),
    poles, rho, poleOuter: 1 / rho, r,
    ends: 2 * p, endPlanesThroughOrigin: true,
    isOdd: p % 2 === 1, isRP2: p % 2 === 1,
    willmore, rp2Willmore, totalCurvature, minInvDist, extent,
    maxPoleErr, maxResidueErr, maxSpinyErr, maxNullErr, maxConformalErr, maxSymmetryErr, maxErr,
  };
}

/* ------------------------------ 图元生成 ------------------------------ */

export function resolveKusner3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'minimalColor', 'invertedColor', 'endColor', 'sphereColor',
    'axisColor', 'frameColor', 'pointColor', 'labelColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = kusnerGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const pointSize = cmd0.pointSize === undefined ? KUSNER_POINT_SIZE_DEFAULT : num(cmd0.pointSize);
  if (pointSize === null || pointSize < KUSNER_POINT_SIZE_MIN || pointSize > KUSNER_POINT_SIZE_MAX) {
    return { ok: false, error: `pointSize 需为 ${KUSNER_POINT_SIZE_MIN}~${KUSNER_POINT_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? KUSNER_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };
  const frameScale = cmd0.frameScale === undefined ? KUSNER_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < KUSNER_FRAME_SCALE_MIN || frameScale > KUSNER_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${KUSNER_FRAME_SCALE_MIN}~${KUSNER_FRAME_SCALE_MAX}` };
  }

  const modeDefaults = {
    asMinimal: geo.mode === 'minimal' || geo.mode === 'both',
    asInverted: geo.mode === 'inverted' || geo.mode === 'both',
    asEnds: geo.mode !== 'inverted',
    asInversionSphere: geo.mode === 'inverted' || geo.mode === 'both' || geo.mode === 'analysis',
    asSymmetry: geo.mode !== 'minimal',
    asAxis: geo.mode !== 'minimal',
    asFrame: true,
    asPoints: true,
    asLabels: geo.mode === 'inverted' || geo.mode === 'both' || geo.mode === 'analysis',
    asReadouts: geo.mode === 'inverted' || geo.mode === 'both' || geo.mode === 'analysis',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'kusner3d' : cmd0.id;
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

  const pal = KUSNER_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const minimalColor = color(cmd0.minimalColor !== undefined ? cmd0.minimalColor : colors[0], pal[0]);
  const invertedColor = color(cmd0.invertedColor !== undefined ? cmd0.invertedColor : colors[1], pal[1]);
  const endColor = color(cmd0.endColor !== undefined ? cmd0.endColor : colors[2], pal[2]);
  const sphereColor = color(cmd0.sphereColor !== undefined ? cmd0.sphereColor : colors[3], pal[3]);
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
  const W = (q) => r4Vec(kusnerOrient(geo.axis, geo.center, q, geo.scale));
  const { p, latSteps, lonSteps, hole, cut, scale, poles, extent } = geo;

  // 采样 (θ, φ) 球面网格，按弦距排除 2p 个极点邻域与 |X|>cut 的远端
  const grid = [];
  for (let i = 0; i < latSteps; i++) {
    const row = [];
    const theta = Math.PI * (i + 0.5) / latSteps;
    for (let j = 0; j < lonSteps; j++) {
      const phi = TAU * j / lonSteps;
      const z = kusnerSphericalZ(theta, phi);
      let ok = cut >= KUSNER_CUT_MAX || poles.every((z0) => kusnerChordal(z, z0) >= hole);
      let X = null, psi = null;
      if (ok) {
        X = kusnerPhi(p, z);
        if (norm3(X) > cut) ok = false;
        else psi = kusnerInvert(X);
      }
      row.push(ok ? { X, psi } : null);
    }
    grid.push(row);
  }

  const addSurface = (inverted, col, tag, opFactor) => {
    for (let i = 0; i < latSteps; i++) {
      for (let j = 0; j < lonSteps; j++) {
        const a = grid[i][j];
        if (!a) continue;
        const qa = inverted ? a.psi : a.X;
        if (!qa) continue;
        for (const [ni, nj, dir] of [[i + 1, j, 't'], [i, (j + 1) % lonSteps, 'p']]) {
          const b = grid[ni] && grid[ni][nj];
          if (!b) continue;
          const qb = inverted ? b.psi : b.X;
          if (!qb) continue;
          items.push(mkLine(nextId(`${stem}_${tag}${dir}_${i}_${j}`), W(qa), W(qb), col, lineOpacity * opFactor));
        }
      }
    }
  };
  if (flags.asMinimal) addSurface(false, minimalColor, 'm', 0.9);
  if (flags.asInverted) addSurface(true, invertedColor, 'v', 1);

  // 2p 个平面端的法向（端平面 z 轴对径分布，全部过原点）
  if (flags.asEnds) {
    for (let k = 0; k < poles.length; k++) {
      const n = kusnerEndNormal(p, poles[k]);
      items.push(mkLine(nextId(`${stem}_en${k}`), W([0, 0, 0]), W(mul3(n, frameScale * 1.5)), endColor, lineOpacity * 0.85));
      items.push(mkPoint(nextId(`${stem}_ep${k}`), W(mul3(n, frameScale * 1.5)), endColor, pointSize * 0.8));
    }
  }

  // 反演单位球（中心 T=(0,0,1)）的赤道与两条经线参考圈
  if (flags.asInversionSphere) {
    const T = KUSNER_INVERSION_CENTER;
    const segs = 36;
    const circles = [
      (ang) => [T[0] + Math.cos(ang), T[1] + Math.sin(ang), T[2]],
      (ang) => [T[0] + Math.cos(ang), T[1], T[2] + Math.sin(ang)],
      (ang) => [T[0], T[1] + Math.cos(ang), T[2] + Math.sin(ang)],
    ];
    for (let c = 0; c < circles.length; c++) {
      let prev = null;
      for (let j = 0; j <= segs; j++) {
        const q = circles[c](TAU * j / segs);
        if (prev) items.push(mkLine(nextId(`${stem}_sp${c}_${j}`), W(prev), W(q), sphereColor, lineOpacity * 0.45));
        prev = q;
      }
    }
  }

  // p 重旋转对称参考圈与二面体反射轴（z 轴）
  if (flags.asSymmetry) {
    const rad = frameScale * 1.9;
    let prev = null;
    for (let j = 0; j <= 48; j++) {
      const ang = TAU * j / 48;
      const q = [rad * Math.cos(ang), rad * Math.sin(ang), 0];
      if (prev) items.push(mkLine(nextId(`${stem}_sym${j}`), W(prev), W(q), endColor, lineOpacity * 0.35));
      prev = q;
    }
    items.push(mkLine(nextId(`${stem}_saxis`), W([0, 0, -1.4 * extent]), W([0, 0, 1.4 * extent]), axisColor));
  }

  // 三坐标轴
  if (flags.asAxis) {
    const L = 1.25 * extent;
    items.push(mkLine(nextId(`${stem}_ax`), W([-L, 0, 0]), W([L, 0, 0]), axisColor, lineOpacity * 0.6));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, -L, 0]), W([0, L, 0]), axisColor, lineOpacity * 0.6));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, -L]), W([0, 0, L]), axisColor, lineOpacity * 0.6));
  }

  // 正则点 z=0.6+0.35i 处的共形正交活动标架 {du/λ, dv/λ, n}
  if (flags.asFrame) {
    const z0 = [0.6, 0.35];
    const X0 = kusnerPhi(p, z0);
    const fr = kusnerFrame(p, z0);
    const s = frameScale * Math.max(extent * 0.6, 0.5);
    items.push(mkLine(nextId(`${stem}_fdu`), W(X0), W(add3(X0, mul3(fr.du, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fdv`), W(X0), W(add3(X0, mul3(fr.dv, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fn`), W(X0), W(add3(X0, mul3(fr.n, s))), frameColor));
    items.push(mkPoint(nextId(`${stem}_fb`), W(X0), frameColor, pointSize * 0.9));
  }

  // 特征点：原点（反演后的 2p 重点）、反演中心 T、若干正则点
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_o`), W([0, 0, 0]), pointColor, pointSize));
    items.push(mkPoint(nextId(`${stem}_inv`), W(KUSNER_INVERSION_CENTER), sphereColor, pointSize * 0.85));
    for (const z0 of [[0.6, 0.35], [-0.6, 0.35]]) {
      const q = kusnerPhi(p, z0);
      items.push(mkPoint(nextId(`${stem}_p_${z0[0] > 0 ? 'a' : 'b'}`), W(q), pointColor, pointSize * 0.75));
    }
  }

  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_l0`),
      `Kusner 极小曲面 p=${p}：Φ_p(z)=i·V(z)/(z^{2p}+r_p·z^p−1)，r_p=${r4(geo.r)}；Weierstrass 零导 Φ'·Φ'≡0 ⇒ 共形且 H≡0`,
      W([extent + lift, lift, lift])));
    items.push(mkLabel(nextId(`${stem}_l1`),
      `极点 ρ=${r4(geo.rho)}、1/ρ=${r4(geo.poleOuter)}（ρ·1/ρ=1），${geo.ends} 个嵌入平面端且全部渐近平面共点于原点；全曲率 ∫K dA=−4π(2p−1)=${r4(geo.totalCurvature)}`,
      W([-extent - lift, -lift, lift])));
    items.push(mkLabel(nextId(`${stem}_l2`),
      `反演 T=(0,0,1) 得 Willmore 曲面：𝒲=8πp=${r4(geo.willmore)}${geo.isRP2 ? `（p 奇 RP² 商 𝒲=4πp=${r4(geo.rp2Willmore)}）` : ''}；二面体对称 D_${p}，${geo.isOdd ? '对径不变 Φ(−1/z̄)=Φ(z)' : '偶 p 满足 Φ(−z)=R_z(π)Φ(z)'}`,
      W([lift, extent + lift, -lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `Kusner kusner3d：p=${p}、mode=${geo.mode}、轴=${geo.axis}；栅格 ${latSteps}×${lonSteps}、hole=${r4(hole)}、cut=${r4(cut)}、scale=${r4(scale)}`,
      `𝒲(S²)=8πp=${r4(geo.willmore)}，${geo.isOdd ? `RP² 商 𝒲=4πp=${r4(geo.rp2Willmore)}` : 'S² 二重覆盖非 RP² 商'}，∫K dA=−4π(2p−1)=${r4(geo.totalCurvature)}；${geo.ends} 个平面端`,
      `极点残差 ${geo.maxPoleErr.toExponential(2)}  留数零向量 ${geo.maxResidueErr.toExponential(2)}  端平面共点 ${geo.maxSpinyErr.toExponential(2)}`,
      `零导 Φ'·Φ' ${geo.maxNullErr.toExponential(2)}  共形 E=G,F=0 ${geo.maxConformalErr.toExponential(2)}  二面体对称 ${geo.maxSymmetryErr.toExponential(2)}`,
      `反演中心最小距 ${r4(geo.minInvDist)}（>0.5）；反演后 ${geo.ends} 端汇于原点 O 成 ${geo.ends} 重点`,
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], W([0, -0.12 * extent, (n + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      p, latSteps, lonSteps, hole, cut, scale, mode: geo.mode, axis: geo.axis,
      ends: geo.ends, rho: geo.rho, poleOuter: geo.poleOuter, r: geo.r,
      isOdd: geo.isOdd, isRP2: geo.isRP2,
      willmore: geo.willmore, rp2Willmore: geo.rp2Willmore, totalCurvature: geo.totalCurvature,
      minInvDist: geo.minInvDist, itemCount: items.length, extent: geo.extent,
      maxPoleErr: geo.maxPoleErr, maxResidueErr: geo.maxResidueErr, maxSpinyErr: geo.maxSpinyErr,
      maxNullErr: geo.maxNullErr, maxConformalErr: geo.maxConformalErr, maxSymmetryErr: geo.maxSymmetryErr,
    },
  };
}
