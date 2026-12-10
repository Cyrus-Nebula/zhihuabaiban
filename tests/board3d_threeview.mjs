/**
 * 立体画板 threeview3d（空间几何体三视图正交投影，D63）无头回归。
 *
 * 覆盖：常量契约 / 点解析 / 顶点集与边集解析 / 投影守恒（长对正/高平齐/宽相等/落面）/
 *   默认正方体三视图 / 自定义三棱锥 / resolve 全参数与原子拒绝 /
 *   executor 集成 / 协议两侧一致性与 2D 隔离 / 协作铁律静态复核。
 */
import {
  BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
  BOARD3D_THREEVIEW_OPS, applyBoard3DCommands,
} from '../js/board3d-executor.js';
import {
  TV3D_VERTEX_MIN, TV3D_VERTEX_MAX, TV3D_EDGES_MAX,
  TV3D_VIEWGAP_MIN, TV3D_VIEWGAP_MAX, TV3D_VIEWGAP_DEFAULT,
  TV3D_VERTEX_SIZE_MIN, TV3D_VERTEX_SIZE_MAX, TV3D_VERTEX_SIZE_DEFAULT,
  TV3D_MAX_SEGMENTS, TV3D_COORD_EPS, TV3D_DEFAULT_POINTS, TV3D_DEFAULT_EDGES,
  num, parseThreeviewPoint, parseThreeviewPoints, parseThreeviewEdges, ringEdges,
  threeviewProject, viewCentroid, resolveThreeview3D,
} from '../js/board3d-threeview.js';
import {
  BOARD3D_THREEVIEW_PROMPT, BOARD3D_THREEVIEW_PROMPT_OPS, isThreeview3DIntent,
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

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条不变');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 63 && BOARD3D_ALL_CMDS[62] === 'threeview3d', 'canonical 注册表第 63 条为 threeview3d');
assert(BOARD3D_THREEVIEW_OPS.length === 1 && BOARD3D_THREEVIEW_OPS[0] === 'threeview3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('threeview3d')), '新命令未并入任何历史冻结前缀');
assert(TV3D_VERTEX_MIN === 3 && TV3D_VERTEX_MAX === 64 && TV3D_EDGES_MAX === 256, '顶点/棱边界');
assert(TV3D_VIEWGAP_MIN === 0 && TV3D_VIEWGAP_MAX === 10000 && TV3D_VIEWGAP_DEFAULT === 6, 'viewGap 边界与默认');
assert(TV3D_VERTEX_SIZE_MIN === 0.01 && TV3D_VERTEX_SIZE_MAX === 1 && TV3D_VERTEX_SIZE_DEFAULT === 0.1, '小球边界与默认');
assert(TV3D_MAX_SEGMENTS === 4096 && TV3D_COORD_EPS === 1e-7, '线段上限与守恒容差');
assert(TV3D_DEFAULT_POINTS.length === 8 && TV3D_DEFAULT_EDGES.length === 12, '默认正方体 8 顶点 12 棱');
assert(TV3D_DEFAULT_EDGES.every(([i, j]) => i >= 0 && j >= 0 && i < 8 && j < 8 && i !== j), '默认棱索引合法');

section('二、纯函数：num / 点解析 / 顶点集与边集解析');
assert(num(1.5) === 1.5 && num('2.5') === 2.5 && num('') === null && num(null) === null && num(NaN) === null && num(Infinity) === null, 'num 严格有限数');
assert(vecApprox(parseThreeviewPoint([1, '2', 3]), [1, 2, 3]) && parseThreeviewPoint([1, 2]) === null && parseThreeviewPoint(['x', 2, 3]) === null, 'parseThreeviewPoint 点解析');
{
  const pts = parseThreeviewPoints(undefined);
  assert(pts.length === 8 && vecApprox(pts[0], [-1, -1, -1]) && vecApprox(pts[6], [1, 1, 1]) && vecApprox(pts[7], [-1, 1, 1]), '省略顶点集用默认正方体');
  assert(parseThreeviewPoints([[0, 0, 0], [1, 0, 0]]) === null, '少于 3 顶点拒绝');
  assert(parseThreeviewPoints([[0, 0, 0], [1, 0, 0], [0, 1, 0], ['x', 1, 1]]) === null, '顶点含非法坐标拒绝');
}
{
  const e1 = parseThreeviewEdges(undefined, 8, true);
  assert(e1.length === 12, '省略棱 + 默认正方体 → 12 棱');
  const e2 = parseThreeviewEdges(undefined, 4, false);
  assert(e2.length === 4 && e2.every(([i, j]) => i >= 0 && j >= 0 && i < 4 && j < 4), '省略棱 + 自定义 4 点 → 闭合环 4 边');
  const e3 = ringEdges(5);
  assert(e3.length === 5 && e3[4][0] === 4 && e3[4][1] === 0, 'ringEdges 末边闭合到首点');
  assert(parseThreeviewEdges([[0, 1], [1, 2]], 3, false).length === 2, '显式棱解析');
  assert(parseThreeviewEdges([[0, 3]], 3, false) === null, '棱索引越界拒绝');
  assert(parseThreeviewEdges([[2, 2]], 3, false) === null, '棱自环拒绝');
  assert(parseThreeviewEdges([[0, 1.5]], 3, false) === null, '棱非整数索引拒绝');
  assert(parseThreeviewEdges([[0, 1, 2]], 3, false) === null, '棱非索引对拒绝');
}

section('三、threeviewProject 投影守恒');
{
  const pts = parseThreeviewPoints(undefined);
  const edges = parseThreeviewEdges(undefined, 8, true);
  const gap = 6;
  const p = threeviewProject(pts, edges, gap);
  assert(p !== null && p.front.length === 8 && p.top.length === 8 && p.left.length === 8, '默认正方体三视图各 8 投影点');
  assert(p.checkLen === 0 && p.checkHeight === 0 && p.checkWidth === 0 && p.checkPlane === 0, '长对正/高平齐/宽相等/落面守恒全部为 0');
  for (let i = 0; i < pts.length; i++) {
    assert(vecApprox(p.front[i], [pts[i][0], -gap, pts[i][2]], 1e-9), `front[${i}] 保留 (x,z)、y=−gap`);
    assert(vecApprox(p.top[i], [pts[i][0], pts[i][1], -gap], 1e-9), `top[${i}] 保留 (x,y)、z=−gap`);
    assert(vecApprox(p.left[i], [gap, pts[i][1], pts[i][2]], 1e-9), `left[${i}] 保留 (y,z)、x=gap`);
  }
}
{
  // 自定义三棱锥：4 顶点 6 棱闭合体
  const pts = parseThreeviewPoints([[0, 0, 3], [2, 0, 0], [0, 2, 0], [-2, 0, 0]]);
  const edges = parseThreeviewEdges([[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [3, 1]], 4, false);
  assert(pts && edges && edges.length === 6, '三棱锥 4 顶点 6 棱解析');
  const p = threeviewProject(pts, edges, 5);
  assert(p && p.checkLen === 0 && p.checkHeight === 0 && p.checkWidth === 0 && p.checkPlane === 0, '三棱锥三视图守恒为 0');
}
{
  // gap=0 退化：三视图落在坐标面上，守恒仍成立
  const pts = parseThreeviewPoints(undefined);
  const p = threeviewProject(pts, TV3D_DEFAULT_EDGES, 0);
  assert(p && p.checkPlane === 0 && p.front.every((q) => q[1] === 0), 'viewGap=0 三视图落坐标面、守恒成立');
  const cf = viewCentroid(p.front);
  assert(vecApprox(cf, [0, 0, 0], 1e-9), '正方体主视图图心为原点');
}

section('四、resolveThreeview3D 参数与原子拒绝');
{
  const r = resolveThreeview3D({}, {});
  assert(r.ok && r.meta.vertexCount === 8 && r.meta.edgeCount === 12 && r.meta.viewGap === 6, '默认正方体三视图 meta');
  assert(r.meta.checkLen === 0 && r.meta.checkHeight === 0 && r.meta.checkWidth === 0 && r.meta.checkPlane === 0, 'meta 守恒四项为 0');
  assert(r.items.every((it) => it.id && it.type && it.pos && it.p), '图元结构完整');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('主视图')), '含主视图名标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('俯视图')), '含俯视图名标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('左视图')), '含左视图名标注');
  assert(r.meta.segmentCount === 12 * 4 && r.meta.pointCount === 8 * 3 && r.meta.labelCount === 3, '默认四视图线框 48 段 + 24 投影点 + 3 标注');
}
{
  const r = resolveThreeview3D({ viewGap: 8, asSolid: false, asProjectors: true }, {});
  assert(r.ok && !r.meta.asSolid && r.meta.asProjectors && r.meta.viewGap === 8, '间距/原立体开关/投射线开关生效');
  assert(r.meta.segmentCount === 12 * 3 + 8 * 3, '关原立体、开投射线：三视图 36 段 + 投射线 24 段');
}
{
  const r = resolveThreeview3D({ points: [[0, 0, 3], [2, 0, 0], [0, 2, 0], [-2, 0, 0]], edges: [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [3, 1]] }, {});
  assert(r.ok && r.meta.vertexCount === 4 && r.meta.edgeCount === 6, '自定义三棱锥 resolve 成功');
}
{
  const r = resolveThreeview3D({ asFront: false, asTop: false, asLeft: false, asSolid: true, labelViews: false, asVertices: false }, {});
  assert(r.ok && r.meta.segmentCount === 12 && r.meta.labelCount === 0 && r.meta.pointCount === 0, '只留原立体线框');
}
const badCases = [
  [{ id: 'x'.repeat(65) }, 'id 过长'],
  [{ viewGap: -1 }, 'viewGap 越界'],
  [{ viewGap: 10001 }, 'viewGap 越界上'],
  [{ vertexSize: 0 }, 'vertexSize 越界'],
  [{ points: [[0, 0, 0], [1, 0, 0]] }, '顶点少于 3'],
  [{ points: [[0, 0, 0], [1, 0, 0], ['x', 1, 1]] }, '顶点非法坐标'],
  [{ edges: [[0, 9]] }, '棱索引越界'],
  [{ edges: [[1, 1]] }, '棱自环'],
  [{ edges: [[0, 1.5]] }, '棱非整数'],
  [{ asFront: false, asTop: false, asLeft: false, asSolid: false }, '四视图开关全关'],
  [{ asSolid: 'yes' }, '开关非布尔'],
  [{ frontColor: 'not-a-color' }, '非法颜色'],
  [{ opacity: 'bad' }, '非法 opacity'],
];
for (const [cmd, label] of badCases) {
  assert(resolveThreeview3D(cmd, {}).ok === false, label + ' 原子拒绝');
}
{
  const cmd = { points: [[0, 0, 3], [2, 0, 0], [0, 2, 0]], viewGap: 7 };
  const frozen = JSON.stringify(cmd);
  resolveThreeview3D(cmd, { objects: [] });
  assert(JSON.stringify(cmd) === frozen, '不修改入参 cmd（只读）');
}
{
  const r = resolveThreeview3D({ id: 'tv3d' }, { objects: [{ id: 'tv3d' }] });
  assert(r.ok && r.items.every((it) => it.id !== 'tv3d'), 'state 已有 id 时避让');
}
{
  const r = resolveThreeview3D({}, null);
  assert(r.ok, 'state 为 null 时降级为空场景');
}

