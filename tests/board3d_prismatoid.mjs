/**
 * 拟柱体体积公式 / 辛普森公式（prismatoid3d · D74）无头回归。
 *
 * 覆盖：常量与历史契约、prismatoid3DGeometry（默认正四棱台 S₀=4/Sₘ=2.25/S₁=1/h=2/V=28/6、
 *       棱锥 V=S₀h/3、棱柱 V=S₀h、棱台 V=h/3(S₀+√S₀S₁+S₁)、显式两环、Newell 面积、
 *       分块 Simpson 求和、平行判定、ratio 相似比、缩放/平移/数字字符串、脏输入原子拒绝）、
 *       resolvePrismatoid3D（开关组合、标注、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_prismatoid.mjs
 */
import {
  BOARD3D_PRISMATOID_PROMPT, BOARD3D_PRISMATOID_PROMPT_OPS,
  isPrismatoid3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_PRISMATOID_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  PZ3D_VERTS_MIN, PZ3D_VERTS_MAX, PZ3D_RATIO_MIN, PZ3D_RATIO_MAX,
  PZ3D_VERTEX_SIZE_MIN, PZ3D_VERTEX_SIZE_MAX, PZ3D_VERTEX_SIZE_DEFAULT,
  PZ3D_DEFAULT_BASE, PZ3D_DEFAULT_APEX, PZ3D_DEFAULT_RATIO,
  PZ3D_SOLID_COLOR, PZ3D_TOP_COLOR, PZ3D_MID_COLOR,
  num, parsePZ3Point, parsePZ3Ring, newellAreaVector, midRing, ringFromApex,
  prismatoid3DGeometry, resolvePrismatoid3D,
} from '../js/board3d-prismatoid.js';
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
const BASE4 = [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0]];

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length >= 74 && BOARD3D_ALL_CMDS[73] === 'prismatoid3d', 'canonical 注册表第 74 条为 prismatoid3d');
assert(BOARD3D_ALL_CMDS[72] === 'exsphere3d' && BOARD3D_ALL_CMDS[71] === 'octaballs3d', 'D72/D73 末条仍保留、仅追加');
assert(BOARD3D_PRISMATOID_OPS.length === 1 && BOARD3D_PRISMATOID_OPS[0] === 'prismatoid3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('prismatoid3d')), '新命令未并入任何历史冻结前缀');
assert(PZ3D_VERTS_MIN === 3 && PZ3D_VERTS_MAX === 12, '顶点环数边界 3~12');
assert(PZ3D_RATIO_MIN === 0 && PZ3D_RATIO_MAX === 1, 'ratio 边界 0~1');
assert(PZ3D_VERTEX_SIZE_MIN === 0.01 && PZ3D_VERTEX_SIZE_MAX === 1 && PZ3D_VERTEX_SIZE_DEFAULT === 0.08, '小球边界与默认');
assert(PZ3D_DEFAULT_BASE.length === 4 && PZ3D_DEFAULT_RATIO === 0.5 && vecApprox(PZ3D_DEFAULT_APEX, [0, 0, 4]), '默认正四棱台参数');
assert(new Set([PZ3D_SOLID_COLOR, PZ3D_TOP_COLOR, PZ3D_MID_COLOR]).size === 3, '三环配色互不相同');
assert(num('1.5') === 1.5 && num('abc') === null && num(NaN) === null, 'num 严格有限数');
assert(vecApprox(parsePZ3Point(['1', '0', '0']), [1, 0, 0]) && parsePZ3Point([1, 2]) === null, '点解析');
assert(parsePZ3Ring(BASE4).length === 4 && parsePZ3Ring([[0, 0, 0], [1, 0, 0]]) === null, '环解析');
assert(vecApprox(newellAreaVector(BASE4), [0, 0, 4], 1e-12) && approx(len(newellAreaVector(BASE4)), 4, 1e-12), 'Newell 面积向量=[0,0,4]、模=4');
assert(approx(newellAreaVector(BASE4)[2], 4, 1e-12), 'Newell 法向朝 +z');

section('二、默认正四棱台：S₀=4、Sₘ=2.25、S₁=1、h=2、V=28/6');
const g = prismatoid3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(g.mode === 'frustum' && g.isFrustum === true && g.isPrism === false && g.isPyramid === false, '默认识别为棱台');
assert(approx(g.s0, 4, 1e-12) && approx(g.sm, 2.25, 1e-12) && approx(g.s1, 1, 1e-12), '三面积 4 / 2.25 / 1');
assert(approx(g.height, 2, 1e-12) && approx(g.volume, 28 / 6, 1e-12), 'h=2、V=28/6≈4.6667');
assert(approx(g.kFromArea, 0.5, 1e-12), '相似比 k=√S₁/S₀=0.5');
assert(approx(g.volume, g.height * (g.s0 + Math.sqrt(g.s0 * g.s1) + g.s1) / 3, 1e-12), '棱台经典公式与 Simpson 一致');
assert(g.checks.parallelCheck < 1e-12 && g.checks.volumePartCheck < 1e-12, '平行与分块 Simpson 残差≈0');
assert(g.checks.classicCheck < 1e-12 && g.checks.ratioCheck < 1e-12, '经典公式与 ratio 残差≈0');
assert(g.top.length === 4 && g.top.every((p) => approx(p[2], 2, 1e-12)), '默认上底 z=2');
assert(g.mid.length === 4 && g.mid.every((p) => approx(Math.abs(p[0]), 0.75, 1e-12)), '中截面顶点 x=±0.75');

section('三、三特例：棱柱 V=S₀h、棱锥 V=S₀h/3、棱台 V=h/3(S₀+√S₀S₁+S₁)');
const gp = prismatoid3DGeometry({ base: BASE4, apex: [0, 0, 3] });
assert(gp.ok && gp.mode === 'pyramid' && gp.isPyramid, '棱锥模式识别');
assert(approx(gp.s0, 4) && approx(gp.sm, 1) && approx(gp.s1, 0) && approx(gp.height, 3), '棱锥 Sₘ=S₀/4、S₁=0、h=3');
assert(approx(gp.volume, 4, 1e-12) && gp.checks.classicCheck < 1e-12, '棱锥 V=S₀h/3=4');
const gpr = prismatoid3DGeometry({ base: BASE4, vector: [0, 0, 2] });
assert(gpr.ok && gpr.mode === 'prism' && gpr.isPrism, '棱柱模式识别');
assert(approx(gpr.s0, 4) && approx(gpr.sm, 4) && approx(gpr.s1, 4), '棱柱三面积相等');
assert(approx(gpr.volume, 8, 1e-12) && gpr.checks.classicCheck < 1e-12, '棱柱 V=S₀h=8');
const gf = prismatoid3DGeometry({ base: [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0]], top: [[0, 0, 3], [1, 0, 3], [1, 1, 3], [0, 1, 3]] });
assert(gf.ok && gf.isFrustum && approx(gf.volume, 7, 1e-12), '显式两环棱台 V=h/3(4+2+1)=7');
assert(approx(gf.height, 3, 1e-12) && gf.checks.classicCheck < 1e-12, '显式棱台 h=3、经典公式一致');
assert(gf.checks.parallelCheck < 1e-12 && gf.checks.volumePartCheck < 1e-12, '显式棱台平行与分块残差≈0');

