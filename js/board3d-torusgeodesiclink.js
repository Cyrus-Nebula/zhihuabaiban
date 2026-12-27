/**
 * 立体画板「环面测地线链环」（torusgeodesiclink3d · D124 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter
 *     与 board3d-torusgeodesic.js（D123）的 RK4 / Clairaut / 标架 / 测地曲率纯函数。
 *
 * 几何口径（旋转环面 T²(R,r)，R>r>0，d=gcd(p,q)≥2）：
 *   记 p′=p/d、q′=q/d（互质），(p′,q′) 型闭合环面测地线 σ₀ 由 D123 的
 *   Clairaut 常数 c 求解与 RK4 积分给出：每周期 Δu=2πp′/q′=2πp/q、q′ 周期
 *   总 Δu=2πp′ 闭合，单位速度 ρ²u′²+r²v′²=1、ρ²u′=c、κ_g≡0。
 *
 *   本命令只取穿越型（0<c<R−r，v 单调绕管 q′ 周），其同伦类为 (p′,q′)，
 *   恰为标准环面链环 T(p,q) 的各分支；折返型测地线 v 在 ±v_m 间振荡、
 *   总 Δv=0，同伦类为 (p′,0)，不构成 T(p,q) 链环，故原子拒绝
 *   （单条折返型测地线仍由 D123 torusgeodesic3d 支持）。
 *
 *   第 k 条分支（k=0..d−1）取 σ_k = R_z(2πk/q)·σ₀，即在环面参数 (u,v) 中
 *   把 u 平移 Δu_k = 2πk/q、v 不变。环面绕 z 轴旋转为等距变换，故每条分支
 *   自动继承测地线性质、Clairaut 守恒、单位速度与闭合性；与标准环面链环
 *   T(p,q) 的相位族（q′Δu−p′Δv ≡ 2πm/d，m=0..d−1）同构，因此：
 *     · d 条分支两两不相交（最小间距 > 0）；
 *     · 两两环绕数 |Lk| = p′q′ = pq/d²；
 *     · 各分支弧长相等（刚体旋转），总长 = d·L。
 *
 *   与既有环面命令区别：torusgeodesic3d（D123，gcd(p,q)=1 单条测地线）、
 *   toruslink3d（D119，非互质但为参数化链环、非测地线）、torusknot3d（互质参数化）、
 *   torus3d（环面本体）、villarceau3d（斜截空间圆）严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
import {
  TORUSGEODESIC_QUAD_N, TORUSGEODESIC_CHECK_POINTS,
  TORUSGEODESIC_CLOSURE_TOL, TORUSGEODESIC_GEODESIC_TOL, TORUSGEODESIC_INVARIANT_TOL,
  torusgeodesicGcd, torusgeodesicPoint, torusgeodesicImplicitResidual,
  torusgeodesicFrame, torusgeodesicClairaut, torusgeodesicSpeedSq,
  torusgeodesicSolveClairaut, torusgeodesicTrace, torusgeodesicGeodesicCurvatureErr,
} from './board3d-torusgeodesic.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

export const TORUSGEODESICLINK_R_DEFAULT = 3;
export const TORUSGEODESICLINK_R_MIN = 1;
export const TORUSGEODESICLINK_R_MAX = 8;
export const TORUSGEODESICLINK_RADIUS_DEFAULT = 1;
export const TORUSGEODESICLINK_RADIUS_MIN = 0.1;
export const TORUSGEODESICLINK_RADIUS_MAX = 4;
export const TORUSGEODESICLINK_R_GAP = 0.2;
export const TORUSGEODESICLINK_P_DEFAULT = 4;
export const TORUSGEODESICLINK_P_MIN = 2;
export const TORUSGEODESICLINK_P_MAX = 12;
export const TORUSGEODESICLINK_Q_DEFAULT = 6;
export const TORUSGEODESICLINK_Q_MIN = 2;
export const TORUSGEODESICLINK_Q_MAX = 12;
export const TORUSGEODESICLINK_D_MIN = 2;
export const TORUSGEODESICLINK_D_MAX = 6;
export const TORUSGEODESICLINK_STEPS_DEFAULT = 360;
export const TORUSGEODESICLINK_STEPS_MIN = 120;
export const TORUSGEODESICLINK_STEPS_MAX = 1200;
export const TORUSGEODESICLINK_ULINES_DEFAULT = 12;
export const TORUSGEODESICLINK_ULINES_MIN = 4;
export const TORUSGEODESICLINK_ULINES_MAX = 36;
export const TORUSGEODESICLINK_VLINES_DEFAULT = 8;
export const TORUSGEODESICLINK_VLINES_MIN = 3;
export const TORUSGEODESICLINK_VLINES_MAX = 24;
export const TORUSGEODESICLINK_GRIDSTEPS_DEFAULT = 48;
export const TORUSGEODESICLINK_GRIDSTEPS_MIN = 12;
export const TORUSGEODESICLINK_GRIDSTEPS_MAX = 96;
export const TORUSGEODESICLINK_MIN_GAP_TOL = 1e-3;
export const TORUSGEODESICLINK_LINK_SAMPLES = 180;
export const TORUSGEODESICLINK_MODE_DEFAULT = 'both';
export const TORUSGEODESICLINK_MODES = Object.freeze(['both', 'link', 'torus', 'clairaut']);
export const TORUSGEODESICLINK_BRANCHES = Object.freeze(['through']);
export const TORUSGEODESICLINK_AXES = Object.freeze(['x', 'y', 'z']);
export const TORUSGEODESICLINK_COLORS = Object.freeze([
  '#e11d48', '#2563eb', '#059669', '#d97706',
  '#7c3aed', '#0891b2', '#db2777', '#38bdf8', '#334155',
]);
export const TORUSGEODESICLINK_PROJECTIONS = Object.freeze([
  [0, 0, 1], [0, 1, 0], [1, 0, 0], [1, 1, 1], [1, -1, 0.5], [0.3, 1, -1],
]);
export const TORUSGEODESICLINK_VERTEX_SIZE_DEFAULT = 0.09;
export const TORUSGEODESICLINK_VERTEX_SIZE_MIN = 0.01;
export const TORUSGEODESICLINK_VERTEX_SIZE_MAX = 1;
export const TORUSGEODESICLINK_LABEL_LIFT_DEFAULT = 0.15;
export const TORUSGEODESICLINK_FRAME_SCALE_DEFAULT = 0.4;
export const TORUSGEODESICLINK_FRAME_SCALE_MIN = 0.1;
export const TORUSGEODESICLINK_FRAME_SCALE_MAX = 2;
export const TORUSGEODESICLINK_FRAME_T_DEFAULT = 0.25;

/** 最大公约数（链环分支数 d = gcd(p,q)） */
export function torusgeodesiclinkGcd(a, b) {
  return torusgeodesicGcd(a, b);
}

