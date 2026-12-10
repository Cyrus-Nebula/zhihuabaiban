/**
 * 球面三角形与球面盈余命令（sphericaltriangle3d · D61）无头回归。
 *
 * 覆盖：常量与历史契约、sphericalTriangle3DGeometry（默认八分之一球面、
 *       Girard 面积、L'Huilier 双算、半径缩放、球心平移、数字字符串、退化拒绝）、
 *       sphericalTriangle3DArcs / sphericalTriangle3DRings（球面/大圆平面守恒、端点精确）、
 *       resolveSphericalTriangle3D（开关组合、标注、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_sphericaltriangle.mjs
 */
import {
  BOARD3D_SPHERICALTRIANGLE_PROMPT, BOARD3D_SPHERICALTRIANGLE_PROMPT_OPS,
  isSphericaltriangle3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_SPHERICALTRIANGLE_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  SPHERICALTRIANGLE3D_RADIUS_MIN, SPHERICALTRIANGLE3D_RADIUS_MAX, SPHERICALTRIANGLE3D_RADIUS_DEFAULT,
  SPHERICALTRIANGLE3D_SEGMENTS_MIN, SPHERICALTRIANGLE3D_SEGMENTS_MAX, SPHERICALTRIANGLE3D_SEGMENTS_DEFAULT,
  SPHERICALTRIANGLE3D_VERTEX_SIZE_DEFAULT, SPHERICALTRIANGLE3D_MAX_SEGMENTS,
  SPHERICALTRIANGLE3D_DEFAULT_CENTER, SPHERICALTRIANGLE3D_DEFAULT_A,
  SPHERICALTRIANGLE3D_DEFAULT_B, SPHERICALTRIANGLE3D_DEFAULT_C,
  num, parseSphericalTrianglePoint, sphericalTriangle3DGeometry,
  sphericalTriangle3DArcs, sphericalTriangle3DRings, resolveSphericalTriangle3D,
} from '../js/board3d-sphericaltriangle.js';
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
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('一、常量与历史契约（7~60 条逐字不变）');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 61 && BOARD3D_ALL_CMDS[60] === 'sphericaltriangle3d', 'canonical 注册表第 61 条为 sphericaltriangle3d');
assert(BOARD3D_SPHERICALTRIANGLE_OPS.length === 1 && BOARD3D_SPHERICALTRIANGLE_OPS[0] === 'sphericaltriangle3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('sphericaltriangle3d')), '新命令未并入任何历史冻结前缀');
assert(SPHERICALTRIANGLE3D_RADIUS_MIN === 0.01 && SPHERICALTRIANGLE3D_RADIUS_MAX === 10000 && SPHERICALTRIANGLE3D_RADIUS_DEFAULT === 1, '半径边界与默认值');
assert(SPHERICALTRIANGLE3D_SEGMENTS_MIN === 8 && SPHERICALTRIANGLE3D_SEGMENTS_MAX === 512 && SPHERICALTRIANGLE3D_SEGMENTS_DEFAULT === 48, '采样段数边界与默认值');
assert(SPHERICALTRIANGLE3D_VERTEX_SIZE_DEFAULT === 0.1 && SPHERICALTRIANGLE3D_MAX_SEGMENTS === 4096, '小球默认与线段上限');
assert(vecApprox(SPHERICALTRIANGLE3D_DEFAULT_CENTER, [0, 0, 0]) && vecApprox(SPHERICALTRIANGLE3D_DEFAULT_A, [1, 0, 0]) && vecApprox(SPHERICALTRIANGLE3D_DEFAULT_B, [0, 1, 0]) && vecApprox(SPHERICALTRIANGLE3D_DEFAULT_C, [0, 0, 1]), '默认球心与三顶点');
assert(num('1.5') === 1.5 && num('abc') === null && num(NaN) === null, 'num 严格有限数');
assert(vecApprox(parseSphericalTrianglePoint(['1', '0', '0']), [1, 0, 0]) && parseSphericalTrianglePoint([1, 2]) === null, '点解析');

section('二、几何解：八分之一球面 / Girard / L-Huilier / 缩放 / 平移');
const O = [0, 0, 0], R = 1, A = [1, 0, 0], B = [0, 1, 0], C = [0, 0, 1];
const g = sphericalTriangle3DGeometry(O, R, A, B, C);
assert(g.ok, '默认几何解成功');
assert(approx(approx(g.angles.A, Math.PI / 2, 1e-9) && approx(g.angles.B, Math.PI / 2, 1e-9) ? g.angles.C : -1, Math.PI / 2, 1e-9), '三内角 ∠A=∠B=∠C=90°');
assert(approx(g.excess, Math.PI / 2, 1e-9), '球面盈余 E=π/2');
assert(approx(g.area, Math.PI / 2, 1e-9) && approx(g.area, R * R * g.excess, 1e-9), '面积 S=R²E=π/2');
assert(approx(g.perimeter, 3 * Math.PI / 2, 1e-9) && approx(g.perimeter, R * (g.theta.AB + g.theta.BC + g.theta.CA), 1e-9), '周长 L=3π/2 且与 R·Σθ 一致');
assert(approx(g.excessCheck, g.excess, 1e-6), 'L\'Huilier 双算与 Girard 一致');
assert(approx(g.chords.AB, Math.SQRT2, 1e-9) && approx(g.chords.BC, Math.SQRT2, 1e-9) && approx(g.chords.CA, Math.SQRT2, 1e-9), '三条空间弦长均为 √2');
assert(approx(g.s, 3 * Math.PI / 4, 1e-9), '半周长 s=3π/4');
const g2 = sphericalTriangle3DGeometry(O, 2, [2, 0, 0], [0, 2, 0], [0, 0, 2]);
assert(g2.ok && approx(g2.excess, Math.PI / 2, 1e-9), '半径 2：球面盈余 E 不变');
assert(g2.ok && approx(g2.area, 2 * Math.PI, 1e-9) && approx(g2.perimeter, 3 * Math.PI, 1e-9), '半径 2：面积随 R² 放大、周长随 R 线性放大');
const gOff = sphericalTriangle3DGeometry([10, 0, 0], 1, [11, 0, 0], [10, 1, 0], [10, 0, 1]);
assert(gOff.ok && approx(gOff.excess, Math.PI / 2, 1e-9) && approx(gOff.area, Math.PI / 2, 1e-9), '球心平移后 E 与 S 不变');
const gs = sphericalTriangle3DGeometry(O, 1, ['1', '0', '0'], ['0', '1', '0'], ['0', '0', '1']);
assert(gs.ok && approx(gs.excess, Math.PI / 2, 1e-9), '点坐标数字字符串');
const gNeg = sphericalTriangle3DGeometry(O, 1, [1, 0, 0], [0, 1, 0], [0, 0, -1]);
assert(gNeg.ok && approx(gNeg.excess, Math.PI / 2, 1e-9), '跨负轴的八分之一球面同样 E=π/2');
const gSkew = sphericalTriangle3DGeometry(O, 1, [1, 0, 0], [0, 1, 0], [0.5, 0.5, Math.SQRT1_2]);
assert(gSkew.ok && gSkew.excess > 0 && approx(gSkew.area, gSkew.excess, 1e-9) && approx(gSkew.excessCheck, gSkew.excess, 1e-6), '一般斜球面三角形双算一致');

section('三、脏输入原子拒绝');
assert(!sphericalTriangle3DGeometry(O, 1, [1, 0, 0], [1, 0, 0], [0, 0, 1]).ok, 'A、B 重合拒绝');
assert(!sphericalTriangle3DGeometry(O, 1, [1, 0, 0], [0, 1, 0], [-1, 0, 0]).ok, 'C、A 对径拒绝');
assert(!sphericalTriangle3DGeometry(O, 1, [2, 0, 0], [0, 1, 0], [0, 0, 1]).ok, 'A 不在球面拒绝');
assert(!sphericalTriangle3DGeometry(O, 1, [0, 0, 0], [0, 1, 0], [0, 0, 1]).ok, 'A 在球心拒绝');
assert(!sphericalTriangle3DGeometry(O, 1, [1, 0, 0], [-0.5, Math.sqrt(3) / 2, 0], [-0.5, -Math.sqrt(3) / 2, 0]).ok, '赤道 120° 大圆退化拒绝');
assert(!sphericalTriangle3DGeometry(O, 1, [1, 0, 0], [0, 1, 0], [0.6, 0.8, 0]).ok, '三点落在赤道上（内角退化）拒绝');

section('四、劣弧 / 完整大圆守恒');
const arcs = sphericalTriangle3DArcs(g, 48);
assert(arcs.length === 3 && arcs.every((a) => a.length === 49), '三条劣弧各 49 点');
assert(vecApprox(arcs[0][0], A, 5e-3) && vecApprox(arcs[0][48], B, 5e-3), 'AB 劣弧端点精确');
assert(vecApprox(arcs[1][0], B, 5e-3) && vecApprox(arcs[1][48], C, 5e-3), 'BC 劣弧端点精确');
assert(vecApprox(arcs[2][0], C, 5e-3) && vecApprox(arcs[2][48], A, 5e-3), 'CA 劣弧端点精确');
assert(arcs.every((a) => a.every((p) => approx(len(sub(p, O)), R, 5e-3))), '三条劣弧所有点恒在球面');
const normals = [g.sides.AB.n, g.sides.BC.n, g.sides.CA.n];
assert(arcs.every((a, i) => a.every((p) => Math.abs(dot(normals[i], sub(p, O))) <= 5e-3)), '三条劣弧各恒在对应大圆平面');
const rings = sphericalTriangle3DRings(g, 48);
assert(rings.length === 3 && rings.every((r) => r.length === 48), '三条完整大圆各 48 点');
assert(rings.every((r) => r.every((p) => approx(len(sub(p, O)), R, 5e-3))), '完整大圆恒在球面');

section('五、图元解析：开关 / 标注 / 样式 / id');
const r0 = resolveSphericalTriangle3D({});
assert(r0.ok, '默认图元解析成功');
assert(r0.meta.angleA === 90 && r0.meta.angleB === 90 && r0.meta.angleC === 90 && r0.meta.angleSum === 270, 'meta 三内角与内角和 270°');
assert(r0.meta.excessDeg === 90 && approx(r0.meta.area, Math.PI / 2, 1e-3) && approx(r0.meta.perimeter, 3 * Math.PI / 2, 1e-3), 'meta 盈余/面积/周长读数正确');
assert(approx(r0.meta.areaCheck, r0.meta.area, 1e-3), 'meta 面积双算读数一致');
assert(r0.meta.segmentCount === 150 && r0.meta.arcCount === 144 && r0.meta.wireCount === 0 && r0.meta.pointCount === 4 && r0.meta.labelCount === 4, '默认 150 线（144 劣弧+6 弦半径）、4 点、4 标签');
assert(r0.items.every((it) => it.id && it.type && Array.isArray(it.pos) && it.pos.length === 3), '每个图元 id/type/pos 合法');
assert(new Set(r0.items.map((it) => it.id)).size === r0.items.length, '图元 id 全局唯一');
const r1 = resolveSphericalTriangle3D({ asWire: true, segments: 8, asChords: false, asRadii: false, asPoints: false, labelAngles: false, labelArea: false, labelExcess: true, labelPerimeter: true });
assert(r1.ok && r1.meta.segmentCount === 48 && r1.meta.wireCount === 24 && r1.meta.arcCount === 24 && r1.meta.labelCount === 2, '完整大圆 + 劣弧开关与 8 段生效');
const labels1 = r1.items.filter((it) => it.type === 'label').map((it) => it.text);
assert(labels1.some((t) => t.startsWith('E=')) && labels1.some((t) => t.startsWith('L=')) && !labels1.some((t) => t.startsWith('∠')), '标签开关内容正确');
const labels0 = r0.items.filter((it) => it.type === 'label').map((it) => it.text);
assert(labels0.some((t) => t.startsWith('∠A=')) && labels0.some((t) => t.startsWith('∠B=')) && labels0.some((t) => t.startsWith('∠C=')) && labels0.some((t) => t.startsWith('S=R²E=')), '默认三类内角与面积标签齐全');
const r2 = resolveSphericalTriangle3D({ asWire: false, asArcs: false, asChords: false, asRadii: false, asPoints: false, labelAngles: false, labelArea: false, labelExcess: false, labelPerimeter: false });
assert(r2.ok === false, '九个输出开关全关原子拒绝');
const r3 = resolveSphericalTriangle3D({ color: '#111111', arcColor: '#222222', labelColor: '#333333', opacity: '0.8' });
assert(r3.ok && r3.meta.color === '#111111' && r3.meta.arcColor === '#222222' && r3.meta.labelColor === '#333333' && approx(r3.meta.opacity, 0.8, 1e-9), '样式覆盖生效');
const r4 = resolveSphericalTriangle3D({ color: '#111111', arcColor: '#222222' });
assert(r4.ok && r4.items.some((it) => it.type === 'line' && it.color === '#222222'), '劣弧使用独立弧色');
const r5 = resolveSphericalTriangle3D({ segments: 8, vertexSize: 0.25, id: 'myst' });
assert(r5.ok && r5.meta.segments === 8 && r5.items.every((it) => it.id.startsWith('myst')), 'segments / vertexSize / id 前缀生效');
{
  const longId = 'x'.repeat(64);
  const r6 = resolveSphericalTriangle3D({ id: longId, asPoints: true });
  assert(r6.ok && r6.items.every((it) => it.id.length <= 64), '64 字符长 id 不死循环且不超长');
}
{
  const st = { objects: [{ id: 'st3d' }, { id: 'st3d_abarc0' }] };
  const r7 = resolveSphericalTriangle3D({}, st);
  assert(r7.ok && r7.items.every((it) => it.id !== 'st3d' && it.id !== 'st3d_abarc0'), '按 state 现有 id 自动避让');
}
for (const c of [
  { id: 'bad id' }, { id: 123 }, { radius: 0 }, { radius: 10001 }, { radius: 'x' },
  { segments: 4 }, { segments: 513 }, { segments: 10.5 }, { segments: 'x' },
  { vertexSize: 0 }, { vertexSize: 2 }, { vertexSize: 'x' },
  { center: [1, 2] }, { a: [1, 2] }, { b: 'x' }, { c: [0, 0] },
  { a: [2, 0, 0] }, { a: [1, 0, 0], b: [1, 0, 0] },
  { asArcs: 'yes' }, { labelArea: 1 }, { opacity: 'bad' },
]) assert(resolveSphericalTriangle3D(c).ok === false, 'resolve 拒绝 ' + JSON.stringify(c));
assert(resolveSphericalTriangle3D({ color: 123 }).ok && resolveSphericalTriangle3D({ color: 123 }).meta.color === '#4f6bed', '非法颜色按项目惯例回退默认色');
assert(resolveSphericalTriangle3D(null).ok === false && resolveSphericalTriangle3D([]).ok === false, '非对象命令拒绝');
{
  const cmd = { radius: 2, a: [2, 0, 0] };
  const st = { objects: [{ id: 'a' }] };
  const cmd0 = JSON.stringify(cmd), st0 = JSON.stringify(st);
  resolveSphericalTriangle3D(cmd, st);
  assert(JSON.stringify(cmd) === cmd0 && JSON.stringify(st) === st0, 'resolve 全程只读入参');
}

section('六、执行器集成');
{
  const added = [];
  const api = { add: (o) => { added.push(o); return true; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sphericaltriangle3d' }], api);
  assert(res.length === 1 && res[0].ok && res[0].count === added.length, '执行器逐项落地');
  assert([...new Set(added.map((o) => o.type))].sort().join(',') === 'label,line,point', 'line + point + label 三类图元');
  assert(res[0].meta && approx(res[0].meta.area, Math.PI / 2, 1e-3) && res[0].meta.excessDeg === 90, '执行器回传读数 meta');
}
{
  const api = { add: () => true, getState: () => ({ objects: [{ id: 'st3d' }] }) };
  const res = applyBoard3DCommands([{ op: 'sphericaltriangle3d', id: 'st3d' }], api);
  assert(res[0].ok && res[0].created.every((c) => c.id !== 'st3d'), 'getState 已有 id 时避让');
}
{
  const api = { add: () => true, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'sphericaltriangle3d' }], api)[0].ok, 'getState 抛错降级为空场景、整批不中断');
}
{
  const api = { add: () => null, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sphericaltriangle3d' }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length > 0, 'api.add 失败分项回报');
}
{
  const res = applyBoard3DCommands([{ op: 'point', x: 1, y: 2 }], { add: () => true, getState: () => ({}) });
  assert(res[0].ok === false && /3D 分支/.test(res[0].error), '2D 命令在 3D 执行器被拒绝');
}

section('七、协议两侧一致性与 2D 隔离');
assert(BOARD3D_SPHERICALTRIANGLE_PROMPT_OPS.length === 1 && BOARD3D_SPHERICALTRIANGLE_PROMPT_OPS[0] === 'sphericaltriangle3d', '提示词 OPS 常量一致');
assert(BOARD3D_SPHERICALTRIANGLE_PROMPT.includes('sphericaltriangle3d') && BOARD3D_SPHERICALTRIANGLE_PROMPT.includes('S=R²·E') && BOARD3D_SPHERICALTRIANGLE_PROMPT.includes('tan(E/4)'), '提示词含命令与核心公式');
assert(isSphericaltriangle3DIntent('球面上三点的三角形面积') && isSphericaltriangle3DIntent('球面盈余') && isSphericaltriangle3DIntent('球面三角形内角和') && isSphericaltriangle3DIntent('球面上三点围成的三角形'), '球面三角形专属词识别');
assert(!isSphericaltriangle3DIntent('三角形面积') && !isSphericaltriangle3DIntent('内角和180度') && !isSphericaltriangle3DIntent('海伦公式') && !isSphericaltriangle3DIntent('圆周长'), '2D 三角形/圆/面积不误切');
assert(!isSphericaltriangle3DIntent(''), '空串不误判');
assert(resolveBoardMode({ detect3d: true }, '球面三角形面积') === '3d', 'detect3d + 球面三角形意图 → 3D');
assert(resolveBoardMode({ detect3d: true }, '三角形面积') === '2d', 'detect3d + 2D 三角形面积仍 2D');
assert(resolveBoardMode({ message: '画球面三角形' }, '画球面三角形') === '2d', '未显式 detect3d 保持 2D 主干');

section('八、协作铁律与硬约束静态复核');
{
  const headPrompt = readHead('ai/board-prompt.js');
  const nowPrompt = read('ai/board-prompt.js');
  assert(nowPrompt.startsWith(headPrompt), '共享提示词文件对 HEAD 纯追加、零覆盖');
  assert(nowPrompt.lastIndexOf('BOARD3D_SPHERICALTRIANGLE_PROMPT') > nowPrompt.lastIndexOf('BOARD3D_GREATCIRCLE_PROMPT'), '新段追加在既有段之后');
  assert(nowPrompt.includes('BOARD_SYSTEM_PROMPT'), '2D 主干仍在');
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
  assert(n.join('\n').includes("n:'sphericaltriangle3d'"), '命令面板含新命令');
  assert(n.join('\n').includes('"three": "./libs/three/three.module.min.js"'), '本地 Three.js 引用未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
}
for (const f of ['editor.html', 'js/editor.js', 'js/workbench.js', 'js/board.js', 'js/executor.js']) {
  assert(readHead(f) === read(f), `${f} 本轮零改动（旧 appId 路径与 2D 主干保留）`);
}
{
  const list = read('docs/3D画板回归用例清单.md');
  assert(list.includes('D60') && list.includes('greatcircle3d'), '回归清单已登记 D60');
  assert(list.includes('D61') && list.includes('sphericaltriangle3d'), '回归清单已登记 D61');
}

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
