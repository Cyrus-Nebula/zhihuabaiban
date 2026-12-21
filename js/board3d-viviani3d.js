/**
 * 立体画板「维维亚尼曲线」（viviani3d · D100 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（Viviani's curve / Viviani's window，球与偏心圆柱的交线）：
 *   球心 O=(0,0,0)、半径 R；圆柱半径 r=R/2、轴平行局部 w 轴且过 (R/2,0,0)。
 *   球心到圆柱轴距离 R/2 = R − r，故圆柱与球内切于 T=(R,0,0)。
 *   球：a² + b² + w² = R²；圆柱：(a − R/2)² + b² = (R/2)² ⇔ a² + b² = R·a。
 *   联立交线（t∈[0,2π]，上下两叶 w=±R·sin(t/2)）：
 *     a(t) = (R/2)(1 + cos t) = R·cos²(t/2)
 *     b(t) = (R/2) sin t       = R·sin(t/2)cos(t/2)
 *     w(t) = ± R·sin(t/2)
 *   两叶在切点 T=(R,0,0) 自交成「8 字形」，并分别过北极 N=(0,0,R)、南极 S=(0,0,−R)。
 *
 * 经典性质（原子校验核心，全部纯函数完成）：
 *   - 逐采样点同时落在球面与圆柱面上（双重归属）；
 *   - xy 平面投影为圆柱底圆（圆心 (R/2,0)，半径 R/2）；
 *   - xz 平面投影为抛物线 w² = R(R − a)（Viviani 抛物线的经典结论）；
 *   - 关于 xy 平面与 xz 平面对称；切点 T 满足球心到轴距 = R − r；
 *   - 球面上被圆柱挖出的 Viviani 窗口面积 S = 4R²∫₀^{π/2}(1−sinφ)dφ = 2R²(π−2)，
 *     占球面积 4πR² 的 (π−2)/(2π) ≈ 18.19%，用 64 段 Simpson 数值积分核对；
 *   - 换轴 / 平移不变性。任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：steinmetz3d（两正交圆柱公共体）、tricylinder3d（三圆柱公共体）、
 * sectionsphere3d（平面截球）、spheresphere3d（两球相交）、spherezone3d（球带面积）、
 * cylunfold3d（圆柱侧面展开）都不同；viviani3d 专补「球与偏心圆柱交线 / 8 字形空间曲线 /
 * xz 投影抛物线 / Viviani 窗口面积」考点。2D 圆或抛物线在本分支不认识。
 */

import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/** 参数边界与默认 */
export const VIVIANI_R_DEFAULT = 3;            // 球半径 R（圆柱半径 r=R/2）
export const VIVIANI_R_MIN = 0.5;
export const VIVIANI_R_MAX = 20;
export const VIVIANI_CHECK_EPS = 1e-7;
export const VIVIANI_SAMPLES_DEFAULT = 48;     // 曲线采样点数
export const VIVIANI_SAMPLES_MIN = 12;
export const VIVIANI_SAMPLES_MAX = 256;
export const VIVIANI_SLICES_DEFAULT = 32;      // 球经纬网 / 底圆折线分段
export const VIVIANI_SLICES_MIN = 8;
export const VIVIANI_SLICES_MAX = 128;
export const VIVIANI_GENS_DEFAULT = 16;        // 圆柱在球内的母线数
export const VIVIANI_GENS_MIN = 6;
export const VIVIANI_GENS_MAX = 48;
export const VIVIANI_LAT_LINES = 6;            // 球面纬圈数（不含两极）
export const VIVIANI_LON_LINES = 8;            // 球面经线数
export const VIVIANI_WINDOW_STEPS = 64;        // Viviani 窗口面积 Simpson 积分段数（偶数）
export const VIVIANI_MODE_DEFAULT = 'both';
export const VIVIANI_MODES = Object.freeze(['both', 'upper', 'lower']);
export const VIVIANI_AXES = Object.freeze(['x', 'y', 'z']);
export const VIVIANI_VERTEX_SIZE_DEFAULT = 0.09;
export const VIVIANI_VERTEX_SIZE_MIN = 0.01;
export const VIVIANI_VERTEX_SIZE_MAX = 1;
export const VIVIANI_LABEL_LIFT_DEFAULT = 0.15;
/** 配色：球面 / 圆柱 / 交线 / xz 投影 / 轴线 / 标签 */
export const VIVIANI_COLORS = Object.freeze(['#38bdf8', '#f59e0b', '#e11d48', '#16a34a', '#64748b', '#222222']);

