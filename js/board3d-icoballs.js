import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「正二十面体三球切接关系（icoballs3d · D75）」纯函数语义层。
 *
 * 与 js/board3d-cubeballs.js / -tetraballs.js / -octaballs.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（正二十面体棱长 a，中心 O，黄金比 φ=(1+√5)/2）：
 *   顶点  V = O + (a/2)·(0,±1,±φ) / (±1,±φ,0) / (±φ,0,±1)   （12 个）
 *   棱    12 顶点中距离恰为 a 的点对                            （30 条）
 *   面    三条棱首尾相接的等边三角形                            （20 个）
 *   外接球  R = √(10+2√5)·a/4（球心到 12 顶点等距）
 *   棱切球  ρ = (1+√5)·a/4（到 30 棱中点等距、切 30 棱）
 *   内切球  r = √3(3+√5)·a/12（到 20 面心等距、切 20 面）
 *   三球同心于 O。核心关系 R² + 3r² = 4ρ²，等价于 R²−ρ² = 3(ρ²−r²)。
 *   拓扑：V=12、E=30、F=20，每顶点 5 棱 5 面。
 *
 * 守恒（任一失败整条零副作用拒绝）：
 *   12 顶点到 O 恒 R、30 棱中点到 O 恒 ρ 且垂直该棱、20 面心到 O 恒 r 且垂直该面；
 *   30 棱长恒 a、每顶点 5 棱 5 面、欧拉示性数 12−30+20=2；
 *   R²+3r²=4ρ²、r<ρ<R。
 *
 * 与既有命令区别：
 *   - cubeballs3d：正方体三球 √3:√2:1 且 R²=ρ²+r²；
 *   - tetraballs3d：正四面体三球 R=3r、ρ²=R·r；
 *   - octaballs3d：正八面体三球 R:ρ:r=√6:√3:√2、倒数平方 1:2:3；
 *   - solidmetrics3d：正多面体外接+内切双球验欧拉，不画棱切球与 R²+3r²=4ρ² 链；
 *   - sectionicosahedron3d：正二十面体截面，无三球。
 *   icoballs3d 专补「正二十面体外接球/棱切球/内切球三球同心」考点。
 */

/** 参数边界与默认 */
export const IB3D_LENGTH_MIN = 0.2;
export const IB3D_LENGTH_MAX = 20;
export const IB3D_LENGTH_DEFAULT = 2;
export const IB3D_SEGMENTS_MIN = 8;
export const IB3D_SEGMENTS_MAX = 64;
export const IB3D_SEGMENTS_DEFAULT = 24;
export const IB3D_VERTEX_SIZE_MIN = 0.01;
export const IB3D_VERTEX_SIZE_MAX = 1;
export const IB3D_VERTEX_SIZE_DEFAULT = 0.08;
/** 退化/守恒判定容差 */
export const IB3D_DEGENERATE_EPS = 1e-9;
export const IB3D_CHECK_EPS = 1e-7;
/** 黄金比与默认中心 */
export const IB3D_PHI = (1 + Math.sqrt(5)) / 2;
export const IB3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
/** 三球配色：外接球 / 棱切球 / 内切球 */
export const IB3D_BALL_COLORS = Object.freeze(['#e11d48', '#7c3aed', '#0891b2']);

const DEFAULT_EDGE_COLOR = '#4f6bed';
const DEFAULT_VERTEX_COLOR = '#222222';
const DEFAULT_LABEL_COLOR = '#222222';
const DEFAULT_RADIUS_COLOR = '#6b7280';
const LABEL_LIFT = 0.2;

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.sqrt(dot3(a, a));
const dist3 = (a, b) => len3(sub3(a, b));
const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseIB3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 正二十面体 12 顶点（标准坐标棱长 2，乘 a/2 得棱长 a） */
export function icosahedronVertices(a, center) {
  const s = a / 2;
  const phi = IB3D_PHI;
  const raw = [];
  for (const sy of [1, -1]) for (const sz of [1, -1]) raw.push([0, sy, sz * phi]);
  for (const sx of [1, -1]) for (const sy of [1, -1]) raw.push([sx, sy * phi, 0]);
  for (const sx of [1, -1]) for (const sz of [1, -1]) raw.push([sx * phi, 0, sz]);
  return raw.map((q) => add3(center, mul3(q, s)));
}

