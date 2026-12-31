/**
 * 立体画板「正二十四胞体（24-cell / icositetrachoron）的 3D Schlegel 投影与 4D 双旋转」
 * （twentyfourcell3d · D137 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（24-cell = D4 根系的 4D 自对偶正多胞体，取 4D 外接半径 a）：
 *   V = 24 顶点：8 个轴顶点 ±a·e₁..±a·e₄ 与 16 个半顶点 (a/2)(±1,±1,±1,±1)，
 *               全部满足 |p| = a；棱长恒 a ⇔ 4D 内积 p·q = a²/2；
 *   E = 96 棱（64 条轴-半 + 32 条半-半），每顶点度数 8；
 *   F = 96 正三角形面（边长 a、面积 √3·a²/4）；
 *   C = 24 正八面体胞（边长 a、3 体积 √2·a³/3、到原点距离 a/√2），
 *       4D 超体积 = 24·(1/4)·(√2·a³/3)·(a/√2) = 2a⁴；
 *   广义欧拉示性数 V − E + F − C = 24 − 96 + 96 − 24 = 0。
 *   自对偶：24 个胞心 cₖ 满足 |cₖ| = a/√2，构成旋转 45° 的 24-cell；
 *   √2·cₖ 的外接半径仍为 a、棱长仍为 a，计数 24/96/96/24 逐项自对偶互换。
 *
 *   4D 双旋转 R(α,β) = R_{xy}(α) ⊕ R_{zw}(β) 为正交变换，保 4D 内积、24 顶点范数 a 与 96 棱长 a。
 *
 *   Schlegel 投影：取外胞（顶点 a·e₁, a·e₂, (a/2)(1,1,±1,±1)）的单位法向 n=(1,1,0,0)/√2，
 *   外胞所在超平面 p·n = h = a/√2，4D 视点 E₄ = eye·a·n（eye ≥ 1.5 > 1 保证任意旋转后分母恒正），
 *   沿射线 E₄ + t(p − E₄) 投到该外胞超平面：
 *     t = (eye·a − a/√2)/(eye·a − p·n)，Q = E₄ + t(p − E₄)。
 *   取 n^⊥ 的正交基 b₁=(1,−1,0,0)/√2、b₂=(0,0,1,0)、b₃=(0,0,0,1)，
 *   因 E₄·bⱼ = 0，且 E₄ + (h)n = t(eye·a − p·n)n，故
 *     Q + (h)n = t(p − (p·n)n) ⇒ Π(p) = t·(p·b₁, p·b₂, p·b₃) ∈ R³。
 *   α=β=0 时外胞 6 顶点 t=1 投为棱长 a 的正八面体；对胞顶点 −p 投为
 *   Π(−p) = −s·Π(p)，缩放比 s = (√2·eye−1)/(√2·eye+1) < 1，形成反向内八面体；
 *   其余 12 顶点落在内外之间，构成完整的 24-cell Schlegel 线框。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. 24 顶点 4D 范数恒 a，96 条棱 4D 长恒 a（p·q = a²/2），每顶点 8 度；
 *   2. 96 正三角形面与 24 正八面体胞，超体积 2a⁴，广义欧拉示性数 0；
 *   3. 对偶 24/96/96/24 与 √2·胞心自对偶重合、棱长 a；
 *   4. R(α,β)ᵀR(α,β) = I₄、det = 1、保任意两点 4D 内积与 96 棱长；
 *   5. Schlegel 投影像落在 p·n = a/√2，外胞 t=1 与内外八面体反演比 −s；
 *   6. 任一脏输入整条原子拒绝、零副作用。
 *   与 tesseract3d（8-cell）、sixteencell3d（16-cell）、polyhedron3d（3D 正多面体）、
 *   dualpolyhedron3d（3D 对偶多面体）及 2D 图形严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;
const SQRT2 = Math.SQRT2;
const SQRT3 = Math.sqrt(3);
const INV_SQRT2 = 1 / SQRT2;

export const TWENTYFOURCELL_A_DEFAULT = 1;
export const TWENTYFOURCELL_A_MIN = 0.2;
export const TWENTYFOURCELL_A_MAX = 5;
export const TWENTYFOURCELL_EYE_DEFAULT = 4;
export const TWENTYFOURCELL_EYE_MIN = 1.5; // eye·a > a ≥ |p·n|（任意 4D 旋转）
export const TWENTYFOURCELL_EYE_MAX = 10;
export const TWENTYFOURCELL_ALPHA_DEFAULT = 0;
export const TWENTYFOURCELL_BETA_DEFAULT = 0;
export const TWENTYFOURCELL_ANGLE_MIN = 0;
export const TWENTYFOURCELL_ANGLE_MAX = TAU;
export const TWENTYFOURCELL_MODE_DEFAULT = 'both';
export const TWENTYFOURCELL_MODES = Object.freeze(['both', 'schlegel', 'rotation', 'skeleton']);
export const TWENTYFOURCELL_AXES = Object.freeze(['x', 'y', 'z']);
export const TWENTYFOURCELL_VERTEX_SIZE_DEFAULT = 0.085;
export const TWENTYFOURCELL_VERTEX_SIZE_MIN = 0.01;
export const TWENTYFOURCELL_VERTEX_SIZE_MAX = 1;
export const TWENTYFOURCELL_LABEL_LIFT_DEFAULT = 0.15;
export const TWENTYFOURCELL_FRAME_SCALE_DEFAULT = 0.35;
export const TWENTYFOURCELL_FRAME_SCALE_MIN = 0.1;
export const TWENTYFOURCELL_FRAME_SCALE_MAX = 2;
export const TWENTYFOURCELL_ROTATION_SEGMENTS = 48;
export const TWENTYFOURCELL_TOL = 1e-9;
export const TWENTYFOURCELL_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#f59e0b', '#7c3aed', '#22c55e', '#64748b', '#0ea5e9', '#d97706', '#222222',
]);

export const TWENTYFOURCELL_V = 24;
export const TWENTYFOURCELL_E = 96;
export const TWENTYFOURCELL_F = 96;
export const TWENTYFOURCELL_C = 24;
export const TWENTYFOURCELL_DUAL_V = 24;
export const TWENTYFOURCELL_DUAL_E = 96;
export const TWENTYFOURCELL_DUAL_F = 96;
export const TWENTYFOURCELL_DUAL_C = 24;

/** 外胞单位法向 n=(1,1,0,0)/√2 与 n^⊥ 的正交基。 */
export const TWENTYFOURCELL_N4 = Object.freeze([INV_SQRT2, INV_SQRT2, 0, 0]);
export const TWENTYFOURCELL_B4 = Object.freeze([
  Object.freeze([INV_SQRT2, -INV_SQRT2, 0, 0]),
  Object.freeze([0, 0, 1, 0]),
  Object.freeze([0, 0, 0, 1]),
]);
/** 外胞超平面 p·n = h·a 中的比例常数 h = 1/√2。 */
export const TWENTYFOURCELL_H_RATIO = INV_SQRT2;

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
export function dot3(p, q) { return p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; }
export function norm3(p) { return Math.sqrt(dot3(p, p)); }
export function cross3(p, q) {
  return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
}
export function r4Vec(p) { return p.map(r4); }

