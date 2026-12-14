/**
 * 柏拉图立体对偶嵌套（dualpolyhedron3d · D77）无头回归。
 *
 * 覆盖：常量与历史契约、platonicSolid/dualPolyhedron3DGeometry（五种柏拉图立体的
 *       拓扑互换 V↔F/E 不变、对偶棱⊥原棱、对偶面心=原顶点方向、对偶面心距=radius·r/R、
 *       对偶顶点到心恒 radius、缩放/平移/数字字符串、radius 显式、脏输入原子拒绝）、
 *       resolveDualpolyhedron3D（图元、开关、样式、64 字符 id、state 避让、只读）、
 *       执行器集成（逐项落地、id 冲突、getState 降级、api 失败、2D 隔离）、
 *       协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_dualpolyhedron.mjs
 */
import {
  BOARD3D_DUALPOLYHEDRON_PROMPT, BOARD3D_DUALPOLYHEDRON_PROMPT_OPS,
  isDualpolyhedron3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_DUALPOLYHEDRON_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  D3D_LENGTH_MIN, D3D_LENGTH_MAX, D3D_LENGTH_DEFAULT,
  D3D_RADIUS_MIN, D3D_RADIUS_MAX,
  D3D_VERTEX_SIZE_MIN, D3D_VERTEX_SIZE_MAX, D3D_VERTEX_SIZE_DEFAULT,
  D3D_DEGENERATE_EPS, D3D_CHECK_EPS, D3D_DEFAULT_CENTER, D3D_DEFAULT_SOLID,
  D3D_DUAL_NAMES, D3D_SOLID_NAMES, D3D_COLORS,
  num, parseD3Point, normalizeD3Solid, platonicSolid,
  dualPolyhedron3DGeometry, resolveDualpolyhedron3D,
} from '../js/board3d-dualpolyhedron.js';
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
assert(BOARD3D_ALL_CMDS.length === 79 && BOARD3D_ALL_CMDS[78] === 'cylunfold3d' && BOARD3D_ALL_CMDS[77] === 'surfacepath3d' && BOARD3D_ALL_CMDS[76] === 'dualpolyhedron3d', 'canonical 注册表第 79 条为 cylunfold3d，D77/D78 仍保留');
assert(BOARD3D_ALL_CMDS[75] === 'dodecaballs3d' && BOARD3D_ALL_CMDS[74] === 'icoballs3d', 'D75/D76 末条仍保留、仅追加');
assert(BOARD3D_DUALPOLYHEDRON_OPS.length === 1 && BOARD3D_DUALPOLYHEDRON_OPS[0] === 'dualpolyhedron3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('dualpolyhedron3d')), '新命令未并入任何历史冻结前缀');
assert(D3D_LENGTH_MIN === 0.2 && D3D_LENGTH_MAX === 20 && D3D_LENGTH_DEFAULT === 2, '棱长边界与默认');
assert(D3D_RADIUS_MIN === 0.02 && D3D_RADIUS_MAX === 40, '对偶半径边界');
assert(D3D_VERTEX_SIZE_MIN === 0.01 && D3D_VERTEX_SIZE_MAX === 1 && D3D_VERTEX_SIZE_DEFAULT === 0.08, '小球边界与默认');
assert(D3D_DEGENERATE_EPS === 1e-9 && D3D_CHECK_EPS === 1e-7, '退化/守恒容差常量');
assert(vecApprox(D3D_DEFAULT_CENTER, [0, 0, 0], 1e-12) && D3D_DEFAULT_SOLID === 'cube', '默认中心与默认立体');
assert(D3D_DUAL_NAMES.cube === '正八面体' && D3D_DUAL_NAMES.octahedron === '正方体' && D3D_DUAL_NAMES.tetrahedron.includes('自对偶'), '对偶配对名称');
assert(D3D_DUAL_NAMES.icosahedron === '正十二面体' && D3D_DUAL_NAMES.dodecahedron === '正二十面体', '对偶配对名称（十二/二十）');
assert(new Set(D3D_COLORS).size === 3 && new Set(Object.values(D3D_SOLID_NAMES)).size === 5, '配色与立体名称互异');
assert(num('1.5') === 1.5 && num('abc') === null && num(NaN) === null, 'num 严格有限数');
assert(vecApprox(parseD3Point(['1', '0', '0']), [1, 0, 0]) && parseD3Point([1, 2]) === null, '点解析');
assert(normalizeD3Solid('正方体') === 'cube' && normalizeD3Solid('正二十面体') === 'icosahedron' && normalizeD3Solid('bad') === null, 'solid 别名归一');

section('二、默认正方体对偶：V8/E12/F6 → V6/E12/F8');
const g = dualPolyhedron3DGeometry({});
assert(g.ok, '默认几何解成功');
assert(g.kind === 'cube' && g.name === '正方体' && g.dualName === '正八面体', '默认正方体→正八面体');
assert(g.vertexCount === 8 && g.edgeCount === 12 && g.faceCount === 6, '原立体拓扑 8/12/6');
assert(g.dualVertexCount === 6 && g.dualEdgeCount === 12 && g.dualFaceCount === 8, '对偶拓扑 6/12/8（V↔F 互换、E 不变）');
assert(g.checks.topoCheck === 0 && g.checks.dualEuler === 2 && g.checks.edgeFaceCountCheck === 0, '拓扑互换与欧拉守恒残差 0');
assert(g.checks.perpCheck < 1e-9 && g.checks.directionCheck < 1e-9 && g.checks.faceDistCheck < 1e-9, '对偶棱垂直/面心方向/面心距残差≈0');
assert(g.checks.radiusCheck < 1e-9, '对偶顶点到心恒 radius');
assert(approx(g.radius, 1, 1e-12) && approx(g.expectDist, 1 * g.r / g.R, 1e-12), '默认 radius=r=a/2=1 且面心距=radius·r/R');
assert(g.dualVertices.every((p) => approx(dist(p, g.center), g.radius, 1e-12)), '6 对偶顶点落在 radius 球上');

section('三、五种柏拉图立体对偶配对与守恒');
const expected = {
  tetrahedron: { V: 4, E: 6, F: 4, dV: 4, dE: 6, dF: 4 },
  cube: { V: 8, E: 12, F: 6, dV: 6, dE: 12, dF: 8 },
  octahedron: { V: 6, E: 12, F: 8, dV: 8, dE: 12, dF: 6 },
  icosahedron: { V: 12, E: 30, F: 20, dV: 20, dE: 30, dF: 12 },
  dodecahedron: { V: 20, E: 30, F: 12, dV: 12, dE: 30, dF: 20 },
};
for (const solid of Object.keys(expected)) {
  const e = expected[solid];
  const q = dualPolyhedron3DGeometry({ solid });
  assert(q.ok, `${solid} 几何解成功`);
  assert(q.vertexCount === e.V && q.edgeCount === e.E && q.faceCount === e.F, `${solid} 原拓扑 ${e.V}/${e.E}/${e.F}`);
  assert(q.dualVertexCount === e.dV && q.dualEdgeCount === e.dE && q.dualFaceCount === e.dF, `${solid} 对偶拓扑 ${e.dV}/${e.dE}/${e.dF}`);
  assert(q.checks.dualEuler === 2 && q.checks.perpCheck < 1e-9 && q.checks.directionCheck < 1e-9 && q.checks.faceDistCheck < 1e-9, `${solid} 欧拉/垂直/方向/面心距守恒`);
  assert(q.dualName === D3D_DUAL_NAMES[solid], `${solid} 对偶配对名称正确`);
}

section('四、纯函数 platonicSolid 与极对偶关系');
const P = platonicSolid('cube', 2, [0, 0, 0]);
assert(P.V.length === 8 && P.edges.length === 12 && P.faces.length === 6, 'platonicSolid 正方体拓扑');
assert(approx(P.R, Math.sqrt(3), 1e-12) && approx(P.r, 1, 1e-12), '正方体 R=√3a/2、r=a/2（a=2）');
assert(P.name === '正方体' && P.dualName === '正八面体', 'platonicSolid 名称');
const Pico = platonicSolid('icosahedron', 2, [0, 0, 0]);
assert(Pico.V.length === 12 && Pico.edges.length === 30 && Pico.faces.length === 20, 'platonicSolid 二十面体拓扑');
// 极对偶核心：对偶面心 = 原顶点方向 × radius·r/R；此处验证默认 radius=r 时面心距=r²/R。
const dCube = dualPolyhedron3DGeometry({ solid: 'cube' });
assert(approx(dCube.expectDist, dCube.r * dCube.r / P.R, 1e-12), '极对偶面心距 = r²/R（默认 radius=r）');

section('五、radius 显式 / 缩放 / 平移 / 数字字符串');
const rExp = dualPolyhedron3DGeometry({ solid: 'cube', radius: 1.3 });
assert(rExp.ok && approx(rExp.radius, 1.3, 1e-12), '显式 radius');
assert(rExp.checks.perpCheck < 1e-9 && rExp.checks.directionCheck < 1e-9 && rExp.checks.faceDistCheck < 1e-9, '显式 radius 仍守恒');
assert(approx(rExp.expectDist, 1.3 * rExp.r / rExp.R, 1e-12), '显式 radius 面心距=radius·r/R');
const gBig = dualPolyhedron3DGeometry({ a: 4 });
assert(gBig.ok && gBig.vertexCount === 8 && gBig.checks.perpCheck < 1e-9, '棱长×2 对偶仍守恒');
assert(approx(gBig.radius, 2, 1e-12) && approx(gBig.expectDist, 2 * gBig.r / gBig.R, 1e-12), '棱长×2 radius 线性缩放');
const gShift = dualPolyhedron3DGeometry({ a: 2, center: [1, 2, 3] });
assert(gShift.ok && vecApprox(gShift.center, [1, 2, 3], 1e-12), '平移中心随 center');
assert(gShift.dualVertices.every((p) => approx(dist(p, gShift.center), gShift.radius, 1e-12)), '平移后对偶顶点到新心恒 radius');
const gStr = dualPolyhedron3DGeometry({ a: '2', center: ['0', '0', '0'], solid: 'cube' });
assert(gStr.ok && gStr.dualVertexCount === 6, '数字字符串输入等价');

section('六、脏输入原子拒绝');
const rejects = [
  null, [], 'x', { a: 0 }, { a: 21 }, { a: 'abc' }, { center: 'bad' },
  { center: [1, 2] }, { center: [1, 2, 'x'] }, { solid: 'bad' }, { solid: '三角形' },
  { radius: 0 }, { radius: 41 }, { radius: 'abc' },
  { vertexSize: 0 }, { vertexSize: 1.1 }, { asOriginal: false, asDual: false },
  { asDual: 'yes' }, { opacity: 'abc' }, { originalColor: 'red' },
  { colors: ['#111111', '#222222'] }, { colors: ['#111111', 'bad', '#333333'] },
];
for (const c of rejects) assert(resolveDualpolyhedron3D(c).ok === false, '原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('七、resolveDualpolyhedron3D：图元、开关、样式、只读');
const r = resolveDualpolyhedron3D({});
assert(r.ok && r.meta.itemCount === 58 && r.items.length === 58, '默认正方体 58 图元（12原棱+12对偶棱+8原顶点+6对偶顶点+8对偶面心+8径向线+4读数）');
assert(r.meta.segmentCount === 32 && r.meta.pointCount === 22 && r.meta.labelCount === 4, '图元分类计数 32/22/4');
assert(r.meta.dualVertexCount === 6 && r.meta.dualEdgeCount === 12 && r.meta.dualFaceCount === 8, 'meta 对偶拓扑计数');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('正方体 ↔ 正八面体')), '对偶配对读数标签');
assert(r.items.some((it) => it.type === 'label' && it.text.includes('对偶棱⊥原棱')), '垂直残差读数标签');
const rTetra = resolveDualpolyhedron3D({ solid: 'tetrahedron' });
assert(rTetra.ok && rTetra.meta.itemCount === 32 && rTetra.meta.dualName.includes('自对偶'), '正四面体自对偶 32 图元');
const rDodeca = resolveDualpolyhedron3D({ solid: 'dodecahedron' });
assert(rDodeca.ok && rDodeca.meta.dualName === '正二十面体' && rDodeca.meta.dualVertexCount === 12, '正十二面体→正二十面体');
const rMin = resolveDualpolyhedron3D({ asOriginal: false, asDualCenters: false, asCorrespondence: false, asReadouts: false });
assert(rMin.ok && rMin.meta.itemCount === 18, '只留 12 对偶棱 + 6 对偶顶点 = 18');
const rStyle = resolveDualpolyhedron3D({ id: 'a'.repeat(64), originalColor: '#123456', dualColor: '#654321', colors: ['#111111', '#222222', '#333333'], opacity: 0.4, vertexSize: 0.2 });
assert(rStyle.ok && rStyle.meta.id === 'a'.repeat(64) && rStyle.meta.originalColor === '#123456' && rStyle.meta.dualColor === '#654321', '64 字符 id 与样式透传');
assert(approx(rStyle.meta.opacity, 0.4) && approx(rStyle.meta.vertexSize, 0.2), '透明度与小球尺寸');
const state = { objects: [{ id: 'dp3d_oe0' }, { id: 'dp3d_oe0_2' }] };
const rAvoid = resolveDualpolyhedron3D({ id: 'dp3d' }, state);
assert(rAvoid.ok && !rAvoid.items.some((it) => it.id === 'dp3d_oe0' || it.id === 'dp3d_oe0_2'), 'state 中已有 id 自动避让');
assert(rAvoid.items.some((it) => it.id === 'dp3d_oe0_3'), '避让后第三后缀可用');
const frozen = JSON.stringify({ a: 2, center: [0, 0, 0], solid: 'cube' });
resolveDualpolyhedron3D({ a: 2, center: [0, 0, 0], solid: 'cube' }, {});
assert(JSON.stringify({ a: 2, center: [0, 0, 0], solid: 'cube' }) === frozen, '入参未被修改（只读）');

