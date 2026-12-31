/**
 * 立体画板「正一百二十胞体（120-cell / hecatonicosachoron）的 3D Schlegel 投影与 4D 双旋转」
 * （onehundredtwentycell3d · D139 增量，承接 D135 tesseract3d / D136 sixteencell3d /
 * D137 twentyfourcell3d / D138 sixhundredcell3d，补齐 H₄ 正多胞体家族对偶闭环）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter；
 *   - 组合拓扑严格由 D138 的 600-cell（H₄ 根系）对偶导出，不另起近似构造。
 *
 * 几何口径（120-cell 为 600-cell 的对偶，取 4D 外接半径 a，φ=(1+√5)/2）：
 *   V = 600 顶点 = 600-cell 的 600 个正四面体胞心归一化到半径 a；
 *   E = 1200 棱 ⇔ 600-cell 的 1200 个正三角形面（每面恰属 2 个胞），每顶点 4 度；
 *   F = 720 正五边形面 ⇔ 600-cell 的 720 条棱，每条棱恰被 5 个胞共享（5 个胞心成正五边形）；
 *   C = 120 正十二面体胞 ⇔ 600-cell 的 120 个顶点，每点恰属 20 个胞（20 个胞心成正十二面体）；
 *   棱长 ℓ = a/(φ²√2) ≈ 0.2700907567a，对角线长 φ·ℓ；
 *   胞内切超半径 h = a·√((2+3φ)/8) ≈ 0.9256147934a（与 600-cell 胞内切超半径比相同）；
 *   正十二面体胞 3-体积 V₃ = (15+7√5)ℓ³/4，
 *   4D 超体积 = 120·(1/4)·V₃·h = 30·(15+7√5)·ℓ³·h/4 ≈ 4.1926274578a⁴；
 *   广义欧拉示性数 V−E+F−C = 600−1200+720−120 = 0；
 *   对偶 600-cell 计数 120−720+1200−600 = 0，逐项互换。
 *
 *   4D 双旋转 R(α,β) = R_{xy}(α) ⊕ R_{zw}(β) 为正交变换，保 4D 内积、600 顶点范数 a 与 1200 棱长 ℓ。
 *
 *   Schlegel 投影：取外胞法向 n = (1,0,0,0)（即 600-cell 的轴顶点 ±a·e₁ 方向），
 *   外胞 20 顶点位于超平面 p·n = h·a，n^⊥ 解析正交基 b₁=e₂, b₂=e₃, b₃=e₄；
 *   4D 视点 E₄ = eye·a·n（eye ≥ 1.5 > h/a 保证任意旋转后分母恒正），
 *   沿射线 E₄ + t(p − E₄) 投到外胞超平面 p·n = h·a：
 *     t = (eye·a − h·a)/(eye·a − p·n)，Π(p) = t·(p·b₁, p·b₂, p·b₃) ∈ R³。
 *   外胞 20 顶点 t = 1 投为棱长 ℓ 的正十二面体（30 条外棱），对径内胞 20 顶点
 *   投为反向缩放 s = (eye−h/a)/(eye+h/a) 的正十二面体（30 条内棱），其余 1140 条为连接棱；
 *   对径点满足 Π(−p) = −s(p)·Π(p)，s(p) = (eye·a − p·n)/(eye·a + p·n)。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. 600 顶点 4D 范数 a，1200 等长棱 ℓ 且每顶点 4 度；
 *   2. 720 正五边形面（共面 / 边长 ℓ / 对角线 φℓ）与 120 正十二面体胞（20 顶点 / 30 棱 / 12 五边形面）；
 *   3. 双欧拉示性数 0、4D 超体积 30(15+7√5)ℓ³h/4、对偶 600-cell 120/720/1200/600；
 *   4. R(α,β)ᵀR(α,β) = I₄、det = 1、保任意两点 4D 内积与 1200 棱长；
 *   5. Schlegel 投影像落在 p·n = h·a、外胞 t=1 与对径反演 Π(−p) = −s(p)·Π(p)；
 *   6. 任一脏输入整条原子拒绝、零副作用。
 *   与 tesseract3d（8-cell）、sixteencell3d（16-cell）、twentyfourcell3d（24-cell）、
 *   sixhundredcell3d（600-cell）及 3D 正十二面体 polyhedron3d 严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
import {
  sixhundredcellVertices4, sixhundredcellEdges4, sixhundredcellFaces4,
  sixhundredcellCells4, sixhundredcellDualEdges4,
} from './board3d-sixhundredcell.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;
export const ONEHUNDREDTWENTYCELL_PHI = (1 + Math.sqrt(5)) / 2;
const SQRT2 = Math.SQRT2;
const SQRT5 = Math.sqrt(5);

export const ONEHUNDREDTWENTYCELL_A_DEFAULT = 1;
export const ONEHUNDREDTWENTYCELL_A_MIN = 0.2;
export const ONEHUNDREDTWENTYCELL_A_MAX = 5;
export const ONEHUNDREDTWENTYCELL_EYE_DEFAULT = 4;
export const ONEHUNDREDTWENTYCELL_EYE_MIN = 1.5; // eye·a > h ≈ 0.9256a ≥ |p·n|
export const ONEHUNDREDTWENTYCELL_EYE_MAX = 10;
export const ONEHUNDREDTWENTYCELL_ALPHA_DEFAULT = 0;
export const ONEHUNDREDTWENTYCELL_BETA_DEFAULT = 0;
export const ONEHUNDREDTWENTYCELL_ANGLE_MIN = 0;
export const ONEHUNDREDTWENTYCELL_ANGLE_MAX = TAU;
export const ONEHUNDREDTWENTYCELL_MODE_DEFAULT = 'both';
export const ONEHUNDREDTWENTYCELL_MODES = Object.freeze(['both', 'schlegel', 'rotation', 'skeleton']);
export const ONEHUNDREDTWENTYCELL_AXES = Object.freeze(['x', 'y', 'z']);
export const ONEHUNDREDTWENTYCELL_VERTEX_SIZE_DEFAULT = 0.035;
export const ONEHUNDREDTWENTYCELL_VERTEX_SIZE_MIN = 0.01;
export const ONEHUNDREDTWENTYCELL_VERTEX_SIZE_MAX = 1;
export const ONEHUNDREDTWENTYCELL_LABEL_LIFT_DEFAULT = 0.15;
export const ONEHUNDREDTWENTYCELL_FRAME_SCALE_DEFAULT = 0.35;
export const ONEHUNDREDTWENTYCELL_FRAME_SCALE_MIN = 0.1;
export const ONEHUNDREDTWENTYCELL_FRAME_SCALE_MAX = 2;
export const ONEHUNDREDTWENTYCELL_ROTATION_SEGMENTS = 48;
export const ONEHUNDREDTWENTYCELL_TOL = 1e-9;
export const ONEHUNDREDTWENTYCELL_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#f59e0b', '#7c3aed', '#22c55e', '#64748b', '#0ea5e9', '#d97706', '#222222',
]);

export const ONEHUNDREDTWENTYCELL_V = 600;
export const ONEHUNDREDTWENTYCELL_E = 1200;
export const ONEHUNDREDTWENTYCELL_F = 720;
export const ONEHUNDREDTWENTYCELL_C = 120;
export const ONEHUNDREDTWENTYCELL_DUAL_V = 120;
export const ONEHUNDREDTWENTYCELL_DUAL_E = 720;
export const ONEHUNDREDTWENTYCELL_DUAL_F = 1200;
export const ONEHUNDREDTWENTYCELL_DUAL_C = 600;

/** 单位外接半径下的棱长比例 1/(φ²√2) = √2/(2φ²)。 */
export const ONEHUNDREDTWENTYCELL_EDGE_RATIO = 1 / (ONEHUNDREDTWENTYCELL_PHI ** 2 * SQRT2);
/** 单位外接半径下十二面体胞内切超半径比例 h/a = √((2+3φ)/8) = √(7+3√5)/4。 */
export const ONEHUNDREDTWENTYCELL_H_RATIO = Math.sqrt((2 + 3 * ONEHUNDREDTWENTYCELL_PHI) / 8);
/** 单位外接半径下的正十二面体胞 3-体积比例 (15+7√5)·ℓ³/4。 */
export const ONEHUNDREDTWENTYCELL_CELL_VOLUME_RATIO = (15 + 7 * SQRT5) / 4 * ONEHUNDREDTWENTYCELL_EDGE_RATIO ** 3;
/** 单位外接半径下的 4D 超体积比例 30·(15+7√5)·ℓ³·h/4 = 15(15+7√5)√(2+3φ)/(16φ⁶)。 */
export const ONEHUNDREDTWENTYCELL_HYPER_RATIO = 30 * ONEHUNDREDTWENTYCELL_CELL_VOLUME_RATIO * ONEHUNDREDTWENTYCELL_H_RATIO;
/** 外胞单位法向 n = (1,0,0,0) 与 n^⊥ 的标准正交基 b₁=e₂, b₂=e₃, b₃=e₄。 */
export const ONEHUNDREDTWENTYCELL_N4 = Object.freeze([1, 0, 0, 0]);
export const ONEHUNDREDTWENTYCELL_B4 = Object.freeze([
  Object.freeze([0, 1, 0, 0]),
  Object.freeze([0, 0, 1, 0]),
  Object.freeze([0, 0, 0, 1]),
]);
/** 外胞超平面 p·n = h·a 中的比例常数 h = √((2+3φ)/8)。 */
export const ONEHUNDREDTWENTYCELL_H = ONEHUNDREDTWENTYCELL_H_RATIO;

