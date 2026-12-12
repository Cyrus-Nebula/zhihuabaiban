import { COORD_LIMIT, num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「四面体中点截面 · 中点八面体体积四分割（medialtetrahedron3d · D70）」纯函数语义层。
 *
 * 与 js/board3d-tetrahedronvolume.js / -cubeballs.js / -tetrahedronortho.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（四面体四顶点 P0..P3，六棱中点 Mij=(Pi+Pj)/2）：
 *   原体积      V = |det(P1−P0, P2−P0, P3−P0)|/6
 *   四个角四面体  顶点 Pi 与其相邻三棱中点，各与原件关于 Pi 位似、比 1:2 ⇒ 体积各 V/8
 *   中点八面体   六棱中点为顶点、中心 G=(P0+P1+P2+P3)/4，沿 8 个三角面用 G 各切一锥
 *              ⇒ 体积 V/2（每个锥 V/16）
 *   四分割守恒   V = 4·(V/8) + V/2
 *   中点棱       八面体 12 条棱恰为原 6 棱各取一半、每棱出现两次（中位线定理）。
 *
 * 守恒（任一失败整条零副作用拒绝）：
 *   四点不共面（V>0）；四角四面体体积各=V/8；八面体体积=V/2（8 锥独立求和）；
 *   四分割守恒；八面体 12 棱长度多重集 = 原 6 棱长度减半各两次；平移不变、缩放 k³。
 *
 * 与既有命令区别：
 *   - tetrahedronortho3d：只处理「正四面体对棱垂直 + 对棱中点连线」，不画中点八面体、不验体积；
 *   - tetrahedronvolume3d：只求任意四面体体积与混合积，不取中点、不分割；
 *   - centroid3d：只求重心/中线并按 V/4 核子四面体；
 *   - cubeballs3d：只处理正方体三球切接。
 *   medialtetrahedron3d 专补「四面体六棱中点 / 中点八面体体积平分 V/2 / 四角各 V/8」考点。
 */

/** 顶点小球半径 */
export const MT3D_VERTEX_SIZE_MIN = 0.01;
export const MT3D_VERTEX_SIZE_MAX = 1;
export const MT3D_VERTEX_SIZE_DEFAULT = 0.1;
/** 退化/守恒判定容差 */
export const MT3D_DEGENERATE_EPS = 1e-9;
export const MT3D_CHECK_EPS = 1e-6;
/** 默认直角单位四面体：体积 1/6、混合积 1 */
export const MT3D_DEFAULT_P0 = Object.freeze([0, 0, 0]);
export const MT3D_DEFAULT_P1 = Object.freeze([1, 0, 0]);
export const MT3D_DEFAULT_P2 = Object.freeze([0, 1, 0]);
export const MT3D_DEFAULT_P3 = Object.freeze([0, 0, 1]);

const DEFAULT_EDGE_COLOR = '#94a3b8';
const DEFAULT_OCTA_COLOR = '#7c3aed';
const DEFAULT_VERTEX_COLOR = '#222222';
const DEFAULT_MID_COLOR = '#e11d48';
const DEFAULT_LABEL_COLOR = '#111827';
const LABEL_LIFT = 0.12;

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const det3 = (a, b, c) => dot3(a, cross3(b, c));
const len3 = (a) => Math.sqrt(dot3(a, a));
const dist3 = (a, b) => len3(sub3(a, b));
/** 四面体体积 = |det(b−a, c−a, d−a)|/6 */
const tetVol = (a, b, c, d) => Math.abs(det3(sub3(b, a), sub3(c, a), sub3(d, a))) / 6;
const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseMT3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 六条棱的端点索引（顺序固定，中点索引亦按此序 0..5） */
export const MT3D_EDGE_INDEX = Object.freeze([
  [0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3],
]);
/** 六棱中点名，对应 MT3D_EDGE_INDEX 次序 */
export const MT3D_MID_NAMES = Object.freeze(['M01', 'M02', 'M03', 'M12', 'M13', 'M23']);
/** 四个角四面体：每项 [顶点索引, 相邻三棱的中点索引×3] */
export const MT3D_CORNER_FACES = Object.freeze([
  Object.freeze([0, 0, 1, 2]), // P0 邻棱 01/02/03
  Object.freeze([1, 0, 3, 4]), // P1 邻棱 01/12/13
  Object.freeze([2, 1, 3, 5]), // P2 邻棱 02/12/23
  Object.freeze([3, 2, 4, 5]), // P3 邻棱 03/13/23
]);
/** 中点八面体的三对对顶点（中点索引）：(M01,M23)/(M02,M13)/(M03,M12) */
export const MT3D_OPPOSITE_PAIRS = Object.freeze([[0, 5], [1, 4], [2, 3]]);
/** 中点八面体 8 个三角面（每对对顶点各取一个，共 2³=8 面） */
export const MT3D_OCTA_FACES = Object.freeze(
  Array.from({ length: 8 }, (_, m) => Object.freeze([
    (m & 1) ? 5 : 0,
    (m & 2) ? 4 : 1,
    (m & 4) ? 3 : 2,
  ]))
);

/**
 * 中点八面体几何解。
 * 返回四点、六棱中点、中心、原体积、四角体积、八面体体积、各项守恒残差。
 */
export function medialTetrahedron3DGeometry(cmd) {
  if (cmd === null || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  if (Array.isArray(c.points) && c.points.length !== 4) return { ok: false, error: 'points 需为四个顶点' };
  const raw = Array.isArray(c.points) ? c.points : [c.p0, c.p1, c.p2, c.p3];
  const defs = [MT3D_DEFAULT_P0, MT3D_DEFAULT_P1, MT3D_DEFAULT_P2, MT3D_DEFAULT_P3];
  const P = [];
  for (let i = 0; i < 4; i++) {
    const pt = parseMT3Point(raw[i] === undefined ? defs[i] : raw[i]);
    if (!pt) return { ok: false, error: `p${i} 非法` };
    P.push(pt);
  }

  const V = tetVol(P[0], P[1], P[2], P[3]);
  if (!(V > MT3D_DEGENERATE_EPS)) return { ok: false, error: '四点共面或退化，四面体体积为零' };

  // 六棱中点
  const M = MT3D_EDGE_INDEX.map(([i, j]) => mul3(add3(P[i], P[j]), 0.5));
  // 八面体中心 = 四个顶点均值 = 三对中点对角线中点
  const G = mul3(P.reduce((s, p) => add3(s, p), [0, 0, 0]), 0.25);

  // 四个角四面体体积：顶点 + 相邻三棱中点
  const cornerVolumes = MT3D_CORNER_FACES.map(([vi, a, b, d]) => tetVol(P[vi], M[a], M[b], M[d]));
  // 中点八面体体积：8 个面各与中心 G 成一锥，独立求和（不引用 V/2）
  let octaVolume = 0;
  for (const [a, b, d] of MT3D_OCTA_FACES) octaVolume += tetVol(G, M[a], M[b], M[d]);

  // 原棱长 / 八面体棱长（八面体 12 边由 8 面去重得到）
  const origLens = MT3D_EDGE_INDEX.map(([i, j]) => dist3(P[i], P[j]));
  const octaEdgeMap = new Map();
  for (const face of MT3D_OCTA_FACES) {
    for (let t = 0; t < 3; t++) {
      const a = face[t], b = face[(t + 1) % 3];
      octaEdgeMap.set(a < b ? `${a}_${b}` : `${b}_${a}`, [a, b]);
    }
  }
  const octaEdges = Array.from(octaEdgeMap.values());
  const octaLens = octaEdges.map(([a, b]) => dist3(M[a], M[b]));

  // 守恒残差（体积用相对 V 的尺度，长度用原棱长尺度）
  const cornerResiduals = cornerVolumes.map((v) => Math.abs(v - V / 8));
  const octaResidual = Math.abs(octaVolume - V / 2);
  const splitResidual = Math.abs(cornerVolumes.reduce((s, v) => s + v, 0) + octaVolume - V);
  const expectLens = origLens.flatMap((l) => [l / 2, l / 2]).sort((x, y) => x - y);
  const gotLens = octaLens.slice().sort((x, y) => x - y);
  const lenScale = Math.max(1, ...origLens);
  let midEdgeResidual = 0;
  for (let i = 0; i < expectLens.length; i++) midEdgeResidual = Math.max(midEdgeResidual, Math.abs(gotLens[i] - expectLens[i]));

  const vTol = V * MT3D_CHECK_EPS;
  const lTol = lenScale * MT3D_CHECK_EPS;
  if (octaEdges.length !== 12 || octaLens.length !== 12) return { ok: false, error: '中点八面体棱数异常' };
  if (midEdgeResidual > lTol) return { ok: false, error: '中点八面体棱未满足中位线减半' };
  if (cornerResiduals.some((r) => r > vTol)) return { ok: false, error: '角四面体体积不等于 V/8' };
  if (octaResidual > vTol) return { ok: false, error: '中点八面体体积不等于 V/2' };
  if (splitResidual > vTol) return { ok: false, error: '四分割守恒 V=4·V/8+V/2 不成立' };

  return {
    ok: true, points: P, midpoints: M, center: G, volume: V,
    cornerVolumes, octaVolume, origLens, octaLens, octaEdges,
    checks: { cornerResiduals, octaResidual, splitResidual, midEdgeResidual },
  };
}

/**
 * 由几何解生成画板图元：原四面体 6 棱 + 中点八面体 12 棱 + 四顶点/六中点小球
 * + A/B/C/D 顶点标注 + 体积读数。具体开关与样式在 resolveMedialTetrahedron3D 中处理。
 */
export function resolveMedialTetrahedron3D(cmd, state) {
  if (cmd === null || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const vSize = c.vertexSize === undefined ? MT3D_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vSize === null || vSize < MT3D_VERTEX_SIZE_MIN || vSize > MT3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${MT3D_VERTEX_SIZE_MIN}~${MT3D_VERTEX_SIZE_MAX}` };
  }

  const boolFields = ['asOriginal', 'asOctahedron', 'asVertices', 'asMidpoints', 'asCornerTetra', 'asReadouts'];
  const boolDefaults = {
    asOriginal: true, asOctahedron: true, asVertices: true,
    asMidpoints: true, asCornerTetra: false, asReadouts: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = c[f] === undefined ? boolDefaults[f] : c[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!flags.asOriginal && !flags.asOctahedron && !flags.asCornerTetra) {
    return { ok: false, error: '几何开关 asOriginal/asOctahedron/asCornerTetra 至少开一个' };
  }

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['edgeColor', 'octaColor', 'vertexColor', 'midpointColor', 'labelColor'];
  for (const k of colorFields) {
    if (c[k] !== undefined && !(typeof c[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  const edgeColor = color(c.edgeColor, DEFAULT_EDGE_COLOR);
  const octaColor = color(c.octaColor, DEFAULT_OCTA_COLOR);
  const vertexColor = color(c.vertexColor, DEFAULT_VERTEX_COLOR);
  const midpointColor = color(c.midpointColor, DEFAULT_MID_COLOR);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

  const geo = medialTetrahedron3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const prefix = c.id === undefined ? 'mt3d' : c.id;
  if (!isId(prefix)) return { ok: false, error: 'id 非法' };
  const stem = prefix.slice(0, 48);
  const used = new Set(
    (state && Array.isArray(state.objects) ? state.objects : [])
      .map((o) => o && o.id).filter(Boolean)
  );
  const nextIdRaw = (want) => {
    if (!used.has(want)) { used.add(want); return want; }
    let k = 2;
    let cand = `${want.slice(0, 56)}_${k}`.slice(0, 64);
    while (used.has(cand)) { cand = `${want.slice(0, 56)}_${++k}`.slice(0, 64); }
    used.add(cand);
    return cand;
  };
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
  const Pv = geo.points.map(r4Vec);
  const Mv = geo.midpoints.map(r4Vec);
  const Gv = r4Vec(geo.center);

  // 原四面体 6 棱
  if (flags.asOriginal) {
    MT3D_EDGE_INDEX.forEach(([i, j], k) => {
      items.push(mkLine(nextIdRaw(`${stem}_e${k}`), Pv[i], Pv[j], edgeColor));
    });
  }

  // 中点八面体 12 棱
  if (flags.asOctahedron) {
    geo.octaEdges.forEach(([a, b], k) => {
      items.push(mkLine(nextIdRaw(`${stem}_o${k}`), Mv[a], Mv[b], octaColor));
    });
  }

  // 四个角四面体（顶点 + 相邻三中点两两连线），可选
  if (flags.asCornerTetra) {
    MT3D_CORNER_FACES.forEach(([vi, a, b, d], ci) => {
      const tri = [Mv[a], Mv[b], Mv[d]];
      for (let t = 0; t < 3; t++) {
        items.push(mkLine(nextIdRaw(`${stem}_c${ci}_${t}`), Pv[vi], tri[t], octaColor));
      }
      for (const [x, y] of [[0, 1], [1, 2], [2, 0]]) {
        items.push(mkLine(nextIdRaw(`${stem}_c${ci}_b${x}${y}`), tri[x], tri[y], octaColor));
      }
    });
  }

  // 四顶点 + 六中点小球
  if (flags.asVertices) {
    const names = ['A', 'B', 'C', 'D'];
    Pv.forEach((q, i) => {
      items.push(mkPoint(nextIdRaw(`${stem}_v${i}`), q, vertexColor, vSize));
      if (flags.asReadouts) {
        items.push(mkLabel(nextIdRaw(`${stem}_lb${names[i]}`), names[i], r4Vec(add3(geo.points[i], [0, LABEL_LIFT, 0]))));
      }
    });
  }
  if (flags.asMidpoints) {
    Mv.forEach((q, i) => items.push(mkPoint(nextIdRaw(`${stem}_m${i}`), q, midpointColor, vSize * 0.7)));
  }

  // 体积读数：V、四角 V/8、八面体 V/2、守恒式
  if (flags.asReadouts) {
    items.push(mkLabel(nextIdRaw(`${stem}_lbV`), `原四面体 V=|det|/6=${r4(geo.volume)}`, r4Vec(add3(geo.center, [0, 3 * LABEL_LIFT, 0]))));
    items.push(mkLabel(nextIdRaw(`${stem}_lbO`), `中点八面体 V/2=${r4(geo.octaVolume)}`, r4Vec(add3(geo.center, [0, 2 * LABEL_LIFT, 0]))));
    items.push(mkLabel(nextIdRaw(`${stem}_lbS`), `V=4·(V/8)+V/2`, r4Vec(add3(geo.center, [0, LABEL_LIFT, 0]))));
  }

  const ch = geo.checks;
  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      points: Pv, midpoints: Mv, center: Gv,
      volume: r4(geo.volume), octaVolume: r4(geo.octaVolume),
      cornerVolumes: geo.cornerVolumes.map(r4),
      octaResidual: r4(ch.octaResidual), splitResidual: r4(ch.splitResidual),
      midEdgeResidual: r4(ch.midEdgeResidual),
      cornerResiduals: ch.cornerResiduals.map(r4),
      origLens: geo.origLens.map(r4), octaLens: geo.octaLens.map(r4),
      vertexSize: r4(vSize),
      edgeColor, octaColor, vertexColor, midpointColor, labelColor, opacity: lineOpacity,
      ...flags,
      octaEdgeCount: flags.asOctahedron ? 12 : 0,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
