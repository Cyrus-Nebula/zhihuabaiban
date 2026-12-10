import { COORD_LIMIT, num, isId, clamp, r4, color, opacity } from './board3d-common.js';
import { greatcircle3DGeometry, greatcircle3DArc, greatcircle3DWire } from './board3d-greatcircle.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「球面三角形与球面盈余（sphericaltriangle3d）」纯函数语义层（2026-12-10 D61 增量）。
 *
 * 与 js/board3d-greatcircle.js / -circumsphere.js / -spheresphere.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，是**纯函数**，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 D60 的 greatcircle3DGeometry / greatcircle3DArc / greatcircle3DWire，不重复造 slerp 轮子。
 *
 * 作用：把「球面上三点的球面三角形面积 / 球面盈余 / 三内角和」这类意图，
 * 用一条命令生成标准作图：三条大圆劣弧围成的球面三角形（高亮）+ 三条完整大圆（可选）+
 * 三条空间弦 + 球心到三个顶点的半径 + 球心 O / 顶点 A、B、C 小球 +
 * 三个内角 / 球面盈余 E / 面积 S=R²E / 周长 L=R·Σθ 标注。
 *
 * 几何口径（球心 O、半径 R、球面上三点 A、B、C）：
 *   三边球心角 θAB=arccos(u·v)、θBC=arccos(v·w)、θCA=arccos(w·u)，u/v/w 为三点单位方向；
 *   任一两边端点重合（θ≈0）或对径（θ≈π）→ 三角形退化，原子拒绝。
 *   顶点 A 的内角 = 过 A→B 与 A→C 两条大圆在 A 处的切向量夹角：
 *     tAB = normalize(v − cosθAB·u)，tAC = normalize(w − cosθCA·u)，∠A = arccos(tAB·tAC)；
 *   B、C 两顶点同理（分别用 tBA/tBC、tCB/tCA）。
 *   Girard 定理：球面盈余 E = ∠A + ∠B + ∠C − π；球面三角形面积 S = R²·E（E 用弧度）；
 *   周长 L = R·(θAB + θBC + θCA)；空间弦长 |A−B| = 2R·sin(θAB/2)。
 *   L'Huilier 公式独立交叉校验：令 s=(θAB+θBC+θCA)/2，
 *     tan(E/4) = √( tan(s/2)·tan((s−θAB)/2)·tan((s−θBC)/2)·tan((s−θCA)/2) )，
 *     要求三角形落在开半球内（s<π）且两算 E 一致。
 *
 * 守恒（逐项原子校验，任一失败整条拒绝）：
 *   A、B、C 恒在球面；每条劣弧采样点恒在球面且恒在对应大圆平面、端点恰为两顶点；
 *   三内角 ∈(0,π)、E∈(0,2π)、S=R²E、L=R·Σθ、Girard 与 L'Huilier 面积双算一致。
 *
 * 与既有命令的区别：greatcircle3d 只给两点大圆劣弧与球面距离，围不出封闭球面三角形、算不了面积；
 *   measure3d 量的是空间直线距离与欧氏夹角（三内角和为 π，无球面盈余）；
 *   sphericalcap/wedge/sector 画的是球冠/球楔/球扇，不是任意三点围成的球面三角形；
 *   sphericaltriangle3d 专解「球面三角形面积 / 球面盈余 / 三内角和 > 180°」核心用例。
 */

/** 半径合法区间与默认 */
export const SPHERICALTRIANGLE3D_RADIUS_MIN = 0.01;
export const SPHERICALTRIANGLE3D_RADIUS_MAX = COORD_LIMIT;
export const SPHERICALTRIANGLE3D_RADIUS_DEFAULT = 1;

/** 每条劣弧采样段数合法区间与默认 */
export const SPHERICALTRIANGLE3D_SEGMENTS_MIN = 8;
export const SPHERICALTRIANGLE3D_SEGMENTS_MAX = 512;
export const SPHERICALTRIANGLE3D_SEGMENTS_DEFAULT = 48;

