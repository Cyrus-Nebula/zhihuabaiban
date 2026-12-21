/**
 * 正多面体二面角对照表（platonicdihedral3d · D85）无头回归。
 *
 * 覆盖：常量与历史契约、platonicDihedralGeometry（五种柏拉图立体 V/E/F=4/6/4、8/12/6、
 *       6/12/8、20/30/12、12/30/20，欧拉 2、顶点共外接球、棱等长、逐棱 cosθ 一致且
 *       =理论 1/3,0,−1/3,−√5/5,−√5/3，缩放/平移/数字字符串、脏输入原子拒绝）、
 *       resolvePlatonicdihedral3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_platonicdihedral.mjs
 */
import {
  BOARD3D_PLATONICDIHEDRAL_PROMPT, BOARD3D_PLATONICDIHEDRAL_PROMPT_OPS,
  isPlatonicdihedral3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_PLATONICDIHEDRAL_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  PLATONIC_DIHEDRAL_SOLIDS, PLATONIC_DIHEDRAL_SOLID_DEFAULT,
  PLATONIC_DIHEDRAL_RADIUS_MIN, PLATONIC_DIHEDRAL_RADIUS_MAX, PLATONIC_DIHEDRAL_RADIUS_DEFAULT,
  PLATONIC_DIHEDRAL_VERTEX_SIZE_MIN, PLATONIC_VERTEX_SIZE_MAX, PLATONIC_VERTEX_SIZE_DEFAULT,
  PLATONIC_LABEL_LIFT_DEFAULT, PLATONIC_DIHEDRAL_ARC_SEGMENTS_DEFAULT,
  PLATONIC_DEGENERATE_EPS, PLATONIC_CHECK_EPS, PLATONIC_DIHEDRAL_COLORS,
  num, parsePlatonicPoint, platonicDihedralGeometry, resolvePlatonicdihedral3D,
} from '../js/board3d-platonicdihedral.js';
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
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

