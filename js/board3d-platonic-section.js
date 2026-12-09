/**
 * 立体画板「五种柏拉图立体截面对照表（sectionplatonic3d）」纯函数语义层（D59 增量）
 *
 * 与 js/board3d-section*.js 同口径：不 import three、不碰 DOM、不调用任何画板 api，
 * 是**纯函数**，可在 Node 无头环境直接回归；全程只读入参，输出全新对象 / 数组。
 *
 * 作用：给一个统一的截平面（法向 normal + 相对 center 的有向距离 height，
 * 也可用 point 代替），一次把五种柏拉图立体（正四面体 / 正方体 / 正八面体 /
 * 正十二面体 / 正二十面体）按相同外接球半径 radius 并排画出各自截口，并标出
 * 边数 n、截面面积 S、归一化面积 S/radius²、周长 L、棱长 a、体积 V 与 V−E+F=2。
 *
 * 关键设计：**复用**五个既有截面模块的 sectionXXXGeometry() 纯函数（它们已经
 * 完成 Newell/shoelace 面积双算、交点恒在截平面与棱上的原子校验），本模块只做
 * 统一参数归一化、并排布局与读数标注，不再重复造轮子、不改任何既有模块。
 *
 * 与既有命令的区别：sectiontetrahedron3d / sectioncuboid3d / sectionoctahedron3d /
 * sectiondodecahedron3d / sectionicosahedron3d 每次只画一种立体，要横向对比需人工
 * 拼五次；polyhedron3d 只画线框不截；solidmetrics3d 只报内外接球与棱长不截；
 * 本命令直接给出「同一截平面下五种柏拉图立体的截面对照表」。
 */

import { COORD_LIMIT, num, isId, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

import { sectionTetrahedronGeometry, TETRA_EDGES } from './board3d-sectiontetrahedron.js';
import { sectionCuboidGeometry, BOX_EDGES } from './board3d-sectioncuboid.js';
import { sectionOctahedronGeometry, OCTA_EDGES } from './board3d-sectionoctahedron.js';
import { sectionDodecahedronGeometry, dodecahedronVolume, DODECA_EDGES } from './board3d-sectiondodecahedron.js';
import { sectionIcosahedronGeometry, ICOSA_EDGES } from './board3d-sectionicosahedron.js';

const DEFAULT_COLOR = '#2b7fd4';
const DEFAULT_SOLID_COLOR = '#9fb2ce';
const DEFAULT_SECTION_COLOR = '#e0a020';
const DEFAULT_AXIS_COLOR = '#7a8aa0';
const DEFAULT_LABEL_COLOR = '#d04040';

const PHI = (1 + Math.sqrt(5)) / 2;
const ICOSA_A_COEFF = 4 / Math.sqrt(10 + 2 * Math.sqrt(5));

/** 统一参数约束 */
export const SECTIONPLATONIC3D_RADIUS_MIN = 0.01;
export const SECTIONPLATONIC3D_RADIUS_MAX = COORD_LIMIT;
export const SECTIONPLATONIC3D_HEIGHT_MAX = COORD_LIMIT;
export const SECTIONPLATONIC3D_VERTEX_SIZE_MIN = 0.01;
export const SECTIONPLATONIC3D_VERTEX_SIZE_MAX = 1;
export const SECTIONPLATONIC3D_VERTEX_SIZE_DEFAULT = 0.1;
export const SECTIONPLATONIC3D_SPACING_MIN = 0.01;
export const SECTIONPLATONIC3D_SPACING_MAX = COORD_LIMIT;
export const SECTIONPLATONIC3D_MAX_SEGMENTS = 4096;
export const SECTIONPLATONIC3D_RADIUS_DEFAULT = 1;
export const SECTIONPLATONIC3D_HEIGHT_DEFAULT = 0;
export const SECTIONPLATONIC3D_DEFAULT_NORMAL = Object.freeze([1, 1, 1]);
export const SECTIONPLATONIC3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);

