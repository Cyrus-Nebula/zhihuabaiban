import { COORD_LIMIT, num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「空间几何体三视图正交投影（threeview3d）」纯函数语义层（2026-12-11 D63 增量）。
 *
 * 与 js/board3d-planeplane.js / -measure.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，是**纯函数**，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity，校验语义与全库一致。
 *
 * 作用：把「画正方体/棱锥的空间几何体的三视图」这类意图，用一条命令生成标准作图：
 *   原立体线框 + 主视图（front）+ 俯视图（top）+ 左视图（left）三个正交投影 +
 *   可选投射线 + 三个视图名标注。直接服务中学立体几何「长对正、高平齐、宽相等」核心考点。
 *
 * 几何口径（三视图 = 三个正交投影，各去掉一个坐标并平移 viewGap 使其在空间分开）：
 *   - 主视图 front：投影到 xz 平面，P_f = (x, −gap, z)，去掉 y，保留 (x, z) → 反映「长 × 高」；
 *   - 俯视图 top：投影到 xy 平面，P_t = (x, y, −gap)，去掉 z，保留 (x, y) → 反映「长 × 宽」；
 *   - 左视图 left：投影到 yz 平面，P_l = (gap, y, z)，去掉 x，保留 (y, z) → 反映「宽 × 高」。
 *
 * 守恒（三视图教学核心，逐项原子校验，任一失败整条拒绝）：
 *   - 长对正：对每个顶点 i，front[i].x === top[i].x（同为原顶点 x）；
 *   - 高平齐：对每个顶点 i，front[i].z === left[i].z（同为原顶点 z）；
 *   - 宽相等：对每个顶点 i，top[i].y === left[i].y（同为原顶点 y）；
 *   - 落面：front[i].y ≡ −gap、top[i].z ≡ −gap、left[i].x ≡ gap（投影点恒在对应投影面）；
 *   - 边端点投影顺序一致、索引合法、线段总数不超限、任一脏输入 —— 零副作用拒绝。
 *
 * 与既有命令的区别：
 *   - measure3d 量的是距离/夹角/中点，不做正交投影；
 *   - transform3d / duplicate3d / mirror3d 变换的是图元本身，不生成三视图；
 *   - sectionXXX3d 画的是截面（平面与体相交），不是三视图正投影；
 *   - threeview3d 专解「画一个几何体的主视图/俯视图/左视图」且严格校验三视图对应守恒。
 */

/** 顶点数合法区间（默认正方体 8 顶点） */
export const TV3D_VERTEX_MIN = 3;
export const TV3D_VERTEX_MAX = 64;
/** 边数上限 */
export const TV3D_EDGES_MAX = 256;
/** 三视图间距合法区间与默认 */
export const TV3D_VIEWGAP_MIN = 0;
export const TV3D_VIEWGAP_MAX = COORD_LIMIT;
export const TV3D_VIEWGAP_DEFAULT = 6;
/** 投影顶点小球半径 */
export const TV3D_VERTEX_SIZE_MIN = 0.01;
export const TV3D_VERTEX_SIZE_MAX = 1;
export const TV3D_VERTEX_SIZE_DEFAULT = 0.1;
/** 一条命令生成的 line 段总数上限（防刷屏 / 死循环） */
export const TV3D_MAX_SEGMENTS = 4096;
/** 守恒比较容差 */
export const TV3D_COORD_EPS = 1e-7;

/** 默认正方体：中心原点、边长 2 的 8 顶点与 12 棱 */
export const TV3D_DEFAULT_POINTS = Object.freeze([
  Object.freeze([-1, -1, -1]), Object.freeze([1, -1, -1]), Object.freeze([1, 1, -1]), Object.freeze([-1, 1, -1]),
  Object.freeze([-1, -1, 1]), Object.freeze([1, -1, 1]), Object.freeze([1, 1, 1]), Object.freeze([-1, 1, 1]),
]);
export const TV3D_DEFAULT_EDGES = Object.freeze([
  Object.freeze([0, 1]), Object.freeze([1, 2]), Object.freeze([2, 3]), Object.freeze([3, 0]),
  Object.freeze([4, 5]), Object.freeze([5, 6]), Object.freeze([6, 7]), Object.freeze([7, 4]),
  Object.freeze([0, 4]), Object.freeze([1, 5]), Object.freeze([2, 6]), Object.freeze([3, 7]),
]);

const DEFAULT_SOLID_COLOR = '#8892a6';
const DEFAULT_FRONT_COLOR = '#e05252';
const DEFAULT_TOP_COLOR = '#2e9e5b';
const DEFAULT_LEFT_COLOR = '#3b7ddd';
const DEFAULT_PROJECTOR_COLOR = '#b9c0cc';
const DEFAULT_LABEL_COLOR = '#222222';
const LABEL_LIFT = 0.5;

const rv = (p) => p.map((x) => r4(clamp(x)));

/** 严格解析单个 3D 点 [x,y,z]（非法返回 null） */
export function parseThreeviewPoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 解析顶点集：省略用默认正方体；否则 3~64 个合法点 */
export function parseThreeviewPoints(v) {
  if (v === undefined || v === null) return TV3D_DEFAULT_POINTS.map((p) => p.slice());
  if (!Array.isArray(v) || v.length < TV3D_VERTEX_MIN || v.length > TV3D_VERTEX_MAX) return null;
  const out = v.map(parseThreeviewPoint);
  return out.every((p) => p !== null) ? out : null;
}

/** 省略边时的闭合多边形环边（i → i+1，末 → 首） */
export function ringEdges(n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push([i, (i + 1) % n]);
  return out;
}

/**
 * 解析边集：省略时 n===8 用默认正方体 12 棱、否则用闭合环边；
 * 显式给出时每条须为 [i,j] 整数索引、0<=i,j<n、i!=j，条数 <= TV3D_EDGES_MAX。
 */
export function parseThreeviewEdges(v, n, pointsOmitted) {
  if (v === undefined || v === null) {
    return pointsOmitted && n === TV3D_DEFAULT_POINTS.length
      ? TV3D_DEFAULT_EDGES.map((e) => e.slice())
      : ringEdges(n);
  }
  if (!Array.isArray(v) || v.length > TV3D_EDGES_MAX) return null;
  const out = [];
  for (const e of v) {
    if (!Array.isArray(e) || e.length !== 2) return null;
    const a = num(e[0]);
    const b = num(e[1]);
    if (a === null || b === null || !Number.isInteger(a) || !Number.isInteger(b)) return null;
    if (a < 0 || b < 0 || a >= n || b >= n || a === b) return null;
    out.push([a, b]);
  }
  return out;
}

/**
 * 三视图正交投影核心（纯函数、只读）。
 * @returns {{front,top,left,checkLen,checkHeight,checkWidth,checkPlane}|null} 守恒失败返回 null。
 */
export function threeviewProject(points, edges, gap) {
  const front = points.map((p) => [p[0], -gap, p[2]]);
  const top = points.map((p) => [p[0], p[1], -gap]);
  const left = points.map((p) => [gap, p[1], p[2]]);
  let checkLen = 0, checkHeight = 0, checkWidth = 0, checkPlane = 0;
  for (let i = 0; i < points.length; i++) {
    checkLen = Math.max(checkLen, Math.abs(front[i][0] - top[i][0]));
    checkHeight = Math.max(checkHeight, Math.abs(front[i][2] - left[i][2]));
    checkWidth = Math.max(checkWidth, Math.abs(top[i][1] - left[i][1]));
    checkPlane = Math.max(
      checkPlane,
      Math.abs(front[i][1] + gap), Math.abs(top[i][2] + gap), Math.abs(left[i][0] - gap)
    );
  }
  const tol = TV3D_COORD_EPS * Math.max(1, Math.abs(gap));
  if (![checkLen, checkHeight, checkWidth, checkPlane].every((x) => Number.isFinite(x) && x <= tol)) {
    return null;
  }
  return { front, top, left, checkLen, checkHeight, checkWidth, checkPlane };
}

/** 三视图各视图图心（用于视图名标注定位） */
export function viewCentroid(pts) {
  if (!pts.length) return [0, 0, 0];
  const s = pts.reduce((acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]], [0, 0, 0]);
  return [s[0] / pts.length, s[1] / pts.length, s[2] / pts.length];
}

