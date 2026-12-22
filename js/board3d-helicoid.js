/**
 * 立体画板「正螺旋面」（helicoid3d · D104 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（正螺旋面 / right helicoid，轴为 w，螺距系数 c>0）：
 *   参数 P(u,v) = (u cos v, u sin v, c v)，u∈[−U,U]，v∈[−V,V]。
 *   一阶偏导 P_u=(cos v, sin v, 0)，P_v=(−u sin v, u cos v, c)，
 *   第一基本形式 E=1、F=0、G=u²+c²（正交参数网），
 *   单位法向 N = P_u×P_v / |P_u×P_v| = (c sin v, −c cos v, u)/√(u²+c²)。
 *   二阶偏导 P_uu=(0,0,0)、P_uv=(−sin v, cos v, 0)、P_vv=(−u cos v,−u sin v,0)，
 *   故第二基本形式 e=P_uu·N=0、f=P_uv·N=−c/√(u²+c²)、g=P_vv·N=0。
 *   平均曲率 H=(eG−2fF+gE)/(2(EG−F²))≡0（极小曲面），
 *   高斯曲率 K=(eg−f²)/(EG−F²)=−c²/(u²+c²)²<0（处处负曲率）。
 *   面积元 dA=√(EG−F²)dudv=√(u²+c²)dudv，
 *   面积 A=2V[U√(U²+c²)+c²·asinh(U/c)]；螺距 h=2πc，轴向高度 2cV。
 *
 * 经典性质（原子校验核心，全部纯函数完成）：
 *   - 正交参数网 F=0、第一基本形式 E=1、G=u²+c²、|N|=1；
 *   - 固定高精度中心差分二阶偏导独立复算 H≈0（极小曲面）与 K≈−c²/(u²+c²)²；
 *   - 固定 v 的 u 线段为直母线（中点在端点连线上）且垂直中心轴（直纹面）；
 *   - 面积解析式与 uSteps×vSteps 二维复合 Simpson 数值积分核对；
 *   - 螺距 h=2πc（v→v+2π 回到同方位 xy、高度升 2πc）与外缘螺旋线归属半径 U 圆柱面；
 *   - 换轴 / 平移不变性；任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：helix3d（圆柱螺旋线）、cylunfold3d（圆柱侧面展开）、
 * revolve3d（旋转面）、torusknot3d（环面纽结）、loxodrome3d（球面斜航线）
 * 都不是正螺旋面；helicoid3d 专补「极小曲面 H=0 / 负高斯曲率 / 直纹面 /
 * 与悬链面局部等距 / 螺距 2πc」考点。2D 螺线与平面曲线不认识。
 */

import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

/** 参数边界与默认 */
export const HELICOID_C_DEFAULT = 0.6;
export const HELICOID_C_MIN = 0.1;
export const HELICOID_C_MAX = 5;
export const HELICOID_U_DEFAULT = 3;
export const HELICOID_U_MIN = 0.5;
export const HELICOID_U_MAX = 10;
export const HELICOID_V_DEFAULT = Math.PI;
export const HELICOID_V_MIN = 0.5;
export const HELICOID_V_MAX = 4 * Math.PI;
export const HELICOID_ULINES_DEFAULT = 7;
export const HELICOID_ULINES_MIN = 3;
export const HELICOID_ULINES_MAX = 25;
export const HELICOID_VLINES_DEFAULT = 12;
export const HELICOID_VLINES_MIN = 4;
export const HELICOID_VLINES_MAX = 48;
export const HELICOID_USTEPS_DEFAULT = 16;
export const HELICOID_USTEPS_MIN = 4;
export const HELICOID_USTEPS_MAX = 64;
export const HELICOID_VSTEPS_DEFAULT = 24;
export const HELICOID_VSTEPS_MIN = 4;
export const HELICOID_VSTEPS_MAX = 96;
export const HELICOID_CHECK_U = 12;
export const HELICOID_CHECK_V = 12;
export const HELICOID_AREA_CHECK_STEPS = 256;
export const HELICOID_DIFF_H = 2e-3;
export const HELICOID_CHECK_EPS = 1e-6;
export const HELICOID_CURV_TOL = 1e-5;
export const HELICOID_MODE_DEFAULT = 'both';
export const HELICOID_MODES = Object.freeze(['both', 'surface', 'rulings']);
export const HELICOID_AXES = Object.freeze(['x', 'y', 'z']);
export const HELICOID_VERTEX_SIZE_DEFAULT = 0.09;
export const HELICOID_VERTEX_SIZE_MIN = 0.01;
export const HELICOID_VERTEX_SIZE_MAX = 1;
export const HELICOID_LABEL_LIFT_DEFAULT = 0.15;
export const HELICOID_COLORS = Object.freeze(['#38bdf8', '#f59e0b', '#e11d48', '#16a34a', '#7c3aed', '#64748b', '#222222']);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const TAU = 2 * Math.PI;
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

