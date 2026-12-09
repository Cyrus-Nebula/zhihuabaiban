/**
 * 平面截正十二面体截面命令（sectiondodecahedron3d · D58）无头回归。
 *
 * 覆盖：常量与历史契约、num / 点解析 / 20 顶点 / 30 棱 / 有向距离 /
 *       平面求交 / Newell / shoelace / 周长 / sectionDodecahedronGeometry /
 *       resolveSectionDodecahedron3D（默认六边形、面心轴十边形、平移五边形、
 *       八边形、斜轴、point 定面、数字字符串、守恒、开关组合、标注、样式、
 *       id 避让、脏输入原子拒绝、深度只读）、执行器集成（逐项落地、id 冲突避让、
 *       getState 缺失 / 抛错降级、api 部分失败、2D 隔离）、协议两侧一致性、
 *       协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_sectiondodecahedron.mjs
 */
import {
  BOARD3D_SECTIONDODECAHEDRON_PROMPT, BOARD3D_SECTIONDODECAHEDRON_PROMPT_OPS,
  isSectiondodecahedron3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_SECTIONDODECAHEDRON_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  SECTIONDODECAHEDRON3D_RADIUS_MIN, SECTIONDODECAHEDRON3D_RADIUS_MAX,
  SECTIONDODECAHEDRON3D_VERTEX_SIZE_DEFAULT, SECTIONDODECAHEDRON3D_MAX_SEGMENTS,
  SECTIONDODECAHEDRON3D_DEFAULT_RADIUS, SECTIONDODECAHEDRON3D_DEFAULT_NORMAL,
  SECTIONDODECAHEDRON3D_SIDES_MIN, SECTIONDODECAHEDRON3D_SIDES_MAX,
  DODECA_EDGES, DODECAHEDRON_EDGE_UNIT, num, parseDodecahedronPoint,
  dodecahedronVertices, signedDistance, planeDodecahedronSection,
  dodecahedronSectionNewell, dodecahedronSectionShoelace, dodecahedronPerimeter,
  dodecahedronVolume, sectionDodecahedronGeometry, resolveSectionDodecahedron3D,
} from '../js/board3d-sectiondodecahedron.js';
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
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.sqrt(dot(a, a));
const unit = (a) => { const m = len(a); return [a[0] / m, a[1] / m, a[2] / m]; };
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};
const pointOnEdge = (p, A, B, tol) => {
  const AB = sub(B, A);
  const ab2 = dot(AB, AB);
  if (ab2 <= 1e-18) return false;
  const t = dot(sub(p, A), AB) / ab2;
  if (t < -1e-6 || t > 1 + 1e-6) return false;
  return len(sub(p, [A[0] + AB[0] * t, A[1] + AB[1] * t, A[2] + AB[2] * t])) <= tol;
};

const PHI = (1 + Math.sqrt(5)) / 2;
const EDGE = DODECAHEDRON_EDGE_UNIT;
const VOL = dodecahedronVolume(1);

