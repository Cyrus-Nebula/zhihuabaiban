/**
 * 双叶双曲面（twohyperboloid3d · D111）无头回归。
 *
 * 覆盖：常量与历史契约、twohyperboloidPoint / twohyperboloidImplicit /
 *       twohyperboloidAsymptoteCone、twohyperboloidFrame（正交网 E=W、F=0、
 *       G=a²sinh²u、外法向 N_out、e=−ac/√W、g=−ac sinh²u/√W、k₁/k₂、
 *       H=−c(a²+W)/(2aW^{3/2})<0、K=c²/W²>0）、twohyperboloidCurvatureFD
 *       （固定步长中心差分独立复算）、twohyperboloidVertexCurvature（顶点
 *       k₁=k₂=−c/a²、K=c²/a⁴、主曲率半径 a²/c）、共渐近锥 ρ=(a/c)|z| 与
 *       对偶边界偏离 1−tanh U=2/(e^{2U}+1)、面积解析闭式与 Simpson 核对、
 *       twohyperboloidGeometry（默认 a=1.5/c=1.2/U=1/both 面积≈21.7051、
 *       九类守恒残差、非默认参数/换轴/平移/数字字符串、leaves/mode 两态三态、
 *       脏输入原子拒绝）、resolveTwohyperboloid3D（图元/开关/样式/64 字符 id/
 *       state 避让/只读）、执行器集成、协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_twohyperboloid.mjs
 */
