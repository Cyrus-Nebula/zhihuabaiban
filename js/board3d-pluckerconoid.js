/**
 * 立体画板「Plücker 锥面 / Plücker conoid · 直纹三次曲面」（pluckerconoid3d · D130 增量）。
 *
 * 与前序纯函数几何模块同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity / parseCenter。
 *
 * 几何口径（水平直母线绕 z 轴旋转并作倍频简谐升降所成的右锥面 right conoid）：
 *   P(u,v) = (a·v·cos u, a·v·sin u, c·sin(f·u))，u∈[0,2π)，v∈[−1,1]；
 *   a>0 为水平半展（直母线长 2a），2c 为锥面宽度（z∈[−c,c]），f∈{1..6} 为折数。
 *   f=2 即经典 Plücker 锥面（圆柱坐标 z=c·sin2φ，三次代数曲面 (x²+y²)z−2cxy=0，
 *   有限二重直线 d 为 z 轴，无穷远有一条准线，x/y 轴为中央直母线）。
 *
 * 核心结构不变式（全部纳入纯函数原子校验）：
 *   1. 直纹性：P_vv≡0，每条 u=const 的 v 曲线是水平直线段（过 z 轴于 (0,0,c·sin(f·u))）；
 *   2. 正交坐标网：F=P_u·P_v≡0；分布参数 δ(u)=c·f·cos(f·u)（|P_v|=a 归一化）；
 *   3. 第一基本形式 E=a²v²+δ²、G=a²，K=−δ²/E²≤0，H=e/(2E)，
 *      其中 e=a·c·f·v·[f·sin(f·u)+cos(f·u)·sin(2u)]/√E，第二基本形式 g≡0；
 *   4. 隐式：令 (x+iy)^f = R_f + i·I_f，则 (x²+y²)^f·z² − c²·I_f² = 0；
 *      当 f=2 退化为经典三次隐式 (x²+y²)z − 2cxy = 0；
 *   5. 扭母线 torsal generators：cos(f·u)=0 即 u_k=(π/2+kπ)/f（k=0..2f−1），
 *      此时 δ=0、K=0，切平面恒为水平面 z=±c，与曲面沿整条直母线相切；
 *   6. 柱面截线：x²+y²=R² 上 z=c·sin(f·u)，在柱面展开 (ξ=Ru,η=z) 为振幅 c、
 *      波长 2πR/f 的正弦曲线（f=2 时波长 πR）；
 *   7. 对称性：P(−u,−v)=(−x,−y,−z)（恒等），P(u+π,v)=(−x,−y,(−1)^f·z)；
 *   8. 面积两级中点积分 + Richardson 与「内层解析 + 外层 Simpson」交叉核对。
 *   与正螺旋面 helicoid3d（直纹极小曲面 H≡0）、Whitney 伞 whitneyumbrella3d、
 *   Dupin 圆纹曲面 dupincyclide3d 及 2D 正弦曲线严格区分。
 */
import { num, isId, clamp, r4, color, opacity, parseCenter } from './board3d-common.js';
export { num } from './board3d-common.js';

const DEFAULT_LABEL_COLOR = '#222222';
const TAU = 2 * Math.PI;

export const CONOID_A_DEFAULT = 1.2;
export const CONOID_A_MIN = 0.3;
export const CONOID_A_MAX = 4;
export const CONOID_C_DEFAULT = 0.9;
export const CONOID_C_MIN = 0.1;
export const CONOID_C_MAX = 3;
export const CONOID_FOLDS_DEFAULT = 2;
export const CONOID_FOLDS_MIN = 1;
export const CONOID_FOLDS_MAX = 6;
export const CONOID_U_LINES_DEFAULT = 14;
export const CONOID_U_LINES_MIN = 3;
export const CONOID_U_LINES_MAX = 48;
export const CONOID_V_LINES_DEFAULT = 5;
export const CONOID_V_LINES_MIN = 3;
export const CONOID_V_LINES_MAX = 24;
export const CONOID_U_STEPS_DEFAULT = 48;
export const CONOID_U_STEPS_MIN = 8;
export const CONOID_U_STEPS_MAX = 128;
export const CONOID_FRAME_U_DEFAULT = 0.6;
export const CONOID_FRAME_V_DEFAULT = 0.8;
export const CONOID_FRAME_SCALE_DEFAULT = 0.35;
export const CONOID_FRAME_SCALE_MIN = 0.1;
export const CONOID_FRAME_SCALE_MAX = 2;
export const CONOID_QUAD_LO = 128;
export const CONOID_QUAD_HI = 256;
export const CONOID_SECTION_RADIUS_DEFAULT = 1;
export const CONOID_SECTION_RADIUS_MIN = 0.05;
export const CONOID_SECTION_RADIUS_MAX = 4;
export const CONOID_DIFF_H = 1e-4;
export const CONOID_DERIV_TOL = 3e-4;
export const CONOID_CURV_TOL = 2e-2;
export const CONOID_ORTHO_TOL = 1e-9;
export const CONOID_RULED_TOL = 1e-10;
export const CONOID_IMPLICIT_TOL = 1e-8;
export const CONOID_SYMM_TOL = 1e-9;
export const CONOID_AREA_TOL = 1e-4;
export const CONOID_MODE_DEFAULT = 'both';
export const CONOID_MODES = Object.freeze(['both', 'surface', 'generators', 'features']);
export const CONOID_AXES = Object.freeze(['x', 'y', 'z']);
export const CONOID_VERTEX_SIZE_DEFAULT = 0.09;
export const CONOID_VERTEX_SIZE_MIN = 0.01;
export const CONOID_VERTEX_SIZE_MAX = 1;
export const CONOID_LABEL_LIFT_DEFAULT = 0.15;
export const CONOID_COLORS = Object.freeze([
  '#38bdf8', '#e11d48', '#22c55e', '#f59e0b', '#7c3aed', '#64748b', '#222222', '#0ea5e9', '#d97706',
]);

