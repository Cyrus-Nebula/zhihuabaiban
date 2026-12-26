/**
 * 立体画板「环面链环」（toruslink3d · D119 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（环面链环 T(p,q) / torus link）：
 *   环面主圆半径 R、管半径 r（R>r 保证环面不自交）：
 *     环面参数 (θ,φ)：P(θ,φ)=((R+r cos φ)cos θ, (R+r cos φ)sin θ, r sin φ)
 *     环面隐式方程：(√(a²+b²)−R)² + w² = r²
 *   p、q 为正整数，d = gcd(p,q)。当 d = 1 时像集是一条单连通环面纽结（torusknot3d）；
 *   当 d ≥ 2 时像集分解为 d 条互不相交的闭合分支（环面链环 T(p,q)）。
 *   记 p′ = p/d、q′ = q/d（互质），第 k 条分支（k=0..d−1）取
 *     θ_k(u) = p′ u，φ_k(u) = q′ u + 2π k / p，u ∈ [0, 2π]；
 *   每条分支闭合且是环面上的 (p′,q′) 环面纽结（绕中心轴 p′ 圈、绕管截面 q′ 圈），
 *   环面片段 φ = (q′/p′)θ + 2π k / p 彼此平行，d 条分支两两不相交；
 *   任意两条分支的环绕数 |Lk| = p′ q′ = p q / d²，即
 *     T(2,2) 为 Hopf 链环（两条互扣圆环，|Lk|=1），
 *     T(2,4) / T(4,2) 为两条各 (1,2)/(2,1) 型的链环（|Lk|=2），
 *     T(3,3) 为三条两两环绕数 1 的链环，T(6,9) 为三条 |Lk|=6 的链环。
 *
 * 经典性质（原子校验核心，全部纯函数完成）：
 *   - 逐采样点落在环面上（标准式隐式残差≈0）；
 *   - 每条分支闭合 P_k(u+2π)=P_k(u)，绕轴 p′ 圈、绕管 q′ 圈（数值绕数核对）；
 *   - 解析一/二/三阶导与速度 |P′|=√(p′²ρ²+q′²r²) 同中心差分独立复算；
 *   - 解析切向 / Frenet 标架 / 曲率 κ / 挠率 τ 与中心差分一致；
 *   - d 条分支两两不相交（高密采样最小间距 > 0）；
 *   - 两两环绕数 |Lk| = p′q′（投影交叉计数独立求解，精确整数）；
 *   - 各分支弧长（Simpson 与高密折线核对）相等、总长 = d·L；
 *   - 换轴 / 平移不变性；任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：torus3d（环面线框本身）、torusknot3d（gcd(p,q)=1 的单连通环面纽结，
 * 非互质时拒绝）、villarceau3d（环面斜截圆 / 双切平面）、helix3d（圆柱螺旋线）
 * 都不同；toruslink3d 专补「非互质 T(p,q) 环面链环 / d=gcd(p,q) 条分支 /
 * Hopf 链环 T(2,2) / 两两环绕数 pq/d² / 各分支 (p/d,q/d) 型」考点。
 */

import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#0ea5e9';
const TAU = 2 * Math.PI;