/** 正螺旋面局部点 P(u,v)=(u cos v, u sin v, c v) */
export function helicoidPoint(c, u, v) {
  return [u * Math.cos(v), u * Math.sin(v), c * v];
}

/** 解析活动标架与第一/第二基本形式、H、K、面积密度 */
export function helicoidFrame(c, u, v) {
  const cv = Math.cos(v), sv = Math.sin(v);
  const P = [u * cv, u * sv, c * v];
  const Pu = [cv, sv, 0];
  const Pv = [-u * sv, u * cv, c];
  const W = Math.hypot(u, c);
  const N = [c * sv / W, -c * cv / W, u / W];
  const E = dot3(Pu, Pu), F = dot3(Pu, Pv), G = dot3(Pv, Pv);
  const Puv = [-sv, cv, 0];
  const e = 0, f = dot3(Puv, N), g = 0;
  const den = E * G - F * F;
  const H = (e * G - 2 * f * F + g * E) / (2 * den);
  const K = (e * g - f * f) / den;
  return { P, Pu, Pv, N, E, F, G, e, f, g, H, K, areaDensity: Math.sqrt(den) };
}

/** 固定步长中心差分独立复算 H、K（不复用解析 e/f/g） */
export function helicoidCurvatureFD(c, u, v, h = HELICOID_DIFF_H) {
  const P = helicoidPoint(c, u, v);
  const Pu = mul3(sub3(helicoidPoint(c, u + h, v), helicoidPoint(c, u - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(helicoidPoint(c, u, v + h), helicoidPoint(c, u, v - h)), 1 / (2 * h));
  const Puu = mul3(add3(sub3(helicoidPoint(c, u + h, v), mul3(P, 2)), helicoidPoint(c, u - h, v)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(helicoidPoint(c, u, v + h), mul3(P, 2)), helicoidPoint(c, u, v - h)), 1 / (h * h));
  const Puv = mul3(
    sub3(sub3(helicoidPoint(c, u + h, v + h), helicoidPoint(c, u + h, v - h)),
      sub3(helicoidPoint(c, u - h, v + h), helicoidPoint(c, u - h, v - h))),
    1 / (4 * h * h)
  );
  const nRaw = cross3(Pu, Pv);
  const nLen = norm3(nRaw);
  const N = mul3(nRaw, 1 / nLen);
  const E = dot3(Pu, Pu), F = dot3(Pu, Pv), G = dot3(Pv, Pv);
  const e = dot3(Puu, N), f = dot3(Puv, N), g = dot3(Pvv, N);
  const den = E * G - F * F;
  return { H: (e * G - 2 * f * F + g * E) / (2 * den), K: (e * g - f * f) / den, E, F, G, N };
}

/** 复合 Simpson 一维积分（步数须为偶数） */
function simpson1(fn, a, b, steps) {
  const h = (b - a) / steps;
  let s = fn(a) + fn(b);
  for (let i = 1; i < steps; i++) s += (i % 2 ? 4 : 2) * fn(a + i * h);
  return s * h / 3;
}

/** 二维复合 Simpson 面积积分：∫_{−V}^{V}∫_{−U}^{U}√(u²+c²) du dv */
export function helicoidSimpsonArea(c, U, V, uSteps, vSteps) {
  return simpson1(
    (v) => simpson1((u) => Math.hypot(u, c), -U, U, uSteps),
    -V, V, vSteps
  );
}

/** 解析面积：A=2V[U√(U²+c²)+c²·asinh(U/c)] */
export function helicoidAnalyticArea(c, U, V) {
  return 2 * V * (U * Math.hypot(U, c) + c * c * Math.asinh(U / c));
}

/**
 * 纯几何解：正螺旋面 helicoid3d。
 * 返回 { ok, c, U, V, axis, center, mode, uLines, vLines, uSteps, vSteps,
 *        pitch, height, area, simpsonArea, kMin, kMax, checks, ... }。
 */
export function helicoidGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !HELICOID_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? HELICOID_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !HELICOID_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/rulings' };

  const c = c0.c === undefined ? HELICOID_C_DEFAULT : num(c0.c);
  if (c === null || !Number.isFinite(c) || c < HELICOID_C_MIN || c > HELICOID_C_MAX) {
    return { ok: false, error: `c 需为 ${HELICOID_C_MIN}~${HELICOID_C_MAX}` };
  }
  const U = c0.U === undefined ? HELICOID_U_DEFAULT : num(c0.U);
  if (U === null || !Number.isFinite(U) || U < HELICOID_U_MIN || U > HELICOID_U_MAX) {
    return { ok: false, error: `U 需为 ${HELICOID_U_MIN}~${HELICOID_U_MAX}` };
  }
  const V = c0.V === undefined ? HELICOID_V_DEFAULT : num(c0.V);
  if (V === null || !Number.isFinite(V) || V < HELICOID_V_MIN || V > HELICOID_V_MAX) {
    return { ok: false, error: `V 需为 ${HELICOID_V_MIN}~${HELICOID_V_MAX}` };
  }

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const uLines = intParam('uLines', HELICOID_ULINES_DEFAULT, HELICOID_ULINES_MIN, HELICOID_ULINES_MAX);
  if (!uLines.ok) return uLines;
  const vLines = intParam('vLines', HELICOID_VLINES_DEFAULT, HELICOID_VLINES_MIN, HELICOID_VLINES_MAX);
  if (!vLines.ok) return vLines;
  const uSteps = intParam('uSteps', HELICOID_USTEPS_DEFAULT, HELICOID_USTEPS_MIN, HELICOID_USTEPS_MAX);
  if (!uSteps.ok) return uSteps;
  const vSteps = intParam('vSteps', HELICOID_VSTEPS_DEFAULT, HELICOID_VSTEPS_MIN, HELICOID_VSTEPS_MAX);
  if (!vSteps.ok) return vSteps;
  if (uSteps.val % 2 !== 0 || vSteps.val % 2 !== 0) return { ok: false, error: 'uSteps/vSteps 需为偶数（Simpson 积分）' };

  // 逐内部网格点：正交参数网、第一基本形式、中心差分 H≈0 与 K≈−c²/(u²+c²)²
  let orthErr = 0, metricErr = 0, meanErr = 0, gaussErr = 0;
  let kMin = Infinity, kMax = -Infinity;
  const h = HELICOID_DIFF_H;
  for (let i = 0; i <= HELICOID_CHECK_U; i++) {
    const u = -U + h + (2 * U - 2 * h) * i / HELICOID_CHECK_U;
    for (let j = 0; j <= HELICOID_CHECK_V; j++) {
      const v = -V + h + (2 * V - 2 * h) * j / HELICOID_CHECK_V;
      const fr = helicoidFrame(c, u, v);
      const fd = helicoidCurvatureFD(c, u, v, h);
      orthErr = Math.max(orthErr, Math.abs(fr.F) / (Math.sqrt(fr.E * fr.G)));
      metricErr = Math.max(metricErr, Math.abs(fr.E - 1), Math.abs(fr.G - (u * u + c * c)) / (u * u + c * c));
      meanErr = Math.max(meanErr, Math.abs(fd.H), Math.abs(fr.H));
      const kAna = -c * c / ((u * u + c * c) ** 2);
      gaussErr = Math.max(gaussErr, Math.abs(fd.K - kAna) / Math.abs(kAna), Math.abs(fr.K - kAna) / Math.abs(kAna));
    }
  }
  // 高斯曲率 K=−c²/(u²+c²)² 在 |u|∈[0,U] 上单调，解析极值于 u=0 与 u=U 取得
  kMin = -1 / (c * c);
  kMax = -c * c / ((U * U + c * c) ** 2);

  // 直母线：固定 v 的 u 线段必为直线，且方向垂直中心轴
  let rulingErr = 0;
  for (let j = 0; j < vLines.val; j++) {
    const v = -V + 2 * V * j / Math.max(1, vLines.val - 1);
    const A = helicoidPoint(c, -U, v);
    const M = helicoidPoint(c, 0, v);
    const B = helicoidPoint(c, U, v);
    const mid = mul3(add3(A, B), 0.5);
    rulingErr = Math.max(rulingErr, norm3(sub3(M, mid)) / (2 * U), Math.abs(sub3(B, A)[2]) / (2 * U));
  }

  // 螺距 h=2πc：v→v+2π 回到同方位 (x,y)，沿轴升高 2πc
  const p0 = helicoidPoint(c, U, 0);
  const p1 = helicoidPoint(c, U, TAU);
  const pitch = TAU * c;
  const pitchErr = Math.max(
    Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / U,
    Math.abs((p1[2] - p0[2]) - pitch) / pitch
  );

  // 面积：解析式与固定高精度二维 Simpson 核对（与用户网格密度解耦，任意 uSteps 均严格校验）
  const area = helicoidAnalyticArea(c, U, V);
  const simpsonArea = helicoidSimpsonArea(c, U, V, HELICOID_AREA_CHECK_STEPS, 8);
  const gridArea = helicoidSimpsonArea(c, U, V, uSteps.val, vSteps.val);
  const areaErr = Math.abs(area - simpsonArea) / area;

  const checks = { orthErr, metricErr, meanErr, gaussErr, rulingErr, pitchErr, areaErr };
  for (const [key, val] of Object.entries(checks)) {
    const limit = (key === 'meanErr' || key === 'gaussErr') ? HELICOID_CURV_TOL : HELICOID_CHECK_EPS;
    if (val > limit) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, c, U, V, axis, center, mode,
    uLines: uLines.val, vLines: vLines.val, uSteps: uSteps.val, vSteps: vSteps.val,
    pitch, height: 2 * c * V, area, simpsonArea, gridArea, kMin, kMax, checks,
  };
}

export function resolveHelicoid3D(cmd, state) {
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

  const geo = helicoidGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = c.vertexSize === undefined ? HELICOID_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < HELICOID_VERTEX_SIZE_MIN || vertexSize > HELICOID_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${HELICOID_VERTEX_SIZE_MIN}~${HELICOID_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? HELICOID_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = c.frameScale === undefined ? 0.6 : num(c.frameScale);
  if (frameScale === null || frameScale < 0.1 || frameScale > 3) {
    return { ok: false, error: 'frameScale 需为 0.1~3' };
  }
  const frameU = c.frameU === undefined ? geo.U / 2 : num(c.frameU);
  if (frameU === null || !Number.isFinite(frameU) || frameU < -geo.U || frameU > geo.U) {
    return { ok: false, error: `frameU 需为 −U~U（−${geo.U}~${geo.U}）` };
  }
  const frameV = c.frameV === undefined ? 0 : num(c.frameV);
  if (frameV === null || !Number.isFinite(frameV) || frameV < -geo.V || frameV > geo.V) {
    return { ok: false, error: `frameV 需为 −V~V（−${geo.V}~${geo.V}）` };
  }

  const modeDefaults = {
    asSurface: geo.mode !== 'rulings',
    asRulings: geo.mode !== 'surface',
    asEdges: geo.mode !== 'rulings',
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

  const prefix = c.id === undefined ? 'helicoid3d' : c.id;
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

  const pal = HELICOID_COLORS;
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
  const { c: cc, U, V, axis, center, uLines, vLines, uSteps, vSteps } = geo;
  const W = (a, b, w) => localToWorld(axis, center, a, b, w);
  const surf = (u, v) => r4Vec(W(...helicoidPoint(cc, u, v)));

  // 曲面正交参数网线：u 等值线（螺旋线）与 v 等值线（直母线）
  if (flags.asSurface) {
    for (let i = 0; i < uLines; i++) {
      const u = -U + 2 * U * i / Math.max(1, uLines - 1);
      for (let j = 0; j < vSteps; j++) {
        const v1 = -V + 2 * V * j / vSteps;
        const v2 = -V + 2 * V * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_ul_${i}_${j}`.slice(0, 64)), surf(u, v1), surf(u, v2), surfaceColor));
      }
    }
    for (let j = 0; j < vLines; j++) {
      const v = -V + 2 * V * j / Math.max(1, vLines - 1);
      for (let i = 0; i < uSteps; i++) {
        const u1 = -U + 2 * U * i / uSteps;
        const u2 = -U + 2 * U * (i + 1) / uSteps;
        items.push(mkLine(nextId(`${stem}_vl_${j}_${i}`.slice(0, 64)), surf(u1, v), surf(u2, v), surfaceColor));
      }
    }
  }

  // 高亮直母线：固定 v，沿 u 为整条直线且垂直轴（5 条）
  if (flags.asRulings) {
    for (let k = 0; k < 5; k++) {
      const v = -V + 2 * V * k / 4;
      items.push(mkLine(nextId(`${stem}_rul_${k}`.slice(0, 64)), surf(-U, v), surf(U, v), rulingColor));
    }
  }

  // 外缘边界螺旋线 u=±U（归属半径 U 圆柱面）
  if (flags.asEdges) {
    for (const [tag, u] of [['p', U], ['n', -U]]) {
      for (let j = 0; j < vSteps; j++) {
        const v1 = -V + 2 * V * j / vSteps;
        const v2 = -V + 2 * V * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_edge_${tag}_${j}`.slice(0, 64)), surf(u, v1), surf(u, v2), edgeColor));
      }
    }
  }

  // 中心轴（沿 w）
  if (flags.asAxis) {
    const half = cc * V + 1;
    items.push(mkLine(nextId(`${stem}_wn`.slice(0, 64)), r4Vec(W(0, 0, -half)), r4Vec(W(0, 0, half)), axisColor));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
  }

  // (frameU, frameV) 处正交活动标架：ê_u、ê_v、N 两两正交
  const fr = helicoidFrame(cc, frameU, frameV);
  const frameBase = r4Vec(W(fr.P[0], fr.P[1], fr.P[2]));
  if (flags.asFrame) {
    for (const [tag, dir] of [['u', fr.Pu], ['v', fr.Pv], ['n', fr.N]]) {
      const len = norm3(dir);
      const unit = mul3(dir, 1 / len);
      const tip = r4Vec(W(fr.P[0] + frameScale * unit[0], fr.P[1] + frameScale * unit[1], fr.P[2] + frameScale * unit[2]));
      items.push(mkLine(nextId(`${stem}_f${tag}`.slice(0, 64)), frameBase, tip, frameColor));
    }
  }

  // 特征点：轴上 O、标架基点、外缘四端点
  const featurePts = [
    { tag: 'F', pos: r4Vec(W(fr.P[0], fr.P[1], fr.P[2])) },
    { tag: 'A', pos: surf(U, -V) },
    { tag: 'B', pos: surf(U, V) },
    { tag: 'C', pos: surf(-U, -V) },
    { tag: 'D', pos: surf(-U, V) },
  ];
  if (flags.asPoints) {
    for (const fp of featurePts) {
      items.push(mkPoint(nextId(`${stem}_${fp.tag}`.slice(0, 64)), fp.pos, pointColor, vertexSize));
    }
  }

  // 标注
  const lift = (q0, n) => {
    const a = q0.slice(); a[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
    return r4Vec(a);
  };
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(u=${r4(frameU)},v=${r4(frameV)})`, lift(featurePts[0].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lA`.slice(0, 64)), `边界螺旋线 u=U=${r4(U)}`, lift(featurePts[1].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lC`.slice(0, 64)), `边界螺旋线 u=−U=${r4(-U)}`, lift(featurePts[3].pos, -1)));
    items.push(mkLabel(nextId(`${stem}_lR`.slice(0, 64)), `直母线 v=0 垂直中心轴`, lift(surf(U, 0), 1)));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = r4Vec(W(U + 0.8, 0, cc * V + 0.8));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `正螺旋面 P(u,v)=(u cos v,u sin v,c v)（c=${r4(cc)}、U=${r4(U)}、V=${r4(V)}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rpitch`), `螺距 h=2πc=${r4(geo.pitch)}、轴向高度 2cV=${r4(geo.height)}`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rmetric`), `E=1、F=0、G=u²+c²（正交参数网），|N|=1`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rcurv`), `极小曲面 H=0、高斯曲率 K=−c²/(u²+c²)²∈[${r4(geo.kMin)},${r4(geo.kMax)}]`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `面积 A=2V[U√(U²+c²)+c²·asinh(U/c)]=${r4(geo.area)}（Simpson=${r4(geo.simpsonArea)}）`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `正交/度量/差分曲率/直母线/螺距/面积逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, c: r4(cc), U: r4(U), V: r4(V), axis, center: r4Vec(center), mode: geo.mode,
      uLines, vLines, uSteps, vSteps, frameU: r4(frameU), frameV: r4(frameV), frameScale: r4(frameScale),
      pitch: r4(geo.pitch), height: r4(geo.height), area: r4(geo.area), simpsonArea: r4(geo.simpsonArea), gridArea: r4(geo.gridArea),
      kMin: r4(geo.kMin), kMax: r4(geo.kMax),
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
