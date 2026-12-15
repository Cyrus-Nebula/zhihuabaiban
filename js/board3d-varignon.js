import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体画板「空间四边形瓦里尼翁平行四边形（varignon3d）」纯函数语义层（2026-12-16 D82 增量）。
 *
 * 与 js/board3d-{inscribedtetra,dualpolyhedron,medialtetrahedron,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（空间四边形 ABCD · 四点不共面）：给定不共面的四点 A/B/C/D 依次连成
 * 空间四边形（异面四边形），取四边中点 E=(A+B)/2、F=(B+C)/2、G=(C+D)/2、H=(D+A)/2，
 * 则 EFGH 恒为平行四边形，且即便 ABCD 为异面四边形，E/F/G/H 仍共面。
 *
 * 守恒量（原子校验核心，记 AC=C−A、BD=D−B）：
 *   EF = AC/2、FG = BD/2、GH = −EF、HE = −FG（对边平行且相等、闭合环和为 0）；
 *   两条中点四边形对角线 EG、FH 互相平分于 O=(A+B+C+D)/4（即四点重心）；
 *   中点四边形周长 P = 2(|EF|+|FG|) = |AC| + |BD|（=空间四边形两条对角线长之和）；
 *   中点四边形面积 S = |EF×FG| = |AC×BD|/4 = ½·(|AC×BD|/2)
 *      （空间四边形向量面积取 (AC×BD)/2，其模为 |AC×BD|/2，故瓦里尼翁面积恰为其一半）；
 *   共面残差 (G−E)·n=(H−E)·n=0，其中 n=EF×FG；
 *   四点不共面 det(B−A,C−A,D−A)≠0（共面即退化为 2D 平面四边形，本 3D 分支原子拒绝）。
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：2D 的瓦里尼翁定理/中点四边形（ai/board-prompt.js 例87）属平面作图，
 * 本命令要求四点严格不共面并给出共面残差/向量面积等 3D 专属守恒；measure3d 只量点距，
 * centroid3d 只求点集重心，polyhedron3d 只画正多面体线框，relaton3d 判位置关系。
 * varignon3d 专补「空间/异面四边形四边中点连成平行四边形 / 中点平行四边形共面 /
 * 周长等于两对角线之和 / 面积是空间四边形向量面积一半」考点。
 */

/** 参数边界与默认 */
export const VARIGNON_VERTEX_SIZE_MIN = 0.01;
export const VARIGNON_VERTEX_SIZE_MAX = 1;
export const VARIGNON_VERTEX_SIZE_DEFAULT = 0.08;
export const VARIGNON_LABEL_LIFT_DEFAULT = 0.2;
/** 退化/校验容差 */
export const VARIGNON_DEGENERATE_EPS = 1e-9;
export const VARIGNON_CHECK_EPS = 1e-7;
/** 默认空间四边形 A(0,0,0) B(2,0,0) C(2,2,1) D(0,2,0)：四点不共面，AC=3、BD=2√2 */
export const VARIGNON_DEFAULT_POINTS = Object.freeze([
  Object.freeze([0, 0, 0]),
  Object.freeze([2, 0, 0]),
  Object.freeze([2, 2, 1]),
  Object.freeze([0, 2, 0]),
]);
/** 配色：空间四边形 / 中点平行四边形 / 对角线 / 中点对角线 / 顶点 / 标注 */
export const VARIGNON_COLORS = Object.freeze(['#94a3b8', '#e11d48', '#0ea5e9', '#7c3aed', '#f59e0b', '#222222']);

const DEFAULT_LABEL_COLOR = '#222222';

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len3 = (a) => Math.sqrt(dot3(a, a));
const dist3 = (a, b) => len3(sub3(a, b));
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** 混合积 det(u,v,w) */
const det3 = (u, v, w) => dot3(u, cross3(v, w));
const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const mid3 = (a, b) => mul3(add3(a, b), 0.5);

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseVarignonPoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/**
 * 纯几何解：空间四边形四边中点的瓦里尼翁平行四边形。
 * 返回 { ok, points[4], midpoints[4], center, diagAC, diagBD, AC, BD,
 *        perimeter, area, vectorArea, volume6, checks }。
 */
export function varignon3DGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const raw = c.points === undefined ? VARIGNON_DEFAULT_POINTS : c.points;
  if (!Array.isArray(raw) || raw.length !== 4) return { ok: false, error: 'points 需为 4 个三维点 [A,B,C,D]' };
  const pts = raw.map(parseVarignonPoint);
  if (pts.some((p) => p === null)) return { ok: false, error: 'points 含非法三维点' };
  const [A, B, C, D] = pts;

  const scale = Math.max(1, ...pts.flat().map(Math.abs));
  const tol = scale * VARIGNON_CHECK_EPS;
  const degenTol = scale * VARIGNON_DEGENERATE_EPS;

  // 顶点两两不重合
  const pairs = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
  for (const [i, j] of pairs) {
    if (dist3(pts[i], pts[j]) <= degenTol) return { ok: false, error: `顶点 ${i}/${j} 重合` };
  }

  // 四点严格不共面：det(B−A, C−A, D−A) ≠ 0（共面属 2D，本分支拒绝）
  const u = sub3(B, A);
  const v = sub3(C, A);
  const w = sub3(D, A);
  const volume6 = Math.abs(det3(u, v, w));
  if (volume6 <= degenTol * scale * scale) return { ok: false, error: '四点共面（属 2D 平面四边形，本 3D 分支拒绝）' };

  // 两条对角线 AC / BD
  const diagAC = sub3(C, A);
  const diagBD = sub3(D, B);
  const crossACBD = cross3(diagAC, diagBD);
  const crossLen = len3(crossACBD);
  if (crossLen <= degenTol * scale) return { ok: false, error: '两对角线平行，中点平行四边形退化' };

  // 四边中点
  const E = mid3(A, B);
  const F = mid3(B, C);
  const G = mid3(C, D);
  const H = mid3(D, A);
  const midpoints = [E, F, G, H];

  // 平行四边形四边向量：EF=AC/2、FG=BD/2、GH=−EF、HE=−FG
  const EF = sub3(F, E);
  const FG = sub3(G, F);
  const GH = sub3(H, G);
  const HE = sub3(E, H);
  const oppErr1 = len3(add3(EF, GH));   // EF + GH = 0 ⇔ EF = −GH（对边平行等长）
  const oppErr2 = len3(add3(FG, HE));   // FG + HE = 0 ⇔ FG = −HE
  const closureErr = len3(add3(add3(add3(EF, FG), GH), HE));
  const sideErr1 = Math.abs(len3(EF) - len3(diagAC) / 2);
  const sideErr2 = Math.abs(len3(FG) - len3(diagBD) / 2);

  // 两条中点对角线 EG / FH 互相平分于 O=四点重心
  const O1 = mid3(E, G);
  const O2 = mid3(F, H);
  const center = mul3(add3(add3(add3(A, B), C), D), 0.25);
  const centerErr = Math.max(dist3(O1, center), dist3(O2, center));

  // 中点四边形共面残差：(G−E)·n=(H−E)·n=0，n=EF×FG
  const n = cross3(EF, FG);
  const nLen = len3(n);
  const planeErr = nLen > 0
    ? Math.max(Math.abs(dot3(sub3(G, E), n)), Math.abs(dot3(sub3(H, E), n))) / nLen
    : Infinity;

  // 周长 P=2(|EF|+|FG|)=|AC|+|BD|；面积 S=|EF×FG|=|AC×BD|/4
  const AC = len3(diagAC);
  const BD = len3(diagBD);
  const perimeter = 2 * (len3(EF) + len3(FG));
  const periErr = Math.abs(perimeter - (AC + BD));
  const area = nLen;
  const vectorArea = crossLen / 2;
  const areaErr = Math.abs(area - crossLen / 4);

  if (oppErr1 > tol || oppErr2 > tol) return { ok: false, error: '对边非平行等长' };
  if (closureErr > tol) return { ok: false, error: '中点四边形未闭合' };
  if (sideErr1 > tol || sideErr2 > tol) return { ok: false, error: '边长非对角线之半' };
  if (centerErr > tol) return { ok: false, error: '两条中点对角线未互相平分于重心' };
  if (!Number.isFinite(planeErr) || planeErr > tol) return { ok: false, error: '四中点不共面' };
  if (periErr > tol) return { ok: false, error: '周长≠两对角线之和' };
  if (areaErr > tol * scale) return { ok: false, error: '面积≠|AC×BD|/4' };

  return {
    ok: true, points: pts, midpoints, center, diagAC, diagBD, AC, BD,
    perimeter, area, vectorArea, volume6,
    checks: { oppErr1, oppErr2, closureErr, sideErr1, sideErr2, centerErr, planeErr, periErr, areaErr },
  };
}

