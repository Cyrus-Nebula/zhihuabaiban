/**
 * 立体画板「Hopf 纤维族 / Hopf fibration 的立体投影」（hopffibration3d · D141 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（S³_R 上的 Hopf 纤维经从北极 N=(0,0,0,R) 的立体投影落入 R³）：
 *   S³_R = {(x₁,x₂,x₃,x₄) : x₁²+x₂²+x₃²+x₄² = R²}，记 z₁=x₁+i·x₂、z₂=x₃+i·x₄；
 *   Hopf 映射 h(z₁,z₂) = (2 z₁ z̄₂ / R², (|z₁|²−|z₂|²)/R²) ∈ S²（前两分量为复数的实虚部）；
 *   纤维 h⁻¹(η) = { e^{iθ}·(z₁⁰,z₂⁰) : θ∈[0,2π) } 是 S³_R 上半径 R 的大圆（复直线与 S³ 的交）。
 *
 *   立体投影 σ(x) = R·(x₁,x₂,x₃)/(R−x₄)，逆映射
 *     σ⁻¹(P) = ( 2R²P/(|P|²+R²), R(|P|²−R²)/(|P|²+R²) )。
 *
 *   复直线 {λ·(a+ib, c+id)} 等价于过原点的两个实超平面 A·x=0、B·x=0：
 *     A = (c, d, −a, −b)，B = (−d, c, b, −a)，|A|=|B|=1、A·B=0。
 *   把 A·x=0 用 σ⁻¹ 反代并在 R³ 中整理：
 *     α₄|P|² + 2R(α₁X+α₂Y+α₃Z) − α₄R² = 0，
 *   故 α₄≠0 时为球面（中心 −R·α'/α₄、半径 R/|α₄|），α₄=0 时为过原点平面。
 *   两曲面的交即 Hopf 纤维的像：除南极 η=(0,0,−1) 过投影极 N 投为 z 轴直线外，
 *   其余每条纤维投为一条真圆（圆心 O、半径 ρ、圆平面法向 n 由两球交闭式给出）。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. Hopf 映射守恒：h(σ⁻¹(P(θ))) = η，逐点残差 < 1e-9；
 *   2. 大圆性：|x(θ)| = R、θ 周期 2π、复共线方程 A·x=B·x=0 残差 < 1e-9；
 *   3. 解析圆/直线闭式：每条像曲线上 128 个采样点到解析圆心距离 = 半径、
 *      且 (P−O)·n = 0，残差 < 1e-9；
 *   4. 任意两条 Hopf 纤维在 R³ 中不相交且链接数绝对值为 1（圆盘交数判据：
 *      一条纤维所围圆盘与另一条纤维恰有 1 个交点），这是 Hopf 映射的标志性拓扑性质；
 *   5. 与 Villarceau 圆（villarceau3d，环面上的双族圆）、Torus 结/链
 *      （torusknot3d / toruslink3d）及 4D 正多胞体 Schlegel 投影严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

export const HOPF_RADIUS_DEFAULT = 1;
export const HOPF_RADIUS_MIN = 0.5;
export const HOPF_RADIUS_MAX = 4;
export const HOPF_LAT_STEPS_DEFAULT = 3;
export const HOPF_LAT_STEPS_MIN = 1;
export const HOPF_LAT_STEPS_MAX = 6;
export const HOPF_LON_STEPS_DEFAULT = 6;
export const HOPF_LON_STEPS_MIN = 2;
export const HOPF_LON_STEPS_MAX = 12;
export const HOPF_SEGMENTS_DEFAULT = 48;
export const HOPF_SEGMENTS_MIN = 16;
export const HOPF_SEGMENTS_MAX = 128;
export const HOPF_BASE_RADIUS_DEFAULT = 0.32;
export const HOPF_BASE_RADIUS_MIN = 0.05;
export const HOPF_BASE_RADIUS_MAX = 1.5;
export const HOPF_FRAME_SCALE_DEFAULT = 0.35;
export const HOPF_FRAME_SCALE_MIN = 0.05;
export const HOPF_FRAME_SCALE_MAX = 2;
export const HOPF_VERTEX_SIZE_DEFAULT = 0.09;
export const HOPF_VERTEX_SIZE_MIN = 0.01;
export const HOPF_VERTEX_SIZE_MAX = 1;
export const HOPF_LABEL_LIFT_DEFAULT = 0.15;
/** 中间纬圈的极角带 [30°, 120°]：避开投影极附近使纤维圆半径有界。 */
export const HOPF_PHI_MIN = Math.PI / 6;
export const HOPF_PHI_MAX = (2 * Math.PI) / 3;
/** 南极直线纤维（过投影极 N）的绘制半长系数。 */
export const HOPF_LINE_HALF_LENGTH = 4;
export const HOPF_TOL = 1e-9;
export const HOPF_MODE_DEFAULT = 'both';
export const HOPF_MODES = Object.freeze(['both', 'fibers', 'analysis']);
export const HOPF_AXES = Object.freeze(['x', 'y', 'z']);
export const HOPF_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#22c55e', '#f59e0b', '#7c3aed', '#64748b', '#222222',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/* ---------- S³、Hopf 映射与立体投影 ---------- */