section('四、Newell / 中点环 / 顶点生成纯函数');
const ring = ringFromApex(BASE4, [0, 0, 4], 0.5);
assert(ring.length === 4 && ring.every((p) => approx(p[2], 2, 1e-12)), 'ringFromApex 生成上底');
assert(midRing(BASE4, ring).every((p) => approx(Math.hypot(p[0], p[1]), Math.SQRT2 * 0.75, 1e-12)), 'midRing 为对应顶点中点');
const tri = [[0, 0, 0], [3, 0, 0], [0, 4, 0]];
assert(approx(len(newellAreaVector(tri)), 6, 1e-12), 'Newell 直角三角形面积 6');
assert(vecApprox(newellAreaVector(tri), [0, 0, 6], 1e-12), 'Newell 法向 +z');

section('五、缩放 / 平移 / 数字字符串 / 显式 base+top');
const gBig = prismatoid3DGeometry({ base: BASE4.map((p) => p.map((x) => x * 2)), apex: [0, 0, 8], ratio: 0.5 });
assert(gBig.ok && approx(gBig.volume, 8 * g.volume, 1e-9), '线性缩放 k=2 体积 ×8');
const gShift = prismatoid3DGeometry({ base: BASE4.map((p) => [p[0] + 10, p[1] - 5, p[2] + 3]), apex: [10, -5, 7], ratio: 0.5 });
assert(gShift.ok && approx(gShift.volume, g.volume, 1e-9), '平移体积不变');
const gStr = prismatoid3DGeometry({ base: BASE4.map((p) => p.map(String)), apex: ['0', '0', '4'], ratio: '0.5' });
assert(gStr.ok && approx(gStr.volume, g.volume, 1e-9), '数字字符串输入等价');
const gTri = prismatoid3DGeometry({ base: [[0, 0, 0], [2, 0, 0], [0, 2, 0]], apex: [0, 0, 3], ratio: 0 });
assert(gTri.ok && approx(gTri.volume, 2 * 3 / 3, 1e-12), '三棱锥（最小顶点环）体积=2');
const gHex = prismatoid3DGeometry({ base: Array.from({ length: 6 }, (_, i) => [Math.cos(i * Math.PI / 3), Math.sin(i * Math.PI / 3), 0]), apex: [0, 0, 2], ratio: 0 });
assert(gHex.ok && gHex.volume > 0, '六边形底面棱锥可行');

