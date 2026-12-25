/**
 * Dini 螺旋伪球面（dini3d · D112）无头回归。
 *
 * 覆盖：常量与历史契约、diniPoint/diniTractrix/diniTractrixTangentLength/
 *       diniScrewResidual（螺旋群等距与曳物线切线截轴长恒 a）、
 *       diniFrame（非正交第一基本形式 E/F/G、EG−F²=a²cos²v·q²、单位法向、
 *       第二基本形式 e/f/g、常负曲率 K≡−1/(a²+b²)、平均曲率 H、主曲率、
 *       渐近方向 dv/du=a sin v/(b±q)）、diniCurvatureFD（中心差分独立复算）、
 *       diniAnalyticArea/diniSimpsonArea/diniAnalyticTotalCurvature、
 *       diniGeometry（默认与多组参数、换轴/平移不变、脏输入原子拒绝）、
 *       resolveDini3D（图元/开关/样式/64 字符 id/state 避让/只读）、
 *       执行器集成、协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_dini.mjs
 */
import {
  BOARD3D_DINI_PROMPT, BOARD3D_DINI_PROMPT_OPS,
  DINI_INTENT_RE, isDini3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_DINI_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  DINI_A_DEFAULT, DINI_A_MIN, DINI_A_MAX,
  DINI_B_DEFAULT, DINI_B_MIN, DINI_B_MAX,
  DINI_V0_DEFAULT, DINI_V0_MIN, DINI_V0_MAX,
  DINI_V1_DEFAULT, DINI_V1_MIN, DINI_V1_MAX,
  DINI_U_DEFAULT, DINI_U_MIN, DINI_U_MAX,
  DINI_ULINES_DEFAULT, DINI_ULINES_MIN, DINI_ULINES_MAX,
  DINI_VLINES_DEFAULT, DINI_VLINES_MIN, DINI_VLINES_MAX,
  DINI_USTEPS_DEFAULT, DINI_USTEPS_MIN, DINI_USTEPS_MAX,
  DINI_VSTEPS_DEFAULT, DINI_VSTEPS_MIN, DINI_VSTEPS_MAX,
  DINI_ASYM_LINES_DEFAULT, DINI_ASYM_LINES_MIN, DINI_ASYM_LINES_MAX,
  DINI_AREA_CHECK_LO, DINI_AREA_CHECK_HI,
  DINI_DIFF_H, DINI_CHECK_EPS, DINI_CURV_TOL,
  DINI_MODE_DEFAULT, DINI_MODES, DINI_AXES,
  DINI_COLORS, DINI_VERTEX_SIZE_DEFAULT, DINI_VERTEX_SIZE_MIN,
  DINI_VERTEX_SIZE_MAX, DINI_LABEL_LIFT_DEFAULT,
  num, diniTractrix, diniPoint, diniTractrixTangentLength,
  diniFrame, diniCurvatureFD, diniSimpsonArea, diniAnalyticArea,
  diniAnalyticTotalCurvature, diniScrewResidual, diniGeometry, resolveDini3D,
} from '../js/board3d-dini.js';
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
const norm3 = (x) => Math.hypot(x[0], x[1], x[2]);

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 115 && BOARD3D_ALL_CMDS[111] === 'dini3d', 'canonical 注册表第 112 条为 dini3d');
assert(BOARD3D_ALL_CMDS[110] === 'twohyperboloid3d' && BOARD3D_ALL_CMDS[109] === 'pseudosphere3d' && BOARD3D_ALL_CMDS[108] === 'enneper3d', 'D109~D111 末条仍保留、仅追加');
assert(BOARD3D_DINI_OPS.length === 1 && BOARD3D_DINI_OPS[0] === 'dini3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('dini3d')), '新命令未并入任何历史冻结前缀');
assert(DINI_A_DEFAULT === 1.2 && DINI_A_MIN === 0.2 && DINI_A_MAX === 5, 'a 边界/默认');
assert(DINI_B_DEFAULT === 0.4 && DINI_B_MIN === 0.05 && DINI_B_MAX === 3, 'b 边界/默认');
assert(DINI_V0_DEFAULT === 0.35 && DINI_V0_MIN === 0.05 && DINI_V0_MAX === 1.4, 'v0 边界/默认');
assert(DINI_V1_DEFAULT === 1.25 && DINI_V1_MIN === 0.1 && DINI_V1_MAX === 1.5, 'v1 边界/默认');
assert(approx(DINI_U_DEFAULT, Math.PI, 1e-12) && DINI_U_MIN === 0.5 && DINI_U_MAX === 8, 'U 边界/默认');
assert(DINI_ULINES_DEFAULT === 9 && DINI_ULINES_MIN === 3 && DINI_ULINES_MAX === 25, 'uLines 边界/默认');
assert(DINI_VLINES_DEFAULT === 9 && DINI_VLINES_MIN === 3 && DINI_VLINES_MAX === 25, 'vLines 边界/默认');
assert(DINI_ASYM_LINES_DEFAULT === 7 && DINI_ASYM_LINES_MIN === 3 && DINI_ASYM_LINES_MAX === 25, 'asymLines 边界/默认');
assert(DINI_USTEPS_DEFAULT === 16 && DINI_USTEPS_MIN === 4 && DINI_USTEPS_MAX === 64, 'uSteps 边界/默认');
assert(DINI_VSTEPS_DEFAULT === 16 && DINI_VSTEPS_MIN === 4 && DINI_VSTEPS_MAX === 64, 'vSteps 边界/默认');
assert(DINI_AREA_CHECK_LO === 128 && DINI_AREA_CHECK_HI === 256, '面积核对步数');
assert(DINI_DIFF_H === 1e-4 && DINI_CHECK_EPS === 1e-6 && DINI_CURV_TOL === 1e-5, '差分步长与容差');
assert(DINI_MODE_DEFAULT === 'both' && DINI_MODES.join('') === 'bothsurfaceasymptotics' && DINI_AXES.join('') === 'xyz', 'mode/axis 枚举');
assert(DINI_COLORS.length === 8 && Object.isFrozen(DINI_MODES) && Object.isFrozen(DINI_AXES) && Object.isFrozen(DINI_COLORS), '配色 8 色、枚举冻结');
assert(DINI_VERTEX_SIZE_DEFAULT === 0.09 && DINI_VERTEX_SIZE_MIN === 0.01 && DINI_VERTEX_SIZE_MAX === 1 && DINI_LABEL_LIFT_DEFAULT === 0.15, '特征点大小/抬升边界与默认');
assert(num('1.2') === 1.2 && num('0.4') === 0.4, 'num 数字字符串解析');

section('二、参数点、曳物线与螺旋群等距');
{
  const a = 1.2, b = 0.4;
  for (const u of [-2.5, -0.8, 0, 0.7, 2.1]) {
    for (const v of [0.35, 0.65, 1.0, 1.25]) {
      const p = diniPoint(a, b, u, v);
      assert(approx(Math.hypot(p[0], p[1]), a * Math.sin(v), 1e-12), `径向距离 ρ=a sin v (u=${u},v=${v})`);
      assert(approx(p[2], diniTractrix(a, v) + b * u, 1e-12), `轴向 z=w(v)+bu (u=${u},v=${v})`);
      for (const theta of [0.3, 1.1, 2.0]) {
        assert(diniScrewResidual(a, b, u, v, theta) < 1e-12, `螺旋群等距 P(u+θ,v)=R_z(θ)P(u,v)+(0,0,bθ) (u=${u},v=${v},θ=${theta})`);
      }
    }
  }
  assert(vecApprox(diniPoint(1.2, 0.4, 0, 0.35), [1.2 * Math.sin(0.35), 0, diniTractrix(1.2, 0.35)], 1e-12), 'u=0 时点落在 x=a sin v, y=0 经线上');
  assert(approx(diniPoint(1.2, 0.4, Math.PI * 2, 0.8)[2] - diniPoint(1.2, 0.4, 0, 0.8)[2], 2 * Math.PI * 0.4, 1e-12), 'u 增加 2π 时 z 恰增螺距 2πb');
  for (const v of [0.2, 0.5, 0.9, 1.3, 1.5]) {
    assert(approx(diniTractrixTangentLength(1.2, v), 1.2, 1e-12), `母曳物线切线截轴长恒 a=${1.2} (v=${v})`);
  }
  assert(approx(diniTractrix(1.2, 1.25), 1.2 * (Math.cos(1.25) + Math.log(Math.tan(0.625))), 1e-12), 'diniTractrix 闭式');
}

section('三、解析活动标架、基本形式、常负曲率与渐近方向');
{
  const a = 1.2, b = 0.4, q = Math.hypot(a, b), u = 0.7, v = 0.9;
  const fr = diniFrame(a, b, u, v);
  const sv = Math.sin(v), cv = Math.cos(v);
  assert(vecApprox(fr.Pu, [-a * Math.sin(u) * sv, a * Math.cos(u) * sv, b], 1e-12), 'P_u=(−a sin u sin v, a cos u sin v, b)');
  assert(vecApprox(fr.Pv, [a * Math.cos(u) * cv, a * Math.sin(u) * cv, a * cv * cv / sv], 1e-12), 'P_v=(a cos u cos v, a sin u cos v, a cos²v/sin v)');
  assert(approx(fr.E, a * a * sv * sv + b * b, 1e-12) && approx(fr.F, a * b * cv * cv / sv, 1e-12) && approx(fr.G, a * a * cv * cv / (sv * sv), 1e-12), '非正交第一基本形式 E/F/G');
  assert(approx(fr.den, a * a * cv * cv * q * q, 1e-12) && approx(fr.den, fr.E * fr.G - fr.F * fr.F, 1e-12), 'EG−F²=a²cos²v·q²');
  assert(approx(fr.areaDensity, Math.sqrt(fr.den), 1e-12) && approx(fr.areaDensity, a * q * cv, 1e-12), '面积元 a q cos v=√(EG−F²)');
  assert(approx(norm3(fr.N), 1, 1e-12) && approx(dot3(fr.N, fr.Pu), 0, 1e-12) && approx(dot3(fr.N, fr.Pv), 0, 1e-12), '单位法向 N 正交于切平面');
  assert(approx(fr.e, -a * a * sv * cv / q, 1e-12) && approx(fr.f, a * b * cv / q, 1e-12) && approx(fr.g, a * a * cv / (q * sv), 1e-12), '第二基本形式 e/f/g');
  assert(approx(fr.H, (1 - 2 * cv * cv) / (2 * q * sv * cv), 1e-12), '平均曲率 H=(1−2cos²v)/(2q sin v cos v)');
  assert(approx(fr.K, -1 / (a * a + b * b), 1e-12) && fr.K < 0, '高斯曲率 K≡−1/(a²+b²)<0');
  assert(approx(fr.k1 * fr.k2, fr.K, 1e-12) && approx(fr.k1 + fr.k2, 2 * fr.H, 1e-12), '主曲率满足 k₁k₂=K、k₁+k₂=2H');
  assert(approx(fr.f * fr.f - fr.e * fr.g, a * a * cv * cv, 1e-12), '渐近判别式 f²−eg=a²cos²v>0');
  for (const r of [fr.asymSlopePlus, fr.asymSlopeMinus]) {
    assert(approx(fr.e + 2 * fr.f * r + fr.g * r * r, 0, 1e-12), `渐近方向 dv/du=a sin v/(b±q) 使法曲率归零 (r=${r.toFixed(4)})`);
  }
  assert(approx(diniFrame(1.2, 0.4, 0, Math.PI / 4).H, 0, 1e-12), 'v=π/4 处 H=0（非处处极小）');
  assert(Math.abs(diniFrame(1.2, 0.4, 0, 0.5).H) > 1e-3, 'v≠π/4 处 H≠0（区别于正螺旋面 H≡0）');
}
{
  for (const u of [-1.4, 0, 1.2]) {
    for (const v of [0.4, 0.8, 1.25]) {
      const fr = diniFrame(1.2, 0.4, u, v);
      const fd = diniCurvatureFD(1.2, 0.4, u, v);
      assert(approx(fd.E, fr.E, 1e-6) && approx(fd.F, fr.F, 1e-6) && approx(fd.G, fr.G, 1e-6), `差分第一基本形式一致 (u=${u},v=${v})`);
      assert(approx(fd.e, fr.e, 1e-6) && approx(fd.f, fr.f, 1e-6) && approx(fd.g, fr.g, 1e-6), `差分第二基本形式一致 (u=${u},v=${v})`);
      assert(approx(fd.H, fr.H, 1e-6) && approx(fd.K, fr.K, 1e-6), `差分 H/K 与解析一致 (u=${u},v=${v})`);
      assert(approx(fd.K, -1 / (1.2 * 1.2 + 0.4 * 0.4), 1e-6), `差分常负曲率 K≡−0.625 与 u 无关 (u=${u},v=${v})`);
    }
  }
  // b→0 时严格退化为 D110 伪球面 K=−1/a²
  assert(approx(diniFrame(1.5, 0.05, 0.3, 0.8).K, -1 / (1.5 * 1.5 + 0.05 * 0.05), 1e-12), 'b→0 时 K→−1/a²（伪球面对照）');
}

section('四、面积与总曲率解析闭式与二维 Simpson');
{
  const a = 1.2, b = 0.4, U = Math.PI, v0 = 0.35, v1 = 1.25;
  const hi = diniSimpsonArea(a, b, U, v0, v1, 256);
  const lo = diniSimpsonArea(a, b, U, v0, v1, 128);
  const an = diniAnalyticArea(a, b, U, v0, v1);
  assert(approx(an, 5.7803740124, 1e-6), '默认面积闭式 A≈5.7804');
  assert(approx(hi, an, 1e-8) && Math.abs(hi - lo) / hi < 1e-9, '128²/256² Simpson 面积收敛到解析闭式');
  assert(approx(diniAnalyticTotalCurvature(a, b, U, v0, v1), -an / (a * a + b * b), 1e-12), '总曲率=−A/q²');
  assert(approx(diniAnalyticTotalCurvature(a, b, U, v0, v1), -3.6127337577, 1e-6), '默认总曲率≈−3.6127');
}

section('五、纯几何解 diniGeometry');
{
  const g = diniGeometry({});
  assert(g.ok === true, '默认解成功');
  assert(g.a === 1.2 && g.b === 0.4 && approx(g.U, Math.PI, 1e-12) && g.v0 === 0.35 && g.v1 === 1.25 && g.axis === 'z', '默认参数');
  assert(approx(g.area, 5.7803740124, 1e-6) && approx(g.totalCurvature, -3.6127337577, 1e-6), '默认面积与总曲率');
  assert(approx(g.K, -0.625, 1e-12) && approx(g.pitch, 2 * Math.PI * 0.4, 1e-12), '默认 K=−0.625 与螺距 2πb');
  for (const [key, val] of Object.entries(g.checks)) {
    const limit = key === 'curvErr' ? DINI_CURV_TOL : DINI_CHECK_EPS;
    assert(val <= limit, `默认守恒 ${key}=${val.toExponential(2)} ≤ ${limit}`);
  }
  for (const cmd of [
    { a: 2, b: 1.2, U: 4, v0: 0.3, v1: 1.3 },
    { a: 0.5, b: 0.08, U: 1, v0: 0.2, v1: 1.4 },
    { a: 3, b: 2.5, U: 2.5, v0: 0.5, v1: 1.1 },
    { a: '1.2', b: '0.4', U: '2', v0: '0.4', v1: '1.2' },
    { axis: 'x', center: [1, 2, 3] },
    { axis: 'y', center: [-2, 0.5, 4] },
  ]) {
    const gg = diniGeometry(cmd);
    assert(gg.ok === true, `参数组合成功 ${JSON.stringify(cmd)}`);
    if (gg.ok) {
      assert(gg.K < 0, `处处负曲率 (${JSON.stringify(cmd)})`);
      for (const [key, val] of Object.entries(gg.checks)) {
        const limit = key === 'curvErr' ? DINI_CURV_TOL : DINI_CHECK_EPS;
        assert(val <= limit, `守恒 ${key} ≤ ${limit} (${JSON.stringify(cmd)})`);
      }
    }
  }
  const g1 = diniGeometry({ axis: 'z', center: [0, 0, 0] });
  const g2 = diniGeometry({ axis: 'x', center: [5, -3, 2] });
  assert(g1.ok && g2.ok && approx(g1.area, g2.area, 1e-9) && approx(g1.K, g2.K, 1e-12) && approx(g1.totalCurvature, g2.totalCurvature, 1e-9), '换轴/平移不变性（几何解量与 axis/center 无关）');
  const badGeo = [
    null, undefined, 42, 'dini3d', [],
    { a: 0.1 }, { a: 6 }, { a: 'x' }, { a: null },
    { b: 0.01 }, { b: 4 }, { b: NaN },
    { U: 0.2 }, { U: 9 }, { U: Infinity },
    { v0: 0.01 }, { v0: 1.5 },
    { v1: 0.05 }, { v1: 1.6 }, { v1: -1 },
    { v0: 0.9, v1: 0.8 }, { v0: 0.5, v1: 0.52 }, { v1: 1.57 },
    { axis: 'w' }, { axis: 3 }, { mode: 'invalid' },
    { center: [1, 2] }, { center: ['x', 0, 0] },
    { uLines: 2 }, { uLines: 26 }, { uLines: 3.5 },
    { vLines: 2 }, { vLines: 26 },
    { asymLines: 2 }, { asymLines: 26 },
    { uSteps: 3 }, { uSteps: 66 }, { uSteps: 5 },
    { vSteps: 3 }, { vSteps: 66 }, { vSteps: 7 },
  ];
  for (const cmd of badGeo) {
    const r = diniGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string', `几何脏输入原子拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('六、图元解析 resolveDini3D');
{
  const cmd = { op: 'dini3d' };
  const snap = JSON.stringify(cmd);
  const r = resolveDini3D(cmd);
  assert(r.ok === true && JSON.stringify(cmd) === snap, 'resolve 成功且不修改 cmd');
  assert(r.items.length === r.meta.itemCount && r.items.length === 472, '默认 472 图元与计数一致');
  assert(r.items.every((it) => typeof it.id === 'string' && it.id.length <= 64 && it.id.length > 0), '全部 id 为 1~64 字符');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, '图元 id 无重复');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), '仅生成 line/point/label 图元');
  assert(r.items.every((it) => it.pos.length === 3 && it.rot.length === 3 && it.scale.length === 3), '图元含完整位姿');
  assert(r.meta.segmentCount + r.meta.pointCount + r.meta.labelCount === r.meta.itemCount, '图元分类计数自洽');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('螺距 h=2πb')), '含螺距标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('常负曲率')), '含常负曲率读数');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('渐近方向')), '含渐近方向读数');
  assert(new Set(r.items.filter((it) => it.type === 'line').map((it) => it.color)).size >= 5, '多色区分曲面/两族渐近/边界/轴/标架');
  for (const mode of DINI_MODES) {
    const rm = resolveDini3D({ mode });
    assert(rm.ok === true && rm.items.length > 0, `resolve mode=${mode} 成功`);
    assert(rm.meta.flags.asSurface === (mode !== 'asymptotics'), `mode=${mode} 曲面开关`);
    assert(rm.meta.flags.asAsymptotics === (mode !== 'surface'), `mode=${mode} 渐近开关`);
    assert(rm.meta.flags.asFrame === (mode === 'both'), `mode=${mode} 标架开关`);
  }
  const custom = resolveDini3D({
    id: 'dn', a: 2, b: 1.2, U: 4, v0: 0.3, v1: 1.3, axis: 'x', center: [1, 2, 3],
    surfaceColor: '#112233', asymPlusColor: '#abc', asymMinusColor: '#ff0000',
    edgeColor: '#00ff00', axisColor: '#0000ff', frameColor: '#123456',
    pointColor: '#654321', labelColor: '#abcdef',
    opacity: 0.7, vertexSize: 0.2, labelLift: 0.4, frameScale: 1.2,
    frameU: 0.6, frameV: 0.9, uLines: 5, vLines: 6, asymLines: 4,
    asFrame: false, asReadouts: false,
    colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888'],
  });
  assert(custom.ok === true && custom.meta.surfaceColor === '#112233' && custom.meta.asymMinusColor === '#ff0000', '自定义颜色');
  assert(custom.meta.opacity === 0.7 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 0.4, '自定义样式');
  assert(custom.meta.flags.asFrame === false && custom.meta.flags.asReadouts === false, '显式布尔开关覆盖 mode');
  assert(custom.meta.uLines === 5 && custom.meta.vLines === 6 && custom.meta.asymLines === 4 && custom.meta.frameU === 0.6 && custom.meta.frameV === 0.9, '自定义线数与标架基点');
  const state = { objects: [{ id: 'dn' }, { id: 'dn_2' }] };
  const stateSnap = JSON.stringify(state);
  const dup = resolveDini3D({ id: 'dn' }, state);
  assert(dup.ok === true && dup.meta.id === 'dn' && dup.items.every((it) => !['dn', 'dn_2'].includes(it.id)), 'state 已有 id 全部避让');
  assert(JSON.stringify(state) === stateSnap, 'resolve 不修改 state');
  const longId = resolveDini3D({ id: 's'.repeat(80) }, { objects: [] });
  assert(longId.ok === false && /id 非法/.test(longId.error || ''), '超长 id 原子拒绝（isId 限 64 字符）');
  const badResolve = [
    { a: 0.1 }, { opacity: 'x' }, { surfaceColor: 'red' }, { id: 'bad id!' },
    { vertexSize: 0 }, { labelLift: 9 }, { frameScale: 9 },
    { frameU: 9 }, { frameV: 0.1 }, { asSurface: 'yes' },
    { colors: ['#111111'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8] },
  ];
  for (const cmd of badResolve) {
    const r = resolveDini3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', `resolve 脏输入拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('七、执行器集成');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'dini3d', a: 1.2, b: 0.4 }], api);
  assert(rs.length === 1 && rs[0].op === 'dini3d' && rs[0].ok === true, '执行器接受 dini3d');
  assert(rs[0].count === rs[0].created.length && rs[0].meta.a === 1.2 && rs[0].meta.K === -0.625, '执行器返回计数与 meta');
  const rs2 = applyBoard3DCommands([{ op: 'dini3d', a: 0.01 }], api);
  assert(rs2[0].ok === false && /a 需/.test(rs2[0].error || ''), '执行器对非法 a 原子拒绝');
  const rs3 = applyBoard3DCommands([{ op: 'dini3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D 分支仍接受基础 3D 命令');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const rs5 = applyBoard3DCommands([{ op: 'dini3d', id: 'dup' }, { op: 'dini3d', id: 'dup' }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dup'), '执行器基于最新 state 自动避让已有 id');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_DINI_PROMPT.includes('dini3d'), '提示词含命令名');
  assert(BOARD3D_DINI_PROMPT.includes('Dini') && BOARD3D_DINI_PROMPT.includes('螺旋伪球面'), '提示词含名称');
  assert(BOARD3D_DINI_PROMPT.includes('K≡−1/(a²+b²)') && BOARD3D_DINI_PROMPT.includes('渐近方向'), '提示词含常负曲率与渐近方向口径');
  assert(BOARD3D_DINI_PROMPT.includes('H≡0') && BOARD3D_DINI_PROMPT.includes('2D'), '提示词含与正螺旋面对照与 2D 隔离声明');
  assert(BOARD3D_DINI_PROMPT_OPS.length === 1 && BOARD3D_DINI_PROMPT_OPS[0] === 'dini3d', '提示词 ops 独立成组');
  assert(isDini3DIntent('Dini 螺旋伪球面') && isDini3DIntent('dini surface')
    && isDini3DIntent('Dini 面') && isDini3DIntent('常负曲率螺旋面')
    && isDini3DIntent('螺旋伪球面') && isDini3DIntent('dini3d'), '意图词命中');
  assert(!isDini3DIntent('画一个伪球面') && !isDini3DIntent('正螺旋面')
    && !isDini3DIntent('悬链面') && !isDini3DIntent('恩内佩尔面')
    && !isDini3DIntent('双叶双曲面') && !isDini3DIntent('2D 曳物线'), '意图词隔离（伪球面/正螺旋面/极小面/2D 不误切）');
  assert(DINI_INTENT_RE instanceof RegExp, '意图正则导出');
  assert(resolveBoardMode({ detect3d: true }, '画一个 a=1.2 b=0.4 的 Dini 螺旋伪球面并标出螺距') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, 'Dini 面 K<0') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, 'Dini 螺旋伪球面') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_DINI_PROMPT') > np.lastIndexOf('BOARD3D_TWOHYPERBOLOID_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'dini3d'"), '命令面板登记 dini3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'twohyperboloid3d'"), 'D111 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 115 ops')), '注册表注释随 112 条更新');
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
