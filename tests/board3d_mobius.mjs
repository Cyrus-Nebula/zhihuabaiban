/**
 * 莫比乌斯带（mobius3d · D106）无头回归。
 *
 * 覆盖：常量与历史契约、mobiusFrame（正交参数网 E=ρ²+v²/4/F=0/G=1、
 *       |N|=1、e/f/g、H、K=−R²/(4E²)、面积密度）、mobiusSideCheck（单侧性
 *       P(u+2π,−v)=P(u,v)、N(u+2π,−v)=−N(u,v)、两周复原）、直母线与单边界接缝、
 *       mobiusGeometry（默认 R=2/w=0.6 的面积≈15.1376、边界长≈25.4271、
 *       九类守恒残差、固定步长差分曲率独立复算、解析面积与二维 Simpson 核对、下界 4πRw）、
 *       非默认参数/换轴/平移/数字字符串、mode 三态、脏输入原子拒绝、
 *       resolveMobius3D（图元/开关/样式/64 字符 id/state 避让/只读）、
 *       执行器集成、协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_mobius.mjs
 */
import {
  BOARD3D_MOBIUS_PROMPT, BOARD3D_MOBIUS_PROMPT_OPS,
  MOBIUS_INTENT_RE, isMobius3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_MOBIUS_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  MOBIUS_R_DEFAULT, MOBIUS_R_MIN, MOBIUS_R_MAX,
  MOBIUS_W_DEFAULT, MOBIUS_W_MIN, MOBIUS_W_MAX, MOBIUS_W_RATIO_MAX,
  MOBIUS_ULINES_DEFAULT, MOBIUS_ULINES_MIN, MOBIUS_ULINES_MAX,
  MOBIUS_VLINES_DEFAULT, MOBIUS_VLINES_MIN, MOBIUS_VLINES_MAX,
  MOBIUS_USTEPS_DEFAULT, MOBIUS_USTEPS_MIN, MOBIUS_USTEPS_MAX,
  MOBIUS_VSTEPS_DEFAULT, MOBIUS_VSTEPS_MIN, MOBIUS_VSTEPS_MAX,
  MOBIUS_AREA_U_STEPS, MOBIUS_AREA_CHECK_U, MOBIUS_AREA_CHECK_V,
  MOBIUS_BOUNDARY_STEPS, MOBIUS_BOUNDARY_SEGS, MOBIUS_DIFF_H,
  MOBIUS_CHECK_EPS, MOBIUS_CURV_TOL,
  MOBIUS_MODE_DEFAULT, MOBIUS_MODES, MOBIUS_AXES,
  MOBIUS_COLORS, MOBIUS_VERTEX_SIZE_DEFAULT, MOBIUS_VERTEX_SIZE_MIN, MOBIUS_VERTEX_SIZE_MAX,
  MOBIUS_LABEL_LIFT_DEFAULT,
  num, mobiusPoint, mobiusFrame, mobiusCurvatureFD, mobiusSideCheck,
  mobiusInnerArea, mobiusAnalyticArea, mobiusSimpsonArea,
  mobiusBoundaryLength, mobiusBoundaryPolygonLength, mobiusGeometry, resolveMobius3D,
} from '../js/board3d-mobius.js';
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
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);
const TAU = 2 * Math.PI;

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 114 && BOARD3D_ALL_CMDS[105] === 'mobius3d', 'canonical 注册表第 106 条为 mobius3d');
assert(BOARD3D_ALL_CMDS[104] === 'catenoid3d' && BOARD3D_ALL_CMDS[103] === 'helicoid3d', 'D105/D104 末条仍保留、仅追加');
assert(BOARD3D_MOBIUS_OPS.length === 1 && BOARD3D_MOBIUS_OPS[0] === 'mobius3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('mobius3d')), '新命令未并入任何历史冻结前缀');
assert(MOBIUS_R_DEFAULT === 2 && MOBIUS_R_MIN === 0.5 && MOBIUS_R_MAX === 10, '中线半径 R 边界/默认');
assert(MOBIUS_W_DEFAULT === 0.6 && MOBIUS_W_MIN === 0.1 && MOBIUS_W_MAX === 5 && MOBIUS_W_RATIO_MAX === 0.9, '半带宽 w 边界/默认/比例');
assert(MOBIUS_ULINES_DEFAULT === 9 && MOBIUS_ULINES_MIN === 3 && MOBIUS_ULINES_MAX === 25, 'uLines 边界/默认');
assert(MOBIUS_VLINES_DEFAULT === 7 && MOBIUS_VLINES_MIN === 3 && MOBIUS_VLINES_MAX === 21, 'vLines 边界/默认');
assert(MOBIUS_USTEPS_DEFAULT === 24 && MOBIUS_USTEPS_MIN === 4 && MOBIUS_USTEPS_MAX === 64, 'uSteps 边界/默认');
assert(MOBIUS_VSTEPS_DEFAULT === 8 && MOBIUS_VSTEPS_MIN === 4 && MOBIUS_VSTEPS_MAX === 32, 'vSteps 边界/默认');
assert(MOBIUS_AREA_U_STEPS === 1024 && MOBIUS_AREA_CHECK_U === 256 && MOBIUS_AREA_CHECK_V === 64, '面积核对步数');
assert(MOBIUS_BOUNDARY_STEPS === 2048 && MOBIUS_BOUNDARY_SEGS === 4096, '边界长核对步数');
assert(MOBIUS_DIFF_H === 1e-4 && MOBIUS_CHECK_EPS === 1e-6 && MOBIUS_CURV_TOL === 1e-5, '差分步长与容差');
assert(MOBIUS_MODE_DEFAULT === 'both' && MOBIUS_MODES.join('') === 'bothsurfaceedges' && MOBIUS_AXES.join('') === 'xyz', 'mode/axis 枚举');
assert(MOBIUS_COLORS.length === 7 && Object.isFrozen(MOBIUS_MODES) && Object.isFrozen(MOBIUS_AXES) && Object.isFrozen(MOBIUS_COLORS), '配色 7 色、枚举冻结');
assert(MOBIUS_VERTEX_SIZE_DEFAULT === 0.09 && MOBIUS_VERTEX_SIZE_MIN === 0.01 && MOBIUS_VERTEX_SIZE_MAX === 1 && MOBIUS_LABEL_LIFT_DEFAULT === 0.15, '特征点大小/抬升边界与默认');
assert(num('2') === 2 && num('0.6') === 0.6, 'num 数字字符串解析');

section('二、解析活动标架与第一/第二基本形式');
{
  const R = 2, u = 1.7, v = 0.37;
  const fr = mobiusFrame(R, u, v);
  const a = Math.cos(u / 2), b = Math.sin(u / 2);
  const rho = R + v * a;
  assert(vecApprox(fr.P, mobiusPoint(R, u, v), 1e-12), 'P(u,v)=((R+v cos(u/2))cos u,(R+v cos(u/2))sin u,v sin(u/2))');
  assert(approx(fr.E, rho * rho + v * v / 4, 1e-12) && approx(fr.F, 0, 1e-12) && approx(fr.G, 1, 1e-12), 'E=ρ²+v²/4、F=0、G=1（正交参数网）');
  assert(approx(fr.areaDensity, Math.sqrt(fr.E), 1e-12) && approx(fr.rho, rho, 1e-12), '面积密度 √E 与 ρ');
  assert(approx(norm3(fr.N), 1, 1e-12) && approx(dot3(fr.N, fr.Pu), 0, 1e-12) && approx(dot3(fr.N, fr.Pv), 0, 1e-12), '单位法向 N 正交于切平面');
  assert(approx(fr.e, -b * (rho * rho + v * v / 2) / Math.sqrt(fr.E), 1e-12), 'e=−b(ρ²+v²/2)/√E');
  assert(approx(fr.f, -R / (2 * Math.sqrt(fr.E)), 1e-12) && approx(fr.g, 0, 1e-12), 'f=−R/(2√E)、g=0（P_vv=0 直纹面）');
  assert(approx(fr.H, -b * (rho * rho + v * v / 2) / (2 * fr.E ** 1.5), 1e-12), '平均曲率 H=−b(ρ²+v²/2)/(2E^{3/2})');
  assert(approx(fr.K, -R * R / (4 * fr.E * fr.E), 1e-12) && fr.K < 0, '高斯曲率 K=−R²/(4E²)<0');
  const fd = mobiusCurvatureFD(R, u, v);
  assert(approx(fd.E, fr.E, 1e-7) && approx(fd.F, fr.F, 1e-7) && approx(fd.G, fr.G, 1e-7), '差分第一基本形式与解析一致');
  assert(approx(fd.e, fr.e, 1e-6) && approx(fd.f, fr.f, 1e-6) && approx(fd.g, fr.g, 1e-6), '差分第二基本形式 e/f/g 与解析一致');
  assert(approx(fd.H, fr.H, 1e-6) && approx(fd.K, fr.K, 1e-6), '差分 H/K 与解析一致');
}
{
  // 多组内部点差分复核
  for (const u of [0.4, 1.7, 3.1, 5.5]) {
    for (const v of [-0.5, 0, 0.37]) {
      const fr = mobiusFrame(2, u, v);
      const fd = mobiusCurvatureFD(2, u, v);
      assert(approx(fd.H, fr.H, 1e-6) && approx(fd.K, fr.K, 1e-6), `差分曲率一致 (u=${u},v=${v})`);
    }
  }
}

section('三、单侧性、单边界与直母线');
{
  for (const u of [0.3, 1.2, 2.5, 4.1, 5.9]) {
    for (const v of [-0.5, -0.13, 0, 0.28, 0.55]) {
      const sd = mobiusSideCheck(2, u, v);
      assert(sd.pointErr < 1e-12 && sd.normalErr < 1e-12, `单侧性一周同位反法向 (u=${u},v=${v})`);
      assert(vecApprox(mobiusPoint(2, u + 2 * TAU, v), mobiusPoint(2, u, v), 1e-12), `两周点位复原 (u=${u},v=${v})`);
      assert(vecApprox(mobiusFrame(2, u + 2 * TAU, v).N, mobiusFrame(2, u, v).N, 1e-12), `两周法向复原 (u=${u},v=${v})`);
    }
  }
  const R = 2, w = 0.6;
  assert(vecApprox(mobiusPoint(R, 0, w), mobiusPoint(R, TAU, -w), 1e-12), '边界接缝 P(0,w)=P(2π,−w)');
  assert(vecApprox(mobiusPoint(R, 0, -w), mobiusPoint(R, TAU, w), 1e-12), '边界接缝 P(0,−w)=P(2π,w)');
  for (let k = 0; k < 12; k++) {
    const u = TAU * k / 12;
    const pm = mobiusPoint(R, u, -w), p0 = mobiusPoint(R, u, 0), pp = mobiusPoint(R, u, w);
    assert(vecApprox(p0, mul3(add3(pm, pp), 0.5), 1e-12), `直母线中点在中心圆上 k=${k}`);
    assert(approx(norm3(sub3(pp, pm)), 2 * w, 1e-12), `直母线长 2w k=${k}`);
    assert(vecApprox(mobiusPoint(R, u, 0), [R * Math.cos(u), R * Math.sin(u), 0], 1e-12), `中线圆半径 R k=${k}`);
  }
}

section('四、面积与边界长积分');
{
  const R = 2, w = 0.6;
  const area = mobiusAnalyticArea(R, w);
  const area2 = mobiusSimpsonArea(R, w);
  assert(approx(area, 15.1375678653, 1e-6), '默认面积 A≈15.1375678653');
  assert(Math.abs(area - area2) / area < 1e-8, '解析内积分+Simpson 与二维 Simpson 一致');
  assert(area > 4 * Math.PI * R * w, '面积严格大于下界 4πRw');
  assert(approx(mobiusInnerArea(R, 0, 0), 0, 1e-12), 'w=0 内层面积为 0');
  assert(mobiusInnerArea(R, 0, w) > mobiusInnerArea(R, Math.PI, w), 'u=0 处 E 更大（ρ=R+w），u=π 处 ρ=R');
  const L = mobiusBoundaryLength(R, w);
  const Lp = mobiusBoundaryPolygonLength(R, w);
  assert(approx(L, 25.4270669123, 1e-6), '默认边界长 L≈25.4270669123');
  assert(Math.abs(L - Lp) / L < 1e-6, '边界长 Simpson 与 4096 段折线积分一致');
  assert(approx(mobiusBoundaryLength(R, w, MOBIUS_BOUNDARY_STEPS), L, 1e-12), '边界长步数默认一致');
}

section('五、mobiusGeometry 守恒与非默认参数');
{
  const g = mobiusGeometry({});
  assert(g.ok === true, '默认解成功');
  assert(g.R === 2 && g.w === 0.6 && g.axis === 'z' && g.mode === 'both', '默认参数');
  assert(approx(g.width, 1.2) && approx(g.centerlineLength, TAU * 2), '带宽与中线周长');
  assert(approx(g.area, 15.1375678653, 1e-6) && approx(g.boundaryLength, 25.4270669123, 1e-6), '默认面积与边界长');
  assert(g.area > g.lowerBound && approx(g.lowerBound, 4 * Math.PI * 2 * 0.6), '面积下界');
  assert(g.kMin < 0 && g.kMax < 0 && g.kMin < g.kMax, '高斯曲率处处为负');
  assert(Object.keys(g.checks).length === 9, '九类守恒残差');
  for (const [key, val] of Object.entries(g.checks)) {
    assert(val <= (key === 'curvErr' ? MOBIUS_CURV_TOL : MOBIUS_CHECK_EPS), `默认守恒 ${key}=${val.toExponential(2)}`);
  }
  // 非默认参数 / 数字字符串 / 换轴 / 平移
  const g2 = mobiusGeometry({ R: '3', w: '1.2', uLines: 12, vLines: 9, uSteps: 32, vSteps: 12, axis: 'x', center: [1, 2, 3], mode: 'edges' });
  assert(g2.ok === true && g2.R === 3 && g2.w === 1.2 && g2.axis === 'x' && g2.mode === 'edges', '非默认参数与数字字符串');
  assert(g2.area > 4 * Math.PI * g2.R * g2.w && Object.values(g2.checks).every((v, i) => v <= (i === 3 ? MOBIUS_CURV_TOL : MOBIUS_CHECK_EPS)), '非默认守恒全过');
  for (const axis of MOBIUS_AXES) {
    const ga = mobiusGeometry({ R: 1.5, w: 0.4, axis, center: [-2, 3, 4] });
    assert(ga.ok === true && approx(ga.area, mobiusGeometry({ R: 1.5, w: 0.4 }).area, 1e-9), `换轴 ${axis} + 平移面积不变`);
    assert(approx(ga.boundaryLength, mobiusGeometry({ R: 1.5, w: 0.4 }).boundaryLength, 1e-9), `换轴 ${axis} + 平移边界长不变`);
  }
  for (const mode of MOBIUS_MODES) {
    const gm = mobiusGeometry({ mode });
    assert(gm.ok === true && gm.mode === mode, `mode=${mode} 合法`);
  }
  // 脏输入原子拒绝
  const bad = [
    null, undefined, [], 'x',
    { R: 0.1 }, { R: 20 }, { R: 'abc' }, { R: NaN },
    { w: 0.02 }, { w: 8 }, { w: 1.9 }, { R: 2, w: 1.81 }, { w: 'abc' },
    { axis: 'w' }, { mode: 'wire' }, { center: [1, 2] }, { center: 'x' },
    { uLines: 2 }, { uLines: 30 }, { uLines: 4.5 },
    { vLines: 2 }, { vLines: 25 },
    { uSteps: 3 }, { uSteps: 66 }, { vSteps: 5 }, { vSteps: 34 },
  ];
  for (const cmd of bad) {
    const r = mobiusGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string' && r.error.length > 0, `脏输入拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('六、resolveMobius3D 图元与样式');
{
  const cmd = { R: 2, w: 0.6 };
  const snap = JSON.stringify(cmd);
  const r = resolveMobius3D(cmd, { objects: [] });
  assert(r.ok === true && Array.isArray(r.items) && r.items.length > 100, '默认生成完整图元');
  assert(JSON.stringify(cmd) === snap, 'resolve 不修改入参');
  assert(r.meta.segmentCount > 0 && r.meta.pointCount >= 5 && r.meta.labelCount >= 11, '线段/点/标签计数');
  assert(r.meta.segmentCount + r.meta.pointCount + r.meta.labelCount === r.meta.itemCount, '图元总数自洽');
  assert(r.items.every((it) => typeof it.id === 'string' && it.id.length <= 64 && it.pos.length === 3), '图元 id/pos 合规');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, '图元 id 唯一');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('单侧')), '含单侧性读数');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('莫比乌斯带')), '含标题读数');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('N(u+2π,−v)=−N(u,v)')), '含法向反向读数');
  for (const mode of MOBIUS_MODES) {
    const rm = resolveMobius3D({ mode });
    assert(rm.ok === true && rm.items.length > 0, `resolve mode=${mode} 成功`);
    assert(rm.meta.flags.asSurface === (mode !== 'edges'), `mode=${mode} 曲面开关`);
    assert(rm.meta.flags.asEdges === (mode !== 'surface'), `mode=${mode} 边界开关`);
    assert(rm.meta.flags.asFrame === (mode === 'both'), `mode=${mode} 标架开关`);
  }
  const custom = resolveMobius3D({
    id: 'mb', surfaceColor: '#112233', rulingColor: '#abc', edgeColor: '#ff0000',
    axisColor: '#00ff00', frameColor: '#0000ff', pointColor: '#123456', labelColor: '#654321',
    opacity: 0.7, vertexSize: 0.2, labelLift: 0.4, frameScale: 1.2, frameU: 0.8, frameV: 0.2,
    asFrame: false, asReadouts: false, colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777'],
  });
  assert(custom.ok === true && custom.meta.surfaceColor === '#112233' && custom.meta.rulingColor === '#abc', '自定义颜色');
  assert(custom.meta.opacity === 0.7 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 0.4, '自定义样式');
  assert(custom.meta.flags.asFrame === false && custom.meta.flags.asReadouts === false, '显式布尔开关覆盖 mode');
  assert(custom.items.every((it) => it.color !== '#7c3aed' || it.type === 'label'), '自定义配色生效');
  const state = { objects: [{ id: 'mb' }, { id: 'mb_2' }] };
  const stateSnap = JSON.stringify(state);
  const dup = resolveMobius3D({ id: 'mb' }, state);
  assert(dup.ok === true && dup.meta.id === 'mb' && dup.items.every((it) => !['mb', 'mb_2'].includes(it.id)), 'state 已有 id 全部避让');
  assert(JSON.stringify(state) === stateSnap, 'resolve 不修改 state');
  const longId = resolveMobius3D({ id: 'm'.repeat(80) }, { objects: [] });
  assert(longId.ok === false && /id 非法/.test(longId.error || ''), '超长 id 原子拒绝（isId 限 64 字符）');
  const badResolve = [
    { R: 2, w: 2 }, { opacity: 'x' }, { surfaceColor: 'red' }, { id: 'bad id!' },
    { vertexSize: 0 }, { labelLift: 9 }, { frameScale: 9 }, { frameU: 7 }, { frameV: 1 },
    { asSurface: 'yes' }, { colors: ['#111111'] }, { colors: [1, 2, 3, 4, 5, 6, 7] },
  ];
  for (const cmd of badResolve) {
    const r = resolveMobius3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', `resolve 脏输入拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('七、执行器集成');
{
  const api = {
    add: (it) => it,
    getState: () => ({ objects: [] }),
  };
  const rs = applyBoard3DCommands([{ op: 'mobius3d', R: 2, w: 0.6 }], api);
  assert(rs.length === 1 && rs[0].op === 'mobius3d' && rs[0].ok === true, '执行器接受 mobius3d');
  assert(rs[0].count === rs[0].created.length && rs[0].meta.R === 2, '执行器返回计数与 meta');
  const rs2 = applyBoard3DCommands([{ op: 'mobius3d', R: 2, w: 2 }], api);
  assert(rs2[0].ok === false && /w 需/.test(rs2[0].error || ''), '执行器对非法 w 原子拒绝');
  const rs3 = applyBoard3DCommands([{ op: 'mobius3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D 分支仍接受基础 3D 命令');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const rs5 = applyBoard3DCommands([{ op: 'mobius3d', id: 'dup' }, { op: 'mobius3d', id: 'dup' }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dup'), '执行器基于最新 state 自动避让已有 id');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_MOBIUS_PROMPT.includes('mobius3d'), '提示词含命令名');
  assert(BOARD3D_MOBIUS_PROMPT.includes('莫比乌斯带') && BOARD3D_MOBIUS_PROMPT.includes('N(u+2π,−v)=−N(u,v)'), '提示词含名称与单侧性口径');
  assert(BOARD3D_MOBIUS_PROMPT.includes('−R²/(4E²)') && BOARD3D_MOBIUS_PROMPT.includes('2D'), '提示词含曲率与 2D 隔离声明');
  assert(BOARD3D_MOBIUS_PROMPT_OPS.length === 1 && BOARD3D_MOBIUS_PROMPT_OPS[0] === 'mobius3d', '提示词 ops 独立成组');
  assert(isMobius3DIntent('莫比乌斯带') && isMobius3DIntent('莫比乌斯环')
    && isMobius3DIntent('单侧曲面') && isMobius3DIntent('单边界曲面')
    && isMobius3DIntent('mobius') && isMobius3DIntent('möbius') && isMobius3DIntent('mobius3d'), '意图词命中');
  assert(!isMobius3DIntent('画一个圆环面') && !isMobius3DIntent('环面纽结')
    && !isMobius3DIntent('正螺旋面') && !isMobius3DIntent('悬链面')
    && !isMobius3DIntent('一般旋转面') && !isMobius3DIntent('画一个球')
    && !isMobius3DIntent('2D 带形图案'), '意图词隔离（环面/螺旋面/悬链面/旋转面/球/2D 不误切）');
  assert(MOBIUS_INTENT_RE instanceof RegExp, '意图正则导出');
  assert(resolveBoardMode({ detect3d: true }, '画一个 R=2 w=0.6 的莫比乌斯带并标出单侧接缝') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '莫比乌斯带 N(u+2π,−v)=−N(u,v)') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '莫比乌斯带') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_MOBIUS_PROMPT') > np.lastIndexOf('BOARD3D_CATENOID_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'mobius3d'"), '命令面板登记 mobius3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'catenoid3d'"), 'D105 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 114 ops')), '注册表注释随 106 条更新');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js 历史行完整保留、仅追加读数列');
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