/** 小球半径 */
export const SPHERICALTRIANGLE3D_VERTEX_SIZE_MIN = 0.01;
export const SPHERICALTRIANGLE3D_VERTEX_SIZE_MAX = 1;
export const SPHERICALTRIANGLE3D_VERTEX_SIZE_DEFAULT = 0.1;

/** 一条命令生成的 line 段总数上限（防刷屏 / 死循环） */
export const SPHERICALTRIANGLE3D_MAX_SEGMENTS = 4096;

/** 默认球心 / 三顶点：单位球三个坐标轴向，八分之一球面，E=π/2、S=π/2 */
export const SPHERICALTRIANGLE3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
export const SPHERICALTRIANGLE3D_DEFAULT_A = Object.freeze([1, 0, 0]);
export const SPHERICALTRIANGLE3D_DEFAULT_B = Object.freeze([0, 1, 0]);
export const SPHERICALTRIANGLE3D_DEFAULT_C = Object.freeze([0, 0, 1]);

/** 点在球面上的相对容差（取整与浮点误差）；角度退化阈值 */
const ANGLE_EPS = 1e-9;

const DEFAULT_COLOR = '#4f6bed';
const DEFAULT_ARC_COLOR = '#e0a020';
const DEFAULT_LABEL_COLOR = '#d04040';

function r4Vec(p) {
  return p.map((x) => r4(clamp(x)));
}

/** 严格解析单个 3D 点 [x,y,z]（非法返回 null） */
export function parseSphericalTrianglePoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out : null;
}

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.sqrt(dot3(a, a));
const clamp1 = (x) => Math.min(1, Math.max(-1, x));
const rawUnit = (a) => {
  const m = len3(a);
  return m > ANGLE_EPS ? [a[0] / m, a[1] / m, a[2] / m] : null;
};

function approxRel(a, b, eps) {
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= eps * scale;
}

/**
 * 球面三角形求解：返回 { ok, O, R, A, B, C, u, v, w, sides, angles, excess,
 *   area, perimeter, chords, s, excessCheck, sides: {AB,BC,CA} }。
 * center/radius/a/b/c 均为已解析的合法值（本函数不再做输入类型校验）。
 */
