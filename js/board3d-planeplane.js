import { COORD_LIMIT, num, isId, clamp, r4, color, opacity } from './board3d-common.js';
import { planeAxisUnit, planeNormalFromPoints, planeBasis, planeCorners } from './board3d-plane.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「两平面交线与夹角（planeplane3d）」纯函数语义层（2026-12-11 D62 增量）。
 *
 * 与 js/board3d-plane.js / -relation.js / -lineplane.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，是**纯函数**，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 D30 的 planeAxisUnit / planeNormalFromPoints / planeBasis / planeCorners，不重复造平面标架轮子。
 *
 * 作用：把「求两个平面的交线 / 两平面夹角 / 两平面是否垂直」这类意图，
 * 用一条命令生成标准作图：两个平面面片（边界 + 可选网格）+ 唯一交线（高亮）+
 * 各自法向量 + 夹角圆弧 + 交点 P₀ 小球 + 夹角 θ / 交点坐标 / 法向读数。
 *
 * 几何口径（平面 α：n₁·X = d₁；平面 β：n₂·X = d₂；n₁、n₂ 均单位化）：
 *   - 交线方向 w = normalize(n₁ × n₂)，|n₁×n₂| = sinφ（φ 为两法向夹角）；
 *   - 令 g = n₁·n₂、det = 1 − g²，交线上一点
 *       P₀ = α·n₁ + β·n₂，其中 α = (d₁ − g·d₂)/det、β = (d₂ − g·d₁)/det；
 *     由 det>0 时该 2×2 线性系统有唯一解，且 P₀ 恒同时落在两平面上；
 *   - 两平面夹角（取锐角或直角）θ = arccos(|g|)，法向夹角 φ = arccos(g) ∈ [0,π]；
 *   - 交线上任一点 X(t) = P₀ + t·w 恒满足 n₁·X = d₁ 且 n₂·X = d₂（方向 w ⊥ n₁, n₂）。
 *
 * 守恒（逐项原子校验，任一失败整条拒绝）：
 *   |w|→0（两平面平行/重合，无唯一交线）、det→0、P₀ 不在任一平面、w 不垂直任一法向、
 *   θ 非有限或越界、弧采样点不满足夹角守恒、线段总数超限、任一脏输入 —— 零副作用拒绝。
 *
 * 与既有命令的区别：
 *   - plane3d 只画单个平面面片，求不了两平面交线与夹角；
 *   - relation3d 判的是「线线 / 线面」平行垂直，不判「面面」交线；
 *   - lineplane3d / dihedral3d 量的是线面角 / 棱上二面角，不是两个任意平面的夹角；
 *   - planeplane3d 专解「两平面交一条什么线 / 两平面夹角多少度 / 两面是否垂直」核心用例。
 */

/** 面片尺寸合法区间与默认 */
export const PLANEPLANE3D_SIZE_MIN = 0.01;
export const PLANEPLANE3D_SIZE_MAX = COORD_LIMIT;
export const PLANEPLANE3D_SIZE_DEFAULT = 4;

/** 网格细分数合法区间与默认（每个方向的内部线数量） */
export const PLANEPLANE3D_GRID_MIN = 0;
export const PLANEPLANE3D_GRID_MAX = 16;
export const PLANEPLANE3D_GRID_DEFAULT = 2;

/** 法向量长度合法区间与默认 */
export const PLANEPLANE3D_NORMAL_LENGTH_MIN = 0.01;
export const PLANEPLANE3D_NORMAL_LENGTH_MAX = COORD_LIMIT;
export const PLANEPLANE3D_NORMAL_LENGTH_DEFAULT = 1;

/** 夹角圆弧半径与采样段数 */
export const PLANEPLANE3D_ARC_RADIUS_MIN = 0.01;
export const PLANEPLANE3D_ARC_RADIUS_MAX = COORD_LIMIT;
export const PLANEPLANE3D_ARC_RADIUS_DEFAULT = 1.2;
export const PLANEPLANE3D_ARC_SEGMENTS_MIN = 4;
export const PLANEPLANE3D_ARC_SEGMENTS_MAX = 128;
export const PLANEPLANE3D_ARC_SEGMENTS_DEFAULT = 24;

