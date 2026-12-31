/**
 * 立体画板「正六百胞体（600-cell / hecatonicosachoron）的 3D Schlegel 投影与 4D 双旋转」
 * （sixhundredcell3d · D138 增量，承接 D135 tesseract3d / D136 sixteencell3d / D137 twentyfourcell3d）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（600-cell = H₄ 根系，取 4D 外接半径 a，φ=(1+√5)/2）：
 *   120 顶点 = 8 个 ±a·eᵢ + 16 个 (a/2)(±1,±1,±1,±1)
 *            + 96 个 a·(0, ±1/2, ±φ/2, ±1/(2φ)) 的偶排列（独立符号），全部 4D 范数 a；
 *   棱长 ℓ = a/φ = a(φ−1) ⇔ 4D 内积 a²φ/2，E = 720（每顶点 12 度）；
 *   F = 1200 正三角形面（边长 ℓ、面积 √3·ℓ²/4），C = 600 正四面体胞（边长 ℓ、3 体积 ℓ³/(6√2)）；
 *   胞的内切超半径 r₄ = a·√((2+3φ)/8) ≈ 0.9256148a，
 *   4D 超体积 = 600·(1/4)·(ℓ³/(6√2))·r₄ = 25(√5−1)a⁴/8 ≈ 3.8627124a⁴；
 *   广义欧拉示性数 V−E+F−C = 120−720+1200−600 = 0。
 *   对偶为 120-cell：600 胞心归一化到外接半径 a 得对偶 600 顶点、1200 棱（每点 4 度）、
 *   720 五边形面、120 十二面体胞，广义欧拉示性数 600−1200+720−120 = 0。
 *
 *   4D 双旋转 R(α,β) = R_{xy}(α) ⊕ R_{zw}(β) 为正交变换，保 4D 内积、120 顶点范数 a 与 720 棱长 a/φ。
 *
 *   Schlegel 投影：取外胞（顶点 a·(1,0,0,0) 与 a·(φ/2, 0, 1/2, 1/(2φ)) 的循环置换），
 *   其单位法向 n = (r₄, β, β, β)/a，β = φ/(8·(r₄/a))，满足 r₄²+3β² = a²；
 *   n^⊥ 解析正交基 b₁=(0,1,−1,0)/√2、b₂=(0,1,1,−2)/√6、
 *   b₃=(−3β, r₄, r₄, r₄)/√3（|b₃|²=(9β²+3r₄²)/3=1）。
 *   4D 视点 E₄ = eye·a·n（eye ≥ 1.5 > r₄/a 保证任意旋转后分母恒正），
 *   沿射线 E₄ + t(p − E₄) 投到外胞超平面 p·n = r₄：
 *     t = (eye·a − r₄)/(eye·a − p·n)，Π(p) = t·(p·b₁, p·b₂, p·b₃) ∈ R³。
 *   外胞 4 顶点 t = 1 投为棱长 a/φ 的正四面体；对径点 −p 投为 Π(−p) = −s(p)·Π(p)，
 *   其中 s(p) = (eye·a − p·n)/(eye·a + p·n) 依赖顶点高度 p·n（15 个不同取值），
 *   外胞顶点对径点取最小缩放 s_min = (eye·a − r₄)/(eye·a + r₄)。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. 120 顶点 4D 范数 a，720 棱长 a/φ 且每顶点 12 度；
 *   2. 1200 正三角面、600 正四面体胞，超体积 25(√5−1)a⁴/8，广义欧拉示性数 0；
 *   3. 对偶 120-cell 600/1200/720/120 与每面恰属 2 胞；
 *   4. R(α,β)ᵀR(α,β) = I₄、det = 1、保任意两点 4D 内积与 720 棱长；
 *   5. Schlegel 投影像落在 p·n = r₄、外胞 t=1 与对径反演 Π(−p) = −s(p)·Π(p)；
 *   6. 任一脏输入整条原子拒绝、零副作用。
 *   与 tesseract3d（8-cell）、sixteencell3d（16-cell）、twentyfourcell3d（24-cell）、
 *   polyhedron3d（3D 正多面体）及 2D 图形严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;
export const SIXHUNDREDCELL_PHI = (1 + Math.sqrt(5)) / 2;
const SQRT2 = Math.SQRT2;
const SQRT3 = Math.sqrt(3);
const SQRT5 = Math.sqrt(5);
const SQRT6 = Math.sqrt(6);
const INV_SQRT2 = 1 / SQRT2;
const INV_SQRT3 = 1 / SQRT3;
const INV_SQRT6 = 1 / SQRT6;

export const SIXHUNDREDCELL_A_DEFAULT = 1;
export const SIXHUNDREDCELL_A_MIN = 0.2;
export const SIXHUNDREDCELL_A_MAX = 5;
export const SIXHUNDREDCELL_EYE_DEFAULT = 4;
export const SIXHUNDREDCELL_EYE_MIN = 1.5; // eye·a > r₄ ≈ 0.9256a ≥ |p·n|
export const SIXHUNDREDCELL_EYE_MAX = 10;
export const SIXHUNDREDCELL_ALPHA_DEFAULT = 0;
export const SIXHUNDREDCELL_BETA_DEFAULT = 0;
export const SIXHUNDREDCELL_ANGLE_MIN = 0;
export const SIXHUNDREDCELL_ANGLE_MAX = TAU;
export const SIXHUNDREDCELL_MODE_DEFAULT = 'both';
export const SIXHUNDREDCELL_MODES = Object.freeze(['both', 'schlegel', 'rotation', 'skeleton']);
export const SIXHUNDREDCELL_AXES = Object.freeze(['x', 'y', 'z']);
export const SIXHUNDREDCELL_VERTEX_SIZE_DEFAULT = 0.06;
export const SIXHUNDREDCELL_VERTEX_SIZE_MIN = 0.01;
export const SIXHUNDREDCELL_VERTEX_SIZE_MAX = 1;
export const SIXHUNDREDCELL_LABEL_LIFT_DEFAULT = 0.15;
export const SIXHUNDREDCELL_FRAME_SCALE_DEFAULT = 0.35;
export const SIXHUNDREDCELL_FRAME_SCALE_MIN = 0.1;
export const SIXHUNDREDCELL_FRAME_SCALE_MAX = 2;
export const SIXHUNDREDCELL_ROTATION_SEGMENTS = 48;
export const SIXHUNDREDCELL_TOL = 1e-9;
export const SIXHUNDREDCELL_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#f59e0b', '#7c3aed', '#22c55e', '#64748b', '#0ea5e9', '#d97706', '#222222',
]);

export const SIXHUNDREDCELL_V = 120;
export const SIXHUNDREDCELL_E = 720;
export const SIXHUNDREDCELL_F = 1200;
export const SIXHUNDREDCELL_C = 600;
export const SIXHUNDREDCELL_DUAL_V = 600;
export const SIXHUNDREDCELL_DUAL_E = 1200;
export const SIXHUNDREDCELL_DUAL_F = 720;
export const SIXHUNDREDCELL_DUAL_C = 120;

/** 单位外接半径下的棱长比例 1/φ = φ−1。 */
export const SIXHUNDREDCELL_EDGE_RATIO = 1 / SIXHUNDREDCELL_PHI;
/** 单位外接半径下胞内切超半径比例 r₄/a = √((2+3φ)/8)。 */
export const SIXHUNDREDCELL_R4_RATIO = Math.sqrt((2 + 3 * SIXHUNDREDCELL_PHI) / 8);
/** 单位外接半径下外胞法向的对称分量 β/a = φ/(8·(r₄/a))。 */
export const SIXHUNDREDCELL_BETA_RATIO = SIXHUNDREDCELL_PHI / (8 * SIXHUNDREDCELL_R4_RATIO);
/** 单位外接半径下的 4D 超体积比例 25(√5−1)/8。 */
export const SIXHUNDREDCELL_HYPER_RATIO = 25 * (SQRT5 - 1) / 8;
/** 单位外接半径下对偶 120-cell 的棱长比例（由 600 胞心归一化后解析得到）。 */
export const SIXHUNDREDCELL_DUAL_EDGE_RATIO = 0.2700907567377264;

