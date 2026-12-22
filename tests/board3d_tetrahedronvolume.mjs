/**
 * 任意四面体体积 / 标量三重积（tetrahedronvolume3d · D67）无头回归。
 *
 * 覆盖：常量与历史契约、tetrahedronVolume3DGeometry（默认单位四面体 V=1/6、
 *       混合积双算、置换变号、四面 Sᵢhᵢ=3V、平移/缩放 k³、数字字符串、脏输入拒绝）、
 *       resolveTetrahedronVolume3D（开关组合、标注、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_tetrahedronvolume.mjs
 */
import {
  BOARD3D_TETRAHEDRONVOLUME_PROMPT, BOARD3D_TETRAHEDRONVOLUME_PROMPT_OPS,
  isTetrahedronvolume3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_TETRAHEDRONVOLUME_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  TV3D_VERTEX_SIZE_MIN, TV3D_VERTEX_SIZE_MAX, TV3D_VERTEX_SIZE_DEFAULT,
  TV3D_DEFAULT_P0, TV3D_DEFAULT_P1, TV3D_DEFAULT_P2, TV3D_DEFAULT_P3,
  num, parseTVPoint, tetrahedronVolume3DGeometry, resolveTetrahedronVolume3D,
} from '../js/board3d-tetrahedronvolume.js';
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
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 67 && BOARD3D_ALL_CMDS[66] === 'tetrahedronvolume3d', 'canonical 注册表第 67 条为 tetrahedronvolume3d');
assert(BOARD3D_ALL_CMDS[65] === 'threeperp3d' && BOARD3D_ALL_CMDS[64] === 'deguatetrahedron3d', 'D65/D66 末条仍保留、仅追加');
assert(BOARD3D_TETRAHEDRONVOLUME_OPS.length === 1 && BOARD3D_TETRAHEDRONVOLUME_OPS[0] === 'tetrahedronvolume3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('tetrahedronvolume3d')), '新命令未并入任何历史冻结前缀');
assert(TV3D_VERTEX_SIZE_MIN === 0.01 && TV3D_VERTEX_SIZE_MAX === 1 && TV3D_VERTEX_SIZE_DEFAULT === 0.1, '顶点小球边界与默认');
assert(vecApprox(TV3D_DEFAULT_P0, [0, 0, 0]) && vecApprox(TV3D_DEFAULT_P1, [1, 0, 0]), '默认 P0/P1');
assert(vecApprox(TV3D_DEFAULT_P2, [0, 1, 0]) && vecApprox(TV3D_DEFAULT_P3, [0, 0, 1]), '默认 P2/P3');
assert(num('1.5') === 1.5 && num('abc') === null && num(NaN) === null, 'num 严格有限数');
assert(vecApprox(parseTVPoint(['1', '0', '0']), [1, 0, 0]) && parseTVPoint([1, 2]) === null, '点解析');

section('二、几何解：默认单位四面体 / 混合积双算 / 置换 / 面高守恒');
const g = tetrahedronVolume3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(g.P.length === 4 && JSON.stringify(g.P[0]) === '[0,0,0]', '四点解析');
assert(approx(g.det, 1, 1e-9) && approx(g.volume, 1 / 6, 1e-9), '混合积=1、体积=1/6');
assert(approx(g.parallelotope, 1, 1e-9) && approx(g.parallelotope, 6 * g.volume, 1e-9), '平行六面体体积=|det|=6V');
assert(g.detCheck === 0 && g.permutationCheck === 0 && g.areaHeightCheck === 0, '双算/置换/面高三项残差为 0');
assert(g.det === g.detExpand, '混合积叉积点积 = 行列式展开式');
assert(approx(g.detSwap, -g.det, 1e-9), '交换 u↔v 后 det 反号');
assert(g.faces.length === 4 && g.faces.every((f) => approx(f.area * f.height, 3 * g.volume, 1e-6)), '每个面 Sᵢ·hᵢ=3V');
assert(g.faces.every((f) => approx(dot(f.normal, f.normal), 1, 1e-9)), '面法向为单位向量');
assert(approx(g.faces[0].area, Math.sqrt(3) / 2, 1e-6) && approx(g.faces[1].area, 0.5, 1e-6), '斜面√3/2、直角面 1/2');

section('三、平移 / 缩放 k³ / 数字字符串 / 已知体积');
const g2 = tetrahedronVolume3DGeometry({ points: [[2, 0, 0], [0, 2, 0], [0, 0, 2], [0, 0, 0]] });
assert(g2.ok && approx(g2.volume, 8 / 6, 1e-9) && Math.abs(g2.det) === 8, '坐标×2 体积×8（k³）');
const gt = tetrahedronVolume3DGeometry({ points: [[10, -5, 2], [11, -5, 2], [10, -4, 2], [10, -5, 3]] });
assert(gt.ok && approx(gt.volume, 1 / 6, 1e-8), '整体平移不改变体积');
const gk = tetrahedronVolume3DGeometry({ points: [[0, 0, 0], [2, 0, 0], [0, 3, 0], [0, 0, 4]] });
assert(gk.ok && approx(gk.volume, 4, 1e-9) && approx(gk.det, 24, 1e-9), '三点轴 (2,3,4) 体积=24/6=4');
const gstr = tetrahedronVolume3DGeometry({ p0: ['0', '0', '0'], p1: ['1', '0', '0'], p2: ['0', '1', '0'], p3: ['0', '0', '1'] });
assert(gstr.ok && approx(gstr.volume, 1 / 6, 1e-9), '数字字符串入参');
const gneg = tetrahedronVolume3DGeometry({ points: [[0, 0, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1]] });
assert(gneg.ok && gneg.det === -1 && approx(gneg.volume, 1 / 6, 1e-9), '交换两点 det 变号、体积不变（有向体积）');
assert(approx(gneg.signedVolume, -1 / 6, 1e-9), '有向体积为负');

section('四、脏输入原子拒绝');
assert(!tetrahedronVolume3DGeometry({ points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]] }).ok, '四点共面拒绝');
assert(!tetrahedronVolume3DGeometry({ points: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0]] }).ok, '四点共线拒绝');
assert(!tetrahedronVolume3DGeometry({ p0: [0, 0] }).ok, '点维度非法拒绝');
assert(!tetrahedronVolume3DGeometry({ p1: ['a', 'b', 'c'] }).ok, '点含非数拒绝');
assert(!tetrahedronVolume3DGeometry({ points: [[0, 0, 0], [1, 0, 0], [0, 1, 0]] }).ok, 'points 不是四点拒绝');
assert(!tetrahedronVolume3DGeometry(null).ok && !tetrahedronVolume3DGeometry([]).ok, '空入参拒绝');

