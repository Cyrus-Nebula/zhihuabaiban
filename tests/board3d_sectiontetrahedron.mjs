/**
 * 平面截正四面体截面命令（sectiontetrahedron3d · D56）无头回归。
 *
 * 覆盖：常量与历史契约、num / 点解析 / 4 顶点 / 6 棱 / 有向距离 /
 *       平面求交 / Newell / shoelace / 周长 / sectionTetrahedronGeometry /
 *       resolveSectionTetrahedron3D（默认三角形、正方形中截面、平移斜轴、
 *       point 定面、数字字符串、守恒、开关组合、标注、样式、id 避让、
 *       脏输入原子拒绝、深度只读）、执行器集成（逐项落地、id 冲突避让、
 *       getState 缺失 / 抛错降级、api 部分失败、2D 隔离）、协议两侧一致性、
 *       协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_sectiontetrahedron.mjs
 */
import {
  BOARD3D_SECTIONTETRAHEDRON_PROMPT, BOARD3D_SECTIONTETRAHEDRON_PROMPT_OPS,
  isSectiontetrahedron3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_SECTIONTETRAHEDRON_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  SECTIONTETRAHEDRON3D_RADIUS_MIN, SECTIONTETRAHEDRON3D_RADIUS_MAX,
  SECTIONTETRAHEDRON3D_VERTEX_SIZE_DEFAULT, SECTIONTETRAHEDRON3D_MAX_SEGMENTS,
  SECTIONTETRAHEDRON3D_DEFAULT_RADIUS, SECTIONTETRAHEDRON3D_DEFAULT_NORMAL,
  SECTIONTETRAHEDRON3D_SIDES_MIN, SECTIONTETRAHEDRON3D_SIDES_MAX,
  TETRA_EDGES, num, parseTetrahedronPoint, tetrahedronVertices, signedDistance,
  planeTetrahedronSection, tetrahedronSectionNewell, tetrahedronSectionShoelace,
  tetrahedronPerimeter, sectionTetrahedronGeometry, resolveSectionTetrahedron3D,
} from '../js/board3d-sectiontetrahedron.js';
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

section('一、常量与历史契约（7~54 条逐字不变）');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 56 && BOARD3D_ALL_CMDS[55] === 'sectiontetrahedron3d', 'canonical 注册表第 56 条为 sectiontetrahedron3d（绝对计数由 architecture 单点维护）');
assert(BOARD3D_SECTIONTETRAHEDRON_OPS.length === 1 && BOARD3D_SECTIONTETRAHEDRON_OPS[0] === 'sectiontetrahedron3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('sectiontetrahedron3d')), '新命令未并入任何历史冻结前缀');
assert(SECTIONTETRAHEDRON3D_SIDES_MIN === 3 && SECTIONTETRAHEDRON3D_SIDES_MAX === 4 && TETRA_EDGES.length === 6, '截面边数边界与四面体 6 棱');
assert(SECTIONTETRAHEDRON3D_RADIUS_MIN === 0.01 && SECTIONTETRAHEDRON3D_RADIUS_MAX === 10000 && SECTIONTETRAHEDRON3D_MAX_SEGMENTS === 4096, '半径边界与线段上限');
assert(SECTIONTETRAHEDRON3D_VERTEX_SIZE_DEFAULT === 0.1 && SECTIONTETRAHEDRON3D_DEFAULT_RADIUS === 1 && vecApprox(SECTIONTETRAHEDRON3D_DEFAULT_NORMAL, [1, 1, 1]), '默认值');

section('二、纯函数：num / 点解析 / 4 顶点 / 6 棱 / 有向距离 / 求交 / Newell / shoelace / 周长');
assert(num(1.5) === 1.5 && num('2.5') === 2.5 && num('') === null && num(null) === null && num(NaN) === null && num(Infinity) === null, 'num 严格有限数');
assert(vecApprox(parseTetrahedronPoint([1, '2', 3]), [1, 2, 3]) && parseTetrahedronPoint([1, 2]) === null && parseTetrahedronPoint(['x', 2, 3]) === null, 'parseTetrahedronPoint 点解析');
{
  const verts = tetrahedronVertices([0, 0, 0], 1);
  assert(verts.length === 4, '4 顶点');
  // 任意两顶点等距（正四面体），棱长 a=2√6/3
  let eq = true;
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) eq = eq && approx(len(sub(verts[i], verts[j])), 2 * Math.sqrt(6) / 3, 1e-9);
  assert(eq, '任意两顶点等距、棱长 2√6/3');
  assert(TETRA_EDGES.length === 6 && new Set(TETRA_EDGES.flat()).size === 4 && TETRA_EDGES.every(([i, j]) => i !== j), '6 棱覆盖 4 顶点两两连线');
  const n = unit([1, 1, 1]);
  assert(approx(signedDistance([0, 0, 0], [0, 0, 0], n, 0), 0) && approx(signedDistance(verts[0], [0, 0, 0], n, 0), 1, 1e-9), '有向距离 f=n·(P−center)−height');
  const sec = planeTetrahedronSection([0, 0, 0], 1, n, 0);
  assert(sec.ok && sec.points.length === 3, '法向 [1,1,1] 过中心截得三角形');
  const nw = tetrahedronSectionNewell(sec.points);
  assert(nw && approx(nw.area, 3 * Math.sqrt(3) / 8, 1e-9) && vecApprox(nw.n, n, 1e-9), 'Newell 面积 3√3/8、法向同截平面');
  assert(approx(tetrahedronSectionShoelace(sec.points, sec.center, sec.u, sec.v), nw.area, 1e-9), 'shoelace 二阶交叉一致');
  const sec2 = planeTetrahedronSection([0, 0, 0], 1, [1, 0, 0], 0);
  assert(sec2.ok && sec2.points.length === 4 && approx(tetrahedronSectionNewell(sec2.points).area, 2 / 3, 1e-9), '法向 [1,0,0] 过中心截得正方形 S=2/3');
  assert(approx(tetrahedronPerimeter(sec2.points), 4 * Math.sqrt(6) / 3, 1e-9), '正方形周长 4√6/3');
  assert(tetrahedronSectionNewell([[0, 0, 0], [1, 0, 0]]) === null, '退化多边形拒绝');
}

