import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体几何·正多面体二面角对照表（platonicdihedral3d · D85 增量）。
 *
 * 与 js/board3d-{disphenoid,inscribedtetra,varignon,frustunfold,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（五种柏拉图立体二面角对照）：给定 solid∈{tetra,cube,octa,dodeca,icosa}、
 * 外接球中心 center、外接球半径 radius，取该正多面体单位外接球方向顶点 × radius，
 * 一次画出所有棱（E 条）、面心小球（F 个）、顶点小球（V 个）、一条代表棱两侧相邻面的
 * 外法向箭头 + 二面角圆弧示意，以及读数。内二面角 θ 满足 cosθ=−(n₁·n₂)（n 为外法向）。
 *
 * 五种立体理论值（Python 预生成顶点/面索引并逐一验证，逐棱零偏差）：
 *   正四面体 tetra    V/E/F=4/6/4    cosθ=1/3        θ≈70.5288°
 *   正方体   cube     V/E/F=8/12/6   cosθ=0          θ=90°
 *   正八面体 octa     V/E/F=6/12/8   cosθ=−1/3       θ≈109.4712°
 *   正十二面体 dodeca V/E/F=20/30/12 cosθ=−√5/5      θ≈116.5651°
 *   正二十面体 icosa  V/E/F=12/30/20 cosθ=−√5/3      θ≈138.1897°
 *
 * 守恒量（原子校验核心）：欧拉 V−E+F=2；所有顶点到 center 等距=radius；所有棱等长；
 * 每面 Newell 法向与面心方向一致；每条棱两侧面 −n₁·n₂ 相等且=理论 cosθ；拓扑常数 V/E/F
 * 精确匹配。任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：dihedral3d 求任意两给定平面夹角；polyhedron3d 只画正多面体线框；
 * sectionplatonic3d 是五种立体的截面；platonicdihedral3d 专补「正多面体二面角对照 /
 * 五种柏拉图立体内二面角 / cosθ 通式」考点，五种立体一次成表。
 */

/** 参数边界与默认 */
export const PLATONIC_DIHEDRAL_SOLIDS = Object.freeze(['tetra', 'cube', 'octa', 'dodeca', 'icosa']);
export const PLATONIC_DIHEDRAL_SOLID_DEFAULT = 'tetra';
export const PLATONIC_DIHEDRAL_RADIUS_MIN = 0.2;
export const PLATONIC_DIHEDRAL_RADIUS_MAX = 20;
export const PLATONIC_DIHEDRAL_RADIUS_DEFAULT = 2;
export const PLATONIC_DIHEDRAL_VERTEX_SIZE_MIN = 0.01;
export const PLATONIC_VERTEX_SIZE_MAX = 1;
export const PLATONIC_VERTEX_SIZE_DEFAULT = 0.08;
export const PLATONIC_LABEL_LIFT_DEFAULT = 0.15;
export const PLATONIC_DIHEDRAL_ARC_SEGMENTS_DEFAULT = 24;
/** 退化/校验容差 */
export const PLATONIC_DEGENERATE_EPS = 1e-9;
export const PLATONIC_CHECK_EPS = 1e-7;
/** 配色：棱 / 面心 / 顶点 / 法向 / 二面角圆弧 / 标注 */
export const PLATONIC_DIHEDRAL_COLORS = Object.freeze(['#94a3b8', '#e11d48', '#f59e0b', '#0ea5e9', '#7c3aed', '#222222']);

const DEFAULT_LABEL_COLOR = '#222222';

/** 单位外接球方向顶点（半径未归一化，实际模长由 first vertex 动态取） */
const RAW_V = Object.freeze({
  tetra: Object.freeze([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]),
  cube: Object.freeze([[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]),
  octa: Object.freeze([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]),
  dodeca: Object.freeze([
    [-0.5773502692, 0.5773502692, 0.5773502692], [0, 0.934172359, 0.3568220898],
    [0, 0.934172359, -0.3568220898], [-0.5773502692, 0.5773502692, -0.5773502692],
    [-0.934172359, 0.3568220898, 0], [0.5773502692, 0.5773502692, 0.5773502692],
    [-0.3568220898, 0, 0.934172359], [-0.934172359, -0.3568220898, 0],
    [-0.3568220898, 0, -0.934172359], [0.5773502692, 0.5773502692, -0.5773502692],
    [0.5773502692, -0.5773502692, 0.5773502692], [0, -0.934172359, 0.3568220898],
    [0, -0.934172359, -0.3568220898], [0.5773502692, -0.5773502692, -0.5773502692],
    [0.934172359, -0.3568220898, 0], [0.3568220898, 0, 0.934172359],
    [-0.5773502692, -0.5773502692, 0.5773502692], [-0.5773502692, -0.5773502692, -0.5773502692],
    [0.3568220898, 0, -0.934172359], [0.934172359, 0.3568220898, 0],
  ]),
  icosa: Object.freeze([
    [-1, 1.6180339887, 0], [1, 1.6180339887, 0], [-1, -1.6180339887, 0], [1, -1.6180339887, 0],
    [0, -1, 1.6180339887], [0, 1, 1.6180339887], [0, -1, -1.6180339887], [0, 1, -1.6180339887],
    [1.6180339887, 0, -1], [1.6180339887, 0, 1], [-1.6180339887, 0, -1], [-1.6180339887, 0, 1],
  ]),
});

/** 每个面的顶点索引（有序多边形；dodeca 五边形已验证无自交、棱共享一致） */
const RAW_F = Object.freeze({
  tetra: Object.freeze([[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]]),
  cube: Object.freeze([[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]]),
  octa: Object.freeze([[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]),
  dodeca: Object.freeze([
    [0, 1, 2, 3, 4], [1, 5, 19, 9, 2], [11, 16, 7, 17, 12], [10, 11, 12, 13, 14],
    [15, 6, 16, 11, 10], [6, 15, 5, 1, 0], [13, 12, 17, 8, 18], [3, 2, 9, 18, 8],
    [19, 14, 13, 18, 9], [5, 15, 10, 14, 19], [7, 4, 3, 8, 17], [16, 6, 0, 4, 7],
  ]),
  icosa: Object.freeze([
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ]),
});

/** 理论拓扑 (V,E,F) 与内二面角 cosθ */
const TOPO = Object.freeze({
  tetra: Object.freeze({ V: 4, E: 6, F: 4 }),
  cube: Object.freeze({ V: 8, E: 12, F: 6 }),
  octa: Object.freeze({ V: 6, E: 12, F: 8 }),
  dodeca: Object.freeze({ V: 20, E: 30, F: 12 }),
  icosa: Object.freeze({ V: 12, E: 30, F: 20 }),
});
const COS_THETA = Object.freeze({
  tetra: 1 / 3,
  cube: 0,
  octa: -1 / 3,
  dodeca: -Math.sqrt(5) / 5,
  icosa: -Math.sqrt(5) / 3,
});
const SOLID_CN = Object.freeze({
  tetra: '正四面体', cube: '正方体', octa: '正八面体', dodeca: '正十二面体', icosa: '正二十面体',
});

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len3 = (a) => Math.sqrt(dot3(a, a));
const dist3 = (a, b) => len3(sub3(a, b));
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm3 = (a) => { const L = len3(a); return L > 0 ? mul3(a, 1 / L) : [0, 0, 0]; };
const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const mid3 = (a, b) => mul3(add3(a, b), 0.5);

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parsePlatonicPoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 多边形面法向（Newell 法，适用三角/四边/五边形面），朝外（远离 center） */
function faceNormal(vertices, face, center) {
  let nx = 0, ny = 0, nz = 0;
  for (let k = 0; k < face.length; k++) {
    const a = vertices[face[k]];
    const b = vertices[face[(k + 1) % face.length]];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  let n = [nx, ny, nz];
  let fc = [0, 0, 0];
  for (const i of face) fc = add3(fc, vertices[i]);
  fc = mul3(fc, 1 / face.length);
  if (dot3(n, sub3(fc, center)) < 0) n = mul3(n, -1);
  return norm3(n);
}

/**
 * 纯几何解：正多面体二面角对照。
 * 返回 { ok, solid, center, radius, vertices, faceCenters, faces, normals, edges,
 *        representative{edge,i,j,midpoint,n1,n2,cosTheta,thetaRad,thetaDeg},
 *        V,E,F,euler,edgeLength,cosTheta,thetaRad,thetaDeg,cosTheory,
        thetaTheoryDeg, checks }。
 */
export function platonicDihedralGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const solid = c.solid === undefined ? PLATONIC_DIHEDRAL_SOLID_DEFAULT : c.solid;
  if (typeof solid !== 'string' || !PLATONIC_DIHEDRAL_SOLIDS.includes(solid)) {
    return { ok: false, error: `solid 需为 ${PLATONIC_DIHEDRAL_SOLIDS.join('/')}` };
  }
  const radius = c.radius === undefined ? PLATONIC_DIHEDRAL_RADIUS_DEFAULT : num(c.radius);
  if (radius === null || !Number.isFinite(radius) || radius < PLATONIC_DIHEDRAL_RADIUS_MIN || radius > PLATONIC_DIHEDRAL_RADIUS_MAX) {
    return { ok: false, error: `radius 需为 ${PLATONIC_DIHEDRAL_RADIUS_MIN}~${PLATONIC_DIHEDRAL_RADIUS_MAX}` };
  }
  const center = c.center === undefined ? [0, 0, 0] : parsePlatonicPoint(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const raw = RAW_V[solid];
  const faces = RAW_F[solid];
  const topo = TOPO[solid];
  const rawRadius = len3(raw[0]);
  const scale = radius / rawRadius;
  const vertices = raw.map((p) => add3(center, mul3(p, scale)));

  const size = Math.max(radius, 1, ...center.map((v) => Math.abs(v)));
  const tol = size * PLATONIC_CHECK_EPS;
  const degenTol = size * PLATONIC_DEGENERATE_EPS;

  // 顶点数 / 外接球半径一致
  const V = vertices.length;
  if (V !== topo.V) return { ok: false, error: '顶点数与立体拓扑不符' };
  const radii = vertices.map((p) => dist3(p, center));
  const radiiErr = Math.max(...radii.map((d) => Math.abs(d - radius)));
  if (radiiErr > tol) return { ok: false, error: '顶点未落在同一外接球上' };
  if (radius <= degenTol) return { ok: false, error: '半径退化' };

  // 面法向与面心
  const normals = faces.map((f) => faceNormal(vertices, f, center));
  const faceCenters = faces.map((f) => mul3(f.reduce((s, i) => add3(s, vertices[i]), [0, 0, 0]), 1 / f.length));

  // 棱集合与拓扑
  const edgeMap = new Map();
  faces.forEach((f, fi) => {
    for (let k = 0; k < f.length; k++) {
      const a = f[k], b = f[(k + 1) % f.length];
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (!edgeMap.has(key)) edgeMap.set(key, { i: Math.min(a, b), j: Math.max(a, b), faces: [] });
      edgeMap.get(key).faces.push(fi);
    }
  });
  const edges = Array.from(edgeMap.values());
  const E = edges.length;
  const F = faces.length;
  const euler = V - E + F;
  if (E !== topo.E || F !== topo.F) return { ok: false, error: '棱数/面数与立体拓扑不符' };
  if (euler !== 2) return { ok: false, error: '欧拉示性数≠2' };

  // 棱长一致
  const edgeLens = edges.map((e) => dist3(vertices[e.i], vertices[e.j]));
  const edgeLength = edgeLens[0];
  const edgeErr = Math.max(...edgeLens.map((d) => Math.abs(d - edgeLength)));
  if (edgeErr > tol || edgeLength <= degenTol) return { ok: false, error: '棱长不一致或退化' };

  // 每条棱：cos(内二面角) = −(n1·n2)，逐棱应相等且=理论值
  const cosTheory = COS_THETA[solid];
  const edgeCos = edges.map((e) => {
    const [f1, f2] = e.faces;
    if (f1 === undefined || f2 === undefined) return null;
    return -dot3(normals[f1], normals[f2]);
  });
  if (edgeCos.some((v) => v === null)) return { ok: false, error: '存在非二面棱' };
  const cosTheta = edgeCos[0];
  const dihedralSpread = Math.max(...edgeCos.map((v) => Math.abs(v - cosTheta)));
  const theoryErr = Math.abs(cosTheta - cosTheory);
  if (dihedralSpread > tol) return { ok: false, error: '逐棱二面角不一致' };
  if (theoryErr > tol * 10) return { ok: false, error: '二面角与理论值不符' };

  const cosClamped = Math.max(-1, Math.min(1, cosTheta));
  const thetaRad = Math.acos(cosClamped);
  const thetaDeg = thetaRad * 180 / Math.PI;
  const thetaTheoryDeg = Math.acos(Math.max(-1, Math.min(1, cosTheory))) * 180 / Math.PI;

  // 代表棱：第一条棱，给出两侧面外法向与圆弧示意所需数据
  const rep = edges[0];
  const representative = {
    edge: [rep.i, rep.j],
    i: rep.i, j: rep.j,
    midpoint: mul3(add3(vertices[rep.i], vertices[rep.j]), 0.5),
    n1: normals[rep.faces[0]],
    n2: normals[rep.faces[1]],
    cosTheta, thetaRad, thetaDeg,
  };

  return {
    ok: true, solid, solidCn: SOLID_CN[solid], center, radius, rawRadius,
    vertices, faceCenters, faces, normals, edges,
    representative, V, E, F, euler, edgeLength,
    cosTheta, thetaRad, thetaDeg, cosTheory, thetaTheoryDeg,
    checks: { radiiErr, edgeErr, dihedralSpread, theoryErr, euler },
  };
}

/** 由几何解生成画板图元：棱 + 面心/顶点球 + 代表棱法向箭头与二面角圆弧 + 标注 + 读数。 */
export function resolvePlatonicdihedral3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['edgeColor', 'faceColor', 'vertexColor', 'normalColor', 'arcColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = platonicDihedralGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = c.vertexSize === undefined ? PLATONIC_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < PLATONIC_DIHEDRAL_VERTEX_SIZE_MIN || vertexSize > PLATONIC_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${PLATONIC_DIHEDRAL_VERTEX_SIZE_MIN}~${PLATONIC_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? PLATONIC_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const arcSegments = c.arcSegments === undefined ? PLATONIC_DIHEDRAL_ARC_SEGMENTS_DEFAULT : num(c.arcSegments);
  if (arcSegments === null || !Number.isInteger(arcSegments) || arcSegments < 8 || arcSegments > 128) {
    return { ok: false, error: 'arcSegments 需为 8~128 整数' };
  }

  const boolKeys = ['asEdges', 'asFaceCenters', 'asVertices', 'asDihedral', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asEdges: true, asFaceCenters: true, asVertices: true,
    asDihedral: true, asLabels: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'pd3d' : c.id;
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

  const pal = PLATONIC_DIHEDRAL_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const edgeColor = color(c.edgeColor !== undefined ? c.edgeColor : colors[0], pal[0]);
  const faceColor = color(c.faceColor !== undefined ? c.faceColor : colors[1], pal[1]);
  const vertexColor = color(c.vertexColor !== undefined ? c.vertexColor : colors[2], pal[2]);
  const normalColor = color(c.normalColor !== undefined ? c.normalColor : colors[3], pal[3]);
  const arcColor = color(c.arcColor !== undefined ? c.arcColor : colors[4], pal[4]);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

  const mkLine = (id, p1, p2, col, opc) => ({
    id, type: 'line', text: '', color: col, opacity: opc === undefined ? lineOpacity : opc,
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
  const liftZ = (q) => [q[0], q[1], q[2] + labelLift];

  // 所有棱
  if (flags.asEdges) {
    geo.edges.forEach((e, i) => items.push(mkLine(
      nextId(`${stem}_e${i}`), r4Vec(geo.vertices[e.i]), r4Vec(geo.vertices[e.j]), edgeColor,
    )));
  }

  // 面心小球
  if (flags.asFaceCenters) {
    geo.faceCenters.forEach((q, i) => items.push(mkPoint(nextId(`${stem}_f${i}`), r4Vec(q), faceColor, vertexSize * 0.8)));
  }

  // 顶点小球
  if (flags.asVertices) {
    geo.vertices.forEach((q, i) => items.push(mkPoint(nextId(`${stem}_v${i}`), r4Vec(q), vertexColor, vertexSize)));
  }

  // 代表棱：两侧面外法向箭头 + 二面角圆弧
  if (flags.asDihedral) {
    const rep = geo.representative;
    const M = rep.midpoint;
    const arrowLen = geo.radius * 0.4;
    items.push(mkLine(nextId(`${stem}_n1`), r4Vec(M), r4Vec(add3(M, mul3(rep.n1, arrowLen))), normalColor, Math.min(lineOpacity, 0.95)));
    items.push(mkLine(nextId(`${stem}_n2`), r4Vec(M), r4Vec(add3(M, mul3(rep.n2, arrowLen))), normalColor, Math.min(lineOpacity, 0.95)));
    // 圆弧：在 n1→n2 张成的平面内，半径 0.25R，从 n1 方向扫到 n2 方向
    const [u1, u2] = [normLocal(rep.n1), normLocal(rep.n2)];
    const axis = cross3(u1, u2);
    const axisLen = len3(axis);
      const arcRadius = geo.radius * 0.25;
      const seg = arcSegments;
      if (axisLen > PLATONIC_DEGENERATE_EPS) {
        const k = normLocal(axis);
        const t1 = Math.acos(Math.max(-1, Math.min(1, dot3(u1, u2))));
        for (let i = 0; i < seg; i++) {
          const a1 = t1 * i / seg;
          const a2 = t1 * (i + 1) / seg;
          const pA = add3(M, mul3(rotAxis(u1, k, a1), arcRadius));
          const pB = add3(M, mul3(rotAxis(u1, k, a2), arcRadius));
          items.push(mkLine(nextId(`${stem}_arc${i}`), r4Vec(pA), r4Vec(pB), arcColor, Math.min(lineOpacity, 0.95)));
        }
      }
  }

  // 标注：面心 F0..、顶点 V0..
  if (flags.asLabels) {
    geo.faceCenters.forEach((q, i) => items.push(mkLabel(nextId(`${stem}_fl${i}`), `F${i}`, r4Vec(liftZ(q)))));
    geo.vertices.forEach((q, i) => items.push(mkLabel(nextId(`${stem}_vl${i}`), `V${i}`, r4Vec(liftZ(q)))));
  }

  // 读数标签
  if (flags.asReadouts) {
    const lift = (n) => r4Vec([O[0], O[1], O[2] + labelLift * (1 + n)]);
    items.push(mkLabel(nextId(`${stem}_rbtitle`), `正多面体二面角对照：${geo.solidCn}（solid=${geo.solid}）`, lift(0)));
    items.push(mkLabel(nextId(`${stem}_rbtopo`), `顶点 V=${geo.V}、棱 E=${geo.E}、面 F=${geo.F}；欧拉 V−E+F=${geo.euler}`, lift(1)));
    items.push(mkLabel(nextId(`${stem}_rbcos`), `内二面角 cosθ=−(n₁·n₂)=${r4(geo.cosTheta)}；θ=${r4(geo.thetaDeg)}°（理论 ${r4(geo.thetaTheoryDeg)}°）`, lift(2)));
    items.push(mkLabel(nextId(`${stem}_rbrad`), `外接球半径 R=${r4(geo.radius)}；棱长 a=${r4(geo.edgeLength)}；面数 F=${geo.F}`, lift(3)));
    items.push(mkLabel(nextId(`${stem}_rbchk`), `逐棱二面角残差 ${geo.checks.dihedralSpread.toExponential(2)}；理论偏差 ${geo.checks.theoryErr.toExponential(2)}`, lift(4)));
    items.push(mkLabel(nextId(`${stem}_rbrep`), `代表棱 V${geo.representative.i}–V${geo.representative.j} 两侧面外法向箭头与二面角圆弧`, lift(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, solid: geo.solid, solidCn: geo.solidCn, center: r4Vec(geo.center), radius: r4(geo.radius),
      V: geo.V, E: geo.E, F: geo.F, euler: geo.euler, edgeLength: r4(geo.edgeLength),
      cosTheta: r4(geo.cosTheta), cosTheory: r4(geo.cosTheory), thetaDeg: r4(geo.thetaDeg),
      thetaTheoryDeg: r4(geo.thetaTheoryDeg), edgeLens: geo.edges.length,
      checks: Object.fromEntries(Object.entries(geo.checks).map(([k, v]) => [k, typeof v === 'number' ? r4(v) : v])),
      edgeColor, faceColor, vertexColor, normalColor, arcColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), arcSegments,
      flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}

/** 局部工具：归一化向量 */
function normLocal(a) {
  const L = len3(a);
  return L > 0 ? mul3(a, 1 / L) : [0, 0, 0];
}
/** 绕单位轴 k 旋转向量 v（Rodrigues 公式） */
function rotAxis(v, k, t) {
  const c = Math.cos(t), s = Math.sin(t);
  return add3(add3(mul3(v, c), mul3(cross3(k, v), s)), mul3(k, dot3(k, v) * (1 - c)));
}