/** Hopf 映射 h : S³_R → S²，返回 [η₁, η₂, η₃]。 */
export function hopfMap4(x1, x2, x3, x4, R) {
  const s = R * R;
  return [
    (2 * (x1 * x3 + x2 * x4)) / s,
    (2 * (x2 * x3 - x1 * x4)) / s,
    (x1 * x1 + x2 * x2 - x3 * x3 - x4 * x4) / s,
  ];
}

/** 给定 η ∈ S²，构造纤维代表元 (a,b,c,d) = (Re z₁⁰, Im z₁⁰, Re z₂⁰, Im z₂⁰) ∈ S³。 */
export function hopfBasePoint(eta) {
  const e3 = Math.max(-1, Math.min(1, eta[2]));
  const r1 = Math.sqrt((1 + e3) / 2);
  const r2 = Math.sqrt((1 - e3) / 2);
  const phi = Math.atan2(eta[1], eta[0]);
  return [r1 * Math.cos(phi), r1 * Math.sin(phi), r2, 0];
}

/** 纤维上参数点 e^{iθ}·(z₁⁰,z₂⁰) ∈ S³_R。 */
export function hopfFiberPoint4(base, theta, R) {
  const [a, b, c, d] = base;
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  return [R * (a * ct - b * st), R * (a * st + b * ct), R * (c * ct - d * st), R * (c * st + d * ct)];
}

/** 从北极 N=(0,0,0,R) 到赤道超平面 x₄=0 的立体投影。 */
export function hopfStereoProject(p4, R) {
  const t = R / (R - p4[3]);
  return [t * p4[0], t * p4[1], t * p4[2]];
}

/** 立体投影逆映射 σ⁻¹ : R³ → S³_R \{N}。 */
export function hopfStereoInverse(P, R) {
  const q = dot3(P, P);
  const den = q + R * R;
  return [
    (2 * R * R * P[0]) / den,
    (2 * R * R * P[1]) / den,
    (2 * R * R * P[2]) / den,
    (R * (q - R * R)) / den,
  ];
}

/** 复直线 z₁ z₂⁰ − z₂ z₁⁰ = 0 的两个正交实超平面法向 A、B（实部与虚部）。 */
export function hopfComplexLineNormals(base) {
  const [a, b, c, d] = base;
  return [[c, -d, -a, b], [d, c, -b, -a]];
}

/**
 * 过原点的实超平面 n·x=0 在立体投影下的像曲面：
 *   α₄≠0 ⇒ 球面（center = −R·α'/α₄，radius = R/|α₄|）；
 *   α₄=0 ⇒ 过原点平面（normal = α'/|α'|）。
 */
export function hopfProjectedSurface(n, R) {
  const [a1, a2, a3, a4] = n;
  if (Math.abs(a4) > 1e-9) {
    return { kind: 'sphere', center: [-R * a1 / a4, -R * a2 / a4, -R * a3 / a4], radius: R / Math.abs(a4) };
  }
  const len = Math.hypot(a1, a2, a3);
  return { kind: 'plane', normal: [a1 / len, a2 / len, a3 / len] };
}

