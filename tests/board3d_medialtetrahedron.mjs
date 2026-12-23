/**
 * 四面体中点截面 / 中点八面体体积四分割（medialtetrahedron3d · D70）无头回归。
 *
 * 覆盖：常量与历史契约、medialTetrahedron3DGeometry（默认 V=1/6、四角各 V/8、
 *       中点八面体 V/2、四分割守恒、中点棱减半、缩放 k³/平移/置换、脏输入与共面拒绝）、
 *       resolveMedialTetrahedron3D（开关组合、四角开关、标注、样式、64 字符 id、state 避让、
 *       只读）、执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_medialtetrahedron.mjs
 */
import {
  BOARD3D_MEDIALTETRAHEDRON_PROMPT, BOARD3D_MEDIALTETRAHEDRON_PROMPT_OPS,
  isMedialtetrahedron3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_MEDIALTETRAHEDRON_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  MT3D_VERTEX_SIZE_MIN, MT3D_VERTEX_SIZE_MAX, MT3D_VERTEX_SIZE_DEFAULT,
  MT3D_DEGENERATE_EPS, MT3D_CHECK_EPS,
  MT3D_DEFAULT_P0, MT3D_DEFAULT_P1, MT3D_DEFAULT_P2, MT3D_DEFAULT_P3,
  MT3D_EDGE_INDEX, MT3D_MID_NAMES, MT3D_CORNER_FACES, MT3D_OPPOSITE_PAIRS, MT3D_OCTA_FACES,
  num, parseMT3Point, medialTetrahedron3DGeometry, resolveMedialTetrahedron3D,
} from '../js/board3d-medialtetrahedron.js';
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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const vecApprox = (a, b, eps = 1e-9) => Array.isArray(a) && a.length === 3 && a.every((x, i) => approx(x, b[i], eps));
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
assert(BOARD3D_ALL_CMDS.length >= 70 && BOARD3D_ALL_CMDS[69] === 'medialtetrahedron3d', 'canonical 注册表第 70 条为 medialtetrahedron3d');
assert(BOARD3D_ALL_CMDS[68] === 'cubeballs3d' && BOARD3D_ALL_CMDS[67] === 'tetrahedronortho3d', 'D68/D69 末条仍保留、仅追加');
assert(BOARD3D_MEDIALTETRAHEDRON_OPS.length === 1 && BOARD3D_MEDIALTETRAHEDRON_OPS[0] === 'medialtetrahedron3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('medialtetrahedron3d')), '新命令未并入任何历史冻结前缀');
assert(MT3D_VERTEX_SIZE_MIN === 0.01 && MT3D_VERTEX_SIZE_MAX === 1 && MT3D_VERTEX_SIZE_DEFAULT === 0.1, '小球边界与默认');
assert(MT3D_DEGENERATE_EPS === 1e-9 && MT3D_CHECK_EPS === 1e-6, '退化/守恒容差');
assert(vecApprox(MT3D_DEFAULT_P0, [0, 0, 0]) && vecApprox(MT3D_DEFAULT_P3, [0, 0, 1]), '默认直角单位四面体');
assert(MT3D_EDGE_INDEX.length === 6 && MT3D_MID_NAMES.length === 6 && MT3D_CORNER_FACES.length === 4, '6 棱/6 中点/4 角');
assert(MT3D_OPPOSITE_PAIRS.length === 3 && MT3D_OCTA_FACES.length === 8, '三对对顶点/8 八面体面');
assert(num('1.5') === 1.5 && num('abc') === null && num(NaN) === null, 'num 严格有限数');
assert(vecApprox(parseMT3Point(['1', '0', '0']), [1, 0, 0]) && parseMT3Point([1, 2]) === null, '点解析');

section('二、几何解：四角 V/8 / 中点八面体 V/2 / 四分割守恒');
const g = medialTetrahedron3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(approx(g.volume, 1 / 6), '默认体积 V=1/6');
assert(g.points.length === 4 && g.midpoints.length === 6 && g.octaEdges.length === 12, '四点/六中点/12 八面体棱');
assert(g.cornerVolumes.length === 4 && g.cornerVolumes.every((v) => approx(v, 1 / 48)), '四角四面体各 V/8=1/48');
assert(approx(g.octaVolume, 1 / 12), '中点八面体 V/2=1/12');
assert(approx(g.cornerVolumes.reduce((s, v) => s + v, 0) + g.octaVolume, g.volume), '四分割守恒 V=4·V/8+V/2');
assert(g.checks.cornerResiduals.every((r) => approx(r, 0)) && approx(g.checks.octaResidual, 0), '四角/八面体残差≈0');
assert(approx(g.checks.splitResidual, 0) && approx(g.checks.midEdgeResidual, 0), '四分割/中点棱残差≈0');
assert(approx(g.origLens[3], Math.SQRT2) && approx(g.octaLens.filter((l) => approx(l, 0.5)).length, 6), '中点棱多重集：原 6 棱减半各两次');
assert(approx(g.octaLens.filter((l) => approx(l, Math.SQRT2 / 2)).length, 6), '面对角线棱减半×6');

section('三、缩放 k³ / 平移 / 置换 / 数字字符串');
const g2 = medialTetrahedron3DGeometry({ points: [[0, 0, 0], [2, 0, 0], [0, 2, 0], [0, 0, 2]] });
assert(g2.ok && approx(g2.volume, 8 / 6) && approx(g2.octaVolume, 8 / 12), '整体缩放 k=2 ⇒ 体积 ×8');
assert(g2.cornerVolumes.every((v) => approx(v, 8 / 48)), '缩放后四角各 V/8');
const gt = medialTetrahedron3DGeometry({ points: [[10, 5, -3], [11, 5, -3], [10, 6, -3], [10, 5, -2]] });
assert(gt.ok && approx(gt.volume, 1 / 6) && approx(gt.octaVolume, 1 / 12), '整体平移体积不变');
assert(vecApprox(gt.center, [10.25, 5.25, -2.75]), '平移后中心=四顶点均值');
const gsw = medialTetrahedron3DGeometry({ p0: [0, 0, 0], p1: [0, 1, 0], p2: [1, 0, 0], p3: [0, 0, 1] });
assert(gsw.ok && approx(gsw.volume, 1 / 6), '置换两顶点体积不变');
const gstr = medialTetrahedron3DGeometry({ points: [['0', '0', '0'], ['1', '0', '0'], ['0', '1', '0'], ['0', '0', '1']] });
assert(gstr.ok && approx(gstr.volume, 1 / 6), 'points 数字字符串入参');

section('四、脏输入 / 共面原子拒绝');
assert(!medialTetrahedron3DGeometry({ points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]] }).ok, '四点共面拒绝');
assert(!medialTetrahedron3DGeometry({ points: [[0, 0, 0], [0, 0, 0], [0, 1, 0], [0, 0, 1]] }).ok, '重合顶点退化拒绝');
assert(!medialTetrahedron3DGeometry({ points: [[0, 0, 0], [1, 0, 0]] }).ok, 'points 非四点拒绝');
assert(!medialTetrahedron3DGeometry({ p0: [1, 2] }).ok, '顶点非法拒绝');
assert(!medialTetrahedron3DGeometry(null).ok && !medialTetrahedron3DGeometry([]).ok, '空入参拒绝');

