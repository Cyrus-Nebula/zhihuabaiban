/**
 * 立体画板「Delaunay 悬节面 / Nodoid」（nodoid3d · D127 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（Nodoid —— Delaunay 常平均曲率旋转面族中母线回折、相邻周期自交的一支，
 *   与 D126 unduloid3d 的无自交波节面、D104 catenoid3d 的 H=0 悬链面互补）：
 *   设 CMC 尺度 a>0（H≡1/(2a) 对应球面半径 2a）、风格离心率 0<e<1，
 *   记 b=a√(1−e²)、d=√(a²+b²)=a√(2−e²)；则
 *     ρ_min = d−a = a(√(2−e²)−1) > 0,  ρ_max = d+a = a(√(2−e²)+1),
 *     ρ_min·ρ_max = b²,  ρ_max−ρ_min = 2a。
 *   以母线弧长线性参数 ψ∈[0,2π]（s=aψ）给出无奇点闭式：
 *     ρ(ψ) = √(a²+d²−2ad cos ψ)  （极坐标下「圆心距 d、半径 a」的焦点轨迹），
 *     ρ'(ψ) = a d sin ψ / ρ,
 *     z'(ψ) = a(a−d cos ψ) / ρ = (ρ²−b²)/(2aρ),
 *     ρ''(ψ) = a d cos ψ/ρ − a²d² sin²ψ/ρ³,
 *     z''(ψ) = a d² sin ψ (d−a cos ψ) / ρ³,
 *     E = ρ'² + z'² ≡ a²（一周期母线弧长 2πa）。
 *   旋转面 P(ψ,θ)=(ρ cos θ, ρ sin θ, z)。
 *
 *   常平均曲率与首积分（外法向 N=(−z'cosθ,−z'sinθ,ρ')/√E）：
 *     H ≡ 1/(2a),  K = d(a−d cos ψ)(d−a cos ψ)/(a ρ⁴),
 *     ρ·cos φ − ρ²/(2a) = −b²/(2a)（cos φ = z'/√E，逐点守恒；
 *     与 D126 unduloid3d 的 +b²/(2a) 恰成符号对偶）。
 *   关键定性：z_s=(ρ²−b²)/(2aρ) 在 ρ=b 处变号（对比 unduloid 恒正），
 *   母线在 ρ=b 处出现水平回折，K=0 处 cos ψ=a/d；相邻周期自交成一圈自交环。
 *   自交环：令 ψ*∈(arccos(a/d),π) 为 ∫₀^{ψ*} z' dψ=0 的唯一解，则
 *     ρ(ψ*) = ρ(2π−ψ*) = ρ*,  z(2π−ψ*) − z(ψ*) = Δz（单波轴周期），
 *     即 P(2π−ψ*) = P(ψ*) + Δz·ẑ：每波交界处出现半径 ρ* 的自交圆。
 *
 *   守恒原子校验：H≡1/(2a)、CMC 首积分、E≡a²、解析一/二阶导与中心差分曲率、
 *   周期对称 ∫₀^π z' = Δz/2、自交环残差、面积与有向体积两级 Simpson + Richardson。
 *   与 catenoid3d（H=0）、unduloid3d（无自交波节面）、revolve3d、torus3d、
 *   spheresphere3d、2D 圆锥曲线严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

export const NODOID_A_DEFAULT = 1;
export const NODOID_A_MIN = 0.2;
export const NODOID_A_MAX = 5;
export const NODOID_E_DEFAULT = 0.6;
export const NODOID_E_MIN = 0.05;
export const NODOID_E_MAX = 0.95;
export const NODOID_WAVES_DEFAULT = 1;
export const NODOID_WAVES_MIN = 1;
export const NODOID_WAVES_MAX = 3;
export const NODOID_MERIDIANS_DEFAULT = 8;
export const NODOID_MERIDIANS_MIN = 3;
export const NODOID_MERIDIANS_MAX = 24;
export const NODOID_RINGS_DEFAULT = 9;
export const NODOID_RINGS_MIN = 3;
export const NODOID_RINGS_MAX = 30;
export const NODOID_PSI_STEPS_DEFAULT = 24;
export const NODOID_PSI_STEPS_MIN = 8;
export const NODOID_PSI_STEPS_MAX = 72;
export const NODOID_RING_STEPS_DEFAULT = 24;
export const NODOID_RING_STEPS_MIN = 8;
export const NODOID_RING_STEPS_MAX = 72;
export const NODOID_FRAME_PSI_DEFAULT = 0.9;
export const NODOID_FRAME_SCALE_DEFAULT = 0.4;
export const NODOID_FRAME_SCALE_MIN = 0.1;
export const NODOID_FRAME_SCALE_MAX = 2;
export const NODOID_QUAD_LO = 128;
export const NODOID_QUAD_HI = 256;
export const NODOID_DIFF_H = 1e-5;
export const NODOID_CHECK_PSI = 24;
export const NODOID_FIRST_INT_TOL = 1e-8;
export const NODOID_H_TOL = 1e-9;
export const NODOID_E_TOL = 1e-10;
export const NODOID_CURV_TOL = 2e-3;
export const NODOID_DERIV_TOL = 1e-4;
export const NODOID_PERIOD_QUAD = 512;
export const NODOID_PERIOD_TOL = 1e-7;
export const NODOID_AREA_TOL = 5e-4;
export const NODOID_SELF_INT_TOL = 1e-7;
export const NODOID_MODE_DEFAULT = 'both';
export const NODOID_MODES = Object.freeze(['both', 'surface', 'profile', 'features']);
export const NODOID_AXES = Object.freeze(['x', 'y', 'z']);
export const NODOID_VERTEX_SIZE_DEFAULT = 0.09;
export const NODOID_VERTEX_SIZE_MIN = 0.01;
export const NODOID_VERTEX_SIZE_MAX = 1;
export const NODOID_LABEL_LIFT_DEFAULT = 0.15;
export const NODOID_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#22c55e', '#f59e0b', '#7c3aed', '#64748b', '#222222', '#0ea5e9', '#d97706',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** 局部坐标 (x,y,z) 依轴映射到世界坐标；旋转轴为局部 z，中心为 center */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/** 半短轴 b = a√(1−e²) */
export function nodoidB(a, e) {
  return a * Math.sqrt(Math.max(0, 1 - e * e));
}

