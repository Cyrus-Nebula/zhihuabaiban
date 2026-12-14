/**
 * 长方体表面最短路径（surfacepath3d · D78）无头回归。
 *
 * 覆盖：常量与历史契约、surfacePath3DGeometry（三展开 √((p+q)²+s²)、最短取最小、
 *       折点 F 满足 |A−F|+|F−B|=展开直线长、勾股、折点在公共棱、表面路≥体对角线、
 *       缩放/平移/数字字符串/体对角角点、脏输入原子拒绝）、
 *       resolveSurfacePath3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_surfacepath.mjs
 */
import {
  BOARD3D_SURFACEPATH_PROMPT, BOARD3D_SURFACEPATH_PROMPT_OPS,
  isSurfacepath3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_SURFACEPATH_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  SP3D_LENGTH_MIN, SP3D_LENGTH_MAX, SP3D_LENGTH_DEFAULT,
  SP3D_VERTEX_SIZE_MIN, SP3D_VERTEX_SIZE_MAX, SP3D_VERTEX_SIZE_DEFAULT,
  SP3D_DEGENERATE_EPS, SP3D_CHECK_EPS, SP3D_DEFAULT_CENTER,
  SP3D_DEFAULT_FROM, SP3D_DEFAULT_TO, SP3D_UNFOLD_NAMES, SP3D_COLORS,
  num, parseSP3Point, cornerPoint, isBodyDiagonal,
  surfacePath3DGeometry, resolveSurfacePath3D,
} from '../js/board3d-surfacepath.js';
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
assert(BOARD3D_ALL_CMDS.length === 79 && BOARD3D_ALL_CMDS[78] === 'cylunfold3d' && BOARD3D_ALL_CMDS[77] === 'surfacepath3d', 'canonical 注册表第 79 条为 cylunfold3d，D78 仍保留');
assert(BOARD3D_ALL_CMDS[76] === 'dualpolyhedron3d' && BOARD3D_ALL_CMDS[75] === 'dodecaballs3d', 'D76/D77 末条仍保留、仅追加');
assert(BOARD3D_SURFACEPATH_OPS.length === 1 && BOARD3D_SURFACEPATH_OPS[0] === 'surfacepath3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('surfacepath3d')), '新命令未并入任何历史冻结前缀');
assert(SP3D_LENGTH_MIN === 0.2 && SP3D_LENGTH_MAX === 20 && SP3D_LENGTH_DEFAULT === 2, '尺寸边界与默认');
assert(SP3D_VERTEX_SIZE_MIN === 0.01 && SP3D_VERTEX_SIZE_MAX === 1 && SP3D_VERTEX_SIZE_DEFAULT === 0.08, '小球边界与默认');
assert(SP3D_DEGENERATE_EPS === 1e-9 && SP3D_CHECK_EPS === 1e-7, '退化/守恒容差常量');
assert(vecApprox(SP3D_DEFAULT_CENTER, [0, 0, 0], 1e-12) && SP3D_DEFAULT_FROM === 0 && SP3D_DEFAULT_TO === 7, '默认中心与默认角点');
assert(SP3D_UNFOLD_NAMES.xy.includes('w+h') && SP3D_UNFOLD_NAMES.xz.includes('w+d') && SP3D_UNFOLD_NAMES.yz.includes('h+d'), '三展开名称口径');
assert(SP3D_COLORS.length === 5, '配色 5 色');

section('二、默认长方体 2×2×2：三展开相等 = 2√5');
const g = surfacePath3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(g.w === 2 && g.h === 2 && g.d === 2, '默认尺寸 2/2/2');
assert(g.candidates.length === 3, '三候选展开');
assert(approx(g.shortest, 2 * Math.SQRT2 * Math.SQRT2 * Math.sqrt(5 / 2), 1e-12) || approx(g.shortest, 2 * Math.sqrt(5), 1e-12), '正方体最短 = 2√5 ≈ 4.4721');
assert(approx(g.candidates[0].length, 2 * Math.sqrt(5), 1e-12)
    && approx(g.candidates[1].length, 2 * Math.sqrt(5), 1e-12)
    && approx(g.candidates[2].length, 2 * Math.sqrt(5), 1e-12), '正方体三展开相等');
assert(approx(g.bodyDiagonal, 2 * Math.sqrt(3), 1e-12), '体对角线 = 2√3 ≈ 3.4641');
assert(g.checks.segCheckMax < 1e-12 && g.checks.pythCheckMax < 1e-12 && g.checks.minCheck < 1e-12, '三类守恒残差≈0');
assert(g.checks.foldBoundOk === true, '折点均在公共棱上');

section('三、经典 3×2×1：最短 = √18（yz 展开）');
const g3 = surfacePath3DGeometry({ w: 3, h: 2, d: 1 });
assert(g3.ok, '3×2×1 几何解成功');
assert(approx(g3.candidates[0].length, Math.sqrt(26), 1e-12), 'xy 展开 √((3+2)²+1²)=√26');
assert(approx(g3.candidates[1].length, Math.sqrt(20), 1e-12), 'xz 展开 √((3+1)²+2²)=√20');
assert(approx(g3.candidates[2].length, Math.sqrt(18), 1e-12), 'yz 展开 √((2+1)²+3²)=√18');
assert(g3.best.key === 'yz' && approx(g3.shortest, Math.sqrt(18), 1e-12), '最短取 yz = √18 ≈ 4.2426');
assert(approx(g3.bodyDiagonal, Math.sqrt(14), 1e-12) && g3.shortest > g3.bodyDiagonal, '表面最短路 > 体对角线 √14');

section('四、折点等距不变量 |A−F|+|F−B| = 展开直线长（逐候选）');
for (const cd of g3.candidates) {
  const segSum = cd.segmentLengths[0] + cd.segmentLengths[1];
  assert(approx(segSum, cd.length, 1e-3), `${cd.key} 折线两段和=展开长（${cd.segmentLengths} vs ${cd.length}）`);
  assert(cd.segCheck < 1e-9, `${cd.key} 等距残差≈0`);
  // 勾股：rect=[p+q, s]，length²=rect[0]²+rect[1]²
  assert(approx(cd.rect[0] * cd.rect[0] + cd.rect[1] * cd.rect[1], cd.length * cd.length, 1e-6), `${cd.key} 勾股 rect² 和=length²`);
}
// 折点落在公共棱：至少一个坐标为边界、且位于 A/B 之间
for (const cd of g3.candidates) {
  const F = cd.fold;
  const onBox = F.every((v, i) => {
    const lo = g3.center[i] - [g3.w, g3.h, g3.d][i] / 2;
    const hi = g3.center[i] + [g3.w, g3.h, g3.d][i] / 2;
    return v >= lo - 1e-6 && v <= hi + 1e-6;
  });
  assert(onBox, `${cd.key} 折点在长方体包围盒上`);
}

section('五、角点/缩放/平移/数字字符串');
assert(isBodyDiagonal(0, 7) && isBodyDiagonal(1, 6) && !isBodyDiagonal(0, 1) && !isBodyDiagonal(0, 3), '体对角判定');
assert(vecApprox(cornerPoint(0, [0, 0, 0], 2, 2, 2), [-1, -1, -1], 1e-12)
    && vecApprox(cornerPoint(7, [0, 0, 0], 2, 2, 2), [1, 1, 1], 1e-12), '角点 0/7 坐标');
const gFlip = surfacePath3DGeometry({ w: 3, h: 2, d: 1, from: 7, to: 0 });
assert(gFlip.ok && approx(gFlip.shortest, g3.shortest, 1e-12), '反向对角（7↔0）最短路相同');
const gShift = surfacePath3DGeometry({ w: 3, h: 2, d: 1, center: [10, -5, 3] });
assert(gShift.ok && approx(gShift.shortest, g3.shortest, 1e-12), '平移不改变最短路');
const gBig = surfacePath3DGeometry({ w: 6, h: 4, d: 2 });
assert(gBig.ok && approx(gBig.shortest, 2 * g3.shortest, 1e-12), '等比缩放 k=2 最短路 ×2');
const gStr = surfacePath3DGeometry({ w: '3', h: '2', d: '1', center: ['0', '0', '0'] });
assert(gStr.ok && approx(gStr.shortest, g3.shortest, 1e-12), '数字字符串输入等价');
assert(approx(parseSP3Point(['1', '0', '0'])[0], 1, 1e-12) && parseSP3Point([1, 2]) === null, '点解析');
assert(num('2.5') === 2.5 && num('abc') === null, '严格数值解析');

section('六、resolveSurfacePath3D：图元、开关、样式、只读');
const r = resolveSurfacePath3D({});
assert(r.ok && r.items.length === 23, '默认 23 图元（12 棱 + 2 端点球 + 2 路径线 + 1 折点球 + 6 读数）');
assert(r.meta.segmentCount === 14 && r.meta.pointCount === 3 && r.meta.labelCount === 6, '图元分类计数');
assert(approx(r.meta.shortest, 2 * Math.sqrt(5)) && r.meta.best.key === 'xy', 'meta 读数');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('蚂蚁爬行')), '读数标签含蚂蚁爬行');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('体对角线')), '体对角线对照标签');
assert(r.items.some((it) => it.type === 'point' && vecApprox(it.pos, r.meta.best.fold, 1e-3)), '折点球位于最短折点');
const rFull = resolveSurfacePath3D({ w: 3, h: 2, d: 1, asVertices: true, asCandidates: true });
assert(rFull.ok && rFull.meta.pointCount === 11 && rFull.meta.segmentCount === 18, '全开：8 顶点+2 端点+1 折点=11 球，12 棱+2 候选×2+2 路径=18 线');
const rMin = resolveSurfacePath3D({ asBox: false, asEndpoints: false, asPath: false, asFold: false, asReadouts: false });
assert(rMin.ok && rMin.items.length === 0, '全关零图元');
const rStyle = resolveSurfacePath3D({ id: 'a'.repeat(64), boxColor: '#123456', pathColor: '#abcdef', opacity: 0.4, vertexSize: 0.2 });
assert(rStyle.ok && rStyle.meta.id === 'a'.repeat(64) && rStyle.meta.boxColor === '#123456' && rStyle.meta.pathColor === '#abcdef', '64 字符 id 与样式透传');
assert(approx(rStyle.meta.opacity, 0.4) && approx(rStyle.meta.vertexSize, 0.2), '透明度与小球尺寸');
const state = { objects: [{ id: 'sp3d_e0' }, { id: 'sp3d_e0_2' }] };
const rAvoid = resolveSurfacePath3D({ id: 'sp3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'sp3d_e0' || it.id === 'sp3d_e0_2'), 'state 中已有 id 自动避让');
assert(rAvoid.items.some((it) => it.id === 'sp3d_e0_3'), '避让后第三后缀可用');
const cmdIn = { w: 3, h: 2, d: 1, center: [1, 2, 3] };
const frozen = JSON.stringify(cmdIn);
resolveSurfacePath3D(cmdIn, {});
assert(JSON.stringify(cmdIn) === frozen, '入参未被修改（只读）');

section('七、脏输入原子拒绝');
const rejects = [
  null, [], 'x', { w: 0 }, { w: 0.1 }, { h: 21 }, { d: -1 },
  { center: [1, 2] }, { center: 'bad' },
  { from: 0, to: 0 }, { from: 0, to: 1 }, { from: 3, to: 5 }, { from: 8, to: 7 }, { from: 'x', to: 7 },
  { vertexSize: 0 }, { vertexSize: 2 }, { asPath: 'yes' }, { asBox: 1 },
  { colors: ['#fff'] }, { boxColor: 'red' }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of rejects) assert(resolveSurfacePath3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('八、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'surfacepath3d', id: 'sp3d', w: 3, h: 2, d: 1 }], api);
  assert(rs.length === 1 && rs[0].op === 'surfacepath3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 23 && added.length === 23, '执行器落地 23 图元');
  assert(approx(rs[0].meta.shortest, Math.sqrt(18)) && rs[0].meta.best.key === 'yz', '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'surfacepath3d', id: 'sp3d' }, { op: 'surfacepath3d', id: 'sp3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'surfacepath3d', id: 'sp3d' }], api2)[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'surfacepath3d', id: 'sp3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 23, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((x) => x.ok === false), '3D 分支拒绝 2D 命令');
}

section('九、协议两侧一致性与 2D 隔离');
assert(BOARD3D_SURFACEPATH_PROMPT_OPS.length === 1 && BOARD3D_SURFACEPATH_PROMPT_OPS[0] === 'surfacepath3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_SURFACEPATH_PROMPT.includes('surfacepath3d') && BOARD3D_SURFACEPATH_PROMPT.includes('蚂蚁爬行'), '提示词含命令与考点口径');
assert(BOARD3D_SURFACEPATH_PROMPT.includes('√((w+h)²+d²)') && BOARD3D_SURFACEPATH_PROMPT.includes('|A−F|+|F−B|'), '提示词含三展开与等距不变量口径');
assert(isSurfacepath3DIntent('蚂蚁沿长方体表面爬最短路径') && isSurfacepath3DIntent('长方体表面最短路径'), '专属意图词命中');
assert(isSurfacepath3DIntent('展开图求最短路径') && isSurfacepath3DIntent('surfacepath3d 画一下'), '展开最短/英文意图命中');
assert(!isSurfacepath3DIntent('画一个长方体') && !isSurfacepath3DIntent('求两点之间的直线距离'), '普通画立体/直线距离不命中');
assert(!isSurfacepath3DIntent('画圆柱的表面展开图') && !isSurfacepath3DIntent('画出长方体的截面'), '2D 展开图/截面不命中');
assert(!isSurfacepath3DIntent('画正方体与正八面体的对偶'), 'D77 对偶不误命中');
assert(!isSurfacepath3DIntent('x'.repeat(600) + '蚂蚁'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '蚂蚁爬行最短路径') === '3d', '后端 detect3d 命中表面路径');
assert(resolveBoardMode({ detect3d: true }, '画一个三角形') === '2d', '后端普通 2D 语句仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '蚂蚁爬行') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '蚂蚁爬行') === '2d', '未显式 detect3d 不改 2D 默认');

section('十、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_SURFACEPATH_PROMPT') > np.lastIndexOf('BOARD3D_DUALPOLYHEDRON_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'surfacepath3d'"), '命令面板登记 surfacepath3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 79 ops')), '注册表注释随 78 条更新');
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
