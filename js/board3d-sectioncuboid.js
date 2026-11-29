/**
 * 立体画板「平面截正方体 / 长方体截面（sectioncuboid3d）」纯函数语义层（2026-11-29 D54 增量）
 *
 * 与 js/board3d-sectionprism.js / -sectionpyramid.js / -sectionsphere.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，是**纯函数**，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state。
 *
 * 作用：给一个长方体（中心 center + 三轴全尺寸 size=[sx,sy,sz]）与一个截平面
 * （单位法向 n、相对 center 的有向距离 height，即平面方程 n·(X−center)=height），
 * 求平面与长方体 12 条棱的交点，按绕法向的角度排序成凸截面多边形（3~6 边），
 * 一次画出长方体 12 棱线框 + 截面多边形环 + 截面顶点小球 + 法向示意 + 垂线段 +
 * 边数 / 面积 / 周长 / 有向距离标注。
 * 直接服务「平面截正方体 / 长方体的截面形状（三角/四边/五边/六边形）」高考核心用例；
 * 默认 center=[0,0,0] / size=[2,2,2] / n=[1,1,1]/√3 / height=0 截出正六边形（六条棱中点），
 * 是「平面截正方体得正六边形」的经典教学案例。
 *
 * 与既有命令的区别（不重复造轮子）：
 *   - sectionsphere3d：截的是球，截面永远是圆；
 *   - sectioncone3d / sectioncylinder3d：截的是圆锥 / 圆柱，截面是椭圆；
 *   - sectionpyramid3d / sectionprism3d：截的是棱锥 / 棱柱的平行截面（相似缩放 / 全等），
 *     截面与底面平行；本命令截面是任意朝向平面，截口可能是 3~6 边形的任意凸多边形；
 *   - polyhedron3d：只画正方体 / 正多面体线框本身，画不出「平面截口 + 边数 / 面积读数」；
 *   - plane3d：只画任意朝向的矩形面片，不保证它是某平面的真实截口、也不算面积。
 *
 * 几何口径（纯解析解，不用迭代）：
 *   8 顶点 V=center+(±sx/2, ±sy/2, ±sz/2)，12 条棱为恰有一个坐标分量变化的顶点对。
 *   对每个端点 P 计算有向距离 f(P)=n·(P−center)−height；棱 AB 与平面相交当且仅当
 *   f(A)、f(B) 异号，交点 Q=A+t(B−A)，t=f(A)/(f(A)−f(B))；端点落在平面上则取端点本身。
 *   交点去重后（平面过顶点时相邻两棱给出同一点）按截面中心 Qc 处两正交基 u、v 的
 *   极角 atan2 排序成凸多边形；面积用 Newell 面积向量 |Σcross(Qi,Qi+1)/2|，
 *   并用 u-v 平面 shoelace 二阶交叉校验，周长=Σ|Qi+1−Qi|。
 *   恒等式：每个交点 Q 满足 n·(Q−center)=height（恒在截平面）、且至少两个坐标分量
 *   恰为 ±半尺寸（恒在某条棱上）、交点数 ∈[3,6]（平面截长方体最多六边形）、
 *   面积>0、Newell 面积与 shoelace 面积相等。任一守恒失败整条拒绝，绝不画假截面。
 */

/** 坐标钳制上限 / 默认颜色 */
const COORD_LIMIT = 10000;
const DEFAULT_COLOR = '#2b7fd4';
const DEFAULT_BOX_COLOR = '#9fb2ce';
const DEFAULT_SECTION_COLOR = '#e0a020';
const DEFAULT_NORMAL_COLOR = '#7a8aa0';
const DEFAULT_LABEL_COLOR = '#d04040';

