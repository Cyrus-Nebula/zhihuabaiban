/**
 * 空间四边形瓦里尼翁平行四边形（varignon3d · D82）无头回归。
 *
 * 覆盖：常量与历史契约、varignon3DGeometry（默认 AC=3/BD=2√2/P=3+2√2/S=√4.5、
 *       对边平行等长、闭合、边长=对角线之半、两中点对角线互相平分于重心、四中点共面、
 *       周长=|AC|+|BD|、面积=|AC×BD|/4=½向量面积、四点严格不共面、
 *       缩放/平移/数字字符串、脏输入原子拒绝）、
 *       resolveVarignon3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_varignon.mjs
 */
import {
  BOARD3D_VARIGNON_PROMPT, BOARD3D_VARIGNON_PROMPT_OPS,
  isVarignon3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_VARIGNON_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  VARIGNON_VERTEX_SIZE_MIN, VARIGNON_VERTEX_SIZE_MAX, VARIGNON_VERTEX_SIZE_DEFAULT,
  VARIGNON_LABEL_LIFT_DEFAULT, VARIGNON_DEGENERATE_EPS, VARIGNON_CHECK_EPS,
  VARIGNON_DEFAULT_POINTS, VARIGNON_COLORS,
  num, parseVarignonPoint, varignon3DGeometry, resolveVarignon3D,
} from '../js/board3d-varignon.js';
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
const mid = (a, b) => mul(add(a, b), 0.5);
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 119 && BOARD3D_ALL_CMDS[81] === 'varignon3d', 'canonical 注册表第 82 条为 varignon3d');
assert(BOARD3D_ALL_CMDS[80] === 'inscribedtetra3d' && BOARD3D_ALL_CMDS[79] === 'coneunfold3d', 'D81/D80 末条仍保留、仅追加');
assert(BOARD3D_VARIGNON_OPS.length === 1 && BOARD3D_VARIGNON_OPS[0] === 'varignon3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('varignon3d')), '新命令未并入任何历史冻结前缀');
assert(VARIGNON_VERTEX_SIZE_MIN === 0.01 && VARIGNON_VERTEX_SIZE_MAX === 1 && VARIGNON_VERTEX_SIZE_DEFAULT === 0.08, '小球边界与默认');
assert(VARIGNON_LABEL_LIFT_DEFAULT === 0.2, 'labelLift 默认');
assert(VARIGNON_DEGENERATE_EPS === 1e-9 && VARIGNON_CHECK_EPS === 1e-7, '退化/守恒容差常量');
assert(VARIGNON_DEFAULT_POINTS.length === 4 && VARIGNON_DEFAULT_POINTS.every((p) => p.length === 3), '默认四点三维');
assert(VARIGNON_COLORS.length === 6, '配色 6 色');

section('二、默认异面四边形：AC=3、BD=2√2、P=3+2√2、S=√4.5');
const g = varignon3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(g.points.length === 4 && g.midpoints.length === 4, '返回 4 顶点 + 4 中点');
assert(approx(g.AC, 3, 1e-12) && approx(g.BD, 2 * Math.SQRT2, 1e-12), '对角线 AC=3、BD=2√2');
assert(approx(g.perimeter, 3 + 2 * Math.SQRT2, 1e-12), '周长 P=3+2√2');
assert(approx(g.area, Math.sqrt(4.5), 1e-12), '面积 S=√4.5');
assert(approx(g.vectorArea, Math.sqrt(18), 1e-12), '向量面积 |AC×BD|/2=√18');
assert(approx(g.area, g.vectorArea / 2, 1e-12), 'S=½·向量面积');
assert(approx(g.volume6, 4, 1e-12), '四点不共面 det=4');
for (const [k, v] of Object.entries(g.checks)) assert(Math.abs(v) < 1e-9, `默认守恒残差 ${k}≈0`);

section('三、瓦里尼翁几何守恒逐项');
{
  const [A, B, C, D] = g.points;
  const [E, F, G, H] = g.midpoints;
  assert(vecApprox(E, mid(A, B), 1e-12) && vecApprox(F, mid(B, C), 1e-12), 'E/F 为 AB/BC 中点');
  assert(vecApprox(G, mid(C, D), 1e-12) && vecApprox(H, mid(D, A), 1e-12), 'G/H 为 CD/DA 中点');
  const EF = sub(F, E), FG = sub(G, F), GH = sub(H, G), HE = sub(E, H);
  assert(vecApprox(EF, mul(g.diagAC, 0.5), 1e-12), 'EF=AC/2');
  assert(vecApprox(FG, mul(g.diagBD, 0.5), 1e-12), 'FG=BD/2');
  assert(vecApprox(add(EF, GH), [0, 0, 0], 1e-12) && vecApprox(add(FG, HE), [0, 0, 0], 1e-12), '对边平行等长 EF=−GH、FG=−HE');
  assert(vecApprox(add(add(add(EF, FG), GH), HE), [0, 0, 0], 1e-12), '四边闭合');
  assert(approx(len(EF), g.AC / 2, 1e-12) && approx(len(FG), g.BD / 2, 1e-12), '边长=对角线之半');
  const O1 = mid(E, G), O2 = mid(F, H);
  assert(vecApprox(O1, O2, 1e-12) && vecApprox(O1, g.center, 1e-12), 'EG/FH 互相平分于重心 O');
  assert(vecApprox(g.center, mul(add(add(add(A, B), C), D), 0.25), 1e-12), '重心=四点均值');
  const n = cross(EF, FG);
  assert(Math.abs(dot(sub(G, E), n)) < 1e-9 && Math.abs(dot(sub(H, E), n)) < 1e-9, '四中点共面：(G−E)·n=(H−E)·n=0');
  assert(approx(2 * (len(EF) + len(FG)), g.AC + g.BD, 1e-12), '周长=|AC|+|BD|');
  assert(approx(len(n), len(cross(g.diagAC, g.diagBD)) / 4, 1e-12), '面积=|AC×BD|/4');
  assert(Math.abs(det3(sub(B, A), sub(C, A), sub(D, A))) > 1e-9, '四点严格不共面');
}

section('四、缩放/平移/数字字符串不变性');
{
  const pts = [[0, 0, 0], [3, 0, 0], [3, 2, 2], [0, 2, 1]];
  const g2 = varignon3DGeometry({ points: pts });
  assert(g2.ok, '第二组异面四边形成功');
  assert(approx(g2.AC, Math.sqrt(17), 1e-12) && approx(g2.BD, Math.sqrt(14), 1e-12), '第二组对角线 √17/√14');
  assert(approx(g2.volume6, 6, 1e-12), '第二组 det=6');
  assert(approx(g2.area, Math.sqrt(229) / 4, 1e-12), '第二组面积=√229/4');
  assert(approx(g2.area, g2.vectorArea / 2, 1e-12), '第二组 S=½向量面积');
  const shifted = pts.map((p) => add(p, [5, -3, 7]));
  const gs = varignon3DGeometry({ points: shifted });
  assert(gs.ok && approx(gs.perimeter, g2.perimeter, 1e-9) && approx(gs.area, g2.area, 1e-9), '平移不改变周长/面积');
  assert(vecApprox(gs.center, add(g2.center, [5, -3, 7]), 1e-9), '重心随平移同移');
  const scaled = pts.map((p) => mul(p, 2));
  const gk = varignon3DGeometry({ points: scaled });
  assert(gk.ok && approx(gk.AC, 2 * g2.AC, 1e-9) && approx(gk.perimeter, 2 * g2.perimeter, 1e-9), '缩放 2 倍：长度线性');
  assert(approx(gk.area, 4 * g2.area, 1e-9) && approx(gk.volume6, 8 * g2.volume6, 1e-9), '缩放 2 倍：面积 4 倍、体积 8 倍');
  const strPts = pts.map((p) => p.map(String));
  assert(varignon3DGeometry({ points: strPts }).ok, '数字字符串坐标接受');
}

section('五、脏输入原子拒绝');
const rejects = [
  null, [], 'x', 3,
  { points: [] }, { points: [[0, 0, 0]] }, { points: [[0, 0, 0], [2, 0, 0], [2, 2, 1]] },
  { points: [[0, 0, 0], [2, 0, 0], [2, 2, 1], [0, 2, 0], [1, 1, 1]] },
  { points: [[0, 0], [2, 0, 0], [2, 2, 1], [0, 2, 0]] },
  { points: [[0, 0, 'x'], [2, 0, 0], [2, 2, 1], [0, 2, 0]] },
  // 四点共面 → 2D，拒绝
  { points: [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]] },
  { points: [[0, 0, 0], [1, 1, 1], [2, 2, 2], [0, 2, 0]] },
  // 顶点重合 → 拒绝
  { points: [[0, 0, 0], [0, 0, 0], [2, 2, 1], [0, 2, 0]] },
  { points: [[0, 0, 0], [2, 0, 0], [2, 0, 0], [0, 2, 0]] },
];
for (const c of rejects) assert(varignon3DGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asQuad: 'yes' }, { asParallelogram: 1 }, { asDiagonals: 'no' }, { asCenterLines: 0 },
  { asVertices: 'yes' }, { asLabels: 0 }, { asReadouts: 1 },
  { colors: ['#fff'] }, { quadColor: 'red' }, { paraColor: 'nothex' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveVarignon3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveVarignon3D({}, {});
  assert(r.ok && r.items.length === 30, '默认 30 图元');
  const types = r.items.reduce((a, it) => (a[it.type] = (a[it.type] || 0) + 1, a), {});
  assert(types.line === 10 && types.point === 8 && types.label === 12, '10 线 / 8 点 / 12 标签');
  assert(r.meta.itemCount === 30 && r.meta.segmentCount === 10 && r.meta.pointCount === 8 && r.meta.labelCount === 12, 'meta 计数一致');
  assert(approx(r.meta.perimeter, 3 + 2 * Math.SQRT2) && approx(r.meta.area, Math.sqrt(4.5)), 'meta 读数 P/S');
  const off = resolveVarignon3D({ asQuad: false, asDiagonals: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 12, '关闭四边/对角线/标签/读数后剩 4 中点边+8 点');
  assert(off.items.filter((it) => it.type === 'line').length === 4 && off.items.filter((it) => it.type === 'point').length === 8, '仅剩中点平行四边形 4 边与 8 个小球');
  const center = resolveVarignon3D({ asCenterLines: true }, {});
  assert(center.ok && center.items.length === 33 && center.items.some((it) => it.id.endsWith('_co')), 'asCenterLines 增加 2 线+1 重心球');
  const custom = resolveVarignon3D({ quadColor: '#123456', paraColor: '#abcdef', vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.quadColor === '#123456' && custom.meta.paraColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度生效');
  const arr = resolveVarignon3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.quadColor === '#111111' && arr.meta.paraColor === '#222222'
    && arr.meta.diagColor === '#333333' && arr.meta.centerColor === '#444444'
    && arr.meta.vertexColor === '#555555', '6 色数组生效');
  assert(!resolveVarignon3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'vr3d_qe0' }, { id: 'vr3d_v0' }] };
  const avoid = resolveVarignon3D({ id: 'vr3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'vr3d_qe0' || it.id === 'vr3d_v0'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveVarignon3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const cmdIn = { op: 'varignon3d', points: [[0, 0, 0], [2, 0, 0], [2, 2, 1], [0, 2, 0]] };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveVarignon3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'varignon3d', id: 'vr3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'varignon3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 30 && added.length === 30, '执行器落地 30 图元');
  assert(approx(rs[0].meta.perimeter, 3 + 2 * Math.SQRT2) && approx(rs[0].meta.area, Math.sqrt(4.5)), '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'varignon3d', id: 'vr3d' }, { op: 'varignon3d', id: 'vr3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'varignon3d', id: 'vr3d' }], api2)[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'varignon3d', id: 'vr3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 30, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((x) => x.ok === false), '3D 分支拒绝 2D 命令');
  const rs6 = applyBoard3DCommands([{ op: 'varignon3d', points: [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]] }], api);
  assert(rs6.length === 1 && !rs6[0].ok && String(rs6[0].error).includes('共面'), '执行器原子拒绝共面四点（2D 隔离）');
}

