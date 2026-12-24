/**
 * 正四面体对棱垂直 / 对棱中点连线（tetrahedronortho3d · D68）无头回归。
 *
 * 覆盖：常量与历史契约、tetrahedronOrtho3DGeometry（默认正四面体三组对棱点积=0、
 *       公垂线段=a/√2、三连线互相垂直且共重心、缩放/平移/显式 points、脏输入拒绝）、
 *       resolveTetrahedronOrtho3D（开关组合、标注、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_tetrahedronortho.mjs
 */
import {
  BOARD3D_TETRAHEDRONORTHO_PROMPT, BOARD3D_TETRAHEDRONORTHO_PROMPT_OPS,
  isTetrahedronortho3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_TETRAHEDRONORTHO_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  TO3D_LENGTH_MIN, TO3D_LENGTH_MAX, TO3D_LENGTH_DEFAULT,
  TO3D_VERTEX_SIZE_MIN, TO3D_VERTEX_SIZE_MAX, TO3D_VERTEX_SIZE_DEFAULT,
  TO3D_MARK_RATIO_MIN, TO3D_MARK_RATIO_MAX, TO3D_MARK_RATIO_DEFAULT,
  TO3D_DEFAULT_CENTER, TO3D_OPPOSITE_PAIRS, TO3D_PAIR_COLORS,
  num, parseTO3Point, regularTetrahedronVertices,
  tetrahedronOrtho3DGeometry, resolveTetrahedronOrtho3D,
} from '../js/board3d-tetrahedronortho.js';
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
assert(BOARD3D_ALL_CMDS.length >= 68 && BOARD3D_ALL_CMDS[67] === 'tetrahedronortho3d', 'canonical 注册表第 68 条为 tetrahedronortho3d');
assert(BOARD3D_ALL_CMDS[66] === 'tetrahedronvolume3d' && BOARD3D_ALL_CMDS[65] === 'threeperp3d', 'D66/D67 末条仍保留、仅追加');
assert(BOARD3D_TETRAHEDRONORTHO_OPS.length === 1 && BOARD3D_TETRAHEDRONORTHO_OPS[0] === 'tetrahedronortho3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('tetrahedronortho3d')), '新命令未并入任何历史冻结前缀');
assert(TO3D_LENGTH_MIN === 0.2 && TO3D_LENGTH_MAX === 20 && TO3D_LENGTH_DEFAULT === 2, '棱长边界与默认');
assert(TO3D_VERTEX_SIZE_MIN === 0.01 && TO3D_VERTEX_SIZE_MAX === 1 && TO3D_VERTEX_SIZE_DEFAULT === 0.1, '顶点小球边界与默认');
assert(TO3D_MARK_RATIO_MIN === 0.02 && TO3D_MARK_RATIO_MAX === 0.25 && TO3D_MARK_RATIO_DEFAULT === 0.08, '直角标记边界与默认');
assert(vecApprox(TO3D_DEFAULT_CENTER, [0, 0, 0]), '默认中心');
assert(JSON.stringify(TO3D_OPPOSITE_PAIRS) === '[[0,1,2,3],[0,2,1,3],[0,3,1,2]]', '三组对棱索引');
assert(TO3D_PAIR_COLORS.length === 3 && new Set(TO3D_PAIR_COLORS).size === 3, '三组连线配色互不相同');
assert(num('1.5') === 1.5 && num('abc') === null && num(NaN) === null, 'num 严格有限数');
assert(vecApprox(parseTO3Point(['1', '0', '0']), [1, 0, 0]) && parseTO3Point([1, 2]) === null, '点解析');
const gen = regularTetrahedronVertices(2, [0, 0, 0]);
assert(gen.length === 4 && approx(dist(gen[0], gen[1]), 2, 1e-9), '生成顶点棱长精确为 2');
assert(approx(dist(gen[0], gen[2]), 2, 1e-9) && approx(dist(gen[2], gen[3]), 2, 1e-9), '生成顶点六棱等长');

section('二、几何解：默认正四面体 / 三组对棱垂直 / 公垂线段');
const g = tetrahedronOrtho3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(g.P.length === 4 && approx(g.a, 2, 1e-9), '四点解析、棱长 a=2');
assert(g.edgeLengths.length === 6 && g.edgeLengths.every((L) => approx(L, 2, 1e-9)), '六棱等长 2');
assert(g.edgeIdx.length === 6 && JSON.stringify(g.edgeIdx[5]) === '[2,3]', '六条棱索引');
assert(g.pairs.length === 3, '三组对棱');
assert(g.pairs.every((p) => approx(p.dotOpposite, 0, 1e-9)), '三组对棱点积恒为 0');
assert(g.pairs.every((p) => approx(p.length, Math.SQRT2, 1e-9)), '三条公垂线段长 = √2 = a/√2');
assert(approx(g.expectedW, 2 / Math.SQRT2, 1e-9) && approx(g.connectorLength, Math.SQRT2, 1e-9), '连线长口径 a/√2');
assert(g.pairs.every((p) => approx(p.dotW1, 0, 1e-9) && approx(p.dotW2, 0, 1e-9)), '连线同时垂直于两条对棱');
assert(g.pairs.every((p) => approx(p.midpointResidual, 0, 1e-9)), '三条连线中点共重心');
assert(vecApprox(g.G, [0, 0, 0], 1e-9), '默认重心为原点');
assert(g.mutualDots.length === 3 && g.mutualDots.every((d) => approx(d, 0, 1e-9)), '三条连线互相垂直');
assert(g.units.every((u) => approx(len(u), 1, 1e-9)), '三条连线单位方向向量');
assert(g.regularCheck === 0 && g.perpCheck === 0 && g.connPerpCheck === 0 && g.connLengthCheck === 0 && g.centroidCheck === 0 && g.mutualCheck === 0, '六项守恒残差均为 0');
assert(approx(dot(g.units[0], g.units[1]), 0, 1e-9) && approx(dot(g.units[1], g.units[2]), 0, 1e-9), '方向向量两两点积为 0');
assert(g.pairs[0].edges[0][0] === 0 && g.pairs[2].edges[1][1] === 2, '对棱分组索引正确');

section('三、缩放 / 平移 / 显式 points / 数字字符串');
const g4 = tetrahedronOrtho3DGeometry({ a: 4 });
assert(g4.ok && approx(g4.a, 4, 1e-9) && g4.pairs.every((p) => approx(p.length, 2 * Math.SQRT2, 1e-9)), '棱长 4 → 连线长 2√2（线性缩放）');
assert(g4.pairs.every((p) => approx(p.dotOpposite, 0, 1e-9)), '缩放后对棱仍垂直');
const gc = tetrahedronOrtho3DGeometry({ a: 2, center: [10, -5, 3] });
assert(gc.ok && vecApprox(gc.G, [10, -5, 3], 1e-9), '整体平移重心随 center');
assert(gc.pairs.every((p) => approx(p.dotOpposite, 0, 1e-9) && approx(p.length, Math.SQRT2, 1e-9)), '平移不改变垂直与长度');
const gpts = tetrahedronOrtho3DGeometry({ points: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]] });
assert(gpts.ok && approx(gpts.a, 2 * Math.SQRT2, 1e-9) && approx(gpts.pairs[0].length, 2, 1e-9), '显式 points：棱长 2√2、连线长 2');
const gstr = tetrahedronOrtho3DGeometry({ a: '2', center: ['1', '0', '0'] });
assert(gstr.ok && approx(gstr.a, 2, 1e-9) && vecApprox(gstr.G, [1, 0, 0], 1e-9), 'a/center 数字字符串入参');
const g31 = tetrahedronOrtho3DGeometry({ points: [['1', '1', '1'], ['1', '-1', '-1'], ['-1', '1', '-1'], ['-1', '-1', '1']] });
assert(g31.ok && approx(g31.a, 2 * Math.SQRT2, 1e-9), 'points 数字字符串入参');

