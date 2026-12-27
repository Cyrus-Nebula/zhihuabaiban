/**
 * 立体画板「环面测地线」（torusgeodesic3d · D123 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（旋转环面 T²(R,r)，R>r>0）：
 *   P(u,v) = ((R + r cos v) cos u, (R + r cos v) sin u, r sin v)，
 *   记 ρ(v) = R + r cos v ∈ [R−r, R+r]，第一基本形式 E=ρ²、F=0、G=r²。
 *
 *   测地线方程（s 为弧长）：
 *     u'' − (2 r sin v / ρ) u' v' = 0  ⇔  ρ² u' = c（Clairaut 常数），
 *     v'' + (ρ sin v / r) u'² = 0，单位速度 ρ²u'² + r²v'² = 1。
 *   几何意义：ρ·sinψ = c（ψ 为曲线与经线夹角）；故 v'=0 仅当 ρ=c。
 *
 *   三类行为：
 *     · 穿越型 0 < c < R−r：ρ > c 恒成立，v 单调绕管一周，不穿越内赤道；
 *       Δu(c) = ∫₀^{2π} c r dv / (ρ √(ρ²−c²))，c→0⁺ 时 Δu→0，c→(R−r)⁻ 时 Δu→+∞。
 *     · 分界 c = R−r：渐近贴近内赤道 v=π（对数发散，原子拒绝）。
 *     · 折返型 R−r < c < R+r：v 在 ±v_m 间振荡，cos v_m=(c−R)/r，不越过内赤道；
 *       一整周期 Δu(c) = 4∫₀^{v_m} c r dv / (ρ √(ρ²−c²))，c→(R−r)⁺ 时 Δu→+∞，
 *       c→(R+r)⁻ 时 Δu→2π。
 *     · 退化 c=0 为经线（u=const 闭合大圆），c=R+r 为外赤道 v=0（闭合圆）。
 *
 *   (p,q) 闭合条件（gcd(p,q)=1）：一整周期 Δu = 2π p/q，曲线为 (p,q) 型环面纽结；
 *   auto 分支在 p≤q 时取穿越型、p>q 时取折返型（均远离分界，数值稳定），
 *   二分求解 c 后用 RK4 独立走完一周期并核对闭合残差。
 *
 *   与既有环面命令区别：torus3d（环面本体）、torusknot3d / toruslink3d（参数化
 *   (p,q) 环面纽结/链环，非测地线）、villarceau3d（斜截空间圆，非测地线）、
 *   greatcircle3d（球面大圆）、loxodrome3d（球面斜驶线）、cleliacurve3d（球面螺旋）。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

export const TORUSGEODESIC_R_DEFAULT = 3;
export const TORUSGEODESIC_R_MIN = 1;
export const TORUSGEODESIC_R_MAX = 8;
export const TORUSGEODESIC_RADIUS_DEFAULT = 1;
export const TORUSGEODESIC_RADIUS_MIN = 0.1;
export const TORUSGEODESIC_RADIUS_MAX = 4;
export const TORUSGEODESIC_R_GAP = 0.2;
export const TORUSGEODESIC_P_DEFAULT = 2;
export const TORUSGEODESIC_P_MIN = 1;
export const TORUSGEODESIC_P_MAX = 8;
export const TORUSGEODESIC_Q_DEFAULT = 3;
export const TORUSGEODESIC_Q_MIN = 1;
export const TORUSGEODESIC_Q_MAX = 8;
export const TORUSGEODESIC_STEPS_DEFAULT = 720;
export const TORUSGEODESIC_STEPS_MIN = 120;
export const TORUSGEODESIC_STEPS_MAX = 2400;
export const TORUSGEODESIC_ULINES_DEFAULT = 12;
export const TORUSGEODESIC_ULINES_MIN = 4;
export const TORUSGEODESIC_ULINES_MAX = 36;
export const TORUSGEODESIC_VLINES_DEFAULT = 8;
export const TORUSGEODESIC_VLINES_MIN = 3;
export const TORUSGEODESIC_VLINES_MAX = 24;
export const TORUSGEODESIC_GRIDSTEPS_DEFAULT = 48;
export const TORUSGEODESIC_GRIDSTEPS_MIN = 12;
export const TORUSGEODESIC_GRIDSTEPS_MAX = 96;
export const TORUSGEODESIC_H = 0.002;
export const TORUSGEODESIC_MAX_STEPS = 400000;
export const TORUSGEODESIC_QUAD_N = 4000;
export const TORUSGEODESIC_BISECT_ITERS = 64;
export const TORUSGEODESIC_SEPARATRIX_GAP = 1e-4;
export const TORUSGEODESIC_DIFF_H = 0.01;
export const TORUSGEODESIC_CHECK_POINTS = 12;
export const TORUSGEODESIC_CLOSURE_TOL = 2e-2;
export const TORUSGEODESIC_GEODESIC_TOL = 2e-3;
export const TORUSGEODESIC_INVARIANT_TOL = 1e-4;
export const TORUSGEODESIC_MODE_DEFAULT = 'both';
export const TORUSGEODESIC_MODES = Object.freeze(['both', 'curve', 'torus', 'clairaut']);
export const TORUSGEODESIC_BRANCHES = Object.freeze(['auto', 'through', 'bounded']);
export const TORUSGEODESIC_AXES = Object.freeze(['x', 'y', 'z']);
export const TORUSGEODESIC_COLORS = Object.freeze([
  '#e11d48', '#38bdf8', '#22c55e', '#f59e0b', '#7c3aed', '#64748b', '#222222', '#0ea5e9', '#d97706',
]);
export const TORUSGEODESIC_VERTEX_SIZE_DEFAULT = 0.09;
export const TORUSGEODESIC_VERTEX_SIZE_MIN = 0.01;
export const TORUSGEODESIC_VERTEX_SIZE_MAX = 1;
export const TORUSGEODESIC_LABEL_LIFT_DEFAULT = 0.15;
export const TORUSGEODESIC_FRAME_SCALE_DEFAULT = 0.4;
export const TORUSGEODESIC_FRAME_SCALE_MIN = 0.1;
export const TORUSGEODESIC_FRAME_SCALE_MAX = 2;
export const TORUSGEODESIC_FRAME_T_DEFAULT = 0.25;

export function torusgeodesicGcd(a, b) {
  let x = Math.abs(Math.trunc(a)), y = Math.abs(Math.trunc(b));
  while (y) { const t = x % y; x = y; y = t; }
  return x;
}

export function torusgeodesicRho(R, rad, v) {
  return R + rad * Math.cos(v);
}

/** 局部环面点（对称轴的 z 轴方向） */
export function torusgeodesicPoint(R, rad, u, v) {
  const q = torusgeodesicRho(R, rad, v);
  return [q * Math.cos(u), q * Math.sin(u), rad * Math.sin(v)];
}

