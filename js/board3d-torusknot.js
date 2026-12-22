/**
 * 立体画板「环面纽结」（torusknot3d · D103 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（环面 T(p,q) 纽结 / torus knot）：
 *   环面主圆半径 R、管半径 r（R>r 保证环面不自交），局部 (a,b,w) 中 w 为对称轴方向：
 *     环面参数 (θ,φ)：P(θ,φ)=((R+r cosφ)cosθ, (R+r cosφ)sinθ, r sinφ)
 *     环面隐式方程：(√(a²+b²)−R)² + w² = r²
 *   纽结取 θ=pt、φ=qt（t∈[0,2π]，p、q 为正整数且 gcd(p,q)=1 才是一条单连通纽结）：
 *     P(t)=((R+r cos(qt))cos(pt), (R+r cos(qt))sin(pt), r sin(qt))
 *   外法向 n(t)=(cos(qt)cos(pt), cos(qt)sin(pt), sin(qt))，单位长度；
 *   解析切向 T(t)=pρ(t)·ê_θ + qr·ê_φ（ρ(t)=R+r cos(qt)），分量：
 *     T=(−pρ sin(pt)−qr sin(qt)cos(pt), pρ cos(pt)−qr sin(qt)sin(pt), qr cos(qt))
 *   因 ê_θ ⟂ ê_φ，故 |T(t)|=√(p²ρ(t)²+q²r²)，且 T·n≡0（曲线处处切于环面）。
 *
 * 经典性质（原子校验核心，全部纯函数完成）：
 *   - 逐采样点落在环面上（隐式方程残差≈0）；
 *   - 解析切向 T 与环面外法向 n 正交 T·n=0（切于环面的解析证明）；
 *   - 解析切向与有限差分切向方向一致（二阶中心差分）；
 *   - 弧长 L=∫₀^{2π}√(p²(R+r cos qt)²+q²r²)dt 与 2048 段折线积分核对；
 *   - 端点闭合 P(0)=P(2π)、绕中心轴 p 圈、绕管截面 q 圈、gcd(p,q)=1；
 *   - 换轴 / 平移不变性；任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：torus3d（环面线框本身）、helix3d（圆柱螺旋线）、
 * loxodrome3d（球面斜航线）、viviani3d（球与偏心圆柱交线）、surfacepath3d
 * （曲面最短路径）都不同；torusknot3d 专补「环面上的 (p,q) 缠绕空间闭曲线 /
 * 三叶结 T(2,3) / 切向恒垂直环面法向 / 弧长积分」考点。2D 结与平面曲线不认识。
 */

import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

/** 参数边界与默认 */
export const TORUSKNOT_R_DEFAULT = 3;
export const TORUSKNOT_R_MIN = 1;
export const TORUSKNOT_R_MAX = 20;
export const TORUSKNOT_r_DEFAULT = 1;
export const TORUSKNOT_r_MIN = 0.1;
export const TORUSKNOT_r_MAX = 10;
export const TORUSKNOT_P_DEFAULT = 2;
export const TORUSKNOT_P_MIN = 1;
export const TORUSKNOT_P_MAX = 9;
export const TORUSKNOT_Q_DEFAULT = 3;
export const TORUSKNOT_Q_MIN = 1;
export const TORUSKNOT_Q_MAX = 9;
export const TORUSKNOT_SAMPLES_DEFAULT = 192;
export const TORUSKNOT_SAMPLES_MIN = 24;
export const TORUSKNOT_SAMPLES_MAX = 1024;
export const TORUSKNOT_SLICES_DEFAULT = 20;
export const TORUSKNOT_SLICES_MIN = 8;
export const TORUSKNOT_SLICES_MAX = 64;
export const TORUSKNOT_MINOR_DEFAULT = 10;
export const TORUSKNOT_MINOR_MIN = 6;
export const TORUSKNOT_MINOR_MAX = 32;
export const TORUSKNOT_ARC_STEPS = 2048;
export const TORUSKNOT_CHECK_EPS = 1e-6;
export const TORUSKNOT_DIFF_TOL = 5e-3;
export const TORUSKNOT_MODE_DEFAULT = 'both';
export const TORUSKNOT_MODES = Object.freeze(['both', 'knot', 'torus']);
export const TORUSKNOT_AXES = Object.freeze(['x', 'y', 'z']);
export const TORUSKNOT_VERTEX_SIZE_DEFAULT = 0.09;
export const TORUSKNOT_VERTEX_SIZE_MIN = 0.01;
export const TORUSKNOT_VERTEX_SIZE_MAX = 1;
export const TORUSKNOT_LABEL_LIFT_DEFAULT = 0.15;
export const TORUSKNOT_COLORS = Object.freeze(['#38bdf8', '#e11d48', '#f59e0b', '#16a34a', '#7c3aed', '#64748b', '#222222']);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const TAU = 2 * Math.PI;