/** 由顶点集生成 30 条棱（距离恰为 a 的点对） */
export function icosahedronEdges(V, a, eps) {
  const tol = a * (eps === undefined ? IB3D_CHECK_EPS : eps) * 10;
  const edges = [];
  for (let i = 0; i < V.length; i++) {
    for (let j = i + 1; j < V.length; j++) {
      if (Math.abs(dist3(V[i], V[j]) - a) <= tol) edges.push([i, j]);
    }
  }
  return edges;
}

/** 由顶点集生成 20 个三角面（三边均恰为 a 的三元组） */
export function icosahedronFaces(V, a, eps) {
  const tol = a * (eps === undefined ? IB3D_CHECK_EPS : eps) * 10;
  const isEdge = (i, j) => Math.abs(dist3(V[i], V[j]) - a) <= tol;
  const faces = [];
  for (let i = 0; i < V.length; i++) {
    for (let j = i + 1; j < V.length; j++) {
      if (!isEdge(i, j)) continue;
      for (let k = j + 1; k < V.length; k++) {
        if (isEdge(i, k) && isEdge(j, k)) faces.push([i, j, k]);
      }
    }
  }
  return faces;
}

/**
 * 正二十面体三球几何解。
 * 返回 12 顶点、30 棱中点、20 面心、三个半径 R/ρ/r、守恒残差与拓扑计数。
 */
