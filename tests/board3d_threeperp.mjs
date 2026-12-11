/**
 * 三垂线定理（threeperp3d · D66）无头回归。
 *
 * 覆盖：常量与历史契约、threeperp3DGeometry（默认 3-4-5、正定理/逆定理/general、
 *       恒等式 d·PA=d·OA、勾股、旋转/平移/缩放、数字字符串、旋转平面、脏输入拒绝）、
 *       resolveThreeperp3D（开关组合、标注、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_threeperp.mjs
 */
import {
  BOARD3D_THREEPERP_PROMPT, BOARD3D_THREEPERP_PROMPT_OPS,
  isThreeperp3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_THREEPERP_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  TP3D_PLANE_MIN, TP3D_PLANE_MAX, TP3D_PLANE_DEFAULT,
  TP3D_MARK_MIN, TP3D_MARK_MAX, TP3D_MARK_DEFAULT,
  TP3D_VERTEX_SIZE_DEFAULT, TP3D_DEFAULT_PLANE_POINT, TP3D_DEFAULT_NORMAL,
  TP3D_DEFAULT_APEX, TP3D_DEFAULT_FOOT, TP3D_DEFAULT_LINE_DIR,
  num, parseTPPoint, parseTPDir,
  threeperp3DGeometry, resolveThreeperp3D,
} from '../js/board3d-threeperp.js';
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
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = (a) => Math.sqrt(dot(a, a));
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 66 && BOARD3D_ALL_CMDS[65] === 'threeperp3d', 'canonical 注册表第 66 条为 threeperp3d');
assert(BOARD3D_ALL_CMDS[64] === 'deguatetrahedron3d', 'D65 末条仍保留、仅追加');
assert(BOARD3D_THREEPERP_OPS.length === 1 && BOARD3D_THREEPERP_OPS[0] === 'threeperp3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('threeperp3d')), '新命令未并入任何历史冻结前缀');
assert(TP3D_PLANE_MIN === 1 && TP3D_PLANE_MAX === 20 && TP3D_PLANE_DEFAULT === 4, '平面示意边界');
assert(TP3D_MARK_MIN === 0.02 && TP3D_MARK_MAX === 0.4 && TP3D_MARK_DEFAULT === 0.12, '直角标记边界');
assert(TP3D_VERTEX_SIZE_DEFAULT === 0.1, '小球默认');
assert(vecApprox(TP3D_DEFAULT_PLANE_POINT, [0, 0, 0]) && vecApprox(TP3D_DEFAULT_NORMAL, [0, 0, 1]), '默认平面点与法向');
assert(vecApprox(TP3D_DEFAULT_APEX, [0, 0, 4]) && vecApprox(TP3D_DEFAULT_FOOT, [3, 0, 0]) && vecApprox(TP3D_DEFAULT_LINE_DIR, [0, 1, 0]), '默认斜线端点/斜足/直线方向');
assert(num('1.5') === 1.5 && num('abc') === null && num(NaN) === null, 'num 严格有限数');
assert(vecApprox(parseTPPoint(['1', '0', '0']), [1, 0, 0]) && parseTPPoint([1, 2]) === null, '点解析');
assert(vecApprox(parseTPDir([0, 2, 0]), [0, 1, 0]) && parseTPDir([0, 0, 0]) === null && parseTPDir([1, 2]) === null, '方向解析与单位化、零向量拒绝');

section('二、几何解：默认 3-4-5 / 三垂线恒等式 / 正定理');
const g = threeperp3DGeometry();
assert(g.ok, '默认几何解成功');
assert(vecApprox(g.O, [0, 0, 0]) && vecApprox(g.A, [3, 0, 0]) && vecApprox(g.P, [0, 0, 4]), '垂足/斜足/端点坐标');
assert(g.h === 4 && g.oaLen === 3 && g.slantLen === 5, 'h=4、射影 OA=3、斜线 PA=5（3-4-5）');
assert(g.dotOA === 0 && g.dotPA === 0 && g.projPerp && g.slantPerp, '射影⊥且斜线⊥（正定理成立）');
assert(g.identityCheck === 0 && g.dPlanarity === 0 && g.pythCheck === 0, '恒等式/平面内/勾股三项残差为 0');
assert(approx(g.inclination * 180 / Math.PI, 53.1301, 1e-3), '斜线倾角 arctan(4/3)≈53.13°');
assert(Math.abs(dot(g.d, g.n)) < 1e-9, 'd 恒在平面内');
assert(vecApprox(g.d, [0, 1, 0]), '默认 d 自动取垂直射影的方向');
assert(vecApprox(sub(g.P, g.O), mul3(g.n, g.h)) || approx(len(sub(g.P, g.O)), 4), 'PO 沿法向且长度为高');

section('三、逆定理 / general 恒等式 / 旋转平移缩放');
const gc = threeperp3DGeometry({ mode: 'converse' });
assert(gc.ok && gc.projPerp && gc.slantPerp && gc.dotOA === 0 && gc.dotPA === 0, '逆定理：斜线⊥⇒射影⊥成立');
const gg = threeperp3DGeometry({ mode: 'general', lineDir: [0, 1, 0] });
assert(gg.ok && gg.projPerp && gg.slantPerp, 'general 给定垂直方向仍垂直');
const gn = threeperp3DGeometry({ mode: 'general', lineDir: [1, 1, 0] });
assert(gn.ok && !gn.projPerp && !gn.slantPerp && gn.dotOA === gn.dotPA && gn.identityCheck === 0, 'general 不垂直时 dotOA=dotPA 恒等式仍成立（正逆定理本质）');
const gp = threeperp3DGeometry({ planePoint: [10, -5, 2], apex: [10, -5, 6], obliqueFoot: [13, -5, 2] });
assert(gp.ok && gp.h === 4 && gp.oaLen === 3 && gp.slantLen === 5, '整体平移不改变度量');
const gs = threeperp3DGeometry({ apex: [0, 0, 8], obliqueFoot: [6, 0, 0] });
assert(gs.ok && gs.h === 8 && gs.oaLen === 6 && gs.slantLen === 10, 'h=8/OA=6 → PA=10');
const grot = threeperp3DGeometry({ normal: [1, 1, 0], planePoint: [0, 0, 0], apex: [2, 2, 3], obliqueFoot: [3, -3, 3] });
assert(grot.ok && grot.dotOA === 0 && grot.dotPA === 0 && grot.identityCheck === 0, '旋转平面（法向 [1,1,0]）恒等式仍成立');
const gstr = threeperp3DGeometry({ apex: ['0', '0', '4'], obliqueFoot: ['3', '0', '0'], normal: ['0', '0', '1'] });
assert(gstr.ok && gstr.slantLen === 5, '数字字符串入参');

section('四、脏输入原子拒绝');
assert(!threeperp3DGeometry({ normal: [0, 0, 0] }).ok, '法向零向量拒绝');
assert(!threeperp3DGeometry({ apex: null }).ok && !threeperp3DGeometry({ obliqueFoot: [3, 0] }).ok, '端点/斜足非法拒绝');
assert(!threeperp3DGeometry({ apex: [3, 0, 0] }).ok, 'apex 落在平面上拒绝');
assert(!threeperp3DGeometry({ obliqueFoot: [3, 0, 1] }).ok, '斜足不在平面内拒绝');
assert(!threeperp3DGeometry({ apex: [0, 0, 4], obliqueFoot: [0, 0, 0] }).ok, '垂足与斜足重合拒绝');
assert(!threeperp3DGeometry({ mode: 'bad' }).ok, 'mode 非法拒绝');
assert(!threeperp3DGeometry({ mode: 'general', lineDir: [0, 0, 1] }).ok, 'lineDir∥法向（非平面内直线）拒绝');
assert(!threeperp3DGeometry({ mode: 'general', lineDir: [0, 0, 0] }).ok, 'lineDir 零向量拒绝');
assert(!threeperp3DGeometry(null).ok && !threeperp3DGeometry([]).ok, '空入参拒绝');

section('五、图元解析：开关 / 标注 / 样式 / id');
const r0 = resolveThreeperp3D({});
assert(r0.ok, '默认图元解析成功');
assert(r0.meta.slant.length === 5 && r0.meta.projection.length === 3 && r0.meta.perpendicular.height === 4, 'meta 三长度读数');
assert(r0.meta.dotOA === 0 && r0.meta.dotPA === 0 && r0.meta.identityCheck === 0 && r0.meta.pythCheck === 0, 'meta 三项守恒残差为 0');
assert(r0.meta.projPerp && r0.meta.slantPerp && approx(r0.meta.inclinationDeg, 53.1301, 1e-3), 'meta 垂直标志与倾角');
assert(r0.meta.segmentCount === 14 && r0.meta.pointCount === 3 && r0.meta.labelCount === 6 && r0.meta.itemCount === 23, '默认 14 线/3 点/6 标签');
assert(r0.items.every((it) => it.id && it.type && Array.isArray(it.pos) && it.pos.length === 3), '每个图元 id/type/pos 合法');
assert(r0.items.some((it) => it.text.includes('d·PA')) && r0.items.some((it) => it.text.includes('射影⊥ ⇒ 斜线⊥')), '恒等式与定理结论标签存在');
const rMin = resolveThreeperp3D({
  id: 'only', asPlane: false, asPerp: false, asProjection: false, asSlant: false, asLine: false,
});
assert(!rMin.ok, '五几何开关全关拒绝');
const rEdge = resolveThreeperp3D({ asPlane: false, asRightMarks: false, asPoints: false, labelLengths: false, labelAngle: false, labelIdentity: false, labelConclusion: false });
assert(rEdge.ok && rEdge.meta.segmentCount === 4 && rEdge.meta.itemCount === 4, '只开垂线/射影/斜线/直线');
const rLbl = resolveThreeperp3D({ mode: 'converse', labelLengths: true, labelAngle: true, labelIdentity: true, labelConclusion: true });
assert(rLbl.ok && rLbl.meta.labelCount === 6 && rLbl.items.some((it) => it.text.includes('逆定理')), '逆定理结论标签');
const rStyle = resolveThreeperp3D({ planeColor: '#abc', perpColor: '#123456', slantColor: '#f00', lineColor: '#0f0', markColor: '#00f', pointColor: '#111', labelColor: '#222', opacity: 0.5, planeSize: 6, markRatio: 0.2, vertexSize: 0.2 });
assert(rStyle.ok && rStyle.meta.planeColor === '#abc' && rStyle.meta.perpColor === '#123456' && rStyle.meta.opacity === 0.5 && rStyle.meta.planeSize === 6, '颜色/透明度/平面尺寸');
const rStr = resolveThreeperp3D({ apex: ['0', '0', '4'], obliqueFoot: ['3', '0', '0'], planeSize: '4' });
assert(rStr.ok && rStr.meta.slant.length === 5, '命令层数字字符串');
const state = { objects: [{ id: 'tp3d' }, { id: 'tp3d_2' }] };
const rAvoid = resolveThreeperp3D({ id: 'tp3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'tp3d' || it.id === 'tp3d_2'), 'state id 避让');
assert(JSON.stringify(state) === JSON.stringify({ objects: [{ id: 'tp3d' }, { id: 'tp3d_2' }] }), 'state 未被修改');
const longId = 't'.repeat(64);
const rLong = resolveThreeperp3D({ id: longId });
assert(rLong.ok && rLong.items.every((it) => it.id.length <= 64), '64 字符 id 合法');

section('六、命令原子拒绝');
const rejects = [
  null, [], { id: 'bad id' }, { id: 'x'.repeat(65) },
  { normal: [0, 0, 0] }, { apex: [3, 0, 0] }, { obliqueFoot: [3, 0, 1] },
  { mode: 'bad' }, { mode: 'general', lineDir: [0, 0, 1] },
  { planeSize: 0 }, { planeSize: 21 }, { markRatio: 0.01 }, { markRatio: 0.5 },
  { vertexSize: 0 }, { vertexSize: 2 },
  { asPlane: 'true' }, { labelLengths: 1 }, { opacity: 'abc' },
  { planeColor: 'red' }, { slantColor: 123 }, { labelColor: '#zzzzzz' },
  { asPlane: false, asPerp: false, asProjection: false, asSlant: false, asLine: false },
];
for (const c of rejects) assert(resolveThreeperp3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'threeperp3d', id: 'tp3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'threeperp3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 23 && added.length === 23, '执行器落地 23 图元');
  assert(rs[0].meta.slant.length === 5 && rs[0].meta.identityCheck === 0, '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'threeperp3d', id: 'tp3d' }, { op: 'threeperp3d', id: 'tp3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  const rs3 = applyBoard3DCommands([{ op: 'threeperp3d', id: 'tp3d' }], api2);
  assert(rs3[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'threeperp3d', id: 'tp3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 23, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((r) => r.ok === false), '3D 分支拒绝 2D 命令');
  const rs6 = applyBoard3DCommands([{ op: 'threeperp3d', apex: [0, 0, 0] }], api);
  assert(rs6[0].ok === false, '执行器内非法几何原子拒绝');
}

section('八、协议两侧一致性与 2D 隔离');
assert(BOARD3D_THREEPERP_PROMPT_OPS.length === 1 && BOARD3D_THREEPERP_PROMPT_OPS[0] === 'threeperp3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_THREEPERP_PROMPT.includes('threeperp3d') && BOARD3D_THREEPERP_PROMPT.includes('d·(A−P)=d·(A−O)'), '提示词含命令与恒等式口径');
assert(isThreeperp3DIntent('画三垂线定理') && isThreeperp3DIntent('斜线与射影垂直'), '专属意图词命中');
assert(!isThreeperp3DIntent('画一个三角形') && !isThreeperp3DIntent('过一点画垂线'), '2D/无关意图不命中');
assert(!isThreeperp3DIntent('x'.repeat(600) + '三垂线'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '画三垂线定理') === '3d', '后端 detect3d 命中三垂线');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端 2D 意图仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '画三垂线定理') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '画三垂线定理') === '2d', '未显式 detect3d 不改 2D 默认');

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_THREEPERP_PROMPT') > np.lastIndexOf('BOARD3D_DEGUATETRAHEDRON_PROMPT'), '新段追加在既有段之后');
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
  assert(join.includes("n:'threeperp3d'"), '命令面板含新命令');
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
  assert(list.includes('D65') && list.includes('deguatetrahedron3d'), '回归清单已登记 D65');
  assert(list.includes('D66') && list.includes('threeperp3d'), '回归清单已登记 D66');
}

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
