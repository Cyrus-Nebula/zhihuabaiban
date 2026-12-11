import { COORD_LIMIT, num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「任意四面体体积 · 标量三重积/混合积（tetrahedronvolume3d · D67）」纯函数语义层。
 *
 * 与 js/board3d-threeperp.js / -deguatetrahedron.js / -centroid.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，是纯函数，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（四面体由四个顶点 P0..P3 确定）：
 *   令 u=P1−P0, v=P2−P0, w=P3−P0，混合积 det = u·(v×w) = det[u;v;w]，
 *   有向体积 Vₛ = det/6，体积 V = |det|/6；平行六面体体积 = |det| = 6V。
 *   - 双算：展开式 det' = u₀(v₁w₂−v₂w₁) − u₁(v₀w₂−v₂w₀) + u₂(v₀w₁−v₁w₀)，要求 det=det'；
 *   - 置换：交换任意两向量 det 反号、|det| 不变（本层校验 u↔v：det(v,u,w)=−det）；
 *   - 面高：面 i（与顶点 Pi 相对）面积 Sᵢ=½|nᵢ|、高 hᵢ=|（Pi−面内一点）·nᵢ|/|nᵢ|，恒有 Sᵢ·hᵢ=3V；
 *   - 平移/缩放/置换不变：整体平移体积不变、坐标×k 体积×|k|³、Swap 两点体积不变。
 *
 * 与既有命令区别：
 *   - deguatetrahedron3d 只处理三直角四面体（de Gua 空间勾股、直角棱长模式）；
 *   - centroid3d 只求重心/中线并按 V/4 核子四面体，不画混合积体积读数；
 *   - solidmetrics3d 只量正多面体、pyramid3d 只作一般棱锥；
 *   - tetrahedronvolume3d 专解「任意四面体由顶点求体积」，标量三重积双算 + 四面 Sᵢhᵢ=3V 逐项原子校验。
 */

/** 顶点小球半径 */
export const TV3D_VERTEX_SIZE_MIN = 0.01;
export const TV3D_VERTEX_SIZE_MAX = 1;
export const TV3D_VERTEX_SIZE_DEFAULT = 0.1;
/** 退化/守恒判定容差 */
export const TV3D_DEGENERATE_EPS = 1e-9;
export const TV3D_CHECK_EPS = 1e-7;
/** 默认直角单位四面体：体积 1/6、混合积 1 */
export const TV3D_DEFAULT_P0 = Object.freeze([0, 0, 0]);
export const TV3D_DEFAULT_P1 = Object.freeze([1, 0, 0]);
export const TV3D_DEFAULT_P2 = Object.freeze([0, 1, 0]);
export const TV3D_DEFAULT_P3 = Object.freeze([0, 0, 1]);

const DEFAULT_EDGE_COLOR = '#4f6bed';
const DEFAULT_VERTEX_COLOR = '#222222';
const DEFAULT_LABEL_COLOR = '#222222';
const LABEL_LIFT = 0.3;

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
export function parseTVPoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/**
 * 四面体体积几何解。
 * 返回四点、三条棱向量、混合积 det（双算）、体积、四面的面积/高与守恒残差。
 */
export function tetrahedronVolume3DGeometry(cmd) {
  if (cmd === null || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  // 支持 points:[p0,p1,p2,p3] 或逐个 p0/p1/p2/p3。
  if (Array.isArray(c.points) && c.points.length !== 4) return { ok: false, error: 'points 需为四个顶点' };
  const raw = Array.isArray(c.points)
    ? c.points
    : [c.p0, c.p1, c.p2, c.p3];
  const defs = [TV3D_DEFAULT_P0, TV3D_DEFAULT_P1, TV3D_DEFAULT_P2, TV3D_DEFAULT_P3];
  const P = [];
  for (let i = 0; i < 4; i++) {
    const pt = parseTVPoint(raw[i] === undefined ? defs[i] : raw[i]);
    if (!pt) return { ok: false, error: `p${i} 非法` };
    P.push(pt);
  }

  // 三条自 P0 出发的棱向量
  const u = sub3(P[1], P[0]);
  const v = sub3(P[2], P[0]);
  const w = sub3(P[3], P[0]);
  const scale = Math.max(1, len3(u), len3(v), len3(w));

  // 混合积双算：叉积点积 vs 行列式展开式
  const cx = cross3(u, v);
  const det = dot3(cx, w);
  const detExpand =
    u[0] * (v[1] * w[2] - v[2] * w[1]) -
    u[1] * (v[0] * w[2] - v[2] * w[0]) +
    u[2] * (v[0] * w[1] - v[1] * w[0]);
  const detCheck = det - detExpand; // 应 ≈ 0

  // 共面退化：混合积为 0 → 四点共面，不能构成四面体
  if (!Number.isFinite(det) || Math.abs(det) <= TV3D_DEGENERATE_EPS * scale * scale * scale) {
    return { ok: false, error: '四点共面或接近共面，无法构成四面体' };
  }
  if (Math.abs(detCheck) > TV3D_CHECK_EPS * scale * scale * scale) {
    return { ok: false, error: '混合积双算不一致' };
  }

  // 置换校验：交换 u↔v 后 det 反号、|det| 不变
  const detSwap = dot3(cross3(v, u), w);
  const permutationCheck = detSwap + det; // 应 ≈ 0

  const volume = Math.abs(det) / 6;
  const signedVolume = det / 6;

  // 四个面（面 i 与顶点 Pi 相对）：面积 Sᵢ、高 hᵢ，恒有 Sᵢ·hᵢ = 3V
  const faceIndex = [
    [1, 2, 3], // 面 0：对 P0
    [0, 2, 3], // 面 1：对 P1
    [0, 1, 3], // 面 2：对 P2
    [0, 1, 2], // 面 3：对 P3
  ];
  const faces = [];
  let areaHeightCheck = 0;
  for (let i = 0; i < 4; i++) {
    const [a, b, cc] = faceIndex[i];
    const n = cross3(sub3(P[b], P[a]), sub3(P[cc], P[a]));
    const nLen = len3(n);
    if (!Number.isFinite(nLen) || nLen <= TV3D_DEGENERATE_EPS * scale * scale) {
      return { ok: false, error: `面 ${i} 退化` };
    }
    const area = nLen / 2;
    const height = Math.abs(dot3(sub3(P[i], P[a]), n)) / nLen;
    const residual = area * height - 3 * volume; // 应 ≈ 0
    areaHeightCheck = Math.max(areaHeightCheck, Math.abs(residual));
    faces.push({
      index: i,
      opposite: i,
      vertices: [a, b, cc],
      normal: mul3(n, 1 / nLen),
      area,
      height,
      centroid: mul3(add3(add3(P[a], P[b]), P[cc]), 1 / 3),
    });
  }
  if (areaHeightCheck > TV3D_CHECK_EPS * scale * scale * scale) {
    return { ok: false, error: '四面 Sᵢ·hᵢ=3V 守恒校验失败' };
  }
  if (Math.abs(permutationCheck) > TV3D_CHECK_EPS * scale * scale * scale) {
    return { ok: false, error: '置换变号校验失败' };
  }

  return {
    ok: true,
    P, u, v, w,
    det, detExpand, detSwap,
    detCheck: r4(detCheck),
    permutationCheck: r4(permutationCheck),
    volume, signedVolume,
    faces,
    parallelotope: Math.abs(det), // 补成平行六面体的体积 = 6V
    areaHeightCheck: r4(areaHeightCheck),
    scale,
  };
}

/** 命令 → 标准作图图元集（纯函数） */
export function resolveTetrahedronVolume3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'tv3d' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const bounded = (raw, def, min, max, name) => {
    const v = raw === undefined ? def : num(raw);
    if (v === null || v < min || v > max) return { error: `${name} 需为 ${min}~${max}` };
    return { v };
  };
  const vertex = bounded(cmd.vertexSize, TV3D_VERTEX_SIZE_DEFAULT, TV3D_VERTEX_SIZE_MIN, TV3D_VERTEX_SIZE_MAX, 'vertexSize');
  if (vertex.error) return { ok: false, error: vertex.error };

  const boolFields = ['asEdges', 'asVertices', 'asVertexNames', 'asVolume', 'asDet', 'asAreas'];
  const boolDefaults = {
    asEdges: true, asVertices: true, asVertexNames: true,
    asVolume: true, asDet: true, asAreas: false,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  const geoFields = ['asEdges', 'asVertices'];
  if (!geoFields.some((f) => flags[f])) return { ok: false, error: '几何开关 asEdges/asVertices 至少开一个' };

  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['edgeColor', 'vertexColor', 'labelColor'];
  for (const k of colorFields) {
    if (cmd[k] !== undefined && !(typeof cmd[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(cmd[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  const edgeColor = color(cmd.edgeColor, DEFAULT_EDGE_COLOR);
  const vertexColor = color(cmd.vertexColor, DEFAULT_VERTEX_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  const geo = tetrahedronVolume3DGeometry(cmd);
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
  const mkPoint = (id, q, col) => ({
    id, type: 'point', text: '', color: col, opacity: lineOpacity,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: { s: vertex.v },
  });
  const mkLabel = (id, text, q) => ({
    id, type: 'label', text, color: labelColor, opacity: 1,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: {},
  });

  const items = [];
  const Pv = geo.P.map(r4Vec);

  // 六条棱
  if (flags.asEdges) {
    const edges = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
    edges.forEach(([a, b], i) => {
      items.push(mkLine(nextId(`${stem}_e${i}`), Pv[a], Pv[b], edgeColor));
    });
  }
  // 四个顶点小球
  if (flags.asVertices) {
    Pv.forEach((q, i) => items.push(mkPoint(nextId(`${stem}_p${i}`), q, vertexColor)));
  }

  const lift = (q) => r4Vec(add3(q, [0, LABEL_LIFT, 0]));
  // 顶点名 P0..P3
  if (flags.asVertexNames) {
    Pv.forEach((q, i) => items.push(mkLabel(nextId(`${stem}_np${i}`), `P${i}`, lift(q))));
  }
  // 体积与混合积读数（挂在 P0 上方不同高度）
  const anchor = lift(Pv[0]);
  if (flags.asVolume) {
    items.push(mkLabel(nextId(`${stem}_lv`), `V=${r4(geo.volume)}`, r4Vec(add3(anchor, [0, LABEL_LIFT, 0]))));
  }
  if (flags.asDet) {
    items.push(mkLabel(
      nextId(`${stem}_ld`),
      `[u,v,w]=${r4(geo.det)}（6V=${r4(geo.parallelotope)}）`,
      r4Vec(add3(anchor, [0, LABEL_LIFT * 2, 0])),
    ));
  }
  // 每个面的面积/高读数（默认关闭）
  if (flags.asAreas) {
    geo.faces.forEach((f, i) => {
      items.push(mkLabel(
        nextId(`${stem}_fa${i}`),
        `S${i}=${r4(f.area)} h${i}=${r4(f.height)}`,
        lift(f.centroid),
      ));
    });
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      points: Pv,
      edges: [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]],
      vectors: { u: r4Vec(geo.u), v: r4Vec(geo.v), w: r4Vec(geo.w) },
      det: r4(geo.det), detExpand: r4(geo.detExpand), signedVolume: r4(geo.signedVolume),
      volume: r4(geo.volume), parallelotope: r4(geo.parallelotope),
      detCheck: geo.detCheck, permutationCheck: geo.permutationCheck, areaHeightCheck: geo.areaHeightCheck,
      faces: geo.faces.map((f) => ({
        index: f.index, vertices: f.vertices,
        normal: r4Vec(f.normal), area: r4(f.area), height: r4(f.height), centroid: r4Vec(f.centroid),
      })),
      vertexSize: r4(vertex.v),
      edgeColor, vertexColor, labelColor,
      opacity: lineOpacity,
      ...flags,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