/* ------------------------------ 组合结构 ------------------------------ */

/**
 * 24 个顶点：索引 0..7 为轴顶点 ±a·eᵢ（k=2·axis+signBit，0→−a，1→+a）；
 * 索引 8..23 为半顶点 (a/2)(±1,±1,±1,±1)（位 j 为 1 → +a/2，否则 −a/2）。
 */
export function twentyfourcellVertices4(a) {
  const out = [];
  for (let k = 0; k < 8; k++) {
    const p = [0, 0, 0, 0];
    p[Math.floor(k / 2)] = (k % 2 === 0 ? -1 : 1) * a;
    out.push(p);
  }
  for (let k = 0; k < 16; k++) {
    out.push([0, 1, 2, 3].map((j) => (((k >> j) & 1) ? 1 : -1) * a / 2));
  }
  return out;
}

/** 24-cell 的边判据：4D 内积 p·q = a²/2 ⇔ 4D 距离 a。 */
export function twentyfourcellIsEdge(p, q, a, tol = TWENTYFOURCELL_TOL * a * a) {
  return Math.abs(dot4(p, q) - a * a / 2) <= tol;
}

/** 96 条棱（顶点索引对）。 */
export function twentyfourcellEdges4(a) {
  const V = twentyfourcellVertices4(a);
  const out = [];
  for (let i = 0; i < V.length; i++) {
    for (let j = i + 1; j < V.length; j++) if (twentyfourcellIsEdge(V[i], V[j], a)) out.push([i, j]);
  }
  return out;
}

