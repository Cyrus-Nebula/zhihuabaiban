/**
 * 立体画板「交叉帽」（crosscap3d · D122 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（交叉帽 / cross-cap —— 实射影平面 RP² 在 R³ 的最简四次浸入，
 *   Hilbert–Cohn-Vossen《几何与想象》经典模型、Gerd Fischer 参数化）：
 *   取单位球面 S² 上点 (A,B,C) = (cos u cos v, sin u cos v, sin v)，
 *   二次齐次映射（无量纲，世界坐标再乘尺度 a）：
 *     F(A,B,C) = ( B C,  2 A B,  A² − B² )。
 *
 *   RP² 归属：F(−A,−B,−C) = F(A,B,C)，故球面二重覆盖降为 RP²（χ=1、不可定向、
 *   无边界）；半球 C ≥ 0（v ∈ [0, π/2]）覆盖交叉帽一次（赤道自交线除外）。
 *
 *   隐式方程（a=1；一般 a 用 x/a, y/a, z/a 代入）：记 S = x² + y²/2，
 *     4S² + 4S z(1+z) − y²(1+z)² = 0。
 *
 *   两个 Whitney 伞 pinch 点（全曲面仅此二处切映射秩降为 1）：
 *     (A,B,C) = (0,0,±1) → O = (0,0,0)，
 *     (A,B,C) = (±1,0,0) → T = (0,0,a)。
 *   唯一自交线段即 z 轴段 O→T：对任意 v ∈ [0, π/2]，u=0 与 u=π 两条非对映
 *   经线给出同一点 (0, 0, a cos²v)；两端恰为上述两个 pinch 点。
 *
 *   过 z 轴的椭圆截口族（含 Oz、方位角 φ）：令 c=cos φ，
 *     z₀ = −2c²/(1+3c²)，b_z = (1+c²)/(1+3c²)，b_r = 1/√(1+3c²)，
 *     r(θ) = b_r sin θ，z(θ) = z₀ + b_z cos θ，(x,y,z) = (r cos φ, r sin φ, z)，
 *   逐点满足上述隐式方程；φ=π/2 时为单位圆 y²+z²=1 并过 T，φ=0 时为圆
 *   x²+(z+1/2)²=1/4 与自交线段 O→T 并存。
 *
 *   面积（半球覆盖一次，64×128 / 128×256 中点法 + Richardson）：A ≈ 8.629004 a²。
 *   与既有命令区别：boysurface3d（D121 RP² 无 pinch 点浸入、唯一三重点、
 *   Willmore 12π）、romansurface3d（D114 RP² 浸入、6 个 pinch 点、3 条二重线、
 *   隐式 xyz 型）、kleinbottle3d（D113 χ=0 不可定向闭曲面）、mobius3d（D106
 *   单侧单边界直纹面）、2D 曲线均非「单条自交线段 + 两端 pinch 点」的四次交叉帽。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

export const CROSSCAP_AREA_REF = 8.6290036931;
export const CROSSCAP_A_DEFAULT = 1;
export const CROSSCAP_A_MIN = 0.2;
export const CROSSCAP_A_MAX = 5;
export const CROSSCAP_ULINES_DEFAULT = 12;
export const CROSSCAP_ULINES_MIN = 4;
export const CROSSCAP_ULINES_MAX = 36;
export const CROSSCAP_VLINES_DEFAULT = 7;
export const CROSSCAP_VLINES_MIN = 3;
export const CROSSCAP_VLINES_MAX = 24;
export const CROSSCAP_USTEPS_DEFAULT = 24;
export const CROSSCAP_USTEPS_MIN = 8;
export const CROSSCAP_USTEPS_MAX = 72;
export const CROSSCAP_VSTEPS_DEFAULT = 28;
export const CROSSCAP_VSTEPS_MIN = 8;
export const CROSSCAP_VSTEPS_MAX = 72;
export const CROSSCAP_ELLIPSE_COUNT_DEFAULT = 5;
export const CROSSCAP_ELLIPSE_COUNT_MIN = 2;
export const CROSSCAP_ELLIPSE_COUNT_MAX = 16;
export const CROSSCAP_ELLIPSE_STEPS_DEFAULT = 36;
export const CROSSCAP_ELLIPSE_STEPS_MIN = 12;
export const CROSSCAP_ELLIPSE_STEPS_MAX = 120;
export const CROSSCAP_QUAD_LO = 64;
export const CROSSCAP_QUAD_HI = 128;
export const CROSSCAP_DIFF_H = 1e-4;
export const CROSSCAP_CHECK_U = 8;
export const CROSSCAP_CHECK_V = 5;
export const CROSSCAP_REGULAR_TOL = 0.02;
export const CROSSCAP_PINCH_TOL = 1e-6;
export const CROSSCAP_INVARIANT_TOL = 2e-3;
export const CROSSCAP_MODE_DEFAULT = 'both';
export const CROSSCAP_MODES = Object.freeze(['both', 'surface', 'sections', 'singular']);
export const CROSSCAP_AXES = Object.freeze(['x', 'y', 'z']);
export const CROSSCAP_VERTEX_SIZE_DEFAULT = 0.09;
export const CROSSCAP_VERTEX_SIZE_MIN = 0.01;
export const CROSSCAP_VERTEX_SIZE_MAX = 1;
export const CROSSCAP_LABEL_LIFT_DEFAULT = 0.15;
export const CROSSCAP_FRAME_U_DEFAULT = 0.6;
export const CROSSCAP_FRAME_V_DEFAULT = 0.55;
export const CROSSCAP_FRAME_SCALE_DEFAULT = 0.4;
export const CROSSCAP_FRAME_SCALE_MIN = 0.1;
export const CROSSCAP_FRAME_SCALE_MAX = 2;
export const CROSSCAP_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#22c55e', '#f59e0b', '#7c3aed', '#64748b', '#222222', '#0ea5e9', '#d97706',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);
const dist3 = (a, b) => norm3(sub3(a, b));

/** 局部坐标 (x,y,z) 依轴映射到世界坐标；中心为 center */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/** 球面参数 (A,B,C) = (cos u cos v, sin u cos v, sin v) */
export function crosscapSpherePoint(u, v) {
  const cv = Math.cos(v);
  return [Math.cos(u) * cv, Math.sin(u) * cv, Math.sin(v)];
}

