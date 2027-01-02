/**
 * Kusner dihedrally symmetric minimal surfaces and inverted Morin / Boy Willmore surfaces
 * (kusner3d · D144) headless regression.
 * Run: node tests/board3d_kusner.mjs
 */
import {
  KUSNER_INTENT_RE, isKusner3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_KUSNER_PROMPT, BOARD3D_KUSNER_PROMPT_OPS,
  BOARD3D_DARBOUX_PROMPT, BOARD3D_PENTACHORON_PROMPT, BOARD3D_HOPF_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_KUSNER_OPS, BOARD3D_DARBOUX_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  KUSNER_P_DEFAULT, KUSNER_P_MIN, KUSNER_P_MAX,
  KUSNER_LAT_DEFAULT, KUSNER_LAT_MIN, KUSNER_LAT_MAX,
  KUSNER_LON_DEFAULT, KUSNER_LON_MIN, KUSNER_LON_MAX,
  KUSNER_HOLE_DEFAULT, KUSNER_HOLE_MIN, KUSNER_HOLE_MAX,
  KUSNER_CUT_DEFAULT, KUSNER_CUT_MIN, KUSNER_CUT_MAX,
  KUSNER_SCALE_DEFAULT, KUSNER_SCALE_MIN, KUSNER_SCALE_MAX,
  KUSNER_MODE_DEFAULT, KUSNER_MODES, KUSNER_AXES,
  KUSNER_POINT_SIZE_DEFAULT, KUSNER_POINT_SIZE_MIN, KUSNER_POINT_SIZE_MAX,
  KUSNER_FRAME_SCALE_DEFAULT, KUSNER_FRAME_SCALE_MIN, KUSNER_FRAME_SCALE_MAX,
  KUSNER_LABEL_LIFT_DEFAULT, KUSNER_TOL, KUSNER_COLORS, KUSNER_INVERSION_CENTER,
  cAdd, cSub, cMul, cDiv, cScale, cPow, cAbs, cDotVec,
  add3, sub3, mul3, dot3, norm3, cross3, r4Vec,
  kusnerR, kusnerPoleRadius, kusnerDenominator, kusnerDenominatorDeriv,
  kusnerDenominatorSecond, kusnerV, kusnerVDeriv, kusnerPhi, kusnerPhiPrime,
  kusnerSphericalZ, kusnerPoles, kusnerChordal, kusnerResidue, kusnerLaurentConstant,
  kusnerEndNormal, kusnerResidueNullError, kusnerSpinyError,
  kusnerNullError, kusnerConformalError, kusnerFrame,
  kusnerRotateZ, kusnerReflectY, kusnerAntipodalZ, kusnerInvert,
  kusnerWillmore, kusnerRP2Willmore, kusnerTotalCurvature, kusnerOrient,
  kusnerGeometry, resolveKusner3D,
} from '../js/board3d-kusner.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const readHead = (p) => execFileSync('git', ['show', `HEAD:${p}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { passed++; } else { failed++; console.log('  x ' + msg); }
}
function section(t) { console.log('\n' + t); }
const approx = (x, b, eps = 1e-9) => Math.abs(x - b) <= eps;
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (let i = 0; i < arr.length && j < subArr.length; i++) if (arr[i] === subArr[j]) j++;
  return j === subArr.length;
};
const TAU = 2 * Math.PI;