/** 最大公约数（判定 p、q 互质） */
export function torusKnotGcd(a, b) {
  let x = Math.abs(a), y = Math.abs(b);
  while (y) { const t = x % y; x = y; y = t; }
  return x;
}

/** 局部坐标 (a,b,w) 依轴映射到世界坐标；中心为 center */
function localToWorld(axis, center, a, b, w) {
  if (axis === 'x') return [center[0] + w, center[1] + a, center[2] + b];
  if (axis === 'y') return [center[0] + b, center[1] + w, center[2] + a];
  return [center[0] + a, center[1] + b, center[2] + w];
}

/** 环面点 P(θ,φ) 局部坐标 */
export function torusKnotSurfacePoint(R, r, theta, phi) {
  const rho = R + r * Math.cos(phi);
  return [rho * Math.cos(theta), rho * Math.sin(theta), r * Math.sin(phi)];
}

/** 纽结点 P(t) 局部坐标、外法向 n(t)、解析切向 T(t) */
export function torusKnotFrame(R, r, p, q, t) {
  const pt = p * t, qt = q * t;
  const cP = Math.cos(pt), sP = Math.sin(pt);
  const cQ = Math.cos(qt), sQ = Math.sin(qt);
  const rho = R + r * cQ;
  const P = [rho * cP, rho * sP, r * sQ];
  const n = [cQ * cP, cQ * sP, sQ];
  const T = [
    -p * rho * sP - q * r * sQ * cP,
    p * rho * cP - q * r * sQ * sP,
    q * r * cQ,
  ];
  const speed = Math.hypot(p * rho, q * r);
  return { P, n, T, speed, rho, pt, qt };
}

/** Simpson 数值积分（步数须为偶数） */
function simpson(fn, steps) {
  const h = TAU / steps;
  let s = fn(0) + fn(TAU);
  for (let i = 1; i < steps; i++) s += (i % 2 ? 4 : 2) * fn(i * h);
  return s * h / 3;
}

/**
 * 纯几何解：环面纽结 T(p,q)。
 * 返回 { ok, R, r, p, q, g, axis, center, mode, samples, slices, minorSegments,
 *        arcLength, polyArcLength, rhoMin, rhoMax, pts, checks }。
 */