/** 环面隐式残差 (√(x²+y²)−R)²+z²−r² */
export function torusgeodesicImplicitResidual(R, rad, p) {
  const s = Math.hypot(p[0], p[1]);
  return (s - R) * (s - R) + p[2] * p[2] - rad * rad;
}

/** 切向基 Pu, Pv 与单位外法向 N */
export function torusgeodesicFrame(R, rad, u, v) {
  const q = torusgeodesicRho(R, rad, v);
  const cu = Math.cos(u), su = Math.sin(u), cv = Math.cos(v), sv = Math.sin(v);
  const Pu = [-q * su, q * cu, 0];
  const Pv = [-rad * sv * cu, -rad * sv * su, rad * cv];
  const nx = cv * cu, ny = cv * su, nz = sv;
  return { Pu, Pv, N: [nx, ny, nz], E: q * q, G: rad * rad, rho: q };
}

/** Clairaut 常数 ρ² u'（单位速度弧长参数） */
export function torusgeodesicClairaut(R, rad, v, up) {
  return torusgeodesicRho(R, rad, v) ** 2 * up;
}

/** 速度平方 ρ²u'² + r²v'²（测地线恒为 1） */
export function torusgeodesicSpeedSq(R, rad, v, up, vp) {
  return torusgeodesicRho(R, rad, v) ** 2 * up * up + rad * rad * vp * vp;
}

/** 测地线二阶 ODE 右端：d(u,v,up,vp)/ds */
export function torusgeodesicDeriv(R, rad, y) {
  const [, v, up, vp] = y;
  const q = torusgeodesicRho(R, rad, v);
  const sv = Math.sin(v);
  return [up, vp, (2 * rad * sv / q) * up * vp, -(q * sv / rad) * up * up];
}

