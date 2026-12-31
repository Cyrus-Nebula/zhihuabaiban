/**
 * 立体画板「Clebsch 对角三次曲面 / Clebsch diagonal cubic surface」（clebschcubic3d · D140 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（P⁴ 中 S₅ 对称的光滑对角三次曲面）：
 *   Σ_{i=1}^5 X_i = 0，Σ_{i=1}^5 X_i³ = 0；
 *   消去 X₅ = −(X₁+X₂+X₃+X₄) 得 P³ 中三次曲面
 *   F₄(X₁,X₂,X₃,X₄) = Σ_{i=1}^4 X_i³ − (Σ_{i=1}^4 X_i)³ = −3(e₁e₂ − e₃)。
 *   取仿射片 W = X₄ = 1，(x,y,z) = (X₁/W, X₂/W, X₃/W)：
 *   F(x,y,z) = x³+y³+z³+1 − (x+y+z+1)³ = 0，
 *   ∇F = 3(x²−S², y²−S², z²−S²)，S = x+y+z+1。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. 光滑性：∇F=0 ⇔ x²=y²=z²=S²，5 个候选的 F 值分别为 3/4 与 15/16，
 *      均非零 ⇒ 仿射片处处正则（无奇点、无锥顶）；
 *   2. 27 条直线（光滑三次曲面的经典定理）：其中 15 条实直线对应 {1..5} 的 2+2+1
 *      划分 ({i,j},{k,l},{m})：X_i+X_j=0、X_k+X_l=0（自动 X_m=0），另 12 条为复直线
 *      （6 对共轭，含三次单位根 ω）；15 条实直线中 3 条整条落在无穷远平面 W=0（m=4），
 *      其余 12 条与仿射片相交为 R³ 中的 12 条实直线：
 *        · 3 条过原点 O=(0,0,0)，共面于 x+y+z=0，方向 (0,1,−1)/(1,0,−1)/(1,−1,0)；
 *        · 9 条分别过 A(−1,0,0)、B(0,−1,0)、C(0,0,−1) 各 3 条，ABC 为平面 x+y+z=−1 上的
 *          边长 √2 等边三角形；
 *      每条直线沿参数 t 的三次多项式 F(P₀+t·d) = c₀+c₁t+c₂t²+c₃t³ 四系数全为 0（解析恒等）；
 *   3. S₃ 坐标置换对称：F(x,y,z) 在 x,y,z 的 6 个置换下不变；
 *   4. 隐式曲面网格由 z 切片 marching squares + 沿 ∇F 的 Newton 投影得到，
 *      每条线段端点 |F| < 1e-9 且落在盒 [−R,R]³ 内；
 *   5. 与 Cayley 三次直纹面 cayleyruledcubic3d（含二重直线、非光滑）、
 *      Dupin 圆纹曲面 dupincyclide3d（四次圆纹）、Monkey 鞍面 monkeysaddle3d
 *      （Monge 图）及 2D 三次函数严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

export const CLEBSCH_R_DEFAULT = 2;
export const CLEBSCH_R_MIN = 0.8;
export const CLEBSCH_R_MAX = 4;
export const CLEBSCH_Z_SLICES_DEFAULT = 13;
export const CLEBSCH_Z_SLICES_MIN = 5;
export const CLEBSCH_Z_SLICES_MAX = 25;
export const CLEBSCH_GRID_DEFAULT = 20;
export const CLEBSCH_GRID_MIN = 8;
export const CLEBSCH_GRID_MAX = 32;
export const CLEBSCH_MAX_MESH_DEFAULT = 700;
export const CLEBSCH_MAX_MESH_MIN = 100;
export const CLEBSCH_MAX_MESH_MAX = 1500;
export const CLEBSCH_FRAME_SCALE_DEFAULT = 0.35;
export const CLEBSCH_FRAME_SCALE_MIN = 0.05;
export const CLEBSCH_FRAME_SCALE_MAX = 2;
export const CLEBSCH_VERTEX_SIZE_DEFAULT = 0.09;
export const CLEBSCH_VERTEX_SIZE_MIN = 0.01;
export const CLEBSCH_VERTEX_SIZE_MAX = 1;
export const CLEBSCH_LABEL_LIFT_DEFAULT = 0.15;
export const CLEBSCH_NEWTON_TOL = 1e-9;
export const CLEBSCH_LINE_TOL = 1e-9;
export const CLEBSCH_MODE_DEFAULT = 'both';
export const CLEBSCH_MODES = Object.freeze(['both', 'surface', 'lines', 'analysis']);
export const CLEBSCH_AXES = Object.freeze(['x', 'y', 'z']);
export const CLEBSCH_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#22c55e', '#f59e0b', '#7c3aed', '#64748b', '#222222', '#0ea5e9', '#d97706',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/* ---------- 隐式方程、梯度、光滑性与对称 ---------- */

