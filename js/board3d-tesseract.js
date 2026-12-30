/**
 * 立体画板「四维超立方体（Tesseract / 8-cell）的 3D Schlegel 投影与 4D 双旋转」
 * （tesseract3d · D135 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（4D 超立方体 Q₄ = { (x,y,z,w) : |x|,|y|,|z|,|w| ≤ a }）：
 *   V = 16 顶点 a·(±1,±1,±1,±1)，E = 32 棱（汉明距离 1，4D 长恒 2a），
 *   F = 24 正方形面（固定两坐标符号），C = 8 立方体胞（固定一坐标符号），
 *   广义欧拉示性数 V − E + F − C = 16 − 32 + 24 − 8 = 0。
 *   4D 双旋转 R(α,β) = R_{xy}(α) ⊕ R_{zw}(β) 为正交变换，保 4D 内积与 32 棱长 2a。
 *
 *   Schlegel 投影：4D 视点 E₄ = (d,0,0,0)，d = eye·a > √2·a（保证分母恒正），
 *   沿射线 E₄ + t(p − E₄) 投到超平面 x = −a，t = (d + a)/(d − x)，
 *   Π(p) = t·(y, z, w) ∈ R³。
 *   α = β = 0 时：x = −a 的 8 顶点投为边长 2a 的内立方体（t = 1），
 *   x = +a 的 8 顶点投为边长 2a·s 的外立方体（t = s = (d+a)/(d−a) = (eye+1)/(eye−1)），
 *   8 条连接棱沿原点径向（p_out = s·p_in），全部延长线共点于 O₃ = (0,0,0)。
 *
 *   对偶 16-cell：Q₄ 的 8 个胞中心 (±a,0,0,0),(0,±a,0,0),(0,0,±a,0),(0,0,0,±a)
 *   即对偶正十六胞体的 8 顶点，24 条棱（4D 长 √2·a），32 三角面，16 四面体胞；
 *   对偶计数 V′=8, E′=24, F′=32, C′=16，与 Q₄ 的 C=8, F=24, E=32, V=16 逐项互换。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. 16 顶点 4D 范数恒 2a；两顶点 4D 距离 = 2a√hamming；
 *   2. 32 棱 4D 长恒 2a，双旋转后仍恒 2a（正交保距）；
 *   3. V − E + F − C = 0，且各面 4 顶点共面成正方形、各胞 8 顶点构成立方体；
 *   4. R(α,β)ᵀR(α,β) = I₄、det = 1、保任意两点内积；
 *   5. α = β = 0 时内外立方体边长比 = s = (eye+1)/(eye−1)、连接棱径向共点于 O₃；
 *   6. 对偶 16-cell 顶点与 Q₄ 胞中心逐点重合、8/24/32/16 计数对偶；
 *   7. 任一脏输入整条原子拒绝、零副作用。
 *   与 polyhedron3d（3D 正多面体）、dualpolyhedron3d（3D 对偶多面体）、
 *   cubeballs3d（3D 立方体球堆）及 2D 立方体/正方体严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

export const TESSERACT_A_DEFAULT = 1;
export const TESSERACT_A_MIN = 0.2;
export const TESSERACT_A_MAX = 5;
export const TESSERACT_EYE_DEFAULT = 3;
export const TESSERACT_EYE_MIN = 1.5; // 保证 d = eye·a > √2·a（旋转后 |x'| ≤ √2·a）
export const TESSERACT_EYE_MAX = 10;
export const TESSERACT_ALPHA_DEFAULT = 0;
export const TESSERACT_BETA_DEFAULT = 0;
export const TESSERACT_ANGLE_MIN = 0;
export const TESSERACT_ANGLE_MAX = TAU;
export const TESSERACT_MODE_DEFAULT = 'both';
export const TESSERACT_MODES = Object.freeze(['both', 'schlegel', 'rotation', 'skeleton']);
export const TESSERACT_AXES = Object.freeze(['x', 'y', 'z']);
export const TESSERACT_VERTEX_SIZE_DEFAULT = 0.09;
export const TESSERACT_VERTEX_SIZE_MIN = 0.01;
export const TESSERACT_VERTEX_SIZE_MAX = 1;
export const TESSERACT_LABEL_LIFT_DEFAULT = 0.15;
export const TESSERACT_FRAME_SCALE_DEFAULT = 0.35;
export const TESSERACT_FRAME_SCALE_MIN = 0.1;
export const TESSERACT_FRAME_SCALE_MAX = 2;
export const TESSERACT_ROTATION_SEGMENTS = 48;
export const TESSERACT_TOL = 1e-9;
export const TESSERACT_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#f59e0b', '#7c3aed', '#22c55e', '#64748b', '#0ea5e9', '#d97706', '#222222',
]);

export const TESSERACT_V = 16;
export const TESSERACT_E = 32;
export const TESSERACT_F = 24;
export const TESSERACT_C = 8;
export const TESSERACT_DUAL_V = 8;
export const TESSERACT_DUAL_E = 24;
export const TESSERACT_DUAL_F = 32;
export const TESSERACT_DUAL_C = 16;

/* ------------------------------ 4D 向量工具 ------------------------------ */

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

