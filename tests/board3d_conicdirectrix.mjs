/**
 * 圆锥曲线第二定义（conicdirectrix3d · D102）无头回归。
 *
 * 覆盖：常量与历史契约、conicGeometry（第二定义逐点、极坐标式、椭圆 a²=b²+c² /
 *       抛物线 f=d/2 / 双曲线 c²=a²+b² 与 e=c/a、三态分类、非默认参数、换轴/平移/
 *       数字字符串、mode 三态、脏输入原子拒绝）、resolveConicDirectrix3D（图元、开关、
 *       样式、64 字符 id、state 避让、只读）、执行器集成、协议两侧一致性、
 *       协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_conicdirectrix.mjs
 */
import {
  BOARD3D_CONICDIRECTRIX_PROMPT, BOARD3D_CONICDIRECTRIX_PROMPT_OPS,
  CONICDIRECTRIX_INTENT_RE, isConicdirectrix3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_CONICDIRECTRIX_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  CONIC_E_DEFAULT, CONIC_E_MIN, CONIC_E_MAX, CONIC_D_DEFAULT, CONIC_D_MIN, CONIC_D_MAX,
  CONIC_SAMPLES_DEFAULT, CONIC_SAMPLES_MIN, CONIC_SAMPLES_MAX,
  CONIC_SLICES_DEFAULT, CONIC_SLICES_MIN, CONIC_SLICES_MAX,
  CONIC_THETA_GAP, CONIC_CHECK_EPS, CONIC_KIND_EPS,
  CONIC_MODE_DEFAULT, CONIC_MODES, CONIC_AXES, CONIC_KINDS, CONIC_COMPARE_ES,
  CONIC_COLORS, CONIC_VERTEX_SIZE_DEFAULT, CONIC_VERTEX_SIZE_MIN, CONIC_VERTEX_SIZE_MAX,
  CONIC_LABEL_LIFT_DEFAULT,
  num, parseConicFocus, conicKind, conicGeometry, resolveConicDirectrix3D,
} from '../js/board3d-conicdirectrix.js';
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
assert(BOARD3D_ALL_CMDS.length === 105 && BOARD3D_ALL_CMDS[101] === 'conicdirectrix3d', 'canonical 注册表第 102 条为 conicdirectrix3d');
assert(BOARD3D_ALL_CMDS[100] === 'loxodrome3d' && BOARD3D_ALL_CMDS[99] === 'viviani3d', 'D101/D100 末条仍保留、仅追加');
assert(BOARD3D_CONICDIRECTRIX_OPS.length === 1 && BOARD3D_CONICDIRECTRIX_OPS[0] === 'conicdirectrix3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('conicdirectrix3d')), '新命令未并入任何历史冻结前缀');
assert(CONIC_E_DEFAULT === 0.6 && CONIC_E_MIN === 0.05 && CONIC_E_MAX === 3 && CONIC_CHECK_EPS === 1e-6 && CONIC_KIND_EPS === 1e-9, '离心率边界/默认与容差');
assert(CONIC_D_DEFAULT === 4 && CONIC_D_MIN === 0.5 && CONIC_D_MAX === 20, '焦准距边界与默认');
assert(CONIC_SAMPLES_DEFAULT === 96 && CONIC_SAMPLES_MIN === 12 && CONIC_SAMPLES_MAX === 512, '采样边界与默认');
assert(CONIC_SLICES_DEFAULT === 48 && CONIC_SLICES_MIN === 12 && CONIC_SLICES_MAX === 128, '对照分段边界与默认');
assert(approx(CONIC_THETA_GAP, 0.02), '渐近线角度裕度');
assert(CONIC_MODE_DEFAULT === 'both' && CONIC_MODES.join('') === 'bothcurvecomparison' && CONIC_AXES.join('') === 'xyz', 'mode/axis 枚举');
assert(CONIC_KINDS.join('') === 'ellipseparabolahyperbola' && CONIC_COMPARE_ES.join(',') === '0.5,1,1.5', '三态类型与对照离心率');
assert(CONIC_COLORS.length === 8 && Object.isFrozen(CONIC_MODES) && Object.isFrozen(CONIC_AXES) && Object.isFrozen(CONIC_KINDS) && Object.isFrozen(CONIC_COMPARE_ES) && Object.isFrozen(CONIC_COLORS), '配色 8 色、枚举冻结');
assert(CONIC_VERTEX_SIZE_DEFAULT === 0.09 && CONIC_VERTEX_SIZE_MIN === 0.01 && CONIC_VERTEX_SIZE_MAX === 1 && CONIC_LABEL_LIFT_DEFAULT === 0.15, '特征点大小/抬升边界与默认');

section('二、默认几何解与三态守恒恒等式');
{
  const g = conicGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.focus, [0, 0, 0]) && g.axis === 'z' && g.mode === 'both', '默认 focus/axis/mode');
  assert(g.e === 0.6 && g.d === 4 && g.kind === 'ellipse', '默认 e=0.6/d=4 → 椭圆');
  assert(approx(g.p, 2.4) && approx(g.aSemi, 3.75) && approx(g.bSemi, 3) && approx(g.c, 2.25) && approx(g.centerA, 2.25), '默认椭圆 a=3.75/b=3/c=2.25/p=2.4/中心 2.25');
  assert(g.vertices.length === 2 && approx(g.vertices[0], -1.5) && approx(g.vertices[1], 6), '椭圆顶点 a=−1.5、6');
  assert(approx(g.aSemi ** 2, g.bSemi ** 2 + g.c ** 2, 1e-9) && approx(g.e, g.c / g.aSemi, 1e-9), '椭圆 a²=b²+c² 且 e=c/a');
  for (const [k, v] of Object.entries(g.checks)) assert(Math.abs(v) < 1e-6, `默认椭圆守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  assert(g.pts.length === 96 && g.pts.every((pt) => approx(pt.r, 0.6 * 4 / (1 - 0.6 * Math.cos(pt.theta)), 1e-3)), '96 采样点满足极坐标式');
  assert(g.pts.every((pt) => approx(pt.r, 0.6 * pt.distDir, 1e-3)), '逐采样点满足第二定义 |PF|=e·dist');

  const para = conicGeometry({ e: 1, d: 5 });
  assert(para.ok && para.kind === 'parabola' && approx(para.p, 5) && approx(para.focal, 2.5) && approx(para.vertices[0], -2.5), '抛物线 e=1/d=5：f=d/2=2.5、顶点 a=−2.5');
  assert(para.aSemi === null && para.centerA === null, '抛物线无半轴/中心');
  for (const [k, v] of Object.entries(para.checks)) assert(Math.abs(v) < 1e-6, `抛物线守恒残差 ${k}≈0`);

  const hyp = conicGeometry({ e: 1.5, d: 4 });
  assert(hyp.ok && hyp.kind === 'hyperbola' && approx(hyp.p, 6) && approx(hyp.aSemi, 4.8) && approx(hyp.centerA, -7.2), '双曲线 e=1.5/d=4：a=4.8/中心−7.2');
  assert(approx(hyp.bSemi, 4.8 * Math.sqrt(1.25), 1e-9) && approx(hyp.c, 7.2) && approx(hyp.c ** 2, hyp.aSemi ** 2 + hyp.bSemi ** 2, 1e-9), '双曲线 b=a√(e²−1)、c²=a²+b²');
  assert(approx(hyp.e, hyp.c / hyp.aSemi, 1e-9) && hyp.vertices.length === 2 && approx(hyp.vertices[0], -2.4) && approx(hyp.vertices[1], -12), '双曲线 e=c/a、两顶点 a=−2.4/−12');
  for (const [k, v] of Object.entries(hyp.checks)) assert(Math.abs(v) < 1e-6, `双曲线守恒残差 ${k}≈0`);

  assert(conicKind(0.5) === 'ellipse' && conicKind(1) === 'parabola' && conicKind(2) === 'hyperbola', 'conicKind 三态分类');
  assert(approx(conicGeometry({ e: 0.6 }).p, 0.6 * 4, 1e-9), '半通径 p=ed');
}

section('三、非默认参数、换轴/平移/数字字符串与 mode 三态');
{
  const a = conicGeometry({});
  const shifted = conicGeometry({ focus: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.focus, [5, -3, 7], 1e-9), '整体平移 focus 生效');
  assert(approx(shifted.p, a.p, 1e-9) && approx(shifted.aSemi, a.aSemi, 1e-9), '平移不改变几何量');
  for (const axis of CONIC_AXES) {
    const g2 = conicGeometry({ axis });
    assert(g2.ok && approx(g2.p, a.p, 1e-9) && approx(g2.aSemi, a.aSemi, 1e-9), `axis=${axis} 几何量不变`);
  }
  for (const mode of CONIC_MODES) assert(conicGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  for (const e of [0.05, 0.3, 0.9, 1.1, 2, 3]) {
    const g = conicGeometry({ e, d: 2 });
    assert(g.ok && Object.values(g.checks).every((v) => Math.abs(v) < 1e-6), `e=${e} 守恒成立`);
  }
  const strs = conicGeometry({ e: '1.5', d: '3', axis: 'x', focus: ['1', '2', '3'], samples: '32', mode: 'comparison' });
  assert(strs.ok && strs.e === 1.5 && strs.d === 3 && strs.samples === 32 && vecApprox(strs.focus, [1, 2, 3], 1e-9), '数字字符串参数接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseConicFocus(['1', '2', '3']), [1, 2, 3]) && parseConicFocus([1, 2]) === null, 'parseConicFocus');
}

section('四、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { e: 0 }, { e: 0.04 }, { e: 3.1 }, { e: 'abc' }, { e: -1 },
  { d: 0 }, { d: 0.4 }, { d: 21 }, { d: 'abc' }, { d: -4 },
  { samples: 11 }, { samples: 513 }, { samples: 12.5 },
  { focus: [1, 2] }, { focus: ['x', 0, 0] }, { focus: null },
  { axis: 'w' }, { axis: 3 }, { axis: null },
  { mode: 'x' }, { mode: 3 },
];
for (const c of geoRejects) assert(conicGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { e: 0 }, { e: 99 }, { d: 0 }, { d: 500 }, { axis: 'q' }, { mode: 'x' },
  { samples: 3 }, { samples: 999 }, { slices: 4 }, { slices: 200 }, { slices: 12.5 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asCurve: 'yes' }, { asFocus: 1 }, { asDirectrix: 'no' }, { asAxes: 0 },
  { asLatusRectum: 1 }, { asVertices: 0 }, { asComparison: 1 }, { asAxis: 0 },
  { asLabels: 1 }, { asReadouts: 0 },
  { curveColor: 'red' }, { focusColor: 'nothex' }, { directrixColor: 'bad' }, { axesColor: 'bad' },
  { latusColor: 'bad' }, { comparisonColor: 'bad' }, { axisColor: 'bad' }, { labelColor: 'bad' },
  { colors: ['#fff'] }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveConicDirectrix3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('五、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveConicDirectrix3D({}, {});
  assert(r.ok && r.items.length === 117, '默认 117 图元');
  assert(r.meta.segmentCount === 101 && r.meta.pointCount === 5 && r.meta.labelCount === 11, '101 线 / 5 点 / 11 标签');
  assert(r.meta.kind === 'ellipse' && approx(r.meta.aSemi, 3.75, 1e-9) && approx(r.meta.p, 2.4, 1e-9), 'meta 类型/半轴/半通径读数');
  assert(r.meta.itemCount === 117 && approx(r.meta.e, 0.6, 1e-9) && approx(r.meta.d, 4, 1e-9), 'meta 计数与 e/d 读数一致');
  const para = resolveConicDirectrix3D({ e: 1 }, {});
  assert(para.ok && para.meta.kind === 'parabola' && para.items.length === 110 && para.meta.pointCount === 2, '抛物线 110 图元 / 2 点');
  const hyp = resolveConicDirectrix3D({ e: 1.5 }, {});
  assert(hyp.ok && hyp.meta.kind === 'hyperbola' && hyp.items.length === 116, '双曲线 116 图元');
  const curve = resolveConicDirectrix3D({ mode: 'curve' }, {});
  assert(curve.ok && curve.items.length === 97 && curve.meta.segmentCount === 97 && curve.meta.pointCount === 0 && curve.meta.labelCount === 0, 'mode=curve 仅 97 线');
  const comp = resolveConicDirectrix3D({ mode: 'comparison' }, {});
  assert(comp.ok && comp.items.length === 255 && comp.meta.segmentCount === 239, 'mode=comparison 三态对照 255 图元 / 239 线');
  const noCurve = resolveConicDirectrix3D({ asCurve: false }, {});
  assert(noCurve.ok && noCurve.meta.segmentCount === 101 - 96, 'asCurve=false 去掉曲线 96 线');
  const noFocus = resolveConicDirectrix3D({ asFocus: false }, {});
  assert(noFocus.ok && noFocus.meta.pointCount === 5 - 3, 'asFocus=false 去掉焦点/第二焦点/中心 3 点');
  const noDir = resolveConicDirectrix3D({ asDirectrix: false }, {});
  assert(noDir.ok && noDir.meta.segmentCount === 100, 'asDirectrix=false 去掉准线 1 线');
  const noAxes = resolveConicDirectrix3D({ asAxes: false }, {});
  assert(noAxes.ok && noAxes.meta.segmentCount === 99, 'asAxes=false 去掉主轴/次轴 2 线');
  const noLatus = resolveConicDirectrix3D({ asLatusRectum: false }, {});
  assert(noLatus.ok && noLatus.meta.segmentCount === 100, 'asLatusRectum=false 去掉通径 1 线');
  const noVerts = resolveConicDirectrix3D({ asVertices: false }, {});
  assert(noVerts.ok && noVerts.meta.pointCount === 3, 'asVertices=false 去掉 2 顶点');
  const noCmp = resolveConicDirectrix3D({ mode: 'comparison', asComparison: false }, {});
  assert(noCmp.ok && noCmp.meta.segmentCount === 239 - 141, 'asComparison=false 去掉三态对照 141 线');
  const off = resolveConicDirectrix3D({ asCurve: false, asFocus: false, asDirectrix: false, asAxes: false, asLatusRectum: false, asVertices: false, asComparison: false, asAxis: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 0, '关闭所有结构后零图元');
  const override = resolveConicDirectrix3D({ mode: 'curve', asAxes: true, asLabels: true }, {});
  assert(override.ok && override.meta.flags.asAxes && override.meta.flags.asLabels && !override.meta.flags.asFocus, '显式布尔开关优先于 mode 默认');
  const axisR = resolveConicDirectrix3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 117, 'axis=x 正常出图、图元数不变');
  const custom = resolveConicDirectrix3D({ curveColor: '#123456', comparisonColor: '#abcdef', slices: 16, samples: 24, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.curveColor === '#123456' && custom.meta.comparisonColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.slices === 16 && custom.meta.samples === 24 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolveConicDirectrix3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888'] }, {});
  assert(arr.ok && arr.meta.curveColor === '#111111' && arr.meta.focusColor === '#222222'
    && arr.meta.directrixColor === '#333333' && arr.meta.axesColor === '#444444'
    && arr.meta.latusColor === '#555555' && arr.meta.comparisonColor === '#666666'
    && arr.meta.axisColor === '#777777' && arr.meta.labelColor === '#888888', '8 色数组生效');
  assert(!resolveConicDirectrix3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 8 色数组原子拒绝');
  const state = { objects: [{ id: 'conicdirectrix3d_dir' }, { id: 'conicdirectrix3d_F' }] };
  const avoid = resolveConicDirectrix3D({ id: 'conicdirectrix3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'conicdirectrix3d_dir' || it.id === 'conicdirectrix3d_F'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveConicDirectrix3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const ids = new Set(r.items.map((it) => it.id));
  assert(ids.size === r.items.length, '默认图元 id 全局唯一');
  const cmdIn = { op: 'conicdirectrix3d', e: 1.5, d: 5 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveConicDirectrix3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('六、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'conicdirectrix3d', id: 'conicdirectrix3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'conicdirectrix3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 117 && added.length === 117, '执行器落地 117 图元');
  assert(approx(rs[0].meta.e, 0.6, 1e-9) && approx(rs[0].meta.p, 2.4, 1e-9), '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'conicdirectrix3d_F' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'conicdirectrix3d', id: 'conicdirectrix3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'conicdirectrix3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'conicdirectrix3d', e: 99 }], apiBad);
  assert(rs4[0].ok === false && /e/.test(rs4[0].error || ''), '执行器对非法 e 原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('七、协议两侧一致性');
{
  assert(BOARD3D_CONICDIRECTRIX_PROMPT.includes('conicdirectrix3d'), '提示词含命令名');
  assert(BOARD3D_CONICDIRECTRIX_PROMPT.includes('第二定义') && BOARD3D_CONICDIRECTRIX_PROMPT.includes('r=ed/(1−e cosθ)'), '提示词含名称与极坐标公式');
  assert(BOARD3D_CONICDIRECTRIX_PROMPT.includes('e=PF/d') && BOARD3D_CONICDIRECTRIX_PROMPT.includes('2D'), '提示词含 e=PF/d 与 2D 隔离声明');
  assert(BOARD3D_CONICDIRECTRIX_PROMPT_OPS.length === 1 && BOARD3D_CONICDIRECTRIX_PROMPT_OPS[0] === 'conicdirectrix3d', '提示词 ops 独立成组');
  assert(isConicdirectrix3DIntent('圆锥曲线第二定义') && isConicdirectrix3DIntent('焦点准线定义')
    && isConicdirectrix3DIntent('e=PF/d') && isConicdirectrix3DIntent('conicdirectrix3d')
    && isConicdirectrix3DIntent('统一定义'), '意图词命中');
  assert(!isConicdirectrix3DIntent('画一个球') && !isConicdirectrix3DIntent('丹德林双球')
    && !isConicdirectrix3DIntent('平面截圆锥') && !isConicdirectrix3DIntent('画椭圆')
    && !isConicdirectrix3DIntent('画一条抛物线') && !isConicdirectrix3DIntent('旋转抛物体体积'), '意图词隔离（丹德林/截面/普通椭圆/抛物线/抛物体 不误切）');
  assert(CONICDIRECTRIX_INTENT_RE instanceof RegExp, '意图正则导出');
  assert(resolveBoardMode({ detect3d: true }, '用第二定义画一个椭圆') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个球') === '2d', '后端普通球语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '圆锥曲线第二定义') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '第二定义') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('八、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_CONICDIRECTRIX_PROMPT') > np.lastIndexOf('BOARD3D_LOXODROME_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'conicdirectrix3d'"), '命令面板登记 conicdirectrix3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'loxodrome3d'"), 'D101 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 105 ops')), '注册表注释随 102 条更新');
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