export function icoballs3DGeometry(cmd) {
  if (cmd === null || Array.isArray(cmd) || typeof cmd !== 'object') return { ok: false, error: '几何参数为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const aRaw = c.a === undefined ? IB3D_LENGTH_DEFAULT : num(c.a);
  if (aRaw === null || aRaw < IB3D_LENGTH_MIN || aRaw > IB3D_LENGTH_MAX) {
    return { ok: false, error: `a 需为 ${IB3D_LENGTH_MIN}~${IB3D_LENGTH_MAX}` };
  }
  const O = parseIB3Point(c.center === undefined ? IB3D_DEFAULT_CENTER : c.center);
  if (!O) return { ok: false, error: 'center 非法' };
  if (!(aRaw > IB3D_DEGENERATE_EPS)) return { ok: false, error: '棱长退化' };

  const V = icosahedronVertices(aRaw, O);
  const edges = icosahedronEdges(V, aRaw);
  const faces = icosahedronFaces(V, aRaw);
  if (edges.length !== 30 || faces.length !== 20) {
    return { ok: false, error: '正二十面体拓扑非 12 顶点/30 棱/20 面' };
  }
  const edgePoints = edges.map(([i, j]) => mul3(add3(V[i], V[j]), 0.5));
  const facePoints = faces.map((f) => mul3(add3(add3(V[f[0]], V[f[1]]), V[f[2]]), 1 / 3));

  const R = Math.sqrt(10 + 2 * Math.sqrt(5)) * aRaw / 4;
  const rho = IB3D_PHI * aRaw / 2;
  const r = Math.sqrt(3) * (3 + Math.sqrt(5)) * aRaw / 12;

  // 顶点到 O 恒 R
  let outerCheck = 0;
  for (const p of V) outerCheck = Math.max(outerCheck, Math.abs(dist3(p, O) - R));
  // 棱中点到 O 恒 ρ，且 O→棱中点 垂直该棱
  let edgeDistCheck = 0, edgePerpCheck = 0, edgeLenCheck = 0;
  edges.forEach(([i, j], k) => {
    edgeDistCheck = Math.max(edgeDistCheck, Math.abs(dist3(edgePoints[k], O) - rho));
    const edgeDir = sub3(V[j], V[i]);
    edgeLenCheck = Math.max(edgeLenCheck, Math.abs(len3(edgeDir) - aRaw));
    edgePerpCheck = Math.max(edgePerpCheck, Math.abs(dot3(sub3(edgePoints[k], O), edgeDir)) / (len3(edgeDir) || 1));
  });
  // 面心到 O 恒 r，且 O→面心 垂直该面（与面内两棱均垂直）
  let faceDistCheck = 0, facePerpCheck = 0;
  faces.forEach((f, k) => {
    faceDistCheck = Math.max(faceDistCheck, Math.abs(dist3(facePoints[k], O) - r));
    const of = sub3(facePoints[k], O);
    for (const [i, j] of [[f[0], f[1]], [f[0], f[2]]]) {
      const e = sub3(V[j], V[i]);
      facePerpCheck = Math.max(facePerpCheck, Math.abs(dot3(of, e)) / (len3(e) || 1));
    }
  });
  // 每顶点 5 棱 5 面、欧拉示性数 2
  let topoCheck = 0;
  for (let i = 0; i < V.length; i++) {
    const ed = edges.filter((e) => e[0] === i || e[1] === i).length;
    const fc = faces.filter((f) => f.indexOf(i) >= 0).length;
    topoCheck = Math.max(topoCheck, Math.abs(ed - 5), Math.abs(fc - 5));
  }
  const euler = V.length - edges.length + faces.length;

  // 三球半径链：R²+3r²=4ρ²、r<ρ<R
  const quadCheck = Math.abs(R * R + 3 * r * r - 4 * rho * rho);
  const ratioCheck = Math.max(
    Math.abs((R * R - rho * rho) / ((rho * rho - r * r) || 1) - 3),
  );
  const orderOk = r < rho && rho < R;

  const tol = aRaw * IB3D_CHECK_EPS;
  if (outerCheck > tol || edgeDistCheck > tol || faceDistCheck > tol || edgeLenCheck > tol) {
    return { ok: false, error: '三球半径与顶点/棱中点/面心距离或棱长不一致' };
  }
  if (edgePerpCheck > tol || facePerpCheck > tol) {
    return { ok: false, error: '切点半径未垂直对应棱/面' };
  }
  if (topoCheck > 0 || euler !== 2) {
    return { ok: false, error: '拓扑非每顶点 5 棱 5 面或欧拉示性数非 2' };
  }
  if (quadCheck > tol || ratioCheck > IB3D_CHECK_EPS || !orderOk) {
    return { ok: false, error: '三球半径链 R²+3r²=4ρ² 或 r<ρ<R 不成立' };
  }

  return {
    ok: true, a: aRaw, center: O,
    vertices: V, edges, edgePoints, faces, facePoints,
    R, rho, r,
    checks: {
      outerCheck, edgeDistCheck, edgePerpCheck, edgeLenCheck,
      faceDistCheck, facePerpCheck, topoCheck, quadCheck, ratioCheck,
    },
  };
}

/**
 * 由几何解生成画板图元：正二十面体 30 棱 + 三球各三正交大圆线框
 * + 顶点/棱中点/面心/球心小球 + 三条半径指示线 + R/ρ/r 读数。
 */
export function resolveIcoballs3D(cmd, state) {
  if (cmd === null || Array.isArray(cmd) || typeof cmd !== 'object') return { ok: false, error: '命令为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const segRaw = c.segments === undefined ? IB3D_SEGMENTS_DEFAULT : num(c.segments);
  if (segRaw === null || segRaw < IB3D_SEGMENTS_MIN || segRaw > IB3D_SEGMENTS_MAX || !Number.isInteger(segRaw)) {
    return { ok: false, error: `segments 需为 ${IB3D_SEGMENTS_MIN}~${IB3D_SEGMENTS_MAX} 的整数` };
  }
  const vSize = c.vertexSize === undefined ? IB3D_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vSize === null || vSize < IB3D_VERTEX_SIZE_MIN || vSize > IB3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${IB3D_VERTEX_SIZE_MIN}~${IB3D_VERTEX_SIZE_MAX}` };
  }

  const boolFields = ['asIcosahedron', 'asBalls', 'asVertices', 'asEdgePoints', 'asFaceCenters', 'asRadii', 'asReadouts'];
  const boolDefaults = {
    asIcosahedron: true, asBalls: true, asVertices: true, asEdgePoints: true,
    asFaceCenters: true, asRadii: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = c[f] === undefined ? boolDefaults[f] : c[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!flags.asIcosahedron && !flags.asBalls) {
    return { ok: false, error: '几何开关 asIcosahedron/asBalls 至少开一个' };
  }

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['edgeColor', 'vertexColor', 'radiusColor', 'labelColor'];
  for (const k of colorFields) {
    if (c[k] !== undefined && !(typeof c[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  let ballColors = IB3D_BALL_COLORS.slice();
  if (c.ballColors !== undefined) {
    if (!Array.isArray(c.ballColors) || c.ballColors.length !== 3 ||
        !c.ballColors.every((x) => typeof x === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(x.trim()))) {
      return { ok: false, error: 'ballColors 需为三个合法颜色' };
    }
    ballColors = c.ballColors.map((x) => x.trim());
  }
  const edgeColor = color(c.edgeColor, DEFAULT_EDGE_COLOR);
  const vertexColor = color(c.vertexColor, DEFAULT_VERTEX_COLOR);
  const radiusColor = color(c.radiusColor, DEFAULT_RADIUS_COLOR);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

  const geo = icoballs3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const prefix = c.id === undefined ? 'ib3d' : c.id;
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
  const Ov = r4Vec(geo.center);
  const Ev = geo.edgePoints.map(r4Vec);
  const Fv = geo.facePoints.map(r4Vec);

  // 正二十面体 30 棱
  if (flags.asIcosahedron) {
    geo.edges.forEach(([i, j], k) => {
      items.push(mkLine(nextIdRaw(`${stem}_e${k}`), Vv[i], Vv[j], edgeColor));
    });
  }

  // 三球各三个正交大圆：以 O 为心，半径 R/ρ/r，平面取 xy/xz/yz。
  if (flags.asBalls) {
    const radiusList = [geo.R, geo.rho, geo.r];
    radiusList.forEach((rad, bi) => {
      const col = ballColors[bi];
      const circle = (pa, pb) => {
        const pts = [];
        for (let i = 0; i < segRaw; i++) {
          const th = (2 * Math.PI * i) / segRaw;
          pts.push(r4Vec(add3(geo.center, [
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
          items.push(mkLine(nextIdRaw(`${stem}_b${bi}_${ri}_${i}`), ring[i], ring[(i + 1) % segRaw], col));
        }
      });
    });
  }

  // 顶点 / 棱中点 / 面心 / 球心小球
  if (flags.asVertices) {
    Vv.forEach((q, i) => items.push(mkPoint(nextIdRaw(`${stem}_v${i}`), q, vertexColor, vSize)));
  }
  if (flags.asEdgePoints) {
    Ev.forEach((q, i) => items.push(mkPoint(nextIdRaw(`${stem}_ep${i}`), q, ballColors[1], vSize * 0.7)));
  }
  if (flags.asFaceCenters) {
    Fv.forEach((q, i) => items.push(mkPoint(nextIdRaw(`${stem}_fc${i}`), q, ballColors[2], vSize * 0.7)));
  }
  items.push(mkPoint(nextIdRaw(`${stem}_o`), Ov, radiusColor, vSize * 0.9));

  // 三条半径指示线：O→顶点(R)、O→棱中点(ρ)、O→面心(r)
  if (flags.asRadii) {
    items.push(mkLine(nextIdRaw(`${stem}_radR`), Ov, Vv[0], ballColors[0]));
    items.push(mkLine(nextIdRaw(`${stem}_radP`), Ov, Ev[0], ballColors[1]));
    items.push(mkLine(nextIdRaw(`${stem}_radRr`), Ov, Fv[0], ballColors[2]));
  }

  // 读数：R / ρ / r 与三球关系
  if (flags.asReadouts) {
    const lift = (q) => r4Vec(add3(q, [0, LABEL_LIFT, 0]));
    items.push(mkLabel(nextIdRaw(`${stem}_lbR`), `外接球 R=√(10+2√5)a/4=${r4(geo.R)}`, lift(Vv[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbP`), `棱切球 ρ=(1+√5)a/4=${r4(geo.rho)}`, lift(Ev[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbr`), `内切球 r=√3(3+√5)a/12=${r4(geo.r)}`, lift(Fv[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbrel`), `R²+3r²=4ρ²，R²−ρ²=3(ρ²−r²)`, lift(Ov)));
  }

  const ch = geo.checks;
  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      a: r4(geo.a), center: r4Vec(geo.center),
      vertices: Vv, edges: geo.edges, edgePoints: Ev, faces: geo.faces, faceCenters: Fv,
      R: r4(geo.R), rho: r4(geo.rho), r: r4(geo.r),
      R2: r4(geo.R * geo.R), rho2: r4(geo.rho * geo.rho), r2: r4(geo.r * geo.r),
      quadResidual: r4(ch.quadCheck), ratioResidual: r4(ch.ratioCheck),
      outerCheck: r4(ch.outerCheck), edgeDistCheck: r4(ch.edgeDistCheck),
      edgePerpCheck: r4(ch.edgePerpCheck), edgeLenCheck: r4(ch.edgeLenCheck),
      faceDistCheck: r4(ch.faceDistCheck), facePerpCheck: r4(ch.facePerpCheck),
      topoCheck: r4(ch.topoCheck),
      vertexCount: Vv.length, edgeCount: geo.edges.length, faceCount: geo.faces.length,
      segments: segRaw, vertexSize: r4(vSize),
      edgeColor, ballColors, vertexColor, radiusColor, labelColor, opacity: lineOpacity,
      ...flags,
      greatCircleCount: flags.asBalls ? 9 : 0,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