/**
 * 图元解析主入口（纯函数）。
 * cmd: { id, points, edges, viewGap, asSolid, asFront, asTop, asLeft, asProjectors,
 *        asVertices, labelViews, vertexSize, solidColor, frontColor, topColor, leftColor,
 *        projectorColor, labelColor, opacity }
 * state 仅用于 id 避让（读 state.objects[].id），不修改。
 */
export function resolveThreeview3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'tv3d' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const viewGapRaw = cmd.viewGap === undefined ? TV3D_VIEWGAP_DEFAULT : num(cmd.viewGap);
  if (viewGapRaw === null || viewGapRaw < TV3D_VIEWGAP_MIN || viewGapRaw > TV3D_VIEWGAP_MAX) {
    return { ok: false, error: `viewGap 需为 ${TV3D_VIEWGAP_MIN}~${TV3D_VIEWGAP_MAX}` };
  }
  const vertexSizeRaw = cmd.vertexSize === undefined ? TV3D_VERTEX_SIZE_DEFAULT : num(cmd.vertexSize);
  if (vertexSizeRaw === null || vertexSizeRaw < TV3D_VERTEX_SIZE_MIN || vertexSizeRaw > TV3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${TV3D_VERTEX_SIZE_MIN}~${TV3D_VERTEX_SIZE_MAX}` };
  }

  const boolFields = ['asSolid', 'asFront', 'asTop', 'asLeft', 'asProjectors', 'asVertices', 'labelViews'];
  const boolDefaults = {
    asSolid: true, asFront: true, asTop: true, asLeft: true,
    asProjectors: false, asVertices: true, labelViews: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  const geoFields = ['asSolid', 'asFront', 'asTop', 'asLeft'];
  if (!geoFields.some((f) => flags[f])) return { ok: false, error: '四个几何视图开关至少开一个' };

  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['solidColor', 'frontColor', 'topColor', 'leftColor', 'projectorColor', 'labelColor'];
  const isColor = (v) => typeof v === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim());
  for (const k of colorFields) {
    if (cmd[k] !== undefined && !isColor(cmd[k])) return { ok: false, error: `${k} 颜色非法` };
  }
  const solidColor = color(cmd.solidColor, DEFAULT_SOLID_COLOR);
  const frontColor = color(cmd.frontColor, DEFAULT_FRONT_COLOR);
  const topColor = color(cmd.topColor, DEFAULT_TOP_COLOR);
  const leftColor = color(cmd.leftColor, DEFAULT_LEFT_COLOR);
  const projectorColor = color(cmd.projectorColor, DEFAULT_PROJECTOR_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  const pointsOmitted = cmd.points === undefined || cmd.points === null;
  const points = parseThreeviewPoints(cmd.points);
  if (!points) {
    return { ok: false, error: `points 需为 ${TV3D_VERTEX_MIN}~${TV3D_VERTEX_MAX} 个合法三维点` };
  }
  const edges = parseThreeviewEdges(cmd.edges, points.length, pointsOmitted);
  if (!edges) return { ok: false, error: `edges 非法（索引越界/自环/非整数对/超过 ${TV3D_EDGES_MAX} 条）` };

  const proj = threeviewProject(points, edges, viewGapRaw);
  if (!proj) return { ok: false, error: '三视图守恒失败（长对正/高平齐/宽相等或落面校验未通过）' };

  const visibleViews = ['asSolid', 'asFront', 'asTop', 'asLeft'].filter((f) => flags[f]).length;
  const segmentCount = edges.length * visibleViews + (flags.asProjectors && viewGapRaw > 0 ? points.length * 3 : 0);
  if (segmentCount > TV3D_MAX_SEGMENTS) {
    return { ok: false, error: `线段总数 ${segmentCount} 超过上限 ${TV3D_MAX_SEGMENTS}` };
  }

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
  const mkLine = (id, p1, p2, col) => ({
    id, type: 'line', text: '', color: col, opacity: lineOpacity,
    pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1],
    p: { x1: p1[0], y1: p1[1], z1: p1[2], x2: p2[0], y2: p2[1], z2: p2[2] },
  });
  const mkPoint = (id, q, col) => ({
    id, type: 'point', text: '', color: col, opacity: lineOpacity,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: { s: vertexSizeRaw },
  });
  const mkLabel = (id, text, q) => ({
    id, type: 'label', text, color: labelColor, opacity: 1,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: {},
  });

  const items = [];
  const frontV = proj.front.map(rv);
  const topV = proj.top.map(rv);
  const leftV = proj.left.map(rv);
  const solidV = points.map(rv);

  const drawEdges = (viewPts, tag, col) => {
    for (const [i, j] of edges) {
      items.push(mkLine(nextId(`${stem}_${tag}_${i}_${j}`.slice(0, 64)), viewPts[i], viewPts[j], col));
    }
  };
  if (flags.asSolid) drawEdges(solidV, 'solid', solidColor);
  if (flags.asFront) drawEdges(frontV, 'front', frontColor);
  if (flags.asTop) drawEdges(topV, 'top', topColor);
  if (flags.asLeft) drawEdges(leftV, 'left', leftColor);

  if (flags.asProjectors && viewGapRaw > 0) {
    for (let i = 0; i < points.length; i++) {
      items.push(mkLine(nextId(`${stem}_projF_${i}`.slice(0, 64)), solidV[i], frontV[i], projectorColor));
      items.push(mkLine(nextId(`${stem}_projT_${i}`.slice(0, 64)), solidV[i], topV[i], projectorColor));
      items.push(mkLine(nextId(`${stem}_projL_${i}`.slice(0, 64)), solidV[i], leftV[i], projectorColor));
    }
  }

  if (flags.asVertices) {
    for (let i = 0; i < points.length; i++) {
      if (flags.asFront) items.push(mkPoint(nextId(`${stem}_vf_${i}`.slice(0, 64)), frontV[i], frontColor));
      if (flags.asTop) items.push(mkPoint(nextId(`${stem}_vt_${i}`.slice(0, 64)), topV[i], topColor));
      if (flags.asLeft) items.push(mkPoint(nextId(`${stem}_vl_${i}`.slice(0, 64)), leftV[i], leftColor));
    }
  }

  if (flags.labelViews) {
    const cf = viewCentroid(frontV);
    const ct = viewCentroid(topV);
    const cl = viewCentroid(leftV);
    if (flags.asFront) items.push(mkLabel(nextId(`${stem}_lbF`.slice(0, 64)), '主视图 长×高', rv([cf[0], cf[1] - LABEL_LIFT, cf[2]])));
    if (flags.asTop) items.push(mkLabel(nextId(`${stem}_lbT`.slice(0, 64)), '俯视图 长×宽', rv([ct[0], ct[1], ct[2] - LABEL_LIFT])));
    if (flags.asLeft) items.push(mkLabel(nextId(`${stem}_lbL`.slice(0, 64)), '左视图 宽×高', rv([cl[0] + LABEL_LIFT, cl[1], cl[2]])));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      vertexCount: points.length, edgeCount: edges.length,
      viewGap: r4(viewGapRaw), vertexSize: r4(vertexSizeRaw),
      asSolid: flags.asSolid, asFront: flags.asFront, asTop: flags.asTop, asLeft: flags.asLeft,
      asProjectors: flags.asProjectors, asVertices: flags.asVertices, labelViews: flags.labelViews,
      points: solidV, front: frontV, top: topV, left: leftV,
      checkLen: r4(proj.checkLen), checkHeight: r4(proj.checkHeight),
      checkWidth: r4(proj.checkWidth), checkPlane: r4(proj.checkPlane),
      solidColor, frontColor, topColor, leftColor, projectorColor, labelColor, opacity: lineOpacity,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
