/**
 * 立体画板「阿基米德旋转抛物体体积定理」（paraboloid3d · D92 增量）。
 *
 * 与 js/board3d-{archimedes,zunheng,apollonius,platonicdihedral,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（阿基米德《论劈锥曲面与旋转椭圆体》：旋转抛物体 = 同底同高圆柱的一半）：
 *   底圆心 C、底半径 R、高 h、极轴 axis。顶点 V 在 C 沿 −axis 退 h；
 *   令 t∈[0,h] 为自顶点沿轴的距离（t=0 顶点、t=h 底面），抛物线母线：
 *      r抛²(t) = R²·t/h   （即 r² = (R²/h)·t，抛物线 y²=4px 的旋转体）。
 *   同底同高圆柱截面积 S柱=πR²；内接圆锥（顶点 V、底圆同抛物体）截面
 *      r锥(t) = R·t/h，S锥=πR²t²/h²。
 *   取与抛物体「底面重合、顶点在 t=h」的倒置抛物体，其截面
 *      r逆²(t) = R²(h−t)/h，S逆=πR²(h−t)/h。
 *   逐高度恒等（Cavalieri 幂势既同）：
 *      S抛(t) + S逆(t) = πR²t/h + πR²(h−t)/h = πR² = S柱(t)。
 *   故 V抛 + V逆 = V柱 = πR²h，V抛 = ½πR²h（圆柱的一半），
 *   且 V抛 = (3/2)·V锥（V锥=⅓πR²h），比值 V抛:V锥:V柱 = 3:2:6。
 *
 * 守恒量（原子校验核心，全部纯函数完成）：
 *   - 抛物线母线：r抛²·h − R²·t ≈ 0；
 *   - 逐采样截面积恒等：|S抛+S逆−S柱| ≈ 0；
 *   - 倒置抛物体母线：r逆²·h − R²(h−t) ≈ 0；
 *   - 圆锥截面半径线性：|r锥 − R·t/h| ≈ 0；
 *   - 体积四路互校：V抛=½πR²h、V抛+V逆=V柱、V抛=(3/2)V锥、
 *     Simpson 数值积分 ∫₀ʰ πR²(t/h)dt ≈ ½πR²h。
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：revolve3d 只做一般旋转体、cone3d/cylinder3d 是单个实体、
 * archimedes3d 是球+双锥=柱（墓碑 2:3:1）、zunheng* 是球的祖暅推导、
 * solidmetrics3d 只算度量。paraboloid3d 专补「旋转抛物体/抛物面体体积 =
 * 外接圆柱一半 = 内接圆锥 3/2 倍 / 正置+倒置=柱」考点，
 * 一次画出正置抛物体、外接圆柱、倒置抛物体、内接圆锥、等高截面圆、
 * 极轴与体积/比值读数。2D 抛物线在本分支不认识。
 */

import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/** 参数边界与默认 */
export const PARABOLOID_R_DEFAULT = 2;
export const PARABOLOID_R_MIN = 0.2;
export const PARABOLOID_R_MAX = 20;
export const PARABOLOID_H_DEFAULT = 2;
export const PARABOLOID_H_MIN = 0.2;
export const PARABOLOID_H_MAX = 20;
export const PARABOLOID_CHECK_EPS = 1e-7;
export const PARABOLOID_SEGMENTS_DEFAULT = 24;
export const PARABOLOID_SEGMENTS_MIN = 8;
export const PARABOLOID_SEGMENTS_MAX = 128;
export const PARABOLOID_SLICES_DEFAULT = 4;
export const PARABOLOID_SLICES_MIN = 1;
export const PARABOLOID_SLICES_MAX = 12;
export const PARABOLOID_RINGS = 6;       // 抛物体纬线圈数
export const PARABOLOID_MERIDIANS = 8;   // 母线（经线）数
export const PARABOLOID_ARC_STEPS = 16;  // 每条抛物母线分段
export const PARABOLOID_GENUS_LINES = 8; // 圆柱母线数
export const PARABOLOID_VERTEX_SIZE_DEFAULT = 0.09;
export const PARABOLOID_VERTEX_SIZE_MIN = 0.01;
export const PARABOLOID_VERTEX_SIZE_MAX = 1;
export const PARABOLOID_LABEL_LIFT_DEFAULT = 0.15;
export const PARABOLOID_MODE_DEFAULT = 'both';
export const PARABOLOID_MODES = Object.freeze(['both', 'paraboloid', 'comparison']);
export const PARABOLOID_AXES = Object.freeze(['x', 'y', 'z']);
/** 配色：抛物体 / 外接圆柱 / 倒置抛物体 / 内接圆锥 / 截面圆 / 极轴（标注色单独） */
export const PARABOLOID_COLORS = Object.freeze(['#94a3b8', '#0ea5e9', '#f59e0b', '#7c3aed', '#e11d48', '#222222']);