/** 五种柏拉图立体的规格表（顶点数 / 棱数 / 面数满足 V−E+F=2） */
export const PLATONIC_KINDS = Object.freeze(['tetra', 'cube', 'octa', 'dodeca', 'icosa']);

const SPECS = Object.freeze([
  Object.freeze({
    kind: 'tetra', name: '正四面体', short: '四', vertexCount: 4, edgeCount: 6, faceCount: 4,
    edges: TETRA_EDGES,
    edgeLength: (R) => 2 * Math.sqrt(6) * R / 3,
    volume: (R) => 8 * Math.sqrt(3) * R * R * R / 27,
    geom: (c) => sectionTetrahedronGeometry(c),
  }),
  Object.freeze({
    kind: 'cube', name: '正方体', short: '六', vertexCount: 8, edgeCount: 12, faceCount: 6,
    edges: BOX_EDGES,
    edgeLength: (R) => 2 * R / Math.sqrt(3),
    volume: (R) => 8 * Math.sqrt(3) * R * R * R / 9,
    geom: (c) => sectionCuboidGeometry(c),
  }),
  Object.freeze({
    kind: 'octa', name: '正八面体', short: '八', vertexCount: 6, edgeCount: 12, faceCount: 8,
    edges: OCTA_EDGES,
    edgeLength: (R) => Math.sqrt(2) * R,
    volume: (R) => 4 * R * R * R / 3,
    geom: (c) => sectionOctahedronGeometry(c),
  }),
  Object.freeze({
    kind: 'dodeca', name: '正十二面体', short: '十二', vertexCount: 20, edgeCount: 30, faceCount: 12,
    edges: DODECA_EDGES,
    edgeLength: (R) => 2 * R / (PHI * Math.sqrt(3)),
    volume: (R) => dodecahedronVolume(R),
    geom: (c) => sectionDodecahedronGeometry(c),
  }),
  Object.freeze({
    kind: 'icosa', name: '正二十面体', short: '二十', vertexCount: 12, edgeCount: 30, faceCount: 20,
    edges: ICOSA_EDGES,
    edgeLength: (R) => ICOSA_A_COEFF * R,
    volume: (R) => (5 / 12) * (3 + Math.sqrt(5)) * Math.pow(ICOSA_A_COEFF * R, 3),
    geom: (c) => sectionIcosahedronGeometry(c),
  }),
]);

const REL_TOL = 0.02;

/* ---------- 纯向量工具（局部定义，不依赖外部未导出函数） ---------- */
function parsePoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.some((x) => x === null) ? null : out;
}
function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function unit(a) {
  const m = Math.sqrt(dot3(a, a));
  return m > 1e-9 ? [a[0] / m, a[1] / m, a[2] / m] : null;
}
function r4Vec(v) { return [r4(v[0]), r4(v[1]), r4(v[2])]; }

/**
 * 五种柏拉图立体在同一截平面下的对照解（纯函数，不含画板对象）。
 * @param {Object} cmd 形如 {center,radius,normal,height} 或 {center,radius,normal,point}
 * @returns {{ok:boolean,error?:string,rows?:Array,...}}
 */
