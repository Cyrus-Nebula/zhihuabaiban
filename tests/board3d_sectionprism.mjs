/**
 * 3D 棱柱平行截面命令（sectionprism3d · D53）无头回归。
 *
 * 覆盖：num / parsePrismPoint / prismNewell / prismCenterHeight / prismSectionPoint /
 *       prismTopPoint / prismPerimeter / sectionPrismGeometry 纯函数 /
 *       resolveSectionPrism3D（默认三棱柱 / 四棱柱 / 斜棱柱 axis+height / 数字字符串 /
 *        截面点恒在侧棱、截面环恒平行底面、S截=S底、V下=kV、V上=(1−k)V、
 *        V下+V上=V、开关组合 / 标注 / 样式 / id 避让与 64 字符边界 /
 *        各类脏输入原子拒绝 / 深度只读性）、
 *       执行器集成（逐项落地、id 冲突避让、getState 缺失 / 抛错降级、
 *       api 部分失败分项、2D 隔离、历史契约长度）、
 *       共享文件协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_sectionprism.mjs
 */
import {
  BOARD3D_SECTIONPRISM_PROMPT, BOARD3D_SECTIONPRISM_PROMPT_OPS,
  isSectionprism3DIntent,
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
} from '../js/board3d-executor.js';
import {
  SECTIONPRISM3D_RATIO_MIN, SECTIONPRISM3D_RATIO_MAX, SECTIONPRISM3D_RATIO_DEFAULT,
  SECTIONPRISM3D_BASE_MIN, SECTIONPRISM3D_BASE_MAX, SECTIONPRISM3D_DEFAULT_VECTOR,
  SECTIONPRISM3D_MAX_SEGMENTS, num, parsePrismPoint, prismNewell, prismCenterHeight,
  prismSectionPoint, prismTopPoint, prismPerimeter, sectionPrismGeometry, resolveSectionPrism3D,
} from '../js/board3d-sectionprism.js';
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

const TRI = [[1.732, 0, 0], [-0.866, 1.5, 0], [-0.866, -1.5, 0]];
const QUAD = [[2, 2, 0], [-2, 2, 0], [-2, -2, 0], [2, -2, 0]];

section('一、常量与历史契约（7~52 条逐字不变）');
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
assert(BOARD3D_SECTIONPRISM_OPS.length === 1 && BOARD3D_SECTIONPRISM_OPS[0] === 'sectionprism3d', '新命令独立成组');
assert(BOARD3D_COMPLETE44_OPS.length === 53 && BOARD3D_COMPLETE44_OPS.includes('sectionprism3d'), 'COMPLETE44=53 条');
assert(!history.some((ops) => ops.includes('sectionprism3d')) && !BOARD3D_COMPLETE43_OPS.includes('sectionprism3d'), '新命令未并入任何历史契约常量');
assert(SECTIONPRISM3D_RATIO_DEFAULT === 0.5 && SECTIONPRISM3D_RATIO_MIN === 0.01 && SECTIONPRISM3D_RATIO_MAX === 0.99, '比例默认值与边界');
assert(SECTIONPRISM3D_BASE_MIN === 3 && SECTIONPRISM3D_BASE_MAX === 64 && SECTIONPRISM3D_MAX_SEGMENTS === 4096, '底面点数与线段上限');
assert(vecApprox(SECTIONPRISM3D_DEFAULT_VECTOR, [0, 0, 5]), '默认拉伸向量');

section('二、纯函数：num / 点解析 / Newell / 中心高 / 截面点 / 顶面点 / 周长');
assert(num(1.5) === 1.5 && num('2.5') === 2.5 && num('') === null && num(null) === null && num(NaN) === null && num(Infinity) === null, 'num 严格有限数');
assert(vecApprox(parsePrismPoint([1, '2', 3]), [1, 2, 3]) && parsePrismPoint([1, 2]) === null && parsePrismPoint(['x', 2, 3]) === null, 'parsePrismPoint 点解析');
{
  const nw = prismNewell(QUAD);
  assert(nw && approx(nw.area, 16) && vecApprox(nw.n, [0, 0, 1]), 'Newell 正方形面积 16 / 法向 +z');
  assert(prismNewell([[0, 0, 0], [1, 0, 0]]) === null, '退化底面拒绝');
  const { center, height } = prismCenterHeight(QUAD, [0, 0, 6], [0, 0, 1]);
  assert(vecApprox(center, [0, 0, 0]) && approx(height, 6), '底面中心与柱高 |vector·n|');
  assert(vecApprox(prismSectionPoint([2, 2, 0], [0, 0, 6], 0.5), [2, 2, 3]), '截面点 Pi+k·vector');
  assert(vecApprox(prismTopPoint([2, 2, 0], [1, 0, 6]), [3, 2, 6]), '顶面点 Pi+vector');
  assert(approx(prismPerimeter(QUAD), 16) && approx(prismPerimeter([[1, 1, 0], [0, 1, 0], [0, 0, 0], [1, 0, 0]]), 4), '周长计算');
}

