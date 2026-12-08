import { COORD_LIMIT, num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体画板「平面截正八面体截面（sectionoctahedron3d）」纯函数语义层。
 *
 * 与平面截正方体 / 截球 / 截圆锥 / 截圆柱 / 截棱锥棱柱同口径：不 import three、
 * 不碰 DOM、不调用任何画板 api；全程只读入参，输出全新对象与数组。
 *
 * 作用：给一个正八面体（中心 center + 顶点到中心距离 radius）与一个截平面
 * （单位法向 n + 相对 center 的有向距离 height，即 n·(X−center)=height，
 * 也可用平面内一点 point 代替 height），求平面与 12 条棱的交点，按绕法向极角
 * 排序成凸截面多边形，一次画出八面体 12 棱线框 + 截面环 + 截面顶点小球 +
 * 法向示意 + 中心到截面中心垂线 + 边数 / 面积 / 周长 / 有向距离标注。
 *
 * 几何口径：6 顶点为 center±radius·e_x / e_y / e_z；12 棱为不同坐标轴上的
 * 顶点对。对每个端点 P 求 f(P)=n·(P−center)−height，棱 AB 相交当且仅当
 * f(A)、f(B) 异号，Q=A+t(B−A)、t=f(A)/(f(A)−f(B))，端点落平面取端点本身。
 * 交点去重后按截面中心处正交基 u、v 的极角排序成 3~6 边凸多边形；面积用
 * Newell 面积向量并用 u-v 平面 shoelace 二阶交叉校验，周长逐边求和。
 *
 * 教学案例：默认 normal=[1,1,1]、height=0 截得正六边形（六条棱中点，
 * 边长 radius/√2、面积 3√3·radius²/4）；normal=[0,0,1]、height=0 截得
 * 正方形（四个赤道顶点，面积 2·radius²）；|height| 接近 radius/√3 时截得三角形。
 *
 * 与既有命令的区别：sectionsphere3d 截球得圆；sectioncone3d /
 * sectioncylinder3d 截圆锥圆柱得椭圆；sectionpyramid3d / sectionprism3d
 * 截平行截面（相似缩放 / 全等）；sectioncuboid3d 截正方体长方体；
 * polyhedron3d 只画正多面体线框本身，都画不出平面截正八面体的截面与读数。
 */

const DEFAULT_COLOR = '#2b7fd4';
const DEFAULT_OCTA_COLOR = '#9fb2ce';
const DEFAULT_SECTION_COLOR = '#e0a020';
const DEFAULT_NORMAL_COLOR = '#7a8aa0';
const DEFAULT_LABEL_COLOR = '#d04040';

export const SECTIONOCTAHEDRON3D_RADIUS_MIN = 0.01;
export const SECTIONOCTAHEDRON3D_RADIUS_MAX = COORD_LIMIT;
export const SECTIONOCTAHEDRON3D_HEIGHT_MAX = COORD_LIMIT;
export const SECTIONOCTAHEDRON3D_VERTEX_SIZE_MIN = 0.01;
export const SECTIONOCTAHEDRON3D_VERTEX_SIZE_MAX = 1;
export const SECTIONOCTAHEDRON3D_VERTEX_SIZE_DEFAULT = 0.1;
export const SECTIONOCTAHEDRON3D_MAX_SEGMENTS = 4096;
export const SECTIONOCTAHEDRON3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
export const SECTIONOCTAHEDRON3D_DEFAULT_NORMAL = Object.freeze([1, 1, 1]);
export const SECTIONOCTAHEDRON3D_DEFAULT_RADIUS = 1;
export const SECTIONOCTAHEDRON3D_HEIGHT_DEFAULT = 0;
export const SECTIONOCTAHEDRON3D_SIDES_MIN = 3;
export const SECTIONOCTAHEDRON3D_SIDES_MAX = 6;

/** 6 顶点方向：+x −x +y −y +z −z */
const VERT_DIRS = Object.freeze([
  Object.freeze([1, 0, 0]), Object.freeze([-1, 0, 0]),
  Object.freeze([0, 1, 0]), Object.freeze([0, -1, 0]),
  Object.freeze([0, 0, 1]), Object.freeze([0, 0, -1]),
]);
/** 12 条棱： indices 的轴类别 floor(i/2) 不同即相连 */
export const OCTA_EDGES = Object.freeze(
  [[0, 2], [0, 3], [0, 4], [0, 5], [1, 2], [1, 3], [1, 4], [1, 5], [2, 4], [2, 5], [3, 4], [3, 5]]
    .map((e) => Object.freeze(e)),
);

const REL_TOL = 0.02;
const SIDES_NAME = Object.freeze({ 3: '三角形', 4: '四边形', 5: '五边形', 6: '六边形' });

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len3 = (a) => Math.sqrt(dot3(a, a));
const unit = (a) => {
  const m = len3(a);
  return m > 1e-9 ? [a[0] / m, a[1] / m, a[2] / m] : null;
};

/** 解析三维点：长度 3 的有限数值数组（数字字符串容错），否则 null */
export function parseOctahedronPoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = [];
  for (const x of v) {
    const n = num(x);
    if (n === null) return null;
    out.push(clamp(n));
  }
  return out;
}

