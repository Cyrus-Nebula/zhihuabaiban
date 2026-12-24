/**
 * 立体画板「Dini 螺旋伪球面」（dini3d · D112 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（Dini 螺旋伪球面 / Dini's helicoidal pseudosphere，
 *   局部坐标 (x,y,z)，螺旋轴沿 z，a>0 为曳物线尺度，b>0 为螺旋节距系数）：
 *   P(u,v) = (a cos u sin v, a sin u sin v, a(cos v + ln tan(v/2)) + b u)，
 *   参数域 u∈[−U,U]、v∈[v0,v1]⊂(0,π/2)（避开 v=π/2 处 P_v=0 的参数奇点）。
 *   它是 D110 伪球面（曳物线旋转面）沿 z 轴作螺旋刚体运动生成的常负曲率螺旋面：
 *   螺旋群作用 P(u+θ,v) = R_z(θ)P(u,v) + (0,0,bθ)，螺距 h = 2πb。
 *   记 ρ = a sin v、w = z − b u = a(cos v + ln tan(v/2))、q = √(a²+b²)，则
 *   P_u = (−a sin u sin v, a cos u sin v, b)、
 *   P_v = (a cos u cos v, a sin u cos v, a cos²v/sin v)，
 *   第一基本形式 E = a² sin²v + b²、F = ab cos²v/sin v、G = a²cos²v/sin²v（非正交网），
 *   EG − F² = a² cos²v · q²，面积元 a q cos v。
 *   单位法向 N = (a cos u cos v − b sin u, b cos u + a sin u cos v, −a sin v)/q，
 *   第二基本形式 e = −a² sin v cos v/q、f = ab cos v/q、g = a² cos v/(q sin v)，
 *   高斯曲率 K ≡ −1/(a²+b²) < 0（常负曲率，b→0 退化为 D110 伪球面 K=−1/a²），
 *   平均曲率 H = (1 − 2cos²v)/(2q sin v cos v)（仅 v=π/4 处 H=0，非极小曲面；
 *   与 D104 正螺旋面 H≡0 严格对照）。
 *   主曲率 k₁,k₂ = H ∓ √(H² + 1/q²)，k₁k₂ = −1/q²、k₁+k₂ = 2H。
 *   渐近方向 dv/du = a sin v/(b ± q)（判别式 f²−eg = a²cos²v > 0，处处两族实渐近方向）。
 *   母螺旋曳物线 (ρ,w) 的切线截轴长恒 a：ρ√(1+(dw/dρ)²) = a sin v·csc v = a。
 *   面积闭式 A = 2U·a·q·(sin v1 − sin v0)，总曲率 ∫∫K dA = −A/q²
 *   （与 128²/256² 二维 Simpson 独立核对）。
 *
 * 与既有命令区别：pseudosphere3d（D110 旋转伪球面，b=0 常负曲率 K=−1/a²）、
 * helicoid3d（D104 正螺旋面 H≡0 极小直纹面）、catenoid3d（旋转极小曲面）、
 * enneper3d（等温极小曲面）、saddle3d（双曲抛物面变负曲率）、revolve3d、
 * 2D 曳物线均不是带螺旋节距 b、常负曲率 K≡−1/(a²+b²)、渐近方向 dv/du=a sin v/(b±q)
 * 的 Dini 螺旋伪球面；dini3d 专补「螺旋剪切保持常负曲率 / 常负曲率螺旋面」考点。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

/** 参数边界与默认 */
export const DINI_A_DEFAULT = 1.2;
export const DINI_A_MIN = 0.2;
export const DINI_A_MAX = 5;
export const DINI_B_DEFAULT = 0.4;
export const DINI_B_MIN = 0.05;
export const DINI_B_MAX = 3;
export const DINI_V0_DEFAULT = 0.35;
export const DINI_V0_MIN = 0.05;
export const DINI_V0_MAX = 1.4;
export const DINI_V1_DEFAULT = 1.25;
export const DINI_V1_MIN = 0.1;
export const DINI_V1_MAX = 1.5;
export const DINI_U_DEFAULT = Math.PI;
export const DINI_U_MIN = 0.5;
export const DINI_U_MAX = 8;
export const DINI_ULINES_DEFAULT = 9;
export const DINI_ULINES_MIN = 3;
export const DINI_ULINES_MAX = 25;
export const DINI_VLINES_DEFAULT = 9;
export const DINI_VLINES_MIN = 3;
export const DINI_VLINES_MAX = 25;
export const DINI_USTEPS_DEFAULT = 16;
export const DINI_USTEPS_MIN = 4;
export const DINI_USTEPS_MAX = 64;
export const DINI_VSTEPS_DEFAULT = 16;
export const DINI_VSTEPS_MIN = 4;
export const DINI_VSTEPS_MAX = 64;
export const DINI_ASYM_LINES_DEFAULT = 7;
export const DINI_ASYM_LINES_MIN = 3;
export const DINI_ASYM_LINES_MAX = 25;
export const DINI_AREA_CHECK_LO = 128;
export const DINI_AREA_CHECK_HI = 256;
export const DINI_DIFF_H = 1e-4;
export const DINI_CHECK_U = 8;
export const DINI_CHECK_V = 8;
export const DINI_CHECK_EPS = 1e-6;
export const DINI_CURV_TOL = 1e-5;
export const DINI_MODE_DEFAULT = 'both';
export const DINI_MODES = Object.freeze(['both', 'surface', 'asymptotics']);
export const DINI_AXES = Object.freeze(['x', 'y', 'z']);
export const DINI_VERTEX_SIZE_DEFAULT = 0.09;
export const DINI_VERTEX_SIZE_MIN = 0.01;
export const DINI_VERTEX_SIZE_MAX = 1;
export const DINI_LABEL_LIFT_DEFAULT = 0.15;
export const DINI_COLORS = Object.freeze([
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

/** Dini 螺旋曳物线轴向母函数 w(v)=a(cos v + ln tan(v/2)) */
export function diniTractrix(a, v) {
  return a * (Math.cos(v) + Math.log(Math.tan(v / 2)));
}

/** Dini 曲面参数点 P(u,v) */
export function diniPoint(a, b, u, v) {
  return [a * Math.cos(u) * Math.sin(v), a * Math.sin(u) * Math.sin(v), diniTractrix(a, v) + b * u];
}

/** 母螺旋曳物线的切线截轴长：ρ√(1+(dw/dρ)²) ≡ a */
export function diniTractrixTangentLength(a, v) {
  const rho = a * Math.sin(v);
  const dwdrho = Math.cos(v) / Math.sin(v);
  return rho * Math.sqrt(1 + dwdrho * dwdrho);
}

/** 解析活动标架与第一/第二基本形式、H、K、主曲率、面积密度 */
export function diniFrame(a, b, u, v) {
  const q = Math.hypot(a, b);
  const sv = Math.sin(v), cv = Math.cos(v);
  const Pu = [-a * Math.sin(u) * sv, a * Math.cos(u) * sv, b];
  const Pv = [a * Math.cos(u) * cv, a * Math.sin(u) * cv, a * cv * cv / sv];
  const E = a * a * sv * sv + b * b;
  const F = a * b * cv * cv / sv;
  const G = a * a * cv * cv / (sv * sv);
  const den = E * G - F * F;
  const N = [
    (a * Math.cos(u) * cv - b * Math.sin(u)) / q,
    (b * Math.cos(u) + a * Math.sin(u) * cv) / q,
    -a * sv / q,
  ];
  const e = -a * a * sv * cv / q;
  const f = a * b * cv / q;
  const g = a * a * cv / (q * sv);
  const H = (e * G - 2 * f * F + g * E) / (2 * den);
  const K = (e * g - f * f) / den;
  const disc = Math.max(0, H * H - K);
  const k1 = H - Math.sqrt(disc), k2 = H + Math.sqrt(disc);
  return {
    P: diniPoint(a, b, u, v), Pu, Pv, N, E, F, G, den,
    e, f, g, H, K, k1, k2, q,
    areaDensity: a * q * cv,
    asymSlopePlus: a * sv / (b + q),
    asymSlopeMinus: a * sv / (b - q),
  };
}

/** 固定步长中心差分独立复算第一/第二基本形式与 H/K（不复用解析 e/f/g） */
export function diniCurvatureFD(a, b, u, v, h = DINI_DIFF_H) {
  const P = diniPoint(a, b, u, v);
  const Pu = mul3(sub3(diniPoint(a, b, u + h, v), diniPoint(a, b, u - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(diniPoint(a, b, u, v + h), diniPoint(a, b, u, v - h)), 1 / (2 * h));
  const Puu = mul3(add3(sub3(diniPoint(a, b, u + h, v), mul3(P, 2)), diniPoint(a, b, u - h, v)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(diniPoint(a, b, u, v + h), mul3(P, 2)), diniPoint(a, b, u, v - h)), 1 / (h * h));
  const Puv = mul3(
    sub3(sub3(diniPoint(a, b, u + h, v + h), diniPoint(a, b, u + h, v - h)),
      sub3(diniPoint(a, b, u - h, v + h), diniPoint(a, b, u - h, v - h))),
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
  return { e, f, g, H: (e * G - 2 * f * F + g * E) / (2 * den), K: (e * g - f * f) / den, E, F, G, N, den, Pu, Pv };
}

/** 复合 Simpson 一维积分（步数须为偶数） */
function simpson1(fn, lo, hi, steps) {
  const h = (hi - lo) / steps;
  let sum = fn(lo) + fn(hi);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * fn(lo + i * h);
  return sum * h / 3;
}

/** 独立二维 Simpson 面积核对（与用户网格密度解耦） */
export function diniSimpsonArea(a, b, U, v0, v1, steps = DINI_AREA_CHECK_HI) {
  return simpson1(
    (u) => simpson1((v) => a * Math.hypot(a, b) * Math.cos(v), v0, v1, steps),
    -U, U, steps
  );
}

/** 面积与总曲率解析闭式 */
export function diniAnalyticArea(a, b, U, v0, v1) {
  const q = Math.hypot(a, b);
  return 2 * U * a * q * (Math.sin(v1) - Math.sin(v0));
}
export function diniAnalyticTotalCurvature(a, b, U, v0, v1) {
  const q = Math.hypot(a, b);
  return -diniAnalyticArea(a, b, U, v0, v1) / (q * q);
}

/** 螺旋群作用核对：P(u+θ,v) = R_z(θ)P(u,v) + (0,0,bθ) */
export function diniScrewResidual(a, b, u, v, theta) {
  const p = diniPoint(a, b, u, v);
  const q = diniPoint(a, b, u + theta, v);
  const ct = Math.cos(theta), st = Math.sin(theta);
  return norm3(sub3(q, [
    p[0] * ct - p[1] * st,
    p[0] * st + p[1] * ct,
    p[2] + b * theta,
  ]));
}

/**
 * 纯几何解：Dini 螺旋伪球面 dini3d。
 * 返回 { ok, a, b, U, v0, v1, axis, center, mode, ..., checks, ... }。
 */
export function diniGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !DINI_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? DINI_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !DINI_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/asymptotics' };

  const readRange = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isFinite(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max}` };
    }
    return { ok: true, val };
  };
  const a = readRange('a', DINI_A_DEFAULT, DINI_A_MIN, DINI_A_MAX);
  if (!a.ok) return a;
  const b = readRange('b', DINI_B_DEFAULT, DINI_B_MIN, DINI_B_MAX);
  if (!b.ok) return b;
  const v0 = readRange('v0', DINI_V0_DEFAULT, DINI_V0_MIN, DINI_V0_MAX);
  if (!v0.ok) return v0;
  const v1 = readRange('v1', DINI_V1_DEFAULT, DINI_V1_MIN, DINI_V1_MAX);
  if (!v1.ok) return v1;
  if (v1.val - v0.val < 0.05 || v1.val >= Math.PI / 2 - 1e-3) {
    return { ok: false, error: '需满足 0<v0<v1<π/2 且 v1−v0≥0.05（避开 v=π/2 参数奇点）' };
  }
  const U = readRange('U', DINI_U_DEFAULT, DINI_U_MIN, DINI_U_MAX);
  if (!U.ok) return U;

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const uLines = intParam('uLines', DINI_ULINES_DEFAULT, DINI_ULINES_MIN, DINI_ULINES_MAX);
  if (!uLines.ok) return uLines;
  const vLines = intParam('vLines', DINI_VLINES_DEFAULT, DINI_VLINES_MIN, DINI_VLINES_MAX);
  if (!vLines.ok) return vLines;
  const asymLines = intParam('asymLines', DINI_ASYM_LINES_DEFAULT, DINI_ASYM_LINES_MIN, DINI_ASYM_LINES_MAX);
  if (!asymLines.ok) return asymLines;
  const uSteps = intParam('uSteps', DINI_USTEPS_DEFAULT, DINI_USTEPS_MIN, DINI_USTEPS_MAX);
  if (!uSteps.ok) return uSteps;
  const vSteps = intParam('vSteps', DINI_VSTEPS_DEFAULT, DINI_VSTEPS_MIN, DINI_VSTEPS_MAX);
  if (!vSteps.ok) return vSteps;
  if (uSteps.val % 2 !== 0 || vSteps.val % 2 !== 0) return { ok: false, error: 'uSteps/vSteps 需为偶数（Simpson 积分）' };

  const A = a.val, B = b.val, UB = U.val, V0 = v0.val, V1 = v1.val;
  const q = Math.hypot(A, B);
  const Kconst = -1 / (q * q);

  // 逐内部网格点：度量、法向、中心差分曲率、常负曲率、渐近方向、螺旋等距与曳物线切线长
  let metricErr = 0, normalErr = 0, curvErr = 0, asymErr = 0, screwErr = 0, tractrixErr = 0;
  let hMin = Infinity, hMax = -Infinity;
  for (let i = 0; i <= DINI_CHECK_U; i++) {
    const u = -UB + 2 * UB * i / DINI_CHECK_U;
    for (let j = 0; j <= DINI_CHECK_V; j++) {
      const v = V0 + (V1 - V0) * j / DINI_CHECK_V;
      const fr = diniFrame(A, B, u, v);
      const fd = diniCurvatureFD(A, B, u, v);
      metricErr = Math.max(metricErr,
        Math.abs(fd.E - fr.E) / fr.E, Math.abs(fd.F - fr.F) / Math.max(1, fr.E),
        Math.abs(fd.G - fr.G) / fr.G, Math.abs(fr.den - fr.E * fr.G + fr.F * fr.F) / fr.den,
        Math.abs(fr.den - A * A * Math.cos(v) ** 2 * q * q) / fr.den,
        Math.abs(fr.areaDensity - Math.sqrt(fr.den)) / fr.areaDensity);
      normalErr = Math.max(normalErr, Math.abs(norm3(fr.N) - 1),
        Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu), Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv));
      curvErr = Math.max(curvErr,
        Math.abs(fd.e - fr.e) / Math.max(1, Math.abs(fr.e)),
        Math.abs(fd.f - fr.f) / Math.max(1, Math.abs(fr.f)),
        Math.abs(fd.g - fr.g) / Math.max(1, Math.abs(fr.g)),
        Math.abs(fd.H - fr.H) / Math.max(1, Math.abs(fr.H)),
        Math.abs(fd.K - fr.K) / Math.abs(Kconst),
        Math.abs(fr.K - Kconst) / Math.abs(Kconst),
        Math.abs(fr.k1 * fr.k2 - Kconst) / Math.abs(Kconst));
      // 渐近方向：e + 2f r + g r² = 0（r = dv/du）
      for (const r of [fr.asymSlopePlus, fr.asymSlopeMinus]) {
        const res = Math.abs(fr.e + 2 * fr.f * r + fr.g * r * r) / Math.max(1, Math.abs(fr.g * r * r));
        asymErr = Math.max(asymErr, res);
      }
      // 螺旋等距：θ 取 0.5、1.2 两个代表值
      for (const theta of [0.5, 1.2]) {
        screwErr = Math.max(screwErr, diniScrewResidual(A, B, u, v, theta) / (A + B));
      }
      tractrixErr = Math.max(tractrixErr, Math.abs(diniTractrixTangentLength(A, v) - A) / A);
      hMin = Math.min(hMin, fr.H);
      hMax = Math.max(hMax, fr.H);
    }
  }

  // 面积与总曲率：解析闭式 vs 128²/256² 二维 Simpson 收敛
  const area = diniAnalyticArea(A, B, UB, V0, V1);
  const totalCurvature = diniAnalyticTotalCurvature(A, B, UB, V0, V1);
  const areaLo = diniSimpsonArea(A, B, UB, V0, V1, DINI_AREA_CHECK_LO);
  const areaHi = diniSimpsonArea(A, B, UB, V0, V1, DINI_AREA_CHECK_HI);
  const areaErr = Math.max(Math.abs(areaHi - areaLo) / area, Math.abs(areaHi - area) / area);
  const totalCurvErr = Math.abs(totalCurvature + areaHi / (q * q)) / Math.abs(totalCurvature);

  const checks = { metricErr, normalErr, curvErr, asymErr, screwErr, tractrixErr, areaErr, totalCurvErr };
  for (const [key, val] of Object.entries(checks)) {
    const limit = key === 'curvErr' ? DINI_CURV_TOL : DINI_CHECK_EPS;
    if (val > limit) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, a: A, b: B, U: UB, v0: V0, v1: V1, axis, center, mode,
    uLines: uLines.val, vLines: vLines.val, asymLines: asymLines.val,
    uSteps: uSteps.val, vSteps: vSteps.val,
    q, K: Kconst, hMin, hMax, area, areaLo: areaHi, totalCurvature,
    pitch: TAU * B,
    checks,
  };
}

export function resolveDini3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'asymPlusColor', 'asymMinusColor', 'edgeColor',
    'axisColor', 'frameColor', 'pointColor', 'labelColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = diniGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? DINI_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < DINI_VERTEX_SIZE_MIN || vertexSize > DINI_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${DINI_VERTEX_SIZE_MIN}~${DINI_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? DINI_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = cmd0.frameScale === undefined ? 0.6 : num(cmd0.frameScale);
  if (frameScale === null || frameScale < 0.1 || frameScale > 3) {
    return { ok: false, error: 'frameScale 需为 0.1~3' };
  }
  const frameU = cmd0.frameU === undefined ? geo.U / 2 : num(cmd0.frameU);
  if (frameU === null || !Number.isFinite(frameU) || frameU < -geo.U || frameU > geo.U) {
    return { ok: false, error: `frameU 需为 −U~U（−${r4(geo.U)}~${r4(geo.U)}）` };
  }
  const frameV = cmd0.frameV === undefined ? (geo.v0 + geo.v1) / 2 : num(cmd0.frameV);
  if (frameV === null || !Number.isFinite(frameV) || frameV < geo.v0 || frameV > geo.v1) {
    return { ok: false, error: `frameV 需为 v0~v1（${r4(geo.v0)}~${r4(geo.v1)}）` };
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

  const prefix = cmd0.id === undefined ? 'dini3d' : cmd0.id;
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

  const pal = DINI_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const asymPlusColor = color(cmd0.asymPlusColor !== undefined ? cmd0.asymPlusColor : colors[1], pal[1]);
  const asymMinusColor = color(cmd0.asymMinusColor !== undefined ? cmd0.asymMinusColor : colors[2], pal[2]);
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
  const { a, b, U, v0, v1, axis, center, uLines, vLines, asymLines, uSteps, vSteps } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const surf = (u, v) => r4Vec(W(...diniPoint(a, b, u, v)));

  // 参数网：u=const 螺旋曳物线（沿 v）与 v=const 螺旋圆周线（沿 u）
  if (flags.asSurface) {
    for (let k = 0; k < uLines; k++) {
      const u0 = -U + 2 * U * k / Math.max(1, uLines - 1);
      for (let j = 0; j < vSteps; j++) {
        const vA = v0 + (v1 - v0) * j / vSteps, vB = v0 + (v1 - v0) * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_mu_${k}_${j}`.slice(0, 64)), surf(u0, vA), surf(u0, vB), surfaceColor));
      }
    }
    for (let k = 0; k < vLines; k++) {
      const v0k = v0 + (v1 - v0) * (k + 1) / (vLines + 1);
      for (let i = 0; i < uSteps; i++) {
        const uA = -U + 2 * U * i / uSteps, uB = -U + 2 * U * (i + 1) / uSteps;
        items.push(mkLine(nextId(`${stem}_mv_${k}_${i}`.slice(0, 64)), surf(uA, v0k), surf(uB, v0k), surfaceColor));
      }
    }
  }

  // 两族渐近方向 dv/du = a sin v/(b ± q)（异色区分，短切向线段）
  if (flags.asAsymptotics) {
    const du = Math.min(0.16, (2 * U) / 12);
    for (let k = 0; k < asymLines; k++) {
      const u0 = -U + 2 * U * (k + 0.5) / asymLines;
      for (let m = 0; m < asymLines; m++) {
        const v0m = v0 + (v1 - v0) * (m + 0.5) / asymLines;
        const fr = diniFrame(a, b, u0, v0m);
        for (const [tag, r, col] of [
          ['p', fr.asymSlopePlus, asymPlusColor],
          ['m', fr.asymSlopeMinus, asymMinusColor],
        ]) {
          const step = Math.min(du, (v1 - v0m) / Math.abs(r) * 0.45, (v0m - v0) / Math.abs(r) * 0.45);
          if (step <= 1e-4) continue;
          items.push(mkLine(nextId(`${stem}_a${tag}_${k}_${m}`.slice(0, 64)),
            surf(u0, v0m), surf(u0 + step, v0m - r * step), col));
        }
      }
    }
  }

  // 四条边界：u=±U 的螺旋曳物线与 v=v0/v1 的螺旋圆周线
  if (flags.asEdges) {
    for (let j = 0; j < vSteps; j++) {
      const vA = v0 + (v1 - v0) * j / vSteps, vB = v0 + (v1 - v0) * (j + 1) / vSteps;
      items.push(mkLine(nextId(`${stem}_euN_${j}`.slice(0, 64)), surf(-U, vA), surf(-U, vB), edgeColor));
      items.push(mkLine(nextId(`${stem}_euP_${j}`.slice(0, 64)), surf(U, vA), surf(U, vB), edgeColor));
    }
    for (let i = 0; i < uSteps; i++) {
      const uA = -U + 2 * U * i / uSteps, uB = -U + 2 * U * (i + 1) / uSteps;
      items.push(mkLine(nextId(`${stem}_ev0_${i}`.slice(0, 64)), surf(uA, v0), surf(uB, v0), edgeColor));
      items.push(mkLine(nextId(`${stem}_ev1_${i}`.slice(0, 64)), surf(uA, v1), surf(uB, v1), edgeColor));
    }
  }

  // 螺旋轴与螺距示意：O(0,0,diniTractrix(a,v0))、H(0,0,w(v0)+2πb)
  const wBase = diniTractrix(a, v0);
  const wTop = diniTractrix(a, v1) + b * U;
  const wBot = wBase - b * U;
  const axisLo = Math.min(wBot, wBase) - 0.5;
  const axisHi = Math.max(wTop, wBase + geo.pitch) + 0.5;
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`.slice(0, 64)), r4Vec(W(0, 0, axisLo)), r4Vec(W(0, 0, axisHi)), axisColor));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, wBase)), axisColor, vertexSize));
    items.push(mkLine(nextId(`${stem}_pitch`.slice(0, 64)), r4Vec(W(0, 0, wBase)), r4Vec(W(0, 0, wBase + geo.pitch)), axisColor));
  }

  // (frameU, frameV) 处正交化活动标架：ê_u = P_u/|P_u|，ê_v 为 P_v 在切平面内正交化，N
  const fr = diniFrame(a, b, frameU, frameV);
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

  // 特征点：标架基点 F、螺距点 H、边界四点
  const featurePts = [
    { tag: 'F', pos: frameBase },
    { tag: 'H', pos: r4Vec(W(0, 0, wBase + geo.pitch)) },
    { tag: 'A', pos: surf(-U, v1) },
    { tag: 'B', pos: surf(U, v1) },
    { tag: 'C', pos: surf(-U, v0) },
    { tag: 'D', pos: surf(U, v0) },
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
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(u=${r4(frameU)},v=${r4(frameV)})，非正交网 F=ab cos²v/sin v`, lift(featurePts[0].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lH`.slice(0, 64)), `螺距 h=2πb=${r4(geo.pitch)}，P(u+2π,v)=P(u,v)+(0,0,h)`, lift(featurePts[1].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lA`.slice(0, 64)), `上边界 v₁=${r4(v1)}，母曳物线切线截轴长恒 a=${r4(a)}`, lift(featurePts[2].pos, 1)));
  }

  if (flags.asReadouts) {
    const base = r4Vec(W(a + 0.9, 0, axisHi + 0.5));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `Dini 螺旋伪球面 P(u,v)=(a cos u sin v,a sin u sin v,a(cos v+ln tan(v/2))+bu)（a=${r4(a)}、b=${r4(b)}、U=${r4(U)}、v∈[${r4(v0)},${r4(v1)}]、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rmetric`), `E=a²sin²v+b²、F=ab cos²v/sin v、G=a²cos²v/sin²v，EG−F²=a²cos²v·q²、q=√(a²+b²)=${r4(geo.q)}`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rcurv`), `K≡−1/(a²+b²)=${r4(geo.K)}<0（常负曲率，b→0 退化为伪球面 K=−1/a²），H=(1−2cos²v)/(2q sin v cos v)∈[${r4(geo.hMin)},${r4(geo.hMax)}]`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rasym`), `渐近方向 dv/du=a sin v/(b±q)，判别式 f²−eg=a²cos²v>0；v=π/4 处 H=0、非极小曲面`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rscrew`), `螺旋群等距 P(u+θ,v)=R_z(θ)P(u,v)+(0,0,bθ)，螺距 h=2πb=${r4(geo.pitch)}，母曳物线切线截轴长恒 a`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `面积 A=2U·a·q·(sin v₁−sin v₀)=${r4(geo.area)}（128²/256² Simpson=${r4(geo.areaLo)}），总曲率=−A/q²=${r4(geo.totalCurvature)}`, at(5)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `度量/法向/差分曲率/常负曲率/渐近/螺旋等距/曳物线/面积与总曲率逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(6)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, a: r4(a), b: r4(b), U: r4(U), v0: r4(v0), v1: r4(v1), axis, center: r4Vec(center), mode: geo.mode,
      uLines, vLines, asymLines, uSteps, vSteps, frameU: r4(frameU), frameV: r4(frameV), frameScale: r4(frameScale),
      q: r4(geo.q), K: r4(geo.K), hMin: r4(geo.hMin), hMax: r4(geo.hMax), pitch: r4(geo.pitch),
      area: r4(geo.area), areaLo: r4(geo.areaLo), totalCurvature: r4(geo.totalCurvature),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      surfaceColor, asymPlusColor, asymMinusColor, edgeColor, axisColor, frameColor, pointColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
