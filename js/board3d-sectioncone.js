/**
 * 立体画板「平面截圆锥截面椭圆（sectioncone3d）」纯函数语义层（2026-11-29 D51 增量）
 *
 * 与 js/board3d-sectioncylinder.js / -sectionsphere.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，是**纯函数**，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state。
 *
 * 作用：给一个圆锥（顶点 apex + 轴 axis + 半顶角 halfAngle + 锥高 height）与截面相对锥轴的
 * 夹角 angle（度，halfAngle<angle≤90），一次画出圆锥底圈 + 侧母线 + 斜截面椭圆环 + 椭圆辐条 +
 * 锥轴与截面法向 + 椭圆长/短轴半径 + 直角符号，并标出 α/θ/a/b/S 与解析恒等式。
 * 直接服务「平面截圆锥得椭圆 / 圆锥曲线（椭圆截面）来源 / 截面长轴短轴」高考核心用例。
 *
 * 与既有命令的区别（不重复造轮子）：
 *   - sectioncylinder3d：截的是圆柱、a=radius/sinθ 与本命令的锥面解不同；
 *   - sectionsphere3d：截的是球、截面永远是圆；
 *   - cone3d / conefrustum3d：只画圆锥/圆台本身，画不出「被平面截出的椭圆截面」；
 *   - plane3d：只画任意朝向的矩形面片，不能保证截线落在锥面且算出面积。
 *
 * 几何口径（纯解析解，不用迭代；只支持椭圆截面，抛物线/双曲线原子拒绝）：
 *   n=unit(axis)、h0=unit(helper−(helper·n)n)、g0=unit(n×h0)；
 *   α=halfAngle·π/180（半顶角，母线与轴夹角）、θ=angle·π/180（截面与轴夹角，θ>α）。
 *   正交标架：截面法向 m=sinθ·n+cosθ·h0、长轴方向 e1=cosθ·n−sinθ·h0、短轴方向 e2=unit(m×e1)，
 *   三者两两正交且单位，且 n·m=sinθ、n·e1=cosθ。
 *   截面与轴交点 O′=apex+distance·n，截面平面过 O′ 且法向为 m。
 *   令 A=cos²α−cos²θ（θ>α ⟹ A>0）。解圆锥面 ((P−apex)·n)/|P−apex|=cosα 与截面联立得椭圆：
 *     长半轴 a=distance·sinθ·sinα·cosα/A，短半轴 b=distance·sinθ·sinα/√A，
 *     中心偏移 u0=distance·cosθ·sin²α/A，椭圆中心 Oc=O′+u0·e1，
 *     椭圆点 P(t)=Oc+a·cos t·e1+b·sin t·e2，面积 S=πab。
 *   恒等式：a/b=cosα/√A>1，θ=90° 时 a=b=distance·tanα 退化为正截圆。
 *   由标准锥面方程配方保证每个椭圆点恒满足「(P−apex)·n/|P−apex|=cosα（在锥面）」
 *   与「(P−O′)·m=0（在截面内）」；要求整条椭圆落在 0<(P−apex)·n≤height（截面在锥内）。
 *   任一守恒失败（点不在锥面 / 不在截面 / 超出锥高 / 标架关系破坏）整条拒绝，绝不画假截面。
 */

/** 坐标钳制上限 / 默认颜色 */
const COORD_LIMIT = 10000;
const DEFAULT_COLOR = '#2b7fd4';
const DEFAULT_CONE_COLOR = '#9fb2ce';
const DEFAULT_SECTION_COLOR = '#e0a020';
const DEFAULT_AXIS_COLOR = '#7a8aa0';
const DEFAULT_LABEL_COLOR = '#d04040';

