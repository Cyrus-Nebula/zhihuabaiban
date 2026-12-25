/**
 * 祖暅原理·球缺/球台体积推导（zuhengzone3d · D88）无头回归。
 *
 * 覆盖：常量与历史契约、zuhengzoneGeometry（球带截面积 π(R²−z²) 与圆柱挖圆锥台环形截面积
 *       πR²−πz² 逐层恒等、勾股 r²+z²=R²、圆锥台半径 r=z、V柱−V锥台=V解析、
 *       Simpson 积分、V球带=Vcap(z₁)−Vcap(z₂)、球缺公式、平移/缩放/数字字符串、脏输入原子拒绝）、
 *       resolveZuhengzone3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、state 避让、api 失败、退化拒绝、2D/3D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_zuhengzone.mjs
 */
import {
  BOARD3D_ZUHENGZONE_PROMPT, BOARD3D_ZUHENGZONE_PROMPT_OPS,
  isZuhengzone3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_ZUHENGZONE_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  ZUHENGZONE_R_DEFAULT, ZUHENGZONE_R_MIN, ZUHENGZONE_R_MAX, ZUHENGZONE_Z1_DEFAULT,
  ZUHENGZONE_CHECK_EPS, ZUHENGZONE_SEGMENTS_DEFAULT, ZUHENGZONE_SEGMENTS_MIN, ZUHENGZONE_SEGMENTS_MAX,
  ZUHENGZONE_SLICES_DEFAULT, ZUHENGZONE_SLICES_MIN, ZUHENGZONE_SLICES_MAX,
  ZUHENGZONE_LATITUDES, ZUHENGZONE_MERIDIANS, ZUHENGZONE_ARC_STEPS, ZUHENGZONE_GENUS_LINES,
  ZUHENGZONE_BOUNDARY_POINTS, ZUHENGZONE_VERTEX_SIZE_DEFAULT, ZUHENGZONE_VERTEX_SIZE_MIN,
  ZUHENGZONE_VERTEX_SIZE_MAX, ZUHENGZONE_LABEL_LIFT_DEFAULT, ZUHENGZONE_MODE_DEFAULT,
  ZUHENGZONE_MODES, ZUHENGZONE_COLORS, num, parseZuhengzoneCenter,
  zuhengzoneGeometry, resolveZuhengzone3D,
} from '../js/board3d-zuhengzone.js';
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
assert(BOARD3D_ALL_CMDS.length === 117 && BOARD3D_ALL_CMDS[87] === 'zuhengzone3d', 'canonical 注册表第 88 条为 zuhengzone3d');
assert(BOARD3D_ALL_CMDS[86] === 'zunheng3d' && BOARD3D_ALL_CMDS[85] === 'apollonius3d', 'D87/D86 末条仍保留、仅追加');
assert(BOARD3D_ZUHENGZONE_OPS.length === 1 && BOARD3D_ZUHENGZONE_OPS[0] === 'zuhengzone3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('zuhengzone3d')), '新命令未并入任何历史冻结前缀');
assert(ZUHENGZONE_R_DEFAULT === 2 && ZUHENGZONE_R_MIN === 0.2 && ZUHENGZONE_R_MAX === 20 && ZUHENGZONE_CHECK_EPS === 1e-7, 'R 边界/默认与容差常量');
assert(ZUHENGZONE_Z1_DEFAULT === 0 && ZUHENGZONE_SEGMENTS_DEFAULT === 24 && ZUHENGZONE_SEGMENTS_MIN === 8 && ZUHENGZONE_SEGMENTS_MAX === 128, 'z1 默认与分段边界');
assert(ZUHENGZONE_SLICES_DEFAULT === 4 && ZUHENGZONE_SLICES_MIN === 1 && ZUHENGZONE_SLICES_MAX === 12, '截面采样边界与默认');
assert(ZUHENGZONE_LATITUDES === 3 && ZUHENGZONE_MERIDIANS === 8 && ZUHENGZONE_ARC_STEPS === 12 && ZUHENGZONE_GENUS_LINES === 8 && ZUHENGZONE_BOUNDARY_POINTS === 4, '线框细分常量');
assert(ZUHENGZONE_VERTEX_SIZE_DEFAULT === 0.09 && ZUHENGZONE_VERTEX_SIZE_MIN === 0.01 && ZUHENGZONE_VERTEX_SIZE_MAX === 1 && ZUHENGZONE_LABEL_LIFT_DEFAULT === 0.15, '小球/抬升边界与默认');
assert(ZUHENGZONE_MODE_DEFAULT === 'both' && ZUHENGZONE_MODES.length === 3, 'mode 默认与枚举');
assert(ZUHENGZONE_COLORS.length === 6, '配色 6 色');

section('二、默认几何解 R=2 上半球带 z∈[0,2]');
{
  const g = zuhengzoneGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.center, [0, 0, 0]) && g.R === 2 && g.z1 === 0 && g.z2 === 2 && g.H === 2 && g.mode === 'both', '默认 center/R/z1/z2/H/mode');
  assert(approx(g.Vcyl, Math.PI * 8, 1e-9) && approx(g.Vfrustum, Math.PI * 8 / 3, 1e-9), 'V柱=πR²H=8π、V锥台=πz₂³/3=8π/3');
  assert(approx(g.Vzone, 16 * Math.PI / 3, 1e-9), 'V球带=16π/3（与半球同值）');
  assert(approx(g.Vnumeric, g.Vzone, 1e-6), 'Simpson 数值积分≈解析球带体积');
  assert(approx(g.VcapLow, 16 * Math.PI / 3, 1e-9) && g.VcapHigh === 0, '球缺差上界 Vcap(0)=16π/3、Vcap(R)=0');
  for (const [k, v] of Object.entries(g.checks)) assert(Math.abs(v) < 1e-6, `守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  assert(g.samples.length === 4 && g.samples.every((s) => approx(s.areaS, s.areaRing, 1e-6)), '默认 4 个采样高度逐层截面积恒等');
  assert(g.samples.every((s) => approx(s.rS * s.rS + s.z * s.z, 4, 5e-4)), '每个采样高度勾股 r²+z²=R²（r4 舍入容差）');
  assert(g.samples.every((s) => approx(s.rInner, s.z, 1e-6)), '每个采样高度圆锥台截面半径=z');
  assert(approx(g.shift[0], 2 * 2.6, 1e-9) && g.shift[1] === 0 && g.shift[2] === 0, '对照体平移到 +2.6R 处');
}

section('三、球缺/球台解析式与多种 R');
{
  const cap = zuhengzoneGeometry({ radius: 2, z1: 1 });
  assert(cap.ok && approx(cap.Vzone, Math.PI * 1 * 1 * 5 / 3, 1e-9), 'R=2,z1=1 球缺 h=1：V=πh²(3R−h)/3=5π/3');
  const zone = zuhengzoneGeometry({ radius: 2, z1: 0, z2: 1 });
  assert(zone.ok && approx(zone.Vzone, Math.PI * (4 - 1 / 3), 1e-9), 'R=2,z∈[0,1] 球台：V=π(4−1/3)');
  for (const [R, z1, z2, slices] of [[0.5, 0, 0.5, 1], [1, 0, 1, 2], [3, 1, 3, 6], [5, 0, 2.5, 12], [2, 0.5, 1.5, 7]]) {
    const g = zuhengzoneGeometry({ radius: R, z1, z2, slices });
    assert(g.ok, `R=${R} z=[${z1},${z2}] slices=${slices} 几何解成功`);
    if (!g.ok) continue;
    assert(approx(g.Vzone, Math.PI * (R * R * (z2 - z1) - (z2 ** 3 - z1 ** 3) / 3), 1e-6), `R=${R} 球带解析式`);
    assert(approx(g.Vzone, g.VcapLow - g.VcapHigh, 1e-6), `R=${R} 球带=球缺差`);
    assert(g.samples.length === slices && g.checks.sliceErr < 1e-6 && g.checks.integErr < 1e-6, `R=${R} 采样层数与截面/积分残差≈0`);
  }
}

section('三b、mode 三态与采样高度落在 [z1,z2]');
{
  for (const mode of ZUHENGZONE_MODES) {
    assert(zuhengzoneGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  }
  const g = zuhengzoneGeometry({ radius: 4, z1: 1, z2: 3, slices: 5 });
  assert(g.ok && g.samples.length === 5, 'slices=5 得 5 层截面');
  assert(g.samples.every((s, i) => s.z > 1 && s.z < 3 && (i === 0 || s.z > g.samples[i - 1].z)), '采样高度严格落在球带内并自下而上递增');
  assert(g.samples.every((s) => approx(s.areaS, s.areaRing, 1e-6)), '每层球带截面积=环形截面积');
}

section('四、平移/缩放/数字字符串不变性');
{
  const a = zuhengzoneGeometry({ radius: 2 });
  const shifted = zuhengzoneGeometry({ radius: 2, center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.shift, [5 + 2 * 2.6, -3, 7], 1e-9), '整体平移：对照体随 center 平移');
  assert(approx(shifted.Vzone, a.Vzone, 1e-9), '平移不改变体积');
  const scaled = zuhengzoneGeometry({ radius: 4, z1: 0, z2: 4 });
  assert(scaled.ok && approx(scaled.Vzone, 8 * a.Vzone, 1e-9), 'R 与 z 同比例翻倍：体积×8（R³ 标度）');
  const strs = zuhengzoneGeometry({ radius: '2', center: ['0', '0', '0'], z1: '0', z2: '2', slices: '4', mode: 'both' });
  assert(strs.ok && strs.R === 2 && strs.slices === 4 && strs.z1 === 0 && strs.z2 === 2, '数字字符串 radius/center/z1/z2/slices 接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseZuhengzoneCenter(['1', '2', '3']), [1, 2, 3]) && parseZuhengzoneCenter([1, 2]) === null, 'parseZuhengzoneCenter');
}

section('五、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { radius: 0 }, { radius: 0.1 }, { radius: 21 }, { radius: 'abc' }, { radius: -2 },
  { center: [1, 2] }, { center: ['x', 0, 0] }, { center: null },
  { z1: -0.1 }, { z1: 2 }, { z1: 3 }, { z1: 'abc' },
  { z2: 0 }, { z2: 1.9, z1: 2 }, { z2: 3 }, { z2: 'abc' },
  { mode: 'x' }, { mode: 3 },
  { slices: 0 }, { slices: 13 }, { slices: 4.5 },
];
for (const c of geoRejects) assert(zuhengzoneGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { radius: 0 }, { mode: 'x' }, { z1: 3 }, { z2: 5 },
  { segments: 4 }, { segments: 200 }, { segments: 12.5 },
  { slices: 0 }, { slices: 99 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asZone: 'yes' }, { asComparison: 1 }, { asSlices: 'no' }, { asAxis: 0 },
  { asVertices: 'yes' }, { asLabels: 1 }, { asReadouts: 'no' },
  { colors: ['#fff'] }, { zoneColor: 'red' }, { cylColor: 'nothex' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveZuhengzone3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveZuhengzone3D({}, {});
  assert(r.ok && r.items.length === 589, '默认 589 图元');
  const types = r.items.reduce((a, it) => (a[it.type] = (a[it.type] || 0) + 1, a), {});
  assert(types.line === 570 && types.point === 9 && types.label === 10, '570 线 / 9 点 / 10 标签');
  assert(r.meta.itemCount === 589 && r.meta.segmentCount === 570 && r.meta.pointCount === 9 && r.meta.labelCount === 10, 'meta 计数一致');
  assert(approx(r.meta.Vzone, 16 * Math.PI / 3, 1e-3) && approx(r.meta.Vnumeric, 16 * Math.PI / 3, 1e-3), 'meta 读数 V球带/V数值积分');
  const zoneOnly = resolveZuhengzone3D({ mode: 'zone' }, {});
  assert(zoneOnly.ok && zoneOnly.meta.flags.asZone === true && zoneOnly.meta.flags.asComparison === false, 'zone 模式只开球带');
  const cmpOnly = resolveZuhengzone3D({ mode: 'comparison' }, {});
  assert(cmpOnly.ok && cmpOnly.meta.flags.asZone === false && cmpOnly.meta.flags.asComparison === true, 'comparison 模式只开对照体');
  const off = resolveZuhengzone3D({ asZone: false, asComparison: false, asSlices: false, asAxis: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 0, '关闭所有结构后 0 图元（顶点球随所属结构开关）');
  const noVerts = resolveZuhengzone3D({ asVertices: false }, {});
  assert(noVerts.ok && noVerts.meta.pointCount === 0, 'asVertices=false 顶点球消失');
  const custom = resolveZuhengzone3D({ zoneColor: '#123456', cylColor: '#abcdef', segments: 32, slices: 2, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.zoneColor === '#123456' && custom.meta.cylColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.segments === 32 && custom.meta.slices === 2 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolveZuhengzone3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.zoneColor === '#111111' && arr.meta.cylColor === '#222222'
    && arr.meta.coneColor === '#333333' && arr.meta.sliceColor === '#444444'
    && arr.meta.axisColor === '#555555', '6 色数组生效');
  assert(!resolveZuhengzone3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'zzon3d_zbot0' }, { id: 'zzon3d_ccv' }] };
  const avoid = resolveZuhengzone3D({ id: 'zzon3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'zzon3d_zbot0' || it.id === 'zzon3d_ccv'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveZuhengzone3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const cmdIn = { op: 'zuhengzone3d', radius: 3, z1: 0.5 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveZuhengzone3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'zuhengzone3d', id: 'zzon3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'zuhengzone3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 589 && added.length === 589, '执行器落地 589 图元');
  assert(approx(rs[0].meta.Vzone, 16 * Math.PI / 3, 1e-3), '执行器 meta 读数');
  const apiDup = { add: () => { return true; }, getState: () => ({ objects: [{ id: 'zzon3d_zbot0' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'zuhengzone3d', id: 'zzon3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'zuhengzone3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'zuhengzone3d', z1: 3 }], apiBad);
  assert(rs4[0].ok === false && /z1/.test(rs4[0].error), '执行器对非法 z1 原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_ZUHENGZONE_PROMPT.includes('zuhengzone3d'), '提示词含命令名');
  assert(BOARD3D_ZUHENGZONE_PROMPT.includes('π(R²−z²)') && BOARD3D_ZUHENGZONE_PROMPT.includes('π(z₂³−z₁³)/3'), '提示词含截面/体积公式');
  assert(BOARD3D_ZUHENGZONE_PROMPT.includes('等高截面') && BOARD3D_ZUHENGZONE_PROMPT.includes('2D 的圆面积'), '提示词含截面积恒等与 2D 隔离声明');
  assert(BOARD3D_ZUHENGZONE_PROMPT_OPS.length === 1 && BOARD3D_ZUHENGZONE_PROMPT_OPS[0] === 'zuhengzone3d', '提示词 ops 独立成组');
  assert(isZuhengzone3DIntent('用祖暅原理推导球缺体积') && isZuhengzone3DIntent('球台体积推导') && isZuhengzone3DIntent('圆柱挖圆锥台') && isZuhengzone3DIntent('zuhengzone'), '意图词命中');
  assert(!isZuhengzone3DIntent('用祖暅原理推导球体积') && !isZuhengzone3DIntent('画一个球冠') && !isZuhengzone3DIntent('画圆') && !isZuhengzone3DIntent('画一个球'), '意图词隔离（整球推导/普通球冠/2D圆/普通球不误切）');
  assert(resolveBoardMode({ detect3d: true }, '用祖暅原理推导球台体积') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '球缺体积推导') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '球台体积推导') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_ZUHENGZONE_PROMPT') > np.lastIndexOf('BOARD3D_ZUHENG_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'zuhengzone3d'"), '命令面板登记 zuhengzone3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 117 ops')), '注册表注释随 88 条更新');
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