/** 96 个正三角形面：棱图的全部 3-团。 */
export function twentyfourcellFaces4(a) {
  const V = twentyfourcellVertices4(a);
  const E = twentyfourcellEdges4(a);
  const adj = Array.from({ length: V.length }, () => new Set());
  for (const [i, j] of E) { adj[i].add(j); adj[j].add(i); }
  const out = [];
  for (let i = 0; i < V.length; i++) {
    for (let j = i + 1; j < V.length; j++) {
      if (!adj[i].has(j)) continue;
      for (let k = j + 1; k < V.length; k++) {
        if (adj[i].has(k) && adj[j].has(k)) out.push({ vertices: [i, j, k] });
      }
    }
  }
  return out;
}

/**
 * 24 个正八面体胞：由非邻接且内积为 0 的顶点对确定胞心 c=(p+q)/2，
 * 取所有满足 pₖ·c = |c|² 的 6 个顶点，去重后即得 24 个胞。
 */
export function twentyfourcellCells4(a) {
  const V = twentyfourcellVertices4(a);
  const tol = TWENTYFOURCELL_TOL * a * a;
  const seen = new Set();
  const out = [];
  for (let i = 0; i < V.length; i++) {
    for (let j = i + 1; j < V.length; j++) {
      if (Math.abs(dot4(V[i], V[j])) > tol) continue; // 内积 0 且非对径
      if (dist4(V[i], V[j]) < a) continue;
      const center4 = mul4(add4(V[i], V[j]), 0.5);
      const c2 = dot4(center4, center4);
      const vertices = [];
      for (let k = 0; k < V.length; k++) {
        if (Math.abs(dot4(V[k], center4) - c2) <= tol) vertices.push(k);
      }
      if (vertices.length !== 6) continue;
      const key = vertices.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ vertices, center4, normal4: mul4(center4, 1 / norm4(center4)) });
    }
  }
  return out;
}

/** 对偶 24-cell 的 24 顶点：√2·胞心（外接半径 a、棱长 a，自对偶重合）。 */
export function twentyfourcellDualVertices4(a) {
  return twentyfourcellCells4(a).map((c) => mul4(c.center4, SQRT2));
}

/** 对偶 24-cell 的 96 条棱（同一内积判据）。 */
export function twentyfourcellDualEdges4(a) {
  const D = twentyfourcellDualVertices4(a);
  const out = [];
  for (let i = 0; i < D.length; i++) {
    for (let j = i + 1; j < D.length; j++) if (twentyfourcellIsEdge(D[i], D[j], a)) out.push([i, j]);
  }
  return out;
}

/** 对偶 24-cell 的 96 个正三角形面。 */
export function twentyfourcellDualFaces4(a) {
  const D = twentyfourcellDualVertices4(a);
  const E = twentyfourcellDualEdges4(a);
  const adj = Array.from({ length: D.length }, () => new Set());
  for (const [i, j] of E) { adj[i].add(j); adj[j].add(i); }
  const out = [];
  for (let i = 0; i < D.length; i++) {
    for (let j = i + 1; j < D.length; j++) {
      if (!adj[i].has(j)) continue;
      for (let k = j + 1; k < D.length; k++) {
        if (adj[i].has(k) && adj[j].has(k)) out.push({ vertices: [i, j, k] });
      }
    }
  }
  return out;
}

/** Schlegel 投影中棱的角色：outer 外八面体 12 棱 / inner 内八面体 12 棱 / connector 其余 72 棱。 */
export function twentyfourcellEdgeRole(i, j, vertices4) {
  const h = norm4(vertices4[0]) * TWENTYFOURCELL_H_RATIO;
  const oi = Math.abs(dot4(vertices4[i], TWENTYFOURCELL_N4) - h) <= TWENTYFOURCELL_TOL * norm4(vertices4[0]);
  const oj = Math.abs(dot4(vertices4[j], TWENTYFOURCELL_N4) - h) <= TWENTYFOURCELL_TOL * norm4(vertices4[0]);
  if (oi && oj) return 'outer';
  const ii = Math.abs(dot4(vertices4[i], TWENTYFOURCELL_N4) + h) <= TWENTYFOURCELL_TOL * norm4(vertices4[0]);
  const ij = Math.abs(dot4(vertices4[j], TWENTYFOURCELL_N4) + h) <= TWENTYFOURCELL_TOL * norm4(vertices4[0]);
  if (ii && ij) return 'inner';
  return 'connector';
}

