import { COORD_LIMIT, num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「球面两点大圆与球面最短距离（greatcircle3d）」纯函数语义层（2026-12-10 D60 增量）。
 *
 * 与 js/board3d-circumsphere.js / -spheresphere.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，是**纯函数**，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state。
 *
 * 作用：把「求球面上 A、B 两点的最短距离 / 大圆劣弧 / 测地线 / 大圆航线」这类意图，
 * 用一条命令生成标准作图：球三正交大圆线框 + 过 A、B 的大圆劣弧（高亮）+
 * 弦 AB + 球心到 A/B 半径线段 + 球心 O / 端点 A、B 小球 +
 * 球心角 θ / 球面距离 d=Rθ / 弦长 / 半径 R 标注。
 *
 * 几何口径（球心 O、半径 R、球面上两点 A、B）：
 *   u = (A−O)/R, v = (B−O)/R                       （单位方向，故 |A−O|=|B−O|=R）
 *   球心角 θ = arccos(clamp(u·v, −1, 1)) ∈ [0, π]
 *   球面最短距离（大圆劣弧长） d = R·θ；弦长 chord = |A−B| = 2R·sin(θ/2)
 *   大圆平面法向 n = normalize((A−O)×(B−O))；A、B 对径（θ≈π）时叉积退化，
 *     取与 u 最不平行的坐标轴 helper，n = normalize(u×helper)。
 *   劣弧球面线性插值（slerp） P(t) = O + R·(sin((1−t)θ)·u + sin(tθ)·v)/sinθ, t∈[0,1]；
 *     θ≈0 退化取 P=O+R·u；θ≈π 取 P=O+R·(cos(πt)·u + sin(πt)·(n×u))。
 *
 * 守恒（逐项原子校验，任一失败整条拒绝）：
 *   A、B 恒在球面（|A−O|=|B−O|=R）；每个劣弧采样点恒在球面（到球心距离=R）；
 *   每个劣弧采样点恒在大圆平面（n·(P−O)=0）；劣弧端点恰为 A、B；
 *   θ∈[0,π] 且 d=R·θ、chord=2R·sin(θ/2) 双算一致。
 *
 * 与既有命令的区别：circumsphere3d 给四点反求外接球（只画三正交大圆，不求两点距离）；
 *   spheresphere3d 求两球相交；sphericalcap/wedge/sector 画球冠球楔球扇；
 *   measure3d 量的是**直线**距离 / 夹角 / 中点，给不出球面最短距离与大圆劣弧；
 *   greatcircle3d 专解「球面上两点的球面距离 / 大圆航线 / 测地线」核心用例。
 */

/** 半径合法区间与默认 */
export const GREATCIRCLE3D_RADIUS_MIN = 0.01;
export const GREATCIRCLE3D_RADIUS_MAX = COORD_LIMIT;
export const GREATCIRCLE3D_RADIUS_DEFAULT = 1;

/** 劣弧采样段数合法区间与默认 */
export const GREATCIRCLE3D_SEGMENTS_MIN = 8;
export const GREATCIRCLE3D_SEGMENTS_MAX = 512;
export const GREATCIRCLE3D_SEGMENTS_DEFAULT = 48;

/** 小球半径 */
export const GREATCIRCLE3D_VERTEX_SIZE_MIN = 0.01;
export const GREATCIRCLE3D_VERTEX_SIZE_MAX = 1;
export const GREATCIRCLE3D_VERTEX_SIZE_DEFAULT = 0.1;

/** 一条命令生成的 line 段总数上限（防刷屏 / 死循环） */
export const GREATCIRCLE3D_MAX_SEGMENTS = 4096;

/** 球心 / 默认球面端点：单位球上 A(1,0,0)、B(0,1,0)，球心角 π/2、球面距离 π/2 */
export const GREATCIRCLE3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
export const GREATCIRCLE3D_DEFAULT_A = Object.freeze([1, 0, 0]);
export const GREATCIRCLE3D_DEFAULT_B = Object.freeze([0, 1, 0]);

/** 点在球面上的相对容差（取整与浮点误差） */
const ON_SPHERE_TOL = 2e-3;
/** θ 视为 0 / π 的阈值 */
const DEGENERATE_EPS = 1e-9;

const DEFAULT_COLOR = '#4f6bed';
const DEFAULT_ARC_COLOR = '#e0a020';
const DEFAULT_LABEL_COLOR = '#d04040';

function r4Vec(p) {
  return p.map((x) => r4(clamp(x)));
}

/** 严格解析单个 3D 点 [x,y,z]（非法返回 null） */
export function parseGreatcirclePoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out : null;
}

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len3 = (a) => Math.sqrt(dot3(a, a));
const rawUnit = (a) => {
  const m = len3(a);
  return m > DEGENERATE_EPS ? [a[0] / m, a[1] / m, a[2] / m] : null;
};
/** 与 u 最不平行的坐标轴（用于对径点构造大圆平面法向） */
function helperAxis(u) {
  const ax = Math.abs(u[0]), ay = Math.abs(u[1]), az = Math.abs(u[2]);
  if (ax <= ay && ax <= az) return [1, 0, 0];
  if (ay <= az) return [0, 1, 0];
  return [0, 0, 1];
}

