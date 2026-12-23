/**
 * 等腰四面体 / 等面四面体（disphenoid3d · D84）无头回归。
 *
 * 覆盖：常量与历史契约、disphenoid3DGeometry（默认 x=1/y=2/z=3 的 V=16/R=√14/S=56/r=6/7、
 *       三组对棱相等、四面全等、外心=重心、体积混合积、内切球 3V/S、欧拉不等式 R≥3r、
 *       正四面体取等、换轴/平移/数字字符串、脏输入原子拒绝）、
 *       resolveDisphenoid3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_disphenoid.mjs
 */
import {
  BOARD3D_DISPHENOID_PROMPT, BOARD3D_DISPHENOID_PROMPT_OPS,
  isDisphenoid3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_DISPHENOID_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  DISPHENOID_AXIS_MIN, DISPHENOID_AXIS_MAX, DISPHENOID_AXIS_DEFAULT,
  DISPHENOID_VERTEX_SIZE_MIN, DISPHENOID_VERTEX_SIZE_MAX, DISPHENOID_VERTEX_SIZE_DEFAULT,
  DISPHENOID_LABEL_LIFT_DEFAULT, DISPHENOID_CIRCLE_SEGMENTS_DEFAULT,
  DISPHENOID_DEGENERATE_EPS, DISPHENOID_CHECK_EPS, DISPHENOID_COLORS,
  num, parseDisphenoidPoint, disphenoid3DGeometry, resolveDisphenoid3D,
} from '../js/board3d-disphenoid.js';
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
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = (a) => Math.sqrt(dot(a, a));
const dist = (a, b) => len(sub(a, b));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const det3 = (u, v, w) => dot(u, cross(v, w));
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 108 && BOARD3D_ALL_CMDS[83] === 'disphenoid3d', 'canonical 注册表第 84 条为 disphenoid3d');
assert(BOARD3D_ALL_CMDS[82] === 'frustunfold3d' && BOARD3D_ALL_CMDS[81] === 'varignon3d', 'D83/D82 末条仍保留、仅追加');
assert(BOARD3D_DISPHENOID_OPS.length === 1 && BOARD3D_DISPHENOID_OPS[0] === 'disphenoid3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('disphenoid3d')), '新命令未并入任何历史冻结前缀');
assert(DISPHENOID_AXIS_MIN === 0.2 && DISPHENOID_AXIS_MAX === 20, '半轴边界 0.2~20');
assert(DISPHENOID_AXIS_DEFAULT[0] === 1 && DISPHENOID_AXIS_DEFAULT[1] === 2 && DISPHENOID_AXIS_DEFAULT[2] === 3, '默认半轴 1/2/3');
assert(DISPHENOID_VERTEX_SIZE_MIN === 0.01 && DISPHENOID_VERTEX_SIZE_MAX === 1 && DISPHENOID_VERTEX_SIZE_DEFAULT === 0.08, '小球边界与默认');
assert(DISPHENOID_LABEL_LIFT_DEFAULT === 0.2 && DISPHENOID_CIRCLE_SEGMENTS_DEFAULT === 24, 'labelLift/分段默认');
assert(DISPHENOID_DEGENERATE_EPS === 1e-9 && DISPHENOID_CHECK_EPS === 1e-7, '退化/守恒容差常量');
assert(DISPHENOID_COLORS.length === 6, '配色 6 色');

section('二、默认 x=1/y=2/z=3：V=16、R=√14、S=56、r=6/7');
const g = disphenoid3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(g.points.length === 4 && g.faces.length === 4, '返回 4 顶点 + 4 face');
assert(approx(g.edgesAB, 2 * Math.sqrt(13), 1e-12) && approx(g.edgesAC, 2 * Math.sqrt(10), 1e-12) && approx(g.edgesAD, 2 * Math.sqrt(5), 1e-12), '对棱 2√13 / 2√10 / 2√5');
assert(approx(g.V, 16, 1e-12), '体积 V=16');
assert(approx(g.R, Math.sqrt(14), 1e-12), '外接球 R=√14');
assert(approx(g.Sface, 14, 1e-12) && approx(g.S, 56, 1e-12), '单面 14、总表面积 56');
assert(approx(g.r, 6 / 7, 1e-12), '内切球 r=6/7');
assert(g.euler === 2 && g.ineqMargin > 0, '欧拉 2 且 R−3r>0');
for (const [k, v] of Object.entries(g.checks)) {
  if (k === 'ineqMargin') assert(v > 0, 'ineqMargin>0');
  else assert(Math.abs(v) < 1e-9, `默认守恒残差 ${k}≈0`);
}

section('三、等腰四面体几何守恒逐项');
{
  const [A, B, C, D] = g.points;
  const [a, b, cLen] = [g.edgesAB, g.edgesAC, g.edgesAD];
  assert(approx(dist(A, B), a, 1e-12) && approx(dist(C, D), a, 1e-12), 'AB=CD=2√(y²+z²)');
  assert(approx(dist(A, C), b, 1e-12) && approx(dist(B, D), b, 1e-12), 'AC=BD=2√(x²+z²)');
  assert(approx(dist(A, D), cLen, 1e-12) && approx(dist(B, C), cLen, 1e-12), 'AD=BC=2√(x²+y²)');
  // 四面全等：每面三边长集合相同
  const sideSet = [a, b, cLen].slice().sort((p, q) => p - q);
  for (const [P, Q, R] of g.faces) {
    const sides = [dist(P, Q), dist(Q, R), dist(R, P)].slice().sort((p, q) => p - q);
    assert(sides.every((v, i) => approx(v, sideSet[i], 1e-12)), '面三边长={a,b,c}（四面全等）');
  }
  // 外心=重心=center，四顶点等距 R
  const O = mul(add(add(add(A, B), C), D), 0.25);
  assert(vecApprox(O, g.center, 1e-12) && vecApprox(g.centerOfMass, g.center, 1e-12), '重心=中心');
  assert([A, B, C, D].every((p) => approx(dist(p, g.center), g.R, 1e-12)), '四顶点到中心等距 R');
  assert(approx(g.R, Math.sqrt(dot([1, 2, 3], [1, 2, 3])), 1e-12), 'R=√(x²+y²+z²)');
  // 体积混合积实算
  const vol6 = Math.abs(det3(sub(B, A), sub(C, A), sub(D, A)));
  assert(approx(vol6, 6 * g.V, 1e-9), '体积混合积 6V 实算一致');
  assert(approx(g.V, 8 * 1 * 2 * 3 / 3, 1e-12), 'V=8xyz/3');
  // 面面积与内切球
  assert(approx(g.Sface, 2 * Math.sqrt(1 * 4 + 1 * 9 + 4 * 9), 1e-12), '单面=2√(x²y²+x²z²+y²z²)=14');
  assert(approx(g.S, 4 * g.Sface, 1e-12), 'S=4·S_face');
  assert(approx(g.r, 3 * g.V / g.S, 1e-12), 'r=3V/S');
  assert(approx(g.r, 1 * 2 * 3 / Math.sqrt(1 * 4 + 1 * 9 + 4 * 9), 1e-12), 'r=xyz/√(…)');
  assert(approx(g.ineqMargin, g.R - 3 * g.r, 1e-12) && g.ineqMargin > 0, 'R−3r>0（非正四面体严格）');
}

section('四、正四面体特例（x=y=z 取等 R=3r）');
{
  const q = disphenoid3DGeometry({ x: 1, y: 1, z: 1 });
  assert(q.ok, '正四面体解成功');
  assert(approx(q.V, 8 / 3, 1e-9), 'x=y=z=1 体积 8/3（正四面体棱长 2√2）');
  assert(approx(q.R, Math.sqrt(3), 1e-12), 'R=√3');
  assert(approx(q.r, 1 / Math.sqrt(3), 1e-12), 'r=1/√3');
  assert(Math.abs(q.ineqMargin) < 1e-9, 'R−3r≈0 取等');
  assert(approx(q.edgesAB, q.edgesAC, 1e-12) && approx(q.edgesAC, q.edgesAD, 1e-12), '三棱相等（正四面体）');
}

section('五、平移/换轴/缩放/数字字符串不变性');
{
  const base = { x: 2, y: 3, z: 4 };
  const g2 = disphenoid3DGeometry(base);
  assert(g2.ok, '第二组半轴成功');
  assert(approx(g2.V, 8 * 2 * 3 * 4 / 3, 1e-9) && approx(g2.R, Math.sqrt(4 + 9 + 16), 1e-12), '第二组 V/R');
  const shifted = disphenoid3DGeometry({ ...base, center: [5, -3, 7] });
  assert(shifted.ok && approx(shifted.V, g2.V, 1e-9) && approx(shifted.R, g2.R, 1e-9), '平移不改变体积/半径');
  assert(vecApprox(shifted.center, [5, -3, 7], 1e-12) && vecApprox(shifted.centerOfMass, [5, -3, 7], 1e-12), '中心随平移');
  assert(shifted.points.every((p, i) => vecApprox(p, add(g2.points[i], [5, -3, 7]), 1e-9)), '顶点随中心平移');
  const scaled = disphenoid3DGeometry({ x: 4, y: 6, z: 8 });
  assert(approx(scaled.V, 8 * g2.V, 1e-9), '半轴×2 体积×8');
  assert(approx(scaled.R, 2 * g2.R, 1e-9) && approx(scaled.r, 2 * g2.r, 1e-9), '半轴×2 半径线性');
  assert(approx(scaled.S, 4 * g2.S, 1e-9), '半轴×2 表面积×4');
  const strAxes = disphenoid3DGeometry({ x: '1', y: '2', z: '3', center: ['0', '0', '0'] });
  assert(strAxes.ok && approx(strAxes.V, 16, 1e-9), '数字字符串半轴/中心接受');
}

section('六、脏输入原子拒绝');
const rejects = [
  null, [], 'x', 3,
  { x: 0 }, { x: 25 }, { x: 'abc' }, { y: null }, { z: {} },
  { x: 0.1 }, { x: 21 }, { x: -1 },
  { center: [1, 2] }, { center: ['x', 0, 0] }, { center: null },
];
for (const c of rejects) assert(disphenoid3DGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { circleSegments: 4 }, { circleSegments: 200 }, { circleSegments: 12.5 },
  { asTetra: 'yes' }, { asOpposite: 1 }, { asCircumSphere: 'no' }, { asInSphere: 0 },
  { asVertices: 'yes' }, { asLabels: 0 }, { asReadouts: 1 },
  { colors: ['#fff'] }, { tetraColor: 'red' }, { oppositeColor: 'nothex' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveDisphenoid3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('七、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveDisphenoid3D({}, {});
  assert(r.ok && r.items.length === 22, '默认 22 图元');
  const types = r.items.reduce((a, it) => (a[it.type] = (a[it.type] || 0) + 1, a), {});
  assert(types.line === 6 && types.point === 5 && types.label === 11, '6 线 / 5 点 / 11 标签');
  assert(r.meta.itemCount === 22 && r.meta.segmentCount === 6 && r.meta.pointCount === 5 && r.meta.labelCount === 11, 'meta 计数一致');
  assert(approx(r.meta.V, 16) && approx(r.meta.R, Math.sqrt(14)) && approx(r.meta.r, 6 / 7), 'meta 读数 V/R/r');
  const off = resolveDisphenoid3D({ asTetra: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 5, '关闭四面体棱/标签/读数后剩 5 点（4 顶点+中心）');
  const opp = resolveDisphenoid3D({ asOpposite: true }, {});
  assert(opp.ok && opp.items.length === 28 && opp.meta.segmentCount === 12, 'asOpposite 增加 6 条对棱高亮线');
  const sph = resolveDisphenoid3D({ asCircumSphere: true, asInSphere: true }, {});
  assert(sph.ok && sph.meta.segmentCount === 6 + 3 * 24 + 3 * 24, '双球各 3 正交大圆×24 段');
  const custom = resolveDisphenoid3D({ tetraColor: '#123456', oppositeColor: '#abcdef', vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.tetraColor === '#123456' && custom.meta.oppositeColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度生效');
  const arr = resolveDisphenoid3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.tetraColor === '#111111' && arr.meta.oppositeColor === '#222222'
    && arr.meta.circumColor === '#333333' && arr.meta.inColor === '#444444'
    && arr.meta.vertexColor === '#555555', '6 色数组生效');
  assert(!resolveDisphenoid3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'dsp3d_e0' }, { id: 'dsp3d_v0' }] };
  const avoid = resolveDisphenoid3D({ id: 'dsp3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'dsp3d_e0' || it.id === 'dsp3d_v0'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveDisphenoid3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const cmdIn = { op: 'disphenoid3d', x: 1, y: 2, z: 3 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveDisphenoid3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('八、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'disphenoid3d', id: 'dsp3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'disphenoid3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 22 && added.length === 22, '执行器落地 22 图元');
  assert(approx(rs[0].meta.V, 16) && approx(rs[0].meta.r, 6 / 7), '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'disphenoid3d', id: 'dsp3d' }, { op: 'disphenoid3d', id: 'dsp3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'disphenoid3d', id: 'dsp3d' }], api2)[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'disphenoid3d', id: 'dsp3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 22, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((x) => x.ok === false), '3D 分支拒绝 2D 命令');
  const rs6 = applyBoard3DCommands([{ op: 'disphenoid3d', x: 0.1 }], api);
  assert(rs6.length === 1 && !rs6[0].ok, '执行器原子拒绝非法半轴');
}

section('九、协议两侧一致性与 2D 隔离');
assert(BOARD3D_DISPHENOID_PROMPT_OPS.length === 1 && BOARD3D_DISPHENOID_PROMPT_OPS[0] === 'disphenoid3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_DISPHENOID_PROMPT.includes('disphenoid3d') && BOARD3D_DISPHENOID_PROMPT.includes('等腰四面体'), '提示词含命令与考点口径');
assert(BOARD3D_DISPHENOID_PROMPT.includes('8xyz/3') && BOARD3D_DISPHENOID_PROMPT.includes('R≥3r'), '提示词含体积/不等式公式口径');
assert(isDisphenoid3DIntent('画等腰四面体并标三组对棱'), '等腰四面对棱意图命中');
assert(isDisphenoid3DIntent('等面四面体的四 face 全等'), '等面四面体意图命中');
assert(isDisphenoid3DIntent('四面体内切球半径 3V/S 和欧拉不等式 R≥3r'), '内切球/不等式意图命中');
assert(isDisphenoid3DIntent('disphenoid3d 画一下') && isDisphenoid3DIntent('三组对棱相等的四面体'), '英文/对棱意图命中');
assert(!isDisphenoid3DIntent('画正方体内接正四面体和两个穿插正四面体'), 'inscribedtetra 不误命中');
assert(!isDisphenoid3DIntent('画等腰三角形 ABC 求底角') && !isDisphenoid3DIntent('画一个三角形'), '2D 等腰三角形/普通三角形不误命中');
assert(!isDisphenoid3DIntent('x'.repeat(600) + '等腰四面体'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '画等腰四面体') === '3d', '后端 detect3d 命中等腰四面体');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端普通 2D 语句仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '等腰四面体') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '等腰四面体') === '2d', '未显式 detect3d 不改 2D 默认');

section('十、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_DISPHENOID_PROMPT') > np.lastIndexOf('BOARD3D_FRUSTUNFOLD_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'disphenoid3d'"), '命令面板登记 disphenoid3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 108 ops')), '注册表注释随 84 条更新');
}
{
  const ed = read('js/editor.js');
  const cfg = read('js/config.js');
  const wb = read('js/workbench.js');
  assert(ed.includes('@dajiaoai/algeo-sdk') || ed.includes('algeo'), 'editor.js 大角 SDK 引用仍在');
  assert(cfg.includes('appId'), 'config.js appId 配置仍在');
  assert(wb.includes('editor.html') || wb.includes('appId'), 'workbench.js 旧 3D 路由仍在');
}

console.log(`\n通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exit(1);
