/**
 * 维维亚尼曲线（viviani3d · D100）无头回归。
 *
 * 覆盖：常量与历史契约、vivianiGeometry（球面/圆柱双重归属、xy 投影圆、
 *       xz 投影抛物线 w²=R(R−a)、上下叶对称、内切点 T、窗口面积 S=2R²(π−2)
 *       与 64 段 Simpson 积分核对、换轴/平移/数字字符串、mode 三态、脏输入原子拒绝）、
 *       resolveViviani3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、state 避让、api 失败、非法 R 拒绝）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_viviani3d.mjs
 */
import {
  BOARD3D_VIVIANI_PROMPT, BOARD3D_VIVIANI_PROMPT_OPS,
  BOARD3D_VIVIANI_INTENT_RE, isViviani3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_VIVIANI_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  VIVIANI_R_DEFAULT, VIVIANI_R_MIN, VIVIANI_R_MAX, VIVIANI_CHECK_EPS,
  VIVIANI_SAMPLES_DEFAULT, VIVIANI_SAMPLES_MIN, VIVIANI_SAMPLES_MAX,
  VIVIANI_SLICES_DEFAULT, VIVIANI_SLICES_MIN, VIVIANI_SLICES_MAX,
  VIVIANI_GENS_DEFAULT, VIVIANI_GENS_MIN, VIVIANI_GENS_MAX,
  VIVIANI_LAT_LINES, VIVIANI_LON_LINES, VIVIANI_WINDOW_STEPS,
  VIVIANI_MODE_DEFAULT, VIVIANI_MODES, VIVIANI_AXES, VIVIANI_COLORS,
  VIVIANI_VERTEX_SIZE_DEFAULT, VIVIANI_VERTEX_SIZE_MIN, VIVIANI_VERTEX_SIZE_MAX, VIVIANI_LABEL_LIFT_DEFAULT,
  num, parseVivianiCenter, vivianiGeometry, resolveViviani3D,
} from '../js/board3d-viviani3d.js';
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
assert(BOARD3D_ALL_CMDS.length === 100 && BOARD3D_ALL_CMDS[99] === 'viviani3d', 'canonical 注册表第 100 条为 viviani3d');
assert(BOARD3D_ALL_CMDS[98] === 'dandelinpara3d' && BOARD3D_ALL_CMDS[97] === 'dandelinhyper3d' && BOARD3D_ALL_CMDS[96] === 'dandelin3d', 'D99/D98/D97 末条仍保留、仅追加');
assert(BOARD3D_VIVIANI_OPS.length === 1 && BOARD3D_VIVIANI_OPS[0] === 'viviani3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('viviani3d')), '新命令未并入任何历史冻结前缀');
assert(VIVIANI_R_DEFAULT === 3 && VIVIANI_R_MIN === 0.5 && VIVIANI_R_MAX === 20 && VIVIANI_CHECK_EPS === 1e-7, '球半径边界/默认与容差');
assert(VIVIANI_SAMPLES_DEFAULT === 48 && VIVIANI_SAMPLES_MIN === 12 && VIVIANI_SAMPLES_MAX === 256, '采样边界与默认');
assert(VIVIANI_SLICES_DEFAULT === 32 && VIVIANI_SLICES_MIN === 8 && VIVIANI_SLICES_MAX === 128, '折线分段边界与默认');
assert(VIVIANI_GENS_DEFAULT === 16 && VIVIANI_GENS_MIN === 6 && VIVIANI_GENS_MAX === 48, '圆柱母线边界与默认');
assert(VIVIANI_LAT_LINES === 6 && VIVIANI_LON_LINES === 8 && VIVIANI_WINDOW_STEPS === 64, '经纬网与窗口积分常量');
assert(VIVIANI_MODE_DEFAULT === 'both' && VIVIANI_MODES.length === 3 && VIVIANI_AXES.join('') === 'xyz', 'mode 默认与枚举、axis 三轴');
assert(VIVIANI_COLORS.length === 6 && Object.isFrozen(VIVIANI_MODES) && Object.isFrozen(VIVIANI_AXES) && Object.isFrozen(VIVIANI_COLORS), '配色 6 色、枚举冻结');
assert(VIVIANI_VERTEX_SIZE_DEFAULT === 0.09 && VIVIANI_VERTEX_SIZE_MIN === 0.01 && VIVIANI_VERTEX_SIZE_MAX === 1 && VIVIANI_LABEL_LIFT_DEFAULT === 0.15, '特征点大小/抬升边界与默认');

section('二、默认几何解 R=3 与维维亚尼恒等式');
{
  const g = vivianiGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.center, [0, 0, 0]) && g.axis === 'z' && g.mode === 'both', '默认 center/axis/mode');
  assert(g.R === 3 && g.r === 1.5, '默认球半径 R=3、圆柱半径 r=1.5');
  assert(approx(g.windowArea, 2 * 9 * (Math.PI - 2), 1e-9) && approx(g.windowArea, 20.548668, 1e-5), '窗口面积 S=2R²(π−2)≈20.5487');
  assert(approx(g.windowAreaNum, g.windowArea, 1e-4), '64 段 Simpson 数值积分与解析解一致');
  assert(approx(g.windowRatio, (Math.PI - 2) / (2 * Math.PI), 1e-9) && approx(g.windowRatio, 0.18169, 1e-4), '窗口占球面比例 (π−2)/(2π)≈18.17%');
  for (const [k, v] of Object.entries(g.checks)) {
    assert(Math.abs(v) < 1e-6, `守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  }
  assert(g.ptsUpper.length === 48 && g.ptsLower.length === 48, '默认 48 个采样点 × 上下两叶');
  assert(vecApprox(g.ptsUpper[0].P, [3, 0, 0], 1e-9) && vecApprox(g.ptsLower[0].P, [3, 0, 0], 1e-9), 't=0 上下叶自交于内切点 T=(R,0,0)');
  assert(approx(g.ptsUpper[24].a, 0, 1e-9) && approx(g.ptsUpper[24].b, 0, 1e-9) && approx(g.ptsUpper[24].w, 3, 1e-9), 't=π 上叶过北极 N=(0,0,R)');
  assert(approx(g.ptsLower[24].w, -3, 1e-9), 't=π 下叶过南极 S=(0,0,−R)');
  assert(g.ptsUpper.every((pt) => approx(pt.a ** 2 + pt.b ** 2, 3 * pt.a, 1e-3)), 'xy 投影恒满足圆柱底圆 a²+b²=R·a');
  assert(g.ptsUpper.every((pt) => approx(pt.w ** 2, 3 * (3 - pt.a), 1e-3)), 'xz 投影恒满足抛物线 w²=R(R−a)');
}

section('三、非默认参数、换轴/平移/数字字符串与窗口面积缩放');
{
  const g = vivianiGeometry({ R: 5, samples: 64 });
  assert(g.ok && g.r === 2.5, 'R=5 几何解成功、r=2.5');
  assert(approx(g.windowArea, 2 * 25 * (Math.PI - 2), 1e-9), '窗口面积随 R² 缩放：S=2·5²(π−2)');
  assert(g.checks.sphereErr < 1e-6 && g.checks.cylErr < 1e-6 && g.checks.projErr < 1e-6, '非默认参数双重归属与投影残差≈0');
  const a = vivianiGeometry({});
  const shifted = vivianiGeometry({ center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.center, [5, -3, 7], 1e-9), '整体平移 center 生效');
  assert(approx(shifted.windowArea, a.windowArea, 1e-9) && approx(shifted.r, a.r, 1e-9), '平移不改变几何量');
  for (const axis of VIVIANI_AXES) {
    const g2 = vivianiGeometry({ axis });
    assert(g2.ok && approx(g2.windowArea, a.windowArea, 1e-9) && approx(g2.r, a.r, 1e-9), `axis=${axis} 几何量不变`);
  }
  for (const mode of VIVIANI_MODES) assert(vivianiGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  const strs = vivianiGeometry({ R: '4', samples: '32', center: ['1', '2', '3'], mode: 'both', axis: 'x' });
  assert(strs.ok && strs.R === 4 && strs.samples === 32 && vecApprox(strs.center, [1, 2, 3], 1e-9), '数字字符串 R/samples/center 接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseVivianiCenter(['1', '2', '3']), [1, 2, 3]) && parseVivianiCenter([1, 2]) === null, 'parseVivianiCenter');
}

section('四、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { R: 0 }, { R: 0.4 }, { R: 21 }, { R: 'abc' }, { R: -3 },
  { center: [1, 2] }, { center: ['x', 0, 0] }, { center: null },
  { axis: 'w' }, { axis: 3 }, { axis: null },
  { mode: 'x' }, { mode: 3 },
  { samples: 11 }, { samples: 257 }, { samples: 12.5 },
];
for (const c of geoRejects) assert(vivianiGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { R: 0 }, { R: 400 }, { mode: 'x' }, { axis: 'q' },
  { samples: 3 }, { samples: 300 }, { slices: 4 }, { slices: 200 }, { slices: 12.5 },
  { generators: 2 }, { generators: 60 }, { generators: 12.5 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asSphere: 'yes' }, { asCylinder: 1 }, { asCurve: 'no' }, { asProjection: 0 },
  { asAxis: 1 }, { asLabels: 0 }, { asReadouts: 1 },
  { sphereColor: 'red' }, { cylColor: 'nothex' }, { curveColor: 'bad' }, { projColor: 'bad' },
  { axisColor: 'bad' }, { labelColor: 'bad' }, { colors: ['#fff'] }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveViviani3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('五、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveViviani3D({}, {});
  assert(r.ok && r.items.length === 691, '默认 691 图元');
  assert(r.meta.segmentCount === 674 && r.meta.pointCount === 5 && r.meta.labelCount === 12, '674 线 / 5 点 / 12 标签');
  assert(r.meta.itemCount === 691 && approx(r.meta.R, 3, 1e-9) && approx(r.meta.r, 1.5, 1e-9), 'meta 计数与半径读数一致');
  assert(approx(r.meta.windowArea, 20.5487, 1e-3), 'meta 窗口面积读数');
  const upper = resolveViviani3D({ mode: 'upper' }, {});
  const lower = resolveViviani3D({ mode: 'lower' }, {});
  assert(upper.ok && lower.ok && upper.meta.segmentCount === 602 && lower.meta.segmentCount === 602, 'upper/lower 单叶各 602 线（少 48 交线 + 24 投影支）');
  const noSphere = resolveViviani3D({ asSphere: false }, {});
  assert(noSphere.ok && noSphere.meta.segmentCount === 674 - VIVIANI_LAT_LINES * 32 - VIVIANI_LON_LINES * 32, 'asSphere=false 去掉球面经纬网 448 线');
  const noCyl = resolveViviani3D({ asCylinder: false }, {});
  assert(noCyl.ok && noCyl.meta.segmentCount === 674 - 16 - 2 * 32, 'asCylinder=false 去掉圆柱 80 线');
  const noCurve = resolveViviani3D({ asCurve: false }, {});
  assert(noCurve.ok && noCurve.meta.segmentCount === 674 - 96, 'asCurve=false 去掉交线 96 线');
  const noProj = resolveViviani3D({ asProjection: false }, {});
  assert(noProj.ok && noProj.meta.segmentCount === 674 - 49, 'asProjection=false 去掉投影 49 线');
  const off = resolveViviani3D({ asSphere: false, asCylinder: false, asCurve: false, asProjection: false, asAxis: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 5 && off.items.every((it) => it.type === 'point'), '关闭所有结构后仅保留 5 个特征点');
  const axisR = resolveViviani3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 691, 'axis=x 正常出图、图元数不变');
  const custom = resolveViviani3D({ sphereColor: '#123456', curveColor: '#abcdef', slices: 16, generators: 8, samples: 24, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.sphereColor === '#123456' && custom.meta.curveColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.slices === 16 && custom.meta.generators === 8 && custom.meta.samples === 24 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolveViviani3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.sphereColor === '#111111' && arr.meta.cylColor === '#222222'
    && arr.meta.curveColor === '#333333' && arr.meta.projColor === '#444444'
    && arr.meta.axisColor === '#555555' && arr.meta.labelColor === '#666666', '6 色数组生效');
  assert(!resolveViviani3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'viviani3d_axis' }, { id: 'viviani3d_T' }] };
  const avoid = resolveViviani3D({ id: 'viviani3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'viviani3d_axis' || it.id === 'viviani3d_T'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveViviani3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const ids = new Set(r.items.map((it) => it.id));
  assert(ids.size === r.items.length, '默认图元 id 全局唯一');
  const cmdIn = { op: 'viviani3d', R: 5, axis: 'x' };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveViviani3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('六、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'viviani3d', id: 'viviani3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'viviani3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 691 && added.length === 691, '执行器落地 691 图元');
  assert(approx(rs[0].meta.R, 3, 1e-9) && approx(rs[0].meta.windowArea, 20.5487, 1e-3), '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'viviani3d_T' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'viviani3d', id: 'viviani3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'viviani3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'viviani3d', R: 0 }], apiBad);
  assert(rs4[0].ok === false && /R/.test(rs4[0].error || ''), '执行器对非法 R 原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('七、协议两侧一致性');
{
  assert(BOARD3D_VIVIANI_PROMPT.includes('viviani3d'), '提示词含命令名');
  assert(BOARD3D_VIVIANI_PROMPT.includes('维维亚尼') && BOARD3D_VIVIANI_PROMPT.includes('2R²(π−2)'), '提示词含名称与窗口面积');
  assert(BOARD3D_VIVIANI_PROMPT.includes('w²=R(R−a)') && BOARD3D_VIVIANI_PROMPT.includes('2D'), '提示词含投影抛物线与 2D 隔离声明');
  assert(BOARD3D_VIVIANI_PROMPT_OPS.length === 1 && BOARD3D_VIVIANI_PROMPT_OPS[0] === 'viviani3d', '提示词 ops 独立成组');
  assert(isViviani3DIntent('维维亚尼曲线') && isViviani3DIntent('Viviani window')
    && isViviani3DIntent('球与偏心圆柱交线') && isViviani3DIntent('8 字形空间曲线')
    && isViviani3DIntent('viviani3d'), '意图词命中');
  assert(!isViviani3DIntent('画一个球') && !isViviani3DIntent('画一条抛物线')
    && !isViviani3DIntent('牟合方盖') && !isViviani3DIntent('三圆柱公共体')
    && !isViviani3DIntent('球带面积') && !isViviani3DIntent('平面截球')
    && !isViviani3DIntent('圆柱侧面展开'), '意图词隔离（2D 抛物线/普通球/牟合方盖/三圆柱/球带/截球/展开 不误切）');
  assert(resolveBoardMode({ detect3d: true }, '画球与偏心圆柱的维维亚尼曲线') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个球') === '2d', '后端普通球语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '维维亚尼曲线') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '维维亚尼曲线') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('八、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_VIVIANI_PROMPT') > np.lastIndexOf('BOARD3D_DANDELINPARA_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'viviani3d'"), '命令面板登记 viviani3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'dandelinpara3d'"), 'D99 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 100 ops')), '注册表注释随 100 条更新');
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