/** 经典四阶 Runge–Kutta 一步（h 可正可负） */
export function torusgeodesicRK4(R, rad, y, h) {
  const k1 = torusgeodesicDeriv(R, rad, y);
  const k2 = torusgeodesicDeriv(R, rad, y.map((x, i) => x + h / 2 * k1[i]));
  const k3 = torusgeodesicDeriv(R, rad, y.map((x, i) => x + h / 2 * k2[i]));
  const k4 = torusgeodesicDeriv(R, rad, y.map((x, i) => x + h * k3[i]));
  return y.map((x, i) => x + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

function simpson(f, a, b, n) {
  const N = n % 2 ? n + 1 : n;
  const h = (b - a) / N;
  let s = f(a) + f(b);
  for (let i = 1; i < N; i++) s += (i % 2 ? 4 : 2) * f(a + i * h);
  return s * h / 3;
}

function sinc(z) {
  return Math.abs(z) < 1e-12 ? 1 : Math.sin(z) / z;
}

/**
 * 穿越型一整周期 Δu(c) = ∫₀^{2π} c r dv / (ρ √(ρ²−c²))。
 * 用 v = π(1−t²) 替换（t∈[0,1]，借对称性 ×2）消去 c→(R−r)⁻ 的 1/|v−π| 奇性。
 */
export function torusgeodesicDuThrough(R, rad, c, n = TORUSGEODESIC_QUAD_N) {
  if (!(c > 0 && c < R - rad)) return NaN;
  const g = (t) => {
    const tt = Math.max(t, 1e-12);
    const v = Math.PI * (1 - tt * tt);
    const q = torusgeodesicRho(R, rad, v);
    const d = q * q - c * c;
    return 2 * c * rad * Math.PI * tt / (q * Math.sqrt(Math.max(d, 1e-300)));
  };
  return 2 * simpson(g, 0, 1, n);
}

/**
 * 折返型一整周期 Δu(c) = 4∫₀^{v_m} c r dv / (ρ √(ρ²−c²))，cos v_m=(c−R)/r。
 * 用 v = v_m(1−t²) 替换消去 v→v_m 的可积 1/√(v_m−v) 奇性。
 */
export function torusgeodesicDuBounded(R, rad, c, n = TORUSGEODESIC_QUAD_N) {
  if (!(c > R - rad && c < R + rad)) return NaN;
  const vm = Math.acos((c - R) / rad);
  const g = (t) => {
    const v = vm * (1 - t * t);
    const q = torusgeodesicRho(R, rad, v);
    const den = Math.sqrt(rad * vm * Math.sin((vm + v) / 2) * (q + c) * sinc(vm * t * t / 2));
    return 2 * c * rad * vm / (q * den);
  };
  return 4 * simpson(g, 0, 1, n);
}

export function torusgeodesicDu(R, rad, c, branch, n = TORUSGEODESIC_QUAD_N) {
  if (branch === 'through') return torusgeodesicDuThrough(R, rad, c, n);
  if (branch === 'bounded') return torusgeodesicDuBounded(R, rad, c, n);
  return c < R - rad ? torusgeodesicDuThrough(R, rad, c, n) : torusgeodesicDuBounded(R, rad, c, n);
}

/** 二分求使 Δu(c)=target 的 Clairaut 常数 c */
export function torusgeodesicSolveClairaut(R, rad, target, branch) {
  let lo, hi, increasing;
  if (branch === 'through') {
    lo = 1e-9; hi = R - rad - TORUSGEODESIC_SEPARATRIX_GAP; increasing = true;
  } else {
    lo = R - rad + TORUSGEODESIC_SEPARATRIX_GAP; hi = R + rad - 1e-9; increasing = false;
  }
  const f = (c) => torusgeodesicDu(R, rad, c, branch, 2000);
  let flo = f(lo), fhi = f(hi);
  if (increasing ? !(flo <= target && target <= fhi) : !(fhi <= target && target <= flo)) return null;
  for (let i = 0; i < TORUSGEODESIC_BISECT_ITERS; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if ((fm < target) === increasing) { lo = mid; flo = fm; } else { hi = mid; fhi = fm; }
  }
  const c = (lo + hi) / 2;
  const err = Math.abs(torusgeodesicDu(R, rad, c, branch, TORUSGEODESIC_QUAD_N) - target);
  return err < 1e-3 ? { c, duErr: err } : null;
}

/**
 * 从 (u=0,v=0) 出发以单位速度走完 cycles 个周期，返回轨迹、末态与守恒/测地残差。
 * branch: 'through' (c<R−r, 每周期边界 v=2π) | 'bounded' (c>R−r, 每周期边界 v=0 且 vp>0)
 *         | 'meridian' (c=0) | 'equator' (c=R+r)
 * (p,q) 型闭合曲线需走 q 个周期（v 绕管 q 圈、u 绕轴 p 圈）才闭合。
 */
export function torusgeodesicTrace(R, rad, c, branch, cycles = 1, h = TORUSGEODESIC_H, maxSteps = TORUSGEODESIC_MAX_STEPS) {
  const y0 = [0, 0, c / (R + rad) ** 2, Math.sqrt(Math.max(0, 1 - c * c / (R + rad) ** 2)) / rad];
  const pts = [torusgeodesicPoint(R, rad, y0[0], y0[1])];
  const states = [y0.slice()];
  let y = y0.slice(), maxSpeedErr = 0, maxClairautErr = 0, steps = 0;
  let turnedNeg = false, cycle = 0;
  const step = () => {
    const prev = y;
    y = torusgeodesicRK4(R, rad, y, h);
    steps++;
    const sp = Math.sqrt(torusgeodesicSpeedSq(R, rad, y[1], y[2], y[3]));
    maxSpeedErr = Math.max(maxSpeedErr, Math.abs(sp - 1));
    maxClairautErr = Math.max(maxClairautErr, Math.abs(torusgeodesicClairaut(R, rad, y[1], y[2]) - c));
    if (branch === 'through') {
      const bound = TAU * (cycle + 1);
      if (y[1] >= bound) {
        const t = (bound - prev[1]) / Math.max(1e-15, y[1] - prev[1]);
        y = prev.map((x, i) => x + t * (y[i] - x));
        cycle++;
        return cycle >= cycles;
      }
    } else if (branch === 'bounded') {
      if (prev[3] < 0 && y[3] >= 0 && prev[1] < 0) turnedNeg = true;
      if (turnedNeg && prev[1] < 0 && y[1] >= 0 && y[3] > 0) {
        const t = -prev[1] / Math.max(1e-15, y[1] - prev[1]);
        y = prev.map((x, i) => x + t * (y[i] - x));
        turnedNeg = false;
        cycle++;
        return cycle >= cycles;
      }
    }
    return false;
  };
  let done = false;
  while (steps < maxSteps) {
    done = step();
    if (done) break;
    if (steps % 10 === 0) {
      pts.push(torusgeodesicPoint(R, rad, y[0], y[1]));
      states.push(y.slice());
    }
  }
  pts.push(torusgeodesicPoint(R, rad, y[0], y[1]));
  states.push(y.slice());
  return {
    ok: done, points: pts, states, end: y.slice(), steps, cycles: cycle,
    du: y[0], maxSpeedErr, maxClairautErr,
    maxImplicitErr: Math.max(...pts.map((p) => Math.abs(torusgeodesicImplicitResidual(R, rad, p)))),
    closureErr: Math.hypot(
      pts[pts.length - 1][0] - pts[0][0],
      pts[pts.length - 1][1] - pts[0][1],
      pts[pts.length - 1][2] - pts[0][2],
    ),
  };
}

/** 退化分支：经线 c=0（v∈[0,2π]）与外赤道 c=R+r（u∈[0,2π]） */
export function torusgeodesicDegenerateTrace(R, rad, c, steps) {
  const pts = [];
  const states = [];
  if (c === 0) {
    for (let i = 0; i <= steps; i++) {
      const v = TAU * i / steps;
      pts.push(torusgeodesicPoint(R, rad, 0, v));
      states.push([0, v, 0, 1 / rad]);
    }
  } else {
    for (let i = 0; i <= steps; i++) {
      const u = TAU * i / steps;
      pts.push(torusgeodesicPoint(R, rad, u, 0));
      states.push([u, 0, 1 / (R + rad), 0]);
    }
  }
  return {
    ok: true, points: pts, states, end: states[states.length - 1].slice(), steps,
    du: c === 0 ? 0 : TAU, maxSpeedErr: 0, maxClairautErr: 0, maxImplicitErr: 0,
    closureErr: Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1], pts[pts.length - 1][2] - pts[0][2]),
  };
}

