/**
 * 立体画板「莫比乌斯带」（mobius3d · D106 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（莫比乌斯带 / Möbius strip，中线圆半径 R>0、半带宽 0<w< R，
 *   局部坐标 (a,b,w) 依轴映射到世界坐标，轴为 w）：
 *   参数 P(u,v) = ((R + v cos(u/2)) cos u, (R + v cos(u/2)) sin u, v sin(u/2))，
 *   u∈[0,2π]，v∈[−w,w]。记 ρ=R+v cos(u/2)、a=cos(u/2)、b=sin(u/2)，
 *   正交基 ê_r=(cos u,sin u,0)、ê_φ=(−sin u,cos u,0)、ẑ=(0,0,1)，
 *   P_v = a ê_r + b ẑ（单位向量），P_u = ρ ê_φ + (v/2)(−b ê_r + a ẑ)。
 *   第一基本形式 E=ρ²+v²/4、F=0、G=1（正交参数网），
 *   单位法向 N = (ρ b ê_r + (v/2) ê_φ − ρ a ẑ)/√E。
 *   二阶偏导 P_vv=0（关于 v 仿射 ⇒ u=const 为直母线，直纹面），
 *   P_uu = −(ρ+va/4) ê_r − v b ê_φ − (v b/4) ẑ、
 *   P_uv = −(b/2) ê_r + a ê_φ + (a/2) ẑ，
 *   第二基本形式 e = −b(ρ²+v²/2)/√E、f = −R/(2√E)、g = 0，
 *   故平均曲率 H = e/(2E) = −b(ρ²+v²/2)/(2E^{3/2})，
 *   高斯曲率 K = −f²/E = −R²/(4E²) < 0（处处负曲率、非可展直纹面）。
 *
 * 单侧性与单边界（原子校验核心）：
 *   - P(u+2π,−v) = P(u,v) 且 N(u+2π,−v) = −N(u,v)：绕中线一周回到同一点但法向反向；
 *   - 绕两周 P(u+4π,v)=P(u,v)、N(u+4π,v)=N(u,v) 完全复原（单侧曲面）；
 *   - 边界 v=+w 与 v=−w 在 u=0/2π 处交错相接：P(0,w)=P(2π,−w)、
 *     P(0,−w)=P(2π,w)，故只有一条闭合边界曲线（单边界分量）。
 *   边界长 L=2∫₀^{2π}√(E(u,w))du 与分段折线积分核对；
 *   面积 A=∫₀^{2π}∫_{−w}^{w}√E dv du，内层为二次根式有解析闭式
 *   （Δ=4A₂C−B²=R²），外层 1024 步 Simpson 与独立二维 Simpson 核对，
 *   且满足严格下界 A>4πRw（由 √E ≥ ρ=R+v cos(u/2) 得）。
 *
 * 与既有命令区别：torus3d（双侧闭曲面）、helicoid3d（双侧极小直纹面）、
 * catenoid3d（双侧旋转极小面）、revolve3d（一般旋转面）、torusknot3d（闭曲线）
 * 都不是单侧单边界曲面；mobius3d 专补「莫比乌斯带 / 单侧曲面 / 法向一周反向 /
 * 一条边界曲线 / 直母线 / 负高斯曲率 / 面积与边界长积分」考点。2D 莫比乌斯符号不认识。
 */

import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

