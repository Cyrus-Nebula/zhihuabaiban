/**
 * 平面截正二十面体截面命令（sectionicosahedron3d · D57）无头回归。
 *
 * 覆盖：常量与历史契约、num / 点解析 / 12 顶点 / 30 棱 / 有向距离 /
 *       平面求交 / Newell / shoelace / 周长 / sectionIcosahedronGeometry /
 *       resolveSectionIcosahedron3D（默认 12 边、5 重轴正十边形、正五边形、
 *       平移斜轴、point 定面、数字字符串、守恒、开关组合、标注、样式、id 避让、
 *       脏输入原子拒绝、深度只读）、执行器集成（逐项落地、id 冲突避让、
 *       getState 缺失 / 抛错降级、api 部分失败、2D 隔离）、协议两侧一致性、
 *       协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_sectionicosahedron.mjs
 */
import {
  BOARD3D_SECTIONICOSAHEDRON_PROMPT, BOARD3D_SECTIONICOSAHEDRON_PROMPT_OPS,
  isSectionicosahedron3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_SECTIONICOSAHEDRON_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  SECTIONICOSAHEDRON3D_RADIUS_MIN, SECTIONICOSAHEDRON3D_RADIUS_MAX,
  SECTIONICOSAHEDRON3D_VERTEX_SIZE_DEFAULT, SECTIONICOSAHEDRON3D_MAX_SEGMENTS,
  SECTIONICOSAHEDRON3D_DEFAULT_RADIUS, SECTIONICOSAHEDRON3D_DEFAULT_NORMAL,
  SECTIONICOSAHEDRON3D_SIDES_MIN, SECTIONICOSAHEDRON3D_SIDES_MAX,
  ICOSA_EDGES, num, parseIcosahedronPoint, icosahedronVertices, signedDistance,
  planeIcosahedronSection, icosahedronSectionNewell, icosahedronSectionShoelace,
  icosahedronPerimeter, sectionIcosahedronGeometry, resolveSectionIcosahedron3D,
} from '../js/board3d-sectionicosahedron.js';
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
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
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
const RB = Math.sqrt((5 + Math.sqrt(5)) / 2);
const EDGE = 2 / RB;
const VOL = (5 / 12) * (3 + Math.sqrt(5)) * EDGE * EDGE * EDGE;