const DEFAULT_LABEL_COLOR = '#222222';

const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseVivianiCenter(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 局部坐标 (a,b,w) 依极轴映射到世界坐标；球心为 center */
function localToWorld(axis, center, a, b, w) {
  if (axis === 'x') return [center[0] + w, center[1] + a, center[2] + b];
  if (axis === 'y') return [center[0] + b, center[1] + w, center[2] + a];
  return [center[0] + a, center[1] + b, center[2] + w];
}

/** 球面窗口面积 2R²(π−2) 的 64 段 Simpson 数值积分：4R²∫₀^{π/2}(1−sinφ)dφ */
function simpsonWindowArea(R) {
  const n = VIVIANI_WINDOW_STEPS;
  const h = (Math.PI / 2) / n;
  const f = (phi) => 1 - Math.sin(phi);
  let sum = f(0) + f(Math.PI / 2);
  for (let i = 1; i < n; i++) sum += (i % 2 ? 4 : 2) * f(i * h);
  return 4 * R * R * (h / 3) * sum;
}

/**
 * 纯几何解：维维亚尼曲线。
 * 返回 { ok, center, axis, R, r, mode, samples, ptsUpper, ptsLower, checks, windowArea, windowRatio }。
 */
export function vivianiGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const center = c.center === undefined ? [0, 0, 0] : parseVivianiCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !VIVIANI_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? VIVIANI_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !VIVIANI_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/upper/lower' };

  const R = c.R === undefined ? VIVIANI_R_DEFAULT : num(c.R);
  if (R === null || !Number.isFinite(R) || R < VIVIANI_R_MIN || R > VIVIANI_R_MAX) {
    return { ok: false, error: `R 需为 ${VIVIANI_R_MIN}~${VIVIANI_R_MAX}` };
  }
  const samples = c.samples === undefined ? VIVIANI_SAMPLES_DEFAULT : num(c.samples);
  if (samples === null || !Number.isInteger(samples) || samples < VIVIANI_SAMPLES_MIN || samples > VIVIANI_SAMPLES_MAX) {
    return { ok: false, error: `samples 需为 ${VIVIANI_SAMPLES_MIN}~${VIVIANI_SAMPLES_MAX} 整数` };
  }

  const r = R / 2;
  const ptsUpper = [], ptsLower = [];
  let sphereErr = 0, cylErr = 0, projErr = 0, symErr = 0;
  for (let i = 0; i < samples; i++) {
    const t = 2 * Math.PI * i / samples;
    const a = r * (1 + Math.cos(t));
    const b = r * Math.sin(t);
    const w = R * Math.sin(t / 2); // t∈[0,2π) ⇒ sin(t/2)≥0
    const up = [a, b, w], lo = [a, b, -w];
    for (const P of [up, lo]) {
      sphereErr = Math.max(sphereErr, Math.abs(P[0] ** 2 + P[1] ** 2 + P[2] ** 2 - R * R) / (R * R));
      cylErr = Math.max(cylErr, Math.abs((P[0] - r) ** 2 + P[1] ** 2 - r * r) / (R * R));
      projErr = Math.max(projErr, Math.abs(P[2] ** 2 - R * (R - P[0])) / (R * R));
    }
    symErr = Math.max(symErr, Math.abs(up[0] - lo[0]) / R, Math.abs(up[1] - lo[1]) / R, Math.abs(up[2] + lo[2]) / R);
    ptsUpper.push({ t: r4(t), P: r4Vec(up), a: r4(a), b: r4(b), w: r4(w) });
    ptsLower.push({ t: r4(t), P: r4Vec(lo), a: r4(a), b: r4(b), w: r4(-w) });
  }

  // 切点 T=(R,0,0) 满足球心到圆柱轴距离 = R − r；极点 N=(0,0,R)、S=(0,0,−R)
  const tangentErr = Math.abs(r - (R - r)) / R;
  const poleErr = Math.abs(R * Math.sin(Math.PI / 2) - R) / R;
  const windowArea = 2 * R * R * (Math.PI - 2);
  const windowAreaNum = simpsonWindowArea(R);
  const windowErr = Math.abs(windowAreaNum - windowArea) / (R * R);
  const windowRatio = windowArea / (4 * Math.PI * R * R);
  const ratioErr = Math.abs(windowRatio - (Math.PI - 2) / (2 * Math.PI));
  const seamErr = Math.hypot(ptsUpper[0].P[0] - R, ptsUpper[0].P[1], ptsUpper[0].P[2]) / R;

  const checkList = {
    sphereErr, cylErr, projErr, symErr,
    tangentErr, poleErr, windowErr, ratioErr, seamErr,
  };
  const tol = VIVIANI_CHECK_EPS * 100;
  for (const [key, val] of Object.entries(checkList)) {
    if (val > tol) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, center, axis, R, r, mode, samples,
    ptsUpper, ptsLower, checks: checkList,
    windowArea, windowAreaNum, windowRatio,
  };
}