export function sphericalTriangle3DGeometry(center, radius, a, b, c) {
  const O = center.slice(), R = radius;
  const A = a.slice(), B = b.slice(), C = c.slice();

  // 三条边直接复用 D60 的两点大圆解：顺带完成「点在球面 / 弦长双算」校验。
  const gAB = greatcircle3DGeometry(O, R, A, B);
  if (!gAB.ok || gAB.degenerate !== 'none') return { ok: false, error: 'A、B 必须是球面上不重合、不对径的两点' };
  const gBC = greatcircle3DGeometry(O, R, B, C);
  if (!gBC.ok || gBC.degenerate !== 'none') return { ok: false, error: 'B、C 必须是球面上不重合、不对径的两点' };
  const gCA = greatcircle3DGeometry(O, R, C, A);
  if (!gCA.ok || gCA.degenerate !== 'none') return { ok: false, error: 'C、A 必须是球面上不重合、不对径的两点' };

  const u = gAB.u, v = gAB.v, w = gCA.u; // gCA = (C,A) → u 指向 C、v 指向 A
  const thAB = gAB.theta, thBC = gBC.theta, thCA = gCA.theta;

  // 顶点内角 = 两条大圆在该点的切向量夹角。
  const tAB = rawUnit([v[0] - Math.cos(thAB) * u[0], v[1] - Math.cos(thAB) * u[1], v[2] - Math.cos(thAB) * u[2]]);
  const tAC = rawUnit([w[0] - Math.cos(thCA) * u[0], w[1] - Math.cos(thCA) * u[1], w[2] - Math.cos(thCA) * u[2]]);
  const tBA = rawUnit([u[0] - Math.cos(thAB) * v[0], u[1] - Math.cos(thAB) * v[1], u[2] - Math.cos(thAB) * v[2]]);
  const tBC = rawUnit([w[0] - Math.cos(thBC) * v[0], w[1] - Math.cos(thBC) * v[1], w[2] - Math.cos(thBC) * v[2]]);
  const tCB = rawUnit([v[0] - Math.cos(thBC) * w[0], v[1] - Math.cos(thBC) * w[1], v[2] - Math.cos(thBC) * w[2]]);
  const tCA = rawUnit([u[0] - Math.cos(thCA) * w[0], u[1] - Math.cos(thCA) * w[1], u[2] - Math.cos(thCA) * w[2]]);
  if (!tAB || !tAC || !tBA || !tBC || !tCB || !tCA) return { ok: false, error: '大圆切向量退化' };

  const angleA = Math.acos(clamp1(dot3(tAB, tAC)));
  const angleB = Math.acos(clamp1(dot3(tBA, tBC)));
  const angleC = Math.acos(clamp1(dot3(tCB, tCA)));
  for (const ang of [angleA, angleB, angleC]) {
    if (!Number.isFinite(ang) || ang <= ANGLE_EPS || ang >= Math.PI - ANGLE_EPS) return { ok: false, error: '球面三角形内角退化（须严格介于 0 与 π）' };
  }

  // Girard 定理：E = A+B+C−π；S = R²E；L = R·Σθ。
  const excess = angleA + angleB + angleC - Math.PI;
  if (!Number.isFinite(excess) || excess <= ANGLE_EPS || excess >= 2 * Math.PI - ANGLE_EPS) return { ok: false, error: '球面盈余 E 非法（须严格介于 0 与 2π）' };
  const area = R * R * excess;
  const perimeter = R * (thAB + thBC + thCA);

  // L'Huilier 公式独立交叉校验面积（要求三角形落在开半球内）。
  const s = (thAB + thBC + thCA) / 2;
  if (!(s < Math.PI - ANGLE_EPS)) return { ok: false, error: '三点不落在同一开半球内，球面三角形退化' };
  const half = [s / 2, (s - thAB) / 2, (s - thBC) / 2, (s - thCA) / 2];
  if (half.some((h) => !(h > 0) || !(h < Math.PI / 2))) return { ok: false, error: "L'Huilier 半角非法" };
  const product = half.reduce((acc, h) => acc * Math.tan(h), 1);
  if (!(product > 0) || !Number.isFinite(product)) return { ok: false, error: "L'Huilier 乘积非法" };
  const excessCheck = 4 * Math.atan(Math.sqrt(product));
  if (!approxRel(excess, excessCheck, 1e-6)) return { ok: false, error: "Girard 与 L'Huilier 面积双算不一致" };

  return {
    ok: true, O, R, A, B, C, u, v, w,
    sides: { AB: gAB, BC: gBC, CA: gCA },
    theta: { AB: thAB, BC: thBC, CA: thCA },
    angles: { A: angleA, B: angleB, C: angleC },
    excess, area, perimeter, s, excessCheck,
    chords: { AB: gAB.chord, BC: gBC.chord, CA: gCA.chord },
  };
}

/** 三条边的球面劣弧采样（复用 D60 greatcircle3DArc） */
export function sphericalTriangle3DArcs(g, segments) {
  return [greatcircle3DArc(g.sides.AB, segments), greatcircle3DArc(g.sides.BC, segments), greatcircle3DArc(g.sides.CA, segments)];
}

/** 三条边各自的完整大圆（复用 D60 greatcircle3DWire 的第一个环 = 过两端点的大圆） */
export function sphericalTriangle3DRings(g, segments) {
  return [
    greatcircle3DWire(g.sides.AB, segments)[0],
    greatcircle3DWire(g.sides.BC, segments)[0],
    greatcircle3DWire(g.sides.CA, segments)[0],
  ];
}

