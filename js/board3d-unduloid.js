/**
 * 立体画板「Delaunay 波节面 / Unduloid」（unduloid3d · D126 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（Unduloid —— 椭圆沿长轴所在直线无滑动滚动时其焦点轨迹绕该轴旋转
 *   所得的 Delaunay 常平均曲率旋转面，Charles-Eugène Delaunay 1841）：
 *   设椭圆半长轴 a、半短轴 b=a√(1−e²)、半焦距 c=ae、离心率 0<e<1，
 *   离心角 ψ∈[0,2π]，记 L(ψ)=√(1−e²cos²ψ)、u(ψ)=1−e cos ψ。
 *   焦点轨迹（母线 / 经线）的柱坐标：
 *     ρ(ψ) = b·u/L = a√(1−e²)(1−e cos ψ)/√(1−e²cos²ψ),
 *     ρ'(ψ) = b e sin ψ·u / L³,
 *     z'(ψ) = b²·u / (a L³)  （由 CMC 首积分化简得到的无奇点闭式）。
 *   旋转面 P(ψ,θ) = (ρ cos θ, ρ sin θ, z)。
 *
 *   颈 / 腹半径与周期：
 *     ρ_min = ρ(0) = a(1−e),  ρ_max = ρ(π) = a(1+e)；
 *     z(2π) = 4a E(e) = a∫₀^{2π} L(ψ)dψ（恰为滚动椭圆周长），
 *     故轴周期与椭圆周长逐点恒等（两级中点积分原子校验）。
 *   拐点：ρ=b 处 K=0（腰部 K<0、腹部 K>0）。
 *
 *   常平均曲率与首积分（外法向 N=(−z'cosθ,−z'sinθ,ρ')/√E，E=ρ'²+z'²）：
 *     H = [(−z'ρ''+ρ'z'')ρ² + z'ρE] / (2ρ²E^{3/2}) ≡ 1/(2a),
 *     K = z'(−z'ρ''+ρ'z'') / (ρE²),
 *     ρ·cos φ − ρ²/(2a) = b²/(2a)（cos φ = z'/√E，逐点守恒）。
 *   解析一/二阶导与中心差分独立复算一致；面积、单波体积由两级中点积分 + Richardson 核对。
 *
 *   极限与区别：e→0 退化为半径 a 的圆柱（H=1/(2a)）；e→1 为抛物线滚动的悬链面
 *   （H=0）临界，本命令限定 0.05≤e≤0.95 保证波形；与 catenoid3d（H=0 悬链面）、
 *   cylinder3d / revolve3d（一般旋转体）、torus3d、spheresphere3d、2D 椭圆严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

export const UNDULOID_A_DEFAULT = 1;
export const UNDULOID_A_MIN = 0.2;
export const UNDULOID_A_MAX = 5;
export const UNDULOID_E_DEFAULT = 0.6;
export const UNDULOID_E_MIN = 0.05;
export const UNDULOID_E_MAX = 0.95;
export const UNDULOID_WAVES_DEFAULT = 1;
export const UNDULOID_WAVES_MIN = 1;
export const UNDULOID_WAVES_MAX = 3;
export const UNDULOID_MERIDIANS_DEFAULT = 8;
export const UNDULOID_MERIDIANS_MIN = 3;
export const UNDULOID_MERIDIANS_MAX = 24;
export const UNDULOID_RINGS_DEFAULT = 9;
export const UNDULOID_RINGS_MIN = 3;
export const UNDULOID_RINGS_MAX = 30;
export const UNDULOID_PSI_STEPS_DEFAULT = 24;
export const UNDULOID_PSI_STEPS_MIN = 8;
export const UNDULOID_PSI_STEPS_MAX = 72;
export const UNDULOID_RING_STEPS_DEFAULT = 24;
export const UNDULOID_RING_STEPS_MIN = 8;
export const UNDULOID_RING_STEPS_MAX = 72;
export const UNDULOID_FRAME_PSI_DEFAULT = 0.9;
export const UNDULOID_FRAME_SCALE_DEFAULT = 0.4;
export const UNDULOID_FRAME_SCALE_MIN = 0.1;
export const UNDULOID_FRAME_SCALE_MAX = 2;
export const UNDULOID_QUAD_LO = 128;
export const UNDULOID_QUAD_HI = 256;
export const UNDULOID_DIFF_H = 1e-5;
export const UNDULOID_CHECK_PSI = 24;
export const UNDULOID_FIRST_INT_TOL = 1e-8;
export const UNDULOID_H_TOL = 1e-9;
export const UNDULOID_CURV_TOL = 2e-3;
export const UNDULOID_DERIV_TOL = 1e-4;
export const UNDULOID_PERIOD_TOL = 1e-5;
export const UNDULOID_AREA_TOL = 5e-4;
export const UNDULOID_MODE_DEFAULT = 'both';
export const UNDULOID_MODES = Object.freeze(['both', 'surface', 'profile', 'features']);
export const UNDULOID_AXES = Object.freeze(['x', 'y', 'z']);
export const UNDULOID_VERTEX_SIZE_DEFAULT = 0.09;
export const UNDULOID_VERTEX_SIZE_MIN = 0.01;
export const UNDULOID_VERTEX_SIZE_MAX = 1;
export const UNDULOID_LABEL_LIFT_DEFAULT = 0.15;
export const UNDULOID_COLORS = Object.freeze([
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

/** L(ψ)=√(1−e²cos²ψ)：椭圆弧长微元系数 */
export function unduloidL(e, psi) {
  return Math.sqrt(Math.max(1e-30, 1 - e * e * Math.cos(psi) ** 2));
}

