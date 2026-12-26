/**
 * 正八面体三球切接（octaballs3d · D72）无头回归。
 *
 * 覆盖：常量与历史契约、octaballs3DGeometry（默认 R=√2a/2、ρ=a/2、r=√6a/6、
 *       R²:ρ²:r²=6:3:2、1/R²:1/ρ²:1/r²=1:2:3、1/r²=1/R²+1/ρ²、体对角线=2R、
 *       V=√2a³/3、S=2√3a²、12 棱等长、顶点/棱中点/面心到球心距离与切点垂直、
 *       对面心反向、缩放/平移、脏输入拒绝）、
 *       resolveOctaballs3D（开关组合、标注、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_octaballs.mjs
 */
import {
  BOARD3D_OCTABALLS_PROMPT, BOARD3D_OCTABALLS_PROMPT_OPS,
  isOctaballs3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_OCTABALLS_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  OB3D_LENGTH_MIN, OB3D_LENGTH_MAX, OB3D_LENGTH_DEFAULT,
  OB3D_SEGMENTS_MIN, OB3D_SEGMENTS_MAX, OB3D_SEGMENTS_DEFAULT,
  OB3D_VERTEX_SIZE_MIN, OB3D_VERTEX_SIZE_MAX, OB3D_VERTEX_SIZE_DEFAULT,
  OB3D_DEFAULT_CENTER, OB3D_BALL_COLORS, OB3D_EDGE_INDEX, OB3D_FACES,
  num, parseOB3Point, regularOctahedronVertices, octaballs3DGeometry, resolveOctaballs3D,
} from '../js/board3d-octaballs.js';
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
const dist = (a, b) => len(sub(a, b));
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 72 && BOARD3D_ALL_CMDS[71] === 'octaballs3d', 'canonical 注册表第 72 条为 octaballs3d');
assert(BOARD3D_ALL_CMDS[70] === 'tetraballs3d' && BOARD3D_ALL_CMDS[68] === 'cubeballs3d', 'D69/D71 末条仍保留、仅追加');
assert(BOARD3D_OCTABALLS_OPS.length === 1 && BOARD3D_OCTABALLS_OPS[0] === 'octaballs3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('octaballs3d')), '新命令未并入任何历史冻结前缀');
assert(OB3D_LENGTH_MIN === 0.2 && OB3D_LENGTH_MAX === 20 && OB3D_LENGTH_DEFAULT === 2, '棱长边界与默认');
assert(OB3D_SEGMENTS_MIN === 8 && OB3D_SEGMENTS_MAX === 64 && OB3D_SEGMENTS_DEFAULT === 24, '大圆分段边界与默认');
assert(OB3D_VERTEX_SIZE_MIN === 0.01 && OB3D_VERTEX_SIZE_MAX === 1 && OB3D_VERTEX_SIZE_DEFAULT === 0.08, '小球边界与默认');
assert(vecApprox(OB3D_DEFAULT_CENTER, [0, 0, 0]), '默认中心');
assert(OB3D_BALL_COLORS.length === 3 && new Set(OB3D_BALL_COLORS).size === 3, '三球配色互不相同');
assert(OB3D_EDGE_INDEX.length === 12 && OB3D_FACES.length === 8, '12 棱索引与 8 面');
assert(num('1.5') === 1.5 && num('abc') === null && num(NaN) === null, 'num 严格有限数');
assert(vecApprox(parseOB3Point(['1', '0', '0']), [1, 0, 0]) && parseOB3Point([1, 2]) === null, '点解析');
const V0 = regularOctahedronVertices(2, [0, 0, 0]);
assert(V0.length === 6 && V0.every((p) => approx(dist(p, [0, 0, 0]), Math.SQRT2, 1e-9)), '生成顶点到中心 √2');
assert(OB3D_EDGE_INDEX.every(([i, j]) => approx(dist(V0[i], V0[j]), 2, 1e-9)), '生成顶点十二棱等长 2');
assert(OB3D_FACES.every((ids) => ids.length === 3), '每面三顶点');

section('二、几何解：三球半径 / R²:ρ²:r²=6:3:2 / 倒数平方等差');
const g = octaballs3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(approx(g.a, 2, 1e-9) && g.vertices.length === 6, '棱长 a=2、6 顶点');
assert(approx(g.R, Math.SQRT2, 1e-9), '外接球 R=√2（a=2）');
assert(approx(g.rho, 1, 1e-9), '棱切球 ρ=1（a=2）');
assert(approx(g.r, Math.sqrt(6) / 3, 1e-9), '内切球 r=√6/3（a=2）');
assert(approx(g.R * g.R / g.r / g.r, 3, 1e-9) && approx(g.rho * g.rho / g.r / g.r, 1.5, 1e-9), 'R²:ρ²:r²=6:3:2');
assert(approx(g.R / g.r, Math.sqrt(3), 1e-9) && approx(g.rho / g.r, Math.sqrt(6) / 2, 1e-9) && approx(g.R / g.rho, Math.sqrt(2), 1e-9), 'R:ρ:r=√6:√3:√2');
assert(approx(1 / (g.r * g.r), 1 / (g.R * g.R) + 1 / (g.rho * g.rho), 1e-9), '1/r²=1/R²+1/ρ²');
assert(g.r < g.rho && g.rho < g.R, 'r<ρ<R 排序');
assert(approx(g.diag, 2 * Math.SQRT2, 1e-9) && approx(g.diag, 2 * g.R, 1e-9), '体对角线=2R=√2·a');
assert(approx(g.surface, 8 * Math.sqrt(3), 1e-9) && approx(g.volume, 8 * Math.sqrt(2) / 3, 1e-9), '表面积与体积 V=√2a³/3');
assert(approx(g.volume, g.surface * g.r / 3, 1e-9), 'V=S·r/3');
assert(g.edgePoints.length === 12 && g.faceCenters.length === 8, '12 棱中点、8 面心');
assert(g.vertices.every((p) => approx(dist(p, g.center), g.R, 1e-9)), '6 顶点到球心恒 R');
assert(g.edgePoints.every((p) => approx(dist(p, g.center), g.rho, 1e-9)), '12 棱中点到球心恒 ρ');
assert(g.faceCenters.every((p) => approx(dist(p, g.center), g.r, 1e-9)), '8 面心到球心恒 r');
assert(g.checks.edgeLenCheck < 1e-9 && g.checks.outerCheck < 1e-9, '十二棱等长与顶点距离残差≈0');
assert(g.checks.edgeDistCheck < 1e-9 && g.checks.edgePerpCheck < 1e-9, '棱中点距离与垂直残差≈0');
assert(g.checks.faceDistCheck < 1e-9 && g.checks.facePerpCheck < 1e-9 && g.checks.faceAntiCheck < 1e-9, '面心距离/垂直/对面反向残差≈0');
assert(g.checks.sq21Check < 1e-9 && g.checks.sq32Check < 1e-9 && g.checks.recipCheck < 1e-9, 'R²:ρ²:r² 与倒数平方残差≈0');
assert(g.checks.diagCheck < 1e-9 && g.checks.surfCheck < 1e-9 && g.checks.volCheck < 1e-9 && g.checks.surfVolCheck < 1e-9, '体对角线/表面积/体积残差≈0');

section('三、缩放 / 平移 / 数字字符串');
const g4 = octaballs3DGeometry({ a: 4 });
assert(g4.ok && approx(g4.R, 2 * Math.SQRT2, 1e-9) && approx(g4.rho, 2, 1e-9) && approx(g4.r, 2 * Math.sqrt(6) / 3, 1e-9), '棱长 4 线性缩放');
assert(approx(g4.R * g4.R / g4.r / g4.r, 3, 1e-9) && approx(1 / (g4.r * g4.r), 1 / (g4.R * g4.R) + 1 / (g4.rho * g4.rho), 1e-9), '缩放后三球链仍成立');
const gc = octaballs3DGeometry({ a: 2, center: [10, -5, 3] });
assert(gc.ok && vecApprox(gc.center, [10, -5, 3], 1e-9), '整体平移中心随 center');
assert(gc.vertices.every((p) => approx(dist(p, gc.center), gc.R, 1e-9)), '平移不改变顶点距 R');
assert(gc.faceCenters.every((p) => approx(dist(p, gc.center), gc.r, 1e-9)), '平移不改变面心距 r');
const gstr = octaballs3DGeometry({ a: '2', center: ['1', '0', '0'] });
assert(gstr.ok && approx(gstr.R, Math.SQRT2, 1e-9) && vecApprox(gstr.center, [1, 0, 0], 1e-9), 'a/center 数字字符串入参');

section('四、脏输入原子拒绝');
assert(!octaballs3DGeometry({ a: 0.1 }).ok && !octaballs3DGeometry({ a: 21 }).ok, 'a 越界拒绝');
assert(!octaballs3DGeometry({ center: [1, 2] }).ok && !octaballs3DGeometry({ center: ['x', 0, 0] }).ok, 'center 非法拒绝');
assert(!octaballs3DGeometry(null).ok && !octaballs3DGeometry([]).ok, '空入参拒绝');
assert(!octaballs3DGeometry({ a: 'abc' }).ok, 'a 非数拒绝');

section('五、图元解析：开关 / 标注 / 样式 / id');
const r0 = resolveOctaballs3D({});
assert(r0.ok, '默认图元解析成功');
assert(r0.meta.segmentCount === 231 && r0.meta.pointCount === 27 && r0.meta.labelCount === 4 && r0.meta.itemCount === 262, '默认 231 线段/27 点/4 标签/262 图元');
assert(r0.items.every((it) => it.id && it.type && Array.isArray(it.pos) && it.pos.length === 3), '每个图元 id/type/pos 合法');
assert(new Set(r0.items.map((it) => it.id)).size === r0.items.length, '图元 id 无重复');
assert(r0.meta.greatCircleCount === 9, '三球共 9 个大圆');
assert(r0.items.some((it) => it.text.includes('R=√2a/2')) && r0.items.some((it) => it.text.includes('1/r²=1/R²+1/ρ²')), 'R/ρ/r 与倒数平方读数存在');
assert(approx(r0.meta.ratio[0], Math.sqrt(6)) && approx(r0.meta.ratio[1], Math.sqrt(3)) && approx(r0.meta.ratio[2], Math.sqrt(2)), 'meta 半径比读数 [√6,√3,√2]');
assert(r0.meta.recipResidual === 0 && r0.meta.sqResidual === 0, 'meta 倒数平方与平方比残差 0');
assert(r0.meta.edgeLenCheck === 0 && r0.meta.outerCheck === 0 && r0.meta.faceDistCheck === 0, 'meta 守恒残差 0');
const rOff = resolveOctaballs3D({ asReadouts: false });
assert(rOff.ok && rOff.meta.labelCount === 0, '关闭读数：标签 0');
const rNoBalls = resolveOctaballs3D({ asBalls: false });
assert(rNoBalls.ok && rNoBalls.meta.greatCircleCount === 0 && rNoBalls.meta.segmentCount === 15, '关闭球：仅 12 棱 + 3 半径');
const rMin = resolveOctaballs3D({ segments: 8 });
assert(rMin.ok && rMin.meta.segmentCount === 12 + 9 * 8 + 3, 'segments=8 → 线段 12+72+3=87');
const rStyle = resolveOctaballs3D({ octaColor: '#abc', vertexColor: '#123456', radiusColor: '#777', labelColor: '#f00', opacity: 0.5, vertexSize: 0.2, ballColors: ['#111111', '#222222', '#333333'] });
assert(rStyle.ok && rStyle.meta.octaColor === '#abc' && rStyle.meta.vertexColor === '#123456' && rStyle.meta.opacity === 0.5 && rStyle.meta.vertexSize === 0.2, '颜色/透明度/点大小');
assert(rStyle.meta.ballColors[0] === '#111111' && rStyle.meta.ballColors[2] === '#333333', '自定义三球配色');
const rStr = resolveOctaballs3D({ a: '2', center: ['1', '0', '0'] });
assert(rStr.ok && approx(rStr.meta.R, Math.SQRT2) && vecApprox(rStr.meta.center, [1, 0, 0]), '命令层数字字符串');
const state = { objects: [{ id: 'ob3d' }, { id: 'ob3d_2' }] };
const rAvoid = resolveOctaballs3D({ id: 'ob3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'ob3d' || it.id === 'ob3d_2'), 'state id 避让');
assert(JSON.stringify(state) === JSON.stringify({ objects: [{ id: 'ob3d' }, { id: 'ob3d_2' }] }), 'state 未被修改');
const longId = 'o'.repeat(64);
const rLong = resolveOctaballs3D({ id: longId });
assert(rLong.ok && rLong.items.every((it) => it.id.length <= 64), '64 字符 id 合法');

section('六、命令原子拒绝');
const rejects = [
  null, [], { id: 'bad id' }, { id: 'x'.repeat(65) },
  { a: 0.1 }, { a: 21 }, { vertexSize: 0 }, { vertexSize: 2 },
  { segments: 4 }, { segments: 100 }, { segments: 12.5 },
  { asOcta: 'true' }, { asReadouts: 1 }, { opacity: 'abc' },
  { octaColor: 'red' }, { labelColor: '#zzzzzz' }, { vertexColor: 123 },
  { ballColors: ['#111', '#222'] }, { ballColors: '#aaa' },
  { asOcta: false, asBalls: false },
];
for (const c of rejects) assert(resolveOctaballs3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'octaballs3d', id: 'ob3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'octaballs3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 262 && added.length === 262, '执行器落地 262 图元');
  assert(approx(rs[0].meta.R, Math.SQRT2) && approx(rs[0].meta.r, Math.sqrt(6) / 3), '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'octaballs3d', id: 'ob3d' }, { op: 'octaballs3d', id: 'ob3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  const rs3 = applyBoard3DCommands([{ op: 'octaballs3d', id: 'ob3d' }], api2);
  assert(rs3[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'octaballs3d', id: 'ob3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 262, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((r) => r.ok === false), '3D 分支拒绝 2D 命令');
}

section('八、协议两侧一致性与 2D 隔离');
assert(BOARD3D_OCTABALLS_PROMPT_OPS.length === 1 && BOARD3D_OCTABALLS_PROMPT_OPS[0] === 'octaballs3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_OCTABALLS_PROMPT.includes('octaballs3d') && BOARD3D_OCTABALLS_PROMPT.includes('R:ρ:r=√6:√3:√2'), '提示词含命令与 R:ρ:r 口径');
assert(isOctaballs3DIntent('正八面体三球切接') && isOctaballs3DIntent('画正八面体外接球和内切球半径比 R:ρ:r=√6:√3:√2'), '专属意图词命中');
assert(isOctaballs3DIntent('正八面体棱切球'), '正八面体棱切球意图命中');
assert(!isOctaballs3DIntent('画正方形内切圆') && !isOctaballs3DIntent('画三角形外接圆'), '2D 内切圆/外接圆不命中');
assert(!isOctaballs3DIntent('画正方体三球切接') && !isOctaballs3DIntent('画正四面体三球切接'), '正方体/正四面体三球（D69/D71）不误命中');
assert(!isOctaballs3DIntent('画一个三角形'), '无关意图不命中');
assert(!isOctaballs3DIntent('x'.repeat(600) + '正八面体三球'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '正八面体三球切接') === '3d', '后端 detect3d 命中正八面体三球');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端 2D 意图仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '正八面体三球切接') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '正八面体三球切接') === '2d', '未显式 detect3d 不改 2D 默认');

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_OCTABALLS_PROMPT') > np.lastIndexOf('BOARD3D_TETRABALLS_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'octaballs3d'"), '命令面板登记 octaballs3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry') && !l.includes('all 71 ops')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 119 ops')), '注册表注释随 77 条更新');
}
{
  // 硬约束：旧大角 SDK 路径与 appId 仍在、未破坏
  const ed = read('js/editor.js');
  const cfg = read('js/config.js');
  const wb = read('js/workbench.js');
  assert(ed.includes('@dajiaoai/algeo-sdk') || ed.includes('algeo'), 'editor.js 大角 SDK 引用仍在');
  assert(cfg.includes('appId'), 'config.js appId 配置仍在');
  assert(wb.includes('editor.html') || wb.includes('appId'), 'workbench.js 旧 3D 路由仍在');
}

console.log(`\n通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exit(1);
