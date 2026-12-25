/**
 * 阿基米德球体积定理·墓碑 2:3:1（archimedes3d · D91）无头回归。
 *
 * 覆盖：常量与历史契约、archimedesGeometry（球截面 π(R²−w²)+双锥截面 πw²=圆柱 πR²
 *       逐层恒等、勾股、锥半径线性、V球+V双锥=V柱、V球:V柱:V锥=2:3:1、Simpson 积分、
 *       平移/缩放/换轴/数字字符串、脏输入原子拒绝）、
 *       resolveArchimedes3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、state 避让、api 失败、非法半径拒绝、2D/3D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_archimedes.mjs
 */
import {
  BOARD3D_ARCHIMEDES_PROMPT, BOARD3D_ARCHIMEDES_PROMPT_OPS,
  isArchimedes3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_ARCHIMEDES_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  ARCHIMEDES_R_DEFAULT, ARCHIMEDES_R_MIN, ARCHIMEDES_R_MAX, ARCHIMEDES_CHECK_EPS,
  ARCHIMEDES_SEGMENTS_DEFAULT, ARCHIMEDES_SEGMENTS_MIN, ARCHIMEDES_SEGMENTS_MAX,
  ARCHIMEDES_SLICES_DEFAULT, ARCHIMEDES_SLICES_MIN, ARCHIMEDES_SLICES_MAX,
  ARCHIMEDES_LATITUDES, ARCHIMEDES_MERIDIANS, ARCHIMEDES_ARC_STEPS, ARCHIMEDES_GENUS_LINES,
  ARCHIMEDES_VERTEX_SIZE_DEFAULT, ARCHIMEDES_VERTEX_SIZE_MIN, ARCHIMEDES_VERTEX_SIZE_MAX,
  ARCHIMEDES_LABEL_LIFT_DEFAULT, ARCHIMEDES_MODE_DEFAULT, ARCHIMEDES_MODES,
  ARCHIMEDES_AXES, ARCHIMEDES_COLORS, num, parseArchimedesCenter,
  archimedesGeometry, resolveArchimedes3D,
} from '../js/board3d-archimedes.js';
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
assert(BOARD3D_ALL_CMDS.length === 117 && BOARD3D_ALL_CMDS[90] === 'archimedes3d', 'canonical 注册表第 91 条为 archimedes3d');
assert(BOARD3D_ALL_CMDS[89] === 'zuhengsector3d' && BOARD3D_ALL_CMDS[88] === 'zuhengwedge3d' && BOARD3D_ALL_CMDS[87] === 'zuhengzone3d', 'D90/D89/D88 末条仍保留、仅追加');
assert(BOARD3D_ARCHIMEDES_OPS.length === 1 && BOARD3D_ARCHIMEDES_OPS[0] === 'archimedes3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('archimedes3d')), '新命令未并入任何历史冻结前缀');
assert(ARCHIMEDES_R_DEFAULT === 2 && ARCHIMEDES_R_MIN === 0.2 && ARCHIMEDES_R_MAX === 20 && ARCHIMEDES_CHECK_EPS === 1e-7, 'R 边界/默认与容差常量');
assert(ARCHIMEDES_SEGMENTS_DEFAULT === 24 && ARCHIMEDES_SEGMENTS_MIN === 8 && ARCHIMEDES_SEGMENTS_MAX === 128, '分段边界与默认');
assert(ARCHIMEDES_SLICES_DEFAULT === 4 && ARCHIMEDES_SLICES_MIN === 1 && ARCHIMEDES_SLICES_MAX === 12, '截面采样边界与默认');
assert(ARCHIMEDES_LATITUDES === 5 && ARCHIMEDES_MERIDIANS === 8 && ARCHIMEDES_ARC_STEPS === 16 && ARCHIMEDES_GENUS_LINES === 8, '线框细分常量');
assert(ARCHIMEDES_VERTEX_SIZE_DEFAULT === 0.09 && ARCHIMEDES_VERTEX_SIZE_MIN === 0.01 && ARCHIMEDES_VERTEX_SIZE_MAX === 1 && ARCHIMEDES_LABEL_LIFT_DEFAULT === 0.15, '小球/抬升边界与默认');
assert(ARCHIMEDES_MODE_DEFAULT === 'both' && ARCHIMEDES_MODES.length === 3, 'mode 默认与枚举');
assert(ARCHIMEDES_AXES.length === 3 && ARCHIMEDES_AXES.join('') === 'xyz', 'axis 三轴枚举');
assert(ARCHIMEDES_COLORS.length === 6 && Object.isFrozen(ARCHIMEDES_MODES) && Object.isFrozen(ARCHIMEDES_AXES) && Object.isFrozen(ARCHIMEDES_COLORS), '配色 6 色、枚举冻结');

section('二、默认几何解 R=2 与墓碑 2:3:1');
{
  const g = archimedesGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.center, [0, 0, 0]) && g.R === 2 && g.axis === 'z' && g.mode === 'both', '默认 center/R/axis/mode');
  assert(approx(g.Vsphere, 32 * Math.PI / 3, 1e-9) && approx(g.Vcyl, 16 * Math.PI, 1e-9) && approx(g.Vcone, 16 * Math.PI / 3, 1e-9), 'V球=32π/3、V柱=16π、V双锥=16π/3');
  assert(approx(g.Vsphere / g.Vcyl, 2 / 3, 1e-12) && approx(g.Vcone / g.Vcyl, 1 / 3, 1e-12), '体积比 2:3:1');
  assert(approx(g.Vsphere + g.Vcone, g.Vcyl, 1e-9), 'V球+V双锥=V柱');
  assert(approx(g.Vnumeric, g.Vsphere, 1e-6), 'Simpson 数值积分≈解析球体积');
  for (const [k, v] of Object.entries(g.checks)) assert(Math.abs(v) < 1e-6, `守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  assert(g.samples.length === 4, '默认 4 个采样高度');
  assert(g.samples.every((s) => approx(s.areaSph + s.areaCone, s.areaCyl, 1e-6)), '每层 S球+S锥=S柱');
  assert(g.samples.every((s) => approx(s.rSph * s.rSph + s.w * s.w, g.R * g.R, 1e-3)), '每层球截面勾股 r球²+w²=R²（采样 r4 舍入）');
  assert(g.samples.every((s) => approx(s.rCone, Math.abs(s.w), 1e-9)), '每层双锥截面半径线性 r锥=|w|');
  assert(vecApprox(g.shift, [2 * 2.6, 0, 0], 1e-9), 'z 轴对照体平移到 +2.6R 的 x 方向');
}

section('三、多种 R / slices 解析式与标度');
{
  for (const R of [0.5, 1, 2, 3, 5, 20]) {
    const g = archimedesGeometry({ radius: R });
    assert(g.ok && approx(g.Vsphere, (4 / 3) * Math.PI * R ** 3, 1e-6), `R=${R} 解析式 ⁴⁄₃πR³`);
    assert(approx(g.Vsphere + g.Vcone, g.Vcyl, 1e-6) && approx(g.Vsphere / g.Vcyl, 2 / 3, 1e-12), `R=${R} 体积恒等与比值`);
  }
  const scaled = archimedesGeometry({ radius: 4 });
  assert(approx(scaled.Vsphere, 8 * archimedesGeometry({}).Vsphere, 1e-6), 'R 翻倍体积 ×8（R³ 标度）');
  for (const slices of [1, 2, 5, 8, 12]) {
    const g = archimedesGeometry({ slices });
    assert(g.ok && g.samples.length === slices && g.checks.sliceErr < 1e-6, `slices=${slices} 采样层数与截面残差≈0`);
  }
}

section('三b、mode 三态与采样高度落在 (−R,R)');
{
  for (const mode of ARCHIMEDES_MODES) assert(archimedesGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  const g = archimedesGeometry({ radius: 4, slices: 5 });
  assert(g.samples.length === 5, 'slices=5 得 5 层截面');
  assert(g.samples.every((s, i) => s.w > -4 && s.w < 4 && (i === 0 || s.w > g.samples[i - 1].w)), '采样高度严格落在 (−R,R) 并自下而上递增');
  assert(g.samples.some((s) => s.w < 0) && g.samples.some((s) => s.w > 0), '采样覆盖球心两侧');
}

section('四、平移/缩放/换轴/数字字符串不变性');
{
  const a = archimedesGeometry({});
  const shifted = archimedesGeometry({ center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.shift, [5 + 2 * 2.6, -3, 7], 1e-9), '整体平移：对照体随 center 平移');
  assert(approx(shifted.Vsphere, a.Vsphere, 1e-9), '平移不改变体积');
  for (const axis of ARCHIMEDES_AXES) {
    const g = archimedesGeometry({ axis });
    assert(g.ok && approx(g.Vsphere, a.Vsphere, 1e-9), `axis=${axis} 体积不变`);
  }
  const xShift = archimedesGeometry({ axis: 'x', center: [1, 2, 3] });
  assert(xShift.ok && vecApprox(xShift.shift, [1, 2 + 2 * 2.6, 3], 1e-9), 'axis=x 对照体平移到 +y');
  const yShift = archimedesGeometry({ axis: 'y', center: [1, 2, 3] });
  assert(yShift.ok && vecApprox(yShift.shift, [1, 2, 3 + 2 * 2.6], 1e-9), 'axis=y 对照体平移到 +z');
  const strs = archimedesGeometry({ radius: '2', center: ['0', '0', '0'], slices: '4', mode: 'both', axis: 'z' });
  assert(strs.ok && strs.R === 2 && strs.slices === 4, '数字字符串 radius/center/slices 接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseArchimedesCenter(['1', '2', '3']), [1, 2, 3]) && parseArchimedesCenter([1, 2]) === null, 'parseArchimedesCenter');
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
for (const c of geoRejects) assert(archimedesGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { radius: 0 }, { mode: 'x' }, { radius: 400 }, { axis: 'q' },
  { segments: 4 }, { segments: 200 }, { segments: 12.5 },
  { slices: 0 }, { slices: 99 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asSphere: 'yes' }, { asComparison: 1 }, { asSlices: 'no' }, { asAxis: 0 },
  { asVertices: 'yes' }, { asLabels: 1 }, { asReadouts: 'no' },
  { colors: ['#fff'] }, { sphereColor: 'red' }, { cylColor: 'nothex' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveArchimedes3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveArchimedes3D({}, {});
  assert(r.ok && r.items.length === 813, '默认 813 图元');
  assert(r.meta.segmentCount === 802 && r.meta.pointCount === 3 && r.meta.labelCount === 8, '802 线 / 3 点 / 8 标签');
  assert(r.meta.itemCount === 813 && approx(r.meta.Vsphere, 32 * Math.PI / 3, 1e-3) && approx(r.meta.Vnumeric, 32 * Math.PI / 3, 1e-3), 'meta 计数与读数一致');
  const sphereOnly = resolveArchimedes3D({ mode: 'sphere' }, {});
  assert(sphereOnly.ok && sphereOnly.meta.flags.asSphere === true && sphereOnly.meta.flags.asComparison === false, 'sphere 模式只画球');
  const cmpOnly = resolveArchimedes3D({ mode: 'comparison' }, {});
  assert(cmpOnly.ok && cmpOnly.meta.flags.asSphere === false && cmpOnly.meta.flags.asComparison === true, 'comparison 模式只画对照体');
  const off = resolveArchimedes3D({ asSphere: false, asComparison: false, asSlices: false, asAxis: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 0, '关闭所有结构后 0 图元');
  const noVerts = resolveArchimedes3D({ asVertices: false }, {});
  assert(noVerts.ok && noVerts.meta.pointCount === 0, 'asVertices=false 顶点球消失');
  const axisR = resolveArchimedes3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 813, 'axis=x 正常出图、图元数不变');
  const custom = resolveArchimedes3D({ sphereColor: '#123456', cylColor: '#abcdef', segments: 32, slices: 2, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.sphereColor === '#123456' && custom.meta.cylColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.segments === 32 && custom.meta.slices === 2 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolveArchimedes3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.sphereColor === '#111111' && arr.meta.cylColor === '#222222'
    && arr.meta.coneColor === '#333333' && arr.meta.sliceColor === '#444444'
    && arr.meta.axisColor === '#555555', '6 色数组生效');
  assert(!resolveArchimedes3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'arch3d_stop' }, { id: 'arch3d_saxis' }] };
  const avoid = resolveArchimedes3D({ id: 'arch3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'arch3d_stop' || it.id === 'arch3d_saxis'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveArchimedes3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const cmdIn = { op: 'archimedes3d', radius: 3 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveArchimedes3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'archimedes3d', id: 'arch3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'archimedes3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 813 && added.length === 813, '执行器落地 813 图元');
  assert(approx(rs[0].meta.Vsphere, 32 * Math.PI / 3, 1e-3) && rs[0].meta.ratio === '2:3:1', '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'arch3d_stop' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'archimedes3d', id: 'arch3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'archimedes3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'archimedes3d', radius: 400 }], apiBad);
  assert(rs4[0].ok === false && /radius/.test(rs4[0].error), '执行器对非法半径原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_ARCHIMEDES_PROMPT.includes('archimedes3d'), '提示词含命令名');
  assert(BOARD3D_ARCHIMEDES_PROMPT.includes('π(R²−w²)') && BOARD3D_ARCHIMEDES_PROMPT.includes('2:3:1'), '提示词含截面/比值公式');
  assert(BOARD3D_ARCHIMEDES_PROMPT.includes('等高截面') && BOARD3D_ARCHIMEDES_PROMPT.includes('2D 圆面积'), '提示词含截面积恒等与 2D 隔离声明');
  assert(BOARD3D_ARCHIMEDES_PROMPT_OPS.length === 1 && BOARD3D_ARCHIMEDES_PROMPT_OPS[0] === 'archimedes3d', '提示词 ops 独立成组');
  assert(isArchimedes3DIntent('用阿基米德定理推导球体积') && isArchimedes3DIntent('墓碑定理 2:3:1') && isArchimedes3DIntent('球内切圆柱体积比') && isArchimedes3DIntent('archimedes'), '意图词命中');
  assert(!isArchimedes3DIntent('画一个球') && !isArchimedes3DIntent('用祖暅原理推导球体积')
    && !isArchimedes3DIntent('画圆柱和圆锥') && !isArchimedes3DIntent('画一个三角形'), '意图词隔离（普通球/祖暅球/普通旋转体/2D 不误切）');
  assert(resolveBoardMode({ detect3d: true }, '用阿基米德定理推导球体积') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '阿基米德球体积') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '阿基米德球体积') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_ARCHIMEDES_PROMPT') > np.lastIndexOf('BOARD3D_ZUHENGSECTOR_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'archimedes3d'"), '命令面板登记 archimedes3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'zuhengsector3d'"), 'D90 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 117 ops')), '注册表注释随 91 条更新');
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