section('一、常量与历史契约（7~57 条逐字不变）');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 58 && BOARD3D_ALL_CMDS[57] === 'sectiondodecahedron3d', 'canonical 注册表第 58 条为 sectiondodecahedron3d（绝对计数由 architecture 单点维护）');
assert(BOARD3D_SECTIONDODECAHEDRON_OPS.length === 1 && BOARD3D_SECTIONDODECAHEDRON_OPS[0] === 'sectiondodecahedron3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('sectiondodecahedron3d')), '新命令未并入任何历史冻结前缀');
assert(SECTIONDODECAHEDRON3D_SIDES_MIN === 3 && SECTIONDODECAHEDRON3D_SIDES_MAX === 10 && DODECA_EDGES.length === 30, '截面边数边界与十二面体 30 棱');
assert(SECTIONDODECAHEDRON3D_RADIUS_MIN === 0.01 && SECTIONDODECAHEDRON3D_RADIUS_MAX === 10000 && SECTIONDODECAHEDRON3D_MAX_SEGMENTS === 4096, '半径边界与线段上限');
assert(SECTIONDODECAHEDRON3D_VERTEX_SIZE_DEFAULT === 0.1 && SECTIONDODECAHEDRON3D_DEFAULT_RADIUS === 1 && vecApprox(SECTIONDODECAHEDRON3D_DEFAULT_NORMAL, [1, 1, 1]), '默认值');

section('二、纯函数：num / 点解析 / 20 顶点 / 30 棱 / 有向距离 / 求交 / Newell / shoelace / 周长');
assert(num(1.5) === 1.5 && num('2.5') === 2.5 && num('') === null && num(null) === null && num(NaN) === null && num(Infinity) === null, 'num 严格有限数');
assert(vecApprox(parseDodecahedronPoint([1, '2', 3]), [1, 2, 3]) && parseDodecahedronPoint([1, 2]) === null && parseDodecahedronPoint(['x', 2, 3]) === null, 'parseDodecahedronPoint 点解析');
{
  const verts = dodecahedronVertices([0, 0, 0], 1);
  assert(verts.length === 20, '20 顶点');
  assert(verts.every((v) => approx(len(v), 1, 1e-9)), '20 顶点到中心等距（单位外接球）');
  let edgeOk = true;
  for (const [i, j] of DODECA_EDGES) edgeOk = edgeOk && approx(len(sub(verts[i], verts[j])), EDGE, 1e-9);
  assert(DODECA_EDGES.length === 30 && edgeOk, '30 棱等长 a=2/(φ√3)');
  const deg = new Array(20).fill(0);
  for (const [i, j] of DODECA_EDGES) { deg[i]++; deg[j]++; }
  assert(deg.every((d) => d === 3), '每顶点恰 3 条棱');
  const n = unit([1, 1, 1]);
  assert(approx(signedDistance([0, 0, 0], [0, 0, 0], n, 0), 0) && approx(signedDistance(verts[0], [0, 0, 0], n, 0), dot(n, verts[0]), 1e-9), '有向距离 f=n·(P−center)−height');
  const sec = planeDodecahedronSection([0, 0, 0], 1, n, 0);
  assert(sec.ok && sec.points.length === 6, '法向 [1,1,1] 过中心截得六边形');
  const nw = dodecahedronSectionNewell(sec.points);
  assert(nw && approx(nw.area, 2.2672839, 1e-5) && vecApprox(nw.n, n, 1e-9), 'Newell 面积 ≈2.26728、法向同截平面');
  assert(approx(dodecahedronSectionShoelace(sec.points, sec.center, sec.u, sec.v), nw.area, 1e-9), 'shoelace 二阶交叉一致');
  const sec2 = planeDodecahedronSection([0, 0, 0], 1, [1, 0, PHI], 0);
  assert(sec2.ok && sec2.points.length === 10 && approx(dodecahedronSectionNewell(sec2.points).area, 2.5647363, 1e-5), '面心 5 重轴过中心截得正十边形 S≈2.56474');
  assert(approx(dodecahedronPerimeter(sec2.points), 5.7735027, 1e-5), '正十边形周长 ≈5.77350');
  assert(dodecahedronSectionNewell([[0, 0, 0], [1, 0, 0]]) === null, '退化多边形拒绝');
}

section('三、sectionDodecahedronGeometry 各教学案例');
{
  const g = sectionDodecahedronGeometry({});
  assert(g.ok && g.sides === 6 && approx(g.area, 2.2672839, 1e-5) && approx(g.perimeter, 5.6050342, 1e-5), '默认 3 重轴六边形 S≈2.26728 L≈5.60503');
  assert(approx(g.area2, g.area, 1e-9) && approx(g.volume, VOL, 1e-9), '面积双算与十二面体体积');
  assert(approx(g.edge, EDGE, 1e-9) && approx(VOL, 2.7851639, 1e-6), '棱长 2/(φ√3) 与体积 ≈2.78516');
}
{
  const g = sectionDodecahedronGeometry({ normal: [1, 0, PHI] });
  assert(g.ok && g.sides === 10 && approx(g.area, 2.5647363, 1e-5) && approx(g.perimeter, 5.7735027, 1e-5), '面心轴正十边形为最大截面');
}
{
  const g = sectionDodecahedronGeometry({ normal: [1, 0, PHI], height: 0.7 });
  assert(g.ok && g.sides === 5 && approx(g.area, 1.053229, 1e-4), '平移截得正五边形');
}
{
  const g = sectionDodecahedronGeometry({ normal: [1, 0, 0], height: 0.5 });
  assert(g.ok && g.sides === 8 && approx(g.area, 1.679254, 1e-4), '2 重轴平移截得八边形');
}
{
  const g = sectionDodecahedronGeometry({ normal: [1, 1, 1], point: [0.1, 0.2, 0.3] });
  assert(g.ok && approx(g.height, 0.6 / Math.sqrt(3), 1e-9) && g.sides >= 3, 'point 定面（height=n·(point−center)）');
}
{
  const g = sectionDodecahedronGeometry({ center: [1, 2, 3], radius: '2', normal: [1, 0, 0], height: 1 });
  assert(g.ok && g.radius === 2 && vecApprox(g.center, [1, 2, 3]) && g.sides === 8, '数字字符串 + 平移中心');
}
{
  const g = sectionDodecahedronGeometry({ normal: [1, 0, 0], radius: 2 });
  assert(g.ok && approx(g.volume, 8 * VOL, 1e-9) && approx(g.edge, 2 * EDGE, 1e-9), '半径 2 体积与棱长随 r³ / r 放大');
}
{
  const g = sectionDodecahedronGeometry({});
  const n = g.normal, h = g.height, c = g.center, r = g.radius;
  const scale = Math.max(1, r, Math.abs(h), g.area, g.perimeter);
  const tol = 0.02 * scale;
  assert(g.points.every((p) => Math.abs(signedDistance(p, c, n, h)) <= tol), '每个截面顶点恒在截平面');
  const onEdge = (p) => DODECA_EDGES.some(([i, j]) => pointOnEdge(p, g.vertices[i], g.vertices[j], tol));
  assert(g.points.every(onEdge), '每个截面顶点恒在十二面体某条棱上');
  assert(approx(g.area, g.area2, 1e-9), 'Newell 与 shoelace 面积双算一致');
  assert(g.points.length <= 10 && g.points.length >= 3, '截面边数在 3~10');
}

section('四、resolveSectionDodecahedron3D 图元 / 开关 / 标注 / 样式 / id 避让');
{
  const r = resolveSectionDodecahedron3D({});
  assert(r.ok && r.meta.itemCount === 47 && r.meta.segmentCount === 38 && r.meta.pointCount === 0 && r.meta.labelCount === 9, '默认 47 图元（30 棱 + 6 截面 + 2 辅助 + 9 标注）');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), '图元类型白名单');
  assert(r.items.every((it) => it.id && it.id.length <= 64), '所有 id 长度 ≤64');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, 'id 无重复');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('截面：六边形')), '截面边数标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('S截=')), '面积标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('d=')), '有向距离标注');
  assert(r.items.filter((it) => it.type === 'label' && /^[A-F]$/.test(it.text)).length === 6, '六边形截面 A~F 标注');
}
{
  const r = resolveSectionDodecahedron3D({ normal: [1, 0, PHI] });
  assert(r.ok && r.items.filter((it) => it.type === 'label' && /^[A-J]$/.test(it.text)).length === 10, '正十边形截面 A~J 标注');
}
{
  const r = resolveSectionDodecahedron3D({ asDodeca: false, asNormal: false, asPerp: false, asPoints: true, labelSides: false, labelArea: false, labelDistance: false, labelVertices: false });
  assert(r.ok && r.meta.segmentCount === 6 && r.meta.pointCount === 6 && r.meta.labelCount === 0, '仅截面 + 顶点球的开关组合');
}
{
  const r = resolveSectionDodecahedron3D({ asDodeca: false, asSection: false, asNormal: false, asPerp: false });
  assert(!r.ok, '四类线开关全关拒绝');
}
{
  const r = resolveSectionDodecahedron3D({ color: '#123456', dodecaColor: '#abcdef', sectionColor: '#fedcba', normalColor: '#111111', labelColor: '#222222', opacity: 0.6 });
  assert(r.ok && r.meta.color === '#123456' && r.meta.dodecaColor === '#abcdef' && r.meta.sectionColor === '#fedcba' && r.meta.labelColor === '#222222' && r.meta.opacity === 0.6, '样式与数字字符串');
}
{
  const state = { objects: [{ id: 'sod' }, { id: 'sod_dod0' }, { id: 'sod_dod0_2' }] };
  const r = resolveSectionDodecahedron3D({ id: 'sod' }, state);
  assert(r.ok && r.items[0].id === 'sod_dod0_3' && !r.items.some((it) => it.id === 'sod_dod0' || it.id === 'sod_dod0_2'), 'id 冲突避让');
  const longId = 'x'.repeat(64);
  const r2 = resolveSectionDodecahedron3D({ id: longId }, { objects: [{ id: longId }] });
  assert(r2.ok && r2.items.every((it) => it.id.length <= 64), '64 字符长 id 不死循环');
}

