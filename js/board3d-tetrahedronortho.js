import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「正四面体对棱垂直 · 对棱中点连线（tetrahedronortho3d · D68）」纯函数语义层。
 *
 * 与 js/board3d-tetrahedronvolume.js / -deguatetrahedron.js / -threeperp.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（正四面体 P0..P3，棱长 a）：
 *   取 P0=s(1,1,1)、P1=s(1,−1,−1)、P2=s(−1,1,−1)、P3=s(−1,−1,1)，s=a/(2√2)，
 *   任意两顶点距离恒为 2√2·s=a。三组对棱：
 *     (P0P1, P2P3)、(P0P2, P1P3)、(P0P3, P1P2)。
 *   对每组：d₁=P_b−P_a、d₂=P_d−P_c，恒有 d₁·d₂=0（对棱互相垂直）；
 *   中点 M₁=(P_a+P_b)/2、M₂=(P_c+P_d)/2，连线 w=M₂−M₁ 同时垂直于 d₁ 与 d₂，
 *   故 w 是两条异面直线的公垂线段，|w|=a/√2，且其中点恰为四面体重心 G。
 *   三条对棱中点连线互相垂直（分别平行于 x/y/z），长度均为 a/√2。
 *
 * 守恒（任一失败整条零副作用拒绝）：
 *   六棱等长（正四面体）、三组对棱点积≈0、连线⊥两棱、连线长=a/√2、
 *   三连线互相垂直、三连线中点共重心。
 *
 * 与既有命令区别：
 *   - tetrahedronvolume3d 只由四点求混合积体积，不画对棱垂直；
 *   - deguatetrahedron3d 只处理三直角四面体（de Gua 空间勾股）；
 *   - skewline3d 只画一般异面直线，不验证正四面体对棱结构；
 *   - threeperp3d 只处理点—面—射影的三垂线定理。
 */

/** 参数边界与默认 */
export const TO3D_LENGTH_MIN = 0.2;
export const TO3D_LENGTH_MAX = 20;
export const TO3D_LENGTH_DEFAULT = 2;
export const TO3D_VERTEX_SIZE_MIN = 0.01;
export const TO3D_VERTEX_SIZE_MAX = 1;
export const TO3D_VERTEX_SIZE_DEFAULT = 0.1;
export const TO3D_MARK_RATIO_MIN = 0.02;
export const TO3D_MARK_RATIO_MAX = 0.25;
export const TO3D_MARK_RATIO_DEFAULT = 0.08;
/** 退化/守恒判定容差 */
export const TO3D_DEGENERATE_EPS = 1e-9;
export const TO3D_CHECK_EPS = 1e-7;
/** 默认中心与三组对棱索引 [a,b,c,d] */
export const TO3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
export const TO3D_OPPOSITE_PAIRS = Object.freeze([
  Object.freeze([0, 1, 2, 3]),
  Object.freeze([0, 2, 1, 3]),
  Object.freeze([0, 3, 1, 2]),
]);
/** 三条对棱中点连线的配色（默认开启） */
export const TO3D_PAIR_COLORS = Object.freeze(['#e11d48', '#16a34a', '#2563eb']);

const DEFAULT_EDGE_COLOR = '#4f6bed';
const DEFAULT_CONNECTOR_COLOR = '#7c3aed';
const DEFAULT_VERTEX_COLOR = '#222222';
const DEFAULT_LABEL_COLOR = '#222222';
const DEFAULT_MARK_COLOR = '#6b7280';
const LABEL_LIFT = 0.3;

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.sqrt(dot3(a, a));
const dist3 = (a, b) => len3(sub3(a, b));
const unit3 = (a) => mul3(a, 1 / len3(a));
const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseTO3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 由棱长与中心生成正四面体四顶点 */
export function regularTetrahedronVertices(a, center) {
  const s = a / (2 * Math.SQRT2);
  const basis = [
    [1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1],
  ];
  return basis.map((b) => add3(center, mul3(b, s)));
}

/**
 * 正四面体对棱几何解。
 * 返回四顶点、重心、六棱长、三组对棱（点积/中点/公垂线段/长度/中点残差）、
 * 连线互相垂直残差与全部守恒残差。
 */