/** 正八面体 6 顶点：center + radius·(±e_x / ±e_y / ±e_z) */
export function octahedronVertices(center, radius) {
  return VERT_DIRS.map((d) => [
    center[0] + d[0] * radius,
    center[1] + d[1] * radius,
    center[2] + d[2] * radius,
  ]);
}

/** 端点 P 相对截平面的有向距离 f=n·(P−center)−height */
export function signedDistance(p, center, n, height) {
  return dot3(n, sub3(p, center)) - height;
}

/**
 * 平面与正八面体求交：返回按绕法向极角排序的截面凸多边形顶点环。
 * @returns {{ok:boolean,points?:Array,center?:Array,error?:string}}
 */
export function planeOctahedronSection(center, radius, n, height) {
  const verts = octahedronVertices(center, radius);
  const scale = Math.max(1, radius, Math.abs(height));
  const eps = 1e-9 * scale;
  const dedup = 1e-7 * scale;
  const raw = [];
  const push = (p) => {
    for (const q of raw) if (len3(sub3(p, q)) <= dedup) return;
    raw.push(p);
  };
  for (const [i, j] of OCTA_EDGES) {
    const A = verts[i], B = verts[j];
    const fA = signedDistance(A, center, n, height);
    const fB = signedDistance(B, center, n, height);
    if (Math.abs(fA) <= eps && Math.abs(fB) <= eps) {
      // 整条棱落在截平面内（如 z=0 过赤道、平面与八面体某个面重合）：
      // 该棱本身就是截面的一条边，保留两端点参与后续极角排序。
      push(A); push(B); continue;
    }
    if (Math.abs(fA) <= eps) { push(A); continue; }
    if (Math.abs(fB) <= eps) { push(B); continue; }
    if (fA * fB < 0) {
      const t = fA / (fA - fB);
      push(add3(A, mul3(sub3(B, A), t)));
    }
  }
  const sides = raw.length;
  if (sides < SECTIONOCTAHEDRON3D_SIDES_MIN) return { ok: false, error: '平面与正八面体不相交或截面退化' };
  if (sides > SECTIONOCTAHEDRON3D_SIDES_MAX) return { ok: false, error: `截面边数 ${sides} 超过八面体上限 6` };

  const c = [0, 0, 0];
  for (const p of raw) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  const qc = mul3(c, 1 / sides);

  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  let ref = axes[0];
  for (const e of axes) if (Math.abs(dot3(n, e)) < Math.abs(dot3(n, ref))) ref = e;
  const u = unit(cross3(n, ref));
  if (!u) return { ok: false, error: '截面基向量退化' };
  const v = cross3(n, u);

  const pts = raw.slice();
  pts.sort((A, B) => {
    const a = sub3(A, qc), b = sub3(B, qc);
    return Math.atan2(dot3(a, v), dot3(a, u)) - Math.atan2(dot3(b, v), dot3(b, u));
  });
  return { ok: true, points: pts, center: qc, u, v, vertices: verts };
}