/** 链环分解：d=gcd(p,q)、每分支型 (p′,q′)=(p/d,q/d)、两两环绕数 p′q′、相位 Δu=2πk/q */
export function torusgeodesiclinkDecompose(p, q) {
  const d = torusgeodesiclinkGcd(p, q);
  const p2 = p / d, q2 = q / d;
  return {
    d, p2, q2, linking: p2 * q2,
    phase: TAU / q,
    offsets: Array.from({ length: d }, (_, k) => TAU * k / q),
  };
}

/** 第 k 分支相位：绕 z 轴旋转 Δu_k = 2πk/q（与 v 平移 2πk/p 等价生成 d 个分支） */
export function torusgeodesiclinkPhase(k, q) {
  return TAU * k / q;
}

/** 绕 z 轴旋转测地线状态 (u,v,up,vp) → (u+du,v,up,vp) */
export function torusgeodesiclinkRotateStates(states, du) {
  return states.map((s) => [s[0] + du, s[1], s[2], s[3]]);
}

/** 由状态列生成分支 3D 点列 */
export function torusgeodesiclinkBranchPoints(R, rad, states) {
  return states.map((s) => torusgeodesicPoint(R, rad, s[0], s[1]));
}

/** 折线弧长 */
export function torusgeodesiclinkPolylineLength(pts) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
  }
  return len;
}

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);