section('五、脏输入原子拒绝 / 深度只读');
{
  const bad = [
    null, [], '', 42, { center: 'x' }, { center: [1, 2] }, { center: ['x', 0, 0] },
    { radius: 0 }, { radius: -1 }, { radius: 10001 }, { radius: 'x' }, { radius: NaN },
    { normal: [0, 0, 0] }, { normal: [1, 2] }, { normal: 'x' },
    { height: 'x' }, { height: NaN }, { height: Infinity }, { height: 20000 },
    { point: 'x' }, { point: [1, 2] }, { vertexSize: 0 }, { vertexSize: 2 }, { vertexSize: 'x' },
    { asDodeca: 'yes' }, { labelArea: 1 }, { color: 123 }, { opacity: 'x' },
    { asDodeca: false, asSection: false, asNormal: false, asPerp: false },
    { id: 'bad id!' }, { normal: [0, 0, 1], height: 2.1 },
  ];
  let allRejected = true;
  for (const cmd of bad) {
    if (resolveSectionDodecahedron3D(cmd).ok) { allRejected = false; console.log('  未拒绝:', JSON.stringify(cmd)); }
  }
  assert(allRejected, `全部 ${bad.length} 类脏输入原子拒绝`);
}
{
  const cmd = Object.freeze({ normal: Object.freeze([1, 1, 1]) });
  const state = Object.freeze({ objects: Object.freeze([]) });
  const r = resolveSectionDodecahedron3D(cmd, state);
  assert(r.ok && r.items.length === 47, '冻结入参下仍正确产出、零副作用');
}