export const SECTIONCUBOID3D_SIZE_MIN = 0.01;
export const SECTIONCUBOID3D_SIZE_MAX = COORD_LIMIT;
export const SECTIONCUBOID3D_HEIGHT_MAX = COORD_LIMIT;
export const SECTIONCUBOID3D_VERTEX_SIZE_MIN = 0.01;
export const SECTIONCUBOID3D_VERTEX_SIZE_MAX = 1;
export const SECTIONCUBOID3D_VERTEX_SIZE_DEFAULT = 0.1;
export const SECTIONCUBOID3D_MAX_SEGMENTS = 4096;
export const SECTIONCUBOID3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
export const SECTIONCUBOID3D_DEFAULT_SIZE = Object.freeze([2, 2, 2]);
export const SECTIONCUBOID3D_DEFAULT_NORMAL = Object.freeze([1, 1, 1]);
export const SECTIONCUBOID3D_HEIGHT_DEFAULT = 0;
export const SECTIONCUBOID3D_SIDES_MIN = 3;
export const SECTIONCUBOID3D_SIDES_MAX = 6;

/** 长方体 8 顶点顺序：低三位 z=-, 高四位 z=+；同层按 (x,y) 的 (-,-)/(+,-)/(+,+)/(-,+) */
const VERT_SIGNS = Object.freeze([
  [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
  [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
]);
/** 12 条棱（恰有一个坐标分量变化的顶点对） */
export const BOX_EDGES = Object.freeze([
  Object.freeze([0, 1]), Object.freeze([1, 2]), Object.freeze([2, 3]), Object.freeze([3, 0]),
  Object.freeze([4, 5]), Object.freeze([5, 6]), Object.freeze([6, 7]), Object.freeze([7, 4]),
  Object.freeze([0, 4]), Object.freeze([1, 5]), Object.freeze([2, 6]), Object.freeze([3, 7]),
]);

const REL_TOL = 0.02;
const SIDES_NAME = Object.freeze({ 3: '三角形', 4: '四边形', 5: '五边形', 6: '六边形' });

export function num(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function isId(v) {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);
}

function clamp(x) {
  return Math.min(COORD_LIMIT, Math.max(-COORD_LIMIT, x));
}

function r4(x) {
  const n = Math.round(x * 1e4) / 1e4;
  return n === 0 ? 0 : n;
}

function r4Vec(p) {
  return p.map((x) => r4(clamp(x)));
}

/** 解析三维点：长度 3 的有限数值数组（数字字符串容错），否则 null */
export function parseCuboidPoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = [];
  for (const x of v) {
    const n = num(x);
    if (n === null) return null;
    out.push(clamp(n));
  }
  return out;
}

function color(v, def) {
  return typeof v === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim()) ? v.trim() : def;
}

function opacity(v) {
  const n = num(v);
  if (n === null) return 1;
  return Math.min(1, Math.max(0.1, n));
}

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

/** 长方体 8 顶点：center + (±sx/2, ±sy/2, ±sz/2) */
export function cuboidVertices(center, size) {
  const half = [size[0] / 2, size[1] / 2, size[2] / 2];
  return VERT_SIGNS.map((s) => [
    center[0] + s[0] * half[0],
    center[1] + s[1] * half[1],
    center[2] + s[2] * half[2],
  ]);
}

/** 端点 P 相对截平面的有向距离 f=n·(P−center)−height */
export function signedDistance(p, center, n, height) {
  return dot3(n, sub3(p, center)) - height;
}

/**
 * 平面与长方体求交：返回按绕法向极角排序的截面凸多边形顶点环。
 * @returns {{ok:boolean,points?:Array,center?:Array,error?:string}}
 */