/** 两投影曲面（球/平面）求交：真圆 {isLine:false, center, radius, normal} 或直线 {isLine:true, dir}。 */
export function hopfIntersectSurfaces(sA, sB) {
  if (sA.kind === 'plane' && sB.kind === 'plane') {
    const d = cross3(sA.normal, sB.normal);
    const len = norm3(d);
    return { isLine: true, dir: mul3(d, 1 / len) };
  }
  if (sA.kind === 'sphere' && sB.kind === 'sphere') {
    const dv = sub3(sB.center, sA.center);
    const dist = norm3(dv);
    const u = mul3(dv, 1 / dist);
    const x = (sA.radius * sA.radius - sB.radius * sB.radius + dist * dist) / (2 * dist);
    const center = add3(sA.center, mul3(u, x));
    const radius = Math.sqrt(Math.max(0, sA.radius * sA.radius - x * x));
    return { isLine: false, center, radius, normal: u };
  }
  const pl = sA.kind === 'plane' ? sA : sB;
  const sp = sA.kind === 'sphere' ? sA : sB;
  const signed = dot3(pl.normal, sp.center);
  const center = sub3(sp.center, mul3(pl.normal, signed));
  const radius = Math.sqrt(Math.max(0, sp.radius * sp.radius - signed * signed));
  return { isLine: false, center, radius, normal: pl.normal.slice() };
}

/** Hopf 纤维立体投影的解析闭式：圆或直线，并附投影球/平面与正交圆基 (e1,e2)。 */
export function hopfProjectedCircle(base, R) {
  const [A, B] = hopfComplexLineNormals(base);
  const sA = hopfProjectedSurface(A, R);
  const sB = hopfProjectedSurface(B, R);
  const hit = hopfIntersectSurfaces(sA, sB);
  if (hit.isLine) {
    return { ...hit, surfaceA: sA, surfaceB: sB, e1: null, e2: null };
  }
  const n = hit.normal;
  const tmp = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const e1 = cross3(n, tmp);
  const e1n = norm3(e1);
  const u = mul3(e1, 1 / e1n);
  const v = cross3(n, u);
  return { ...hit, surfaceA: sA, surfaceB: sB, e1: u, e2: v };
}

/** 纤维投影采样点；南极直线纤维返回 null（以直线段绘制）。 */
export function hopfFiberSamples(base, R, segments) {
  const [a, b] = base;
  if (a * a + b * b < 1e-12) return null;
  const out = [];
  for (let k = 0; k < segments; k++) {
    const theta = (2 * Math.PI * k) / segments;
    out.push(hopfStereoProject(hopfFiberPoint4(base, theta, R), R));
  }
  return out;
}

/* ---------- S² 基点与链接数判据 ---------- */

/** 生成 Hopf 映射基球上的 η 点集：北极、南极与 latSteps 层 × lonSteps 个中间点。 */
export function hopfEtaSamples(latSteps, lonSteps) {
  const out = [{ eta: [0, 0, 1], name: 'N', kind: 'north' }];
  for (let k = 1; k <= latSteps; k++) {
    const phi = HOPF_PHI_MIN + ((HOPF_PHI_MAX - HOPF_PHI_MIN) * k) / (latSteps + 1);
    for (let j = 0; j < lonSteps; j++) {
      const psi = (2 * Math.PI * j) / lonSteps;
      out.push({
        eta: [Math.sin(phi) * Math.cos(psi), Math.sin(phi) * Math.sin(psi), Math.cos(phi)],
        name: `L${k}_${j}`,
        kind: 'lat',
      });
    }
  }
  out.push({ eta: [0, 0, -1], name: 'S', kind: 'south' });
  return out;
}

const rhoJDot = (e, n, rho) => rho * dot3(e, n);

/**
 * 圆盘交数判据：圆 i 所围圆盘与纤维 j 的交点数（Hopf 纤维恒为 1）。
 * 若 i 为直线纤维则返回 null，调用方需交换 i/j 后再判。
 */