/** F(x,y,z) = x³+y³+z³+1 − (x+y+z+1)³ */
export function clebschImplicit(x, y, z) {
  const S = x + y + z + 1;
  return x * x * x + y * y * y + z * z * z + 1 - S * S * S;
}

/** ∇F = 3(x²−S², y²−S², z²−S²) */
export function clebschGrad(x, y, z) {
  const S = x + y + z + 1;
  const S2 = S * S;
  return [3 * (x * x - S2), 3 * (y * y - S2), 3 * (z * z - S2)];
}

/** ∇F=0 的 5 个候选点（F 值 3/4 或 15/16，均不为 0 ⇒ 仿射片光滑） */
export function clebschSingularCandidates() {
  return [
    [-0.5, -0.5, -0.5],
    [0.5, -0.5, -0.5],
    [-0.5, 0.5, -0.5],
    [-0.5, -0.5, 0.5],
    [-0.25, -0.25, -0.25],
  ];
}

/** S₃ 坐标置换对称残差 */
export function clebschSymmetryResidual(x, y, z) {
  const f0 = clebschImplicit(x, y, z);
  const pts = [
    [y, x, z], [x, z, y], [z, y, x], [y, z, x], [z, x, y],
  ];
  let m = 0;
  for (const p of pts) m = Math.max(m, Math.abs(clebschImplicit(p[0], p[1], p[2]) - f0));
  return m;
}

/** 沿 ∇F 做 Newton 投影，使端点精确落在 F=0 上 */
export function clebschNewtonProject(p, maxIter = 8) {
  let q = p.slice();
  for (let i = 0; i < maxIter; i++) {
    const f = clebschImplicit(q[0], q[1], q[2]);
    if (Math.abs(f) < 1e-13) break;
    const g = clebschGrad(q[0], q[1], q[2]);
    const n2 = dot3(g, g);
    if (!(n2 > 1e-12)) break;
    q = sub3(q, mul3(g, f / n2));
  }
  return { p: q, residual: Math.abs(clebschImplicit(q[0], q[1], q[2])) };
}

/* ---------- 12 条仿射实直线（sympy 精确推导，F(P₀+t·d) ≡ 0） ---------- */

const AFFINE_LINES_RAW = Object.freeze([
  { name: 'O1', group: 'origin', partition: '{1,2}|{3,4}|5', P0: [0, 0, 0], dir: [0, 1, -1] },
  { name: 'O2', group: 'origin', partition: '{1,3}|{2,4}|5', P0: [0, 0, 0], dir: [1, 0, -1] },
  { name: 'O3', group: 'origin', partition: '{1,4}|{2,3}|5', P0: [0, 0, 0], dir: [1, -1, 0] },
  { name: 'A1', group: 'A', partition: '{1,5}|{2,4}|3', P0: [-1, 0, 0], dir: [0, 0, 1] },
  { name: 'A2', group: 'A', partition: '{1,5}|{3,4}|2', P0: [-1, 0, 0], dir: [0, 1, 0] },
  { name: 'A3', group: 'A', partition: '{1,3}|{2,5}|4', P0: [-1, 0, 0], dir: [0, -1, 1] },
  { name: 'B1', group: 'B', partition: '{2,5}|{1,4}|3', P0: [0, -1, 0], dir: [0, 0, 1] },
  { name: 'B2', group: 'B', partition: '{2,5}|{3,4}|1', P0: [0, -1, 0], dir: [1, 0, 0] },
  { name: 'B3', group: 'B', partition: '{2,3}|{1,5}|4', P0: [0, -1, 0], dir: [-1, 0, 1] },
  { name: 'C1', group: 'C', partition: '{3,5}|{1,4}|2', P0: [0, 0, -1], dir: [0, 1, 0] },
  { name: 'C2', group: 'C', partition: '{3,5}|{2,4}|1', P0: [0, 0, -1], dir: [1, 0, 0] },
  { name: 'C3', group: 'C', partition: '{2,3}|{1,4}|5', P0: [0, 0, -1], dir: [-1, 1, 0] },
]);

