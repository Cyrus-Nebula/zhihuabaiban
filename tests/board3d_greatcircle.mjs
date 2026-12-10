/**
 * 球面两点大圆与球面最短距离命令（greatcircle3d · D60）无头回归。
 *
 * 覆盖：常量与历史契约、greatcircle3DGeometry（默认 θ=π/2、对径、重合、
 *       缩放、数字字符串、球面点校验、双算一致、脏输入拒绝）、
 *       greatcircle3DArc / greatcircle3DWire（球面/大圆平面守恒、端点精确）、
 *       resolveGreatcircle3D（开关组合、标注、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_greatcircle.mjs
 */
import {
  BOARD3D_GREATCIRCLE_PROMPT, BOARD3D_GREATCIRCLE_PROMPT_OPS,
  isGreatcircle3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_GREATCIRCLE_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  GREATCIRCLE3D_RADIUS_MIN, GREATCIRCLE3D_RADIUS_MAX, GREATCIRCLE3D_RADIUS_DEFAULT,
  GREATCIRCLE3D_SEGMENTS_MIN, GREATCIRCLE3D_SEGMENTS_MAX, GREATCIRCLE3D_SEGMENTS_DEFAULT,
  GREATCIRCLE3D_VERTEX_SIZE_DEFAULT, GREATCIRCLE3D_MAX_SEGMENTS,
  GREATCIRCLE3D_DEFAULT_CENTER, GREATCIRCLE3D_DEFAULT_A, GREATCIRCLE3D_DEFAULT_B,
  num, parseGreatcirclePoint, greatcircle3DGeometry, greatcircle3DArc,
  greatcircle3DWire, resolveGreatcircle3D,
} from '../js/board3d-greatcircle.js';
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

