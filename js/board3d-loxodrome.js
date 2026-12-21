/**
 * 立体画板「球面斜航线 / 恒向线」（loxodrome3d · D101 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（loxodrome / rhumb line，球面与所有经线交成定角 α 的空间曲线）：
 *   球心 O=(0,0,0)、半径 R，极轴为局部 w 轴。取纬度 φ、经度 λ：
 *     P(φ,λ) = R(cosφ cosλ, cosφ sinλ, sinφ)
 *   局部北向单位矢量 n̂ = (−sinφ cosλ, −sinφ sinλ, cosφ)，
 *   局部东向单位矢量 ê = (−sinλ, cosλ, 0)。恒角条件给出微分方程
 *     dλ/dφ = σ·tanα / cosφ        （α = 与经线夹角，σ=+1 向东 / −1 向西）
 *   记墨卡托纵坐标 m(φ) = ln tan(π/4+φ/2) = asinh(tanφ)，积分得
 *     λ(φ) = λ₀ + σ·tanα·(m(φ) − m(φ₀))
 *   切向 T = n̂ + σ·tanα·ê = cosα·n̂ + σ·sinα·ê（已单位化），故与每条经线恒角 α。
 *
 * 经典性质（原子校验核心，全部纯函数完成）：
 *   - 逐采样点落在球面上；解析切向与有限差分切向均与 n̂ 成定角 α；
 *   - 墨卡托平面 (Rλ, R·m(φ)) 中曲线是一直线：(y−y₀)cosα − σ(x−x₀)sinα = 0，
 *     斜率 dy/dx = σ·cotα（等角投影的直线性）；
 *   - 弧长 L = R·|φ₁−φ₀| / cosα，与 2048 段折线弧长数值积分逐项核对；
 *   - 端点大圆最短路 L_gc = R·arccos(u₀·u₁) 必满足 L ≥ L_gc（斜航线非最短航线）；
 *   - 换轴 / 平移不变性。任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：helix3d（圆柱螺旋线）、greatcircle3d（球面大圆最短路径）、
 * surfacepath3d（曲面测地线/最短路径）、sphericaltriangle3d（球面三角形）、
 * viviani3d（球与偏心圆柱交线）都不同；loxodrome3d 专补「恒向线 / 斜航线 /
 * 与经线定角 α / 墨卡托投影为直线 / 弧长 R|Δφ|/cosα」考点。2D 螺旋或平面直线不认识。
 */

import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

const RAD = Math.PI / 180;
const DEFAULT_LABEL_COLOR = '#222222';