section('八、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'dualpolyhedron3d', solid: 'cube' }], api);
  assert(rs.length === 1 && rs[0].op === 'dualpolyhedron3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 58 && added.length === 58, '执行器落地 58 图元');
  assert(rs[0].meta.dualName === '正八面体' && rs[0].meta.dualVertexCount === 6, '执行器 meta 读数');
  let addCalls = 0;
  const apiDup = { add: () => { addCalls++; return true; }, getState: () => ({}) };
  const rs2 = applyBoard3DCommands([{ op: 'dualpolyhedron3d', id: 'dp3d' }, { op: 'dualpolyhedron3d', id: 'dp3d' }], apiDup);
  assert(rs2.length === 2 && rs2[0].ok && !rs2[1].ok && rs2[1].failed.length > 0, '同批重复 id 第二条分项失败');
  assert(addCalls === rs2[0].count, '冲突图元未落入 api.add（known 层拦截）');
  const api2 = { add: (it) => it.id, getState: () => { throw new Error('boom'); } };
  assert(applyBoard3DCommands([{ op: 'dualpolyhedron3d' }], api2)[0].ok === true, 'getState 抛错降级为空场景仍成功');
  const api3 = { add: () => null, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'dualpolyhedron3d' }], api3);
  assert(rs4[0].ok === false && rs4[0].failed.length === 58, 'api.add 返回 null 全部分项失败');
  const rs5 = applyBoard3DCommands([{ op: 'add3d' }, { op: 'point' }, { op: 'segment' }], api);
  assert(rs5.every((x) => x.ok === false), '3D 分支拒绝 2D 命令');
  const rs6 = applyBoard3DCommands([{ op: 'dualpolyhedron3d', solid: 'bad' }], api);
  assert(rs6[0].ok === false, '执行器拒绝脏 solid');
}

