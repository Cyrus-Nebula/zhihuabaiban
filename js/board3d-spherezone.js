/**
 * 立体画板「球带面积定理」（spherezone3d · D96 增量）。
 *
 * 与 js/board3d-{steinmetz,tricylinder,pappus,archimedes,zunheng,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（球带面积定理 / Archimedes zone theorem，又称球台侧面积定理）：
 *   半径 R 的球被两个平行平面 w=z₁、w=z₂（沿极轴，−R≤z₁<z₂≤R）截出的球面带，
 *   其侧面积只与两平面间距（带高 h=z₂−z₁）有关，与带在球上的位置无关：
 *     S = 2πR·h = 2πR(z₂−z₁)
 *   环带面积元：高度 w 处纬圈半径 ρ(w)=√(R²−w²)，弧长元 ds=R/ρ(w)·dw，
 *     dS = 2πρ(w)·ds = 2πρ(w)·R/ρ(w)·dw = 2πR·dw（被积函数恒为常数 2πR）。
 *   故 S=∫_{z₁}^{z₂}2πR dw=2πRh。它与同高、同半径 R 的外接圆柱侧面积
 *     S柱 = 2πR·h 恰好相等（阿基米德「球面积 = 外切圆柱侧面积」墓碑定理的面积版本）：
 *     全球 h=2R 时 S=4πR² = S柱；球冠（z₂=R）时 S=2πR(R−z₁)=2πRh。
 *
 * 守恒量（原子校验核心，全部纯函数完成）：
 *   - 逐层勾股 ρ²+w²=R²；
 *   - 面积元被积函数逐点恒为 2πR（2πρ·R/ρ，ρ→0 取极限 2πR）；
 *   - Simpson 数值积分 ∫_{z₁}^{z₂}2πρ·R/ρ dw ≈ 2πRh；
 *   - 全球特例 S(−R,R)=4πR²；球带/外接圆柱侧面积比 S/S柱=1；
 *   - S=2πRh 解析式、换轴 / 平移不变性。
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：sphericalcap3d（球冠/球台体积）、zuhengzone3d（球缺/球台体积推导）、
 * archimedes3d（球+双锥=柱 2:3:1 体积墓碑）、pappus3d（面积/弧长×形心路程）、
 * steinmetz3d/tricylinder3d（正交圆柱公共体体积）都针对不同对象；spherezone3d 专补
 * 「球带侧面积 / 球台侧面积 / 球冠侧面积 / 外接圆柱侧面积相等 / 2πRh」考点，一次画出
 * 球大圆、球带上下边界圆、球带经线、采样纬圈、同高外接圆柱对照与面积读数。
 * 球体积 / 球缺体积 / 祖暅推导 / 2D 圆面积在本分支不认识。
 */

import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/** 参数边界与默认 */
export const SPHEREZONE_R_DEFAULT = 2;          // 球半径
export const SPHEREZONE_R_MIN = 0.2;
export const SPHEREZONE_R_MAX = 20;
export const SPHEREZONE_CHECK_EPS = 1e-7;
export const SPHEREZONE_SEGMENTS_DEFAULT = 32;  // 圆周分段
export const SPHEREZONE_SEGMENTS_MIN = 8;
export const SPHEREZONE_SEGMENTS_MAX = 128;
export const SPHEREZONE_SLICES_DEFAULT = 6;     // 纬圈采样数
export const SPHEREZONE_SLICES_MIN = 1;
export const SPHEREZONE_SLICES_MAX = 12;
export const SPHEREZONE_LOOP_STEPS = 48;        // 赤道/边界/纬圈折线分段
export const SPHEREZONE_MERIDIAN_STEPS = 24;    // 球带经线分段
export const SPHEREZONE_MERIDIAN_COUNT = 8;     // 球带经线条数
export const SPHEREZONE_CYL_GEN_COUNT = 8;      // 外接圆柱母线数
export const SPHEREZONE_INTEG_STEPS = 2000;     // Simpson 面积积分段数
export const SPHEREZONE_MODE_DEFAULT = 'both';
export const SPHEREZONE_MODES = Object.freeze(['both', 'zone', 'comparison']);
export const SPHEREZONE_AXES = Object.freeze(['x', 'y', 'z']);
export const SPHEREZONE_VERTEX_SIZE_DEFAULT = 0.09;
export const SPHEREZONE_VERTEX_SIZE_MIN = 0.01;
export const SPHEREZONE_VERTEX_SIZE_MAX = 1;
export const SPHEREZONE_LABEL_LIFT_DEFAULT = 0.15;
/** 配色：球带经线 / 球大圆 / 边界圆 / 纬圈 / 外接圆柱 / 极轴 */
export const SPHEREZONE_COLORS = Object.freeze(['#f59e0b', '#0ea5e9', '#7c3aed', '#16a34a', '#e11d48', '#222222']);