section('一、常量与历史契约（7~56 条逐字不变）');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 57 && BOARD3D_ALL_CMDS[56] === 'sectionicosahedron3d', 'canonical 注册表第 57 条为 sectionicosahedron3d（绝对计数由 architecture 单点维护）');
assert(BOARD3D_SECTIONICOSAHEDRON_OPS.length === 1 && BOARD3D_SECTIONICOSAHEDRON_OPS[0] === 'sectionicosahedron3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('sectionicosahedron3d')), '新命令未并入任何历史冻结前缀');
assert(SECTIONICOSAHEDRON3D_SIDES_MIN === 3 && SECTIONICOSAHEDRON3D_SIDES_MAX === 12 && ICOSA_EDGES.length === 30, '截面边数边界与二十面体 30 棱');
assert(SECTIONICOSAHEDRON3D_RADIUS_MIN === 0.01 && SECTIONICOSAHEDRON3D_RADIUS_MAX === 10000 && SECTIONICOSAHEDRON3D_MAX_SEGMENTS === 4096, '半径边界与线段上限');
assert(SECTIONICOSAHEDRON3D_VERTEX_SIZE_DEFAULT === 0.1 && SECTIONICOSAHEDRON3D_DEFAULT_RADIUS === 1 && vecApprox(SECTIONICOSAHEDRON3D_DEFAULT_NORMAL, [1, 1, 1]), '默认值');

section('二、纯函数：num / 点解析 / 12 顶点 / 30 棱 / 有向距离 / 求交 / Newell / shoelace / 周长');
assert(num(1.5) === 1.5 && num('2.5') === 2.5 && num('') === null && num(null) === null && num(NaN) === null && num(Infinity) === null, 'num 严格有限数');
assert(vecApprox(parseIcosahedronPoint([1, '2', 3]), [1, 2, 3]) && parseIcosahedronPoint([1, 2]) === null && parseIcosahedronPoint(['x', 2, 3]) === null, 'parseIcosahedronPoint 点解析');
{
  const verts = icosahedronVertices([0, 0, 0], 1);
  assert(verts.length === 12, '12 顶点');
  assert(verts.every((v) => approx(len(v), 1, 1e-9)), '12 顶点到中心等距（单位外接球）');
  // 30 棱：每条棱长相等 a=2/Rb
  let edgeOk = true;
  for (const [i, j] of ICOSA_EDGES) edgeOk = edgeOk && approx(len(sub(verts[i], verts[j])), EDGE, 1e-9);
  assert(ICOSA_EDGES.length === 30 && edgeOk, '30 棱等长 a=2/Rb');
  // 每顶点 5 条棱
  const deg = new Array(12).fill(0);
  for (const [i, j] of ICOSA_EDGES) { deg[i]++; deg[j]++; }
  assert(deg.every((d) => d === 5), '每顶点恰 5 条棱');
  const n = unit([1, 1, 1]);
  assert(approx(signedDistance([0, 0, 0], [0, 0, 0], n, 0), 0) && approx(signedDistance(verts[0], [0, 0, 0], n, 0), dot(n, verts[0]), 1e-9), '有向距离 f=n·(P−center)−height');
  const sec = planeIcosahedronSection([0, 0, 0], 1, n, 0);
  assert(sec.ok && sec.points.length === 12, '法向 [1,1,1] 过中心截得十二边形');
  const nw = icosahedronSectionNewell(sec.points);
  assert(nw && approx(nw.area, 2.323790, 1e-4) && vecApprox(nw.n, n, 1e-9), 'Newell 面积 ≈2.32379、法向同截平面');
  assert(approx(icosahedronSectionShoelace(sec.points, sec.center, sec.u, sec.v), nw.area, 1e-9), 'shoelace 二阶交叉一致');
  const sec2 = planeIcosahedronSection([0, 0, 0], 1, [0, 1, PHI], 0);
  assert(sec2.ok && sec2.points.length === 10 && approx(icosahedronSectionNewell(sec2.points).area, 2.126627, 1e-4), '5 重轴过中心截得正十边形 S≈2.12663');
  assert(approx(icosahedronPerimeter(sec2.points), 5 * EDGE, 1e-9), '正十边形周长 5a');
  assert(icosahedronSectionNewell([[0, 0, 0], [1, 0, 0]]) === null, '退化多边形拒绝');
}

section('三、sectionIcosahedronGeometry 各教学案例');
{
  const g = sectionIcosahedronGeometry({});
  assert(g.ok && g.sides === 12 && approx(g.area, 2.323790, 1e-4) && approx(g.perimeter, 5.514070, 1e-4), '默认 12 边最大截面 S≈2.32379 L≈5.51407');
  assert(approx(g.area2, g.area, 1e-9) && approx(g.volume, VOL, 1e-9), '面积双算与二十面体体积');
  assert(approx(g.edge, EDGE, 1e-9), '棱长 2/Rb');
}
{
  const g = sectionIcosahedronGeometry({ normal: [0, 1, PHI] });
  assert(g.ok && g.sides === 10 && approx(g.area, 2.126627, 1e-4) && approx(g.perimeter, 5 * EDGE, 1e-4), '5 重轴正十边形 S≈2.12663 L=5a');
}
{
  const g = sectionIcosahedronGeometry({ normal: [0, 1, PHI], height: 0.8506508 });
  assert(g.ok && g.sides === 5, '平移到顶点层截得正五边形');
}
{
  const g = sectionIcosahedronGeometry({ normal: [1, 1, 1], height: 0.3 });
  assert(g.ok && g.sides >= 3 && g.area < 2.323790, '平移截口缩小');
}
{
  const g = sectionIcosahedronGeometry({ center: [1, 2, 3], radius: '2', point: [1, 2, 3] });
  assert(g.ok && g.radius === 2 && vecApprox(g.center, [1, 2, 3]) && approx(g.height, 0, 1e-9) && g.sides === 12, '数字字符串 + 平移中心 + point 定面');
}
{
  const g = sectionIcosahedronGeometry({ normal: [1, 0, 0], radius: 2 });
  assert(g.ok && approx(g.volume, 8 * VOL, 1e-9) && approx(g.edge, 2 * EDGE, 1e-9), '半径 2 体积与棱长随 r³ / r 放大');
}
{
  const g = sectionIcosahedronGeometry({});
  const n = g.normal, h = g.height, c = g.center, r = g.radius;
  const scale = Math.max(1, r, Math.abs(h), g.area, g.perimeter);
  const tol = 0.02 * scale;
  assert(g.points.every((p) => Math.abs(signedDistance(p, c, n, h)) <= tol), '每个截面顶点恒在截平面');
  const onEdge = (p) => ICOSA_EDGES.some(([i, j]) => pointOnEdge(p, g.vertices[i], g.vertices[j], tol));
  assert(g.points.every(onEdge), '每个截面顶点恒在二十面体某条棱上');
  assert(approx(g.area, g.area2, 1e-9), 'Newell 与 shoelace 面积双算一致');
  assert(g.points.length <= 12 && g.points.length >= 3, '截面边数在 3~12');
}

section('四、resolveSectionIcosahedron3D 图元 / 开关 / 标注 / 样式 / id 避让');
{
  const r = resolveSectionIcosahedron3D({});
  assert(r.ok && r.meta.itemCount === 59 && r.meta.segmentCount === 44 && r.meta.pointCount === 0 && r.meta.labelCount === 15, '默认 59 图元（30 棱 + 12 截面 + 2 辅助 + 15 标注）');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), '图元类型白名单');
  assert(r.items.every((it) => it.id && it.id.length <= 64), '所有 id 长度 ≤64');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, 'id 无重复');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('截面：十二边形')), '截面边数标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('S截=')), '面积标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('d=')), '有向距离标注');
  assert(r.items.filter((it) => it.type === 'label' && /^[A-L]$/.test(it.text)).length === 12, '十二边形截面 A~L 标注');
}
{
  const r = resolveSectionIcosahedron3D({ normal: [0, 1, PHI] });
  assert(r.ok && r.items.filter((it) => it.type === 'label' && /^[A-L]$/.test(it.text)).length === 10, '正十边形截面 A~J 标注');
}
{
  const r = resolveSectionIcosahedron3D({ asIcosa: false, asNormal: false, asPerp: false, asPoints: true, labelSides: false, labelArea: false, labelDistance: false, labelVertices: false });
  assert(r.ok && r.meta.segmentCount === 12 && r.meta.pointCount === 12 && r.meta.labelCount === 0, '仅截面 + 顶点球的开关组合');
}
{
  const r = resolveSectionIcosahedron3D({ asIcosa: false, asSection: false, asNormal: false, asPerp: false });
  assert(!r.ok, '四类线开关全关拒绝');
}
{
  const r = resolveSectionIcosahedron3D({ color: '#123456', icosaColor: '#abcdef', sectionColor: '#fedcba', normalColor: '#111111', labelColor: '#222222', opacity: 0.6 });
  assert(r.ok && r.meta.color === '#123456' && r.meta.icosaColor === '#abcdef' && r.meta.sectionColor === '#fedcba' && r.meta.labelColor === '#222222' && r.meta.opacity === 0.6, '样式与数字字符串');
}
{
  const state = { objects: [{ id: 'soi' }, { id: 'soi_ico0' }, { id: 'soi_ico0_2' }] };
  const r = resolveSectionIcosahedron3D({ id: 'soi' }, state);
  assert(r.ok && r.items[0].id === 'soi_ico0_3' && !r.items.some((it) => it.id === 'soi_ico0' || it.id === 'soi_ico0_2'), 'id 冲突避让');
  const longId = 'x'.repeat(64);
  const r2 = resolveSectionIcosahedron3D({ id: longId }, { objects: [{ id: longId }] });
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
    { asIcosa: 'yes' }, { labelArea: 1 }, { color: 123 }, { opacity: 'x' },
    { asIcosa: false, asSection: false, asNormal: false, asPerp: false },
    { id: 'bad id!' }, { normal: [0, 0, 1], height: 2.1 },
  ];
  let allRejected = true;
  for (const cmd of bad) {
    if (resolveSectionIcosahedron3D(cmd).ok) { allRejected = false; console.log('  未拒绝:', JSON.stringify(cmd)); }
  }
  assert(allRejected, `全部 ${bad.length} 类脏输入原子拒绝`);
}
{
  const cmd = Object.freeze({ normal: Object.freeze([1, 1, 1]) });
  const state = Object.freeze({ objects: Object.freeze([]) });
  const r = resolveSectionIcosahedron3D(cmd, state);
  assert(r.ok && r.items.length === 59, '冻结入参下仍正确产出、零副作用');
}