section('七、协议两侧一致性与 2D 隔离');
assert(BOARD3D_VARIGNON_PROMPT_OPS.length === 1 && BOARD3D_VARIGNON_PROMPT_OPS[0] === 'varignon3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_VARIGNON_PROMPT.includes('varignon3d') && BOARD3D_VARIGNON_PROMPT.includes('中点平行四边形'), '提示词含命令与考点口径');
assert(BOARD3D_VARIGNON_PROMPT.includes('|AC×BD|/4') && BOARD3D_VARIGNON_PROMPT.includes('向量面积'), '提示词含面积公式口径');
assert(isVarignon3DIntent('画空间四边形ABCD四边中点连成平行四边形'), '空间四边中点平行四边形意图命中');
assert(isVarignon3DIntent('异面四边形四边中点构成瓦里尼翁平行四边形'), '异面四边形瓦里尼翁意图命中');
assert(isVarignon3DIntent('四点不共面取四边中点'), '四点不共面+中点意图命中');
assert(isVarignon3DIntent('varignon3d 画一下') && isVarignon3DIntent('空间四边形瓦里尼翁定理'), '英文/空间瓦里尼翁命中');
assert(!isVarignon3DIntent('画四边形 A(0,0) B(6,0) C(8,4) D(2,6)，取四边中点连成中点四边形，验证平行四边形面积一半'), '2D 瓦里尼翁(例87)不误命中');
assert(!isVarignon3DIntent('瓦里尼翁定理 中点四边形 面积一半') && !isVarignon3DIntent('画一个正方体内接正四面体'), '2D 瓦里尼翁/其他 3D 命令不误命中');
assert(!isVarignon3DIntent('x'.repeat(600) + '空间四边形瓦里尼翁'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '画空间四边形四边中点') === '3d', '后端 detect3d 命中空间四边形');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端普通 2D 语句仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '空间四边形瓦里尼翁') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '空间四边形瓦里尼翁') === '2d', '未显式 detect3d 不改 2D 默认');

section('八、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_VARIGNON_PROMPT') > np.lastIndexOf('BOARD3D_INSCRIBEDTETRA_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'varignon3d'"), '命令面板登记 varignon3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 119 ops')), '注册表注释随 82 条更新');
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
