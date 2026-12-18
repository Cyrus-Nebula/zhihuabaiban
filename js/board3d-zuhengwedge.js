import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体画板「祖暅原理（卡瓦列里原理）· 球楔体积推导」（zuhengwedge3d · D89 增量）。
 *
 * 与 js/board3d-zunheng.js（D87 整球）、js/board3d-zuhengzone.js（D88 球缺/球台）同口径：
 * 不 import three、不碰 DOM、不调用画板 api，可在 Node 无头环境直接回归；
 * 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state。
 *
 * 几何口径（球楔 = 两过球心且含公共直径的半大圆平面夹出的「橘瓣」，二面角 θ 弧度，
 * 公共直径取局部 w 轴，w∈[−R,R]）：
 *   球楔在高度 w 的水平截面是半径 r_S(w)=√(R²−w²)、圆心角 θ 的圆扇形，面积
 *     S_W(w) = (θ/2)·r_S(w)² = (θ/2)(R²−w²)。
 *   对照体：半径 R、圆心角 θ、高 2R 的「扇形柱」挖去「双圆锥扇形」
 *   （两圆锥共顶点于球心 w=0，底面在 w=±R 半径 R，取圆心角 θ；
 *     在高度 w 的截面半径 = |w|，线性）。扇形柱截面积 (θ/2)R²，
 *   双圆锥扇形截面积 (θ/2)w²，环形剩余截面积
 *     S_K(w) = (θ/2)R² − (θ/2)w² = (θ/2)(R²−w²) = S_W(w) 逐高度恒等
 *   （幂势既同，则积不容异）。
 *   故球楔体积 = 扇形柱 − 双圆锥扇形 = θR³ − θR³/3 = (2/3)θR³
 *              = (θ/2π)·(⁴⁄₃πR³) = 占全球比例 × 球体积。
 *
 * 守恒量（原子校验核心，全部纯函数完成）：
 *   - 逐采样截面积恒等：|S_W(w)−S_K(w)|≈0；
 *   - 球截面勾股：r_S(w)²+w²=R²；
 *   - 圆锥截面半径线性：r_K(w)=|w|；
 *   - 体积恒等：V扇形柱 − V双圆锥扇形 = V解析 = (2/3)θR³；
 *   - 复合 Simpson 数值积分 ≈ 解析球楔体积；
 *   - 占全球比例：V楔 = (angle/360)·(⁴⁄₃πR³)。
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：sphericalwedge3d 只画单个球楔并标注体积/面积（不做祖暅截面积分对照）；
 * zunheng3d 是整球推导、zuhengzone3d 是球缺/球台推导；2D 的扇形面积在本分支不认识。
 */

/** 参数边界与默认 */
export const ZUHENGWEDGE_R_DEFAULT = 2;
export const ZUHENGWEDGE_R_MIN = 0.2;
export const ZUHENGWEDGE_R_MAX = 20;
export const ZUHENGWEDGE_ANGLE_DEFAULT = 90;
export const ZUHENGWEDGE_ANGLE_MIN = 1;
export const ZUHENGWEDGE_ANGLE_MAX = 360;
export const ZUHENGWEDGE_CHECK_EPS = 1e-7;
export const ZUHENGWEDGE_SEGMENTS_DEFAULT = 24;
export const ZUHENGWEDGE_SEGMENTS_MIN = 8;
export const ZUHENGWEDGE_SEGMENTS_MAX = 128;
export const ZUHENGWEDGE_SLICES_DEFAULT = 4;
export const ZUHENGWEDGE_SLICES_MIN = 1;
export const ZUHENGWEDGE_SLICES_MAX = 12;
export const ZUHENGWEDGE_MERIDIANS = 8;
export const ZUHENGWEDGE_ARC_STEPS = 12;
export const ZUHENGWEDGE_GENUS_LINES = 8;
export const ZUHENGWEDGE_BOUNDARY_POINTS = 4;
export const ZUHENGWEDGE_VERTEX_SIZE_DEFAULT = 0.09;
export const ZUHENGWEDGE_VERTEX_SIZE_MIN = 0.01;
export const ZUHENGWEDGE_VERTEX_SIZE_MAX = 1;
export const ZUHENGWEDGE_LABEL_LIFT_DEFAULT = 0.15;
export const ZUHENGWEDGE_MODE_DEFAULT = 'both';
export const ZUHENGWEDGE_MODES = Object.freeze(['both', 'wedge', 'comparison']);
export const ZUHENGWEDGE_AXES = Object.freeze(['x', 'y', 'z']);
/** 配色：球楔 / 扇形柱 / 双圆锥 / 截面扇形 / 轴线 / 标注 */
export const ZUHENGWEDGE_COLORS = Object.freeze(['#94a3b8', '#0ea5e9', '#f59e0b', '#7c3aed', '#e11d48', '#222222']);