/* ------------------------------ 4D / 3D 向量工具 ------------------------------ */

export function add4(p, q) { return [p[0] + q[0], p[1] + q[1], p[2] + q[2], p[3] + q[3]]; }
export function sub4(p, q) { return [p[0] - q[0], p[1] - q[1], p[2] - q[2], p[3] - q[3]]; }
export function mul4(p, s) { return [p[0] * s, p[1] * s, p[2] * s, p[3] * s]; }
export function dot4(p, q) { return p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3]; }
export function norm4(p) { return Math.sqrt(dot4(p, p)); }
export function dist4(p, q) { return norm4(sub4(p, q)); }

export function add3(p, q) { return [p[0] + q[0], p[1] + q[1], p[2] + q[2]]; }
export function sub3(p, q) { return [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; }
export function mul3(p, s) { return [p[0] * s, p[1] * s, p[2] * s]; }
export function norm3(p) { return Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]); }
export function r4Vec(p) { return p.map(r4); }

/* ------------------------------ 600-cell 对偶基结构（模块级一次预计算） ------------------------------ */

const BASE_VERTS6 = sixhundredcellVertices4(1);
const BASE_EDGES6 = sixhundredcellEdges4(1);
const BASE_FACES6 = sixhundredcellFaces4(1);
const BASE_CELLS6 = sixhundredcellCells4(1);
const BASE_DUAL_EDGES = sixhundredcellDualEdges4(1, BASE_FACES6, BASE_CELLS6);

const DUAL_ADJ = Array.from({ length: BASE_CELLS6.length }, () => new Set());
for (const [i, j] of BASE_DUAL_EDGES) { DUAL_ADJ[i].add(j); DUAL_ADJ[j].add(i); }

/** 600-cell 每条棱对应的 5 个胞索引（→ 120-cell 的 720 个五边形面）。 */
const BASE_EDGE_CELLS = (() => {
  const map = new Map();
  BASE_CELLS6.forEach((c, ci) => {
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const u = c.vertices[i], v = c.vertices[j];
        const key = u < v ? `${u},${v}` : `${v},${u}`;
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(ci);
      }
    }
  });
  return [...map.values()].map((cs) => cs.slice().sort((x, y) => x - y));
})();

/** 600-cell 每个顶点对应的 20 个胞索引（→ 120-cell 的 120 个正十二面体胞）。 */
const BASE_VERT_CELLS = (() => {
  const out = Array.from({ length: BASE_VERTS6.length }, () => []);
  BASE_CELLS6.forEach((c, ci) => { for (const v of c.vertices) out[v].push(ci); });
  return out.map((cs) => cs.slice().sort((x, y) => x - y));
})();