/** 16 个顶点：二进制位 j 决定第 j 个坐标符号（0 → −a，1 → +a）。 */
export function tesseractVertices4(a) {
  const out = [];
  for (let k = 0; k < 16; k++) {
    out.push([0, 1, 2, 3].map((j) => (k & (1 << j)) ? a : -a));
  }
  return out;
}

/** 两顶点汉明距离（不同坐标个数）。 */
export function hamming4(i, j) {
  let d = 0;
  for (let b = 0; b < 4; b++) if (((i >> b) & 1) !== ((j >> b) & 1)) d++;
  return d;
}

/** 32 条棱：汉明距离恰为 1 的顶点对，共 4·8 = 32 条。 */
export function tesseractEdges4() {
  const out = [];
  for (let i = 0; i < 16; i++) {
    for (let j = i + 1; j < 16; j++) if (hamming4(i, j) === 1) out.push([i, j]);
  }
  return out;
}

/** 24 个二维面：固定两个坐标符号，另两个自由；face.vertices 依次绕行成正方形。 */
export function tesseractFaces4() {
  const faces = [];
  for (let axis = 0; axis < 4; axis++) {
    for (let other = axis + 1; other < 4; other++) {
      const free = [0, 1, 2, 3].filter((j) => j !== axis && j !== other);
      for (let sa = 0; sa < 2; sa++) {
        for (let sb = 0; sb < 2; sb++) {
          const base = (sa << axis) | (sb << other);
          const vertices = [base, base | (1 << free[0]), base | (1 << free[0]) | (1 << free[1]), base | (1 << free[1])];
          faces.push({ axis, other, signA: sa ? 1 : -1, signB: sb ? 1 : -1, free, vertices });
        }
      }
    }
  }
  return faces;
}

/** 8 个立方体胞：固定一个坐标符号；含 8 个顶点索引与 4D 胞中心。 */
export function tesseractCells4(a) {
  const cells = [];
  for (let axis = 0; axis < 4; axis++) {
    for (let s = 0; s < 2; s++) {
      const vertices = [];
      for (let k = 0; k < 16; k++) if (((k >> axis) & 1) === s) vertices.push(k);
      const center4 = [0, 0, 0, 0];
      center4[axis] = s ? a : -a;
      cells.push({ axis, sign: s ? 1 : -1, vertices, center4 });
    }
  }
  return cells;
}

/** 对偶 16-cell 的 8 个顶点（= Q₄ 的 8 个胞中心）。 */
export function tesseractDualVertices4(a) {
  const out = [];
  for (let axis = 0; axis < 4; axis++) {
    for (let s = -1; s <= 1; s += 2) {
      const p = [0, 0, 0, 0];
      p[axis] = s * a;
      out.push(p);
    }
  }
  return out;
}

/** 对偶 16-cell 的 24 条棱：不同轴顶点对，4D 长 √2·a。 */
export function tesseractDualEdges4() {
  const out = [];
  for (let i = 0; i < 8; i++) {
    const axI = Math.floor(i / 2);
    for (let j = i + 1; j < 8; j++) {
      if (axI !== Math.floor(j / 2)) out.push([i, j]);
    }
  }
  return out;
}

/** 分类一条棱在 α=β=0 时的角色：inner / outer / connector。 */
export function tesseractEdgeRole(i, j) {
  const xi = (i >> 0) & 1;
  const xj = (j >> 0) & 1;
  if (xi === 0 && xj === 0) return 'inner';
  if (xi === 1 && xj === 1) return 'outer';
  return 'connector';
}

