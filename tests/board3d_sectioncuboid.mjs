/**
 * 3D 平面截正方体 / 长方体截面命令（sectioncuboid3d · D54）无头回归。
 *
 * 覆盖：num / parseCuboidPoint / cuboidVertices / signedDistance / planeCuboidSection /
 *       cuboidSectionNewell / cuboidSectionShoelace / cuboidPerimeter /
 *       sectionCuboidGeometry 纯函数 /
 *       resolveSectionCuboid3D（默认正六边形 / 三角形 / 水平正方形 / 长方体 point 定面 /
 *        交点恒在截平面且恒在棱上 / Newell 与 shoelace 面积双算一致 / 开关组合 /
 *        标注 / 样式 / id 避让与 64 字符边界 / 各类脏输入原子拒绝 / 深度只读性）、
 *       执行器集成（逐项落地、id 冲突避让、getState 缺失 / 抛错降级、
 *       api 部分失败分项、2D 隔离、历史契约长度）、
 *       共享文件协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_sectioncuboid.mjs
 */
import {
  BOARD3D_SECTIONCUBOID_PROMPT, BOARD3D_SECTIONCUBOID_PROMPT_OPS,
  isSectioncuboid3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS, BOARD3D_COMPLETE_OPS,
  BOARD3D_COMPLETE2_OPS, BOARD3D_COMPLETE3_OPS, BOARD3D_COMPLETE4_OPS, BOARD3D_COMPLETE5_OPS,
  BOARD3D_COMPLETE6_OPS, BOARD3D_COMPLETE7_OPS, BOARD3D_COMPLETE8_OPS, BOARD3D_COMPLETE9_OPS,
  BOARD3D_COMPLETE10_OPS, BOARD3D_COMPLETE11_OPS, BOARD3D_COMPLETE12_OPS, BOARD3D_COMPLETE13_OPS,
  BOARD3D_COMPLETE14_OPS, BOARD3D_COMPLETE15_OPS, BOARD3D_COMPLETE16_OPS, BOARD3D_COMPLETE17_OPS,
  BOARD3D_COMPLETE18_OPS, BOARD3D_COMPLETE19_OPS, BOARD3D_COMPLETE20_OPS, BOARD3D_COMPLETE21_OPS,
  BOARD3D_COMPLETE22_OPS, BOARD3D_COMPLETE23_OPS, BOARD3D_COMPLETE24_OPS, BOARD3D_COMPLETE25_OPS,
  BOARD3D_COMPLETE26_OPS, BOARD3D_COMPLETE27_OPS, BOARD3D_COMPLETE28_OPS, BOARD3D_COMPLETE29_OPS,
  BOARD3D_COMPLETE30_OPS, BOARD3D_COMPLETE31_OPS, BOARD3D_COMPLETE32_OPS, BOARD3D_COMPLETE33_OPS,
  BOARD3D_COMPLETE34_OPS, BOARD3D_COMPLETE35_OPS, BOARD3D_COMPLETE36_OPS, BOARD3D_COMPLETE37_OPS,
  BOARD3D_COMPLETE38_OPS, BOARD3D_COMPLETE39_OPS, BOARD3D_COMPLETE40_OPS, BOARD3D_COMPLETE41_OPS,
  BOARD3D_COMPLETE42_OPS, BOARD3D_SECTIONPYRAMID_OPS, BOARD3D_COMPLETE43_OPS,
  BOARD3D_SECTIONPRISM_OPS, BOARD3D_COMPLETE44_OPS,
  BOARD3D_SECTIONCUBOID_OPS, BOARD3D_COMPLETE45_OPS,
} from '../js/board3d-executor.js';
import {
  SECTIONCUBOID3D_SIZE_MIN, SECTIONCUBOID3D_SIZE_MAX, SECTIONCUBOID3D_VERTEX_SIZE_DEFAULT,
  SECTIONCUBOID3D_MAX_SEGMENTS, SECTIONCUBOID3D_DEFAULT_SIZE, SECTIONCUBOID3D_DEFAULT_NORMAL,
  SECTIONCUBOID3D_SIDES_MIN, SECTIONCUBOID3D_SIDES_MAX, BOX_EDGES,
  num, parseCuboidPoint, cuboidVertices, signedDistance, planeCuboidSection,
  cuboidSectionNewell, cuboidSectionShoelace, cuboidPerimeter,
  sectionCuboidGeometry, resolveSectionCuboid3D,
} from '../js/board3d-sectioncuboid.js';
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