export function hopfDiskIntersectionCount(circleI, circleJ) {
  if (circleI.isLine) return null;
  const { center: O, radius: rho, normal: n } = circleI;
  const pointInDisk = (P) => Math.hypot(P[0] - O[0], P[1] - O[1], P[2] - O[2]) <= rho + 1e-6;
  if (circleJ.isLine) {
    const den = dot3(circleJ.dir, n);
    const t = dot3(O, n) / den;
    return pointInDisk(mul3(circleJ.dir, t)) ? 1 : 0;
  }
  // 求圆 j 上满足 (P(θ)−O)·n = 0 的 θ：A cosθ + B sinθ + C = 0
  const A = rhoJDot(circleJ.e1, n, circleJ.radius);
  const B = rhoJDot(circleJ.e2, n, circleJ.radius);
  const C = dot3(sub3(circleJ.center, O), n);
  const M = Math.hypot(A, B);
  if (M < 1e-12) return Math.abs(C) < 1e-9 && norm3(O) <= rho + 1e-6 ? 2 : 0;
  if (Math.abs(C) > M + 1e-9) return 0;
  const ratio = Math.max(-1, Math.min(1, -C / M));
  const phi = Math.acos(ratio);
  const base = Math.atan2(B, A);
  let count = 0;
  for (const theta of [base + phi, base - phi]) {
    const P = add3(
      circleJ.center,
      add3(mul3(circleJ.e1, circleJ.radius * Math.cos(theta)), mul3(circleJ.e2, circleJ.radius * Math.sin(theta))),
    );
    if (pointInDisk(P)) count++;
  }
  return count;
}

/** 两条 Hopf 纤维的链接数绝对值（双向圆盘交数一致且为 1 时返回 1，否则 0）。 */
export function hopfLinkingMagnitude(circleI, circleJ) {
  const c1 = circleI.isLine ? hopfDiskIntersectionCount(circleJ, circleI) : hopfDiskIntersectionCount(circleI, circleJ);
  const c2 = circleJ.isLine ? hopfDiskIntersectionCount(circleI, circleJ) : hopfDiskIntersectionCount(circleJ, circleI);
  return c1 === 1 && c2 === 1 ? 1 : 0;
}

/* ---------- 几何装配与原子校验 ---------- */

