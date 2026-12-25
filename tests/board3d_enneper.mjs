/**
 * 恩内佩尔极小曲面（enneper3d · D109）无头回归。
 *
 * 覆盖：常量与历史契约、enneperPoint / enneperWeierstrass / enneperFrame
 *       （等温网 E=G=Q²、F=0、EG−F²=Q⁴、N=(−2u,2v,1−ρ²)/Q、e=2/f=0/g=−2、
 *       H≡0、K=−4/Q⁴、k₁=−k₂=2/Q²、面积密度 Q²）、enneperCurvatureFD（固定步长
 *       中心差分独立复算）、enneperNormalFD（Weingarten 映射与高斯映射共形）、
 *       渐近方向 du=±dv 法曲率为 0、面积/总曲率解析闭式与极坐标 Simpson 核对、
 *       enneperGeometry（默认 R=1.2 的面积≈14.1652、总曲率≈−7.4162、十类守恒残差、
 *       非默认参数/换轴/平移/数字字符串、mode 三态、脏输入原子拒绝）、
 *       resolveEnneper3D（图元/开关/样式/64 字符 id/state 避让/只读）、
 *       执行器集成、协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_enneper.mjs
 */
import {
  BOARD3D_ENNEPER_PROMPT, BOARD3D_ENNEPER_PROMPT_OPS,
  ENNEPER_INTENT_RE, isEnneper3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_ENNEPER_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  ENNEPER_R_DEFAULT, ENNEPER_R_MIN, ENNEPER_R_MAX,
  ENNEPER_RADIAL_LINES_DEFAULT, ENNEPER_RADIAL_LINES_MIN, ENNEPER_RADIAL_LINES_MAX,
  ENNEPER_RING_LINES_DEFAULT, ENNEPER_RING_LINES_MIN, ENNEPER_RING_LINES_MAX,
  ENNEPER_RADIAL_STEPS_DEFAULT, ENNEPER_RADIAL_STEPS_MIN, ENNEPER_RADIAL_STEPS_MAX,
  ENNEPER_RING_STEPS_DEFAULT, ENNEPER_RING_STEPS_MIN, ENNEPER_RING_STEPS_MAX,
  ENNEPER_ASYM_LINES_DEFAULT, ENNEPER_ASYM_LINES_MIN, ENNEPER_ASYM_LINES_MAX,
  ENNEPER_ASYM_SEGS, ENNEPER_AREA_CHECK_LO, ENNEPER_AREA_CHECK_HI,
  ENNEPER_DIFF_H, ENNEPER_CHECK_EPS, ENNEPER_CURV_TOL,
  ENNEPER_MODE_DEFAULT, ENNEPER_MODES, ENNEPER_AXES,
  ENNEPER_COLORS, ENNEPER_VERTEX_SIZE_DEFAULT, ENNEPER_VERTEX_SIZE_MIN,
  ENNEPER_VERTEX_SIZE_MAX, ENNEPER_LABEL_LIFT_DEFAULT,
  num, enneperPoint, enneperWeierstrass, enneperQ, enneperFrame,
  enneperCurvatureFD, enneperNormalFD, enneperSimpsonArea,
  enneperSimpsonTotalCurvature, enneperAnalyticArea, enneperAnalyticTotalCurvature,
  enneperGeometry, resolveEnneper3D,
} from '../js/board3d-enneper.js';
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
const norm3 = (x) => Math.hypot(x[0], x[1], x[2]);

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 116 && BOARD3D_ALL_CMDS[108] === 'enneper3d', 'canonical 注册表第 109 条为 enneper3d');
assert(BOARD3D_ALL_CMDS[107] === 'hyperbolicparaboloid3d' && BOARD3D_ALL_CMDS[106] === 'hyperboloid3d' && BOARD3D_ALL_CMDS[105] === 'mobius3d', 'D108/D107/D106 末条仍保留、仅追加');
assert(BOARD3D_ENNEPER_OPS.length === 1 && BOARD3D_ENNEPER_OPS[0] === 'enneper3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('enneper3d')), '新命令未并入任何历史冻结前缀');
assert(ENNEPER_R_DEFAULT === 1.2 && ENNEPER_R_MIN === 0.3 && ENNEPER_R_MAX === 2.5, 'R 边界/默认');
assert(ENNEPER_RADIAL_LINES_DEFAULT === 12 && ENNEPER_RADIAL_LINES_MIN === 4 && ENNEPER_RADIAL_LINES_MAX === 48, 'radialLines 边界/默认');
assert(ENNEPER_RING_LINES_DEFAULT === 7 && ENNEPER_RING_LINES_MIN === 3 && ENNEPER_RING_LINES_MAX === 25, 'ringLines 边界/默认');
assert(ENNEPER_RADIAL_STEPS_DEFAULT === 16 && ENNEPER_RADIAL_STEPS_MIN === 4 && ENNEPER_RADIAL_STEPS_MAX === 64, 'radialSteps 边界/默认');
assert(ENNEPER_RING_STEPS_DEFAULT === 36 && ENNEPER_RING_STEPS_MIN === 8 && ENNEPER_RING_STEPS_MAX === 96, 'ringSteps 边界/默认');
assert(ENNEPER_ASYM_LINES_DEFAULT === 5 && ENNEPER_ASYM_LINES_MIN === 2 && ENNEPER_ASYM_LINES_MAX === 15 && ENNEPER_ASYM_SEGS === 8, 'asymLines 边界/默认');
assert(ENNEPER_AREA_CHECK_LO === 128 && ENNEPER_AREA_CHECK_HI === 256, '面积核对步数');
assert(ENNEPER_DIFF_H === 1e-4 && ENNEPER_CHECK_EPS === 1e-6 && ENNEPER_CURV_TOL === 1e-5, '差分步长与容差');
assert(ENNEPER_MODE_DEFAULT === 'both' && ENNEPER_MODES.join('') === 'bothsurfaceasymptotics' && ENNEPER_AXES.join('') === 'xyz', 'mode/axis 枚举');
assert(ENNEPER_COLORS.length === 8 && Object.isFrozen(ENNEPER_MODES) && Object.isFrozen(ENNEPER_AXES) && Object.isFrozen(ENNEPER_COLORS), '配色 8 色、枚举冻结');
assert(ENNEPER_VERTEX_SIZE_DEFAULT === 0.09 && ENNEPER_VERTEX_SIZE_MIN === 0.01 && ENNEPER_VERTEX_SIZE_MAX === 1 && ENNEPER_LABEL_LIFT_DEFAULT === 0.15, '特征点大小/抬升边界与默认');
assert(num('1.2') === 1.2 && num('0.6') === 0.6, 'num 数字字符串解析');

section('二、参数点、Weierstrass 表示与对称性');
{
  for (const u of [-1.1, -0.4, 0, 0.5, 1.0]) {
    for (const v of [-0.8, -0.2, 0, 0.6, 1.1]) {
      const p = enneperPoint(u, v);
      assert(vecApprox(enneperWeierstrass(u, v), p, 1e-12), `Weierstrass 复表示与实参数式一致 (u=${u},v=${v})`);
      assert(approx(enneperQ(u, v), 1 + u * u + v * v, 1e-12), `Q=1+u²+v² (u=${u},v=${v})`);
      assert(vecApprox(enneperPoint(-u, v), [-p[0], p[1], p[2]], 1e-12), `反射对称 P(−u,v)=(−x,y,z) (u=${u},v=${v})`);
      assert(vecApprox(enneperPoint(u, -v), [p[0], -p[1], p[2]], 1e-12), `反射对称 P(u,−v)=(x,−y,z) (u=${u},v=${v})`);
      assert(approx(p[2], u * u - v * v, 1e-12), `z=u²−v² (u=${u},v=${v})`);
    }
  }
  assert(vecApprox(enneperPoint(0, 0), [0, 0, 0], 1e-12), '顶点 O=(0,0,0)');
  assert(vecApprox(enneperPoint(1, 1), [5 / 3, 5 / 3, 0], 1e-12), 'P(1,1)=(5/3,5/3,0)');
  assert(vecApprox(enneperPoint(1, -1), [5 / 3, -5 / 3, 0], 1e-12), 'P(1,−1)=(5/3,−5/3,0)');
}

section('三、解析活动标架与第一/第二基本形式');
{
  const u = 0.4, v = -0.7;
  const fr = enneperFrame(u, v);
  const Q = 1 + u * u + v * v, Q2 = Q * Q;
  assert(vecApprox(fr.Pu, [1 - u * u + v * v, 2 * u * v, 2 * u], 1e-12), 'P_u=(1−u²+v²,2uv,2u)');
  assert(vecApprox(fr.Pv, [2 * u * v, 1 + u * u - v * v, -2 * v], 1e-12), 'P_v=(2uv,1+u²−v²,−2v)');
  assert(approx(fr.E, Q2, 1e-12) && approx(fr.G, Q2, 1e-12) && approx(fr.F, 0, 1e-12), '等温正交网 E=G=Q²、F=0');
  assert(approx(fr.den, Q2 * Q2, 1e-12) && approx(fr.den, fr.E * fr.G - fr.F * fr.F, 1e-12), 'EG−F²=Q⁴');
  assert(approx(fr.areaDensity, Q2, 1e-12) && approx(fr.areaDensity, Math.sqrt(fr.den), 1e-12), '面积密度 Q²=√(EG−F²)');
  assert(vecApprox(fr.N, [-2 * u / Q, 2 * v / Q, (1 - u * u - v * v) / Q], 1e-12), 'N=(−2u,2v,1−ρ²)/Q');
  assert(approx(norm3(fr.N), 1, 1e-12) && approx(dot3(fr.N, fr.Pu), 0, 1e-12) && approx(dot3(fr.N, fr.Pv), 0, 1e-12), '单位法向 N 正交于切平面');
  assert(approx(fr.e, 2, 1e-12) && approx(fr.f, 0, 1e-12) && approx(fr.g, -2, 1e-12), '第二基本形式 e=2、f=0、g=−2');
  assert(approx(fr.H, 0, 1e-12), '平均曲率 H≡0（极小曲面）');
  assert(approx(fr.K, -4 / Q2 ** 2, 1e-12) && fr.K < 0, '高斯曲率 K=−4/Q⁴<0');
  assert(approx(fr.k1, 2 / Q2, 1e-12) && approx(fr.k2, -2 / Q2, 1e-12), '主曲率 k₁=2/Q²、k₂=−2/Q² 等大反号');
  assert(approx(fr.k1 + fr.k2, 0, 1e-12) && approx(fr.k1 * fr.k2, fr.K, 1e-12), 'k₁+k₂=0、k₁k₂=K');
  const fd = enneperCurvatureFD(u, v);
  assert(vecApprox(fd.Puu, [-2 * u, 2 * v, 2], 1e-6), '差分 P_uu=(−2u,2v,2)');
  assert(vecApprox(fd.Puv, [2 * v, 2 * u, 0], 1e-6), '差分 P_uv=(2v,2u,0)');
  assert(vecApprox(fd.Pvv, [2 * u, -2 * v, -2], 1e-6), '差分 P_vv=(2u,−2v,−2)');
  assert(approx(fd.E, fr.E, 1e-6) && approx(fd.F, fr.F, 1e-6) && approx(fd.G, fr.G, 1e-6), '差分等温网与解析一致');
  assert(approx(fd.e, fr.e, 1e-6) && approx(fd.f, fr.f, 1e-6) && approx(fd.g, fr.g, 1e-6), '差分 e/f/g 与解析一致');
  assert(approx(fd.H, 0, 1e-6) && approx(fd.K, fr.K, 1e-6), '差分 H≡0、K=−4/Q⁴ 与解析一致');
}
{
  for (const u of [-1.0, -0.3, 0, 0.6, 1.1]) {
    for (const v of [-0.9, 0, 0.8]) {
      const fr = enneperFrame(u, v), fd = enneperCurvatureFD(u, v), nf = enneperNormalFD(u, v);
      assert(approx(fd.H, 0, 1e-6) && approx(fd.K, fr.K, 1e-6), `差分极小曲率一致 (u=${u},v=${v})`);
      assert(approx(fd.E, fr.Q2, 1e-6) && approx(fd.G, fr.Q2, 1e-6) && approx(fd.F, 0, 1e-6), `差分等温网一致 (u=${u},v=${v})`);
      assert(norm3(sub3(fd.N, fr.N)) < 1e-7, `差分法向与解析一致 (u=${u},v=${v})`);
      assert(norm3(sub3(nf.Nu, fr.Nu)) < 1e-6 && norm3(sub3(nf.Nv, fr.Nv)) < 1e-6, `差分 Weingarten 与解析一致 (u=${u},v=${v})`);
    }
  }
}

section('四、Weingarten 映射、高斯映射共形与渐近方向');
{
  const u = 0.5, v = 0.3;
  const fr = enneperFrame(u, v), nf = enneperNormalFD(u, v), fd = enneperCurvatureFD(u, v);
  assert(vecApprox(fr.Nu, mulVec(fr.Pu, -2 / fr.Q2), 1e-12), 'N_u=−(2/Q²)P_u');
  assert(vecApprox(fr.Nv, mulVec(fr.Pv, 2 / fr.Q2), 1e-12), 'N_v=+(2/Q²)P_v');
  assert(approx(dot3(nf.Nu, nf.Nu), 4 / fr.Q2, 1e-7) && approx(dot3(nf.Nv, nf.Nv), 4 / fr.Q2, 1e-7), '高斯映射共形 |N_u|²=|N_v|²=4/Q²');
  assert(approx(dot3(nf.Nu, nf.Nv), 0, 1e-7), '高斯映射正交 N_u·N_v=0');
  assert(approx(fd.knPlus, 0, 1e-8) && approx(fd.knMinus, 0, 1e-8), '两族渐近方向 (1,±1)/√2 法曲率为 0');
  assert(approx((fd.e + fd.g) / (fd.E + fd.G), 0, 1e-8), 'e+g=0、E=G ⇒ du=±dv 为渐近方向');
}
function mulVec(v, s) { return [v[0] * s, v[1] * s, v[2] * s]; }

section('五、解析面积与总曲率闭式 + 独立 Simpson 核对');
{
  const R = 1.2;
  assert(approx(enneperAnalyticArea(R), 14.1652150804, 1e-8), '默认面积 A(1.2)=π[(1+R²)³−1]/3≈14.1652');
  assert(approx(enneperSimpsonArea(R, 256), enneperAnalyticArea(R), 1e-8), '256² 极坐标 Simpson 面积与解析一致');
  assert(Math.abs(enneperSimpsonArea(R, 128) - enneperAnalyticArea(R)) < 1e-7, '128² 极坐标 Simpson 面积收敛');
  assert(approx(enneperAnalyticArea(1), 7 * Math.PI / 3, 1e-12), 'A(1)=7π/3≈7.3304');
  assert(approx(enneperAnalyticTotalCurvature(R), -7.4162187232, 1e-8), '默认总曲率 −4πR²/(1+R²)≈−7.4162');
  assert(approx(enneperSimpsonTotalCurvature(R, 256), enneperAnalyticTotalCurvature(R), 1e-8), '总曲率 Simpson 与解析一致');
  assert(approx(enneperAnalyticTotalCurvature(10000), -4 * Math.PI, 1e-6), 'R→∞ 总曲率趋于 −4π≈−12.5664');
  assert(enneperSimpsonTotalCurvature(1, 256) < 0 && approx(enneperAnalyticTotalCurvature(1), -2 * Math.PI, 1e-12), 'R=1 总曲率=−2π');
}

section('六、纯几何解 enneperGeometry');
{
  const g = enneperGeometry({});
  assert(g.ok === true, '默认解成功');
  assert(g.R === 1.2 && g.axis === 'z' && g.mode === 'both', '默认参数');
  assert(approx(g.area, 14.1652150804, 1e-8) && approx(g.totalCurv, -7.4162187232, 1e-8), '默认面积≈14.1652、总曲率≈−7.4162');
  assert(approx(g.kOrigin, -4, 1e-12) && approx(g.kOrigin1, 2, 1e-12) && approx(g.kOrigin2, -2, 1e-12), '原点 K=−4、k₁=2、k₂=−2');
  assert(g.kMin < 0 && g.kMax < 0 && g.kMin >= -4 && g.kMax <= -4 / (1 + 0.81 * 1.2 * 1.2) ** 4 + 1e-12, '高斯曲率处处负');
  assert(g.injective === false && enneperGeometry({ R: 0.9 }).injective === true, 'R≤1 无自交标记');
  for (const [key, val] of Object.entries(g.checks)) {
    const limit = key === 'curvErr' || key === 'weingartenErr' || key === 'asymErr' ? ENNEPER_CURV_TOL : ENNEPER_CHECK_EPS;
    assert(val <= limit, `默认守恒 ${key}=${val.toExponential(2)} ≤ ${limit}`);
  }
  for (const cmd of [
    { R: 0.9 }, { R: 2 }, { R: 2.4 },
    { R: '1.5', radialLines: '16', ringLines: '9' },
    { axis: 'x', center: [1, 2, 3] },
    { axis: 'y', center: [-2, 0.5, 4], R: 1.8 },
    { mode: 'surface', asymLines: 9, radialSteps: 24, ringSteps: 48 },
  ]) {
    const gg = enneperGeometry(cmd);
    assert(gg.ok === true, `参数组合成功 ${JSON.stringify(cmd)}`);
    if (gg.ok) {
      for (const [key, val] of Object.entries(gg.checks)) {
        const limit = key === 'curvErr' || key === 'weingartenErr' || key === 'asymErr' ? ENNEPER_CURV_TOL : ENNEPER_CHECK_EPS;
        assert(val <= limit, `守恒 ${key} ≤ ${limit} (${JSON.stringify(cmd)})`);
      }
      assert(gg.kMax < 0, `处处负曲率 (${JSON.stringify(cmd)})`);
    }
  }
  const g1 = enneperGeometry({ axis: 'z', center: [0, 0, 0] });
  const g2 = enneperGeometry({ axis: 'x', center: [5, -3, 2] });
  assert(g1.ok && g2.ok && approx(g1.area, g2.area, 1e-9) && approx(g1.totalCurv, g2.totalCurv, 1e-9)
    && approx(g1.kOrigin, g2.kOrigin, 1e-12), '换轴/平移不变性（几何解量与 axis/center 无关）');
  const badGeo = [
    null, undefined, 42, 'enneper3d', [],
    { R: 0.1 }, { R: 3 }, { R: 'x' }, { R: null }, { R: NaN }, { R: Infinity },
    { axis: 'w' }, { axis: 3 }, { mode: 'invalid' },
    { center: [1, 2] }, { center: ['x', 0, 0] },
    { radialLines: 3 }, { radialLines: 49 }, { radialLines: 4.5 },
    { ringLines: 2 }, { ringLines: 26 }, { ringLines: 7.5 },
    { radialSteps: 3 }, { radialSteps: 65 },
    { ringSteps: 7 }, { ringSteps: 97 },
    { asymLines: 1 }, { asymLines: 16 }, { asymLines: 4.2 },
  ];
  for (const cmd of badGeo) {
    const r = enneperGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string', `几何脏输入原子拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('七、图元解析 resolveEnneper3D');
{
  const cmd = { op: 'enneper3d' };
  const snap = JSON.stringify(cmd);
  const r = resolveEnneper3D(cmd);
  assert(r.ok === true && JSON.stringify(cmd) === snap, 'resolve 成功且不修改 cmd');
  assert(r.items.length === r.meta.itemCount && r.items.length > 0, '返回图元与计数一致');
  assert(r.meta.itemCount === 615 && r.meta.segmentCount === 596, '默认 615 图元=596 线+7 点+12 标签');
  assert(r.items.every((it) => typeof it.id === 'string' && it.id.length <= 64 && it.id.length > 0), '全部 id 为 1~64 字符');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, '图元 id 无重复');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), '仅生成 line/point/label 图元');
  assert(r.items.every((it) => it.pos.length === 3 && it.rot.length === 3 && it.scale.length === 3), '图元含完整位姿');
  assert(r.meta.segmentCount + r.meta.pointCount + r.meta.labelCount === r.meta.itemCount, '图元分类计数自洽');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('H≡0')), '含极小曲面标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('渐近方向')), '含渐近方向读数');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('总曲率')), '含总曲率读数');
  assert(new Set(r.items.filter((it) => it.type === 'line').map((it) => it.color)).size >= 5, '多色区分曲面/两族渐近线/边界/轴/标架');
  for (const mode of ENNEPER_MODES) {
    const rm = resolveEnneper3D({ mode });
    assert(rm.ok === true && rm.items.length > 0, `resolve mode=${mode} 成功`);
    assert(rm.meta.flags.asSurface === (mode !== 'asymptotics'), `mode=${mode} 曲面开关`);
    assert(rm.meta.flags.asAsymptotics === (mode !== 'surface'), `mode=${mode} 渐近线开关`);
    assert(rm.meta.flags.asFrame === (mode === 'both'), `mode=${mode} 标架开关`);
  }
  const custom = resolveEnneper3D({
    id: 'ep', R: 1.5, axis: 'x', center: [1, 2, 3],
    surfaceColor: '#112233', asymUColor: '#abc', asymVColor: '#ff0000',
    edgeColor: '#00ff00', axisColor: '#0000ff', frameColor: '#123456',
    pointColor: '#654321', labelColor: '#abcdef',
    opacity: 0.7, vertexSize: 0.2, labelLift: 0.4, frameScale: 1.2,
    frameU: 0.5, frameV: 0.5, radialLines: 16, ringLines: 9, asymLines: 7,
    asFrame: false, asReadouts: false,
    colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888'],
  });
  assert(custom.ok === true && custom.meta.surfaceColor === '#112233' && custom.meta.asymVColor === '#ff0000', '自定义颜色');
  assert(custom.meta.opacity === 0.7 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 0.4, '自定义样式');
  assert(custom.meta.flags.asFrame === false && custom.meta.flags.asReadouts === false, '显式布尔开关覆盖 mode');
  assert(custom.meta.radialLines === 16 && custom.meta.ringLines === 9 && custom.meta.frameU === 0.5 && custom.meta.frameV === 0.5, '自定义线数与标架基点');
  const state = { objects: [{ id: 'ep' }, { id: 'ep_2' }] };
  const stateSnap = JSON.stringify(state);
  const dup = resolveEnneper3D({ id: 'ep' }, state);
  assert(dup.ok === true && dup.meta.id === 'ep' && dup.items.every((it) => !['ep', 'ep_2'].includes(it.id)), 'state 已有 id 全部避让');
  assert(JSON.stringify(state) === stateSnap, 'resolve 不修改 state');
  const longId = resolveEnneper3D({ id: 'e'.repeat(80) }, { objects: [] });
  assert(longId.ok === false && /id 非法/.test(longId.error || ''), '超长 id 原子拒绝（isId 限 64 字符）');
  const badResolve = [
    { R: 0.1 }, { opacity: 'x' }, { surfaceColor: 'red' }, { id: 'bad id!' },
    { vertexSize: 0 }, { labelLift: 9 }, { frameScale: 9 },
    { frameU: 5 }, { frameV: 5 }, { frameU: 1.1, frameV: 1.1 },
    { asSurface: 'yes' }, { colors: ['#111111'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8] },
  ];
  for (const cmd of badResolve) {
    const r = resolveEnneper3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', `resolve 脏输入拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('八、执行器集成');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'enneper3d', R: 1.2 }], api);
  assert(rs.length === 1 && rs[0].op === 'enneper3d' && rs[0].ok === true, '执行器接受 enneper3d');
  assert(rs[0].count === rs[0].created.length && rs[0].meta.R === 1.2, '执行器返回计数与 meta');
  const rs2 = applyBoard3DCommands([{ op: 'enneper3d', R: 0.01 }], api);
  assert(rs2[0].ok === false && /R 需/.test(rs2[0].error || ''), '执行器对非法 R 原子拒绝');
  const rs3 = applyBoard3DCommands([{ op: 'enneper3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D 分支仍接受基础 3D 命令');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const rs5 = applyBoard3DCommands([{ op: 'enneper3d', id: 'dup' }, { op: 'enneper3d', id: 'dup' }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dup'), '执行器基于最新 state 自动避让已有 id');
}

section('九、协议两侧一致性');
{
  assert(BOARD3D_ENNEPER_PROMPT.includes('enneper3d'), '提示词含命令名');
  assert(BOARD3D_ENNEPER_PROMPT.includes('恩内佩尔') && BOARD3D_ENNEPER_PROMPT.includes('极小曲面'), '提示词含名称');
  assert(BOARD3D_ENNEPER_PROMPT.includes('E=G=Q²') && BOARD3D_ENNEPER_PROMPT.includes('H≡0'), '提示词含等温网与极小曲率口径');
  assert(BOARD3D_ENNEPER_PROMPT.includes('−4/Q⁴<0') && BOARD3D_ENNEPER_PROMPT.includes('2D'), '提示词含曲率与 2D 隔离声明');
  assert(BOARD3D_ENNEPER_PROMPT_OPS.length === 1 && BOARD3D_ENNEPER_PROMPT_OPS[0] === 'enneper3d', '提示词 ops 独立成组');
  assert(isEnneper3DIntent('恩内佩尔曲面') && isEnneper3DIntent('恩内佩尔极小曲面')
    && isEnneper3DIntent('enneper') && isEnneper3DIntent('enneper3d')
    && isEnneper3DIntent('Weierstrass 极小曲面'), '意图词命中');
  assert(!isEnneper3DIntent('画一个圆台') && !isEnneper3DIntent('正螺旋面')
    && !isEnneper3DIntent('悬链面') && !isEnneper3DIntent('马鞍面')
    && !isEnneper3DIntent('单叶双曲面') && !isEnneper3DIntent('极小曲面')
    && !isEnneper3DIntent('2D 抛物线'), '意图词隔离（泛称极小曲面/螺旋面/悬链面/马鞍面/2D 不误切）');
  assert(ENNEPER_INTENT_RE instanceof RegExp, '意图正则导出');
  assert(resolveBoardMode({ detect3d: true }, '画一个 R=1.2 的恩内佩尔极小曲面并标出渐近方向') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, 'enneper H≡0') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '恩内佩尔曲面') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('十、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_ENNEPER_PROMPT') > np.lastIndexOf('BOARD3D_SADDLE_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'enneper3d'"), '命令面板登记 enneper3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'hyperbolicparaboloid3d'"), 'D108 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 116 ops')), '注册表注释随 109 条更新');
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
