/**
 * 悬链面（catenoid3d · D105）无头回归。
 *
 * 覆盖：常量与历史契约、catenoidFrame（正交参数网 E=cosh²(s/a)/F=0/G=a²cosh²(s/a)、
 *       |N|=1、e=−1/f=0/g=a、H=0、K=−1/(a²cosh⁴(s/a))、面积密度）、
 *       catenoidGeometry（默认 a=1/H=2/V=π 的边界圆半径≈3.7622、面积 A≈98.3002、
 *       八类守恒残差、固定步长差分曲率独立复算、与正螺旋面局部等距、旋转面归属、
 *       二维 Simpson 面积）、非默认参数/换轴/平移/数字字符串、mode 三态、
 *       脏输入原子拒绝、resolveCatenoid3D（图元/开关/样式/64 字符 id/state 避让/只读）、
 *       执行器集成、协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_catenoid.mjs
 */
import {
  BOARD3D_CATENOID_PROMPT, BOARD3D_CATENOID_PROMPT_OPS,
  CATENOID_INTENT_RE, isCatenoid3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_CATENOID_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  CATENOID_A_DEFAULT, CATENOID_A_MIN, CATENOID_A_MAX,
  CATENOID_H_DEFAULT, CATENOID_H_MIN, CATENOID_H_MAX,
  CATENOID_V_DEFAULT, CATENOID_V_MIN, CATENOID_V_MAX,
  CATENOID_SLINES_DEFAULT, CATENOID_SLINES_MIN, CATENOID_SLINES_MAX,
  CATENOID_VLINES_DEFAULT, CATENOID_VLINES_MIN, CATENOID_VLINES_MAX,
  CATENOID_SSTEPS_DEFAULT, CATENOID_SSTEPS_MIN, CATENOID_SSTEPS_MAX,
  CATENOID_VSTEPS_DEFAULT, CATENOID_VSTEPS_MIN, CATENOID_VSTEPS_MAX,
  CATENOID_AREA_CHECK_STEPS, CATENOID_DIFF_H, CATENOID_CHECK_EPS, CATENOID_CURV_TOL,
  CATENOID_MODE_DEFAULT, CATENOID_MODES, CATENOID_AXES,
  CATENOID_COLORS, CATENOID_VERTEX_SIZE_DEFAULT, CATENOID_VERTEX_SIZE_MIN, CATENOID_VERTEX_SIZE_MAX,
  CATENOID_LABEL_LIFT_DEFAULT,
  num, catenoidPoint, catenoidFrame, catenoidIsometry, catenoidCurvatureFD,
  catenoidAnalyticArea, catenoidSimpsonArea, catenoidCheckSteps, catenoidGeometry, resolveCatenoid3D,
} from '../js/board3d-catenoid.js';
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
assert(BOARD3D_ALL_CMDS.length === 115 && BOARD3D_ALL_CMDS[104] === 'catenoid3d', 'canonical 注册表第 105 条为 catenoid3d');
assert(BOARD3D_ALL_CMDS[103] === 'helicoid3d' && BOARD3D_ALL_CMDS[102] === 'torusknot3d', 'D104/D103 末条仍保留、仅追加');
assert(BOARD3D_CATENOID_OPS.length === 1 && BOARD3D_CATENOID_OPS[0] === 'catenoid3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('catenoid3d')), '新命令未并入任何历史冻结前缀');
assert(CATENOID_A_DEFAULT === 1 && CATENOID_A_MIN === 0.2 && CATENOID_A_MAX === 5, '喉半径 a 边界/默认');
assert(CATENOID_H_DEFAULT === 2 && CATENOID_H_MIN === 0.2 && CATENOID_H_MAX === 10, '半高 H 边界/默认');
assert(approx(CATENOID_V_DEFAULT, Math.PI) && CATENOID_V_MIN === 0.5 && approx(CATENOID_V_MAX, 2 * Math.PI), '半角 V 边界/默认');
assert(CATENOID_SLINES_DEFAULT === 7 && CATENOID_SLINES_MIN === 3 && CATENOID_SLINES_MAX === 25, 'sLines 边界/默认');
assert(CATENOID_VLINES_DEFAULT === 12 && CATENOID_VLINES_MIN === 4 && CATENOID_VLINES_MAX === 48, 'vLines 边界/默认');
assert(CATENOID_SSTEPS_DEFAULT === 16 && CATENOID_SSTEPS_MIN === 4 && CATENOID_SSTEPS_MAX === 64, 'sSteps 边界/默认');
assert(CATENOID_VSTEPS_DEFAULT === 24 && CATENOID_VSTEPS_MIN === 4 && CATENOID_VSTEPS_MAX === 96, 'vSteps 边界/默认');
assert(CATENOID_AREA_CHECK_STEPS === 256 && CATENOID_DIFF_H === 2e-3 && CATENOID_CHECK_EPS === 1e-6 && CATENOID_CURV_TOL === 1e-5, '高精度积分步数/差分步长/容差');
assert(CATENOID_MODE_DEFAULT === 'both' && CATENOID_MODES.join('') === 'bothsurfacecircles' && CATENOID_AXES.join('') === 'xyz', 'mode/axis 枚举');
assert(CATENOID_COLORS.length === 7 && Object.isFrozen(CATENOID_MODES) && Object.isFrozen(CATENOID_AXES) && Object.isFrozen(CATENOID_COLORS), '配色 7 色、枚举冻结');
assert(CATENOID_VERTEX_SIZE_DEFAULT === 0.09 && CATENOID_VERTEX_SIZE_MIN === 0.01 && CATENOID_VERTEX_SIZE_MAX === 1 && CATENOID_LABEL_LIFT_DEFAULT === 0.15, '特征点大小/抬升边界与默认');
assert(num('1') === 1, 'num 数字字符串解析');

section('二、解析活动标架与第一/第二基本形式');
{
  const fr = catenoidFrame(1, 1, 0.7);
  const ch = Math.cosh(1), sh = Math.sinh(1);
  assert(vecApprox(fr.P, catenoidPoint(1, 1, 0.7), 1e-12), 'P(s,v)=(a cosh(s/a)cos v,a cosh(s/a)sin v,s)');
  assert(approx(fr.E, ch * ch, 1e-12) && approx(fr.F, 0, 1e-12) && approx(fr.G, ch * ch, 1e-12), 'E=cosh²(s/a)、F=0、G=a²cosh²(s/a)');
  assert(approx(Math.hypot(...fr.N), 1, 1e-12), '单位法向 |N|=1');
  assert(approx(fr.e, -1, 1e-12) && approx(fr.f, 0, 1e-12) && approx(fr.g, 1, 1e-12), 'a=1 时 e=−1、f=0、g=1');
  assert(approx(fr.H, 0, 1e-12), '平均曲率 H=0（旋转极小曲面）');
  assert(approx(fr.K, -1 / (ch ** 4), 1e-12), '高斯曲率 K=−1/(a²cosh⁴(s/a))');
  assert(approx(fr.areaDensity, ch * ch, 1e-12) && approx(fr.rho, ch, 1e-12), '面积密度=a cosh²(s/a)、半径 ρ=a cosh(s/a)');
  const iso = catenoidIsometry(1, 1);
  assert(approx(iso.u, sh, 1e-12) && approx(iso.dudsd, ch, 1e-12), '等距对应 u=a sinh(s/a)、du/ds=cosh(s/a)');
  for (const [s, v] of [[0, 0], [-1.5, -1.2], [2, 2.5]]) {
    const f = catenoidFrame(1, s, v);
    const fd = catenoidCurvatureFD(1, s, v);
    assert(approx(f.H, 0, 1e-12) && approx(f.K, -1 / (Math.cosh(s) ** 4), 1e-12), `点(s=${s},v=${v}) 解析 H=0、K<0`);
    assert(Math.abs(fd.H) < 1e-6, `点(s=${s},v=${v}) 差分平均曲率 |H|≈0`);
    assert(approx(fd.K, f.K, 1e-4), `点(s=${s},v=${v}) 差分高斯曲率与解析一致`);
  }
}

section('三、默认几何解与八类守恒恒等式');
{
  const g = catenoidGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(g.a === 1 && g.H === 2 && approx(g.V, Math.PI) && g.axis === 'z' && g.mode === 'both', '默认 a/H/V/axis/mode');
  assert(g.sLines === 7 && g.vLines === 12 && g.sSteps === 16 && g.vSteps === 24, '默认网线/分段');
  assert(approx(g.throatRadius, 1, 1e-9) && approx(g.rimRadius, 3.7621956911, 1e-8) && approx(g.height, 4, 1e-9), '默认喉圆/边界圆/高');
  assert(approx(g.isoUMax, 3.6268604078, 1e-8), '对应正螺旋面径向 |u|≤a sinh(H/a)≈3.6269');
  assert(approx(g.area, 98.3001739979, 1e-7) && approx(g.simpsonArea, g.area, 1e-6) && catenoidCheckSteps(g.a, g.H) === 256, '默认面积 A≈98.3002 与 256 步 Simpson 核对');
  assert(approx(g.kMin, -1, 1e-9) && approx(g.kMax, -1 / (Math.cosh(2) ** 4), 1e-9), 'K∈[−1/a²,−1/(a²cosh⁴(H/a))]');
  assert(g.kMax < 0, '高斯曲率处处为负');
  for (const key of ['orthErr', 'metricErr', 'normalErr', 'meanErr', 'gaussErr', 'isomErr', 'revolveErr', 'areaErr']) {
    assert(g.checks[key] < CATENOID_CURV_TOL, `守恒残差 ${key}=${g.checks[key].toExponential(2)} 在容差内`);
  }
  // 旋转面归属与上下对称、与正螺旋面等距逐点核对
  for (let i = 0; i <= 20; i++) {
    const s = -g.H + 2 * g.H * i / 20;
    const fr = catenoidFrame(g.a, s, 0.9);
    const rho = Math.hypot(fr.P[0], fr.P[1]);
    const rhoNeg = Math.hypot(...catenoidPoint(g.a, -s, 0.9).slice(0, 2));
    const iso = catenoidIsometry(g.a, s);
    assert(Math.abs(rho - g.a * Math.cosh(s / g.a)) < 1e-9 && Math.abs(rho - rhoNeg) < 1e-9, `s=${s.toFixed(3)} 旋转面归属与上下对称`);
    assert(Math.abs(iso.dudsd * iso.dudsd - fr.E) < 1e-9 && Math.abs((iso.u * iso.u + g.a * g.a) - fr.G) < 1e-9, `s=${s.toFixed(3)} 与正螺旋面第一基本形式等距`);
  }
  // 面积解析式与复合 Simpson / 网格积分
  for (const ss of [4, 8, 16, 32, 64]) {
    const S = catenoidSimpsonArea(g.a, g.H, g.V, ss, 8);
    assert(Math.abs(S - g.area) / g.area <= (ss <= 4 ? 6e-2 : ss <= 8 ? 5e-3 : ss <= 16 ? 5e-4 : ss <= 32 ? 3e-5 : 2e-6), `sSteps=${ss} Simpson 面积相对误差收敛`);
  }
  assert(approx(catenoidAnalyticArea(1, 2, Math.PI), g.area, 1e-12), '解析面积公式自洽');
}

section('四、非默认参数、换轴/平移/数字字符串与 mode 三态');
{
  const a = catenoidGeometry({});
  const shifted = catenoidGeometry({ center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.center, [5, -3, 7], 1e-9), '整体平移 center 生效');
  assert(approx(shifted.area, a.area, 1e-6) && approx(shifted.rimRadius, a.rimRadius, 1e-9), '平移不改变面积与半径');
  for (const axis of CATENOID_AXES) {
    const g2 = catenoidGeometry({ axis });
    assert(g2.ok && approx(g2.area, a.area, 1e-6) && approx(g2.rimRadius, a.rimRadius, 1e-9), `axis=${axis} 面积与半径不变`);
  }
  const big = catenoidGeometry({ a: 1.5, H: 3, V: Math.PI, axis: 'x', center: [1, 2, 3] });
  assert(big.ok && approx(big.area, 221.17539150, 1e-5) && approx(big.rimRadius, 5.64329354, 1e-6) && approx(big.kMin, -4 / 9, 1e-9), '非默认 a=1.5/H=3 换轴平移守恒成立');
  const small = catenoidGeometry({ a: '0.5', H: '1', V: '2' });
  assert(small.ok && approx(small.area, 15.64495860, 1e-6) && approx(small.rimRadius, 1.88109785, 1e-6) && approx(small.kMin, -4, 1e-9), '数字字符串参数与 a=0.5/H=1/V=2 面积/曲率正确');
  const half = catenoidGeometry({ a: 1, H: Math.PI / 2, V: Math.PI / 2 });
  assert(half.ok && approx(half.area, 23.07551956, 1e-6) && approx(half.rimRadius, 2.50917848, 1e-6), 'H=V=π/2 面积与边界圆正确');
  for (const mode of CATENOID_MODES) assert(catenoidGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  for (const [sSteps, vSteps] of [[4, 4], [8, 12], [24, 32], [64, 96]]) {
    assert(catenoidGeometry({ sSteps, vSteps }).ok, `sSteps=${sSteps}/vSteps=${vSteps} 守恒成立`);
  }
}

section('五、脏输入原子拒绝');
{
  const bad = [
    { a: 0.1 }, { a: 5.1 }, { a: 'x' }, { a: NaN }, { a: Infinity },
    { H: 0.1 }, { H: 11 }, { V: 0.4 }, { V: 7 },
    { axis: 'w' }, { center: [1, 2] }, { center: 'x' }, { mode: 'invalid' },
    { sLines: 2 }, { sLines: 26 }, { sLines: 3.5 }, { vLines: 3 }, { vLines: 49 },
    { sSteps: 5 }, { sSteps: 3 }, { sSteps: 65 }, { vSteps: 5 }, { vSteps: 97 },
    { frameS: 3 }, { frameV: 4 }, { frameS: 'x' },
    { opacity: 'x' },
    { surfaceColor: 'red' }, { circleColor: '#12345g' }, { axisColor: 123 },
    { vertexSize: 0.005 }, { vertexSize: 1.1 }, { labelLift: -1 }, { labelLift: 6 },
    { frameScale: 0.05 }, { frameScale: 4 }, { asSurface: 'yes' }, { asAxis: 1 },
    { id: '' }, { id: 'a'.repeat(65) }, { id: 123 }, { colors: ['#111111'] },
  ];
  for (const cmd of bad) {
    const r = resolveCatenoid3D(cmd, {});
    assert(!r.ok && typeof r.error === 'string' && r.error.length > 0, `脏输入 ${JSON.stringify(cmd).slice(0, 60)} 原子拒绝`);
  }
  for (const cmd of [null, undefined, [], 'x', 42]) {
    assert(!resolveCatenoid3D(cmd, {}).ok, `非对象命令 ${String(cmd)} 原子拒绝`);
  }
  assert(!catenoidGeometry(null).ok && !catenoidGeometry([]).ok, '几何解拒绝空/数组入参');
  assert(catenoidGeometry({ sSteps: 4, vSteps: 4, a: 0.2, H: 10, V: 0.5 }).ok, '极端但合法组合仍守恒通过');
}

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveCatenoid3D({});
  assert(r.ok && r.items.length === 549, '默认 549 图元');
  assert(r.meta.segmentCount === 532 && r.meta.pointCount === 6 && r.meta.labelCount === 11, '默认 532 线 + 6 点 + 11 标签');
  assert(r.items.every((it) => it.id && typeof it.id === 'string' && it.id.length <= 64), '全部图元 id 合法且 ≤64 字符');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), '图元类型均在 3D 分支范围内');
  const ids = new Set(r.items.map((it) => it.id));
  assert(ids.size === r.items.length, '默认图元 id 全局唯一');
  const byMode = {};
  for (const mode of CATENOID_MODES) {
    const x = resolveCatenoid3D({ mode }, {});
    byMode[mode] = x;
    assert(x.ok && x.meta.mode === mode, `mode=${mode} 出图成功`);
  }
  assert(byMode.surface.items.length === 410 && byMode.circles.items.length === 127, 'surface=410 / circles=127 图元');
  assert(!byMode.surface.meta.flags.asCircles && !byMode.surface.meta.flags.asFrame && !byMode.surface.meta.flags.asPoints, 'surface 模式关闭纬圆/标架/特征点');
  assert(!byMode.circles.meta.flags.asSurface && !byMode.circles.meta.flags.asEdges, 'circles 模式关闭曲面/边界');
  const noSurface = resolveCatenoid3D({ asSurface: false }, {});
  assert(noSurface.ok && noSurface.meta.segmentCount === 532 - 360, 'asSurface=false 去掉 360 条网线');
  const noCircles = resolveCatenoid3D({ asCircles: false }, {});
  assert(noCircles.ok && noCircles.meta.segmentCount === 532 - 120, 'asCircles=false 去掉 120 条高亮纬圆');
  const noEdges = resolveCatenoid3D({ asEdges: false }, {});
  assert(noEdges.ok && noEdges.meta.segmentCount === 532 - 48, 'asEdges=false 去掉 48 条边界圆线段');
  const noAxis = resolveCatenoid3D({ asAxis: false }, {});
  assert(noAxis.ok && noAxis.meta.segmentCount === 532 - 1 && noAxis.meta.pointCount === 5, 'asAxis=false 去掉轴与 O 点');
  const noFrame = resolveCatenoid3D({ asFrame: false }, {});
  assert(noFrame.ok && noFrame.meta.segmentCount === 532 - 3, 'asFrame=false 去掉正交活动标架 3 线');
  const noPoints = resolveCatenoid3D({ asPoints: false }, {});
  assert(noPoints.ok && noPoints.meta.pointCount === 1, 'asPoints=false 去掉 5 特征点');
  const noLabels = resolveCatenoid3D({ asLabels: false }, {});
  assert(noLabels.ok && noLabels.meta.labelCount === 11 - 4, 'asLabels=false 去掉 4 标注');
  const noReadouts = resolveCatenoid3D({ asReadouts: false }, {});
  assert(noReadouts.ok && noReadouts.meta.labelCount === 11 - 7, 'asReadouts=false 去掉 7 读数');
  const off = resolveCatenoid3D({ asSurface: false, asCircles: false, asEdges: false, asAxis: false, asFrame: false, asPoints: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 0, '关闭所有结构后零图元');
  const override = resolveCatenoid3D({ mode: 'circles', asSurface: true, asLabels: true }, {});
  assert(override.ok && override.meta.flags.asSurface && override.meta.flags.asLabels && !override.meta.flags.asReadouts, '显式布尔开关优先于 mode 默认');
  const axisR = resolveCatenoid3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 549, 'axis=x 正常出图、图元数不变');
  const custom = resolveCatenoid3D({ surfaceColor: '#123456', circleColor: '#abcdef', sLines: 5, vLines: 8, sSteps: 8, vSteps: 12, frameS: 0, frameV: 0.5, vertexSize: 0.2, labelLift: 1, frameScale: 1.2, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.surfaceColor === '#123456' && custom.meta.circleColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.sLines === 5 && custom.meta.vLines === 8 && custom.meta.sSteps === 8 && custom.meta.vSteps === 12
    && custom.meta.frameS === 0 && custom.meta.frameV === 0.5
    && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.frameScale === 1.2 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/标架/透明度/分段生效');
  const arr = resolveCatenoid3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777'] }, {});
  assert(arr.ok && arr.meta.surfaceColor === '#111111' && arr.meta.circleColor === '#222222'
    && arr.meta.edgeColor === '#333333' && arr.meta.axisColor === '#444444'
    && arr.meta.frameColor === '#555555' && arr.meta.pointColor === '#666666'
    && arr.meta.labelColor === '#777777', '7 色数组生效');
  assert(!resolveCatenoid3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 7 色数组原子拒绝');
  const state = { objects: [{ id: 'catenoid3d_O' }, { id: 'catenoid3d_T' }] };
  const avoid = resolveCatenoid3D({ id: 'catenoid3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'catenoid3d_O' || it.id === 'catenoid3d_T'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveCatenoid3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const cmdIn = { op: 'catenoid3d', a: 1.5, H: 3 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveCatenoid3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'catenoid3d', id: 'catenoid3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'catenoid3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 549 && added.length === 549, '执行器落地 549 图元');
  assert(rs[0].meta.a === 1 && approx(rs[0].meta.area, 98.3002, 1e-3) && approx(rs[0].meta.rimRadius, 3.7622, 1e-3), '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'catenoid3d_O' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'catenoid3d', id: 'catenoid3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'catenoid3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'catenoid3d', a: 0 }], apiBad);
  assert(rs4[0].ok === false && /a 需/.test(rs4[0].error || ''), '执行器对非法 a 原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_CATENOID_PROMPT.includes('catenoid3d'), '提示词含命令名');
  assert(BOARD3D_CATENOID_PROMPT.includes('悬链面') && BOARD3D_CATENOID_PROMPT.includes('H=(eG−2fF+gE)'), '提示词含名称与极小曲率口径');
  assert(BOARD3D_CATENOID_PROMPT.includes('−1/(a²cosh⁴(s/a))') && BOARD3D_CATENOID_PROMPT.includes('2D'), '提示词含高斯曲率与 2D 隔离声明');
  assert(BOARD3D_CATENOID_PROMPT_OPS.length === 1 && BOARD3D_CATENOID_PROMPT_OPS[0] === 'catenoid3d', '提示词 ops 独立成组');
  assert(isCatenoid3DIntent('悬链面') && isCatenoid3DIntent('悬链曲面')
    && isCatenoid3DIntent('旋转极小曲面') && isCatenoid3DIntent('悬链线旋转面')
    && isCatenoid3DIntent('catenoid') && isCatenoid3DIntent('catenoid3d'), '意图词命中');
  assert(!isCatenoid3DIntent('画一条悬链线') && !isCatenoid3DIntent('正螺旋面')
    && !isCatenoid3DIntent('一般旋转面') && !isCatenoid3DIntent('圆环面')
    && !isCatenoid3DIntent('球带面积') && !isCatenoid3DIntent('画一个球')
    && !isCatenoid3DIntent('2D 抛物线'), '意图词隔离（2D 悬链线/正螺旋面/旋转面/环面/球带/普通球/2D 不误切）');
  assert(CATENOID_INTENT_RE instanceof RegExp, '意图正则导出');
  assert(resolveBoardMode({ detect3d: true }, '画一个 a=1 H=2 的悬链面并标出喉圆') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '悬链面 H=0') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '悬链面') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_CATENOID_PROMPT') > np.lastIndexOf('BOARD3D_HELICOID_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'catenoid3d'"), '命令面板登记 catenoid3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'helicoid3d'"), 'D104 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 115 ops')), '注册表注释随 105 条更新');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js 历史行完整保留、仅追加读数列');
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
