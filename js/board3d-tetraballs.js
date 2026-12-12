import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「正四面体三球切接关系（tetraballs3d · D71）」纯函数语义层。
 *
 * 与 js/board3d-cubeballs.js / -tetrahedronortho.js / -solidmetrics.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（正四面体棱长 a，中心 O＝外心＝内心＝棱切球心＝重心）：
 *   顶点    Pi = O + s·(1,1,1)/(1,−1,−1)/(−1,1,−1)/(−1,−1,1)，s=a/(2√2)   （4 个）
 *   棱中点  Mij = (Pi+Pj)/2                                                （6 个）
 *   面心    Fi = 对面三顶点均值 = O − (Pi−O)/3                             （4 个）
 *   外接球  R  = √6·a/4（球心到 4 顶点等距，直径=√6·a/2）
 *   棱切球  ρ  = √2·a/4（球心到 6 棱中点等距，切 6 条棱，切点即棱中点）
 *   内切球  r  = √6·a/12 = R/3（球心到 4 面心等距，切 4 个面）
 *   高      h  = R + r = 4R/3 = √6·a/3；球心分高比 = R:r = 3:1
 *   表面积  S  = √3·a²；体积 V = S·r/3 = √2·a³/12
 *   三球同心于 O。核心关系 R=3r、ρ=√3·r、ρ²=R·r（等比中项），
 *   即 R:ρ:r = 3:√3:1（公比 √3 的等比数列）。
 *
 * 守恒（任一失败整条零副作用拒绝）：
 *   6 棱等长 a；4 顶点到 O 恒 R；6 棱中点到 O 恒 ρ 且 O→棱中点 ⊥ 该棱；
 *   4 面心到 O 恒 r 且 O→面心 ⊥ 该面且 Fi = O−(Pi−O)/3；
 *   R=3r、ρ=√3·r、ρ²=R·r、h=4r、V=S·r/3=√2·a³/12、r<ρ<R。
 *
 * 与既有命令区别：
 *   - cubeballs3d：只处理正方体三球（R:ρ:r=√3:√2:1、R²=ρ²+r²）；
 *   - tetrahedronortho3d：只处理正四面体对棱垂直与对棱中点连线，无球；
 *   - tetrahedronvolume3d / medialtetrahedron3d：只求体积/中点截面，无球；
 *   - solidmetrics3d：正多面体外接球+内切球双球验欧拉，无棱切球、无 R=3r 链；
 *   - circumsphere3d / insphere3d / euler3d：只处理任意四面体的单球。
 *   tetraballs3d 专补「正四面体外接球/棱切球/内切球三球同心、R=3r、R:ρ:r=3:√3:1」考点。
 */

/** 参数边界与默认 */
export const TB3D_LENGTH_MIN = 0.2;
export const TB3D_LENGTH_MAX = 20;
export const TB3D_LENGTH_DEFAULT = 2;
export const TB3D_SEGMENTS_MIN = 8;
export const TB3D_SEGMENTS_MAX = 64;
export const TB3D_SEGMENTS_DEFAULT = 24;
export const TB3D_VERTEX_SIZE_MIN = 0.01;
export const TB3D_VERTEX_SIZE_MAX = 1;
export const TB3D_VERTEX_SIZE_DEFAULT = 0.08;
/** 退化/守恒判定容差 */
export const TB3D_DEGENERATE_EPS = 1e-9;
export const TB3D_CHECK_EPS = 1e-7;
/** 默认中心 */
export const TB3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
/** 三球配色：外接球 / 棱切球 / 内切球 */
export const TB3D_BALL_COLORS = Object.freeze(['#e11d48', '#7c3aed', '#0891b2']);

const DEFAULT_TETRA_EDGE_COLOR = '#4f6bed';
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
export function parseTB3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 正四面体 4 顶点（顺序固定），棱长 a、中心 O */
export function regularTetrahedronVertices(a, center) {
  const s = a / (2 * Math.SQRT2);
  const signs = [
    [1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1],
  ];
  return signs.map((g) => add3(center, mul3(g, s)));
}

/** 6 条棱的顶点索引对 */
export const TB3D_EDGE_INDEX = Object.freeze([
  [0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3],
]);

/** 4 个面（每个面由「对面顶点号」确定的三顶点组成） */
export const TB3D_FACES = Object.freeze([
  Object.freeze([1, 2, 3]),
  Object.freeze([0, 2, 3]),
  Object.freeze([0, 1, 3]),
  Object.freeze([0, 1, 2]),
]);

/**
 * 正四面体三球几何解。
 * 返回 4 顶点、6 棱中点、4 面心、三半径 R/ρ/r、高 h、表面积 S、体积 V 与守恒残差。
 */