section('一、常量与历史契约（7~53 条逐字不变）');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
const history = [
  BOARD3D_COMPLETE_OPS, BOARD3D_COMPLETE2_OPS, BOARD3D_COMPLETE3_OPS, BOARD3D_COMPLETE4_OPS,
  BOARD3D_COMPLETE5_OPS, BOARD3D_COMPLETE6_OPS, BOARD3D_COMPLETE7_OPS, BOARD3D_COMPLETE8_OPS,
  BOARD3D_COMPLETE9_OPS, BOARD3D_COMPLETE10_OPS, BOARD3D_COMPLETE11_OPS, BOARD3D_COMPLETE12_OPS,
  BOARD3D_COMPLETE13_OPS, BOARD3D_COMPLETE14_OPS, BOARD3D_COMPLETE15_OPS, BOARD3D_COMPLETE16_OPS,
  BOARD3D_COMPLETE17_OPS, BOARD3D_COMPLETE18_OPS, BOARD3D_COMPLETE19_OPS, BOARD3D_COMPLETE20_OPS,
  BOARD3D_COMPLETE21_OPS, BOARD3D_COMPLETE22_OPS, BOARD3D_COMPLETE23_OPS, BOARD3D_COMPLETE24_OPS,
  BOARD3D_COMPLETE25_OPS, BOARD3D_COMPLETE26_OPS, BOARD3D_COMPLETE27_OPS, BOARD3D_COMPLETE28_OPS,
  BOARD3D_COMPLETE29_OPS, BOARD3D_COMPLETE30_OPS, BOARD3D_COMPLETE31_OPS, BOARD3D_COMPLETE32_OPS,
  BOARD3D_COMPLETE33_OPS, BOARD3D_COMPLETE34_OPS, BOARD3D_COMPLETE35_OPS, BOARD3D_COMPLETE36_OPS,
  BOARD3D_COMPLETE37_OPS, BOARD3D_COMPLETE38_OPS, BOARD3D_COMPLETE39_OPS, BOARD3D_COMPLETE40_OPS,
  BOARD3D_COMPLETE41_OPS, BOARD3D_COMPLETE42_OPS,
];
assert(history.length === 42 && history.every((ops, i) => ops.length === 10 + i), 'COMPLETE1~42 长度 10~51 逐字不变');
assert(BOARD3D_SECTIONPYRAMID_OPS.length === 1 && BOARD3D_COMPLETE43_OPS.length === 52, 'D52 契约常量逐字不变');
assert(BOARD3D_SECTIONPRISM_OPS.length === 1 && BOARD3D_COMPLETE44_OPS.length === 53, 'D53 契约常量逐字不变');
assert(BOARD3D_SECTIONCUBOID_OPS.length === 1 && BOARD3D_SECTIONCUBOID_OPS[0] === 'sectioncuboid3d', '新命令独立成组');
assert(BOARD3D_COMPLETE45_OPS.length === 54 && BOARD3D_COMPLETE45_OPS.includes('sectioncuboid3d'), 'COMPLETE45=54 条');
assert(!history.some((ops) => ops.includes('sectioncuboid3d')) && !BOARD3D_COMPLETE44_OPS.includes('sectioncuboid3d'), '新命令未并入任何历史契约常量');
assert(SECTIONCUBOID3D_SIDES_MIN === 3 && SECTIONCUBOID3D_SIDES_MAX === 6 && BOX_EDGES.length === 12, '截面边数边界与长方体 12 棱');
assert(SECTIONCUBOID3D_SIZE_MIN === 0.01 && SECTIONCUBOID3D_SIZE_MAX === 10000 && SECTIONCUBOID3D_MAX_SEGMENTS === 4096, '尺寸边界与线段上限');
assert(SECTIONCUBOID3D_VERTEX_SIZE_DEFAULT === 0.1 && vecApprox(SECTIONCUBOID3D_DEFAULT_SIZE, [2, 2, 2]) && vecApprox(SECTIONCUBOID3D_DEFAULT_NORMAL, [1, 1, 1]), '默认值');

