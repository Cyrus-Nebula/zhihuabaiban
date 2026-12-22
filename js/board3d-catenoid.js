/**
 * 立体画板「悬链面」（catenoid3d · D105 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（悬链面 / catenoid，旋转轴为 w，喉半径 a>0）：
 *   参数 P(s,v) = (a cosh(s/a) cos v, a cosh(s/a) sin v, s)，s∈[−H,H]，v∈[−V,V]。
 *   一阶偏导 P_s=(sinh(s/a) cos v, sinh(s/a) sin v, 1)，
 *   P_v=(−a cosh(s/a) sin v, a cosh(s/a) cos v, 0)，
 *   第一基本形式 E=cosh²(s/a)、F=0、G=a²cosh²(s/a)（正交参数网），
 *   单位法向 N=P_s×P_v/|P_s×P_v|=(−cos v/cosh(s/a), −sin v/cosh(s/a), tanh(s/a))。
 *   二阶偏导 P_ss=(cosh(s/a)/a cos v, cosh(s/a)/a sin v, 0)、
 *   P_sv=(−sinh(s/a) sin v, sinh(s/a) cos v, 0)、
 *   P_vv=(−a cosh(s/a) cos v, −a cosh(s/a) sin v, 0)，
 *   故第二基本形式 e=P_ss·N=−1/a、f=0、g=P_vv·N=a。
 *   平均曲率 H=(eG−2fF+gE)/(2(EG−F²))≡0（旋转极小曲面），
 *   高斯曲率 K=(eg−f²)/(EG−F²)=−1/(a²cosh⁴(s/a))<0（处处负曲率）。
 *   面积元 dA=a cosh²(s/a) ds dv，
 *   面积 A=2V·a[H + a·sinh(H/a)·cosh(H/a)]；喉圆半径 a、边界圆半径 a cosh(H/a)、高 2H。
 *
 * 与正螺旋面（D104 helicoid3d）的局部等距对应：
 *   取螺旋面参数 (u,v) 及螺距系数 c=a，令 u=a·sinh(s/a)（du/ds=cosh(s/a)），
 *   则螺旋面 E_X=1、G_X=u²+a²=a²cosh²(s/a) 与悬链面 E=cosh²(s/a)、G=a²cosh²(s/a)
 *   满足 (du/ds)²·E_X=E、G_X=G、F=0，即两曲面第一基本形式逐点相同（局部等距）。
 *
 * 经典性质（原子校验核心，全部纯函数完成）：
 *   - 正交参数网 F=0、第一基本形式 E=cosh²(s/a)、G=a²cosh²(s/a)、|N|=1；
 *   - 固定高精度中心差分二阶偏导独立复算 H≈0（极小曲面）与 K≈−1/(a²cosh⁴(s/a))；
 *   - 与正螺旋面第一基本形式逐点等距 (du/ds)²E_X=E、G_X=G；
 *   - 旋转面归属 ρ=a cosh(s/a) 与上下对称 ρ(s)=ρ(−s)；
 *   - 面积解析式与 256 步固定高精度二维 Simpson 积分核对（与用户网格密度解耦）；
 *   - 换轴 / 平移不变性；任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：helicoid3d（正螺旋面）、revolve3d（一般旋转面）、
 * torus3d（环面）、spherezone3d（球带面积）、pappus3d（帕普斯旋转体体积）、
 * 2D 悬链线都不是悬链面；catenoid3d 专补「悬链面 / 旋转极小曲面 H=0 /
 * 与正螺旋面局部等距 / 喉圆与边界圆 / 面积积分」考点。2D 悬链线不认识。
 */

import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

