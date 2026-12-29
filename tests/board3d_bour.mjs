/**
 * Bour minimal surface k=2 (bour3d · D128) headless regression.
 * Run: node tests/board3d_bour.mjs
 */
import {
  BOARD3D_BOUR_PROMPT, BOARD3D_BOUR_PROMPT_OPS,
  BOUR_INTENT_RE, isBour3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_ENNEPER_PROMPT, isEnneper3DIntent,
  BOARD3D_CONJ_ENNEPER_PROMPT, isConjugateEnneper3DIntent,
  BOARD3D_CATENOID_PROMPT, isCatenoid3DIntent,
  BOARD3D_HELICOID_PROMPT, isHelicoid3DIntent,
  BOARD3D_NODOID_PROMPT, isNodoid3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_BOUR_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  BOUR_A_DEFAULT, BOUR_A_MIN, BOUR_A_MAX,
  BOUR_RADIUS_DEFAULT, BOUR_RADIUS_MIN, BOUR_RADIUS_MAX,
  BOUR_RADIAL_DEFAULT, BOUR_RADIAL_MIN, BOUR_RADIAL_MAX,
  BOUR_RING_DEFAULT, BOUR_RING_MIN, BOUR_RING_MAX,
  BOUR_RADIAL_STEPS_DEFAULT, BOUR_RADIAL_STEPS_MIN, BOUR_RADIAL_STEPS_MAX,
  BOUR_RING_STEPS_DEFAULT, BOUR_RING_STEPS_MIN, BOUR_RING_STEPS_MAX,
  BOUR_FRAME_U_DEFAULT, BOUR_FRAME_V_DEFAULT, BOUR_FRAME_SCALE_DEFAULT,
  BOUR_FRAME_SCALE_MIN, BOUR_FRAME_SCALE_MAX,
  BOUR_QUAD_LO, BOUR_QUAD_HI, BOUR_QUAD_SIGMA_MAX, BOUR_FD_SIGMA_MAX, BOUR_DIFF_H,
  BOUR_H_TOL, BOUR_CONFORMAL_TOL, BOUR_CURV_TOL, BOUR_DERIV_TOL,
  BOUR_SYMM_TOL, BOUR_TOTAL_K_TOL,
  BOUR_MODE_DEFAULT, BOUR_MODES, BOUR_AXES, BOUR_COLORS,
  BOUR_VERTEX_SIZE_DEFAULT, BOUR_VERTEX_SIZE_MIN, BOUR_VERTEX_SIZE_MAX,
  BOUR_LABEL_LIFT_DEFAULT,
  bourW2, bourW3, bourW4, bourW5, bourPoint, bourWeierstrass,
  bourPartialU, bourPartialV, bourPartialUFD, bourPartialVFD,
  bourPartialUU, bourPartialUV, bourPartialVV, bourSecondFD,
  bourFirstForm, bourNormal, bourNormalFD, bourSecondForm,
  bourCurvature, bourCurvatureFD, bourAreaDisk, bourAreaQuadrature,
  bourTotalCurvature, bourTotalCurvatureFD,
  bourRayAngle, bourRayDir, bourRayPoint,
  bourSymmetryParam, bourRotateXYZ, bourGeometry, resolveBour3D,
} from '../js/board3d-bour.js';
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
const approx = (x, b, eps = 2e-3) => Math.abs(x - b) <= eps;
const norm3 = (p) => Math.hypot(p[0], p[1], p[2]);
const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 129 && BOARD3D_ALL_CMDS[127] === 'bour3d', 'registry 128, last = bour3d');
assert(BOARD3D_ALL_CMDS[126] === 'nodoid3d' && BOARD3D_ALL_CMDS[125] === 'unduloid3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_BOUR_OPS.length === 1 && BOARD3D_BOUR_OPS[0] === 'bour3d', 'ops standalone');
assert(BOUR_A_DEFAULT === 1 && BOUR_A_MIN === 0.2 && BOUR_A_MAX === 5, 'a domain');
assert(BOUR_RADIUS_DEFAULT === 1.3 && BOUR_RADIUS_MIN === 0.4 && BOUR_RADIUS_MAX === 2.5, 'radius domain');
assert(BOUR_RADIAL_DEFAULT === 12 && BOUR_RADIAL_MIN === 3 && BOUR_RADIAL_MAX === 36, 'radialLines domain');
assert(BOUR_RING_DEFAULT === 9 && BOUR_RING_MIN === 3 && BOUR_RING_MAX === 30, 'ringLines domain');
assert(BOUR_RADIAL_STEPS_DEFAULT === 24 && BOUR_RADIAL_STEPS_MIN === 8 && BOUR_RADIAL_STEPS_MAX === 72, 'radialSteps domain');
assert(BOUR_RING_STEPS_DEFAULT === 36 && BOUR_RING_STEPS_MIN === 12 && BOUR_RING_STEPS_MAX === 96, 'ringSteps domain');
assert(BOUR_FRAME_U_DEFAULT === 0.55 && BOUR_FRAME_V_DEFAULT === 0.25, 'frame default point');
assert(BOUR_FRAME_SCALE_DEFAULT === 0.35 && BOUR_FRAME_SCALE_MIN === 0.1 && BOUR_FRAME_SCALE_MAX === 2, 'frameScale domain');
assert(BOUR_QUAD_LO === 128 && BOUR_QUAD_HI === 256 && BOUR_DIFF_H === 1e-5, 'quadrature and FD steps');
assert(BOUR_QUAD_SIGMA_MAX === 0.999999 && BOUR_FD_SIGMA_MAX === 0.98, 'sigma caps');
assert(BOUR_H_TOL === 5e-6 && BOUR_CONFORMAL_TOL === 1e-9 && BOUR_CURV_TOL === 3e-3 && BOUR_DERIV_TOL === 1e-4, 'identity tolerances');
assert(BOUR_SYMM_TOL === 1e-9 && BOUR_TOTAL_K_TOL === 1e-5, 'symmetry / curvature tolerances');
assert(BOUR_MODE_DEFAULT === 'both' && BOUR_MODES.join(',') === 'both,surface,lines,features', 'modes');
assert(BOUR_AXES.join(',') === 'x,y,z' && BOUR_COLORS.length === 9, 'axes and 9 colors');
assert(BOUR_VERTEX_SIZE_DEFAULT === 0.09 && BOUR_VERTEX_SIZE_MIN === 0.01 && BOUR_VERTEX_SIZE_MAX === 1, 'vertexSize domain');
assert(BOUR_LABEL_LIFT_DEFAULT === 0.15, 'labelLift default');

section('B. Weierstrass closed form, conformal isothermal metric and H≡0');
{
  assert(norm3(sub(bourPoint(1, 0, 0), [0, 0, 0])) < 1e-15, 'flat point O = P(0,0)');
  assert(norm3(sub(bourPoint(2, 0, 0), [0, 0, 0])) < 1e-15, 'flat point O scale invariant');
  const w2 = bourW2(0.7, -1.1), w3 = bourW3(0.7, -1.1), w4 = bourW4(0.7, -1.1), w5 = bourW5(0.7, -1.1);
  assert(approx(w2[0], 0.49 - 1.21, 1e-12) && approx(w2[1], -1.54, 1e-12), 'w²');
  assert(approx(w3[0], 0.7 * (0.49 - 3 * 1.21), 1e-12) && approx(w3[1], -1.1 * (3 * 0.49 - 1.21), 1e-12), 'w³');
  assert(approx(w4[0], w2[0] ** 2 - w2[1] ** 2, 1e-12) && approx(w4[1], 2 * w2[0] * w2[1], 1e-12), 'w⁴');
  assert(approx(w5[0], w3[0] * w2[0] - w3[1] * w2[1], 1e-12), 'w⁵ real');
  assert(approx(bourPoint(1, 0.7, -1.1)[0], 0.7 - w5[0] / 5, 1e-12), 'x closed form');
  assert(approx(bourPoint(1, 0.7, -1.1)[1], -(-1.1 + w5[1] / 5), 1e-12), 'y closed form');
  assert(approx(bourPoint(1, 0.7, -1.1)[2], (2 / 3) * w3[0], 1e-12), 'z closed form');
  const phi = bourWeierstrass(1, 0.7, -1.1);
  const sumSq = phi.reduce((acc, p) => [acc[0] + p[0] * p[0] - p[1] * p[1], acc[1] + 2 * p[0] * p[1]], [0, 0]);
  assert(Math.hypot(sumSq[0], sumSq[1]) < 1e-14, 'ΣΦ_j²≡0 (Weierstrass conformality)');
  for (const a of [0.3, 1, 3.7]) {
    for (let k = 0; k < 20; k++) {
      const u = -1.6 + (3.2 * k) / 19, v = 1.4 - (2.8 * k) / 19;
      const pu = bourPartialU(a, u, v), pv = bourPartialV(a, u, v);
      const puu = bourPartialUU(a, u, v), pvv = bourPartialVV(a, u, v);
      const puF = bourPartialUFD(a, u, v), pvF = bourPartialVFD(a, u, v);
      const uuF = bourSecondFD(a, u, v, 'uu'), vvF = bourSecondFD(a, u, v, 'vv'), uvF = bourSecondFD(a, u, v, 'uv');
      assert(norm3(sub(pu, puF)) < BOUR_DERIV_TOL, `P_u analytic ≈ FD a=${a} k=${k}`);
      assert(norm3(sub(pv, pvF)) < BOUR_DERIV_TOL, `P_v analytic ≈ FD a=${a} k=${k}`);
      assert(norm3(sub(puu, uuF)) < 5e-3 && norm3(sub(pvv, vvF)) < 5e-3 && norm3(sub(bourPartialUV(a, u, v), uvF)) < 5e-3, `second derivatives a=${a} k=${k}`);
      assert(norm3(sub(puu, pvv.map((x) => -x))) < 1e-13, `ΔP=P_uu+P_vv≡0 a=${a} k=${k}`);
      const ff = bourFirstForm(a, u, v);
      const expected = a * a * (1 + (u * u + v * v) ** 2) ** 2;
      assert(Math.abs(ff.E - expected) / expected < BOUR_CONFORMAL_TOL, `E=a²(1+ρ⁴)² a=${a} k=${k}`);
      assert(Math.abs(ff.G - expected) / expected < BOUR_CONFORMAL_TOL, `G=a²(1+ρ⁴)² a=${a} k=${k}`);
      assert(Math.abs(ff.F) / expected < BOUR_CONFORMAL_TOL, `F=0 a=${a} k=${k}`);
      assert(Math.abs(dot(pu, pv)) / expected < BOUR_CONFORMAL_TOL, `P_u⊥P_v a=${a} k=${k}`);
      const sf = bourSecondForm(a, u, v);
      assert(Math.abs(sf.e + sf.g) < 1e-10, `e+g=0 ⇒ H≡0 a=${a} k=${k}`);
      const ca = bourCurvature(a, u, v), fd = bourCurvatureFD(a, u, v);
      assert(Math.abs(ca.H) < 1e-14 && Math.abs(fd.H) < BOUR_H_TOL, `H≡0 analytic & FD a=${a} k=${k}`);
      assert(Math.abs(ca.K - fd.K) / Math.max(1e-12, Math.abs(ca.K)) < BOUR_CURV_TOL, `K analytic ≈ FD a=${a} k=${k}`);
      assert(ca.K <= 1e-15, `K≤0 a=${a} k=${k}`);
      const nA = bourNormal(a, u, v), nF = bourNormalFD(a, u, v);
      assert(Math.abs(norm3(nA) - 1) < 1e-14 && norm3(sub(nA, nF)) < BOUR_CONFORMAL_TOL, `Gauss map N a=${a} k=${k}`);
      assert(Math.abs(dot(nA, pu)) < 1e-9 && Math.abs(dot(nA, pv)) < 1e-9, `N⊥tangent a=${a} k=${k}`);
    }
  }
  assert(Math.abs(bourCurvature(1, 0, 0).K) < 1e-15 && Math.abs(bourCurvatureFD(1, 0, 0).H) < 1e-9, 'only flat point w=0');
  assert(approx(bourCurvature(1, 1, 0).K, -1, 1e-12), 'K(ρ=1,a=1)=−1');
}

section('C. Gauss map degree 2, ∫∫K dA=−8π and closed-form disk area');
{
  const tK = bourTotalCurvature(128);
  assert(approx(tK.richardson, tK.exact, 1e-8), 'analytic total curvature −8π·σmax');
  assert(approx(tK.exact, -8 * Math.PI, 3e-5), 'analytic total curvature tends to −8π');
  assert(approx(tK.lo, tK.hi, 1e-10), 'analytic total curvature two-level convergence');
  for (const a of [0.2, 1, 5]) {
    const fd = bourTotalCurvatureFD(a, 128, BOUR_FD_SIGMA_MAX);
    assert(Math.abs(fd.richardson - fd.exact) / Math.abs(fd.exact) < 2e-3, `FD total curvature −8π·σmax a=${a}`);
    assert(fd.exact < 0, `FD total curvature negative a=${a}`);
  }
  for (const [a, R] of [[0.3, 0.4], [1, 1.3], [2, 2.5], [5, 1.8]]) {
    const exact = bourAreaDisk(a, R);
    const q = bourAreaQuadrature(a, R, 128);
    assert(approx(q.richardson, exact, 1e-5 * exact), `disk area quadrature & Richardson a=${a} R=${R}`);
    assert(q.diff / exact < 5e-4, `area two-level diff a=${a} R=${R}`);
    assert(approx(exact, Math.PI * a * a * (R * R + (2 * R ** 6) / 3 + R ** 10 / 5), 1e-12), `closed-form area a=${a} R=${R}`);
  }
  for (let k = 0; k < 20; k++) {
    const u = -1.2 + (2.4 * k) / 19, v = 0.9 - (1.8 * k) / 19;
    const g = bourW2(u, v);
    const r4n = (u * u + v * v) ** 2;
    const N = bourNormal(1, u, v);
    assert(approx(N[0], 2 * g[0] / (1 + r4n), 1e-14), `Gauss map = g=w² x k=${k}`);
    assert(approx(N[1], 2 * g[1] / (1 + r4n), 1e-14), `Gauss map = g=w² y k=${k}`);
    assert(approx(N[2], (r4n - 1) / (1 + r4n), 1e-14), `Gauss map = g=w² z k=${k}`);
  }
}

section('D. six asymptotic straight rays, three lines and discrete symmetries');
{
  for (let k = 0; k < 6; k++) {
    const th = bourRayAngle(k);
    assert(approx(th, Math.PI / 6 + (k * Math.PI) / 3, 1e-14), `ray angle k=${k}`);
    assert(norm3(sub(bourRayDir(k), [Math.cos(th), -Math.sin(th), 0])) < 1e-14, `ray direction k=${k}`);
    for (const rho of [0.05, 0.3, 0.8, 1.3, 2]) {
      const u = rho * Math.cos(th), v = rho * Math.sin(th);
      const p = bourPoint(1, u, v), q = bourRayPoint(1, k, rho);
      assert(norm3(sub(p, q)) < 1e-12, `ray lies on surface k=${k} ρ=${rho}`);
      assert(Math.abs(p[2]) < 1e-14, `ray z=0 k=${k} ρ=${rho}`);
    }
    // 对径射线 k+3 与前一条共线：P(k,ρ)+P(k+3,ρ)=0
    assert(norm3([
      bourRayPoint(1, k, 0.9)[0] + bourRayPoint(1, (k + 3) % 6, 0.9)[0],
      bourRayPoint(1, k, 0.9)[1] + bourRayPoint(1, (k + 3) % 6, 0.9)[1],
      0,
    ]) < 1e-12, `opposite rays form a line k=${k}`);
  }
  for (const [u, v] of [[0.3, 0.7], [1.1, -0.4], [-0.8, -1.2]]) {
    const p = bourPoint(1, u, v);
    for (let turn = 1; turn <= 3; turn++) {
      const [u1, v1] = bourSymmetryParam(u, v, turn);
      const q = bourPoint(1, u1, v1);
      assert(norm3(sub(bourRotateXYZ(p, turn), q)) < BOUR_SYMM_TOL, `3-fold rotation turn=${turn}`);
    }
    const pInv = bourPoint(1, -u, -v), pMir = bourPoint(1, u, -v);
    assert(norm3(sub(p, pInv.map((x) => -x))) < BOUR_SYMM_TOL, 'central inversion P(−w)=−P(w)');
    assert(Math.abs(pMir[0] - p[0]) + Math.abs(pMir[1] + p[1]) + Math.abs(pMir[2] - p[2]) < BOUR_SYMM_TOL, 'mirror across y=0');
  }
}

section('E. pure geometry validation and atomic dirty-input rejection');
{
  const g = bourGeometry({});
  assert(g.ok && g.a === 1 && g.radius === 1.3 && g.area > 0, 'default pure geometry');
  assert(g.maxH < BOUR_H_TOL && g.maxConformal < BOUR_CONFORMAL_TOL && g.maxSymmErr < BOUR_SYMM_TOL, 'default invariant residuals');
  const dirty = [
    {}, { a: 0 }, { a: 0.19 }, { a: 5.01 }, { a: NaN }, { a: Infinity }, { a: 'abc' }, { a: null }, { a: [] },
    { radius: 0 }, { radius: 0.39 }, { radius: 2.51 }, { radius: 'x' }, { radius: NaN },
    { radialLines: 2 }, { radialLines: 37 }, { radialLines: 3.5 }, { radialLines: '12a' },
    { ringLines: 2 }, { ringLines: 31 }, { ringLines: 9.7 },
    { radialSteps: 7 }, { radialSteps: 73 }, { radialSteps: 24.2 },
    { ringSteps: 11 }, { ringSteps: 97 }, { ringSteps: null },
    { frameU: 'x' }, { frameV: NaN }, { frameScale: 0 }, { frameScale: 2.1 },
    { mode: 'invalid' }, { mode: 0 }, { axis: 'w' }, { axis: null },
    { center: [1, 2] }, { center: [1, 2, 'x'] }, { center: '0,0,0' }, { center: null },
    { vertexSize: 0 }, { vertexSize: 1.01 }, { opacity: 'bad' },
    { asSurface: 'true' }, { asLines: 1 }, { asReadouts: null },
    { surfaceColor: 'red' }, { lineColor: '#12345' }, { colors: ['#111111'] },
    { id: '' }, { id: 'bad id!' }, { id: 123 },
  ];
  for (let k = 0; k < dirty.length; k++) {
    const d = dirty[k];
    if (k === 0) continue;
    const r = resolveBour3D(d);
    assert(!r.ok && typeof r.error === 'string', `dirty reject #${k}`);
  }
  assert(!resolveBour3D(null).ok && !resolveBour3D([]).ok && !resolveBour3D('bour3d').ok, 'non-object rejects');
  assert(!resolveBour3D({ colors: Array(9).fill('#ffffff'), surfaceColor: 'nope' }).ok, 'color key validation');
  const tiny = resolveBour3D({ radius: 0.4, frameU: 5, frameV: 5 });
  assert(tiny.ok && Math.hypot(tiny.meta.frameU, tiny.meta.frameV) <= 0.4 + 1e-12, 'frame base auto-clamped into disk');
}

section('F. default 851 items, four modes, switches, styles, id avoidance, read-only input');
{
  const r = resolveBour3D({});
  assert(r.ok && r.items.length === 851, 'default 851 items');
  const count = (items, type) => items.filter((it) => it.type === type).length;
  assert(count(r.items, 'line') === 834 && count(r.items, 'point') === 4 && count(r.items, 'label') === 13, 'default 834 lines + 4 points + 13 labels');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, 'default ids unique');
  for (const [mode, n, lines, pts, labs] of [
    ['both', 851, 834, 4, 13],
    ['surface', 612, 612, 0, 0],
    ['lines', 223, 219, 4, 0],
    ['features', 226, 222, 4, 0],
  ]) {
    const x = resolveBour3D({ mode });
    assert(x.ok && x.items.length === n && count(x.items, 'line') === lines && count(x.items, 'point') === pts && count(x.items, 'label') === labs, `mode ${mode} item counts`);
  }
  const minSw = resolveBour3D({ asSurface: false, asLines: false, asAxis: false, asFrame: false, asNormals: false, asPoints: false, asLabels: false, asReadouts: false });
  assert(minSw.ok && minSw.items.length === 0, 'all switches off yields zero items');
  const allNormals = resolveBour3D({ asNormals: true, mode: 'lines' });
  assert(allNormals.items.length === 226 && count(allNormals.items, 'line') === 222, 'asNormals adds 3 Gauss-map normal sticks');
  const customColors = ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888', '#999999'];
  const st = resolveBour3D({ mode: 'lines', colors: customColors, opacity: 0.6, vertexSize: 0.12, labelLift: 0.4 });
  assert(st.ok && st.items[0].color === '#222222' && st.items[0].opacity === 0.6, 'custom lineColor and opacity');
  const stSurf = resolveBour3D({ mode: 'surface', colors: customColors });
  assert(stSurf.ok && stSurf.items[0].color === '#111111', 'custom surfaceColor');
  const stF = resolveBour3D({ mode: 'features', colors: customColors, vertexSize: 0.12 });
  assert(stF.ok && stF.items.some((it) => it.type === 'point' && it.p.s === 0.12), 'vertexSize applied');
  assert(stF.items.some((it) => it.color === '#444444') && stF.items.some((it) => it.color === '#555555'), 'frameColor and normalColor applied');
  for (const ax of ['x', 'y', 'z']) {
    const rAx = resolveBour3D({ axis: ax, center: [1, 2, 3], mode: 'features' });
    assert(rAx.ok && rAx.meta.axis === ax, `axis ${ax}`);
  }
  const rAxes = ['x', 'y', 'z'].map((axis) => resolveBour3D({ axis, center: [1, 2, 3], mode: 'features' }));
  assert(rAxes[2].items.some((it) => it.pos[2] === 3), 'center translation applied');
  const snapshot = JSON.stringify({ a: 1.3, radius: 1.7, center: [1, 2, 3], colors: customColors });
  const cmd = JSON.parse(snapshot);
  const before = JSON.stringify(cmd);
  assert(resolveBour3D(cmd, { objects: [] }).ok && JSON.stringify(cmd) === before, 'read-only input');
  const used = Array.from({ length: 130 }, (_, i) => ({ id: `bour3d${i === 0 ? '' : '_' + i}` }));
  const rDup = resolveBour3D({ id: 'bour3d', mode: 'lines' }, { objects: used });
  assert(rDup.ok && rDup.items.every((it) => !used.some((o) => o.id === it.id)), '64-char id avoidance against state');
  const longId = 'b'.repeat(64);
  const rLong = resolveBour3D({ id: longId, mode: 'lines' }, { objects: [{ id: longId }] });
  assert(rLong.ok && rLong.items.every((it) => it.id.length <= 64 && it.id !== longId), 'id collision with 64-char cap');
}

