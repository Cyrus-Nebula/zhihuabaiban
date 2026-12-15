import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';

/**
 * 立体画板「正方体内接正四面体（相间顶点 / 星状八面体）inscribedtetra3d · D81」纯函数语义层。
 *
 * 与 js/board3d-{cubeballs,dualpolyhedron,medialtetrahedron,...}.js 同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（正方体的 4 个相间顶点）：给正方体中心 center 与棱长 edge=a，
 * 8 个顶点 (±a/2,±a/2,±a/2)。按「坐标符号乘积」分成互为正交两组，每组 4 个顶点：
 *   组 '+'（积=+1）：(+,+,+),(+,−,−),(−,+,−),(−,−,+)
 *   组 '−'（积=−1）：(−,−,−),(−,+,+),(+,−,+),(+,+,−)
 * 同组任两点符号恰差 2 位（汉明距离 2，必同号积）、共享 1 个相同坐标 ⇒ 落在正方体某一面上，
 * 该棱即该面的面对角线，长度 s=a√2；6 条棱恰对应正方体 6 个面的 6 条面对角线。
 * 两组各构成一个正四面体，二者顶点合起来是正方体全部 8 顶点，穿插成星状八面体。
 *
 * 守恒量（原子校验核心，a=棱长，s=a√2）：
 *   外接球 R=√3·a/2=s√6/4（4 顶点到中心等距）、内切球 r=R/3=a√3/6=s√6/12；
 *   体积 V=a³/3=√2·s³/12（混合积实算），4 个角四面体各 a³/6，V+4·(a³/6)=a³；
 *   重心=外心=中心 center（4 顶点坐标和=4·center）；欧拉 V−E+F=4−6+4=2；
 *   正四面体二面角 cosθ=1/3（θ≈70.5288°）；面对角线长 a√2 且每条棱两端恰固定一个坐标。
 * 任一失败或脏输入整条原子拒绝、零副作用。
 *
 * 与既有命令区别：cubeballs3d 是正方体外接球/棱切球/内切球三球同心（无顶点对偶四面体）；
 * dualpolyhedron3d 是柏拉图立体的面心极对偶（正方体↔正八面体，非顶点内接四面体）；
 * medialtetrahedron3d 是四面体六棱中点八面体体积四分割；tetrahedronvolume3d 只求体积；
 * tetrahedronortho3d 只处理正四面体对棱垂直；polyhedron3d 只画正多面体线框。
 * inscribedtetra3d 专补「正方体内接正四面体 / 相间顶点 / 星状八面体 / 两个穿插正四面体」
 * 考点。2D 的正方形内接三角形在本 3D 分支不认识。
 */

/** 参数边界与默认 */
export const ITEDGE_MIN = 0.2;
export const ITEDGE_MAX = 20;
export const ITEDGE_DEFAULT = 2;
export const IT_ORIENTATIONS = Object.freeze(['plus', 'minus', 'both']);
export const IT_ORIENTATION_DEFAULT = 'both';
export const IT_CIRCLE_SEGMENTS_MIN = 6;
export const IT_CIRCLE_SEGMENTS_MAX = 64;
export const IT_CIRCLE_SEGMENTS_DEFAULT = 24;
export const IT_VERTEX_SIZE_MIN = 0.01;
export const IT_VERTEX_SIZE_MAX = 1;
export const IT_VERTEX_SIZE_DEFAULT = 0.08;
export const IT_LABEL_LIFT_DEFAULT = 0.2;
/** 退化/校验容差 */
export const IT_DEGENERATE_EPS = 1e-9;
export const IT_CHECK_EPS = 1e-7;
export const IT_DEFAULT_CENTER = Object.freeze([0, 0, 0]);
/** 配色：正方体 / '+'四面体 / '−'四面体 / 顶点球 / 球线框 / 标注 */
export const INSCRIBEDTETRA_COLORS = Object.freeze(['#94a3b8', '#e11d48', '#7c3aed', '#f59e0b', '#0ea5e9', '#222222']);

