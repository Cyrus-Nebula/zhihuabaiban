import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「正八面体三球切接关系（octaballs3d · D72）」纯函数语义层。
 *
 * 与 js/board3d-cubeballs.js / -tetraballs.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（正八面体棱长 a，中心 O＝外心＝内心＝棱切球心＝重心）：
 *   顶点    V0..V5 = O + s·(±1,0,0)/(0,±1,0)/(0,0,±1)，s=a/√2           （6 个）
 *   棱      12 条（不同坐标轴顶点两两相连，排除 3 对对径点）
 *   棱中点  Mij = (Vi+Vj)/2                                              （12 个）
 *   面心    F = 三个同号卦限顶点均值 = (±s,±s,±s)/3                       （8 个）
 *   外接球  R  = s = √2·a/2（球心到 6 顶点等距，体对角线=2R=√2·a）
 *   棱切球  ρ  = a/2（球心到 12 棱中点等距，切 12 条棱，切点即棱中点）
 *   内切球  r  = √6·a/6 = a/√6（球心到 8 面心等距，切 8 个三角面）
 *   表面积  S  = 8·(√3/4)a² = 2√3·a²；体积 V = √2·a³/3 = S·r/3
 *   三球同心于 O。核心关系 R²:ρ²:r² = 6:3:2，即 R:ρ:r=√6:√3:√2；
 *   倒数平方成等差 1/R²:1/ρ²:1/r² = 1:2:3（故 1/r²=1/R²+1/ρ²）。
 *
 * 守恒（任一失败整条零副作用拒绝）：
 *   12 棱等长 a；6 顶点到 O 恒 R；12 棱中点到 O 恒 ρ 且 O→棱中点 ⊥ 该棱；
 *   8 面心到 O 恒 r 且 O→面心 ⊥ 该面、对面心互为反向；
 *   R²/ρ²=2、ρ²/r²=3/2、1/r²=1/R²+1/ρ²、体对角线=2R=√2·a、
 *   V=√2·a³/3=S·r/3、S=2√3·a²、r<ρ<R。
 *
 * 与既有命令区别：
 *   - cubeballs3d：正方体三球（R:ρ:r=√3:√2:1、R²=ρ²+r²）；
 *   - tetraballs3d：正四面体三球（R:ρ:r=3:√3:1、R=3r、ρ²=R·r）；
 *   - sectionoctahedron3d：平面截正八面体截面，无三球；
 *   - circumsphere3d / insphere3d / solidmetrics3d：任意多面体单球/双球，无正八面体棱切球链。
 *   octaballs3d 专补「正八面体外接球/棱切球/内切球三球同心、R:ρ:r=√6:√3:√2、
 *   倒数平方等差 1:2:3」考点。
 */

/** 参数边界与默认 */
export const OB3D_LENGTH_MIN = 0.2;
export const OB3D_LENGTH_MAX = 20;
export const OB3D_LENGTH_DEFAULT = 2;
export const OB3D_SEGMENTS_MIN = 8;
export const OB3D_SEGMENTS_MAX = 64;
export const OB3D_SEGMENTS_DEFAULT = 24;
export const OB3D_VERTEX_SIZE_MIN = 0.01;
export const OB3D_VERTEX_SIZE_MAX = 1;
export const OB3D_VERTEX_SIZE_DEFAULT = 0.08;
/** 退化/守恒判定容差 */
export const OB3D_DEGENERATE_EPS = 1e-9;
export const OB3D_CHECK_EPS = 1e-7;
/** 默认中心 */
export const OB3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
/** 三球配色：外接球 / 棱切球 / 内切球 */
export const OB3D_BALL_COLORS = Object.freeze(['#e11d48', '#7c3aed', '#0891b2']);