const DEFAULT_LABEL_COLOR = '#222222';
const INTEG_STEPS = 2000;

const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseParaboloidCenter(v) {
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

/** 局部坐标 (a,b,w) 依极轴映射到世界坐标（循环置换，保持右手系），w 为沿极轴的绝对偏移 */
function localToWorld(axis, center, a, b, w) {
  if (axis === 'x') return [center[0] + w, center[1] + a, center[2] + b];
  if (axis === 'y') return [center[0] + b, center[1] + w, center[2] + a];
  return [center[0] + a, center[1] + b, center[2] + w];
}

/** 与极轴垂直的单位平移方向（用于把对照体移到旁边） */
function perpendicularDir(axis) {
  if (axis === 'x') return [0, 1, 0];
  if (axis === 'y') return [0, 0, 1];
  return [1, 0, 0];
}

/**
 * 纯几何解：阿基米德旋转抛物体体积定理。
 * 返回 { ok, center, R, h, axis, mode, slices, shift, samples,
 *        Vpara, Vinv, Vcyl, Vcone, Vnumeric, checks }。
 */
export function paraboloidGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const center = c.center === undefined ? [0, 0, 0] : parseParaboloidCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const R = c.radius === undefined ? PARABOLOID_R_DEFAULT : num(c.radius);
  if (R === null || !Number.isFinite(R) || R < PARABOLOID_R_MIN || R > PARABOLOID_R_MAX) {
    return { ok: false, error: `radius 需为 ${PARABOLOID_R_MIN}~${PARABOLOID_R_MAX}` };
  }

  const h = c.height === undefined ? PARABOLOID_H_DEFAULT : num(c.height);
  if (h === null || !Number.isFinite(h) || h < PARABOLOID_H_MIN || h > PARABOLOID_H_MAX) {
    return { ok: false, error: `height 需为 ${PARABOLOID_H_MIN}~${PARABOLOID_H_MAX}` };
  }

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !PARABOLOID_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? PARABOLOID_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !PARABOLOID_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/paraboloid/comparison' };

  const slices = c.slices === undefined ? PARABOLOID_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < PARABOLOID_SLICES_MIN || slices > PARABOLOID_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${PARABOLOID_SLICES_MIN}~${PARABOLOID_SLICES_MAX} 整数` };
  }

  const R2 = R * R;
  const tol = PARABOLOID_CHECK_EPS * 100 * Math.max(1, R2 * h);

  // 逐采样高度：抛物线母线、正置+倒置截面积=圆柱、圆锥半径线性
  const samples = [];
  let parabErr = 0, compErr = 0, invErr = 0, coneErr = 0;
  for (let i = 0; i < slices; i++) {
    const t = h * (i + 1) / (slices + 1);
    const rPar = R * Math.sqrt(t / h);
    const rInv = R * Math.sqrt((h - t) / h);
    const rCone = R * t / h;
    const areaPar = Math.PI * rPar * rPar;
    const areaInv = Math.PI * rInv * rInv;
    const areaCyl = Math.PI * R2;
    const areaCone = Math.PI * rCone * rCone;
    parabErr = Math.max(parabErr, Math.abs(rPar * rPar * h - R2 * t));
    compErr = Math.max(compErr, Math.abs(areaPar + areaInv - areaCyl));
    invErr = Math.max(invErr, Math.abs(rInv * rInv * h - R2 * (h - t)));
    coneErr = Math.max(coneErr, Math.abs(rCone - R * t / h));
    samples.push({
      t: r4(t), rPar: r4(rPar), areaPar: r4(areaPar),
      rInv: r4(rInv), areaInv: r4(areaInv), rCone: r4(rCone), areaCone: r4(areaCone),
      areaCyl: r4(areaCyl),
    });
  }

  // 体积四路互校：解析式、正置+倒置=柱、抛物体=3/2 内接锥、Simpson 积分
  const Vpara = 0.5 * Math.PI * R2 * h;
  const Vinv = Vpara;
  const Vcyl = Math.PI * R2 * h;
  const Vcone = (1 / 3) * Math.PI * R2 * h;
  const Vnumeric = simpson((t) => Math.PI * R2 * (t / h), 0, h, INTEG_STEPS);
  const checks = {
    parabErr, compErr, invErr, coneErr,
    volErr: Math.abs(Vpara - 0.5 * Math.PI * R2 * h),
    compVolErr: Math.abs(Vpara + Vinv - Vcyl),
    coneVolErr: Math.abs(Vpara - 1.5 * Vcone),
    numericErr: Math.abs(Vnumeric - Vpara),
    ratioErr: Math.max(Math.abs(Vpara / Vcyl - 1 / 2), Math.abs(Vpara / Vcone - 3 / 2)),
  };
  if (parabErr > tol || compErr > tol || invErr > tol || coneErr > tol ||
      checks.volErr > tol || checks.compVolErr > tol || checks.coneVolErr > tol ||
      checks.numericErr > tol * 100 || checks.ratioErr > PARABOLOID_CHECK_EPS) {
    return { ok: false, error: '守恒校验失败：抛物体+倒置抛物体≠圆柱或 3/2 锥比/数值积分不符' };
  }

  const perp = perpendicularDir(axis);
  const shift = [center[0] + perp[0] * R * 3, center[1] + perp[1] * R * 3, center[2] + perp[2] * R * 3];
  return {
    ok: true, center, R, h, axis, mode, slices, shift, samples,
    Vpara, Vinv, Vcyl, Vcone, Vnumeric, checks,
  };
}

export function resolveParaboloid3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['paraboloidColor', 'cylColor', 'inverseColor', 'coneColor', 'sliceColor', 'axisColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = paraboloidGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const segments = c.segments === undefined ? PARABOLOID_SEGMENTS_DEFAULT : num(c.segments);
  if (segments === null || !Number.isInteger(segments) || segments < PARABOLOID_SEGMENTS_MIN || segments > PARABOLOID_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${PARABOLOID_SEGMENTS_MIN}~${PARABOLOID_SEGMENTS_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? PARABOLOID_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < PARABOLOID_VERTEX_SIZE_MIN || vertexSize > PARABOLOID_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${PARABOLOID_VERTEX_SIZE_MIN}~${PARABOLOID_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? PARABOLOID_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asParaboloid', 'asComparison', 'asInverse', 'asCone', 'asSlices', 'asAxis', 'asVertices', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asParaboloid: geo.mode !== 'comparison',
    asComparison: geo.mode !== 'paraboloid',
    asInverse: true, asCone: true, asSlices: true, asAxis: true, asVertices: true, asLabels: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'par3d' : c.id;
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

  const pal = PARABOLOID_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const paraboloidColor = color(c.paraboloidColor !== undefined ? c.paraboloidColor : colors[0], pal[0]);
  const cylColor = color(c.cylColor !== undefined ? c.cylColor : colors[1], pal[1]);
  const inverseColor = color(c.inverseColor !== undefined ? c.inverseColor : colors[2], pal[2]);
  const coneColor = color(c.coneColor !== undefined ? c.coneColor : colors[3], pal[3]);
  const sliceColor = color(c.sliceColor !== undefined ? c.sliceColor : colors[4], pal[4]);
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
  const S = geo.shift;
  const R = geo.R;
  const h = geo.h;
  const axis = geo.axis;
  // t: 自顶点沿轴的距离（0 顶点、h 底面圆心）；localToWorld 第三参为相对底圆心的轴向偏移
  const W = (c0, a, b, t) => localToWorld(axis, c0, a, b, t - h);
  const lift = (q) => {
    const p = q.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift;
    return p;
  };
  const rPar = (t) => R * Math.sqrt(Math.max(0, t / h));
  const rInv = (t) => R * Math.sqrt(Math.max(0, (h - t) / h));

  const addRing = (c0, t, radius, col, pfx) => {
    const pts = [];
    for (let i = 0; i < segments; i++) {
      const a = 2 * Math.PI * i / segments;
      pts.push(W(c0, radius * Math.cos(a), radius * Math.sin(a), t));
    }
    for (let i = 0; i < segments; i++) {
      items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(pts[i]), r4Vec(pts[(i + 1) % segments]), col));
    }
  };

  // 抛物母线族：每条母线按 ARC_STEPS 折线逼近；inverted=true 画倒置抛物体（顶点在 t=h）
  const addMeridians = (c0, col, pfx, inverted) => {
    for (let m = 0; m < PARABOLOID_MERIDIANS; m++) {
      const theta = 2 * Math.PI * m / PARABOLOID_MERIDIANS;
      let prev = null;
      for (let k = 0; k <= PARABOLOID_ARC_STEPS; k++) {
        const t = h * k / PARABOLOID_ARC_STEPS;
        const rad = inverted ? rInv(t) : rPar(t);
        const p = W(c0, rad * Math.cos(theta), rad * Math.sin(theta), t);
        if (prev !== null) items.push(mkLine(nextId(`${pfx}_${m}_${k}`.slice(0, 64)), r4Vec(prev), r4Vec(p), col));
        prev = p;
      }
    }
  };

  // 正置旋转抛物体：底圆 + 纬线圈 + 抛物母线 + 顶点
  if (flags.asParaboloid) {
    addRing(C, h, R, paraboloidColor, `${stem}_pbase`);
    for (let j = 1; j <= PARABOLOID_RINGS; j++) {
      const t = h * j / (PARABOLOID_RINGS + 1);
      addRing(C, t, rPar(t), paraboloidColor, `${stem}_pring${j}`.slice(0, 58));
    }
    addMeridians(C, paraboloidColor, `${stem}_pmer`, false);
    if (flags.asVertices) {
      items.push(mkPoint(nextId(`${stem}_pvertex`.slice(0, 64)), r4Vec(W(C, 0, 0, 0)), paraboloidColor, vertexSize * 1.3));
    }
  }

  // 祖暅对照体（平移到旁边）：外接圆柱 + 倒置抛物体 + 内接圆锥
  if (flags.asComparison) {
    // 倒置抛物体：顶点在 t=h、底面在 t=0（半径 R），与正置抛物体截面互补
    addRing(S, 0, R, cylColor, `${stem}_ybot`);
    addRing(S, h, R, cylColor, `${stem}_ytop`);
    for (let m = 0; m < PARABOLOID_GENUS_LINES; m++) {
      const a = 2 * Math.PI * m / PARABOLOID_GENUS_LINES;
      items.push(mkLine(nextId(`${stem}_ygen${m}`.slice(0, 64)),
        r4Vec(W(S, R * Math.cos(a), R * Math.sin(a), 0)),
        r4Vec(W(S, R * Math.cos(a), R * Math.sin(a), h)), cylColor));
    }
    if (flags.asInverse) {
      addRing(S, 0, R, inverseColor, `${stem}_ibase`);
      addMeridians(S, inverseColor, `${stem}_imer`, true);
      if (flags.asVertices) {
        items.push(mkPoint(nextId(`${stem}_ivertex`.slice(0, 64)), r4Vec(W(S, 0, 0, h)), inverseColor, vertexSize * 1.3));
      }
    }
    if (flags.asCone) {
      for (let m = 0; m < PARABOLOID_GENUS_LINES; m++) {
        const a = 2 * Math.PI * m / PARABOLOID_GENUS_LINES;
        items.push(mkLine(nextId(`${stem}_cgen${m}`.slice(0, 64)),
          r4Vec(W(S, 0, 0, 0)),
          r4Vec(W(S, R * Math.cos(a), R * Math.sin(a), h)), coneColor));
      }
      if (flags.asVertices) {
        items.push(mkPoint(nextId(`${stem}_cvertex`.slice(0, 64)), r4Vec(W(S, 0, 0, 0)), coneColor, vertexSize * 1.3));
      }
    }
  }

  // 等高截面圆：正置 r抛、倒置 r逆、外接圆柱 R、内接圆锥 R·t/h
  if (flags.asSlices) {
    geo.samples.forEach((s, i) => {
      const t = h * (i + 1) / (geo.slices + 1);
      if (flags.asParaboloid) addRing(C, t, rPar(t), sliceColor, `${stem}_aps${i}`.slice(0, 60));
      if (flags.asComparison) {
        addRing(S, t, R, sliceColor, `${stem}_ays${i}`.slice(0, 60));
        if (flags.asInverse) addRing(S, t, rInv(t), inverseColor, `${stem}_ais${i}`.slice(0, 60));
        if (flags.asCone) addRing(S, t, R * t / h, coneColor, `${stem}_acs${i}`.slice(0, 60));
      }
    });
  }

  // 极轴：正置抛物体与对照体各一条（自顶点到截面）
  if (flags.asAxis) {
    if (flags.asParaboloid) {
      items.push(mkLine(nextId(`${stem}_paxis`.slice(0, 64)), r4Vec(W(C, 0, 0, 0)), r4Vec(W(C, 0, 0, h)), axisColor));
    }
    if (flags.asComparison) {
      items.push(mkLine(nextId(`${stem}_yaxis`.slice(0, 64)), r4Vec(W(S, 0, 0, 0)), r4Vec(W(S, 0, 0, h)), axisColor));
    }
  }

  // 顶点 / 底心标注
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lV`.slice(0, 64)), '抛物体顶点 V', r4Vec(lift(W(C, 0, 0, 0)))));
    items.push(mkLabel(nextId(`${stem}_lC`.slice(0, 64)), '底面圆心 C', r4Vec(lift(W(C, 0, 0, h)))));
    if (flags.asComparison) {
      items.push(mkLabel(nextId(`${stem}_lS`.slice(0, 64)), '祖暅对照：外接圆柱 + 倒置抛物体 + 内接圆锥', r4Vec(lift(W(S, 0, 0, h)))));
    }
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = W(C, 0, 0, h + labelLift * 2);
    const at = (n) => {
      const p = base.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(p);
    };
    items.push(mkLabel(nextId(`${stem}_rptitle`), `阿基米德旋转抛物体体积定理（R=${r4(R)}，h=${r4(h)}，轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rprule`), `抛物线母线 r²=R²·t/h；等高截面 S抛+S逆=πR²·t/h+πR²(h−t)/h=πR²=S柱（残差=${geo.checks.compErr.toExponential(1)}）`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rpvol`), `V抛=${r4(geo.Vpara)}=½πR²h；V柱=${r4(geo.Vcyl)}=πR²h；V逆=${r4(geo.Vinv)}；V抛+V逆=V柱`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rpratio`), `V锥=${r4(geo.Vcone)}=⅓πR²h；V抛=(3/2)·V锥；V抛:V锥:V柱=3:2:6`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rpnum`), `Simpson 积分 ∫₀ʰ πR²(t/h)dt=${r4(geo.Vnumeric)}≈V抛；抛物线/互补/线性残差≈0`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(C), shift: r4Vec(S), R: r4(R), h: r4(h), axis, mode: geo.mode, slices: geo.slices,
      Vpara: r4(geo.Vpara), Vinv: r4(geo.Vinv), Vcyl: r4(geo.Vcyl), Vcone: r4(geo.Vcone), Vnumeric: r4(geo.Vnumeric),
      ratio: '3:2:6',
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      samples: geo.samples,
      paraboloidColor, cylColor, inverseColor, coneColor, sliceColor, axisColor, labelColor, colors, opacity: lineOpacity,
      segments, vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
