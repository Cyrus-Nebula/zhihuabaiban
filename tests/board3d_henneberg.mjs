/**
 * Henneberg minimal surface (henneberg3d · D145) headless regression.
 * Run: node tests/board3d_henneberg.mjs
 */
import {
  HENNEBERG_INTENT_RE, isHenneberg3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_HENNEBERG_PROMPT, BOARD3D_HENNEBERG_PROMPT_OPS,
  BOARD3D_KUSNER_PROMPT, BOARD3D_DARBOUX_PROMPT, BOARD3D_PENTACHORON_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_HENNEBERG_OPS, BOARD3D_KUSNER_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  HENNEBERG_U_DEFAULT, HENNEBERG_U_MIN, HENNEBERG_U_MAX,
  HENNEBERG_USTEPS_DEFAULT, HENNEBERG_USTEPS_MIN, HENNEBERG_USTEPS_MAX,
  HENNEBERG_VSTEPS_DEFAULT, HENNEBERG_VSTEPS_MIN, HENNEBERG_VSTEPS_MAX,
  HENNEBERG_SCALE_DEFAULT, HENNEBERG_SCALE_MIN, HENNEBERG_SCALE_MAX,
  HENNEBERG_MODE_DEFAULT, HENNEBERG_MODES, HENNEBERG_AXES,
  HENNEBERG_POINT_SIZE_DEFAULT, HENNEBERG_POINT_SIZE_MIN, HENNEBERG_POINT_SIZE_MAX,
  HENNEBERG_FRAME_SCALE_DEFAULT, HENNEBERG_FRAME_SCALE_MIN, HENNEBERG_FRAME_SCALE_MAX,
  HENNEBERG_LABEL_LIFT_DEFAULT, HENNEBERG_TOL, HENNEBERG_FD_TOL, HENNEBERG_COLORS,
  add3, sub3, mul3, dot3, norm3, cross3, normalize3, r4Vec,
  hennebergX, hennebergPhi, hennebergPhiPrime, hennebergNullError,
  hennebergFirstForm, hennebergFirstFormFD, hennebergGaussianCurvature,
  hennebergCurvatureForm, hennebergGaussMap, hennebergTotalCurvature,
  hennebergNonorientableCurvature, hennebergLineParam, hennebergLinePlus,
  hennebergLineMinus, hennebergNeilePlus, hennebergNeileMinus,
  hennebergAxisSegment, hennebergSymmetryError, hennebergCurvatureFD,
  hennebergAnalyticCheck, hennebergFrame, hennebergOrient,
  hennebergGeometry, resolveHenneberg3D,
} from '../js/board3d-henneberg.js';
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
const relErr = (x, b) => Math.abs(x - b) / Math.max(1e-12, Math.abs(b));
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (let i = 0; i < arr.length && j < subArr.length; i++) if (arr[i] === subArr[j]) j++;
  return j === subArr.length;
};
const TAU = 2 * Math.PI;

