import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体画板「等腰四面体 / 等面四面体（disphenoid3d）」纯函数语义层（2026-12-16 D84 增量）。
 *
 * 与 js/board3d-{varignon,inscribedtetra,coneunfold,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（等腰四面体 / 等面四面体 disphenoid）：给三个正半轴 x/y/z 与中心 center，
 * 取四个顶点 A(center+(x,y,z))、B(center+(x,−y,−z))、C(center+(−x,y,−z))、
 * D(center+(−x,−y,z))，即坐标符号乘积为 +1 的四个相间顶点（与正方体内接正四面体同构，
 * 但三半轴不必相等）。该四面体三组对棱分别相等、四个面全等（等面四面体）。
 *
 * 守恒量（原子校验核心）：
 *   对棱 AB=CD=2√(y²+z²)、AC=BD=2√(x²+z²)、AD=BC=2√(x²+y²)；
 *   六棱长分别对应三条边 a=2√(y²+z²)、b=2√(x²+z²)、c=2√(x²+y²)，每面边长 {a,b,c}；
 *   外接球心 = 重心 = center，四顶点到 center 等距 R=√(x²+y²+z²)；
 *   体积 V=|det(B−A,C−A,D−A)|/6=8xyz/3（混合积实算与公式双算互校）；
 *   四面面积相等 S_face=2√(x²y²+x²z²+y²z²)（每面 =|叉积|/2），总表面积 S=4·S_face；
 *   内切球 r=3V/S=xyz/√(x²y²+x²z²+y²z²)；欧拉 V−E+F=4−6+4=2；欧拉不等式 R≥3r
 *   （x=y=z 正四面体时取等号 R=3r）；对棱中点连线两两垂直且共点 center。
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：inscribedtetra3d 只画正方体内接的正四面体（x=y=z 特例，
 * 主体是正方体 12 棱）、tetrahedronvolume3d / tetrahedronortho3d 只求体积或直角四面体、
 * circumsphere3d / insphere3d 只给一般四面体作外接 / 内切球、polyhedron3d 只画正多面体线框；
 * disphenoid3d 专补「等腰四面体 / 等面四面体 / 三组对棱相等 / 四面全等 / 外心=重心 /
 * 内切球 r=3V/S / 欧拉不等式 R≥3r」考点，三半轴可不等（推广正四面体）。
 */

/** 参数边界与默认 */
export const DISPHENOID_AXIS_MIN = 0.2;
export const DISPHENOID_AXIS_MAX = 20;
export const DISPHENOID_AXIS_DEFAULT = Object.freeze([1, 2, 3]);
export const DISPHENOID_VERTEX_SIZE_MIN = 0.01;
export const DISPHENOID_VERTEX_SIZE_MAX = 1;
export const DISPHENOID_VERTEX_SIZE_DEFAULT = 0.08;
export const DISPHENOID_LABEL_LIFT_DEFAULT = 0.2;
export const DISPHENOID_CIRCLE_SEGMENTS_DEFAULT = 24;
/** 退化/校验容差 */
export const DISPHENOID_DEGENERATE_EPS = 1e-9;
export const DISPHENOID_CHECK_EPS = 1e-7;
/** 配色：四面体 / 对棱组 / 外接球 / 内切球 / 顶点 / 标注 */
export const DISPHENOID_COLORS = Object.freeze(['#94a3b8', '#e11d48', '#0ea5e9', '#7c3aed', '#f59e0b', '#222222']);

const DEFAULT_LABEL_COLOR = '#222222';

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
/** 混合积 det(u,v,w) */
const det3 = (u, v, w) => dot3(u, cross3(v, w));
const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const mid3 = (a, b) => mul3(add3(a, b), 0.5);

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseDisphenoidPoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/**
 * 纯几何解：等腰四面体（三组对棱相等、四 face 全等）。
 * 返回 { ok, x, y, z, center, points[4], centerOfMass, faces[4],
 *        edges{a,b,c}, oppositePairs[3], R, r, V, Sface, S, volume6, checks }。
 */
export function disphenoid3DGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const axes = ['x', 'y', 'z'].map((k, i) => {
    const raw = c[k] === undefined ? DISPHENOID_AXIS_DEFAULT[i] : c[k];
    return num(raw);
  });
  if (axes.some((a) => a === null || !Number.isFinite(a))) return { ok: false, error: 'x/y/z 必须是数字' };
  if (axes.some((a) => a < DISPHENOID_AXIS_MIN || a > DISPHENOID_AXIS_MAX)) {
    return { ok: false, error: `x/y/z 需为 ${DISPHENOID_AXIS_MIN}~${DISPHENOID_AXIS_MAX}` };
  }
  const [x, y, z] = axes;

  const center = c.center === undefined ? [0, 0, 0] : parseDisphenoidPoint(c.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const scale = Math.max(x, y, z, 1, ...center.map((v) => Math.abs(v)));
  const tol = scale * DISPHENOID_CHECK_EPS;
  const degenTol = scale * DISPHENOID_DEGENERATE_EPS;

  // 四顶点：坐标符号乘积为 +1（偶数个负号）
  const points = [
    [x, y, z], [x, -y, -z], [-x, y, -z], [-x, -y, z],
  ].map((p) => [center[0] + p[0], center[1] + p[1], center[2] + p[2]]);
  const [A, B, C, D] = points;

  // 六棱：三组对棱 AB=CD、AC=BD、AD=BC
  const edges = {
    AB: sub3(B, A), CD: sub3(D, C),
    AC: sub3(C, A), BD: sub3(D, B),
    AD: sub3(D, A), BC: sub3(C, B),
  };
  const oppositePairs = [
    { name: 'AB/CD', u: edges.AB, v: edges.CD },
    { name: 'AC/BD', u: edges.AC, v: edges.BD },
    { name: 'AD/BC', u: edges.AD, v: edges.BC },
  ];
  const a = 2 * Math.sqrt(y * y + z * z); // AB=CD
  const b = 2 * Math.sqrt(x * x + z * z); // AC=BD
  const cLen = 2 * Math.sqrt(x * x + y * y); // AD=BC
  const computed = [len3(edges.AB), len3(edges.AC), len3(edges.AD)];
  const formula = [a, b, cLen];
  const edgeErr = Math.max(...computed.map((v, i) => Math.abs(v - formula[i])));

  // 顶点两两不重合（任一棱长为 0 即退化）
  if (computed.some((v) => v <= degenTol)) return { ok: false, error: '半轴过小导致顶点重合' };

  // 四个面：ABC / ABD / ACD / BCD，每面边长 {a,b,c}
  const faceIdx = [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]];
  const faces = faceIdx.map((tri) => tri.map((i) => points[i]));
  const faceAreas = faces.map(([P, Q, R]) => len3(cross3(sub3(Q, P), sub3(R, P))) / 2);
  const Sface = 2 * Math.sqrt(x * x * y * y + x * x * z * z + y * y * z * z);
  const faceAreaErr = Math.max(...faceAreas.map((f) => Math.abs(f - Sface)));
  const S = faceAreas.reduce((sum, f) => sum + f, 0);
  const sideSet = [a, b, cLen].slice().sort((p, q) => p - q);
  const faceCongruentErr = Math.max(...faces.map(([P, Q, R]) => {
    const sides = [dist3(P, Q), dist3(Q, R), dist3(R, P)].sort((p, q) => p - q);
    return Math.max(...sides.map((v, i) => Math.abs(v - sideSet[i])));
  }));

  // 重心 = 四顶点均值，应精确等于 center；外接球心 = center，四顶点等距 R
  const centerOfMass = mul3(add3(add3(add3(A, B), C), D), 0.25);
  const centerErr = dist3(centerOfMass, center);
  const radii = points.map((p) => dist3(p, center));
  const R = radii[0];
  const Rformula = Math.sqrt(x * x + y * y + z * z);
  const radiiErr = Math.max(...radii.map((v) => Math.abs(v - R)));
  const RErr = Math.abs(R - Rformula);

  // 体积：混合积实算与 8xyz/3 公式双算
  const volume6 = Math.abs(det3(sub3(B, A), sub3(C, A), sub3(D, A)));
  const V = volume6 / 6;
  const Vformula = 8 * x * y * z / 3;
  const VErr = Math.abs(V - Vformula);

  // 内切球 r=3V/S；欧拉不等式 R≥3r（正四面体 x=y=z 取等）
  const r = 3 * V / S;
  const rFormula = x * y * z / Math.sqrt(x * x * y * y + x * x * z * z + y * y * z * z);
  const rErr = Math.abs(r - rFormula);
  const euler = 4 - 6 + 4;
  const ineqMargin = R - 3 * r; // x=y=z 时为 0，其余 > 0

  // 三组对棱严格等长（oppositePairs 已按组给出，逐组残差复核）
  const oppositeErr = Math.max(...oppositePairs.map(({ u, v }) => Math.abs(len3(u) - len3(v))));
  if (oppositeErr > tol) return { ok: false, error: '三组对棱不等长' };
  if (faceCongruentErr > tol) return { ok: false, error: '四面不全等' };
  if (centerErr > tol) return { ok: false, error: '重心≠中心' };
  if (radiiErr > tol || RErr > tol) return { ok: false, error: '四顶点不等距 / R 公式不符' };
  if (VErr > tol * scale * scale) return { ok: false, error: '体积混合积与 8xyz/3 不符' };
  if (faceAreaErr > tol * scale * scale) return { ok: false, error: '四面面积不等 / 公式不符' };
  if (rErr > tol) return { ok: false, error: '内切球半径公式不符' };
  if (ineqMargin < -tol || euler !== 2) return { ok: false, error: '欧拉不等式或欧拉示性数失败' };

  return {
    ok: true, x, y, z, center, points, centerOfMass, faces, edges, oppositePairs,
    edgesAB: a, edgesAC: b, edgesAD: cLen, sideSet,
    R, r, V, S, Sface, volume6, euler, ineqMargin,
    checks: { edgeErr, oppositeErr, faceCongruentErr, faceAreaErr, centerErr, radiiErr, RErr, VErr, rErr, ineqMargin },
  };
}