section('二、纯函数：num / 点解析 / 8 顶点 / 有向距离 / 12 棱求交 / Newell / shoelace / 周长');
assert(num(1.5) === 1.5 && num('2.5') === 2.5 && num('') === null && num(null) === null && num(NaN) === null && num(Infinity) === null, 'num 严格有限数');
assert(vecApprox(parseCuboidPoint([1, '2', 3]), [1, 2, 3]) && parseCuboidPoint([1, 2]) === null && parseCuboidPoint(['x', 2, 3]) === null, 'parseCuboidPoint 点解析');
{
  const verts = cuboidVertices([0, 0, 0], [2, 2, 2]);
  assert(verts.length === 8 && verts.every((v) => v.every((c) => Math.abs(c) === 1)), '默认正方体 8 顶点在 ±1');
  const n = unit([1, 1, 1]);
  assert(approx(signedDistance([1, 1, 1], [0, 0, 0], n, 0), Math.sqrt(3)) && approx(signedDistance([0, 0, 0], [0, 0, 0], n, 0), 0), '有向距离 f=n·(P−center)−height');
  const sec = planeCuboidSection([0, 0, 0], [2, 2, 2], n, 0);
  assert(sec.ok && sec.points.length === 6, '体对角垂面过中心截得六边形');
  const nw = cuboidSectionNewell(sec.points);
  assert(nw && approx(nw.area, 3 * Math.sqrt(3), 1e-6) && vecApprox(nw.n, n, 1e-6), 'Newell 面积 3√3、法向与截平面同向');
  const sh = cuboidSectionShoelace(sec.points, sec.center, sec.u, sec.v);
  assert(approx(sh, nw.area, 1e-9), 'shoelace 与 Newell 面积一致');
  assert(approx(cuboidPerimeter(sec.points), 6 * Math.SQRT2, 1e-6), '六边形周长 6√2');
  for (const p of sec.points) {
    assert(approx(dot(sub(p, [0, 0, 0]), n), 0, 1e-6), '交点恒在截平面 n·(P−center)=0');
    const bd = [0, 1, 2].filter((i) => approx(Math.abs(Math.abs(p[i]) - 1), 0, 1e-6)).length;
    assert(bd >= 2, '交点至少两坐标在 ±1（恒在棱上）');
  }
  assert(cuboidSectionNewell([[0, 0, 0], [1, 0, 0]]) === null, '退化多边形拒绝');
}
assert(!planeCuboidSection([0, 0, 0], [2, 2, 2], [0, 0, 1], 5).ok, '平面与长方体不相交拒绝');
assert(!planeCuboidSection([0, 0, 0], [2, 2, 2], [0, 0, 1], 1).ok, '平面与顶面重合（截面退化）拒绝');