/* ------------------------------ 4D 旋转与投影 ------------------------------ */

/** 4D 双旋转 R_{xy}(α) ⊕ R_{zw}(β)。 */
export function twentyfourcellDoubleRotate4(p, alpha, beta) {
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
export function twentyfourcellRotationMatrix4(alpha, beta) {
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
 * Schlegel 投影：从 eye·a·n 投到外胞超平面 p·n = a/√2；
 * 返回在 n^⊥ 正交基 (b₁,b₂,b₃) 下的 3D 坐标。
 */
export function twentyfourcellSchlegelProject4(p, a, eye) {
  const d = eye * a;
  const h = a * TWENTYFOURCELL_H_RATIO;
  const denom = d - dot4(p, TWENTYFOURCELL_N4);
  if (!(denom > TWENTYFOURCELL_TOL * a)) return null;
  const t = (d - h) / denom;
  return TWENTYFOURCELL_B4.map((b) => t * dot4(p, b));
}

/** 由 3D 像重建 4D 投影像 Q（用于超平面残差校验）。 */
export function twentyfourcellSchlegelLift4(q3, a) {
  let out = mul4(TWENTYFOURCELL_N4, a * TWENTYFOURCELL_H_RATIO);
  for (let k = 0; k < 3; k++) out = add4(out, mul4(TWENTYFOURCELL_B4[k], q3[k]));
  return out;
}

/** α=β=0 时外/内八面体缩放比 s = (√2·eye−1)/(√2·eye+1)。 */
export function twentyfourcellSchlegelRatio(eye) {
  return (SQRT2 * eye - 1) / (SQRT2 * eye + 1);
}

/** 3D 坐标循环置换到画板轴系并平移 center（正交变换，保距离）。 */
export function twentyfourcellOrient(axis, center, p) {
  let q;
  if (axis === 'x') q = [p[1], p[2], p[0]];
  else if (axis === 'y') q = [p[2], p[0], p[1]];
  else q = [p[0], p[1], p[2]];
  return add3(center, q);
}

/** 4D 旋转平面 x/y 与 z/w 上的圆在 Schlegel 投影下的 3D 像。 */
export function twentyfourcellRotationPlanePoint(a, eye, plane, t) {
  const ang = TAU * t;
  const r = a * Math.cos(ang), s = a * Math.sin(ang);
  const p4 = plane === 'xy' ? [r, s, 0, 0] : [0, 0, r, s];
  return twentyfourcellSchlegelProject4(p4, a, eye);
}

/* ------------------------------ 不变量与几何 ------------------------------ */

export function twentyfourcellOrthogonalityError(alpha, beta) {
  const M = twentyfourcellRotationMatrix4(alpha, beta);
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

/** 96 个正三角形面残差（边长 a、面积 √3·a²/4）。 */
export function twentyfourcellFaceError(a, faces, vertices) {
  let maxLen = 0, maxArea = 0;
  const wantArea = SQRT3 * a * a / 4;
  for (const f of faces) {
    const pts = f.vertices.map((k) => vertices[k]);
    for (let k = 0; k < 3; k++) maxLen = Math.max(maxLen, Math.abs(dist4(pts[k], pts[(k + 1) % 3]) - a));
    const e1 = sub4(pts[1], pts[0]), e2 = sub4(pts[2], pts[0]);
    const area = 0.5 * Math.sqrt(Math.max(0, dot4(e1, e1) * dot4(e2, e2) - dot4(e1, e2) ** 2));
    maxArea = Math.max(maxArea, Math.abs(area - wantArea));
  }
  return { maxLen, maxArea };
}

/** 24 个正八面体胞残差、3 体积 √2·a³/3 与 4D 超体积 2a⁴。 */
export function twentyfourcellCellError(a, cells, vertices) {
  let maxEdge = 0, maxHyperPlane = 0, maxOpposite = 0;
  const wantVol3 = SQRT2 * a * a * a / 3;
  const h = a * INV_SQRT2;
  let hyperVolume = 0;
  for (const c of cells) {
    const pts = c.vertices.map((k) => vertices[k]);
    maxHyperPlane = Math.max(maxHyperPlane, Math.abs(dot4(c.center4, c.normal4) - h));
    for (let i = 0; i < pts.length; i++) {
      maxHyperPlane = Math.max(maxHyperPlane, Math.abs(dot4(pts[i], c.normal4) - h));
      for (let j = i + 1; j < pts.length; j++) {
        const d = dist4(pts[i], pts[j]);
        const isOpposite = Math.abs(dot4(sub4(pts[i], c.center4), sub4(pts[j], c.center4)) + a * a / 2) <= TWENTYFOURCELL_TOL * a * a;
        if (isOpposite) maxOpposite = Math.max(maxOpposite, Math.abs(d - SQRT2 * a));
        else maxEdge = Math.max(maxEdge, Math.abs(d - a));
      }
    }
    hyperVolume += (1 / 4) * wantVol3 * h;
  }
  return { maxEdge, maxHyperPlane, maxOpposite, hyperVolume, maxHyperErr: Math.abs(hyperVolume - 2 * a ** 4) };
}

/** 自对偶残差：对偶 24/96/96/24 与 √2·胞心重合、棱长 a。 */
export function twentyfourcellDualError(a, dual4, dualEdges4, dualFaces4, cells4) {
  let maxErr = Math.abs(dual4.length - 24) + Math.abs(dualEdges4.length - 96) + Math.abs(dualFaces4.length - 96);
  for (let k = 0; k < dual4.length; k++) {
    maxErr = Math.max(maxErr, dist4(dual4[k], mul4(cells4[k].center4, SQRT2)));
    maxErr = Math.max(maxErr, Math.abs(norm4(dual4[k]) - a));
  }
  for (const [i, j] of dualEdges4) maxErr = Math.max(maxErr, Math.abs(dist4(dual4[i], dual4[j]) - a));
  for (const f of dualFaces4) {
    const pts = f.vertices.map((k) => dual4[k]);
    for (let k = 0; k < 3; k++) maxErr = Math.max(maxErr, Math.abs(dist4(pts[k], pts[(k + 1) % 3]) - a));
  }
  return maxErr;
}

/** 纯几何解：一次算出全部不变量与默认图元所需的几何量。 */
export function twentyfourcellGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const a = cmd.a === undefined ? TWENTYFOURCELL_A_DEFAULT : num(cmd.a);
  if (a === null || a < TWENTYFOURCELL_A_MIN || a > TWENTYFOURCELL_A_MAX) {
    return { ok: false, error: `a 需为 ${TWENTYFOURCELL_A_MIN}~${TWENTYFOURCELL_A_MAX}` };
  }
  const eye = cmd.eye === undefined ? TWENTYFOURCELL_EYE_DEFAULT : num(cmd.eye);
  if (eye === null || eye < TWENTYFOURCELL_EYE_MIN || eye > TWENTYFOURCELL_EYE_MAX) {
    return { ok: false, error: `eye 需为 ${TWENTYFOURCELL_EYE_MIN}~${TWENTYFOURCELL_EYE_MAX}` };
  }
  const alpha = cmd.alpha === undefined ? TWENTYFOURCELL_ALPHA_DEFAULT : num(cmd.alpha);
  if (alpha === null || alpha < TWENTYFOURCELL_ANGLE_MIN || alpha > TWENTYFOURCELL_ANGLE_MAX) {
    return { ok: false, error: `alpha 需为 ${TWENTYFOURCELL_ANGLE_MIN}~${TWENTYFOURCELL_ANGLE_MAX}` };
  }
  const beta = cmd.beta === undefined ? TWENTYFOURCELL_BETA_DEFAULT : num(cmd.beta);
  if (beta === null || beta < TWENTYFOURCELL_ANGLE_MIN || beta > TWENTYFOURCELL_ANGLE_MAX) {
    return { ok: false, error: `beta 需为 ${TWENTYFOURCELL_ANGLE_MIN}~${TWENTYFOURCELL_ANGLE_MAX}` };
  }
  const mode = cmd.mode === undefined ? TWENTYFOURCELL_MODE_DEFAULT : cmd.mode;
  if (!TWENTYFOURCELL_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!TWENTYFOURCELL_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  const d = eye * a;
  const h = a * TWENTYFOURCELL_H_RATIO;
  const vertices4 = twentyfourcellVertices4(a);
  const edges4 = twentyfourcellEdges4(a);
  const faces4 = twentyfourcellFaces4(a);
  const cells4 = twentyfourcellCells4(a);
  const dual4 = twentyfourcellDualVertices4(a);
  const dualEdges4 = twentyfourcellDualEdges4(a);
  const dualFaces4 = twentyfourcellDualFaces4(a);

  const rotated4 = vertices4.map((p) => twentyfourcellDoubleRotate4(p, alpha, beta));
  const projected3 = rotated4.map((p) => twentyfourcellSchlegelProject4(p, a, eye));
  const schlegel3 = vertices4.map((p) => twentyfourcellSchlegelProject4(p, a, eye));
  const dualProjected3 = dual4.map((p) => twentyfourcellSchlegelProject4(twentyfourcellDoubleRotate4(p, alpha, beta), a, eye));
  const faceCenters4 = faces4.map((f) => mul4(
    f.vertices.reduce((acc, k) => add4(acc, vertices4[k]), [0, 0, 0, 0]), 1 / 3,
  ));
  const faceCenters3 = faceCenters4.map((p) => twentyfourcellSchlegelProject4(twentyfourcellDoubleRotate4(p, alpha, beta), a, eye));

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
    maxEdgeLenErr = Math.max(maxEdgeLenErr, Math.abs(dist4(vertices4[i], vertices4[j]) - a));
    maxRotEdgeErr = Math.max(maxRotEdgeErr, Math.abs(dist4(rotated4[i], rotated4[j]) - a));
  }
  for (const deg of degree) maxDegErr = Math.max(maxDegErr, Math.abs(deg - 8));

  const faceErr = twentyfourcellFaceError(a, faces4, vertices4);
  const cellErr = twentyfourcellCellError(a, cells4, vertices4);
  const ortho = twentyfourcellOrthogonalityError(alpha, beta);
  const scale = twentyfourcellSchlegelRatio(eye);

  let maxSchlegelInvErr = 0, maxPlaneErr = 0, maxOuterErr = 0;
  for (let i = 0; i < vertices4.length; i++) {
    const p = vertices4[i];
    if (Math.abs(dot4(p, TWENTYFOURCELL_N4) - h) <= TWENTYFOURCELL_TOL * a) {
      // 外胞顶点 t=1：Π(p) 恰等于 (p·b₁,p·b₂,p·b₃)
      for (let k = 0; k < 3; k++) maxOuterErr = Math.max(maxOuterErr, Math.abs(schlegel3[i][k] - dot4(p, TWENTYFOURCELL_B4[k])));
    }
    if (Math.abs(dot4(p, TWENTYFOURCELL_N4) + h) <= TWENTYFOURCELL_TOL * a) {
      // 内胞顶点 −p_out：Π(−p_out) = −s·Π(p_out)
      for (let k = 0; k < 3; k++) {
        maxSchlegelInvErr = Math.max(maxSchlegelInvErr,
          Math.abs(schlegel3[i][k] - scale * dot4(p, TWENTYFOURCELL_B4[k])));
      }
    }
  }
  for (const p of [...projected3, ...schlegel3, ...dualProjected3, ...faceCenters3]) {
    maxPlaneErr = Math.max(maxPlaneErr, Math.abs(dot4(twentyfourcellSchlegelLift4(p, a), TWENTYFOURCELL_N4) - h));
  }
  const maxDualErr = twentyfourcellDualError(a, dual4, dualEdges4, dualFaces4, cells4);

  const euler = vertices4.length - edges4.length + faces4.length - cells4.length;
  const outerEdge = a;
  const innerEdge = a * scale;
  const faceAreaTotal = 96 * SQRT3 * a * a / 4;
  const extent = Math.max(1, ...projected3.flat().map(Math.abs));

  return {
    ok: true, a, eye, d, h, alpha, beta, mode, axis, center: center.slice(),
    vertices4, edges4, faces4, cells4, dual4, dualEdges4, dualFaces4,
    rotated4, projected3, schlegel3, dualProjected3, faceCenters3,
    scale, innerEdge, outerEdge, extent, euler, faceAreaTotal,
    hyperVolume: cellErr.hyperVolume, cellVolume: SQRT2 * a ** 3 / 3,
    maxNormErr, maxEdgeLenErr, maxRotEdgeErr, maxPairErr, maxDegErr,
    maxFaceLenErr: faceErr.maxLen, maxFaceAreaErr: faceErr.maxArea,
    maxCellEdgeErr: cellErr.maxEdge, maxCellHyperPlaneErr: cellErr.maxHyperPlane,
    maxCellOppositeErr: cellErr.maxOpposite, maxHyperErr: cellErr.maxHyperErr,
    maxOrthoErr: ortho.err, maxDetErr: ortho.det,
    maxSchlegelInvErr, maxOuterErr, maxPlaneErr, maxDualErr,
  };
}

/* ------------------------------ 图元生成 ------------------------------ */

export function resolveTwentyfourcell3D(cmd, state) {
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

  const geo = twentyfourcellGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? TWENTYFOURCELL_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < TWENTYFOURCELL_VERTEX_SIZE_MIN || vertexSize > TWENTYFOURCELL_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${TWENTYFOURCELL_VERTEX_SIZE_MIN}~${TWENTYFOURCELL_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? TWENTYFOURCELL_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };
  const frameScale = cmd0.frameScale === undefined ? TWENTYFOURCELL_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < TWENTYFOURCELL_FRAME_SCALE_MIN || frameScale > TWENTYFOURCELL_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${TWENTYFOURCELL_FRAME_SCALE_MIN}~${TWENTYFOURCELL_FRAME_SCALE_MAX}` };
  }

  const rotating = Math.abs(geo.alpha) > TWENTYFOURCELL_TOL || Math.abs(geo.beta) > TWENTYFOURCELL_TOL;
  const modeDefaults = {
    asSchlegel: geo.mode === 'both' || geo.mode === 'schlegel' || geo.mode === 'skeleton',
    asRotation: geo.mode === 'rotation' || (geo.mode === 'both' && rotating),
    asDual: geo.mode === 'both' || geo.mode === 'rotation',
    asFaces: geo.mode === 'both',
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

  const prefix = cmd0.id === undefined ? 'twentyfourcell3d' : cmd0.id;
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

  const pal = TWENTYFOURCELL_COLORS;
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
  const W = (p) => r4Vec(twentyfourcellOrient(geo.axis, geo.center, p));
  const { a, eye, alpha, beta, edges4, dualEdges4, projected3, schlegel3, dualProjected3, faceCenters3, scale, extent, vertices4 } = geo;

  // 标准 Schlegel 线框：96 棱（外八面体 12 + 内八面体 12 + 72 连接棱）
  if (flags.asSchlegel) {
    for (const [i, j] of edges4) {
      const role = twentyfourcellEdgeRole(i, j, vertices4);
      const col = role === 'inner' ? innerColor : role === 'outer' ? outerColor : connectorColor;
      items.push(mkLine(nextId(`${stem}_sch_${i}_${j}`), W(schlegel3[i]), W(schlegel3[j]), col));
    }
  }

  // 4D 双旋转后的投影线框（96 棱）
  if (flags.asRotation) {
    for (const [i, j] of edges4) {
      const col = twentyfourcellEdgeRole(i, j, vertices4) === 'connector' ? connectorColor : rotationColor;
      items.push(mkLine(nextId(`${stem}_rot_${i}_${j}`), W(projected3[i]), W(projected3[j]), col));
    }
  }

  // 自对偶 24-cell（24 个胞心 × √2 + 96 棱）
  if (flags.asDual) {
    for (const [i, j] of dualEdges4) {
      items.push(mkLine(nextId(`${stem}_dual_${i}_${j}`), W(dualProjected3[i]), W(dualProjected3[j]), dualColor));
    }
    dualProjected3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_dp${k}`), W(p), dualColor, vertexSize * 0.7)));
  }

  // 96 个正三角形面的中心投影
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
      const segs = TWENTYFOURCELL_ROTATION_SEGMENTS;
      let prev = W(twentyfourcellRotationPlanePoint(a, eye, plane, 0));
      for (let k = 1; k <= segs; k++) {
        const cur = W(twentyfourcellRotationPlanePoint(a, eye, plane, k / segs));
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

  // 24 个投影顶点 + 3D 投影中心 O₃
  if (flags.asPoints) {
    projected3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_v${k}`), W(p), pointColor, vertexSize)));
    items.push(mkPoint(nextId(`${stem}_o`), W([0, 0, 0]), axisColor, vertexSize * 0.9));
  }

  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lC`), '正二十四胞体 24-cell：24 顶点 / 96 棱 / 96 正三角面 / 24 正八面体胞，自对偶且广义欧拉示性数 24−96+96−24=0', W([extent + lift, lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lS`), `Schlegel 投影：外胞 p·n=a/√2（n=(1,1,0,0)/√2），视点 eye·a·n，内外八面体反演比 −s，s=(√2·eye−1)/(√2·eye+1)=${r4(scale)}`, W([-extent - lift, -lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lD`), `自对偶 24-cell：24 胞心 √2·c 仍为外接半径 a、棱长 a 的 24-cell；4D 超体积 2a⁴，4D 双旋转 R_{xy}(α)⊕R_{zw}(β) 保 96 棱长 a`, W([lift, extent + lift, -lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `正二十四胞体 twentyfourcell3d：a=${r4(a)}、eye=${r4(eye)}、d=${r4(geo.d)}、α=${r4(alpha)}、β=${r4(beta)}、轴=${geo.axis}`,
      `外八面体棱长 a=${r4(geo.outerEdge)}，内八面体棱长 a·s=${r4(geo.innerEdge)}（s=${r4(scale)}，反向共线）`,
      `4D 顶点范数偏差 ${geo.maxNormErr.toExponential(2)}  96 棱长偏差 ${geo.maxEdgeLenErr.toExponential(2)}  旋转后棱长偏差 ${geo.maxRotEdgeErr.toExponential(2)}`,
      `正交矩阵偏差 ${geo.maxOrthoErr.toExponential(2)}  行列式偏差 ${geo.maxDetErr.toExponential(2)}  三角面面积总偏差 ${geo.maxFaceAreaErr.toExponential(2)}`,
      `超体积偏差 ${geo.maxHyperErr.toExponential(2)}（理论 2a⁴）  Schlegel 反演残差 ${geo.maxSchlegelInvErr.toExponential(2)}  自对偶残差 ${geo.maxDualErr.toExponential(2)}  欧拉示性数 ${geo.euler}`,
      `图元：24 顶点 + 96 棱 + 96 三角面 + 24 八面体胞；自对偶 24 顶点 + 96 棱 + 96 面 + 24 胞`,
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], W([0, -0.12 * extent, (n + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      a, eye, d: geo.d, alpha, beta, mode: geo.mode, axis: geo.axis,
      scale: geo.scale, innerEdge: geo.innerEdge, outerEdge: geo.outerEdge,
      euler: geo.euler, itemCount: items.length,
      faceAreaTotal: geo.faceAreaTotal, hyperVolume: geo.hyperVolume, cellVolume: geo.cellVolume,
      maxNormErr: geo.maxNormErr, maxEdgeLenErr: geo.maxEdgeLenErr, maxRotEdgeErr: geo.maxRotEdgeErr,
      maxPairErr: geo.maxPairErr, maxDegErr: geo.maxDegErr,
      maxFaceLenErr: geo.maxFaceLenErr, maxFaceAreaErr: geo.maxFaceAreaErr,
      maxCellEdgeErr: geo.maxCellEdgeErr, maxCellHyperPlaneErr: geo.maxCellHyperPlaneErr,
      maxCellOppositeErr: geo.maxCellOppositeErr, maxHyperErr: geo.maxHyperErr,
      maxOrthoErr: geo.maxOrthoErr, maxDetErr: geo.maxDetErr,
      maxSchlegelInvErr: geo.maxSchlegelInvErr, maxOuterErr: geo.maxOuterErr,
      maxPlaneErr: geo.maxPlaneErr, maxDualErr: geo.maxDualErr, extent: geo.extent,
    },
  };
}
