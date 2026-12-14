import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「正十二面体三球切接关系（dodecaballs3d · D76）」纯函数语义层。
 *
 * 与 js/board3d-cubeballs.js / -tetraballs.js / -octaballs.js / -icoballs.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（正十二面体棱长 a，中心 O，黄金比 φ=(1+√5)/2）：
 *   顶点  V = O + s·(±1,±1,±1) / (0,±1/φ,±φ) / (±1/φ,±φ,0) / (±φ,0,±1) （20 个）
 *         其中 s = a/(√5−1) = aφ/2（标准坐标棱长 √5−1、外接球半径 √3）
 *   棱    距离恰为 a 的顶点对                                            （30 条）
 *   面    每顶点 3 邻居，任取两邻居三点定平面、平面上恰 5 顶点成五边形面   （12 个）
 *   外接球  R = √3(1+√5)·a/4（到 20 顶点等距）
 *   棱切球  ρ = (3+√5)·a/4   （到 30 棱中点等距、切 30 棱）
 *   内切球  r = √(250+110√5)·a/20（到 12 面心等距、切 12 面）
 *   三球同心于 O。核心关系 R²+15r²=12ρ²；等价 R²−ρ²=a²/4。
 *   表面积 S=3√(25+10√5)a²、体积 V=(15+7√5)a³/4=S·r/3。
 *   拓扑：V=20、E=30、F=12，每顶点 3 棱 3 面、每面 5 顶点，欧拉示性数 2。
 *
 * 守恒（任一失败整条零副作用拒绝）：
 *   20 顶点到 O 恒 R、30 棱中点到 O 恒 ρ 且垂直该棱、12 面心到 O 恒 r 且垂直该面；
 *   30 棱长恒 a、每顶点 3 棱 3 面、每面 5 顶点、欧拉 12−30+20=2；
 *   R²+15r²=12ρ²、V=S·r/3、r<ρ<R。
 *
 * 与既有命令区别：
 *   - cubeballs3d：正方体三球 √3:√2:1 且 R²=ρ²+r²；
 *   - tetraballs3d：正四面体三球 R=3r、ρ²=R·r；
 *   - octaballs3d：正八面体三球 R:ρ:r=√6:√3:√2、倒数平方 1:2:3；
 *   - icoballs3d：正二十面体三球 R²+3r²=4ρ²（对偶体，12 顶点 20 面）；
 *   - solidmetrics3d：正多面体外接+内切双球验欧拉，不画棱切球与 R²+15r²=12ρ² 链；
 *   - sectiondodecahedron3d：正十二面体截面，无三球。
 *   dodecaballs3d 专补「正十二面体外接球/棱切球/内切球三球同心」考点，
 *   与 icoballs3d 合起来补全五大柏拉图立体的三球切接系列。
 */

/** 参数边界与默认 */
export const DB3D_LENGTH_MIN = 0.2;
export const DB3D_LENGTH_MAX = 20;
export const DB3D_LENGTH_DEFAULT = 2;
export const DB3D_SEGMENTS_MIN = 8;
export const DB3D_SEGMENTS_MAX = 64;
export const DB3D_SEGMENTS_DEFAULT = 24;
export const DB3D_VERTEX_SIZE_MIN = 0.01;
export const DB3D_VERTEX_SIZE_MAX = 1;
export const DB3D_VERTEX_SIZE_DEFAULT = 0.08;
/** 退化/守恒判定容差 */
export const DB3D_DEGENERATE_EPS = 1e-9;
export const DB3D_CHECK_EPS = 1e-7;
/** 黄金比与默认中心 */
export const DB3D_PHI = (1 + Math.sqrt(5)) / 2;
export const DB3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
/** 三球配色：外接球 / 棱切球 / 内切球 */
export const DB3D_BALL_COLORS = Object.freeze(['#e11d48', '#7c3aed', '#0891b2']);