export function hopfGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const c = cmd;

  const radius = c.radius === undefined ? HOPF_RADIUS_DEFAULT : num(c.radius);
  if (radius === null || radius < HOPF_RADIUS_MIN || radius > HOPF_RADIUS_MAX) {
    return { ok: false, error: `radius 需为 ${HOPF_RADIUS_MIN}~${HOPF_RADIUS_MAX}` };
  }
  const latSteps = c.latSteps === undefined ? HOPF_LAT_STEPS_DEFAULT : num(c.latSteps);
  if (latSteps === null || !Number.isInteger(latSteps) || latSteps < HOPF_LAT_STEPS_MIN || latSteps > HOPF_LAT_STEPS_MAX) {
    return { ok: false, error: `latSteps 需为 ${HOPF_LAT_STEPS_MIN}~${HOPF_LAT_STEPS_MAX} 的整数` };
  }
  const lonSteps = c.lonSteps === undefined ? HOPF_LON_STEPS_DEFAULT : num(c.lonSteps);
  if (lonSteps === null || !Number.isInteger(lonSteps) || lonSteps < HOPF_LON_STEPS_MIN || lonSteps > HOPF_LON_STEPS_MAX) {
    return { ok: false, error: `lonSteps 需为 ${HOPF_LON_STEPS_MIN}~${HOPF_LON_STEPS_MAX} 的整数` };
  }
  const segments = c.segments === undefined ? HOPF_SEGMENTS_DEFAULT : num(c.segments);
  if (segments === null || !Number.isInteger(segments) || segments < HOPF_SEGMENTS_MIN || segments > HOPF_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${HOPF_SEGMENTS_MIN}~${HOPF_SEGMENTS_MAX} 的整数` };
  }
  const baseRadius = c.baseRadius === undefined ? HOPF_BASE_RADIUS_DEFAULT : num(c.baseRadius);
  if (baseRadius === null || baseRadius < HOPF_BASE_RADIUS_MIN || baseRadius > HOPF_BASE_RADIUS_MAX) {
    return { ok: false, error: `baseRadius 需为 ${HOPF_BASE_RADIUS_MIN}~${HOPF_BASE_RADIUS_MAX}` };
  }
  const frameScale = c.frameScale === undefined ? HOPF_FRAME_SCALE_DEFAULT : num(c.frameScale);
  if (frameScale === null || frameScale < HOPF_FRAME_SCALE_MIN || frameScale > HOPF_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${HOPF_FRAME_SCALE_MIN}~${HOPF_FRAME_SCALE_MAX}` };
  }
  const mode = c.mode === undefined ? HOPF_MODE_DEFAULT : c.mode;
  if (!HOPF_MODES.includes(mode)) return { ok: false, error: `mode 需为 ${HOPF_MODES.join('/')}` };
  const axis = c.axis === undefined ? 'z' : c.axis;
  if (!HOPF_AXES.includes(axis)) return { ok: false, error: `axis 需为 ${HOPF_AXES.join('/')}` };
  const center = c.center === undefined ? [0, 0, 0] : parseCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为 3 元有限数字数组' };

  const etaList = hopfEtaSamples(latSteps, lonSteps);
  const fibers = etaList.map((entry) => {
    const base = hopfBasePoint(entry.eta);
    const circle = hopfProjectedCircle(base, radius);
    const samples = hopfFiberSamples(base, radius, 128);
    return { ...entry, base, circle, samples };
  });

  // 原子守恒校验：Hopf 映射、S³ 大圆、复共线、逆投影、解析圆残差
  let maxHopfResidual = 0;
  let maxSphereResidual = 0;
  let maxComplexResidual = 0;
  let maxCircleResidual = 0;
  let maxPlaneResidual = 0;
  let circleCount = 0;
  let lineCount = 0;
  for (const f of fibers) {
    const [A, B] = hopfComplexLineNormals(f.base);
    if (f.circle.isLine) {
      lineCount++;
      continue;
    }
    circleCount++;
    const { center: O, radius: rho, normal: n } = f.circle;
    for (const P of f.samples) {
      const x = hopfStereoInverse(P, radius);
      const h = hopfMap4(x[0], x[1], x[2], x[3], radius);
      maxHopfResidual = Math.max(maxHopfResidual, Math.abs(h[0] - f.eta[0]), Math.abs(h[1] - f.eta[1]), Math.abs(h[2] - f.eta[2]));
      maxSphereResidual = Math.max(maxSphereResidual, Math.abs(Math.hypot(x[0], x[1], x[2], x[3]) - radius));
      maxComplexResidual = Math.max(maxComplexResidual, Math.abs(dot4(A, x)), Math.abs(dot4(B, x)));
      maxCircleResidual = Math.max(maxCircleResidual, Math.abs(Math.hypot(P[0] - O[0], P[1] - O[1], P[2] - O[2]) - rho));
      maxPlaneResidual = Math.max(maxPlaneResidual, Math.abs(dot3(sub3(P, O), n)));
    }
  }
  if (maxHopfResidual > HOPF_TOL || maxSphereResidual > HOPF_TOL || maxComplexResidual > HOPF_TOL
    || maxCircleResidual > HOPF_TOL || maxPlaneResidual > HOPF_TOL) {
    return { ok: false, error: 'Hopf 纤维解析守恒校验失败' };
  }

  // 任意两条纤维链接数为 1（双向圆盘交数校验）
  let allLinkingOne = true;
  let checkedPairs = 0;
  for (let i = 0; i < fibers.length; i++) {
    for (let j = i + 1; j < fibers.length; j++) {
      checkedPairs++;
      if (hopfLinkingMagnitude(fibers[i].circle, fibers[j].circle) !== 1) allLinkingOne = false;
    }
  }
  if (!allLinkingOne) return { ok: false, error: 'Hopf 纤维链接数校验失败' };

  let extent = 0;
  for (const f of fibers) {
    if (f.circle.isLine) extent = Math.max(extent, HOPF_LINE_HALF_LENGTH * radius);
    else extent = Math.max(extent, Math.hypot(f.circle.center[0], f.circle.center[1], f.circle.center[2]) + f.circle.radius);
  }

  return {
    ok: true, radius, latSteps, lonSteps, segments, baseRadius, frameScale, mode, axis, center,
    fibers, etaList, extent, fiberCount: fibers.length, circleCount, lineCount, checkedPairs,
    maxHopfResidual, maxSphereResidual, maxComplexResidual, maxCircleResidual, maxPlaneResidual,
    allLinkingOne,
  };
}