section('四、脏输入原子拒绝');
assert(!tetrahedronOrtho3DGeometry({ points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 2]] }).ok, '非正四面体（六棱不等长）拒绝');
assert(!tetrahedronOrtho3DGeometry({ points: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0]] }).ok, '四点共线拒绝');
assert(!tetrahedronOrtho3DGeometry({ points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]] }).ok, '四点共面拒绝');
assert(!tetrahedronOrtho3DGeometry({ points: [[0, 0, 0], [1, 0, 0], [0, 1, 0]] }).ok, 'points 不是四点拒绝');
assert(!tetrahedronOrtho3DGeometry({ points: [[0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]] }).ok, '点维度非法拒绝');
assert(!tetrahedronOrtho3DGeometry({ points: [[0, 0, 0], ['a', 0, 0], [0, 1, 0], [0, 0, 1]] }).ok, '点含非数拒绝');
assert(!tetrahedronOrtho3DGeometry({ a: 0.1 }).ok && !tetrahedronOrtho3DGeometry({ a: 21 }).ok, 'a 越界拒绝');
assert(!tetrahedronOrtho3DGeometry({ center: [1, 2] }).ok && !tetrahedronOrtho3DGeometry({ center: ['x', 0, 0] }).ok, 'center 非法拒绝');
assert(!tetrahedronOrtho3DGeometry(null).ok && !tetrahedronOrtho3DGeometry([]).ok, '空入参拒绝');