const DEFAULT_OCTA_EDGE_COLOR = '#4f6bed';
const DEFAULT_VERTEX_COLOR = '#222222';
const DEFAULT_LABEL_COLOR = '#222222';
const DEFAULT_RADIUS_COLOR = '#6b7280';
const LABEL_LIFT = 0.2;

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len3 = (a) => Math.sqrt(dot3(a, a));
const dist3 = (a, b) => len3(sub3(a, b));
const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseOB3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/**
 * 正八面体 6 顶点（顺序固定）：(±s,0,0),(0,±s,0),(0,0,±s)，s=a/√2。
 * 顶点配对 0↔1、2↔3、4↔5 为三组对径点。
 */
export function regularOctahedronVertices(a, center) {
  const s = a / Math.SQRT2;
  const dirs = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1],
  ];
  return dirs.map((g) => add3(center, mul3(g, s)));
}

/** 12 条棱的顶点索引对（不同轴相连，排除 3 对对径点） */
export const OB3D_EDGE_INDEX = Object.freeze([
  [0, 2], [0, 3], [0, 4], [0, 5],
  [1, 2], [1, 3], [1, 4], [1, 5],
  [2, 4], [2, 5], [3, 4], [3, 5],
]);

/** 8 个三角面（每个卦限一个面），face[k] 的对手面为 face[k^1]（三轴符号全反） */
export const OB3D_FACES = Object.freeze([
  Object.freeze([0, 2, 4]), Object.freeze([1, 3, 5]),
  Object.freeze([0, 2, 5]), Object.freeze([1, 3, 4]),
  Object.freeze([0, 3, 4]), Object.freeze([1, 2, 5]),
  Object.freeze([0, 3, 5]), Object.freeze([1, 2, 4]),
]);

/**
 * 正八面体三球几何解。
 * 返回 6 顶点、12 棱中点、8 面心、三半径 R/ρ/r、体对角线 diag、
 * 表面积 S、体积 V 与守恒残差。
 */
