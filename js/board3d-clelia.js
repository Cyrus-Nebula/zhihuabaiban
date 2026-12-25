/**
 * 立体画板「克利利亚曲线」（cleliacurve3d · D117 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（Clelia curve / 球面螺旋 / spherical spiral，空间闭曲线族）：
 *   球面半径 R>0，经度绕数 p∈Z⁺、纬度绕数 q∈Z⁺ 且 gcd(p,q)=1（单次覆盖），
 *   记 k=q/p，参数 t∈[0, 2πp]（经度 θ=t，纬度 φ=k t）：
 *     P(t) = R (cos φ cos θ, cos φ sin θ, sin φ)，|P(t)| ≡ R（逐点落于球面）。
 *   闭合性 P(t+2πp)=P(t)（θ 增 2πp、φ 增 2πq，均为整周）；纬度-经度线性关系 φ=(q/p)θ。
 *
 *   取球坐标正交标架 er=(c cosθ, c sinθ, s)、eθ=(−sinθ, cosθ, 0)、
 *   eφ=(−s cosθ, −s sinθ, c)，s=sin φ、c=cos φ、A=k²+c²：
 *     P'  /R = c eθ + k eφ
 *     P'' /R = −A er − 2k s eθ + c s eφ
 *     P'''/R = 3k s c er − c(1+3k²) eθ − k(k²+3s²) eφ
 *   速度 |P'| = R√A，切向 T=(c eθ + k eφ)/√A。
 *   记 D = s²(c²+2k²)² + A³（恒 >0，因 k>0 ⇒ A>0，故 D≥A³）：
 *     P'×P'' = R²[ s(c²+2k²) er − kA eθ + cA eφ ]，|P'×P''| = R²√D
 *     B = (P'×P'')/|P'×P''|，N = B×T（Frenet 主法向）
 *     κ = √D / (R A^{3/2})，τ = k c [ (1+k²)(1+2k²) + s²(k²−1) ] / (R D)
 *   由 D = A³ + s²(c²+2k²)² ≥ A³ 得 κ ≥ 1/R（等号仅在赤道 φ=0 处，此时为球大圆切触）；
 *   Meusnier 定理 N·er = −A^{3/2}/√D ⇒ κ(N·er) ≡ −1/R（球面法曲率恒为 1/R，
 *   主法向朝球心一侧）；测地曲率 kg=√(κ²−1/R²)=|s|(c²+2k²)/(R A^{3/2})。
 *   弧长 L=R∫₀^{2πp}√(k²+cos²(k t))dt（椭圆积分，无初等闭式，以 128/256 级
 *   复合 Simpson + Richardson 外推核对，并与高密折线长度独立对照）；
 *   总曲率 ∮κ ds = ∫₀^{2πp}√D/A dt ≥ 2π（Fenchel 定理，同以两级 Simpson 核对）。
 *
 * 与既有命令区别：loxodrome3d（球面斜驶线/等角航线，纬度与经度成 ln tan 关系、
 * 非闭合、恒角交经线）、torusknot3d（环面结 T(p,q)，位于环面而非球面）、
 * helix3d（圆柱螺旋，不闭合）、greatcircle3d（单一大圆，q=0 退化情形）、
 * spherezone3d / sphericaltriangle3d（球面片区而非球面曲线）。
 * cleliacurve3d 专补「球面闭曲线 / 纬度-经度线性缠绕 (p,q) / Frenet 曲率挠率闭式 /
 * κ≥1/R 与 κ(N·er)=−1/R / 椭圆积分弧长与 Fenchel 总曲率」考点。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

/** 参数边界与默认 */
export const CLELIA_R_DEFAULT = 2;
export const CLELIA_R_MIN = 0.5;
export const CLELIA_R_MAX = 8;
export const CLELIA_P_DEFAULT = 3;
export const CLELIA_P_MIN = 1;
export const CLELIA_P_MAX = 12;
export const CLELIA_Q_DEFAULT = 1;
export const CLELIA_Q_MIN = 1;
export const CLELIA_Q_MAX = 12;
export const CLELIA_STEPS_DEFAULT = 360;
export const CLELIA_STEPS_MIN = 60;
export const CLELIA_STEPS_MAX = 1440;
export const CLELIA_MERIDIANS_DEFAULT = 6;
export const CLELIA_MERIDIANS_MIN = 2;
export const CLELIA_MERIDIANS_MAX = 16;
export const CLELIA_PARALLELS_DEFAULT = 4;
export const CLELIA_PARALLELS_MIN = 2;
export const CLELIA_PARALLELS_MAX = 12;
export const CLELIA_MERIDIAN_SEGS = 24;
export const CLELIA_PARALLEL_SEGS = 32;
export const CLELIA_EQUATOR_SEGS = 96;
export const CLELIA_QUAD_LO = 128;
export const CLELIA_QUAD_HI = 256;
export const CLELIA_POLYLINE_N = 4096;
export const CLELIA_DIFF_H = 5e-4;
export const CLELIA_CHECK_N = 36;
export const CLELIA_SPHERE_TOL = 1e-9;
export const CLELIA_FRENET_TOL = 2e-4;
export const CLELIA_QUAD_TOL = 1e-3;
export const CLELIA_MODE_DEFAULT = 'both';
export const CLELIA_MODES = Object.freeze(['both', 'curve', 'sphere', 'frame']);
export const CLELIA_AXES = Object.freeze(['x', 'y', 'z']);
export const CLELIA_VERTEX_SIZE_DEFAULT = 0.09;
export const CLELIA_VERTEX_SIZE_MIN = 0.01;
export const CLELIA_VERTEX_SIZE_MAX = 1;
export const CLELIA_LABEL_LIFT_DEFAULT = 0.15;
export const CLELIA_FRAME_SCALE_DEFAULT = 0.6;
export const CLELIA_FRAME_SCALE_MIN = 0.1;
export const CLELIA_FRAME_SCALE_MAX = 3;
export const CLELIA_COLORS = Object.freeze([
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
const unit3 = (a) => mul3(a, 1 / norm3(a));

/** 局部坐标 (x,y,z) 依轴映射到世界坐标；中心为 center */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/** 最大公约数（正整数的单次覆盖判定） */
export function cleliaGcd(a, b) {
  let x = Math.abs(Math.trunc(a)), y = Math.abs(Math.trunc(b));
  while (y !== 0) { const t = x % y; x = y; y = t; }
  return x;
}

/** 闭合周期 T = 2πp */
export function cleliaPeriod(p) {
  return TAU * p;
}

/** 纬度/经度比 k = q/p */
export function cleliaK(p, q) {
  return q / p;
}

/** 参数 t 处的经度 θ 与纬度 φ */
export function cleliaSpherical(p, q, t) {
  return { theta: t, phi: (q / p) * t };
}

/** 局部直角坐标上的 Clelia 曲线点 */
export function cleliaPoint(R, p, q, t) {
  const phi = (q / p) * t;
  const c = Math.cos(phi);
  return [R * c * Math.cos(t), R * c * Math.sin(t), R * Math.sin(phi)];
}

/** 解析球坐标标架、一二三阶导、Frenet 标架与曲率/挠率/测地曲率 */
export function cleliaBasis(R, p, q, t) {
  const k = q / p;
  const theta = t, phi = k * t;
  const s = Math.sin(phi), c = Math.cos(phi);
  const ct = Math.cos(theta), st = Math.sin(theta);
  const A = k * k + c * c;
  const D = s * s * Math.pow(c * c + 2 * k * k, 2) + A * A * A;
  const sqrtA = Math.sqrt(A), sqrtD = Math.sqrt(D);

  const er = [c * ct, c * st, s];
  const etheta = [-st, ct, 0];
  const ephi = [-s * ct, -s * st, c];
  const P = mul3(er, R);

  const v1 = add3(mul3(etheta, c), mul3(ephi, k));
  const v2 = add3(add3(mul3(er, -A), mul3(etheta, -2 * k * s)), mul3(ephi, c * s));
  const v3 = add3(add3(mul3(er, 3 * k * s * c), mul3(etheta, -c * (1 + 3 * k * k))),
    mul3(ephi, -k * (k * k + 3 * s * s)));
  const dP = mul3(v1, R), d2P = mul3(v2, R), d3P = mul3(v3, R);

  const speed = R * sqrtA;
  const T = mul3(v1, 1 / sqrtA);
  const cr = cross3(dP, d2P);
  const B = unit3(cr);
  const N = unit3(cross3(B, T));
  const kappa = sqrtD / (R * Math.pow(A, 1.5));
  const tau = k * c * ((1 + k * k) * (1 + 2 * k * k) + s * s * (k * k - 1)) / (R * D);
  const kg = Math.abs(s) * (c * c + 2 * k * k) / (R * Math.pow(A, 1.5));
  return {
    theta, phi, P, er, etheta, ephi, dP, d2P, d3P, speed,
    T, N, B, crossNorm: norm3(cr), kappa, tau, kg, kn: kappa * dot3(N, er), A, D,
  };
}

/** 固定步长中心差分独立复算一/二/三阶导与 Frenet 曲率/挠率 */
export function cleliaCurvatureFD(R, p, q, t, h = CLELIA_DIFF_H) {
  const Pm2 = cleliaPoint(R, p, q, t - 2 * h), Pm1 = cleliaPoint(R, p, q, t - h);
  const P0 = cleliaPoint(R, p, q, t);
  const Pp1 = cleliaPoint(R, p, q, t + h), Pp2 = cleliaPoint(R, p, q, t + 2 * h);
  const dP = mul3(sub3(Pp1, Pm1), 1 / (2 * h));
  const d2P = mul3(add3(sub3(Pp1, mul3(P0, 2)), Pm1), 1 / (h * h));
  const d3P = mul3(add3(sub3(Pp2, mul3(Pp1, 2)), sub3(mul3(Pm1, 2), Pm2)), 1 / (2 * h * h * h));
  const cr = cross3(dP, d2P);
  const crNorm = norm3(cr);
  const speed = norm3(dP);
  const T = unit3(dP);
  const B = unit3(cr);
  const N = unit3(cross3(B, T));
  return {
    dP, d2P, d3P, speed, T, N, B,
    kappa: crNorm / Math.pow(speed, 3),
    tau: dot3(cr, d3P) / (crNorm * crNorm),
  };
}

/** 球面归属残差 | |P| − R | */
export function cleliaSphereResidual(R, p, q, t) {
  return Math.abs(norm3(cleliaPoint(R, p, q, t)) - R);
}

/** 闭合残差 |P(t+2πp) − P(t)| */
export function cleliaClosureResidual(R, p, q, t) {
  return norm3(sub3(cleliaPoint(R, p, q, t + cleliaPeriod(p)), cleliaPoint(R, p, q, t)));
}

/** 纬度-经度线性关系残差 |φ − (q/p)θ| */
export function cleliaLatLonResidual(p, q, t) {
  const { theta, phi } = cleliaSpherical(p, q, t);
  return Math.abs(phi - (q / p) * theta);
}

/** Meusnier 定理残差 |κ(N·er) + 1/R|（球面法曲率恒 1/R，主法向朝球心一侧） */
export function cleliaMeusnierResidual(R, p, q, t) {
  const b = cleliaBasis(R, p, q, t);
  return Math.abs(b.kn + 1 / R);
}

/** 复合 Simpson 弧长 L = R∫₀^{2πp}√(k²+cos²(k t)) dt */
export function cleliaArcLengthSimpson(R, p, q, steps = CLELIA_QUAD_HI) {
  const k = q / p, T = cleliaPeriod(p), h = T / steps;
  const f = (t) => Math.sqrt(k * k + Math.pow(Math.cos(k * t), 2));
  let sum = f(0) + f(T);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * f(i * h);
  return R * (h / 3) * sum;
}

/** 高密折线弧长（独立数值对照，恒 ≤ 精确弧长） */
export function cleliaPolylineLength(R, p, q, steps = CLELIA_POLYLINE_N) {
  const T = cleliaPeriod(p), h = T / steps;
  let prev = cleliaPoint(R, p, q, 0), sum = 0;
  for (let i = 1; i <= steps; i++) {
    const cur = cleliaPoint(R, p, q, i * h);
    sum += norm3(sub3(cur, prev));
    prev = cur;
  }
  return sum;
}

/** 复合 Simpson 总曲率 ∮κ ds = ∫₀^{2πp}√D/A dt */
export function cleliaTotalCurvatureSimpson(R, p, q, steps = CLELIA_QUAD_HI) {
  const k = q / p, T = cleliaPeriod(p), h = T / steps;
  const f = (t) => {
    const s = Math.sin(k * t), c = Math.cos(k * t);
    const A = k * k + c * c;
    return Math.sqrt(s * s * Math.pow(c * c + 2 * k * k, 2) + A * A * A) / A;
  };
  let sum = f(0) + f(T);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * f(i * h);
  return (h / 3) * sum;
}

/** 几何参数解与逐项原子守恒校验 */
export function cleliaGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !CLELIA_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? CLELIA_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !CLELIA_MODES.includes(mode)) {
    return { ok: false, error: 'mode 需为 both/curve/sphere/frame' };
  }

  const readRange = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isFinite(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max}` };
    }
    return { ok: true, val };
  };
  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const rngR = readRange('R', CLELIA_R_DEFAULT, CLELIA_R_MIN, CLELIA_R_MAX);
  if (!rngR.ok) return rngR;
  const intP = intParam('p', CLELIA_P_DEFAULT, CLELIA_P_MIN, CLELIA_P_MAX);
  if (!intP.ok) return intP;
  const intQ = intParam('q', CLELIA_Q_DEFAULT, CLELIA_Q_MIN, CLELIA_Q_MAX);
  if (!intQ.ok) return intQ;
  if (cleliaGcd(intP.val, intQ.val) !== 1) return { ok: false, error: 'p 与 q 需互质以保证单次覆盖' };
  const intSteps = intParam('steps', CLELIA_STEPS_DEFAULT, CLELIA_STEPS_MIN, CLELIA_STEPS_MAX);
  if (!intSteps.ok) return intSteps;
  const intMer = intParam('meridians', CLELIA_MERIDIANS_DEFAULT, CLELIA_MERIDIANS_MIN, CLELIA_MERIDIANS_MAX);
  if (!intMer.ok) return intMer;
  const intPar = intParam('parallels', CLELIA_PARALLELS_DEFAULT, CLELIA_PARALLELS_MIN, CLELIA_PARALLELS_MAX);
  if (!intPar.ok) return intPar;

  // 逐参数点：球面归属、闭合、线性纬度-经度、解析导数/速度/Frenet 标架与中心差分独立复算、
  // Meusnier 法曲率、测地曲率、κ≥1/R 下界
  let sphereErr = 0, closureErr = 0, latLonErr = 0, derivErr = 0, speedErr = 0;
  let frenetErr = 0, curvErr = 0, torsionErr = 0, meusnierErr = 0, kgErr = 0, kLowerErr = 0;
  let kappaMin = Infinity, kappaMax = -Infinity, tauMin = Infinity, tauMax = -Infinity;
  const R = rngR.val, p = intP.val, q = intQ.val;
  const steps = intSteps.val, meridians = intMer.val, parallels = intPar.val;
  const period = cleliaPeriod(p);
  for (let i = 0; i < CLELIA_CHECK_N; i++) {
    const t = (i + 0.5) * period / CLELIA_CHECK_N;
    const b = cleliaBasis(R, p, q, t);
    const fd = cleliaCurvatureFD(R, p, q, t);
    sphereErr = Math.max(sphereErr, cleliaSphereResidual(R, p, q, t));
    closureErr = Math.max(closureErr, cleliaClosureResidual(R, p, q, t));
    latLonErr = Math.max(latLonErr, cleliaLatLonResidual(p, q, t));
    derivErr = Math.max(derivErr,
      norm3(sub3(b.dP, fd.dP)) / Math.max(1, norm3(b.dP)),
      norm3(sub3(b.d2P, fd.d2P)) / Math.max(1, norm3(b.d2P)),
      norm3(sub3(b.d3P, fd.d3P)) / Math.max(1, norm3(b.d3P)));
    speedErr = Math.max(speedErr, Math.abs(b.speed - fd.speed) / b.speed);
    frenetErr = Math.max(frenetErr,
      Math.abs(norm3(b.T) - 1), Math.abs(norm3(b.N) - 1), Math.abs(norm3(b.B) - 1),
      Math.abs(dot3(b.T, b.N)), Math.abs(dot3(b.T, b.B)), Math.abs(dot3(b.N, b.B)),
      norm3(sub3(b.B, cross3(b.T, b.N))),
      norm3(sub3(b.T, fd.T)), norm3(sub3(b.N, fd.N)), norm3(sub3(b.B, fd.B)));
    curvErr = Math.max(curvErr, Math.abs(b.kappa - fd.kappa) / b.kappa);
    torsionErr = Math.max(torsionErr, Math.abs(b.tau - fd.tau) / Math.max(1, Math.abs(b.tau)));
    meusnierErr = Math.max(meusnierErr, cleliaMeusnierResidual(R, p, q, t));
    kgErr = Math.max(kgErr, Math.abs(b.kg - Math.sqrt(Math.max(0, b.kappa * b.kappa - 1 / (R * R)))));
    kLowerErr = Math.max(kLowerErr, Math.max(0, 1 / R - b.kappa));
    kappaMin = Math.min(kappaMin, b.kappa);
    kappaMax = Math.max(kappaMax, b.kappa);
    tauMin = Math.min(tauMin, b.tau);
    tauMax = Math.max(tauMax, b.tau);
  }

  // 两级复合 Simpson + Richardson 外推与高密折线独立对照
  const arcLo = cleliaArcLengthSimpson(R, p, q, CLELIA_QUAD_LO);
  const arcHi = cleliaArcLengthSimpson(R, p, q, CLELIA_QUAD_HI);
  const arcLength = (16 * arcHi - arcLo) / 15;
  const polyLength = cleliaPolylineLength(R, p, q, CLELIA_POLYLINE_N);
  const arcPolyErr = Math.abs(arcLength - polyLength) / arcLength;
  const arcQuadErr = Math.abs(arcLength - arcHi) / arcLength;
  const totalCurvLo = cleliaTotalCurvatureSimpson(R, p, q, CLELIA_QUAD_LO);
  const totalCurvHi = cleliaTotalCurvatureSimpson(R, p, q, CLELIA_QUAD_HI);
  const totalCurvature = (16 * totalCurvHi - totalCurvLo) / 15;
  const fenchelErr = Math.max(0, TAU - totalCurvature) / TAU;

  const checks = {
    sphereErr, closureErr, latLonErr, derivErr, speedErr, frenetErr,
    curvErr, torsionErr, meusnierErr, kgErr, kLowerErr,
    arcPolyErr, arcQuadErr, fenchelErr,
  };
  const limits = {
    frenetErr: CLELIA_FRENET_TOL, derivErr: CLELIA_FRENET_TOL,
    speedErr: 1e-5, curvErr: CLELIA_FRENET_TOL, torsionErr: CLELIA_FRENET_TOL,
    arcPolyErr: CLELIA_QUAD_TOL, arcQuadErr: CLELIA_QUAD_TOL, fenchelErr: CLELIA_QUAD_TOL,
  };
  for (const [key, val] of Object.entries(checks)) {
    const limit = limits[key] !== undefined ? limits[key] : CLELIA_SPHERE_TOL;
    if (!Number.isFinite(val) || val > limit) return { ok: false, error: `守恒校验失败：${key}=${val} 超出容差` };
  }

  return {
    ok: true, R, p, q, k: q / p,
    axis, center, mode, steps, meridians, parallels,
    period, arcLength, arcLo, arcHi, polyLength, totalCurvature, totalCurvLo, totalCurvHi,
    kappaMin, kappaMax, tauMin, tauMax, checks,
  };
}

/** 完整命令解：参数校验 + 守恒原子校验 + 图元生成（只读 cmd/state） */
export function resolveClelia3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'curveColor', 'sphereColor', 'equatorColor', 'axisColor',
    'frameColor', 'pointColor', 'labelColor', 'centerColor', 'meridianColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = cleliaGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? CLELIA_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < CLELIA_VERTEX_SIZE_MIN || vertexSize > CLELIA_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${CLELIA_VERTEX_SIZE_MIN}~${CLELIA_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? CLELIA_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = cmd0.frameScale === undefined ? CLELIA_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < CLELIA_FRAME_SCALE_MIN || frameScale > CLELIA_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${CLELIA_FRAME_SCALE_MIN}~${CLELIA_FRAME_SCALE_MAX}` };
  }
  const frameT = cmd0.frameT === undefined ? 0.6 : num(cmd0.frameT);
  if (frameT === null || !Number.isFinite(frameT) || frameT < 0 || frameT > geo.period) {
    return { ok: false, error: `frameT 需为 0~${r4(geo.period)}` };
  }

  const modeDefaults = {
    asCurve: geo.mode === 'both' || geo.mode === 'curve',
    asSphere: geo.mode === 'both' || geo.mode === 'sphere',
    asEquator: geo.mode === 'both' || geo.mode === 'sphere',
    asAxis: geo.mode === 'both' || geo.mode === 'frame',
    asFrame: geo.mode === 'both' || geo.mode === 'frame',
    asPoints: geo.mode === 'both' || geo.mode === 'frame',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'cleliacurve3d' : cmd0.id;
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

  const pal = CLELIA_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const curveColor = color(cmd0.curveColor !== undefined ? cmd0.curveColor : colors[0], pal[0]);
  const sphereColor = color(cmd0.sphereColor !== undefined ? cmd0.sphereColor : colors[1], pal[1]);
  const meridianColor = color(cmd0.meridianColor !== undefined ? cmd0.meridianColor : colors[2], pal[2]);
  const equatorColor = color(cmd0.equatorColor !== undefined ? cmd0.equatorColor : colors[3], pal[3]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[4], pal[4]);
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
  const { R, p, q, axis, center, steps, meridians, parallels, period } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const curveAt = (t) => r4Vec(W(...cleliaPoint(R, p, q, t)));
  const sphereAt = (phi, theta) => r4Vec(W(
    R * Math.cos(phi) * Math.cos(theta),
    R * Math.cos(phi) * Math.sin(theta),
    R * Math.sin(phi)
  ));

  // 主闭曲线 P(t)，t∈[0,2πp] 单次覆盖
  if (flags.asCurve) {
    const h = period / steps;
    for (let i = 0; i < steps; i++) {
      items.push(mkLine(nextId(`${stem}_cv_${i}`.slice(0, 64)), curveAt(i * h), curveAt((i + 1) * h), curveColor));
    }
  }

  // 参考球面经纬网：经线 θ=const（φ∈[−π/2,π/2]）与纬圈 φ=const（θ∈[0,2π]）
  if (flags.asSphere) {
    for (let m = 0; m < meridians; m++) {
      const theta = TAU * m / meridians;
      for (let j = 0; j < CLELIA_MERIDIAN_SEGS; j++) {
        const phiA = -Math.PI / 2 + Math.PI * j / CLELIA_MERIDIAN_SEGS;
        const phiB = -Math.PI / 2 + Math.PI * (j + 1) / CLELIA_MERIDIAN_SEGS;
        items.push(mkLine(nextId(`${stem}_mer_${m}_${j}`.slice(0, 64)), sphereAt(phiA, theta), sphereAt(phiB, theta), meridianColor));
      }
    }
    for (let l = 0; l < parallels; l++) {
      const phi = -Math.PI / 2 + Math.PI * (l + 1) / (parallels + 1);
      for (let j = 0; j < CLELIA_PARALLEL_SEGS; j++) {
        const thA = TAU * j / CLELIA_PARALLEL_SEGS, thB = TAU * (j + 1) / CLELIA_PARALLEL_SEGS;
        items.push(mkLine(nextId(`${stem}_par_${l}_${j}`.slice(0, 64)), sphereAt(phi, thA), sphereAt(phi, thB), sphereColor));
      }
    }
  }

  // 赤道大圆与一条本初经线（纬度 φ=0 时 κ=1/R、kg=0 的参照）
  if (flags.asEquator) {
    for (let j = 0; j < CLELIA_EQUATOR_SEGS; j++) {
      const thA = TAU * j / CLELIA_EQUATOR_SEGS, thB = TAU * (j + 1) / CLELIA_EQUATOR_SEGS;
      items.push(mkLine(nextId(`${stem}_eq_${j}`.slice(0, 64)), sphereAt(0, thA), sphereAt(0, thB), equatorColor));
    }
    for (let j = 0; j < CLELIA_MERIDIAN_SEGS; j++) {
      const phiA = -Math.PI / 2 + Math.PI * j / CLELIA_MERIDIAN_SEGS;
      const phiB = -Math.PI / 2 + Math.PI * (j + 1) / CLELIA_MERIDIAN_SEGS;
      items.push(mkLine(nextId(`${stem}_prm_${j}`.slice(0, 64)), sphereAt(phiA, 0), sphereAt(phiB, 0), equatorColor));
    }
  }

  // 球心、极轴与半径示意
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax_z`.slice(0, 64)), r4Vec(W(0, 0, -R)), r4Vec(W(0, 0, R)), axisColor));
    items.push(mkLine(nextId(`${stem}_rad`.slice(0, 64)), r4Vec(W(0, 0, 0)), curveAt(frameT), axisColor));
  }

  // frameT 处 Frenet 活动标架（T 切向 / N 主法向 / B 副法向）
  const fr = cleliaBasis(R, p, q, frameT);
  const frameBase = curveAt(frameT);
  if (flags.asFrame) {
    for (const [tag, dir] of [['t', fr.T], ['n', fr.N], ['b', fr.B]]) {
      const tip = r4Vec(W(
        fr.P[0] + frameScale * dir[0],
        fr.P[1] + frameScale * dir[1],
        fr.P[2] + frameScale * dir[2]
      ));
      items.push(mkLine(nextId(`${stem}_f${tag}`.slice(0, 64)), frameBase, tip, frameColor));
    }
  }

  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_F`.slice(0, 64)), frameBase, pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), centerColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_S`.slice(0, 64)), curveAt(0), pointColor, vertexSize));
    // 纬度极值点 φ=π/2+2πj（j=0..q−1），与 q 一一对应
    for (let j = 0; j < q; j++) {
      const tMax = (Math.PI / 2 + TAU * j) / geo.k;
      if (tMax >= 0 && tMax <= period) {
        items.push(mkPoint(nextId(`${stem}_N${j}`.slice(0, 64)), curveAt(tMax), pointColor, vertexSize));
      }
    }
  }

  const lift = (q0, n) => {
    const z = q0.slice();
    z[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
    return r4Vec(z);
  };
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(t=${r4(frameT)})：θ=${r4(fr.theta)}，φ=${r4(fr.phi)}=(q/p)θ，κ=${r4(fr.kappa)}、τ=${r4(fr.tau)}`, lift(frameBase, 1)));
    items.push(mkLabel(nextId(`${stem}_lS`.slice(0, 64)), `起点 P(0)=(R,0,0)，闭合周期 T=2πp=${r4(period)}（gcd(p,q)=1 单次覆盖）`, lift(curveAt(0), 1)));
    items.push(mkLabel(nextId(`${stem}_lE`.slice(0, 64)), `赤道交点处 φ=0：κ=1/R=${r4(1 / R)}、测地曲率 kg=0，与球大圆相切`, lift(sphereAt(0, Math.PI / 2), 1)));
  }

  if (flags.asReadouts) {
    const base = r4Vec(W(R + 1.2, R + 0.8, R + 0.6));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `克利利亚曲线（Clelia curve / 球面螺旋）R=${r4(R)}、p=${p}、q=${q}、轴=${axis}；P(t)=R(cos(qt/p)cos t,cos(qt/p)sin t,sin(qt/p))，t∈[0,${r4(period)}]`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rframe`), `球坐标标架 A=k²+cos²φ、D=sin²φ(cos²φ+2k²)²+A³（k=q/p=${r4(geo.k)}）；|P'|=R√A、B=(P'×P'')/|P'×P''|、N=B×T`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rcurv`), `κ=√D/(R·A^{3/2})≥1/R=${r4(1 / R)}，τ=k cos φ[(1+k²)(1+2k²)+sin²φ(k²−1)]/(R·D)，kg=|sin φ|(cos²φ+2k²)/(R·A^{3/2})`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rmeunier`), `Meusnier 定理 κ(N·er)≡−1/R（球面法曲率恒 1/R）；校验网格 κ∈[${r4(geo.kappaMin)},${r4(geo.kappaMax)}]、τ∈[${r4(geo.tauMin)},${r4(geo.tauMax)}]`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rlen`), `椭圆积分弧长 L=∫₀^{2πp}R√(k²+cos²(kt))dt：128 段=${r4(geo.arcLo)}、256 段=${r4(geo.arcHi)}、Richardson=${r4(geo.arcLength)}、4096 折线=${r4(geo.polyLength)}`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `Fenchel 总曲率 ∮κ ds=${r4(geo.totalCurvature)}≥2π；球面/闭合/线性纬度经度/差分导数与 Frenet/Meusnier/弧长逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, R: r4(R), p, q, k: r4(geo.k), axis, center: r4Vec(center), mode: geo.mode,
      steps, meridians, parallels, period: r4(period), frameT: r4(frameT), frameScale: r4(frameScale),
      arcLength: r4(geo.arcLength), arcLo: r4(geo.arcLo), arcHi: r4(geo.arcHi), polyLength: r4(geo.polyLength),
      totalCurvature: r4(geo.totalCurvature), kappaMin: r4(geo.kappaMin), kappaMax: r4(geo.kappaMax),
      tauMin: r4(geo.tauMin), tauMax: r4(geo.tauMax),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      curveColor, sphereColor, meridianColor, equatorColor, axisColor, frameColor,
      pointColor, labelColor, centerColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
