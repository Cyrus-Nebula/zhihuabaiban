/**
 * 五种柏拉图立体截面对照表命令（sectionplatonic3d · D59）无头回归。
 *
 * 覆盖：常量与历史契约、五种立体规格（V−E+F=2 / 棱长 / 体积）、
 *       platonicSectionCompare（默认 [1,1,1] 与 [0,0,1]、point 定面、
 *        数字字符串、半径缩放、面积双算、交点恒在截平面 / 棱上、脏输入拒绝）、
 *       resolvePlatonicSection3D（并排布局、开关组合、五类标注、样式、
 *        64 字符 id 避让、深度只读）、执行器集成（逐项落地、id 冲突、
 *        getState 缺失 / 抛错降级、api 部分失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_sectionplatonic.mjs
 */
import {
  BOARD3D_SECTIONPLATONIC_PROMPT, BOARD3D_SECTIONPLATONIC_PROMPT_OPS,
  isSectionplatonic3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_SECTIONPLATONIC_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  PLATONIC_KINDS, SECTIONPLATONIC3D_RADIUS_MIN, SECTIONPLATONIC3D_RADIUS_MAX,
  SECTIONPLATONIC3D_VERTEX_SIZE_DEFAULT, SECTIONPLATONIC3D_MAX_SEGMENTS,
  SECTIONPLATONIC3D_RADIUS_DEFAULT, SECTIONPLATONIC3D_DEFAULT_NORMAL,
  SECTIONPLATONIC3D_HEIGHT_DEFAULT, SECTIONPLATONIC3D_DEFAULT_CENTER,
  num, platonicSectionCompare, resolvePlatonicSection3D,
} from '../js/board3d-platonic-section.js';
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