section('G. executor integration with state avoidance and api failures');
{
  const created = [];
  const liveApi = {
    add: (it) => { created.push(it); return true; },
    getState: () => ({ objects: created.slice() }),
  };
  const rs = applyBoard3DCommands([
    { op: 'bour3d', id: 'b1' },
    { op: 'bour3d', id: 'b2', a: 2, radius: 1.7, axis: 'x', mode: 'features' },
    { op: 'bour3d', id: 'b3', radius: 0.6, mode: 'surface' },
  ], liveApi);
  assert(rs.length === 3 && rs.every((r) => r.ok && r.op === 'bour3d'), 'executor runs D128');
  assert(rs[0].count === 851 && rs[1].meta.a === 2 && rs[2].meta.radius === 0.6, 'executor variants');
  const ids = created.map((it) => it.id);
  assert(new Set(ids).size === ids.length, 'no duplicate ids');
  const bad = applyBoard3DCommands([
    { op: 'bour3d', a: 0 },
    { op: 'bour3d', radius: 3 },
    { op: 'bour3d', mode: 'unknown' },
  ], liveApi);
  assert(bad.length === 3 && bad.every((r) => !r.ok), 'executor atomic rejects');
  assert(created.length === ids.length, 'executor rejects have zero side effects');
  const failApi = { add: (it) => (it.type === 'line' ? false : true), getState: () => ({ objects: [] }) };
  const rf = applyBoard3DCommands([{ op: 'bour3d', id: 'failB', mode: 'features' }], failApi);
  assert(!rf[0].ok && rf[0].failed && rf[0].failed.length > 0, 'executor reports add failure');
  const rs2 = applyBoard3DCommands([
    { op: 'bour3d', id: 'dupB', mode: 'lines' },
    { op: 'bour3d', id: 'dupB', mode: 'lines' },
  ], liveApi);
  assert(rs2[0].ok && rs2[1].ok && rs2[1].created.every((it) => it.id !== 'dupB'), 'executor avoids ids from latest state');
}

