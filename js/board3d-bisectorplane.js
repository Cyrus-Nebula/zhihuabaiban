import { COORD_LIMIT, num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「二面角平分面（bisectorplane3d）」纯函数语义层（2026-12-11 D64 增量）。
 *
 * 与 js/board3d-planeplane.js / -threeview.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，是**纯函数**，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity，校验语义与全库一致。
 *
 * 作用：把「求这个二面角的平分面 / 两平面的角平分面 / 到两平面距离相等的轨迹」意图，
 *   用一条命令生成标准作图：两个原平面面片 + 两个互相垂直的二面角平分面片 +
 *   两平面交线（高亮）+ 平分面法向 + 交线上一点 P₀ + 夹角 θ / 半角 θ÷2 / 垂直读数。
 *   直接服务中学立体几何「二面角的平面角与角平分面」「到两相交平面等距的点的轨迹」核心考点。
 *
 * 几何口径（平面以 n·x=d、n 为单位法向表示）：
 *   平面 A：(n₁,d₁)、平面 B：(n₂,d₂)，二者相交（n₁×n₂≠0）才有唯一二面角与其平分面。
 *   二面角平分面 = 到两平面**有向距离相等**的点集：n₁·x−d₁ = ±(n₂·x−d₂)，即
 *     平分面 α：(n₁−n₂)·x = d₁−d₂   →   单位法向 m₁、常数 e₁=(d₁−d₂)/|n₁−n₂|
 *     平分面 β：(n₁+n₂)·x = d₁+d₂   →   单位法向 m₂、常数 e₂=(d₁+d₂)/|n₁+n₂|
 *
 * 三重守恒（教学核心，逐项原子校验，任一失败整条拒绝）：
 *   - 垂直：m₁·m₂ = (n₁−n₂)·(n₁+n₂)/(|n₁−n₂||n₁+n₂|) = (|n₁|²−|n₂|²)/(…) ≡ 0；
 *   - 等角：|m₁·n₁| = |m₁·n₂| 且 |m₂·n₁| = |m₂·n₂|（平分面与两平面成等角）；
 *   - 共线：两平分面恒过原交线（P₀ 同时满足 m₁·P₀=e₁、m₂·P₀=e₂），
 *     且交线方向 w = normalize(n₁×n₂) 恒垂直 m₁、m₂、n₁、n₂；
 *   - 等距采样：在 α 上取点满足 d_A=+d_B、在 β 上取点满足 d_A=−d_B。
 *   两平面平行 / 重合（n₁×n₂≈0）时二面角退化、平分面不唯一，整条原子拒绝。
 *
 * 与既有命令的区别：
 *   - dihedral3d 量的是「两个半平面的二面角大小」，不生成平分面；
 *   - planeplane3d 求的是两平面交线与夹角，不构造角平分面；
 *   - lineplane3d / pointplane3d 判的是线面角 / 点到面距离，均非「到两面等距轨迹」；
 *   - bisectorplane3d 专解「二面角平分面 / 到两相交平面等距的点集」并严格校验三重守恒。
 */

/** 面片边长合法区间与默认 */
export const BP3D_SIZE_MIN = 0.01;
export const BP3D_SIZE_MAX = COORD_LIMIT;
export const BP3D_SIZE_DEFAULT = 4;
/** 平分面面片边长 */
export const BP3D_BISECTOR_SIZE_MIN = 0.01;
export const BP3D_BISECTOR_SIZE_MAX = COORD_LIMIT;
export const BP3D_BISECTOR_SIZE_DEFAULT = 4;
/** 内部网格线数 */
export const BP3D_GRID_MIN = 0;
export const BP3D_GRID_MAX = 16;
export const BP3D_GRID_DEFAULT = 0;
/** 法向线段长度 */
export const BP3D_NORMAL_LENGTH_MIN = 0.01;
export const BP3D_NORMAL_LENGTH_MAX = COORD_LIMIT;
export const BP3D_NORMAL_LENGTH_DEFAULT = 1.2;
/** 交线半长 */
export const BP3D_LINE_LENGTH_MIN = 0.01;
export const BP3D_LINE_LENGTH_MAX = COORD_LIMIT;
export const BP3D_LINE_LENGTH_DEFAULT = 4;
/** 顶点小球半径 */
export const BP3D_VERTEX_SIZE_MIN = 0.01;
export const BP3D_VERTEX_SIZE_MAX = 1;
export const BP3D_VERTEX_SIZE_DEFAULT = 0.1;
/** 一条命令生成的 line 段总数上限（防刷屏 / 死循环） */
export const BP3D_MAX_SEGMENTS = 4096;
/** 平行判定容差 */
export const BP3D_PARALLEL_EPS = 1e-9;
/** 守恒比较容差 */
export const BP3D_COORD_EPS = 1e-7;

/** 默认两平面：A=xy 平面（法向 z）、B=xz 平面（法向 y），交线为 x 轴、二面角 90° */
export const BP3D_DEFAULT_CENTER_A = Object.freeze([0, 0, 0]);
export const BP3D_DEFAULT_AXIS_A = Object.freeze([0, 0, 1]);
export const BP3D_DEFAULT_CENTER_B = Object.freeze([0, 0, 0]);
export const BP3D_DEFAULT_AXIS_B = Object.freeze([0, 1, 0]);

const DEFAULT_COLOR = '#8892a6';
const DEFAULT_BISECTOR_COLOR = '#e05252';
const DEFAULT_INTERSECTION_COLOR = '#e0a020';
const DEFAULT_NORMAL_COLOR = '#39a06a';
const DEFAULT_LABEL_COLOR = '#222222';
const LABEL_LIFT = 0.5;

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
  return m > BP3D_PARALLEL_EPS ? [a[0] / m, a[1] / m, a[2] / m] : null;
};

