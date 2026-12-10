/**
 * 立体画板 planeplane3d（两平面交线与夹角，D62）无头回归。
 *
 * 覆盖：常量契约 / 点解析 / 平面定义解析 / 交线几何核心（含守恒与平行拒绝）/
 *   面片与网格 / 夹角圆弧 / resolve 全参数与原子拒绝 / executor 集成 /
 *   协议两侧一致性与 2D 隔离 / 协作铁律静态复核。
 */
import {
  BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
  BOARD3D_PLANEPLANE_OPS, applyBoard3DCommands,
} from '../js/board3d-executor.js';
import {
  PLANEPLANE3D_SIZE_MIN, PLANEPLANE3D_SIZE_MAX, PLANEPLANE3D_SIZE_DEFAULT,
  PLANEPLANE3D_GRID_MIN, PLANEPLANE3D_GRID_MAX, PLANEPLANE3D_GRID_DEFAULT,
  PLANEPLANE3D_NORMAL_LENGTH_MIN, PLANEPLANE3D_NORMAL_LENGTH_MAX, PLANEPLANE3D_NORMAL_LENGTH_DEFAULT,
  PLANEPLANE3D_ARC_RADIUS_MIN, PLANEPLANE3D_ARC_RADIUS_MAX, PLANEPLANE3D_ARC_RADIUS_DEFAULT,
  PLANEPLANE3D_ARC_SEGMENTS_MIN, PLANEPLANE3D_ARC_SEGMENTS_MAX, PLANEPLANE3D_ARC_SEGMENTS_DEFAULT,
  PLANEPLANE3D_VERTEX_SIZE_MIN, PLANEPLANE3D_VERTEX_SIZE_MAX, PLANEPLANE3D_VERTEX_SIZE_DEFAULT,
  PLANEPLANE3D_MAX_SEGMENTS, PLANEPLANE3D_PARALLEL_EPS,
  PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A,
  PLANEPLANE3D_DEFAULT_CENTER_B, PLANEPLANE3D_DEFAULT_AXIS_B,
  num, parsePlaneplanePoint, parsePlaneplaneSpec, planeplaneIntersection, planeplaneArc,
  planeplanePatches, planeplaneGridLines, resolvePlaneplane3D,
} from '../js/board3d-planeplane.js';
import {
  BOARD3D_PLANEPLANE_PROMPT, BOARD3D_PLANEPLANE_PROMPT_OPS, isPlaneplane3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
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

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条不变');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 62 && BOARD3D_ALL_CMDS[61] === 'planeplane3d', 'canonical 注册表第 62 条为 planeplane3d');
assert(BOARD3D_PLANEPLANE_OPS.length === 1 && BOARD3D_PLANEPLANE_OPS[0] === 'planeplane3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('planeplane3d')), '新命令未并入任何历史冻结前缀');
assert(PLANEPLANE3D_SIZE_MIN === 0.01 && PLANEPLANE3D_SIZE_MAX === 10000 && PLANEPLANE3D_SIZE_DEFAULT === 4, '面片尺寸边界与默认');
assert(PLANEPLANE3D_GRID_MIN === 0 && PLANEPLANE3D_GRID_MAX === 16 && PLANEPLANE3D_GRID_DEFAULT === 2, '网格边界与默认');
assert(PLANEPLANE3D_NORMAL_LENGTH_MIN === 0.01 && PLANEPLANE3D_NORMAL_LENGTH_DEFAULT === 1, '法向长度边界与默认');
assert(PLANEPLANE3D_ARC_RADIUS_DEFAULT === 1.2 && PLANEPLANE3D_ARC_SEGMENTS_MIN === 4 && PLANEPLANE3D_ARC_SEGMENTS_MAX === 128 && PLANEPLANE3D_ARC_SEGMENTS_DEFAULT === 24, '圆弧参数边界与默认');
assert(PLANEPLANE3D_VERTEX_SIZE_DEFAULT === 0.1 && PLANEPLANE3D_MAX_SEGMENTS === 4096 && PLANEPLANE3D_PARALLEL_EPS === 1e-9, '小球/上限/平行阈值');
assert(vecApprox(PLANEPLANE3D_DEFAULT_CENTER_A, [0, 0, 0]) && vecApprox(PLANEPLANE3D_DEFAULT_AXIS_A, [0, 0, 1]) && vecApprox(PLANEPLANE3D_DEFAULT_AXIS_B, [0, 1, 0]), '默认两平面 xy / xz');

section('二、纯函数：num / 点解析 / 平面定义解析');
assert(num(1.5) === 1.5 && num('2.5') === 2.5 && num('') === null && num(null) === null && num(NaN) === null && num(Infinity) === null, 'num 严格有限数');
assert(vecApprox(parsePlaneplanePoint([1, '2', 3]), [1, 2, 3]) && parsePlaneplanePoint([1, 2]) === null && parsePlaneplanePoint(['x', 2, 3]) === null, 'parsePlaneplanePoint 点解析');
{
  const A = parsePlaneplaneSpec(undefined, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A);
  assert(A && A.source === 'default' && vecApprox(A.n, [0, 0, 1]) && A.d === 0, '默认平面 spec');
  const B = parsePlaneplaneSpec({ center: [0, 0, 5], axis: 'z' }, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A);
  assert(B && vecApprox(B.n, [0, 0, 1]) && approx(B.d, 5), 'axis 字符串 + center 定面');
  const C = parsePlaneplaneSpec({ points: [[1, 0, 0], [0, 1, 0], [0, 0, 0]] }, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A);
  assert(C && C.source === 'points' && vecApprox(C.n, [0, 0, 1]) && vecApprox(C.center, [1 / 3, 1 / 3, 0]), '三点定面（z=0）');
  const D = parsePlaneplaneSpec({ points: [[0, 0, 0], [1, 0, 0], [2, 0, 0]] }, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A);
  assert(D === null, '三点共线拒绝');
  assert(parsePlaneplaneSpec({ axis: [0, 0, 0] }, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A) === null, '零向量 axis 拒绝');
  assert(parsePlaneplaneSpec({ center: [1, 2] }, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A) === null, 'center 非三元组拒绝');
  assert(parsePlaneplaneSpec({ points: [[0, 0, 0], [1, 0, 0]] }, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A) === null, 'points 非三点拒绝');
  assert(parsePlaneplaneSpec('bad', PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A) === null, 'spec 非对象拒绝');
}

section('三、planeplaneIntersection 交线几何核心');
{
  const A = parsePlaneplaneSpec(undefined, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A);
  const B = parsePlaneplaneSpec(undefined, PLANEPLANE3D_DEFAULT_CENTER_B, PLANEPLANE3D_DEFAULT_AXIS_B);
  const g = planeplaneIntersection(A, B);
  assert(g.ok && approx(g.angleDeg, 90, 1e-9) && approx(Math.abs(g.g), 0, 1e-9), '默认 xy⊥xz 夹角 90°');
  assert(vecApprox(g.point, [0, 0, 0]) && approx(Math.abs(dot(g.dir, [1, 0, 0])), 1, 1e-9), '默认交线为 x 轴、过原点');
  assert(Math.abs(dot(g.dir, A.n)) < 1e-9 && Math.abs(dot(g.dir, B.n)) < 1e-9, '交线方向垂直两法向');
  assert(Math.abs(g.checkA) < 1e-9 && Math.abs(g.checkB) === 0, '交点在两平面上守恒为 0');
  assert(approx(g.normalAngleDeg === undefined ? g.normalAngleRad * 180 / Math.PI : g.normalAngleDeg, 90, 1e-9), '法向夹角 90°');
}
{
  // z=2 与 y=3 两平面：交线 y=3,z=2，方向 ±x。
  const A = parsePlaneplaneSpec({ center: [0, 0, 2], axis: [0, 0, 1] }, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A);
  const B = parsePlaneplaneSpec({ center: [0, 3, 0], axis: [0, 1, 0] }, PLANEPLANE3D_DEFAULT_CENTER_B, PLANEPLANE3D_DEFAULT_AXIS_B);
  const g = planeplaneIntersection(A, B);
  assert(g.ok && approx(g.point[1], 3, 1e-9) && approx(g.point[2], 2, 1e-9) && approx(Math.abs(g.dir[0]), 1, 1e-9), '平移平面交点 y=3,z=2、交线平行 x');
  assert(approx(dot(A.n, g.point), A.d, 1e-9) && approx(dot(B.n, g.point), B.d, 1e-9), '交点恒在两平面');
}
{
  // 两法向夹角 45° → 平面锐角 45°（|g|=cos45）。
  const A = parsePlaneplaneSpec({ axis: [0, 0, 1] }, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A);
  const B = parsePlaneplaneSpec({ axis: [0, 1, 1] }, PLANEPLANE3D_DEFAULT_CENTER_B, PLANEPLANE3D_DEFAULT_AXIS_B);
  const g = planeplaneIntersection(A, B);
  assert(g.ok && approx(g.angleDeg, 45, 1e-3), '法向 [0,0,1] 与 [0,1,1] 平面夹角 45°');
}
{
  // 平行 / 重合 → 拒绝。
  const A = parsePlaneplaneSpec({ axis: [0, 0, 1] }, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A);
  const B = parsePlaneplaneSpec({ axis: [0, 0, 2] }, PLANEPLANE3D_DEFAULT_CENTER_B, PLANEPLANE3D_DEFAULT_AXIS_B);
  assert(planeplaneIntersection(A, B).ok === false, '两平面平行（法向共线）原子拒绝');
}
{
  // 三点定面：xy 平面三点与 xz 平面三点。
  const A = parsePlaneplaneSpec({ points: [[1, 0, 0], [0, 1, 0], [0, 0, 0]] }, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A);
  const B = parsePlaneplaneSpec({ points: [[0, 0, 0], [0, 1, 0], [0, 0, 1]] }, PLANEPLANE3D_DEFAULT_CENTER_B, PLANEPLANE3D_DEFAULT_AXIS_B);
  assert(A && B && A.source === 'points' && B.source === 'points', '三点定面解析成功');
  const g = planeplaneIntersection(A, B);
  assert(g.ok && approx(g.angleDeg, 90, 1e-6), '三点定面两平面夹角 90°');
}
assert(parsePlaneplaneSpec({ points: [[0, 0, 0], [1, 1, 1], [2, 2, 2]] }, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A) === null, '三点共线拒绝');
assert(parsePlaneplaneSpec({ axis: [0, 0, 0] }, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A) === null, '零向量 axis 拒绝');
assert(parsePlaneplaneSpec({ points: [[0, 0, 0], [1, 0, 0]] }, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A) === null, 'points 非三点拒绝');
assert(parsePlaneplanePoint([1, '2', 3]) !== null && parsePlaneplanePoint([1, 2]) === null && parsePlaneplanePoint(['x', 2, 3]) === null, '点解析严格');

section('三、面片 / 网格 / 圆弧纯函数');
{
  const A = parsePlaneplaneSpec(undefined, PLANEPLANE3D_DEFAULT_CENTER_A, PLANEPLANE3D_DEFAULT_AXIS_A);
  const B = parsePlaneplaneSpec(undefined, PLANEPLANE3D_DEFAULT_CENTER_B, PLANEPLANE3D_DEFAULT_AXIS_B);
  const g = planeplaneIntersection(A, B);
  const patches = planeplanePatches(g, A, B, 4, 4);
  assert(patches && patches.a.length === 4 && patches.b.length === 4, '两平面面片各四角');
  assert(patches.a.every((p) => approx(p[2], 0, 1e-6)) && patches.b.every((p) => approx(p[1], 0, 1e-6)), 'xy 面片 z=0、xz 面片 y=0');
  const grid = planeplaneGridLines(patches.a, patches.basisA, 2);
  assert(grid.length === 4 && grid.every((seg) => seg.length === 2), 'grid=2 每平面 4 条等分线');
  const arc = planeplaneArc(g, A, B, 1.2, 24);
  assert(arc && arc.length === 25, '圆弧 arcSegments=24 得 25 点');
  assert(arc.every((p) => approx(dot(p, g.dir), dot(g.point, g.dir), 5e-3)), '圆弧点恒在垂直交线的平面内');
}

section('四、resolvePlaneplane3D 参数与原子拒绝');
{
  const r = resolvePlaneplane3D({}, {});
  assert(r.ok && r.meta.angleDeg === 90 && vecApprox(r.meta.point, [0, 0, 0]), '默认调用 θ=90°、P₀ 原点');
  assert(r.meta.itemCount > 0 && r.meta.segmentCount > 0 && r.meta.pointCount === 1, '默认含图元与 P₀ 小球');
  assert(r.items.every((it) => it.id && it.type && it.pos && it.p), '图元结构完整');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('θ=')), '含夹角读数标签');
}
{
  const r = resolvePlaneplane3D({ planeA: { points: [[1, 0, 0], [0, 1, 0], [0, 0, 0]] }, planeB: { points: [[0, 0, 0], [0, 1, 0], [0, 0, 1]] } }, {});
  assert(r.ok && r.meta.angleDeg === 90 && r.meta.planeA.source === 'points', '三点定面解析通过');
}
{
  const r = resolvePlaneplane3D({ asPatches: false, asGrid: false, asNormals: false, asArc: false, asIntersection: true, labelAngle: true, labelPoint: true }, {});
  assert(r.ok && !r.meta.asPatches && !r.meta.asGrid && r.meta.segmentCount === 1, '只留交线 + 读数');
}
{
  const r = resolvePlaneplane3D({ planeA: { axis: [0, 0, 1] }, planeB: { axis: [0, 0, 1] } }, {});
  assert(!r.ok && /平行|重合/.test(r.error), '平行平面原子拒绝');
}
const badCases = [
  [{ id: 'x'.repeat(65) }, 'id 过长'],
  [{ sizeA: 0 }, 'sizeA 越界'],
  [{ gridA: 1.5 }, 'gridA 非整数'],
  [{ arcSegments: 3 }, 'arcSegments 越界'],
  [{ planeA: { points: [[0, 0, 0], [1, 1, 1], [2, 2, 2]] } }, 'planeA 三点共线'],
  [{ planeA: 'bad' }, 'planeA 非对象'],
  [{ asPatches: false, asGrid: false, asNormals: false, asArc: false, asIntersection: false, asPoint: false }, '六个几何开关全关'],
  [{ color: 'not-a-color' }, '非法颜色'],
  [{ opacity: 'bad' }, '非法 opacity'],
];
for (const [cmd, label] of badCases) {
  assert(resolvePlaneplane3D(cmd, {}).ok === false, label + ' 原子拒绝');
}
{
  const cmd = { planeA: { axis: [0, 0, 1] }, planeB: { axis: [0, 1, 0] } };
  const frozen = JSON.stringify(cmd);
  resolvePlaneplane3D(cmd, { objects: [] });
  assert(JSON.stringify(cmd) === frozen, '不修改入参 cmd（只读）');
}
{
  const r = resolvePlaneplane3D({ id: 'pp3d' }, { objects: [{ id: 'pp3d' }] });
  assert(r.ok && r.items.every((it) => it.id !== 'pp3d'), 'state 已有 id 时避让');
}
{
  const r = resolvePlaneplane3D({}, null);
  assert(r.ok, 'state 为 null 时降级为空场景');
}