section('一、常量与历史契约（7~59 条逐字不变）');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 60 && BOARD3D_ALL_CMDS[59] === 'greatcircle3d', 'canonical 注册表第 60 条为 greatcircle3d');
assert(BOARD3D_GREATCIRCLE_OPS.length === 1 && BOARD3D_GREATCIRCLE_OPS[0] === 'greatcircle3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('greatcircle3d')), '新命令未并入任何历史冻结前缀');
assert(GREATCIRCLE3D_RADIUS_MIN === 0.01 && GREATCIRCLE3D_RADIUS_MAX === 10000 && GREATCIRCLE3D_RADIUS_DEFAULT === 1, '半径边界与默认值');
assert(GREATCIRCLE3D_SEGMENTS_MIN === 8 && GREATCIRCLE3D_SEGMENTS_MAX === 512 && GREATCIRCLE3D_SEGMENTS_DEFAULT === 48, '采样段数边界与默认值');
assert(GREATCIRCLE3D_VERTEX_SIZE_DEFAULT === 0.1 && GREATCIRCLE3D_MAX_SEGMENTS === 4096, '小球默认与线段上限');
assert(vecApprox(GREATCIRCLE3D_DEFAULT_CENTER, [0, 0, 0]) && vecApprox(GREATCIRCLE3D_DEFAULT_A, [1, 0, 0]) && vecApprox(GREATCIRCLE3D_DEFAULT_B, [0, 1, 0]), '默认球心与端点');
assert(num('1.5') === 1.5 && num('abc') === null && num(NaN) === null && num(Infinity) === null, 'num 严格有限数');
assert(vecApprox(parseGreatcirclePoint(['1', '0', '0']), [1, 0, 0]) && parseGreatcirclePoint([1, 2]) === null, '点解析');

section('二、几何解：默认 / 对径 / 重合 / 缩放 / 数字字符串');
const O = [0, 0, 0], R = 1, A = [1, 0, 0], B = [0, 1, 0];
const g = greatcircle3DGeometry(O, R, A, B);
assert(g.ok, '默认几何解成功');
assert(approx(g.theta, Math.PI / 2, 1e-9) && approx(g.d, Math.PI / 2, 1e-9), '默认 θ=π/2、d=π/2');
assert(approx(g.chord, Math.SQRT2, 1e-9) && approx(g.chord, 2 * R * Math.sin(g.theta / 2), 1e-9), '弦长=√2 且与公式双算一致');
assert(vecApprox(g.u, [1, 0, 0], 1e-9) && vecApprox(g.v, [0, 1, 0], 1e-9) && g.degenerate === 'none', '单位方向与法向非退化');
assert(approx(dot(g.n, g.u), 0, 1e-9) && approx(dot(g.n, g.v), 0, 1e-9), '大圆法向与两端点方向正交');
const ganti = greatcircle3DGeometry(O, R, [1, 0, 0], [-1, 0, 0]);
assert(ganti.ok && approx(ganti.theta, Math.PI, 1e-9) && approx(ganti.d, Math.PI, 1e-9) && ganti.degenerate === 'antipodal', '对径 θ=π、d=πR 退化标记');
const gsame = greatcircle3DGeometry(O, R, [1, 0, 0], [1, 0, 0]);
assert(gsame.ok && approx(gsame.theta, 0, 1e-9) && approx(gsame.d, 0, 1e-9) && gsame.degenerate === 'coincident', '重合 θ=0、d=0 退化标记');
const g2 = greatcircle3DGeometry(O, 2, [2, 0, 0], [0, 2, 0]);
assert(g2.ok && approx(g2.theta, Math.PI / 2, 1e-9) && approx(g2.d, Math.PI, 1e-9) && approx(g2.chord, 2 * Math.SQRT2, 1e-9), '半径 2：θ 不变、d 与弦长线性放大');
const gOff = greatcircle3DGeometry([10, 0, 0], 1, [11, 0, 0], [10, 1, 0]);
assert(gOff.ok && approx(gOff.theta, Math.PI / 2, 1e-9), '球心平移后 θ 不变');
const gs = greatcircle3DGeometry(O, 1, ['1', '0', '0'], ['0', '1', '0']);
assert(gs.ok && approx(gs.theta, Math.PI / 2, 1e-9), '点坐标数字字符串');

section('三、脏输入原子拒绝');
assert(!greatcircle3DGeometry(O, 1, [2, 0, 0], [0, 1, 0]).ok, 'A 不在球面拒绝');
assert(!greatcircle3DGeometry(O, 1, [1, 0, 0], [0, 0, 2]).ok, 'B 不在球面拒绝');
assert(!greatcircle3DGeometry(O, 1, [0, 0, 0], [1, 0, 0]).ok, 'A 在球心拒绝');

section('四、劣弧 / 大圆线框守恒');
const arc = greatcircle3DArc(g, 48);
assert(arc.length === 49 && vecApprox(arc[0], A, 5e-3) && vecApprox(arc[48], B, 5e-3), '劣弧 49 点、端点恰为 A、B');
assert(arc.every((p) => approx(len(sub(p, O)), R, 5e-3)), '劣弧所有点恒在球面');
assert(arc.every((p) => Math.abs(dot(g.n, sub(p, O))) <= 5e-3), '劣弧所有点恒在大圆平面');
const arcAnti = greatcircle3DArc(ganti, 48);
assert(vecApprox(arcAnti[0], [1, 0, 0], 5e-3) && vecApprox(arcAnti[48], [-1, 0, 0], 5e-3), '对径半大圆端点精确');
assert(arcAnti.every((p) => approx(len(sub(p, O)), R, 5e-3)), '对径半大圆恒在球面');
const arcSame = greatcircle3DArc(gsame, 48);
assert(arcSame.every((p) => vecApprox(p, [1, 0, 0], 5e-3)), '重合劣弧退化为一点');
const wire = greatcircle3DWire(g, 48);
assert(wire.length === 3 && wire.every((ring) => ring.length === 48), '三条正交大圆各 48 点');
assert(wire.every((ring) => ring.every((p) => approx(len(sub(p, O)), R, 5e-3))), '大圆线框恒在球面');

section('五、图元解析：开关 / 标注 / 样式 / id');
const r0 = resolveGreatcircle3D({});
assert(r0.ok, '默认图元解析成功');
assert(r0.meta.thetaDeg === 90 && approx(r0.meta.distance, Math.PI / 2, 1e-3) && approx(r0.meta.chord, Math.SQRT2, 1e-3), 'meta 读数 θ/d/弦长正确');
assert(r0.meta.segmentCount === 195 && r0.meta.wireCount === 144 && r0.meta.arcCount === 48 && r0.meta.pointCount === 3 && r0.meta.labelCount === 2, '默认 195 线 = 144 大圆 + 48 劣弧 + 3（弦+2半径），3 点 2 标签');
assert(r0.items.every((it) => it.id && it.type && Array.isArray(it.pos) && it.pos.length === 3), '每个图元 id/type/pos 合法');
assert(new Set(r0.items.map((it) => it.id)).size === r0.items.length, '图元 id 全局唯一');
const r1 = resolveGreatcircle3D({ asWire: false, asChord: false, asRadii: false, labelAngle: false, labelChord: true, labelRadius: true });
assert(r1.ok && r1.meta.segmentCount === 48 && r1.meta.wireCount === 0 && r1.meta.labelCount === 3, '仅劣弧 + 3 标签开关生效');
const labels1 = r1.items.filter((it) => it.type === 'label').map((it) => it.text);
assert(labels1.some((t) => t.startsWith('弦=')) && labels1.some((t) => t.startsWith('R=')) && !labels1.some((t) => t.startsWith('θ=')), '标签开关内容正确');
const r2 = resolveGreatcircle3D({ asWire: false, asArc: false, asChord: false, asRadii: false, asPoints: false, labelAngle: false, labelDistance: false, labelChord: false, labelRadius: false });
assert(r2.ok === false, '九个输出开关全关原子拒绝');
const r3 = resolveGreatcircle3D({ color: '#111111', arcColor: '#222222', labelColor: '#333333', opacity: '0.8' });
assert(r3.ok && r3.meta.color === '#111111' && r3.meta.arcColor === '#222222' && r3.meta.labelColor === '#333333' && approx(r3.meta.opacity, 0.8, 1e-9), '样式覆盖生效');
const r4 = resolveGreatcircle3D({ color: '#111111', arcColor: '#222222', labelColor: '#333333' });
assert(r4.ok && r4.items.some((it) => it.type === 'line' && it.color === '#222222'), '劣弧使用独立弧色');
const r5 = resolveGreatcircle3D({ segments: 8, vertexSize: 0.25, id: 'mygc' });
assert(r5.ok && r5.meta.segments === 8 && r5.meta.segmentCount === 35 && r5.items.every((it) => it.id.startsWith('mygc')), 'segments / vertexSize / id 前缀生效');
{
  const longId = 'x'.repeat(64);
  const r6 = resolveGreatcircle3D({ id: longId, asPoints: true });
  assert(r6.ok && r6.items.every((it) => it.id.length <= 64), '64 字符长 id 不死循环且不超长');
}
{
  const st = { objects: [{ id: 'gc3d' }, { id: 'gc3d_eq0' }] };
  const r7 = resolveGreatcircle3D({}, st);
  assert(r7.ok && r7.items.every((it) => it.id !== 'gc3d' && it.id !== 'gc3d_eq0'), '按 state 现有 id 自动避让');
}
for (const c of [
  { id: 'bad id' }, { id: 123 }, { radius: 0 }, { radius: 10001 }, { radius: 'x' },
  { segments: 4 }, { segments: 513 }, { segments: 10.5 }, { segments: 'x' },
  { vertexSize: 0 }, { vertexSize: 2 }, { vertexSize: 'x' },
  { center: [1, 2] }, { a: [1, 2] }, { b: 'x' }, { a: [2, 0, 0] },
  { asWire: 'yes' }, { labelDistance: 1 }, { opacity: 'bad' },
]) assert(resolveGreatcircle3D(c).ok === false, 'resolve 拒绝 ' + JSON.stringify(c));
assert(resolveGreatcircle3D({ color: 123 }).ok && resolveGreatcircle3D({ color: 123 }).meta.color === '#4f6bed', '非法颜色按项目惯例回退默认色');
assert(resolveGreatcircle3D(null).ok === false && resolveGreatcircle3D([]).ok === false, '非对象命令拒绝');
{
  const cmd = { radius: 2, a: [2, 0, 0] };
  const st = { objects: [{ id: 'a' }] };
  const cmd0 = JSON.stringify(cmd), st0 = JSON.stringify(st);
  resolveGreatcircle3D(cmd, st);
  assert(JSON.stringify(cmd) === cmd0 && JSON.stringify(st) === st0, 'resolve 全程只读入参');
}

section('六、执行器集成');
{
  const added = [];
  const api = { add: (o) => { added.push(o); return true; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'greatcircle3d' }], api);
  assert(res.length === 1 && res[0].ok && res[0].count === added.length, '执行器逐项落地');
  assert([...new Set(added.map((o) => o.type))].sort().join(',') === 'label,line,point', 'line + point + label 三类图元');
  assert(res[0].meta && approx(res[0].meta.distance, Math.PI / 2, 1e-3) && res[0].meta.thetaDeg === 90, '执行器回传读数 meta');
}
{
  const api = { add: () => true, getState: () => ({ objects: [{ id: 'gc3d' }] }) };
  const res = applyBoard3DCommands([{ op: 'greatcircle3d', id: 'gc3d' }], api);
  assert(res[0].ok && res[0].created.every((c) => c.id !== 'gc3d'), 'getState 已有 id 时避让');
}
{
  const api = { add: () => true, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'greatcircle3d' }], api)[0].ok, 'getState 抛错降级为空场景、整批不中断');
}
{
  const api = { add: () => null, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'greatcircle3d' }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length > 0, 'api.add 失败分项回报');
}
{
  const res = applyBoard3DCommands([{ op: 'point', x: 1, y: 2 }], { add: () => true, getState: () => ({}) });
  assert(res[0].ok === false && /3D 分支/.test(res[0].error), '2D 命令在 3D 执行器被拒绝');
}