/* ------------------------------ 4D 旋转与投影 ------------------------------ */

/** 4D 双旋转 R_{xy}(α) ⊕ R_{zw}(β)。 */
export function tesseractDoubleRotate4(p, alpha, beta) {
  const ca = Math.cos(alpha), sa = Math.sin(alpha);
  const cb = Math.cos(beta), sb = Math.sin(beta);
  return [
    p[0] * ca - p[1] * sa,
    p[0] * sa + p[1] * ca,
    p[2] * cb - p[3] * sb,
    p[2] * sb + p[3] * cb,
  ];
}

/** 4D 正交矩阵 R(α,β) 的矩阵形式（行优先），用于正交性校验。 */
export function tesseractRotationMatrix4(alpha, beta) {
  const ca = Math.cos(alpha), sa = Math.sin(alpha);
  const cb = Math.cos(beta), sb = Math.sin(beta);
  return [
    [ca, -sa, 0, 0],
    [sa, ca, 0, 0],
    [0, 0, cb, -sb],
    [0, 0, sb, cb],
  ];
}

/** Schlegel 投影：从 (d,0,0,0) 投到超平面 x = −a，返回 3D 坐标 (y,z,w)·t。 */
export function tesseractSchlegelProject4(p, a, eye) {
  const d = eye * a;
  const denom = d - p[0];
  if (!(denom > TESSERACT_TOL * a)) return null;
  const t = (d + a) / denom;
  return [t * p[1], t * p[2], t * p[3]];
}

/** α=β=0 时的内外立方体边长缩放比 s = (eye+1)/(eye−1)。 */
export function tesseractSchlegelRatio(eye) { return (eye + 1) / (eye - 1); }

/** 3D 坐标循环置换到画板轴系并平移 center（正交变换，保距离）。 */
export function tesseractOrient(axis, center, p) {
  let q;
  if (axis === 'x') q = [p[1], p[2], p[0]];
  else if (axis === 'y') q = [p[2], p[0], p[1]];
  else q = [p[0], p[1], p[2]];
  return add3(center, q);
}

/**
 * 4D 旋转平面 x/y 与 z/w 的参考圆在 Schlegel 投影下的 3D 像：
 *   xy 圆投到 x 轴线段 [−a√s, +a√s]（s=(eye+1)/(eye−1)），
 *   zw 圆投为半径 a(1+1/eye) 的圆（位于 y=0 平面）。
 */
export function tesseractRotationPlanePoint(a, eye, plane, t) {
  const ang = TAU * t;
  const r = a * Math.cos(ang), s = a * Math.sin(ang);
  const p4 = plane === 'xy' ? [r, s, 0, 0] : [0, 0, r, s];
  return tesseractSchlegelProject4(p4, a, eye);
}

/* ------------------------------ 不变量与几何 ------------------------------ */