/**
 * 解析系数：F(P₀+t·d) = c₀ + c₁t + c₂t² + c₃t³，
 * 其中 a=(P₀x,P₀y,P₀z,1)、b=(dx,dy,dz,0)、S_a=Σa_i、S_b=Σb_i。
 */
export function clebschLineCoeffs(P0, d) {
  const a = [P0[0], P0[1], P0[2], 1];
  const b = [d[0], d[1], d[2], 0];
  const Sa = a[0] + a[1] + a[2] + a[3];
  const Sb = b[0] + b[1] + b[2] + b[3];
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
  for (let i = 0; i < 4; i++) {
    s0 += a[i] ** 3;
    s1 += a[i] * a[i] * b[i];
    s2 += a[i] * b[i] * b[i];
    s3 += b[i] ** 3;
  }
  return [s0 - Sa ** 3, 3 * (s1 - Sa * Sa * Sb), 3 * (s2 - Sa * Sb * Sb), s3 - Sb ** 3];
}

export function clebschAffineLines() {
  return AFFINE_LINES_RAW.map((L) => {
    const coeffs = clebschLineCoeffs(L.P0, L.dir);
    return { ...L, coeffs, maxCoeff: Math.max(...coeffs.map(Math.abs)) };
  });
}

/** 直线 P(t)=P₀+t·d 与盒 [−R,R]³ 的交段，越界或无交返回 null */
export function clebschClipLine(P0, d, R) {
  let lo = -Infinity;
  let hi = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-12) {
      if (Math.abs(P0[i]) > R + 1e-9) return null;
      continue;
    }
    const t1 = (-R - P0[i]) / d[i];
    const t2 = (R - P0[i]) / d[i];
    lo = Math.max(lo, Math.min(t1, t2));
    hi = Math.min(hi, Math.max(t1, t2));
  }
  if (!(lo < hi)) return null;
  return [add3(P0, mul3(d, lo)), add3(P0, mul3(d, hi))];
}

/* ---------- z 切片 marching squares + Newton 投影 ---------- */

export function clebschSurfaceMesh(R, zSlices, grid, maxMesh) {
  const raw = [];
  let maxResidual = 0;
  const step = (2 * R) / grid;
  const project = (p) => {
    const q = clebschNewtonProject(p);
    maxResidual = Math.max(maxResidual, q.residual);
    const inside = q.p.every((v) => Math.abs(v) <= R + 1e-6);
    return inside && q.residual < CLEBSCH_NEWTON_TOL ? q.p : null;
  };

  for (let k = 0; k < zSlices; k++) {
    const z = -R + (k + 0.5) * (2 * R / zSlices);
    for (let i = 0; i < grid; i++) {
      for (let j = 0; j < grid; j++) {
        const x0 = -R + i * step;
        const y0 = -R + j * step;
        const x1 = x0 + step;
        const y1 = y0 + step;
        const corners = [
          [x0, y0], [x1, y0], [x1, y1], [x0, y1],
        ];
        const vals = corners.map((c) => clebschImplicit(c[0], c[1], z));
        const mask = vals.reduce((m, v, idx) => m | (v >= 0 ? (1 << idx) : 0), 0);
        if (mask === 0 || mask === 15) continue;
        const edges = [
          [0, 1], [1, 2], [2, 3], [3, 0],
        ];
        const cuts = [];
        for (const [u, v] of edges) {
          const fu = vals[u];
          const fv = vals[v];
          if ((fu >= 0) === (fv >= 0)) continue;
          const s = fu / (fu - fv);
          cuts.push(project([
            corners[u][0] + s * (corners[v][0] - corners[u][0]),
            corners[u][1] + s * (corners[v][1] - corners[u][1]),
            z,
          ]));
        }
        if (cuts.length !== 2 || !cuts[0] || !cuts[1]) continue;
        if (mask === 5 || mask === 10) {
          const fc = clebschImplicit((x0 + x1) / 2, (y0 + y1) / 2, z);
          if ((fc >= 0) !== (mask === 5)) continue;
        }
        raw.push([cuts[0], cuts[1]]);
      }
    }
  }

  let segs = raw;
  if (raw.length > maxMesh) {
    segs = [];
    for (let n = 0; n < maxMesh; n++) {
      segs.push(raw[Math.floor((n * raw.length) / maxMesh)]);
    }
  }
  return { segments: segs, rawCount: raw.length, maxResidual };
}