const DEFAULT_LABEL_COLOR = '#222222';

/* 相间顶点组：符号积=+1 与 =−1 */
const SIGN_PLUS = Object.freeze([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]);
const SIGN_MINUS = Object.freeze([[-1, -1, -1], [-1, 1, 1], [1, -1, 1], [1, 1, -1]]);

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len3 = (a) => Math.sqrt(dot3(a, a));
const dist3 = (a, b) => len3(sub3(a, b));
const r4Vec = (p) => p.map((x) => r4(clamp(x)));
/** 混合积 det(u,v,w) */
const det3 = (u, v, w) => u[0] * (v[1] * w[2] - v[2] * w[1])
  - u[1] * (v[0] * w[2] - v[2] * w[0])
  + u[2] * (v[0] * w[1] - v[1] * w[0]);

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parseInscribed3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 由符号三元组生成正方体顶点 */
function cubeVertex(center, a, s) {
  return [center[0] + s[0] * a / 2, center[1] + s[1] * a / 2, center[2] + s[2] * a / 2];
}

/** 同一符号组的 6 条棱（4 顶点两两组合） */
function tetraEdges() {
  const out = [];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) out.push([i, j]);
  return out;
}
const TETRA_EDGE_PAIRS = Object.freeze(tetraEdges());

/**
 * 纯几何解：正方体内接正四面体。
 * 返回 { ok, center, edge, orientation, plusV[4], minusV[4], cubeV[8], s, R, r, V,
 *        cornerV, euler, dihedralCos, checks }。
 */
export function inscribedTetra3DGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;

  const edge = c.edge === undefined ? ITEDGE_DEFAULT : num(c.edge);
  if (edge === null || edge < ITEDGE_MIN || edge > ITEDGE_MAX) {
    return { ok: false, error: `edge 需为 ${ITEDGE_MIN}~${ITEDGE_MAX}` };
  }
  const center = parseInscribed3Point(c.center === undefined ? IT_DEFAULT_CENTER : c.center);
  if (!center) return { ok: false, error: 'center 非法' };
  const orientation = c.orientation === undefined ? IT_ORIENTATION_DEFAULT : c.orientation;
  if (!IT_ORIENTATIONS.includes(orientation)) return { ok: false, error: 'orientation 需为 plus/minus/both' };

  const a = edge;
  const scale = Math.max(1, a, ...center.map(Math.abs));
  const tol = scale * IT_CHECK_EPS;
  const s = a * Math.SQRT2;                 // 面对角线=正四面体棱长
  const R = a * Math.sqrt(3) / 2;           // 外接球半径
  const r = R / 3;                          // 内切球半径
  const V = a * a * a / 3;                  // 正四面体体积
  const cornerV = a * a * a / 6;            // 每个角四面体体积
  const dihedralCos = 1 / 3;                // 二面角 cos

  const plusV = SIGN_PLUS.map((sg) => cubeVertex(center, a, sg));
  const minusV = SIGN_MINUS.map((sg) => cubeVertex(center, a, sg));
  const cubeV = [...plusV, ...minusV];      // 正方体 8 顶点（两组并集）

  // 混合积实算体积 V=|det(v1−v0,v2−v0,v3−v0)|/6
  const vmix = Math.abs(det3(sub3(plusV[1], plusV[0]), sub3(plusV[2], plusV[0]), sub3(plusV[3], plusV[0]))) / 6;

  // 六棱等长校验 + 面对角线校验（两端恰固定一个坐标）
  let edgeErr = 0;
  let faceDiagErr = 0;
  for (const [i, j] of TETRA_EDGE_PAIRS) {
    edgeErr = Math.max(edgeErr, Math.abs(dist3(plusV[i], plusV[j]) - s));
    edgeErr = Math.max(edgeErr, Math.abs(dist3(minusV[i], minusV[j]) - s));
    const sameAxis = [0, 1, 2].filter((k) => Math.abs(plusV[i][k] - plusV[j][k]) < IT_DEGENERATE_EPS);
    if (sameAxis.length !== 1) faceDiagErr += 1;
  }

  // 4 顶点到中心等距 = R
  let radiusErr = 0;
  for (const v of plusV) radiusErr = Math.max(radiusErr, Math.abs(dist3(v, center) - R));
  for (const v of minusV) radiusErr = Math.max(radiusErr, Math.abs(dist3(v, center) - R));

  // 重心 = center（两组的 4 顶点坐标和均值各 = center）
  const centroidOf = (vs) => [0, 1, 2].map((k) => vs.reduce((acc, v) => acc + v[k], 0) / vs.length);
  const plusG = centroidOf(plusV);
  const minusG = centroidOf(minusV);
  const massErr = Math.max(dist3(plusG, center), dist3(minusG, center));

  // 体积守恒与半径比
  const volumeErr = Math.abs(vmix - V);
  const cubeSplitErr = Math.abs(V + 4 * cornerV - a * a * a);
  const ratioErr = Math.abs(R - 3 * r);
  const euler = 4 - 6 + 4;

  if (edgeErr > tol) return { ok: false, error: '六棱非等长 a√2' };
  if (faceDiagErr > 0) return { ok: false, error: '棱非正方体面对角线' };
  if (radiusErr > tol) return { ok: false, error: '顶点到中心非等距 √3a/2' };
  if (massErr > tol) return { ok: false, error: '重心≠正方体中心' };
  if (volumeErr > tol * scale * scale) return { ok: false, error: '混合积体积≠a³/3' };
  if (cubeSplitErr > scale * scale * scale * 1e-9) return { ok: false, error: '体积四分割不守恒 V+4·角=a³' };
  if (ratioErr > tol) return { ok: false, error: '外接球/内切球非 R=3r' };
  if (euler !== 2) return { ok: false, error: '欧拉示性数≠2' };

  return {
    ok: true, center, edge: a, orientation,
    plusV, minusV, cubeV, s, R, r, V, cornerV, dihedralCos, euler, vmix,
    checks: {
      edgeErr, faceDiagErr, radiusErr, massErr,
      volumeErr, cubeSplitErr, ratioErr,
    },
  };
}

