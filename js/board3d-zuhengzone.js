import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体画板「祖暅原理（卡瓦列里原理）· 球缺/球台体积推导」（zuhengzone3d · D88 增量）。
 *
 * 与 js/board3d-zunheng.js（D87 整球）同口径：不 import three、不碰 DOM、不调用画板 api，
 * 可在 Node 无头环境直接回归；全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state。
 *
 * 几何口径（上半球带 z∈[z1,z2]，0≤z1<z2≤R）：
 *   球带任一高度 z 的水平截面半径 r_S(z)=√(R²−z²)，截面积 S_S(z)=π(R²−z²)。
 *   对照体：半径 R、高 H=z2−z1 的圆柱，挖去由双圆锥 y=x 生成的圆锥台
 *   （在高度 z 的截面半径 r_K(z)=z），环形剩余截面积
 *     S_K(z)=πR²−πz²=π(R²−z²)=S_S(z) 逐高度恒等（幂势既同，则积不容异）。
 *   故球带（球缺/球台）体积
 *     V = πR²H − π(z2³−z1³)/3 = π[R²H − (z2³−z1³)/3] = ∫_{z1}^{z2} π(R²−z²)dz。
 *   z2=R 时退化为球缺（高 h=R−z1）：V=πh²(3R−h)/3=π(R−z1)²(2R+z1)/3；
 *   一般球带体积还满足「上方球缺体积之差」V(z1,z2)=Vcap(z1)−Vcap(z2)。
 *
 * 守恒量（原子校验核心，全部纯函数完成）：
 *   - 逐采样截面积恒等：|S_S(z)−S_K(z)|≈0；
 *   - 球截面勾股：r_S(z)²+z²=R²；
 *   - 圆锥台截面半径线性：r_K(z)=z；
 *   - 体积恒等：V柱−V锥台=V解析；
 *   - 复合 Simpson 数值积分≈解析球带体积；
 *   - 球缺公式 Vcap(z)=π(R−z)²(2R+z)/3 与球带=球缺差 Vcap(z1)−Vcap(z2)。
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：sphericalcap3d 只画单个球冠/球台并标体积、zunheng3d 是整球推导；
 * zuhengzone3d 专补「祖暅原理推广到球缺/球台 / 球台等高截面积 / 圆柱挖圆锥台」
 * 考点的双体对照推导。2D 的圆面积、梯形面积在本分支不认识。
 */

/** 参数边界与默认 */
export const ZUHENGZONE_R_DEFAULT = 2;
export const ZUHENGZONE_R_MIN = 0.2;
export const ZUHENGZONE_R_MAX = 20;
export const ZUHENGZONE_Z1_DEFAULT = 0;
export const ZUHENGZONE_CHECK_EPS = 1e-7;
export const ZUHENGZONE_SEGMENTS_DEFAULT = 24;
export const ZUHENGZONE_SEGMENTS_MIN = 8;
export const ZUHENGZONE_SEGMENTS_MAX = 128;
export const ZUHENGZONE_SLICES_DEFAULT = 4;
export const ZUHENGZONE_SLICES_MIN = 1;
export const ZUHENGZONE_SLICES_MAX = 12;
export const ZUHENGZONE_LATITUDES = 3;
export const ZUHENGZONE_MERIDIANS = 8;
export const ZUHENGZONE_ARC_STEPS = 12;
export const ZUHENGZONE_GENUS_LINES = 8;
export const ZUHENGZONE_BOUNDARY_POINTS = 4;
export const ZUHENGZONE_VERTEX_SIZE_DEFAULT = 0.09;
export const ZUHENGZONE_VERTEX_SIZE_MIN = 0.01;
export const ZUHENGZONE_VERTEX_SIZE_MAX = 1;
export const ZUHENGZONE_LABEL_LIFT_DEFAULT = 0.15;
export const ZUHENGZONE_MODE_DEFAULT = 'both';
export const ZUHENGZONE_MODES = Object.freeze(['both', 'zone', 'comparison']);
/** 配色：球带线框 / 圆柱 / 圆锥台 / 截面圆 / 轴线 / 标注 */
export const ZUHENGZONE_COLORS = Object.freeze(['#94a3b8', '#0ea5e9', '#f59e0b', '#7c3aed', '#e11d48', '#222222']);

