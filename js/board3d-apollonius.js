import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体几何·阿波罗尼斯球（apollonius3d · D86 增量）。
 *
 * 与 js/board3d-{platonicdihedral,disphenoid,inscribedtetra,varignon,frustunfold,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（空间阿波罗尼斯球 / Apollonius sphere）：给定两定点 A、B 与比值
 * k>0 且 k≠1，所有满足 |PA| / |PB| = k 的点 P 构成一个球面（k=1 退化为 AB 中垂面，
 * 本命令明确拒绝）。记 AB 长为 d：
 *   球心 C = (A − k²·B) / (1 − k²)（在直线 AB 上）
 *   半径 r = k·d / |1 − k²|
 *   AB 内分点 P₁ = (A + k·B) / (1 + k)，满足 |P₁A|/|P₁B| = k
 *   AB 外分点 P₂ = (A − k·B) / (1 − k)，满足 |P₂A|/|P₂B| = k
 *
 * 守恒量（原子校验核心，全部纯函数完成）：
 *   - A 与 B 不重合（d > 阈值），|k−1| > 阈值（拒绝退化为平面）；
 *   - 球心 C、A、B 共线：|(C−A)×(B−A)| / (|C−A|·d) ≈ 0；
 *   - 球心分比 |C−A| / |C−B| = k²；
 *   - 内分点 P₁、外分点 P₂ 落在球面上：||P₁−C| − r| ≈ 0、||P₂−C| − r| ≈ 0；
 *   - P₁、P₂ 的定比：|P₁A|/|P₁B| = k、|P₂A|/|P₂B| = k；
 *   - 赤道大圆均匀采样点 P 满足 |P−C| = r 且 |PA|/|PB| = k（轨迹恒等式逐点成立）。
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：circumsphere3d / insphere3d 是给定点集求唯一外接/内切球，
 * spheresphere3d 是两球面交线，spherical* 是球面上的量；apollonius3d 专补
 * 「到两定点距离成定比的轨迹球 / 阿波罗尼斯球 / 内外分点」考点，一次画出球面线框、
 * 定比分点、球心半径与读数。2D 的定比圆（阿波罗尼斯圆）在本分支不认识。
 */

/** 参数边界与默认 */
export const APOLLONIUS_K_DEFAULT = 2;
export const APOLLONIUS_K_MIN = 0.1;
export const APOLLONIUS_K_MAX = 10;
export const APOLLONIUS_K_NEAR1_EPS = 0.05;
export const APOLLONIUS_AB_MIN = 1e-4;
export const APOLLONIUS_CHECK_EPS = 1e-7;
export const APOLLONIUS_SEGMENTS_DEFAULT = 24;
export const APOLLONIUS_SEGMENTS_MIN = 8;
export const APOLLONIUS_SEGMENTS_MAX = 128;
export const APOLLONIUS_VERTEX_SIZE_DEFAULT = 0.09;
export const APOLLONIUS_VERTEX_SIZE_MIN = 0.01;
export const APOLLONIUS_VERTEX_SIZE_MAX = 1;
export const APOLLONIUS_LABEL_LIFT_DEFAULT = 0.15;
export const APOLLONIUS_SAMPLES_DEFAULT = 8;
export const APOLLONIUS_SAMPLES_MIN = 4;
export const APOLLONIUS_SAMPLES_MAX = 24;
/** 配色：球面线框 / 定比分点 / A-B 轴 / 球心半径 / 采样点 / 标注 */
export const APOLLONIUS_COLORS = Object.freeze(['#94a3b8', '#e11d48', '#f59e0b', '#0ea5e9', '#7c3aed', '#222222']);

const DEFAULT_LABEL_COLOR = '#222222';
const INTERNAL_SAMPLES = 12;

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len3 = (a) => Math.sqrt(dot3(a, a));
const dist3 = (a, b) => len3(sub3(a, b));
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm3 = (a) => { const L = len3(a); return L > 0 ? mul3(a, 1 / L) : [0, 0, 0]; };
const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseApolloniusPoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 构造垂直于单位向量 u 的一对正交单位向量 (e1, e2) */
function orthoBasis(u) {
  const ref = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const e1 = norm3(cross3(ref, u));
  const e2 = norm3(cross3(u, e1));
  return [e1, e2];
}

/**
 * 纯几何解：阿波罗尼斯球。
 * 返回 { ok, A, B, k, k2, C, radius, AB, u, e1, e2, interior, exterior,
 *        ratioCenter, ratioInterior, ratioExterior, samples, checks }。
 */
export function apolloniusGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const A = c.A === undefined && c.a === undefined ? [0, 0, 0] : parseApolloniusPoint(c.A !== undefined ? c.A : c.a);
  const B = c.B === undefined && c.b === undefined ? [3, 0, 0] : parseApolloniusPoint(c.B !== undefined ? c.B : c.b);
  if (A === null || B === null) return { ok: false, error: 'A / B 需为三维点' };

  const k = c.k === undefined ? APOLLONIUS_K_DEFAULT : num(c.k);
  if (k === null || !Number.isFinite(k) || k < APOLLONIUS_K_MIN || k > APOLLONIUS_K_MAX) {
    return { ok: false, error: `k 需为 ${APOLLONIUS_K_MIN}~${APOLLONIUS_K_MAX}` };
  }
  if (Math.abs(k - 1) <= APOLLONIUS_K_NEAR1_EPS) {
    return { ok: false, error: 'k 不可接近 1（轨迹退化为中垂面，非唯一球）' };
  }

  const AB = sub3(B, A);
  const d = len3(AB);
  if (!Number.isFinite(d) || d <= APOLLONIUS_AB_MIN) return { ok: false, error: 'A 与 B 过近，轨迹退化' };

  const k2 = k * k;
  const denom = 1 - k2;
  const C = mul3(sub3(A, mul3(B, k2)), 1 / denom);
  const radius = k * d / Math.abs(denom);
  if (!Number.isFinite(radius) || radius <= 0) return { ok: false, error: '半径退化' };

  // AB 内分点 / 外分点
  const interior = mul3(add3(A, mul3(B, k)), 1 / (1 + k));
  const exterior = mul3(sub3(A, mul3(B, k)), 1 / (1 - k));

  const scale = Math.max(1, d, radius, ...A.map((x) => Math.abs(x)), ...B.map((x) => Math.abs(x)));
  const distTol = scale * APOLLONIUS_CHECK_EPS * 10;
  const ratioTol = 1e-6;

  const CA = dist3(C, A);
  const CB = dist3(C, B);
  const ratioCenter = CA / CB;
  const centerRatioErr = Math.abs(ratioCenter - k2);
  const collinearErr = len3(cross3(sub3(C, A), AB)) / (CA * d);

  const p1SphereErr = Math.abs(dist3(interior, C) - radius);
  const p2SphereErr = Math.abs(dist3(exterior, C) - radius);
  const ratioInterior = dist3(interior, A) / dist3(interior, B);
  const ratioExterior = dist3(exterior, A) / dist3(exterior, B);
  const p1RatioErr = Math.abs(ratioInterior - k);
  const p2RatioErr = Math.abs(ratioExterior - k);

  // 赤道大圆（⊥ AB）均匀采样点：逐点满足 |P−C|=r 且 |PA|/|PB|=k
  const u = norm3(AB);
  const [e1, e2] = orthoBasis(u);
  let sphereSpread = 0;
  let sampleSpread = 0;
  const samples = [];
  for (let i = 0; i < INTERNAL_SAMPLES; i++) {
    const t = 2 * Math.PI * i / INTERNAL_SAMPLES;
    const P = add3(C, add3(mul3(e1, radius * Math.cos(t)), mul3(e2, radius * Math.sin(t))));
    sphereSpread = Math.max(sphereSpread, Math.abs(dist3(P, C) - radius));
    sampleSpread = Math.max(sampleSpread, Math.abs(dist3(P, A) / dist3(P, B) - k));
    samples.push(P);
  }

  const checks = { centerRatioErr, collinearErr, p1SphereErr, p2SphereErr, p1RatioErr, p2RatioErr, sphereSpread, sampleSpread };
  if (!Number.isFinite(centerRatioErr) || centerRatioErr > ratioTol) return { ok: false, error: '球心分比不等于 k²' };
  if (!Number.isFinite(collinearErr) || collinearErr > ratioTol) return { ok: false, error: '球心未落在直线 AB 上' };
  if (p1SphereErr > distTol || p2SphereErr > distTol) return { ok: false, error: '内外分点未落在球面上' };
  if (p1RatioErr > ratioTol || p2RatioErr > ratioTol) return { ok: false, error: '内外分点定比不等于 k' };
  if (sphereSpread > distTol) return { ok: false, error: '采样点未落在同一球面' };
  if (sampleSpread > ratioTol) return { ok: false, error: '球面采样点定比不恒定' };

  return {
    ok: true, A, B, k, k2, C, radius, AB: d, u, e1, e2,
    interior, exterior, ratioCenter, ratioInterior, ratioExterior, samples, checks,
  };
}