/** 半顶角 / 截面夹角 / 距离 / 锥高 / 采样 / 辐条 / 母线 / 小球区间与缺省 */
export const SECTIONCONE3D_HALFANGLE_MIN = 1;
export const SECTIONCONE3D_HALFANGLE_MAX = 89;
export const SECTIONCONE3D_HALFANGLE_DEFAULT = 30;
export const SECTIONCONE3D_ANGLE_MIN = 5;
export const SECTIONCONE3D_ANGLE_MAX = 90;
export const SECTIONCONE3D_ANGLE_DEFAULT = 60;
export const SECTIONCONE3D_DISTANCE_MIN = 0.01;
export const SECTIONCONE3D_DISTANCE_MAX = 10000;
export const SECTIONCONE3D_DISTANCE_DEFAULT = 4;
export const SECTIONCONE3D_HEIGHT_MIN = 0.1;
export const SECTIONCONE3D_HEIGHT_MAX = 10000;
export const SECTIONCONE3D_HEIGHT_DEFAULT = 8;
export const SECTIONCONE3D_SEGMENTS_MIN = 8;
export const SECTIONCONE3D_SEGMENTS_MAX = 512;
export const SECTIONCONE3D_SEGMENTS_DEFAULT = 48;
export const SECTIONCONE3D_ELLIPSE_SEGMENTS_MIN = 8;
export const SECTIONCONE3D_ELLIPSE_SEGMENTS_MAX = 512;
export const SECTIONCONE3D_ELLIPSE_SEGMENTS_DEFAULT = 64;
export const SECTIONCONE3D_SPOKES_MIN = 0;
export const SECTIONCONE3D_SPOKES_MAX = 32;
export const SECTIONCONE3D_SPOKES_DEFAULT = 8;
export const SECTIONCONE3D_MERIDIANS_MIN = 0;
export const SECTIONCONE3D_MERIDIANS_MAX = 64;
export const SECTIONCONE3D_MERIDIANS_DEFAULT = 12;
export const SECTIONCONE3D_VERTEX_SIZE_MIN = 0.01;
export const SECTIONCONE3D_VERTEX_SIZE_MAX = 1;
export const SECTIONCONE3D_VERTEX_SIZE_DEFAULT = 0.1;
export const SECTIONCONE3D_RIGHT_ANGLE_MIN = 0.01;
export const SECTIONCONE3D_RIGHT_ANGLE_MAX = 2;
export const SECTIONCONE3D_RIGHT_ANGLE_DEFAULT = 0.2;

/** 一条命令生成的 line 段总数上限 */
export const SECTIONCONE3D_MAX_SEGMENTS = 4096;

/** 默认圆锥：顶点原点、z 轴、α=30°、θ=60°、distance=4、height=8 → a=3、b=√6、S=3√6π */
export const SECTIONCONE3D_DEFAULT_APEX = Object.freeze([0, 0, 0]);
export const SECTIONCONE3D_DEFAULT_AXIS = Object.freeze([0, 0, 1]);

/** 相对容差（守恒守护） */
const REL_TOL = 0.02;

/** 严格取有限数值；数字字符串容错，其余（表达式/null/''/数组/Infinity/NaN）一律拒绝 */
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
export function parseConePoint(v) {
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
 * 截面正交标架：
 * n=unit(axis)、h0=unit(helper−(helper·n)n)、g0=unit(n×h0)；
 * m=sinθ·n+cosθ·h0（法向）、e1=cosθ·n−sinθ·h0（长轴）、e2=unit(m×e1)（短轴）。
 */
export function sectionConeFrame(axis, halfAngleDeg, angleDeg, helperVec) {
  const n = unit(axis);
  if (!n || !Number.isFinite(halfAngleDeg) || !Number.isFinite(angleDeg)) return null;
  const candidates = [
    helperVec || (Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]),
    [1, 0, 0], [0, 1, 0], [0, 0, 1],
  ];
  let h0 = null;
  for (const c of candidates) {
    const raw = parseConePoint(c);
    if (!raw) continue;
    const perp = sub3(raw, mul3(n, dot3(raw, n)));
    const u = unit(perp);
    if (u) { h0 = u; break; }
  }
  if (!h0) return null;
  const g0 = unit(cross3(n, h0));
  if (!g0) return null;
  const alpha = (halfAngleDeg * Math.PI) / 180;
  const theta = (angleDeg * Math.PI) / 180;
  const sinA = Math.sin(alpha), cosA = Math.cos(alpha);
  const sinT = Math.sin(theta), cosT = Math.cos(theta);
  const A = cosA * cosA - cosT * cosT;
  if (!(A > 1e-9)) return null; // θ≤α：抛物线/双曲线，本命令只支持椭圆
  const m = add3(mul3(n, sinT), mul3(h0, cosT));
  const e1 = sub3(mul3(n, cosT), mul3(h0, sinT));
  const e2 = unit(cross3(m, e1));
  if (!e2) return null;
  return { n, h0, g0, m, e1, e2, sinA, cosA, sinT, cosT, A, alpha, theta };
}

