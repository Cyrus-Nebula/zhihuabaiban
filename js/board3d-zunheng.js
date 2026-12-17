import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体画板「祖暅原理（卡瓦列里原理）· 球体积推导」（zunheng3d · D87 增量）。
 *
 * 与 js/board3d-{apollonius,platonicdihedral,disphenoid,inscribedtetra,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（祖暅原理 / Cavalieri's principle，刘徽—祖暅「幂势既同，则积不容异」）：
 *   取半径 R 的上半球（底面圆心 O，z∈[0,R]）。任一高度 z 的水平截面是半径
 *     r_H(z)=√(R²−z²) 的圆，截面积 S_H(z)=π(R²−z²)。
 *   另取底面半径 R、高 R 的外切圆柱，从中挖去顶点在 O、底面在 z=R（半径 R）的倒立圆锥。
 *   该圆锥在高度 z 的截面半径 r_K(z)=z，环形剩余截面积
 *     S_K(z)=πR²−πz²=π(R²−z²)=S_H(z)（逐高度恒等）。
 *   由祖暅原理，半球体积 = 圆柱体积 − 圆锥体积：
 *     V_柱=πR³，V_锥=(1/3)πR³，V_半球=(2/3)πR³，整球 V_球=(4/3)πR³。
 *
 * 守恒量（原子校验核心，全部纯函数完成）：
 *   - 逐采样高度截面积恒等：|S_H(z)−S_K(z)|≈0；
 *   - 半球截面勾股：r_H(z)²+z²=R²；
 *   - 圆锥截面半径线性：r_K(z)=z；
 *   - 体积恒等：V_柱−V_锥 = (2/3)πR³ = 解析半球体积；
 *   - 数值积分（复合 Simpson）：∫₀ᴿ π(R²−z²)dz ≈ (2/3)πR³；
 *   - 整球 = 2×半球 = (4/3)πR³。
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：sphere3d / solidmetrics3d 只画球或算外接球度量，sphericalcap3d /
 * spheresector3d 是球冠球缺，sectioncylinder3d / sectioncone3d 是单个截面；
 * zunheng3d 专补「祖暅原理 / 卡瓦列里原理 / 等高截面积恒等 / 球体积公式推导 /
 * 圆柱挖圆锥」考点，一次画出半球与对照体、等高截面圆与体积读数。2D 的圆面积不在本分支认识。
 */

/** 参数边界与默认 */
export const ZUHENG_R_DEFAULT = 2;
export const ZUHENG_R_MIN = 0.2;
export const ZUHENG_R_MAX = 20;
export const ZUHENG_CHECK_EPS = 1e-7;
export const ZUHENG_SEGMENTS_DEFAULT = 24;
export const ZUHENG_SEGMENTS_MIN = 8;
export const ZUHENG_SEGMENTS_MAX = 128;
export const ZUHENG_SLICES_DEFAULT = 4;
export const ZUHENG_SLICES_MIN = 1;
export const ZUHENG_SLICES_MAX = 12;
export const ZUHENG_LATITUDES = 4;         // 半球纬线圈数
export const ZUHENG_MERIDIANS = 8;         // 半球经线数
export const ZUHENG_ARC_STEPS = 12;        // 每条经线分段
export const ZUHENG_GENUS_LINES = 8;       // 圆柱母线 / 圆锥母线数
export const ZUHENG_VERTEX_SIZE_DEFAULT = 0.09;
export const ZUHENG_VERTEX_SIZE_MIN = 0.01;
export const ZUHENG_VERTEX_SIZE_MAX = 1;
export const ZUHENG_LABEL_LIFT_DEFAULT = 0.15;
export const ZUHENG_MODE_DEFAULT = 'both';
export const ZUHENG_MODES = Object.freeze(['both', 'hemisphere', 'comparison']);
/** 配色：半球线框 / 圆柱 / 圆锥 / 截面圆 / 轴线 / 标注 */
export const ZUHENG_COLORS = Object.freeze(['#94a3b8', '#0ea5e9', '#f59e0b', '#7c3aed', '#e11d48', '#222222']);

const DEFAULT_LABEL_COLOR = '#222222';
const INTEG_STEPS = 2000;

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseZuhengCenter(v) {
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

/**
 * 纯几何解：祖暅原理球体积推导。
 * 返回 { ok, center, R, mode, slices, shift, samples,
 *        Vcyl, Vcone, Vring, Vhemi, Vsphere, checks }。
 */
export function zuhengGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const center = c.center === undefined ? [0, 0, 0] : parseZuhengCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const R = c.radius === undefined ? ZUHENG_R_DEFAULT : num(c.radius);
  if (R === null || !Number.isFinite(R) || R < ZUHENG_R_MIN || R > ZUHENG_R_MAX) {
    return { ok: false, error: `radius 需为 ${ZUHENG_R_MIN}~${ZUHENG_R_MAX}` };
  }

  const mode = c.mode === undefined ? ZUHENG_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !ZUHENG_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/hemisphere/comparison' };

  const slices = c.slices === undefined ? ZUHENG_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < ZUHENG_SLICES_MIN || slices > ZUHENG_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${ZUHENG_SLICES_MIN}~${ZUHENG_SLICES_MAX} 整数` };
  }

  const R2 = R * R;
  const tol = ZUHENG_CHECK_EPS * 100 * Math.max(1, R2 * R);

  // 逐采样高度：半球截面积 S_H 与对照体环形截面积 S_K 恒等
  const samples = [];
  let sliceErr = 0;
  let pythagErr = 0;
  let coneLinearErr = 0;
  for (let i = 0; i < slices; i++) {
    const z = R * (i + 1) / (slices + 1);
    const rH = Math.sqrt(Math.max(0, R2 - z * z));
    const areaH = Math.PI * (R2 - z * z);
    const rOuter = R;
    const rInner = z;                       // 倒立圆锥在高度 z 的截面半径
    const areaRing = Math.PI * rOuter * rOuter - Math.PI * rInner * rInner;
    sliceErr = Math.max(sliceErr, Math.abs(areaH - areaRing));
    pythagErr = Math.max(pythagErr, Math.abs(rH * rH + z * z - R2));
    coneLinearErr = Math.max(coneLinearErr, Math.abs(rInner - z));
    samples.push({ z: r4(z), rH: r4(rH), areaH: r4(areaH), rOuter: r4(rOuter), rInner: r4(rInner), areaRing: r4(areaRing) });
  }

  // 体积：解析值与数值积分双路互校
  const Vcyl = Math.PI * R2 * R;
  const Vcone = Vcyl / 3;
  const Vring = Vcyl - Vcone;
  const Vhemi = (2 / 3) * Math.PI * R2 * R;
  const Vsphere = (4 / 3) * Math.PI * R2 * R;
  const VhemiNumeric = simpson((z) => Math.PI * (R2 - z * z), 0, R, INTEG_STEPS);

  const volumeErr = Math.abs(Vring - Vhemi);
  const integErr = Math.abs(VhemiNumeric - Vhemi);
  const sphereErr = Math.abs(Vsphere - 2 * Vhemi);

  const checks = { sliceErr, pythagErr, coneLinearErr, volumeErr, integErr, sphereErr };
  if (sliceErr > tol) return { ok: false, error: '等高截面积不恒等' };
  if (pythagErr > tol) return { ok: false, error: '半球截面勾股不成立' };
  if (coneLinearErr > tol) return { ok: false, error: '圆锥截面半径非线性' };
  if (volumeErr > tol) return { ok: false, error: '圆柱减圆锥体积不等于半球体积' };
  if (integErr > tol) return { ok: false, error: '数值积分不等于解析半球体积' };
  if (sphereErr > tol) return { ok: false, error: '整球体积不等于两倍半球体积' };

  const shift = [center[0] + R * 2.6, center[1], center[2]];
  return { ok: true, center, R, mode, slices, shift, samples, Vcyl, Vcone, Vring, Vhemi, Vsphere, VhemiNumeric, checks };
}

/** 由几何解生成画板图元：半球线框 + 圆柱挖圆锥对照体 + 等高截面圆 + 轴 + 标注与读数。 */
export function resolveZuheng3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['hemiColor', 'cylColor', 'coneColor', 'sliceColor', 'axisColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = zuhengGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const segments = c.segments === undefined ? ZUHENG_SEGMENTS_DEFAULT : num(c.segments);
  if (segments === null || !Number.isInteger(segments) || segments < ZUHENG_SEGMENTS_MIN || segments > ZUHENG_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${ZUHENG_SEGMENTS_MIN}~${ZUHENG_SEGMENTS_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? ZUHENG_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < ZUHENG_VERTEX_SIZE_MIN || vertexSize > ZUHENG_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${ZUHENG_VERTEX_SIZE_MIN}~${ZUHENG_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? ZUHENG_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asHemisphere', 'asComparison', 'asSlices', 'asAxis', 'asVertices', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asHemisphere: geo.mode !== 'comparison',
    asComparison: geo.mode !== 'hemisphere',
    asSlices: true, asAxis: true, asVertices: true, asLabels: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'zuh3d' : c.id;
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

  const pal = ZUHENG_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const hemiColor = color(c.hemiColor !== undefined ? c.hemiColor : colors[0], pal[0]);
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
  const liftZ = (q) => [q[0], q[1], q[2] + labelLift];

  const circlePts = (c0, radius) => {
    const pts = [];
    for (let i = 0; i < segments; i++) {
      const t = 2 * Math.PI * i / segments;
      pts.push([c0[0] + radius * Math.cos(t), c0[1] + radius * Math.sin(t), c0[2]]);
    }
    return pts;
  };
  const addCircle = (c0, radius, col, pfx) => {
    const pts = circlePts(c0, radius);
    for (let i = 0; i < segments; i++) {
      items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(pts[i]), r4Vec(pts[(i + 1) % segments]), col));
    }
  };

  // 半球线框：赤道圆 + 纬线圈 + 经线弧 + 顶点球
  if (flags.asHemisphere) {
    addCircle(O, R, hemiColor, `${stem}_heq`);
    for (let j = 1; j <= ZUHENG_LATITUDES; j++) {
      const z = R * j / (ZUHENG_LATITUDES + 1);
      const r = Math.sqrt(Math.max(0, R * R - z * z));
      addCircle([O[0], O[1], O[2] + z], r, hemiColor, `${stem}_hlat${j}`.slice(0, 60));
    }
    for (let m = 0; m < ZUHENG_MERIDIANS; m++) {
      const theta = 2 * Math.PI * m / ZUHENG_MERIDIANS;
      let prev = null;
      for (let k = 0; k <= ZUHENG_ARC_STEPS; k++) {
        const phi = (Math.PI / 2) * k / ZUHENG_ARC_STEPS;
        const p = [O[0] + R * Math.cos(phi) * Math.cos(theta), O[1] + R * Math.cos(phi) * Math.sin(theta), O[2] + R * Math.sin(phi)];
        if (prev !== null) items.push(mkLine(nextId(`${stem}_hm${m}_${k}`.slice(0, 64)), r4Vec(prev), r4Vec(p), hemiColor));
        prev = p;
      }
    }
    if (flags.asVertices) {
      items.push(mkPoint(nextId(`${stem}_hapex`.slice(0, 64)), r4Vec([O[0], O[1], O[2] + R]), hemiColor, vertexSize * 1.3));
    }
  }

  // 对照体：外切圆柱（上下底圆 + 母线）挖去倒立圆锥（顶点在底面圆心 + 母线）
  if (flags.asComparison) {
    addCircle(S, R, cylColor, `${stem}_cbot`);
    addCircle([S[0], S[1], S[2] + R], R, cylColor, `${stem}_ctop`);
    for (let m = 0; m < ZUHENG_GENUS_LINES; m++) {
      const t = 2 * Math.PI * m / ZUHENG_GENUS_LINES;
      const bx = S[0] + R * Math.cos(t);
      const by = S[1] + R * Math.sin(t);
      items.push(mkLine(nextId(`${stem}_cgen${m}`.slice(0, 64)), r4Vec([bx, by, S[2]]), r4Vec([bx, by, S[2] + R]), cylColor));
      items.push(mkLine(nextId(`${stem}_kgen${m}`.slice(0, 64)), r4Vec(S), r4Vec([bx, by, S[2] + R]), coneColor));
    }
    if (flags.asVertices) {
      items.push(mkPoint(nextId(`${stem}_kapex`.slice(0, 64)), r4Vec(S), coneColor, vertexSize * 1.3));
    }
  }

  // 等高截面圆：半球截面圆（半径 rH）与对照体环形（外 R、内 z），直观显示截面积恒等
  if (flags.asSlices) {
    geo.samples.forEach((s, i) => {
      const z = s.z;
      addCircle([O[0], O[1], O[2] + z], Math.sqrt(Math.max(0, R * R - z * z)), sliceColor, `${stem}_sh${i}`.slice(0, 60));
      if (flags.asComparison) {
        addCircle([S[0], S[1], S[2] + z], R, sliceColor, `${stem}_sko${i}`.slice(0, 58));
        addCircle([S[0], S[1], S[2] + z], z, coneColor, `${stem}_ski${i}`.slice(0, 58));
      }
    });
  }

  // 轴线：两者各一条竖直高
  if (flags.asAxis) {
    if (flags.asHemisphere) {
      items.push(mkLine(nextId(`${stem}_haxis`.slice(0, 64)), r4Vec(O), r4Vec([O[0], O[1], O[2] + R]), axisColor));
    }
    if (flags.asComparison) {
      items.push(mkLine(nextId(`${stem}_caxis`.slice(0, 64)), r4Vec(S), r4Vec([S[0], S[1], S[2] + R]), axisColor));
    }
  }

  // 顶点 / 圆心标注
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`.slice(0, 64)), 'O 半球底面圆心', r4Vec(liftZ(O))));
    if (flags.asHemisphere) {
      items.push(mkLabel(nextId(`${stem}_lS`.slice(0, 64)), 'S 半球顶点', r4Vec(liftZ([O[0], O[1], O[2] + R]))));
    }
    if (flags.asComparison) {
      items.push(mkLabel(nextId(`${stem}_lV`.slice(0, 64)), 'V 圆锥顶点', r4Vec(liftZ(S))));
      items.push(mkLabel(nextId(`${stem}_lA`.slice(0, 64)), '圆柱顶=圆锥底', r4Vec(liftZ([S[0], S[1], S[2] + R]))));
    }
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = [O[0], O[1], O[2] + R + labelLift];
    const at = (n) => r4Vec([base[0], base[1], base[2] + labelLift * n]);
    items.push(mkLabel(nextId(`${stem}_rbtitle`), `祖暅原理·球体积推导（R=${r4(R)}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rbslice`), `等高截面 S(z)=π(R²−z²)=πR²−πz²（逐层恒等，残差=${geo.checks.sliceErr.toExponential(1)}）`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rbvol`), `V柱=πR³=${r4(geo.Vcyl)}；V锥=⅓πR³=${r4(geo.Vcone)}；V柱−V锥=${r4(geo.Vring)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rbhemi`), `V半球=⅔πR³=${r4(geo.Vhemi)}（数值积分 ${r4(geo.VhemiNumeric)}）`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rbsphere`), `V球=⁴⁄₃πR³=${r4(geo.Vsphere)}（=2×V半球）`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(O), shift: r4Vec(S), R: r4(R), mode: geo.mode, slices: geo.slices,
      Vcyl: r4(geo.Vcyl), Vcone: r4(geo.Vcone), Vring: r4(geo.Vring),
      Vhemi: r4(geo.Vhemi), VhemiNumeric: r4(geo.VhemiNumeric), Vsphere: r4(geo.Vsphere),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      samples: geo.samples,
      hemiColor, cylColor, coneColor, sliceColor, axisColor, labelColor, colors, opacity: lineOpacity,
      segments, vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
