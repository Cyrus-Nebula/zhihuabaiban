/**
 * 立体画板「棱锥平行截面（sectionpyramid3d）」纯函数语义层（2026-11-29 D52 增量）
 *
 * 与 js/board3d-sectioncone.js / -sectioncylinder.js / -sectionsphere.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，是**纯函数**，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state。
 *
 * 作用：给一个棱锥（顶点 apex + 底面顶点环 base，按多边形顺序）与相似比 k=ratio
 * （0<k<1，截面过 A+k(P−A)），一次画出棱锥底面环 + 侧棱 + 平行截面环 + 截面到顶点连线 +
 * 锥轴（顶点→底面中心）与截面中心 + 相似比/面积/体积标注，
 * 直接服务「棱锥平行于底面的截面 / 截面相似比 k / 面积比 k² / 体积比 k³ /
 * 棱台体积 = (1−k³)V」高考核心用例。
 *
 * 与既有命令的区别（不重复造轮子）：
 *   - sectioncone3d / sectioncylinder3d：截的是圆锥 / 圆柱，截面是椭圆；
 *   - sectionsphere3d：截的是球，截面永远是圆；
 *   - pyramid3d / frustum3d：只画棱锥 / 棱台本身，画不出「平行截面 + k/k²/k³ 读数」；
 *   - plane3d：只画任意朝向的矩形面片，不能保证截线平行底面且算出面积/体积比。
 *
 * 几何口径（纯解析解，不用迭代）：
 *   底面顶点 P[0..n-1]（n≥3、按顺序），Newell 面积向量 Nv=Σ cross(Pi,Pi+1)/2，
 *   n=unit(Nv)、底面积 S0=|Nv|、底面中心 C0=均值(Pi)、锥高 h=|(apex−P0)·n|。
 *   截面点 Qi=apex+k(Pi−apex)，截面中心 Qc=apex+k(C0−apex)，k=ratio。
 *   恒等式：Qi 恒在棱锥侧棱上（AQi=k·APi）、截面环恒与底面平行（(Qi−Q0)·n=0）、
 *   截面面积 S1=k²·S0、底面周长 L0、截面周长 L1=k·L0、
 *   总体积 V0=S0·h/3、截得小棱锥 V1=k³·V0、棱台 Vf=(1−k³)·V0。
 *   任一守恒失败（底面不共面 / 顶点落在底面内 / 相似比失真 / 面积比失真 / 体积不守恒）
 *   整条拒绝，绝不画假截面。
 */

/** 坐标钳制上限 / 默认颜色 */
const COORD_LIMIT = 10000;
const DEFAULT_COLOR = '#2b7fd4';
const DEFAULT_PYRAMID_COLOR = '#9fb2ce';
const DEFAULT_SECTION_COLOR = '#e0a020';
const DEFAULT_AXIS_COLOR = '#7a8aa0';
const DEFAULT_LABEL_COLOR = '#d04040';

export const SECTIONPYRAMID3D_RATIO_MIN = 0.01;
export const SECTIONPYRAMID3D_RATIO_MAX = 0.99;
export const SECTIONPYRAMID3D_RATIO_DEFAULT = 0.5;
export const SECTIONPYRAMID3D_BASE_MIN = 3;
export const SECTIONPYRAMID3D_BASE_MAX = 64;
export const SECTIONPYRAMID3D_VERTEX_SIZE_MIN = 0.01;
export const SECTIONPYRAMID3D_VERTEX_SIZE_MAX = 1;
export const SECTIONPYRAMID3D_VERTEX_SIZE_DEFAULT = 0.1;
export const SECTIONPYRAMID3D_MAX_SEGMENTS = 4096;
export const SECTIONPYRAMID3D_DEFAULT_APEX = Object.freeze([0, 0, 6]);
export const SECTIONPYRAMID3D_DEFAULT_BASE = Object.freeze([
  Object.freeze([1.732, 0, 0]), Object.freeze([-0.866, 1.5, 0]), Object.freeze([-0.866, -1.5, 0]),
]);

const REL_TOL = 0.02;

export function num(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function isId(v) {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);
}

function clamp(x) {
  return Math.min(COORD_LIMIT, Math.max(-COORD_LIMIT, x));
}

function r4(x) {
  const n = Math.round(x * 1e4) / 1e4;
  return n === 0 ? 0 : n;
}

function r4Vec(p) {
  return p.map((x) => r4(clamp(x)));
}