export function platonicSectionCompare(cmd) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const center = cmd.center === undefined ? SECTIONPLATONIC3D_DEFAULT_CENTER.slice() : parsePoint(cmd.center);
  if (!center) return { ok: false, error: 'center 必须是三维坐标' };

  const radius = num(cmd.radius === undefined ? SECTIONPLATONIC3D_RADIUS_DEFAULT : cmd.radius);
  if (radius === null || radius < SECTIONPLATONIC3D_RADIUS_MIN || radius > SECTIONPLATONIC3D_RADIUS_MAX) {
    return { ok: false, error: `radius 需为 ${SECTIONPLATONIC3D_RADIUS_MIN}~${SECTIONPLATONIC3D_RADIUS_MAX}` };
  }

  const normalIn = cmd.normal === undefined ? SECTIONPLATONIC3D_DEFAULT_NORMAL.slice() : parsePoint(cmd.normal);
  const n = normalIn && unit(normalIn);
  if (!n) return { ok: false, error: 'normal 必须是非零三维向量' };

  let height;
  if (cmd.point !== undefined) {
    const point = parsePoint(cmd.point);
    if (!point) return { ok: false, error: 'point 必须是三维坐标' };
    height = dot3(n, sub3(point, center));
  } else {
    height = num(cmd.height === undefined ? SECTIONPLATONIC3D_HEIGHT_DEFAULT : cmd.height);
  }
  if (height === null || Math.abs(height) > SECTIONPLATONIC3D_HEIGHT_MAX) {
    return { ok: false, error: `height 需为有限数且 |height|≤${SECTIONPLATONIC3D_HEIGHT_MAX}` };
  }

  const origin = [0, 0, 0];
  const tol = REL_TOL * Math.max(1, radius, Math.abs(height));
  const areaTol = REL_TOL * Math.max(1, radius * radius);
  const rows = [];

  for (const spec of SPECS) {
    // 正方体用 size（外接球半径 R → 棱长 2R/√3），其余四种用 radius。
    const geomCmd = spec.kind === 'cube'
      ? { center: origin, size: [2 * radius / Math.sqrt(3), 2 * radius / Math.sqrt(3), 2 * radius / Math.sqrt(3)], normal: n, height }
      : { center: origin, radius, normal: n, height };
    const g = spec.geom(geomCmd);
    if (!g.ok) return { ok: false, error: `${spec.name} 截面失败：${g.error}` };
    if (!(g.area > 1e-6) || !(g.perimeter > 1e-6)) return { ok: false, error: `${spec.name} 截面退化` };
    if (Math.abs(g.area - g.area2) > areaTol) return { ok: false, error: `${spec.name} 面积双算不一致` };
    if (spec.vertexCount - spec.edgeCount + spec.faceCount !== 2) return { ok: false, error: `${spec.name} 欧拉公式不成立` };
    for (const p of g.points) {
      if (Math.abs(dot3(n, p) - height) > tol) return { ok: false, error: `${spec.name} 截面顶点不落在截平面上` };
    }

    const volume = spec.volume(radius);
    if (!Number.isFinite(volume) || volume <= 0) return { ok: false, error: `${spec.name} 体积非法` };
    // 正方体体积与 sectionCuboidGeometry 的 size 乘积交叉核对。
    if (spec.kind === 'cube' && Math.abs(volume - g.volume) > areaTol * Math.max(1, radius)) {
      return { ok: false, error: '正方体体积两式交叉校验失败' };
    }

    rows.push(Object.freeze({
      kind: spec.kind, name: spec.name, short: spec.short,
      vertexCount: spec.vertexCount, edgeCount: spec.edgeCount, faceCount: spec.faceCount,
      euler: spec.vertexCount - spec.edgeCount + spec.faceCount,
      edges: spec.edges,
      edgeLength: spec.edgeLength(radius), volume,
      sides: g.sides, sidesName: g.sidesName,
      area: g.area, area2: g.area2, perimeter: g.perimeter,
      normArea: g.area / (radius * radius), normPerimeter: g.perimeter / radius,
      center: g.center, normal: g.normal, height: g.height,
      sectionCenter: g.sectionCenter, vertices: g.vertices, section: g.points,
    }));
  }

  return {
    ok: true, center, radius, normal: n, height, rows: Object.freeze(rows),
    kinds: PLATONIC_KINDS,
  };
}

/**
 * 由对照解生成画板图元（line / point / label），纯函数、零副作用。
 * 五种立体沿 X 轴并排布置，间距 spacing（默认 3.4·radius）。
 */