/** 焦点轨迹极坐标圆心距 d = √(a²+b²) = a√(2−e²) */
export function nodoidD(a, e) {
  return Math.sqrt(a * a + nodoidB(a, e) ** 2);
}

/** 颈半径 ρ_min = d−a（严格正，不与轴相交） */
export function nodoidRhoMin(a, e) {
  return nodoidD(a, e) - a;
}

/** 腹半径 ρ_max = d+a */
export function nodoidRhoMax(a, e) {
  return nodoidD(a, e) + a;
}

/** 母线半径 ρ(ψ) = √(a²+d²−2ad cos ψ) */
export function nodoidRho(a, e, psi) {
  const d = nodoidD(a, e);
  return Math.sqrt(Math.max(1e-30, a * a + d * d - 2 * a * d * Math.cos(psi)));
}

/** 解析一阶导 ρ'(ψ) = a d sin ψ / ρ */
export function nodoidRhoDeriv(a, e, psi) {
  const d = nodoidD(a, e);
  return (a * d * Math.sin(psi)) / nodoidRho(a, e, psi);
}

/** 解析二阶导 ρ''(ψ) = a d cos ψ/ρ − a²d² sin²ψ/ρ³ */
export function nodoidRhoSecond(a, e, psi) {
  const d = nodoidD(a, e);
  const rho = nodoidRho(a, e, psi);
  return (a * d * Math.cos(psi)) / rho - (a * a * d * d * Math.sin(psi) ** 2) / (rho ** 3);
}

/** 解析一阶导 z'(ψ) = a(a−d cos ψ)/ρ = (ρ²−b²)/(2aρ)，无奇点 */
export function nodoidZDeriv(a, e, psi) {
  const d = nodoidD(a, e);
  return (a * (a - d * Math.cos(psi))) / nodoidRho(a, e, psi);
}

/** 解析二阶导 z''(ψ) = a d² sin ψ (d−a cos ψ)/ρ³ */
export function nodoidZSecond(a, e, psi) {
  const d = nodoidD(a, e);
  return (a * d * d * Math.sin(psi) * (d - a * Math.cos(psi))) / (nodoidRho(a, e, psi) ** 3);
}

