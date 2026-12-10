/**
 * 立体画板 bisectorplane3d（二面角平分面，D64）无头回归。
 *
 * 覆盖：常量契约 / 点解析 / 平面定义解析 / 交线与平分面核心几何 /
 *   默认 xy-xz（θ=90°、两平分面 y=±z）/ 平移与旋转平面 / 三点定面 /
 *   三重守恒（垂直/等角/共线/等距采样）/ 平行退化原子拒绝 /
 *   resolve 全参数与原子拒绝 / 执行器集成 / 协议两侧一致性与 2D 隔离 /
 *   协作铁律静态复核（共享文件纯追加、旧路径零改动）。
 */
import {
  BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
  BOARD3D_BISECTORPLANE_OPS, applyBoard3DCommands,
} from '../js/board3d-executor.js';
import {
  num, parseBisectorPoint, parseBisectorSpec, bisectorBasis, bisectorCorners,
  bisectorIntersection, bisectorPlanes, resolveBisectorPlane3D,
  BP3D_SIZE_MIN, BP3D_SIZE_MAX, BP3D_SIZE_DEFAULT,
  BP3D_BISECTOR_SIZE_MIN, BP3D_BISECTOR_SIZE_MAX, BP3D_BISECTOR_SIZE_DEFAULT,
  BP3D_GRID_MIN, BP3D_GRID_MAX, BP3D_GRID_DEFAULT,
  BP3D_NORMAL_LENGTH_DEFAULT, BP3D_LINE_LENGTH_DEFAULT, BP3D_VERTEX_SIZE_DEFAULT,
  BP3D_MAX_SEGMENTS, BP3D_PARALLEL_EPS, BP3D_COORD_EPS,
  BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A, BP3D_DEFAULT_CENTER_B, BP3D_DEFAULT_AXIS_B,
} from '../js/board3d-bisectorplane.js';
import {
  BOARD3D_BISECTORPLANE_PROMPT, BOARD3D_BISECTORPLANE_PROMPT_OPS, isBisectorplane3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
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

const A = () => parseBisectorSpec(undefined, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A);
const B = () => parseBisectorSpec(undefined, BP3D_DEFAULT_CENTER_B, BP3D_DEFAULT_AXIS_B);

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条不变');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 64 && BOARD3D_ALL_CMDS[63] === 'bisectorplane3d', 'canonical 注册表第 64 条为 bisectorplane3d');
assert(BOARD3D_BISECTORPLANE_OPS.length === 1 && BOARD3D_BISECTORPLANE_OPS[0] === 'bisectorplane3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('bisectorplane3d')), '新命令未并入任何历史冻结前缀');
assert(BP3D_SIZE_MIN === 0.01 && BP3D_SIZE_MAX === 10000 && BP3D_SIZE_DEFAULT === 4, '面片边长边界与默认');
assert(BP3D_BISECTOR_SIZE_MIN === 0.01 && BP3D_BISECTOR_SIZE_MAX === 10000 && BP3D_BISECTOR_SIZE_DEFAULT === 4, '平分面边长边界与默认');
assert(BP3D_GRID_MIN === 0 && BP3D_GRID_MAX === 16 && BP3D_GRID_DEFAULT === 0, '网格边界与默认');
assert(BP3D_NORMAL_LENGTH_DEFAULT === 1.2 && BP3D_LINE_LENGTH_DEFAULT === 4 && BP3D_VERTEX_SIZE_DEFAULT === 0.1, '法向/交线/顶点默认');
assert(BP3D_MAX_SEGMENTS === 4096 && BP3D_PARALLEL_EPS === 1e-9 && BP3D_COORD_EPS === 1e-7, '线段上限与容差');
assert(BP3D_DEFAULT_AXIS_A.join(',') === '0,0,1' && BP3D_DEFAULT_AXIS_B.join(',') === '0,1,0', '默认两平面法向 z / y');

section('二、点解析与平面定义解析');
assert(num('3.5') === 3.5, 'num 接受数字字符串');
assert(num('abc') === null && num(null) === null, 'num 拒绝非法');
assert(vecApprox(parseBisectorPoint([1, 2, 3]), [1, 2, 3]), 'parseBisectorPoint 合法');
assert(parseBisectorPoint([1, 2]) === null && parseBisectorPoint(['x', 2, 3]) === null, 'parseBisectorPoint 拒绝非法');
assert(A().source === 'default' && vecApprox(A().n, [0, 0, 1]) && approx(A().d, 0), '默认平面 A=xy');
assert(B().source === 'default' && vecApprox(B().n, [0, 1, 0]) && approx(B().d, 0), '默认平面 B=xz');
{
  const p = parseBisectorSpec({ center: [0, 0, 2], axis: 'z' }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A);
  assert(p && vecApprox(p.n, [0, 0, 1]) && approx(p.d, 2) && p.source === 'axis', 'center+axis 定面');
  const p2 = parseBisectorSpec({ center: [0, 0, 0], axis: [1, 1, 0] }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A);
  assert(p2 && approx(len(p2.n), 1) && approx(p2.n[0], Math.SQRT1_2), '任意向量 axis 单位化');
  const p3 = parseBisectorSpec({ points: [[1, 0, 0], [0, 1, 0], [0, 0, 0]] }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A);
  assert(p3 && p3.source === 'points' && approx(len(p3.n), 1), '三点定面单位法向');
  assert(parseBisectorSpec({ points: [[0, 0, 0], [1, 0, 0], [2, 0, 0]] }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A) === null, '共线三点拒绝');
  assert(parseBisectorSpec({ center: [0, 0, 0], axis: [0, 0, 0] }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A) === null, '零向量 axis 拒绝');
  assert(parseBisectorSpec([1, 2, 3], BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A) === null, 'spec 非对象拒绝');
}

section('三、平面标架与四角守恒');
{
  const n = [0, 0, 1];
  const basis = bisectorBasis(n);
  assert(basis && basis.length === 2 && approx(dot(basis[0], basis[1]), 0), '标架两向量正交');
  assert(approx(dot(basis[0], n), 0) && approx(dot(basis[1], n), 0), '标架两向量垂直法向');
  const corners = bisectorCorners([0, 0, 0], n, basis, 4, 4).map((p) => p.map((x) => Math.round(x * 1e6) / 1e6));
  assert(corners.length === 4 && corners.every((c) => approx(c[2], 0)), '四角共面');
  const mid1 = corners[0].map((x, i) => (x + corners[2][i]) / 2);
  const mid2 = corners[1].map((x, i) => (x + corners[3][i]) / 2);
  assert(vecApprox(mid1, [0, 0, 0]) && vecApprox(mid2, [0, 0, 0]), '对角线中点=center');
}

section('四、交线与平分面核心几何');
{
  const g = bisectorPlanes(A(), B());
  assert(g.ok === true, '默认两平面平分面成功');
  assert(approx(g.thetaRad * 180 / Math.PI, 90), '默认二面角 θ=90°');
  assert(approx(g.halfRad * 180 / Math.PI, 45), '默认半角 45°');
  assert(vecApprox(g.m1, [0, -Math.SQRT1_2, Math.SQRT1_2]) && vecApprox(g.m2, [0, Math.SQRT1_2, Math.SQRT1_2]), '两平分面法向 ∝ n₁∓n₂');
  assert(approx(dot(g.m1, g.m2), 0), '两平分面法向点积=0（垂直）');
  assert(approx(Math.abs(g.w[0]), 1) && approx(g.w[1], 0) && approx(g.w[2], 0), '交线方向平行 x 轴');
  assert(vecApprox(g.p0, [0, 0, 0]), '交点原点');
  const inter = bisectorIntersection(A(), B());
  assert(inter && approx(Math.abs(inter.dir[0]), 1) && approx(inter.dir[1], 0) && approx(inter.dir[2], 0) && vecApprox(inter.point, [0, 0, 0]), 'bisectorIntersection 与 D62 同口径');
  // z=2 与 y=3 两平面
  const pa = parseBisectorSpec({ center: [0, 0, 2], axis: 'z' }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A);
  const pb = parseBisectorSpec({ center: [0, 3, 0], axis: 'y' }, BP3D_DEFAULT_CENTER_B, BP3D_DEFAULT_AXIS_B);
  const g2 = bisectorPlanes(pa, pb);
  assert(g2.ok && vecApprox(g2.p0, [0, 3, 2]), '平移平面交点 (0,3,2)');
  assert(g2.ok && approx(g2.thetaRad * 180 / Math.PI, 90), '平移后二面角仍 90°');
  // 法向 [0,0,1] 与 [0,1,1] 夹角 45°
  const pc = parseBisectorSpec({ center: [0, 0, 0], axis: [0, 0, 1] }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A);
  const pd = parseBisectorSpec({ center: [0, 0, 0], axis: [0, 1, 1] }, BP3D_DEFAULT_CENTER_B, BP3D_DEFAULT_AXIS_B);
  const g3 = bisectorPlanes(pc, pd);
  assert(g3.ok && approx(g3.thetaRad * 180 / Math.PI, 45), '法向夹角得二面角 45°');
  // 三点定面
  const p3a = parseBisectorSpec({ points: [[1, 0, 0], [0, 1, 0], [0, 0, 0]] }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A);
  const p3b = parseBisectorSpec({ points: [[0, 0, 0], [0, 1, 0], [0, 0, 1]] }, BP3D_DEFAULT_CENTER_B, BP3D_DEFAULT_AXIS_B);
  const g4 = bisectorPlanes(p3a, p3b);
  assert(g4.ok && approx(g4.thetaRad * 180 / Math.PI, 90), '三点定面同样得 90°');
}

section('五、三重守恒与退化拒绝');
{
  const cases = [
    [A(), B()],
    [parseBisectorSpec({ center: [0, 0, 2], axis: 'z' }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A), parseBisectorSpec({ center: [0, 3, 0], axis: 'y' }, BP3D_DEFAULT_CENTER_B, BP3D_DEFAULT_AXIS_B)],
    [parseBisectorSpec({ center: [0, 0, 0], axis: [0, 0, 1] }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A), parseBisectorSpec({ center: [0, 0, 0], axis: [0, 1, 1] }, BP3D_DEFAULT_CENTER_B, BP3D_DEFAULT_AXIS_B)],
    [parseBisectorSpec({ points: [[1, 0, 0], [0, 1, 0], [0, 0, 0]] }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A), parseBisectorSpec({ points: [[0, 0, 0], [0, 1, 0], [0, 0, 1]] }, BP3D_DEFAULT_CENTER_B, BP3D_DEFAULT_AXIS_B)],
  ];
  for (const [pa, pb] of cases) {
    const g = bisectorPlanes(pa, pb);
    assert(g.ok, '守恒用例可解');
    if (!g.ok) continue;
    assert(g.perpCheck <= BP3D_COORD_EPS, '垂直守恒 m₁·m₂≈0');
    assert(g.bisectCheck <= BP3D_COORD_EPS, '等角守恒 |m·n₁|=|m·n₂|');
    assert(g.lineCheck <= BP3D_COORD_EPS, '共线守恒 P₀ 落两平分面且 w⊥m');
    assert(g.equidCheck <= BP3D_COORD_EPS, '等距采样守恒 d_A=±d_B');
  }
  // 平行/重合退化
  const par = parseBisectorSpec({ center: [0, 0, 2], axis: [0, 0, 1] }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A);
  assert(bisectorPlanes(A(), par).ok === false, '平行平面拒绝');
  const same = parseBisectorSpec({ center: [0, 0, 0], axis: [0, 0, 1] }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A);
  assert(bisectorPlanes(A(), same).ok === false, '重合平面拒绝');
  const anti = parseBisectorSpec({ center: [0, 0, 0], axis: [0, 0, -1] }, BP3D_DEFAULT_CENTER_A, BP3D_DEFAULT_AXIS_A);
  assert(bisectorPlanes(A(), anti).ok === false, '反向平行平面拒绝');
  assert(bisectorIntersection(A(), par) === null, 'bisectorIntersection 平行返回 null');
}

section('六、resolve 全参数与图元');
{
  const r = resolveBisectorPlane3D({ id: 'bp3d' });
  assert(r.ok === true, '默认 resolve 成功');
  assert(r.meta.thetaDeg === 90 && r.meta.halfDeg === 45, '默认读数 θ=90°/半角45°');
  assert(r.meta.perpCheck === 0 && r.meta.lineCheck === 0 && r.meta.equidCheck === 0, 'meta 守恒残差全 0');
  assert(r.meta.segmentCount === 17 && r.meta.pointCount === 1 && r.meta.labelCount === 2, '默认 17 线+1 点+2 标签');
  assert(r.meta.itemCount === r.items.length && r.items.every((it) => it.id && it.type), '图元 id/type 齐全');
  assert(r.items.every((it) => it.opacity === 1), '默认 opacity=1');
  assert(r.meta.bisectorColor === '#e05252' && r.meta.intersectionColor === '#e0a020', '默认配色');
  // 网格 + 法向 + 标注
  const r2 = resolveBisectorPlane3D({ id: 'bp3d', gridA: 2, gridB: 1, gridBisector: 1, asNormals: true, labelPoint: true, normalLength: 2, lineLength: 6 });
  assert(r2.ok && r2.items.filter((it) => it.type === 'line').length > r.meta.segmentCount, '网格与法向增加线段');
  assert(r2.ok && r2.meta.labelCount === 3, '三读数标签');
  assert(r2.ok && r2.meta.normalLength === 2 && r2.meta.lineLength === 6, '样式读数回显');
  // 只读
  const cmd = Object.freeze({ id: 'bp3d', planeA: Object.freeze({ center: Object.freeze([0, 0, 0]), axis: 'z' }) });
  const before = JSON.stringify(cmd);
  assert(resolveBisectorPlane3D(cmd).ok === true && JSON.stringify(cmd) === before, '冻结入参不被修改');
}

section('七、原子拒绝与 id 避让');
{
  const rejects = [
    { id: 'bad id!' },
    { id: 'bp3d', sizeA: 0 },
    { id: 'bp3d', bisectorSize: 20000 },
    { id: 'bp3d', gridA: 1.5 },
    { id: 'bp3d', gridBisector: 17 },
    { id: 'bp3d', normalLength: 0 },
    { id: 'bp3d', lineLength: -1 },
    { id: 'bp3d', vertexSize: 2 },
    { id: 'bp3d', asPlanes: 'yes' },
    { id: 'bp3d', asPlanes: false, asBisectors: false, asIntersection: false, asNormals: false, asPoint: false },
    { id: 'bp3d', color: 'red' },
    { id: 'bp3d', opacity: 'bad' },
    { id: 'bp3d', planeA: { center: [0, 0, 0], axis: [0, 0, 0] } },
    { id: 'bp3d', planeB: { points: [[0, 0, 0], [1, 0, 0], [2, 0, 0]] } },
    { id: 'bp3d', planeB: { center: [0, 0, 2], axis: [0, 0, 1] } },
    null, [],
  ];
  for (const c of rejects) assert(resolveBisectorPlane3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));
  const state = { objects: [{ id: 'bp3d' }, { id: 'bp3d_2' }] };
  const r = resolveBisectorPlane3D({ id: 'bp3d' }, state);
  assert(r.ok && !r.items.some((it) => it.id === 'bp3d' || it.id === 'bp3d_2'), 'state id 避让');
  assert(JSON.stringify(state) === JSON.stringify({ objects: [{ id: 'bp3d' }, { id: 'bp3d_2' }] }), 'state 未被修改');
}

section('八、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'bisectorplane3d', id: 'bp3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'bisectorplane3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 20 && added.length === 20, '执行器落地 20 图元');
  assert(rs[0].meta.thetaDeg === 90 && rs[0].meta.perpCheck === 0, '执行器 meta 读数');
  // 同一批两条同 id 命令：执行器 known 跨命令累积，第二条 id 全冲突被分项拦截。
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'bisectorplane3d', id: 'bp3d' }, { op: 'bisectorplane3d', id: 'bp3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  // getState 抛错降级
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  const rs3 = applyBoard3DCommands([{ op: 'bisectorplane3d', id: 'bp3d' }], api2);
  assert(rs3[0].ok === true, 'getState 抛错降级为空场景仍成功');
  // api.add 返回 null 分项失败
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'bisectorplane3d', id: 'bp3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 20, 'api.add 返回 null 全部分项失败');
  // 2D 命令拒绝
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((r) => r.ok === false), '3D 分支拒绝 2D 命令');
  // 非法命令原子拒绝
  const rs6 = applyBoard3DCommands([{ op: 'bisectorplane3d', planeB: { center: [0, 0, 2], axis: 'z' } }], api);
  assert(rs6[0].ok === false, '执行器内非法几何原子拒绝');
}

