/**
 * 立体画板「牟合方盖」（steinmetz3d · D94 增量）。
 *
 * 与 js/board3d-{pappus,paraboloid,archimedes,zunheng,apollonius,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（牟合方盖 / Steinmetz solid，两等半径正交圆柱的公共部分；祖暅求球体积的经典对照体）：
 *   取两半径 r 的圆柱：C₁: x²+z²≤r²（轴沿 y）、C₂: y²+z²≤r²（轴沿 x），其公共体即牟合方盖。
 *   距公共中心高度 w（沿极轴，|w|≤r）处，公共截面是边长 2a 的正方形：
 *     a = √(r²−w²)          （正方形半边长，即内切球在该高度的截面半径）
 *     S方 = (2a)² = 4(r²−w²)
 *     S球 = π a² = π(r²−w²)   （同球半径 r 的内切球截面圆）
 *   逐层恒定 S方/S球 = 4/π（与 w 无关）——幂势既同，则积不容异（祖暅原理）。
 *     V盖 = ∫₋ᵣʳ 4(r²−w²) dw = 16r³/3
 *     V球 = (π/4)·V盖 = 4πr³/3
 *     V球 : V盖 = π : 4；V盖/S球也满足球体积经典公式。
 *   外接立方体边长 2r：V立 = 8r³，V盖/V立 = 2/3（牟合方盖占外接立方体的 2/3）。
 *
 * 守恒量（原子校验核心，全部纯函数完成）：
 *   - 勾股 a²+w²=r²（正方形半边 / 高度 / 球半径）；
 *   - 逐层 S方=4(r²−w²)、S球=π(r²−w²)、S方/S球=4/π 恒定；
 *   - V盖=16r³/3、V球=(π/4)V盖=4πr³/3、比值 π/4；
 *   - V盖/V立=2/3；
 *   - Simpson 数值积分 ∫₋ᵣʳ4(r²−w²)dw≈16r³/3、∫₋ᵣʳπ(r²−w²)dw≈4πr³/3。
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：zunheng*（圆柱挖圆锥推半球）、archimedes3d（球+双锥=柱 2:3:1）、
 * paraboloid3d（旋转抛物体=外接圆柱一半）、pappus3d（面积/弧长×形心路程）都针对不同对象；
 * steinmetz3d 专补「两正交圆柱公共体 / 方盖截面恒定比 4:π / 祖暅求球体积」考点，
 * 一次画出两圆柱赤道大圆、方盖双椭圆交线、内切球线框、方形截面、圆形截面、
 * 极轴与体积/比值读数。2D 圆面积/2D 正方形在本分支不认识。
 */

import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/** 参数边界与默认 */
export const STEINMETZ_R_DEFAULT = 2;        // 公共体半径（两圆柱半径相同）
export const STEINMETZ_R_MIN = 0.2;
export const STEINMETZ_R_MAX = 20;
export const STEINMETZ_CHECK_EPS = 1e-7;
export const STEINMETZ_SEGMENTS_DEFAULT = 32;
export const STEINMETZ_SEGMENTS_MIN = 8;
export const STEINMETZ_SEGMENTS_MAX = 128;
export const STEINMETZ_SLICES_DEFAULT = 4;
export const STEINMETZ_SLICES_MIN = 1;
export const STEINMETZ_SLICES_MAX = 12;
export const STEINMETZ_LOOP_STEPS = 48;      // 交线/赤道大圆折线分段
export const STEINMETZ_MERIDIANS = 8;        // 内切球经线数
export const STEINMETZ_PARALLELS = 5;        // 内切球纬线圈数
export const STEINMETZ_RATIO = 4 / Math.PI;  // S方/S球 = V盖/V球 = 4/π
export const STEINMETZ_CUBE_RATIO = 2 / 3;   // V盖/V立 = 2/3
export const STEINMETZ_VERTEX_SIZE_DEFAULT = 0.09;
export const STEINMETZ_VERTEX_SIZE_MIN = 0.01;
export const STEINMETZ_VERTEX_SIZE_MAX = 1;
export const STEINMETZ_LABEL_LIFT_DEFAULT = 0.15;
export const STEINMETZ_MODE_DEFAULT = 'both';
export const STEINMETZ_MODES = Object.freeze(['both', 'solid', 'comparison']);
export const STEINMETZ_AXES = Object.freeze(['x', 'y', 'z']);
/** 配色：方盖交线 / 内切球 / 方形截面 / 圆形截面 / 极轴 / 标注色单独 */
export const STEINMETZ_COLORS = Object.freeze(['#f59e0b', '#0ea5e9', '#7c3aed', '#e11d48', '#222222', '#16a34a']);

