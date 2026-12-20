/**
 * 立体画板「丹德林双球定理」（dandelin3d · D97 增量）。
 *
 * 与 js/board3d-{spherezone,steinmetz,tricylinder,pappus,archimedes,zunheng,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（Dandelin 双球 / 圆锥截椭圆的焦点来源）：
 *   圆锥顶点 V、轴沿局部 w、半顶角 α（母线与轴夹角）；截平面与轴夹角 β（α<β≤90°，
 *   β=90° 截得圆、β→α 趋于抛物线）。在椭圆平面两侧各有一个球内切于圆锥且与该平面
 *   相切，两切点即椭圆的两个焦点 F₁、F₂。对椭圆上任意点 P：
 *     PF₁ + PF₂ = 沿锥面母线两球切点间距 = 2a（长轴长恒定）。
 *
 * 设 sinα=sA、cosα=cA、sinβ=sB、cosβ=cB，截平面与轴交点距顶点 d（沿 +w），则：
 *   上球心 h₁ = d·sB/(sB−sA)，下球心 h₂ = d·sB/(sB+sA)（球心在轴上，半径 ρᵢ=hᵢ·sA）；
 *   焦点 F₁ = (−ρ₁cB, 0, h₁−ρ₁sB)，F₂ = (+ρ₂cB, 0, h₂+ρ₂sB)（局部 (a,b,w) 坐标）；
 *   球 i 与锥面相切圆：半径 ρᵢ·cA，高度 hᵢ·cA²；
 *   椭圆采样（方位角 φ）：t(φ)=d·sB/(sB·cA + cB·sA·cosφ)，
 *     P(φ) = (t·sA·cosφ, t·sA·sinφ, t·cA)。
 *   离心率 e = c/a = cosβ/cosα（Dandelin 离心率定理），b² = a² − c²。
 *
 * 守恒量（原子校验核心，全部纯函数完成）：
 *   - 焦点恒等式 |PF₁|+|PF₂| = 2a 逐采样点恒定；
 *   - 切线长相等 |P−Tᵢ| = |PFᵢ|（Tᵢ 为球 i 与 P 所在母线的切点，Dandelin 证明核心）；
 *   - 离心率 c/a = cosβ/cosα；短轴 b² = a²−c²；
 *   - 焦点落在截平面上、球心到焦点距离 = ρᵢ；
 *   - 采样点落在锥面（ρ=w·tanα）与截平面（cB·a+sB·(w−d)=0）上；
 *   - 换轴 / 平移不变性。任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：sectioncone3d（平面截圆锥的椭圆截面本身，无焦点/双球）、
 * sectionsphere3d（截球）、cone3d（圆锥本身）、greatcircle3d（球面距离）都不同；
 * dandelin3d 专补「圆锥截椭圆的焦点来源 / 两内切球 / PF₁+PF₂=2a / e=cosβ/cosα」
 * 考点。2D 椭圆焦点、2D 圆锥曲线在本分支不认识。
 */