const DEFAULT_EDGE_COLOR = '#4f6bed';
const DEFAULT_VERTEX_COLOR = '#222222';
const DEFAULT_LABEL_COLOR = '#222222';
const DEFAULT_RADIUS_COLOR = '#6b7280';
const LABEL_LIFT = 0.2;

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
const dist3 = (a, b) => len3(sub3(a, b));
const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseDB3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 正十二面体 20 顶点（标准坐标棱长 √5−1，乘 s=a(√5−1)⁻¹ 得棱长 a） */
export function dodecahedronVertices(a, center) {
  const s = a / (Math.sqrt(5) - 1);
  const inv = 1 / DB3D_PHI;
  const phi = DB3D_PHI;
  const raw = [];
  for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) raw.push([sx, sy, sz]);
  for (const sy of [1, -1]) for (const sz of [1, -1]) raw.push([0, sy * inv, sz * phi]);
  for (const sx of [1, -1]) for (const sy of [1, -1]) raw.push([sx * inv, sy * phi, 0]);
  for (const sx of [1, -1]) for (const sz of [1, -1]) raw.push([sx * phi, 0, sz * inv]);
  return raw.map((q) => add3(center, mul3(q, s)));
}

/** 由顶点集生成 30 条棱（距离恰为 a 的点对） */
export function dodecahedronEdges(V, a, eps) {
  const tol = a * (eps === undefined ? DB3D_CHECK_EPS : eps) * 10;
  const edges = [];
  for (let i = 0; i < V.length; i++) {
    for (let j = i + 1; j < V.length; j++) {
      if (Math.abs(dist3(V[i], V[j]) - a) <= tol) edges.push([i, j]);
    }
  }
  return edges;
}

/** 由顶点集生成 12 个五边形面（三点定平面 + 平面上恰 5 顶点聚类去重） */
export function dodecahedronFaces(V, a, eps) {
  const tol = a * (eps === undefined ? DB3D_CHECK_EPS : eps) * 10;
  const isEdge = (i, j) => Math.abs(dist3(V[i], V[j]) - a) <= tol;
  const nbr = V.map((_, i) => {
    const r = [];
    for (let j = 0; j < V.length; j++) if (j !== i && isEdge(i, j)) r.push(j);
    return r;
  });
  const faces = [];
  const seen = new Set();
  for (let i = 0; i < V.length; i++) {
    for (let x = 0; x < nbr[i].length; x++) {
      for (let y = x + 1; y < nbr[i].length; y++) {
        const j = nbr[i][x], k = nbr[i][y];
        const n = cross3(sub3(V[j], V[i]), sub3(V[k], V[i]));
        const nl = len3(n);
        if (nl <= a * DB3D_DEGENERATE_EPS) continue;
        const nn = mul3(n, 1 / nl);
        const d = dot3(nn, V[i]);
        const on = [];
        V.forEach((p, idx) => { if (Math.abs(dot3(nn, p) - d) <= tol) on.push(idx); });
        if (on.length !== 5) continue;
        const key = on.slice().sort((p, q) => p - q).join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        faces.push(on);
      }
    }
  }
  return faces;
}

/**
 * 正十二面体三球几何解。
 * 返回 20 顶点、30 棱中点、12 面心、三个半径 R/ρ/r、守恒残差与拓扑计数。
 */