/** 参数边界与默认 */
export const CATENOID_A_DEFAULT = 1;
export const CATENOID_A_MIN = 0.2;
export const CATENOID_A_MAX = 5;
export const CATENOID_H_DEFAULT = 2;
export const CATENOID_H_MIN = 0.2;
export const CATENOID_H_MAX = 10;
export const CATENOID_V_DEFAULT = Math.PI;
export const CATENOID_V_MIN = 0.5;
export const CATENOID_V_MAX = 2 * Math.PI;
export const CATENOID_SLINES_DEFAULT = 7;
export const CATENOID_SLINES_MIN = 3;
export const CATENOID_SLINES_MAX = 25;
export const CATENOID_VLINES_DEFAULT = 12;
export const CATENOID_VLINES_MIN = 4;
export const CATENOID_VLINES_MAX = 48;
export const CATENOID_SSTEPS_DEFAULT = 16;
export const CATENOID_SSTEPS_MIN = 4;
export const CATENOID_SSTEPS_MAX = 64;
export const CATENOID_VSTEPS_DEFAULT = 24;
export const CATENOID_VSTEPS_MIN = 4;
export const CATENOID_VSTEPS_MAX = 96;
export const CATENOID_CHECK_S = 12;
export const CATENOID_CHECK_V = 12;
export const CATENOID_AREA_CHECK_STEPS = 256;
export const CATENOID_DIFF_H = 2e-3;
export const CATENOID_CHECK_EPS = 1e-6;
export const CATENOID_CURV_TOL = 1e-5;
export const CATENOID_MODE_DEFAULT = 'both';
export const CATENOID_MODES = Object.freeze(['both', 'surface', 'circles']);
export const CATENOID_AXES = Object.freeze(['x', 'y', 'z']);
export const CATENOID_VERTEX_SIZE_DEFAULT = 0.09;
export const CATENOID_VERTEX_SIZE_MIN = 0.01;
export const CATENOID_VERTEX_SIZE_MAX = 1;
export const CATENOID_LABEL_LIFT_DEFAULT = 0.15;
export const CATENOID_COLORS = Object.freeze(['#38bdf8', '#f59e0b', '#e11d48', '#16a34a', '#7c3aed', '#64748b', '#222222']);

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

/** 悬链面局部点 P(s,v)=(a cosh(s/a) cos v, a cosh(s/a) sin v, s) */
export function catenoidPoint(a, s, v) {
  const rho = a * Math.cosh(s / a);
  return [rho * Math.cos(v), rho * Math.sin(v), s];
}

/** 解析活动标架与第一/第二基本形式、H、K、面积密度 */
export function catenoidFrame(a, s, v) {
  const ch = Math.cosh(s / a), sh = Math.sinh(s / a);
  const cv = Math.cos(v), sv = Math.sin(v);
  const rho = a * ch;
  const P = [rho * cv, rho * sv, s];
  const Ps = [sh * cv, sh * sv, 1];
  const Pv = [-rho * sv, rho * cv, 0];
  const N = [-cv / ch, -sv / ch, sh / ch];
  const E = dot3(Ps, Ps), F = dot3(Ps, Pv), G = dot3(Pv, Pv);
  const Pss = [(ch / a) * cv, (ch / a) * sv, 0];
  const Psv = [-sh * sv, sh * cv, 0];
  const Pvv = [-rho * cv, -rho * sv, 0];
  const e = dot3(Pss, N), f = dot3(Psv, N), g = dot3(Pvv, N);
  const den = E * G - F * F;
  const H = (e * G - 2 * f * F + g * E) / (2 * den);
  const K = (e * g - f * f) / den;
  return { P, Ps, Pv, N, E, F, G, e, f, g, H, K, areaDensity: Math.sqrt(den), rho };
}

/** 给定 s 处与正螺旋面等距对应的径向坐标 u=a·sinh(s/a) 与 du/ds=cosh(s/a) */
export function catenoidIsometry(a, s) {
  const ch = Math.cosh(s / a);
  return { u: a * Math.sinh(s / a), dudsd: ch };
}

