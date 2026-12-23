/**
 * 牟合方盖（steinmetz3d · D94）无头回归。
 *
 * 覆盖：常量与历史契约、steinmetzGeometry（勾股 a²+w²=r²、逐层 S方=4(r²−w²)、
 *       S球=π(r²−w²)、S方/S球=4/π 恒定、V盖=16r³/3、V球=(π/4)V盖=4πr³/3、
 *       V盖/V立=2/3、Simpson 积分、平移/换轴/数字字符串、脏输入原子拒绝）、
 *       resolveSteinmetz3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、state 避让、api 失败、非法半径拒绝、2D/3D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_steinmetz.mjs
 */
import {
  BOARD3D_STEINMETZ_PROMPT, BOARD3D_STEINMETZ_PROMPT_OPS,
  isSteinmetz3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_STEINMETZ_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  STEINMETZ_R_DEFAULT, STEINMETZ_R_MIN, STEINMETZ_R_MAX,
  STEINMETZ_CHECK_EPS, STEINMETZ_SEGMENTS_DEFAULT, STEINMETZ_SEGMENTS_MIN, STEINMETZ_SEGMENTS_MAX,
  STEINMETZ_SLICES_DEFAULT, STEINMETZ_SLICES_MIN, STEINMETZ_SLICES_MAX,
  STEINMETZ_LOOP_STEPS, STEINMETZ_MERIDIANS, STEINMETZ_PARALLELS,
  STEINMETZ_RATIO, STEINMETZ_CUBE_RATIO,
  STEINMETZ_VERTEX_SIZE_DEFAULT, STEINMETZ_VERTEX_SIZE_MIN, STEINMETZ_VERTEX_SIZE_MAX,
  STEINMETZ_LABEL_LIFT_DEFAULT, STEINMETZ_MODE_DEFAULT, STEINMETZ_MODES,
  STEINMETZ_AXES, STEINMETZ_COLORS, num, parseSteinmetzCenter,
  steinmetzGeometry, resolveSteinmetz3D,
} from '../js/board3d-steinmetz.js';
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
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 107 && BOARD3D_ALL_CMDS[93] === 'steinmetz3d', 'canonical 注册表第 94 条为 steinmetz3d');
assert(BOARD3D_ALL_CMDS[92] === 'pappus3d' && BOARD3D_ALL_CMDS[91] === 'paraboloid3d' && BOARD3D_ALL_CMDS[90] === 'archimedes3d', 'D93/D92/D91 末条仍保留、仅追加');
assert(BOARD3D_STEINMETZ_OPS.length === 1 && BOARD3D_STEINMETZ_OPS[0] === 'steinmetz3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('steinmetz3d')), '新命令未并入任何历史冻结前缀');
assert(STEINMETZ_R_DEFAULT === 2 && STEINMETZ_R_MIN === 0.2 && STEINMETZ_R_MAX === 20 && STEINMETZ_CHECK_EPS === 1e-7, '半径边界/默认与容差常量');
assert(STEINMETZ_SEGMENTS_DEFAULT === 32 && STEINMETZ_SEGMENTS_MIN === 8 && STEINMETZ_SEGMENTS_MAX === 128, '分段边界与默认');
assert(STEINMETZ_SLICES_DEFAULT === 4 && STEINMETZ_SLICES_MIN === 1 && STEINMETZ_SLICES_MAX === 12, '切片采样边界与默认');
assert(STEINMETZ_LOOP_STEPS === 48 && STEINMETZ_MERIDIANS === 8 && STEINMETZ_PARALLELS === 5, '交线/经线/纬线细分常量');
assert(approx(STEINMETZ_RATIO, 4 / Math.PI, 1e-12) && approx(STEINMETZ_CUBE_RATIO, 2 / 3, 1e-12), '4/π 与 2/3 比值常量');
assert(STEINMETZ_VERTEX_SIZE_DEFAULT === 0.09 && STEINMETZ_VERTEX_SIZE_MIN === 0.01 && STEINMETZ_VERTEX_SIZE_MAX === 1 && STEINMETZ_LABEL_LIFT_DEFAULT === 0.15, '小球/抬升边界与默认');
assert(STEINMETZ_MODE_DEFAULT === 'both' && STEINMETZ_MODES.length === 3, 'mode 默认与枚举');
assert(STEINMETZ_AXES.length === 3 && STEINMETZ_AXES.join('') === 'xyz', 'axis 三轴枚举');
assert(STEINMETZ_COLORS.length === 6 && Object.isFrozen(STEINMETZ_MODES) && Object.isFrozen(STEINMETZ_AXES) && Object.isFrozen(STEINMETZ_COLORS), '配色 6 色、枚举冻结');

section('二、默认几何解 r=2 与牟合方盖体积');
{
  const g = steinmetzGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.center, [0, 0, 0]) && g.r === 2 && g.axis === 'z' && g.mode === 'both', '默认 center/r/axis/mode');
  assert(approx(g.Vcap, 128 / 3, 1e-9) && approx(g.Vsphere, 32 * Math.PI / 3, 1e-9), 'V盖=16r³/3=128/3、V球=4πr³/3=32π/3');
  assert(approx(g.Vcube, 64, 1e-9) && approx(g.cubeRatio, 2 / 3, 1e-12), '外接立方体 8r³=64、V盖/V立=2/3');
  assert(approx(g.ratio, Math.PI / 4, 1e-12), 'V球/V盖=π/4');
  assert(approx(g.Vsphere, (Math.PI / 4) * g.Vcap, 1e-9), 'V球=(π/4)·V盖');
  assert(approx(g.VcapNumeric, g.Vcap, 1e-6) && approx(g.VsphereNumeric, g.Vsphere, 1e-6), 'Simpson 两体积积分≈解析式');
  for (const [k, v] of Object.entries(g.checks)) assert(Math.abs(v) < 1e-6, `守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  assert(g.samples.length === 4, '默认 4 个截面采样');
  assert(g.samples.every((sm) => approx(sm.Ssquare, 4 * sm.a * sm.a, 1e-3)), '每层方形截面积 S方=4a²');
  assert(g.samples.every((sm) => approx(sm.Scircle, Math.PI * sm.a * sm.a, 1e-3)), '每层圆形截面积 S球=πa²');
  assert(g.samples.every((sm) => approx(sm.layerRatio, 4 / Math.PI, 1e-3)), '每层 S方/S球=4/π 恒定');
  assert(g.samples.every((sm) => approx(sm.a * sm.a + sm.w * sm.w, g.r * g.r, 1e-3)), '每层勾股 a²+w²=r²');
}

section('三、多种 r/slices 解析式与标度');
{
  for (const r of [0.2, 0.5, 1, 2, 5, 20]) {
    const g = steinmetzGeometry({ radius: r });
    assert(g.ok && approx(g.Vcap, 16 * r * r * r / 3, 1e-6), `r=${r} V盖=16r³/3`);
    assert(approx(g.Vsphere, 4 * Math.PI * r * r * r / 3, 1e-6), `r=${r} V球=4πr³/3`);
    assert(approx(g.Vcube, 8 * r * r * r, 1e-6) && approx(g.ratio, Math.PI / 4, 1e-12), `r=${r} 外接立方体与比值`);
  }
  const dbl = steinmetzGeometry({ radius: 4 });
  const one = steinmetzGeometry({ radius: 2 });
  assert(approx(dbl.Vcap, 8 * one.Vcap, 1e-6) && approx(dbl.Vsphere, 8 * one.Vsphere, 1e-6), '半径翻倍体积 ×8（r³ 标度）');
  for (const slices of [1, 2, 5, 8, 12]) {
    const g = steinmetzGeometry({ slices });
    assert(g.ok && g.samples.length === slices
      && g.checks.layerRatioErr < 1e-6 && g.checks.pythErr < 1e-6, `slices=${slices} 采样层数与逐层残差≈0`);
  }
}

section('三b、mode 三态与采样高度落在 (-r,r)');
{
  for (const mode of STEINMETZ_MODES) assert(steinmetzGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  const g = steinmetzGeometry({ radius: 3, slices: 5 });
  assert(g.samples.length === 5, 'slices=5 得 5 层截面');
  assert(g.samples.every((sm, i) => sm.w > -3 && sm.w < 3 && (i === 0 || sm.w > g.samples[i - 1].w)), '采样高度严格落在 (-r,r) 并自下而上递增');
  assert(g.samples.every((sm) => sm.a > 0), '截面半边长为正');
}

section('四、平移/换轴/数字字符串不变性');
{
  const a = steinmetzGeometry({});
  const shifted = steinmetzGeometry({ center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.center, [5, -3, 7], 1e-9), '整体平移 center 生效');
  assert(approx(shifted.Vcap, a.Vcap, 1e-9) && approx(shifted.Vsphere, a.Vsphere, 1e-9), '平移不改变体积');
  for (const axis of STEINMETZ_AXES) {
    const g = steinmetzGeometry({ axis });
    assert(g.ok && approx(g.Vcap, a.Vcap, 1e-9) && approx(g.Vsphere, a.Vsphere, 1e-9), `axis=${axis} 体积不变`);
  }
  const strs = steinmetzGeometry({ radius: '2', center: ['0', '0', '0'], slices: '4', mode: 'both', axis: 'z' });
  assert(strs.ok && strs.r === 2 && strs.slices === 4, '数字字符串 radius/center/slices 接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseSteinmetzCenter(['1', '2', '3']), [1, 2, 3]) && parseSteinmetzCenter([1, 2]) === null, 'parseSteinmetzCenter');
}

section('五、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { radius: 0 }, { radius: 0.1 }, { radius: 21 }, { radius: 'abc' }, { radius: -2 },
  { center: [1, 2] }, { center: ['x', 0, 0] }, { center: null },
  { axis: 'w' }, { axis: 3 }, { axis: null },
  { mode: 'x' }, { mode: 3 },
  { slices: 0 }, { slices: 13 }, { slices: 4.5 },
];
for (const c of geoRejects) assert(steinmetzGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { radius: 0 }, { radius: 400 }, { mode: 'x' }, { axis: 'q' },
  { segments: 4 }, { segments: 200 }, { segments: 12.5 },
  { slices: 0 }, { slices: 99 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asCap: 'yes' }, { asCylinderEq: 1 }, { asSphere: 'no' }, { asSquares: 0 },
  { asCircles: 'no' }, { asAxis: 'yes' }, { asVertices: 1 }, { asLabels: 'no' }, { asReadouts: 0 },
  { colors: ['#fff'] }, { capColor: 'red' }, { sphereColor: 'nothex' }, { squareColor: 'bad' },
  { circleColor: 'bad' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveSteinmetz3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveSteinmetz3D({}, {});
  assert(r.ok && r.items.length === 795, '默认 795 图元');
  assert(r.meta.segmentCount === 785 && r.meta.pointCount === 2 && r.meta.labelCount === 8, '785 线 / 2 点 / 8 标签');
  assert(r.meta.itemCount === 795 && approx(r.meta.Vcap, 128 / 3, 1e-3) && approx(r.meta.Vsphere, 32 * Math.PI / 3, 1e-3), 'meta 计数与读数一致');
  assert(approx(r.meta.ratio, Math.PI / 4, 1e-3) && approx(r.meta.cubeRatio, 2 / 3, 1e-3), 'meta 比值读数');
  const volOnly = resolveSteinmetz3D({ mode: 'solid' }, {});
  assert(volOnly.ok && volOnly.meta.flags.asCap === true && volOnly.meta.flags.asSphere === true && volOnly.meta.flags.asCircles === false, 'solid 模式保留方盖/内切球、去掉对照圆截面');
  const cmpOnly = resolveSteinmetz3D({ mode: 'comparison' }, {});
  assert(cmpOnly.ok && cmpOnly.meta.flags.asSphere === false && cmpOnly.meta.flags.asSquares === false, 'comparison 模式去掉内切球与方形截面');
  const cmpOnly2 = resolveSteinmetz3D({ mode: 'comparison' }, {});
  assert(cmpOnly2.items.length < r.items.length, 'comparison 模式图元更少');
  assert(volOnly.meta.flags.asSphere === true, 'solid 模式保留内切球');
  const off = resolveSteinmetz3D({ asCap: false, asCylinderEq: false, asSphere: false, asSquares: false, asCircles: false, asAxis: false, asLabels: false, asReadouts: false, asVertices: false }, {});
  assert(off.ok && off.items.length === 0, '关闭所有结构后 0 图元');
  const noVerts = resolveSteinmetz3D({ asVertices: false }, {});
  assert(noVerts.ok && noVerts.meta.pointCount === 0, 'asVertices=false 顶点球消失');
  const axisR = resolveSteinmetz3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 795, 'axis=x 正常出图、图元数不变');
  const custom = resolveSteinmetz3D({ capColor: '#123456', sphereColor: '#abcdef', segments: 48, slices: 2, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.capColor === '#123456' && custom.meta.sphereColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.segments === 48 && custom.meta.slices === 2 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolveSteinmetz3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.capColor === '#111111' && arr.meta.sphereColor === '#222222'
    && arr.meta.squareColor === '#333333' && arr.meta.circleColor === '#444444'
    && arr.meta.axisColor === '#555555', '6 色数组生效');
  assert(!resolveSteinmetz3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'stz3d_vtop' }, { id: 'stz3d_axis' }] };
  const avoid = resolveSteinmetz3D({ id: 'stz3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'stz3d_vtop' || it.id === 'stz3d_axis'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveSteinmetz3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const ids = new Set(r.items.map((it) => it.id));
  assert(ids.size === r.items.length, '默认图元 id 全局唯一');
  const cmdIn = { op: 'steinmetz3d', radius: 5 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveSteinmetz3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'steinmetz3d', id: 'stz3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'steinmetz3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 795 && added.length === 795, '执行器落地 795 图元');
  assert(approx(rs[0].meta.Vcap, 128 / 3, 1e-3) && approx(rs[0].meta.ratio, Math.PI / 4, 1e-3), '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'stz3d_vtop' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'steinmetz3d', id: 'stz3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'steinmetz3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'steinmetz3d', radius: 30 }], apiBad);
  assert(rs4[0].ok === false && /radius/.test(rs4[0].error), '执行器对非法半径原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_STEINMETZ_PROMPT.includes('steinmetz3d'), '提示词含命令名');
  assert(BOARD3D_STEINMETZ_PROMPT.includes('16r³/3') && BOARD3D_STEINMETZ_PROMPT.includes('4/π'), '提示词含体积公式与比值');
  assert(BOARD3D_STEINMETZ_PROMPT.includes('牟合方盖') && BOARD3D_STEINMETZ_PROMPT.includes('2D'), '提示词含方盖名称与 2D 隔离声明');
  assert(BOARD3D_STEINMETZ_PROMPT_OPS.length === 1 && BOARD3D_STEINMETZ_PROMPT_OPS[0] === 'steinmetz3d', '提示词 ops 独立成组');
  assert(isSteinmetz3DIntent('牟合方盖') && isSteinmetz3DIntent('两正交圆柱公共体体积')
    && isSteinmetz3DIntent('祖暅原理求球体积 方盖') && isSteinmetz3DIntent('steinmetz'), '意图词命中');
  assert(!isSteinmetz3DIntent('画一个球') && !isSteinmetz3DIntent('画圆柱和圆锥')
    && !isSteinmetz3DIntent('画一个正方形') && !isSteinmetz3DIntent('用阿基米德定理推导球体积')
    && !isSteinmetz3DIntent('画抛物线'), '意图词隔离（普通球/圆柱/2D 正方形/墓碑球/抛物线 不误切）');
  assert(resolveBoardMode({ detect3d: true }, '用牟合方盖推导球体积') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个球') === '2d', '后端普通球语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '牟合方盖') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '牟合方盖') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_STEINMETZ_PROMPT') > np.lastIndexOf('BOARD3D_PAPPUS_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'steinmetz3d'"), '命令面板登记 steinmetz3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'pappus3d'"), 'D93 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 107 ops')), '注册表注释随 94 条更新');
}
{
  const ed = read('js/editor.js');
  const cfg = read('js/config.js');
  const wb = read('js/workbench.js');
  assert(ed.includes('@dajiaoai/algeo-sdk') || ed.includes('algeo'), 'editor.js 大角 SDK 引用仍在');
  assert(cfg.includes('appId'), 'config.js appId 配置仍在');
  assert(wb.includes('editor.html') || wb.includes('appId'), 'workbench.js 旧 3D 路由仍在');
}

console.log(`\n通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exit(1);