/** 投影正交基（与 toruslink3d 同口径） */
export function torusgeodesiclinkProjectionBasis(dir) {
  const dn = dir.map((x) => x / norm3(dir));
  const ref = Math.abs(dn[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
  const e1 = [
    dn[1] * ref[2] - dn[2] * ref[1],
    dn[2] * ref[0] - dn[0] * ref[2],
    dn[0] * ref[1] - dn[1] * ref[0],
  ];
  const e1n = norm3(e1);
  const u = e1.map((x) => x / e1n);
  const v = [
    dn[1] * u[2] - dn[2] * u[1],
    dn[2] * u[0] - dn[0] * u[2],
    dn[0] * u[1] - dn[1] * u[0],
  ];
  return { dn, e1: u, e2: v };
}

/** 两分支最小欧氏间距（高密采样逐点对） */
export function torusgeodesiclinkMinGap(ptsA, ptsB) {
  let minGap = Infinity;
  let at = [0, 0];
  for (let i = 0; i < ptsA.length; i++) {
    const a = ptsA[i];
    for (let j = 0; j < ptsB.length; j++) {
      const b = ptsB[j];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (d < minGap) { minGap = d; at = [i, j]; }
    }
  }
  return { minGap, at };
}

/** 给定投影方向做两分支的投影交叉计数（有向交叉和 / 2；半整数表示退化） */
export function torusgeodesiclinkCrossingsAlong(ptsA, ptsB, dir) {
  const { dn, e1, e2 } = torusgeodesiclinkProjectionBasis(dir);
  const PA = ptsA.map((a) => [dot3(a, e1), dot3(a, e2)]);
  const PB = ptsB.map((b) => [dot3(b, e1), dot3(b, e2)]);
  let sum = 0;
  for (let i = 0; i < PA.length - 1; i++) {
    const px = PA[i][0], py = PA[i][1];
    const rx = PA[i + 1][0] - px, ry = PA[i + 1][1] - py;
    for (let j = 0; j < PB.length - 1; j++) {
      const qx = PB[j][0], qy = PB[j][1];
      const sx = PB[j + 1][0] - qx, sy = PB[j + 1][1] - qy;
      const denom = rx * sy - ry * sx;
      if (Math.abs(denom) < 1e-14) continue;
      const qpx = qx - px, qpy = qy - py;
      const t = (qpx * sy - qpy * sx) / denom;
      const w = (qpx * ry - qpy * rx) / denom;
      if (t <= 0 || t >= 1 || w <= 0 || w >= 1) continue;
      const a = ptsA[i], a1 = ptsA[i + 1], b = ptsB[j], b1 = ptsB[j + 1];
      const hA = dot3(dn, [a[0] + t * (a1[0] - a[0]), a[1] + t * (a1[1] - a[1]), a[2] + t * (a1[2] - a[2])]);
      const hB = dot3(dn, [b[0] + w * (b1[0] - b[0]), b[1] + w * (b1[1] - b[1]), b[2] + w * (b1[2] - b[2])]);
      if (Math.abs(hA - hB) < 1e-9) continue;
      sum += (hA > hB ? 1 : -1) * (denom > 0 ? 1 : -1);
    }
  }
  return sum / 2;
}

/**
 * 两分支的环绕数（投影交叉计数法，带多方向回退）：
 * Lk(C_k1, C_k2) = ½ Σ ε（有向交叉），期望 |Lk| = p′q′。
 * 所有候选投影都退化时返回 NaN。
 */
export function torusgeodesiclinkLinking(ptsA, ptsB) {
  const thin = (pts) => {
    const n = TORUSGEODESICLINK_LINK_SAMPLES;
    if (pts.length - 1 <= n) return pts;
    const out = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n * (pts.length - 1);
      const k = Math.min(pts.length - 2, Math.floor(f));
      const t = f - k;
      out.push([0, 1, 2].map((j) => pts[k][j] + t * (pts[k + 1][j] - pts[k][j])));
    }
    return out;
  };
  const A = thin(ptsA), B = thin(ptsB);
  for (const dir of TORUSGEODESICLINK_PROJECTIONS) {
    const val = torusgeodesiclinkCrossingsAlong(A, B, dir);
    if (Number.isInteger(val)) return val;
  }
  return NaN;
}

/** 纯函数几何规格层：参数校验 + 基准测地线求解 + d 分支构造 + 全量原子校验 */
export function torusgeodesiclinkGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const R = cmd.R === undefined ? TORUSGEODESICLINK_R_DEFAULT : num(cmd.R);
  if (R === null || R < TORUSGEODESICLINK_R_MIN || R > TORUSGEODESICLINK_R_MAX) {
    return { ok: false, error: `R 需为 ${TORUSGEODESICLINK_R_MIN}~${TORUSGEODESICLINK_R_MAX}` };
  }
  const rad = cmd.r === undefined ? TORUSGEODESICLINK_RADIUS_DEFAULT : num(cmd.r);
  if (rad === null || rad < TORUSGEODESICLINK_RADIUS_MIN || rad > TORUSGEODESICLINK_RADIUS_MAX || rad > R - TORUSGEODESICLINK_R_GAP) {
    return { ok: false, error: `r 需为 ${TORUSGEODESICLINK_RADIUS_MIN}~${Math.min(TORUSGEODESICLINK_RADIUS_MAX, R - TORUSGEODESICLINK_R_GAP)} 且 r<R−${TORUSGEODESICLINK_R_GAP}` };
  }
  const p = cmd.p === undefined ? TORUSGEODESICLINK_P_DEFAULT : num(cmd.p);
  const q = cmd.q === undefined ? TORUSGEODESICLINK_Q_DEFAULT : num(cmd.q);
  if (p === null || !Number.isInteger(p) || p < TORUSGEODESICLINK_P_MIN || p > TORUSGEODESICLINK_P_MAX) return { ok: false, error: 'p 非法' };
  if (q === null || !Number.isInteger(q) || q < TORUSGEODESICLINK_Q_MIN || q > TORUSGEODESICLINK_Q_MAX) return { ok: false, error: 'q 非法' };
  const dec = torusgeodesiclinkDecompose(p, q);
  if (dec.d < TORUSGEODESICLINK_D_MIN || dec.d > TORUSGEODESICLINK_D_MAX) {
    return { ok: false, error: `gcd(p,q) 需为 ${TORUSGEODESICLINK_D_MIN}~${TORUSGEODESICLINK_D_MAX}（互质请用 torusgeodesic3d）` };
  }
  const mode = cmd.mode === undefined ? TORUSGEODESICLINK_MODE_DEFAULT : cmd.mode;
  if (!TORUSGEODESICLINK_MODES.includes(mode)) return { ok: false, error: 'mode 非法' };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!TORUSGEODESICLINK_AXES.includes(axis)) return { ok: false, error: 'axis 非法' };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };
  const branchReq = cmd.branch === undefined ? 'through' : cmd.branch;
  if (!TORUSGEODESICLINK_BRANCHES.includes(branchReq)) {
    return { ok: false, error: '仅支持穿越型 through（折返型同伦类为 (p′,0)，不构成 T(p,q) 链环）' };
  }

  const steps = cmd.steps === undefined ? TORUSGEODESICLINK_STEPS_DEFAULT : num(cmd.steps);
  if (steps === null || !Number.isInteger(steps) || steps < TORUSGEODESICLINK_STEPS_MIN || steps > TORUSGEODESICLINK_STEPS_MAX) {
    return { ok: false, error: `steps 需为 ${TORUSGEODESICLINK_STEPS_MIN}~${TORUSGEODESICLINK_STEPS_MAX} 整数` };
  }
  const uLines = cmd.uLines === undefined ? TORUSGEODESICLINK_ULINES_DEFAULT : num(cmd.uLines);
  if (uLines === null || !Number.isInteger(uLines) || uLines < TORUSGEODESICLINK_ULINES_MIN || uLines > TORUSGEODESICLINK_ULINES_MAX) {
    return { ok: false, error: 'uLines 非法' };
  }
  const vLines = cmd.vLines === undefined ? TORUSGEODESICLINK_VLINES_DEFAULT : num(cmd.vLines);
  if (vLines === null || !Number.isInteger(vLines) || vLines < TORUSGEODESICLINK_VLINES_MIN || vLines > TORUSGEODESICLINK_VLINES_MAX) {
    return { ok: false, error: 'vLines 非法' };
  }
  const gridSteps = cmd.gridSteps === undefined ? TORUSGEODESICLINK_GRIDSTEPS_DEFAULT : num(cmd.gridSteps);
  if (gridSteps === null || !Number.isInteger(gridSteps) || gridSteps < TORUSGEODESICLINK_GRIDSTEPS_MIN || gridSteps > TORUSGEODESICLINK_GRIDSTEPS_MAX) {
    return { ok: false, error: 'gridSteps 非法' };
  }

  // 目标每周期 Δu = 2πp′/q′ = 2πp/q；q′ 周期总 Δu = 2πp′ 闭合
  const duPerCycle = TAU * dec.p2 / dec.q2;
  const targetDu = TAU * dec.p2;
  const branch = 'through';
  const sol = torusgeodesicSolveClairaut(R, rad, duPerCycle, branch);
  if (!sol) return { ok: false, error: `闭合条件 Δu=2π·${dec.p2}/${dec.q2} 在当前分支无解` };
  const c = sol.c;
  const trace = torusgeodesicTrace(R, rad, c, branch, dec.q2);
  if (!trace.ok) return { ok: false, error: '测地线周期积分超出步数上限' };

  // 基准轨迹重采样到 steps 段
  const total = trace.points.length - 1;
  const baseStates = [];
  const basePoints = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps * total;
    const k = Math.min(total - 1, Math.floor(f));
    const t = f - k;
    baseStates.push(trace.states[k].map((x, j) => x + t * (trace.states[k + 1][j] - x)));
    const a = trace.points[k], b = trace.points[k + 1];
    basePoints.push([0, 1, 2].map((j) => a[j] + t * (b[j] - a[j])));
  }

  let maxGeodesicErr = 0;
  for (let i = 0; i < TORUSGEODESIC_CHECK_POINTS; i++) {
    const idx = Math.floor((i + 0.5) / TORUSGEODESIC_CHECK_POINTS * (trace.states.length - 1));
    maxGeodesicErr = Math.max(maxGeodesicErr, torusgeodesicGeodesicCurvatureErr(R, rad, trace.states[idx]));
  }
  const duErr = Math.abs(trace.du - targetDu);
  const closureOk = trace.closureErr < TORUSGEODESIC_CLOSURE_TOL && duErr < TORUSGEODESIC_CLOSURE_TOL;
  if (!(trace.maxSpeedErr < TORUSGEODESIC_INVARIANT_TOL
    && trace.maxClairautErr < TORUSGEODESIC_INVARIANT_TOL
    && trace.maxImplicitErr < TORUSGEODESIC_INVARIANT_TOL
    && maxGeodesicErr < TORUSGEODESIC_GEODESIC_TOL
    && closureOk)) {
    return { ok: false, error: '测地线守恒 / 测地曲率 / 闭合原子校验未通过' };
  }

  // d 条分支绕 z 轴旋转 Δu_k = 2πk/q
  const branches = dec.offsets.map((du, k) => {
    const states = torusgeodesiclinkRotateStates(baseStates, du);
    const points = torusgeodesiclinkBranchPoints(R, rad, states);
    return {
      k, phase: du, states, points,
      length: torusgeodesiclinkPolylineLength(points),
      closureErr: Math.hypot(
        points[points.length - 1][0] - points[0][0],
        points[points.length - 1][1] - points[0][1],
        points[points.length - 1][2] - points[0][2],
      ),
    };
  });

  // 两两不相交 + 两两环绕数 |Lk| = p′q′（高密采样独立交叉计数）
  let minGap = Infinity;
  const linkingPairs = [];
  for (let i = 0; i < branches.length; i++) {
    for (let j = i + 1; j < branches.length; j++) {
      const g = torusgeodesiclinkMinGap(branches[i].points, branches[j].points);
      minGap = Math.min(minGap, g.minGap);
      const lk = torusgeodesiclinkLinking(branches[i].points, branches[j].points);
      linkingPairs.push({ a: i, b: j, linking: lk, minGap: g.minGap });
    }
  }
  if (!(minGap > TORUSGEODESICLINK_MIN_GAP_TOL)) return { ok: false, error: '链环分支相交或间距过小' };
  if (!linkingPairs.every((p) => Number.isInteger(p.linking) && Math.abs(p.linking) === dec.linking)) {
    return { ok: false, error: '分支环绕数与 p′q′ 不符' };
  }
  // 各分支弧长相等（刚体旋转）
  const lengthSpread = Math.max(...branches.map((b) => b.length)) - Math.min(...branches.map((b) => b.length));
  if (lengthSpread > 1e-6) return { ok: false, error: '各分支弧长不一致' };

  const vm = branch === 'bounded' ? Math.acos(clamp((c - R) / rad, -1, 1)) : null;
  return {
    ok: true, R, r: rad, p, q, d: dec.d, p2: dec.p2, q2: dec.q2,
    linking: dec.linking, c, branch, targetDu, duPerCycle, cycles: dec.q2,
    mode, axis, center, steps, uLines, vLines, gridSteps, branches,
    minGap, linkingPairs, lengthSpread,
    totalLength: branches.reduce((s, b) => s + b.length, 0),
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
      traceCycles: trace.cycles,
    },
  };
}