export function planeCuboidSection(center, size, n, height) {
  const verts = cuboidVertices(center, size);
  const scale = Math.max(1, size[0], size[1], size[2], Math.abs(height));
  const eps = 1e-9 * scale;
  const dedup = 1e-7 * scale;
  const raw = [];
  const push = (p) => {
    for (const q of raw) if (len3(sub3(p, q)) <= dedup) return;
    raw.push(p);
  };
  for (const [i, j] of BOX_EDGES) {
    const A = verts[i], B = verts[j];
    const fA = signedDistance(A, center, n, height);
    const fB = signedDistance(B, center, n, height);
    if (Math.abs(fA) <= eps && Math.abs(fB) <= eps) {
      return { ok: false, error: '截平面与长方体某个面重合（截面退化）' };
    }
    if (Math.abs(fA) <= eps) { push(A); continue; }
    if (Math.abs(fB) <= eps) { push(B); continue; }
    if (fA * fB < 0) {
      const t = fA / (fA - fB);
      push(add3(A, mul3(sub3(B, A), t)));
    }
  }
  const sides = raw.length;
  if (sides < SECTIONCUBOID3D_SIDES_MIN) return { ok: false, error: '平面与长方体不相交或截面退化' };
  if (sides > SECTIONCUBOID3D_SIDES_MAX) return { ok: false, error: `截面边数 ${sides} 超过长方体上限 6` };

  // 截面中心 = 交点均值
  const c = [0, 0, 0];
  for (const p of raw) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  const qc = mul3(c, 1 / sides);

  // 取与法向最不平行（|n·e| 最小）的世界坐标轴构造 u、v 正交基
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  let ref = axes[0];
  for (const e of axes) if (Math.abs(dot3(n, e)) < Math.abs(dot3(n, ref))) ref = e;
  const u = unit(cross3(n, ref)); // n 与 ref 不平行，叉积非零
  if (!u) return { ok: false, error: '截面基向量退化' };
  const v = cross3(n, u); // n、u 单位正交 → v 单位且与两者正交

  const pts = raw.slice();
  pts.sort((A, B) => {
    const a = sub3(A, qc), b = sub3(B, qc);
    return Math.atan2(dot3(a, v), dot3(a, u)) - Math.atan2(dot3(b, v), dot3(b, u));
  });
  return { ok: true, points: pts, center: qc, u, v, vertices: verts };
}

/** 截面多边形 Newell 面积向量：Nv=Σcross(Qi,Qi+1)/2，面积=|Nv|，法向=unit(Nv) */
export function cuboidSectionNewell(pts) {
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
export function cuboidSectionShoelace(pts, qc, u, v) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = sub3(pts[i], qc), b = sub3(pts[(i + 1) % pts.length], qc);
    const ua = dot3(a, u), va = dot3(a, v);
    const ub = dot3(b, u), vb = dot3(b, v);
    s += ua * vb - ub * va;
  }
  return Math.abs(s) / 2;
}

/** 周长 Σ|Qi+1−Qi| */
export function cuboidPerimeter(pts) {
  let L = 0;
  for (let i = 0; i < pts.length; i++) L += len3(sub3(pts[(i + 1) % pts.length], pts[i]));
  return L;
}

/**
 * 平面截长方体纯几何解（不含画板对象），供回归直接断言。
 * @param {Object} cmd 形如 {center,size,normal,height}，也支持 {point} 代替 height
 * @returns {{ok:boolean,error?:string,...}|null}
 */
