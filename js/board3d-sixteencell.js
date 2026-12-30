/**
 * 立体画板「正十六胞体（16-cell / 4D cross-polytope）的 3D Schlegel 投影与 4D 双旋转」
 * （sixteencell3d · D136 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（4D 正轴体 C₄ = conv{±a·e₁, ±a·e₂, ±a·e₃, ±a·e₄}）：
 *   V = 8 顶点（4D 范数 a），E = 24 棱（除 4 对对径点外的全部顶点对，4D 长 √2·a），
 *   F = 32 正三角形面（选 3 轴 × 2³ 符号，边长 √2·a、面积 √3·a²/2），
 *   C = 16 正四面体胞（符号向量 σ∈{±1}⁴，边长 √2·a、3 体积 a³/3），
 *   广义欧拉示性数 V − E + F − C = 8 − 24 + 32 − 16 = 0；
 *   4D 超体积 = 16 · (1/4)·(a³/3)·(a/2) = (2/3)a⁴。
 *   对偶为 tesseract（8-cell）：16 个胞中心 (a/4)σ 是边长 a/2 的超立方体 16 顶点，
 *   计数 16/32/24/8 与 8/24/32/16 逐项对偶互换。
 *
 *   4D 双旋转 R(α,β) = R_{xy}(α) ⊕ R_{zw}(β) 为正交变换，保 4D 内积、8 顶点范数 a 与 24 棱长 √2·a。
 *
 *   Schlegel 投影：取外胞 σ=(+,+,+,+) 的中心方向 n=(1,1,1,1)/2，4D 视点 E₄ = eye·a·n
 *   （eye ≥ 1.5 > 1 保证对任意旋转后顶点 |p·n| ≤ a < eye·a，分母恒正），
 *   沿射线 E₄ + t(p − E₄) 投到与 n 正交、过内胞中心 −(a/2)n 的超平面 p·n = −a/2：
 *     t = (eye·a + a/2)/(eye·a − p·n)，Q = E₄ + t(p − E₄)。
 *   取 n^⊥ 的正交基 b₁=(1,−1,0,0)/√2、b₂=(0,0,1,−1)/√2、b₃=(1,1,−1,−1)/2，
 *   因 E₄·bⱼ = 0，故 Π(p) = t·(p·b₁, p·b₂, p·b₃) ∈ R³。
 *   α=β=0 时：+a·eⱼ 投为外四面体（棱长 √2·a·s），−a·eⱼ 投为内四面体（棱长 √2·a），
 *   缩放比 s = (2·eye+1)/(2·eye−1)，且 Π(+a·eⱼ) = −s·Π(−a·eⱼ)（内外对应顶点关于 O₃ 反向共线）；
 *   12 条连接棱为外胞顶点 i 到内胞 −eⱼ（i≠j），与 tesseract3d 的径向连接棱不同。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. 8 顶点 4D 范数恒 a，两顶点距离 2a（对径）或 √2·a（相邻）；
 *   2. 24 棱长恒 √2·a，双旋转后仍恒 √2·a（正交保距）；
 *   3. 32 三角面正三角形、16 胞正四面体、超体积 (2/3)a⁴、欧拉示性数 0；
 *   4. R(α,β)ᵀR(α,β) = I₄、det = 1、保任意两点内积；
 *   5. α=β=0 时 Π(+a·eⱼ)+s·Π(−a·eⱼ)=0、投影像落在超平面 p·n=−a/2；
 *   6. 对偶超立方体 16/32/24/8 计数、边长 a/2、胞中心逐点重合；
 *   7. 任一脏输入整条原子拒绝、零副作用。
 *   与 tesseract3d（超立方体 8-cell）、polyhedron3d（3D 正多面体）、
 *   dualpolyhedron3d（3D 对偶多面体）及 2D 图形严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;
const SQRT2 = Math.SQRT2;
const SQRT3 = Math.sqrt(3);
const INV_SQRT2 = 1 / SQRT2;

export const SIXTEENCELL_A_DEFAULT = 1;
export const SIXTEENCELL_A_MIN = 0.2;
export const SIXTEENCELL_A_MAX = 5;
export const SIXTEENCELL_EYE_DEFAULT = 3;
export const SIXTEENCELL_EYE_MIN = 1.5; // d = eye·a > a ≥ |p·n|（任意 4D 旋转）
export const SIXTEENCELL_EYE_MAX = 10;
export const SIXTEENCELL_ALPHA_DEFAULT = 0;
export const SIXTEENCELL_BETA_DEFAULT = 0;
export const SIXTEENCELL_ANGLE_MIN = 0;
export const SIXTEENCELL_ANGLE_MAX = TAU;
export const SIXTEENCELL_MODE_DEFAULT = 'both';
export const SIXTEENCELL_MODES = Object.freeze(['both', 'schlegel', 'rotation', 'skeleton']);
export const SIXTEENCELL_AXES = Object.freeze(['x', 'y', 'z']);
export const SIXTEENCELL_VERTEX_SIZE_DEFAULT = 0.09;
export const SIXTEENCELL_VERTEX_SIZE_MIN = 0.01;
export const SIXTEENCELL_VERTEX_SIZE_MAX = 1;
export const SIXTEENCELL_LABEL_LIFT_DEFAULT = 0.15;
export const SIXTEENCELL_FRAME_SCALE_DEFAULT = 0.35;
export const SIXTEENCELL_FRAME_SCALE_MIN = 0.1;
export const SIXTEENCELL_FRAME_SCALE_MAX = 2;
export const SIXTEENCELL_ROTATION_SEGMENTS = 48;
export const SIXTEENCELL_TOL = 1e-9;
export const SIXTEENCELL_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#f59e0b', '#7c3aed', '#22c55e', '#64748b', '#0ea5e9', '#d97706', '#222222',
]);

export const SIXTEENCELL_V = 8;
export const SIXTEENCELL_E = 24;
export const SIXTEENCELL_F = 32;
export const SIXTEENCELL_C = 16;
export const SIXTEENCELL_DUAL_V = 16;
export const SIXTEENCELL_DUAL_E = 32;
export const SIXTEENCELL_DUAL_F = 24;
export const SIXTEENCELL_DUAL_C = 8;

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

/** 8 个顶点：索引 k = 2·axis + signBit（signBit 0 → −a，1 → +a）。 */
export function sixteencellVertices4(a) {
  const out = [];
  for (let k = 0; k < 8; k++) {
    const p = [0, 0, 0, 0];
    p[Math.floor(k / 2)] = (k % 2 === 1 ? a : -a);
    out.push(p);
  }
  return out;
}