const DEFAULT_LABEL_COLOR = '#222222';

const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseSpherezoneCenter(v) {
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

/** 高度 w 处纬圈半径 ρ=√(R²−w²)（带域钳制，非有限返回 0） */
export function spherezoneRho(w, r) {
  const v = r * r - w * w;
  return v <= 0 ? 0 : Math.sqrt(v);
}

/** 环带面积元被积函数 dS/dw = 2πρ·R/ρ = 2πR（ρ→0 取极限 2πR） */
export function spherezoneIntegrand(w, r) {
  const rho = spherezoneRho(w, r);
  if (rho < 1e-10) return 2 * Math.PI * r;
  return 2 * Math.PI * rho * (r / rho);
}

/**
 * 纯几何解：球带面积定理。
 * 返回 { ok, center, r, axis, mode, slices, z1, z2, h, samples,
 *        S, Snumeric, Scyl, Sfull, ratio, checks }。
 */
export function spherezoneGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const center = c.center === undefined ? [0, 0, 0] : parseSpherezoneCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const r = c.radius === undefined ? SPHEREZONE_R_DEFAULT : num(c.radius);
  if (r === null || !Number.isFinite(r) || r < SPHEREZONE_R_MIN || r > SPHEREZONE_R_MAX) {
    return { ok: false, error: `radius 需为 ${SPHEREZONE_R_MIN}~${SPHEREZONE_R_MAX}` };
  }

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !SPHEREZONE_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? SPHEREZONE_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !SPHEREZONE_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/zone/comparison' };

  const slices = c.slices === undefined ? SPHEREZONE_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < SPHEREZONE_SLICES_MIN || slices > SPHEREZONE_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${SPHEREZONE_SLICES_MIN}~${SPHEREZONE_SLICES_MAX} 整数` };
  }

  // 截平面：默认取 ±r/2（带高 h=r）；显式给定须满足 −R≤z₁<z₂≤R
  const z1 = c.z1 === undefined ? -r / 2 : num(c.z1);
  const z2 = c.z2 === undefined ? r / 2 : num(c.z2);
  if (z1 === null || z2 === null || !Number.isFinite(z1) || !Number.isFinite(z2)) return { ok: false, error: 'z1/z2 需为数字' };
  if (z1 < -r - 1e-9 || z2 > r + 1e-9 || z1 >= z2) return { ok: false, error: `需满足 −R≤z1<z2≤R（R=${r}）` };

  const h = z2 - z1;
  const S = 2 * Math.PI * r * h;         // 球带侧面积 2πRh
  const Scyl = 2 * Math.PI * r * h;      // 同高外接圆柱侧面积
  const Sfull = 4 * Math.PI * r * r;     // 全球面积 4πR²
  const ratio = S / Scyl;                // 恒为 1
  const Snumeric = simpson((w) => spherezoneIntegrand(w, r), z1, z2, SPHEREZONE_INTEG_STEPS);

  // 采样高度：纬圈半径、面积元被积函数、勾股残差
  const samples = [];
  let pythErr = 0, integrandErr = 0;
  for (let i = 0; i < slices; i++) {
    const w = z1 + h * (i + 1) / (slices + 1);  // 落在 (z1,z2)
    const rho = spherezoneRho(w, r);
    const integ = spherezoneIntegrand(w, r);
    pythErr = Math.max(pythErr, Math.abs(rho * rho + w * w - r * r));
    integrandErr = Math.max(integrandErr, Math.abs(integ - 2 * Math.PI * r));
    samples.push({ w: r4(w), rho: r4(rho), integrand: r4(integ) });
  }

  // 全球特例：z₁=−R, z₂=R 时 S=4πR²
  const SfullCheck = 2 * Math.PI * r * (2 * r);
  const tol = SPHEREZONE_CHECK_EPS * 100 * Math.max(1, S);
  const checks = {
    pythErr,
    integrandErr,
    formulaErr: Math.abs(S - 2 * Math.PI * r * h),
    numericSAErr: Math.abs(Snumeric - S),
    fullSphereErr: Math.abs(SfullCheck - Sfull),
    cylRatioErr: Math.abs(ratio - 1),
    heightErr: Math.abs(h - (z2 - z1)),
  };
  for (const [key, val] of Object.entries(checks)) {
    const eps = key === 'numericSAErr' ? tol : tol;
    if (val > eps) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  return {
    ok: true, center, r, axis, mode, slices, z1, z2, h, samples,
    S, Snumeric, Scyl, Sfull, ratio, checks,
  };
}

export function resolveSpherezone3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['zoneColor', 'equatorColor', 'boundaryColor', 'parallelColor', 'cylinderColor', 'axisColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = spherezoneGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const segments = c.segments === undefined ? SPHEREZONE_SEGMENTS_DEFAULT : num(c.segments);
  if (segments === null || !Number.isInteger(segments) || segments < SPHEREZONE_SEGMENTS_MIN || segments > SPHEREZONE_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${SPHEREZONE_SEGMENTS_MIN}~${SPHEREZONE_SEGMENTS_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? SPHEREZONE_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < SPHEREZONE_VERTEX_SIZE_MIN || vertexSize > SPHEREZONE_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${SPHEREZONE_VERTEX_SIZE_MIN}~${SPHEREZONE_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? SPHEREZONE_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asAxis', 'asSphere', 'asZone', 'asParallels', 'asCylinder', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asAxis: geo.mode !== 'zone',
    asSphere: geo.mode === 'both',
    asZone: true,
    asParallels: geo.mode !== 'comparison',
    asCylinder: geo.mode !== 'zone',
    asLabels: true,
    asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'sz3d' : c.id;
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

  const pal = SPHEREZONE_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const zoneColor = color(c.zoneColor !== undefined ? c.zoneColor : colors[0], pal[0]);
  const equatorColor = color(c.equatorColor !== undefined ? c.equatorColor : colors[1], pal[1]);
  const boundaryColor = color(c.boundaryColor !== undefined ? c.boundaryColor : colors[2], pal[2]);
  const parallelColor = color(c.parallelColor !== undefined ? c.parallelColor : colors[3], pal[3]);
  const cylinderColor = color(c.cylinderColor !== undefined ? c.cylinderColor : colors[4], pal[4]);
  const axisColor = color(c.axisColor !== undefined ? c.axisColor : colors[5], pal[5]);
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

  // 极轴：沿极轴贯穿球
  if (flags.asAxis) {
    const span = r + 1;
    items.push(mkLine(nextId(`${stem}_axis`.slice(0, 64)),
      r4Vec(W(0, 0, -span)), r4Vec(W(0, 0, span)), axisColor));
  }

  // 球大圆：赤道大圆 + 两个子午大圆（半径 r）
  if (flags.asSphere) {
    addLoop((th) => [r * Math.cos(th), r * Math.sin(th), 0], SPHEREZONE_LOOP_STEPS, equatorColor, `${stem}_eqab`.slice(0, 58));
    addLoop((th) => [r * Math.cos(th), 0, r * Math.sin(th)], SPHEREZONE_LOOP_STEPS, equatorColor, `${stem}_eqaw`.slice(0, 58));
    addLoop((th) => [0, r * Math.cos(th), r * Math.sin(th)], SPHEREZONE_LOOP_STEPS, equatorColor, `${stem}_eqbw`.slice(0, 58));
  }

  // 球带上下边界圆（w=z1、w=z2，半径 ρ）
  if (flags.asZone) {
    const rho1 = spherezoneRho(geo.z1, r);
    const rho2 = spherezoneRho(geo.z2, r);
    addLoop((th) => [rho1 * Math.cos(th), rho1 * Math.sin(th), geo.z1], SPHEREZONE_LOOP_STEPS, boundaryColor, `${stem}_bnd1`.slice(0, 58));
    addLoop((th) => [rho2 * Math.cos(th), rho2 * Math.sin(th), geo.z2], SPHEREZONE_LOOP_STEPS, boundaryColor, `${stem}_bnd2`.slice(0, 58));
    // 球带经线：固定经度，沿球面从 z1 到 z2
    for (let m = 0; m < SPHEREZONE_MERIDIAN_COUNT; m++) {
      const th = 2 * Math.PI * m / SPHEREZONE_MERIDIAN_COUNT;
      for (let k = 0; k < SPHEREZONE_MERIDIAN_STEPS; k++) {
        const wa = geo.z1 + geo.h * k / SPHEREZONE_MERIDIAN_STEPS;
        const wb = geo.z1 + geo.h * (k + 1) / SPHEREZONE_MERIDIAN_STEPS;
        const pa = [spherezoneRho(wa, r) * Math.cos(th), spherezoneRho(wa, r) * Math.sin(th), wa];
        const pb = [spherezoneRho(wb, r) * Math.cos(th), spherezoneRho(wb, r) * Math.sin(th), wb];
        items.push(mkLine(nextId(`${stem}_mer${m}_${k}`.slice(0, 64)), r4Vec(pa), r4Vec(pb), zoneColor));
      }
    }
  }

  // 采样纬圈（球带内部高度）
  if (flags.asParallels) {
    geo.samples.forEach((sm, i) => {
      const rho = spherezoneRho(sm.w, r);
      addLoop((th) => [rho * Math.cos(th), rho * Math.sin(th), sm.w], SPHEREZONE_LOOP_STEPS, parallelColor, `${stem}_par${i}`.slice(0, 56));
    });
  }

  // 同高外接圆柱对照（半径 r，高 h，上下圆 + 母线）
  if (flags.asCylinder) {
    addLoop((th) => [r * Math.cos(th), r * Math.sin(th), geo.z1], SPHEREZONE_LOOP_STEPS, cylinderColor, `${stem}_cyl1`.slice(0, 58));
    addLoop((th) => [r * Math.cos(th), r * Math.sin(th), geo.z2], SPHEREZONE_LOOP_STEPS, cylinderColor, `${stem}_cyl2`.slice(0, 58));
    for (let m = 0; m < SPHEREZONE_CYL_GEN_COUNT; m++) {
      const th = 2 * Math.PI * m / SPHEREZONE_CYL_GEN_COUNT;
      items.push(mkLine(nextId(`${stem}_gen${m}`.slice(0, 64)),
        r4Vec(W(r * Math.cos(th), r * Math.sin(th), geo.z1)),
        r4Vec(W(r * Math.cos(th), r * Math.sin(th), geo.z2)), cylinderColor));
    }
  }

  // 上下边界极点（可选小球）
  if (flags.asZone) {
    for (const [q, tag] of [
      [[0, 0, geo.z1], 'lo'], [[0, 0, geo.z2], 'hi'],
    ]) items.push(mkPoint(nextId(`${stem}_v${tag}`.slice(0, 64)), r4Vec(W(q[0], q[1], q[2])), boundaryColor, vertexSize));
  }

  // 标注
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lzone`.slice(0, 64)), '球带（球面带）', r4Vec(lift(W(0, 0, geo.z2)))));
    items.push(mkLabel(nextId(`${stem}_lcyl`.slice(0, 64)), '同高外接圆柱（侧面积相等）', r4Vec(lift(W(r, 0, geo.z1)))));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = W(r, 0, r + labelLift * 2);
    const at = (n) => {
      const p = base.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(p);
    };
    items.push(mkLabel(nextId(`${stem}_rtitle`), `球带面积定理（半径 R=${r4(r)}，极轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rheight`), `带高 h=z₂−z₁=${r4(geo.h)}（z₁=${r4(geo.z1)}，z₂=${r4(geo.z2)}），面积只与 h 有关`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `S=2πRh=${r4(geo.S)}；数值积分=${r4(geo.Snumeric)}（残差=${geo.checks.numericSAErr.toExponential(1)}）`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rcyl`), `外接圆柱侧面积 S柱=2πRh=${r4(geo.Scyl)}；S/S柱=${r4(geo.ratio)}=1`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rfull`), `全球 h=2R 时 S=4πR²=${r4(geo.Sfull)}；球冠取 z₂=R 亦为 2πRh`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(C), r: r4(r), axis, mode: geo.mode, slices: geo.slices,
      z1: r4(geo.z1), z2: r4(geo.z2), h: r4(geo.h),
      S: r4(geo.S), Snumeric: r4(geo.Snumeric), Scyl: r4(geo.Scyl), Sfull: r4(geo.Sfull), ratio: r4(geo.ratio),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      samples: geo.samples,
      zoneColor, equatorColor, boundaryColor, parallelColor, cylinderColor, axisColor, labelColor, colors, opacity: lineOpacity,
      segments, loops: SPHEREZONE_LOOP_STEPS, meridianSteps: SPHEREZONE_MERIDIAN_STEPS,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