section('三、sectionCuboidGeometry：解析解与守恒');
{
  const g = sectionCuboidGeometry({});
  assert(g.ok && g.sides === 6 && g.sidesName === '六边形' && approx(g.area, 3 * Math.sqrt(3), 1e-6), '默认正六边形 S=3√3');
  assert(approx(g.perimeter, 6 * Math.SQRT2, 1e-6) && approx(g.volume, 8), '默认周长 6√2、长方体体积 8');
  assert(approx(g.area, g.area2, 1e-9), '面积双算守恒');
  assert(approx(dot(g.normal, g.normal), 1, 1e-9), '法向已单位化');
}
{
  const g = sectionCuboidGeometry({ normal: [1, 1, 1], height: 0.9 });
  assert(g.ok && g.sides === 3 && g.sidesName === '三角形', '靠近顶点截得三角形');
  assert(g.area > 0 && approx(g.area, g.area2, 1e-9), '三角形面积双算守恒');
}
{
  const g = sectionCuboidGeometry({ normal: [0, 0, 1], height: 0 });
  assert(g.ok && g.sides === 4 && approx(g.area, 4, 1e-6) && approx(g.perimeter, 8, 1e-6), '水平截得正方形 S=4、L=8');
}
{
  const g = sectionCuboidGeometry({ size: [4, 3, 2], point: [0, 0, 0.5] });
  assert(g.ok && approx(g.height, 0.5 / Math.sqrt(3), 1e-6) && g.sides >= 3 && g.sides <= 6, '长方体 + point 定面（height=n·(point−center)）');
  assert(approx(g.area, g.area2, 1e-9) && approx(g.volume, 24), '长方体面积守恒与体积 24');
}
{
  const g = sectionCuboidGeometry({ normal: [1, 1, 1], height: '0' });
  assert(g.ok && g.sides === 6, '数字字符串 height 容错');
}
{
  const g = sectionCuboidGeometry({ normal: ['1', '1', '1'], height: '0' });
  assert(g.ok && g.sides === 6, '数字字符串 normal 分量容错');
}
assert(!sectionCuboidGeometry({ size: [2, 2, 0] }).ok, 'size 分量=0 拒绝');
assert(!sectionCuboidGeometry({ size: [2, 2] }).ok, 'size 非三元组拒绝');
assert(!sectionCuboidGeometry({ normal: [0, 0, 0] }).ok, 'normal 零向量拒绝');
assert(!sectionCuboidGeometry({ height: 5 }).ok, '不相交拒绝');
assert(!sectionCuboidGeometry({ height: 'x' }).ok, 'height 非数字拒绝');

section('四、resolveSectionCuboid3D：图元 / 开关 / 标注 / 样式 / 只读');
{
  const r = resolveSectionCuboid3D({ id: 'scb' }, { objects: [] });
  assert(r.ok && r.items.length === 29, '默认产出：12 棱 + 6 截面 + 1 法向 + 1 垂线 + 9 标注 = 29');
  assert(r.items.filter((i) => i.type === 'line').length === 20 && r.items.filter((i) => i.type === 'label').length === 9, '线段与标注数量');
  assert(r.meta.pointCount === 0 && r.meta.sides === 6 && r.meta.sidesName === '六边形', '默认不出小球 / 六边形 meta');
  assert(approx(r.meta.area, 3 * Math.sqrt(3), 1e-3) && approx(r.meta.perimeter, 6 * Math.SQRT2, 1e-3), 'meta 面积/周长读数');
}
{
  const r = resolveSectionCuboid3D({ asBox: false, asNormal: false, asPerp: false, asPoints: true }, { objects: [] });
  assert(r.ok && r.items.filter((i) => i.type === 'point').length === 6, '六边形截面顶点小球 6 个');
  assert(r.items.filter((i) => i.type === 'line').length === 6, '只留截面环 6 段');
}
{
  const labels = resolveSectionCuboid3D({ asBox: false, asNormal: false, asPerp: false, labelSides: false, labelArea: false, labelPerimeter: false, labelDistance: false, labelVertices: false }).items.filter((i) => i.type === 'label').map((i) => i.text);
  assert(labels.length === 0, '标注开关可全关');
  const labels2 = resolveSectionCuboid3D({ asBox: false, asNormal: false, asPerp: false }).items.filter((i) => i.type === 'label').map((i) => i.text);
  assert(labels2.some((t) => t.includes('截面：')) && labels2.some((t) => t.includes('S截=')) && labels2.some((t) => t.includes('d=')) && ['A', 'B', 'C', 'D', 'E', 'F'].every((v) => labels2.includes(v)), '边数/面积/距离/顶点标注齐全');
  const labels3 = resolveSectionCuboid3D({ asBox: false, asNormal: false, asPerp: false, labelPerimeter: true }).items.filter((i) => i.type === 'label').map((i) => i.text);
  assert(labels3.some((t) => t.includes('L截=')), '周长标注开关');
}
{
  const r = resolveSectionCuboid3D({ id: 'x'.repeat(64) }, { objects: [{ id: 'x'.repeat(64) }] });
  assert(r.ok && r.items.every((i) => i.id.length <= 64 && i.id !== 'x'.repeat(64)), 'id 避让与 64 字符边界');
}
{
  const cmd = Object.freeze({ id: 'scb', size: Object.freeze([2, 2, 2]), normal: Object.freeze([1, 1, 1]), height: 0 });
  const state = Object.freeze({ objects: Object.freeze([]) });
  const before = JSON.stringify(cmd);
  const r = resolveSectionCuboid3D(cmd, state);
  assert(r.ok && JSON.stringify(cmd) === before && JSON.stringify(state) === '{"objects":[]}', '冻结命令与 state 不被修改');
  r.items[0].id = 'mutated';
  assert(cmd.id === 'scb', '输出与入参无引用 Sharing');
}
assert(!!resolveSectionCuboid3D({ color: '#fff', sectionColor: '#abc', opacity: '0.7' }).ok, '合法颜色字符串与 opacity 通过');