section('三、sectionPrismGeometry：解析解与守恒');
{
  const g = sectionPrismGeometry({});
  assert(g.ok && approx(g.S0, 3.897, 1e-3) && approx(g.S1, g.S0, 1e-6), '默认三棱柱底面积与全等截面面积');
  assert(approx(g.h, 5) && approx(g.V, g.S0 * 5), '柱高与总体积 V=S·h');
  assert(approx(g.Vlow, 0.5 * g.V) && approx(g.Vhigh, 0.5 * g.V) && approx(g.Vlow + g.Vhigh, g.V), 'V下=kV、V上=(1−k)V 且守恒');
  assert(approx(g.L1, g.L0) && vecApprox(g.sectionCenter, [0, 0, 2.5]), '截面周长全等与截面中心');
  for (let i = 0; i < 3; i++) {
    assert(vecApprox(g.section[i], prismSectionPoint(g.base[i], g.vector, 0.5)), `截面点 ${i} 在侧棱上`);
    assert(approx(dot(sub(g.section[i], g.section[0]), g.n), 0), `截面点 ${i} 与底面平行`);
    assert(vecApprox(g.top[i], prismTopPoint(g.base[i], g.vector)), `顶面点 ${i}=底面+vector`);
  }
}
{
  const g = sectionPrismGeometry({ base: QUAD, vector: [0, 0, 6], ratio: '0.3' });
  assert(g.ok && approx(g.ratio, 0.3) && g.base.length === 4 && approx(g.S1, g.S0, 1e-6), '四棱柱 + 数字字符串比例');
  assert(approx(g.V, 96) && approx(g.Vlow, 28.8) && approx(g.Vhigh, 67.2), '四棱柱体积按高线性分割');
}
{
  const g = sectionPrismGeometry({ base: [[2, 0, 0], [-1, 2, 0], [-1, -2, 0]], axis: [1, 0, 2], height: 5, ratio: 0.4 });
  assert(g.ok && vecApprox(g.vector, [2.236, 0, 4.472], 1e-3) && approx(g.h, 4.472, 1e-3), 'axis+height 生成拉伸向量与柱高');
  assert(approx(g.Vlow, 0.4 * g.V) && approx(g.Vlow + g.Vhigh, g.V), '斜棱柱体积守恒');
}
assert(!sectionPrismGeometry({ base: [[0, 0, 0], [1, 0, 0], [2, 0, 0]], vector: [0, 0, 5] }).ok, '共线底面拒绝');
assert(!sectionPrismGeometry({ base: QUAD, vector: [1, 1, 0] }).ok, '拉伸向量落底面拒绝');
assert(!sectionPrismGeometry({ base: QUAD, ratio: 1 }).ok, '比例=1 拒绝');
assert(!sectionPrismGeometry({ base: QUAD, ratio: 0 }).ok, '比例=0 拒绝');
assert(!sectionPrismGeometry({ base: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0.2, 0.3, 3]], vector: [0, 0, 5] }).ok, '底面不共面拒绝');
assert(!sectionPrismGeometry({ base: QUAD, axis: [0, 0, 0], height: 5 }).ok, 'axis 零向量拒绝');
assert(!sectionPrismGeometry({ base: QUAD, axis: [0, 0, 1], height: 0 }).ok, 'height=0 拒绝');