section('五、executor 集成');
{
  const api = { add: () => true, getState: () => ({}) };
  const res = applyBoard3DCommands([{ op: 'planeplane3d' }], api);
  assert(res[0].ok && res[0].count > 0 && res[0].meta.angleDeg === 90, '执行器产出交线读数 meta');
}
{
  const api = { add: () => true, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'planeplane3d' }], api)[0].ok, 'getState 抛错降级、整批不中断');
}
{
  const api = { add: () => false, getState: () => ({}) };
  const res = applyBoard3DCommands([{ op: 'planeplane3d' }], api);
  assert(!res[0].ok && res[0].failed.length > 0, 'api.add 失败分项回报');
}
{
  const res = applyBoard3DCommands([{ op: 'point', x: 1, y: 2 }], { add: () => true, getState: () => ({}) });
  assert(res[0].ok === false && /3D 分支/.test(res[0].error), '2D 命令在 3D 执行器被拒绝');
}
{
  const res = applyBoard3DCommands([{ op: 'planeplane3d', planeA: { axis: [0, 0, 1] }, planeB: { axis: [0, 0, 1] } }], { add: () => true, getState: () => ({}) });
  assert(res[0].ok === false, 'executor 层平行平面拒绝');
}

section('六、协议两侧一致性与 2D 隔离');
assert(BOARD3D_PLANEPLANE_PROMPT_OPS.length === 1 && BOARD3D_PLANEPLANE_PROMPT_OPS[0] === 'planeplane3d', '提示词 OPS 常量一致');
assert(BOARD3D_PLANEPLANE_PROMPT.includes('planeplane3d') && BOARD3D_PLANEPLANE_PROMPT.includes('arccos') && BOARD3D_PLANEPLANE_PROMPT.includes('w=normalize'), '提示词含命令与核心公式');
assert(isPlaneplane3DIntent('求两平面交线') && isPlaneplane3DIntent('两平面夹角') && isPlaneplane3DIntent('面面角') && isPlaneplane3DIntent('判断两平面垂直'), '两平面专属词识别');
assert(!isPlaneplane3DIntent('两直线夹角') && !isPlaneplane3DIntent('平面内两直线相交') && !isPlaneplane3DIntent('平行线') && !isPlaneplane3DIntent('球面三角形'), '2D / 球面词不误切');
assert(!isPlaneplane3DIntent(''), '空串不误判');
assert(resolveBoardMode({ detect3d: true }, '两平面交线') === '3d', 'detect3d + 两平面意图 → 3D');
assert(resolveBoardMode({ detect3d: true }, '平面内两条平行线') === '2d', 'detect3d + 2D 平面内直线仍 2D');
assert(resolveBoardMode({ message: '画两平面夹角' }, '画两平面夹角') === '2d', '未显式 detect3d 保持 2D 主干');