/** 两顶点是否位于同一坐标轴的对径两端。 */
export function sixteencellAntipodal(i, j) {
  return i !== j && Math.floor(i / 2) === Math.floor(j / 2);
}

/** 24 条棱：除 4 对对径点外的全部顶点对，4D 长 √2·a。 */
export function sixteencellEdges4() {
  const out = [];
  for (let i = 0; i < 8; i++) {
    for (let j = i + 1; j < 8; j++) if (!sixteencellAntipodal(i, j)) out.push([i, j]);
  }
  return out;
}

/** 32 个正三角形面：选 3 条轴（4 种）× 3 个符号（8 种）。 */
export function sixteencellFaces4() {
  const faces = [];
  for (let omit = 0; omit < 4; omit++) {
    const axes = [0, 1, 2, 3].filter((j) => j !== omit);
    for (let bits = 0; bits < 8; bits++) {
      const signs = axes.map((_, idx) => ((bits >> idx) & 1) ? 1 : -1);
      const vertices = axes.map((ax, idx) => 2 * ax + (signs[idx] > 0 ? 1 : 0));
      faces.push({ omit, axes, signs, vertices });
    }
  }
  return faces;
}

/** 16 个正四面体胞：符号向量 σ∈{±1}⁴（位掩码 m），含 4 顶点索引与 4D 胞中心。 */
export function sixteencellCells4(a) {
  const cells = [];
  for (let m = 0; m < 16; m++) {
    const vertices = [];
    const center4 = [];
    for (let axis = 0; axis < 4; axis++) {
      const bit = (m >> axis) & 1;
      vertices.push(2 * axis + bit);
      center4.push(bit ? a / 4 : -a / 4);
    }
    cells.push({ mask: m, vertices, center4 });
  }
  return cells;
}

/** 对偶 tesseract 的 16 个顶点（= 16-cell 的 16 个胞中心，半边长 a/4）。 */
export function sixteencellDualVertices4(a) {
  return sixteencellCells4(a).map((c) => c.center4.slice());
}