/** 把无序的 5 个胞索引沿对偶邻接排成正五边形环。 */
function orderPentagon(cs) {
  const set = new Set(cs);
  const start = cs[0];
  const ring = [start];
  const used = new Set([start]);
  while (ring.length < 5) {
    const next = [...DUAL_ADJ[ring[ring.length - 1]]].filter((x) => set.has(x) && !used.has(x)).sort((x, y) => x - y)[0];
    if (next === undefined) return null;
    ring.push(next);
    used.add(next);
  }
  return DUAL_ADJ[ring[0]].has(ring[4]) ? ring : null;
}

const BASE_PENTAGONS = BASE_EDGE_CELLS.map(orderPentagon);
const BASE_PENTAGON_OF_CELLS = (() => {
  const map = new Map();
  BASE_PENTAGONS.forEach((p, fi) => {
    for (const c of p) {
      if (!map.has(c)) map.set(c, []);
      map.get(c).push(fi);
    }
  });
  return map;
})();
const BASE_DUAL_EDGE_SET = new Set(BASE_DUAL_EDGES.map(([i, j]) => `${i},${j}`));

/** 600-cell 轴顶点 +a·e₁ 所在的胞索引（→ 120-cell 外胞法向 n=(1,0,0,0)）。 */
const OUTER_CELL6 = BASE_VERTS6.findIndex((p) => Math.abs(p[0] - 1) < 1e-9
  && Math.abs(p[1]) < 1e-9 && Math.abs(p[2]) < 1e-9 && Math.abs(p[3]) < 1e-9);
const OUTER_VERT_SET = new Set(BASE_VERT_CELLS[OUTER_CELL6]);
const INNER_CELL6 = BASE_VERTS6.findIndex((p) => Math.abs(p[0] + 1) < 1e-9
  && Math.abs(p[1]) < 1e-9 && Math.abs(p[2]) < 1e-9 && Math.abs(p[3]) < 1e-9);
const INNER_VERT_SET = new Set(BASE_VERT_CELLS[INNER_CELL6]);

/**
 * 600 个顶点：600-cell 的 600 个正四面体胞心归一化到 4D 外接半径 a。
 * 索引与 sixhundredcellCells4(1) 的顺序严格一致。
 */
export function onehundredtwentycellVertices4(a) {
  return BASE_CELLS6.map((c) => mul4(c.normal4, a));
}

/** 1200 条棱：600-cell 的 1200 个正三角形面各对应一对胞（顶点索引对）。 */
export function onehundredtwentycellEdges4(a) {
  return BASE_DUAL_EDGES.map(([i, j]) => [i, j]);
}

/** 720 个正五边形面：按循环顺序给出 5 个顶点索引。 */
export function onehundredtwentycellPentagonFaces4(a, vertices4) {
  return BASE_PENTAGONS.map((p) => p.slice());
}

/** 120 个正十二面体胞：每个含 20 顶点、30 棱、12 五边形面与外法向。 */
export function onehundredtwentycellDodecahedronCells4(a, vertices4, pentagons4) {
  return BASE_VERT_CELLS.map((vs) => {
    const edgeList = [];
    for (let i = 0; i < vs.length; i++) {
      for (let j = i + 1; j < vs.length; j++) {
        if (BASE_DUAL_EDGE_SET.has(`${vs[i]},${vs[j]}`)) edgeList.push([vs[i], vs[j]]);
      }
    }
    const faceList = [];
    for (const c of vs) {
      for (const fi of BASE_PENTAGON_OF_CELLS.get(c) || []) {
        if (pentagons4[fi].every((v) => vs.includes(v))) faceList.push(fi);
      }
    }
    const center4 = mul4(vs.reduce((acc, k) => add4(acc, vertices4[k]), [0, 0, 0, 0]), 1 / vs.length);
    const cn = norm4(center4);
    return {
      vertices: vs.slice(),
      edges: edgeList,
      faces: [...new Set(faceList)].sort((x, y) => x - y),
      center4,
      normal4: mul4(center4, 1 / cn),
    };
  });
}

/** Schlegel 投影中棱的角色：outer 外十二面体 30 棱 / inner 内十二面体 30 棱 / connector 其余 1140 棱。 */
export function onehundredtwentycellEdgeRole(i, j, vertices4, a) {
  const h = a * ONEHUNDREDTWENTYCELL_H;
  const tol = ONEHUNDREDTWENTYCELL_TOL * a;
  const oi = OUTER_VERT_SET.has(i) && Math.abs(vertices4[i][0] - h) <= tol;
  const oj = OUTER_VERT_SET.has(j) && Math.abs(vertices4[j][0] - h) <= tol;
  if (oi && oj) return 'outer';
  const ii = INNER_VERT_SET.has(i) && Math.abs(vertices4[i][0] + h) <= tol;
  const ij = INNER_VERT_SET.has(j) && Math.abs(vertices4[j][0] + h) <= tol;
  if (ii && ij) return 'inner';
  return 'connector';
}

/* ------------------------------ 4D 旋转与投影 ------------------------------ */

/** 4D 双旋转 R_{xy}(α) ⊕ R_{zw}(β)。 */
export function onehundredtwentycellDoubleRotate4(p, alpha, beta) {
  const ca = Math.cos(alpha), sa = Math.sin(alpha);
  const cb = Math.cos(beta), sb = Math.sin(beta);
  return [
    p[0] * ca - p[1] * sa,
    p[0] * sa + p[1] * ca,
    p[2] * cb - p[3] * sb,
    p[2] * sb + p[3] * cb,
  ];
}

/** 4D 正交矩阵 R(α,β)（行优先）。 */
export function onehundredtwentycellRotationMatrix4(alpha, beta) {
  const ca = Math.cos(alpha), sa = Math.sin(alpha);
  const cb = Math.cos(beta), sb = Math.sin(beta);
  return [
    [ca, -sa, 0, 0],
    [sa, ca, 0, 0],
    [0, 0, cb, -sb],
    [0, 0, sb, cb],
  ];
}

/**
 * Schlegel 投影：从 eye·a·n 投到外胞超平面 p·n = h·a；
 * 返回在 n^⊥ 正交基 (e₂,e₃,e₄) 下的 3D 坐标。
 */
export function onehundredtwentycellSchlegelProject4(p, a, eye) {
  const d = eye * a;
  const h = a * ONEHUNDREDTWENTYCELL_H;
  const denom = d - dot4(p, ONEHUNDREDTWENTYCELL_N4);
  if (!(denom > ONEHUNDREDTWENTYCELL_TOL * a)) return null;
  const t = (d - h) / denom;
  return ONEHUNDREDTWENTYCELL_B4.map((b) => t * dot4(p, b));
}

