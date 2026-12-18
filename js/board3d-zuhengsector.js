import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体画板「祖暅原理（卡瓦列里原理）· 球扇形体积推导」（zuhengsector3d · D90 增量）。
 *
 * 与 js/board3d-zunheng.js（D87 整球）、js/board3d-zuhengzone.js（D88 球缺/球台）、
 * js/board3d-zuhengwedge.js（D89 球楔）同口径：不 import three、不碰 DOM、不调用画板 api，
 * 可在 Node 无头环境直接回归；全程只读入参，输出全新对象/数组，绝不修改 cmd/state。
 *
 * 几何口径（球扇形 = 以球心 O 为锥顶、球面上一顶角球冠为底的旋转体；极轴沿 axis，
 * 北极 w=R，球冠高 h，球冠底 w=z₁=R−h，锥底半径 r₁=√(R²−z₁²)=√(2Rh−h²)）：
 *   球扇形截面积 S(w)，w∈[0,R]：
 *     - 圆锥段 0≤w≤z₁：截面半径 ρ(w)=w·r₁/z₁（线性），S(w)=πρ²=πw²r₁²/z₁²；
 *     - 球冠段 z₁<w≤R：截面即球截面半径 √(R²−w²)，S(w)=π(R²−w²)。
 *   对照体（逐层截面积恒等，两段拼接）：
 *     - 圆锥段：同底同高圆锥（底半径 r₁、高 z₁），截面积 πr₁²(w/z₁)²=S(w)；
 *     - 球冠段：半径 R、高 h 的圆柱挖去「顶点 O、高度 w 截面半径 w」的圆锥台，
 *       环形截面积 πR²−πw²=π(R²−w²)=S(w)（幂势既同，则积不容异）。
 *   两段在 w=z₁ 处截面积同为 πr₁²=π(R²−z₁²)，连续。
 *
 * 体积（逐项原子校验）：
 *   V圆锥 = πr₁²z₁/3；V球冠 = πh²(3R−h)/3；
 *   V柱段 = πR²h；V锥台段 = π(R³−z₁³)/3；
 *   V扇形 = V圆锥 + V球冠 = V圆锥 + (V柱段 − V锥台段) = (2/3)πR²h；
 *   球冠面积 S冠 = 2πRh，V扇形 = S冠·R/3（阿基米德球冠面积与锥体体积关系）；
 *   Simpson 分段数值积分 ∫₀^R S(w)dw ≈ (2/3)πR²h。
 *   h=R 时球冠=半球、r₁=R、z₁=0、圆锥段退化，V=(2/3)πR³=半球体积。
 *
 * 守恒量：球段勾股 r₁²+z₁²=R²、z₁+h=R、逐采样截面积恒等、四路体积互校
 * （分解/祖暅对照/球冠面积/数值积分）均一致；任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：spheresector3d 只画单个球扇形并标体积（不做祖暅截面积分对照）；
 * zunheng3d 整球、zuhengzone3d 球缺/球台、zuhengwedge3d 球楔推导；2D 扇形面积在本分支不认识。
 */

/** 参数边界与默认 */
export const ZUHENGSECTOR_R_DEFAULT = 2;
export const ZUHENGSECTOR_R_MIN = 0.2;
export const ZUHENGSECTOR_R_MAX = 20;
export const ZUHENGSECTOR_H_DEFAULT = 1;
export const ZUHENGSECTOR_H_MIN = 0.01;
export const ZUHENGSECTOR_CHECK_EPS = 1e-7;
export const ZUHENGSECTOR_SEGMENTS_DEFAULT = 24;
export const ZUHENGSECTOR_SEGMENTS_MIN = 8;
export const ZUHENGSECTOR_SEGMENTS_MAX = 128;
export const ZUHENGSECTOR_SLICES_DEFAULT = 4;
export const ZUHENGSECTOR_SLICES_MIN = 1;
export const ZUHENGSECTOR_SLICES_MAX = 12;
export const ZUHENGSECTOR_MERIDIANS = 8;
export const ZUHENGSECTOR_ARC_STEPS = 12;
export const ZUHENGSECTOR_GENUS_LINES = 8;
export const ZUHENGSECTOR_BOUNDARY_POINTS = 6;
export const ZUHENGSECTOR_VERTEX_SIZE_DEFAULT = 0.09;
export const ZUHENGSECTOR_VERTEX_SIZE_MIN = 0.01;
export const ZUHENGSECTOR_VERTEX_SIZE_MAX = 1;
export const ZUHENGSECTOR_LABEL_LIFT_DEFAULT = 0.15;
export const ZUHENGSECTOR_MODE_DEFAULT = 'both';
export const ZUHENGSECTOR_MODES = Object.freeze(['both', 'sector', 'comparison']);
export const ZUHENGSECTOR_AXES = Object.freeze(['x', 'y', 'z']);
/** 配色：球扇形 / 对照圆锥 / 对照圆柱 / 对照圆锥台 / 截面 / 轴线（标注色单独） */
export const ZUHENGSECTOR_COLORS = Object.freeze(['#94a3b8', '#0ea5e9', '#f59e0b', '#7c3aed', '#e11d48', '#222222']);