/** 对偶 tesseract 的 32 条棱：汉明距离 1 的胞对，4D 长 a/2。 */
export function sixteencellDualEdges4(maskBits = 4) {
  const out = [];
  for (let i = 0; i < (1 << maskBits); i++) {
    for (let j = i + 1; j < (1 << maskBits); j++) {
      let diff = 0;
      for (let b = 0; b < maskBits; b++) if (((i >> b) & 1) !== ((j >> b) & 1)) diff++;
      if (diff === 1) out.push([i, j]);
    }
  }
  return out;
}

/** 对偶 tesseract 的 24 个正方形面：固定两坐标符号，另两自由。 */
export function sixteencellDualFaces4() {
  const faces = [];
  for (let axis = 0; axis < 4; axis++) {
    for (let other = axis + 1; other < 4; other++) {
      const free = [0, 1, 2, 3].filter((j) => j !== axis && j !== other);
      for (let sa = 0; sa < 2; sa++) {
        for (let sb = 0; sb < 2; sb++) {
          const base = (sa << axis) | (sb << other);
          const vertices = [base, base | (1 << free[0]), base | (1 << free[0]) | (1 << free[1]), base | (1 << free[1])];
          faces.push({ axis, other, free, vertices });
        }
      }
    }
  }
  return faces;
}

/** α=β=0 时一条棱的角色：inner（内四面体）/ outer（外四面体）/ connector（12 条连接棱）。 */
export function sixteencellEdgeRole(i, j) {
  const outerI = i % 2 === 1, outerJ = j % 2 === 1;
  if (outerI && outerJ) return 'outer';
  if (!outerI && !outerJ) return 'inner';
  return 'connector';
}

/* ------------------------------ 4D 旋转与投影 ------------------------------ */

/** 4D 双旋转 R_{xy}(α) ⊕ R_{zw}(β)。 */
export function sixteencellDoubleRotate4(p, alpha, beta) {
  const ca = Math.cos(alpha), sa = Math.sin(alpha);
  const cb = Math.cos(beta), sb = Math.sin(beta);
  return [
    p[0] * ca - p[1] * sa,
    p[0] * sa + p[1] * ca,
    p[2] * cb - p[3] * sb,
    p[2] * sb + p[3] * cb,
  ];
}

/** 4D 正交矩阵 R(α,β) 的矩阵形式（行优先）。 */
export function sixteencellRotationMatrix4(alpha, beta) {
  const ca = Math.cos(alpha), sa = Math.sin(alpha);
  const cb = Math.cos(beta), sb = Math.sin(beta);
  return [
    [ca, -sa, 0, 0],
    [sa, ca, 0, 0],
    [0, 0, cb, -sb],
    [0, 0, sb, cb],
  ];
}

/** Schlegel 投影法向 n=(1,1,1,1)/2 与 n^⊥ 的正交基。 */
export const SIXTEENCELL_N4 = Object.freeze([0.5, 0.5, 0.5, 0.5]);
export const SIXTEENCELL_B4 = Object.freeze([
  Object.freeze([INV_SQRT2, -INV_SQRT2, 0, 0]),
  Object.freeze([0, 0, INV_SQRT2, -INV_SQRT2]),
  Object.freeze([0.5, 0.5, -0.5, -0.5]),
]);

/**
 * Schlegel 投影：从 eye·a·n 投到超平面 p·n = −a/2，返回 3D 坐标 (p·b₁,p·b₂,p·b₃)·t。
 */
export function sixteencellSchlegelProject4(p, a, eye) {
  const d = eye * a;
  const h = dot4(p, SIXTEENCELL_N4);
  const denom = d - h;
  if (!(denom > SIXTEENCELL_TOL * a)) return null;
  const t = (d + a / 2) / denom;
  return SIXTEENCELL_B4.map((b) => t * dot4(p, b));
}

/** 由 3D 像重建 4D 投影像 Q（用于超平面残差校验）。 */
export function sixteencellSchlegelLift4(q3, a) {
  let out = mul4(SIXTEENCELL_N4, -a / 2);
  for (let k = 0; k < 3; k++) out = add4(out, mul4(SIXTEENCELL_B4[k], q3[k]));
  return out;
}

