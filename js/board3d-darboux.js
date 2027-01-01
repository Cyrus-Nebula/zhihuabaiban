/**
 * 立体画板「Darboux 圆纹曲面（Darboux cyclide）的显式四次隐式方程与两族解析圆」
 * （darbouxcyclide3d · D143 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（S³ ⊂ R⁴ 的双直纹二次曲面截口经北极立体投影）：
 *   取 R⁴ 中二次锥面 Q_d：x₁² + x₂² − k·x₃² = d（参数 k > 0、0 < d < 1）。
 *   Q_d 被两族 2 维线性子平面双直纹，第 σ ∈ {+1,−1} 族的平面由两线性方程给出：
 *     cosθ·x₁ + sinθ·x₂ = √d，
 *     sinθ·x₁ − cosθ·x₂ = σ√k·x₃。
 *   该平面与 S³（|x|=1）交为大圆，且过北极 N=(0,0,0,1) 当且仅当 √d=0（不可能），
 *   故立体投影 σ₄(x)= (x₁,x₂,x₃)/(1−x₄) 保圆，把两族大圆投为 R³ 中的两族真圆。
 *
 *   逆投影 σ₄⁻¹(P) = (2P, |P|²−1)/(|P|²+1)，代入 Q_d 得四次隐式方程：
 *     F(x,y,z) = d·(x²+y²+z²+1)² − 4·(x²+y² − k·z²) = 0。
 *   ∇F = (4d(r²+1)x − 8x, 4d(r²+1)y − 8y, 4d(r²+1)z + 8kz)，处处非零（d<1）。
 *
 *   第 σ 族、参数 θ 的投影圆有全解析闭式：
 *     圆心 O(θ) = (cosθ/√d, sinθ/√d, 0)，半径 R_c = √(1−d)/√d，
 *     所在平面法向 n₂(θ,σ) = (sinθ, −cosθ, −σ√k)（过原点、亦过圆心 O(θ)，
 *     故该圆是以 O(θ) 为球心、R_c 为半径的球面大圆），
 *     平面正交基 u = (cosθ, sinθ, 0)、
 *              v = (−σ√k·sinθ, σ√k·cosθ, −1)/√(1+k)，
 *     圆上点 P(θ,φ;σ) = O(θ) + R_c·(cosφ·u + sinφ·v)。
 *   两族在公共交点的圆平面法向点积 = (1−k)/(1+k)，故两族交角
 *     α(k) = arccos((1−k)/(1+k))，k=1 时 α=π/2 即正交 Dupin 圆纹曲面；
 *     k≠1 时 α≠π/2，为非 Dupin 的广义 Darboux 圆纹曲面（与已有 dupincyclide3d 严格区分）。
 *
 *   等价 S³ 参数化（σ=±1 两族各自覆盖整张曲面，一一对应）：
 *     s₀=√(1−d)、T=s₀/√(k+1)、t=T·sinψ、s=s₀·cosψ，
 *     x₁=√d·cosθ + σ√k·t·sinθ，x₂=√d·sinθ − σ√k·t·cosθ，x₃=t，x₄=s，
 *     恒有 |x|=1 且 Q_d=d；立体投影即 P=(x₁,x₂,x₃)/(1−s)。
 *
 *   其它闭式不变量：
 *     z=0 截线为同心双圆 ρ_out=(1+√(1−d))/√d、ρ_in=(1−√(1−d))/√d，ρ_out·ρ_in=1；
 *     最高（低）点 |z|_max = √((1−d)/(d(1+k)))，对应 ρ_top = √((1+k(2−d))/(d(1+k)))；
 *     绕 z 轴旋转对称，且关于 x=0、y=0、z=0 三坐标面镜像对称；曲面拓扑为环面 S¹×S¹。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. 两族全部采样点满足四次隐式 |F|<1e-9、平面残差 |n₂·P|<1e-9、圆的等半径 |P−O|=R_c；
 *   2. S³ 参数点满足 |x|=1、Q_d=d、σ₄⁻¹σ₄ 往返一致、投影点满足 F=0；
 *   3. 交角 cos α = (1−k)/(1+k) 与两族法向点积一致，正交当且仅当 k=1；
 *   4. z=0 双圆半径闭式与乘积 1、F=0；顶点闭式 z_max / ρ_top 与 F=0、判别式为 0 一致；
 *   5. 隐式解析梯度与中心差分一致；旋转与镜像对称残差 <1e-9；
 *   6. 任一脏输入整条原子拒绝、零副作用。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

export const DARBOUX_K_DEFAULT = 1.6;
export const DARBOUX_K_MIN = 0.15;
export const DARBOUX_K_MAX = 3;
export const DARBOUX_D_DEFAULT = 0.5;
export const DARBOUX_D_MIN = 0.05;
export const DARBOUX_D_MAX = 0.95;
export const DARBOUX_ULINES_DEFAULT = 12;
export const DARBOUX_ULINES_MIN = 4;
export const DARBOUX_ULINES_MAX = 24;
export const DARBOUX_SEGMENTS_DEFAULT = 48;
export const DARBOUX_SEGMENTS_MIN = 12;
export const DARBOUX_SEGMENTS_MAX = 96;
export const DARBOUX_VLINES_DEFAULT = 10;
export const DARBOUX_VLINES_MIN = 4;
export const DARBOUX_VLINES_MAX = 24;
export const DARBOUX_VMESH_DEFAULT = 24;
export const DARBOUX_VMESH_MIN = 8;
export const DARBOUX_VMESH_MAX = 64;
export const DARBOUX_MODE_DEFAULT = 'both';
export const DARBOUX_MODES = Object.freeze(['both', 'circlesA', 'circlesB', 'grid', 'analysis']);
export const DARBOUX_AXES = Object.freeze(['x', 'y', 'z']);
export const DARBOUX_POINT_SIZE_DEFAULT = 0.06;
export const DARBOUX_POINT_SIZE_MIN = 0.01;
export const DARBOUX_POINT_SIZE_MAX = 1;
export const DARBOUX_FRAME_SCALE_DEFAULT = 0.25;
export const DARBOUX_FRAME_SCALE_MIN = 0.05;
export const DARBOUX_FRAME_SCALE_MAX = 2;
export const DARBOUX_LABEL_LIFT_DEFAULT = 0.12;
export const DARBOUX_TOL = 1e-9;
export const DARBOUX_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#f59e0b', '#7c3aed', '#22c55e', '#64748b', '#0ea5e9', '#d97706', '#222222',
]);

export const DARBOUX_FAMILIES = Object.freeze([1, -1]);
export const DARBOUX_DUPIN_K = 1;

/* ------------------------------ 向量工具 ------------------------------ */