const r4Vec = (p) => p.map((x) => r4(clamp(x)));
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const wrap01 = (x) => {
  let t = x % TAU;
  if (t < 0) t += TAU;
  return t;
};

/** 局部坐标 (x,y,z) 依轴映射到世界坐标（二重直线为局部 z 轴） */
function localToWorld(axis, center, x, y, z) {
  if (axis === 'x') return [center[0] + z, center[1] + x, center[2] + y];
  if (axis === 'y') return [center[0] + y, center[1] + z, center[2] + x];
  return [center[0] + x, center[1] + y, center[2] + z];
}

/** 参数点与一、二阶解析偏导 */
export function conoidPoint(a, c, f, u, v) {
  return [a * v * Math.cos(u), a * v * Math.sin(u), c * Math.sin(f * u)];
}
export function conoidPartialU(a, c, f, u, v) {
  return [-a * v * Math.sin(u), a * v * Math.cos(u), c * f * Math.cos(f * u)];
}
export function conoidPartialV(a, c, f, u, v) {
  return [a * Math.cos(u), a * Math.sin(u), 0];
}
export function conoidPartialUU(a, c, f, u, v) {
  return [-a * v * Math.cos(u), -a * v * Math.sin(u), -c * f * f * Math.sin(f * u)];
}
export function conoidPartialUV(a, c, f, u, v) {
  return [-a * Math.sin(u), a * Math.cos(u), 0];
}
export function conoidPartialVV(a, c, f, u, v) {
  return [0, 0, 0];
}

/** 中心差分一、二阶偏导（P 对任意 v∈R 有定义，无需边界处理） */
export function conoidPartialUFD(a, c, f, u, v, h = CONOID_DIFF_H) {
  return mul3(sub3(conoidPoint(a, c, f, u + h, v), conoidPoint(a, c, f, u - h, v)), 1 / (2 * h));
}
export function conoidPartialVFD(a, c, f, u, v, h = CONOID_DIFF_H) {
  return mul3(sub3(conoidPoint(a, c, f, u, v + h), conoidPoint(a, c, f, u, v - h)), 1 / (2 * h));
}
export function conoidSecondFD(a, c, f, u, v, h = CONOID_DIFF_H) {
  const p = conoidPoint(a, c, f, u, v);
  const puu = mul3(add3(sub3(conoidPoint(a, c, f, u + h, v), mul3(p, 2)), conoidPoint(a, c, f, u - h, v)), 1 / (h * h));
  const pvv = mul3(add3(sub3(conoidPoint(a, c, f, u, v + h), mul3(p, 2)), conoidPoint(a, c, f, u, v - h)), 1 / (h * h));
  const puv = mul3(
    sub3(sub3(conoidPoint(a, c, f, u + h, v + h), conoidPoint(a, c, f, u + h, v - h)),
      sub3(conoidPoint(a, c, f, u - h, v + h), conoidPoint(a, c, f, u - h, v - h))),
    1 / (4 * h * h)
  );
  return { puu, puv, pvv };
}

/** 直纹面分布参数 δ(u)=c·f·cos(f·u)（|P_v|=a 归一化） */
export function conoidDistribution(a, c, f, u) {
  return c * f * Math.cos(f * u);
}

/** 正交坐标网检验：F=P_u·P_v 应恒为 0 */
export function conoidOrthogonality(a, c, f, u, v) {
  return Math.abs(dot3(conoidPartialU(a, c, f, u, v), conoidPartialV(a, c, f, u, v)));
}