/** 首积分 ρ·cos φ − ρ²/(2a) 与常数 −b²/(2a) 的差（cos φ = z'/√E） */
export function nodoidFirstIntegral(a, e, psi, frame) {
  const f = frame || nodoidFrame2D(a, e, psi);
  return f.rho * f.cosPhi - (f.rho * f.rho) / (2 * a) + (nodoidB(a, e) ** 2) / (2 * a);
}

/** 旋转面母线的解析局部标架、弧长元平方 E、平均曲率 H 与高斯曲率 K */
export function nodoidFrame2D(a, e, psi) {
  const d = nodoidD(a, e);
  const rho = nodoidRho(a, e, psi);
  const drho = nodoidRhoDeriv(a, e, psi);
  const ddrho = nodoidRhoSecond(a, e, psi);
  const dz = nodoidZDeriv(a, e, psi);
  const ddz = nodoidZSecond(a, e, psi);
  const E = drho * drho + dz * dz;
  const sqrtE = Math.sqrt(E);
  const cosPhi = dz / sqrtE;
  const sinPhi = drho / sqrtE;
  const mixed = -dz * ddrho + drho * ddz;
  const H = (mixed * rho * rho + dz * rho * E) / (2 * rho * rho * E * sqrtE);
  const K = (dz * mixed) / (rho * E * E);
  return { rho, drho, ddrho, dz, ddz, E, sqrtE, cosPhi, sinPhi, H, K };
}

/** 中心差分独立复算 H、K（仅用 ρ、z' 闭式，不复用解析二阶导） */
export function nodoidCurvatureFD(a, e, psi, h = NODOID_DIFF_H) {
  const rho0 = nodoidRho(a, e, psi);
  const rho1 = (nodoidRho(a, e, psi + h) - nodoidRho(a, e, psi - h)) / (2 * h);
  const rho2 = (nodoidRho(a, e, psi + h) - 2 * rho0 + nodoidRho(a, e, psi - h)) / (h * h);
  const dz0 = nodoidZDeriv(a, e, psi);
  const dz1 = (nodoidZDeriv(a, e, psi + h) - nodoidZDeriv(a, e, psi - h)) / (2 * h);
  const E = rho1 * rho1 + dz0 * dz0;
  const mixed = -dz0 * rho2 + rho1 * dz1;
  return {
    H: (mixed * rho0 * rho0 + dz0 * rho0 * E) / (2 * rho0 * rho0 * E * Math.sqrt(E)),
    K: (dz0 * mixed) / (rho0 * E * E),
  };
}

/** 复合 Simpson 积分（偶数段，被积函数处处光滑） */
export function nodoidSimpson(fn, lo, hi, n = NODOID_QUAD_LO) {
  const m = n % 2 === 0 ? n : n + 1;
  const h = (hi - lo) / m;
  let s = fn(lo) + fn(hi);
  for (let i = 1; i < m; i++) s += (i % 2 ? 4 : 2) * fn(lo + i * h);
  return (s * h) / 3;
}

/** 两级 Simpson 积分 + Richardson 外推 */
export function nodoidRichardson(fn, lo, hi, n = NODOID_QUAD_LO) {
  const low = nodoidSimpson(fn, lo, hi, n);
  const high = nodoidSimpson(fn, lo, hi, 2 * n);
  return { low, high, richardson: (4 * high - low) / 3, diff: Math.abs(high - low) };
}

/** 从 0 到 ψ 的 z 积分（两级 Simpson；ψ<0 时按奇性取负） */
export function nodoidZDerivIntegral(a, e, psi, n = 128) {
  if (psi === 0) return 0;
  if (psi < 0) return -nodoidRichardson((t) => nodoidZDeriv(a, e, t), 0, -psi, n).richardson;
  return nodoidRichardson((t) => nodoidZDeriv(a, e, t), 0, psi, n).richardson;
}

