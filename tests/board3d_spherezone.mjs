/**
 * 球带面积定理（spherezone3d · D96）无头回归。
 *
 * 覆盖：常量与历史契约、spherezoneGeometry（逐层勾股 ρ²+w²=r²、面积元
 *       2πρ·R/ρ 恒为 2πR、Simpson 积分、全球 S=4πR²、S/S柱=1、S=2πRh、
 *       球冠/全球特例、平移/换轴/数字字符串、脏输入原子拒绝）、
 *       resolveSpherezone3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、state 避让、api 失败、非法半径拒绝、2D/3D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_spherezone.mjs
 */
import {
  BOARD3D_SPHEREZONE_PROMPT, BOARD3D_SPHEREZONE_PROMPT_OPS,
  isSpherezone3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_SPHEREZONE_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  SPHEREZONE_R_DEFAULT, SPHEREZONE_R_MIN, SPHEREZONE_R_MAX,
  SPHEREZONE_CHECK_EPS, SPHEREZONE_SEGMENTS_DEFAULT, SPHEREZONE_SEGMENTS_MIN, SPHEREZONE_SEGMENTS_MAX,
  SPHEREZONE_SLICES_DEFAULT, SPHEREZONE_SLICES_MIN, SPHEREZONE_SLICES_MAX,
  SPHEREZONE_LOOP_STEPS, SPHEREZONE_MERIDIAN_STEPS, SPHEREZONE_MERIDIAN_COUNT, SPHEREZONE_CYL_GEN_COUNT, SPHEREZONE_INTEG_STEPS,
  SPHEREZONE_MODE_DEFAULT, SPHEREZONE_MODES, SPHEREZONE_AXES, SPHEREZONE_COLORS,
  SPHEREZONE_VERTEX_SIZE_DEFAULT, SPHEREZONE_VERTEX_SIZE_MIN, SPHEREZONE_VERTEX_SIZE_MAX, SPHEREZONE_LABEL_LIFT_DEFAULT,
  num, parseSpherezoneCenter, spherezoneRho, spherezoneIntegrand,
  spherezoneGeometry, resolveSpherezone3D,
} from '../js/board3d-spherezone.js';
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
assert(BOARD3D_ALL_CMDS.length === 111 && BOARD3D_ALL_CMDS[95] === 'spherezone3d', 'canonical 注册表第 96 条为 spherezone3d');
assert(BOARD3D_ALL_CMDS[94] === 'tricylinder3d' && BOARD3D_ALL_CMDS[93] === 'steinmetz3d' && BOARD3D_ALL_CMDS[92] === 'pappus3d', 'D95/D94/D93 末条仍保留、仅追加');
assert(BOARD3D_SPHEREZONE_OPS.length === 1 && BOARD3D_SPHEREZONE_OPS[0] === 'spherezone3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('spherezone3d')), '新命令未并入任何历史冻结前缀');
assert(SPHEREZONE_R_DEFAULT === 2 && SPHEREZONE_R_MIN === 0.2 && SPHEREZONE_R_MAX === 20 && SPHEREZONE_CHECK_EPS === 1e-7, '半径边界/默认与容差常量');
assert(SPHEREZONE_SEGMENTS_DEFAULT === 32 && SPHEREZONE_SEGMENTS_MIN === 8 && SPHEREZONE_SEGMENTS_MAX === 128, '分段边界与默认');
assert(SPHEREZONE_SLICES_DEFAULT === 6 && SPHEREZONE_SLICES_MIN === 1 && SPHEREZONE_SLICES_MAX === 12, '纬圈采样边界与默认');
assert(SPHEREZONE_LOOP_STEPS === 48 && SPHEREZONE_MERIDIAN_STEPS === 24 && SPHEREZONE_MERIDIAN_COUNT === 8 && SPHEREZONE_CYL_GEN_COUNT === 8 && SPHEREZONE_INTEG_STEPS === 2000, '折线/经线/母线/积分细分常量');
assert(SPHEREZONE_VERTEX_SIZE_DEFAULT === 0.09 && SPHEREZONE_VERTEX_SIZE_MIN === 0.01 && SPHEREZONE_VERTEX_SIZE_MAX === 1 && SPHEREZONE_LABEL_LIFT_DEFAULT === 0.15, '小球/抬升边界与默认');
assert(SPHEREZONE_MODE_DEFAULT === 'both' && SPHEREZONE_MODES.length === 3 && SPHEREZONE_AXES.join('') === 'xyz', 'mode 默认与枚举、axis 三轴');
assert(SPHEREZONE_COLORS.length === 6 && Object.isFrozen(SPHEREZONE_MODES) && Object.isFrozen(SPHEREZONE_AXES) && Object.isFrozen(SPHEREZONE_COLORS), '配色 6 色、枚举冻结');

section('二、默认几何解 R=2 与球带面积定理');
{
  const g = spherezoneGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.center, [0, 0, 0]) && g.r === 2 && g.axis === 'z' && g.mode === 'both', '默认 center/r/axis/mode');
  assert(g.z1 === -1 && g.z2 === 1 && g.h === 2, '默认 z1=−R/2=−1、z2=R/2=1、带高 h=2');
  assert(approx(g.S, 8 * Math.PI, 1e-9) && approx(g.S, 25.1327412287, 1e-9), 'S=2πRh=8π≈25.13');
  assert(approx(g.Scyl, 8 * Math.PI, 1e-9) && approx(g.Sfull, 16 * Math.PI, 1e-9), 'S柱=8π、全球 4πR²=16π≈50.27');
  assert(approx(g.ratio, 1, 1e-12) && approx(g.S, g.Scyl, 1e-9), 'S/S柱=1 且 S=S柱');
  assert(approx(g.Snumeric, g.S, 1e-6), 'Simpson 面积积分≈解析式');
  for (const [k, v] of Object.entries(g.checks)) {
    assert(Math.abs(v) < 1e-6, `守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  }
  assert(g.samples.length === 6, '默认 6 个纬圈采样');
  assert(g.samples.every((sm) => approx(sm.rho * sm.rho + sm.w * sm.w, g.r * g.r, 1e-3)), '每层勾股 ρ²+w²=R²');
  assert(g.samples.every((sm) => approx(sm.integrand, 2 * Math.PI * g.r, 1e-3)), '每层面积元被积函数恒为 2πR');
  assert(approx(spherezoneRho(0, 2), 2, 1e-12) && approx(spherezoneRho(2, 2), 0, 1e-12), 'ρ(0)=R、ρ(R)=0');
  assert(approx(spherezoneIntegrand(0, 2), 4 * Math.PI, 1e-12) && approx(spherezoneIntegrand(1.999, 2), 4 * Math.PI, 1e-9), '被积函数 ρ→0 仍取极限 2πR');
}

section('三、球冠/全球特例与多种 R 标度');
{
  const cap = spherezoneGeometry({ z1: 1, z2: 2 });      // 球冠 z2=R, h=1
  assert(cap.ok && approx(cap.h, 1, 1e-9) && approx(cap.S, 2 * Math.PI * 2 * 1, 1e-9), '球冠 z2=R、h=1 得 S=2πRh=4π');
  const full = spherezoneGeometry({ z1: -2, z2: 2 });   // 全球 h=2R
  assert(full.ok && approx(full.h, 4, 1e-9) && approx(full.S, 16 * Math.PI, 1e-9), '全球 h=2R=4 得 S=4πR²=16π');
  assert(approx(full.S, full.Sfull, 1e-9), '全球 S=Sfull');
  for (const R of [0.2, 0.5, 1, 2, 5, 20]) {
    const g = spherezoneGeometry({ radius: R });
    assert(g.ok && approx(g.S, 2 * Math.PI * R * R, 1e-6), `R=${R} 默认 h=R 得 S=2πR²`);
    assert(approx(g.Sfull, 4 * Math.PI * R * R, 1e-6) && approx(g.ratio, 1, 1e-12), `R=${R} 全球面积与比值`);
  }
  const dbl = spherezoneGeometry({ radius: 4 });
  const one = spherezoneGeometry({ radius: 2 });
  assert(approx(dbl.S, 4 * one.S, 1e-6) && approx(dbl.Sfull, 4 * one.Sfull, 1e-6), '半径翻倍面积 ×4（R² 标度）');
  for (const slices of [1, 2, 5, 12]) {
    const g = spherezoneGeometry({ slices });
    assert(g.ok && g.samples.length === slices && g.checks.pythErr < 1e-6 && g.checks.integrandErr < 1e-6, `slices=${slices} 采样层数与逐层残差≈0`);
  }
}

section('三b、mode 三态与采样高度落在 (z1,z2)');
{
  for (const mode of SPHEREZONE_MODES) assert(spherezoneGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  const g = spherezoneGeometry({ radius: 3, slices: 5 });
  assert(g.samples.length === 5, 'slices=5 得 5 层纬圈');
  assert(g.samples.every((sm, i) => sm.w > g.z1 && sm.w < g.z2 && (i === 0 || sm.w > g.samples[i - 1].w)), '采样高度严格落在 (z1,z2) 并自下而上递增');
  assert(g.samples.every((sm) => sm.rho > 0), '每层纬圈半径为正');
}

section('四、平移/换轴/数字字符串不变性');
{
  const a = spherezoneGeometry({});
  const shifted = spherezoneGeometry({ center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.center, [5, -3, 7], 1e-9), '整体平移 center 生效');
  assert(approx(shifted.S, a.S, 1e-9) && approx(shifted.Snumeric, a.Snumeric, 1e-9), '平移不改变球带面积');
  for (const axis of SPHEREZONE_AXES) {
    const g = spherezoneGeometry({ axis });
    assert(g.ok && approx(g.S, a.S, 1e-9) && approx(g.Snumeric, a.Snumeric, 1e-9), `axis=${axis} 面积不变`);
  }
  // 带在球上平移但带高不变 → 面积不变（球带定理核心）
  const low = spherezoneGeometry({ z1: -1.5, z2: -0.5 });
  const high = spherezoneGeometry({ z1: 0.5, z2: 1.5 });
  assert(approx(low.h, 1, 1e-9) && approx(high.h, 1, 1e-9) && approx(low.S, high.S, 1e-9), '带高相同、位置不同的两条球带面积相等（只与 h 有关）');
  const strs = spherezoneGeometry({ radius: '2', center: ['0', '0', '0'], z1: '-1', z2: '1', slices: '6', mode: 'both', axis: 'z' });
  assert(strs.ok && strs.r === 2 && strs.slices === 6 && strs.z1 === -1 && strs.z2 === 1, '数字字符串 radius/center/z1/z2/slices 接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseSpherezoneCenter(['1', '2', '3']), [1, 2, 3]) && parseSpherezoneCenter([1, 2]) === null, 'parseSpherezoneCenter');
}

section('五、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { radius: 0 }, { radius: 0.1 }, { radius: 21 }, { radius: 'abc' }, { radius: -2 },
  { center: [1, 2] }, { center: ['x', 0, 0] }, { center: null },
  { axis: 'w' }, { axis: 3 }, { axis: null },
  { mode: 'x' }, { mode: 3 },
  { slices: 0 }, { slices: 13 }, { slices: 4.5 },
  { z1: 1, z2: 1 }, { z1: 2, z2: 1 }, { z1: -3, z2: 1 }, { z1: 0, z2: 3 },
  { z1: 'abc', z2: 1 }, { z1: null, z2: 1 },
];
for (const c of geoRejects) assert(spherezoneGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { radius: 0 }, { radius: 400 }, { mode: 'x' }, { axis: 'q' },
  { segments: 4 }, { segments: 200 }, { segments: 12.5 },
  { slices: 0 }, { slices: 99 }, { z1: 2, z2: 1 }, { z1: -9, z2: 1 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asAxis: 'yes' }, { asSphere: 1 }, { asZone: 'no' }, { asParallels: 0 },
  { asCylinder: 'no' }, { asLabels: 1 }, { asReadouts: 0 },
  { colors: ['#fff'] }, { zoneColor: 'red' }, { equatorColor: 'nothex' }, { boundaryColor: 'bad' },
  { parallelColor: 'bad' }, { cylinderColor: 'bad' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveSpherezone3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveSpherezone3D({}, {});
  assert(r.ok && r.items.length === 834, '默认 834 图元');
  assert(r.meta.segmentCount === 825 && r.meta.pointCount === 2 && r.meta.labelCount === 7, '825 线 / 2 点 / 7 标签');
  assert(r.meta.itemCount === 834 && approx(r.meta.S, 8 * Math.PI, 1e-3), 'meta 计数与面积读数一致');
  assert(approx(r.meta.ratio, 1, 1e-3) && approx(r.meta.Sfull, 16 * Math.PI, 1e-3), 'meta 比值与全球读数');
  const zone = resolveSpherezone3D({ mode: 'zone' }, {});
  assert(zone.ok && zone.meta.flags.asAxis === false && zone.meta.flags.asSphere === false && zone.meta.flags.asCylinder === false, 'zone 模式只突出球带、去球大圆/极轴/圆柱');
  const cmp = resolveSpherezone3D({ mode: 'comparison' }, {});
  assert(cmp.ok && cmp.meta.flags.asParallels === false && cmp.meta.flags.asCylinder === true && cmp.meta.flags.asSphere === false, 'comparison 模式保留圆柱对照、去球大圆与纬圈');
  assert(zone.items.length === 585 && cmp.items.length === 402 && cmp.items.length < r.items.length, '三 mode 图元数：834 / 585 / 402');
  const nz = resolveSpherezone3D({ asZone: false }, {});
  assert(nz.ok && nz.meta.segmentCount === 825 - 2 * SPHEREZONE_LOOP_STEPS - SPHEREZONE_MERIDIAN_COUNT * SPHEREZONE_MERIDIAN_STEPS, 'asZone=false 去掉 2 边界圆与 8×24 经线');
  const off = resolveSpherezone3D({ asAxis: false, asSphere: false, asZone: false, asParallels: false, asCylinder: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 0, '关闭所有结构后 0 图元');
  const axisR = resolveSpherezone3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 834, 'axis=x 正常出图、图元数不变');
  const custom = resolveSpherezone3D({ zoneColor: '#123456', equatorColor: '#abcdef', segments: 48, slices: 2, z1: -1.5, z2: 1.5, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.zoneColor === '#123456' && custom.meta.equatorColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.segments === 48 && custom.meta.slices === 2 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolveSpherezone3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.zoneColor === '#111111' && arr.meta.equatorColor === '#222222'
    && arr.meta.boundaryColor === '#333333' && arr.meta.parallelColor === '#444444'
    && arr.meta.cylinderColor === '#555555', '6 色数组生效');
  assert(!resolveSpherezone3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'sz3d_axis' }, { id: 'sz3d_vlo' }] };
  const avoid = resolveSpherezone3D({ id: 'sz3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'sz3d_axis' || it.id === 'sz3d_vlo'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveSpherezone3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const ids = new Set(r.items.map((it) => it.id));
  assert(ids.size === r.items.length, '默认图元 id 全局唯一');
  const cmdIn = { op: 'spherezone3d', radius: 5 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveSpherezone3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'spherezone3d', id: 'sz3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'spherezone3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 834 && added.length === 834, '执行器落地 834 图元');
  assert(approx(rs[0].meta.S, 8 * Math.PI, 1e-3) && approx(rs[0].meta.ratio, 1, 1e-3), '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'sz3d_vlo' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'spherezone3d', id: 'sz3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'spherezone3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'spherezone3d', radius: 30 }], apiBad);
  assert(rs4[0].ok === false && /radius/.test(rs4[0].error), '执行器对非法半径原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_SPHEREZONE_PROMPT.includes('spherezone3d'), '提示词含命令名');
  assert(BOARD3D_SPHEREZONE_PROMPT.includes('2πR') && BOARD3D_SPHEREZONE_PROMPT.includes('球带'), '提示词含面积公式与名称');
  assert(BOARD3D_SPHEREZONE_PROMPT.includes('外切圆柱') && BOARD3D_SPHEREZONE_PROMPT.includes('2D'), '提示词含对照来源与 2D 隔离声明');
  assert(BOARD3D_SPHEREZONE_PROMPT_OPS.length === 1 && BOARD3D_SPHEREZONE_PROMPT_OPS[0] === 'spherezone3d', '提示词 ops 独立成组');
  assert(isSpherezone3DIntent('球带面积') && isSpherezone3DIntent('球带侧面积')
    && isSpherezone3DIntent('球台侧面积') && isSpherezone3DIntent('球面带面积')
    && isSpherezone3DIntent('球面积等于外切圆柱侧面积') && isSpherezone3DIntent('spherezone')
    && isSpherezone3DIntent('面积公式 2πRh'), '意图词命中');
  assert(!isSpherezone3DIntent('画一个球冠') && !isSpherezone3DIntent('球缺体积')
    && !isSpherezone3DIntent('祖暅原理推导球体积') && !isSpherezone3DIntent('阿基米德墓碑球体积')
    && !isSpherezone3DIntent('帕普斯圆环') && !isSpherezone3DIntent('画一个圆')
    && !isSpherezone3DIntent('三圆柱公共体体积'), '意图词隔离（球冠体积/球缺/祖暅/墓碑/帕普斯/2D圆/三圆柱 不误切）');
  assert(resolveBoardMode({ detect3d: true }, '画一个球带的侧面积') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个球') === '2d', '后端普通球语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '球带面积') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '球带面积') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_SPHEREZONE_PROMPT') > np.lastIndexOf('BOARD3D_TRICYLINDER_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'spherezone3d'"), '命令面板登记 spherezone3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'tricylinder3d'"), 'D95 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 111 ops')), '注册表注释随 96 条更新');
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
