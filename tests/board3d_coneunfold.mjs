/**
 * 圆锥侧面展开 / 蚂蚁绕锥最短路径（coneunfold3d · D80）无头回归。
 *
 * 覆盖：常量与历史契约、coneUnfold3DGeometry（母线勾股 L²=r²+h²、扇形弧长 L·Φ=2πr、
 *       每候选余弦定理、最短取最小、展开直线=锥面测地线三维弧长等距不变量、
 *       端点在锥面、侧面路≥穿内部弦长、缩放/平移/轴/数字字符串、脏输入原子拒绝）、
 *       resolveConeunfold3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_coneunfold.mjs
 */
import {
  BOARD3D_CONEUNFOLD_PROMPT, BOARD3D_CONEUNFOLD_PROMPT_OPS,
  isConeunfold3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_CONEUNFOLD_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  CONE3D_RADIUS_MIN, CONE3D_RADIUS_MAX, CONE3D_RADIUS_DEFAULT,
  CONE3D_HEIGHT_MIN, CONE3D_HEIGHT_MAX,
  CONE3D_WIND_DEFAULT, CONE3D_WIND_MIN, CONE3D_WIND_MAX,
  CONE3D_CIRCLE_SEGMENTS_DEFAULT, CONE3D_MERIDIANS_DEFAULT, CONE3D_GEO_SEGMENTS_DEFAULT,
  CONE3D_VERTEX_SIZE_MIN, CONE3D_VERTEX_SIZE_MAX, CONE3D_VERTEX_SIZE_DEFAULT,
  CONE3D_DEGENERATE_EPS, CONE3D_CHECK_EPS, CONE3D_ARC_REL,
  CONE3D_DEFAULT_CENTER, CONE3D_AXES, CONE3D_DEFAULT_AXIS, CONE3D_COLORS,
  num, parseCone3Point, cone3dFrame,
  coneUnfold3DGeometry, resolveConeunfold3D,
} from '../js/board3d-coneunfold.js';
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
assert(BOARD3D_ALL_CMDS.length === 113 && BOARD3D_ALL_CMDS[79] === 'coneunfold3d', 'canonical 注册表第 80 条为 coneunfold3d');
assert(BOARD3D_ALL_CMDS[78] === 'cylunfold3d' && BOARD3D_ALL_CMDS[77] === 'surfacepath3d', 'D78/D79 末条仍保留、仅追加');
assert(BOARD3D_CONEUNFOLD_OPS.length === 1 && BOARD3D_CONEUNFOLD_OPS[0] === 'coneunfold3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('coneunfold3d')), '新命令未并入任何历史冻结前缀');
assert(CONE3D_RADIUS_MIN === 0.2 && CONE3D_RADIUS_MAX === 20 && CONE3D_RADIUS_DEFAULT === 1, '半径边界与默认');
assert(CONE3D_HEIGHT_MIN === 0.2 && CONE3D_HEIGHT_MAX === 20, '高边界');
assert(Math.abs(CONE3D_HEIGHT_MAX - 20) < 1e-12, '高上限 20');
assert(CONE3D_WIND_DEFAULT === 2 && CONE3D_WIND_MIN === 0 && CONE3D_WIND_MAX === 8, '缠绕圈数边界与默认');
assert(CONE3D_VERTEX_SIZE_MIN === 0.01 && CONE3D_VERTEX_SIZE_MAX === 1 && CONE3D_VERTEX_SIZE_DEFAULT === 0.08, '小球边界与默认');
assert(CONE3D_DEGENERATE_EPS === 1e-9 && CONE3D_CHECK_EPS === 1e-7 && CONE3D_ARC_REL === 5e-3, '退化/守恒/弧长容差常量');
assert(vecApprox(CONE3D_DEFAULT_CENTER, [0, 0, 0], 1e-12) && CONE3D_DEFAULT_AXIS === 'z', '默认中心与默认轴');
assert(CONE3D_AXES.join(',') === 'x,y,z' && CONE3D_COLORS.length === 5, '轴集合与配色 5 色');
assert(CONE3D_CIRCLE_SEGMENTS_DEFAULT === 16 && CONE3D_MERIDIANS_DEFAULT === 6 && CONE3D_GEO_SEGMENTS_DEFAULT === 64, '分段默认值');

section('二、默认圆锥 r=1 h=√3：母线 L=2、扇形张角 Φ=π、最短=2√2');
const g = coneUnfold3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(g.radius === 1 && approx(g.height, Math.sqrt(3), 1e-12) && g.axis === 'z', '默认尺寸与轴');
assert(approx(g.slant, 2, 1e-12), '母线 L=√(1+3)=2');
assert(approx(g.sectorAngle, Math.PI, 1e-12), '扇形张角 Φ=2πr/L=π');
assert(approx(g.circumference, 2 * Math.PI, 1e-12), '底面周长 2πr=2π');
assert(g.candidates.length === 2 && g.candidates[0].k === -1 && g.candidates[1].k === 0, '合法绕行候选仅 |Δφ|≤π：k=−1,0 共 2 个');
assert(g.best.k === 0 && approx(g.shortest, 2 * Math.SQRT2, 1e-12), '最短取 k=0 = 2√2 ≈ 2.8284');
assert(approx(g.chord3D, 2, 1e-12) && g.shortest > g.chord3D, '侧面最短路 > 穿内部弦长 2r=2');
assert(g.checks.pythSlant < 1e-12 && g.checks.arcCheck < 1e-12 && g.checks.cosCheckMax < 1e-12
       && g.checks.minCheck < 1e-12 && g.checks.radialCheck < 1e-12, '五类守恒残差≈0');

section('三、母线勾股与扇形弧长守恒');
const gP = coneUnfold3DGeometry({ radius: 3, height: 4 });
assert(gP.ok && approx(gP.slant, 5, 1e-12), '3-4-5 母线 L=5');
assert(approx(gP.sectorAngle, 2 * Math.PI * 3 / 5, 1e-12), '扇形张角 Φ=2π·3/5');
assert(approx(gP.slant * gP.sectorAngle, 2 * Math.PI * 3, 1e-9), '扇形弧长 L·Φ=2πr=6π');
assert(gP.checks.pythSlant < 1e-9 && gP.checks.arcCheck < 1e-9, '勾股与弧长残差≈0');

section('四、缠绕候选与最短取最小（余弦定理逐候选）');
const gf = coneUnfold3DGeometry({ wind: 4, fromAngle: 0, toAngle: 270 });
assert(gf.ok && gf.candidates.length === 2, 'wind=4 但 |Δφ|≤π 过滤后仍只保留合法 k');
for (const cd of gf.candidates) {
  assert(Math.abs(cd.dPhi) <= Math.PI + 1e-12, `k=${cd.k} 合法张角 |Δφ|≤π`);
  const expected = Math.sqrt(Math.max(0, gf.sA * gf.sA + gf.sB * gf.sB - 2 * gf.sA * gf.sB * Math.cos(cd.dPhi)));
  assert(approx(cd.length, expected, 1e-9), `k=${cd.k} 余弦定理 L=√(s_A²+s_B²−2·s_A·s_B·cos Δφ)`);
  assert(approx(cd.planarLen, cd.length, 1e-3), `k=${cd.k} 展开平面弦长与解析长度一致`);
  assert(cd.length >= gf.chord3D - 1e-9, `k=${cd.k} 测地线不短于穿内部弦长`);
}
assert(gf.best.length <= Math.min(...gf.candidates.map((c) => c.length)) + 1e-12, '最短者=所有候选之最小');
for (const cd of gf.candidates) assert(cd.length >= gf.best.length - 1e-12, `k=${cd.k} 候选长不小于最短`);
const gBigCone = coneUnfold3DGeometry({ radius: 3, height: 4 });
assert(gBigCone.ok && approx(gBigCone.shortest, 10 * Math.sin(54 * Math.PI / 180), 1e-9), '3-4-5 宽锥（Φ>π）最短=展开弦 10·sin54°≈8.09（伪解已排除）');
assert(gBigCone.shortest > gBigCone.chord3D, '宽锥合法测地线仍不短于弦长');

section('五、展开直线=锥面测地线三维弧长（等距不变量）');
const rArc = resolveConeunfold3D({});
assert(rArc.ok && rArc.meta.arcErr < Math.max(1, rArc.meta.shortest) * CONE3D_ARC_REL, '默认细分 64 段弧长残差在容差内');
assert(rArc.meta.arcSum <= rArc.meta.shortest + 1e-9, '离散弦和不超过解析展开直线长');
const rArcFine = resolveConeunfold3D({ geoSegments: 256 });
assert(rArcFine.ok && rArcFine.meta.arcErr < rArcArcTol(2.8284), '细分 256 段残差更小');
function rArcArcTol(s) { return Math.max(1, s) * CONE3D_ARC_REL; }
const rCoarse = resolveConeunfold3D({ geoSegments: 8 });
assert(rCoarse.ok && rCoarse.meta.arcErr < rArcArcTol(2.8284), '最粗 8 段仍在容差内');
const rWind = resolveConeunfold3D({ wind: 4, fromAngle: 30, toAngle: 300, geoSegments: 128 });
assert(rWind.ok && rWind.meta.arcErr < Math.max(1, rWind.meta.shortest) * CONE3D_ARC_REL, '大绕行+细分离散弧长仍匹配');
const rWide = resolveConeunfold3D({ radius: 3, height: 4, geoSegments: 128 });
assert(rWide.ok && rWide.meta.arcErr < Math.max(1, rWide.meta.shortest) * CONE3D_ARC_REL, '宽锥（Φ>π）展开直线=锥面弧长仍匹配');

section('六、缩放 / 平移 / 换轴 / 母线分数 / 数字字符串');
const gScale = coneUnfold3DGeometry({ radius: 2, height: 2 * Math.sqrt(3) });
assert(approx(gScale.slant, 4, 1e-12) && approx(gScale.sectorAngle, Math.PI, 1e-12), '等比缩放：母线×2、张角不变');
assert(approx(gScale.shortest, 2 * g.shortest, 1e-12), '等比缩放：最短路径×2');
const gT = coneUnfold3DGeometry({ center: [10, -5, 3] });
assert(gT.ok && approx(gT.shortest, g.shortest, 1e-12) && vecApprox(gT.center, [10, -5, 3]), '平移不改变最短路径');
for (const ax of ['x', 'y', 'z']) {
  const q = coneUnfold3DGeometry({ axis: ax });
  assert(q.ok && approx(q.shortest, g.shortest, 1e-12), `${ax} 轴换轴最短路径不变`);
}
const gfT = coneUnfold3DGeometry({ fromT: 0, toT: 1 });
assert(gfT.ok && gfT.sA === 0 && approx(gfT.sB, 2, 1e-12) && approx(gfT.shortest, 2, 1e-12), 'A 在顶点、B 在底圈，最短=母线 2');
const gStr = coneUnfold3DGeometry({ radius: '1', height: String(Math.sqrt(3)), center: ['0', '0', '0'], fromAngle: '0', toAngle: '180' });
assert(gStr.ok && approx(gStr.shortest, g.shortest, 1e-9), '数字字符串输入等价');
assert(approx(parseCone3Point(['1', '0', '0'])[0], 1, 1e-12) && parseCone3Point([1, 2]) === null, '点解析');
assert(num('2.5') === 2.5 && num('abc') === null, '严格数值解析');
const frX = cone3dFrame('x'), frY = cone3dFrame('y'), frZ = cone3dFrame('z');
assert(vecApprox(frZ.n, [0, 0, 1]) && vecApprox(frX.n, [1, 0, 0]) && vecApprox(frY.n, [0, 1, 0]), '三轴标架法向');

section('七、resolveConeunfold3D：图元、开关、样式、只读');
const r = resolveConeunfold3D({});
assert(r.ok && r.meta.itemCount === 114, '默认 114 图元（2 合法候选）');
assert(r.meta.segmentCount === 105 && r.meta.pointCount === 4 && r.meta.labelCount === 5, '图元分类计数 105/4/5');
assert(approx(r.meta.shortest, 2 * Math.SQRT2) && r.meta.best.k === 0, 'meta 读数');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('蚂蚁绕锥')), '读数标签含蚂蚁绕锥');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('扇形张角')), '读数标签含扇形张角');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('穿内部弦长')), '弦长对照标签');
assert(r.items.some((it) => it.type === 'point' && vecApprox(it.pos, r.meta.A, 1e-3)), 'A 端点球位于 A');
const rV = resolveConeunfold3D({ asVertices: true });
assert(rV.ok && rV.meta.pointCount === 21 && rV.meta.itemCount === 131, '顶点全开：4+1 锥顶+16 底圈=21 球，131 图元');
const rMin = resolveConeunfold3D({ asCone: false, asGeodesic: false, asUnfold: false, asEndpoints: false, asVertices: false, asReadouts: false });
assert(rMin.ok && rMin.meta.itemCount === 0, '全关零图元');
const rStyle = resolveConeunfold3D({ id: 'a'.repeat(64), coneColor: '#123456', pathColor: '#abcdef', sectorColor: '#0f0', opacity: 0.4, vertexSize: 0.2 });
assert(rStyle.ok && rStyle.meta.id === 'a'.repeat(64) && rStyle.meta.coneColor === '#123456' && rStyle.meta.pathColor === '#abcdef' && rStyle.meta.sectorColor === '#0f0', '64 字符 id 与样式透传');
assert(approx(rStyle.meta.opacity, 0.4) && approx(rStyle.meta.vertexSize, 0.2), '透明度与小球尺寸');
const state = { objects: [{ id: 'cn3d_b0' }, { id: 'cn3d_b0_2' }] };
const rAvoid = resolveConeunfold3D({ id: 'cn3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'cn3d_b0' || it.id === 'cn3d_b0_2'), 'state 中已有 id 自动避让');
assert(rAvoid.items.some((it) => it.id === 'cn3d_b0_3'), '避让后第三后缀可用');
const cmdIn = { radius: 2, height: 3, center: [1, 2, 3] };
const frozen = JSON.stringify(cmdIn);
resolveConeunfold3D(cmdIn, {});
assert(JSON.stringify(cmdIn) === frozen, '入参未被修改（只读）');

section('八、脏输入原子拒绝');
const rejects = [
  null, [], 'x', { radius: 0 }, { radius: 0.1 }, { radius: 21 }, { height: 0.1 }, { height: 21 },
  { center: [1, 2] }, { center: 'bad' }, { axis: 'w' },
  { fromAngle: -1 }, { toAngle: 361 }, { fromT: -0.1 }, { toT: 1.1 },
  { wind: -1 }, { wind: 9 }, { wind: 1.5 },
  { circleSegments: 5 }, { meridians: 2 }, { geoSegments: 7 }, { geoSegments: 257 }, { geoSegments: 8.5 },
  { vertexSize: 0 }, { vertexSize: 2 }, { asGeodesic: 'yes' }, { asCone: 1 },
  { colors: ['#fff'] }, { coneColor: 'red' }, { sectorColor: 'nothex' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of rejects) assert(resolveConeunfold3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('九、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'coneunfold3d', id: 'cn3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'coneunfold3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 114 && added.length === 114, '执行器落地 114 图元');
  assert(approx(rs[0].meta.shortest, 2 * Math.SQRT2) && rs[0].meta.best.k === 0, '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'coneunfold3d', id: 'cn3d' }, { op: 'coneunfold3d', id: 'cn3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'coneunfold3d', id: 'cn3d' }], api2)[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'coneunfold3d', id: 'cn3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 114, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((x) => x.ok === false), '3D 分支拒绝 2D 命令');
}

section('十、协议两侧一致性与 2D 隔离');
assert(BOARD3D_CONEUNFOLD_PROMPT_OPS.length === 1 && BOARD3D_CONEUNFOLD_PROMPT_OPS[0] === 'coneunfold3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_CONEUNFOLD_PROMPT.includes('coneunfold3d') && BOARD3D_CONEUNFOLD_PROMPT.includes('蚂蚁绕锥'), '提示词含命令与考点口径');
assert(BOARD3D_CONEUNFOLD_PROMPT.includes('2πr/L') && BOARD3D_CONEUNFOLD_PROMPT.includes('s_A²+s_B²−2·s_A·s_B·cos'), '提示词含扇形张角与最短公式口径');
assert(isConeunfold3DIntent('蚂蚁绕圆锥侧面爬最短路径') && isConeunfold3DIntent('圆锥侧面展开求最短'), '专属意图词命中');
assert(isConeunfold3DIntent('锥面测地线') && isConeunfold3DIntent('绕锥最短') && isConeunfold3DIntent('coneunfold3d 画一下'), '测地线/绕锥/英文意图命中');
assert(!isConeunfold3DIntent('画一个圆锥') && !isConeunfold3DIntent('画一条螺旋线'), '普通画圆锥/普通螺旋不命中');
assert(!isConeunfold3DIntent('圆柱侧面展开') && !isConeunfold3DIntent('蚂蚁绕圆柱侧面爬最短'), 'D79 圆柱侧面展开/绕柱不命中');
assert(!isConeunfold3DIntent('画长方体表面最短路径') && !isConeunfold3DIntent('长方体的展开图'), 'D78 长方体表面最短/2D 展开图不命中');
assert(!isConeunfold3DIntent('球的大圆') && !isConeunfold3DIntent('求两点之间的直线距离'), '球大圆/直线距离不命中');
assert(!isConeunfold3DIntent('x'.repeat(600) + '蚂蚁绕锥'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '蚂蚁绕圆锥侧面最短') === '3d', '后端 detect3d 命中圆锥侧面展开');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端普通 2D 语句仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '圆锥侧面展开') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '圆锥侧面展开') === '2d', '未显式 detect3d 不改 2D 默认');

section('十一、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_CONEUNFOLD_PROMPT') > np.lastIndexOf('BOARD3D_CYLUNFOLD_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'coneunfold3d'"), '命令面板登记 coneunfold3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 113 ops')), '注册表注释随 80 条更新');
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