section('六、resolvePrismatoid3D：图元、开关、样式、只读');
const r = resolvePrismatoid3D({}, {});
assert(r.ok && r.items.length === 33, '默认 33 图元（12 底/侧棱 + 4 中截面 + 1 高线 + 1 垂足 + 12 小球 + 3 读数）');
assert(r.meta.lineCount === 17 && r.meta.pointCount === 13 && r.meta.labelCount === 3, '图元分类计数');
assert(approx(r.meta.volume, 28 / 6) && r.meta.isFrustum === true, 'meta 读数与特例标志');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('V=h/6(S₀+4Sₘ+S₁)')), 'Simpson 公式读数标签');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('棱台特例')), '棱台特例标签');
const rMin = resolvePrismatoid3D({ asSolid: false, asMid: false, asHeight: false, asVertices: false, asReadouts: false }, {});
assert(rMin.ok && rMin.items.length === 0, '全关零图元');
const rStyle = resolvePrismatoid3D({ id: 'a'.repeat(64), solidColor: '#123456', midColor: '#abcdef', opacity: 0.4, vertexSize: 0.2 }, {});
assert(rStyle.ok && rStyle.meta.id === 'a'.repeat(64) && rStyle.meta.solidColor === '#123456' && rStyle.meta.midColor === '#abcdef', '64 字符 id 与样式透传');
assert(approx(rStyle.meta.opacity, 0.4) && approx(rStyle.meta.vertexSize, 0.2), '透明度与小球尺寸');
const state = { objects: [{ id: 'pz3d_b0' }, { id: 'pz3d_b0_2' }] };
const rAvoid = resolvePrismatoid3D({ id: 'pz3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'pz3d_b0' || it.id === 'pz3d_b0_2'), 'state 中已有 id 自动避让');
assert(rAvoid.items.some((it) => it.id === 'pz3d_b0_3'), '避让后第三后缀可用');
const frozen = JSON.stringify({ base: BASE4, apex: [0, 0, 4], ratio: 0.5 });
resolvePrismatoid3D({ base: BASE4, apex: [0, 0, 4], ratio: 0.5 }, {});
assert(JSON.stringify({ base: BASE4, apex: [0, 0, 4], ratio: 0.5 }) === frozen, '入参未被修改（只读）');

section('七、脏输入原子拒绝');
const rejects = [
  null, [], 'x', { base: [[0, 0, 0], [1, 0, 0]] },
  { base: [[0, 0, 0], [1, 0, 0], [2, 0, 0]], apex: [0, 0, 3] },
  { base: BASE4, apex: 'bad' }, { base: BASE4, ratio: -0.1 }, { base: BASE4, ratio: 1.2 },
  { base: BASE4, vector: [0, 0, 0] }, { base: BASE4, top: [[0, 0, 2], [1, 0, 2]] },
  { base: BASE4, top: BASE4.map((p) => [p[0], p[1], 1 + p[0] * 0.1]) },
  { base: BASE4, apex: [0, 0, 0], ratio: 0.5 },
  { base: BASE4, apex: [0, 0, 4], ratio: 0.5, vertexSize: 0 },
  { base: BASE4, apex: [0, 0, 4], ratio: 0.5, asMid: 'yes' },
  { base: BASE4, apex: [0, 0, 4], ratio: 0.5, opacity: 'abc' },
  { base: BASE4, apex: [0, 0, 4], ratio: 0.5, solidColor: 'red' },
  { base: BASE4, apex: [0, 0, 4], ratio: 0.5, id: 'bad id' },
  { base: BASE4, apex: [0, 0, 4], ratio: 1, vector: [0, 0, 2] },
];
for (const c of rejects) assert(resolvePrismatoid3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('八、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'prismatoid3d', id: 'pz3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'prismatoid3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 33 && added.length === 33, '执行器落地 33 图元');
  assert(approx(rs[0].meta.volume, 28 / 6) && rs[0].meta.isFrustum === true, '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'prismatoid3d', id: 'pz3d' }, { op: 'prismatoid3d', id: 'pz3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'prismatoid3d', id: 'pz3d' }], api2)[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'prismatoid3d', id: 'pz3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 33, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((x) => x.ok === false), '3D 分支拒绝 2D 命令');
}

section('九、协议两侧一致性与 2D 隔离');
assert(BOARD3D_PRISMATOID_PROMPT_OPS.length === 1 && BOARD3D_PRISMATOID_PROMPT_OPS[0] === 'prismatoid3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_PRISMATOID_PROMPT.includes('prismatoid3d') && BOARD3D_PRISMATOID_PROMPT.includes('V=h/6·(S₀+4Sₘ+S₁)'), '提示词含命令与 Simpson 口径');
assert(BOARD3D_PRISMATOID_PROMPT.includes('V=S₀h/3') && BOARD3D_PRISMATOID_PROMPT.includes('√(S₀S₁)'), '提示词含棱锥/棱台特例口径');
assert(isPrismatoid3DIntent('用拟柱体体积公式求体积') && isPrismatoid3DIntent('辛普森公式求棱台体积'), '专属意图词命中');
assert(isPrismatoid3DIntent('棱柱棱锥棱台统一体积公式') && isPrismatoid3DIntent('中截面体积公式'), '统一公式意图命中');
assert(isPrismatoid3DIntent('prismatoid 中截面 Simpson'), '英文意图命中');
assert(!isPrismatoid3DIntent('画一个棱柱') && !isPrismatoid3DIntent('画棱锥和棱台'), '普通画立体不误命中');
assert(!isPrismatoid3DIntent('画三角形中位线') && !isPrismatoid3DIntent('梯形中位线'), '2D 中位线不命中');
assert(!isPrismatoid3DIntent('画四面体旁切球'), 'D73 旁切球不误命中');
assert(!isPrismatoid3DIntent('x'.repeat(600) + '拟柱体'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '拟柱体体积公式') === '3d', '后端 detect3d 命中拟柱体');
assert(resolveBoardMode({ detect3d: true }, '画三角形中位线') === '2d', '后端 2D 意图仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '拟柱体体积公式') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '拟柱体体积公式') === '2d', '未显式 detect3d 不改 2D 默认');

section('十、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_PRISMATOID_PROMPT') > np.lastIndexOf('BOARD3D_EXSPHERE_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'prismatoid3d'"), '命令面板登记 prismatoid3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 117 ops')), '注册表注释随 77 条更新');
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
