import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体画板「圆锥侧面展开 / 蚂蚁绕圆锥最短路径（测地线）coneunfold3d · D80」纯函数语义层。
 *
 * 与 js/board3d-{cylunfold,surfacepath,helix,cone,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（经典蚂蚁绕圆锥）：给正圆锥（中心 center 为底面圆心、轴 axis、半径 r、高 h），
 * 母线 L=√(r²+h²)。侧面上两点 A（母线分数 fromT=从顶点起 s/L、方位角 fromAngle°）、
 * B(toT, toAngle)。把侧面沿一条母线摊平为半径 L、弧长 2πr 的扇形，
 * 扇形张角 Φ=2πr/L=2π·(r/L)（因 r<L 故 Φ<2π）。展开平面上点的极坐标 (ρ=s, φ=θ·r/L)，
 * θ 为绕轴方位角；B 的第 k 个副本 B_k 展开角 φ_B+k·Φ（k∈[-wind,wind] 为绕行圈数）。
 * 最短测地线 = 展开直线，长度
 *   L_k = √(s_A² + s_B² − 2·s_A·s_B·cos(Δφ_k))，Δφ_k = φ_B + k·Φ − φ_A，
 * 最短 = 所有 k 候选之最小。
 *
 * 关键等距不变量（原子校验核心）：展开是刚性等距，展开直线细分后逐点映射回锥面，
 * 三维折线弧长 ≈ 展开直线长（离散弦和略小、相对误差 O((Δ/N)²)，N 足够大即 ⟨ARC_REL）。
 * 母线勾股 L²=r²+h²、扇形弧长 L·Φ=2πr、每候选余弦定理、最短取最小、
 * 端点到顶点母线距离恒 s 且到轴径向距离恒 s·r/L、侧面最短路≥穿内部弦长——
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：cone3d 只画锥体线框、不算展开与最短；cylunfold3d 是圆柱侧面展开
 * （柱面母线等长、展开为矩形，非扇形）；surfacepath3d 是长方体多面平面展开；
 * helix3d 是普通螺旋发生器；greatcircle3d 是球面大圆；measure3d 量的是穿内部直线。
 * coneunfold3d 专补「圆锥侧面展开 / 蚂蚁绕锥最短 / 锥面测地线 / 扇形张角」考点。
 * 2D 的表面展开图（例40）在本 3D 分支不认识。
 */

/** 参数边界与默认 */
export const CONE3D_RADIUS_MIN = 0.2;
export const CONE3D_RADIUS_MAX = 20;
export const CONE3D_RADIUS_DEFAULT = 1;
export const CONE3D_HEIGHT_MIN = 0.2;
export const CONE3D_HEIGHT_MAX = 20;
export const CONE3D_HEIGHT_DEFAULT = Math.sqrt(3);
export const CONE3D_ANGLE_MIN = 0;
export const CONE3D_ANGLE_MAX = 360;
export const CONE3D_FROM_ANGLE_DEFAULT = 0;
export const CONE3D_TO_ANGLE_DEFAULT = 180;
export const CONE3D_FROM_T_DEFAULT = 1;
export const CONE3D_TO_T_DEFAULT = 1;
export const CONE3D_WIND_DEFAULT = 2;
export const CONE3D_WIND_MIN = 0;
export const CONE3D_WIND_MAX = 8;
export const CONE3D_CIRCLE_SEGMENTS_MIN = 6;
export const CONE3D_CIRCLE_SEGMENTS_MAX = 64;
export const CONE3D_CIRCLE_SEGMENTS_DEFAULT = 16;
export const CONE3D_MERIDIANS_MIN = 3;
export const CONE3D_MERIDIANS_MAX = 24;
export const CONE3D_MERIDIANS_DEFAULT = 6;
export const CONE3D_GEO_SEGMENTS_MIN = 8;
export const CONE3D_GEO_SEGMENTS_MAX = 256;
export const CONE3D_GEO_SEGMENTS_DEFAULT = 64;
export const CONE3D_VERTEX_SIZE_MIN = 0.01;
export const CONE3D_VERTEX_SIZE_MAX = 1;
export const CONE3D_VERTEX_SIZE_DEFAULT = 0.08;
/** 退化/校验容差 */
export const CONE3D_DEGENERATE_EPS = 1e-9;
export const CONE3D_CHECK_EPS = 1e-7;
/** 离散弦和 vs 解析直线长的相对容差（O((Δφ/N)²)，默认 N=64 时最坏候选也 ⟨ 该值） */
export const CONE3D_ARC_REL = 5e-3;
export const CONE3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
export const CONE3D_AXES = Object.freeze(['x', 'y', 'z']);
export const CONE3D_DEFAULT_AXIS = 'z';

/** 配色：锥体线框 / 测地线与展开对角线 / 展开扇形 / 端点球 / 顶点 */
export const CONE3D_COLORS = Object.freeze(['#94a3b8', '#e11d48', '#f59e0b', '#7c3aed', '#222222']);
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
export function parseCone3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 轴 → 正交标架 {n, e1, e2}，e1/e2 张成垂直轴的平面（单位正交） */
export function cone3dFrame(axis) {
  if (axis === 'x') return { n: [1, 0, 0], e1: [0, 1, 0], e2: [0, 0, 1] };
  if (axis === 'y') return { n: [0, 1, 0], e1: [1, 0, 0], e2: [0, 0, 1] };
  return { n: [0, 0, 1], e1: [1, 0, 0], e2: [0, 1, 0] };
}

/**
 * 锥面点：底面圆心 center、轴 n、半径 r、高 h、母线 slant、顶点在 center+n·h。
 * 从顶点起沿母线距离 s（0=顶点，slant=底圈），绕轴方位角 thetaRad。
 *   position = center + n·(h·(1−s/L)) + (s·r/L)·(cosθ·e1 + sinθ·e2)
 */
function conePoint(frame, center, r, h, slant, s, thetaRad) {
  const axial = h * (1 - s / slant);
  const radial = s * r / slant;
  const perp = add3(mul3(frame.e1, radial * Math.cos(thetaRad)), mul3(frame.e2, radial * Math.sin(thetaRad)));
  return add3(center, add3(mul3(frame.n, axial), perp));
}

/**
 * 纯几何解：圆锥侧面展开最短路径。
 * 返回 { ok, center, axis, radius, height, slant, circumference, sectorAngle, ratio,
 *        fromAngle, toAngle, fromT, toT, sA, sB, phiA, phiB, candidates[], best, shortest,
 *        A, B, apex, chord3D, frame, checks }。
 */
export function coneUnfold3DGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const radius = c.radius === undefined ? CONE3D_RADIUS_DEFAULT : num(c.radius);
  if (radius === null || radius < CONE3D_RADIUS_MIN || radius > CONE3D_RADIUS_MAX) {
    return { ok: false, error: `radius 需为 ${CONE3D_RADIUS_MIN}~${CONE3D_RADIUS_MAX}` };
  }
  const height = c.height === undefined ? CONE3D_HEIGHT_DEFAULT : num(c.height);
  if (height === null || height < CONE3D_HEIGHT_MIN || height > CONE3D_HEIGHT_MAX) {
    return { ok: false, error: `height 需为 ${CONE3D_HEIGHT_MIN}~${CONE3D_HEIGHT_MAX}` };
  }
  const center = parseCone3Point(c.center === undefined ? CONE3D_DEFAULT_CENTER : c.center);
  if (!center) return { ok: false, error: 'center 非法' };
  const axis = c.axis === undefined ? CONE3D_DEFAULT_AXIS : c.axis;
  if (!CONE3D_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const fromAngle = c.fromAngle === undefined ? CONE3D_FROM_ANGLE_DEFAULT : num(c.fromAngle);
  const toAngle = c.toAngle === undefined ? CONE3D_TO_ANGLE_DEFAULT : num(c.toAngle);
  if (fromAngle === null || toAngle === null
      || fromAngle < CONE3D_ANGLE_MIN || fromAngle > CONE3D_ANGLE_MAX
      || toAngle < CONE3D_ANGLE_MIN || toAngle > CONE3D_ANGLE_MAX) {
    return { ok: false, error: `fromAngle/toAngle 需为 ${CONE3D_ANGLE_MIN}~${CONE3D_ANGLE_MAX}` };
  }
  const fromT = c.fromT === undefined ? CONE3D_FROM_T_DEFAULT : num(c.fromT);
  const toT = c.toT === undefined ? CONE3D_TO_T_DEFAULT : num(c.toT);
  if (fromT === null || toT === null || fromT < 0 || fromT > 1 || toT < 0 || toT > 1) {
    return { ok: false, error: 'fromT/toT 需为 0~1（0=顶点 1=底圈）' };
  }
  const wind = c.wind === undefined ? CONE3D_WIND_DEFAULT : num(c.wind);
  if (wind === null || !Number.isInteger(wind) || wind < CONE3D_WIND_MIN || wind > CONE3D_WIND_MAX) {
    return { ok: false, error: `wind 需为 ${CONE3D_WIND_MIN}~${CONE3D_WIND_MAX} 的整数` };
  }

  const frame = cone3dFrame(axis);
  // 母线勾股：L²=r²+h²
  const slant = Math.sqrt(radius * radius + height * height);
  if (!(slant > CONE3D_DEGENERATE_EPS)) return { ok: false, error: '母线退化' };
  const pythSlant = Math.abs(slant * slant - (radius * radius + height * height));
  const ratio = radius / slant; // = sin(半顶角)，恒 (0,1)
  if (!(ratio > CONE3D_DEGENERATE_EPS && ratio < 1)) return { ok: false, error: '圆锥比例退化' };
  const circumference = 2 * Math.PI * radius;
  const sectorAngle = circumference / slant; // Φ = 2πr/L = 2π·ratio
  const arcCheck = Math.abs(slant * sectorAngle - circumference);

  const sA = fromT * slant;
  const sB = toT * slant;
  const thetaA = fromAngle * Math.PI / 180;
  const thetaB = toAngle * Math.PI / 180;
  const phiA = thetaA * ratio;
  const phiB = thetaB * ratio;

  const apex = add3(center, mul3(frame.n, height));
  const A = conePoint(frame, center, radius, height, slant, sA, thetaA);
  const B = conePoint(frame, center, radius, height, slant, sB, thetaB);
  const chord3D = dist3(A, B);
  const scale = Math.max(1, radius, height, slant, ...center.map(Math.abs));

  const candidates = [];
  let cosCheckMax = 0;
  for (let k = -wind; k <= wind; k++) {
    const dPhi = phiB + sectorAngle * k - phiA;
    // 几何有效性：展开直线须在扇形副本内单调连接 A 与 B_k，故实际张角必须 |Δφ|≤π。
    // 若 |Δφ|>π，平面弦取的是补角 2π−|Δφ|，落回锥面对应非整数绕行，是伪解（会短于穿内部弦长）。
    if (Math.abs(dPhi) > Math.PI + 1e-12) continue;
    const length = Math.sqrt(Math.max(0, sA * sA + sB * sB - 2 * sA * sB * Math.cos(dPhi)));
    if (!(length > CONE3D_DEGENERATE_EPS)) return { ok: false, error: '展开长度退化（两点重合）' };
    const p = [sA * Math.cos(phiA), sA * Math.sin(phiA)];
    const q = [sB * Math.cos(phiB + sectorAngle * k), sB * Math.sin(phiB + sectorAngle * k)];
    const planar = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const check = Math.abs(length * length - (sA * sA + sB * sB - 2 * sA * sB * Math.cos(dPhi)));
    cosCheckMax = Math.max(cosCheckMax, check);
    if (Math.abs(planar - length) > scale * CONE3D_CHECK_EPS) {
      return { ok: false, error: '展开余弦定理与平面弦长不一致' };
    }
    // 任意合法测地线在三维中都是 Connection A→B 的路径，长度必不小于穿内部弦长。
    if (!(length >= chord3D - 1e-9)) return { ok: false, error: '候选测地线短于穿内部弦长（非合法绕行）' };
    candidates.push({
      k, dPhi, length,
      planarLen: r4(planar),
    });
  }
  if (candidates.length === 0) return { ok: false, error: '无合法绕行候选（张角超出展开扇形）' };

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
  if (minCheck > CONE3D_CHECK_EPS) return { ok: false, error: '最短路径非候选之最小' };
  if (cosCheckMax > scale * scale * 1e-9) return { ok: false, error: '展开余弦定理校验失败' };
  if (pythSlant > scale * scale * 1e-9) return { ok: false, error: '母线勾股校验失败' };
  if (arcCheck > scale * 1e-9) return { ok: false, error: '扇形弧长≠底面周长' };

  // 端点必须在锥面：到顶点母线距离 = s，到轴径向距离 = s·r/L
  const radialOf = (p) => {
    const rel = sub3(p, center);
    const axial = dot3(rel, frame.n);
    return len3(sub3(rel, mul3(frame.n, axial)));
  };
  const radialCheck = Math.max(
    Math.abs(len3(sub3(A, apex)) - sA), Math.abs(len3(sub3(B, apex)) - sB),
    Math.abs(radialOf(A) - sA * ratio), Math.abs(radialOf(B) - sB * ratio),
  );
  if (radialCheck > scale * 1e-9) return { ok: false, error: '端点不在圆锥面上' };

  // 表面最短路 ≥ 穿内部直线距离
  if (!(shortest >= chord3D - 1e-9)) return { ok: false, error: '侧面最短路不应小于穿内部弦长' };

  return {
    ok: true,
    center, axis, radius, height, slant, circumference, sectorAngle, ratio,
    fromAngle, toAngle, fromT, toT, sA, sB, thetaA, thetaB, phiA, phiB,
    candidates, best, shortest, A, B, apex, chord3D, frame,
    checks: { pythSlant, arcCheck, cosCheckMax, minCheck, radialCheck },
  };
}

/**
 * 展开直线细分采样点并映射回锥面（等距校验 + 折线图元）。
 * 展开平面 A'=(sA cosφA, sA sinφA)，B'=(sB cos(φB+kΦ), sB sin(φB+kΦ))；
 * 逐点 P(t)=A'+t(B'−A') 转极坐标 (ρ=|P|, φ=atan2)，再映射回锥面 s=ρ、θ=φ/ratio。
 */
function geodesicSamples(geo, best, segments) {
  const pA = [geo.sA * Math.cos(geo.phiA), geo.sA * Math.sin(geo.phiA)];
  const phiBk = geo.phiB + geo.sectorAngle * best.k;
  const pB = [geo.sB * Math.cos(phiBk), geo.sB * Math.sin(phiBk)];
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const px = pA[0] + t * (pB[0] - pA[0]);
    const py = pA[1] + t * (pB[1] - pA[1]);
    const rho = Math.hypot(px, py);
    const phi = Math.atan2(py, px);
    const theta = phi / geo.ratio; // 展开角 → 绕轴方位角
    pts.push(conePoint(geo.frame, geo.center, geo.radius, geo.height, geo.slant, rho, theta));
  }
  return pts;
}

