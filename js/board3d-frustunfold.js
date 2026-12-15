import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体画板「圆台侧面展开 / 蚂蚁绕圆台最短路径（测地线）frustunfold3d · D83」纯函数语义层。
 *
 * 与 js/board3d-{coneunfold,cylunfold,surfacepath,helix,cone,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（经典蚂蚁绕圆台）：给正圆台（底面圆心 center、轴 axis、下底半径 R、上底半径 r、
 * 高 h，要求 0<r<R），把圆台补成整圆锥， apex 在上方。令 ratio=(R−r)/L、母线 L=√((R−r)²+h²)：
 *   apex 到上底圈母线距离 ρ_top=r/ratio、到下底圈 ρ_bottom=R/ratio，且 ρ_bottom−ρ_top=L。
 * 沿一条母线剪开摊平为环扇形：内半径 ρ_top、外半径 ρ_bottom、张角 Φ=2π·ratio=2π(R−r)/L；
 * 外弧长 ρ_bottom·Φ=2πR、内弧长 ρ_top·Φ=2πr（弧长守恒）。侧面上点 P(t,θ)（t=0 下底、t=1 上底
 * 沿圆台自身母线的分数，θ 绕轴方位角）：展开平面极坐标 (ρ=ρ_bottom−t·L, φ=θ·ratio)。
 * 两点 A/B 的第 k 个副本展开角 φ_B+k·Φ（k∈[-wind,wind] 为绕行圈数），展开直线长
 *   L_k=√(ρ_A²+ρ_B²−2·ρ_A·ρ_B·cos(Δφ_k))，Δφ_k=φ_B+kΦ−φ_A，最短=合法候选之最小。
 *
 * 关键等距不变量（原子校验核心）：展开是刚性等距，展开直线细分逐点映射回圆台侧面，
 * 三维折线弧长≈展开直线长（离散弦和略小、相对误差 O((Δ/N)²)，N 足够大即 ⟨ ARC_REL）。
 * 与圆锥展开不同，圆台是环扇形——展开直线不得穿进被截去的上底「孔」（到 apex 距离须 ≥ρ_top），
 * 这条「过孔拒绝」是圆台特有的合法绕行约束。另：母线勾股 L²=(R−r)²+h²、相似 ρ·ratio=径向、
 * 扇形弧长守恒、每候选余弦定理、最短取最小、端点在圆台面、侧面最短路≥穿内部弦长——
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：cone3d 只画锥体线框；coneunfold3d 是整圆锥（r=0）展开为整扇形（无内孔）；
 * cylunfold3d 是圆柱侧面展开（上下等径、矩形）；frustum3d 是棱台（多边形）非圆台；
 * surfacepath3d 是长方体多面展开；helix3d 普通螺旋；measure3d 量穿内部直线。
 * frustunfold3d 专补「圆台侧面展开 / 蚂蚁绕圆台 / 圆台表面最短 / 环扇形 / 台面测地线」考点。
 * 2D 的表面展开图（例40）在本 3D 分支不认识。
 */

/** 参数边界与默认 */
export const FRUSTUM3D_RADIUS_MIN = 0.2;
export const FRUSTUM3D_RADIUS_MAX = 20;
export const FRUSTUM3D_BOTTOM_RADIUS_DEFAULT = 2;
export const FRUSTUM3D_TOP_RADIUS_MIN = 0.1;
export const FRUSTUM3D_TOP_RADIUS_DEFAULT = 1;
export const FRUSTUM3D_MIN_DIFF = 0.1; // 要求 R−r ≥ 该值，保证 ratio 不退化、与圆柱严格隔离
export const FRUSTUM3D_HEIGHT_MIN = 0.2;
export const FRUSTUM3D_HEIGHT_MAX = 20;
export const FRUSTUM3D_HEIGHT_DEFAULT = Math.sqrt(3);
export const FRUSTUM3D_ANGLE_MIN = 0;
export const FRUSTUM3D_ANGLE_MAX = 360;
export const FRUSTUM3D_FROM_ANGLE_DEFAULT = 0;
export const FRUSTUM3D_TO_ANGLE_DEFAULT = 180;
export const FRUSTUM3D_FROM_T_DEFAULT = 0;
export const FRUSTUM3D_TO_T_DEFAULT = 0;
export const FRUSTUM3D_WIND_DEFAULT = 2;
export const FRUSTUM3D_WIND_MIN = 0;
export const FRUSTUM3D_WIND_MAX = 8;
export const FRUSTUM3D_CIRCLE_SEGMENTS_MIN = 6;
export const FRUSTUM3D_CIRCLE_SEGMENTS_MAX = 64;
export const FRUSTUM3D_CIRCLE_SEGMENTS_DEFAULT = 16;
export const FRUSTUM3D_MERIDIANS_MIN = 3;
export const FRUSTUM3D_MERIDIANS_MAX = 24;
export const FRUSTUM3D_MERIDIANS_DEFAULT = 8;
export const FRUSTUM3D_GEO_SEGMENTS_MIN = 8;
export const FRUSTUM3D_GEO_SEGMENTS_MAX = 256;
export const FRUSTUM3D_GEO_SEGMENTS_DEFAULT = 64;
export const FRUSTUM3D_VERTEX_SIZE_MIN = 0.01;
export const FRUSTUM3D_VERTEX_SIZE_MAX = 1;
export const FRUSTUM3D_VERTEX_SIZE_DEFAULT = 0.08;
/** 退化/校验容差 */
export const FRUSTUM3D_DEGENERATE_EPS = 1e-9;
export const FRUSTUM3D_CHECK_EPS = 1e-7;
/** 离散弦和 vs 解析直线长的相对容差 */
export const FRUSTUM3D_ARC_REL = 5e-3;
export const FRUSTUM3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
export const FRUSTUM3D_AXES = Object.freeze(['x', 'y', 'z']);
export const FRUSTUM3D_DEFAULT_AXIS = 'z';

/** 配色：台体线框 / 测地线与展开对角线 / 展开环扇形 / 端点球 / 顶点 */
export const FRUSTUM3D_COLORS = Object.freeze(['#94a3b8', '#e11d48', '#f59e0b', '#7c3aed', '#222222']);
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
export function parseFrustum3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 轴 → 正交标架 {n, e1, e2} */
export function frustum3dFrame(axis) {
  if (axis === 'x') return { n: [1, 0, 0], e1: [0, 1, 0], e2: [0, 0, 1] };
  if (axis === 'y') return { n: [0, 1, 0], e1: [1, 0, 0], e2: [0, 0, 1] };
  return { n: [0, 0, 1], e1: [1, 0, 0], e2: [0, 1, 0] };
}

/**
 * 圆台侧面点：下底半径 R、上底半径 r、高 h、ratio=(R−r)/L。
 * t=0 下底、t=1 上底；径向 = R−t(R−r)=ratio·ρ，轴向 = t·h。
 */
function frustumPoint(frame, center, R, r, h, t, thetaRad) {
  const radial = R - t * (R - r);
  const axial = t * h;
  const perp = add3(mul3(frame.e1, radial * Math.cos(thetaRad)), mul3(frame.e2, radial * Math.sin(thetaRad)));
  return add3(center, add3(mul3(frame.n, axial), perp));
}

/**
 * 展开平面极坐标 (ρ,φ) → 圆台侧面三维点。
 * 径向 = ratio·ρ，轴向 = h·(ρ_bottom−ρ)/L，θ=φ/ratio。
 */
function fromPolar(frame, center, R, h, ratio, slant, rhoBottom, rho, phi) {
  const radial = ratio * rho;
  const axial = h * (rhoBottom - rho) / slant;
  const theta = phi / ratio;
  const perp = add3(mul3(frame.e1, radial * Math.cos(theta)), mul3(frame.e2, radial * Math.sin(theta)));
  return add3(center, add3(mul3(frame.n, axial), perp));
}

/**
 * 纯几何解：圆台侧面展开最短路径。
 * 返回 { ok, center, axis, bottomRadius, topRadius, height, slant, ratio, rhoBottom, rhoTop,
 *        sectorAngle, bottomCirc, topCirc, fromAngle, toAngle, fromT, toT,
 *        rhoA, rhoB, phiA, phiB, candidates[], best, shortest, A, B, apex, chord3D, frame, checks }。
 */
export function frustumUnfold3DGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const bottomRadius = c.bottomRadius === undefined ? FRUSTUM3D_BOTTOM_RADIUS_DEFAULT : num(c.bottomRadius);
  if (bottomRadius === null || bottomRadius < FRUSTUM3D_RADIUS_MIN || bottomRadius > FRUSTUM3D_RADIUS_MAX) {
    return { ok: false, error: `bottomRadius 需为 ${FRUSTUM3D_RADIUS_MIN}~${FRUSTUM3D_RADIUS_MAX}` };
  }
  const topRadius = c.topRadius === undefined ? FRUSTUM3D_TOP_RADIUS_DEFAULT : num(c.topRadius);
  if (topRadius === null || topRadius < FRUSTUM3D_TOP_RADIUS_MIN || topRadius > bottomRadius - FRUSTUM3D_MIN_DIFF) {
    return { ok: false, error: `topRadius 需为 ${FRUSTUM3D_TOP_RADIUS_MIN}~${r4(bottomRadius - FRUSTUM3D_MIN_DIFF)}（严格小于下底半径）` };
  }
  const height = c.height === undefined ? FRUSTUM3D_HEIGHT_DEFAULT : num(c.height);
  if (height === null || height < FRUSTUM3D_HEIGHT_MIN || height > FRUSTUM3D_HEIGHT_MAX) {
    return { ok: false, error: `height 需为 ${FRUSTUM3D_HEIGHT_MIN}~${FRUSTUM3D_HEIGHT_MAX}` };
  }
  const center = parseFrustum3Point(c.center === undefined ? FRUSTUM3D_DEFAULT_CENTER : c.center);
  if (!center) return { ok: false, error: 'center 非法' };
  const axis = c.axis === undefined ? FRUSTUM3D_DEFAULT_AXIS : c.axis;
  if (!FRUSTUM3D_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const fromAngle = c.fromAngle === undefined ? FRUSTUM3D_FROM_ANGLE_DEFAULT : num(c.fromAngle);
  const toAngle = c.toAngle === undefined ? FRUSTUM3D_TO_ANGLE_DEFAULT : num(c.toAngle);
  if (fromAngle === null || toAngle === null
      || fromAngle < FRUSTUM3D_ANGLE_MIN || fromAngle > FRUSTUM3D_ANGLE_MAX
      || toAngle < FRUSTUM3D_ANGLE_MIN || toAngle > FRUSTUM3D_ANGLE_MAX) {
    return { ok: false, error: `fromAngle/toAngle 需为 ${FRUSTUM3D_ANGLE_MIN}~${FRUSTUM3D_ANGLE_MAX}` };
  }
  const fromT = c.fromT === undefined ? FRUSTUM3D_FROM_T_DEFAULT : num(c.fromT);
  const toT = c.toT === undefined ? FRUSTUM3D_TO_T_DEFAULT : num(c.toT);
  if (fromT === null || toT === null || fromT < 0 || fromT > 1 || toT < 0 || toT > 1) {
    return { ok: false, error: 'fromT/toT 需为 0~1（0=下底 1=上底）' };
  }
  const wind = c.wind === undefined ? FRUSTUM3D_WIND_DEFAULT : num(c.wind);
  if (wind === null || !Number.isInteger(wind) || wind < FRUSTUM3D_WIND_MIN || wind > FRUSTUM3D_WIND_MAX) {
    return { ok: false, error: `wind 需为 ${FRUSTUM3D_WIND_MIN}~${FRUSTUM3D_WIND_MAX} 的整数` };
  }

  const frame = frustum3dFrame(axis);
  const diff = bottomRadius - topRadius;
  const slant = Math.sqrt(diff * diff + height * height); // L=√((R−r)²+h²)
  if (!(slant > FRUSTUM3D_DEGENERATE_EPS)) return { ok: false, error: '母线退化' };
  const pythSlant = Math.abs(slant * slant - (diff * diff + height * height));
  const ratio = diff / slant; // (R−r)/L，恒 (0,1)
  if (!(ratio > FRUSTUM3D_DEGENERATE_EPS && ratio < 1)) return { ok: false, error: '圆台比例退化' };

  const rhoBottom = bottomRadius / ratio;
  const rhoTop = topRadius / ratio;
  const sectorAngle = 2 * Math.PI * ratio; // Φ = 2π(R−r)/L
  const bottomCirc = 2 * Math.PI * bottomRadius;
  const topCirc = 2 * Math.PI * topRadius;
  const arcCheck = Math.max(
    Math.abs(rhoBottom * sectorAngle - bottomCirc),
    Math.abs(rhoTop * sectorAngle - topCirc),
    Math.abs((rhoBottom - rhoTop) - slant),
    Math.abs(ratio * rhoBottom - bottomRadius),
    Math.abs(ratio * rhoTop - topRadius),
  );

  const rhoA = rhoBottom - fromT * slant;
  const rhoB = rhoBottom - toT * slant;
  const thetaA = fromAngle * Math.PI / 180;
  const thetaB = toAngle * Math.PI / 180;
  const phiA = thetaA * ratio;
  const phiB = thetaB * ratio;

  const apex = add3(center, mul3(frame.n, height * bottomRadius / diff));
  const A = frustumPoint(frame, center, bottomRadius, topRadius, height, fromT, thetaA);
  const B = frustumPoint(frame, center, bottomRadius, topRadius, height, toT, thetaB);
  const chord3D = dist3(A, B);
  const scale = Math.max(1, bottomRadius, topRadius, height, slant, rhoBottom, ...center.map(Math.abs));

  const candidates = [];
  let cosCheckMax = 0;
  let holeReject = 0;
  for (let k = -wind; k <= wind; k++) {
    const dPhi = phiB + sectorAngle * k - phiA;
    // 几何有效性 1：实际张角须 ≤π（否则平面弦取补角，落回非整数绕行，是伪解）。
    if (Math.abs(dPhi) > Math.PI + 1e-12) continue;
    const length = Math.sqrt(Math.max(0, rhoA * rhoA + rhoB * rhoB - 2 * rhoA * rhoB * Math.cos(dPhi)));
    if (!(length > FRUSTUM3D_DEGENERATE_EPS)) return { ok: false, error: '展开长度退化（两点重合）' };
    const p = [rhoA * Math.cos(phiA), rhoA * Math.sin(phiA)];
    const q = [rhoB * Math.cos(phiB + sectorAngle * k), rhoB * Math.sin(phiB + sectorAngle * k)];
    const planar = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const check = Math.abs(length * length - (rhoA * rhoA + rhoB * rhoB - 2 * rhoA * rhoB * Math.cos(dPhi)));
    cosCheckMax = Math.max(cosCheckMax, check);
    if (Math.abs(planar - length) > scale * FRUSTUM3D_CHECK_EPS) {
      return { ok: false, error: '展开余弦定理与平面弦长不一致' };
    }
    // 几何有效性 2（圆台特有）：展开直线不得穿进被截去的上底孔——线段上到 apex 的最小距离须 ≥ρ_top。
    // 若垂足落在线段内，最小距 = ρ_A·ρ_B·|sinΔφ|/length；否则为端点较小者。
    const sFoot = (rhoA * rhoA - rhoA * rhoB * Math.cos(dPhi)) / (length * length);
    const minRho = (sFoot >= 0 && sFoot <= 1)
      ? rhoA * rhoB * Math.abs(Math.sin(dPhi)) / length
      : Math.min(rhoA, rhoB);
    if (minRho < rhoTop - 1e-9) { holeReject++; continue; }
    // 任意合法测地线长度必不小于穿内部弦长。
    if (!(length >= chord3D - 1e-9)) return { ok: false, error: '候选测地线短于穿内部弦长（非合法绕行）' };
    candidates.push({
      k, dPhi, length, minRho,
      planarLen: r4(planar),
    });
  }
  if (candidates.length === 0) return { ok: false, error: '无合法绕行候选（张角超限或展开直线穿过上底孔）' };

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
  if (minCheck > FRUSTUM3D_CHECK_EPS) return { ok: false, error: '最短路径非候选之最小' };
  if (cosCheckMax > scale * scale * 1e-9) return { ok: false, error: '展开余弦定理校验失败' };
  if (pythSlant > scale * scale * 1e-9) return { ok: false, error: '母线勾股校验失败' };
  if (arcCheck > scale * 1e-9) return { ok: false, error: '展开弧长/相似比守恒校验失败' };

  // 端点必须在圆台面：径向=R−t(R−r)、轴向=t·h、到 apex 母线距离=ρ。
  const radialOf = (p) => {
    const rel = sub3(p, center);
    const axial = dot3(rel, frame.n);
    return len3(sub3(rel, mul3(frame.n, axial)));
  };
  const radialCheck = Math.max(
    Math.abs(radialOf(A) - (bottomRadius - fromT * diff)),
    Math.abs(radialOf(B) - (bottomRadius - toT * diff)),
    Math.abs(dot3(sub3(A, center), frame.n) - fromT * height),
    Math.abs(dot3(sub3(B, center), frame.n) - toT * height),
    Math.abs(len3(sub3(A, apex)) - rhoA),
    Math.abs(len3(sub3(B, apex)) - rhoB),
  );
  if (radialCheck > scale * 1e-9) return { ok: false, error: '端点不在圆台面上' };

  // 表面最短路 ≥ 穿内部直线距离
  if (!(shortest >= chord3D - 1e-9)) return { ok: false, error: '侧面最短路不应小于穿内部弦长' };

  return {
    ok: true,
    center, axis, bottomRadius, topRadius, height, slant, diff, ratio, rhoBottom, rhoTop,
    sectorAngle, bottomCirc, topCirc,
    fromAngle, toAngle, fromT, toT, rhoA, rhoB, thetaA, thetaB, phiA, phiB,
    candidates, best, shortest, A, B, apex, chord3D, frame,
    checks: { pythSlant, arcCheck, cosCheckMax, minCheck, radialCheck, holeReject },
  };
}

/**
 * 展开直线细分采样点并映射回圆台侧面（等距校验 + 折线图元）。
 * 展开平面 A'=(ρ_A cosφ_A, ρ_A sinφ_A)，B'=(ρ_B cos(φ_B+kΦ), ρ_B sin(φ_B+kΦ))；
 * 逐点 P(t)=A'+t(B'−A') 转极坐标 (ρ=|P|, φ 连续展开)，再由 fromPolar 映射回圆台侧面。
 */
function geodesicSamples(geo, best, segments) {
  const pA = [geo.rhoA * Math.cos(geo.phiA), geo.rhoA * Math.sin(geo.phiA)];
  const phiBk = geo.phiB + geo.sectorAngle * best.k;
  const pB = [geo.rhoB * Math.cos(phiBk), geo.rhoB * Math.sin(phiBk)];
  const pts = [];
  let prevPhi = null;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const px = pA[0] + t * (pB[0] - pA[0]);
    const py = pA[1] + t * (pB[1] - pA[1]);
    const rho = Math.hypot(px, py);
    let phi = Math.atan2(py, px);
    if (prevPhi !== null) {
      // 展开角连续化：跨 ±π 分支时补 2π，保证 θ=φ/ratio 连续（cos/sin 才不会跳变）。
      while (phi - prevPhi > Math.PI) phi -= 2 * Math.PI;
      while (phi - prevPhi < -Math.PI) phi += 2 * Math.PI;
    }
    prevPhi = phi;
    pts.push(fromPolar(geo.frame, geo.center, geo.bottomRadius, geo.height, geo.ratio, geo.slant, geo.rhoBottom, rho, phi));
  }
  return pts;
}

