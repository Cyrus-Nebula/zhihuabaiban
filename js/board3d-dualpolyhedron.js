import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
import { cubeVertices, CB3D_EDGE_INDEX } from './board3d-cubeballs.js';
import { regularTetrahedronVertices, TB3D_EDGE_INDEX, TB3D_FACES } from './board3d-tetraballs.js';
import { regularOctahedronVertices, OB3D_EDGE_INDEX, OB3D_FACES } from './board3d-octaballs.js';
import { icosahedronVertices, icosahedronEdges, icosahedronFaces } from './board3d-icoballs.js';
import { dodecahedronVertices, dodecahedronEdges, dodecahedronFaces } from './board3d-dodecaballs.js';

/**
 * 立体画板「柏拉图立体对偶嵌套（dualpolyhedron3d · D77）」纯函数语义层。
 *
 * 与 js/board3d-{cubeballs,tetraballs,octaballs,icoballs,dodecaballs}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity，
 *     并复用五大柏拉图立体既有模块的顶点/棱/面生成函数（不复制几何公式）。
 *
 * 极对偶几何口径（原立体 P：中心 O、外接球半径 R、内切球半径 r、顶点 V、棱 E、面 F）：
 *   对偶顶点 D_f = O + radius · n_f，其中 n_f = (面心_f − O)/r 为原面单位外法向；
 *   默认 radius = r，此时对偶顶点恰落在原立体的面心上（对偶多面体内接于原立体）；
 *   对偶棱    每条原棱 (i,j) 恰被两个原面 f1,f2 共享 ⇒ 对偶棱 (D_f1, D_f2)，共 E 条；
 *   对偶面    每个原顶点 i 关联的全部原面心 ⇒ 一个对偶面，共 F' = V 个。
 *
 * 对偶守恒（任一失败整条零副作用拒绝）：
 *   1) 拓扑互换 V'=F、E'=E、F'=V，欧拉 V'−E'+F'=2，对偶棱无重复、每对偶面≥3 顶点；
 *   2) 每条原棱恰被 2 个原面共享（否则对偶棱无法定向）；
 *   3) 对偶棱 ⊥ 对应原棱（极对偶核心：n_f 均垂直公共棱 ⇒ n_f1−n_f2 垂直该棱）；
 *   4) 对偶面心方向 = 原顶点方向，对偶面心距 = radius·r/R；
 *   5) 对偶二次回到原方向（对偶面心与对偶顶点方向互逆）。
 *
 * 对偶配对：正四面体自对偶；正方体↔正八面体；正十二面体↔正二十面体。
 * 与既有命令区别：cubeballs3d/tetraballs3d/octaballs3d/icoballs3d/dodecaballs3d
 *   只画单个立体的三球切接，不做「顶点↔面心互换」的对偶嵌套；polyhedron3d 只画普通立体；
 *   solidmetrics3d 只验欧拉与双球。dualpolyhedron3d 专补「柏拉图立体对偶嵌套」考点。
 */

/** 参数边界与默认 */
export const D3D_LENGTH_MIN = 0.2;
export const D3D_LENGTH_MAX = 20;
export const D3D_LENGTH_DEFAULT = 2;
export const D3D_RADIUS_MIN = 0.02;
export const D3D_RADIUS_MAX = 40;
export const D3D_VERTEX_SIZE_MIN = 0.01;
export const D3D_VERTEX_SIZE_MAX = 1;
export const D3D_VERTEX_SIZE_DEFAULT = 0.08;
/** 退化/守恒判定容差 */
export const D3D_DEGENERATE_EPS = 1e-9;
export const D3D_CHECK_EPS = 1e-7;
export const D3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
export const D3D_DEFAULT_SOLID = 'cube';
/** 五种正多面体的对偶配对名称 */
export const D3D_DUAL_NAMES = Object.freeze({
  tetrahedron: '正四面体（自对偶）',
  cube: '正八面体',
  octahedron: '正方体',
  dodecahedron: '正二十面体',
  icosahedron: '正十二面体',
});
export const D3D_SOLID_NAMES = Object.freeze({
  tetrahedron: '正四面体', cube: '正方体', octahedron: '正八面体',
  dodecahedron: '正十二面体', icosahedron: '正二十面体',
});
/** 原立体 / 对偶立体 / 对偶面心 配色 */
export const D3D_COLORS = Object.freeze(['#4f6bed', '#e11d48', '#7c3aed']);

