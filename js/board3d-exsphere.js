import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「四面体内切球 / 旁切球与内心 / 旁心（exsphere3d · D73）」纯函数语义层。
 *
 * 与 js/board3d-tetraballs.js / -cubeballs.js / -octaballs.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（任意四面体 P0..P3，面 i 为顶点 Pi 的对面）：
 *   面 i 面积  S_i，总面积 S = ΣS_i；体积 V = |det(P1−P0,P2−P0,P3−P0)|/6。
 *   内心    I  = (Σ S_i·P_i)/S；内切球半径 r = 3V/S（到四面距离均为 r）。
 *   旁心 i  I_i = (−S_i·P_i + Σ_{j≠i} S_j·P_j)/(S−2S_i)；
 *   旁切球 i 半径 r_i = 3V/(S−2S_i)，须 S−2S_i>0 方存在。
 *   旁心 i 到面 i 的有向距离 = +r_i（外侧），到其余三面 = −r_i（切延长面），
 *   即到四个面所在平面的距离绝对值均为 r_i。
 *   体积分解守恒：V = S·r/3 = (S−2S_i)·r_i/3。
 *   正四面体特例：S_i 全等 ⇒ S−2S_i = S/2 ⇒ r_i = 6V/S = 2r（旁切球恰为内切球 2 倍）。
 *
 * 守恒（任一失败整条零副作用拒绝）：
 *   四点不共面、四面非退化、S−2S_i>0；
 *   内心到四面距离均为 r 且位于四面内部；
 *   旁心到四面距离均为 r_i 且仅在其对面外侧；
 *   V=S·r/3=(S−2S_i)·r_i/3、内心/旁心的面积加权重心坐标重建零残差；
 *   正四面体时 r_i=2r、任意四面体 r_i>r>0。
 *
 * 与既有命令区别：
 *   - insphere3d / circumsphere3d：任意四面体内切球 / 外接球，无旁切球与旁心；
 *   - tetraballs3d：正四面体外接球/棱切球/内切球三球同心，无旁切球；
 *   - cubeballs3d / octaballs3d：正方体 / 正八面体三球切接，非四面体旁切；
 *   - solidmetrics3d：正多面体内外接球验欧拉不等式，无旁切球；
 *   exsphere3d 专补「四面体旁切球 / 旁心 / r_i=3V/(S−2S_i) / 正四面体 r_旁=2r」考点。
 */

/** 参数边界与默认 */
export const EX3D_LENGTH_MIN = 0.2;
export const EX3D_LENGTH_MAX = 20;
export const EX3D_LENGTH_DEFAULT = 2;
export const EX3D_SEGMENTS_MIN = 8;
export const EX3D_SEGMENTS_MAX = 48;
export const EX3D_SEGMENTS_DEFAULT = 16;
export const EX3D_VERTEX_SIZE_MIN = 0.01;
export const EX3D_VERTEX_SIZE_MAX = 1;
export const EX3D_VERTEX_SIZE_DEFAULT = 0.08;
/** 退化/守恒判定容差 */
export const EX3D_DEGENERATE_EPS = 1e-9;
export const EX3D_CHECK_EPS = 1e-7;
/** 默认中心 */
export const EX3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
/** 配色：内切球 / 四个旁切球 */
export const EX3D_IN_COLOR = '#0891b2';
export const EX3D_EX_COLORS = Object.freeze(['#e11d48', '#7c3aed', '#ea580c', '#059669']);

const DEFAULT_TETRA_COLOR = '#4f6bed';
const DEFAULT_CENTER_COLOR = '#222222';
const DEFAULT_RADIUS_COLOR = '#6b7280';
const DEFAULT_LABEL_COLOR = '#222222';
const LABEL_LIFT = 0.18;

/** 面 i 所由的三个顶点索引（i 为对面顶点） */
export const EX3D_FACE_IDS = Object.freeze([
  Object.freeze([1, 2, 3]),
  Object.freeze([0, 2, 3]),
  Object.freeze([0, 1, 3]),
  Object.freeze([0, 1, 2]),
]);
/** 四面体 6 条棱 */
export const EX3D_EDGE_INDEX = Object.freeze([
  [0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3],
]);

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

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseEX3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/**
 * 默认正四面体 4 顶点（与 tetraballs3d 一致）：
 * P0=s(1,1,1), P1=s(1,−1,−1), P2=s(−1,1,−1), P3=s(−1,−1,1)，s=a/(2√2)。
 */
export function regularTetraVertices(a, center) {
  const s = a / (2 * Math.SQRT2);
  const dirs = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  return dirs.map((g) => add3(center, mul3(g, s)));
}

/**
 * 四面体内/旁切球几何解。
 * 输入：points:[P0,P1,P2,P3] 或 p0..p3（显式四点）；否则默认正四面体 a+center。
 * 返回四顶点、四面（含外法向与面积）、体积、总面积、内心、内切球半径、
 * 四个旁心与旁切球半径，以及各项守恒残差。
 */