/**
 * 球面两点求解：返回 { ok, theta, d, chord, u, v, n, O, R, A, B, degenerate }。
 * center/radius/a/b 均为已解析的合法值（本函数不再做输入类型校验）。
 */
export function greatcircle3DGeometry(center, radius, a, b) {
  const O = center.slice();
  const R = radius;
  const A = a.slice(), B = b.slice();
  const OA = sub3(A, O), OB = sub3(B, O);
  const lenA = len3(OA), lenB = len3(OB);
  // A、B 必须落在球面上（相对容差）
  if (Math.abs(lenA - R) > ON_SPHERE_TOL * Math.max(1, R) || Math.abs(lenB - R) > ON_SPHERE_TOL * Math.max(1, R)) return { ok: false, error: 'A、B 必须落在球面上（|A−O|=|B−O|=R）' };
  if (!(lenA > DEGENERATE_EPS) || !(lenB > DEGENERATE_EPS)) return { ok: false, error: '球面点退化' };
  const u = mul3(OA, 1 / lenA);
  const v = mul3(OB, 1 / lenB);
  const cosTheta = clamp(dot3(u, v), -1, 1);
  const theta = Math.acos(cosTheta);
  if (!Number.isFinite(theta) || theta < 0 || theta > Math.PI + DEGENERATE_EPS) return { ok: false, error: '球心角非法' };
  const d = R * theta;
  const chord = len3(sub3(A, B));
  const chord2 = 2 * R * Math.sin(theta / 2);
  if (!approxRel(chord, chord2, 1e-6)) return { ok: false, error: '弦长按公式双算不一致' };

  const cross = cross3(OA, OB);
  let n = rawUnit(cross);
  let degenerate = 'none';
  if (!n) {
    // A、B 重合（θ≈0）或对径（θ≈π）：叉积退化，用 helper 构造正交大圆平面
    const helper = helperAxis(u);
    n = rawUnit(cross3(u, helper));
    degenerate = theta < Math.PI / 2 ? 'coincident' : 'antipodal';
  }
  if (!n) return { ok: false, error: '无法构造大圆平面法向' };
  // 对径 / 重合 iau 时 helper 可能与 u 近乎平行，兜底换轴
  if (Math.abs(dot3(n, u)) > 1e-6) {
    const alt = helperAxis([u[1], u[2], u[0]]);
    n = rawUnit(cross3(u, alt));
    if (!n || Math.abs(dot3(n, u)) > 1e-6) return { ok: false, error: '大圆平面法向与端点不正交' };
  }
  return { ok: true, theta, d, chord, u, v, n, O, R, A, B, degenerate, cosTheta };
}

function approxRel(a, b, eps) {
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= eps * scale;
}

/** 球面劣弧采样：返回 segments+1 个点（含端点 A、B），全精度算、取整输出 */
export function greatcircle3DArc(g, segments) {
  const { O, R, u, v, theta, n, degenerate } = g;
  const out = [];
  if (degenerate === 'coincident') {
    // A、B 重合：劣弧退化为球面上的那一点 A（而非球心），保持球面守恒
    for (let i = 0; i <= segments; i++) out.push(r4Vec(add3(O, mul3(u, R))));
    return out;
  }
  const sinTheta = Math.sin(theta);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    let p;
    if (Math.abs(Math.PI - theta) < DEGENERATE_EPS) {
      // 对径半圆：w = n×u（单位且与 u 正交）
      const w = cross3(n, u);
      const ph = Math.PI * t;
      p = add3(O, mul3(add3(mul3(u, Math.cos(ph)), mul3(w, Math.sin(ph))), R));
    } else {
      const su = Math.sin((1 - t) * theta) / sinTheta;
      const sv = Math.sin(t * theta) / sinTheta;
      p = add3(O, mul3(add3(mul3(u, su), mul3(v, sv)), R));
    }
    out.push(r4Vec(p));
  }
  return out;
}

