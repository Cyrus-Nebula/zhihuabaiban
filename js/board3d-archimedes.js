/**
 * 立体画板「阿基米德球体积定理 · 墓碑定理 2:3:1」（archimedes3d · D91 增量）。
 *
 * 与 js/board3d-{zunheng,zuhengsector,apollonius,platonicdihedral,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（阿基米德定理 / 墓碑定理，Cavalieri 等高截面）：
 *   半径 R 的球内切于底半径 R、高 2R 的圆柱；再取顶点在球心 O、上下底面半径 R、
 *   高各 R 的「双圆锥」（两个共顶点圆锥）。在距球心高度 w∈[−R,R] 的水平截面：
 *     球截面积     S球(w)=π(R²−w²)，截面半径 r球=√(R²−w²)；
 *     双圆锥截面积 S锥(w)=πw²，      截面半径 r锥=|w|（线性）；
 *     圆柱截面积   S柱(w)=πR²；
 *   逐高度恒等：S球(w)+S锥(w)=π(R²−w²)+πw²=πR²=S柱(w)（幂势既同，则积不容异）。
 *   于是 V球+V双锥=V柱：
 *     V双锥=2·(⅓πR²·R)=⅔πR³，V柱=2πR³，V球=⁴⁄₃πR³，
 *     V球 : V柱 : V双锥 = 2 : 3 : 1（墓碑上刻的比值）。
 *
 * 守恒量（原子校验核心，全部纯函数完成）：
 *   - 逐采样高度截面积恒等：|S球+S锥−S柱|≈0；
 *   - 球截面勾股：r球²+w²=R²；
 *   - 双圆锥截面半径线性：r锥=|w|；
 *   - 体积恒等：V球+V双锥 = V柱；
 *   - 数值积分（复合 Simpson）：∫₋ᴿᴿ π(R²−w²)dw ≈ ⁴⁄₃πR³；
 *   - 比值：V球/V柱=2/3、V双锥/V柱=1/3。
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：zunheng3d 只做「圆柱挖倒立圆锥 = 半球」的祖暅推导，
 * zuhengsector3d 做球扇形，solidmetrics3d 只算度量，sphericalcap3d 是球冠；
 * archimedes3d 专补「球内切圆柱 / 墓碑定理 2:3:1 / 球+双锥=柱 / 阿基米德体积比」考点，
 * 一次画出球、外切圆柱、双圆锥、等高截面圆、极轴与体积/比值读数。2D 圆面积不在本分支认识。
 */

import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/** 参数边界与默认 */
export const ARCHIMEDES_R_DEFAULT = 2;
export const ARCHIMEDES_R_MIN = 0.2;
export const ARCHIMEDES_R_MAX = 20;
export const ARCHIMEDES_CHECK_EPS = 1e-7;
export const ARCHIMEDES_SEGMENTS_DEFAULT = 24;
export const ARCHIMEDES_SEGMENTS_MIN = 8;
export const ARCHIMEDES_SEGMENTS_MAX = 128;
export const ARCHIMEDES_SLICES_DEFAULT = 4;
export const ARCHIMEDES_SLICES_MIN = 1;
export const ARCHIMEDES_SLICES_MAX = 12;
export const ARCHIMEDES_LATITUDES = 5;      // 球纬线圈数（上下对称）
export const ARCHIMEDES_MERIDIANS = 8;      // 球经线数
export const ARCHIMEDES_ARC_STEPS = 16;     // 每条经线分段（整条直径弧）
export const ARCHIMEDES_GENUS_LINES = 8;    // 圆柱母线 / 双圆锥母线数
export const ARCHIMEDES_VERTEX_SIZE_DEFAULT = 0.09;
export const ARCHIMEDES_VERTEX_SIZE_MIN = 0.01;
export const ARCHIMEDES_VERTEX_SIZE_MAX = 1;
export const ARCHIMEDES_LABEL_LIFT_DEFAULT = 0.15;
export const ARCHIMEDES_MODE_DEFAULT = 'both';
export const ARCHIMEDES_MODES = Object.freeze(['both', 'sphere', 'comparison']);
export const ARCHIMEDES_AXES = Object.freeze(['x', 'y', 'z']);
/** 配色：球线框 / 圆柱 / 双圆锥 / 截面圆 / 极轴（标注色单独） */
export const ARCHIMEDES_COLORS = Object.freeze(['#94a3b8', '#0ea5e9', '#f59e0b', '#7c3aed', '#e11d48', '#222222']);