/** 参数边界与默认 */
export const TORUSLINK_R_DEFAULT = 3;
export const TORUSLINK_R_MIN = 1;
export const TORUSLINK_R_MAX = 20;
export const TORUSLINK_r_DEFAULT = 1;
export const TORUSLINK_r_MIN = 0.1;
export const TORUSLINK_r_MAX = 10;
export const TORUSLINK_P_DEFAULT = 2;
export const TORUSLINK_P_MIN = 1;
export const TORUSLINK_P_MAX = 9;
export const TORUSLINK_Q_DEFAULT = 2;
export const TORUSLINK_Q_MIN = 1;
export const TORUSLINK_Q_MAX = 9;
export const TORUSLINK_SAMPLES_DEFAULT = 192;
export const TORUSLINK_SAMPLES_MIN = 24;
export const TORUSLINK_SAMPLES_MAX = 1024;
export const TORUSLINK_SLICES_DEFAULT = 20;
export const TORUSLINK_SLICES_MIN = 8;
export const TORUSLINK_SLICES_MAX = 64;
export const TORUSLINK_MINOR_DEFAULT = 10;
export const TORUSLINK_MINOR_MIN = 6;
export const TORUSLINK_MINOR_MAX = 32;
export const TORUSLINK_ARC_SIMPSON_STEPS = 256;
export const TORUSLINK_ARC_POLY_STEPS = 1024;
export const TORUSLINK_SEP_SAMPLES = 180;
export const TORUSLINK_LINK_SAMPLES = 180;
export const TORUSLINK_WINDING_STEPS = 720;
export const TORUSLINK_CHECK_N = 36;
export const TORUSLINK_DIFF_H = 5e-4;
export const TORUSLINK_GEOM_TOL = 1e-9;
export const TORUSLINK_FD_TOL = 5e-4;
export const TORUSLINK_ARC_TOL = 5e-4;
export const TORUSLINK_WINDING_TOL = 1e-6;
export const TORUSLINK_LINK_TOL = 1e-9;
export const TORUSLINK_MODE_DEFAULT = 'both';
export const TORUSLINK_MODES = Object.freeze(['both', 'link', 'torus']);
export const TORUSLINK_AXES = Object.freeze(['x', 'y', 'z']);
export const TORUSLINK_VERTEX_SIZE_DEFAULT = 0.09;
export const TORUSLINK_VERTEX_SIZE_MIN = 0.01;
export const TORUSLINK_VERTEX_SIZE_MAX = 1;
export const TORUSLINK_LABEL_LIFT_DEFAULT = 0.15;
export const TORUSLINK_COLORS = Object.freeze([
  '#16a34a', '#7c3aed', '#0ea5e9', '#d97706', '#e11d48', '#f59e0b', '#64748b', '#222222', '#38bdf8',
]);
export const TORUSLINK_TORUS_COLOR = '#94a3b8';
export const TORUSLINK_AXIS_COLOR = '#475569';
export const TORUSLINK_CORE_COLOR = '#f59e0b';
export const TORUSLINK_POINT_COLOR = '#222222';
export const TORUSLINK_LABEL_COLOR = '#0ea5e9';
/** 投影方向候选（交叉计数法的通用投影方向，避开坐标轴与环面对称面） */
export const TORUSLINK_PROJECTIONS = Object.freeze([
  Object.freeze([0.31, 0.47, 0.83]),
  Object.freeze([0.19, 0.73, 0.65]),
  Object.freeze([0.59, 0.23, 0.77]),
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);
const unit3 = (a) => { const L = norm3(a); return [a[0] / L, a[1] / L, a[2] / L]; };

/** 局部坐标 (x,y,z) 依轴映射到世界坐标；中心为 center */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/** 最大公约数（链环分支数 d = gcd(p,q)） */
export function torusLinkGcd(a, b) {
  let x = Math.abs(a), y = Math.abs(b);
  while (y) { const t = x % y; x = y; y = t; }
  return x;
}

/** 链环分解：d=gcd(p,q)、每分支型 (p′,q′)=(p/d,q/d)、两两环绕数 p′q′ */
export function torusLinkDecompose(p, q) {
  const d = torusLinkGcd(p, q);
  const p2 = p / d, q2 = q / d;
  return { d, p2, q2, linking: p2 * q2, offsets: Array.from({ length: d }, (_, k) => TAU * k / p) };
}

/** 第 k 条分支的管向初始偏置 φ₀ = 2πk/p */
export function torusLinkPhiOffset(p, k) {
  return TAU * k / p;
}

/** 环面点 P(θ,φ) 局部坐标 */
export function torusLinkSurfacePoint(R, r, theta, phi) {
  const rho = R + r * Math.cos(phi);
  return [rho * Math.cos(theta), rho * Math.sin(theta), r * Math.sin(phi)];
}

/** 第 k 条分支（k=0..d−1）在参数 u 处的点（局部坐标） */
export function torusLinkPoint(R, r, p, q, k, u) {
  const d = torusLinkGcd(p, q);
  const p2 = p / d, q2 = q / d;
  const th = p2 * u, ph = q2 * u + TAU * k / p;
  return torusLinkSurfacePoint(R, r, th, ph);
}

/**
 * 第 k 条分支在参数 u 处的解析一/二/三阶导、切向/法向/副法向、κ、τ。
 * 记 ρ=R+r cos φ、θ=p′u、φ=q′u+2πk/p（θ′=p′、φ′=q′）：
 *   P(u) = ρ e_r(θ) + r sin φ ẑ
 *   P′ = ρ′ e_r + ρθ′ e_θ + z′ ẑ，speed = √(p′²ρ²+q′²r²)
 *   P″ = (ρ″−ρθ′²) e_r + 2ρ′θ′ e_θ + z″ ẑ
 *   P‴ = (ρ‴−3ρ′θ′²) e_r + (3ρ″θ′−ρθ′³) e_θ + z‴ ẑ
 */
export function torusLinkFrame(R, r, p, q, k, u) {
  const d = torusLinkGcd(p, q);
  const p2 = p / d, q2 = q / d;
  const th = p2 * u, ph = q2 * u + TAU * k / p;
  const cph = Math.cos(ph), sph = Math.sin(ph);
  const cth = Math.cos(th), sth = Math.sin(th);
  const rho = R + r * cph;
  const rho1 = -r * q2 * sph, rho2 = -r * q2 * q2 * cph, rho3 = r * q2 * q2 * q2 * sph;
  const z = r * sph, z1 = r * q2 * cph, z2 = -r * q2 * q2 * sph, z3 = -r * q2 * q2 * q2 * cph;
  const er = [cth, sth, 0], eth = [-sth, cth, 0];
  const P = [rho * er[0], rho * er[1], z];
  const dP = [rho1 * er[0] + rho * p2 * eth[0], rho1 * er[1] + rho * p2 * eth[1], z1];
  const a2 = rho2 - rho * p2 * p2, b2 = 2 * rho1 * p2;
  const d2P = [a2 * er[0] + b2 * eth[0], a2 * er[1] + b2 * eth[1], z2];
  const a3 = rho3 - 3 * rho1 * p2 * p2, b3 = 3 * rho2 * p2 - rho * p2 * p2 * p2;
  const d3P = [a3 * er[0] + b3 * eth[0], a3 * er[1] + b3 * eth[1], z3];
  const speed = Math.sqrt(p2 * p2 * rho * rho + q2 * q2 * r * r);
  const cr = cross3(dP, d2P);
  const crN = norm3(cr);
  const T = unit3(dP);
  const B = unit3(cr);
  const N = cross3(B, T);
  return {
    P, dP, d2P, d3P, speed, rho, theta: th, phi: ph,
    T, N, B,
    kappa: crN / (speed * speed * speed),
    tau: dot3(cr, d3P) / (crN * crN),
  };
}

/** 中心差分独立复算一/二/三阶导与 Frenet 曲率、挠率（步长随缠绕频率缩放） */
export function torusLinkCurvatureFD(R, r, p, q, k, u, h0 = TORUSLINK_DIFF_H) {
  const d = torusLinkGcd(p, q);
  const freq = Math.max(1, p / d, q / d);
  const h = h0 / freq;
  const Pm2 = torusLinkPoint(R, r, p, q, k, u - 2 * h);
  const Pm1 = torusLinkPoint(R, r, p, q, k, u - h);
  const P0 = torusLinkPoint(R, r, p, q, k, u);
  const Pp1 = torusLinkPoint(R, r, p, q, k, u + h);
  const Pp2 = torusLinkPoint(R, r, p, q, k, u + 2 * h);
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const dP = mul(sub3(Pp1, Pm1), 1 / (2 * h));
  const d2P = mul(add(sub3(Pp1, mul(P0, 2)), Pm1), 1 / (h * h));
  const d3P = mul(add(sub3(Pp2, mul(Pp1, 2)), sub3(mul(Pm1, 2), Pm2)), 1 / (2 * h * h * h));
  const cr = cross3(dP, d2P);
  const crN = norm3(cr);
  const spd = norm3(dP);
  return {
    dP, d2P, d3P, speed: spd,
    T: unit3(dP), B: unit3(cr), N: unit3(cross3(unit3(cr), unit3(dP))),
    kappa: crN / (spd * spd * spd),
    tau: dot3(cr, d3P) / (crN * crN),
  };
}

/** 环面标准式隐式残差 |(√(a²+b²)−R)² + w² − r²| / r² */
export function torusLinkSurfaceResidual(R, r, P) {
  const rho = Math.hypot(P[0], P[1]);
  return Math.abs(Math.pow(rho - R, 2) + P[2] * P[2] - r * r) / (r * r);
}

/**
 * 数值绕数（仅由点列反算）：θ=atan2(y,x)、φ=atan2(z, ρ−R) 的累计转角 / 2π。
 * 期望 θ 绕数 = p′、φ 绕数 = q′。
 */
export function torusLinkWinding(R, r, p, q, k, steps = TORUSLINK_WINDING_STEPS) {
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  let prevTh = null, prevPh = null, accTh = 0, accPh = 0;
  for (let i = 0; i <= steps; i++) {
    const P = torusLinkPoint(R, r, p, q, k, TAU * i / steps);
    const th = Math.atan2(P[1], P[0]);
    const ph = Math.atan2(P[2], Math.hypot(P[0], P[1]) - R);
    if (i > 0) {
      accTh += wrap(th - prevTh);
      accPh += wrap(ph - prevPh);
    }
    prevTh = th; prevPh = ph;
  }
  return { thetaTurns: accTh / TAU, phiTurns: accPh / TAU };
}

/** 分支弧长：复合 Simpson */
export function torusLinkArcLengthSimpson(R, r, p, q, k = 0, steps = TORUSLINK_ARC_SIMPSON_STEPS) {
  const f = (u) => torusLinkFrame(R, r, p, q, k, u).speed;
  const h = TAU / steps;
  let s = f(0) + f(TAU);
  for (let i = 1; i < steps; i++) s += (i % 2 ? 4 : 2) * f(i * h);
  return s * h / 3;
}

/** 分支弧长：高密折线独立核对 */
export function torusLinkPolylineLength(R, r, p, q, k = 0, steps = TORUSLINK_ARC_POLY_STEPS) {
  let prev = torusLinkPoint(R, r, p, q, k, 0), sum = 0;
  for (let i = 1; i <= steps; i++) {
    const cur = torusLinkPoint(R, r, p, q, k, TAU * i / steps);
    sum += norm3(sub3(cur, prev));
    prev = cur;
  }
  return sum;
}

/** 两条分支的采样最小间距（证明两两不相交 > 0） */
export function torusLinkMinSeparation(R, r, p, q, k1, k2, n = TORUSLINK_SEP_SAMPLES) {
  const A = [], B = [];
  for (let i = 0; i < n; i++) {
    A.push(torusLinkPoint(R, r, p, q, k1, TAU * i / n));
    B.push(torusLinkPoint(R, r, p, q, k2, TAU * i / n));
  }
  let m = Infinity;
  for (let i = 0; i < n; i++) {
    const a = A[i];
    for (let j = 0; j < n; j++) {
      const b = B[j];
      const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < m) m = d2;
    }
  }
  return Math.sqrt(m);
}