/* ---------------- A. 常量与历史契约 ---------------- */
section('A. constants and historical registry contract');
assert(approx(HENNEBERG_U_DEFAULT, 1.1) && approx(HENNEBERG_U_MIN, 0.4) && approx(HENNEBERG_U_MAX, 1.8), 'uMax bounds');
assert(HENNEBERG_USTEPS_DEFAULT === 20 && HENNEBERG_USTEPS_MIN === 8 && HENNEBERG_USTEPS_MAX === 40, 'uSteps bounds');
assert(HENNEBERG_VSTEPS_DEFAULT === 40 && HENNEBERG_VSTEPS_MIN === 16 && HENNEBERG_VSTEPS_MAX === 96, 'vSteps bounds');
assert(approx(HENNEBERG_SCALE_DEFAULT, 0.45) && approx(HENNEBERG_SCALE_MIN, 0.1) && approx(HENNEBERG_SCALE_MAX, 2), 'scale bounds');
assert(HENNEBERG_MODE_DEFAULT === 'full' && HENNEBERG_MODES.length === 4 && HENNEBERG_AXES.length === 3, 'mode and axes');
assert(approx(HENNEBERG_POINT_SIZE_DEFAULT, 0.06) && approx(HENNEBERG_FRAME_SCALE_DEFAULT, 0.25) && approx(HENNEBERG_LABEL_LIFT_DEFAULT, 0.12), 'style defaults');
assert(HENNEBERG_TOL === 1e-9 && HENNEBERG_FD_TOL === 1e-4 && HENNEBERG_COLORS.length === 9, 'tolerance and palette');
assert(BOARD3D_HENNEBERG_OPS.length === 1 && BOARD3D_HENNEBERG_OPS[0] === 'henneberg3d' && Object.isFrozen(BOARD3D_HENNEBERG_OPS), 'ops frozen');
assert(BOARD3D_KUSNER_OPS.length === 1 && Object.isFrozen(BOARD3D_KUSNER_OPS), 'D144 ops intact');
assert(BOARD3D_OPS && BOARD3D_ALL_OPS && BOARD3D_FULL_OPS && BOARD3D_ALL_CMDS.includes('henneberg3d'), 'registry includes new op');
assert(Object.isFrozen(BOARD3D_ALL_CMDS) && BOARD3D_ALL_CMDS.length === 145 && BOARD3D_ALL_CMDS[144] === 'henneberg3d', 'registry 145 ops');
assert(BOARD3D_ALL_CMDS[143] === 'kusner3d' && BOARD3D_ALL_CMDS[142] === 'darbouxcyclide3d' && BOARD3D_ALL_CMDS[141] === 'pentachoron3d', 'history tail intact');
assert(new Set(BOARD3D_ALL_CMDS).size === 145 && COMPLETE_PREFIXES.length === 46, 'no duplicates, prefix snapshots intact');

/* ---------------- B. Weierstrass 零导与解析共形性 ---------------- */
section('B. Weierstrass null derivative, Phi/X agreement and conformality');
for (let i = 0; i <= 24; i++) {
  const u = -1.6 + 3.2 * i / 24;
  for (let j = 0; j < 32; j++) {
    const v = TAU * j / 32;
    const zeta = [u, v];
    const phi = hennebergPhi(zeta);
    const X = hennebergX(u, v);
    assert(Math.abs(phi[0][0] - X[0]) < 1e-12 && Math.abs(phi[1][0] - X[1]) < 1e-12 && Math.abs(phi[2][0] - X[2]) < 1e-12,
      `Phi/X agreement at (${u.toFixed(2)},${v.toFixed(2)})`);
    assert(hennebergNullError(u, v) < 1e-12, `null derivative at (${u.toFixed(2)},${v.toFixed(2)})`);
    assert(hennebergSymmetryError(u, v) < 1e-12, `symmetry at (${u.toFixed(2)},${v.toFixed(2)})`);
    if (Math.abs(u) < 0.05 && Math.abs(Math.sin(2 * v)) < 0.08) continue;
    const an = hennebergFirstForm(u, v);
    const fd = hennebergFirstFormFD(u, v);
    const expectedE = 16 * Math.cosh(u) ** 2 * (Math.sinh(2 * u) ** 2 + Math.sin(2 * v) ** 2);
    assert(approx(an.E, expectedE, 1e-10) && an.F === 0 && an.G === an.E, `analytic E=G,F=0 at (${u.toFixed(2)},${v.toFixed(2)})`);
    assert(Math.max(relErr(fd.E, an.E), Math.abs(fd.F) / an.E, relErr(fd.G, an.E)) < HENNEBERG_FD_TOL,
      `finite-difference metric at (${u.toFixed(2)},${v.toFixed(2)})`);
    assert(Math.abs(fd.F) / an.E < 1e-7, `conformal orthogonality at (${u.toFixed(2)},${v.toFixed(2)})`);
    const cur = hennebergCurvatureFD(u, v);
    const K = hennebergGaussianCurvature(u, v);
    assert(Math.abs(cur.H) < HENNEBERG_FD_TOL, `H=0 at (${u.toFixed(2)},${v.toFixed(2)})`);
    assert(relErr(cur.K, K) < HENNEBERG_FD_TOL, `K closed form at (${u.toFixed(2)},${v.toFixed(2)})`);
    assert(relErr(cur.K * cur.dA, hennebergCurvatureForm(u)) < HENNEBERG_FD_TOL, `K dA=-sech^2 u at (${u.toFixed(2)},${v.toFixed(2)})`);
    assert(K <= 0 && hennebergCurvatureForm(u) < 0, `negative curvature at (${u.toFixed(2)},${v.toFixed(2)})`);
    const g = hennebergGaussMap(u, v);
    assert(approx(g[0] * g[0] + g[1] * g[1], Math.exp(-2 * u), 1e-12), `Gauss map norm at (${u.toFixed(2)},${v.toFixed(2)})`);
    assert(relErr(-4 * Math.exp(-2 * u) / (1 + Math.exp(-2 * u)) ** 2, hennebergCurvatureForm(u)) < 1e-12,
      `Gauss map pullback at (${u.toFixed(2)},${v.toFixed(2)})`);
    const chk = hennebergAnalyticCheck(u, v);
    assert(chk.metricErr < HENNEBERG_FD_TOL && chk.KErr < HENNEBERG_FD_TOL && chk.curvatureFormErr < HENNEBERG_FD_TOL,
      `analytic check aggregate at (${u.toFixed(2)},${v.toFixed(2)})`);
  }
}