/** 解析三维点：长度 3 的有限数值数组（数字字符串容错），否则 null */
export function parsePyramidPoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = [];
  for (const x of v) {
    const n = num(x);
    if (n === null) return null;
    out.push(clamp(n));
  }
  return out;
}

function color(v, def) {
  return typeof v === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim()) ? v.trim() : def;
}

function opacity(v) {
  const n = num(v);
  if (n === null) return 1;
  return Math.min(1, Math.max(0.1, n));
}

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len3 = (a) => Math.sqrt(dot3(a, a));
const unit = (a) => {
  const m = len3(a);
  return m > 1e-9 ? [a[0] / m, a[1] / m, a[2] / m] : null;
};

/**
 * 底面多边形 Newell 面积向量：Nv=Σ cross(Pi,Pi+1)/2，面积=|Nv|，法向=unit(Nv)。
 */
export function pyramidNewell(base) {
  if (!Array.isArray(base) || base.length < SECTIONPYRAMID3D_BASE_MIN) return null;
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < base.length; i++) {
    const p = base[i];
    const q = base[(i + 1) % base.length];
    nx += p[1] * q[2] - p[2] * q[1];
    ny += p[2] * q[0] - p[0] * q[2];
    nz += p[0] * q[1] - p[1] * q[0];
  }
  const areaVec = [nx / 2, ny / 2, nz / 2];
  const area = len3(areaVec);
  const n = unit(areaVec);
  return areaVec && n ? { areaVec, area, n } : null;
}

/** 底面中心 = 顶点均值；高 = |(apex−P0)·n| */
export function pyramidCenterHeight(apex, base, n) {
  const sum = [0, 0, 0];
  for (const p of base) { sum[0] += p[0]; sum[1] += p[1]; sum[2] += p[2]; }
  const c = mul3(sum, 1 / base.length);
  const height = Math.abs(dot3(sub3(apex, base[0]), n));
  return { center: c, height };
}

/** 平行截面点：Qi=apex+k(Pi−apex) */
export function pyramidSectionPoint(apex, p, k) {
  return add3(apex, mul3(sub3(p, apex), k));
}

/** 周长：Σ|Pi+1−Pi| */
export function pyramidPerimeter(pts) {
  let L = 0;
  for (let i = 0; i < pts.length; i++) L += len3(sub3(pts[(i + 1) % pts.length], pts[i]));
  return L;
}

/**
 * 棱锥平行截面纯几何解（不含画板对象），供回归直接断言。
 * @param {Object} cmd 形如 {apex, base, ratio}
 * @returns {{ok:boolean,error?:string,...}|null}
 */
export function sectionPyramidGeometry(cmd) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const apex = parsePyramidPoint(cmd.apex === undefined ? SECTIONPYRAMID3D_DEFAULT_APEX : cmd.apex);
  if (!apex) return { ok: false, error: 'apex 必须是三维坐标' };
  const baseInput = cmd.base === undefined ? SECTIONPYRAMID3D_DEFAULT_BASE : cmd.base;
  if (!Array.isArray(baseInput) || baseInput.length < SECTIONPYRAMID3D_BASE_MIN || baseInput.length > SECTIONPYRAMID3D_BASE_MAX) {
    return { ok: false, error: `base 需为 ${SECTIONPYRAMID3D_BASE_MIN}~${SECTIONPYRAMID3D_BASE_MAX} 个三维点` };
  }
  const base = [];
  for (const p of baseInput) {
    const q = parsePyramidPoint(p);
    if (!q) return { ok: false, error: 'base 含非法三维点' };
    base.push(q);
  }
  const ratio = num(cmd.ratio === undefined ? SECTIONPYRAMID3D_RATIO_DEFAULT : cmd.ratio);
  if (ratio === null || ratio < SECTIONPYRAMID3D_RATIO_MIN || ratio > SECTIONPYRAMID3D_RATIO_MAX) {
    return { ok: false, error: `ratio 需为 ${SECTIONPYRAMID3D_RATIO_MIN}~${SECTIONPYRAMID3D_RATIO_MAX}` };
  }
  const nw = pyramidNewell(base);
  if (!nw || !(nw.area > 1e-6)) return { ok: false, error: '底面退化（点共线或重合）' };
  const { n, area: S0 } = nw;
  // 共面守护
  for (const p of base) {
    if (Math.abs(dot3(sub3(p, base[0]), n)) > REL_TOL) return { ok: false, error: '底面点不共面' };
  }
  const { center: C0, height: h } = pyramidCenterHeight(apex, base, n);
  if (!(h > 1e-6)) return { ok: false, error: '顶点落在底面平面内（棱锥退化）' };
  const section = base.map((p) => pyramidSectionPoint(apex, p, ratio));
  const sectionCenter = pyramidSectionPoint(apex, C0, ratio);
  const nw1 = pyramidNewell(section);
  if (!nw1) return { ok: false, error: '截面退化' };
  const S1 = nw1.area;
  const L0 = pyramidPerimeter(base);
  const L1 = pyramidPerimeter(section);
  const V0 = (S0 * h) / 3;
  const V1 = ratio * ratio * ratio * V0;
  const Vf = V0 - V1;
  return {
    ok: true, apex, base, ratio, n, S0, S1, L0, L1, h,
    center: C0, sectionCenter, section, V0, V1, Vf,
  };
}