/** 参数边界与默认 */
export const MOBIUS_R_DEFAULT = 2;
export const MOBIUS_R_MIN = 0.5;
export const MOBIUS_R_MAX = 10;
export const MOBIUS_W_DEFAULT = 0.6;
export const MOBIUS_W_MIN = 0.1;
export const MOBIUS_W_MAX = 5;
export const MOBIUS_W_RATIO_MAX = 0.9; // 须 w ≤ 0.9R，保证 ρ=R+v cos(u/2)>0 无自交
export const MOBIUS_ULINES_DEFAULT = 9;
export const MOBIUS_ULINES_MIN = 3;
export const MOBIUS_ULINES_MAX = 25;
export const MOBIUS_VLINES_DEFAULT = 7;
export const MOBIUS_VLINES_MIN = 3;
export const MOBIUS_VLINES_MAX = 21;
export const MOBIUS_USTEPS_DEFAULT = 24;
export const MOBIUS_USTEPS_MIN = 4;
export const MOBIUS_USTEPS_MAX = 64;
export const MOBIUS_VSTEPS_DEFAULT = 8;
export const MOBIUS_VSTEPS_MIN = 4;
export const MOBIUS_VSTEPS_MAX = 32;
export const MOBIUS_AREA_U_STEPS = 1024;
export const MOBIUS_AREA_CHECK_U = 256;
export const MOBIUS_AREA_CHECK_V = 64;
export const MOBIUS_BOUNDARY_STEPS = 2048;
export const MOBIUS_BOUNDARY_SEGS = 4096;
export const MOBIUS_DIFF_H = 1e-4;
export const MOBIUS_CHECK_U = 12;
export const MOBIUS_CHECK_V = 10;
export const MOBIUS_CHECK_EPS = 1e-6;
export const MOBIUS_CURV_TOL = 1e-5;
export const MOBIUS_MODE_DEFAULT = 'both';
export const MOBIUS_MODES = Object.freeze(['both', 'surface', 'edges']);
export const MOBIUS_AXES = Object.freeze(['x', 'y', 'z']);
export const MOBIUS_VERTEX_SIZE_DEFAULT = 0.09;
export const MOBIUS_VERTEX_SIZE_MIN = 0.01;
export const MOBIUS_VERTEX_SIZE_MAX = 1;
export const MOBIUS_LABEL_LIFT_DEFAULT = 0.15;
export const MOBIUS_COLORS = Object.freeze(['#38bdf8', '#f59e0b', '#e11d48', '#16a34a', '#7c3aed', '#64748b', '#222222']);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);

/** 局部坐标 (a,b,w) 依轴映射到世界坐标；中心为 center */
function localToWorld(axis, center, a, b, w) {
  if (axis === 'x') return [center[0] + w, center[1] + a, center[2] + b];
  if (axis === 'y') return [center[0] + b, center[1] + w, center[2] + a];
  return [center[0] + a, center[1] + b, center[2] + w];
}

/** 莫比乌斯带局部点 P(u,v) */
export function mobiusPoint(R, u, v) {
  const a = Math.cos(u / 2), b = Math.sin(u / 2);
  const rho = R + v * a;
  return [rho * Math.cos(u), rho * Math.sin(u), v * b];
}

/** 解析活动标架与第一/第二基本形式、H、K、面积密度 */
export function mobiusFrame(R, u, v) {
  const a = Math.cos(u / 2), b = Math.sin(u / 2);
  const cu = Math.cos(u), su = Math.sin(u);
  const er = [cu, su, 0], ep = [-su, cu, 0], ez = [0, 0, 1];
  const rho = R + v * a;
  const Pu = add3(mul3(ep, rho), mul3(add3(mul3(er, -(v / 2) * b), mul3(ez, (v / 2) * a)), 1));
  const Pv = add3(mul3(er, a), mul3(ez, b));
  const E = rho * rho + v * v / 4;
  const F = dot3(Pu, Pv);
  const G = dot3(Pv, Pv);
  const sqE = Math.sqrt(E);
  const N = add3(add3(mul3(er, rho * b / sqE), mul3(ep, v / (2 * sqE))), mul3(ez, -rho * a / sqE));
  const Puu = add3(add3(mul3(er, -(rho + v * a / 4)), mul3(ep, -v * b)), mul3(ez, -(v * b) / 4));
  const Puv = add3(add3(mul3(er, -b / 2), mul3(ep, a)), mul3(ez, a / 2));
  const Pvv = [0, 0, 0];
  const e = dot3(Puu, N), f = dot3(Puv, N), g = dot3(Pvv, N);
  const den = E * G - F * F;
  const H = (e * G - 2 * f * F + g * E) / (2 * den);
  const K = (e * g - f * f) / den;
  return { P: mobiusPoint(R, u, v), Pu, Pv, N, E, F, G, e, f, g, H, K, areaDensity: sqE, rho };
}