/* ---------------- C. 全曲率闭式与积分核对 ---------------- */
section('C. total curvature closed form and numerical integration');
for (let k = 0; k < 40; k++) {
  const U = 0.2 + 2.3 * k / 39;
  assert(approx(hennebergTotalCurvature(U), -4 * Math.PI * Math.tanh(U), 1e-12), `double-cover curvature U=${U.toFixed(3)}`);
  assert(approx(hennebergNonorientableCurvature(U), hennebergTotalCurvature(U) / 2, 1e-12), `quotient curvature U=${U.toFixed(3)}`);
  // 中点积分独立核对 ∫_{−U}^{U}∫_{0}^{2π} −sech²u dv du = −4π tanh U
  const n = 1000;
  const du = 2 * U / n;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const u = -U + (i + 0.5) * du;
    sum += hennebergCurvatureForm(u) * du * TAU;
  }
  assert(relErr(sum, hennebergTotalCurvature(U)) < 1e-6, `midpoint integral U=${U.toFixed(3)}`);
}
assert(approx(hennebergTotalCurvature(20), -4 * Math.PI, 1e-7), 'double cover limit -4pi');
assert(approx(hennebergNonorientableCurvature(20), -2 * Math.PI, 1e-7), 'nonorientable quotient limit -2pi');