/** α=β=0 时外/内四面体缩放比 s = (2·eye+1)/(2·eye−1)。 */
export function sixteencellSchlegelRatio(eye) { return (2 * eye + 1) / (2 * eye - 1); }

/** 3D 坐标循环置换到画板轴系并平移 center（正交变换，保距离）。 */
export function sixteencellOrient(axis, center, p) {
  let q;
  if (axis === 'x') q = [p[1], p[2], p[0]];
  else if (axis === 'y') q = [p[2], p[0], p[1]];
  else q = [p[0], p[1], p[2]];
  return add3(center, q);
}

/** 4D 旋转平面 x/y 与 z/w 上的圆在 Schlegel 投影下的 3D 像。 */
export function sixteencellRotationPlanePoint(a, eye, plane, t) {
  const ang = TAU * t;
  const r = a * Math.cos(ang), s = a * Math.sin(ang);
  const p4 = plane === 'xy' ? [r, s, 0, 0] : [0, 0, r, s];
  return sixteencellSchlegelProject4(p4, a, eye);
}

/* ------------------------------ 不变量与几何 ------------------------------ */

export function sixteencellOrthogonalityError(alpha, beta) {
  const M = sixteencellRotationMatrix4(alpha, beta);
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

/** 32 个三角面正三角形残差（边长 √2·a、面积 √3·a²/2）。 */
export function sixteencellFaceError(a, faces, vertices) {
  let maxLen = 0, maxArea = 0;
  const want = SQRT2 * a, wantArea = SQRT3 * a * a / 2;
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

/** 16 个正四面体胞残差与 4D 超体积 (2/3)a⁴。 */
export function sixteencellCellError(a, cells, vertices) {
  let maxEdge = 0, maxHyperPlane = 0;
  const want = SQRT2 * a;
  let hyperVolume = 0;
  for (const c of cells) {
    const pts = c.vertices.map((k) => vertices[k]);
    const sigma = c.center4.map((x) => (x >= 0 ? 1 : -1));
    const unitNormal = sigma.map((x) => x / 2); // 内向单位法向 σ/2，|σ/2|=1
    const h = dot4(c.center4, unitNormal);       // 恒 a/2
    maxHyperPlane = Math.max(maxHyperPlane, Math.abs(h - a / 2));
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        maxEdge = Math.max(maxEdge, Math.abs(dist4(pts[i], pts[j]) - want));
        maxHyperPlane = Math.max(maxHyperPlane, Math.abs(dot4(pts[i], unitNormal) - a / 2));
      }
    }
    // 正四面体 3 体积 = L³/(6√2) = a³/3；4D 锥体体积 = (1/4)·V₃·高(a/2)
    hyperVolume += (1 / 4) * (a * a * a / 3) * (a / 2);
  }
  return { maxEdge, maxHyperPlane, hyperVolume, maxHyperErr: Math.abs(hyperVolume - 2 * a ** 4 / 3) };
}

/** 对偶 tesseract 的正方形面与边长 a/2 残差。 */
export function sixteencellDualError(a, dual4, dualEdges4, dualFaces4, cells4) {
  let maxErr = Math.abs(dual4.length - 16) + Math.abs(dualEdges4.length - 32) + Math.abs(dualFaces4.length - 24);
  for (let k = 0; k < 16; k++) {
    maxErr = Math.max(maxErr, dist4(dual4[k], cells4[k].center4));
    maxErr = Math.max(maxErr, Math.abs(norm4(dual4[k]) - a / 2));
  }
  for (const [i, j] of dualEdges4) maxErr = Math.max(maxErr, Math.abs(dist4(dual4[i], dual4[j]) - a / 2));
  for (const f of dualFaces4) {
    const pts = f.vertices.map((k) => dual4[k]);
    for (let k = 0; k < 4; k++) {
      const e1 = sub4(pts[(k + 1) % 4], pts[k]);
      const e2 = sub4(pts[(k + 2) % 4], pts[(k + 1) % 4]);
      maxErr = Math.max(maxErr, Math.abs(norm4(e1) - a / 2), Math.abs(dot4(e1, e2)));
    }
  }
  return maxErr;
}