export function sectionCuboidGeometry(cmd) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const center = cmd.center === undefined ? SECTIONCUBOID3D_DEFAULT_CENTER.slice() : parseCuboidPoint(cmd.center);
  if (!center) return { ok: false, error: 'center 必须是三维坐标' };

  const size = cmd.size === undefined ? SECTIONCUBOID3D_DEFAULT_SIZE.slice() : parseCuboidPoint(cmd.size);
  if (!size) return { ok: false, error: 'size 必须是三维坐标' };
  for (let i = 0; i < 3; i++) {
    if (size[i] < SECTIONCUBOID3D_SIZE_MIN || size[i] > SECTIONCUBOID3D_SIZE_MAX) {
      return { ok: false, error: `size 各分量需在 ${SECTIONCUBOID3D_SIZE_MIN}~${SECTIONCUBOID3D_SIZE_MAX}` };
    }
  }

  const normalIn = cmd.normal === undefined ? SECTIONCUBOID3D_DEFAULT_NORMAL.slice() : parseCuboidPoint(cmd.normal);
  const n = normalIn && unit(normalIn);
  if (!n) return { ok: false, error: 'normal 必须是非零三维向量' };

  let height;
  if (cmd.point !== undefined) {
    const point = parseCuboidPoint(cmd.point);
    if (!point) return { ok: false, error: 'point 必须是三维坐标' };
    height = signedDistance(point, center, n, 0);
  } else {
    height = num(cmd.height === undefined ? SECTIONCUBOID3D_HEIGHT_DEFAULT : cmd.height);
  }
  if (height === null || Math.abs(height) > SECTIONCUBOID3D_HEIGHT_MAX) {
    return { ok: false, error: `height 需为有限数且 |height|≤${SECTIONCUBOID3D_HEIGHT_MAX}` };
  }

  const sec = planeCuboidSection(center, size, n, height);
  if (!sec.ok) return { ok: false, error: sec.error };
  const { points, center: qc, u, v, vertices } = sec;
  const nw = cuboidSectionNewell(points);
  if (!nw) return { ok: false, error: '截面多边形退化' };
  const S = nw.area;
  const shoelace = cuboidSectionShoelace(points, qc, u, v);
  const L = cuboidPerimeter(points);
  if (!(S > 1e-6) || !(L > 1e-6)) return { ok: false, error: '截面面积或周长退化' };

  const half = [size[0] / 2, size[1] / 2, size[2] / 2];
  const inBox = (p) => [0, 1, 2].every((i) => Math.abs(p[i] - center[i]) <= half[i] + REL_TOL);
  const onEdge = (p) => {
    let atBoundary = 0;
    for (let i = 0; i < 3; i++) {
      const d = Math.min(Math.abs(p[i] - (center[i] - half[i])), Math.abs(p[i] - (center[i] + half[i])));
      if (d <= REL_TOL) atBoundary++;
    }
    return atBoundary >= 2;
  };
  const scale = Math.max(1, ...size, Math.abs(height), S, L);
  for (const p of points) {
    if (Math.abs(signedDistance(p, center, n, height)) > REL_TOL * scale) {
      return { ok: false, error: '截面顶点不落在截平面上' };
    }
    if (!inBox(p) || !onEdge(p)) return { ok: false, error: '截面顶点不落在长方体棱上' };
  }
  if (Math.abs(S - shoelace) > REL_TOL * scale) {
    return { ok: false, error: '截面面积 Newell 与 shoelace 双算不一致' };
  }

  return {
    ok: true, center, size, normal: n, height, point: cmd.point === undefined ? null : parseCuboidPoint(cmd.point),
    vertices, points, sectionCenter: qc, u, v,
    sides: points.length, sidesName: SIDES_NAME[points.length] || `${points.length}边形`,
    area: S, area2: shoelace, perimeter: L, areaNormal: nw.n,
    half, volume: size[0] * size[1] * size[2],
  };
}