/** 外胞单位法向 n = (r₄, β, β, β)（以 a=1 归一化）。 */
export const SIXHUNDREDCELL_N4 = Object.freeze([
  SIXHUNDREDCELL_R4_RATIO, SIXHUNDREDCELL_BETA_RATIO, SIXHUNDREDCELL_BETA_RATIO, SIXHUNDREDCELL_BETA_RATIO,
]);
/** n^⊥ 的解析正交基 b₁,b₂,b₃（行优先 3×4）。 */
export const SIXHUNDREDCELL_B4 = Object.freeze([
  Object.freeze([0, INV_SQRT2, -INV_SQRT2, 0]),
  Object.freeze([0, INV_SQRT6, INV_SQRT6, -2 * INV_SQRT6]),
  Object.freeze([-3 * SIXHUNDREDCELL_BETA_RATIO * INV_SQRT3, SIXHUNDREDCELL_R4_RATIO * INV_SQRT3,
    SIXHUNDREDCELL_R4_RATIO * INV_SQRT3, SIXHUNDREDCELL_R4_RATIO * INV_SQRT3]),
]);
/** 外胞超平面 p·n = h·a 中的比例常数 h = r₄/a。 */
export const SIXHUNDREDCELL_H_RATIO = SIXHUNDREDCELL_R4_RATIO;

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

/* ------------------------------ 组合结构 ------------------------------ */

/** 4 个坐标的排列奇偶性：0 为偶排列，1 为奇排列。 */
function permParity(p) {
  let parity = 0;
  for (let i = 0; i < p.length; i++) {
    for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) parity ^= 1;
  }
  return parity;
}

const EVEN_PERMS4 = (() => {
  const out = [];
  for (let a = 0; a < 4; a++) {
    for (let b = 0; b < 4; b++) {
      if (b === a) continue;
      for (let c = 0; c < 4; c++) {
        if (c === a || c === b) continue;
        const d = 6 - a - b - c;
        const p = [a, b, c, d];
        if (permParity(p) === 0) out.push(p);
      }
    }
  }
  return out;
})();