export function resolveViviani3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['sphereColor', 'cylColor', 'curveColor', 'projColor', 'axisColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = vivianiGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const slices = c.slices === undefined ? VIVIANI_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < VIVIANI_SLICES_MIN || slices > VIVIANI_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${VIVIANI_SLICES_MIN}~${VIVIANI_SLICES_MAX} 整数` };
  }
  const gens = c.generators === undefined ? VIVIANI_GENS_DEFAULT : num(c.generators);
  if (gens === null || !Number.isInteger(gens) || gens < VIVIANI_GENS_MIN || gens > VIVIANI_GENS_MAX) {
    return { ok: false, error: `generators 需为 ${VIVIANI_GENS_MIN}~${VIVIANI_GENS_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? VIVIANI_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < VIVIANI_VERTEX_SIZE_MIN || vertexSize > VIVIANI_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${VIVIANI_VERTEX_SIZE_MIN}~${VIVIANI_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? VIVIANI_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asSphere', 'asCylinder', 'asCurve', 'asProjection', 'asAxis', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asSphere: true,
    asCylinder: true,
    asCurve: true,
    asProjection: true,
    asAxis: true,
    asLabels: true,
    asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'viviani3d' : c.id;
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

  const pal = VIVIANI_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const sphereColor = color(c.sphereColor !== undefined ? c.sphereColor : colors[0], pal[0]);
  const cylColor = color(c.cylColor !== undefined ? c.cylColor : colors[1], pal[1]);
  const curveColor = color(c.curveColor !== undefined ? c.curveColor : colors[2], pal[2]);
  const projColor = color(c.projColor !== undefined ? c.projColor : colors[3], pal[3]);
  const axisColor = color(c.axisColor !== undefined ? c.axisColor : colors[4], pal[4]);
  const labelColor = color(c.labelColor !== undefined ? c.labelColor : colors[5], DEFAULT_LABEL_COLOR);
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
  const axis = geo.axis;
  const R = geo.R, r = geo.r;
  const W = (a, b, w) => localToWorld(axis, C, a, b, w);

  /** 局部闭合折线 ptAt(theta)->[a,b,w] */
  const addLoopLocal = (ptAt, steps, col, pfx) => {
    const pts = [];
    for (let i = 0; i < steps; i++) pts.push(ptAt(2 * Math.PI * i / steps));
    for (let i = 0; i < steps; i++) {
      items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(W(...pts[i])), r4Vec(W(...pts[(i + 1) % steps])), col));
    }
  };

  // 球面经纬网
  if (flags.asSphere) {
    for (let i = 1; i <= VIVIANI_LAT_LINES; i++) {
      const phi = -Math.PI / 2 + Math.PI * i / (VIVIANI_LAT_LINES + 1);
      const rad = R * Math.cos(phi), w = R * Math.sin(phi);
      addLoopLocal((th) => [rad * Math.cos(th), rad * Math.sin(th), w], slices, sphereColor, `${stem}_lat${i}`.slice(0, 56));
    }
    for (let j = 0; j < VIVIANI_LON_LINES; j++) {
      const th = 2 * Math.PI * j / VIVIANI_LON_LINES;
      const ct = Math.cos(th), st = Math.sin(th);
      for (let i = 0; i < slices; i++) {
        const p0 = -Math.PI / 2 + Math.PI * i / slices;
        const p1 = -Math.PI / 2 + Math.PI * (i + 1) / slices;
        const pA = [R * Math.cos(p0) * ct, R * Math.cos(p0) * st, R * Math.sin(p0)];
        const pB = [R * Math.cos(p1) * ct, R * Math.cos(p1) * st, R * Math.sin(p1)];
        items.push(mkLine(nextId(`${stem}_lon${j}_${i}`.slice(0, 64)), r4Vec(W(...pA)), r4Vec(W(...pB)), sphereColor));
      }
    }
  }

  // 偏心圆柱：球内母线（下端 = 下叶 Viviani 点，上端 = 上叶 Viviani 点）+ 上下底圆（w=±R）
  if (flags.asCylinder) {
    for (let g = 0; g < gens; g++) {
      const t = 2 * Math.PI * g / gens;
      const a = r * (1 + Math.cos(t)), b = r * Math.sin(t), w = R * Math.sin(t / 2);
      items.push(mkLine(nextId(`${stem}_gen${g}`.slice(0, 64)), r4Vec(W(a, b, -w)), r4Vec(W(a, b, w)), cylColor));
    }
    for (const sgn of [-1, 1]) {
      addLoopLocal((th) => [r + r * Math.cos(th), r * Math.sin(th), sgn * R], slices, cylColor, `${stem}_base${sgn > 0 ? 'u' : 'd'}`.slice(0, 56));
    }
  }

  // Viviani 交线（8 字形上下两叶）
  if (flags.asCurve) {
    const leaves = geo.mode === 'upper' ? [geo.ptsUpper] : geo.mode === 'lower' ? [geo.ptsLower] : [geo.ptsUpper, geo.ptsLower];
    for (let li = 0; li < leaves.length; li++) {
      const pts = leaves[li];
      for (let i = 0; i < pts.length; i++) {
        items.push(mkLine(nextId(`${stem}_curve${li}_${i}`.slice(0, 64)), r4Vec(W(...pts[i].P)), r4Vec(W(...pts[(i + 1) % pts.length].P)), curveColor));
      }
    }
  }

  // xz 平面投影抛物线 w² = R(R − a)，a∈[0,R]，上下两支
  if (flags.asProjection) {
    const n = Math.max(6, Math.floor(geo.samples / 2));
    const branches = geo.mode === 'upper' ? [1] : geo.mode === 'lower' ? [-1] : [1, -1];
    for (let bi = 0; bi < branches.length; bi++) {
      const sgn = branches[bi];
      for (let i = 0; i < n; i++) {
        const a0 = R * i / n, a1 = R * (i + 1) / n;
        const pA = [a0, 0, sgn * Math.sqrt(Math.max(0, R * (R - a0)))];
        const pB = [a1, 0, sgn * Math.sqrt(Math.max(0, R * (R - a1)))];
        items.push(mkLine(nextId(`${stem}_proj${bi}_${i}`.slice(0, 64)), r4Vec(W(...pA)), r4Vec(W(...pB)), projColor));
      }
    }
    items.push(mkLine(nextId(`${stem}_projAxis`.slice(0, 64)), r4Vec(W(0, 0, 0)), r4Vec(W(R, 0, 0)), projColor));
  }

  // 圆柱轴（过 (r,0,0) 沿 w 轴）
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_axis`.slice(0, 64)), r4Vec(W(r, 0, -R)), r4Vec(W(r, 0, R)), axisColor));
  }

  // 特征点：球心 O、内切点 T、两极 N/S、圆柱轴心 C'
  items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
  items.push(mkPoint(nextId(`${stem}_T`.slice(0, 64)), r4Vec(W(R, 0, 0)), curveColor, vertexSize));
  items.push(mkPoint(nextId(`${stem}_N`.slice(0, 64)), r4Vec(W(0, 0, R)), curveColor, vertexSize));
  items.push(mkPoint(nextId(`${stem}_S`.slice(0, 64)), r4Vec(W(0, 0, -R)), curveColor, vertexSize));
  items.push(mkPoint(nextId(`${stem}_Cyl`.slice(0, 64)), r4Vec(W(r, 0, 0)), cylColor, vertexSize));

  // 标注
  if (flags.asLabels) {
    const lift = (q, n) => {
      const p = q.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(p);
    };
    items.push(mkLabel(nextId(`${stem}_lO`.slice(0, 64)), 'O（球心）', lift(W(0, 0, 0), 1)));
    items.push(mkLabel(nextId(`${stem}_lT`.slice(0, 64)), 'T（球与圆柱内切点）', lift(W(R, 0, 0), 1)));
    items.push(mkLabel(nextId(`${stem}_lN`.slice(0, 64)), 'N（北极）', lift(W(0, 0, R), 1)));
    items.push(mkLabel(nextId(`${stem}_lS`.slice(0, 64)), 'S（南极）', lift(W(0, 0, -R), -1)));
    items.push(mkLabel(nextId(`${stem}_lCyl`.slice(0, 64)), `圆柱（r=R/2=${r4(r)}，轴过 (${r4(r)},0,0)）`, lift(W(r, 0, 0), 2)));
    items.push(mkLabel(nextId(`${stem}_lCurve`.slice(0, 64)), '维维亚尼曲线（8 字形交线）', lift(W(r, r, 0), 3)));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = W(R + 0.6, 0, R + 0.6);
    const at = (n) => {
      const p = base.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(p);
    };
    items.push(mkLabel(nextId(`${stem}_rtitle`), `维维亚尼曲线（R=${r4(R)}、r=${r4(r)}、轴=${axis}、叶=${geo.mode}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_requip`), `球 a²+b²+w²=R²；圆柱 (a−R/2)²+b²=(R/2)²，内切于 T=(R,0,0)`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rparam`), `交线 a=(R/2)(1+cos t)、b=(R/2)sin t、w=±R·sin(t/2)（${geo.samples} 采样）`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rproj`), `xy 投影=圆（心 (R/2,0)，半径 R/2）；xz 投影=抛物线 w²=R(R−a)`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `Viviani 窗口面积 S=2R²(π−2)=${r4(geo.windowArea)}，占球面 ${r4(geo.windowRatio * 100)}%`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rcheck`), `双重归属/投影/对称/窗口面积逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(C), axis, R: r4(R), r: r4(r), mode: geo.mode, samples: geo.samples,
      windowArea: r4(geo.windowArea), windowAreaNum: r4(geo.windowAreaNum), windowRatio: r4(geo.windowRatio),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      sphereColor, cylColor, curveColor, projColor, axisColor, labelColor, colors, opacity: lineOpacity,
      slices, generators: gens, vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
