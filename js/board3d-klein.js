/**
 * 立体画板「克莱因瓶」（kleinbottle3d · D113 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（克莱因瓶 8 字浸入 / figure-8 immersion of the Klein bottle，
 *   局部坐标 (x,y,z)，中心轴沿 z，r>0 为 8 字中心双重点圆半径）：
 *   α = u/2，s = sin v，s₂ = sin 2v，
 *   ρ(u,v) = r + cos α · sin v − sin α · sin 2v，
 *   z(u,v) = sin α · sin v + cos α · sin 2v，
 *   P(u,v) = (ρ cos u, ρ sin u, z)，参数域 u∈[0,2π]、v∈[0,2π]（单次覆盖）。
 *   记 q(u,v) = (ρ−r, z) = R_α(s, s₂)（R_α 为平面旋转），故每个 u=const 截面
 *   是把标准 8 字曲线 (sin v, sin 2v) 旋转 α=u/2 后置于过轴径向平面所得。
 *   基本粘合：P(u+2π,v) = P(u,−v)，且法向 N(u+2π,v) = −N(u,−v)
 *   （沿 u 绕一周使 v 反射、法向反号 ⇒ 不可定向、无边界的闭曲面，
 *   与 D106 莫比乌斯带「单侧单边界」构成不可定向曲面对照）。
 *   自交双重点圆：v=0 与 v=π 均给 q=(0,0)，即 P(u,0)=P(u,π)=(r cos u, r sin u, 0)；
 *   两分支切向 R_α(1,2) 与 R_α(−1,2) 不平行，是横截自交圆（除该圆外为单射）。
 *   第一基本形式（ê_r,ê_φ,ẑ 柱坐标基，∂_u q = ½J q）：
 *   E = ¼(sin²v + sin²2v) + ρ²，F = −sin³v，G = cos²v + 4cos²2v，
 *   EG − F² > 0 处处成立（r>1 为光滑浸入条件，r=1 在 (u,v)=(0,3π/2) 处退化；
 *   本命令取 r∈[1.5,6] 留出数值余量），面积元 √(EG−F²)。
 *   N = (P_u × P_v)/|P_u×P_v|，第二基本形式 e=P_uu·N、f=P_uv·N、g=P_vv·N，
 *   K = (eg−f²)/(EG−F²)、H = (eG−2fF+gE)/(2(EG−F²))（均以固定步长中心差分独立复算）。
 *   Gauss–Bonnet：克莱因瓶欧拉示性数 χ=0（不可定向），故 ∫∫K dA = 2πχ = 0，
 *   以 128²/256² 二维 Simpson 独立核对；面积同以两级 Simpson 核对。
 *
 * 与既有命令区别：mobius3d（D106 单侧单边界直纹面）、torus3d（可定向闭合环面，
 * χ=0 但可定向）、spherezone3d / ellipsoid3d（可定向正曲率闭曲面）、revolve3d、
 * helicoid3d / catenoid3d / enneper3d / pseudosphere3d（可定向非闭曲面）均不是
 * 不可定向无边界闭曲面；kleinbottle3d 专补「不可定向闭曲面 / 8 字浸入 / 自交双重点圆」
 * 考点。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

/** 参数边界与默认 */
export const KLEIN_R_DEFAULT = 2;
export const KLEIN_R_MIN = 1.5;
export const KLEIN_R_MAX = 6;
export const KLEIN_ULINES_DEFAULT = 10;
export const KLEIN_ULINES_MIN = 3;
export const KLEIN_ULINES_MAX = 32;
export const KLEIN_VLINES_DEFAULT = 6;
export const KLEIN_VLINES_MIN = 2;
export const KLEIN_VLINES_MAX = 16;
export const KLEIN_SECTIONS_DEFAULT = 4;
export const KLEIN_SECTIONS_MIN = 2;
export const KLEIN_SECTIONS_MAX = 12;
export const KLEIN_USTEPS_DEFAULT = 24;
export const KLEIN_USTEPS_MIN = 8;
export const KLEIN_USTEPS_MAX = 96;
export const KLEIN_VSTEPS_DEFAULT = 32;
export const KLEIN_VSTEPS_MIN = 8;
export const KLEIN_VSTEPS_MAX = 96;
export const KLEIN_AREA_CHECK_LO = 128;
export const KLEIN_AREA_CHECK_HI = 256;
export const KLEIN_DIFF_H = 1e-5;
export const KLEIN_CHECK_U = 8;
export const KLEIN_CHECK_V = 8;
export const KLEIN_CHECK_EPS = 1e-6;
export const KLEIN_CURV_TOL = 1e-4;
export const KLEIN_TOTALK_TOL = 1e-4;
export const KLEIN_MODE_DEFAULT = 'both';
export const KLEIN_MODES = Object.freeze(['both', 'surface', 'sections', 'nonorientable']);
export const KLEIN_AXES = Object.freeze(['x', 'y', 'z']);
export const KLEIN_VERTEX_SIZE_DEFAULT = 0.09;
export const KLEIN_VERTEX_SIZE_MIN = 0.01;
export const KLEIN_VERTEX_SIZE_MAX = 1;
export const KLEIN_LABEL_LIFT_DEFAULT = 0.15;
export const KLEIN_COLORS = Object.freeze([
  '#38bdf8', '#f59e0b', '#e11d48', '#16a34a', '#7c3aed', '#64748b', '#222222', '#0ea5e9', '#db2777',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);

/** 局部坐标 (x,y,z) 依轴映射到世界坐标；中心为 center */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/** 8 字截面在径向-竖直平面内的坐标 (ρ−r, z) = R_{u/2}(sin v, sin 2v) */
export function kleinFigure8(u, v) {
  const alpha = u / 2;
  const ca = Math.cos(alpha), sa = Math.sin(alpha);
  const s = Math.sin(v), s2 = Math.sin(2 * v);
  return {
    alpha,
    qr: ca * s - sa * s2,
    qz: sa * s + ca * s2,
    s, s2,
  };
}

/** 逆旋转回标准 8 字曲线 (sin v, sin 2v) 的逐点残差 */
export function kleinFigure8Residual(u, v) {
  const f = kleinFigure8(u, v);
  const ca = Math.cos(f.alpha), sa = Math.sin(f.alpha);
  return Math.hypot(ca * f.qr + sa * f.qz - f.s, -sa * f.qr + ca * f.qz - f.s2);
}

/** 克莱因瓶 8 字浸入参数点 P(u,v) */
export function kleinPoint(r, u, v) {
  const f = kleinFigure8(u, v);
  const rho = r + f.qr;
  return [rho * Math.cos(u), rho * Math.sin(u), f.qz];
}

/** 解析第一基本形式 E/F/G、EG−F² 与面积元 √(EG−F²) */
export function kleinMetric(r, u, v) {
  const f = kleinFigure8(u, v);
  const rho = r + f.qr;
  const s = Math.sin(v), s2 = Math.sin(2 * v), c = Math.cos(v), c2 = Math.cos(2 * v);
  const E = 0.25 * (s * s + s2 * s2) + rho * rho;
  const F = -s * s * s;
  const G = c * c + 4 * c2 * c2;
  const den = E * G - F * F;
  return { E, F, G, den, areaDensity: Math.sqrt(den), rho, z: f.qz };
}

/** 柱坐标分量 (沿 ê_r, ê_φ, ẑ) 转世界坐标 */
function cylToWorld(cu, su, cr, cp, cz) {
  return [cr * cu - cp * su, cr * su + cp * cu, cz];
}

/** 解析切向、二阶偏导、单位法向与第一/第二基本形式、H/K（柱坐标解析展开） */
export function kleinFrame(r, u, v) {
  const f = kleinFigure8(u, v);
  const rho = r + f.qr, z = f.qz;
  const cu = Math.cos(u), su = Math.sin(u);
  const ca = Math.cos(f.alpha), sa = Math.sin(f.alpha);
  const s = Math.sin(v), s2 = Math.sin(2 * v), c = Math.cos(v), c2 = Math.cos(2 * v);
  // 一阶：∂_u q = ½J q ⇒ ∂_u ρ = −z/2、∂_u z = (ρ−r)/2；∂_v q = R_α(c, 2c2) ⇒ (wr, wz)
  const wr = ca * c - sa * 2 * c2;
  const wz = sa * c + ca * 2 * c2;
  const Pu = cylToWorld(cu, su, -0.5 * z, rho, 0.5 * f.qr);
  const Pv = cylToWorld(cu, su, wr, 0, wz);
  // 二阶：∂_uu q = −¼q、∂_uv q = ½J R_α(c,2c2)、∂_vv q = R_α(−s,−4s2)
  const Puu = cylToWorld(cu, su, -0.25 * f.qr - rho, -z, -0.25 * z);
  const Puv = cylToWorld(cu, su, -0.5 * wz, wr, 0.5 * wr);
  const Pvv = cylToWorld(cu, su, -ca * s + 4 * sa * s2, 0, -sa * s - 4 * ca * s2);
  const nRaw = cross3(Pu, Pv);
  const N = mul3(nRaw, 1 / norm3(nRaw));
  const metric = kleinMetric(r, u, v);
  const e = dot3(Puu, N), ff = dot3(Puv, N), g = dot3(Pvv, N);
  const H = (e * metric.G - 2 * ff * metric.F + g * metric.E) / (2 * metric.den);
  const K = (e * g - ff * ff) / metric.den;
  return { P: kleinPoint(r, u, v), Pu, Pv, Puu, Puv, Pvv, N, e, f: ff, g, H, K, ...metric };
}

/** 固定步长中心差分独立复算第一/第二基本形式与 H/K（不复用解析 e/f/g） */
export function kleinCurvatureFD(r, u, v, h = KLEIN_DIFF_H) {
  const P = kleinPoint(r, u, v);
  const Pu = mul3(sub3(kleinPoint(r, u + h, v), kleinPoint(r, u - h, v)), 1 / (2 * h));
  const Pv = mul3(sub3(kleinPoint(r, u, v + h), kleinPoint(r, u, v - h)), 1 / (2 * h));
  const Puu = mul3(add3(sub3(kleinPoint(r, u + h, v), mul3(P, 2)), kleinPoint(r, u - h, v)), 1 / (h * h));
  const Pvv = mul3(add3(sub3(kleinPoint(r, u, v + h), mul3(P, 2)), kleinPoint(r, u, v - h)), 1 / (h * h));
  const Puv = mul3(
    sub3(sub3(kleinPoint(r, u + h, v + h), kleinPoint(r, u + h, v - h)),
      sub3(kleinPoint(r, u - h, v + h), kleinPoint(r, u - h, v - h))),
    1 / (4 * h * h)
  );
  const N = mul3(cross3(Pu, Pv), 1 / norm3(cross3(Pu, Pv)));
  const E = dot3(Pu, Pu), F = dot3(Pu, Pv), G = dot3(Pv, Pv);
  const e = dot3(Puu, N), f = dot3(Puv, N), g = dot3(Pvv, N);
  const den = E * G - F * F;
  return {
    e, f, g, H: (e * G - 2 * f * F + g * E) / (2 * den), K: (e * g - f * f) / den,
    E, F, G, den, N, Pu, Pv,
  };
}

/** 不可定向粘合恒等式：P(u+2π,v)=P(u,−v) 且 N(u+2π,v)=−N(u,−v) */
export function kleinNonorientResidual(r, u, v) {
  const p1 = kleinPoint(r, u + TAU, v), p2 = kleinPoint(r, u, -v);
  const n1 = kleinFrame(r, u + TAU, v).N, n2 = kleinFrame(r, u, -v).N;
  return {
    pointErr: norm3(sub3(p1, p2)),
    normalErr: norm3(add3(n1, n2)),
  };
}

/** 自交双重点圆：P(u,0) = P(u,π) = (r cos u, r sin u, 0) */
export function kleinDoubleCircleGap(r, u) {
  return norm3(sub3(kleinPoint(r, u, 0), kleinPoint(r, u, Math.PI)));
}

/** 复合 Simpson 一维积分（步数须为偶数） */
function simpson1(fn, lo, hi, steps) {
  const h = (hi - lo) / steps;
  let sum = fn(lo) + fn(hi);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * fn(lo + i * h);
  return sum * h / 3;
}

/** 二维 Simpson 面积（单次覆盖 u∈[0,2π]、v∈[0,2π]，与用户网格密度解耦） */
export function kleinSimpsonArea(r, steps = KLEIN_AREA_CHECK_HI) {
  return simpson1(
    (u) => simpson1((v) => kleinMetric(r, u, v).areaDensity, 0, TAU, steps),
    0, TAU, steps
  );
}

/** 二维 Simpson 总曲率 ∫∫K dA（Gauss–Bonnet：χ=0 ⇒ 应趋近 0） */
export function kleinSimpsonTotalCurvature(r, steps = KLEIN_AREA_CHECK_HI) {
  return simpson1(
    (u) => simpson1(
      (v) => kleinCurvatureFD(r, u, v).K * kleinMetric(r, u, v).areaDensity,
      0, TAU, steps
    ),
    0, TAU, steps
  );
}

/**
 * 纯几何解：克莱因瓶 kleinbottle3d。
 * 返回 { ok, r, axis, center, mode, ..., area, totalCurvature, checks, ... }。
 */
export function kleinGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c0 = cmd;

  const center = c0.center === undefined ? [0, 0, 0] : parseCenter(c0.center);
  if (center === null) return { ok: false, error: 'center 需为三维点' };

  const axis = c0.axis === undefined ? 'z' : c0.axis;
  if (typeof axis !== 'string' || !KLEIN_AXES.includes(axis)) return { ok: false, error: 'axis 需为 x/y/z' };

  const mode = c0.mode === undefined ? KLEIN_MODE_DEFAULT : c0.mode;
  if (typeof mode !== 'string' || !KLEIN_MODES.includes(mode)) return { ok: false, error: 'mode 需为 both/surface/sections/nonorientable' };

  const readRange = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isFinite(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max}` };
    }
    return { ok: true, val };
  };
  const r = readRange('r', KLEIN_R_DEFAULT, KLEIN_R_MIN, KLEIN_R_MAX);
  if (!r.ok) return r;

  const intParam = (key, def, min, max) => {
    const val = c0[key] === undefined ? def : num(c0[key]);
    if (val === null || !Number.isInteger(val) || val < min || val > max) {
      return { ok: false, error: `${key} 需为 ${min}~${max} 整数` };
    }
    return { ok: true, val };
  };
  const uLines = intParam('uLines', KLEIN_ULINES_DEFAULT, KLEIN_ULINES_MIN, KLEIN_ULINES_MAX);
  if (!uLines.ok) return uLines;
  const vLines = intParam('vLines', KLEIN_VLINES_DEFAULT, KLEIN_VLINES_MIN, KLEIN_VLINES_MAX);
  if (!vLines.ok) return vLines;
  const sectionCount = intParam('sectionCount', KLEIN_SECTIONS_DEFAULT, KLEIN_SECTIONS_MIN, KLEIN_SECTIONS_MAX);
  if (!sectionCount.ok) return sectionCount;
  const uSteps = intParam('uSteps', KLEIN_USTEPS_DEFAULT, KLEIN_USTEPS_MIN, KLEIN_USTEPS_MAX);
  if (!uSteps.ok) return uSteps;
  const vSteps = intParam('vSteps', KLEIN_VSTEPS_DEFAULT, KLEIN_VSTEPS_MIN, KLEIN_VSTEPS_MAX);
  if (!vSteps.ok) return vSteps;
  if (uSteps.val % 2 !== 0 || vSteps.val % 2 !== 0) return { ok: false, error: 'uSteps/vSteps 需为偶数（Simpson 积分）' };

  const R = r.val;

  // 逐内部网格点：解析度量/法向、差分曲率、8 字截面、不可定向粘合、自交圆
  let metricErr = 0, normalErr = 0, curvErr = 0, fig8Err = 0, nonorientErr = 0, doubleErr = 0;
  let kMin = Infinity, kMax = -Infinity, hMin = Infinity, hMax = -Infinity;
  for (let i = 0; i <= KLEIN_CHECK_U; i++) {
    const u = TAU * i / KLEIN_CHECK_U;
    doubleErr = Math.max(doubleErr, kleinDoubleCircleGap(R, u) / R);
    for (let j = 0; j <= KLEIN_CHECK_V; j++) {
      const v = TAU * j / KLEIN_CHECK_V;
      const fr = kleinFrame(R, u, v);
      const fd = kleinCurvatureFD(R, u, v);
      metricErr = Math.max(metricErr,
        Math.abs(fd.E - fr.E) / fr.E,
        Math.abs(fd.F - fr.F) / Math.max(1, Math.abs(fr.F)),
        Math.abs(fd.G - fr.G) / fr.G,
        Math.abs(fr.den - (fr.E * fr.G - fr.F * fr.F)) / fr.den,
        Math.abs(fr.areaDensity - Math.sqrt(fr.den)) / fr.areaDensity);
      normalErr = Math.max(normalErr, Math.abs(norm3(fr.N) - 1),
        Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu),
        Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv));
      curvErr = Math.max(curvErr,
        Math.abs(fd.e - fr.e) / Math.max(1, Math.abs(fr.e)),
        Math.abs(fd.f - fr.f) / Math.max(1, Math.abs(fr.f)),
        Math.abs(fd.g - fr.g) / Math.max(1, Math.abs(fr.g)),
        Math.abs(fd.H - fr.H) / Math.max(1, Math.abs(fr.H)),
        Math.abs(fd.K - fr.K) / Math.max(1, Math.abs(fr.K)));
      fig8Err = Math.max(fig8Err, kleinFigure8Residual(u, v));
      const no = kleinNonorientResidual(R, u, v);
      nonorientErr = Math.max(nonorientErr, no.pointErr / R, no.normalErr);
      kMin = Math.min(kMin, fd.K);
      kMax = Math.max(kMax, fd.K);
      hMin = Math.min(hMin, fd.H);
      hMax = Math.max(hMax, fd.H);
    }
  }

  // 面积与总曲率：128²/256² 二维 Simpson 收敛，χ=0 ⇒ ∫∫K dA→0
  const areaLo = kleinSimpsonArea(R, KLEIN_AREA_CHECK_LO);
  const area = kleinSimpsonArea(R, KLEIN_AREA_CHECK_HI);
  const totalCurvLo = kleinSimpsonTotalCurvature(R, KLEIN_AREA_CHECK_LO);
  const totalCurvature = kleinSimpsonTotalCurvature(R, KLEIN_AREA_CHECK_HI);
  const areaErr = Math.abs(area - areaLo) / area;
  const totalCurvErr = Math.abs(totalCurvature - totalCurvLo) / area;
  const eulerErr = Math.abs(totalCurvature) / area;

  const checks = {
    metricErr, normalErr, curvErr, fig8Err, nonorientErr, doubleErr, areaErr, totalCurvErr, eulerErr,
  };
  for (const [key, val] of Object.entries(checks)) {
    const limit = key === 'curvErr' ? KLEIN_CURV_TOL
      : key === 'areaErr' || key === 'totalCurvErr' || key === 'eulerErr' ? KLEIN_TOTALK_TOL
        : KLEIN_CHECK_EPS;
    if (!Number.isFinite(val) || val > limit) return { ok: false, error: `守恒校验失败：${key}=${val} 超出容差` };
  }

  return {
    ok: true, r: R, axis, center, mode,
    uLines: uLines.val, vLines: vLines.val, sectionCount: sectionCount.val,
    uSteps: uSteps.val, vSteps: vSteps.val,
    area, areaLo, totalCurvature, totalCurvLo, kMin, kMax, hMin, hMax,
    checks,
  };
}

export function resolveKleinBottle3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'sectionColor', 'closedColor', 'doubleColor', 'axisColor',
    'frameColor', 'pointColor', 'labelColor', 'flipColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = kleinGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? KLEIN_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < KLEIN_VERTEX_SIZE_MIN || vertexSize > KLEIN_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${KLEIN_VERTEX_SIZE_MIN}~${KLEIN_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? KLEIN_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }
  const frameScale = cmd0.frameScale === undefined ? 0.6 : num(cmd0.frameScale);
  if (frameScale === null || frameScale < 0.1 || frameScale > 3) {
    return { ok: false, error: 'frameScale 需为 0.1~3' };
  }
  const frameU = cmd0.frameU === undefined ? 0 : num(cmd0.frameU);
  if (frameU === null || !Number.isFinite(frameU) || frameU < 0 || frameU > TAU) {
    return { ok: false, error: 'frameU 需为 0~2π' };
  }
  const frameV = cmd0.frameV === undefined ? 0.6 : num(cmd0.frameV);
  if (frameV === null || !Number.isFinite(frameV) || frameV < 0 || frameV > TAU) {
    return { ok: false, error: 'frameV 需为 0~2π' };
  }

  const modeDefaults = {
    asSurface: geo.mode !== 'sections' && geo.mode !== 'nonorientable',
    asSections: geo.mode === 'both' || geo.mode === 'sections',
    asClosedCurves: geo.mode !== 'nonorientable',
    asDoubleCurve: geo.mode !== 'nonorientable',
    asAxis: true,
    asFrame: geo.mode === 'both',
    asNonorient: geo.mode === 'both' || geo.mode === 'nonorientable',
    asPoints: geo.mode !== 'surface',
    asLabels: geo.mode === 'both',
    asReadouts: geo.mode === 'both',
  };
  const flags = {};
  for (const [f, def] of Object.entries(modeDefaults)) {
    if (cmd0[f] === undefined) { flags[f] = def; continue; }
    if (typeof cmd0[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = cmd0[f];
  }

  const prefix = cmd0.id === undefined ? 'kleinbottle3d' : cmd0.id;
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

  const pal = KLEIN_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const sectionColor = color(cmd0.sectionColor !== undefined ? cmd0.sectionColor : colors[1], pal[1]);
  const closedColor = color(cmd0.closedColor !== undefined ? cmd0.closedColor : colors[2], pal[2]);
  const doubleColor = color(cmd0.doubleColor !== undefined ? cmd0.doubleColor : colors[3], pal[3]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[4], pal[4]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[5], pal[5]);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[6], pal[6]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[7], DEFAULT_LABEL_COLOR);
  const flipColor = color(cmd0.flipColor !== undefined ? cmd0.flipColor : colors[8], pal[8]);
  const lineOpacity = opacity(cmd0.opacity);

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
  const { r, axis, center, uLines, vLines, sectionCount, uSteps, vSteps } = geo;
  const W = (x, y, z) => localToWorld(axis, center, x, y, z);
  const surf = (u, v) => r4Vec(W(...kleinPoint(r, u, v)));

  // 单次覆盖参数网：u=const 的 8 字闭合截面（v 走 0~2π）+ v=const 的弧（u 走 0~2π）
  if (flags.asSurface) {
    for (let k = 0; k < uLines; k++) {
      const u0 = TAU * k / uLines;
      for (let j = 0; j < vSteps; j++) {
        const vA = TAU * j / vSteps, vB = TAU * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_mu_${k}_${j}`.slice(0, 64)), surf(u0, vA), surf(u0, vB), surfaceColor));
      }
    }
    for (let k = 0; k < vLines; k++) {
      const vk = TAU * (k + 0.5) / vLines;
      for (let i = 0; i < uSteps; i++) {
        const uA = TAU * i / uSteps, uB = TAU * (i + 1) / uSteps;
        items.push(mkLine(nextId(`${stem}_mv_${k}_${i}`.slice(0, 64)), surf(uA, vk), surf(uB, vk), surfaceColor));
      }
    }
  }

  // 高亮 8 字截面（异色）：展示每个 u=const 截面即旋转 α=u/2 的标准 8 字曲线
  if (flags.asSections) {
    for (let k = 0; k < sectionCount; k++) {
      const u0 = TAU * k / sectionCount;
      for (let j = 0; j < vSteps; j++) {
        const vA = TAU * j / vSteps, vB = TAU * (j + 1) / vSteps;
        items.push(mkLine(nextId(`${stem}_sec_${k}_${j}`.slice(0, 64)), surf(u0, vA), surf(u0, vB), sectionColor));
      }
    }
  }

  // 闭合 v=const 曲线对：v∈(0,π) 与 −v 拼成 u 跨度 4π 的单条闭合线（无重影）
  if (flags.asClosedCurves) {
    const half = uSteps;
    for (let k = 0; k < vLines; k++) {
      const vk = Math.PI * (k + 0.5) / vLines;
      for (let i = 0; i < 2 * half; i++) {
        const tA = 2 * TAU * i / (2 * half), tB = 2 * TAU * (i + 1) / (2 * half);
        items.push(mkLine(nextId(`${stem}_cl_${k}_${i}`.slice(0, 64)), surf(tA, vk), surf(tB, vk), closedColor));
      }
    }
  }

  // 自交双重点圆 C: P(u,0)=P(u,π)=(r cos u, r sin u, 0)
  if (flags.asDoubleCurve) {
    for (let i = 0; i < uSteps; i++) {
      const uA = TAU * i / uSteps, uB = TAU * (i + 1) / uSteps;
      items.push(mkLine(nextId(`${stem}_dc_${i}`.slice(0, 64)), surf(uA, 0), surf(uB, 0), doubleColor));
    }
  }

  // 中心轴与原点
  const zSpan = r + 1.5;
  if (flags.asAxis) {
    items.push(mkLine(nextId(`${stem}_ax`.slice(0, 64)), r4Vec(W(0, 0, -zSpan)), r4Vec(W(0, 0, zSpan)), axisColor));
    items.push(mkPoint(nextId(`${stem}_O`.slice(0, 64)), r4Vec(W(0, 0, 0)), axisColor, vertexSize));
  }

  // (frameU, frameV) 处正交化活动标架
  const fr = kleinFrame(r, frameU, frameV);
  const frameBase = surf(frameU, frameV);
  if (flags.asFrame) {
    const eu = mul3(fr.Pu, 1 / norm3(fr.Pu));
    const vOrth = sub3(fr.Pv, mul3(eu, dot3(fr.Pv, eu)));
    const ev = mul3(vOrth, 1 / norm3(vOrth));
    for (const [tag, dir] of [['u', eu], ['v', ev], ['n', fr.N]]) {
      const tip = r4Vec(W(
        fr.P[0] + frameScale * dir[0],
        fr.P[1] + frameScale * dir[1],
        fr.P[2] + frameScale * dir[2]
      ));
      items.push(mkLine(nextId(`${stem}_f${tag}`.slice(0, 64)), frameBase, tip, frameColor));
    }
  }

  // 不可定向性示意：P(u+2π,v)=P(u,−v) 的两分支法向 N 与 −N（异色对顶箭头）
  const no = kleinNonorientResidual(r, frameU, frameV);
  const flipPoint = surf(frameU, -frameV);
  const n1 = kleinFrame(r, frameU + TAU, frameV).N;
  const n2 = kleinFrame(r, frameU, -frameV).N;
  if (flags.asNonorient) {
    const base = flipPoint;
    const tipPlus = r4Vec(W(
      kleinPoint(r, frameU, -frameV)[0] + frameScale * n1[0],
      kleinPoint(r, frameU, -frameV)[1] + frameScale * n1[1],
      kleinPoint(r, frameU, -frameV)[2] + frameScale * n1[2]
    ));
    const tipMinus = r4Vec(W(
      kleinPoint(r, frameU, -frameV)[0] + frameScale * n2[0],
      kleinPoint(r, frameU, -frameV)[1] + frameScale * n2[1],
      kleinPoint(r, frameU, -frameV)[2] + frameScale * n2[2]
    ));
    items.push(mkLine(nextId(`${stem}_nplus`.slice(0, 64)), base, tipPlus, flipColor));
    items.push(mkLine(nextId(`${stem}_nminus`.slice(0, 64)), base, tipMinus, sectionColor));
    items.push(mkLine(nextId(`${stem}_vflip`.slice(0, 64)), frameBase, base, doubleColor));
  }

  // 特征点：标架基点 F、翻转对应点 F′、双重点圆代表 D、原点 O
  const featurePts = [
    { tag: 'F', pos: frameBase },
    { tag: 'Fp', pos: flipPoint },
    { tag: 'D', pos: surf(frameU, 0) },
    { tag: 'E', pos: surf(frameU + Math.PI, 0) },
  ];
  if (flags.asPoints) {
    for (const fp of featurePts) {
      items.push(mkPoint(nextId(`${stem}_${fp.tag}`.slice(0, 64)), fp.pos, pointColor, vertexSize));
    }
  }

  const lift = (q0, n) => {
    const q = q0.slice();
    q[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += labelLift * n;
    return r4Vec(q);
  };
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lF`.slice(0, 64)), `标架基点 P(u=${r4(frameU)},v=${r4(frameV)})，E=¼(sin²v+sin²2v)+ρ²、F=−sin³v`, lift(featurePts[0].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lFp`.slice(0, 64)), `不可定向 P(u+2π,v)=P(u,−v)，N(u+2π,v)=−N(u,−v)（残差 ${no.normalErr.toExponential(1)}）`, lift(featurePts[1].pos, 1)));
    items.push(mkLabel(nextId(`${stem}_lD`.slice(0, 64)), `自交双重点圆 P(u,0)=P(u,π)=(r cos u,r sin u,0)，r=${r4(r)}`, lift(featurePts[2].pos, 1)));
  }

  if (flags.asReadouts) {
    const base = r4Vec(W(r + 1.2, 0, zSpan + 0.5));
    const at = (n) => lift(base, n);
    items.push(mkLabel(nextId(`${stem}_rtitle`), `克莱因瓶 8 字浸入 P(u,v)=((r+cos(u/2)sin v−sin(u/2)sin2v)cos u, (r+cos(u/2)sin v−sin(u/2)sin2v)sin u, sin(u/2)sin v+cos(u/2)sin2v)（r=${r4(r)}、轴=${axis}）`, at(0)));
    items.push(mkLabel(nextId(`${stem}_rfig8`), `每个 u=const 截面为旋转 α=u/2 的标准 8 字曲线 (sin v,sin 2v)：q(u,v)=R_{u/2}(sin v,sin 2v)`, at(1)));
    items.push(mkLabel(nextId(`${stem}_rmetric`), `第一基本形式 E=¼(sin²v+sin²2v)+ρ²、F=−sin³v、G=cos²v+4cos²2v，EG−F²>0 处处正则`, at(2)));
    items.push(mkLabel(nextId(`${stem}_rnonorient`), `不可定向无边界闭曲面（χ=0），与 D106 莫比乌斯带单侧单边界对照；沿 u 一周法向反号`, at(3)));
    items.push(mkLabel(nextId(`${stem}_rdouble`), `唯一自交集合为横截双重点圆 P(u,0)=P(u,π)=(r cos u,r sin u,0)，其余点单射`, at(4)));
    items.push(mkLabel(nextId(`${stem}_rgauss`), `Gauss–Bonnet ∫∫K dA=2πχ=0（256² Simpson=${r4(geo.totalCurvature)}），K∈[${r4(geo.kMin)},${r4(geo.kMax)}]、H∈[${r4(geo.hMin)},${r4(geo.hMax)}]`, at(5)));
    items.push(mkLabel(nextId(`${stem}_rarea`), `单次覆盖面积 A=${r4(geo.area)}（128² Simpson=${r4(geo.areaLo)}）；度量/法向/差分曲率/8 字/不可定向/自交圆/面积/总曲率逐项原子校验（最大残差=${Math.max(...Object.values(geo.checks)).toExponential(1)}）`, at(6)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, r: r4(r), axis, center: r4Vec(center), mode: geo.mode,
      uLines, vLines, sectionCount, uSteps, vSteps,
      frameU: r4(frameU), frameV: r4(frameV), frameScale: r4(frameScale),
      area: r4(geo.area), areaLo: r4(geo.areaLo),
      totalCurvature: r4(geo.totalCurvature), totalCurvLo: r4(geo.totalCurvLo),
      kMin: r4(geo.kMin), kMax: r4(geo.kMax), hMin: r4(geo.hMin), hMax: r4(geo.hMax),
      nonorientPointErr: +no.pointErr.toExponential(2), nonorientNormalErr: +no.normalErr.toExponential(2),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([key, v]) => [key, typeof v === 'number' ? +v.toExponential(2) : v])),
      surfaceColor, sectionColor, closedColor, doubleColor, axisColor, frameColor,
      pointColor, labelColor, flipColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), labelLift: r4(labelLift), flags: { ...flags },
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