/* ---------------- D. 正交直母线 / Neile 测地线 / 不可定向性 ---------------- */
section('D. orthogonal rulings, Neile geodesics and nonorientability');
for (let k = 0; k <= 60; k++) {
  const u = -1.7 + 3.4 * k / 60;
  const S = Math.sinh(u);
  const t = Math.sqrt(2) * S + (Math.sqrt(2) / 3) * Math.sinh(3 * u);
  assert(approx(hennebergLineParam(u), t, 1e-12), `line param u=${u.toFixed(3)}`);
  assert(approx(hennebergLineParam(u), Math.sqrt(2) * (2 * S + (4 / 3) * S ** 3), 1e-12), `line param cubic u=${u.toFixed(3)}`);
  const p1 = hennebergX(u, Math.PI / 4), p2 = hennebergX(u, 3 * Math.PI / 4);
  const l1 = hennebergLinePlus(u), l2 = hennebergLineMinus(u);
  assert(norm3(sub3(p1, l1)) < 1e-11 && norm3(sub3(p2, l2)) < 1e-11, `straight ruling membership u=${u.toFixed(3)}`);
  assert(approx(p1[1], p1[0], 1e-11) && approx(p1[2], 0, 1e-11), `ruling y=x,z=0 u=${u.toFixed(3)}`);
  assert(approx(p2[1], -p2[0], 1e-11) && approx(p2[2], 0, 1e-11), `ruling y=-x,z=0 u=${u.toFixed(3)}`);
  const q1 = hennebergNeilePlus(u), q2 = hennebergNeileMinus(u);
  assert(norm3(sub3(hennebergX(u, 0), q1)) < 1e-12, `Neile plus membership u=${u.toFixed(3)}`);
  assert(norm3(sub3(hennebergX(u, Math.PI / 2), q2)) < 1e-12, `Neile minus membership u=${u.toFixed(3)}`);
  assert(Math.abs(9 * q1[0] ** 2 - (q1[2] - 2) ** 3) < 1e-9, `9x^2=(z-2)^3 u=${u.toFixed(3)}`);
  assert(Math.abs(9 * q2[1] ** 2 + (q2[2] + 2) ** 3) < 1e-9, `9y^2=-(z+2)^3 u=${u.toFixed(3)}`);
  assert(approx(q1[1], 0, 1e-12) && approx(q2[0], 0, 1e-12), `Neile plane u=${u.toFixed(3)}`);
}
const dir1 = normalize3(hennebergLinePlus(0.4));
const dir2 = normalize3(hennebergLineMinus(0.4));
assert(Math.abs(dot3(dir1, dir2)) < 1e-12, 'two rulings orthogonal');
for (let j = 0; j < 36; j++) {
  const v = TAU * j / 36;
  const q = hennebergAxisSegment(v);
  assert(approx(q[0], 0, 1e-12) && approx(q[1], 0, 1e-12) && approx(q[2], hennebergX(0, v)[2], 1e-12), `u=0 z-axis segment v=${j}`);
  assert(Math.abs(q[2]) <= 2 + 1e-12, `z-axis segment bound v=${j}`);
  assert(norm3(sub3(hennebergX(-0.7, v), [-hennebergX(0.7, v)[0], -hennebergX(0.7, v)[1], hennebergX(0.7, v)[2]])) < 1e-12,
    `central reflection X(-u,v)=(-x,-y,z) v=${j}`);
  assert(norm3(sub3(hennebergX(-0.7, v), hennebergX(0.7, v + Math.PI))) < 1e-12,
    `nonorientable quotient X(-u,v)=X(u,v+pi) v=${j}`);
}