const DEFAULT_LABEL_COLOR = '#222222';
const INTEG_STEPS = 2000;

const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseSteinmetzCenter(v) {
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

/** 局部坐标 (a,b,w) 依极轴映射到世界坐标（循环置换，保持右手系），w 为沿极轴的偏移 */
function localToWorld(axis, center, a, b, w) {
  if (axis === 'x') return [center[0] + w, center[1] + a, center[2] + b];
  if (axis === 'y') return [center[0] + b, center[1] + w, center[2] + a];
  return [center[0] + a, center[1] + b, center[2] + w];
}

/**
 * 纯几何解：牟合方盖（两正交圆柱公共体）。
 * 返回 { ok, center, r, axis, mode, slices, samples,
 *        aMax, Vcap, Vsphere, Vcube, VcapNumeric, VsphereNumeric,
 *        ratio, cubeRatio, checks }。
 */
export function steinmetzGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const center = c.center === undefined ? [0, 0, 0] : parseSteinmetzCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const r = c.radius === undefined ? STEINMETZ_R_DEFAULT : num(c.radius);
  if (r === null || !Number.isFinite(r) || r < STEINMETZ_R_MIN || r > STEINMETZ_R_MAX) {
    return { ok: false, error: `radius 需为 ${STEINMETZ_R_MIN}~${STEINMETZ_R_MAX}` };
  }

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !STEINMETZ_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? STEINMETZ_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !STEINMETZ_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/solid/comparison' };

  const slices = c.slices === undefined ? STEINMETZ_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < STEINMETZ_SLICES_MIN || slices > STEINMETZ_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${STEINMETZ_SLICES_MIN}~${STEINMETZ_SLICES_MAX} 整数` };
  }

  // 解析量
  const Vcap = 16 * r * r * r / 3;     // V盖 = 16r³/3
  const Vsphere = 4 * Math.PI * r * r * r / 3; // V球 = 4πr³/3
  const Vcube = 8 * r * r * r;         // 外接立方体 8r³
  const ratio = Vsphere / Vcap;        // = π/4
  const cubeRatio = Vcap / Vcube;      // = 2/3

  // Simpson 数值积分：截面 S方=4(r²−w²)、S球=π(r²−w²)
  const VcapNumeric = simpson((w) => 4 * (r * r - w * w), -r, r, INTEG_STEPS);
  const VsphereNumeric = simpson((w) => Math.PI * (r * r - w * w), -r, r, INTEG_STEPS);

  // 采样高度：截面正方形半边 a、方形/圆形截面积与逐层比值
  const samples = [];
  let pythErr = 0, squareErr = 0, circleErr = 0, layerRatioErr = 0;
  for (let i = 0; i < slices; i++) {
    const w = r * (2 * (i + 1) / (slices + 1) - 1);   // 落在 (-r, r)
    const a = Math.sqrt(Math.max(0, r * r - w * w));
    const Ssquare = 4 * a * a;
    const Scircle = Math.PI * a * a;
    const layerRatio = Scircle > 0 ? Ssquare / Scircle : STEINMETZ_RATIO;
    pythErr = Math.max(pythErr, Math.abs(a * a + w * w - r * r));
    squareErr = Math.max(squareErr, Math.abs(Ssquare - 4 * (r * r - w * w)));
    circleErr = Math.max(circleErr, Math.abs(Scircle - Math.PI * (r * r - w * w)));
    layerRatioErr = Math.max(layerRatioErr, Math.abs(layerRatio - STEINMETZ_RATIO));
    samples.push({
      w: r4(w), a: r4(a), Ssquare: r4(Ssquare), Scircle: r4(Scircle), layerRatio: r4(layerRatio),
    });
  }

  const tol = STEINMETZ_CHECK_EPS * 100 * Math.max(1, Vcap);
  const checks = {
    pythErr,
    squareAreaErr: squareErr,
    circleAreaErr: circleErr,
    layerRatioErr,
    capVolErr: Math.abs(Vcap - 16 * r * r * r / 3),
    sphereVolErr: Math.abs(Vsphere - 4 * Math.PI * r * r * r / 3),
    ratioErr: Math.abs(ratio - Math.PI / 4),
    cubeRatioErr: Math.abs(cubeRatio - 2 / 3),
    chainErr: Math.abs(Vsphere - (Math.PI / 4) * Vcap),
    numericCapErr: Math.abs(VcapNumeric - Vcap),
    numericSphereErr: Math.abs(VsphereNumeric - Vsphere),
  };
  for (const [key, val] of Object.entries(checks)) {
    const eps = key === 'numericCapErr' || key === 'numericSphereErr' ? tol * 100 : tol;
    if (val > eps) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, center, r, axis, mode, slices, samples,
    aMax: r, Vcap, Vsphere, Vcube, VcapNumeric, VsphereNumeric, ratio, cubeRatio, checks,
  };
}

export function resolveSteinmetz3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['capColor', 'sphereColor', 'squareColor', 'circleColor', 'axisColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = steinmetzGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const segments = c.segments === undefined ? STEINMETZ_SEGMENTS_DEFAULT : num(c.segments);
  if (segments === null || !Number.isInteger(segments) || segments < STEINMETZ_SEGMENTS_MIN || segments > STEINMETZ_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${STEINMETZ_SEGMENTS_MIN}~${STEINMETZ_SEGMENTS_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? STEINMETZ_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < STEINMETZ_VERTEX_SIZE_MIN || vertexSize > STEINMETZ_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${STEINMETZ_VERTEX_SIZE_MIN}~${STEINMETZ_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? STEINMETZ_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asCap', 'asCylinderEq', 'asSphere', 'asSquares', 'asCircles', 'asAxis', 'asVertices', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asCap: true,
    asCylinderEq: true,
    asSphere: geo.mode !== 'comparison',
    asSquares: geo.mode !== 'comparison',
    asCircles: geo.mode !== 'solid',
    asAxis: true,
    asVertices: true,
    asLabels: true,
    asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'stz3d' : c.id;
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

  const pal = STEINMETZ_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const capColor = color(c.capColor !== undefined ? c.capColor : colors[0], pal[0]);
  const sphereColor = color(c.sphereColor !== undefined ? c.sphereColor : colors[1], pal[1]);
  const squareColor = color(c.squareColor !== undefined ? c.squareColor : colors[2], pal[2]);
  const circleColor = color(c.circleColor !== undefined ? c.circleColor : colors[3], pal[3]);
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
  const C = geo.center;
  const r = geo.r;
  const axis = geo.axis;
  const W = (a, b, w) => localToWorld(axis, C, a, b, w);
  const lift = (q) => {
    const p = q.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift;
    return p;
  };

  /** 闭合折线圆：ptAt(theta) 返回局部 (a,b,w)，按 STEINMETZ_LOOP_STEPS 采样 */
  const addLoop = (ptAt, steps, col, pfx) => {
    const pts = [];
    for (let i = 0; i < steps; i++) pts.push(ptAt(2 * Math.PI * i / steps));
    for (let i = 0; i < steps; i++) {
      items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(pts[i]), r4Vec(pts[(i + 1) % steps]), col));
    }
  };
  /** 水平环（沿极轴偏移 w、半径 rho），用 segments 采样 */
  const addHorizRing = (rho, w, col, pfx) => {
    addLoop((phi) => [rho * Math.cos(phi), rho * Math.sin(phi), w], segments, col, pfx);
  };
  /** 方形截面：4 角 (±a,±a,w)，4 条边 */
  const addSquare = (a, w, col, pfx) => {
    const corners = [[a, a, w], [-a, a, w], [-a, -a, w], [a, -a, w]];
    for (let i = 0; i < 4; i++) {
      items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(corners[i]), r4Vec(corners[(i + 1) % 4]), col));
    }
  };

  // 极轴：沿极轴贯穿公共体
  if (flags.asAxis) {
    const span = r + 1;
    items.push(mkLine(nextId(`${stem}_axis`.slice(0, 64)),
      r4Vec(W(0, 0, -span)), r4Vec(W(0, 0, span)), axisColor));
  }

  // 两圆柱的赤道大圆（局部 XZ 平面与 YZ 平面内半径 r 的圆）
  if (flags.asCylinderEq) {
    addLoop((th) => [r * Math.cos(th), 0, r * Math.sin(th)], STEINMETZ_LOOP_STEPS, capColor, `${stem}_eqx`.slice(0, 58));
    addLoop((th) => [0, r * Math.cos(th), r * Math.sin(th)], STEINMETZ_LOOP_STEPS, capColor, `${stem}_eqy`.slice(0, 58));
  }

  // 牟合方盖交线：C₁∩C₂ 满足 a=b，即 (r cosθ, ±r cosθ, r sinθ) 两条椭圆
  if (flags.asCap) {
    addLoop((th) => [r * Math.cos(th), r * Math.cos(th), r * Math.sin(th)], STEINMETZ_LOOP_STEPS, capColor, `${stem}_cap1`.slice(0, 58));
    addLoop((th) => [r * Math.cos(th), -r * Math.cos(th), r * Math.sin(th)], STEINMETZ_LOOP_STEPS, capColor, `${stem}_cap2`.slice(0, 58));
    if (flags.asVertices) {
      items.push(mkPoint(nextId(`${stem}_vtop`.slice(0, 64)), r4Vec(W(0, 0, r)), capColor, vertexSize));
      items.push(mkPoint(nextId(`${stem}_vbot`.slice(0, 64)), r4Vec(W(0, 0, -r)), capColor, vertexSize));
    }
  }

  // 内切球线框：赤道大圆 + 经线 + 纬线圈（半径 r）
  if (flags.asSphere) {
    addHorizRing(r, 0, sphereColor, `${stem}_seq`.slice(0, 58));
    for (let m = 0; m < STEINMETZ_MERIDIANS; m++) {
      const phi = Math.PI * m / STEINMETZ_MERIDIANS;
      addLoop((th) => [r * Math.sin(th) * Math.cos(phi), r * Math.sin(th) * Math.sin(phi), r * Math.cos(th)], segments, sphereColor, `${stem}_smer${m}`.slice(0, 56));
    }
    for (let j = 1; j <= STEINMETZ_PARALLELS; j++) {
      const th = Math.PI * j / (STEINMETZ_PARALLELS + 1);
      addHorizRing(r * Math.sin(th), r * Math.cos(th), sphereColor, `${stem}_spar${j}`.slice(0, 56));
    }
  }

  // 采样截面：方形截面（4 边）+ 内切球圆形截面（同高度）
  if (flags.asSquares) {
    geo.samples.forEach((sm, i) => addSquare(sm.a, sm.w, squareColor, `${stem}_sq${i}`.slice(0, 56)));
  }
  if (flags.asCircles) {
    geo.samples.forEach((sm, i) => addHorizRing(sm.a, sm.w, circleColor, `${stem}_ci${i}`.slice(0, 56)));
  }

  // 标注
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lcap`.slice(0, 64)), '牟合方盖（两正交圆柱公共体）', r4Vec(lift(W(0, 0, r)))));
    items.push(mkLabel(nextId(`${stem}_lsq`.slice(0, 64)), '方形截面 S方=4(r²−w²)', r4Vec(lift(W(r, r, 0)))));
    items.push(mkLabel(nextId(`${stem}_lsp`.slice(0, 64)), '内切球截面 S球=π(r²−w²)', r4Vec(lift(W(-r, 0, 0)))));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = W(r, 0, r + labelLift * 2);
    const at = (n) => {
      const p = base.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(p);
    };
    items.push(mkLabel(nextId(`${stem}_rtitle`), `牟合方盖体积定理（半径 r=${r4(r)}，极轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rlayer`), `逐层 S方=4(r²−w²)、S球=π(r²−w²)，S方/S球=${r4(STEINMETZ_RATIO)}=4/π 恒定`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rcap`), `祖暅原理：V盖=16r³/3=${r4(geo.Vcap)}；数值积分=${r4(geo.VcapNumeric)}（残差=${geo.checks.numericCapErr.toExponential(1)}）`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rsph`), `V球=(π/4)V盖=4πr³/3=${r4(geo.Vsphere)}；数值积分=${r4(geo.VsphereNumeric)}（残差=${geo.checks.numericSphereErr.toExponential(1)}）`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rratio`), `V球:V盖=π:4；V盖=${r4(geo.cubeRatio)}=2/3 外接立方体(8r³=${r4(geo.Vcube)})`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(C), r: r4(r), axis, mode: geo.mode, slices: geo.slices,
      aMax: r4(geo.aMax), Vcap: r4(geo.Vcap), Vsphere: r4(geo.Vsphere), Vcube: r4(geo.Vcube),
      VcapNumeric: r4(geo.VcapNumeric), VsphereNumeric: r4(geo.VsphereNumeric),
      ratio: r4(geo.ratio), cubeRatio: r4(geo.cubeRatio),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      samples: geo.samples,
      capColor, sphereColor, squareColor, circleColor, axisColor, labelColor, colors, opacity: lineOpacity,
      segments, loops: STEINMETZ_LOOP_STEPS, vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
