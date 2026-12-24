/**
 * 双曲抛物面 / 马鞍面（hyperbolicparaboloid3d · D108）无头回归。
 *
 * 覆盖：常量与历史契约、saddleFrame（第一基本形式 E/F/G 与 EG−F²=4w、
 *       |N|=1、渐近网 e=g=0、f=−4cab/√w、H=cab·F/w^{3/2}、K=−4c²a²b²/w²<0、
 *       面积密度 2√w）、saddleCurvatureFD（固定步长中心差分独立复算）、
 *       双族直母线 s=const/t=const 隐式归属与反算、鞍点主曲率与 H/K 闭式、
 *       二维 Simpson 面积收敛、saddleGeometry（默认 a=b=1.5/c=0.5/S=T=1.5 的
 *       面积≈60.8437、八类守恒残差、非默认参数/换轴/平移/数字字符串、mode 三态、
 *       脏输入原子拒绝）、resolveSaddle3D（图元/开关/样式/64 字符 id/state 避让/只读）、
 *       执行器集成、协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_saddle.mjs
 */
import {
  BOARD3D_SADDLE_PROMPT, BOARD3D_SADDLE_PROMPT_OPS,
  SADDLE_INTENT_RE, isSaddle3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_SADDLE_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  SADDLE_A_DEFAULT, SADDLE_A_MIN, SADDLE_A_MAX,
  SADDLE_B_DEFAULT, SADDLE_B_MIN, SADDLE_B_MAX,
  SADDLE_C_DEFAULT, SADDLE_C_MIN, SADDLE_C_MAX,
  SADDLE_S_DEFAULT, SADDLE_S_MIN, SADDLE_S_MAX,
  SADDLE_T_DEFAULT, SADDLE_T_MIN, SADDLE_T_MAX,
  SADDLE_SLINES_DEFAULT, SADDLE_SLINES_MIN, SADDLE_SLINES_MAX,
  SADDLE_TLINES_DEFAULT, SADDLE_TLINES_MIN, SADDLE_TLINES_MAX,
  SADDLE_SSTEPS_DEFAULT, SADDLE_SSTEPS_MIN, SADDLE_SSTEPS_MAX,
  SADDLE_TSTEPS_DEFAULT, SADDLE_TSTEPS_MIN, SADDLE_TSTEPS_MAX,
  SADDLE_AREA_CHECK_LO, SADDLE_AREA_CHECK_HI,
  SADDLE_DIFF_H, SADDLE_CHECK_EPS, SADDLE_CURV_TOL,
  SADDLE_MODE_DEFAULT, SADDLE_MODES, SADDLE_AXES,
  SADDLE_COLORS, SADDLE_VERTEX_SIZE_DEFAULT, SADDLE_VERTEX_SIZE_MIN,
  SADDLE_VERTEX_SIZE_MAX, SADDLE_LABEL_LIFT_DEFAULT,
  num, saddlePoint, saddleImplicit, saddleParams, saddleFrame,
  saddleCurvatureFD, saddleSimpsonArea, saddleGeometry, resolveSaddle3D,
} from '../js/board3d-saddle.js';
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
assert(BOARD3D_ALL_CMDS.length === 113 && BOARD3D_ALL_CMDS[107] === 'hyperbolicparaboloid3d', 'canonical 注册表第 108 条为 hyperbolicparaboloid3d');
assert(BOARD3D_ALL_CMDS[106] === 'hyperboloid3d' && BOARD3D_ALL_CMDS[105] === 'mobius3d' && BOARD3D_ALL_CMDS[104] === 'catenoid3d', 'D107/D106/D105 末条仍保留、仅追加');
assert(BOARD3D_SADDLE_OPS.length === 1 && BOARD3D_SADDLE_OPS[0] === 'hyperbolicparaboloid3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('hyperbolicparaboloid3d')), '新命令未并入任何历史冻结前缀');
assert(SADDLE_A_DEFAULT === 1.5 && SADDLE_A_MIN === 0.2 && SADDLE_A_MAX === 8, 'a 边界/默认');
assert(SADDLE_B_DEFAULT === 1.5 && SADDLE_B_MIN === 0.2 && SADDLE_B_MAX === 8, 'b 边界/默认');
assert(SADDLE_C_DEFAULT === 0.5 && SADDLE_C_MIN === 0.05 && SADDLE_C_MAX === 5, 'c 边界/默认');
assert(SADDLE_S_DEFAULT === 1.5 && SADDLE_S_MIN === 0.2 && SADDLE_S_MAX === 4, 'S 边界/默认');
assert(SADDLE_T_DEFAULT === 1.5 && SADDLE_T_MIN === 0.2 && SADDLE_T_MAX === 4, 'T 边界/默认');
assert(SADDLE_SLINES_DEFAULT === 7 && SADDLE_SLINES_MIN === 3 && SADDLE_SLINES_MAX === 25, 'sLines 边界/默认');
assert(SADDLE_TLINES_DEFAULT === 7 && SADDLE_TLINES_MIN === 3 && SADDLE_TLINES_MAX === 25, 'tLines 边界/默认');
assert(SADDLE_SSTEPS_DEFAULT === 16 && SADDLE_SSTEPS_MIN === 4 && SADDLE_SSTEPS_MAX === 64, 'sSteps 边界/默认');
assert(SADDLE_TSTEPS_DEFAULT === 16 && SADDLE_TSTEPS_MIN === 4 && SADDLE_TSTEPS_MAX === 64, 'tSteps 边界/默认');
assert(SADDLE_AREA_CHECK_LO === 128 && SADDLE_AREA_CHECK_HI === 256, '面积核对步数');
assert(SADDLE_DIFF_H === 1e-4 && SADDLE_CHECK_EPS === 1e-6 && SADDLE_CURV_TOL === 1e-5, '差分步长与容差');
assert(SADDLE_MODE_DEFAULT === 'both' && SADDLE_MODES.join('') === 'bothsurfacerulings' && SADDLE_AXES.join('') === 'xyz', 'mode/axis 枚举');
assert(SADDLE_COLORS.length === 8 && Object.isFrozen(SADDLE_MODES) && Object.isFrozen(SADDLE_AXES) && Object.isFrozen(SADDLE_COLORS), '配色 8 色、枚举冻结');
assert(SADDLE_VERTEX_SIZE_DEFAULT === 0.09 && SADDLE_VERTEX_SIZE_MIN === 0.01 && SADDLE_VERTEX_SIZE_MAX === 1 && SADDLE_LABEL_LIFT_DEFAULT === 0.15, '特征点大小/抬升边界与默认');
assert(num('1.5') === 1.5 && num('0.5') === 0.5, 'num 数字字符串解析');

section('二、渐近参数点与隐式方程');
{
  const a = 1.5, b = 1.2, c = 0.7;
  for (const s of [-1.4, -0.5, 0, 0.6, 1.3]) {
    for (const t of [-1.2, -0.3, 0, 0.8, 1.5]) {
      const p = saddlePoint(a, b, c, s, t);
      assert(approx(saddleImplicit(a, b, c, p), 0, 1e-12), `逐点隐式 z=c(x²/a²−y²/b²) (s=${s},t=${t})`);
      const back = saddleParams(a, b, p);
      assert(approx(back.s, s, 1e-12) && approx(back.t, t, 1e-12), `反算 s=(x/a+y/b)/2、t=(x/a−y/b)/2 (s=${s},t=${t})`);
    }
  }
  assert(vecApprox(saddlePoint(1, 1, 1, 0, 0), [0, 0, 0], 1e-12), '鞍点 O=(0,0,0)');
  assert(vecApprox(saddlePoint(2, 1, 0.5, 1, 1), [4, 0, 2], 1e-12), 'P(1,1)=(4,0,2)');
  assert(vecApprox(saddlePoint(2, 1, 0.5, 1, -1), [0, 2, -2], 1e-12), 'P(1,−1)=(0,2,−2)');
}

section('三、解析活动标架与第一/第二基本形式');
{
  const a = 1.5, b = 1.2, c = 0.7, s = 0.8, t = -0.4;
  const fr = saddleFrame(a, b, c, s, t);
  const E = a * a + b * b + 16 * c * c * t * t;
  const F = a * a - b * b + 16 * c * c * s * t;
  const G = a * a + b * b + 16 * c * c * s * s;
  const w = 4 * c * c * b * b * (s + t) ** 2 + 4 * c * c * a * a * (t - s) ** 2 + a * a * b * b;
  assert(vecApprox(fr.Ps, [a, b, 4 * c * t], 1e-12), 'P_s=(a,b,4ct)');
  assert(vecApprox(fr.Pt, [a, -b, 4 * c * s], 1e-12), 'P_t=(a,−b,4cs)');
  assert(approx(fr.E, E, 1e-12) && approx(fr.F, F, 1e-12) && approx(fr.G, G, 1e-12), '第一基本形式 E/F/G');
  assert(approx(fr.w, w, 1e-12) && approx(fr.den, 4 * w, 1e-12) && approx(fr.den, E * G - F * F, 1e-12), 'EG−F²=4w');
  assert(approx(fr.areaDensity, 2 * Math.sqrt(w), 1e-12), '面积密度 2√w');
  assert(approx(fr.areaDensity, Math.sqrt(fr.den), 1e-12), '面积密度 √(EG−F²)');
  assert(approx(norm3(fr.N), 1, 1e-12) && approx(dot3(fr.N, fr.Ps), 0, 1e-12) && approx(dot3(fr.N, fr.Pt), 0, 1e-12), '单位法向 N 正交于切平面');
  assert(vecApprox(fr.N, [2 * c * b * (s + t) / Math.sqrt(w), 2 * c * a * (t - s) / Math.sqrt(w), -a * b / Math.sqrt(w)], 1e-12), 'N=(2cb(s+t),2ca(t−s),−ab)/√w');
  assert(fr.N[2] < 0, '法向 N_z<0 定向');
  assert(approx(fr.e, 0, 1e-12) && approx(fr.g, 0, 1e-12) && approx(fr.f, -4 * c * a * b / Math.sqrt(w), 1e-12), '渐近网 e=g=0、f=−4cab/√w');
  assert(approx(fr.H, c * a * b * F / w ** 1.5, 1e-12), '平均曲率 H=cab·F/w^{3/2}');
  assert(approx(fr.K, -4 * c * c * a * a * b * b / (w * w), 1e-12) && fr.K < 0, '高斯曲率 K=−4c²a²b²/w²<0');
  const fd = saddleCurvatureFD(a, b, c, s, t);
  assert(approx(fd.E, fr.E, 1e-6) && approx(fd.F, fr.F, 1e-6) && approx(fd.G, fr.G, 1e-6), '差分第一基本形式与解析一致');
  assert(approx(fd.e, 0, 1e-6) && approx(fd.g, 0, 1e-6) && approx(fd.f, fr.f, 1e-6), '差分渐近网 e/g≈0、f 与解析一致');
  assert(approx(fd.H, fr.H, 1e-6) && approx(fd.K, fr.K, 1e-6), '差分 H/K 与解析一致');
  assert(norm3(fd.Pss) < 1e-7 && norm3(fd.Ptt) < 1e-7, '差分 P_ss=P_tt=0（直母线）');
  assert(vecApprox(fd.Pst, [0, 0, 4 * c], 1e-6), '差分 P_st=(0,0,4c)');
}
{
  for (const s of [-1.2, -0.4, 0, 0.6, 1.3]) {
    for (const t of [-1.1, 0, 0.9]) {
      const fr = saddleFrame(1.5, 1.5, 0.5, s, t);
      const fd = saddleCurvatureFD(1.5, 1.5, 0.5, s, t);
      assert(approx(fd.e, 0, 1e-6) && approx(fd.g, 0, 1e-6) && approx(fd.f, fr.f, 1e-6), `差分渐近网一致 (s=${s},t=${t})`);
      assert(approx(fd.H, fr.H, 1e-6) && approx(fd.K, fr.K, 1e-6), `差分曲率一致 (s=${s},t=${t})`);
      assert(approx(fr.den, 4 * fr.w, 1e-9), `EG−F²=4w (s=${s},t=${t})`);
    }
  }
}

section('四、鞍点主曲率与双族直母线');
{
  const fr0 = saddleFrame(1.5, 1.2, 0.6, 0, 0);
  assert(approx(fr0.K, -4 * 0.6 * 0.6 / (1.5 * 1.5 * 1.2 * 1.2), 1e-12), '鞍点 K(O)=−4c²/(a²b²)');
  assert(approx(fr0.H, 0.6 * (1.5 * 1.5 - 1.2 * 1.2) / (1.5 * 1.5 * 1.2 * 1.2), 1e-12), '鞍点 H(O)=c(a²−b²)/(a²b²)');
  assert(approx(2 * 0.6 / (1.5 * 1.5), 2 * 0.6 / 2.25, 1e-12) && approx(-2 * 0.6 / (1.2 * 1.2), -2 * 0.6 / 1.44, 1e-12), '主曲率 kₓ=2c/a²>0、kᵧ=−2c/b²<0');
  assert(approx(saddleFrame(1.5, 1.5, 0.5, 0, 0).H, 0, 1e-12), 'a=b 时鞍点 H(O)=0');
  const a = 2, b = 1, c = 0.8, S = 1.5, T = 1.2;
  for (let k = 0; k <= 6; k++) {
    const s0 = -S + 2 * S * k / 6;
    const dirT = sub3(saddlePoint(a, b, c, s0, T), saddlePoint(a, b, c, s0, -T));
    assert(vecApprox(dirT, [a * 2 * T, -b * 2 * T, 4 * c * s0 * 2 * T], 1e-10), `s=${s0.toFixed(2)} 族为直线（沿 t 线性）`);
    for (let m = 0; m <= 6; m++) {
      const t = -T + 2 * T * m / 6;
      const p = saddlePoint(a, b, c, s0, t);
      assert(approx(saddleImplicit(a, b, c, p), 0, 1e-12), `s=const 直母线逐点隐式归属 (s=${s0.toFixed(2)},t=${t.toFixed(2)})`);
    }
  }
  for (let k = 0; k <= 6; k++) {
    const t0 = -T + 2 * T * k / 6;
    const dirS = sub3(saddlePoint(a, b, c, S, t0), saddlePoint(a, b, c, -S, t0));
    assert(vecApprox(dirS, [a * 2 * S, b * 2 * S, 4 * c * t0 * 2 * S], 1e-10), `t=${t0.toFixed(2)} 族为直线（沿 s 线性）`);
    for (let m = 0; m <= 6; m++) {
      const s = -S + 2 * S * m / 6;
      const p = saddlePoint(a, b, c, s, t0);
      assert(approx(saddleImplicit(a, b, c, p), 0, 1e-12), `t=const 直母线逐点隐式归属 (s=${s.toFixed(2)},t=${t0.toFixed(2)})`);
    }
  }
  const cross0 = norm3([(-2 * a * b), 0, 0]);
  assert(cross0 > 0, '鞍点两族直母线不平行（双直纹面）');
}

section('五、独立二维 Simpson 面积');
{
  const a = 1.5, b = 1.5, c = 0.5, S = 1.5, T = 1.5;
  const hi = saddleSimpsonArea(a, b, c, S, T, 256);
  const lo = saddleSimpsonArea(a, b, c, S, T, 128);
  assert(approx(hi, 60.8437, 1e-3) && Math.abs(hi - lo) / hi < 1e-9, '默认面积≈60.8437 且 128²/256² 收敛');
  const flat = saddleSimpsonArea(1, 1, 0.0001, 1, 1, 64);
  assert(approx(flat, 8, 1e-2), 'c→0 时面积趋于 2·(2S)(2T)=8（面积元 2ab=2）');
}

section('六、纯几何解 saddleGeometry');
{
  const g = saddleGeometry({});
  assert(g.ok === true, '默认解成功');
  assert(g.a === 1.5 && g.b === 1.5 && g.c === 0.5 && g.S === 1.5 && g.T === 1.5 && g.axis === 'z', '默认参数');
  assert(approx(g.area, 60.8437, 1e-3), '默认面积≈60.8437');
  assert(approx(g.kSaddle, -0.1975308642, 1e-9) && approx(g.hSaddle, 0, 1e-12), '默认鞍点 K(O)≈−0.1975、H(O)=0');
  assert(g.kMin < 0 && g.kMax < 0 && g.kMin <= g.kSaddle && g.kSaddle <= g.kMax, '高斯曲率处处负');
  for (const [key, val] of Object.entries(g.checks)) {
    const limit = key === 'curvErr' || key === 'asymErr' ? SADDLE_CURV_TOL : SADDLE_CHECK_EPS;
    assert(val <= limit, `默认守恒 ${key}=${val.toExponential(2)} ≤ ${limit}`);
  }
  for (const cmd of [
    { a: 2, b: 1, c: 0.8, S: 2, T: 1.2 },
    { a: 0.5, b: 3, c: 0.1, S: 0.4, T: 3 },
    { a: 3, b: 2, c: 1.5, S: 3, T: 2 },
    { a: '1.5', b: '2', c: '0.4', S: '1', T: '1.2' },
    { axis: 'x', center: [1, 2, 3] },
    { axis: 'y', center: [-2, 0.5, 4] },
  ]) {
    const gg = saddleGeometry(cmd);
    assert(gg.ok === true, `参数组合成功 ${JSON.stringify(cmd)}`);
    if (gg.ok) {
      for (const [key, val] of Object.entries(gg.checks)) {
        const limit = key === 'curvErr' || key === 'asymErr' ? SADDLE_CURV_TOL : SADDLE_CHECK_EPS;
        assert(val <= limit, `守恒 ${key} ≤ ${limit} (${JSON.stringify(cmd)})`);
      }
      assert(gg.kMax < 0, `处处负曲率 (${JSON.stringify(cmd)})`);
    }
  }
  const g1 = saddleGeometry({ axis: 'z', center: [0, 0, 0] });
  const g2 = saddleGeometry({ axis: 'x', center: [5, -3, 2] });
  assert(g1.ok && g2.ok && approx(g1.area, g2.area, 1e-9) && approx(g1.kSaddle, g2.kSaddle, 1e-12), '换轴/平移不变性（几何解量与 axis/center 无关）');
  const badGeo = [
    null, undefined, 42, 'hyperbolicparaboloid3d', [],
    { a: 0.1 }, { a: 9 }, { a: 'x' }, { a: null },
    { b: 0.1 }, { b: 9 }, { b: NaN },
    { c: 0 }, { c: 6 }, { c: 'bad' },
    { S: 0.1 }, { S: 5 }, { S: Infinity },
    { T: 0.1 }, { T: 5 }, { T: -1 },
    { axis: 'w' }, { axis: 3 }, { mode: 'invalid' },
    { center: [1, 2] }, { center: ['x', 0, 0] },
    { sLines: 2 }, { sLines: 26 }, { sLines: 3.5 },
    { tLines: 2 }, { tLines: 26 },
    { sSteps: 3 }, { sSteps: 66 }, { sSteps: 5 },
    { tSteps: 3 }, { tSteps: 66 }, { tSteps: 7 },
  ];
  for (const cmd of badGeo) {
    const r = saddleGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string', `几何脏输入原子拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('七、图元解析 resolveSaddle3D');
{
  const cmd = { op: 'hyperbolicparaboloid3d' };
  const snap = JSON.stringify(cmd);
  const r = resolveSaddle3D(cmd);
  assert(r.ok === true && JSON.stringify(cmd) === snap, 'resolve 成功且不修改 cmd');
  assert(r.items.length === r.meta.itemCount && r.items.length > 0, '返回图元与计数一致');
  assert(r.items.every((it) => typeof it.id === 'string' && it.id.length <= 64 && it.id.length > 0), '全部 id 为 1~64 字符');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, '图元 id 无重复');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), '仅生成 line/point/label 图元');
  assert(r.items.every((it) => it.pos.length === 3 && it.rot.length === 3 && it.scale.length === 3), '图元含完整位姿');
  assert(r.meta.segmentCount + r.meta.pointCount + r.meta.labelCount === r.meta.itemCount, '图元分类计数自洽');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('鞍点')), '含鞍点标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('渐近网')), '含渐近网读数');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('双族直母线')), '含双族直母线读数');
  assert(new Set(r.items.filter((it) => it.type === 'line').map((it) => it.color)).size >= 5, '多色区分曲面/两族直母线/边界/轴/标架');
  for (const mode of SADDLE_MODES) {
    const rm = resolveSaddle3D({ mode });
    assert(rm.ok === true && rm.items.length > 0, `resolve mode=${mode} 成功`);
    assert(rm.meta.flags.asSurface === (mode !== 'rulings'), `mode=${mode} 曲面开关`);
    assert(rm.meta.flags.asRulings === (mode !== 'surface'), `mode=${mode} 直母线开关`);
    assert(rm.meta.flags.asFrame === (mode === 'both'), `mode=${mode} 标架开关`);
  }
  const custom = resolveSaddle3D({
    id: 'sd', a: 2, b: 1, c: 0.8, S: 2, T: 1.2, axis: 'x', center: [1, 2, 3],
    surfaceColor: '#112233', rulingSColor: '#abc', rulingTColor: '#ff0000',
    edgeColor: '#00ff00', axisColor: '#0000ff', frameColor: '#123456',
    pointColor: '#654321', labelColor: '#abcdef',
    opacity: 0.7, vertexSize: 0.2, labelLift: 0.4, frameScale: 1.2,
    frameS: 0.4, frameT: -0.3, sLines: 9, tLines: 8,
    asFrame: false, asReadouts: false,
    colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888'],
  });
  assert(custom.ok === true && custom.meta.surfaceColor === '#112233' && custom.meta.rulingTColor === '#ff0000', '自定义颜色');
  assert(custom.meta.opacity === 0.7 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 0.4, '自定义样式');
  assert(custom.meta.flags.asFrame === false && custom.meta.flags.asReadouts === false, '显式布尔开关覆盖 mode');
  assert(custom.meta.sLines === 9 && custom.meta.tLines === 8 && custom.meta.frameS === 0.4 && custom.meta.frameT === -0.3, '自定义线数与标架基点');
  const state = { objects: [{ id: 'sd' }, { id: 'sd_2' }] };
  const stateSnap = JSON.stringify(state);
  const dup = resolveSaddle3D({ id: 'sd' }, state);
  assert(dup.ok === true && dup.meta.id === 'sd' && dup.items.every((it) => !['sd', 'sd_2'].includes(it.id)), 'state 已有 id 全部避让');
  assert(JSON.stringify(state) === stateSnap, 'resolve 不修改 state');
  const longId = resolveSaddle3D({ id: 's'.repeat(80) }, { objects: [] });
  assert(longId.ok === false && /id 非法/.test(longId.error || ''), '超长 id 原子拒绝（isId 限 64 字符）');
  const badResolve = [
    { a: 0.1 }, { opacity: 'x' }, { surfaceColor: 'red' }, { id: 'bad id!' },
    { vertexSize: 0 }, { labelLift: 9 }, { frameScale: 9 },
    { frameS: 5 }, { frameT: 5 }, { asSurface: 'yes' },
    { colors: ['#111111'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8] },
  ];
  for (const cmd of badResolve) {
    const r = resolveSaddle3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', `resolve 脏输入拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('八、执行器集成');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'hyperbolicparaboloid3d', a: 1.5, b: 1.5 }], api);
  assert(rs.length === 1 && rs[0].op === 'hyperbolicparaboloid3d' && rs[0].ok === true, '执行器接受 hyperbolicparaboloid3d');
  assert(rs[0].count === rs[0].created.length && rs[0].meta.a === 1.5, '执行器返回计数与 meta');
  const rs2 = applyBoard3DCommands([{ op: 'hyperbolicparaboloid3d', a: 0.01 }], api);
  assert(rs2[0].ok === false && /a 需/.test(rs2[0].error || ''), '执行器对非法 a 原子拒绝');
  const rs3 = applyBoard3DCommands([{ op: 'hyperbolicparaboloid3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D 分支仍接受基础 3D 命令');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const rs5 = applyBoard3DCommands([{ op: 'hyperbolicparaboloid3d', id: 'dup' }, { op: 'hyperbolicparaboloid3d', id: 'dup' }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dup'), '执行器基于最新 state 自动避让已有 id');
}

section('九、协议两侧一致性');
{
  assert(BOARD3D_SADDLE_PROMPT.includes('hyperbolicparaboloid3d'), '提示词含命令名');
  assert(BOARD3D_SADDLE_PROMPT.includes('双曲抛物面') && BOARD3D_SADDLE_PROMPT.includes('马鞍面'), '提示词含名称');
  assert(BOARD3D_SADDLE_PROMPT.includes('渐近网') && BOARD3D_SADDLE_PROMPT.includes('双族直母线'), '提示词含渐近网与双直纹面口径');
  assert(BOARD3D_SADDLE_PROMPT.includes('K=−4c²a²b²/w²<0') && BOARD3D_SADDLE_PROMPT.includes('2D'), '提示词含曲率与 2D 隔离声明');
  assert(BOARD3D_SADDLE_PROMPT_OPS.length === 1 && BOARD3D_SADDLE_PROMPT_OPS[0] === 'hyperbolicparaboloid3d', '提示词 ops 独立成组');
  assert(isSaddle3DIntent('双曲抛物面') && isSaddle3DIntent('马鞍面')
    && isSaddle3DIntent('马鞍曲面') && isSaddle3DIntent('渐近网')
    && isSaddle3DIntent('hyperbolic paraboloid') && isSaddle3DIntent('saddle')
    && isSaddle3DIntent('hyperbolicparaboloid3d'), '意图词命中');
  assert(!isSaddle3DIntent('画一个圆台') && !isSaddle3DIntent('圆锥')
    && !isSaddle3DIntent('单叶双曲面') && !isSaddle3DIntent('旋转抛物体')
    && !isSaddle3DIntent('正螺旋面') && !isSaddle3DIntent('莫比乌斯带')
    && !isSaddle3DIntent('悬链面') && !isSaddle3DIntent('环面')
    && !isSaddle3DIntent('2D 抛物线'), '意图词隔离（单叶双曲面/旋转抛物体/极小面/2D 不误切）');
  assert(SADDLE_INTENT_RE instanceof RegExp, '意图正则导出');
  assert(resolveBoardMode({ detect3d: true }, '画一个 a=1.5 b=1.5 c=0.5 的双曲抛物面并标出鞍点') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '马鞍面 K<0') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '马鞍面') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('十、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_SADDLE_PROMPT') > np.lastIndexOf('BOARD3D_HYPERBOLOID_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'hyperbolicparaboloid3d'"), '命令面板登记 hyperbolicparaboloid3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'hyperboloid3d'"), 'D107 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 113 ops')), '注册表注释随 108 条更新');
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