section('四、resolveSectionPrism3D：图元 / 开关 / 标注 / 样式 / 只读');
{
  const r = resolveSectionPrism3D({ id: 'spr' }, { objects: [] });
  assert(r.ok && r.items.length === 19, '默认产出：3 底 + 3 顶 + 3 侧 + 3 截面 + 2 轴 + 5 标注 = 19');
  assert(r.items.filter((i) => i.type === 'line').length === 14 && r.items.filter((i) => i.type === 'label').length === 5, '线段与标注数量');
  assert(r.meta.pointCount === 0 && r.meta.baseVertices === 3, '默认不出小球 / 底面顶点数');
  assert(approx(r.meta.sectionArea, r.meta.baseArea, 1e-3) && approx(r.meta.lowerVolume, 0.5 * r.meta.volume, 1e-3), 'meta 面积/体积读数');
  assert(r.meta.lineDev < 0.01 && r.meta.areaDev < 0.01 && r.meta.volDev < 0.01 && r.meta.ratioDev < 0.01, 'meta 守恒偏差近零');
}
{
  const r = resolveSectionPrism3D({ id: 'spr', base: QUAD, ratio: 0.3, asBase: false, asTop: false, asSides: false, asPoints: true }, { objects: [] });
  assert(r.ok && r.items.filter((i) => i.type === 'point').length === 12, '四棱柱小球：4 底 + 4 顶 + 4 截面 = 12');
  assert(r.items.filter((i) => i.type === 'line').length === 6, '只留截面环 4 + 柱轴/截面中心 2 = 6 段');
}
{
  const labels = resolveSectionPrism3D({ asBase: false, asTop: false, asSides: false, asAxes: false, labelRatio: false, labelArea: false, labelVolume: false, labelRelation: false }).items.filter((i) => i.type === 'label').map((i) => i.text);
  assert(labels.length === 0, '标注开关可全关');
  const labels2 = resolveSectionPrism3D({ asBase: false, asTop: false, asSides: false }).items.filter((i) => i.type === 'label').map((i) => i.text);
  assert(labels2.some((t) => t.includes('k=')) && labels2.some((t) => t.includes('S截=')) && labels2.some((t) => t.includes('V下=')) && labels2.some((t) => t.includes('S截=S底=')) && labels2.some((t) => t.includes('V下=k·V=')), 'k/S/V/关系式五类标注齐全');
}
{
  const r = resolveSectionPrism3D({ id: 'x'.repeat(64) }, { objects: [{ id: 'x'.repeat(64) }] });
  assert(r.ok && r.items.every((i) => i.id.length <= 64 && i.id !== 'x'.repeat(64)), 'id 避让与 64 字符边界');
}
{
  const cmd = Object.freeze({ id: 'spr', base: Object.freeze(TRI.map((p) => Object.freeze(p))), vector: Object.freeze([0, 0, 5]), ratio: 0.5 });
  const state = Object.freeze({ objects: Object.freeze([]) });
  const before = JSON.stringify(cmd);
  const r = resolveSectionPrism3D(cmd, state);
  assert(r.ok && JSON.stringify(cmd) === before && JSON.stringify(state) === '{"objects":[]}', '冻结命令与 state 不被修改');
  r.items[0].id = 'mutated';
  assert(cmd.id === 'spr', '输出与入参无引用 Sharing');
}
assert(!!resolveSectionPrism3D({ color: '#fff', sectionColor: '#abc', opacity: '0.7' }).ok, '合法颜色字符串与 opacity 通过');

section('五、脏输入原子拒绝');
{
  const bad = [
    { base: null }, { base: [] },
    { base: [[0, 0, 0], [1, 0, 0]] }, { base: [[0, 0], [1, 0, 0], [0, 1, 0]] },
    { base: [[0, 0, 0], [1, 0, 0], [2, 0, 0]] },
    { vector: [0, 0] }, { vector: ['x', 0, 5] }, { vector: [1, 1, 0] },
    { ratio: 0 }, { ratio: 1 }, { ratio: -0.5 }, { ratio: 'x' },
    { vertexSize: 0 }, { vertexSize: 2 }, { vertexSize: 'x' },
    { asBase: 'yes' }, { labelRatio: 1 },
    { asBase: false, asTop: false, asSection: false, asAxes: false },
    { color: 123 }, { baseColor: [], opacity: 'x' },
    { axis: [0, 0, 0], height: 5 }, { axis: [0, 0, 1], height: 0 },
    { id: 'bad id!' }, { id: 'x'.repeat(65) },
  ];
  let allRejected = true;
  for (const cmd of bad) {
    const r = resolveSectionPrism3D(cmd);
    if (r.ok) { allRejected = false; console.log('  未拒绝:', JSON.stringify(cmd)); }
  }
  assert(allRejected, `全部 ${bad.length} 类脏输入原子拒绝`);
  assert(!resolveSectionPrism3D(null).ok && !resolveSectionPrism3D([]).ok, '空命令/数组拒绝');
}