// 理论对照
const THEORY = {
  tetra: { V: 4, E: 6, F: 4, cos: 1 / 3, deg: 70.5288 },
  cube: { V: 8, E: 12, F: 6, cos: 0, deg: 90 },
  octa: { V: 6, E: 12, F: 8, cos: -1 / 3, deg: 109.4712 },
  dodeca: { V: 20, E: 30, F: 12, cos: -Math.sqrt(5) / 5, deg: 116.5651 },
  icosa: { V: 12, E: 30, F: 20, cos: -Math.sqrt(5) / 3, deg: 138.1897 },
};

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 101 && BOARD3D_ALL_CMDS[84] === 'platonicdihedral3d', 'canonical 注册表第 85 条为 platonicdihedral3d');
assert(BOARD3D_ALL_CMDS[83] === 'disphenoid3d' && BOARD3D_ALL_CMDS[82] === 'frustunfold3d', 'D84/D83 末条仍保留、仅追加');
assert(BOARD3D_PLATONICDIHEDRAL_OPS.length === 1 && BOARD3D_PLATONICDIHEDRAL_OPS[0] === 'platonicdihedral3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('platonicdihedral3d')), '新命令未并入任何历史冻结前缀');
assert(PLATONIC_DIHEDRAL_SOLIDS.length === 5 && PLATONIC_DIHEDRAL_SOLID_DEFAULT === 'tetra', '五种立体 + 默认 tetra');
assert(PLATONIC_DIHEDRAL_RADIUS_MIN === 0.2 && PLATONIC_DIHEDRAL_RADIUS_MAX === 20 && PLATONIC_DIHEDRAL_RADIUS_DEFAULT === 2, '半径边界与默认');
assert(PLATONIC_DIHEDRAL_VERTEX_SIZE_MIN === 0.01 && PLATONIC_VERTEX_SIZE_MAX === 1 && PLATONIC_VERTEX_SIZE_DEFAULT === 0.08, '小球边界与默认');
assert(PLATONIC_LABEL_LIFT_DEFAULT === 0.15 && PLATONIC_DIHEDRAL_ARC_SEGMENTS_DEFAULT === 24, 'labelLift/圆弧分段默认');
assert(PLATONIC_DEGENERATE_EPS === 1e-9 && PLATONIC_CHECK_EPS === 1e-7, '退化/守恒容差常量');
assert(PLATONIC_DIHEDRAL_COLORS.length === 6, '配色 6 色');

section('二、五种柏拉图立体二面角理论值逐一对照');
for (const solid of PLATONIC_DIHEDRAL_SOLIDS) {
  const t = THEORY[solid];
  const g = platonicDihedralGeometry({ solid });
  assert(g.ok, `${solid} 几何解成功`);
  assert(g.V === t.V && g.E === t.E && g.F === t.F, `${solid} 拓扑 V/E/F=${t.V}/${t.E}/${t.F}`);
  assert(g.euler === 2, `${solid} 欧拉示性数 2`);
  assert(approx(g.cosTheta, t.cos, 1e-9), `${solid} cosθ=${t.cos}`);
  assert(approx(g.thetaDeg, t.deg, 1e-3), `${solid} θ≈${t.deg}°`);
  assert(approx(g.cosTheory, t.cos, 1e-12), `${solid} 理论 cosθ 常量一致`);
  for (const [k, v] of Object.entries(g.checks)) {
    if (k === 'euler') assert(v === 2, `${solid} euler=2`);
    else assert(Math.abs(v) < 1e-7, `${solid} 守恒残差 ${k}≈0`);
  }
}

section('三、二面角守恒逐项（顶点共球 / 棱等长 / 逐棱 cosθ 一致）');
{
  for (const solid of PLATONIC_DIHEDRAL_SOLIDS) {
    const g = platonicDihedralGeometry({ solid, radius: 2, center: [1, -2, 3] });
    assert(g.ok, `${solid} 带中心几何解成功`);
    // 顶点共外接球
    assert(g.vertices.every((p) => approx(dist(p, g.center), 2, 1e-6)), `${solid} 顶点到 center 等距 R=2`);
    // 棱等长
    const lens = g.edges.map((e) => dist(g.vertices[e.i], g.vertices[e.j]));
    assert(lens.every((d) => approx(d, g.edgeLength, 1e-6)), `${solid} 所有棱等长`);
    // 逐棱 cosθ 一致：用面法向重算，逐棱应=cosTheta
    const cosList = g.edges.map((e) => {
      const [f1, f2] = e.faces;
      return -dot(g.normals[f1], g.normals[f2]);
    });
    assert(cosList.every((c) => approx(c, g.cosTheta, 1e-6)), `${solid} 逐棱 cosθ=−(n₁·n₂) 一致`);
    assert(g.edgeLength > 0 && Number.isFinite(g.edgeLength), `${solid} 棱长为正有限值`);
  }
}

section('四、缩放/平移/换 solid/数字字符串不变性');
{
  const a = platonicDihedralGeometry({ solid: 'octa', radius: 1 });
  const b = platonicDihedralGeometry({ solid: 'octa', radius: 3 });
  assert(a.ok && b.ok, 'octa 两种半径成功');
  assert(approx(b.edgeLength, 3 * a.edgeLength, 1e-9), '半径×3 棱长线性');
  assert(approx(b.cosTheta, a.cosTheta, 1e-12) && approx(b.thetaDeg, a.thetaDeg, 1e-12), '缩放不改变二面角');
  const shifted = platonicDihedralGeometry({ solid: 'octa', radius: 1, center: [5, -3, 7] });
  assert(shifted.ok && approx(shifted.cosTheta, a.cosTheta, 1e-12), '平移不改变二面角');
  assert(vecApprox(shifted.center, [5, -3, 7], 1e-12), '中心随平移');
  assert(shifted.vertices.every((p, i) => vecApprox(p, add(a.vertices[i], [5, -3, 7]), 1e-9)), '顶点随中心平移');
  const strs = platonicDihedralGeometry({ solid: 'cube', radius: '2', center: ['0', '0', '0'] });
  assert(strs.ok && approx(strs.cosTheta, 0, 1e-12), '数字字符串半径/中心接受');
}

section('五、脏输入原子拒绝');
const rejects = [
  null, [], 'x', 3,
  { solid: 'bad' }, { solid: 'TETRA' }, { solid: 5 },
  { radius: 0 }, { radius: 25 }, { radius: 'abc' }, { radius: -1 },
  { center: [1, 2] }, { center: ['x', 0, 0] }, { center: null },
];
for (const c of rejects) assert(platonicDihedralGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { solid: 'bad' }, { radius: 0 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { arcSegments: 4 }, { arcSegments: 200 }, { arcSegments: 12.5 },
  { asEdges: 'yes' }, { asFaceCenters: 1 }, { asVertices: 'no' },
  { asDihedral: 0 }, { asLabels: 1 }, { asReadouts: 'yes' },
  { colors: ['#fff'] }, { edgeColor: 'red' }, { arcColor: 'nothex' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolvePlatonicdihedral3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('六、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolvePlatonicdihedral3D({ solid: 'tetra' }, {});
  assert(r.ok && r.items.length === 54, '默认 tetra 54 图元');
  const types = r.items.reduce((a, it) => (a[it.type] = (a[it.type] || 0) + 1, a), {});
  assert(types.line === 32 && types.point === 8 && types.label === 14, '32 线 / 8 点 / 14 标签（E=6 + 法向2 + 弧24 线；F4+V4 点；F4+V4+读数6 标签）');
  assert(r.meta.itemCount === 54 && r.meta.segmentCount === 32 && r.meta.pointCount === 8 && r.meta.labelCount === 14, 'meta 计数一致');
  assert(approx(r.meta.cosTheta, 1 / 3) && approx(r.meta.thetaDeg, 70.5288, 1e-3), 'meta 读数 cosθ/θ');
  const dodecaR = resolvePlatonicdihedral3D({ solid: 'dodeca' }, {});
  assert(dodecaR.ok && dodecaR.meta.V === 20 && dodecaR.meta.E === 30 && dodecaR.meta.F === 12, 'dodeca 拓扑读数');
  assert(dodecaR.meta.segmentCount === 30 + 2 + 24, 'dodeca 棱 30 + 法向 2 + 弧 24');
  const off = resolvePlatonicdihedral3D({ solid: 'tetra', asEdges: false, asDihedral: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 8, '关闭棱/二面角/标签/读数后剩 8 点（F4+V4）');
  const custom = resolvePlatonicdihedral3D({ edgeColor: '#123456', arcColor: '#abcdef', vertexSize: 0.2, labelLift: 1, arcSegments: 32, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.edgeColor === '#123456' && custom.meta.arcColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.opacity === 0.5 && custom.meta.arcSegments === 32, '自定义尺寸/抬升/透明度/分段生效');
  const arr = resolvePlatonicdihedral3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666'] }, {});
  assert(arr.ok && arr.meta.edgeColor === '#111111' && arr.meta.faceColor === '#222222'
    && arr.meta.vertexColor === '#333333' && arr.meta.normalColor === '#444444'
    && arr.meta.arcColor === '#555555', '6 色数组生效');
  assert(!resolvePlatonicdihedral3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 6 色数组原子拒绝');
  const state = { objects: [{ id: 'pd3d_e0' }, { id: 'pd3d_v0' }] };
  const avoid = resolvePlatonicdihedral3D({ id: 'pd3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'pd3d_e0' || it.id === 'pd3d_v0'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolvePlatonicdihedral3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const cmdIn = { op: 'platonicdihedral3d', solid: 'tetra' };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolvePlatonicdihedral3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'platonicdihedral3d', id: 'pd3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'platonicdihedral3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 54 && added.length === 54, '执行器落地 54 图元');
  assert(approx(rs[0].meta.cosTheta, 1 / 3) && approx(rs[0].meta.thetaDeg, 70.5288, 1e-3), '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'platonicdihedral3d', id: 'pd3d' }, { op: 'platonicdihedral3d', id: 'pd3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'platonicdihedral3d', id: 'pd3d' }], api2)[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'platonicdihedral3d', id: 'pd3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 54, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((x) => x.ok === false), '3D 分支拒绝 2D 命令');
  const rs6 = applyBoard3DCommands([{ op: 'platonicdihedral3d', solid: 'bad' }], api);
  assert(rs6.length === 1 && !rs6[0].ok, '执行器原子拒绝非法 solid');
}

section('八、协议两侧一致性与 2D 隔离');
assert(BOARD3D_PLATONICDIHEDRAL_PROMPT_OPS.length === 1 && BOARD3D_PLATONICDIHEDRAL_PROMPT_OPS[0] === 'platonicdihedral3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_PLATONICDIHEDRAL_PROMPT.includes('platonicdihedral3d') && BOARD3D_PLATONICDIHEDRAL_PROMPT.includes('正多面体二面角'), '提示词含命令与考点口径');
assert(BOARD3D_PLATONICDIHEDRAL_PROMPT.includes('−√5/5') && BOARD3D_PLATONICDIHEDRAL_PROMPT.includes('cosθ'), '提示词含 cosθ 公式口径');
assert(isPlatonicdihedral3DIntent('画正四面体的二面角'), '正四面体二面角意图命中');
assert(isPlatonicdihedral3DIntent('五种柏拉图立体二面角对照表'), '柏拉图立体对照意图命中');
assert(isPlatonicdihedral3DIntent('正十二面体内二面角 cosθ'), '内二面角 cosθ 意图命中');
assert(isPlatonicdihedral3DIntent('platonicdihedral3d 画一下'), '英文命令意图命中');
assert(!isPlatonicdihedral3DIntent('画两个给定平面的夹角'), 'dihedral 一般平面夹角不误命中');
assert(!isPlatonicdihedral3DIntent('画一个正方体线框'), 'polyhedron 线框不误命中');
assert(!isPlatonicdihedral3DIntent('画等腰四面体并标三组对棱'), 'disphenoid 不误命中');
assert(!isPlatonicdihedral3DIntent('画一个三角形'), '2D 三角形不误命中');
assert(!isPlatonicdihedral3DIntent('x'.repeat(600) + '正多面体二面角'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '画正四面体的二面角') === '3d', '后端 detect3d 命中正多面体二面角');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端普通 2D 语句仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '正多面体二面角') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '正多面体二面角') === '2d', '未显式 detect3d 不改 2D 默认');

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_PLATONICDIHEDRAL_PROMPT') > np.lastIndexOf('BOARD3D_DISPHENOID_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'platonicdihedral3d'"), '命令面板登记 platonicdihedral3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 101 ops')), '注册表注释随 85 条更新');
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