section('五、图元解析：开关 / 标注 / 样式 / id');
const r0 = resolveTetrahedronVolume3D({});
assert(r0.ok, '默认图元解析成功');
assert(approx(r0.meta.volume, 1 / 6) && r0.meta.det === 1 && r0.meta.parallelotope === 1, 'meta 体积/混合积/平行六面体读数');
assert(r0.meta.segmentCount === 6 && r0.meta.pointCount === 4 && r0.meta.labelCount === 6 && r0.meta.itemCount === 16, '默认 6 棱/4 点/6 标签');
assert(r0.items.every((it) => it.id && it.type && Array.isArray(it.pos) && it.pos.length === 3), '每个图元 id/type/pos 合法');
assert(r0.items.some((it) => it.text.includes('V=')) && r0.items.some((it) => it.text.includes('[u,v,w]=')), '体积与混合积标签存在');
assert(r0.items.some((it) => it.text === 'P0') && r0.items.some((it) => it.text === 'P3'), '顶点名标签 P0/P3 存在');
assert(r0.meta.detCheck === 0 && r0.meta.permutationCheck === 0 && r0.meta.areaHeightCheck === 0, 'meta 三项守恒残差为 0');
assert(r0.meta.faces.length === 4 && r0.meta.faces.every((f) => f.area > 0 && f.height > 0), 'meta 四面面积/高');
const rAreas = resolveTetrahedronVolume3D({ asAreas: true });
assert(rAreas.ok && rAreas.meta.labelCount === 10 && rAreas.items.some((it) => it.text.includes('S0=')), 'asAreas 追加四面面积读数');
const rOff = resolveTetrahedronVolume3D({ asVertexNames: false, asVolume: false, asDet: false });
assert(rOff.ok && rOff.meta.labelCount === 0 && rOff.meta.segmentCount === 6 && rOff.meta.pointCount === 4, '关闭全部读数标签');
const rEdge = resolveTetrahedronVolume3D({ asVertices: false });
assert(rEdge.ok && rEdge.meta.segmentCount === 6 && rEdge.meta.pointCount === 0, '只开棱、关顶点');
const rStyle = resolveTetrahedronVolume3D({ edgeColor: '#abc', vertexColor: '#123456', labelColor: '#f00', opacity: 0.5, vertexSize: 0.2 });
assert(rStyle.ok && rStyle.meta.edgeColor === '#abc' && rStyle.meta.vertexColor === '#123456' && rStyle.meta.opacity === 0.5 && rStyle.meta.vertexSize === 0.2, '颜色/透明度/点大小');
const rStr = resolveTetrahedronVolume3D({ p1: ['2', '0', '0'], p2: ['0', '2', '0'], p3: ['0', '0', '2'] });
assert(rStr.ok && approx(rStr.meta.volume, 8 / 6), '命令层数字字符串');
const state = { objects: [{ id: 'tv3d' }, { id: 'tv3d_2' }] };
const rAvoid = resolveTetrahedronVolume3D({ id: 'tv3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'tv3d' || it.id === 'tv3d_2'), 'state id 避让');
assert(JSON.stringify(state) === JSON.stringify({ objects: [{ id: 'tv3d' }, { id: 'tv3d_2' }] }), 'state 未被修改');
const longId = 't'.repeat(64);
const rLong = resolveTetrahedronVolume3D({ id: longId });
assert(rLong.ok && rLong.items.every((it) => it.id.length <= 64), '64 字符 id 合法');

section('六、命令原子拒绝');
const rejects = [
  null, [], { id: 'bad id' }, { id: 'x'.repeat(65) },
  { points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]] },
  { vertexSize: 0 }, { vertexSize: 2 },
  { asEdges: 'true' }, { asDet: 1 }, { opacity: 'abc' },
  { edgeColor: 'red' }, { labelColor: 123 }, { vertexColor: '#zzzzzz' },
  { asEdges: false, asVertices: false },
];
for (const c of rejects) assert(resolveTetrahedronVolume3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'tetrahedronvolume3d', id: 'tv3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'tetrahedronvolume3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 16 && added.length === 16, '执行器落地 16 图元');
  assert(approx(rs[0].meta.volume, 1 / 6) && rs[0].meta.detCheck === 0, '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'tetrahedronvolume3d', id: 'tv3d' }, { op: 'tetrahedronvolume3d', id: 'tv3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  const rs3 = applyBoard3DCommands([{ op: 'tetrahedronvolume3d', id: 'tv3d' }], api2);
  assert(rs3[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'tetrahedronvolume3d', id: 'tv3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 16, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((r) => r.ok === false), '3D 分支拒绝 2D 命令');
  const rs6 = applyBoard3DCommands([{ op: 'tetrahedronvolume3d', points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]] }], api);
  assert(rs6[0].ok === false, '执行器内共面原子拒绝');
}