/** 母线半径 ρ(ψ)=b·u/L，b=a√(1−e²)、u=1−e cos ψ */
export function unduloidRho(a, e, psi) {
  const b = a * Math.sqrt(Math.max(0, 1 - e * e));
  return (b * (1 - e * Math.cos(psi))) / unduloidL(e, psi);
}

/** 解析一阶导 ρ'(ψ)=b e sin ψ·u/L³ */
export function unduloidRhoDeriv(a, e, psi) {
  const b = a * Math.sqrt(Math.max(0, 1 - e * e));
  const L = unduloidL(e, psi);
  const u = 1 - e * Math.cos(psi);
  return (b * e * Math.sin(psi) * u) / (L * L * L);
}

/** 解析二阶导 ρ''(ψ) */
export function unduloidRhoSecond(a, e, psi) {
  const b = a * Math.sqrt(Math.max(0, 1 - e * e));
  const L = unduloidL(e, psi);
  const u = 1 - e * Math.cos(psi);
  const s = Math.sin(psi);
  const L3 = L * L * L;
  const L5 = L3 * L * L;
  return b * e * ((u * Math.cos(psi) + e * s * s) / L3 - (3 * e * e * s * s * Math.cos(psi) * u) / L5);
}

/** 解析一阶导 z'(ψ)=b²·u/(a L³)：由 CMC 首积分化简，端点无奇点 */
export function unduloidZDeriv(a, e, psi) {
  const b2 = a * a * Math.max(0, 1 - e * e);
  const L = unduloidL(e, psi);
  return (b2 * (1 - e * Math.cos(psi))) / (a * L * L * L);
}

/** 解析二阶导 z''(ψ) */
export function unduloidZSecond(a, e, psi) {
  const b2 = a * a * Math.max(0, 1 - e * e);
  const L = unduloidL(e, psi);
  const c = Math.cos(psi);
  return (b2 * e * Math.sin(psi) * (1 - 3 * e * c + 2 * e * e * c * c)) / (a * L * L * L * L * L);
}

/** 首积分 ρ·cos φ − ρ²/(2a) 与常数 b²/(2a) 的差 */
export function unduloidFirstIntegral(a, e, psi, frame) {
  const f = frame || unduloidFrame2D(a, e, psi);
  return f.rho * f.cosPhi - (f.rho * f.rho) / (2 * a) - (a * (1 - e * e)) / 2;
}