section('三、sectionTetrahedronGeometry 各教学案例');
{
  const g = sectionTetrahedronGeometry({});
  assert(g.ok && g.sides === 3 && approx(g.area, 3 * Math.sqrt(3) / 8, 1e-9) && approx(g.perimeter, 3 * Math.sqrt(6) / 2, 1e-9), '默认三角形 S=3√3/8 L=3√6/2');
  assert(approx(g.area2, g.area, 1e-9) && approx(g.volume, 8 * Math.sqrt(3) / 27, 1e-9), '面积双算与四面体体积 8√3/27');
  assert(approx(g.edge, 2 * Math.sqrt(6) / 3, 1e-9), '棱长 2√6/3');
}
{
  const g = sectionTetrahedronGeometry({ normal: [1, 0, 0] });
  assert(g.ok && g.sides === 4 && approx(g.area, 2 / 3, 1e-9) && approx(g.perimeter, 4 * Math.sqrt(6) / 3, 1e-9), '正方形中截面 S=2/3 L=4√6/3');
  assert(g.area > sectionTetrahedronGeometry({}).area, '正方形中截面是最大截面（面积大于默认三角形）');
}
{
  const g = sectionTetrahedronGeometry({ normal: [0, 0, 1], height: 0.2 });
  assert(g.ok && g.sides === 4 && g.area < 2 / 3, '平移截口缩小');
}
{
  const g = sectionTetrahedronGeometry({ normal: [0, 0, 1], point: [0, 0, 0] });
  assert(g.ok && g.sides === 4 && approx(g.area, 2 / 3, 1e-9), 'point 定面等价于 height=0');
}
{
  const g = sectionTetrahedronGeometry({ center: [1, 2, 3], radius: '2', normal: [1, 2, 3], height: 0.5 });
  assert(g.ok && g.radius === 2 && vecApprox(g.center, [1, 2, 3]) && g.sides >= 3, '数字字符串 + 平移中心 + 斜轴');
}
{
  const g = sectionTetrahedronGeometry({ normal: [1, 0, 0], radius: 2 });
  assert(g.ok && approx(g.volume, 64 * Math.sqrt(3) / 27, 1e-9) && approx(g.edge, 4 * Math.sqrt(6) / 3, 1e-9), '半径 2 体积与棱长随 r 放大');
}
{
  const g = sectionTetrahedronGeometry({});
  const n = g.normal, h = g.height, c = g.center, r = g.radius;
  const scale = Math.max(1, r, Math.abs(h), g.area, g.perimeter);
  const tol = 0.02 * scale;
  assert(g.points.every((p) => Math.abs(signedDistance(p, c, n, h)) <= tol), '每个截面顶点恒在截平面');
  const onEdge = (p) => TETRA_EDGES.some(([i, j]) => pointOnEdge(p, g.vertices[i], g.vertices[j], tol));
  assert(g.points.every(onEdge), '每个截面顶点恒在四面体某条棱上');
  assert(approx(g.area, g.area2, 1e-9), 'Newell 与 shoelace 面积双算一致');
  assert(g.points.length <= 4 && g.points.length >= 3, '截面边数在 3~4');
}