/** 严格解析单个 3D 点 [x,y,z]（非法返回 null） */
export function parseBisectorPoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 解析 axis：'x'|'y'|'z'（大小写不敏感）或任意非零 3D 向量（单位化） */
function axisUnit(axis) {
  if (axis === undefined) return [0, 0, 1];
  if (typeof axis === 'string') {
    const s = axis.trim().toLowerCase();
    if (s === 'x') return [1, 0, 0];
    if (s === 'y') return [0, 1, 0];
    if (s === 'z') return [0, 0, 1];
    return null;
  }
  const p = parseBisectorPoint(axis);
  return p ? unit(p) : null;
}

function normalFromPoints(pts) {
  const n = unit(cross3(sub3(pts[1], pts[0]), sub3(pts[2], pts[0])));
  return n && len3(sub3(pts[1], pts[0])) > BP3D_PARALLEL_EPS ? n : null;
}

/**
 * 解析一个平面定义（只读）。
 * spec: { points:[[x,y,z]×3] } 或 { center:[x,y,z], axis:'x'|'y'|'z'|[x,y,z] }。
 * 两点重合 / 三点共线 / axis 零向量 / 坐标非法均返回 null。
 * @returns {{n:Array, d:number, center:Array, source:string}|null}
 */
export function parseBisectorSpec(spec, defaultCenter, defaultAxis) {
  if (spec === undefined || spec === null) {
    const center = defaultCenter.slice();
    const n = axisUnit(defaultAxis);
    if (!n) return null;
    return { n, d: dot3(n, center), center, source: 'default' };
  }
  if (typeof spec !== 'object' || Array.isArray(spec)) return null;
  if (spec.points !== undefined) {
    if (!Array.isArray(spec.points) || spec.points.length !== 3) return null;
    const pts = spec.points.map(parseBisectorPoint);
    if (!pts.every((p) => p !== null)) return null;
    const n = normalFromPoints(pts);
    if (!n) return null;
    const center = mul3(add3(add3(pts[0], pts[1]), pts[2]), 1 / 3);
    return { n, d: dot3(n, pts[0]), center, source: 'points' };
  }
  const centerRaw = spec.center === undefined ? defaultCenter.slice() : parseBisectorPoint(spec.center);
  if (!centerRaw) return null;
  const n = axisUnit(spec.axis === undefined ? defaultAxis : spec.axis);
  if (!n) return null;
  return { n, d: dot3(n, centerRaw), center: centerRaw, source: 'axis' };
}

