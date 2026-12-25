/**
 * 立体画板「环面 Villarceau 圆 / 斜截圆」（villarceau3d · D118 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（Villarceau circles / 环面双切平面斜截圆）：
 *   环面（轴 z、中心原点、大半径 R > 小半径 r > 0）：
 *     (√(x²+y²) − R)² + z² = r²  ⇔  (x²+y²+z²+R²−r²)² = 4R²(x²+y²)
 *   记 c = √(R²−r²)（sin α = r/R、cos α = c/R，α = arcsin(r/R) 为斜截倾角）。
 *   过环面中心且与环面在 (0, ±c²/R, ±rc/R) 两对径点相切的双切平面 r y = c z，
 *   与环面交出两条半径均为 R 的空间圆（Villarceau 圆）：
 *     C_σ = (σ r, 0, 0)，P_σ(θ) = (σ r + R cos θ, c sin θ, r sin θ)，σ ∈ {+1, −1}，θ ∈ [0,2π)。
 *   两条主圆同处平面 r y = c z、圆心距 2r、半径 R，交于两对径切点；
 *   交点处两圆切向夹角 ψ = 2α = 2 arcsin(r/R)（cos ψ = (R²−2r²)/R²）；
 *   R = √2 r 时两族正交（ψ = π/2）。
 *   圆曲率 κ ≡ 1/R、挠率 τ ≡ 0、周长 2πR。
 *   把 P_σ 绕 z 轴旋转 φ 得两族 Villarceau 圆，每族都是环面的 1 维叶状结构：
 *   每个环面点 (u,v) 恰过两族各一个圆，参数映射 θ₊ = v、θ₋ = π − v，
 *   φ_σ = u − atan2(c sin θ_σ, σ r + R cos θ_σ)。
 *
 * 与既有命令区别：torus3d（环面本身，经纬网）、torusknot3d（环面上 T(p,q) 结线）、
 * sectioncylinder3d（平面斜截圆柱得椭圆）、sectionsphere3d（截球永远得圆）。
 * villarceau3d 专补「环面斜截双切平面 / Villarceau 圆半径 = 大半径 R / 倾角 arcsin(r/R) /
 * 两族叶状结构 / 双切点环面法向平行平面法向 / 交角 2α / κ≡1/R 与 τ≡0」考点。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

/** 参数边界与默认 */
export const VILLARCEAU_R_DEFAULT = 3;
export const VILLARCEAU_R_MIN = 1;
export const VILLARCEAU_R_MAX = 8;
export const VILLARCEAU_r_DEFAULT = 1.5;
export const VILLARCEAU_r_MIN = 0.2;
export const VILLARCEAU_r_MAX = 6;
export const VILLARCEAU_STEPS_DEFAULT = 120;
export const VILLARCEAU_STEPS_MIN = 60;
export const VILLARCEAU_STEPS_MAX = 360;
export const VILLARCEAU_FAMILY_COUNT_DEFAULT = 4;
export const VILLARCEAU_FAMILY_COUNT_MIN = 2;
export const VILLARCEAU_FAMILY_COUNT_MAX = 8;
export const VILLARCEAU_FAMILY_SEGS_DEFAULT = 60;
export const VILLARCEAU_FAMILY_SEGS_MIN = 24;
export const VILLARCEAU_FAMILY_SEGS_MAX = 180;
export const VILLARCEAU_MERIDIANS_DEFAULT = 8;
export const VILLARCEAU_MERIDIANS_MIN = 2;
export const VILLARCEAU_MERIDIANS_MAX = 24;
export const VILLARCEAU_PARALLELS_DEFAULT = 6;
export const VILLARCEAU_PARALLELS_MIN = 2;
export const VILLARCEAU_PARALLELS_MAX = 16;
export const VILLARCEAU_MERIDIAN_SEGS = 24;
export const VILLARCEAU_PARALLEL_SEGS = 32;
export const VILLARCEAU_CENTER_SEGS = 64;
export const VILLARCEAU_QUAD_STEPS = 128;
export const VILLARCEAU_DIFF_H = 5e-4;
export const VILLARCEAU_CHECK_N = 36;
export const VILLARCEAU_GEOM_TOL = 1e-9;
export const VILLARCEAU_FD_TOL = 2e-4;
export const VILLARCEAU_CIRCUM_TOL = 5e-4;
export const VILLARCEAU_MODE_DEFAULT = 'both';
export const VILLARCEAU_MODES = Object.freeze(['both', 'section', 'torus', 'families']);
export const VILLARCEAU_AXES = Object.freeze(['x', 'y', 'z']);
export const VILLARCEAU_VERTEX_SIZE_DEFAULT = 0.09;
export const VILLARCEAU_VERTEX_SIZE_MIN = 0.01;
export const VILLARCEAU_VERTEX_SIZE_MAX = 1;
export const VILLARCEAU_LABEL_LIFT_DEFAULT = 0.15;
export const VILLARCEAU_PLANE_SCALE_DEFAULT = 1.4;
export const VILLARCEAU_PLANE_SCALE_MIN = 0.2;
export const VILLARCEAU_PLANE_SCALE_MAX = 3;
export const VILLARCEAU_COLORS = Object.freeze([
  '#38bdf8', '#f59e0b', '#22c55e', '#e11d48', '#7c3aed', '#64748b', '#222222', '#0ea5e9', '#d97706',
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
const unit3 = (a) => mul3(a, 1 / norm3(a));

/** 局部坐标 (x,y,z) 依轴映射到世界坐标；中心为 center */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/** 绕 z 轴旋转 φ */
function rotZ(phi, p) {
  const c = Math.cos(phi), s = Math.sin(phi);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
}

/** 管截面半径 c = √(R²−r²) */
export function villarceauC(R, r) {
  return Math.sqrt(R * R - r * r);
}

/** 斜截倾角 α = arcsin(r/R)，两主圆交角 ψ = 2α */
export function villarceauAlpha(R, r) {
  return Math.asin(r / R);
}

export function villarceauCrossAngle(R, r) {
  return 2 * Math.asin(r / R);
}

/** 族 σ∈{+1,−1} 的圆心 C_σ = (σ r, 0, 0)（局部） */
export function villarceauCenter(sigma, R, r) {
  return [sigma * r, 0, 0];
}

/** 双切平面单位法向 n = Rot_z(φ)(0, r, −c)/R（平面过环面中心） */
export function villarceauPlaneNormal(R, r, phi = 0) {
  const cc = villarceauC(R, r);
  return rotZ(phi, [0, r / R, -cc / R]);
}

/** 族 σ、参数 θ、绕 z 方位 φ 处的 Villarceau 圆点（局部坐标） */
export function villarceauPoint(sigma, R, r, theta, phi = 0) {
  const cc = villarceauC(R, r);
  return rotZ(phi, [sigma * r + R * Math.cos(theta), cc * Math.sin(theta), r * Math.sin(theta)]);
}

/** 双切点（两主圆交点、与环面相切点）P± = Rot_z(φ)(0, ±c²/R, ±rc/R) */
export function villarceauTangencyPoints(R, r, phi = 0) {
  const cc = villarceauC(R, r);
  return [1, -1].map((sg) => rotZ(phi, [0, sg * cc * cc / R, sg * r * cc / R]));
}

/** 环面单位法向（ρ = √(x²+y²) > 0 因 R > r）：((ρ−R)x/ρ, (ρ−R)y/ρ, z)/r */
export function villarceauTorusNormal(R, r, p) {
  const rho = Math.hypot(p[0], p[1]);
  return [((rho - R) * p[0] / rho) / r, ((rho - R) * p[1] / rho) / r, p[2] / r];
}

/** 环面隐式残差 |(x²+y²+z²+R²−r²)² − 4R²(x²+y²)| / R⁴ */
export function villarceauImplicitResidual(R, r, p) {
  const rho2 = p[0] * p[0] + p[1] * p[1];
  const W = rho2 + p[2] * p[2] + R * R - r * r;
  return Math.abs(W * W - 4 * R * R * rho2) / Math.pow(R, 4);
}

/** 环面标准式残差 |(√(x²+y²) − R)² + z² − r²| / r² */
export function villarceauTorusResidual(R, r, p) {
  const rho = Math.hypot(p[0], p[1]);
  return Math.abs(Math.pow(rho - R, 2) + p[2] * p[2] - r * r) / (r * r);
}

/** 双切平面归属残差 |n·P| */
export function villarceauPlaneResidual(R, r, phi, p) {
  return Math.abs(dot3(villarceauPlaneNormal(R, r, phi), p));
}

/** 圆周半径残差 ||P − C_σ| − R| */
export function villarceauRadiusResidual(sigma, R, r, theta, phi = 0) {
  const p = villarceauPoint(sigma, R, r, theta, phi);
  const c = rotZ(phi, villarceauCenter(sigma, R, r));
  return Math.abs(norm3(sub3(p, c)) - R);
}

/** 中心差分独立复算一/二/三阶导、Frenet 曲率与挠率（平面圆 ⇒ κ=1/R、τ=0） */
export function villarceauCurvatureFD(sigma, R, r, theta, h = VILLARCEAU_DIFF_H) {
  const Pm2 = villarceauPoint(sigma, R, r, theta - 2 * h);
  const Pm1 = villarceauPoint(sigma, R, r, theta - h);
  const P0 = villarceauPoint(sigma, R, r, theta);
  const Pp1 = villarceauPoint(sigma, R, r, theta + h);
  const Pp2 = villarceauPoint(sigma, R, r, theta + 2 * h);
  const dP = mul3(sub3(Pp1, Pm1), 1 / (2 * h));
  const d2P = mul3(add3(sub3(Pp1, mul3(P0, 2)), Pm1), 1 / (h * h));
  const d3P = mul3(add3(sub3(Pp2, mul3(Pp1, 2)), sub3(mul3(Pm1, 2), Pm2)), 1 / (2 * h * h * h));
  const cr = cross3(dP, d2P);
  const crNorm = norm3(cr);
  return {
    dP, d2P, d3P, speed: norm3(dP), T: unit3(dP), B: unit3(cr), N: unit3(cross3(unit3(cr), unit3(dP))),
    kappa: crNorm / Math.pow(norm3(dP), 3),
    tau: dot3(cr, d3P) / (crNorm * crNorm),
  };
}

/** 解析一/二/三阶导与 Frenet 标架（平面圆：κ=1/R、τ=0、B=±n） */
export function villarceauFrame(sigma, R, r, theta, phi = 0) {
  const cc = villarceauC(R, r);
  const s = Math.sin(theta), c = Math.cos(theta);
  const dP = rotZ(phi, [-R * s, cc * c, r * c]);
  const d2P = rotZ(phi, [-R * c, -cc * s, -r * s]);
  const d3P = rotZ(phi, [R * s, -cc * c, -r * c]);
  const speed = R;
  const T = unit3(dP);
  const N = unit3(d2P);
  const B = unit3(cross3(dP, d2P));
  return { dP, d2P, d3P, speed, T, N, B, kappa: 1 / R, tau: 0 };
}

/** 高密折线周长（独立核对 2πR） */
export function villarceauPolylineLength(sigma, R, r, steps = VILLARCEAU_QUAD_STEPS, phi = 0) {
  const h = TAU / steps;
  let prev = villarceauPoint(sigma, R, r, 0, phi), sum = 0;
  for (let i = 1; i <= steps; i++) {
    const cur = villarceauPoint(sigma, R, r, i * h, phi);
    sum += norm3(sub3(cur, prev));
    prev = cur;
  }
  return sum;
}

/** 环面点 (u,v) 在族 σ 上对应的圆参数 θ 与绕 z 方位 φ */
export function villarceauFoliation(sigma, R, r, u, v) {
  const theta = sigma > 0 ? v : Math.PI - v;
  const beta = Math.atan2(villarceauC(R, r) * Math.sin(theta), sigma * r + R * Math.cos(theta));
  return { theta, phi: u - beta };
}

/** 几何参数解与逐项原子守恒校验 */
export function villarceauGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !VILLARCEAU_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? VILLARCEAU_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !VILLARCEAU_MODES.includes(mode)) {
    return { ok: false, error: 'mode 需为 both/section/torus/families' };
  }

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
  const rngR = readRange('R', VILLARCEAU_R_DEFAULT, VILLARCEAU_R_MIN, VILLARCEAU_R_MAX);
  if (!rngR.ok) return rngR;
  const rngr = readRange('r', VILLARCEAU_r_DEFAULT, VILLARCEAU_r_MIN, VILLARCEAU_r_MAX);
  if (!rngr.ok) return rngr;
  if (!(rngr.val < rngR.val)) return { ok: false, error: '小半径 r 需严格小于大半径 R（环面无自交）' };
  const rngPhi = readRange('phi', 0, 0, TAU);
  if (!rngPhi.ok) return rngPhi;
  const intSteps = intParam('steps', VILLARCEAU_STEPS_DEFAULT, VILLARCEAU_STEPS_MIN, VILLARCEAU_STEPS_MAX);
  if (!intSteps.ok) return intSteps;
  const intFam = intParam('circlesPerFamily', VILLARCEAU_FAMILY_COUNT_DEFAULT, VILLARCEAU_FAMILY_COUNT_MIN, VILLARCEAU_FAMILY_COUNT_MAX);
  if (!intFam.ok) return intFam;
  const intFamSegs = intParam('familySegments', VILLARCEAU_FAMILY_SEGS_DEFAULT, VILLARCEAU_FAMILY_SEGS_MIN, VILLARCEAU_FAMILY_SEGS_MAX);
  if (!intFamSegs.ok) return intFamSegs;
  const intMer = intParam('meridians', VILLARCEAU_MERIDIANS_DEFAULT, VILLARCEAU_MERIDIANS_MIN, VILLARCEAU_MERIDIANS_MAX);
  if (!intMer.ok) return intMer;
  const intPar = intParam('parallels', VILLARCEAU_PARALLELS_DEFAULT, VILLARCEAU_PARALLELS_MIN, VILLARCEAU_PARALLELS_MAX);
  if (!intPar.ok) return intPar;

  const R = rngR.val, r = rngr.val, phi = rngPhi.val;
  const cc = villarceauC(R, r);
  const alpha = villarceauAlpha(R, r);
  const crossAngle = villarceauCrossAngle(R, r);
  const n = villarceauPlaneNormal(R, r, phi);

  // 逐点校验：环面归属（四次隐式与标准式）、双切平面归属、圆周半径、
  // 解析一/二/三阶导与 Frenet 标架及 κ/τ 同中心差分独立复算
  let implicitErr = 0, torusErr = 0, planeErr = 0, radiusErr = 0;
  let derivErr = 0, speedErr = 0, frenetErr = 0, curvErr = 0, torsionErr = 0;
  for (const sigma of [1, -1]) {
    for (let i = 0; i < VILLARCEAU_CHECK_N; i++) {
      const theta = (i + 0.5) * TAU / VILLARCEAU_CHECK_N;
      const p = villarceauPoint(sigma, R, r, theta, phi);
      const fr = villarceauFrame(sigma, R, r, theta, phi);
      const fd = villarceauCurvatureFD(sigma, R, r, theta);
      implicitErr = Math.max(implicitErr, villarceauImplicitResidual(R, r, p));
      torusErr = Math.max(torusErr, villarceauTorusResidual(R, r, p));
      planeErr = Math.max(planeErr, villarceauPlaneResidual(R, r, phi, p));
      radiusErr = Math.max(radiusErr, villarceauRadiusResidual(sigma, R, r, theta, phi));
      derivErr = Math.max(derivErr,
        norm3(sub3(fr.dP, rotZ(phi, fd.dP))) / Math.max(1, R),
        norm3(sub3(fr.d2P, rotZ(phi, fd.d2P))) / Math.max(1, R),
        norm3(sub3(fr.d3P, rotZ(phi, fd.d3P))) / Math.max(1, R));
      speedErr = Math.max(speedErr, Math.abs(fr.speed - fd.speed) / fr.speed);
      frenetErr = Math.max(frenetErr,
        Math.abs(norm3(fr.T) - 1), Math.abs(norm3(fr.N) - 1), Math.abs(norm3(fr.B) - 1),
        Math.abs(dot3(fr.T, fr.N)), Math.abs(dot3(fr.T, fr.B)), Math.abs(dot3(fr.N, fr.B)),
        norm3(sub3(fr.B, cross3(fr.T, fr.N))),
        norm3(sub3(fr.T, rotZ(phi, fd.T))),
        norm3(sub3(fr.N, rotZ(phi, fd.N))),
        norm3(sub3(fr.B, rotZ(phi, fd.B))));
      curvErr = Math.max(curvErr, Math.abs(fr.kappa - fd.kappa) / fr.kappa);
      torsionErr = Math.max(torsionErr, Math.abs(fr.tau - fd.tau));
    }
  }

  // 双切点：归属两圆、环面法向 ∥ 双切平面法向、两圆切向夹角 ψ = 2 arcsin(r/R)
  const [Tpos, Tneg] = villarceauTangencyPoints(R, r, phi);
  let tangentErr = 0, crossAngleErr = 0;
  for (const T of [Tpos, Tneg]) {
    tangentErr = Math.max(tangentErr,
      villarceauImplicitResidual(R, r, T), villarceauTorusResidual(R, r, T),
      villarceauPlaneResidual(R, r, phi, T),
      norm3(cross3(unit3(villarceauTorusNormal(R, r, T)), n)));
  }
  {
    const cosThetaP = -r / R, cosThetaM = r / R;
    const sinTheta = cc / R;
    const tP = unit3(rotZ(phi, [-R * sinTheta, cc * cosThetaP, r * cosThetaP]));
    const tM = unit3(rotZ(phi, [-R * sinTheta, cc * cosThetaM, r * cosThetaM]));
    const measured = Math.acos(Math.min(1, Math.max(-1, dot3(tP, tM))));
    crossAngleErr = Math.abs(measured - crossAngle);
  }

  // 两族叶状结构：每个环面点 (u,v) 恰过两族各一个圆
  let foliationErr = 0;
  for (let i = 0; i < VILLARCEAU_CHECK_N; i++) {
    const u = (i + 0.37) * TAU / VILLARCEAU_CHECK_N;
    const v = (i + 0.61) * TAU / VILLARCEAU_CHECK_N;
    const rho = R + r * Math.cos(v);
    const torusP = [rho * Math.cos(u), rho * Math.sin(u), r * Math.sin(v)];
    for (const sigma of [1, -1]) {
      const f = villarceauFoliation(sigma, R, r, u, v);
      const onCircle = villarceauPoint(sigma, R, r, f.theta, f.phi);
      foliationErr = Math.max(foliationErr, norm3(sub3(onCircle, torusP)) / R);
    }
  }

  // 高密折线周长独立核对 2πR
  const circumference = TAU * R;
  const polyLo = villarceauPolylineLength(1, R, r, VILLARCEAU_QUAD_STEPS, phi);
  const polyHi = villarceauPolylineLength(-1, R, r, VILLARCEAU_QUAD_STEPS * 2, phi);
  const circumErr = Math.max(
    Math.abs(polyLo - circumference) / circumference,
    Math.abs(polyHi - circumference) / circumference,
  );

  const checks = {
    implicitErr, torusErr, planeErr, radiusErr, derivErr, speedErr, frenetErr,
    curvErr, torsionErr, tangentErr, crossAngleErr, foliationErr, circumErr,
  };
  const limits = {
    derivErr: VILLARCEAU_FD_TOL, speedErr: 1e-5, frenetErr: VILLARCEAU_FD_TOL,
    curvErr: VILLARCEAU_FD_TOL, torsionErr: VILLARCEAU_FD_TOL,
    crossAngleErr: 1e-6, circumErr: VILLARCEAU_CIRCUM_TOL,
  };
  for (const [key, val] of Object.entries(checks)) {
    const limit = limits[key] !== undefined ? limits[key] : VILLARCEAU_GEOM_TOL;
    if (!Number.isFinite(val) || val > limit) return { ok: false, error: `守恒校验失败：${key}=${val} 超出容差` };
  }

  return {
    ok: true, R, r, c: cc, alpha, crossAngle, phi, axis, center, mode,
    steps: intSteps.val, circlesPerFamily: intFam.val, familySegments: intFamSegs.val,
    meridians: intMer.val, parallels: intPar.val,
    circumference, polyLo, polyHi, checks,
  };
}

