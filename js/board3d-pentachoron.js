/**
 * 立体画板「正五胞体（5-cell / 4-simplex / pentachoron）的 3D Schlegel 投影与 4D 双旋转」
 * （pentachoron3d · D142 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（4 维正则单形 Δ₄ = conv{u₀,...,u₄}，外接 4D 半径 a、重心在原点）：
 *   取 1₅^⊥ 的标准正交基
 *     b₁=(1,−1,0,0,0)/√2、b₂=(1,1,−2,0,0)/√6、b₃=(1,1,1,−3,0)/√12、b₄=(1,1,1,1,−4)/√20，
 *   把 5D 单形顶点 e_i−(1/5)·1₅ 投影到 R⁴ 并缩放 s=a√5/2：
 *     u_i = s·(e_i·b₁, e_i·b₂, e_i·b₃, e_i·b₄)，i=0..4。
 *   逐项即：
 *     u₀ = s·( 1/√2,  1/√6,  1/√12, 1/√20)
 *     u₁ = s·(−1/√2,  1/√6,  1/√12, 1/√20)
 *     u₂ = s·( 0,    −2/√6,  1/√12, 1/√20)
 *     u₃ = s·( 0,      0,    −3/√12, 1/√20)
 *     u₄ = s·( 0,      0,      0,   −4/√20) = (0,0,0,−a)。
 *   于是 |u_i| = a、u_i·u_j = −a²/4 (i≠j)、Σu_i = 0；
 *   V = 5 顶点，E = C(5,2) = 10 棱（4D 长 ℓ = a√(5/2) ≈ 1.5811388a），
 *   F = C(5,3) = 10 正三角形面（边长 ℓ、面积 5√3 a²/8），
 *   C = C(5,4) = 5 正四面体胞（边长 ℓ、3 体积 ℓ³/(6√2) = 5√5 a³/24），
 *   广义欧拉示性数 V − E + F − C = 5 − 10 + 10 − 5 = 0；
 *   胞 j（省去 u_j）的超平面 p·n_j = −a/4（n_j = u_j/a 为单位法向），
 *   故胞心 = −u_j/4，4D 超体积 = (1/4)·Σ_cells h·V₃ = (1/4)·5·(a/4)·(5√5 a³/24) = 25√5 a⁴/384 ≈ 0.1455644a⁴，
 *   与标准闭式 (√5/96)·ℓ⁴ 完全一致。
 *
 *   自对偶：5 个胞心 −u_j/4 归一化至半径 a 得对偶顶点 −u_j（即中心反演 −I₄ 的像），
 *   故 5-cell 自对偶，计数 5/10/10/5 与 5/10/10/5 逐项互换。
 *
 *   4D 双旋转 R(α,β) = R_{xy}(α) ⊕ R_{zw}(β) 为正交变换，det = 1，
 *   保任意两点内积、5 顶点范数 a、u_i·u_j = −a²/4 与 10 棱长 ℓ。
 *
 *   Schlegel 投影：取外胞 j=4（顶点 u₀..u₃）与对顶点 u₄，外胞超平面 p·n = −a/4，
 *   其中 n = −e_w = (0,0,0,−1) 恰指 u₄ 方向；4D 视点 E₄ = eye·a·n = (0,0,0,−eye·a)
 *   （eye ≥ 1.25 > 1 保证任意旋转后 |p·n| ≤ a < eye·a，分母恒正），
 *   沿射线 E₄ + t(p − E₄) 投到 p·n = −a/4（即 w = a/4）：
 *     t = (eye·a + a/4)/(eye·a − p·n) = (eye + 1/4)/(eye + p_w/a)，
 *     Π(p) = t·(p_x, p_y, p_z) ∈ R³。
 *   α=β=0 时：外胞 4 顶点 t = 1，投为边长 ℓ 的正四面体（外接半径 a√15/4）；
 *   对顶点 u₄ 投为外四面体的重心 O₃ = (0,0,0)，4 条连接棱径向连向 O₃，
 *   连接棱长 = 外四面体外接半径 = a√15/4。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. 5 顶点 4D 范数恒 a，重心为 0，两两内积恒 −a²/4，10 棱长恒 a√(5/2)；
 *   2. 10 三角面正三角形、5 胞正四面体、超体积 25√5 a⁴/384、欧拉示性数 0；
 *   3. R(α,β)ᵀR(α,β) = I₄、det = 1、保内积与 10 棱长；
 *   4. α=β=0 时外胞 4 顶点投影 t=1、对顶点投影为外四面体重心 O₃、连接棱长 a√15/4；
 *   5. 全部 Schlegel 像 lift 回 4D 后落在超平面 w = a/4（即 p·n = −a/4）；
 *   6. 自对偶顶点 −u_j = 4·胞心、5/10/10/5 计数与棱长 ℓ 逐项重合；
 *   7. 任一脏输入整条原子拒绝、零副作用。
 *   与 tesseract3d / sixteencell3d / twentyfourcell3d / sixhundredcell3d /
 *   onehundredtwentycell3d（其余 5 个 4D 凸正多胞体）及 3D 正多面体严格区分；
 *   至此 6 个 4D 凸正多胞体 Schlegel 投影家族闭环。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;
const SQRT2 = Math.SQRT2;
const SQRT3 = Math.sqrt(3);
const SQRT5 = Math.sqrt(5);
const EDGE_RATIO = Math.sqrt(5 / 2); // ℓ = a√(5/2)
const OUTER_RADIUS_RATIO = Math.sqrt(15) / 4; // a√15/4

export const PENTACHORON_A_DEFAULT = 1;
export const PENTACHORON_A_MIN = 0.2;
export const PENTACHORON_A_MAX = 5;
export const PENTACHORON_EYE_DEFAULT = 3;
export const PENTACHORON_EYE_MIN = 1.25; // eye·a > a ≥ |p·n|（任意 4D 旋转）
export const PENTACHORON_EYE_MAX = 10;
export const PENTACHORON_ALPHA_DEFAULT = 0;
export const PENTACHORON_BETA_DEFAULT = 0;
export const PENTACHORON_ANGLE_MIN = 0;
export const PENTACHORON_ANGLE_MAX = TAU;
export const PENTACHORON_MODE_DEFAULT = 'both';
export const PENTACHORON_MODES = Object.freeze(['both', 'schlegel', 'rotation', 'skeleton']);
export const PENTACHORON_AXES = Object.freeze(['x', 'y', 'z']);
export const PENTACHORON_VERTEX_SIZE_DEFAULT = 0.09;
export const PENTACHORON_VERTEX_SIZE_MIN = 0.01;
export const PENTACHORON_VERTEX_SIZE_MAX = 1;
export const PENTACHORON_LABEL_LIFT_DEFAULT = 0.15;
export const PENTACHORON_FRAME_SCALE_DEFAULT = 0.35;
export const PENTACHORON_FRAME_SCALE_MIN = 0.1;
export const PENTACHORON_FRAME_SCALE_MAX = 2;
export const PENTACHORON_ROTATION_SEGMENTS = 48;
export const PENTACHORON_TOL = 1e-9;
export const PENTACHORON_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#f59e0b', '#7c3aed', '#22c55e', '#64748b', '#0ea5e9', '#d97706', '#222222',
]);

export const PENTACHORON_V = 5;
export const PENTACHORON_E = 10;
export const PENTACHORON_F = 10;
export const PENTACHORON_C = 5;
export const PENTACHORON_DUAL_V = 5;
export const PENTACHORON_DUAL_E = 10;
export const PENTACHORON_DUAL_F = 10;
export const PENTACHORON_DUAL_C = 5;
export const PENTACHORON_EDGE_RATIO = EDGE_RATIO;
export const PENTACHORON_OUTER_RADIUS_RATIO = OUTER_RADIUS_RATIO;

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
 * 5 个 4D 顶点：1₅^⊥ 标准正交基投影 × (a√5/2)。
 * 满足 |u_i| = a、u_i·u_j = −a²/4 (i≠j)、Σu_i = 0、u₄ = (0,0,0,−a)。
 */