/** 由 3D 像重建 4D 投影像 Q（用于超平面残差校验）。 */
export function onehundredtwentycellSchlegelLift4(q3, a) {
  let out = mul4(ONEHUNDREDTWENTYCELL_N4, a * ONEHUNDREDTWENTYCELL_H);
  for (let k = 0; k < 3; k++) out = add4(out, mul4(ONEHUNDREDTWENTYCELL_B4[k], q3[k]));
  return out;
}

/** 高度 p·n 的顶点与对径顶点 −p 的投影反演比 s(p) = (eye·a − p·n)/(eye·a + p·n)。 */
export function onehundredtwentycellSchlegelRatio(pn, a, eye) {
  const d = eye * a;
  return (d - pn) / (d + pn);
}

/** 3D 坐标循环置换到画板轴系并平移 center（正交变换，保距离）。 */
export function onehundredtwentycellOrient(axis, center, p) {
  let q;
  if (axis === 'x') q = [p[1], p[2], p[0]];
  else if (axis === 'y') q = [p[2], p[0], p[1]];
  else q = [p[0], p[1], p[2]];
  return add3(center, q);
}

/** 4D 旋转平面 x/y 与 z/w 上的圆在 Schlegel 投影下的 3D 像。 */
export function onehundredtwentycellRotationPlanePoint(a, eye, plane, t) {
  const ang = TAU * t;
  const r = a * Math.cos(ang), s = a * Math.sin(ang);
  const p4 = plane === 'xy' ? [r, s, 0, 0] : [0, 0, r, s];
  return onehundredtwentycellSchlegelProject4(p4, a, eye);
}

/* ------------------------------ 不变量与几何 ------------------------------ */

export function onehundredtwentycellOrthogonalityError(alpha, beta) {
  const M = onehundredtwentycellRotationMatrix4(alpha, beta);
  let err = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += M[k][i] * M[k][j];
      err = Math.max(err, Math.abs(s - (i === j ? 1 : 0)));
    }
  }
  const det = M[0][0] * M[1][1] * M[2][2] * M[3][3]
    - M[0][1] * M[1][0] * M[2][2] * M[3][3]
    - M[0][0] * M[1][1] * M[2][3] * M[3][2]
    + M[0][1] * M[1][0] * M[2][3] * M[3][2];
  return { err, det: Math.abs(det - 1) };
}

/** 4D 法向到 5 点五边形仿射包的超平面偏差。 */
export function onehundredtwentycellHyperPlaneResidual(p, normal4) {
  const d = dot4(p, normal4);
  return p.map((x, k) => Math.abs(dot4(x, normal4) - d));
}

/** 4D 中三向量的广义叉积：正交于 u,v,w 的超平面法向候选。 */
export function onehundredtwentycellCross4(u, v, w) {
  return [
    u[1] * v[2] * w[3] + u[2] * v[3] * w[1] + u[3] * v[1] * w[2]
      - u[3] * v[2] * w[1] - u[1] * v[3] * w[2] - u[2] * v[1] * w[3],
    u[0] * v[3] * w[2] + u[2] * v[0] * w[3] + u[3] * v[2] * w[0]
      - u[2] * v[3] * w[0] - u[0] * v[2] * w[3] - u[3] * v[0] * w[2],
    u[0] * v[1] * w[3] + u[1] * v[3] * w[0] + u[3] * v[0] * w[1]
      - u[0] * v[3] * w[1] - u[1] * v[0] * w[3] - u[3] * v[1] * w[0],
    u[0] * v[2] * w[1] + u[1] * v[0] * w[2] + u[2] * v[1] * w[0]
      - u[0] * v[1] * w[2] - u[1] * v[2] * w[0] - u[2] * v[0] * w[1],
  ];
}

/** 720 个正五边形面残差（边长 ℓ、对角线 φℓ、面积 √(25+10√5)·ℓ²/4、5 点共 2D 仿射平面）。 */
export function onehundredtwentycellPentagonError(a, pentagons4, vertices4) {
  const edge = a * ONEHUNDREDTWENTYCELL_EDGE_RATIO;
  const phi = ONEHUNDREDTWENTYCELL_PHI;
  const wantArea = Math.sqrt(25 + 10 * SQRT5) / 4 * edge * edge;
  let maxEdge = 0, maxDiag = 0, maxPlane = 0, maxArea = 0;
  for (const face of pentagons4) {
    const pts = face.map((k) => vertices4[k]);
    for (let k = 0; k < 5; k++) {
      maxEdge = Math.max(maxEdge, Math.abs(dist4(pts[k], pts[(k + 1) % 5]) - edge));
      maxDiag = Math.max(maxDiag, Math.abs(dist4(pts[k], pts[(k + 2) % 5]) - phi * edge));
    }
    // 五边形是 2D 正多边形：以 u=p1−p0、v=p2−p0 正交化张成平面，检查其余顶点离面残差
    const u = sub4(pts[1], pts[0]);
    const e1 = mul4(u, 1 / norm4(u));
    const v2 = sub4(sub4(pts[2], pts[0]), mul4(e1, dot4(e1, sub4(pts[2], pts[0]))));
    const e2 = mul4(v2, 1 / norm4(v2));
    for (let k = 3; k < 5; k++) {
      const w = sub4(pts[k], pts[0]);
      const r = sub4(sub4(w, mul4(e1, dot4(e1, w))), mul4(e2, dot4(e2, w)));
      maxPlane = Math.max(maxPlane, norm4(r));
    }
    // 五边形面积 = 5 个等腰三角（中心到两相邻顶点，夹角 2π/5）
    const center = mul4(pts.reduce((acc, p) => add4(acc, p), [0, 0, 0, 0]), 0.2);
    let area = 0;
    for (let k = 0; k < 5; k++) {
      const eA = sub4(pts[k], center), eB = sub4(pts[(k + 1) % 5], center);
      area += 0.5 * Math.sqrt(Math.max(0, dot4(eA, eA) * dot4(eB, eB) - dot4(eA, eB) ** 2));
    }
    maxArea = Math.max(maxArea, Math.abs(area - wantArea));
  }
  return { maxEdge, maxDiag, maxPlane, maxArea };
}