/** 椭圆半轴：a=distance·sinθ·sinα·cosα/A，b=distance·sinθ·sinα/√A，u0=distance·cosθ·sin²α/A */
export function sectionConeRadii(distance, fr) {
  if (!(distance > 0) || !fr) return null;
  const a = (distance * fr.sinT * fr.sinA * fr.cosA) / fr.A;
  const b = (distance * fr.sinT * fr.sinA) / Math.sqrt(fr.A);
  const u0 = (distance * fr.cosT * fr.sinA * fr.sinA) / fr.A;
  if (![a, b, u0].every(Number.isFinite)) return null;
  return { a, b, u0, area: Math.PI * a * b };
}

/**
 * 平面截圆锥纯几何解（不含画板对象），供回归直接断言。
 *
 * @param {Object} cmd 形如 {apex, axis, halfAngle, angle, distance, height, helper}
 * @returns {{ok:boolean,error?:string,...}|null} ok 时返回锥顶/轴/标架/半轴/面积等
 */
export function sectionConeGeometry(cmd) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return null;
  const apex = cmd.apex === undefined ? SECTIONCONE3D_DEFAULT_APEX : parseConePoint(cmd.apex);
  if (!apex) return { ok: false, error: 'apex 需为合法 [x,y,z]' };
  const axis = cmd.axis === undefined ? SECTIONCONE3D_DEFAULT_AXIS : parseConePoint(cmd.axis);
  if (!axis) return { ok: false, error: 'axis 需为合法 [x,y,z]' };

  const halfAngleDeg = num(cmd.halfAngle === undefined ? SECTIONCONE3D_HALFANGLE_DEFAULT : cmd.halfAngle);
  const angleDeg = num(cmd.angle === undefined ? SECTIONCONE3D_ANGLE_DEFAULT : cmd.angle);
  const distance = num(cmd.distance === undefined ? SECTIONCONE3D_DISTANCE_DEFAULT : cmd.distance);
  const height = num(cmd.height === undefined ? SECTIONCONE3D_HEIGHT_DEFAULT : cmd.height);
  if ([halfAngleDeg, angleDeg, distance, height].some((x) => x === null)) {
    return { ok: false, error: 'halfAngle / angle / distance / height 必须是数字' };
  }
  if (halfAngleDeg < SECTIONCONE3D_HALFANGLE_MIN || halfAngleDeg > SECTIONCONE3D_HALFANGLE_MAX) {
    return { ok: false, error: `halfAngle 需为 ${SECTIONCONE3D_HALFANGLE_MIN}~${SECTIONCONE3D_HALFANGLE_MAX}` };
  }
  if (angleDeg < SECTIONCONE3D_ANGLE_MIN || angleDeg > SECTIONCONE3D_ANGLE_MAX) {
    return { ok: false, error: `angle 需为 ${SECTIONCONE3D_ANGLE_MIN}~${SECTIONCONE3D_ANGLE_MAX} 度` };
  }
  if (angleDeg <= halfAngleDeg) {
    return { ok: false, error: 'angle 必须大于 halfAngle（θ≤α 截得抛物线/双曲线，本命令仅支持椭圆截面）' };
  }
  if (distance < SECTIONCONE3D_DISTANCE_MIN || distance > SECTIONCONE3D_DISTANCE_MAX) {
    return { ok: false, error: `distance 需为 ${SECTIONCONE3D_DISTANCE_MIN}~${SECTIONCONE3D_DISTANCE_MAX}` };
  }
  if (height < SECTIONCONE3D_HEIGHT_MIN || height > SECTIONCONE3D_HEIGHT_MAX) {
    return { ok: false, error: `height 需为 ${SECTIONCONE3D_HEIGHT_MIN}~${SECTIONCONE3D_HEIGHT_MAX}` };
  }
  if (height <= distance) {
    return { ok: false, error: 'height 必须大于 distance（截面须落在圆锥内）' };
  }

  const fr = sectionConeFrame(axis, halfAngleDeg, angleDeg, cmd.helper);
  if (!fr) return { ok: false, error: '锥轴或 helper 非法，或截面非椭圆' };
  const rad = sectionConeRadii(distance, fr);
  if (!rad) return { ok: false, error: '截面椭圆半轴求解失败' };

  const axisFoot = add3(apex, mul3(fr.n, distance)); // 截面与轴交点 O′
  const center = add3(axisFoot, mul3(fr.e1, rad.u0)); // 椭圆中心 Oc
  const baseCenter = add3(apex, mul3(fr.n, height)); // 锥底圈中心
  const baseRadius = height * Math.tan(fr.alpha);
  // 截面椭圆沿轴的投影区间（保证整条椭圆落在锥内）
  const axialMax = distance + (rad.u0 + rad.a) * fr.cosT;
  const axialMin = distance + (rad.u0 - rad.a) * fr.cosT;
  if (axialMin <= 0 || axialMax > height + 1e-9) {
    return { ok: false, error: '截面椭圆超出有限圆锥高度，无法得到完整椭圆' };
  }

  return {
    ok: true, apex, axis, axisFoot, center, baseCenter, baseRadius,
    distance, height, halfAngleDeg, angleDeg,
    n: fr.n, h0: fr.h0, g0: fr.g0, m: fr.m, e1: fr.e1, e2: fr.e2,
    sinAlpha: fr.sinA, cosAlpha: fr.cosA, sinTheta: fr.sinT, cosTheta: fr.cosT, A: fr.A,
    semiMajor: rad.a, semiMinor: rad.b, axialOffset: rad.u0, area: rad.area,
    axialMax, axialMin,
  };
}