/** 二次齐次核心 F(A,B,C) = (BC, 2AB, A²−B²)（a=1 的规范化局部量） */
export function crosscapUnitFromSphere(A, B, C) {
  return [B * C, 2 * A * B, A * A - B * B];
}

/** 球面参数 (u,v) → 交叉帽无量纲局部点 */
export function crosscapUnitPoint(u, v) {
  const s = crosscapSpherePoint(u, v);
  return crosscapUnitFromSphere(s[0], s[1], s[2]);
}

/** 局部坐标 P(u,v) = a · crosscapUnitPoint(u,v) */
export function crosscapPoint(a, u, v) {
  const p = crosscapUnitPoint(u, v);
  return [a * p[0], a * p[1], a * p[2]];
}

/** 隐式方程残差（a=1）：4S² + 4S z(1+z) − y²(1+z)²，S=x²+y²/2 */
export function crosscapImplicitResidual(p) {
  const x = p[0], y = p[1], z = p[2];
  const S = x * x + y * y / 2;
  return 4 * S * S + 4 * S * z * (1 + z) - y * y * (1 + z) * (1 + z);
}

/** 对映不变残差 |F(p) − F(−p)|（RP² 归属原子校验） */
export function crosscapAntipodalResidual(u, v) {
  const s = crosscapSpherePoint(u, v);
  const p1 = crosscapUnitFromSphere(s[0], s[1], s[2]);
  const p2 = crosscapUnitFromSphere(-s[0], -s[1], -s[2]);
  return dist3(p1, p2);
}

/** 自交线段双参数残差 |F(0,v) − F(π,v)|（u=0 与 u=π 非对映经线重合） */
export function crosscapDoubleLineResidual(v) {
  return dist3(crosscapUnitPoint(0, v), crosscapUnitPoint(Math.PI, v));
}

