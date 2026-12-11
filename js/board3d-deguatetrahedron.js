import { COORD_LIMIT, num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「三直角四面体（deguatetrahedron3d · D65）」纯函数语义层。
 *
 * 与 js/board3d-bisectorplane.js / -sphericaltriangle.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，是纯函数，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径：直角顶点 O 发出三条两两垂直的棱 OA=a·u、OB=b·v、OC=c·w
 *   （u/v/w 为两两正交单位向量，默认 x/y/z 正向）。
 *   - 三个直角面面积：S₁=ab/2、S₂=bc/2、S₃=ca/2；
 *   - 斜面 ABC 面积：S=½·√(a²b²+b²c²+c²a²)（叉积直接求得，与 de Gua 双算互相校验）；
 *   - de Gua 定理（空间勾股）：S² = S₁²+S₂²+S₃²，即 S_斜² = S_OAB²+S_OBC²+S_OCA²；
 *   - 体积 V=abc/6；三条斜棱 AB=√(a²+b²)、BC=√(b²+c²)、CA=√(c²+a²)；
 *   - 外接球心 M=O+(a·u+b·v+c·w)/2、半径 R=½·√(a²+b²+c²)（补成长方体同球）；
 *   - 斜面单位法向 n=cross(AB,AC)/|cross(AB,AC)|，O 到斜面的高 h=abc/√(a²b²+b²c²+c²a²)=3V/S，
 *     垂足 H=O+h·n 恒在斜面三角形内部（重心坐标 bc:ca:ab 恒正）。
 *
 * 与既有命令的区别：
 *   - pyramid3d / solidmetrics3d 只作一般棱锥或量任意多面体度量，不构造三条互相垂直棱与空间勾股；
 *   - circumsphere3d 由四点反求球，不给三直角体的外接球闭式与垂足；
 *   - deguatetrahedron3d 专解「墙角四面体 / de Gua 定理 / 空间勾股」并逐项原子校验。
 */

/** 三条直角棱长合法区间与默认（3,4,5 为经典教学范例） */
export const DG3D_LENGTH_MIN = 0.01;
export const DG3D_LENGTH_MAX = COORD_LIMIT;
export const DG3D_LENGTH_DEFAULT = Object.freeze([3, 4, 5]);
/** 球环采样段数 */
export const DG3D_SEGMENTS_MIN = 8;
export const DG3D_SEGMENTS_MAX = 512;
export const DG3D_SEGMENTS_DEFAULT = 48;
/** 直角标记边长比例 */
export const DG3D_MARK_MIN = 0.02;
export const DG3D_MARK_MAX = 0.4;
export const DG3D_MARK_DEFAULT = 0.18;
/** 顶点小球半径 */
export const DG3D_VERTEX_SIZE_MIN = 0.01;
export const DG3D_VERTEX_SIZE_MAX = 1;
export const DG3D_VERTEX_SIZE_DEFAULT = 0.1;
/** 一条命令生成的 line 段总数上限（防刷屏 / 死循环） */
export const DG3D_MAX_SEGMENTS = 4096;
/** 正交与守恒判定容差 */
export const DG3D_ORTHO_EPS = 1e-9;
export const DG3D_CHECK_EPS = 1e-7;

/** 默认直角顶点 O */
export const DG3D_DEFAULT_ORIGIN = Object.freeze([0, 0, 0]);
/** 默认三条棱方向 x / y / z */
export const DG3D_DEFAULT_AXES = Object.freeze(['x', 'y', 'z']);

const DEFAULT_EDGE_COLOR = '#4f6bed';
const DEFAULT_SLANT_COLOR = '#e05252';
const DEFAULT_ALTITUDE_COLOR = '#e0a020';
const DEFAULT_SPHERE_COLOR = '#8892a6';
const DEFAULT_POINT_COLOR = '#222222';
const DEFAULT_LABEL_COLOR = '#222222';
const LABEL_LIFT = 0.35;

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
const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析点坐标：接受长度 3 的数字或数字字符串数组，否则 null */
export function parseDeguaPoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out : null;
}