section('八、协议两侧一致性与 2D 隔离');
assert(BOARD3D_TETRAHEDRONVOLUME_PROMPT_OPS.length === 1 && BOARD3D_TETRAHEDRONVOLUME_PROMPT_OPS[0] === 'tetrahedronvolume3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_TETRAHEDRONVOLUME_PROMPT.includes('tetrahedronvolume3d') && BOARD3D_TETRAHEDRONVOLUME_PROMPT.includes('V=|det|/6'), '提示词含命令与体积口径');
assert(isTetrahedronvolume3DIntent('画四面体体积') && isTetrahedronvolume3DIntent('混合积') && isTetrahedronvolume3DIntent('标量三重积'), '专属意图词命中');
assert(isTetrahedronvolume3DIntent('空间四点体积') && isTetrahedronvolume3DIntent('平行六面体体积'), '空间四点/平行六面体意图命中');
assert(!isTetrahedronvolume3DIntent('画一个三角形') && !isTetrahedronvolume3DIntent('行列式求面积'), '2D/无关意图不命中');
assert(!isTetrahedronvolume3DIntent('x'.repeat(600) + '四面体体积'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '求四面体体积') === '3d', '后端 detect3d 命中四面体体积');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端 2D 意图仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '求四面体体积') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '求四面体体积') === '2d', '未显式 detect3d 不改 2D 默认');

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_TETRAHEDRONVOLUME_PROMPT') > np.lastIndexOf('BOARD3D_THREEPERP_PROMPT'), '新段追加在既有段之后');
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
  assert(join.includes("n:'tetrahedronvolume3d'"), '命令面板登记 tetrahedronvolume3d');
  assert(join.includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 103 ops')), '注册表注释随 77 条更新');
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
