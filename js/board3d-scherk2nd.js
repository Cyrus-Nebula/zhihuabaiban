/**
 * 立体画板「Scherk 第二曲面」（scherk2nd3d · D116 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（Scherk's second surface / 周期极小曲面，1832，
 *   局部坐标 (x,y,z)，各向同性尺度 a>0，无量纲参数 u=x/a、v=y/a）：
 *   P(u,v) = (a u, a v, a arcsin(sinh u sinh v))，定义域 |sinh u sinh v| < 1，
 *   等价于以 p=tanh u、q=tanh v 计的开放单位圆盘 p²+q² < 1（绘制时取
 *   p²+q² ≤ ρ²，ρ 默认 0.96 避开边界 z 尖点奇性）；
 *   隐式图面 sin(z/a) = sinh(x/a) sinh(y/a)，主分支 z∈[−πa/2,πa/2]。
 *
 *   记 S=sinh u、C=cosh u、s=sinh v、c=cosh v、T=S s、W=√(1−T²)：
 *     P_u=(a,0,a C s/W)、P_v=(0,a,a S c/W)
 *     E=a²c²/W²、F=a² T C c/W²、G=a² C²/W²、EG−F²=a⁴ C²c²/W²=a⁴/(1−p²−q²)
 *   N=(−tanh v, −tanh u, W/(C c)) = (−q, −p, √(1−p²−q²))（高斯映射为半球面，|N|=1）。
 *   P_uu=(0,0,a T c²/W³)、P_uv=(0,0,a C c/W³)、P_vv=(0,0,a T C²/W³)：
 *     e=a T c/(C W²)、f=a/W²、g=a T C/(c W²)
 *     H=(eG−2fF+gE)/(2(EG−F²)) ≡ 0（极小曲面）
 *     K=(eg−f²)/(EG−F²) = −sech²u sech²v/a² = −(1−p²)(1−q²)/a² < 0
 *     k₁=−k₂=sech u sech v / a（无脐点，主曲率等大反号）。
 *   面积元 √den du dv = a² C c/W du dv 在圆盘边界发散（不做面积收敛校验），
 *   但高斯曲率面积元 K√den du dv = −dp dq/√(1−p²−q²) 可积；极坐标
 *   p=sin φ cos θ、q=sin φ sin θ ⇒ K dA = −sin φ dφ dθ，全曲面
 *   ∫∫K dA = −2π（与 a 无关），ρ 截断圆盘闭式 −2π(1−√(1−ρ²))。
 *
 *   渐近方向：e du²+2f du dv+g dv²=0 ⇒ dv/du=(−1±W)c/(T C)，判别式
 *   f²−eg=a²/W²>0 处处有两族实渐近方向；沿 (p,q) 圆盘以 RK4 积分绘制。
 *   曲面内直线：u=0 ⇒ P=(0,a v,0)（y 轴）、v=0 ⇒ P=(a u,0,0)（x 轴），
 *   两条正交直线交于原点 O，且直线法曲率为 0（本身即渐近线）。
 *   对称与周期：P(−u,v)=(−x,y,−z)、P(u,−v)=(x,−y,−z)、P(v,u)=(y,x,z)；
 *   sin(z/a) 以 2πa 为周期 ⇒ 沿 z 轴平移 2πa 不变，且 z↔πa−z 关于 z=πa/2 反射不变。
 *
 * 与既有命令区别：scherk3d（D115 第一曲面，双周期 πa、隐式 ln|cos u/cos v|、
 * 曲面内直线 u=±v）、helicoid3d（D104 正螺旋面）、catenoid3d（D105 悬链面）、
 * enneper3d（D109 恩内佩尔面）同为极小曲面；scherk2nd3d 专补「隐式 sin(z/a)=
 * sinh(x/a)sinh(y/a) + (tanh u,tanh v) 单位圆盘域 + 半球面高斯映射 +
 * 两条正交坐标轴直线 + z 向 2πa 周期与 πa/2 反射对称 + 全曲面总曲率 −2π」考点。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

/** 参数边界与默认 */
export const SCHERK2ND_A_DEFAULT = 1.5;
export const SCHERK2ND_A_MIN = 0.5;
export const SCHERK2ND_A_MAX = 6;
export const SCHERK2ND_RHO_DEFAULT = 0.96;
export const SCHERK2ND_RHO_MIN = 0.4;
export const SCHERK2ND_RHO_MAX = 0.995;
export const SCHERK2ND_ULINES_DEFAULT = 8;
export const SCHERK2ND_ULINES_MIN = 2;
export const SCHERK2ND_ULINES_MAX = 24;
export const SCHERK2ND_VLINES_DEFAULT = 8;
export const SCHERK2ND_VLINES_MIN = 2;
export const SCHERK2ND_VLINES_MAX = 24;
export const SCHERK2ND_USTEPS_DEFAULT = 24;
export const SCHERK2ND_USTEPS_MIN = 6;
export const SCHERK2ND_USTEPS_MAX = 64;
export const SCHERK2ND_VSTEPS_DEFAULT = 24;
export const SCHERK2ND_VSTEPS_MIN = 6;
export const SCHERK2ND_VSTEPS_MAX = 64;
export const SCHERK2ND_ASYM_COUNT_DEFAULT = 4;
export const SCHERK2ND_ASYM_COUNT_MIN = 2;
export const SCHERK2ND_ASYM_COUNT_MAX = 12;
export const SCHERK2ND_QUAD_LO = 128;
export const SCHERK2ND_QUAD_HI = 256;
export const SCHERK2ND_DIFF_H = 1e-5;
export const SCHERK2ND_CHECK_N = 6;
export const SCHERK2ND_CHECK_EPS = 1e-6;
export const SCHERK2ND_CURV_TOL = 2e-4;
export const SCHERK2ND_IMPLICIT_TOL = 1e-9;
export const SCHERK2ND_GB_TOL = 1e-3;
export const SCHERK2ND_MODE_DEFAULT = 'both';
export const SCHERK2ND_MODES = Object.freeze(['both', 'surface', 'asymptotics', 'straight']);
export const SCHERK2ND_AXES = Object.freeze(['x', 'y', 'z']);
export const SCHERK2ND_VERTEX_SIZE_DEFAULT = 0.09;
export const SCHERK2ND_VERTEX_SIZE_MIN = 0.01;
export const SCHERK2ND_VERTEX_SIZE_MAX = 1;
export const SCHERK2ND_LABEL_LIFT_DEFAULT = 0.15;
export const SCHERK2ND_FRAME_U_DEFAULT = 0.5;
export const SCHERK2ND_FRAME_V_DEFAULT = 0.35;
export const SCHERK2ND_FRAME_SCALE_DEFAULT = 0.6;
export const SCHERK2ND_FRAME_SCALE_MIN = 0.1;
export const SCHERK2ND_FRAME_SCALE_MAX = 3;
export const SCHERK2ND_ASYM_SEGS = 24;
export const SCHERK2ND_ASYM_STEP = 0.035;
export const SCHERK2ND_STRAIGHT_SEGS = 24;
export const SCHERK2ND_PERIOD_HEIGHT = 4;
export const SCHERK2ND_COLORS = Object.freeze([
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

/** (p,q)=(tanh u,tanh v) 单位圆盘内给定 u 对应的 |v| 上界 */
export function scherk2ndDomainV(u, rho) {
  const p = Math.tanh(u);
  const rem = rho * rho - p * p;
  // 边界 u=atanh(rho) 处 tanh(atanh(rho)) 有 1 ulp 舍入，可能留下极小正余量；截断避免虚假非零 v 上界
  return rem <= 1e-14 ? 0 : Math.atanh(Math.sqrt(rem));
}

/** Scherk 第二曲面参数点 P(u,v) = (a u, a v, a arcsin(sinh u sinh v)) */
export function scherk2ndPoint(a, u, v) {
  return [a * u, a * v, a * Math.asin(Math.sinh(u) * Math.sinh(v))];
}

/** 解析第一基本形式 E/F/G、EG−F² 与面积元；|T|≥1 时标记奇异 */
export function scherk2ndMetric(a, u, v) {
  const S = Math.sinh(u), C = Math.cosh(u), s = Math.sinh(v), c = Math.cosh(v);
  const T = S * s;
  const p = Math.tanh(u), q = Math.tanh(v);
  const singular = Math.abs(T) >= 1;
  const W = Math.sqrt(Math.max(0, 1 - T * T));
  if (singular) return { E: NaN, F: NaN, G: NaN, den: NaN, areaDensity: NaN, T, W, C, c, p, q, singular: true };
  const E = a * a * c * c / (W * W);
  const F = a * a * T * C * c / (W * W);
  const G = a * a * C * C / (W * W);
  const den = Math.pow(a, 4) * C * C * c * c / (W * W);
  return { E, F, G, den, areaDensity: Math.sqrt(den), T, W, C, c, p, q, singular: false };
}

/** 解析切向/二阶偏导、单位法向、第二基本形式与 H/K/k1/k2 */
export function scherk2ndFrame(a, u, v) {
  const m = scherk2ndMetric(a, u, v);
  if (m.singular) return { ...m, singular: true };
  const { S, C, s, c, T, W } = { S: Math.sinh(u), C: m.C, s: Math.sinh(v), c: m.c, T: m.T, W: m.W };
  const P = scherk2ndPoint(a, u, v);
  const Pu = [a, 0, a * C * s / W];
  const Pv = [0, a, a * S * c / W];
  const Puu = [0, 0, a * T * c * c / (W * W * W)];
  const Puv = [0, 0, a * C * c / (W * W * W)];
  const Pvv = [0, 0, a * T * C * C / (W * W * W)];
  const N = [-Math.tanh(v), -Math.tanh(u), W / (C * c)];
  const e = a * T * c / (C * W * W);
  const f = a / (W * W);
  const g = a * T * C / (c * W * W);
  const H = (e * m.G - 2 * f * m.F + g * m.E) / (2 * m.den);
  const K = (e * g - f * f) / m.den;
  const disc = Math.sqrt(Math.max(0, H * H - K));
  return {
    P, Pu, Pv, Puu, Puv, Pvv, N, e, f, g, H, K,
    k1: H + disc, k2: H - disc, singular: false, ...m,
  };
}

/** 固定步长中心差分独立复算第一/第二基本形式与 H/K（不复用解析 e/f/g） */
export function scherk2ndCurvatureFD(a, u, v, h = SCHERK2ND_DIFF_H) {
  const P = scherk2ndPoint(a, u, v);
  const Pu = mul3(sub3(scherk2ndPoint(a, u + h, v), scherk2ndPoint(a, u - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(scherk2ndPoint(a, u, v + h), scherk2ndPoint(a, u, v - h)), 1 / (2 * h));
  const Puu = mul3(add3(sub3(scherk2ndPoint(a, u + h, v), mul3(P, 2)), scherk2ndPoint(a, u - h, v)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(scherk2ndPoint(a, u, v + h), mul3(P, 2)), scherk2ndPoint(a, u, v - h)), 1 / (h * h));
  const Puv = mul3(
    sub3(sub3(scherk2ndPoint(a, u + h, v + h), scherk2ndPoint(a, u + h, v - h)),
      sub3(scherk2ndPoint(a, u - h, v + h), scherk2ndPoint(a, u - h, v - h))),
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

/** 隐式方程残差：|sin(z/a) − sinh(x/a) sinh(y/a)| */
export function scherk2ndImplicitResidual(a, x, y, z) {
  return Math.abs(Math.sin(z / a) - Math.sinh(x / a) * Math.sinh(y / a));
}

/** z 方向 2πa 周期与关于 z=πa/2 反射对称残差（无量纲） */
export function scherk2ndPeriodResidual(a, u, v) {
  const z = scherk2ndPoint(a, u, v)[2];
  return Math.max(
    Math.abs(Math.sin((z + TAU * a) / a) - Math.sin(z / a)),
    Math.abs(Math.sin((Math.PI * a - z) / a) - Math.sin(z / a))
  );
}

/** 对称性残差：P(−u,v)=(−x,y,−z)、P(u,−v)=(x,−y,−z)、P(v,u)=(y,x,z) */
export function scherk2ndSymmetryResidual(a, u, v) {
  const P = scherk2ndPoint(a, u, v);
  return Math.max(
    norm3(sub3(scherk2ndPoint(a, -u, v), [-P[0], P[1], -P[2]])) / a,
    norm3(sub3(scherk2ndPoint(a, u, -v), [P[0], -P[1], -P[2]])) / a,
    norm3(sub3(scherk2ndPoint(a, v, u), [P[1], P[0], P[2]])) / a
  );
}

/**
 * 渐近方向残差：两族 dv/du = (−1±W)c/(T C)，其法曲率
 * (e + 2f r + g r²)/(√den(1+r²)) 应为 0；并核对判别式 f²−eg=a²/W²>0。
 */
export function scherk2ndAsymptoteResidual(a, u, v) {
  const fr = scherk2ndFrame(a, u, v);
  if (fr.singular || Math.abs(fr.T) < 1e-3) return { curv: 0, discErr: 0 };
  const root = Math.sqrt(fr.den);
  let curv = 0;
  for (const sgn of [1, -1]) {
    const r = (-1 + sgn * fr.W) * fr.c / (fr.T * fr.C);
    curv = Math.max(curv, Math.abs(fr.e + 2 * fr.f * r + fr.g * r * r) / (root * (1 + r * r)));
  }
  const discErr = Math.abs(fr.f * fr.f - fr.e * fr.g - a * a / (fr.W * fr.W)) / (a * a);
  return { curv, discErr };
}

/** 曲面内两条正交直线残差：u=0 ⇒ (0,a v,0)、v=0 ⇒ (a u,0,0) */
export function scherk2ndStraightResidual(a, t) {
  return Math.max(
    Math.abs(scherk2ndPoint(a, 0, t)[0]) / a,
    Math.abs(scherk2ndPoint(a, 0, t)[2]) / a,
    Math.abs(scherk2ndPoint(a, t, 0)[1]) / a,
    Math.abs(scherk2ndPoint(a, t, 0)[2]) / a
  );
}

/**
 * 极坐标中点法总曲率 ∫∫K dA：
 * p=sin φ cos θ、q=sin φ sin θ（φ∈[0,asin ρ]、θ∈[0,2π)），
 * K dA = −sin φ dφ dθ，ρ=1 时闭式为 −2π，ρ<1 时为 −2π(1−√(1−ρ²))。
 */
export function scherk2ndMidTotalCurvature(steps, rho = 1) {
  const phiMax = Math.asin(Math.min(1, Math.max(0, rho)));
  const dPhi = phiMax / steps, dTheta = TAU / steps;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const phi = (i + 0.5) * dPhi;
    for (let j = 0; j < steps; j++) {
      sum -= Math.sin(phi);
    }
  }
  return sum * dPhi * dTheta;
}

/** ρ 截断圆盘总曲率解析闭式：−2π(1−√(1−ρ²)) */
export function scherk2ndTotalCurvatureExact(rho) {
  return -TAU * (1 - Math.sqrt(Math.max(0, 1 - rho * rho)));
}

/** 渐近线 RK4 单步斜率 dv/du；|T| 过小时返回 null（趋近坐标轴直线） */
export function scherk2ndAsymptoteSlope(a, u, v, fam) {
  const m = scherk2ndMetric(a, u, v);
  if (m.singular || Math.abs(m.T) < 0.02) return null;
  return (-1 + fam * m.W) * m.c / (m.T * m.C);
}

/**
 * 纯几何解：Scherk 第二曲面 scherk2nd3d。
 * 返回 { ok, a, axis, center, mode, ..., totalCurvature, checks, ... }。
 */
export function scherk2ndGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !SCHERK2ND_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? SCHERK2ND_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !SCHERK2ND_MODES.includes(mode)) {
    return { ok: false, error: 'mode 需为 both/surface/asymptotics/straight' };
  }

  const readRange = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isFinite(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max}` };
    }
    return { ok: true, val };
  };
  const a = readRange('a', SCHERK2ND_A_DEFAULT, SCHERK2ND_A_MIN, SCHERK2ND_A_MAX);
  if (!a.ok) return a;
  const rho = readRange('rho', SCHERK2ND_RHO_DEFAULT, SCHERK2ND_RHO_MIN, SCHERK2ND_RHO_MAX);
  if (!rho.ok) return rho;

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const uLines = intParam('uLines', SCHERK2ND_ULINES_DEFAULT, SCHERK2ND_ULINES_MIN, SCHERK2ND_ULINES_MAX);
  if (!uLines.ok) return uLines;
  const vLines = intParam('vLines', SCHERK2ND_VLINES_DEFAULT, SCHERK2ND_VLINES_MIN, SCHERK2ND_VLINES_MAX);
  if (!vLines.ok) return vLines;
  const uSteps = intParam('uSteps', SCHERK2ND_USTEPS_DEFAULT, SCHERK2ND_USTEPS_MIN, SCHERK2ND_USTEPS_MAX);
  if (!uSteps.ok) return uSteps;
  const vSteps = intParam('vSteps', SCHERK2ND_VSTEPS_DEFAULT, SCHERK2ND_VSTEPS_MIN, SCHERK2ND_VSTEPS_MAX);
  if (!vSteps.ok) return vSteps;
  const asymCount = intParam('asymCount', SCHERK2ND_ASYM_COUNT_DEFAULT, SCHERK2ND_ASYM_COUNT_MIN, SCHERK2ND_ASYM_COUNT_MAX);
  if (!asymCount.ok) return asymCount;

  // 逐内部网格点：解析度量/法向/曲率与中心差分独立复算、极小 H≡0、隐式图面、
  // z 周期与反射、三向对称、渐近方向法曲率为 0、两条正交直线
  let metricErr = 0, normalErr = 0, curvErr = 0, minimalErr = 0;
  let implicitErr = 0, periodErr = 0, symmetryErr = 0, asymCurvErr = 0, asymDiscErr = 0, straightErr = 0;
  let kMin = Infinity, kMax = -Infinity, hMin = Infinity, hMax = -Infinity;
  const uMax = Math.atanh(rho.val);
  const stepU = 2 * uMax / SCHERK2ND_CHECK_N;
  for (let i = 0; i < SCHERK2ND_CHECK_N; i++) {
    const u = -uMax + (i + 0.5) * stepU;
    const vLim = scherk2ndDomainV(u, rho.val) * 0.75;
    const stepV = 2 * vLim / SCHERK2ND_CHECK_N;
    for (let j = 0; j < SCHERK2ND_CHECK_N; j++) {
      const v = -vLim + (j + 0.5) * stepV;
      const fr = scherk2ndFrame(a.val, u, v);
      const fd = scherk2ndCurvatureFD(a.val, u, v);
      metricErr = Math.max(metricErr,
        Math.abs(fd.E - fr.E) / fr.E,
        Math.abs(fd.F - fr.F) / Math.max(1, Math.abs(fr.F)),
        Math.abs(fd.G - fr.G) / fr.G,
        Math.abs(fr.den - Math.pow(a.val, 4) * fr.C * fr.C * fr.c * fr.c / (fr.W * fr.W)) / fr.den);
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
      implicitErr = Math.max(implicitErr, scherk2ndImplicitResidual(a.val, ...fr.P));
      periodErr = Math.max(periodErr, scherk2ndPeriodResidual(a.val, u, v));
      symmetryErr = Math.max(symmetryErr, scherk2ndSymmetryResidual(a.val, u, v));
      const asym = scherk2ndAsymptoteResidual(a.val, u, v);
      asymCurvErr = Math.max(asymCurvErr, asym.curv);
      asymDiscErr = Math.max(asymDiscErr, asym.discErr);
      kMin = Math.min(kMin, fr.K);
      kMax = Math.max(kMax, fr.K);
      hMin = Math.min(hMin, fr.H);
      hMax = Math.max(hMax, fr.H);
    }
  }
  for (let i = 0; i <= 8; i++) {
    straightErr = Math.max(straightErr, scherk2ndStraightResidual(a.val, -uMax + 2 * uMax * i / 8));
  }

  // 全曲面总曲率 ∫∫K dA=−2π 与 ρ 截断闭式的两级中点法 + Richardson 外推
  const totalCurvLo = scherk2ndMidTotalCurvature(SCHERK2ND_QUAD_LO, 1);
  const totalCurvHi = scherk2ndMidTotalCurvature(SCHERK2ND_QUAD_HI, 1);
  const totalCurvature = 2 * totalCurvHi - totalCurvLo;
  const gaussBonnetErr = Math.abs(totalCurvature + TAU) / TAU;
  const truncCurv = scherk2ndMidTotalCurvature(SCHERK2ND_QUAD_HI, rho.val);
  const truncExact = scherk2ndTotalCurvatureExact(rho.val);
  const truncErr = Math.abs(truncCurv - truncExact) / TAU;
  const kClosedErr = Math.max(0, kMax); // K<0 处处成立 ⇒ kMax ≤ 0

  const checks = {
    metricErr, normalErr, curvErr, minimalErr, implicitErr, periodErr,
    symmetryErr, asymCurvErr, asymDiscErr, straightErr, kClosedErr,
    gaussBonnetErr, truncErr,
  };
  const limits = {
    curvErr: SCHERK2ND_CURV_TOL,
    minimalErr: SCHERK2ND_CURV_TOL,
    implicitErr: SCHERK2ND_IMPLICIT_TOL,
    gaussBonnetErr: SCHERK2ND_GB_TOL,
    truncErr: SCHERK2ND_GB_TOL,
  };
  for (const [key, val] of Object.entries(checks)) {
    const limit = limits[key] !== undefined ? limits[key] : SCHERK2ND_CHECK_EPS;
    if (!Number.isFinite(val) || val > limit) return { ok: false, error: `守恒校验失败：${key}=${val} 超出容差` };
  }

  return {
    ok: true, a: a.val, rho: rho.val, axis, center, mode,
    uLines: uLines.val, vLines: vLines.val, uSteps: uSteps.val, vSteps: vSteps.val,
    asymCount: asymCount.val, uMax,
    totalCurvature, totalCurvLo, totalCurvHi, truncCurv, truncExact,
    kMin, kMax, hMin, hMax, checks,
  };
}

export function resolveScherk2nd3D(cmd, state) {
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

  const geo = scherk2ndGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? SCHERK2ND_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < SCHERK2ND_VERTEX_SIZE_MIN || vertexSize > SCHERK2ND_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${SCHERK2ND_VERTEX_SIZE_MIN}~${SCHERK2ND_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? SCHERK2ND_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = cmd0.frameScale === undefined ? SCHERK2ND_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < SCHERK2ND_FRAME_SCALE_MIN || frameScale > SCHERK2ND_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${SCHERK2ND_FRAME_SCALE_MIN}~${SCHERK2ND_FRAME_SCALE_MAX}` };
  }
  const frameU = cmd0.frameU === undefined ? SCHERK2ND_FRAME_U_DEFAULT : num(cmd0.frameU);
  if (frameU === null || !Number.isFinite(frameU) || Math.abs(frameU) >= geo.uMax) {
    return { ok: false, error: `frameU 需为 (−${r4(geo.uMax)}, ${r4(geo.uMax)})` };
  }
  const frameV = cmd0.frameV === undefined ? SCHERK2ND_FRAME_V_DEFAULT : num(cmd0.frameV);
  const vLimFrame = scherk2ndDomainV(frameU, geo.rho);
  if (frameV === null || !Number.isFinite(frameV) || Math.abs(frameV) >= vLimFrame) {
    return { ok: false, error: `frameV 需为 (−${r4(vLimFrame)}, ${r4(vLimFrame)})` };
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

  const prefix = cmd0.id === undefined ? 'scherk2nd3d' : cmd0.id;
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

  const pal = SCHERK2ND_COLORS;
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
  const { a, rho, axis, center, uLines, vLines, uSteps, vSteps, asymCount, uMax } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const surf = (u, v) => r4Vec(W(...scherk2ndPoint(a, u, v)));

  // ρ 截断圆盘参数网：u=const 与 v=const 两族曲线（p²+q²≤ρ²）
  if (flags.asSurface) {
    for (let k = 0; k < uLines; k++) {
      const p0 = -rho + 2 * rho * (k + 0.5) / uLines;
      const u0 = Math.atanh(p0);
      const qLim = Math.sqrt(Math.max(0, rho * rho - p0 * p0));
      for (let j = 0; j < vSteps; j++) {
        const qA = -qLim + 2 * qLim * j / vSteps, qB = -qLim + 2 * qLim * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_mu_${k}_${j}`.slice(0, 64)),
          surf(u0, Math.atanh(qA)), surf(u0, Math.atanh(qB)), surfaceColor));
      }
    }
    for (let k = 0; k < vLines; k++) {
      const q0 = -rho + 2 * rho * (k + 0.5) / vLines;
      const v0 = Math.atanh(q0);
      const pLim = Math.sqrt(Math.max(0, rho * rho - q0 * q0));
      for (let i = 0; i < uSteps; i++) {
        const pA = -pLim + 2 * pLim * i / uSteps, pB = -pLim + 2 * pLim * (i + 1) / uSteps;
        items.push(mkLine(nextId(`${stem}_mv_${k}_${i}`.slice(0, 64)),
          surf(Math.atanh(pA), v0), surf(Math.atanh(pB), v0), surfaceColor));
      }
    }
  }

  // 高亮曲面内两条正交直线：u=0（y 轴方向）与 v=0（x 轴方向），z≡0
  if (flags.asStraight) {
    for (let j = 0; j < vSteps; j++) {
      const vA = -uMax + 2 * uMax * j / vSteps, vB = -uMax + 2 * uMax * (j + 1) / vSteps;
      items.push(mkLine(nextId(`${stem}_c0_${j}`.slice(0, 64)), surf(0, vA), surf(0, vB), sectionColor));
    }
    for (let i = 0; i < uSteps; i++) {
      const uA = -uMax + 2 * uMax * i / uSteps, uB = -uMax + 2 * uMax * (i + 1) / uSteps;
      items.push(mkLine(nextId(`${stem}_r0_${i}`.slice(0, 64)), surf(uA, 0), surf(uB, 0), straightColor));
    }
  }

  // 两族渐近线 RK4 积分：dv/du = (−1±W)c/(T C)，限制在 p²+q²≤ρ² 内
  if (flags.asAsymptotics) {
    const inDomain = (u, v) => {
      const pu = Math.tanh(u), qv = Math.tanh(v);
      return pu * pu + qv * qv <= rho * rho && !scherk2ndMetric(a, u, v).singular;
    };
    for (let k = 0; k < asymCount; k++) {
      const vSeedMag = 0.25 + 0.55 * k / Math.max(1, asymCount - 1);
      for (const usgn of [1, -1]) {
        const u0 = usgn * 0.55;
        for (const vsgn of [1, -1]) {
          const v0 = vsgn * vSeedMag;
          if (!inDomain(u0, v0) || scherk2ndAsymptoteSlope(a, u0, v0, 1) === null) continue;
          for (const fam of [1, -1]) {
            for (const dir of [1, -1]) {
              let u = u0, v = v0;
              const h = dir * SCHERK2ND_ASYM_STEP;
              let seg = 0;
              for (let step = 0; step < SCHERK2ND_ASYM_SEGS; step++) {
                const k1 = scherk2ndAsymptoteSlope(a, u, v, fam);
                if (k1 === null) break;
                const k2 = scherk2ndAsymptoteSlope(a, u + h / 2, v + (h * k1) / 2, fam);
                const k3 = scherk2ndAsymptoteSlope(a, u + h / 2, v + (h * k2) / 2, fam);
                const k4 = scherk2ndAsymptoteSlope(a, u + h, v + h * k3, fam);
                if (k2 === null || k3 === null || k4 === null) break;
                const uNext = u + h;
                const vNext = v + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
                if (!inDomain(uNext, vNext)) break;
                items.push(mkLine(nextId(`${stem}_as_${k}_${usgn > 0 ? 'p' : 'm'}_${vsgn > 0 ? 'p' : 'm'}_${fam > 0 ? 'p' : 'm'}_${dir > 0 ? 'p' : 'm'}_${seg++}`.slice(0, 64)),
                  surf(u, v), surf(uNext, vNext), asymColor));
                u = uNext;
                v = vNext;
              }
            }
          }
        }
      }
    }
  }

  // z 向 2πa 周期与 z=πa/2 反射对称示意线
  if (flags.asPlanes) {
    const fr0 = scherk2ndFrame(a, frameU, frameV);
    const P0 = fr0.P;
    const pPeriod = r4Vec(W(P0[0], P0[1], P0[2] + TAU * a));
    const pReflect = r4Vec(W(P0[0], P0[1], Math.PI * a - P0[2]));
    items.push(mkLine(nextId(`${stem}_pl_per`.slice(0, 64)), surf(frameU, frameV), pPeriod, planeColor));
    items.push(mkLine(nextId(`${stem}_pl_ref`.slice(0, 64)), surf(frameU, frameV), pReflect, planeColor));
    const zLo = -SCHERK2ND_PERIOD_HEIGHT * a, zHi = SCHERK2ND_PERIOD_HEIGHT * a;
    for (const [tag, x0, y0] of [['lp', uMax * a, 0], ['lm', -uMax * a, 0], ['up', 0, uMax * a], ['um', 0, -uMax * a]]) {
      items.push(mkLine(nextId(`${stem}_pl_${tag}`.slice(0, 64)),
        r4Vec(W(x0, y0, zLo)), r4Vec(W(x0, y0, zHi)), planeColor));
    }
  }

  // (frameU, frameV) 处正交化活动标架
  const fr = scherk2ndFrame(a, frameU, frameV);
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
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(u=${r4(frameU)},v=${r4(frameV)})：E=a²c²/W²，F=a²sinh u sinh v·C c/W²，G=a²C²/W²`, lift(frameBase, 1)));
    items.push(mkLabel(nextId(`${stem}_lst`.slice(0, 64)), `曲面内两正交直线 u=0 与 v=0：z=0，即 x 轴与 y 轴`, lift(surf(0, 0.5), 1)));
    items.push(mkLabel(nextId(`${stem}_las`.slice(0, 64)), `渐近方向 dv/du=(−1±W)c/(sinh u sinh v·C)，其中 W=√(1−sinh²u sinh²v)`, lift(surf(0.4, 0.3), 1)));
  }

  if (flags.asReadouts) {
    const base = r4Vec(W(uMax * a + 1.2, uMax * a + 0.8, SCHERK2ND_PERIOD_HEIGHT * a + 0.6));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `Scherk 第二曲面（极小曲面）sin(z/a)=sinh(x/a)sinh(y/a)，a=${r4(a)}、轴=${axis}、ρ=${r4(rho)}（p=tanh u,q=tanh v 圆盘）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rmin`), `极小 H≡0、K=−sech²u sech²v/a²<0、k₁=−k₂=sech u sech v/a；高斯映射 N=(−tanh v,−tanh u,√(1−tanh²u−tanh²v))`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rasym`), `渐近线 dv/du=(−1±W)cosh v/(sinh u sinh v·cosh u)，判别式 f²−eg=a²/W²>0；圆盘边界 |sinh u sinh v|→1 处 z 尖点`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rline`), `曲面含两条正交直线 x=0,z=0 与 y=0,z=0；z 向周期 2πa=${r4(TAU * a)}，且关于 z=πa/2 反射对称`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rgauss`), `全曲面总曲率 ∫∫K dA=−2π：256² 中点法=${r4(geo.totalCurvHi)}、128²=${r4(geo.totalCurvLo)}、Richardson=${r4(geo.totalCurvature)}；ρ 截断闭式=${r4(geo.truncExact)} 数值=${r4(geo.truncCurv)}；网格 K∈[${r4(geo.kMin)},${r4(geo.kMax)}]、H∈[${r4(geo.hMin)},${r4(geo.hMax)}]`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `度量/法向/差分曲率/极小/隐式/z 周期反射/三向对称/渐近 RK4/正交直线/总曲率逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, a: r4(a), rho: r4(rho), axis, center: r4Vec(center), mode: geo.mode,
      uLines, vLines, uSteps, vSteps, asymCount,
      frameU: r4(frameU), frameV: r4(frameV), frameScale: r4(frameScale),
      totalCurvature: r4(geo.totalCurvature), totalCurvHi: r4(geo.totalCurvHi), totalCurvLo: r4(geo.totalCurvLo),
      truncCurv: r4(geo.truncCurv), truncExact: r4(geo.truncExact),
      kMin: r4(geo.kMin), kMax: r4(geo.kMax), hMin: r4(geo.hMin), hMax: r4(geo.hMax),
      period: r4(TAU * a),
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