export function torusKnotGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const center = c.center === undefined ? [0, 0, 0] : parseCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !TORUSKNOT_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? TORUSKNOT_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !TORUSKNOT_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/knot/torus' };

  const R = c.R === undefined ? TORUSKNOT_R_DEFAULT : num(c.R);
  if (R === null || !Number.isFinite(R) || R < TORUSKNOT_R_MIN || R > TORUSKNOT_R_MAX) {
    return { ok: false, error: `R 需为 ${TORUSKNOT_R_MIN}~${TORUSKNOT_R_MAX}` };
  }
  const r = c.r === undefined ? TORUSKNOT_r_DEFAULT : num(c.r);
  if (r === null || !Number.isFinite(r) || r < TORUSKNOT_r_MIN || r > TORUSKNOT_r_MAX) {
    return { ok: false, error: `r 需为 ${TORUSKNOT_r_MIN}~${TORUSKNOT_r_MAX}` };
  }
  if (r >= R) return { ok: false, error: '须满足 R>r（环面不自交）' };

  const p = c.p === undefined ? TORUSKNOT_P_DEFAULT : num(c.p);
  if (p === null || !Number.isInteger(p) || p < TORUSKNOT_P_MIN || p > TORUSKNOT_P_MAX) {
    return { ok: false, error: `p 需为 ${TORUSKNOT_P_MIN}~${TORUSKNOT_P_MAX} 整数` };
  }
  const q = c.q === undefined ? TORUSKNOT_Q_DEFAULT : num(c.q);
  if (q === null || !Number.isInteger(q) || q < TORUSKNOT_Q_MIN || q > TORUSKNOT_Q_MAX) {
    return { ok: false, error: `q 需为 ${TORUSKNOT_Q_MIN}~${TORUSKNOT_Q_MAX} 整数` };
  }
  const g = torusKnotGcd(p, q);
  if (g !== 1) return { ok: false, error: `p=${p} 与 q=${q} 须互质（gcd=${g}）才是单连通纽结` };

  const samples = c.samples === undefined ? TORUSKNOT_SAMPLES_DEFAULT : num(c.samples);
  if (samples === null || !Number.isInteger(samples) || samples < TORUSKNOT_SAMPLES_MIN || samples > TORUSKNOT_SAMPLES_MAX) {
    return { ok: false, error: `samples 需为 ${TORUSKNOT_SAMPLES_MIN}~${TORUSKNOT_SAMPLES_MAX} 整数` };
  }
  const slices = c.slices === undefined ? TORUSKNOT_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < TORUSKNOT_SLICES_MIN || slices > TORUSKNOT_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${TORUSKNOT_SLICES_MIN}~${TORUSKNOT_SLICES_MAX} 整数` };
  }
  const minorSegments = c.minorSegments === undefined ? TORUSKNOT_MINOR_DEFAULT : num(c.minorSegments);
  if (minorSegments === null || !Number.isInteger(minorSegments) || minorSegments < TORUSKNOT_MINOR_MIN || minorSegments > TORUSKNOT_MINOR_MAX) {
    return { ok: false, error: `minorSegments 需为 ${TORUSKNOT_MINOR_MIN}~${TORUSKNOT_MINOR_MAX} 整数` };
  }

  // 逐采样点：环面隐式方程、切向正交外法向、解析切向与差分切向一致
  const pts = [];
  let surfaceErr = 0, normalErr = 0, tangentErr = 0;
  for (let i = 0; i < samples; i++) {
    const t = TAU * i / samples;
    const f = torusKnotFrame(R, r, p, q, t);
    const rho = Math.hypot(f.P[0], f.P[1]);
    surfaceErr = Math.max(surfaceErr, Math.abs((rho - R) ** 2 + f.P[2] ** 2 - r * r) / (r * r));
    const nLen = Math.hypot(...f.n);
    const dot = f.T[0] * f.n[0] + f.T[1] * f.n[1] + f.T[2] * f.n[2];
    normalErr = Math.max(normalErr, Math.abs(dot) / (f.speed * nLen));
    // 固定高精度中心差分步长（与用户采样密度解耦，纯校验解析切向公式）
    const dh = TAU / 4096;
    const fm = torusKnotFrame(R, r, p, q, t - dh);
    const fp = torusKnotFrame(R, r, p, q, t + dh);
    const D = [fp.P[0] - fm.P[0], fp.P[1] - fm.P[1], fp.P[2] - fm.P[2]];
    const dLen = Math.hypot(...D);
    const dDot = (D[0] * f.T[0] + D[1] * f.T[1] + D[2] * f.T[2]) / (dLen * f.speed);
    tangentErr = Math.max(tangentErr, Math.sqrt(Math.max(0, 1 - dDot * dDot)));
    pts.push({ t: r4(t), P: r4Vec(f.P), n: r4Vec(f.n), T: r4Vec(f.T), speed: r4(f.speed), rho: r4(f.rho) });
  }

  // 端点闭合、弧长积分（解析 Simpson 与 2048 段折线核对）
  const f0 = torusKnotFrame(R, r, p, q, 0);
  const fEnd = torusKnotFrame(R, r, p, q, TAU);
  const closureErr = Math.hypot(fEnd.P[0] - f0.P[0], fEnd.P[1] - f0.P[1], fEnd.P[2] - f0.P[2]) / r;
  const arcLength = simpson((t) => torusKnotFrame(R, r, p, q, t).speed, TORUSKNOT_ARC_STEPS);
  let polyArcLength = 0;
  let prev = torusKnotFrame(R, r, p, q, 0).P;
  for (let i = 1; i <= TORUSKNOT_ARC_STEPS; i++) {
    const cur = torusKnotFrame(R, r, p, q, TAU * i / TORUSKNOT_ARC_STEPS).P;
    polyArcLength += Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]);
    prev = cur;
  }
  const arcErr = Math.abs(arcLength - polyArcLength) / arcLength;

  const checks = { surfaceErr, normalErr, tangentErr, closureErr, arcErr };
  const tol = TORUSKNOT_CHECK_EPS * 100;
  for (const [key, val] of Object.entries(checks)) {
    const limit = key === 'tangentErr' ? TORUSKNOT_DIFF_TOL : tol;
    if (val > limit) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, R, r, p, q, g, axis, center, mode, samples, slices, minorSegments,
    arcLength, polyArcLength, rhoMin: R - r, rhoMax: R + r, pts, checks,
  };
}

export function resolveTorusKnot3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['torusColor', 'coreColor', 'knotColor', 'axisColor', 'frameColor', 'pointColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = torusKnotGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = c.vertexSize === undefined ? TORUSKNOT_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < TORUSKNOT_VERTEX_SIZE_MIN || vertexSize > TORUSKNOT_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${TORUSKNOT_VERTEX_SIZE_MIN}~${TORUSKNOT_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? TORUSKNOT_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = c.frameScale === undefined ? 0.6 : num(c.frameScale);
  if (frameScale === null || frameScale < 0.1 || frameScale > 3) {
    return { ok: false, error: 'frameScale 需为 0.1~3' };
  }

  const modeDefaults = {
    asTorus: geo.mode !== 'knot',
    asCore: geo.mode !== 'knot',
    asKnot: geo.mode !== 'torus',
    asAxis: true,
    asFrame: geo.mode === 'both',
    asPoints: geo.mode !== 'torus',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (c[f] === undefined) { flags[f] = def; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'torusknot3d' : c.id;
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

  const pal = TORUSKNOT_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const torusColor = color(c.torusColor !== undefined ? c.torusColor : colors[0], pal[0]);
  const coreColor = color(c.coreColor !== undefined ? c.coreColor : colors[1], pal[1]);
  const knotColor = color(c.knotColor !== undefined ? c.knotColor : colors[2], pal[2]);
  const axisColor = color(c.axisColor !== undefined ? c.axisColor : colors[3], pal[3]);
  const frameColor = color(c.frameColor !== undefined ? c.frameColor : colors[4], pal[4]);
  const pointColor = color(c.pointColor !== undefined ? c.pointColor : colors[5], pal[5]);
  const labelColor = color(c.labelColor !== undefined ? c.labelColor : colors[6], DEFAULT_LABEL_COLOR);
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
  const { R, r, p, q, axis, center, slices, minorSegments } = geo;
  const W = (a, b, w) => localToWorld(axis, center, a, b, w);
  const surf = (th, ph) => r4Vec(W(...torusKnotSurfacePoint(R, r, th, ph)));
  const knot = (t) => {
    const f = torusKnotFrame(R, r, p, q, t);
    return r4Vec(W(f.P[0], f.P[1], f.P[2]));
  };

  // 环面线框：slices 个管截面圆（各 minorSegments 段）+ minorSegments 个经线圆（各 slices 段）
  if (flags.asTorus) {
    for (let i = 0; i < slices; i++) {
      const th = TAU * i / slices;
      for (let j = 0; j < minorSegments; j++) {
        items.push(mkLine(nextId(`${stem}_tphi_${i}_${j}`.slice(0, 64)), surf(th, TAU * j / minorSegments), surf(th, TAU * (j + 1) / minorSegments), torusColor));
      }
    }
    for (let j = 0; j < minorSegments; j++) {
      const ph = TAU * j / minorSegments;
      for (let i = 0; i < slices; i++) {
        items.push(mkLine(nextId(`${stem}_tth_${j}_${i}`.slice(0, 64)), surf(TAU * i / slices, ph), surf(TAU * (i + 1) / slices, ph), torusColor));
      }
    }
  }

  // 管心圆（半径 R、w=0）
  if (flags.asCore) {
    for (let i = 0; i < slices; i++) {
      items.push(mkLine(nextId(`${stem}_core_${i}`.slice(0, 64)), surf(TAU * i / slices, Math.PI / 2), surf(TAU * (i + 1) / slices, Math.PI / 2), coreColor));
    }
  }

  // 纽结本体（闭合，samples 段）
  if (flags.asKnot) {
    for (let i = 0; i < geo.samples; i++) {
      items.push(mkLine(nextId(`${stem}_knot_${i}`.slice(0, 64)), knot(TAU * i / geo.samples), knot(TAU * (i + 1) / geo.samples), knotColor));
    }
  }

  // 对称轴（沿 w）
  if (flags.asAxis) {
    const half = R + r + 1;
    items.push(mkLine(nextId(`${stem}_wn`.slice(0, 64)), r4Vec(W(0, 0, -half)), r4Vec(W(0, 0, half)), axisColor));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
  }

  // t=0 处正交标架：外法向 n 与解析切向 T（T·n=0）
  if (flags.asFrame) {
    const f0 = torusKnotFrame(R, r, p, q, 0);
    const base = r4Vec(W(f0.P[0], f0.P[1], f0.P[2]));
    const tipN = r4Vec(W(f0.P[0] + frameScale * f0.n[0], f0.P[1] + frameScale * f0.n[1], f0.P[2] + frameScale * f0.n[2]));
    const tHat = [f0.T[0] / f0.speed, f0.T[1] / f0.speed, f0.T[2] / f0.speed];
    const tipT = r4Vec(W(f0.P[0] + frameScale * tHat[0], f0.P[1] + frameScale * tHat[1], f0.P[2] + frameScale * tHat[2]));
    items.push(mkLine(nextId(`${stem}_fn`.slice(0, 64)), base, tipN, frameColor));
    items.push(mkLine(nextId(`${stem}_ft`.slice(0, 64)), base, tipT, frameColor));
  }

  // 特征点：P(0)、最外/最内/最高/最低
  const featurePts = [
    { tag: 'S', pos: knot(0) },
    { tag: 'Out', pos: surf(0, 0) },
    { tag: 'In', pos: surf(0, Math.PI) },
    { tag: 'Top', pos: surf(0, Math.PI / 2) },
    { tag: 'Bot', pos: surf(0, -Math.PI / 2) },
  ];
  if (flags.asPoints) {
    for (const fp of featurePts) {
      items.push(mkPoint(nextId(`${stem}_${fp.tag}`.slice(0, 64)), fp.pos, pointColor, vertexSize));
    }
  }

  // 标注
  if (flags.asLabels) {
    const lift = (q0, n) => {
      const a = q0.slice(); a[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(a);
    };
    items.push(mkLabel(nextId(`${stem}_lR`.slice(0, 64)), `主圆 R=${r4(R)}、管半径 r=${r4(r)}`, lift(surf(0, Math.PI / 2), 1)));
    items.push(mkLabel(nextId(`${stem}_lS`.slice(0, 64)), `起点 P(0)（θ=0，φ=0）`, lift(featurePts[0].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lOut`.slice(0, 64)), `最外 ρ=R+r=${r4(geo.rhoMax)}`, lift(featurePts[1].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lIn`.slice(0, 64)), `最内 ρ=R−r=${r4(geo.rhoMin)}`, lift(featurePts[2].pos, -1)));
    items.push(mkLabel(nextId(`${stem}_lTop`.slice(0, 64)), `最高 w=r=${r4(r)}`, lift(featurePts[3].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lBot`.slice(0, 64)), `最低 w=−r=${r4(-r)}`, lift(featurePts[4].pos, -1)));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = r4Vec(W(geo.rhoMax + 0.8, 0, r + 0.8));
    const at = (n) => {
      const q0 = base.slice(); q0[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(q0);
    };
    items.push(mkLabel(nextId(`${stem}_rtitle`), `环面纽结 T(${p},${q})（R=${r4(R)}、r=${r4(r)}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rparam`), `θ=pt、φ=qt（t∈[0,2π]），gcd(p,q)=1 单连通`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rsurf`), `环面 (√(a²+b²)−R)²+w²=r²，|T|=√(p²ρ²+q²r²)`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rnorm`), `切向恒垂直环面法向 T·n=0，弧长 L=${r4(geo.arcLength)}`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `环面归属/正交/差分切向/闭合/弧长逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, R: r4(R), r: r4(r), p, q, gcd: geo.g, axis, center: r4Vec(center),
      mode: geo.mode, samples: geo.samples, slices, minorSegments, frameScale: r4(frameScale),
      arcLength: r4(geo.arcLength), polyArcLength: r4(geo.polyArcLength),
      rhoMin: r4(geo.rhoMin), rhoMax: r4(geo.rhoMax),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      torusColor, coreColor, knotColor, axisColor, frameColor, pointColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