/** 平面正交标架：ref 取 |n.y|<0.9 ? Y : X，保证数值稳定 */
export function bisectorBasis(n) {
  const ref = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const e1 = unit(cross3(ref, n));
  if (!e1) return null;
  const e2 = cross3(n, e1);
  return [e1, e2];
}

/** 平面矩形四角（按 e1→e2 逆时针），恒共面且对角线中点=center */
export function bisectorCorners(center, n, basis, width, height) {
  const [e1, e2] = basis;
  const hw = width / 2;
  const hh = height / 2;
  const a = sub3(sub3(center, mul3(e1, hw)), mul3(e2, hh));
  const b = sub3(add3(center, mul3(e1, hw)), mul3(e2, hh));
  const c = add3(add3(center, mul3(e1, hw)), mul3(e2, hh));
  const d = add3(sub3(center, mul3(e1, hw)), mul3(e2, hh));
  return [a, b, c, d];
}

/**
 * 两平面交线核心几何（纯函数、只读），与 D62 同口径。
 * @returns {{dir:Array, point:Array, g:number, det:number}|null} 平行 / 重合返回 null
 */
export function bisectorIntersection(planeA, planeB) {
  const { n: n1, d: d1 } = planeA;
  const { n: n2, d: d2 } = planeB;
  const wRaw = cross3(n1, n2);
  if (len3(wRaw) <= BP3D_PARALLEL_EPS) return null;
  const dir = unit(wRaw);
  const g = dot3(n1, n2);
  const det = 1 - g * g;
  if (!(det > BP3D_PARALLEL_EPS)) return null;
  const alpha = (d1 - g * d2) / det;
  const beta = (d2 - g * d1) / det;
  const point = add3(mul3(n1, alpha), mul3(n2, beta));
  return { dir, point, g, det };
}

/**
 * 二面角平分面核心几何（纯函数、只读）+ 三重守恒原子校验。
 * planeA / planeB 为 {n:单位法向, d:常数, center:Anchor}。
 * @returns {{ok:false,error:string}|{ok:true,...}} 平行 / 退化 / 守恒失败返回 ok:false
 */
export function bisectorPlanes(planeA, planeB) {
  const inter = bisectorIntersection(planeA, planeB);
  if (!inter) return { ok: false, error: '两平面平行或重合，二面角退化、平分面不唯一' };

  const { n: n1, d: d1 } = planeA;
  const { n: n2, d: d2 } = planeB;
  const { dir: w, point: p0, g } = inter;

  const rawA = sub3(n1, n2);
  const rawB = add3(n1, n2);
  const lenA = len3(rawA);
  const lenB = len3(rawB);
  if (lenA <= BP3D_PARALLEL_EPS || lenB <= BP3D_PARALLEL_EPS) {
    return { ok: false, error: '平分面法向退化（两平面平行或重合）' };
  }
  const m1 = unit(rawA);
  const m2 = unit(rawB);
  const e1 = (d1 - d2) / lenA;
  const e2 = (d1 + d2) / lenB;

  // 1) 两平分面垂直：m1·m2 ≡ 0
  const perpCheck = Math.abs(dot3(m1, m2));
  // 2) 等角：平分面与两原平面法向夹角相等
  const bisectCheck = Math.max(
    Math.abs(Math.abs(dot3(m1, n1)) - Math.abs(dot3(m1, n2))),
    Math.abs(Math.abs(dot3(m2, n1)) - Math.abs(dot3(m2, n2)))
  );
  // 3) 共线：两平分面恒过原交线（P₀ 落在两面），且 w 垂直两平分面法向
  const lineCheck = Math.max(
    Math.abs(dot3(m1, p0) - e1),
    Math.abs(dot3(m2, p0) - e2),
    Math.abs(dot3(w, m1)),
    Math.abs(dot3(w, m2))
  );
  // 4) 等距采样：沿平分面内方向取点，核对有向距离关系 d_A=±d_B
  const dirA = unit(cross3(m1, w));
  const dirB = unit(cross3(m2, w));
  if (!dirA || !dirB) return { ok: false, error: '平分面内采样标架退化' };
  let equidCheck = 0;
  for (const s of [-2, -1, 1, 2]) {
    const qa = add3(p0, mul3(dirA, s));
    const qb = add3(p0, mul3(dirB, s));
    equidCheck = Math.max(
      equidCheck,
      Math.abs((dot3(n1, qa) - d1) - (dot3(n2, qa) - d2)),
      Math.abs((dot3(n1, qb) - d1) + (dot3(n2, qb) - d2))
    );
  }
  const worst = Math.max(perpCheck, bisectCheck, lineCheck, equidCheck);
  const tol = BP3D_COORD_EPS * Math.max(1, Math.abs(d1), Math.abs(d2));
  if (!Number.isFinite(worst) || worst > tol) {
    return { ok: false, error: '二面角平分面守恒失败（垂直/等角/共线/等距校验未通过）' };
  }

  const thetaRad = Math.acos(Math.min(1, Math.abs(g)));
  return {
    ok: true,
    n1, d1, n2, d2, centerA: planeA.center, centerB: planeB.center,
    m1, e1, m2, e2, w, p0, g,
    thetaRad, halfRad: thetaRad / 2,
    perpCheck, bisectCheck, lineCheck, equidCheck,
  };
}