/** 截面多边形 Newell 面积向量：Nv=Σcross(Qi,Qi+1)/2，面积=|Nv|，法向=unit(Nv) */
export function octahedronSectionNewell(pts) {
  if (!Array.isArray(pts) || pts.length < 3) return null;
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    nx += p[1] * q[2] - p[2] * q[1];
    ny += p[2] * q[0] - p[0] * q[2];
    nz += p[0] * q[1] - p[1] * q[0];
  }
  const areaVec = [nx / 2, ny / 2, nz / 2];
  const area = len3(areaVec);
  const n = unit(areaVec);
  return n ? { areaVec, area, n } : null;
}

/** u-v 平面 shoelace 面积（二阶交叉校验，取绝对值） */
export function octahedronSectionShoelace(pts, qc, u, v) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = sub3(pts[i], qc), b = sub3(pts[(i + 1) % pts.length], qc);
    s += dot3(a, u) * dot3(b, v) - dot3(b, u) * dot3(a, v);
  }
  return Math.abs(s) / 2;
}

/** 周长 Σ|Qi+1−Qi| */
export function octahedronPerimeter(pts) {
  let L = 0;
  for (let i = 0; i < pts.length; i++) L += len3(sub3(pts[(i + 1) % pts.length], pts[i]));
  return L;
}

/**
 * 平面截正八面体纯几何解（不含画板对象），供回归直接断言。
 * @param {Object} cmd 形如 {center,radius,normal,height}，也支持 {point} 代替 height
 * @returns {{ok:boolean,error?:string,...}|null}
 */
export function sectionOctahedronGeometry(cmd) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const center = cmd.center === undefined ? SECTIONOCTAHEDRON3D_DEFAULT_CENTER.slice() : parseOctahedronPoint(cmd.center);
  if (!center) return { ok: false, error: 'center 必须是三维坐标' };

  const radius = num(cmd.radius === undefined ? SECTIONOCTAHEDRON3D_DEFAULT_RADIUS : cmd.radius);
  if (radius === null || radius < SECTIONOCTAHEDRON3D_RADIUS_MIN || radius > SECTIONOCTAHEDRON3D_RADIUS_MAX) {
    return { ok: false, error: `radius 需为 ${SECTIONOCTAHEDRON3D_RADIUS_MIN}~${SECTIONOCTAHEDRON3D_RADIUS_MAX}` };
  }

  const normalIn = cmd.normal === undefined ? SECTIONOCTAHEDRON3D_DEFAULT_NORMAL.slice() : parseOctahedronPoint(cmd.normal);
  const n = normalIn && unit(normalIn);
  if (!n) return { ok: false, error: 'normal 必须是非零三维向量' };

  let height;
  if (cmd.point !== undefined) {
    const point = parseOctahedronPoint(cmd.point);
    if (!point) return { ok: false, error: 'point 必须是三维坐标' };
    height = signedDistance(point, center, n, 0);
  } else {
    height = num(cmd.height === undefined ? SECTIONOCTAHEDRON3D_HEIGHT_DEFAULT : cmd.height);
  }
  if (height === null || Math.abs(height) > SECTIONOCTAHEDRON3D_HEIGHT_MAX) {
    return { ok: false, error: `height 需为有限数且 |height|≤${SECTIONOCTAHEDRON3D_HEIGHT_MAX}` };
  }

  const sec = planeOctahedronSection(center, radius, n, height);
  if (!sec.ok) return { ok: false, error: sec.error };
  const { points, center: qc, u, v, vertices } = sec;
  const nw = octahedronSectionNewell(points);
  if (!nw) return { ok: false, error: '截面多边形退化' };
  const S = nw.area;
  const shoelace = octahedronSectionShoelace(points, qc, u, v);
  const L = octahedronPerimeter(points);
  if (!(S > 1e-6) || !(L > 1e-6)) return { ok: false, error: '截面面积或周长退化' };

  const scale = Math.max(1, radius, Math.abs(height), S, L);
  const onFace = (p) => {
    const q = sub3(p, center);
    const l1 = Math.abs(q[0]) + Math.abs(q[1]) + Math.abs(q[2]);
    let zeroCount = 0;
    for (let i = 0; i < 3; i++) if (Math.abs(q[i]) <= REL_TOL * scale) zeroCount++;
    return zeroCount >= 1 && Math.abs(l1 - radius) <= REL_TOL * scale;
  };
  for (const p of points) {
    if (Math.abs(signedDistance(p, center, n, height)) > REL_TOL * scale) {
      return { ok: false, error: '截面顶点不落在截平面上' };
    }
    if (!onFace(p)) return { ok: false, error: '截面顶点不落在正八面体棱上' };
  }
  if (Math.abs(S - shoelace) > REL_TOL * scale) {
    return { ok: false, error: '截面面积 Newell 与 shoelace 双算不一致' };
  }

  return {
    ok: true, center, radius, normal: n, height, point: cmd.point === undefined ? null : parseOctahedronPoint(cmd.point),
    vertices, points, sectionCenter: qc, u, v,
    sides: points.length, sidesName: SIDES_NAME[points.length] || `${points.length}边形`,
    area: S, area2: shoelace, perimeter: L, areaNormal: nw.n,
    volume: (4 / 3) * radius * radius * radius,
  };
}