/** 解析三条棱长：长度 3、全为有限正数且在合法区间 */
export function parseDeguaLengths(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  if (!out.every((x) => x !== null && x >= DG3D_LENGTH_MIN && x <= DG3D_LENGTH_MAX)) return null;
  return out;
}

/** 解析轴：'x'|'y'|'z' 或任意非零三维向量，返回单位向量；非法返回 null */
export function parseDeguaAxis(v) {
  if (v === 'x') return [1, 0, 0];
  if (v === 'y') return [0, 1, 0];
  if (v === 'z') return [0, 0, 1];
  const p = parseDeguaPoint(v);
  if (!p) return null;
  const n = len3(p);
  if (!Number.isFinite(n) || n <= DG3D_ORTHO_EPS) return null;
  return mul3(p, 1 / n);
}

/** 解析 axes：三轴两两正交（点积绝对值 ≤ DG3D_ORTHO_EPS） */
export function parseDeguaAxes(v) {
  const raw = v === undefined ? DG3D_DEFAULT_AXES : v;
  if (!Array.isArray(raw) || raw.length !== 3) return null;
  const u = parseDeguaAxis(raw[0]);
  const v2 = parseDeguaAxis(raw[1]);
  const w = parseDeguaAxis(raw[2]);
  if (!u || !v2 || !w) return null;
  if (Math.abs(dot3(u, v2)) > DG3D_ORTHO_EPS) return null;
  if (Math.abs(dot3(v2, w)) > DG3D_ORTHO_EPS) return null;
  if (Math.abs(dot3(w, u)) > DG3D_ORTHO_EPS) return null;
  return Object.freeze([u, v2, w]);
}

/**
 * 三直角四面体几何解：返回四个顶点、外接球心 M、斜面垂足 H、三直角面面积、
 * 斜面面积、体积、高、外接球半径与两项守恒残差（de Gua / h·S−3V）。
 */
export function deguatetrahedron3DGeometry(origin, lengths, axes) {
  const O = parseDeguaPoint(origin === undefined ? DG3D_DEFAULT_ORIGIN : origin);
  if (!O) return { ok: false, error: 'origin 非法' };
  const L = parseDeguaLengths(lengths === undefined ? DG3D_LENGTH_DEFAULT : lengths);
  if (!L) return { ok: false, error: 'lengths 必须为三个合法正数' };
  const basis = parseDeguaAxes(axes);
  if (!basis) return { ok: false, error: 'axes 必须为三条两两正交的非零方向' };
  const [u, v, w] = basis;
  const [a, b, c] = L;

  const A = add3(O, mul3(u, a));
  const B = add3(O, mul3(v, b));
  const C = add3(O, mul3(w, c));
  const AB = sub3(B, A);
  const AC = sub3(C, A);
  const cross = cross3(AB, AC);
  const crossLen = len3(cross);
  if (!Number.isFinite(crossLen) || crossLen <= DG3D_CHECK_EPS) {
    return { ok: false, error: '三条棱退化，无法构成三直角四面体' };
  }
  const n = mul3(cross, 1 / crossLen);

  const S1 = (a * b) / 2;
  const S2 = (b * c) / 2;
  const S3 = (c * a) / 2;
  const slantArea = crossLen / 2;
  const volume = (a * b * c) / 6;
  const L2 = crossLen; // 叉积模长 = √(a²b²+b²c²+c²a²)
  const h = (a * b * c) / L2;
  const H = add3(O, mul3(n, h));
  const M = add3(O, mul3(add3(add3(mul3(u, a), mul3(v, b)), mul3(w, c)), 0.5));
  const R = Math.sqrt(a * a + b * b + c * c) / 2;

  const deGuaCheck = slantArea * slantArea - (S1 * S1 + S2 * S2 + S3 * S3);
  const hCheck = h * slantArea - 3 * volume;
  const sphereCheck = Math.max(
    Math.abs(len3(sub3(O, M)) - R),
    Math.abs(len3(sub3(A, M)) - R),
    Math.abs(len3(sub3(B, M)) - R),
    Math.abs(len3(sub3(C, M)) - R),
  );
  // 垂足 H 的重心坐标 bc : ca : ab 恒正，故必落在斜面三角形内部；用 n·(H−A)≈0 复核共面。
  const footCheck = Math.abs(dot3(n, sub3(H, A)));
  const scale = Math.max(1, a, b, c, slantArea, volume, R);
  if (
    Math.abs(deGuaCheck) > DG3D_CHECK_EPS * scale ||
    Math.abs(hCheck) > DG3D_CHECK_EPS * scale ||
    sphereCheck > DG3D_CHECK_EPS * scale ||
    footCheck > DG3D_CHECK_EPS * scale
  ) {
    return { ok: false, error: 'de Gua / 高 / 外接球 / 垂足守恒校验失败' };
  }
  // 三点逆时针/顺时针方向可能使 n 反向；统一让 n·(A−O)>0，保证 H 落在斜面一侧。
  const nn = dot3(n, sub3(A, O)) < 0 ? mul3(n, -1) : n;
  const HH = add3(O, mul3(nn, h));
  const footHCheck = Math.abs(dot3(nn, sub3(HH, A)));

  return {
    ok: true,
    O, A, B, C, M, H: HH, n: nn, u, v, w,
    a, b, c,
    Arel: sub3(A, O), Brel: sub3(B, O), Crel: sub3(C, O),
    AB, AC, crossLen,
    rightAreas: { OAB: S1, OBC: S2, OCA: S3 },
    slantArea, volume, h, R,
    edges: { OA: a, OB: b, OC: c, AB: len3(AB), BC: len3(sub3(C, B)), CA: len3(sub3(A, C)) },
    deGuaCheck, hCheck, sphereCheck, footCheck: footHCheck,
  };
}

