/**
 * 三圆柱公共体（tricylinder3d · D95）无头回归。
 *
 * 覆盖：常量与历史契约、tricylinderGeometry（勾股 a²+w²=r²、分段截面积
 *       A(w)=4(r²−w²)/4|w|a+πr²−4r²arcsin(|w|/r)、极心 A(0)=πr²、
 *       |w|=r/√2 两段连续为 2r²、shoelace 截面积互校、V=8(2−√2)r³、
 *       V=(3/2)(2−√2)V牟=(2−√2)8r³、V<V牟、Simpson 积分、
 *       平移/换轴/数字字符串、脏输入原子拒绝）、
 *       resolveTricylinder3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、state 避让、api 失败、非法半径拒绝、2D/3D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_tricylinder.mjs
 */
import {
  BOARD3D_TRICYLINDER_PROMPT, BOARD3D_TRICYLINDER_PROMPT_OPS,
  isTricylinder3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_TRICYLINDER_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  TRICYLINDER_R_DEFAULT, TRICYLINDER_R_MIN, TRICYLINDER_R_MAX,
  TRICYLINDER_CHECK_EPS, TRICYLINDER_SEGMENTS_DEFAULT, TRICYLINDER_SEGMENTS_MIN, TRICYLINDER_SEGMENTS_MAX,
  TRICYLINDER_SLICES_DEFAULT, TRICYLINDER_SLICES_MIN, TRICYLINDER_SLICES_MAX,
  TRICYLINDER_LOOP_STEPS, TRICYLINDER_CROSS_STEPS, TRICYLINDER_AREA_STEPS,
  TRICYLINDER_VOL_COEF, TRICYLINDER_BICY_COEF, TRICYLINDER_CUBE_COEF,
  TRICYLINDER_VOL_RATIO, TRICYLINDER_CUBE_RATIO,
  TRICYLINDER_VERTEX_SIZE_DEFAULT, TRICYLINDER_VERTEX_SIZE_MIN, TRICYLINDER_VERTEX_SIZE_MAX,
  TRICYLINDER_LABEL_LIFT_DEFAULT, TRICYLINDER_MODE_DEFAULT, TRICYLINDER_MODES,
  TRICYLINDER_AXES, TRICYLINDER_COLORS, num, parseTricylinderCenter,
  tricylinderArea, tricylinderGeometry, resolveTricylinder3D,
} from '../js/board3d-tricylinder.js';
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
assert(BOARD3D_ALL_CMDS.length === 107 && BOARD3D_ALL_CMDS[94] === 'tricylinder3d', 'canonical 注册表第 95 条为 tricylinder3d');
assert(BOARD3D_ALL_CMDS[93] === 'steinmetz3d' && BOARD3D_ALL_CMDS[92] === 'pappus3d' && BOARD3D_ALL_CMDS[91] === 'paraboloid3d', 'D94/D93/D92 末条仍保留、仅追加');
assert(BOARD3D_TRICYLINDER_OPS.length === 1 && BOARD3D_TRICYLINDER_OPS[0] === 'tricylinder3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('tricylinder3d')), '新命令未并入任何历史冻结前缀');
assert(TRICYLINDER_R_DEFAULT === 2 && TRICYLINDER_R_MIN === 0.2 && TRICYLINDER_R_MAX === 20 && TRICYLINDER_CHECK_EPS === 1e-7, '半径边界/默认与容差常量');
assert(TRICYLINDER_SEGMENTS_DEFAULT === 32 && TRICYLINDER_SEGMENTS_MIN === 8 && TRICYLINDER_SEGMENTS_MAX === 128, '分段边界与默认');
assert(TRICYLINDER_SLICES_DEFAULT === 4 && TRICYLINDER_SLICES_MIN === 1 && TRICYLINDER_SLICES_MAX === 12, '切片采样边界与默认');
assert(TRICYLINDER_LOOP_STEPS === 48 && TRICYLINDER_CROSS_STEPS === 64 && TRICYLINDER_AREA_STEPS === 512, '交线/截面/校验细分常量');
assert(approx(TRICYLINDER_VOL_COEF, 8 * (2 - Math.SQRT2), 1e-12) && approx(TRICYLINDER_BICY_COEF, 16 / 3, 1e-12) && TRICYLINDER_CUBE_COEF === 8, '体积系数 8(2−√2) / 16/3 / 8');
assert(approx(TRICYLINDER_VOL_RATIO, (3 / 2) * (2 - Math.SQRT2), 1e-12) && approx(TRICYLINDER_CUBE_RATIO, 2 - Math.SQRT2, 1e-12), '比值常量 (3/2)(2−√2) 与 2−√2');
assert(TRICYLINDER_VERTEX_SIZE_DEFAULT === 0.09 && TRICYLINDER_VERTEX_SIZE_MIN === 0.01 && TRICYLINDER_VERTEX_SIZE_MAX === 1 && TRICYLINDER_LABEL_LIFT_DEFAULT === 0.15, '小球/抬升边界与默认');
assert(TRICYLINDER_MODE_DEFAULT === 'both' && TRICYLINDER_MODES.length === 3, 'mode 默认与枚举');
assert(TRICYLINDER_AXES.length === 3 && TRICYLINDER_AXES.join('') === 'xyz', 'axis 三轴枚举');
assert(TRICYLINDER_COLORS.length === 6 && Object.isFrozen(TRICYLINDER_MODES) && Object.isFrozen(TRICYLINDER_AXES) && Object.isFrozen(TRICYLINDER_COLORS), '配色 6 色、枚举冻结');

section('二、默认几何解 r=2 与三圆柱公共体体积');
{
  const g = tricylinderGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.center, [0, 0, 0]) && g.r === 2 && g.axis === 'z' && g.mode === 'both', '默认 center/r/axis/mode');
  assert(approx(g.V, 64 * (2 - Math.SQRT2), 1e-9) && approx(g.V, 37.4903320081, 1e-9), 'V=8(2−√2)r³=64(2−√2)≈37.49');
  assert(approx(g.Vbicyl, 128 / 3, 1e-9) && approx(g.Vcube, 64, 1e-9), 'V牟=16r³/3=128/3、外接立方体 8r³=64');
  assert(approx(g.V, (3 / 2) * (2 - Math.SQRT2) * g.Vbicyl, 1e-9), 'V=(3/2)(2−√2)·V牟');
  assert(approx(g.V, (2 - Math.SQRT2) * g.Vcube, 1e-9) && g.V < g.Vbicyl, 'V=(2−√2)·8r³ 且 V<V牟（子集）');
  assert(approx(g.ratio, (3 / 2) * (2 - Math.SQRT2), 1e-12) && approx(g.cubeRatio, 2 - Math.SQRT2, 1e-12), '比值读数');
  assert(approx(g.Vnumeric, g.V, 1e-6), 'Simpson 体积积分≈解析式');
  for (const [k, v] of Object.entries(g.checks)) {
    const lim = k === 'areaShoelaceErr' ? 5e-3 : (k === 'numericVolErr' ? 1e-6 : 1e-6);
    assert(Math.abs(v) < lim, `守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  }
  assert(g.samples.length === 4, '默认 4 个截面采样');
  assert(g.samples.every((sm) => approx(sm.a * sm.a + sm.w * sm.w, g.r * g.r, 1e-3)), '每层勾股 a²+w²=r²');
  assert(g.samples.every((sm) => approx(sm.areaNumeric, sm.area, 5e-3)), '每层 shoelace 截面积≈解析式');
  assert(g.samples.every((sm) => approx(sm.bicylArea, 4 * sm.a * sm.a, 1e-3)), '每层牟合方盖方形截面积=4a²');
  assert(g.samples.every((sm) => sm.area < sm.bicylArea), '每层三圆柱截面积<牟合方盖截面积（圆盘切角）');
  assert(approx(tricylinderArea(0, 2), 4 * Math.PI, 1e-12), '极心截面积 A(0)=πr²=4π');
  assert(approx(tricylinderArea(2 / Math.SQRT2, 2), 8, 1e-9), '分界截面积 A(r/√2)=2r²=8');
}

section('三、多种 r/slices 解析式与标度');
{
  for (const r of [0.2, 0.5, 1, 2, 5, 20]) {
    const g = tricylinderGeometry({ radius: r });
    assert(g.ok && approx(g.V, TRICYLINDER_VOL_COEF * r * r * r, 1e-6), `r=${r} V=8(2−√2)r³`);
    assert(approx(g.Vbicyl, 16 * r * r * r / 3, 1e-6) && approx(g.Vcube, 8 * r * r * r, 1e-6), `r=${r} V牟与外接立方体`);
    assert(approx(g.ratio, TRICYLINDER_VOL_RATIO, 1e-12) && approx(g.cubeRatio, TRICYLINDER_CUBE_RATIO, 1e-12), `r=${r} 比值不随 r 变`);
    assert(approx(tricylinderArea(0, r), Math.PI * r * r, 1e-9), `r=${r} A(0)=πr²`);
  }
  const dbl = tricylinderGeometry({ radius: 4 });
  const one = tricylinderGeometry({ radius: 2 });
  assert(approx(dbl.V, 8 * one.V, 1e-6) && approx(dbl.Vnumeric, 8 * one.Vnumeric, 1e-4), '半径翻倍体积 ×8（r³ 标度）');
  for (const slices of [1, 2, 5, 8, 12]) {
    const g = tricylinderGeometry({ slices });
    assert(g.ok && g.samples.length === slices && g.checks.pythErr < 1e-6 && g.checks.areaShoelaceErr < 5e-3, `slices=${slices} 采样层数与逐层残差≈0`);
  }
}

section('三b、mode 三态与采样高度落在 (-r,r)');
{
  for (const mode of TRICYLINDER_MODES) assert(tricylinderGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  const g = tricylinderGeometry({ radius: 3, slices: 5 });
  assert(g.samples.length === 5, 'slices=5 得 5 层截面');
  assert(g.samples.every((sm, i) => sm.w > -3 && sm.w < 3 && (i === 0 || sm.w > g.samples[i - 1].w)), '采样高度严格落在 (-r,r) 并自下而上递增');
  assert(g.samples.every((sm) => sm.a > 0), '截面半边长为正');
}

section('四、平移/换轴/数字字符串不变性');
{
  const a = tricylinderGeometry({});
  const shifted = tricylinderGeometry({ center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.center, [5, -3, 7], 1e-9), '整体平移 center 生效');
  assert(approx(shifted.V, a.V, 1e-9) && approx(shifted.Vnumeric, a.Vnumeric, 1e-9), '平移不改变体积');
  for (const axis of TRICYLINDER_AXES) {
    const g = tricylinderGeometry({ axis });
    assert(g.ok && approx(g.V, a.V, 1e-9) && approx(g.Vnumeric, a.Vnumeric, 1e-9), `axis=${axis} 体积不变`);
  }
  const strs = tricylinderGeometry({ radius: '2', center: ['0', '0', '0'], slices: '4', mode: 'both', axis: 'z' });
  assert(strs.ok && strs.r === 2 && strs.slices === 4, '数字字符串 radius/center/slices 接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseTricylinderCenter(['1', '2', '3']), [1, 2, 3]) && parseTricylinderCenter([1, 2]) === null, 'parseTricylinderCenter');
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
for (const c of geoRejects) assert(tricylinderGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { radius: 0 }, { radius: 400 }, { mode: 'x' }, { axis: 'q' },
  { segments: 4 }, { segments: 200 }, { segments: 12.5 },
  { slices: 0 }, { slices: 99 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asAxis: 'yes' }, { asCylinderEq: 1 }, { asRidges: 'no' }, { asSections: 0 },
  { asBicylSquare: 'no' }, { asVertices: 1 }, { asLabels: 'no' }, { asReadouts: 0 },
  { colors: ['#fff'] }, { ridgeColor: 'red' }, { equatorColor: 'nothex' }, { sectionColor: 'bad' },
  { bicylColor: 'bad' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveTricylinder3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveTricylinder3D({}, {});
  assert(r.ok && r.items.length === 703, '默认 703 图元');
  assert(r.meta.segmentCount === 689 && r.meta.pointCount === 6 && r.meta.labelCount === 8, '689 线 / 6 点 / 8 标签');
  assert(r.meta.itemCount === 703 && approx(r.meta.V, 64 * (2 - Math.SQRT2), 1e-3), 'meta 计数与体积读数一致');
  assert(approx(r.meta.ratio, TRICYLINDER_VOL_RATIO, 1e-3) && approx(r.meta.cubeRatio, TRICYLINDER_CUBE_RATIO, 1e-3), 'meta 比值读数');
  const solid = resolveTricylinder3D({ mode: 'solid' }, {});
  assert(solid.ok && solid.meta.flags.asCylinderEq === false && solid.meta.flags.asSections === true && solid.meta.flags.asBicylSquare === false, 'solid 模式去赤道大圆、保留截面');
  const cmp = resolveTricylinder3D({ mode: 'comparison' }, {});
  assert(cmp.ok && cmp.meta.flags.asSections === false && cmp.meta.flags.asBicylSquare === true, 'comparison 模式去截面、保留方盖方形对照');
  assert(solid.items.length === 559 && cmp.items.length === 463 && cmp.items.length < r.items.length, '三 mode 图元数：703 / 559 / 463');
  const nr = resolveTricylinder3D({ asRidges: false }, {});
  assert(nr.ok && nr.meta.segmentCount === 689 - 6 * TRICYLINDER_LOOP_STEPS, 'asRidges=false 去掉 6×48 条交线');
  const off = resolveTricylinder3D({ asAxis: false, asCylinderEq: false, asRidges: false, asSections: false, asBicylSquare: false, asVertices: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 0, '关闭所有结构后 0 图元');
  const axisR = resolveTricylinder3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 703, 'axis=x 正常出图、图元数不变');
  const custom = resolveTricylinder3D({ ridgeColor: '#123456', equatorColor: '#abcdef', segments: 48, slices: 2, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.ridgeColor === '#123456' && custom.meta.equatorColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.segments === 48 && custom.meta.slices === 2 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolveTricylinder3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.ridgeColor === '#111111' && arr.meta.equatorColor === '#222222'
    && arr.meta.sectionColor === '#333333' && arr.meta.bicylColor === '#444444'
    && arr.meta.axisColor === '#555555', '6 色数组生效');
  assert(!resolveTricylinder3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'tri3d_vpx' }, { id: 'tri3d_axis' }] };
  const avoid = resolveTricylinder3D({ id: 'tri3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'tri3d_vpx' || it.id === 'tri3d_axis'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveTricylinder3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const ids = new Set(r.items.map((it) => it.id));
  assert(ids.size === r.items.length, '默认图元 id 全局唯一');
  const cmdIn = { op: 'tricylinder3d', radius: 5 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveTricylinder3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'tricylinder3d', id: 'tri3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'tricylinder3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 703 && added.length === 703, '执行器落地 703 图元');
  assert(approx(rs[0].meta.V, 64 * (2 - Math.SQRT2), 1e-3) && approx(rs[0].meta.ratio, TRICYLINDER_VOL_RATIO, 1e-3), '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'tri3d_vpx' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'tricylinder3d', id: 'tri3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'tricylinder3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'tricylinder3d', radius: 30 }], apiBad);
  assert(rs4[0].ok === false && /radius/.test(rs4[0].error), '执行器对非法半径原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_TRICYLINDER_PROMPT.includes('tricylinder3d'), '提示词含命令名');
  assert(BOARD3D_TRICYLINDER_PROMPT.includes('8(2−√2)') && BOARD3D_TRICYLINDER_PROMPT.includes('三圆柱'), '提示词含体积公式与名称');
  assert(BOARD3D_TRICYLINDER_PROMPT.includes('牟合方盖推广') && BOARD3D_TRICYLINDER_PROMPT.includes('2D'), '提示词含推广来源与 2D 隔离声明');
  assert(BOARD3D_TRICYLINDER_PROMPT_OPS.length === 1 && BOARD3D_TRICYLINDER_PROMPT_OPS[0] === 'tricylinder3d', '提示词 ops 独立成组');
  assert(isTricylinder3DIntent('三圆柱公共体') && isTricylinder3DIntent('三正交圆柱体积')
    && isTricylinder3DIntent('三条两两正交圆柱的公共体') && isTricylinder3DIntent('tricylinder')
    && isTricylinder3DIntent('牟合方盖推广'), '意图词命中');
  assert(!isTricylinder3DIntent('牟合方盖') && !isTricylinder3DIntent('画一个球')
    && !isTricylinder3DIntent('画圆柱和圆锥') && !isTricylinder3DIntent('画一个正方形')
    && !isTricylinder3DIntent('用阿基米德定理推导球体积') && !isTricylinder3DIntent('画抛物线'), '意图词隔离（方盖/球/圆柱/2D/墓碑/抛物线 不误切）');
  assert(resolveBoardMode({ detect3d: true }, '画三圆柱公共体') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个球') === '2d', '后端普通球语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '三圆柱公共体') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '三圆柱公共体') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_TRICYLINDER_PROMPT') > np.lastIndexOf('BOARD3D_STEINMETZ_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'tricylinder3d'"), '命令面板登记 tricylinder3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'steinmetz3d'"), 'D94 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 107 ops')), '注册表注释随 95 条更新');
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
