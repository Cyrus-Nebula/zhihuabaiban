/**
 * 3D 平面截圆锥截面椭圆命令（sectioncone3d · D51）无头回归。
 *
 * 覆盖：sectionConeGeometry / num / parseConePoint / sectionConeFrame / sectionConeRadii /
 *       sectionConeBasePoint / sectionConeEllipsePoint 纯函数 /
 *       resolveSectionCone3D（默认斜截 / 垂直截圆 / 斜轴平移带 distance，
 *        椭圆点恒在锥面、恒在截面且不超锥高、a=distance·sinθ·sinα·cosα/A、S=πab、
 *        开关组合 / 辐条 / 母线 / 小球 / 标注 / 样式 / 数字字符串 / id 避让与 64 字符边界 /
 *        各类脏输入原子拒绝 / 深度只读性）、
 *       执行器集成（逐项落地、id 冲突避让、getState 缺失 / 抛错降级、
 *       api 部分失败分项、2D 隔离、历史契约长度）、
 *       共享文件协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_sectioncone.mjs
 */
import {
  BOARD3D_SECTIONCONE_PROMPT, BOARD3D_SECTIONCONE_PROMPT_OPS,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_MEASURE_OPS, BOARD3D_ALL_OPS,
  BOARD3D_TRANSFORM_OPS, BOARD3D_FULL_OPS, BOARD3D_DUPLICATE_OPS, BOARD3D_COMPLETE_OPS,
  BOARD3D_RADIAL_OPS, BOARD3D_COMPLETE2_OPS, BOARD3D_MIRROR_OPS, BOARD3D_COMPLETE3_OPS,
  BOARD3D_GRID_OPS, BOARD3D_COMPLETE4_OPS, BOARD3D_ALIGN_OPS, BOARD3D_COMPLETE5_OPS,
  BOARD3D_HELIX_OPS, BOARD3D_COMPLETE6_OPS, BOARD3D_BEZIER_OPS, BOARD3D_COMPLETE7_OPS,
  BOARD3D_ARC_OPS, BOARD3D_COMPLETE8_OPS, BOARD3D_POLYHEDRON_OPS, BOARD3D_COMPLETE9_OPS,
  BOARD3D_REVOLVE_OPS, BOARD3D_COMPLETE10_OPS, BOARD3D_TORUS_OPS, BOARD3D_COMPLETE11_OPS,
  BOARD3D_ELLIPSOID_OPS, BOARD3D_COMPLETE12_OPS, BOARD3D_CAPSULE_OPS, BOARD3D_COMPLETE13_OPS,
  BOARD3D_TUBE_OPS, BOARD3D_COMPLETE14_OPS, BOARD3D_PRISM_OPS, BOARD3D_COMPLETE15_OPS,
  BOARD3D_PYRAMID_OPS, BOARD3D_COMPLETE16_OPS, BOARD3D_FRUSTUM_OPS, BOARD3D_COMPLETE17_OPS,
  BOARD3D_VECTOR_OPS, BOARD3D_COMPLETE18_OPS, BOARD3D_CONE_OPS, BOARD3D_COMPLETE19_OPS,
  BOARD3D_CYLINDER_OPS, BOARD3D_COMPLETE20_OPS, BOARD3D_PLANE_OPS, BOARD3D_COMPLETE21_OPS,
  BOARD3D_CONEFRUSTUM_OPS, BOARD3D_COMPLETE22_OPS, BOARD3D_DIHEDRAL_OPS, BOARD3D_COMPLETE23_OPS,
  BOARD3D_LINEPLANE_OPS, BOARD3D_COMPLETE24_OPS,
  BOARD3D_POINT_PLANE_OPS, BOARD3D_COMPLETE25_OPS,
  BOARD3D_SKEWLINE_OPS, BOARD3D_COMPLETE26_OPS,
  BOARD3D_LINE_ANGLE_OPS, BOARD3D_COMPLETE27_OPS,
  BOARD3D_POINT_LINE_OPS, BOARD3D_COMPLETE28_OPS,
  BOARD3D_RELATION_OPS, BOARD3D_COMPLETE29_OPS,
  BOARD3D_CIRCUMSPHERE_OPS, BOARD3D_COMPLETE30_OPS,
  BOARD3D_INSPHERE_OPS, BOARD3D_COMPLETE31_OPS,
  BOARD3D_EULER_OPS, BOARD3D_COMPLETE32_OPS,
  BOARD3D_CENTROID_OPS, BOARD3D_COMPLETE33_OPS,
  BOARD3D_SOLIDMETRICS_OPS, BOARD3D_COMPLETE34_OPS,
  BOARD3D_SECTIONSPHERE_OPS, BOARD3D_COMPLETE35_OPS,
  BOARD3D_CIRCUMCIRCLE_OPS, BOARD3D_COMPLETE36_OPS,
  BOARD3D_SPHERICALCAP_OPS, BOARD3D_COMPLETE37_OPS,
  BOARD3D_SPHERESECTOR_OPS, BOARD3D_COMPLETE38_OPS,
  BOARD3D_SPHERICALWEDGE_OPS, BOARD3D_COMPLETE39_OPS,
  BOARD3D_SPHERESPHERE_OPS, BOARD3D_COMPLETE40_OPS,
  BOARD3D_SECTIONCYLINDER_OPS, BOARD3D_COMPLETE41_OPS,
  BOARD3D_SECTIONCONE_OPS, BOARD3D_COMPLETE42_OPS,
} from '../js/board3d-executor.js';
import {
  SECTIONCONE3D_HALFANGLE_MIN, SECTIONCONE3D_HALFANGLE_MAX, SECTIONCONE3D_HALFANGLE_DEFAULT,
  SECTIONCONE3D_ANGLE_MIN, SECTIONCONE3D_ANGLE_MAX, SECTIONCONE3D_ANGLE_DEFAULT,
  SECTIONCONE3D_DISTANCE_MIN, SECTIONCONE3D_DISTANCE_MAX, SECTIONCONE3D_DISTANCE_DEFAULT,
  SECTIONCONE3D_HEIGHT_MIN, SECTIONCONE3D_HEIGHT_MAX, SECTIONCONE3D_HEIGHT_DEFAULT,
  SECTIONCONE3D_SEGMENTS_MIN, SECTIONCONE3D_SEGMENTS_MAX, SECTIONCONE3D_SEGMENTS_DEFAULT,
  SECTIONCONE3D_ELLIPSE_SEGMENTS_MIN, SECTIONCONE3D_ELLIPSE_SEGMENTS_MAX, SECTIONCONE3D_ELLIPSE_SEGMENTS_DEFAULT,
  SECTIONCONE3D_SPOKES_MIN, SECTIONCONE3D_SPOKES_MAX, SECTIONCONE3D_SPOKES_DEFAULT,
  SECTIONCONE3D_MERIDIANS_MIN, SECTIONCONE3D_MERIDIANS_MAX, SECTIONCONE3D_MERIDIANS_DEFAULT,
  SECTIONCONE3D_VERTEX_SIZE_MIN, SECTIONCONE3D_VERTEX_SIZE_MAX, SECTIONCONE3D_VERTEX_SIZE_DEFAULT,
  SECTIONCONE3D_RIGHT_ANGLE_MIN, SECTIONCONE3D_RIGHT_ANGLE_MAX, SECTIONCONE3D_RIGHT_ANGLE_DEFAULT,
  SECTIONCONE3D_MAX_SEGMENTS, SECTIONCONE3D_DEFAULT_APEX, SECTIONCONE3D_DEFAULT_AXIS,
  num, parseConePoint, sectionConeFrame, sectionConeRadii, sectionConeBasePoint,
  sectionConeGeometry, sectionConeEllipsePoint, resolveSectionCone3D,
} from '../js/board3d-sectioncone.js';
import { isSectioncone3DIntent } from '../ai/board-prompt.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
/** 从 git HEAD 读取改动前内容，用于共享文件字节级纯追加断言 */
const readHead = (p) => execFileSync('git', ['show', `HEAD:${p}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { passed++; } else { failed++; console.log('  ✗ ' + msg); }
}
function section(t) { console.log('\n' + t); }
const approx = (a, b, eps = 2e-3) => Math.abs(a - b) <= eps;
const vecApprox = (a, b, eps = 2e-3) => Array.isArray(a) && a.length === 3 && a.every((x, i) => approx(x, b[i], eps));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.sqrt(dot(a, a));

section('一、常量与历史契约（7~50 条逐字不变）');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
const history = [
  BOARD3D_COMPLETE_OPS, BOARD3D_COMPLETE2_OPS, BOARD3D_COMPLETE3_OPS, BOARD3D_COMPLETE4_OPS,
  BOARD3D_COMPLETE5_OPS, BOARD3D_COMPLETE6_OPS, BOARD3D_COMPLETE7_OPS, BOARD3D_COMPLETE8_OPS,
  BOARD3D_COMPLETE9_OPS, BOARD3D_COMPLETE10_OPS, BOARD3D_COMPLETE11_OPS, BOARD3D_COMPLETE12_OPS,
  BOARD3D_COMPLETE13_OPS, BOARD3D_COMPLETE14_OPS, BOARD3D_COMPLETE15_OPS, BOARD3D_COMPLETE16_OPS,
  BOARD3D_COMPLETE17_OPS, BOARD3D_COMPLETE18_OPS, BOARD3D_COMPLETE19_OPS, BOARD3D_COMPLETE20_OPS,
  BOARD3D_COMPLETE21_OPS, BOARD3D_COMPLETE22_OPS, BOARD3D_COMPLETE23_OPS, BOARD3D_COMPLETE24_OPS,
  BOARD3D_COMPLETE25_OPS, BOARD3D_COMPLETE26_OPS, BOARD3D_COMPLETE27_OPS, BOARD3D_COMPLETE28_OPS,
  BOARD3D_COMPLETE29_OPS, BOARD3D_COMPLETE30_OPS, BOARD3D_COMPLETE31_OPS, BOARD3D_COMPLETE32_OPS,
  BOARD3D_COMPLETE33_OPS, BOARD3D_COMPLETE34_OPS, BOARD3D_COMPLETE35_OPS, BOARD3D_COMPLETE36_OPS,
  BOARD3D_COMPLETE37_OPS, BOARD3D_COMPLETE38_OPS, BOARD3D_COMPLETE39_OPS, BOARD3D_COMPLETE40_OPS,
  BOARD3D_COMPLETE41_OPS,
];
assert(history.length === 41 && history.every((ops, i) => ops.length === 10 + i), 'COMPLETE1~41 长度 10~50 逐字不变');
assert(BOARD3D_SECTIONCONE_OPS.length === 1 && BOARD3D_SECTIONCONE_OPS[0] === 'sectioncone3d', '新命令独立成组');
assert(BOARD3D_COMPLETE42_OPS.length === 51 && BOARD3D_COMPLETE42_OPS.includes('sectioncone3d'), 'COMPLETE42=51 条');
assert(!history.some((ops) => ops.includes('sectioncone3d')), '新命令未并入任何历史契约常量');
assert(SECTIONCONE3D_HALFANGLE_DEFAULT === 30 && SECTIONCONE3D_HALFANGLE_MIN === 1 && SECTIONCONE3D_HALFANGLE_MAX === 89, '半顶角默认值与边界');
assert(SECTIONCONE3D_ANGLE_DEFAULT === 60 && SECTIONCONE3D_ANGLE_MIN === 5 && SECTIONCONE3D_ANGLE_MAX === 90, '截面夹角默认值与边界');
assert(SECTIONCONE3D_DISTANCE_DEFAULT === 4 && SECTIONCONE3D_HEIGHT_DEFAULT === 8, '距离/锥高默认值');
assert(SECTIONCONE3D_SEGMENTS_DEFAULT === 48 && SECTIONCONE3D_ELLIPSE_SEGMENTS_DEFAULT === 64 && SECTIONCONE3D_MAX_SEGMENTS === 4096, '采样默认与线段上限');
assert(vecApprox(SECTIONCONE3D_DEFAULT_APEX, [0, 0, 0]) && vecApprox(SECTIONCONE3D_DEFAULT_AXIS, [0, 0, 1]), '默认锥顶与 z 轴');

section('二、纯函数：num / 点解析 / 正交标架 / 半轴 / 面积');
assert(num(1.5) === 1.5 && num('2.5') === 2.5 && num('') === null && num(null) === null && num(NaN) === null && num(Infinity) === null, 'num 严格有限数');
assert(vecApprox(parseConePoint([1, '2', 3]), [1, 2, 3]) && parseConePoint([1, 2]) === null && parseConePoint(['x', 2, 3]) === null, 'parseConePoint 点解析');
{
  const fr = sectionConeFrame([1, 0, 0], 30, 60);
  assert(fr !== null && approx(dot(fr.n, fr.m), Math.sin(Math.PI / 3)) && approx(dot(fr.n, fr.e1), 0.5), 'n·m=sinθ、n·e1=cosθ');
  assert(approx(dot(fr.m, fr.e1), 0) && approx(dot(fr.m, fr.e2), 0) && approx(dot(fr.e1, fr.e2), 0), '标架两两正交');
  assert(approx(len(fr.m), 1) && approx(len(fr.e1), 1) && approx(len(fr.e2), 1) && approx(len(fr.g0), 1), '标架单位长度');
  assert(approx(fr.A, Math.cos(Math.PI / 6) ** 2 - 0.25), 'A=cos²α−cos²θ');
  assert(sectionConeFrame([0, 0, 0], 30, 60) === null && sectionConeFrame([1, 2], 30, 60) === null, '零向量/非法轴拒绝');
  assert(sectionConeFrame([1, 0, 0], 60, 30) === null, 'θ≤α 非椭圆拒绝');
  assert(sectionConeFrame([0, 0, 1], 30, 60) !== null && sectionConeFrame([1, 1, 1], 30, 60) !== null, '近平行轴自动换 helper');
  assert(sectionConeFrame([1, 0, 0], 30, 60, 'bad') !== null, '非法 helper 自动回退');
}
{
  const fr = sectionConeFrame([0, 0, 1], 30, 60);
  const r = sectionConeRadii(4, fr);
  assert(approx(r.a, 3) && approx(r.b, Math.sqrt(6)) && approx(r.u0, 1), '默认 a=3、b=√6、u0=1');
  assert(approx(r.a / r.b, fr.cosA / Math.sqrt(fr.A)), 'a/b=cosα/√A');
  assert(approx(r.area, 3 * Math.sqrt(6) * Math.PI), 'S=πab=3√6π');
  assert(sectionConeRadii(0, fr) === null, 'distance=0 拒绝');
}
{
  const fr90 = sectionConeFrame([0, 0, 1], 30, 90);
  const r = sectionConeRadii(4, fr90);
  assert(approx(r.a, 4 * Math.tan(Math.PI / 6)) && approx(r.b, r.a), 'θ=90° a=b=distance·tanα');
}

section('三、平面截圆锥几何解：默认 / 垂直截圆 / 斜轴平移 / 椭圆点守恒');
{
  const g = sectionConeGeometry({});
  assert(g.ok && approx(g.halfAngleDeg, 30) && approx(g.angleDeg, 60) && approx(g.distance, 4) && approx(g.height, 8), '默认 α=30、θ=60、d=4、h=8');
  assert(approx(g.semiMajor, 3) && approx(g.semiMinor, Math.sqrt(6)), '默认 a=3、b=√6');
  assert(approx(g.area, 3 * Math.sqrt(6) * Math.PI) && approx(g.axialOffset, 1), '默认 S=3√6π、u0=1');
  assert(vecApprox(g.apex, [0, 0, 0]) && vecApprox(g.axisFoot, [0, 0, 4]) && vecApprox(g.baseCenter, [0, 0, 8]), '默认锥顶/轴交点/底心');
  assert(approx(g.baseRadius, 8 * Math.tan(Math.PI / 6)), '底圈半径=h·tanα');
}
{
  const g = sectionConeGeometry({ angle: 90 });
  assert(g.ok && approx(g.semiMajor, g.semiMinor), 'θ=90° 退化为正截圆 a=b');
  assert(approx(g.semiMajor, 4 * Math.tan(Math.PI / 6)), 'θ=90° a=distance·tanα');
  assert(approx(g.area, Math.PI * g.semiMajor ** 2), 'θ=90° 面积 πa²');
}
{
  const g = sectionConeGeometry({ apex: [1, 2, 0], axis: [1, 1, 1], halfAngle: 25, angle: 55, distance: 5, height: 14 });
  assert(g.ok && vecApprox(g.apex, [1, 2, 0]), '斜轴平移锥顶');
  let coneDev = 0, planeDev = 0, axMax = 0, axMin = 99;
  for (let i = 0; i < 256; i++) {
    const t = (2 * Math.PI * i) / 256;
    const p = sectionConeEllipsePoint(g, t);
    const w = sub(p, g.apex);
    const along = dot(w, g.n);
    coneDev = Math.max(coneDev, Math.abs(along / len(w) - g.cosAlpha));
    planeDev = Math.max(planeDev, Math.abs(dot(sub(p, g.axisFoot), g.m)));
    axMax = Math.max(axMax, along); axMin = Math.min(axMin, along);
  }
  assert(coneDev < 1e-6 && planeDev < 1e-6, '椭圆采样点恒在锥面且恒在截面内');
  assert(axMin > 0 && axMax <= g.height + 1e-6, '椭圆采样点不超有限圆锥高度');
  assert(approx(dot(g.n, g.m), Math.sin(55 * Math.PI / 180)) && approx(dot(g.e1, g.m), 0), '55° 标架关系');
}
{
  // 底圈点恒在锥底平面且恒距底心为底半径
  const g = sectionConeGeometry({});
  let dev = 0;
  for (let i = 0; i < 32; i++) {
    const q = sectionConeBasePoint(g, (2 * Math.PI * i) / 32);
    dev = Math.max(dev, Math.abs(len(sub(q, g.baseCenter)) - g.baseRadius));
    dev = Math.max(dev, Math.abs(dot(sub(q, g.apex), g.n) - g.height));
  }
  assert(dev < 1e-6, '底圈点恒在锥底平面且恒距底心为底半径');
}
{
  assert(!sectionConeGeometry({ halfAngle: 30, angle: 30 }).ok && !sectionConeGeometry({ halfAngle: 40, angle: 30 }).ok, 'θ≤α 抛物线/双曲线拒绝');
  assert(!sectionConeGeometry({ distance: 10, height: 8 }).ok, 'height≤distance 拒绝');
  const g = sectionConeGeometry({ halfAngle: 10, angle: 15, distance: 9, height: 10 });
  assert(!g.ok && /超出/.test(g.error), '截面超出锥高拒绝');
}
assert(sectionConeGeometry(null) === null && sectionConeGeometry([]) === null, '空几何输入拒绝');
for (const bad of [
  { apex: [0, 0] }, { axis: 'x' }, { axis: [0, 0, 0] }, { halfAngle: 0 }, { halfAngle: 90 },
  { angle: 4 }, { angle: 91 }, { distance: 0 }, { distance: 10001 }, { height: 0 }, { height: 10001 },
]) {
  assert(!sectionConeGeometry(bad).ok, `几何拒绝：${JSON.stringify(bad)}`);
}

section('四、resolveSectionCone3D：默认 / 开关 / 标注 / 样式 / 边界');
{
  const r = resolveSectionCone3D({});
  assert(r.ok && r.meta.itemCount === r.items.length, '默认命令成功');
  assert(r.meta.segmentCount === 140 && r.meta.labelCount === 6 && r.meta.pointCount === 0, '默认 140 线 + 6 标注');
  assert(approx(r.meta.halfAngleDeg, 30) && approx(r.meta.angleDeg, 60) && approx(r.meta.distance, 4), '默认 meta 读数');
  assert(approx(r.meta.semiMajor, 3) && approx(r.meta.semiMinor, Math.sqrt(6)) && approx(r.meta.area, 3 * Math.sqrt(6) * Math.PI, 5e-3), '默认 meta a/b/S');
  assert([...new Set(r.items.map((it) => it.type))].sort().join(',') === 'label,line', '默认两类图元 line+label');
  assert(r.meta.coneDev < 0.01 && r.meta.planeDev < 0.01 && r.meta.axialMax <= 8.01 && r.meta.axialMin > -0.01, '默认守恒读数');
}
{
  const r = resolveSectionCone3D({ ellipseSegments: 8, spokes: 0, asCone: false, asAxes: false, asRadii: false, asPoints: true });
  assert(r.ok && r.meta.segmentCount === 8 && r.meta.pointCount === 12, '仅椭圆+小球：8 线 + 12 点');
  assert(r.items.every((it) => it.type !== 'line' || it.color === r.meta.sectionColor), '仅椭圆使用 sectionColor');
}
{
  const r = resolveSectionCone3D({ ellipseSegments: 8, spokes: 4, asCone: false, asAxes: false, asPoints: true, labelHalfAngle: false, labelAngle: false, labelSemiMajor: false, labelSemiMinor: false, labelArea: false, labelRelation: false });
  assert(r.ok && r.meta.segmentCount === 8 + 4 + 4 + 2 && r.meta.pointCount === 12 && r.meta.labelCount === 0, '辐条/半径/直角/小球组合计数');
}
{
  const r = resolveSectionCone3D({ segments: 8, ellipseSegments: 8, spokes: 0, meridians: 4, asRadii: false, vertexSize: '0.2', rightAngleSize: '0.3', color: '#123456', opacity: '0.5' });
  assert(r.ok && approx(r.meta.vertexSize, 0.2) && approx(r.meta.rightAngleSize, 0.3), '数字字符串参数容错');
  assert(r.meta.color === '#123456' && approx(r.meta.opacity, 0.5), '颜色/透明度样式生效');
  assert(r.meta.segmentCount === 8 + 4 + 8 + 2, '底圈/母线/椭圆/轴计数');
}
{
  const r = resolveSectionCone3D({ id: 'x'.repeat(64), ellipseSegments: 8, asCone: false, asAxes: false, asRadii: false });
  assert(r.ok && r.items.every((it) => it.id.length <= 64), '64 字符 id 边界不溢出');
}
{
  const r = resolveSectionCone3D({ id: 'scn', ellipseSegments: 8, asCone: false, asAxes: false, asRadii: false }, { objects: [{ id: 'scn' }, { id: 'scn_e0' }] });
  assert(r.ok && r.items.every((it) => it.id !== 'scn' && it.id !== 'scn_e0'), 'state 中已有 id 全部避让');
}
{
  const labels = resolveSectionCone3D({ ellipseSegments: 8, asCone: false, asAxes: false, asRadii: false }).items.filter((it) => it.type === 'label').map((it) => it.text);
  assert(labels.some((t) => t.includes('α=')) && labels.some((t) => t.includes('θ=')) && labels.some((t) => t.includes('a=')) && labels.some((t) => t.includes('b=')) && labels.some((t) => t.includes('S=πab=')) && labels.some((t) => t.includes('cos²α−cos²θ')), 'α/θ/a/b/S/关系式六类标注齐全');
}

section('五、脏输入原子拒绝');
{
  const bad = [
    { apex: [0, 0] }, { axis: null }, { axis: [0, 0, 0] }, { halfAngle: 0 }, { halfAngle: 90 },
    { angle: 4 }, { angle: 91 }, { halfAngle: 30, angle: 30 }, { halfAngle: 45, angle: 30 },
    { distance: 0 }, { distance: 10001 }, { height: 0 }, { height: 10001 }, { distance: 10, height: 8 },
    { segments: 7 }, { segments: 513 }, { segments: 8.5 }, { segments: 'x' },
    { ellipseSegments: 7 }, { ellipseSegments: 513 }, { ellipseSegments: 1.2 },
    { spokes: -1 }, { spokes: 33 }, { spokes: 1.2 },
    { meridians: -1 }, { meridians: 65 }, { meridians: 2.5 },
    { vertexSize: 0 }, { vertexSize: 2 }, { vertexSize: 'x' },
    { rightAngleSize: 0 }, { rightAngleSize: 3 }, { rightAngleSize: 'x' },
    { asCone: 'yes' }, { labelRelation: 1 },
    { asCone: false, asSection: false, asAxes: false, asRadii: false },
    { color: 123 }, { sectionColor: [], opacity: 'x' },
    { id: 'bad id!' }, { id: 'x'.repeat(65) },
  ];
  let allRejected = true;
  for (const cmd of bad) {
    const r = resolveSectionCone3D(cmd);
    if (r.ok) { allRejected = false; console.log('  未拒绝:', JSON.stringify(cmd)); }
  }
  assert(allRejected, `全部 ${bad.length} 类脏输入原子拒绝`);
  assert(!resolveSectionCone3D(null).ok && !resolveSectionCone3D([]).ok, '空命令/数组拒绝');
}

section('六、深度只读性');
{
  const cmd = Object.freeze({ op: 'sectioncone3d', ellipseSegments: 8, asCone: false, asAxes: false, asRadii: false });
  const state = Object.freeze({ objects: Object.freeze([]) });
  const before = JSON.stringify(cmd);
  const r = resolveSectionCone3D(cmd, state);
  assert(r.ok && JSON.stringify(cmd) === before, '冻结命令不被修改');
  assert(JSON.stringify(state) === '{"objects":[]}', '冻结 state 不被修改');
  r.items[0].id = 'mutated';
  assert(cmd.id === undefined, '输出与入参无引用 Sharing');
}

section('七、执行器集成 / 协议两侧一致性');
{
  const added = [];
  const api = { add: (o) => { added.push(o); return true; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectioncone3d', id: 'scn', ellipseSegments: 8, asCone: false, asAxes: false }], api);
  assert(res.length === 1 && res[0].ok && res[0].count === added.length, '执行器逐项落地');
  assert([...new Set(added.map((o) => o.type))].sort().join(',') === 'label,line', 'line + label 两类图元');
  assert(res[0].meta && approx(res[0].meta.semiMajor, 3), '执行器回传 meta 读数');
}
{
  const api = { add: () => true, getState: () => ({ objects: [{ id: 'scn' }] }) };
  const res = applyBoard3DCommands([{ op: 'sectioncone3d', id: 'scn', ellipseSegments: 8, asCone: false, asAxes: false }], api);
  assert(res[0].ok && res[0].created.every((c) => c.id !== 'scn'), 'getState 已有 id 时避让');
}
{
  const api = { add: () => true, getState: () => { throw new Error('boom'); } };
  const res = applyBoard3DCommands([{ op: 'sectioncone3d', ellipseSegments: 8, asCone: false, asAxes: false }], api);
  assert(res[0].ok, 'getState 抛错降级为空场景、整批不中断');
}
{
  const api = { add: () => null, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectioncone3d', ellipseSegments: 8, asCone: false, asAxes: false }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length > 0, 'api.add 失败分项回报');
}
{
  const res = applyBoard3DCommands([{ op: 'point', x: 1, y: 2 }], { add: () => true, getState: () => ({}) });
  assert(res[0].ok === false && /3D 分支/.test(res[0].error), '2D 命令在 3D 执行器被拒绝');
}
assert(BOARD3D_SECTIONCONE_PROMPT_OPS.length === 1 && BOARD3D_SECTIONCONE_PROMPT_OPS[0] === 'sectioncone3d', '提示词 OPS 常量一致');
assert(BOARD3D_SECTIONCONE_PROMPT.includes('sectioncone3d') && BOARD3D_SECTIONCONE_PROMPT.includes('cos²α−cos²θ'), '提示词含命令与恒等式');
assert(isSectioncone3DIntent('平面截圆锥得椭圆截面') && isSectioncone3DIntent('用平面斜截一个圆锥求椭圆'), '立体专属词识别');
assert(!isSectioncone3DIntent('圆锥曲线') && !isSectioncone3DIntent('椭圆面积公式') && !isSectioncone3DIntent('椭圆标准方程') && !isSectioncone3DIntent('画一个圆锥'), '2D 圆锥曲线/单圆锥不误切');
assert(!isSectioncone3DIntent(''), '空串不误判');
assert(resolveBoardMode({ detect3d: true }, '平面截圆锥得椭圆截面') === '3d', 'detect3d + 截圆锥意图 → 3D');
assert(resolveBoardMode({ detect3d: true }, '椭圆面积公式') === '2d', 'detect3d + 2D 椭圆面积仍 2D');
assert(resolveBoardMode({ message: '画正方体' }, '画正方体') === '2d', '未显式 detect3d 保持 2D 主干');
assert(read('ai/board-backend.js').includes('+ BOARD3D_SECTIONCONE_PROMPT'), '后端 3D 提示词已拼接新段');
assert(read('ai/board-backend.js').includes('|| isSectioncone3DIntent(message)'), '后端意图分派已接入');
assert(read('js/board3d-ai.js').includes("scn.op !== 'sectioncone3d'"), '前端 AI 面板展示新命令读数');
assert(read('board3d.html').includes('sectioncone3d 给圆锥顶点'), '画板面板工具说明已追加');

section('八、协作铁律与硬约束静态复核');
{
  const headPrompt = readHead('ai/board-prompt.js');
  const nowPrompt = read('ai/board-prompt.js');
  assert(nowPrompt.startsWith(headPrompt), '共享提示词文件对 HEAD 纯追加、零覆盖');
  assert(nowPrompt.lastIndexOf('BOARD3D_SECTIONCONE_PROMPT') > nowPrompt.lastIndexOf('BOARD3D_SECTIONCYLINDER_PROMPT'), '新段追加在既有段之后');
  assert(nowPrompt.includes('BOARD_SYSTEM_PROMPT'), '2D 主干仍在');
}
{
  const h = readHead('ai/board-backend.js').split('\n');
  const n = read('ai/board-backend.js').split('\n');
  assert(n.length === h.length, '后端行数未变（delta=' + (n.length - h.length) + '）');
  const inlineOnly = h.every((line, i) => {
    const now = n[i];
    if (line === now) return true;
    let j = 0;
    for (let k = 0; k < now.length && j < line.length; k++) if (now[k] === line[j]) j++;
    return j === line.length;
  });
  assert(inlineOnly, '后端历史行未被删除或改写（仅行内追加）');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  const inlineOnly = h.length === n.length && h.every((line, i) => {
    if (line === n[i]) return true;
    let j = 0;
    for (let k = 0; k < n[i].length && j < line.length; k++) if (n[i][k] === line[j]) j++;
    return j === line.length;
  });
  assert(inlineOnly, 'board3d.html 仅行内追加工具提示、未删改既有行');
  assert(n.join('\n').includes('"three": "./libs/three/three.module.min.js"'), '本地 Three.js 引用保持');
}
for (const f of ['editor.html', 'js/editor.js', 'js/workbench.js', 'js/board.js', 'js/executor.js']) {
  assert(readHead(f) === read(f), `${f} 本轮零改动（旧 appId 路径与 2D 主干保留）`);
}
assert(read('editor.html').includes('appId') || read('js/editor.js').includes('algeo-sdk'), '大角 SDK 旧路径仍在');
assert(read('js/board3d-executor.js').includes("case 'sphericalcap3d'") && read('js/board3d-executor.js').includes("case 'sectioncylinder3d'") && read('js/board3d-executor.js').includes("case 'sectioncone3d'"), '新旧 3D 命令并存、历史分支未删');

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