/** 在曲面上取活动标架基点：先沿 z 扫描变号区间，再二分求 F(x,y,z)=0 */
export function clebschFramePoint(R) {
  const x = Math.min(0.45 * R, 0.9);
  const y = -0.21 * x;
  const steps = 64;
  let a = -R, b = R, fa = clebschImplicit(x, y, -R), fb = 0;
  let found = false;
  for (let k = 0; k < steps; k++) {
    const z0 = -R + (k * 2 * R) / steps;
    const z1 = -R + ((k + 1) * 2 * R) / steps;
    const f0 = clebschImplicit(x, y, z0);
    const f1 = clebschImplicit(x, y, z1);
    if ((f0 >= 0) !== (f1 >= 0)) { a = z0; b = z1; fa = f0; fb = f1; found = true; break; }
  }
  if (!found) return { ok: false, error: '活动标架基点求根失败' };
  for (let i = 0; i < 80; i++) {
    const m = 0.5 * (a + b);
    const fm = clebschImplicit(x, y, m);
    if ((fm >= 0) === (fa >= 0)) { a = m; fa = fm; } else { b = m; fb = fm; }
  }
  const z = 0.5 * (a + b);
  const p = [x, y, z];
  const g = clebschGrad(x, y, z);
  const gn = norm3(g);
  if (!(gn > 1e-8)) return { ok: false, error: '活动标架法向退化' };
  const n = mul3(g, 1 / gn);
  let e1 = cross3(n, [0, 0, 1]);
  if (norm3(e1) < 1e-6) e1 = cross3(n, [0, 1, 0]);
  e1 = mul3(e1, 1 / norm3(e1));
  const e2 = cross3(n, e1);
  return { ok: true, point: p, normal: n, e1, e2, residual: Math.abs(clebschImplicit(x, y, z)) };
}

/* ---------- 参数解析与不变量原子校验 ---------- */

