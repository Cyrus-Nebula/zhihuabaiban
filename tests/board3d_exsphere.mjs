/**
 * 四面体内切球/旁切球与内心/旁心（exsphere3d · D73）无头回归。
 *
 * 覆盖：常量与历史契约、exsphere3DGeometry（默认正四面体 r=√6/6、旁切球 rᵢ=2r、
 *       V=2√2/3、S=4√3，直角单位四面体 V=1/6 与四旁切球精确值，内心/旁心到面
 *       距离、内外侧定向、体积分解 V=S·r/3=(S−2Sᵢ)·rᵢ/3、重心重建、正四面体 rᵢ=2r、
 *       缩放/平移/数字字符串/显式 points、脏输入与共面退化原子拒绝）、
 *       resolveExsphere3D（开关组合、标注、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_exsphere.mjs
 */
import {
  BOARD3D_EXSPHERE_PROMPT, BOARD3D_EXSPHERE_PROMPT_OPS,
  isExsphere3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_EXSPHERE_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  EX3D_LENGTH_MIN, EX3D_LENGTH_MAX, EX3D_LENGTH_DEFAULT,
  EX3D_SEGMENTS_MIN, EX3D_SEGMENTS_MAX, EX3D_SEGMENTS_DEFAULT,
  EX3D_VERTEX_SIZE_MIN, EX3D_VERTEX_SIZE_MAX, EX3D_VERTEX_SIZE_DEFAULT,
  EX3D_DEFAULT_CENTER, EX3D_IN_COLOR, EX3D_EX_COLORS, EX3D_FACE_IDS, EX3D_EDGE_INDEX,
  num, parseEX3Point, regularTetraVertices, exsphere3DGeometry, resolveExsphere3D,
} from '../js/board3d-exsphere.js';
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
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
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
assert(BOARD3D_ALL_CMDS.length >= 73 && BOARD3D_ALL_CMDS[72] === 'exsphere3d', 'canonical 注册表第 73 条为 exsphere3d');
assert(BOARD3D_ALL_CMDS[71] === 'octaballs3d' && BOARD3D_ALL_CMDS[70] === 'tetraballs3d' && BOARD3D_ALL_CMDS[68] === 'cubeballs3d', 'D69/D71/D72 末条仍保留、仅追加');
assert(BOARD3D_EXSPHERE_OPS.length === 1 && BOARD3D_EXSPHERE_OPS[0] === 'exsphere3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('exsphere3d')), '新命令未并入任何历史冻结前缀');
assert(EX3D_LENGTH_MIN === 0.2 && EX3D_LENGTH_MAX === 20 && EX3D_LENGTH_DEFAULT === 2, '棱长边界与默认');
assert(EX3D_SEGMENTS_MIN === 8 && EX3D_SEGMENTS_MAX === 48 && EX3D_SEGMENTS_DEFAULT === 16, '大圆分段边界与默认');
assert(EX3D_VERTEX_SIZE_MIN === 0.01 && EX3D_VERTEX_SIZE_MAX === 1 && EX3D_VERTEX_SIZE_DEFAULT === 0.08, '小球边界与默认');
assert(vecApprox(EX3D_DEFAULT_CENTER, [0, 0, 0]), '默认中心');
assert(EX3D_EX_COLORS.length === 4 && new Set(EX3D_EX_COLORS).size === 4, '四旁切球配色互不相同');
assert(EX3D_FACE_IDS.length === 4 && EX3D_FACE_IDS.every((f) => f.length === 3), '四个三角面索引');
assert(EX3D_EDGE_INDEX.length === 6, '四面体 6 条棱');
assert(num('1.5') === 1.5 && num('abc') === null && num(NaN) === null, 'num 严格有限数');
assert(vecApprox(parseEX3Point(['1', '0', '0']), [1, 0, 0]) && parseEX3Point([1, 2]) === null, '点解析');
const V0 = regularTetraVertices(2, [0, 0, 0]);
assert(V0.length === 4 && V0.every((p) => approx(dist(p, [0, 0, 0]), Math.sqrt(6) / 2, 1e-9)), '生成正四面体顶点到中心 √6a/4');
assert(EX3D_EDGE_INDEX.every(([i, j]) => approx(dist(V0[i], V0[j]), 2, 1e-9)), '生成顶点六棱等长 2');

section('二、几何解：默认正四面体 r=√6/6、旁切球 rᵢ=2r');
const g = exsphere3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(approx(g.volume, 2 * Math.SQRT2 / 3, 1e-9) && approx(g.surface, 4 * Math.sqrt(3), 1e-9), '默认 V=2√2/3、S=4√3');
assert(approx(g.r, Math.sqrt(6) / 6, 1e-9), '内切球 r=√6a/12=√6/6');
assert(g.areas.length === 4 && g.areas.every((s) => approx(s, Math.sqrt(3), 1e-9)), '四面等面积 √3');
assert(g.ex.length === 4 && g.ex.every((e) => approx(e.radius, Math.sqrt(6) / 3, 1e-9)), '四旁切球 rᵢ=√6/3');
assert(g.ex.every((e) => approx(e.radius / g.r, 2, 1e-9)), '正四面体 rᵢ=2r');
assert(g.isRegular === true && g.checks.regularCheck < 1e-9, 'isRegular 与正四面体残差≈0');
assert(g.checks.inDistCheck < 1e-9 && g.checks.exDistCheck < 1e-9, '内心/旁心到面距离残差≈0');
assert(g.checks.volInCheck < 1e-9 && g.checks.volExCheck < 1e-9, '体积分解残差≈0');
assert(g.checks.reconCheck < 1e-9 && g.checks.inReconCheck < 1e-9, '重心重建残差≈0');
assert(g.ex.every((e) => e.radius > g.r && g.r > 0), 'rᵢ>r>0 排序');
assert(g.ex.every((e) => approx(e.den, 2 * Math.sqrt(3), 1e-9)), '正四面体 S−2Sᵢ=2√3');
assert(approx(g.ex[0].radius, 3 * g.volume / g.ex[0].den, 1e-9), '旁切球 rᵢ=3V/(S−2Sᵢ)');

section('三、直角单位四面体：四旁切球精确值');
const right = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
const gr = exsphere3DGeometry({ points: right });
assert(gr.ok, '直角单位四面体解成功');
assert(approx(gr.volume, 1 / 6, 1e-9) && approx(gr.surface, (3 + Math.sqrt(3)) / 2, 1e-9), 'V=1/6、S=(3+√3)/2');
assert(approx(gr.areas[0], Math.sqrt(3) / 2, 1e-9), '斜面（对原点）面积 √3/2');
assert([1, 2, 3].every((i) => approx(gr.areas[i], 0.5, 1e-9)), '三个直角面面积各 1/2');
assert(approx(gr.r, 3 * gr.volume / gr.surface, 1e-9), 'r=3V/S');
assert(approx(gr.ex[0].radius, 3 * gr.volume / (gr.surface - 2 * gr.areas[0]), 1e-9), '旁切球 0 =3V/(S−2S0)');
assert(approx(gr.ex[0].radius, 0.788675, 1e-5), '旁切球 0 ≈0.7887');
assert([1, 2, 3].every((i) => approx(gr.ex[i].radius, 0.366025, 1e-5)), '其余三旁切球 ≈0.3660');
assert(gr.isRegular === false, '非正四面体标志');
assert(gr.checks.volInCheck < 1e-9 && gr.checks.volExCheck < 1e-9, '体积分解残差≈0');
// 内心/旁心到四面的无向距离精确等于半径（faces[k].n 已定向，取绝对距离）
for (let k = 0; k < 4; k++) {
  const f = gr.faces[k];
  const A = f.A;
  assert(approx(Math.abs(dot(sub(gr.incenter, A), f.n)), gr.r, 1e-9), `内心到面 ${k} 距离=r`);
  for (const e of gr.ex) {
    assert(approx(Math.abs(dot(sub(e.center, A), f.n)), e.radius, 1e-9), `旁心 ${e.i} 到面 ${k} 距离=r${e.i}`);
  }
}

section('四、缩放 / 平移 / 数字字符串 / 显式 points');
const g4 = exsphere3DGeometry({ a: 4 });
assert(g4.ok && approx(g4.r, Math.sqrt(6) / 3, 1e-9) && approx(g4.ex[0].radius, 2 * Math.sqrt(6) / 3, 1e-9), '棱长 4 线性缩放');
assert(approx(g4.volume, 16 * Math.SQRT2 / 3, 1e-9), '缩放体积 ×8');
const gc = exsphere3DGeometry({ a: 2, center: [10, -5, 3] });
assert(gc.ok && vecApprox(gc.incenter, [10, -5, 3], 1e-9), '整体平移内心随 center');
assert(gc.ex.every((e) => approx(dist(e.center, gc.incenter), Math.sqrt(6) / 2, 1e-9)), '平移不改变旁心到内心距离（正四面体=√6a/2，a=2 得 √6/2）');
const gstr = exsphere3DGeometry({ a: '2', center: ['1', '0', '0'] });
assert(gstr.ok && approx(gstr.r, Math.sqrt(6) / 6, 1e-9), 'a/center 数字字符串入参');
const gpts = exsphere3DGeometry({ points: right.map((p) => p.map(String)) });
assert(gpts.ok && approx(gpts.volume, 1 / 6, 1e-9), 'points 数字字符串入参');
const gp0 = exsphere3DGeometry({ p0: right[0], p1: right[1], p2: right[2], p3: right[3] });
assert(gp0.ok && approx(gp0.volume, 1 / 6, 1e-9), 'p0~p3 逐个入参');

section('五、脏输入与退化原子拒绝');
assert(!exsphere3DGeometry({ a: 0.1 }).ok && !exsphere3DGeometry({ a: 21 }).ok, 'a 越界拒绝');
assert(!exsphere3DGeometry({ center: [1, 2] }).ok && !exsphere3DGeometry({ center: ['x', 0, 0] }).ok, 'center 非法拒绝');
assert(!exsphere3DGeometry(null).ok && !exsphere3DGeometry([]).ok, '空入参拒绝');
assert(!exsphere3DGeometry({ a: 'abc' }).ok, 'a 非数拒绝');
assert(!exsphere3DGeometry({ points: [[0, 0, 0], [1, 0, 0], [0, 1, 0]] }).ok, 'points 非四点拒绝');
assert(!exsphere3DGeometry({ points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], ['x', 0, 0]] }).ok, 'points 非法顶点拒绝');
assert(!exsphere3DGeometry({ points: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0]] }).ok, '四点共面拒绝');
assert(!exsphere3DGeometry({ points: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 0]] }).ok, '重合顶点退化拒绝');