const DEFAULT_LABEL_COLOR = '#222222';
const INTEG_STEPS = 2000;

const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseZuhengsectorCenter(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 复合 Simpson 积分（偶数段） */
function simpson(f, a, b, n) {
  if (b <= a) return 0;
  const steps = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / steps;
  let acc = f(a) + f(b);
  for (let i = 1; i < steps; i++) acc += (i % 2 === 0 ? 2 : 4) * f(a + i * h);
  return acc * h / 3;
}

/** 局部坐标 (a,b,w) 依极轴映射到世界坐标（循环置换，保持右手系） */
function localToWorld(axis, center, a, b, w) {
  if (axis === 'x') return [center[0] + w, center[1] + a, center[2] + b];
  if (axis === 'y') return [center[0] + b, center[1] + w, center[2] + a];
  return [center[0] + a, center[1] + b, center[2] + w];
}

/** 与极轴垂直的单位平移方向（用于把对照体移到旁边） */
function perpendicularDir(axis) {
  if (axis === 'x') return [0, 1, 0];
  if (axis === 'y') return [0, 0, 1];
  return [1, 0, 0];
}

/**
 * 纯几何解：祖暅原理球扇形体积推导。
 * 返回 { ok, center, R, h, z1, r1, axis, mode, slices, shift, samples,
 *        Vcone, Vcap, Vcyl, Vfrustum, Vanalytic, Vcompare, Vnumeric, VcapArea, checks }。
 */
export function zuhengsectorGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const center = c.center === undefined ? [0, 0, 0] : parseZuhengsectorCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const R = c.radius === undefined ? ZUHENGSECTOR_R_DEFAULT : num(c.radius);
  if (R === null || !Number.isFinite(R) || R < ZUHENGSECTOR_R_MIN || R > ZUHENGSECTOR_R_MAX) {
    return { ok: false, error: `radius 需为 ${ZUHENGSECTOR_R_MIN}~${ZUHENGSECTOR_R_MAX}` };
  }

  const h = c.capHeight === undefined ? ZUHENGSECTOR_H_DEFAULT : num(c.capHeight);
  if (h === null || !Number.isFinite(h) || h < ZUHENGSECTOR_H_MIN || h > R + 1e-12) {
    return { ok: false, error: `capHeight 需为 ${ZUHENGSECTOR_H_MIN}~R` };
  }

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !ZUHENGSECTOR_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? ZUHENGSECTOR_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !ZUHENGSECTOR_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/sector/comparison' };

  const slices = c.slices === undefined ? ZUHENGSECTOR_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < ZUHENGSECTOR_SLICES_MIN || slices > ZUHENGSECTOR_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${ZUHENGSECTOR_SLICES_MIN}~${ZUHENGSECTOR_SLICES_MAX} 整数` };
  }

  const R2 = R * R;
  const z1 = R - h;                          // 球冠底高度（锥段顶）
  const r1sq = Math.max(0, 2 * R * h - h * h); // r₁² = R² − z₁²
  const r1 = Math.sqrt(r1sq);
  const tol = ZUHENGSECTOR_CHECK_EPS * 100 * Math.max(1, R2 * R);

  // 逐采样截面积：球扇形 S(w) 与对照体 S_compare(w) 分段恒等
  const samples = [];
  let sliceErr = 0, pythagErr = 0, heightErr = 0, linearErr = 0;
  for (let i = 0; i < slices; i++) {
    const w = R * (i + 1) / (slices + 1);
    let rho, areaSector, areaCompare, rOuter = 0, rInner = 0;
    if (w <= z1) {
      rho = z1 > 0 ? w * r1 / z1 : 0;                 // 锥段截面半径（线性）
      areaSector = Math.PI * rho * rho;               // πρ²
      areaCompare = Math.PI * r1sq * (w / (z1 || 1)) * (w / (z1 || 1)); // πr₁²(w/z₁)²（另一种写法）
      linearErr = Math.max(linearErr, Math.abs(rho - w * r1 / (z1 || 1)));
      pythagErr = Math.max(pythagErr, Math.abs(r1sq + z1 * z1 - R2));
    } else {
      rho = Math.sqrt(Math.max(0, R2 - w * w));       // 球段截面半径
      areaSector = Math.PI * Math.max(0, R2 - w * w); // π(R²−w²)
      rOuter = R; rInner = w;                          // 对照体：圆柱 R 挖圆锥台 w
      areaCompare = Math.PI * rOuter * rOuter - Math.PI * rInner * rInner; // πR²−πw²
      pythagErr = Math.max(pythagErr, Math.abs(rho * rho + w * w - R2));
    }
    sliceErr = Math.max(sliceErr, Math.abs(areaSector - areaCompare));
    heightErr = Math.max(heightErr, Math.abs(z1 + h - R));
    samples.push({
      w: r4(w), rho: r4(rho), areaSector: r4(areaSector),
      rOuter: r4(rOuter), rInner: r4(rInner), areaCompare: r4(areaCompare),
      seg: w <= z1 ? 'cone' : 'cap',
    });
  }

  // 体积：分解 / 祖暅对照 / 球冠面积 / 分段数值积分 四路互校
  const Vcone = Math.PI * r1sq * z1 / 3;
  const Vcap = Math.PI * h * h * (3 * R - h) / 3;
  const Vcyl = Math.PI * R2 * h;
  const Vfrustum = Math.PI * (R * R * R - z1 * z1 * z1) / 3;
  const Vanalytic = (2 / 3) * Math.PI * R2 * h;
  const Vcompare = Vcone + (Vcyl - Vfrustum);
  const Scap = 2 * Math.PI * R * h;
  const VcapArea = Scap * R / 3;
  const coneIntegrand = z1 > 0 ? (w) => Math.PI * w * w * r1sq / (z1 * z1) : () => 0;
  const capIntegrand = (w) => Math.PI * Math.max(0, R2 - w * w);
  const Vnumeric = simpson(coneIntegrand, 0, z1, INTEG_STEPS) + simpson(capIntegrand, z1, R, INTEG_STEPS);

  const checks = {
    sliceErr, pythagErr, heightErr, linearErr,
    volumeErr: Math.abs(Vcone + Vcap - Vanalytic),
    compareErr: Math.abs(Vcompare - Vanalytic),
    capErr: Math.abs((Vcyl - Vfrustum) - Vcap),
    areaErr: Math.abs(VcapArea - Vanalytic),
    integErr: Math.abs(Vnumeric - Vanalytic),
  };
  if (sliceErr > tol) return { ok: false, error: '等高截面积不恒等' };
  if (pythagErr > tol) return { ok: false, error: '球扇形勾股 r₁²+z₁²=R² 不成立' };
  if (heightErr > tol) return { ok: false, error: 'z₁+h=R 不成立' };
  if (linearErr > tol) return { ok: false, error: '锥段截面半径非线性' };
  if (checks.volumeErr > tol) return { ok: false, error: 'V圆锥+V球冠 不等于解析球扇形体积' };
  if (checks.compareErr > tol) return { ok: false, error: '祖暅对照体体积不等于解析球扇形体积' };
  if (checks.capErr > tol) return { ok: false, error: 'V柱段−V锥台段 不等于球冠体积' };
  if (checks.areaErr > tol) return { ok: false, error: '球冠面积×R/3 不等于解析球扇形体积' };
  if (checks.integErr > tol) return { ok: false, error: '数值积分不等于解析球扇形体积' };

  const perp = perpendicularDir(axis);
  const shift = [center[0] + perp[0] * R * 2.6, center[1] + perp[1] * R * 2.6, center[2] + perp[2] * R * 2.6];
  return {
    ok: true, center, R, h, z1, r1, r1sq, axis, mode, slices, shift, samples,
    Vcone, Vcap, Vcyl, Vfrustum, Vanalytic, Vcompare, Vnumeric, VcapArea, Scap, checks,
  };
}

/** 由几何解生成画板图元：球扇形线框 + 分段祖暅对照体 + 等高截面 + 轴 + 标注与读数。 */
export function resolveZuhengsector3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['sectorColor', 'coneColor', 'cylColor', 'frustumColor', 'sliceColor', 'axisColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = zuhengsectorGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const segments = c.segments === undefined ? ZUHENGSECTOR_SEGMENTS_DEFAULT : num(c.segments);
  if (segments === null || !Number.isInteger(segments) || segments < ZUHENGSECTOR_SEGMENTS_MIN || segments > ZUHENGSECTOR_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${ZUHENGSECTOR_SEGMENTS_MIN}~${ZUHENGSECTOR_SEGMENTS_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? ZUHENGSECTOR_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < ZUHENGSECTOR_VERTEX_SIZE_MIN || vertexSize > ZUHENGSECTOR_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${ZUHENGSECTOR_VERTEX_SIZE_MIN}~${ZUHENGSECTOR_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? ZUHENGSECTOR_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asSector', 'asComparison', 'asSlices', 'asAxis', 'asVertices', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asSector: geo.mode !== 'comparison',
    asComparison: geo.mode !== 'sector',
    asSlices: true, asAxis: true, asVertices: true, asLabels: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'zsgd3d' : c.id;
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

  const pal = ZUHENGSECTOR_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const sectorColor = color(c.sectorColor !== undefined ? c.sectorColor : colors[0], pal[0]);
  const coneColor = color(c.coneColor !== undefined ? c.coneColor : colors[1], pal[1]);
  const cylColor = color(c.cylColor !== undefined ? c.cylColor : colors[2], pal[2]);
  const frustumColor = color(c.frustumColor !== undefined ? c.frustumColor : colors[3], pal[3]);
  const sliceColor = color(c.sliceColor !== undefined ? c.sliceColor : colors[4], pal[4]);
  const axisColor = color(c.axisColor !== undefined ? c.axisColor : colors[5], pal[5]);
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
  const h = geo.h;
  const z1 = geo.z1;
  const r1 = geo.r1;
  const axis = geo.axis;
  const lift = (q) => [q[0], q[1], q[2] + labelLift];

  const W = (c0, a, b, w) => localToWorld(axis, c0, a, b, w);
  const sphereR = (w) => Math.sqrt(Math.max(0, R * R - w * w));

  /** 局部整圆弧：圆心 c0，半径 rad，高度 w（segments 段闭合） */
  const addCircle = (c0, rad, w, col, pfx) => {
    if (rad <= 1e-9) return;
    let prev = null;
    for (let i = 0; i <= segments; i++) {
      const phi = 2 * Math.PI * i / segments;
      const p = W(c0, rad * Math.cos(phi), rad * Math.sin(phi), w);
      if (prev !== null) items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(prev), r4Vec(p), col));
      prev = p;
    }
  };
  /** 局部径向线段（半径 r1→r2，固定方位 phi，固定高度 w） */
  const addRadial = (c0, ra, rb, phi, w, col, id) => {
    const p1 = W(c0, ra * Math.cos(phi), ra * Math.sin(phi), w);
    const p2 = W(c0, rb * Math.cos(phi), rb * Math.sin(phi), w);
    items.push(mkLine(nextId(id.slice(0, 64)), r4Vec(p1), r4Vec(p2), col));
  };
  /** 球面经线弧：固定方位 phi，w 从 w1 到 w2 */
  const addMeridian = (c0, phi, w1, w2, col, pfx) => {
    let prev = null;
    for (let k = 0; k <= ZUHENGSECTOR_ARC_STEPS; k++) {
      const w = w1 + (w2 - w1) * k / ZUHENGSECTOR_ARC_STEPS;
      const rad = sphereR(w);
      const p = W(c0, rad * Math.cos(phi), rad * Math.sin(phi), w);
      if (prev !== null) items.push(mkLine(nextId(`${pfx}_${k}`.slice(0, 64)), r4Vec(prev), r4Vec(p), col));
      prev = p;
    }
  };
  /** 圆锥母线：顶点 apex（高度 w0 处半径 ra）到底面（高度 w1 处半径 rb） */
  const addConeGeneratrix = (c0, ra, rb, w0, w1, phi, col, pfx, k) => {
    const p0 = W(c0, ra * Math.cos(phi), ra * Math.sin(phi), w0);
    const p1 = W(c0, rb * Math.cos(phi), rb * Math.sin(phi), w1);
    items.push(mkLine(nextId(`${pfx}_${k}`.slice(0, 64)), r4Vec(p0), r4Vec(p1), col));
  };

  // 球扇形（在 O）：圆锥段（底圆 + 母线）+ 球冠段（纬线圈 + 经线弧 + 北极）
  if (flags.asSector) {
    if (z1 > 1e-9) {
      addCircle(O, r1, z1, sectorColor, `${stem}_sbase`);            // 锥底圆
      for (let k = 0; k <= ZUHENGSECTOR_GENUS_LINES; k++) {
        const phi = 2 * Math.PI * k / ZUHENGSECTOR_GENUS_LINES;
        addConeGeneratrix(O, 0, r1, 0, z1, phi, sectorColor, `${stem}_sgen`, k);
      }
    }
    for (const s of geo.samples) {
      if (s.seg === 'cap') addCircle(O, s.rho, s.w, sectorColor, `${stem}_slat${s.w}`.slice(0, 56));
    }
    for (let m = 0; m < ZUHENGSECTOR_MERIDIANS; m++) {
      const phi = 2 * Math.PI * m / ZUHENGSECTOR_MERIDIANS;
      addMeridian(O, phi, z1, R, sectorColor, `${stem}_smer${m}`.slice(0, 58));
    }
    if (flags.asVertices) {
      items.push(mkPoint(nextId(`${stem}_sapex`.slice(0, 64)), r4Vec(W(O, 0, 0, 0)), sectorColor, vertexSize * 1.3));
      items.push(mkPoint(nextId(`${stem}_snorth`.slice(0, 64)), r4Vec(W(O, 0, 0, R)), sectorColor, vertexSize));
      for (let b = 0; b < ZUHENGSECTOR_BOUNDARY_POINTS; b++) {
        const phi = 2 * Math.PI * b / ZUHENGSECTOR_BOUNDARY_POINTS;
        items.push(mkPoint(nextId(`${stem}_sb${b}`.slice(0, 64)), r4Vec(W(O, r1 * Math.cos(phi), r1 * Math.sin(phi), z1)), sectorColor, vertexSize));
      }
    }
  }

  // 对照体（在 S）：圆锥段（底圆 r1 + 母线）+ 圆柱段（上下底圆 R + 母线）+ 圆锥台侧面母线
  if (flags.asComparison) {
    if (z1 > 1e-9) {
      addCircle(S, r1, z1, coneColor, `${stem}_ccone_base`);
      for (let k = 0; k <= ZUHENGSECTOR_GENUS_LINES; k++) {
        const phi = 2 * Math.PI * k / ZUHENGSECTOR_GENUS_LINES;
        addConeGeneratrix(S, 0, r1, 0, z1, phi, coneColor, `${stem}_ccgen`, k);
      }
    }
    addCircle(S, R, z1, cylColor, `${stem}_cyl_bottom`);
    addCircle(S, R, R, cylColor, `${stem}_cyl_top`);
    for (let k = 0; k <= ZUHENGSECTOR_GENUS_LINES; k++) {
      const phi = 2 * Math.PI * k / ZUHENGSECTOR_GENUS_LINES;
      items.push(mkLine(nextId(`${stem}_cylgen${k}`.slice(0, 64)),
        r4Vec(W(S, R * Math.cos(phi), R * Math.sin(phi), z1)),
        r4Vec(W(S, R * Math.cos(phi), R * Math.sin(phi), R)), cylColor));
    }
    // 圆锥台侧面：顶点 O 起、w 处半径=w，只画 [z1,R] 段母线
    for (let k = 0; k <= ZUHENGSECTOR_GENUS_LINES; k++) {
      const phi = 2 * Math.PI * k / ZUHENGSECTOR_GENUS_LINES;
      items.push(mkLine(nextId(`${stem}_fgen${k}`.slice(0, 64)),
        r4Vec(W(S, z1 * Math.cos(phi), z1 * Math.sin(phi), z1)),
        r4Vec(W(S, R * Math.cos(phi), R * Math.sin(phi), R)), frustumColor));
    }
    if (flags.asVertices) {
      items.push(mkPoint(nextId(`${stem}_capex`.slice(0, 64)), r4Vec(W(S, 0, 0, 0)), coneColor, vertexSize * 1.3));
    }
  }

  // 等高截面：球扇形截面圆（锥段 ρ=w·r₁/z₁ 或球段 √(R²−w²)）+ 对照体环形截面（圆柱 R 与锥台 w）
  if (flags.asSlices) {
    geo.samples.forEach((s, i) => {
      if (flags.asSector) addCircle(O, s.rho, s.w, sliceColor, `${stem}_ss${i}`.slice(0, 60));
      if (flags.asComparison) {
        addCircle(S, s.rOuter, s.w, sliceColor, `${stem}_cso${i}`.slice(0, 60));
        if (s.rInner > 1e-9) addCircle(S, s.rInner, s.w, frustumColor, `${stem}_csi${i}`.slice(0, 60));
        for (const phi of [0, Math.PI]) addRadial(S, s.rInner, s.rOuter, phi, s.w, sliceColor, `${stem}_csr${i}_${r4(phi)}`.slice(0, 54));
      }
    });
  }

  // 轴线：球扇形极轴 + 对照体轴
  if (flags.asAxis) {
    if (flags.asSector) items.push(mkLine(nextId(`${stem}_saxis`.slice(0, 64)), r4Vec(W(O, 0, 0, 0)), r4Vec(W(O, 0, 0, R)), axisColor));
    if (flags.asComparison) items.push(mkLine(nextId(`${stem}_caxis`.slice(0, 64)), r4Vec(W(S, 0, 0, 0)), r4Vec(W(S, 0, 0, R)), axisColor));
  }

  // 顶点 / 圆心标注
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`.slice(0, 64)), `O 球心/锥顶（R=${r4(R)}，冠高=${r4(h)}）`, r4Vec(lift(W(O, 0, 0, 0)))));
    if (flags.asSector) {
      items.push(mkLabel(nextId(`${stem}_lN`.slice(0, 64)), '北极', r4Vec(lift(W(O, 0, 0, R)))));
      items.push(mkLabel(nextId(`${stem}_lB`.slice(0, 64)), `锥底 r₁=${r4(r1)} z₁=${r4(z1)}`, r4Vec(lift(W(O, 0, 0, z1)))));
    }
    if (flags.asComparison) {
      items.push(mkLabel(nextId(`${stem}_lCA`.slice(0, 64)), '对照体锥顶', r4Vec(lift(W(S, 0, 0, 0)))));
      items.push(mkLabel(nextId(`${stem}_lCT`.slice(0, 64)), '圆柱顶', r4Vec(lift(W(S, 0, 0, R)))));
    }
  }

  // 读数标签
  if (flags.asReadouts) {
    const anchor = W(O, 0, 0, R);
    const at = (n) => r4Vec([anchor[0], anchor[1], anchor[2] + labelLift * (n + 1)]);
    items.push(mkLabel(nextId(`${stem}_rbtitle`), `祖暅原理·球扇形体积推导（R=${r4(R)}，冠高=${r4(h)}，轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rbslice`), `等高截面：锥段 πρ²=πr₁²(w/z₁)²、球段 π(R²−w²)=πR²−πw² 逐层恒等（残差=${geo.checks.sliceErr.toExponential(1)}）`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rbvol`), `V锥=πr₁²z₁/3=${r4(geo.Vcone)}；V冠=πh²(3R−h)/3=${r4(geo.Vcap)}；V扇形=⅔πR²h=${r4(geo.Vanalytic)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rbzy`), `祖暅对照：V柱段−V锥台段=πR²h−π(R³−z₁³)/3=${r4(geo.Vcyl - geo.Vfrustum)}（=V冠，残差=${geo.checks.capErr.toExponential(1)}）`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rbarea`), `球冠面积 S=2πRh=${r4(geo.Scap)}，V扇形=S·R/3=${r4(geo.VcapArea)}（数值积分 ${r4(geo.Vnumeric)}）`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(O), shift: r4Vec(S), R: r4(R), h: r4(h), z1: r4(geo.z1), r1: r4(geo.r1),
      axis: geo.axis, mode: geo.mode, slices: geo.slices,
      Vcone: r4(geo.Vcone), Vcap: r4(geo.Vcap), Vcyl: r4(geo.Vcyl), Vfrustum: r4(geo.Vfrustum),
      Vanalytic: r4(geo.Vanalytic), Vcompare: r4(geo.Vcompare), Vnumeric: r4(geo.Vnumeric), VcapArea: r4(geo.VcapArea), Scap: r4(geo.Scap),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      samples: geo.samples,
      sectorColor, coneColor, cylColor, frustumColor, sliceColor, axisColor, labelColor, colors, opacity: lineOpacity,
      segments, vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