/** 用中心差分 P(s±δ) 校验测地曲率（P'' 切向分量≈0） */
export function torusgeodesicGeodesicCurvatureErr(R, rad, y, h = TORUSGEODESIC_DIFF_H) {
  const ym = torusgeodesicRK4(R, rad, y, -h);
  const yp = torusgeodesicRK4(R, rad, y, h);
  const pm = torusgeodesicPoint(R, rad, ym[0], ym[1]);
  const p0 = torusgeodesicPoint(R, rad, y[0], y[1]);
  const pp = torusgeodesicPoint(R, rad, yp[0], yp[1]);
  const a = [0, 1, 2].map((i) => (pp[i] - 2 * p0[i] + pm[i]) / (h * h));
  const fr = torusgeodesicFrame(R, rad, y[0], y[1]);
  const dot = (x, z) => x[0] * z[0] + x[1] * z[1] + x[2] * z[2];
  const eu = fr.Pu.map((x) => x / Math.hypot(...fr.Pu));
  const nv = dot(fr.Pv, eu);
  const ev = fr.Pv.map((x, i) => x - nv * eu[i]);
  const evn = Math.hypot(...ev);
  const e2 = ev.map((x) => x / evn);
  return Math.hypot(dot(a, eu), dot(a, e2));
}

/** 纯函数几何规格层：参数校验 + 求解 + 全量原子校验 */
export function torusgeodesicGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const R = cmd.R === undefined ? TORUSGEODESIC_R_DEFAULT : num(cmd.R);
  if (R === null || R < TORUSGEODESIC_R_MIN || R > TORUSGEODESIC_R_MAX) {
    return { ok: false, error: `R 需为 ${TORUSGEODESIC_R_MIN}~${TORUSGEODESIC_R_MAX}` };
  }
  const rad = cmd.r === undefined ? TORUSGEODESIC_RADIUS_DEFAULT : num(cmd.r);
  if (rad === null || rad < TORUSGEODESIC_RADIUS_MIN || rad > TORUSGEODESIC_RADIUS_MAX || rad > R - TORUSGEODESIC_R_GAP) {
    return { ok: false, error: `r 需为 ${TORUSGEODESIC_RADIUS_MIN}~${Math.min(TORUSGEODESIC_RADIUS_MAX, R - TORUSGEODESIC_R_GAP)} 且 r<R−${TORUSGEODESIC_R_GAP}` };
  }
  const mode = cmd.mode === undefined ? TORUSGEODESIC_MODE_DEFAULT : cmd.mode;
  if (!TORUSGEODESIC_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!TORUSGEODESIC_AXES.includes(axis)) return { ok: false, error: 'axis 非法' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  const steps = cmd.steps === undefined ? TORUSGEODESIC_STEPS_DEFAULT : num(cmd.steps);
  if (steps === null || !Number.isInteger(steps) || steps < TORUSGEODESIC_STEPS_MIN || steps > TORUSGEODESIC_STEPS_MAX) {
    return { ok: false, error: `steps 需为 ${TORUSGEODESIC_STEPS_MIN}~${TORUSGEODESIC_STEPS_MAX} 整数` };
  }
  const uLines = cmd.uLines === undefined ? TORUSGEODESIC_ULINES_DEFAULT : num(cmd.uLines);
  if (uLines === null || !Number.isInteger(uLines) || uLines < TORUSGEODESIC_ULINES_MIN || uLines > TORUSGEODESIC_ULINES_MAX) {
    return { ok: false, error: 'uLines 非法' };
  }
  const vLines = cmd.vLines === undefined ? TORUSGEODESIC_VLINES_DEFAULT : num(cmd.vLines);
  if (vLines === null || !Number.isInteger(vLines) || vLines < TORUSGEODESIC_VLINES_MIN || vLines > TORUSGEODESIC_VLINES_MAX) {
    return { ok: false, error: 'vLines 非法' };
  }
  const gridSteps = cmd.gridSteps === undefined ? TORUSGEODESIC_GRIDSTEPS_DEFAULT : num(cmd.gridSteps);
  if (gridSteps === null || !Number.isInteger(gridSteps) || gridSteps < TORUSGEODESIC_GRIDSTEPS_MIN || gridSteps > TORUSGEODESIC_GRIDSTEPS_MAX) {
    return { ok: false, error: 'gridSteps 非法' };
  }

  const branchReq = cmd.branch === undefined ? 'auto' : cmd.branch;
  if (!TORUSGEODESIC_BRANCHES.includes(branchReq)) return { ok: false, error: 'branch 非法' };

  let p = TORUSGEODESIC_P_DEFAULT, q = TORUSGEODESIC_Q_DEFAULT, c, branch, targetDu, duPerCycle, cycles = 1, closed;
  if (cmd.c !== undefined) {
    c = num(cmd.c);
    if (c === null || c < 0 || c > R + rad) return { ok: false, error: `c 需为 0~${r4(R + rad)}` };
    if (Math.abs(c - (R - rad)) < TORUSGEODESIC_SEPARATRIX_GAP) return { ok: false, error: 'c 落在分界 c=R−r 附近（测地线不闭合且周期发散）' };
    if (c === 0) branch = 'meridian';
    else if (c === R + rad) branch = 'equator';
    else branch = c < R - rad ? 'through' : 'bounded';
    duPerCycle = branch === 'meridian' ? 0 : branch === 'equator' ? TAU : torusgeodesicDu(R, rad, c, branch, TORUSGEODESIC_QUAD_N);
    targetDu = duPerCycle;
    closed = branch === 'meridian' || branch === 'equator';
  } else {
    p = cmd.p === undefined ? TORUSGEODESIC_P_DEFAULT : num(cmd.p);
    q = cmd.q === undefined ? TORUSGEODESIC_Q_DEFAULT : num(cmd.q);
    if (p === null || !Number.isInteger(p) || p < TORUSGEODESIC_P_MIN || p > TORUSGEODESIC_P_MAX) return { ok: false, error: 'p 非法' };
    if (q === null || !Number.isInteger(q) || q < TORUSGEODESIC_Q_MIN || q > TORUSGEODESIC_Q_MAX) return { ok: false, error: 'q 非法' };
    if (torusgeodesicGcd(p, q) !== 1) return { ok: false, error: 'gcd(p,q) 需为 1（否则为多分支链环）' };
    duPerCycle = TAU * p / q;
    branch = branchReq === 'auto' ? (p <= q ? 'through' : 'bounded') : branchReq;
    const sol = torusgeodesicSolveClairaut(R, rad, duPerCycle, branch);
    if (!sol) return { ok: false, error: `闭合条件 Δu=2π·${p}/${q} 在当前分支无解` };
    c = sol.c;
    cycles = q;
    targetDu = TAU * p;
    closed = true;
  }

  const trace = branch === 'meridian' || branch === 'equator'
    ? torusgeodesicDegenerateTrace(R, rad, c, steps)
    : torusgeodesicTrace(R, rad, c, branch, cycles);
  if (!trace.ok) return { ok: false, error: '测地线周期积分超出步数上限' };

  // 重采样到 steps 段（保留起终点，保证折线均匀；同步重采样状态供标架使用）
  const total = trace.points.length - 1;
  const samples = [];
  const sampleStates = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps * total;
    const k = Math.min(total - 1, Math.floor(f));
    const t = f - k;
    const a = trace.points[k], b = trace.points[k + 1];
    samples.push([0, 1, 2].map((j) => a[j] + t * (b[j] - a[j])));
    sampleStates.push(trace.states[k].map((x, j) => x + t * (trace.states[k + 1][j] - x)));
  }

  let maxGeodesicErr = 0;
  for (let i = 0; i < TORUSGEODESIC_CHECK_POINTS; i++) {
    const idx = Math.floor((i + 0.5) / TORUSGEODESIC_CHECK_POINTS * (trace.states.length - 1));
    maxGeodesicErr = Math.max(maxGeodesicErr, torusgeodesicGeodesicCurvatureErr(R, rad, trace.states[idx]));
  }

  const duErr = Math.abs(trace.du - targetDu);
  const closureOk = !closed || (trace.closureErr < TORUSGEODESIC_CLOSURE_TOL && duErr < TORUSGEODESIC_CLOSURE_TOL);
  if (!(trace.maxSpeedErr < TORUSGEODESIC_INVARIANT_TOL
    && trace.maxClairautErr < TORUSGEODESIC_INVARIANT_TOL
    && trace.maxImplicitErr < TORUSGEODESIC_INVARIANT_TOL
    && maxGeodesicErr < TORUSGEODESIC_GEODESIC_TOL
    && closureOk)) {
    return { ok: false, error: '测地线守恒 / 测地曲率 / 闭合原子校验未通过' };
  }

  const vm = branch === 'bounded' ? Math.acos(clamp((c - R) / rad, -1, 1)) : null;
  return {
    ok: true, R, r: rad, p, q, c, branch, targetDu, duPerCycle, cycles, mode, axis, center,
    steps, uLines, vLines, gridSteps, closed, samples, sampleStates,
    vm, rhoMin: R - rad, rhoMax: R + rad,
    area: TAU * TAU * R * rad,
    checks: {
      maxSpeedErr: trace.maxSpeedErr,
      maxClairautErr: trace.maxClairautErr,
      maxImplicitErr: trace.maxImplicitErr,
      maxGeodesicErr,
      duErr,
      closureErr: trace.closureErr,
      integralDu: targetDu,
      integralDuPerCycle: duPerCycle,
      traceDu: trace.du,
      traceSteps: trace.steps,
      traceCycles: trace.cycles !== undefined ? trace.cycles : cycles,
    },
  };
}