export function resolveHopfFibration3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'fiberColor', 'polarColor', 'baseColor', 'axisColor', 'frameColor', 'pointColor', 'labelColor',
  ];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = hopfGeometry(c);
  if (!geo.ok) return geo;

  const vertexSize = c.vertexSize === undefined ? HOPF_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < HOPF_VERTEX_SIZE_MIN || vertexSize > HOPF_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${HOPF_VERTEX_SIZE_MIN}~${HOPF_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? HOPF_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };

  const modeDefaults = {
    asFibers: true,
    asBase: geo.mode !== 'fibers',
    asAxis: geo.mode === 'both' || geo.mode === 'analysis',
    asFrame: geo.mode === 'both',
    asPoints: geo.mode !== 'fibers',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (c[f] === undefined) { flags[f] = def; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'hopffibration3d' : c.id;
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

  const pal = HOPF_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((p) => typeof p !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((p) => p.trim());
  }
  const fiberColor = color(c.fiberColor !== undefined ? c.fiberColor : colors[0], pal[0]);
  const polarColor = color(c.polarColor !== undefined ? c.polarColor : colors[1], pal[1]);
  const baseColor = color(c.baseColor !== undefined ? c.baseColor : colors[2], pal[2]);
  const axisColor = color(c.axisColor !== undefined ? c.axisColor : colors[3], pal[3]);
  const frameColor = color(c.frameColor !== undefined ? c.frameColor : colors[4], pal[4]);
  const labelColor = color(c.labelColor !== undefined ? c.labelColor : colors[6], DEFAULT_LABEL_COLOR);
  const pointColor = color(c.pointColor !== undefined ? c.pointColor : colors[5], pal[5]);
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
  const { radius, segments, baseRadius, frameScale, axis, center, fibers, extent } = geo;
  const W = (p) => r4Vec(localToWorld(axis, center, p[0], p[1], p[2]));

  // Hopf 纤维族：每条纬圈层同色，北极圆与南极直线用极色突出
  if (flags.asFibers) {
    fibers.forEach((f, idx) => {
      const layer = f.kind === 'lat' ? Number(f.name.split('_')[0].slice(1)) : 0;
      const col = f.kind === 'north' || f.kind === 'south'
        ? polarColor
        : fiberColor;
      const tag = `${f.name}_${idx}`;
      if (f.circle.isLine) {
        const L = HOPF_LINE_HALF_LENGTH * radius;
        const d = f.circle.dir;
        items.push(mkLine(nextId(`${stem}_fb_${tag}`), W(mul3(d, -L)), W(mul3(d, L)), col));
        return;
      }
      const pts = hopfFiberSamples(f.base, radius, segments);
      for (let k = 0; k < segments; k++) {
        items.push(mkLine(nextId(`${stem}_fb_${tag}_${k}_${layer}`), W(pts[k]), W(pts[(k + 1) % segments]), col));
      }
    });
  }

  // Hopf 基球 S² 参考线框（半径 baseRadius，表示 h: S³→S² 的像球与两极像点）
  const ringSteps = 32;
  if (flags.asBase) {
    for (let lat = 1; lat <= 3; lat++) {
      const phi = (Math.PI * lat) / 4;
      const r = baseRadius * Math.sin(phi);
      const z = baseRadius * Math.cos(phi);
      for (let k = 0; k < ringSteps; k++) {
        const t1 = (2 * Math.PI * k) / ringSteps;
        const t2 = (2 * Math.PI * (k + 1)) / ringSteps;
        items.push(mkLine(
          nextId(`${stem}_bs_lat${lat}_${k}`),
          W([r * Math.cos(t1), r * Math.sin(t1), z]),
          W([r * Math.cos(t2), r * Math.sin(t2), z]),
          baseColor,
        ));
      }
    }
    for (let lon = 0; lon < 4; lon++) {
      const psi = (Math.PI * lon) / 4;
      for (let k = 0; k < ringSteps; k++) {
        const t1 = (Math.PI * k) / ringSteps;
        const t2 = (Math.PI * (k + 1)) / ringSteps;
        items.push(mkLine(
          nextId(`${stem}_bs_lon${lon}_${k}`),
          W([baseRadius * Math.sin(t1) * Math.cos(psi), baseRadius * Math.sin(t1) * Math.sin(psi), baseRadius * Math.cos(t1)]),
          W([baseRadius * Math.sin(t2) * Math.cos(psi), baseRadius * Math.sin(t2) * Math.sin(psi), baseRadius * Math.cos(t2)]),
          baseColor,
        ));
      }
    }
  }

  const axisLen = Math.min(1.35 * radius, 5.4);
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`), W([0, 0, 0]), W([axisLen, 0, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, 0, 0]), W([0, axisLen, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, 0]), W([0, 0, axisLen]), axisColor));
  }

  // 北极纤维圆在 (R,0,0) 处的正交活动标架：切向、径向、圆平面法向
  if (flags.asFrame) {
    const s = frameScale * radius;
    const base = [radius, 0, 0];
    items.push(mkLine(nextId(`${stem}_ft`), W(base), W(add3(base, [0, s, 0])), frameColor));
    items.push(mkLine(nextId(`${stem}_fr`), W(base), W(add3(base, [s, 0, 0])), frameColor));
    items.push(mkLine(nextId(`${stem}_fn`), W(base), W(add3(base, [0, 0, s])), frameColor));
  }

  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_pN`), W([radius, 0, 0]), polarColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pS`), W([0, 0, 0]), pointColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pB`), W([0, 0, baseRadius]), baseColor, vertexSize));
  }

  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lN`), '北极圆 h⁻¹(0,0,1)：S³ 上大圆经立体投影成为半径 R 的圆 z=0', W([radius + lift, lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lS`), '南极直线 h⁻¹(0,0,−1)：唯一过投影极 N 的纤维，投影为 z 轴直线', W([lift, -lift, -HOPF_LINE_HALF_LENGTH * radius * 0.7])));
    items.push(mkLabel(nextId(`${stem}_lB`), 'Hopf 映射 h: S³→S² 把每条纤维映为基球上一点，任意两条纤维在 R³ 中链接数为 1', W([-baseRadius - lift, 0, baseRadius + lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `Hopf 纤维族 R=${r4(radius)}；S³_R: Σxᵢ²=R²，h(z₁,z₂)=(2z₁z̄₂/R², (|z₁|²−|z₂|²)/R²)∈S²`,
      `立体投影 σ(x)=R(x₁,x₂,x₃)/(R−x₄)；复直线 A·x=B·x=0 投为球面/平面交圆（南极纤维投为 z 轴直线）`,
      `纤维总数 ${fibers.length} = ${geo.circleCount} 条真圆 + ${geo.lineCount} 条直线；基 η 由 ${geo.latSteps} 层 × ${geo.lonSteps} 经向加两极给出`,
      `Hopf 映射守恒最大残差 ${geo.maxHopfResidual.toExponential(2)}；解析圆/平面残差 ${geo.maxCircleResidual.toExponential(2)} / ${geo.maxPlaneResidual.toExponential(2)}`,
      `全部 ${geo.checkedPairs} 对纤维双向圆盘交数均为 1（链接数 |Lk|=1），复共线残差 ${geo.maxComplexResidual.toExponential(2)}`,
      `视域半径≈${r4(extent)}；每条纤维采样 ${segments} 段，基球半径 ${r4(baseRadius)}`,
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], W([0, -0.12 * radius, (n + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      radius, latSteps: geo.latSteps, lonSteps: geo.lonSteps, segments, baseRadius, frameScale,
      mode: geo.mode, axis: geo.axis, itemCount: items.length, fiberCount: fibers.length,
      circleCount: geo.circleCount, lineCount: geo.lineCount, checkedPairs: geo.checkedPairs,
      maxHopfResidual: geo.maxHopfResidual, maxSphereResidual: geo.maxSphereResidual,
      maxComplexResidual: geo.maxComplexResidual, maxCircleResidual: geo.maxCircleResidual,
      maxPlaneResidual: geo.maxPlaneResidual, allLinkingOne: geo.allLinkingOne, extent: geo.extent,
    },
  };
}
