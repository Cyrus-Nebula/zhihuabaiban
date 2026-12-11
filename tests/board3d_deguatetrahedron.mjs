/**
 * 三直角四面体（deguatetrahedron3d · D65）无头回归。
 *
 * 覆盖：常量与历史契约、deguatetrahedron3DGeometry（默认 3/4/5、de Gua 双算、
 *       V=abc/6、外接球、高与垂足、正交基旋转、缩放/平移、数字字符串、退化拒绝）、
 *       deguatetrahedron3DSphereRings（球面守恒、首尾重合）、
 *       resolveDeguaTetrahedron3D（开关组合、标注、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_deguatetrahedron.mjs
 */
import {
  BOARD3D_DEGUATETRAHEDRON_PROMPT, BOARD3D_DEGUATETRAHEDRON_PROMPT_OPS,
  isDeguatetrahedron3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_DEGUATETRAHEDRON_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  DG3D_LENGTH_MIN, DG3D_LENGTH_MAX, DG3D_LENGTH_DEFAULT,
  DG3D_SEGMENTS_MIN, DG3D_SEGMENTS_MAX, DG3D_SEGMENTS_DEFAULT,
  DG3D_VERTEX_SIZE_DEFAULT, DG3D_MAX_SEGMENTS, DG3D_DEFAULT_ORIGIN, DG3D_DEFAULT_AXES,
  num, parseDeguaPoint, parseDeguaLengths, parseDeguaAxis, parseDeguaAxes,
  deguatetrahedron3DGeometry, deguatetrahedron3DSphereRings, resolveDeguaTetrahedron3D,
} from '../js/board3d-deguatetrahedron.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const readHead = (p) => execFileSync('git', ['show', `HEAD:${p}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { passed++; } else { failed++; console.log('  ✗ ' + msg); }
}
function section(t) { console.log('\n' + t); }
const approx = (a, b, eps = 2e-3) => Math.abs(a - b) <= eps;
const vecApprox = (a, b, eps = 2e-3) => Array.isArray(a) && a.length === 3 && a.every((x, i) => approx(x, b[i], eps));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.sqrt(dot(a, a));
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 65 && BOARD3D_ALL_CMDS[64] === 'deguatetrahedron3d', 'canonical 注册表第 65 条为 deguatetrahedron3d');
assert(BOARD3D_ALL_CMDS[63] === 'bisectorplane3d', 'D64 末条仍保留、仅追加');
assert(BOARD3D_DEGUATETRAHEDRON_OPS.length === 1 && BOARD3D_DEGUATETRAHEDRON_OPS[0] === 'deguatetrahedron3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('deguatetrahedron3d')), '新命令未并入任何历史冻结前缀');
assert(DG3D_LENGTH_MIN === 0.01 && DG3D_LENGTH_MAX === 10000, '棱长边界');
assert(vecApprox(DG3D_LENGTH_DEFAULT, [3, 4, 5]) && vecApprox(DG3D_DEFAULT_ORIGIN, [0, 0, 0]), '默认棱长与直角顶点');
assert(DG3D_DEFAULT_AXES.join() === 'x,y,z', '默认正交基');
assert(DG3D_SEGMENTS_MIN === 8 && DG3D_SEGMENTS_MAX === 512 && DG3D_SEGMENTS_DEFAULT === 48, '球环采样边界');
assert(DG3D_VERTEX_SIZE_DEFAULT === 0.1 && DG3D_MAX_SEGMENTS === 4096, '小球默认与线段上限');
assert(num('1.5') === 1.5 && num('abc') === null && num(NaN) === null, 'num 严格有限数');
assert(vecApprox(parseDeguaPoint(['1', '0', '0']), [1, 0, 0]) && parseDeguaPoint([1, 2]) === null, '点解析');
assert(vecApprox(parseDeguaLengths(['3', '4', '5']), [3, 4, 5]) && parseDeguaLengths([3, -4, 5]) === null, '棱长解析');
assert(vecApprox(parseDeguaAxis('x'), [1, 0, 0]) && vecApprox(parseDeguaAxis([0, 2, 0]), [0, 1, 0]), '轴解析与单位化');
assert(parseDeguaAxis([0, 0, 0]) === null && parseDeguaAxis('q') === null, '非法轴拒绝');
assert(parseDeguaAxes() && parseDeguaAxes(['x', 'y', 'z']), '默认轴解析');
assert(parseDeguaAxes(['x', 'x', 'z']) === null && parseDeguaAxes(['x', 'y', [0, 0, 0]]) === null, '非正交/零轴拒绝');

section('二、几何解：默认 3/4/5 / de Gua / 体积 / 外接球 / 高');
const g = deguatetrahedron3DGeometry();
assert(g.ok, '默认几何解成功');
assert(vecApprox(g.O, [0, 0, 0]) && vecApprox(g.A, [3, 0, 0]) && vecApprox(g.B, [0, 4, 0]) && vecApprox(g.C, [0, 0, 5]), '四顶点坐标');
assert(g.rightAreas.OAB === 6 && g.rightAreas.OBC === 10 && g.rightAreas.OCA === 7.5, '三直角面面积 6/10/7.5');
assert(approx(g.slantArea, Math.sqrt(769) / 2, 1e-9), '斜面面积 √769/2');
assert(approx(g.slantArea ** 2, 6 ** 2 + 10 ** 2 + 7.5 ** 2, 1e-9), 'de Gua 恒等式 S²=S₁²+S₂²+S₃²');
assert(Math.abs(g.deGuaCheck) < 1e-9 && Math.abs(g.hCheck) < 1e-9, 'de Gua 与高残差为 0');
assert(g.volume === 10 && approx(g.h, 60 / Math.sqrt(769), 1e-9), 'V=10、h=60/√769');
assert(approx(g.h * g.slantArea, 3 * g.volume, 1e-9), 'h·S=3V');
assert(approx(g.R, Math.sqrt(50) / 2, 1e-9) && g.sphereCheck < 1e-9, '外接球半径 √50/2 且四顶点共球');
assert(vecApprox(g.M, [1.5, 2, 2.5]), '外接球心 (1.5,2,2.5)');
assert(approx(g.edges.OA, 3) && approx(g.edges.OB, 4) && approx(g.edges.OC, 5), '三条直角棱长');
assert(approx(g.edges.AB, 5) && approx(g.edges.BC, Math.sqrt(41)) && approx(g.edges.CA, Math.sqrt(34)), '三条斜棱 √(a²+b²) 等');
assert(g.footCheck < 1e-9 && Math.abs(dot(g.n, sub(g.H, g.A))) < 1e-9, '垂足 H 恒在斜面平面');
const lambdaA = (4 * 4 * 5 * 5) / 769;
const lambdaB = (3 * 3 * 5 * 5) / 769;
const lambdaC = (3 * 3 * 4 * 4) / 769;
assert(lambdaA > 0 && lambdaB > 0 && lambdaC > 0 && approx(lambdaA + lambdaB + lambdaC, 1, 1e-9), '垂足重心坐标 b·c² : c·a² : a·b² 恒正且和为 1');
assert(approx(lambdaA * g.A[0] + lambdaB * g.B[0] + lambdaC * g.C[0], g.H[0], 1e-9), '垂足重心组合回读 x 分量');
assert(vecApprox(g.u, [1, 0, 0]) && vecApprox(g.v, [0, 1, 0]) && vecApprox(g.w, [0, 0, 1]), '默认正交基');

section('三、缩放 / 平移 / 正交基旋转 / 数字字符串');
const g2 = deguatetrahedron3DGeometry([0, 0, 0], [6, 8, 10]);
assert(g2.ok && approx(g2.slantArea, 4 * g.slantArea, 1e-9), '棱长×2 → 面积×4');
assert(g2.ok && approx(g2.volume, 8 * g.volume, 1e-9), '棱长×2 → 体积×8');
assert(g2.ok && approx(g2.R, 2 * g.R, 1e-9) && approx(g2.h, 2 * g.h, 1e-9), '棱长×2 → 半径与高×2');
const gOff = deguatetrahedron3DGeometry([10, -5, 3], [3, 4, 5]);
assert(gOff.ok && approx(gOff.slantArea, g.slantArea, 1e-9) && approx(gOff.volume, g.volume, 1e-9), '直角顶点平移不改变度量');
assert(gOff.ok && vecApprox(gOff.O, [10, -5, 3]) && vecApprox(gOff.A, [13, -5, 3]), '平移后顶点坐标正确');
const s = Math.SQRT1_2;
const gRot = deguatetrahedron3DGeometry([0, 0, 0], [3, 4, 5], [[s, s, 0], [-s, s, 0], [0, 0, 1]]);
assert(gRot.ok && approx(gRot.slantArea, g.slantArea, 1e-6) && approx(gRot.volume, g.volume, 1e-6), '绕 z 轴 45° 正交基旋转后度量不变');
assert(gRot.ok && gRot.sphereCheck < 1e-6 && Math.abs(gRot.deGuaCheck) < 1e-6, '旋转后球与 de Gua 守恒仍成立');
const gs = deguatetrahedron3DGeometry(['0', '0', '0'], ['3', '4', '5']);
assert(gs.ok && approx(gs.slantArea, g.slantArea, 1e-9), '数字字符串入参');
const gStr = deguatetrahedron3DGeometry([0, 0, 0], [3, 4, 5], ['x', 'y', 'z']);
assert(gStr.ok && approx(gStr.volume, 10, 1e-9), 'axes 为轴名数组');

section('四、脏输入原子拒绝');
assert(!deguatetrahedron3DGeometry([1, 2]).ok, 'origin 非三维拒绝');
assert(!deguatetrahedron3DGeometry([0, 0, 'x']).ok, 'origin 非数拒绝');
assert(!deguatetrahedron3DGeometry([0, 0, 0], [3, 0, 5]).ok, '棱长 0 拒绝');
assert(!deguatetrahedron3DGeometry([0, 0, 0], [3, -4, 5]).ok, '棱长负数拒绝');
assert(!deguatetrahedron3DGeometry([0, 0, 0], [3, 4]).ok, '棱长非三维拒绝');
assert(!deguatetrahedron3DGeometry([0, 0, 0], [3, 4, 10001]).ok, '棱长越界拒绝');
assert(!deguatetrahedron3DGeometry([0, 0, 0], [3, 4, 5], ['x', 'x', 'z']).ok, '两轴不正交拒绝');
assert(!deguatetrahedron3DGeometry([0, 0, 0], [3, 4, 5], ['x', 'y']).ok, '轴非三条拒绝');
assert(!deguatetrahedron3DGeometry(null).ok && !deguatetrahedron3DGeometry([], [3, 4, 5]).ok, '空入参拒绝');

section('五、外接球大圆采样守恒');
const rings = deguatetrahedron3DSphereRings(g, 48);
assert(rings.length === 3 && rings.every((r) => r.length === 49), '三条大圆各 49 点');
assert(rings.every((r) => r.every((p) => approx(len(sub(p, g.M)), g.R, 1e-3))), '大圆所有采样点恒在球面');
assert(rings.every((r) => vecApprox(r[0], r[48], 1e-9)), '每条大圆首尾重合');
assert(rings.every((r) => Math.abs(dot(g.u, sub(r[0], g.M))) < 1e-9 || Math.abs(dot(g.v, sub(r[0], g.M))) < 1e-9 || Math.abs(dot(g.w, sub(r[0], g.M))) < 1e-9), '起点落在大圆平面');
assert(deguatetrahedron3DSphereRings(g, 7).length === 0 && deguatetrahedron3DSphereRings(null, 48).length === 0, '非法段数/几何解返回空');

section('六、图元解析：开关 / 标注 / 样式 / id');
const r0 = resolveDeguaTetrahedron3D({});
assert(r0.ok, '默认图元解析成功');
assert(r0.meta.lengths.a === 3 && r0.meta.lengths.b === 4 && r0.meta.lengths.c === 5, 'meta 三棱长');
assert(r0.meta.rightAreas.OAB === 6 && approx(r0.meta.slantArea, Math.sqrt(769) / 2, 1e-3), 'meta 面积读数');
assert(r0.meta.volume === 10 && approx(r0.meta.altitude, 60 / Math.sqrt(769), 1e-3), 'meta 体积与高');
assert(approx(r0.meta.circumRadius, Math.sqrt(50) / 2, 1e-3), 'meta 外接球半径');
assert(r0.meta.deGuaCheck === 0 && r0.meta.hCheck === 0 && r0.meta.sphereCheck === 0, 'meta 四项守恒残差为 0');
assert(r0.meta.segmentCount === 13 && r0.meta.pointCount === 5 && r0.meta.labelCount === 6 && r0.meta.itemCount === 24, '默认 13 线/5 点/6 标签');
assert(r0.items.every((it) => it.id && it.type && Array.isArray(it.pos) && it.pos.length === 3), '每个图元 id/type/pos 合法');
assert(r0.items.some((it) => it.text.includes('S斜=')) && r0.items.some((it) => it.text.includes('S²=S₁²+S₂²+S₃²')), '斜面面积与空间勾股标签存在');
const rBall = resolveDeguaTetrahedron3D({ asCircumsphere: true, segments: 32, labelRadius: true, labelAltitude: true });
assert(rBall.ok && rBall.meta.segmentCount === 13 + 96 && rBall.meta.labelCount === 8, '外接球 3×32 段 + 两读数');
assert(rBall.items.filter((it) => it.type === 'line' && it.color === '#8892a6').length === 96, '球环线段颜色正确');
const rMin = resolveDeguaTetrahedron3D({
  id: 'only', asEdges: false, asRightMarks: false, asAltitude: false,
  asCircumsphere: false, asPoints: false, asFoot: false,
});
assert(!rMin.ok, '六几何开关全关拒绝');
const rEdge = resolveDeguaTetrahedron3D({ asRightMarks: false, asAltitude: false, asPoints: false, asFoot: false, labelAreas: false, labelVolume: false, labelDegua: false });
assert(rEdge.ok && rEdge.meta.segmentCount === 6 && rEdge.meta.itemCount === 6, '只开六条棱');
const rMark = resolveDeguaTetrahedron3D({ asEdges: false, asAltitude: false, asPoints: false, asFoot: false, labelAreas: false, labelVolume: false, labelDegua: false });
assert(rMark.ok && rMark.meta.segmentCount === 6, '只开三个直角标记（各两段）');
const rLbl = resolveDeguaTetrahedron3D({ labelLengths: true, labelRadius: true, labelAltitude: true });
assert(rLbl.ok && rLbl.meta.labelCount === 6 + 3 + 1 + 1, '三类附加读数标签');
const rStyle = resolveDeguaTetrahedron3D({ edgeColor: '#abc', slantColor: '#123456', altitudeColor: '#f00', sphereColor: '#0f0', pointColor: '#00f', labelColor: '#111', opacity: 0.5, vertexSize: 0.2 });
assert(rStyle.ok && rStyle.meta.edgeColor === '#abc' && rStyle.meta.slantColor === '#123456' && rStyle.meta.opacity === 0.5, '颜色与透明度');
const rStr = resolveDeguaTetrahedron3D({ lengths: ['3', '4', '5'], origin: ['0', '0', '0'], segments: '48' });
assert(rStr.ok && rStr.meta.volume === 10, '命令层数字字符串');
const state = { objects: [{ id: 'dg3d' }, { id: 'dg3d_2' }] };
const rAvoid = resolveDeguaTetrahedron3D({ id: 'dg3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'dg3d' || it.id === 'dg3d_2'), 'state id 避让');
assert(JSON.stringify(state) === JSON.stringify({ objects: [{ id: 'dg3d' }, { id: 'dg3d_2' }] }), 'state 未被修改');
const longId = 'd'.repeat(64);
const rLong = resolveDeguaTetrahedron3D({ id: longId, asCircumsphere: true, segments: 512 });
assert(rLong.ok && rLong.items.every((it) => it.id.length <= 64), '64 字符 id 与长球环均合法');
assert(rLong.items.length <= 4096, '图元总数在防刷屏上限内');

section('七、命令原子拒绝');
const rejects = [
  null, [], { id: 'bad id' }, { id: 'x'.repeat(65) },
  { lengths: [3, 4] }, { lengths: [3, 0, 5] }, { origin: [0, 0, 'x'] },
  { axes: ['x', 'x', 'z'] }, { segments: 7 }, { segments: 513 }, { segments: 8.5 },
  { markRatio: 0.01 }, { markRatio: 0.5 }, { vertexSize: 0 }, { vertexSize: 2 },
  { asEdges: 'true' }, { labelAreas: 1 }, { opacity: 'abc' },
  { edgeColor: 'red' }, { slantColor: 123 }, { labelColor: '#zzzzzz' },
  { asEdges: false, asRightMarks: false, asAltitude: false, asCircumsphere: false, asPoints: false, asFoot: false },
];
for (const c of rejects) assert(resolveDeguaTetrahedron3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('八、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'deguatetrahedron3d', id: 'dg3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'deguatetrahedron3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 24 && added.length === 24, '执行器落地 24 图元');
  assert(rs[0].meta.volume === 10 && rs[0].meta.deGuaCheck === 0, '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'deguatetrahedron3d', id: 'dg3d' }, { op: 'deguatetrahedron3d', id: 'dg3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  const rs3 = applyBoard3DCommands([{ op: 'deguatetrahedron3d', id: 'dg3d' }], api2);
  assert(rs3[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'deguatetrahedron3d', id: 'dg3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 24, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((r) => r.ok === false), '3D 分支拒绝 2D 命令');
  const rs6 = applyBoard3DCommands([{ op: 'deguatetrahedron3d', lengths: [3, 0, 5] }], api);
  assert(rs6[0].ok === false, '执行器内非法几何原子拒绝');
}

section('九、协议两侧一致性与 2D 隔离');
assert(BOARD3D_DEGUATETRAHEDRON_PROMPT_OPS.length === 1 && BOARD3D_DEGUATETRAHEDRON_PROMPT_OPS[0] === 'deguatetrahedron3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_DEGUATETRAHEDRON_PROMPT.includes('deguatetrahedron3d') && BOARD3D_DEGUATETRAHEDRON_PROMPT.includes('S²=S₁²+S₂²+S₃²'), '提示词含命令与口径');
assert(isDeguatetrahedron3DIntent('画三直角四面体') && isDeguatetrahedron3DIntent('de Gua 定理空间勾股'), '专属意图词命中');
assert(!isDeguatetrahedron3DIntent('画一个三角形') && !isDeguatetrahedron3DIntent('勾股定理求直角边'), '2D/无关意图不命中');
assert(!isDeguatetrahedron3DIntent('x'.repeat(600) + '三直角四面体'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '画三直角四面体') === '3d', '后端 detect3d 命中三直角四面体');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端 2D 意图仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '画三直角四面体') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '画三直角四面体') === '2d', '未显式 detect3d 不改 2D 默认');

section('十、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_DEGUATETRAHEDRON_PROMPT') > np.lastIndexOf('BOARD3D_BISECTORPLANE_PROMPT'), '新段追加在既有段之后');
  assert(np.includes('BOARD_SYSTEM_PROMPT'), '2D 主干仍在');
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
  assert(isSubseq(h, n), 'board3d.html 历史行完整保留、仅追加命令面板项');
  const join = n.join('\n');
  assert(join.includes("n:'deguatetrahedron3d'"), '命令面板含新命令');
  assert(join.includes('"three": "./libs/three/three.module.min.js"'), '本地 Three.js 引用未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
}
for (const f of ['editor.html', 'js/editor.js', 'js/workbench.js', 'js/board.js', 'js/executor.js']) {
  assert(readHead(f) === read(f), `${f} 本轮零改动（旧 appId 路径与 2D 主干保留）`);
}
{
  const list = read('docs/3D画板回归用例清单.md');
  assert(list.includes('D64') && list.includes('bisectorplane3d'), '回归清单已登记 D64');
  assert(list.includes('D65') && list.includes('deguatetrahedron3d'), '回归清单已登记 D65');
}

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