/** 由几何解生成画板图元（point / line / label），纯函数、零副作用 */
export function resolveSectionOctahedron3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'soo' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const g = sectionOctahedronGeometry(cmd);
  if (!g.ok) return { ok: false, error: g.error };

  const vs = num(cmd.vertexSize === undefined ? SECTIONOCTAHEDRON3D_VERTEX_SIZE_DEFAULT : cmd.vertexSize);
  if (vs === null || vs < SECTIONOCTAHEDRON3D_VERTEX_SIZE_MIN || vs > SECTIONOCTAHEDRON3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${SECTIONOCTAHEDRON3D_VERTEX_SIZE_MIN}~${SECTIONOCTAHEDRON3D_VERTEX_SIZE_MAX}` };
  }
  const vertexSize = r4(vs);

  const boolFields = [
    'asOcta', 'asSection', 'asPoints', 'asNormal', 'asPerp',
    'labelSides', 'labelArea', 'labelPerimeter', 'labelDistance', 'labelVertices',
  ];
  const boolDefaults = {
    asOcta: true, asSection: true, asPoints: false, asNormal: true, asPerp: true,
    labelSides: true, labelArea: true, labelPerimeter: false, labelDistance: true, labelVertices: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!flags.asOcta && !flags.asSection && !flags.asNormal && !flags.asPerp) {
    return { ok: false, error: 'asOcta / asSection / asNormal / asPerp 至少开一个' };
  }

  for (const f of ['color', 'octaColor', 'sectionColor', 'normalColor', 'labelColor']) {
    if (cmd[f] !== undefined && typeof cmd[f] !== 'string') return { ok: false, error: `${f} 必须是颜色字符串` };
  }
  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const lineColor = color(cmd.color, DEFAULT_COLOR);
  const octaColor = color(cmd.octaColor, DEFAULT_OCTA_COLOR);
  const sectionColor = color(cmd.sectionColor, DEFAULT_SECTION_COLOR);
  const normalColor = color(cmd.normalColor, DEFAULT_NORMAL_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  const octaLines = flags.asOcta ? OCTA_EDGES.length : 0;
  const secLines = flags.asSection ? g.sides : 0;
  const auxLines = (flags.asNormal ? 1 : 0) + (flags.asPerp ? 1 : 0);
  const lineCount = octaLines + secLines + auxLines;
  if (lineCount > SECTIONOCTAHEDRON3D_MAX_SEGMENTS) {
    return { ok: false, error: `线段总数 ${lineCount} 超过上限 ${SECTIONOCTAHEDRON3D_MAX_SEGMENTS}` };
  }

  const stem = prefix.slice(0, 56);
  const used = new Set(
    (state && Array.isArray(state.objects) ? state.objects : [])
      .map((o) => o && o.id).filter(Boolean),
  );
  const nextId = (want) => {
    if (!used.has(want)) { used.add(want); return want; }
    let k = 2;
    let cand = `${want.slice(0, 56)}_${k}`.slice(0, 64);
    while (used.has(cand)) { cand = `${want.slice(0, 56)}_${++k}`.slice(0, 64); }
    used.add(cand);
    return cand;
  };

  const mkLine = (id, p1, p2, col = lineColor) => ({
    id, type: 'line', text: '', color: col, opacity: lineOpacity,
    pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1],
    p: { x1: p1[0], y1: p1[1], z1: p1[2], x2: p2[0], y2: p2[1], z2: p2[2] },
  });
  const mkPoint = (id, q, col = lineColor) => ({
    id, type: 'point', text: '', color: col, opacity: lineOpacity,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: { s: vertexSize },
  });
  const mkLabel = (id, text, q) => ({
    id, type: 'label', text, color: labelColor, opacity: 1,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: {},
  });

  const items = [];
  const C = r4Vec(g.center), QC = r4Vec(g.sectionCenter), N = r4Vec(g.normal);
  const SEC = g.points.map(r4Vec), VERTS = g.vertices.map(r4Vec);
  const SYS = Object.freeze(['A', 'B', 'C', 'D', 'E', 'F']);
  const normalLen = Math.max(1, Math.sqrt(g.area)) * 0.6;

  if (flags.asOcta) {
    for (let i = 0; i < OCTA_EDGES.length; i++) {
      const [a, b] = OCTA_EDGES[i];
      items.push(mkLine(nextId(`${stem}_oct${i}`), VERTS[a], VERTS[b], octaColor));
    }
  }
  if (flags.asSection) {
    for (let i = 0; i < g.sides; i++) {
      items.push(mkLine(nextId(`${stem}_sec${i}`), SEC[i], SEC[(i + 1) % g.sides], sectionColor));
    }
  }
  if (flags.asNormal) {
    items.push(mkLine(nextId(`${stem}_n`), QC, r4Vec(add3(g.sectionCenter, mul3(g.normal, normalLen))), normalColor));
  }
  if (flags.asPerp) {
    items.push(mkLine(nextId(`${stem}_perp`), C, QC, normalColor));
  }
  if (flags.asPoints) {
    for (let i = 0; i < g.sides; i++) items.push(mkPoint(nextId(`${stem}_p${i}`), SEC[i], sectionColor));
  }
  if (flags.labelSides) items.push(mkLabel(nextId(`${stem}_lSides`), `截面：${g.sidesName}（${g.sides}边）`, r4Vec(add3(g.sectionCenter, mul3(g.normal, 0.25)))));
  if (flags.labelArea) items.push(mkLabel(nextId(`${stem}_lArea`), `S截=${r4(g.area)}`, r4Vec(add3(g.sectionCenter, mul3(g.normal, -0.25)))));
  if (flags.labelPerimeter) items.push(mkLabel(nextId(`${stem}_lPerim`), `L截=${r4(g.perimeter)}`, r4Vec(add3(g.sectionCenter, mul3(g.normal, -0.45)))));
  if (flags.labelDistance) items.push(mkLabel(nextId(`${stem}_lDist`), `d=${r4(g.height)}`, r4Vec(add3(g.center, mul3(g.normal, 0.25)))));
  if (flags.labelVertices) {
    for (let i = 0; i < g.sides; i++) {
      items.push(mkLabel(nextId(`${stem}_lv${i}`), SYS[i], r4Vec(add3(g.points[i], mul3(g.normal, 0.12)))));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: C, radius: r4(g.radius), normal: N, height: r4(g.height),
      vertices: VERTS, section: SEC, sectionCenter: QC,
      sides: g.sides, sidesName: g.sidesName, area: r4(g.area), area2: r4(g.area2),
      perimeter: r4(g.perimeter), volume: r4(g.volume),
      asOcta: flags.asOcta, asSection: flags.asSection, asPoints: flags.asPoints,
      asNormal: flags.asNormal, asPerp: flags.asPerp,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      segmentCount: items.filter((it) => it.type === 'line').length,
      itemCount: items.length,
      color: lineColor, octaColor, sectionColor, normalColor, labelColor, opacity: lineOpacity,
    },
  };
}