/** 固定步长中心差分独立复算第二基本形式与 H/K（不复用解析 e/f/g） */
export function mobiusCurvatureFD(R, u, v, h = MOBIUS_DIFF_H) {
  const P = mobiusPoint(R, u, v);
  const Pu = mul3(sub3(mobiusPoint(R, u + h, v), mobiusPoint(R, u - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(mobiusPoint(R, u, v + h), mobiusPoint(R, u, v - h)), 1 / (2 * h));
  const Puu = mul3(add3(sub3(mobiusPoint(R, u + h, v), mul3(P, 2)), mobiusPoint(R, u - h, v)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(mobiusPoint(R, u, v + h), mul3(P, 2)), mobiusPoint(R, u, v - h)), 1 / (h * h));
  const Puv = mul3(
    sub3(sub3(mobiusPoint(R, u + h, v + h), mobiusPoint(R, u + h, v - h)),
      sub3(mobiusPoint(R, u - h, v + h), mobiusPoint(R, u - h, v - h))),
    1 / (4 * h * h)
  );
  const nRaw = cross3(Pu, Pv);
  const N = mul3(nRaw, 1 / norm3(nRaw));
  const E = dot3(Pu, Pu), F = dot3(Pu, Pv), G = dot3(Pv, Pv);
  const e = dot3(Puu, N), f = dot3(Puv, N), g = dot3(Pvv, N);
  const den = E * G - F * F;
  return { e, f, g, H: (e * G - 2 * f * F + g * E) / (2 * den), K: (e * g - f * f) / den, E, F, G, N };
}

/** 单侧性原子校验：一周点位重合而法向反向、两周完全复原 */
export function mobiusSideCheck(R, u, v) {
  const fr = mobiusFrame(R, u, v);
  const p1 = mobiusPoint(R, u + TAU, -v);
  const p2 = mobiusPoint(R, u + 2 * TAU, v);
  const a2 = Math.cos((u + TAU) / 2), b2 = Math.sin((u + TAU) / 2);
  const cu = Math.cos(u), su = Math.sin(u);
  const er = [cu, su, 0], ep = [-su, cu, 0], ez = [0, 0, 1];
  const rho2 = R + (-v) * a2;
  const n1 = add3(add3(mul3(er, rho2 * b2 / fr.areaDensity), mul3(ep, (-v) / (2 * fr.areaDensity))),
    mul3(ez, -rho2 * a2 / fr.areaDensity));
  const fr2 = mobiusFrame(R, u + 2 * TAU, v);
  const pointErr = Math.max(norm3(sub3(p1, fr.P)), norm3(sub3(p2, fr.P))) / R;
  const normalErr = Math.max(norm3(add3(n1, fr.N)), norm3(sub3(fr2.N, fr.N)));
  return { pointErr, normalErr };
}

/** 复合 Simpson 一维积分（步数须为偶数） */
function simpson1(fn, lo, hi, steps) {
  const h = (hi - lo) / steps;
  let sum = fn(lo) + fn(hi);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * fn(lo + i * h);
  return sum * h / 3;
}

/** 内层面积解析闭式：∫_{−w}^{w}√(A₂v²+Bv+C) dv，A₂=cos²(u/2)+1/4、B=2R cos(u/2)、C=R²、Δ=R² */
export function mobiusInnerArea(R, u, w) {
  const a = Math.cos(u / 2);
  const A2 = a * a + 0.25;
  const B = 2 * R * a;
  const C = R * R;
  const disc = 4 * A2 * C - B * B; // ≡ R² > 0
  const F = (v) => {
    const Q = A2 * v * v + B * v + C;
    const sqQ = Math.sqrt(Q);
    return (2 * A2 * v + B) * sqQ / (4 * A2)
      + disc / (8 * A2 ** 1.5) * Math.log(2 * Math.sqrt(A2) * sqQ + 2 * A2 * v + B);
  };
  return F(w) - F(-w);
}

/** 解析面积：∫₀^{2π}（内层闭式）du，1024 步固定高精度 Simpson */
export function mobiusAnalyticArea(R, w, uSteps = MOBIUS_AREA_U_STEPS) {
  return simpson1((u) => mobiusInnerArea(R, u, w), 0, TAU, uSteps);
}

/** 独立二维 Simpson 面积核对（与用户网格密度解耦） */
export function mobiusSimpsonArea(R, w, uSteps = MOBIUS_AREA_CHECK_U, vSteps = MOBIUS_AREA_CHECK_V) {
  return simpson1(
    (u) => simpson1(
      (v) => Math.sqrt((R + v * Math.cos(u / 2)) ** 2 + v * v / 4),
      -w, w, vSteps
    ),
    0, TAU, uSteps
  );
}

/** 单条闭合边界长（两半 v=±w，各 u∈[0,2π]）的 Simpson 积分 */
export function mobiusBoundaryLength(R, w, steps = MOBIUS_BOUNDARY_STEPS) {
  const half = simpson1((u) => Math.sqrt((R + w * Math.cos(u / 2)) ** 2 + w * w / 4), 0, TAU, steps);
  return 2 * half;
}

/** 单条闭合边界的折线长（独立核对） */
export function mobiusBoundaryPolygonLength(R, w, segs = MOBIUS_BOUNDARY_SEGS) {
  const pts = [];
  for (const v0 of [w, -w]) {
    for (let i = 0; i < segs; i++) pts.push(mobiusPoint(R, TAU * i / segs, v0));
  }
  pts.push(mobiusPoint(R, 0, w));
  let sum = 0;
  for (let i = 0; i < pts.length - 1; i++) sum += norm3(sub3(pts[i + 1], pts[i]));
  return sum;
}

/**
 * 纯几何解：莫比乌斯带 mobius3d。
 * 返回 { ok, R, w, axis, center, mode, uLines, vLines, uSteps, vSteps,
 *        area, simpsonArea, boundaryLength, polygonLength, kMin, kMax, checks, ... }。
 */
export function mobiusGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !MOBIUS_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? MOBIUS_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !MOBIUS_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/edges' };

  const R = c0.R === undefined ? MOBIUS_R_DEFAULT : num(c0.R);
  if (R === null || !Number.isFinite(R) || R < MOBIUS_R_MIN || R > MOBIUS_R_MAX) {
    return { ok: false, error: `R 需为 ${MOBIUS_R_MIN}~${MOBIUS_R_MAX}` };
  }
  const w = c0.w === undefined ? MOBIUS_W_DEFAULT : num(c0.w);
  if (w === null || !Number.isFinite(w) || w < MOBIUS_W_MIN || w > MOBIUS_W_MAX || w > MOBIUS_W_RATIO_MAX * R) {
    return { ok: false, error: `w 需为 ${MOBIUS_W_MIN}~${MOBIUS_W_MAX} 且 ≤ ${MOBIUS_W_RATIO_MAX}R` };
  }

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const uLines = intParam('uLines', MOBIUS_ULINES_DEFAULT, MOBIUS_ULINES_MIN, MOBIUS_ULINES_MAX);
  if (!uLines.ok) return uLines;
  const vLines = intParam('vLines', MOBIUS_VLINES_DEFAULT, MOBIUS_VLINES_MIN, MOBIUS_VLINES_MAX);
  if (!vLines.ok) return vLines;
  const uSteps = intParam('uSteps', MOBIUS_USTEPS_DEFAULT, MOBIUS_USTEPS_MIN, MOBIUS_USTEPS_MAX);
  if (!uSteps.ok) return uSteps;
  const vSteps = intParam('vSteps', MOBIUS_VSTEPS_DEFAULT, MOBIUS_VSTEPS_MIN, MOBIUS_VSTEPS_MAX);
  if (!vSteps.ok) return vSteps;
  if (uSteps.val % 2 !== 0 || vSteps.val % 2 !== 0) return { ok: false, error: 'uSteps/vSteps 需为偶数（Simpson 积分）' };

  // 逐内部网格点：正交网、第一/第二基本形式、中心差分曲率、单侧性与直母线
  let orthErr = 0, metricErr = 0, normalErr = 0, curvErr = 0, sideErr = 0, rulingErr = 0;
  let eMin = Infinity, eMax = 0;
  for (let i = 0; i <= MOBIUS_CHECK_U; i++) {
    const u = 0.05 + (TAU - 0.1) * i / MOBIUS_CHECK_U;
    // 直母线：P(u,−w)、P(u,0)、P(u,w) 共线且长 2w
    const pm = mobiusPoint(R, u, -w), p0 = mobiusPoint(R, u, 0), pp = mobiusPoint(R, u, w);
    const mid = mul3(add3(pm, pp), 0.5);
    rulingErr = Math.max(rulingErr, norm3(sub3(p0, mid)) / R, Math.abs(norm3(sub3(pp, pm)) - 2 * w) / (2 * w));
    for (let j = 0; j <= MOBIUS_CHECK_V; j++) {
      const v = -w + 0.05 * w + (2 * w - 0.1 * w) * j / MOBIUS_CHECK_V;
      const fr = mobiusFrame(R, u, v);
      const fd = mobiusCurvatureFD(R, u, v);
      const sd = mobiusSideCheck(R, u, v);
      orthErr = Math.max(orthErr, Math.abs(fr.F) / Math.sqrt(fr.E * fr.G), Math.abs(fr.G - 1));
      metricErr = Math.max(metricErr, Math.abs(fr.E - (fr.rho * fr.rho + v * v / 4)) / fr.E,
        Math.abs(fd.E - fr.E) / fr.E, Math.abs(fd.F - fr.F), Math.abs(fd.G - fr.G));
      normalErr = Math.max(normalErr, Math.abs(norm3(fr.N) - 1), Math.abs(dot3(fr.N, fr.Pu)) / fr.areaDensity,
        Math.abs(dot3(fr.N, fr.Pv)));
      const den = fr.E * fr.G - fr.F * fr.F;
      const hAna = (fr.e * fr.G - 2 * fr.f * fr.F + fr.g * fr.E) / (2 * den);
      const kAna = -R * R / (4 * fr.E * fr.E);
      curvErr = Math.max(curvErr,
        Math.abs(fd.H - hAna), Math.abs(fr.H - hAna),
        Math.abs(fd.K - kAna) / Math.abs(kAna), Math.abs(fr.K - kAna) / Math.abs(kAna));
      sideErr = Math.max(sideErr, sd.pointErr, sd.normalErr);
      eMin = Math.min(eMin, fr.E);
      eMax = Math.max(eMax, fr.E);
    }
  }
  // 单条边界闭合：P(0,w)=P(2π,−w)、P(0,−w)=P(2π,w)
  const seamErr = Math.max(
    norm3(sub3(mobiusPoint(R, 0, w), mobiusPoint(R, TAU, -w))),
    norm3(sub3(mobiusPoint(R, 0, -w), mobiusPoint(R, TAU, w)))
  ) / R;
  sideErr = Math.max(sideErr, seamErr);

  // 面积与边界长：解析内积分 + 高精度 Simpson 与独立二维 Simpson / 折线积分核对
  const area = mobiusAnalyticArea(R, w);
  const simpsonArea = mobiusSimpsonArea(R, w, MOBIUS_AREA_CHECK_U, MOBIUS_AREA_CHECK_V);
  const areaErr = Math.abs(area - simpsonArea) / area;
  const lowerBound = 4 * Math.PI * R * w;
  const boundErr = area > lowerBound ? 0 : (lowerBound - area) / lowerBound;
  const boundaryLength = mobiusBoundaryLength(R, w);
  const polygonLength = mobiusBoundaryPolygonLength(R, w);
  const boundaryErr = Math.abs(boundaryLength - polygonLength) / boundaryLength;
  const kMin = -R * R / (4 * eMin * eMin);
  const kMax = -R * R / (4 * eMax * eMax);

  const checks = { orthErr, metricErr, normalErr, curvErr, sideErr, rulingErr, areaErr, boundErr, boundaryErr };
  for (const [key, val] of Object.entries(checks)) {
    const limit = key === 'curvErr' ? MOBIUS_CURV_TOL : MOBIUS_CHECK_EPS;
    if (val > limit) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, R, w, axis, center, mode,
    uLines: uLines.val, vLines: vLines.val, uSteps: uSteps.val, vSteps: vSteps.val,
    width: 2 * w, centerlineLength: TAU * R, lowerBound,
    area, simpsonArea, boundaryLength, polygonLength, kMin, kMax, checks,
  };
}

export function resolveMobius3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['surfaceColor', 'rulingColor', 'edgeColor', 'axisColor', 'frameColor', 'pointColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = mobiusGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = c.vertexSize === undefined ? MOBIUS_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < MOBIUS_VERTEX_SIZE_MIN || vertexSize > MOBIUS_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${MOBIUS_VERTEX_SIZE_MIN}~${MOBIUS_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? MOBIUS_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = c.frameScale === undefined ? 0.6 : num(c.frameScale);
  if (frameScale === null || frameScale < 0.1 || frameScale > 3) {
    return { ok: false, error: 'frameScale 需为 0.1~3' };
  }
  const frameU = c.frameU === undefined ? Math.PI : num(c.frameU);
  if (frameU === null || !Number.isFinite(frameU) || frameU < 0 || frameU > TAU) {
    return { ok: false, error: `frameU 需为 0~2π（0~${r4(TAU)}）` };
  }
  const frameV = c.frameV === undefined ? 0 : num(c.frameV);
  if (frameV === null || !Number.isFinite(frameV) || frameV < -geo.w || frameV > geo.w) {
    return { ok: false, error: `frameV 需为 −w~w（−${r4(geo.w)}~${r4(geo.w)}）` };
  }

  const modeDefaults = {
    asSurface: geo.mode !== 'edges',
    asRulings: geo.mode !== 'edges',
    asEdges: geo.mode !== 'surface',
    asCenterline: geo.mode !== 'surface',
    asAxis: true,
    asFrame: geo.mode === 'both',
    asPoints: geo.mode !== 'surface',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (c[f] === undefined) { flags[f] = def; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'mobius3d' : c.id;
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

  const pal = MOBIUS_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const surfaceColor = color(c.surfaceColor !== undefined ? c.surfaceColor : colors[0], pal[0]);
  const rulingColor = color(c.rulingColor !== undefined ? c.rulingColor : colors[1], pal[1]);
  const edgeColor = color(c.edgeColor !== undefined ? c.edgeColor : colors[2], pal[2]);
  const axisColor = color(c.axisColor !== undefined ? c.axisColor : colors[3], pal[3]);
  const frameColor = color(c.frameColor !== undefined ? c.frameColor : colors[4], pal[4]);
  const pointColor = color(c.pointColor !== undefined ? c.pointColor : colors[5], pal[5]);
  const labelColor = color(c.labelColor !== undefined ? c.labelColor : colors[6], DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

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
  const { R, w, axis, center, uLines, vLines, uSteps, vSteps } = geo;
  const W = (aa, bb, ww) => localToWorld(axis, center, aa, bb, ww);
  const surf = (u, v) => r4Vec(W(...mobiusPoint(R, u, v)));

  // 正交参数网曲面：v=const 纵向线与 u=const 直母线（P 关于 v 仿射 ⇒ 直线段）
  if (flags.asSurface) {
    for (let j = 0; j < vLines; j++) {
      const v = -w + 2 * w * (j + 1) / (vLines + 1);
      for (let i = 0; i < uSteps; i++) {
        const u1 = TAU * i / uSteps, u2 = TAU * (i + 1) / uSteps;
        items.push(mkLine(nextId(`${stem}_vl_${j}_${i}`.slice(0, 64)), surf(u1, v), surf(u2, v), surfaceColor));
      }
    }
    for (let i = 0; i < uLines; i++) {
      const u = TAU * i / uLines;
      for (let j = 0; j < vSteps; j++) {
        const v1 = -w + 2 * w * j / vSteps, v2 = -w + 2 * w * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_ul_${i}_${j}`.slice(0, 64)), surf(u, v1), surf(u, v2), surfaceColor));
      }
    }
  }

  // 5 条高亮直母线（长 2w，中点在中心圆上）
  if (flags.asRulings) {
    for (let k = 0; k < 5; k++) {
      const u = TAU * k / 5;
      items.push(mkLine(nextId(`${stem}_rul_${k}`.slice(0, 64)), surf(u, -w), surf(u, w), rulingColor));
    }
  }

  // 单条闭合边界：v=+w 与 v=−w 两半在 u=0/2π 交错相接
  if (flags.asEdges) {
    for (const [tag, v0] of [['p', w], ['n', -w]]) {
      for (let i = 0; i < uSteps; i++) {
        const u1 = TAU * i / uSteps, u2 = TAU * (i + 1) / uSteps;
        items.push(mkLine(nextId(`${stem}_edge_${tag}_${i}`.slice(0, 64)), surf(u1, v0), surf(u2, v0), edgeColor));
      }
    }
  }

  // 中线圆 v=0（半径 R）与中心轴
  if (flags.asCenterline) {
    for (let i = 0; i < uSteps; i++) {
      const u1 = TAU * i / uSteps, u2 = TAU * (i + 1) / uSteps;
      items.push(mkLine(nextId(`${stem}_cl_${i}`.slice(0, 64)), surf(u1, 0), surf(u2, 0), axisColor));
    }
  }
  if (flags.asAxis) {
    const half = R + 1;
    items.push(mkLine(nextId(`${stem}_wn`.slice(0, 64)), r4Vec(W(0, 0, -half)), r4Vec(W(0, 0, half)), axisColor));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
  }

  // (frameU, frameV) 处正交活动标架：ê_u、ê_v、N 两两正交
  const fr = mobiusFrame(R, frameU, frameV);
  const frameBase = r4Vec(W(fr.P[0], fr.P[1], fr.P[2]));
  if (flags.asFrame) {
    for (const [tag, dir] of [['u', fr.Pu], ['v', fr.Pv], ['n', fr.N]]) {
      const unit = mul3(dir, 1 / norm3(dir));
      const tip = r4Vec(W(fr.P[0] + frameScale * unit[0], fr.P[1] + frameScale * unit[1], fr.P[2] + frameScale * unit[2]));
      items.push(mkLine(nextId(`${stem}_f${tag}`.slice(0, 64)), frameBase, tip, frameColor));
    }
  }

  // 特征点：接缝同点 A=P(0,w)=P(2π,−w)、B=P(0,−w)=P(2π,w)、标架基点、中线对应点
  const featurePts = [
    { tag: 'F', pos: r4Vec(W(fr.P[0], fr.P[1], fr.P[2])) },
    { tag: 'A', pos: surf(0, w) },
    { tag: 'B', pos: surf(0, -w) },
    { tag: 'C', pos: surf(frameU, 0) },
  ];
  if (flags.asPoints) {
    for (const fp of featurePts) {
      items.push(mkPoint(nextId(`${stem}_${fp.tag}`.slice(0, 64)), fp.pos, pointColor, vertexSize));
    }
  }

  // 标注
  const lift = (q0, n) => {
    const q = q0.slice();
    q[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
    return r4Vec(q);
  };
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lA`.slice(0, 64)), `接缝同点 A=P(0,w)=P(2π,−w)，法向反向`, lift(featurePts[1].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lB`.slice(0, 64)), `接缝同点 B=P(0,−w)=P(2π,w)，边界仅一条闭合曲线`, lift(featurePts[2].pos, -1)));
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(u=${r4(frameU)},v=${r4(frameV)})`, lift(featurePts[0].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lC`.slice(0, 64)), `中线圆半径 R=${r4(R)}，直母线长 2w=${r4(geo.width)}`, lift(featurePts[3].pos, -1)));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = r4Vec(W(R + w + 0.8, 0, w + 0.8));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `莫比乌斯带 P(u,v)=((R+v cos(u/2))cos u,(R+v cos(u/2))sin u,v sin(u/2))（R=${r4(R)}、w=${r4(w)}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rmetric`), `E=ρ²+v²/4=(${r4(fr.rho)})²+v²/4、F=0、G=1（正交参数网），P_vv=0 直纹面`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rcurv`), `e=−b(ρ²+v²/2)/√E、f=−R/(2√E)、g=0，H=−b(ρ²+v²/2)/(2E^{3/2})、K=−R²/(4E²)<0∈[${r4(geo.kMin)},${r4(geo.kMax)}]`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rside`), `单侧单边界：N(u+2π,−v)=−N(u,v)，绕两周复原；边界 P(0,w)=P(2π,−w)`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rlength`), `中线周长 2πR=${r4(geo.centerlineLength)}、带宽 2w=${r4(geo.width)}、边界长 L=${r4(geo.boundaryLength)}（折线=${r4(geo.polygonLength)}）`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `面积 A=${r4(geo.area)}（二维 Simpson=${r4(geo.simpsonArea)}，严格下界 4πRw=${r4(geo.lowerBound)}）`, at(5)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `正交/度量/差分曲率/单侧性/直母线/边界闭合/面积/边界长逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(6)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, R: r4(R), w: r4(w), axis, center: r4Vec(center), mode: geo.mode,
      uLines, vLines, uSteps, vSteps, frameU: r4(frameU), frameV: r4(frameV), frameScale: r4(frameScale),
      width: r4(geo.width), centerlineLength: r4(geo.centerlineLength), lowerBound: r4(geo.lowerBound),
      area: r4(geo.area), simpsonArea: r4(geo.simpsonArea), boundaryLength: r4(geo.boundaryLength),
      polygonLength: r4(geo.polygonLength), kMin: r4(geo.kMin), kMax: r4(geo.kMax),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      surfaceColor, rulingColor, edgeColor, axisColor, frameColor, pointColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