/* ---------------- E. 参数网格、脏输入原子拒绝与图元生成 ---------------- */
section('E. parameter grid, dirty-input atomic rejection and item generation');
for (const uMax of [0.4, 0.6, 0.9, 1.1, 1.4, 1.8]) {
  for (const scale of [0.1, 0.45, 1, 2]) {
    const g = hennebergGeometry({ uMax, scale });
    assert(g.ok && g.samples >= 200 && g.maxErr < HENNEBERG_TOL && g.maxMetricErr < HENNEBERG_FD_TOL, `geometry (${uMax},${scale})`);
    const r = resolveHenneberg3D({ uMax, scale, uSteps: 8, vSteps: 16 });
    assert(r.ok && r.items.length > 100 && r.items.length === r.meta.itemCount, `resolve (${uMax},${scale})`);
  }
}
const dirty = [
  null, [], 'x', 42,
  { uMax: 0 }, { uMax: -1 }, { uMax: 1.9 }, { uMax: NaN }, { uMax: Infinity }, { uMax: 'abc' },
  { uSteps: 7 }, { uSteps: 41 }, { uSteps: 1.5 }, { uSteps: 'x' },
  { vSteps: 15 }, { vSteps: 97 }, { vSteps: 2.5 }, { vSteps: null },
  { scale: 0 }, { scale: 0.05 }, { scale: 2.1 }, { scale: NaN },
  { mode: 'bad' }, { mode: 3 }, { axis: 'w' }, { axis: null },
  { center: [1, 2] }, { center: [1, 2, 'x'] }, { center: '000' },
  { opacity: 'x' }, { opacity: NaN },
  { pointSize: 0 }, { pointSize: 1.1 }, { frameScale: 0.01 }, { frameScale: 3 }, { labelLift: -1 }, { labelLift: 6 },
  { id: '' }, { id: 'a b' }, { id: 'x'.repeat(65) }, { id: 123 },
  { colors: [] }, { colors: ['#fff'] }, { colors: Array(9).fill(1) },
  { surfaceColor: 'red' }, { meridianColor: 123 }, { rulingColor: '' }, { geodesicColor: '#gggggg' },
  { axisColor: null }, { frameColor: 'rgb(0,0,0)' }, { pointColor: {} }, { labelColor: '#12345' },
  { asMeridians: 1 }, { asRulings: 'yes' }, { asGeodesics: 0 }, { asAxisSegment: null },
  { asAxis: 'true' }, { asFrame: 1 }, { asPoints: 'yes' }, { asLabels: 0 }, { asReadouts: 1 },
];
for (let i = 0; i < dirty.length; i++) {
  const cmd = dirty[i];
  const g = hennebergGeometry(cmd);
  const r = resolveHenneberg3D(cmd);
  assert(!r.ok && typeof r.error === 'string', `atomic reject #${i}`);
  assert(g.ok || r.error === g.error, `geometry-first error #${i}`);
}
{
  const r = resolveHenneberg3D({});
  assert(r.ok && r.items.length > 1000 && r.items.length === r.meta.itemCount, 'default full surface item count');
  assert(r.meta.uMax === 1.1 && r.meta.mode === 'full' && r.meta.axis === 'z', 'default meta');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), 'item types whitelist');
  assert(r.items.every((it) => /^#[0-9a-fA-F]{3,6}$/.test(it.color)), 'item colors valid');
  assert(r.items.every((it) => it.pos.length === 3 && it.rot.length === 3 && it.scale.length === 3), 'item transform shape');
  assert(r.items.every((it) => Number.isFinite(it.p.x1 || 0) && Number.isFinite(it.pos[0])), 'finite coordinates');
  for (const mode of HENNEBERG_MODES) {
    const rr = resolveHenneberg3D({ mode, uSteps: 8, vSteps: 16 });
    assert(rr.ok && rr.items.length > 10 && rr.meta.mode === mode, `mode ${mode} generates items`);
  }
  for (const axis of HENNEBERG_AXES) {
    const rr = resolveHenneberg3D({ axis, uSteps: 8, vSteps: 16 });
    assert(rr.ok && rr.meta.axis === axis && rr.items[0].p.x1 !== undefined, `axis ${axis}`);
  }
  const customColors = HENNEBERG_COLORS.map((_, i) => ['#123456', '#abcdef', '#333', '#444444', '#555555', '#666', '#777777', '#888', '#999999'][i]);
  const rc = resolveHenneberg3D({ colors: customColors, surfaceColor: '#ff0000', rulingColor: '#00ff00', opacity: 0.4, pointSize: 0.08, frameScale: 0.3, labelLift: 0.2, uSteps: 8, vSteps: 16 });
  assert(rc.ok && rc.items.some((it) => it.color === '#ff0000') && rc.items.some((it) => it.color === '#00ff00') && rc.items.some((it) => approx(it.opacity, 0.4)), 'custom colors and opacity');
  const state = { objects: Array.from({ length: 1900 }, (_, i) => ({ id: `henneberg3d_mu_${i}` })) };
  const r2 = resolveHenneberg3D({ uSteps: 8, vSteps: 16 }, state);
  assert(r2.ok && new Set(r2.items.map((it) => it.id)).size === r2.items.length, 'id conflict avoidance');
  assert(r2.items.every((it) => !state.objects.some((o) => o.id === it.id)), 'no collision with existing state');
  assert(r2.items.every((it) => it.id.length <= 64), 'id length <= 64');
  const W = hennebergOrient('x', [1, 2, 3], [1, 2, 3], 0.5);
  assert(W.join(',') === '2,3.5,3.5', 'orient x/center/scale');
}

/* ---------------- F. 执行器端到端与失败报告 ---------------- */
section('F. executor end-to-end and failure reporting');
{
  let counter = 0;
  const created = [];
  const api = {
    getState: () => ({ objects: created.slice() }),
    add: (item) => { created.push(item); return ++counter; },
  };
  const res = applyBoard3DCommands([{ op: 'henneberg3d', uSteps: 8, vSteps: 16 }], api);
  assert(res.length === 1 && res[0].ok && res[0].count > 0 && res[0].created.length === res[0].count, 'executor dispatch ok');
  assert(res[0].meta && res[0].meta.uMax === 1.1 && res[0].meta.maxNullErr < HENNEBERG_TOL, 'executor meta');
  const bad = applyBoard3DCommands([{ op: 'henneberg3d', uMax: 99 }], api);
  assert(bad.length === 1 && !bad[0].ok && typeof bad[0].error === 'string', 'executor rejects bad uMax');
  const apiFail = { getState: () => ({ objects: [] }), add: () => false };
  const fail = applyBoard3DCommands([{ op: 'henneberg3d', uSteps: 8, vSteps: 16 }], apiFail);
  assert(fail.length === 1 && !fail[0].ok && Array.isArray(fail[0].failed) && fail[0].failed.length > 0, 'executor reports add failure');
}

/* ---------------- G. 协议意图隔离与协作静态断言 ---------------- */
section('G. protocol intent isolation and collaboration static assertions');
assert(HENNEBERG_INTENT_RE.test('画 Henneberg 极小曲面') && isHenneberg3DIntent('画海嫩贝格曲面'), 'intent positive');
assert(isHenneberg3DIntent('henneberg3d uMax=1.2') && isHenneberg3DIntent('不可定向极小曲面'), 'intent op / descriptor positive');
assert(!isHenneberg3DIntent('画一个圆') && !isHenneberg3DIntent('三次函数 x^3-3x 的图象'), 'intent negative 2D');
assert(!isHenneberg3DIntent('画 Enneper 极小曲面') && !isHenneberg3DIntent('画 Kusner 极小曲面'), 'intent excludes other minimal surfaces');
assert(resolveBoardMode({ detect3d: true }, '画 Henneberg 极小曲面') === '3d', 'backend routes Henneberg to 3D');
assert(resolveBoardMode({ detect3d: true }, '画 Kusner 极小曲面') === '3d', 'backend still routes D144 to 3D');
assert(resolveBoardMode({ detect3d: true }, '画 Darboux 圆纹曲面') === '3d', 'backend still routes D143 to 3D');
assert(resolveBoardMode({ detect3d: true }, '画正五胞体') === '3d', 'backend still routes D142 to 3D');
assert(resolveBoardMode({ detect3d: true }, '画一个圆') === '2d', 'backend still routes 2D');
assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_KUSNER_PROMPT.includes('kusner3d') && BOARD3D_PENTACHORON_PROMPT.includes('pentachoron3d') && isBoard3DIntent('画一个正方体'), 'history prompts intact');
assert(BOARD3D_HENNEBERG_PROMPT.includes('henneberg3d') && BOARD3D_HENNEBERG_PROMPT.includes('−sech²u')
  && BOARD3D_HENNEBERG_PROMPT_OPS.length === 1 && BOARD3D_HENNEBERG_PROMPT_OPS[0] === 'henneberg3d', 'new prompt ops standalone');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_HENNEBERG_PROMPT') > np.lastIndexOf('BOARD3D_KUSNER_PROMPT_OPS'), 'new section appended after D144');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isKusner3DIntent'), '2D main prompt and D144 intact');
}
{
  const h = readHead('ai/board-backend.js').split('\n');
  const n = read('ai/board-backend.js').split('\n');
  assert(n.length === h.length, 'backend line count unchanged (inline additions only)');
  const inlineOnly = h.every((line, i) => {
    const now = n[i];
    let j = 0;
    for (let k = 0; k < now.length && j < line.length; k++) if (now[k] === line[j]) j++;
    return j === line.length;
  });
  assert(inlineOnly, 'backend history lines only get inline additions');
  assert(n.some((l) => l.includes('isHenneberg3DIntent') && l.includes('BOARD3D_HENNEBERG_PROMPT')), 'backend guards henneberg3d prompt');
  assert(n.some((l) => l.includes('isKusner3DIntent') && l.includes('BOARD3D_KUSNER_PROMPT')), 'backend guards kusner3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'henneberg3d'"), 'command palette registers henneberg3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'kusner3d'") && n.join('\n').includes("n:'darbouxcyclide3d'"), 'D143/D144 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 145 ops')), 'registry comment updated to 145 ops');
  assert(n.some((l) => l.includes("case 'henneberg3d'")), 'executor dispatches henneberg3d');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'henneberg3d'"), 'AI readout column registers henneberg3d');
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