export function tetrahedronOrtho3DGeometry(cmd) {
  if (cmd === null || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};
  if (Array.isArray(c.points) && c.points.length !== 4) return { ok: false, error: 'points 需为四个顶点' };

  const aRaw = c.a === undefined ? TO3D_LENGTH_DEFAULT : num(c.a);
  if (aRaw === null || aRaw < TO3D_LENGTH_MIN || aRaw > TO3D_LENGTH_MAX) {
    return { ok: false, error: `a 需为 ${TO3D_LENGTH_MIN}~${TO3D_LENGTH_MAX}` };
  }
  const center = parseTO3Point(c.center === undefined ? TO3D_DEFAULT_CENTER : c.center);
  if (!center) return { ok: false, error: 'center 非法' };

  const P = Array.isArray(c.points)
    ? c.points.map((p) => parseTO3Point(p))
    : regularTetrahedronVertices(aRaw, center);
  if (P.some((p) => !p)) return { ok: false, error: 'points 含非法顶点' };

  // 六棱等长：正四面体前提
  const edgeIdx = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
  const edgeLengths = edgeIdx.map(([i, j]) => dist3(P[i], P[j]));
  const side = edgeLengths.reduce((s0, x) => s0 + x, 0) / 6;
  if (!Number.isFinite(side) || side <= TO3D_DEGENERATE_EPS) {
    return { ok: false, error: '棱长退化' };
  }
  let regularCheck = 0;
  for (const L of edgeLengths) regularCheck = Math.max(regularCheck, Math.abs(L - side));
  if (regularCheck > TO3D_CHECK_EPS * side) {
    return { ok: false, error: '四点不构成正四面体（六棱不等长）' };
  }

  const G = mul3(add3(add3(add3(P[0], P[1]), P[2]), P[3]), 0.25);
  const expectedW = side / Math.SQRT2;
  const pairs = [];
  let perpCheck = 0; // 对棱点积
  let connPerpCheck = 0; // 连线与两棱垂直
  let connLengthCheck = 0; // 连线长=a/√2
  let centroidCheck = 0; // 连线中点为重心
  const units = [];

  for (let i = 0; i < TO3D_OPPOSITE_PAIRS.length; i++) {
    const [aI, bI, cI, dI] = TO3D_OPPOSITE_PAIRS[i];
    const d1 = sub3(P[bI], P[aI]);
    const d2 = sub3(P[dI], P[cI]);
    const m1 = mul3(add3(P[aI], P[bI]), 0.5);
    const m2 = mul3(add3(P[cI], P[dI]), 0.5);
    const w = sub3(m2, m1);
    const wLen = len3(w);
    if (!Number.isFinite(wLen) || wLen <= TO3D_DEGENERATE_EPS * side) {
      return { ok: false, error: `第 ${i + 1} 组对棱中点重合，连线退化` };
    }
    const dotOpposite = dot3(d1, d2);
    const dotW1 = dot3(w, d1);
    const dotW2 = dot3(w, d2);
    const mid = mul3(add3(m1, m2), 0.5);

    perpCheck = Math.max(perpCheck, Math.abs(dotOpposite));
    connPerpCheck = Math.max(connPerpCheck, Math.abs(dotW1), Math.abs(dotW2));
    connLengthCheck = Math.max(connLengthCheck, Math.abs(wLen - expectedW));
    centroidCheck = Math.max(centroidCheck, dist3(mid, G));
    units.push(unit3(w));

    pairs.push({
      index: i,
      edges: [[aI, bI], [cI, dI]],
      d1, d2, m1, m2, w,
      length: wLen,
      dotOpposite,
      dotW1, dotW2,
      mid,
      midpointResidual: dist3(mid, G),
    });
  }

  // 三条对棱中点连线互相垂直
  let mutualCheck = 0;
  const mutualDots = [
    dot3(units[0], units[1]),
    dot3(units[0], units[2]),
    dot3(units[1], units[2]),
  ];
  for (const d of mutualDots) mutualCheck = Math.max(mutualCheck, Math.abs(d));

  const tol2 = TO3D_CHECK_EPS * side * side;
  const tol1 = TO3D_CHECK_EPS * side;
  if (perpCheck > tol2) return { ok: false, error: '对棱垂直守恒失败' };
  if (connPerpCheck > tol2) return { ok: false, error: '对棱中点连线未同时垂直于两棱' };
  if (connLengthCheck > tol1) return { ok: false, error: '对棱中点连线长度不等于 a/√2' };
  if (centroidCheck > tol1) return { ok: false, error: '三连线中点不共重心' };
  if (mutualCheck > TO3D_CHECK_EPS) return { ok: false, error: '三条对棱中点连线未互相垂直' };

  return {
    ok: true,
    P, G, center,
    a: side,
    requestedA: aRaw,
    edgeIdx, edgeLengths,
    pairs,
    units,
    expectedW,
    connectorLength: expectedW,
    mutualDots,
    regularCheck: r4(regularCheck),
    perpCheck: r4(perpCheck),
    connPerpCheck: r4(connPerpCheck),
    connLengthCheck: r4(connLengthCheck),
    centroidCheck: r4(centroidCheck),
    mutualCheck: r4(mutualCheck),
  };
}