export function pentachoronVertices4(a) {
  const s = a * SQRT5 / 2;
  const c1 = 1 / SQRT2, c2 = 1 / Math.sqrt(6), c3 = 1 / Math.sqrt(12), c4 = 1 / Math.sqrt(20);
  return [
    [s * c1, s * c2, s * c3, s * c4],
    [-s * c1, s * c2, s * c3, s * c4],
    [0, -2 * s * c2, s * c3, s * c4],
    [0, 0, -3 * s * c3, s * c4],
    [0, 0, 0, -4 * s * c4],
  ];
}

/** 10 条棱：5 个顶点全部两两相连（4D 长 a√(5/2)）。 */
export function pentachoronEdges4() {
  const out = [];
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) out.push([i, j]);
  return out;
}

/** 10 个正三角形面：C(5,3) 个三元组。 */
export function pentachoronFaces4() {
  const faces = [];
  for (let i = 0; i < 5; i++) {
    for (let j = i + 1; j < 5; j++) {
      for (let k = j + 1; k < 5; k++) faces.push({ vertices: [i, j, k], omit: [0, 1, 2, 3, 4].filter((x) => x !== i && x !== j && x !== k) });
    }
  }
  return faces;
}

/** 5 个正四面体胞：胞 j 省去顶点 u_j，胞心 −u_j/4、内向单位法向 u_j/a。 */
export function pentachoronCells4(a) {
  const vertices4 = pentachoronVertices4(a);
  const cells = [];
  for (let j = 0; j < 5; j++) {
    const vertices = [0, 1, 2, 3, 4].filter((k) => k !== j);
    const center4 = mul4(vertices4[j], -1 / 4);
    const unitNormal4 = mul4(vertices4[j], 1 / a);
    cells.push({ omit: j, vertices, center4, unitNormal4 });
  }
  return cells;
}

