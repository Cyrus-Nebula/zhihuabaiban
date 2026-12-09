/**
 * 立体画板 AI 命令 D58：平面截正十二面体截面（sectiondodecahedron3d）纯函数几何内核。
 *
 * 与 js/executor.js（2D / JSXGraph 协议）完全平行、互不引用；不 import three、不碰 DOM，
 * 所有画板副作用通过 resolveSectionDodecahedron3D 注入的 api / 返回 items 完成。
 *
 * 几何口径：正十二面体 20 顶点取标准黄金比坐标 (±1,±1,±1)、(0,±1/φ,±φ)、
 * (±1/φ,±φ,0)、(±φ,0,±1/φ)，先按外接球半径 √3 归一化再乘 radius 平移到 center。
 * 30 棱为端点距离恰为棱长 a=2·radius/(φ√3) 的顶点对（每顶点 3 条棱）。对截平面
 * n·(X−center)=height，端点 P 的有向距离 f(P)=n·(P−center)−height；棱 AB 相交当且仅当
 * f(A)、f(B) 异号，Q=A+t(B−A)、t=f(A)/(f(A)−f(B))，端点落平面取端点本身。交点去重后
 * 按截面中心处正交基 u、v 的极角排序成 3~10 边凸多边形（正十二面体中心截面最多十边形）；
 * 面积用 Newell 面积向量并用 u-v 平面 shoelace 二阶交叉校验，周长逐边求和。
 *
 * 教学案例：默认 normal=[1,1,1]、height=0（过相对顶点的 3 重轴垂面）截得正六边形
 * （S≈2.26728·radius²、L≈5.60503·radius）；normal=[1,0,φ]（面心 5 重轴）height=0 截得
 * 正十边形（最大截面，S≈2.56474·radius²、L≈5.77350·radius），height≈0.794654·radius
 * 缩到面层前截得正五边形；normal=[1,0,0]、height=0.5 截得八边形。
 * 棱长 a=2·radius/(φ√3)≈0.71364·radius、体积 V=(15+7√5)·a³/4≈2.78516·radius³。
 *
 * 与既有截面命令的区别：sectionicosahedron3d 截正二十面体（3~12 边）；
 * sectiontetrahedron3d 截正四面体（3~4 边）；sectionoctahedron3d 截正八面体（3~6 边）；
 * sectioncuboid3d 截正方体长方体；sectionsphere3d 截球得圆；sectioncone3d /
 * sectioncylinder3d 截圆锥圆柱得椭圆；sectionpyramid3d / sectionprism3d 截平行截面；
 * polyhedron3d 只画正多面体线框，都画不出平面截正十二面体的截面与读数。
 */