import {
  BOARD3D_TWOHYPERBOLOID_PROMPT, BOARD3D_TWOHYPERBOLOID_PROMPT_OPS,
  TWOHYPERBOLOID_INTENT_RE, isTwohyperboloid3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_TWOHYPERBOLOID_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  TWOHYPERBOLOID_A_DEFAULT, TWOHYPERBOLOID_A_MIN, TWOHYPERBOLOID_A_MAX,
  TWOHYPERBOLOID_C_DEFAULT, TWOHYPERBOLOID_C_MIN, TWOHYPERBOLOID_C_MAX,
  TWOHYPERBOLOID_U_DEFAULT, TWOHYPERBOLOID_U_MIN, TWOHYPERBOLOID_U_MAX,
  TWOHYPERBOLOID_ULINES_DEFAULT, TWOHYPERBOLOID_ULINES_MIN, TWOHYPERBOLOID_ULINES_MAX,
  TWOHYPERBOLOID_VLINES_DEFAULT, TWOHYPERBOLOID_VLINES_MIN, TWOHYPERBOLOID_VLINES_MAX,
  TWOHYPERBOLOID_USTEPS_DEFAULT, TWOHYPERBOLOID_USTEPS_MIN, TWOHYPERBOLOID_USTEPS_MAX,
  TWOHYPERBOLOID_VSTEPS_DEFAULT, TWOHYPERBOLOID_VSTEPS_MIN, TWOHYPERBOLOID_VSTEPS_MAX,
  TWOHYPERBOLOID_CONE_LINES_DEFAULT, TWOHYPERBOLOID_CONE_LINES_MIN, TWOHYPERBOLOID_CONE_LINES_MAX,
  TWOHYPERBOLOID_AREA_U_STEPS, TWOHYPERBOLOID_AREA_V_STEPS,
  TWOHYPERBOLOID_DIFF_H, TWOHYPERBOLOID_CHECK_EPS, TWOHYPERBOLOID_CURV_TOL,
  TWOHYPERBOLOID_MODE_DEFAULT, TWOHYPERBOLOID_MODES, TWOHYPERBOLOID_LEAVES, TWOHYPERBOLOID_AXES,
  TWOHYPERBOLOID_COLORS, TWOHYPERBOLOID_VERTEX_SIZE_DEFAULT, TWOHYPERBOLOID_VERTEX_SIZE_MIN,
  TWOHYPERBOLOID_VERTEX_SIZE_MAX, TWOHYPERBOLOID_LABEL_LIFT_DEFAULT,
  num, twohyperboloidPoint, twohyperboloidImplicit, twohyperboloidAsymptoteCone,
  twohyperboloidFrame, twohyperboloidVertexCurvature, twohyperboloidCurvatureFD,
  twohyperboloidAnalyticArea, twohyperboloidSimpsonArea, twohyperboloidCircumference,
  twohyperboloidGeometry, resolveTwohyperboloid3D,
} from '../js/board3d-twohyperboloid.js';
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
const cross3 = (x, b) => [x[1] * b[2] - x[2] * b[1], x[2] * b[0] - x[0] * b[2], x[0] * b[1] - x[1] * b[0]];
const norm3 = (x) => Math.hypot(x[0], x[1], x[2]);
const TAU = 2 * Math.PI;

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 112 && BOARD3D_ALL_CMDS[110] === 'twohyperboloid3d', 'canonical 注册表第 111 条为 twohyperboloid3d');
assert(BOARD3D_ALL_CMDS[109] === 'pseudosphere3d' && BOARD3D_ALL_CMDS[108] === 'enneper3d' && BOARD3D_ALL_CMDS[107] === 'hyperbolicparaboloid3d' && BOARD3D_ALL_CMDS[106] === 'hyperboloid3d', 'D107~D110 末条仍保留、仅追加');
assert(BOARD3D_TWOHYPERBOLOID_OPS.length === 1 && BOARD3D_TWOHYPERBOLOID_OPS[0] === 'twohyperboloid3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('twohyperboloid3d')), '新命令未并入任何历史冻结前缀');
assert(TWOHYPERBOLOID_A_DEFAULT === 1.5 && TWOHYPERBOLOID_A_MIN === 0.2 && TWOHYPERBOLOID_A_MAX === 8, 'a 边界常量');
assert(TWOHYPERBOLOID_C_DEFAULT === 1.2 && TWOHYPERBOLOID_C_MIN === 0.2 && TWOHYPERBOLOID_C_MAX === 8, 'c 边界常量');
assert(TWOHYPERBOLOID_U_DEFAULT === 1 && TWOHYPERBOLOID_U_MIN === 0.1 && TWOHYPERBOLOID_U_MAX === 3, 'U 边界常量');
assert(TWOHYPERBOLOID_ULINES_DEFAULT === 8 && TWOHYPERBOLOID_ULINES_MIN === 3 && TWOHYPERBOLOID_ULINES_MAX === 25, 'uLines 边界常量');
assert(TWOHYPERBOLOID_VLINES_DEFAULT === 7 && TWOHYPERBOLOID_VLINES_MIN === 3 && TWOHYPERBOLOID_VLINES_MAX === 25, 'vLines 边界常量');
assert(TWOHYPERBOLOID_USTEPS_DEFAULT === 16 && TWOHYPERBOLOID_USTEPS_MIN === 4 && TWOHYPERBOLOID_USTEPS_MAX === 64, 'uSteps 边界常量');
assert(TWOHYPERBOLOID_VSTEPS_DEFAULT === 32 && TWOHYPERBOLOID_VSTEPS_MIN === 8 && TWOHYPERBOLOID_VSTEPS_MAX === 96, 'vSteps 边界常量');
assert(TWOHYPERBOLOID_CONE_LINES_DEFAULT === 8 && TWOHYPERBOLOID_CONE_LINES_MIN === 3 && TWOHYPERBOLOID_CONE_LINES_MAX === 24, 'coneLines 边界常量');
assert(TWOHYPERBOLOID_AREA_U_STEPS === 256 && TWOHYPERBOLOID_AREA_V_STEPS === 128, 'Simpson 网格常量');
assert(TWOHYPERBOLOID_DIFF_H === 1e-4 && TWOHYPERBOLOID_CHECK_EPS === 1e-6 && TWOHYPERBOLOID_CURV_TOL === 1e-5, '差分与容差常量');
assert(TWOHYPERBOLOID_MODE_DEFAULT === 'both' && TWOHYPERBOLOID_MODES.length === 3, 'mode 常量');
assert(TWOHYPERBOLOID_LEAVES.length === 2 && TWOHYPERBOLOID_AXES.length === 3, 'leaves/axes 常量');
assert(TWOHYPERBOLOID_COLORS.length === 8 && TWOHYPERBOLOID_VERTEX_SIZE_DEFAULT === 0.09 && TWOHYPERBOLOID_LABEL_LIFT_DEFAULT === 0.15, '样式默认常量');
assert(num('1.5') === 1.5 && num('bad') === null, 'num 导出自 common 且口径一致');

section('二、参数点、隐式方程与渐近锥');
{
  for (const s of [1, -1]) {
    for (const u of [0, 0.2, 0.7, 1.3, 2.5]) {
      for (const v of [0, 0.8, 2.1, 4.7, TAU]) {
        const p = twohyperboloidPoint(1.5, 1.2, s, u, v);
        assert(Math.abs(twohyperboloidImplicit(1.5, 1.2, p)) < 1e-12, `隐式方程 s=${s} u=${u} v=${v}`);
        assert(Math.abs(p[2]) >= 1.2 - 1e-12, `顶点下界 |z|≥c s=${s} u=${u}`);
        assert(Math.abs(Math.hypot(p[0], p[1]) - 1.5 * Math.sinh(u)) < 1e-12, `径向 ρ=a sinh u s=${s} u=${u}`);
      }
    }
  }
  assert(vecApprox(twohyperboloidPoint(1.5, 1.2, 1, 0, 0), [0, 0, 1.2], 1e-12), '上叶顶点 (0,0,c)');
  assert(vecApprox(twohyperboloidPoint(1.5, 1.2, -1, 0, 0), [0, 0, -1.2], 1e-12), '下叶顶点 (0,0,−c)');
  assert(Math.abs(twohyperboloidImplicit(2, 0.6, [2 * Math.sinh(1.4), 0, 0.6 * Math.cosh(1.4)])) < 1e-12, '非默认参数隐式归属');
  assert(Math.abs(twohyperboloidImplicit(1.5, 1.2, [1.5 * Math.cosh(1), 0, 1.2 * Math.sinh(1)])) > 1, '单叶双曲面点不属于双叶');
  assert(approx(twohyperboloidAsymptoteCone(1.5, 1.2, 2), 2.5), '渐近锥 ρ=(a/c)|z|');
  assert(approx(twohyperboloidAsymptoteCone(1.5, 1.2, -2), 2.5), '渐近锥关于 xy 平面对称');
  const U = 1, a = 1.5, c = 1.2;
  const zRim = c * Math.cosh(U), rRim = a * Math.sinh(U);
  assert(approx(rRim / zRim, (a / c) * Math.tanh(U), 1e-12), '边界 ρ/|z|=(a/c)tanh U');
  assert(approx(1 - rRim / zRim / (a / c), 2 / (Math.exp(2 * U) + 1), 1e-12), '对偶边界偏离 1−tanh U=2/(e^{2U}+1)');
  assert(approx(1 / (1 - Math.tanh(U)) - 1 / (1 / Math.tanh(U) - 1), 1, 1e-12), '双叶/单叶渐近锥偏离倒数差恒 1');
}

section('三、解析活动标架与中心差分曲率');
{
  const a = 1.5, c = 1.2, h = TWOHYPERBOLOID_DIFF_H;
  for (const s of [1, -1]) {
    for (const u of [0.1, 0.4, 0.9, 1.6, 2.2]) {
      const W = a * a + (a * a + c * c) * Math.sinh(u) ** 2;
      const kAna = c * c / (W * W), hAna = -c * (a * a + W) / (2 * a * W ** 1.5);
      for (const v of [0, 0.6, 1.9, 3.5, 5.4]) {
        const fr = twohyperboloidFrame(a, c, s, u, v);
        const fd = twohyperboloidCurvatureFD(a, c, s, u, v, h);
        assert(approx(fr.E, W, 1e-10) && approx(fr.F, 0, 1e-12) && approx(fr.G, a * a * Math.sinh(u) ** 2, 1e-10), `E/F/G s=${s} u=${u} v=${v}`);
        assert(approx(fr.W, W, 1e-10), `W s=${s} u=${u}`);
        assert(Math.abs(norm3(fr.N) - 1) < 1e-12, `|N|=1 s=${s} u=${u} v=${v}`);
        assert(Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu) < 1e-10 && Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv) < 1e-10, `N 正交切平面 s=${s} u=${u} v=${v}`);
        const cross = cross3(fr.Pu, fr.Pv);
        assert(vecApprox(fr.N, cross.map((x) => -s * x / norm3(cross)), 1e-10), `外法向 N_out=−s(Pu×Pv)/|·| s=${s} u=${u} v=${v}`);
        assert(approx(fr.e, -a * c / Math.sqrt(W), 1e-10) && approx(fr.f, 0, 1e-12) && approx(fr.g, -a * c * Math.sinh(u) ** 2 / Math.sqrt(W), 1e-9), `e/f/g s=${s} u=${u} v=${v}`);
        assert(approx(fr.K, kAna, 1e-10) && approx(fr.H, hAna, 1e-10), `解析 K/H s=${s} u=${u} v=${v}`);
        assert(approx(fr.k1, -a * c / W ** 1.5, 1e-10) && approx(fr.k2, -c / (a * Math.sqrt(W)), 1e-10), `解析 k₁/k₂ s=${s} u=${u} v=${v}`);
        assert(fr.K > 0 && fr.H < 0 && fr.k1 < 0 && fr.k2 < 0, `正曲率凸面 s=${s} u=${u} v=${v}`);
        assert(Math.abs(fd.E - fr.E) / fr.E < 1e-7 && Math.abs(fd.F) < 1e-7 && Math.abs(fd.G - fr.G) / fr.G < 1e-7, `差分第一基本形式 s=${s} u=${u} v=${v}`);
        assert(Math.abs(fd.e - fr.e) < 1e-5 && Math.abs(fd.f) < 1e-5 && Math.abs(fd.g - fr.g) / Math.abs(fr.g) < 1e-5, `差分第二基本形式 s=${s} u=${u} v=${v}`);
        assert(Math.abs(fd.K - kAna) / kAna < 1e-5 && Math.abs(fd.H - hAna) < 1e-5, `差分 K/H s=${s} u=${u} v=${v}`);
        assert(vecApprox(fd.N, fr.N, 1e-8), `差分法向与解析同向 s=${s} u=${u} v=${v}`);
      }
    }
  }
  const vtx = twohyperboloidVertexCurvature(1.5, 1.2);
  assert(approx(vtx.k1, -1.2 / 2.25, 1e-12) && approx(vtx.k2, -1.2 / 2.25, 1e-12), '顶点 k₁=k₂=−c/a²');
  assert(approx(vtx.H, -1.2 / 2.25, 1e-12) && approx(vtx.K, 1.44 / 2.25 ** 2, 1e-12), '顶点 H/K');
  assert(approx(vtx.radius, 2.25 / 1.2, 1e-12), '顶点主曲率半径 a²/c');
}

