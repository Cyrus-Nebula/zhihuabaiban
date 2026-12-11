import { COORD_LIMIT, num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「三垂线定理（threeperp3d · D66）」纯函数语义层。
 *
 * 与 js/board3d-deguatetrahedron.js / -bisectorplane.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，是纯函数，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（三垂线定理及其逆定理）：
 *   平面 α 由 planePoint Q 与法向 n 定义；P 为平面外一点（斜线端点），O = P 在 α 上的垂足；
 *   A 为斜足（平面内一点），OA 是斜线 PA 在 α 内的射影；l 为平面内过 A 的直线，方向 d（d·n=0）。
 *   核心恒等式：d·(A−P) = d·(A−O) − d·(P−O)，而 P−O ∥ n 且 d·n=0，故
 *       d·(A−P) = d·(A−O)   （平面内直线对斜线与其射影的点积恒相等）
 *   于是 d⊥OA ⟺ d⊥PA：这就是三垂线定理（射影垂直⇒斜线垂直）与逆定理（斜线垂直⇒射影垂直）。
 *   - 垂线高 h=(P−Q)·n，O=P−h·n；斜线长 |PA|=√(h²+|OA|²)（勾股）。
 *   - mode='theorem'/'converse' 时 d 自动取平面内垂直 OA 的单位向量，展示定理成立；
 *     mode='general' 时用 lineDir 的平面内分量，可演示不垂直的一般情形与恒等式。
 *
 * 与既有命令区别：pointplane3d 只量点到平面距离、lineplane3d 只量线面角、dihedral3d 只量二面角，
 *   都不构造「射影—斜线—平面内直线」三者垂直关系；threeperp3d 专解三垂线定理并逐项原子校验。
 */

/** 平面示意矩形半边长 */
export const TP3D_PLANE_MIN = 1;
export const TP3D_PLANE_MAX = 20;
export const TP3D_PLANE_DEFAULT = 4;
/** 直角标记比例 */
export const TP3D_MARK_MIN = 0.02;
export const TP3D_MARK_MAX = 0.4;
export const TP3D_MARK_DEFAULT = 0.12;
/** 顶点小球半径 */
export const TP3D_VERTEX_SIZE_MIN = 0.01;
export const TP3D_VERTEX_SIZE_MAX = 1;
export const TP3D_VERTEX_SIZE_DEFAULT = 0.1;
/** 正交/垂直/守恒判定容差 */
export const TP3D_ORTHO_EPS = 1e-9;
export const TP3D_CHECK_EPS = 1e-7;
/** 默认点：平面过原点、法向 z、斜线端点在 z=4、斜足 (3,0,0) —— 经典 3-4-5 */
export const TP3D_DEFAULT_PLANE_POINT = Object.freeze([0, 0, 0]);
export const TP3D_DEFAULT_NORMAL = Object.freeze([0, 0, 1]);
export const TP3D_DEFAULT_APEX = Object.freeze([0, 0, 4]);
export const TP3D_DEFAULT_FOOT = Object.freeze([3, 0, 0]);
export const TP3D_DEFAULT_LINE_DIR = Object.freeze([0, 1, 0]);

const DEFAULT_PLANE_COLOR = '#9aa6bf';
const DEFAULT_PERP_COLOR = '#e0a020';
const DEFAULT_PROJ_COLOR = '#4f6bed';
const DEFAULT_SLANT_COLOR = '#e05252';
const DEFAULT_LINE_COLOR = '#1f9d55';
const DEFAULT_MARK_COLOR = '#333333';
const DEFAULT_POINT_COLOR = '#222222';
const DEFAULT_LABEL_COLOR = '#222222';
const LABEL_LIFT = 0.3;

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
const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseTPPoint(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 解析三维方向：非零向量单位化；零向量 / 非法返回 null */
export function parseTPDir(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  if (!out.every((x) => x !== null)) return null;
  const n = len3(out);
  if (!Number.isFinite(n) || n <= TP3D_ORTHO_EPS) return null;
  return mul3(out, 1 / n);
}

/**
 * 三垂线定理几何解。
 * 返回 Q/n/P/O/A/d、射影 OA、斜线 PA、垂线高 h、倾角、垂直标志与守恒残差。
 */
export function threeperp3DGeometry(cmd) {
  if (cmd === null || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};
  const Q = parseTPPoint(c.planePoint === undefined ? TP3D_DEFAULT_PLANE_POINT : c.planePoint);
  if (!Q) return { ok: false, error: 'planePoint 非法' };
  const nu = parseTPDir(c.normal === undefined ? TP3D_DEFAULT_NORMAL : c.normal);
  if (!nu) return { ok: false, error: 'normal 非法或为零向量' };
  const P = parseTPPoint(c.apex === undefined ? TP3D_DEFAULT_APEX : c.apex);
  if (!P) return { ok: false, error: 'apex 非法' };
  const A = parseTPPoint(c.obliqueFoot === undefined ? TP3D_DEFAULT_FOOT : c.obliqueFoot);
  if (!A) return { ok: false, error: 'obliqueFoot 非法' };
  const mode = c.mode === undefined ? 'theorem' : c.mode;
  if (!['theorem', 'converse', 'general'].includes(mode)) return { ok: false, error: 'mode 非法' };

  // 垂足 O = P 在平面 α 上的投影；h = (P−Q)·n（带符号）
  const h = dot3(sub3(P, Q), nu);
  if (!Number.isFinite(h) || Math.abs(h) <= TP3D_ORTHO_EPS) {
    return { ok: false, error: 'apex 落在平面上，无法构成斜线' };
  }
  const O = sub3(P, mul3(nu, h));

  // 斜足 A 必须在平面 α 内
  const aPlaneRes = dot3(sub3(A, Q), nu);
  const scale = Math.max(1, len3(sub3(P, Q)), len3(sub3(A, Q)));
  if (Math.abs(aPlaneRes) > TP3D_CHECK_EPS * scale) {
    return { ok: false, error: 'obliqueFoot 不在平面内' };
  }
  const OA = sub3(A, O);
  const oaLen = len3(OA);
  if (oaLen <= TP3D_ORTHO_EPS) {
    return { ok: false, error: '斜足与垂足重合，射影退化' };
  }
  const oaUnit = mul3(OA, 1 / oaLen);
  const PA = sub3(P, A);
  const slantLen = len3(PA);

  // 平面内直线方向 d
  let d;
  if (mode === 'general') {
    const raw = parseTPDir(c.lineDir === undefined ? TP3D_DEFAULT_LINE_DIR : c.lineDir);
    if (!raw) return { ok: false, error: 'lineDir 非法或为零向量' };
    const planar = sub3(raw, mul3(nu, dot3(raw, nu))); // 去掉法向分量
    const pl = len3(planar);
    if (pl <= TP3D_ORTHO_EPS) return { ok: false, error: 'lineDir 与平面法向平行，不是平面内直线' };
    d = mul3(planar, 1 / pl);
  } else {
    // theorem / converse：自动取平面内垂直射影 OA 的方向（cross(n, OA) 单位化）
    const perp = cross3(nu, oaUnit);
    const pl = len3(perp);
    if (pl <= TP3D_ORTHO_EPS) return { ok: false, error: '无法确定平面内垂直射影的方向' };
    d = mul3(perp, 1 / pl);
  }

  // 核心恒等式与守恒
  const dotOA = dot3(d, OA);
  const dotPA = dot3(d, sub3(A, P)); // = d·(A−P)
  const identityCheck = dotPA - dotOA; // 应 ≈ 0（因 (P−O)∥n、d·n=0）
  const dPlanarity = dot3(d, nu); // 应 ≈ 0
  const pythCheck = slantLen * slantLen - (h * h + oaLen * oaLen); // 应 ≈ 0
  if (
    Math.abs(identityCheck) > TP3D_CHECK_EPS * scale ||
    Math.abs(dPlanarity) > TP3D_ORTHO_EPS ||
    Math.abs(pythCheck) > TP3D_CHECK_EPS * scale * scale
  ) {
    return { ok: false, error: '三垂线恒等式 / 平面内 / 勾股守恒校验失败' };
  }

  const perpEps = TP3D_CHECK_EPS * scale;
  const projPerp = Math.abs(dotOA) <= perpEps;
  const slantPerp = Math.abs(dotPA) <= perpEps;
  // theorem / converse 两种模式必须真的垂直，否则视为构型不满足定理前提
  if (mode === 'theorem' && !projPerp) return { ok: false, error: '当前构型不满足射影垂直前提' };
  if (mode === 'converse' && !slantPerp) return { ok: false, error: '当前构型不满足斜线垂直前提' };

  const inclination = Math.atan2(Math.abs(h), oaLen); // 斜线与射影的夹角
  return {
    ok: true,
    Q, n: nu, P, O, A, d, oaUnit,
    OA, PA, PO: sub3(P, O),
    h, oaLen, slantLen,
    dotOA: r4(dotOA), dotPA: r4(dotPA),
    identityCheck: r4(identityCheck), dPlanarity: r4(dPlanarity), pythCheck: r4(pythCheck),
    projPerp, slantPerp, inclination,
    mode,
  };
}

/** 命令 → 标准作图图元集（纯函数） */
export function resolveThreeperp3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'tp3d' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const bounded = (raw, def, min, max, name) => {
    const v = raw === undefined ? def : num(raw);
    if (v === null || v < min || v > max) return { error: `${name} 需为 ${min}~${max}` };
    return { v };
  };
  const plane = bounded(cmd.planeSize, TP3D_PLANE_DEFAULT, TP3D_PLANE_MIN, TP3D_PLANE_MAX, 'planeSize');
  if (plane.error) return { ok: false, error: plane.error };
  const mark = bounded(cmd.markRatio, TP3D_MARK_DEFAULT, TP3D_MARK_MIN, TP3D_MARK_MAX, 'markRatio');
  if (mark.error) return { ok: false, error: mark.error };
  const vertex = bounded(cmd.vertexSize, TP3D_VERTEX_SIZE_DEFAULT, TP3D_VERTEX_SIZE_MIN, TP3D_VERTEX_SIZE_MAX, 'vertexSize');
  if (vertex.error) return { ok: false, error: vertex.error };

  const boolFields = [
    'asPlane', 'asPerp', 'asProjection', 'asSlant', 'asLine', 'asRightMarks', 'asPoints',
    'labelLengths', 'labelAngle', 'labelIdentity', 'labelConclusion',
  ];
  const boolDefaults = {
    asPlane: true, asPerp: true, asProjection: true, asSlant: true, asLine: true,
    asRightMarks: true, asPoints: true,
    labelLengths: true, labelAngle: true, labelIdentity: true, labelConclusion: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  const geoFields = ['asPlane', 'asPerp', 'asProjection', 'asSlant', 'asLine'];
  if (!geoFields.some((f) => flags[f])) return { ok: false, error: '五个几何开关至少开一个' };

  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['planeColor', 'perpColor', 'projColor', 'slantColor', 'lineColor', 'markColor', 'pointColor', 'labelColor'];
  for (const k of colorFields) {
    if (cmd[k] !== undefined && !(typeof cmd[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(cmd[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  const planeColor = color(cmd.planeColor, DEFAULT_PLANE_COLOR);
  const perpColor = color(cmd.perpColor, DEFAULT_PERP_COLOR);
  const projColor = color(cmd.projColor, DEFAULT_PROJ_COLOR);
  const slantColor = color(cmd.slantColor, DEFAULT_SLANT_COLOR);
  const lineColor = color(cmd.lineColor, DEFAULT_LINE_COLOR);
  const markColor = color(cmd.markColor, DEFAULT_MARK_COLOR);
  const pointColor = color(cmd.pointColor, DEFAULT_POINT_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  const geo = threeperp3DGeometry(cmd);
  if (!geo.ok) return { ok: false, error: geo.error };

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
  const mkLine = (id, p1, p2, col) => ({
    id, type: 'line', text: '', color: col, opacity: lineOpacity,
    pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1],
    p: { x1: p1[0], y1: p1[1], z1: p1[2], x2: p2[0], y2: p2[1], z2: p2[2] },
  });
  const mkPoint = (id, q, col) => ({
    id, type: 'point', text: '', color: col, opacity: lineOpacity,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: { s: vertex.v },
  });
  const mkLabel = (id, text, q) => ({
    id, type: 'label', text, color: labelColor, opacity: 1,
    pos: q.slice(), rot: [0, 0, 0], scale: [1, 1, 1], p: {},
  });

  const items = [];
  const O = r4Vec(geo.O), A = r4Vec(geo.A), P = r4Vec(geo.P);

  const { Q, n, oaUnit, d } = geo;
  // 平面内与 oaUnit 正交的第二方向
  const e2raw = cross3(n, oaUnit);
  const e2 = mul3(e2raw, 1 / len3(e2raw));

  if (flags.asPlane) {
    // 以 O 为中心、oaUnit/e2 为两边张成示意矩形（4 条线）
    const half = plane.v;
    const c1 = add3(O, add3(mul3(oaUnit, half), mul3(e2, half)));
    const c2 = add3(O, add3(mul3(oaUnit, -half), mul3(e2, half)));
    const c3 = add3(O, add3(mul3(oaUnit, -half), mul3(e2, -half)));
    const c4 = add3(O, add3(mul3(oaUnit, half), mul3(e2, -half)));
    items.push(mkLine(nextId(`${stem}_pl0`), r4Vec(c1), r4Vec(c2), planeColor));
    items.push(mkLine(nextId(`${stem}_pl1`), r4Vec(c2), r4Vec(c3), planeColor));
    items.push(mkLine(nextId(`${stem}_pl2`), r4Vec(c3), r4Vec(c4), planeColor));
    items.push(mkLine(nextId(`${stem}_pl3`), r4Vec(c4), r4Vec(c1), planeColor));
  }
  if (flags.asPerp) items.push(mkLine(nextId(`${stem}_perp`), O, P, perpColor));
  if (flags.asProjection) items.push(mkLine(nextId(`${stem}_proj`), O, A, projColor));
  if (flags.asSlant) items.push(mkLine(nextId(`${stem}_slant`), P, A, slantColor));
  if (flags.asLine) {
    const half = plane.v;
    const L1 = r4Vec(add3(A, mul3(d, -half)));
    const L2 = r4Vec(add3(A, mul3(d, half)));
    items.push(mkLine(nextId(`${stem}_line`), L1, L2, lineColor));
  }
  if (flags.asRightMarks) {
    const m = mark.v;
    // (1) O 处 PO⊥平面：沿 n 与 oaUnit 的 L 形
    const oN = add3(geo.O, mul3(n, m));
    const oU = add3(geo.O, mul3(oaUnit, m));
    const oC = add3(oN, mul3(oaUnit, m));
    items.push(mkLine(nextId(`${stem}_rm0`), r4Vec(oN), r4Vec(oC), markColor));
    items.push(mkLine(nextId(`${stem}_rm1`), r4Vec(oU), r4Vec(oC), markColor));
    // (2) A 处 l⊥射影 OA：沿 d 与 oaUnit 的 L 形（取指向 O 的一侧）
    const aD = add3(geo.A, mul3(d, m));
    const aU = add3(geo.A, mul3(oaUnit, -m));
    const aC = add3(aD, mul3(oaUnit, -m));
    items.push(mkLine(nextId(`${stem}_rm2`), r4Vec(aD), r4Vec(aC), markColor));
    items.push(mkLine(nextId(`${stem}_rm3`), r4Vec(aU), r4Vec(aC), markColor));
    // (3) A 处 l⊥斜线 PA：沿 d 与斜线朝 P 的单位方向
    const slantUnit = mul3(geo.PA, 1 / geo.slantLen);
    const aD2 = add3(geo.A, mul3(d, m));
    const aS = add3(geo.A, mul3(slantUnit, m));
    const aC2 = add3(aD2, mul3(slantUnit, m));
    items.push(mkLine(nextId(`${stem}_rm4`), r4Vec(aD2), r4Vec(aC2), markColor));
    items.push(mkLine(nextId(`${stem}_rm5`), r4Vec(aS), r4Vec(aC2), markColor));
  }
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_pP`), P, pointColor));
    items.push(mkPoint(nextId(`${stem}_pO`), O, pointColor));
    items.push(mkPoint(nextId(`${stem}_pA`), A, pointColor));
  }

  const lift = (q) => r4Vec(add3(q, [0, LABEL_LIFT, 0]));
  if (flags.labelLengths) {
    items.push(mkLabel(nextId(`${stem}_lh`), `h=${r4(Math.abs(geo.h))}`, lift(mul3(add3(geo.O, geo.P), 0.5))));
    items.push(mkLabel(nextId(`${stem}_loa`), `射影 OA=${r4(geo.oaLen)}`, lift(mul3(add3(geo.O, geo.A), 0.5))));
    items.push(mkLabel(nextId(`${stem}_lpa`), `斜线 PA=${r4(geo.slantLen)}`, lift(mul3(add3(geo.P, geo.A), 0.5))));
  }
  if (flags.labelAngle) {
    const deg = r4((geo.inclination * 180) / Math.PI);
    items.push(mkLabel(nextId(`${stem}_lang`), `斜线倾角 θ=${deg}°`, lift(add3(geo.A, mul3(oaUnit, -0.6)))));
  }
  if (flags.labelIdentity) {
    items.push(mkLabel(
      nextId(`${stem}_lid`),
      `d·PA(${r4(geo.dotPA)}) = d·OA(${r4(geo.dotOA)})`,
      lift(add3(geo.A, [0, LABEL_LIFT * 2, 0])),
    ));
  }
  if (flags.labelConclusion) {
    const text = geo.mode === 'converse'
      ? '斜线⊥ ⇒ 射影⊥（逆定理）'
      : geo.mode === 'theorem'
        ? '射影⊥ ⇒ 斜线⊥（三垂线定理）'
        : `恒等式成立：垂直等价=${geo.projPerp && geo.slantPerp}`;
    items.push(mkLabel(nextId(`${stem}_lc`), text, lift(add3(geo.O, [0, LABEL_LIFT * 3, 0]))));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      mode: geo.mode,
      planePoint: r4Vec(geo.Q), normal: r4Vec(geo.n),
      apex: P, foot: O, obliqueFoot: A,
      projection: { O, A, length: r4(geo.oaLen) },
      slant: { P, A, length: r4(geo.slantLen) },
      perpendicular: { O, P, height: r4(Math.abs(geo.h)) },
      d: r4Vec(geo.d),
      dotOA: r4(geo.dotOA), dotPA: r4(geo.dotPA),
      projPerp: geo.projPerp, slantPerp: geo.slantPerp,
      identityCheck: r4(geo.identityCheck), dPlanarity: r4(geo.dPlanarity), pythCheck: r4(geo.pythCheck),
      inclinationDeg: r4((geo.inclination * 180) / Math.PI),
      planeSize: plane.v, markRatio: r4(mark.v), vertexSize: r4(vertex.v),
      planeColor, perpColor, projColor, slantColor, lineColor, markColor, pointColor, labelColor,
      opacity: lineOpacity,
      ...flags,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
