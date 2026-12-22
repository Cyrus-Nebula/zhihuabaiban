/**
 * 阿基米德旋转抛物体体积定理（paraboloid3d · D92）无头回归。
 *
 * 覆盖：常量与历史契约、paraboloidGeometry（抛物线母线 r²=R²t/h、正置+倒置截面积
 *       =圆柱 πR² 逐层恒等、圆锥半径线性、V抛=½πR²h=(3/2)V锥、V抛+V逆=V柱、
 *       Simpson 积分、平移/缩放/换轴/数字字符串、脏输入原子拒绝）、
 *       resolveParaboloid3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、state 避让、api 失败、非法半径拒绝、2D/3D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_paraboloid.mjs
 */
import {
  BOARD3D_PARABOLOID_PROMPT, BOARD3D_PARABOLOID_PROMPT_OPS,
  isParaboloid3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_PARABOLOID_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  PARABOLOID_R_DEFAULT, PARABOLOID_R_MIN, PARABOLOID_R_MAX,
  PARABOLOID_H_DEFAULT, PARABOLOID_H_MIN, PARABOLOID_H_MAX, PARABOLOID_CHECK_EPS,
  PARABOLOID_SEGMENTS_DEFAULT, PARABOLOID_SEGMENTS_MIN, PARABOLOID_SEGMENTS_MAX,
  PARABOLOID_SLICES_DEFAULT, PARABOLOID_SLICES_MIN, PARABOLOID_SLICES_MAX,
  PARABOLOID_RINGS, PARABOLOID_MERIDIANS, PARABOLOID_ARC_STEPS, PARABOLOID_GENUS_LINES,
  PARABOLOID_VERTEX_SIZE_DEFAULT, PARABOLOID_VERTEX_SIZE_MIN, PARABOLOID_VERTEX_SIZE_MAX,
  PARABOLOID_LABEL_LIFT_DEFAULT, PARABOLOID_MODE_DEFAULT, PARABOLOID_MODES,
  PARABOLOID_AXES, PARABOLOID_COLORS, num, parseParaboloidCenter,
  paraboloidGeometry, resolveParaboloid3D,
} from '../js/board3d-paraboloid.js';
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
assert(BOARD3D_ALL_CMDS.length === 106 && BOARD3D_ALL_CMDS[91] === 'paraboloid3d', 'canonical 注册表第 92 条为 paraboloid3d');
assert(BOARD3D_ALL_CMDS[90] === 'archimedes3d' && BOARD3D_ALL_CMDS[89] === 'zuhengsector3d' && BOARD3D_ALL_CMDS[88] === 'zuhengwedge3d', 'D91/D90/D89 末条仍保留、仅追加');
assert(BOARD3D_PARABOLOID_OPS.length === 1 && BOARD3D_PARABOLOID_OPS[0] === 'paraboloid3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('paraboloid3d')), '新命令未并入任何历史冻结前缀');
assert(PARABOLOID_R_DEFAULT === 2 && PARABOLOID_R_MIN === 0.2 && PARABOLOID_R_MAX === 20 && PARABOLOID_CHECK_EPS === 1e-7, 'R 边界/默认与容差常量');
assert(PARABOLOID_H_DEFAULT === 2 && PARABOLOID_H_MIN === 0.2 && PARABOLOID_H_MAX === 20, 'h 边界与默认');
assert(PARABOLOID_SEGMENTS_DEFAULT === 24 && PARABOLOID_SEGMENTS_MIN === 8 && PARABOLOID_SEGMENTS_MAX === 128, '分段边界与默认');
assert(PARABOLOID_SLICES_DEFAULT === 4 && PARABOLOID_SLICES_MIN === 1 && PARABOLOID_SLICES_MAX === 12, '截面采样边界与默认');
assert(PARABOLOID_RINGS === 6 && PARABOLOID_MERIDIANS === 8 && PARABOLOID_ARC_STEPS === 16 && PARABOLOID_GENUS_LINES === 8, '线框细分常量');
assert(PARABOLOID_VERTEX_SIZE_DEFAULT === 0.09 && PARABOLOID_VERTEX_SIZE_MIN === 0.01 && PARABOLOID_VERTEX_SIZE_MAX === 1 && PARABOLOID_LABEL_LIFT_DEFAULT === 0.15, '小球/抬升边界与默认');
assert(PARABOLOID_MODE_DEFAULT === 'both' && PARABOLOID_MODES.length === 3, 'mode 默认与枚举');
assert(PARABOLOID_AXES.length === 3 && PARABOLOID_AXES.join('') === 'xyz', 'axis 三轴枚举');
assert(PARABOLOID_COLORS.length === 6 && Object.isFrozen(PARABOLOID_MODES) && Object.isFrozen(PARABOLOID_AXES) && Object.isFrozen(PARABOLOID_COLORS), '配色 6 色、枚举冻结');

section('二、默认几何解 R=2,h=2 与 3:2:6');
{
  const g = paraboloidGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.center, [0, 0, 0]) && g.R === 2 && g.h === 2 && g.axis === 'z' && g.mode === 'both', '默认 center/R/h/axis/mode');
  assert(approx(g.Vpara, 4 * Math.PI, 1e-9) && approx(g.Vcyl, 8 * Math.PI, 1e-9), 'V抛=4π、V柱=8π');
  assert(approx(g.Vinv, 4 * Math.PI, 1e-9) && approx(g.Vcone, 8 * Math.PI / 3, 1e-9), 'V逆=4π、V锥=8π/3');
  assert(approx(g.Vpara / g.Vcyl, 1 / 2, 1e-12) && approx(g.Vpara / g.Vcone, 3 / 2, 1e-12), '体积比 V抛=½V柱=(3/2)V锥');
  assert(approx(g.Vpara + g.Vinv, g.Vcyl, 1e-9), 'V抛+V逆=V柱');
  assert(approx(g.Vnumeric, g.Vpara, 1e-6), 'Simpson 数值积分≈解析抛物体体积');
  for (const [k, v] of Object.entries(g.checks)) assert(Math.abs(v) < 1e-6, `守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  assert(g.samples.length === 4, '默认 4 个采样高度');
  assert(g.samples.every((s) => approx(s.areaPar + s.areaInv, s.areaCyl, 1e-3)), '每层 S抛+S逆=S柱（采样 r4 舍入）');
  assert(g.samples.every((s) => approx(s.rPar * s.rPar * g.h, g.R * g.R * s.t, 2e-3)), '每层抛物线母线 r²·h=R²·t');
  assert(g.samples.every((s) => approx(s.rInv * s.rInv * g.h, g.R * g.R * (g.h - s.t), 2e-3)), '每层倒置抛物体 r逆²·h=R²(h−t)');
  assert(g.samples.every((s) => approx(s.rCone, g.R * s.t / g.h, 1e-3)), '每层圆锥截面半径线性 r锥=R·t/h');
  assert(vecApprox(g.shift, [2 * 3, 0, 0], 1e-9), 'z 轴对照体平移到 +3R 的 x 方向');
}

section('三、多种 R/h/slices 解析式与标度');
{
  for (const R of [0.5, 1, 2, 3, 5, 20]) {
    const g = paraboloidGeometry({ radius: R });
    assert(g.ok && approx(g.Vpara, 0.5 * Math.PI * R * R * 2, 1e-6), `R=${R} 解析式 ½πR²h`);
    assert(approx(g.Vpara + g.Vinv, g.Vcyl, 1e-6) && approx(g.Vpara / g.Vcone, 3 / 2, 1e-12), `R=${R} 体积恒等与 3:2 比值`);
  }
  for (const h of [0.5, 1, 3, 7, 20]) {
    const g = paraboloidGeometry({ height: h });
    assert(g.ok && approx(g.Vpara, 0.5 * Math.PI * 4 * h, 1e-6), `h=${h} 解析式随高度线性`);
    assert(approx(g.Vnumeric, g.Vpara, 1e-6), `h=${h} Simpson 积分一致`);
  }
  const rs = paraboloidGeometry({ radius: 4 });
  assert(approx(rs.Vpara, 4 * paraboloidGeometry({}).Vpara, 1e-6), 'R 翻倍体积 ×4（R² 标度）');
  const hs = paraboloidGeometry({ height: 4 });
  assert(approx(hs.Vpara, 2 * paraboloidGeometry({}).Vpara, 1e-6), 'h 翻倍体积 ×2（线性标度）');
  for (const slices of [1, 2, 5, 8, 12]) {
    const g = paraboloidGeometry({ slices });
    assert(g.ok && g.samples.length === slices && g.checks.compErr < 1e-6, `slices=${slices} 采样层数与截面积残差≈0`);
  }
}

section('三b、mode 三态与采样高度落在 (0,h)');
{
  for (const mode of PARABOLOID_MODES) assert(paraboloidGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  const g = paraboloidGeometry({ height: 5, slices: 5 });
  assert(g.samples.length === 5, 'slices=5 得 5 层截面');
  assert(g.samples.every((s, i) => s.t > 0 && s.t < 5 && (i === 0 || s.t > g.samples[i - 1].t)), '采样高度严格落在 (0,h) 并自下而上递增');
  assert(g.samples.every((s) => approx(s.rPar * s.rPar + s.rInv * s.rInv, g.R * g.R, 2e-3)), '每层 r抛²+r逆²=R²');
}

section('四、平移/缩放/换轴/数字字符串不变性');
{
  const a = paraboloidGeometry({});
  const shifted = paraboloidGeometry({ center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.shift, [5 + 6, -3, 7], 1e-9), '整体平移：对照体随 center 平移');
  assert(approx(shifted.Vpara, a.Vpara, 1e-9), '平移不改变体积');
  for (const axis of PARABOLOID_AXES) {
    const g = paraboloidGeometry({ axis });
    assert(g.ok && approx(g.Vpara, a.Vpara, 1e-9), `axis=${axis} 体积不变`);
  }
  const xShift = paraboloidGeometry({ axis: 'x', center: [1, 2, 3] });
  assert(xShift.ok && vecApprox(xShift.shift, [1, 2 + 6, 3], 1e-9), 'axis=x 对照体平移到 +y');
  const yShift = paraboloidGeometry({ axis: 'y', center: [1, 2, 3] });
  assert(yShift.ok && vecApprox(yShift.shift, [1, 2, 3 + 6], 1e-9), 'axis=y 对照体平移到 +z');
  const strs = paraboloidGeometry({ radius: '2', height: '2', center: ['0', '0', '0'], slices: '4', mode: 'both', axis: 'z' });
  assert(strs.ok && strs.R === 2 && strs.h === 2 && strs.slices === 4, '数字字符串 radius/height/center/slices 接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseParaboloidCenter(['1', '2', '3']), [1, 2, 3]) && parseParaboloidCenter([1, 2]) === null, 'parseParaboloidCenter');
}

section('五、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { radius: 0 }, { radius: 0.1 }, { radius: 21 }, { radius: 'abc' }, { radius: -2 },
  { height: 0 }, { height: 0.1 }, { height: 21 }, { height: 'abc' }, { height: -2 },
  { center: [1, 2] }, { center: ['x', 0, 0] }, { center: null },
  { axis: 'w' }, { axis: 3 }, { axis: null },
  { mode: 'x' }, { mode: 3 },
  { slices: 0 }, { slices: 13 }, { slices: 4.5 },
];
for (const c of geoRejects) assert(paraboloidGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { radius: 0 }, { radius: 400 }, { height: 0 }, { height: 400 }, { mode: 'x' }, { axis: 'q' },
  { segments: 4 }, { segments: 200 }, { segments: 12.5 },
  { slices: 0 }, { slices: 99 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asParaboloid: 'yes' }, { asComparison: 1 }, { asInverse: 'no' }, { asCone: 0 },
  { asSlices: 'no' }, { asAxis: 0 }, { asVertices: 'yes' }, { asLabels: 1 }, { asReadouts: 'no' },
  { colors: ['#fff'] }, { paraboloidColor: 'red' }, { cylColor: 'nothex' }, { inverseColor: 'bad' },
  { coneColor: 'bad' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveParaboloid3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveParaboloid3D({}, {});
  assert(r.ok && r.items.length === 909, '默认 909 图元');
  assert(r.meta.segmentCount === 898 && r.meta.pointCount === 3 && r.meta.labelCount === 8, '898 线 / 3 点 / 8 标签');
  assert(r.meta.itemCount === 909 && approx(r.meta.Vpara, 4 * Math.PI, 1e-3) && approx(r.meta.Vnumeric, 4 * Math.PI, 1e-3), 'meta 计数与读数一致');
  assert(r.meta.ratio === '3:2:6', 'meta 比值读数');
  const paraOnly = resolveParaboloid3D({ mode: 'paraboloid' }, {});
  assert(paraOnly.ok && paraOnly.meta.flags.asParaboloid === true && paraOnly.meta.flags.asComparison === false, 'paraboloid 模式只画抛物体');
  const cmpOnly = resolveParaboloid3D({ mode: 'comparison' }, {});
  assert(cmpOnly.ok && cmpOnly.meta.flags.asParaboloid === false && cmpOnly.meta.flags.asComparison === true, 'comparison 模式只画对照体');
  const off = resolveParaboloid3D({ asParaboloid: false, asComparison: false, asSlices: false, asAxis: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 0, '关闭所有结构后 0 图元');
  const noVerts = resolveParaboloid3D({ asVertices: false }, {});
  assert(noVerts.ok && noVerts.meta.pointCount === 0, 'asVertices=false 顶点球消失');
  const axisR = resolveParaboloid3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 909, 'axis=x 正常出图、图元数不变');
  const custom = resolveParaboloid3D({ paraboloidColor: '#123456', cylColor: '#abcdef', segments: 32, slices: 2, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.paraboloidColor === '#123456' && custom.meta.cylColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.segments === 32 && custom.meta.slices === 2 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolveParaboloid3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.paraboloidColor === '#111111' && arr.meta.cylColor === '#222222'
    && arr.meta.inverseColor === '#333333' && arr.meta.coneColor === '#444444'
    && arr.meta.sliceColor === '#555555', '6 色数组生效');
  assert(!resolveParaboloid3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'par3d_pvertex' }, { id: 'par3d_paxis' }] };
  const avoid = resolveParaboloid3D({ id: 'par3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'par3d_pvertex' || it.id === 'par3d_paxis'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveParaboloid3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const ids = new Set(r.items.map((it) => it.id));
  assert(ids.size === r.items.length, '默认图元 id 全局唯一');
  const cmdIn = { op: 'paraboloid3d', radius: 3 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveParaboloid3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'paraboloid3d', id: 'par3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'paraboloid3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 909 && added.length === 909, '执行器落地 909 图元');
  assert(approx(rs[0].meta.Vpara, 4 * Math.PI, 1e-3) && rs[0].meta.ratio === '3:2:6', '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'par3d_pvertex' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'paraboloid3d', id: 'par3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'paraboloid3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'paraboloid3d', radius: 400 }], apiBad);
  assert(rs4[0].ok === false && /radius/.test(rs4[0].error), '执行器对非法半径原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_PARABOLOID_PROMPT.includes('paraboloid3d'), '提示词含命令名');
  assert(BOARD3D_PARABOLOID_PROMPT.includes('r²=R²t/h') && BOARD3D_PARABOLOID_PROMPT.includes('3:2:6'), '提示词含母线/比值公式');
  assert(BOARD3D_PARABOLOID_PROMPT.includes('等高截面') && BOARD3D_PARABOLOID_PROMPT.includes('2D 抛物线'), '提示词含截面积恒等与 2D 隔离声明');
  assert(BOARD3D_PARABOLOID_PROMPT_OPS.length === 1 && BOARD3D_PARABOLOID_PROMPT_OPS[0] === 'paraboloid3d', '提示词 ops 独立成组');
  assert(isParaboloid3DIntent('画一个旋转抛物体体积') && isParaboloid3DIntent('抛物面体体积公式')
    && isParaboloid3DIntent('阿基米德抛物体定理') && isParaboloid3DIntent('paraboloid'), '意图词命中');
  assert(!isParaboloid3DIntent('画一条抛物线') && !isParaboloid3DIntent('用祖暅原理推导球体积')
    && !isParaboloid3DIntent('画圆锥和圆柱') && !isParaboloid3DIntent('画一个三角形')
    && !isParaboloid3DIntent('用阿基米德定理推导球体积'), '意图词隔离（2D 抛物线/祖暅球/普通旋转体/墓碑球/2D 不误切）');
  assert(resolveBoardMode({ detect3d: true }, '画一个旋转抛物体并推导体积') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一条抛物线') === '2d', '后端 2D 抛物线语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '旋转抛物体体积') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '旋转抛物体体积') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_PARABOLOID_PROMPT') > np.lastIndexOf('BOARD3D_ARCHIMEDES_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'paraboloid3d'"), '命令面板登记 paraboloid3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'archimedes3d'"), 'D91 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 106 ops')), '注册表注释随 92 条更新');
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