/** 纯几何解：一次算出全部不变量与默认图元所需的几何量。 */
export function sixteencellGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const a = cmd.a === undefined ? SIXTEENCELL_A_DEFAULT : num(cmd.a);
  if (a === null || a < SIXTEENCELL_A_MIN || a > SIXTEENCELL_A_MAX) {
    return { ok: false, error: `a 需为 ${SIXTEENCELL_A_MIN}~${SIXTEENCELL_A_MAX}` };
  }
  const eye = cmd.eye === undefined ? SIXTEENCELL_EYE_DEFAULT : num(cmd.eye);
  if (eye === null || eye < SIXTEENCELL_EYE_MIN || eye > SIXTEENCELL_EYE_MAX) {
    return { ok: false, error: `eye 需为 ${SIXTEENCELL_EYE_MIN}~${SIXTEENCELL_EYE_MAX}` };
  }
  const alpha = cmd.alpha === undefined ? SIXTEENCELL_ALPHA_DEFAULT : num(cmd.alpha);
  if (alpha === null || alpha < SIXTEENCELL_ANGLE_MIN || alpha > SIXTEENCELL_ANGLE_MAX) {
    return { ok: false, error: `alpha 需为 ${SIXTEENCELL_ANGLE_MIN}~${SIXTEENCELL_ANGLE_MAX}` };
  }
  const beta = cmd.beta === undefined ? SIXTEENCELL_BETA_DEFAULT : num(cmd.beta);
  if (beta === null || beta < SIXTEENCELL_ANGLE_MIN || beta > SIXTEENCELL_ANGLE_MAX) {
    return { ok: false, error: `beta 需为 ${SIXTEENCELL_ANGLE_MIN}~${SIXTEENCELL_ANGLE_MAX}` };
  }
  const mode = cmd.mode === undefined ? SIXTEENCELL_MODE_DEFAULT : cmd.mode;
  if (!SIXTEENCELL_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!SIXTEENCELL_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  const d = eye * a;
  const vertices4 = sixteencellVertices4(a);
  const edges4 = sixteencellEdges4();
  const faces4 = sixteencellFaces4();
  const cells4 = sixteencellCells4(a);
  const dual4 = sixteencellDualVertices4(a);
  const dualEdges4 = sixteencellDualEdges4();
  const dualFaces4 = sixteencellDualFaces4();

  const rotated4 = vertices4.map((p) => sixteencellDoubleRotate4(p, alpha, beta));
  const projected3 = rotated4.map((p) => sixteencellSchlegelProject4(p, a, eye));
  const schlegel3 = vertices4.map((p) => sixteencellSchlegelProject4(p, a, eye));
  const dualProjected3 = dual4.map((p) => sixteencellSchlegelProject4(sixteencellDoubleRotate4(p, alpha, beta), a, eye));
  const faceCenters4 = faces4.map((f) => mul4(f.vertices.reduce((acc, k) => add4(acc, vertices4[k]), [0, 0, 0, 0]), 1 / 3));
  const faceCenters3 = faceCenters4.map((p) => sixteencellSchlegelProject4(sixteencellDoubleRotate4(p, alpha, beta), a, eye));

  if (projected3.some((p) => !p) || schlegel3.some((p) => !p) || dualProjected3.some((p) => !p) || faceCenters3.some((p) => !p)) {
    return { ok: false, error: 'Schlegel 投影奇异（视点过近）' };
  }

  let maxNormErr = 0, maxPairErr = 0, maxEdgeLenErr = 0, maxRotEdgeErr = 0;
  for (let i = 0; i < 8; i++) {
    maxNormErr = Math.max(maxNormErr, Math.abs(norm4(vertices4[i]) - a));
    maxNormErr = Math.max(maxNormErr, Math.abs(norm4(rotated4[i]) - a));
    for (let j = i + 1; j < 8; j++) {
      const expected = sixteencellAntipodal(i, j) ? 2 * a : SQRT2 * a;
      maxPairErr = Math.max(maxPairErr, Math.abs(dist4(vertices4[i], vertices4[j]) - expected));
      maxPairErr = Math.max(maxPairErr, Math.abs(dist4(rotated4[i], rotated4[j]) - expected));
    }
  }
  for (const [i, j] of edges4) {
    maxEdgeLenErr = Math.max(maxEdgeLenErr, Math.abs(dist4(vertices4[i], vertices4[j]) - SQRT2 * a));
    maxRotEdgeErr = Math.max(maxRotEdgeErr, Math.abs(dist4(rotated4[i], rotated4[j]) - SQRT2 * a));
  }

  const faceErr = sixteencellFaceError(a, faces4, vertices4);
  const cellErr = sixteencellCellError(a, cells4, vertices4);
  const ortho = sixteencellOrthogonalityError(alpha, beta);
  const scale = sixteencellSchlegelRatio(eye);

  let maxSchlegelInvErr = 0, maxPlaneErr = 0;
  for (let axis = 0; axis < 4; axis++) {
    const outer = schlegel3[2 * axis + 1], inner = schlegel3[2 * axis];
    for (let k = 0; k < 3; k++) maxSchlegelInvErr = Math.max(maxSchlegelInvErr, Math.abs(outer[k] + scale * inner[k]));
  }
  for (const p of [...projected3, ...schlegel3, ...dualProjected3, ...faceCenters3]) {
    maxPlaneErr = Math.max(maxPlaneErr, Math.abs(dot4(sixteencellSchlegelLift4(p, a), SIXTEENCELL_N4) + a / 2));
  }
  const maxDualErr = sixteencellDualError(a, dual4, dualEdges4, dualFaces4, cells4);

  const euler = vertices4.length - edges4.length + faces4.length - cells4.length;
  const innerEdge = SQRT2 * a;
  const outerEdge = SQRT2 * a * scale;
  const faceAreaTotal = 32 * SQRT3 * a * a / 2;
  const extent = Math.max(1, ...projected3.flat().map(Math.abs));

  return {
    ok: true, a, eye, d, alpha, beta, mode, axis, center: center.slice(),
    vertices4, edges4, faces4, cells4, dual4, dualEdges4, dualFaces4,
    rotated4, projected3, schlegel3, dualProjected3, faceCenters3,
    scale, innerEdge, outerEdge, extent, euler, faceAreaTotal,
    hyperVolume: cellErr.hyperVolume, cellVolume: a ** 3 / 3,
    maxNormErr, maxEdgeLenErr, maxRotEdgeErr, maxPairErr,
    maxFaceLenErr: faceErr.maxLen, maxFaceAreaErr: faceErr.maxArea,
    maxCellEdgeErr: cellErr.maxEdge, maxCellHyperPlaneErr: cellErr.maxHyperPlane,
    maxHyperErr: cellErr.maxHyperErr,
    maxOrthoErr: ortho.err, maxDetErr: ortho.det,
    maxSchlegelInvErr, maxPlaneErr, maxDualErr,
  };
}