/** 固定相对步长中心差分独立复算 H、K（不复用解析 e/f/g；步长随 a 缩放保证精度） */
export function catenoidCurvatureFD(a, s, v, h = CATENOID_DIFF_H * a) {
  const P = catenoidPoint(a, s, v);
  const Ps = mul3(sub3(catenoidPoint(a, s + h, v), catenoidPoint(a, s - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(catenoidPoint(a, s, v + h), catenoidPoint(a, s, v - h)), 1 / (2 * h));
  const Pss = mul3(add3(sub3(catenoidPoint(a, s + h, v), mul3(P, 2)), catenoidPoint(a, s - h, v)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(catenoidPoint(a, s, v + h), mul3(P, 2)), catenoidPoint(a, s, v - h)), 1 / (h * h));
  const Psv = mul3(
    sub3(sub3(catenoidPoint(a, s + h, v + h), catenoidPoint(a, s + h, v - h)),
      sub3(catenoidPoint(a, s - h, v + h), catenoidPoint(a, s - h, v - h))),
    1 / (4 * h * h)
  );
  const nRaw = cross3(Ps, Pv);
  const nLen = norm3(nRaw);
  const N = mul3(nRaw, 1 / nLen);
  const E = dot3(Ps, Ps), F = dot3(Ps, Pv), G = dot3(Pv, Pv);
  const e = dot3(Pss, N), f = dot3(Psv, N), g = dot3(Pvv, N);
  const den = E * G - F * F;
  return { H: (e * G - 2 * f * F + g * E) / (2 * den), K: (e * g - f * f) / den, E, F, G, N };
}

/** 复合 Simpson 一维积分（步数须为偶数） */
function simpson1(fn, lo, hi, steps) {
  const h = (hi - lo) / steps;
  let sum = fn(lo) + fn(hi);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * fn(lo + i * h);
  return sum * h / 3;
}

/** 二维复合 Simpson 面积积分：∫_{−V}^{V}∫_{−H}^{H} a cosh²(s/a) ds dv（内层换元 t=s/a，ds=a dt） */
export function catenoidSimpsonArea(a, H, V, sSteps, vSteps) {
  const T = H / a;
  return simpson1(
    () => simpson1((t) => a * a * Math.cosh(t) ** 2, -T, T, sSteps),
    -V, V, vSteps
  );
}

/** 与用户网格解耦的高精度核对步数：每单位 t 至少 40 步、且不少于 256 步（偶数） */
export function catenoidCheckSteps(a, H) {
  return Math.max(CATENOID_AREA_CHECK_STEPS, 2 * Math.ceil(40 * H / a));
}

/** 解析面积：A=2V·a[H + a·sinh(H/a)·cosh(H/a)] */
export function catenoidAnalyticArea(a, H, V) {
  return 2 * V * a * (H + a * Math.sinh(H / a) * Math.cosh(H / a));
}

/**
 * 纯几何解：悬链面 catenoid3d。
 * 返回 { ok, a, H, V, axis, center, mode, sLines, vLines, sSteps, vSteps,
 *        throatRadius, rimRadius, height, area, simpsonArea, gridArea, kMin, kMax, checks, ... }。
 */
export function catenoidGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !CATENOID_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? CATENOID_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !CATENOID_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/circles' };

  const a = c0.a === undefined ? CATENOID_A_DEFAULT : num(c0.a);
  if (a === null || !Number.isFinite(a) || a < CATENOID_A_MIN || a > CATENOID_A_MAX) {
    return { ok: false, error: `a 需为 ${CATENOID_A_MIN}~${CATENOID_A_MAX}` };
  }
  const H = c0.H === undefined ? CATENOID_H_DEFAULT : num(c0.H);
  if (H === null || !Number.isFinite(H) || H < CATENOID_H_MIN || H > CATENOID_H_MAX) {
    return { ok: false, error: `H 需为 ${CATENOID_H_MIN}~${CATENOID_H_MAX}` };
  }
  const V = c0.V === undefined ? CATENOID_V_DEFAULT : num(c0.V);
  if (V === null || !Number.isFinite(V) || V < CATENOID_V_MIN || V > CATENOID_V_MAX) {
    return { ok: false, error: `V 需为 ${CATENOID_V_MIN}~${CATENOID_V_MAX}` };
  }

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const sLines = intParam('sLines', CATENOID_SLINES_DEFAULT, CATENOID_SLINES_MIN, CATENOID_SLINES_MAX);
  if (!sLines.ok) return sLines;
  const vLines = intParam('vLines', CATENOID_VLINES_DEFAULT, CATENOID_VLINES_MIN, CATENOID_VLINES_MAX);
  if (!vLines.ok) return vLines;
  const sSteps = intParam('sSteps', CATENOID_SSTEPS_DEFAULT, CATENOID_SSTEPS_MIN, CATENOID_SSTEPS_MAX);
  if (!sSteps.ok) return sSteps;
  const vSteps = intParam('vSteps', CATENOID_VSTEPS_DEFAULT, CATENOID_VSTEPS_MIN, CATENOID_VSTEPS_MAX);
  if (!vSteps.ok) return vSteps;
  if (sSteps.val % 2 !== 0 || vSteps.val % 2 !== 0) return { ok: false, error: 'sSteps/vSteps 需为偶数（Simpson 积分）' };

  // 逐内部网格点：正交网、第一基本形式、中心差分 H≈0 与 K≈−1/(a²cosh⁴(s/a))、
  // 与正螺旋面等距、旋转面归属 ρ=a cosh(s/a)
  let orthErr = 0, metricErr = 0, normalErr = 0, meanErr = 0, gaussErr = 0, isomErr = 0, revolveErr = 0;
  const h = CATENOID_DIFF_H * a;
  for (let i = 0; i <= CATENOID_CHECK_S; i++) {
    const s = -H + h + (2 * H - 2 * h) * i / CATENOID_CHECK_S;
    const ch = Math.cosh(s / a);
    const iso = catenoidIsometry(a, s);
    for (let j = 0; j <= CATENOID_CHECK_V; j++) {
      const v = -V + h + (2 * V - 2 * h) * j / CATENOID_CHECK_V;
      const fr = catenoidFrame(a, s, v);
      const fd = catenoidCurvatureFD(a, s, v, h);
      orthErr = Math.max(orthErr, Math.abs(fr.F) / Math.sqrt(fr.E * fr.G));
      metricErr = Math.max(metricErr, Math.abs(fr.E - ch * ch) / (ch * ch), Math.abs(fr.G - a * a * ch * ch) / (a * a * ch * ch));
      normalErr = Math.max(normalErr, Math.abs(norm3(fr.N) - 1));
      meanErr = Math.max(meanErr, Math.abs(fd.H), Math.abs(fr.H));
      const kAna = -1 / (a * a * ch ** 4);
      gaussErr = Math.max(gaussErr, Math.abs(fd.K - kAna) / Math.abs(kAna), Math.abs(fr.K - kAna) / Math.abs(kAna));
      // 与正螺旋面 E_X=1、G_X=u²+a² 的等距对应
      isomErr = Math.max(isomErr, Math.abs(iso.dudsd * iso.dudsd - fr.E) / fr.E, Math.abs((iso.u * iso.u + a * a) - fr.G) / fr.G);
      const rho = Math.hypot(fr.P[0], fr.P[1]);
      revolveErr = Math.max(revolveErr, Math.abs(rho - a * ch) / (a * ch), Math.abs(rho - Math.hypot(catenoidPoint(a, -s, v)[0], catenoidPoint(a, -s, v)[1])) / rho);
    }
  }
  // 高斯曲率 K=−1/(a²cosh⁴(s/a)) 在 |s|∈[0,H] 上单调，解析极值于 s=0 与 s=±H 取得
  const kMin = -1 / (a * a);
  const kMax = -1 / (a * a * Math.cosh(H / a) ** 4);

  // 面积：解析式与固定高精度二维 Simpson 核对（与用户网格密度解耦，任意 sSteps 均严格校验）
  const area = catenoidAnalyticArea(a, H, V);
  const checkSteps = catenoidCheckSteps(a, H);
  const simpsonArea = catenoidSimpsonArea(a, H, V, checkSteps, 8);
  const gridArea = catenoidSimpsonArea(a, H, V, sSteps.val, vSteps.val);
  const areaErr = Math.abs(area - simpsonArea) / area;

  const checks = { orthErr, metricErr, normalErr, meanErr, gaussErr, isomErr, revolveErr, areaErr };
  for (const [key, val] of Object.entries(checks)) {
    const limit = (key === 'meanErr' || key === 'gaussErr') ? CATENOID_CURV_TOL : CATENOID_CHECK_EPS;
    if (val > limit) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, a, H, V, axis, center, mode,
    sLines: sLines.val, vLines: vLines.val, sSteps: sSteps.val, vSteps: vSteps.val,
    throatRadius: a, rimRadius: a * Math.cosh(H / a), height: 2 * H,
    isoUMax: a * Math.sinh(H / a), area, simpsonArea, gridArea, kMin, kMax, checks,
  };
}

export function resolveCatenoid3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['surfaceColor', 'circleColor', 'edgeColor', 'axisColor', 'frameColor', 'pointColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = catenoidGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = c.vertexSize === undefined ? CATENOID_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < CATENOID_VERTEX_SIZE_MIN || vertexSize > CATENOID_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${CATENOID_VERTEX_SIZE_MIN}~${CATENOID_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? CATENOID_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = c.frameScale === undefined ? 0.6 : num(c.frameScale);
  if (frameScale === null || frameScale < 0.1 || frameScale > 3) {
    return { ok: false, error: 'frameScale 需为 0.1~3' };
  }
  const frameS = c.frameS === undefined ? geo.H / 2 : num(c.frameS);
  if (frameS === null || !Number.isFinite(frameS) || frameS < -geo.H || frameS > geo.H) {
    return { ok: false, error: `frameS 需为 −H~H（−${geo.H}~${geo.H}）` };
  }
  const frameV = c.frameV === undefined ? 0 : num(c.frameV);
  if (frameV === null || !Number.isFinite(frameV) || frameV < -geo.V || frameV > geo.V) {
    return { ok: false, error: `frameV 需为 −V~V（−${geo.V}~${geo.V}）` };
  }

  const modeDefaults = {
    asSurface: geo.mode !== 'circles',
    asCircles: geo.mode !== 'surface',
    asEdges: geo.mode !== 'circles',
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

  const prefix = c.id === undefined ? 'catenoid3d' : c.id;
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

  const pal = CATENOID_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const surfaceColor = color(c.surfaceColor !== undefined ? c.surfaceColor : colors[0], pal[0]);
  const circleColor = color(c.circleColor !== undefined ? c.circleColor : colors[1], pal[1]);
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
  const { a, H, V, axis, center, sLines, vLines, sSteps, vSteps } = geo;
  const W = (aa, bb, ww) => localToWorld(axis, center, aa, bb, ww);
  const surf = (s, v) => r4Vec(W(...catenoidPoint(a, s, v)));

  // 曲面正交参数网：s 等值纬圆与 v 等值经线
  if (flags.asSurface) {
    for (let i = 0; i < sLines; i++) {
      const s = -H + 2 * H * i / Math.max(1, sLines - 1);
      for (let j = 0; j < vSteps; j++) {
        const v1 = -V + 2 * V * j / vSteps;
        const v2 = -V + 2 * V * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_sl_${i}_${j}`.slice(0, 64)), surf(s, v1), surf(s, v2), surfaceColor));
      }
    }
    for (let j = 0; j < vLines; j++) {
      const v = -V + 2 * V * j / Math.max(1, vLines - 1);
      for (let i = 0; i < sSteps; i++) {
        const s1 = -H + 2 * H * i / sSteps;
        const s2 = -H + 2 * H * (i + 1) / sSteps;
        items.push(mkLine(nextId(`${stem}_vl_${j}_${i}`.slice(0, 64)), surf(s1, v), surf(s2, v), surfaceColor));
      }
    }
  }

  // 5 条高亮纬圆：s = −H, −H/2, 0, H/2, H（含喉圆与上下边界圆）
  if (flags.asCircles) {
    for (let k = 0; k < 5; k++) {
      const s = -H + H * k / 2;
      for (let j = 0; j < vSteps; j++) {
        const v1 = -V + 2 * V * j / vSteps;
        const v2 = -V + 2 * V * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_cir_${k}_${j}`.slice(0, 64)), surf(s, v1), surf(s, v2), circleColor));
      }
    }
  }

  // 上下边界圆 s=±H（半径 a cosh(H/a)）
  if (flags.asEdges) {
    for (const [tag, s] of [['t', H], ['b', -H]]) {
      for (let j = 0; j < vSteps; j++) {
        const v1 = -V + 2 * V * j / vSteps;
        const v2 = -V + 2 * V * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_edge_${tag}_${j}`.slice(0, 64)), surf(s, v1), surf(s, v2), edgeColor));
      }
    }
  }

  // 中心轴（沿 w）
  if (flags.asAxis) {
    const half = H + 1;
    items.push(mkLine(nextId(`${stem}_wn`.slice(0, 64)), r4Vec(W(0, 0, -half)), r4Vec(W(0, 0, half)), axisColor));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
  }

  // (frameS, frameV) 处正交活动标架：ê_s、ê_v、N 两两正交
  const fr = catenoidFrame(a, frameS, frameV);
  const frameBase = r4Vec(W(fr.P[0], fr.P[1], fr.P[2]));
  if (flags.asFrame) {
    for (const [tag, dir] of [['s', fr.Ps], ['v', fr.Pv], ['n', fr.N]]) {
      const len = norm3(dir);
      const unit = mul3(dir, 1 / len);
      const tip = r4Vec(W(fr.P[0] + frameScale * unit[0], fr.P[1] + frameScale * unit[1], fr.P[2] + frameScale * unit[2]));
      items.push(mkLine(nextId(`${stem}_f${tag}`.slice(0, 64)), frameBase, tip, frameColor));
    }
  }

  // 特征点：标架基点、喉圆两点、上下边界圆点
  const featurePts = [
    { tag: 'F', pos: r4Vec(W(fr.P[0], fr.P[1], fr.P[2])) },
    { tag: 'T', pos: surf(0, 0) },
    { tag: 'T2', pos: surf(0, V) },
    { tag: 'A', pos: surf(H, 0) },
    { tag: 'B', pos: surf(-H, 0) },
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
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(s=${r4(frameS)},v=${r4(frameV)})`, lift(featurePts[0].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lT`.slice(0, 64)), `喉圆半径 a=${r4(a)}（最小半径）`, lift(featurePts[1].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lA`.slice(0, 64)), `上边界圆 ρ=a cosh(H/a)=${r4(geo.rimRadius)}`, lift(featurePts[3].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lB`.slice(0, 64)), `下边界圆与正螺旋面局部等距 u=a sinh(s/a)`, lift(featurePts[4].pos, -1)));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = r4Vec(W(geo.rimRadius + 0.8, 0, H + 0.8));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `悬链面 P(s,v)=(a cosh(s/a) cos v,a cosh(s/a) sin v,s)（a=${r4(a)}、H=${r4(H)}、V=${r4(V)}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rrim`), `喉圆半径 a=${r4(geo.throatRadius)}、边界圆半径=${r4(geo.rimRadius)}、高 2H=${r4(geo.height)}`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rmetric`), `E=cosh²(s/a)、F=0、G=a²cosh²(s/a)（正交参数网），|N|=1`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rcurv`), `旋转极小曲面 H=0、高斯曲率 K=−1/(a²cosh⁴(s/a))∈[${r4(geo.kMin)},${r4(geo.kMax)}]`, at(3)));
    items.push(mkLabel(nextId(`${stem}_risom`), `与正螺旋面 c=a=${r4(a)} 局部等距：u=a sinh(s/a)，对应径向 |u|≤${r4(geo.isoUMax)}`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `面积 A=2V·a[H+a·sinh(H/a)cosh(H/a)]=${r4(geo.area)}（Simpson=${r4(geo.simpsonArea)}）`, at(5)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `正交/度量/差分曲率/等距/旋转对称/面积逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(6)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, a: r4(a), H: r4(H), V: r4(V), axis, center: r4Vec(center), mode: geo.mode,
      sLines, vLines, sSteps, vSteps, frameS: r4(frameS), frameV: r4(frameV), frameScale: r4(frameScale),
      throatRadius: r4(geo.throatRadius), rimRadius: r4(geo.rimRadius), height: r4(geo.height),
      isoUMax: r4(geo.isoUMax), area: r4(geo.area), simpsonArea: r4(geo.simpsonArea), gridArea: r4(geo.gridArea),
      kMin: r4(geo.kMin), kMax: r4(geo.kMax),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      surfaceColor, circleColor, edgeColor, axisColor, frameColor, pointColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