export function octaballs3DGeometry(cmd) {
  if (cmd === null || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const aRaw = c.a === undefined ? OB3D_LENGTH_DEFAULT : num(c.a);
  if (aRaw === null || aRaw < OB3D_LENGTH_MIN || aRaw > OB3D_LENGTH_MAX) {
    return { ok: false, error: `a 需为 ${OB3D_LENGTH_MIN}~${OB3D_LENGTH_MAX}` };
  }
  const O = parseOB3Point(c.center === undefined ? OB3D_DEFAULT_CENTER : c.center);
  if (!O) return { ok: false, error: 'center 非法' };
  if (!(aRaw > OB3D_DEGENERATE_EPS)) return { ok: false, error: '棱长退化' };

  const V = regularOctahedronVertices(aRaw, O);
  const edgePoints = OB3D_EDGE_INDEX.map(([i, j]) => mul3(add3(V[i], V[j]), 0.5));
  const faceCenters = OB3D_FACES.map((ids) =>
    mul3(ids.reduce((acc, i) => add3(acc, V[i]), [0, 0, 0]), 1 / 3)
  );

  const R = Math.SQRT2 * aRaw / 2;   // 外接球：球心到 6 顶点 = s
  const rho = aRaw / 2;              // 棱切球：球心到 12 棱中点
  const r = Math.sqrt(6) * aRaw / 6; // 内切球：球心到 8 面心 = a/√6
  const diag = 2 * R;                // 体对角线 = √2·a
  const surface = 2 * Math.sqrt(3) * aRaw * aRaw;
  const volume = Math.sqrt(2) * aRaw * aRaw * aRaw / 3;

  // 12 棱等长 a
  let edgeLenCheck = 0;
  for (const [i, j] of OB3D_EDGE_INDEX) {
    edgeLenCheck = Math.max(edgeLenCheck, Math.abs(dist3(V[i], V[j]) - aRaw));
  }
  // 6 顶点到 O 恒 R
  let outerCheck = 0;
  for (const p of V) outerCheck = Math.max(outerCheck, Math.abs(dist3(p, O) - R));
  // 12 棱中点到 O 恒 ρ，且 O→棱中点 ⊥ 该棱
  let edgeDistCheck = 0, edgePerpCheck = 0;
  OB3D_EDGE_INDEX.forEach(([i, j], k) => {
    edgeDistCheck = Math.max(edgeDistCheck, Math.abs(dist3(edgePoints[k], O) - rho));
    const dir = sub3(V[j], V[i]);
    edgePerpCheck = Math.max(edgePerpCheck, Math.abs(dot3(sub3(edgePoints[k], O), dir)) / (len3(dir) || 1));
  });
  // 8 面心到 O 恒 r、O→面心 ⊥ 该面、对面心互为反向
  let faceDistCheck = 0, facePerpCheck = 0, faceAntiCheck = 0;
  OB3D_FACES.forEach((ids, i) => {
    const fc = faceCenters[i];
    faceDistCheck = Math.max(faceDistCheck, Math.abs(dist3(fc, O) - r));
    const of = sub3(fc, O);
    const e1 = sub3(V[ids[1]], V[ids[0]]);
    const e2 = sub3(V[ids[2]], V[ids[0]]);
    facePerpCheck = Math.max(
      facePerpCheck,
      Math.abs(dot3(of, e1)) / (len3(e1) || 1),
      Math.abs(dot3(of, e2)) / (len3(e2) || 1)
    );
    const opp = faceCenters[i ^ 1];
    faceAntiCheck = Math.max(faceAntiCheck, len3(add3(sub3(fc, O), sub3(opp, O))));
  });
  // 三球半径链：R²:ρ²:r²=6:3:2、1/r²=1/R²+1/ρ²、体对角线=2R、
  // S=2√3·a²、V=√2·a³/3=S·r/3、r<ρ<R
  const sq21Check = Math.abs(R * R / (rho * rho) - 2);
  const sq32Check = Math.abs(rho * rho / (r * r) - 1.5);
  const recipCheck = Math.abs(1 / (r * r) - 1 / (R * R) - 1 / (rho * rho)) * aRaw * aRaw;
  const diagCheck = Math.abs(diag - Math.SQRT2 * aRaw);
  const surfCheck = Math.abs(surface - 2 * Math.sqrt(3) * aRaw * aRaw);
  const volCheck = Math.abs(volume - Math.sqrt(2) * aRaw * aRaw * aRaw / 3);
  const surfVolCheck = Math.abs(volume - surface * r / 3);
  const orderOk = r < rho && rho < R;

  const tol = aRaw * OB3D_CHECK_EPS;
  if (edgeLenCheck > tol || outerCheck > tol || edgeDistCheck > tol || faceDistCheck > tol) {
    return { ok: false, error: '三球半径与顶点/棱中点/面心距离或十二棱等长不一致' };
  }
  if (edgePerpCheck > tol || facePerpCheck > tol || faceAntiCheck > tol) {
    return { ok: false, error: '切点半径未垂直对应棱/面或对面心未互为反向' };
  }
  if (sq21Check > OB3D_CHECK_EPS || sq32Check > OB3D_CHECK_EPS || recipCheck > OB3D_CHECK_EPS ||
      diagCheck > tol || surfCheck > tol || volCheck > tol || surfVolCheck > tol || !orderOk) {
    return { ok: false, error: 'R²:ρ²:r²=6:3:2 / 1/r²=1/R²+1/ρ² 或体对角线、表面积、体积守恒不成立' };
  }

  return {
    ok: true, a: aRaw, center: O,
    vertices: V, edgePoints, faceCenters,
    R, rho, r, diag, surface, volume,
    checks: {
      edgeLenCheck, outerCheck, edgeDistCheck, edgePerpCheck,
      faceDistCheck, facePerpCheck, faceAntiCheck,
      sq21Check, sq32Check, recipCheck, diagCheck, surfCheck, volCheck, surfVolCheck,
    },
  };
}

/**
 * 由几何解生成画板图元：正八面体 12 棱 + 三球各三正交大圆线框
 * + 顶点/棱中点/面心/球心小球 + 三条半径指示线 + R/ρ/r 读数。
 */
export function resolveOctaballs3D(cmd, state) {
  if (cmd === null || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const segRaw = c.segments === undefined ? OB3D_SEGMENTS_DEFAULT : num(c.segments);
  if (segRaw === null || segRaw < OB3D_SEGMENTS_MIN || segRaw > OB3D_SEGMENTS_MAX || !Number.isInteger(segRaw)) {
    return { ok: false, error: `segments 需为 ${OB3D_SEGMENTS_MIN}~${OB3D_SEGMENTS_MAX} 的整数` };
  }
  const vSize = c.vertexSize === undefined ? OB3D_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vSize === null || vSize < OB3D_VERTEX_SIZE_MIN || vSize > OB3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${OB3D_VERTEX_SIZE_MIN}~${OB3D_VERTEX_SIZE_MAX}` };
  }

  const boolFields = ['asOcta', 'asBalls', 'asVertices', 'asEdgePoints', 'asFaceCenters', 'asRadii', 'asReadouts'];
  const boolDefaults = {
    asOcta: true, asBalls: true, asVertices: true, asEdgePoints: true,
    asFaceCenters: true, asRadii: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = c[f] === undefined ? boolDefaults[f] : c[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!flags.asOcta && !flags.asBalls) {
    return { ok: false, error: '几何开关 asOcta/asBalls 至少开一个' };
  }

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['octaColor', 'vertexColor', 'radiusColor', 'labelColor'];
  for (const k of colorFields) {
    if (c[k] !== undefined && !(typeof c[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  let ballColors = OB3D_BALL_COLORS.slice();
  if (c.ballColors !== undefined) {
    if (!Array.isArray(c.ballColors) || c.ballColors.length !== 3 ||
        !c.ballColors.every((x) => typeof x === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(x.trim()))) {
      return { ok: false, error: 'ballColors 需为三个合法颜色' };
    }
    ballColors = c.ballColors.map((x) => x.trim());
  }
  const octaColor = color(c.octaColor, DEFAULT_OCTA_EDGE_COLOR);
  const vertexColor = color(c.vertexColor, DEFAULT_VERTEX_COLOR);
  const radiusColor = color(c.radiusColor, DEFAULT_RADIUS_COLOR);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

  const geo = octaballs3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const prefix = c.id === undefined ? 'ob3d' : c.id;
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
  const Vv = geo.vertices.map(r4Vec);
  const Ov = r4Vec(geo.center);
  const Ev = geo.edgePoints.map(r4Vec);
  const Fv = geo.faceCenters.map(r4Vec);

  // 正八面体 12 棱
  if (flags.asOcta) {
    OB3D_EDGE_INDEX.forEach(([i, j], k) => {
      items.push(mkLine(nextIdRaw(`${stem}_e${k}`), Vv[i], Vv[j], octaColor));
    });
  }

  // 三球各三个正交大圆：以 O 为心，半径 R/ρ/r，平面取 xy/xz/yz。
  if (flags.asBalls) {
    const radiusList = [geo.R, geo.rho, geo.r];
    radiusList.forEach((rad, bi) => {
      const col = ballColors[bi];
      const circle = (pa, pb) => {
        const pts = [];
        for (let i = 0; i < segRaw; i++) {
          const th = (2 * Math.PI * i) / segRaw;
          pts.push(r4Vec(add3(geo.center, [
            rad * (Math.cos(th) * pa[0] + Math.sin(th) * pb[0]),
            rad * (Math.cos(th) * pa[1] + Math.sin(th) * pb[1]),
            rad * (Math.cos(th) * pa[2] + Math.sin(th) * pb[2]),
          ])));
        }
        return pts;
      };
      const rings = [
        circle([1, 0, 0], [0, 1, 0]), // xy 平面
        circle([1, 0, 0], [0, 0, 1]), // xz 平面
        circle([0, 1, 0], [0, 0, 1]), // yz 平面
      ];
      rings.forEach((ring, ri) => {
        for (let i = 0; i < segRaw; i++) {
          items.push(mkLine(nextIdRaw(`${stem}_b${bi}_${ri}_${i}`), ring[i], ring[(i + 1) % segRaw], col));
        }
      });
    });
  }

  // 顶点 / 棱中点 / 面心 / 球心小球
  if (flags.asVertices) {
    Vv.forEach((q, i) => items.push(mkPoint(nextIdRaw(`${stem}_v${i}`), q, vertexColor, vSize)));
  }
  if (flags.asEdgePoints) {
    Ev.forEach((q, i) => items.push(mkPoint(nextIdRaw(`${stem}_ep${i}`), q, ballColors[1], vSize * 0.7)));
  }
  if (flags.asFaceCenters) {
    Fv.forEach((q, i) => items.push(mkPoint(nextIdRaw(`${stem}_fc${i}`), q, ballColors[2], vSize * 0.7)));
  }
  items.push(mkPoint(nextIdRaw(`${stem}_o`), Ov, radiusColor, vSize * 0.9));

  // 三条半径指示线：O→顶点(R)、O→棱中点(ρ)、O→面心(r)
  if (flags.asRadii) {
    items.push(mkLine(nextIdRaw(`${stem}_radR`), Ov, Vv[0], ballColors[0]));
    items.push(mkLine(nextIdRaw(`${stem}_radP`), Ov, Ev[0], ballColors[1]));
    items.push(mkLine(nextIdRaw(`${stem}_radRr`), Ov, Fv[0], ballColors[2]));
  }

  // 读数：R / ρ / r 与三球关系
  if (flags.asReadouts) {
    const lift = (q) => r4Vec(add3(q, [0, LABEL_LIFT, 0]));
    items.push(mkLabel(nextIdRaw(`${stem}_lbR`), `外接球 R=√2a/2=${r4(geo.R)}`, lift(Vv[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbP`), `棱切球 ρ=a/2=${r4(geo.rho)}`, lift(Ev[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbr`), `内切球 r=√6a/6=${r4(geo.r)}`, lift(Fv[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbrel`), `R:ρ:r=√6:√3:√2（1/r²=1/R²+1/ρ²）`, lift(Ov)));
  }

  const ch = geo.checks;
  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      a: r4(geo.a), center: r4Vec(geo.center),
      vertices: Vv, edgePoints: Ev, faceCenters: Fv,
      R: r4(geo.R), rho: r4(geo.rho), r: r4(geo.r),
      diag: r4(geo.diag), surface: r4(geo.surface), volume: r4(geo.volume),
      // 最简根号比 R:ρ:r=√6:√3:√2（以 R/√6 为单位长度归一）
      ratio: [r4(Math.sqrt(6)), r4(Math.sqrt(3)), r4(Math.sqrt(2))],
      recipResidual: r4(ch.recipCheck), sqResidual: r4(Math.max(ch.sq21Check, ch.sq32Check)),
      edgeLenCheck: r4(ch.edgeLenCheck), outerCheck: r4(ch.outerCheck),
      edgeDistCheck: r4(ch.edgeDistCheck), edgePerpCheck: r4(ch.edgePerpCheck),
      faceDistCheck: r4(ch.faceDistCheck), facePerpCheck: r4(ch.facePerpCheck),
      faceAntiCheck: r4(ch.faceAntiCheck), diagCheck: r4(ch.diagCheck),
      surfCheck: r4(ch.surfCheck), volCheck: r4(ch.volCheck), surfVolCheck: r4(ch.surfVolCheck),
      segments: segRaw, vertexSize: r4(vSize),
      octaColor, ballColors, vertexColor, radiusColor, labelColor, opacity: lineOpacity,
      ...flags,
      greatCircleCount: flags.asBalls ? 9 : 0,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