section('六、执行器集成 / 协议两侧一致性');
{
  const added = [];
  const api = { add: (o) => { added.push(o); return true; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectionprism3d', id: 'spr', asBase: false, asTop: false }], api);
  assert(res.length === 1 && res[0].ok && res[0].count === added.length, '执行器逐项落地');
  assert([...new Set(added.map((o) => o.type))].sort().join(',') === 'label,line', 'line + label 两类图元');
  assert(res[0].meta && approx(res[0].meta.ratio, 0.5), '执行器回传 meta 读数');
}
{
  const api = { add: () => true, getState: () => ({ objects: [{ id: 'spr' }] }) };
  const res = applyBoard3DCommands([{ op: 'sectionprism3d', id: 'spr', asBase: false, asTop: false }], api);
  assert(res[0].ok && res[0].created.every((c) => c.id !== 'spr'), 'getState 已有 id 时避让');
}
{
  const api = { add: () => true, getState: () => { throw new Error('boom'); } };
  const res = applyBoard3DCommands([{ op: 'sectionprism3d', asBase: false, asTop: false }], api);
  assert(res[0].ok, 'getState 抛错降级为空场景、整批不中断');
}
{
  const api = { add: () => null, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sectionprism3d', asBase: false, asTop: false }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length > 0, 'api.add 失败分项回报');
}
{
  const res = applyBoard3DCommands([{ op: 'point', x: 1, y: 2 }], { add: () => true, getState: () => ({}) });
  assert(res[0].ok === false && /3D 分支/.test(res[0].error), '2D 命令在 3D 执行器被拒绝');
}
assert(BOARD3D_SECTIONPRISM_PROMPT_OPS.length === 1 && BOARD3D_SECTIONPRISM_PROMPT_OPS[0] === 'sectionprism3d', '提示词 OPS 常量一致');
assert(BOARD3D_SECTIONPRISM_PROMPT.includes('sectionprism3d') && BOARD3D_SECTIONPRISM_PROMPT.includes('S截=S底') && BOARD3D_SECTIONPRISM_PROMPT.includes('V下=k·V'), '提示词含命令与恒等式');
assert(isSectionprism3DIntent('平行于棱柱底面的截面') && isSectionprism3DIntent('棱柱截面面积') && isSectionprism3DIntent('截一个三棱柱'), '立体专属词识别');
assert(!isSectionprism3DIntent('平行四边形面积') && !isSectionprism3DIntent('画一个棱柱') && !isSectionprism3DIntent('相似三角形面积比') && !isSectionprism3DIntent('圆柱截面'), '2D 面积比/单棱柱/圆柱不误切');
assert(!isSectionprism3DIntent(''), '空串不误判');
assert(resolveBoardMode({ detect3d: true }, '平行于棱柱底面的截面') === '3d', 'detect3d + 棱柱截面意图 → 3D');
assert(resolveBoardMode({ detect3d: true }, '平行四边形面积') === '2d', 'detect3d + 2D 面积比仍 2D');
assert(resolveBoardMode({ message: '画正方体' }, '画正方体') === '2d', '未显式 detect3d 保持 2D 主干');
assert(read('ai/board-backend.js').includes('+ BOARD3D_SECTIONPRISM_PROMPT'), '后端 3D 提示词已拼接新段');
assert(read('ai/board-backend.js').includes('|| isSectionprism3DIntent(message)'), '后端意图分派已接入');
assert(read('js/board3d-ai.js').includes("spr.op !== 'sectionprism3d'"), '前端 AI 面板展示新命令读数');
assert(read('board3d.html').includes('sectionprism3d 给棱柱底面顶点环'), '画板面板工具说明已追加');

section('七、协作铁律与硬约束静态复核');
{
  const headPrompt = readHead('ai/board-prompt.js');
  const nowPrompt = read('ai/board-prompt.js');
  assert(nowPrompt.startsWith(headPrompt), '共享提示词文件对 HEAD 纯追加、零覆盖');
  assert(nowPrompt.lastIndexOf('BOARD3D_SECTIONPRISM_PROMPT') > nowPrompt.lastIndexOf('BOARD3D_SECTIONPYRAMID_PROMPT'), '新段追加在既有段之后');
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
assert(read('js/board3d-executor.js').includes("case 'sphericalcap3d'") && read('js/board3d-executor.js').includes("case 'sectionpyramid3d'") && read('js/board3d-executor.js').includes("case 'sectionprism3d'"), '新旧 3D 命令并存、历史分支未删');

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