export function exsphere3DGeometry(cmd) {
  if (cmd === null || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  let P;
  if (c.points !== undefined) {
    if (!Array.isArray(c.points) || c.points.length !== 4) {
      return { ok: false, error: 'points 需为四顶点数组' };
    }
    P = c.points.map(parseEX3Point);
    if (P.some((p) => p === null)) return { ok: false, error: 'points 含非法顶点' };
  } else if (c.p0 !== undefined || c.p1 !== undefined || c.p2 !== undefined || c.p3 !== undefined) {
    P = [c.p0, c.p1, c.p2, c.p3].map(parseEX3Point);
    if (P.some((p) => p === null)) return { ok: false, error: 'p0~p3 含非法顶点' };
  } else {
    const aRaw = c.a === undefined ? EX3D_LENGTH_DEFAULT : num(c.a);
    if (aRaw === null || aRaw < EX3D_LENGTH_MIN || aRaw > EX3D_LENGTH_MAX) {
      return { ok: false, error: `a 需为 ${EX3D_LENGTH_MIN}~${EX3D_LENGTH_MAX}` };
    }
    const O = parseEX3Point(c.center === undefined ? EX3D_DEFAULT_CENTER : c.center);
    if (!O) return { ok: false, error: 'center 非法' };
    P = regularTetraVertices(aRaw, O);
  }

  const u = sub3(P[1], P[0]);
  const v = sub3(P[2], P[0]);
  const w = sub3(P[3], P[0]);
  const det = dot3(u, cross3(v, w));
  const volume = Math.abs(det) / 6;
  if (!(volume > EX3D_DEGENERATE_EPS)) return { ok: false, error: '四点共面或退化，体积为零' };

  // 四面：外法向定向为「对面顶点在内法向侧」，即 dot(n, P_i − A) < 0。
  const faces = EX3D_FACE_IDS.map((ids, i) => {
    const A = P[ids[0]];
    const B = P[ids[1]];
    const Cc = P[ids[2]];
    let n = cross3(sub3(B, A), sub3(Cc, A));
    const nl = len3(n);
    if (!(nl > EX3D_DEGENERATE_EPS)) return null;
    const area = nl / 2;
    n = mul3(n, 1 / nl);
    if (dot3(n, sub3(P[i], A)) > 0) n = mul3(n, -1);
    return { ids: Array.from(ids), A, n, area };
  });
  if (faces.some((f) => f === null)) return { ok: false, error: '存在退化三角面' };
  const areas = faces.map((f) => f.area);
  const surface = areas.reduce((s, x) => s + x, 0);
  if (!(surface > EX3D_DEGENERATE_EPS)) return { ok: false, error: '总表面积退化' };

  // 面积加权重心坐标（内心）
  const weightedSum = (coef) => P.reduce((acc, p, i) => add3(acc, mul3(p, coef[i])), [0, 0, 0]);
  const incenter = mul3(weightedSum(areas), 1 / surface);
  const r = 3 * volume / surface;

  // 四个旁心与旁切球：S−2S_i 须为正，否则该旁切球不存在 → 整条拒绝。
  const ex = [];
  for (let i = 0; i < 4; i++) {
    const den = surface - 2 * areas[i];
    if (!(den > EX3D_DEGENERATE_EPS)) {
      return { ok: false, error: `第 ${i} 面面积过大（S−2S_i≤0），旁切球不存在` };
    }
    const coef = areas.map((s, j) => (j === i ? -s : s));
    ex.push({
      i,
      den,
      center: mul3(weightedSum(coef), 1 / den),
      radius: 3 * volume / den,
    });
  }

  // 有向距离：面 i 外法向为正方向；内部点为负。
  const signedDist = (X, f) => dot3(sub3(X, f.A), f.n);

  let inDistCheck = 0;
  for (const f of faces) inDistCheck = Math.max(inDistCheck, Math.abs(Math.abs(signedDist(incenter, f)) - r));
  const inInside = faces.every((f) => signedDist(incenter, f) < 0);

  let exDistCheck = 0;
  let exSideOk = true;
  for (const e of ex) {
    for (let j = 0; j < 4; j++) {
      const d = signedDist(e.center, faces[j]);
      exDistCheck = Math.max(exDistCheck, Math.abs(Math.abs(d) - e.radius));
      if (j === e.i ? !(d > 0) : !(d < 0)) exSideOk = false;
    }
  }

  const volInCheck = Math.abs(surface * r / 3 - volume);
  let volExCheck = 0;
  let reconCheck = 0;
  for (const e of ex) {
    volExCheck = Math.max(volExCheck, Math.abs(e.den * e.radius / 3 - volume));
    const coef = areas.map((s, j) => (j === e.i ? -s : s));
    reconCheck = Math.max(reconCheck, len3(sub3(e.center, mul3(weightedSum(coef), 1 / e.den))));
  }
  const inReconCheck = len3(sub3(incenter, mul3(weightedSum(areas), 1 / surface)));

  const maxArea = Math.max(...areas);
  const minArea = Math.min(...areas);
  const isRegular = (maxArea - minArea) <= EX3D_CHECK_EPS * maxArea;
  let regularCheck = 0;
  if (isRegular) for (const e of ex) regularCheck = Math.max(regularCheck, Math.abs(e.radius - 2 * r));
  const orderOk = ex.every((e) => e.radius > r && e.radius > 0) && r > 0;

  const scale = Math.max(
    1,
    volume, surface, r,
    ...P.flat().map(Math.abs),
    ...ex.map((e) => e.radius),
  );
  const tol = scale * EX3D_CHECK_EPS;
  if (inDistCheck > tol || exDistCheck > tol || reconCheck > tol || inReconCheck > tol) {
    return { ok: false, error: '内心/旁心到面距离或面积加权重心重建不一致' };
  }
  if (!inInside || !exSideOk) {
    return { ok: false, error: '内心/旁心内外侧定向错误' };
  }
  if (volInCheck > tol || volExCheck > tol) {
    return { ok: false, error: '体积分解 V=S·r/3=(S−2S_i)·r_i/3 不成立' };
  }
  if (!orderOk || (isRegular && regularCheck > tol)) {
    return { ok: false, error: 'r_i>r>0 排序或正四面体 r_旁=2r 不成立' };
  }

  return {
    ok: true,
    vertices: P, faces, areas, surface, volume,
    incenter, r,
    ex,
    isRegular,
    checks: {
      inDistCheck, exDistCheck, volInCheck, volExCheck,
      reconCheck, inReconCheck, regularCheck,
    },
  };
}

/**
 * 由几何解生成画板图元：四面体 6 棱 + 内切球/4 旁切球各三正交大圆
 * + 内心/旁心小球 + 半径指示线 + r / r_i / V / S 读数。
 */
export function resolveExsphere3D(cmd, state) {
  if (cmd === null || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const segRaw = c.segments === undefined ? EX3D_SEGMENTS_DEFAULT : num(c.segments);
  if (segRaw === null || segRaw < EX3D_SEGMENTS_MIN || segRaw > EX3D_SEGMENTS_MAX || !Number.isInteger(segRaw)) {
    return { ok: false, error: `segments 需为 ${EX3D_SEGMENTS_MIN}~${EX3D_SEGMENTS_MAX} 的整数` };
  }
  const vSize = c.vertexSize === undefined ? EX3D_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vSize === null || vSize < EX3D_VERTEX_SIZE_MIN || vSize > EX3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${EX3D_VERTEX_SIZE_MIN}~${EX3D_VERTEX_SIZE_MAX}` };
  }

  const boolFields = ['asTetra', 'asIn', 'asEx', 'asIncenter', 'asExcenters', 'asRadii', 'asReadouts'];
  const boolDefaults = {
    asTetra: true, asIn: true, asEx: true, asIncenter: true,
    asExcenters: true, asRadii: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = c[f] === undefined ? boolDefaults[f] : c[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!flags.asIn && !flags.asEx) {
    return { ok: false, error: '几何开关 asIn/asEx 至少开一个' };
  }

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['tetraColor', 'inColor', 'centerColor', 'radiusColor', 'labelColor'];
  for (const k of colorFields) {
    if (c[k] !== undefined && !(typeof c[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  let exColors = EX3D_EX_COLORS.slice();
  if (c.exColors !== undefined) {
    if (!Array.isArray(c.exColors) || c.exColors.length !== 4 ||
        !c.exColors.every((x) => typeof x === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(x.trim()))) {
      return { ok: false, error: 'exColors 需为四个合法颜色' };
    }
    exColors = c.exColors.map((x) => x.trim());
  }
  const tetraColor = color(c.tetraColor, DEFAULT_TETRA_COLOR);
  const inColor = color(c.inColor, EX3D_IN_COLOR);
  const centerColor = color(c.centerColor, DEFAULT_CENTER_COLOR);
  const radiusColor = color(c.radiusColor, DEFAULT_RADIUS_COLOR);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

  const geo = exsphere3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const prefix = c.id === undefined ? 'ex3d' : c.id;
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
  const Vv = geo.vertices.map(r4Vec);
  const Iv = r4Vec(geo.incenter);

  // 四面体 6 棱
  if (flags.asTetra) {
    EX3D_EDGE_INDEX.forEach(([i, j], k) => {
      items.push(mkLine(nextIdRaw(`${stem}_e${k}`), Vv[i], Vv[j], tetraColor));
    });
  }

  // 球大圆线框：给定球心、半径、颜色、id 段前缀
  const ballRings = (center, rad, col, tag) => {
    const circle = (pa, pb) => {
      const pts = [];
      for (let i = 0; i < segRaw; i++) {
        const th = (2 * Math.PI * i) / segRaw;
        pts.push(r4Vec(add3(center, [
          rad * (Math.cos(th) * pa[0] + Math.sin(th) * pb[0]),
          rad * (Math.cos(th) * pa[1] + Math.sin(th) * pb[1]),
          rad * (Math.cos(th) * pa[2] + Math.sin(th) * pb[2]),
        ])));
      }
      return pts;
    };
    const rings = [
      circle([1, 0, 0], [0, 1, 0]),
      circle([1, 0, 0], [0, 0, 1]),
      circle([0, 1, 0], [0, 0, 1]),
    ];
    rings.forEach((ring, ri) => {
      for (let i = 0; i < segRaw; i++) {
        items.push(mkLine(nextIdRaw(`${stem}_${tag}_${ri}_${i}`), ring[i], ring[(i + 1) % segRaw], col));
      }
    });
  };

  // 内切球（三正交大圆）
  if (flags.asIn) ballRings(geo.incenter, geo.r, inColor, 'in');

  // 四个旁切球（各三正交大圆）
  if (flags.asEx) {
    geo.ex.forEach((e) => ballRings(e.center, e.radius, exColors[e.i], `ex${e.i}`));
  }

  // 内心 / 旁心小球
  if (flags.asIncenter) {
    items.push(mkPoint(nextIdRaw(`${stem}_i`), Iv, centerColor, vSize * 0.9));
  }
  if (flags.asExcenters) {
    geo.ex.forEach((e) => items.push(mkPoint(nextIdRaw(`${stem}_x${e.i}`), r4Vec(e.center), exColors[e.i], vSize * 0.85)));
  }

  // 半径指示线：内心→面0 垂足；旁心 i→面 i 垂足
  if (flags.asRadii) {
    const foot = (X, f) => {
      const d = dot3(sub3(X, f.A), f.n);
      return sub3(X, mul3(f.n, d));
    };
    items.push(mkLine(nextIdRaw(`${stem}_radI`), Iv, r4Vec(foot(geo.incenter, geo.faces[0])), inColor));
    geo.ex.forEach((e) => {
      items.push(mkLine(nextIdRaw(`${stem}_radX${e.i}`), r4Vec(e.center), r4Vec(foot(e.center, geo.faces[e.i])), exColors[e.i]));
    });
  }

  // 读数
  if (flags.asReadouts) {
    const lift = (q) => r4Vec(add3(q, [0, LABEL_LIFT, 0]));
    items.push(mkLabel(nextIdRaw(`${stem}_lbI`), `内心 I：内切球 r=3V/S=${r4(geo.r)}`, lift(Iv)));
    geo.ex.forEach((e) => {
      items.push(mkLabel(
        nextIdRaw(`${stem}_lbX${e.i}`),
        `旁心 I${e.i}：旁切球 r${e.i}=3V/(S−2S${e.i})=${r4(e.radius)}`,
        lift(e.center),
      ));
    });
    items.push(mkLabel(nextIdRaw(`${stem}_lbSV`), `V=${r4(geo.volume)}，S=${r4(geo.surface)}，r=3V/S`, lift(Vv[0])));
    if (geo.isRegular) {
      items.push(mkLabel(nextIdRaw(`${stem}_lbReg`), `正四面体：旁切球 r旁=2r=${r4(2 * geo.r)}`, lift(Vv[1])));
    }
  }

  const ch = geo.checks;
  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      vertices: Vv,
      areas: geo.areas.map(r4), surface: r4(geo.surface), volume: r4(geo.volume),
      incenter: Iv, r: r4(geo.r),
      excenters: geo.ex.map((e) => r4Vec(e.center)),
      exRadii: geo.ex.map((e) => r4(e.radius)),
      exDenominators: geo.ex.map((e) => r4(e.den)),
      isRegular: geo.isRegular,
      ratio: geo.ex.map((e) => r4(e.radius / geo.r)),
      inDistCheck: r4(ch.inDistCheck), exDistCheck: r4(ch.exDistCheck),
      volInCheck: r4(ch.volInCheck), volExCheck: r4(ch.volExCheck),
      reconCheck: r4(ch.reconCheck), inReconCheck: r4(ch.inReconCheck),
      regularCheck: r4(ch.regularCheck),
      segments: segRaw, vertexSize: r4(vSize),
      tetraColor, inColor, exColors, centerColor, radiusColor, labelColor, opacity: lineOpacity,
      ...flags,
      greatCircleCount: (flags.asIn ? 3 : 0) + (flags.asEx ? 12 : 0),
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