import { COORD_LIMIT, num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_COLOR = '#2b7fd4';
const DEFAULT_DODECA_COLOR = '#9fb2ce';
const DEFAULT_SECTION_COLOR = '#e0a020';
const DEFAULT_NORMAL_COLOR = '#7a8aa0';
const DEFAULT_LABEL_COLOR = '#d04040';

export const SECTIONDODECAHEDRON3D_RADIUS_MIN = 0.01;
export const SECTIONDODECAHEDRON3D_RADIUS_MAX = COORD_LIMIT;
export const SECTIONDODECAHEDRON3D_HEIGHT_MAX = COORD_LIMIT;
export const SECTIONDODECAHEDRON3D_VERTEX_SIZE_MIN = 0.01;
export const SECTIONDODECAHEDRON3D_VERTEX_SIZE_MAX = 1;
export const SECTIONDODECAHEDRON3D_VERTEX_SIZE_DEFAULT = 0.1;
export const SECTIONDODECAHEDRON3D_MAX_SEGMENTS = 4096;
export const SECTIONDODECAHEDRON3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
export const SECTIONDODECAHEDRON3D_DEFAULT_NORMAL = Object.freeze([1, 1, 1]);
export const SECTIONDODECAHEDRON3D_DEFAULT_RADIUS = 1;
export const SECTIONDODECAHEDRON3D_HEIGHT_DEFAULT = 0;
export const SECTIONDODECAHEDRON3D_SIDES_MIN = 3;
export const SECTIONDODECAHEDRON3D_SIDES_MAX = 10;

/** 黄金比 φ=(1+√5)/2；外接球归一化系数 √3；棱长（单位外接球）=2/(φ√3) */
const PHI = (1 + Math.sqrt(5)) / 2;
const RB = Math.sqrt(3);
const A = 1 / RB;
const C = 1 / (PHI * RB);
const D = PHI / RB;
export const DODECAHEDRON_EDGE_UNIT = 2 / (PHI * RB);

/**
 * 20 顶点单位方向：立方体 8 交错顶点 (±1,±1,±1)/√3 + 三组 (0,±1/φ,±φ)、
 * (±1/φ,±φ,0)、(±φ,0,±1/φ) 各 4 个，全部落在单位外接球上。
 */
const VERT_DIRS = Object.freeze([
  Object.freeze([A, A, A]), Object.freeze([A, A, -A]), Object.freeze([A, -A, A]), Object.freeze([A, -A, -A]),
  Object.freeze([-A, A, A]), Object.freeze([-A, A, -A]), Object.freeze([-A, -A, A]), Object.freeze([-A, -A, -A]),
  Object.freeze([0, C, D]), Object.freeze([0, C, -D]), Object.freeze([0, -C, D]), Object.freeze([0, -C, -D]),
  Object.freeze([C, D, 0]), Object.freeze([C, -D, 0]), Object.freeze([-C, D, 0]), Object.freeze([-C, -D, 0]),
  Object.freeze([D, 0, C]), Object.freeze([D, 0, -C]), Object.freeze([-D, 0, C]), Object.freeze([-D, 0, -C]),
]);

const EDGE_TARGET = DODECAHEDRON_EDGE_UNIT;
const EDGE_EPS = 1e-9;

const len3 = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dist3 = (a, b) => len3(sub3(a, b));

/** 30 条棱：单位方向距离恰为棱长的顶点对（每顶点 3 条），模块加载时确定、全程只读 */
function buildEdges() {
  const out = [];
  for (let i = 0; i < VERT_DIRS.length; i++) {
    for (let j = i + 1; j < VERT_DIRS.length; j++) {
      if (Math.abs(dist3(VERT_DIRS[i], VERT_DIRS[j]) - EDGE_TARGET) <= EDGE_EPS) {
        out.push(Object.freeze([i, j]));
      }
    }
  }
  return Object.freeze(out);
}
export const DODECA_EDGES = buildEdges();

const REL_TOL = 0.02;
const SIDES_NAME = Object.freeze({
  3: '三角形', 4: '四边形', 5: '五边形', 6: '六边形', 7: '七边形',
  8: '八边形', 9: '九边形', 10: '十边形',
});

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a) => {
  const m = len3(a);
  return m > 1e-9 ? [a[0] / m, a[1] / m, a[2] / m] : null;
};

/** 解析三维点：长度 3 的有限数值数组（数字字符串容错），否则 null */
export function parseDodecahedronPoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = [];
  for (const x of v) {
    const n = num(x);
    if (n === null) return null;
    out.push(clamp(n));
  }
  return out;
}