/** 直纹性检验：P_vv≡0 且 P(u,v) 沿 v 线性 */
export function conoidRuledResidual(a, c, f, u, v) {
  const p0 = conoidPoint(a, c, f, u, 0);
  const pv = conoidPartialV(a, c, f, u, v);
  const lin = add3(p0, mul3(pv, v));
  const p = conoidPoint(a, c, f, u, v);
  return Math.max(norm3(conoidPartialVV(a, c, f, u, v)), norm3(sub3(p, lin)));
}

export function conoidFirstForm(a, c, f, u, v) {
  const pu = conoidPartialU(a, c, f, u, v);
  const pv = conoidPartialV(a, c, f, u, v);
  return { E: dot3(pu, pu), F: dot3(pu, pv), G: dot3(pv, pv) };
}
export function conoidNormal(a, c, f, u, v) {
  const n = cross3(conoidPartialU(a, c, f, u, v), conoidPartialV(a, c, f, u, v));
  const L = norm3(n) || 1;
  return mul3(n, 1 / L);
}
export function conoidSecondForm(a, c, f, u, v) {
  const N = conoidNormal(a, c, f, u, v);
  return {
    e: dot3(N, conoidPartialUU(a, c, f, u, v)),
    f: dot3(N, conoidPartialUV(a, c, f, u, v)),
    g: dot3(N, conoidPartialVV(a, c, f, u, v)),
  };
}
export function conoidCurvature(a, c, f, u, v) {
  const { E, F, G } = conoidFirstForm(a, c, f, u, v);
  const { e, f: s, g } = conoidSecondForm(a, c, f, u, v);
  const den = E * G - F * F;
  return { H: (e * G - 2 * s * F + g * E) / (2 * den), K: (e * g - s * s) / den };
}
/** 独立中心差分曲率（不复用解析一/二阶导），交叉核对解析 H/K */
export function conoidCurvatureFD(a, c, f, u, v, h = CONOID_DIFF_H) {
  const pu = conoidPartialUFD(a, c, f, u, v, h);
  const pv = conoidPartialVFD(a, c, f, u, v, h);
  const { puu, puv, pvv } = conoidSecondFD(a, c, f, u, v, h);
  const E = dot3(pu, pu), F = dot3(pu, pv), G = dot3(pv, pv);
  const n = cross3(pu, pv);
  const L = norm3(n) || 1;
  const N = mul3(n, 1 / L);
  const e = dot3(N, puu), s = dot3(N, puv), g = dot3(N, pvv);
  const den = E * G - F * F;
  return { H: (e * G - 2 * s * F + g * E) / (2 * den), K: (e * g - s * s) / den };
}

/** 复数 (x+iy)^f 的实部与虚部（De Moivre 迭代，f 为正整数） */
export function conoidComplexPower(x, y, f) {
  let re = 1, im = 0;
  for (let k = 0; k < f; k++) {
    const nr = re * x - im * y;
    const ni = re * y + im * x;
    re = nr;
    im = ni;
  }
  return { re, im };
}

/** 通用隐式相对残差：(x²+y²)^f·z² − c²·[Im((x+iy)^f)]² = 0 */
export function conoidImplicitResidual(a, c, f, p) {
  const [x, y, z] = p;
  const s = x * x + y * y;
  const lhs = Math.pow(s, f) * z * z;
  const { im } = conoidComplexPower(x, y, f);
  const rhs = c * c * im * im;
  return Math.abs(lhs - rhs) / Math.max(1e-9, Math.abs(lhs) + Math.abs(rhs));
}

/** 经典 f=2 Plücker 锥面的三次隐式残差：(x²+y²)z − 2cxy = 0 */
export function conoidCubicResidual(a, c, p) {
  const [x, y, z] = p;
  const lhs = (x * x + y * y) * z;
  const rhs = 2 * c * x * y;
  return Math.abs(lhs - rhs) / Math.max(1e-9, Math.abs(lhs) + Math.abs(rhs));
}

/** 对称性残差：S1 P(−u,−v)=(−x,y,−z)（绕 y 轴旋转 π）；S2 P(u+π,v)=(−x,−y,(−1)^f·z) */
export function conoidSymmetryResidual(a, c, f, u, v) {
  const p = conoidPoint(a, c, f, u, v);
  const s1 = conoidPoint(a, c, f, -u, -v);
  const s2 = conoidPoint(a, c, f, u + Math.PI, v);
  const target1 = [-p[0], p[1], -p[2]];
  const target2 = [-p[0], -p[1], (f % 2 === 0 ? 1 : -1) * p[2]];
  return Math.max(norm3(sub3(s1, target1)), norm3(sub3(s2, target2)));
}