/** 由几何解生成画板图元：空间四边形 4 边 + 中点平行四边形 4 边 + 两条对角线
 *  + 两条中点对角线 + 顶点/中点小球 + 标注 + 读数。 */
export function resolveVarignon3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['quadColor', 'paraColor', 'diagColor', 'centerColor', 'vertexColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = varignon3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = c.vertexSize === undefined ? VARIGNON_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < VARIGNON_VERTEX_SIZE_MIN || vertexSize > VARIGNON_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${VARIGNON_VERTEX_SIZE_MIN}~${VARIGNON_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? VARIGNON_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asQuad', 'asParallelogram', 'asDiagonals', 'asCenterLines', 'asVertices', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asQuad: true, asParallelogram: true, asDiagonals: true, asCenterLines: false,
    asVertices: true, asLabels: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'vr3d' : c.id;
  if (!isId(prefix)) return { ok: false, error: 'id 非法' };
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

  const pal = VARIGNON_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const quadColor = color(c.quadColor !== undefined ? c.quadColor : colors[0], pal[0]);
  const paraColor = color(c.paraColor !== undefined ? c.paraColor : colors[1], pal[1]);
  const diagColor = color(c.diagColor !== undefined ? c.diagColor : colors[2], pal[2]);
  const centerColor = color(c.centerColor !== undefined ? c.centerColor : colors[3], pal[3]);
  const vertexColor = color(c.vertexColor !== undefined ? c.vertexColor : colors[4], pal[4]);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

  const mkLine = (id, p1, p2, col, opc) => ({
    id, type: 'line', text: '', color: col, opacity: opc === undefined ? lineOpacity : opc,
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
  const [A, B, C, D] = geo.points;
  const [E, F, G, H] = geo.midpoints;
  const liftZ = (q) => [q[0], q[1], q[2] + labelLift];

  // 空间四边形 4 边：AB / BC / CD / DA
  if (flags.asQuad) {
    const edges = [[A, B], [B, C], [C, D], [D, A]];
    edges.forEach(([p, q], i) => items.push(mkLine(nextId(`${stem}_qe${i}`), r4Vec(p), r4Vec(q), quadColor)));
  }

  // 中点平行四边形 4 边：EF / FG / GH / HE
  if (flags.asParallelogram) {
    const edges = [[E, F], [F, G], [G, H], [H, E]];
    edges.forEach(([p, q], i) => items.push(mkLine(nextId(`${stem}_pe${i}`), r4Vec(p), r4Vec(q), paraColor)));
  }

  // 两条对角线 AC / BD（异面四边形的对角线）
  if (flags.asDiagonals) {
    items.push(mkLine(nextId(`${stem}_dac`), r4Vec(A), r4Vec(C), diagColor, Math.min(lineOpacity, 0.7)));
    items.push(mkLine(nextId(`${stem}_dbd`), r4Vec(B), r4Vec(D), diagColor, Math.min(lineOpacity, 0.7)));
  }

  // 两条中点对角线 EG / FH，交于重心 O
  if (flags.asCenterLines) {
    items.push(mkLine(nextId(`${stem}_ceg`), r4Vec(E), r4Vec(G), centerColor, Math.min(lineOpacity, 0.8)));
    items.push(mkLine(nextId(`${stem}_cfh`), r4Vec(F), r4Vec(H), centerColor, Math.min(lineOpacity, 0.8)));
    items.push(mkPoint(nextId(`${stem}_co`), r4Vec(geo.center), centerColor, vertexSize * 1.2));
  }

  // 顶点小球：A/B/C/D 与原四边形同色，E/F/G/H 与平行四边形同色
  if (flags.asVertices) {
    [A, B, C, D].forEach((q, i) => items.push(mkPoint(nextId(`${stem}_v${i}`), r4Vec(q), vertexColor, vertexSize)));
    [E, F, G, H].forEach((q, i) => items.push(mkPoint(nextId(`${stem}_m${i}`), r4Vec(q), paraColor, vertexSize * 0.9)));
  }

  // 顶点/中点标注
  if (flags.asLabels) {
    const names = ['A', 'B', 'C', 'D'];
    const mNames = ['E', 'F', 'G', 'H'];
    [A, B, C, D].forEach((q, i) => items.push(mkLabel(nextId(`${stem}_l${i}`), names[i], r4Vec(liftZ(q)))));
    [E, F, G, H].forEach((q, i) => items.push(mkLabel(nextId(`${stem}_lm${i}`), mNames[i], r4Vec(liftZ(q)))));
  }

  // 读数标签：周长=两对角线之和、面积=空间四边形向量面积一半、四中点共面
  if (flags.asReadouts) {
    const anchor = r4Vec(liftZ(geo.center));
    const lift = (n) => r4Vec([geo.center[0], geo.center[1], geo.center[2] + labelLift * (1 + n)]);
    items.push(mkLabel(nextId(`${stem}_rbtitle`), `空间四边形瓦里尼翁平行四边形：E/F/G/H 为四边中点，恒为平行四边形且四点共面`, anchor));
    items.push(mkLabel(nextId(`${stem}_rbperi`), `周长 P=2(|EF|+|FG|)=|AC|+|BD|=${r4(geo.AC)}+${r4(geo.BD)}=${r4(geo.perimeter)}`, lift(1)));
    items.push(mkLabel(nextId(`${stem}_rbarea`), `面积 S=|AC×BD|/4=${r4(geo.area)}；空间四边形向量面积 |AC×BD|/2=${r4(geo.vectorArea)}；S=½·向量面积`, lift(2)));
    items.push(mkLabel(nextId(`${stem}_rbcenter`), `中点对角线 EG/FH 互相平分于重心 O=${r4Vec(geo.center).join(',')}；四点不共面 det=${r4(geo.volume6)}`, lift(3)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, points: geo.points.map(r4Vec), midpoints: geo.midpoints.map(r4Vec),
      center: r4Vec(geo.center), AC: r4(geo.AC), BD: r4(geo.BD),
      perimeter: r4(geo.perimeter), area: r4(geo.area), vectorArea: r4(geo.vectorArea), volume6: r4(geo.volume6),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([k, v]) => [k, r4(v)])),
      quadColor, paraColor, diagColor, centerColor, vertexColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift),
      flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
