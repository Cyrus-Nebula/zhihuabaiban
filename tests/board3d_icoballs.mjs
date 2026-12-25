/**
 * 正二十面体三球切接（icoballs3d · D75）无头回归。
 *
 * 覆盖：常量与历史契约、icoballs3DGeometry（默认 a=2 的 R/ρ/r、R²+3r²=4ρ²、
 *       12/30/20 拓扑、每顶点 5 棱 5 面、切点垂直、缩放/平移/数字字符串、脏输入原子拒绝）、
 *       纯函数顶点/棱/面生成、resolveIcoballs3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_icoballs.mjs
 */
import {
  BOARD3D_ICOBALLS_PROMPT, BOARD3D_ICOBALLS_PROMPT_OPS,
  isIcoballs3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_ICOBALLS_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  IB3D_LENGTH_MIN, IB3D_LENGTH_MAX, IB3D_LENGTH_DEFAULT,
  IB3D_SEGMENTS_MIN, IB3D_SEGMENTS_MAX, IB3D_SEGMENTS_DEFAULT,
  IB3D_VERTEX_SIZE_MIN, IB3D_VERTEX_SIZE_MAX, IB3D_VERTEX_SIZE_DEFAULT,
  IB3D_DEGENERATE_EPS, IB3D_CHECK_EPS, IB3D_PHI, IB3D_DEFAULT_CENTER, IB3D_BALL_COLORS,
  num, parseIB3Point, icosahedronVertices, icosahedronEdges, icosahedronFaces,
  icoballs3DGeometry, resolveIcoballs3D,
} from '../js/board3d-icoballs.js';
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
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 75 && BOARD3D_ALL_CMDS[74] === 'icoballs3d', 'canonical 注册表第 75 条为 icoballs3d');
assert(BOARD3D_ALL_CMDS[73] === 'prismatoid3d' && BOARD3D_ALL_CMDS[72] === 'exsphere3d', 'D73/D74 末条仍保留、仅追加');
assert(BOARD3D_ICOBALLS_OPS.length === 1 && BOARD3D_ICOBALLS_OPS[0] === 'icoballs3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('icoballs3d')), '新命令未并入任何历史冻结前缀');
assert(IB3D_LENGTH_MIN === 0.2 && IB3D_LENGTH_MAX === 20 && IB3D_LENGTH_DEFAULT === 2, '棱长边界与默认');
assert(IB3D_SEGMENTS_MIN === 8 && IB3D_SEGMENTS_MAX === 64 && IB3D_SEGMENTS_DEFAULT === 24, '分段边界与默认');
assert(IB3D_VERTEX_SIZE_MIN === 0.01 && IB3D_VERTEX_SIZE_MAX === 1 && IB3D_VERTEX_SIZE_DEFAULT === 0.08, '小球边界与默认');
assert(IB3D_DEGENERATE_EPS === 1e-9 && IB3D_CHECK_EPS === 1e-7, '退化/守恒容差常量');
assert(approx(IB3D_PHI, 1.6180339887, 1e-9), '黄金比 φ');
assert(vecApprox(IB3D_DEFAULT_CENTER, [0, 0, 0], 1e-12), '默认中心原点');
assert(new Set(IB3D_BALL_COLORS).size === 3, '三球配色互不相同');
assert(num('1.5') === 1.5 && num('abc') === null && num(NaN) === null, 'num 严格有限数');
assert(vecApprox(parseIB3Point(['1', '0', '0']), [1, 0, 0]) && parseIB3Point([1, 2]) === null, '点解析');

section('二、默认几何解：a=2 的 R/ρ/r 与 R²+3r²=4ρ²');
const g = icoballs3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(g.vertices.length === 12 && g.edges.length === 30 && g.faces.length === 20, '拓扑 12 顶点/30 棱/20 面');
assert(g.edgePoints.length === 30 && g.facePoints.length === 20, '30 棱中点/20 面心');
assert(approx(g.R, Math.sqrt(10 + 2 * Math.sqrt(5)) / 2, 1e-12), 'R=√(10+2√5)/2≈1.9021');
assert(approx(g.rho, (1 + Math.sqrt(5)) / 2, 1e-12), 'ρ=(1+√5)/2≈1.6180（a=2）');
assert(approx(g.r, Math.sqrt(3) * (3 + Math.sqrt(5)) / 6, 1e-12), 'r=√3(3+√5)/6≈1.5115');
assert(g.r < g.rho && g.rho < g.R, '半径排序 r<ρ<R');
assert(Math.abs(g.R * g.R + 3 * g.r * g.r - 4 * g.rho * g.rho) < 1e-12, '恒等式 R²+3r²=4ρ²');
assert(approx((g.R * g.R - g.rho * g.rho) / (g.rho * g.rho - g.r * g.r), 3, 1e-9), '差分比 (R²−ρ²)/(ρ²−r²)=3');
assert(g.checks.outerCheck < 1e-12 && g.checks.edgeDistCheck < 1e-12 && g.checks.faceDistCheck < 1e-12, '顶点/棱中点/面心距残差≈0');
assert(g.checks.edgePerpCheck < 1e-12 && g.checks.facePerpCheck < 1e-12 && g.checks.edgeLenCheck < 1e-12, '切点垂直与棱长残差≈0');
assert(g.checks.topoCheck === 0 && g.checks.quadCheck < 1e-12 && g.checks.ratioCheck < 1e-12, '拓扑/恒等式/差分比残差≈0');

section('三、纯函数顶点/棱/面生成');
const V2 = icosahedronVertices(2, [0, 0, 0]);
assert(V2.length === 12 && new Set(V2.map((p) => p.join(','))).size === 12, '12 个互异顶点');
const E2 = icosahedronEdges(V2, 2);
const F2 = icosahedronFaces(V2, 2);
assert(E2.length === 30 && F2.length === 20, '纯函数生成 30 棱/20 面');
assert(E2.every(([i, j]) => approx(dist(V2[i], V2[j]), 2, 1e-12)), '每条棱长=a=2');
assert(F2.every((f) => approx(dist(V2[f[0]], V2[f[1]]), 2, 1e-12) && approx(dist(V2[f[0]], V2[f[2]]), 2, 1e-12) && approx(dist(V2[f[1]], V2[f[2]]), 2, 1e-12)), '每个面为等边三角形');
const degE = Array.from({ length: 12 }, (_, i) => E2.filter((e) => e.includes(i)).length);
const degF = Array.from({ length: 12 }, (_, i) => F2.filter((f) => f.includes(i)).length);
assert(degE.every((d) => d === 5) && degF.every((d) => d === 5), '每顶点恰 5 棱 5 面');
assert(V2.length - E2.length + F2.length === 2, '欧拉示性数 V−E+F=2');
assert(V2.every((p) => approx(len(p), Math.sqrt(10 + 2 * Math.sqrt(5)) / 2, 1e-12)), '12 顶点到心恒 R');

section('四、缩放 / 平移 / 数字字符串');
const gBig = icoballs3DGeometry({ a: 4 });
assert(gBig.ok && approx(gBig.R, 2 * g.R, 1e-9) && approx(gBig.rho, 2 * g.rho, 1e-9) && approx(gBig.r, 2 * g.r, 1e-9), '棱长×2 三球半径线性缩放');
assert(Math.abs(gBig.R * gBig.R + 3 * gBig.r * gBig.r - 4 * gBig.rho * gBig.rho) < 1e-9, '缩放后恒等式仍成立');
const gShift = icoballs3DGeometry({ a: 2, center: [1, 2, 3] });
assert(gShift.ok && vecApprox(gShift.center, [1, 2, 3], 1e-12), '平移球心随 center');
assert(approx(gShift.R, g.R, 1e-12) && approx(gShift.rho, g.rho, 1e-12) && approx(gShift.r, g.r, 1e-12), '平移半径不变');
assert(gShift.vertices.every((p) => approx(dist(p, gShift.center), g.R, 1e-12)), '平移后顶点到新心恒 R');
const gStr = icoballs3DGeometry({ a: '2', center: ['0', '0', '0'] });
assert(gStr.ok && approx(gStr.R, g.R, 1e-12), '数字字符串输入等价');

section('五、resolveIcoballs3D：图元、开关、样式、只读');
const r = resolveIcoballs3D({}, {});
assert(r.ok && r.meta.itemCount === 316 && r.items.length === 316, '默认 316 图元（30 棱+216 大圆段+63 小球+3 半径线+4 读数）');
assert(r.meta.edgeCount === 30 && r.meta.vertexCount === 12 && r.meta.faceCount === 20, 'meta 拓扑计数');
assert(r.meta.segmentCount === 249 && r.meta.pointCount === 63 && r.meta.labelCount === 4, '图元分类计数 249/63/4');
assert(r.meta.greatCircleCount === 9, '九条正交大圆');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('R²+3r²=4ρ²')), '恒等式读数标签');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('外接球 R=√(10+2√5)a/4')), 'R 读数标签');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('棱切球 ρ=(1+√5)a/4')), 'ρ 读数标签');
const rMin = resolveIcoballs3D({ asBalls: false, asVertices: false, asEdgePoints: false, asFaceCenters: false, asRadii: false, asReadouts: false }, {});
assert(rMin.ok && rMin.meta.itemCount === 31, '只留 30 棱线框 + 1 球心点');
const rEdgeOnly = resolveIcoballs3D({ asIcosahedron: false }, {});
assert(rEdgeOnly.ok && rEdgeOnly.meta.segmentCount === 219, '关骨架后大圆+半径线 219 段');
const rStyle = resolveIcoballs3D({ id: 'a'.repeat(64), edgeColor: '#123456', ballColors: ['#111111', '#222222', '#333333'], opacity: 0.4, vertexSize: 0.2 }, {});
assert(rStyle.ok && rStyle.meta.id === 'a'.repeat(64) && rStyle.meta.edgeColor === '#123456', '64 字符 id 与样式透传');
assert(approx(rStyle.meta.opacity, 0.4) && approx(rStyle.meta.vertexSize, 0.2), '透明度与小球尺寸');
const state = { objects: [{ id: 'ib3d_e0' }, { id: 'ib3d_e0_2' }] };
const rAvoid = resolveIcoballs3D({ id: 'ib3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'ib3d_e0' || it.id === 'ib3d_e0_2'), 'state 中已有 id 自动避让');
assert(rAvoid.items.some((it) => it.id === 'ib3d_e0_3'), '避让后第三后缀可用');
const frozen = JSON.stringify({ a: 2, center: [0, 0, 0] });
resolveIcoballs3D({ a: 2, center: [0, 0, 0] }, {});
assert(JSON.stringify({ a: 2, center: [0, 0, 0] }) === frozen, '入参未被修改（只读）');

section('六、脏输入原子拒绝');
const rejects = [
  null, [], 'x', { a: 0 }, { a: 21 }, { a: 'abc' }, { center: 'bad' },
  { center: [1, 2] }, { center: [1, 2, 'x'] },
  { segments: 7 }, { segments: 65 }, { segments: 24.5 }, { vertexSize: 0 },
  { vertexSize: 1.1 }, { asIcosahedron: false, asBalls: false }, { asBalls: 'yes' },
  { opacity: 'abc' }, { edgeColor: 'red' }, { ballColors: ['#111111', '#222222'] },
  { ballColors: ['#111111', 'bad', '#333333'] }, { id: 'bad id' },
];
for (const c of rejects) assert(resolveIcoballs3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('七、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'icoballs3d', id: 'ib3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'icoballs3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 316 && added.length === 316, '执行器落地 316 图元');
  assert(approx(rs[0].meta.R, Math.sqrt(10 + 2 * Math.sqrt(5)) / 2) && rs[0].meta.faceCount === 20, '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'icoballs3d', id: 'ib3d' }, { op: 'icoballs3d', id: 'ib3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'icoballs3d', id: 'ib3d' }], api2)[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'icoballs3d', id: 'ib3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 316, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((x) => x.ok === false), '3D 分支拒绝 2D 命令');
}

section('八、协议两侧一致性与 2D 隔离');
assert(BOARD3D_ICOBALLS_PROMPT_OPS.length === 1 && BOARD3D_ICOBALLS_PROMPT_OPS[0] === 'icoballs3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_ICOBALLS_PROMPT.includes('icoballs3d') && BOARD3D_ICOBALLS_PROMPT.includes('R²+3r²=4ρ²'), '提示词含命令与恒等式口径');
assert(BOARD3D_ICOBALLS_PROMPT.includes('√(10+2√5)a/4') && BOARD3D_ICOBALLS_PROMPT.includes('(1+√5)a/4'), '提示词含 R/ρ 口径');
assert(isIcoballs3DIntent('画正二十面体三球切接') && isIcoballs3DIntent('正二十面体外接球和内切球'), '专属意图词命中');
assert(isIcoballs3DIntent('正二十面体棱切球半径') && isIcoballs3DIntent('R²+3r²=4ρ²'), '专属词与恒等式命中');
assert(isIcoballs3DIntent('icoballs3d 画三球'), '英文意图命中');
assert(!isIcoballs3DIntent('画正方体三球切接') && !isIcoballs3DIntent('画正四面体三球') && !isIcoballs3DIntent('画正八面体三球'), 'D69/D71/D72 三球不误命中');
assert(!isIcoballs3DIntent('画正二十面体截面') && !isIcoballs3DIntent('画一个正二十面体'), '截面与普通正多面体不误命中');
assert(!isIcoballs3DIntent('画三角形内切圆外接圆') && !isIcoballs3DIntent('正方形内切圆半径比'), '2D 内外接圆不命中');
assert(!isIcoballs3DIntent('x'.repeat(600) + '正二十面体三球'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '正二十面体三球切接') === '3d', '后端 detect3d 命中 D75');
assert(resolveBoardMode({ detect3d: true }, '画三角形内切圆') === '2d', '后端 2D 意图仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '正二十面体三球') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '正二十面体三球') === '2d', '未显式 detect3d 不改 2D 默认');

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_ICOBALLS_PROMPT') > np.lastIndexOf('BOARD3D_PRISMATOID_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'icoballs3d'"), '命令面板登记 icoballs3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 115 ops')), '注册表注释随 77 条更新');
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