section('五、脏输入原子拒绝');
{
  const bad = [
    { center: [0, 0] }, { center: ['x', 0, 0] },
    { size: [2, 2, 0] }, { size: [2, 2] }, { size: ['x', 2, 2] }, { size: [2, 2, Infinity] }, { size: [2, 2, NaN] },
    { normal: [0, 0, 0] }, { normal: [1, 2] }, { normal: ['x', 0, 1] },
    { point: [0, 0] }, { point: ['x', 0, 0] },
    { height: 5 }, { height: -5 }, { height: 'x' },
    { vertexSize: 0 }, { vertexSize: 2 }, { vertexSize: 'x' },
    { asBox: 'yes' }, { labelSides: 1 },
    { asBox: false, asSection: false, asNormal: false, asPerp: false },
    { color: 123 }, { boxColor: [], opacity: 'x' },
    { id: 'bad id!' }, { id: 'x'.repeat(65) },
  ];
  let allRejected = true;
  for (const cmd of bad) {
    const r = resolveSectionCuboid3D(cmd);
    if (r.ok) { allRejected = false; console.log('  未拒绝:', JSON.stringify(cmd)); }
  }
  assert(allRejected, `全部 ${bad.length} 类脏输入原子拒绝`);
  assert(!resolveSectionCuboid3D(null).ok && !resolveSectionCuboid3D([]).ok, '空命令/数组拒绝');
}