/** 参数边界与默认 */
export const LOXODROME_R_DEFAULT = 3;
export const LOXODROME_R_MIN = 0.5;
export const LOXODROME_R_MAX = 20;
export const LOXODROME_ALPHA_DEFAULT = 45;      // 与经线夹角（度）
export const LOXODROME_ALPHA_MIN = 5;
export const LOXODROME_ALPHA_MAX = 85;
export const LOXODROME_LAT_DEFAULT = -30;       // 起点纬度 φ₀（度）
export const LOXODROME_LAT1_DEFAULT = 50;       // 终点纬度 φ₁（度）
export const LOXODROME_LAT_MIN = -80;
export const LOXODROME_LAT_MAX = 80;
export const LOXODROME_LAT_SPAN_MIN = 5;        // |φ₁−φ₀| 至少 5°
export const LOXODROME_LON_DEFAULT = -60;       // 起点经度 λ₀（度）
export const LOXODROME_LON_MIN = -360;
export const LOXODROME_LON_MAX = 360;
export const LOXODROME_DIR_DEFAULT = 'east';
export const LOXODROME_DIRS = Object.freeze(['east', 'west']);
export const LOXODROME_CHECK_EPS = 1e-6;
export const LOXODROME_ARC_STEPS = 2048;        // 弧长数值折线积分段数
export const LOXODROME_SAMPLES_DEFAULT = 64;
export const LOXODROME_SAMPLES_MIN = 12;
export const LOXODROME_SAMPLES_MAX = 256;
export const LOXODROME_SLICES_DEFAULT = 32;
export const LOXODROME_SLICES_MIN = 8;
export const LOXODROME_SLICES_MAX = 128;
export const LOXODROME_LAT_LINES = 6;           // 球面纬圈（含赤道共 7 条：−60~60 每 20°）
export const LOXODROME_LON_LINES = 8;           // 球面经线数
export const LOXODROME_BEARING_STATIONS = Object.freeze([0.25, 0.5, 0.75]);
export const LOXODROME_BEARING_ARC_STEPS = 3;
export const LOXODROME_MODE_DEFAULT = 'both';
export const LOXODROME_MODES = Object.freeze(['both', 'curve', 'comparison']);
export const LOXODROME_AXES = Object.freeze(['x', 'y', 'z']);
export const LOXODROME_VERTEX_SIZE_DEFAULT = 0.09;
export const LOXODROME_VERTEX_SIZE_MIN = 0.01;
export const LOXODROME_VERTEX_SIZE_MAX = 1;
export const LOXODROME_LABEL_LIFT_DEFAULT = 0.15;
export const LOXODROME_BEARING_SCALE_DEFAULT = 0.35;
export const LOXODROME_BEARING_SCALE_MIN = 0.1;
export const LOXODROME_BEARING_SCALE_MAX = 1;
/** 配色：球面 / 斜航线 / 经线 / 大圆最短路 / 墨卡托 / 轴 / 标签 */
export const LOXODROME_COLORS = Object.freeze(['#38bdf8', '#e11d48', '#f59e0b', '#16a34a', '#7c3aed', '#64748b', '#222222']);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseLoxodromeCenter(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 局部坐标 (a,b,w) 依极轴映射到世界坐标；球心为 center */
function localToWorld(axis, center, a, b, w) {
  if (axis === 'x') return [center[0] + w, center[1] + a, center[2] + b];
  if (axis === 'y') return [center[0] + b, center[1] + w, center[2] + a];
  return [center[0] + a, center[1] + b, center[2] + w];
}

/** 墨卡托纵坐标 m(φ) = ln tan(π/4 + φ/2) */
export function loxodromeMercator(phi) {
  return Math.log(Math.tan(Math.PI / 4 + phi / 2));
}

/**
 * 纯几何解：球面斜航线。
 * 返回 { ok, center, axis, R, alpha, alphaRad, lat0, lat1, lon0, lon1, dir, sigma,
 *        mode, samples, phi0, phi1, lam0, lam1, pts, arcLen, gcLen, gcRatio,
 *        extraRatio, mercScale, checks }。
 */
export function loxodromeGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const center = c.center === undefined ? [0, 0, 0] : parseLoxodromeCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !LOXODROME_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? LOXODROME_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !LOXODROME_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/curve/comparison' };

  const dir = c.dir === undefined ? LOXODROME_DIR_DEFAULT : c.dir;
  if (typeof dir !== 'string' || !LOXODROME_DIRS.includes(dir)) return { ok: false, error: 'dir 需为 east/west' };

  const R = c.R === undefined ? LOXODROME_R_DEFAULT : num(c.R);
  if (R === null || !Number.isFinite(R) || R < LOXODROME_R_MIN || R > LOXODROME_R_MAX) {
    return { ok: false, error: `R 需为 ${LOXODROME_R_MIN}~${LOXODROME_R_MAX}` };
  }
  const alphaDeg = c.alpha === undefined ? LOXODROME_ALPHA_DEFAULT : num(c.alpha);
  if (alphaDeg === null || alphaDeg < LOXODROME_ALPHA_MIN || alphaDeg > LOXODROME_ALPHA_MAX) {
    return { ok: false, error: `alpha 需为 ${LOXODROME_ALPHA_MIN}~${LOXODROME_ALPHA_MAX}` };
  }
  const lat0 = c.lat0 === undefined ? LOXODROME_LAT_DEFAULT : num(c.lat0);
  if (lat0 === null || lat0 < LOXODROME_LAT_MIN || lat0 > LOXODROME_LAT_MAX) {
    return { ok: false, error: `lat0 需为 ${LOXODROME_LAT_MIN}~${LOXODROME_LAT_MAX}` };
  }
  const lat1 = c.lat1 === undefined ? LOXODROME_LAT1_DEFAULT : num(c.lat1);
  if (lat1 === null || lat1 < LOXODROME_LAT_MIN || lat1 > LOXODROME_LAT_MAX) {
    return { ok: false, error: `lat1 需为 ${LOXODROME_LAT_MIN}~${LOXODROME_LAT_MAX}` };
  }
  if (Math.abs(lat1 - lat0) < LOXODROME_LAT_SPAN_MIN) {
    return { ok: false, error: `|lat1−lat0| 需至少 ${LOXODROME_LAT_SPAN_MIN}°` };
  }
  const lon0 = c.lon0 === undefined ? LOXODROME_LON_DEFAULT : num(c.lon0);
  if (lon0 === null || lon0 < LOXODROME_LON_MIN || lon0 > LOXODROME_LON_MAX) {
    return { ok: false, error: `lon0 需为 ${LOXODROME_LON_MIN}~${LOXODROME_LON_MAX}` };
  }
  const samples = c.samples === undefined ? LOXODROME_SAMPLES_DEFAULT : num(c.samples);
  if (samples === null || !Number.isInteger(samples) || samples < LOXODROME_SAMPLES_MIN || samples > LOXODROME_SAMPLES_MAX) {
    return { ok: false, error: `samples 需为 ${LOXODROME_SAMPLES_MIN}~${LOXODROME_SAMPLES_MAX} 整数` };
  }

  const alpha = alphaDeg * RAD;
  const phi0 = lat0 * RAD, phi1 = lat1 * RAD, lam0 = lon0 * RAD;
  const sigma = dir === 'east' ? 1 : -1;
  const tanA = Math.tan(alpha), cosA = Math.cos(alpha), sinA = Math.sin(alpha);
  const m0 = loxodromeMercator(phi0);
  const lam1 = lam0 + sigma * tanA * (loxodromeMercator(phi1) - m0);

  /** 单位球点 */
  const unitAt = (phi, lam) => [Math.cos(phi) * Math.cos(lam), Math.cos(phi) * Math.sin(lam), Math.sin(phi)];
  const lambdaOf = (phi) => lam0 + sigma * tanA * (loxodromeMercator(phi) - m0);
  const pointAt = (phi) => unitAt(phi, lambdaOf(phi));
  const northAt = (phi, lam) => [-Math.sin(phi) * Math.cos(lam), -Math.sin(phi) * Math.sin(lam), Math.cos(phi)];
  const eastAt = (lam) => [-Math.sin(lam), Math.cos(lam), 0];

  const pts = [];
  const x0 = R * lam0, y0 = R * m0;
  const h = 1e-7; // 有限差分步长（弧度）
  let sphereErr = 0, bearingErr = 0, finiteBearingErr = 0, mercatorErr = 0;
  for (let i = 0; i < samples; i++) {
    const phi = phi0 + (phi1 - phi0) * i / (samples - 1);
    const lam = lambdaOf(phi);
    const u = pointAt(phi);
    const q = [R * u[0], R * u[1], R * u[2]];
    const n = northAt(phi, lam), e = eastAt(lam);

    // 解析切向 T = cosα·n̂ + σ·sinα·ê
    const tv = [0, 1, 2].map((k) => cosA * n[k] + sigma * sinA * e[k]);
    const cosTheta = tv[0] * n[0] + tv[1] * n[1] + tv[2] * n[2];
    bearingErr = Math.max(bearingErr, Math.abs(cosTheta - cosA));

    // 由真实相邻曲线点做差分（内部二阶中心、端点二阶单侧），始终沿 φ 增大方向，独立复核恒角 α
    let dv;
    if (i === 0) {
      const p1 = pointAt(phi + h), p2 = pointAt(phi + 2 * h);
      dv = [0, 1, 2].map((k) => -3 * u[k] + 4 * p1[k] - p2[k]);
    } else if (i === samples - 1) {
      const m1 = pointAt(phi - h), m2 = pointAt(phi - 2 * h);
      dv = [0, 1, 2].map((k) => 3 * u[k] - 4 * m1[k] + m2[k]);
    } else {
      const pa = pointAt(phi - h), pb = pointAt(phi + h);
      dv = [0, 1, 2].map((k) => pb[k] - pa[k]);
    }
    const vn = dv[0] * n[0] + dv[1] * n[1] + dv[2] * n[2];
    const ve = dv[0] * e[0] + dv[1] * e[1] + dv[2] * e[2];
    const theta = Math.atan2(Math.abs(ve), vn);
    finiteBearingErr = Math.max(finiteBearingErr, Math.abs(theta - alpha));

    sphereErr = Math.max(sphereErr, Math.abs(q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - R * R) / (R * R));
    // 墨卡托直线：(y−y₀)sinα − σ(x−x₀)cosα = 0（斜率 dy/dx = σ·cotα）
    const x = R * lam, y = R * loxodromeMercator(phi);
    mercatorErr = Math.max(mercatorErr, Math.abs((y - y0) * sinA - sigma * (x - x0) * cosA) / R);

    pts.push({
      phi: r4(phi / RAD), lam: r4(lam / RAD),
      P: r4Vec(q), n: r4Vec(n), e: r4Vec(e), tan: r4Vec(tv),
    });
  }

  // 弧长解析解 L = R|Δφ|/cosα，与 2048 段折线弧长核对
  const arcLen = R * Math.abs(phi1 - phi0) / cosA;
  let polyLen = 0, prev = pointAt(phi0);
  const dphi = (phi1 - phi0) / LOXODROME_ARC_STEPS;
  for (let i = 1; i <= LOXODROME_ARC_STEPS; i++) {
    const cur = pointAt(phi0 + dphi * i);
    polyLen += R * Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]);
    prev = cur;
  }
  const arcErr = Math.abs(polyLen - arcLen) / arcLen;

  // 端点大圆最短路 L_gc = R·arccos(u₀·u₁)，必有 L ≥ L_gc
  const u0 = pointAt(phi0), u1 = pointAt(phi1);
  const dot = Math.max(-1, Math.min(1, u0[0] * u1[0] + u0[1] * u1[1] + u0[2] * u1[2]));
  const gcAngle = Math.acos(dot);
  const gcLen = R * gcAngle;
  const gcViolationErr = Math.max(0, gcLen - arcLen) / R;
  const slopeErr = Math.abs((R * loxodromeMercator(phi1) - y0) * sinA - sigma * (R * lam1 - x0) * cosA) / R;
  const extraRatio = (arcLen - gcLen) / gcLen;

  // 墨卡托展示条带自适应缩放，避免极端 α 导致展开图超出视窗
  const spanLam = Math.max(Math.abs(lam1 - lam0), 0.2);
  const spanM = Math.max(Math.abs(loxodromeMercator(phi1) - m0), 0.2);
  const mercScale = Math.min(0.25, 3.5 / (R * Math.max(spanLam, spanM)));

  const checks = { sphereErr, bearingErr, finiteBearingErr, mercatorErr, slopeErr, arcErr, gcViolationErr };
  const tol = LOXODROME_CHECK_EPS * 100;
  for (const [key, val] of Object.entries(checks)) {
    if (val > tol) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, center, axis, R, alpha: alphaDeg, alphaRad: alpha, lat0, lat1, lon0,
    lon1: r4(lam1 / RAD), dir, sigma, mode, samples, phi0, phi1, lam0, lam1, m0,
    pts, arcLen, polyLen, gcLen, gcAngle, extraRatio, mercScale, checks,
    u0: r4Vec(u0), u1: r4Vec(u1),
  };
}

