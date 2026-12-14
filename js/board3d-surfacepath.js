import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体画板「长方体表面最短路径（蚂蚁爬行 / 展开图）surfacepath3d · D78」纯函数语义层。
 *
 * 与 js/board3d-{exsphere,dualpolyhedron,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（经典蚂蚁爬长方体）：给长方体尺寸 w(X)/h(Y)/d(Z) 与中心 center，
 * 取一对体对角顶点 A、B（默认 000↔111，可由 from/to 指定 0~7 角点，须互为对角），
 * 求沿**表面**从 A 到 B 的最短路径。把相邻两面沿公共棱摊平成矩形后，最短路径是
 * 展开矩形上的直线；三条对角边不共面的展开给出三个候选：
 *   U_xy（加 w+h、以 d 为高）：L=√((w+h)²+d²)，跨棱 ∥Z（前 y=0 ∩ 右 x=w）；
 *   U_xz（加 w+d、以 h 为高）：L=√((w+d)²+h²)，跨棱 ∥Y（底 z=0 ∩ 右 x=w）；
 *   U_yz（加 h+d、以 w 为高）：L=√((h+d)²+w²)，跨棱 ∥X（底 z=0 ∩ 后 y=h）。
 * 最短路径 = 三候选之最小（展开直线在折点 F 处跨公共棱，F 为折返点）。
 *
 * 关键等距不变量（原子校验核心）：折叠是刚性旋转，A→F 完全落在面1、F→B 完全落在面2，
 * 故 3D 折线长 |A−F|+|F−B| 恰等于展开直线长 L；且 L²=(p+q)²+s² 勾股恒成立。
 * 任一候不满足、最短者非三者最小、脏输入——整条原子拒绝、零副作用。
 *
 * 与既有命令区别：sectioncuboid3d 只画截面；solidmetrics3d 只验体积/双球；
 * measure3d 只量直线距离（穿内部）。surfacepath3d 专补「表面路径 / 展开图最短 / 蚂蚁爬行」考点。
 * 2D 的表面展开图（例40）在本 3D 分支不认识。
 */

/** 参数边界与默认 */
export const SP3D_LENGTH_MIN = 0.2;
export const SP3D_LENGTH_MAX = 20;
export const SP3D_LENGTH_DEFAULT = 2;
export const SP3D_VERTEX_SIZE_MIN = 0.01;
export const SP3D_VERTEX_SIZE_MAX = 1;
export const SP3D_VERTEX_SIZE_DEFAULT = 0.08;
/** 退化/校验容差 */
export const SP3D_DEGENERATE_EPS = 1e-9;
export const SP3D_CHECK_EPS = 1e-7;
export const SP3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
export const SP3D_DEFAULT_FROM = 0;
export const SP3D_DEFAULT_TO = 7;
export const SP3D_CORNER_MIN = 0;
export const SP3D_CORNER_MAX = 7;

/** 展开族显示名 */
export const SP3D_UNFOLD_NAMES = Object.freeze({
  xy: '展开前+右（加 w+h，跨 ∥Z 棱）',
  xz: '展开底+右（加 w+d，跨 ∥Y 棱）',
  yz: '展开底+后（加 h+d，跨 ∥X 棱）',
});
/** 配色：长方体棱 / 最短路径 / 候选路径 / 折点 / 顶点 / 标签 */
export const SP3D_COLORS = Object.freeze(['#94a3b8', '#e11d48', '#f59e0b', '#7c3aed', '#222222']);
const DEFAULT_VERTEX_COLOR = '#222222';
const DEFAULT_LABEL_COLOR = '#222222';
const LABEL_LIFT = 0.25;

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.sqrt(dot3(a, a));
const dist3 = (a, b) => len3(sub3(a, b));
const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const bits = (i) => [i & 1 ? 1 : 0, i & 2 ? 1 : 0, i & 4 ? 1 : 0];

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseSP3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 角点索引 → 世界坐标；bit0/1/2 分别控制 X/Y/Z 正负半轴 */
export function cornerPoint(index, center, w, h, d) {
  const b = bits(index);
  return [
    center[0] + (b[0] ? w / 2 : -w / 2),
    center[1] + (b[1] ? h / 2 : -h / 2),
    center[2] + (b[2] ? d / 2 : -d / 2),
  ];
}

/** 两角点是否互为体对角（Hamming 距离 = 3） */
export function isBodyDiagonal(i, j) {
  return ((i ^ j) & 1) === 1 && ((i ^ j) & 2) === 2 && ((i ^ j) & 4) === 4;
}

/**
 * 纯几何解：长方体表面对角顶点最短路径。
 * 返回 { ok, center, w,h,d, from,to, A,B, sign, candidates[3], best, bodyDiagonal, checks }。
 */
export function surfacePath3DGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const dimRaw = [c.w, c.h, c.d].map((v, i) => {
    const n = v === undefined ? SP3D_LENGTH_DEFAULT : num(v);
    return n;
  });
  for (let k = 0; k < 3; k++) {
    const n = dimRaw[k];
    if (n === null || n < SP3D_LENGTH_MIN || n > SP3D_LENGTH_MAX) {
      return { ok: false, error: `w/h/d 需为 ${SP3D_LENGTH_MIN}~${SP3D_LENGTH_MAX}` };
    }
  }
  const [w, h, d] = dimRaw;

  const center = parseSP3Point(c.center === undefined ? SP3D_DEFAULT_CENTER : c.center);
  if (!center) return { ok: false, error: 'center 非法' };

  const fromRaw = c.from === undefined ? SP3D_DEFAULT_FROM : num(c.from);
  const toRaw = c.to === undefined ? SP3D_DEFAULT_TO : num(c.to);
  if (fromRaw === null || toRaw === null || !Number.isInteger(fromRaw) || !Number.isInteger(toRaw)
      || fromRaw < SP3D_CORNER_MIN || fromRaw > SP3D_CORNER_MAX
      || toRaw < SP3D_CORNER_MIN || toRaw > SP3D_CORNER_MAX) {
    return { ok: false, error: 'from/to 需为 0~7 的整数角点' };
  }
  const from = fromRaw;
  const to = toRaw;
  if (from === to) return { ok: false, error: '起点与终点不能为同一顶点' };
  if (!isBodyDiagonal(from, to)) return { ok: false, error: '起终点须为体对角顶点（三相异坐标）' };

  const A = cornerPoint(from, center, w, h, d);
  const B = cornerPoint(to, center, w, h, d);
  // 局部坐标：把 A 映到原点，并按 sign 反射使 B 落在 (w,h,d)
  const sign = [
    (B[0] - A[0]) >= 0 ? 1 : -1,
    (B[1] - A[1]) >= 0 ? 1 : -1,
    (B[2] - A[2]) >= 0 ? 1 : -1,
  ];
  const localToWorld = (p) => add3(A, [p[0] * sign[0], p[1] * sign[1], p[2] * sign[2]]);

  const dims = [w, h, d];
  // 每个展开：addA/addB 为相加的两轴索引（在局部系中），solo 为跨棱平行的轴索引
  // 折点（局部系）：相加第一轴取满、第二轴取 0，solo 轴 = solo_dim · first/(first+second)
  const specs = [
    { key: 'xy', first: 0, second: 1, solo: 2 }, // 加 w+h, 高 d, 跨 ∥Z 棱
    { key: 'xz', first: 0, second: 2, solo: 1 }, // 加 w+d, 高 h, 跨 ∥Y 棱
    { key: 'yz', first: 1, second: 2, solo: 0 }, // 加 h+d, 高 w, 跨 ∥X 棱
  ];

  const candidates = [];
  let segCheckMax = 0;
  let pythCheckMax = 0;
  let foldBoundOk = true;

  for (const s of specs) {
    const first = dims[s.first];
    const second = dims[s.second];
    const solo = dims[s.solo];
    const sum = first + second;
    const length = Math.sqrt(sum * sum + solo * solo);
    if (!(length > SP3D_DEGENERATE_EPS)) return { ok: false, error: '展开长度退化' };

    // 局部折点：相加两轴分别取 (first, 0)，solo 轴按比例 solo·first/sum
    const foldLocal = [0, 0, 0];
    foldLocal[s.first] = first;
    foldLocal[s.second] = 0;
    foldLocal[s.solo] = solo * first / sum;
    const fold = localToWorld(foldLocal);

    // 关键不变量：|A−F| + |F−B| == 展开直线长（折叠为刚性旋转，两段各落一面）
    const seg1 = dist3(A, fold);
    const seg2 = dist3(fold, B);
    const segCheck = Math.abs(seg1 + seg2 - length);
    const pythCheck = Math.abs(length * length - (sum * sum + solo * solo));

    // 折点须落在公共棱上：相加两轴恰为边界（A/B 的局部坐标 0 或满），solo 轴在盒内
    const foldLocalSolo = foldLocal[s.solo];
    if (!(foldLocalSolo >= -SP3D_CHECK_EPS && foldLocalSolo <= solo + SP3D_CHECK_EPS)) foldBoundOk = false;
    if (Math.abs(foldLocal[s.first] - first) > SP3D_CHECK_EPS) foldBoundOk = false;
    if (Math.abs(foldLocal[s.second]) > SP3D_CHECK_EPS) foldBoundOk = false;

    segCheckMax = Math.max(segCheckMax, segCheck);
    pythCheckMax = Math.max(pythCheckMax, pythCheck);

    candidates.push({
      key: s.key,
      name: SP3D_UNFOLD_NAMES[s.key],
      added: [s.first, s.second],
      solo: s.solo,
      rect: [r4(sum), r4(solo)],
      length,
      fold,
      foldLocal: r4Vec(foldLocal),
      segmentLengths: [r4(seg1), r4(seg2)],
      segCheck,
    });
  }

  const scale = Math.max(1, w, h, d, ...A.map(Math.abs), ...B.map(Math.abs));
  const tol = scale * 1e-6;
  if (!foldBoundOk) return { ok: false, error: '折点未落在公共棱上' };
  if (segCheckMax > tol || pythCheckMax > tol) return { ok: false, error: '展开直线与表面折线长度不一致（等距校验失败）' };

  let best = candidates[0];
  for (const cd of candidates) if (cd.length < best.length - 1e-12) best = cd;
  const shortest = best.length;
  const minCheck = Math.abs(shortest - Math.min(...candidates.map((cd) => cd.length)));
  if (minCheck > SP3D_CHECK_EPS) return { ok: false, error: '最短路径非三候选之最小' };

  // 体对角线（穿内部，仅作对照）：表面最短路必 > 体对角线
  const bodyDiagonal = Math.sqrt(w * w + h * h + d * d);
  if (!(shortest >= bodyDiagonal - 1e-9)) return { ok: false, error: '表面最短路不应小于体对角线' };

  return {
    ok: true,
    center, w, h, d, from, to, A, B, sign,
    candidates, best, shortest, bodyDiagonal,
    checks: { segCheckMax, pythCheckMax, minCheck, foldBoundOk },
  };
}

