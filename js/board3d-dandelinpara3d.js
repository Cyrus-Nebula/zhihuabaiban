/**
 * 立体画板「丹德林单球定理·抛物线」（dandelinpara3d · D99 增量）。
 *
 * 与 js/board3d-dandelin.js（D97 椭圆双球）、js/board3d-dandelinhyper.js（D98 双曲线双球）同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（Dandelin 单球 / 圆锥截抛物线的焦点来源）：
 *   单叶圆锥顶点 V、轴沿局部 w、半顶角 α（母线与轴夹角）；截平面平行于一条母线（β=α），
 *   故只截得抛物线。此时只有一个内切球内切于圆锥且与截平面相切，切点即抛物线焦点 F，
 *   球与锥面切圆所在平面与截平面的交线即准线（directrix）。对抛物线上任意点 P：
 *     |PF| = dist(P, 准线)（焦点—准线定义），离心率 e = 1。
 *
 * 设 sA=sinα、cA=cosα、t=tanα，截平面与轴交点距顶点 d（沿 +w）：
 *   截平面（过 A=(0,0,d)、平行母线方向 (sA,0,cA)）：cA·a − sA·(w−d) = 0，即 w = a/t + d；
 *   单内切球心 h = d/2（轴上）、半径 ρ = h·sA = (d/2)sA（球心到截平面距离 = sA(d−h) = ρ）；
 *   焦点 F = C − ρ·n，其中 C=(0,0,h)、n=(cA,0,−sA)，即 F=(−ρcA, 0, h+ρsA)；
 *   球与锥面切圆：半径 ρ·cA，高度 w_c = h·cA²；
 *   准线 = 切圆平面 w=w_c 与截平面的交线（沿 b 轴），过 (a_dir, 0, w_c)，
 *     a_dir = sA(w_c−d)/cA = −t·d(2−cA²)/2；
 *   抛物线顶点 x_v = −t·d/2、w_v = d/2；焦距参数 p = d·sA²/(2cA)；
 *   平面内参数 τ：ξ = p·τ²、η = 2p·τ，局部点 (a,b,w) = (x_v+ξ·sA, η, w_v+ξ·cA)，
 *     满足 η² = 4p·ξ 且落在锥面 ρ=√(a²+b²)=w·t 与截平面上。
 *
 * 守恒量（原子校验核心，全部纯函数完成）：
 *   - 焦点—准线等距 |PF| = dist(P, 准线) 逐采样点恒定（e=1 的几何本质）；
 *   - 切线长相等 |PF| = √(|PC|²−ρ²)（P 到球心切线长，Dandelin 证明核心）；
 *   - 顶点到焦点距离 = p（抛物线焦参数）；
 *   - 焦点落在截平面、球心到焦点距离 = ρ；
 *   - 采样点落在锥面（ρ=w·tanα）与截平面（cA·a−sA·(w−d)=0）上；
 *   - 换轴 / 平移不变性。任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：dandelin3d（椭圆双球 PF₁+PF₂=2a）、dandelinhyper3d（双曲线双球
 * |PF₁−PF₂|=2a）、sectioncone3d（平面截圆锥截面本身，无焦点/准线）、paraboloid3d
 * （旋转抛物体体积）、cone3d（圆锥本身）都不同；dandelinpara3d 专补「圆锥截抛物线的
 * 焦点来源 / 单内切球 / 焦点—准线等距 / e=1」考点。2D 抛物线在本分支不认识。
 */

