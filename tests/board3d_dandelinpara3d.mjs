/**
 * 丹德林单球定理·抛物线（dandelinpara3d · D99）无头回归。
 *
 * 覆盖：常量与历史契约、dandelinParaGeometry（焦点—准线等距 |PF|=dist(P,准线)、
 *       切线长 |PF|=√(|PC|²−ρ²)、e=1、顶点焦点距=p、焦点在截平面、准线在截平面、
 *       采样点在锥面/截平面、换轴/平移/数字字符串、mode 三态、脏输入原子拒绝）、
 *       resolveDandelinPara3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、state 避让、api 失败、非法角度拒绝）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_dandelinpara3d.mjs
 */
import {
  BOARD3D_DANDELINPARA_PROMPT, BOARD3D_DANDELINPARA_PROMPT_OPS,
  BOARD3D_DANDELINPARA_INTENT_RE, isDandelinPara3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_DANDELINPARA_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  DANDELINPARA_ALPHA_DEFAULT, DANDELINPARA_ALPHA_MIN, DANDELINPARA_ALPHA_MAX,
  DANDELINPARA_D_DEFAULT, DANDELINPARA_D_MIN, DANDELINPARA_D_MAX, DANDELINPARA_CHECK_EPS,
  DANDELINPARA_SAMPLES_DEFAULT, DANDELINPARA_SAMPLES_MIN, DANDELINPARA_SAMPLES_MAX,
  DANDELINPARA_SLICES_DEFAULT, DANDELINPARA_SLICES_MIN, DANDELINPARA_SLICES_MAX,
  DANDELINPARA_CONE_GENS_DEFAULT, DANDELINPARA_CONE_GENS_MIN, DANDELINPARA_CONE_GENS_MAX, DANDELINPARA_CONE_STEPS,
  DANDELINPARA_TAU_MAX, DANDELINPARA_MODE_DEFAULT, DANDELINPARA_MODES, DANDELINPARA_AXES, DANDELINPARA_COLORS,
  DANDELINPARA_VERTEX_SIZE_DEFAULT, DANDELINPARA_VERTEX_SIZE_MIN, DANDELINPARA_VERTEX_SIZE_MAX, DANDELINPARA_LABEL_LIFT_DEFAULT,
  num, parseDandelinParaApex, dandelinParaGeometry, resolveDandelinPara3D,
} from '../js/board3d-dandelinpara3d.js';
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
assert(BOARD3D_ALL_CMDS.length === 116 && BOARD3D_ALL_CMDS[98] === 'dandelinpara3d', 'canonical 注册表第 99 条为 dandelinpara3d');
assert(BOARD3D_ALL_CMDS[97] === 'dandelinhyper3d' && BOARD3D_ALL_CMDS[96] === 'dandelin3d' && BOARD3D_ALL_CMDS[95] === 'spherezone3d', 'D98/D97/D96 末条仍保留、仅追加');
assert(BOARD3D_DANDELINPARA_OPS.length === 1 && BOARD3D_DANDELINPARA_OPS[0] === 'dandelinpara3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('dandelinpara3d')), '新命令未并入任何历史冻结前缀');
assert(DANDELINPARA_ALPHA_DEFAULT === 30 && DANDELINPARA_ALPHA_MIN === 5 && DANDELINPARA_ALPHA_MAX === 70, '半顶角边界/默认');
assert(DANDELINPARA_D_DEFAULT === 3 && DANDELINPARA_D_MIN === 0.2 && DANDELINPARA_D_MAX === 20 && DANDELINPARA_CHECK_EPS === 1e-7, '轴距边界/默认与容差');
assert(DANDELINPARA_SAMPLES_DEFAULT === 16 && DANDELINPARA_SAMPLES_MIN === 6 && DANDELINPARA_SAMPLES_MAX === 64, '采样边界与默认');
assert(DANDELINPARA_SLICES_DEFAULT === 24 && DANDELINPARA_SLICES_MIN === 8 && DANDELINPARA_SLICES_MAX === 128, '折线分段边界与默认');
assert(DANDELINPARA_CONE_GENS_DEFAULT === 12 && DANDELINPARA_CONE_GENS_MIN === 4 && DANDELINPARA_CONE_GENS_MAX === 32 && DANDELINPARA_CONE_STEPS === 14, '母线数/折线分段常量');
assert(DANDELINPARA_TAU_MAX === 2.5, '采样有限截断 |τ|≤2.5');
assert(DANDELINPARA_VERTEX_SIZE_DEFAULT === 0.09 && DANDELINPARA_VERTEX_SIZE_MIN === 0.01 && DANDELINPARA_VERTEX_SIZE_MAX === 1 && DANDELINPARA_LABEL_LIFT_DEFAULT === 0.15, '小球/抬升边界与默认');
assert(DANDELINPARA_MODE_DEFAULT === 'both' && DANDELINPARA_MODES.length === 3 && DANDELINPARA_AXES.join('') === 'xyz', 'mode 默认与枚举、axis 三轴');
assert(DANDELINPARA_COLORS.length === 6 && Object.isFrozen(DANDELINPARA_MODES) && Object.isFrozen(DANDELINPARA_AXES) && Object.isFrozen(DANDELINPARA_COLORS), '配色 6 色、枚举冻结');

section('二、默认几何解 α=30° d=3 与丹德林恒等式');
{
  const g = dandelinParaGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.apex, [0, 0, 0]) && g.axis === 'z' && g.mode === 'both', '默认 apex/axis/mode');
  assert(g.alpha === 30 && g.d === 3, '默认 alpha=30 d=3');
  assert(approx(g.h, 1.5, 1e-9) && approx(g.rho, 0.75, 1e-9), '球心 h=1.5、ρ=0.75');
  assert(approx(g.p, 0.433013, 1e-5) && approx(g.xv, -0.866025, 1e-5) && approx(g.wv, 1.5, 1e-9), '焦距参数 p≈0.433、顶点 xv≈−0.866、wv=1.5');
  assert(vecApprox(g.F, [-0.649519, 0, 1.875], 1e-5), '焦点 F=(−0.6495,0,1.875)');
  assert(approx(g.adir, -1.082532, 1e-5) && approx(g.wc, 1.125, 1e-9), '准线 a_dir≈−1.0825、w_c=1.125');
  assert(approx(g.tangentCircle.r, g.rho * Math.cos(Math.PI / 6), 1e-9) && approx(g.tangentCircle.w, g.h * Math.cos(Math.PI / 6) ** 2, 1e-9), '切圆半径 ρcA、高度 h·cA²');
  for (const [k, v] of Object.entries(g.checks)) {
    assert(Math.abs(v) < 1e-6, `守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  }
  assert(g.pts.length === 16, '默认 16 个采样点');
  assert(g.pts.every((pt) => approx(pt.ratio, 1, 1e-9)), '逐采样点离心率 e=1（|PF|/dist=1）');
  assert(g.pts.every((pt) => approx(pt.dF, pt.dD, 1e-9)), '逐采样点 |PF|=dist(P,准线)');
}

section('三、焦点—准线等距与切线长相等（Dandelin 证明核心）');
{
  const g = dandelinParaGeometry({ alpha: 45, d: 5, samples: 24 });
  assert(g.ok, 'α=45 d=5 几何解成功');
  assert(approx(g.h, 2.5, 1e-9) && approx(g.rho, 2.5 * Math.sin(Math.PI / 4), 1e-9), '非默认 h=2.5、ρ=h·sinα');
  assert(g.pts.every((pt) => approx(pt.dF, pt.dD, 1e-6)), '非默认参数下逐点 |PF|=dist(P,准线)');
  assert(g.checks.tangentErr < 1e-6 && g.checks.focusDirectrixErr < 1e-6 && g.checks.ratioErr < 1e-6, '切线长/焦点准线/离心率残差≈0');
  assert(g.checks.inPlaneErr < 1e-6 && g.checks.onConeErr < 1e-6, '采样点在截平面与锥面上');
  assert(approx(g.checks.vertexFocusErr, 0, 1e-6), '顶点到焦点距离=p');
}

section('四、mode 三态、换轴/平移/数字字符串不变性');
{
  for (const mode of DANDELINPARA_MODES) assert(dandelinParaGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  const a = dandelinParaGeometry({});
  const shifted = dandelinParaGeometry({ apex: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.apex, [5, -3, 7], 1e-9), '整体平移 apex 生效');
  assert(approx(shifted.p, a.p, 1e-9) && approx(shifted.rho, a.rho, 1e-9), '平移不改变 Dandelin 几何量');
  for (const axis of DANDELINPARA_AXES) {
    const g = dandelinParaGeometry({ axis });
    assert(g.ok && approx(g.p, a.p, 1e-9) && approx(g.rho, a.rho, 1e-9), `axis=${axis} 几何量不变`);
  }
  for (const alpha of [10, 30, 50, 70]) {
    for (const d of [0.5, 3, 8, 20]) {
      const g = dandelinParaGeometry({ alpha, d });
      assert(g.ok && g.pts.every((pt) => approx(pt.ratio, 1, 1e-6)), `α=${alpha} d=${d} e=1 成立`);
    }
  }
  const strs = dandelinParaGeometry({ alpha: '30', d: '3', apex: ['0', '0', '0'], samples: '16', mode: 'both', axis: 'z' });
  assert(strs.ok && strs.alpha === 30 && strs.d === 3 && strs.samples === 16, '数字字符串 alpha/d/apex/samples 接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseDandelinParaApex(['1', '2', '3']), [1, 2, 3]) && parseDandelinParaApex([1, 2]) === null, 'parseDandelinParaApex');
}

section('五、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { alpha: 0 }, { alpha: 4 }, { alpha: 71 }, { alpha: 'abc' }, { alpha: -30 },
  { d: 0 }, { d: 0.1 }, { d: 21 }, { d: 'abc' }, { d: -3 },
  { apex: [1, 2] }, { apex: ['x', 0, 0] }, { apex: null },
  { axis: 'w' }, { axis: 3 }, { axis: null },
  { mode: 'x' }, { mode: 3 },
  { samples: 5 }, { samples: 65 }, { samples: 12.5 },
];
for (const c of geoRejects) assert(dandelinParaGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { alpha: 0 }, { alpha: 400 }, { d: 400 }, { mode: 'x' }, { axis: 'q' },
  { samples: 3 }, { samples: 99 }, { slices: 4 }, { slices: 200 }, { slices: 12.5 },
  { generators: 2 }, { generators: 40 }, { generators: 12.5 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asAxis: 'yes' }, { asCone: 1 }, { asPlane: 'no' }, { asBalls: 0 }, { asParabola: 0 },
  { asFoci: 'no' }, { asDirectrix: 1 }, { asTangents: 1 }, { asLabels: 0 }, { asReadouts: 1 },
  { coneColor: 'red' }, { paraColor: 'nothex' }, { ballColor: 'bad' }, { focusColor: 'bad' },
  { directrixColor: 'bad' }, { tangentColor: 'bad' }, { labelColor: 'bad' }, { colors: ['#fff'] }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveDandelinPara3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveDandelinPara3D({}, {});
  assert(r.ok && r.items.length === 298, '默认 298 图元');
  assert(r.meta.segmentCount === 285 && r.meta.pointCount === 4 && r.meta.labelCount === 9, '285 线 / 4 点 / 9 标签');
  assert(r.meta.itemCount === 298 && approx(r.meta.p, 0.433, 1e-9), 'meta 计数与焦参数读数一致');
  assert(approx(r.meta.h, 1.5, 1e-9) && vecApprox(r.meta.F, [-0.6495, 0, 1.875], 1e-9), 'meta 球心/焦点读数');
  const para = resolveDandelinPara3D({ mode: 'parabola' }, {});
  assert(para.ok && para.meta.flags.asCone === false && para.meta.flags.asBalls === false && para.meta.flags.asPlane === false
    && para.meta.flags.asTangents === false && para.meta.flags.asParabola === true && para.meta.flags.asDirectrix === true, 'parabola 模式只突出抛物线与焦点/准线');
  const cmp = resolveDandelinPara3D({ mode: 'comparison' }, {});
  assert(cmp.ok && cmp.meta.flags.asCone === true && cmp.meta.flags.asBalls === true && cmp.meta.flags.asTangents === true, 'comparison 保留完整对照');
  assert(para.items.length < r.items.length && cmp.items.length === r.items.length, '图元数：parabola < both = comparison');
  const nb = resolveDandelinPara3D({ asBalls: false }, {});
  assert(nb.ok && nb.meta.segmentCount === 285 - 3 * DANDELINPARA_SLICES_DEFAULT, 'asBalls=false 去掉单球 3 个大圆');
  const nd = resolveDandelinPara3D({ asDirectrix: false }, {});
  assert(nd.ok && nd.meta.segmentCount === 284, 'asDirectrix=false 去掉准线 1 条');
  const off = resolveDandelinPara3D({ asAxis: false, asCone: false, asPlane: false, asBalls: false, asParabola: false, asFoci: false, asDirectrix: false, asTangents: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 1 && off.items[0].type === 'point', '关闭所有结构后仅保留锥顶');
  const axisR = resolveDandelinPara3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 298, 'axis=x 正常出图、图元数不变');
  const custom = resolveDandelinPara3D({ coneColor: '#123456', paraColor: '#abcdef', slices: 32, generators: 8, samples: 10, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.coneColor === '#123456' && custom.meta.paraColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.slices === 32 && custom.meta.generators === 8 && custom.meta.sampleCount === 10 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolveDandelinPara3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.coneColor === '#111111' && arr.meta.paraColor === '#222222'
    && arr.meta.ballColor === '#333333' && arr.meta.focusColor === '#444444'
    && arr.meta.directrixColor === '#555555' && arr.meta.tangentColor === '#666666', '6 色数组生效');
  assert(!resolveDandelinPara3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'dpara3d_axis' }, { id: 'dpara3d_f' }] };
  const avoid = resolveDandelinPara3D({ id: 'dpara3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'dpara3d_axis' || it.id === 'dpara3d_f'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveDandelinPara3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const ids = new Set(r.items.map((it) => it.id));
  assert(ids.size === r.items.length, '默认图元 id 全局唯一');
  const cmdIn = { op: 'dandelinpara3d', alpha: 45, d: 5 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveDandelinPara3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'dandelinpara3d', id: 'dpara3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'dandelinpara3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 298 && added.length === 298, '执行器落地 298 图元');
  assert(approx(rs[0].meta.p, 0.433, 1e-9) && approx(rs[0].meta.rho, 0.75, 1e-9), '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'dpara3d_f' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'dandelinpara3d', id: 'dpara3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'dandelinpara3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'dandelinpara3d', alpha: 0 }], apiBad);
  assert(rs4[0].ok === false && /alpha/.test(rs4[0].error || ''), '执行器对非法 alpha 原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_DANDELINPARA_PROMPT.includes('dandelinpara3d'), '提示词含命令名');
  assert(BOARD3D_DANDELINPARA_PROMPT.includes('准线') && BOARD3D_DANDELINPARA_PROMPT.includes('e=1'), '提示词含焦点—准线与离心率 1');
  assert(BOARD3D_DANDELINPARA_PROMPT.includes('抛物线') && BOARD3D_DANDELINPARA_PROMPT.includes('2D'), '提示词含名称与 2D 隔离声明');
  assert(BOARD3D_DANDELINPARA_PROMPT_OPS.length === 1 && BOARD3D_DANDELINPARA_PROMPT_OPS[0] === 'dandelinpara3d', '提示词 ops 独立成组');
  assert(isDandelinPara3DIntent('丹德林单球·抛物线') && isDandelinPara3DIntent('抛物线焦点来源')
    && isDandelinPara3DIntent('抛物线准线') && isDandelinPara3DIntent('dandelinpara3d')
    && isDandelinPara3DIntent('PF=准线距'), '意图词命中');
  assert(!isDandelinPara3DIntent('画一条抛物线') && !isDandelinPara3DIntent('画一个抛物线函数')
    && !isDandelinPara3DIntent('旋转抛物体') && !isDandelinPara3DIntent('丹德林双球')
    && !isDandelinPara3DIntent('双曲线焦点来源') && !isDandelinPara3DIntent('球带面积')
    && !isDandelinPara3DIntent('画一个球'), '意图词隔离（2D 抛物线/抛物体/椭圆双球/双曲线/球带/普通球 不误切）');
  assert(resolveBoardMode({ detect3d: true }, '画圆锥截抛物线的丹德林单球') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个球') === '2d', '后端普通球语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '抛物线焦点来源') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '抛物线焦点来源') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_DANDELINPARA_PROMPT') > np.lastIndexOf('BOARD3D_DANDELINHYPER_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'dandelinpara3d'"), '命令面板登记 dandelinpara3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'dandelinhyper3d'"), 'D98 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 116 ops')), '注册表注释随 99 条更新');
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