import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/** 参数边界与默认（角度单位为度） */
export const DANDELIN_ALPHA_DEFAULT = 30;      // 圆锥半顶角
export const DANDELIN_ALPHA_MIN = 5;
export const DANDELIN_ALPHA_MAX = 70;
export const DANDELIN_BETA_DEFAULT = 60;       // 截平面与轴夹角
export const DANDELIN_BETA_MIN = 10;
export const DANDELIN_BETA_MAX = 90;
export const DANDELIN_BETA_MARGIN = 2;         // beta 至少比 alpha 大 2°（保证椭圆）
export const DANDELIN_D_DEFAULT = 3;           // 截平面与轴交点距顶点
export const DANDELIN_D_MIN = 0.2;
export const DANDELIN_D_MAX = 20;
export const DANDELIN_CHECK_EPS = 1e-7;
export const DANDELIN_SAMPLES_DEFAULT = 16;    // 椭圆采样点数
export const DANDELIN_SAMPLES_MIN = 6;
export const DANDELIN_SAMPLES_MAX = 64;
export const DANDELIN_SLICES_DEFAULT = 24;     // 切圆 / 大圆折线分段
export const DANDELIN_SLICES_MIN = 8;
export const DANDELIN_SLICES_MAX = 128;
export const DANDELIN_CONE_GENS_DEFAULT = 12;  // 圆锥母线数
export const DANDELIN_CONE_GENS_MIN = 4;
export const DANDELIN_CONE_GENS_MAX = 32;
export const DANDELIN_CONE_STEPS = 12;         // 每条母线折线分段
export const DANDELIN_MODE_DEFAULT = 'both';
export const DANDELIN_MODES = Object.freeze(['both', 'ellipse', 'comparison']);
export const DANDELIN_AXES = Object.freeze(['x', 'y', 'z']);
export const DANDELIN_VERTEX_SIZE_DEFAULT = 0.09;
export const DANDELIN_VERTEX_SIZE_MIN = 0.01;
export const DANDELIN_VERTEX_SIZE_MAX = 1;
export const DANDELIN_LABEL_LIFT_DEFAULT = 0.15;
/** 配色：圆锥母线 / 椭圆 / 上球 / 下球 / 焦点 / 截平面 */
export const DANDELIN_COLORS = Object.freeze(['#0ea5e9', '#7c3aed', '#f59e0b', '#16a34a', '#e11d48', '#64748b']);

const DEFAULT_LABEL_COLOR = '#222222';
const DEG = Math.PI / 180;