/** 圆锥底圈点：Q(φ)=baseCenter+height·tanα·(cosφ·h0+sinφ·g0) */
export function sectionConeBasePoint(g, phi) {
  const off = add3(mul3(g.h0, Math.cos(phi) * g.baseRadius), mul3(g.g0, Math.sin(phi) * g.baseRadius));
  return add3(g.baseCenter, off);
}

/** 椭圆采样点 P(t)=Oc+a·cos t·e1+b·sin t·e2 */
export function sectionConeEllipsePoint(g, t) {
  return add3(g.center, add3(mul3(g.e1, Math.cos(t) * g.semiMajor), mul3(g.e2, Math.sin(t) * g.semiMinor)));
}

/**
 * 解析一条 sectioncone3d 命令（只读）。
 *
 * @param {Object} cmd 形如：
 *   {"op":"sectioncone3d","id":"scn","apex":[0,0,0],"axis":[0,0,1],"halfAngle":30,
 *    "angle":60,"distance":4,"height":8,"segments":48,"ellipseSegments":64,"spokes":8,
 *    "meridians":12,"rightAngleSize":0.2,"vertexSize":0.1,
 *    "asCone":true,"asSection":true,"asAxes":true,"asRadii":true,"asPoints":false,
 *    "labelHalfAngle":true,"labelAngle":true,"labelSemiMajor":true,"labelSemiMinor":true,
 *    "labelArea":true,"labelRelation":true,"color":"#2b7fd4"}
 * @param {Object} state 形如 { objects: [...] }，只读（仅用于生成 id 时避让已有 id）
 * @returns {{ok:boolean, items?:Array, meta?:Object, error?:string}}
 */