/** 单波轴周期 Δz = ∫₀^{2π} z' dψ 与半周期对称 ∫₀^π z' = Δz/2 对照 */
export function nodoidPeriod(a, e, n = NODOID_PERIOD_QUAD) {
  const full = nodoidRichardson((psi) => nodoidZDeriv(a, e, psi), 0, 2 * Math.PI, n);
  const half = nodoidRichardson((psi) => nodoidZDeriv(a, e, psi), 0, Math.PI, n);
  return { period: full.richardson, halfPeriod: half.richardson, halfDiff: Math.abs(half.richardson - full.richardson / 2), quadDiff: full.diff };
}

/** 拐点参数 ψ_c = arccos(a/d)（此处 ρ=b、K=0、z'=0） */
export function nodoidInflectionPsi(a, e) {
  return Math.acos(clamp(a / nodoidD(a, e), -1, 1));
}

/**
 * 自交环：二分求 ψ*∈(ψ_c,π) 使 z(ψ*)=0；
 * 自交点 P(2π−ψ*) = P(ψ*) + Δz·ẑ，自交圆半径 ρ*=ρ(ψ*)。
 */
export function nodoidSelfIntersection(a, e) {
  const psiC = nodoidInflectionPsi(a, e);
  const per = nodoidPeriod(a, e);
  let lo = psiC;
  let hi = Math.PI;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (nodoidZDerivIntegral(a, e, mid, 256) < 0) lo = mid;
    else hi = mid;
  }
  const psiStar = (lo + hi) / 2;
  const mirrorPsi = 2 * Math.PI - psiStar;
  const rhoStar = nodoidRho(a, e, psiStar);
  const rhoMirror = nodoidRho(a, e, mirrorPsi);
  const zStar = nodoidZDerivIntegral(a, e, psiStar, 512);
  const zMirror = nodoidZDerivIntegral(a, e, mirrorPsi, 512);
  const gap = Math.hypot(rhoMirror - rhoStar, zMirror - zStar - per.period);
  return { psiC, psiStar, mirrorPsi, rhoStar, rhoMirror, zStar, zMirror, period: per.period, gap };
}

/** 整面面积 S = 2π∫ρ√E dψ = 2πa∫ρ dψ（waves 个波） */
export function nodoidSurfaceArea(a, e, waves, n = NODOID_QUAD_LO) {
  const hi = 2 * Math.PI * waves;
  return nodoidRichardson(
    (tau) => 2 * Math.PI * nodoidRho(a, e, tau % (2 * Math.PI)) * a,
    0, hi, n
  );
}

/** 有向体积 V = π∫ρ² z' dψ（waves 个波；两级积分收敛核对） */
export function nodoidVolume(a, e, waves, n = NODOID_QUAD_LO) {
  const hi = 2 * Math.PI * waves;
  return nodoidRichardson(
    (tau) => {
      const psi = tau % (2 * Math.PI);
      return Math.PI * nodoidRho(a, e, psi) ** 2 * nodoidZDeriv(a, e, psi);
    },
    0, hi, n
  );
}

/** τ∈[0,2π·waves] 的母线柱坐标 [ρ, z]，按波分段拼接 */
export function nodoidProfile(a, e, tau, waves, period) {
  const T = 2 * Math.PI;
  const k = Math.min(waves - 1, Math.max(0, Math.floor((tau - 1e-12) / T)));
  const psi = tau - k * T;
  return [nodoidRho(a, e, psi), k * period + nodoidZDerivIntegral(a, e, psi)];
}

/** 旋转面空间点 P(τ,θ)（局部坐标，旋转轴为 z） */
export function nodoidSurfacePoint(a, e, tau, waves, period, theta) {
  const [rho, z] = nodoidProfile(a, e, tau, waves, period);
  return [rho * Math.cos(theta), rho * Math.sin(theta), z];
}