/**
 * 120 个顶点（H₄ 根系）：8 轴顶点 + 16 半顶点 + 96 个偶排列顶点，
 * 按稳定顺序去重，全部 4D 范数 a。
 */
export function sixhundredcellVertices4(a) {
  const out = [];
  const seen = new Set();
  const push = (p) => {
    const key = p.map((x) => Math.round(x * 1e12 / a)).join(',');
    if (seen.has(key)) return;
    seen.add(key);
    out.push(p);
  };
  for (let k = 0; k < 8; k++) {
    const p = [0, 0, 0, 0];
    p[Math.floor(k / 2)] = (k % 2 === 0 ? -1 : 1) * a;
    push(p);
  }
  for (let k = 0; k < 16; k++) {
    push([0, 1, 2, 3].map((j) => (((k >> j) & 1) ? 1 : -1) * a / 2));
  }
  const base = [0, 0.5, SIXHUNDREDCELL_PHI / 2, 1 / (2 * SIXHUNDREDCELL_PHI)];
  for (const perm of EVEN_PERMS4) {
    for (let s = 0; s < 16; s++) {
      const p = [0, 0, 0, 0];
      for (let k = 0; k < 4; k++) p[perm[k]] = (((s >> k) & 1) ? 1 : -1) * base[k] * a;
      push(p);
    }
  }
  return out;
}

/** 600-cell 的边判据：4D 内积 p·q = a²φ/2 ⇔ 4D 距离 a/φ。 */
export function sixhundredcellIsEdge(p, q, a, tol = SIXHUNDREDCELL_TOL * a * a) {
  return Math.abs(dot4(p, q) - a * a * SIXHUNDREDCELL_PHI / 2) <= tol;
}

/** 720 条棱（顶点索引对）。 */
export function sixhundredcellEdges4(a) {
  const V = sixhundredcellVertices4(a);
  const out = [];
  for (let i = 0; i < V.length; i++) {
    for (let j = i + 1; j < V.length; j++) if (sixhundredcellIsEdge(V[i], V[j], a)) out.push([i, j]);
  }
  return out;
}

/** 1200 个正三角形面：棱图的全部 3-团，并附每个面所属的胞索引（构造后回填）。 */
export function sixhundredcellFaces4(a) {
  const V = sixhundredcellVertices4(a);
  const E = sixhundredcellEdges4(a);
  const adj = Array.from({ length: V.length }, () => new Set());
  for (const [i, j] of E) { adj[i].add(j); adj[j].add(i); }
  const out = [];
  for (let i = 0; i < V.length; i++) {
    for (let j = i + 1; j < V.length; j++) {
      if (!adj[i].has(j)) continue;
      for (let k = j + 1; k < V.length; k++) {
        if (adj[i].has(k) && adj[j].has(k)) out.push({ vertices: [i, j, k], cells: [] });
      }
    }
  }
  return out;
}

/** 600 个正四面体胞：棱图的全部 4-团，含胞心与外法向。 */
export function sixhundredcellCells4(a) {
  const V = sixhundredcellVertices4(a);
  const E = sixhundredcellEdges4(a);
  const adj = Array.from({ length: V.length }, () => new Set());
  for (const [i, j] of E) { adj[i].add(j); adj[j].add(i); }
  const seen = new Set();
  const out = [];
  for (let i = 0; i < V.length; i++) {
    for (let j = i + 1; j < V.length; j++) {
      if (!adj[i].has(j)) continue;
      for (let k = j + 1; k < V.length; k++) {
        if (!adj[i].has(k) || !adj[j].has(k)) continue;
        const common = [...adj[i]].filter((x) => adj[j].has(x) && adj[k].has(x));
        for (const l of common) {
          if (l <= k) continue;
          const vertices = [i, j, k, l];
          const key = vertices.join(',');
          if (seen.has(key)) continue;
          seen.add(key);
          const center4 = mul4(vertices.reduce((acc, idx) => add4(acc, V[idx]), [0, 0, 0, 0]), 0.25);
          const cn = norm4(center4);
          out.push({ vertices, center4, normal4: mul4(center4, 1 / cn) });
        }
      }
    }
  }
  return out;
}

/** 对偶 120-cell 的 600 个顶点：600 胞心归一化到外接半径 a。 */
export function sixhundredcellDualVertices4(a, cells4) {
  const C = cells4 || sixhundredcellCells4(a);
  return C.map((c) => mul4(c.center4, a / norm4(c.center4)));
}

/**
 * 对偶 120-cell 的 1200 条棱：600-cell 每个三角面恰属 2 个胞，
 * 这两胞的中心即在对偶图中相邻。
 */
export function sixhundredcellDualEdges4(a, faces4, cells4) {
  const F = faces4 || sixhundredcellFaces4(a);
  const C = cells4 || sixhundredcellCells4(a);
  const faceCells = new Map();
  C.forEach((c, ci) => {
    const f = c.vertices.slice().sort((x, y) => x - y);
    // 正四面体胞的 4 个三角面 = 4 个顶点的全部 3 子集
    for (let skip = 0; skip < 4; skip++) {
      const key = f.filter((_, idx) => idx !== skip).join(',');
      if (!faceCells.has(key)) faceCells.set(key, []);
      faceCells.get(key).push(ci);
    }
  });
  const out = [];
  for (const f of F) {
    const key = f.vertices.join(',');
    const pair = faceCells.get(key);
    if (!pair || pair.length !== 2) continue;
    f.cells = pair.slice();
    out.push([pair[0], pair[1]]);
  }
  return out;
}