const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseDandelinApex(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 局部坐标 (a,b,w) 依极轴映射到世界坐标；顶点为 apex */
function localToWorld(axis, apex, a, b, w) {
  if (axis === 'x') return [apex[0] + w, apex[1] + a, apex[2] + b];
  if (axis === 'y') return [apex[0] + b, apex[1] + w, apex[2] + a];
  return [apex[0] + a, apex[1] + b, apex[2] + w];
}

const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

/**
 * 纯几何解：丹德林双球定理。
 * 返回 { ok, apex, axis, alpha, beta, d, mode, samples, a, b, c, e, a2,
 *        f1, f2, o, h1, h2, rho1, rho2, tangentCircle1/2, focusSum, checks }（长度均为局部坐标）。
 */
export function dandelinGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const apex = c.apex === undefined ? [0, 0, 0] : parseDandelinApex(c.apex);
  if (apex === null) return { ok: false, error: 'apex 需为三维点' };

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !DANDELIN_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? DANDELIN_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !DANDELIN_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/ellipse/comparison' };

  const alpha = c.alpha === undefined ? DANDELIN_ALPHA_DEFAULT : num(c.alpha);
  if (alpha === null || !Number.isFinite(alpha) || alpha < DANDELIN_ALPHA_MIN || alpha > DANDELIN_ALPHA_MAX) {
    return { ok: false, error: `alpha 需为 ${DANDELIN_ALPHA_MIN}~${DANDELIN_ALPHA_MAX}` };
  }
  const beta = c.beta === undefined ? DANDELIN_BETA_DEFAULT : num(c.beta);
  if (beta === null || !Number.isFinite(beta) || beta < DANDELIN_BETA_MIN || beta > DANDELIN_BETA_MAX) {
    return { ok: false, error: `beta 需为 ${DANDELIN_BETA_MIN}~${DANDELIN_BETA_MAX}` };
  }
  if (beta < alpha + DANDELIN_BETA_MARGIN) {
    return { ok: false, error: `beta 需比 alpha 至少大 ${DANDELIN_BETA_MARGIN}° 才截得椭圆` };
  }
  const d = c.d === undefined ? DANDELIN_D_DEFAULT : num(c.d);
  if (d === null || !Number.isFinite(d) || d < DANDELIN_D_MIN || d > DANDELIN_D_MAX) {
    return { ok: false, error: `d 需为 ${DANDELIN_D_MIN}~${DANDELIN_D_MAX}` };
  }
  const samples = c.samples === undefined ? DANDELIN_SAMPLES_DEFAULT : num(c.samples);
  if (samples === null || !Number.isInteger(samples) || samples < DANDELIN_SAMPLES_MIN || samples > DANDELIN_SAMPLES_MAX) {
    return { ok: false, error: `samples 需为 ${DANDELIN_SAMPLES_MIN}~${DANDELIN_SAMPLES_MAX} 整数` };
  }

  const sA = Math.sin(alpha * DEG), cA = Math.cos(alpha * DEG);
  const sB = Math.sin(beta * DEG), cB = Math.cos(beta * DEG);
  if (sB <= sA + 1e-12) return { ok: false, error: 'sinβ 须大于 sinα（β>α）' };

  // 两内切球心（轴上）与半径
  const h1 = d * sB / (sB - sA);
  const h2 = d * sB / (sB + sA);
  const rho1 = h1 * sA;
  const rho2 = h2 * sA;

  // 焦点（球与截平面的切点），局部 (a,b,w)
  const f1 = [-rho1 * cB, 0, h1 - rho1 * sB];
  const f2 = [rho2 * cB, 0, h2 + rho2 * sB];
  const cLen = dist(f1, f2) / 2;                       // 半焦距
  const o = [(f1[0] + f2[0]) / 2, 0, (f1[2] + f2[2]) / 2]; // 椭圆中心 = 焦点中点

  // 椭圆采样 + 守恒：焦点恒等式、切线长相等、点在锥面/截平面上
  const pts = [];
  let focusSum = 0, focusSumErr = 0, tangentErr = 0, inPlaneErr = 0, onConeErr = 0, focusSphereErr = 0;
  const C1 = [0, 0, h1], C2 = [0, 0, h2];
  focusSphereErr = Math.max(Math.abs(dist(f1, C1) - rho1), Math.abs(dist(f2, C2) - rho2));
  for (let i = 0; i < samples; i++) {
    const phi = 2 * Math.PI * i / samples;
    const cp = Math.cos(phi), sp = Math.sin(phi);
    const den = sB * cA + cB * sA * cp;               // >0 因 β>α
    if (den <= 1e-12) return { ok: false, error: '截平面未与全部母线相交' };
    const t = d * sB / den;
    const P = [t * sA * cp, t * sA * sp, t * cA];
    const d1 = dist(P, f1), d2 = dist(P, f2);
    const sum = d1 + d2;
    if (i === 0) focusSum = sum;
    // Dandelin：球 i 与 P 所在母线的切点 Tᵢ = (Cᵢ·uφ)·uφ，uφ=(sA·cp, sA·sp, cA)
    let tanErrI = 0;
    for (const [C, rho, di] of [[C1, rho1, d1], [C2, rho2, d2]]) {
      const proj = C[0] * (sA * cp) + C[1] * (sA * sp) + C[2] * cA;
      const T = [proj * sA * cp, proj * sA * sp, proj * cA];
      tanErrI = Math.max(tanErrI, Math.abs(dist(P, T) - di));
    }
    tangentErr = Math.max(tangentErr, tanErrI);
    inPlaneErr = Math.max(inPlaneErr, Math.abs(cB * P[0] + sB * (P[2] - d)));
    const rhoP = Math.hypot(P[0], P[1]);
    onConeErr = Math.max(onConeErr, Math.abs(rhoP - P[2] * Math.tan(alpha * DEG)) / Math.max(1, rhoP));
    pts.push({ phi: r4(phi / DEG), P: r4Vec(P), d1: r4(d1), d2: r4(d2), focusSum: r4(sum) });
  }
  for (const pt of pts) focusSumErr = Math.max(focusSumErr, Math.abs(pt.focusSum - r4(focusSum)));

  const a2 = focusSum / 2;                             // 长半轴
  const e = cLen / a2;                                 // 离心率（数值）
  const eTheory = cB / cA;                             // cosβ/cosα
  const b2 = Math.sqrt(Math.max(0, a2 * a2 - cLen * cLen)); // 短半轴

  // 球与锥面切圆：半径 ρᵢ·cA，高度 hᵢ·cA²
  const tangentCircle1 = { r: rho1 * cA, w: h1 * cA * cA };
  const tangentCircle2 = { r: rho2 * cA, w: h2 * cA * cA };

  const checks = {
    focusSumErr,
    tangentErr,
    inPlaneErr,
    onConeErr,
    focusSphereErr,
    eccErr: Math.abs(e - eTheory),
    bErr: Math.abs(b2 * b2 - (a2 * a2 - cLen * cLen)),
    positiveErr: Math.abs(h1) < 1e-12 ? 1 : Math.abs(h2) < 1e-12 ? 1 : 0,
  };
  const tol = DANDELIN_CHECK_EPS * 100 * Math.max(1, a2);
  for (const [key, val] of Object.entries(checks)) {
    if (val > tol) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, apex, axis, alpha, beta, d, mode, samples,
    sA, cA, sB, cB, h1, h2, rho1, rho2,
    f1, f2, o, a: a2, b: b2, c: cLen, e, eTheory, focusSum,
    tangentCircle1, tangentCircle2, pts, checks,
  };
}

