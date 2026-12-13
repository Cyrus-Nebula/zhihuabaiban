import { num, isId, clamp, r4, color, opacity } from './board3d-common.js';
export { num } from './board3d-common.js';
/**
 * 立体画板「拟柱体体积公式（prismatoid3d · D74）」纯函数语义层。
 *
 * 与 js/board3d-exsphere.js / -tetraballs.js 等同口径：
 *   - 不 import three、不碰 DOM、不调用任何画板 api，可在 Node 无头环境直接回归；
 *   - 全程只读入参，输出全新对象 / 数组，绝不修改 cmd / state；
 *   - 复用 board3d-common.js 的 num / isId / clamp / r4 / color / opacity。
 *
 * 几何口径（上下底平行、顶点一一对应的拟柱体）：
 *   下底环 B[0..n-1]、上底环 T[0..n-1]，中截面 M[i]=(B[i]+T[i])/2；
 *   Newell 面积向量求 S₀=|ΣBᵢ×Bᵢ₊₁|/2、S₁、Sₘ；
 *   高 h=|(T₀−B₀)·û|（û 为下底单位法向，要求全部 Tᵢ 到下底平面等距）；
 *   Simpson / 拟柱体公式  V = h/6·(S₀ + 4Sₘ + S₁)。
 *   三特例：
 *     棱柱  Tᵢ=Bᵢ+v  ⇒ S₀=Sₘ=S₁，V=S₀h；
 *     棱锥  Tᵢ≡A     ⇒ Sₘ=S₀/4、S₁=0，V=S₀h/3；
 *     棱台  Tᵢ=A+k(Bᵢ−A) ⇒ √S₁=k√S₀、Sₘ=((1+k)/2)²S₀，
 *           V=h/3(S₀+√(S₀S₁)+S₁)（与 Simpson 逐项一致）。
 *
 * 守恒（任一失败整条零副作用拒绝）：
 *   两环等长 3~12 点、下底与上底各自非退化、h>0、三面积>0；
 *   上底各点到下底平面等距（上下底平行）；
 *   整体 Simpson 与「沿 B₀ 三角化为 n−2 个小拟柱体分别 Simpson」求和零残差；
 *   棱柱/棱锥/棱台三特例识别时经典公式与 Simpson 零残差。
 *
 * 与既有命令区别：
 *   - prism3d / pyramid3d / frustum3d：分别画棱柱/棱锥/棱台，无统一 Simpson 公式对照；
 *   - sectionprism3d / sectionpyramid3d：平行截面体积按高线性/立方分割，非拟柱体通式；
 *   - tetrahedronvolume3d：仅四面体标量三重积，无中截面；
 *   prismatoid3d 专补「拟柱体/辛普森公式 V=h/6(S₀+4Sₘ+S₁) 统一棱柱棱锥棱台」考点。
 */

/** 参数边界与默认 */
export const PZ3D_VERTS_MIN = 3;
export const PZ3D_VERTS_MAX = 12;
export const PZ3D_RATIO_MIN = 0;
export const PZ3D_RATIO_MAX = 1;
export const PZ3D_VERTEX_SIZE_MIN = 0.01;
export const PZ3D_VERTEX_SIZE_MAX = 1;
export const PZ3D_VERTEX_SIZE_DEFAULT = 0.08;
/** 退化/守恒判定容差 */
export const PZ3D_DEGENERATE_EPS = 1e-9;
export const PZ3D_CHECK_EPS = 1e-7;
/** 默认正四棱台：下底 (±1,±1,0)，顶点 (0,0,4)，相似比 1/2 */
export const PZ3D_DEFAULT_BASE = Object.freeze([
  Object.freeze([-1, -1, 0]), Object.freeze([1, -1, 0]),
  Object.freeze([1, 1, 0]), Object.freeze([-1, 1, 0]),
]);
export const PZ3D_DEFAULT_APEX = Object.freeze([0, 0, 4]);
export const PZ3D_DEFAULT_RATIO = 0.5;
/** 配色 */
export const PZ3D_SOLID_COLOR = '#4f6bed';
export const PZ3D_TOP_COLOR = '#0891b2';
export const PZ3D_MID_COLOR = '#e11d48';
export const PZ3D_HEIGHT_COLOR = '#6b7280';
export const PZ3D_LABEL_COLOR = '#222222';

