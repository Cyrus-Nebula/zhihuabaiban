/**
 * 阿波罗尼斯球（apollonius3d · D86）无头回归。
 *
 * 覆盖：常量与历史契约、apolloniusGeometry（球心 C=(A−k²B)/(1−k²)、半径 r=k|AB|/|1−k²|、
 *       内外分点定比=k、球心分比=k²、球面采样残差、平移/缩放/数字字符串、脏输入原子拒绝）、
 *       resolveApollonius3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_apollonius.mjs
 */
import {
  BOARD3D_APOLLONIUS_PROMPT, BOARD3D_APOLLONIUS_PROMPT_OPS,
  isApollonius3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_APOLLONIUS_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  APOLLONIUS_K_DEFAULT, APOLLONIUS_K_MIN, APOLLONIUS_K_MAX, APOLLONIUS_K_NEAR1_EPS,
  APOLLONIUS_AB_MIN, APOLLONIUS_CHECK_EPS, APOLLONIUS_SEGMENTS_DEFAULT,
  APOLLONIUS_SEGMENTS_MIN, APOLLONIUS_SEGMENTS_MAX, APOLLONIUS_VERTEX_SIZE_DEFAULT,
  APOLLONIUS_VERTEX_SIZE_MIN, APOLLONIUS_VERTEX_SIZE_MAX, APOLLONIUS_LABEL_LIFT_DEFAULT,
  APOLLONIUS_SAMPLES_DEFAULT, APOLLONIUS_SAMPLES_MIN, APOLLONIUS_SAMPLES_MAX,
  APOLLONIUS_COLORS, num, parseApolloniusPoint, apolloniusGeometry, resolveApollonius3D,
} from '../js/board3d-apollonius.js';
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
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = (a) => Math.sqrt(dot(a, a));
const dist = (a, b) => len(sub(a, b));
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 109 && BOARD3D_ALL_CMDS[85] === 'apollonius3d', 'canonical 注册表第 86 条为 apollonius3d');
assert(BOARD3D_ALL_CMDS[84] === 'platonicdihedral3d' && BOARD3D_ALL_CMDS[83] === 'disphenoid3d', 'D85/D84 末条仍保留、仅追加');
assert(BOARD3D_APOLLONIUS_OPS.length === 1 && BOARD3D_APOLLONIUS_OPS[0] === 'apollonius3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('apollonius3d')), '新命令未并入任何历史冻结前缀');
assert(APOLLONIUS_K_DEFAULT === 2 && APOLLONIUS_K_MIN === 0.1 && APOLLONIUS_K_MAX === 10 && APOLLONIUS_K_NEAR1_EPS === 0.05, 'k 边界与默认');
assert(APOLLONIUS_AB_MIN === 1e-4 && APOLLONIUS_CHECK_EPS === 1e-7, '退化/守恒容差常量');
assert(APOLLONIUS_SEGMENTS_DEFAULT === 24 && APOLLONIUS_SEGMENTS_MIN === 8 && APOLLONIUS_SEGMENTS_MAX === 128, '分段边界与默认');
assert(APOLLONIUS_VERTEX_SIZE_DEFAULT === 0.09 && APOLLONIUS_VERTEX_SIZE_MIN === 0.01 && APOLLONIUS_VERTEX_SIZE_MAX === 1, '小球边界与默认');
assert(APOLLONIUS_LABEL_LIFT_DEFAULT === 0.15 && APOLLONIUS_SAMPLES_DEFAULT === 8 && APOLLONIUS_SAMPLES_MIN === 4 && APOLLONIUS_SAMPLES_MAX === 24, 'labelLift/采样点边界与默认');
assert(APOLLONIUS_COLORS.length === 6, '配色 6 色');

section('二、默认几何解 A=(0,0,0) B=(3,0,0) k=2');
{
  const g = apolloniusGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.A, [0, 0, 0]) && vecApprox(g.B, [3, 0, 0]), '默认 A/B');
  assert(g.k === 2 && g.k2 === 4, 'k=2 / k²=4');
  assert(vecApprox(g.C, [4, 0, 0], 1e-9), '球心 C=(A−k²B)/(1−k²)=(4,0,0)');
  assert(approx(g.radius, 2, 1e-9), '半径 r=k|AB|/|1−k²|=2');
  assert(vecApprox(g.interior, [2, 0, 0], 1e-9), '内分点 P₁=(A+kB)/(1+k)=(2,0,0)');
  assert(vecApprox(g.exterior, [6, 0, 0], 1e-9), '外分点 P₂=(A−kB)/(1−k)=(6,0,0)');
  assert(approx(g.ratioCenter, 4, 1e-12), '球心分比 |CA|/|CB|=k²=4');
  assert(approx(g.ratioInterior, 2, 1e-12) && approx(g.ratioExterior, 2, 1e-12), '内外分点定比=k=2');
  assert(approx(dist(g.interior, g.C), g.radius, 1e-9) && approx(dist(g.exterior, g.C), g.radius, 1e-9), '内外分点落在球面上');
  for (const [k, v] of Object.entries(g.checks)) assert(Math.abs(v) < 1e-7, `守恒残差 ${k}≈0`);
  assert(g.samples.length === 12 && g.samples.every((p) => approx(dist(p, g.C), g.radius, 1e-9)), '赤道 12 采样点共球');
}