section('六、执行器集成 / 协议两侧一致性');
{
  const added = [];
  const api = { add: (o) => { added.push(o); return true; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectiondodecahedron3d', id: 'sod', asDodeca: false, asNormal: false }], api);
  assert(res.length === 1 && res[0].ok && res[0].count === added.length, '执行器逐项落地');
  assert([...new Set(added.map((o) => o.type))].sort().join(',') === 'label,line', 'line + label 两类图元');
  assert(res[0].meta && res[0].meta.sides === 6 && approx(res[0].meta.area, 2.2672839, 1e-3), '执行器回传 meta 读数');
}
{
  const api = { add: () => true, getState: () => ({ objects: [{ id: 'sod' }] }) };
  const res = applyBoard3DCommands([{ op: 'sectiondodecahedron3d', id: 'sod', asDodeca: false, asNormal: false }], api);
  assert(res[0].ok && res[0].created.every((c) => c.id !== 'sod'), 'getState 已有 id 时避让');
}
{
  const api = { add: () => true, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'sectiondodecahedron3d', asDodeca: false, asNormal: false }], api)[0].ok, 'getState 抛错降级为空场景、整批不中断');
}
{
  const api = { add: () => null, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectiondodecahedron3d', asDodeca: false, asNormal: false }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length > 0, 'api.add 失败分项回报');
}
{
  const res = applyBoard3DCommands([{ op: 'point', x: 1, y: 2 }], { add: () => true, getState: () => ({}) });
  assert(res[0].ok === false && /3D 分支/.test(res[0].error), '2D 命令在 3D 执行器被拒绝');
}
assert(BOARD3D_SECTIONDODECAHEDRON_PROMPT_OPS.length === 1 && BOARD3D_SECTIONDODECAHEDRON_PROMPT_OPS[0] === 'sectiondodecahedron3d', '提示词 OPS 常量一致');
assert(BOARD3D_SECTIONDODECAHEDRON_PROMPT.includes('sectiondodecahedron3d') && BOARD3D_SECTIONDODECAHEDRON_PROMPT.includes('3~10 边') && BOARD3D_SECTIONDODECAHEDRON_PROMPT.includes('正十边形'), '提示词含命令与核心恒等式');
assert(isSectiondodecahedron3DIntent('平面截正十二面体的截面') && isSectiondodecahedron3DIntent('画正十二面体的十边形截面') && isSectiondodecahedron3DIntent('切一个十二面体'), '立体专属词识别');
assert(!isSectiondodecahedron3DIntent('正十边形面积') && !isSectiondodecahedron3DIntent('黄金比') && !isSectiondodecahedron3DIntent('截一个正方体') && !isSectiondodecahedron3DIntent('二十面体体积公式') && !isSectiondodecahedron3DIntent('平面截正二十面体'), '2D / 单立体 / 二十面体 / 纯公式不误切');
assert(!isSectiondodecahedron3DIntent(''), '空串不误判');
assert(resolveBoardMode({ detect3d: true }, '平面截正十二面体的截面') === '3d', 'detect3d + 十二面体截面意图 → 3D');
assert(resolveBoardMode({ detect3d: true }, '正十边形面积') === '2d', 'detect3d + 2D 十边形仍 2D');
assert(resolveBoardMode({ message: '画十二面体' }, '画十二面体') === '2d', '未显式 detect3d 保持 2D 主干');

section('七、协作铁律与硬约束静态复核');
{
  const headPrompt = readHead('ai/board-prompt.js');
  const nowPrompt = read('ai/board-prompt.js');
  assert(nowPrompt.startsWith(headPrompt), '共享提示词文件对 HEAD 纯追加、零覆盖');
  assert(nowPrompt.lastIndexOf('BOARD3D_SECTIONDODECAHEDRON_PROMPT') > nowPrompt.lastIndexOf('BOARD3D_SECTIONICOSAHEDRON_PROMPT'), '新段追加在既有段之后');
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
  const html = n.join('\n');
  assert(html.includes('sectiondodecahedron3d'), '命令面板含新命令');
  assert(html.includes('"three": "./libs/three/three.module.min.js"'), '本地 Three.js 引用未动');
}
for (const f of ['editor.html', 'js/editor.js', 'js/workbench.js', 'js/board.js', 'js/executor.js']) {
  assert(readHead(f) === read(f), `${f} 本轮零改动（旧 appId 路径与 2D 主干保留）`);
}
{
  const list = read('docs/3D画板回归用例清单.md');
  assert(list.includes('D58') && list.includes('sectiondodecahedron3d'), '回归清单已登记 D58');
}

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