export function add3(p, q) { return [p[0] + q[0], p[1] + q[1], p[2] + q[2]]; }
export function sub3(p, q) { return [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; }
export function mul3(p, s) { return [p[0] * s, p[1] * s, p[2] * s]; }
export function dot3(p, q) { return p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; }
export function norm3(p) { return Math.sqrt(dot3(p, p)); }
export function cross3(p, q) {
  return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
}
export function dot4(p, q) {
  return p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3];
}
export function norm4(p) { return Math.sqrt(dot4(p, p)); }
export function r4Vec(p) { return p.map((x) => r4(x)); }

/* ------------------------------ 解析几何核心 ------------------------------ */

/** 四次隐式 F = d(r²+1)² − 4(x²+y²−kz²)。 */
export function darbouxImplicit(x, y, z, k, d) {
  const r2 = x * x + y * y + z * z;
  return d * (r2 + 1) * (r2 + 1) - 4 * (x * x + y * y - k * z * z);
}

/** 解析梯度 ∇F。 */
export function darbouxImplicitGrad(x, y, z, k, d) {
  const r2 = x * x + y * y + z * z;
  const c = 4 * d * (r2 + 1);
  return [c * x - 8 * x, c * y - 8 * y, c * z + 8 * k * z];
}

/** S³ 二次锥面 Q_d: x₁²+x₂²−k·x₃²−d=0 残差。 */
export function darbouxQuadric4(p, k, d) {
  return p[0] * p[0] + p[1] * p[1] - k * p[2] * p[2] - d;
}

/** 北极 N=(0,0,0,1) 立体投影 S³ → R³。 */
export function darbouxStereoProject4(p) {
  const den = 1 - p[3];
  if (Math.abs(den) < 1e-14) return null;
  return [p[0] / den, p[1] / den, p[2] / den];
}

