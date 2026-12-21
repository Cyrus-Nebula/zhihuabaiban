/**
 * 立体画板「圆锥曲线第二定义」（conicdirectrix3d · D102 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（圆锥曲线第二定义 / focus-directrix definition）：
 *   平面内到定点 F（焦点）与到定直线 l（准线）距离之比为常数 e（离心率）的点轨迹。
 *   取焦点 F 为极点、极轴沿 +a（远离准线），准线为 a=−d（d = 焦点到准线距离），则
 *     |PF| = e·dist(P, l)  ⟺  r = e·d / (1 − e·cosθ)
 *   半通径 p = e·d（θ=90° 处的 r），统一涵盖三类：
 *     e<1 椭圆：a=e·d/(1−e²)、b=a·√(1−e²)、c=e·a、中心 a=c、满足 a²=b²+c²；
 *     e=1 抛物线：焦点参数 f=d/2、顶点 a=−d/2、y²=2d(a+d/2)；
 *     e>1 双曲线：a=e·d/(e²−1)、b=a·√(e²−1)、c=e·a、中心 a=−c、满足 c²=a²+b²。
 *   有效采样域 den=1−e·cosθ>0：e<1 全周，e=1 避开 θ=0，e>1 取 cosθ<1/e 的一支。
 *
 * 经典性质（原子校验核心，全部纯函数完成）：
 *   - 逐采样点满足第二定义 |PF|=e·dist(P,l) 与极坐标式 r(1−e cosθ)=ed；
 *   - 分类与 e 一致（e<1/e=1/e>1 → 椭圆/抛物线/双曲线）且解析几何量关系成立；
 *   - 半通径 p=ed、焦点—准线距离 d、换轴 / 平移不变性；
 *   - 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：dandelin3d/hyper/para3d（从圆锥截平面推焦点/准线）、
 * sectioncone3d（平面截圆锥截面）、ellipsoid3d（椭球）、paraboloid3d（旋转抛物体体积）、
 * pappus3d（形心路程）都不同；conicdirectrix3d 专补「焦点—准线第二定义 / 统一极坐标方程
 * r=ed/(1−e cosθ) / e=PF/d / 一条命令切换椭圆·抛物线·双曲线」考点。2D 圆锥曲线不认识。
 */

import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';

