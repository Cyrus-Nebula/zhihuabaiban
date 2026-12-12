import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「正方体三球切接关系（cubeballs3d · D69）」纯函数语义层。
 *
 * 与 js/board3d-solidmetrics.js / -circumsphere.js / -tetrahedronortho.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（正方体棱长 a，中心 O，三组面法向取 x/y/z）：
 *   顶点    V = O + (±a/2, ±a/2, ±a/2)                       （8 个）
 *   棱中点  E = 两相邻顶点均值                                  （12 个）
 *   面心    F = O + (±a/2,0,0)/(0,±a/2,0)/(0,0,±a/2)         （6 个）
 *   外接球  R = √3·a/2（球心到 8 顶点等距，直径=体对角线 √3·a）
 *   棱切球  ρ = √2·a/2（球心到 12 棱中点等距，切 12 条棱，直径=面对角线 √2·a）
 *   内切球  r = a/2    （球心到 6 面心等距，切 6 个面，直径=棱长 a）
 *   三球同心于 O。核心关系 R:ρ:r = √3:√2:1 且 R² = ρ² + r²（球半径勾股链）。
 *
 * 守恒（任一失败整条零副作用拒绝）：
 *   8 顶点到 O 距离恒 R、12 棱中点到 O 距离恒 ρ、6 面心到 O 距离恒 r；
 *   棱中点与 O 连线垂直该棱、面心与 O 连线垂直该面；
 *   R²=ρ²+r²、R:ρ:r=√3:√2:1、r<ρ<R。
 *
 * 与既有命令区别：
 *   - solidmetrics3d：画正多面体的外接球与内切球（双球）+ 欧拉公式，不画棱切球、
 *     不验证三球半径链 R²=ρ²+r²；
 *   - circumsphere3d / insphere3d / euler3d：只处理四面体（四点）；
 *   - polyhedron3d：只画正多面体线框 + 顶点，无球。
 *   cubeballs3d 专补「正方体外接球/棱切球/内切球三球同心、半径比 √3:√2:1」考点。
 */

/** 参数边界与默认 */
export const CB3D_LENGTH_MIN = 0.2;
export const CB3D_LENGTH_MAX = 20;
export const CB3D_LENGTH_DEFAULT = 2;
export const CB3D_SEGMENTS_MIN = 8;
export const CB3D_SEGMENTS_MAX = 64;
export const CB3D_SEGMENTS_DEFAULT = 24;
export const CB3D_VERTEX_SIZE_MIN = 0.01;
export const CB3D_VERTEX_SIZE_MAX = 1;
export const CB3D_VERTEX_SIZE_DEFAULT = 0.08;
/** 退化/守恒判定容差 */
export const CB3D_DEGENERATE_EPS = 1e-9;
export const CB3D_CHECK_EPS = 1e-7;
/** 默认中心 */
export const CB3D_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
/** 三球配色：外接球 / 棱切球 / 内切球 */
export const CB3D_BALL_COLORS = Object.freeze(['#e11d48', '#7c3aed', '#0891b2']);

const DEFAULT_CUBE_EDGE_COLOR = '#4f6bed';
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
export function parseCB3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 正方体 8 顶点（顺序固定），棱长 a、中心 O */
export function cubeVertices(a, center) {
  const h = a / 2;
  const signs = [
    [1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1],
    [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1],
  ];
  return signs.map((s) => add3(center, [s[0] * h, s[1] * h, s[2] * h]));
}

/** 12 条棱的顶点索引对 */
export const CB3D_EDGE_INDEX = Object.freeze([
  [0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3],
  [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7],
]);

/** 6 个面心及其外法向（单位轴） */
export const CB3D_FACES = Object.freeze([
  Object.freeze({ n: [1, 0, 0] }), Object.freeze({ n: [-1, 0, 0] }),
  Object.freeze({ n: [0, 1, 0] }), Object.freeze({ n: [0, -1, 0] }),
  Object.freeze({ n: [0, 0, 1] }), Object.freeze({ n: [0, 0, -1] }),
]);

/**
 * 正方体三球几何解。
 * 返回 8 顶点、12 棱中点、6 面心、三个半径 R/ρ/r、三球守恒残差。
 */