/** 命令层：生成图元数组（原子成功或原子拒绝） */
export function resolveTorusGeodesicLink3D(cmd, state) {
  const geo = torusgeodesiclinkGeometry(cmd);
  if (!geo.ok) return { ok: false, error: geo.error };
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'linkColor', 'torusColor', 'clairautColor', 'axisColor',
    'frameColor', 'pointColor', 'labelColor', 'equatorColor', 'centerColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }
  const pal = TORUSGEODESICLINK_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const linkColor = color(cmd0.linkColor !== undefined ? cmd0.linkColor : colors[0], pal[0]);
  const torusColor = color(cmd0.torusColor !== undefined ? cmd0.torusColor : colors[1], pal[1]);
  const clairautColor = color(cmd0.clairautColor !== undefined ? cmd0.clairautColor : colors[2], pal[2]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[3], pal[3]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[4], pal[4]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[5], pal[5]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[6], DEFAULT_LABEL_COLOR);
  const equatorColor = color(cmd0.equatorColor !== undefined ? cmd0.equatorColor : colors[7], pal[7]);
  const centerColor = color(cmd0.centerColor !== undefined ? cmd0.centerColor : colors[8], pal[8]);
  const lineOpacity = opacity(cmd0.opacity);

  const vertexSize = cmd0.vertexSize === undefined ? TORUSGEODESICLINK_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < TORUSGEODESICLINK_VERTEX_SIZE_MIN || vertexSize > TORUSGEODESICLINK_VERTEX_SIZE_MAX) {
    return { ok: false, error: 'vertexSize 非法' };
  }
  const labelLift = cmd0.labelLift === undefined ? TORUSGEODESICLINK_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };
  const frameScale = cmd0.frameScale === undefined ? TORUSGEODESICLINK_FRAME_SCALE_DEFAULT : num(cmd0.frameScale);
  if (frameScale === null || frameScale < TORUSGEODESICLINK_FRAME_SCALE_MIN || frameScale > TORUSGEODESICLINK_FRAME_SCALE_MAX) {
    return { ok: false, error: 'frameScale 非法' };
  }
  const frameT = cmd0.frameT === undefined ? TORUSGEODESICLINK_FRAME_T_DEFAULT : num(cmd0.frameT);
  if (frameT === null || frameT < 0 || frameT > 1) return { ok: false, error: 'frameT 需为 0~1' };

  const modeDefaults = {
    asLink: geo.mode === 'both' || geo.mode === 'link',
    asTorus: geo.mode === 'both' || geo.mode === 'torus',
    asClairaut: geo.mode !== 'link',
    asAxis: geo.mode !== 'torus',
    asFrame: geo.mode === 'both',
    asPoints: geo.mode === 'both' || geo.mode === 'link',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'torusgeodesiclink3d' : cmd0.id;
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

  const { R, r: rad, axis, center, steps, uLines, vLines, gridSteps, d, branches } = geo;
  const localToWorld = (x, y, z) => {
    if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
    if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
    return [center[0] + x, center[1] + y, center[2] + z];
  };
  const r4Vec = (q) => q.map((x) => r4(x));
  const W = (p) => r4Vec(localToWorld(p[0], p[1], p[2]));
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

  // d 条测地线链环分支（各自绕 z 轴旋转 2πk/q，颜色按分支区分）
  if (flags.asLink) {
    for (let k = 0; k < d; k++) {
      const pts = branches[k].points;
      const col = colors[k % colors.length];
      for (let i = 0; i < steps; i++) {
        items.push(mkLine(nextId(`${stem}_g${k}_${i + 1}`), W(pts[i]), W(pts[i + 1]), k === 0 ? linkColor : col));
      }
    }
  }

  if (flags.asClairaut) {
    const refVs = geo.vm !== null ? [geo.vm, -geo.vm, 0] : [Math.PI, 0];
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

  const fi = Math.min(steps, Math.floor(frameT * steps));
  const st = branches[0].states[fi];
  const fr = torusgeodesicFrame(R, rad, st[0], st[1]);
  const fp = W(branches[0].points[fi]);
  const tv = [0, 1, 2].map((j) => fr.Pu[j] * st[2] + fr.Pv[j] * st[3]);
  const tDir = tv.map((x) => x / (Math.hypot(...tv) || 1));
  const nDir = fr.N;
  const bDir = [
    tDir[1] * nDir[2] - tDir[2] * nDir[1],
    tDir[2] * nDir[0] - tDir[0] * nDir[2],
    tDir[0] * nDir[1] - tDir[1] * nDir[0],
  ];
  if (flags.asFrame) {
    for (const [key, dir, col] of [['t', tDir, frameColor], ['n', nDir, frameColor], ['b', bDir, equatorColor]]) {
      const end = localToWorld(
        branches[0].points[fi][0] + frameScale * dir[0],
        branches[0].points[fi][1] + frameScale * dir[1],
        branches[0].points[fi][2] + frameScale * dir[2],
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
    for (let k = 0; k < d; k++) {
      items.push(mkPoint(nextId(`${stem}_S${k}`), W(branches[k].points[0]), pointColor, vertexSize * 1.3));
    }
    items.push(mkPoint(nextId(`${stem}_H`), W(branches[0].points[Math.floor(steps / 2)]), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_F`), fp, pointColor, vertexSize));
  }
  if (flags.asLabels) {
    const S0 = W(branches[0].points[0]);
    items.push(mkLabel(nextId(`${stem}_lS`), `链环分支 k=0 起点 S₀：Clairaut c=ρ·sinψ=${r4(geo.c)}（κ_g≡0）`, lift(S0, 1)));
    items.push(mkLabel(nextId(`${stem}_lD`), `d=gcd(p,q)=${d} 条闭合测地线分支，每支型 T(${geo.p2},${geo.q2})，两两环绕数 |Lk|=${geo.linking}，相位 Δu=2πk/${geo.q}`, lift(W(branches[0].points[Math.floor(steps / 2)]), 1)));
  }
  if (flags.asReadouts) {
    const base = localToWorld(R + rad + 0.6, R + rad + 0.5, R + rad + 0.6);
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `环面测地线链环 T(${geo.p},${geo.q})：d=${d}、R=${r4(R)}、r=${r4(rad)}、c=${r4(geo.c)}、轴=${axis}、分支=${geo.branch}`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rcl`), `ρ²u′=c=${r4(geo.c)}，单位速度 ρ²u′²+r²v′²=1：最大速度残差=${geo.checks.maxSpeedErr.toExponential(1)}、Clairaut 残差=${geo.checks.maxClairautErr.toExponential(1)}`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rgeo`), `测地曲率 κ_g≡0：12 点中心差分最大切向残差=${geo.checks.maxGeodesicErr.toExponential(1)}，环面隐式残差=${geo.checks.maxImplicitErr.toExponential(1)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rlink`), `${d} 条分支两两不相交（最小间距=${r4(geo.minGap)}）、两两环绕数 |Lk|=p′q′=${geo.linking}（投影交叉计数独立核对）、各分支等长（弧长差=${geo.lengthSpread.toExponential(1)}，总长=${r4(geo.totalLength)}）`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rclose`), `每周期 Δu=${r4(geo.duPerCycle)}=2π·${geo.p}/${geo.q}，${geo.cycles} 周期总 Δu=${r4(geo.checks.integralDu)} / RK4 ${r4(geo.checks.traceDu)}（差 ${geo.checks.duErr.toExponential(1)}）、闭合残差=${geo.checks.closureErr.toExponential(1)}；环面面积 4π²Rr=${r4(geo.area)}`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rbranch`), geo.vm !== null
      ? `折返纬线 v=±${r4(geo.vm)}（cos v_m=(c−R)/r），不越过内赤道 ρ=R−r=${r4(geo.rhoMin)}；外赤道 c=R+r=${r4(geo.rhoMax)}`
      : `穿越型 ρ>c 恒成立、v 单调绕管一周，分界 c=R−r=${r4(geo.rhoMin)}（原子拒绝附近）`, at(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, R: r4(R), r: r4(rad), p: geo.p, q: geo.q,
      d: geo.d, p2: geo.p2, q2: geo.q2, linking: geo.linking,
      clairaut: r4(geo.c), branch: geo.branch, mode: geo.mode,
      axis, center: r4Vec(center), closed: true,
      targetDu: r4(geo.targetDu), duPerCycle: r4(geo.duPerCycle), cycles: geo.cycles,
      traceDu: r4(geo.checks.traceDu), traceCycles: geo.checks.traceCycles,
      duErr: +geo.checks.duErr.toExponential(2),
      closureErr: +geo.checks.closureErr.toExponential(2),
      maxSpeedErr: +geo.checks.maxSpeedErr.toExponential(2),
      maxClairautErr: +geo.checks.maxClairautErr.toExponential(2),
      maxGeodesicErr: +geo.checks.maxGeodesicErr.toExponential(2),
      maxImplicitErr: +geo.checks.maxImplicitErr.toExponential(2),
      minGap: r4(geo.minGap), lengthSpread: +geo.lengthSpread.toExponential(2),
      totalLength: r4(geo.totalLength),
      area: r4(geo.area), vm: geo.vm !== null ? r4(geo.vm) : null,
      rhoMin: r4(geo.rhoMin), rhoMax: r4(geo.rhoMax),
      linkColor, torusColor, clairautColor, axisColor, frameColor,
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