/** 切映射 3×2 矩阵的最小奇异值（Gram 矩阵最小特征值开方，a=1） */
export function crosscapTangentRank(u, v, h = CROSSCAP_DIFF_H) {
  const pu1 = crosscapUnitPoint(u + h, v), pu0 = crosscapUnitPoint(u - h, v);
  const pv1 = crosscapUnitPoint(u, v + h), pv0 = crosscapUnitPoint(u, v - h);
  const Pu = mul3(sub3(pu1, pu0), 1 / (2 * h));
  const Pv = mul3(sub3(pv1, pv0), 1 / (2 * h));
  const E = dot3(Pu, Pu), F = dot3(Pu, Pv), G = dot3(Pv, Pv);
  const tr = E + G;
  const disc = Math.sqrt(Math.max(0, (E - G) * (E - G) + 4 * F * F));
  const lamMin = Math.max(0, (tr - disc) / 2);
  const cr = cross3(Pu, Pv);
  return { P: crosscapUnitPoint(u, v), Pu, Pv, N: norm3(cr) > 1e-12 ? mul3(cr, 1 / norm3(cr)) : null, E, F, G, dA: norm3(cr), sigmaMin: Math.sqrt(lamMin) };
}

/** 两个 pinch 点的球面原像与像（a=1）：O=(0,0,0)、T=(0,0,1) */
export function crosscapPinchSpecs() {
  return [
    { key: 'O', sphere: [0, 0, 1], u: 0, v: Math.PI / 2, image: [0, 0, 0] },
    { key: 'T', sphere: [1, 0, 0], u: 0, v: 0, image: [0, 0, 1] },
  ];
}

/** 自交线段上 t∈[0,1] 处的点 (0,0,t) 及双参数 */
export function crosscapDoubleLine(t) {
  const v = Math.acos(Math.sqrt(Math.max(0, Math.min(1, t))));
  return { v, u1: 0, u2: Math.PI, p: [0, 0, t] };
}

/**
 * 过 z 轴、方位角 phi 的椭圆截口在 theta 处的点（a=1）。
 * z0 = −2c²/(1+3c²)，bz = (1+c²)/(1+3c²)，br = 1/√(1+3c²)，
 * r = br sin θ，z = z0 + bz cos θ，(x,y,z) = (r cos φ, r sin φ, z)。
 */
export function crosscapEllipsePoint(phi, theta) {
  const c = Math.cos(phi), s = Math.sin(phi);
  const c2 = c * c;
  const z0 = -2 * c2 / (1 + 3 * c2);
  const bz = (1 + c2) / (1 + 3 * c2);
  const br = 1 / Math.sqrt(1 + 3 * c2);
  const r = br * Math.sin(theta);
  const z = z0 + bz * Math.cos(theta);
  return [r * c, r * s, z];
}

/** 椭圆截口的中心与半轴（a=1，供标签与断言复用） */
export function crosscapEllipseSpec(phi) {
  const c2 = Math.cos(phi) * Math.cos(phi);
  const bz = (1 + c2) / (1 + 3 * c2);
  const br = 1 / Math.sqrt(1 + 3 * c2);
  return {
    z0: -2 * c2 / (1 + 3 * c2),
    bz, br,
    zAxisLength: 2 * bz,
    rAxisLength: 2 * br,
    majorAxis: Math.max(2 * bz, 2 * br),
    minorAxis: Math.min(2 * bz, 2 * br),
  };
}

/**
 * 半球（u∈[0,2π), v∈[0,π/2]，RP² 覆盖一次）中点法积分面积与切映射奇异值范围（a=1）。
 */
export function crosscapHemisphereIntegrals(nU = CROSSCAP_QUAD_HI, nV = null) {
  const nu = Math.max(16, Math.floor(nU));
  const nv = Math.max(16, Math.floor(nV === null ? 2 * nu : nV));
  const du = TAU / nu, dv = (Math.PI / 2) / nv;
  let area = 0, sigmaMin = Infinity, sigmaMax = -Infinity, dAMax = -Infinity;
  for (let i = 0; i < nu; i++) {
    const u = (i + 0.5) * du;
    for (let j = 0; j < nv; j++) {
      const v = (j + 0.5) * dv;
      const fr = crosscapTangentRank(u, v);
      area += fr.dA * du * dv;
      if (fr.sigmaMin < sigmaMin) sigmaMin = fr.sigmaMin;
      if (fr.sigmaMin > sigmaMax) sigmaMax = fr.sigmaMin;
      if (fr.dA > dAMax) dAMax = fr.dA;
    }
  }
  return { area, sigmaMin, sigmaMax, dAMax, nU: nu, nV: nv };
}