/** 扭母线参数 u_k=(π/2+kπ)/f（cos(f·u)=0），k=0..2f−1 */
export function conoidTorsalParams(f) {
  const out = [];
  for (let k = 0; k < 2 * f; k++) out.push((Math.PI / 2 + k * Math.PI) / f);
  return out;
}
/** 扭母线切触平面检验：δ=0、K=0、法向竖直、整条母线 z=±c（v=0 为 z 轴奇点，跳过） */
export function conoidTorsalResidual(a, c, f, u, v) {
  if (Math.abs(v) < 1e-6) return 0;
  const p = conoidPoint(a, c, f, u, v);
  const n = conoidNormal(a, c, f, u, v);
  const { K } = conoidCurvature(a, c, f, u, v);
  return Math.max(
    Math.abs(conoidDistribution(a, c, f, u)),
    Math.abs(K),
    Math.hypot(n[0], n[1]),
    Math.abs(p[2] - c * Math.sin(f * u))
  );
}

/** 半径 R 的同轴圆柱截线（展开 (ξ=Ru,η=z) 为振幅 c、波长 2πR/f 的正弦曲线） */
export function conoidCylinderSection(a, c, f, R, vSign, u) {
  const v = (vSign * R) / a;
  return conoidPoint(a, c, f, u, v);
}

/** 面积 integrand |P_u×P_v| = a√(δ²+a²v²) */
export function conoidAreaElement(a, c, f, u, v) {
  const d = conoidDistribution(a, c, f, u);
  return a * Math.hypot(d, a * v);
}
/** 内层对 v∈[−1,1] 的解析积分：a√(δ²+a²) + δ²·asinh(a/|δ|) */
export function conoidAreaInnerExact(a, delta) {
  if (Math.abs(delta) < 1e-12) return a * a;
  return a * Math.hypot(delta, a) + delta * delta * Math.asinh(a / Math.abs(delta));
}
/** 二维中点积分（nu×nv 网格） */
export function conoidAreaQuadrature(a, c, f, nu = CONOID_QUAD_LO, nv = CONOID_QUAD_LO) {
  let sum = 0;
  for (let i = 0; i < nu; i++) {
    const u = ((i + 0.5) * TAU) / nu;
    for (let j = 0; j < nv; j++) {
      const v = -1 + ((j + 0.5) * 2) / nv;
      sum += conoidAreaElement(a, c, f, u, v);
    }
  }
  return sum * (TAU / nu) * (2 / nv);
}
/** 两级中点积分 + Richardson 外推 */
export function conoidAreaRichardson(a, c, f, lo = CONOID_QUAD_LO, hi = CONOID_QUAD_HI) {
  const qLo = conoidAreaQuadrature(a, c, f, lo, lo);
  const qHi = conoidAreaQuadrature(a, c, f, hi, hi);
  return { lo: qLo, hi: qHi, richardson: (4 * qHi - qLo) / 3 };
}
/** 内层解析 + 外层 Simpson 独立面积核对（nu 须为偶数） */
export function conoidAreaAnalyticInner(a, c, f, nu = 4000) {
  let s = conoidAreaInnerExact(a, conoidDistribution(a, c, f, 0));
  const h = TAU / nu;
  for (let i = 1; i < nu; i++) {
    s += (i % 2 === 0 ? 2 : 4) * conoidAreaInnerExact(a, conoidDistribution(a, c, f, i * h));
  }
  s += conoidAreaInnerExact(a, conoidDistribution(a, c, f, TAU));
  return (s * h) / 3;
}