/** 纯几何解（带域校验 + 守恒原子校验），不产出任何图元 */
export function nodoidGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const int = (v, name, lo, hi, def) => {
    if (v === undefined) return def;
    const x = num(v);
    if (x === null || !Number.isInteger(x) || x < lo || x > hi) {
      return { error: `${name} 需为 ${lo}~${hi} 整数` };
    }
    return x;
  };
  const real = (v, name, lo, hi, def) => {
    if (v === undefined) return def;
    const x = num(v);
    if (x === null || !Number.isFinite(x) || x < lo || x > hi) {
      return { error: `${name} 需为 ${lo}~${hi}` };
    }
    return x;
  };

  const a = real(cmd.a, 'a', NODOID_A_MIN, NODOID_A_MAX, NODOID_A_DEFAULT);
  if (a.error) return { ok: false, error: a.error };
  const e = real(cmd.e, 'e', NODOID_E_MIN, NODOID_E_MAX, NODOID_E_DEFAULT);
  if (e.error) return { ok: false, error: e.error };
  const waves = int(cmd.waves, 'waves', NODOID_WAVES_MIN, NODOID_WAVES_MAX, NODOID_WAVES_DEFAULT);
  if (waves.error) return { ok: false, error: waves.error };
  const meridians = int(cmd.meridians, 'meridians', NODOID_MERIDIANS_MIN, NODOID_MERIDIANS_MAX, NODOID_MERIDIANS_DEFAULT);
  if (meridians.error) return { ok: false, error: meridians.error };
  const rings = int(cmd.rings, 'rings', NODOID_RINGS_MIN, NODOID_RINGS_MAX, NODOID_RINGS_DEFAULT);
  if (rings.error) return { ok: false, error: rings.error };
  const psiSteps = int(cmd.psiSteps, 'psiSteps', NODOID_PSI_STEPS_MIN, NODOID_PSI_STEPS_MAX, NODOID_PSI_STEPS_DEFAULT);
  if (psiSteps.error) return { ok: false, error: psiSteps.error };
  const ringSteps = int(cmd.ringSteps, 'ringSteps', NODOID_RING_STEPS_MIN, NODOID_RING_STEPS_MAX, NODOID_RING_STEPS_DEFAULT);
  if (ringSteps.error) return { ok: false, error: ringSteps.error };
  const framePsi = real(cmd.framePsi, 'framePsi', 0, 2 * Math.PI, NODOID_FRAME_PSI_DEFAULT);
  if (framePsi.error) return { ok: false, error: framePsi.error };
  const frameScale = real(cmd.frameScale, 'frameScale', NODOID_FRAME_SCALE_MIN, NODOID_FRAME_SCALE_MAX, NODOID_FRAME_SCALE_DEFAULT);
  if (frameScale.error) return { ok: false, error: frameScale.error };

  const mode = cmd.mode === undefined ? NODOID_MODE_DEFAULT : cmd.mode;
  if (!NODOID_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!NODOID_AXES.includes(axis)) return { ok: false, error: 'axis 非法' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  // 守恒原子校验：CMC H≡1/(2a)、首积分、E≡a²、解析/差分曲率、周期对称、自交环、面积与体积
  let maxH = 0;
  let maxFirstInt = 0;
  let maxE = 0;
  let maxCurvErr = 0;
  let maxDerivErr = 0;
  const h = NODOID_DIFF_H;
  for (let i = 0; i < NODOID_CHECK_PSI; i++) {
    const psi = (2 * Math.PI * i) / NODOID_CHECK_PSI;
    const f = nodoidFrame2D(a, e, psi);
    const fd = nodoidCurvatureFD(a, e, psi, h);
    maxH = Math.max(maxH, Math.abs(2 * a * f.H - 1));
    maxFirstInt = Math.max(maxFirstInt, Math.abs(nodoidFirstIntegral(a, e, psi, f)));
    maxE = Math.max(maxE, Math.abs(f.E - a * a) / (a * a));
    maxCurvErr = Math.max(
      maxCurvErr,
      Math.abs(2 * a * (f.H - fd.H)),
      (a * a * Math.abs(f.K - fd.K)) / (1 + a * a * Math.abs(f.K))
    );
    maxDerivErr = Math.max(
      maxDerivErr,
      Math.abs(f.drho - (nodoidRho(a, e, psi + h) - nodoidRho(a, e, psi - h)) / (2 * h)),
      Math.abs(f.ddz - (nodoidZDeriv(a, e, psi + h) - nodoidZDeriv(a, e, psi - h)) / (2 * h))
    );
  }
  const per = nodoidPeriod(a, e);
  const area = nodoidSurfaceArea(a, e, waves);
  const vol = nodoidVolume(a, e, waves);
  const self = nodoidSelfIntersection(a, e);
  const b = nodoidB(a, e);
  const d = nodoidD(a, e);
  const rhoMin = nodoidRho(a, e, 0);
  const rhoMax = nodoidRho(a, e, Math.PI);
  const fInf = nodoidFrame2D(a, e, self.psiC);

  if (!(maxH < NODOID_H_TOL)) return { ok: false, error: '常平均曲率 H=1/(2a) 守恒校验失败' };
  if (!(maxFirstInt < NODOID_FIRST_INT_TOL)) return { ok: false, error: 'CMC 首积分守恒校验失败' };
  if (!(maxE < NODOID_E_TOL)) return { ok: false, error: '弧长元 E≡a² 校验失败' };
  if (!(maxCurvErr < NODOID_CURV_TOL)) return { ok: false, error: '中心差分曲率校验失败' };
  if (!(maxDerivErr < NODOID_DERIV_TOL)) return { ok: false, error: '解析导数校验失败' };
  if (!(per.halfDiff / Math.max(1e-12, per.period) < NODOID_PERIOD_TOL)) return { ok: false, error: '周期半周期对称校验失败' };
  if (!(area.diff / area.high < NODOID_AREA_TOL)) return { ok: false, error: '面积收敛校验失败' };
  if (!(vol.diff / Math.max(1e-12, Math.abs(vol.high)) < NODOID_AREA_TOL)) return { ok: false, error: '体积收敛校验失败' };
  if (!(Math.abs(rhoMin - (d - a)) < 1e-9 && Math.abs(rhoMax - (d + a)) < 1e-9 && rhoMin > 0)) {
    return { ok: false, error: '颈/腹半径闭式校验失败' };
  }
  if (!(Math.abs(nodoidRho(a, e, self.psiC) - b) < 1e-9 && Math.abs(fInf.K) < 1e-11 && Math.abs(fInf.dz) < 1e-10)) {
    return { ok: false, error: '拐点 ρ=b、K=0、z′=0 校验失败' };
  }
  if (!(self.gap / Math.max(1, per.period) < NODOID_SELF_INT_TOL && Math.abs(self.zStar) / Math.max(1, a) < NODOID_SELF_INT_TOL && Math.abs(self.rhoMirror - self.rhoStar) < 1e-10)) {
    return { ok: false, error: '相邻周期自交环校验失败' };
  }

  return {
    ok: true, a, e, waves, meridians, rings, psiSteps, ringSteps,
    framePsi, frameScale, mode, axis, center,
    b, d, rhoMin, rhoMax,
    period: per.period, halfPeriod: per.halfPeriod, halfDiff: per.halfDiff,
    area: area.richardson, areaDiff: area.diff,
    volume: vol.richardson, volumeDiff: vol.diff,
    psiC: self.psiC, psiStar: self.psiStar, mirrorPsi: self.mirrorPsi,
    rhoStar: self.rhoStar, selfIntGap: self.gap,
    maxH, maxFirstInt, maxE, maxCurvErr, maxDerivErr,
  };
}