export function resolvePlatonicSection3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'spl' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const g = platonicSectionCompare(cmd);
  if (!g.ok) return { ok: false, error: g.error };

  const vs = num(cmd.vertexSize === undefined ? SECTIONPLATONIC3D_VERTEX_SIZE_DEFAULT : cmd.vertexSize);
  if (vs === null || vs < SECTIONPLATONIC3D_VERTEX_SIZE_MIN || vs > SECTIONPLATONIC3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${SECTIONPLATONIC3D_VERTEX_SIZE_MIN}~${SECTIONPLATONIC3D_VERTEX_SIZE_MAX}` };
  }
  const vertexSize = r4(vs);

  const spacing = num(cmd.spacing === undefined ? 3.4 * g.radius : cmd.spacing);
  if (spacing === null || spacing < SECTIONPLATONIC3D_SPACING_MIN || spacing > SECTIONPLATONIC3D_SPACING_MAX) {
    return { ok: false, error: `spacing 需为 ${SECTIONPLATONIC3D_SPACING_MIN}~${SECTIONPLATONIC3D_SPACING_MAX}` };
  }

  const boolFields = [
    'asSolids', 'asSection', 'asPerp', 'asPoints', 'asTable',
    'labelSides', 'labelArea', 'labelNormArea', 'labelVertices', 'labelEuler',
  ];
  const boolDefaults = {
    asSolids: true, asSection: true, asPerp: true, asPoints: false, asTable: true,
    labelSides: true, labelArea: true, labelNormArea: true, labelVertices: false, labelEuler: false,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!flags.asSolids && !flags.asSection && !flags.asPerp && !flags.asTable) {
    return { ok: false, error: 'asSolids / asSection / asPerp / asTable 至少开一个' };
  }

  for (const f of ['color', 'solidColor', 'sectionColor', 'axisColor', 'labelColor']) {
    if (cmd[f] !== undefined && typeof cmd[f] !== 'string') return { ok: false, error: `${f} 必须是颜色字符串` };
  }
  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };

  const lineColor = color(cmd.color, DEFAULT_COLOR);
  const solidColor = color(cmd.solidColor, DEFAULT_SOLID_COLOR);
  const sectionColor = color(cmd.sectionColor, DEFAULT_SECTION_COLOR);
  const axisColor = color(cmd.axisColor, DEFAULT_AXIS_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  const solidLines = flags.asSolids ? g.rows.reduce((s, r) => s + r.edges.length, 0) : 0;
  const secLines = flags.asSection ? g.rows.reduce((s, r) => s + r.sides, 0) : 0;
  const auxLines = flags.asPerp ? g.rows.length : 0;
  const lineCount = solidLines + secLines + auxLines;
  if (lineCount > SECTIONPLATONIC3D_MAX_SEGMENTS) {
    return { ok: false, error: `线段总数 ${lineCount} 超过上限 ${SECTIONPLATONIC3D_MAX_SEGMENTS}` };
  }

  const stem = prefix.slice(0, 54);
  const used = new Set(
    (state && Array.isArray(state.objects) ? state.objects : [])
      .map((o) => o && o.id).filter(Boolean),
  );
  const nextId = (want) => {
    const w = want.slice(0, 64);
    if (!used.has(w)) { used.add(w); return w; }
    let k = 2;
    let cand = `${w.slice(0, 56)}_${k}`.slice(0, 64);
    while (used.has(cand)) { cand = `${w.slice(0, 56)}_${++k}`.slice(0, 64); }
    used.add(cand);
    return cand;
  };

  const mkLine = (id, p1, p2, col = lineColor) => ({
    id, type: 'line', text: '', color: col, opacity: lineOpacity,
    pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1],
    p: { x1: p1[0], y1: p1[1], z1: p1[2], x2: p2[0], y2: p2[1], z2: p2[2] },
  });
  const mkPoint = (id, q, col = sectionColor) => ({
    id, type: 'point', text: '', color: col, opacity: lineOpacity,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: { s: vertexSize },
  });
  const mkLabel = (id, text, q) => ({
    id, type: 'label', text, color: labelColor, opacity: 1,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: {},
  });

  const items = [];
  const tableParts = [];
  const labelLift = 0.35 * Math.max(1, g.radius);

  for (let i = 0; i < g.rows.length; i++) {
    const row = g.rows[i];
    const off = [(i - 2) * spacing, 0, 0];
    const shift = (p) => [p[0] + off[0], p[1] + off[1], p[2] + off[2]];
    const O = r4Vec(shift(row.center));
    const QC = r4Vec(shift(row.sectionCenter));
    const SEC = row.section.map((p) => r4Vec(shift(p)));
    const VERTS = row.vertices.map((p) => r4Vec(shift(p)));

    if (flags.asSolids) {
      for (let j = 0; j < row.edges.length; j++) {
        const [a, b] = row.edges[j];
        items.push(mkLine(nextId(`${stem}_${row.kind}_e${j}`), VERTS[a], VERTS[b], solidColor));
      }
    }
    if (flags.asSection) {
      for (let j = 0; j < row.sides; j++) {
        items.push(mkLine(nextId(`${stem}_${row.kind}_s${j}`), SEC[j], SEC[(j + 1) % row.sides], sectionColor));
      }
    }
    if (flags.asPerp) {
      items.push(mkLine(nextId(`${stem}_${row.kind}_ax`), O, QC, axisColor));
    }
    if (flags.asPoints) {
      for (let j = 0; j < row.sides; j++) items.push(mkPoint(nextId(`${stem}_${row.kind}_p${j}`), SEC[j]));
    }

    const parts = [];
    if (flags.labelSides) parts.push(`n=${row.sides}`);
    if (flags.labelArea) parts.push(`S=${r4(row.area)}`);
    if (flags.labelNormArea) parts.push(`S/R²=${r4(row.normArea)}`);
    if (flags.labelEuler) parts.push(`V−E+F=${row.euler}`);
    if (parts.length) {
      items.push(mkLabel(nextId(`${stem}_${row.kind}_lbl`), `${row.name} ${parts.join(' · ')}`, [QC[0], QC[1], QC[2] + labelLift]));
    }
    if (flags.labelVertices) {
      const abc = 'ABCDEFGHIJKL';
      for (let j = 0; j < row.sides && j < abc.length; j++) {
        items.push(mkLabel(nextId(`${stem}_${row.kind}_v${j}`), abc[j], [SEC[j][0], SEC[j][1], SEC[j][2] + labelLift * 0.4]));
      }
    }
    tableParts.push(`${row.short}:${row.sides}/${r4(row.normArea)}`);
  }

  if (flags.asTable) {
    items.push(mkLabel(
      nextId(`${stem}_table`),
      `柏拉图立体截面对照 n/S/R² ${tableParts.join('  ')}`,
      [g.center[0], g.center[1], g.center[2] + 1.6 * Math.max(1, g.radius)],
    ));
  }

  const summaryRows = g.rows.map((r) => Object.freeze({
    kind: r.kind, name: r.name, sides: r.sides, sidesName: r.sidesName,
    area: r4(r.area), normArea: r4(r.normArea), perimeter: r4(r.perimeter),
    edgeLength: r4(r.edgeLength), volume: r4(r.volume),
    vertexCount: r.vertexCount, edgeCount: r.edgeCount, faceCount: r.faceCount, euler: r.euler,
  }));

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(g.center), radius: r4(g.radius),
      normal: r4Vec(g.normal), height: r4(g.height), spacing: r4(spacing),
      rows: Object.freeze(summaryRows), rowCount: g.rows.length,
      asSolids: flags.asSolids, asSection: flags.asSection, asPerp: flags.asPerp,
      asPoints: flags.asPoints, asTable: flags.asTable,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      segmentCount: items.filter((it) => it.type === 'line').length,
      itemCount: items.length,
      color: lineColor, solidColor, sectionColor, axisColor, labelColor, opacity: lineOpacity,
    },
  };
}