section('六、执行器集成 / 协议两侧一致性');
{
  const added = [];
  const api = { add: (o) => { added.push(o); return true; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectionicosahedron3d', id: 'soi', asIcosa: false, asNormal: false }], api);
  assert(res.length === 1 && res[0].ok && res[0].count === added.length, '执行器逐项落地');
  assert([...new Set(added.map((o) => o.type))].sort().join(',') === 'label,line', 'line + label 两类图元');
  assert(res[0].meta && res[0].meta.sides === 12 && approx(res[0].meta.area, 2.323790, 1e-3), '执行器回传 meta 读数');
}
{
  const api = { add: () => true, getState: () => ({ objects: [{ id: 'soi' }] }) };
  const res = applyBoard3DCommands([{ op: 'sectionicosahedron3d', id: 'soi', asIcosa: false, asNormal: false }], api);
  assert(res[0].ok && res[0].created.every((c) => c.id !== 'soi'), 'getState 已有 id 时避让');
}
{
  const api = { add: () => true, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'sectionicosahedron3d', asIcosa: false, asNormal: false }], api)[0].ok, 'getState 抛错降级为空场景、整批不中断');
}
{
  const api = { add: () => null, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectionicosahedron3d', asIcosa: false, asNormal: false }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length > 0, 'api.add 失败分项回报');
}
{
  const res = applyBoard3DCommands([{ op: 'point', x: 1, y: 2 }], { add: () => true, getState: () => ({}) });
  assert(res[0].ok === false && /3D 分支/.test(res[0].error), '2D 命令在 3D 执行器被拒绝');
}
assert(BOARD3D_SECTIONICOSAHEDRON_PROMPT_OPS.length === 1 && BOARD3D_SECTIONICOSAHEDRON_PROMPT_OPS[0] === 'sectionicosahedron3d', '提示词 OPS 常量一致');
assert(BOARD3D_SECTIONICOSAHEDRON_PROMPT.includes('sectionicosahedron3d') && BOARD3D_SECTIONICOSAHEDRON_PROMPT.includes('3~12 边') && BOARD3D_SECTIONICOSAHEDRON_PROMPT.includes('正十边形'), '提示词含命令与核心恒等式');
assert(isSectionicosahedron3DIntent('平面截正二十面体的截面') && isSectionicosahedron3DIntent('画正二十面体的十边形截面') && isSectionicosahedron3DIntent('切一个二十面体'), '立体专属词识别');
assert(!isSectionicosahedron3DIntent('正十边形面积') && !isSectionicosahedron3DIntent('黄金比') && !isSectionicosahedron3DIntent('截一个正方体') && !isSectionicosahedron3DIntent('二十面体体积公式'), '2D / 单立体 / 纯公式不误切');
assert(!isSectionicosahedron3DIntent(''), '空串不误判');
assert(resolveBoardMode({ detect3d: true }, '平面截正二十面体的截面') === '3d', 'detect3d + 二十面体截面意图 → 3D');
assert(resolveBoardMode({ detect3d: true }, '正十边形面积') === '2d', 'detect3d + 2D 十边形仍 2D');
assert(resolveBoardMode({ message: '画二十面体' }, '画二十面体') === '2d', '未显式 detect3d 保持 2D 主干');

section('七、协作铁律与硬约束静态复核');
{
  const headPrompt = readHead('ai/board-prompt.js');
  const nowPrompt = read('ai/board-prompt.js');
  assert(nowPrompt.startsWith(headPrompt), '共享提示词文件对 HEAD 纯追加、零覆盖');
  assert(nowPrompt.lastIndexOf('BOARD3D_SECTIONICOSAHEDRON_PROMPT') > nowPrompt.lastIndexOf('BOARD3D_SECTIONTETRAHEDRON_PROMPT'), '新段追加在既有段之后');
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
  assert(html.includes('sectionicosahedron3d'), '命令面板含新命令');
  assert(html.includes('"three": "./libs/three/three.module.min.js"'), '本地 Three.js 引用未动');
}
for (const f of ['editor.html', 'js/editor.js', 'js/workbench.js', 'js/board.js', 'js/executor.js']) {
  assert(readHead(f) === read(f), `${f} 本轮零改动（旧 appId 路径与 2D 主干保留）`);
}
{
  const list = read('docs/3D画板回归用例清单.md');
  assert(list.includes('D57') && list.includes('sectionicosahedron3d'), '回归清单已登记 D57');
}

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