section('五、图元解析：开关 / 标注 / 样式 / id');
const r0 = resolveMedialTetrahedron3D({});
assert(r0.ok, '默认图元解析成功');
assert(r0.meta.segmentCount === 18 && r0.meta.pointCount === 10 && r0.meta.labelCount === 7 && r0.meta.itemCount === 35, '默认 18 线段/10 点/7 标签/35 图元');
assert(r0.items.every((it) => it.id && it.type && Array.isArray(it.pos) && it.pos.length === 3), '每个图元 id/type/pos 合法');
assert(new Set(r0.items.map((it) => it.id)).size === r0.items.length, '图元 id 无重复');
assert(r0.meta.octaEdgeCount === 12, '中点八面体 12 棱');
assert(r0.items.some((it) => it.text.includes('V=|det|/6')) && r0.items.some((it) => it.text.includes('中点八面体 V/2')), '体积读数存在');
assert(r0.meta.volume === 0.1667 && r0.meta.octaVolume === 0.0833, 'meta 体积读数');
assert(r0.meta.splitResidual === 0 && r0.meta.midEdgeResidual === 0, 'meta 守恒残差 0');
const rCorner = resolveMedialTetrahedron3D({ asCornerTetra: true });
assert(rCorner.ok && rCorner.meta.segmentCount === 18 + 4 * 6, '四角开关：+24 线段');
const rOff = resolveMedialTetrahedron3D({ asReadouts: false, asVertices: false });
assert(rOff.ok && rOff.meta.labelCount === 0 && rOff.meta.pointCount === 6, '关读数/顶点：标签 0、仅 6 中点');
const rStyle = resolveMedialTetrahedron3D({ edgeColor: '#abc', octaColor: '#123456', midpointColor: '#777', labelColor: '#f00', opacity: 0.5, vertexSize: 0.2 });
assert(rStyle.ok && rStyle.meta.edgeColor === '#abc' && rStyle.meta.octaColor === '#123456' && rStyle.meta.opacity === 0.5 && rStyle.meta.vertexSize === 0.2, '颜色/透明度/点大小');
const state = { objects: [{ id: 'mt3d' }, { id: 'mt3d_2' }] };
const rAvoid = resolveMedialTetrahedron3D({ id: 'mt3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'mt3d' || it.id === 'mt3d_2'), 'state id 避让');
assert(JSON.stringify(state) === JSON.stringify({ objects: [{ id: 'mt3d' }, { id: 'mt3d_2' }] }), 'state 未被修改');
const longId = 't'.repeat(64);
const rLong = resolveMedialTetrahedron3D({ id: longId });
assert(rLong.ok && rLong.items.every((it) => it.id.length <= 64), '64 字符 id 合法');

section('六、命令原子拒绝');
const rejects = [
  null, [], { id: 'bad id' }, { id: 'x'.repeat(65) },
  { vertexSize: 0 }, { vertexSize: 2 }, { opacity: 'abc' },
  { edgeColor: 'red' }, { labelColor: '#zzzzzz' }, { octaColor: 123 },
  { asOriginal: 'true' }, { asReadouts: 1 }, { asCornerTetra: 0 },
  { asOriginal: false, asOctahedron: false, asCornerTetra: false },
  { points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]] },
  { points: [[0, 0, 0], [1, 0, 0]] },
];
for (const c of rejects) assert(resolveMedialTetrahedron3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'medialtetrahedron3d', id: 'mt3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'medialtetrahedron3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 35 && added.length === 35, '执行器落地 35 图元');
  assert(approx(rs[0].meta.volume, 1 / 6, 1e-3) && approx(rs[0].meta.octaVolume, 1 / 12, 1e-3), '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'medialtetrahedron3d', id: 'mt3d' }, { op: 'medialtetrahedron3d', id: 'mt3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  const rs3 = applyBoard3DCommands([{ op: 'medialtetrahedron3d', id: 'mt3d' }], api2);
  assert(rs3[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'medialtetrahedron3d', id: 'mt3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 35, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((r) => r.ok === false), '3D 分支拒绝 2D 命令');
}

section('八、协议两侧一致性与 2D 隔离');
assert(BOARD3D_MEDIALTETRAHEDRON_PROMPT_OPS.length === 1 && BOARD3D_MEDIALTETRAHEDRON_PROMPT_OPS[0] === 'medialtetrahedron3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_MEDIALTETRAHEDRON_PROMPT.includes('medialtetrahedron3d') && BOARD3D_MEDIALTETRAHEDRON_PROMPT.includes('V=4·(V/8)+V/2'), '提示词含命令与四分割口径');
assert(isMedialtetrahedron3DIntent('中点八面体') && isMedialtetrahedron3DIntent('四面体六棱中点'), '专属意图词命中');
assert(isMedialtetrahedron3DIntent('画中点四面体体积四分割'), '中点四面体/四分割意图命中');
assert(!isMedialtetrahedron3DIntent('画三角形中位线') && !isMedialtetrahedron3DIntent('画中点三角形'), '2D 中位线/中点三角形不命中');
assert(!isMedialtetrahedron3DIntent('画一个三角形'), '无关意图不命中');
assert(!isMedialtetrahedron3DIntent('x'.repeat(600) + '中点八面体'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '四面体中点截面') === '3d', '后端 detect3d 命中中点截面');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端 2D 意图仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '中点八面体') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '中点八面体') === '2d', '未显式 detect3d 不改 2D 默认');

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_MEDIALTETRAHEDRON_PROMPT') > np.lastIndexOf('BOARD3D_CUBEBALLS_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'medialtetrahedron3d'"), '命令面板登记 medialtetrahedron3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 110 ops')), '注册表注释随 77 条更新');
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
