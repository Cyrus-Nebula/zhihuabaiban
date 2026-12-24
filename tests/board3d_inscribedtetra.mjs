/**
 * 正方体内接正四面体（相间顶点 / 星状八面体）（inscribedtetra3d · D81）无头回归。
 *
 * 覆盖：常量与历史契约、inscribedTetra3DGeometry（六棱等长 a√2、面对角线、
 *       顶点等距 R=√3a/2、混合积体积 a³/3、重心=中心、V+4角=a³、R=3r、欧拉 2、
 *       缩放/平移/orientation/数字字符串、脏输入原子拒绝）、
 *       resolveInscribedtetra3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_inscribedtetra.mjs
 */
import {
  BOARD3D_INSCRIBEDTETRA_PROMPT, BOARD3D_INSCRIBEDTETRA_PROMPT_OPS,
  isInscribedtetra3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_INSCRIBEDTETRA_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  ITEDGE_MIN, ITEDGE_MAX, ITEDGE_DEFAULT,
  IT_ORIENTATIONS, IT_ORIENTATION_DEFAULT,
  IT_CIRCLE_SEGMENTS_DEFAULT, IT_VERTEX_SIZE_MIN, IT_VERTEX_SIZE_MAX, IT_VERTEX_SIZE_DEFAULT,
  IT_DEGENERATE_EPS, IT_CHECK_EPS, IT_DEFAULT_CENTER, INSCRIBEDTETRA_COLORS,
  num, parseInscribed3Point,
  inscribedTetra3DGeometry, resolveInscribedtetra3D,
} from '../js/board3d-inscribedtetra.js';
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
const len = (a) => Math.sqrt(dot(a, a));
const dist = (a, b) => len(sub(a, b));
const det3 = (u, v, w) => u[0] * (v[1] * w[2] - v[2] * w[1]) - u[1] * (v[0] * w[2] - v[2] * w[0]) + u[2] * (v[0] * w[1] - v[1] * w[0]);
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};
const pairs = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 111 && BOARD3D_ALL_CMDS[80] === 'inscribedtetra3d', 'canonical 注册表第 81 条为 inscribedtetra3d');
assert(BOARD3D_ALL_CMDS[79] === 'coneunfold3d' && BOARD3D_ALL_CMDS[78] === 'cylunfold3d', 'D79/D80 末条仍保留、仅追加');
assert(BOARD3D_INSCRIBEDTETRA_OPS.length === 1 && BOARD3D_INSCRIBEDTETRA_OPS[0] === 'inscribedtetra3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('inscribedtetra3d')), '新命令未并入任何历史冻结前缀');
assert(ITEDGE_MIN === 0.2 && ITEDGE_MAX === 20 && ITEDGE_DEFAULT === 2, '棱长边界与默认');
assert(IT_ORIENTATIONS.join(',') === 'plus,minus,both' && IT_ORIENTATION_DEFAULT === 'both', '取向枚举与默认');
assert(IT_VERTEX_SIZE_MIN === 0.01 && IT_VERTEX_SIZE_MAX === 1 && IT_VERTEX_SIZE_DEFAULT === 0.08, '小球边界与默认');
assert(IT_DEGENERATE_EPS === 1e-9 && IT_CHECK_EPS === 1e-7, '退化/守恒容差常量');
assert(vecApprox(IT_DEFAULT_CENTER, [0, 0, 0], 1e-12) && IT_CIRCLE_SEGMENTS_DEFAULT === 24, '默认中心与分段默认');
assert(INSCRIBEDTETRA_COLORS.length === 6, '配色 6 色');

section('二、默认 a=2：s=2√2、R=√3、r=√3/3、V=8/3');
const g = inscribedTetra3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(g.edge === 2 && vecApprox(g.center, [0, 0, 0], 1e-12) && g.orientation === 'both', '默认棱长/中心/取向');
assert(approx(g.s, 2 * Math.SQRT2, 1e-12), '面对角线 s=a√2=2√2');
assert(approx(g.R, Math.sqrt(3), 1e-12), '外接球 R=√3a/2=√3');
assert(approx(g.r, Math.sqrt(3) / 3, 1e-12), '内切球 r=R/3=√3/3');
assert(approx(g.V, 8 / 3, 1e-12), '体积 V=a³/3=8/3');
assert(approx(g.cornerV, 8 / 6, 1e-12), '每角四面体 a³/6=4/3');
assert(g.plusV.length === 4 && g.minusV.length === 4 && g.cubeV.length === 8, '两组各 4 顶点、共 8 顶点');
assert(g.euler === 2 && approx(g.dihedralCos, 1 / 3, 1e-12), '欧拉 2、二面角 cosθ=1/3');
assert(Object.values(g.checks).every((v) => Math.abs(v) < 1e-9), '七类守恒残差≈0');

section('三、六棱等长 a√2 与面对角线（+ / − 两组）');
for (const vs of [g.plusV, g.minusV]) {
  for (const [i, j] of pairs) assert(approx(dist(vs[i], vs[j]), g.s, 1e-9), `第 ${i}-${j} 棱=a√2`);
  // 每条棱两端恰固定一个坐标（落在正方体某一面）
  for (const [i, j] of pairs) {
    const same = [0, 1, 2].filter((k) => Math.abs(vs[i][k] - vs[j][k]) < 1e-9);
    assert(same.length === 1, `第 ${i}-${j} 棱恰固定一个坐标（面对角线）`);
  }
}
// + 组符号积=+1，− 组符号积=−1
const signProd = (v) => Math.sign(v[0]) * Math.sign(v[1]) * Math.sign(v[2]);
assert(g.plusV.every((v) => signProd(v) === 1) && g.minusV.every((v) => signProd(v) === -1), '两组按符号积 ± 分组');
// 两组并集 = 正方体 8 顶点（默认 a=2 ⇒ 坐标绝对值均为 a/2=1）
assert(g.cubeV.every((v) => v.every((x) => approx(Math.abs(x), 1, 1e-9))), '8 顶点坐标绝对值均为 a/2');

section('四、顶点等距 R、重心=中心、体积与四分割守恒');
for (const v of g.cubeV) assert(approx(dist(v, g.center), g.R, 1e-9), '8 顶点到中心等距 R');
const centroid = (vs) => [0, 1, 2].map((k) => vs.reduce((a, v) => a + v[k], 0) / vs.length);
assert(vecApprox(centroid(g.plusV), [0, 0, 0], 1e-9) && vecApprox(centroid(g.minusV), [0, 0, 0], 1e-9), '两组重心均为正方体中心');
const vmix = Math.abs(det3(sub(g.plusV[1], g.plusV[0]), sub(g.plusV[2], g.plusV[0]), sub(g.plusV[3], g.plusV[0]))) / 6;
assert(approx(vmix, 8 / 3, 1e-9) && approx(g.vmix, vmix, 1e-9), '混合积实算体积=a³/3');
assert(approx(g.V + 4 * g.cornerV, 8, 1e-9), '体积四分割 V+4·角=a³');
assert(approx(g.R, 3 * g.r, 1e-9), '外接球/内切球 R=3r');
// 正四面体体积标准公式 s³/(6√2)
assert(approx(g.V, (g.s ** 3) / (6 * Math.SQRT2), 1e-9), '体积=s³/(6√2) 标准正四面体公式');

section('五、缩放 / 平移 / orientation / 数字字符串');
const g4 = inscribedTetra3DGeometry({ edge: 4 });
assert(approx(g4.s, 2 * g.s, 1e-12) && approx(g4.R, 2 * g.R, 1e-12) && approx(g4.V, 8 * g.V, 1e-12), '棱长×2：s/R 线性、V×8');
const gT = inscribedTetra3DGeometry({ center: [10, -5, 3] });
assert(gT.ok && approx(gT.V, g.V, 1e-9) && vecApprox(gT.center, [10, -5, 3]), '平移不改变体积，中心跟随');
// 平移后每组顶点 = 原顶点 + center 偏移
assert(gT.plusV.every((v, i) => vecApprox(v, [g.plusV[i][0] + 10, g.plusV[i][1] - 5, g.plusV[i][2] + 3], 1e-9)), '平移后 + 组顶点 = 原顶点+中心偏移');
for (const o of ['plus', 'minus', 'both']) {
  const q = inscribedTetra3DGeometry({ orientation: o });
  assert(q.ok && q.orientation === o, `${o} 取向几何解成功`);
}
const gStr = inscribedTetra3DGeometry({ edge: '2', center: ['0', '0', '0'] });
assert(gStr.ok && approx(gStr.V, g.V, 1e-9), '数字字符串输入等价');
assert(approx(parseInscribed3Point(['1', '0', '0'])[0], 1, 1e-12) && parseInscribed3Point([1, 2]) === null, '点解析');
assert(num('2.5') === 2.5 && num('abc') === null, '严格数值解析');

section('六、resolveInscribedtetra3D：图元、开关、样式、只读');
const r = resolveInscribedtetra3D({});
assert(r.ok && r.meta.itemCount === 44, '默认 both：44 图元（12 立方棱+12 四面体棱+8 顶点+12 标注）');
assert(r.meta.segmentCount === 24 && r.meta.pointCount === 8 && r.meta.labelCount === 12, '图元分类计数 24/8/12');
assert(approx(r.meta.s, 2 * Math.SQRT2) && approx(r.meta.V, 8 / 3) && r.meta.orientation === 'both', 'meta 读数');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('正方体内接正四面体')), '读数标签含考点');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('V=a³/3')), '读数标签含体积公式');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('星状八面体')), 'both 取向读数含星状八面体');
assert(r.items.some((it) => it.type === 'label' && /′$/.test(it.text)), '− 组顶点标注带撇');
const rP = resolveInscribedtetra3D({ orientation: 'plus' });
assert(rP.ok && rP.meta.segmentCount === 18 && rP.meta.pointCount === 4 && rP.meta.labelCount === 8, 'plus 单组：18 棱/4 球/8 标注');
const rS = resolveInscribedtetra3D({ asSpheres: true });
assert(rS.ok && rS.meta.segmentCount === 24 + 6 * 24, 'asSpheres：额外两球各 3 大圆×24 段=144 棱');
const rMin = resolveInscribedtetra3D({ asCube: false, asTetra: false, asVertices: false, asSpheres: false, asLabels: false, asReadouts: false });
assert(rMin.ok && rMin.meta.itemCount === 0, '全关零图元');
const rStyle = resolveInscribedtetra3D({ id: 'a'.repeat(64), cubeColor: '#123456', plusColor: '#abcdef', opacity: 0.4, vertexSize: 0.2 });
assert(rStyle.ok && rStyle.meta.id === 'a'.repeat(64) && rStyle.meta.cubeColor === '#123456' && rStyle.meta.plusColor === '#abcdef', '64 字符 id 与样式透传');
assert(approx(rStyle.meta.opacity, 0.4) && approx(rStyle.meta.vertexSize, 0.2), '透明度与小球尺寸');
const state = { objects: [{ id: 'it3d_ce0' }, { id: 'it3d_ce0_2' }] };
const rAvoid = resolveInscribedtetra3D({ id: 'it3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'it3d_ce0' || it.id === 'it3d_ce0_2'), 'state 已有 id 自动避让');
assert(rAvoid.items.some((it) => it.id === 'it3d_ce0_3'), '避让后第三后缀可用');
const cmdIn = { edge: 4, center: [1, 2, 3] };
const frozen = JSON.stringify(cmdIn);
resolveInscribedtetra3D(cmdIn, {});
assert(JSON.stringify(cmdIn) === frozen, '入参未被修改（只读）');

section('七、脏输入原子拒绝');
const rejects = [
  null, [], 'x', { edge: 0 }, { edge: 0.1 }, { edge: 21 },
  { center: [1, 2] }, { center: 'bad' }, { center: [1, 2, 'x'] },
  { orientation: 'middle' }, { orientation: 3 },
  { circleSegments: 5 }, { circleSegments: 65 }, { circleSegments: 8.5 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { asCube: 'yes' }, { asTetra: 1 }, { asSpheres: 'no' }, { asReadouts: 0 },
  { colors: ['#fff'] }, { cubeColor: 'red' }, { plusColor: 'nothex' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of rejects) assert(resolveInscribedtetra3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('八、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'inscribedtetra3d', id: 'it3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'inscribedtetra3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 44 && added.length === 44, '执行器落地 44 图元');
  assert(approx(rs[0].meta.s, 2 * Math.SQRT2) && approx(rs[0].meta.V, 8 / 3), '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'inscribedtetra3d', id: 'it3d' }, { op: 'inscribedtetra3d', id: 'it3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'inscribedtetra3d', id: 'it3d' }], api2)[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'inscribedtetra3d', id: 'it3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 44, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((x) => x.ok === false), '3D 分支拒绝 2D 命令');
}

section('九、协议两侧一致性与 2D 隔离');
assert(BOARD3D_INSCRIBEDTETRA_PROMPT_OPS.length === 1 && BOARD3D_INSCRIBEDTETRA_PROMPT_OPS[0] === 'inscribedtetra3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_INSCRIBEDTETRA_PROMPT.includes('inscribedtetra3d') && BOARD3D_INSCRIBEDTETRA_PROMPT.includes('相间顶点'), '提示词含命令与考点口径');
assert(BOARD3D_INSCRIBEDTETRA_PROMPT.includes('a√2') && BOARD3D_INSCRIBEDTETRA_PROMPT.includes('a³/3'), '提示词含棱长与体积公式口径');
assert(isInscribedtetra3DIntent('画正方体内接正四面体') && isInscribedtetra3DIntent('相间顶点连成正四面体'), '专属意图词命中');
assert(isInscribedtetra3DIntent('星状八面体') && isInscribedtetra3DIntent('两个穿插的正四面体'), '星状八面体/穿插意图命中');
assert(isInscribedtetra3DIntent('inscribedtetra3d 画一下') && isInscribedtetra3DIntent('面对角线构成正四面体'), '英文/面对角线意图命中');
assert(!isInscribedtetra3DIntent('画正方体三球切接') && !isInscribedtetra3DIntent('画正方体与正八面体对偶'), 'D69 三球/D77 对偶不误命中');
assert(!isInscribedtetra3DIntent('画四面体中点八面体') && !isInscribedtetra3DIntent('求四面体体积'), 'D70 中点八面体/体积不误命中');
assert(!isInscribedtetra3DIntent('画正方形内接三角形') && !isInscribedtetra3DIntent('画一个正方体'), '2D 内接/普通正方体不命中');
assert(!isInscribedtetra3DIntent('x'.repeat(600) + '正方体内接正四面体'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '画正方体内接正四面体') === '3d', '后端 detect3d 命中内接正四面体');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端普通 2D 语句仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '正方体内接正四面体') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '正方体内接正四面体') === '2d', '未显式 detect3d 不改 2D 默认');

section('十、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_INSCRIBEDTETRA_PROMPT') > np.lastIndexOf('BOARD3D_CONEUNFOLD_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'inscribedtetra3d'"), '命令面板登记 inscribedtetra3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 111 ops')), '注册表注释随 81 条更新');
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