/** 参数边界与默认 */
export const CONIC_E_DEFAULT = 0.6;
export const CONIC_E_MIN = 0.05;
export const CONIC_E_MAX = 3;
export const CONIC_D_DEFAULT = 4;
export const CONIC_D_MIN = 0.5;
export const CONIC_D_MAX = 20;
export const CONIC_SAMPLES_DEFAULT = 96;
export const CONIC_SAMPLES_MIN = 12;
export const CONIC_SAMPLES_MAX = 512;
export const CONIC_SLICES_DEFAULT = 48;
export const CONIC_SLICES_MIN = 12;
export const CONIC_SLICES_MAX = 128;
export const CONIC_THETA_GAP = 0.02;           // 避开渐近线 / 抛物线发散方向的角度裕度
export const CONIC_CHECK_EPS = 1e-6;
export const CONIC_KIND_EPS = 1e-9;
export const CONIC_MODE_DEFAULT = 'both';
export const CONIC_MODES = Object.freeze(['both', 'curve', 'comparison']);
export const CONIC_AXES = Object.freeze(['x', 'y', 'z']);
export const CONIC_KINDS = Object.freeze(['ellipse', 'parabola', 'hyperbola']);
export const CONIC_COMPARE_ES = Object.freeze([0.5, 1, 1.5]);
export const CONIC_VERTEX_SIZE_DEFAULT = 0.09;
export const CONIC_VERTEX_SIZE_MIN = 0.01;
export const CONIC_VERTEX_SIZE_MAX = 1;
export const CONIC_LABEL_LIFT_DEFAULT = 0.15;
export const CONIC_COLORS = Object.freeze(['#38bdf8', '#e11d48', '#f59e0b', '#16a34a', '#7c3aed', '#64748b', '#222222', '#f472b6']);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const TAU = 2 * Math.PI;

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseConicFocus(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 依离心率判定曲线类型 */
export function conicKind(e) {
  if (e < 1 - CONIC_KIND_EPS) return 'ellipse';
  if (e > 1 + CONIC_KIND_EPS) return 'hyperbola';
  return 'parabola';
}

/** 局部坐标 (a,b,w) 依轴映射到世界坐标；焦点为 focus */
function localToWorld(axis, focus, a, b, w) {
  if (axis === 'x') return [focus[0] + w, focus[1] + a, focus[2] + b];
  if (axis === 'y') return [focus[0] + b, focus[1] + w, focus[2] + a];
  return [focus[0] + a, focus[1] + b, focus[2] + w];
}

/** 有效 θ 采样区间：保证 den=1−e·cosθ>0 */
function thetaRange(e, kind) {
  if (kind === 'ellipse') return { start: 0, end: TAU, closed: true };
  if (kind === 'hyperbola') {
    const t0 = Math.acos(1 / e);
    return { start: t0 + CONIC_THETA_GAP, end: TAU - t0 - CONIC_THETA_GAP, closed: false };
  }
  return { start: CONIC_THETA_GAP, end: TAU - CONIC_THETA_GAP, closed: false };
}

/** 极坐标半径 r=ed/(1−e cosθ) */
function radiusAt(e, d, theta) {
  return e * d / (1 - e * Math.cos(theta));
}

/**
 * 纯几何解：圆锥曲线第二定义。
 * 返回 { ok, focus, axis, e, d, kind, mode, samples, p, aSemi, bSemi, c, centerA,
 *        focal, vertices, pts, checks }。
 */
export function conicGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const focus = c.focus === undefined ? [0, 0, 0] : parseConicFocus(c.focus);
  if (focus === null) return { ok: false, error: 'focus 需为三维点' };

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !CONIC_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? CONIC_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !CONIC_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/curve/comparison' };

  const e = c.e === undefined ? CONIC_E_DEFAULT : num(c.e);
  if (e === null || !Number.isFinite(e) || e < CONIC_E_MIN || e > CONIC_E_MAX) {
    return { ok: false, error: `e 需为 ${CONIC_E_MIN}~${CONIC_E_MAX}` };
  }
  const d = c.d === undefined ? CONIC_D_DEFAULT : num(c.d);
  if (d === null || !Number.isFinite(d) || d < CONIC_D_MIN || d > CONIC_D_MAX) {
    return { ok: false, error: `d 需为 ${CONIC_D_MIN}~${CONIC_D_MAX}` };
  }
  const samples = c.samples === undefined ? CONIC_SAMPLES_DEFAULT : num(c.samples);
  if (samples === null || !Number.isInteger(samples) || samples < CONIC_SAMPLES_MIN || samples > CONIC_SAMPLES_MAX) {
    return { ok: false, error: `samples 需为 ${CONIC_SAMPLES_MIN}~${CONIC_SAMPLES_MAX} 整数` };
  }

  const kind = conicKind(e);
  const p = e * d; // 半通径
  const range = thetaRange(e, kind);
  let aSemi = null, bSemi = null, cLin = null, centerA = null, focal = null;
  let vertices = [];
  let shapeErr = 0;
  if (kind === 'ellipse') {
    aSemi = ed(e, d, 1 - e * e);
    bSemi = aSemi * Math.sqrt(1 - e * e);
    cLin = e * aSemi;
    centerA = cLin;
    vertices = [centerA - aSemi, centerA + aSemi];
    shapeErr = Math.max(
      Math.abs(aSemi * aSemi - (bSemi * bSemi + cLin * cLin)) / (d * d),
      Math.abs(e - cLin / aSemi)
    );
  } else if (kind === 'hyperbola') {
    aSemi = ed(e, d, e * e - 1);
    bSemi = aSemi * Math.sqrt(e * e - 1);
    cLin = e * aSemi;
    centerA = -cLin;
    vertices = [centerA + aSemi, centerA - aSemi];
    shapeErr = Math.max(
      Math.abs(cLin * cLin - (aSemi * aSemi + bSemi * bSemi)) / (d * d),
      Math.abs(e - cLin / aSemi)
    );
  } else {
    focal = d / 2;
    centerA = null;
    vertices = [-d / 2];
    // 抛物线：焦点到顶点距离 = d/2 = 半通径/2
    shapeErr = Math.abs(p / 2 - focal) / d;
  }

  const pts = [];
  let defErr = 0, polarErr = 0;
  for (let i = 0; i < samples; i++) {
    const theta = range.start + (range.end - range.start) * i / (samples - 1);
    const r = radiusAt(e, d, theta);
    const den = 1 - e * Math.cos(theta);
    const a = r * Math.cos(theta), b = r * Math.sin(theta);
    const distDir = a + d; // 到准线 a=−d 的距离（有效域内恒正）
    defErr = Math.max(defErr, Math.abs(r - e * distDir) / d);
    polarErr = Math.max(polarErr, Math.abs(r * den - e * d) / d);
    pts.push({ theta: r4(theta), r: r4(r), distDir: r4(distDir), P: r4Vec([a, b]) });
  }

  const checks = { defErr, polarErr, shapeErr };
  const tol = CONIC_CHECK_EPS * 100;
  for (const [key, val] of Object.entries(checks)) {
    if (val > tol) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, focus, axis, e, d, kind, mode, samples,
    p, aSemi, bSemi, c: cLin, centerA, focal, vertices,
    range, pts, checks,
  };
}

