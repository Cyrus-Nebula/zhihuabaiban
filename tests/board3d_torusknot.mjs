/**
 * 环面纽结（torusknot3d · D103）无头回归。
 *
 * 覆盖：常量与历史契约、torusKnotGeometry（环面隐式方程逐点归属、T·n=0、
 *       解析切向与差分切向一致、弧长 Simpson 与 2048 段折线积分核对、
 *       P(0)=P(2π) 闭合、p/q 互质、非默认参数、换轴/平移/数字字符串、mode 三态、
 *       脏输入原子拒绝）、resolveTorusKnot3D（图元、开关、样式、64 字符 id、
 *       state 避让、只读）、执行器集成、协议两侧一致性、
 *       协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_torusknot.mjs
 */
import {
  BOARD3D_TORUSKNOT_PROMPT, BOARD3D_TORUSKNOT_PROMPT_OPS,
  TORUSKNOT_INTENT_RE, isTorusKnot3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_TORUSKNOT_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  TORUSKNOT_R_DEFAULT, TORUSKNOT_R_MIN, TORUSKNOT_R_MAX,
  TORUSKNOT_r_DEFAULT, TORUSKNOT_r_MIN, TORUSKNOT_r_MAX,
  TORUSKNOT_P_DEFAULT, TORUSKNOT_P_MIN, TORUSKNOT_P_MAX,
  TORUSKNOT_Q_DEFAULT, TORUSKNOT_Q_MIN, TORUSKNOT_Q_MAX,
  TORUSKNOT_SAMPLES_DEFAULT, TORUSKNOT_SAMPLES_MIN, TORUSKNOT_SAMPLES_MAX,
  TORUSKNOT_SLICES_DEFAULT, TORUSKNOT_SLICES_MIN, TORUSKNOT_SLICES_MAX,
  TORUSKNOT_MINOR_DEFAULT, TORUSKNOT_MINOR_MIN, TORUSKNOT_MINOR_MAX,
  TORUSKNOT_ARC_STEPS, TORUSKNOT_CHECK_EPS, TORUSKNOT_DIFF_TOL,
  TORUSKNOT_MODE_DEFAULT, TORUSKNOT_MODES, TORUSKNOT_AXES,
  TORUSKNOT_COLORS, TORUSKNOT_VERTEX_SIZE_DEFAULT, TORUSKNOT_VERTEX_SIZE_MIN, TORUSKNOT_VERTEX_SIZE_MAX,
  TORUSKNOT_LABEL_LIFT_DEFAULT,
  num, torusKnotGcd, torusKnotSurfacePoint, torusKnotFrame, torusKnotGeometry, resolveTorusKnot3D,
} from '../js/board3d-torusknot.js';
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
assert(BOARD3D_ALL_CMDS.length === 118 && BOARD3D_ALL_CMDS[102] === 'torusknot3d', 'canonical 注册表第 103 条为 torusknot3d');
assert(BOARD3D_ALL_CMDS[101] === 'conicdirectrix3d' && BOARD3D_ALL_CMDS[100] === 'loxodrome3d', 'D102/D101 末条仍保留、仅追加');
assert(BOARD3D_TORUSKNOT_OPS.length === 1 && BOARD3D_TORUSKNOT_OPS[0] === 'torusknot3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('torusknot3d')), '新命令未并入任何历史冻结前缀');
assert(TORUSKNOT_R_DEFAULT === 3 && TORUSKNOT_R_MIN === 1 && TORUSKNOT_R_MAX === 20, '主圆半径边界/默认');
assert(TORUSKNOT_r_DEFAULT === 1 && TORUSKNOT_r_MIN === 0.1 && TORUSKNOT_r_MAX === 10, '管半径边界/默认');
assert(TORUSKNOT_P_DEFAULT === 2 && TORUSKNOT_P_MIN === 1 && TORUSKNOT_P_MAX === 9, 'p 边界/默认');
assert(TORUSKNOT_Q_DEFAULT === 3 && TORUSKNOT_Q_MIN === 1 && TORUSKNOT_Q_MAX === 9, 'q 边界/默认');
assert(TORUSKNOT_SAMPLES_DEFAULT === 192 && TORUSKNOT_SAMPLES_MIN === 24 && TORUSKNOT_SAMPLES_MAX === 1024, '采样边界/默认');
assert(TORUSKNOT_SLICES_DEFAULT === 20 && TORUSKNOT_SLICES_MIN === 8 && TORUSKNOT_SLICES_MAX === 64, '环向分段边界/默认');
assert(TORUSKNOT_MINOR_DEFAULT === 10 && TORUSKNOT_MINOR_MIN === 6 && TORUSKNOT_MINOR_MAX === 32, '管截面分段边界/默认');
assert(TORUSKNOT_ARC_STEPS === 2048 && TORUSKNOT_CHECK_EPS === 1e-6 && TORUSKNOT_DIFF_TOL === 5e-3, '弧长积分步数与容差');
assert(TORUSKNOT_MODE_DEFAULT === 'both' && TORUSKNOT_MODES.join('') === 'bothknottorus' && TORUSKNOT_AXES.join('') === 'xyz', 'mode/axis 枚举');
assert(TORUSKNOT_COLORS.length === 7 && Object.isFrozen(TORUSKNOT_MODES) && Object.isFrozen(TORUSKNOT_AXES) && Object.isFrozen(TORUSKNOT_COLORS), '配色 7 色、枚举冻结');
assert(TORUSKNOT_VERTEX_SIZE_DEFAULT === 0.09 && TORUSKNOT_VERTEX_SIZE_MIN === 0.01 && TORUSKNOT_VERTEX_SIZE_MAX === 1 && TORUSKNOT_LABEL_LIFT_DEFAULT === 0.15, '特征点大小/抬升边界与默认');
assert(torusKnotGcd(2, 3) === 1 && torusKnotGcd(4, 6) === 2 && torusKnotGcd(9, 3) === 3, 'gcd 互质判定');

section('二、默认几何解与守恒恒等式');
{
  const g = torusKnotGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(g.R === 3 && g.r === 1 && g.p === 2 && g.q === 3 && g.g === 1, '默认 R=3/r=1/T(2,3) 三叶结');
  assert(vecApprox(g.center, [0, 0, 0]) && g.axis === 'z' && g.mode === 'both', '默认 center/axis/mode');
  assert(g.samples === 192 && g.slices === 20 && g.minorSegments === 10, '默认采样/分段');
  assert(approx(g.rhoMin, 2) && approx(g.rhoMax, 4), '距轴半径 ρ∈[R−r,R+r]=[2,4]');
  assert(approx(g.arcLength, 42.34596, 1e-3) && approx(g.polyArcLength, g.arcLength, 1e-3), '默认弧长 L≈42.3460 与折线积分一致');
  assert(g.checks.surfaceErr < 1e-6 && g.checks.normalErr < 1e-6 && g.checks.tangentErr < TORUSKNOT_DIFF_TOL
    && g.checks.closureErr < 1e-6 && g.checks.arcErr < 1e-4, '五类守恒残差均在容差内');
  assert(g.pts.length === 192, '192 采样点');
  for (const pt of g.pts) {
    const f = torusKnotFrame(g.R, g.r, g.p, g.q, pt.t);
    const rho = Math.hypot(f.P[0], f.P[1]);
    assert(Math.abs((rho - g.R) ** 2 + f.P[2] ** 2 - g.r ** 2) < 1e-9, '逐采样点落在环面 (√(a²+b²)−R)²+w²=r²');
    assert(Math.abs(f.T[0] * f.n[0] + f.T[1] * f.n[1] + f.T[2] * f.n[2]) < 1e-9, '逐采样点切向垂直法向 T·n=0');
    assert(Math.abs(f.speed - Math.hypot(g.p * rho, g.q * g.r)) < 1e-9, '逐采样点速率 |T|=√(p²ρ²+q²r²)');
    assert(pt.P.length === 3 && pt.T.length === 3 && pt.n.length === 3, '序列化点/切向/法向字段完整');
  }
  const f0 = torusKnotFrame(3, 1, 2, 3, 0);
  assert(vecApprox(f0.P, [4, 0, 0], 1e-9) && vecApprox(f0.n, [1, 0, 0], 1e-9), 't=0 起点 (R+r,0,0)、外法向 (1,0,0)');
  assert(vecApprox(torusKnotFrame(3, 1, 2, 3, 2 * Math.PI).P, f0.P, 1e-9), 'P(0)=P(2π) 闭合');
  const s = torusKnotSurfacePoint(3, 1, Math.PI, Math.PI / 2);
  assert(vecApprox(s, [-3, 0, 1], 1e-9), '环面最高点 (θ=π,φ=π/2) 的 w=r');
}

section('三、非默认参数、换轴/平移/数字字符串与 mode 三态');
{
  const a = torusKnotGeometry({});
  const shifted = torusKnotGeometry({ center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.center, [5, -3, 7], 1e-9), '整体平移 center 生效');
  assert(approx(shifted.arcLength, a.arcLength, 1e-6), '平移不改变弧长');
  for (const axis of TORUSKNOT_AXES) {
    const g2 = torusKnotGeometry({ axis });
    assert(g2.ok && approx(g2.arcLength, a.arcLength, 1e-6), `axis=${axis} 弧长不变`);
  }
  const moved = torusKnotGeometry({ R: 5, r: 1.2, p: 3, q: 2, axis: 'x', center: [1, 2, 3] });
  assert(moved.ok && approx(moved.arcLength, 95.4814, 1e-2) && moved.checks.surfaceErr < 1e-6, '非默认 T(3,2) 换轴平移守恒成立');
  for (const mode of TORUSKNOT_MODES) assert(torusKnotGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  for (const [p, q] of [[1, 1], [2, 5], [3, 4], [4, 9], [8, 9]]) {
    const g = torusKnotGeometry({ p, q, samples: 256 });
    assert(g.ok && g.checks.surfaceErr < 1e-6 && g.checks.normalErr < 1e-6 && g.checks.closureErr < 1e-6, `T(${p},${q}) 守恒成立`);
  }
  const strs = torusKnotGeometry({ R: '4', r: '1.5', p: '2', q: '5', samples: '256', slices: '16', minorSegments: '8', axis: 'x', center: ['1', '2', '3'], mode: 'knot' });
  assert(strs.ok && strs.R === 4 && strs.r === 1.5 && strs.p === 2 && strs.q === 5 && strs.samples === 256
    && strs.slices === 16 && strs.minorSegments === 8 && strs.axis === 'x' && vecApprox(strs.center, [1, 2, 3], 1e-9), '数字字符串参数接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
}

section('四、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { R: 0.5 }, { R: 0 }, { R: 21 }, { R: 'abc' },
  { r: 0 }, { r: 0.05 }, { r: 11 }, { r: 'abc' },
  { R: 1, r: 1 }, { R: 2, r: 3 }, { r: 3 },
  { p: 0 }, { p: 10 }, { p: 2.5 }, { p: 'abc' },
  { q: 0 }, { q: 10 }, { q: 3.5 }, { q: 'abc' },
  { p: 2, q: 4 }, { p: 3, q: 6 }, { p: 4, q: 8 },
  { samples: 23 }, { samples: 1025 }, { samples: 24.5 },
  { slices: 7 }, { slices: 65 }, { slices: 10.2 },
  { minorSegments: 5 }, { minorSegments: 33 }, { minorSegments: 8.5 },
  { center: [1, 2] }, { center: ['x', 0, 0] }, { center: null },
  { axis: 'w' }, { axis: 3 }, { axis: null },
  { mode: 'x' }, { mode: 3 },
];
for (const c of geoRejects) assert(torusKnotGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { R: 0 }, { R: 999 }, { r: 0 }, { r: 99 }, { p: 0 }, { q: 0 }, { p: 2, q: 2 },
  { axis: 'q' }, { mode: 'x' }, { samples: 3 }, { samples: 9999 },
  { slices: 4 }, { slices: 200 }, { minorSegments: 2 }, { minorSegments: 100 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { frameScale: 0 }, { frameScale: 5 }, { frameScale: 'abc' },
  { asTorus: 'yes' }, { asCore: 1 }, { asKnot: 'no' }, { asAxis: 0 },
  { asFrame: 1 }, { asPoints: 0 }, { asLabels: 1 }, { asReadouts: 0 },
  { torusColor: 'red' }, { coreColor: 'nothex' }, { knotColor: 'bad' }, { axisColor: 'bad' },
  { frameColor: 'bad' }, { pointColor: 'bad' }, { labelColor: 'bad' },
  { colors: ['#fff'] }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveTorusKnot3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('五、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveTorusKnot3D({}, {});
  assert(r.ok && r.items.length === 632, '默认 632 图元');
  assert(r.meta.segmentCount === 615 && r.meta.pointCount === 6 && r.meta.labelCount === 11, '615 线 / 6 点 / 11 标签');
  assert(r.meta.R === 3 && r.meta.r === 1 && r.meta.p === 2 && r.meta.q === 3 && r.meta.gcd === 1, 'meta 参数读数');
  assert(approx(r.meta.arcLength, 42.346, 1e-2) && r.meta.rhoMin === 2 && r.meta.rhoMax === 4, 'meta 弧长/半径读数');
  assert(r.meta.itemCount === 632 && Object.keys(r.meta.checks).length === 5, 'meta 计数与五项守恒残差');
  const knot = resolveTorusKnot3D({ mode: 'knot' }, {});
  assert(knot.ok && knot.items.length === 199 && knot.meta.segmentCount === 193 && knot.meta.labelCount === 0, 'mode=knot 仅 199 图元');
  const torus = resolveTorusKnot3D({ mode: 'torus' }, {});
  assert(torus.ok && torus.items.length === 422 && torus.meta.segmentCount === 421 && torus.meta.pointCount === 1, 'mode=torus 仅 422 图元');
  const noTorus = resolveTorusKnot3D({ asTorus: false }, {});
  assert(noTorus.ok && noTorus.meta.segmentCount === 615 - 400, 'asTorus=false 去掉环面线框 400 线');
  const noCore = resolveTorusKnot3D({ asCore: false }, {});
  assert(noCore.ok && noCore.meta.segmentCount === 615 - 20, 'asCore=false 去掉管心圆 20 线');
  const noKnot = resolveTorusKnot3D({ asKnot: false }, {});
  assert(noKnot.ok && noKnot.meta.segmentCount === 615 - 192, 'asKnot=false 去掉纽结 192 线');
  const noAxis = resolveTorusKnot3D({ asAxis: false }, {});
  assert(noAxis.ok && noAxis.meta.segmentCount === 614 && noAxis.meta.pointCount === 5, 'asAxis=false 去掉轴 1 线与环心 1 点');
  const noFrame = resolveTorusKnot3D({ asFrame: false }, {});
  assert(noFrame.ok && noFrame.meta.segmentCount === 613, 'asFrame=false 去掉正交标架 2 线');
  const noPoints = resolveTorusKnot3D({ asPoints: false }, {});
  assert(noPoints.ok && noPoints.meta.pointCount === 1, 'asPoints=false 去掉 5 特征点');
  const noLabels = resolveTorusKnot3D({ asLabels: false }, {});
  assert(noLabels.ok && noLabels.meta.labelCount === 11 - 6, 'asLabels=false 去掉 6 标注');
  const noReadouts = resolveTorusKnot3D({ asReadouts: false }, {});
  assert(noReadouts.ok && noReadouts.meta.labelCount === 11 - 5, 'asReadouts=false 去掉 5 读数');
  const off = resolveTorusKnot3D({ asTorus: false, asCore: false, asKnot: false, asAxis: false, asFrame: false, asPoints: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 0, '关闭所有结构后零图元');
  const override = resolveTorusKnot3D({ mode: 'knot', asTorus: true, asLabels: true }, {});
  assert(override.ok && override.meta.flags.asTorus && override.meta.flags.asLabels && !override.meta.flags.asReadouts, '显式布尔开关优先于 mode 默认');
  const axisR = resolveTorusKnot3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 632, 'axis=x 正常出图、图元数不变');
  const custom = resolveTorusKnot3D({ knotColor: '#123456', torusColor: '#abcdef', slices: 12, minorSegments: 8, samples: 48, vertexSize: 0.2, labelLift: 1, frameScale: 1.2, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.knotColor === '#123456' && custom.meta.torusColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.slices === 12 && custom.meta.minorSegments === 8 && custom.meta.samples === 48
    && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.frameScale === 1.2 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/标架/透明度/分段生效');
  const arr = resolveTorusKnot3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777'] }, {});
  assert(arr.ok && arr.meta.torusColor === '#111111' && arr.meta.coreColor === '#222222'
    && arr.meta.knotColor === '#333333' && arr.meta.axisColor === '#444444'
    && arr.meta.frameColor === '#555555' && arr.meta.pointColor === '#666666'
    && arr.meta.labelColor === '#777777', '7 色数组生效');
  assert(!resolveTorusKnot3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 7 色数组原子拒绝');
  const state = { objects: [{ id: 'torusknot3d_core_0' }, { id: 'torusknot3d_S' }] };
  const avoid = resolveTorusKnot3D({ id: 'torusknot3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'torusknot3d_core_0' || it.id === 'torusknot3d_S'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveTorusKnot3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const ids = new Set(r.items.map((it) => it.id));
  assert(ids.size === r.items.length, '默认图元 id 全局唯一');
  const cmdIn = { op: 'torusknot3d', p: 3, q: 4 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveTorusKnot3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('六、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'torusknot3d', id: 'torusknot3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'torusknot3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 632 && added.length === 632, '执行器落地 632 图元');
  assert(rs[0].meta.p === 2 && rs[0].meta.q === 3 && approx(rs[0].meta.arcLength, 42.346, 1e-2), '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'torusknot3d_S' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'torusknot3d', id: 'torusknot3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'torusknot3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'torusknot3d', p: 2, q: 4 }], apiBad);
  assert(rs4[0].ok === false && /互质/.test(rs4[0].error || ''), '执行器对非互质 p/q 原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('七、协议两侧一致性');
{
  assert(BOARD3D_TORUSKNOT_PROMPT.includes('torusknot3d'), '提示词含命令名');
  assert(BOARD3D_TORUSKNOT_PROMPT.includes('环面纽结') && BOARD3D_TORUSKNOT_PROMPT.includes('T·n=0'), '提示词含名称与正交口径');
  assert(BOARD3D_TORUSKNOT_PROMPT.includes('gcd(p,q)=1') && BOARD3D_TORUSKNOT_PROMPT.includes('2D'), '提示词含互质条件与 2D 隔离声明');
  assert(BOARD3D_TORUSKNOT_PROMPT_OPS.length === 1 && BOARD3D_TORUSKNOT_PROMPT_OPS[0] === 'torusknot3d', '提示词 ops 独立成组');
  assert(isTorusKnot3DIntent('环面纽结') && isTorusKnot3DIntent('环面结线')
    && isTorusKnot3DIntent('torus knot') && isTorusKnot3DIntent('三叶结')
    && isTorusKnot3DIntent('torusknot3d') && isTorusKnot3DIntent('T(p,q)'), '意图词命中');
  assert(!isTorusKnot3DIntent('画一个圆环面') && !isTorusKnot3DIntent('圆柱螺旋线')
    && !isTorusKnot3DIntent('球面恒向线') && !isTorusKnot3DIntent('维维亚尼曲线')
    && !isTorusKnot3DIntent('画一个球') && !isTorusKnot3DIntent('平面曲线'), '意图词隔离（环面/螺旋线/恒向线/维维亚尼/普通球/2D 不误切）');
  assert(TORUSKNOT_INTENT_RE instanceof RegExp, '意图正则导出');
  assert(resolveBoardMode({ detect3d: true }, '在环面上画一个三叶结') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个圆环面') === '2d', '后端普通圆环面语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '环面纽结 T(2,3)') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '环面纽结') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('八、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_TORUSKNOT_PROMPT') > np.lastIndexOf('BOARD3D_CONICDIRECTRIX_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'torusknot3d'"), '命令面板登记 torusknot3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'conicdirectrix3d'"), 'D102 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 118 ops')), '注册表注释随 103 条更新');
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