/** 投影平面正交基（e1×e2 = d̂） */
function projectionBasis(dir) {
  const dn = unit3(dir);
  let e1 = cross3([0, 0, 1], dn);
  if (norm3(e1) < 1e-6) e1 = cross3([1, 0, 0], dn);
  e1 = unit3(e1);
  const e2 = cross3(dn, e1);
  return { dn, e1, e2 };
}

/** 给定投影方向做两分支的投影交叉计数（有向交叉和 / 2；可能返回半整数表示退化） */
function crossingCountAlong(R, r, p, q, k1, k2, n, dir) {
  const { dn, e1, e2 } = projectionBasis(dir);
  const A = [], B = [], PA = [], PB = [];
  for (let i = 0; i <= n; i++) {
    const u = (i + 0.137) * TAU / n;
    const a = torusLinkPoint(R, r, p, q, k1, u);
    const b = torusLinkPoint(R, r, p, q, k2, u + 0.271);
    A.push(a); B.push(b);
    PA.push([dot3(a, e1), dot3(a, e2)]);
    PB.push([dot3(b, e1), dot3(b, e2)]);
  }
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const px = PA[i][0], py = PA[i][1];
    const rx = PA[i + 1][0] - px, ry = PA[i + 1][1] - py;
    for (let j = 0; j < n; j++) {
      const qx = PB[j][0], qy = PB[j][1];
      const sx = PB[j + 1][0] - qx, sy = PB[j + 1][1] - qy;
      const denom = rx * sy - ry * sx;
      if (Math.abs(denom) < 1e-14) continue;
      const qpx = qx - px, qpy = qy - py;
      const t = (qpx * sy - qpy * sx) / denom;
      const w = (qpx * ry - qpy * rx) / denom;
      if (t <= 0 || t >= 1 || w <= 0 || w >= 1) continue;
      const hA = dot3(dn, [A[i][0] + t * (A[i + 1][0] - A[i][0]), A[i][1] + t * (A[i + 1][1] - A[i][1]), A[i][2] + t * (A[i + 1][2] - A[i][2])]);
      const hB = dot3(dn, [B[j][0] + w * (B[j + 1][0] - B[j][0]), B[j][1] + w * (B[j + 1][1] - B[j][1]), B[j][2] + w * (B[j + 1][2] - B[j][2])]);
      if (Math.abs(hA - hB) < 1e-9) continue;
      sum += (hA > hB ? 1 : -1) * (denom > 0 ? 1 : -1);
    }
  }
  return sum / 2;
}