/** 正十二面体 20 顶点：center + radius·单位黄金比方向 */
export function dodecahedronVertices(center, radius) {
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

/** 点 p 是否落在棱 [A,B] 线段上（容差 tol） */
function pointOnEdge(p, A, B, tol) {
  const AB = sub3(B, A);
  const ab2 = dot3(AB, AB);
  if (ab2 <= 1e-18) return false;
  const t = dot3(sub3(p, A), AB) / ab2;
  if (t < -1e-6 || t > 1 + 1e-6) return false;
  const proj = add3(A, mul3(AB, t));
  return len3(sub3(p, proj)) <= tol;
}

/**
 * 平面与正十二面体求交：返回按绕法向极角排序的截面凸多边形顶点环。
 * @returns {{ok:boolean,points?:Array,center?:Array,error?:string}}
 */
export function planeDodecahedronSection(center, radius, n, height) {
  const verts = dodecahedronVertices(center, radius);
  const scale = Math.max(1, radius, Math.abs(height));
  const eps = 1e-9 * scale;
  const dedup = 1e-7 * scale;
  const raw = [];
  const push = (p) => {
    for (const q of raw) if (len3(sub3(p, q)) <= dedup) return;
    raw.push(p);
  };
  for (const [i, j] of DODECA_EDGES) {
    const A = verts[i], B = verts[j];
    const fA = signedDistance(A, center, n, height);
    const fB = signedDistance(B, center, n, height);
    if (Math.abs(fA) <= eps && Math.abs(fB) <= eps) {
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
  if (sides < SECTIONDODECAHEDRON3D_SIDES_MIN) return { ok: false, error: '平面与正十二面体不相交或截面退化' };
  if (sides > SECTIONDODECAHEDRON3D_SIDES_MAX) return { ok: false, error: `截面边数 ${sides} 超过十二面体上限 10` };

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
export function dodecahedronSectionNewell(pts) {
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
export function dodecahedronSectionShoelace(pts, qc, u, v) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = sub3(pts[i], qc), b = sub3(pts[(i + 1) % pts.length], qc);
    s += dot3(a, u) * dot3(b, v) - dot3(b, u) * dot3(a, v);
  }
  return Math.abs(s) / 2;
}

/** 周长 Σ|Qi+1−Qi| */
export function dodecahedronPerimeter(pts) {
  let L = 0;
  for (let i = 0; i < pts.length; i++) L += len3(sub3(pts[(i + 1) % pts.length], pts[i]));
  return L;
}

/** 正十二面体体积：V=(15+7√5)·a³/4，a=2·radius/(φ√3) */
export function dodecahedronVolume(radius) {
  const a = DODECAHEDRON_EDGE_UNIT * radius;
  return ((15 + 7 * Math.sqrt(5)) / 4) * a * a * a;
}

/**
 * 平面截正十二面体纯几何解（不含画板对象），供回归直接断言。
 * @param {Object} cmd 形如 {center,radius,normal,height}，也支持 {point} 代替 height
 * @returns {{ok:boolean,error?:string,...}|null}
 */
export function sectionDodecahedronGeometry(cmd) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const center = cmd.center === undefined ? SECTIONDODECAHEDRON3D_DEFAULT_CENTER.slice() : parseDodecahedronPoint(cmd.center);
  if (!center) return { ok: false, error: 'center 必须是三维坐标' };

  const radius = num(cmd.radius === undefined ? SECTIONDODECAHEDRON3D_DEFAULT_RADIUS : cmd.radius);
  if (radius === null || radius < SECTIONDODECAHEDRON3D_RADIUS_MIN || radius > SECTIONDODECAHEDRON3D_RADIUS_MAX) {
    return { ok: false, error: `radius 需为 ${SECTIONDODECAHEDRON3D_RADIUS_MIN}~${SECTIONDODECAHEDRON3D_RADIUS_MAX}` };
  }

  const normalIn = cmd.normal === undefined ? SECTIONDODECAHEDRON3D_DEFAULT_NORMAL.slice() : parseDodecahedronPoint(cmd.normal);
  const n = normalIn && unit(normalIn);
  if (!n) return { ok: false, error: 'normal 必须是非零三维向量' };

  let height;
  if (cmd.point !== undefined) {
    const point = parseDodecahedronPoint(cmd.point);
    if (!point) return { ok: false, error: 'point 必须是三维坐标' };
    height = signedDistance(point, center, n, 0);
  } else {
    height = num(cmd.height === undefined ? SECTIONDODECAHEDRON3D_HEIGHT_DEFAULT : cmd.height);
  }
  if (height === null || Math.abs(height) > SECTIONDODECAHEDRON3D_HEIGHT_MAX) {
    return { ok: false, error: `height 需为有限数且 |height|≤${SECTIONDODECAHEDRON3D_HEIGHT_MAX}` };
  }

  const sec = planeDodecahedronSection(center, radius, n, height);
  if (!sec.ok) return { ok: false, error: sec.error };
  const { points, center: qc, u, v, vertices } = sec;
  const nw = dodecahedronSectionNewell(points);
  if (!nw) return { ok: false, error: '截面多边形退化' };
  const S = nw.area;
  const shoelace = dodecahedronSectionShoelace(points, qc, u, v);
  const L = dodecahedronPerimeter(points);
  if (!(S > 1e-6) || !(L > 1e-6)) return { ok: false, error: '截面面积或周长退化' };

  const scale = Math.max(1, radius, Math.abs(height), S, L);
  const tol = REL_TOL * scale;
  for (const p of points) {
    if (Math.abs(signedDistance(p, center, n, height)) > tol) {
      return { ok: false, error: '截面顶点不落在截平面上' };
    }
    let onEdge = false;
    for (const [i, j] of DODECA_EDGES) {
      if (pointOnEdge(p, vertices[i], vertices[j], tol)) { onEdge = true; break; }
    }
    if (!onEdge) return { ok: false, error: '截面顶点不落在正十二面体棱上' };
  }
  if (Math.abs(S - shoelace) > tol) {
    return { ok: false, error: '截面面积 Newell 与 shoelace 双算不一致' };
  }

  return {
    ok: true, center, radius, normal: n, height, point: cmd.point === undefined ? null : parseDodecahedronPoint(cmd.point),
    vertices, points, sectionCenter: qc, u, v,
    sides: points.length, sidesName: SIDES_NAME[points.length] || `${points.length}边形`,
    area: S, area2: shoelace, perimeter: L, areaNormal: nw.n,
    edge: DODECAHEDRON_EDGE_UNIT * radius,
    volume: dodecahedronVolume(radius),
  };
}

/**
 * 由几何解生成画板图元（line / point / label），纯函数、零副作用。
 * getState 仅用于 id 避让，调用方缺失或抛错时降级为空场景。
 */
export function resolveSectionDodecahedron3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'sod' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const g = sectionDodecahedronGeometry(cmd);
  if (!g.ok) return { ok: false, error: g.error };

  const vs = num(cmd.vertexSize === undefined ? SECTIONDODECAHEDRON3D_VERTEX_SIZE_DEFAULT : cmd.vertexSize);
  if (vs === null || vs < SECTIONDODECAHEDRON3D_VERTEX_SIZE_MIN || vs > SECTIONDODECAHEDRON3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${SECTIONDODECAHEDRON3D_VERTEX_SIZE_MIN}~${SECTIONDODECAHEDRON3D_VERTEX_SIZE_MAX}` };
  }
  const vertexSize = r4(vs);

  const boolFields = [
    'asDodeca', 'asSection', 'asPoints', 'asNormal', 'asPerp',
    'labelSides', 'labelArea', 'labelPerimeter', 'labelDistance', 'labelVertices',
  ];
  const boolDefaults = {
    asDodeca: true, asSection: true, asPoints: false, asNormal: true, asPerp: true,
    labelSides: true, labelArea: true, labelPerimeter: false, labelDistance: true, labelVertices: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!flags.asDodeca && !flags.asSection && !flags.asNormal && !flags.asPerp) {
    return { ok: false, error: 'asDodeca / asSection / asNormal / asPerp 至少开一个' };
  }

  for (const f of ['color', 'dodecaColor', 'sectionColor', 'normalColor', 'labelColor']) {
    if (cmd[f] !== undefined && typeof cmd[f] !== 'string') return { ok: false, error: `${f} 必须是颜色字符串` };
  }
  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const lineColor = color(cmd.color, DEFAULT_COLOR);
  const dodecaColor = color(cmd.dodecaColor, DEFAULT_DODECA_COLOR);
  const sectionColor = color(cmd.sectionColor, DEFAULT_SECTION_COLOR);
  const normalColor = color(cmd.normalColor, DEFAULT_NORMAL_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  const dodecaLines = flags.asDodeca ? DODECA_EDGES.length : 0;
  const secLines = flags.asSection ? g.sides : 0;
  const auxLines = (flags.asNormal ? 1 : 0) + (flags.asPerp ? 1 : 0);
  const lineCount = dodecaLines + secLines + auxLines;
  if (lineCount > SECTIONDODECAHEDRON3D_MAX_SEGMENTS) {
    return { ok: false, error: `线段总数 ${lineCount} 超过上限 ${SECTIONDODECAHEDRON3D_MAX_SEGMENTS}` };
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
  const SYS = 'ABCDEFGHIJ';
  const normalLen = Math.max(1, Math.sqrt(g.area)) * 0.6;

  if (flags.asDodeca) {
    for (let i = 0; i < DODECA_EDGES.length; i++) {
      const [a, b] = DODECA_EDGES[i];
      items.push(mkLine(nextId(`${stem}_dod${i}`), VERTS[a], VERTS[b], dodecaColor));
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
      items.push(mkLabel(nextId(`${stem}_lv${i}`), SYS[i] || `P${i + 1}`, r4Vec(add3(g.points[i], mul3(g.normal, 0.12)))));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: C, radius: r4(g.radius), normal: N, height: r4(g.height),
      vertices: VERTS, section: SEC, sectionCenter: QC,
      sides: g.sides, sidesName: g.sidesName, area: r4(g.area), area2: r4(g.area2),
      perimeter: r4(g.perimeter), edge: r4(g.edge), volume: r4(g.volume),
      asDodeca: flags.asDodeca, asSection: flags.asSection, asPoints: flags.asPoints,
      asNormal: flags.asNormal, asPerp: flags.asPerp,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      segmentCount: items.filter((it) => it.type === 'line').length,
      itemCount: items.length,
      color: lineColor, dodecaColor, sectionColor, normalColor, labelColor, opacity: lineOpacity,
    },
  };
}