section('四、面积解析闭式与二维 Simpson 核对');
{
  for (const [a, c, U, leaves] of [[1.5, 1.2, 1, 2], [1.5, 1.2, 1, 1], [2, 0.6, 1.8, 2], [0.4, 2, 0.5, 1], [1, 1, 1.5, 2]]) {
    const analytic = twohyperboloidAnalyticArea(a, c, U, leaves);
    const simpson = leaves * twohyperboloidSimpsonArea(a, c, U, 256, 128);
    assert(analytic > 0 && Math.abs(analytic - simpson) / analytic < 1e-8, `面积解析与 Simpson a=${a} c=${c} U=${U} leaves=${leaves}`);
    assert(approx(twohyperboloidAnalyticArea(a, c, U, 2), 2 * twohyperboloidAnalyticArea(a, c, U, 1), 1e-12), '双叶面积=2×单叶');
    assert(approx(twohyperboloidCircumference(a, U), TAU * a * Math.sinh(U), 1e-12), `纬圆周长 a=${a} U=${U}`);
    assert(approx(twohyperboloidAnalyticArea(a, c, U, 1), twohyperboloidAnalyticArea(a, c, -U, 1), 1e-12), '面积与 U 符号无关');
  }
}

section('五、twohyperboloidGeometry 默认、非默认、换轴平移与守恒');
{
  const g = twohyperboloidGeometry({});
  assert(g.ok === true, '默认参数几何校验通过');
  assert(approx(g.area, 21.7051458872, 1e-6) && approx(g.simpsonArea, g.area, 1e-6), '默认双叶面积≈21.7051');
  assert(approx(g.halfHeight, 1.2 * Math.cosh(1), 1e-10) && approx(g.halfHeight, 1.8516967618, 1e-8), '默认半高≈1.8517');
  assert(approx(g.rimRadius, 1.5 * Math.sinh(1), 1e-10) && approx(g.rimRadius, 1.7628017905, 1e-8), '默认边界圆半径≈1.7628');
  assert(approx(g.rimCircumference, TAU * g.rimRadius, 1e-8), '默认边界圆周长');
  assert(approx(g.vertex.K, 0.2844444444, 1e-8) && approx(g.vertex.H, -0.5333333333, 1e-8) && approx(g.vertex.radius, 1.875, 1e-10), '默认顶点曲率与主曲率半径');
  assert(approx(g.asymptoteAngle, Math.atan(1.25), 1e-12) && approx(g.coneDev, 2 / (Math.exp(2) + 1), 1e-12), '默认渐近锥半角与偏离');
  const Wmax = 1.5 ** 2 + (1.5 ** 2 + 1.2 ** 2) * Math.sinh(1) ** 2;
  assert(g.kMin > 0 && g.kMax > 0 && g.kMax < g.vertex.K && approx(g.kMin, 1.44 / Wmax ** 2, 1e-8), '默认 K 恒正、顶点为全局上界');
  for (const [key, val] of Object.entries(g.checks)) {
    assert(Number.isFinite(val) && val <= (key === 'curvErr' ? TWOHYPERBOLOID_CURV_TOL : TWOHYPERBOLOID_CHECK_EPS), `默认守恒 ${key}=${val.toExponential(2)}`);
  }
  const set = [
    { a: 2, c: 0.6, U: 1.8, leaves: 'both' }, { a: 0.4, c: 2, U: 0.5, leaves: 'upper' },
    { a: 3, c: 1.5, U: 2, leaves: 'upper', axis: 'y', center: [-2, 1, 4] },
    { a: '2.5', c: '1.25', U: '1.1', uLines: '12', vLines: '9', uSteps: '20', vSteps: '36', coneLines: '10' },
    { a: 8, c: 8, U: 3 }, { a: 0.2, c: 0.2, U: 0.1 },
  ];
  for (const o of set) {
    const q = twohyperboloidGeometry(o);
    assert(q.ok === true, `参数组合通过 ${JSON.stringify(o)}`);
    if (q.ok) {
      assert(Math.max(...Object.values(q.checks)) < TWOHYPERBOLOID_CURV_TOL, `参数组合守恒 ${JSON.stringify(o)}`);
      assert(q.area > 0 && q.simpsonArea > 0, `参数组合面积 ${JSON.stringify(o)}`);
    }
  }
  const dirty = [
    { a: 0.1 }, { a: 9 }, { a: NaN }, { a: Infinity }, { a: 'abc' }, { a: null },
    { c: 0.1 }, { c: 9 }, { c: NaN }, { c: 'x' },
    { U: 0.05 }, { U: 3.5 }, { U: NaN }, { U: 'x' },
    { axis: 'w' }, { axis: 1 }, { mode: 'rulings' }, { mode: 2 }, { leaves: 'lower' }, { leaves: 1 },
    { center: [1, 2] }, { center: 'abc' }, { center: [1, NaN, 3] },
    { uLines: 2 }, { uLines: 26 }, { uLines: 4.5 }, { vLines: 2 }, { vLines: 26 },
    { uSteps: 3 }, { uSteps: 66 }, { vSteps: 7 }, { vSteps: 98 },
    { coneLines: 2 }, { coneLines: 25 }, { coneLines: 4.2 },
    null, undefined, [], 'cmd', 123,
  ];
  for (const cmd of dirty) {
    const r = twohyperboloidGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string' && r.error.length > 0, `脏输入原子拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('六、resolveTwohyperboloid3D 图元、开关、样式与只读');
{
  const r = resolveTwohyperboloid3D({});
  assert(r.ok === true && r.items.length > 0, '默认 resolve 成功');
  assert(r.meta.segmentCount + r.meta.pointCount + r.meta.labelCount === r.meta.itemCount, '图元分类计数自洽');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('K=c²/W²>0')), '含正曲率标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('共渐近锥')), '含共渐近锥读数');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('主曲率半径 a²/c')), '含顶点主曲率半径读数');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('单叶双曲面对偶')), '含与 D107 对偶读数');
  assert(new Set(r.items.filter((it) => it.type === 'line').map((it) => it.color)).size >= 5, '多色区分曲面/渐近锥/边界/轴/标架');
  assert(r.items.every((it) => typeof it.id === 'string' && it.id.length <= 64), '所有 id 不超 64 字符');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), '图元类型均合法');
  for (const mode of TWOHYPERBOLOID_MODES) {
    const rm = resolveTwohyperboloid3D({ mode });
    assert(rm.ok === true && rm.items.length > 0, `resolve mode=${mode} 成功`);
    assert(rm.meta.flags.asSurface === (mode !== 'cone'), `mode=${mode} 曲面开关`);
    assert(rm.meta.flags.asCone === (mode !== 'surface'), `mode=${mode} 渐近锥开关`);
    assert(rm.meta.flags.asFrame === (mode === 'both'), `mode=${mode} 标架开关`);
  }
  const ru = resolveTwohyperboloid3D({ leaves: 'upper' });
  assert(ru.ok === true && ru.meta.leaves === 'upper' && ru.meta.itemCount < r.meta.itemCount, '单叶图元更少');
  const custom = resolveTwohyperboloid3D({
    id: 'th', a: 2, c: 0.6, U: 1.8, leaves: 'upper', axis: 'x', center: [1, 2, 3],
    surfaceColor: '#112233', coneColor: '#abc', edgeColor: '#ff0000',
    axisColor: '#00ff00', frameColor: '#0000ff', pointColor: '#123456',
    labelColor: '#654321', opacity: 0.7, vertexSize: 0.2, labelLift: 0.4, frameScale: 1.2,
    frameU: 0.9, frameV: 1.2, uLines: 12, vLines: 9, uSteps: 20, vSteps: 40, coneLines: 10,
    asFrame: false, asReadouts: false,
    colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888'],
  });
  assert(custom.ok === true && custom.meta.surfaceColor === '#112233' && custom.meta.edgeColor === '#ff0000', '自定义颜色');
  assert(custom.meta.opacity === 0.7 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 0.4, '自定义样式');
  assert(custom.meta.flags.asFrame === false && custom.meta.flags.asReadouts === false, '显式布尔开关覆盖 mode');
  assert(custom.meta.uLines === 12 && custom.meta.vLines === 9 && custom.meta.frameU === 0.9 && custom.meta.frameV === 1.2, '自定义线数与标架基点');
  const cmdSnap = JSON.stringify({ id: 'snap', a: 1.3 });
  resolveTwohyperboloid3D(JSON.parse(cmdSnap));
  assert(JSON.stringify({ id: 'snap', a: 1.3 }) === cmdSnap, 'resolve 不修改入参 cmd');
  const state = { objects: [{ id: 'th' }, { id: 'th_2' }] };
  const stateSnap = JSON.stringify(state);
  const dup = resolveTwohyperboloid3D({ id: 'th' }, state);
  assert(dup.ok === true && dup.meta.id === 'th' && dup.items.every((it) => !['th', 'th_2'].includes(it.id)), 'state 已有 id 全部避让');
  assert(JSON.stringify(state) === stateSnap, 'resolve 不修改 state');
  const longId = resolveTwohyperboloid3D({ id: 't'.repeat(80) }, { objects: [] });
  assert(longId.ok === false && /id 非法/.test(longId.error || ''), '超长 id 原子拒绝（isId 限 64 字符）');
  const badResolve = [
    { a: 0.1 }, { U: 9 }, { opacity: 'x' }, { surfaceColor: 'red' }, { id: 'bad id!' },
    { vertexSize: 0 }, { labelLift: 9 }, { frameScale: 9 },
    { frameU: -0.1 }, { frameU: 9 }, { frameV: 9 },
    { asSurface: 'yes' }, { colors: ['#111111'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8] },
  ];
  for (const cmd of badResolve) {
    const rr = resolveTwohyperboloid3D(cmd, { objects: [] });
    assert(rr.ok === false && typeof rr.error === 'string', `resolve 脏输入拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('七、执行器集成');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'twohyperboloid3d', a: 1.2 }], api);
  assert(rs.length === 1 && rs[0].op === 'twohyperboloid3d' && rs[0].ok === true, '执行器接受 twohyperboloid3d');
  assert(rs[0].count === rs[0].created.length && rs[0].meta.a === 1.2, '执行器返回计数与 meta');
  const rs2 = applyBoard3DCommands([{ op: 'twohyperboloid3d', a: 0.01 }], api);
  assert(rs2[0].ok === false && /a 需/.test(rs2[0].error || ''), '执行器对非法 a 原子拒绝');
  const rs3 = applyBoard3DCommands([{ op: 'twohyperboloid3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D 分支仍接受基础 3D 命令');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const rs5 = applyBoard3DCommands([{ op: 'twohyperboloid3d', id: 'dup' }, { op: 'twohyperboloid3d', id: 'dup' }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dup'), '执行器基于最新 state 自动避让已有 id');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_TWOHYPERBOLOID_PROMPT.includes('twohyperboloid3d'), '提示词含命令名');
  assert(BOARD3D_TWOHYPERBOLOID_PROMPT.includes('双叶双曲面') && BOARD3D_TWOHYPERBOLOID_PROMPT.includes('共渐近锥'), '提示词含名称与渐近锥');
  assert(BOARD3D_TWOHYPERBOLOID_PROMPT.includes('K=c²/W²>0') && BOARD3D_TWOHYPERBOLOID_PROMPT.includes('2D'), '提示词含正曲率与 2D 隔离声明');
  assert(BOARD3D_TWOHYPERBOLOID_PROMPT_OPS.length === 1 && BOARD3D_TWOHYPERBOLOID_PROMPT_OPS[0] === 'twohyperboloid3d', '提示词 ops 独立成组');
  assert(isTwohyperboloid3DIntent('双叶双曲面') && isTwohyperboloid3DIntent('双叶双曲旋转面')
    && isTwohyperboloid3DIntent('双叶旋转双曲面') && isTwohyperboloid3DIntent('two-sheet hyperboloid')
    && isTwohyperboloid3DIntent('twohyperboloid3d') && isTwohyperboloid3DIntent('twosheet'), '意图词命中');
  assert(!isTwohyperboloid3DIntent('画一个圆台') && !isTwohyperboloid3DIntent('单叶双曲面')
    && !isTwohyperboloid3DIntent('双曲抛物面') && !isTwohyperboloid3DIntent('伪球面')
    && !isTwohyperboloid3DIntent('椭球') && !isTwohyperboloid3DIntent('球冠')
    && !isTwohyperboloid3DIntent('一般旋转面') && !isTwohyperboloid3DIntent('2D 双曲线'), '意图词隔离（单叶/马鞍/伪球面/2D 不误切）');
  assert(TWOHYPERBOLOID_INTENT_RE instanceof RegExp, '意图正则导出');
  assert(resolveBoardMode({ detect3d: true }, '画一个 a=1.5 c=1.2 的双叶双曲面并标出顶点与渐近锥') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, 'two-sheet hyperboloid K>0') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '双叶双曲面') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_TWOHYPERBOLOID_PROMPT') > np.lastIndexOf('BOARD3D_PSEUDOSPHERE_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'twohyperboloid3d'"), '命令面板登记 twohyperboloid3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'pseudosphere3d'"), 'D110 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 112 ops')), '注册表注释随 111 条更新');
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