const DEFAULT_LABEL_COLOR = '#222222';
const INTEG_STEPS = 2000;

const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseZuhengwedgeCenter(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 复合 Simpson 积分（偶数段） */
function simpson(f, a, b, n) {
  const steps = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / steps;
  let acc = f(a) + f(b);
  for (let i = 1; i < steps; i++) acc += (i % 2 === 0 ? 2 : 4) * f(a + i * h);
  return acc * h / 3;
}

/** 局部坐标 (a,b,w) 依公共直径轴映射到世界坐标（循环置换，保持右手系） */
function localToWorld(axis, center, a, b, w) {
  if (axis === 'x') return [center[0] + w, center[1] + a, center[2] + b];
  if (axis === 'y') return [center[0] + b, center[1] + w, center[2] + a];
  return [center[0] + a, center[1] + b, center[2] + w];
}

/** 与公共直径轴垂直的单位平移方向（用于把对照体移到旁边） */
function perpendicularDir(axis) {
  if (axis === 'x') return [0, 1, 0];
  if (axis === 'y') return [0, 0, 1];
  return [1, 0, 0];
}

/**
 * 纯几何解：祖暅原理球楔体积推导。
 * 返回 { ok, center, R, angle, theta, fraction, axis, mode, slices, shift, samples,
 *        Vcyl, Vcone, Vwedge, Vnumeric, Vanalytic, Vfraction, checks }。
 */
export function zuhengwedgeGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const center = c.center === undefined ? [0, 0, 0] : parseZuhengwedgeCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const R = c.radius === undefined ? ZUHENGWEDGE_R_DEFAULT : num(c.radius);
  if (R === null || !Number.isFinite(R) || R < ZUHENGWEDGE_R_MIN || R > ZUHENGWEDGE_R_MAX) {
    return { ok: false, error: `radius 需为 ${ZUHENGWEDGE_R_MIN}~${ZUHENGWEDGE_R_MAX}` };
  }

  const angle = c.angle === undefined ? ZUHENGWEDGE_ANGLE_DEFAULT : num(c.angle);
  if (angle === null || !Number.isFinite(angle) || angle < ZUHENGWEDGE_ANGLE_MIN || angle > ZUHENGWEDGE_ANGLE_MAX) {
    return { ok: false, error: `angle 需为 ${ZUHENGWEDGE_ANGLE_MIN}~${ZUHENGWEDGE_ANGLE_MAX}` };
  }

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !ZUHENGWEDGE_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? ZUHENGWEDGE_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !ZUHENGWEDGE_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/wedge/comparison' };

  const slices = c.slices === undefined ? ZUHENGWEDGE_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < ZUHENGWEDGE_SLICES_MIN || slices > ZUHENGWEDGE_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${ZUHENGWEDGE_SLICES_MIN}~${ZUHENGWEDGE_SLICES_MAX} 整数` };
  }

  const R2 = R * R;
  const theta = angle * Math.PI / 180;          // 圆心角（弧度）
  const fraction = angle / 360;                 // 占全球比例
  const tol = ZUHENGWEDGE_CHECK_EPS * 100 * Math.max(1, R2 * R);

  // 逐采样高度：球楔扇形截面积 S_W 与对照体环形扇形截面积 S_K 恒等
  const samples = [];
  let sliceErr = 0;
  let pythagErr = 0;
  let coneLinearErr = 0;
  for (let i = 0; i < slices; i++) {
    const w = -R + 2 * R * (i + 1) / (slices + 1);
    const rS = Math.sqrt(Math.max(0, R2 - w * w));
    const areaW = (theta / 2) * rS * rS;         // 球楔截面：圆扇形 (θ/2)r²
    const rOuter = R;                            // 扇形柱截面外半径
    const rInner = Math.abs(w);                  // 双圆锥扇形截面半径 = |w|（线性）
    const areaRing = (theta / 2) * (rOuter * rOuter - rInner * rInner);
    sliceErr = Math.max(sliceErr, Math.abs(areaW - areaRing));
    pythagErr = Math.max(pythagErr, Math.abs(rS * rS + w * w - R2));
    coneLinearErr = Math.max(coneLinearErr, Math.abs(rInner - Math.abs(w)));
    samples.push({ w: r4(w), rS: r4(rS), areaW: r4(areaW), rOuter: r4(rOuter), rInner: r4(rInner), areaRing: r4(areaRing) });
  }

  // 体积：解析值、扇形柱减双圆锥扇形、占全球比例、数值积分四路互校
  const Vcyl = theta * R * R * R;                // 扇形柱 = (θ/2)R²·2R
  const Vcone = theta * R * R * R / 3;           // 双圆锥扇形 = ∫(θ/2)w²dw = θR³/3
  const Vanalytic = (2 / 3) * theta * R * R * R; // 解析球楔体积
  const Vwedge = Vcyl - Vcone;
  const Vnumeric = simpson((w) => (theta / 2) * Math.max(0, R2 - w * w), -R, R, INTEG_STEPS);
  const Vsphere = (4 / 3) * Math.PI * R2 * R;
  const Vfraction = fraction * Vsphere;

  const volumeErr = Math.abs(Vwedge - Vanalytic);
  const integErr = Math.abs(Vnumeric - Vanalytic);
  const fractionErr = Math.abs(Vwedge - Vfraction);

  const checks = { sliceErr, pythagErr, coneLinearErr, volumeErr, integErr, fractionErr };
  if (sliceErr > tol) return { ok: false, error: '等高截面积不恒等' };
  if (pythagErr > tol) return { ok: false, error: '球截面勾股不成立' };
  if (coneLinearErr > tol) return { ok: false, error: '圆锥截面半径非线性' };
  if (volumeErr > tol) return { ok: false, error: '扇形柱减双圆锥扇形不等于解析球楔体积' };
  if (integErr > tol) return { ok: false, error: '数值积分不等于解析球楔体积' };
  if (fractionErr > tol) return { ok: false, error: '球楔体积不等于占全球比例×球体积' };

  const perp = perpendicularDir(axis);
  const shift = [center[0] + perp[0] * R * 2.6, center[1] + perp[1] * R * 2.6, center[2] + perp[2] * R * 2.6];
  return {
    ok: true, center, R, angle, theta, fraction, axis, mode, slices, shift, samples,
    Vcyl, Vcone, Vwedge, Vnumeric, Vanalytic, Vfraction, Vsphere, checks,
  };
}

/** 由几何解生成画板图元：球楔线框 + 扇形柱挖双圆锥扇形对照体 + 截面扇形 + 轴 + 标注与读数。 */
export function resolveZuhengwedge3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['wedgeColor', 'cylColor', 'coneColor', 'sliceColor', 'axisColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = zuhengwedgeGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const segments = c.segments === undefined ? ZUHENGWEDGE_SEGMENTS_DEFAULT : num(c.segments);
  if (segments === null || !Number.isInteger(segments) || segments < ZUHENGWEDGE_SEGMENTS_MIN || segments > ZUHENGWEDGE_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${ZUHENGWEDGE_SEGMENTS_MIN}~${ZUHENGWEDGE_SEGMENTS_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? ZUHENGWEDGE_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < ZUHENGWEDGE_VERTEX_SIZE_MIN || vertexSize > ZUHENGWEDGE_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${ZUHENGWEDGE_VERTEX_SIZE_MIN}~${ZUHENGWEDGE_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? ZUHENGWEDGE_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asWedge', 'asComparison', 'asSlices', 'asAxis', 'asVertices', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asWedge: geo.mode !== 'comparison',
    asComparison: geo.mode !== 'wedge',
    asSlices: true, asAxis: true, asVertices: true, asLabels: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'zwdg3d' : c.id;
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

  const pal = ZUHENGWEDGE_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const wedgeColor = color(c.wedgeColor !== undefined ? c.wedgeColor : colors[0], pal[0]);
  const cylColor = color(c.cylColor !== undefined ? c.cylColor : colors[1], pal[1]);
  const coneColor = color(c.coneColor !== undefined ? c.coneColor : colors[2], pal[2]);
  const sliceColor = color(c.sliceColor !== undefined ? c.sliceColor : colors[3], pal[3]);
  const axisColor = color(c.axisColor !== undefined ? c.axisColor : colors[4], pal[4]);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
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
  const O = geo.center;
  const S = geo.shift;
  const R = geo.R;
  const theta = geo.theta;
  const axis = geo.axis;
  const lift = (q) => [q[0], q[1], q[2] + labelLift];

  // 在中心 O 处生成球楔 / 在 S 处生成对照体；局部 (a,b,w) 依轴置换到世界坐标
  const W = (c0, a, b, w) => localToWorld(axis, c0, a, b, w);
  const sphereR = (w) => Math.sqrt(Math.max(0, R * R - w * w));

  /** 局部扇形弧：圆心 c0，半径 rad，w 高度，圆心角 φ∈[φ1,φ2] */
  const addFanArc = (c0, rad, w, col, pfx) => {
    if (rad <= 1e-9) return;
    const steps = segments;
    let prev = null;
    for (let i = 0; i <= steps; i++) {
      const phi = theta * i / steps;
      const p = W(c0, rad * Math.cos(phi), rad * Math.sin(phi), w);
      if (prev !== null) items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(prev), r4Vec(p), col));
      prev = p;
    }
  };
  /** 局部径向线段（从半径 r1 到 r2，固定方位角 phi，固定高度 w） */
  const addRadial = (c0, r1, r2, phi, w, col, id) => {
    const p1 = W(c0, r1 * Math.cos(phi), r1 * Math.sin(phi), w);
    const p2 = W(c0, r2 * Math.cos(phi), r2 * Math.sin(phi), w);
    items.push(mkLine(nextId(id.slice(0, 64)), r4Vec(p1), r4Vec(p2), col));
  };
  /** 局部经线（半大圆）：固定方位角 phi，w 从 -R 到 +R */
  const addMeridian = (c0, phi, col, pfx) => {
    let prev = null;
    for (let k = 0; k <= ZUHENGWEDGE_ARC_STEPS; k++) {
      const w = -R + 2 * R * k / ZUHENGWEDGE_ARC_STEPS;
      const rad = sphereR(w);
      const p = W(c0, rad * Math.cos(phi), rad * Math.sin(phi), w);
      if (prev !== null) items.push(mkLine(nextId(`${pfx}_${k}`.slice(0, 64)), r4Vec(prev), r4Vec(p), col));
      prev = p;
    }
  };

  // 球楔线框：两条边界半大圆 + 内部经线肋 + 赤道弧 + 采样纬线弧 + 极点/边界点
  if (flags.asWedge) {
    addMeridian(O, 0, wedgeColor, `${stem}_wm0`);
    addMeridian(O, theta, wedgeColor, `${stem}_wmE`);
    for (let m = 1; m < ZUHENGWEDGE_MERIDIANS; m++) {
      addMeridian(O, theta * m / ZUHENGWEDGE_MERIDIANS, wedgeColor, `${stem}_wm${m}`.slice(0, 60));
    }
    addFanArc(O, R, 0, wedgeColor, `${stem}_weq`);            // 赤道弧
    for (const s of geo.samples) addFanArc(O, s.rS, s.w, wedgeColor, `${stem}_wlat${r4(s.w)}`.slice(0, 58));
    for (const phi of [0, theta]) addRadial(O, 0, R, phi, 0, wedgeColor, `${stem}_wr${r4(phi)}`.slice(0, 58));
    if (flags.asVertices) {
      for (const w of [-R, R]) {
        items.push(mkPoint(nextId(`${stem}_wp${r4(w)}`.slice(0, 64)), r4Vec(W(O, 0, 0, w)), wedgeColor, vertexSize));
      }
      for (let b = 0; b < ZUHENGWEDGE_BOUNDARY_POINTS; b++) {
        const phi = theta * b / Math.max(1, ZUHENGWEDGE_BOUNDARY_POINTS - 1);
        items.push(mkPoint(nextId(`${stem}_wb${b}`.slice(0, 64)), r4Vec(W(O, R * Math.cos(phi), R * Math.sin(phi), 0)), wedgeColor, vertexSize));
      }
    }
  }

  // 对照体：扇形柱（上下底扇形弧 + 径向边 + 母线）挖去双圆锥扇形（母线，顶点在球心）
  if (flags.asComparison) {
    addFanArc(S, R, -R, cylColor, `${stem}_cfb`);
    addFanArc(S, R, R, cylColor, `${stem}_cft`);
    for (const phi of [0, theta]) {
      addRadial(S, 0, R, phi, -R, cylColor, `${stem}_crb${r4(phi)}`.slice(0, 56));
      addRadial(S, 0, R, phi, R, cylColor, `${stem}_crt${r4(phi)}`.slice(0, 56));
    }
    for (let m = 0; m <= ZUHENGWEDGE_GENUS_LINES; m++) {
      const phi = theta * m / ZUHENGWEDGE_GENUS_LINES;
      const top = W(S, R * Math.cos(phi), R * Math.sin(phi), R);
      const bot = W(S, R * Math.cos(phi), R * Math.sin(phi), -R);
      items.push(mkLine(nextId(`${stem}_cgen${m}`.slice(0, 64)), r4Vec(bot), r4Vec(top), cylColor));
    }
    const apex = W(S, 0, 0, 0);
    for (let m = 0; m <= ZUHENGWEDGE_GENUS_LINES; m++) {
      const phi = theta * m / ZUHENGWEDGE_GENUS_LINES;
      for (const w of [-R, R]) {
        const rim = W(S, R * Math.cos(phi), R * Math.sin(phi), w);
        items.push(mkLine(nextId(`${stem}_kgen${r4(w)}_${m}`.slice(0, 64)), r4Vec(apex), r4Vec(rim), coneColor));
      }
    }
    if (flags.asVertices) {
      items.push(mkPoint(nextId(`${stem}_capex`.slice(0, 64)), r4Vec(apex), coneColor, vertexSize * 1.3));
    }
  }

  // 等高截面：球楔圆扇形 + 对照体环形扇形（外 R、内 |w|），直观显示截面积恒等
  if (flags.asSlices) {
    geo.samples.forEach((s, i) => {
      if (flags.asWedge) {
        addFanArc(O, s.rS, s.w, sliceColor, `${stem}_sw${i}`.slice(0, 60));
        for (const phi of [0, theta]) addRadial(O, 0, s.rS, phi, s.w, sliceColor, `${stem}_swr${i}_${r4(phi)}`.slice(0, 56));
      }
      if (flags.asComparison) {
        addFanArc(S, s.rOuter, s.w, sliceColor, `${stem}_sko${i}`.slice(0, 58));
        addFanArc(S, s.rInner, s.w, coneColor, `${stem}_ski${i}`.slice(0, 58));
        for (const phi of [0, theta]) addRadial(S, s.rInner, s.rOuter, phi, s.w, sliceColor, `${stem}_skr${i}_${r4(phi)}`.slice(0, 54));
      }
    });
  }

  // 轴线：球楔公共直径 + 对照体轴
  if (flags.asAxis) {
    if (flags.asWedge) {
      items.push(mkLine(nextId(`${stem}_waxis`.slice(0, 64)), r4Vec(W(O, 0, 0, -R)), r4Vec(W(O, 0, 0, R)), axisColor));
    }
    if (flags.asComparison) {
      items.push(mkLine(nextId(`${stem}_caxis`.slice(0, 64)), r4Vec(W(S, 0, 0, -R)), r4Vec(W(S, 0, 0, R)), axisColor));
    }
  }

  // 顶点 / 圆心标注
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`.slice(0, 64)), `O 球心（夹角 ${r4(geo.angle)}°）`, r4Vec(lift(W(O, 0, 0, 0)))));
    if (flags.asWedge) {
      items.push(mkLabel(nextId(`${stem}_lN`.slice(0, 64)), '北极', r4Vec(lift(W(O, 0, 0, R)))));
      items.push(mkLabel(nextId(`${stem}_lS`.slice(0, 64)), '南极', r4Vec(lift(W(O, 0, 0, -R)))));
    }
    if (flags.asComparison) {
      items.push(mkLabel(nextId(`${stem}_lA`.slice(0, 64)), '扇形柱底', r4Vec(lift(W(S, 0, 0, -R)))));
      items.push(mkLabel(nextId(`${stem}_lB`.slice(0, 64)), '扇形柱顶', r4Vec(lift(W(S, 0, 0, R)))));
    }
  }

  // 读数标签
  if (flags.asReadouts) {
    const anchor = W(O, 0, 0, R);
    const at = (n) => r4Vec([anchor[0], anchor[1], anchor[2] + labelLift * (n + 1)]);
    items.push(mkLabel(nextId(`${stem}_rbtitle`), `祖暅原理·球楔体积推导（R=${r4(R)}，夹角=${r4(geo.angle)}°，轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rbslice`), `等高截面 S(w)=θ(R²−w²)/2=θR²/2−θw²/2（逐层恒等，残差=${geo.checks.sliceErr.toExponential(1)}）`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rbvol`), `V扇形柱=θR³=${r4(geo.Vcyl)}；V双圆锥扇形=θR³/3=${r4(geo.Vcone)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rbwedge`), `V楔=V柱−V锥=${r4(geo.Vwedge)}（2θR³/3=${r4(geo.Vanalytic)}，数值积分 ${r4(geo.Vnumeric)}）`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rbfrac`), `V楔=(夹角/360)·⁴⁄₃πR³=${r4(geo.Vfraction)}（占全球 ${r4(geo.fraction * 100)}%）`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(O), shift: r4Vec(S), R: r4(R), angle: r4(geo.angle),
      theta: r4(geo.theta), fraction: r4(geo.fraction), axis: geo.axis, mode: geo.mode, slices: geo.slices,
      Vcyl: r4(geo.Vcyl), Vcone: r4(geo.Vcone), Vwedge: r4(geo.Vwedge),
      Vnumeric: r4(geo.Vnumeric), Vanalytic: r4(geo.Vanalytic), Vfraction: r4(geo.Vfraction), Vsphere: r4(geo.Vsphere),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      samples: geo.samples,
      wedgeColor, cylColor, coneColor, sliceColor, axisColor, labelColor, colors, opacity: lineOpacity,
      segments, vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