/**
 * 由几何解生成画板图元：锥体线框 + 最短测地线 + 展开扇形示意 + 端点球 + 读数。
 */
export function resolveConeunfold3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['coneColor', 'pathColor', 'sectorColor', 'endpointColor', 'vertexColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = coneUnfold3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const circleSegments = c.circleSegments === undefined ? CONE3D_CIRCLE_SEGMENTS_DEFAULT : num(c.circleSegments);
  if (circleSegments === null || !Number.isInteger(circleSegments)
      || circleSegments < CONE3D_CIRCLE_SEGMENTS_MIN || circleSegments > CONE3D_CIRCLE_SEGMENTS_MAX) {
    return { ok: false, error: `circleSegments 需为 ${CONE3D_CIRCLE_SEGMENTS_MIN}~${CONE3D_CIRCLE_SEGMENTS_MAX}` };
  }
  const meridians = c.meridians === undefined ? CONE3D_MERIDIANS_DEFAULT : num(c.meridians);
  if (meridians === null || !Number.isInteger(meridians)
      || meridians < CONE3D_MERIDIANS_MIN || meridians > CONE3D_MERIDIANS_MAX) {
    return { ok: false, error: `meridians 需为 ${CONE3D_MERIDIANS_MIN}~${CONE3D_MERIDIANS_MAX}` };
  }
  const geoSegments = c.geoSegments === undefined ? CONE3D_GEO_SEGMENTS_DEFAULT : num(c.geoSegments);
  if (geoSegments === null || !Number.isInteger(geoSegments)
      || geoSegments < CONE3D_GEO_SEGMENTS_MIN || geoSegments > CONE3D_GEO_SEGMENTS_MAX) {
    return { ok: false, error: `geoSegments 需为 ${CONE3D_GEO_SEGMENTS_MIN}~${CONE3D_GEO_SEGMENTS_MAX}` };
  }
  const vertexSize = c.vertexSize === undefined ? CONE3D_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < CONE3D_VERTEX_SIZE_MIN || vertexSize > CONE3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${CONE3D_VERTEX_SIZE_MIN}~${CONE3D_VERTEX_SIZE_MAX}` };
  }

  const boolKeys = ['asCone', 'asGeodesic', 'asUnfold', 'asEndpoints', 'asVertices', 'asReadouts'];
  const boolDefaults = {
    asCone: true, asGeodesic: true, asUnfold: true, asEndpoints: true,
    asVertices: false, asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'cn3d' : c.id;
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

  const pal = CONE3D_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const coneColor = color(c.coneColor !== undefined ? c.coneColor : colors[0], pal[0]);
  const pathColor = color(c.pathColor !== undefined ? c.pathColor : colors[1], pal[1]);
  const sectorColor = color(c.sectorColor !== undefined ? c.sectorColor : colors[2], pal[2]);
  const endpointColor = color(c.endpointColor !== undefined ? c.endpointColor : colors[3], pal[3]);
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
  const frame = geo.frame;
  const apex = geo.apex;

  // 锥体线框：底圈 + 若干母线（顶点→底圈点）
  const baseCircle = Array.from({ length: circleSegments }, (_, i) =>
    conePoint(frame, geo.center, geo.radius, geo.height, geo.slant, geo.slant, (i / circleSegments) * 2 * Math.PI));
  if (flags.asCone) {
    for (let i = 0; i < circleSegments; i++) {
      items.push(mkLine(nextId(`${stem}_b${i}`), r4Vec(baseCircle[i]), r4Vec(baseCircle[(i + 1) % circleSegments]), coneColor));
    }
    for (let m = 0; m < meridians; m++) {
      const theta = (m / meridians) * 2 * Math.PI;
      items.push(mkLine(
        nextId(`${stem}_m${m}`),
        r4Vec(apex),
        r4Vec(conePoint(frame, geo.center, geo.radius, geo.height, geo.slant, geo.slant, theta)),
        coneColor, Math.min(lineOpacity, 0.7),
      ));
    }
  }

  // 最短测地线：展开直线细分映射回锥面 + 等距校验
  const geodesic = geodesicSamples(geo, geo.best, geoSegments);
  let arcSum = 0;
  for (let i = 1; i < geodesic.length; i++) arcSum += dist3(geodesic[i], geodesic[i - 1]);
  const arcErr = Math.abs(arcSum - geo.shortest);
  const arcTol = Math.max(1, geo.shortest) * CONE3D_ARC_REL;
  if (arcErr > arcTol) return { ok: false, error: '测地线三维弧长与展开直线长不一致（等距校验失败）' };
  if (flags.asGeodesic) {
    for (let i = 1; i < geodesic.length; i++) {
      items.push(mkLine(nextId(`${stem}_g${i - 1}`), r4Vec(geodesic[i - 1]), r4Vec(geodesic[i]), pathColor));
    }
  }

  // 展开扇形示意：在 e1/n 张成平面，扇形顶点置于 e1 方向偏移处；半径 L、张角 Φ，弧细分 circleSegments 段
  const origin = add3(geo.center, mul3(frame.e1, geo.radius + UNFOLD_GAP * geo.slant));
  const expPt = (rho, phi) => add3(origin, add3(mul3(frame.e1, rho * Math.cos(phi)), mul3(frame.n, rho * Math.sin(phi))));
  const arcPt = (phi) => expPt(geo.slant, phi);
  const phiBk = geo.phiB + geo.sectorAngle * geo.best.k;
  const Aunf = expPt(geo.sA, geo.phiA);
  const Bunf = expPt(geo.sB, phiBk);
  if (flags.asUnfold) {
    // 两条半径边
    items.push(mkLine(nextId(`${stem}_ur0`), r4Vec(origin), r4Vec(arcPt(0)), sectorColor, Math.min(lineOpacity, 0.8)));
    items.push(mkLine(nextId(`${stem}_ur1`), r4Vec(origin), r4Vec(arcPt(geo.sectorAngle)), sectorColor, Math.min(lineOpacity, 0.8)));
    // 扇形弧
    for (let i = 0; i < circleSegments; i++) {
      const f0 = (i / circleSegments) * geo.sectorAngle;
      const f1 = ((i + 1) / circleSegments) * geo.sectorAngle;
      items.push(mkLine(nextId(`${stem}_ua${i}`), r4Vec(arcPt(f0)), r4Vec(arcPt(f1)), sectorColor, Math.min(lineOpacity, 0.8)));
    }
    // 展开对角线（A'→B'_k）与端点
    items.push(mkLine(nextId(`${stem}_udiag`), r4Vec(Aunf), r4Vec(Bunf), pathColor));
    items.push(mkPoint(nextId(`${stem}_uea`), r4Vec(Aunf), endpointColor, vertexSize * 1.3));
    items.push(mkPoint(nextId(`${stem}_ueb`), r4Vec(Bunf), endpointColor, vertexSize * 1.3));
  }

  // 端点球
  if (flags.asEndpoints) {
    items.push(mkPoint(nextId(`${stem}_a`), r4Vec(geo.A), endpointColor, vertexSize * 1.4));
    items.push(mkPoint(nextId(`${stem}_b`), r4Vec(geo.B), endpointColor, vertexSize * 1.4));
  }
  // 顶点 / 底圈顶点球（可选）
  if (flags.asVertices) {
    items.push(mkPoint(nextId(`${stem}_vtx`), r4Vec(apex), vertexColor, vertexSize));
    baseCircle.forEach((q, i) => items.push(mkPoint(nextId(`${stem}_vb${i}`), r4Vec(q), vertexColor, vertexSize)));
  }
  // 读数标签
  if (flags.asReadouts) {
    const anchor = r4Vec(add3(geo.A, mul3(frame.n, LABEL_LIFT)));
    const liftN = (mult) => r4Vec(add3(geo.A, mul3(frame.n, LABEL_LIFT * mult)));
    items.push(mkLabel(nextId(`${stem}_lbtitle`), `圆锥侧面展开（蚂蚁绕锥）：r=${r4(geo.radius)} h=${r4(geo.height)} 母线 L=√(r²+h²)=${r4(geo.slant)} 周长 2πr=${r4(geo.circumference)} 扇形张角 Φ=2πr/L=${r4(geo.sectorAngle)}rad`, anchor));
    geo.candidates.forEach((cd, i) => {
      items.push(mkLabel(nextId(`${stem}_lbc${i}`), `绕 k=${cd.k}：展开直线 L=√(s_A²+s_B²−2·s_A·s_B·cos(φ_B+kΦ−φ_A))=${r4(cd.length)}`, liftN(i + 1)));
    });
    items.push(mkLabel(nextId(`${stem}_lbbest`), `最短=${r4(geo.shortest)}（k=${geo.best.k}）；展开直线=锥面测地线三维弧长，残差=${r4(arcErr)}≈0`, liftN(geo.candidates.length + 1)));
    items.push(mkLabel(nextId(`${stem}_lbchord`), `穿内部弦长 |AB|=${r4(geo.chord3D)}（≤侧面最短路，仅对照）`, liftN(geo.candidates.length + 2)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(geo.center), axis: geo.axis,
      radius: r4(geo.radius), height: r4(geo.height), slant: r4(geo.slant),
      circumference: r4(geo.circumference), sectorAngle: r4(geo.sectorAngle), ratio: r4(geo.ratio),
      fromAngle: r4(geo.fromAngle), toAngle: r4(geo.toAngle), fromT: r4(geo.fromT), toT: r4(geo.toT),
      sA: r4(geo.sA), sB: r4(geo.sB), apex: r4Vec(geo.apex), A: r4Vec(geo.A), B: r4Vec(geo.B), chord3D: r4(geo.chord3D),
      candidates: geo.candidates.map((cd) => ({ k: cd.k, dPhi: cd.dPhi, planarLen: cd.planarLen, length: r4(cd.length) })),
      best: { k: geo.best.k, dPhi: geo.best.dPhi, length: r4(geo.best.length) },
      shortest: r4(geo.shortest), arcSum: r4(arcSum), arcErr: r4(arcErr),
      pythSlant: r4(geo.checks.pythSlant), arcCheck: r4(geo.checks.arcCheck),
      cosCheckMax: r4(geo.checks.cosCheckMax), minCheck: r4(geo.checks.minCheck), radialCheck: r4(geo.checks.radialCheck),
      coneColor, pathColor, sectorColor, endpointColor, vertexColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), circleSegments, meridians, geoSegments, ...flags,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
