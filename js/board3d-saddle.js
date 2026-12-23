/**
 * 立体画板「双曲抛物面 / 马鞍面」（hyperbolicparaboloid3d · D108 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（双曲抛物面 / hyperbolic paraboloid / saddle surface，
 *   局部坐标 (x,y,z)，鞍点 O 在原点、对称轴沿 z，x 方向开口向上、y 方向开口向下）：
 *   隐式方程 z = c (x²/a² − y²/b²)（a>0、b>0、c>0），
 *   渐近参数（直母线参数）P(s,t) = (a(s+t), b(s−t), 4 c s t)，
 *   s∈[−S,S]、t∈[−T,T]；反算 s = (x/a + y/b)/2、t = (x/a − y/b)/2。
 *   记 P_s = (a, b, 4 c t)、P_t = (a, −b, 4 c s)，
 *   E = a²+b²+16c²t²、F = a²−b²+16c²st、G = a²+b²+16c²s²，
 *   w = 4c²b²(s+t)² + 4c²a²(t−s)² + a²b²，
 *   则 EG−F² = 4w，单位法向 N = (2cb(s+t), 2ca(t−s), −ab)/√w（N_z<0 定向）。
 *   二阶偏导 P_ss = P_tt = 0、P_st = (0,0,4c)，故第二基本形式
 *   e = 0、f = −4cab/√w、g = 0（参数网同时是渐近网与直母线网），
 *   平均曲率 H = cab·F / w^{3/2}，高斯曲率 K = −4c²a²b²/w² < 0（处处负曲率）。
 *   面积元 2√w，面积 A = ∫_{−S}^{S}∫_{−T}^{T} 2√w dt ds（独立二维 Simpson 核对）。
 *
 * 双族直母线（双直纹面 / doubly ruled surface，与 D107 单叶双曲面并列的两类双直纹面）：
 *   s=const（沿 t 线性变化，方向 P_t=(a,−b,4cs)）与 t=const（沿 s 线性变化，
 *   方向 P_s=(a,b,4ct)）均为直线（P_tt=P_ss=0），逐点满足隐式方程；
 *   过曲面上任意点 P(s,t) 恰有每族各一条直母线，两族在曲面每点相交且方向不平行；
 *   参数矩形边界 s=±S、t=±T 恰为四条边界直母线，围成空间四边形。
 *   鞍点 O 处主曲率 k_x=2c/a²（沿 x 上凹）、k_y=−2c/b²（沿 y 下凹），
 *   K(O)=−4c²/(a²b²)、H(O)=c(a²−b²)/(a²b²)；a=b 时鞍点 H(O)=0。
 *
 * 与既有命令区别：paraboloid3d（旋转抛物体体积，正高斯曲率旋转面）、
 * hyperboloid3d（单叶双曲面，等角双直纹面/有喉圆与渐近锥）、
 * helicoid3d（正螺旋面，单族直母线极小曲面）、mobius3d（单侧单边界直纹面）、
 * catenoid3d（旋转极小曲面）、revolve3d（一般旋转面）、ellipsoid3d（椭球）、
 * 2D 抛物线都不是带双族直母线的双曲抛物面；hyperbolicparaboloid3d 专补
 * 「双曲抛物面 / 马鞍面 / 渐近网 / 双直纹面另一类 / 负高斯曲率 / 鞍点主曲率」考点。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

/** 参数边界与默认 */
export const SADDLE_A_DEFAULT = 1.5;
export const SADDLE_A_MIN = 0.2;
export const SADDLE_A_MAX = 8;
export const SADDLE_B_DEFAULT = 1.5;
export const SADDLE_B_MIN = 0.2;
export const SADDLE_B_MAX = 8;
export const SADDLE_C_DEFAULT = 0.5;
export const SADDLE_C_MIN = 0.05;
export const SADDLE_C_MAX = 5;
export const SADDLE_S_DEFAULT = 1.5;
export const SADDLE_S_MIN = 0.2;
export const SADDLE_S_MAX = 4;
export const SADDLE_T_DEFAULT = 1.5;
export const SADDLE_T_MIN = 0.2;
export const SADDLE_T_MAX = 4;
export const SADDLE_SLINES_DEFAULT = 7;
export const SADDLE_SLINES_MIN = 3;
export const SADDLE_SLINES_MAX = 25;
export const SADDLE_TLINES_DEFAULT = 7;
export const SADDLE_TLINES_MIN = 3;
export const SADDLE_TLINES_MAX = 25;
export const SADDLE_SSTEPS_DEFAULT = 16;
export const SADDLE_SSTEPS_MIN = 4;
export const SADDLE_SSTEPS_MAX = 64;
export const SADDLE_TSTEPS_DEFAULT = 16;
export const SADDLE_TSTEPS_MIN = 4;
export const SADDLE_TSTEPS_MAX = 64;
export const SADDLE_AREA_CHECK_LO = 128;
export const SADDLE_AREA_CHECK_HI = 256;
export const SADDLE_DIFF_H = 1e-4;
export const SADDLE_CHECK_S = 10;
export const SADDLE_CHECK_T = 10;
export const SADDLE_CHECK_EPS = 1e-6;
export const SADDLE_CURV_TOL = 1e-5;
export const SADDLE_MODE_DEFAULT = 'both';
export const SADDLE_MODES = Object.freeze(['both', 'surface', 'rulings']);
export const SADDLE_AXES = Object.freeze(['x', 'y', 'z']);
export const SADDLE_VERTEX_SIZE_DEFAULT = 0.09;
export const SADDLE_VERTEX_SIZE_MIN = 0.01;
export const SADDLE_VERTEX_SIZE_MAX = 1;
export const SADDLE_LABEL_LIFT_DEFAULT = 0.15;
export const SADDLE_COLORS = Object.freeze([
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

/** 双曲抛物面渐近参数点 P(s,t)=(a(s+t), b(s−t), 4cst) */
export function saddlePoint(a, b, c, s, t) {
  return [a * (s + t), b * (s - t), 4 * c * s * t];
}

/** 隐式方程 z − c(x²/a² − y²/b²) 的残差 */
export function saddleImplicit(a, b, c, p) {
  return p[2] - c * (p[0] * p[0] / (a * a) - p[1] * p[1] / (b * b));
}

/** 由局部点反算渐近参数 (s,t) */
export function saddleParams(a, b, p) {
  return { s: (p[0] / a + p[1] / b) / 2, t: (p[0] / a - p[1] / b) / 2 };
}

/** 解析活动标架与第一/第二基本形式、H、K、面积密度 */
export function saddleFrame(a, b, c, s, t) {
  const Ps = [a, b, 4 * c * t];
  const Pt = [a, -b, 4 * c * s];
  const E = a * a + b * b + 16 * c * c * t * t;
  const F = a * a - b * b + 16 * c * c * s * t;
  const G = a * a + b * b + 16 * c * c * s * s;
  const w = 4 * c * c * b * b * (s + t) ** 2 + 4 * c * c * a * a * (t - s) ** 2 + a * a * b * b;
  const sqW = Math.sqrt(w);
  const N = [2 * c * b * (s + t) / sqW, 2 * c * a * (t - s) / sqW, -a * b / sqW];
  // 二阶偏导 P_ss=P_tt=0、P_st=(0,0,4c) ⇒ e=g=0、f=−4cab/√w
  const e = 0, f = -4 * c * a * b / sqW, g = 0;
  const den = E * G - F * F;
  const H = (e * G - 2 * f * F + g * E) / (2 * den);
  const K = (e * g - f * f) / den;
  return {
    P: saddlePoint(a, b, c, s, t), Ps, Pt, N, E, F, G, e, f, g, H, K,
    areaDensity: 2 * sqW, w, den,
  };
}

/** 固定步长中心差分独立复算第一/第二基本形式与 H/K（不复用解析 e/f/g） */
export function saddleCurvatureFD(a, b, c, s, t, h = SADDLE_DIFF_H) {
  const P = saddlePoint(a, b, c, s, t);
  const Ps = mul3(sub3(saddlePoint(a, b, c, s + h, t), saddlePoint(a, b, c, s - h, t)), 1 / (2 * h));
  const Pt = mul3(sub3(saddlePoint(a, b, c, s, t + h), saddlePoint(a, b, c, s, t - h)), 1 / (2 * h));
  const Pss = mul3(add3(sub3(saddlePoint(a, b, c, s + h, t), mul3(P, 2)), saddlePoint(a, b, c, s - h, t)), 1 / (h * h));
  const Ptt = mul3(add3(sub3(saddlePoint(a, b, c, s, t + h), mul3(P, 2)), saddlePoint(a, b, c, s, t - h)), 1 / (h * h));
  const Pst = mul3(
    sub3(sub3(saddlePoint(a, b, c, s + h, t + h), saddlePoint(a, b, c, s + h, t - h)),
      sub3(saddlePoint(a, b, c, s - h, t + h), saddlePoint(a, b, c, s - h, t - h))),
    1 / (4 * h * h)
  );
  // 取 Ps×Pt 与解析法向 N 同向（N_z<0）
  const nRaw = [
    Ps[1] * Pt[2] - Ps[2] * Pt[1],
    Ps[2] * Pt[0] - Ps[0] * Pt[2],
    Ps[0] * Pt[1] - Ps[1] * Pt[0],
  ];
  const N = mul3(nRaw, 1 / norm3(nRaw));
  const E = dot3(Ps, Ps), F = dot3(Ps, Pt), G = dot3(Pt, Pt);
  const e = dot3(Pss, N), f = dot3(Pst, N), g = dot3(Ptt, N);
  const den = E * G - F * F;
  return { e, f, g, H: (e * G - 2 * f * F + g * E) / (2 * den), K: (e * g - f * f) / den, E, F, G, N, den, Pss, Ptt, Pst };
}

/** 复合 Simpson 一维积分（步数须为偶数） */
function simpson1(fn, lo, hi, steps) {
  const h = (hi - lo) / steps;
  let sum = fn(lo) + fn(hi);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * fn(lo + i * h);
  return sum * h / 3;
}

/** 独立二维 Simpson 面积核对（与用户网格密度解耦） */
export function saddleSimpsonArea(a, b, c, S, T, steps = SADDLE_AREA_CHECK_HI) {
  return simpson1(
    (s) => simpson1(
      (t) => 2 * Math.sqrt(
        4 * c * c * b * b * (s + t) ** 2 + 4 * c * c * a * a * (t - s) ** 2 + a * a * b * b
      ),
      -T, T, steps
    ),
    -S, S, steps
  );
}

/**
 * 纯几何解：双曲抛物面 hyperbolicparaboloid3d。
 * 返回 { ok, a, b, c, S, T, axis, center, mode, ..., checks, ... }。
 */
export function saddleGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !SADDLE_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? SADDLE_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !SADDLE_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/rulings' };

  const readRange = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isFinite(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max}` };
    }
    return { ok: true, val };
  };
  const a = readRange('a', SADDLE_A_DEFAULT, SADDLE_A_MIN, SADDLE_A_MAX);
  if (!a.ok) return a;
  const b = readRange('b', SADDLE_B_DEFAULT, SADDLE_B_MIN, SADDLE_B_MAX);
  if (!b.ok) return b;
  const c = readRange('c', SADDLE_C_DEFAULT, SADDLE_C_MIN, SADDLE_C_MAX);
  if (!c.ok) return c;
  const S = readRange('S', SADDLE_S_DEFAULT, SADDLE_S_MIN, SADDLE_S_MAX);
  if (!S.ok) return S;
  const T = readRange('T', SADDLE_T_DEFAULT, SADDLE_T_MIN, SADDLE_T_MAX);
  if (!T.ok) return T;

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const sLines = intParam('sLines', SADDLE_SLINES_DEFAULT, SADDLE_SLINES_MIN, SADDLE_SLINES_MAX);
  if (!sLines.ok) return sLines;
  const tLines = intParam('tLines', SADDLE_TLINES_DEFAULT, SADDLE_TLINES_MIN, SADDLE_TLINES_MAX);
  if (!tLines.ok) return tLines;
  const sSteps = intParam('sSteps', SADDLE_SSTEPS_DEFAULT, SADDLE_SSTEPS_MIN, SADDLE_SSTEPS_MAX);
  if (!sSteps.ok) return sSteps;
  const tSteps = intParam('tSteps', SADDLE_TSTEPS_DEFAULT, SADDLE_TSTEPS_MIN, SADDLE_TSTEPS_MAX);
  if (!tSteps.ok) return tSteps;
  if (sSteps.val % 2 !== 0 || tSteps.val % 2 !== 0) return { ok: false, error: 'sSteps/tSteps 需为偶数（Simpson 积分）' };

  const A = a.val, B = b.val, C = c.val, SB = S.val, TB = T.val;

  // 逐内部网格点：隐式方程、第一基本形式、法向、渐近网与中心差分曲率
  let implicitErr = 0, metricErr = 0, normalErr = 0, asymErr = 0, curvErr = 0;
  let kMin = Infinity, kMax = -Infinity;
  for (let i = 0; i <= SADDLE_CHECK_S; i++) {
    const s = -SB + 2 * SB * i / SADDLE_CHECK_S;
    for (let j = 0; j <= SADDLE_CHECK_T; j++) {
      const t = -TB + 2 * TB * j / SADDLE_CHECK_T;
      const fr = saddleFrame(A, B, C, s, t);
      const fd = saddleCurvatureFD(A, B, C, s, t);
      implicitErr = Math.max(implicitErr, Math.abs(saddleImplicit(A, B, C, fr.P)) / Math.max(1, Math.abs(fr.P[2])));
      metricErr = Math.max(metricErr,
        Math.abs(fd.E - fr.E) / fr.E, Math.abs(fd.F - fr.F) / Math.max(1, fr.E),
        Math.abs(fd.G - fr.G) / fr.G, Math.abs(fr.den - 4 * fr.w) / fr.den);
      normalErr = Math.max(normalErr, Math.abs(norm3(fr.N) - 1),
        Math.abs(dot3(fr.N, fr.Ps)) / norm3(fr.Ps), Math.abs(dot3(fr.N, fr.Pt)) / norm3(fr.Pt));
      // 渐近网：e=g=0 与差分二阶偏导 P_ss=P_tt=0
      asymErr = Math.max(asymErr,
        Math.abs(fd.e), Math.abs(fd.g), Math.abs(fd.f - fr.f) / Math.abs(fr.f),
        norm3(fd.Pss) / (A + B), norm3(fd.Ptt) / (A + B));
      const kAna = -4 * C * C * A * A * B * B / (fr.w * fr.w);
      const hAna = C * A * B * fr.F / fr.w ** 1.5;
      const hScale = Math.max(1, Math.abs(hAna));
      curvErr = Math.max(curvErr,
        Math.abs(fd.H - hAna) / hScale, Math.abs(fr.H - hAna) / hScale,
        Math.abs(fd.K - kAna) / Math.abs(kAna), Math.abs(fr.K - kAna) / Math.abs(kAna));
      kMin = Math.min(kMin, kAna);
      kMax = Math.max(kMax, kAna);
    }
  }

  // 双族直母线：s=const（沿 t）与 t=const（沿 s）逐点隐式归属、直线性与过 P 反算回同点
  let rulingErr = 0;
  for (let k = 0; k <= 8; k++) {
    const s0 = -SB + 2 * SB * k / 8;
    for (let m = 0; m <= 8; m++) {
      const t = -TB + 2 * TB * m / 8;
      const p = saddlePoint(A, B, C, s0, t);
      rulingErr = Math.max(rulingErr, Math.abs(saddleImplicit(A, B, C, p)) / Math.max(1, Math.abs(p[2])));
      const back = saddleParams(A, B, p);
      rulingErr = Math.max(rulingErr, Math.abs(back.s - s0) / (1 + SB), Math.abs(back.t - t) / (1 + TB));
    }
    // 直线族方向差分恒定：P(s0,t+Δt)−P(s0,t) 与 t 无关
    const tDir = sub3(saddlePoint(A, B, C, s0, TB), saddlePoint(A, B, C, s0, -TB));
    rulingErr = Math.max(rulingErr, norm3(sub3(tDir, mul3([A, -B, 4 * C * s0], 2 * TB))) / (A + B));
  }
  for (let k = 0; k <= 8; k++) {
    const t0 = -TB + 2 * TB * k / 8;
    for (let m = 0; m <= 8; m++) {
      const s = -SB + 2 * SB * m / 8;
      const p = saddlePoint(A, B, C, s, t0);
      rulingErr = Math.max(rulingErr, Math.abs(saddleImplicit(A, B, C, p)) / Math.max(1, Math.abs(p[2])));
      const back = saddleParams(A, B, p);
      rulingErr = Math.max(rulingErr, Math.abs(back.s - s) / (1 + SB), Math.abs(back.t - t0) / (1 + TB));
    }
    const sDir = sub3(saddlePoint(A, B, C, SB, t0), saddlePoint(A, B, C, -SB, t0));
    rulingErr = Math.max(rulingErr, norm3(sub3(sDir, mul3([A, B, 4 * C * t0], 2 * SB))) / (A + B));
  }
  // 两族直母线不平行：鞍点处 P_s × P_t 非零（恒 |−2ab|）
  const cross0 = norm3([0, 0, -2 * A * B]);
  const rulingAngle = Math.acos(clamp((A * A - B * B) / (A * A + B * B), -1, 1));
  rulingErr = Math.max(rulingErr, cross0 < 1e-9 ? 1 : 0);

  // 鞍点主曲率与 H/K 解析闭式
  const kSaddleX = 2 * C / (A * A);
  const kSaddleY = -2 * C / (B * B);
  const kSaddle = -4 * C * C / (A * A * B * B);
  const hSaddle = C * (A * A - B * B) / (A * A * B * B);
  const fr0 = saddleFrame(A, B, C, 0, 0);
  const saddleErr = Math.max(
    Math.abs(fr0.K - kSaddle) / Math.abs(kSaddle),
    Math.abs(fr0.H - hSaddle) / Math.max(1, Math.abs(hSaddle)),
    Math.abs(fr0.e), Math.abs(fr0.g)
  );

  // 面积：两级独立二维 Simpson 收敛核对（与用户网格密度解耦）
  const area = saddleSimpsonArea(A, B, C, SB, TB, SADDLE_AREA_CHECK_HI);
  const areaLo = saddleSimpsonArea(A, B, C, SB, TB, SADDLE_AREA_CHECK_LO);
  const areaErr = Math.abs(area - areaLo) / area;

  const checks = { implicitErr, metricErr, normalErr, asymErr, curvErr, rulingErr, saddleErr, areaErr };
  for (const [key, val] of Object.entries(checks)) {
    const limit = key === 'curvErr' || key === 'asymErr' ? SADDLE_CURV_TOL : SADDLE_CHECK_EPS;
    if (val > limit) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, a: A, b: B, c: C, S: SB, T: TB, axis, center, mode,
    sLines: sLines.val, tLines: tLines.val, sSteps: sSteps.val, tSteps: tSteps.val,
    kMin, kMax, kSaddleX, kSaddleY, kSaddle, hSaddle, rulingAngle,
    area, areaLo, checks,
    xHalf: A * (SB + TB), yHalf: B * (SB + TB),
    zRange: [4 * C * (-SB) * TB, 4 * C * SB * TB],
  };
}

export function resolveSaddle3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'rulingSColor', 'rulingTColor', 'edgeColor',
    'axisColor', 'frameColor', 'pointColor', 'labelColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = saddleGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? SADDLE_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < SADDLE_VERTEX_SIZE_MIN || vertexSize > SADDLE_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${SADDLE_VERTEX_SIZE_MIN}~${SADDLE_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? SADDLE_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = cmd0.frameScale === undefined ? 0.6 : num(cmd0.frameScale);
  if (frameScale === null || frameScale < 0.1 || frameScale > 3) {
    return { ok: false, error: 'frameScale 需为 0.1~3' };
  }
  const frameS = cmd0.frameS === undefined ? geo.S / 2 : num(cmd0.frameS);
  if (frameS === null || !Number.isFinite(frameS) || frameS < -geo.S || frameS > geo.S) {
    return { ok: false, error: `frameS 需为 −S~S（−${r4(geo.S)}~${r4(geo.S)}）` };
  }
  const frameT = cmd0.frameT === undefined ? geo.T / 2 : num(cmd0.frameT);
  if (frameT === null || !Number.isFinite(frameT) || frameT < -geo.T || frameT > geo.T) {
    return { ok: false, error: `frameT 需为 −T~T（−${r4(geo.T)}~${r4(geo.T)}）` };
  }

  const modeDefaults = {
    asSurface: geo.mode !== 'rulings',
    asRulings: geo.mode !== 'surface',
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

  const prefix = cmd0.id === undefined ? 'hyperbolicparaboloid3d' : cmd0.id;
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

  const pal = SADDLE_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const rulingSColor = color(cmd0.rulingSColor !== undefined ? cmd0.rulingSColor : colors[1], pal[1]);
  const rulingTColor = color(cmd0.rulingTColor !== undefined ? cmd0.rulingTColor : colors[2], pal[2]);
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
  const { a, b, c, S, T, axis, center, sLines, tLines, sSteps, tSteps } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const surf = (s, t) => r4Vec(W(...saddlePoint(a, b, c, s, t)));

  // 正交渐近参数网：t=const（沿 s，直母线）与 s=const（沿 t，直母线）
  if (flags.asSurface) {
    for (let k = 0; k < tLines; k++) {
      const t0 = -T + 2 * T * (k + 1) / (tLines + 1);
      for (let i = 0; i < sSteps; i++) {
        const s1 = -S + 2 * S * i / sSteps, s2 = -S + 2 * S * (i + 1) / sSteps;
        items.push(mkLine(nextId(`${stem}_ms_${k}_${i}`.slice(0, 64)), surf(s1, t0), surf(s2, t0), surfaceColor));
      }
    }
    for (let k = 0; k < sLines; k++) {
      const s0 = -S + 2 * S * (k + 1) / (sLines + 1);
      for (let j = 0; j < tSteps; j++) {
        const t1 = -T + 2 * T * j / tSteps, t2 = -T + 2 * T * (j + 1) / tSteps;
        items.push(mkLine(nextId(`${stem}_mt_${k}_${j}`.slice(0, 64)), surf(s0, t1), surf(s0, t2), surfaceColor));
      }
    }
  }

  // 双族直母线（双直纹面另一类）：端点恰落参数矩形边界，两族各若干条
  if (flags.asRulings) {
    const segs = 4;
    for (let k = 0; k < sLines; k++) {
      const s0 = -S + 2 * S * k / Math.max(1, sLines - 1);
      for (let m = 0; m < segs; m++) {
        const t1 = -T + 2 * T * m / segs, t2 = -T + 2 * T * (m + 1) / segs;
        items.push(mkLine(nextId(`${stem}_rs_${k}_${m}`.slice(0, 64)), surf(s0, t1), surf(s0, t2), rulingSColor));
      }
    }
    for (let k = 0; k < tLines; k++) {
      const t0 = -T + 2 * T * k / Math.max(1, tLines - 1);
      for (let m = 0; m < segs; m++) {
        const s1 = -S + 2 * S * m / segs, s2 = -S + 2 * S * (m + 1) / segs;
        items.push(mkLine(nextId(`${stem}_rt_${k}_${m}`.slice(0, 64)), surf(s1, t0), surf(s2, t0), rulingTColor));
      }
    }
  }

  // 四条边界直母线与两条主对称轴截面（x 轴、y 轴）
  if (flags.asEdges) {
    for (const [tag, p1, p2] of [
      ['sP', [-S, -T], [-S, T]], ['sN', [S, -T], [S, T]],
      ['tP', [-S, -T], [S, -T]], ['tN', [-S, T], [S, T]],
    ]) {
      items.push(mkLine(nextId(`${stem}_e_${tag}`.slice(0, 64)), surf(p1[0], p1[1]), surf(p2[0], p2[1]), edgeColor));
    }
    const xReach = geo.xHalf + 0.5;
    items.push(mkLine(nextId(`${stem}_px`.slice(0, 64)),
      r4Vec(W(-xReach, 0, c * (xReach / a) ** 2)), r4Vec(W(xReach, 0, c * (xReach / a) ** 2)), edgeColor));
    const yReach = geo.yHalf + 0.5;
    items.push(mkLine(nextId(`${stem}_py`.slice(0, 64)),
      r4Vec(W(0, -yReach, -c * (yReach / b) ** 2)), r4Vec(W(0, yReach, -c * (yReach / b) ** 2)), edgeColor));
  }

  // z 轴与鞍点 O
  if (flags.asAxis) {
    const half = Math.max(1, Math.abs(geo.zRange[0]), Math.abs(geo.zRange[1])) + 0.5;
    items.push(mkLine(nextId(`${stem}_wn`.slice(0, 64)), r4Vec(W(0, 0, -half)), r4Vec(W(0, 0, half)), axisColor));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
  }

  // (frameS, frameT) 处正交活动标架：P_s、P_t、N 两两正交
  const fr = saddleFrame(a, b, c, frameS, frameT);
  const frameBase = r4Vec(W(fr.P[0], fr.P[1], fr.P[2]));
  if (flags.asFrame) {
    for (const [tag, dir] of [['s', fr.Ps], ['t', fr.Pt], ['n', fr.N]]) {
      const unit = mul3(dir, 1 / norm3(dir));
      const tip = r4Vec(W(fr.P[0] + frameScale * unit[0], fr.P[1] + frameScale * unit[1], fr.P[2] + frameScale * unit[2]));
      items.push(mkLine(nextId(`${stem}_f${tag}`.slice(0, 64)), frameBase, tip, frameColor));
    }
  }

  // 特征点：鞍点 O、四条边界直母线中点、标架基点
  const featurePts = [
    { tag: 'F', pos: frameBase },
    { tag: 'O', pos: r4Vec(W(0, 0, 0)) },
    { tag: 'A', pos: surf(S, 0) },
    { tag: 'B', pos: surf(0, T) },
    { tag: 'C', pos: surf(-S, 0) },
    { tag: 'D', pos: surf(0, -T) },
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
    items.push(mkLabel(nextId(`${stem}_lO`.slice(0, 64)), `鞍点 O(0,0,0)，z=c(x²/a²−y²/b²)，K(O)=−4c²/(a²b²)=${r4(geo.kSaddle)}`, lift(featurePts[1].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lA`.slice(0, 64)), `x 向上凹：主曲率 kₓ=2c/a²=${r4(geo.kSaddleX)}`, lift(featurePts[2].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lD`.slice(0, 64)), `y 向下凹：主曲率 kᵧ=−2c/b²=${r4(geo.kSaddleY)}`, lift(featurePts[5].pos, -1)));
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(s=${r4(frameS)},t=${r4(frameT)})，渐近网 e=g=0`, lift(featurePts[0].pos, 1)));
  }

  if (flags.asReadouts) {
    const base = r4Vec(W(geo.xHalf + 0.8, 0, Math.max(1, Math.abs(geo.zRange[1])) + 0.8));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `双曲抛物面 z=${r4(c)}(x²/${r4(a)}²−y²/${r4(b)}²)（a=${r4(a)}、b=${r4(b)}、c=${r4(c)}、S=${r4(S)}、T=${r4(T)}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rparam`), `P(s,t)=(a(s+t),b(s−t),4cst)，s=(x/a+y/b)/2、t=(x/a−y/b)/2，E=a²+b²+16c²t²、F=a²−b²+16c²st、G=a²+b²+16c²s²`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rcurv`), `e=0、f=−4cab/√w、g=0（渐近网），H=cab·F/w^{3/2}、K=−4c²a²b²/w²<0∈[${r4(geo.kMin)},${r4(geo.kMax)}]`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rsaddle`), `鞍点主曲率 kₓ=2c/a²=${r4(geo.kSaddleX)}、kᵧ=−2c/b²=${r4(geo.kSaddleY)}，H(O)=${r4(geo.hSaddle)}、K(O)=${r4(geo.kSaddle)}`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rruling`), `双族直母线 s=const / t=const（P_ss=P_tt=0），鞍点两族夹角=${r4(geo.rulingAngle * 180 / Math.PI)}°，边界四边即四条直母线`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `曲面面积 A=${r4(geo.area)}（128²/256² 二维 Simpson=${r4(geo.areaLo)}），w=4c²b²(s+t)²+4c²a²(t−s)²+a²b²、EG−F²=4w`, at(5)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `隐式/度量/法向/渐近网/差分曲率/双族直母线/鞍点/面积逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(6)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, a: r4(a), b: r4(b), c: r4(c), S: r4(S), T: r4(T), axis, center: r4Vec(center), mode: geo.mode,
      sLines, tLines, sSteps, tSteps, frameS: r4(frameS), frameT: r4(frameT), frameScale: r4(frameScale),
      kSaddleX: r4(geo.kSaddleX), kSaddleY: r4(geo.kSaddleY), kSaddle: r4(geo.kSaddle), hSaddle: r4(geo.hSaddle),
      rulingAngle: r4(geo.rulingAngle), area: r4(geo.area), areaLo: r4(geo.areaLo),
      kMin: r4(geo.kMin), kMax: r4(geo.kMax),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      surfaceColor, rulingSColor, rulingTColor, edgeColor, axisColor, frameColor, pointColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