/** 120 个正十二面体胞残差与 4D 超体积 30·(15+7√5)·ℓ³·h/4。 */
export function onehundredtwentycellCellError(a, cells4, vertices4, edges4) {
  const edge = a * ONEHUNDREDTWENTYCELL_EDGE_RATIO;
  const h = a * ONEHUNDREDTWENTYCELL_H;
  let maxEdge = 0, maxHyperPlane = 0;
  const seenEdges = new Set();
  let edgeCount = 0;
  let faceCount = 0;
  for (const c of cells4) {
    if (c.vertices.length !== 20 || c.edges.length !== 30 || c.faces.length !== 12) {
      return { maxEdge: Infinity, maxHyperPlane: Infinity, maxCellErr: Infinity, hyperVolume: 0, maxHyperErr: Infinity };
    }
    for (const v of c.vertices) maxHyperPlane = Math.max(maxHyperPlane, Math.abs(dot4(vertices4[v], c.normal4) - h));
    for (const [i, j] of c.edges) {
      edgeCount++;
      seenEdges.add(`${i},${j}`);
      maxEdge = Math.max(maxEdge, Math.abs(dist4(vertices4[i], vertices4[j]) - edge));
    }
    faceCount += c.faces.length;
  }
  const hyperVolume = cells4.length * 0.25 * (a ** 3 * ONEHUNDREDTWENTYCELL_CELL_VOLUME_RATIO) * h;
  const wantHyper = a ** 4 * ONEHUNDREDTWENTYCELL_HYPER_RATIO;
  const maxCellErr = Math.abs(edgeCount - 3600) + Math.abs(faceCount - 1440)
    + Math.abs(seenEdges.size - edges4.length);
  return { maxEdge, maxHyperPlane, maxCellErr, hyperVolume, maxHyperErr: Math.abs(hyperVolume - wantHyper) };
}

/** 对偶 600-cell 残差：120 顶点范数 a、720 等长棱 ℓ₆=a/φ、每点 12 度。 */
export function onehundredtwentycellDualError(a, dual4, dualEdges4) {
  const wantEdge6 = a / ONEHUNDREDTWENTYCELL_PHI;
  let maxErr = Math.abs(dual4.length - ONEHUNDREDTWENTYCELL_DUAL_V)
    + Math.abs(dualEdges4.length - ONEHUNDREDTWENTYCELL_DUAL_E);
  const degree = new Array(dual4.length).fill(0);
  for (const [i, j] of dualEdges4) {
    degree[i]++; degree[j]++;
    maxErr = Math.max(maxErr, Math.abs(dist4(dual4[i], dual4[j]) - wantEdge6));
  }
  for (let k = 0; k < dual4.length; k++) {
    maxErr = Math.max(maxErr, Math.abs(norm4(dual4[k]) - a));
    maxErr = Math.max(maxErr, Math.abs(degree[k] - 12));
  }
  return { maxErr, edge: wantEdge6 };
}