const DEFAULT_VERTEX_COLOR = '#111827';
const LABEL_LIFT = 0.16;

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
const dist3 = (a, b) => len3(sub3(a, b));
const r4Vec = (p) => p.map((x) => r4(clamp(x)));

/** 解析三维点（数字或数字字符串数组，坐标钳制） */
export function parsePZ3Point(v) {
  if (!Array.isArray(v) || v.length !== 3) return null;
  const out = v.map(num);
  return out.every((x) => x !== null) ? out.map(clamp) : null;
}

/** 解析顶点环（长度 3~12，逐点解析） */
export function parsePZ3Ring(v) {
  if (!Array.isArray(v) || v.length < PZ3D_VERTS_MIN || v.length > PZ3D_VERTS_MAX) return null;
  const ring = v.map(parsePZ3Point);
  return ring.some((p) => p === null) ? null : ring;
}

/** Newell 面积向量：模为面积，方向为环法向 */
export function newellAreaVector(ring) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    x += a[1] * b[2] - a[2] * b[1];
    y += a[2] * b[0] - a[0] * b[2];
    z += a[0] * b[1] - a[1] * b[0];
  }
  return [x / 2, y / 2, z / 2];
}

/** 中点环 */
export function midRing(base, top) {
  return base.map((p, i) => mul3(add3(p, top[i]), 0.5));
}

/** 由下底 + 顶点 + 相似比生成上底环（棱台/棱锥） */
export function ringFromApex(base, apex, k) {
  return base.map((p) => add3(apex, mul3(sub3(p, apex), k)));
}

/**
 * 拟柱体几何解。
 * 输入模式：
 *   (a) base + top（显式两环）
 *   (b) base + apex + ratio（缺省 ratio=0 → 棱锥；0<ratio<1 → 棱台）
 *   (c) base + vector（棱柱，top[i]=base[i]+vector）
 * 返回上下底环、中截面、三面积、高、Simpson 体积与各项守恒残差、三特例识别。
 */