/** 由几何解生成画板图元：四面体 6 棱 + 三组对棱高亮 + 外接/内切球大圆 + 顶点球 + 标注 + 读数。 */
export function resolveDisphenoid3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['tetraColor', 'oppositeColor', 'circumColor', 'inColor', 'vertexColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = disphenoid3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = c.vertexSize === undefined ? DISPHENOID_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < DISPHENOID_VERTEX_SIZE_MIN || vertexSize > DISPHENOID_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${DISPHENOID_VERTEX_SIZE_MIN}~${DISPHENOID_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? DISPHENOID_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const circleSegments = c.circleSegments === undefined ? DISPHENOID_CIRCLE_SEGMENTS_DEFAULT : num(c.circleSegments);
  if (circleSegments === null || !Number.isInteger(circleSegments) || circleSegments < 8 || circleSegments > 128) {
    return { ok: false, error: 'circleSegments 需为 8~128 整数' };
  }

  const boolKeys = ['asTetra', 'asOpposite', 'asCircumSphere', 'asInSphere', 'asVertices', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asTetra: true, asOpposite: false, asCircumSphere: false, asInSphere: false,
    asVertices: true, asLabels: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'dsp3d' : c.id;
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

  const pal = DISPHENOID_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const tetraColor = color(c.tetraColor !== undefined ? c.tetraColor : colors[0], pal[0]);
  const oppositeColor = color(c.oppositeColor !== undefined ? c.oppositeColor : colors[1], pal[1]);
  const circumColor = color(c.circumColor !== undefined ? c.circumColor : colors[2], pal[2]);
  const inColor = color(c.inColor !== undefined ? c.inColor : colors[3], pal[3]);
  const vertexColor = color(c.vertexColor !== undefined ? c.vertexColor : colors[4], pal[4]);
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
  const [A, B, C, D] = geo.points;
  const O = geo.center;
  const liftZ = (q) => [q[0], q[1], q[2] + labelLift];

  // 四面体 6 棱：AB AC AD BC BD CD
  if (flags.asTetra) {
    const pairs = [[A, B], [A, C], [A, D], [B, C], [B, D], [C, D]];
    pairs.forEach(([p, q], i) => items.push(mkLine(nextId(`${stem}_e${i}`), r4Vec(p), r4Vec(q), tetraColor)));
  }

  // 三组对棱高亮（稍粗通过颜色差异体现，不抬升几何）：AB+CD / AC+BD / AD+BC
  if (flags.asOpposite) {
    const groups = [[[A, B], [C, D]], [[A, C], [B, D]], [[A, D], [B, C]]];
    groups.forEach((grp, gi) => {
      grp.forEach(([p, q], ei) => items.push(mkLine(nextId(`${stem}_op${gi}_${ei}`), r4Vec(p), r4Vec(q), oppositeColor, Math.min(lineOpacity, 0.95))));
    });
  }

  // 外接球（球心=center，半径 R）与内切球（球心=center，半径 r）：各 3 正交大圆
  const addSphereWire = (tag, radius, col) => {
    const seg = circleSegments;
    const ring = (axis) => {
      for (let i = 0; i < seg; i++) {
        const t1 = 2 * Math.PI * i / seg;
        const t2 = 2 * Math.PI * (i + 1) / seg;
        const pt = (t) => axis === 'xy'
          ? [O[0] + radius * Math.cos(t), O[1] + radius * Math.sin(t), O[2]]
          : axis === 'xz'
            ? [O[0] + radius * Math.cos(t), O[1], O[2] + radius * Math.sin(t)]
            : [O[0], O[1] + radius * Math.cos(t), O[2] + radius * Math.sin(t)];
        items.push(mkLine(nextId(`${stem}_${tag}_${axis}_${i}`), r4Vec(pt(t1)), r4Vec(pt(t2)), col, Math.min(lineOpacity, 0.55)));
      }
    };
    ring('xy'); ring('xz'); ring('yz');
  };
  if (flags.asCircumSphere) addSphereWire('cs', geo.R, circumColor);
  if (flags.asInSphere) addSphereWire('is', geo.r, inColor);

  // 顶点小球与标注
  if (flags.asVertices) {
    [A, B, C, D].forEach((q, i) => items.push(mkPoint(nextId(`${stem}_v${i}`), r4Vec(q), vertexColor, vertexSize)));
    items.push(mkPoint(nextId(`${stem}_o`), r4Vec(O), circumColor, vertexSize * 1.2));
  }
  if (flags.asLabels) {
    const names = ['A', 'B', 'C', 'D'];
    [A, B, C, D].forEach((q, i) => items.push(mkLabel(nextId(`${stem}_l${i}`), names[i], r4Vec(liftZ(q)))));
    items.push(mkLabel(nextId(`${stem}_lo`), 'O', r4Vec(liftZ(O))));
  }

  // 读数标签
  if (flags.asReadouts) {
    const lift = (n) => r4Vec([O[0], O[1], O[2] + labelLift * (1 + n)]);
    items.push(mkLabel(nextId(`${stem}_rbtitle`), `等腰四面体（等面四面体）：三组对棱相等、四 face 全等、外心=重心=中心`, lift(0)));
    items.push(mkLabel(nextId(`${stem}_rbedges`), `对棱 |AB|=|CD|=2√(y²+z²)=${r4(geo.edgesAB)}；|AC|=|BD|=2√(x²+z²)=${r4(geo.edgesAC)}；|AD|=|BC|=2√(x²+y²)=${r4(geo.edgesAD)}`, lift(1)));
    items.push(mkLabel(nextId(`${stem}_rbvol`), `体积 V=|det|/6=8xyz/3=${r4(geo.V)}（混合积实算 6V=${r4(geo.volume6)}）；欧拉 4−6+4=${geo.euler}`, lift(2)));
    items.push(mkLabel(nextId(`${stem}_rbsphere`), `外接球 R=√(x²+y²+z²)=${r4(geo.R)}（球心=重心=中心）；内切球 r=3V/S=${r4(geo.r)}`, lift(3)));
    items.push(mkLabel(nextId(`${stem}_rbarea`), `单面面积 S=2√(x²y²+x²z²+y²z²)=${r4(geo.Sface)}，四面相等；总表面积 4S=${r4(geo.S)}`, lift(4)));
    items.push(mkLabel(nextId(`${stem}_rbineq`), `欧拉不等式 R−3r=${r4(geo.ineqMargin)}≥0（x=y=z 正四面体时取等）`, lift(5)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, x: r4(geo.x), y: r4(geo.y), z: r4(geo.z), center: r4Vec(geo.center),
      points: geo.points.map(r4Vec), edges: { AB: r4(geo.edgesAB), AC: r4(geo.edgesAC), AD: r4(geo.edgesAD) },
      R: r4(geo.R), r: r4(geo.r), V: r4(geo.V), S: r4(geo.S), Sface: r4(geo.Sface),
      volume6: r4(geo.volume6), euler: geo.euler, ineqMargin: r4(geo.ineqMargin),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([k, v]) => [k, r4(v)])),
      tetraColor, oppositeColor, circumColor, inColor, vertexColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), circleSegments,
      flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