/** 命令 → 标准作图图元集（纯函数） */
export function resolveTetrahedronOrtho3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'to3d' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const bounded = (raw, def, min, max, name) => {
    const v = raw === undefined ? def : num(raw);
    if (v === null || v < min || v > max) return { error: `${name} 需为 ${min}~${max}` };
    return { v };
  };
  const vertex = bounded(cmd.vertexSize, TO3D_VERTEX_SIZE_DEFAULT, TO3D_VERTEX_SIZE_MIN, TO3D_VERTEX_SIZE_MAX, 'vertexSize');
  if (vertex.error) return { ok: false, error: vertex.error };
  const mark = bounded(cmd.markRatio, TO3D_MARK_RATIO_DEFAULT, TO3D_MARK_RATIO_MIN, TO3D_MARK_RATIO_MAX, 'markRatio');
  if (mark.error) return { ok: false, error: mark.error };

  const boolFields = [
    'asEdges', 'asVertices', 'asVertexNames', 'asConnectors',
    'asMidpoints', 'asRightAngles', 'asReadouts', 'asPairColors',
  ];
  const boolDefaults = {
    asEdges: true, asVertices: true, asVertexNames: true,
    asConnectors: true, asMidpoints: true, asRightAngles: true,
    asReadouts: true, asPairColors: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  const geoFields = ['asEdges', 'asVertices', 'asConnectors'];
  if (!geoFields.some((f) => flags[f])) {
    return { ok: false, error: '几何开关 asEdges/asVertices/asConnectors 至少开一个' };
  }

  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['edgeColor', 'connectorColor', 'vertexColor', 'labelColor', 'markColor'];
  for (const k of colorFields) {
    if (cmd[k] !== undefined && !(typeof cmd[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(cmd[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  const edgeColor = color(cmd.edgeColor, DEFAULT_EDGE_COLOR);
  const connectorColor = color(cmd.connectorColor, DEFAULT_CONNECTOR_COLOR);
  const vertexColor = color(cmd.vertexColor, DEFAULT_VERTEX_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const markColor = color(cmd.markColor, DEFAULT_MARK_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  const geo = tetrahedronOrtho3DGeometry(cmd);
  if (!geo.ok) return { ok: false, error: geo.error };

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
  const mkPoint = (id, q, col, s) => ({
    id, type: 'point', text: '', color: col, opacity: lineOpacity,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: { s },
  });
  const mkLabel = (id, text, q) => ({
    id, type: 'label', text, color: labelColor, opacity: 1,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: {},
  });

  const items = [];
  const Pv = geo.P.map(r4Vec);
  const Gv = r4Vec(geo.G);
  const markSize = mark.v * geo.a;
  const pairColor = (i) => (flags.asPairColors ? TO3D_PAIR_COLORS[i] : connectorColor);

  // 六条棱
  if (flags.asEdges) {
    geo.edgeIdx.forEach(([aI, bI], i) => {
      items.push(mkLine(nextId(`${stem}_e${i}`), Pv[aI], Pv[bI], edgeColor));
    });
  }
  // 三组对棱中点连线（两条异面直线的公垂线段）
  if (flags.asConnectors) {
    geo.pairs.forEach((pr, i) => {
      items.push(mkLine(nextId(`${stem}_c${i}`), r4Vec(pr.m1), r4Vec(pr.m2), pairColor(i)));
    });
  }
  // 四个顶点 + 六个对棱中点 + 重心
  if (flags.asVertices) {
    Pv.forEach((q, i) => items.push(mkPoint(nextId(`${stem}_p${i}`), q, vertexColor, vertex.v)));
  }
  if (flags.asMidpoints) {
    geo.pairs.forEach((pr, i) => {
      items.push(mkPoint(nextId(`${stem}_m${i}a`), r4Vec(pr.m1), vertexColor, vertex.v * 0.7));
      items.push(mkPoint(nextId(`${stem}_m${i}b`), r4Vec(pr.m2), vertexColor, vertex.v * 0.7));
    });
    items.push(mkPoint(nextId(`${stem}_g`), Gv, markColor, vertex.v * 0.8));
  }
  // 六个直角标记：每个对棱中点处沿棱方向与连线方向各画一小段
  if (flags.asRightAngles) {
    geo.pairs.forEach((pr, i) => {
      const wUnit = geo.units[i];
      // 每条对棱各有一个中点，连线在该中点处与该棱垂直；共 3 组 × 2 处 = 6 个直角标记。
      const legs = [
        { mid: pr.m1, alongEdge: unit3(pr.d1), alongW: wUnit },
        { mid: pr.m2, alongEdge: unit3(pr.d2), alongW: mul3(wUnit, -1) },
      ];
      legs.forEach((leg, k) => {
        const base = r4Vec(leg.mid);
        const tipE = r4Vec(add3(leg.mid, mul3(leg.alongEdge, markSize)));
        const tipW = r4Vec(add3(leg.mid, mul3(leg.alongW, markSize)));
        items.push(mkLine(nextId(`${stem}_ra${i}_${k}e`), base, tipE, markColor));
        items.push(mkLine(nextId(`${stem}_ra${i}_${k}w`), base, tipW, markColor));
      });
    });
  }

  const lift = (q) => r4Vec(add3(q, [0, LABEL_LIFT, 0]));
  // 顶点名 P0..P3
  if (flags.asVertexNames) {
    Pv.forEach((q, i) => items.push(mkLabel(nextId(`${stem}_np${i}`), `P${i}`, lift(q))));
  }
  // 读数：每组对棱点积 + 连线长 + 总结论
  if (flags.asReadouts) {
    geo.pairs.forEach((pr, i) => {
      items.push(mkLabel(
        nextId(`${stem}_rd${i}`),
        `对棱${i + 1}: d₁·d₂=${r4(pr.dotOpposite)}⊥`,
        lift(r4Vec(pr.mid)),
      ));
    });
    items.push(mkLabel(
      nextId(`${stem}_rl`),
      `对棱中点连线=${r4(geo.connectorLength)}=a/√2（三条互相垂直）`,
      lift(Gv),
    ));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      points: Pv,
      centroid: Gv,
      a: r4(geo.a),
      requestedA: r4(geo.requestedA),
      edgeLengths: geo.edgeLengths.map(r4),
      pairs: geo.pairs.map((pr) => ({
        index: pr.index,
        edges: pr.edges,
        m1: r4Vec(pr.m1), m2: r4Vec(pr.m2),
        length: r4(pr.length),
        dotOpposite: r4(pr.dotOpposite),
        dotW1: r4(pr.dotW1), dotW2: r4(pr.dotW2),
        midpointResidual: r4(pr.midpointResidual),
      })),
      connectorLength: r4(geo.connectorLength),
      mutualDots: geo.mutualDots.map(r4),
      regularCheck: geo.regularCheck,
      perpCheck: geo.perpCheck,
      connPerpCheck: geo.connPerpCheck,
      connLengthCheck: geo.connLengthCheck,
      centroidCheck: geo.centroidCheck,
      mutualCheck: geo.mutualCheck,
      vertexSize: r4(vertex.v),
      markRatio: r4(mark.v),
      markSize: r4(markSize),
      edgeColor, connectorColor, vertexColor, labelColor, markColor,
      opacity: lineOpacity,
      ...flags,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