section('六、图元解析：开关 / 标注 / 样式 / id');
const r0 = resolveExsphere3D({});
assert(r0.ok, '默认图元解析成功');
assert(r0.meta.segmentCount === 251 && r0.meta.pointCount === 5 && r0.meta.labelCount === 7 && r0.meta.itemCount === 263, '默认 251 线段/5 点/7 标签/263 图元');
assert(r0.items.every((it) => it.id && it.type && Array.isArray(it.pos) && it.pos.length === 3), '每个图元 id/type/pos 合法');
assert(new Set(r0.items.map((it) => it.id)).size === r0.items.length, '图元 id 无重复');
assert(r0.meta.greatCircleCount === 15, '内切球 3 + 四旁切球 12 = 15 个大圆');
assert(r0.items.some((it) => it.text.includes('r=3V/S')) && r0.items.some((it) => it.text.includes('r0=3V/(S−2S0)')), 'r/rᵢ 读数存在');
assert(r0.items.some((it) => it.text.includes('正四面体：旁切球 r旁=2r')), '正四面体 2r 读数存在');
assert(r0.meta.isRegular && approx(r0.meta.r, Math.sqrt(6) / 6), 'meta 正则标志与 r');
assert(r0.meta.exRadii.length === 4 && approx(r0.meta.exRadii[0], Math.sqrt(6) / 3), 'meta 四旁切球半径');
assert(r0.meta.ratio.every((x) => x === 2), 'meta 半径比 [2,2,2,2]');
assert(r0.meta.inDistCheck === 0 && r0.meta.volInCheck === 0 && r0.meta.volExCheck === 0, 'meta 守恒残差 0');
const rNoLb = resolveExsphere3D({ asReadouts: false });
assert(rNoLb.ok && rNoLb.meta.labelCount === 0, '关闭读数：标签 0');
const rNoEx = resolveExsphere3D({ asEx: false });
assert(rNoEx.ok && rNoEx.meta.greatCircleCount === 3 && rNoEx.meta.segmentCount === 59, '关闭旁切球：6 棱+内切球 48+5 半径=59');
const rNoIn = resolveExsphere3D({ asIn: false });
assert(rNoIn.ok && rNoIn.meta.greatCircleCount === 12 && rNoIn.meta.segmentCount === 203, '关闭内切球：6+192+5=203');
const rMin = resolveExsphere3D({ segments: 8 });
assert(rMin.ok && rMin.meta.segmentCount === 6 + 3 * 8 + 12 * 8 + 5, 'segments=8 → 线段 6+24+96+5=131');
const rStyle = resolveExsphere3D({ tetraColor: '#abc', inColor: '#123456', centerColor: '#777', radiusColor: '#888', labelColor: '#f00', opacity: 0.5, vertexSize: 0.2, exColors: ['#111111', '#222222', '#333333', '#444444'] });
assert(rStyle.ok && rStyle.meta.tetraColor === '#abc' && rStyle.meta.inColor === '#123456' && rStyle.meta.opacity === 0.5 && rStyle.meta.vertexSize === 0.2, '颜色/透明度/点大小');
assert(rStyle.meta.exColors[0] === '#111111' && rStyle.meta.exColors[3] === '#444444', '自定义四旁切球配色');
const state = { objects: [{ id: 'ex3d' }, { id: 'ex3d_2' }] };
const rAvoid = resolveExsphere3D({ id: 'ex3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'ex3d' || it.id === 'ex3d_2'), 'state id 避让');
assert(JSON.stringify(state) === JSON.stringify({ objects: [{ id: 'ex3d' }, { id: 'ex3d_2' }] }), 'state 未被修改');
const longId = 'e'.repeat(64);
const rLong = resolveExsphere3D({ id: longId });
assert(rLong.ok && rLong.items.every((it) => it.id.length <= 64), '64 字符 id 合法');
const rRight = resolveExsphere3D({ points: right });
assert(rRight.ok && !rRight.meta.isRegular && rRight.meta.labelCount === 6, '任意四面体无 2r 标签（标签 6）');

section('七、命令原子拒绝');
const rejects = [
  null, [], { id: 'bad id' }, { id: 'x'.repeat(65) },
  { a: 0.1 }, { a: 21 }, { vertexSize: 0 }, { vertexSize: 2 },
  { segments: 4 }, { segments: 100 }, { segments: 12.5 },
  { asIn: 'true' }, { asEx: 1 }, { asReadouts: 0 }, { opacity: 'abc' },
  { tetraColor: 'red' }, { labelColor: '#zzzzzz' }, { inColor: 123 },
  { exColors: ['#111', '#222', '#333'] }, { exColors: '#aaa' },
  { asIn: false, asEx: false },
  { points: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0]] },
];
for (const c of rejects) assert(resolveExsphere3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('八、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'exsphere3d', id: 'ex3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'exsphere3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 263 && added.length === 263, '执行器落地 263 图元');
  assert(approx(rs[0].meta.r, Math.sqrt(6) / 6) && approx(rs[0].meta.exRadii[0], Math.sqrt(6) / 3), '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'exsphere3d', id: 'ex3d' }, { op: 'exsphere3d', id: 'ex3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  const rs3 = applyBoard3DCommands([{ op: 'exsphere3d', id: 'ex3d' }], api2);
  assert(rs3[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'exsphere3d', id: 'ex3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 263, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((r) => r.ok === false), '3D 分支拒绝 2D 命令');
}

section('九、协议两侧一致性与 2D 隔离');
assert(BOARD3D_EXSPHERE_PROMPT_OPS.length === 1 && BOARD3D_EXSPHERE_PROMPT_OPS[0] === 'exsphere3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_EXSPHERE_PROMPT.includes('exsphere3d') && BOARD3D_EXSPHERE_PROMPT.includes('rᵢ=3V/(S−2Sᵢ)'), '提示词含命令与旁切球半径口径');
assert(BOARD3D_EXSPHERE_PROMPT.includes('rᵢ=2r') && BOARD3D_EXSPHERE_PROMPT.includes('V=S·r/3'), '提示词含 2r 与体积分解口径');
assert(isExsphere3DIntent('画四面体旁切球') && isExsphere3DIntent('四面体内切球与旁切球'), '专属意图词命中');
assert(isExsphere3DIntent('正四面体旁切球半径是内切球两倍'), '正四面体 2r 意图命中');
assert(isExsphere3DIntent('求四面体的旁心'), '四面体旁心意图命中');
assert(!isExsphere3DIntent('画三角形旁心') && !isExsphere3DIntent('画三角形旁切圆'), '2D 旁心/旁切圆不命中');
assert(!isExsphere3DIntent('画一个圆的内切圆') && !isExsphere3DIntent('画正方形'), '2D 内切圆/正方形不命中');
assert(!isExsphere3DIntent('画正四面体三球切接') && !isExsphere3DIntent('画正方体三球切接'), 'D71/D69 三球切接不误命中');
assert(!isExsphere3DIntent('画正八面体三球切接'), 'D72 正八面体三球不误命中');
assert(!isExsphere3DIntent('x'.repeat(600) + '四面体旁切球'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '四面体旁切球') === '3d', '后端 detect3d 命中四面体旁切球');
assert(resolveBoardMode({ detect3d: true }, '画三角形旁切圆') === '2d', '后端 2D 意图仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '四面体旁切球') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '四面体旁切球') === '2d', '未显式 detect3d 不改 2D 默认');

section('十、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_EXSPHERE_PROMPT') > np.lastIndexOf('BOARD3D_OCTABALLS_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'exsphere3d'"), '命令面板登记 exsphere3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 107 ops')), '注册表注释随 77 条更新');
}
{
  // 硬约束：旧大角 SDK 路径与 appId 仍在、未破坏
  const ed = read('js/editor.js');
  const cfg = read('js/config.js');
  const wb = read('js/workbench.js');
  assert(ed.includes('@dajiaoai/algeo-sdk') || ed.includes('algeo'), 'editor.js 大角 SDK 引用仍在');
  assert(cfg.includes('appId'), 'config.js appId 配置仍在');
  assert(wb.includes('editor.html') || wb.includes('appId'), 'workbench.js 旧 3D 路由仍在');
}

console.log(`\n通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exit(1);