/** 纯几何解：一次算出全部不变量与默认图元所需的几何量。 */
export function onehundredtwentycellGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const a = cmd.a === undefined ? ONEHUNDREDTWENTYCELL_A_DEFAULT : num(cmd.a);
  if (a === null || a < ONEHUNDREDTWENTYCELL_A_MIN || a > ONEHUNDREDTWENTYCELL_A_MAX) {
    return { ok: false, error: `a 需为 ${ONEHUNDREDTWENTYCELL_A_MIN}~${ONEHUNDREDTWENTYCELL_A_MAX}` };
  }
  const eye = cmd.eye === undefined ? ONEHUNDREDTWENTYCELL_EYE_DEFAULT : num(cmd.eye);
  if (eye === null || eye < ONEHUNDREDTWENTYCELL_EYE_MIN || eye > ONEHUNDREDTWENTYCELL_EYE_MAX) {
    return { ok: false, error: `eye 需为 ${ONEHUNDREDTWENTYCELL_EYE_MIN}~${ONEHUNDREDTWENTYCELL_EYE_MAX}` };
  }
  const alpha = cmd.alpha === undefined ? ONEHUNDREDTWENTYCELL_ALPHA_DEFAULT : num(cmd.alpha);
  if (alpha === null || alpha < ONEHUNDREDTWENTYCELL_ANGLE_MIN || alpha > ONEHUNDREDTWENTYCELL_ANGLE_MAX) {
    return { ok: false, error: `alpha 需为 ${ONEHUNDREDTWENTYCELL_ANGLE_MIN}~${ONEHUNDREDTWENTYCELL_ANGLE_MAX}` };
  }
  const beta = cmd.beta === undefined ? ONEHUNDREDTWENTYCELL_BETA_DEFAULT : num(cmd.beta);
  if (beta === null || beta < ONEHUNDREDTWENTYCELL_ANGLE_MIN || beta > ONEHUNDREDTWENTYCELL_ANGLE_MAX) {
    return { ok: false, error: `beta 需为 ${ONEHUNDREDTWENTYCELL_ANGLE_MIN}~${ONEHUNDREDTWENTYCELL_ANGLE_MAX}` };
  }
  const mode = cmd.mode === undefined ? ONEHUNDREDTWENTYCELL_MODE_DEFAULT : cmd.mode;
  if (!ONEHUNDREDTWENTYCELL_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!ONEHUNDREDTWENTYCELL_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  const d = eye * a;
  const h = a * ONEHUNDREDTWENTYCELL_H;
  const edge = a * ONEHUNDREDTWENTYCELL_EDGE_RATIO;
  const vertices4 = onehundredtwentycellVertices4(a);
  const edges4 = onehundredtwentycellEdges4(a);
  const pentagons4 = onehundredtwentycellPentagonFaces4(a, vertices4);
  const cells4 = onehundredtwentycellDodecahedronCells4(a, vertices4, pentagons4);
  const dual4 = BASE_VERTS6.map((p) => mul4(p, a));
  const dualEdges4 = BASE_EDGES6.map(([i, j]) => [i, j]);

  const rotated4 = vertices4.map((p) => onehundredtwentycellDoubleRotate4(p, alpha, beta));
  const projected3 = rotated4.map((p) => onehundredtwentycellSchlegelProject4(p, a, eye));
  const schlegel3 = vertices4.map((p) => onehundredtwentycellSchlegelProject4(p, a, eye));
  const dualProjected3 = dual4.map((p) => onehundredtwentycellSchlegelProject4(onehundredtwentycellDoubleRotate4(p, alpha, beta), a, eye));
  const faceCenters4 = pentagons4.map((f) => mul4(
    f.reduce((acc, k) => add4(acc, vertices4[k]), [0, 0, 0, 0]), 1 / 5,
  ));
  const faceCenters3 = faceCenters4.map((p) => onehundredtwentycellSchlegelProject4(onehundredtwentycellDoubleRotate4(p, alpha, beta), a, eye));
  if (projected3.some((p) => !p) || schlegel3.some((p) => !p) || dualProjected3.some((p) => !p) || faceCenters3.some((p) => !p)) {
    return { ok: false, error: 'Schlegel 投影奇异（视点过近）' };
  }

  let maxNormErr = 0, maxPairErr = 0, maxEdgeLenErr = 0, maxRotEdgeErr = 0, maxDegErr = 0;
  const degree = new Array(vertices4.length).fill(0);
  for (let i = 0; i < vertices4.length; i++) {
    maxNormErr = Math.max(maxNormErr, Math.abs(norm4(vertices4[i]) - a));
    maxNormErr = Math.max(maxNormErr, Math.abs(norm4(rotated4[i]) - a));
    for (let j = i + 1; j < vertices4.length; j++) {
      maxPairErr = Math.max(maxPairErr, Math.abs(dist4(rotated4[i], rotated4[j]) - dist4(vertices4[i], vertices4[j])));
      maxPairErr = Math.max(maxPairErr, Math.abs(dot4(rotated4[i], rotated4[j]) - dot4(vertices4[i], vertices4[j])));
    }
  }
  for (const [i, j] of edges4) {
    degree[i]++; degree[j]++;
    maxEdgeLenErr = Math.max(maxEdgeLenErr, Math.abs(dist4(vertices4[i], vertices4[j]) - edge));
    maxRotEdgeErr = Math.max(maxRotEdgeErr, Math.abs(dist4(rotated4[i], rotated4[j]) - edge));
  }
  for (const deg of degree) maxDegErr = Math.max(maxDegErr, Math.abs(deg - 4));

  const pentErr = onehundredtwentycellPentagonError(a, pentagons4, vertices4);
  const cellErr = onehundredtwentycellCellError(a, cells4, vertices4, edges4);
  const ortho = onehundredtwentycellOrthogonalityError(alpha, beta);
  const scaleMin = onehundredtwentycellSchlegelRatio(h, a, eye);
  const dualErr = onehundredtwentycellDualError(a, dual4, dualEdges4);

  let maxSchlegelInvErr = 0, maxPlaneErr = 0, maxOuterErr = 0, maxAntipodeErr = 0;
  let outerCount = 0, innerCount = 0;
  // 中心对称：用量化键 O(600) 查对径顶点，避免 O(600²)
  const antipodeMap = new Map();
  vertices4.forEach((p, i) => antipodeMap.set(p.map((x) => Math.round(x * 1e9 / a)).join(','), i));
  for (let i = 0; i < vertices4.length; i++) {
    const p = vertices4[i];
    const neg = mul4(p, -1);
    const j = antipodeMap.get(neg.map((x) => Math.round(x * 1e9 / a)).join(','));
    if (j === undefined) return { ok: false, error: '120-cell 中心对称性校验失败' };
    maxAntipodeErr = Math.max(maxAntipodeErr, dist4(vertices4[j], neg));
    const pn = dot4(p, ONEHUNDREDTWENTYCELL_N4);
    if (Math.abs(pn - h) <= ONEHUNDREDTWENTYCELL_TOL * a) {
      outerCount++;
      for (let k = 0; k < 3; k++) maxOuterErr = Math.max(maxOuterErr, Math.abs(schlegel3[i][k] - dot4(p, ONEHUNDREDTWENTYCELL_B4[k])));
    }
    if (Math.abs(pn + h) <= ONEHUNDREDTWENTYCELL_TOL * a) innerCount++;
    const sp = onehundredtwentycellSchlegelRatio(pn, a, eye);
    for (let k = 0; k < 3; k++) {
      maxSchlegelInvErr = Math.max(maxSchlegelInvErr, Math.abs(schlegel3[j][k] + sp * schlegel3[i][k]));
    }
  }
  for (const p of [...projected3, ...schlegel3, ...dualProjected3, ...faceCenters3]) {
    maxPlaneErr = Math.max(maxPlaneErr, Math.abs(dot4(onehundredtwentycellSchlegelLift4(p, a), ONEHUNDREDTWENTYCELL_N4) - h));
  }

  const euler = vertices4.length - edges4.length + pentagons4.length - cells4.length;
  const dualEuler = dual4.length - dualEdges4.length + BASE_FACES6.length - BASE_CELLS6.length;
  const pentagonArea = pentagons4.length * Math.sqrt(25 + 10 * SQRT5) / 4 * edge * edge;
  const extent = Math.max(1, ...projected3.flat().map(Math.abs));

  return {
    ok: true, a, eye, d, h, edge, alpha, beta, mode, axis, center: center.slice(),
    vertices4, edges4, pentagons4, cells4, dual4, dualEdges4,
    rotated4, projected3, schlegel3, dualProjected3, faceCenters3,
    scale: scaleMin, innerEdge: edge * scaleMin, outerEdge: edge,
    extent, euler, dualEuler, pentagonArea,
    hyperVolume: cellErr.hyperVolume,
    cellVolume: a ** 3 * ONEHUNDREDTWENTYCELL_CELL_VOLUME_RATIO,
    maxNormErr, maxEdgeLenErr, maxRotEdgeErr, maxPairErr, maxDegErr,
    maxPentEdgeErr: pentErr.maxEdge, maxPentDiagErr: pentErr.maxDiag,
    maxPentPlaneErr: pentErr.maxPlane, maxPentAreaErr: pentErr.maxArea,
    maxCellEdgeErr: cellErr.maxEdge, maxCellHyperPlaneErr: cellErr.maxHyperPlane,
    maxCellErr: cellErr.maxCellErr, maxHyperErr: cellErr.maxHyperErr,
    maxOrthoErr: ortho.err, maxDetErr: ortho.det,
    maxSchlegelInvErr, maxOuterErr, maxPlaneErr, maxAntipodeErr,
    maxDualErr: dualErr.maxErr, dualEdge: dualErr.edge,
    outerCount, innerCount,
  };
}