/**
 * 纯几何解：crosscap3d。
 * 逐项原子校验：对映不变、隐式方程、pinch 点切映射秩退化、内部正则点秩满、
 * 自交线段双参数重合、椭圆族隐式归属、两级面积 Richardson 收敛。
 */
export function crosscapGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };
  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !CROSSCAP_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };
  const mode = c0.mode === undefined ? CROSSCAP_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !CROSSCAP_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/sections/singular' };

  const readRange = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isFinite(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max}` };
    }
    return { ok: true, val };
  };
  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };

  const a = readRange('a', CROSSCAP_A_DEFAULT, CROSSCAP_A_MIN, CROSSCAP_A_MAX);
  if (!a.ok) return a;
  const uLines = intParam('uLines', CROSSCAP_ULINES_DEFAULT, CROSSCAP_ULINES_MIN, CROSSCAP_ULINES_MAX);
  if (!uLines.ok) return uLines;
  const vLines = intParam('vLines', CROSSCAP_VLINES_DEFAULT, CROSSCAP_VLINES_MIN, CROSSCAP_VLINES_MAX);
  if (!vLines.ok) return vLines;
  const uSteps = intParam('uSteps', CROSSCAP_USTEPS_DEFAULT, CROSSCAP_USTEPS_MIN, CROSSCAP_USTEPS_MAX);
  if (!uSteps.ok) return uSteps;
  const vSteps = intParam('vSteps', CROSSCAP_VSTEPS_DEFAULT, CROSSCAP_VSTEPS_MIN, CROSSCAP_VSTEPS_MAX);
  if (!vSteps.ok) return vSteps;
  const ellipseCount = intParam('ellipseCount', CROSSCAP_ELLIPSE_COUNT_DEFAULT, CROSSCAP_ELLIPSE_COUNT_MIN, CROSSCAP_ELLIPSE_COUNT_MAX);
  if (!ellipseCount.ok) return ellipseCount;
  const ellipseSteps = intParam('ellipseSteps', CROSSCAP_ELLIPSE_STEPS_DEFAULT, CROSSCAP_ELLIPSE_STEPS_MIN, CROSSCAP_ELLIPSE_STEPS_MAX);
  if (!ellipseSteps.ok) return ellipseSteps;

  // 对映不变与隐式方程（球面全参数网格）
  let antipodalErr = 0, implicitErr = 0;
  for (let i = 0; i < CROSSCAP_CHECK_U; i++) {
    const u = TAU * i / CROSSCAP_CHECK_U;
    for (let j = 0; j < CROSSCAP_CHECK_V; j++) {
      const v = (Math.PI / 2) * (j + 0.5) / CROSSCAP_CHECK_V;
      antipodalErr = Math.max(antipodalErr, crosscapAntipodalResidual(u, v));
      implicitErr = Math.max(implicitErr, Math.abs(crosscapImplicitResidual(crosscapUnitPoint(u, v))));
    }
  }

  // 两个 pinch 点退化、内部正则点秩满
  let pinchErr = 0;
  for (const pk of crosscapPinchSpecs()) {
    const fr = crosscapTangentRank(pk.u + (pk.key === 'O' ? 0 : 0), pk.v);
    pinchErr = Math.max(pinchErr, fr.sigmaMin);
  }
  let minRegularSigma = Infinity;
  for (let i = 0; i < CROSSCAP_CHECK_U; i++) {
    const u = TAU * (i + 0.5) / CROSSCAP_CHECK_U;
    for (let j = 0; j < CROSSCAP_CHECK_V; j++) {
      const v = (Math.PI / 2) * (j + 0.5) / (CROSSCAP_CHECK_V + 1);
      minRegularSigma = Math.min(minRegularSigma, crosscapTangentRank(u, v).sigmaMin);
    }
  }

  // 自交线段：u=0 与 u=π 非对映重合、端点即 pinch 点
  let doubleErr = 0;
  for (let j = 0; j <= 12; j++) doubleErr = Math.max(doubleErr, crosscapDoubleLineResidual((Math.PI / 2) * j / 12));

  // 椭圆族隐式归属
  let ellipseErr = 0;
  for (let k = 0; k < 8; k++) {
    const phi = Math.PI * k / 8;
    for (let j = 0; j < 24; j++) {
      ellipseErr = Math.max(ellipseErr, Math.abs(crosscapImplicitResidual(crosscapEllipsePoint(phi, TAU * j / 24))));
    }
  }

  // 两级面积积分 + Richardson
  const lo = crosscapHemisphereIntegrals(CROSSCAP_QUAD_LO);
  const hi = crosscapHemisphereIntegrals(CROSSCAP_QUAD_HI);
  const area = (4 * hi.area - lo.area) / 3;
  const areaErr = Math.abs(area - CROSSCAP_AREA_REF);
  const richardsonErr = Math.abs(hi.area - lo.area);

  const checks = {
    antipodalErr, implicitErr, pinchErr, doubleErr, ellipseErr, areaErr, richardsonErr,
  };
  const limits = {
    antipodalErr: 1e-10,
    implicitErr: 1e-9,
    pinchErr: CROSSCAP_PINCH_TOL,
    doubleErr: 1e-10,
    ellipseErr: 1e-9,
    areaErr: CROSSCAP_INVARIANT_TOL,
    richardsonErr: CROSSCAP_INVARIANT_TOL,
  };
  if (!(minRegularSigma > CROSSCAP_REGULAR_TOL)) {
    return { ok: false, error: `内部正则性校验失败：最小奇异值 ${minRegularSigma} 过低` };
  }
  for (const [key, val] of Object.entries(checks)) {
    const limit = limits[key];
    if (!Number.isFinite(val) || val > limit) return { ok: false, error: `守恒校验失败：${key}=${val} 超出容差 ${limit}` };
  }

  return {
    ok: true, a: a.val, axis, center, mode,
    uLines: uLines.val, vLines: vLines.val, uSteps: uSteps.val, vSteps: vSteps.val,
    ellipseCount: ellipseCount.val, ellipseSteps: ellipseSteps.val,
    area, areaLo: lo.area, areaHi: hi.area, areaScaled: area * a.val * a.val,
    minRegularSigma, sigmaMax: hi.sigmaMax, dAMax: hi.dAMax,
    checks,
  };
}

export function resolveCrossCap3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'doubleColor', 'ellipseColor', 'axisColor',
    'frameColor', 'pointColor', 'labelColor', 'pinchColor', 'equatorColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = crosscapGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? CROSSCAP_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < CROSSCAP_VERTEX_SIZE_MIN || vertexSize > CROSSCAP_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${CROSSCAP_VERTEX_SIZE_MIN}~${CROSSCAP_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? CROSSCAP_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = cmd0.frameScale === undefined ? CROSSCAP_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < CROSSCAP_FRAME_SCALE_MIN || frameScale > CROSSCAP_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${CROSSCAP_FRAME_SCALE_MIN}~${CROSSCAP_FRAME_SCALE_MAX}` };
  }
  const frameU = cmd0.frameU === undefined ? CROSSCAP_FRAME_U_DEFAULT : num(cmd0.frameU);
  if (frameU === null || !Number.isFinite(frameU) || frameU < 0 || frameU > TAU) {
    return { ok: false, error: 'frameU 需为 0~2π' };
  }
  const frameV = cmd0.frameV === undefined ? CROSSCAP_FRAME_V_DEFAULT : num(cmd0.frameV);
  if (frameV === null || !Number.isFinite(frameV) || frameV < 0.05 || frameV > Math.PI / 2 - 0.05) {
    return { ok: false, error: 'frameV 需为 0.05~π/2−0.05' };
  }
  const fr0 = crosscapTangentRank(frameU, frameV);
  if (!(fr0.sigmaMin > CROSSCAP_REGULAR_TOL)) return { ok: false, error: '标架基点落在 pinch 点或自交线上' };

  const modeDefaults = {
    asSurface: geo.mode === 'both' || geo.mode === 'surface',
    asDoubleLine: geo.mode !== 'surface',
    asEllipses: geo.mode === 'both' || geo.mode === 'sections',
    asPinch: geo.mode !== 'surface',
    asFrame: geo.mode === 'both',
    asPoints: geo.mode === 'both' || geo.mode === 'singular',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'crosscap3d' : cmd0.id;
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

  const pal = CROSSCAP_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const doubleColor = color(cmd0.doubleColor !== undefined ? cmd0.doubleColor : colors[1], pal[1]);
  const ellipseColor = color(cmd0.ellipseColor !== undefined ? cmd0.ellipseColor : colors[2], pal[2]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[3], pal[3]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[4], pal[4]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[5], pal[5]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[6], DEFAULT_LABEL_COLOR);
  const pinchColor = color(cmd0.pinchColor !== undefined ? cmd0.pinchColor : colors[7], pal[7]);
  const equatorColor = color(cmd0.equatorColor !== undefined ? cmd0.equatorColor : colors[8], pal[8]);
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
  const { a, axis, center, uLines, vLines, uSteps, vSteps, ellipseCount, ellipseSteps } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const surf = (u, v) => r4Vec(W(...crosscapPoint(a, u, v)));
  const addCurve = (idPrefix, fn, steps, col) => {
    let prev = fn(0);
    for (let j = 1; j <= steps; j++) {
      const cur = fn(j / steps);
      items.push(mkLine(nextId(`${idPrefix}_${j}`), prev, cur, col));
      prev = cur;
    }
  };

  // 参数网：经线 u=const（v∈[0,π/2)）与纬线 v=const（u∈[0,2π)）
  if (flags.asSurface) {
    for (let i = 0; i < uLines; i++) {
      const u = TAU * i / uLines;
      addCurve(`${stem}_m${i}`, (t) => surf(u, (Math.PI / 2) * (1 - 1e-4) * t), vSteps, surfaceColor);
    }
    for (let j = 1; j <= vLines; j++) {
      const v = (Math.PI / 2) * j / (vLines + 1);
      addCurve(`${stem}_p${j}`, (t) => surf(TAU * t, v), uSteps, surfaceColor);
    }
  }

  // 唯一自交线段 O→T（z 轴段，两端为 pinch 点）
  if (flags.asDoubleLine) {
    items.push(mkLine(nextId(`${stem}_dbl`), r4Vec(W(0, 0, 0)), r4Vec(W(0, 0, a)), doubleColor));
    // 赤道圆（C=0）：F=(0, sin 2u, cos 2u)，半径 a 的单位圆
    addCurve(`${stem}_eq`, (t) => {
      const th = TAU * t;
      return r4Vec(W(0, a * Math.sin(th), a * Math.cos(th)));
    }, uSteps * 2, equatorColor);
  }

  // 过 z 轴的椭圆截口族（逐点满足隐式四次方程）
  if (flags.asEllipses) {
    for (let k = 0; k < ellipseCount; k++) {
      const phi = Math.PI * k / ellipseCount;
      addCurve(`${stem}_el${k}`, (t) => {
        const q = crosscapEllipsePoint(phi, TAU * t);
        return r4Vec(W(a * q[0], a * q[1], a * q[2]));
      }, ellipseSteps, ellipseColor);
    }
  }

  // 对称轴与活动标架（正交切向 T1/T2 与法向 N）
  if (flags.asDoubleLine) {
    items.push(mkLine(nextId(`${stem}_ax`), r4Vec(W(0, 0, -0.35 * a)), r4Vec(W(0, 0, 1.35 * a)), axisColor));
  }
  const frameBase = surf(frameU, frameV);
  if (flags.asFrame) {
    const fr = crosscapTangentRank(frameU, frameV);
    const n1 = mul3(fr.Pu, 1 / Math.max(1e-9, norm3(fr.Pu)));
    const n2 = fr.N ? mul3(cross3(fr.N, n1), 1 / Math.max(1e-9, norm3(cross3(fr.N, n1)))) : [0, 0, 1];
    for (const [key, dir, col] of [['t1', n1, frameColor], ['t2', n2, frameColor], ['n', fr.N || [0, 0, 1], pinchColor]]) {
      const end = r4Vec(W(
        a * fr.P[0] + a * frameScale * dir[0],
        a * fr.P[1] + a * frameScale * dir[1],
        a * fr.P[2] + a * frameScale * dir[2],
      ));
      items.push(mkLine(nextId(`${stem}_f${key}`), frameBase, end, col));
    }
  }

  // 特征点：两 pinch 点 O / T、自交线段中点 M、标架基点 F
  const O = r4Vec(W(0, 0, 0));
  const T = r4Vec(W(0, 0, a));
  const M = r4Vec(W(0, 0, a / 2));
  if (flags.asPinch) {
    items.push(mkPoint(nextId(`${stem}_O`), O, pinchColor, vertexSize * 1.4));
    items.push(mkPoint(nextId(`${stem}_T`), T, pinchColor, vertexSize * 1.4));
    items.push(mkPoint(nextId(`${stem}_M`), M, doubleColor, vertexSize));
  }
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_F`), frameBase, pointColor, vertexSize));
  }

  const lift = (q0, n) => {
    const q = q0.slice();
    q[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
    return r4Vec(q);
  };
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`), `pinch 点 O=(0,0,0)：球面原像 (A,B,C)=(0,0,±1)，切映射秩降为 1`, lift(O, 1)));
    items.push(mkLabel(nextId(`${stem}_lT`), `pinch 点 T=(0,0,a)=${r4Vec(W(0, 0, a))}：球面原像 (±1,0,0)，切映射秩降为 1`, lift(T, 1)));
    items.push(mkLabel(nextId(`${stem}_lM`), `唯一自交线段 O→T：u=0 与 u=π 两条非对映经线重合于 (0,0,a cos²v)，中点 M=${r4Vec(W(0, 0, a / 2))}`, lift(M, 1)));
  }

  if (flags.asReadouts) {
    const base = r4Vec(W(1.45 * a + 0.6, 1.45 * a + 0.5, 1.45 * a + 0.6));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `交叉帽（cross-cap，RP² 四次浸入）F(A,B,C)=(BC,2AB,A²−B²)，(A,B,C)∈S²，a=${r4(a)}、轴=${axis}`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rrp2`), `二次齐次 ⇒ F(−p)=F(p)，对映识别给 RP²（χ=1、不可定向、无边界）；半球 C≥0 覆盖一次，对映不变残差=${geo.checks.antipodalErr.toExponential(1)}`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rimpl`), `隐式方程 4S²+4S z(1+z)−y²(1+z)²=0，S=x²+y²/2（缩放 x/a,y/a,z/a）；最大残差=${geo.checks.implicitErr.toExponential(1)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rsing`), `仅两处 Whitney 伞 pinch 点 O=(0,0,0)、T=(0,0,a)，其间为唯一自交线段；pinch 秩=${geo.checks.pinchErr.toExponential(1)}、自交双参数残差=${geo.checks.doubleErr.toExponential(1)}`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rell`), `过 z 轴椭圆截口族：z₀=−2c²/(1+3c²)、b_z=(1+c²)/(1+3c²)、b_r=1/√(1+3c²)，c=cos φ；φ=π/2 为单位圆 y²+z²=a² 并过 T`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `面积 A≈${r4(geo.areaScaled)}（a=1 时 ${r4(geo.area)}，64×128=${r4(geo.areaLo)}、128×256=${r4(geo.areaHi)}、Richardson 收敛差=${geo.checks.richardsonErr.toExponential(1)}）；内部正则最小奇异值=${r4(geo.minRegularSigma)}`, at(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, a: r4(a), axis, center: r4Vec(center), mode: geo.mode,
      uLines, vLines, uSteps, vSteps, ellipseCount, ellipseSteps,
      frameU: r4(frameU), frameV: r4(frameV), frameScale: r4(frameScale),
      pinchPointCount: 2, doubleLineCount: 1,
      area: r4(geo.areaScaled), areaUnit: r4(geo.area), areaLo: r4(geo.areaLo), areaHi: r4(geo.areaHi),
      minRegularSigma: r4(geo.minRegularSigma), sigmaMax: r4(geo.sigmaMax),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      surfaceColor, doubleColor, ellipseColor, axisColor, frameColor,
      pointColor, labelColor, pinchColor, equatorColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