section('三、多种 k 值几何解（0.1 / 0.5 / 1.5 / 3 / 5 / 10）');
for (const [k, A, B] of [
  [0.1, [0, 0, 0], [3, 0, 0]],
  [0.5, [0, 0, 0], [4, 0, 0]],
  [1.5, [2, 3, 4], [-1, 5, 2]],
  [3, [1, 2, 3], [5, 2, 3]],
  [5, [0, 0, 0], [3, 0, 0]],
  [10, [0, 0, 0], [3, 0, 0]],
]) {
  const g = apolloniusGeometry({ A, B, k });
  assert(g.ok, `k=${k} 几何解成功`);
  if (!g.ok) continue;
  assert(approx(g.ratioCenter, g.k2, 1e-9), `k=${k} 球心分比=k²=${g.k2}`);
  assert(approx(g.ratioInterior, k, 1e-9) && approx(g.ratioExterior, k, 1e-9), `k=${k} 内外分点定比=k`);
  assert(approx(dist(g.interior, g.C), g.radius, 1e-9) && approx(dist(g.exterior, g.C), g.radius, 1e-9), `k=${k} 分点共球`);
  assert(g.checks.collinearErr < 1e-9, `k=${k} 球心落在 AB 线上`);
  assert(g.samples.every((p) => approx(dist(p, A) / dist(p, B), k, 1e-9)), `k=${k} 球面采样定比恒定`);
}

