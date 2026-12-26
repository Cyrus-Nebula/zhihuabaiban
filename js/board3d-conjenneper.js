/**
 * 立体画板「共轭恩内佩尔曲面 / Weierstrass 伴随族」（conjugateenneper3d · D120 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（Weierstrass 伴随族 associate family，数据 f=e^{iθ}、g=w，
 *   复参数 w=u+iv，参数域为圆盘 u²+v²≤R²，对称轴 z，顶点在原点）：
 *   令 Φ(w) = ( w − w³/3,  −i(w + w³/3),  w² )，则
 *     P_E(u,v) = Re Φ = (u − u³/3 + u v²,  v − v³/3 + v u²,  u² − v²)  （θ=0，D109 enneper3d）
 *     P_C(u,v) = Im Φ = (v − u²v + v³/3,  −u − u³/3 + u v²,  2uv)      （θ=π/2，共轭恩内佩尔面）
 *     P_θ(u,v) = cos θ·P_E(u,v) + sin θ·P_C(u,v) = Re(e^{iθ} Φ(w))。
 *   记 ρ²=u²+v²、Q=1+ρ²，则对任意 θ：
 *     P_u = cosθ·P_u^E + sinθ·P_u^C，P_v = cosθ·P_v^E + sinθ·P_v^C；
 *     第一基本形式 E = G = Q²、F = 0（等温/共形正交网，与 θ 无关），EG−F² = Q⁴，
 *     面积元 Q²、面积 A(R) = π[(1+R²)³ − 1]/3；
 *     故全族 {P_θ} 两两局部等距（等距变形/弯曲，保持第一基本形式不变）；
 *     单位法向 N = (−2u, 2v, 1−ρ²)/Q 与 θ 无关（Weierstrass 定理：高斯映射只由 g 决定）；
 *     第二基本形式 e = 2cosθ、f = 2sinθ、g = −2cosθ（随 θ 线性组合），
 *     平均曲率 H ≡ 0（全族极小），高斯曲率 K = (eg−f²)/Q⁴ = −4/Q⁴ < 0（与 θ 无关），
 *     主曲率 k₁ = 2/Q²、k₂ = −2/Q²（等大反号）；
 *     总曲率 ∫_{D_R} K dA = −4πR²/(1+R²) → −4π（R→∞）；
 *     渐近方程 e du² + 2f du dv + g dv² = cosθ(du²−dv²) + 2 sinθ du dv
 *            = Q²[cosθ cos2ψ + sinθ sin2ψ] = Q² cos(2ψ−θ) = 0，
 *     即两族正交渐近方向 ψ₁ = θ/2 + π/4、ψ₂ = θ/2 + 3π/4（参数域中互相垂直的两族弦）；
 *     特例 θ=0 得 ψ=±π/4（D109 的 45° 弦），θ=π/2 得 ψ=π/2, π（u=const 与 v=const
 *     坐标网即渐近网，为共轭 Enneper 面的经典性质）；
 *     对称性 P_θ(−u,−v) = (−x, −y, z)（关于 z 轴 180° 旋转对称，对全族与 θ 无关；
 *     另有 P_E(−u,v)=(−x,y,z)、P_C(−u,v)=(x,−y,−z) 等单轴反射—翻转对偶）。
 *
 * 与既有命令区别：enneper3d（θ=0 的原始恩内佩尔面，45° 渐近弦、关于 yz/xz 面对称）、
 * helicoid3d / catenoid3d（另有 Weierstrass 数据的极小面）、scherk3d / scherk2nd3d
 * （周期极小面）、2D 曲线一律不切到本命令；本命令专补「共轭恩内佩尔面 / Weierstrass
 * 伴随族 / 局部等距变形 / 共享高斯映射 / 渐近网随 θ 旋转 / 坐标网渐近特例」考点。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
import { enneperPoint } from './board3d-enneper.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

/** 参数边界与默认 */
export const CONJ_ENNEPER_THETA_DEFAULT = Math.PI / 2;
export const CONJ_ENNEPER_THETA_MIN = 0.1;
export const CONJ_ENNEPER_THETA_MAX = Math.PI;
export const CONJ_ENNEPER_R_DEFAULT = 1.2;
export const CONJ_ENNEPER_R_MIN = 0.3;
export const CONJ_ENNEPER_R_MAX = 2.5;
export const CONJ_ENNEPER_RADIAL_LINES_DEFAULT = 12;
export const CONJ_ENNEPER_RADIAL_LINES_MIN = 4;
export const CONJ_ENNEPER_RADIAL_LINES_MAX = 48;
export const CONJ_ENNEPER_RING_LINES_DEFAULT = 7;
export const CONJ_ENNEPER_RING_LINES_MIN = 3;
export const CONJ_ENNEPER_RING_LINES_MAX = 25;
export const CONJ_ENNEPER_RADIAL_STEPS_DEFAULT = 16;
export const CONJ_ENNEPER_RADIAL_STEPS_MIN = 4;
export const CONJ_ENNEPER_RADIAL_STEPS_MAX = 64;
export const CONJ_ENNEPER_RING_STEPS_DEFAULT = 36;
export const CONJ_ENNEPER_RING_STEPS_MIN = 8;
export const CONJ_ENNEPER_RING_STEPS_MAX = 96;
export const CONJ_ENNEPER_ASYM_LINES_DEFAULT = 5;
export const CONJ_ENNEPER_ASYM_LINES_MIN = 2;
export const CONJ_ENNEPER_ASYM_LINES_MAX = 15;
export const CONJ_ENNEPER_ASYM_SEGS = 8;
export const CONJ_ENNEPER_GAUSS_MERIDIANS = 4;
export const CONJ_ENNEPER_GAUSS_PARALLELS = 3;
export const CONJ_ENNEPER_GAUSS_MERIDIAN_STEPS = 10;
export const CONJ_ENNEPER_GAUSS_PARALLEL_STEPS = 16;
export const CONJ_ENNEPER_AREA_CHECK_LO = 128;
export const CONJ_ENNEPER_AREA_CHECK_HI = 256;
export const CONJ_ENNEPER_DIFF_H = 1e-4;
export const CONJ_ENNEPER_CHECK_U = 10;
export const CONJ_ENNEPER_CHECK_V = 10;
export const CONJ_ENNEPER_CHECK_EPS = 1e-6;
export const CONJ_ENNEPER_CURV_TOL = 2e-5;
export const CONJ_ENNEPER_MODE_DEFAULT = 'both';
export const CONJ_ENNEPER_MODES = Object.freeze(['both', 'surface', 'asymptotics']);
export const CONJ_ENNEPER_AXES = Object.freeze(['x', 'y', 'z']);
export const CONJ_ENNEPER_VERTEX_SIZE_DEFAULT = 0.09;
export const CONJ_ENNEPER_VERTEX_SIZE_MIN = 0.01;
export const CONJ_ENNEPER_VERTEX_SIZE_MAX = 1;
export const CONJ_ENNEPER_LABEL_LIFT_DEFAULT = 0.15;
export const CONJ_ENNEPER_COLORS = Object.freeze([
  '#38bdf8', '#f59e0b', '#e11d48', '#16a34a', '#7c3aed', '#64748b', '#222222', '#0ea5e9', '#a855f7',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);

/** 局部坐标 (x,y,z) 依轴映射到世界坐标；中心为 center */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/** 原始恩内佩尔面 P_E=Re Φ（θ=0） */
export function conjEnneperE(u, v) {
  return [u - u * u * u / 3 + u * v * v, v - v * v * v / 3 + v * u * u, u * u - v * v];
}

/** 共轭恩内佩尔面 P_C=Im Φ（θ=π/2） */
export function conjEnneperC(u, v) {
  return [v - u * u * v + v * v * v / 3, -u - u * u * u / 3 + u * v * v, 2 * u * v];
}

/** Weierstrass 伴随族 P_θ=cosθ·P_E+sinθ·P_C（θ=π/2 即共轭恩内佩尔面） */
export function conjEnneperPoint(u, v, theta = CONJ_ENNEPER_THETA_DEFAULT) {
  const pe = conjEnneperE(u, v), pc = conjEnneperC(u, v);
  const ct = Math.cos(theta), st = Math.sin(theta);
  return [ct * pe[0] + st * pc[0], ct * pe[1] + st * pc[1], ct * pe[2] + st * pc[2]];
}

/** Q = 1 + u² + v² */
export function conjEnneperQ(u, v) {
  return 1 + u * u + v * v;
}

/** 共享高斯映射 N=(−2u,2v,1−ρ²)/Q（与 θ 无关） */
export function conjEnneperNormal(u, v) {
  const Q = conjEnneperQ(u, v);
  return [-2 * u / Q, 2 * v / Q, (1 - u * u - v * v) / Q];
}

/** 解析活动标架与第一/第二基本形式、H、K、主曲率、面积密度、渐近方向角 */
export function conjEnneperFrame(u, v, theta = CONJ_ENNEPER_THETA_DEFAULT) {
  const Q = conjEnneperQ(u, v);
  const Q2 = Q * Q;
  const ct = Math.cos(theta), st = Math.sin(theta);
  const Pu = [ct * (1 - u * u + v * v) + st * (-2 * u * v),
    ct * (2 * u * v) + st * (-1 - u * u + v * v),
    ct * (2 * u) + st * (2 * v)];
  const Pv = [ct * (2 * u * v) + st * (1 - u * u + v * v),
    ct * (1 + u * u - v * v) + st * (2 * u * v),
    ct * (-2 * v) + st * (2 * u)];
  const E = Q2, F = 0, G = Q2;
  const N = conjEnneperNormal(u, v);
  const e = 2 * ct, f = 2 * st, g = -2 * ct;
  const den = E * G - F * F; // Q⁴
  const H = (e * G - 2 * f * F + g * E) / (2 * den); // ≡ 0
  const K = (e * g - f * f) / den; // −4/Q⁴
  return {
    P: conjEnneperPoint(u, v, theta), Pu, Pv, N,
    E, F, G, e, f, g, H, K, den, Q, Q2, theta,
    k1: 2 / Q2, k2: -2 / Q2, areaDensity: Q2,
    psi1: theta / 2 + Math.PI / 4,
    psi2: theta / 2 + 3 * Math.PI / 4,
  };
}

/** 固定步长中心差分独立复算第一/第二基本形式、H/K、法向与两族渐近法曲率 */
export function conjEnneperCurvatureFD(u, v, theta = CONJ_ENNEPER_THETA_DEFAULT, h = CONJ_ENNEPER_DIFF_H) {
  const P = (a, b) => conjEnneperPoint(a, b, theta);
  const p = P(u, v);
  const Pu = mul3(sub3(P(u + h, v), P(u - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(P(u, v + h), P(u, v - h)), 1 / (2 * h));
  const Puu = mul3(add3(sub3(P(u + h, v), mul3(p, 2)), P(u - h, v)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(P(u, v + h), mul3(p, 2)), P(u, v - h)), 1 / (h * h));
  const Puv = mul3(
    sub3(sub3(P(u + h, v + h), P(u + h, v - h)), sub3(P(u - h, v + h), P(u - h, v - h))),
    1 / (4 * h * h)
  );
  const nRaw = [
    Pu[1] * Pv[2] - Pu[2] * Pv[1],
    Pu[2] * Pv[0] - Pu[0] * Pv[2],
    Pu[0] * Pv[1] - Pu[1] * Pv[0],
  ];
  const N = mul3(nRaw, 1 / norm3(nRaw));
  const E = dot3(Pu, Pu), F = dot3(Pu, Pv), G = dot3(Pv, Pv);
  const e = dot3(Puu, N), f = dot3(Puv, N), g = dot3(Pvv, N);
  const den = E * G - F * F;
  const H = (e * G - 2 * f * F + g * E) / (2 * den);
  const K = (e * g - f * f) / den;
  // 渐近方向单位向量 d=(cosψ,sinψ)，法曲率 (e cos²ψ + 2f cosψ sinψ + g sin²ψ)/(E cos²ψ + 2F cosψ sinψ + G sin²ψ)
  const knAt = (psi) => {
    const c = Math.cos(psi), s = Math.sin(psi);
    return (e * c * c + 2 * f * c * s + g * s * s) / (E * c * c + 2 * F * c * s + G * s * s);
  };
  return {
    e, f, g, E, F, G, den, N, Pu, Pv, Puu, Pvv, Puv, H, K,
    kn1: knAt(theta / 2 + Math.PI / 4),
    kn2: knAt(theta / 2 + 3 * Math.PI / 4),
  };
}

/** 复合 Simpson 一维积分（步数须为偶数） */
function simpson1(fn, lo, hi, steps) {
  const h = (hi - lo) / steps;
  let sum = fn(lo) + fn(hi);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * fn(lo + i * h);
  return sum * h / 3;
}

/** 独立极坐标二维 Simpson 面积核对（与 θ 无关） */
export function conjEnneperSimpsonArea(R, steps = CONJ_ENNEPER_AREA_CHECK_HI) {
  return simpson1(
    (r) => simpson1(() => (1 + r * r) ** 2 * r, 0, 2 * Math.PI, steps),
    0, R, steps
  );
}

/** 独立极坐标二维 Simpson 总曲率核对 ∫ K dA（与 θ 无关） */
export function conjEnneperSimpsonTotalCurvature(R, steps = CONJ_ENNEPER_AREA_CHECK_HI) {
  return simpson1(
    (r) => simpson1(() => -4 / (1 + r * r) ** 2 * r, 0, 2 * Math.PI, steps),
    0, R, steps
  );
}

/** 解析面积闭式 A(R)=π[(1+R²)³−1]/3 */
export function conjEnneperAnalyticArea(R) {
  return Math.PI * ((1 + R * R) ** 3 - 1) / 3;
}

/** 解析总曲率闭式 −4πR²/(1+R²) */
export function conjEnneperAnalyticTotalCurvature(R) {
  return -4 * Math.PI * R * R / (1 + R * R);
}

/**
 * 纯几何解：共轭恩内佩尔曲面 / Weierstrass 伴随族 conjugateenneper3d。
 * 返回 { ok, theta, R, axis, center, mode, ..., checks, ... }。
 */
export function conjEnneperGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !CONJ_ENNEPER_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? CONJ_ENNEPER_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !CONJ_ENNEPER_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/asymptotics' };

  const readRange = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isFinite(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max}` };
    }
    return { ok: true, val };
  };
  const theta = readRange('theta', CONJ_ENNEPER_THETA_DEFAULT, CONJ_ENNEPER_THETA_MIN, CONJ_ENNEPER_THETA_MAX);
  if (!theta.ok) return theta;
  const R = readRange('R', CONJ_ENNEPER_R_DEFAULT, CONJ_ENNEPER_R_MIN, CONJ_ENNEPER_R_MAX);
  if (!R.ok) return R;

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const radialLines = intParam('radialLines', CONJ_ENNEPER_RADIAL_LINES_DEFAULT, CONJ_ENNEPER_RADIAL_LINES_MIN, CONJ_ENNEPER_RADIAL_LINES_MAX);
  if (!radialLines.ok) return radialLines;
  const ringLines = intParam('ringLines', CONJ_ENNEPER_RING_LINES_DEFAULT, CONJ_ENNEPER_RING_LINES_MIN, CONJ_ENNEPER_RING_LINES_MAX);
  if (!ringLines.ok) return ringLines;
  const radialSteps = intParam('radialSteps', CONJ_ENNEPER_RADIAL_STEPS_DEFAULT, CONJ_ENNEPER_RADIAL_STEPS_MIN, CONJ_ENNEPER_RADIAL_STEPS_MAX);
  if (!radialSteps.ok) return radialSteps;
  const ringSteps = intParam('ringSteps', CONJ_ENNEPER_RING_STEPS_DEFAULT, CONJ_ENNEPER_RING_STEPS_MIN, CONJ_ENNEPER_RING_STEPS_MAX);
  if (!ringSteps.ok) return ringSteps;
  const asymLines = intParam('asymLines', CONJ_ENNEPER_ASYM_LINES_DEFAULT, CONJ_ENNEPER_ASYM_LINES_MIN, CONJ_ENNEPER_ASYM_LINES_MAX);
  if (!asymLines.ok) return asymLines;

  const th = theta.val, RB = R.val;
  const ct = Math.cos(th), st = Math.sin(th);

  // 逐内部圆盘点：等温网与等距、θ 无关的高斯映射、解析 II 与中心差分、H/K、渐近方向、中心对称、复表示
  let metricErr = 0, isoErr = 0, normalErr = 0, curvErr = 0, secondErr = 0;
  let asymErr = 0, symErr = 0, weierstrassErr = 0;
  let kMin = Infinity, kMax = -Infinity;
  const checkR = 0.9 * RB;
  for (let i = 0; i <= CONJ_ENNEPER_CHECK_U; i++) {
    const u = -checkR + 2 * checkR * i / CONJ_ENNEPER_CHECK_U;
    for (let j = 0; j <= CONJ_ENNEPER_CHECK_V; j++) {
      const v = -checkR + 2 * checkR * j / CONJ_ENNEPER_CHECK_V;
      if (u * u + v * v > checkR * checkR + 1e-12) continue;
      const fr = conjEnneperFrame(u, v, th);
      const fd = conjEnneperCurvatureFD(u, v, th);
      const f0 = conjEnneperFrame(u, v, 0);
      const Q2 = fr.Q2;
      metricErr = Math.max(metricErr,
        Math.abs(fd.E - Q2) / Q2, Math.abs(fd.G - Q2) / Q2,
        Math.abs(fd.F) / Q2, Math.abs(fr.den - Q2 * Q2) / fr.den);
      // 与 θ=0 的 Enneper 面第一基本形式逐点相等 ⇒ 局部等距
      isoErr = Math.max(isoErr,
        Math.abs(fr.E - f0.E) / f0.E, Math.abs(fr.F - f0.F) / f0.F || 0,
        Math.abs(fr.G - f0.G) / f0.G);
      normalErr = Math.max(normalErr,
        Math.abs(norm3(fr.N) - 1),
        Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu),
        Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv),
        Math.abs(dot3(fr.N, conjEnneperNormal(u, v)) - 1),
        norm3(sub3(fd.N, fr.N)));
      const kAna = -4 / (Q2 * Q2);
      secondErr = Math.max(secondErr,
        Math.abs(fd.e - 2 * ct), Math.abs(fd.f - 2 * st), Math.abs(fd.g + 2 * ct));
      curvErr = Math.max(curvErr,
        Math.abs(fd.H) / Math.max(1, Math.abs(fr.H)), Math.abs(fr.H),
        Math.abs(fd.K - kAna) / Math.abs(kAna), Math.abs(fr.K - kAna) / Math.abs(kAna),
        Math.abs(fr.k1 + fr.k2), Math.abs(fr.k1 - 2 / Q2), Math.abs(fr.k2 + 2 / Q2));
      // 两族渐近方向 ψ₁=θ/2+π/4、ψ₂=θ/2+3π/4 的法曲率为 0
      asymErr = Math.max(asymErr, Math.abs(fd.kn1), Math.abs(fd.kn2));
      // z 轴 180° 旋转对称 P_θ(−u,−v)=(−x,−y,z)（对全族与 θ 无关）
      const pMM = conjEnneperPoint(-u, -v, th);
      symErr = Math.max(symErr, norm3(sub3(pMM, [-fr.P[0], -fr.P[1], fr.P[2]])));
      // 复表示独立核对：P_θ = cosθ·ReΦ + sinθ·ImΦ 且与 D109 enneperPoint 在 θ=0 时一致
      weierstrassErr = Math.max(weierstrassErr,
        norm3(sub3(fr.P, add3(mul3(conjEnneperE(u, v), ct), mul3(conjEnneperC(u, v), st)))),
        norm3(sub3(conjEnneperPoint(u, v, 0), enneperPoint(u, v))));
      kMin = Math.min(kMin, kAna);
      kMax = Math.max(kMax, kAna);
    }
  }

  const area = conjEnneperAnalyticArea(RB);
  const areaHi = conjEnneperSimpsonArea(RB, CONJ_ENNEPER_AREA_CHECK_HI);
  const areaLo = conjEnneperSimpsonArea(RB, CONJ_ENNEPER_AREA_CHECK_LO);
  const areaErr = Math.max(Math.abs(area - areaHi) / area, Math.abs(areaHi - areaLo) / areaHi);
  const totalCurv = conjEnneperAnalyticTotalCurvature(RB);
  const totalCurvHi = conjEnneperSimpsonTotalCurvature(RB, CONJ_ENNEPER_AREA_CHECK_HI);
  const totalCurvErr = Math.abs(totalCurv - totalCurvHi) / Math.abs(totalCurv);
  const totalCurvLimitErr = Math.abs(conjEnneperAnalyticTotalCurvature(10000) + 4 * Math.PI) / (4 * Math.PI);

  const checks = {
    metricErr, isoErr, normalErr, curvErr, secondErr,
    asymErr, symErr, weierstrassErr, areaErr, totalCurvErr, totalCurvLimitErr,
  };
  for (const [key, val] of Object.entries(checks)) {
    const limit = ['curvErr', 'secondErr', 'asymErr'].includes(key) ? CONJ_ENNEPER_CURV_TOL : CONJ_ENNEPER_CHECK_EPS;
    if (val > limit) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  // 曲面大致包围盒（θ=π/2 时 u 轴截面 z=2uv=0、v 轴截面 z=0，位移来自 P_C 的三次项）
  const reach = RB + RB ** 3 / 3 + RB * RB;
  return {
    ok: true, theta: th, R: RB, axis, center, mode,
    radialLines: radialLines.val, ringLines: ringLines.val,
    radialSteps: radialSteps.val, ringSteps: ringSteps.val, asymLines: asymLines.val,
    area, areaHi, areaLo, totalCurv, totalCurvHi,
    kOrigin: -4, kOrigin1: 2, kOrigin2: -2,
    kMin, kMax, reach,
    psi1: th / 2 + Math.PI / 4, psi2: th / 2 + 3 * Math.PI / 4,
    e0: 2 * ct, f0: 2 * st, g0: -2 * ct,
    checks,
  };
}

export function resolveConjugateEnneper3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'asymUColor', 'asymVColor', 'edgeColor',
    'axisColor', 'frameColor', 'pointColor', 'labelColor', 'gaussColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = conjEnneperGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? CONJ_ENNEPER_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < CONJ_ENNEPER_VERTEX_SIZE_MIN || vertexSize > CONJ_ENNEPER_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${CONJ_ENNEPER_VERTEX_SIZE_MIN}~${CONJ_ENNEPER_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? CONJ_ENNEPER_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = cmd0.frameScale === undefined ? 0.6 : num(cmd0.frameScale);
  if (frameScale === null || frameScale < 0.1 || frameScale > 3) {
    return { ok: false, error: 'frameScale 需为 0.1~3' };
  }
  const frameU = cmd0.frameU === undefined ? geo.R / 2 : num(cmd0.frameU);
  if (frameU === null || !Number.isFinite(frameU) || frameU < -geo.R || frameU > geo.R) {
    return { ok: false, error: `frameU 需为 −R~R（−${r4(geo.R)}~${r4(geo.R)}）` };
  }
  const frameV = cmd0.frameV === undefined ? 0 : num(cmd0.frameV);
  if (frameV === null || !Number.isFinite(frameV) || frameV < -geo.R || frameV > geo.R
      || frameU * frameU + frameV * frameV > geo.R * geo.R + 1e-9) {
    return { ok: false, error: '标架基点 (frameU,frameV) 需在参数圆盘 u²+v²≤R² 内' };
  }
  const gaussScale = cmd0.gaussScale === undefined ? 0.8 : num(cmd0.gaussScale);
  if (gaussScale === null || gaussScale < 0.2 || gaussScale > 3) {
    return { ok: false, error: 'gaussScale 需为 0.2~3' };
  }

  const modeDefaults = {
    asSurface: geo.mode !== 'asymptotics',
    asAsymptotics: geo.mode !== 'surface',
    asEdges: geo.mode !== 'surface',
    asAxis: true,
    asGauss: geo.mode === 'both',
    asFrame: geo.mode === 'both',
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

  const prefix = cmd0.id === undefined ? 'conjugateenneper3d' : cmd0.id;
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

  const pal = CONJ_ENNEPER_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const asymUColor = color(cmd0.asymUColor !== undefined ? cmd0.asymUColor : colors[1], pal[1]);
  const asymVColor = color(cmd0.asymVColor !== undefined ? cmd0.asymVColor : colors[2], pal[2]);
  const edgeColor = color(cmd0.edgeColor !== undefined ? cmd0.edgeColor : colors[3], pal[3]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[4], pal[4]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[5], pal[5]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[6], pal[6]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[7], DEFAULT_LABEL_COLOR);
  const gaussColor = color(cmd0.gaussColor !== undefined ? cmd0.gaussColor : colors[8], pal[8]);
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
  const { theta: th, R, axis, center, radialLines, ringLines, radialSteps, ringSteps, asymLines } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const surf = (u, v) => r4Vec(W(...conjEnneperPoint(u, v, th)));

  // 圆盘等温参数网：同心圆 + 过心径向线（与 θ 无关的第一基本形式）
  if (flags.asSurface) {
    for (let k = 0; k < ringLines; k++) {
      const rho = R * (k + 1) / (ringLines + 1);
      for (let m = 0; m < ringSteps; m++) {
        const a1 = 2 * Math.PI * m / ringSteps, a2 = 2 * Math.PI * (m + 1) / ringSteps;
        items.push(mkLine(
          nextId(`${stem}_cr_${k}_${m}`.slice(0, 64)),
          surf(rho * Math.cos(a1), rho * Math.sin(a1)),
          surf(rho * Math.cos(a2), rho * Math.sin(a2)),
          surfaceColor
        ));
      }
    }
    for (let k = 0; k < radialLines; k++) {
      const ang = Math.PI * k / radialLines;
      const cu = Math.cos(ang), cv = Math.sin(ang);
      for (let m = 0; m < radialSteps; m++) {
        const r1 = -R + 2 * R * m / radialSteps, r2 = -R + 2 * R * (m + 1) / radialSteps;
        items.push(mkLine(
          nextId(`${stem}_rl_${k}_${m}`.slice(0, 64)),
          surf(r1 * cu, r1 * cv), surf(r2 * cu, r2 * cv), surfaceColor
        ));
      }
    }
  }

  // 两族正交渐近线：方向角 ψ₁=θ/2+π/4 与 ψ₂=ψ₁+π/2 的圆盘平行弦
  if (flags.asAsymptotics) {
    for (let k = 0; k < asymLines; k++) {
      const off = -0.8 * R + 1.6 * R * k / Math.max(1, asymLines - 1);
      for (const [tag, psi, col] of [['a', geo.psi1, asymUColor], ['b', geo.psi2, asymVColor]]) {
        const dx = Math.cos(psi), dy = Math.sin(psi);
        // 沿方向 (dx,dy) 的直线，法向 (−dy,dx)，有符号距离 off
        const nx = -dy, ny = dx;
        const cu = off * nx, cv = off * ny;
        const half = Math.sqrt(Math.max(0, R * R - off * off));
        const pt = (s) => surf(cu + s * dx, cv + s * dy);
        for (let m = 0; m < CONJ_ENNEPER_ASYM_SEGS; m++) {
          const s1 = -half + 2 * half * m / CONJ_ENNEPER_ASYM_SEGS;
          const s2 = -half + 2 * half * (m + 1) / CONJ_ENNEPER_ASYM_SEGS;
          items.push(mkLine(nextId(`${stem}_as${tag}_${k}_${m}`.slice(0, 64)), pt(s1), pt(s2), col));
        }
      }
    }
  }

  // 参数域边界圆与两条主对称轴截面（u 轴、v 轴）
  if (flags.asEdges) {
    for (let m = 0; m < ringSteps; m++) {
      const a1 = 2 * Math.PI * m / ringSteps, a2 = 2 * Math.PI * (m + 1) / ringSteps;
      items.push(mkLine(
        nextId(`${stem}_bd_${m}`.slice(0, 64)),
        surf(R * Math.cos(a1), R * Math.sin(a1)),
        surf(R * Math.cos(a2), R * Math.sin(a2)),
        edgeColor
      ));
    }
    for (let m = 0; m < radialSteps; m++) {
      const u1 = -R + 2 * R * m / radialSteps, u2 = -R + 2 * R * (m + 1) / radialSteps;
      items.push(mkLine(nextId(`${stem}_eu_${m}`.slice(0, 64)), surf(u1, 0), surf(u2, 0), edgeColor));
      items.push(mkLine(nextId(`${stem}_ev_${m}`.slice(0, 64)), surf(0, u1), surf(0, u2), edgeColor));
    }
  }

  // z 轴与原点 O
  const axisHalf = Math.max(1, geo.reach) + 0.5;
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_wn`.slice(0, 64)), r4Vec(W(0, 0, -axisHalf)), r4Vec(W(0, 0, axisHalf)), axisColor));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
  }

  // 共享高斯映射单位球（N=(−2u,2v,1−ρ²)/Q 与 θ 无关，置于曲面下方）
  if (flags.asGauss) {
    const gz = -axisHalf - gaussScale - 0.6;
    const gPt = (phi, lam) => r4Vec(W(
      gaussScale * Math.cos(phi) * Math.cos(lam),
      gaussScale * Math.cos(phi) * Math.sin(lam),
      gz + gaussScale * Math.sin(phi)
    ));
    for (let k = 0; k < CONJ_ENNEPER_GAUSS_MERIDIANS; k++) {
      const lam = Math.PI * k / CONJ_ENNEPER_GAUSS_MERIDIANS;
      for (let m = 0; m < CONJ_ENNEPER_GAUSS_MERIDIAN_STEPS; m++) {
        const p1 = -Math.PI / 2 + Math.PI * m / CONJ_ENNEPER_GAUSS_MERIDIAN_STEPS;
        const p2 = -Math.PI / 2 + Math.PI * (m + 1) / CONJ_ENNEPER_GAUSS_MERIDIAN_STEPS;
        items.push(mkLine(nextId(`${stem}_gm_${k}_${m}`.slice(0, 64)), gPt(p1, lam), gPt(p2, lam), gaussColor));
      }
    }
    for (let k = 1; k <= CONJ_ENNEPER_GAUSS_PARALLELS; k++) {
      const phi = -Math.PI / 2 + Math.PI * k / (CONJ_ENNEPER_GAUSS_PARALLELS + 1);
      for (let m = 0; m < CONJ_ENNEPER_GAUSS_PARALLEL_STEPS; m++) {
        const l1 = 2 * Math.PI * m / CONJ_ENNEPER_GAUSS_PARALLEL_STEPS;
        const l2 = 2 * Math.PI * (m + 1) / CONJ_ENNEPER_GAUSS_PARALLEL_STEPS;
        items.push(mkLine(nextId(`${stem}_gp_${k}_${m}`.slice(0, 64)), gPt(phi, l1), gPt(phi, l2), gaussColor));
      }
    }
    items.push(mkPoint(nextId(`${stem}_GC`.slice(0, 64)), r4Vec(W(0, 0, gz)), gaussColor, vertexSize));
  }

  // (frameU, frameV) 处正交活动标架：P_u、P_v、N 两两正交
  const fr = conjEnneperFrame(frameU, frameV, th);
  const frameBase = r4Vec(W(fr.P[0], fr.P[1], fr.P[2]));
  if (flags.asFrame) {
    for (const [tag, dir] of [['u', fr.Pu], ['v', fr.Pv], ['n', fr.N]]) {
      const unit = mul3(dir, 1 / norm3(dir));
      const tip = r4Vec(W(
        fr.P[0] + frameScale * unit[0],
        fr.P[1] + frameScale * unit[1],
        fr.P[2] + frameScale * unit[2]
      ));
      items.push(mkLine(nextId(`${stem}_f${tag}`.slice(0, 64)), frameBase, tip, frameColor));
    }
  }

  // 特征点：标架基点 F、顶点 O、四条主截线端点
  const featurePts = [
    { tag: 'F', pos: frameBase },
    { tag: 'O', pos: r4Vec(W(0, 0, 0)) },
    { tag: 'A', pos: surf(R, 0) },
    { tag: 'B', pos: surf(0, R) },
    { tag: 'C', pos: surf(-R, 0) },
    { tag: 'D', pos: surf(0, -R) },
  ];
  if (flags.asPoints) {
    for (const fp of featurePts) {
      items.push(mkPoint(nextId(`${stem}_${fp.tag}`.slice(0, 64)), fp.pos, pointColor, vertexSize));
    }
  }

  const lift = (q0, n) => {
    const q = q0.slice();
    q[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
    return r4Vec(q);
  };
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`.slice(0, 64)), `顶点 O(0,0,0)，全族 H≡0 极小，K(O)=−4=−4/Q⁴`, lift(featurePts[1].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lA`.slice(0, 64)), `P(R,0)=(${r4(featurePts[2].pos[0])},${r4(featurePts[2].pos[1])},${r4(featurePts[2].pos[2])})，θ=${r4(th)}`, lift(featurePts[2].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lB`.slice(0, 64)), `P(0,R)=(${r4(featurePts[3].pos[0])},${r4(featurePts[3].pos[1])},${r4(featurePts[3].pos[2])})`, lift(featurePts[3].pos, -1)));
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(u=${r4(frameU)},v=${r4(frameV)})，E=G=Q²、F=0（与 θ 无关）`, lift(featurePts[0].pos, 1)));
  }

  if (flags.asReadouts) {
    const base = r4Vec(W(geo.reach + 0.8, 0, Math.max(1, geo.reach) + 0.8));
    const at = (n) => lift(base, n);
    const isConj = Math.abs(th - Math.PI / 2) < 1e-6;
    items.push(mkLabel(nextId(`${stem}_rtitle`), `共轭恩内佩尔面 / Weierstrass 伴随族 P_θ=cosθ·P_E+sinθ·P_C（θ=${r4(th)}≈${r4(th * 180 / Math.PI)}°、R=${r4(R)}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rparam`), `P_C=Im(w−w³/3, −i(w+w³/3), w²)=(v−u²v+v³/3, −u−u³/3+uv², 2uv)；${isConj ? 'θ=π/2 即共轭恩内佩尔面' : 'θ=0 退化为 D109 enneper3d'}`, at(1)));
    items.push(mkLabel(nextId(`${stem}_riso`), `第一基本形式 E=G=Q²、F=0、EG−F²=Q⁴ 与 θ 无关 ⇒ 全族两两局部等距；面积 A=π[(1+R²)³−1]/3=${r4(geo.area)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rgauss`), `共享高斯映射 N=(−2u,2v,1−ρ²)/Q 与 θ 无关（下方单位球），e=2cosθ=${r4(geo.e0)}、f=2sinθ=${r4(geo.f0)}、g=−2cosθ=${r4(geo.g0)}`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rcurv`), `H≡0、K=−4/Q⁴<0∈[${r4(geo.kMin)},${r4(geo.kMax)}]、k₁=2/Q²、k₂=−2/Q²；∫K dA=−4πR²/(1+R²)=${r4(geo.totalCurv)}`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rasym`), `渐近方向 ψ₁=θ/2+π/4=${r4(geo.psi1)}、ψ₂=ψ₁+π/2=${r4(geo.psi2)}（两族正交弦）；θ=π/2 时即 u=const、v=const 坐标网`, at(5)));
    items.push(mkLabel(nextId(`${stem}_rsym`), `P_θ(−u,−v)=(−x,−y,z) 关于 z 轴 180° 旋转对称（与 θ 无关）；128²/256² Simpson 面积=${r4(geo.areaLo)}/${r4(geo.areaHi)}`, at(6)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `等温网/局部等距/共享法向/中心差分 II 与 H≡0/渐近/旋转对称/复表示/面积与总曲率逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(7)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, theta: r4(th), thetaDeg: r4(th * 180 / Math.PI), R: r4(R), axis, center: r4Vec(center), mode: geo.mode,
      radialLines, ringLines, radialSteps, ringSteps, asymLines,
      frameU: r4(frameU), frameV: r4(frameV), frameScale: r4(frameScale), gaussScale: r4(gaussScale),
      psi1: r4(geo.psi1), psi2: r4(geo.psi2), e0: r4(geo.e0), f0: r4(geo.f0), g0: r4(geo.g0),
      area: r4(geo.area), areaHi: r4(geo.areaHi), areaLo: r4(geo.areaLo),
      totalCurv: r4(geo.totalCurv), totalCurvHi: r4(geo.totalCurvHi),
      kOrigin: r4(geo.kOrigin), kOrigin1: r4(geo.kOrigin1), kOrigin2: r4(geo.kOrigin2),
      kMin: r4(geo.kMin), kMax: r4(geo.kMax),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      surfaceColor, asymUColor, asymVColor, edgeColor, axisColor, frameColor, pointColor, labelColor, gaussColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