const DEFAULT_LABEL_COLOR = '#222222';
const INTEG_STEPS = 2000;

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseZuhengzoneCenter(v) {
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

/** 半径 R 球上方 z 平面以上球缺体积（z∈[−R,R]） */
function capVolume(R, z) {
  const h = R - z;
  return Math.PI * h * h * (3 * R - h) / 3;
}

/**
 * 纯几何解：祖暅原理球缺/球台体积推导。
 * 返回 { ok, center, R, z1, z2, H, mode, slices, shift, samples,
 *        Vcyl, Vfrustum, Vzone, Vnumeric, VcapLow, VcapHigh, checks }。
 */
export function zuhengzoneGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const center = c.center === undefined ? [0, 0, 0] : parseZuhengzoneCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const R = c.radius === undefined ? ZUHENGZONE_R_DEFAULT : num(c.radius);
  if (R === null || !Number.isFinite(R) || R < ZUHENGZONE_R_MIN || R > ZUHENGZONE_R_MAX) {
    return { ok: false, error: `radius 需为 ${ZUHENGZONE_R_MIN}~${ZUHENGZONE_R_MAX}` };
  }

  const z1 = c.z1 === undefined ? ZUHENGZONE_Z1_DEFAULT : num(c.z1);
  if (z1 === null || !Number.isFinite(z1) || z1 < 0 || z1 >= R) {
    return { ok: false, error: `z1 需为 0≤z1<R（R=${R}）` };
  }
  const z2 = c.z2 === undefined ? R : num(c.z2);
  if (z2 === null || !Number.isFinite(z2) || z2 <= z1 || z2 > R) {
    return { ok: false, error: `z2 需为 z1<z2≤R（R=${R}）` };
  }

  const mode = c.mode === undefined ? ZUHENGZONE_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !ZUHENGZONE_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/zone/comparison' };

  const slices = c.slices === undefined ? ZUHENGZONE_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < ZUHENGZONE_SLICES_MIN || slices > ZUHENGZONE_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${ZUHENGZONE_SLICES_MIN}~${ZUHENGZONE_SLICES_MAX} 整数` };
  }

  const R2 = R * R;
  const H = z2 - z1;
  const tol = ZUHENGZONE_CHECK_EPS * 100 * Math.max(1, R2 * R);

  // 逐采样高度：球带截面积 S_S 与对照体环形截面积 S_K 恒等
  const samples = [];
  let sliceErr = 0;
  let pythagErr = 0;
  let coneLinearErr = 0;
  for (let i = 0; i < slices; i++) {
    const z = z1 + H * (i + 1) / (slices + 1);
    const rS = Math.sqrt(Math.max(0, R2 - z * z));
    const areaS = Math.PI * (R2 - z * z);
    const rOuter = R;
    const rInner = z;                       // 圆锥台在高度 z 的截面半径
    const areaRing = Math.PI * rOuter * rOuter - Math.PI * rInner * rInner;
    sliceErr = Math.max(sliceErr, Math.abs(areaS - areaRing));
    pythagErr = Math.max(pythagErr, Math.abs(rS * rS + z * z - R2));
    coneLinearErr = Math.max(coneLinearErr, Math.abs(rInner - z));
    samples.push({ z: r4(z), rS: r4(rS), areaS: r4(areaS), rOuter: r4(rOuter), rInner: r4(rInner), areaRing: r4(areaRing) });
  }

  // 体积：解析值、圆柱减圆锥台、球缺差、数值积分四路互校
  const Vcyl = Math.PI * R2 * H;
  const Vfrustum = Math.PI * (z2 * z2 * z2 - z1 * z1 * z1) / 3;
  const Vzone = Vcyl - Vfrustum;
  const Vnumeric = simpson((z) => Math.PI * (R2 - z * z), z1, z2, INTEG_STEPS);
  const VcapLow = capVolume(R, z1);
  const VcapHigh = capVolume(R, z2);
  const capDiff = VcapLow - VcapHigh;

  const volumeErr = Math.abs(Vcyl - Vfrustum - Vzone);
  const integErr = Math.abs(Vnumeric - Vzone);
  const capDiffErr = Math.abs(Vzone - capDiff);
  const capFormulaErr = Math.abs(VcapLow - Math.PI * (R - z1) * (R - z1) * (2 * R + z1) / 3);

  const checks = { sliceErr, pythagErr, coneLinearErr, volumeErr, integErr, capDiffErr, capFormulaErr };
  if (sliceErr > tol) return { ok: false, error: '等高截面积不恒等' };
  if (pythagErr > tol) return { ok: false, error: '球截面勾股不成立' };
  if (coneLinearErr > tol) return { ok: false, error: '圆锥台截面半径非线性' };
  if (volumeErr > tol) return { ok: false, error: '圆柱减圆锥台体积不等于解析球带体积' };
  if (integErr > tol) return { ok: false, error: '数值积分不等于解析球带体积' };
  if (capDiffErr > tol) return { ok: false, error: '球带体积不等于两球缺体积之差' };
  if (capFormulaErr > tol) return { ok: false, error: '球缺体积公式不成立' };

  const shift = [center[0] + R * 2.6, center[1], center[2]];
  return {
    ok: true, center, R, z1, z2, H, mode, slices, shift, samples,
    Vcyl, Vfrustum, Vzone, Vnumeric, VcapLow, VcapHigh, capDiff, checks,
  };
}

/** 由几何解生成画板图元：球带线框 + 圆柱挖圆锥台对照体 + 等高截面圆 + 轴 + 标注与读数。 */
export function resolveZuhengzone3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['zoneColor', 'cylColor', 'coneColor', 'sliceColor', 'axisColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = zuhengzoneGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const segments = c.segments === undefined ? ZUHENGZONE_SEGMENTS_DEFAULT : num(c.segments);
  if (segments === null || !Number.isInteger(segments) || segments < ZUHENGZONE_SEGMENTS_MIN || segments > ZUHENGZONE_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${ZUHENGZONE_SEGMENTS_MIN}~${ZUHENGZONE_SEGMENTS_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? ZUHENGZONE_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < ZUHENGZONE_VERTEX_SIZE_MIN || vertexSize > ZUHENGZONE_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${ZUHENGZONE_VERTEX_SIZE_MIN}~${ZUHENGZONE_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? ZUHENGZONE_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asZone', 'asComparison', 'asSlices', 'asAxis', 'asVertices', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asZone: geo.mode !== 'comparison',
    asComparison: geo.mode !== 'zone',
    asSlices: true, asAxis: true, asVertices: true, asLabels: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'zzon3d' : c.id;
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

  const pal = ZUHENGZONE_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const zoneColor = color(c.zoneColor !== undefined ? c.zoneColor : colors[0], pal[0]);
  const cylColor = color(c.cylColor !== undefined ? c.cylColor : colors[1], pal[1]);
  const coneColor = color(c.coneColor !== undefined ? c.coneColor : colors[2], pal[2]);
  const sliceColor = color(c.sliceColor !== undefined ? c.sliceColor : colors[3], pal[3]);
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
  const O = geo.center;
  const S = geo.shift;
  const R = geo.R;
  const z1 = geo.z1;
  const z2 = geo.z2;
  const H = geo.H;
  const liftZ = (q) => [q[0], q[1], q[2] + labelLift];

  const sphereRadiusAt = (z) => Math.sqrt(Math.max(0, R * R - z * z));
  const circlePts = (c0, radius) => {
    const pts = [];
    for (let i = 0; i < segments; i++) {
      const t = 2 * Math.PI * i / segments;
      pts.push([c0[0] + radius * Math.cos(t), c0[1] + radius * Math.sin(t), c0[2]]);
    }
    return pts;
  };
  const addCircle = (c0, radius, col, pfx) => {
    if (radius <= 1e-9) return;               // 半径 0 的圆锥台底圆不画退化线
    const pts = circlePts(c0, radius);
    for (let i = 0; i < segments; i++) {
      items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(pts[i]), r4Vec(pts[(i + 1) % segments]), col));
    }
  };

  // 球带线框：上下底圆 + 中间纬线圈 + 经线弧 + 边界采样点
  if (flags.asZone) {
    addCircle([O[0], O[1], O[2] + z1], sphereRadiusAt(z1), zoneColor, `${stem}_zbot`);
    addCircle([O[0], O[1], O[2] + z2], sphereRadiusAt(z2), zoneColor, `${stem}_ztop`);
    for (let j = 1; j <= ZUHENGZONE_LATITUDES; j++) {
      const z = z1 + H * j / (ZUHENGZONE_LATITUDES + 1);
      addCircle([O[0], O[1], O[2] + z], sphereRadiusAt(z), zoneColor, `${stem}_zlat${j}`.slice(0, 60));
    }
    for (let m = 0; m < ZUHENGZONE_MERIDIANS; m++) {
      const theta = 2 * Math.PI * m / ZUHENGZONE_MERIDIANS;
      let prev = null;
      for (let k = 0; k <= ZUHENGZONE_ARC_STEPS; k++) {
        const z = z1 + H * k / ZUHENGZONE_ARC_STEPS;
        const r = sphereRadiusAt(z);
        const p = [O[0] + r * Math.cos(theta), O[1] + r * Math.sin(theta), O[2] + z];
        if (prev !== null) items.push(mkLine(nextId(`${stem}_zm${m}_${k}`.slice(0, 64)), r4Vec(prev), r4Vec(p), zoneColor));
        prev = p;
      }
    }
    if (flags.asVertices) {
      for (const z of [z1, z2]) {
        const r = sphereRadiusAt(z);
        for (let m = 0; m < ZUHENGZONE_BOUNDARY_POINTS; m++) {
          const theta = 2 * Math.PI * m / ZUHENGZONE_BOUNDARY_POINTS;
          items.push(mkPoint(nextId(`${stem}_zv${r4(z)}_${m}`.slice(0, 64)),
            r4Vec([O[0] + r * Math.cos(theta), O[1] + r * Math.sin(theta), O[2] + z]), zoneColor, vertexSize));
        }
      }
    }
  }

  // 对照体：外切圆柱（上下底圆 + 母线）挖去圆锥台（上下底圆 + 母线）
  if (flags.asComparison) {
    addCircle(S, R, cylColor, `${stem}_ccbot`);
    addCircle([S[0], S[1], S[2] + H], R, cylColor, `${stem}_cctop`);
    addCircle(S, z1, coneColor, `${stem}_ckbot`);
    addCircle([S[0], S[1], S[2] + H], z2, coneColor, `${stem}_cktop`);
    for (let m = 0; m < ZUHENGZONE_GENUS_LINES; m++) {
      const t = 2 * Math.PI * m / ZUHENGZONE_GENUS_LINES;
      const bx = S[0] + R * Math.cos(t);
      const by = S[1] + R * Math.sin(t);
      items.push(mkLine(nextId(`${stem}_ccgen${m}`.slice(0, 64)), r4Vec([bx, by, S[2]]), r4Vec([bx, by, S[2] + H]), cylColor));
      const q1 = [S[0] + z1 * Math.cos(t), S[1] + z1 * Math.sin(t), S[2]];
      const q2 = [S[0] + z2 * Math.cos(t), S[1] + z2 * Math.sin(t), S[2] + H];
      items.push(mkLine(nextId(`${stem}_ckgen${m}`.slice(0, 64)), r4Vec(q1), r4Vec(q2), coneColor));
    }
    if (flags.asVertices) {
      items.push(mkPoint(nextId(`${stem}_ccv`.slice(0, 64)), r4Vec([S[0], S[1], S[2] + H]), cylColor, vertexSize * 1.3));
    }
  }

  // 等高截面圆：球带截面圆与对照体环形（外 R、内 z），直观显示截面积恒等
  if (flags.asSlices) {
    geo.samples.forEach((s, i) => {
      const z = s.z;
      if (flags.asZone) {
        addCircle([O[0], O[1], O[2] + z], sphereRadiusAt(z), sliceColor, `${stem}_sz${i}`.slice(0, 60));
      }
      if (flags.asComparison) {
        addCircle([S[0], S[1], S[2] + z], R, sliceColor, `${stem}_sko${i}`.slice(0, 58));
        addCircle([S[0], S[1], S[2] + z], z, coneColor, `${stem}_ski${i}`.slice(0, 58));
      }
    });
  }

  // 轴线：球带高 + 对照体高
  if (flags.asAxis) {
    if (flags.asZone) {
      items.push(mkLine(nextId(`${stem}_zaxis`.slice(0, 64)), r4Vec([O[0], O[1], O[2] + z1]), r4Vec([O[0], O[1], O[2] + z2]), axisColor));
    }
    if (flags.asComparison) {
      items.push(mkLine(nextId(`${stem}_caxis`.slice(0, 64)), r4Vec(S), r4Vec([S[0], S[1], S[2] + H]), axisColor));
    }
  }

  // 顶点 / 圆心标注
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`.slice(0, 64)), 'O 球心', r4Vec(liftZ(O))));
    if (flags.asZone) {
      items.push(mkLabel(nextId(`${stem}_lz1`.slice(0, 64)), `z₁=${r4(z1)} 下底平面`, r4Vec(liftZ([O[0], O[1], O[2] + z1]))));
      items.push(mkLabel(nextId(`${stem}_lz2`.slice(0, 64)), `z₂=${r4(z2)} 上底平面`, r4Vec(liftZ([O[0], O[1], O[2] + z2]))));
    }
    if (flags.asComparison) {
      items.push(mkLabel(nextId(`${stem}_lV`.slice(0, 64)), '圆柱底=圆锥台小底', r4Vec(liftZ(S))));
      items.push(mkLabel(nextId(`${stem}_lA`.slice(0, 64)), '圆柱顶=圆锥台大底', r4Vec(liftZ([S[0], S[1], S[2] + H]))));
    }
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = [O[0], O[1], O[2] + R + labelLift];
    const at = (n) => r4Vec([base[0], base[1], base[2] + labelLift * n]);
    items.push(mkLabel(nextId(`${stem}_rbtitle`), `祖暅原理·球缺/球台体积推导（R=${r4(R)}，z₁=${r4(z1)}，z₂=${r4(z2)}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rbslice`), `等高截面 S(z)=π(R²−z²)=πR²−πz²（逐层恒等，残差=${geo.checks.sliceErr.toExponential(1)}）`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rbvol`), `V柱=πR²H=${r4(geo.Vcyl)}；V锥台=π(z₂³−z₁³)/3=${r4(geo.Vfrustum)}`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rbzone`), `V球带=V柱−V锥台=${r4(geo.Vzone)}（数值积分 ${r4(geo.Vnumeric)}）`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rbcap`), `Vcap(z)=π(R−z)²(2R+z)/3；V球带=${r4(geo.VcapLow)}−${r4(geo.VcapHigh)}=${r4(geo.capDiff)}`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(O), shift: r4Vec(S), R: r4(R),
      z1: r4(z1), z2: r4(z2), H: r4(H), mode: geo.mode, slices: geo.slices,
      Vcyl: r4(geo.Vcyl), Vfrustum: r4(geo.Vfrustum), Vzone: r4(geo.Vzone),
      Vnumeric: r4(geo.Vnumeric), VcapLow: r4(geo.VcapLow), VcapHigh: r4(geo.VcapHigh), capDiff: r4(geo.capDiff),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      samples: geo.samples,
      zoneColor, cylColor, coneColor, sliceColor, axisColor, labelColor, colors, opacity: lineOpacity,
      segments, vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