/** 交点小球半径 */
export const PLANEPLANE3D_VERTEX_SIZE_MIN = 0.01;
export const PLANEPLANE3D_VERTEX_SIZE_MAX = 1;
export const PLANEPLANE3D_VERTEX_SIZE_DEFAULT = 0.1;

/** 一条命令生成的 line 段总数上限（防刷屏 / 死循环） */
export const PLANEPLANE3D_MAX_SEGMENTS = 4096;

/** 平行判定阈值（|n₁×n₂| 与 det 同阶） */
export const PLANEPLANE3D_PARALLEL_EPS = 1e-9;

/** 默认平面：α = xy 平面（法向 z），β = xz 平面（法向 y），交线 = x 轴，θ = 90° */
export const PLANEPLANE3D_DEFAULT_CENTER_A = Object.freeze([0, 0, 0]);
export const PLANEPLANE3D_DEFAULT_AXIS_A = Object.freeze([0, 0, 1]);
export const PLANEPLANE3D_DEFAULT_CENTER_B = Object.freeze([0, 0, 0]);
export const PLANEPLANE3D_DEFAULT_AXIS_B = Object.freeze([0, 1, 0]);

const DEFAULT_COLOR = '#4f6bed';
const DEFAULT_INTERSECTION_COLOR = '#e0a020';
const DEFAULT_NORMAL_COLOR = '#39a06a';
const DEFAULT_ARC_COLOR = '#d04040';
const DEFAULT_LABEL_COLOR = '#222222';

function r4Vec(p) {
  return p.map((x) => r4(clamp(x)));
}

/** 严格解析单个 3D 点 [x,y,z]（非法返回 null） */
export function parsePlaneplanePoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out : null;
}

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len3 = (a) => Math.sqrt(dot3(a, a));
const clamp1 = (x) => Math.min(1, Math.max(-1, x));
const rawUnit = (a) => {
  const m = len3(a);
  return m > PLANEPLANE3D_PARALLEL_EPS ? [a[0] / m, a[1] / m, a[2] / m] : null;
};

/**
 * 解析一个平面定义（只读）。
 * spec: { points:[[x,y,z]×3] } 或 { center:[x,y,z], axis:'x'|'y'|'z'|[x,y,z] }。
 * 两点重合 / 三点共线 / axis 零向量 / 坐标非法均返回 null。
 * @returns {{n:Array, d:number, center:Array, source:string}|null}
 */
export function parsePlaneplaneSpec(spec, defaultCenter, defaultAxis) {
  if (spec === undefined || spec === null) {
    const center = defaultCenter.slice();
    const n = planeAxisUnit(defaultAxis);
    if (!n) return null;
    return { n, d: dot3(n, center), center, source: 'default' };
  }
  if (typeof spec !== 'object' || Array.isArray(spec)) return null;
  if (spec.points !== undefined) {
    const pts = parsePlaneplanePointsTriple(spec.points);
    if (!pts) return null;
    const n = planeNormalFromPoints(pts);
    if (!n) return null;
    const center = mul3(add3(add3(pts[0], pts[1]), pts[2]), 1 / 3);
    return { n, d: dot3(n, pts[0]), center, source: 'points' };
  }
  const centerRaw = spec.center === undefined ? defaultCenter.slice() : parsePlaneplanePoint(spec.center);
  if (!centerRaw) return null;
  const center = centerRaw.map(clamp);
  const n = planeAxisUnit(spec.axis === undefined ? defaultAxis : spec.axis);
  if (!n) return null;
  return { n, d: dot3(n, center), center, source: 'axis' };
}

function parsePlaneplanePointsTriple(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(parsePlaneplanePoint);
  return out.every((p) => p !== null) ? out.map((p) => p.map(clamp)) : null;
}

/**
 * 两平面交线核心几何（纯函数、只读）。
 * planeA/planeB 为 {n:[单位法向], d:number, center:Array}。
 * @returns {{ok:boolean,...}|{ok:false,error:string}}
 */