/** 自对偶顶点 −u_j（= 胞心 × 4，归一化到半径 a）。 */
export function pentachoronDualVertices4(a) {
  return pentachoronVertices4(a).map((p) => mul4(p, -1));
}

/** 自对偶棱与面：与原 5-cell 同构（中心反演 −I₄ 保距）。 */
export function pentachoronDualEdges4() { return pentachoronEdges4(); }
export function pentachoronDualFaces4() { return pentachoronFaces4(); }

/** α=β=0 时一条棱的角色：outer（外胞 u₀..u₃ 的 6 棱）/ connector（4 条径向连接棱）。 */
export function pentachoronEdgeRole(i, j) {
  return (i < 4 && j < 4) ? 'outer' : 'connector';
}

/* ------------------------------ 4D 旋转与投影 ------------------------------ */

/** 4D 双旋转 R_{xy}(α) ⊕ R_{zw}(β)。 */
export function pentachoronDoubleRotate4(p, alpha, beta) {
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
export function pentachoronRotationMatrix4(alpha, beta) {
  const ca = Math.cos(alpha), sa = Math.sin(alpha);
  const cb = Math.cos(beta), sb = Math.sin(beta);
  return [
    [ca, -sa, 0, 0],
    [sa, ca, 0, 0],
    [0, 0, cb, -sb],
    [0, 0, sb, cb],
  ];
}

/** Schlegel 投影法向 n = −e_w（指向对顶点 u₄ = −a·e_w）；外胞超平面 p·n = −a/4 ⇔ w = a/4。 */
export const PENTACHORON_N4 = Object.freeze([0, 0, 0, -1]);
export const PENTACHORON_B4 = Object.freeze([
  Object.freeze([1, 0, 0, 0]),
  Object.freeze([0, 1, 0, 0]),
  Object.freeze([0, 0, 1, 0]),
]);

/**
 * Schlegel 投影：从 E₄ = eye·a·n 投到超平面 p·n = −a/4，返回 3D 像 t·(p_x,p_y,p_z)。
 */
export function pentachoronSchlegelProject4(p, a, eye) {
  const d = eye * a;
  const h = dot4(p, PENTACHORON_N4);
  const denom = d - h;
  if (!(denom > PENTACHORON_TOL * a)) return null;
  const t = (d + a / 4) / denom;
  return [t * p[0], t * p[1], t * p[2]];
}

/** 由 3D 像重建 4D 投影像 Q = (q_x, q_y, q_z, a/4)。 */
export function pentachoronSchlegelLift4(q3, a) {
  return [q3[0], q3[1], q3[2], a / 4];
}

/** α=β=0 时内顶点 u₄ 的投影参数 t = (4eye+1)/(4eye−4)。 */
export function pentachoronSchlegelRatio(eye) { return (4 * eye + 1) / (4 * eye - 4); }

/** 3D 坐标循环置换到画板轴系并平移 center（正交变换，保距离）。 */
export function pentachoronOrient(axis, center, p) {
  let q;
  if (axis === 'x') q = [p[1], p[2], p[0]];
  else if (axis === 'y') q = [p[2], p[0], p[1]];
  else q = [p[0], p[1], p[2]];
  return add3(center, q);
}

/** 4D 旋转平面 x/y 与 z/w 上的圆在 Schlegel 投影下的 3D 像。 */
export function pentachoronRotationPlanePoint(a, eye, plane, t) {
  const ang = TAU * t;
  const r = a * Math.cos(ang), s = a * Math.sin(ang);
  const p4 = plane === 'xy' ? [r, s, 0, 0] : [0, 0, r, s];
  return pentachoronSchlegelProject4(p4, a, eye);
}

/* ------------------------------ 不变量与几何 ------------------------------ */

export function pentachoronOrthogonalityError(alpha, beta) {
  const M = pentachoronRotationMatrix4(alpha, beta);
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

/** 10 个三角面正三角形残差（边长 a√(5/2)、面积 5√3 a²/8）。 */
export function pentachoronFaceError(a, faces, vertices) {
  let maxLen = 0, maxArea = 0;
  const want = EDGE_RATIO * a, wantArea = 5 * SQRT3 * a * a / 8;
  for (const f of faces) {
    const pts = f.vertices.map((k) => vertices[k]);
    for (let k = 0; k < 3; k++) maxLen = Math.max(maxLen, Math.abs(dist4(pts[k], pts[(k + 1) % 3]) - want));
    const e1 = sub4(pts[1], pts[0]), e2 = sub4(pts[2], pts[0]);
    const g11 = dot4(e1, e1), g12 = dot4(e1, e2), g22 = dot4(e2, e2);
    const area = 0.5 * Math.sqrt(Math.max(0, g11 * g22 - g12 * g12));
    maxArea = Math.max(maxArea, Math.abs(area - wantArea));
  }
  return { maxLen, maxArea };
}

/** 5 个正四面体胞残差、超平面残差与 4D 超体积 25√5 a⁴/384。 */
export function pentachoronCellError(a, cells, vertices) {
  let maxEdge = 0, maxHyperPlane = 0;
  const want = EDGE_RATIO * a;
  const cellVolume = 5 * SQRT5 * a ** 3 / 24;
  // 散度公式 V₄ = (1/4)·Σ_facets h·V₃，h = a/4（原点到每个胞超平面的距离）
  const hyperVolume = (1 / 4) * cells.length * (a / 4) * cellVolume;
  for (const c of cells) {
    const pts = c.vertices.map((k) => vertices[k]);
    maxHyperPlane = Math.max(maxHyperPlane, Math.abs(dot4(c.center4, c.unitNormal4) + a / 4));
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        maxEdge = Math.max(maxEdge, Math.abs(dist4(pts[i], pts[j]) - want));
        maxHyperPlane = Math.max(maxHyperPlane, Math.abs(dot4(pts[i], c.unitNormal4) + a / 4));
      }
    }
  }
  return { maxEdge, maxHyperPlane, hyperVolume, cellVolume, maxHyperErr: Math.abs(hyperVolume - 25 * SQRT5 * a ** 4 / 384) };
}

