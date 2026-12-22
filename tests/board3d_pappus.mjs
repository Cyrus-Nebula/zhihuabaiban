/**
 * 帕普斯质心旋转体体积定理（pappus3d · D93）无头回归。
 *
 * 覆盖：常量与历史契约、pappusGeometry（形心路程 2πR、面积 πr²、周长 2πr、
 *       V=A·Lc=2π²Rr²、S=s·Lc=4π²Rr、V/S=r/2、体积与表面积 Simpson 积分、
 *       切片截面积、平移/缩放/换轴/数字字符串、脏输入原子拒绝）、
 *       resolvePappus3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、state 避让、api 失败、非法 R 拒绝、2D/3D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_pappus.mjs
 */
import {
  BOARD3D_PAPPUS_PROMPT, BOARD3D_PAPPUS_PROMPT_OPS,
  isPappus3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_PAPPUS_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  PAPPUS_R_DEFAULT, PAPPUS_R_MIN, PAPPUS_R_MAX,
  PAPPUS_RADIUS_DEFAULT, PAPPUS_RADIUS_MIN, PAPPUS_RADIUS_MAX, PAPPUS_R_GAP,
  PAPPUS_CHECK_EPS, PAPPUS_SEGMENTS_DEFAULT, PAPPUS_SEGMENTS_MIN, PAPPUS_SEGMENTS_MAX,
  PAPPUS_SLICES_DEFAULT, PAPPUS_SLICES_MIN, PAPPUS_SLICES_MAX,
  PAPPUS_MERIDIANS, PAPPUS_PARALLELS, PAPPUS_GENUS_STEPS,
  PAPPUS_VERTEX_SIZE_DEFAULT, PAPPUS_VERTEX_SIZE_MIN, PAPPUS_VERTEX_SIZE_MAX,
  PAPPUS_LABEL_LIFT_DEFAULT, PAPPUS_MODE_DEFAULT, PAPPUS_MODES,
  PAPPUS_AXES, PAPPUS_COLORS, num, parsePappusCenter,
  pappusGeometry, resolvePappus3D,
} from '../js/board3d-pappus.js';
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
assert(BOARD3D_ALL_CMDS.length === 106 && BOARD3D_ALL_CMDS[92] === 'pappus3d', 'canonical 注册表第 93 条为 pappus3d');
assert(BOARD3D_ALL_CMDS[91] === 'paraboloid3d' && BOARD3D_ALL_CMDS[90] === 'archimedes3d' && BOARD3D_ALL_CMDS[89] === 'zuhengsector3d', 'D92/D91/D90 末条仍保留、仅追加');
assert(BOARD3D_PAPPUS_OPS.length === 1 && BOARD3D_PAPPUS_OPS[0] === 'pappus3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('pappus3d')), '新命令未并入任何历史冻结前缀');
assert(PAPPUS_R_DEFAULT === 3 && PAPPUS_R_MIN === 0.2 && PAPPUS_R_MAX === 30 && PAPPUS_R_GAP === 1.05 && PAPPUS_CHECK_EPS === 1e-7, 'R 边界/默认与不相交间隙/容差常量');
assert(PAPPUS_RADIUS_DEFAULT === 1 && PAPPUS_RADIUS_MIN === 0.2 && PAPPUS_RADIUS_MAX === 20, '母圆半径边界与默认');
assert(PAPPUS_SEGMENTS_DEFAULT === 24 && PAPPUS_SEGMENTS_MIN === 8 && PAPPUS_SEGMENTS_MAX === 128, '分段边界与默认');
assert(PAPPUS_SLICES_DEFAULT === 4 && PAPPUS_SLICES_MIN === 1 && PAPPUS_SLICES_MAX === 12, '切片采样边界与默认');
assert(PAPPUS_MERIDIANS === 8 && PAPPUS_PARALLELS === 5 && PAPPUS_GENUS_STEPS === 24, '子午/纬线/母圆细分常量');
assert(PAPPUS_VERTEX_SIZE_DEFAULT === 0.09 && PAPPUS_VERTEX_SIZE_MIN === 0.01 && PAPPUS_VERTEX_SIZE_MAX === 1 && PAPPUS_LABEL_LIFT_DEFAULT === 0.15, '小球/抬升边界与默认');
assert(PAPPUS_MODE_DEFAULT === 'both' && PAPPUS_MODES.length === 3, 'mode 默认与枚举');
assert(PAPPUS_AXES.length === 3 && PAPPUS_AXES.join('') === 'xyz', 'axis 三轴枚举');
assert(PAPPUS_COLORS.length === 6 && Object.isFrozen(PAPPUS_MODES) && Object.isFrozen(PAPPUS_AXES) && Object.isFrozen(PAPPUS_COLORS), '配色 6 色、枚举冻结');

section('二、默认几何解 R=3,r=1 与帕普斯两定理');
{
  const g = pappusGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.center, [0, 0, 0]) && g.R === 3 && g.r === 1 && g.axis === 'z' && g.mode === 'both', '默认 center/R/r/axis/mode');
  assert(approx(g.A, Math.PI, 1e-9) && approx(g.s, 2 * Math.PI, 1e-9) && approx(g.Lc, 6 * Math.PI, 1e-9), 'A=π、s=2π、Lc=6π');
  assert(approx(g.V, 6 * Math.PI * Math.PI, 1e-9) && approx(g.S, 12 * Math.PI * Math.PI, 1e-9), 'V=6π²、S=12π²');
  assert(approx(g.ratio, 0.5, 1e-12), 'V/S=r/2=0.5');
  assert(approx(g.V, g.A * g.Lc, 1e-9) && approx(g.S, g.s * g.Lc, 1e-9), '帕普斯两条定理 V=A·Lc、S=s·Lc');
  assert(approx(g.Vnumeric, g.V, 1e-6) && approx(g.Snumeric, g.S, 1e-6), 'Simpson 体积/表面积积分≈解析式');
  for (const [k, v] of Object.entries(g.checks)) assert(Math.abs(v) < 1e-6, `守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  assert(g.samples.length === 4, '默认 4 个切片采样');
  assert(g.samples.every((sm) => approx(sm.area, 4 * Math.PI * g.R * sm.halfChord, 1e-3)), '每层截面积=4πR·halfChord');
  assert(g.samples.every((sm) => sm.z > -1 && sm.z < 1 && approx(sm.rhoOut - g.R, sm.halfChord, 1e-3)), '切片内外半径与高度一致');
  assert(vecApprox(g.shift, [3 * 2, 0, 0], 1e-9), 'z 轴母圆平面示意平移到 +2R 的 x 方向');
}

section('三、多种 R/r/slices 解析式与标度');
{
  for (const R of [1.1, 2, 3, 5, 10, 30]) {
    const g = pappusGeometry({ R, radius: 1 });
    assert(g.ok && approx(g.V, 2 * Math.PI * Math.PI * R * 1, 1e-6), `R=${R} 体积 2π²Rr²（r=1 线性于 R）`);
    assert(approx(g.S, 4 * Math.PI * Math.PI * R * 1, 1e-6) && approx(g.ratio, 0.5, 1e-12), `R=${R} 表面积 4π²Rr、比值 r/2`);
  }
  for (const r of [0.2, 0.5, 1, 2, 4, 20]) {
    const g = pappusGeometry({ R: Math.max(30, r * 1.05), radius: r });
    assert(g.ok && approx(g.V, 2 * Math.PI * Math.PI * g.R * r * r, 1e-6), `r=${r} 体积随 r² 标度`);
    assert(approx(g.S, 4 * Math.PI * Math.PI * g.R * r, 1e-6) && approx(g.ratio, r / 2, 1e-12), `r=${r} 表面积随 r、比值 r/2`);
  }
  const rr = pappusGeometry({ R: 10, radius: 2 });
  assert(approx(rr.V, 4 * pappusGeometry({ R: 10, radius: 1 }).V, 1e-6), 'r 翻倍、R 不变体积 ×4（r² 标度）');
  const Rd = pappusGeometry({ R: 6, radius: 1 });
  assert(approx(Rd.V, 2 * pappusGeometry({ R: 3, radius: 1 }).V, 1e-6), 'R 翻倍体积 ×2（R 线性标度）');
  for (const slices of [1, 2, 5, 8, 12]) {
    const g = pappusGeometry({ slices });
    assert(g.ok && g.samples.length === slices && g.checks.sliceErr < 1e-6, `slices=${slices} 采样层数与截面积残差≈0`);
  }
}

section('三b、mode 三态与采样高度落在 (-r,r)');
{
  for (const mode of PAPPUS_MODES) assert(pappusGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  const g = pappusGeometry({ radius: 2, slices: 5 });
  assert(g.samples.length === 5, 'slices=5 得 5 层切片');
  assert(g.samples.every((sm, i) => sm.z > -2 && sm.z < 2 && (i === 0 || sm.z > g.samples[i - 1].z)), '采样高度严格落在 (-r,r) 并自下而上递增');
  assert(g.samples.every((sm) => approx(sm.rhoIn > 0, true)), '切片内半径为正（母圆不与轴相交）');
}

section('四、平移/换轴/数字字符串不变性');
{
  const a = pappusGeometry({});
  const shifted = pappusGeometry({ center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.shift, [5 + 6, -3, 7], 1e-9), '整体平移：形心示意随 center 平移');
  assert(approx(shifted.V, a.V, 1e-9) && approx(shifted.S, a.S, 1e-9), '平移不改变体积/表面积');
  for (const axis of PAPPUS_AXES) {
    const g = pappusGeometry({ axis });
    assert(g.ok && approx(g.V, a.V, 1e-9) && approx(g.S, a.S, 1e-9), `axis=${axis} 体积/表面积不变`);
  }
  const xShift = pappusGeometry({ axis: 'x', center: [1, 2, 3] });
  assert(xShift.ok && vecApprox(xShift.shift, [1, 2 + 6, 3], 1e-9), 'axis=x 母圆示意平移到 +y');
  const yShift = pappusGeometry({ axis: 'y', center: [1, 2, 3] });
  assert(yShift.ok && vecApprox(yShift.shift, [1, 2, 3 + 6], 1e-9), 'axis=y 母圆示意平移到 +z');
  const strs = pappusGeometry({ R: '3', radius: '1', center: ['0', '0', '0'], slices: '4', mode: 'both', axis: 'z' });
  assert(strs.ok && strs.R === 3 && strs.r === 1 && strs.slices === 4, '数字字符串 R/radius/center/slices 接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parsePappusCenter(['1', '2', '3']), [1, 2, 3]) && parsePappusCenter([1, 2]) === null, 'parsePappusCenter');
}

section('五、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { R: 0 }, { R: 0.1 }, { R: 31 }, { R: 'abc' }, { R: -2 },
  { radius: 0 }, { radius: 0.1 }, { radius: 21 }, { radius: 'abc' }, { radius: -2 },
  { R: 3, radius: 3 }, { R: 1, radius: 1 }, { R: 2.05, radius: 2 },
  { center: [1, 2] }, { center: ['x', 0, 0] }, { center: null },
  { axis: 'w' }, { axis: 3 }, { axis: null },
  { mode: 'x' }, { mode: 3 },
  { slices: 0 }, { slices: 13 }, { slices: 4.5 },
];
for (const c of geoRejects) assert(pappusGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { R: 0 }, { radius: 0 }, { R: 400 }, { radius: 400 }, { mode: 'x' }, { axis: 'q' },
  { segments: 4 }, { segments: 200 }, { segments: 12.5 },
  { slices: 0 }, { slices: 99 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asGenerator: 'yes' }, { asCentroid: 1 }, { asTorus: 'no' }, { asSlices: 0 },
  { asAxis: 'yes' }, { asVertices: 1 }, { asLabels: 'no' }, { asReadouts: 0 },
  { colors: ['#fff'] }, { generatorColor: 'red' }, { pathColor: 'nothex' }, { torusColor: 'bad' },
  { sliceColor: 'bad' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolvePappus3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolvePappus3D({}, {});
  assert(r.ok && r.items.length === 612, '默认 612 图元');
  assert(r.meta.segmentCount === 601 && r.meta.pointCount === 3 && r.meta.labelCount === 8, '601 线 / 3 点 / 8 标签');
  assert(r.meta.itemCount === 612 && approx(r.meta.V, 6 * Math.PI * Math.PI, 1e-3) && approx(r.meta.S, 12 * Math.PI * Math.PI, 1e-3), 'meta 计数与读数一致');
  assert(approx(r.meta.ratio, 0.5, 1e-3) && approx(r.meta.Lc, 6 * Math.PI, 1e-3), 'meta 比值与形心路程读数');
  const volOnly = resolvePappus3D({ mode: 'volume' }, {});
  assert(volOnly.ok && volOnly.meta.flags.asCentroid === true && volOnly.meta.flags.asSlices === true, 'volume 模式保留形心/切片');
  const surOnly = resolvePappus3D({ mode: 'surface' }, {});
  assert(surOnly.ok && surOnly.meta.flags.asCentroid === false && surOnly.meta.flags.asSlices === false, 'surface 模式去掉形心与切片');
  assert(surOnly.items.length < r.items.length, 'surface 模式图元更少');
  const off = resolvePappus3D({ asGenerator: false, asCentroid: false, asTorus: false, asSlices: false, asAxis: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 0, '关闭所有结构后 0 图元');
  const noVerts = resolvePappus3D({ asVertices: false }, {});
  assert(noVerts.ok && noVerts.meta.pointCount === 0, 'asVertices=false 顶点球消失');
  const axisR = resolvePappus3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 612, 'axis=x 正常出图、图元数不变');
  const custom = resolvePappus3D({ generatorColor: '#123456', pathColor: '#abcdef', segments: 32, slices: 2, vertexSize: 0.2, labelLift: 1, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.generatorColor === '#123456' && custom.meta.pathColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.segments === 32 && custom.meta.slices === 2 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolvePappus3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.generatorColor === '#111111' && arr.meta.pathColor === '#222222'
    && arr.meta.torusColor === '#333333' && arr.meta.sliceColor === '#444444'
    && arr.meta.axisColor === '#555555', '6 色数组生效');
  assert(!resolvePappus3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'pap3d_centroid' }, { id: 'pap3d_axis' }] };
  const avoid = resolvePappus3D({ id: 'pap3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'pap3d_centroid' || it.id === 'pap3d_axis'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolvePappus3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const ids = new Set(r.items.map((it) => it.id));
  assert(ids.size === r.items.length, '默认图元 id 全局唯一');
  const cmdIn = { op: 'pappus3d', R: 5 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolvePappus3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'pappus3d', id: 'pap3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'pappus3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 612 && added.length === 612, '执行器落地 612 图元');
  assert(approx(rs[0].meta.V, 6 * Math.PI * Math.PI, 1e-3) && approx(rs[0].meta.ratio, 0.5, 1e-3), '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'pap3d_centroid' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'pappus3d', id: 'pap3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'pappus3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'pappus3d', radius: 3 }], apiBad);
  assert(rs4[0].ok === false && /R|radius/.test(rs4[0].error), '执行器对相交/非法半径原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_PAPPUS_PROMPT.includes('pappus3d'), '提示词含命令名');
  assert(BOARD3D_PAPPUS_PROMPT.includes('V=A·Lc=2π²Rr²') && BOARD3D_PAPPUS_PROMPT.includes('V/S=r/2'), '提示词含两定理公式');
  assert(BOARD3D_PAPPUS_PROMPT.includes('形心路程') && BOARD3D_PAPPUS_PROMPT.includes('2D 圆面积'), '提示词含形心路程与 2D 隔离声明');
  assert(BOARD3D_PAPPUS_PROMPT_OPS.length === 1 && BOARD3D_PAPPUS_PROMPT_OPS[0] === 'pappus3d', '提示词 ops 独立成组');
  assert(isPappus3DIntent('帕普斯质心定理') && isPappus3DIntent('古尔丁定理求圆环体积')
    && isPappus3DIntent('旋转体体积等于面积乘形心路程') && isPappus3DIntent('pappus'), '意图词命中');
  assert(!isPappus3DIntent('画一个圆环') && !isPappus3DIntent('用祖暅原理推导球体积')
    && !isPappus3DIntent('画圆锥和圆柱') && !isPappus3DIntent('画一个三角形')
    && !isPappus3DIntent('用阿基米德定理推导球体积'), '意图词隔离（torus/祖暅球/普通旋转体/墓碑球/2D 不误切）');
  assert(resolveBoardMode({ detect3d: true }, '用帕普斯质心定理画圆环体并推导体积') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个圆环') === '2d', '后端普通圆环语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '帕普斯质心定理') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '帕普斯质心定理') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_PAPPUS_PROMPT') > np.lastIndexOf('BOARD3D_PARABOLOID_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'pappus3d'"), '命令面板登记 pappus3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'paraboloid3d'"), 'D92 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 106 ops')), '注册表注释随 93 条更新');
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