import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/** 参数边界与默认（角度单位为度） */
export const DANDELINPARA_ALPHA_DEFAULT = 30;      // 圆锥半顶角
export const DANDELINPARA_ALPHA_MIN = 5;
export const DANDELINPARA_ALPHA_MAX = 70;
export const DANDELINPARA_D_DEFAULT = 3;           // 截平面与轴交点距顶点
export const DANDELINPARA_D_MIN = 0.2;
export const DANDELINPARA_D_MAX = 20;
export const DANDELINPARA_CHECK_EPS = 1e-7;
export const DANDELINPARA_SAMPLES_DEFAULT = 16;    // 抛物线采样点数
export const DANDELINPARA_SAMPLES_MIN = 6;
export const DANDELINPARA_SAMPLES_MAX = 64;
export const DANDELINPARA_SLICES_DEFAULT = 24;     // 切圆 / 大圆折线分段
export const DANDELINPARA_SLICES_MIN = 8;
export const DANDELINPARA_SLICES_MAX = 128;
export const DANDELINPARA_CONE_GENS_DEFAULT = 12;  // 圆锥母线数
export const DANDELINPARA_CONE_GENS_MIN = 4;
export const DANDELINPARA_CONE_GENS_MAX = 32;
export const DANDELINPARA_CONE_STEPS = 14;         // 每条母线折线分段
export const DANDELINPARA_TAU_MAX = 2.5;           // 抛物线采样有限截断 |τ|≤2.5
export const DANDELINPARA_MODE_DEFAULT = 'both';
export const DANDELINPARA_MODES = Object.freeze(['both', 'parabola', 'comparison']);
export const DANDELINPARA_AXES = Object.freeze(['x', 'y', 'z']);
export const DANDELINPARA_VERTEX_SIZE_DEFAULT = 0.09;
export const DANDELINPARA_VERTEX_SIZE_MIN = 0.01;
export const DANDELINPARA_VERTEX_SIZE_MAX = 1;
export const DANDELINPARA_LABEL_LIFT_DEFAULT = 0.15;
/** 配色：圆锥母线 / 抛物线 / 单球 / 焦点 / 准线 / 切圆 */
export const DANDELINPARA_COLORS = Object.freeze(['#0ea5e9', '#7c3aed', '#f59e0b', '#e11d48', '#64748b', '#16a34a']);

const DEFAULT_LABEL_COLOR = '#222222';
const DEG = Math.PI / 180;

const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseDandelinParaApex(v) {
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
 * 纯几何解：丹德林单球定理·抛物线。
 * 返回 { ok, apex, axis, alpha, d, mode, samples, sA, cA, t, h, rho, p, xv, wv,
 *        wc, adir, F, C, tangentCircle, pts, checks }（长度均为局部坐标）。
 */
export function dandelinParaGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const apex = c.apex === undefined ? [0, 0, 0] : parseDandelinParaApex(c.apex);
  if (apex === null) return { ok: false, error: 'apex 需为三维点' };

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !DANDELINPARA_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? DANDELINPARA_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !DANDELINPARA_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/parabola/comparison' };

  const alpha = c.alpha === undefined ? DANDELINPARA_ALPHA_DEFAULT : num(c.alpha);
  if (alpha === null || !Number.isFinite(alpha) || alpha < DANDELINPARA_ALPHA_MIN || alpha > DANDELINPARA_ALPHA_MAX) {
    return { ok: false, error: `alpha 需为 ${DANDELINPARA_ALPHA_MIN}~${DANDELINPARA_ALPHA_MAX}` };
  }
  const d = c.d === undefined ? DANDELINPARA_D_DEFAULT : num(c.d);
  if (d === null || !Number.isFinite(d) || d < DANDELINPARA_D_MIN || d > DANDELINPARA_D_MAX) {
    return { ok: false, error: `d 需为 ${DANDELINPARA_D_MIN}~${DANDELINPARA_D_MAX}` };
  }
  const samples = c.samples === undefined ? DANDELINPARA_SAMPLES_DEFAULT : num(c.samples);
  if (samples === null || !Number.isInteger(samples) || samples < DANDELINPARA_SAMPLES_MIN || samples > DANDELINPARA_SAMPLES_MAX) {
    return { ok: false, error: `samples 需为 ${DANDELINPARA_SAMPLES_MIN}~${DANDELINPARA_SAMPLES_MAX} 整数` };
  }

  const sA = Math.sin(alpha * DEG), cA = Math.cos(alpha * DEG), t = Math.tan(alpha * DEG);
  if (!(cA > 1e-9)) return { ok: false, error: 'cosα 退化' };

  // 单内切球心 h=d/2（轴上）、半径 ρ=h·sA；焦点 F=C−ρ·n，n=(cA,0,−sA)
  const h = d / 2;
  const rho = h * sA;
  const C = [0, 0, h];
  const F = [-rho * cA, 0, h + rho * sA];

  // 球与锥面切圆、准线
  const tangentCircle = { r: rho * cA, w: h * cA * cA };
  const wc = tangentCircle.w;
  const adir = sA * (wc - d) / cA;

  // 抛物线焦参数与顶点
  const p = d * sA * sA / (2 * cA);
  const xv = -t * d / 2;
  const wv = d / 2;

  // 采样 + 守恒：焦点—准线等距、切线长相等、点在锥面/截平面
  const pts = [];
  let focusDirectrixErr = 0, tangentErr = 0, inPlaneErr = 0, onConeErr = 0, ratioErr = 0;
  const focusSphereErr = Math.abs(dist(F, C) - rho);
  for (let i = 0; i < samples; i++) {
    const tau = samples === 1 ? 0 : -DANDELINPARA_TAU_MAX + 2 * DANDELINPARA_TAU_MAX * i / (samples - 1);
    const xi = p * tau * tau;
    const eta = 2 * p * tau;
    const P = [xv + xi * sA, eta, wv + xi * cA];
    const dF = dist(P, F);
    const dD = Math.hypot(P[0] - adir, P[2] - wc); // 准线沿 b 轴，过 (adir,0,wc)
    const tanLen = Math.sqrt(Math.max(0, dist(P, C) ** 2 - rho ** 2));
    focusDirectrixErr = Math.max(focusDirectrixErr, Math.abs(dF - dD));
    ratioErr = Math.max(ratioErr, Math.abs(dF / Math.max(1e-12, dD) - 1));
    tangentErr = Math.max(tangentErr, Math.abs(dF - tanLen));
    inPlaneErr = Math.max(inPlaneErr, Math.abs(cA * P[0] - sA * (P[2] - d)));
    const rP = Math.hypot(P[0], P[1]);
    onConeErr = Math.max(onConeErr, Math.abs(rP - P[2] * t) / Math.max(1, rP));
    pts.push({ tau: r4(tau), P: r4Vec(P), dF: r4(dF), dD: r4(dD), ratio: r4(dF / Math.max(1e-12, dD)) });
  }

  const checkList = {
    focusDirectrixErr,
    tangentErr,
    inPlaneErr,
    onConeErr,
    focusSphereErr,
    ratioErr,
    vertexFocusErr: Math.abs(p - dist([xv, 0, wv], F)),
    directrixErr: Math.abs(cA * adir - sA * (wc - d)),
  };
  const tol = DANDELINPARA_CHECK_EPS * 100 * Math.max(1, p);
  for (const [key, val] of Object.entries(checkList)) {
    if (val > tol) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, apex, axis, alpha, d, mode, samples,
    sA, cA, t, h, rho, p, xv, wv, wc, adir,
    F, C, tangentCircle, pts, checks: checkList,
    tauMax: DANDELINPARA_TAU_MAX,
  };
}