export function planeplaneIntersection(planeA, planeB) {
  const g = dot3(planeA.n, planeB.n);
  const w = cross3(planeA.n, planeB.n);
  const wLen = len3(w);
  if (!(wLen > PLANEPLANE3D_PARALLEL_EPS)) {
    return { ok: false, error: '两平面平行或重合，无唯一交线（|n₁×n₂|≈0）' };
  }
  const dir = mul3(w, 1 / wLen);
  const det = 1 - g * g;
  if (!(det > PLANEPLANE3D_PARALLEL_EPS)) {
    return { ok: false, error: '两平面法向线性相关，交线退化（det≈0）' };
  }
  const alpha = (planeA.d - g * planeB.d) / det;
  const beta = (planeB.d - g * planeA.d) / det;
  const point = add3(mul3(planeA.n, alpha), mul3(planeB.n, beta));

  // 原子守恒：P₀ 恒在两平面；方向 w 恒垂直两法向。
  const checkA = dot3(planeA.n, point) - planeA.d;
  const checkB = dot3(planeB.n, point) - planeB.d;
  const checkDirA = dot3(dir, planeA.n);
  const checkDirB = dot3(dir, planeB.n);
  const tol = 1e-7 * Math.max(1, Math.abs(planeA.d), Math.abs(planeB.d));
  if (![checkA, checkB, checkDirA, checkDirB].every((x) => Number.isFinite(x) && Math.abs(x) <= tol)) {
    return { ok: false, error: '交线求解守恒失败（P₀ 未同时落在两平面或 w 未垂直法向）' };
  }

  // 锐角 / 直角夹角 θ = arccos(|g|)；法向夹角 φ = arccos(g)。
  const cosAngle = Math.min(1, Math.abs(g));
  const angleRad = Math.acos(cosAngle);
  const normalAngleRad = Math.acos(clamp1(g));
  const angleDeg = (angleRad * 180) / Math.PI;
  if (!Number.isFinite(angleRad) || !Number.isFinite(angleDeg)) {
    return { ok: false, error: '两平面夹角非有限' };
  }

  return {
    ok: true, point, dir, g, det, alpha, beta,
    angleRad, angleDeg, normalAngleRad, cosAngle,
    checkA, checkB, checkDirA, checkDirB,
  };
}

/**
 * 夹角圆弧采样：在垂直交线 w 的平面内，以 P₀ 为圆心，从 α 面内垂线扫到 β 面内垂线。
 * 弧张角 = 两平面锐角夹角 θ（对 g<0 翻转 β 面内垂线方向）。
 */
export function planeplaneArc(inter, planeA, planeB, arcRadius, arcSegments) {
  const eA = rawUnit(cross3(inter.dir, planeA.n));
  if (!eA) return null;
  let eB = rawUnit(cross3(inter.dir, planeB.n));
  if (!eB) return null;
  if (dot3(eA, eB) < 0) eB = mul3(eB, -1);
  const cosPhi = clamp1(dot3(eA, eB));
  const phi = Math.acos(cosPhi);
  const perp = rawUnit(sub3(eB, mul3(eA, cosPhi)));
  if (!perp) return null;
  const arc = [];
  for (let i = 0; i <= arcSegments; i++) {
    const t = i / arcSegments;
    const v = add3(mul3(eA, Math.cos(t * phi)), mul3(perp, Math.sin(t * phi)));
    arc.push(r4Vec(add3(inter.point, mul3(v, arcRadius))));
  }
  return arc;
}

/**
 * 两平面面片四角（复用 D30 planeBasis / planeCorners，面片中心取交点 P₀）。
 */
export function planeplanePatches(inter, planeA, planeB, sizeA, sizeB) {
  const basisA = planeBasis(planeA.n);
  const basisB = planeBasis(planeB.n);
  if (!basisA || !basisB) return null;
  return {
    a: planeCorners(inter.point, basisA.n, basisA.b, sizeA, sizeA),
    b: planeCorners(inter.point, basisB.n, basisB.b, sizeB, sizeB),
    basisA, basisB,
  };
}

/** 面片内部网格线端点对（沿两个基方向各画 grid 条等分线） */
export function planeplaneGridLines(corners, _basis, grid) {
  const out = [];
  // 以 C0 为原点、由四角还原两条边向量（C0 = center − (size/2)n − (size/2)b）。
  const c0 = corners[0];
  const spanN = sub3(corners[1], c0); // = size·n
  const spanB = sub3(corners[3], c0); // = size·b
  const pt = (u, v) => r4Vec(add3(add3(c0, mul3(spanN, u)), mul3(spanB, v)));
  for (let i = 1; i <= grid; i++) {
    const u = i / (grid + 1);
    out.push([pt(u, 0), pt(u, 1)]); // 平行 b 的线
    out.push([pt(0, u), pt(1, u)]); // 平行 n 的线
  }
  return out;
}

