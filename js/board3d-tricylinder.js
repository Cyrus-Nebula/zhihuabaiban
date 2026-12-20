/**
 * 立体画板「三圆柱公共体」（tricylinder3d · D95 增量）。
 *
 * 与 js/board3d-{steinmetz,pappus,paraboloid,archimedes,zunheng,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（三圆柱公共体 / tricylinder，牟合方盖 Steinmetz solid 的自然推广）：
 *   取三条等半径 r、两两正交的圆柱：
 *     C₁: y²+z²≤r²（轴沿 x）、C₂: x²+z²≤r²（轴沿 y）、C₃: x²+y²≤r²（轴沿 z），
 *   其公共体即三圆柱公共体。它是牟合方盖（两正交圆柱公共体）的子集。
 *   距中心高度 w（沿极轴，|w|≤r）处，公共截面 = 边长 2a 的正方形 ∩ 半径 r 的圆盘：
 *     a = √(r²−w²)
 *     若 |w| ≥ r/√2（即 a ≤ |w|）圆盘不切角：A(w) = 4a² = 4(r²−w²)
 *     若 |w| <  r/√2（即 a > |w|）圆盘切去四角：A(w) = 4|w|a + πr² − 4r²·arcsin(|w|/r)
 *   两段在 |w| = r/√2 处连续且同为 2r²；w=0 时中央截面为半径 r 的圆盘 A(0)=πr²。
 *   积分（分段闭式 + Simpson 数值互校）：
 *     V = ∫₋ᵣʳ A(w) dw = 8(2−√2) r³ ≈ 4.68629 r³
 *     V牟合方盖 = 16r³/3，V/V牟 = (3/2)(2−√2) ≈ 0.87868
 *     外接立方体 8r³，V/(8r³) = 2−√2 ≈ 0.58579
 *
 * 守恒量（原子校验核心，全部纯函数完成）：
 *   - 勾股 a²+w²=r²；
 *   - 截面积分段解析式、极心 A(0)=πr²、分界 |w|=r/√2 两段连续（同为 2r²）；
 *   - 极坐标边界 ρ(θ)=min(a/|cosθ|, a/|sinθ|, r) 的 shoelace 面积≈解析截面积；
 *   - V=8(2−√2)r³、V=(3/2)(2−√2)·V牟、V=(2−√2)·8r³、V<V牟（子集关系）；
 *   - Simpson 数值积分 ∫₋ᵣʳA(w)dw≈解析式。
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：steinmetz3d（两正交圆柱公共体/方盖 4:π）、zunheng*（圆柱挖圆锥推半球）、
 * archimedes3d（球+双锥=柱 2:3:1）、paraboloid3d（旋转抛物体=外接圆柱一半）、
 * pappus3d（面积/弧长×形心路程）都针对不同对象；tricylinder3d 专补
 * 「三两两正交圆柱公共体 / 分段截面 / 牟合方盖推广」考点，一次画出三圆柱赤道大圆、
 * 六条两两交线、分段截面轮廓、牟合方盖方形截面、极点与体积/比值读数。
 * 2D 圆面积/2D 正方形在本分支不认识。
 */