section('九、协议两侧一致性与 2D 隔离');
assert(BOARD3D_DUALPOLYHEDRON_PROMPT_OPS.length === 1 && BOARD3D_DUALPOLYHEDRON_PROMPT_OPS[0] === 'dualpolyhedron3d', '提示词 OP 集与执行器一致');
assert(BOARD3D_DUALPOLYHEDRON_PROMPT.includes('dualpolyhedron3d') && BOARD3D_DUALPOLYHEDRON_PROMPT.includes('对偶棱⊥原棱'), '提示词含命令与守恒口径');
assert(BOARD3D_DUALPOLYHEDRON_PROMPT.includes('radius·r/R') && BOARD3D_DUALPOLYHEDRON_PROMPT.includes("V'=F"), '提示词含面心距与拓扑互换口径');
assert(isDualpolyhedron3DIntent('画正方体与正八面体的对偶嵌套') && isDualpolyhedron3DIntent('柏拉图立体对偶'), '专属意图词命中');
assert(isDualpolyhedron3DIntent('正多面体对偶') && isDualpolyhedron3DIntent('十二面体与二十面体对偶'), '专属词命中');
assert(isDualpolyhedron3DIntent('dualpolyhedron3d 画对偶'), '英文意图命中');
assert(!isDualpolyhedron3DIntent('画正十二面体三球切接') && !isDualpolyhedron3DIntent('画正方体三球'), 'D69/D71/D72/D75/D76 三球不误命中');
assert(!isDualpolyhedron3DIntent('画正十二面体截面') && !isDualpolyhedron3DIntent('画一个正方体'), '截面与普通正多面体不误命中');
assert(!isDualpolyhedron3DIntent('画三角形的对偶三角形') && !isDualpolyhedron3DIntent('2D 线对偶'), '2D 对偶不命中');
assert(!isDualpolyhedron3DIntent('x'.repeat(600) + '对偶多面体'), '超长输入截断不误命中');
assert(resolveBoardMode({ detect3d: true }, '柏拉图立体对偶') === '3d', '后端 detect3d 命中 D77');
assert(resolveBoardMode({ detect3d: true }, '画三角形内切圆') === '2d', '后端 2D 意图仍走 2D');
assert(resolveBoardMode({ mode: '2d' }, '对偶多面体') === '2d', '显式 mode 优先');
assert(resolveBoardMode({}, '对偶多面体') === '2d', '未显式 detect3d 不改 2D 默认');

section('十、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_DUALPOLYHEDRON_PROMPT') > np.lastIndexOf('BOARD3D_DODECABALLS_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'dualpolyhedron3d'"), '命令面板登记 dualpolyhedron3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  assert(isSubseq(h.filter((l) => !l.includes('Canonical 3D command registry')), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 79 ops')), '注册表注释随 77 条更新');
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