section('四、resolveSectionTetrahedron3D 图元 / 开关 / 标注 / 样式 / id 避让');
{
  const r = resolveSectionTetrahedron3D({});
  assert(r.ok && r.meta.itemCount === 17 && r.meta.segmentCount === 11 && r.meta.pointCount === 0 && r.meta.labelCount === 6, '默认 17 图元（6 棱 + 3 截面 + 2 辅助 + 6 标注）');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), '图元类型白名单');
  assert(r.items.every((it) => it.id && it.id.length <= 64), '所有 id 长度 ≤64');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, 'id 无重复');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('截面：三角形')), '截面边数标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('S截=')), '面积标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('d=')), '有向距离标注');
  assert(r.items.filter((it) => it.type === 'label' && /^[A-D]$/.test(it.text)).length === 3, '三角形截面 A/B/C 标注');
}
{
  const r = resolveSectionTetrahedron3D({ normal: [1, 0, 0] });
  assert(r.ok && r.meta.itemCount === 19 && r.items.filter((it) => it.type === 'label' && /^[A-D]$/.test(it.text)).length === 4, '正方形截面 A/B/C/D 标注');
}
{
  const r = resolveSectionTetrahedron3D({ asTetra: false, asNormal: false, asPerp: false, asPoints: true, labelSides: false, labelArea: false, labelDistance: false, labelVertices: false });
  assert(r.ok && r.meta.segmentCount === 3 && r.meta.pointCount === 3 && r.meta.labelCount === 0, '仅截面 + 顶点球的开关组合');
}
{
  const r = resolveSectionTetrahedron3D({ asTetra: false, asSection: false, asNormal: false, asPerp: false });
  assert(!r.ok, '四类线开关全关拒绝');
}
{
  const r = resolveSectionTetrahedron3D({ color: '#123456', tetraColor: '#abcdef', sectionColor: '#fedcba', normalColor: '#111111', labelColor: '#222222', opacity: 0.6 });
  assert(r.ok && r.meta.color === '#123456' && r.meta.tetraColor === '#abcdef' && r.meta.sectionColor === '#fedcba' && r.meta.labelColor === '#222222' && r.meta.opacity === 0.6, '样式与数字字符串');
}
{
  const state = { objects: [{ id: 'sot' }, { id: 'sot_tet0' }, { id: 'sot_tet0_2' }] };
  const r = resolveSectionTetrahedron3D({ id: 'sot' }, state);
  assert(r.ok && r.items[0].id === 'sot_tet0_3' && !r.items.some((it) => it.id === 'sot_tet0' || it.id === 'sot_tet0_2'), 'id 冲突避让');
  const longId = 'x'.repeat(64);
  const r2 = resolveSectionTetrahedron3D({ id: longId }, { objects: [{ id: longId }] });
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
    { asTetra: 'yes' }, { labelArea: 1 }, { color: 123 }, { opacity: 'x' },
    { asTetra: false, asSection: false, asNormal: false, asPerp: false },
    { id: 'bad id!' }, { normal: [0, 0, 1], height: 2 },
  ];
  let allRejected = true;
  for (const cmd of bad) {
    if (resolveSectionTetrahedron3D(cmd).ok) { allRejected = false; console.log('  未拒绝:', JSON.stringify(cmd)); }
  }
  assert(allRejected, `全部 ${bad.length} 类脏输入原子拒绝`);
}
{
  const cmd = Object.freeze({ normal: Object.freeze([1, 1, 1]) });
  const state = Object.freeze({ objects: Object.freeze([]) });
  const r = resolveSectionTetrahedron3D(cmd, state);
  assert(r.ok && r.items.length === 17, '冻结入参下仍正确产出、零副作用');
}