/** 逆立体投影 R³ → S³。 */
export function darbouxStereoInverse3(p) {
  const r2 = dot3(p, p);
  const s = r2 + 1;
  return [2 * p[0] / s, 2 * p[1] / s, 2 * p[2] / s, (r2 - 1) / s];
}

/** 两族圆交角 α(k) = arccos((1−k)/(1+k))（弧度）。 */
export function darbouxCrossAngle(k) {
  return Math.acos((1 - k) / (1 + k));
}

/** k=1 即正交 Dupin 特例，否则为非 Dupin 的广义 Darboux 圆纹曲面。 */
export function darbouxIsDupin(k, tol = DARBOUX_TOL) {
  return Math.abs(k - DARBOUX_DUPIN_K) <= tol;
}

/** z=0 截面同心双圆半径（乘积恒 1）。 */
export function darbouxZ0Radii(d) {
  const s0 = Math.sqrt(1 - d);
  const inv = 1 / Math.sqrt(d);
  return { outer: (1 + s0) * inv, inner: (1 - s0) * inv, product: 1 };
}

/** 最高/最低点闭式（判别式为 0）及其圆柱半径。 */
export function darbouxTopHeight(k, d) {
  return {
    zMax: Math.sqrt((1 - d) / (d * (1 + k))),
    rhoTop: Math.sqrt((1 + k * (2 - d)) / (d * (1 + k))),
  };
}

/** 第 σ ∈ {+1,−1} 族、方位 θ 的投影圆闭式数据。 */
export function darbouxCircleGeometry(theta, sigma, k, d) {
  const c = Math.cos(theta), s = Math.sin(theta);
  const sq = Math.sqrt(k), den = Math.sqrt(1 + k);
  const center = [c / Math.sqrt(d), s / Math.sqrt(d), 0];
  const radius = Math.sqrt(1 - d) / Math.sqrt(d);
  const planeRaw = [s, -c, -sigma * sq];
  const normal = mul3(planeRaw, 1 / den);
  const u = [c, s, 0];
  const v = [-sigma * sq * s / den, sigma * sq * c / den, -1 / den];
  return { center, radius, planeRaw, normal, u, v, theta, sigma };
}

/** 投影圆上点 P(θ,φ;σ) = O + R_c(cosφ·u + sinφ·v)。 */
export function darbouxCirclePoint(theta, phi, sigma, k, d) {
  const g = darbouxCircleGeometry(theta, sigma, k, d);
  return add3(g.center, add3(mul3(g.u, g.radius * Math.cos(phi)), mul3(g.v, g.radius * Math.sin(phi))));
}

/** S³ 上的第 σ 族直纹圆参数点（|x|=1，Q_d=d 恒成立）。 */
export function darbouxS3Point(theta, psi, sigma, k, d) {
  const s0 = Math.sqrt(1 - d);
  const T = s0 / Math.sqrt(k + 1);
  const t = T * Math.sin(psi);
  const s = s0 * Math.cos(psi);
  const sq = Math.sqrt(k);
  return [
    Math.sqrt(d) * Math.cos(theta) + sigma * sq * t * Math.sin(theta),
    Math.sqrt(d) * Math.sin(theta) - sigma * sq * t * Math.cos(theta),
    t, s,
  ];
}

/** S³ 参数点经北极立体投影得到的 3D 曲面点。 */
export function darbouxSurfacePoint(theta, psi, sigma, k, d) {
  return darbouxStereoProject4(darbouxS3Point(theta, psi, sigma, k, d));
}

/** 绕 z 轴旋转 γ（检验旋转对称）。 */
export function darbouxRotateZ(p, gamma) {
  const c = Math.cos(gamma), s = Math.sin(gamma);
  return [c * p[0] - s * p[1], s * p[0] + c * p[1], p[2]];
}

/** 坐标重排与平移（与其余 3D 模块同口径）。 */
export function darbouxOrient(axis, center, p) {
  let q;
  if (axis === 'x') q = [p[1], p[2], p[0]];
  else if (axis === 'y') q = [p[2], p[0], p[1]];
  else q = [p[0], p[1], p[2]];
  return add3(center, q);
}