section('一、常量与历史契约（7~58 条逐字不变）');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 59 && BOARD3D_ALL_CMDS[58] === 'sectionplatonic3d', 'canonical 注册表第 59 条为 sectionplatonic3d');
assert(BOARD3D_SECTIONPLATONIC_OPS.length === 1 && BOARD3D_SECTIONPLATONIC_OPS[0] === 'sectionplatonic3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('sectionplatonic3d')), '新命令未并入任何历史冻结前缀');
assert(PLATONIC_KINDS.length === 5 && PLATONIC_KINDS.join(',') === 'tetra,cube,octa,dodeca,icosa', '五种柏拉图立体种类');
assert(SECTIONPLATONIC3D_RADIUS_MIN === 0.01 && SECTIONPLATONIC3D_RADIUS_MAX === 10000 && SECTIONPLATONIC3D_MAX_SEGMENTS === 4096, '半径边界与线段上限');
assert(SECTIONPLATONIC3D_VERTEX_SIZE_DEFAULT === 0.1 && SECTIONPLATONIC3D_RADIUS_DEFAULT === 1 && SECTIONPLATONIC3D_HEIGHT_DEFAULT === 0, '默认值');
assert(vecApprox(SECTIONPLATONIC3D_DEFAULT_NORMAL, [1, 1, 1]) && vecApprox(SECTIONPLATONIC3D_DEFAULT_CENTER, [0, 0, 0]), '默认法向与中心');
assert(num('1.5') === 1.5 && num('abc') === null && num(NaN) === null && num(Infinity) === null, 'num 严格有限数');

section('二、对照解：默认 [1,1,1] 过中心（五种截口）');
const g = platonicSectionCompare({});
assert(g.ok === true, '默认对照解成功');
assert(g.rows && g.rows.length === 5, '五行五种立体');
assert(g.rows.map((r) => r.kind).join(',') === PLATONIC_KINDS.join(','), '行序固定');
const byKind = Object.fromEntries(g.rows.map((r) => [r.kind, r]));
assert(byKind.tetra.sides === 3 && approx(byKind.tetra.normArea, 0.649519, 1e-3), '四面体三角形 S/R²≈0.64952');
assert(byKind.cube.sides === 6 && approx(byKind.cube.normArea, Math.sqrt(3), 1e-3), '正方体正六边形 S/R²=√3≈1.73205');
assert(byKind.octa.sides === 6 && approx(byKind.octa.normArea, 3 * Math.sqrt(3) / 4, 1e-3), '八面体正六边形 S/R²=3√3/4≈1.29904');
assert(byKind.dodeca.sides === 6 && approx(byKind.dodeca.normArea, 2.2672839, 1e-3), '十二面体六边形 S/R²≈2.26728');
assert(byKind.icosa.sides === 12 && approx(byKind.icosa.normArea, 2.32379, 1e-3), '二十面体十二边形 S/R²≈2.32379');
for (const r of g.rows) {
  assert(r.euler === 2, `${r.name} 欧拉公式 V−E+F=2`);
  assert(approx(r.area, r.area2, 1e-9), `${r.name} Newell 与 shoelace 面积双算一致`);
  assert(r.area > 0 && r.perimeter > 0 && r.vertices.length === r.vertexCount, `${r.name} 面积/周长/顶点数合法`);
  assert(r.edges.length === r.edgeCount && r.section.length === r.sides, `${r.name} 棱数与截口边数一致`);
  assert(r.section.every((p) => approx(dot(r.normal, p) - r.height, 0, 0.02)), `${r.name} 截口点恒在截平面`);
  assert(approx(r.normArea, r.area / (g.radius * g.radius), 1e-9) && approx(r.normPerimeter, r.perimeter / g.radius, 1e-9), `${r.name} 归一化读数自洽`);
  assert(Number.isFinite(r.volume) && r.volume > 0 && Number.isFinite(r.edgeLength) && r.edgeLength > 0, `${r.name} 体积与棱长为正`);
}
assert(approx(byKind.tetra.edgeLength, 2 * Math.sqrt(6) / 3, 1e-6) && approx(byKind.tetra.volume, 8 * Math.sqrt(3) / 27, 1e-6), '四面体棱长与体积公式');
assert(approx(byKind.cube.edgeLength, 2 / Math.sqrt(3), 1e-6) && approx(byKind.cube.volume, 8 * Math.sqrt(3) / 9, 1e-6), '正方体棱长与体积公式');
assert(approx(byKind.octa.edgeLength, Math.sqrt(2), 1e-6) && approx(byKind.octa.volume, 4 / 3, 1e-6), '八面体棱长与体积公式');
assert(approx(byKind.dodeca.edgeLength, 2 / (((1 + Math.sqrt(5)) / 2) * Math.sqrt(3)), 1e-6), '十二面体棱长公式');
assert(approx(byKind.icosa.edgeLength, 4 / Math.sqrt(10 + 2 * Math.sqrt(5)), 1e-6), '二十面体棱长公式');

section('三、对照解：水平截平面 / 缩放 / point / 数字字符串');
const gz = platonicSectionCompare({ normal: [0, 0, 1], height: 0 });
assert(gz.ok, '水平法向对照解成功');
const bz = Object.fromEntries(gz.rows.map((r) => [r.kind, r]));
assert(bz.tetra.sides === 4 && approx(bz.tetra.normArea, 2 / 3, 1e-3), '水平截四面体正方形 S/R²=2/3');
assert(bz.cube.sides === 4 && approx(bz.cube.normArea, 4 / 3, 1e-3), '水平截正方体正方形 S/R²=4/3');
assert(bz.octa.sides === 4 && approx(bz.octa.normArea, 2, 1e-3), '水平截八面体正方形 S/R²=2');
assert(bz.dodeca.sides === 6 && bz.icosa.sides === 6, '水平截十二/二十面体均为六边形');
const g2 = platonicSectionCompare({ radius: 2 });
assert(g2.ok, '半径 2 对照解成功');
for (let i = 0; i < 5; i++) {
  assert(approx(g2.rows[i].area, g.rows[i].area * 4, 1e-3), `${g.rows[i].name} 面积随 R² 放大`);
  assert(approx(g2.rows[i].perimeter, g.rows[i].perimeter * 2, 1e-3), `${g.rows[i].name} 周长随 R 线性放大`);
  assert(approx(g2.rows[i].volume, g.rows[i].volume * 8, 1e-3), `${g.rows[i].name} 体积随 R³ 放大`);
  assert(approx(g2.rows[i].normArea, g.rows[i].normArea, 1e-6), `${g.rows[i].name} 归一化面积与缩放无关`);
}
const gp = platonicSectionCompare({ normal: [1, 2, 3], point: [2, -1, 0] });
assert(gp.ok && approx(gp.height, 0, 1e-9), 'point 定面：点落在法向垂面时 height=0');
const gs = platonicSectionCompare({ radius: '1.5', height: '0', normal: [1, 1, 1] });
assert(gs.ok && approx(gs.radius, 1.5, 1e-9), 'radius / height 支持数字字符串');
const gh = platonicSectionCompare({ height: 0.5 });
assert(gh.ok && gh.rows.every((r) => r.section.every((p) => approx(dot(gh.normal, p) - gh.height, 0, 0.03))), '非零 height 时五个截口仍恒在截平面');

section('四、脏输入原子拒绝');
const bad = [
  { center: [1, 2] }, { center: 'x' }, { normal: [0, 0, 0] }, { normal: [1, 2] },
  { radius: 0 }, { radius: -1 }, { radius: 10001 }, { radius: 'abc' },
  { height: 10001 }, { height: NaN }, { point: [1, 2] }, { point: 'bad' },
];
for (const c of bad) assert(platonicSectionCompare(c).ok === false, '拒绝脏输入 ' + JSON.stringify(c));
assert(platonicSectionCompare(null).ok === false && platonicSectionCompare([]).ok === false && platonicSectionCompare('x').ok === false, '非对象命令拒绝');

section('五、图元解析：布局 / 开关 / 标注 / 样式 / id');
const r0 = resolvePlatonicSection3D({});
assert(r0.ok, '默认图元解析成功');
assert(r0.meta.rowCount === 5 && r0.meta.rows.length === 5, 'meta 含五行读数');
assert(r0.meta.segmentCount === 128 && r0.meta.labelCount === 6 && r0.meta.itemCount === 134 && r0.meta.pointCount === 0, '默认 128 线 + 6 标签 = 134 图元');
assert(r0.items.every((it) => it.id && it.type && Array.isArray(it.pos) && it.pos.length === 3), '每个图元 id/type/pos 合法');
assert(new Set(r0.items.map((it) => it.id)).size === r0.items.length, '图元 id 全局唯一');
assert(r0.meta.rows.every((r) => typeof r.name === 'string' && typeof r.normArea === 'number' && r.euler === 2), 'meta 行读数完整');
const xPositions = r0.meta.spacing;
assert(approx(xPositions, 3.4, 1e-9), '默认并排间距 3.4·radius');
const r1 = resolvePlatonicSection3D({ asSolids: false, asPerp: false, asPoints: true, labelVertices: true, labelEuler: true });
assert(r1.ok && r1.meta.segmentCount === 33 && r1.meta.pointCount > 0 && r1.meta.itemCount < r0.meta.itemCount, '仅截面环 + 顶点小球开关生效');
assert(r1.meta.labelCount >= 5, '顶点/欧拉标注已生成');
const labels = r1.items.filter((it) => it.type === 'label').map((it) => it.text).join('|');
assert(labels.includes('V−E+F=2') && labels.includes('柏拉图立体截面对照') && labels.includes('S/R²='), '五类标注齐备');
const r2 = resolvePlatonicSection3D({ asSolids: false, asSection: false, asPerp: false, asTable: false });
assert(r2.ok === false, '四类输出全关原子拒绝');
const r3 = resolvePlatonicSection3D({ color: '#111111', solidColor: '#222222', sectionColor: '#333333', axisColor: '#444444', labelColor: '#555555', opacity: '0.8' });
assert(r3.ok && r3.meta.color === '#111111' && r3.meta.solidColor === '#222222' && r3.meta.sectionColor === '#333333' && r3.meta.axisColor === '#444444' && r3.meta.labelColor === '#555555', '样式覆盖生效');
const r4 = resolvePlatonicSection3D({ spacing: 5, vertexSize: 0.25, id: 'mycompare' });
assert(r4.ok && approx(r4.meta.spacing, 5, 1e-9) && r4.items.every((it) => it.id.startsWith('mycompare')), 'spacing / vertexSize / id 前缀生效');
{
  const longId = 'x'.repeat(64);
  const r5 = resolvePlatonicSection3D({ id: longId, asPoints: true });
  assert(r5.ok && r5.items.every((it) => it.id.length <= 64), '64 字符长 id 不死循环且不超长');
}
{
  const st = { objects: [{ id: 'spl' }, { id: 'spl_tetra_e0' }] };
  const r6 = resolvePlatonicSection3D({}, st);
  assert(r6.ok && r6.items.every((it) => it.id !== 'spl' && it.id !== 'spl_tetra_e0'), '按 state 现有 id 自动避让');
}
for (const c of [
  { id: 'bad id' }, { id: 123 }, { vertexSize: 0 }, { vertexSize: 2 }, { vertexSize: 'x' },
  { spacing: 0 }, { spacing: -1 }, { spacing: 'bad' }, { asSolids: 'yes' }, { labelArea: 1 },
  { color: 123 }, { opacity: 'bad' },
]) assert(resolvePlatonicSection3D(c).ok === false, 'resolve 拒绝 ' + JSON.stringify(c));
{
  const cmd = { radius: 1, normal: [1, 1, 1] };
  const st = { objects: [{ id: 'a' }] };
  const cmd0 = JSON.stringify(cmd), st0 = JSON.stringify(st);
  resolvePlatonicSection3D(cmd, st);
  assert(JSON.stringify(cmd) === cmd0 && JSON.stringify(st) === st0, 'resolve 全程只读入参');
}

section('六、执行器集成');
{
  const added = [];
  const api = { add: (o) => { added.push(o); return true; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectionplatonic3d' }], api);
  assert(res.length === 1 && res[0].ok && res[0].count === added.length, '执行器逐项落地');
  assert([...new Set(added.map((o) => o.type))].sort().join(',') === 'label,line', 'line + label 两类图元');
  assert(res[0].meta && res[0].meta.rowCount === 5 && approx(res[0].meta.rows[2].normArea, 1.29904, 1e-3), '执行器回传五行 meta 读数');
}
{
  const api = { add: () => true, getState: () => ({ objects: [{ id: 'spl' }] }) };
  const res = applyBoard3DCommands([{ op: 'sectionplatonic3d', id: 'spl' }], api);
  assert(res[0].ok && res[0].created.every((c) => c.id !== 'spl'), 'getState 已有 id 时避让');
}
{
  const api = { add: () => true, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'sectionplatonic3d' }], api)[0].ok, 'getState 抛错降级为空场景、整批不中断');
}
{
  const api = { add: () => null, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectionplatonic3d' }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length > 0, 'api.add 失败分项回报');
}
{
  const res = applyBoard3DCommands([{ op: 'point', x: 1, y: 2 }], { add: () => true, getState: () => ({}) });
  assert(res[0].ok === false && /3D 分支/.test(res[0].error), '2D 命令在 3D 执行器被拒绝');
}

section('七、协议两侧一致性与 2D 隔离');
assert(BOARD3D_SECTIONPLATONIC_PROMPT_OPS.length === 1 && BOARD3D_SECTIONPLATONIC_PROMPT_OPS[0] === 'sectionplatonic3d', '提示词 OPS 常量一致');
assert(BOARD3D_SECTIONPLATONIC_PROMPT.includes('sectionplatonic3d') && BOARD3D_SECTIONPLATONIC_PROMPT.includes('S/radius²') && BOARD3D_SECTIONPLATONIC_PROMPT.includes('V−E+F=2'), '提示词含命令与核心恒等式');
assert(isSectionplatonic3DIntent('五种柏拉图立体截面对照表') && isSectionplatonic3DIntent('画五种正多面体的截面对照') && isSectionplatonic3DIntent('五种立体的截面'), '立体专属词识别');
assert(!isSectionplatonic3DIntent('正五边形面积') && !isSectionplatonic3DIntent('黄金比') && !isSectionplatonic3DIntent('截一个正方体') && !isSectionplatonic3DIntent('正十二面体体积公式') && !isSectionplatonic3DIntent('平面截正二十面体'), '2D / 单立体 / 纯公式不误切');
assert(!isSectionplatonic3DIntent(''), '空串不误判');
assert(resolveBoardMode({ detect3d: true }, '五种柏拉图立体截面对照表') === '3d', 'detect3d + 对照表意图 → 3D');
assert(resolveBoardMode({ detect3d: true }, '正五边形面积') === '2d', 'detect3d + 2D 正五边形仍 2D');
assert(resolveBoardMode({ message: '画五种立体' }, '画五种立体') === '2d', '未显式 detect3d 保持 2D 主干');

section('八、协作铁律与硬约束静态复核');
{
  const headPrompt = readHead('ai/board-prompt.js');
  const nowPrompt = read('ai/board-prompt.js');
  assert(nowPrompt.startsWith(headPrompt), '共享提示词文件对 HEAD 纯追加、零覆盖');
  assert(nowPrompt.lastIndexOf('BOARD3D_SECTIONPLATONIC_PROMPT') > nowPrompt.lastIndexOf('BOARD3D_SECTIONDODECAHEDRON_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes('sectionplatonic3d'), '命令面板含新命令');
  assert(n.join('\n').includes('"three": "./libs/three/three.module.min.js"'), '本地 Three.js 引用未动');
}
for (const f of ['editor.html', 'js/editor.js', 'js/workbench.js', 'js/board.js', 'js/executor.js']) {
  assert(readHead(f) === read(f), `${f} 本轮零改动（旧 appId 路径与 2D 主干保留）`);
}
{
  const list = read('docs/3D画板回归用例清单.md');
  assert(list.includes('D59') && list.includes('sectionplatonic3d'), '回归清单已登记 D59');
}

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