section('六、执行器集成 / 协议两侧一致性');
{
  const added = [];
  const api = { add: (o) => { added.push(o); return true; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectiontetrahedron3d', id: 'sot', asTetra: false, asNormal: false }], api);
  assert(res.length === 1 && res[0].ok && res[0].count === added.length, '执行器逐项落地');
  assert([...new Set(added.map((o) => o.type))].sort().join(',') === 'label,line', 'line + label 两类图元');
  assert(res[0].meta && res[0].meta.sides === 3 && approx(res[0].meta.area, 3 * Math.sqrt(3) / 8, 1e-3), '执行器回传 meta 读数');
}
{
  const api = { add: () => true, getState: () => ({ objects: [{ id: 'sot' }] }) };
  const res = applyBoard3DCommands([{ op: 'sectiontetrahedron3d', id: 'sot', asTetra: false, asNormal: false }], api);
  assert(res[0].ok && res[0].created.every((c) => c.id !== 'sot'), 'getState 已有 id 时避让');
}
{
  const api = { add: () => true, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'sectiontetrahedron3d', asTetra: false, asNormal: false }], api)[0].ok, 'getState 抛错降级为空场景、整批不中断');
}
{
  const api = { add: () => null, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectiontetrahedron3d', asTetra: false, asNormal: false }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length > 0, 'api.add 失败分项回报');
}
{
  const res = applyBoard3DCommands([{ op: 'point', x: 1, y: 2 }], { add: () => true, getState: () => ({}) });
  assert(res[0].ok === false && /3D 分支/.test(res[0].error), '2D 命令在 3D 执行器被拒绝');
}
assert(BOARD3D_SECTIONTETRAHEDRON_PROMPT_OPS.length === 1 && BOARD3D_SECTIONTETRAHEDRON_PROMPT_OPS[0] === 'sectiontetrahedron3d', '提示词 OPS 常量一致');
assert(BOARD3D_SECTIONTETRAHEDRON_PROMPT.includes('sectiontetrahedron3d') && BOARD3D_SECTIONTETRAHEDRON_PROMPT.includes('3~4 边') && BOARD3D_SECTIONTETRAHEDRON_PROMPT.includes('正方形中截面'), '提示词含命令与核心恒等式');
assert(isSectiontetrahedron3DIntent('平面截正四面体的截面') && isSectiontetrahedron3DIntent('画正四面体的中截面') && isSectiontetrahedron3DIntent('切一个四面体'), '立体专属词识别');
assert(!isSectiontetrahedron3DIntent('三角形面积') && !isSectiontetrahedron3DIntent('画一个正三角形') && !isSectiontetrahedron3DIntent('截一个正方体') && !isSectiontetrahedron3DIntent('四面体体积公式'), '2D / 单立体 / 纯公式不误切');
assert(!isSectiontetrahedron3DIntent(''), '空串不误判');
assert(resolveBoardMode({ detect3d: true }, '平面截正四面体的截面') === '3d', 'detect3d + 四面体截面意图 → 3D');
assert(resolveBoardMode({ detect3d: true }, '三角形面积') === '2d', 'detect3d + 2D 三角形仍 2D');
assert(resolveBoardMode({ message: '画四面体' }, '画四面体') === '2d', '未显式 detect3d 保持 2D 主干');

section('七、协作铁律与硬约束静态复核');
{
  const headPrompt = readHead('ai/board-prompt.js');
  const nowPrompt = read('ai/board-prompt.js');
  assert(nowPrompt.startsWith(headPrompt), '共享提示词文件对 HEAD 纯追加、零覆盖');
  assert(nowPrompt.lastIndexOf('BOARD3D_SECTIONTETRAHEDRON_PROMPT') > nowPrompt.lastIndexOf('BOARD3D_SECTIONOCTAHEDRON_PROMPT'), '新段追加在既有段之后');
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
  assert(html.includes('sectiontetrahedron3d'), '命令面板含新命令');
  assert(html.includes('"three": "./libs/three/three.module.min.js"'), '本地 Three.js 引用未动');
}
for (const f of ['editor.html', 'js/editor.js', 'js/workbench.js', 'js/board.js', 'js/executor.js']) {
  assert(readHead(f) === read(f), `${f} 本轮零改动（旧 appId 路径与 2D 主干保留）`);
}
{
  const list = read('docs/3D画板回归用例清单.md');
  assert(list.includes('D56') && list.includes('sectiontetrahedron3d'), '回归清单已登记 D56');
}

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