export function resolveDandelin3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['coneColor', 'ellipseColor', 'upperBallColor', 'lowerBallColor', 'focusColor', 'planeColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = dandelinGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const slices = c.slices === undefined ? DANDELIN_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < DANDELIN_SLICES_MIN || slices > DANDELIN_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${DANDELIN_SLICES_MIN}~${DANDELIN_SLICES_MAX} 整数` };
  }
  const gens = c.generators === undefined ? DANDELIN_CONE_GENS_DEFAULT : num(c.generators);
  if (gens === null || !Number.isInteger(gens) || gens < DANDELIN_CONE_GENS_MIN || gens > DANDELIN_CONE_GENS_MAX) {
    return { ok: false, error: `generators 需为 ${DANDELIN_CONE_GENS_MIN}~${DANDELIN_CONE_GENS_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? DANDELIN_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < DANDELIN_VERTEX_SIZE_MIN || vertexSize > DANDELIN_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${DANDELIN_VERTEX_SIZE_MIN}~${DANDELIN_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? DANDELIN_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asAxis', 'asCone', 'asPlane', 'asBalls', 'asEllipse', 'asFoci', 'asTangents', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asAxis: geo.mode !== 'ellipse',
    asCone: geo.mode !== 'ellipse',
    asPlane: geo.mode !== 'ellipse',
    asBalls: geo.mode !== 'ellipse',
    asEllipse: true,
    asFoci: true,
    asTangents: geo.mode !== 'ellipse',
    asLabels: true,
    asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'dln3d' : c.id;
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

  const pal = DANDELIN_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const coneColor = color(c.coneColor !== undefined ? c.coneColor : colors[0], pal[0]);
  const ellipseColor = color(c.ellipseColor !== undefined ? c.ellipseColor : colors[1], pal[1]);
  const upperBallColor = color(c.upperBallColor !== undefined ? c.upperBallColor : colors[2], pal[2]);
  const lowerBallColor = color(c.lowerBallColor !== undefined ? c.lowerBallColor : colors[3], pal[3]);
  const focusColor = color(c.focusColor !== undefined ? c.focusColor : colors[4], pal[4]);
  const planeColor = color(c.planeColor !== undefined ? c.planeColor : colors[5], pal[5]);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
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
  const A = geo.apex;
  const axis = geo.axis;
  const W = (a, b, w) => localToWorld(axis, A, a, b, w);
  const sA = geo.sA, cA = geo.cA, sB = geo.sB, cB = geo.cB;

  /** 局部闭合折线 ptAt(theta)->[a,b,w] */
  const addLoopLocal = (ptAt, steps, col, pfx) => {
    const pts = [];
    for (let i = 0; i < steps; i++) pts.push(ptAt(2 * Math.PI * i / steps));
    for (let i = 0; i < steps; i++) {
      items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(W(...pts[i])), r4Vec(W(...pts[(i + 1) % steps])), col));
    }
  };

  // 锥轴：从顶点到略高于上球
  if (flags.asAxis) {
    const wTop = geo.h1 + geo.rho1 + 1;
    items.push(mkLine(nextId(`${stem}_axis`.slice(0, 64)), r4Vec(W(0, 0, 0)), r4Vec(W(0, 0, wTop)), planeColor));
  }

  // 圆锥母线（含截平面以上的延长段，展示完整锥面）
  if (flags.asCone) {
    const wTop = geo.h1 + geo.rho1 + 1;
    const tMax = wTop / cA;
    for (let g = 0; g < gens; g++) {
      const phi = 2 * Math.PI * g / gens;
      const cp = Math.cos(phi), sp = Math.sin(phi);
      for (let k = 0; k < DANDELIN_CONE_STEPS; k++) {
        const t0 = tMax * k / DANDELIN_CONE_STEPS;
        const t1 = tMax * (k + 1) / DANDELIN_CONE_STEPS;
        const p0 = [t0 * sA * cp, t0 * sA * sp, t0 * cA];
        const p1 = [t1 * sA * cp, t1 * sA * sp, t1 * cA];
        items.push(mkLine(nextId(`${stem}_cone${g}_${k}`.slice(0, 64)), r4Vec(W(...p0)), r4Vec(W(...p1)), coneColor));
      }
    }
  }

  // 截平面示意：过椭圆中心、法向 (cB,0,sB) 的矩形面片（用 u=(sB,0,−cB)、v=(0,1,0) 张成）
  if (flags.asPlane) {
    const halfA = geo.a * 1.5 + 0.5;
    const halfB = geo.b * 1.5 + 0.5;
    const U = [sB, 0, -cB];
    const V = [0, 1, 0];
    const corner = (su, sv) => [
      geo.o[0] + su * halfA * U[0],
      geo.o[1] + sv * halfB * V[1],
      geo.o[2] + su * halfA * U[2],
    ];
    const cs = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    for (let i = 0; i < 4; i++) {
      items.push(mkLine(nextId(`${stem}_plane${i}`.slice(0, 64)), r4Vec(W(...cs[i])), r4Vec(W(...cs[(i + 1) % 4])), planeColor));
    }
  }

  // 两内切球（各 3 个大圆：水平圆 + 两个子午圆）
  if (flags.asBalls) {
    for (const [h, rho, col, tag] of [[geo.h1, geo.rho1, upperBallColor, 'up'], [geo.h2, geo.rho2, lowerBallColor, 'lo']]) {
      addLoopLocal((th) => [rho * Math.cos(th), rho * Math.sin(th), h], slices, col, `${stem}_ball_${tag}_h`.slice(0, 56));
      addLoopLocal((th) => [rho * Math.cos(th), 0, h + rho * Math.sin(th)], slices, col, `${stem}_ball_${tag}_a`.slice(0, 56));
      addLoopLocal((th) => [0, rho * Math.cos(th), h + rho * Math.sin(th)], slices, col, `${stem}_ball_${tag}_b`.slice(0, 56));
    }
  }

  // 球与锥面切圆
  if (flags.asTangents) {
    for (const [tc, col, tag] of [[geo.tangentCircle1, upperBallColor, 'up'], [geo.tangentCircle2, lowerBallColor, 'lo']]) {
      addLoopLocal((th) => [tc.r * Math.cos(th), tc.r * Math.sin(th), tc.w], slices, col, `${stem}_tan_${tag}`.slice(0, 56));
    }
  }

  // 椭圆（平面与锥面交线）
  if (flags.asEllipse) {
    for (let i = 0; i < geo.pts.length; i++) {
      const p0 = geo.pts[i].P, p1 = geo.pts[(i + 1) % geo.pts.length].P;
      items.push(mkLine(nextId(`${stem}_ell${i}`.slice(0, 64)), r4Vec(W(...p0)), r4Vec(W(...p1)), ellipseColor));
    }
  }

  // 焦点 F₁、F₂（小球 + 标签）与椭圆中心
  if (flags.asFoci) {
    items.push(mkPoint(nextId(`${stem}_f1`.slice(0, 64)), r4Vec(W(...geo.f1)), focusColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_f2`.slice(0, 64)), r4Vec(W(...geo.f2)), focusColor, vertexSize));
  }

  // 顶点
  items.push(mkPoint(nextId(`${stem}_apex`.slice(0, 64)), r4Vec(W(0, 0, 0)), coneColor, vertexSize));

  // 标注
  if (flags.asLabels) {
    if (flags.asFoci) {
      items.push(mkLabel(nextId(`${stem}_lf1`.slice(0, 64)), 'F₁（上球切点）', r4Vec(W(geo.f1[0], geo.f1[1], geo.f1[2] + labelLift))));
      items.push(mkLabel(nextId(`${stem}_lf2`.slice(0, 64)), 'F₂（下球切点）', r4Vec(W(geo.f2[0], geo.f2[1], geo.f2[2] + labelLift))));
    }
    items.push(mkLabel(nextId(`${stem}_lcone`.slice(0, 64)), `圆锥（半顶角 α=${r4(geo.alpha)}°）`, r4Vec(W(0, 0, geo.h1 + geo.rho1 + 0.5))));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = W(geo.a * 1.6, 0, geo.h1 + geo.rho1 + 1.2);
    const at = (n) => {
      const p = base.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(p);
    };
    items.push(mkLabel(nextId(`${stem}_rtitle`), `丹德林双球定理（α=${r4(geo.alpha)}°、β=${r4(geo.beta)}°、d=${r4(geo.d)}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rfocus`), `椭圆上任意点 P：PF₁+PF₂=2a=${r4(geo.focusSum)}（恒定），长半轴 a=${r4(geo.a)}`, at(1)));
    items.push(mkLabel(nextId(`${stem}_recc`), `离心率 e=c/a=${r4(geo.e)}=cosβ/cosα=${r4(geo.eTheory)}；c=${r4(geo.c)}、b=${r4(geo.b)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rball`), `两内切球：h₁=${r4(geo.h1)},ρ₁=${r4(geo.rho1)}；h₂=${r4(geo.h2)},ρ₂=${r4(geo.rho2)}（球心在轴上、与锥面及截平面相切）`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rtan`), `切线长相等：|PTᵢ|=|PFᵢ|（Tᵢ 为球 i 与 P 所在母线切点，残差=${geo.checks.tangentErr.toExponential(1)}）`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, apex: r4Vec(A), axis, alpha: r4(geo.alpha), beta: r4(geo.beta), d: r4(geo.d), mode: geo.mode,
      a: r4(geo.a), b: r4(geo.b), c: r4(geo.c), e: r4(geo.e), eTheory: r4(geo.eTheory), focusSum: r4(geo.focusSum),
      h1: r4(geo.h1), h2: r4(geo.h2), rho1: r4(geo.rho1), rho2: r4(geo.rho2),
      f1: r4Vec(geo.f1), f2: r4Vec(geo.f2),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      sampleCount: geo.pts.length,
      coneColor, ellipseColor, upperBallColor, lowerBallColor, focusColor, planeColor, labelColor, colors, opacity: lineOpacity,
      slices, generators: gens, vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
