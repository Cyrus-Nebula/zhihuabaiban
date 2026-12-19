/**
 * 立体画板「帕普斯质心旋转体体积定理」（pappus3d · D93 增量）。
 *
 * 与 js/board3d-{paraboloid,archimedes,zunheng,apollonius,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（帕普斯-古尔丁质心定理 Pappus-Guldinus centroid theorem）：
 *   第一定理（体积）：平面图形绕其平面内一条不与之相交的轴旋转一周，所得旋转体
 *     体积 V = A · Lc，其中 A 为图形面积，Lc = 2πd 为形心绕轴一周走过的路程
 *     （d 为形心到轴的距离）。
 *   第二定理（表面积）：平面曲线绕其平面内一条不与之相交的轴旋转一周，所得旋转
 *     曲面面积 S = s · Lc，其中 s 为曲线弧长，Lc 为曲线形心绕轴的路程。
 *   本命令取「母圆」为生成图形：母圆半径 r、圆心（形心）到旋转轴距离 R（R>r）。
 *     生成圆面积   A  = πr²
 *     形心路程     Lc = 2πR
 *     旋转体体积   V  = A·Lc = πr²·2πR = 2π²Rr²
 *     生成圆周长   s  = 2πr
 *     旋转曲面面积 S  = s·Lc = 2πr·2πR = 4π²Rr
 *     比值         V/S = r/2
 *   所得旋转体正是圆环体（torus）：外赤道半径 R+r、内赤道半径 R−r。
 *
 * 守恒量（原子校验核心，全部纯函数完成）：
 *   - 形心路程 Lc=2πR、生成圆面积 A=πr²、圆周长 s=2πr；
 *   - 帕普斯两条定理：V=A·Lc=2π²Rr²、S=s·Lc=4π²Rr；
 *   - 比值 V/S=r/2；
 *   - 体积 Simpson 数值积分（换元 z=r·sin u，积分核 4πRr²cos²u 光滑）≈2π²Rr²；
 *   - 表面积 Simpson 数值积分（∫₀^{2π}2π(R+r cosθ)r dθ）≈4π²Rr。
 * 任一失败或脏输入（含 R≤r 致母圆与轴相交的退化）整条原子拒绝、零副作用。
 *
 * 与既有命令区别：torus3d（D20）只按参数方程画圆环面线框、不含体积/表面积定理；
 * revolve3d（D19）只做一般旋转体（需手写母线）、solidmetrics3d 只算度量、
 * archimedes3d（球+双锥=柱）、zunheng*（球体积祖暅推导）、paraboloid3d（抛物体=
 * 圆柱一半）均针对不同对象。pappus3d 专补「面积/弧长×形心路程」质心定理考点，
 * 一次画出母圆、形心与路程圆、圆环体线框、切片环、旋转轴与体积/表面积读数。
 * 2D 帕普斯/2D 圆面积在本分支不认识。
 */

import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/** 参数边界与默认 */
export const PAPPUS_R_DEFAULT = 3;          // 形心到旋转轴距离（主半径）
export const PAPPUS_R_MIN = 0.2;
export const PAPPUS_R_MAX = 30;
export const PAPPUS_RADIUS_DEFAULT = 1;     // 母圆半径（管半径）
export const PAPPUS_RADIUS_MIN = 0.2;
export const PAPPUS_RADIUS_MAX = 20;
export const PAPPUS_R_GAP = 1.05;           // R ≥ r·1.05，保证母圆与轴不相交
export const PAPPUS_CHECK_EPS = 1e-7;
export const PAPPUS_SEGMENTS_DEFAULT = 24;
export const PAPPUS_SEGMENTS_MIN = 8;
export const PAPPUS_SEGMENTS_MAX = 128;
export const PAPPUS_SLICES_DEFAULT = 4;
export const PAPPUS_SLICES_MIN = 1;
export const PAPPUS_SLICES_MAX = 12;
export const PAPPUS_MERIDIANS = 8;          // 子午圆（经线圆）数
export const PAPPUS_PARALLELS = 5;          // 纬线圈数
export const PAPPUS_GENUS_STEPS = 24;       // 母圆折线分段
export const PAPPUS_VERTEX_SIZE_DEFAULT = 0.09;
export const PAPPUS_VERTEX_SIZE_MIN = 0.01;
export const PAPPUS_VERTEX_SIZE_MAX = 1;
export const PAPPUS_LABEL_LIFT_DEFAULT = 0.15;
export const PAPPUS_MODE_DEFAULT = 'both';
export const PAPPUS_MODES = Object.freeze(['both', 'volume', 'surface']);
export const PAPPUS_AXES = Object.freeze(['x', 'y', 'z']);
/** 配色：母圆 / 形心路程圆 / 圆环体 / 切片环 / 旋转轴 / 标注色单独 */
export const PAPPUS_COLORS = Object.freeze(['#f59e0b', '#7c3aed', '#0ea5e9', '#e11d48', '#222222', '#16a34a']);