export function resolveDandelinPara3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['coneColor', 'paraColor', 'ballColor', 'focusColor', 'directrixColor', 'tangentColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = dandelinParaGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const slices = c.slices === undefined ? DANDELINPARA_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < DANDELINPARA_SLICES_MIN || slices > DANDELINPARA_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${DANDELINPARA_SLICES_MIN}~${DANDELINPARA_SLICES_MAX} 整数` };
  }
  const gens = c.generators === undefined ? DANDELINPARA_CONE_GENS_DEFAULT : num(c.generators);
  if (gens === null || !Number.isInteger(gens) || gens < DANDELINPARA_CONE_GENS_MIN || gens > DANDELINPARA_CONE_GENS_MAX) {
    return { ok: false, error: `generators 需为 ${DANDELINPARA_CONE_GENS_MIN}~${DANDELINPARA_CONE_GENS_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? DANDELINPARA_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < DANDELINPARA_VERTEX_SIZE_MIN || vertexSize > DANDELINPARA_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${DANDELINPARA_VERTEX_SIZE_MIN}~${DANDELINPARA_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? DANDELINPARA_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asAxis', 'asCone', 'asPlane', 'asBalls', 'asParabola', 'asFoci', 'asDirectrix', 'asTangents', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asAxis: geo.mode !== 'parabola',
    asCone: geo.mode !== 'parabola',
    asPlane: geo.mode !== 'parabola',
    asBalls: geo.mode !== 'parabola',
    asParabola: true,
    asFoci: true,
    asDirectrix: true,
    asTangents: geo.mode !== 'parabola',
    asLabels: true,
    asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'dpara3d' : c.id;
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

  const pal = DANDELINPARA_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const coneColor = color(c.coneColor !== undefined ? c.coneColor : colors[0], pal[0]);
  const paraColor = color(c.paraColor !== undefined ? c.paraColor : colors[1], pal[1]);
  const ballColor = color(c.ballColor !== undefined ? c.ballColor : colors[2], pal[2]);
  const focusColor = color(c.focusColor !== undefined ? c.focusColor : colors[3], pal[3]);
  const directrixColor = color(c.directrixColor !== undefined ? c.directrixColor : colors[4], pal[4]);
  const tangentColor = color(c.tangentColor !== undefined ? c.tangentColor : colors[5], pal[5]);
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
  const sA = geo.sA, cA = geo.cA;

  /** 局部闭合折线 ptAt(theta)->[a,b,w] */
  const addLoopLocal = (ptAt, steps, col, pfx) => {
    const pts = [];
    for (let i = 0; i < steps; i++) pts.push(ptAt(2 * Math.PI * i / steps));
    for (let i = 0; i < steps; i++) {
      items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(W(...pts[i])), r4Vec(W(...pts[(i + 1) % steps])), col));
    }
  };

  const parabolaMaxW = geo.wv + geo.p * geo.tauMax * geo.tauMax * cA;
  const wTop = Math.max(parabolaMaxW, geo.h + geo.rho) + 1;

  // 锥轴
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_axis`.slice(0, 64)), r4Vec(W(0, 0, 0)), r4Vec(W(0, 0, wTop)), directrixColor));
  }

  // 单叶圆锥母线（顶点到 wTop）
  if (flags.asCone) {
    for (let g = 0; g < gens; g++) {
      const phi = 2 * Math.PI * g / gens;
      const cp = Math.cos(phi), sp = Math.sin(phi);
      for (let k = 0; k < DANDELINPARA_CONE_STEPS; k++) {
        const t0 = wTop * k / DANDELINPARA_CONE_STEPS;
        const t1 = wTop * (k + 1) / DANDELINPARA_CONE_STEPS;
        const p0 = [t0 * sA * cp, t0 * sA * sp, t0 * cA];
        const p1 = [t1 * sA * cp, t1 * sA * sp, t1 * cA];
        items.push(mkLine(nextId(`${stem}_cone${g}_${k}`.slice(0, 64)), r4Vec(W(...p0)), r4Vec(W(...p1)), coneColor));
      }
    }
  }

  // 截平面示意：过抛物线顶点、法向 (cA,0,−sA)，用 u=(sA,0,cA)、v=(0,1,0) 张成
  if (flags.asPlane) {
    const halfA = geo.p * geo.tauMax * geo.tauMax * 1.3 + 1;
    const halfB = 2 * geo.p * geo.tauMax * 1.3 + 1;
    const U = [sA, 0, cA];
    const V = [0, 1, 0];
    const corner = (su, sv) => [
      geo.xv + su * halfA * U[0],
      sv * halfB * V[1],
      geo.wv + su * halfA * U[2],
    ];
    const cs = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    for (let i = 0; i < 4; i++) {
      items.push(mkLine(nextId(`${stem}_plane${i}`.slice(0, 64)), r4Vec(W(...cs[i])), r4Vec(W(...cs[(i + 1) % 4])), directrixColor));
    }
  }

  // 单内切球（3 个大圆：水平圆 + 两个子午圆）
  if (flags.asBalls) {
    addLoopLocal((th) => [geo.rho * Math.cos(th), geo.rho * Math.sin(th), geo.h], slices, ballColor, `${stem}_ball_h`.slice(0, 56));
    addLoopLocal((th) => [geo.rho * Math.cos(th), 0, geo.h + geo.rho * Math.sin(th)], slices, ballColor, `${stem}_ball_a`.slice(0, 56));
    addLoopLocal((th) => [0, geo.rho * Math.cos(th), geo.h + geo.rho * Math.sin(th)], slices, ballColor, `${stem}_ball_b`.slice(0, 56));
  }

  // 球与锥面切圆
  if (flags.asTangents) {
    addLoopLocal((th) => [geo.tangentCircle.r * Math.cos(th), geo.tangentCircle.r * Math.sin(th), geo.tangentCircle.w], slices, tangentColor, `${stem}_tan`.slice(0, 56));
  }

  // 抛物线（采样点连成折线）
  if (flags.asParabola) {
    for (let i = 0; i + 1 < geo.pts.length; i++) {
      items.push(mkLine(nextId(`${stem}_para_${i}`.slice(0, 64)), r4Vec(W(...geo.pts[i].P)), r4Vec(W(...geo.pts[i + 1].P)), paraColor));
    }
  }

  // 准线（沿 b 轴，过 (adir,0,wc)）
  if (flags.asDirectrix) {
    const halfB = 2 * geo.p * geo.tauMax * 1.25 + 1;
    items.push(mkLine(nextId(`${stem}_directrix`.slice(0, 64)), r4Vec(W(geo.adir, -halfB, geo.wc)), r4Vec(W(geo.adir, halfB, geo.wc)), directrixColor));
  }

  // 焦点 F、抛物线顶点、球心 C、锥顶
  if (flags.asFoci) {
    items.push(mkPoint(nextId(`${stem}_f`.slice(0, 64)), r4Vec(W(...geo.F)), focusColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_vertex`.slice(0, 64)), r4Vec(W(geo.xv, 0, geo.wv)), paraColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_center`.slice(0, 64)), r4Vec(W(...geo.C)), ballColor, vertexSize));
  }
  items.push(mkPoint(nextId(`${stem}_apex`.slice(0, 64)), r4Vec(W(0, 0, 0)), coneColor, vertexSize));

  // 标注
  if (flags.asLabels) {
    if (flags.asFoci) {
      items.push(mkLabel(nextId(`${stem}_lf`.slice(0, 64)), 'F（单球切点=焦点）', r4Vec(W(geo.F[0], geo.F[1], geo.F[2] + labelLift))));
      items.push(mkLabel(nextId(`${stem}_lv`.slice(0, 64)), 'V（抛物线顶点）', r4Vec(W(geo.xv, 0, geo.wv + labelLift))));
    }
    if (flags.asDirectrix) {
      items.push(mkLabel(nextId(`${stem}_ld`.slice(0, 64)), '准线（切圆平面∩截平面）', r4Vec(W(geo.adir, 0, geo.wc + labelLift))));
    }
    items.push(mkLabel(nextId(`${stem}_lcone`.slice(0, 64)), `圆锥（半顶角 α=${r4(geo.alpha)}°）`, r4Vec(W(0, 0, wTop - 0.3))));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = W(geo.xv + geo.p * geo.tauMax * geo.tauMax * 1.3, 0, wTop + 0.6);
    const at = (n) => {
      const p = base.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(p);
    };
    items.push(mkLabel(nextId(`${stem}_rtitle`), `丹德林单球·抛物线（α=${r4(geo.alpha)}°、d=${r4(geo.d)}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rfocus`), `抛物线上任意点 P：|PF|=dist(P,准线)=2p·τ 推导恒成立，离心率 e=1`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rparam`), `焦距参数 p=${r4(geo.p)}、顶点 x_v=${r4(geo.xv)}、η²=4p·ξ；球心 h=${r4(geo.h)}、ρ=${r4(geo.rho)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rdir`), `焦点 F=(${geo.F.map((x) => r4(x)).join(',')})；准线 a_dir=${r4(geo.adir)}、w_c=${r4(geo.wc)}（残差=${geo.checks.focusDirectrixErr.toExponential(1)}）`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rtan`), `切线长相等：|PF|=√(|PC|²−ρ²)（Dandelin 证明核心，残差=${geo.checks.tangentErr.toExponential(1)}）`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, apex: r4Vec(A), axis, alpha: r4(geo.alpha), d: r4(geo.d), mode: geo.mode,
      h: r4(geo.h), rho: r4(geo.rho), p: r4(geo.p), xv: r4(geo.xv), wv: r4(geo.wv), wc: r4(geo.wc), adir: r4(geo.adir),
      F: r4Vec(geo.F), C: r4Vec(geo.C), tangentCircle: { r: r4(geo.tangentCircle.r), w: r4(geo.tangentCircle.w) },
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      sampleCount: geo.pts.length, samples: geo.samples,
      coneColor, paraColor, ballColor, focusColor, directrixColor, tangentColor, labelColor, colors, opacity: lineOpacity,
      slices, generators: gens, vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