/**
 * 由几何解生成画板图元：圆台线框 + 最短测地线 + 展开环扇形示意 + 端点球 + 读数。
 */
export function resolveFrustunfold3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['frustumColor', 'pathColor', 'unfoldColor', 'endpointColor', 'vertexColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = frustumUnfold3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const circleSegments = c.circleSegments === undefined ? FRUSTUM3D_CIRCLE_SEGMENTS_DEFAULT : num(c.circleSegments);
  if (circleSegments === null || !Number.isInteger(circleSegments)
      || circleSegments < FRUSTUM3D_CIRCLE_SEGMENTS_MIN || circleSegments > FRUSTUM3D_CIRCLE_SEGMENTS_MAX) {
    return { ok: false, error: `circleSegments 需为 ${FRUSTUM3D_CIRCLE_SEGMENTS_MIN}~${FRUSTUM3D_CIRCLE_SEGMENTS_MAX}` };
  }
  const meridians = c.meridians === undefined ? FRUSTUM3D_MERIDIANS_DEFAULT : num(c.meridians);
  if (meridians === null || !Number.isInteger(meridians)
      || meridians < FRUSTUM3D_MERIDIANS_MIN || meridians > FRUSTUM3D_MERIDIANS_MAX) {
    return { ok: false, error: `meridians 需为 ${FRUSTUM3D_MERIDIANS_MIN}~${FRUSTUM3D_MERIDIANS_MAX}` };
  }
  const geoSegments = c.geoSegments === undefined ? FRUSTUM3D_GEO_SEGMENTS_DEFAULT : num(c.geoSegments);
  if (geoSegments === null || !Number.isInteger(geoSegments)
      || geoSegments < FRUSTUM3D_GEO_SEGMENTS_MIN || geoSegments > FRUSTUM3D_GEO_SEGMENTS_MAX) {
    return { ok: false, error: `geoSegments 需为 ${FRUSTUM3D_GEO_SEGMENTS_MIN}~${FRUSTUM3D_GEO_SEGMENTS_MAX}` };
  }
  const vertexSize = c.vertexSize === undefined ? FRUSTUM3D_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < FRUSTUM3D_VERTEX_SIZE_MIN || vertexSize > FRUSTUM3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${FRUSTUM3D_VERTEX_SIZE_MIN}~${FRUSTUM3D_VERTEX_SIZE_MAX}` };
  }

  const boolKeys = ['asFrustum', 'asGeodesic', 'asUnfold', 'asEndpoints', 'asVertices', 'asReadouts'];
  const boolDefaults = {
    asFrustum: true, asGeodesic: true, asUnfold: true, asEndpoints: true,
    asVertices: false, asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'fr3d' : c.id;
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

  const pal = FRUSTUM3D_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const frustumColor = color(c.frustumColor !== undefined ? c.frustumColor : colors[0], pal[0]);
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
  const unfoldOriginOffset = geo.rhoBottom + UNFOLD_GAP * geo.slant;

  // 台体线框：下底圈 + 上底圈 + 母线（下底点→上底对应点）
  const bottomCircle = Array.from({ length: circleSegments }, (_, i) =>
    frustumPoint(frame, geo.center, geo.bottomRadius, geo.topRadius, geo.height, 0, (i / circleSegments) * 2 * Math.PI));
  const topCircle = Array.from({ length: circleSegments }, (_, i) =>
    frustumPoint(frame, geo.center, geo.bottomRadius, geo.topRadius, geo.height, 1, (i / circleSegments) * 2 * Math.PI));
  if (flags.asFrustum) {
    for (let i = 0; i < circleSegments; i++) {
      items.push(mkLine(nextId(`${stem}_b${i}`), r4Vec(bottomCircle[i]), r4Vec(bottomCircle[(i + 1) % circleSegments]), frustumColor));
      items.push(mkLine(nextId(`${stem}_t${i}`), r4Vec(topCircle[i]), r4Vec(topCircle[(i + 1) % circleSegments]), frustumColor));
    }
    for (let m = 0; m < meridians; m++) {
      const theta = (m / meridians) * 2 * Math.PI;
      items.push(mkLine(
        nextId(`${stem}_m${m}`),
        r4Vec(frustumPoint(frame, geo.center, geo.bottomRadius, geo.topRadius, geo.height, 0, theta)),
        r4Vec(frustumPoint(frame, geo.center, geo.bottomRadius, geo.topRadius, geo.height, 1, theta)),
        frustumColor, Math.min(lineOpacity, 0.7),
      ));
    }
  }

  // 最短测地线：展开直线细分映射回圆台侧面 + 等距校验
  const geodesic = geodesicSamples(geo, geo.best, geoSegments);
  let arcSum = 0;
  for (let i = 1; i < geodesic.length; i++) arcSum += dist3(geodesic[i], geodesic[i - 1]);
  const arcErr = Math.abs(arcSum - geo.shortest);
  const arcTol = Math.max(1, geo.shortest) * FRUSTUM3D_ARC_REL;
  if (arcErr > arcTol) return { ok: false, error: '测地线三维弧长与展开直线长不一致（等距校验失败）' };
  if (flags.asGeodesic) {
    for (let i = 1; i < geodesic.length; i++) {
      items.push(mkLine(nextId(`${stem}_g${i - 1}`), r4Vec(geodesic[i - 1]), r4Vec(geodesic[i]), pathColor));
    }
  }

  // 展开环扇形示意：在 e1/n 张成平面，扇形顶点（apex）置于偏移处；
  // 外半径 ρ_bottom、内半径 ρ_top、张角 Φ，弧细分 circleSegments 段。
  const origin = add3(geo.center, mul3(frame.e1, unfoldOriginOffset));
  const expPt = (rho, phi) => add3(origin, add3(mul3(frame.e1, rho * Math.cos(phi)), mul3(frame.n, rho * Math.sin(phi))));
  const outerArc = (phi) => expPt(geo.rhoBottom, phi);
  const innerArc = (phi) => expPt(geo.rhoTop, phi);
  const phiBk = geo.phiB + geo.sectorAngle * geo.best.k;
  const Aunf = expPt(geo.rhoA, geo.phiA);
  const Bunf = expPt(geo.rhoB, phiBk);
  if (flags.asUnfold) {
    // 两条径向直边（内→外）
    items.push(mkLine(nextId(`${stem}_ur0`), r4Vec(innerArc(0)), r4Vec(outerArc(0)), sectorColor, Math.min(lineOpacity, 0.8)));
    items.push(mkLine(nextId(`${stem}_ur1`), r4Vec(innerArc(geo.sectorAngle)), r4Vec(outerArc(geo.sectorAngle)), sectorColor, Math.min(lineOpacity, 0.8)));
    // 外弧 + 内弧
    for (let i = 0; i < circleSegments; i++) {
      const f0 = (i / circleSegments) * geo.sectorAngle;
      const f1 = ((i + 1) / circleSegments) * geo.sectorAngle;
      items.push(mkLine(nextId(`${stem}_uoa${i}`), r4Vec(outerArc(f0)), r4Vec(outerArc(f1)), sectorColor, Math.min(lineOpacity, 0.8)));
      items.push(mkLine(nextId(`${stem}_uia${i}`), r4Vec(innerArc(f0)), r4Vec(innerArc(f1)), sectorColor, Math.min(lineOpacity, 0.8)));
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
  // 上下底圈顶点球（可选）
  if (flags.asVertices) {
    bottomCircle.forEach((q, i) => items.push(mkPoint(nextId(`${stem}_vb${i}`), r4Vec(q), vertexColor, vertexSize)));
    topCircle.forEach((q, i) => items.push(mkPoint(nextId(`${stem}_vt${i}`), r4Vec(q), vertexColor, vertexSize)));
  }
  // 读数标签
  if (flags.asReadouts) {
    const liftN = (mult) => r4Vec(add3(geo.A, mul3(frame.n, LABEL_LIFT * mult)));
    items.push(mkLabel(nextId(`${stem}_lbtitle`), `圆台侧面展开（蚂蚁绕台）：R=${r4(geo.bottomRadius)} r=${r4(geo.topRadius)} h=${r4(geo.height)} 母线 L=√((R−r)²+h²)=${r4(geo.slant)} ratio=(R−r)/L=${r4(geo.ratio)} 环扇形张角 Φ=2π(R−r)/L=${r4(geo.sectorAngle)}rad`, liftN(1)));
    geo.candidates.forEach((cd, i) => {
      items.push(mkLabel(nextId(`${stem}_lbc${i}`), `绕 k=${cd.k}：展开直线 L=√(ρ_A²+ρ_B²−2ρ_Aρ_B·cos(φ_B+kΦ−φ_A))=${r4(cd.length)}（过孔检验 minρ=${r4(cd.minRho)}≥ρ_top=${r4(geo.rhoTop)}）`, liftN(i + 2)));
    });
    items.push(mkLabel(nextId(`${stem}_lbbest`), `最短=${r4(geo.shortest)}（k=${geo.best.k}）；展开直线=台面测地线三维弧长，残差=${r4(arcErr)}≈0`, liftN(geo.candidates.length + 2)));
    items.push(mkLabel(nextId(`${stem}_lbchord`), `穿内部弦长 |AB|=${r4(geo.chord3D)}（≤侧面最短路，仅对照）`, liftN(geo.candidates.length + 3)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(geo.center), axis: geo.axis,
      bottomRadius: r4(geo.bottomRadius), topRadius: r4(geo.topRadius), height: r4(geo.height),
      slant: r4(geo.slant), diff: r4(geo.diff), ratio: r4(geo.ratio),
      rhoBottom: r4(geo.rhoBottom), rhoTop: r4(geo.rhoTop), sectorAngle: r4(geo.sectorAngle),
      bottomCirc: r4(geo.bottomCirc), topCirc: r4(geo.topCirc),
      fromAngle: r4(geo.fromAngle), toAngle: r4(geo.toAngle), fromT: r4(geo.fromT), toT: r4(geo.toT),
      rhoA: r4(geo.rhoA), rhoB: r4(geo.rhoB), apex: r4Vec(geo.apex), A: r4Vec(geo.A), B: r4Vec(geo.B), chord3D: r4(geo.chord3D),
      candidates: geo.candidates.map((cd) => ({ k: cd.k, dPhi: cd.dPhi, minRho: r4(cd.minRho), planarLen: cd.planarLen, length: r4(cd.length) })),
      best: { k: geo.best.k, dPhi: geo.best.dPhi, length: r4(geo.best.length) },
      shortest: r4(geo.shortest), arcSum: r4(arcSum), arcErr: r4(arcErr),
      pythSlant: r4(geo.checks.pythSlant), arcCheck: r4(geo.checks.arcCheck),
      cosCheckMax: r4(geo.checks.cosCheckMax), minCheck: r4(geo.checks.minCheck),
      radialCheck: r4(geo.checks.radialCheck), holeReject: geo.checks.holeReject,
      frustumColor, pathColor, sectorColor, endpointColor, vertexColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), circleSegments, meridians, geoSegments, ...flags,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