const DEFAULT_LABEL_COLOR = '#222222';
const INTEG_STEPS = 2000;

const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parsePappusCenter(v) {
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

/** 与极轴垂直的单位平移方向（用于把母圆平面示意移到旁边） */
function perpendicularDir(axis) {
  if (axis === 'x') return [0, 1, 0];
  if (axis === 'y') return [0, 0, 1];
  return [1, 0, 0];
}

/**
 * 纯几何解：帕普斯质心旋转体体积定理。
 * 返回 { ok, center, R, r, axis, mode, slices, shift, samples,
 *        A, s, Lc, V, S, Vnumeric, Snumeric, ratio, checks }。
 */
export function pappusGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const center = c.center === undefined ? [0, 0, 0] : parsePappusCenter(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const R = c.R === undefined ? PAPPUS_R_DEFAULT : num(c.R);
  if (R === null || !Number.isFinite(R) || R < PAPPUS_R_MIN || R > PAPPUS_R_MAX) {
    return { ok: false, error: `R 需为 ${PAPPUS_R_MIN}~${PAPPUS_R_MAX}` };
  }

  const r = c.radius === undefined ? PAPPUS_RADIUS_DEFAULT : num(c.radius);
  if (r === null || !Number.isFinite(r) || r < PAPPUS_RADIUS_MIN || r > PAPPUS_RADIUS_MAX) {
    return { ok: false, error: `radius 需为 ${PAPPUS_RADIUS_MIN}~${PAPPUS_RADIUS_MAX}` };
  }
  if (R < r * PAPPUS_R_GAP) return { ok: false, error: 'R 需 ≥ radius×1.05（母圆不得与旋转轴相交）' };

  const axis = c.axis === undefined ? 'z' : c.axis;
  if (typeof axis !== 'string' || !PAPPUS_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c.mode === undefined ? PAPPUS_MODE_DEFAULT : c.mode;
  if (typeof mode !== 'string' || !PAPPUS_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/volume/surface' };

  const slices = c.slices === undefined ? PAPPUS_SLICES_DEFAULT : num(c.slices);
  if (slices === null || !Number.isInteger(slices) || slices < PAPPUS_SLICES_MIN || slices > PAPPUS_SLICES_MAX) {
    return { ok: false, error: `slices 需为 ${PAPPUS_SLICES_MIN}~${PAPPUS_SLICES_MAX} 整数` };
  }

  // 帕普斯两条定理的解析量
  const A = Math.PI * r * r;          // 生成圆面积
  const s = 2 * Math.PI * r;          // 生成圆周长
  const Lc = 2 * Math.PI * R;         // 形心绕轴路程
  const V = A * Lc;                   // 第一定理：2π²Rr²
  const S = s * Lc;                   // 第二定理：4π²Rr

  // Simpson 数值积分：体积（换元 z=r·sin u，核 4πRr²cos²u 光滑）
  const Vnumeric = simpson((u) => 4 * Math.PI * R * r * r * Math.cos(u) ** 2, -Math.PI / 2, Math.PI / 2, INTEG_STEPS);
  // 表面积：∫₀^{2π} 2π(R+r cosθ)·r dθ
  const Snumeric = simpson((th) => 2 * Math.PI * (R + r * Math.cos(th)) * r, 0, 2 * Math.PI, INTEG_STEPS);
  const ratio = V / S;                // = r/2

  // 采样高度：切片环的内外半径与截面积（逐层核对帕普斯体积核）
  const samples = [];
  let sliceErr = 0;
  for (let i = 0; i < slices; i++) {
    const z = r * (2 * (i + 1) / (slices + 1) - 1);   // 落在 (-r, r)
    const halfChord = Math.sqrt(Math.max(0, r * r - z * z));
    const rhoOut = R + halfChord;
    const rhoIn = R - halfChord;
    const area = Math.PI * (rhoOut * rhoOut - rhoIn * rhoIn); // = 4πR·halfChord
    sliceErr = Math.max(sliceErr, Math.abs(area - 4 * Math.PI * R * halfChord));
    samples.push({
      z: r4(z), halfChord: r4(halfChord), rhoOut: r4(rhoOut), rhoIn: r4(rhoIn), area: r4(area),
    });
  }

  const tol = PAPPUS_CHECK_EPS * 100 * Math.max(1, V);
  const checks = {
    areaErr: Math.abs(A - Math.PI * r * r),
    pathErr: Math.abs(Lc - 2 * Math.PI * R),
    arcErr: Math.abs(s - 2 * Math.PI * r),
    pappusVolErr: Math.abs(V - A * Lc),
    pappusSurfErr: Math.abs(S - s * Lc),
    analyticVolErr: Math.abs(V - 2 * Math.PI * Math.PI * R * r * r),
    analyticSurfErr: Math.abs(S - 4 * Math.PI * Math.PI * R * r),
    ratioErr: Math.abs(ratio - r / 2),
    sliceErr,
    numericVolErr: Math.abs(Vnumeric - V),
    numericSurfErr: Math.abs(Snumeric - S),
  };
  for (const [key, val] of Object.entries(checks)) {
    const eps = key === 'numericVolErr' || key === 'numericSurfErr' ? tol * 100 : tol;
    if (val > eps) return { ok: false, error: `守恒校验失败：${key}=${val.toExponential(2)} 超出容差` };
  }

  const perp = perpendicularDir(axis);
  const shift = [center[0] + perp[0] * R * 2, center[1] + perp[1] * R * 2, center[2] + perp[2] * R * 2];
  return {
    ok: true, center, R, r, axis, mode, slices, shift, samples,
    A, s, Lc, V, S, Vnumeric, Snumeric, ratio, checks,
  };
}

export function resolvePappus3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['generatorColor', 'pathColor', 'torusColor', 'sliceColor', 'axisColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = pappusGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const segments = c.segments === undefined ? PAPPUS_SEGMENTS_DEFAULT : num(c.segments);
  if (segments === null || !Number.isInteger(segments) || segments < PAPPUS_SEGMENTS_MIN || segments > PAPPUS_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${PAPPUS_SEGMENTS_MIN}~${PAPPUS_SEGMENTS_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? PAPPUS_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < PAPPUS_VERTEX_SIZE_MIN || vertexSize > PAPPUS_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${PAPPUS_VERTEX_SIZE_MIN}~${PAPPUS_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? PAPPUS_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asGenerator', 'asCentroid', 'asTorus', 'asSlices', 'asAxis', 'asVertices', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asGenerator: true,
    asCentroid: geo.mode !== 'surface',
    asTorus: true,
    asSlices: geo.mode !== 'surface',
    asAxis: true,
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

  const prefix = c.id === undefined ? 'pap3d' : c.id;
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

  const pal = PAPPUS_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const generatorColor = color(c.generatorColor !== undefined ? c.generatorColor : colors[0], pal[0]);
  const pathColor = color(c.pathColor !== undefined ? c.pathColor : colors[1], pal[1]);
  const torusColor = color(c.torusColor !== undefined ? c.torusColor : colors[2], pal[2]);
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
  const C = geo.center;
  const S = geo.shift;
  const R = geo.R;
  const r = geo.r;
  const axis = geo.axis;
  const W = (a, b, w) => localToWorld(axis, C, a, b, w);
  const lift = (q) => {
    const p = q.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift;
    return p;
  };

  /** 母圆（子午平面内、圆心在距轴 R 处、半径 r 的折线圆）；phi 为绕轴旋转角 */
  const generatorPt = (theta, phi) => {
    const rho = R + r * Math.cos(theta);
    const a = rho * Math.cos(phi);
    const b = rho * Math.sin(phi);
    const w = r * Math.sin(theta);
    return W(a, b, w);
  };
  /** 绕轴、半径 rho、沿轴偏移 w 的纬线圈 */
  const ringPt = (phi, rho, w) => W(rho * Math.cos(phi), rho * Math.sin(phi), w);

  // 通用闭合折线圆
  const addLoop = (ptAt, steps, col, pfx) => {
    const pts = [];
    for (let i = 0; i < steps; i++) pts.push(ptAt(2 * Math.PI * i / steps));
    for (let i = 0; i < steps; i++) {
      items.push(mkLine(nextId(`${pfx}_${i}`.slice(0, 64)), r4Vec(pts[i]), r4Vec(pts[(i + 1) % steps]), col));
    }
  };

  // 旋转轴：沿极轴贯穿圆环体
  if (flags.asAxis) {
    const span = R + r + 1;
    items.push(mkLine(nextId(`${stem}_axis`.slice(0, 64)),
      r4Vec(W(0, 0, -span)), r4Vec(W(0, 0, span)), axisColor));
  }

  // 母圆（phi=0 的子午平面内）
  if (flags.asGenerator) {
    addLoop((th) => generatorPt(th, 0), PAPPUS_GENUS_STEPS, generatorColor, `${stem}_gen`.slice(0, 58));
  }

  // 形心点与形心路程圆（半径 R、w=0，即形心绕轴一周的轨迹）
  if (flags.asCentroid) {
    const centroid = W(R, 0, 0);
    if (flags.asVertices) {
      items.push(mkPoint(nextId(`${stem}_centroid`.slice(0, 64)), r4Vec(centroid), pathColor, vertexSize * 1.4));
    }
    addLoop((phi) => ringPt(phi, R, 0), segments, pathColor, `${stem}_path`.slice(0, 58));
  }

  // 圆环体线框：外/内赤道圆 + 子午圆 + 纬线圈
  if (flags.asTorus) {
    addLoop((phi) => ringPt(phi, R + r, 0), segments, torusColor, `${stem}_eqo`.slice(0, 58));
    addLoop((phi) => ringPt(phi, R - r, 0), segments, torusColor, `${stem}_eqi`.slice(0, 58));
    for (let m = 0; m < PAPPUS_MERIDIANS; m++) {
      const phi = 2 * Math.PI * m / PAPPUS_MERIDIANS;
      addLoop((th) => generatorPt(th, phi), segments, torusColor, `${stem}_mer${m}`.slice(0, 56));
    }
    for (let j = 1; j <= PAPPUS_PARALLELS; j++) {
      const th = Math.PI * j / (PAPPUS_PARALLELS + 1);
      const rho = R + r * Math.cos(th);
      const w = r * Math.sin(th);
      addLoop((phi) => ringPt(phi, rho, w), segments, torusColor, `${stem}_par${j}`.slice(0, 56));
    }
    if (flags.asVertices) {
      items.push(mkPoint(nextId(`${stem}_vout`.slice(0, 64)), r4Vec(W(R + r, 0, 0)), torusColor, vertexSize));
      items.push(mkPoint(nextId(`${stem}_vin`.slice(0, 64)), r4Vec(W(R - r, 0, 0)), torusColor, vertexSize));
    }
  }

  // 切片环：每个采样高度画内外两个圆（截面积 = 4πR·halfChord）
  if (flags.asSlices) {
    geo.samples.forEach((sm, i) => {
      addLoop((phi) => ringPt(phi, sm.rhoOut, sm.z), segments, sliceColor, `${stem}_so${i}`.slice(0, 56));
      addLoop((phi) => ringPt(phi, sm.rhoIn, sm.z), segments, sliceColor, `${stem}_si${i}`.slice(0, 56));
    });
  }

  // 标注：形心、轴、母圆心
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lc`.slice(0, 64)), '形心 C（母圆圆心）', r4Vec(lift(W(R, 0, 0)))));
    items.push(mkLabel(nextId(`${stem}_laxis`.slice(0, 64)), '旋转轴', r4Vec(lift(W(0, 0, 0)))));
    items.push(mkLabel(nextId(`${stem}_lgen`.slice(0, 64)), '生成圆（半径 r，面积 πr²）', r4Vec(lift(W(R, 0, r)))));
  }

  // 读数标签
  if (flags.asReadouts) {
    const base = W(R, 0, r + labelLift * 2);
    const at = (n) => {
      const p = base.slice(); p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
      return r4Vec(p);
    };
    items.push(mkLabel(nextId(`${stem}_rtitle`), `帕普斯质心旋转体体积定理（R=${r4(R)}，r=${r4(r)}，轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rpath`), `形心路程 Lc=2πR=${r4(geo.Lc)}；生成圆面积 A=πr²=${r4(geo.A)}；圆周长 s=2πr=${r4(geo.s)}`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rvol`), `第一定理 V=A·Lc=2π²Rr²=${r4(geo.V)}；数值积分=${r4(geo.Vnumeric)}（残差=${geo.checks.numericVolErr.toExponential(1)}）`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rsurf`), `第二定理 S=s·Lc=4π²Rr=${r4(geo.S)}；数值积分=${r4(geo.Snumeric)}（残差=${geo.checks.numericSurfErr.toExponential(1)}）`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rratio`), `V/S=${r4(geo.ratio)}=r/2；外赤道 R+r=${r4(R + r)}、内赤道 R−r=${r4(R - r)}`, at(4)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(C), shift: r4Vec(S), R: r4(R), radius: r4(r), axis, mode: geo.mode, slices: geo.slices,
      A: r4(geo.A), s: r4(geo.s), Lc: r4(geo.Lc), V: r4(geo.V), S: r4(geo.S), Vnumeric: r4(geo.Vnumeric), Snumeric: r4(geo.Snumeric),
      ratio: r4(geo.ratio),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      samples: geo.samples,
      generatorColor, pathColor, torusColor, sliceColor, axisColor, labelColor, colors, opacity: lineOpacity,
      segments, vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