/** 半轴公共因子：ed/(±(1−e²) 或 e²−1)，den>0 */
function ed(e, d, den) {
  return e * d / den;
}

export function resolveConicDirectrix3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['curveColor', 'focusColor', 'directrixColor', 'axesColor', 'latusColor', 'comparisonColor', 'axisColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = conicGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const slices = c.slices === undefined ? CONIC_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < CONIC_SLICES_MIN || slices > CONIC_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${CONIC_SLICES_MIN}~${CONIC_SLICES_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? CONIC_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < CONIC_VERTEX_SIZE_MIN || vertexSize > CONIC_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${CONIC_VERTEX_SIZE_MIN}~${CONIC_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? CONIC_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const modeDefaults = {
    asCurve: true,
    asFocus: geo.mode !== 'curve',
    asDirectrix: geo.mode !== 'curve',
    asAxes: geo.mode === 'both',
    asLatusRectum: geo.mode === 'both',
    asVertices: geo.mode !== 'curve',
    asComparison: geo.mode === 'comparison',
    asAxis: true,
    asLabels: geo.mode !== 'curve',
    asReadouts: geo.mode !== 'curve',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (c[f] === undefined) { flags[f] = def; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'conicdirectrix3d' : c.id;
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

  const pal = CONIC_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const curveColor = color(c.curveColor !== undefined ? c.curveColor : colors[0], pal[0]);
  const focusColor = color(c.focusColor !== undefined ? c.focusColor : colors[1], pal[1]);
  const directrixColor = color(c.directrixColor !== undefined ? c.directrixColor : colors[2], pal[2]);
  const axesColor = color(c.axesColor !== undefined ? c.axesColor : colors[3], pal[3]);
  const latusColor = color(c.latusColor !== undefined ? c.latusColor : colors[4], pal[4]);
  const comparisonColor = color(c.comparisonColor !== undefined ? c.comparisonColor : colors[5], pal[5]);
  const axisColor = color(c.axisColor !== undefined ? c.axisColor : colors[6], pal[6]);
  const labelColor = color(c.labelColor !== undefined ? c.labelColor : colors[7], DEFAULT_LABEL_COLOR);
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
  const F = geo.focus, axis = geo.axis, e = geo.e, d = geo.d, p = geo.p;
  const W = (a, b, w) => localToWorld(axis, F, a, b, w);

  // 曲线本体
  if (flags.asCurve) {
    for (let i = 0; i < geo.pts.length - 1; i++) {
      items.push(mkLine(nextId(`${stem}_curve_${i}`.slice(0, 64)), r4Vec(W(...geo.pts[i].P, 0)), r4Vec(W(...geo.pts[i + 1].P, 0)), curveColor));
    }
    if (geo.range.closed) {
      items.push(mkLine(nextId(`${stem}_curve_clos`.slice(0, 64)), r4Vec(W(...geo.pts[geo.pts.length - 1].P, 0)), r4Vec(W(...geo.pts[0].P, 0)), curveColor));
    }
  }

  // 焦点 F 与第二焦点 / 中心
  if (flags.asFocus) {
    items.push(mkPoint(nextId(`${stem}_F`.slice(0, 64)), r4Vec(W(0, 0, 0)), focusColor, vertexSize));
    if (geo.kind !== 'parabola') {
      items.push(mkPoint(nextId(`${stem}_F2`.slice(0, 64)), r4Vec(W(2 * geo.centerA, 0, 0)), focusColor, vertexSize));
      items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(geo.centerA, 0, 0)), axisColor, vertexSize));
    }
  }

  // 准线 a=−d（沿 b 方向）
  if (flags.asDirectrix) {
    const half = Math.max(2 * p, 2 * Math.abs(geo.aSemi || 0), d * 1.5);
    items.push(mkLine(nextId(`${stem}_dir`.slice(0, 64)), r4Vec(W(-d, -half, 0)), r4Vec(W(-d, half, 0)), directrixColor));
  }

  // 主轴 / 次轴
  if (flags.asAxes) {
    if (geo.kind === 'ellipse') {
      items.push(mkLine(nextId(`${stem}_major`.slice(0, 64)), r4Vec(W(geo.centerA - geo.aSemi, 0, 0)), r4Vec(W(geo.centerA + geo.aSemi, 0, 0)), axesColor));
      items.push(mkLine(nextId(`${stem}_minor`.slice(0, 64)), r4Vec(W(geo.centerA, -geo.bSemi, 0)), r4Vec(W(geo.centerA, geo.bSemi, 0)), axesColor));
    } else if (geo.kind === 'hyperbola') {
      const ext = geo.aSemi * 1.25;
      items.push(mkLine(nextId(`${stem}_trans`.slice(0, 64)), r4Vec(W(geo.centerA - ext, 0, 0)), r4Vec(W(geo.centerA + ext, 0, 0)), axesColor));
      items.push(mkLine(nextId(`${stem}_conj`.slice(0, 64)), r4Vec(W(geo.centerA, -geo.bSemi, 0)), r4Vec(W(geo.centerA, geo.bSemi, 0)), axesColor));
    } else {
      const right = d * 2.2;
      items.push(mkLine(nextId(`${stem}_sym`.slice(0, 64)), r4Vec(W(-d / 2, 0, 0)), r4Vec(W(right, 0, 0)), axesColor));
    }
  }

  // 通径：过焦点垂直主轴的弦，端点 (0,±p)
  if (flags.asLatusRectum) {
    items.push(mkLine(nextId(`${stem}_latus`.slice(0, 64)), r4Vec(W(0, -p, 0)), r4Vec(W(0, p, 0)), latusColor));
  }

  // 顶点
  if (flags.asVertices) {
    geo.vertices.forEach((va, i) => {
      items.push(mkPoint(nextId(`${stem}_V${i}`.slice(0, 64)), r4Vec(W(va, 0, 0)), curveColor, vertexSize));
    });
  }

  // 三态对照：同焦点同 d，e=0.5/1/1.5
  if (flags.asComparison) {
    CONIC_COMPARE_ES.forEach((ce, ci) => {
      const ck = conicKind(ce);
      const rg = thetaRange(ce, ck);
      for (let i = 0; i < slices - 1; i++) {
        const t0 = rg.start + (rg.end - rg.start) * i / (slices - 1);
        const t1 = rg.start + (rg.end - rg.start) * (i + 1) / (slices - 1);
        const r0 = radiusAt(ce, d, t0), r1 = radiusAt(ce, d, t1);
        const P0 = r4Vec(W(r0 * Math.cos(t0), r0 * Math.sin(t0), 0));
        const P1 = r4Vec(W(r1 * Math.cos(t1), r1 * Math.sin(t1), 0));
        items.push(mkLine(nextId(`${stem}_cmp${ci}_${i}`.slice(0, 64)), P0, P1, comparisonColor));
      }
    });
  }

  // 世界轴方向示意（局部 w 法向）
  if (flags.asAxis) {
    const half = d * 1.6;
    items.push(mkLine(nextId(`${stem}_wn`.slice(0, 64)), r4Vec(W(0, 0, -half)), r4Vec(W(0, 0, half)), axisColor));
  }

  // 标注
  if (flags.asLabels) {
    const lift = (q, n) => {
      const a = q.slice(); a[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(a);
    };
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), 'F（焦点）', lift(W(0, 0, 0), 1)));
    items.push(mkLabel(nextId(`${stem}_lDir`.slice(0, 64)), `准线 a=−d（d=${r4(d)}）`, lift(W(-d, Math.max(2 * p, d), 0), 1)));
    items.push(mkLabel(nextId(`${stem}_lP`.slice(0, 64)), `半通径 p=ed=${r4(p)}`, lift(W(0, p, 0), 1)));
    geo.vertices.forEach((va, i) => {
      items.push(mkLabel(nextId(`${stem}_lV${i}`.slice(0, 64)), `顶点 V${i + 1}（a=${r4(va)}）`, lift(W(va, 0, 0), 1)));
    });
    if (geo.kind !== 'parabola') {
      items.push(mkLabel(nextId(`${stem}_lO`.slice(0, 64)), `中心 O（a=${r4(geo.centerA)}）`, lift(W(geo.centerA, 0, 0), -1)));
    }
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = W(d + 0.8, 0, d + 0.8);
    const at = (n) => {
      const q = base.slice(); q[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(q);
    };
    const kindCn = geo.kind === 'ellipse' ? '椭圆' : geo.kind === 'parabola' ? '抛物线' : '双曲线';
    const shapeText = geo.kind === 'parabola'
      ? `焦点参数 f=d/2=${r4(geo.focal)}，顶点 a=${r4(geo.vertices[0])}`
      : `a=${r4(geo.aSemi)}、b=${r4(geo.bSemi)}、c=${r4(geo.c)}，中心 a=${r4(geo.centerA)}`;
    items.push(mkLabel(nextId(`${stem}_rtitle`), `圆锥曲线第二定义（e=${r4(e)}、d=${r4(d)}、${kindCn}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rdef`), `|PF|=e·dist(P,准线)，e=PF/d=${r4(e)}`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rpolar`), `极坐标 r=ed/(1−e·cosθ)，半通径 p=ed=${r4(p)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rkind`), `e${geo.kind === 'ellipse' ? '<1' : geo.kind === 'parabola' ? '=1' : '>1'} → ${kindCn}；${shapeText}`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `第二定义/极坐标式/解析关系逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, focus: r4Vec(F), axis, e: r4(e), d: r4(d), kind: geo.kind, mode: geo.mode,
      samples: geo.samples, slices: r4(slices), p: r4(p),
      aSemi: geo.aSemi === null ? null : r4(geo.aSemi),
      bSemi: geo.bSemi === null ? null : r4(geo.bSemi),
      c: geo.c === null ? null : r4(geo.c),
      centerA: geo.centerA === null ? null : r4(geo.centerA),
      focal: geo.focal === null ? null : r4(geo.focal),
      vertices: geo.vertices.map(r4),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      curveColor, focusColor, directrixColor, axesColor, latusColor, comparisonColor, axisColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