export function clebschGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const c = cmd;

  const R = c.R === undefined ? CLEBSCH_R_DEFAULT : num(c.R);
  if (R === null || R < CLEBSCH_R_MIN || R > CLEBSCH_R_MAX) return { ok: false, error: `R 需为 ${CLEBSCH_R_MIN}~${CLEBSCH_R_MAX}` };
  const zSlices = c.zSlices === undefined ? CLEBSCH_Z_SLICES_DEFAULT : num(c.zSlices);
  if (zSlices === null || !Number.isInteger(zSlices) || zSlices < CLEBSCH_Z_SLICES_MIN || zSlices > CLEBSCH_Z_SLICES_MAX) {
    return { ok: false, error: `zSlices 需为 ${CLEBSCH_Z_SLICES_MIN}~${CLEBSCH_Z_SLICES_MAX} 的整数` };
  }
  const grid = c.grid === undefined ? CLEBSCH_GRID_DEFAULT : num(c.grid);
  if (grid === null || !Number.isInteger(grid) || grid < CLEBSCH_GRID_MIN || grid > CLEBSCH_GRID_MAX) {
    return { ok: false, error: `grid 需为 ${CLEBSCH_GRID_MIN}~${CLEBSCH_GRID_MAX} 的整数` };
  }
  const maxMesh = c.maxMesh === undefined ? CLEBSCH_MAX_MESH_DEFAULT : num(c.maxMesh);
  if (maxMesh === null || !Number.isInteger(maxMesh) || maxMesh < CLEBSCH_MAX_MESH_MIN || maxMesh > CLEBSCH_MAX_MESH_MAX) {
    return { ok: false, error: `maxMesh 需为 ${CLEBSCH_MAX_MESH_MIN}~${CLEBSCH_MAX_MESH_MAX} 的整数` };
  }
  const frameScale = c.frameScale === undefined ? CLEBSCH_FRAME_SCALE_DEFAULT : num(c.frameScale);
  if (frameScale === null || frameScale < CLEBSCH_FRAME_SCALE_MIN || frameScale > CLEBSCH_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${CLEBSCH_FRAME_SCALE_MIN}~${CLEBSCH_FRAME_SCALE_MAX}` };
  }
  const mode = c.mode === undefined ? CLEBSCH_MODE_DEFAULT : c.mode;
  if (!CLEBSCH_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = c.axis === undefined ? 'z' : c.axis;
  if (!CLEBSCH_AXES.includes(axis)) return { ok: false, error: 'axis 非法' };
  const center = c.center === undefined ? [0, 0, 0] : parseCenter(c.center);
  if (!center) return { ok: false, error: 'center 非法' };

  // 原子不变量：12 条仿射实直线 F(P₀+t·d) ≡ 0
  const lines = clebschAffineLines();
  let maxLineCoeff = 0;
  for (const L of lines) {
    maxLineCoeff = Math.max(maxLineCoeff, L.maxCoeff);
    if (L.maxCoeff >= CLEBSCH_LINE_TOL) return { ok: false, error: '12 条直线恒等残差超限' };
  }
  const originLines = lines.filter((L) => L.group === 'origin');
  const affineLines = lines.filter((L) => L.group !== 'origin');
  if (originLines.length !== 3 || affineLines.length !== 9) return { ok: false, error: '直线族计数异常' };
  for (const L of originLines) {
    if (Math.abs(dot3(L.P0, L.dir)) > 1e-12 || Math.abs(L.P0[0] + L.P0[1] + L.P0[2]) > 1e-12) {
      return { ok: false, error: '过原点直线共面性失败' };
    }
  }
  const abc = [[-1, 0, 0], [0, -1, 0], [0, 0, -1]];
  for (const p of abc) {
    if (Math.abs(p[0] + p[1] + p[2] + 1) > 1e-12 || Math.abs(clebschImplicit(p[0], p[1], p[2])) > 1e-12) {
      return { ok: false, error: 'ABC 特征点失败' };
    }
  }
  const ab = Math.hypot(abc[0][0] - abc[1][0], abc[0][1] - abc[1][1], abc[0][2] - abc[1][2]);
  const bc = Math.hypot(abc[1][0] - abc[2][0], abc[1][1] - abc[2][1], abc[1][2] - abc[2][2]);
  if (Math.abs(ab - Math.SQRT2) > 1e-9 || Math.abs(bc - Math.SQRT2) > 1e-9) return { ok: false, error: 'ABC 等边性失败' };

  // 光滑性：∇F=0 的所有候选都不在曲面上（最小 |F| = 3/4）
  let minSingResidual = Infinity;
  for (const p of clebschSingularCandidates()) {
    minSingResidual = Math.min(minSingResidual, Math.abs(clebschImplicit(p[0], p[1], p[2])));
  }
  if (!(minSingResidual > 0.5)) return { ok: false, error: '曲面光滑性校验失败' };

  // S₃ 对称残差
  let maxSym = 0;
  for (const p of [[0.37, -0.81, 1.23], [-1.4, 0.5, 0.7], [1.1, 1.9, -0.6], [0, 0, 0], abc[0]]) {
    maxSym = Math.max(maxSym, clebschSymmetryResidual(p[0], p[1], p[2]));
  }
  if (!(maxSym < 1e-9)) return { ok: false, error: 'S₃ 对称残差超限' };

  // 隐式等值线网格 + Newton 投影残差
  const mesh = clebschSurfaceMesh(R, zSlices, grid, maxMesh);
  if (!(mesh.maxResidual < CLEBSCH_NEWTON_TOL)) return { ok: false, error: '隐式网格残差超限' };

  const frame = clebschFramePoint(R);
  if (!frame.ok || !(frame.residual < CLEBSCH_NEWTON_TOL)) return { ok: false, error: frame.error || '标架基点残差超限' };

  // 12 条直线在盒内的裁剪段
  const clipped = lines.map((L) => ({ ...L, seg: clebschClipLine(L.P0, L.dir, R) }));
  const visibleLines = clipped.filter((L) => L.seg);

  return {
    ok: true,
    R, zSlices, grid, maxMesh, frameScale, mode, axis, center,
    lines: clipped, visibleLines, mesh, frame,
    maxLineCoeff, minSingResidual, maxSym,
    originLineCount: 3, affineLineCount: 12, infinityLineCount: 3, complexLineCount: 12, totalLineCount: 27,
    extent: Math.max(R, 1),
  };
}

/** 命令执行器入口：纯几何解 + 图元产出；失败整条原子拒绝、零副作用 */
export function resolveClebschCubic3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'originLineColor', 'affineLineColor', 'axisColor',
    'frameColor', 'pointColor', 'labelColor', 'accentColor',
  ];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = clebschGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = c.vertexSize === undefined ? CLEBSCH_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < CLEBSCH_VERTEX_SIZE_MIN || vertexSize > CLEBSCH_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${CLEBSCH_VERTEX_SIZE_MIN}~${CLEBSCH_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? CLEBSCH_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };

  const modeDefaults = {
    asSurface: geo.mode === 'both' || geo.mode === 'surface',
    asLines: geo.mode !== 'surface',
    asAxis: geo.mode === 'both' || geo.mode === 'analysis',
    asFrame: geo.mode === 'both',
    asPoints: geo.mode !== 'surface',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (c[f] === undefined) { flags[f] = def; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'clebschcubic3d' : c.id;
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

  const pal = CLEBSCH_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((p) => typeof p !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((p) => p.trim());
  }
  const surfaceColor = color(c.surfaceColor !== undefined ? c.surfaceColor : colors[0], pal[0]);
  const originLineColor = color(c.originLineColor !== undefined ? c.originLineColor : colors[1], pal[1]);
  const affineLineColor = color(c.affineLineColor !== undefined ? c.affineLineColor : colors[2], pal[2]);
  const axisColor = color(c.axisColor !== undefined ? c.axisColor : colors[3], pal[3]);
  const frameColor = color(c.frameColor !== undefined ? c.frameColor : colors[4], pal[4]);
  const labelColor = color(c.labelColor !== undefined ? c.labelColor : colors[5], DEFAULT_LABEL_COLOR);
  const pointColor = color(c.pointColor !== undefined ? c.pointColor : colors[6], pal[6]);
  const accentColor = color(c.accentColor !== undefined ? c.accentColor : colors[8], pal[8]);
  const lineOpacity = opacity(c.opacity);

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
  const { R, frameScale, axis, center, mesh, visibleLines, frame } = geo;
  const W = (p) => r4Vec(localToWorld(axis, center, p[0], p[1], p[2]));

  // 隐式曲面等值线网格（每条端点已 Newton 投影到 F=0）
  if (flags.asSurface) {
    mesh.segments.forEach((seg, k) => {
      items.push(mkLine(nextId(`${stem}_sf${k}`), W(seg[0]), W(seg[1]), surfaceColor));
    });
  }

  // 12 条仿射实直线（3 条过 O + 9 条过 A/B/C）
  if (flags.asLines) {
    visibleLines.forEach((L, k) => {
      items.push(mkLine(
        nextId(`${stem}_ln_${L.name}`),
        W(L.seg[0]), W(L.seg[1]),
        L.group === 'origin' ? originLineColor : affineLineColor,
      ));
    });
  }

  // 坐标轴与 ABC 所在平面 x+y+z=−1 的参考线
  const axisLen = Math.min(1.35 * R, 5.4);
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`), W([0, 0, 0]), W([axisLen, 0, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, 0, 0]), W([0, axisLen, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, 0]), W([0, 0, axisLen]), axisColor));
    const q = 0.6 * R;
    items.push(mkLine(nextId(`${stem}_pl1`), W([-q, q - 1, -q]), W([q, -q - 1, -q]), accentColor));
    items.push(mkLine(nextId(`${stem}_pl2`), W([-q, -q, q - 1]), W([q, -q, -q - 1]), accentColor));
  }

  // 正交活动标架：法向 ∇F/|∇F| 与两个切向
  if (flags.asFrame) {
    const s = frameScale * Math.max(R, 0.5);
    const base = frame.point;
    items.push(mkLine(nextId(`${stem}_fn`), W(base), W(add3(base, mul3(frame.normal, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fe1`), W(base), W(add3(base, mul3(frame.e1, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_fe2`), W(base), W(add3(base, mul3(frame.e2, s))), frameColor));
  }

  // 特征点：O 与 A/B/C 与标架基点
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_pO`), W([0, 0, 0]), originLineColor, vertexSize));
    [[-1, 0, 0], [0, -1, 0], [0, 0, -1]].forEach((p, k) => {
      items.push(mkPoint(nextId(`${stem}_pABC${k}`), W(p), pointColor, vertexSize));
    });
    items.push(mkPoint(nextId(`${stem}_pF`), W(frame.point), accentColor, vertexSize));
  }

  // 标注与读数
  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`), 'O(0,0,0) 为 3 条实直线的交点，这 3 条直线共面于 x+y+z=0', W([lift, lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lA`), 'A(−1,0,0)、B(0,−1,0)、C(0,0,−1) 共面于 x+y+z=−1，边长 √2 等边三角形，各过 3 条实直线', W([-1 - lift, -lift, lift])));
    items.push(mkLabel(nextId(`${stem}_l27`), 'Clebsch 对角三次曲面：P⁴ 中 ΣXᵢ=0 与 ΣXᵢ³=0，S₅ 对称、27 条直线（15 实 + 12 复）', W([R + lift, -lift, lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `Clebsch 对角三次曲面 R=${r4(R)}；F=x³+y³+z³+1−(x+y+z+1)³=0，∇F=3(x²−S²,y²−S²,z²−S²)，S=x+y+z+1`,
      '齐次 P⁴：ΣXᵢ=0、ΣXᵢ³=0（i=1..5），S₅ 对称光滑三次曲面，含 27 条直线（15 实 + 12 复）',
      '15 条实直线中 3 条在无穷远 W=0，12 条在仿射片：3 条过 O、9 条过 A/B/C 各 3 条',
      `光滑性：∇F=0 的 5 个候选 |F| 最小值 ${r4(geo.minSingResidual)}（=3/4）> 0，仿射片处处正则`,
      `S₃ 坐标置换对称残差 ${geo.maxSym.toExponential(2)}；12 条直线 F(P₀+t·d)≡0 系数最大残差 ${geo.maxLineCoeff.toExponential(2)}`,
      `隐式网格 ${mesh.segments.length} 段（抽稀前 ${mesh.rawCount} 段），端点 |F| 最大残差 ${mesh.maxResidual.toExponential(2)}`,
      `标架法向 n=∇F/|∇F| 与切向 e₁,e₂ 两两正交；活动标架基点 F 残差 ${frame.residual.toExponential(2)}`,
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], W([0, -0.12 * R, (n + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      R, zSlices: geo.zSlices, grid: geo.grid, maxMesh: geo.maxMesh,
      frameScale, axis: geo.axis, mode: geo.mode,
      itemCount: items.length, meshCount: mesh.segments.length, rawMeshCount: mesh.rawCount,
      visibleLineCount: visibleLines.length, lineCount: geo.totalLineCount,
      originLineCount: geo.originLineCount, affineLineCount: geo.affineLineCount,
      infinityLineCount: geo.infinityLineCount, complexLineCount: geo.complexLineCount,
      maxLineCoeff: geo.maxLineCoeff, minSingResidual: geo.minSingResidual, maxSym: geo.maxSym,
      maxImplicit: mesh.maxResidual, frameResidual: frame.residual, extent: geo.extent,
    },
  };
}
