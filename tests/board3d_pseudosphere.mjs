/**
 * 伪球面（pseudosphere3d · D110）无头回归。
 *
 * 覆盖：常量与历史契约、pseudospherePoint / pseudosphereTractrix /
 *       pseudosphereTangent（曳物线切线长恒 a、交轴高度 a·s）、
 *       pseudosphereFrame（正交网 E=a²tanh²s、F=0、G=a²sech²s、N=tanh s ê_r+sech s ẑ、
 *       e=−g、K≡−1/a²、H=(1−sinh²s)/(2a sinh s) 非常数、k₁/k₂）、
 *       pseudosphereCurvatureFD（固定步长中心差分独立复算）、渐近方向 dv=±ds、
 *       面积/总曲率/经线弧长/纬圆周长闭式与 Simpson 核对、pseudosphereGeometry
 *       （默认 a=1/s0=0.35/S=2.2 双叶面积≈9.0831、总曲率≈−9.0831、十类守恒残差、
 *       非默认参数/换轴/平移/数字字符串、leaves 两态、脏输入原子拒绝）、
 *       resolvePseudosphere3D（图元/开关/样式/64 字符 id/state 避让/只读）、
 *       执行器集成、协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_pseudosphere.mjs
 */
import {
  BOARD3D_PSEUDOSPHERE_PROMPT, BOARD3D_PSEUDOSPHERE_PROMPT_OPS,
  PSEUDOSPHERE_INTENT_RE, isPseudosphere3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_PSEUDOSPHERE_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  PSEUDOSPHERE_A_DEFAULT, PSEUDOSPHERE_A_MIN, PSEUDOSPHERE_A_MAX,
  PSEUDOSPHERE_S0_DEFAULT, PSEUDOSPHERE_S0_MIN, PSEUDOSPHERE_S0_MAX,
  PSEUDOSPHERE_S_DEFAULT, PSEUDOSPHERE_S_MIN, PSEUDOSPHERE_S_MAX, PSEUDOSPHERE_S_GAP,
  PSEUDOSPHERE_MERIDIAN_LINES_DEFAULT, PSEUDOSPHERE_MERIDIAN_LINES_MIN, PSEUDOSPHERE_MERIDIAN_LINES_MAX,
  PSEUDOSPHERE_PARALLEL_LINES_DEFAULT, PSEUDOSPHERE_PARALLEL_LINES_MIN, PSEUDOSPHERE_PARALLEL_LINES_MAX,
  PSEUDOSPHERE_S_STEPS_DEFAULT, PSEUDOSPHERE_S_STEPS_MIN, PSEUDOSPHERE_S_STEPS_MAX,
  PSEUDOSPHERE_V_STEPS_DEFAULT, PSEUDOSPHERE_V_STEPS_MIN, PSEUDOSPHERE_V_STEPS_MAX,
  PSEUDOSPHERE_ASYM_LINES_DEFAULT, PSEUDOSPHERE_ASYM_LINES_MIN, PSEUDOSPHERE_ASYM_LINES_MAX,
  PSEUDOSPHERE_ASYM_STEPS_DEFAULT, PSEUDOSPHERE_ASYM_STEPS_MIN, PSEUDOSPHERE_ASYM_STEPS_MAX,
  PSEUDOSPHERE_AREA_CHECK_LO, PSEUDOSPHERE_AREA_CHECK_HI,
  PSEUDOSPHERE_DIFF_H, PSEUDOSPHERE_CHECK_EPS, PSEUDOSPHERE_CURV_TOL,
  PSEUDOSPHERE_MODE_DEFAULT, PSEUDOSPHERE_MODES, PSEUDOSPHERE_LEAVES, PSEUDOSPHERE_AXES,
  PSEUDOSPHERE_COLORS, PSEUDOSPHERE_VERTEX_SIZE_DEFAULT, PSEUDOSPHERE_VERTEX_SIZE_MIN,
  PSEUDOSPHERE_VERTEX_SIZE_MAX, PSEUDOSPHERE_LABEL_LIFT_DEFAULT,
  num, pseudospherePoint, pseudosphereTractrix, pseudosphereTangent,
  pseudosphereFrame, pseudosphereCurvatureFD,
  pseudosphereSimpsonArea, pseudosphereSimpsonTotalCurvature,
  pseudosphereAnalyticArea, pseudosphereAnalyticTotalCurvature,
  pseudosphereAnalyticMeridianLength, pseudosphereSimpsonMeridianLength,
  pseudosphereCircumference, pseudosphereGeometry, resolvePseudosphere3D,
} from '../js/board3d-pseudosphere.js';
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
const mulVec = (v, s) => [v[0] * s, v[1] * s, v[2] * s];
const norm3 = (x) => Math.hypot(x[0], x[1], x[2]);

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 115 && BOARD3D_ALL_CMDS[109] === 'pseudosphere3d', 'canonical 注册表第 110 条为 pseudosphere3d');
assert(BOARD3D_ALL_CMDS[108] === 'enneper3d' && BOARD3D_ALL_CMDS[107] === 'hyperbolicparaboloid3d' && BOARD3D_ALL_CMDS[106] === 'hyperboloid3d', 'D109/D108/D107 末条仍保留、仅追加');
assert(BOARD3D_PSEUDOSPHERE_OPS.length === 1 && BOARD3D_PSEUDOSPHERE_OPS[0] === 'pseudosphere3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('pseudosphere3d')), '新命令未并入任何历史冻结前缀');
assert(PSEUDOSPHERE_A_DEFAULT === 1 && PSEUDOSPHERE_A_MIN === 0.2 && PSEUDOSPHERE_A_MAX === 3, 'a 边界/默认');
assert(PSEUDOSPHERE_S0_DEFAULT === 0.35 && PSEUDOSPHERE_S0_MIN === 0.1 && PSEUDOSPHERE_S0_MAX === 1.5, 's0 边界/默认');
assert(PSEUDOSPHERE_S_DEFAULT === 2.2 && PSEUDOSPHERE_S_MIN === 1 && PSEUDOSPHERE_S_MAX === 4.5 && PSEUDOSPHERE_S_GAP === 0.3, 'S 边界/默认/间隔');
assert(PSEUDOSPHERE_MERIDIAN_LINES_DEFAULT === 10 && PSEUDOSPHERE_MERIDIAN_LINES_MIN === 4 && PSEUDOSPHERE_MERIDIAN_LINES_MAX === 48, 'meridianLines 边界/默认');
assert(PSEUDOSPHERE_PARALLEL_LINES_DEFAULT === 6 && PSEUDOSPHERE_PARALLEL_LINES_MIN === 3 && PSEUDOSPHERE_PARALLEL_LINES_MAX === 25, 'parallelLines 边界/默认');
assert(PSEUDOSPHERE_S_STEPS_DEFAULT === 16 && PSEUDOSPHERE_S_STEPS_MIN === 6 && PSEUDOSPHERE_S_STEPS_MAX === 64, 'sSteps 边界/默认');
assert(PSEUDOSPHERE_V_STEPS_DEFAULT === 24 && PSEUDOSPHERE_V_STEPS_MIN === 8 && PSEUDOSPHERE_V_STEPS_MAX === 96, 'vSteps 边界/默认');
assert(PSEUDOSPHERE_ASYM_LINES_DEFAULT === 4 && PSEUDOSPHERE_ASYM_LINES_MIN === 2 && PSEUDOSPHERE_ASYM_LINES_MAX === 15, 'asymLines 边界/默认');
assert(PSEUDOSPHERE_ASYM_STEPS_DEFAULT === 12 && PSEUDOSPHERE_ASYM_STEPS_MIN === 6 && PSEUDOSPHERE_ASYM_STEPS_MAX === 48, 'asymSteps 边界/默认');
assert(PSEUDOSPHERE_AREA_CHECK_LO === 128 && PSEUDOSPHERE_AREA_CHECK_HI === 256, '面积核对步数');
assert(PSEUDOSPHERE_DIFF_H === 1e-4 && PSEUDOSPHERE_CHECK_EPS === 1e-6 && PSEUDOSPHERE_CURV_TOL === 1e-5, '差分步长与容差');
assert(PSEUDOSPHERE_MODE_DEFAULT === 'both' && PSEUDOSPHERE_MODES.join('') === 'bothsurfaceasymptotics', 'mode 枚举');
assert(PSEUDOSPHERE_LEAVES.join('') === 'upperboth' && PSEUDOSPHERE_AXES.join('') === 'xyz', 'leaves/axis 枚举');
assert(PSEUDOSPHERE_COLORS.length === 8 && Object.isFrozen(PSEUDOSPHERE_MODES) && Object.isFrozen(PSEUDOSPHERE_LEAVES) && Object.isFrozen(PSEUDOSPHERE_AXES) && Object.isFrozen(PSEUDOSPHERE_COLORS), '配色 8 色、枚举冻结');
assert(PSEUDOSPHERE_VERTEX_SIZE_DEFAULT === 0.09 && PSEUDOSPHERE_VERTEX_SIZE_MIN === 0.01 && PSEUDOSPHERE_VERTEX_SIZE_MAX === 1 && PSEUDOSPHERE_LABEL_LIFT_DEFAULT === 0.15, '特征点大小/抬升边界与默认');
assert(num('1.2') === 1.2 && num('0.35') === 0.35, 'num 数字字符串解析');

section('二、母曳物线、参数点与切线长恒 a');
{
  for (const a of [0.5, 1, 1.8]) {
    for (const s of [0.2, 0.35, 0.9, 1.5, 2.2, 3.5]) {
      const tr = pseudosphereTractrix(a, s);
      const tn = pseudosphereTangent(a, s);
      const p = pseudospherePoint(a, s, 0.7);
      const pm = pseudospherePoint(a, s, 0.7, -1);
      assert(approx(tr[0], a / Math.cosh(s), 1e-12) && approx(tr[1], a * (s - Math.tanh(s)), 1e-12), `母曳物线 (ρ,z) 闭式 (a=${a},s=${s})`);
      assert(approx(tn.tangentLen, a, 1e-12), `切线长恒 a=${a} (s=${s})`);
      assert(approx(tn.axisHitZ, a * s, 1e-12), `切线交轴高度 a·s=${a * s} (s=${s})`);
      assert(approx(Math.hypot(tr[0], tn.axisHitZ - tr[1]), a, 1e-12), `切线三段几何一致 (a=${a},s=${s})`);
      assert(approx(Math.hypot(p[0], p[1]), tr[0], 1e-12) && approx(p[2], tr[1], 1e-12), `旋转点半径与母曳物线一致 (a=${a},s=${s})`);
      assert(vecApprox(pm, [p[0], p[1], -p[2]], 1e-12), `下叶关于 xy 平面对称 (a=${a},s=${s})`);
    }
  }
  assert(vecApprox(pseudospherePoint(1, 0, 0), [1, 0, 0], 1e-12), 's=0 时奇异边缘圆半径 a、z=0');
  assert(pseudosphereTractrix(1, 2.2)[0] < pseudosphereTractrix(1, 0.35)[0], 'ρ(s) 随 s 单调递减');
  assert(pseudosphereTractrix(1, 2.2)[1] > pseudosphereTractrix(1, 0.35)[1], 'z(s) 随 s 单调递增');
}

section('三、解析活动标架与中心差分独立复算');
{
  const a = 1.4, s = 0.9, v = 0.6;
  const fr = pseudosphereFrame(a, s, v);
  const fd = pseudosphereCurvatureFD(a, s, v);
  const E = a * a * Math.tanh(s) ** 2, G = a * a / Math.cosh(s) ** 2;
  assert(approx(fr.E, E, 1e-12) && approx(fr.F, 0, 1e-12) && approx(fr.G, G, 1e-12), '第一基本形式 E=a²tanh²s、F=0、G=a²sech²s');
  assert(approx(fr.den, E * G, 1e-12) && approx(fr.areaDensity, a * a * Math.tanh(s) / Math.cosh(s), 1e-12), 'EG−F²= a⁴tanh²s·sech²s 与面积密度');
  assert(vecApprox(fr.N, [Math.tanh(s) * Math.cos(v), Math.tanh(s) * Math.sin(v), 1 / Math.cosh(s)], 1e-12), 'N=tanh s ê_r+sech s ẑ');
  assert(approx(norm3(fr.N), 1, 1e-12) && approx(dot3(fr.N, fr.Ps), 0, 1e-12) && approx(dot3(fr.N, fr.Pv), 0, 1e-12), '单位法向正交切平面');
  assert(approx(fr.e, a * Math.tanh(s) / Math.cosh(s), 1e-12) && approx(fr.f, 0, 1e-12), 'e=a tanh s sech s、f=0');
  assert(approx(fr.g, -fr.e, 1e-12), 'g=−e');
  assert(approx(fr.K, -1 / (a * a), 1e-12), 'K≡−1/a²');
  const sinh = Math.sinh(s);
  assert(approx(fr.H, (1 - sinh * sinh) / (2 * a * sinh), 1e-12), 'H=(1−sinh²s)/(2a sinh s) 非常数');
  assert(approx(fr.k1, 1 / (a * sinh), 1e-12) && approx(fr.k2, -sinh / a, 1e-12), '主曲率 k₁=1/(a sinh s)、k₂=−sinh s/a');
  assert(approx(fd.E, fr.E, 1e-6) && approx(fd.F, 0, 1e-8) && approx(fd.G, fr.G, 1e-6), '差分第一基本形式与解析一致');
  assert(approx(fd.e, fr.e, 1e-6) && approx(fd.f, 0, 1e-8) && approx(fd.g, fr.g, 1e-6), '差分 e/f/g 与解析一致');
  assert(approx(fd.H, fr.H, 1e-6) && approx(fd.K, fr.K, 1e-6), '差分 H/K 与解析一致');
  assert(norm3(sub3(fd.N, fr.N)) < 1e-7, '差分法向与解析一致（取 −(P_s×P_v)/|·|）');
}
{
  for (const a of [0.4, 1, 2.5]) {
    for (const s of [0.25, 0.6, 1.2, 2.0, 3.2]) {
      for (const v of [0, 0.7, 2.5, 5.0]) {
        const fr = pseudosphereFrame(a, s, v), fd = pseudosphereCurvatureFD(a, s, v);
        assert(approx(fd.K, -1 / (a * a), 1e-6), `差分常负曲率 K=−1/a² (a=${a},s=${s},v=${v})`);
        assert(approx(fd.E, fr.E, 1e-6) && approx(fd.G, fr.G, 1e-6) && approx(fd.F, 0, 1e-8), `差分正交网一致 (a=${a},s=${s},v=${v})`);
        assert(approx(fd.H, fr.H, 1e-5), `差分 H 与解析一致 (a=${a},s=${s},v=${v})`);
        assert(norm3(sub3(fd.N, fr.N)) < 1e-7, `差分法向一致 (a=${a},s=${s},v=${v})`);
      }
    }
  }
}

section('四、常负曲率、非极小 H 与渐近方向');
{
  const a = 1.2, fr = pseudosphereFrame(a, 1.7, 0.9), fd = pseudosphereCurvatureFD(a, 1.7, 0.9);
  assert(fr.K < 0 && approx(fr.K, -1 / (a * a), 1e-12), 'K<0 且恒等于 −1/a²');
  assert(approx(fr.k1 * fr.k2, fr.K, 1e-12), 'k₁k₂=K');
  assert(approx(fr.k1 + fr.k2, 2 * fr.H, 1e-12), 'k₁+k₂=2H');
  assert(Math.abs(fr.H) > 1e-3, 'H 非常数（此处非零，非极小曲面）');
  assert(approx(fd.knPlus, 0, 1e-6) && approx(fd.knMinus, 0, 1e-6), '两族渐近方向 (1,±1) 法曲率为 0');
  assert(approx(fd.e + fd.g, 0, 1e-6), 'e+g=0、f=0 ⇒ dv=±ds 为渐近方向');
  const sH = Math.asinh(1);
  assert(approx(pseudosphereFrame(a, sH, 0).H, 0, 1e-12), 's=asinh 1 处 H=0（sinh s=1）');
  assert(pseudosphereFrame(a, sH - 0.2, 0).H > 0 && pseudosphereFrame(a, sH + 0.2, 0).H < 0, 'H 在 s=asinh 1 两侧变号');
  assert(approx(pseudosphereFrame(a, sH, 0).K, -1 / (a * a), 1e-12), 'H=0 处仍保持 K=−1/a²≠0');
}
section('五、面积 / 总曲率 / 经线弧长 / 纬圆周长闭式与 Simpson 核对');
{
  const a = 1.3, s0 = 0.4, S = 2.3;
  const area1 = pseudosphereAnalyticArea(a, s0, S, 'upper');
  assert(approx(area1, 2 * Math.PI * a * a * (1 / Math.cosh(s0) - 1 / Math.cosh(S)), 1e-12), '单叶面积闭式 2πa²(sech s0−sech S)');
  assert(approx(pseudosphereAnalyticArea(a, s0, S, 'both'), 2 * area1, 1e-12), '双叶面积为单叶两倍');
  assert(approx(pseudosphereSimpsonArea(a, s0, S, 256), area1, 1e-8), '256² Simpson 面积与解析一致');
  assert(Math.abs(pseudosphereSimpsonArea(a, s0, S, 128) - area1) < 1e-7, '128² Simpson 面积收敛');
  assert(approx(pseudosphereAnalyticTotalCurvature(a, s0, S, 'upper'), -area1 / (a * a), 1e-12), '总曲率 −A/a²');
  assert(approx(pseudosphereSimpsonTotalCurvature(a, s0, S, 256), -area1 / (a * a), 1e-8), 'Simpson 总曲率与解析一致');
  assert(pseudosphereAnalyticTotalCurvature(a, 0.0001, 12, 'upper') < -2 * Math.PI + 0.02, 's0→0、S→∞ 单叶总曲率趋于 −2π');
  assert(approx(pseudosphereAnalyticMeridianLength(a, s0, S), a * Math.log(Math.cosh(S) / Math.cosh(s0)), 1e-12), '经线弧长闭式 a ln(cosh S/cosh s0)');
  assert(approx(pseudosphereSimpsonMeridianLength(a, s0, S, 256), pseudosphereAnalyticMeridianLength(a, s0, S), 1e-8), 'Simpson 经线弧长与解析一致');
  assert(approx(pseudosphereCircumference(a, s0), 2 * Math.PI * pseudosphereTractrix(a, s0)[0], 1e-12), '纬圆周长 2πa sech s 与母曳物线半径一致');
  assert(pseudosphereCircumference(a, S) < pseudosphereCircumference(a, s0), '纬圆周长随 s 递减');
}

section('六、纯几何解 pseudosphereGeometry');
{
  const g = pseudosphereGeometry({});
  assert(g.ok === true, '默认解成功');
  assert(g.a === 1 && g.s0 === 0.35 && g.S === 2.2 && g.leaves === 'both' && g.axis === 'z' && g.mode === 'both', '默认参数');
  assert(approx(g.area, 9.0830901827, 1e-8) && approx(g.areaHi, 9.0830901831, 1e-8), '默认双叶面积≈9.0831');
  assert(approx(g.totalCurv, -9.0830901827, 1e-8) && approx(g.totalCurvHi, -9.0830901827, 1e-6), '默认总曲率≈−9.0831');
  assert(approx(g.K, -1, 1e-12) && approx(g.meridianLength, 1.4590165357, 1e-8), '默认 K=−1、经线弧长≈1.4590');
  assert(approx(g.rimRadius, 0.9417279295, 1e-8) && approx(g.tipRadius, 0.2189185789, 1e-8), '默认下缘/轴端半径≈0.9417/0.2189');
  assert(g.hZeroInRange === true && approx(g.sHZero, Math.asinh(1), 1e-12), '默认参数域含 H=0 纬圆 s=asinh 1');
  assert(pseudosphereGeometry({ leaves: 'upper' }).area < g.area, '单叶面积小于双叶');
  for (const [key, val] of Object.entries(g.checks)) {
    const limit = key === 'curvErr' || key === 'tractrixErr' || key === 'asymErr' ? PSEUDOSPHERE_CURV_TOL : PSEUDOSPHERE_CHECK_EPS;
    assert(val <= limit, `默认守恒 ${key}=${val.toExponential(2)} ≤ ${limit}`);
  }
  for (const cmd of [
    { a: 0.5 }, { a: 2.4 }, { s0: 0.2, S: 3.5 }, { s0: 1.2, S: 4.2 },
    { a: '1.5', s0: '0.5', S: '2.8', leaves: 'upper' },
    { axis: 'x', center: [1, 2, 3] },
    { axis: 'y', center: [-2, 0.5, 4], a: 1.8, leaves: 'upper' },
    { mode: 'surface', meridianLines: 16, parallelLines: 9, sSteps: 32, vSteps: 48, asymLines: 7, asymSteps: 20 },
  ]) {
    const gg = pseudosphereGeometry(cmd);
    assert(gg.ok === true, `参数组合成功 ${JSON.stringify(cmd)}`);
    if (gg.ok) {
      for (const [key, val] of Object.entries(gg.checks)) {
        const limit = key === 'curvErr' || key === 'tractrixErr' || key === 'asymErr' ? PSEUDOSPHERE_CURV_TOL : PSEUDOSPHERE_CHECK_EPS;
        assert(val <= limit, `守恒 ${key} ≤ ${limit} (${JSON.stringify(cmd)})`);
      }
      assert(gg.K < 0 && approx(gg.K, -1 / (gg.a * gg.a), 1e-12), `处处常负曲率 (${JSON.stringify(cmd)})`);
    }
  }
  const g1 = pseudosphereGeometry({ axis: 'z', center: [0, 0, 0] });
  const g2 = pseudosphereGeometry({ axis: 'x', center: [5, -3, 2] });
  assert(g1.ok && g2.ok && approx(g1.area, g2.area, 1e-9) && approx(g1.totalCurv, g2.totalCurv, 1e-9)
    && approx(g1.K, g2.K, 1e-12) && approx(g1.meridianLength, g2.meridianLength, 1e-9), '换轴/平移不变性（几何解量与 axis/center 无关）');
  const badGeo = [
    null, undefined, 42, 'pseudosphere3d', [],
    { a: 0.1 }, { a: 4 }, { a: 'x' }, { a: null }, { a: NaN }, { a: Infinity },
    { s0: 0.05 }, { s0: 2 }, { S: 0.5 }, { S: 5 }, { s0: 1.4, S: 1.6 },
    { axis: 'w' }, { axis: 3 }, { mode: 'invalid' }, { leaves: 'middle' },
    { center: [1, 2] }, { center: ['x', 0, 0] },
    { meridianLines: 3 }, { meridianLines: 49 }, { meridianLines: 4.5 },
    { parallelLines: 2 }, { parallelLines: 26 }, { parallelLines: 7.5 },
    { sSteps: 5 }, { sSteps: 65 }, { vSteps: 7 }, { vSteps: 97 },
    { asymLines: 1 }, { asymLines: 16 }, { asymSteps: 5 }, { asymSteps: 49 },
  ];
  for (const cmd of badGeo) {
    const r = pseudosphereGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string', `几何脏输入原子拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('七、图元解析 resolvePseudosphere3D');
{
  const cmd = { op: 'pseudosphere3d' };
  const snap = JSON.stringify(cmd);
  const r = resolvePseudosphere3D(cmd);
  assert(r.ok === true && JSON.stringify(cmd) === snap, 'resolve 成功且不修改 cmd');
  assert(r.items.length === r.meta.itemCount && r.items.length > 0, '返回图元与计数一致');
  assert(r.meta.itemCount === 987 && r.meta.segmentCount === 967 && r.meta.pointCount === 8 && r.meta.labelCount === 12, '默认 987 图元=967 线+8 点+12 标签');
  assert(r.items.every((it) => typeof it.id === 'string' && it.id.length <= 64 && it.id.length > 0), '全部 id 为 1~64 字符');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, '图元 id 无重复');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), '仅生成 line/point/label 图元');
  assert(r.items.every((it) => it.pos.length === 3 && it.rot.length === 3 && it.scale.length === 3), '图元含完整位姿');
  assert(r.meta.segmentCount + r.meta.pointCount + r.meta.labelCount === r.meta.itemCount, '图元分类计数自洽');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('K≡−1/a²')), '含常负曲率标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('切线长')), '含曳物线切线长读数');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('非极小曲面')), '含非极小曲面读数');
  assert(new Set(r.items.filter((it) => it.type === 'line').map((it) => it.color)).size >= 5, '多色区分曲面/两族渐近线/边界/轴/标架');
  for (const mode of PSEUDOSPHERE_MODES) {
    const rm = resolvePseudosphere3D({ mode });
    assert(rm.ok === true && rm.items.length > 0, `resolve mode=${mode} 成功`);
    assert(rm.meta.flags.asSurface === (mode !== 'asymptotics'), `mode=${mode} 曲面开关`);
    assert(rm.meta.flags.asAsymptotics === (mode !== 'surface'), `mode=${mode} 渐近线开关`);
    assert(rm.meta.flags.asFrame === (mode === 'both'), `mode=${mode} 标架开关`);
  }
  const ru = resolvePseudosphere3D({ leaves: 'upper' });
  assert(ru.ok === true && ru.meta.leaves === 'upper' && ru.meta.itemCount < r.meta.itemCount, '单叶图元更少');
  const custom = resolvePseudosphere3D({
    id: 'ps', a: 1.5, s0: 0.5, S: 2.8, leaves: 'upper', axis: 'x', center: [1, 2, 3],
    surfaceColor: '#112233', asymUColor: '#abc', asymVColor: '#ff0000',
    edgeColor: '#00ff00', axisColor: '#0000ff', frameColor: '#123456',
    pointColor: '#654321', labelColor: '#abcdef',
    opacity: 0.7, vertexSize: 0.2, labelLift: 0.4, frameScale: 1.2,
    frameS: 1.5, frameV: 0.8, meridianLines: 16, parallelLines: 9, asymLines: 7, asymSteps: 18,
    asFrame: false, asReadouts: false,
    colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888'],
  });
  assert(custom.ok === true && custom.meta.surfaceColor === '#112233' && custom.meta.asymVColor === '#ff0000', '自定义颜色');
  assert(custom.meta.opacity === 0.7 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 0.4, '自定义样式');
  assert(custom.meta.flags.asFrame === false && custom.meta.flags.asReadouts === false, '显式布尔开关覆盖 mode');
  assert(custom.meta.meridianLines === 16 && custom.meta.parallelLines === 9 && custom.meta.frameS === 1.5 && custom.meta.frameV === 0.8, '自定义线数与标架基点');
  const state = { objects: [{ id: 'ps' }, { id: 'ps_2' }] };
  const stateSnap = JSON.stringify(state);
  const dup = resolvePseudosphere3D({ id: 'ps' }, state);
  assert(dup.ok === true && dup.meta.id === 'ps' && dup.items.every((it) => !['ps', 'ps_2'].includes(it.id)), 'state 已有 id 全部避让');
  assert(JSON.stringify(state) === stateSnap, 'resolve 不修改 state');
  const longId = resolvePseudosphere3D({ id: 'p'.repeat(80) }, { objects: [] });
  assert(longId.ok === false && /id 非法/.test(longId.error || ''), '超长 id 原子拒绝（isId 限 64 字符）');
  const badResolve = [
    { a: 0.1 }, { s0: 0.5, S: 0.7 }, { opacity: 'x' }, { surfaceColor: 'red' }, { id: 'bad id!' },
    { vertexSize: 0 }, { labelLift: 9 }, { frameScale: 9 },
    { frameS: 0.1 }, { frameS: 9 }, { frameV: 9 },
    { asSurface: 'yes' }, { colors: ['#111111'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8] },
  ];
  for (const cmd of badResolve) {
    const r = resolvePseudosphere3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', `resolve 脏输入拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('八、执行器集成');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'pseudosphere3d', a: 1.2 }], api);
  assert(rs.length === 1 && rs[0].op === 'pseudosphere3d' && rs[0].ok === true, '执行器接受 pseudosphere3d');
  assert(rs[0].count === rs[0].created.length && rs[0].meta.a === 1.2, '执行器返回计数与 meta');
  const rs2 = applyBoard3DCommands([{ op: 'pseudosphere3d', a: 0.01 }], api);
  assert(rs2[0].ok === false && /a 需/.test(rs2[0].error || ''), '执行器对非法 a 原子拒绝');
  const rs3 = applyBoard3DCommands([{ op: 'pseudosphere3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D 分支仍接受基础 3D 命令');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const rs5 = applyBoard3DCommands([{ op: 'pseudosphere3d', id: 'dup' }, { op: 'pseudosphere3d', id: 'dup' }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dup'), '执行器基于最新 state 自动避让已有 id');
}

section('九、协议两侧一致性');
{
  assert(BOARD3D_PSEUDOSPHERE_PROMPT.includes('pseudosphere3d'), '提示词含命令名');
  assert(BOARD3D_PSEUDOSPHERE_PROMPT.includes('伪球面') && BOARD3D_PSEUDOSPHERE_PROMPT.includes('常负曲率'), '提示词含名称');
  assert(BOARD3D_PSEUDOSPHERE_PROMPT.includes('K≡−1/a²') && BOARD3D_PSEUDOSPHERE_PROMPT.includes('2D'), '提示词含常负曲率与 2D 隔离声明');
  assert(BOARD3D_PSEUDOSPHERE_PROMPT_OPS.length === 1 && BOARD3D_PSEUDOSPHERE_PROMPT_OPS[0] === 'pseudosphere3d', '提示词 ops 独立成组');
  assert(isPseudosphere3DIntent('伪球面') && isPseudosphere3DIntent('曳物线旋转面')
    && isPseudosphere3DIntent('常负曲率曲面') && isPseudosphere3DIntent('pseudosphere')
    && isPseudosphere3DIntent('pseudosphere3d') && isPseudosphere3DIntent('tractricoid'), '意图词命中');
  assert(!isPseudosphere3DIntent('画一个圆台') && !isPseudosphere3DIntent('悬链面')
    && !isPseudosphere3DIntent('正螺旋面') && !isPseudosphere3DIntent('恩内佩尔曲面')
    && !isPseudosphere3DIntent('单叶双曲面') && !isPseudosphere3DIntent('马鞍面')
    && !isPseudosphere3DIntent('球带') && !isPseudosphere3DIntent('一般旋转面')
    && !isPseudosphere3DIntent('2D 曳物线'), '意图词隔离（悬链面/恩内佩尔/马鞍面/2D 不误切）');
  assert(PSEUDOSPHERE_INTENT_RE instanceof RegExp, '意图正则导出');
  assert(resolveBoardMode({ detect3d: true }, '画一个 a=1 s0=0.35 S=2.2 的双叶伪球面并标出切线') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, 'pseudosphere K=−1/a²') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '伪球面') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('十、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_PSEUDOSPHERE_PROMPT') > np.lastIndexOf('BOARD3D_ENNEPER_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'pseudosphere3d'"), '命令面板登记 pseudosphere3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'enneper3d'"), 'D109 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 115 ops')), '注册表注释随 110 条更新');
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