/**
 * 由几何解生成画板图元：正方体 12 棱 + 所选四面体 6 棱（-plus/−）+ 顶点球
 * + 可选外接球/内切球大圆线框 + 顶点标注 + 读数。
 */
export function resolveInscribedtetra3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) {
    return { ok: false, error: '命令为空' };
  }
  const c = cmd;

  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorKeys = ['cubeColor', 'plusColor', 'minusColor', 'vertexColor', 'sphereColor', 'labelColor'];
  for (const key of colorKeys) {
    if (c[key] !== undefined && !(typeof c[key] === 'string' && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c[key].trim()))) {
      return { ok: false, error: `${key} 非法` };
    }
  }

  const geo = inscribedTetra3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const circleSegments = c.circleSegments === undefined ? IT_CIRCLE_SEGMENTS_DEFAULT : num(c.circleSegments);
  if (circleSegments === null || !Number.isInteger(circleSegments)
      || circleSegments < IT_CIRCLE_SEGMENTS_MIN || circleSegments > IT_CIRCLE_SEGMENTS_MAX) {
    return { ok: false, error: `circleSegments 需为 ${IT_CIRCLE_SEGMENTS_MIN}~${IT_CIRCLE_SEGMENTS_MAX}` };
  }
  const vertexSize = c.vertexSize === undefined ? IT_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vertexSize === null || vertexSize < IT_VERTEX_SIZE_MIN || vertexSize > IT_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${IT_VERTEX_SIZE_MIN}~${IT_VERTEX_SIZE_MAX}` };
  }
  const labelLift = c.labelLift === undefined ? IT_LABEL_LIFT_DEFAULT : num(c.labelLift);
  if (labelLift === null || labelLift < 0 || labelLift > 5) {
    return { ok: false, error: 'labelLift 需为 0~5' };
  }

  const boolKeys = ['asCube', 'asTetra', 'asVertices', 'asSpheres', 'asLabels', 'asReadouts'];
  const boolDefaults = {
    asCube: true, asTetra: true, asVertices: true,
    asSpheres: false, asLabels: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolKeys) {
    if (c[f] === undefined) { flags[f] = boolDefaults[f]; continue; }
    if (typeof c[f] !== 'boolean') return { ok: false, error: `${f} 需为布尔值` };
    flags[f] = c[f];
  }

  const prefix = c.id === undefined ? 'it3d' : c.id;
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

  const pal = INSCRIBEDTETRA_COLORS;
  let colors = pal.slice();
  if (c.colors !== undefined) {
    if (!Array.isArray(c.colors) || c.colors.length !== pal.length) return { ok: false, error: `colors 需为 ${pal.length} 色数组` };
    if (c.colors.some((x) => typeof x !== 'string')) return { ok: false, error: 'colors 含非字符串' };
    colors = c.colors.map((x) => x.trim());
  }
  const cubeColor = color(c.cubeColor !== undefined ? c.cubeColor : colors[0], pal[0]);
  const plusColor = color(c.plusColor !== undefined ? c.plusColor : colors[1], pal[1]);
  const minusColor = color(c.minusColor !== undefined ? c.minusColor : colors[2], pal[2]);
  const vertexColor = color(c.vertexColor !== undefined ? c.vertexColor : colors[3], pal[3]);
  const sphereColor = color(c.sphereColor !== undefined ? c.sphereColor : colors[4], pal[4]);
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
  const center = geo.center;
  const a = geo.edge;

  // 正方体 12 棱：枚举符号三元组只差 1 位的顶点对
  if (flags.asCube) {
    const allSigns = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) allSigns.push([sx, sy, sz]);
    let e = 0;
    for (let i = 0; i < allSigns.length; i++) {
      for (let j = i + 1; j < allSigns.length; j++) {
        const diff = allSigns[i].filter((v, k) => v !== allSigns[j][k]).length;
        if (diff !== 1) continue;
        items.push(mkLine(
          nextId(`${stem}_ce${e++}`),
          r4Vec(cubeVertex(center, a, allSigns[i])),
          r4Vec(cubeVertex(center, a, allSigns[j])),
          cubeColor,
        ));
      }
    }
  }

  // 四面体 6 棱（按 orientation 选组）
  const drawTetra = (vs, tag, col) => {
    for (let e = 0; e < TETRA_EDGE_PAIRS.length; e++) {
      const [i, j] = TETRA_EDGE_PAIRS[e];
      items.push(mkLine(nextId(`${stem}_${tag}e${e}`), r4Vec(vs[i]), r4Vec(vs[j]), col));
    }
  };
  if (flags.asTetra) {
    if (geo.orientation === 'plus' || geo.orientation === 'both') drawTetra(geo.plusV, 'p', plusColor);
    if (geo.orientation === 'minus' || geo.orientation === 'both') drawTetra(geo.minusV, 'm', minusColor);
  }

  // 顶点球
  if (flags.asVertices) {
    const groups = [];
    if (geo.orientation === 'plus' || geo.orientation === 'both') groups.push(['p', geo.plusV, plusColor]);
    if (geo.orientation === 'minus' || geo.orientation === 'both') groups.push(['m', geo.minusV, minusColor]);
    for (const [tag, vs, col] of groups) {
      vs.forEach((q, i) => items.push(mkPoint(nextId(`${stem}_${tag}v${i}`), r4Vec(q), col, vertexSize * 1.4)));
    }
  }

  // 外接球 / 内切球大圆线框（3 正交大圆各 circleSegments 段）
  if (flags.asSpheres) {
    const basis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const planes = [[basis[0], basis[1]], [basis[1], basis[2]], [basis[0], basis[2]]];
    let si = 0;
    for (const [radius, tag] of [[geo.R, 'R'], [geo.r, 'r']]) {
      for (const [u, v] of planes) {
        for (let k = 0; k < circleSegments; k++) {
          const t0 = (k / circleSegments) * 2 * Math.PI;
          const t1 = ((k + 1) / circleSegments) * 2 * Math.PI;
          const pt = (t) => add3(center, add3(mul3(u, radius * Math.cos(t)), mul3(v, radius * Math.sin(t))));
          items.push(mkLine(nextId(`${stem}_s${tag}${si++}`), r4Vec(pt(t0)), r4Vec(pt(t1)), sphereColor, Math.min(lineOpacity, 0.6)));
        }
      }
    }
  }

  // 顶点标注（正四面体 4 顶点 A/B/C/D，'−'组 A'/B'/C'/D'）
  if (flags.asLabels) {
    const labelOf = ['A', 'B', 'C', 'D'];
    if (geo.orientation === 'plus' || geo.orientation === 'both') {
      geo.plusV.forEach((q, i) => {
        items.push(mkLabel(nextId(`${stem}_pl${i}`), labelOf[i], r4Vec(add3(q, mul3([0, 0, 1], labelLift)))));
      });
    }
    if (geo.orientation === 'minus' || geo.orientation === 'both') {
      geo.minusV.forEach((q, i) => {
        items.push(mkLabel(nextId(`${stem}_ml${i}`), `${labelOf[i]}′`, r4Vec(add3(q, mul3([0, 0, 1], labelLift)))));
      });
    }
  }

  // 读数标签
  if (flags.asReadouts) {
    const anchor = r4Vec(add3(center, [0, 0, geo.R + labelLift * 3]));
    const lift = (n) => r4Vec(add3(center, [0, 0, geo.R + labelLift * (3 + n)]));
    items.push(mkLabel(nextId(`${stem}_lbtitle`), `正方体内接正四面体：棱长 a=${r4(a)} 面对角线 s=a√2=${r4(geo.s)} 外接球 R=√3a/2=${r4(geo.R)} 内切球 r=R/3=${r4(geo.r)}`, anchor));
    items.push(mkLabel(nextId(`${stem}_lbvol`), `正四面体体积 V=a³/3=${r4(geo.V)}；4 角四面体各 a³/6=${r4(geo.cornerV)}；V+4·角=a³=${r4(a * a * a)}`, lift(1)));
    items.push(mkLabel(nextId(`${stem}_lbeuler`), `拓扑 V=4 E=6 F=4 欧拉=${geo.euler}；二面角 cosθ=1/3 (θ≈70.53°)；重心=外心=中心`, lift(2)));
    items.push(mkLabel(nextId(`${stem}_lbori`), `取向=${geo.orientation}（${geo.orientation === 'both' ? '两组穿插=星状八面体' : '单组正四面体'}）`, lift(3)));
  }

  return {
    ok: true,
    items,
    meta: {
      id: prefix, center: r4Vec(center), edge: r4(a), orientation: geo.orientation,
      s: r4(geo.s), R: r4(geo.R), r: r4(geo.r), V: r4(geo.V), cornerV: r4(geo.cornerV),
      vmix: r4(geo.vmix), cubeVol: r4(a * a * a), euler: geo.euler, dihedralCos: r4(geo.dihedralCos),
      plusV: geo.plusV.map(r4Vec), minusV: geo.minusV.map(r4Vec),
      checks: Object.fromEntries(Object.entries(geo.checks).map(([k, v]) => [k, r4(v)])),
      cubeColor, plusColor, minusColor, vertexColor, sphereColor, labelColor, colors, opacity: lineOpacity,
      vertexSize: r4(vertexSize), circleSegments, labelLift: r4(labelLift), ...flags,
      segmentCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