/* ------------------------------ 图元生成 ------------------------------ */

export function resolveSixteencell3D(cmd, state) {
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

  const geo = sixteencellGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? SIXTEENCELL_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < SIXTEENCELL_VERTEX_SIZE_MIN || vertexSize > SIXTEENCELL_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${SIXTEENCELL_VERTEX_SIZE_MIN}~${SIXTEENCELL_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? SIXTEENCELL_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };
  const frameScale = cmd0.frameScale === undefined ? SIXTEENCELL_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < SIXTEENCELL_FRAME_SCALE_MIN || frameScale > SIXTEENCELL_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${SIXTEENCELL_FRAME_SCALE_MIN}~${SIXTEENCELL_FRAME_SCALE_MAX}` };
  }

  const rotating = Math.abs(geo.alpha) > SIXTEENCELL_TOL || Math.abs(geo.beta) > SIXTEENCELL_TOL;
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

  const prefix = cmd0.id === undefined ? 'sixteencell3d' : cmd0.id;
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

  const pal = SIXTEENCELL_COLORS;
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
  const W = (p) => r4Vec(sixteencellOrient(geo.axis, geo.center, p));
  const { a, eye, alpha, beta, edges4, dualEdges4, projected3, schlegel3, dualProjected3, faceCenters3, scale, extent } = geo;

  // 标准 Schlegel 线框：内四面体 6 棱 + 外四面体 6 棱 + 12 条连接棱
  if (flags.asSchlegel) {
    for (const [i, j] of edges4) {
      const role = sixteencellEdgeRole(i, j);
      const col = role === 'inner' ? innerColor : role === 'outer' ? outerColor : connectorColor;
      items.push(mkLine(nextId(`${stem}_sch_${i}_${j}`), W(schlegel3[i]), W(schlegel3[j]), col));
    }
  }

  // 4D 双旋转后的投影线框（24 棱）
  if (flags.asRotation) {
    for (const [i, j] of edges4) {
      const col = sixteencellEdgeRole(i, j) === 'connector' ? connectorColor : rotationColor;
      items.push(mkLine(nextId(`${stem}_rot_${i}_${j}`), W(projected3[i]), W(projected3[j]), col));
    }
  }

  // 对偶 tesseract（8-cell）：16 顶点（胞中心）+ 32 棱
  if (flags.asDual) {
    for (const [i, j] of dualEdges4) {
      items.push(mkLine(nextId(`${stem}_dual_${i}_${j}`), W(dualProjected3[i]), W(dualProjected3[j]), dualColor));
    }
    dualProjected3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_dp${k}`), W(p), dualColor, vertexSize * 0.7)));
  }

  // 32 个正三角形面的中心投影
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
      const segs = SIXTEENCELL_ROTATION_SEGMENTS;
      let prev = W(sixteencellRotationPlanePoint(a, eye, plane, 0));
      for (let k = 1; k <= segs; k++) {
        const cur = W(sixteencellRotationPlanePoint(a, eye, plane, k / segs));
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

  // 8 个投影顶点 + 3D 投影中心 O₃
  if (flags.asPoints) {
    projected3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_v${k}`), W(p), pointColor, vertexSize)));
    items.push(mkPoint(nextId(`${stem}_o`), W([0, 0, 0]), axisColor, vertexSize * 0.9));
  }

  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lC`), '正十六胞体 16-cell：8 顶点 / 24 棱 / 32 正三角面 / 16 正四面体胞，广义欧拉示性数 8−24+32−16=0', W([extent + lift, lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lS`), `Schlegel 投影：视点 eye·a·n→超平面 p·n=−a/2，内外四面体边长比 s=(2eye+1)/(2eye−1)=${r4(scale)}，Π(+a·eⱼ)=−s·Π(−a·eⱼ)`, W([-extent - lift, -lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lD`), `对偶超立方体 8-cell：16 顶点（16-cell 胞中心）/32 棱/24 正方形面/8 立方体胞；4D 双旋转 R_{xy}(α)⊕R_{zw}(β) 保 24 棱长 √2·a`, W([lift, extent + lift, -lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `正十六胞体 sixteencell3d：a=${r4(a)}、eye=${r4(eye)}、d=${r4(geo.d)}、α=${r4(alpha)}、β=${r4(beta)}、轴=${geo.axis}`,
      `内四面体边长 √2·a=${r4(geo.innerEdge)}，外四面体边长 √2·a·s=${r4(geo.outerEdge)}（s=${r4(scale)}）`,
      `4D 顶点范数偏差 ${geo.maxNormErr.toExponential(2)}  24 棱长偏差 ${geo.maxEdgeLenErr.toExponential(2)}  旋转后棱长偏差 ${geo.maxRotEdgeErr.toExponential(2)}`,
      `正交矩阵偏差 ${geo.maxOrthoErr.toExponential(2)}  行列式偏差 ${geo.maxDetErr.toExponential(2)}  三角面面积总偏差 ${geo.maxFaceAreaErr.toExponential(2)}`,
      `超体积偏差 ${geo.maxHyperErr.toExponential(2)}（理论 2a⁴/3）  Schlegel 反演残差 ${geo.maxSchlegelInvErr.toExponential(2)}  对偶残差 ${geo.maxDualErr.toExponential(2)}  欧拉示性数 ${geo.euler}`,
      `图元：8 顶点 + 24 棱 + 32 三角面 + 16 四面体胞；对偶 16 顶点 + 32 棱 + 24 面 + 8 胞`,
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
      maxPairErr: geo.maxPairErr, maxFaceLenErr: geo.maxFaceLenErr, maxFaceAreaErr: geo.maxFaceAreaErr,
      maxCellEdgeErr: geo.maxCellEdgeErr, maxCellHyperPlaneErr: geo.maxCellHyperPlaneErr,
      maxHyperErr: geo.maxHyperErr, maxOrthoErr: geo.maxOrthoErr, maxDetErr: geo.maxDetErr,
      maxSchlegelInvErr: geo.maxSchlegelInvErr, maxPlaneErr: geo.maxPlaneErr,
      maxDualErr: geo.maxDualErr, extent: geo.extent,
    },
  };
}