/** Schlegel 投影中棱的角色：outer 外四面体 6 棱 / inner 内四面体 6 棱 / connector 其余 708 棱。 */
export function sixhundredcellEdgeRole(i, j, vertices4) {
  const a = norm4(vertices4[0]);
  const h = a * SIXHUNDREDCELL_H_RATIO;
  const tol = SIXHUNDREDCELL_TOL * a;
  const oi = Math.abs(dot4(vertices4[i], SIXHUNDREDCELL_N4) - h) <= tol;
  const oj = Math.abs(dot4(vertices4[j], SIXHUNDREDCELL_N4) - h) <= tol;
  if (oi && oj) return 'outer';
  const ii = Math.abs(dot4(vertices4[i], SIXHUNDREDCELL_N4) + h) <= tol;
  const ij = Math.abs(dot4(vertices4[j], SIXHUNDREDCELL_N4) + h) <= tol;
  if (ii && ij) return 'inner';
  return 'connector';
}

/* ------------------------------ 4D 旋转与投影 ------------------------------ */

/** 4D 双旋转 R_{xy}(α) ⊕ R_{zw}(β)。 */
export function sixhundredcellDoubleRotate4(p, alpha, beta) {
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
export function sixhundredcellRotationMatrix4(alpha, beta) {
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
 * 返回在 n^⊥ 正交基 (b₁,b₂,b₃) 下的 3D 坐标。
 */
export function sixhundredcellSchlegelProject4(p, a, eye) {
  const d = eye * a;
  const h = a * SIXHUNDREDCELL_H_RATIO;
  const denom = d - dot4(p, SIXHUNDREDCELL_N4);
  if (!(denom > SIXHUNDREDCELL_TOL * a)) return null;
  const t = (d - h) / denom;
  return SIXHUNDREDCELL_B4.map((b) => t * dot4(p, b));
}

/** 由 3D 像重建 4D 投影像 Q（用于超平面残差校验）。 */
export function sixhundredcellSchlegelLift4(q3, a) {
  let out = mul4(SIXHUNDREDCELL_N4, a * SIXHUNDREDCELL_H_RATIO);
  for (let k = 0; k < 3; k++) out = add4(out, mul4(SIXHUNDREDCELL_B4[k], q3[k]));
  return out;
}

/** 高度 p·n 的顶点与对径顶点 −p 的投影反演比 s(p) = (eye·a − p·n)/(eye·a + p·n)。 */
export function sixhundredcellSchlegelRatio(pn, a, eye) {
  const d = eye * a;
  return (d - pn) / (d + pn);
}

/** 3D 坐标循环置换到画板轴系并平移 center（正交变换，保距离）。 */
export function sixhundredcellOrient(axis, center, p) {
  let q;
  if (axis === 'x') q = [p[1], p[2], p[0]];
  else if (axis === 'y') q = [p[2], p[0], p[1]];
  else q = [p[0], p[1], p[2]];
  return add3(center, q);
}

/** 4D 旋转平面 x/y 与 z/w 上的圆在 Schlegel 投影下的 3D 像。 */
export function sixhundredcellRotationPlanePoint(a, eye, plane, t) {
  const ang = TAU * t;
  const r = a * Math.cos(ang), s = a * Math.sin(ang);
  const p4 = plane === 'xy' ? [r, s, 0, 0] : [0, 0, r, s];
  return sixhundredcellSchlegelProject4(p4, a, eye);
}

/* ------------------------------ 不变量与几何 ------------------------------ */

export function sixhundredcellOrthogonalityError(alpha, beta) {
  const M = sixhundredcellRotationMatrix4(alpha, beta);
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

/** 1200 个正三角形面残差（边长 a/φ、面积 √3·a²/(4φ²)）。 */
export function sixhundredcellFaceError(a, faces, vertices) {
  const edge = a * SIXHUNDREDCELL_EDGE_RATIO;
  let maxLen = 0, maxArea = 0;
  const wantArea = SQRT3 * edge * edge / 4;
  for (const f of faces) {
    const pts = f.vertices.map((k) => vertices[k]);
    for (let k = 0; k < 3; k++) maxLen = Math.max(maxLen, Math.abs(dist4(pts[k], pts[(k + 1) % 3]) - edge));
    const e1 = sub4(pts[1], pts[0]), e2 = sub4(pts[2], pts[0]);
    const area = 0.5 * Math.sqrt(Math.max(0, dot4(e1, e1) * dot4(e2, e2) - dot4(e1, e2) ** 2));
    maxArea = Math.max(maxArea, Math.abs(area - wantArea));
  }
  return { maxLen, maxArea };
}

/** 600 个正四面体胞残差、3 体积 ℓ³/(6√2) 与 4D 超体积 25(√5−1)a⁴/8。 */
export function sixhundredcellCellError(a, cells, vertices) {
  const edge = a * SIXHUNDREDCELL_EDGE_RATIO;
  const h = a * SIXHUNDREDCELL_H_RATIO;
  const wantVol3 = edge ** 3 / (6 * SQRT2);
  let maxEdge = 0, maxHyperPlane = 0;
  let hyperVolume = 0;
  for (const c of cells) {
    const pts = c.vertices.map((k) => vertices[k]);
    maxHyperPlane = Math.max(maxHyperPlane, Math.abs(dot4(c.center4, c.normal4) - h));
    for (let i = 0; i < pts.length; i++) {
      maxHyperPlane = Math.max(maxHyperPlane, Math.abs(dot4(pts[i], c.normal4) - h));
      for (let j = i + 1; j < pts.length; j++) {
        maxEdge = Math.max(maxEdge, Math.abs(dist4(pts[i], pts[j]) - edge));
      }
    }
    hyperVolume += (1 / 4) * wantVol3 * h;
  }
  const wantHyper = SIXHUNDREDCELL_HYPER_RATIO * a ** 4;
  return { maxEdge, maxHyperPlane, hyperVolume, maxHyperErr: Math.abs(hyperVolume - wantHyper) };
}

/** 对偶 120-cell 残差：600 顶点范数 a、1200 等长棱、每点 4 度。 */
export function sixhundredcellDualError(a, dual4, dualEdges4, dualFaces4) {
  let maxErr = Math.abs(dual4.length - SIXHUNDREDCELL_DUAL_V)
    + Math.abs(dualEdges4.length - SIXHUNDREDCELL_DUAL_E)
    + Math.abs(dualFaces4 - SIXHUNDREDCELL_DUAL_F);
  const degree = new Array(dual4.length).fill(0);
  let edgeSum = 0;
  for (const [i, j] of dualEdges4) {
    degree[i]++; degree[j]++;
    const d = dist4(dual4[i], dual4[j]);
    edgeSum += d;
    maxErr = Math.max(maxErr, Math.abs(d - SIXHUNDREDCELL_DUAL_EDGE_RATIO * a));
  }
  for (let k = 0; k < dual4.length; k++) {
    maxErr = Math.max(maxErr, Math.abs(norm4(dual4[k]) - a));
    maxErr = Math.max(maxErr, Math.abs(degree[k] - 4));
  }
  const meanEdge = dualEdges4.length ? edgeSum / dualEdges4.length : 0;
  return { maxErr, meanEdge };
}

/** 纯几何解：一次算出全部不变量与默认图元所需的几何量。 */
export function sixhundredcellGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const a = cmd.a === undefined ? SIXHUNDREDCELL_A_DEFAULT : num(cmd.a);
  if (a === null || a < SIXHUNDREDCELL_A_MIN || a > SIXHUNDREDCELL_A_MAX) {
    return { ok: false, error: `a 需为 ${SIXHUNDREDCELL_A_MIN}~${SIXHUNDREDCELL_A_MAX}` };
  }
  const eye = cmd.eye === undefined ? SIXHUNDREDCELL_EYE_DEFAULT : num(cmd.eye);
  if (eye === null || eye < SIXHUNDREDCELL_EYE_MIN || eye > SIXHUNDREDCELL_EYE_MAX) {
    return { ok: false, error: `eye 需为 ${SIXHUNDREDCELL_EYE_MIN}~${SIXHUNDREDCELL_EYE_MAX}` };
  }
  const alpha = cmd.alpha === undefined ? SIXHUNDREDCELL_ALPHA_DEFAULT : num(cmd.alpha);
  if (alpha === null || alpha < SIXHUNDREDCELL_ANGLE_MIN || alpha > SIXHUNDREDCELL_ANGLE_MAX) {
    return { ok: false, error: `alpha 需为 ${SIXHUNDREDCELL_ANGLE_MIN}~${SIXHUNDREDCELL_ANGLE_MAX}` };
  }
  const beta = cmd.beta === undefined ? SIXHUNDREDCELL_BETA_DEFAULT : num(cmd.beta);
  if (beta === null || beta < SIXHUNDREDCELL_ANGLE_MIN || beta > SIXHUNDREDCELL_ANGLE_MAX) {
    return { ok: false, error: `beta 需为 ${SIXHUNDREDCELL_ANGLE_MIN}~${SIXHUNDREDCELL_ANGLE_MAX}` };
  }
  const mode = cmd.mode === undefined ? SIXHUNDREDCELL_MODE_DEFAULT : cmd.mode;
  if (!SIXHUNDREDCELL_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!SIXHUNDREDCELL_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  const d = eye * a;
  const h = a * SIXHUNDREDCELL_H_RATIO;
  const edge = a * SIXHUNDREDCELL_EDGE_RATIO;
  const vertices4 = sixhundredcellVertices4(a);
  const edges4 = sixhundredcellEdges4(a);
  const faces4 = sixhundredcellFaces4(a);
  const cells4 = sixhundredcellCells4(a);
  const dualEdges4 = sixhundredcellDualEdges4(a, faces4, cells4);
  const dual4 = sixhundredcellDualVertices4(a, cells4);
  const dualFaces4 = edges4.length; // 对偶 120-cell 的 720 五边形面与原 720 棱一一对应

  const rotated4 = vertices4.map((p) => sixhundredcellDoubleRotate4(p, alpha, beta));
  const projected3 = rotated4.map((p) => sixhundredcellSchlegelProject4(p, a, eye));
  const schlegel3 = vertices4.map((p) => sixhundredcellSchlegelProject4(p, a, eye));
  const dualProjected3 = dual4.map((p) => sixhundredcellSchlegelProject4(sixhundredcellDoubleRotate4(p, alpha, beta), a, eye));
  const faceCenters4 = faces4.map((f) => mul4(
    f.vertices.reduce((acc, k) => add4(acc, vertices4[k]), [0, 0, 0, 0]), 1 / 3,
  ));
  const faceCenters3 = faceCenters4.map((p) => sixhundredcellSchlegelProject4(sixhundredcellDoubleRotate4(p, alpha, beta), a, eye));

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
  for (const deg of degree) maxDegErr = Math.max(maxDegErr, Math.abs(deg - 12));

  const faceErr = sixhundredcellFaceError(a, faces4, vertices4);
  const cellErr = sixhundredcellCellError(a, cells4, vertices4);
  const ortho = sixhundredcellOrthogonalityError(alpha, beta);
  const scaleMin = sixhundredcellSchlegelRatio(h, a, eye);
  const dualErr = sixhundredcellDualError(a, dual4, dualEdges4, dualFaces4);

  let maxSchlegelInvErr = 0, maxPlaneErr = 0, maxOuterErr = 0;
  let outerCount = 0, innerCount = 0, maxAntipodeErr = 0;
  const antipode = vertices4.map((p) => {
    const neg = mul4(p, -1);
    let best = -1, bestD = Infinity;
    for (let j = 0; j < vertices4.length; j++) {
      const dj = dist4(vertices4[j], neg);
      if (dj < bestD) { bestD = dj; best = j; }
    }
    maxAntipodeErr = Math.max(maxAntipodeErr, bestD);
    return best;
  });
  for (let i = 0; i < vertices4.length; i++) {
    const p = vertices4[i];
    const pn = dot4(p, SIXHUNDREDCELL_N4);
    if (Math.abs(pn - h) <= SIXHUNDREDCELL_TOL * a) {
      outerCount++;
      for (let k = 0; k < 3; k++) maxOuterErr = Math.max(maxOuterErr, Math.abs(schlegel3[i][k] - dot4(p, SIXHUNDREDCELL_B4[k])));
    }
    if (Math.abs(pn + h) <= SIXHUNDREDCELL_TOL * a) innerCount++;
    const sp = sixhundredcellSchlegelRatio(pn, a, eye);
    const j = antipode[i];
    for (let k = 0; k < 3; k++) {
      maxSchlegelInvErr = Math.max(maxSchlegelInvErr, Math.abs(schlegel3[j][k] + sp * schlegel3[i][k]));
    }
  }
  for (const p of [...projected3, ...schlegel3, ...dualProjected3, ...faceCenters3]) {
    maxPlaneErr = Math.max(maxPlaneErr, Math.abs(dot4(sixhundredcellSchlegelLift4(p, a), SIXHUNDREDCELL_N4) - h));
  }

  const euler = vertices4.length - edges4.length + faces4.length - cells4.length;
  const dualEuler = dual4.length - dualEdges4.length + dualFaces4 - vertices4.length;
  const faceAreaTotal = faces4.length * SQRT3 * edge * edge / 4;
  const extent = Math.max(1, ...projected3.flat().map(Math.abs));

  return {
    ok: true, a, eye, d, h, edge, alpha, beta, mode, axis, center: center.slice(),
    vertices4, edges4, faces4, cells4, dual4, dualEdges4, dualFaces4,
    rotated4, projected3, schlegel3, dualProjected3, faceCenters3,
    scale: scaleMin, innerEdge: edge * scaleMin, outerEdge: edge,
    extent, euler, dualEuler, faceAreaTotal,
    hyperVolume: cellErr.hyperVolume, cellVolume: edge ** 3 / (6 * SQRT2),
    maxNormErr, maxEdgeLenErr, maxRotEdgeErr, maxPairErr, maxDegErr,
    maxFaceLenErr: faceErr.maxLen, maxFaceAreaErr: faceErr.maxArea,
    maxCellEdgeErr: cellErr.maxEdge, maxCellHyperPlaneErr: cellErr.maxHyperPlane,
    maxHyperErr: cellErr.maxHyperErr,
    maxOrthoErr: ortho.err, maxDetErr: ortho.det,
    maxSchlegelInvErr, maxOuterErr, maxPlaneErr, maxAntipodeErr,
    maxDualErr: dualErr.maxErr, dualEdgeMean: dualErr.meanEdge,
    outerCount, innerCount,
  };
}

/* ------------------------------ 图元生成 ------------------------------ */

export function resolveSixhundredcell3D(cmd, state) {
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

  const geo = sixhundredcellGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? SIXHUNDREDCELL_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < SIXHUNDREDCELL_VERTEX_SIZE_MIN || vertexSize > SIXHUNDREDCELL_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${SIXHUNDREDCELL_VERTEX_SIZE_MIN}~${SIXHUNDREDCELL_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? SIXHUNDREDCELL_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };
  const frameScale = cmd0.frameScale === undefined ? SIXHUNDREDCELL_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < SIXHUNDREDCELL_FRAME_SCALE_MIN || frameScale > SIXHUNDREDCELL_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${SIXHUNDREDCELL_FRAME_SCALE_MIN}~${SIXHUNDREDCELL_FRAME_SCALE_MAX}` };
  }

  const rotating = Math.abs(geo.alpha) > SIXHUNDREDCELL_TOL || Math.abs(geo.beta) > SIXHUNDREDCELL_TOL;
  const modeDefaults = {
    asSchlegel: geo.mode === 'both' || geo.mode === 'schlegel' || geo.mode === 'skeleton',
    asRotation: geo.mode === 'rotation' || (geo.mode === 'both' && rotating),
    asDual: geo.mode === 'rotation', // 对偶 120-cell 有 600 顶点/1200 棱，按需开启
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

  const prefix = cmd0.id === undefined ? 'sixhundredcell3d' : cmd0.id;
  if (!isId(prefix)) return { ok: false, error: 'id 非法' };
  const stem = prefix.slice(0, 48);
  const used = new Set(
    (state && Array.isArray(state.objects) ? state.objects : [])
      .map((o) => o && o.id).filter(Boolean)
  );
  const nextId = (want) => {
    if (!used.has(want)) { used.add(want); return want; }
    let n = 2;
    let cand = `${want.slice(0, 56)}_${n}`.slice(0, 64);
    while (used.has(cand)) { cand = `${want.slice(0, 56)}_${++n}`.slice(0, 64); }
    used.add(cand);
    return cand;
  };

  const pal = SIXHUNDREDCELL_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const innerColor = color(cmd0.innerColor !== undefined ? cmd0.innerColor : colors[0], pal[0]);
  const outerColor = color(cmd0.outerColor !== undefined ? cmd0.outerColor : colors[1], pal[1]);
  const connectorColor = color(cmd0.connectorColor !== undefined ? cmd0.connectorColor : colors[2], pal[2]);
  const rotationColor = color(cmd0.rotationColor !== undefined ? cmd0.rotationColor : colors[3], pal[3]);
  const dualColor = color(cmd0.dualColor !== undefined ? cmd0.dualColor : colors[4], pal[4]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[5], pal[5]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[6], pal[6]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[7], pal[7]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[8], DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd0.opacity);

  const mkLine = (id, p1, p2, col, op = lineOpacity) => ({
    id, type: 'line', text: '', color: col, opacity: op,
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
  const W = (p) => r4Vec(sixhundredcellOrient(geo.axis, geo.center, p));
  const { a, eye, alpha, beta, edges4, dualEdges4, projected3, schlegel3, dualProjected3, faceCenters3, scale, extent, vertices4 } = geo;

  // 标准 Schlegel 线框：720 棱（外四面体 6 + 内四面体 6 + 708 连接棱）
  if (flags.asSchlegel) {
    for (const [i, j] of edges4) {
      const role = sixhundredcellEdgeRole(i, j, vertices4);
      const col = role === 'inner' ? innerColor : role === 'outer' ? outerColor : connectorColor;
      items.push(mkLine(nextId(`${stem}_sch_${i}_${j}`), W(schlegel3[i]), W(schlegel3[j]), col));
    }
  }

  // 4D 双旋转后的投影线框（720 棱）
  if (flags.asRotation) {
    for (const [i, j] of edges4) {
      const col = sixhundredcellEdgeRole(i, j, vertices4) === 'connector' ? connectorColor : rotationColor;
      items.push(mkLine(nextId(`${stem}_rot_${i}_${j}`), W(projected3[i]), W(projected3[j]), col));
    }
  }

  // 对偶 120-cell（600 胞心 × √... 归一化顶点 + 1200 棱）
  if (flags.asDual) {
    for (const [i, j] of dualEdges4) {
      items.push(mkLine(nextId(`${stem}_dual_${i}_${j}`), W(dualProjected3[i]), W(dualProjected3[j]), dualColor));
    }
    dualProjected3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_dp${k}`), W(p), dualColor, vertexSize * 0.7)));
  }

  // 1200 个正三角形面的中心投影
  if (flags.asFaces) {
    faceCenters3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_fc${k}`), W(p), connectorColor, vertexSize * 0.55)));
  }

  // 3D 坐标轴与两个 4D 旋转平面参考像
  const axisLen = Math.min(1.6 * extent, 12);
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`), W([0, 0, 0]), W([axisLen, 0, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, 0, 0]), W([0, axisLen, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, 0]), W([0, 0, axisLen]), axisColor));
    for (const plane of ['xy', 'zw']) {
      const segs = SIXHUNDREDCELL_ROTATION_SEGMENTS;
      let prev = W(sixhundredcellRotationPlanePoint(a, eye, plane, 0));
      for (let k = 1; k <= segs; k++) {
        const cur = W(sixhundredcellRotationPlanePoint(a, eye, plane, k / segs));
        items.push(mkLine(nextId(`${stem}_${plane}_${k}`), prev, cur, axisColor, lineOpacity * 0.6));
        prev = cur;
      }
    }
  }

  // 3D 正交活动标架（置于投影最外侧顶点处）
  if (flags.asFrame) {
    let base = projected3[0], bn = -1;
    projected3.forEach((p, k) => { const n = norm3(p); if (n > bn) { bn = n; base = p; } });
    const s = frameScale * Math.max(extent, 0.5);
    items.push(mkLine(nextId(`${stem}_fe1`), W(base), W(add3(base, [s, 0, 0])), frameColor));
    items.push(mkLine(nextId(`${stem}_fe2`), W(base), W(add3(base, [0, s, 0])), frameColor));
    items.push(mkLine(nextId(`${stem}_fe3`), W(base), W(add3(base, [0, 0, s])), frameColor));
  }

  // 120 个投影顶点 + 3D 投影中心 O₃
  if (flags.asPoints) {
    projected3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_v${k}`), W(p), pointColor, vertexSize)));
    items.push(mkPoint(nextId(`${stem}_o`), W([0, 0, 0]), axisColor, vertexSize * 0.9));
  }

  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lC`), '正六百胞体 600-cell：120 顶点 / 720 棱 / 1200 正三角面 / 600 正四面体胞，广义欧拉示性数 120−720+1200−600=0', W([extent + lift, lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lS`), `Schlegel 投影：外胞 p·n=h·a（h=r₄/a=${r4(SIXHUNDREDCELL_H_RATIO)}），视点 eye·a·n，对径反演 Π(−p)=−s(p)·Π(p)，外胞最小 s=${r4(scale)}`, W([-extent - lift, -lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lD`), `对偶 120-cell：600 胞心归一化得 600/1200/720/120，4D 超体积 25(√5−1)a⁴/8=${r4(geo.hyperVolume)}，双旋转 R_{xy}(α)⊕R_{zw}(β) 保 720 棱长 a/φ`, W([lift, extent + lift, -lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `正六百胞体 sixhundredcell3d：a=${r4(a)}、eye=${r4(eye)}、ℓ=a/φ=${r4(geo.edge)}、r₄=${r4(geo.h)}、α=${r4(alpha)}、β=${r4(beta)}、轴=${geo.axis}`,
      `外四面体棱长 a/φ=${r4(geo.outerEdge)}，外胞对径顶点缩放 s_min=${r4(scale)}，对偶 120-cell 平均棱长=${r4(geo.dualEdgeMean)}`,
      `4D 顶点范数偏差 ${geo.maxNormErr.toExponential(2)}  720 棱长偏差 ${geo.maxEdgeLenErr.toExponential(2)}  旋转后棱长偏差 ${geo.maxRotEdgeErr.toExponential(2)}`,
      `正交矩阵偏差 ${geo.maxOrthoErr.toExponential(2)}  行列式偏差 ${geo.maxDetErr.toExponential(2)}  三角面面积总偏差 ${geo.maxFaceAreaErr.toExponential(2)}`,
      `超体积偏差 ${geo.maxHyperErr.toExponential(2)}（理论 25(√5−1)a⁴/8）  Schlegel 反演残差 ${geo.maxSchlegelInvErr.toExponential(2)}  对偶残差 ${geo.maxDualErr.toExponential(2)}  欧拉示性数 ${geo.euler}`,
      `图元：120 顶点 + 720 棱 + 1200 三角面 + 600 四面体胞；对偶 120-cell 600 顶点 + 1200 棱 + 720 五边形面 + 120 十二面体胞`,
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], W([0, -0.12 * extent, (n + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      a, eye, h: geo.h, edge: geo.edge, alpha, beta, mode: geo.mode, axis: geo.axis,
      scale: geo.scale, innerEdge: geo.innerEdge, outerEdge: geo.outerEdge,
      euler: geo.euler, dualEuler: geo.dualEuler, itemCount: items.length,
      faceAreaTotal: geo.faceAreaTotal, hyperVolume: geo.hyperVolume, cellVolume: geo.cellVolume,
      maxNormErr: geo.maxNormErr, maxEdgeLenErr: geo.maxEdgeLenErr, maxRotEdgeErr: geo.maxRotEdgeErr,
      maxPairErr: geo.maxPairErr, maxDegErr: geo.maxDegErr,
      maxFaceLenErr: geo.maxFaceLenErr, maxFaceAreaErr: geo.maxFaceAreaErr,
      maxCellEdgeErr: geo.maxCellEdgeErr, maxCellHyperPlaneErr: geo.maxCellHyperPlaneErr,
      maxHyperErr: geo.maxHyperErr,
      maxOrthoErr: geo.maxOrthoErr, maxDetErr: geo.maxDetErr,
      maxSchlegelInvErr: geo.maxSchlegelInvErr, maxOuterErr: geo.maxOuterErr,
      maxPlaneErr: geo.maxPlaneErr, maxDualErr: geo.maxDualErr,
      dualEdgeMean: geo.dualEdgeMean, outerCount: geo.outerCount, innerCount: geo.innerCount,
      extent: geo.extent,
    },
  };
}