section('五、图元解析：开关 / 标注 / 样式 / id');
const r0 = resolveTetrahedronOrtho3D({});
assert(r0.ok, '默认图元解析成功');
assert(r0.meta.segmentCount === 21 && r0.meta.pointCount === 11 && r0.meta.labelCount === 8 && r0.meta.itemCount === 40, '默认 21 线段/11 点/8 标签');
assert(r0.items.every((it) => it.id && it.type && Array.isArray(it.pos) && it.pos.length === 3), '每个图元 id/type/pos 合法');
assert(new Set(r0.items.map((it) => it.id)).size === r0.items.length, '图元 id 无重复');
assert(r0.items.some((it) => it.text.includes('d₁·d₂=')) && r0.items.some((it) => it.text.includes('a/√2')), '对棱点积与连线长读数存在');
assert(r0.items.some((it) => it.text === 'P0') && r0.items.some((it) => it.text === 'P3'), '顶点名 P0/P3 存在');
assert(r0.meta.pairs.length === 3 && r0.meta.mutualDots.length === 3, 'meta 三组对棱与三连线点积');
assert(r0.meta.regularCheck === 0 && r0.meta.perpCheck === 0 && r0.meta.connPerpCheck === 0 && r0.meta.connLengthCheck === 0 && r0.meta.centroidCheck === 0 && r0.meta.mutualCheck === 0, 'meta 六项守恒残差为 0');
assert(approx(r0.meta.a, 2) && approx(r0.meta.connectorLength, Math.SQRT2), 'meta 棱长与连线长读数');
assert(r0.meta.pairs.every((p) => approx(p.dotOpposite, 0) && approx(p.length, Math.SQRT2)), 'meta 每组对棱读数');
const rOff = resolveTetrahedronOrtho3D({ asVertexNames: false, asReadouts: false });
assert(rOff.ok && rOff.meta.labelCount === 0, '关闭全部标签');
const rNoMark = resolveTetrahedronOrtho3D({ asRightAngles: false });
assert(rNoMark.ok && rNoMark.meta.segmentCount === 9, '关闭直角标记：6 棱 + 3 连线');
const rNoConn = resolveTetrahedronOrtho3D({ asConnectors: false });
assert(rNoConn.ok && rNoConn.meta.segmentCount === 18, '关闭连线：6 棱 + 12 直角标记段');
const rNoMid = resolveTetrahedronOrtho3D({ asMidpoints: false });
assert(rNoMid.ok && rNoMid.meta.pointCount === 4, '关闭中点与重心小球：仅 4 顶点');
const rPlain = resolveTetrahedronOrtho3D({ asPairColors: false, connectorColor: '#123456' });
assert(rPlain.ok && rPlain.items.filter((it) => /_c[0-2]$/.test(it.id)).every((it) => it.color === '#123456'), 'asPairColors=false 时用 connectorColor');
const rStyle = resolveTetrahedronOrtho3D({ edgeColor: '#abc', vertexColor: '#123456', labelColor: '#f00', markColor: '#777', opacity: 0.5, vertexSize: 0.2, markRatio: 0.15 });
assert(rStyle.ok && rStyle.meta.edgeColor === '#abc' && rStyle.meta.vertexColor === '#123456' && rStyle.meta.markRatio === 0.15 && rStyle.meta.opacity === 0.5, '颜色/透明度/点大小/标记比例');
const rStr = resolveTetrahedronOrtho3D({ a: '2', center: ['1', '0', '0'] });
assert(rStr.ok && approx(rStr.meta.a, 2) && vecApprox(rStr.meta.centroid, [1, 0, 0]), '命令层数字字符串');
const state = { objects: [{ id: 'to3d' }, { id: 'to3d_2' }] };
const rAvoid = resolveTetrahedronOrtho3D({ id: 'to3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'to3d' || it.id === 'to3d_2'), 'state id 避让');
assert(JSON.stringify(state) === JSON.stringify({ objects: [{ id: 'to3d' }, { id: 'to3d_2' }] }), 'state 未被修改');
const longId = 't'.repeat(64);
const rLong = resolveTetrahedronOrtho3D({ id: longId });
assert(rLong.ok && rLong.items.every((it) => it.id.length <= 64), '64 字符 id 合法');

section('六、命令原子拒绝');
const rejects = [
  null, [], { id: 'bad id' }, { id: 'x'.repeat(65) },
  { a: 0.1 }, { a: 21 }, { vertexSize: 0 }, { vertexSize: 2 },
  { markRatio: 0.01 }, { markRatio: 0.3 },
  { asEdges: 'true' }, { asReadouts: 1 }, { opacity: 'abc' },
  { edgeColor: 'red' }, { markColor: '#zzzzzz' }, { vertexColor: 123 },
  { asEdges: false, asVertices: false, asConnectors: false },
  { points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 2]] },
];
for (const c of rejects) assert(resolveTetrahedronOrtho3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'tetrahedronortho3d', id: 'to3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'tetrahedronortho3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 40 && added.length === 40, '执行器落地 40 图元');
  assert(approx(rs[0].meta.a, 2) && approx(rs[0].meta.connectorLength, Math.SQRT2), '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'tetrahedronortho3d', id: 'to3d' }, { op: 'tetrahedronortho3d', id: 'to3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  const rs3 = applyBoard3DCommands([{ op: 'tetrahedronortho3d', id: 'to3d' }], api2);
  assert(rs3[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'tetrahedronortho3d', id: 'to3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 40, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((r) => r.ok === false), '3D 分支拒绝 2D 命令');
  const rs6 = applyBoard3DCommands([{ op: 'tetrahedronortho3d', points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 2]] }], api);
  assert(rs6[0].ok === false, '执行器内非正四面体原子拒绝');
}