/**
 * 由几何解生成画板图元：长方体 12 棱 + 8 顶点球 + A/B 高亮 + 最短折线
 * + 折点球 + 可选三候选折线 + 读数标签。
 */
export function resolveSurfacePath3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['boxColor', 'pathColor', 'candidateColor', 'foldColor', 'vertexColor', 'labelColor'];
  for (const k of colorFields) {
    if (c[k] !== undefined && !(typeof c[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }

  const vSize = c.vertexSize === undefined ? SP3D_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vSize === null || vSize < SP3D_VERTEX_SIZE_MIN || vSize > SP3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${SP3D_VERTEX_SIZE_MIN}~${SP3D_VERTEX_SIZE_MAX}` };
  }

  const boolFields = ['asBox', 'asVertices', 'asEndpoints', 'asPath', 'asCandidates', 'asFold', 'asReadouts'];
  const boolDefaults = {
    asBox: true, asVertices: false, asEndpoints: true, asPath: true,
    asCandidates: false, asFold: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolFields) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const pal = SP3D_COLORS;
  let colors = pal.slice();
  if (Array.isArray(c.colors)) {
    if (c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const boxColor = color(c.boxColor !== undefined ? c.boxColor : colors[0], pal[0]);
  const pathColor = color(c.pathColor !== undefined ? c.pathColor : colors[1], pal[1]);
  const candidateColor = color(c.candidateColor !== undefined ? c.candidateColor : colors[2], pal[2]);
  const foldColor = color(c.foldColor !== undefined ? c.foldColor : colors[3], pal[3]);
  const vertexColor = color(c.vertexColor !== undefined ? c.vertexColor : colors[4], pal[4]);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

  const geo = surfacePath3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const prefix = c.id === undefined ? 'sp3d' : c.id;
  if (!isId(prefix)) return { ok: false, error: 'id 非法' };
  const stem = prefix.slice(0, 48);
  const used = new Set(
    (state && Array.isArray(state.objects) ? state.objects : [])
      .map((o) => o && o.id).filter(Boolean)
  );
  const nextIdRaw = (want) => {
    if (!used.has(want)) { used.add(want); return want; }
    let k = 2;
    let cand = `${want.slice(0, 56)}_${k}`.slice(0, 64);
    while (used.has(cand)) { cand = `${want.slice(0, 56)}_${++k}`.slice(0, 64); }
    used.add(cand);
    return cand;
  };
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
  const V8 = Array.from({ length: 8 }, (_, i) => cornerPoint(i, geo.center, geo.w, geo.h, geo.d));
  // 长方体 12 条棱（bit 相差 1 的两角点）
  const EDGES = [];
  for (let i = 0; i < 8; i++) {
    for (let j = i + 1; j < 8; j++) {
      const diff = (i ^ j);
      if (diff === 1 || diff === 2 || diff === 4) EDGES.push([i, j]);
    }
  }
  if (flags.asBox) {
    EDGES.forEach(([i, j], k) => items.push(mkLine(nextIdRaw(`${stem}_e${k}`), r4Vec(V8[i]), r4Vec(V8[j]), boxColor)));
  }
  if (flags.asVertices) {
    V8.forEach((q, i) => items.push(mkPoint(nextIdRaw(`${stem}_v${i}`), r4Vec(q), vertexColor, vSize)));
  }
  if (flags.asEndpoints) {
    items.push(mkPoint(nextIdRaw(`${stem}_a`), r4Vec(geo.A), pathColor, vSize * 1.4));
    items.push(mkPoint(nextIdRaw(`${stem}_b`), r4Vec(geo.B), pathColor, vSize * 1.4));
  }
  if (flags.asCandidates) {
    geo.candidates.forEach((cd, k) => {
      if (cd.key === geo.best.key) return;
      items.push(mkLine(nextIdRaw(`${stem}_ca${k}`), r4Vec(geo.A), r4Vec(cd.fold), candidateColor, Math.min(lineOpacity, 0.5)));
      items.push(mkLine(nextIdRaw(`${stem}_cb${k}`), r4Vec(cd.fold), r4Vec(geo.B), candidateColor, Math.min(lineOpacity, 0.5)));
    });
  }
  if (flags.asPath) {
    items.push(mkLine(nextIdRaw(`${stem}_p1`), r4Vec(geo.A), r4Vec(geo.best.fold), pathColor));
    items.push(mkLine(nextIdRaw(`${stem}_p2`), r4Vec(geo.best.fold), r4Vec(geo.B), pathColor));
  }
  if (flags.asFold) {
    items.push(mkPoint(nextIdRaw(`${stem}_f`), r4Vec(geo.best.fold), foldColor, vSize * 1.6));
  }
  if (flags.asReadouts) {
    const lift = (q) => r4Vec(add3(q, [0, LABEL_LIFT, 0]));
    const anchor = r4Vec(geo.A);
    items.push(mkLabel(nextIdRaw(`${stem}_lbtitle`), `表面最短路（蚂蚁爬行）：w=${r4(geo.w)} h=${r4(geo.h)} d=${r4(geo.d)}`, lift(anchor)));
    items.push(mkLabel(nextIdRaw(`${stem}_lbxy`), `${SP3D_UNFOLD_NAMES.xy}：L=${r4(geo.candidates[0].length)}`, lift(add3(anchor, [0, LABEL_LIFT, 0]))));
    items.push(mkLabel(nextIdRaw(`${stem}_lbxz`), `${SP3D_UNFOLD_NAMES.xz}：L=${r4(geo.candidates[1].length)}`, lift(add3(anchor, [0, 2 * LABEL_LIFT, 0]))));
    items.push(mkLabel(nextIdRaw(`${stem}_lbyz`), `${SP3D_UNFOLD_NAMES.yz}：L=${r4(geo.candidates[2].length)}`, lift(add3(anchor, [0, 3 * LABEL_LIFT, 0]))));
    items.push(mkLabel(nextIdRaw(`${stem}_lbbest`), `最短=${r4(geo.shortest)}（${geo.best.key}），√((p+q)²+s²)=折线 |A−F|+|F−B|`, lift(add3(anchor, [0, 4 * LABEL_LIFT, 0]))));
    items.push(mkLabel(nextIdRaw(`${stem}_lbdiag`), `体对角线 √(w²+h²+d²)=${r4(geo.bodyDiagonal)}（穿内部，仅对照）`, lift(add3(anchor, [0, 5 * LABEL_LIFT, 0]))));
  }

  const cds = geo.candidates;
  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(geo.center), w: r4(geo.w), h: r4(geo.h), d: r4(geo.d),
      from: geo.from, to: geo.to, A: r4Vec(geo.A), B: r4Vec(geo.B),
      candidates: cds.map((cd) => ({
        key: cd.key, name: cd.name, rect: cd.rect, length: r4(cd.length),
        fold: r4Vec(cd.fold), foldLocal: cd.foldLocal,
        segmentLengths: cd.segmentLengths, segCheck: r4(cd.segCheck),
      })),
      best: { key: geo.best.key, name: geo.best.name, length: r4(geo.best.length), fold: r4Vec(geo.best.fold) },
      shortest: r4(geo.shortest), bodyDiagonal: r4(geo.bodyDiagonal),
      segCheckMax: r4(geo.checks.segCheckMax), pythCheckMax: r4(geo.checks.pythCheckMax),
      minCheck: r4(geo.checks.minCheck), foldBoundOk: geo.checks.foldBoundOk,
      boxColor, pathColor, candidateColor, foldColor, vertexColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vSize), ...flags,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