/* ---------------- A. 常量与历史契约 ---------------- */
section('A. constants and historical registry contract');
assert(KUSNER_P_DEFAULT === 4 && KUSNER_P_MIN === 2 && KUSNER_P_MAX === 6, 'p bounds');
assert(KUSNER_LAT_DEFAULT === 24 && KUSNER_LAT_MIN === 12 && KUSNER_LAT_MAX === 48, 'latSteps bounds');
assert(KUSNER_LON_DEFAULT === 36 && KUSNER_LON_MIN === 16 && KUSNER_LON_MAX === 72, 'lonSteps bounds');
assert(approx(KUSNER_HOLE_DEFAULT, 0.12) && approx(KUSNER_HOLE_MIN, 0.03) && approx(KUSNER_HOLE_MAX, 0.25), 'hole bounds');
assert(approx(KUSNER_CUT_DEFAULT, 2.5) && approx(KUSNER_CUT_MIN, 0.5) && approx(KUSNER_CUT_MAX, 10), 'cut bounds');
assert(approx(KUSNER_SCALE_DEFAULT, 1) && approx(KUSNER_SCALE_MIN, 0.2) && approx(KUSNER_SCALE_MAX, 4), 'scale bounds');
assert(KUSNER_MODE_DEFAULT === 'inverted' && KUSNER_MODES.length === 4 && KUSNER_AXES.length === 3, 'mode and axes');
assert(approx(KUSNER_POINT_SIZE_DEFAULT, 0.06) && approx(KUSNER_FRAME_SCALE_DEFAULT, 0.25) && approx(KUSNER_LABEL_LIFT_DEFAULT, 0.12), 'style defaults');
assert(KUSNER_TOL === 1e-9 && KUSNER_COLORS.length === 9 && KUSNER_INVERSION_CENTER[2] === 1, 'tolerance, palette, inversion center');
assert(BOARD3D_KUSNER_OPS.length === 1 && BOARD3D_KUSNER_OPS[0] === 'kusner3d' && Object.isFrozen(BOARD3D_KUSNER_OPS), 'ops frozen');
assert(BOARD3D_DARBOUX_OPS.length === 1 && Object.isFrozen(BOARD3D_DARBOUX_OPS), 'D143 ops intact');
assert(BOARD3D_OPS && BOARD3D_ALL_OPS && BOARD3D_FULL_OPS && BOARD3D_ALL_CMDS.includes('kusner3d'), 'registry includes new op');
assert(Object.isFrozen(BOARD3D_ALL_CMDS) && BOARD3D_ALL_CMDS.length === 145 && BOARD3D_ALL_CMDS[143] === 'kusner3d', 'registry 144 ops');
assert(BOARD3D_ALL_CMDS[142] === 'darbouxcyclide3d' && BOARD3D_ALL_CMDS[141] === 'pentachoron3d' && BOARD3D_ALL_CMDS[140] === 'hopffibration3d', 'history tail intact');
assert(new Set(BOARD3D_ALL_CMDS).size === 145 && COMPLETE_PREFIXES.length === 46, 'no duplicates, prefix snapshots intact');

/* ---------------- B. Weierstrass 解析核心 ---------------- */
section('B. Weierstrass analytic core: null derivative, conformality, holomorphy');
for (const p of [2, 3, 4, 5, 6]) {
  const r = kusnerR(p);
  assert(approx(r, 2 * Math.sqrt(2 * p - 1) / (p - 1)), `p=${p} r_p closed form`);
  assert(approx(kusnerWillmore(p), 8 * Math.PI * p) && approx(kusnerTotalCurvature(p), -4 * Math.PI * (2 * p - 1)), `p=${p} Willmore and total curvature`);
  if (p % 2 === 1) assert(approx(kusnerRP2Willmore(p), 4 * Math.PI * p), `p=${p} RP2 Willmore`);
  for (let i = 0; i < 12; i++) {
    const th = Math.PI * (i + 0.5) / 12;
    for (let j = 0; j < 16; j++) {
      const ph = TAU * j / 16;
      const z = kusnerSphericalZ(th, ph);
      const poles = kusnerPoles(p);
      if (poles.some((z0) => kusnerChordal(z, z0) < 0.08)) continue;
      assert(kusnerNullError(p, z) < 1e-12, `p=${p} null derivative at (${i},${j})`);
      assert(kusnerConformalError(p, z) < 1e-12, `p=${p} conformal at (${i},${j})`);
      // 解析导数与中心差分交叉核对
      const h = 1e-5;
      const XRe = kusnerPhi(p, cAdd(z, [h, 0]));
      const XRm = kusnerPhi(p, cSub(z, [h, 0]));
      const XIm = kusnerPhi(p, cAdd(z, [0, h]));
      const XIm2 = kusnerPhi(p, cSub(z, [0, h]));
      // Φ' = ∂uX − i·∂vX（X=ReΦ 的 Cauchy–Riemann 关系）
      const fd = [0, 1, 2].map((k) => [(XRe[k] - XRm[k]) / (2 * h), -(XIm[k] - XIm2[k]) / (2 * h)]);
      const ana = kusnerPhiPrime(p, z);
      for (let k = 0; k < 3; k++) assert(cAbs(cSub(fd[k], ana[k])) < 1e-6, `p=${p} analytic deriv vs FD at (${i},${j}) comp ${k}`);
      // 全纯性（Cauchy–Riemann）：Φ'=(∂uX, −∂vX) ⇔ ∂vX=−ImΦ'、∂uX=ReΦ'
      for (let k = 0; k < 3; k++) {
        assert(Math.abs((XIm[k] - XIm2[k]) / (2 * h) + ana[k][1]) < 1e-6, `p=${p} Cauchy-Riemann imag at (${i},${j}) comp ${k}`);
        assert(Math.abs((XRe[k] - XRm[k]) / (2 * h) - ana[k][0]) < 1e-6, `p=${p} Cauchy-Riemann real at (${i},${j}) comp ${k}`);
      }
      // 共形正交标架
      const fr = kusnerFrame(p, z);
      assert(approx(dot3(fr.du, fr.dv), 0, 1e-11) && approx(norm3(fr.du), 1, 1e-11) && approx(norm3(fr.n), 1, 1e-11), `p=${p} orthonormal frame at (${i},${j})`);
      assert(fr.lambda > 0, `p=${p} conformal factor positive at (${i},${j})`);
      // 离散拉普拉斯（极小性 H≡0 独立核对）
      const X0 = kusnerPhi(p, z);
      const lap = [0, 1, 2].map((k) =>
        kusnerPhi(p, cAdd(z, [h, 0]))[k] + kusnerPhi(p, cSub(z, [h, 0]))[k]
        + kusnerPhi(p, cAdd(z, [0, h]))[k] + kusnerPhi(p, cSub(z, [0, h]))[k] - 4 * X0[k]);
      assert(norm3(lap) / (h * h * (1 + norm3(X0))) < 1e-4, `p=${p} discrete Laplacian (minimal) at (${i},${j})`);
    }
  }
}