/** 参数带域与全量不变量原子自检 */
export function conoidGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const a = num(cmd.a === undefined ? CONOID_A_DEFAULT : cmd.a);
  if (a === null || a < CONOID_A_MIN || a > CONOID_A_MAX) return { ok: false, error: `a 需为 ${CONOID_A_MIN}~${CONOID_A_MAX}` };
  const c = num(cmd.c === undefined ? CONOID_C_DEFAULT : cmd.c);
  if (c === null || c < CONOID_C_MIN || c > CONOID_C_MAX) return { ok: false, error: `c 需为 ${CONOID_C_MIN}~${CONOID_C_MAX}` };
  const folds = num(cmd.folds === undefined ? CONOID_FOLDS_DEFAULT : cmd.folds);
  if (folds === null || !Number.isInteger(folds) || folds < CONOID_FOLDS_MIN || folds > CONOID_FOLDS_MAX) {
    return { ok: false, error: `folds 需为 ${CONOID_FOLDS_MIN}~${CONOID_FOLDS_MAX} 整数` };
  }
  const uLines = num(cmd.uLines === undefined ? CONOID_U_LINES_DEFAULT : cmd.uLines);
  if (uLines === null || !Number.isInteger(uLines) || uLines < CONOID_U_LINES_MIN || uLines > CONOID_U_LINES_MAX) {
    return { ok: false, error: `uLines 需为 ${CONOID_U_LINES_MIN}~${CONOID_U_LINES_MAX} 整数` };
  }
  const vLines = num(cmd.vLines === undefined ? CONOID_V_LINES_DEFAULT : cmd.vLines);
  if (vLines === null || !Number.isInteger(vLines) || vLines < CONOID_V_LINES_MIN || vLines > CONOID_V_LINES_MAX) {
    return { ok: false, error: `vLines 需为 ${CONOID_V_LINES_MIN}~${CONOID_V_LINES_MAX} 整数` };
  }
  const uSteps = num(cmd.uSteps === undefined ? CONOID_U_STEPS_DEFAULT : cmd.uSteps);
  if (uSteps === null || !Number.isInteger(uSteps) || uSteps < CONOID_U_STEPS_MIN || uSteps > CONOID_U_STEPS_MAX) {
    return { ok: false, error: `uSteps 需为 ${CONOID_U_STEPS_MIN}~${CONOID_U_STEPS_MAX} 整数` };
  }
  const frameU = num(cmd.frameU === undefined ? CONOID_FRAME_U_DEFAULT : cmd.frameU);
  const frameV = num(cmd.frameV === undefined ? CONOID_FRAME_V_DEFAULT : cmd.frameV);
  if (frameU === null || frameV === null) return { ok: false, error: 'frameU/frameV 必须是数字' };
  const frameScale = num(cmd.frameScale === undefined ? CONOID_FRAME_SCALE_DEFAULT : cmd.frameScale);
  if (frameScale === null || frameScale < CONOID_FRAME_SCALE_MIN || frameScale > CONOID_FRAME_SCALE_MAX) {
    return { ok: false, error: `frameScale 需为 ${CONOID_FRAME_SCALE_MIN}~${CONOID_FRAME_SCALE_MAX}` };
  }
  const sectionRadius = num(cmd.sectionRadius === undefined ? CONOID_SECTION_RADIUS_DEFAULT : cmd.sectionRadius);
  if (sectionRadius === null || sectionRadius < CONOID_SECTION_RADIUS_MIN || sectionRadius > CONOID_SECTION_RADIUS_MAX) {
    return { ok: false, error: `sectionRadius 需为 ${CONOID_SECTION_RADIUS_MIN}~${CONOID_SECTION_RADIUS_MAX}` };
  }
  const mode = cmd.mode === undefined ? CONOID_MODE_DEFAULT : cmd.mode;
  if (!CONOID_MODES.includes(mode)) return { ok: false, error: `mode 需为 ${CONOID_MODES.join('/')}` };
  const axis = cmd.axis === undefined ? 'z' : cmd.axis;
  if (!CONOID_AXES.includes(axis)) return { ok: false, error: `axis 需为 ${CONOID_AXES.join('/')}` };
  const center = cmd.center === undefined ? [0, 0, 0] : parseCenter(cmd.center);
  if (!center) return { ok: false, error: 'center 非法' };

  // 7×7 原子不变量抽样：解析导数 / 曲率 / 正交 / 直纹 / 隐式 / 对称 / K≤0
  let maxDerivErr = 0, maxCurvErr = 0, maxOrtho = 0, maxRuled = 0, maxImplicit = 0, maxSymm = 0, maxK = 0;
  const h = CONOID_DIFF_H;
  for (let i = 0; i < 7; i++) {
    const u = (TAU * i) / 7 + 0.11;
    for (let j = 0; j < 7; j++) {
      const v = -1 + (2 * j) / 6 + 0.03;
      const pu = conoidPartialU(a, c, folds, u, v);
      const pv = conoidPartialV(a, c, folds, u, v);
      const puFD = conoidPartialUFD(a, c, folds, u, v, h);
      const pvFD = conoidPartialVFD(a, c, folds, u, v, h);
      for (let d = 0; d < 3; d++) {
        maxDerivErr = Math.max(maxDerivErr, Math.abs(pu[d] - puFD[d]), Math.abs(pv[d] - pvFD[d]));
      }
      const ca = conoidCurvature(a, c, folds, u, v);
      const fd = conoidCurvatureFD(a, c, folds, u, v, h);
      maxCurvErr = Math.max(maxCurvErr,
        Math.abs(ca.H - fd.H) / Math.max(1e-6, Math.abs(ca.H)),
        Math.abs(ca.K - fd.K) / Math.max(1e-6, Math.abs(ca.K)));
      maxK = Math.max(maxK, ca.K);
      maxOrtho = Math.max(maxOrtho, conoidOrthogonality(a, c, folds, u, v));
      maxRuled = Math.max(maxRuled, conoidRuledResidual(a, c, folds, u, v));
      maxImplicit = Math.max(maxImplicit, conoidImplicitResidual(a, c, folds, conoidPoint(a, c, folds, u, v)));
      maxSymm = Math.max(maxSymm, conoidSymmetryResidual(a, c, folds, u, v));
    }
  }
  // f=2 经典三次隐式残差
  let maxCubic = 0;
  if (folds === 2) {
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 5; j++) {
        maxCubic = Math.max(maxCubic,
          conoidCubicResidual(a, c, conoidPoint(a, c, folds, (TAU * i) / 5 + 0.13, -1 + (2 * j) / 4)));
      }
    }
  }
  // 扭母线：δ=0、K=0、法向竖直、z=±c
  let maxTorsal = 0;
  for (const u of conoidTorsalParams(folds)) {
    for (const v of [-0.7, -0.3, 0.4, 1]) {
      maxTorsal = Math.max(maxTorsal, conoidTorsalResidual(a, c, folds, u, v));
    }
  }
  const areaQuad = conoidAreaRichardson(a, c, folds, CONOID_QUAD_LO, CONOID_QUAD_HI);
  const areaExact = conoidAreaAnalyticInner(a, c, folds, 4000);
  const areaDiff = Math.abs(areaQuad.hi - areaExact) / Math.max(1e-9, areaExact);
  if (!(maxDerivErr < CONOID_DERIV_TOL && maxCurvErr < CONOID_CURV_TOL && maxOrtho < CONOID_ORTHO_TOL
    && maxRuled < CONOID_RULED_TOL && maxImplicit < CONOID_IMPLICIT_TOL && maxCubic < CONOID_IMPLICIT_TOL
    && maxSymm < CONOID_SYMM_TOL && maxTorsal < CONOID_IMPLICIT_TOL && maxK < CONOID_IMPLICIT_TOL
    && areaDiff < CONOID_AREA_TOL)) {
    return { ok: false, error: 'Plücker 锥面不变量自检失败' };
  }

  return {
    ok: true, a, c, folds, uLines, vLines, uSteps,
    frameU: wrap01(frameU), frameV: clamp(frameV, -1, 1), frameScale,
    sectionRadius, mode, axis, center,
    area: areaQuad.hi, areaExact, areaDiff,
    maxDerivErr, maxCurvErr, maxOrtho, maxRuled, maxImplicit, maxCubic, maxSymm, maxTorsal, maxK,
    extent: Math.max(a, c, 0.5),
  };
}