section('九、协议两侧一致性与 2D 隔离');
assert(BOARD3D_BISECTORPLANE_PROMPT_OPS.length === 1 && BOARD3D_BISECTORPLANE_PROMPT_OPS[0] === 'bisectorplane3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_BISECTORPLANE_PROMPT.includes('bisectorplane3d') && BOARD3D_BISECTORPLANE_PROMPT.includes('m₁∝(n₁−n₂)'), '提示词含命令与口径');
assert(isBisectorplane3DIntent('求二面角平分面') && isBisectorplane3DIntent('到两平面距离相等的轨迹'), '专属意图词命中');
assert(!isBisectorplane3DIntent('画一个三角形') && !isBisectorplane3DIntent('求角平分线'), '2D/无关意图不命中');
assert(!isBisectorplane3DIntent('x'.repeat(600) + '二面角平分面'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '求二面角平分面') === '3d', '后端 detect3d 命中二面角平分面');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端 2D 意图仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '求二面角平分面') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '求二面角平分面') === '2d', '未显式 detect3d 不改 2D 默认');

section('十、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_BISECTORPLANE_PROMPT') > np.lastIndexOf('BOARD3D_THREEVIEW_PROMPT'), '新段追加在既有段之后');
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
  assert(join.includes("n:'bisectorplane3d'"), '命令面板含新命令');
  assert(join.includes('"three": "./libs/three/three.module.min.js"'), '本地 Three.js 引用未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
}
for (const f of ['editor.html', 'js/editor.js', 'js/workbench.js', 'js/board.js', 'js/executor.js']) {
  assert(readHead(f) === read(f), `${f} 本轮零改动（旧 appId / SDK 路径保留）`);
}
{
  const list = read('docs/3D画板回归用例清单.md');
  assert(list.includes('D63') && list.includes('threeview3d'), '回归清单已登记 D63');
  assert(list.includes('D64') && list.includes('bisectorplane3d'), '回归清单已登记 D64');
}

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