/* ---------------- C. 极点、平面端、对称与反演 ---------------- */
section('C. poles, planar ends, spiny planes, dihedral symmetry, inversion');
for (const p of [2, 3, 4, 5, 6]) {
  const rho = kusnerPoleRadius(p);
  const poles = kusnerPoles(p);
  assert(poles.length === 2 * p && approx(rho * (1 / rho), 1), `p=${p} 2p poles with rho*(1/rho)=1`);
  assert(kusnerDenominator(p, [0, 0])[0] === -1 && cAbs(kusnerDenominator(p, [1e6, 0])) > 1e10, `p=${p} regular at 0,infty`);
  const poleNormals = [];
  for (let k = 0; k < poles.length; k++) {
    const z0 = poles[k];
    assert(cAbs(kusnerDenominator(p, z0)) < 1e-11, `p=${p} pole ${k} is root of D`);
    assert(approx(cAbs(z0), k % 2 === 0 ? rho : 1 / rho), `p=${p} pole ${k} radius`);
    assert(kusnerResidueNullError(p, z0) < 1e-12, `p=${p} pole ${k} residue null c.c=0`);
    assert(kusnerSpinyError(p, z0) < 1e-12, `p=${p} pole ${k} end plane through origin`);
    const n = kusnerEndNormal(p, z0);
    assert(approx(norm3(n), 1, 1e-12), `p=${p} pole ${k} unit normal`);
    poleNormals.push(n);
  }
  assert(poleNormals.every((n) => Math.abs(n[2]) > 0.01), `p=${p} end planes non-vertical`);
  // 二面体对称与奇偶特例
  for (let i = 0; i < 6; i++) {
    const z = kusnerSphericalZ(Math.PI * (i + 0.5) / 6, 0.37 + i * 0.21);
    const X = kusnerPhi(p, z);
    const denom = 1 + norm3(X);
    const rot = TAU / p;
    const zRot = [z[0] * Math.cos(rot) - z[1] * Math.sin(rot), z[0] * Math.sin(rot) + z[1] * Math.cos(rot)];
    assert(norm3(sub3(kusnerPhi(p, zRot), kusnerRotateZ(X, -rot))) / denom < 1e-11, `p=${p} D_p rotation at ${i}`);
    assert(norm3(sub3(kusnerPhi(p, [z[0], -z[1]]), kusnerReflectY(X))) / denom < 1e-11, `p=${p} R_y(pi) reflection at ${i}`);
    if (p % 2 === 1) {
      assert(norm3(sub3(kusnerPhi(p, kusnerAntipodalZ(z)), X)) / denom < 1e-11, `p=${p} RP2 antipodal invariance at ${i}`);
    } else {
      assert(norm3(sub3(kusnerPhi(p, [-z[0], -z[1]]), kusnerRotateZ(X, Math.PI))) / denom < 1e-11, `p=${p} even-p central symmetry at ${i}`);
    }
    const inv = kusnerInvert(X);
    assert(inv && norm3(sub3(inv, kusnerInvert(kusnerPhi(p, z)))) < 1e-12, `p=${p} inversion well-defined at ${i}`);
  }
  // 反演中心 T=(0,0,1) 安全距
  let minDist = Infinity;
  for (let i = 0; i < 40; i++) {
    for (let j = 0; j < 60; j++) {
      const z = kusnerSphericalZ(Math.PI * (i + 0.5) / 40, TAU * j / 60);
      if (poles.some((z0) => kusnerChordal(z, z0) < 0.04)) continue;
      minDist = Math.min(minDist, norm3(sub3(kusnerPhi(p, z), KUSNER_INVERSION_CENTER)));
    }
  }
  assert(minDist > 0.5, `p=${p} inversion center distance > 0.5 (${minDist.toFixed(4)})`);
  assert(approx(kusnerWillmore(p) / (4 * Math.PI), 2 * p), `p=${p} Willmore quantization 8*pi*p`);
}