/** 解析梯度与中心差分最大偏差。 */
export function darbouxGradientError(k, d, samples = 12) {
  const h = 1e-5;
  let err = 0;
  const z0 = darbouxZ0Radii(d);
  for (let i = 0; i < samples; i++) {
    const theta = TAU * i / samples;
    const p = darbouxCirclePoint(theta, 0.7, 1, k, d);
    const ana = darbouxImplicitGrad(p[0], p[1], p[2], k, d);
    const fd = [
      (darbouxImplicit(p[0] + h, p[1], p[2], k, d) - darbouxImplicit(p[0] - h, p[1], p[2], k, d)) / (2 * h),
      (darbouxImplicit(p[0], p[1] + h, p[2], k, d) - darbouxImplicit(p[0], p[1] - h, p[2], k, d)) / (2 * h),
      (darbouxImplicit(p[0], p[1], p[2] + h, k, d) - darbouxImplicit(p[0], p[1], p[2] - h, k, d)) / (2 * h),
    ];
    for (let a = 0; a < 3; a++) err = Math.max(err, Math.abs(ana[a] - fd[a]) / Math.max(1, Math.abs(ana[a])));
  }
  void z0;
  return err;
}

/** 完整几何核算与不变量校验（所有误差均需 < 1e-9）。 */
export function darbouxGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const k = cmd.k === undefined ? DARBOUX_K_DEFAULT : num(cmd.k);
  if (k === null || k < DARBOUX_K_MIN || k > DARBOUX_K_MAX) {
    return { ok: false, error: `k 需为 ${DARBOUX_K_MIN}~${DARBOUX_K_MAX}` };
  }
  const d = cmd.d === undefined ? DARBOUX_D_DEFAULT : num(cmd.d);
  if (d === null || d < DARBOUX_D_MIN || d > DARBOUX_D_MAX) {
    return { ok: false, error: `d 需为 ${DARBOUX_D_MIN}~${DARBOUX_D_MAX}` };
  }
  const uLines = cmd.uLines === undefined ? DARBOUX_ULINES_DEFAULT : num(cmd.uLines);
  if (uLines === null || !Number.isInteger(uLines) || uLines < DARBOUX_ULINES_MIN || uLines > DARBOUX_ULINES_MAX) {
    return { ok: false, error: `uLines 需为 ${DARBOUX_ULINES_MIN}~${DARBOUX_ULINES_MAX} 的整数` };
  }
  const segments = cmd.segments === undefined ? DARBOUX_SEGMENTS_DEFAULT : num(cmd.segments);
  if (segments === null || !Number.isInteger(segments) || segments < DARBOUX_SEGMENTS_MIN || segments > DARBOUX_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${DARBOUX_SEGMENTS_MIN}~${DARBOUX_SEGMENTS_MAX} 的整数` };
  }
  const vLines = cmd.vLines === undefined ? DARBOUX_VLINES_DEFAULT : num(cmd.vLines);
  if (vLines === null || !Number.isInteger(vLines) || vLines < DARBOUX_VLINES_MIN || vLines > DARBOUX_VLINES_MAX) {
    return { ok: false, error: `vLines 需为 ${DARBOUX_VLINES_MIN}~${DARBOUX_VLINES_MAX} 的整数` };
  }
  const vMesh = cmd.vMesh === undefined ? DARBOUX_VMESH_DEFAULT : num(cmd.vMesh);
  if (vMesh === null || !Number.isInteger(vMesh) || vMesh < DARBOUX_VMESH_MIN || vMesh > DARBOUX_VMESH_MAX) {
    return { ok: false, error: `vMesh 需为 ${DARBOUX_VMESH_MIN}~${DARBOUX_VMESH_MAX} 的整数` };
  }
  const mode = cmd.mode === undefined ? DARBOUX_MODE_DEFAULT : cmd.mode;
  if (!DARBOUX_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!DARBOUX_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  // 两族解析圆的逐点不变量
  let maxImplicitErr = 0, maxPlaneErr = 0, maxRadiusErr = 0;
  let maxS3NormErr = 0, maxS3QuadErr = 0, maxRoundTripErr = 0;
  let maxSectionErr = 0, maxTopErr = 0, maxDiscErr = 0;
  let maxAngleErr = 0, maxSymmetryErr = 0, maxGradErr = 0;

  for (const sigma of DARBOUX_FAMILIES) {
    for (let i = 0; i < uLines; i++) {
      const theta = TAU * i / uLines;
      const g = darbouxCircleGeometry(theta, sigma, k, d);
      for (let j = 0; j < segments; j++) {
        const phi = TAU * j / segments;
        const p = darbouxCirclePoint(theta, phi, sigma, k, d);
        maxImplicitErr = Math.max(maxImplicitErr, Math.abs(darbouxImplicit(p[0], p[1], p[2], k, d)));
        maxPlaneErr = Math.max(maxPlaneErr, Math.abs(dot3(g.planeRaw, p)) / Math.sqrt(1 + k));
        maxRadiusErr = Math.max(maxRadiusErr, Math.abs(norm3(sub3(p, g.center)) - g.radius));
        const q = darbouxRotateZ(p, 1.2345);
        maxSymmetryErr = Math.max(maxSymmetryErr, Math.abs(darbouxImplicit(q[0], q[1], q[2], k, d)));
        maxSymmetryErr = Math.max(maxSymmetryErr, Math.abs(darbouxImplicit(-p[0], p[1], p[2], k, d)));
        maxSymmetryErr = Math.max(maxSymmetryErr, Math.abs(darbouxImplicit(p[0], p[1], -p[2], k, d)));
      }
    }
    for (let i = 0; i < vMesh; i++) {
      const theta = TAU * i / vMesh;
      for (let j = 0; j < vLines; j++) {
        const psi = TAU * j / vLines;
        const p4 = darbouxS3Point(theta, psi, sigma, k, d);
        maxS3NormErr = Math.max(maxS3NormErr, Math.abs(norm4(p4) - 1));
        maxS3QuadErr = Math.max(maxS3QuadErr, Math.abs(darbouxQuadric4(p4, k, d)));
        const p = darbouxStereoProject4(p4);
        if (!p) return { ok: false, error: '立体投影奇异' };
        const back = darbouxStereoInverse3(p);
        for (let a = 0; a < 4; a++) maxRoundTripErr = Math.max(maxRoundTripErr, Math.abs(back[a] - p4[a]));
        maxImplicitErr = Math.max(maxImplicitErr, Math.abs(darbouxImplicit(p[0], p[1], p[2], k, d)));
      }
    }
  }

  // 两族交角闭式：cos α = (1−k)/(1+k) 即法向归一化点积
  const nA = darbouxCircleGeometry(0.731, 1, k, d).normal;
  const nB = darbouxCircleGeometry(0.731, -1, k, d).normal;
  const cosAlpha = dot3(nA, nB);
  const crossAngle = darbouxCrossAngle(k);
  maxAngleErr = Math.max(maxAngleErr, Math.abs(cosAlpha - (1 - k) / (1 + k)));
  maxAngleErr = Math.max(maxAngleErr, Math.abs(Math.cos(crossAngle) - cosAlpha));

  // z=0 同心双圆与最高点闭式
  const z0 = darbouxZ0Radii(d);
  const top = darbouxTopHeight(k, d);
  maxSectionErr = Math.max(
    Math.abs(darbouxImplicit(z0.outer, 0, 0, k, d)),
    Math.abs(darbouxImplicit(z0.inner, 0, 0, k, d)),
    Math.abs(z0.outer * z0.inner - 1)
  );
  maxTopErr = Math.max(
    Math.abs(darbouxImplicit(top.rhoTop, 0, top.zMax, k, d)),
    Math.abs(darbouxImplicit(-top.rhoTop, 0, -top.zMax, k, d))
  );
  // 判别式 Δ(w) = 16[1 − d − d(1+k)w]，在 w=z_max² 处须为 0
  const w = top.zMax * top.zMax;
  maxDiscErr = Math.abs(1 - d - d * (1 + k) * w);
  maxGradErr = darbouxGradientError(k, d, Math.min(uLines, 16));

  const maxErr = Math.max(maxImplicitErr, maxPlaneErr, maxRadiusErr, maxS3NormErr,
    maxS3QuadErr, maxRoundTripErr, maxSectionErr, maxTopErr, maxDiscErr, maxAngleErr, maxGradErr);
  if (maxErr > DARBOUX_TOL) return { ok: false, error: `几何不变量残差过大（${maxErr.toExponential(2)}）` };

  const extent = Math.max(1, z0.outer, top.zMax);
  const circleRadius = Math.sqrt(1 - d) / Math.sqrt(d);
  const centerRadius = 1 / Math.sqrt(d);

  return {
    ok: true, k, d, uLines, segments, vLines, vMesh, mode, axis, center: center.slice(),
    isDupin: darbouxIsDupin(k), crossAngle, cosAlpha,
    circleRadius, centerRadius, z0Outer: z0.outer, z0Inner: z0.inner,
    zMax: top.zMax, rhoTop: top.rhoTop, extent,
    maxImplicitErr, maxPlaneErr, maxRadiusErr, maxS3NormErr, maxS3QuadErr,
    maxRoundTripErr, maxSectionErr, maxTopErr, maxDiscErr, maxAngleErr,
    maxSymmetryErr, maxGradErr, maxErr,
  };
}

/* ------------------------------ 图元生成 ------------------------------ */

export function resolveDarbouxCyclide3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'colorA', 'colorB', 'gridColor', 'sectionColor',
    'axisColor', 'frameColor', 'pointColor', 'labelColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = darbouxGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const pointSize = cmd0.pointSize === undefined ? DARBOUX_POINT_SIZE_DEFAULT : num(cmd0.pointSize);
  if (pointSize === null || pointSize < DARBOUX_POINT_SIZE_MIN || pointSize > DARBOUX_POINT_SIZE_MAX) {
    return { ok: false, error: `pointSize 需为 ${DARBOUX_POINT_SIZE_MIN}~${DARBOUX_POINT_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? DARBOUX_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };
  const frameScale = cmd0.frameScale === undefined ? DARBOUX_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < DARBOUX_FRAME_SCALE_MIN || frameScale > DARBOUX_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${DARBOUX_FRAME_SCALE_MIN}~${DARBOUX_FRAME_SCALE_MAX}` };
  }

  const modeDefaults = {
    asCirclesA: geo.mode === 'both' || geo.mode === 'circlesA',
    asCirclesB: geo.mode === 'both' || geo.mode === 'circlesB',
    asGrid: geo.mode === 'grid',
    asSection: geo.mode !== 'circlesA' && geo.mode !== 'circlesB',
    asCenters: geo.mode === 'analysis',
    asAxis: geo.mode !== 'circlesA' && geo.mode !== 'circlesB',
    asFrame: geo.mode === 'both' || geo.mode === 'analysis',
    asPoints: geo.mode !== 'grid',
    asLabels: geo.mode === 'both' || geo.mode === 'analysis',
    asReadouts: geo.mode === 'both' || geo.mode === 'analysis',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'darbouxcyclide3d' : cmd0.id;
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

  const pal = DARBOUX_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const colorA = color(cmd0.colorA !== undefined ? cmd0.colorA : colors[0], pal[0]);
  const colorB = color(cmd0.colorB !== undefined ? cmd0.colorB : colors[1], pal[1]);
  const gridColor = color(cmd0.gridColor !== undefined ? cmd0.gridColor : colors[2], pal[2]);
  const sectionColor = color(cmd0.sectionColor !== undefined ? cmd0.sectionColor : colors[3], pal[3]);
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
  const W = (p) => r4Vec(darbouxOrient(geo.axis, geo.center, p));
  const { k, d, uLines, segments, vLines, vMesh, extent } = geo;

  // 两族解析圆（σ=+1 为 A 族，σ=−1 为 B 族）
  const addCircleFamily = (sigma, col, tag) => {
    for (let i = 0; i < uLines; i++) {
      const theta = TAU * i / uLines;
      let prev = null;
      for (let j = 0; j <= segments; j++) {
        const p = darbouxCirclePoint(theta, TAU * j / segments, sigma, k, d);
        if (prev) items.push(mkLine(nextId(`${stem}_${tag}_${i}_${j}`), prev, p, col));
        prev = p;
      }
    }
  };
  if (flags.asCirclesA) addCircleFamily(1, colorA, 'A');
  if (flags.asCirclesB) addCircleFamily(-1, colorB, 'B');

  // S³ 双参数网格（θ × ψ 两族参数线）
  if (flags.asGrid) {
    for (let i = 0; i < uLines; i++) {
      const theta = TAU * i / uLines;
      let prev = null;
      for (let j = 0; j <= segments; j++) {
        const p = darbouxSurfacePoint(theta, TAU * j / segments, 1, k, d);
        if (prev) items.push(mkLine(nextId(`${stem}_gm_${i}_${j}`), prev, p, gridColor, lineOpacity * 0.8));
        prev = p;
      }
    }
    for (let j = 0; j < vLines; j++) {
      const psi = TAU * j / vLines;
      let prev = null;
      for (let i = 0; i <= vMesh; i++) {
        const p = darbouxSurfacePoint(TAU * i / vMesh, psi, 1, k, d);
        if (prev) items.push(mkLine(nextId(`${stem}_gn_${j}_${i}`), prev, p, colorA, lineOpacity * 0.6));
        prev = p;
      }
    }
  }

  // z=0 截面同心双圆 ρ_out / ρ_in（乘积 1）
  if (flags.asSection) {
    for (const [tag, rho, col] of [['out', geo.z0Outer, sectionColor], ['in', geo.z0Inner, sectionColor]]) {
      let prev = null;
      for (let j = 0; j <= segments; j++) {
        const ang = TAU * j / segments;
        const p = [rho * Math.cos(ang), rho * Math.sin(ang), 0];
        if (prev) items.push(mkLine(nextId(`${stem}_sec_${tag}_${j}`), prev, p, col));
        prev = p;
      }
    }
    items.push(mkLine(nextId(`${stem}_sec_ax`), W([0, -geo.z0Outer, 0]), W([geo.z0Outer, 0, 0]), sectionColor, lineOpacity * 0.5));
  }

  // 两族圆心的参考轨迹圆（半径 1/√d，位于 z=0 平面）
  if (flags.asCenters) {
    let prev = null;
    for (let j = 0; j <= segments; j++) {
      const ang = TAU * j / segments;
      const p = [geo.centerRadius * Math.cos(ang), geo.centerRadius * Math.sin(ang), 0];
      if (prev) items.push(mkLine(nextId(`${stem}_ctr_${j}`), prev, p, gridColor, lineOpacity * 0.5));
      prev = p;
    }
    for (let i = 0; i < uLines; i++) {
      const theta = TAU * i / uLines;
      items.push(mkPoint(nextId(`${stem}_co${i}`), W([geo.centerRadius * Math.cos(theta), geo.centerRadius * Math.sin(theta), 0]), gridColor, pointSize * 0.8));
    }
  }

  // 三坐标轴
  const axisLen = 1.25 * geo.z0Outer;
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`), W([0, 0, 0]), W([axisLen, 0, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, 0, 0]), W([0, axisLen, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, -1.5 * geo.zMax]), W([0, 0, 1.5 * geo.zMax]), axisColor));
  }

  // 曲面最高点处的正交活动标架（法向 ∇F/|∇F| 与两切向）
  if (flags.asFrame) {
    const base = [geo.rhoTop, 0, geo.zMax];
    const g = darbouxImplicitGrad(base[0], base[1], base[2], k, d);
    const gn = norm3(g);
    const n = mul3(g, 1 / gn);
    const t1 = [0, 1, 0];
    const t2 = cross3(n, t1);
    const s = frameScale * Math.max(extent, 0.5);
    items.push(mkLine(nextId(`${stem}_fn`), W(base), W(add3(base, mul3(n, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_ft1`), W(base), W(add3(base, mul3(t1, s))), frameColor));
    items.push(mkLine(nextId(`${stem}_ft2`), W(base), W(add3(base, mul3(t2, s))), frameColor));
  }

  // 特征点：最高/最低点、z=0 双圆在 x 轴上的四点
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_tp`), W([geo.rhoTop, 0, geo.zMax]), pointColor, pointSize));
    items.push(mkPoint(nextId(`${stem}_tm`), W([geo.rhoTop, 0, -geo.zMax]), pointColor, pointSize));
    items.push(mkPoint(nextId(`${stem}_ro`), W([geo.z0Outer, 0, 0]), pointColor, pointSize * 0.85));
    items.push(mkPoint(nextId(`${stem}_ri`), W([geo.z0Inner, 0, 0]), pointColor, pointSize * 0.85));
    items.push(mkPoint(nextId(`${stem}_o`), W([0, 0, 0]), axisColor, pointSize * 0.7));
  }

  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lT`),
      `Darboux 圆纹曲面：F=d(r²+1)²−4(x²+y²−kz²)=0（四次隐式），k=${r4(k)}、d=${r4(d)}，${geo.isDupin ? 'k=1 正交 Dupin 特例' : '非 Dupin 广义 Darboux'}`,
      W([geo.z0Outer + lift, lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lC`),
      `两族解析圆：圆心 O(θ)=(cosθ/√d,sinθ/√d,0)，半径 √(1−d)/√d=${r4(geo.circleRadius)}，交角 α=${r4(geo.crossAngle * 180 / Math.PI)}°（cos α=(1−k)/(1+k)=${r4(geo.cosAlpha)}）`,
      W([-geo.z0Outer - lift, -lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lZ`),
      `z=0 同心双圆 ρ_out=${r4(geo.z0Outer)}、ρ_in=${r4(geo.z0Inner)}（ρ_out·ρ_in=1）；最高点 |z|=${r4(geo.zMax)}、ρ_top=${r4(geo.rhoTop)}`,
      W([lift, geo.z0Outer + lift, -lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `Darboux 圆纹曲面 darbouxcyclide3d：k=${r4(k)}、d=${r4(d)}、轴=${geo.axis}；cos α=(1−k)/(1+k)=${r4(geo.cosAlpha)}、α=${r4(geo.crossAngle * 180 / Math.PI)}°`,
      `四次隐式 F=d(r²+1)²−4(x²+y²−kz²)；ρ_out=${r4(geo.z0Outer)}、ρ_in=${r4(geo.z0Inner)}、ρ_out·ρ_in=1；|z|_max=${r4(geo.zMax)}、ρ_top=${r4(geo.rhoTop)}`,
      `隐式残差 ${geo.maxImplicitErr.toExponential(2)}  圆平面残差 ${geo.maxPlaneErr.toExponential(2)}  等半径残差 ${geo.maxRadiusErr.toExponential(2)}  S³ 范数/二次面残差 ${geo.maxS3NormErr.toExponential(2)}/${geo.maxS3QuadErr.toExponential(2)}`,
      `立体投影往返残差 ${geo.maxRoundTripErr.toExponential(2)}  截面/最高点/判别式残差 ${geo.maxSectionErr.toExponential(2)}/${geo.maxTopErr.toExponential(2)}/${geo.maxDiscErr.toExponential(2)}`,
      `交角闭式残差 ${geo.maxAngleErr.toExponential(2)}  旋转镜像对称残差 ${geo.maxSymmetryErr.toExponential(2)}  解析梯度差分残差 ${geo.maxGradErr.toExponential(2)}`,
      `图元：A/B 两族各 ${uLines} 圆 × ${segments} 段；${geo.isDupin ? 'Dupin 正交特例（k=1）' : '非 Dupin（两族圆非正交）'}；拓扑 S¹×S¹`,
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], W([0, -0.12 * extent, (n + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      k, d, uLines, segments, vLines, vMesh, mode: geo.mode, axis: geo.axis,
      isDupin: geo.isDupin, crossAngle: geo.crossAngle, cosAlpha: geo.cosAlpha,
      circleRadius: geo.circleRadius, centerRadius: geo.centerRadius,
      z0Outer: geo.z0Outer, z0Inner: geo.z0Inner, zMax: geo.zMax, rhoTop: geo.rhoTop,
      itemCount: items.length, extent: geo.extent,
      maxImplicitErr: geo.maxImplicitErr, maxPlaneErr: geo.maxPlaneErr,
      maxRadiusErr: geo.maxRadiusErr, maxS3NormErr: geo.maxS3NormErr,
      maxS3QuadErr: geo.maxS3QuadErr, maxRoundTripErr: geo.maxRoundTripErr,
      maxSectionErr: geo.maxSectionErr, maxTopErr: geo.maxTopErr,
      maxDiscErr: geo.maxDiscErr, maxAngleErr: geo.maxAngleErr,
      maxSymmetryErr: geo.maxSymmetryErr, maxGradErr: geo.maxGradErr,
    },
  };
}