export function resolveSectionCone3D(cmd, state) {
  if (!cmd || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };

  const prefix = cmd.id === undefined ? 'scn' : cmd.id;
  if (!isId(prefix)) return { ok: false, error: `id 非法：${String(prefix)}` };

  const g = sectionConeGeometry(cmd);
  if (!g.ok) return { ok: false, error: g.error };

  // ---- 整数 / 浮点参数 ----
  const intParam = (name, def, min, max) => {
    const v = num(cmd[name] === undefined ? def : cmd[name]);
    if (v === null) return { error: `${name} 必须是数字` };
    if (!Number.isInteger(v) || v < min || v > max) return { error: `${name} 需为 ${min}~${max} 的整数` };
    return { value: v };
  };
  const sg = intParam('segments', SECTIONCONE3D_SEGMENTS_DEFAULT, SECTIONCONE3D_SEGMENTS_MIN, SECTIONCONE3D_SEGMENTS_MAX);
  if (sg.error) return { ok: false, error: sg.error };
  const el = intParam('ellipseSegments', SECTIONCONE3D_ELLIPSE_SEGMENTS_DEFAULT, SECTIONCONE3D_ELLIPSE_SEGMENTS_MIN, SECTIONCONE3D_ELLIPSE_SEGMENTS_MAX);
  if (el.error) return { ok: false, error: el.error };
  const sp = intParam('spokes', SECTIONCONE3D_SPOKES_DEFAULT, SECTIONCONE3D_SPOKES_MIN, SECTIONCONE3D_SPOKES_MAX);
  if (sp.error) return { ok: false, error: sp.error };
  const me = intParam('meridians', SECTIONCONE3D_MERIDIANS_DEFAULT, SECTIONCONE3D_MERIDIANS_MIN, SECTIONCONE3D_MERIDIANS_MAX);
  if (me.error) return { ok: false, error: me.error };
  const segments = sg.value, ellipseSegments = el.value, spokes = sp.value, meridians = me.value;

  const rangeParam = (name, def, min, max) => {
    const v = num(cmd[name] === undefined ? def : cmd[name]);
    if (v === null) return { error: `${name} 必须是数字` };
    if (v < min || v > max) return { error: `${name} 需为 ${min}~${max}` };
    return { value: v };
  };
  const vs = rangeParam('vertexSize', SECTIONCONE3D_VERTEX_SIZE_DEFAULT, SECTIONCONE3D_VERTEX_SIZE_MIN, SECTIONCONE3D_VERTEX_SIZE_MAX);
  if (vs.error) return { ok: false, error: vs.error };
  const ra = rangeParam('rightAngleSize', SECTIONCONE3D_RIGHT_ANGLE_DEFAULT, SECTIONCONE3D_RIGHT_ANGLE_MIN, SECTIONCONE3D_RIGHT_ANGLE_MAX);
  if (ra.error) return { ok: false, error: ra.error };
  const vertexSize = r4(vs.value), rightAngleSize = r4(ra.value);

  // ---- 布尔开关 ----
  const boolFields = [
    'asCone', 'asSection', 'asAxes', 'asRadii', 'asPoints',
    'labelHalfAngle', 'labelAngle', 'labelSemiMajor', 'labelSemiMinor', 'labelArea', 'labelRelation',
  ];
  const boolDefaults = {
    asCone: true, asSection: true, asAxes: true, asRadii: true, asPoints: false,
    labelHalfAngle: true, labelAngle: true, labelSemiMajor: true,
    labelSemiMinor: true, labelArea: true, labelRelation: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = cmd[f] === undefined ? boolDefaults[f] : cmd[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!['asCone', 'asSection', 'asAxes', 'asRadii'].some((f) => flags[f])) {
    return { ok: false, error: 'asCone / asSection / asAxes / asRadii 至少开一个' };
  }

  // ---- 样式 ----
  for (const f of ['color', 'coneColor', 'sectionColor', 'axisColor', 'labelColor']) {
    if (cmd[f] !== undefined && typeof cmd[f] !== 'string') return { ok: false, error: `${f} 必须是颜色字符串` };
  }
  if (cmd.opacity !== undefined && num(cmd.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const lineColor = color(cmd.color, DEFAULT_COLOR);
  const coneColor = color(cmd.coneColor, DEFAULT_CONE_COLOR);
  const sectionColor = color(cmd.sectionColor, DEFAULT_SECTION_COLOR);
  const axisColor = color(cmd.axisColor, DEFAULT_AXIS_COLOR);
  const labelColor = color(cmd.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(cmd.opacity);

  // ---- 取整输出几何 ----
  const AP = r4Vec(g.apex), OC = r4Vec(g.center), OF = r4Vec(g.axisFoot), BC = r4Vec(g.baseCenter);
  const HA = r4(g.halfAngleDeg), TH = r4(g.angleDeg), DI = r4(g.distance), HT = r4(g.height), BR = r4(g.baseRadius);
  const A = r4(g.semiMajor), B = r4(g.semiMinor), S = r4(g.area), U0 = r4(g.axialOffset);
  const N = r4Vec(g.n), M = r4Vec(g.m), E1 = r4Vec(g.e1), E2 = r4Vec(g.e2);
  const apex = g.apex, center = g.center, axisFoot = g.axisFoot, n = g.n, m = g.m, e1 = g.e1, e2 = g.e2;
  const a = g.semiMajor, b = g.semiMinor;

  // 椭圆采样 P(t)=Oc+a·cos t·e1+b·sin t·e2
  const ellipse = [];
  for (let i = 0; i < ellipseSegments; i++) {
    ellipse.push(r4Vec(sectionConeEllipsePoint(g, (2 * Math.PI * i) / ellipseSegments)));
  }

  // ---- 守恒读数（取整后几何，纯断言用） ----
  let coneDev = 0, planeDev = 0, axialMaxDev = 0, axialMinDev = 0;
  for (const q of ellipse) {
    const w = sub3(q, AP);
    const along = dot3(w, N);
    const dist = len3(w);
    coneDev = Math.max(coneDev, Math.abs(along / (dist || 1) - g.cosAlpha));
    planeDev = Math.max(planeDev, Math.abs(dot3(sub3(q, OF), M)));
    axialMaxDev = Math.max(axialMaxDev, along);
    axialMinDev = Math.min(axialMinDev, along);
  }
  const scale = Math.max(1, DI, HT, a, g.baseRadius);
  if (coneDev > REL_TOL * scale * 0.02 + 2e-3
      || planeDev > REL_TOL * scale
      || axialMinDev < -REL_TOL * scale
      || axialMaxDev > HT + REL_TOL * scale
      || Math.abs(dot3(N, M) - g.sinTheta) > 1e-3
      || Math.abs(dot3(E1, M)) > 1e-3 || Math.abs(dot3(E1, N) - g.cosTheta) > 1e-3) {
    return { ok: false, error: '截面椭圆守恒失败（椭圆点不在锥面 / 不在截面 / 超出锥高）' };
  }

  // ---- 线段总数上限守护 ----
  const coneLines = flags.asCone ? segments + meridians : 0;
  const sectionLines = flags.asSection ? ellipseSegments + spokes : 0;
  const axisLines = flags.asAxes ? 2 : 0;
  const radiiLines = flags.asRadii ? 4 : 0;
  const rightAngleLines = flags.asRadii ? 2 : 0;
  const lineCount = coneLines + sectionLines + axisLines + radiiLines + rightAngleLines;
  if (lineCount > SECTIONCONE3D_MAX_SEGMENTS) {
    return { ok: false, error: `线段总数 ${lineCount} 超过上限 ${SECTIONCONE3D_MAX_SEGMENTS}` };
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

  // ---- 圆锥底圈 + 侧母线 ----
  if (flags.asCone) {
    const ring = [];
    for (let i = 0; i < segments; i++) {
      ring.push(r4Vec(sectionConeBasePoint(g, (2 * Math.PI * i) / segments)));
    }
    for (let i = 0; i < segments; i++) {
      items.push(mkLine(nextId(`${stem}_b${i}`.slice(0, 64)), ring[i], ring[(i + 1) % segments], coneColor));
    }
    const step = Math.max(1, Math.floor(segments / Math.max(1, meridians)));
    for (let i = 0; i < segments && meridians > 0; i += step) {
      items.push(mkLine(nextId(`${stem}_m${i}`.slice(0, 64)), AP, ring[i], coneColor));
    }
  }

  // ---- 截面椭圆环 + 辐条 ----
  if (flags.asSection) {
    for (let i = 0; i < ellipseSegments; i++) {
      items.push(mkLine(nextId(`${stem}_e${i}`.slice(0, 64)), ellipse[i], ellipse[(i + 1) % ellipseSegments], sectionColor));
    }
    const step = Math.max(1, Math.floor(ellipseSegments / Math.max(1, spokes)));
    for (let i = 0; i < ellipseSegments && spokes > 0; i += step) {
      items.push(mkLine(nextId(`${stem}_d${i}`.slice(0, 64)), OC, ellipse[i], sectionColor));
    }
  }

  // ---- 锥轴 + 截面法向示意 ----
  if (flags.asAxes) {
    const axisTip = r4Vec(add3(apex, mul3(n, g.height)));
    items.push(mkLine(nextId(`${stem}_axis`.slice(0, 64)), AP, axisTip, axisColor));
    const tip = r4Vec(add3(OF, mul3(M, Math.min(1, b * 0.8))));
    items.push(mkLine(nextId(`${stem}_normal`.slice(0, 64)), OF, tip, axisColor));
  }

  // ---- 长/短轴半径 + 中心直角符号 ----
  if (flags.asRadii) {
    const A1 = r4Vec(add3(center, mul3(e1, a)));
    const A2 = r4Vec(add3(center, mul3(e1, -a)));
    const B1 = r4Vec(add3(center, mul3(e2, b)));
    const B2 = r4Vec(add3(center, mul3(e2, -b)));
    items.push(mkLine(nextId(`${stem}_ra1`.slice(0, 64)), OC, A1, sectionColor));
    items.push(mkLine(nextId(`${stem}_ra2`.slice(0, 64)), OC, A2, sectionColor));
    items.push(mkLine(nextId(`${stem}_rb1`.slice(0, 64)), OC, B1, sectionColor));
    items.push(mkLine(nextId(`${stem}_rb2`.slice(0, 64)), OC, B2, sectionColor));
    const s = Math.min(rightAngleSize, 0.4 * b);
    const Q1 = r4Vec(add3(center, mul3(e1, s)));
    const Q2 = r4Vec(add3(Q1, mul3(e2, s)));
    const Q3 = r4Vec(add3(center, mul3(e2, s)));
    items.push(mkLine(nextId(`${stem}_sq1`.slice(0, 64)), Q1, Q2, axisColor));
    items.push(mkLine(nextId(`${stem}_sq2`.slice(0, 64)), Q2, Q3, axisColor));
  }

  // ---- 小球：锥顶、椭圆中心、轴交点、锥底心、椭圆采样点 ----
  if (flags.asPoints) {
    items.push(mkPoint(nextId(`${stem}_pA`.slice(0, 64)), AP, coneColor));
    items.push(mkPoint(nextId(`${stem}_pO`.slice(0, 64)), OC, sectionColor));
    items.push(mkPoint(nextId(`${stem}_pF`.slice(0, 64)), OF, axisColor));
    items.push(mkPoint(nextId(`${stem}_pB`.slice(0, 64)), BC, coneColor));
    const step = Math.max(1, Math.floor(ellipseSegments / 8));
    for (let i = 0; i < ellipseSegments; i += step) {
      items.push(mkPoint(nextId(`${stem}_pE${i}`.slice(0, 64)), ellipse[i], sectionColor));
    }
  }

  // ---- 标注 ----
  if (flags.labelHalfAngle) {
    items.push(mkLabel(nextId(`${stem}_lHa`.slice(0, 64)), `α=${HA}°`, r4Vec(add3(apex, mul3(n, Math.max(0.5, g.distance * 0.4))))));
  }
  if (flags.labelAngle) {
    items.push(mkLabel(nextId(`${stem}_lTh`.slice(0, 64)), `θ=${TH}°`, r4Vec(add3(OF, mul3(M, Math.min(1, b * 1.1))))));
  }
  if (flags.labelSemiMajor) {
    items.push(mkLabel(nextId(`${stem}_lA`.slice(0, 64)), `a=${A}`, r4Vec(add3(center, mul3(e1, a * 0.6)))));
  }
  if (flags.labelSemiMinor) {
    items.push(mkLabel(nextId(`${stem}_lB`.slice(0, 64)), `b=${B}`, r4Vec(add3(center, mul3(e2, b * 0.6)))));
  }
  if (flags.labelArea) {
    items.push(mkLabel(nextId(`${stem}_lS`.slice(0, 64)), `S=πab=${S}`, r4Vec(add3(center, mul3(n, Math.min(1, b * 0.5))))));
  }
  if (flags.labelRelation) {
    items.push(mkLabel(nextId(`${stem}_lRel`.slice(0, 64)), `a/b=cosα/√(cos²α−cos²θ)`, r4Vec(add3(center, mul3(e1, -a * 0.6)))));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      apex: AP, axis: N, axisFoot: OF, ellipseCenter: OC, baseCenter: BC,
      distance: DI, height: HT, halfAngleDeg: HA, angleDeg: TH, baseRadius: BR,
      semiMajor: A, semiMinor: B, axialOffset: U0, area: S,
      basis: { n: N, h0: r4Vec(g.h0), g0: r4Vec(g.g0), m: M, e1: E1, e2: E2 },
      coneDev: r4(coneDev), planeDev: r4(planeDev), axialMax: r4(axialMaxDev), axialMin: r4(axialMinDev),
      segments, ellipseSegments, spokes, meridians, vertexSize, rightAngleSize,
      asCone: flags.asCone, asSection: flags.asSection, asAxes: flags.asAxes,
      asRadii: flags.asRadii, asPoints: flags.asPoints,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      segmentCount: items.filter((it) => it.type === 'line').length,
      itemCount: items.length,
      color: lineColor, coneColor, sectionColor, axisColor, labelColor, opacity: lineOpacity,
    },
  };
}