const DEFAULT_VERTEX_COLOR = '#222222';
const DEFAULT_LABEL_COLOR = '#222222';
const LABEL_LIFT = 0.2;

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.sqrt(dot3(a, a));
const dist3 = (a, b) => len3(sub3(a, b));
const unit3 = (a) => { const l = len3(a); return l > 0 ? mul3(a, 1 / l) : null; };
const mean3 = (pts) => {
  if (!pts.length) return null;
  const s = pts.reduce((acc, p) => add3(acc, p), [0, 0, 0]);
  return mul3(s, 1 / pts.length);
};
const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseD3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** solid 别名归一：接受中英文常见写法，返回规范键或 null */
export function normalizeD3Solid(v) {
  if (v === undefined || v === null || v === '') return D3D_DEFAULT_SOLID;
  const s = String(v).trim().toLowerCase();
  const alias = {
    cube: 'cube', 正方体: 'cube', 立方体: 'cube', cuboid: 'cube',
    tetrahedron: 'tetrahedron', tetra: 'tetrahedron', 正四面体: 'tetrahedron',
    octahedron: 'octahedron', octa: 'octahedron', 正八面体: 'octahedron',
    dodecahedron: 'dodecahedron', dodeca: 'dodecahedron', 正十二面体: 'dodecahedron',
    icosahedron: 'icosahedron', ico: 'icosahedron', 正二十面体: 'icosahedron',
  };
  return alias[s] || null;
}

/** 正方体 6 个四边面的顶点索引（其余四种立体的面来自既有模块导出） */
const CUBE_FACE_INDEX = Object.freeze([
  Object.freeze([0, 1, 2, 3]), Object.freeze([4, 5, 6, 7]),
  Object.freeze([0, 1, 4, 5]), Object.freeze([2, 3, 6, 7]),
  Object.freeze([0, 2, 4, 6]), Object.freeze([1, 3, 5, 7]),
]);

/**
 * 统一生成五种柏拉图立体的 { V, edges, faces, R, r, name, dualName }。
 * 顶点/棱/面全部复用既有 balls 模块的纯函数，保证与三球切接命令同口径。
 */
export function platonicSolid(kind, a, center) {
  const O = center || [0, 0, 0];
  let V, edges, faces, R, r;
  switch (kind) {
    case 'tetrahedron':
      V = regularTetrahedronVertices(a, O); edges = TB3D_EDGE_INDEX.map((e) => e.slice());
      faces = TB3D_FACES.map((f) => f.slice());
      R = Math.sqrt(6) * a / 4; r = Math.sqrt(6) * a / 12;
      break;
    case 'octahedron':
      V = regularOctahedronVertices(a, O); edges = OB3D_EDGE_INDEX.map((e) => e.slice());
      faces = OB3D_FACES.map((f) => f.slice());
      R = Math.SQRT2 * a / 2; r = Math.sqrt(6) * a / 6;
      break;
    case 'icosahedron':
      V = icosahedronVertices(a, O); edges = icosahedronEdges(V, a); faces = icosahedronFaces(V, a);
      R = Math.sqrt(10 + 2 * Math.sqrt(5)) * a / 4; r = Math.sqrt(3) * (3 + Math.sqrt(5)) * a / 12;
      break;
    case 'dodecahedron':
      V = dodecahedronVertices(a, O); edges = dodecahedronEdges(V, a); faces = dodecahedronFaces(V, a);
      R = Math.sqrt(3) * (1 + Math.sqrt(5)) * a / 4; r = Math.sqrt(250 + 110 * Math.sqrt(5)) * a / 20;
      break;
    case 'cube':
    default:
      V = cubeVertices(a, O); edges = CB3D_EDGE_INDEX.map((e) => e.slice());
      faces = CUBE_FACE_INDEX.map((f) => f.slice());
      R = Math.sqrt(3) * a / 2; r = a / 2;
      break;
  }
  return { kind, V, edges, faces, R, r, name: D3D_SOLID_NAMES[kind], dualName: D3D_DUAL_NAMES[kind] };
}

/**
 * 柏拉图立体对偶几何解。
 * 返回原立体 V/E/F 与半径、对偶顶点/棱/面、对偶面心、逐项守恒残差。
 */