import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/** 参数边界与默认 */
export const TRICYLINDER_R_DEFAULT = 2;        // 公共体半径（三条圆柱半径相同）
export const TRICYLINDER_R_MIN = 0.2;
export const TRICYLINDER_R_MAX = 20;
export const TRICYLINDER_CHECK_EPS = 1e-7;
export const TRICYLINDER_SEGMENTS_DEFAULT = 32;
export const TRICYLINDER_SEGMENTS_MIN = 8;
export const TRICYLINDER_SEGMENTS_MAX = 128;
export const TRICYLINDER_SLICES_DEFAULT = 4;
export const TRICYLINDER_SLICES_MIN = 1;
export const TRICYLINDER_SLICES_MAX = 12;
export const TRICYLINDER_LOOP_STEPS = 48;      // 赤道大圆 / 两两交线折线分段
export const TRICYLINDER_CROSS_STEPS = 64;     // 截面轮廓极坐标采样分段
export const TRICYLINDER_AREA_STEPS = 512;     // shoelace 截面积校验分段（高于出图精度）
export const TRICYLINDER_VOL_COEF = 8 * (2 - Math.SQRT2);          // V = 8(2−√2)r³
export const TRICYLINDER_BICY_COEF = 16 / 3;                       // 牟合方盖 16r³/3
export const TRICYLINDER_CUBE_COEF = 8;                            // 外接立方体 8r³
export const TRICYLINDER_VOL_RATIO = (3 / 2) * (2 - Math.SQRT2);   // V/V牟 ≈ 0.87868
export const TRICYLINDER_CUBE_RATIO = 2 - Math.SQRT2;              // V/(8r³) ≈ 0.58579
export const TRICYLINDER_VERTEX_SIZE_DEFAULT = 0.09;
export const TRICYLINDER_VERTEX_SIZE_MIN = 0.01;
export const TRICYLINDER_VERTEX_SIZE_MAX = 1;
export const TRICYLINDER_LABEL_LIFT_DEFAULT = 0.15;
export const TRICYLINDER_MODE_DEFAULT = 'both';
export const TRICYLINDER_MODES = Object.freeze(['both', 'solid', 'comparison']);
export const TRICYLINDER_AXES = Object.freeze(['x', 'y', 'z']);
/** 配色：交线 / 赤道大圆 / 截面轮廓 / 方盖方形截面 / 极轴 / 标注色单独 */
export const TRICYLINDER_COLORS = Object.freeze(['#f59e0b', '#0ea5e9', '#7c3aed', '#e11d48', '#222222', '#16a34a']);

const DEFAULT_LABEL_COLOR = '#222222';
const INTEG_STEPS = 2000;
const SPLIT_U = 1 / Math.SQRT2;   // |w|/r 的分界：1/√2