export function resolveSectionPyramid3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'spy' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const g = sectionPyramidGeometry(cmd);
  if (!g.ok) return { ok: false, error: g.error };

  // ---- 浮点参数 ----
  const vs = num(cmd.vertexSize === undefined ? SECTIONPYRAMID3D_VERTEX_SIZE_DEFAULT : cmd.vertexSize);
  if (vs === null || vs < SECTIONPYRAMID3D_VERTEX_SIZE_MIN || vs > SECTIONPYRAMID3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${SECTIONPYRAMID3D_VERTEX_SIZE_MIN}~${SECTIONPYRAMID3D_VERTEX_SIZE_MAX}` };
  }
  const vertexSize = r4(vs);

  // ---- 布尔开关 ----
  const boolFields = [
    'asPyramid', 'asSection', 'asEdges', 'asAxes', 'asPoints',
    'labelRatio', 'labelArea', 'labelVolume', 'labelRelation',
  ];
  const boolDefaults = {
    asPyramid: true, asSection: true, asEdges: true, asAxes: true, asPoints: false,
    labelRatio: true, labelArea: true, labelVolume: true, labelRelation: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!['asPyramid', 'asSection', 'asAxes'].some((f) => flags[f])) {
    return { ok: false, error: 'asPyramid / asSection / asAxes 至少开一个' };
  }

  // ---- 样式 ----
  for (const f of ['color', 'pyramidColor', 'sectionColor', 'axisColor', 'labelColor']) {
    if (cmd[f] !== undefined && typeof cmd[f] !== 'string') return { ok: false, error: `${f} 必须是颜色字符串` };
  }
  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const lineColor = color(cmd.color, DEFAULT_COLOR);
  const pyramidColor = color(cmd.pyramidColor, DEFAULT_PYRAMID_COLOR);
  const sectionColor = color(cmd.sectionColor, DEFAULT_SECTION_COLOR);
  const axisColor = color(cmd.axisColor, DEFAULT_AXIS_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  const NBASE = g.base.length;
  const AP = r4Vec(g.apex), C0 = r4Vec(g.center), QC = r4Vec(g.sectionCenter), N = r4Vec(g.n);
  const BASE = g.base.map(r4Vec), SEC = g.section.map(r4Vec);
  const K = r4(g.ratio), S0 = r4(g.S0), S1 = r4(g.S1), L0 = r4(g.L0), L1 = r4(g.L1);
  const H = r4(g.h), V0 = r4(g.V0), V1 = r4(g.V1), VF = r4(g.Vf);

  // ---- 守恒读数（取整后几何，纯断言用） ----
  let lineDev = 0, planeDev = 0, areaDev = 0, perimDev = 0, volDev = 0;
  const scale = Math.max(1, H, Math.sqrt(S0), L0, V0);
  for (let i = 0; i < NBASE; i++) {
    const want = pyramidSectionPoint(AP, BASE[i], K);
    lineDev = Math.max(lineDev, len3(sub3(SEC[i], want)));
    planeDev = Math.max(planeDev, Math.abs(dot3(sub3(SEC[i], SEC[0]), N)));
  }
  const nw1 = pyramidNewell(SEC);
  areaDev = Math.abs(nw1.area - K * K * S0);
  perimDev = Math.abs(pyramidPerimeter(SEC) - K * L0);
  volDev = Math.abs(V1 + VF - V0);
  if (lineDev > REL_TOL * scale
      || planeDev > REL_TOL * scale
      || areaDev > REL_TOL * scale
      || perimDev > REL_TOL * scale
      || volDev > REL_TOL * scale
      || Math.abs(g.S1 - K * K * g.S0) > REL_TOL * scale) {
    return { ok: false, error: '截面相似守恒失败（相似比/面积比/体积守恒失真）' };
  }

  // ---- 线段总数上限守护 ----
  const pyramidLines = flags.asPyramid ? NBASE : 0;
  const edgeLines = flags.asEdges ? NBASE : 0;
  const sectionLines = flags.asSection ? NBASE : 0;
  const axisLines = flags.asAxes ? 2 : 0;
  const lineCount = pyramidLines + edgeLines + sectionLines + axisLines;
  if (lineCount > SECTIONPYRAMID3D_MAX_SEGMENTS) {
    return { ok: false, error: `线段总数 ${lineCount} 超过上限 ${SECTIONPYRAMID3D_MAX_SEGMENTS}` };
  }

  // ---- id 避让 ----
  const stem = prefix.slice(0, 56);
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

  const mkLine = (id, p1, p2, col = lineColor) => ({
    id, type: 'line', text: '', color: col, opacity: lineOpacity,
    pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1],
    p: { x1: p1[0], y1: p1[1], z1: p1[2], x2: p2[0], y2: p2[1], z2: p2[2] },
  });
  const mkPoint = (id, q, col = lineColor) => ({
    id, type: 'point', text: '', color: col, opacity: lineOpacity,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: { s: vertexSize },
  });
  const mkLabel = (id, text, q) => ({
    id, type: 'label', text, color: labelColor, opacity: 1,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: {},
  });

  const items = [];

  // 棱锥底面环
  if (flags.asPyramid) {
    for (let i = 0; i < NBASE; i++) {
      items.push(mkLine(nextId(`${stem}_bp${i}`), BASE[i], BASE[(i + 1) % NBASE], pyramidColor));
    }
  }
  // 侧棱（顶点到底面各顶点）
  if (flags.asEdges) {
    for (let i = 0; i < NBASE; i++) {
      items.push(mkLine(nextId(`${stem}_e${i}`), AP, BASE[i], pyramidColor));
    }
  }
  // 平行截面环
  if (flags.asSection) {
    for (let i = 0; i < NBASE; i++) {
      items.push(mkLine(nextId(`${stem}_sp${i}`), SEC[i], SEC[(i + 1) % NBASE], sectionColor));
    }
  }
  // 锥轴（顶点→底面中心）与截面中心连线
  if (flags.asAxes) {
    items.push(mkLine(nextId(`${stem}_ax`), AP, C0, axisColor));
    items.push(mkLine(nextId(`${stem}_sc`), AP, QC, axisColor));
  }
  // 小球：顶点、底面顶点、截面顶点
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_pA`), AP));
    for (let i = 0; i < NBASE; i++) {
      items.push(mkPoint(nextId(`${stem}_pb${i}`), BASE[i]));
      items.push(mkPoint(nextId(`${stem}_ps${i}`), SEC[i], sectionColor));
    }
  }
  // 标注
  if (flags.labelRatio) items.push(mkLabel(nextId(`${stem}_lK`), `k=${K}`, r4Vec(add3(QC, mul3(N, 0.2)))));
  if (flags.labelArea) items.push(mkLabel(nextId(`${stem}_lS`), `S截=${S1}`, r4Vec(add3(QC, mul3(N, -0.2)))));
  if (flags.labelVolume) items.push(mkLabel(nextId(`${stem}_lV`), `V台=${VF}`, r4Vec(add3(C0, mul3(N, 0.3)))));
  if (flags.labelRelation) {
    items.push(mkLabel(nextId(`${stem}_lRel`), `S=k²S₀=${S0}·${K}²`, r4Vec(add3(QC, mul3(N, 0.6)))));
    items.push(mkLabel(nextId(`${stem}_lRel2`), `V小=k³V₀=${V0}·${K}³`, r4Vec(add3(C0, mul3(N, -0.6)))));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, apex: AP, baseCenter: C0, sectionCenter: QC, base: BASE, section: SEC,
      ratio: K, baseArea: S0, sectionArea: S1, basePerimeter: L0, sectionPerimeter: L1,
      height: H, volume: V0, smallVolume: V1, frustumVolume: VF, normal: N,
      baseVertices: NBASE,
      lineDev: r4(lineDev), planeDev: r4(planeDev), areaDev: r4(areaDev),
      perimDev: r4(perimDev), volDev: r4(volDev),
      asPyramid: flags.asPyramid, asSection: flags.asSection, asEdges: flags.asEdges,
      asAxes: flags.asAxes, asPoints: flags.asPoints,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      segmentCount: items.filter((it) => it.type === 'line').length,
      itemCount: items.length,
      color: lineColor, pyramidColor, sectionColor, axisColor, labelColor, opacity: lineOpacity,
    },
  };
}