/** 命令执行器入口：纯几何解 + 图元产出；失败整条原子拒绝、零副作用 */
export function resolveNodoid3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'profileColor', 'neckColor', 'bulgeColor',
    'axisColor', 'frameColor', 'pointColor', 'labelColor', 'inflectionColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = nodoidGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? NODOID_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < NODOID_VERTEX_SIZE_MIN || vertexSize > NODOID_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${NODOID_VERTEX_SIZE_MIN}~${NODOID_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? NODOID_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const modeDefaults = {
    asSurface: geo.mode === 'both' || geo.mode === 'surface',
    asProfile: geo.mode === 'both' || geo.mode === 'profile',
    asAxis: geo.mode !== 'surface',
    asRings: geo.mode === 'both' || geo.mode === 'features',
    asFrame: geo.mode === 'both',
    asPoints: geo.mode === 'both' || geo.mode === 'features',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'nodoid3d' : cmd0.id;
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

  const pal = NODOID_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const profileColor = color(cmd0.profileColor !== undefined ? cmd0.profileColor : colors[1], pal[1]);
  const neckColor = color(cmd0.neckColor !== undefined ? cmd0.neckColor : colors[2], pal[2]);
  const bulgeColor = color(cmd0.bulgeColor !== undefined ? cmd0.bulgeColor : colors[3], pal[3]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[4], pal[4]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[5], pal[5]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[6], DEFAULT_LABEL_COLOR);
  const inflectionColor = color(cmd0.inflectionColor !== undefined ? cmd0.inflectionColor : colors[7], pal[7]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[8], pal[8]);
  const lineOpacity = opacity(cmd0.opacity);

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
  const { a, e, waves, meridians, rings, psiSteps, ringSteps, framePsi, frameScale, period, b, rhoMin, rhoMax, psiC, rhoStar } = geo;
  const T = 2 * Math.PI;
  const totalTau = T * waves;
  const W = (x, y, z) => localToWorld(geo.axis, geo.center, x, y, z);
  const surf = (tau, theta) => r4Vec(W(...nodoidSurfacePoint(a, e, tau, waves, period, theta)));
  const addCurve = (idPrefix, fn, steps, col) => {
    let prev = fn(0);
    for (let j = 1; j <= steps; j++) {
      const cur = fn(j / steps);
      items.push(mkLine(nextId(`${idPrefix}_${j}`), prev, cur, col));
      prev = cur;
    }
  };
  const addCircle = (idPrefix, rho, z, col, steps) => {
    addCurve(idPrefix, (t) => r4Vec(W(rho * Math.cos(T * t), rho * Math.sin(T * t), z)), steps, col);
  };

  // 参数网：经线（固定 θ，τ 从 0 到 2π·waves）与纬线（固定 τ，θ 绕轴一周）
  if (flags.asSurface) {
    const totalSteps = psiSteps * waves;
    for (let j = 0; j < meridians; j++) {
      const theta = (T * j) / meridians;
      addCurve(`${stem}_m${j}`, (t) => surf(totalTau * t, theta), totalSteps, surfaceColor);
    }
    for (let k = 0; k < rings; k++) {
      const tau = (totalTau * k) / rings;
      const [rho, z] = nodoidProfile(a, e, tau, waves, period);
      addCircle(`${stem}_r${k}`, rho, z, surfaceColor, ringSteps);
    }
  }

  // 突出母线（θ=0 的 Delaunay 焦点轨迹，含水平回折与自交）
  if (flags.asProfile) {
    addCurve(`${stem}_pf`, (t) => surf(totalTau * t, 0), psiSteps * waves, profileColor);
  }

  // 颈圆 / 腹圆 / 拐点圆（K=0 处 ρ=b）/ 自交环（每波交界处 ρ=ρ*）
  if (flags.asRings) {
    for (let k = 0; k <= waves; k++) {
      addCircle(`${stem}_nk${k}`, rhoMin, k * period, neckColor, ringSteps);
      if (k < waves) {
        addCircle(`${stem}_bl${k}`, rhoMax, (k + 0.5) * period, bulgeColor, ringSteps);
        const zInf = nodoidZDerivIntegral(a, e, psiC);
        addCircle(`${stem}_in${k}_a`, b, k * period + zInf, inflectionColor, ringSteps);
        addCircle(`${stem}_in${k}_b`, b, (k + 1) * period - zInf, inflectionColor, ringSteps);
        addCircle(`${stem}_sx${k}`, rhoStar, (k + 1) * period, pointColor, ringSteps);
      }
    }
  }

  // 对称轴（局部 z 轴）
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`), r4Vec(W(0, 0, -0.25 * a)), r4Vec(W(0, 0, waves * period + 0.25 * a)), axisColor));
  }

  // 正交活动标架：T_ψ、T_θ、N（在 ψ=framePsi、θ=0 处）
  if (flags.asFrame) {
    const f = nodoidFrame2D(a, e, framePsi);
    const [rho, z] = nodoidProfile(a, e, framePsi, waves, period);
    const t1 = [f.drho / f.sqrtE, 0, f.dz / f.sqrtE];
    const t2 = [0, 1, 0];
    const nrm = cross3(t2, t1);
    const base = [rho, 0, z];
    const L = a * frameScale;
    items.push(mkLine(nextId(`${stem}_f1`), r4Vec(W(...base)), r4Vec(W(base[0] + L * t1[0], base[1] + L * t1[1], base[2] + L * t1[2])), frameColor));
    items.push(mkLine(nextId(`${stem}_f2`), r4Vec(W(...base)), r4Vec(W(base[0] + L * t2[0], base[1] + L * t2[1], base[2] + L * t2[2])), frameColor));
    items.push(mkLine(nextId(`${stem}_fn`), r4Vec(W(...base)), r4Vec(W(base[0] + L * nrm[0], base[1] + L * nrm[1], base[2] + L * nrm[2])), frameColor));
  }

  // 特征点：颈部 N0、腹部 B0、拐点 P_inf、自交点 X1
  const zInf = nodoidZDerivIntegral(a, e, psiC);
  const pN0 = r4Vec(W(rhoMin, 0, 0));
  const pB0 = r4Vec(W(rhoMax, 0, 0.5 * period));
  const pInf = r4Vec(W(b, 0, zInf));
  const pX1 = r4Vec(W(rhoStar, 0, period));
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_N0`), pN0, neckColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_B0`), pB0, bulgeColor, vertexSize * 1.2));
    items.push(mkPoint(nextId(`${stem}_Pi`), pInf, inflectionColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_X1`), pX1, pointColor, vertexSize * 1.2));
  }

  // 标注与读数
  if (flags.asLabels) {
    const lift = labelLift;
    items.push(mkLabel(nextId(`${stem}_lN0`), '颈部 N₀(ρ_min)', [pN0[0] + lift, pN0[1], pN0[2] + lift]));
    items.push(mkLabel(nextId(`${stem}_lB0`), '腹部 B₀(ρ_max)', [pB0[0] + lift, pB0[1], pB0[2] + lift]));
    items.push(mkLabel(nextId(`${stem}_lPi`), '拐点 K=0 (ρ=b)', [pInf[0] + lift, pInf[1], pInf[2] + lift]));
    items.push(mkLabel(nextId(`${stem}_lX1`), '自交环 X₁(ρ*)', [pX1[0] + lift, pX1[1], pX1[2] + lift]));
    items.push(mkLabel(nextId(`${stem}_lAx`), '旋转轴 z', r4Vec(W(0, 0, waves * period + 0.3 * a))));
  }
  if (flags.asReadouts) {
    const lines = [
      `Delaunay 悬节面 a=${r4(a)} e=${r4(e)}`,
      '双曲滚动焦点轨迹旋转面·自交',
      `H≡1/(2a)=${r4(1 / (2 * a))}`,
      'ρcosφ−ρ²/(2a)=−b²/(2a)',
      `ρ_min=d−a=${r4(rhoMin)}  ρ_max=d+a=${r4(rhoMax)}`,
      `K=0 拐点 ρ=b=${r4(b)} (cosψ=a/d)`,
      `自交环半径 ρ*=${r4(rhoStar)}  单波 Δz=${r4(period)}`,
      `ρ=√(a²+d²−2ad cosψ)  z′=a(a−d cosψ)/ρ`,
      `E≡a² 母线单波弧长 2πa=${r4(T * a)}`,
      `面积≈${r4(geo.area)}  有向体积≈${r4(geo.volume)}`,
    ];
    for (let k = 0; k < lines.length; k++) {
      items.push(mkLabel(nextId(`${stem}_r${k}`), lines[k], r4Vec(W(0, -0.15 * a, (k + 0.5) * labelLift * 0.9))));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      a, e, waves, axis: geo.axis, mode: geo.mode,
      itemCount: items.length,
      maxH: geo.maxH, maxFirstInt: geo.maxFirstInt, maxE: geo.maxE,
      maxCurvErr: geo.maxCurvErr, maxDerivErr: geo.maxDerivErr,
      period: geo.period, halfDiff: geo.halfDiff,
      area: geo.area, areaDiff: geo.areaDiff,
      volume: geo.volume, volumeDiff: geo.volumeDiff,
      rhoMin: geo.rhoMin, rhoMax: geo.rhoMax, b: geo.b, d: geo.d,
      rhoStar: geo.rhoStar, selfIntGap: geo.selfIntGap,
      meanCurvature: 1 / (2 * a),
    },
  };
}