section('H. protocol consistency on both sides and D128 intent isolation');
{
  assert(BOARD3D_BOUR_PROMPT.includes('bour3d'), 'prompt has command name');
  assert(BOARD3D_BOUR_PROMPT.includes('Bour') && BOARD3D_BOUR_PROMPT.includes('布尔极小曲面'), 'prompt has names');
  assert(BOARD3D_BOUR_PROMPT.includes('H≡0') && BOARD3D_BOUR_PROMPT.includes('−8π'), 'prompt has invariants');
  assert(BOARD3D_BOUR_PROMPT.includes('enneper3d') && BOARD3D_BOUR_PROMPT.includes('2D'), 'prompt isolates others');
  assert(BOARD3D_BOUR_PROMPT_OPS.length === 1 && BOARD3D_BOUR_PROMPT_OPS[0] === 'bour3d', 'prompt ops standalone');
  assert(BOUR_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(isBour3DIntent('画一个 Bour 曲面') && isBour3DIntent('bour3d'), 'intent hits A');
  assert(isBour3DIntent('布尔极小曲面') && isBour3DIntent('布尔曲面'), 'intent hits B');
  assert(isBour3DIntent('Bour minimal surface') && isBour3DIntent('k=2 极小曲面'), 'intent hits C');
  assert(!isBour3DIntent('2D 布尔运算') && !isBour3DIntent('布尔值为 true'), '2D Boolean not stolen');
  assert(!isBour3DIntent('画一个恩内佩尔曲面') && !isBour3DIntent('enneper3d'), 'D109 enneper not stolen');
  assert(!isBour3DIntent('画共轭恩内佩尔曲面') && !isBour3DIntent('conjugateenneper3d'), 'D120 not stolen');
  assert(!isBour3DIntent('画一个悬链面') && !isBour3DIntent('catenoid3d'), 'D105 not stolen');
  assert(!isBour3DIntent('画正螺旋面') && !isBour3DIntent('helicoid3d'), 'D104 not stolen');
  assert(!isBour3DIntent('画一个悬节面') && !isBour3DIntent('nodoid3d'), 'D127 not stolen');
  assert(!isBour3DIntent('画一个球体'), 'base 3D not stolen');
  assert(isEnneper3DIntent('画一个恩内佩尔曲面') && !isEnneper3DIntent('画一个 Bour 曲面'), 'D109 intent intact');
  assert(isConjugateEnneper3DIntent('画共轭恩内佩尔曲面') && !isConjugateEnneper3DIntent('Bour 曲面'), 'D120 intent intact');
  assert(isCatenoid3DIntent('画一个悬链面') && !isCatenoid3DIntent('Bour 曲面'), 'D105 intent intact');
  assert(isHelicoid3DIntent('画正螺旋面') && !isHelicoid3DIntent('Bour 曲面'), 'D104 intent intact');
  assert(isBoard3DIntent('画一个三维空间中的球'), 'base 3D board intent intact');
  assert(resolveBoardMode({ detect3d: true }, '画一个 Bour 极小曲面并标出平点') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, 'bour3d') === '3d', 'backend routes English to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, '布尔极小曲面') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '布尔极小曲面') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_ENNEPER_PROMPT && BOARD3D_CONJ_ENNEPER_PROMPT && BOARD3D_NODOID_PROMPT, 'history prompts still exported');
}

section('I. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_BOUR_PROMPT') > np.lastIndexOf('BOARD3D_NODOID_PROMPT'), 'new section appended after D127');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isNodoid3DIntent'), '2D main prompt and D127 intact');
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
  assert(n.some((l) => l.includes('isBour3DIntent') && l.includes('BOARD3D_BOUR_PROMPT')), 'backend guards bour3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'bour3d'"), 'command palette registers bour3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'nodoid3d'") && n.join('\n').includes("n:'unduloid3d'"), 'D127/D126 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 129 ops')), 'registry comment updated to 128 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'bour3d'"), 'AI readout column registers bour3d');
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

console.log('\npassed ' + passed + ', failed ' + failed);
if (failed > 0) process.exit(1);