export function prismatoid3DGeometry(cmd) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '几何参数为空' };
  const c = cmd;
  // ratio 无论是否走 apex 分支都须合法；上底参数互斥，避免静默忽略脏输入。
  if (c.ratio !== undefined) {
    const rk = num(c.ratio);
    if (rk === null || rk < PZ3D_RATIO_MIN || rk > PZ3D_RATIO_MAX) {
      return { ok: false, error: `ratio 需为 ${PZ3D_RATIO_MIN}~${PZ3D_RATIO_MAX}` };
    }
  }
  const upperCount = ['top', 'apex', 'vector'].filter((k) => c[k] !== undefined).length;
  if (upperCount > 1) return { ok: false, error: 'top/apex/vector 三输入模式互斥' };

  let base;
  if (c.base !== undefined) {
    base = parsePZ3Ring(c.base);
    if (!base) return { ok: false, error: `base 需为 ${PZ3D_VERTS_MIN}~${PZ3D_VERTS_MAX} 点合法环` };
  } else if (c.points !== undefined) {
    base = parsePZ3Ring(c.points);
    if (!base) return { ok: false, error: `points 需为 ${PZ3D_VERTS_MIN}~${PZ3D_VERTS_MAX} 点合法环` };
  } else {
    base = parsePZ3Ring(PZ3D_DEFAULT_BASE);
  }

  let top;
  let mode = 'explicit';
  let ratioInput = null;
  if (c.top !== undefined) {
    top = parsePZ3Ring(c.top);
    if (!top || top.length !== base.length) return { ok: false, error: 'top 需为与 base 等长的合法环' };
  } else if (c.apex !== undefined) {
    const A = parsePZ3Point(c.apex);
    if (!A) return { ok: false, error: 'apex 非法' };
    const kRaw = c.ratio === undefined ? 0 : num(c.ratio);
    if (kRaw === null || kRaw < PZ3D_RATIO_MIN || kRaw > PZ3D_RATIO_MAX) {
      return { ok: false, error: `ratio 需为 ${PZ3D_RATIO_MIN}~${PZ3D_RATIO_MAX}` };
    }
    ratioInput = kRaw;
    top = ringFromApex(base, A, kRaw);
    mode = kRaw === 0 ? 'pyramid' : kRaw === 1 ? 'prism' : 'frustum';
  } else if (c.vector !== undefined) {
    const v = parsePZ3Point(c.vector);
    if (!v) return { ok: false, error: 'vector 非法' };
    if (len3(v) < PZ3D_DEGENERATE_EPS) return { ok: false, error: 'vector 为零向量' };
    top = base.map((p) => add3(p, v));
    mode = 'prism';
  } else {
    top = ringFromApex(base, parsePZ3Point(PZ3D_DEFAULT_APEX), PZ3D_DEFAULT_RATIO);
    ratioInput = PZ3D_DEFAULT_RATIO;
    mode = 'frustum';
  }

  const avB = newellAreaVector(base);
  const avT = newellAreaVector(top);
  const nlB = len3(avB);
  const nlT = len3(avT);
  if (!(nlB > PZ3D_DEGENERATE_EPS)) return { ok: false, error: '下底退化或顶点共线' };
  // 棱锥（apex+ratio=0）上底退化为单点，S₁=0 合法；其余模式要求上底非退化。
  if (!(nlT > PZ3D_DEGENERATE_EPS) && mode !== 'pyramid') return { ok: false, error: '上底退化或顶点共线' };
  const s0 = nlB;
  const s1 = nlT;
  const uB = mul3(avB, 1 / nlB);

  // 上下底平行：每个上底顶点到下底平面的有向距离须相等。
  const dists = top.map((p) => dot3(sub3(p, base[0]), uB));
  const d0 = dists[0];
  const parallelCheck = Math.max(...dists.map((d) => Math.abs(d - d0)));
  const height = Math.abs(d0);
  if (!(height > PZ3D_DEGENERATE_EPS)) return { ok: false, error: '上下底共面，高为零' };

  const mid = midRing(base, top);
  const avM = newellAreaVector(mid);
  const sm = len3(avM);
  if (!(sm > PZ3D_DEGENERATE_EPS)) return { ok: false, error: '中截面退化' };

  // Simpson 公式与沿 base[0] 三角化的分块 Simpson 求和交叉校验。
  const volume = (height / 6) * (s0 + 4 * sm + s1);
  let volumeParts = 0;
  for (let k = 1; k < base.length - 1; k++) {
    const triB = [base[0], base[k], base[k + 1]];
    const triT = [top[0], top[k], top[k + 1]];
    const triM = [mid[0], mid[k], mid[k + 1]];
    const part = (height / 6) * (
      len3(newellAreaVector(triB)) + 4 * len3(newellAreaVector(triM)) + len3(newellAreaVector(triT))
    );
    volumeParts += part;
  }
  const volumePartCheck = Math.abs(volumeParts - volume);

  const scale = Math.max(
    1, height, s0, s1, sm, volume,
    ...base.flat().map(Math.abs), ...top.flat().map(Math.abs),
  );
  const tol = scale * PZ3D_CHECK_EPS;
  if (parallelCheck > tol) return { ok: false, error: '上下底不平行（各顶点到下底平面不等距）' };
  if (volumePartCheck > tol) return { ok: false, error: '整体 Simpson 与分块 Simpson 体积不一致' };

  // 三特例识别与经典公式一致性（不作为拒绝条件：一般拟柱体也合法）。
  const prismVec = sub3(top[0], base[0]);
  const isPrism = top.every((p, i) => dist3(sub3(p, base[i]), prismVec) <= tol);
  const isPyramid = top.every((p) => dist3(p, top[0]) <= tol);
  const kFromArea = Math.sqrt(s1 / s0);
  const frustumCheck = Math.abs(Math.sqrt(sm / s0) - (1 + kFromArea) / 2);
  const isFrustum = frustumCheck <= tol && !isPrism && !isPyramid;
  let classicCheck = 0;
  if (isPrism) classicCheck = Math.abs(volume - s0 * height);
  else if (isPyramid) classicCheck = Math.abs(volume - s0 * height / 3);
  else if (isFrustum) classicCheck = Math.abs(volume - height * (s0 + Math.sqrt(s0 * s1) + s1) / 3);
  if (classicCheck > tol) return { ok: false, error: '特例经典公式与 Simpson 体积不一致' };

  // ratio 显式给定时，校验面积相似比（棱台 √S₁=k√S₀，棱锥 S₁=0）。
  let ratioCheck = 0;
  if (ratioInput !== null) {
    ratioCheck = Math.max(
      Math.abs(kFromArea - ratioInput),
      Math.abs(Math.sqrt(sm / s0) - (1 + ratioInput) / 2),
    );
    if (ratioCheck > tol) return { ok: false, error: 'ratio 与上下/中截面面积相似比不一致' };
  }

  return {
    ok: true,
    base, top, mid,
    s0, sm, s1, height, volume, volumeParts,
    normal: uB,
    mode,
    isPrism, isPyramid, isFrustum,
    kFromArea,
    checks: { parallelCheck, volumePartCheck, classicCheck, ratioCheck },
  };
}