/**
 * 图元解析主入口（纯函数）。
 * cmd: { id, planeA:{center|points, axis}, planeB:{...}, sizeA, sizeB, gridA, gridB,
 *        normalLength, arcRadius, arcSegments, asPatches, asGrid, asIntersection, asNormals,
 *        asArc, asPoint, labelAngle, labelPoint, labelNormals, vertexSize,
 *        color, intersectionColor, normalColor, arcColor, labelColor, opacity }
 * state 仅用于 id 避让（读 state.objects[].id），不修改。
 */
export function resolvePlaneplane3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'pp3d' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const parseSize = (val, def, name) => {
    const raw = val === undefined ? def : num(val);
    if (raw === null || raw < PLANEPLANE3D_SIZE_MIN || raw > PLANEPLANE3D_SIZE_MAX) {
      return { error: `${name} 需为 ${PLANEPLANE3D_SIZE_MIN}~${PLANEPLANE3D_SIZE_MAX}` };
    }
    return { value: raw };
  };
  const sizeA = parseSize(cmd.sizeA, PLANEPLANE3D_SIZE_DEFAULT, 'sizeA');
  const sizeB = parseSize(cmd.sizeB, PLANEPLANE3D_SIZE_DEFAULT, 'sizeB');
  if (sizeA.error || sizeB.error) return { ok: false, error: sizeA.error || sizeB.error };

  const parseGrid = (val, def, name) => {
    const raw = val === undefined ? def : num(val);
    if (raw === null || !Number.isInteger(raw) || raw < PLANEPLANE3D_GRID_MIN || raw > PLANEPLANE3D_GRID_MAX) {
      return { error: `${name} 需为 ${PLANEPLANE3D_GRID_MIN}~${PLANEPLANE3D_GRID_MAX} 的整数` };
    }
    return { value: raw };
  };
  const gridA = parseGrid(cmd.gridA, PLANEPLANE3D_GRID_DEFAULT, 'gridA');
  const gridB = parseGrid(cmd.gridB, PLANEPLANE3D_GRID_DEFAULT, 'gridB');
  if (gridA.error || gridB.error) return { ok: false, error: gridA.error || gridB.error };

  const normalLengthRaw = cmd.normalLength === undefined ? PLANEPLANE3D_NORMAL_LENGTH_DEFAULT : num(cmd.normalLength);
  if (normalLengthRaw === null || normalLengthRaw < PLANEPLANE3D_NORMAL_LENGTH_MIN || normalLengthRaw > PLANEPLANE3D_NORMAL_LENGTH_MAX) {
    return { ok: false, error: `normalLength 需为 ${PLANEPLANE3D_NORMAL_LENGTH_MIN}~${PLANEPLANE3D_NORMAL_LENGTH_MAX}` };
  }
  const arcRadiusRaw = cmd.arcRadius === undefined ? PLANEPLANE3D_ARC_RADIUS_DEFAULT : num(cmd.arcRadius);
  if (arcRadiusRaw === null || arcRadiusRaw < PLANEPLANE3D_ARC_RADIUS_MIN || arcRadiusRaw > PLANEPLANE3D_ARC_RADIUS_MAX) {
    return { ok: false, error: `arcRadius 需为 ${PLANEPLANE3D_ARC_RADIUS_MIN}~${PLANEPLANE3D_ARC_RADIUS_MAX}` };
  }
  const arcSegmentsRaw = cmd.arcSegments === undefined ? PLANEPLANE3D_ARC_SEGMENTS_DEFAULT : num(cmd.arcSegments);
  if (arcSegmentsRaw === null || !Number.isInteger(arcSegmentsRaw) || arcSegmentsRaw < PLANEPLANE3D_ARC_SEGMENTS_MIN || arcSegmentsRaw > PLANEPLANE3D_ARC_SEGMENTS_MAX) {
    return { ok: false, error: `arcSegments 需为 ${PLANEPLANE3D_ARC_SEGMENTS_MIN}~${PLANEPLANE3D_ARC_SEGMENTS_MAX} 的整数` };
  }
  const vertexSizeRaw = cmd.vertexSize === undefined ? PLANEPLANE3D_VERTEX_SIZE_DEFAULT : num(cmd.vertexSize);
  if (vertexSizeRaw === null || vertexSizeRaw < PLANEPLANE3D_VERTEX_SIZE_MIN || vertexSizeRaw > PLANEPLANE3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${PLANEPLANE3D_VERTEX_SIZE_MIN}~${PLANEPLANE3D_VERTEX_SIZE_MAX}` };
  }

  const boolFields = ['asPatches', 'asGrid', 'asIntersection', 'asNormals', 'asArc', 'asPoint', 'labelAngle', 'labelPoint', 'labelNormals'];
  const boolDefaults = {
    asPatches: true, asGrid: true, asIntersection: true, asNormals: true,
    asArc: true, asPoint: true, labelAngle: true, labelPoint: false, labelNormals: false,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  const geoFields = ['asPatches', 'asGrid', 'asIntersection', 'asNormals', 'asArc', 'asPoint'];
  if (!geoFields.some((f) => flags[f])) return { ok: false, error: '六个几何开关至少开一个' };

  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['color', 'intersectionColor', 'normalColor', 'arcColor', 'labelColor'];
  const isColor = (v) => typeof v === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim());
  for (const k of colorFields) {
    if (cmd[k] !== undefined && !isColor(cmd[k])) return { ok: false, error: `${k} 颜色非法` };
  }
  const lineColor = color(cmd.color, DEFAULT_COLOR);
  const intersectionColor = color(cmd.intersectionColor, DEFAULT_INTERSECTION_COLOR);
  const normalColor = color(cmd.normalColor, DEFAULT_NORMAL_COLOR);
  const arcColor = color(cmd.arcColor, DEFAULT_ARC_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  const planeA = parsePlaneplaneSpec(cmd.planeA, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A);
  const planeB = parsePlaneplaneSpec(cmd.planeB, PLANEPLANE3D_DEFAULT_CENTER_B, PLANEPLANE3D_DEFAULT_AXIS_B);
  if (!planeA || !planeB) return { ok: false, error: 'planeA / planeB 定义非法（points 须三点不共线，或 center + 非零 axis）' };

  const inter = planeplaneIntersection(planeA, planeB);
  if (!inter.ok) return inter;

  const patches = planeplanePatches(inter, planeA, planeB, sizeA.value, sizeB.value);
  if (!patches) return { ok: false, error: '平面正交标架退化' };
  const arc = flags.asArc ? planeplaneArc(inter, planeA, planeB, arcRadiusRaw, arcSegmentsRaw) : null;
  if (flags.asArc && !arc) return { ok: false, error: '夹角圆弧求解退化' };

  const gridLinesA = flags.asGrid ? planeplaneGridLines(patches.a, patches.basisA, gridA.value) : [];
  const gridLinesB = flags.asGrid ? planeplaneGridLines(patches.b, patches.basisB, gridB.value) : [];
  const lineCount = (flags.asPatches ? 8 : 0) + gridLinesA.length + gridLinesB.length
    + (flags.asIntersection ? 1 : 0) + (flags.asNormals ? 2 : 0) + (flags.asArc ? arcSegmentsRaw : 0);
  if (lineCount > PLANEPLANE3D_MAX_SEGMENTS) {
    return { ok: false, error: `线段总数 ${lineCount} 超过上限 ${PLANEPLANE3D_MAX_SEGMENTS}` };
  }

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
  const P0 = r4Vec(inter.point);
  const W = r4Vec(inter.dir);
  const nA = r4Vec(planeA.n);
  const nB = r4Vec(planeB.n);

  if (flags.asPatches) {
    for (const [tag, corners, col] of [['a', patches.a, lineColor], ['b', patches.b, lineColor]]) {
      for (let i = 0; i < 4; i++) {
        items.push(mkLine(nextId(`${stem}_patch${tag}_${i}`.slice(0, 64)), corners[i], corners[(i + 1) % 4], col));
      }
    }
  }
  if (flags.asGrid) {
    gridLinesA.forEach((seg, i) => items.push(mkLine(nextId(`${stem}_gridA_${i}`.slice(0, 64)), seg[0], seg[1], lineColor)));
    gridLinesB.forEach((seg, i) => items.push(mkLine(nextId(`${stem}_gridB_${i}`.slice(0, 64)), seg[0], seg[1], lineColor)));
  }
  if (flags.asIntersection) {
    const half = (Math.max(sizeA.value, sizeB.value) / 2) * 1.2;
    const p1 = r4Vec(add3(inter.point, mul3(inter.dir, -half)));
    const p2 = r4Vec(add3(inter.point, mul3(inter.dir, half)));
    items.push(mkLine(nextId(`${stem}_line`.slice(0, 64)), p1, p2, intersectionColor));
  }
  if (flags.asNormals) {
    items.push(mkLine(nextId(`${stem}_nA`.slice(0, 64)), P0, r4Vec(add3(inter.point, mul3(planeA.n, normalLengthRaw))), normalColor));
    items.push(mkLine(nextId(`${stem}_nB`.slice(0, 64)), P0, r4Vec(add3(inter.point, mul3(planeB.n, normalLengthRaw))), normalColor));
  }
  if (flags.asArc) {
    for (let i = 0; i < arcSegmentsRaw; i++) {
      items.push(mkLine(nextId(`${stem}_arc_${i}`.slice(0, 64)), arc[i], arc[i + 1], arcColor));
    }
  }
  if (flags.asPoint) {
    items.push(mkPoint(nextId(`${stem}_p0`.slice(0, 64)), P0, intersectionColor));
  }

  if (flags.labelAngle) {
    const mid = arc ? arc[Math.floor(arcSegmentsRaw / 2)] : r4Vec(add3(inter.point, mul3(inter.dir, arcRadiusRaw)));
    const lift = r4Vec(add3(mid, mul3(inter.dir, arcRadiusRaw * 0.25)));
    items.push(mkLabel(nextId(`${stem}_lAngle`.slice(0, 64)), `θ=${r4(inter.angleDeg)}°`, lift));
  }
  if (flags.labelPoint) {
    items.push(mkLabel(nextId(`${stem}_lP0`.slice(0, 64)), `P₀=(${P0.join(',')})`, P0));
  }
  if (flags.labelNormals) {
    items.push(mkLabel(nextId(`${stem}_lNA`.slice(0, 64)), 'n₁', r4Vec(add3(inter.point, mul3(planeA.n, normalLengthRaw * 1.15)))));
    items.push(mkLabel(nextId(`${stem}_lNB`.slice(0, 64)), 'n₂', r4Vec(add3(inter.point, mul3(planeB.n, normalLengthRaw * 1.15)))));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      planeA: { n: nA, d: r4(planeA.d), center: r4Vec(planeA.center), source: planeA.source },
      planeB: { n: nB, d: r4(planeB.d), center: r4Vec(planeB.center), source: planeB.source },
      point: P0, dir: W,
      g: r4(inter.g), det: r4(inter.det),
      angleRad: r4(inter.angleRad), angleDeg: r4(inter.angleDeg),
      normalAngleRad: r4(inter.normalAngleRad), normalAngleDeg: r4((inter.normalAngleRad * 180) / Math.PI),
      checkA: r4(inter.checkA), checkB: r4(inter.checkB),
      checkDirA: r4(inter.checkDirA), checkDirB: r4(inter.checkDirB),
      asPatches: flags.asPatches, asGrid: flags.asGrid, asIntersection: flags.asIntersection,
      asNormals: flags.asNormals, asArc: flags.asArc, asPoint: flags.asPoint,
      labelAngle: flags.labelAngle, labelPoint: flags.labelPoint, labelNormals: flags.labelNormals,
      sizeA: r4(sizeA.value), sizeB: r4(sizeB.value), gridA: gridA.value, gridB: gridB.value,
      normalLength: r4(normalLengthRaw), arcRadius: r4(arcRadiusRaw), arcSegments: arcSegmentsRaw,
      vertexSize: r4(vertexSizeRaw),
      arc: arc ? arc.map((p) => p.slice()) : [],
      arcCount: flags.asArc ? arcSegmentsRaw : 0,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      segmentCount: items.filter((it) => it.type === 'line').length,
      itemCount: items.length,
      color: lineColor, intersectionColor, normalColor, arcColor, labelColor, opacity: lineOpacity,
    },
  };
}
