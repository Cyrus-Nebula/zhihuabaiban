/**
 * 祖暅原理·球楔体积推导（zuhengwedge3d · D89）无头回归。
 *
 * 覆盖：常量与历史契约、zuhengwedgeGeometry（球楔扇形截面积 θ(R²−w²)/2 与扇形柱挖
 *       双圆锥扇形环形截面积 θR²/2−θw²/2 逐层恒等、勾股 r²+w²=R²、圆锥半径 |w|、
 *       V扇形柱−V双圆锥扇形=V解析=(2/3)θR³、Simpson 积分、V楔=占全球比例×球体积、
 *       平移/缩放/换轴/数字字符串、脏输入原子拒绝）、
 *       resolveZuhengwedge3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、state 避让、api 失败、非法角拒绝、2D/3D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_zuhengwedge.mjs
 */
import {
  BOARD3D_ZUHENGWEDGE_PROMPT, BOARD3D_ZUHENGWEDGE_PROMPT_OPS,
  isZuhengwedge3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_ZUHENGWEDGE_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  ZUHENGWEDGE_R_DEFAULT, ZUHENGWEDGE_R_MIN, ZUHENGWEDGE_R_MAX, ZUHENGWEDGE_ANGLE_DEFAULT,
  ZUHENGWEDGE_ANGLE_MIN, ZUHENGWEDGE_ANGLE_MAX, ZUHENGWEDGE_CHECK_EPS,
  ZUHENGWEDGE_SEGMENTS_DEFAULT, ZUHENGWEDGE_SEGMENTS_MIN, ZUHENGWEDGE_SEGMENTS_MAX,
  ZUHENGWEDGE_SLICES_DEFAULT, ZUHENGWEDGE_SLICES_MIN, ZUHENGWEDGE_SLICES_MAX,
  ZUHENGWEDGE_MERIDIANS, ZUHENGWEDGE_ARC_STEPS, ZUHENGWEDGE_GENUS_LINES,
  ZUHENGWEDGE_BOUNDARY_POINTS, ZUHENGWEDGE_VERTEX_SIZE_DEFAULT, ZUHENGWEDGE_VERTEX_SIZE_MIN,
  ZUHENGWEDGE_VERTEX_SIZE_MAX, ZUHENGWEDGE_LABEL_LIFT_DEFAULT, ZUHENGWEDGE_MODE_DEFAULT,
  ZUHENGWEDGE_MODES, ZUHENGWEDGE_AXES, ZUHENGWEDGE_COLORS, num, parseZuhengwedgeCenter,
  zuhengwedgeGeometry, resolveZuhengwedge3D,
} from '../js/board3d-zuhengwedge.js';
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
assert(BOARD3D_ALL_CMDS.length === 105 && BOARD3D_ALL_CMDS[88] === 'zuhengwedge3d', 'canonical 注册表第 89 条为 zuhengwedge3d');
assert(BOARD3D_ALL_CMDS[87] === 'zuhengzone3d' && BOARD3D_ALL_CMDS[86] === 'zunheng3d' && BOARD3D_ALL_CMDS[85] === 'apollonius3d', 'D88/D87/D86 末条仍保留、仅追加');
assert(BOARD3D_ZUHENGWEDGE_OPS.length === 1 && BOARD3D_ZUHENGWEDGE_OPS[0] === 'zuhengwedge3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('zuhengwedge3d')), '新命令未并入任何历史冻结前缀');
assert(ZUHENGWEDGE_R_DEFAULT === 2 && ZUHENGWEDGE_R_MIN === 0.2 && ZUHENGWEDGE_R_MAX === 20 && ZUHENGWEDGE_CHECK_EPS === 1e-7, 'R 边界/默认与容差常量');
assert(ZUHENGWEDGE_ANGLE_DEFAULT === 90 && ZUHENGWEDGE_ANGLE_MIN === 1 && ZUHENGWEDGE_ANGLE_MAX === 360, 'angle 边界与默认');
assert(ZUHENGWEDGE_SEGMENTS_DEFAULT === 24 && ZUHENGWEDGE_SEGMENTS_MIN === 8 && ZUHENGWEDGE_SEGMENTS_MAX === 128, '分段边界与默认');
assert(ZUHENGWEDGE_SLICES_DEFAULT === 4 && ZUHENGWEDGE_SLICES_MIN === 1 && ZUHENGWEDGE_SLICES_MAX === 12, '截面采样边界与默认');
assert(ZUHENGWEDGE_MERIDIANS === 8 && ZUHENGWEDGE_ARC_STEPS === 12 && ZUHENGWEDGE_GENUS_LINES === 8 && ZUHENGWEDGE_BOUNDARY_POINTS === 4, '线框细分常量');
assert(ZUHENGWEDGE_VERTEX_SIZE_DEFAULT === 0.09 && ZUHENGWEDGE_VERTEX_SIZE_MIN === 0.01 && ZUHENGWEDGE_VERTEX_SIZE_MAX === 1 && ZUHENGWEDGE_LABEL_LIFT_DEFAULT === 0.15, '小球/抬升边界与默认');
assert(ZUHENGWEDGE_MODE_DEFAULT === 'both' && ZUHENGWEDGE_MODES.length === 3, 'mode 默认与枚举');
assert(ZUHENGWEDGE_AXES.length === 3 && ZUHENGWEDGE_AXES.join('') === 'xyz', 'axis 三轴枚举');
assert(ZUHENGWEDGE_COLORS.length === 6, '配色 6 色');

section('二、默认几何解 R=2 夹角 90°');
{
  const g = zuhengwedgeGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.center, [0, 0, 0]) && g.R === 2 && g.angle === 90 && g.axis === 'z' && g.mode === 'both', '默认 center/R/angle/axis/mode');
  assert(approx(g.theta, Math.PI / 2, 1e-9) && approx(g.fraction, 0.25, 1e-9), 'θ=π/2、占全球 1/4');
  assert(approx(g.Vcyl, 4 * Math.PI, 1e-9) && approx(g.Vcone, 4 * Math.PI / 3, 1e-9), 'V扇形柱=θR³=4π、V双圆锥扇形=θR³/3=4π/3');
  assert(approx(g.Vwedge, 8 * Math.PI / 3, 1e-9) && approx(g.Vanalytic, 8 * Math.PI / 3, 1e-9), 'V楔=8π/3（与 sphericalwedge3d 默认同值）');
  assert(approx(g.Vnumeric, g.Vwedge, 1e-6), 'Simpson 数值积分≈解析球楔体积');
  assert(approx(g.Vsphere, 32 * Math.PI / 3, 1e-9) && approx(g.Vfraction, 8 * Math.PI / 3, 1e-9), 'V球=32π/3、占全球比例×球体积=8π/3');
  for (const [k, v] of Object.entries(g.checks)) assert(Math.abs(v) < 1e-6, `守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  assert(g.samples.length === 4 && g.samples.every((s) => approx(s.areaW, s.areaRing, 1e-6)), '默认 4 个采样高度逐层截面积恒等');
  assert(g.samples.every((s) => approx(s.rS * s.rS + s.w * s.w, 4, 5e-4)), '每个采样高度勾股 r²+w²=R²（r4 舍入容差）');
  assert(g.samples.every((s) => approx(s.rInner, Math.abs(s.w), 1e-6)), '每个采样高度圆锥截面半径=|w|');
  assert(vecApprox(g.shift, [2 * 2.6, 0, 0], 1e-9) && g.shift[1] === 0 && g.shift[2] === 0, 'z 轴球楔的对照体平移到 +2.6R 的 x 方向');
}

section('三、球楔解析式与多种角度/R');
{
  const half = zuhengwedgeGeometry({ angle: 180 });
  assert(half.ok && approx(half.Vwedge, 16 * Math.PI / 3, 1e-9) && approx(half.fraction, 0.5, 1e-9), '夹角180°半球楔：V=16π/3、占比1/2');
  const full = zuhengwedgeGeometry({ angle: 360 });
  assert(full.ok && approx(full.Vwedge, 32 * Math.PI / 3, 1e-9) && approx(full.fraction, 1, 1e-9), '夹角360°全球楔：V=32π/3、占比1');
  const small = zuhengwedgeGeometry({ angle: 45 });
  assert(small.ok && approx(small.Vwedge, 4 * Math.PI / 3, 1e-9), '夹角45°：V=4π/3');
  for (const [R, angle, slices] of [[0.5, 90, 1], [1, 120, 2], [3, 60, 6], [5, 270, 12], [2, 200, 7]]) {
    const g = zuhengwedgeGeometry({ radius: R, angle, slices });
    assert(g.ok, `R=${R} angle=${angle} slices=${slices} 几何解成功`);
    if (!g.ok) continue;
    assert(approx(g.Vwedge, (2 / 3) * g.theta * R ** 3, 1e-6), `R=${R} 球楔解析式 (2/3)θR³`);
    assert(approx(g.Vwedge, g.Vfraction, 1e-6), `R=${R} 球楔=占比×球体积`);
    assert(g.samples.length === slices && g.checks.sliceErr < 1e-6 && g.checks.integErr < 1e-6, `R=${R} 采样层数与截面/积分残差≈0`);
  }
}

section('三b、mode 三态与采样高度落在 [-R,R]');
{
  for (const mode of ZUHENGWEDGE_MODES) assert(zuhengwedgeGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  const g = zuhengwedgeGeometry({ radius: 4, angle: 150, slices: 5 });
  assert(g.ok && g.samples.length === 5, 'slices=5 得 5 层截面');
  assert(g.samples.every((s, i) => s.w > -4 && s.w < 4 && (i === 0 || s.w > g.samples[i - 1].w)), '采样高度严格落在球楔内并自下而上递增');
  assert(g.samples.every((s) => approx(s.areaW, s.areaRing, 1e-6)), '每层球楔截面积=环形扇形截面积');
}

section('四、平移/缩放/换轴/数字字符串不变性');
{
  const a = zuhengwedgeGeometry({});
  const shifted = zuhengwedgeGeometry({ center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.shift, [5 + 2 * 2.6, -3, 7], 1e-9), '整体平移：对照体随 center 平移');
  assert(approx(shifted.Vwedge, a.Vwedge, 1e-9), '平移不改变体积');
  const scaled = zuhengwedgeGeometry({ radius: 4, angle: 90 });
  assert(scaled.ok && approx(scaled.Vwedge, 8 * a.Vwedge, 1e-9), 'R 翻倍：体积×8（R³ 标度）');
  for (const axis of ZUHENGWEDGE_AXES) {
    const g = zuhengwedgeGeometry({ axis });
    assert(g.ok && approx(g.Vwedge, a.Vwedge, 1e-9), `axis=${axis} 体积不变`);
  }
  const xShift = zuhengwedgeGeometry({ axis: 'x', center: [1, 2, 3] });
  assert(xShift.ok && vecApprox(xShift.shift, [1, 2 + 2 * 2.6, 3], 1e-9), 'axis=x 对照体平移到 +y');
  const yShift = zuhengwedgeGeometry({ axis: 'y', center: [1, 2, 3] });
  assert(yShift.ok && vecApprox(yShift.shift, [1, 2, 3 + 2 * 2.6], 1e-9), 'axis=y 对照体平移到 +z');
  const strs = zuhengwedgeGeometry({ radius: '2', center: ['0', '0', '0'], angle: '90', slices: '4', mode: 'both' });
  assert(strs.ok && strs.R === 2 && strs.slices === 4 && strs.angle === 90, '数字字符串 radius/center/angle/slices 接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseZuhengwedgeCenter(['1', '2', '3']), [1, 2, 3]) && parseZuhengwedgeCenter([1, 2]) === null, 'parseZuhengwedgeCenter');
}

section('五、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { radius: 0 }, { radius: 0.1 }, { radius: 21 }, { radius: 'abc' }, { radius: -2 },
  { center: [1, 2] }, { center: ['x', 0, 0] }, { center: null },
  { angle: 0 }, { angle: 361 }, { angle: -30 }, { angle: 'abc' },
  { axis: 'w' }, { axis: 3 }, { axis: null },
  { mode: 'x' }, { mode: 3 },
  { slices: 0 }, { slices: 13 }, { slices: 4.5 },
];
for (const c of geoRejects) assert(zuhengwedgeGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { radius: 0 }, { mode: 'x' }, { angle: 400 }, { axis: 'q' },
  { segments: 4 }, { segments: 200 }, { segments: 12.5 },
  { slices: 0 }, { slices: 99 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asWedge: 'yes' }, { asComparison: 1 }, { asSlices: 'no' }, { asAxis: 0 },
  { asVertices: 'yes' }, { asLabels: 1 }, { asReadouts: 'no' },
  { colors: ['#fff'] }, { wedgeColor: 'red' }, { cylColor: 'nothex' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveZuhengwedge3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveZuhengwedge3D({}, {});
  assert(r.ok && r.items.length === 632, '默认 632 图元');
  const types = r.items.reduce((a, it) => (a[it.type] = (a[it.type] || 0) + 1, a), {});
  assert(types.line === 615 && types.point === 7 && types.label === 10, '615 线 / 7 点 / 10 标签');
  assert(r.meta.itemCount === 632 && r.meta.segmentCount === 615 && r.meta.pointCount === 7 && r.meta.labelCount === 10, 'meta 计数一致');
  assert(approx(r.meta.Vwedge, 8 * Math.PI / 3, 1e-3) && approx(r.meta.Vnumeric, 8 * Math.PI / 3, 1e-3), 'meta 读数 V楔/V数值积分');
  const wedgeOnly = resolveZuhengwedge3D({ mode: 'wedge' }, {});
  assert(wedgeOnly.ok && wedgeOnly.meta.flags.asWedge === true && wedgeOnly.meta.flags.asComparison === false, 'wedge 模式只开球楔');
  const cmpOnly = resolveZuhengwedge3D({ mode: 'comparison' }, {});
  assert(cmpOnly.ok && cmpOnly.meta.flags.asWedge === false && cmpOnly.meta.flags.asComparison === true, 'comparison 模式只开对照体');
  const off = resolveZuhengwedge3D({ asWedge: false, asComparison: false, asSlices: false, asAxis: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 0, '关闭所有结构后 0 图元（顶点球随所属结构开关）');
  const noVerts = resolveZuhengwedge3D({ asVertices: false }, {});
  assert(noVerts.ok && noVerts.meta.pointCount === 0, 'asVertices=false 顶点球消失');
  const axisR = resolveZuhengwedge3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 632, 'axis=x 正常出图、图元数不变');
  const custom = resolveZuhengwedge3D({ wedgeColor: '#123456', cylColor: '#abcdef', segments: 32, slices: 2, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.wedgeColor === '#123456' && custom.meta.cylColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.segments === 32 && custom.meta.slices === 2 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolveZuhengwedge3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.wedgeColor === '#111111' && arr.meta.cylColor === '#222222'
    && arr.meta.coneColor === '#333333' && arr.meta.sliceColor === '#444444'
    && arr.meta.axisColor === '#555555', '6 色数组生效');
  assert(!resolveZuhengwedge3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'zwdg3d_wm0_0' }, { id: 'zwdg3d_capex' }] };
  const avoid = resolveZuhengwedge3D({ id: 'zwdg3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'zwdg3d_wm0_0' || it.id === 'zwdg3d_capex'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveZuhengwedge3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const cmdIn = { op: 'zuhengwedge3d', radius: 3, angle: 120 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveZuhengwedge3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'zuhengwedge3d', id: 'zwdg3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'zuhengwedge3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 632 && added.length === 632, '执行器落地 632 图元');
  assert(approx(rs[0].meta.Vwedge, 8 * Math.PI / 3, 1e-3), '执行器 meta 读数');
  const apiDup = { add: () => { return true; }, getState: () => ({ objects: [{ id: 'zwdg3d_wm0_0' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'zuhengwedge3d', id: 'zwdg3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'zuhengwedge3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'zuhengwedge3d', angle: 400 }], apiBad);
  assert(rs4[0].ok === false && /angle/.test(rs4[0].error), '执行器对非法 angle 原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_ZUHENGWEDGE_PROMPT.includes('zuhengwedge3d'), '提示词含命令名');
  assert(BOARD3D_ZUHENGWEDGE_PROMPT.includes('θ(R²−w²)/2') && BOARD3D_ZUHENGWEDGE_PROMPT.includes('(2/3)θR³'), '提示词含截面/体积公式');
  assert(BOARD3D_ZUHENGWEDGE_PROMPT.includes('等高截面') && BOARD3D_ZUHENGWEDGE_PROMPT.includes('2D 的扇形面积'), '提示词含截面积恒等与 2D 隔离声明');
  assert(BOARD3D_ZUHENGWEDGE_PROMPT_OPS.length === 1 && BOARD3D_ZUHENGWEDGE_PROMPT_OPS[0] === 'zuhengwedge3d', '提示词 ops 独立成组');
  assert(isZuhengwedge3DIntent('用祖暅原理推导球楔体积') && isZuhengwedge3DIntent('球楔体积的截面积分') && isZuhengwedge3DIntent('祖暅球楔') && isZuhengwedge3DIntent('zuhengwedge'), '意图词命中');
  assert(!isZuhengwedge3DIntent('用祖暅原理推导球体积') && !isZuhengwedge3DIntent('祖暅球缺体积') && !isZuhengwedge3DIntent('画一个球楔') && !isZuhengwedge3DIntent('画扇形') && !isZuhengwedge3DIntent('画一个球'), '意图词隔离（整球/球缺/普通球楔/2D扇形/普通球不误切）');
  assert(resolveBoardMode({ detect3d: true }, '用祖暅原理推导球楔体积') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '球楔体积推导') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '球楔体积推导') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_ZUHENGWEDGE_PROMPT') > np.lastIndexOf('BOARD3D_ZUHENGZONE_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'zuhengwedge3d'"), '命令面板登记 zuhengwedge3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 105 ops')), '注册表注释随 89 条更新');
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
