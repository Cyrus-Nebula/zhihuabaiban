/**
 * 单叶双曲面（hyperboloid3d · D107）无头回归。
 *
 * 覆盖：常量与历史契约、hyperboloidFrame（正交参数网 E=W/F=0/G=a²cosh²u、
 *       |N|=1、e/f/g、H=c(a²−W)/(2aW^{3/2})、K=−c²/W²<0、面积密度）、
 *       hyperboloidCurvatureFD（中心差分独立复算）、双族直母线隐式归属与等角性、
 *       渐近锥收敛恒等式 coth U−1=2/(e^{2U}−1)、面积解析闭式与二维 Simpson 核对、
 *       hyperboloidGeometry（默认 a=1.5/c=1.2/U=1/V=π 的面积≈38.1321、
 *       八类守恒残差、非默认参数/换轴/平移/数字字符串、mode 三态、脏输入原子拒绝）、
 *       resolveHyperboloid3D（图元/开关/样式/64 字符 id/state 避让/只读）、
 *       执行器集成、协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_hyperboloid.mjs
 */
import {
  BOARD3D_HYPERBOLOID_PROMPT, BOARD3D_HYPERBOLOID_PROMPT_OPS,
  HYPERBOLOID_INTENT_RE, isHyperboloid3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_HYPERBOLOID_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  HYPERBOLOID_A_DEFAULT, HYPERBOLOID_A_MIN, HYPERBOLOID_A_MAX,
  HYPERBOLOID_C_DEFAULT, HYPERBOLOID_C_MIN, HYPERBOLOID_C_MAX,
  HYPERBOLOID_U_DEFAULT, HYPERBOLOID_U_MIN, HYPERBOLOID_U_MAX,
  HYPERBOLOID_V_DEFAULT, HYPERBOLOID_V_MIN, HYPERBOLOID_V_MAX,
  HYPERBOLOID_ULINES_DEFAULT, HYPERBOLOID_ULINES_MIN, HYPERBOLOID_ULINES_MAX,
  HYPERBOLOID_VLINES_DEFAULT, HYPERBOLOID_VLINES_MIN, HYPERBOLOID_VLINES_MAX,
  HYPERBOLOID_USTEPS_DEFAULT, HYPERBOLOID_USTEPS_MIN, HYPERBOLOID_USTEPS_MAX,
  HYPERBOLOID_VSTEPS_DEFAULT, HYPERBOLOID_VSTEPS_MIN, HYPERBOLOID_VSTEPS_MAX,
  HYPERBOLOID_RULINGS_DEFAULT, HYPERBOLOID_RULINGS_MIN, HYPERBOLOID_RULINGS_MAX,
  HYPERBOLOID_AREA_U_STEPS, HYPERBOLOID_AREA_CHECK_U, HYPERBOLOID_AREA_CHECK_V,
  HYPERBOLOID_DIFF_H, HYPERBOLOID_CHECK_EPS, HYPERBOLOID_CURV_TOL,
  HYPERBOLOID_MODE_DEFAULT, HYPERBOLOID_MODES, HYPERBOLOID_AXES,
  HYPERBOLOID_COLORS, HYPERBOLOID_VERTEX_SIZE_DEFAULT, HYPERBOLOID_VERTEX_SIZE_MIN,
  HYPERBOLOID_VERTEX_SIZE_MAX, HYPERBOLOID_LABEL_LIFT_DEFAULT,
  num, hyperboloidPoint, hyperboloidImplicit, hyperboloidFrame,
  hyperboloidCurvatureFD, hyperboloidRuling, hyperboloidRulingDir, hyperboloidRulingThrough,
  hyperboloidAnalyticArea, hyperboloidSimpsonArea, hyperboloidGeometry, resolveHyperboloid3D,
} from '../js/board3d-hyperboloid.js';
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
const approx = (x, b, eps = 2e-3) => Math.abs(x - b) <= eps;
const vecApprox = (x, b, eps = 2e-3) => Array.isArray(x) && x.length === 3 && x.every((v, i) => approx(v, b[i], eps));
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};
const dot3 = (x, b) => x[0] * b[0] + x[1] * b[1] + x[2] * b[2];
const sub3 = (x, b) => [x[0] - b[0], x[1] - b[1], x[2] - b[2]];
const mul3 = (x, s) => [x[0] * s, x[1] * s, x[2] * s];
const norm3 = (x) => Math.hypot(x[0], x[1], x[2]);
const TAU = 2 * Math.PI;

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 118 && BOARD3D_ALL_CMDS[106] === 'hyperboloid3d', 'canonical 注册表第 107 条为 hyperboloid3d');
assert(BOARD3D_ALL_CMDS[105] === 'mobius3d' && BOARD3D_ALL_CMDS[104] === 'catenoid3d', 'D106/D105 末条仍保留、仅追加');
assert(BOARD3D_HYPERBOLOID_OPS.length === 1 && BOARD3D_HYPERBOLOID_OPS[0] === 'hyperboloid3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('hyperboloid3d')), '新命令未并入任何历史冻结前缀');
assert(HYPERBOLOID_A_DEFAULT === 1.5 && HYPERBOLOID_A_MIN === 0.2 && HYPERBOLOID_A_MAX === 8, '喉半径 a 边界/默认');
assert(HYPERBOLOID_C_DEFAULT === 1.2 && HYPERBOLOID_C_MIN === 0.2 && HYPERBOLOID_C_MAX === 8, '张角尺度 c 边界/默认');
assert(HYPERBOLOID_U_DEFAULT === 1 && HYPERBOLOID_U_MIN === 0.1 && HYPERBOLOID_U_MAX === 3, '双曲半参数 U 边界/默认');
assert(HYPERBOLOID_V_DEFAULT === Math.PI && HYPERBOLOID_V_MIN === 0.5 && HYPERBOLOID_V_MAX === TAU, '绕轴半角 V 边界/默认');
assert(HYPERBOLOID_ULINES_DEFAULT === 7 && HYPERBOLOID_ULINES_MIN === 3 && HYPERBOLOID_ULINES_MAX === 25, 'uLines 边界/默认');
assert(HYPERBOLOID_VLINES_DEFAULT === 12 && HYPERBOLOID_VLINES_MIN === 4 && HYPERBOLOID_VLINES_MAX === 48, 'vLines 边界/默认');
assert(HYPERBOLOID_USTEPS_DEFAULT === 16 && HYPERBOLOID_USTEPS_MIN === 4 && HYPERBOLOID_USTEPS_MAX === 64, 'uSteps 边界/默认');
assert(HYPERBOLOID_VSTEPS_DEFAULT === 24 && HYPERBOLOID_VSTEPS_MIN === 4 && HYPERBOLOID_VSTEPS_MAX === 96, 'vSteps 边界/默认');
assert(HYPERBOLOID_RULINGS_DEFAULT === 6 && HYPERBOLOID_RULINGS_MIN === 2 && HYPERBOLOID_RULINGS_MAX === 16, 'rulingCount 边界/默认');
assert(HYPERBOLOID_AREA_U_STEPS === 512 && HYPERBOLOID_AREA_CHECK_U === 256 && HYPERBOLOID_AREA_CHECK_V === 128, '面积核对步数');
assert(HYPERBOLOID_DIFF_H === 1e-4 && HYPERBOLOID_CHECK_EPS === 1e-6 && HYPERBOLOID_CURV_TOL === 1e-5, '差分步长与容差');
assert(HYPERBOLOID_MODE_DEFAULT === 'both' && HYPERBOLOID_MODES.join('') === 'bothsurfacerulings' && HYPERBOLOID_AXES.join('') === 'xyz', 'mode/axis 枚举');
assert(HYPERBOLOID_COLORS.length === 8 && Object.isFrozen(HYPERBOLOID_MODES) && Object.isFrozen(HYPERBOLOID_AXES) && Object.isFrozen(HYPERBOLOID_COLORS), '配色 8 色、枚举冻结');
assert(HYPERBOLOID_VERTEX_SIZE_DEFAULT === 0.09 && HYPERBOLOID_VERTEX_SIZE_MIN === 0.01 && HYPERBOLOID_VERTEX_SIZE_MAX === 1 && HYPERBOLOID_LABEL_LIFT_DEFAULT === 0.15, '特征点大小/抬升边界与默认');
assert(num('1.5') === 1.5 && num('1.2') === 1.2, 'num 数字字符串解析');

section('二、解析活动标架与第一/第二基本形式');
{
  const a = 1.5, c = 1.2, u = 0.7, v = 0.43;
  const fr = hyperboloidFrame(a, c, u, v);
  const sh = Math.sinh(u), ch = Math.cosh(u);
  const W = a * a * sh * sh + c * c * ch * ch;
  assert(vecApprox(fr.P, hyperboloidPoint(a, c, u, v), 1e-12), 'P(u,v)=(a cosh u cos v,a cosh u sin v,c sinh u)');
  assert(approx(hyperboloidImplicit(a, c, fr.P), 0, 1e-12), '逐点隐式 (x²+y²)/a²−z²/c²=1');
  assert(approx(fr.W, W, 1e-12) && approx(fr.rho, a * ch, 1e-12), 'W 与 ρ=a cosh u');
  assert(approx(fr.E, W, 1e-12) && approx(fr.F, 0, 1e-12) && approx(fr.G, a * a * ch * ch, 1e-12), 'E=W、F=0、G=a²cosh²u（正交参数网）');
  assert(approx(fr.areaDensity, a * ch * Math.sqrt(W), 1e-12), '面积密度 √(EG−F²)=a cosh u√W');
  assert(approx(norm3(fr.N), 1, 1e-12) && approx(dot3(fr.N, fr.Pu), 0, 1e-12) && approx(dot3(fr.N, fr.Pv), 0, 1e-12), '单位法向 N 正交于切平面');
  assert(approx(fr.e, a * c / Math.sqrt(W), 1e-12) && approx(fr.f, 0, 1e-12) && approx(fr.g, -a * c * ch * ch / Math.sqrt(W), 1e-12), 'e=ac/√W、f=0、g=−ac cosh²u/√W');
  assert(approx(fr.H, c * (a * a - W) / (2 * a * W ** 1.5), 1e-12), '平均曲率 H=c(a²−W)/(2aW^{3/2})');
  assert(approx(fr.K, -c * c / (W * W), 1e-12) && fr.K < 0, '高斯曲率 K=−c²/W²<0');
  const fd = hyperboloidCurvatureFD(a, c, u, v);
  assert(approx(fd.E, fr.E, 1e-7) && approx(fd.F, fr.F, 1e-7) && approx(fd.G, fr.G, 1e-7), '差分第一基本形式与解析一致');
  assert(approx(fd.e, fr.e, 1e-6) && approx(fd.f, fr.f, 1e-6) && approx(fd.g, fr.g, 1e-6), '差分第二基本形式 e/f/g 与解析一致');
  assert(approx(fd.H, fr.H, 1e-6) && approx(fd.K, fr.K, 1e-6), '差分 H/K 与解析一致');
  assert(approx(hyperboloidFrame(a, c, 0, v).H, (a * a - c * c) / (2 * a * c * c), 1e-12), '喉圆处 H=(a²−c²)/(2ac²)');
  assert(approx(hyperboloidFrame(a, c, 0, v).K, -1 / (c * c), 1e-12), '喉圆处 K=−1/c²');
}
{
  for (const u of [-1.2, -0.4, 0, 0.6, 1.3]) {
    for (const v of [-1.5, 0, 0.8]) {
      const fr = hyperboloidFrame(1.5, 1.2, u, v);
      const fd = hyperboloidCurvatureFD(1.5, 1.2, u, v);
      assert(approx(fd.H, fr.H, 1e-6) && approx(fd.K, fr.K, 1e-6), `差分曲率一致 (u=${u},v=${v})`);
    }
  }
}

section('三、双族直母线与渐近锥');
{
  const a = 1.5, c = 1.2, U = 1, sMax = Math.sinh(U);
  const axisAngle = Math.acos(c / Math.hypot(a, c));
  assert(approx(axisAngle, Math.atan(a / c), 1e-12), '直母线与轴恒角 = 渐近锥半角 arctan(a/c)');
  for (const family of [1, -1]) {
    for (let k = 0; k < 16; k++) {
      const t = TAU * k / 16;
      const dir = hyperboloidRulingDir(a, c, t, family);
      assert(approx(dot3(dir, [0, 0, 1]) / norm3(dir), c / Math.hypot(a, c), 1e-12), `族 ${family} 直母线与轴恒角 k=${k}`);
      for (let m = 0; m <= 8; m++) {
        const s = -sMax + 2 * sMax * m / 8;
        assert(approx(hyperboloidImplicit(a, c, hyperboloidRuling(a, c, t, s, family)), 0, 1e-12), `族 ${family} 逐点隐式归属 k=${k},m=${m}`);
      }
      // 直母线端点恰在上下边界圆
      assert(approx(Math.hypot(...hyperboloidRuling(a, c, t, sMax, family).slice(0, 2)), a * Math.cosh(U), 1e-12), `族 ${family} 上端在边界圆 k=${k}`);
      assert(approx(hyperboloidRuling(a, c, t, sMax, family)[2], c * Math.sinh(U), 1e-12), `族 ${family} 上端高度 k=${k}`);
    }
    for (const u of [-U, -U / 2, 0, U / 2, U]) {
      for (const v of [-Math.PI, 0, Math.PI]) {
        const { s, t } = hyperboloidRulingThrough(a, c, u, v, family);
        assert(vecApprox(hyperboloidRuling(a, c, t, s, family), hyperboloidPoint(a, c, u, v), 1e-12), `过 P(u,v) 反算直母线族 ${family}`);
      }
    }
  }
  // 同一点两族相交、异面方向不同
  for (const [u, v] of [[0, 0], [0.5, 0.7], [-0.8, -0.3]]) {
    const tp = hyperboloidRulingThrough(a, c, u, v, 1);
    const tn = hyperboloidRulingThrough(a, c, u, v, -1);
    assert(vecApprox(hyperboloidRuling(a, c, tp.t, tp.s, 1), hyperboloidRuling(a, c, tn.t, tn.s, -1), 1e-12), `两族在 (u=${u},v=${v}) 相交`);
    assert(Math.abs(tp.t - tn.t) > 1e-6 || u === 0, `两族在 (u=${u},v=${v}) 方向不同`);
  }
  // 渐近锥收敛恒等式 coth U−1 = 2/(e^{2U}−1)
  for (const U0 of [0.3, 0.7, 1, 1.5, 2.5]) {
    const dev = (a * Math.cosh(U0)) / (c * Math.sinh(U0)) / (a / c) - 1;
    assert(approx(dev, 2 / (Math.exp(2 * U0) - 1), 1e-12), `渐近锥偏离恒等式 U=${U0}`);
  }
}

section('四、面积解析闭式与二维 Simpson');
{
  for (const [a, c, U, V] of [[1.5, 1.2, 1, Math.PI], [1, 2, 1.5, Math.PI], [2, 0.5, 0.6, Math.PI / 2], [0.5, 3, 2, TAU]]) {
    const ana = hyperboloidAnalyticArea(a, c, U, V);
    const num = hyperboloidSimpsonArea(a, c, U, V);
    assert(Math.abs(ana - num) / ana < 1e-8, `面积解析闭式与 256×128 Simpson 一致 (a=${a},c=${c},U=${U},V=${V})`);
    assert(ana > 0, `面积为正 (a=${a},c=${c},U=${U})`);
  }
  assert(approx(hyperboloidAnalyticArea(1.5, 1.2, 1, Math.PI), 38.1321060986, 1e-8), '默认面积 A≈38.1321060986');
  assert(approx(hyperboloidAnalyticArea(1.5, 1.2, 1, TAU), 2 * hyperboloidAnalyticArea(1.5, 1.2, 1, Math.PI), 1e-12), '面积对 V 线性（V=2π 为 π 的两倍）');
  assert(approx(hyperboloidAnalyticArea(1.5, 1.2, 1, 0), 0, 1e-12), 'V=0 面积为 0');
}

section('五、hyperboloidGeometry 守恒与非默认参数');
{
  const g = hyperboloidGeometry({});
  assert(g.ok === true, '默认解成功');
  assert(g.a === 1.5 && g.c === 1.2 && g.U === 1 && g.V === Math.PI && g.axis === 'z' && g.mode === 'both', '默认参数');
  assert(approx(g.halfHeight, 1.4102414324, 1e-9) && approx(g.rimRadius, 2.3146209522, 1e-9), '默认半高与边界圆半径');
  assert(approx(g.throatRadius, 1.5, 1e-12) && approx(g.throatH, 0.1875, 1e-12), '喉圆半径与喉圆 H');
  assert(approx(g.area, 38.1321060986, 1e-8) && Math.abs(g.simpsonArea - g.area) / g.area < 1e-8, '默认面积与 Simpson');
  assert(approx(g.axisAngle * 180 / Math.PI, 51.3401917459, 1e-8) && approx(g.asymptoteAngle, g.axisAngle, 1e-12), '直母线等角=渐近锥半角≈51.3402°');
  assert(approx(g.asymptoteDev, 2 / (Math.exp(2) - 1), 1e-12), '默认渐近锥偏离 coth1−1');
  assert(g.kMin < 0 && g.kMax < 0 && g.kMin < g.kMax && approx(g.kMin, -1 / (1.2 ** 2), 1e-12), '高斯曲率处处为负且喉圆处最小');
  assert(Object.keys(g.checks).length === 8, '八类守恒残差');
  for (const [key, val] of Object.entries(g.checks)) {
    assert(val <= (key === 'curvErr' ? HYPERBOLOID_CURV_TOL : HYPERBOLOID_CHECK_EPS), `默认守恒 ${key}=${val.toExponential(2)}`);
  }
  const g2 = hyperboloidGeometry({
    a: '2', c: '0.8', U: '1.5', V: '2.4', uLines: 10, vLines: 16,
    uSteps: 32, vSteps: 40, rulingCount: 9, axis: 'x', center: [1, 2, 3], mode: 'rulings',
  });
  assert(g2.ok === true && g2.a === 2 && g2.c === 0.8 && g2.U === 1.5 && g2.axis === 'x' && g2.mode === 'rulings', '非默认参数与数字字符串');
  assert(Object.values(g2.checks).every((v) => v < HYPERBOLOID_CHECK_EPS), '非默认守恒全过');
  const base = hyperboloidGeometry({ a: 1.2, c: 1.7, U: 0.8, V: 2.5 });
  for (const axis of HYPERBOLOID_AXES) {
    const ga = hyperboloidGeometry({ a: 1.2, c: 1.7, U: 0.8, V: 2.5, axis, center: [-2, 3, 4] });
    assert(ga.ok === true && approx(ga.area, base.area, 1e-9), `换轴 ${axis} + 平移面积不变`);
    assert(approx(ga.halfHeight, base.halfHeight, 1e-12) && approx(ga.rimRadius, base.rimRadius, 1e-12), `换轴 ${axis} + 平移尺寸不变`);
    assert(approx(ga.kMin, base.kMin, 1e-12), `换轴 ${axis} + 平移曲率不变`);
  }
  for (const mode of HYPERBOLOID_MODES) {
    const gm = hyperboloidGeometry({ mode });
    assert(gm.ok === true && gm.mode === mode, `mode=${mode} 合法`);
  }
  const bad = [
    null, undefined, [], 'x',
    { a: 0.1 }, { a: 9 }, { a: 'abc' }, { a: NaN },
    { c: 0.1 }, { c: 9 }, { c: 'abc' }, { c: Infinity },
    { U: 0.05 }, { U: 3.5 }, { U: 'abc' },
    { V: 0.2 }, { V: 7 }, { V: 'abc' },
    { axis: 'w' }, { mode: 'wire' }, { center: [1, 2] }, { center: 'x' },
    { uLines: 2 }, { uLines: 30 }, { uLines: 4.5 },
    { vLines: 3 }, { vLines: 50 }, { vLines: 4.5 },
    { uSteps: 3 }, { uSteps: 66 }, { vSteps: 5 }, { vSteps: 98 },
    { rulingCount: 1 }, { rulingCount: 18 }, { rulingCount: 3.5 },
  ];
  for (const cmd of bad) {
    const r = hyperboloidGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string' && r.error.length > 0, `脏输入拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('六、resolveHyperboloid3D 图元与样式');
{
  const cmd = { a: 1.5, c: 1.2 };
  const snap = JSON.stringify(cmd);
  const r = resolveHyperboloid3D(cmd, { objects: [] });
  assert(r.ok === true && Array.isArray(r.items) && r.items.length > 100, '默认生成完整图元');
  assert(JSON.stringify(cmd) === snap, 'resolve 不修改入参');
  assert(r.meta.segmentCount > 0 && r.meta.pointCount >= 5 && r.meta.labelCount >= 11, '线段/点/标签计数');
  assert(r.meta.segmentCount + r.meta.pointCount + r.meta.labelCount === r.meta.itemCount, '图元总数自洽');
  assert(r.items.every((it) => typeof it.id === 'string' && it.id.length <= 64 && it.pos.length === 3), '图元 id/pos 合规');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, '图元 id 唯一');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('单叶双曲面')), '含标题读数');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('双族直母线')), '含双族直母线读数');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('渐近锥')), '含渐近锥读数');
  assert(new Set(r.items.filter((it) => it.type === 'line').map((it) => it.color)).size >= 5, '多色区分曲面/双族直母线/边界/轴/标架');
  for (const mode of HYPERBOLOID_MODES) {
    const rm = resolveHyperboloid3D({ mode });
    assert(rm.ok === true && rm.items.length > 0, `resolve mode=${mode} 成功`);
    assert(rm.meta.flags.asSurface === (mode !== 'rulings'), `mode=${mode} 曲面开关`);
    assert(rm.meta.flags.asRulings === (mode !== 'surface'), `mode=${mode} 直母线开关`);
    assert(rm.meta.flags.asFrame === (mode === 'both'), `mode=${mode} 标架开关`);
  }
  const custom = resolveHyperboloid3D({
    id: 'hb', surfaceColor: '#112233', rulingAColor: '#abc', rulingBColor: '#ff0000',
    edgeColor: '#00ff00', axisColor: '#0000ff', frameColor: '#123456',
    pointColor: '#654321', labelColor: '#abcdef',
    opacity: 0.7, vertexSize: 0.2, labelLift: 0.4, frameScale: 1.2,
    frameU: 0.4, frameV: 0.6, rulingCount: 8,
    asFrame: false, asReadouts: false,
    colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888'],
  });
  assert(custom.ok === true && custom.meta.surfaceColor === '#112233' && custom.meta.rulingBColor === '#ff0000', '自定义颜色');
  assert(custom.meta.opacity === 0.7 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 0.4, '自定义样式');
  assert(custom.meta.flags.asFrame === false && custom.meta.flags.asReadouts === false, '显式布尔开关覆盖 mode');
  assert(custom.meta.rulingCount === 8 && custom.meta.frameU === 0.4 && custom.meta.frameV === 0.6, '自定义直母线数与标架基点');
  const state = { objects: [{ id: 'hb' }, { id: 'hb_2' }] };
  const stateSnap = JSON.stringify(state);
  const dup = resolveHyperboloid3D({ id: 'hb' }, state);
  assert(dup.ok === true && dup.meta.id === 'hb' && dup.items.every((it) => !['hb', 'hb_2'].includes(it.id)), 'state 已有 id 全部避让');
  assert(JSON.stringify(state) === stateSnap, 'resolve 不修改 state');
  const longId = resolveHyperboloid3D({ id: 'h'.repeat(80) }, { objects: [] });
  assert(longId.ok === false && /id 非法/.test(longId.error || ''), '超长 id 原子拒绝（isId 限 64 字符）');
  const badResolve = [
    { a: 0.1 }, { opacity: 'x' }, { surfaceColor: 'red' }, { id: 'bad id!' },
    { vertexSize: 0 }, { labelLift: 9 }, { frameScale: 9 },
    { frameU: 5 }, { frameV: 5 }, { rulingCount: 1 },
    { asSurface: 'yes' }, { colors: ['#111111'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8] },
  ];
  for (const cmd of badResolve) {
    const r = resolveHyperboloid3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', `resolve 脏输入拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('七、执行器集成');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'hyperboloid3d', a: 1.5, c: 1.2 }], api);
  assert(rs.length === 1 && rs[0].op === 'hyperboloid3d' && rs[0].ok === true, '执行器接受 hyperboloid3d');
  assert(rs[0].count === rs[0].created.length && rs[0].meta.a === 1.5, '执行器返回计数与 meta');
  const rs2 = applyBoard3DCommands([{ op: 'hyperboloid3d', a: 0.01 }], api);
  assert(rs2[0].ok === false && /a 需/.test(rs2[0].error || ''), '执行器对非法 a 原子拒绝');
  const rs3 = applyBoard3DCommands([{ op: 'hyperboloid3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D 分支仍接受基础 3D 命令');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const rs5 = applyBoard3DCommands([{ op: 'hyperboloid3d', id: 'dup' }, { op: 'hyperboloid3d', id: 'dup' }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dup'), '执行器基于最新 state 自动避让已有 id');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_HYPERBOLOID_PROMPT.includes('hyperboloid3d'), '提示词含命令名');
  assert(BOARD3D_HYPERBOLOID_PROMPT.includes('单叶双曲面') && BOARD3D_HYPERBOLOID_PROMPT.includes('双族直母线'), '提示词含名称与双直纹面口径');
  assert(BOARD3D_HYPERBOLOID_PROMPT.includes('K=−c²/W²<0') && BOARD3D_HYPERBOLOID_PROMPT.includes('2D'), '提示词含曲率与 2D 隔离声明');
  assert(BOARD3D_HYPERBOLOID_PROMPT_OPS.length === 1 && BOARD3D_HYPERBOLOID_PROMPT_OPS[0] === 'hyperboloid3d', '提示词 ops 独立成组');
  assert(isHyperboloid3DIntent('单叶双曲面') && isHyperboloid3DIntent('双直纹面')
    && isHyperboloid3DIntent('双族直母线') && isHyperboloid3DIntent('等角直纹面')
    && isHyperboloid3DIntent('hyperboloid') && isHyperboloid3DIntent('hyperboloid3d'), '意图词命中');
  assert(!isHyperboloid3DIntent('画一个圆台') && !isHyperboloid3DIntent('圆锥')
    && !isHyperboloid3DIntent('一般旋转面') && !isHyperboloid3DIntent('悬链面')
    && !isHyperboloid3DIntent('正螺旋面') && !isHyperboloid3DIntent('莫比乌斯带')
    && !isHyperboloid3DIntent('环面') && !isHyperboloid3DIntent('椭球')
    && !isHyperboloid3DIntent('双叶双曲面') && !isHyperboloid3DIntent('双曲抛物面')
    && !isHyperboloid3DIntent('2D 双曲线'), '意图词隔离（圆台/圆锥/旋转面/极小面/单侧面/环面/椭球/双叶/马鞍面/2D 不误切）');
  assert(HYPERBOLOID_INTENT_RE instanceof RegExp, '意图正则导出');
  assert(resolveBoardMode({ detect3d: true }, '画一个 a=1.5 c=1.2 的单叶双曲面并标出两族直母线') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '单叶双曲面 K=−c²/W²<0') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '单叶双曲面') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_HYPERBOLOID_PROMPT') > np.lastIndexOf('BOARD3D_MOBIUS_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'hyperboloid3d'"), '命令面板登记 hyperboloid3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'mobius3d'"), 'D106 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 118 ops')), '注册表注释随 107 条更新');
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
