/**
 * 圆台侧面展开最短路径（frustunfold3d · D83）无头回归。
 *
 * 覆盖：常量与历史契约、frustumUnfold3DGeometry（默认 R=2/r=1/h=√3 → L=2 ratio=0.5
 *       ρ_bottom=4 ρ_top=2 Φ=π 最短 4√2、母线勾股/相似比/环扇形弧长守恒、展开余弦定理、
 *       |Δφ|≤π、过上底孔拒绝、最短取最小、端点在圆台面、侧面路≥穿内部弦长、
 *       缩放/平移/换轴/数字字符串、脏输入原子拒绝）、
 *       resolveFrustunfold3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_frustunfold.mjs
 */
import {
  BOARD3D_FRUSTUNFOLD_PROMPT, BOARD3D_FRUSTUNFOLD_PROMPT_OPS,
  isFrustunfold3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_FRUSTUNFOLD_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  FRUSTUM3D_RADIUS_MIN, FRUSTUM3D_RADIUS_MAX, FRUSTUM3D_BOTTOM_RADIUS_DEFAULT,
  FRUSTUM3D_TOP_RADIUS_MIN, FRUSTUM3D_TOP_RADIUS_DEFAULT, FRUSTUM3D_MIN_DIFF,
  FRUSTUM3D_HEIGHT_MIN, FRUSTUM3D_HEIGHT_MAX, FRUSTUM3D_HEIGHT_DEFAULT,
  FRUSTUM3D_DEGENERATE_EPS, FRUSTUM3D_CHECK_EPS, FRUSTUM3D_DEFAULT_CENTER,
  FRUSTUM3D_AXES, FRUSTUM3D_DEFAULT_AXIS, FRUSTUM3D_COLORS,
  num, parseFrustum3Point, frustum3dFrame, frustumUnfold3DGeometry, resolveFrustunfold3D,
} from '../js/board3d-frustunfold.js';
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
assert(BOARD3D_ALL_CMDS.length === 100 && BOARD3D_ALL_CMDS[82] === 'frustunfold3d', 'canonical 注册表第 83 条为 frustunfold3d');
assert(BOARD3D_ALL_CMDS[81] === 'varignon3d' && BOARD3D_ALL_CMDS[80] === 'inscribedtetra3d', 'D82/D81 末条仍保留、仅追加');
assert(BOARD3D_FRUSTUNFOLD_OPS.length === 1 && BOARD3D_FRUSTUNFOLD_OPS[0] === 'frustunfold3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('frustunfold3d')), '新命令未并入任何历史冻结前缀');
assert(FRUSTUM3D_RADIUS_MIN === 0.2 && FRUSTUM3D_RADIUS_MAX === 20 && FRUSTUM3D_BOTTOM_RADIUS_DEFAULT === 2, '下底半径边界与默认');
assert(FRUSTUM3D_TOP_RADIUS_MIN === 0.1 && FRUSTUM3D_TOP_RADIUS_DEFAULT === 1 && FRUSTUM3D_MIN_DIFF === 0.1, '上底半径边界与最小径差');
assert(FRUSTUM3D_HEIGHT_MIN === 0.2 && FRUSTUM3D_HEIGHT_MAX === 20 && approx(FRUSTUM3D_HEIGHT_DEFAULT, Math.sqrt(3)), '高度边界与默认 √3');
assert(FRUSTUM3D_DEGENERATE_EPS === 1e-9 && FRUSTUM3D_CHECK_EPS === 1e-7, '退化/守恒容差常量');
assert(JSON.stringify(FRUSTUM3D_DEFAULT_CENTER) === '[0,0,0]' && FRUSTUM3D_AXES.join('') === 'xyz' && FRUSTUM3D_DEFAULT_AXIS === 'z', '默认中心/轴');
assert(FRUSTUM3D_COLORS.length === 5, '配色 5 色');
assert(num('3.5') === 3.5 && num('x') === null, 'num 数字字符串接受、非数字拒绝');
assert(vecApprox(parseFrustum3Point(['1', '2', '3']), [1, 2, 3]) && parseFrustum3Point([1, 2]) === null, 'parse 三维点');
assert(vecApprox(frustum3dFrame('x').n, [1, 0, 0]) && vecApprox(frustum3dFrame('z').n, [0, 0, 1]), '坐标标架');

section('二、默认圆台：R=2 r=1 h=√3 → L=2 ratio=0.5 ρ_bottom=4 ρ_top=2 Φ=π 最短 4√2');
const g = frustumUnfold3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(g.bottomRadius === 2 && g.topRadius === 1 && approx(g.height, Math.sqrt(3)), '默认 R/r/h');
assert(approx(g.slant, 2, 1e-12) && approx(g.ratio, 0.5, 1e-12), '母线 L=2、ratio=0.5');
assert(approx(g.rhoBottom, 4, 1e-12) && approx(g.rhoTop, 2, 1e-12), '展开环半径 ρ_bottom=4 ρ_top=2');
assert(approx(g.sectorAngle, Math.PI, 1e-12), '环扇形张角 Φ=π');
assert(approx(g.bottomCirc, 4 * Math.PI, 1e-12) && approx(g.topCirc, 2 * Math.PI, 1e-12), '上下底周长 4π / 2π');
assert(g.candidates.length === 2 && g.candidates.every((c) => c.k === -1 || c.k === 0), '默认合法候选 k=-1/0（k=1 张角>π 被排除）');
assert(approx(g.shortest, 4 * Math.SQRT2, 1e-12), '最短=4√2');
assert(approx(g.best.length, 4 * Math.SQRT2, 1e-12) && g.best.k === 0, '最优 k=0（平局取 |k| 小者）');
assert(approx(g.chord3D, 4, 1e-12), '穿内部弦长 |AB|=4');
for (const [k, v] of Object.entries(g.checks)) assert(Math.abs(v) < 1e-8, `默认守恒残差 ${k}≈0（=${v}）`);

section('三、展开几何守恒逐项');
{
  // 母线勾股、相似比、环扇形弧长守恒
  assert(approx(g.slant * g.slant, (g.bottomRadius - g.topRadius) ** 2 + g.height ** 2, 1e-12), '母线勾股 L²=(R−r)²+h²');
  assert(approx(g.ratio * g.rhoBottom, g.bottomRadius, 1e-12) && approx(g.ratio * g.rhoTop, g.topRadius, 1e-12), '相似比 ρ·ratio=径向');
  assert(approx(g.rhoBottom * g.sectorAngle, 2 * Math.PI * g.bottomRadius, 1e-12), '外弧长 ρ_bottom·Φ=2πR');
  assert(approx(g.rhoTop * g.sectorAngle, 2 * Math.PI * g.topRadius, 1e-12), '内弧长 ρ_top·Φ=2πr');
  assert(approx(g.rhoBottom - g.rhoTop, g.slant, 1e-12), 'ρ_bottom−ρ_top=L');
  // 每候选余弦定理与平面弦长一致 + 最短取最小
  for (const cd of g.candidates) {
    const planar = Math.hypot(
      g.rhoB * Math.cos(cd.dPhi + g.phiA) - g.rhoA * Math.cos(g.phiA),
      g.rhoB * Math.sin(cd.dPhi + g.phiA) - g.rhoA * Math.sin(g.phiA),
    );
    assert(approx(cd.planarLen, cd.length, 1e-3), `k=${cd.k} 展开余弦定理=平面弦长`);
    assert(Math.abs(cd.dPhi) <= Math.PI + 1e-12, `k=${cd.k} 张角 |Δφ|≤π`);
    assert(cd.minRho >= g.rhoTop - 1e-9, `k=${cd.k} 展开直线不过上底孔 minρ=${cd.minRho}`);
  }
  assert(approx(g.shortest, Math.min(...g.candidates.map((c) => c.length)), 1e-12), '最短=合法候选之最小');
  assert(g.shortest >= g.chord3D - 1e-9, '侧面最短路≥穿内部弦长');
  // 端点在圆台面：径向=R−t(R−r)、轴向=t·h、到 apex 母线距=ρ
  assert(g.checks.radialCheck < 1e-9, '端点径向/轴向/母线距守恒');
}

section('四、环扇形过上底孔拒绝（圆台特有约束）');
{
  // 上底圈两点相隔 180°：展开直线会穿进被截去的上底孔 → 原子拒绝
  const hole = frustumUnfold3DGeometry({ fromT: 1, toT: 1, fromAngle: 0, toAngle: 180 });
  assert(!hole.ok && String(hole.error).includes('孔'), '上底圈对径点展开直线穿入孔内 → 拒绝');
  // 部分候选过孔：一条合法（k=0）、一条被拒（k=-1）
  const part = frustumUnfold3DGeometry({ fromT: 0, toT: 0.9, fromAngle: 0, toAngle: 90 });
  assert(part.ok && part.checks.holeReject >= 1 && part.candidates.length === 1 && part.candidates[0].k === 0, '部分绕行过孔被拒、仅留合法候选');
  assert(approx(part.shortest, 2.8974, 1e-3), '部分拒绝后最短≈2.8974');
  // resolve 层把过孔拒绝数带入 meta，供 AI 读数
  const pr = resolveFrustunfold3D({ fromT: 0, toT: 0.9, fromAngle: 0, toAngle: 90 });
  assert(pr.ok && pr.meta.holeReject >= 1, 'resolve meta 含过孔拒绝计数');
}

section('五、缩放/平移/换轴/数字字符串不变性');
{
  const g2 = frustumUnfold3DGeometry({ bottomRadius: 3, topRadius: 1, height: 4, toAngle: 120 });
  assert(g2.ok && approx(g2.slant, Math.sqrt(20), 1e-12) && approx(g2.ratio, 1 / Math.sqrt(5), 1e-12), 'R3/r1/h4 母线 √20、ratio=1/√5');
  assert(approx(g2.shortest, 6.0560, 1e-3), 'R3/r1/h4 最短≈6.0560');
  const k2 = frustumUnfold3DGeometry({ bottomRadius: 4, topRadius: 2, height: 2 * Math.sqrt(3) });
  assert(k2.ok && approx(k2.shortest, 2 * g.shortest, 1e-9) && approx(k2.ratio, g.ratio, 1e-12), '等比×2：最短路×2、ratio 不变');
  const t = frustumUnfold3DGeometry({ center: [5, -3, 7] });
  assert(t.ok && approx(t.shortest, g.shortest, 1e-9) && vecApprox(t.A, add(g.A, [5, -3, 7]), 1e-9), '平移不改最短路、端点随中心平移');
  for (const ax of ['x', 'y', 'z']) {
    const ga = frustumUnfold3DGeometry({ axis: ax });
    assert(ga.ok && approx(ga.shortest, g.shortest, 1e-9), `换轴 ${ax} 最短路不变`);
  }
  const gs = frustumUnfold3DGeometry({ bottomRadius: '2', topRadius: '1', height: String(Math.sqrt(3)) });
  assert(gs.ok && approx(gs.shortest, g.shortest, 1e-9), '数字字符串参数等价');
}

section('六、脏输入原子拒绝');
const rejects = [
  null, [], 'x', 3,
  { bottomRadius: 0.1 }, { bottomRadius: 21 }, { topRadius: 0 }, { topRadius: 2 },
  { bottomRadius: 2, topRadius: 2 }, { bottomRadius: 2, topRadius: 1.95 },
  { height: 0.1 }, { height: 21 }, { axis: 'w' },
  { center: [0, 0] }, { center: [0, 0, 'x'] },
  { fromAngle: -1 }, { toAngle: 361 }, { fromT: -0.1 }, { toT: 1.1 },
  { wind: -1 }, { wind: 9 }, { wind: 1.5 },
];
for (const c of rejects) assert(frustumUnfold3DGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { fromT: 1, toT: 1, fromAngle: 0, toAngle: 180 }, // 过孔拒绝
  { asFrustum: 'yes' }, { asGeodesic: 1 }, { asUnfold: 'no' },
  { asEndpoints: 0 }, { asVertices: 'yes' }, { asReadouts: 1 },
  { colors: ['#fff'] }, { frustumColor: 'red' }, { pathColor: 'nothex' }, { opacity: 'abc' },
  { circleSegments: 2 }, { meridians: 99 }, { geoSegments: 2 }, { vertexSize: 2 }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveFrustunfold3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('七、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveFrustunfold3D({}, {});
  assert(r.ok && r.items.length === 148, '默认 148 图元');
  const types = r.items.reduce((a, it) => (a[it.type] = (a[it.type] || 0) + 1, a), {});
  assert(types.line === 139 && types.point === 4 && types.label === 5, '139 线 / 4 点 / 5 标签');
  assert(r.meta.itemCount === 148 && r.meta.segmentCount === 139 && r.meta.pointCount === 4 && r.meta.labelCount === 5, 'meta 计数一致');
  assert(approx(r.meta.shortest, 4 * Math.SQRT2) && approx(r.meta.arcErr, 0, 1e-3) && r.meta.radialCheck < 1e-6, 'meta 读数 shortest/arcErr/radialCheck');
  // 关闭全部主要开关后：仅剩展开端点 2 点（asUnfold 的点不受 asEndpoints 控制）
  const off = resolveFrustunfold3D({ asFrustum: false, asGeodesic: false, asUnfold: false, asEndpoints: false, asVertices: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 0, '全关后零图元');
  const onlyLine = resolveFrustunfold3D({ asUnfold: false, asEndpoints: false, asReadouts: false, asVertices: false }, {});
  assert(onlyLine.ok && onlyLine.items.every((it) => it.type === 'line'), '仅线框+测地线开关生效');
  const vtx = resolveFrustunfold3D({ asVertices: true }, {});
  assert(vtx.ok && vtx.items.filter((it) => it.type === 'point').length === 4 + 2 * 16, 'asVertices 增加上下底圈 32 点 + 2 端点 + 2 展开端点');
  const custom = resolveFrustunfold3D({ frustumColor: '#123456', pathColor: '#abcdef', vertexSize: 0.2, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.frustumColor === '#123456' && custom.meta.pathColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.vertexSize === 0.2 && custom.meta.opacity === 0.5, '自定义尺寸/透明度生效');
  const arr = resolveFrustunfold3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555'] }, {});
  assert(arr.ok && arr.meta.frustumColor === '#111111' && arr.meta.pathColor === '#222222' && arr.meta.sectorColor === '#333333' && arr.meta.endpointColor === '#444444' && arr.meta.vertexColor === '#555555', '5 色数组生效');
  assert(!resolveFrustunfold3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 5 色数组原子拒绝');
  const state = { objects: [{ id: 'fr3d_lbtitle' }, { id: 'fr3d_b0' }] };
  const avoid = resolveFrustunfold3D({ id: 'fr3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'fr3d_lbtitle' || it.id === 'fr3d_b0'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveFrustunfold3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const cmdIn = { op: 'frustunfold3d', bottomRadius: 2, topRadius: 1 };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveFrustunfold3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参/state 均未被修改（只读）');
}

section('八、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'frustunfold3d', id: 'fr3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'frustunfold3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 148 && added.length === 148, '执行器落地 148 图元');
  assert(approx(rs[0].meta.shortest, 4 * Math.SQRT2), '执行器 meta 读数 shortest=4√2');
  const apiDup = { add: () => true, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'frustunfold3d', id: 'same' }, { op: 'frustunfold3d', id: 'same' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'frustunfold3d', id: 'fr3d' }], api2)[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'frustunfold3d', id: 'fr3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 148, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((x) => x.ok === false), '3D 分支拒绝 2D 命令');
  const rs6 = applyBoard3DCommands([{ op: 'frustunfold3d', topRadius: 2 }], api);
  assert(rs6.length === 1 && !rs6[0].ok, '执行器原子拒绝上底≥下底（圆台退化）');
}

section('八、协议两侧一致性与 2D/近亲命令隔离');
assert(BOARD3D_FRUSTUNFOLD_PROMPT_OPS.length === 1 && BOARD3D_FRUSTUNFOLD_PROMPT_OPS[0] === 'frustunfold3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_FRUSTUNFOLD_PROMPT.includes('frustunfold3d') && BOARD3D_FRUSTUNFOLD_PROMPT.includes('环扇形'), '提示词含命令与考点口径');
assert(BOARD3D_FRUSTUNFOLD_PROMPT.includes('2π(R−r)/L') && BOARD3D_FRUSTUNFOLD_PROMPT.includes('minρ'), '提示词含张角与过孔公式口径');
assert(isFrustunfold3DIntent('画蚂蚁绕圆台侧面最短路径'), '圆台侧面最短路意图命中');
assert(isFrustunfold3DIntent('把圆台沿母线展开成环扇形'), '圆台展开环扇形意图命中');
assert(isFrustunfold3DIntent('frustunfold3d 画一下') && isFrustunfold3DIntent('台面测地线'), '英文/台面测地线命中');
assert(!isFrustunfold3DIntent('画圆锥侧面展开图'), '圆锥展开 coneunfold3d 不误命中');
assert(!isFrustunfold3DIntent('圆柱侧面展开最短路径'), '圆柱展开 cylunfold3d 不误命中');
assert(!isFrustunfold3DIntent('画正方体表面展开图，蚂蚁最短路径'), '2D 展开图/surfacepath3d 不误命中');
assert(!isFrustunfold3DIntent('x'.repeat(600) + '圆台侧面展开'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '画圆台侧面展开最短路径') === '3d', '后端 detect3d 命中圆台展开');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端普通 2D 语句仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '圆台侧面展开') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '圆台侧面展开') === '2d', '未显式 detect3d 不改 2D 默认');

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_FRUSTUNFOLD_PROMPT') > np.lastIndexOf('BOARD3D_VARIGNON_PROMPT') || np.lastIndexOf('BOARD3D_FRUSTUNFOLD_PROMPT') > np.lastIndexOf('BOARD3D_VARIGNON'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'frustunfold3d'"), '命令面板登记 frustunfold3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 100 ops')), '注册表注释随 83 条更新');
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