/** 自对偶校验：−u_j = 4·胞心、5/10/10/5 计数与棱长 ℓ 逐项重合。 */
export function pentachoronDualError(a, dual4, dualEdges4, dualFaces4, cells4) {
  let maxErr = Math.abs(dual4.length - 5) + Math.abs(dualEdges4.length - 10) + Math.abs(dualFaces4.length - 10);
  for (let k = 0; k < 5; k++) {
    maxErr = Math.max(maxErr, Math.abs(norm4(dual4[k]) - a));
    maxErr = Math.max(maxErr, dist4(dual4[k], mul4(cells4[k].center4, 4))); // 自对偶：对偶顶点 = 4×胞心
  }
  const want = EDGE_RATIO * a;
  for (let i = 0; i < 5; i++) {
    for (let j = i + 1; j < 5; j++) {
      maxErr = Math.max(maxErr, Math.abs(dist4(dual4[i], dual4[j]) - want));
      maxErr = Math.max(maxErr, Math.abs(dot4(dual4[i], dual4[j]) + a * a / 4));
    }
  }
  return maxErr;
}

/** 纯几何解：一次算出全部不变量与默认图元所需的几何量。 */
export function pentachoronGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const a = cmd.a === undefined ? PENTACHORON_A_DEFAULT : num(cmd.a);
  if (a === null || a < PENTACHORON_A_MIN || a > PENTACHORON_A_MAX) {
    return { ok: false, error: `a 需为 ${PENTACHORON_A_MIN}~${PENTACHORON_A_MAX}` };
  }
  const eye = cmd.eye === undefined ? PENTACHORON_EYE_DEFAULT : num(cmd.eye);
  if (eye === null || eye < PENTACHORON_EYE_MIN || eye > PENTACHORON_EYE_MAX) {
    return { ok: false, error: `eye 需为 ${PENTACHORON_EYE_MIN}~${PENTACHORON_EYE_MAX}` };
  }
  const alpha = cmd.alpha === undefined ? PENTACHORON_ALPHA_DEFAULT : num(cmd.alpha);
  if (alpha === null || alpha < PENTACHORON_ANGLE_MIN || alpha > PENTACHORON_ANGLE_MAX) {
    return { ok: false, error: `alpha 需为 ${PENTACHORON_ANGLE_MIN}~${PENTACHORON_ANGLE_MAX}` };
  }
  const beta = cmd.beta === undefined ? PENTACHORON_BETA_DEFAULT : num(cmd.beta);
  if (beta === null || beta < PENTACHORON_ANGLE_MIN || beta > PENTACHORON_ANGLE_MAX) {
    return { ok: false, error: `beta 需为 ${PENTACHORON_ANGLE_MIN}~${PENTACHORON_ANGLE_MAX}` };
  }
  const mode = cmd.mode === undefined ? PENTACHORON_MODE_DEFAULT : cmd.mode;
  if (!PENTACHORON_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!PENTACHORON_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  const d = eye * a;
  const vertices4 = pentachoronVertices4(a);
  const edges4 = pentachoronEdges4();
  const faces4 = pentachoronFaces4();
  const cells4 = pentachoronCells4(a);
  const dual4 = pentachoronDualVertices4(a);
  const dualEdges4 = pentachoronDualEdges4();
  const dualFaces4 = pentachoronDualFaces4();

  const rotated4 = vertices4.map((p) => pentachoronDoubleRotate4(p, alpha, beta));
  const dualRotated4 = dual4.map((p) => pentachoronDoubleRotate4(p, alpha, beta));
  const projected3 = rotated4.map((p) => pentachoronSchlegelProject4(p, a, eye));
  const schlegel3 = vertices4.map((p) => pentachoronSchlegelProject4(p, a, eye));
  const dualProjected3 = dualRotated4.map((p) => pentachoronSchlegelProject4(p, a, eye));
  const faceCenters4 = faces4.map((f) => mul4(f.vertices.reduce((acc, k) => add4(acc, vertices4[k]), [0, 0, 0, 0]), 1 / 3));
  const faceCenters3 = faceCenters4.map((p) => pentachoronSchlegelProject4(pentachoronDoubleRotate4(p, alpha, beta), a, eye));

  if (projected3.some((p) => !p) || schlegel3.some((p) => !p) || dualProjected3.some((p) => !p) || faceCenters3.some((p) => !p)) {
    return { ok: false, error: 'Schlegel 投影奇异（视点过近）' };
  }

  let maxNormErr = 0, maxBaryErr = 0, maxPairErr = 0, maxEdgeLenErr = 0, maxRotEdgeErr = 0;
  const bary = vertices4.reduce((acc, p) => add4(acc, p), [0, 0, 0, 0]);
  maxBaryErr = norm4(bary);
  for (let i = 0; i < 5; i++) {
    maxNormErr = Math.max(maxNormErr, Math.abs(norm4(vertices4[i]) - a));
    maxNormErr = Math.max(maxNormErr, Math.abs(norm4(rotated4[i]) - a));
    for (let j = i + 1; j < 5; j++) {
      maxPairErr = Math.max(maxPairErr, Math.abs(dot4(vertices4[i], vertices4[j]) + a * a / 4));
      maxPairErr = Math.max(maxPairErr, Math.abs(dot4(rotated4[i], rotated4[j]) + a * a / 4));
    }
  }
  for (const [i, j] of edges4) {
    maxEdgeLenErr = Math.max(maxEdgeLenErr, Math.abs(dist4(vertices4[i], vertices4[j]) - EDGE_RATIO * a));
    maxRotEdgeErr = Math.max(maxRotEdgeErr, Math.abs(dist4(rotated4[i], rotated4[j]) - EDGE_RATIO * a));
  }

  const faceErr = pentachoronFaceError(a, faces4, vertices4);
  const cellErr = pentachoronCellError(a, cells4, vertices4);
  const ortho = pentachoronOrthogonalityError(alpha, beta);

  let maxSchlegelOuterErr = 0, maxSchlegelCenterErr = 0, maxPlaneErr = 0;
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 3; k++) maxSchlegelOuterErr = Math.max(maxSchlegelOuterErr, Math.abs(schlegel3[i][k] - vertices4[i][k]));
  }
  maxSchlegelCenterErr = norm3(schlegel3[4]);
  for (const p of [...projected3, ...schlegel3, ...dualProjected3, ...faceCenters3]) {
    maxPlaneErr = Math.max(maxPlaneErr, Math.abs(dot4(pentachoronSchlegelLift4(p, a), PENTACHORON_N4) + a / 4));
  }
  const maxDualErr = pentachoronDualError(a, dual4, dualEdges4, dualFaces4, cells4);

  const euler = vertices4.length - edges4.length + faces4.length - cells4.length;
  const outerRadius = OUTER_RADIUS_RATIO * a;
  const extent = Math.max(1, ...projected3.flat().map(Math.abs));

  return {
    ok: true, a, eye, d, alpha, beta, mode, axis, center: center.slice(),
    vertices4, edges4, faces4, cells4, dual4, dualEdges4, dualFaces4,
    rotated4, projected3, schlegel3, dualProjected3, faceCenters3,
    outerRadius, extent, euler,
    edgeLength: EDGE_RATIO * a, cellVolume: cellErr.cellVolume, hyperVolume: cellErr.hyperVolume,
    faceAreaTotal: 10 * 5 * SQRT3 * a * a / 8,
    maxNormErr, maxBaryErr, maxPairErr, maxEdgeLenErr, maxRotEdgeErr,
    maxFaceLenErr: faceErr.maxLen, maxFaceAreaErr: faceErr.maxArea,
    maxCellEdgeErr: cellErr.maxEdge, maxCellHyperPlaneErr: cellErr.maxHyperPlane,
    maxHyperErr: cellErr.maxHyperErr,
    maxOrthoErr: ortho.err, maxDetErr: ortho.det,
    maxSchlegelOuterErr, maxSchlegelCenterErr, maxPlaneErr, maxDualErr,
  };
}