/** 球三正交大圆采样（以 n 为基准轴），每个环 segments 点闭合 */
export function greatcircle3DWire(g, segments) {
  const { O, R, u, v, n } = g;
  const frameU = rawUnit(cross3(n, [0, 0, 1])) || rawUnit(cross3(n, [1, 0, 0]));
  const frameV = cross3(n, frameU);
  const rings = [[frameU, frameV], [n, frameU], [n, frameV]];
  return rings.map(([pa, pb]) => {
    const ring = [];
    for (let i = 0; i < segments; i++) {
      const th = (2 * Math.PI * i) / segments;
      ring.push(r4Vec(add3(O, mul3(add3(mul3(pa, Math.cos(th)), mul3(pb, Math.sin(th))), R))));
    }
    return ring;
  });
}

/**
 * 图元解析主入口（纯函数）。
 * cmd: { id, center, radius, a, b, segments, asWire, asArc, asChord, asRadii, asPoints,
 *        labelAngle, labelDistance, labelChord, labelRadius, vertexSize, color, arcColor, labelColor, opacity }
 * state 仅用于 id 避让（读 state.objects[].id），不修改。
 */
export function resolveGreatcircle3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'gc3d' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const centerRaw = cmd.center === undefined ? GREATCIRCLE3D_DEFAULT_CENTER.slice() : parseGreatcirclePoint(cmd.center);
  if (!centerRaw) return { ok: false, error: 'center 需为合法 [x,y,z]' };
  const center = centerRaw.map(clamp);

  const radiusRaw = cmd.radius === undefined ? GREATCIRCLE3D_RADIUS_DEFAULT : num(cmd.radius);
  if (radiusRaw === null || radiusRaw < GREATCIRCLE3D_RADIUS_MIN || radiusRaw > GREATCIRCLE3D_RADIUS_MAX) {
    return { ok: false, error: `radius 需为 ${GREATCIRCLE3D_RADIUS_MIN}~${GREATCIRCLE3D_RADIUS_MAX}` };
  }
  const radius = radiusRaw;

  const aRaw = cmd.a === undefined ? GREATCIRCLE3D_DEFAULT_A.slice() : parseGreatcirclePoint(cmd.a);
  const bRaw = cmd.b === undefined ? GREATCIRCLE3D_DEFAULT_B.slice() : parseGreatcirclePoint(cmd.b);
  if (!aRaw || !bRaw) return { ok: false, error: 'a、b 需为合法 [x,y,z]' };
  const a = aRaw.map(clamp), b = bRaw.map(clamp);

  const segRaw = cmd.segments === undefined ? GREATCIRCLE3D_SEGMENTS_DEFAULT : num(cmd.segments);
  if (segRaw === null || !Number.isInteger(segRaw) || segRaw < GREATCIRCLE3D_SEGMENTS_MIN || segRaw > GREATCIRCLE3D_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${GREATCIRCLE3D_SEGMENTS_MIN}~${GREATCIRCLE3D_SEGMENTS_MAX} 的整数` };
  }
  const segments = segRaw;

  const vsRaw = cmd.vertexSize === undefined ? GREATCIRCLE3D_VERTEX_SIZE_DEFAULT : num(cmd.vertexSize);
  if (vsRaw === null || vsRaw < GREATCIRCLE3D_VERTEX_SIZE_MIN || vsRaw > GREATCIRCLE3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${GREATCIRCLE3D_VERTEX_SIZE_MIN}~${GREATCIRCLE3D_VERTEX_SIZE_MAX}` };
  }
  const vertexSize = vsRaw;

  const boolFields = ['asWire', 'asArc', 'asChord', 'asRadii', 'asPoints', 'labelAngle', 'labelDistance', 'labelChord', 'labelRadius'];
  const boolDefaults = { asWire: true, asArc: true, asChord: true, asRadii: true, asPoints: true, labelAngle: true, labelDistance: true, labelChord: false, labelRadius: false };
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

  const g = greatcircle3DGeometry(center, radius, a, b);
  if (!g.ok) return g;

  // 线段总数上限：三正交大圆 3×segments + 劣弧 segments + 弦 1 + 半径 2
  const lineCount = (flags.asWire ? 3 * segments : 0) + (flags.asArc ? segments : 0) + (flags.asChord ? 1 : 0) + (flags.asRadii ? 2 : 0);
  if (lineCount > GREATCIRCLE3D_MAX_SEGMENTS) return { ok: false, error: `线段总数 ${lineCount} 超过上限 ${GREATCIRCLE3D_MAX_SEGMENTS}` };

  const arc = greatcircle3DArc(g, segments);
  const wire = greatcircle3DWire(g, segments);

  // 守恒复核（取整输出后仍需成立）
  const r4O = r4Vec(g.O), r4A = r4Vec(g.A), r4B = r4Vec(g.B), r4R = r4(g.R), r4N = r4Vec(g.n);
  const arcOnSphere = arc.every((p) => approxRel(len3(sub3(p, r4O)), r4R, 5e-3));
  const arcOnPlane = arc.every((p) => Math.abs(dot3(r4N, sub3(p, r4O))) <= 5e-3 * Math.max(1, r4R));
  if (!arcOnSphere || !arcOnPlane) return { ok: false, error: '劣弧采样点未满足球面/大圆平面守恒' };
  if (g.degenerate !== 'coincident' && (!vecApprox(arc[0], r4A, 5e-3) || !vecApprox(arc[arc.length - 1], r4B, 5e-3))) {
    return { ok: false, error: '劣弧端点未恰为 A、B' };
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
  if (flags.asWire) {
    const suffixes = ['eq', 'm1', 'm2'];
    for (let ri = 0; ri < wire.length; ri++) {
      const ring = wire[ri];
      for (let i = 0; i < segments; i++) {
        items.push(mkLine(nextId(`${stem}_${suffixes[ri]}_${i}`.slice(0, 64)), ring[i], ring[(i + 1) % segments]));
      }
    }
  }
  if (flags.asArc) {
    for (let i = 0; i < segments; i++) {
      items.push(mkLine(nextId(`${stem}_arc${i}`.slice(0, 64)), arc[i], arc[i + 1], arcColor));
    }
  }
  if (flags.asChord) items.push(mkLine(nextId(`${stem}_chord`.slice(0, 64)), r4A, r4B));
  if (flags.asRadii) {
    items.push(mkLine(nextId(`${stem}_rA`.slice(0, 64)), r4O, r4A));
    items.push(mkLine(nextId(`${stem}_rB`.slice(0, 64)), r4O, r4B));
  }
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_pO`.slice(0, 64)), r4O));
    items.push(mkPoint(nextId(`${stem}_pA`.slice(0, 64)), r4A));
    items.push(mkPoint(nextId(`${stem}_pB`.slice(0, 64)), r4B));
  }
  const midAB = r4Vec(mul3(add3(r4A, r4B), 0.5));
  const thetaDeg = (g.theta * 180) / Math.PI;
  if (flags.labelAngle) items.push(mkLabel(nextId(`${stem}_lTheta`.slice(0, 64)), `θ=${r4(thetaDeg)}°`, r4Vec(add3(r4O, mul3(r4N, r4R * 0.18)))));
  if (flags.labelDistance) items.push(mkLabel(nextId(`${stem}_lD`.slice(0, 64)), `d=Rθ=${r4(g.d)}`, r4Vec(mul3(add3(r4O, midAB), 0.5))));
  if (flags.labelChord) items.push(mkLabel(nextId(`${stem}_lChord`.slice(0, 64)), `弦=${r4(g.chord)}`, midAB));
  if (flags.labelRadius) items.push(mkLabel(nextId(`${stem}_lR`.slice(0, 64)), `R=${r4R}`, r4Vec(add3(r4O, mul3(g.u, r4R * 0.55)))));

  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      center: r4O.slice(), radius: r4R, a: r4A.slice(), b: r4B.slice(),
      u: r4Vec(g.u), v: r4Vec(g.v), n: r4N.slice(),
      theta: r4(g.theta), thetaDeg: r4(thetaDeg), distance: r4(g.d), chord: r4(g.chord),
      chordCheck: r4(2 * g.R * Math.sin(g.theta / 2)), degenerate: g.degenerate,
      segments, arc: arc.map((p) => p.slice()), wire: wire.map((ring) => ring.map((p) => p.slice())),
      asWire: flags.asWire, asArc: flags.asArc, asChord: flags.asChord, asRadii: flags.asRadii,
      asPoints: flags.asPoints, labelAngle: flags.labelAngle, labelDistance: flags.labelDistance,
      labelChord: flags.labelChord, labelRadius: flags.labelRadius,
      vertexSize,
      arcCount: flags.asArc ? segments : 0,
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