export function resolveLoxodrome3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['sphereColor', 'curveColor', 'meridianColor', 'gcColor', 'mercColor', 'axisColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = loxodromeGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const slices = c.slices === undefined ? LOXODROME_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < LOXODROME_SLICES_MIN || slices > LOXODROME_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${LOXODROME_SLICES_MIN}~${LOXODROME_SLICES_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? LOXODROME_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < LOXODROME_VERTEX_SIZE_MIN || vertexSize > LOXODROME_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${LOXODROME_VERTEX_SIZE_MIN}~${LOXODROME_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? LOXODROME_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const bearingScale = c.bearingScale === undefined ? LOXODROME_BEARING_SCALE_DEFAULT : num(c.bearingScale);
  if (bearingScale === null || bearingScale < LOXODROME_BEARING_SCALE_MIN || bearingScale > LOXODROME_BEARING_SCALE_MAX) {
    return { ok: false, error: `bearingScale 需为 ${LOXODROME_BEARING_SCALE_MIN}~${LOXODROME_BEARING_SCALE_MAX}` };
  }

  const modeDefaults = {
    asSphere: geo.mode !== 'comparison',
    asCurve: true,
    asMeridians: geo.mode === 'both',
    asBearing: geo.mode === 'both',
    asGreatCircle: geo.mode !== 'curve',
    asMercator: geo.mode !== 'curve',
    asAxis: true,
    asLabels: true,
    asReadouts: true,
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (c[f] === undefined) { flags[f] = def; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'loxodrome3d' : c.id;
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

  const pal = LOXODROME_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const sphereColor = color(c.sphereColor !== undefined ? c.sphereColor : colors[0], pal[0]);
  const curveColor = color(c.curveColor !== undefined ? c.curveColor : colors[1], pal[1]);
  const meridianColor = color(c.meridianColor !== undefined ? c.meridianColor : colors[2], pal[2]);
  const gcColor = color(c.gcColor !== undefined ? c.gcColor : colors[3], pal[3]);
  const mercColor = color(c.mercColor !== undefined ? c.mercColor : colors[4], pal[4]);
  const axisColor = color(c.axisColor !== undefined ? c.axisColor : colors[5], pal[5]);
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
  const C = geo.center, axis = geo.axis, R = geo.R;
  const W = (a, b, w) => localToWorld(axis, C, a, b, w);
  const uOf = (phi, lam) => [Math.cos(phi) * Math.cos(lam), Math.cos(phi) * Math.sin(lam), Math.sin(phi)];
  const addLoopLocal = (ptAt, steps, col, pfx) => {
    const pts = [];
    for (let i = 0; i < steps; i++) pts.push(ptAt(2 * Math.PI * i / steps));
    for (let i = 0; i < steps; i++) {
      items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(W(...pts[i])), r4Vec(W(...pts[(i + 1) % steps])), col));
    }
  };

  // 球面经纬网（纬圈含赤道共 7 条）
  if (flags.asSphere) {
    const latStep = 120 / (LOXODROME_LAT_LINES + 1);
    for (let i = 1; i <= LOXODROME_LAT_LINES; i++) {
      const phi = (-90 + latStep * i) * RAD;
      const rad = R * Math.cos(phi), w = R * Math.sin(phi);
      addLoopLocal((th) => [rad * Math.cos(th), rad * Math.sin(th), w], slices, sphereColor, `${stem}_lat${i}`.slice(0, 56));
    }
    addLoopLocal((th) => [R * Math.cos(th), R * Math.sin(th), 0], slices, sphereColor, `${stem}_eq`.slice(0, 56));
    for (let j = 0; j < LOXODROME_LON_LINES; j++) {
      const th = 2 * Math.PI * j / LOXODROME_LON_LINES;
      const ct = Math.cos(th), st = Math.sin(th);
      for (let i = 0; i < slices; i++) {
        const p0 = -Math.PI / 2 + Math.PI * i / slices;
        const p1 = -Math.PI / 2 + Math.PI * (i + 1) / slices;
        const pA = [R * Math.cos(p0) * ct, R * Math.cos(p0) * st, R * Math.sin(p0)];
        const pB = [R * Math.cos(p1) * ct, R * Math.cos(p1) * st, R * Math.sin(p1)];
        items.push(mkLine(nextId(`${stem}_lon${j}_${i}`.slice(0, 64)), r4Vec(W(...pA)), r4Vec(W(...pB)), sphereColor));
      }
    }
  }

  // 斜航线本体
  if (flags.asCurve) {
    for (let i = 0; i < geo.pts.length - 1; i++) {
      items.push(mkLine(nextId(`${stem}_curve_${i}`.slice(0, 64)), r4Vec(W(...geo.pts[i].P)), r4Vec(W(...geo.pts[i + 1].P)), curveColor));
    }
  }

  // 起点 / 终点所在经线（半大圆，自南极至北极）
  if (flags.asMeridians) {
    const lams = [geo.lam0, geo.lam1];
    for (let li = 0; li < lams.length; li++) {
      const lam = lams[li];
      for (let i = 0; i < slices; i++) {
        const p0 = -Math.PI / 2 + Math.PI * i / slices;
        const p1 = -Math.PI / 2 + Math.PI * (i + 1) / slices;
        const pA = uOf(p0, lam).map((x) => R * x);
        const pB = uOf(p1, lam).map((x) => R * x);
        items.push(mkLine(nextId(`${stem}_mer${li}_${i}`.slice(0, 64)), r4Vec(W(...pA)), r4Vec(W(...pB)), meridianColor));
      }
    }
  }

  // 三处定角示范区：北向箭头 + 曲线切向 + α 角弧
  if (flags.asBearing) {
    const len = R * bearingScale;
    for (let si = 0; si < LOXODROME_BEARING_STATIONS.length; si++) {
      const idx = Math.min(geo.pts.length - 1, Math.max(0, Math.round((geo.pts.length - 1) * LOXODROME_BEARING_STATIONS[si])));
      const stPt = geo.pts[idx];
      const q = stPt.P;
      const n = stPt.n, e = stPt.e;
      const addScaled = (v, s) => [q[0] + len * s * v[0], q[1] + len * s * v[1], q[2] + len * s * v[2]];
      items.push(mkLine(nextId(`${stem}_bn_${si}`.slice(0, 64)), r4Vec(W(...q)), r4Vec(W(...addScaled(n, 1))), meridianColor));
      items.push(mkLine(nextId(`${stem}_bt_${si}`.slice(0, 64)), r4Vec(W(...q)), r4Vec(W(...addScaled(stPt.tan, 1))), curveColor));
      for (let k = 0; k < LOXODROME_BEARING_ARC_STEPS; k++) {
        const a0 = geo.alphaRad * k / LOXODROME_BEARING_ARC_STEPS;
        const a1 = geo.alphaRad * (k + 1) / LOXODROME_BEARING_ARC_STEPS;
        const v0 = [0, 1, 2].map((m) => Math.cos(a0) * n[m] + geo.sigma * Math.sin(a0) * e[m]);
        const v1 = [0, 1, 2].map((m) => Math.cos(a1) * n[m] + geo.sigma * Math.sin(a1) * e[m]);
        items.push(mkLine(nextId(`${stem}_ba_${si}_${k}`.slice(0, 64)), r4Vec(W(...addScaled(v0, 0.55))), r4Vec(W(...addScaled(v1, 0.55))), axisColor));
      }
    }
  }

  // 端点大圆最短航线对照（slerp）
  if (flags.asGreatCircle) {
    const sinOm = Math.sin(geo.gcAngle);
    const slerp = (t) => {
      if (sinOm < 1e-12) return geo.u0.map((x) => R * x);
      const a = Math.sin((1 - t) * geo.gcAngle) / sinOm;
      const b = Math.sin(t * geo.gcAngle) / sinOm;
      return [0, 1, 2].map((k) => R * (a * geo.u0[k] + b * geo.u1[k]));
    };
    for (let i = 0; i < slices; i++) {
      items.push(mkLine(nextId(`${stem}_gc_${i}`.slice(0, 64)), r4Vec(W(...slerp(i / slices))), r4Vec(W(...slerp((i + 1) / slices))), gcColor));
    }
  }

  // 墨卡托投影展开条：等角投影下斜航线为直线（位于球体下方 w=−R−1.2 平面）
  if (flags.asMercator) {
    const scale = geo.mercScale;
    const mx = (lam) => scale * R * (lam - (geo.lam0 + geo.lam1) / 2);
    const my = (m) => scale * R * (m - (geo.m0 + loxodromeMercator(geo.phi1)) / 2);
    const floorW = -R - 1.2;
    const pad = 0.3;
    const aMin = Math.min(mx(geo.lam0), mx(geo.lam1)) - pad;
    const aMax = Math.max(mx(geo.lam0), mx(geo.lam1)) + pad;
    const bMin = Math.min(my(geo.m0), my(loxodromeMercator(geo.phi1))) - pad;
    const bMax = Math.max(my(geo.m0), my(loxodromeMercator(geo.phi1))) + pad;
    const mPt = (a, b) => r4Vec(W(a, b, floorW));
    const corners = [[aMin, bMin], [aMax, bMin], [aMax, bMax], [aMin, bMax]];
    for (let i = 0; i < 4; i++) {
      const p0 = corners[i], p1 = corners[(i + 1) % 4];
      items.push(mkLine(nextId(`${stem}_mframe_${i}`.slice(0, 64)), mPt(...p0), mPt(...p1), axisColor));
    }
    items.push(mkLine(nextId(`${stem}_mgrid_v0`.slice(0, 64)), mPt(mx(geo.lam0), bMin), mPt(mx(geo.lam0), bMax), sphereColor));
    items.push(mkLine(nextId(`${stem}_mgrid_v1`.slice(0, 64)), mPt(mx(geo.lam1), bMin), mPt(mx(geo.lam1), bMax), sphereColor));
    items.push(mkLine(nextId(`${stem}_mgrid_h0`.slice(0, 64)), mPt(aMin, my(geo.m0)), mPt(aMax, my(geo.m0)), sphereColor));
    items.push(mkLine(nextId(`${stem}_mgrid_h1`.slice(0, 64)), mPt(aMin, my(loxodromeMercator(geo.phi1))), mPt(aMax, my(loxodromeMercator(geo.phi1))), sphereColor));
    for (let i = 0; i < geo.pts.length - 1; i++) {
      const l0 = geo.pts[i].lam * RAD, l1 = geo.pts[i + 1].lam * RAD;
      const p0 = geo.pts[i].phi * RAD, p1 = geo.pts[i + 1].phi * RAD;
      items.push(mkLine(nextId(`${stem}_mcurve_${i}`.slice(0, 64)), mPt(mx(l0), my(loxodromeMercator(p0))), mPt(mx(l1), my(loxodromeMercator(p1))), mercColor));
    }
  }

  // 极轴
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_axis`.slice(0, 64)), r4Vec(W(0, 0, -R * 1.1)), r4Vec(W(0, 0, R * 1.1)), axisColor));
  }

  // 特征点：球心 O、两极 N/S、起点 P₀、终点 P₁
  const p0Local = geo.u0.map((x) => R * x);
  const p1Local = geo.u1.map((x) => R * x);
  items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
  items.push(mkPoint(nextId(`${stem}_N`.slice(0, 64)), r4Vec(W(0, 0, R)), axisColor, vertexSize));
  items.push(mkPoint(nextId(`${stem}_S`.slice(0, 64)), r4Vec(W(0, 0, -R)), axisColor, vertexSize));
  items.push(mkPoint(nextId(`${stem}_P0`.slice(0, 64)), r4Vec(W(...p0Local)), curveColor, vertexSize));
  items.push(mkPoint(nextId(`${stem}_P1`.slice(0, 64)), r4Vec(W(...p1Local)), gcColor, vertexSize));

  // 标注
  if (flags.asLabels) {
    const lift = (q, n) => {
      const p = q.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(p);
    };
    items.push(mkLabel(nextId(`${stem}_lO`.slice(0, 64)), 'O（球心）', lift(W(0, 0, 0), 1)));
    items.push(mkLabel(nextId(`${stem}_lN`.slice(0, 64)), 'N（北极）', lift(W(0, 0, R), 1)));
    items.push(mkLabel(nextId(`${stem}_lS`.slice(0, 64)), 'S（南极）', lift(W(0, 0, -R), -1)));
    items.push(mkLabel(nextId(`${stem}_lP0`.slice(0, 64)), `P₀（φ=${r4(geo.lat0)}°，λ=${r4(geo.lon0)}°）`, lift(W(...p0Local), 1)));
    items.push(mkLabel(nextId(`${stem}_lP1`.slice(0, 64)), `P₁（φ=${r4(geo.lat1)}°，λ=${r4(geo.lon1)}°）`, lift(W(...p1Local), 1)));
    items.push(mkLabel(nextId(`${stem}_lCurve`.slice(0, 64)), `斜航线（与每条经线恒角 α=${r4(geo.alpha)}°）`, lift(W(...geo.pts[Math.floor(geo.pts.length / 2)].P), 2)));
    items.push(mkLabel(nextId(`${stem}_lGc`.slice(0, 64)), '大圆最短航线（绿色对照）', lift(W(...[0, 1, 2].map((k) => (p0Local[k] + p1Local[k]) / 2)), -1)));
    items.push(mkLabel(nextId(`${stem}_lMerc`.slice(0, 64)), '墨卡托投影：斜航线展开为直线', lift(W(0, 0, -R - 1.2), 1)));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = W(R + 0.6, 0, R + 0.6);
    const at = (n) => {
      const p = base.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(p);
    };
    items.push(mkLabel(nextId(`${stem}_rtitle`), `球面斜航线（R=${r4(R)}、α=${r4(geo.alpha)}°、φ=${r4(geo.lat0)}°→${r4(geo.lat1)}°、${geo.dir}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_requip`), `dλ/dφ=σ·tanα/cosφ；λ(φ)=λ₀+σ·tanα·(m(φ)−m(φ₀))，m(φ)=ln tan(π/4+φ/2)`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rbearing`), `切向 T=cosα·n̂+σ·sinα·ê，与每条经线恒角 α=${r4(geo.alpha)}°`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rarc`), `弧长 L=R|Δφ|/cosα=${r4(geo.arcLen)}；大圆最短 L_gc=${r4(geo.gcLen)}，多走 ${r4(geo.extraRatio * 100)}%`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rmerc`), `墨卡托 (Rλ, R·m(φ)) 下为直线，斜率 dy/dx=σ·cotα=${r4(geo.sigma / Math.tan(geo.alphaRad))}`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `球面/恒角/墨卡托直线/弧长积分/大圆下界逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(C), axis, R: r4(R), alpha: r4(geo.alpha), alphaRad: r4(geo.alphaRad),
      lat0: r4(geo.lat0), lat1: r4(geo.lat1), lon0: r4(geo.lon0), lon1: r4(geo.lon1),
      dir: geo.dir, sigma: geo.sigma, mode: geo.mode, samples: geo.samples,
      arcLen: r4(geo.arcLen), polyLen: r4(geo.polyLen), gcLen: r4(geo.gcLen), gcRatio: r4(geo.arcLen / geo.gcLen),
      extraRatio: r4(geo.extraRatio), mercScale: r4(geo.mercScale),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      sphereColor, curveColor, meridianColor, gcColor, mercColor, axisColor, labelColor, colors, opacity: lineOpacity,
      slices, vertexSize: r4(vertexSize), labelLift: r4(labelLift), bearingScale: r4(bearingScale), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
