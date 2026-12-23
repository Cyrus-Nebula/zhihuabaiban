/**
 * 立体画板「伪球面」（pseudosphere3d · D110 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（伪球面 / 曳物线旋转面 / 常负曲率曲面，Beltrami 1868 年给出，
 *   局部等距于双曲平面 H²，轴为 z，喉圆半径（曳物线常数）为 a）：
 *   母曳物线（tractrix）：ρ(s)=a·sech s、z(s)=a(s−tanh s)，s∈[s0,S]，s0>0，
 *   绕 z 轴旋转得 P(s,v)=(a sech s cos v, a sech s sin v, a(s−tanh s))。
 *   记 ê_r=(cos v, sin v, 0)、ê_φ=(−sin v, cos v, 0)、ẑ=(0,0,1)，则
 *   P_s = a tanh s(−sech s ê_r + tanh s ẑ)，P_v = a sech s ê_φ，
 *   第一基本形式 E=a²tanh²s、F=0、G=a²sech²s，EG−F²=a⁴tanh²s·sech²s，
 *   面积元 dA=a² tanh s sech s ds dv。
 *   单位法向 N=tanh s ê_r + sech s ẑ（|N|≡1、N·P_s=N·P_v=0），
 *   注意 P_s×P_v=−√EG·N，中心差分法向须取 −(P_s×P_v)/|P_s×P_v| 与解析同向。
 *   第二基本形式 e=a tanh s sech s、f=0、g=−a tanh s sech s，
 *   主曲率 k₁=e/E=1/(a sinh s)、k₂=g/G=−sinh s/a，
 *   高斯曲率 K=k₁k₂≡−1/a²（处处常负曲率，与 a 无关），
 *   平均曲率 H=(k₁+k₂)/2=(1−sinh²s)/(2a sinh s) 非常数
 *   （仅沿 sinh s=1 的纬圆 H=0，故不是极小曲面，与悬链面/正螺旋面/恩内佩尔面形成对照）。
 *   渐近方向 e ds²+g dv²=0 ⇒ dv=±ds（两族 45° 螺旋渐近线，法曲率 kₙ≡0）。
 *   曳物线定义性特征：切线长 |PT|=√(ρ²+(a tanh s)²)=a 恒定，
 *   切线交 z 轴于高度 z+a tanh s=a·s。
 *   面积闭式（单叶）A₁=2πa²(sech s0 − sech S)，双叶 A=2A₁；
 *   总曲率 ∫K dA=−A/a²（单叶 −2π(sech s0−sech S)，s0→0、S→∞ 时 A₁→2πa²、总曲率→−2π）；
 *   经线弧长 L=a ln(cosh S / cosh s0)，纬圆周长 C(s)=2πa sech s。
 *
 * 与既有命令区别：catenoid3d（悬链面，H≡0 的旋转极小曲面）、
 * helicoid3d（正螺旋面极小直纹面）、enneper3d（Weierstrass 等温极小面）、
 * hyperboloid3d / hyperbolicparaboloid3d（负曲率但非恒定）、
 * spherezone3d / sphericalcap3d（正曲率球面旋转体）、revolve3d、2D 曳物线
 * 都不是常负曲率 K≡−1/a² 的曳物线旋转面；pseudosphere3d 专补
 * 「伪球面 / 常负曲率 / 双曲平面局部模型 / 曳物线切线长恒 a / 非极小曲面」考点。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

/** 参数边界与默认 */
export const PSEUDOSPHERE_A_DEFAULT = 1;
export const PSEUDOSPHERE_A_MIN = 0.2;
export const PSEUDOSPHERE_A_MAX = 3;
export const PSEUDOSPHERE_S0_DEFAULT = 0.35;
export const PSEUDOSPHERE_S0_MIN = 0.1;
export const PSEUDOSPHERE_S0_MAX = 1.5;
export const PSEUDOSPHERE_S_DEFAULT = 2.2;
export const PSEUDOSPHERE_S_MIN = 1;
export const PSEUDOSPHERE_S_MAX = 4.5;
export const PSEUDOSPHERE_S_GAP = 0.3;
export const PSEUDOSPHERE_MERIDIAN_LINES_DEFAULT = 10;
export const PSEUDOSPHERE_MERIDIAN_LINES_MIN = 4;
export const PSEUDOSPHERE_MERIDIAN_LINES_MAX = 48;
export const PSEUDOSPHERE_PARALLEL_LINES_DEFAULT = 6;
export const PSEUDOSPHERE_PARALLEL_LINES_MIN = 3;
export const PSEUDOSPHERE_PARALLEL_LINES_MAX = 25;
export const PSEUDOSPHERE_S_STEPS_DEFAULT = 16;
export const PSEUDOSPHERE_S_STEPS_MIN = 6;
export const PSEUDOSPHERE_S_STEPS_MAX = 64;
export const PSEUDOSPHERE_V_STEPS_DEFAULT = 24;
export const PSEUDOSPHERE_V_STEPS_MIN = 8;
export const PSEUDOSPHERE_V_STEPS_MAX = 96;
export const PSEUDOSPHERE_ASYM_LINES_DEFAULT = 4;
export const PSEUDOSPHERE_ASYM_LINES_MIN = 2;
export const PSEUDOSPHERE_ASYM_LINES_MAX = 15;
export const PSEUDOSPHERE_ASYM_STEPS_DEFAULT = 12;
export const PSEUDOSPHERE_ASYM_STEPS_MIN = 6;
export const PSEUDOSPHERE_ASYM_STEPS_MAX = 48;
export const PSEUDOSPHERE_AREA_CHECK_LO = 128;
export const PSEUDOSPHERE_AREA_CHECK_HI = 256;
export const PSEUDOSPHERE_DIFF_H = 1e-4;
export const PSEUDOSPHERE_CHECK_S = 10;
export const PSEUDOSPHERE_CHECK_V = 8;
export const PSEUDOSPHERE_CHECK_EPS = 1e-6;
export const PSEUDOSPHERE_CURV_TOL = 1e-5;
export const PSEUDOSPHERE_MODE_DEFAULT = 'both';
export const PSEUDOSPHERE_MODES = Object.freeze(['both', 'surface', 'asymptotics']);
export const PSEUDOSPHERE_LEAVES = Object.freeze(['upper', 'both']);
export const PSEUDOSPHERE_AXES = Object.freeze(['x', 'y', 'z']);
export const PSEUDOSPHERE_VERTEX_SIZE_DEFAULT = 0.09;
export const PSEUDOSPHERE_VERTEX_SIZE_MIN = 0.01;
export const PSEUDOSPHERE_VERTEX_SIZE_MAX = 1;
export const PSEUDOSPHERE_LABEL_LIFT_DEFAULT = 0.15;
export const PSEUDOSPHERE_COLORS = Object.freeze([
  '#38bdf8', '#f59e0b', '#e11d48', '#16a34a', '#7c3aed', '#64748b', '#222222', '#0ea5e9',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);
const sech = (s) => 1 / Math.cosh(s);
const tanh = (s) => Math.tanh(s);

/** 局部坐标 (x,y,z) 依轴映射到世界坐标；中心为 center */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/**
 * 伪球面上叶参数点 P(s,v)=(a sech s cos v, a sech s sin v, a(s−tanh s))。
 * sign=−1 给出关于 xy 平面镜像的下叶。
 */
export function pseudospherePoint(a, s, v, sign = 1) {
  const rho = a * sech(s);
  return [rho * Math.cos(v), rho * Math.sin(v), sign * a * (s - tanh(s))];
}

/** 母曳物线截面 (ρ(s), z(s)) */
export function pseudosphereTractrix(a, s) {
  return [a * sech(s), a * (s - tanh(s))];
}

/**
 * 曳物线切线性质：从点 (ρ,z) 沿单位切向到 z 轴的切线长恒为 a，
 * 交点高度 z+a tanh s = a·s。
 */
export function pseudosphereTangent(a, s) {
  const rho = a * sech(s);
  const z = a * (s - tanh(s));
  const tangentLen = Math.hypot(rho, a * tanh(s));
  return { rho, z, tangentLen, axisHitZ: a * s };
}

/** 解析活动标架与第一/第二基本形式、H、K、主曲率、面积密度、切线长 */
export function pseudosphereFrame(a, s, v, sign = 1) {
  const sh = sech(s), th = tanh(s), cosv = Math.cos(v), sinv = Math.sin(v);
  const er = [cosv, sinv, 0], ephi = [-sinv, cosv, 0], ez = [0, 0, sign];
  const P = pseudospherePoint(a, s, v, sign);
  const Ps = add3(mul3(er, -a * sh * th), mul3(ez, a * th * th));
  const Pv = mul3(ephi, a * sh);
  const N = add3(mul3(er, th * sign), [0, 0, sh]);
  const E = a * a * th * th, F = 0, G = a * a * sh * sh;
  const den = E * G - F * F;
  const e = a * th * sh * sign, f = 0, g = -a * th * sh * sign;
  const H = (e * G - 2 * f * F + g * E) / (2 * den);
  const K = (e * g - f * f) / den;
  const sinh = Math.sinh(s);
  const k1 = e / E, k2 = g / G;
  return {
    P, Ps, Pv, N, E, F, G, e, f, g, H, K, den,
    k1, k2, areaDensity: a * a * th * sh,
    rho: a * sh, z: P[2], tangentLen: pseudosphereTangent(a, s).tangentLen,
    expectedH: sign * (1 - sinh * sinh) / (2 * a * sinh),
    expectedK: -1 / (a * a),
    expectedK1: 1 / (a * sinh),
    expectedK2: -sinh / a,
  };
}

/** 固定步长中心差分独立复算第一/第二基本形式、H/K 与渐近方向法曲率 */
export function pseudosphereCurvatureFD(a, s, v, h = PSEUDOSPHERE_DIFF_H) {
  const P = pseudospherePoint(a, s, v);
  const Ps = mul3(sub3(pseudospherePoint(a, s + h, v), pseudospherePoint(a, s - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(pseudospherePoint(a, s, v + h), pseudospherePoint(a, s, v - h)), 1 / (2 * h));
  const Pss = mul3(add3(sub3(pseudospherePoint(a, s + h, v), mul3(P, 2)), pseudospherePoint(a, s - h, v)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(pseudospherePoint(a, s, v + h), mul3(P, 2)), pseudospherePoint(a, s, v - h)), 1 / (h * h));
  const Psv = mul3(
    sub3(sub3(pseudospherePoint(a, s + h, v + h), pseudospherePoint(a, s + h, v - h)),
      sub3(pseudospherePoint(a, s - h, v + h), pseudospherePoint(a, s - h, v - h))),
    1 / (4 * h * h)
  );
  // P_s × P_v = −√EG·N，取反号与解析单位法向 N=tanh s ê_r + sech s ẑ 同向
  const nRaw = [
    Ps[1] * Pv[2] - Ps[2] * Pv[1],
    Ps[2] * Pv[0] - Ps[0] * Pv[2],
    Ps[0] * Pv[1] - Ps[1] * Pv[0],
  ];
  const N = mul3(nRaw, -1 / norm3(nRaw));
  const E = dot3(Ps, Ps), F = dot3(Ps, Pv), G = dot3(Pv, Pv);
  const e = dot3(Pss, N), f = dot3(Psv, N), g = dot3(Pvv, N);
  const den = E * G - F * F;
  return {
    P, Ps, Pv, Pss, Psv, Pvv, N, E, F, G, e, f, g, den,
    H: (e * G - 2 * f * F + g * E) / (2 * den),
    K: (e * g - f * f) / den,
    // 渐近方向 (ds,dv)=(1,±1) 的法曲率
    knPlus: (e + 2 * f + g) / (E + 2 * F + G),
    knMinus: (e - 2 * f + g) / (E - 2 * F + G),
  };
}

/** 复合 Simpson 一维积分（步数须为偶数） */
function simpson1(fn, lo, hi, steps) {
  const h = (hi - lo) / steps;
  let sum = fn(lo) + fn(hi);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * fn(lo + i * h);
  return sum * h / 3;
}

/** 独立二维 Simpson 面积核对（与用户网格密度解耦） */
export function pseudosphereSimpsonArea(a, s0, S, steps = PSEUDOSPHERE_AREA_CHECK_HI) {
  return simpson1(
    (s) => simpson1(() => a * a * tanh(s) * sech(s), 0, 2 * Math.PI, steps),
    s0, S, steps
  );
}

/** 独立二维 Simpson 总曲率核对 ∫∫ K dA */
export function pseudosphereSimpsonTotalCurvature(a, s0, S, steps = PSEUDOSPHERE_AREA_CHECK_HI) {
  return simpson1(
    (s) => simpson1(() => -(tanh(s) * sech(s)), 0, 2 * Math.PI, steps),
    s0, S, steps
  );
}

/** 单叶面积闭式 A₁=2πa²(sech s0 − sech S) */
export function pseudosphereAnalyticArea(a, s0, S, leaves = 'both') {
  const one = 2 * Math.PI * a * a * (sech(s0) - sech(S));
  return leaves === 'upper' ? one : 2 * one;
}

/** 总曲率闭式 −A/a² */
export function pseudosphereAnalyticTotalCurvature(a, s0, S, leaves = 'both') {
  return -pseudosphereAnalyticArea(a, s0, S, leaves) / (a * a);
}

/** 经线（曳物线段）弧长闭式 a ln(cosh S / cosh s0) */
export function pseudosphereAnalyticMeridianLength(a, s0, S) {
  return a * Math.log(Math.cosh(S) / Math.cosh(s0));
}

/** 独立 Simpson 经线弧长核对 ∫ a tanh s ds */
export function pseudosphereSimpsonMeridianLength(a, s0, S, steps = PSEUDOSPHERE_AREA_CHECK_HI) {
  return simpson1((s) => a * tanh(s), s0, S, steps);
}

/** 纬圆周长闭式 2πa sech s */
export function pseudosphereCircumference(a, s) {
  return 2 * Math.PI * a * sech(s);
}

/**
 * 纯几何解：伪球面 pseudosphere3d。
 * 返回 { ok, a, s0, S, leaves, axis, center, mode, ..., checks, ... }。
 */
export function pseudosphereGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !PSEUDOSPHERE_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? PSEUDOSPHERE_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !PSEUDOSPHERE_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/asymptotics' };

  const leaves = c0.leaves === undefined ? 'both' : c0.leaves;
  if (typeof leaves !== 'string' || !PSEUDOSPHERE_LEAVES.includes(leaves)) return { ok: false, error: 'leaves 需为 upper/both' };

  const readRange = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isFinite(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max}` };
    }
    return { ok: true, val };
  };
  const a = readRange('a', PSEUDOSPHERE_A_DEFAULT, PSEUDOSPHERE_A_MIN, PSEUDOSPHERE_A_MAX);
  if (!a.ok) return a;
  const s0 = readRange('s0', PSEUDOSPHERE_S0_DEFAULT, PSEUDOSPHERE_S0_MIN, PSEUDOSPHERE_S0_MAX);
  if (!s0.ok) return s0;
  const S = readRange('S', PSEUDOSPHERE_S_DEFAULT, PSEUDOSPHERE_S_MIN, PSEUDOSPHERE_S_MAX);
  if (!S.ok) return S;
  if (S.val < s0.val + PSEUDOSPHERE_S_GAP) {
    return { ok: false, error: `S 需不小于 s0+${PSEUDOSPHERE_S_GAP}` };
  }

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const meridianLines = intParam('meridianLines', PSEUDOSPHERE_MERIDIAN_LINES_DEFAULT, PSEUDOSPHERE_MERIDIAN_LINES_MIN, PSEUDOSPHERE_MERIDIAN_LINES_MAX);
  if (!meridianLines.ok) return meridianLines;
  const parallelLines = intParam('parallelLines', PSEUDOSPHERE_PARALLEL_LINES_DEFAULT, PSEUDOSPHERE_PARALLEL_LINES_MIN, PSEUDOSPHERE_PARALLEL_LINES_MAX);
  if (!parallelLines.ok) return parallelLines;
  const sSteps = intParam('sSteps', PSEUDOSPHERE_S_STEPS_DEFAULT, PSEUDOSPHERE_S_STEPS_MIN, PSEUDOSPHERE_S_STEPS_MAX);
  if (!sSteps.ok) return sSteps;
  const vSteps = intParam('vSteps', PSEUDOSPHERE_V_STEPS_DEFAULT, PSEUDOSPHERE_V_STEPS_MIN, PSEUDOSPHERE_V_STEPS_MAX);
  if (!vSteps.ok) return vSteps;
  const asymLines = intParam('asymLines', PSEUDOSPHERE_ASYM_LINES_DEFAULT, PSEUDOSPHERE_ASYM_LINES_MIN, PSEUDOSPHERE_ASYM_LINES_MAX);
  if (!asymLines.ok) return asymLines;
  const asymSteps = intParam('asymSteps', PSEUDOSPHERE_ASYM_STEPS_DEFAULT, PSEUDOSPHERE_ASYM_STEPS_MIN, PSEUDOSPHERE_ASYM_STEPS_MAX);
  if (!asymSteps.ok) return asymSteps;

  const A = a.val, s0B = s0.val, SB = S.val;
  const leafCount = leaves === 'upper' ? 1 : 2;

  // 逐内部点：正交网、单位法向、常负曲率 K=−1/a²、非极小 H、曳物线切线长恒 a、渐近方向
  let metricErr = 0, normalErr = 0, curvErr = 0, tractrixErr = 0;
  let asymErr = 0, constCurvErr = 0;
  const h = PSEUDOSPHERE_DIFF_H;
  for (let i = 0; i <= PSEUDOSPHERE_CHECK_S; i++) {
    const s = s0B + (SB - s0B) * i / PSEUDOSPHERE_CHECK_S;
    for (let j = 0; j <= PSEUDOSPHERE_CHECK_V; j++) {
      const v = 2 * Math.PI * j / PSEUDOSPHERE_CHECK_V;
      const fr = pseudosphereFrame(A, s, v);
      const fd = pseudosphereCurvatureFD(A, s, v);
      const kAna = -1 / (A * A);
      metricErr = Math.max(metricErr,
        Math.abs(fd.E - fr.E) / fr.E, Math.abs(fd.F) / Math.max(1e-9, fr.G),
        Math.abs(fd.G - fr.G) / fr.G, Math.abs(fd.den - fr.den) / fr.den,
        Math.abs(fr.areaDensity - Math.sqrt(fr.den)) / fr.areaDensity);
      normalErr = Math.max(normalErr,
        Math.abs(norm3(fr.N) - 1), Math.abs(dot3(fr.N, fr.Ps)) / norm3(fr.Ps),
        Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv), norm3(sub3(fd.N, fr.N)));
      curvErr = Math.max(curvErr,
        Math.abs(fd.e - fr.e) / (A * tanh(s)), Math.abs(fd.f) / (A * tanh(s)),
        Math.abs(fd.g - fr.g) / (A * tanh(s)),
        Math.abs(fd.H - fr.expectedH) / Math.max(1, Math.abs(fr.expectedH)),
        Math.abs(fr.H - fr.expectedH) / Math.max(1, Math.abs(fr.expectedH)),
        Math.abs(fd.K - kAna) / Math.abs(kAna), Math.abs(fr.K - kAna) / Math.abs(kAna),
        Math.abs(fr.k1 - fr.expectedK1) / Math.abs(fr.expectedK1),
        Math.abs(fr.k2 - fr.expectedK2) / Math.abs(fr.expectedK2),
        Math.abs(fr.k1 * fr.k2 - kAna) / Math.abs(kAna));
      const tr = pseudosphereTangent(A, s);
      const trRho = (pseudosphereTractrix(A, s + h)[0] - pseudosphereTractrix(A, s - h)[0]) / (2 * h);
      const trZ = (pseudosphereTractrix(A, s + h)[1] - pseudosphereTractrix(A, s - h)[1]) / (2 * h);
      tractrixErr = Math.max(tractrixErr,
        Math.abs(tr.tangentLen - A) / A,
        Math.abs(tr.axisHitZ - A * s) / (A * (1 + s)),
        Math.abs(trRho + A * sech(s) * tanh(s)) / A,
        Math.abs(trZ - A * tanh(s) * tanh(s)) / A,
        Math.abs(Math.hypot(trRho, trZ) - A * tanh(s)) / A);
      asymErr = Math.max(asymErr, Math.abs(fd.knPlus), Math.abs(fd.knMinus),
        Math.abs(fd.e + fd.g) / (A * tanh(s)));
      constCurvErr = Math.max(constCurvErr, Math.abs(fr.K - kAna) / Math.abs(kAna));
    }
  }

  // 面积 / 总曲率 / 经线弧长闭式与两级独立 Simpson 核对
  const area = pseudosphereAnalyticArea(A, s0B, SB, leaves);
  const areaHi = leafCount * pseudosphereSimpsonArea(A, s0B, SB, PSEUDOSPHERE_AREA_CHECK_HI);
  const areaLo = leafCount * pseudosphereSimpsonArea(A, s0B, SB, PSEUDOSPHERE_AREA_CHECK_LO);
  const areaErr = Math.max(Math.abs(area - areaHi) / area, Math.abs(areaHi - areaLo) / areaHi);
  const totalCurv = pseudosphereAnalyticTotalCurvature(A, s0B, SB, leaves);
  const totalCurvHi = leafCount * pseudosphereSimpsonTotalCurvature(A, s0B, SB, PSEUDOSPHERE_AREA_CHECK_HI);
  const totalCurvErr = Math.abs(totalCurv - totalCurvHi) / Math.abs(totalCurv);
  const meridianLength = pseudosphereAnalyticMeridianLength(A, s0B, SB);
  const meridianLengthHi = pseudosphereSimpsonMeridianLength(A, s0B, SB, PSEUDOSPHERE_AREA_CHECK_HI);
  const meridianErr = Math.abs(meridianLength - meridianLengthHi) / meridianLength;
  const rimCircum = pseudosphereCircumference(A, s0B);
  const tipCircum = pseudosphereCircumference(A, SB);
  const circumErr = Math.abs(rimCircum - 2 * Math.PI * pseudosphereTractrix(A, s0B)[0]) / rimCircum;

  const checks = {
    metricErr, normalErr, curvErr, tractrixErr,
    asymErr, constCurvErr, areaErr, totalCurvErr, meridianErr, circumErr,
  };
  for (const [key, val] of Object.entries(checks)) {
    const limit = key === 'curvErr' || key === 'tractrixErr' || key === 'asymErr' ? PSEUDOSPHERE_CURV_TOL : PSEUDOSPHERE_CHECK_EPS;
    if (val > limit) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  const sHZero = Math.asinh(1); // sinh s=1 ⇒ H=0 的纬圆
  return {
    ok: true, a: A, s0: s0B, S: SB, leaves, axis, center, mode,
    meridianLines: meridianLines.val, parallelLines: parallelLines.val,
    sSteps: sSteps.val, vSteps: vSteps.val, asymLines: asymLines.val, asymSteps: asymSteps.val,
    area, areaHi, areaLo, totalCurv, totalCurvHi, meridianLength, meridianLengthHi,
    rimCircum, tipCircum, rimRadius: A * sech(s0B), tipRadius: A * sech(SB),
    zRim: A * (s0B - tanh(s0B)), zTip: A * (SB - tanh(SB)), sHZero,
    K: -1 / (A * A), hZeroInRange: sHZero >= s0B && sHZero <= SB,
    checks,
  };
}

export function resolvePseudosphere3D(cmd, state) {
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

  const geo = pseudosphereGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? PSEUDOSPHERE_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < PSEUDOSPHERE_VERTEX_SIZE_MIN || vertexSize > PSEUDOSPHERE_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${PSEUDOSPHERE_VERTEX_SIZE_MIN}~${PSEUDOSPHERE_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? PSEUDOSPHERE_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = cmd0.frameScale === undefined ? 0.6 : num(cmd0.frameScale);
  if (frameScale === null || frameScale < 0.1 || frameScale > 3) {
    return { ok: false, error: 'frameScale 需为 0.1~3' };
  }
  const frameS = cmd0.frameS === undefined ? (geo.s0 + geo.S) / 2 : num(cmd0.frameS);
  if (frameS === null || !Number.isFinite(frameS) || frameS < geo.s0 || frameS > geo.S) {
    return { ok: false, error: `frameS 需为 s0~S（${r4(geo.s0)}~${r4(geo.S)}）` };
  }
  const frameV = cmd0.frameV === undefined ? 0 : num(cmd0.frameV);
  if (frameV === null || !Number.isFinite(frameV) || frameV < -2 * Math.PI || frameV > 2 * Math.PI) {
    return { ok: false, error: 'frameV 需为 −2π~2π' };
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

  const prefix = cmd0.id === undefined ? 'pseudosphere3d' : cmd0.id;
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

  const pal = PSEUDOSPHERE_COLORS;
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
  const { a, s0, S, leaves, axis, center, meridianLines, parallelLines, sSteps, vSteps, asymLines, asymSteps } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const surf = (s, v, sign = 1) => r4Vec(W(...pseudospherePoint(a, s, v, sign)));
  const signs = leaves === 'upper' ? [1] : [1, -1];
  const tagLeaf = (sign) => (sign === 1 ? 'u' : 'd');

  // 正交参数网：经线（曳物线，v=const）与纬圆（s=const）
  if (flags.asSurface) {
    for (const sign of signs) {
      const lf = tagLeaf(sign);
      for (let k = 0; k < meridianLines; k++) {
        const v = 2 * Math.PI * k / meridianLines;
        for (let m = 0; m < sSteps; m++) {
          const s1 = s0 + (S - s0) * m / sSteps, s2 = s0 + (S - s0) * (m + 1) / sSteps;
          items.push(mkLine(
            nextId(`${stem}_ml${lf}_${k}_${m}`.slice(0, 64)),
            surf(s1, v, sign), surf(s2, v, sign), surfaceColor
          ));
        }
      }
      for (let k = 0; k < parallelLines; k++) {
        const s = s0 + (S - s0) * (k + 1) / (parallelLines + 1);
        for (let m = 0; m < vSteps; m++) {
          const v1 = 2 * Math.PI * m / vSteps, v2 = 2 * Math.PI * (m + 1) / vSteps;
          items.push(mkLine(
            nextId(`${stem}_pl${lf}_${k}_${m}`.slice(0, 64)),
            surf(s, v1, sign), surf(s, v2, sign), surfaceColor
          ));
        }
      }
    }
  }

  // 两族 45° 螺旋渐近线：dv=±ds，法曲率恒为 0
  if (flags.asAsymptotics) {
    for (const sign of signs) {
      const lf = tagLeaf(sign);
      for (let k = 0; k < asymLines; k++) {
        const v0 = 2 * Math.PI * k / asymLines;
        for (const [tag, dir, col] of [['p', 1, asymUColor], ['m', -1, asymVColor]]) {
          for (let m = 0; m < asymSteps; m++) {
            const s1 = s0 + (S - s0) * m / asymSteps, s2 = s0 + (S - s0) * (m + 1) / asymSteps;
            items.push(mkLine(
              nextId(`${stem}_as${tag}${lf}_${k}_${m}`.slice(0, 64)),
              surf(s1, v0 + dir * (s1 - s0), sign),
              surf(s2, v0 + dir * (s2 - s0), sign),
              col
            ));
          }
        }
      }
    }
  }

  // 上下截断边缘圆、主母线截面与曳物线切线（切线长恒 a）
  if (flags.asEdges) {
    for (const sign of signs) {
      const lf = tagLeaf(sign);
      for (const [tag, s] of [['r', s0], ['t', S]]) {
        for (let m = 0; m < vSteps; m++) {
          const v1 = 2 * Math.PI * m / vSteps, v2 = 2 * Math.PI * (m + 1) / vSteps;
          items.push(mkLine(
            nextId(`${stem}_ed${tag}${lf}_${m}`.slice(0, 64)),
            surf(s, v1, sign), surf(s, v2, sign), edgeColor
          ));
        }
      }
      for (const v of [0, Math.PI]) {
        for (let m = 0; m < sSteps; m++) {
          const s1 = s0 + (S - s0) * m / sSteps, s2 = s0 + (S - s0) * (m + 1) / sSteps;
          items.push(mkLine(
            nextId(`${stem}_mp${lf}_${v > 0 ? 1 : 0}_${m}`.slice(0, 64)),
            surf(s1, v, sign), surf(s2, v, sign), edgeColor
          ));
        }
      }
      // 标架参数处的母曳物线切线：从曲面上点连到 z 轴交点 T，长度恒 a
      const tr = pseudosphereTangent(a, frameS);
      const pTan = r4Vec(W(tr.rho, 0, sign * tr.z));
      const pHit = r4Vec(W(0, 0, sign * tr.axisHitZ));
      items.push(mkLine(nextId(`${stem}_tn${lf}`.slice(0, 64)), pTan, pHit, edgeColor));
    }
  }

  // 中心轴与原点 O
  if (flags.asAxis) {
    const half = Math.max(1, Math.abs(geo.zTip)) + 0.5;
    items.push(mkLine(nextId(`${stem}_wn`.slice(0, 64)), r4Vec(W(0, 0, -half)), r4Vec(W(0, 0, half)), axisColor));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
  }

  // (frameS, frameV) 处正交活动标架：P_s、P_v、N 两两正交
  const fr = pseudosphereFrame(a, frameS, frameV);
  const frameBase = surf(frameS, frameV);
  if (flags.asFrame) {
    for (const [tag, dir] of [['s', fr.Ps], ['v', fr.Pv], ['n', fr.N]]) {
      const unit = mul3(dir, 1 / norm3(dir));
      const tip = r4Vec(W(
        fr.P[0] + frameScale * unit[0],
        fr.P[1] + frameScale * unit[1],
        fr.P[2] + frameScale * unit[2]
      ));
      items.push(mkLine(nextId(`${stem}_f${tag}`.slice(0, 64)), frameBase, tip, frameColor));
    }
    const trF = pseudosphereTangent(a, frameS);
    const pTan = r4Vec(W(trF.rho * Math.cos(frameV), trF.rho * Math.sin(frameV), trF.z));
    const pHit = r4Vec(W(0, 0, trF.axisHitZ));
    items.push(mkLine(nextId(`${stem}_ft`.slice(0, 64)), pTan, pHit, frameColor));
  }

  // 特征点：标架基点 F、下缘 A/B、轴端 C/D、切线交轴点 T、原点 O
  const trFrame = pseudosphereTangent(a, frameS);
  const featurePts = [
    { tag: 'F', pos: frameBase },
    { tag: 'O', pos: r4Vec(W(0, 0, 0)) },
    { tag: 'A', pos: surf(s0, 0) },
    { tag: 'B', pos: surf(s0, Math.PI / 2) },
    { tag: 'C', pos: surf(S, 0) },
    { tag: 'D', pos: surf(S, Math.PI / 2) },
    { tag: 'T', pos: r4Vec(W(0, 0, trFrame.axisHitZ)) },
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
    items.push(mkLabel(nextId(`${stem}_lO`.slice(0, 64)), `原点 O，喉半径 a=${r4(a)}，K≡−1/a²=${r4(geo.K)}`, lift(featurePts[1].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lA`.slice(0, 64)), `下缘圆 s=s0=${r4(s0)}：ρ=${r4(geo.rimRadius)}、周长=${r4(geo.rimCircum)}`, lift(featurePts[2].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lC`.slice(0, 64)), `轴端圆 s=S=${r4(S)}：ρ=${r4(geo.tipRadius)}、周长=${r4(geo.tipCircum)}`, lift(featurePts[4].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lT`.slice(0, 64)), `切线长 |PT|≡a=${r4(a)}，交轴于 z=a·s=${r4(trFrame.axisHitZ)}`, lift(featurePts[6].pos, 1)));
  }

  if (flags.asReadouts) {
    const base = r4Vec(W(geo.rimRadius + 0.8, 0, Math.max(1, Math.abs(geo.zTip)) + 0.8));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `伪球面 P(s,v)=(a sech s cos v, a sech s sin v, a(s−tanh s))（a=${r4(a)}、s∈[${r4(s0)},${r4(S)}]、${leaves === 'upper' ? '单叶' : '双叶'}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rmetric`), `第一基本形式 E=a²tanh²s、F=0、G=a²sech²s，EG−F²=a⁴tanh²s·sech²s，dA=a² tanh s sech s ds dv`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rcurv`), `单位法向 N=tanh s ê_r+sech s ẑ，e=a tanh s sech s、f=0、g=−e ⇒ K≡−1/a²=${r4(geo.K)}（常负曲率，双曲平面局部模型）`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rmean`), `主曲率 k₁=1/(a sinh s)、k₂=−sinh s/a，H=(1−sinh²s)/(2a sinh s) 非常数（${geo.hZeroInRange ? `s=asinh 1≈${r4(geo.sHZero)} 处 H=0` : '本参数域 H≠0'}，非极小曲面）`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rasym`), `渐近方向 dv=±ds（两族 45° 螺旋渐近线，法曲率 kₙ≡0）；母曳物线切线长恒 a=${r4(a)}、交轴高度 z=a·s`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `面积 A=${r4(geo.area)}（128²/256² Simpson=${r4(geo.areaLo)}/${r4(geo.areaHi)}），总曲率 ∫K dA=−A/a²=${r4(geo.totalCurv)}`, at(5)));
    items.push(mkLabel(nextId(`${stem}_rmer`), `经线弧长 L=a ln(cosh S/cosh s0)=${r4(geo.meridianLength)}（Simpson=${r4(geo.meridianLengthHi)}）；下缘/轴端圆周长 ${r4(geo.rimCircum)}/${r4(geo.tipCircum)}`, at(6)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `正交网/法向/中心差分常负曲率/非极小 H/曳物线切线长/渐近方向/面积与总曲率/经线弧长逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(7)));
  }

  const frameFr = pseudosphereFrame(a, frameS, frameV);
  return {
    ok: true,
    items,
    meta: {
      id: prefix, a: r4(a), s0: r4(s0), S: r4(S), leaves, axis, center: r4Vec(center), mode: geo.mode,
      meridianLines, parallelLines, sSteps, vSteps, asymLines, asymSteps,
      frameS: r4(frameS), frameV: r4(frameV), frameScale: r4(frameScale),
      area: r4(geo.area), areaHi: r4(geo.areaHi), areaLo: r4(geo.areaLo),
      totalCurv: r4(geo.totalCurv), totalCurvHi: r4(geo.totalCurvHi),
      meridianLength: r4(geo.meridianLength), meridianLengthHi: r4(geo.meridianLengthHi),
      rimRadius: r4(geo.rimRadius), tipRadius: r4(geo.tipRadius),
      rimCircum: r4(geo.rimCircum), tipCircum: r4(geo.tipCircum),
      K: r4(geo.K), sHZero: r4(geo.sHZero), hZeroInRange: geo.hZeroInRange,
      frameK1: r4(frameFr.k1), frameK2: r4(frameFr.k2), frameH: r4(frameFr.H),
      zRim: r4(geo.zRim), zTip: r4(geo.zTip),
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