/**
 * 两分支的环绕数（投影交叉计数法，精确整数，带投影方向回退）：
 * Lk(C_k1, C_k2) = ½ Σ ε（有向交叉），期望 |Lk| = p′q′。符号取决于取向约定。
 * 若所有候选投影方向都退化（半整数）返回 NaN。
 */
export function torusLinkLinking(R, r, p, q, k1, k2, n = TORUSLINK_LINK_SAMPLES) {
  for (const dir of TORUSLINK_PROJECTIONS) {
    const val = crossingCountAlong(R, r, p, q, k1, k2, n, dir);
    if (Number.isInteger(val)) return val;
  }
  return NaN;
}

/** 几何参数解与逐项原子守恒校验 */
export function torusLinkGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !TORUSLINK_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? TORUSLINK_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !TORUSLINK_MODES.includes(mode)) {
    return { ok: false, error: 'mode 需为 both/link/torus' };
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

  const rngR = readRange('R', TORUSLINK_R_DEFAULT, TORUSLINK_R_MIN, TORUSLINK_R_MAX);
  if (!rngR.ok) return rngR;
  const rngr = readRange('r', TORUSLINK_r_DEFAULT, TORUSLINK_r_MIN, TORUSLINK_r_MAX);
  if (!rngr.ok) return rngr;
  const R = rngR.val, r = rngr.val;
  if (!(r < R)) return { ok: false, error: '须满足 R>r（环面不自交）' };

  const intP = intParam('p', TORUSLINK_P_DEFAULT, TORUSLINK_P_MIN, TORUSLINK_P_MAX);
  if (!intP.ok) return intP;
  const intQ = intParam('q', TORUSLINK_Q_DEFAULT, TORUSLINK_Q_MIN, TORUSLINK_Q_MAX);
  if (!intQ.ok) return intQ;
  const p = intP.val, q = intQ.val;
  const { d, p2, q2, linking } = torusLinkDecompose(p, q);
  if (d < 2) {
    return { ok: false, error: `p=${p} 与 q=${q} 互质（gcd=1）时为单连通环面纽结，请用 torusknot3d；toruslink3d 需 gcd(p,q)≥2` };
  }

  const intSamples = intParam('samples', TORUSLINK_SAMPLES_DEFAULT, TORUSLINK_SAMPLES_MIN, TORUSLINK_SAMPLES_MAX);
  if (!intSamples.ok) return intSamples;
  const intSlices = intParam('slices', TORUSLINK_SLICES_DEFAULT, TORUSLINK_SLICES_MIN, TORUSLINK_SLICES_MAX);
  if (!intSlices.ok) return intSlices;
  const intMinor = intParam('minorSegments', TORUSLINK_MINOR_DEFAULT, TORUSLINK_MINOR_MIN, TORUSLINK_MINOR_MAX);
  if (!intMinor.ok) return intMinor;

  // 逐分支逐采样点：环面归属、解析导数与中心差分、Frenet/曲率/挠率
  const K0 = Math.max(1, p2, q2);
  let surfaceErr = 0, derivErr = 0, speedErr = 0, frenetErr = 0, curvErr = 0, torsionErr = 0;
  for (let k = 0; k < d; k++) {
    for (let i = 0; i < TORUSLINK_CHECK_N; i++) {
      const u = (i + 0.5) * TAU / TORUSLINK_CHECK_N;
      const fr = torusLinkFrame(R, r, p, q, k, u);
      const fd = torusLinkCurvatureFD(R, r, p, q, k, u);
      surfaceErr = Math.max(surfaceErr, torusLinkSurfaceResidual(R, r, fr.P));
      derivErr = Math.max(derivErr,
        norm3(sub3(fr.dP, fd.dP)) / fr.speed,
        norm3(sub3(fr.d2P, fd.d2P)) / (fr.speed * K0),
        norm3(sub3(fr.d3P, fd.d3P)) / (fr.speed * K0 * K0));
      speedErr = Math.max(speedErr, Math.abs(fr.speed - fd.speed) / fr.speed);
      frenetErr = Math.max(frenetErr,
        Math.abs(norm3(fr.T) - 1), Math.abs(norm3(fr.N) - 1), Math.abs(norm3(fr.B) - 1),
        Math.abs(dot3(fr.T, fr.N)), Math.abs(dot3(fr.T, fr.B)), Math.abs(dot3(fr.N, fr.B)),
        norm3(sub3(fr.B, cross3(fr.T, fr.N))),
        norm3(sub3(fr.T, fd.T)), norm3(sub3(fr.N, fd.N)), norm3(sub3(fr.B, fd.B)));
      curvErr = Math.max(curvErr, Math.abs(fr.kappa - fd.kappa) / fr.kappa);
      torsionErr = Math.max(torsionErr, Math.abs(fr.tau - fd.tau) / Math.max(1, Math.abs(fr.tau)));
    }
  }

  // 闭合性、数值绕数 (p′,q′)、各分支弧长
  let closureErr = 0, windingErr = 0, arcErr = 0;
  let arcLength = null, polyArcLength = null, arcSpread = 0;
  for (let k = 0; k < d; k++) {
    const P0 = torusLinkPoint(R, r, p, q, k, 0);
    const P1 = torusLinkPoint(R, r, p, q, k, TAU);
    closureErr = Math.max(closureErr, norm3(sub3(P1, P0)) / r);
    const wnd = torusLinkWinding(R, r, p, q, k, TORUSLINK_WINDING_STEPS);
    windingErr = Math.max(windingErr, Math.abs(wnd.thetaTurns - p2), Math.abs(wnd.phiTurns - q2));
    const sim = torusLinkArcLengthSimpson(R, r, p, q, k, TORUSLINK_ARC_SIMPSON_STEPS);
    const poly = torusLinkPolylineLength(R, r, p, q, k, TORUSLINK_ARC_POLY_STEPS);
    arcErr = Math.max(arcErr, Math.abs(sim - poly) / sim);
    if (arcLength === null) { arcLength = sim; polyArcLength = poly; }
    arcSpread = Math.max(arcSpread, Math.abs(sim - arcLength) / arcLength);
  }
  arcErr = Math.max(arcErr, arcSpread);

  // 两两不相交（采样最小间距）与两两环绕数 |Lk| = p′q′（投影交叉计数）
  let minSep = Infinity, linkingErr = 0;
  const linkingPairs = [];
  for (let k1 = 0; k1 < d; k1++) {
    for (let k2 = k1 + 1; k2 < d; k2++) {
      const sep = torusLinkMinSeparation(R, r, p, q, k1, k2, TORUSLINK_SEP_SAMPLES);
      if (sep < minSep) minSep = sep;
      const lk = torusLinkLinking(R, r, p, q, k1, k2, TORUSLINK_LINK_SAMPLES);
      linkingErr = Math.max(linkingErr, Math.abs(Math.abs(lk) - linking));
      linkingPairs.push({ k1, k2, lk, sep: sep });
    }
  }
  if (!(minSep > 0)) return { ok: false, error: `守恒校验失败：分支间距 minSep=${minSep} 非正（分支相交）` };

  const checks = {
    surfaceErr, derivErr, speedErr, frenetErr, curvErr, torsionErr,
    closureErr, windingErr, arcErr, linkingErr,
  };
  const limits = {
    derivErr: TORUSLINK_FD_TOL, speedErr: 1e-5, frenetErr: TORUSLINK_FD_TOL,
    curvErr: TORUSLINK_FD_TOL, torsionErr: TORUSLINK_FD_TOL,
    windingErr: TORUSLINK_WINDING_TOL, arcErr: TORUSLINK_ARC_TOL,
    linkingErr: TORUSLINK_LINK_TOL,
  };
  for (const [key, val] of Object.entries(checks)) {
    const limit = limits[key] !== undefined ? limits[key] : TORUSLINK_GEOM_TOL;
    if (!Number.isFinite(val) || val > limit) return { ok: false, error: `守恒校验失败：${key}=${val} 超出容差` };
  }

  return {
    ok: true, R, r, p, q, d, p2, q2, linking, axis, center, mode,
    samples: intSamples.val, slices: intSlices.val, minorSegments: intMinor.val,
    arcLength, polyArcLength, totalLength: d * arcLength, minSep,
    linkingPairs, checks,
  };
}