section('七、协作铁律与硬约束静态复核');
{
  const headPrompt = readHead('ai/board-prompt.js');
  const nowPrompt = read('ai/board-prompt.js');
  assert(nowPrompt.startsWith(headPrompt), '共享提示词文件对 HEAD 纯追加、零覆盖');
  assert(nowPrompt.lastIndexOf('BOARD3D_PLANEPLANE_PROMPT') > nowPrompt.lastIndexOf('BOARD3D_SPHERICALTRIANGLE_PROMPT'), '新段追加在既有段之后');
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
  const join = n.join('\n');
  assert(join.includes("n:'planeplane3d'"), '命令面板含新命令');
  assert(join.includes('"three": "./libs/three/three.module.min.js"'), '本地 Three.js 引用未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
}
for (const f of ['editor.html', 'js/editor.js', 'js/workbench.js', 'js/board.js', 'js/executor.js']) {
  assert(readHead(f) === read(f), `${f} 本轮零改动（旧 appId / SDK 路径保留）`);
}
{
  const list = read('docs/3D画板回归用例清单.md');
  assert(list.includes('D61') && list.includes('sphericaltriangle3d'), '回归清单已登记 D61');
  assert(list.includes('D62') && list.includes('planeplane3d'), '回归清单已登记 D62');
}

console.log(`\n合计 ${passed + failed} 项断言：通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exitCode = 1;