/* ------------------------------ 图元生成 ------------------------------ */

export function resolvePentachoron3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'outerColor', 'connectorColor', 'rotationColor', 'dualColor',
    'axisColor', 'frameColor', 'pointColor', 'labelColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = pentachoronGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? PENTACHORON_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < PENTACHORON_VERTEX_SIZE_MIN || vertexSize > PENTACHORON_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${PENTACHORON_VERTEX_SIZE_MIN}~${PENTACHORON_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? PENTACHORON_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };
  const frameScale = cmd0.frameScale === undefined ? PENTACHORON_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < PENTACHORON_FRAME_SCALE_MIN || frameScale > PENTACHORON_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${PENTACHORON_FRAME_SCALE_MIN}~${PENTACHORON_FRAME_SCALE_MAX}` };
  }

  const rotating = Math.abs(geo.alpha) > PENTACHORON_TOL || Math.abs(geo.beta) > PENTACHORON_TOL;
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

  const prefix = cmd0.id === undefined ? 'pentachoron3d' : cmd0.id;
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

  const pal = PENTACHORON_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const outerColor = color(cmd0.outerColor !== undefined ? cmd0.outerColor : colors[0], pal[0]);
  const connectorColor = color(cmd0.connectorColor !== undefined ? cmd0.connectorColor : colors[1], pal[1]);
  const rotationColor = color(cmd0.rotationColor !== undefined ? cmd0.rotationColor : colors[2], pal[2]);
  const dualColor = color(cmd0.dualColor !== undefined ? cmd0.dualColor : colors[3], pal[3]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[4], pal[4]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[5], pal[5]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[6], pal[6]);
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
  const W = (p) => r4Vec(pentachoronOrient(geo.axis, geo.center, p));
  const { a, eye, alpha, beta, edges4, dualEdges4, projected3, schlegel3, dualProjected3, faceCenters3, extent } = geo;

  // 标准 Schlegel 线框：外胞正四面体 6 棱 + 4 条径向连接棱
  if (flags.asSchlegel) {
    for (const [i, j] of edges4) {
      const col = pentachoronEdgeRole(i, j) === 'outer' ? outerColor : connectorColor;
      items.push(mkLine(nextId(`${stem}_sch_${i}_${j}`), W(schlegel3[i]), W(schlegel3[j]), col));
    }
  }

  // 4D 双旋转后的投影线框（10 棱）
  if (flags.asRotation) {
    for (const [i, j] of edges4) {
      const col = pentachoronEdgeRole(i, j) === 'connector' ? connectorColor : rotationColor;
      items.push(mkLine(nextId(`${stem}_rot_${i}_${j}`), W(projected3[i]), W(projected3[j]), col));
    }
  }

  // 自对偶 5-cell（−u_i）：5 顶点 + 10 棱，与原 5-cell 中心反演重合
  if (flags.asDual) {
    for (const [i, j] of dualEdges4) {
      items.push(mkLine(nextId(`${stem}_dual_${i}_${j}`), W(dualProjected3[i]), W(dualProjected3[j]), dualColor));
    }
    dualProjected3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_dp${k}`), W(p), dualColor, vertexSize * 0.7)));
  }

  // 10 个正三角形面的中心投影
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
      const segs = PENTACHORON_ROTATION_SEGMENTS;
      let prev = W(pentachoronRotationPlanePoint(a, eye, plane, 0));
      for (let k = 1; k <= segs; k++) {
        const cur = W(pentachoronRotationPlanePoint(a, eye, plane, k / segs));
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

  // 5 个投影顶点 + 3D 投影中心 O₃（亦为对顶点 u₄ 的 Schlegel 像）
  if (flags.asPoints) {
    projected3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_v${k}`), W(p), pointColor, vertexSize)));
    items.push(mkPoint(nextId(`${stem}_o`), W([0, 0, 0]), axisColor, vertexSize * 0.9));
  }

  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lC`), '正五胞体 5-cell：5 顶点 / 10 棱 / 10 正三角面 / 5 正四面体胞，广义欧拉示性数 5−10+10−5=0，自对偶', W([extent + lift, lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lS`), `Schlegel 投影：视点 eye·a·n→超平面 p·n=−a/4，外胞 4 顶点 t=1、对顶点 u₄ 投为外四面体重心 O₃，连接棱长 a√15/4=${r4(geo.outerRadius)}`, W([-extent - lift, -lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lD`), `4D 顶点内积 uᵢ·uⱼ=−a²/4、棱长 a√(5/2)=${r4(geo.edgeLength)}；4D 超体积 25√5a⁴/384=${r4(geo.hyperVolume)}；双旋转 R_{xy}(α)⊕R_{zw}(β)`, W([lift, extent + lift, -lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `正五胞体 pentachoron3d：a=${r4(a)}、eye=${r4(eye)}、d=${r4(geo.d)}、α=${r4(alpha)}、β=${r4(beta)}、轴=${geo.axis}`,
      `棱长 a√(5/2)=${r4(geo.edgeLength)}，外四面体外接/连接棱长 a√15/4=${r4(geo.outerRadius)}，胞 3 体积 5√5a³/24=${r4(geo.cellVolume)}`,
      `4D 顶点范数偏差 ${geo.maxNormErr.toExponential(2)}  重心偏差 ${geo.maxBaryErr.toExponential(2)}  内积偏差 ${geo.maxPairErr.toExponential(2)}  棱长偏差 ${geo.maxEdgeLenErr.toExponential(2)}`,
      `正交矩阵偏差 ${geo.maxOrthoErr.toExponential(2)}  行列式偏差 ${geo.maxDetErr.toExponential(2)}  旋转棱长偏差 ${geo.maxRotEdgeErr.toExponential(2)}  三角面面积总偏差 ${geo.maxFaceAreaErr.toExponential(2)}`,
      `超体积偏差 ${geo.maxHyperErr.toExponential(2)}（理论 25√5a⁴/384）  Schlegel 外胞偏差 ${geo.maxSchlegelOuterErr.toExponential(2)}  中心偏差 ${geo.maxSchlegelCenterErr.toExponential(2)}  超平面偏差 ${geo.maxPlaneErr.toExponential(2)}  自对偶偏差 ${geo.maxDualErr.toExponential(2)}`,
      `图元：5 顶点 + 10 棱 + 10 三角面 + 5 四面体胞；对偶 5/10/10/5；广义欧拉示性数 ${geo.euler}`,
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
      edgeLength: geo.edgeLength, outerRadius: geo.outerRadius,
      cellVolume: geo.cellVolume, hyperVolume: geo.hyperVolume,
      euler: geo.euler, itemCount: items.length, faceAreaTotal: geo.faceAreaTotal,
      maxNormErr: geo.maxNormErr, maxBaryErr: geo.maxBaryErr, maxPairErr: geo.maxPairErr,
      maxEdgeLenErr: geo.maxEdgeLenErr, maxRotEdgeErr: geo.maxRotEdgeErr,
      maxFaceLenErr: geo.maxFaceLenErr, maxFaceAreaErr: geo.maxFaceAreaErr,
      maxCellEdgeErr: geo.maxCellEdgeErr, maxCellHyperPlaneErr: geo.maxCellHyperPlaneErr,
      maxHyperErr: geo.maxHyperErr, maxOrthoErr: geo.maxOrthoErr, maxDetErr: geo.maxDetErr,
      maxSchlegelOuterErr: geo.maxSchlegelOuterErr, maxSchlegelCenterErr: geo.maxSchlegelCenterErr,
      maxPlaneErr: geo.maxPlaneErr, maxDualErr: geo.maxDualErr, extent: geo.extent,
    },
  };
}
