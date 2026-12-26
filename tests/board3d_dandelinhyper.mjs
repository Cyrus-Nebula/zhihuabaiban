/**
 * 丹德林双球定理·双曲线分支（dandelinhyper3d · D98）无头回归。
 *
 * 覆盖：常量与历史契约、dandelinHyperGeometry（焦点恒等式 |PF₁−PF₂|=2a、
 *       切线长 |PTᵢ|=|PFᵢ|、e=c/a=cosβ/cosα>1、c²=a²+b²、焦点在截平面、
 *       切圆在锥面、换轴/平移/数字字符串、mode 三态、脏输入原子拒绝）、
 *       resolveDandelinHyper3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、state 避让、api 失败、非法角度拒绝）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_dandelinhyper.mjs
 */
import {
  BOARD3D_DANDELINHYPER_PROMPT, BOARD3D_DANDELINHYPER_PROMPT_OPS,
  BOARD3D_DANDELINHYPER_INTENT_RE, isDandelinHyper3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_DANDELINHYPER_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  DANDELINHYPER_ALPHA_DEFAULT, DANDELINHYPER_ALPHA_MIN, DANDELINHYPER_ALPHA_MAX,
  DANDELINHYPER_BETA_DEFAULT, DANDELINHYPER_BETA_MIN, DANDELINHYPER_BETA_MAX, DANDELINHYPER_BETA_MARGIN,
  DANDELINHYPER_D_DEFAULT, DANDELINHYPER_D_MIN, DANDELINHYPER_D_MAX, DANDELINHYPER_CHECK_EPS,
  DANDELINHYPER_SAMPLES_DEFAULT, DANDELINHYPER_SAMPLES_MIN, DANDELINHYPER_SAMPLES_MAX,
  DANDELINHYPER_SLICES_DEFAULT, DANDELINHYPER_SLICES_MIN, DANDELINHYPER_SLICES_MAX,
  DANDELINHYPER_CONE_GENS_DEFAULT, DANDELINHYPER_CONE_GENS_MIN, DANDELINHYPER_CONE_GENS_MAX, DANDELINHYPER_CONE_STEPS,
  DANDELINHYPER_TAU_MAX, DANDELINHYPER_MODE_DEFAULT, DANDELINHYPER_MODES, DANDELINHYPER_AXES, DANDELINHYPER_COLORS,
  DANDELINHYPER_VERTEX_SIZE_DEFAULT, DANDELINHYPER_VERTEX_SIZE_MIN, DANDELINHYPER_VERTEX_SIZE_MAX, DANDELINHYPER_LABEL_LIFT_DEFAULT,
  num, parseDandelinHyperApex, dandelinHyperGeometry, resolveDandelinHyper3D,
} from '../js/board3d-dandelinhyper.js';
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
assert(BOARD3D_ALL_CMDS.length === 119 && BOARD3D_ALL_CMDS[97] === 'dandelinhyper3d', 'canonical 注册表第 98 条为 dandelinhyper3d');
assert(BOARD3D_ALL_CMDS[96] === 'dandelin3d' && BOARD3D_ALL_CMDS[95] === 'spherezone3d' && BOARD3D_ALL_CMDS[94] === 'tricylinder3d', 'D97/D96/D95 末条仍保留、仅追加');
assert(BOARD3D_DANDELINHYPER_OPS.length === 1 && BOARD3D_DANDELINHYPER_OPS[0] === 'dandelinhyper3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('dandelinhyper3d')), '新命令未并入任何历史冻结前缀');
assert(DANDELINHYPER_ALPHA_DEFAULT === 30 && DANDELINHYPER_ALPHA_MIN === 5 && DANDELINHYPER_ALPHA_MAX === 70, '半顶角边界/默认');
assert(DANDELINHYPER_BETA_DEFAULT === 20 && DANDELINHYPER_BETA_MIN === 5 && DANDELINHYPER_BETA_MAX === 65 && DANDELINHYPER_BETA_MARGIN === 2, '截面角边界/默认/余量');
assert(DANDELINHYPER_D_DEFAULT === 3 && DANDELINHYPER_D_MIN === 0.2 && DANDELINHYPER_D_MAX === 20 && DANDELINHYPER_CHECK_EPS === 1e-7, '轴距边界/默认与容差');
assert(DANDELINHYPER_SAMPLES_DEFAULT === 16 && DANDELINHYPER_SAMPLES_MIN === 6 && DANDELINHYPER_SAMPLES_MAX === 64, '分支采样边界与默认');
assert(DANDELINHYPER_SLICES_DEFAULT === 24 && DANDELINHYPER_SLICES_MIN === 8 && DANDELINHYPER_SLICES_MAX === 128, '折线分段边界与默认');
assert(DANDELINHYPER_CONE_GENS_DEFAULT === 12 && DANDELINHYPER_CONE_GENS_MIN === 4 && DANDELINHYPER_CONE_GENS_MAX === 32 && DANDELINHYPER_CONE_STEPS === 14, '母线数/折线分段常量');
assert(DANDELINHYPER_TAU_MAX > 1 && DANDELINHYPER_TAU_MAX < 2, '采样有限截断 acosh(3)≈1.76');
assert(DANDELINHYPER_VERTEX_SIZE_DEFAULT === 0.09 && DANDELINHYPER_VERTEX_SIZE_MIN === 0.01 && DANDELINHYPER_VERTEX_SIZE_MAX === 1 && DANDELINHYPER_LABEL_LIFT_DEFAULT === 0.15, '小球/抬升边界与默认');
assert(DANDELINHYPER_MODE_DEFAULT === 'both' && DANDELINHYPER_MODES.length === 3 && DANDELINHYPER_AXES.join('') === 'xyz', 'mode 默认与枚举、axis 三轴');
assert(DANDELINHYPER_COLORS.length === 6 && Object.isFrozen(DANDELINHYPER_MODES) && Object.isFrozen(DANDELINHYPER_AXES) && Object.isFrozen(DANDELINHYPER_COLORS), '配色 6 色、枚举冻结');

section('二、默认几何解 α=30° β=20° d=3 与丹德林恒等式');
{
  const g = dandelinHyperGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.apex, [0, 0, 0]) && g.axis === 'z' && g.mode === 'both', '默认 apex/axis/mode');
  assert(g.alpha === 30 && g.beta === 20 && g.d === 3, '默认 alpha=30 beta=20 d=3');
  assert(approx(g.a, 3.34, 1e-3) && approx(g.b, 1.4066, 1e-3) && approx(g.c, 3.6241, 1e-3), 'a=3.34、b≈1.407、c≈3.624');
  assert(approx(g.e, 1.0851, 1e-3) && approx(g.e, g.eTheory, 1e-12), 'e=c/a=cos20°/cos30°≈1.0851>1');
  assert(approx(g.focusDiff, 6.68, 1e-3) && approx(2 * g.a, g.focusDiff, 1e-9), '2a=6.68 焦点恒等式');
  assert(approx(g.c * g.c, g.a * g.a + g.b * g.b, 1e-6), 'c²=a²+b²');
  assert(g.h1 > 0 && g.h2 < 0 && approx(g.h1, 1.2185, 1e-3) && approx(g.h2, -6.494, 1e-3), '球心 h₁≈1.219>0、h₂≈−6.494<0');
  assert(approx(g.rho1, g.h1 * Math.sin(Math.PI / 6), 1e-9) && approx(g.rho2, -g.h2 * Math.sin(Math.PI / 6), 1e-9), '球半径 ρ₁=h₁·sinα、ρ₂=−h₂·sinα');
  assert(approx(g.tangentCircle1.r, g.rho1 * Math.cos(Math.PI / 6), 1e-9) && approx(g.tangentCircle1.w, g.h1 * Math.cos(Math.PI / 6) ** 2, 1e-9), '切圆半径/高度=ρcA、h·cA²');
  for (const [k, v] of Object.entries(g.checks)) {
    assert(Math.abs(v) < 1e-6, `守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  }
  assert(g.pts.length === 32, '默认 32 个采样点（两分支各 16）');
  assert(g.pts.filter((p) => p.sigma === 1).length === 16 && g.pts.filter((p) => p.sigma === -1).length === 16, '两分支各 16 点');
  assert(g.pts.every((pt) => approx(pt.focusDiff, g.focusDiff, 1e-3)), '逐采样点 |PF₁−PF₂|=2a 恒定');
}

section('三、焦点恒等式与切线长相等（Dandelin 证明核心）');
{
  const g = dandelinHyperGeometry({ alpha: 20, beta: 10, d: 5, samples: 24 });
  assert(g.ok, 'α=20 β=10 d=5 几何解成功');
  assert(approx(g.e, Math.cos(10 * Math.PI / 180) / Math.cos(20 * Math.PI / 180), 1e-9), 'e=cosβ/cosα 非默认参数成立');
  assert(g.pts.every((pt) => approx(pt.focusDiff, g.focusDiff, 1e-3)), '非默认参数下逐点 |PF₁−PF₂| 恒定');
  assert(g.checks.tangentErr < 1e-6 && g.checks.focusDiffErr < 1e-6, '切线长与焦点差残差≈0');
  assert(g.checks.inPlaneErr < 1e-6 && g.checks.onConeErr < 1e-6, '采样点在截平面与锥面上');
  assert(approx(g.focusDiff / 2, g.a, 1e-6), '解析实半轴 a 与焦点差一致');
}

section('三b、β→α⁻ 趋抛物线、小 β 趋细长双曲线');
{
  const near = dandelinHyperGeometry({ alpha: 40, beta: 38, d: 2 });
  assert(near.ok && near.e > 1 && approx(near.e, Math.cos(38 * Math.PI / 180) / Math.cos(40 * Math.PI / 180), 1e-9), 'β→α⁻ 离心率趋于 1⁺、公式仍成立');
  const thin = dandelinHyperGeometry({ alpha: 60, beta: 5, d: 4 });
  assert(thin.ok && thin.e > 1.4, 'β 很小得高离心率双曲线');
  assert(dandelinHyperGeometry({ alpha: 40, beta: 38 }).ok, 'β=α−2 恰好合法');
  assert(!dandelinHyperGeometry({ alpha: 40, beta: 39 }).ok, 'β=α−1 不足 margin 拒绝');
  assert(!dandelinHyperGeometry({ alpha: 30, beta: 30 }).ok, 'β=α 拒绝（抛物/退化）');
  assert(!dandelinHyperGeometry({ alpha: 30, beta: 40 }).ok, 'β>α（椭圆侧）拒绝');
}

section('四、mode 三态、换轴/平移/数字字符串不变性');
{
  for (const mode of DANDELINHYPER_MODES) assert(dandelinHyperGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  const a = dandelinHyperGeometry({});
  const shifted = dandelinHyperGeometry({ apex: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.apex, [5, -3, 7], 1e-9), '整体平移 apex 生效');
  assert(approx(shifted.a, a.a, 1e-9) && approx(shifted.focusDiff, a.focusDiff, 1e-9), '平移不改变 Dandelin 几何量');
  for (const axis of DANDELINHYPER_AXES) {
    const g = dandelinHyperGeometry({ axis });
    assert(g.ok && approx(g.a, a.a, 1e-9) && approx(g.e, a.e, 1e-9), `axis=${axis} 几何量不变`);
  }
  for (const alpha of [10, 30, 50, 70]) {
    for (const beta of [5, 10, 20, 30, 50]) {
      if (beta > alpha - DANDELINHYPER_BETA_MARGIN) continue;
      const g = dandelinHyperGeometry({ alpha, beta });
      assert(g.ok && approx(g.e, Math.cos(beta * Math.PI / 180) / Math.cos(alpha * Math.PI / 180), 1e-6), `α=${alpha} β=${beta} 离心率公式成立`);
    }
  }
  const strs = dandelinHyperGeometry({ alpha: '30', beta: '20', d: '3', apex: ['0', '0', '0'], samples: '16', mode: 'both', axis: 'z' });
  assert(strs.ok && strs.alpha === 30 && strs.beta === 20 && strs.d === 3 && strs.samples === 16, '数字字符串 alpha/beta/d/apex/samples 接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseDandelinHyperApex(['1', '2', '3']), [1, 2, 3]) && parseDandelinHyperApex([1, 2]) === null, 'parseDandelinHyperApex');
}

section('五、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { alpha: 0 }, { alpha: 4 }, { alpha: 71 }, { alpha: 'abc' }, { alpha: -30 },
  { beta: 0 }, { beta: 66 }, { beta: 91 }, { beta: 'abc' }, { beta: -20 },
  { d: 0 }, { d: 0.1 }, { d: 21 }, { d: 'abc' }, { d: -3 },
  { apex: [1, 2] }, { apex: ['x', 0, 0] }, { apex: null },
  { axis: 'w' }, { axis: 3 }, { axis: null },
  { mode: 'x' }, { mode: 3 },
  { samples: 5 }, { samples: 65 }, { samples: 12.5 },
  { alpha: 30, beta: 40 }, { alpha: 30, beta: 30 },
];
for (const c of geoRejects) assert(dandelinHyperGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { alpha: 0 }, { alpha: 400 }, { beta: 0 }, { beta: 400 }, { d: 400 }, { mode: 'x' }, { axis: 'q' },
  { samples: 3 }, { samples: 99 }, { slices: 4 }, { slices: 200 }, { slices: 12.5 },
  { generators: 2 }, { generators: 40 }, { generators: 12.5 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asAxis: 'yes' }, { asCone: 1 }, { asPlane: 'no' }, { asBalls: 0 }, { asHyperbola: 0 },
  { asFoci: 'no' }, { asTangents: 1 }, { asLabels: 0 }, { asReadouts: 1 },
  { coneColor: 'red' }, { hyperColor: 'nothex' }, { upperBallColor: 'bad' }, { lowerBallColor: 'bad' },
  { focusColor: 'bad' }, { planeColor: 'bad' }, { labelColor: 'bad' }, { colors: ['#fff'] }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveDandelinHyper3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveDandelinHyper3D({}, {});
  assert(r.ok && r.items.length === 406, '默认 406 图元');
  assert(r.meta.segmentCount === 395 && r.meta.pointCount === 3 && r.meta.labelCount === 8, '395 线 / 3 点 / 8 标签');
  assert(r.meta.itemCount === 406 && approx(r.meta.focusDiff, 6.68, 1e-3), 'meta 计数与焦点差读数一致');
  assert(approx(r.meta.e, 1.0851, 1e-3) && approx(r.meta.eTheory, 1.0851, 1e-3), 'meta 离心率读数');
  const hyp = resolveDandelinHyper3D({ mode: 'hyperbola' }, {});
  assert(hyp.ok && hyp.meta.flags.asCone === false && hyp.meta.flags.asBalls === false && hyp.meta.flags.asPlane === false && hyp.meta.flags.asHyperbola === true, 'hyperbola 模式只突出双曲线与焦点');
  const cmp = resolveDandelinHyper3D({ mode: 'comparison' }, {});
  assert(cmp.ok && cmp.meta.flags.asCone === true && cmp.meta.flags.asBalls === true && cmp.meta.flags.asTangents === true, 'comparison 保留完整对照');
  assert(hyp.items.length < r.items.length && cmp.items.length === r.items.length, '图元数：hyperbola < both = comparison');
  const nz = resolveDandelinHyper3D({ asBalls: false }, {});
  assert(nz.ok && nz.meta.segmentCount === 395 - 3 * 2 * DANDELINHYPER_SLICES_DEFAULT, 'asBalls=false 去掉两球各 3 个大圆');
  const off = resolveDandelinHyper3D({ asAxis: false, asCone: false, asPlane: false, asBalls: false, asHyperbola: false, asFoci: false, asTangents: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 1 && off.items[0].type === 'point', '关闭所有结构后仅保留顶点');
  const axisR = resolveDandelinHyper3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 406, 'axis=x 正常出图、图元数不变');
  const custom = resolveDandelinHyper3D({ coneColor: '#123456', hyperColor: '#abcdef', slices: 32, generators: 8, samples: 10, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.coneColor === '#123456' && custom.meta.hyperColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.slices === 32 && custom.meta.generators === 8 && custom.meta.sampleCount === 20 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolveDandelinHyper3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.coneColor === '#111111' && arr.meta.hyperColor === '#222222'
    && arr.meta.upperBallColor === '#333333' && arr.meta.lowerBallColor === '#444444'
    && arr.meta.focusColor === '#555555' && arr.meta.planeColor === '#666666', '6 色数组生效');
  assert(!resolveDandelinHyper3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'dhny3d_axis' }, { id: 'dhny3d_f1' }] };
  const avoid = resolveDandelinHyper3D({ id: 'dhny3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'dhny3d_axis' || it.id === 'dhny3d_f1'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveDandelinHyper3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const ids = new Set(r.items.map((it) => it.id));
  assert(ids.size === r.items.length, '默认图元 id 全局唯一');
  const cmdIn = { op: 'dandelinhyper3d', alpha: 45, beta: 20 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveDandelinHyper3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'dandelinhyper3d', id: 'dhny3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'dandelinhyper3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 406 && added.length === 406, '执行器落地 406 图元');
  assert(approx(rs[0].meta.focusDiff, 6.68, 1e-3) && approx(rs[0].meta.e, 1.0851, 1e-3), '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'dhny3d_f1' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'dandelinhyper3d', id: 'dhny3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'dandelinhyper3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'dandelinhyper3d', alpha: 30, beta: 30 }], apiBad);
  assert(rs4[0].ok === false && /beta|margin/.test(rs4[0].error || ''), '执行器对 β≥α 原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_DANDELINHYPER_PROMPT.includes('dandelinhyper3d'), '提示词含命令名');
  assert(BOARD3D_DANDELINHYPER_PROMPT.includes('|PF₁−PF₂|') && BOARD3D_DANDELINHYPER_PROMPT.includes('cosβ/cosα'), '提示词含焦点差恒等式与离心率公式');
  assert(BOARD3D_DANDELINHYPER_PROMPT.includes('双曲线') && BOARD3D_DANDELINHYPER_PROMPT.includes('2D'), '提示词含名称与 2D 隔离声明');
  assert(BOARD3D_DANDELINHYPER_PROMPT_OPS.length === 1 && BOARD3D_DANDELINHYPER_PROMPT_OPS[0] === 'dandelinhyper3d', '提示词 ops 独立成组');
  assert(isDandelinHyper3DIntent('丹德林双球·双曲线') && isDandelinHyper3DIntent('圆锥截双曲线的焦点来源')
    && isDandelinHyper3DIntent('双曲线焦点来源') && isDandelinHyper3DIntent('dandelinhyper3d')
    && isDandelinHyper3DIntent('|PF₁−PF₂|=2a'), '意图词命中');
  assert(!isDandelinHyper3DIntent('画一个椭圆') && !isDandelinHyper3DIntent('丹德林双球')
    && !isDandelinHyper3DIntent('PF₁+PF₂=2a') && !isDandelinHyper3DIntent('平面截圆锥画椭圆截面')
    && !isDandelinHyper3DIntent('球带面积') && !isDandelinHyper3DIntent('画一个球'), '意图词隔离（椭圆分支/2D/球带/普通球 不误切）');
  assert(resolveBoardMode({ detect3d: true }, '画圆锥截双曲线的丹德林双球') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个球') === '2d', '后端普通球语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '双曲线焦点来源') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '双曲线焦点来源') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_DANDELINHYPER_PROMPT') > np.lastIndexOf('BOARD3D_DANDELIN_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'dandelinhyper3d'"), '命令面板登记 dandelinhyper3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'dandelin3d'"), 'D97 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 119 ops')), '注册表注释随 98 条更新');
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
