import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体画板「圆柱侧面展开 / 蚂蚁绕圆柱最短路径（测地线）cylunfold3d · D79」纯函数语义层。
 *
 * 与 js/board3d-{surfacepath,helix,cylinder,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（经典蚂蚁绕圆柱）：给正圆柱（中心 center、轴 axis、半径 r、高 h），
 * 侧面上两点 A(方位角 fromAngle°、高度比例 fromH)、B(toAngle°、toH)，把侧面沿一条母线
 * 摊平为宽 C=2πr、高 h 的矩形；展开平面上 A=(r·θ_A, h·fromH)，
 * B_k=(r·(θ_A+Δθ_base+2πk), h·toH)，k∈[-windMax, windMax] 为绕行圈数，
 * Δθ_base = 规一到 (-π, π] 的角差。最短测地线 = 展开直线，长度
 *   L_k = √((r·Δθ_k)² + Δh²)，Δθ_k = Δθ_base + 2πk，Δh=(toH−fromH)·h，
 * 最短 = 所有 k 候选之最小。展开直线映射回柱面是螺旋线（恒定爬升）。
 *
 * 关键等距不变量（原子校验核心）：展开是刚性等距，柱面螺旋弧长
 *   ∫√(r²Δθ²+Δh²) dt = √(r²Δθ²+Δh²) = L（恒定速率），
 * 故细分折线和 ≈ L（离散弦和略小、相对误差 O((Δθ/N)²)，N 足够大即 ⟨ARC_REL）。
 * 任一候勾股失败、弧长失配、最短者非最小、端点不在柱面、脏输入——整条原子拒绝、零副作用。
 *
 * 与既有命令区别：helix3d 只按参数方程画普通螺旋、不算展开与最短；
 * cylinder3d 只画柱体线框；surfacepath3d 是长方体**多面平面**展开（非柱面、非缠绕）；
 * greatcircle3d 是球面大圆；measure3d 量的是穿内部直线。
 * cylunfold3d 专补「圆柱侧面展开 / 蚂蚁绕柱最短 / 测地线 / 缠绕圈数」考点。
 * 2D 的表面展开图（例40）在本 3D 分支不认识。
 */

/** 参数边界与默认 */
export const CYL3D_RADIUS_MIN = 0.2;
export const CYL3D_RADIUS_MAX = 20;
export const CYL3D_RADIUS_DEFAULT = 1;
export const CYL3D_HEIGHT_MIN = 0.2;
export const CYL3D_HEIGHT_MAX = 20;
export const CYL3D_HEIGHT_DEFAULT = 2;
export const CYL3D_ANGLE_MIN = 0;
export const CYL3D_ANGLE_MAX = 360;
export const CYL3D_FROM_ANGLE_DEFAULT = 0;
export const CYL3D_TO_ANGLE_DEFAULT = 180;
export const CYL3D_FROM_H_DEFAULT = 0;
export const CYL3D_TO_H_DEFAULT = 1;
export const CYL3D_WIND_DEFAULT = 2;
export const CYL3D_WIND_MIN = 0;
export const CYL3D_WIND_MAX = 8;
export const CYL3D_CIRCLE_SEGMENTS_MIN = 6;
export const CYL3D_CIRCLE_SEGMENTS_MAX = 64;
export const CYL3D_CIRCLE_SEGMENTS_DEFAULT = 16;
export const CYL3D_MERIDIANS_MIN = 3;
export const CYL3D_MERIDIANS_MAX = 24;
export const CYL3D_MERIDIANS_DEFAULT = 6;
export const CYL3D_GEO_SEGMENTS_MIN = 8;
export const CYL3D_GEO_SEGMENTS_MAX = 256;
export const CYL3D_GEO_SEGMENTS_DEFAULT = 64;
export const CYL3D_VERTEX_SIZE_MIN = 0.01;
export const CYL3D_VERTEX_SIZE_MAX = 1;
export const CYL3D_VERTEX_SIZE_DEFAULT = 0.08;
/** 退化/校验容差 */
export const CYL3D_DEGENERATE_EPS = 1e-9;
export const CYL3D_CHECK_EPS = 1e-7;
/** 离散弦和 vs 解析弧长的相对容差（O((Δθ/N)²)，默认 N=64 时最坏候选也 ⟨ 该值） */
export const CYL3D_ARC_REL = 5e-3;
export const CYL3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
export const CYL3D_AXES = Object.freeze(['x', 'y', 'z']);
export const CYL3D_DEFAULT_AXIS = 'z';

/** 配色：柱体线框 / 测地线与展开对角线 / 展开矩形 / 端点球 / 顶点 */
export const CYL3D_COLORS = Object.freeze(['#94a3b8', '#e11d48', '#f59e0b', '#7c3aed', '#222222']);
const DEFAULT_VERTEX_COLOR = '#222222';
const DEFAULT_LABEL_COLOR = '#222222';
const LABEL_LIFT = 0.25;
const UNFOLD_GAP = 1.5;

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len3 = (a) => Math.sqrt(dot3(a, a));
const dist3 = (a, b) => len3(sub3(a, b));
const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseCyl3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 轴 → 正交标架 {n, e1, e2}，e1/e2 张成垂直轴的平面（单位正交） */
export function cyl3dFrame(axis) {
  if (axis === 'x') return { n: [1, 0, 0], e1: [0, 1, 0], e2: [0, 0, 1] };
  if (axis === 'y') return { n: [0, 1, 0], e1: [1, 0, 0], e2: [0, 0, 1] };
  return { n: [0, 0, 1], e1: [1, 0, 0], e2: [0, 1, 0] };
}

/** 柱面点：center + n·((t−0.5)·h) + r·(cosθ·e1 + sinθ·e2) */
function cylinderPoint(frame, center, r, h, t, thetaRad) {
  const axial = (t - 0.5) * h;
  const radial = add3(mul3(frame.e1, r * Math.cos(thetaRad)), mul3(frame.e2, r * Math.sin(thetaRad)));
  return add3(center, add3(mul3(frame.n, axial), radial));
}

/**
 * 纯几何解：圆柱侧面展开最短路径。
 * 返回 { ok, center, axis, radius, height, circumference, fromAngle, toAngle, fromH, toH,
 *        theta0, dThetaBase, candidates[], best, shortest, A, B, chord3D,
 *        checks }。
 */
export function cylUnfold3DGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const radius = c.radius === undefined ? CYL3D_RADIUS_DEFAULT : num(c.radius);
  if (radius === null || radius < CYL3D_RADIUS_MIN || radius > CYL3D_RADIUS_MAX) {
    return { ok: false, error: `radius 需为 ${CYL3D_RADIUS_MIN}~${CYL3D_RADIUS_MAX}` };
  }
  const height = c.height === undefined ? CYL3D_HEIGHT_DEFAULT : num(c.height);
  if (height === null || height < CYL3D_HEIGHT_MIN || height > CYL3D_HEIGHT_MAX) {
    return { ok: false, error: `height 需为 ${CYL3D_HEIGHT_MIN}~${CYL3D_HEIGHT_MAX}` };
  }
  const center = parseCyl3Point(c.center === undefined ? CYL3D_DEFAULT_CENTER : c.center);
  if (!center) return { ok: false, error: 'center 非法' };
  const axis = c.axis === undefined ? CYL3D_DEFAULT_AXIS : c.axis;
  if (!CYL3D_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const fromAngle = c.fromAngle === undefined ? CYL3D_FROM_ANGLE_DEFAULT : num(c.fromAngle);
  const toAngle = c.toAngle === undefined ? CYL3D_TO_ANGLE_DEFAULT : num(c.toAngle);
  if (fromAngle === null || toAngle === null
      || fromAngle < CYL3D_ANGLE_MIN || fromAngle > CYL3D_ANGLE_MAX
      || toAngle < CYL3D_ANGLE_MIN || toAngle > CYL3D_ANGLE_MAX) {
    return { ok: false, error: `fromAngle/toAngle 需为 ${CYL3D_ANGLE_MIN}~${CYL3D_ANGLE_MAX}` };
  }
  const fromH = c.fromH === undefined ? CYL3D_FROM_H_DEFAULT : num(c.fromH);
  const toH = c.toH === undefined ? CYL3D_TO_H_DEFAULT : num(c.toH);
  if (fromH === null || toH === null || fromH < 0 || fromH > 1 || toH < 0 || toH > 1) {
    return { ok: false, error: 'fromH/toH 需为 0~1' };
  }

  const wind = c.wind === undefined ? CYL3D_WIND_DEFAULT : num(c.wind);
  if (wind === null || !Number.isInteger(wind) || wind < CYL3D_WIND_MIN || wind > CYL3D_WIND_MAX) {
    return { ok: false, error: `wind 需为 ${CYL3D_WIND_MIN}~${CYL3D_WIND_MAX} 的整数` };
  }

  const frame = cyl3dFrame(axis);
  const circumference = 2 * Math.PI * radius;
  const theta0 = fromAngle * Math.PI / 180;
  const thetaTo = toAngle * Math.PI / 180;
  // 角差规一到 (-π, π]，使 k=0 取最短角差
  const rawDelta = thetaTo - theta0;
  const dThetaBase = ((rawDelta + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  const dH = (toH - fromH) * height;

  const A = cylinderPoint(frame, center, radius, height, fromH, theta0);
  const B = cylinderPoint(frame, center, radius, height, toH, thetaTo);
  const chord3D = dist3(A, B);

  const candidates = [];
  let pythCheckMax = 0;
  const scale = Math.max(1, radius, height, ...center.map(Math.abs));
  for (let k = -wind; k <= wind; k++) {
    const dTheta = dThetaBase + 2 * Math.PI * k;
    const horiz = radius * dTheta;
    const length = Math.sqrt(horiz * horiz + dH * dH);
    if (!(length > CYL3D_DEGENERATE_EPS)) return { ok: false, error: '展开长度退化' };
    const pythCheck = Math.abs(length * length - (horiz * horiz + dH * dH));
    pythCheckMax = Math.max(pythCheckMax, pythCheck);
    candidates.push({
      k, dTheta, horiz, length,
      unwrapU: r4(radius * dTheta),
    });
  }

  // 最短候选；平局取 |k| 小者、再取 k≥0 优先（确定性）
  let best = candidates[0];
  for (const cd of candidates) {
    if (cd.length < best.length - 1e-12
        || (Math.abs(cd.length - best.length) <= 1e-12
            && (Math.abs(cd.k) < Math.abs(best.k) || (Math.abs(cd.k) === Math.abs(best.k) && cd.k > best.k)))) {
      best = cd;
    }
  }
  const shortest = best.length;
  const minCheck = Math.abs(shortest - Math.min(...candidates.map((cd) => cd.length)));
  if (minCheck > CYL3D_CHECK_EPS) return { ok: false, error: '最短路径非候选之最小' };
  if (pythCheckMax > scale * scale * 1e-9) return { ok: false, error: '展开勾股校验失败' };

  // 端点必须在柱面：到轴径向距离恒 r
  const radialOf = (p) => {
    const rel = sub3(p, center);
    const axial = dot3(rel, frame.n);
    return len3(sub3(rel, mul3(frame.n, axial)));
  };
  const radialCheck = Math.max(Math.abs(radialOf(A) - radius), Math.abs(radialOf(B) - radius));
  if (radialCheck > scale * 1e-9) return { ok: false, error: '端点不在圆柱面上' };

  // 表面最短路 ≥ 穿内部直线距离
  if (!(shortest >= chord3D - 1e-9)) return { ok: false, error: '侧面最短路不应小于穿内部弦长' };

  return {
    ok: true,
    center, axis, radius, height, circumference,
    fromAngle, toAngle, fromH, toH,
    theta0, thetaTo, dThetaBase, dH,
    candidates, best, shortest, A, B, chord3D, frame,
    checks: { pythCheckMax, minCheck, radialCheck },
  };
}

/** 测地线细分采样点（用于折线图和离散弧长校验） */
function helixSamples(geo, best, segments) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const s = i / segments;
    const t = geo.fromH + (geo.toH - geo.fromH) * s;
    const theta = geo.theta0 + best.dTheta * s;
    pts.push(cylinderPoint(geo.frame, geo.center, geo.radius, geo.height, t, theta));
  }
  return pts;
}

/**
 * 由几何解生成画板图元：圆柱线框 + 最短螺旋测地线 + 展开矩形示意 + 端点球 + 读数。
 */
export function resolveCylunfold3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['cylColor', 'pathColor', 'unfoldColor', 'endpointColor', 'vertexColor', 'labelColor'];
  for (const k of colorFields) {
    if (c[k] !== undefined && !(typeof c[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }

  const vSize = c.vertexSize === undefined ? CYL3D_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vSize === null || vSize < CYL3D_VERTEX_SIZE_MIN || vSize > CYL3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${CYL3D_VERTEX_SIZE_MIN}~${CYL3D_VERTEX_SIZE_MAX}` };
  }
  const intField = (name, def, lo, hi) => {
    const n = c[name] === undefined ? def : num(c[name]);
    if (n === null || !Number.isInteger(n) || n < lo || n > hi) return null;
    return n;
  };
  const circleSegments = intField('circleSegments', CYL3D_CIRCLE_SEGMENTS_DEFAULT, CYL3D_CIRCLE_SEGMENTS_MIN, CYL3D_CIRCLE_SEGMENTS_MAX);
  const meridians = intField('meridians', CYL3D_MERIDIANS_DEFAULT, CYL3D_MERIDIANS_MIN, CYL3D_MERIDIANS_MAX);
  const geoSegments = intField('geoSegments', CYL3D_GEO_SEGMENTS_DEFAULT, CYL3D_GEO_SEGMENTS_MIN, CYL3D_GEO_SEGMENTS_MAX);
  if (circleSegments === null || meridians === null || geoSegments === null) {
    return { ok: false, error: 'circleSegments/meridians/geoSegments 越界或非整数' };
  }

  const boolFields = ['asCylinder', 'asGeodesic', 'asUnfold', 'asEndpoints', 'asVertices', 'asReadouts'];
  const boolDefaults = {
    asCylinder: true, asGeodesic: true, asUnfold: true, asEndpoints: true,
    asVertices: false, asReadouts: true,
  };
  const flags = {};
  for (const f of boolFields) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const pal = CYL3D_COLORS;
  let colors = pal.slice();
  if (Array.isArray(c.colors)) {
    if (c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const cylColor = color(c.cylColor !== undefined ? c.cylColor : colors[0], pal[0]);
  const pathColor = color(c.pathColor !== undefined ? c.pathColor : colors[1], pal[1]);
  const unfoldColor = color(c.unfoldColor !== undefined ? c.unfoldColor : colors[2], pal[2]);
  const endpointColor = color(c.endpointColor !== undefined ? c.endpointColor : colors[3], pal[3]);
  const vertexColor = color(c.vertexColor !== undefined ? c.vertexColor : colors[4], pal[4]);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

  const geo = cylUnfold3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const prefix = c.id === undefined ? 'cu3d' : c.id;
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
  const frame = geo.frame;

  // 圆柱线框：底圈 / 顶圈 / 母线
  const circleAt = (t) => Array.from({ length: circleSegments }, (_, i) =>
    cylinderPoint(frame, geo.center, geo.radius, geo.height, t, (i / circleSegments) * 2 * Math.PI));
  const bottom = circleAt(0);
  const top = circleAt(1);
  if (flags.asCylinder) {
    for (let i = 0; i < circleSegments; i++) {
      items.push(mkLine(nextIdRaw(`${stem}_b${i}`), r4Vec(bottom[i]), r4Vec(bottom[(i + 1) % circleSegments]), cylColor));
      items.push(mkLine(nextIdRaw(`${stem}_t${i}`), r4Vec(top[i]), r4Vec(top[(i + 1) % circleSegments]), cylColor));
    }
    for (let m = 0; m < meridians; m++) {
      const theta = (m / meridians) * 2 * Math.PI;
      items.push(mkLine(
        nextIdRaw(`${stem}_m${m}`),
        r4Vec(cylinderPoint(frame, geo.center, geo.radius, geo.height, 0, theta)),
        r4Vec(cylinderPoint(frame, geo.center, geo.radius, geo.height, 1, theta)),
        cylColor, Math.min(lineOpacity, 0.7),
      ));
    }
  }

  // 最短螺旋测地线 + 离散弧长校验
  const helix = helixSamples(geo, geo.best, geoSegments);
  let arcSum = 0;
  for (let i = 1; i < helix.length; i++) arcSum += dist3(helix[i], helix[i - 1]);
  const arcErr = Math.abs(arcSum - geo.shortest);
  const arcTol = Math.max(1, geo.shortest) * CYL3D_ARC_REL;
  if (arcErr > arcTol) return { ok: false, error: '螺旋弧长与展开直线长不一致（等距校验失败）' };
  if (flags.asGeodesic) {
    for (let i = 1; i < helix.length; i++) {
      items.push(mkLine(nextIdRaw(`${stem}_g${i - 1}`), r4Vec(helix[i - 1]), r4Vec(helix[i]), pathColor));
    }
  }

  // 展开矩形示意：以 e1 方向平移 UNFOLD_GAP·r 处，宽 C=2πr、高 h，展开平面由 e1/n 张成
  const expOrigin = add3(geo.center, mul3(frame.e1, geo.radius + UNFOLD_GAP));
  const expCorner = (uFrac, vFrac) => add3(expOrigin, add3(mul3(frame.e1, geo.circumference * uFrac), mul3(frame.n, geo.height * vFrac)));
  const E00 = expCorner(0, 0), E10 = expCorner(1, 0), E11 = expCorner(1, 1), E01 = expCorner(0, 1);
  const uA = (((geo.theta0 / (2 * Math.PI)) % 1) + 1) % 1;
  const uB = ((((geo.theta0 + geo.best.dTheta) / (2 * Math.PI)) % 1) + 1) % 1;
  const Aexp = expCorner(uA, geo.fromH);
  const Bexp = expCorner(uB, geo.toH);
  if (flags.asUnfold) {
    items.push(mkLine(nextIdRaw(`${stem}_u0`), r4Vec(E00), r4Vec(E10), unfoldColor, Math.min(lineOpacity, 0.8)));
    items.push(mkLine(nextIdRaw(`${stem}_u1`), r4Vec(E10), r4Vec(E11), unfoldColor, Math.min(lineOpacity, 0.8)));
    items.push(mkLine(nextIdRaw(`${stem}_u2`), r4Vec(E11), r4Vec(E01), unfoldColor, Math.min(lineOpacity, 0.8)));
    items.push(mkLine(nextIdRaw(`${stem}_u3`), r4Vec(E01), r4Vec(E00), unfoldColor, Math.min(lineOpacity, 0.8)));
    items.push(mkLine(nextIdRaw(`${stem}_ud`), r4Vec(Aexp), r4Vec(Bexp), pathColor));
    items.push(mkPoint(nextIdRaw(`${stem}_ua`), r4Vec(Aexp), endpointColor, vSize * 1.3));
    items.push(mkPoint(nextIdRaw(`${stem}_ub`), r4Vec(Bexp), endpointColor, vSize * 1.3));
  }

  // 端点球
  if (flags.asEndpoints) {
    items.push(mkPoint(nextIdRaw(`${stem}_a`), r4Vec(geo.A), endpointColor, vSize * 1.4));
    items.push(mkPoint(nextIdRaw(`${stem}_b`), r4Vec(geo.B), endpointColor, vSize * 1.4));
  }
  // 柱体上下圈顶点球（可选）
  if (flags.asVertices) {
    bottom.forEach((q, i) => items.push(mkPoint(nextIdRaw(`${stem}_vb${i}`), r4Vec(q), vertexColor, vSize)));
    top.forEach((q, i) => items.push(mkPoint(nextIdRaw(`${stem}_vt${i}`), r4Vec(q), vertexColor, vSize)));
  }
  // 读数标签
  if (flags.asReadouts) {
    const anchor = r4Vec(add3(geo.A, mul3(frame.n, LABEL_LIFT)));
    const liftN = (mult) => r4Vec(add3(geo.A, mul3(frame.n, LABEL_LIFT * mult)));
    items.push(mkLabel(nextIdRaw(`${stem}_lbtitle`), `圆柱侧面展开（蚂蚁绕柱）：r=${r4(geo.radius)} h=${r4(geo.height)} 周长 2πr=${r4(geo.circumference)}`, anchor));
    geo.candidates.forEach((cd, i) => {
      items.push(mkLabel(nextIdRaw(`${stem}_lbc${i}`), `绕 k=${cd.k}：展开宽 r·Δθ=${r4(cd.unwrapU)}，L=√((rΔθ)²+Δh²)=${r4(cd.length)}`, liftN(i + 1)));
    });
    items.push(mkLabel(nextIdRaw(`${stem}_lbbest`), `最短=${r4(geo.shortest)}（k=${geo.best.k}）；展开直线=柱面螺旋弧长，残差=${r4(arcErr)}≈0`, liftN(geo.candidates.length + 1)));
    items.push(mkLabel(nextIdRaw(`${stem}_lbchord`), `穿内部弦长 |AB|=${r4(geo.chord3D)}（≤侧面最短路，仅对照）`, liftN(geo.candidates.length + 2)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(geo.center), axis: geo.axis,
      radius: r4(geo.radius), height: r4(geo.height), circumference: r4(geo.circumference),
      fromAngle: r4(geo.fromAngle), toAngle: r4(geo.toAngle), fromH: r4(geo.fromH), toH: r4(geo.toH),
      A: r4Vec(geo.A), B: r4Vec(geo.B), chord3D: r4(geo.chord3D),
      candidates: geo.candidates.map((cd) => ({ k: cd.k, dTheta: cd.dTheta, unwrapU: cd.unwrapU, length: r4(cd.length) })),
      best: { k: geo.best.k, dTheta: geo.best.dTheta, unwrapU: geo.best.unwrapU, length: r4(geo.best.length) },
      shortest: r4(geo.shortest), arcSum: r4(arcSum), arcErr: r4(arcErr),
      pythCheckMax: r4(geo.checks.pythCheckMax), minCheck: r4(geo.checks.minCheck), radialCheck: r4(geo.checks.radialCheck),
      cylColor, pathColor, unfoldColor, endpointColor, vertexColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vSize), circleSegments, meridians, geoSegments, ...flags,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