/* ---------------- D. 高斯映射面积积分与 Willmore 能量独立核对 ---------------- */
section('D. independent Gauss-map total curvature integral -> Willmore energy');
function gaussNormal(p, z) {
  const d = kusnerPhiPrime(p, z);
  const du = d.map((w) => w[0]);
  const dv = d.map((w) => -w[1]);
  return mul3(cross3(du, dv), 1 / (norm3(du) * norm3(dv)));
}
for (const p of [2, 3, 4, 5, 6]) {
  const Nth = 36, Nph = 72, h = 1e-4;
  let total = 0;
  for (let i = 0; i < Nth; i++) {
    const th = Math.PI * (i + 0.5) / Nth;
    for (let j = 0; j < Nph; j++) {
      const ph = TAU * j / Nph;
      const dth = sub3(
        gaussNormal(p, kusnerSphericalZ(th + h, ph)),
        gaussNormal(p, kusnerSphericalZ(th - h, ph)));
      const dph = sub3(
        gaussNormal(p, kusnerSphericalZ(th, ph + h)),
        gaussNormal(p, kusnerSphericalZ(th, ph - h)));
      total += norm3(cross3(dth, dph)) / (4 * h * h) * (Math.PI / Nth) * (TAU / Nph);
    }
  }
  const want = 4 * Math.PI * (2 * p - 1);
  assert(Math.abs(total - want) / want < 0.02, `p=${p} Gauss-map total curvature ${total.toFixed(3)} vs ${want.toFixed(3)}`);
  assert(Math.abs((total + 4 * Math.PI) - kusnerWillmore(p)) / kusnerWillmore(p) < 0.02, `p=${p} Willmore 8*pi*p cross-check`);
}