export function tesseractOrthogonalityError(alpha, beta) {
  const M = tesseractRotationMatrix4(alpha, beta);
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

/** 24 个正方形面的边长一致性与相邻边正交残差。 */
export function tesseractFaceSquareError(a, faces, vertices) {
  let maxLen = 0, maxOrth = 0;
  for (const f of faces) {
    const pts = f.vertices.map((k) => vertices[k]);
    for (let k = 0; k < 4; k++) {
      const e1 = sub4(pts[(k + 1) % 4], pts[k]);
      const e2 = sub4(pts[(k + 2) % 4], pts[(k + 1) % 4]);
      maxLen = Math.max(maxLen, Math.abs(norm4(e1) - 2 * a));
      maxOrth = Math.max(maxOrth, Math.abs(dot4(e1, e2)));
    }
  }
  return { maxLen, maxOrth };
}

/** α=β=0 时 8 条连接棱的径向共点残差（sin 夹角）。 */
export function tesseractRadialError(a, schlegelVertices, edges) {
  let maxRadial = 0;
  for (const [i, j] of edges) {
    if (tesseractEdgeRole(i, j) !== 'connector') continue;
    const p1 = schlegelVertices[i], p2 = schlegelVertices[j];
    const cr = norm3(cross3(p1, p2));
    const denom = norm3(p1) * norm3(p2);
    maxRadial = Math.max(maxRadial, denom > 0 ? cr / denom : 1);
  }
  return maxRadial;
}

/** 纯几何解：一次算出全部不变量与默认图元所需的几何量。 */
export function tesseractGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const a = cmd.a === undefined ? TESSERACT_A_DEFAULT : num(cmd.a);
  if (a === null || a < TESSERACT_A_MIN || a > TESSERACT_A_MAX) {
    return { ok: false, error: `a 需为 ${TESSERACT_A_MIN}~${TESSERACT_A_MAX}` };
  }
  const eye = cmd.eye === undefined ? TESSERACT_EYE_DEFAULT : num(cmd.eye);
  if (eye === null || eye < TESSERACT_EYE_MIN || eye > TESSERACT_EYE_MAX) {
    return { ok: false, error: `eye 需为 ${TESSERACT_EYE_MIN}~${TESSERACT_EYE_MAX}` };
  }
  const alpha = cmd.alpha === undefined ? TESSERACT_ALPHA_DEFAULT : num(cmd.alpha);
  if (alpha === null || alpha < TESSERACT_ANGLE_MIN || alpha > TESSERACT_ANGLE_MAX) {
    return { ok: false, error: `alpha 需为 ${TESSERACT_ANGLE_MIN}~${TESSERACT_ANGLE_MAX}` };
  }
  const beta = cmd.beta === undefined ? TESSERACT_BETA_DEFAULT : num(cmd.beta);
  if (beta === null || beta < TESSERACT_ANGLE_MIN || beta > TESSERACT_ANGLE_MAX) {
    return { ok: false, error: `beta 需为 ${TESSERACT_ANGLE_MIN}~${TESSERACT_ANGLE_MAX}` };
  }
  const mode = cmd.mode === undefined ? TESSERACT_MODE_DEFAULT : cmd.mode;
  if (!TESSERACT_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!TESSERACT_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  const d = eye * a;
  const vertices4 = tesseractVertices4(a);
  const edges4 = tesseractEdges4();
  const faces4 = tesseractFaces4();
  const cells4 = tesseractCells4(a);
  const dual4 = tesseractDualVertices4(a);
  const dualEdges4 = tesseractDualEdges4();

  const rotated4 = vertices4.map((p) => tesseractDoubleRotate4(p, alpha, beta));
  const projected3 = rotated4.map((p) => tesseractSchlegelProject4(p, a, eye));
  const schlegel4 = tesseractVertices4(a);
  const schlegel3 = schlegel4.map((p) => tesseractSchlegelProject4(p, a, eye));
  const dualProjected3 = dual4.map((p) => tesseractSchlegelProject4(tesseractDoubleRotate4(p, alpha, beta), a, eye));
  const faceCenters4 = faces4.map((f) => mul4(f.vertices.reduce((acc, k) => add4(acc, vertices4[k]), [0, 0, 0, 0]), 0.25));
  const faceCenters3 = faceCenters4.map((p) => tesseractSchlegelProject4(tesseractDoubleRotate4(p, alpha, beta), a, eye));

  if (projected3.some((p) => !p) || schlegel3.some((p) => !p) || dualProjected3.some((p) => !p) || faceCenters3.some((p) => !p)) {
    return { ok: false, error: 'Schlegel 投影奇异（视点过近）' };
  }

  let maxNormErr = 0, maxEdgeLenErr = 0, maxRotEdgeErr = 0, maxHammingErr = 0;
  for (let i = 0; i < 16; i++) {
    maxNormErr = Math.max(maxNormErr, Math.abs(norm4(vertices4[i]) - 2 * a));
    maxNormErr = Math.max(maxNormErr, Math.abs(norm4(rotated4[i]) - 2 * a));
    for (let j = i + 1; j < 16; j++) {
      const expected = 2 * a * Math.sqrt(hamming4(i, j));
      maxHammingErr = Math.max(maxHammingErr, Math.abs(dist4(vertices4[i], vertices4[j]) - expected));
      maxHammingErr = Math.max(maxHammingErr, Math.abs(dist4(rotated4[i], rotated4[j]) - expected));
    }
  }
  for (const [i, j] of edges4) {
    maxEdgeLenErr = Math.max(maxEdgeLenErr, Math.abs(dist4(vertices4[i], vertices4[j]) - 2 * a));
    maxRotEdgeErr = Math.max(maxRotEdgeErr, Math.abs(dist4(rotated4[i], rotated4[j]) - 2 * a));
  }

  const faceErr = tesseractFaceSquareError(a, faces4, vertices4);
  const ortho = tesseractOrthogonalityError(alpha, beta);
  const maxRadial = tesseractRadialError(a, schlegel3, edges4);
  let maxDualErr = 0;
  for (let k = 0; k < 8; k++) {
    maxDualErr = Math.max(maxDualErr, dist4(dual4[k], cells4[k].center4));
    maxDualErr = Math.max(maxDualErr, Math.abs(dist4(dual4[k], [0, 0, 0, 0]) - a));
  }
  for (const [i, j] of dualEdges4) {
    maxDualErr = Math.max(maxDualErr, Math.abs(dist4(dual4[i], dual4[j]) - Math.SQRT2 * a));
  }

  const euler = vertices4.length - edges4.length + faces4.length - cells4.length;
  const scale = tesseractSchlegelRatio(eye);
  const innerSide = 2 * a;
  const outerSide = 2 * a * scale;
  const extent = Math.max(1, ...projected3.flat().map(Math.abs));

  return {
    ok: true, a, eye, d, alpha, beta, mode, axis, center: center.slice(),
    vertices4, edges4, faces4, cells4, dual4, dualEdges4,
    rotated4, projected3, schlegel3, dualProjected3, faceCenters3,
    scale, innerSide, outerSide, extent, euler,
    maxNormErr, maxEdgeLenErr, maxRotEdgeErr, maxHammingErr,
    maxFaceLenErr: faceErr.maxLen, maxFaceOrthErr: faceErr.maxOrth,
    maxOrthoErr: ortho.err, maxDetErr: ortho.det,
    maxRadial, maxDualErr,
  };
}

/* ------------------------------ 图元生成 ------------------------------ */

export function resolveTesseract3D(cmd, state) {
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

  const geo = tesseractGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? TESSERACT_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < TESSERACT_VERTEX_SIZE_MIN || vertexSize > TESSERACT_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${TESSERACT_VERTEX_SIZE_MIN}~${TESSERACT_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? TESSERACT_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };
  const frameScale = cmd0.frameScale === undefined ? TESSERACT_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < TESSERACT_FRAME_SCALE_MIN || frameScale > TESSERACT_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${TESSERACT_FRAME_SCALE_MIN}~${TESSERACT_FRAME_SCALE_MAX}` };
  }

  const rotating = Math.abs(geo.alpha) > TESSERACT_TOL || Math.abs(geo.beta) > TESSERACT_TOL;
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

  const prefix = cmd0.id === undefined ? 'tesseract3d' : cmd0.id;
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

  const pal = TESSERACT_COLORS;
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
  const W = (p) => r4Vec(tesseractOrient(geo.axis, geo.center, p));
  const { a, eye, alpha, beta, edges4, dualEdges4, projected3, schlegel3, dualProjected3, faceCenters3, scale, extent } = geo;
  const rotCol = (p, q, col) => mkLine(nextId(`${stem}_rot_${items.length}`), p, q, col);

  // 标准 Schlegel 线框：内/外立方体各 12 棱 + 8 条径向连接棱
  if (flags.asSchlegel) {
    for (const [i, j] of edges4) {
      const role = tesseractEdgeRole(i, j);
      const col = role === 'inner' ? innerColor : role === 'outer' ? outerColor : connectorColor;
      items.push(mkLine(nextId(`${stem}_sch_${i}_${j}`), W(schlegel3[i]), W(schlegel3[j]), col));
    }
  }

  // 4D 双旋转后的投影线框（32 棱）
  if (flags.asRotation) {
    for (const [i, j] of edges4) {
      const col = tesseractEdgeRole(i, j) === 'connector' ? connectorColor : rotationColor;
      items.push(rotCol(W(projected3[i]), W(projected3[j]), col));
    }
  }

  // 对偶 16-cell：8 个胞中心投影 + 24 条对偶棱
  if (flags.asDual) {
    for (const [i, j] of dualEdges4) {
      items.push(mkLine(nextId(`${stem}_dual_${i}_${j}`), W(dualProjected3[i]), W(dualProjected3[j]), dualColor));
    }
    dualProjected3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_dp${k}`), W(p), dualColor, vertexSize * 0.8)));
  }

  // 24 个二维正方形面的中心投影（特征点）
  if (flags.asFaces) {
    faceCenters3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_fc${k}`), W(p), connectorColor, vertexSize * 0.6)));
  }

  // 3D 坐标轴与两个 4D 旋转平面参考像（xy 压缩为线段、zw 投影为圆）
  const axisLen = Math.min(1.6 * extent, 12);
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`), W([0, 0, 0]), W([axisLen, 0, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, 0, 0]), W([0, axisLen, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, 0]), W([0, 0, axisLen]), axisColor));
    for (const plane of ['xy', 'zw']) {
      const segs = TESSERACT_ROTATION_SEGMENTS;
      let prev = W(tesseractRotationPlanePoint(a, eye, plane, 0));
      for (let k = 1; k <= segs; k++) {
        const cur = W(tesseractRotationPlanePoint(a, eye, plane, k / segs));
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

  // 16 个投影顶点 + 3D 投影中心 O₃
  if (flags.asPoints) {
    projected3.forEach((p, k) => items.push(mkPoint(nextId(`${stem}_v${k}`), W(p), pointColor, vertexSize)));
    items.push(mkPoint(nextId(`${stem}_o`), W([0, 0, 0]), axisColor, vertexSize * 0.9));
  }

  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`), '四维超立方体 Q₄：16 顶点 / 32 棱 / 24 正方形面 / 8 立方体胞，广义欧拉示性数 16−32+24−8=0', W([extent + lift, lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lS`), `Schlegel 投影：视点 (${r4(geo.d)},0,0,0)→超平面 x=−a，内外立方体边长比 s=(eye+1)/(eye−1)=${r4(scale)}，8 条连接棱径向共点于 O₃`, W([-extent - lift, -lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lD`), `对偶正十六胞体 16-cell：8 顶点（Q₄ 胞中心）/24 棱/32 三角面/16 四面体胞；4D 双旋转 R_{xy}(α)⊕R_{zw}(β) 保 32 棱长 2a`, W([lift, extent + lift, -lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `四维超立方体 tesseract3d：a=${r4(a)}、eye=${r4(eye)}、d=${r4(geo.d)}、α=${r4(alpha)}、β=${r4(beta)}、轴=${geo.axis}`,
      `内立方体边长 2a=${r4(geo.innerSide)}，外立方体边长 2a·s=${r4(geo.outerSide)}（s=${r4(scale)}）`,
      `4D 顶点范数偏差 ${geo.maxNormErr.toExponential(2)}  32 棱长偏差 ${geo.maxEdgeLenErr.toExponential(2)}  旋转后棱长偏差 ${geo.maxRotEdgeErr.toExponential(2)}`,
      `正交矩阵偏差 ${geo.maxOrthoErr.toExponential(2)}  行列式偏差 ${geo.maxDetErr.toExponential(2)}  面正方形残差 ${geo.maxFaceLenErr.toExponential(2)}/${geo.maxFaceOrthErr.toExponential(2)}`,
      `径向共点残差 ${geo.maxRadial.toExponential(2)}  对偶 16-cell 残差 ${geo.maxDualErr.toExponential(2)}  欧拉示性数 ${geo.euler}`,
      `图元：16 顶点 + 32 棱 + 24 面 + 8 胞；对偶 8 顶点 + 24 棱 + 32 面 + 16 胞`,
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
      scale: geo.scale, innerSide: geo.innerSide, outerSide: geo.outerSide,
      euler: geo.euler, itemCount: items.length,
      maxNormErr: geo.maxNormErr, maxEdgeLenErr: geo.maxEdgeLenErr, maxRotEdgeErr: geo.maxRotEdgeErr,
      maxHammingErr: geo.maxHammingErr, maxFaceLenErr: geo.maxFaceLenErr, maxFaceOrthErr: geo.maxFaceOrthErr,
      maxOrthoErr: geo.maxOrthoErr, maxDetErr: geo.maxDetErr, maxRadial: geo.maxRadial,
      maxDualErr: geo.maxDualErr, extent: geo.extent,
    },
  };
}