section('五、executor 集成');
{
  const api = { add: () => true, getState: () => ({}) };
  const res = applyBoard3DCommands([{ op: 'threeview3d' }], api);
  assert(res[0].ok && res[0].count > 0 && res[0].meta.viewGap === 6, '执行器产出三视图读数 meta');
}
{
  const api = { add: () => true, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'threeview3d' }], api)[0].ok, 'getState 抛错降级、整批不中断');
}
{
  const api = { add: () => false, getState: () => ({}) };
  const res = applyBoard3DCommands([{ op: 'threeview3d' }], api);
  assert(!res[0].ok && res[0].failed.length > 0, 'api.add 失败分项回报');
}
{
  // 同一批里两条同 id 命令：执行器 known 跨命令累积，第二条 id 全冲突被分项拦截，不落入 api.add。
  let addCalls = 0;
  const api = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const res = applyBoard3DCommands([{ op: 'threeview3d' }, { op: 'threeview3d', id: 'tv3d' }], api);
  assert(res.length === 2 && res[0].ok && !res[1].ok && res[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === res[0].count, '冲突图元未落入 api.add（known 层拦截）');
}
{
  const res = applyBoard3DCommands([{ op: 'point', x: 1, y: 2 }], { add: () => true, getState: () => ({}) });
  assert(res[0].ok === false && /3D 分支/.test(res[0].error), '2D 命令在 3D 执行器被拒绝');
}
{
  const res = applyBoard3DCommands([{ op: 'threeview3d', edges: [[0, 99]] }], { add: () => true, getState: () => ({}) });
  assert(res[0].ok === false, 'executor 层棱越界拒绝');
}

section('六、协议两侧一致性与 2D 隔离');
assert(BOARD3D_THREEVIEW_PROMPT_OPS.length === 1 && BOARD3D_THREEVIEW_PROMPT_OPS[0] === 'threeview3d', '提示词 OPS 常量一致');
assert(BOARD3D_THREEVIEW_PROMPT.includes('threeview3d') && BOARD3D_THREEVIEW_PROMPT.includes('长对正') && BOARD3D_THREEVIEW_PROMPT.includes('viewGap'), '提示词含命令与核心公式');
assert(isThreeview3DIntent('画正方体三视图') && isThreeview3DIntent('主视图') && isThreeview3DIntent('俯视图和左视图') && isThreeview3DIntent('正投影图'), '三视图专属词识别');
assert(!isThreeview3DIntent('两点距离') && !isThreeview3DIntent('两平面夹角') && !isThreeview3DIntent('球面三角形') && !isThreeview3DIntent('画一条线段'), '2D / 其它 3D 词不误切');
assert(!isThreeview3DIntent(''), '空串不误判');
assert(resolveBoardMode({ detect3d: true }, '画正方体三视图') === '3d', 'detect3d + 三视图意图 → 3D');
assert(resolveBoardMode({ detect3d: true }, '量一下两点距离') === '2d', 'detect3d + 非三视图词仍按其它意图判定为 2D');
assert(resolveBoardMode({ message: '画三视图' }, '画三视图') === '2d', '未显式 detect3d 保持 2D 主干');

section('七、协作铁律与硬约束静态复核');
{
  const headPrompt = readHead('ai/board-prompt.js');
  const nowPrompt = read('ai/board-prompt.js');
  assert(nowPrompt.startsWith(headPrompt), '共享提示词文件对 HEAD 纯追加、零覆盖');
  assert(nowPrompt.lastIndexOf('BOARD3D_THREEVIEW_PROMPT') > nowPrompt.lastIndexOf('BOARD3D_PLANEPLANE_PROMPT'), '新段追加在既有段之后');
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
  assert(isSubseq(h, n), 'board3d.html 历史行完整保留、仅追加命令面板项');
  const join = n.join('\n');
  assert(join.includes("n:'threeview3d'"), '命令面板含新命令');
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
  assert(list.includes('D62') && list.includes('planeplane3d'), '回归清单已登记 D62');
  assert(list.includes('D63') && list.includes('threeview3d'), '回归清单已登记 D63');
}

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