export function dodecaballs3DGeometry(cmd) {
  if (cmd === null || Array.isArray(cmd) || typeof cmd !== 'object') return { ok: false, error: '几何参数为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const aRaw = c.a === undefined ? DB3D_LENGTH_DEFAULT : num(c.a);
  if (aRaw === null || aRaw < DB3D_LENGTH_MIN || aRaw > DB3D_LENGTH_MAX) {
    return { ok: false, error: `a 需为 ${DB3D_LENGTH_MIN}~${DB3D_LENGTH_MAX}` };
  }
  const O = parseDB3Point(c.center === undefined ? DB3D_DEFAULT_CENTER : c.center);
  if (!O) return { ok: false, error: 'center 非法' };
  if (!(aRaw > DB3D_DEGENERATE_EPS)) return { ok: false, error: '棱长退化' };

  const V = dodecahedronVertices(aRaw, O);
  const edges = dodecahedronEdges(V, aRaw);
  const faces = dodecahedronFaces(V, aRaw);
  if (V.length !== 20 || edges.length !== 30 || faces.length !== 12) {
    return { ok: false, error: '正十二面体拓扑非 20 顶点/30 棱/12 面' };
  }
  const edgePoints = edges.map(([i, j]) => mul3(add3(V[i], V[j]), 0.5));
  const facePoints = faces.map((f) => mul3(f.reduce((acc, i) => add3(acc, V[i]), [0, 0, 0]), 1 / 5));

  const R = Math.sqrt(3) * (1 + Math.sqrt(5)) * aRaw / 4;
  const rho = (3 + Math.sqrt(5)) * aRaw / 4;
  const r = Math.sqrt(250 + 110 * Math.sqrt(5)) * aRaw / 20;
  const S = 3 * Math.sqrt(25 + 10 * Math.sqrt(5)) * aRaw * aRaw;
  const vol = (15 + 7 * Math.sqrt(5)) * aRaw * aRaw * aRaw / 4;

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
  let faceDistCheck = 0, facePerpCheck = 0, faceVertexCheck = 0;
  faces.forEach((f, k) => {
    faceDistCheck = Math.max(faceDistCheck, Math.abs(dist3(facePoints[k], O) - r));
    if (f.length !== 5) faceVertexCheck = Math.max(faceVertexCheck, 1);
    const of = sub3(facePoints[k], O);
    for (const [i, j] of [[f[0], f[1]], [f[0], f[2]]]) {
      const e = sub3(V[j], V[i]);
      facePerpCheck = Math.max(facePerpCheck, Math.abs(dot3(of, e)) / (len3(e) || 1));
    }
  });
  // 每顶点 3 棱 3 面、欧拉示性数 2
  let topoCheck = 0;
  for (let i = 0; i < V.length; i++) {
    const ed = edges.filter((e) => e[0] === i || e[1] === i).length;
    const fc = faces.filter((f) => f.indexOf(i) >= 0).length;
    topoCheck = Math.max(topoCheck, Math.abs(ed - 3), Math.abs(fc - 3));
  }
  const euler = V.length - edges.length + faces.length;

  // 三球半径链：R²+15r²=12ρ²、R²−ρ²=a²/4、V=S·r/3、r<ρ<R
  const quadCheck = Math.abs(R * R + 15 * r * r - 12 * rho * rho);
  const diffCheck = Math.abs((R * R - rho * rho) - aRaw * aRaw / 4);
  const volumeCheck = Math.abs(vol - S * r / 3);
  const orderOk = r < rho && rho < R;

  const tol = aRaw * DB3D_CHECK_EPS;
  if (outerCheck > tol || edgeDistCheck > tol || faceDistCheck > tol || edgeLenCheck > tol || faceVertexCheck > 0) {
    return { ok: false, error: '三球半径与顶点/棱中点/面心距离或棱长不一致' };
  }
  if (edgePerpCheck > tol || facePerpCheck > tol) {
    return { ok: false, error: '切点半径未垂直对应棱/面' };
  }
  if (topoCheck > 0 || euler !== 2) {
    return { ok: false, error: '拓扑非每顶点 3 棱 3 面或欧拉示性数非 2' };
  }
  if (quadCheck > tol || diffCheck > tol || volumeCheck > tol || !orderOk) {
    return { ok: false, error: 'R²+15r²=12ρ²、R²−ρ²=a²/4、V=S·r/3 或 r<ρ<R 不成立' };
  }

  return {
    ok: true, a: aRaw, center: O,
    vertices: V, edges, edgePoints, faces, facePoints,
    R, rho, r, S, vol,
    checks: {
      outerCheck, edgeDistCheck, edgePerpCheck, edgeLenCheck,
      faceDistCheck, facePerpCheck, faceVertexCheck, topoCheck,
      quadCheck, diffCheck, volumeCheck,
    },
  };
}

/**
 * 由几何解生成画板图元：正十二面体 30 棱 + 三球各三正交大圆线框
 * + 顶点/棱中点/面心/球心小球 + 三条半径指示线 + R/ρ/r 读数。
 */
export function resolveDodecaballs3D(cmd, state) {
  if (cmd === null || Array.isArray(cmd) || typeof cmd !== 'object') return { ok: false, error: '命令为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const segRaw = c.segments === undefined ? DB3D_SEGMENTS_DEFAULT : num(c.segments);
  if (segRaw === null || segRaw < DB3D_SEGMENTS_MIN || segRaw > DB3D_SEGMENTS_MAX || !Number.isInteger(segRaw)) {
    return { ok: false, error: `segments 需为 ${DB3D_SEGMENTS_MIN}~${DB3D_SEGMENTS_MAX} 的整数` };
  }
  const vSize = c.vertexSize === undefined ? DB3D_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vSize === null || vSize < DB3D_VERTEX_SIZE_MIN || vSize > DB3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${DB3D_VERTEX_SIZE_MIN}~${DB3D_VERTEX_SIZE_MAX}` };
  }

  const boolFields = ['asDodecahedron', 'asBalls', 'asVertices', 'asEdgePoints', 'asFaceCenters', 'asRadii', 'asReadouts'];
  const boolDefaults = {
    asDodecahedron: true, asBalls: true, asVertices: true, asEdgePoints: true,
    asFaceCenters: true, asRadii: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = c[f] === undefined ? boolDefaults[f] : c[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!flags.asDodecahedron && !flags.asBalls) {
    return { ok: false, error: '几何开关 asDodecahedron/asBalls 至少开一个' };
  }

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['edgeColor', 'vertexColor', 'radiusColor', 'labelColor'];
  for (const k of colorFields) {
    if (c[k] !== undefined && !(typeof c[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  let ballColors = DB3D_BALL_COLORS.slice();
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

  const geo = dodecaballs3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const prefix = c.id === undefined ? 'db3d' : c.id;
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

  // 正十二面体 30 棱
  if (flags.asDodecahedron) {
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

  // 读数：R / ρ / r 与三球关系、表面积体积
  if (flags.asReadouts) {
    const lift = (q) => r4Vec(add3(q, [0, LABEL_LIFT, 0]));
    items.push(mkLabel(nextIdRaw(`${stem}_lbR`), `外接球 R=√3(1+√5)a/4=${r4(geo.R)}`, lift(Vv[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbP`), `棱切球 ρ=(3+√5)a/4=${r4(geo.rho)}`, lift(Ev[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbr`), `内切球 r=√(250+110√5)a/20=${r4(geo.r)}`, lift(Fv[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbrel`), `R²+15r²=12ρ²，V=S·r/3`, lift(Ov)));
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
      surfaceArea: r4(geo.S), volume: r4(geo.vol),
      quadResidual: r4(ch.quadCheck), diffResidual: r4(ch.diffCheck), volumeResidual: r4(ch.volumeCheck),
      outerCheck: r4(ch.outerCheck), edgeDistCheck: r4(ch.edgeDistCheck),
      edgePerpCheck: r4(ch.edgePerpCheck), edgeLenCheck: r4(ch.edgeLenCheck),
      faceDistCheck: r4(ch.faceDistCheck), facePerpCheck: r4(ch.facePerpCheck),
      faceVertexCheck: ch.faceVertexCheck, topoCheck: r4(ch.topoCheck),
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
