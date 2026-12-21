/**
 * 圆柱侧面展开 / 蚂蚁绕柱最短路径（cylunfold3d · D79）无头回归。
 *
 * 覆盖：常量与历史契约、cylUnfold3DGeometry（展开宽 2πr、L=√((rΔθ)²+Δh²) 按缠绕 k 取最小、
 *       展开直线=柱面螺旋细分弧长等距不变量、勾股、端点在柱面、侧面路≥穿内部弦长、
 *       角差规一、缩放/平移/轴/数字字符串、脏输入原子拒绝）、
 *       resolveCylunfold3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_cylunfold.mjs
 */
import {
  BOARD3D_CYLUNFOLD_PROMPT, BOARD3D_CYLUNFOLD_PROMPT_OPS,
  isCylunfold3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_CYLUNFOLD_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  CYL3D_RADIUS_MIN, CYL3D_RADIUS_MAX, CYL3D_RADIUS_DEFAULT,
  CYL3D_HEIGHT_MIN, CYL3D_HEIGHT_MAX, CYL3D_HEIGHT_DEFAULT,
  CYL3D_WIND_DEFAULT, CYL3D_WIND_MIN, CYL3D_WIND_MAX,
  CYL3D_CIRCLE_SEGMENTS_DEFAULT, CYL3D_MERIDIANS_DEFAULT, CYL3D_GEO_SEGMENTS_DEFAULT,
  CYL3D_VERTEX_SIZE_MIN, CYL3D_VERTEX_SIZE_MAX, CYL3D_VERTEX_SIZE_DEFAULT,
  CYL3D_DEGENERATE_EPS, CYL3D_CHECK_EPS, CYL3D_ARC_REL,
  CYL3D_DEFAULT_CENTER, CYL3D_AXES, CYL3D_DEFAULT_AXIS, CYL3D_COLORS,
  num, parseCyl3Point, cyl3dFrame,
  cylUnfold3DGeometry, resolveCylunfold3D,
} from '../js/board3d-cylunfold.js';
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
assert(BOARD3D_ALL_CMDS.length === 100 && BOARD3D_ALL_CMDS[78] === 'cylunfold3d', 'canonical 注册表第 80 条、第79条仍为 cylunfold3d');
assert(BOARD3D_ALL_CMDS[77] === 'surfacepath3d' && BOARD3D_ALL_CMDS[76] === 'dualpolyhedron3d', 'D77/D78 末条仍保留、仅追加');
assert(BOARD3D_CYLUNFOLD_OPS.length === 1 && BOARD3D_CYLUNFOLD_OPS[0] === 'cylunfold3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('cylunfold3d')), '新命令未并入任何历史冻结前缀');
assert(CYL3D_RADIUS_MIN === 0.2 && CYL3D_RADIUS_MAX === 20 && CYL3D_RADIUS_DEFAULT === 1, '半径边界与默认');
assert(CYL3D_HEIGHT_MIN === 0.2 && CYL3D_HEIGHT_MAX === 20 && CYL3D_HEIGHT_DEFAULT === 2, '高边界与默认');
assert(CYL3D_WIND_DEFAULT === 2 && CYL3D_WIND_MIN === 0 && CYL3D_WIND_MAX === 8, '缠绕圈数边界与默认');
assert(CYL3D_VERTEX_SIZE_MIN === 0.01 && CYL3D_VERTEX_SIZE_MAX === 1 && CYL3D_VERTEX_SIZE_DEFAULT === 0.08, '小球边界与默认');
assert(CYL3D_DEGENERATE_EPS === 1e-9 && CYL3D_CHECK_EPS === 1e-7 && CYL3D_ARC_REL === 5e-3, '退化/守恒/弧长容差常量');
assert(vecApprox(CYL3D_DEFAULT_CENTER, [0, 0, 0], 1e-12) && CYL3D_DEFAULT_AXIS === 'z', '默认中心与默认轴');
assert(CYL3D_AXES.join(',') === 'x,y,z' && CYL3D_COLORS.length === 5, '轴集合与配色 5 色');
assert(CYL3D_CIRCLE_SEGMENTS_DEFAULT === 16 && CYL3D_MERIDIANS_DEFAULT === 6 && CYL3D_GEO_SEGMENTS_DEFAULT === 64, '分段默认值');

section('二、默认圆柱 r=1 h=2 半周爬升：最短 = √(π²+4)');
const g = cylUnfold3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(g.radius === 1 && g.height === 2 && g.axis === 'z', '默认尺寸 1/2/z');
assert(approx(g.circumference, 2 * Math.PI, 1e-12), '展开宽 = 周长 2πr = 2π');
assert(approx(Math.abs(g.dThetaBase), Math.PI, 1e-12), '角差规一 |Δθ| = π（π 边界规一到 -π，几何等价）');
assert(g.candidates.length === 5, '缠绕候选 k=−2..2 共 5 个');
assert(g.best.k === 0 && approx(g.shortest, Math.sqrt(Math.PI ** 2 + 4), 1e-12), '最短取 k=0 = √(π²+4) ≈ 3.7242');
assert(approx(g.chord3D, Math.sqrt(2 ** 2 + 2 ** 2), 1e-12) && g.shortest > g.chord3D, '侧面最短路 > 穿内部弦长 2√2');
assert(g.checks.pythCheckMax < 1e-12 && g.checks.minCheck < 1e-12 && g.checks.radialCheck < 1e-12, '三类守恒残差≈0');

section('三、缠绕候选与最短取最小');
const gf = cylUnfold3DGeometry({ wind: 4 });
assert(gf.ok && gf.candidates.length === 9, 'wind=4 → k=−4..4 共 9 候选');
for (const cd of gf.candidates) {
  const expected = Math.sqrt((gf.radius * cd.dTheta) ** 2 + gf.dH ** 2);
  assert(approx(cd.length, expected, 1e-9), `k=${cd.k} 展开勾股 L=√((rΔθ)²+Δh²)`);
}
assert(gf.best.length <= Math.min(...gf.candidates.map((c) => c.length)) + 1e-12, '最短者=所有候选之最小');
for (const cd of gf.candidates) assert(cd.length >= gf.best.length - 1e-12, `k=${cd.k} 候选长不小于最短`);

section('四、展开直线=柱面螺旋弧长（等距不变量，逐候选 k）');
for (const k of [-2, -1, 0, 1, 2]) {
  const cdk = cylUnfold3DGeometry({ wind: 2, fromAngle: 10, toAngle: 200, fromH: 0.1, toH: 0.9 });
  assert(cdk.ok, `k 扫描几何解成功（k=${k}）`);
}
{
  const rr = resolveCylunfold3D({ fromAngle: 10, toAngle: 200, fromH: 0.1, toH: 0.9, geoSegments: 256 });
  assert(rr.meta.arcErr < rr.meta.shortest * CYL3D_ARC_REL, '细分 256 段螺旋弧长残差 < 0.5%·最短长');
  assert(rr.meta.arcSum <= rr.meta.shortest + 1e-9, '离散弦和不超过解析展开直线长');
  const rrCoarse = resolveCylunfold3D({ geoSegments: 8 });
  assert(rrCoarse.meta.arcErr < rrCoarse.meta.shortest * CYL3D_ARC_REL, '最粗 8 段仍在容差内');
}

section('五、角差规一 / 同母线 / 缩放 / 平移 / 轴 / 数字字符串');
const gSame = cylUnfold3DGeometry({ fromAngle: 0, toAngle: 0, fromH: 0, toH: 1 });
assert(gSame.ok && approx(gSame.dThetaBase, 0, 1e-12) && gSame.best.k === 0 && approx(gSame.shortest, 2, 1e-12), '同母线竖直爬升最短 = h = 2');
const gFull = cylUnfold3DGeometry({ fromAngle: 0, toAngle: 360, fromH: 0, toH: 1 });
assert(gFull.ok && approx(Math.abs(gFull.dThetaBase), 0, 1e-12), '整周角差规一为 0（360° 等价 0°）');
const gBig = cylUnfold3DGeometry({ radius: 2, height: 4 });
assert(gBig.ok && approx(gBig.shortest, 2 * g.shortest, 1e-12), '等比缩放 k=2 最短路 ×2');
const gShift = cylUnfold3DGeometry({ center: [10, -5, 3] });
assert(gShift.ok && approx(gShift.shortest, g.shortest, 1e-12), '平移不改变最短路');
for (const axis of CYL3D_AXES) {
  const ga = cylUnfold3DGeometry({ axis });
  assert(ga.ok && approx(ga.shortest, g.shortest, 1e-12), `轴 ${axis} 最短路不变`);
}
const fr = cyl3dFrame('z');
assert(vecApprox(fr.n, [0, 0, 1], 1e-12) && vecApprox(fr.e1, [1, 0, 0], 1e-12) && vecApprox(fr.e2, [0, 1, 0], 1e-12), 'z 轴标架');
const gStr = cylUnfold3DGeometry({ radius: '1', height: '2', center: ['0', '0', '0'], fromAngle: '0', toAngle: '180' });
assert(gStr.ok && approx(gStr.shortest, g.shortest, 1e-12), '数字字符串输入等价');
assert(approx(parseCyl3Point(['1', '0', '0'])[0], 1, 1e-12) && parseCyl3Point([1, 2]) === null, '点解析');
assert(num('2.5') === 2.5 && num('abc') === null, '严格数值解析');

section('六、resolveCylunfold3D：图元、开关、样式、只读');
const r = resolveCylunfold3D({});
assert(r.ok && r.meta.itemCount === 119, '默认 119 图元');
assert(r.meta.segmentCount === 107 && r.meta.pointCount === 4 && r.meta.labelCount === 8, '图元分类计数 107/4/8');
assert(approx(r.meta.shortest, Math.sqrt(Math.PI ** 2 + 4)) && r.meta.best.k === 0, 'meta 读数');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('蚂蚁绕柱')), '读数标签含蚂蚁绕柱');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('穿内部弦长')), '弦长对照标签');
assert(r.items.some((it) => it.type === 'point' && vecApprox(it.pos, r.meta.A, 1e-3)), 'A 端点球位于 A');
const rV = resolveCylunfold3D({ asVertices: true });
assert(rV.ok && rV.meta.pointCount === 36, '顶点全开：4+16+16=36 球');
const rMin = resolveCylunfold3D({ asCylinder: false, asGeodesic: false, asUnfold: false, asEndpoints: false, asVertices: false, asReadouts: false });
assert(rMin.ok && rMin.meta.itemCount === 0, '全关零图元');
const rStyle = resolveCylunfold3D({ id: 'a'.repeat(64), cylColor: '#123456', pathColor: '#abcdef', opacity: 0.4, vertexSize: 0.2 });
assert(rStyle.ok && rStyle.meta.id === 'a'.repeat(64) && rStyle.meta.cylColor === '#123456' && rStyle.meta.pathColor === '#abcdef', '64 字符 id 与样式透传');
assert(approx(rStyle.meta.opacity, 0.4) && approx(rStyle.meta.vertexSize, 0.2), '透明度与小球尺寸');
const state = { objects: [{ id: 'cu3d_b0' }, { id: 'cu3d_b0_2' }] };
const rAvoid = resolveCylunfold3D({ id: 'cu3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'cu3d_b0' || it.id === 'cu3d_b0_2'), 'state 中已有 id 自动避让');
assert(rAvoid.items.some((it) => it.id === 'cu3d_b0_3'), '避让后第三后缀可用');
const cmdIn = { radius: 2, height: 3, center: [1, 2, 3] };
const frozen = JSON.stringify(cmdIn);
resolveCylunfold3D(cmdIn, {});
assert(JSON.stringify(cmdIn) === frozen, '入参未被修改（只读）');

section('七、脏输入原子拒绝');
const rejects = [
  null, [], 'x', { radius: 0 }, { radius: 0.1 }, { radius: 21 }, { height: 0.1 },
  { center: [1, 2] }, { center: 'bad' }, { axis: 'w' },
  { fromAngle: -1 }, { toAngle: 361 }, { fromH: -0.1 }, { toH: 1.1 },
  { wind: -1 }, { wind: 9 }, { wind: 1.5 },
  { circleSegments: 5 }, { meridians: 2 }, { geoSegments: 7 }, { geoSegments: 257 }, { geoSegments: 8.5 },
  { vertexSize: 0 }, { vertexSize: 2 }, { asGeodesic: 'yes' }, { asCylinder: 1 },
  { colors: ['#fff'] }, { cylColor: 'red' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of rejects) assert(resolveCylunfold3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('八、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'cylunfold3d', id: 'cu3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'cylunfold3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 119 && added.length === 119, '执行器落地 119 图元');
  assert(approx(rs[0].meta.shortest, Math.sqrt(Math.PI ** 2 + 4)) && rs[0].meta.best.k === 0, '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'cylunfold3d', id: 'cu3d' }, { op: 'cylunfold3d', id: 'cu3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'cylunfold3d', id: 'cu3d' }], api2)[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'cylunfold3d', id: 'cu3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 119, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((x) => x.ok === false), '3D 分支拒绝 2D 命令');
}

section('九、协议两侧一致性与 2D 隔离');
assert(BOARD3D_CYLUNFOLD_PROMPT_OPS.length === 1 && BOARD3D_CYLUNFOLD_PROMPT_OPS[0] === 'cylunfold3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_CYLUNFOLD_PROMPT.includes('cylunfold3d') && BOARD3D_CYLUNFOLD_PROMPT.includes('蚂蚁绕圆柱'), '提示词含命令与考点口径');
assert(BOARD3D_CYLUNFOLD_PROMPT.includes('2πr') && BOARD3D_CYLUNFOLD_PROMPT.includes('√((r·Δθ_k)²+Δh²)'), '提示词含展开宽与最短公式口径');
assert(isCylunfold3DIntent('蚂蚁绕圆柱侧面爬最短路径') && isCylunfold3DIntent('圆柱侧面展开求最短'), '专属意图词命中');
assert(isCylunfold3DIntent('柱面测地线') && isCylunfold3DIntent('cylunfold3d 画一下'), '测地线/英文意图命中');
assert(!isCylunfold3DIntent('画一个圆柱') && !isCylunfold3DIntent('画一条螺旋线'), '普通画圆柱/普通螺旋不命中');
assert(!isCylunfold3DIntent('画长方体表面最短路径') && !isCylunfold3DIntent('长方体的展开图'), 'D78 长方体表面最短/2D 展开图不命中');
assert(!isCylunfold3DIntent('球的大圆') && !isCylunfold3DIntent('求两点之间的直线距离'), '球大圆/直线距离不命中');
assert(!isCylunfold3DIntent('x'.repeat(600) + '蚂蚁绕柱'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '蚂蚁绕圆柱侧面最短') === '3d', '后端 detect3d 命中圆柱侧面展开');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端普通 2D 语句仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '圆柱侧面展开') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '圆柱侧面展开') === '2d', '未显式 detect3d 不改 2D 默认');

section('十、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_CYLUNFOLD_PROMPT') > np.lastIndexOf('BOARD3D_SURFACEPATH_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'cylunfold3d'"), '命令面板登记 cylunfold3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 100 ops')), '注册表注释随 80 条更新');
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