export function cubeballs3DGeometry(cmd) {
  if (cmd === null || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const aRaw = c.a === undefined ? CB3D_LENGTH_DEFAULT : num(c.a);
  if (aRaw === null || aRaw < CB3D_LENGTH_MIN || aRaw > CB3D_LENGTH_MAX) {
    return { ok: false, error: `a 需为 ${CB3D_LENGTH_MIN}~${CB3D_LENGTH_MAX}` };
  }
  const O = parseCB3Point(c.center === undefined ? CB3D_DEFAULT_CENTER : c.center);
  if (!O) return { ok: false, error: 'center 非法' };
  if (!(aRaw > CB3D_DEGENERATE_EPS)) return { ok: false, error: '棱长退化' };

  const V = cubeVertices(aRaw, O);
  const edgePoints = CB3D_EDGE_INDEX.map(([i, j]) => mul3(add3(V[i], V[j]), 0.5));
  const faces = CB3D_FACES.map((f) => ({ n: f.n, f: add3(O, mul3(f.n, aRaw / 2)) }));

  const R = Math.sqrt(3) * aRaw / 2;   // 外接球：球心到顶点
  const rho = Math.sqrt(2) * aRaw / 2; // 棱切球：球心到棱中点
  const r = aRaw / 2;                  // 内切球：球心到面心

  // 顶点到 O 恒 R
  let outerCheck = 0;
  for (const p of V) outerCheck = Math.max(outerCheck, Math.abs(dist3(p, O) - R));
  // 棱中点到 O 恒 ρ，且 O→棱中点 垂直该棱
  let edgeDistCheck = 0, edgePerpCheck = 0;
  CB3D_EDGE_INDEX.forEach(([i, j], k) => {
    edgeDistCheck = Math.max(edgeDistCheck, Math.abs(dist3(edgePoints[k], O) - rho));
    const edgeDir = sub3(V[j], V[i]);
    edgePerpCheck = Math.max(edgePerpCheck, Math.abs(dot3(sub3(edgePoints[k], O), edgeDir)) / (len3(edgeDir) || 1));
  });
  // 面心到 O 恒 r，且 O→面心 平行外法向
  let faceDistCheck = 0, facePerpCheck = 0;
  for (const fc of faces) {
    faceDistCheck = Math.max(faceDistCheck, Math.abs(dist3(fc.f, O) - r));
    const of = sub3(fc.f, O);
    const cross = [
      of[1] * fc.n[2] - of[2] * fc.n[1],
      of[2] * fc.n[0] - of[0] * fc.n[2],
      of[0] * fc.n[1] - of[1] * fc.n[0],
    ];
    facePerpCheck = Math.max(facePerpCheck, len3(cross));
  }
  // 半径链：R²=ρ²+r²、比例 √3:√2:1、r<ρ<R
  const pythCheck = Math.abs(R * R - (rho * rho + r * r));
  const ratioCheck = Math.max(
    Math.abs(R / r - Math.sqrt(3)),
    Math.abs(rho / r - Math.SQRT2),
  );
  const orderOk = r < rho && rho < R;

  const tol = aRaw * CB3D_CHECK_EPS;
  if (outerCheck > tol || edgeDistCheck > tol || faceDistCheck > tol) {
    return { ok: false, error: '三球半径与顶点/棱中点/面心距离不一致' };
  }
  if (edgePerpCheck > tol || facePerpCheck > tol) {
    return { ok: false, error: '切点半径未垂直对应棱/面' };
  }
  if (pythCheck > tol || ratioCheck > CB3D_CHECK_EPS || !orderOk) {
    return { ok: false, error: '三球半径链 R²=ρ²+r² 或 R:ρ:r=√3:√2:1 不成立' };
  }

  return {
    ok: true, a: aRaw, center: O, vertices: V, edgePoints, faces,
    R, rho, r,
    checks: {
      outerCheck, edgeDistCheck, edgePerpCheck, faceDistCheck,
      facePerpCheck, pythCheck, ratioCheck,
    },
  };
}

/**
 * 由几何解生成画板图元：正方体 12 棱 + 三球各三正交大圆线框
 * + 顶点/棱中点/面心/球心小球 + 三条半径指示线 + R/ρ/r 读数。
 * 具体开关与样式在 resolveCubeballs3D 中处理。
 */
export function resolveCubeballs3D(cmd, state) {
  if (cmd === null || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const c = cmd && typeof cmd === 'object' ? cmd : {};

  const segRaw = c.segments === undefined ? CB3D_SEGMENTS_DEFAULT : num(c.segments);
  if (segRaw === null || segRaw < CB3D_SEGMENTS_MIN || segRaw > CB3D_SEGMENTS_MAX || !Number.isInteger(segRaw)) {
    return { ok: false, error: `segments 需为 ${CB3D_SEGMENTS_MIN}~${CB3D_SEGMENTS_MAX} 的整数` };
  }
  const vSize = c.vertexSize === undefined ? CB3D_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vSize === null || vSize < CB3D_VERTEX_SIZE_MIN || vSize > CB3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${CB3D_VERTEX_SIZE_MIN}~${CB3D_VERTEX_SIZE_MAX}` };
  }

  const boolFields = ['asCube', 'asBalls', 'asVertices', 'asEdgePoints', 'asFaceCenters', 'asRadii', 'asReadouts'];
  const boolDefaults = {
    asCube: true, asBalls: true, asVertices: true, asEdgePoints: true,
    asFaceCenters: true, asRadii: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = c[f] === undefined ? boolDefaults[f] : c[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (!flags.asCube && !flags.asBalls) {
    return { ok: false, error: '几何开关 asCube/asBalls 至少开一个' };
  }

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['cubeColor', 'vertexColor', 'radiusColor', 'labelColor'];
  for (const k of colorFields) {
    if (c[k] !== undefined && !(typeof c[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  let ballColors = CB3D_BALL_COLORS.slice();
  if (c.ballColors !== undefined) {
    if (!Array.isArray(c.ballColors) || c.ballColors.length !== 3 ||
        !c.ballColors.every((x) => typeof x === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(x.trim()))) {
      return { ok: false, error: 'ballColors 需为三个合法颜色' };
    }
    ballColors = c.ballColors.map((x) => x.trim());
  }
  const cubeColor = color(c.cubeColor, DEFAULT_CUBE_EDGE_COLOR);
  const vertexColor = color(c.vertexColor, DEFAULT_VERTEX_COLOR);
  const radiusColor = color(c.radiusColor, DEFAULT_RADIUS_COLOR);
  const labelColor = color(c.labelColor, DEFAULT_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

  const geo = cubeballs3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const prefix = c.id === undefined ? 'cb3d' : c.id;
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
  const Fv = geo.faces.map((fc) => r4Vec(fc.f));

  // 正方体 12 棱
  if (flags.asCube) {
    CB3D_EDGE_INDEX.forEach(([i, j], k) => {
      items.push(mkLine(nextIdRaw(`${stem}_e${k}`), Vv[i], Vv[j], cubeColor));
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
    items.push(mkLabel(nextIdRaw(`${stem}_lbR`), `外接球 R=√3a/2=${r4(geo.R)}`, lift(Vv[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbP`), `棱切球 ρ=√2a/2=${r4(geo.rho)}`, lift(Ev[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbr`), `内切球 r=a/2=${r4(geo.r)}`, lift(Fv[0])));
    items.push(mkLabel(nextIdRaw(`${stem}_lbrel`), `R:ρ:r=√3:√2:1，R²=ρ²+r²`, lift(Ov)));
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
      ratio: [r4(geo.R / geo.r), r4(geo.rho / geo.r), 1],
      pythResidual: r4(ch.pythCheck), ratioResidual: r4(ch.ratioCheck),
      outerCheck: r4(ch.outerCheck), edgeDistCheck: r4(ch.edgeDistCheck),
      edgePerpCheck: r4(ch.edgePerpCheck), faceDistCheck: r4(ch.faceDistCheck),
      facePerpCheck: r4(ch.facePerpCheck),
      segments: segRaw, vertexSize: r4(vSize),
      cubeColor, ballColors, vertexColor, radiusColor, labelColor, opacity: lineOpacity,
      ...flags,
      greatCircleCount: flags.asBalls ? 9 : 0,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