/** 命令执行器入口：纯几何解 + 图元产出；失败整条原子拒绝、零副作用 */
export function resolveConoid3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const cmd0 = cmd;

  if (cmd0.opacity !== undefined && num(cmd0.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = [
    'surfaceColor', 'lineColor', 'axisColor', 'frameColor', 'torsalColor',
    'pointColor', 'labelColor', 'symmetryColor', 'accentColor',
  ];
  for (const key of colorKeys) {
    if (cmd0[key] !== undefined && !(typeof cmd0[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cmd0[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = conoidGeometry(cmd0);
  if (!geo.ok) return { ok: false, error: geo.error };

  const vertexSize = cmd0.vertexSize === undefined ? CONOID_VERTEX_SIZE_DEFAULT : num(cmd0.vertexSize);
  if (vertexSize === null || vertexSize < CONOID_VERTEX_SIZE_MIN || vertexSize > CONOID_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${CONOID_VERTEX_SIZE_MIN}~${CONOID_VERTEX_SIZE_MAX}` };
  }
  const labelLift = cmd0.labelLift === undefined ? CONOID_LABEL_LIFT_DEFAULT : num(cmd0.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) return { ok: false, error: 'labelLift 需为 0~5' };

  const modeDefaults = {
    asSurface: geo.mode === 'both' || geo.mode === 'surface',
    asGenerators: geo.mode !== 'surface',
    asTorsal: geo.mode !== 'surface',
    asAxis: geo.mode === 'both' || geo.mode === 'features',
    asFrame: geo.mode === 'both' || geo.mode === 'features',
    asSection: geo.mode === 'both' || geo.mode === 'surface',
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

  const prefix = cmd0.id === undefined ? 'pluckerconoid3d' : cmd0.id;
  if (!isId(prefix)) return { ok: false, error: 'id 非法' };
  const stem = prefix.slice(0, 48);
  const used = new Set(
    (state && Array.isArray(state.objects) ? state.objects : [])
      .map((o) => o && o.id).filter(Boolean)
  );
  const nextId = (want) => {
    if (!used.has(want)) { used.add(want); return want; }
    let n = 2;
    let cand = `${want.slice(0, 56)}_${n}`.slice(0, 64);
    while (used.has(cand)) { cand = `${want.slice(0, 56)}_${++n}`.slice(0, 64); }
    used.add(cand);
    return cand;
  };

  const pal = CONOID_COLORS;
  let colors = pal.slice();
  if (cmd0.colors !== undefined) {
    if (!Array.isArray(cmd0.colors) || cmd0.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (cmd0.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = cmd0.colors.map((x) => x.trim());
  }
  const surfaceColor = color(cmd0.surfaceColor !== undefined ? cmd0.surfaceColor : colors[0], pal[0]);
  const lineColor = color(cmd0.lineColor !== undefined ? cmd0.lineColor : colors[1], pal[1]);
  const axisColor = color(cmd0.axisColor !== undefined ? cmd0.axisColor : colors[2], pal[2]);
  const frameColor = color(cmd0.frameColor !== undefined ? cmd0.frameColor : colors[3], pal[3]);
  const torsalColor = color(cmd0.torsalColor !== undefined ? cmd0.torsalColor : colors[4], pal[4]);
  const labelColor = color(cmd0.labelColor !== undefined ? cmd0.labelColor : colors[5], DEFAULT_LABEL_COLOR);
  const pointColor = color(cmd0.pointColor !== undefined ? cmd0.pointColor : colors[6], pal[6]);
  const symmetryColor = color(cmd0.symmetryColor !== undefined ? cmd0.symmetryColor : colors[7], pal[7]);
  const accentColor = color(cmd0.accentColor !== undefined ? cmd0.accentColor : colors[8], pal[8]);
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
  const { a, c, folds, uLines, vLines, uSteps, frameU, frameV, frameScale, sectionRadius, extent } = geo;
  const W = (p) => r4Vec(localToWorld(geo.axis, geo.center, p[0], p[1], p[2]));
  const P = (u, v) => W(conoidPoint(a, c, folds, u, v));
  const addCurve = (idPrefix, fn, steps, col) => {
    let prev = fn(0);
    for (let j = 1; j <= steps; j++) {
      const cur = fn(j / steps);
      items.push(mkLine(nextId(`${idPrefix}_${j}`), prev, cur, col));
      prev = cur;
    }
  };

  // 横截参数圈 v=const（u 绕行一周，呈 f 折正弦波）
  if (flags.asSurface) {
    for (let j = 0; j < vLines; j++) {
      const v = -1 + (2 * j) / Math.max(1, vLines - 1);
      addCurve(`${stem}_v${j}`, (t) => P(TAU * t, v), uSteps, surfaceColor);
    }
  }

  // 直母线族 u=const：每条恰好 1 条直线段（体现严格直纹性 P_vv≡0）
  if (flags.asGenerators) {
    for (let j = 0; j < uLines; j++) {
      const u = (TAU * j) / uLines;
      items.push(mkLine(nextId(`${stem}_g${j}`), P(u, -1), P(u, 1), lineColor));
    }
  }

  // 两条中央直母线（x 轴恒为中央母线；f 为偶数时 y 轴亦为中央母线）
  if (flags.asTorsal) {
    items.push(mkLine(nextId(`${stem}_c0`), P(0, -1), P(0, 1), accentColor));
    if (folds % 2 === 0) {
      items.push(mkLine(nextId(`${stem}_cp`), P(Math.PI / 2, -1), P(Math.PI / 2, 1), symmetryColor));
    }
    // 扭母线 torsal generators：δ=0、K=0，位于切触平面 z=±c
    const torsals = conoidTorsalParams(folds);
    for (let k = 0; k < torsals.length; k++) {
      const u = torsals[k];
      items.push(mkLine(nextId(`${stem}_t${k}`), P(u, -1), P(u, 1), torsalColor));
    }
    // z 轴二重直线段 |z|≤c 与上下切触平面方框
    items.push(mkLine(nextId(`${stem}_dline`), W([0, 0, -c]), W([0, 0, c]), symmetryColor));
    for (const z of [-c, c]) {
      const L = a * 1.05;
      const corners = [W([-L, -L, z]), W([L, -L, z]), W([L, L, z]), W([-L, L, z])];
      for (let k = 0; k < 4; k++) {
        items.push(mkLine(nextId(`${stem}_tp_${z < 0 ? 'n' : 'p'}_${k}`), corners[k], corners[(k + 1) % 4], torsalColor));
      }
    }
  }

  // 圆柱截线：展开为振幅 c、波长 2πR/f 的正弦曲线
  if (flags.asSection) {
    for (const sgn of [1, -1]) {
      addCurve(`${stem}_sec_${sgn > 0 ? 'p' : 'n'}`,
        (t) => W(conoidCylinderSection(a, c, folds, sectionRadius, sgn, TAU * t)), uSteps, accentColor);
    }
  }

  // 局部坐标轴 x/y/z
  if (flags.asAxis) {
    const L = extent * 1.15;
    items.push(mkLine(nextId(`${stem}_ax`), W([-L, 0, 0]), W([L, 0, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_ay`), W([0, -L, 0]), W([0, L, 0]), axisColor));
    items.push(mkLine(nextId(`${stem}_az`), W([0, 0, -L]), W([0, 0, L]), axisColor));
  }

  // 正交活动标架 P_u/|P_u|, P_v/|P_v|, N（F≡0，在参数基点 (frameU, frameV)）
  if (flags.asFrame) {
    const pu = conoidPartialU(a, c, folds, frameU, frameV);
    const pv = conoidPartialV(a, c, folds, frameU, frameV);
    const tu = mul3(pu, 1 / (norm3(pu) || 1));
    const tv = mul3(pv, 1 / (norm3(pv) || 1));
    const nrm = conoidNormal(a, c, folds, frameU, frameV);
    const base = conoidPoint(a, c, folds, frameU, frameV);
    const L = extent * frameScale;
    for (const [suffix, dir] of [['tu', tu], ['tv', tv], ['n', nrm]]) {
      items.push(mkLine(nextId(`${stem}_f${suffix}`), W(base), W(add3(base, mul3(dir, L))), frameColor));
    }
  }

  // 特征点：中心 O、扭母线端点、标架基点
  const basePt = P(frameU, frameV);
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_O`), W([0, 0, 0]), symmetryColor, vertexSize * 1.3));
    for (const u of conoidTorsalParams(folds)) {
      items.push(mkPoint(nextId(`${stem}_T_${r4(u)}`), P(u, 1), pointColor, vertexSize));
    }
    items.push(mkPoint(nextId(`${stem}_F`), basePt, frameColor, vertexSize));
  }

  // 标注与读数
  const lift = labelLift;
  if (flags.asLabels) {
    items.push(mkLabel(nextId(`${stem}_lO`), '中心 O', W([lift, lift, lift])));
    items.push(mkLabel(nextId(`${stem}_lD`), '二重直线 z 轴', W([lift, lift, c + lift])));
    items.push(mkLabel(nextId(`${stem}_lT`), '扭母线（切触平面 z=±c）', W([a + lift, lift, c + lift])));
  }
  if (flags.asReadouts) {
    const lines = [
      `Plücker 锥面 (右锥面 / 直纹曲面) a=${r4(a)} c=${r4(c)} f=${folds}`,
      'P(u,v)=(a·v·cos u, a·v·sin u, c·sin(f·u))，v∈[−1,1]',
      folds === 2
        ? '三次隐式：(x²+y²)z − 2cxy = 0；z 轴为有限二重直线'
        : `隐式：(x²+y²)^${folds}·z² = c²·[Im((x+iy)^${folds})]²；z 轴为二重直线`,
      `P_vv≡0（直母线长 2a=${r4(2 * a)}），F=P_u·P_v≡0，分布参数 δ=c·f·cos(f·u)`,
      `K=−δ²/(a²v²+δ²)²≤0（扭母线 δ=0 处 K=0），g≡0`,
      `圆柱截线展开：η=c·sin(f·ξ/R)，振幅 ${r4(c)}，波长 ${r4((TAU * sectionRadius) / folds)}`,
      `直纹残差 ${geo.maxRuled.toExponential(2)}  正交残差 ${geo.maxOrtho.toExponential(2)}`,
      `隐式残差 ${geo.maxImplicit.toExponential(2)}  对称残差 ${geo.maxSymm.toExponential(2)}`,
      `解析/差分导残差 ${geo.maxDerivErr.toExponential(2)}  曲率残差 ${geo.maxCurvErr.toExponential(2)}`,
      `扭母线残差 ${geo.maxTorsal.toExponential(2)}  面积≈${r4(geo.area)}`,
    ];
    for (let n = 0; n < lines.length; n++) {
      items.push(mkLabel(nextId(`${stem}_r${n}`), lines[n], W([0, -0.12 * a, (n + 0.5) * lift * 0.9])));
    }
  }

  return {
    ok: true,
    items,
    meta: {
      a, c, folds, uLines, vLines, uSteps,
      frameU: geo.frameU, frameV: geo.frameV, axis: geo.axis, mode: geo.mode,
      itemCount: items.length, area: geo.area, areaExact: geo.areaExact, areaDiff: geo.areaDiff,
      maxDerivErr: geo.maxDerivErr, maxCurvErr: geo.maxCurvErr, maxOrtho: geo.maxOrtho,
      maxRuled: geo.maxRuled, maxImplicit: geo.maxImplicit, maxCubic: geo.maxCubic,
      maxSymm: geo.maxSymm, maxTorsal: geo.maxTorsal, maxK: geo.maxK, extent: geo.extent,
    },
  };
}