/**
 * 图元解析主入口（纯函数）。
 * cmd: { id, center, radius, a, b, c, segments, asWire, asArcs, asChords, asRadii, asPoints,
 *        labelAngles, labelArea, labelExcess, labelPerimeter, vertexSize, color, arcColor, labelColor, opacity }
 * state 仅用于 id 避让（读 state.objects[].id），不修改。
 */
export function resolveSphericalTriangle3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'st3d' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const centerRaw = cmd.center === undefined ? SPHERICALTRIANGLE3D_DEFAULT_CENTER.slice() : parseSphericalTrianglePoint(cmd.center);
  if (!centerRaw) return { ok: false, error: 'center 需为合法 [x,y,z]' };
  const center = centerRaw.map(clamp);

  const radiusRaw = cmd.radius === undefined ? SPHERICALTRIANGLE3D_RADIUS_DEFAULT : num(cmd.radius);
  if (radiusRaw === null || radiusRaw < SPHERICALTRIANGLE3D_RADIUS_MIN || radiusRaw > SPHERICALTRIANGLE3D_RADIUS_MAX) {
    return { ok: false, error: `radius 需为 ${SPHERICALTRIANGLE3D_RADIUS_MIN}~${SPHERICALTRIANGLE3D_RADIUS_MAX}` };
  }
  const radius = radiusRaw;

  const aRaw = cmd.a === undefined ? SPHERICALTRIANGLE3D_DEFAULT_A.slice() : parseSphericalTrianglePoint(cmd.a);
  const bRaw = cmd.b === undefined ? SPHERICALTRIANGLE3D_DEFAULT_B.slice() : parseSphericalTrianglePoint(cmd.b);
  const cRaw = cmd.c === undefined ? SPHERICALTRIANGLE3D_DEFAULT_C.slice() : parseSphericalTrianglePoint(cmd.c);
  if (!aRaw || !bRaw || !cRaw) return { ok: false, error: 'a、b、c 需为合法 [x,y,z]' };
  const a = aRaw.map(clamp), b = bRaw.map(clamp), c = cRaw.map(clamp);

  const segRaw = cmd.segments === undefined ? SPHERICALTRIANGLE3D_SEGMENTS_DEFAULT : num(cmd.segments);
  if (segRaw === null || !Number.isInteger(segRaw) || segRaw < SPHERICALTRIANGLE3D_SEGMENTS_MIN || segRaw > SPHERICALTRIANGLE3D_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${SPHERICALTRIANGLE3D_SEGMENTS_MIN}~${SPHERICALTRIANGLE3D_SEGMENTS_MAX} 的整数` };
  }
  const segments = segRaw;

  const vsRaw = cmd.vertexSize === undefined ? SPHERICALTRIANGLE3D_VERTEX_SIZE_DEFAULT : num(cmd.vertexSize);
  if (vsRaw === null || vsRaw < SPHERICALTRIANGLE3D_VERTEX_SIZE_MIN || vsRaw > SPHERICALTRIANGLE3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${SPHERICALTRIANGLE3D_VERTEX_SIZE_MIN}~${SPHERICALTRIANGLE3D_VERTEX_SIZE_MAX}` };
  }
  const vertexSize = vsRaw;

  const boolFields = ['asWire', 'asArcs', 'asChords', 'asRadii', 'asPoints', 'labelAngles', 'labelArea', 'labelExcess', 'labelPerimeter'];
  const boolDefaults = { asWire: false, asArcs: true, asChords: true, asRadii: true, asPoints: true, labelAngles: true, labelArea: true, labelExcess: false, labelPerimeter: false };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!boolFields.some((f) => flags[f])) return { ok: false, error: '九个输出开关至少开一个' };

  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const lineColor = color(cmd.color, DEFAULT_COLOR);
  const arcColor = color(cmd.arcColor, DEFAULT_ARC_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  const g = sphericalTriangle3DGeometry(center, radius, a, b, c);
  if (!g.ok) return g;

  const lineCount = (flags.asWire ? 3 * segments : 0) + (flags.asArcs ? 3 * segments : 0) + (flags.asChords ? 3 : 0) + (flags.asRadii ? 3 : 0);
  if (lineCount > SPHERICALTRIANGLE3D_MAX_SEGMENTS) return { ok: false, error: `线段总数 ${lineCount} 超过上限 ${SPHERICALTRIANGLE3D_MAX_SEGMENTS}` };

  const arcs = sphericalTriangle3DArcs(g, segments);
  const rings = sphericalTriangle3DRings(g, segments);

  // 守恒复核（取整输出后仍需成立）：每条劣弧恒在球面 + 对应大圆平面，端点恰为两顶点。
  const r4O = r4Vec(g.O), r4A = r4Vec(g.A), r4B = r4Vec(g.B), r4C = r4Vec(g.C), r4R = r4(g.R);
  const sideList = [g.sides.AB, g.sides.BC, g.sides.CA];
  const ends = [[r4A, r4B], [r4B, r4C], [r4C, r4A]];
  for (let si = 0; si < 3; si++) {
    const n = r4Vec(sideList[si].n);
    for (const p of arcs[si]) {
      const q = [p[0] - r4O[0], p[1] - r4O[1], p[2] - r4O[2]];
      if (!approxRel(len3(q), r4R, 5e-3)) return { ok: false, error: '球面三角形劣弧采样点未落在球面' };
      if (Math.abs(dot3(n, q)) > 5e-3 * Math.max(1, r4R)) return { ok: false, error: '球面三角形劣弧采样点未落在对应大圆平面' };
    }
    if (!vecApprox(arcs[si][0], ends[si][0], 5e-3) || !vecApprox(arcs[si][segments], ends[si][1], 5e-3)) {
      return { ok: false, error: '球面三角形劣弧端点未恰为两顶点' };
    }
    if (!rings[si].every((p) => approxRel(len3([p[0] - r4O[0], p[1] - r4O[1], p[2] - r4O[2]]), r4R, 5e-3))) {
      return { ok: false, error: '完整大圆采样点未落在球面' };
    }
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
    id, type: 'line', text: '', color: col || lineColor, opacity: lineOpacity,
    pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1],
    p: { x1: p1[0], y1: p1[1], z1: p1[2], x2: p2[0], y2: p2[1], z2: p2[2] },
  });
  const mkPoint = (id, q) => ({
    id, type: 'point', text: '', color: lineColor, opacity: lineOpacity,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: { s: vertexSize },
  });
  const mkLabel = (id, text, q) => ({
    id, type: 'label', text, color: labelColor, opacity: 1,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: {},
  });

  const items = [];
  const sideTags = ['ab', 'bc', 'ca'];
  if (flags.asWire) {
    for (let si = 0; si < 3; si++) {
      for (let i = 0; i < segments; i++) {
        items.push(mkLine(nextId(`${stem}_${sideTags[si]}wire${i}`.slice(0, 64)), rings[si][i], rings[si][(i + 1) % segments]));
      }
    }
  }
  if (flags.asArcs) {
    for (let si = 0; si < 3; si++) {
      for (let i = 0; i < segments; i++) {
        items.push(mkLine(nextId(`${stem}_${sideTags[si]}arc${i}`.slice(0, 64)), arcs[si][i], arcs[si][i + 1], arcColor));
      }
    }
  }
  if (flags.asChords) {
    items.push(mkLine(nextId(`${stem}_chordAB`.slice(0, 64)), r4A, r4B));
    items.push(mkLine(nextId(`${stem}_chordBC`.slice(0, 64)), r4B, r4C));
    items.push(mkLine(nextId(`${stem}_chordCA`.slice(0, 64)), r4C, r4A));
  }
  if (flags.asRadii) {
    items.push(mkLine(nextId(`${stem}_rA`.slice(0, 64)), r4O, r4A));
    items.push(mkLine(nextId(`${stem}_rB`.slice(0, 64)), r4O, r4B));
    items.push(mkLine(nextId(`${stem}_rC`.slice(0, 64)), r4O, r4C));
  }
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_pO`.slice(0, 64)), r4O));
    items.push(mkPoint(nextId(`${stem}_pA`.slice(0, 64)), r4A));
    items.push(mkPoint(nextId(`${stem}_pB`.slice(0, 64)), r4B));
    items.push(mkPoint(nextId(`${stem}_pC`.slice(0, 64)), r4C));
  }

  const dirs = [g.u, g.v, g.w];
  const verts = [r4A, r4B, r4C];
  const deg = (x) => (x * 180) / Math.PI;
  if (flags.labelAngles) {
    ['A', 'B', 'C'].forEach((name, i) => {
      const q = r4Vec(add3(r4O, mul3(dirs[i], r4R * 1.12)));
      items.push(mkLabel(nextId(`${stem}_lAng${name}`.slice(0, 64)), `∠${name}=${r4(deg(g.angles[name]))}°`, q));
    });
  }
  const centroid = rawUnit([dirs[0][0] + dirs[1][0] + dirs[2][0], dirs[0][1] + dirs[1][1] + dirs[2][1], dirs[0][2] + dirs[1][2] + dirs[2][2]]) || dirs[0];
  if (flags.labelArea) items.push(mkLabel(nextId(`${stem}_lArea`.slice(0, 64)), `S=R²E=${r4(g.area)}`, r4Vec(add3(r4O, mul3(centroid, r4R * 0.35)))));
  if (flags.labelExcess) items.push(mkLabel(nextId(`${stem}_lExcess`.slice(0, 64)), `E=${r4(deg(g.excess))}°`, r4Vec(add3(r4O, mul3(centroid, r4R * 0.62)))));
  if (flags.labelPerimeter) {
    const midDir = rawUnit(add3(g.u, g.v)) || g.u;
    items.push(mkLabel(nextId(`${stem}_lPerim`.slice(0, 64)), `L=${r4(g.perimeter)}`, r4Vec(add3(r4O, mul3(midDir, r4R * 0.7)))));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      center: r4O.slice(), radius: r4R, a: r4A.slice(), b: r4B.slice(), c: r4C.slice(),
      u: r4Vec(g.u), v: r4Vec(g.v), w: r4Vec(g.w),
      thetaAB: r4(g.theta.AB), thetaBC: r4(g.theta.BC), thetaCA: r4(g.theta.CA),
      angleA: r4(deg(g.angles.A)), angleB: r4(deg(g.angles.B)), angleC: r4(deg(g.angles.C)),
      angleSum: r4(deg(g.angles.A + g.angles.B + g.angles.C)),
      excess: r4(g.excess), excessDeg: r4(deg(g.excess)), area: r4(g.area), perimeter: r4(g.perimeter),
      areaCheck: r4(g.R * g.R * g.excessCheck), excessCheck: r4(g.excessCheck),
      chordAB: r4(g.chords.AB), chordBC: r4(g.chords.BC), chordCA: r4(g.chords.CA),
      sidesHalfSum: r4(g.s), segments,
      arcs: arcs.map((ring) => ring.map((p) => p.slice())),
      rings: rings.map((ring) => ring.map((p) => p.slice())),
      asWire: flags.asWire, asArcs: flags.asArcs, asChords: flags.asChords, asRadii: flags.asRadii,
      asPoints: flags.asPoints, labelAngles: flags.labelAngles, labelArea: flags.labelArea,
      labelExcess: flags.labelExcess, labelPerimeter: flags.labelPerimeter,
      vertexSize,
      arcCount: flags.asArcs ? 3 * segments : 0,
      wireCount: flags.asWire ? 3 * segments : 0,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      segmentCount: items.filter((it) => it.type === 'line').length,
      itemCount: items.length,
      color: lineColor, arcColor, labelColor, opacity: lineOpacity,
    },
  };
}

function vecApprox(a, b, eps) {
  return Array.isArray(a) && a.length === 3 && a.every((x, i) => Math.abs(x - b[i]) <= eps);
}