/** 命令层：生成图元数组（原子成功或原子拒绝） */
export function resolveTorusGeodesic3D(cmd, state) {
  const geo = torusgeodesicGeometry(cmd);
  if (!geo.ok) return { ok: false, error: geo.error };
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'curveColor', 'torusColor', 'clairautColor', 'axisColor',
    'frameColor', 'pointColor', 'labelColor', 'equatorColor', 'centerColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }
  const pal = TORUSGEODESIC_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const curveColor = color(cmd0.curveColor !== undefined ? cmd0.curveColor : colors[0], pal[0]);
  const torusColor = color(cmd0.torusColor !== undefined ? cmd0.torusColor : colors[1], pal[1]);
  const clairautColor = color(cmd0.clairautColor !== undefined ? cmd0.clairautColor : colors[2], pal[2]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[3], pal[3]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[4], pal[4]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[5], pal[5]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[6], DEFAULT_LABEL_COLOR);
  const equatorColor = color(cmd0.equatorColor !== undefined ? cmd0.equatorColor : colors[7], pal[7]);
  const centerColor = color(cmd0.centerColor !== undefined ? cmd0.centerColor : colors[8], pal[8]);
  const lineOpacity = opacity(cmd0.opacity);

  const vertexSize = cmd0.vertexSize === undefined ? TORUSGEODESIC_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < TORUSGEODESIC_VERTEX_SIZE_MIN || vertexSize > TORUSGEODESIC_VERTEX_SIZE_MAX) {
    return { ok: false, error: 'vertexSize 非法' };
  }
  const labelLift = cmd0.labelLift === undefined ? TORUSGEODESIC_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };
  const frameScale = cmd0.frameScale === undefined ? TORUSGEODESIC_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < TORUSGEODESIC_FRAME_SCALE_MIN || frameScale > TORUSGEODESIC_FRAME_SCALE_MAX) {
    return { ok: false, error: 'frameScale 非法' };
  }
  const frameT = cmd0.frameT === undefined ? TORUSGEODESIC_FRAME_T_DEFAULT : num(cmd0.frameT);
  if (frameT === null || frameT < 0 || frameT > 1) return { ok: false, error: 'frameT 需为 0~1' };

  const modeDefaults = {
    asCurve: geo.mode === 'both' || geo.mode === 'curve',
    asTorus: geo.mode === 'both' || geo.mode === 'torus',
    asClairaut: geo.mode !== 'curve',
    asAxis: geo.mode !== 'torus',
    asFrame: geo.mode === 'both',
    asPoints: geo.mode === 'both' || geo.mode === 'curve',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'torusgeodesic3d' : cmd0.id;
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

  const { R, r: rad, axis, center, steps, uLines, vLines, gridSteps } = geo;
  const localToWorld = (x, y, z) => {
    if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
    if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
    return [center[0] + x, center[1] + y, center[2] + z];
  };
  const W = (p) => {
    const q = localToWorld(p[0], p[1], p[2]);
    return r4Vec(q);
  };
  const r4Vec = (q) => q.map((x) => r4(x));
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
  const addCurve = (idPrefix, fn, n, col) => {
    let prev = fn(0);
    for (let j = 1; j <= n; j++) {
      const cur = fn(j / n);
      if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]) > 1e-9) {
        items.push(mkLine(nextId(`${idPrefix}_${j}`), prev, cur, col));
      }
      prev = cur;
    }
  };

  const items = [];
  if (flags.asTorus) {
    for (let i = 0; i < uLines; i++) {
      const u = TAU * i / uLines;
      addCurve(`${stem}_m${i}`, (t) => W(torusgeodesicPoint(R, rad, u, TAU * t)), gridSteps, torusColor);
    }
    for (let j = 0; j < vLines; j++) {
      const v = TAU * j / vLines;
      addCurve(`${stem}_p${j}`, (t) => W(torusgeodesicPoint(R, rad, TAU * t, v)), gridSteps * 2, torusColor);
    }
  }

  // 测地线折线（一整周期）
  if (flags.asCurve) {
    for (let i = 0; i < steps; i++) {
      items.push(mkLine(nextId(`${stem}_g${i + 1}`), W(geo.samples[i]), W(geo.samples[i + 1]), curveColor));
    }
  }

  // Clairaut 参考纬线：穿越型为内赤道 v=π 与 v=±v_m；折返型为两条折返纬线 ±v_m 与外赤道
  if (flags.asClairaut) {
    const refVs = [];
    if (geo.vm !== null) refVs.push(geo.vm, -geo.vm);
    else refVs.push(Math.PI);
    refVs.push(0);
    for (let k = 0; k < refVs.length; k++) {
      const v = refVs[k];
      addCurve(`${stem}_cl${k}`, (t) => W(torusgeodesicPoint(R, rad, TAU * t, v)), gridSteps * 2, k === refVs.length - 1 ? equatorColor : clairautColor);
    }
    addCurve(`${stem}_core`, (t) => W([R * Math.cos(TAU * t), R * Math.sin(TAU * t), 0]), gridSteps * 2, centerColor);
  }

  if (flags.asAxis) {
    const ext = R + rad + 0.5;
    items.push(mkLine(nextId(`${stem}_ax`), localToWorld(0, 0, -ext), localToWorld(0, 0, ext), axisColor));
  }

  // 活动标架：由精确状态 (u,v,up,vp) 得单位切向 T=P_u·u′+P_v·v′、外法向 N 与副法向 B=T×N
  const fi = Math.min(steps, Math.floor(frameT * steps));
  const st = geo.sampleStates[fi];
  const fr = torusgeodesicFrame(R, rad, st[0], st[1]);
  const fp = W(geo.samples[fi]);
  const tv = [0, 1, 2].map((j) => fr.Pu[j] * st[2] + fr.Pv[j] * st[3]);
  const tn = Math.hypot(...tv) || 1;
  const tDir = tv.map((x) => x / tn);
  const nDir = fr.N;
  const bDir = [
    tDir[1] * nDir[2] - tDir[2] * nDir[1],
    tDir[2] * nDir[0] - tDir[0] * nDir[2],
    tDir[0] * nDir[1] - tDir[1] * nDir[0],
  ];
  if (flags.asFrame) {
    for (const [key, dir, col] of [['t', tDir, frameColor], ['n', nDir, frameColor], ['b', bDir, equatorColor]]) {
      const end = localToWorld(
        geo.samples[fi][0] + frameScale * dir[0],
        geo.samples[fi][1] + frameScale * dir[1],
        geo.samples[fi][2] + frameScale * dir[2],
      );
      items.push(mkLine(nextId(`${stem}_f${key}`), fp, r4Vec(end), col));
    }
  }

  const lift = (q0, n) => {
    const q = q0.slice();
    q[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
    return q;
  };
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_S`), W(geo.samples[0]), pointColor, vertexSize * 1.3));
    items.push(mkPoint(nextId(`${stem}_H`), W(geo.samples[Math.floor(steps / 2)]), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_F`), fp, pointColor, vertexSize));
  }
  if (flags.asLabels) {
    const S = W(geo.samples[0]);
    items.push(mkLabel(nextId(`${stem}_lS`), `测地线起点 S：Clairaut 常数 c=ρ·sinψ=${r4(geo.c)}（单位速度）`, lift(S, 1)));
    items.push(mkLabel(nextId(`${stem}_lC`), `闭合条件每周期 Δu=${r4(geo.duPerCycle)}=2π·${geo.p}/${geo.q}，${geo.cycles} 周期总 Δu=2π·${geo.p}，分支=${geo.branch}，环面 T²(R=${r4(R)},r=${r4(rad)})`, lift(W(geo.samples[Math.floor(steps / 2)]), 1)));
  }
  if (flags.asReadouts) {
    const base = localToWorld(R + rad + 0.6, R + rad + 0.5, R + rad + 0.6);
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `环面测地线（Clairaut 守恒）R=${r4(R)}、r=${r4(rad)}、c=${r4(geo.c)}、轴=${axis}、分支=${geo.branch}`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rcl`), `ρ²u′=c=${r4(geo.c)}，单位速度 ρ²u′²+r²v′²=1：最大速度残差=${geo.checks.maxSpeedErr.toExponential(1)}、Clairaut 残差=${geo.checks.maxClairautErr.toExponential(1)}`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rgeo`), `测地曲率 κ_g≡0（加速度纯法向）：12 点中心差分最大切向残差=${geo.checks.maxGeodesicErr.toExponential(1)}，环面隐式残差=${geo.checks.maxImplicitErr.toExponential(1)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rclose`), geo.closed
      ? `目标总 Δu=${r4(geo.checks.integralDu)}（每周期 ${r4(geo.checks.integralDuPerCycle)}）/ RK4 ${r4(geo.checks.traceDu)}（差 ${geo.checks.duErr.toExponential(1)}）、${geo.cycles} 周期闭合残差=${geo.checks.closureErr.toExponential(1)}；环面面积 4π²Rr=${r4(geo.area)}`
      : `开放单周期（显式 c=${r4(geo.c)}）：每周期 Δu=${r4(geo.checks.integralDuPerCycle)} / RK4 ${r4(geo.checks.traceDu)}（差 ${geo.checks.duErr.toExponential(1)}）；环面面积 4π²Rr=${r4(geo.area)}`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rbranch`), geo.vm !== null
      ? `折返纬线 v=±${r4(geo.vm)}（cos v_m=(c−R)/r），不越过内赤道 ρ=R−r=${r4(geo.rhoMin)}；外赤道 c=R+r=${r4(geo.rhoMax)}`
      : `穿越型 ρ>c 恒成立、v 单调绕管一周，分界 c=R−r=${r4(geo.rhoMin)}（原子拒绝附近）`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, R: r4(R), r: r4(rad), p: geo.p, q: geo.q,
      clairaut: r4(geo.c), branch: geo.branch, mode: geo.mode,
      axis, center: r4Vec(center), closed: geo.closed,
      targetDu: r4(geo.targetDu), duPerCycle: r4(geo.duPerCycle), cycles: geo.cycles,
      traceDu: r4(geo.checks.traceDu), traceCycles: geo.checks.traceCycles,
      duErr: +geo.checks.duErr.toExponential(2),
      closureErr: +geo.checks.closureErr.toExponential(2),
      maxSpeedErr: +geo.checks.maxSpeedErr.toExponential(2),
      maxClairautErr: +geo.checks.maxClairautErr.toExponential(2),
      maxGeodesicErr: +geo.checks.maxGeodesicErr.toExponential(2),
      maxImplicitErr: +geo.checks.maxImplicitErr.toExponential(2),
      area: r4(geo.area), vm: geo.vm !== null ? r4(geo.vm) : null,
      rhoMin: r4(geo.rhoMin), rhoMax: r4(geo.rhoMax),
      curveColor, torusColor, clairautColor, axisColor, frameColor,
      pointColor, labelColor, equatorColor, centerColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), frameScale: r4(frameScale), frameT: r4(frameT),
      flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
