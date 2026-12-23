/**
 * 立体画板「恩内佩尔极小曲面」（enneper3d · D109 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（Enneper minimal surface，Weierstrass 数据 f=1、g=w 的极小曲面，
 *   复参数 w=u+iv，参数域为圆盘 u²+v²≤R²，对称轴 z，顶点在原点）：
 *   P(u,v) = (u − u³/3 + u v²,  v − v³/3 + v u²,  u² − v²)
 *          = Re( w − w³/3,  −i(w + w³/3),  w² )，
 *   记 Q = 1 + u² + v²。
 *   P_u = (1 − u² + v², 2uv, 2u)，P_v = (2uv, 1 + u² − v², −2v)，
 *   第一基本形式 E = G = Q²、F = 0（等温/共形正交参数网），
 *   EG − F² = Q⁴，面积元 Q²，面积 A(R) = π[(1+R²)³ − 1]/3。
 *   单位法向 N = (−2u, 2v, 1 − u² − v²)/Q，|N| ≡ 1。
 *   二阶偏导 P_uu = (−2u, 2v, 2)、P_uv = (2v, 2u, 0)、P_vv = (2u, −2v, −2)，
 *   第二基本形式 e = 2、f = 0、g = −2，故平均曲率 H ≡ 0（极小曲面），
 *   高斯曲率 K = −4/Q⁴ < 0，主曲率 k₁ = 2/Q²、k₂ = −2/Q²（等大反号），
 *   总曲率 ∫_{D_R} K dA = −4πR²/(1+R²) → −4π（R→∞）。
 *   Weingarten 映射 N_u = −(2/Q²)P_u、N_v = +(2/Q²)P_v：
 *   高斯映射共形（|N_u|² = |N_v|² = 4/Q²，N_u·N_v = 0），曲面为等温极小面。
 *   渐近方向由 e du² + 2f du dv + g dv² = 2(du² − dv²) = 0 定出，
 *   即 du = ±dv（参数域中 u−v=const 与 u+v=const 两族 45° 弦，法曲率恒为 0）。
 *   对称性 P(−u,v) = (−x, y, z)、P(u,−v) = (x, −y, z)，
 *   即关于 yz / xz 平面对称；R ≤ 1 时无自交。
 *
 * 与既有命令区别：helicoid3d（正螺旋面，单族直母线极小曲面）、
 * catenoid3d（悬链面，旋转极小曲面）、paraboloid3d（旋转抛物体体积）、
 * hyperbolicparaboloid3d（马鞍面，双曲抛物面）、2D 悬链线/抛物线
 * 都不是 Weierstrass f=1、g=w 给出的代数极小曲面；enneper3d 专补
 * 「恩内佩尔曲面 / 等温极小曲面 / 总曲率 −4π / 渐近方向 / 高斯映射共形」考点。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

/** 参数边界与默认 */
export const ENNEPER_R_DEFAULT = 1.2;
export const ENNEPER_R_MIN = 0.3;
export const ENNEPER_R_MAX = 2.5;
export const ENNEPER_RADIAL_LINES_DEFAULT = 12;
export const ENNEPER_RADIAL_LINES_MIN = 4;
export const ENNEPER_RADIAL_LINES_MAX = 48;
export const ENNEPER_RING_LINES_DEFAULT = 7;
export const ENNEPER_RING_LINES_MIN = 3;
export const ENNEPER_RING_LINES_MAX = 25;
export const ENNEPER_RADIAL_STEPS_DEFAULT = 16;
export const ENNEPER_RADIAL_STEPS_MIN = 4;
export const ENNEPER_RADIAL_STEPS_MAX = 64;
export const ENNEPER_RING_STEPS_DEFAULT = 36;
export const ENNEPER_RING_STEPS_MIN = 8;
export const ENNEPER_RING_STEPS_MAX = 96;
export const ENNEPER_ASYM_LINES_DEFAULT = 5;
export const ENNEPER_ASYM_LINES_MIN = 2;
export const ENNEPER_ASYM_LINES_MAX = 15;
export const ENNEPER_ASYM_SEGS = 8;
export const ENNEPER_AREA_CHECK_LO = 128;
export const ENNEPER_AREA_CHECK_HI = 256;
export const ENNEPER_DIFF_H = 1e-4;
export const ENNEPER_CHECK_U = 10;
export const ENNEPER_CHECK_V = 10;
export const ENNEPER_CHECK_EPS = 1e-6;
export const ENNEPER_CURV_TOL = 1e-5;
export const ENNEPER_MODE_DEFAULT = 'both';
export const ENNEPER_MODES = Object.freeze(['both', 'surface', 'asymptotics']);
export const ENNEPER_AXES = Object.freeze(['x', 'y', 'z']);
export const ENNEPER_VERTEX_SIZE_DEFAULT = 0.09;
export const ENNEPER_VERTEX_SIZE_MIN = 0.01;
export const ENNEPER_VERTEX_SIZE_MAX = 1;
export const ENNEPER_LABEL_LIFT_DEFAULT = 0.15;
export const ENNEPER_COLORS = Object.freeze([
  '#38bdf8', '#f59e0b', '#e11d48', '#16a34a', '#7c3aed', '#64748b', '#222222', '#0ea5e9',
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

/** 恩内佩尔曲面参数点 P(u,v)=(u−u³/3+uv², v−v³/3+vu², u²−v²) */
export function enneperPoint(u, v) {
  return [u - u * u * u / 3 + u * v * v, v - v * v * v / 3 + v * u * u, u * u - v * v];
}

/** Weierstrass 复表示 Re(w−w³/3, −i(w+w³/3), w²)，w=u+iv（实数展开，与 enneperPoint 对照） */
export function enneperWeierstrass(u, v) {
  const w2r = u * u - v * v, w2i = 2 * u * v;
  const w3r = u * w2r - v * w2i, w3i = u * w2i + v * w2r;
  // Re(w − w³/3) = u − w3r/3
  // Re(−i(w + w³/3)) = v + w3i/3（标准 Enneper Weierstrass 表示关于 xz 平面的镜像）
  return [u - w3r / 3, v + w3i / 3, w2r];
}

/** Q = 1 + u² + v² */
export function enneperQ(u, v) {
  return 1 + u * u + v * v;
}

/** 解析活动标架与第一/第二基本形式、H、K、主曲率、面积密度 */
export function enneperFrame(u, v) {
  const Q = enneperQ(u, v);
  const Q2 = Q * Q;
  const Pu = [1 - u * u + v * v, 2 * u * v, 2 * u];
  const Pv = [2 * u * v, 1 + u * u - v * v, -2 * v];
  const E = Q2, F = 0, G = Q2;
  const N = [-2 * u / Q, 2 * v / Q, (1 - u * u - v * v) / Q];
  const e = 2, f = 0, g = -2;
  const den = E * G - F * F; // Q⁴
  const H = (e * G - 2 * f * F + g * E) / (2 * den); // ≡ 0
  const K = (e * g - f * f) / den; // −4/Q⁴
  const Nu = mul3(Pu, -2 / Q2);
  const Nv = mul3(Pv, 2 / Q2);
  return {
    P: enneperPoint(u, v), Pu, Pv, N, Nu, Nv,
    E, F, G, e, f, g, H, K, den, Q, Q2,
    k1: e / E, k2: g / G, areaDensity: Q2,
  };
}

/** 固定步长中心差分独立复算第一/第二基本形式、H/K 与法向导数（不复用解析 e/f/g） */
export function enneperCurvatureFD(u, v, h = ENNEPER_DIFF_H) {
  const P = enneperPoint(u, v);
  const Pu = mul3(sub3(enneperPoint(u + h, v), enneperPoint(u - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(enneperPoint(u, v + h), enneperPoint(u, v - h)), 1 / (2 * h));
  const Puu = mul3(add3(sub3(enneperPoint(u + h, v), mul3(P, 2)), enneperPoint(u - h, v)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(enneperPoint(u, v + h), mul3(P, 2)), enneperPoint(u, v - h)), 1 / (h * h));
  const Puv = mul3(
    sub3(sub3(enneperPoint(u + h, v + h), enneperPoint(u + h, v - h)),
      sub3(enneperPoint(u - h, v + h), enneperPoint(u - h, v - h))),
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
  return {
    e, f, g, E, F, G, den, N, Pu, Pv, Puu, Pvv, Puv,
    H: (e * G - 2 * f * F + g * E) / (2 * den),
    K: (e * g - f * f) / den,
    // 两族渐近方向 (1,1)/√2 与 (1,−1)/√2 的法曲率
    knPlus: (e + 2 * f + g) / (E + 2 * F + G),
    knMinus: (e - 2 * f + g) / (E - 2 * F + G),
  };
}

/** 用归一化解析法向（仅方向，不复用导数 e/f/g）的中心差分复核 Weingarten 映射 */
export function enneperNormalFD(u, v, h = ENNEPER_DIFF_H) {
  const nAt = (a, b) => {
    const Q = enneperQ(a, b);
    return [-2 * a / Q, 2 * b / Q, (1 - a * a - b * b) / Q];
  };
  const P = enneperPoint(u, v);
  const Pu = mul3(sub3(enneperPoint(u + h, v), enneperPoint(u - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(enneperPoint(u, v + h), enneperPoint(u, v - h)), 1 / (2 * h));
  const Nu = mul3(sub3(nAt(u + h, v), nAt(u - h, v)), 1 / (2 * h));
  const Nv = mul3(sub3(nAt(u, v + h), nAt(u, v - h)), 1 / (2 * h));
  const Q = enneperQ(u, v);
  return { Nu, Nv, Pu, Pv, P, Q, Q2: Q * Q };
}

/** 复合 Simpson 一维积分（步数须为偶数） */
function simpson1(fn, lo, hi, steps) {
  const h = (hi - lo) / steps;
  let sum = fn(lo) + fn(hi);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * fn(lo + i * h);
  return sum * h / 3;
}

/** 独立极坐标二维 Simpson 面积核对（与用户网格密度解耦） */
export function enneperSimpsonArea(R, steps = ENNEPER_AREA_CHECK_HI) {
  return simpson1(
    (r) => simpson1(() => (1 + r * r) ** 2 * r, 0, 2 * Math.PI, steps),
    0, R, steps
  );
}

/** 独立极坐标二维 Simpson 总曲率核对 ∫ K dA */
export function enneperSimpsonTotalCurvature(R, steps = ENNEPER_AREA_CHECK_HI) {
  return simpson1(
    (r) => simpson1(() => -4 / (1 + r * r) ** 2 * r, 0, 2 * Math.PI, steps),
    0, R, steps
  );
}

/** 解析面积闭式 A(R)=π[(1+R²)³−1]/3 */
export function enneperAnalyticArea(R) {
  return Math.PI * ((1 + R * R) ** 3 - 1) / 3;
}

/** 解析总曲率闭式 −4πR²/(1+R²) */
export function enneperAnalyticTotalCurvature(R) {
  return -4 * Math.PI * R * R / (1 + R * R);
}

/**
 * 纯几何解：恩内佩尔极小曲面 enneper3d。
 * 返回 { ok, R, axis, center, mode, ..., checks, ... }。
 */
export function enneperGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !ENNEPER_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? ENNEPER_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !ENNEPER_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/asymptotics' };

  const readRange = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isFinite(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max}` };
    }
    return { ok: true, val };
  };
  const R = readRange('R', ENNEPER_R_DEFAULT, ENNEPER_R_MIN, ENNEPER_R_MAX);
  if (!R.ok) return R;

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const radialLines = intParam('radialLines', ENNEPER_RADIAL_LINES_DEFAULT, ENNEPER_RADIAL_LINES_MIN, ENNEPER_RADIAL_LINES_MAX);
  if (!radialLines.ok) return radialLines;
  const ringLines = intParam('ringLines', ENNEPER_RING_LINES_DEFAULT, ENNEPER_RING_LINES_MIN, ENNEPER_RING_LINES_MAX);
  if (!ringLines.ok) return ringLines;
  const radialSteps = intParam('radialSteps', ENNEPER_RADIAL_STEPS_DEFAULT, ENNEPER_RADIAL_STEPS_MIN, ENNEPER_RADIAL_STEPS_MAX);
  if (!radialSteps.ok) return radialSteps;
  const ringSteps = intParam('ringSteps', ENNEPER_RING_STEPS_DEFAULT, ENNEPER_RING_STEPS_MIN, ENNEPER_RING_STEPS_MAX);
  if (!ringSteps.ok) return ringSteps;
  const asymLines = intParam('asymLines', ENNEPER_ASYM_LINES_DEFAULT, ENNEPER_ASYM_LINES_MIN, ENNEPER_ASYM_LINES_MAX);
  if (!asymLines.ok) return asymLines;

  const RB = R.val;

  // 逐内部圆盘点：等温网、法向、极小曲率 H=0、K=−4/Q⁴、Weingarten、渐近方向、对称性、复表示
  let metricErr = 0, normalErr = 0, curvErr = 0, weingartenErr = 0;
  let asymErr = 0, symErr = 0, weierstrassErr = 0;
  let kMin = Infinity, kMax = -Infinity;
  const checkR = 0.9 * RB;
  for (let i = 0; i <= ENNEPER_CHECK_U; i++) {
    const u = -checkR + 2 * checkR * i / ENNEPER_CHECK_U;
    for (let j = 0; j <= ENNEPER_CHECK_V; j++) {
      const v = -checkR + 2 * checkR * j / ENNEPER_CHECK_V;
      if (u * u + v * v > checkR * checkR + 1e-12) continue;
      const fr = enneperFrame(u, v);
      const fd = enneperCurvatureFD(u, v);
      const nf = enneperNormalFD(u, v);
      const Q2 = fr.Q2;
      metricErr = Math.max(metricErr,
        Math.abs(fd.E - Q2) / Q2, Math.abs(fd.G - Q2) / Q2,
        Math.abs(fd.F) / Q2, Math.abs(fr.den - Q2 * Q2) / fr.den);
      normalErr = Math.max(normalErr,
        Math.abs(norm3(fr.N) - 1), Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu),
        Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv), norm3(sub3(fd.N, fr.N)));
      const kAna = -4 / (Q2 * Q2);
      curvErr = Math.max(curvErr,
        Math.abs(fd.e - 2), Math.abs(fd.g + 2), Math.abs(fd.f),
        Math.abs(fd.H) / Math.max(1, Math.abs(fr.H)), Math.abs(fr.H),
        Math.abs(fd.K - kAna) / Math.abs(kAna), Math.abs(fr.K - kAna) / Math.abs(kAna),
        Math.abs(fr.k1 + fr.k2), Math.abs(fr.k1 - 2 / Q2), Math.abs(fr.k2 + 2 / Q2));
      // Weingarten 映射与高斯映射共形：N_u=−(2/Q²)P_u、N_v=+(2/Q²)P_v
      weingartenErr = Math.max(weingartenErr,
        norm3(sub3(nf.Nu, fr.Nu)) / (1 + Math.abs(u) + Math.abs(v)),
        norm3(sub3(nf.Nv, fr.Nv)) / (1 + Math.abs(u) + Math.abs(v)),
        Math.abs(dot3(nf.Nu, nf.Nv)) / (4 / Q2),
        Math.abs(dot3(nf.Nu, nf.Nu) - 4 / Q2) / (4 / Q2),
        Math.abs(dot3(nf.Nv, nf.Nv) - 4 / Q2) / (4 / Q2));
      // 渐近方向 (1,1)、(1,−1) 法曲率为 0
      asymErr = Math.max(asymErr, Math.abs(fd.knPlus), Math.abs(fd.knMinus));
      // 对称性 P(−u,v)=(−x,y,z)、P(u,−v)=(x,−y,z) 与 Weierstrass 一致
      const pMu = enneperPoint(-u, v), pMv = enneperPoint(u, -v);
      symErr = Math.max(symErr,
        norm3(sub3(pMu, [-fr.P[0], fr.P[1], fr.P[2]])),
        norm3(sub3(pMv, [fr.P[0], -fr.P[1], fr.P[2]])));
      weierstrassErr = Math.max(weierstrassErr, norm3(sub3(enneperWeierstrass(u, v), fr.P)));
      kMin = Math.min(kMin, kAna);
      kMax = Math.max(kMax, kAna);
    }
  }

  // 解析面积 / 总曲率闭式与两级独立极坐标 Simpson 收敛核对
  const area = enneperAnalyticArea(RB);
  const areaHi = enneperSimpsonArea(RB, ENNEPER_AREA_CHECK_HI);
  const areaLo = enneperSimpsonArea(RB, ENNEPER_AREA_CHECK_LO);
  const areaErr = Math.max(Math.abs(area - areaHi) / area, Math.abs(areaHi - areaLo) / areaHi);
  const totalCurv = enneperAnalyticTotalCurvature(RB);
  const totalCurvHi = enneperSimpsonTotalCurvature(RB, ENNEPER_AREA_CHECK_HI);
  const totalCurvErr = Math.abs(totalCurv - totalCurvHi) / Math.abs(totalCurv);
  // R→∞ 总曲率下界 −4π（以 R=10000 核验解析式收敛）
  const totalCurvLimitErr = Math.abs(enneperAnalyticTotalCurvature(10000) + 4 * Math.PI) / (4 * Math.PI);

  const checks = {
    metricErr, normalErr, curvErr, weingartenErr,
    asymErr, symErr, weierstrassErr, areaErr, totalCurvErr, totalCurvLimitErr,
  };
  for (const [key, val] of Object.entries(checks)) {
    const limit = key === 'curvErr' || key === 'weingartenErr' || key === 'asymErr' ? ENNEPER_CURV_TOL : ENNEPER_CHECK_EPS;
    if (val > limit) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  const frameQ = enneperQ(0, 0);
  return {
    ok: true, R: RB, axis, center, mode,
    radialLines: radialLines.val, ringLines: ringLines.val,
    radialSteps: radialSteps.val, ringSteps: ringSteps.val, asymLines: asymLines.val,
    area, areaHi, areaLo, totalCurv, totalCurvHi,
    kOrigin: -4 / (frameQ * frameQ), kOrigin1: 2 / (frameQ * frameQ), kOrigin2: -2 / (frameQ * frameQ),
    kMin, kMax, injective: RB <= 1,
    checks,
    xyReach: RB + RB ** 3 / 3,
    zRange: [-RB * RB, RB * RB],
  };
}

export function resolveEnneper3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'asymUColor', 'asymVColor', 'edgeColor',
    'axisColor', 'frameColor', 'pointColor', 'labelColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = enneperGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? ENNEPER_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < ENNEPER_VERTEX_SIZE_MIN || vertexSize > ENNEPER_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${ENNEPER_VERTEX_SIZE_MIN}~${ENNEPER_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? ENNEPER_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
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

  const modeDefaults = {
    asSurface: geo.mode !== 'asymptotics',
    asAsymptotics: geo.mode !== 'surface',
    asEdges: geo.mode !== 'surface',
    asAxis: true,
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

  const prefix = cmd0.id === undefined ? 'enneper3d' : cmd0.id;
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

  const pal = ENNEPER_COLORS;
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
  const { R, axis, center, radialLines, ringLines, radialSteps, ringSteps, asymLines } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const surf = (u, v) => r4Vec(W(...enneperPoint(u, v)));

  // 圆盘等温参数网：同心圆 + 过心径向线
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

  // 两族渐近线（法曲率恒为 0）：参数域中 u−v=const 与 u+v=const 的 45° 弦
  if (flags.asAsymptotics) {
    const rot = Math.SQRT1_2;
    for (let k = 0; k < asymLines; k++) {
      const off = -0.8 * R + 1.6 * R * k / Math.max(1, asymLines - 1);
      for (const [tag, col] of [['p', asymUColor], ['m', asymVColor]]) {
        // a=(u+v)/√2, b=(u−v)/√2；tag='p' 取 b=off/√2（u−v=off），tag='m' 取 a=off/√2（u+v=off）
        const fixed = off * rot;
        const half = Math.sqrt(Math.max(0, R * R - fixed * fixed));
        const pt = (s) => {
          const a = tag === 'p' ? s : fixed;
          const b = tag === 'p' ? fixed : s;
          return surf((a + b) * rot, (a - b) * rot);
        };
        for (let m = 0; m < ENNEPER_ASYM_SEGS; m++) {
          const s1 = -half + 2 * half * m / ENNEPER_ASYM_SEGS;
          const s2 = -half + 2 * half * (m + 1) / ENNEPER_ASYM_SEGS;
          items.push(mkLine(
            nextId(`${stem}_as${tag}_${k}_${m}`.slice(0, 64)), pt(s1), pt(s2), col
          ));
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
  if (flags.asAxis) {
    const half = Math.max(1, Math.abs(geo.zRange[0]), Math.abs(geo.zRange[1])) + 0.5;
    items.push(mkLine(nextId(`${stem}_wn`.slice(0, 64)), r4Vec(W(0, 0, -half)), r4Vec(W(0, 0, half)), axisColor));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
  }

  // (frameU, frameV) 处正交活动标架：P_u、P_v、N 两两正交
  const fr = enneperFrame(frameU, frameV);
  const frameBase = r4Vec(W(fr.P[0], fr.P[1], fr.P[2]));
  if (flags.asFrame) {
    for (const [tag, dir] of [['u', fr.Pu], ['v', fr.Pv], ['n', fr.N]]) {
      const unit = mul3(dir, 1 / norm3(dir));
      const tip = r4Vec(W(fr.P[0] + frameScale * unit[0], fr.P[1] + frameScale * unit[1], fr.P[2] + frameScale * unit[2]));
      items.push(mkLine(nextId(`${stem}_f${tag}`.slice(0, 64)), frameBase, tip, frameColor));
    }
  }

  // 特征点：顶点 O、标架基点 F、四条主截线端点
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
    items.push(mkLabel(nextId(`${stem}_lO`.slice(0, 64)), `顶点 O(0,0,0)，H≡0 极小曲面，K(O)=−4=−4/Q⁴`, lift(featurePts[1].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lA`.slice(0, 64)), `u 轴截面 z=u²≥0，P(R,0)=(${r4(geo.xyReach)},0,${r4(R * R)})`, lift(featurePts[2].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lB`.slice(0, 64)), `v 轴截面 z=−v²≤0，P(0,R)=(0,${r4(geo.xyReach)},${r4(-R * R)})`, lift(featurePts[3].pos, -1)));
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(u=${r4(frameU)},v=${r4(frameV)})，等温网 E=G=Q²、F=0`, lift(featurePts[0].pos, 1)));
  }

  if (flags.asReadouts) {
    const base = r4Vec(W(geo.xyReach + 0.8, 0, Math.max(1, Math.abs(geo.zRange[1])) + 0.8));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `恩内佩尔极小曲面 P(u,v)=(u−u³/3+uv², v−v³/3+vu², u²−v²)（R=${r4(R)}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rparam`), `Weierstrass f=1,g=w：Re(w−w³/3, −i(w+w³/3), w²)，Q=1+u²+v²，E=G=Q²、F=0、EG−F²=Q⁴`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rcurv`), `N=(−2u,2v,1−ρ²)/Q，e=2、f=0、g=−2 ⇒ H≡0、K=−4/Q⁴<0∈[${r4(geo.kMin)},${r4(geo.kMax)}]`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rmin`), `主曲率 k₁=2/Q²、k₂=−2/Q² 等大反号，Weingarten N_u=−(2/Q²)P_u、N_v=+(2/Q²)P_v（高斯映射共形）`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rasym`), `渐近方向 du=±dv（u−v=const / u+v=const 两族 45° 弦，法曲率 kₙ≡0），关于 yz/xz 平面对称`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `面积 A=π[(1+R²)³−1]/3=${r4(geo.area)}（128²/256² Simpson=${r4(geo.areaLo)}）`, at(5)));
    items.push(mkLabel(nextId(`${stem}_rtotal`), `总曲率 ∫K dA=−4πR²/(1+R²)=${r4(geo.totalCurv)}（R→∞ 趋于 −4π≈−12.5664）；${geo.injective ? 'R≤1 无自交' : 'R>1 参数域边界有自交'}`, at(6)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `等温网/法向/中心差分极小曲率/Weingarten/渐近/对称/复表示/面积与总曲率逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(7)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, R: r4(R), axis, center: r4Vec(center), mode: geo.mode,
      radialLines, ringLines, radialSteps, ringSteps, asymLines,
      frameU: r4(frameU), frameV: r4(frameV), frameScale: r4(frameScale),
      area: r4(geo.area), areaHi: r4(geo.areaHi), areaLo: r4(geo.areaLo),
      totalCurv: r4(geo.totalCurv), totalCurvHi: r4(geo.totalCurvHi),
      kOrigin: r4(geo.kOrigin), kOrigin1: r4(geo.kOrigin1), kOrigin2: r4(geo.kOrigin2),
      kMin: r4(geo.kMin), kMax: r4(geo.kMax), injective: geo.injective,
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      surfaceColor, asymUColor, asymVColor, edgeColor, axisColor, frameColor, pointColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