export function dualPolyhedron3DGeometry(cmd) {
  if (cmd === null || Array.isArray(cmd) || typeof cmd !== 'object') return { ok: false, error: '几何参数为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const aRaw = c.a === undefined ? D3D_LENGTH_DEFAULT : num(c.a);
  if (aRaw === null || aRaw < D3D_LENGTH_MIN || aRaw > D3D_LENGTH_MAX) {
    return { ok: false, error: `a 需为 ${D3D_LENGTH_MIN}~${D3D_LENGTH_MAX}` };
  }
  if (!(aRaw > D3D_DEGENERATE_EPS)) return { ok: false, error: '棱长退化' };
  const O = parseD3Point(c.center === undefined ? D3D_DEFAULT_CENTER : c.center);
  if (!O) return { ok: false, error: 'center 非法' };

  const kind = normalizeD3Solid(c.solid);
  if (!kind) return { ok: false, error: 'solid 非法（须为五种柏拉图立体之一）' };

  const P = platonicSolid(kind, aRaw, O);
  const { V, edges, faces, R, r } = P;
  if (edges.length < 6 || faces.length < 4 || !(R > 0) || !(r > 0)) {
    return { ok: false, error: '原立体几何退化' };
  }

  // 半径：默认取原内切球半径 r（对偶顶点恰落在原面心）；radius 可显式指定对偶外接球半径。
  let radius = r;
  if (c.radius !== undefined && c.radius !== null) {
    radius = num(c.radius);
    if (radius === null || radius < D3D_RADIUS_MIN || radius > D3D_RADIUS_MAX) {
      return { ok: false, error: `radius 需为 ${D3D_RADIUS_MIN}~${D3D_RADIUS_MAX}` };
    }
  }

  // 原面心与单位外法向
  const faceCenters = faces.map((f) => mean3(f.map((i) => V[i])));
  if (faceCenters.some((p) => !p)) return { ok: false, error: '面心求解失败' };
  const normals = faceCenters.map((p) => unit3(sub3(p, O)));
  if (normals.some((n) => !n)) return { ok: false, error: '面法向退化' };

  // 对偶顶点：沿原面法向放到 radius 球上
  const dualVertices = normals.map((n) => add3(O, mul3(n, radius)));

  // 对偶棱：每条原棱恰被两个原面共享
  const dualEdges = [];
  let edgeFaceCountCheck = 0;
  for (const [i, j] of edges) {
    const owners = faces.map((f, fi) => (f.indexOf(i) >= 0 && f.indexOf(j) >= 0 ? fi : -1)).filter((fi) => fi >= 0);
    edgeFaceCountCheck = Math.max(edgeFaceCountCheck, Math.abs(owners.length - 2));
    if (owners.length === 2) dualEdges.push([owners[0], owners[1]]);
  }
  if (edgeFaceCountCheck !== 0) return { ok: false, error: '原棱未被恰两个原面共享' };

  // 对偶面：每个原顶点关联的全部原面
  const dualFaces = V.map((_, i) => faces.map((f, fi) => (f.indexOf(i) >= 0 ? fi : -1)).filter((fi) => fi >= 0));
  if (dualFaces.some((f) => f.length < 3)) return { ok: false, error: '对偶面顶点不足三个' };

  // 对偶面心（应沿原顶点方向、距 O 为 radius·r/R）
  const dualFaceCenters = dualFaces.map((f) => mean3(f.map((fi) => dualVertices[fi])));
  if (dualFaceCenters.some((p) => !p)) return { ok: false, error: '对偶面心求解失败' };

  const tol = Math.max(aRaw * D3D_CHECK_EPS * 10, D3D_CHECK_EPS);

  // (1) 拓扑互换与欧拉
  const topoCheck = Math.max(
    Math.abs(dualVertices.length - faces.length),
    Math.abs(dualEdges.length - edges.length),
    Math.abs(dualFaces.length - V.length),
  );
  const dualEuler = dualVertices.length - dualEdges.length + dualFaces.length;
  if (topoCheck !== 0 || dualEuler !== 2) return { ok: false, error: '对偶拓扑未互换或欧拉示性数非 2' };
  const uniqDualEdges = new Set(dualEdges.map(([x, y]) => [x, y].sort((p, q) => p - q).join(',')));
  if (uniqDualEdges.size !== dualEdges.length) return { ok: false, error: '对偶棱出现重复' };

  // (2) 对偶棱 ⊥ 对应原棱
  let perpCheck = 0;
  edges.forEach(([i, j], k) => {
    const dEdge = sub3(dualVertices[dualEdges[k][1]], dualVertices[dualEdges[k][0]]);
    const oEdge = sub3(V[j], V[i]);
    const denom = (len3(dEdge) * len3(oEdge)) || 1;
    perpCheck = Math.max(perpCheck, Math.abs(dot3(dEdge, oEdge)) / denom);
  });
  if (perpCheck > tol) return { ok: false, error: '对偶棱未垂直对应原棱' };

  // (3) 对偶面心方向 = 原顶点方向，且距 O = radius·r/R
  let directionCheck = 0, faceDistCheck = 0;
  const expectDist = radius * r / R;
  dualFaceCenters.forEach((dc, i) => {
    const du = unit3(sub3(dc, O));
    const ou = unit3(sub3(V[i], O));
    if (!du || !ou) return;
    directionCheck = Math.max(directionCheck, len3(sub3(du, ou))); // 同向⇒0，反向⇒2
    faceDistCheck = Math.max(faceDistCheck, Math.abs(dist3(dc, O) - expectDist));
  });
  if (directionCheck > tol || faceDistCheck > tol) {
    return { ok: false, error: '对偶面心方向或面心距不符（应沿原顶点方向、距 radius·r/R）' };
  }

  // (4) 对偶顶点到心恒 radius
  let radiusCheck = 0;
  for (const p of dualVertices) radiusCheck = Math.max(radiusCheck, Math.abs(dist3(p, O) - radius));
  if (radiusCheck > tol) return { ok: false, error: '对偶顶点未落在 radius 球上' };

  return {
    ok: true, a: aRaw, center: O, kind, name: P.name, dualName: P.dualName, radius,
    V, edges, faces, R, r,
    faceCenters, dualVertices, dualEdges, dualFaces, dualFaceCenters,
    expectDist,
    vertexCount: V.length, edgeCount: edges.length, faceCount: faces.length,
    dualVertexCount: dualVertices.length, dualEdgeCount: dualEdges.length, dualFaceCount: dualFaces.length,
    checks: { topoCheck, dualEuler, edgeFaceCountCheck, perpCheck, directionCheck, faceDistCheck, radiusCheck },
  };
}

/**
 * 由几何解生成画板图元：原立体棱线 + 对偶立体棱线 + 原顶点/对偶顶点/对偶面心小球
 * + 原顶点→对偶面心的径向对应线 + 对偶名称/拓扑/半径/垂直残差读数。
 */
export function resolveDualpolyhedron3D(cmd, state) {
  if (cmd === null || Array.isArray(cmd) || typeof cmd !== 'object') return { ok: false, error: '命令为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const vSize = c.vertexSize === undefined ? D3D_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vSize === null || vSize < D3D_VERTEX_SIZE_MIN || vSize > D3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${D3D_VERTEX_SIZE_MIN}~${D3D_VERTEX_SIZE_MAX}` };
  }

  const boolFields = ['asOriginal', 'asDual', 'asDualCenters', 'asCorrespondence', 'asReadouts'];
  const boolDefaults = {
    asOriginal: true, asDual: true, asDualCenters: true, asCorrespondence: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = c[f] === undefined ? boolDefaults[f] : c[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!flags.asOriginal && !flags.asDual) {
    return { ok: false, error: '几何开关 asOriginal/asDual 至少开一个' };
  }

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  for (const k of ['originalColor', 'dualColor', 'centerColor', 'vertexColor', 'labelColor']) {
    if (c[k] !== undefined && !(typeof c[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  let trio = D3D_COLORS.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== 3 ||
        !c.colors.every((x) => typeof x === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(x.trim()))) {
      return { ok: false, error: 'colors 需为三个合法颜色' };
    }
    trio = c.colors.map((x) => x.trim());
  }
  const originalColor = color(c.originalColor, trio[0]);
  const dualColor = color(c.dualColor, trio[1]);
  const centerColor = color(c.centerColor, trio[2]);
  const vertexColor = color(c.vertexColor, DEFAULT_VERTEX_COLOR);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

  const geo = dualPolyhedron3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const prefix = c.id === undefined ? 'dp3d' : c.id;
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
  const Ov = r4Vec(geo.center);
  const Vv = geo.V.map(r4Vec);
  const Dv = geo.dualVertices.map(r4Vec);
  const DCv = geo.dualFaceCenters.map(r4Vec);

  // 原立体棱线 + 原顶点小球
  if (flags.asOriginal) {
    geo.edges.forEach(([i, j], k) => items.push(mkLine(nextIdRaw(`${stem}_oe${k}`), Vv[i], Vv[j], originalColor)));
    Vv.forEach((q, i) => items.push(mkPoint(nextIdRaw(`${stem}_ov${i}`), q, vertexColor, vSize)));
  }

  // 对偶立体棱线 + 对偶顶点小球（对偶顶点恰在原面心方向）
  if (flags.asDual) {
    geo.dualEdges.forEach(([i, j], k) => items.push(mkLine(nextIdRaw(`${stem}_de${k}`), Dv[i], Dv[j], dualColor)));
    Dv.forEach((q, i) => items.push(mkPoint(nextIdRaw(`${stem}_dv${i}`), q, dualColor, vSize)));
  }

  // 对偶面心（=原顶点方向）小球
  if (flags.asDualCenters) {
    DCv.forEach((q, i) => items.push(mkPoint(nextIdRaw(`${stem}_dc${i}`), q, centerColor, vSize * 0.8)));
  }

  // 原顶点 → 对偶面心 径向对应线（展示「顶点↔面心」互换）
  if (flags.asCorrespondence) {
    Vv.forEach((q, i) => items.push(mkLine(nextIdRaw(`${stem}_cx${i}`), q, DCv[i], centerColor)));
  }

  // 读数：对偶配对、拓扑互换、对偶半径/面心距、垂直残差
  if (flags.asReadouts) {
    const lift = (q) => r4Vec(add3(q, [0, LABEL_LIFT, 0]));
    const anchor = flags.asDual ? Dv[0] : Vv[0];
    items.push(mkLabel(nextIdRaw(`${stem}_lbname`), `对偶：${geo.name} ↔ ${geo.dualName}`, lift(anchor)));
    items.push(mkLabel(nextIdRaw(`${stem}_lbtopo`), `拓扑 V${geo.vertexCount}/E${geo.edgeCount}/F${geo.faceCount} → 对偶 V${geo.dualVertexCount}/E${geo.dualEdgeCount}/F${geo.dualFaceCount}`, lift(Ov)));
    items.push(mkLabel(nextIdRaw(`${stem}_lbrad`), `对偶外接球半径=${r4(geo.radius)}，对偶面心距=radius·r/R=${r4(geo.expectDist)}`, lift(DCv[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbperp`), `对偶棱⊥原棱 残差=${r4(geo.checks.perpCheck)}≈0`, lift(Vv[0])));
  }

  const ch = geo.checks;
  return {
    ok: true,
    items,
    meta: {
      id: prefix, a: r4(geo.a), center: r4Vec(geo.center), kind: geo.kind,
      name: geo.name, dualName: geo.dualName,
      R: r4(geo.R), r: r4(geo.r), radius: r4(geo.radius), expectDist: r4(geo.expectDist),
      vertices: Vv, dualVertices: Dv, dualFaceCenters: DCv,
      edges: geo.edges, faces: geo.faces, dualEdges: geo.dualEdges, dualFaces: geo.dualFaces,
      vertexCount: geo.vertexCount, edgeCount: geo.edgeCount, faceCount: geo.faceCount,
      dualVertexCount: geo.dualVertexCount, dualEdgeCount: geo.dualEdgeCount, dualFaceCount: geo.dualFaceCount,
      topoCheck: ch.topoCheck, dualEuler: ch.dualEuler,
      perpCheck: r4(ch.perpCheck), directionCheck: r4(ch.directionCheck),
      faceDistCheck: r4(ch.faceDistCheck), radiusCheck: r4(ch.radiusCheck),
      originalColor, dualColor, centerColor, vertexColor, labelColor, colors: trio, opacity: lineOpacity,
      vertexSize: r4(vSize), ...flags,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