/**
 * 由几何解生成画板图元：上下底各 n 棱 + n 侧棱 + 中截面 n 棱
 * + 高线 + 顶点/中截面小球 + S₀/Sₘ/S₁/h/V 读数。
 */
export function resolvePrismatoid3D(cmd, state) {
  if (cmd === null || typeof cmd !== 'object' || Array.isArray(cmd)) return { ok: false, error: '命令为空' };
  const c = cmd;

  const vSize = c.vertexSize === undefined ? PZ3D_VERTEX_SIZE_DEFAULT : num(c.vertexSize);
  if (vSize === null || vSize < PZ3D_VERTEX_SIZE_MIN || vSize > PZ3D_VERTEX_SIZE_MAX) {
    return { ok: false, error: `vertexSize 需为 ${PZ3D_VERTEX_SIZE_MIN}~${PZ3D_VERTEX_SIZE_MAX}` };
  }
  const boolFields = ['asSolid', 'asMid', 'asHeight', 'asVertices', 'asReadouts'];
  const boolDefaults = {
    asSolid: true, asMid: true, asHeight: true, asVertices: true, asReadouts: true,
  };
  const flags = {};
  for (const f of boolFields) {
    const val = c[f] === undefined ? boolDefaults[f] : c[f];
    if (typeof val !== 'boolean') return { ok: false, error: `${f} 必须是布尔值` };
    flags[f] = val;
  }
  if (c.opacity !== undefined && num(c.opacity) === null) return { ok: false, error: 'opacity 必须是数字' };
  const colorFields = ['solidColor', 'topColor', 'midColor', 'heightColor', 'vertexColor', 'labelColor'];
  for (const k of colorFields) {
    if (c[k] !== undefined && !(typeof c[k] === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(c[k].trim()))) {
      return { ok: false, error: `${k} 颜色非法` };
    }
  }
  const solidColor = color(c.solidColor, PZ3D_SOLID_COLOR);
  const topColor = color(c.topColor, PZ3D_TOP_COLOR);
  const midColor = color(c.midColor, PZ3D_MID_COLOR);
  const heightColor = color(c.heightColor, PZ3D_HEIGHT_COLOR);
  const vertexColor = color(c.vertexColor, DEFAULT_VERTEX_COLOR);
  const labelColor = color(c.labelColor, PZ3D_LABEL_COLOR);
  const lineOpacity = opacity(c.opacity);

  const geo = prismatoid3DGeometry(c);
  if (!geo.ok) return { ok: false, error: geo.error };

  const prefix = c.id === undefined ? 'pz3d' : c.id;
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
  const B = geo.base.map(r4Vec);
  const T = geo.top.map(r4Vec);
  const M = geo.mid.map(r4Vec);
  const n = B.length;

  // 上下底各 n 棱 + n 侧棱
  if (flags.asSolid) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      items.push(mkLine(nextIdRaw(`${stem}_b${i}`), B[i], B[j], solidColor));
      items.push(mkLine(nextIdRaw(`${stem}_t${i}`), T[i], T[j], topColor));
      items.push(mkLine(nextIdRaw(`${stem}_s${i}`), B[i], T[i], solidColor));
    }
  }
  // 中截面 n 棱
  if (flags.asMid) {
    for (let i = 0; i < n; i++) {
      items.push(mkLine(nextIdRaw(`${stem}_m${i}`), M[i], M[(i + 1) % n], midColor));
    }
  }
  // 高线：base[0] 沿法向投到上底平面（B0 → 与 T0 同平面的垂足）
  if (flags.asHeight) {
    const foot = add3(B[0], mul3(geo.normal, (dot3(sub3(T[0], geo.base[0]), geo.normal))));
    items.push(mkLine(nextIdRaw(`${stem}_h`), B[0], r4Vec(foot), heightColor));
    items.push(mkPoint(nextIdRaw(`${stem}_hfoot`), r4Vec(foot), heightColor, vSize * 0.7));
  }
  // 上下底与中截面顶点小球
  if (flags.asVertices) {
    B.forEach((p, i) => items.push(mkPoint(nextIdRaw(`${stem}_vb${i}`), p, vertexColor, vSize)));
    T.forEach((p, i) => items.push(mkPoint(nextIdRaw(`${stem}_vt${i}`), p, topColor, vSize * 0.85)));
    M.forEach((p, i) => items.push(mkPoint(nextIdRaw(`${stem}_vm${i}`), p, midColor, vSize * 0.8)));
  }
  // 读数
  if (flags.asReadouts) {
    const lift = (q) => r4Vec(add3(q, [0, LABEL_LIFT, 0]));
    items.push(mkLabel(
      nextIdRaw(`${stem}_lbV`),
      `V=h/6(S₀+4Sₘ+S₁)=${r4(geo.volume)}`,
      lift(M[0]),
    ));
    items.push(mkLabel(
      nextIdRaw(`${stem}_lbS`),
      `S₀=${r4(geo.s0)}，Sₘ=${r4(geo.sm)}，S₁=${r4(geo.s1)}，h=${r4(geo.height)}`,
      lift(B[0]),
    ));
    const tag = geo.isPrism ? '棱柱特例 V=S₀h'
      : geo.isPyramid ? '棱锥特例 V=S₀h/3'
        : geo.isFrustum ? `棱台特例 V=h/3(S₀+√S₀S₁+S₁)，k≈${r4(geo.kFromArea)}`
          : '一般拟柱体（辛普森公式精确）';
    items.push(mkLabel(nextIdRaw(`${stem}_lbKind`), tag, lift(T[0])));
  }

  const ch = geo.checks;
  return {
    ok: true,
    items,
    meta: {
      id: prefix,
      mode: geo.mode,
      vertexCount: n,
      s0: r4(geo.s0), sm: r4(geo.sm), s1: r4(geo.s1),
      height: r4(geo.height), volume: r4(geo.volume), volumeParts: r4(geo.volumeParts),
      isPrism: geo.isPrism, isPyramid: geo.isPyramid, isFrustum: geo.isFrustum,
      kFromArea: r4(geo.kFromArea),
      parallelCheck: r4(ch.parallelCheck), volumePartCheck: r4(ch.volumePartCheck),
      classicCheck: r4(ch.classicCheck), ratioCheck: r4(ch.ratioCheck),
      vertexSize: r4(vSize),
      solidColor, topColor, midColor, heightColor, vertexColor, labelColor, opacity: lineOpacity,
      ...flags,
      lineCount: items.filter((it) => it.type === 'line').length,
      pointCount: items.filter((it) => it.type === 'point').length,
      labelCount: items.filter((it) => it.type === 'label').length,
      itemCount: items.length,
    },
  };
}