const DEFAULT_LABEL_COLOR = '#222222';
const INTEG_STEPS = 2000;

const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseArchimedesCenter(v) {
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
 * 纯几何解：阿基米德球体积定理。
 * 返回 { ok, center, R, axis, mode, slices, shift, samples,
 *        Vsphere, Vcone, Vcyl, Vnumeric, checks }。
 */
export function archimedesGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const center = c.center === undefined ? [0, 0, 0] : parseArchimedesCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const R = c.radius === undefined ? ARCHIMEDES_R_DEFAULT : num(c.radius);
  if (R === null || !Number.isFinite(R) || R < ARCHIMEDES_R_MIN || R > ARCHIMEDES_R_MAX) {
    return { ok: false, error: `radius 需为 ${ARCHIMEDES_R_MIN}~${ARCHIMEDES_R_MAX}` };
  }

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !ARCHIMEDES_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? ARCHIMEDES_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !ARCHIMEDES_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/sphere/comparison' };

  const slices = c.slices === undefined ? ARCHIMEDES_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < ARCHIMEDES_SLICES_MIN || slices > ARCHIMEDES_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${ARCHIMEDES_SLICES_MIN}~${ARCHIMEDES_SLICES_MAX} 整数` };
  }

  const R2 = R * R;
  const tol = ARCHIMEDES_CHECK_EPS * 100 * Math.max(1, R2 * R);

  // 逐采样高度截面积：球 π(R²−w²) + 双锥 πw² = 圆柱 πR² 恒等
  const samples = [];
  let sliceErr = 0, pythagErr = 0, coneErr = 0;
  for (let i = 0; i < slices; i++) {
    const w = -R + 2 * R * (i + 1) / (slices + 1);
    const rSph = Math.sqrt(Math.max(0, R2 - w * w));
    const rCone = Math.abs(w);
    const areaSph = Math.PI * Math.max(0, R2 - w * w);
    const areaCone = Math.PI * w * w;
    const areaCyl = Math.PI * R2;
    sliceErr = Math.max(sliceErr, Math.abs(areaSph + areaCone - areaCyl));
    pythagErr = Math.max(pythagErr, Math.abs(rSph * rSph + w * w - R2));
    coneErr = Math.max(coneErr, Math.abs(rCone - Math.abs(w)));
    samples.push({
      w: r4(w), rSph: r4(rSph), areaSph: r4(areaSph),
      rCone: r4(rCone), areaCone: r4(areaCone), areaCyl: r4(areaCyl),
    });
  }

  // 体积四路互校：解析式、双锥+球=柱、Simpson 数值积分、2:3:1 比值
  const Vsphere = (4 / 3) * Math.PI * R2 * R;
  const Vcone = (2 / 3) * Math.PI * R2 * R;
  const Vcyl = 2 * Math.PI * R2 * R;
  const Vnumeric = simpson((w) => Math.PI * Math.max(0, R2 - w * w), -R, R, INTEG_STEPS);
  const checks = {
    sliceErr, pythagErr, coneErr,
    volErr: Math.abs(Vsphere + Vcone - Vcyl),
    numericErr: Math.abs(Vnumeric - Vsphere),
    ratioErr: Math.max(Math.abs(Vsphere / Vcyl - 2 / 3), Math.abs(Vcone / Vcyl - 1 / 3)),
  };
  if (sliceErr > tol || pythagErr > tol || coneErr > tol ||
      checks.volErr > tol || checks.numericErr > tol * 100 || checks.ratioErr > ARCHIMEDES_CHECK_EPS) {
    return { ok: false, error: '守恒校验失败：球+双锥≠圆柱或数值积分/比值不符' };
  }

  const perp = perpendicularDir(axis);
  const shift = [center[0] + perp[0] * R * 2.6, center[1] + perp[1] * R * 2.6, center[2] + perp[2] * R * 2.6];
  return {
    ok: true, center, R, axis, mode, slices, shift, samples,
    Vsphere, Vcone, Vcyl, Vnumeric, checks,
  };
}

export function resolveArchimedes3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['sphereColor', 'cylColor', 'coneColor', 'sliceColor', 'axisColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = archimedesGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const segments = c.segments === undefined ? ARCHIMEDES_SEGMENTS_DEFAULT : num(c.segments);
  if (segments === null || !Number.isInteger(segments) || segments < ARCHIMEDES_SEGMENTS_MIN || segments > ARCHIMEDES_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${ARCHIMEDES_SEGMENTS_MIN}~${ARCHIMEDES_SEGMENTS_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? ARCHIMEDES_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < ARCHIMEDES_VERTEX_SIZE_MIN || vertexSize > ARCHIMEDES_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${ARCHIMEDES_VERTEX_SIZE_MIN}~${ARCHIMEDES_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? ARCHIMEDES_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asSphere', 'asComparison', 'asSlices', 'asAxis', 'asVertices', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asSphere: geo.mode !== 'comparison',
    asComparison: geo.mode !== 'sphere',
    asSlices: true, asAxis: true, asVertices: true, asLabels: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'arch3d' : c.id;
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

  const pal = ARCHIMEDES_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const sphereColor = color(c.sphereColor !== undefined ? c.sphereColor : colors[0], pal[0]);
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
  const axis = geo.axis;
  const W = (c0, a, b, w) => localToWorld(axis, c0, a, b, w);
  const lift = (q) => {
    const p = q.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift;
    return p;
  };

  const addCircle = (c0, radius, col, pfx) => {
    const pts = [];
    for (let i = 0; i < segments; i++) {
      const t = 2 * Math.PI * i / segments;
      pts.push(W(c0, radius * Math.cos(t), radius * Math.sin(t), 0));
    }
    for (let i = 0; i < segments; i++) {
      items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(pts[i]), r4Vec(pts[(i + 1) % segments]), col));
    }
  };

  // 球线框：赤道圆 + 上下对称纬线圈 + 经线弧 + 两极顶点
  if (flags.asSphere) {
    addCircle(O, R, sphereColor, `${stem}_seq`);
    for (let j = 1; j <= ARCHIMEDES_LATITUDES; j++) {
      const w = R * j / (ARCHIMEDES_LATITUDES + 1);
      const r = Math.sqrt(Math.max(0, R * R - w * w));
      addCircle(W(O, 0, 0, w), r, sphereColor, `${stem}_slatp${j}`.slice(0, 58));
      addCircle(W(O, 0, 0, -w), r, sphereColor, `${stem}_slatm${j}`.slice(0, 58));
    }
    for (let m = 0; m < ARCHIMEDES_MERIDIANS; m++) {
      const theta = 2 * Math.PI * m / ARCHIMEDES_MERIDIANS;
      let prev = null;
      for (let k = 0; k <= ARCHIMEDES_ARC_STEPS; k++) {
        const phi = -Math.PI / 2 + Math.PI * k / ARCHIMEDES_ARC_STEPS;
        const p = W(O, R * Math.cos(phi) * Math.cos(theta), R * Math.cos(phi) * Math.sin(theta), R * Math.sin(phi));
        if (prev !== null) items.push(mkLine(nextId(`${stem}_sm${m}_${k}`.slice(0, 64)), r4Vec(prev), r4Vec(p), sphereColor));
        prev = p;
      }
    }
    if (flags.asVertices) {
      items.push(mkPoint(nextId(`${stem}_stop`.slice(0, 64)), r4Vec(W(O, 0, 0, R)), sphereColor, vertexSize * 1.3));
      items.push(mkPoint(nextId(`${stem}_sbot`.slice(0, 64)), r4Vec(W(O, 0, 0, -R)), sphereColor, vertexSize * 1.3));
    }
  }

  // 对照体：外切圆柱（上下底圆 + 母线） + 双圆锥（共顶点 O、上下底圆 + 母线）
  if (flags.asComparison) {
    addCircle(W(S, 0, 0, -R), R, cylColor, `${stem}_ybot`);
    addCircle(W(S, 0, 0, R), R, cylColor, `${stem}_ytop`);
    addCircle(W(S, 0, 0, -R), R, coneColor, `${stem}_kbot`);
    addCircle(W(S, 0, 0, R), R, coneColor, `${stem}_ktop`);
    for (let m = 0; m < ARCHIMEDES_GENUS_LINES; m++) {
      const t = 2 * Math.PI * m / ARCHIMEDES_GENUS_LINES;
      const a = R * Math.cos(t), b = R * Math.sin(t);
      items.push(mkLine(nextId(`${stem}_ygen${m}`.slice(0, 64)), r4Vec(W(S, a, b, -R)), r4Vec(W(S, a, b, R)), cylColor));
      items.push(mkLine(nextId(`${stem}_kgenb${m}`.slice(0, 62)), r4Vec(W(S, 0, 0, 0)), r4Vec(W(S, a, b, -R)), coneColor));
      items.push(mkLine(nextId(`${stem}_kgent${m}`.slice(0, 62)), r4Vec(W(S, 0, 0, 0)), r4Vec(W(S, a, b, R)), coneColor));
    }
    if (flags.asVertices) {
      items.push(mkPoint(nextId(`${stem}_kapex`.slice(0, 64)), r4Vec(W(S, 0, 0, 0)), coneColor, vertexSize * 1.3));
    }
  }

  // 等高截面圆：球截面 r球、对照体圆柱截面 R 与双圆锥截面 r锥
  if (flags.asSlices) {
    geo.samples.forEach((s, i) => {
      const w = s.w;
      addCircle(W(O, 0, 0, w), Math.sqrt(Math.max(0, R * R - w * w)), sliceColor, `${stem}_asp${i}`.slice(0, 60));
      if (flags.asComparison) {
        addCircle(W(S, 0, 0, w), R, sliceColor, `${stem}_ayo${i}`.slice(0, 60));
        addCircle(W(S, 0, 0, w), Math.abs(w), coneColor, `${stem}_aki${i}`.slice(0, 60));
      }
    });
  }

  // 极轴：球与对照体各一条（贯穿 −R..R）
  if (flags.asAxis) {
    if (flags.asSphere) {
      items.push(mkLine(nextId(`${stem}_saxis`.slice(0, 64)), r4Vec(W(O, 0, 0, -R)), r4Vec(W(O, 0, 0, R)), axisColor));
    }
    if (flags.asComparison) {
      items.push(mkLine(nextId(`${stem}_yaxis`.slice(0, 64)), r4Vec(W(S, 0, 0, -R)), r4Vec(W(S, 0, 0, R)), axisColor));
    }
  }

  // 顶点 / 球心标注
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`.slice(0, 64)), 'O 球心/双锥公共顶点', r4Vec(lift(O))));
    items.push(mkLabel(nextId(`${stem}_lTop`.slice(0, 64)), '球顶 w=R', r4Vec(lift(W(O, 0, 0, R)))));
    if (flags.asComparison) {
      items.push(mkLabel(nextId(`${stem}_lY`.slice(0, 64)), '外切圆柱（底半径 R 高 2R）', r4Vec(lift(W(S, 0, 0, R)))));
    }
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = W(O, 0, 0, R + labelLift * 2);
    const at = (n) => {
      const p = base.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(p);
    };
    items.push(mkLabel(nextId(`${stem}_rbtitle`), `阿基米德球体积定理·墓碑 2:3:1（R=${r4(R)}，轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rbslice`), `等高截面 S球=π(R²−w²)、S锥=πw²，S球+S锥=πR²=S柱（残差=${geo.checks.sliceErr.toExponential(1)}）`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rbvol`), `V球=⁴⁄₃πR³=${r4(geo.Vsphere)}；V柱=2πR³=${r4(geo.Vcyl)}；V双锥=⅔πR³=${r4(geo.Vcone)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rbratio`), `V球:V柱:V双锥 = 2:3:1；V球+V双锥=${r4(geo.Vsphere + geo.Vcone)}=V柱=${r4(geo.Vcyl)}`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rbnum`), `Simpson 数值积分 ∫₋ᴿᴿ S球(w)dw=${r4(geo.Vnumeric)}≈V球；勾股/线性残差≈0`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(O), shift: r4Vec(S), R: r4(R), axis, mode: geo.mode, slices: geo.slices,
      Vsphere: r4(geo.Vsphere), Vcone: r4(geo.Vcone), Vcyl: r4(geo.Vcyl), Vnumeric: r4(geo.Vnumeric),
      ratio: '2:3:1',
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      samples: geo.samples,
      sphereColor, cylColor, coneColor, sliceColor, axisColor, labelColor, colors, opacity: lineOpacity,
      segments, vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