/** 完整命令解：参数校验 + 守恒原子校验 + 图元生成（只读 cmd/state） */
export function resolveVillarceau3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'circlePosColor', 'circleNegColor', 'planeColor', 'torusColor', 'familyPosColor',
    'familyNegColor', 'axisColor', 'pointColor', 'labelColor', 'centerColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = villarceauGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? VILLARCEAU_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < VILLARCEAU_VERTEX_SIZE_MIN || vertexSize > VILLARCEAU_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${VILLARCEAU_VERTEX_SIZE_MIN}~${VILLARCEAU_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? VILLARCEAU_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const planeScale = cmd0.planeScale === undefined ? VILLARCEAU_PLANE_SCALE_DEFAULT : num(cmd0.planeScale);
  if (planeScale === null || planeScale < VILLARCEAU_PLANE_SCALE_MIN || planeScale > VILLARCEAU_PLANE_SCALE_MAX) {
    return { ok: false, error: `planeScale 需为 ${VILLARCEAU_PLANE_SCALE_MIN}~${VILLARCEAU_PLANE_SCALE_MAX}` };
  }

  const modeDefaults = {
    asPrimary: geo.mode === 'both' || geo.mode === 'section',
    asPlane: geo.mode === 'both' || geo.mode === 'section',
    asTorus: geo.mode === 'both' || geo.mode === 'torus',
    asFamilies: geo.mode === 'both' || geo.mode === 'families',
    asAxis: geo.mode === 'both' || geo.mode === 'torus',
    asPoints: geo.mode === 'both' || geo.mode === 'section',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'villarceau3d' : cmd0.id;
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

  const pal = VILLARCEAU_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const circlePosColor = color(cmd0.circlePosColor !== undefined ? cmd0.circlePosColor : colors[0], pal[0]);
  const circleNegColor = color(cmd0.circleNegColor !== undefined ? cmd0.circleNegColor : colors[1], pal[1]);
  const torusColor = color(cmd0.torusColor !== undefined ? cmd0.torusColor : colors[2], pal[2]);
  const planeColor = color(cmd0.planeColor !== undefined ? cmd0.planeColor : colors[3], pal[3]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[4], pal[4]);
  const familyPosColor = color(cmd0.familyPosColor !== undefined ? cmd0.familyPosColor : colors[5], pal[5]);
  const familyNegColor = color(cmd0.familyNegColor !== undefined ? cmd0.familyNegColor : colors[8], pal[8]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[6], pal[6]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[7], DEFAULT_LABEL_COLOR);
  const centerColor = color(cmd0.centerColor !== undefined ? cmd0.centerColor : colors[8], pal[8]);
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
  const { R, r, c: cc, alpha, crossAngle, phi, axis, center, steps, circlesPerFamily, familySegments, meridians, parallels } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const wPt = (p) => r4Vec(W(p[0], p[1], p[2]));
  const circlePt = (sigma, theta, ang = phi) => wPt(villarceauPoint(sigma, R, r, theta, ang));
  const torusPt = (u, v) => {
    const rho = R + r * Math.cos(v);
    return wPt([rho * Math.cos(u), rho * Math.sin(u), r * Math.sin(v)]);
  };
  // 双切平面内正交基：e1 = Rot_z(phi)(0, c, r)/R（沿两圆心连线方向）、e2 = Rot_z(phi)(1, 0, 0)
  const e1 = rotZ(phi, [0, cc / R, r / R]);
  const e2 = rotZ(phi, [1, 0, 0]);
  const inPlane = (a, b) => wPt([a * e1[0] + b * e2[0], a * e1[1] + b * e2[1], a * e1[2] + b * e2[2]]);
  const L = R * planeScale;

  // 两条主 Villarceau 圆（同处双切平面，半径 R，圆心 (±r,0,0) 旋转 phi）
  if (flags.asPrimary) {
    const h = TAU / steps;
    for (const sigma of [1, -1]) {
      const col = sigma > 0 ? circlePosColor : circleNegColor;
      for (let i = 0; i < steps; i++) {
        items.push(mkLine(nextId(`${stem}_p${sigma > 0 ? 'p' : 'm'}_${i}`.slice(0, 64)),
          circlePt(sigma, i * h), circlePt(sigma, (i + 1) * h), col));
      }
    }
  }

  // 双切平面片（边框 + 网格）与两圆心连线、倾角示意
  if (flags.asPlane) {
    const corners = [inPlane(-L, -L), inPlane(-L, L), inPlane(L, L), inPlane(L, -L)];
    for (let i = 0; i < 4; i++) {
      items.push(mkLine(nextId(`${stem}_pl_e${i}`.slice(0, 64)), corners[i], corners[(i + 1) % 4], planeColor));
    }
    for (const k of [-0.5, 0, 0.5]) {
      items.push(mkLine(nextId(`${stem}_pl_a${k}`.slice(0, 64)), inPlane(k * L, -L), inPlane(k * L, L), planeColor));
      items.push(mkLine(nextId(`${stem}_pl_b${k}`.slice(0, 64)), inPlane(-L, k * L), inPlane(L, k * L), planeColor));
    }
    const cPos = wPt(rotZ(phi, [r, 0, 0])), cNeg = wPt(rotZ(phi, [-r, 0, 0]));
    items.push(mkLine(nextId(`${stem}_pl_cc`.slice(0, 64)), cPos, cNeg, planeColor));
  }

  // 参考环面经纬网（管向角 v 的经圈与环向角 u 的纬圈）
  if (flags.asTorus) {
    for (let m = 0; m < meridians; m++) {
      const u = TAU * m / meridians + phi;
      for (let j = 0; j < VILLARCEAU_MERIDIAN_SEGS; j++) {
        const vA = TAU * j / VILLARCEAU_MERIDIAN_SEGS, vB = TAU * (j + 1) / VILLARCEAU_MERIDIAN_SEGS;
        items.push(mkLine(nextId(`${stem}_tm_${m}_${j}`.slice(0, 64)), torusPt(u, vA), torusPt(u, vB), torusColor));
      }
    }
    for (let l = 0; l < parallels; l++) {
      const v = TAU * l / parallels;
      for (let j = 0; j < VILLARCEAU_PARALLEL_SEGS; j++) {
        const uA = TAU * j / VILLARCEAU_PARALLEL_SEGS + phi;
        const uB = TAU * (j + 1) / VILLARCEAU_PARALLEL_SEGS + phi;
        items.push(mkLine(nextId(`${stem}_tp_${l}_${j}`.slice(0, 64)), torusPt(uA, v), torusPt(uB, v), torusColor));
      }
    }
  }

  // 两族代表圆（每族 circlesPerFamily 个，等分方位角，展示环面双叶状结构）
  if (flags.asFamilies) {
    const h = TAU / familySegments;
    for (const sigma of [1, -1]) {
      const col = sigma > 0 ? familyPosColor : familyNegColor;
      for (let k = 0; k < circlesPerFamily; k++) {
        const ang = phi + TAU * k / circlesPerFamily;
        for (let i = 0; i < familySegments; i++) {
          items.push(mkLine(nextId(`${stem}_f${sigma > 0 ? 'p' : 'm'}_${k}_${i}`.slice(0, 64)),
            circlePt(sigma, i * h, ang), circlePt(sigma, (i + 1) * h, ang), col));
        }
      }
    }
  }

  // 环面轴、管心圆与两切点半径示意
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax_z`.slice(0, 64)), wPt([0, 0, -(R + r)]), wPt([0, 0, R + r]), axisColor));
    for (let j = 0; j < VILLARCEAU_CENTER_SEGS; j++) {
      const a = TAU * j / VILLARCEAU_CENTER_SEGS + phi, b = TAU * (j + 1) / VILLARCEAU_CENTER_SEGS + phi;
      items.push(mkLine(nextId(`${stem}_core_${j}`.slice(0, 64)),
        wPt([R * Math.cos(a), R * Math.sin(a), 0]), wPt([R * Math.cos(b), R * Math.sin(b), 0]), axisColor));
    }
    for (const T of villarceauTangencyPoints(R, r, phi)) {
      items.push(mkLine(nextId(`${stem}_rad_${T[1] > 0 ? 'p' : 'm'}`.slice(0, 64)), wPt([0, 0, 0]), wPt(T), axisColor));
    }
  }

  const [Tpos, Tneg] = villarceauTangencyPoints(R, r, phi);
  const Cpos = wPt(rotZ(phi, [r, 0, 0])), Cneg = wPt(rotZ(phi, [-r, 0, 0]));
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_Cp`.slice(0, 64)), Cpos, centerColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_Cm`.slice(0, 64)), Cneg, centerColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_Tp`.slice(0, 64)), wPt(Tpos), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_Tm`.slice(0, 64)), wPt(Tneg), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), wPt([0, 0, 0]), centerColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_S`.slice(0, 64)), circlePt(1, 0), pointColor, vertexSize));
  }

  const lift = (q0, n) => {
    const z = q0.slice();
    z[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
    return r4Vec(z);
  };
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lCp`.slice(0, 64)), `Villarceau 主圆 C₊：圆心 (+r,0,0) 旋转 φ=${r4(phi)}，半径 R=${r4(R)}、κ=1/R=${r4(1 / R)}、τ=0`, lift(Cpos, 1)));
    items.push(mkLabel(nextId(`${stem}_lCm`.slice(0, 64)), `Villarceau 主圆 C₋：圆心 (−r,0,0)，两圆心距 2r=${r4(2 * r)}，交角 ψ=2α=${r4(crossAngle)}`, lift(Cneg, 1)));
    items.push(mkLabel(nextId(`${stem}_lT`.slice(0, 64)), `双切点 T±=(0, ±c²/R, ±rc/R)：双切平面与环面相切，环面法向 ∥ 平面法向`, lift(wPt(Tpos), 1)));
  }

  if (flags.asReadouts) {
    const base = wPt([R + 1.2, R + 0.8, R + 0.6]);
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `环面 Villarceau 圆（斜截圆）：R=${r4(R)}、r=${r4(r)}、c=√(R²−r²)=${r4(cc)}、φ=${r4(phi)}、轴=${axis}；双切平面 r y = c z（旋转 φ）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rparam`), `P_σ(θ)=Rot_z(φ)(σ r+R cos θ, c sin θ, r sin θ)，σ=±1、θ∈[0,2π]；半径恒 R、周长 2πR=${r4(geo.circumference)}`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rangle`), `倾角 α=arcsin(r/R)=${r4(alpha)} rad≈${r4(alpha * 180 / Math.PI)}°；两圆交角 ψ=2α=${r4(crossAngle)} rad≈${r4(crossAngle * 180 / Math.PI)}°（R=√2 r 时正交）`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rfrenet`), `κ≡1/R=${r4(1 / R)}、τ≡0；中心差分 κ/τ 与解析值一致，双切点环面法向 ∥ 平面法向`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rfoliation`), `两族 Villarceau 圆各为环面叶状结构：θ₊=v、θ₋=π−v，φ_σ=u−atan2(c sin θ, σ r+R cos θ)，每点恰过两族各一圆`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `环面归属/平面/圆周/差分曲率/双切/交角/叶状/周长逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, R: r4(R), r: r4(r), c: r4(cc), alpha: r4(alpha), alphaDeg: r4(alpha * 180 / Math.PI),
      crossAngle: r4(crossAngle), crossAngleDeg: r4(crossAngle * 180 / Math.PI),
      phi: r4(phi), axis, center: r4Vec(center), mode: geo.mode,
      steps, circlesPerFamily, familySegments, meridians, parallels,
      circumference: r4(geo.circumference), polyLo: r4(geo.polyLo), polyHi: r4(geo.polyHi),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      circlePosColor, circleNegColor, torusColor, planeColor, axisColor,
      familyPosColor, familyNegColor, pointColor, labelColor, centerColor,
      colors, opacity: lineOpacity, vertexSize: r4(vertexSize), labelLift: r4(labelLift), planeScale: r4(planeScale),
      flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