section('七、协议两侧一致性与 2D 隔离');
assert(BOARD3D_GREATCIRCLE_PROMPT_OPS.length === 1 && BOARD3D_GREATCIRCLE_PROMPT_OPS[0] === 'greatcircle3d', '提示词 OPS 常量一致');
assert(BOARD3D_GREATCIRCLE_PROMPT.includes('greatcircle3d') && BOARD3D_GREATCIRCLE_PROMPT.includes('d=R·θ') && BOARD3D_GREATCIRCLE_PROMPT.includes('2R·sin(θ/2)'), '提示词含命令与核心公式');
assert(isGreatcircle3DIntent('球面两点的最短距离') && isGreatcircle3DIntent('大圆劣弧长') && isGreatcircle3DIntent('大圆航线') && isGreatcircle3DIntent('测地线长度'), '球面专属词识别');
assert(!isGreatcircle3DIntent('圆周长') && !isGreatcircle3DIntent('扇形面积') && !isGreatcircle3DIntent('两点间直线距离') && !isGreatcircle3DIntent('三角形外接圆'), '2D 圆/弧/距离不误切');
assert(!isGreatcircle3DIntent(''), '空串不误判');
assert(resolveBoardMode({ detect3d: true }, '球面两点的最短距离') === '3d', 'detect3d + 球面距离意图 → 3D');
assert(resolveBoardMode({ detect3d: true }, '圆周长') === '2d', 'detect3d + 2D 圆周长仍 2D');
assert(resolveBoardMode({ message: '画球面距离' }, '画球面距离') === '2d', '未显式 detect3d 保持 2D 主干');

section('八、协作铁律与硬约束静态复核');
{
  const headPrompt = readHead('ai/board-prompt.js');
  const nowPrompt = read('ai/board-prompt.js');
  assert(nowPrompt.startsWith(headPrompt), '共享提示词文件对 HEAD 纯追加、零覆盖');
  assert(nowPrompt.lastIndexOf('BOARD3D_GREATCIRCLE_PROMPT') > nowPrompt.lastIndexOf('BOARD3D_SECTIONPLATONIC_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'greatcircle3d'"), '命令面板含新命令');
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
  assert(list.includes('D59') && list.includes('sectionplatonic3d'), '回归清单已登记 D59');
}

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