/** 由 D54 几何解生成画板图元（point / line / label），纯函数、零副作用 */
export function resolveSectionCuboid3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'scb' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const g = sectionCuboidGeometry(cmd);
  if (!g.ok) return { ok: false, error: g.error };

  // ---- 浮点参数 ----
  const vs = num(cmd.vertexSize === undefined ? SECTIONCUBOID3D_VERTEX_SIZE_DEFAULT : cmd.vertexSize);
  if (vs === null || vs < SECTIONCUBOID3D_VERTEX_SIZE_MIN || vs > SECTIONCUBOID3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${SECTIONCUBOID3D_VERTEX_SIZE_MIN}~${SECTIONCUBOID3D_VERTEX_SIZE_MAX}` };
  }
  const vertexSize = r4(vs);

  // ---- 布尔开关 ----
  const boolFields = [
    'asBox', 'asSection', 'asPoints', 'asNormal', 'asPerp',
    'labelSides', 'labelArea', 'labelPerimeter', 'labelDistance', 'labelVertices',
  ];
  const boolDefaults = {
    asBox: true, asSection: true, asPoints: false, asNormal: true, asPerp: true,
    labelSides: true, labelArea: true, labelPerimeter: false, labelDistance: true, labelVertices: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!flags.asBox && !flags.asSection && !flags.asNormal && !flags.asPerp) {
    return { ok: false, error: 'asBox / asSection / asNormal / asPerp 至少开一个' };
  }

  // ---- 样式 ----
  for (const f of ['color', 'boxColor', 'sectionColor', 'normalColor', 'labelColor']) {
    if (cmd[f] !== undefined && typeof cmd[f] !== 'string') return { ok: false, error: `${f} 必须是颜色字符串` };
  }
  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const lineColor = color(cmd.color, DEFAULT_COLOR);
  const boxColor = color(cmd.boxColor, DEFAULT_BOX_COLOR);
  const sectionColor = color(cmd.sectionColor, DEFAULT_SECTION_COLOR);
  const normalColor = color(cmd.normalColor, DEFAULT_NORMAL_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  // ---- 线段总数上限守护 ----
  const boxLines = flags.asBox ? BOX_EDGES.length : 0;
  const secLines = flags.asSection ? g.sides : 0;
  const auxLines = (flags.asNormal ? 1 : 0) + (flags.asPerp ? 1 : 0);
  const lineCount = boxLines + secLines + auxLines;
  if (lineCount > SECTIONCUBOID3D_MAX_SEGMENTS) {
    return { ok: false, error: `线段总数 ${lineCount} 超过上限 ${SECTIONCUBOID3D_MAX_SEGMENTS}` };
  }

  // ---- id 避让 ----
  const stem = prefix.slice(0, 56);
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

  // 长方体 12 棱
  if (flags.asBox) {
    for (let i = 0; i < BOX_EDGES.length; i++) {
      const [a, b] = BOX_EDGES[i];
      items.push(mkLine(nextId(`${stem}_box${i}`), VERTS[a], VERTS[b], boxColor));
    }
  }
  // 截面多边形环
  if (flags.asSection) {
    for (let i = 0; i < g.sides; i++) {
      items.push(mkLine(nextId(`${stem}_sec${i}`), SEC[i], SEC[(i + 1) % g.sides], sectionColor));
    }
  }
  // 法向示意（截面中心沿法向）
  if (flags.asNormal) {
    items.push(mkLine(nextId(`${stem}_n`), QC, r4Vec(add3(g.sectionCenter, mul3(g.normal, normalLen))), normalColor));
  }
  // 长方体中心 → 截面中心垂线段
  if (flags.asPerp) {
    items.push(mkLine(nextId(`${stem}_perp`), C, QC, normalColor));
  }
  // 截面顶点小球
  if (flags.asPoints) {
    for (let i = 0; i < g.sides; i++) items.push(mkPoint(nextId(`${stem}_p${i}`), SEC[i], sectionColor));
  }
  // 标注
  if (flags.labelSides) items.push(mkLabel(nextId(`${stem}_lSides`), `截面：${g.sidesName}（${g.sides}边）`, r4Vec(add3(g.sectionCenter, mul3(g.normal, 0.25)))));
  if (flags.labelArea) items.push(mkLabel(nextId(`${stem}_lArea`), `S截=${r4(g.area)}`, r4Vec(add3(g.sectionCenter, mul3(g.normal, -0.25)))));
  if (flags.labelPerimeter) items.push(mkLabel(nextId(`${stem}_lPerim`), `L截=${r4(g.perimeter)}`, r4Vec(add3(g.sectionCenter, mul3(g.normal, -0.45)))));
  if (flags.labelDistance) items.push(mkLabel(nextId(`${stem}_lDist`), `d=${r4(g.height)}`, r4Vec(add3(g.center, mul3(g.normal, 0.25)))));
  if (flags.labelVertices) {
    for (let i = 0; i < g.sides; i++) {
      const anchor = r4Vec(add3(g.points[i], mul3(g.normal, 0.12)));
      items.push(mkLabel(nextId(`${stem}_lv${i}`), SYS[i], anchor));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: C, size: g.size.slice(), normal: N, height: r4(g.height),
      vertices: VERTS, section: SEC, sectionCenter: QC,
      sides: g.sides, sidesName: g.sidesName, area: r4(g.area), area2: r4(g.area2),
      perimeter: r4(g.perimeter), volume: r4(g.volume),
      asBox: flags.asBox, asSection: flags.asSection, asPoints: flags.asPoints,
      asNormal: flags.asNormal, asPerp: flags.asPerp,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      segmentCount: items.filter((it) => it.type === 'line').length,
      itemCount: items.length,
      color: lineColor, boxColor, sectionColor, normalColor, labelColor, opacity: lineOpacity,
    },
  };
}