/** 由几何解生成画板图元：球面线框 + A-B 轴 + 球心半径 + 定比分点 + 采样点 + 标注 + 读数。 */
export function resolveApollonius3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['sphereColor', 'ratioColor', 'axisColor', 'centerColor', 'sampleColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = apolloniusGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const segments = c.segments === undefined ? APOLLONIUS_SEGMENTS_DEFAULT : num(c.segments);
  if (segments === null || !Number.isInteger(segments) || segments < APOLLONIUS_SEGMENTS_MIN || segments > APOLLONIUS_SEGMENTS_MAX) {
    return { ok: false, error: `segments 需为 ${APOLLONIUS_SEGMENTS_MIN}~${APOLLONIUS_SEGMENTS_MAX} 整数` };
  }
  const samples = c.samples === undefined ? APOLLONIUS_SAMPLES_DEFAULT : num(c.samples);
  if (samples === null || !Number.isInteger(samples) || samples < APOLLONIUS_SAMPLES_MIN || samples > APOLLONIUS_SAMPLES_MAX) {
    return { ok: false, error: `samples 需为 ${APOLLONIUS_SAMPLES_MIN}~${APOLLONIUS_SAMPLES_MAX} 整数` };
  }
  const vertexSize = c.vertexSize === undefined ? APOLLONIUS_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < APOLLONIUS_VERTEX_SIZE_MIN || vertexSize > APOLLONIUS_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${APOLLONIUS_VERTEX_SIZE_MIN}~${APOLLONIUS_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? APOLLONIUS_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asSphere', 'asAxis', 'asPoints', 'asRatioPoints', 'asSamples', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asSphere: true, asAxis: true, asPoints: true, asRatioPoints: true,
    asSamples: true, asLabels: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'apo3d' : c.id;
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

  const pal = APOLLONIUS_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const sphereColor = color(c.sphereColor !== undefined ? c.sphereColor : colors[0], pal[0]);
  const ratioColor = color(c.ratioColor !== undefined ? c.ratioColor : colors[1], pal[1]);
  const axisColor = color(c.axisColor !== undefined ? c.axisColor : colors[2], pal[2]);
  const centerColor = color(c.centerColor !== undefined ? c.centerColor : colors[3], pal[3]);
  const sampleColor = color(c.sampleColor !== undefined ? c.sampleColor : colors[4], pal[4]);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

  const mkLine = (id, p1, p2, col, opc) => ({
    id, type: 'line', text: '', color: col, opacity: opc === undefined ? lineOpacity : opc,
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
  const C = geo.C;
  const liftZ = (q) => [q[0], q[1], q[2] + labelLift];

  // 三个互相垂直的大圆线框：赤道圆（⊥AB）、两条过 AB 的子午圆
  const circleOn = (ea, eb) => {
    const pts = [];
    for (let i = 0; i < segments; i++) {
      const t = 2 * Math.PI * i / segments;
      pts.push(add3(C, add3(mul3(ea, geo.radius * Math.cos(t)), mul3(eb, geo.radius * Math.sin(t)))));
    }
    return pts;
  };
  if (flags.asSphere) {
    const rings = [
      circleOn(geo.e1, geo.e2),
      circleOn(geo.u, geo.e1),
      circleOn(geo.u, geo.e2),
    ];
    const suffixes = ['eq', 'm1', 'm2'];
    rings.forEach((ring, ri) => {
      for (let i = 0; i < segments; i++) {
        items.push(mkLine(nextId(`${stem}_${suffixes[ri]}_${i}`.slice(0, 64)), r4Vec(ring[i]), r4Vec(ring[(i + 1) % segments]), sphereColor));
      }
    });
  }

  // A—B 轴 + 球心到赤道采样点的半径线
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ab`.slice(0, 64)), r4Vec(geo.A), r4Vec(geo.B), axisColor));
    const rEnd = add3(C, mul3(geo.e1, geo.radius));
    items.push(mkLine(nextId(`${stem}_rad`.slice(0, 64)), r4Vec(C), r4Vec(rEnd), centerColor));
  }

  // A / B / 球心 C 小球
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_pA`.slice(0, 64)), r4Vec(geo.A), axisColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pB`.slice(0, 64)), r4Vec(geo.B), axisColor, vertexSize));
    items.push(mkPoint(nextId(`${stem}_pC`.slice(0, 64)), r4Vec(C), centerColor, vertexSize * 1.2));
  }

  // 内分点 P₁ / 外分点 P₂
  if (flags.asRatioPoints) {
    items.push(mkPoint(nextId(`${stem}_p1`.slice(0, 64)), r4Vec(geo.interior), ratioColor, vertexSize * 1.3));
    items.push(mkPoint(nextId(`${stem}_p2`.slice(0, 64)), r4Vec(geo.exterior), ratioColor, vertexSize * 1.3));
  }

  // 赤道球面采样点（轨迹恒等式的可视化抽查）
  if (flags.asSamples) {
    for (let i = 0; i < samples; i++) {
      const t = 2 * Math.PI * i / samples;
      const P = add3(C, add3(mul3(geo.e1, geo.radius * Math.cos(t)), mul3(geo.e2, geo.radius * Math.sin(t))));
      items.push(mkPoint(nextId(`${stem}_s${i}`.slice(0, 64)), r4Vec(P), sampleColor, vertexSize * 0.8));
    }
  }

  // 标注
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lA`.slice(0, 64)), 'A', r4Vec(liftZ(geo.A))));
    items.push(mkLabel(nextId(`${stem}_lB`.slice(0, 64)), 'B', r4Vec(liftZ(geo.B))));
    items.push(mkLabel(nextId(`${stem}_lC`.slice(0, 64)), `C(k²=${r4(geo.k2)})`, r4Vec(liftZ(C))));
    items.push(mkLabel(nextId(`${stem}_l1`.slice(0, 64)), `P₁(内分,|P₁A|/|P₁B|=k)`, r4Vec(liftZ(geo.interior))));
    items.push(mkLabel(nextId(`${stem}_l2`.slice(0, 64)), `P₂(外分,|P₂A|/|P₂B|=k)`, r4Vec(liftZ(geo.exterior))));
  }

  // 读数标签
  if (flags.asReadouts) {
    const lift = (n) => r4Vec([C[0], C[1], C[2] + labelLift * (1 + n)]);
    items.push(mkLabel(nextId(`${stem}_rbtitle`), `阿波罗尼斯球：|PA|/|PB|=k=${r4(geo.k)}`, lift(0)));
    items.push(mkLabel(nextId(`${stem}_rbcenter`), `球心 C=(A−k²B)/(1−k²)=(${r4Vec(C).join(',')})`, lift(1)));
    items.push(mkLabel(nextId(`${stem}_rbrad`), `半径 r=k·|AB|/|1−k²|=${r4(geo.radius)}；|AB|=${r4(geo.AB)}`, lift(2)));
    items.push(mkLabel(nextId(`${stem}_rbsep`), `球心分比 |CA|/|CB|=k²=${r4(geo.ratioCenter)}（理论 ${r4(geo.k2)}）`, lift(3)));
    items.push(mkLabel(nextId(`${stem}_rbpt`), `内外分点定比 |P₁A|/|P₁B|=${r4(geo.ratioInterior)}、|P₂A|/|P₂B|=${r4(geo.ratioExterior)}（=k）`, lift(4)));
    items.push(mkLabel(nextId(`${stem}_rbchk`), `球面采样定比残差=${geo.checks.sampleSpread.toExponential(2)}；内外分点落球残差=${Math.max(geo.checks.p1SphereErr, geo.checks.p2SphereErr).toExponential(2)}`, lift(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, A: r4Vec(geo.A), B: r4Vec(geo.B), k: r4(geo.k), k2: r4(geo.k2),
      center: r4Vec(C), radius: r4(geo.radius), AB: r4(geo.AB),
      interior: r4Vec(geo.interior), exterior: r4Vec(geo.exterior),
      ratioCenter: r4(geo.ratioCenter), ratioInterior: r4(geo.ratioInterior), ratioExterior: r4(geo.ratioExterior),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? r4(v) : v])),
      sphereColor, ratioColor, axisColor, centerColor, sampleColor, labelColor, colors, opacity: lineOpacity,
      segments, samples, vertexSize: r4(vertexSize), labelLift: r4(labelLift),
      flags: { ...flags },
      sphereCount: flags.asSphere ? 3 : 0,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
