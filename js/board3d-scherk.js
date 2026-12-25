/**
 * 立体画板「Scherk 第一曲面」（scherk3d · D115 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（Scherk's first surface / doubly periodic minimal surface，1832，
 *   局部坐标 (x,y,z)，各向同性尺度 a>0，无量纲参数 u=x/a、v=y/a）：
 *   P(u,v) = (a u, a v, a ln(cos u / cos v))，u,v ∈ (−π/2, π/2) 为基本胞腔；
 *   高度场 z(x,y) = a ln|cos(x/a) / cos(y/a)| 沿 x、y 方向均以 πa 为周期（双周期）。
 *
 *   第一基本形式（记 tu=tan u、tv=tan v、W0=1+tu²+tv²）：
 *     P_u=(a,0,−a tu)、P_v=(0,a,a tv)
 *     E=a² sec²u、F=−a² tu tv、G=a² sec²v、EG−F²=a⁴ W0 = a⁴(1+tu²+tv²)
 *   P_u×P_v=a²(tu,−tv,1)，单位法向 N=(tu,−tv,1)/√W0（朝上，|N|=1）。
 *   第二基本形式（P_uu=(0,0,−a sec²u)、P_uv=0、P_vv=(0,0,a sec²v)）：
 *     e=−a sec²u/√W0、f=0、g=a sec²v/√W0
 *     H=(eG−2fF+gE)/(2(EG−F²)) ≡ 0（极小曲面，解析与固定步长中心差分独立复算）
 *     K=(eg−f²)/(EG−F²) = −sec²u sec²v/(a² W0²) < 0（处处双曲，无脐点）
 *     k₁=−k₂=sec u sec v/(a W0)（主曲率等大反号）。
 *
 *   渐近线：e du²+2f du dv+g dv²=0 ⇒ dv/du=±cos v/cos u，积分得闭式两族
 *     asinh(tan v) − asinh(tan u) = c₁ 与 asinh(tan v) + asinh(tan u) = c₂
 *     （等价于 (sec v+tan v)(sec u+tan u)^{∓1}=C，Gudermannian 形式）；
 *     f²−eg>0 处处渐近方向实。
 *
 *   单胞腔总曲率（Gauss–Bonnet 对非紧完备极小曲面的周期胞腔）：
 *     ∫∫K dA = −∫∫ sec²u sec²v / W0^{3/2} du dv
 *    令 p=tan u、q=tan v ⇒ −∫∫_{R²} dp dq/(1+p²+q²)^{3/2} = −2π（与 a 无关），
 *    以 s,t∈(−1,1) 的 tan(πs/2) 映射做 128²/256² 中点法 + Richardson 外推核对。
 *   单胞腔面积在四个渐近角发散，故不做面积收敛校验。
 *
 *   直线族：u=±v ⇒ z=0，P=(a u, ±a u, 0) 为曲面上两族直线（周期平移得
 *   x−y=kπa、x+y=kπa、z=0）；渐近平面为 x=πa/2+kπa 与 y=πa/2+kπa。
 *
 * 与既有命令区别：helicoid3d（D104 正螺旋面）、catenoid3d（D105 悬链面）、
 * enneper3d（D109 恩内佩尔面）同为极小曲面但均为单连通；scherk3d 专补
 * 「双周期极小曲面 / 隐式图面 ln(cos x / cos y) / 渐近线闭式 asinh(tan v)±asinh(tan u) /
 * 曲面内直线族 / 单胞腔总曲率 −2π」考点。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;
const PI2 = Math.PI / 2;

/** 参数边界与默认 */
export const SCHERK_A_DEFAULT = 1.5;
export const SCHERK_A_MIN = 0.5;
export const SCHERK_A_MAX = 6;
export const SCHERK_ULINES_DEFAULT = 8;
export const SCHERK_ULINES_MIN = 2;
export const SCHERK_ULINES_MAX = 24;
export const SCHERK_VLINES_DEFAULT = 8;
export const SCHERK_VLINES_MIN = 2;
export const SCHERK_VLINES_MAX = 24;
export const SCHERK_USTEPS_DEFAULT = 24;
export const SCHERK_USTEPS_MIN = 6;
export const SCHERK_USTEPS_MAX = 64;
export const SCHERK_VSTEPS_DEFAULT = 24;
export const SCHERK_VSTEPS_MIN = 6;
export const SCHERK_VSTEPS_MAX = 64;
export const SCHERK_ASYM_COUNT_DEFAULT = 4;
export const SCHERK_ASYM_COUNT_MIN = 2;
export const SCHERK_ASYM_COUNT_MAX = 12;
export const SCHERK_QUAD_LO = 128;
export const SCHERK_QUAD_HI = 256;
export const SCHERK_DIFF_H = 1e-5;
export const SCHERK_CHECK_N = 6;
export const SCHERK_CHECK_EPS = 1e-6;
export const SCHERK_CURV_TOL = 2e-4;
export const SCHERK_IMPLICIT_TOL = 1e-9;
export const SCHERK_GB_TOL = 1e-3;
export const SCHERK_U_LIM = PI2 - 0.18;
export const SCHERK_MODE_DEFAULT = 'both';
export const SCHERK_MODES = Object.freeze(['both', 'surface', 'asymptotics', 'straight']);
export const SCHERK_AXES = Object.freeze(['x', 'y', 'z']);
export const SCHERK_VERTEX_SIZE_DEFAULT = 0.09;
export const SCHERK_VERTEX_SIZE_MIN = 0.01;
export const SCHERK_VERTEX_SIZE_MAX = 1;
export const SCHERK_LABEL_LIFT_DEFAULT = 0.15;
export const SCHERK_FRAME_U_DEFAULT = 0.5;
export const SCHERK_FRAME_V_DEFAULT = 0.35;
export const SCHERK_FRAME_SCALE_DEFAULT = 0.6;
export const SCHERK_FRAME_SCALE_MIN = 0.1;
export const SCHERK_FRAME_SCALE_MAX = 3;
export const SCHERK_ASYM_SEGS = 24;
export const SCHERK_STRAIGHT_SEGS = 24;
export const SCHERK_PLANE_HEIGHT = 4;
export const SCHERK_COLORS = Object.freeze([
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

/** 局部坐标 (x,y,z) 依轴映射到世界坐标；中心为 center */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/** Scherk 第一曲面参数点 P(u,v) = (a u, a v, a ln|cos u / cos v|)（取绝对值保证 πa 双周期延拓） */
export function scherkPoint(a, u, v) {
  return [a * u, a * v, a * Math.log(Math.abs(Math.cos(u) / Math.cos(v)))];
}

/** 解析第一基本形式 E/F/G、EG−F²、W0 与面积元 √(EG−F²) */
export function scherkMetric(a, u, v) {
  const tu = Math.tan(u), tv = Math.tan(v);
  const su = 1 / Math.cos(u), sv = 1 / Math.cos(v);
  const W0 = 1 + tu * tu + tv * tv;
  const E = a * a * su * su;
  const F = -a * a * tu * tv;
  const G = a * a * sv * sv;
  const den = E * G - F * F;
  return { E, F, G, den, W0, areaDensity: Math.sqrt(den) };
}

/** 解析切向/二阶偏导、单位法向、第二基本形式与 H/K/k1/k2 */
export function scherkFrame(a, u, v) {
  const tu = Math.tan(u), tv = Math.tan(v);
  const su = 1 / Math.cos(u), sv = 1 / Math.cos(v);
  const W0 = 1 + tu * tu + tv * tv;
  const root = Math.sqrt(W0);
  const P = [a * u, a * v, a * Math.log(Math.abs(Math.cos(u) / Math.cos(v)))];
  const Pu = [a, 0, -a * tu];
  const Pv = [0, a, a * tv];
  const Puu = [0, 0, -a * su * su];
  const Puv = [0, 0, 0];
  const Pvv = [0, 0, a * sv * sv];
  const metric = scherkMetric(a, u, v);
  const N = [tu / root, -tv / root, 1 / root];
  const e = dot3(Puu, N), f = dot3(Puv, N), g = dot3(Pvv, N);
  const H = (e * metric.G - 2 * f * metric.F + g * metric.E) / (2 * metric.den);
  const K = (e * g - f * f) / metric.den;
  const disc = Math.sqrt(Math.max(0, H * H - K));
  return {
    P, Pu, Pv, Puu, Puv, Pvv, N, e, f, g, H, K,
    k1: H + disc, k2: H - disc, singular: false, ...metric,
  };
}

/** 固定步长中心差分独立复算第一/第二基本形式与 H/K（不复用解析 e/f/g） */
export function scherkCurvatureFD(a, u, v, h = SCHERK_DIFF_H) {
  const P = scherkPoint(a, u, v);
  const Pu = mul3(sub3(scherkPoint(a, u + h, v), scherkPoint(a, u - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(scherkPoint(a, u, v + h), scherkPoint(a, u, v - h)), 1 / (2 * h));
  const Puu = mul3(add3(sub3(scherkPoint(a, u + h, v), mul3(P, 2)), scherkPoint(a, u - h, v)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(scherkPoint(a, u, v + h), mul3(P, 2)), scherkPoint(a, u, v - h)), 1 / (h * h));
  const Puv = mul3(
    sub3(sub3(scherkPoint(a, u + h, v + h), scherkPoint(a, u + h, v - h)),
      sub3(scherkPoint(a, u - h, v + h), scherkPoint(a, u - h, v - h))),
    1 / (4 * h * h)
  );
  const nRaw = cross3(Pu, Pv);
  const nLen = norm3(nRaw);
  const N = mul3(nRaw, 1 / nLen);
  const E = dot3(Pu, Pu), F = dot3(Pu, Pv), G = dot3(Pv, Pv);
  const e = dot3(Puu, N), f = dot3(Puv, N), g = dot3(Pvv, N);
  const den = E * G - F * F;
  return {
    e, f, g, H: (e * G - 2 * f * F + g * E) / (2 * den), K: (e * g - f * f) / den,
    E, F, G, den, N, Pu, Pv, nLen,
  };
}

/** 隐式图面方程残差：|z − a ln|cos(x/a)/cos(y/a)|| / a */
export function scherkImplicitResidual(a, x, y, z) {
  return Math.abs(z - a * Math.log(Math.abs(Math.cos(x / a) / Math.cos(y / a)))) / a;
}

/** 双周期 πa 残差：P(u+π,v)−P(u,v)=[πa,0,0]、P(u,v+π)−P(u,v)=[0,πa,0] */
export function scherkPeriodResidual(a, u, v) {
  const P = scherkPoint(a, u, v);
  const dU = sub3(scherkPoint(a, u + Math.PI, v), P);
  const dV = sub3(scherkPoint(a, u, v + Math.PI), P);
  return Math.max(
    norm3(sub3(dU, [Math.PI * a, 0, 0])) / a,
    norm3(sub3(dV, [0, Math.PI * a, 0])) / a
  );
}

/**
 * 渐近线闭式残差：两族渐近方向 dv/du = ±cos v / cos u，
 * 其法曲率 (e + 2f r + g r²)/(√den(1+r²)) 应为 0；
 * 同时核对积分不变量 asinh(tan v) ∓ asinh(tan u)（中心差分，一阶项相消）。
 */
export function scherkAsymptoteResidual(a, u, v) {
  const fr = scherkFrame(a, u, v);
  const root = Math.sqrt(fr.den);
  let curv = 0;
  for (const sgn of [1, -1]) {
    const r = sgn * Math.cos(v) / Math.cos(u);
    curv = Math.max(curv, Math.abs(fr.e + 2 * fr.f * r + fr.g * r * r) / (root * (1 + r * r)));
  }
  const G = (t) => Math.asinh(Math.tan(t));
  const h = 1e-5;
  const du = h * Math.cos(u);
  const dv = h * Math.cos(v);
  const invErr = Math.abs(
    ((G(v + dv) - G(u + du)) - (G(v - dv) - G(u - du))) / 2
  );
  return { curv, invErr };
}

/** 曲面内直线族残差：u=±v 上 z=0 且 P(u,v) 落在直线 x∓y=0, z=0 */
export function scherkStraightResidual(a, t) {
  return Math.max(
    Math.abs(scherkPoint(a, t, t)[2]) / a,
    Math.abs(scherkPoint(a, t, -t)[2]) / a,
    norm3(sub3(scherkPoint(a, t, t), [a * t, a * t, 0])) / a,
    norm3(sub3(scherkPoint(a, t, -t), [a * t, -a * t, 0])) / a
  );
}

/**
 * 单胞腔总曲率 ∫∫K dA = −2π，与 a 无关。
 * 以 p=tan(πs/2)、q=tan(πt/2) 把 R² 映到 (−1,1)²，积分
 * −(π/2)² sec²(πs/2) sec²(πt/2) / (1+p²+q²)^{3/2} ds dt。
 */
export function scherkMidTotalCurvature(a, steps = SCHERK_QUAD_HI) {
  const h = 2 / steps;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const s = -1 + (i + 0.5) * h;
    const ps = Math.tan(PI2 * s);
    const dps = PI2 / (Math.cos(PI2 * s) * Math.cos(PI2 * s));
    for (let j = 0; j < steps; j++) {
      const t = -1 + (j + 0.5) * h;
      const pt = Math.tan(PI2 * t);
      const dpt = PI2 / (Math.cos(PI2 * t) * Math.cos(PI2 * t));
      sum -= dps * dpt / Math.pow(1 + ps * ps + pt * pt, 1.5);
    }
  }
  return sum * h * h;
}

/**
 * 纯几何解：Scherk 第一曲面 scherk3d。
 * 返回 { ok, a, axis, center, mode, ..., totalCurvature, checks, ... }。
 */
export function scherkGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !SCHERK_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? SCHERK_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !SCHERK_MODES.includes(mode)) {
    return { ok: false, error: 'mode 需为 both/surface/asymptotics/straight' };
  }

  const readRange = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isFinite(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max}` };
    }
    return { ok: true, val };
  };
  const a = readRange('a', SCHERK_A_DEFAULT, SCHERK_A_MIN, SCHERK_A_MAX);
  if (!a.ok) return a;

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const uLines = intParam('uLines', SCHERK_ULINES_DEFAULT, SCHERK_ULINES_MIN, SCHERK_ULINES_MAX);
  if (!uLines.ok) return uLines;
  const vLines = intParam('vLines', SCHERK_VLINES_DEFAULT, SCHERK_VLINES_MIN, SCHERK_VLINES_MAX);
  if (!vLines.ok) return vLines;
  const uSteps = intParam('uSteps', SCHERK_USTEPS_DEFAULT, SCHERK_USTEPS_MIN, SCHERK_USTEPS_MAX);
  if (!uSteps.ok) return uSteps;
  const vSteps = intParam('vSteps', SCHERK_VSTEPS_DEFAULT, SCHERK_VSTEPS_MIN, SCHERK_VSTEPS_MAX);
  if (!vSteps.ok) return vSteps;
  const asymCount = intParam('asymCount', SCHERK_ASYM_COUNT_DEFAULT, SCHERK_ASYM_COUNT_MIN, SCHERK_ASYM_COUNT_MAX);
  if (!asymCount.ok) return asymCount;

  // 逐内部网格点：解析度量/法向/曲率与中心差分独立复算、极小 H≡0、隐式图面、双周期、渐近闭式、直线族
  let metricErr = 0, normalErr = 0, curvErr = 0, minimalErr = 0;
  let implicitErr = 0, periodErr = 0, asymCurvErr = 0, asymInvErr = 0, straightErr = 0;
  let kMin = Infinity, kMax = -Infinity, hMin = Infinity, hMax = -Infinity;
  const stepU = 2 * SCHERK_U_LIM / SCHERK_CHECK_N;
  const stepV = 2 * SCHERK_U_LIM / SCHERK_CHECK_N;
  for (let i = 0; i < SCHERK_CHECK_N; i++) {
    const u = -SCHERK_U_LIM + (i + 0.5) * stepU;
    for (let j = 0; j < SCHERK_CHECK_N; j++) {
      const v = -SCHERK_U_LIM + (j + 0.5) * stepV;
      const fr = scherkFrame(a.val, u, v);
      const fd = scherkCurvatureFD(a.val, u, v);
      metricErr = Math.max(metricErr,
        Math.abs(fd.E - fr.E) / fr.E,
        Math.abs(fd.F - fr.F) / Math.max(1, Math.abs(fr.F)),
        Math.abs(fd.G - fr.G) / fr.G,
        Math.abs(fr.den - Math.pow(a.val, 4) * fr.W0) / fr.den);
      normalErr = Math.max(normalErr, Math.abs(norm3(fr.N) - 1),
        Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu),
        Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv));
      curvErr = Math.max(curvErr,
        Math.abs(fd.e - fr.e) / Math.max(1, Math.abs(fr.e)),
        Math.abs(fd.f - fr.f) / Math.max(1, Math.abs(fr.f)),
        Math.abs(fd.g - fr.g) / Math.max(1, Math.abs(fr.g)),
        Math.abs(fd.H - fr.H) / Math.max(1, Math.abs(fr.H)),
        Math.abs(fd.K - fr.K) / Math.max(1, Math.abs(fr.K)));
      minimalErr = Math.max(minimalErr, Math.abs(fr.H), Math.abs(fd.H), Math.abs(fr.k1 + fr.k2));
      implicitErr = Math.max(implicitErr, scherkImplicitResidual(a.val, fr.P[0], fr.P[1], fr.P[2]));
      periodErr = Math.max(periodErr, scherkPeriodResidual(a.val, u, v));
      const asym = scherkAsymptoteResidual(a.val, u, v);
      asymCurvErr = Math.max(asymCurvErr, asym.curv);
      asymInvErr = Math.max(asymInvErr, asym.invErr);
      kMin = Math.min(kMin, fr.K);
      kMax = Math.max(kMax, fr.K);
      hMin = Math.min(hMin, fr.H);
      hMax = Math.max(hMax, fr.H);
    }
  }
  for (let i = 0; i <= 8; i++) {
    straightErr = Math.max(straightErr, scherkStraightResidual(a.val, -SCHERK_U_LIM + 2 * SCHERK_U_LIM * i / 8));
  }

  // 单胞腔总曲率：128²/256² 中点法 + Richardson 外推核对 −2π（与 a 无关）
  const totalCurvLo = scherkMidTotalCurvature(a.val, SCHERK_QUAD_LO);
  const totalCurvHi = scherkMidTotalCurvature(a.val, SCHERK_QUAD_HI);
  const totalCurvature = 2 * totalCurvHi - totalCurvLo;
  const gaussBonnetErr = Math.abs(totalCurvature + TAU) / TAU;
  const kClosedErr = Math.max(0, kMax); // K<0 处处成立 ⇒ kMax ≤ 0

  const checks = {
    metricErr, normalErr, curvErr, minimalErr, implicitErr, periodErr,
    asymCurvErr, asymInvErr, straightErr, kClosedErr, gaussBonnetErr,
  };
  const limits = {
    curvErr: SCHERK_CURV_TOL,
    minimalErr: SCHERK_CURV_TOL,
    implicitErr: SCHERK_IMPLICIT_TOL,
    gaussBonnetErr: SCHERK_GB_TOL,
  };
  for (const [key, val] of Object.entries(checks)) {
    const limit = limits[key] !== undefined ? limits[key] : SCHERK_CHECK_EPS;
    if (!Number.isFinite(val) || val > limit) return { ok: false, error: `守恒校验失败：${key}=${val} 超出容差` };
  }

  return {
    ok: true, a: a.val, axis, center, mode,
    uLines: uLines.val, vLines: vLines.val, uSteps: uSteps.val, vSteps: vSteps.val,
    asymCount: asymCount.val,
    totalCurvature, totalCurvLo, totalCurvHi,
    kMin, kMax, hMin, hMax, checks,
  };
}

export function resolveScherk3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'sectionColor', 'asymColor', 'straightColor', 'planeColor',
    'frameColor', 'pointColor', 'labelColor', 'centerColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = scherkGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? SCHERK_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < SCHERK_VERTEX_SIZE_MIN || vertexSize > SCHERK_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${SCHERK_VERTEX_SIZE_MIN}~${SCHERK_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? SCHERK_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = cmd0.frameScale === undefined ? SCHERK_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < SCHERK_FRAME_SCALE_MIN || frameScale > SCHERK_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${SCHERK_FRAME_SCALE_MIN}~${SCHERK_FRAME_SCALE_MAX}` };
  }
  const frameU = cmd0.frameU === undefined ? SCHERK_FRAME_U_DEFAULT : num(cmd0.frameU);
  if (frameU === null || !Number.isFinite(frameU) || Math.abs(frameU) >= SCHERK_U_LIM) {
    return { ok: false, error: `frameU 需为 (−${r4(SCHERK_U_LIM)}, ${r4(SCHERK_U_LIM)})` };
  }
  const frameV = cmd0.frameV === undefined ? SCHERK_FRAME_V_DEFAULT : num(cmd0.frameV);
  if (frameV === null || !Number.isFinite(frameV) || Math.abs(frameV) >= SCHERK_U_LIM) {
    return { ok: false, error: `frameV 需为 (−${r4(SCHERK_U_LIM)}, ${r4(SCHERK_U_LIM)})` };
  }

  const modeDefaults = {
    asSurface: geo.mode === 'both' || geo.mode === 'surface',
    asAsymptotics: geo.mode === 'both' || geo.mode === 'asymptotics',
    asStraight: geo.mode !== 'surface',
    asPlanes: geo.mode !== 'surface',
    asFrame: geo.mode === 'both',
    asPoints: geo.mode === 'both' || geo.mode === 'asymptotics' || geo.mode === 'straight',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'scherk3d' : cmd0.id;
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

  const pal = SCHERK_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const sectionColor = color(cmd0.sectionColor !== undefined ? cmd0.sectionColor : colors[1], pal[1]);
  const asymColor = color(cmd0.asymColor !== undefined ? cmd0.asymColor : colors[2], pal[2]);
  const straightColor = color(cmd0.straightColor !== undefined ? cmd0.straightColor : colors[3], pal[3]);
  const planeColor = color(cmd0.planeColor !== undefined ? cmd0.planeColor : colors[4], pal[4]);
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
  const { a, axis, center, uLines, vLines, uSteps, vSteps, asymCount } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const surf = (u, v) => r4Vec(W(...scherkPoint(a, u, v)));
  const U = SCHERK_U_LIM;

  // 基本胞腔参数网：u=const 与 v=const 两族曲线
  if (flags.asSurface) {
    for (let k = 0; k < uLines; k++) {
      const u0 = -U + 2 * U * (k + 0.5) / uLines;
      for (let j = 0; j < vSteps; j++) {
        const vA = -U + 2 * U * j / vSteps, vB = -U + 2 * U * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_mu_${k}_${j}`.slice(0, 64)), surf(u0, vA), surf(u0, vB), surfaceColor));
      }
    }
    for (let k = 0; k < vLines; k++) {
      const v0 = -U + 2 * U * (k + 0.5) / vLines;
      for (let i = 0; i < uSteps; i++) {
        const uA = -U + 2 * U * i / uSteps, uB = -U + 2 * U * (i + 1) / uSteps;
        items.push(mkLine(nextId(`${stem}_mv_${k}_${i}`.slice(0, 64)), surf(uA, v0), surf(uB, v0), surfaceColor));
      }
    }
  }

  // 高亮中央十字 u=0、v=0 与曲面内两族直线 u=±v（z=0）
  if (flags.asStraight) {
    for (let j = 0; j < vSteps; j++) {
      const vA = -U + 2 * U * j / vSteps, vB = -U + 2 * U * (j + 1) / vSteps;
      items.push(mkLine(nextId(`${stem}_c0_${j}`.slice(0, 64)), surf(0, vA), surf(0, vB), sectionColor));
    }
    for (let i = 0; i < uSteps; i++) {
      const uA = -U + 2 * U * i / uSteps, uB = -U + 2 * U * (i + 1) / uSteps;
      items.push(mkLine(nextId(`${stem}_r0_${i}`.slice(0, 64)), surf(uA, 0), surf(uB, 0), sectionColor));
    }
    for (const sgn of [1, -1]) {
      for (let i = 0; i < SCHERK_STRAIGHT_SEGS; i++) {
        const tA = -U + 2 * U * i / SCHERK_STRAIGHT_SEGS;
        const tB = -U + 2 * U * (i + 1) / SCHERK_STRAIGHT_SEGS;
        items.push(mkLine(nextId(`${stem}_st${sgn > 0 ? 'p' : 'm'}_${i}`.slice(0, 64)),
          surf(tA, sgn * tA), surf(tB, sgn * tB), straightColor));
      }
    }
  }

  // 渐近线闭式两族：G(v) − G(u) = c 与 G(v) + G(u) = c，G(t)=asinh(tan t)
  if (flags.asAsymptotics) {
    for (let k = 0; k < asymCount; k++) {
      const mag = 0.3 + 0.7 * (k / Math.max(1, asymCount - 1));
      for (const csgn of [1, -1]) {
        const cval = csgn * mag;
        for (const fam of [1, -1]) {
          // fam=1: G(v)=G(u)+cval；fam=-1: G(v)=−G(u)+cval
          let prev = null;
          for (let i = 0; i <= SCHERK_ASYM_SEGS; i++) {
            const u = -U + 2 * U * i / SCHERK_ASYM_SEGS;
            const gv = fam * Math.asinh(Math.tan(u)) + cval;
            const v = Math.atan(Math.sinh(gv));
            if (Math.abs(v) > U) { prev = null; continue; }
            const cur = surf(u, v);
            if (prev !== null) {
              items.push(mkLine(nextId(`${stem}_as_${k}_${csgn > 0 ? 'p' : 'm'}_${fam > 0 ? 'p' : 'm'}_${i}`.slice(0, 64)), prev, cur, asymColor));
            }
            prev = cur;
          }
        }
      }
    }
  }

  // 四条渐近平面边界的竖直示意线：x/a = ±U、y/a = ±U
  if (flags.asPlanes) {
    const zLo = -SCHERK_PLANE_HEIGHT * a, zHi = SCHERK_PLANE_HEIGHT * a;
    for (const [tag, x0, y0] of [['lp', U * a, U * a], ['lm', -U * a, -U * a], ['up', U * a, -U * a], ['um', -U * a, U * a]]) {
      items.push(mkLine(nextId(`${stem}_pl_${tag}`.slice(0, 64)),
        r4Vec(W(x0, y0, zLo)), r4Vec(W(x0, y0, zHi)), planeColor));
    }
  }

  // (frameU, frameV) 处正交化活动标架
  const fr = scherkFrame(a, frameU, frameV);
  const frameBase = surf(frameU, frameV);
  if (flags.asFrame) {
    const eu = mul3(fr.Pu, 1 / norm3(fr.Pu));
    const vOrth = sub3(fr.Pv, mul3(eu, dot3(fr.Pv, eu)));
    const ev = mul3(vOrth, 1 / norm3(vOrth));
    for (const [tag, dir] of [['u', eu], ['v', ev], ['n', fr.N]]) {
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
  }

  const lift = (q0, n) => {
    const q = q0.slice();
    q[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
    return r4Vec(q);
  };
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(u=${r4(frameU)},v=${r4(frameV)})：E=a²sec²u，F=−a²tan u tan v，G=a²sec²v`, lift(frameBase, 1)));
    items.push(mkLabel(nextId(`${stem}_lst`.slice(0, 64)), `曲面内直线 u=±v：z=a ln(cos u/cos v)=0，即 x=±y、z=0`, lift(surf(0.6, 0.6), 1)));
    items.push(mkLabel(nextId(`${stem}_las`.slice(0, 64)), `渐近线闭式 asinh(tan v)∓asinh(tan u)=const：dv/du=±cos v/cos u`, lift(surf(0.4, 0.2), 1)));
  }

  if (flags.asReadouts) {
    const base = r4Vec(W(U * a + 1.2, U * a + 0.8, SCHERK_PLANE_HEIGHT * a + 0.6));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `Scherk 第一曲面（双周期极小曲面）z=a ln|cos(x/a)/cos(y/a)|，a=${r4(a)}、轴=${axis}；周期 πa=${r4(Math.PI * a)}`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rmin`), `极小曲面 H≡0、K=−sec²u sec²v/(a²W0²)<0，k₁=−k₂=sec u sec v/(a W0)，W0=1+tan²u+tan²v`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rasym`), `渐近平面 x=πa/2+kπa、y=πa/2+kπa；渐近方向 dv/du=±cos v/cos u，积分 asinh(tan v)∓asinh(tan u)=const`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rline`), `曲面含两族直线 u=±v（z=0，周期平移 x∓y=kπa、z=0）；与正螺旋面/悬链面/Enneper 面同为极小曲面但双周期`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rgauss`), `单胞腔总曲率 ∫∫K dA=−2π：256² 中点法=${r4(geo.totalCurvHi)}、128²=${r4(geo.totalCurvLo)}、Richardson=${r4(geo.totalCurvature)}；校验网格 K∈[${r4(geo.kMin)},${r4(geo.kMax)}]、H∈[${r4(geo.hMin)},${r4(geo.hMax)}]`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `度量/法向/差分曲率/极小/隐式/双周期/渐近闭式/直线族/总曲率逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, a: r4(a), axis, center: r4Vec(center), mode: geo.mode,
      uLines, vLines, uSteps, vSteps, asymCount,
      frameU: r4(frameU), frameV: r4(frameV), frameScale: r4(frameScale),
      totalCurvature: r4(geo.totalCurvature), totalCurvHi: r4(geo.totalCurvHi), totalCurvLo: r4(geo.totalCurvLo),
      kMin: r4(geo.kMin), kMax: r4(geo.kMax), hMin: r4(geo.hMin), hMax: r4(geo.hMax),
      period: r4(Math.PI * a),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      surfaceColor, sectionColor, asymColor, straightColor, planeColor, frameColor,
      pointColor, labelColor, centerColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