section('八、协议两侧一致性与 2D 隔离');
assert(BOARD3D_TETRAHEDRONORTHO_PROMPT_OPS.length === 1 && BOARD3D_TETRAHEDRONORTHO_PROMPT_OPS[0] === 'tetrahedronortho3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_TETRAHEDRONORTHO_PROMPT.includes('tetrahedronortho3d') && BOARD3D_TETRAHEDRONORTHO_PROMPT.includes('a/√2'), '提示词含命令与公垂线段口径');
assert(isTetrahedronortho3DIntent('正四面体对棱垂直') && isTetrahedronortho3DIntent('对棱中点连线'), '专属意图词命中');
assert(isTetrahedronortho3DIntent('对棱公垂线') && isTetrahedronortho3DIntent('异面直线公垂线段'), '公垂线意图命中');
assert(!isTetrahedronortho3DIntent('四边形对边垂直') && !isTetrahedronortho3DIntent('画一个三角形'), '2D/无关意图不命中');
assert(!isTetrahedronortho3DIntent('x'.repeat(600) + '对棱垂直'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '正四面体对棱垂直') === '3d', '后端 detect3d 命中对棱垂直');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端 2D 意图仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '正四面体对棱垂直') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '正四面体对棱垂直') === '2d', '未显式 detect3d 不改 2D 默认');

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_TETRAHEDRONORTHO_PROMPT') > np.lastIndexOf('BOARD3D_TETRAHEDRONVOLUME_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'tetrahedronortho3d'"), '命令面板登记 tetrahedronortho3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 114 ops')), '注册表注释随 77 条更新');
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