/* ------------------------------ 图元生成 ------------------------------ */

export function resolveOnehundredtwentycell3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'innerColor', 'outerColor', 'connectorColor', 'rotationColor', 'dualColor',
    'axisColor', 'frameColor', 'pointColor', 'labelColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = onehundredtwentycellGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? ONEHUNDREDTWENTYCELL_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < ONEHUNDREDTWENTYCELL_VERTEX_SIZE_MIN || vertexSize > ONEHUNDREDTWENTYCELL_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${ONEHUNDREDTWENTYCELL_VERTEX_SIZE_MIN}~${ONEHUNDREDTWENTYCELL_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? ONEHUNDREDTWENTYCELL_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };
  const frameScale = cmd0.frameScale === undefined ? ONEHUNDREDTWENTYCELL_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < ONEHUNDREDTWENTYCELL_FRAME_SCALE_MIN || frameScale > ONEHUNDREDTWENTYCELL_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${ONEHUNDREDTWENTYCELL_FRAME_SCALE_MIN}~${ONEHUNDREDTWENTYCELL_FRAME_SCALE_MAX}` };
  }

  const rotating = Math.abs(geo.alpha) > ONEHUNDREDTWENTYCELL_TOL || Math.abs(geo.beta) > ONEHUNDREDTWENTYCELL_TOL;
  const modeDefaults = {
    asSchlegel: geo.mode === 'both' || geo.mode === 'schlegel' || geo.mode === 'skeleton',
    asRotation: geo.mode === 'rotation' || (geo.mode === 'both' && rotating),
    asDual: geo.mode === 'rotation', // 对偶 600-cell 有 120 顶点/720 棱，按需开启
    asPentagons: false,              // 720 个五边形轮廓（3600 线），按需开启
    asFaces: geo.mode === 'rotation',
    asAxis: geo.mode === 'both' || geo.mode === 'rotation',
    asFrame: geo.mode === 'both' || geo.mode === 'rotation',
    asPoints: geo.mode !== 'skeleton',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const W = (p) => onehundredtwentycellOrient(geo.axis, geo.center, p);
  const lineOpacity = opacity(cmd0.opacity, 0.88);
  const outerColor = color(cmd0.outerColor, ONEHUNDREDTWENTYCELL_COLORS[0]);
  const innerColor = color(cmd0.innerColor, ONEHUNDREDTWENTYCELL_COLORS[1]);
  const connectorColor = color(cmd0.connectorColor, ONEHUNDREDTWENTYCELL_COLORS[2]);
  const rotationColor = color(cmd0.rotationColor, ONEHUNDREDTWENTYCELL_COLORS[3]);
  const dualColor = color(cmd0.dualColor, ONEHUNDREDTWENTYCELL_COLORS[4]);
  const axisColor = color(cmd0.axisColor, ONEHUNDREDTWENTYCELL_COLORS[5]);
  const frameColor = color(cmd0.frameColor, ONEHUNDREDTWENTYCELL_COLORS[6]);
  const pointColor = color(cmd0.pointColor, ONEHUNDREDTWENTYCELL_COLORS[7]);
  const labelColor = color(cmd0.labelColor, ONEHUNDREDTWENTYCELL_COLORS[8] || DEFAULT_LABEL_COLOR);

  const used = new Set(state && Array.isArray(state.objects) ? state.objects.map((o) => o && o.id) : []);
  const stem = isId(cmd0.id) ? cmd0.id : 'onehundredtwentycell3d';
  const nextId = (raw) => {
    let id = raw, k = 2;
    while (id.length > 64 || used.has(id)) { id = `${raw.slice(0, 64 - String(k).length)}_${k++}`; }
    used.add(id);
    return id;
  };
  const mkLine = (id, a3, b3, col, op = lineOpacity) => ({ id, type: 'line', a: W(a3), b: W(b3), color: col, opacity: op });
  const mkPoint = (id, p3, col, size = vertexSize) => ({ id, type: 'point', pos: W(p3), color: col, size });
  const mkLabel = (id, text, p3) => ({ id, type: 'label', text, pos: W(p3), color: labelColor });

  const items = [];
  if (flags.asSchlegel) {
    geo.edges4.forEach(([i, j], k) => {
      const role = onehundredtwentycellEdgeRole(i, j, geo.vertices4, geo.a);
      const col = role === 'outer' ? outerColor : role === 'inner' ? innerColor : connectorColor;
      items.push(mkLine(nextId(`${stem}_sch_${k}`), geo.schlegel3[i], geo.schlegel3[j], col,
        role === 'connector' ? lineOpacity * 0.72 : lineOpacity));
    });
  }
  if (flags.asRotation) {
    geo.edges4.forEach(([i, j], k) => {
      items.push(mkLine(nextId(`${stem}_rot_${k}`), geo.projected3[i], geo.projected3[j], rotationColor, lineOpacity * 0.8));
    });
  }
  if (flags.asPentagons) {
    geo.pentagons4.forEach((face, fi) => {
      for (let k = 0; k < 5; k++) {
        items.push(mkLine(nextId(`${stem}_p${fi}_${k}`), geo.schlegel3[face[k]], geo.schlegel3[face[(k + 1) % 5]],
          dualColor, lineOpacity * 0.45));
      }
    });
  }
  if (flags.asDual) {
    geo.dualEdges4.forEach(([i, j], k) => {
      items.push(mkLine(nextId(`${stem}_du${k}`), geo.dualProjected3[i], geo.dualProjected3[j], dualColor, lineOpacity * 0.5));
    });
  }

  const axisLen = Math.min(1.6 * geo.extent, 12);
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`), [0, 0, 0], [axisLen, 0, 0], axisColor));
    items.push(mkLine(nextId(`${stem}_ay`), [0, 0, 0], [0, axisLen, 0], axisColor));
    items.push(mkLine(nextId(`${stem}_az`), [0, 0, 0], [0, 0, axisLen], axisColor));
    for (const plane of ['xy', 'zw']) {
      const segs = ONEHUNDREDTWENTYCELL_ROTATION_SEGMENTS;
      let prev = onehundredtwentycellRotationPlanePoint(geo.a, geo.eye, plane, 0);
      for (let k = 1; k <= segs; k++) {
        const cur = onehundredtwentycellRotationPlanePoint(geo.a, geo.eye, plane, k / segs);
        items.push(mkLine(nextId(`${stem}_${plane}_${k}`), prev, cur, axisColor, lineOpacity * 0.6));
        prev = cur;
      }
    }
  }

  if (flags.asFrame) {
    let base = geo.projected3[0], bn = -1;
    geo.projected3.forEach((p, k) => { const n = norm3(p); if (n > bn) { bn = n; base = p; } });
    const s = frameScale * Math.max(geo.extent, 0.5);
    items.push(mkLine(nextId(`${stem}_fe1`), base, add3(base, [s, 0, 0]), frameColor));
    items.push(mkLine(nextId(`${stem}_fe2`), base, add3(base, [0, s, 0]), frameColor));
    items.push(mkLine(nextId(`${stem}_fe3`), base, add3(base, [0, 0, s]), frameColor));
  }

  if (flags.asPoints) {
    geo.projected3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_v${k}`), p, pointColor, vertexSize)));
    items.push(mkPoint(nextId(`${stem}_o`), [0, 0, 0], axisColor, vertexSize * 1.2));
  }

  const lift = labelLift;
  if (flags.asFaces) {
    geo.faceCenters3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_fc${k}`), p, connectorColor, vertexSize * 0.7)));
  }
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lC`), '正一百二十胞体 120-cell：600 顶点 / 1200 棱 / 720 正五边形面 / 120 正十二面体胞，广义欧拉示性数 600−1200+720−120=0', [geo.extent + lift, lift, lift]));
    items.push(mkLabel(nextId(`${stem}_lS`), `Schlegel 投影：外胞 p·n=h·a（h=${r4(ONEHUNDREDTWENTYCELL_H)}），视点 eye·a·n，对径反演 Π(−p)=−s(p)·Π(p)，外胞 20 顶点/30 棱，内胞最小 s=${r4(geo.scale)}`, [-geo.extent - lift, -lift, lift]));
    items.push(mkLabel(nextId(`${stem}_lD`), `对偶 600-cell：120/720/1200/600 与 120-cell 逐项互换；棱长 ℓ=a/(φ²√2)=${r4(geo.edge)}；4D 超体积 30(15+7√5)ℓ³h/4=${r4(geo.hyperVolume)}`, [lift, geo.extent + lift, -lift]));
  }
  if (flags.asReadouts) {
    const lines = [
      `正一百二十胞体 onehundredtwentycell3d：a=${r4(geo.a)}、eye=${r4(geo.eye)}、ℓ=a/(φ²√2)=${r4(geo.edge)}、h=${r4(geo.h)}、α=${r4(geo.alpha)}、β=${r4(geo.beta)}、轴=${geo.axis}`,
      `外十二面体棱长 ℓ=${r4(geo.outerEdge)}，内十二面体棱长 ℓ·s=${r4(geo.innerEdge)}，对偶 600-cell 棱长 a/φ=${r4(geo.dualEdge)}`,
      `4D 顶点范数偏差 ${geo.maxNormErr.toExponential(2)}  1200 棱长偏差 ${geo.maxEdgeLenErr.toExponential(2)}  旋转后棱长偏差 ${geo.maxRotEdgeErr.toExponential(2)}`,
      `正交矩阵偏差 ${geo.maxOrthoErr.toExponential(2)}  行列式偏差 ${geo.maxDetErr.toExponential(2)}  五边形共面偏差 ${geo.maxPentPlaneErr.toExponential(2)}  面积偏差 ${geo.maxPentAreaErr.toExponential(2)}`,
      `超体积偏差 ${geo.maxHyperErr.toExponential(2)}（理论 30(15+7√5)ℓ³h/4）  Schlegel 反演残差 ${geo.maxSchlegelInvErr.toExponential(2)}  对偶残差 ${geo.maxDualErr.toExponential(2)}  双欧拉示性数 ${geo.euler}/${geo.dualEuler}`,
      `图元：600 顶点 + 1200 棱（30 外 + 30 内 + 1140 连接）+ 720 正五边形面 + 120 正十二面体胞；对偶 600-cell 120/720/1200/600`,
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], [0, -0.12 * geo.extent, (n + 0.5) * lift * 0.9]));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      a: geo.a, eye: geo.eye, h: geo.h, edge: geo.edge, alpha: geo.alpha, beta: geo.beta,
      mode: geo.mode, axis: geo.axis, scale: geo.scale,
      innerEdge: geo.innerEdge, outerEdge: geo.outerEdge,
      euler: geo.euler, dualEuler: geo.dualEuler, itemCount: items.length,
      pentagonArea: geo.pentagonArea, hyperVolume: geo.hyperVolume, cellVolume: geo.cellVolume,
      maxNormErr: geo.maxNormErr, maxEdgeLenErr: geo.maxEdgeLenErr, maxRotEdgeErr: geo.maxRotEdgeErr,
      maxPairErr: geo.maxPairErr, maxDegErr: geo.maxDegErr,
      maxPentEdgeErr: geo.maxPentEdgeErr, maxPentDiagErr: geo.maxPentDiagErr,
      maxPentPlaneErr: geo.maxPentPlaneErr, maxPentAreaErr: geo.maxPentAreaErr,
      maxCellEdgeErr: geo.maxCellEdgeErr, maxCellHyperPlaneErr: geo.maxCellHyperPlaneErr,
      maxCellErr: geo.maxCellErr, maxHyperErr: geo.maxHyperErr,
      maxOrthoErr: geo.maxOrthoErr, maxDetErr: geo.maxDetErr,
      maxSchlegelInvErr: geo.maxSchlegelInvErr, maxOuterErr: geo.maxOuterErr,
      maxPlaneErr: geo.maxPlaneErr, maxAntipodeErr: geo.maxAntipodeErr,
      maxDualErr: geo.maxDualErr, dualEdge: geo.dualEdge,
      outerCount: geo.outerCount, innerCount: geo.innerCount, extent: geo.extent,
    },
  };
}