/**
 * 图元解析主入口（纯函数）。
 * cmd: { id, planeA, planeB, sizeA, sizeB, bisectorSize, gridA, gridB, gridBisector,
 *        normalLength, lineLength, asPlanes, asBisectors, asIntersection, asNormals,
 *        asPoint, labelAngle, labelRight, labelPoint, vertexSize,
 *        color, bisectorColor, intersectionColor, normalColor, labelColor, opacity }
 * state 仅用于 id 避让（读 state.objects[].id），不修改。
 */
export function resolveBisectorPlane3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'bp3d' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const bounded = (raw, def, min, max, name) => {
    const v = raw === undefined ? def : num(raw);
    if (v === null || v < min || v > max) return { error: `${name} 需为 ${min}~${max}` };
    return { v };
  };
  const sizeA = bounded(cmd.sizeA, BP3D_SIZE_DEFAULT, BP3D_SIZE_MIN, BP3D_SIZE_MAX, 'sizeA');
  if (sizeA.error) return { ok: false, error: sizeA.error };
  const sizeB = bounded(cmd.sizeB, BP3D_SIZE_DEFAULT, BP3D_SIZE_MIN, BP3D_SIZE_MAX, 'sizeB');
  if (sizeB.error) return { ok: false, error: sizeB.error };
  const bisectorSize = bounded(cmd.bisectorSize, BP3D_BISECTOR_SIZE_DEFAULT, BP3D_BISECTOR_SIZE_MIN, BP3D_BISECTOR_SIZE_MAX, 'bisectorSize');
  if (bisectorSize.error) return { ok: false, error: bisectorSize.error };
  const normalLength = bounded(cmd.normalLength, BP3D_NORMAL_LENGTH_DEFAULT, BP3D_NORMAL_LENGTH_MIN, BP3D_NORMAL_LENGTH_MAX, 'normalLength');
  if (normalLength.error) return { ok: false, error: normalLength.error };
  const lineLength = bounded(cmd.lineLength, BP3D_LINE_LENGTH_DEFAULT, BP3D_LINE_LENGTH_MIN, BP3D_LINE_LENGTH_MAX, 'lineLength');
  if (lineLength.error) return { ok: false, error: lineLength.error };
  const vertexSize = bounded(cmd.vertexSize, BP3D_VERTEX_SIZE_DEFAULT, BP3D_VERTEX_SIZE_MIN, BP3D_VERTEX_SIZE_MAX, 'vertexSize');
  if (vertexSize.error) return { ok: false, error: vertexSize.error };

  const gridFields = ['gridA', 'gridB', 'gridBisector'];
  const grids = {};
  for (const f of gridFields) {
    const raw = cmd[f] === undefined ? BP3D_GRID_DEFAULT : num(cmd[f]);
    if (raw === null || !Number.isInteger(raw) || raw < BP3D_GRID_MIN || raw > BP3D_GRID_MAX) {
      return { ok: false, error: `${f} 需为 ${BP3D_GRID_MIN}~${BP3D_GRID_MAX} 的整数` };
    }
    grids[f] = raw;
  }

  const boolFields = ['asPlanes', 'asBisectors', 'asIntersection', 'asNormals', 'asPoint', 'labelAngle', 'labelRight', 'labelPoint'];
  const boolDefaults = {
    asPlanes: true, asBisectors: true, asIntersection: true, asNormals: false,
    asPoint: true, labelAngle: true, labelRight: true, labelPoint: false,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  const geoFields = ['asPlanes', 'asBisectors', 'asIntersection', 'asNormals', 'asPoint'];
  if (!geoFields.some((f) => flags[f])) return { ok: false, error: '五个几何开关至少开一个' };

  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['color', 'bisectorColor', 'intersectionColor', 'normalColor', 'labelColor'];
  for (const k of colorFields) {
    if (cmd[k] !== undefined && !(typeof cmd[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(cmd[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  const planeColor = color(cmd.color, DEFAULT_COLOR);
  const bisectorColor = color(cmd.bisectorColor, DEFAULT_BISECTOR_COLOR);
  const intersectionColor = color(cmd.intersectionColor, DEFAULT_INTERSECTION_COLOR);
  const normalColor = color(cmd.normalColor, DEFAULT_NORMAL_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  const planeA = parseBisectorSpec(cmd.planeA, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A);
  if (!planeA) return { ok: false, error: 'planeA 非法（points 非三点/共线、center 或 axis 非法）' };
  const planeB = parseBisectorSpec(cmd.planeB, BP3D_DEFAULT_CENTER_B, BP3D_DEFAULT_AXIS_B);
  if (!planeB) return { ok: false, error: 'planeB 非法（points 非三点/共线、center 或 axis 非法）' };

  const geo = bisectorPlanes(planeA, planeB);
  if (!geo.ok) return { ok: false, error: geo.error };

  // 线段数上限预估：每个面片 4 边界 + 内部网格 (g+1)*2
  const patchLines = (g) => 4 + 2 * (g + 1);
  const segmentCount =
    (flags.asPlanes ? patchLines(grids.gridA) + patchLines(grids.gridB) : 0) +
    (flags.asBisectors ? 2 * patchLines(grids.gridBisector) : 0) +
    (flags.asIntersection ? 1 : 0) +
    (flags.asNormals ? 2 : 0);
  if (segmentCount > BP3D_MAX_SEGMENTS) {
    return { ok: false, error: `线段总数 ${segmentCount} 超过上限 ${BP3D_MAX_SEGMENTS}` };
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
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: { s: vertexSize.v },
  });
  const mkLabel = (id, text, q) => ({
    id, type: 'label', text, color: labelColor, opacity: 1,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: {},
  });

  const items = [];
  const drawPatch = (center, n, size, grid, tag, col) => {
    const basis = bisectorBasis(n);
    const corners = bisectorCorners(center, n, basis, size, size).map(r4Vec);
    for (let i = 0; i < 4; i++) {
      items.push(mkLine(nextId(`${stem}_${tag}_e${i}`.slice(0, 64)), corners[i], corners[(i + 1) % 4], col));
    }
    if (grid > 0) {
      const [e1, e2] = basis;
      const half = size / 2;
      for (let k = 1; k <= grid; k++) {
        const t = -half + (size * k) / (grid + 1);
        const p1 = r4Vec(add3(add3(center, mul3(e1, t)), mul3(e2, -half)));
        const p2 = r4Vec(add3(add3(center, mul3(e1, t)), mul3(e2, half)));
        const p3 = r4Vec(add3(add3(center, mul3(e2, t)), mul3(e1, -half)));
        const p4 = r4Vec(add3(add3(center, mul3(e2, t)), mul3(e1, half)));
        items.push(mkLine(nextId(`${stem}_${tag}_g1_${k}`.slice(0, 64)), p1, p2, col));
        items.push(mkLine(nextId(`${stem}_${tag}_g2_${k}`.slice(0, 64)), p3, p4, col));
      }
    }
  };

  if (flags.asPlanes) {
    drawPatch(planeA.center, geo.n1, sizeA.v, grids.gridA, 'planeA', planeColor);
    drawPatch(planeB.center, geo.n2, sizeB.v, grids.gridB, 'planeB', planeColor);
  }
  if (flags.asBisectors) {
    const planeAlpha = { n: geo.m1, d: geo.e1 };
    const planeBeta = { n: geo.m2, d: geo.e2 };
    const footAlpha = add3(geo.p0, mul3(geo.m1, geo.e1 - dot3(geo.m1, geo.p0)));
    const footBeta = add3(geo.p0, mul3(geo.m2, geo.e2 - dot3(geo.m2, geo.p0)));
    drawPatch(footAlpha, planeAlpha.n, bisectorSize.v, grids.gridBisector, 'bisA', bisectorColor);
    drawPatch(footBeta, planeBeta.n, bisectorSize.v, grids.gridBisector, 'bisB', bisectorColor);
  }

  const p0r = r4Vec(geo.p0);
  const wr = r4Vec(geo.w);
  if (flags.asIntersection) {
    const a = r4Vec(add3(geo.p0, mul3(geo.w, -lineLength.v)));
    const b = r4Vec(add3(geo.p0, mul3(geo.w, lineLength.v)));
    items.push(mkLine(nextId(`${stem}_inter`.slice(0, 64)), a, b, intersectionColor));
  }
  if (flags.asNormals) {
    const tip1 = r4Vec(add3(geo.p0, mul3(geo.m1, normalLength.v)));
    const tip2 = r4Vec(add3(geo.p0, mul3(geo.m2, normalLength.v)));
    items.push(mkLine(nextId(`${stem}_n1`.slice(0, 64)), p0r, tip1, normalColor));
    items.push(mkLine(nextId(`${stem}_n2`.slice(0, 64)), p0r, tip2, normalColor));
  }
  if (flags.asPoint) items.push(mkPoint(nextId(`${stem}_p0`.slice(0, 64)), p0r, intersectionColor));

  if (flags.labelAngle) {
    const deg = r4((geo.thetaRad * 180) / Math.PI);
    items.push(mkLabel(nextId(`${stem}_theta`.slice(0, 64)), `二面角 θ=${deg}°`, r4Vec(add3(geo.p0, mul3(geo.w, -lineLength.v - LABEL_LIFT)))));
  }
  if (flags.labelRight) {
    items.push(mkLabel(nextId(`${stem}_right`.slice(0, 64)), '两平分面互相垂直 90°', r4Vec(add3(geo.p0, mul3(geo.w, lineLength.v + LABEL_LIFT)))));
  }
  if (flags.labelPoint) {
    items.push(mkLabel(nextId(`${stem}_plabel`.slice(0, 64)), `P₀(${p0r.join(',')})`, r4Vec(add3(geo.p0, [0, LABEL_LIFT, 0]))));
  }

  const thetaDeg = (geo.thetaRad * 180) / Math.PI;
  const halfDeg = (geo.halfRad * 180) / Math.PI;
  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      thetaRad: r4(geo.thetaRad), thetaDeg: r4(thetaDeg), halfDeg: r4(halfDeg),
      n1: r4Vec(geo.n1), d1: r4(geo.d1), n2: r4Vec(geo.n2), d2: r4(geo.d2),
      m1: r4Vec(geo.m1), e1: r4(geo.e1), m2: r4Vec(geo.m2), e2: r4(geo.e2),
      w: wr, point: p0r, g: r4(geo.g),
      perpCheck: r4(geo.perpCheck), bisectCheck: r4(geo.bisectCheck),
      lineCheck: r4(geo.lineCheck), equidCheck: r4(geo.equidCheck),
      sizeA: r4(sizeA.v), sizeB: r4(sizeB.v), bisectorSize: r4(bisectorSize.v),
      gridA: grids.gridA, gridB: grids.gridB, gridBisector: grids.gridBisector,
      normalLength: r4(normalLength.v), lineLength: r4(lineLength.v), vertexSize: r4(vertexSize.v),
      asPlanes: flags.asPlanes, asBisectors: flags.asBisectors, asIntersection: flags.asIntersection,
      asNormals: flags.asNormals, asPoint: flags.asPoint,
      labelAngle: flags.labelAngle, labelRight: flags.labelRight, labelPoint: flags.labelPoint,
      planeColor, bisectorColor, intersectionColor, normalColor, labelColor, opacity: lineOpacity,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