/** 完整命令解：参数校验 + 守恒原子校验 + 图元生成（只读 cmd/state） */
export function resolveTorusLink3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['torusColor', 'axisColor', 'coreColor', 'pointColor', 'labelColor'];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = torusLinkGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? TORUSLINK_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < TORUSLINK_VERTEX_SIZE_MIN || vertexSize > TORUSLINK_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${TORUSLINK_VERTEX_SIZE_MIN}~${TORUSLINK_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? TORUSLINK_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const modeDefaults = {
    asLink: geo.mode !== 'torus',
    asTorus: geo.mode !== 'link',
    asCore: geo.mode !== 'link',
    asAxis: true,
    asPoints: geo.mode !== 'torus',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'toruslink3d' : cmd0.id;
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

  const pal = TORUSLINK_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const torusColor = color(cmd0.torusColor !== undefined ? cmd0.torusColor : TORUSLINK_TORUS_COLOR, TORUSLINK_TORUS_COLOR);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : TORUSLINK_AXIS_COLOR, TORUSLINK_AXIS_COLOR);
  const coreColor = color(cmd0.coreColor !== undefined ? cmd0.coreColor : TORUSLINK_CORE_COLOR, TORUSLINK_CORE_COLOR);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : TORUSLINK_POINT_COLOR, TORUSLINK_POINT_COLOR);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : DEFAULT_LABEL_COLOR, DEFAULT_LABEL_COLOR);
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
  const { R, r, p, q, d, p2, q2, linking, axis, center, samples, slices, minorSegments } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const wPt = (v) => r4Vec(W(v[0], v[1], v[2]));
  const linkAt = (k, u) => wPt(torusLinkPoint(R, r, p, q, k, u));
  const surfAt = (th, ph) => wPt(torusLinkSurfacePoint(R, r, th, ph));
  const compColor = (k) => color(colors[k % colors.length], pal[k % pal.length]);

  // 链环本体：d 条分支，每条 samples 段闭合折线
  if (flags.asLink) {
    for (let k = 0; k < d; k++) {
      const col = compColor(k);
      for (let i = 0; i < samples; i++) {
        items.push(mkLine(nextId(`${stem}_c${k}_${i}`.slice(0, 64)),
          linkAt(k, TAU * i / samples), linkAt(k, TAU * (i + 1) / samples), col));
      }
    }
  }

  // 参考环面线框：slices 个管截面圆 + minorSegments 个经线圆
  if (flags.asTorus) {
    for (let i = 0; i < slices; i++) {
      const th = TAU * i / slices;
      for (let j = 0; j < minorSegments; j++) {
        items.push(mkLine(nextId(`${stem}_tphi_${i}_${j}`.slice(0, 64)),
          surfAt(th, TAU * j / minorSegments), surfAt(th, TAU * (j + 1) / minorSegments), torusColor));
      }
    }
    for (let j = 0; j < minorSegments; j++) {
      const ph = TAU * j / minorSegments;
      for (let i = 0; i < slices; i++) {
        items.push(mkLine(nextId(`${stem}_tth_${j}_${i}`.slice(0, 64)),
          surfAt(TAU * i / slices, ph), surfAt(TAU * (i + 1) / slices, ph), torusColor));
      }
    }
  }

  // 管心圆（半径 R、w=0）
  if (flags.asCore) {
    for (let i = 0; i < slices; i++) {
      items.push(mkLine(nextId(`${stem}_core_${i}`.slice(0, 64)),
        surfAt(TAU * i / slices, Math.PI / 2), surfAt(TAU * (i + 1) / slices, Math.PI / 2), coreColor));
    }
  }

  // 对称轴（沿 w）
  if (flags.asAxis) {
    const half = R + r + 1;
    items.push(mkLine(nextId(`${stem}_wn`.slice(0, 64)), r4Vec(W(0, 0, -half)), r4Vec(W(0, 0, half)), axisColor));
  }

  // 特征点：环心 O、各分支起点 S_k=P_k(0)、管顶 Top(θ=0,φ=π/2)
  const starts = [];
  for (let k = 0; k < d; k++) starts.push(wPt(torusLinkPoint(R, r, p, q, k, 0)));
  const topPos = surfAt(0, Math.PI / 2);
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
    for (let k = 0; k < d; k++) {
      items.push(mkPoint(nextId(`${stem}_S${k}`.slice(0, 64)), starts[k], compColor(k), vertexSize));
    }
    items.push(mkPoint(nextId(`${stem}_Top`.slice(0, 64)), topPos, pointColor, vertexSize));
  }

  const lift = (q0, n) => {
    const z = q0.slice();
    z[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
    return r4Vec(z);
  };
  if (flags.asLabels) {
    for (let k = 0; k < d; k++) {
      items.push(mkLabel(nextId(`${stem}_lC${k}`.slice(0, 64)),
        `分支 C_${k}：θ=${p2}u、φ=${q2}u+2π·${k}/${p}（(p′,q′)=(${p2},${q2})，绕轴 ${p2} 圈、绕管 ${q2} 圈）`, lift(starts[k], 1)));
    }
    items.push(mkLabel(nextId(`${stem}_lT`.slice(0, 64)),
      `环面 (√(a²+b²)−R)²+w²=r²（R=${r4(R)}、r=${r4(r)}），各分支弧长 L=${r4(geo.arcLength)}`, lift(topPos, 1)));
  }

  if (flags.asReadouts) {
    const base = wPt([R + r + 0.8, 0, r + 0.8]);
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `环面链环 T(${p},${q})（非互质环面链环）：R=${r4(R)}、r=${r4(r)}、轴=${axis}`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rdecomp`), `d=gcd(p,q)=${d} 条分支，每支型 T(p′,q′)=T(${p2},${q2})；θ=p′u、φ=q′u+2πk/p，k=0..${d - 1}`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rlinking`), `两两环绕数 |Lk|=p′q′=pq/d²=${linking}（投影交叉计数，全部 ${d * (d - 1) / 2} 对），分支两两不相交 minSep=${r4(geo.minSep)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rarc`), `各分支弧长 L=${r4(geo.arcLength)}、总长 d·L=${r4(geo.totalLength)}（Simpson 与 ${TORUSLINK_ARC_POLY_STEPS} 段折线核对）`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rwinding`), `每条分支闭合、绕轴 ${p2} 圈、绕管 ${q2} 圈（数值绕数核对），环面归属残差≈0，解析一二三阶导同中心差分`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `环面归属/导数/差分曲率/闭合/绕数/弧长/间距/环绕数逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, R: r4(R), r: r4(r), p, q, d, p2, q2, linking,
      axis, center: r4Vec(center), mode: geo.mode,
      samples, slices, minorSegments,
      arcLength: r4(geo.arcLength), polyArcLength: r4(geo.polyArcLength), totalLength: r4(geo.totalLength),
      minSep: r4(geo.minSep),
      linkingPairs: geo.linkingPairs.map((x) => ({ k1: x.k1, k2: x.k2, lk: x.lk, sep: r4(x.sep) })),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      torusColor, axisColor, coreColor, pointColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