export function tetraballs3DGeometry(cmd) {
  if (cmd === null || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const aRaw = c.a === undefined ? TB3D_LENGTH_DEFAULT : num(c.a);
  if (aRaw === null || aRaw < TB3D_LENGTH_MIN || aRaw > TB3D_LENGTH_MAX) {
    return { ok: false, error: `a 需为 ${TB3D_LENGTH_MIN}~${TB3D_LENGTH_MAX}` };
  }
  const O = parseTB3Point(c.center === undefined ? TB3D_DEFAULT_CENTER : c.center);
  if (!O) return { ok: false, error: 'center 非法' };
  if (!(aRaw > TB3D_DEGENERATE_EPS)) return { ok: false, error: '棱长退化' };

  const V = regularTetrahedronVertices(aRaw, O);
  const edgePoints = TB3D_EDGE_INDEX.map(([i, j]) => mul3(add3(V[i], V[j]), 0.5));
  const faceCenters = TB3D_FACES.map((ids) =>
    mul3(ids.reduce((acc, i) => add3(acc, V[i]), [0, 0, 0]), 1 / 3)
  );

  const R = Math.sqrt(6) * aRaw / 4;    // 外接球：球心到顶点
  const rho = Math.sqrt(2) * aRaw / 4;  // 棱切球：球心到棱中点
  const r = R / 3;                      // 内切球：球心到面心 = √6·a/12
  const h = R + r;                      // 高 = 4r = 4R/3 = √6·a/3
  const surface = Math.sqrt(3) * aRaw * aRaw;
  const volume = surface * r / 3;       // = √2·a³/12

  // 六棱等长 a
  let edgeLenCheck = 0;
  for (const [i, j] of TB3D_EDGE_INDEX) {
    edgeLenCheck = Math.max(edgeLenCheck, Math.abs(dist3(V[i], V[j]) - aRaw));
  }
  // 四顶点到 O 恒 R
  let outerCheck = 0;
  for (const p of V) outerCheck = Math.max(outerCheck, Math.abs(dist3(p, O) - R));
  // 六棱中点到 O 恒 ρ，且 O→棱中点 ⊥ 该棱
  let edgeDistCheck = 0, edgePerpCheck = 0;
  TB3D_EDGE_INDEX.forEach(([i, j], k) => {
    edgeDistCheck = Math.max(edgeDistCheck, Math.abs(dist3(edgePoints[k], O) - rho));
    const dir = sub3(V[j], V[i]);
    edgePerpCheck = Math.max(edgePerpCheck, Math.abs(dot3(sub3(edgePoints[k], O), dir)) / (len3(dir) || 1));
  });
  // 四面心到 O 恒 r、O→面心 ⊥ 该面、且 Fi=O−(Pi−O)/3
  let faceDistCheck = 0, facePerpCheck = 0, faceAntiCheck = 0;
  TB3D_FACES.forEach((ids, i) => {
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
    faceAntiCheck = Math.max(faceAntiCheck, len3(add3(of, mul3(sub3(V[i], O), 1 / 3))));
  });
  // 三球半径链：R=3r、ρ=√3·r、ρ²=R·r、h=4r、V=S·r/3=√2·a³/12、r<ρ<R
  const tripleCheck = Math.abs(R - 3 * r);
  const rhoCheck = Math.abs(rho - Math.sqrt(3) * r);
  const gmCheck = Math.abs(rho * rho - R * r);
  const hCheck = Math.abs(h - 4 * r);
  const volCheck = Math.abs(volume - Math.sqrt(2) * aRaw * aRaw * aRaw / 12);
  const orderOk = r < rho && rho < R;

  const tol = aRaw * TB3D_CHECK_EPS;
  if (edgeLenCheck > tol || outerCheck > tol || edgeDistCheck > tol || faceDistCheck > tol) {
    return { ok: false, error: '三球半径与顶点/棱中点/面心距离或六棱等长不一致' };
  }
  if (edgePerpCheck > tol || facePerpCheck > tol || faceAntiCheck > tol) {
    return { ok: false, error: '切点半径未垂直对应棱/面或面心不在对面顶点反向' };
  }
  if (tripleCheck > tol || rhoCheck > tol || gmCheck > tol * aRaw || hCheck > tol ||
      volCheck > tol * aRaw * aRaw || !orderOk) {
    return { ok: false, error: '三球半径链 R=3r / ρ=√3·r / ρ²=R·r 或高、体积守恒不成立' };
  }

  return {
    ok: true, a: aRaw, center: O,
    vertices: V, edgePoints, faceCenters,
    R, rho, r, h, surface, volume,
    checks: {
      edgeLenCheck, outerCheck, edgeDistCheck, edgePerpCheck,
      faceDistCheck, facePerpCheck, faceAntiCheck,
      tripleCheck, rhoCheck, gmCheck, hCheck, volCheck,
    },
  };
}

/**
 * 由几何解生成画板图元：正四面体 6 棱 + 三球各三正交大圆线框
 * + 顶点/棱中点/面心/球心小球 + 三条半径指示线 + R/ρ/r 读数。
 * 具体开关与样式在 resolveTetraballs3D 中处理。
 */
export function resolveTetraballs3D(cmd, state) {
  if (cmd === null || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const segRaw = c.segments === undefined ? TB3D_SEGMENTS_DEFAULT : num(c.segments);
  if (segRaw === null || segRaw < TB3D_SEGMENTS_MIN || segRaw > TB3D_SEGMENTS_MAX || !Number.isInteger(segRaw)) {
    return { ok: false, error: `segments 需为 ${TB3D_SEGMENTS_MIN}~${TB3D_SEGMENTS_MAX} 的整数` };
  }
  const vSize = c.vertexSize === undefined ? TB3D_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vSize === null || vSize < TB3D_VERTEX_SIZE_MIN || vSize > TB3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${TB3D_VERTEX_SIZE_MIN}~${TB3D_VERTEX_SIZE_MAX}` };
  }

  const boolFields = ['asTetra', 'asBalls', 'asVertices', 'asEdgePoints', 'asFaceCenters', 'asRadii', 'asReadouts'];
  const boolDefaults = {
    asTetra: true, asBalls: true, asVertices: true, asEdgePoints: true,
    asFaceCenters: true, asRadii: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = c[f] === undefined ? boolDefaults[f] : c[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!flags.asTetra && !flags.asBalls) {
    return { ok: false, error: '几何开关 asTetra/asBalls 至少开一个' };
  }

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['tetraColor', 'vertexColor', 'radiusColor', 'labelColor'];
  for (const k of colorFields) {
    if (c[k] !== undefined && !(typeof c[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  let ballColors = TB3D_BALL_COLORS.slice();
  if (c.ballColors !== undefined) {
    if (!Array.isArray(c.ballColors) || c.ballColors.length !== 3 ||
        !c.ballColors.every((x) => typeof x === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(x.trim()))) {
      return { ok: false, error: 'ballColors 需为三个合法颜色' };
    }
    ballColors = c.ballColors.map((x) => x.trim());
  }
  const tetraColor = color(c.tetraColor, DEFAULT_TETRA_EDGE_COLOR);
  const vertexColor = color(c.vertexColor, DEFAULT_VERTEX_COLOR);
  const radiusColor = color(c.radiusColor, DEFAULT_RADIUS_COLOR);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

  const geo = tetraballs3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const prefix = c.id === undefined ? 'tb3d' : c.id;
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

  // 正四面体 6 棱
  if (flags.asTetra) {
    TB3D_EDGE_INDEX.forEach(([i, j], k) => {
      items.push(mkLine(nextIdRaw(`${stem}_e${k}`), Vv[i], Vv[j], tetraColor));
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
    items.push(mkLabel(nextIdRaw(`${stem}_lbR`), `外接球 R=√6a/4=${r4(geo.R)}`, lift(Vv[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbP`), `棱切球 ρ=√2a/4=${r4(geo.rho)}`, lift(Ev[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbr`), `内切球 r=R/3=√6a/12=${r4(geo.r)}`, lift(Fv[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbrel`), `R:ρ:r=3:√3:1（R=3r，ρ²=R·r）`, lift(Ov)));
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
      h: r4(geo.h), surface: r4(geo.surface), volume: r4(geo.volume),
      ratio: [r4(geo.R / geo.r), r4(geo.rho / geo.r), 1],
      gmResidual: r4(ch.gmCheck), ratioResidual: r4(Math.max(ch.tripleCheck, ch.rhoCheck)),
      edgeLenCheck: r4(ch.edgeLenCheck), outerCheck: r4(ch.outerCheck),
      edgeDistCheck: r4(ch.edgeDistCheck), edgePerpCheck: r4(ch.edgePerpCheck),
      faceDistCheck: r4(ch.faceDistCheck), facePerpCheck: r4(ch.facePerpCheck),
      faceAntiCheck: r4(ch.faceAntiCheck), hCheck: r4(ch.hCheck), volCheck: r4(ch.volCheck),
      segments: segRaw, vertexSize: r4(vSize),
      tetraColor, ballColors, vertexColor, radiusColor, labelColor, opacity: lineOpacity,
      ...flags,
      greatCircleCount: flags.asBalls ? 9 : 0,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