section('六、执行器集成 / 协议两侧一致性');
{
  const added = [];
  const api = { add: (o) => { added.push(o); return true; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectioncuboid3d', id: 'scb', asBox: false, asNormal: false }], api);
  assert(res.length === 1 && res[0].ok && res[0].count === added.length, '执行器逐项落地');
  assert([...new Set(added.map((o) => o.type))].sort().join(',') === 'label,line', 'line + label 两类图元');
  assert(res[0].meta && res[0].meta.sides === 6 && approx(res[0].meta.area, 3 * Math.sqrt(3), 1e-3), '执行器回传 meta 读数');
}
{
  const api = { add: () => true, getState: () => ({ objects: [{ id: 'scb' }] }) };
  const res = applyBoard3DCommands([{ op: 'sectioncuboid3d', id: 'scb', asBox: false, asNormal: false }], api);
  assert(res[0].ok && res[0].created.every((c) => c.id !== 'scb'), 'getState 已有 id 时避让');
}
{
  const api = { add: () => true, getState: () => { throw new Error('boom'); } };
  const res = applyBoard3DCommands([{ op: 'sectioncuboid3d', asBox: false, asNormal: false }], api);
  assert(res[0].ok, 'getState 抛错降级为空场景、整批不中断');
}
{
  const api = { add: () => null, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectioncuboid3d', asBox: false, asNormal: false }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length > 0, 'api.add 失败分项回报');
}
{
  const res = applyBoard3DCommands([{ op: 'point', x: 1, y: 2 }], { add: () => true, getState: () => ({}) });
  assert(res[0].ok === false && /3D 分支/.test(res[0].error), '2D 命令在 3D 执行器被拒绝');
}
assert(BOARD3D_SECTIONCUBOID_PROMPT_OPS.length === 1 && BOARD3D_SECTIONCUBOID_PROMPT_OPS[0] === 'sectioncuboid3d', '提示词 OPS 常量一致');
assert(BOARD3D_SECTIONCUBOID_PROMPT.includes('sectioncuboid3d') && BOARD3D_SECTIONCUBOID_PROMPT.includes('3~6 边') && BOARD3D_SECTIONCUBOID_PROMPT.includes('正六边形'), '提示词含命令与核心恒等式');
assert(isSectioncuboid3DIntent('平面截正方体的截面') && isSectioncuboid3DIntent('画长方体的截面') && isSectioncuboid3DIntent('切一个立方体'), '立体专属词识别');
assert(!isSectioncuboid3DIntent('正方形面积') && !isSectioncuboid3DIntent('画一个正方体') && !isSectioncuboid3DIntent('长方形周长') && !isSectioncuboid3DIntent('截一个圆锥'), '2D 面积/单正方体/圆锥不误切');
assert(!isSectioncuboid3DIntent(''), '空串不误判');
assert(resolveBoardMode({ detect3d: true }, '平面截正方体的截面') === '3d', 'detect3d + 正方体截面意图 → 3D');
assert(resolveBoardMode({ detect3d: true }, '正方形面积') === '2d', 'detect3d + 2D 正方形仍 2D');
assert(resolveBoardMode({ message: '画正方体' }, '画正方体') === '2d', '未显式 detect3d 保持 2D 主干');
assert(read('ai/board-backend.js').includes('+ BOARD3D_SECTIONCUBOID_PROMPT'), '后端 3D 提示词已拼接新段');
assert(read('ai/board-backend.js').includes('|| isSectioncuboid3DIntent(message)'), '后端意图分派已接入');
assert(read('js/board3d-ai.js').includes("scb.op !== 'sectioncuboid3d'"), '前端 AI 面板展示新命令读数');
assert(read('board3d.html').includes('sectioncuboid3d 给长方体'), '画板面板工具说明已追加');

section('七、协作铁律与硬约束静态复核');
{
  const headPrompt = readHead('ai/board-prompt.js');
  const nowPrompt = read('ai/board-prompt.js');
  assert(nowPrompt.startsWith(headPrompt), '共享提示词文件对 HEAD 纯追加、零覆盖');
  assert(nowPrompt.lastIndexOf('BOARD3D_SECTIONCUBOID_PROMPT') > nowPrompt.lastIndexOf('BOARD3D_SECTIONPRISM_PROMPT'), '新段追加在既有段之后');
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
  const inlineOnly = h.length === n.length && h.every((line, i) => {
    if (line === n[i]) return true;
    let j = 0;
    for (let k = 0; k < n[i].length && j < line.length; k++) if (n[i][k] === line[j]) j++;
    return j === line.length;
  });
  assert(inlineOnly, 'board3d.html 仅行内追加工具提示、未删改既有行');
  assert(n.join('\n').includes('"three": "./libs/three/three.module.min.js"'), '本地 Three.js 引用保持');
}
for (const f of ['editor.html', 'js/editor.js', 'js/workbench.js', 'js/board.js', 'js/executor.js']) {
  assert(readHead(f) === read(f), `${f} 本轮零改动（旧 appId 路径与 2D 主干保留）`);
}
assert(read('editor.html').includes('appId') || read('js/editor.js').includes('algeo-sdk'), '大角 SDK 旧路径仍在');
assert(read('js/board3d-executor.js').includes("case 'sphericalcap3d'") && read('js/board3d-executor.js').includes("case 'sectionprism3d'") && read('js/board3d-executor.js').includes("case 'sectioncuboid3d'"), '新旧 3D 命令并存、历史分支未删');

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