/* ---------------- E. 参数网格与脏输入原子拒绝 ---------------- */
section('E. parameter grid and atomic dirty-input rejection');
{
  let gridCount = 0;
  for (const p of [2, 3, 4, 5, 6]) {
    for (const mode of KUSNER_MODES) {
      for (const hole of [0.05, 0.12, 0.22]) {
        const g = kusnerGeometry({ p, mode, hole, latSteps: 12, lonSteps: 16 });
        assert(g.ok && g.maxErr < KUSNER_TOL, `grid p=${p} mode=${mode} hole=${hole}`);
        gridCount++;
      }
    }
  }
  assert(gridCount === 60, '60 parameter-grid combinations validated');
}
{
  const bad = [
    { p: 1 }, { p: 7 }, { p: 2.5 }, { p: '3.5' }, { p: null }, { p: NaN }, { p: Infinity },
    { latSteps: 11 }, { latSteps: 49 }, { latSteps: 24.5 }, { latSteps: 'x' },
    { lonSteps: 15 }, { lonSteps: 73 }, { lonSteps: 36.2 }, { lonSteps: null },
    { hole: 0.02 }, { hole: 0.26 }, { hole: 'x' }, { hole: NaN },
    { cut: 0.49 }, { cut: 10.1 }, { cut: null }, { cut: 'x' },
    { scale: 0.19 }, { scale: 4.1 }, { scale: NaN },
    { mode: 'unknown' }, { mode: 1 }, { mode: null },
    { axis: 'w' }, { axis: 3 }, { axis: null },
    { center: [1, 2] }, { center: [1, 'x', 3] }, { center: '0,0,0' },
    { opacity: 'x' }, { pointSize: 0.005 }, { pointSize: 2 },
    { frameScale: 0.01 }, { frameScale: 3 }, { labelLift: -1 }, { labelLift: 6 },
    { asMinimal: 'yes' }, { asInverted: 1 }, { asEnds: 'true' }, { asAxis: 0 },
    { id: '' }, { id: 'a b' }, { id: 123 }, { id: 'x'.repeat(65) },
    { colors: [] }, { colors: ['#fff'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
    { invertedColor: 'red' }, { sphereColor: 123 }, { labelColor: '#gggggg' },
    null, undefined, [], 42, 'kusner3d',
  ];
  for (const c of bad) {
    const r = resolveKusner3D(c, { objects: [] });
    assert(!r.ok && typeof r.error === 'string' && r.error.length > 0, `atomic reject ${JSON.stringify(c)}`);
  }
  assert(bad.length >= 60, '>=60 dirty input cases');
}

/* ---------------- F. 图元生成与样式 ---------------- */
section('F. item generation, modes, axes, colors, id conflict avoidance');
{
  const r = resolveKusner3D({});
  assert(r.ok && r.items.length > 1000 && r.items.length === r.meta.itemCount, 'default inverted Willmore surface item count');
  assert(r.meta.p === 4 && r.meta.ends === 8 && approx(r.meta.willmore, 32 * Math.PI), 'default meta p=4 8 ends 32pi');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), 'item types whitelist');
  assert(r.items.every((it) => /^#[0-9a-fA-F]{3,6}$/.test(it.color)), 'item colors valid');
  assert(r.items.every((it) => it.pos.length === 3 && it.rot.length === 3 && it.scale.length === 3), 'item transform shape');
  for (const mode of KUSNER_MODES) {
    const rr = resolveKusner3D({ mode, latSteps: 12, lonSteps: 16 });
    assert(rr.ok && rr.items.length > 30 && rr.meta.mode === mode, `mode ${mode} generates items`);
  }
  for (const axis of KUSNER_AXES) {
    const rr = resolveKusner3D({ axis, latSteps: 12, lonSteps: 16 });
    assert(rr.ok && rr.meta.axis === axis, `axis ${axis}`);
  }
  const customColors = KUSNER_COLORS.map((_, i) => ['#123456', '#abcdef', '#333', '#444444', '#555555', '#666', '#777777', '#888', '#999999'][i]);
  const rc = resolveKusner3D({ colors: customColors, invertedColor: '#ff0000', minimalColor: '#00ff00', opacity: 0.4, pointSize: 0.08, frameScale: 0.3, labelLift: 0.2, latSteps: 12, lonSteps: 16 });
  assert(rc.ok && rc.items.some((it) => it.color === '#ff0000') && approx(rc.items[0].opacity, 0.4), 'custom colors and opacity');
  const state = { objects: Array.from({ length: 1800 }, (_, i) => ({ id: `kusner3d_vp_${i}` })) };
  const r2 = resolveKusner3D({ latSteps: 12, lonSteps: 16 }, state);
  assert(r2.ok && new Set(r2.items.map((it) => it.id)).size === r2.items.length, 'id conflict avoidance');
  assert(r2.items.every((it) => !state.objects.some((o) => o.id === it.id)), 'no collision with existing state');
}

/* ---------------- G. 执行器端到端与失败报告 ---------------- */
section('G. executor end-to-end and failure reporting');
{
  let counter = 0;
  const created = [];
  const api = {
    getState: () => ({ objects: created.slice() }),
    add: (item) => { created.push(item); return ++counter; },
  };
  const res = applyBoard3DCommands([{ op: 'kusner3d', latSteps: 12, lonSteps: 16 }], api);
  assert(res.length === 1 && res[0].ok && res[0].count > 0 && res[0].created.length === res[0].count, 'executor dispatch ok');
  assert(res[0].meta && res[0].meta.p === 4 && res[0].meta.ends === 8, 'executor meta');
  const bad = applyBoard3DCommands([{ op: 'kusner3d', p: 99 }], api);
  assert(bad.length === 1 && !bad[0].ok && typeof bad[0].error === 'string', 'executor rejects bad p');
  const apiFail = { getState: () => ({ objects: [] }), add: () => false };
  const fail = applyBoard3DCommands([{ op: 'kusner3d', latSteps: 12, lonSteps: 16 }], apiFail);
  assert(fail.length === 1 && !fail[0].ok && Array.isArray(fail[0].failed) && fail[0].failed.length > 0, 'executor reports add failure');
}

/* ---------------- H. 协议意图隔离与协作静态断言 ---------------- */
section('H. protocol intent isolation and collaboration static assertions');
assert(KUSNER_INTENT_RE.test('画一个 Kusner 极小曲面') && isKusner3DIntent('画 Morin 曲面'), 'intent positive');
assert(isKusner3DIntent('kusner3d p=2') && isKusner3DIntent('画一个球面翻转半程模型'), 'intent op / Morin positive');
assert(!isKusner3DIntent('画一个圆') && !isKusner3DIntent('三次函数 x^3-3x 的图象'), 'intent negative 2D');
assert(!isKusner3DIntent('画正五胞体 5-cell') && !isKusner3DIntent('画 Darboux 圆纹曲面'), 'intent excludes other 3D commands');
assert(!isKusner3DIntent('画 Boy 曲面 boysurface3d'), 'intent excludes boy3d');
assert(resolveBoardMode({ detect3d: true }, '画 Kusner 极小曲面') === '3d', 'backend routes Kusner to 3D');
assert(resolveBoardMode({ detect3d: true }, '画 Morin 曲面') === '3d', 'backend routes Morin to 3D');
assert(resolveBoardMode({ detect3d: true }, '画 Darboux 圆纹曲面') === '3d', 'backend still routes D143 to 3D');
assert(resolveBoardMode({ detect3d: true }, '画正五胞体') === '3d', 'backend still routes D142 to 3D');
assert(resolveBoardMode({ detect3d: true }, '画一个圆') === '2d', 'backend still routes 2D');
assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_HOPF_PROMPT.includes('hopffibration3d') && BOARD3D_PENTACHORON_PROMPT.includes('pentachoron3d') && isBoard3DIntent('画一个正方体'), 'history prompts intact');
assert(BOARD3D_KUSNER_PROMPT.includes('kusner3d') && BOARD3D_KUSNER_PROMPT.includes('8πp')
  && BOARD3D_KUSNER_PROMPT_OPS.length === 1 && BOARD3D_KUSNER_PROMPT_OPS[0] === 'kusner3d', 'new prompt ops standalone');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_KUSNER_PROMPT') > np.lastIndexOf('BOARD3D_DARBOUX_PROMPT_OPS'), 'new section appended after D143');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isDarboux3DIntent'), '2D main prompt and D143 intact');
}
{
  const h = readHead('ai/board-backend.js').split('\n');
  const n = read('ai/board-backend.js').split('\n');
  assert(n.length === h.length, 'backend line count unchanged (inline additions only)');
  const inlineOnly = h.every((line, i) => {
    const now = n[i];
    if (line === now) return true;
    let j = 0;
    for (let k = 0; k < now.length && j < line.length; k++) if (now[k] === line[j]) j++;
    return j === line.length;
  });
  assert(inlineOnly, 'backend history lines only get inline additions');
  assert(n.some((l) => l.includes('isKusner3DIntent') && l.includes('BOARD3D_KUSNER_PROMPT')), 'backend guards kusner3d prompt');
  assert(n.some((l) => l.includes('isDarboux3DIntent') && l.includes('BOARD3D_DARBOUX_PROMPT')), 'backend guards darbouxcyclide3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'kusner3d'"), 'command palette registers kusner3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'darbouxcyclide3d'") && n.join('\n').includes("n:'pentachoron3d'"), 'D142/D143 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 145 ops')), 'registry comment updated to 144 ops');
  assert(n.some((l) => l.includes("case 'kusner3d'")), 'executor dispatches kusner3d');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'kusner3d'"), 'AI readout column registers kusner3d');
}
{
  const ed = read('js/editor.js');
  const cfg = read('js/config.js');
  const wb = read('js/workbench.js');
  assert(ed.includes('@dajiaoai/algeo-sdk') || ed.includes('algeo'), 'editor.js legacy SDK reference intact');
  assert(ed.includes('CFG.appId'), 'editor.js appId intact');
  assert(cfg.includes('appId'), 'config.js appId intact');
  assert(wb.includes('editor.html') || wb.includes('appId'), 'workbench.js legacy route intact');
}

console.log(`\nDONE: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
