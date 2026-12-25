/**
 * 祖暅原理·球扇形体积推导（zuhengsector3d · D90）无头回归。
 *
 * 覆盖：常量与历史契约、zuhengsectorGeometry（锥段 πρ²=πr₁²(w/z₁)² 与球冠段
 *       π(R²−w²)=πR²−πw² 逐层恒等、勾股 r₁²+z₁²=R²、z₁+h=R、锥段截面半径线性、
 *       V扇形=V锥+V冠=V锥+(V柱段−V锥台段)=(2/3)πR²h=S冠·R/3=Simpson 积分、
 *       平移/缩放/换轴/数字字符串、脏输入原子拒绝）、
 *       resolveZuhengsector3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、state 避让、api 失败、非法冠高拒绝、2D/3D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_zuhengsector.mjs
 */
import {
  BOARD3D_ZUHENGSECTOR_PROMPT, BOARD3D_ZUHENGSECTOR_PROMPT_OPS,
  isZuhengsector3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_ZUHENGSECTOR_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  ZUHENGSECTOR_R_DEFAULT, ZUHENGSECTOR_R_MIN, ZUHENGSECTOR_R_MAX, ZUHENGSECTOR_H_DEFAULT,
  ZUHENGSECTOR_H_MIN, ZUHENGSECTOR_CHECK_EPS,
  ZUHENGSECTOR_SEGMENTS_DEFAULT, ZUHENGSECTOR_SEGMENTS_MIN, ZUHENGSECTOR_SEGMENTS_MAX,
  ZUHENGSECTOR_SLICES_DEFAULT, ZUHENGSECTOR_SLICES_MIN, ZUHENGSECTOR_SLICES_MAX,
  ZUHENGSECTOR_MERIDIANS, ZUHENGSECTOR_ARC_STEPS, ZUHENGSECTOR_GENUS_LINES,
  ZUHENGSECTOR_BOUNDARY_POINTS, ZUHENGSECTOR_VERTEX_SIZE_DEFAULT, ZUHENGSECTOR_VERTEX_SIZE_MIN,
  ZUHENGSECTOR_VERTEX_SIZE_MAX, ZUHENGSECTOR_LABEL_LIFT_DEFAULT, ZUHENGSECTOR_MODE_DEFAULT,
  ZUHENGSECTOR_MODES, ZUHENGSECTOR_AXES, ZUHENGSECTOR_COLORS, num, parseZuhengsectorCenter,
  zuhengsectorGeometry, resolveZuhengsector3D,
} from '../js/board3d-zuhengsector.js';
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
assert(BOARD3D_ALL_CMDS.length === 117 && BOARD3D_ALL_CMDS[89] === 'zuhengsector3d', 'canonical 注册表第 90 条为 zuhengsector3d');
assert(BOARD3D_ALL_CMDS[88] === 'zuhengwedge3d' && BOARD3D_ALL_CMDS[87] === 'zuhengzone3d' && BOARD3D_ALL_CMDS[86] === 'zunheng3d', 'D89/D88/D87 末条仍保留、仅追加');
assert(BOARD3D_ZUHENGSECTOR_OPS.length === 1 && BOARD3D_ZUHENGSECTOR_OPS[0] === 'zuhengsector3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('zuhengsector3d')), '新命令未并入任何历史冻结前缀');
assert(ZUHENGSECTOR_R_DEFAULT === 2 && ZUHENGSECTOR_R_MIN === 0.2 && ZUHENGSECTOR_R_MAX === 20 && ZUHENGSECTOR_CHECK_EPS === 1e-7, 'R 边界/默认与容差常量');
assert(ZUHENGSECTOR_H_DEFAULT === 1 && ZUHENGSECTOR_H_MIN === 0.01, 'capHeight 默认与下界');
assert(ZUHENGSECTOR_SEGMENTS_DEFAULT === 24 && ZUHENGSECTOR_SEGMENTS_MIN === 8 && ZUHENGSECTOR_SEGMENTS_MAX === 128, '分段边界与默认');
assert(ZUHENGSECTOR_SLICES_DEFAULT === 4 && ZUHENGSECTOR_SLICES_MIN === 1 && ZUHENGSECTOR_SLICES_MAX === 12, '截面采样边界与默认');
assert(ZUHENGSECTOR_MERIDIANS === 8 && ZUHENGSECTOR_ARC_STEPS === 12 && ZUHENGSECTOR_GENUS_LINES === 8 && ZUHENGSECTOR_BOUNDARY_POINTS === 6, '线框细分常量');
assert(ZUHENGSECTOR_VERTEX_SIZE_DEFAULT === 0.09 && ZUHENGSECTOR_VERTEX_SIZE_MIN === 0.01 && ZUHENGSECTOR_VERTEX_SIZE_MAX === 1 && ZUHENGSECTOR_LABEL_LIFT_DEFAULT === 0.15, '小球/抬升边界与默认');
assert(ZUHENGSECTOR_MODE_DEFAULT === 'both' && ZUHENGSECTOR_MODES.length === 3, 'mode 默认与枚举');
assert(ZUHENGSECTOR_AXES.length === 3 && ZUHENGSECTOR_AXES.join('') === 'xyz', 'axis 三轴枚举');
assert(ZUHENGSECTOR_COLORS.length === 6, '配色 6 色');
assert(Object.isFrozen(ZUHENGSECTOR_MODES) && Object.isFrozen(ZUHENGSECTOR_AXES) && Object.isFrozen(ZUHENGSECTOR_COLORS), '枚举与配色冻结');

section('二、默认几何解 R=2 h=1');
{
  const g = zuhengsectorGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.center, [0, 0, 0]) && g.R === 2 && g.h === 1 && g.axis === 'z' && g.mode === 'both', '默认 center/R/h/axis/mode');
  assert(g.z1 === 1 && approx(g.r1, Math.sqrt(3), 1e-9) && approx(g.r1sq, 3, 1e-9), 'z₁=1、r₁=√3、r₁²=3');
  assert(approx(g.Vcone, Math.PI, 1e-9) && approx(g.Vcap, 5 * Math.PI / 3, 1e-9), 'V圆锥=π、V球冠=5π/3');
  assert(approx(g.Vanalytic, 8 * Math.PI / 3, 1e-9) && approx(g.Vcompare, 8 * Math.PI / 3, 1e-9), 'V扇形=V圆锥+V球冠=V祖暅对照=8π/3');
  assert(approx(g.Vcyl - g.Vfrustum, g.Vcap, 1e-9), 'V柱段−V锥台段=V球冠');
  assert(approx(g.Scap, 4 * Math.PI, 1e-9) && approx(g.VcapArea, 8 * Math.PI / 3, 1e-9), '球冠面积 S=4π、S·R/3=8π/3');
  assert(approx(g.Vnumeric, g.Vanalytic, 1e-6), 'Simpson 分段数值积分≈解析球扇形体积');
  for (const [k, v] of Object.entries(g.checks)) assert(Math.abs(v) < 1e-6, `守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  assert(g.samples.length === 4 && g.samples.every((s) => approx(s.areaSector, s.areaCompare, 1e-6)), '默认 4 个采样高度逐层截面积恒等');
  assert(g.samples.every((s) => s.seg === 'cone' || s.seg === 'cap'), '每个采样标注所属分段');
  assert(vecApprox(g.shift, [2 * 2.6, 0, 0], 1e-9) && g.shift[1] === 0 && g.shift[2] === 0, 'z 轴的对照体平移到 +2.6R 的 x 方向');
}

section('三、半球与多种 R/h/冠高解析式');
{
  const hemi = zuhengsectorGeometry({ capHeight: 2 });
  assert(hemi.ok && hemi.z1 === 0 && approx(hemi.Vcone, 0, 1e-12) && approx(hemi.Vanalytic, 16 * Math.PI / 3, 1e-9), 'h=R=2：锥段退化、V=16π/3=半球体积');
  const shallow = zuhengsectorGeometry({ capHeight: 0.5 });
  assert(shallow.ok && approx(shallow.Vanalytic, 4 * Math.PI / 3, 1e-9), 'h=0.5：V=4π/3');
  const scaled = zuhengsectorGeometry({ radius: 4, capHeight: 2 });
  assert(scaled.ok && approx(scaled.Vanalytic, 8 * (8 * Math.PI / 3), 1e-9), 'R/h 同比例×2：体积×8（R²h 标度）');
  for (const [R, h, slices] of [[0.5, 0.2, 1], [1, 0.8, 2], [3, 1.5, 6], [5, 2.5, 12], [2, 1.9, 7]]) {
    const g = zuhengsectorGeometry({ radius: R, capHeight: h, slices });
    assert(g.ok, `R=${R} h=${h} slices=${slices} 几何解成功`);
    if (!g.ok) continue;
    assert(approx(g.Vanalytic, (2 / 3) * Math.PI * R * R * h, 1e-6), `R=${R} h=${h} 解析式 (2/3)πR²h`);
    assert(approx(g.Vcompare, g.Vanalytic, 1e-6) && approx(g.VcapArea, g.Vanalytic, 1e-6), `R=${R} h=${h} 祖暅对照与球冠面积双算一致`);
    assert(g.samples.length === slices && g.checks.sliceErr < 1e-6 && g.checks.integErr < 1e-6, `R=${R} h=${h} 采样层数与截面/积分残差≈0`);
  }
}

section('三b、mode 三态与采样高度落在 (0,R)');
{
  for (const mode of ZUHENGSECTOR_MODES) assert(zuhengsectorGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  const g = zuhengsectorGeometry({ radius: 4, capHeight: 2.5, slices: 5 });
  assert(g.ok && g.samples.length === 5, 'slices=5 得 5 层截面');
  assert(g.samples.every((s, i) => s.w > 0 && s.w < 4 && (i === 0 || s.w > g.samples[i - 1].w)), '采样高度严格落在 (0,R) 并自下而上递增');
  assert(g.samples.every((s) => approx(s.areaSector, s.areaCompare, 1e-6)), '每层球扇形截面积=对照体截面积');
  assert(g.samples.some((s) => s.seg === 'cone') && g.samples.some((s) => s.seg === 'cap'), '采样同时覆盖锥段与球冠段');
}

section('四、平移/缩放/换轴/数字字符串不变性');
{
  const a = zuhengsectorGeometry({});
  const shifted = zuhengsectorGeometry({ center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.shift, [5 + 2 * 2.6, -3, 7], 1e-9), '整体平移：对照体随 center 平移');
  assert(approx(shifted.Vanalytic, a.Vanalytic, 1e-9), '平移不改变体积');
  for (const axis of ZUHENGSECTOR_AXES) {
    const g = zuhengsectorGeometry({ axis });
    assert(g.ok && approx(g.Vanalytic, a.Vanalytic, 1e-9), `axis=${axis} 体积不变`);
  }
  const xShift = zuhengsectorGeometry({ axis: 'x', center: [1, 2, 3] });
  assert(xShift.ok && vecApprox(xShift.shift, [1, 2 + 2 * 2.6, 3], 1e-9), 'axis=x 对照体平移到 +y');
  const yShift = zuhengsectorGeometry({ axis: 'y', center: [1, 2, 3] });
  assert(yShift.ok && vecApprox(yShift.shift, [1, 2, 3 + 2 * 2.6], 1e-9), 'axis=y 对照体平移到 +z');
  const strs = zuhengsectorGeometry({ radius: '2', center: ['0', '0', '0'], capHeight: '1', slices: '4', mode: 'both' });
  assert(strs.ok && strs.R === 2 && strs.h === 1 && strs.slices === 4, '数字字符串 radius/center/capHeight/slices 接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseZuhengsectorCenter(['1', '2', '3']), [1, 2, 3]) && parseZuhengsectorCenter([1, 2]) === null, 'parseZuhengsectorCenter');
}

section('五、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { radius: 0 }, { radius: 0.1 }, { radius: 21 }, { radius: 'abc' }, { radius: -2 },
  { center: [1, 2] }, { center: ['x', 0, 0] }, { center: null },
  { capHeight: 0 }, { capHeight: -1 }, { capHeight: 0.005 }, { capHeight: 2.1 }, { capHeight: 'abc' },
  { axis: 'w' }, { axis: 3 }, { axis: null },
  { mode: 'x' }, { mode: 3 },
  { slices: 0 }, { slices: 13 }, { slices: 4.5 },
];
for (const c of geoRejects) assert(zuhengsectorGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { radius: 0 }, { mode: 'x' }, { capHeight: 400 }, { axis: 'q' },
  { segments: 4 }, { segments: 200 }, { segments: 12.5 },
  { slices: 0 }, { slices: 99 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asSector: 'yes' }, { asComparison: 1 }, { asSlices: 'no' }, { asAxis: 0 },
  { asVertices: 'yes' }, { asLabels: 1 }, { asReadouts: 'no' },
  { colors: ['#fff'] }, { sectorColor: 'red' }, { cylColor: 'nothex' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveZuhengsector3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveZuhengsector3D({}, {});
  assert(r.ok && r.items.length === 497, '默认 497 图元');
  const types = r.items.reduce((a, it) => (a[it.type] = (a[it.type] || 0) + 1, a), {});
  assert(types.line === 478 && types.point === 9 && types.label === 10, '478 线 / 9 点 / 10 标签');
  assert(r.meta.itemCount === 497 && r.meta.segmentCount === 478 && r.meta.pointCount === 9 && r.meta.labelCount === 10, 'meta 计数一致');
  assert(approx(r.meta.Vanalytic, 8 * Math.PI / 3, 1e-3) && approx(r.meta.Vnumeric, 8 * Math.PI / 3, 1e-3), 'meta 读数 V扇形/V数值积分');
  const sectorOnly = resolveZuhengsector3D({ mode: 'sector' }, {});
  assert(sectorOnly.ok && sectorOnly.meta.flags.asSector === true && sectorOnly.meta.flags.asComparison === false, 'sector 模式只开球扇形');
  const cmpOnly = resolveZuhengsector3D({ mode: 'comparison' }, {});
  assert(cmpOnly.ok && cmpOnly.meta.flags.asSector === false && cmpOnly.meta.flags.asComparison === true, 'comparison 模式只开对照体');
  const off = resolveZuhengsector3D({ asSector: false, asComparison: false, asSlices: false, asAxis: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 0, '关闭所有结构后 0 图元（顶点球随所属结构开关）');
  const noVerts = resolveZuhengsector3D({ asVertices: false }, {});
  assert(noVerts.ok && noVerts.meta.pointCount === 0, 'asVertices=false 顶点球消失');
  const axisR = resolveZuhengsector3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 497, 'axis=x 正常出图、图元数不变');
  const custom = resolveZuhengsector3D({ sectorColor: '#123456', cylColor: '#abcdef', segments: 32, slices: 2, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.sectorColor === '#123456' && custom.meta.cylColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.segments === 32 && custom.meta.slices === 2 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolveZuhengsector3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.sectorColor === '#111111' && arr.meta.coneColor === '#222222'
    && arr.meta.cylColor === '#333333' && arr.meta.frustumColor === '#444444'
    && arr.meta.sliceColor === '#555555' && arr.meta.axisColor === '#666666', '6 色数组生效');
  assert(!resolveZuhengsector3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'zsgd3d_sapex' }, { id: 'zsgd3d_saxis' }] };
  const avoid = resolveZuhengsector3D({ id: 'zsgd3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'zsgd3d_sapex' || it.id === 'zsgd3d_saxis'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveZuhengsector3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const cmdIn = { op: 'zuhengsector3d', radius: 3, capHeight: 1.5 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveZuhengsector3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'zuhengsector3d', id: 'zsgd3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'zuhengsector3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 497 && added.length === 497, '执行器落地 497 图元');
  assert(approx(rs[0].meta.Vanalytic, 8 * Math.PI / 3, 1e-3), '执行器 meta 读数');
  const apiDup = { add: () => { return true; }, getState: () => ({ objects: [{ id: 'zsgd3d_sapex' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'zuhengsector3d', id: 'zsgd3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'zuhengsector3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'zuhengsector3d', capHeight: 400 }], apiBad);
  assert(rs4[0].ok === false && /capHeight/.test(rs4[0].error), '执行器对非法冠高原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_ZUHENGSECTOR_PROMPT.includes('zuhengsector3d'), '提示词含命令名');
  assert(BOARD3D_ZUHENGSECTOR_PROMPT.includes('πr₁²(w/z₁)²') && BOARD3D_ZUHENGSECTOR_PROMPT.includes('(2/3)πR²h'), '提示词含截面/体积公式');
  assert(BOARD3D_ZUHENGSECTOR_PROMPT.includes('等高截面') && BOARD3D_ZUHENGSECTOR_PROMPT.includes('2D 扇形面积'), '提示词含截面积恒等与 2D 隔离声明');
  assert(BOARD3D_ZUHENGSECTOR_PROMPT_OPS.length === 1 && BOARD3D_ZUHENGSECTOR_PROMPT_OPS[0] === 'zuhengsector3d', '提示词 ops 独立成组');
  assert(isZuhengsector3DIntent('用祖暅原理推导球扇形体积') && isZuhengsector3DIntent('球扇形等高截面积分') && isZuhengsector3DIntent('祖暅球扇形') && isZuhengsector3DIntent('zuhengsector'), '意图词命中');
  assert(!isZuhengsector3DIntent('用祖暅原理推导球体积') && !isZuhengsector3DIntent('祖暅球缺体积')
    && !isZuhengsector3DIntent('用祖暅原理推导球楔体积') && !isZuhengsector3DIntent('画一个球扇形')
    && !isZuhengsector3DIntent('画扇形') && !isZuhengsector3DIntent('画一个球'), '意图词隔离（整球/球缺/球楔/普通球扇形/2D扇形/普通球不误切）');
  assert(resolveBoardMode({ detect3d: true }, '用祖暅原理推导球扇形体积') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '球扇形体积推导') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '球扇形体积推导') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_ZUHENGSECTOR_PROMPT') > np.lastIndexOf('BOARD3D_ZUHENGWEDGE_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'zuhengsector3d'"), '命令面板登记 zuhengsector3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'zuhengwedge3d'"), 'D89 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 117 ops')), '注册表注释随 90 条更新');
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
