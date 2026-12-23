/**
 * 正螺旋面（helicoid3d · D104）无头回归。
 *
 * 覆盖：常量与历史契约、helicoidFrame（正交参数网 E=1/F=0/G=u²+c²、
 *       |N|=1、e=0/f=−c/W/g=0、H=0、K=−c²/(u²+c²)²、面积密度）、
 *       helicoidGeometry（默认 c=0.6/U=3/V=π 的螺距 h≈3.7699、面积 A≈62.8992、
 *       七类守恒残差、固定步长差分曲率独立复算、直母线、螺距、二维 Simpson 面积）、
 *       非默认参数/换轴/平移/数字字符串、mode 三态、脏输入原子拒绝、
 *       resolveHelicoid3D（图元/开关/样式/64 字符 id/state 避让/只读）、
 *       执行器集成、协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_helicoid.mjs
 */
import {
  BOARD3D_HELICOID_PROMPT, BOARD3D_HELICOID_PROMPT_OPS,
  HELICOID_INTENT_RE, isHelicoid3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_HELICOID_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  HELICOID_C_DEFAULT, HELICOID_C_MIN, HELICOID_C_MAX,
  HELICOID_U_DEFAULT, HELICOID_U_MIN, HELICOID_U_MAX,
  HELICOID_V_DEFAULT, HELICOID_V_MIN, HELICOID_V_MAX,
  HELICOID_ULINES_DEFAULT, HELICOID_ULINES_MIN, HELICOID_ULINES_MAX,
  HELICOID_VLINES_DEFAULT, HELICOID_VLINES_MIN, HELICOID_VLINES_MAX,
  HELICOID_USTEPS_DEFAULT, HELICOID_USTEPS_MIN, HELICOID_USTEPS_MAX,
  HELICOID_VSTEPS_DEFAULT, HELICOID_VSTEPS_MIN, HELICOID_VSTEPS_MAX,
  HELICOID_AREA_CHECK_STEPS, HELICOID_DIFF_H, HELICOID_CHECK_EPS, HELICOID_CURV_TOL,
  HELICOID_MODE_DEFAULT, HELICOID_MODES, HELICOID_AXES,
  HELICOID_COLORS, HELICOID_VERTEX_SIZE_DEFAULT, HELICOID_VERTEX_SIZE_MIN, HELICOID_VERTEX_SIZE_MAX,
  HELICOID_LABEL_LIFT_DEFAULT,
  num, helicoidPoint, helicoidFrame, helicoidCurvatureFD,
  helicoidAnalyticArea, helicoidSimpsonArea, helicoidGeometry, resolveHelicoid3D,
} from '../js/board3d-helicoid.js';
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
assert(BOARD3D_ALL_CMDS.length === 107 && BOARD3D_ALL_CMDS[103] === 'helicoid3d', 'canonical 注册表第 104 条为 helicoid3d');
assert(BOARD3D_ALL_CMDS[102] === 'torusknot3d' && BOARD3D_ALL_CMDS[101] === 'conicdirectrix3d', 'D103/D102 末条仍保留、仅追加');
assert(BOARD3D_HELICOID_OPS.length === 1 && BOARD3D_HELICOID_OPS[0] === 'helicoid3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('helicoid3d')), '新命令未并入任何历史冻结前缀');
assert(HELICOID_C_DEFAULT === 0.6 && HELICOID_C_MIN === 0.1 && HELICOID_C_MAX === 5, '螺距系数 c 边界/默认');
assert(HELICOID_U_DEFAULT === 3 && HELICOID_U_MIN === 0.5 && HELICOID_U_MAX === 10, '半宽 U 边界/默认');
assert(approx(HELICOID_V_DEFAULT, Math.PI) && HELICOID_V_MIN === 0.5 && approx(HELICOID_V_MAX, 4 * Math.PI), '半角 V 边界/默认');
assert(HELICOID_ULINES_DEFAULT === 7 && HELICOID_ULINES_MIN === 3 && HELICOID_ULINES_MAX === 25, 'uLines 边界/默认');
assert(HELICOID_VLINES_DEFAULT === 12 && HELICOID_VLINES_MIN === 4 && HELICOID_VLINES_MAX === 48, 'vLines 边界/默认');
assert(HELICOID_USTEPS_DEFAULT === 16 && HELICOID_USTEPS_MIN === 4 && HELICOID_USTEPS_MAX === 64, 'uSteps 边界/默认');
assert(HELICOID_VSTEPS_DEFAULT === 24 && HELICOID_VSTEPS_MIN === 4 && HELICOID_VSTEPS_MAX === 96, 'vSteps 边界/默认');
assert(HELICOID_AREA_CHECK_STEPS === 256 && HELICOID_DIFF_H === 2e-3 && HELICOID_CHECK_EPS === 1e-6 && HELICOID_CURV_TOL === 1e-5, '高精度积分步数/差分步长/容差');
assert(HELICOID_MODE_DEFAULT === 'both' && HELICOID_MODES.join('') === 'bothsurfacerulings' && HELICOID_AXES.join('') === 'xyz', 'mode/axis 枚举');
assert(HELICOID_COLORS.length === 7 && Object.isFrozen(HELICOID_MODES) && Object.isFrozen(HELICOID_AXES) && Object.isFrozen(HELICOID_COLORS), '配色 7 色、枚举冻结');
assert(HELICOID_VERTEX_SIZE_DEFAULT === 0.09 && HELICOID_VERTEX_SIZE_MIN === 0.01 && HELICOID_VERTEX_SIZE_MAX === 1 && HELICOID_LABEL_LIFT_DEFAULT === 0.15, '特征点大小/抬升边界与默认');
assert(num('0.6') === 0.6, 'num 数字字符串解析');

section('二、解析活动标架与第一/第二基本形式');
{
  const fr = helicoidFrame(0.6, 1.5, 0.7);
  assert(vecApprox(fr.P, helicoidPoint(0.6, 1.5, 0.7), 1e-12), 'P(u,v)=(u cos v,u sin v,c v)');
  assert(approx(fr.E, 1, 1e-12) && approx(fr.F, 0, 1e-12) && approx(fr.G, 1.5 * 1.5 + 0.36, 1e-12), 'E=1、F=0、G=u²+c²');
  const nLen = Math.hypot(...fr.N);
  assert(approx(nLen, 1, 1e-12), '单位法向 |N|=1');
  assert(approx(fr.e, 0, 1e-12) && approx(fr.f, -0.6 / Math.hypot(1.5, 0.6), 1e-12), 'e=0、f=−c/√(u²+c²)');
  assert(approx(fr.f, -0.6 / Math.hypot(1.5, 0.6), 1e-12) && approx(fr.g, 0, 1e-12), 'f 精确值与 g=0');
  assert(approx(fr.H, 0, 1e-12), '平均曲率 H=0（极小曲面）');
  assert(approx(fr.K, -0.36 / ((1.5 * 1.5 + 0.36) ** 2), 1e-12), '高斯曲率 K=−c²/(u²+c²)²');
  assert(approx(fr.areaDensity, Math.hypot(1.5, 0.6), 1e-12), '面积密度 √(EG−F²)=√(u²+c²)');
  for (const [u, v] of [[0, 0], [-2, -1.2], [3, 2.5]]) {
    const f = helicoidFrame(0.6, u, v);
    const fd = helicoidCurvatureFD(0.6, u, v);
    assert(approx(f.H, 0, 1e-12) && approx(f.K, -0.36 / ((u * u + 0.36) ** 2), 1e-12), `点(u=${u},v=${v}) 解析 H=0、K<0`);
    assert(Math.abs(fd.H) < 1e-7, `点(u=${u},v=${v}) 差分平均曲率 |H|≈0`);
    assert(approx(fd.K, f.K, 1e-5), `点(u=${u},v=${v}) 差分高斯曲率与解析一致`);
  }
}

section('三、默认几何解与七类守恒恒等式');
{
  const g = helicoidGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(g.c === 0.6 && g.U === 3 && approx(g.V, Math.PI) && g.axis === 'z' && g.mode === 'both', '默认 c/U/V/axis/mode');
  assert(g.uLines === 7 && g.vLines === 12 && g.uSteps === 16 && g.vSteps === 24, '默认网线/分段');
  assert(approx(g.pitch, 3.7699111843, 1e-8) && approx(g.height, g.pitch, 1e-9), '默认螺距 h=高度 2cV≈3.7699');
  assert(approx(g.area, 62.8991643794, 1e-7) && approx(g.simpsonArea, g.area, 1e-7), '默认面积 A≈62.8992 与 256 步 Simpson 核对');
  assert(approx(g.kMin, -1 / 0.36, 1e-9) && approx(g.kMax, -0.36 / ((9 + 0.36) ** 2), 1e-9), 'K∈[−1/c²,−c²/(U²+c²)²]');
  assert(g.kMax < 0, '高斯曲率处处为负');
  for (const key of ['orthErr', 'metricErr', 'meanErr', 'gaussErr', 'rulingErr', 'pitchErr', 'areaErr']) {
    assert(g.checks[key] < HELICOID_CURV_TOL, `守恒残差 ${key}=${g.checks[key].toExponential(2)} 在容差内`);
  }
  // 直母线逐条核对：中点在端点连线且垂直中心轴
  for (let j = 0; j < g.vLines; j++) {
    const v = -g.V + 2 * g.V * j / (g.vLines - 1);
    const A = helicoidPoint(g.c, -g.U, v), M = helicoidPoint(g.c, 0, v), B = helicoidPoint(g.c, g.U, v);
    assert(Math.abs(M[0] - (A[0] + B[0]) / 2) < 1e-9 && Math.abs(M[1] - (A[1] + B[1]) / 2) < 1e-9
      && Math.abs(M[2] - (A[2] + B[2]) / 2) < 1e-9, `v=${v.toFixed(3)} 直母线中点为轴上点`);
    const dir = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    assert(Math.abs(dir[2]) < 1e-9 && Math.abs(Math.hypot(dir[0], dir[1]) - 2 * g.U) < 1e-9, `v=${v.toFixed(3)} 直母线垂直轴且长 2U`);
  }
  // 螺距：v→v+2π 回到同方位 xy、升高 2πc
  const p0 = helicoidPoint(g.c, 2, 0), p1 = helicoidPoint(g.c, 2, 2 * Math.PI);
  assert(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 1e-9 && approx(p1[2] - p0[2], g.pitch, 1e-9), 'v→v+2π 回到同方位、高度升 2πc');
  // 面积解析式与复合 Simpson / 网格积分
  for (const us of [4, 8, 16, 32, 64]) {
    const S = helicoidSimpsonArea(g.c, g.U, g.V, us, 8);
    assert(Math.abs(S - g.area) / g.area <= (us <= 4 ? 2e-2 : us <= 8 ? 2e-3 : us <= 16 ? 1e-4 : 2e-5), `uSteps=${us} Simpson 面积相对误差收敛`);
  }
  assert(approx(helicoidAnalyticArea(0.6, 3, Math.PI), g.area, 1e-12), '解析面积公式自洽');
}

section('四、非默认参数、换轴/平移/数字字符串与 mode 三态');
{
  const a = helicoidGeometry({});
  const shifted = helicoidGeometry({ center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.center, [5, -3, 7], 1e-9), '整体平移 center 生效');
  assert(approx(shifted.area, a.area, 1e-6) && approx(shifted.pitch, a.pitch, 1e-9), '平移不改变面积与螺距');
  for (const axis of HELICOID_AXES) {
    const g2 = helicoidGeometry({ axis });
    assert(g2.ok && approx(g2.area, a.area, 1e-6) && approx(g2.pitch, a.pitch, 1e-9), `axis=${axis} 面积与螺距不变`);
  }
  const moved = helicoidGeometry({ c: 1.2, U: 4, V: Math.PI, axis: 'x', center: [1, 2, 3] });
  assert(moved.ok && approx(moved.pitch, 7.5398223686, 1e-6) && approx(moved.area, 122.3191749868, 1e-5), '非默认 c=1.2/U=4 换轴平移守恒成立');
  const small = helicoidGeometry({ c: '0.5', U: '2', V: '2' });
  assert(small.ok && approx(small.pitch, Math.PI, 1e-9) && approx(small.height, 2, 1e-9)
    && approx(small.area, 18.5871350497, 1e-6) && approx(small.kMin, -4, 1e-9), '数字字符串参数与 c=0.5/U=2/V=2 面积/曲率正确');
  const half = helicoidGeometry({ c: 1, V: Math.PI / 2 });
  assert(half.ok && approx(half.pitch, 2 * Math.PI, 1e-9) && approx(half.height, Math.PI, 1e-9)
    && approx(half.area, 35.5165828347, 1e-6), 'c=1/V=π/2 高度与面积正确');
  for (const mode of HELICOID_MODES) assert(helicoidGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  for (const [uSteps, vSteps] of [[4, 4], [8, 12], [24, 32], [64, 96]]) {
    assert(helicoidGeometry({ uSteps, vSteps }).ok, `uSteps=${uSteps}/vSteps=${vSteps} 守恒成立`);
  }
}

section('五、脏输入原子拒绝');
{
  const bad = [
    { c: 0 }, { c: 5.1 }, { c: 'x' }, { c: NaN }, { c: Infinity },
    { U: 0.4 }, { U: 11 }, { V: 0.4 }, { V: 13 },
    { axis: 'w' }, { center: [1, 2] }, { center: 'x' }, { mode: 'invalid' },
    { uLines: 2 }, { uLines: 26 }, { uLines: 3.5 }, { vLines: 3 }, { vLines: 49 },
    { uSteps: 5 }, { uSteps: 3 }, { uSteps: 65 }, { vSteps: 5 }, { vSteps: 97 },
    { frameU: 4 }, { frameV: 4 }, { frameU: 'x' },
    { opacity: 'x' },
    { surfaceColor: 'red' }, { rulingColor: '#12345g' }, { axisColor: 123 },
    { vertexSize: 0.005 }, { vertexSize: 1.1 }, { labelLift: -1 }, { labelLift: 6 },
    { frameScale: 0.05 }, { frameScale: 4 }, { asSurface: 'yes' }, { asAxis: 1 },
    { id: '' }, { id: 'a'.repeat(65) }, { id: 123 }, { colors: ['#111111'] },
  ];
  for (const cmd of bad) {
    const r = resolveHelicoid3D(cmd, {});
    assert(!r.ok && typeof r.error === 'string' && r.error.length > 0, `脏输入 ${JSON.stringify(cmd).slice(0, 60)} 原子拒绝`);
  }
  for (const cmd of [null, undefined, [], 'x', 42]) {
    assert(!resolveHelicoid3D(cmd, {}).ok, `非对象命令 ${String(cmd)} 原子拒绝`);
  }
  assert(!helicoidGeometry(null).ok && !helicoidGeometry([]).ok, '几何解拒绝空/数组入参');
  assert(helicoidGeometry({ uSteps: 4, vSteps: 4, c: 0.1, U: 10, V: 0.5 }).ok, '极端但合法组合仍守恒通过');
}

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveHelicoid3D({});
  assert(r.ok && r.items.length === 433, '默认 433 图元');
  assert(r.meta.segmentCount === 417 && r.meta.pointCount === 6 && r.meta.labelCount === 10, '默认 417 线 + 6 点 + 10 标签');
  assert(r.items.every((it) => it.id && typeof it.id === 'string' && it.id.length <= 64), '全部图元 id 合法且 ≤64 字符');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), '图元类型均在 3D 分支范围内');
  const ids = new Set(r.items.map((it) => it.id));
  assert(ids.size === r.items.length, '默认图元 id 全局唯一');
  const byMode = {};
  for (const mode of HELICOID_MODES) {
    const x = resolveHelicoid3D({ mode }, {});
    byMode[mode] = x;
    assert(x.ok && x.meta.mode === mode, `mode=${mode} 出图成功`);
  }
  assert(byMode.surface.items.length === 410 && byMode.rulings.items.length === 12, 'surface=410 / rulings=12 图元');
  assert(!byMode.surface.meta.flags.asRulings && !byMode.surface.meta.flags.asFrame && !byMode.surface.meta.flags.asPoints, 'surface 模式关闭直母线/标架/特征点');
  assert(!byMode.rulings.meta.flags.asSurface && !byMode.rulings.meta.flags.asEdges, 'rulings 模式关闭曲面/边界');
  const noSurface = resolveHelicoid3D({ asSurface: false }, {});
  assert(noSurface.ok && noSurface.meta.segmentCount === 417 - 360, 'asSurface=false 去掉 360 条网线');
  const noRulings = resolveHelicoid3D({ asRulings: false }, {});
  assert(noRulings.ok && noRulings.meta.segmentCount === 417 - 5, 'asRulings=false 去掉 5 条高亮直母线');
  const noEdges = resolveHelicoid3D({ asEdges: false }, {});
  assert(noEdges.ok && noEdges.meta.segmentCount === 417 - 48, 'asEdges=false 去掉 48 条边界螺旋线段');
  const noAxis = resolveHelicoid3D({ asAxis: false }, {});
  assert(noAxis.ok && noAxis.meta.segmentCount === 417 - 1 && noAxis.meta.pointCount === 5, 'asAxis=false 去掉轴与 O 点');
  const noFrame = resolveHelicoid3D({ asFrame: false }, {});
  assert(noFrame.ok && noFrame.meta.segmentCount === 417 - 3, 'asFrame=false 去掉正交活动标架 3 线');
  const noPoints = resolveHelicoid3D({ asPoints: false }, {});
  assert(noPoints.ok && noPoints.meta.pointCount === 1, 'asPoints=false 去掉 5 特征点');
  const noLabels = resolveHelicoid3D({ asLabels: false }, {});
  assert(noLabels.ok && noLabels.meta.labelCount === 10 - 4, 'asLabels=false 去掉 4 标注');
  const noReadouts = resolveHelicoid3D({ asReadouts: false }, {});
  assert(noReadouts.ok && noReadouts.meta.labelCount === 10 - 6, 'asReadouts=false 去掉 6 读数');
  const off = resolveHelicoid3D({ asSurface: false, asRulings: false, asEdges: false, asAxis: false, asFrame: false, asPoints: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 0, '关闭所有结构后零图元');
  const override = resolveHelicoid3D({ mode: 'rulings', asSurface: true, asLabels: true }, {});
  assert(override.ok && override.meta.flags.asSurface && override.meta.flags.asLabels && !override.meta.flags.asReadouts, '显式布尔开关优先于 mode 默认');
  const axisR = resolveHelicoid3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 433, 'axis=x 正常出图、图元数不变');
  const custom = resolveHelicoid3D({ surfaceColor: '#123456', rulingColor: '#abcdef', uLines: 5, vLines: 8, uSteps: 8, vSteps: 12, frameU: 0, frameV: 0.5, vertexSize: 0.2, labelLift: 1, frameScale: 1.2, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.surfaceColor === '#123456' && custom.meta.rulingColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.uLines === 5 && custom.meta.vLines === 8 && custom.meta.uSteps === 8 && custom.meta.vSteps === 12
    && custom.meta.frameU === 0 && custom.meta.frameV === 0.5
    && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.frameScale === 1.2 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/标架/透明度/分段生效');
  const arr = resolveHelicoid3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777'] }, {});
  assert(arr.ok && arr.meta.surfaceColor === '#111111' && arr.meta.rulingColor === '#222222'
    && arr.meta.edgeColor === '#333333' && arr.meta.axisColor === '#444444'
    && arr.meta.frameColor === '#555555' && arr.meta.pointColor === '#666666'
    && arr.meta.labelColor === '#777777', '7 色数组生效');
  assert(!resolveHelicoid3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 7 色数组原子拒绝');
  const state = { objects: [{ id: 'helicoid3d_O' }, { id: 'helicoid3d_F' }] };
  const avoid = resolveHelicoid3D({ id: 'helicoid3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'helicoid3d_O' || it.id === 'helicoid3d_F'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveHelicoid3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const cmdIn = { op: 'helicoid3d', c: 1.2, U: 4 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveHelicoid3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'helicoid3d', id: 'helicoid3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'helicoid3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 433 && added.length === 433, '执行器落地 433 图元');
  assert(rs[0].meta.c === 0.6 && approx(rs[0].meta.pitch, 3.7699, 1e-3) && approx(rs[0].meta.area, 62.8992, 1e-3), '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'helicoid3d_O' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'helicoid3d', id: 'helicoid3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'helicoid3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'helicoid3d', c: 0 }], apiBad);
  assert(rs4[0].ok === false && /c 需/.test(rs4[0].error || ''), '执行器对非法 c 原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_HELICOID_PROMPT.includes('helicoid3d'), '提示词含命令名');
  assert(BOARD3D_HELICOID_PROMPT.includes('正螺旋面') && BOARD3D_HELICOID_PROMPT.includes('H=(eG−2fF+gE)'), '提示词含名称与极小曲率口径');
  assert(BOARD3D_HELICOID_PROMPT.includes('−c²/(u²+c²)²') && BOARD3D_HELICOID_PROMPT.includes('2D'), '提示词含高斯曲率与 2D 隔离声明');
  assert(BOARD3D_HELICOID_PROMPT_OPS.length === 1 && BOARD3D_HELICOID_PROMPT_OPS[0] === 'helicoid3d', '提示词 ops 独立成组');
  assert(isHelicoid3DIntent('正螺旋面') && isHelicoid3DIntent('螺旋面')
    && isHelicoid3DIntent('极小曲面') && isHelicoid3DIntent('helicoid')
    && isHelicoid3DIntent('right helicoid') && isHelicoid3DIntent('helicoid3d'), '意图词命中');
  assert(!isHelicoid3DIntent('画一个弹簧') && !isHelicoid3DIntent('圆柱螺旋线')
    && !isHelicoid3DIntent('圆柱侧面展开') && !isHelicoid3DIntent('环面纽结')
    && !isHelicoid3DIntent('球面恒向线') && !isHelicoid3DIntent('画一个球')
    && !isHelicoid3DIntent('2D 极坐标螺线'), '意图词隔离（螺旋线/展开/环面结/恒向线/普通球/2D 不误切）');
  assert(HELICOID_INTENT_RE instanceof RegExp, '意图正则导出');
  assert(resolveBoardMode({ detect3d: true }, '画一个正螺旋面并标出直母线') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '正螺旋面 H=0') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '正螺旋面') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_HELICOID_PROMPT') > np.lastIndexOf('BOARD3D_TORUSKNOT_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'helicoid3d'"), '命令面板登记 helicoid3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'torusknot3d'"), 'D103 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 107 ops')), '注册表注释随 104 条更新');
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