/** 旋转面母线的解析局部标架、平均曲率 H 与高斯曲率 K */
export function unduloidFrame2D(a, e, psi) {
  const rho = unduloidRho(a, e, psi);
  const drho = unduloidRhoDeriv(a, e, psi);
  const ddrho = unduloidRhoSecond(a, e, psi);
  const dz = unduloidZDeriv(a, e, psi);
  const ddz = unduloidZSecond(a, e, psi);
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
export function unduloidCurvatureFD(a, e, psi, h = UNDULOID_DIFF_H) {
  const rho0 = unduloidRho(a, e, psi);
  const rho1 = (unduloidRho(a, e, psi + h) - unduloidRho(a, e, psi - h)) / (2 * h);
  const rho2 = (unduloidRho(a, e, psi + h) - 2 * rho0 + unduloidRho(a, e, psi - h)) / (h * h);
  const dz0 = unduloidZDeriv(a, e, psi);
  const dz1 = (unduloidZDeriv(a, e, psi + h) - unduloidZDeriv(a, e, psi - h)) / (2 * h);
  const E = rho1 * rho1 + dz0 * dz0;
  const mixed = -dz0 * rho2 + rho1 * dz1;
  return {
    H: (mixed * rho0 * rho0 + dz0 * rho0 * E) / (2 * rho0 * rho0 * E * Math.sqrt(E)),
    K: (dz0 * mixed) / (rho0 * E * E),
  };
}

/** 复合中点积分（无奇点、收敛阶 O(h²)） */
export function unduloidMidpoint(fn, lo, hi, n = UNDULOID_QUAD_LO) {
  const h = (hi - lo) / n;
  let s = 0;
  for (let i = 0; i < n; i++) s += fn(lo + (i + 0.5) * h);
  return s * h;
}

/** 两级中点积分 + Richardson 外推 */
export function unduloidRichardson(fn, lo, hi, n = UNDULOID_QUAD_LO) {
  const low = unduloidMidpoint(fn, lo, hi, n);
  const high = unduloidMidpoint(fn, lo, hi, 2 * n);
  return { low, high, richardson: (4 * high - low) / 3, diff: Math.abs(high - low) };
}

/** 单波轴周期 z(2π) 与滚动椭圆周长 4aE(e) 独立积分对照 */
export function unduloidPeriod(a, e) {
  const dz = unduloidRichardson((psi) => unduloidZDeriv(a, e, psi), 0, 2 * Math.PI);
  const perimeter = unduloidRichardson((psi) => a * unduloidL(e, psi), 0, 2 * Math.PI);
  return {
    period: dz.richardson,
    ellipsePerimeter: perimeter.richardson,
    diff: Math.abs(dz.richardson - perimeter.richardson),
    quadDiff: dz.diff,
  };
}

/** 整面面积 S = 2π∫ρ√E dψ（waves 个波） */
export function unduloidSurfaceArea(a, e, waves, n = UNDULOID_QUAD_LO) {
  const hi = 2 * Math.PI * waves;
  return unduloidRichardson(
    (tau) => {
      const psi = tau % (2 * Math.PI);
      return 2 * Math.PI * unduloidRho(a, e, psi) * Math.hypot(unduloidRhoDeriv(a, e, psi), unduloidZDeriv(a, e, psi));
    },
    0, hi, n
  );
}

/** 单波体积 V = π∫ρ² z' dψ（waves 个波） */
export function unduloidVolume(a, e, waves, n = UNDULOID_QUAD_LO) {
  const hi = 2 * Math.PI * waves;
  return unduloidRichardson(
    (tau) => {
      const psi = tau % (2 * Math.PI);
      return Math.PI * unduloidRho(a, e, psi) ** 2 * unduloidZDeriv(a, e, psi);
    },
    0, hi, n
  );
}

/** τ∈[0,2π·waves] 的母线柱坐标 [ρ, z]，按波分段拼接 */
export function unduloidProfile(a, e, tau, waves, period) {
  const T = 2 * Math.PI;
  const k = Math.min(waves - 1, Math.max(0, Math.floor((tau - 1e-12) / T)));
  const psi = tau - k * T;
  return [unduloidRho(a, e, psi), k * period + unduloidZDerivIntegral(a, e, psi)];
}

/** 从 0 到 ψ 的 z 积分（两级中点积分；仅用于特征点/标架定位） */
export function unduloidZDerivIntegral(a, e, psi, n = 64) {
  if (psi <= 0) return 0;
  return unduloidRichardson((t) => unduloidZDeriv(a, e, t), 0, psi, n).richardson;
}

/** 旋转面空间点 P(τ,θ)（局部坐标，旋转轴为 z） */
export function unduloidSurfacePoint(a, e, tau, waves, period, theta) {
  const [rho, z] = unduloidProfile(a, e, tau, waves, period);
  return [rho * Math.cos(theta), rho * Math.sin(theta), z];
}

/** 纯几何解（带域校验 + 守恒原子校验），不产出任何图元 */
export function unduloidGeometry(cmd) {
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

  const a = real(cmd.a, 'a', UNDULOID_A_MIN, UNDULOID_A_MAX, UNDULOID_A_DEFAULT);
  if (a.error) return { ok: false, error: a.error };
  const e = real(cmd.e, 'e', UNDULOID_E_MIN, UNDULOID_E_MAX, UNDULOID_E_DEFAULT);
  if (e.error) return { ok: false, error: e.error };
  const waves = int(cmd.waves, 'waves', UNDULOID_WAVES_MIN, UNDULOID_WAVES_MAX, UNDULOID_WAVES_DEFAULT);
  if (waves.error) return { ok: false, error: waves.error };
  const meridians = int(cmd.meridians, 'meridians', UNDULOID_MERIDIANS_MIN, UNDULOID_MERIDIANS_MAX, UNDULOID_MERIDIANS_DEFAULT);
  if (meridians.error) return { ok: false, error: meridians.error };
  const rings = int(cmd.rings, 'rings', UNDULOID_RINGS_MIN, UNDULOID_RINGS_MAX, UNDULOID_RINGS_DEFAULT);
  if (rings.error) return { ok: false, error: rings.error };
  const psiSteps = int(cmd.psiSteps, 'psiSteps', UNDULOID_PSI_STEPS_MIN, UNDULOID_PSI_STEPS_MAX, UNDULOID_PSI_STEPS_DEFAULT);
  if (psiSteps.error) return { ok: false, error: psiSteps.error };
  const ringSteps = int(cmd.ringSteps, 'ringSteps', UNDULOID_RING_STEPS_MIN, UNDULOID_RING_STEPS_MAX, UNDULOID_RING_STEPS_DEFAULT);
  if (ringSteps.error) return { ok: false, error: ringSteps.error };
  const framePsi = real(cmd.framePsi, 'framePsi', 0, 2 * Math.PI, UNDULOID_FRAME_PSI_DEFAULT);
  if (framePsi.error) return { ok: false, error: framePsi.error };
  const frameScale = real(cmd.frameScale, 'frameScale', UNDULOID_FRAME_SCALE_MIN, UNDULOID_FRAME_SCALE_MAX, UNDULOID_FRAME_SCALE_DEFAULT);
  if (frameScale.error) return { ok: false, error: frameScale.error };

  const mode = cmd.mode === undefined ? UNDULOID_MODE_DEFAULT : cmd.mode;
  if (!UNDULOID_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!UNDULOID_AXES.includes(axis)) return { ok: false, error: 'axis 非法' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  // 守恒原子校验：CMC H≡1/(2a)、首积分、解析/差分曲率、导数、周期、面积与体积
  let maxH = 0;
  let maxFirstInt = 0;
  let maxCurvErr = 0;
  let maxDerivErr = 0;
  const h = UNDULOID_DIFF_H;
  for (let i = 0; i < UNDULOID_CHECK_PSI; i++) {
    const psi = (2 * Math.PI * i) / UNDULOID_CHECK_PSI;
    const f = unduloidFrame2D(a, e, psi);
    const fd = unduloidCurvatureFD(a, e, psi, h);
    maxH = Math.max(maxH, Math.abs(2 * a * f.H - 1));
    maxFirstInt = Math.max(maxFirstInt, Math.abs(unduloidFirstIntegral(a, e, psi, f)));
    maxCurvErr = Math.max(
      maxCurvErr,
      Math.abs(2 * a * (f.H - fd.H)),
      (a * a * Math.abs(f.K - fd.K)) / (1 + a * a * Math.abs(f.K))
    );
    maxDerivErr = Math.max(
      maxDerivErr,
      Math.abs(f.drho - (unduloidRho(a, e, psi + h) - unduloidRho(a, e, psi - h)) / (2 * h)),
      Math.abs(f.ddz - (unduloidZDeriv(a, e, psi + h) - unduloidZDeriv(a, e, psi - h)) / (2 * h))
    );
  }
  const per = unduloidPeriod(a, e);
  const area = unduloidSurfaceArea(a, e, waves);
  const vol = unduloidVolume(a, e, waves);
  const rhoMin = unduloidRho(a, e, 0);
  const rhoMax = unduloidRho(a, e, Math.PI);

  if (!(maxH < UNDULOID_H_TOL)) return { ok: false, error: '常平均曲率 H=1/(2a) 守恒校验失败' };
  if (!(maxFirstInt < UNDULOID_FIRST_INT_TOL)) return { ok: false, error: 'CMC 首积分守恒校验失败' };
  if (!(maxCurvErr < UNDULOID_CURV_TOL)) return { ok: false, error: '中心差分曲率校验失败' };
  if (!(maxDerivErr < UNDULOID_DERIV_TOL)) return { ok: false, error: '解析导数校验失败' };
  if (!(per.diff / per.period < UNDULOID_PERIOD_TOL)) return { ok: false, error: '周期与椭圆周长守恒校验失败' };
  if (!(area.diff / area.high < UNDULOID_AREA_TOL)) return { ok: false, error: '面积收敛校验失败' };
  if (!(vol.diff / vol.high < UNDULOID_AREA_TOL)) return { ok: false, error: '体积收敛校验失败' };
  if (!(Math.abs(rhoMin - a * (1 - e)) < 1e-9 && Math.abs(rhoMax - a * (1 + e)) < 1e-9)) {
    return { ok: false, error: '颈/腹半径校验失败' };
  }

  return {
    ok: true, a, e, waves, meridians, rings, psiSteps, ringSteps,
    framePsi, frameScale, mode, axis, center,
    period: per.period, ellipsePerimeter: per.ellipsePerimeter, periodDiff: per.diff,
    area: area.richardson, areaDiff: area.diff,
    volume: vol.richardson, volumeDiff: vol.diff,
    rhoMin, rhoMax, maxH, maxFirstInt, maxCurvErr, maxDerivErr,
  };
}

/** 命令执行器入口：纯几何解 + 图元产出；失败整条原子拒绝、零副作用 */
export function resolveUnduloid3D(cmd, state) {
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

  const geo = unduloidGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? UNDULOID_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < UNDULOID_VERTEX_SIZE_MIN || vertexSize > UNDULOID_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${UNDULOID_VERTEX_SIZE_MIN}~${UNDULOID_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? UNDULOID_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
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

  const prefix = cmd0.id === undefined ? 'unduloid3d' : cmd0.id;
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

  const pal = UNDULOID_COLORS;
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
  const { a, e, waves, meridians, rings, psiSteps, ringSteps, framePsi, frameScale, period } = geo;
  const b = a * Math.sqrt(1 - e * e);
  const T = 2 * Math.PI;
  const totalTau = T * waves;
  const W = (x, y, z) => localToWorld(geo.axis, geo.center, x, y, z);
  const surf = (tau, theta) => r4Vec(W(...unduloidSurfacePoint(a, e, tau, waves, period, theta)));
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
      const [rho, z] = unduloidProfile(a, e, tau, waves, period);
      addCircle(`${stem}_r${k}`, rho, z, surfaceColor, ringSteps);
    }
  }

  // 突出母线（θ=0 的滚动焦点轨迹）
  if (flags.asProfile) {
    addCurve(`${stem}_pf`, (t) => surf(totalTau * t, 0), psiSteps * waves, profileColor);
  }

  // 颈圆 / 腹圆 / 拐点圆（K=0 处 ρ=b）
  if (flags.asRings) {
    for (let k = 0; k <= waves; k++) {
      addCircle(`${stem}_nk${k}`, a * (1 - e), k * period, neckColor, ringSteps);
      if (k < waves) {
        addCircle(`${stem}_bl${k}`, a * (1 + e), (k + 0.5) * period, bulgeColor, ringSteps);
        const zInf = unduloidZDerivIntegral(a, e, Math.PI / 2);
        addCircle(`${stem}_in${k}_a`, b, k * period + zInf, inflectionColor, ringSteps);
        addCircle(`${stem}_in${k}_b`, b, (k + 1) * period - zInf, inflectionColor, ringSteps);
      }
    }
  }

  // 对称轴（局部 z 轴）
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`), r4Vec(W(0, 0, -0.25 * a)), r4Vec(W(0, 0, waves * period + 0.25 * a)), axisColor));
  }

  // 正交活动标架：T_τ、T_θ、N（在 τ=framePsi、θ=0 处）
  if (flags.asFrame) {
    const f = unduloidFrame2D(a, e, framePsi);
    const [rho, z] = unduloidProfile(a, e, framePsi, waves, period);
    const t1 = [f.drho / f.sqrtE, 0, f.dz / f.sqrtE];
    const t2 = [0, 1, 0];
    const nrm = cross3(t2, t1);
    const base = [rho, 0, z];
    const L = a * frameScale;
    items.push(mkLine(nextId(`${stem}_f1`), r4Vec(W(...base)), r4Vec(W(base[0] + L * t1[0], base[1] + L * t1[1], base[2] + L * t1[2])), frameColor));
    items.push(mkLine(nextId(`${stem}_f2`), r4Vec(W(...base)), r4Vec(W(base[0] + L * t2[0], base[1] + L * t2[1], base[2] + L * t2[2])), frameColor));
    items.push(mkLine(nextId(`${stem}_fn`), r4Vec(W(...base)), r4Vec(W(base[0] + L * nrm[0], base[1] + L * nrm[1], base[2] + L * nrm[2])), frameColor));
  }

  // 特征点：颈部 N0、腹部 B0、拐点 P_inf、上颈部 N1
  const pN0 = r4Vec(W(a * (1 - e), 0, 0));
  const pB0 = r4Vec(W(a * (1 + e), 0, 0.5 * period));
  const pInf = r4Vec(W(b, 0, unduloidZDerivIntegral(a, e, Math.PI / 2)));
  const pN1 = r4Vec(W(a * (1 - e), 0, period));
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_N0`), pN0, neckColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_B0`), pB0, bulgeColor, vertexSize * 1.2));
    items.push(mkPoint(nextId(`${stem}_Pi`), pInf, inflectionColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_N1`), pN1, pointColor, vertexSize));
  }

  // 标注与读数
  if (flags.asLabels) {
    const lift = labelLift;
    items.push(mkLabel(nextId(`${stem}_lN0`), '颈部 N₀(ρ_min)', [pN0[0] + lift, pN0[1], pN0[2] + lift]));
    items.push(mkLabel(nextId(`${stem}_lB0`), '腹部 B₀(ρ_max)', [pB0[0] + lift, pB0[1], pB0[2] + lift]));
    items.push(mkLabel(nextId(`${stem}_lPi`), '拐点 K=0 (ρ=b)', [pInf[0] + lift, pInf[1], pInf[2] + lift]));
    items.push(mkLabel(nextId(`${stem}_lAx`), '旋转轴 z', r4Vec(W(0, 0, waves * period + 0.3 * a))));
  }
  if (flags.asReadouts) {
    const lines = [
      `Delaunay 波节面 a=${r4(a)} e=${r4(e)}`,
      '椭圆滚动焦点轨迹旋转面',
      `H≡1/(2a)=${r4(1 / (2 * a))}`,
      'ρcosφ−ρ²/(2a)=b²/(2a)',
      `ρ_min=a(1−e)=${r4(geo.rhoMin)}`,
      `ρ_max=a(1+e)=${r4(geo.rhoMax)}`,
      `单波周期 4aE(e)=${r4(period)}`,
      `母线 ρ=b(1−e cosψ)/L`,
      `z′=b²(1−e cosψ)/(aL³)`,
      `面积≈${r4(geo.area)}  体积≈${r4(geo.volume)}`,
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
      maxH: geo.maxH, maxFirstInt: geo.maxFirstInt,
      maxCurvErr: geo.maxCurvErr, maxDerivErr: geo.maxDerivErr,
      period: geo.period, ellipsePerimeter: geo.ellipsePerimeter, periodDiff: geo.periodDiff,
      area: geo.area, areaDiff: geo.areaDiff, volume: geo.volume, volumeDiff: geo.volumeDiff,
      rhoMin: geo.rhoMin, rhoMax: geo.rhoMax, meanCurvature: 1 / (2 * a),
    },
  };
}