/** 三条过外接球心的大圆采样（法向分别取 u/v/w，每圆 segments+1 点首尾重合） */
export function deguatetrahedron3DSphereRings(geo, segments) {
  const n = segments === undefined ? DG3D_SEGMENTS_DEFAULT : segments;
  if (!geo || !geo.ok || !Number.isInteger(n) || n < DG3D_SEGMENTS_MIN || n > DG3D_SEGMENTS_MAX) return [];
  const pairs = [[geo.v, geo.w], [geo.w, geo.u], [geo.u, geo.v]];
  return pairs.map(([e1, e2]) => {
    const ring = [];
    for (let i = 0; i <= n; i++) {
      const t = (2 * Math.PI * i) / n;
      ring.push(add3(geo.M, add3(mul3(e1, geo.R * Math.cos(t)), mul3(e2, geo.R * Math.sin(t)))));
    }
    return ring;
  });
}

/** 命令 → 标准作图图元集（纯函数） */
export function resolveDeguaTetrahedron3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'dg3d' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const bounded = (raw, def, min, max, name) => {
    const v = raw === undefined ? def : num(raw);
    if (v === null || v < min || v > max) return { error: `${name} 需为 ${min}~${max}` };
    return { v };
  };
  const vertexSize = bounded(cmd.vertexSize, DG3D_VERTEX_SIZE_DEFAULT, DG3D_VERTEX_SIZE_MIN, DG3D_VERTEX_SIZE_MAX, 'vertexSize');
  if (vertexSize.error) return { ok: false, error: vertexSize.error };
  const mark = bounded(cmd.markRatio, DG3D_MARK_DEFAULT, DG3D_MARK_MIN, DG3D_MARK_MAX, 'markRatio');
  if (mark.error) return { ok: false, error: mark.error };
  const seg = bounded(cmd.segments, DG3D_SEGMENTS_DEFAULT, DG3D_SEGMENTS_MIN, DG3D_SEGMENTS_MAX, 'segments');
  if (seg.error || !Number.isInteger(seg.v)) return { ok: false, error: `segments 需为 ${DG3D_SEGMENTS_MIN}~${DG3D_SEGMENTS_MAX} 的整数` };

  const boolFields = [
    'asEdges', 'asRightMarks', 'asAltitude', 'asCircumsphere', 'asPoints', 'asFoot',
    'labelLengths', 'labelAreas', 'labelVolume', 'labelDegua', 'labelRadius', 'labelAltitude',
  ];
  const boolDefaults = {
    asEdges: true, asRightMarks: true, asAltitude: true, asCircumsphere: false,
    asPoints: true, asFoot: true,
    labelLengths: false, labelAreas: true, labelVolume: true, labelDegua: true,
    labelRadius: false, labelAltitude: false,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  const geoFields = ['asEdges', 'asRightMarks', 'asAltitude', 'asCircumsphere', 'asPoints', 'asFoot'];
  if (!geoFields.some((f) => flags[f])) return { ok: false, error: '六个几何开关至少开一个' };

  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['edgeColor', 'slantColor', 'altitudeColor', 'sphereColor', 'pointColor', 'labelColor'];
  for (const k of colorFields) {
    if (cmd[k] !== undefined && !(typeof cmd[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(cmd[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  const edgeColor = color(cmd.edgeColor, DEFAULT_EDGE_COLOR);
  const slantColor = color(cmd.slantColor, DEFAULT_SLANT_COLOR);
  const altitudeColor = color(cmd.altitudeColor, DEFAULT_ALTITUDE_COLOR);
  const sphereColor = color(cmd.sphereColor, DEFAULT_SPHERE_COLOR);
  const pointColor = color(cmd.pointColor, DEFAULT_POINT_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  const geo = deguatetrahedron3DGeometry(cmd.origin, cmd.lengths, cmd.axes);
  if (!geo.ok) return { ok: false, error: geo.error };

  const segmentCountEstimate =
    (flags.asEdges ? 6 : 0) +
    (flags.asRightMarks ? 6 : 0) +
    (flags.asAltitude ? 1 : 0) +
    (flags.asCircumsphere ? 3 * seg.v : 0);
  if (segmentCountEstimate > DG3D_MAX_SEGMENTS) {
    return { ok: false, error: `线段总数 ${segmentCountEstimate} 超过上限 ${DG3D_MAX_SEGMENTS}` };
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
  const O = r4Vec(geo.O), A = r4Vec(geo.A), B = r4Vec(geo.B), C = r4Vec(geo.C);
  const H = r4Vec(geo.H), M = r4Vec(geo.M);

  if (flags.asEdges) {
    items.push(mkLine(nextId(`${stem}_OA`), O, A, edgeColor));
    items.push(mkLine(nextId(`${stem}_OB`), O, B, edgeColor));
    items.push(mkLine(nextId(`${stem}_OC`), O, C, edgeColor));
    items.push(mkLine(nextId(`${stem}_AB`), A, B, slantColor));
    items.push(mkLine(nextId(`${stem}_BC`), B, C, slantColor));
    items.push(mkLine(nextId(`${stem}_CA`), C, A, slantColor));
  }
  if (flags.asRightMarks) {
    // 每个直角面在 O 附近画两段 L 形标记：P→P+Q→Q
    const legs = [[geo.u, geo.a, geo.v, geo.b], [geo.v, geo.b, geo.w, geo.c], [geo.w, geo.c, geo.u, geo.a]];
    legs.forEach(([e1, l1, e2, l2], i) => {
      const q1 = mul3(e1, Math.min(l1, l2) * mark.v);
      const q2 = mul3(e2, Math.min(l1, l2) * mark.v);
      const P = r4Vec(add3(geo.O, q1));
      const Q = r4Vec(add3(geo.O, q2));
      const mid = r4Vec(add3(geo.O, add3(q1, q2)));
      items.push(mkLine(nextId(`${stem}_mk${i}a`), P, mid, edgeColor));
      items.push(mkLine(nextId(`${stem}_mk${i}b`), mid, Q, edgeColor));
    });
  }
  if (flags.asAltitude) items.push(mkLine(nextId(`${stem}_alt`), O, H, altitudeColor));
  if (flags.asCircumsphere) {
    const rings = deguatetrahedron3DSphereRings(geo, seg.v);
    rings.forEach((ring, ri) => {
      for (let i = 0; i < seg.v; i++) {
        items.push(mkLine(
          nextId(`${stem}_sph${ri}_${i}`.slice(0, 64)),
          r4Vec(ring[i]), r4Vec(ring[i + 1]), sphereColor,
        ));
      }
    });
  }
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_pO`), O, pointColor));
    items.push(mkPoint(nextId(`${stem}_pA`), A, pointColor));
    items.push(mkPoint(nextId(`${stem}_pB`), B, pointColor));
    items.push(mkPoint(nextId(`${stem}_pC`), C, pointColor));
  }
  if (flags.asFoot) items.push(mkPoint(nextId(`${stem}_pH`), H, altitudeColor));

  const lift = (q) => r4Vec(add3(q, [0, LABEL_LIFT, 0]));
  if (flags.labelLengths) {
    items.push(mkLabel(nextId(`${stem}_la`), `a=${r4(geo.a)}`, lift(geo.A)));
    items.push(mkLabel(nextId(`${stem}_lb`), `b=${r4(geo.b)}`, lift(geo.B)));
    items.push(mkLabel(nextId(`${stem}_lc`), `c=${r4(geo.c)}`, lift(geo.C)));
  }
  if (flags.labelAreas) {
    items.push(mkLabel(nextId(`${stem}_s1`), `S₁=ab/2=${r4(geo.rightAreas.OAB)}`, lift(mul3(add3(geo.O, geo.A), 0.5))));
    items.push(mkLabel(nextId(`${stem}_s2`), `S₂=bc/2=${r4(geo.rightAreas.OBC)}`, lift(mul3(add3(geo.O, geo.B), 0.5))));
    items.push(mkLabel(nextId(`${stem}_s3`), `S₃=ca/2=${r4(geo.rightAreas.OCA)}`, lift(mul3(add3(geo.O, geo.C), 0.5))));
    items.push(mkLabel(nextId(`${stem}_s`), `S斜=${r4(geo.slantArea)}`, lift(geo.H)));
  }
  if (flags.labelVolume) {
    items.push(mkLabel(nextId(`${stem}_v`), `V=abc/6=${r4(geo.volume)}`, lift(mul3(add3(add3(geo.O, geo.A), add3(geo.B, geo.C)), 0.25))));
  }
  if (flags.labelDegua) {
    items.push(mkLabel(
      nextId(`${stem}_dg`),
      `S²=S₁²+S₂²+S₃² (${r4(geo.slantArea ** 2)}≈${r4(geo.rightAreas.OAB ** 2 + geo.rightAreas.OBC ** 2 + geo.rightAreas.OCA ** 2)})`,
      lift(add3(geo.H, mul3(geo.n, LABEL_LIFT))),
    ));
  }
  if (flags.labelRadius) {
    items.push(mkLabel(nextId(`${stem}_r`), `R=½√(a²+b²+c²)=${r4(geo.R)}`, lift(geo.M)));
  }
  if (flags.labelAltitude) {
    items.push(mkLabel(nextId(`${stem}_h`), `h=3V/S=${r4(geo.h)}`, lift(mul3(add3(geo.O, geo.H), 0.5))));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      origin: O, axes: { u: r4Vec(geo.u), v: r4Vec(geo.v), w: r4Vec(geo.w) },
      points: { O, A, B, C, M, H },
      lengths: { a: r4(geo.a), b: r4(geo.b), c: r4(geo.c) },
      edges: Object.fromEntries(Object.entries(geo.edges).map(([k, val]) => [k, r4(val)])),
      rightAreas: Object.fromEntries(Object.entries(geo.rightAreas).map(([k, val]) => [k, r4(val)])),
      slantArea: r4(geo.slantArea), volume: r4(geo.volume), altitude: r4(geo.h),
      circumRadius: r4(geo.R), circumCenter: M, normal: r4Vec(geo.n),
      deGuaCheck: r4(geo.deGuaCheck), hCheck: r4(geo.hCheck),
      sphereCheck: r4(geo.sphereCheck), footCheck: r4(geo.footCheck),
      segments: seg.v, markRatio: r4(mark.v), vertexSize: r4(vertexSize.v),
      edgeColor, slantColor, altitudeColor, sphereColor, pointColor, labelColor, opacity: lineOpacity,
      ...flags,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