section('四、平移/缩放/数字字符串不变性');
{
  const a = apolloniusGeometry({ A: [0, 0, 0], B: [3, 0, 0], k: 2 });
  const shifted = apolloniusGeometry({ A: [5, -3, 7], B: [8, -3, 7], k: 2 });
  assert(shifted.ok && vecApprox(shifted.C, add(a.C, [5, -3, 7]), 1e-9), '整体平移：球心随笔平移');
  assert(approx(shifted.radius, a.radius, 1e-9), '平移不改变半径');
  const scaled = apolloniusGeometry({ A: [0, 0, 0], B: [6, 0, 0], k: 2 });
  assert(scaled.ok && approx(scaled.radius, 2 * a.radius, 1e-9), 'AB 翻倍：半径线性翻倍');
  assert(approx(scaled.ratioCenter, a.ratioCenter, 1e-12), '缩放不改变球心分比');
  const strs = apolloniusGeometry({ A: ['0', '0', '0'], B: ['3', '0', '0'], k: '2' });
  assert(strs.ok && vecApprox(strs.C, [4, 0, 0], 1e-9), '数字字符串 A/B/k 接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseApolloniusPoint(['1', '2', '3']), [1, 2, 3]) && parseApolloniusPoint([1, 2]) === null, 'parseApolloniusPoint');
}

section('五、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { A: [1, 2] }, { B: ['x', 0, 0] }, { A: null },
  { k: 0 }, { k: 0.05 }, { k: 1 }, { k: 1.02 }, { k: 11 }, { k: 'abc' }, { k: -2 },
  { A: [0, 0, 0], B: [0, 0, 0] },
];
for (const c of geoRejects) assert(apolloniusGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { k: 1 }, { A: [1, 2] },
  { segments: 4 }, { segments: 200 }, { segments: 12.5 },
  { samples: 2 }, { samples: 100 }, { samples: 8.5 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asSphere: 'yes' }, { asAxis: 1 }, { asPoints: 'no' }, { asRatioPoints: 0 },
  { asSamples: 1 }, { asLabels: 'yes' }, { asReadouts: 0 },
  { colors: ['#fff'] }, { sphereColor: 'red' }, { ratioColor: 'nothex' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveApollonius3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveApollonius3D({}, {});
  assert(r.ok && r.items.length === 98, '默认 98 图元（3 圈×24 线 + 轴/半径 2 线 + 5 点 + 8 采样点 + 11 标签 = 72+2+5+8+11=98）');
  const types = r.items.reduce((a, it) => (a[it.type] = (a[it.type] || 0) + 1, a), {});
  assert(types.line === 74 && types.point === 13 && types.label === 11, '74 线 / 13 点 / 11 标签');
  assert(r.meta.itemCount === 98 && r.meta.segmentCount === 74 && r.meta.pointCount === 13 && r.meta.labelCount === 11, 'meta 计数一致');
  assert(r.meta.sphereCount === 3, '球面 3 大圆');
  assert(approx(r.meta.center[0], 4) && approx(r.meta.radius, 2) && approx(r.meta.ratioCenter, 4), 'meta 读数球心/半径/分比');
  const off = resolveApollonius3D({ asSphere: false, asAxis: false, asSamples: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 5, '关闭球面/轴/采样/标签/读数后剩 5 点（A/B/C/P₁/P₂）');
  const custom = resolveApollonius3D({ sphereColor: '#123456', ratioColor: '#abcdef', segments: 32, samples: 12, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.sphereColor === '#123456' && custom.meta.ratioColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.segments === 32 && custom.meta.samples === 12 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolveApollonius3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.sphereColor === '#111111' && arr.meta.ratioColor === '#222222'
    && arr.meta.axisColor === '#333333' && arr.meta.centerColor === '#444444'
    && arr.meta.sampleColor === '#555555', '6 色数组生效');
  assert(!resolveApollonius3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'apo3d_eq0' }, { id: 'apo3d_pA' }] };
  const avoid = resolveApollonius3D({ id: 'apo3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'apo3d_eq0' || it.id === 'apo3d_pA'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveApollonius3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const cmdIn = { op: 'apollonius3d', k: 3 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveApollonius3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'apollonius3d', id: 'apo3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'apollonius3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 98 && added.length === 98, '执行器落地 98 图元');
  assert(approx(rs[0].meta.center[0], 4) && approx(rs[0].meta.radius, 2), '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({ objects: [{ id: 'apo3d_eq0' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'apollonius3d', id: 'apo3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'apollonius3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'apollonius3d', k: 1 }], apiBad);
  assert(rs4[0].ok === false && /k/.test(rs4[0].error), '执行器对退化 k=1 原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_APOLLONIUS_PROMPT.includes('apollonius3d'), '提示词含命令名');
  assert(BOARD3D_APOLLONIUS_PROMPT.includes('(A−k²·B)/(1−k²)') && BOARD3D_APOLLONIUS_PROMPT.includes('k·|AB|/|1−k²|'), '提示词含球心/半径公式');
  assert(BOARD3D_APOLLONIUS_PROMPT.includes('内外分点') && BOARD3D_APOLLONIUS_PROMPT.includes('2D 的定比圆（阿波罗尼斯圆）在本分支不认识'), '提示词含分点与 2D 隔离声明');
  assert(BOARD3D_APOLLONIUS_PROMPT_OPS.length === 1 && BOARD3D_APOLLONIUS_PROMPT_OPS[0] === 'apollonius3d', '提示词 ops 独立成组');
  assert(isApollonius3DIntent('画阿波罗尼斯球') && isApollonius3DIntent('到两定点距离成定比的轨迹球') && isApollonius3DIntent('apollonius sphere'), '意图词命中');
  assert(!isApollonius3DIntent('画一个外接球') && !isApollonius3DIntent('画正方形') && !isApollonius3DIntent('两球面交线'), '意图词隔离（外接球/2D/球面交线不误切）');
  assert(resolveBoardMode({ detect3d: true }, '画阿波罗尼斯球') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '阿波罗尼斯球') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '阿波罗尼斯球') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_APOLLONIUS_PROMPT') > np.lastIndexOf('BOARD3D_PLATONICDIHEDRAL_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'apollonius3d'"), '命令面板登记 apollonius3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 109 ops')), '注册表注释随 86 条更新');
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