const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseTricylinderCenter(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 复合 Simpson 积分（偶数段） */
function simpson(f, a, b, n) {
  const steps = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / steps;
  let acc = f(a) + f(b);
  for (let i = 1; i < steps; i++) acc += (i % 2 === 0 ? 2 : 4) * f(a + i * h);
  return acc * h / 3;
}

/** 局部坐标 (a,b,w) 依极轴映射到世界坐标（循环置换，保持右手系），w 为沿极轴的偏移 */
function localToWorld(axis, center, a, b, w) {
  if (axis === 'x') return [center[0] + w, center[1] + a, center[2] + b];
  if (axis === 'y') return [center[0] + b, center[1] + w, center[2] + a];
  return [center[0] + a, center[1] + b, center[2] + w];
}

/** 截面积解析式：正方形 ∩ 圆盘（分段闭式） */
export function tricylinderArea(w, r) {
  const u = Math.abs(w) / r;
  const a = Math.sqrt(Math.max(0, r * r - w * w));
  if (u >= SPLIT_U) return 4 * a * a;                       // 圆盘不切角
  return 4 * Math.abs(w) * a + Math.PI * r * r - 4 * r * r * Math.asin(u); // 圆盘切去四角
}

/** 截面极坐标边界半径：到正方形边与圆盘的最小值 */
function polarRadius(theta, a, r) {
  const c = Math.abs(Math.cos(theta));
  const s = Math.abs(Math.sin(theta));
  let rho = r;
  if (c > 1e-12) rho = Math.min(rho, a / c);
  if (s > 1e-12) rho = Math.min(rho, a / s);
  return rho;
}

/** shoelace 截面积（极坐标多边形），用于与解析式互校 */
function polarShoelaceArea(a, r, steps) {
  let area = 0;
  for (let i = 0; i < steps; i++) {
    const t1 = 2 * Math.PI * i / steps;
    const t2 = 2 * Math.PI * (i + 1) / steps;
    area += 0.5 * polarRadius(t1, a, r) * polarRadius(t2, a, r) * Math.sin(t2 - t1);
  }
  return area;
}

/**
 * 纯几何解：三圆柱公共体。
 * 返回 { ok, center, r, axis, mode, slices, samples,
 *        V, Vnumeric, Vbicyl, Vcube, ratio, cubeRatio, checks }。
 */
export function tricylinderGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const center = c.center === undefined ? [0, 0, 0] : parseTricylinderCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const r = c.radius === undefined ? TRICYLINDER_R_DEFAULT : num(c.radius);
  if (r === null || !Number.isFinite(r) || r < TRICYLINDER_R_MIN || r > TRICYLINDER_R_MAX) {
    return { ok: false, error: `radius 需为 ${TRICYLINDER_R_MIN}~${TRICYLINDER_R_MAX}` };
  }

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !TRICYLINDER_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? TRICYLINDER_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !TRICYLINDER_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/solid/comparison' };

  const slices = c.slices === undefined ? TRICYLINDER_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < TRICYLINDER_SLICES_MIN || slices > TRICYLINDER_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${TRICYLINDER_SLICES_MIN}~${TRICYLINDER_SLICES_MAX} 整数` };
  }

  // 解析量
  const V = TRICYLINDER_VOL_COEF * r * r * r;     // V = 8(2−√2)r³
  const Vbicyl = TRICYLINDER_BICY_COEF * r * r * r; // 牟合方盖 16r³/3
  const Vcube = TRICYLINDER_CUBE_COEF * r * r * r;  // 外接立方体 8r³
  const ratio = V / Vbicyl;                         // = (3/2)(2−√2)
  const cubeRatio = V / Vcube;                      // = 2−√2

  // Simpson 数值积分（分段解析式自带 kink，2000 段足够收敛）
  const Vnumeric = simpson((w) => tricylinderArea(w, r), -r, r, INTEG_STEPS);

  // 采样高度：截面半边 a、截面积、牟合方盖方形截面积、是否被圆盘切角
  const samples = [];
  let pythErr = 0, areaErr = 0, bicylErr = 0;
  for (let i = 0; i < slices; i++) {
    const w = r * (2 * (i + 1) / (slices + 1) - 1);   // 落在 (-r, r)
    const a = Math.sqrt(Math.max(0, r * r - w * w));
    const aExpect = tricylinderArea(w, r);
    const aNumeric = polarShoelaceArea(a, r, TRICYLINDER_AREA_STEPS);
    const bicylArea = 4 * a * a;
    pythErr = Math.max(pythErr, Math.abs(a * a + w * w - r * r));
    areaErr = Math.max(areaErr, Math.abs(aNumeric - aExpect));
    bicylErr = Math.max(bicylErr, Math.abs(bicylArea - 4 * (r * r - w * w)));
    samples.push({
      w: r4(w), a: r4(a), area: r4(aExpect), areaNumeric: r4(aNumeric),
      bicylArea: r4(bicylArea), clipped: Math.abs(w) / r < SPLIT_U,
    });
  }

  const midArea = tricylinderArea(0, r);                       // 应为 πr²
  const wSplit = r * SPLIT_U;
  const splitLow = tricylinderArea(wSplit * (1 - 1e-9), r);     // 切角分支趋近值
  const splitHigh = tricylinderArea(wSplit * (1 + 1e-9), r);    // 方盖分支趋近值
  const tol = TRICYLINDER_CHECK_EPS * 100 * Math.max(1, V);
  const checks = {
    pythErr,
    areaShoelaceErr: areaErr,
    bicylAreaErr: bicylErr,
    centerAreaErr: Math.abs(midArea - Math.PI * r * r),       // A(0)=πr²
    splitContinuityErr: Math.abs(splitLow - splitHigh),        // |w|=r/√2 两段连续
    splitValueErr: Math.abs(tricylinderArea(wSplit, r) - 2 * r * r), // 交界截面 2r²
    volFormulaErr: Math.abs(V - TRICYLINDER_VOL_COEF * r * r * r),
    ratioErr: Math.abs(ratio - TRICYLINDER_VOL_RATIO),
    cubeRatioErr: Math.abs(cubeRatio - TRICYLINDER_CUBE_RATIO),
    chainBicylErr: Math.abs(V - ratio * Vbicyl),
    chainCubeErr: Math.abs(V - cubeRatio * Vcube),
    numericVolErr: Math.abs(Vnumeric - V),
  };
  for (const [key, val] of Object.entries(checks)) {
    const eps = key === 'numericVolErr' ? tol : (key === 'areaShoelaceErr' ? tol * 10 : tol);
    if (val > eps) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }
  // 子集关系：三圆柱公共体严格小于牟合方盖
  if (!(V < Vbicyl)) return { ok: false, error: '子集关系 V<V牟 校验失败' };

  return {
    ok: true, center, r, axis, mode, slices, samples,
    V, Vnumeric, Vbicyl, Vcube, ratio, cubeRatio, checks,
  };
}

export function resolveTricylinder3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['ridgeColor', 'equatorColor', 'sectionColor', 'bicylColor', 'axisColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = tricylinderGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const segments = c.segments === undefined ? TRICYLINDER_SEGMENTS_DEFAULT : num(c.segments);
  if (segments === null || !Number.isInteger(segments) || segments < TRICYLINDER_SEGMENTS_MIN || segments > TRICYLINDER_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${TRICYLINDER_SEGMENTS_MIN}~${TRICYLINDER_SEGMENTS_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? TRICYLINDER_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < TRICYLINDER_VERTEX_SIZE_MIN || vertexSize > TRICYLINDER_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${TRICYLINDER_VERTEX_SIZE_MIN}~${TRICYLINDER_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? TRICYLINDER_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asAxis', 'asCylinderEq', 'asRidges', 'asSections', 'asBicylSquare', 'asVertices', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asAxis: true,
    asCylinderEq: geo.mode !== 'solid',
    asRidges: true,
    asSections: geo.mode !== 'comparison',
    asBicylSquare: geo.mode === 'comparison',
    asVertices: true,
    asLabels: true,
    asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'tri3d' : c.id;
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

  const pal = TRICYLINDER_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const ridgeColor = color(c.ridgeColor !== undefined ? c.ridgeColor : colors[0], pal[0]);
  const equatorColor = color(c.equatorColor !== undefined ? c.equatorColor : colors[1], pal[1]);
  const sectionColor = color(c.sectionColor !== undefined ? c.sectionColor : colors[2], pal[2]);
  const bicylColor = color(c.bicylColor !== undefined ? c.bicylColor : colors[3], pal[3]);
  const axisColor = color(c.axisColor !== undefined ? c.axisColor : colors[4], pal[4]);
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
  const C = geo.center;
  const r = geo.r;
  const axis = geo.axis;
  const W = (a, b, w) => localToWorld(axis, C, a, b, w);
  const lift = (q) => {
    const p = q.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift;
    return p;
  };

  /** 闭合折线：ptAt(theta) 返回局部 (a,b,w)，按 steps 采样 */
  const addLoop = (ptAt, steps, col, pfx) => {
    const pts = [];
    for (let i = 0; i < steps; i++) pts.push(ptAt(2 * Math.PI * i / steps));
    for (let i = 0; i < steps; i++) {
      items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(pts[i]), r4Vec(pts[(i + 1) % steps]), col));
    }
  };

  // 极轴：沿极轴贯穿公共体
  if (flags.asAxis) {
    const span = r + 1;
    items.push(mkLine(nextId(`${stem}_axis`.slice(0, 64)),
      r4Vec(W(0, 0, -span)), r4Vec(W(0, 0, span)), axisColor));
  }

  // 三条圆柱赤道大圆（局部 a-b / a-w / b-w 平面内半径 r 的圆）
  if (flags.asCylinderEq) {
    addLoop((th) => [r * Math.cos(th), r * Math.sin(th), 0], TRICYLINDER_LOOP_STEPS, equatorColor, `${stem}_eqab`.slice(0, 58));
    addLoop((th) => [r * Math.cos(th), 0, r * Math.sin(th)], TRICYLINDER_LOOP_STEPS, equatorColor, `${stem}_eqaw`.slice(0, 58));
    addLoop((th) => [0, r * Math.cos(th), r * Math.sin(th)], TRICYLINDER_LOOP_STEPS, equatorColor, `${stem}_eqbw`.slice(0, 58));
  }

  // 两两交线（6 条闭合曲线）：C₂∩C₃: b=±w；C₁∩C₃: a=±w；C₁∩C₂: a=±b
  if (flags.asRidges) {
    addLoop((th) => [r * Math.cos(th), r * Math.sin(th), r * Math.sin(th)], TRICYLINDER_LOOP_STEPS, ridgeColor, `${stem}_r23p`.slice(0, 58));
    addLoop((th) => [r * Math.cos(th), -r * Math.sin(th), r * Math.sin(th)], TRICYLINDER_LOOP_STEPS, ridgeColor, `${stem}_r23m`.slice(0, 58));
    addLoop((th) => [r * Math.sin(th), r * Math.cos(th), r * Math.sin(th)], TRICYLINDER_LOOP_STEPS, ridgeColor, `${stem}_r13p`.slice(0, 58));
    addLoop((th) => [-r * Math.sin(th), r * Math.cos(th), r * Math.sin(th)], TRICYLINDER_LOOP_STEPS, ridgeColor, `${stem}_r13m`.slice(0, 58));
    addLoop((th) => [r * Math.cos(th), r * Math.cos(th), r * Math.sin(th)], TRICYLINDER_LOOP_STEPS, ridgeColor, `${stem}_r12p`.slice(0, 58));
    addLoop((th) => [r * Math.cos(th), -r * Math.cos(th), r * Math.sin(th)], TRICYLINDER_LOOP_STEPS, ridgeColor, `${stem}_r12m`.slice(0, 58));
  }

  // 采样截面轮廓（正方形 ∩ 圆盘的极坐标边界）
  if (flags.asSections) {
    geo.samples.forEach((sm, i) => {
      const a = Math.sqrt(Math.max(0, r * r - sm.w * sm.w));
      addLoop((th) => [polarRadius(th, a, r) * Math.cos(th), polarRadius(th, a, r) * Math.sin(th), sm.w],
        TRICYLINDER_CROSS_STEPS, sectionColor, `${stem}_sec${i}`.slice(0, 56));
    });
  }

  // 同高度的牟合方盖方形截面（对照：圆盘切角前的方形）
  if (flags.asBicylSquare) {
    geo.samples.forEach((sm, i) => {
      const a = Math.sqrt(Math.max(0, r * r - sm.w * sm.w));
      const corners = [[a, a, sm.w], [-a, a, sm.w], [-a, -a, sm.w], [a, -a, sm.w]];
      for (let k = 0; k < 4; k++) {
        items.push(mkLine(nextId(`${stem}_bi${i}_${k}`.slice(0, 64)), r4Vec(corners[k]), r4Vec(corners[(k + 1) % 4]), bicylColor));
      }
    });
  }

  // 六个极点 (±r,0,0)/(0,±r,0)/(0,0,±r)
  if (flags.asVertices) {
    for (const [q, tag] of [
      [[r, 0, 0], 'px'], [[-r, 0, 0], 'nx'],
      [[0, r, 0], 'py'], [[0, -r, 0], 'ny'],
      [[0, 0, r], 'pw'], [[0, 0, -r], 'nw'],
    ]) items.push(mkPoint(nextId(`${stem}_v${tag}`.slice(0, 64)), r4Vec(W(q[0], q[1], q[2])), ridgeColor, vertexSize));
  }

  // 标注
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_ltri`.slice(0, 64)), '三圆柱公共体（三正交圆柱交集）', r4Vec(lift(W(0, 0, r)))));
    items.push(mkLabel(nextId(`${stem}_lsec`.slice(0, 64)), '截面=方形∩圆盘（|w|<r/√2 切角）', r4Vec(lift(W(r, r, 0)))));
    items.push(mkLabel(nextId(`${stem}_lbic`.slice(0, 64)), '牟合方盖方形截面 4(r²−w²)', r4Vec(lift(W(-r, 0, 0)))));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = W(r, 0, r + labelLift * 2);
    const at = (n) => {
      const p = base.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(p);
    };
    items.push(mkLabel(nextId(`${stem}_rtitle`), `三圆柱公共体体积定理（半径 r=${r4(r)}，极轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rlayer`), `截面 A(w)=4(r²−w²)（|w|≥r/√2）或 4|w|a+πr²−4r²arcsin(|w|/r)（切角），A(0)=πr²`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rvol`), `V=8(2−√2)r³=${r4(geo.V)}；数值积分=${r4(geo.Vnumeric)}（残差=${geo.checks.numericVolErr.toExponential(1)}）`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rbic`), `V牟合方盖=16r³/3=${r4(geo.Vbicyl)}；V/V牟=${r4(geo.ratio)}=(3/2)(2−√2)`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rcube`), `外接立方体 8r³=${r4(geo.Vcube)}；V/(8r³)=${r4(geo.cubeRatio)}=2−√2`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(C), r: r4(r), axis, mode: geo.mode, slices: geo.slices,
      V: r4(geo.V), Vnumeric: r4(geo.Vnumeric), Vbicyl: r4(geo.Vbicyl), Vcube: r4(geo.Vcube),
      ratio: r4(geo.ratio), cubeRatio: r4(geo.cubeRatio),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      samples: geo.samples,
      ridgeColor, equatorColor, sectionColor, bicylColor, axisColor, labelColor, colors, opacity: lineOpacity,
      segments, loops: TRICYLINDER_LOOP_STEPS, crossSteps: TRICYLINDER_CROSS_STEPS,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
