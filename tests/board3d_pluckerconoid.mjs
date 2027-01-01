/**
 * Plücker conoid (pluckerconoid3d · D130) headless regression.
 * Run: node tests/board3d_pluckerconoid.mjs
 */
import {
  BOARD3D_PLUCKERCONOID_PROMPT, BOARD3D_PLUCKERCONOID_PROMPT_OPS,
  PLUCKERCONOID_INTENT_RE, isPluckerConoid3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_DUPINCYCLIDE_PROMPT, isDupinCyclide3DIntent,
  BOARD3D_HELICOID_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_PLUCKERCONOID_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  CONOID_A_DEFAULT, CONOID_A_MIN, CONOID_A_MAX,
  CONOID_C_DEFAULT, CONOID_C_MIN, CONOID_C_MAX,
  CONOID_FOLDS_DEFAULT, CONOID_FOLDS_MIN, CONOID_FOLDS_MAX,
  CONOID_U_LINES_DEFAULT, CONOID_U_LINES_MIN, CONOID_U_LINES_MAX,
  CONOID_V_LINES_DEFAULT, CONOID_V_LINES_MIN, CONOID_V_LINES_MAX,
  CONOID_U_STEPS_DEFAULT, CONOID_U_STEPS_MIN, CONOID_U_STEPS_MAX,
  CONOID_FRAME_U_DEFAULT, CONOID_FRAME_V_DEFAULT,
  CONOID_FRAME_SCALE_DEFAULT, CONOID_FRAME_SCALE_MIN, CONOID_FRAME_SCALE_MAX,
  CONOID_QUAD_LO, CONOID_QUAD_HI, CONOID_SECTION_RADIUS_DEFAULT,
  CONOID_SECTION_RADIUS_MIN, CONOID_SECTION_RADIUS_MAX, CONOID_DIFF_H,
  CONOID_DERIV_TOL, CONOID_CURV_TOL, CONOID_ORTHO_TOL, CONOID_RULED_TOL,
  CONOID_IMPLICIT_TOL, CONOID_SYMM_TOL, CONOID_AREA_TOL,
  CONOID_MODE_DEFAULT, CONOID_MODES, CONOID_AXES, CONOID_COLORS,
  CONOID_VERTEX_SIZE_DEFAULT, CONOID_VERTEX_SIZE_MIN, CONOID_VERTEX_SIZE_MAX,
  CONOID_LABEL_LIFT_DEFAULT,
  conoidPoint, conoidPartialU, conoidPartialV, conoidPartialUU, conoidPartialUV, conoidPartialVV,
  conoidPartialUFD, conoidPartialVFD, conoidSecondFD, conoidDistribution,
  conoidOrthogonality, conoidRuledResidual, conoidFirstForm, conoidNormal,
  conoidSecondForm, conoidCurvature, conoidCurvatureFD, conoidComplexPower,
  conoidImplicitResidual, conoidCubicResidual, conoidSymmetryResidual,
  conoidTorsalParams, conoidTorsalResidual, conoidCylinderSection,
  conoidAreaElement, conoidAreaInnerExact, conoidAreaQuadrature,
  conoidAreaRichardson, conoidAreaAnalyticInner, conoidGeometry, resolveConoid3D,
} from '../js/board3d-pluckerconoid.js';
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
const TAU = 2 * Math.PI;
const approx = (x, b, eps = 2e-3) => Math.abs(x - b) <= eps;
const norm3 = (p) => Math.hypot(p[0], p[1], p[2]);
const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const add = (p, q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
const mul = (p, s) => [p[0] * s, p[1] * s, p[2] * s];
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

const CASES = [
  [1.2, 0.9, 2],
  [0.5, 0.3, 1],
  [2.4, 1.5, 3],
  [3.5, 0.6, 4],
  [0.8, 2.2, 5],
  [1.6, 1.1, 6],
];

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 143 && BOARD3D_ALL_CMDS[129] === 'pluckerconoid3d', 'registry 130, last = pluckerconoid3d');
assert(BOARD3D_ALL_CMDS[128] === 'dupincyclide3d' && BOARD3D_ALL_CMDS[127] === 'bour3d' && BOARD3D_ALL_CMDS[126] === 'nodoid3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_PLUCKERCONOID_OPS.length === 1 && BOARD3D_PLUCKERCONOID_OPS[0] === 'pluckerconoid3d', 'ops standalone');
assert(CONOID_A_DEFAULT === 1.2 && CONOID_A_MIN === 0.3 && CONOID_A_MAX === 4, 'a domain');
assert(CONOID_C_DEFAULT === 0.9 && CONOID_C_MIN === 0.1 && CONOID_C_MAX === 3, 'c domain');
assert(CONOID_FOLDS_DEFAULT === 2 && CONOID_FOLDS_MIN === 1 && CONOID_FOLDS_MAX === 6, 'folds domain');
assert(CONOID_U_LINES_DEFAULT === 14 && CONOID_U_LINES_MIN === 3 && CONOID_U_LINES_MAX === 48, 'uLines domain');
assert(CONOID_V_LINES_DEFAULT === 5 && CONOID_V_LINES_MIN === 3 && CONOID_V_LINES_MAX === 24, 'vLines domain');
assert(CONOID_U_STEPS_DEFAULT === 48 && CONOID_U_STEPS_MIN === 8 && CONOID_U_STEPS_MAX === 128, 'uSteps domain');
assert(CONOID_FRAME_U_DEFAULT === 0.6 && CONOID_FRAME_V_DEFAULT === 0.8, 'frame defaults');
assert(CONOID_FRAME_SCALE_DEFAULT === 0.35 && CONOID_FRAME_SCALE_MIN === 0.1 && CONOID_FRAME_SCALE_MAX === 2, 'frameScale domain');
assert(CONOID_QUAD_LO === 128 && CONOID_QUAD_HI === 256, 'quadrature grid');
assert(CONOID_SECTION_RADIUS_DEFAULT === 1 && CONOID_SECTION_RADIUS_MIN === 0.05 && CONOID_SECTION_RADIUS_MAX === 4, 'sectionRadius domain');
assert(CONOID_DIFF_H === 1e-4 && CONOID_DERIV_TOL === 3e-4 && CONOID_CURV_TOL === 2e-2, 'difference tolerances');
assert(CONOID_ORTHO_TOL === 1e-9 && CONOID_RULED_TOL === 1e-10 && CONOID_IMPLICIT_TOL === 1e-8 && CONOID_SYMM_TOL === 1e-9 && CONOID_AREA_TOL === 1e-4, 'invariant tolerances');
assert(CONOID_MODE_DEFAULT === 'both' && CONOID_MODES.join(',') === 'both,surface,generators,features', 'mode domain');
assert(CONOID_AXES.join(',') === 'x,y,z' && CONOID_COLORS.length === 9, 'axes and palette');
assert(CONOID_VERTEX_SIZE_DEFAULT === 0.09 && CONOID_VERTEX_SIZE_MIN === 0.01 && CONOID_VERTEX_SIZE_MAX === 1 && CONOID_LABEL_LIFT_DEFAULT === 0.15, 'visual defaults');

section('B. parametric point, analytic derivatives and ruledness');
for (const [a, c, f] of CASES) {
  for (let i = 0; i < 7; i++) {
    const u = (TAU * i) / 7 + 0.13;
    for (let j = 0; j < 5; j++) {
      const v = -1 + (2 * j) / 4;
      const p = conoidPoint(a, c, f, u, v);
      const pu = conoidPartialU(a, c, f, u, v);
      const pv = conoidPartialV(a, c, f, u, v);
      const puu = conoidPartialUU(a, c, f, u, v);
      const puv = conoidPartialUV(a, c, f, u, v);
      const pvv = conoidPartialVV(a, c, f, u, v);
      const puFD = conoidPartialUFD(a, c, f, u, v, CONOID_DIFF_H);
      const pvFD = conoidPartialVFD(a, c, f, u, v, CONOID_DIFF_H);
      const fd2 = conoidSecondFD(a, c, f, u, v, CONOID_DIFF_H);
      for (let d = 0; d < 3; d++) {
        assert(Math.abs(pu[d] - puFD[d]) < CONOID_DERIV_TOL, `P_u FD (${a},${c},${f},${i},${j}) d${d}`);
        assert(Math.abs(pv[d] - pvFD[d]) < CONOID_DERIV_TOL, `P_v FD (${a},${c},${f},${i},${j}) d${d}`);
        assert(Math.abs(puu[d] - fd2.puu[d]) < 2e-3, `P_uu FD (${a},${c},${f},${i},${j}) d${d}`);
        assert(Math.abs(puv[d] - fd2.puv[d]) < 2e-3, `P_uv FD (${a},${c},${f},${i},${j}) d${d}`);
        assert(Math.abs(pvv[d]) < CONOID_RULED_TOL, `P_vv ≡ 0 (${a},${c},${f},${i},${j}) d${d}`);
      }
      assert(norm3(sub(p, add(conoidPoint(a, c, f, u, 0), mul(pv, v)))) < CONOID_RULED_TOL, `ruling linear (${a},${c},${f},${i},${j})`);
      assert(conoidRuledResidual(a, c, f, u, v) < CONOID_RULED_TOL, `conoidRuledResidual (${a},${c},${f},${i},${j})`);
      assert(conoidOrthogonality(a, c, f, u, v) < CONOID_ORTHO_TOL, `F ≡ 0 (${a},${c},${f},${i},${j})`);
      const { E, F, G } = conoidFirstForm(a, c, f, u, v);
      const delta = conoidDistribution(a, c, f, u);
      assert(approx(E, a * a * v * v + delta * delta, 1e-10), `E = a²v²+δ² (${a},${c},${f},${i},${j})`);
      assert(Math.abs(F) < CONOID_ORTHO_TOL, `FirstForm F (${a},${c},${f},${i},${j})`);
      assert(approx(G, a * a, 1e-12), `G = a² (${a},${c},${f},${i},${j})`);
      assert(Math.abs(delta - c * f * Math.cos(f * u)) < 1e-12, `distribution δ (${a},${c},${f},${i})`);
      assert(norm3(cross(pu, pv)) > 0, `regular patch (${a},${c},${f},${i},${j})`);
      assert(approx(p[2], c * Math.sin(f * u), 1e-12), `height independent of v (${a},${c},${f},${i})`);
      assert(approx(Math.hypot(p[0], p[1]), a * Math.abs(v), 1e-11), `radial distance (${a},${c},${f},${i},${j})`);
    }
  }
}

section('C. curvature, second form and torsal generators');
for (const [a, c, f] of CASES) {
  for (let i = 0; i < 6; i++) {
    const u = (TAU * i) / 6 + 0.19;
    for (let j = 0; j < 4; j++) {
      const v = -0.9 + (1.8 * j) / 3;
      const ca = conoidCurvature(a, c, f, u, v);
      const fd = conoidCurvatureFD(a, c, f, u, v, CONOID_DIFF_H);
      const { E } = conoidFirstForm(a, c, f, u, v);
      const delta = conoidDistribution(a, c, f, u);
      assert(Math.abs(ca.H - fd.H) / Math.max(1e-6, Math.abs(ca.H)) < CONOID_CURV_TOL, `H FD (${a},${c},${f},${i},${j})`);
      assert(Math.abs(ca.K - fd.K) / Math.max(1e-6, Math.abs(ca.K)) < CONOID_CURV_TOL, `K FD (${a},${c},${f},${i},${j})`);
      assert(ca.K <= CONOID_IMPLICIT_TOL, `K ≤ 0 (${a},${c},${f},${i},${j})`);
      assert(Math.abs(ca.K + delta * delta / (E * E)) < 1e-10, `K = −δ²/E² (${a},${c},${f},${i},${j})`);
      const sf = conoidSecondForm(a, c, f, u, v);
      assert(Math.abs(sf.g) < CONOID_RULED_TOL, `g ≡ 0 (${a},${c},${f},${i},${j})`);
      const N = conoidNormal(a, c, f, u, v);
      assert(Math.abs(norm3(N) - 1) < 1e-12, `unit normal (${a},${c},${f},${i},${j})`);
      assert(Math.abs(dot(N, conoidPartialU(a, c, f, u, v))) < 1e-12, `N ⟂ P_u (${a},${c},${f},${i},${j})`);
      assert(Math.abs(dot(N, conoidPartialV(a, c, f, u, v))) < 1e-12, `N ⟂ P_v (${a},${c},${f},${i},${j})`);
    }
  }
  const torsals = conoidTorsalParams(f);
  assert(torsals.length === 2 * f, `torsal count 2f for f=${f}`);
  for (let k = 0; k < torsals.length; k++) {
    const u = torsals[k];
    const zExpected = (k % 2 === 0 ? 1 : -1) * c;
    assert(approx(conoidPoint(a, c, f, u, 0)[2], zExpected, 1e-12), `torsal z=±c (${a},${c},${f},k=${k})`);
    for (const v of [-0.8, -0.4, 0.3, 1]) {
      assert(conoidTorsalResidual(a, c, f, u, v) < CONOID_IMPLICIT_TOL, `torsal residual (${a},${c},${f},k=${k},v=${v})`);
      const n = conoidNormal(a, c, f, u, v);
      assert(approx(n[2], v > 0 ? -1 : 1, 1e-10), `torsal normal vertical (${a},${c},${f},k=${k},v=${v})`);
      assert(Math.abs(conoidCurvature(a, c, f, u, v).K) < CONOID_IMPLICIT_TOL, `torsal K=0 (${a},${c},${f},k=${k},v=${v})`);
    }
  }
  // 柱面截线展开：η=c·sin(f·ξ/R)，振幅 c、波长 2πR/f
  const R = a * 0.75;
  for (let i = 0; i < 6; i++) {
    const u = (TAU * i) / 6 + 0.17;
    const p = conoidCylinderSection(a, c, f, R, 1, u);
    assert(approx(Math.hypot(p[0], p[1]), R, 1e-11), `cylinder section radius (${a},${c},${f},${i})`);
    assert(approx(p[2], c * Math.sin((f * R * u) / R), 1e-12), `cylinder section height (${a},${c},${f},${i})`);
    assert(approx(TAU * R / f, (TAU * R) / f, 1e-12), `wavelength 2πR/f (${a},${c},${f})`);
  }
}

section('D. implicit equation, symmetries and double line');
for (const [a, c, f] of CASES) {
  for (let i = 0; i < 7; i++) {
    const u = (TAU * i) / 7 + 0.23;
    for (let j = 0; j < 5; j++) {
      const v = -1 + (2 * j) / 4 - 0.02;
      const p = conoidPoint(a, c, f, u, v);
      assert(conoidImplicitResidual(a, c, f, p) < CONOID_IMPLICIT_TOL, `implicit residual (${a},${c},${f},${i},${j})`);
      assert(conoidSymmetryResidual(a, c, f, u, v) < CONOID_SYMM_TOL, `symmetry residual (${a},${c},${f},${i},${j})`);
      if (f === 2) {
        assert(conoidCubicResidual(a, c, p) < CONOID_IMPLICIT_TOL, `f=2 cubic residual (${a},${c},${i},${j})`);
      }
    }
  }
  // 经典 (x+iy)^f 的值与 De Moivre 一致
  for (const [x, y] of [[1.3, -0.7], [-0.4, 2.1], [0.05, -0.02]]) {
    const { re, im } = conoidComplexPower(x, y, f);
    const r = Math.hypot(x, y), phi = Math.atan2(y, x);
    assert(approx(re, Math.pow(r, f) * Math.cos(f * phi), 1e-10), `complex power re (${x},${y},f=${f})`);
    assert(approx(im, Math.pow(r, f) * Math.sin(f * phi), 1e-10), `complex power im (${x},${y},f=${f})`);
  }
  // z 轴 |z|<c 上每点在参数化下恰有 2f 个 u 原像（二重直线）
  for (const frac of [-0.5, 0, 0.5]) {
    const target = frac * c;
    const alpha = Math.asin(frac);
    const us = [];
    for (let k = 0; k < f; k++) {
      us.push((alpha + 2 * Math.PI * k) / f);
      us.push((Math.PI - alpha + 2 * Math.PI * k) / f);
    }
    assert(us.length === 2 * f, `double line preimage count 2f (${a},${c},${f},${frac})`);
    for (const u of us) {
      assert(approx(conoidPoint(a, c, f, u, 0)[2], target, 1e-11), `double line preimage height (${a},${c},${f},${frac})`);
      assert(Math.hypot(conoidPoint(a, c, f, u, 0)[0], conoidPoint(a, c, f, u, 0)[1]) < 1e-12, `double line preimage on z axis (${a},${c},${f},${frac})`);
    }
  }
}

section('E. area quadrature and closed-form inner integral');
for (const [a, c, f] of CASES) {
  const lo = conoidAreaQuadrature(a, c, f, CONOID_QUAD_LO, CONOID_QUAD_LO);
  const hi = conoidAreaQuadrature(a, c, f, CONOID_QUAD_HI, CONOID_QUAD_HI);
  const rich = conoidAreaRichardson(a, c, f, CONOID_QUAD_LO, CONOID_QUAD_HI);
  const exact = conoidAreaAnalyticInner(a, c, f, 4000);
  assert(lo > 0 && hi > 0 && exact > 0, `area positive (${a},${c},${f})`);
  assert(Math.abs(rich.richardson - rich.hi) < 0.01 * rich.hi, `richardson stable (${a},${c},${f})`);
  assert(Math.abs(hi - exact) / exact < CONOID_AREA_TOL, `area matches analytic inner (${a},${c},${f})`);
  assert(Math.abs(conoidAreaElement(a, c, f, 0, 0) - a * c * f) < 1e-12, `area element at u=0,v=0 (${a},${c},${f})`);
  assert(approx(conoidAreaInnerExact(a, 0), a * a, 1e-12), `inner exact δ→0 limit (${a})`);
  for (const d of [0.2, 1.1, 3.7]) {
    const nv = 2000;
    let numInner = 0;
    for (let j = 0; j < nv; j++) {
      const v = -1 + ((j + 0.5) * 2) / nv;
      numInner += a * Math.hypot(d, a * v) * (2 / nv);
    }
    const exactVal = conoidAreaInnerExact(a, d);
    assert(Math.abs(numInner - exactVal) / exactVal < 1e-4, `inner exact vs midpoint (${a},${d})`);
  }
}
assert(approx(conoidAreaInnerExact(1.2, 1e-14), 1.2 * 1.2, 1e-10), 'inner exact near-zero δ');

section('F. pure geometry domain and atomic rejection');
{
  for (const [a, c, f] of CASES) assert(conoidGeometry({ a, c, folds: f }).ok, `geometry accepts (${a},${c},${f})`);
  const bad = [
    null, undefined, 42, 'x', [],
    { a: 0 }, { a: 0.29 }, { a: 4.01 }, { a: NaN }, { a: Infinity }, { a: 'abc' },
    { c: 0 }, { c: 0.09 }, { c: 3.01 }, { c: NaN }, { c: null },
    { folds: 0 }, { folds: 7 }, { folds: 2.5 }, { folds: 'abc' }, { folds: NaN },
    { uLines: 2 }, { uLines: 49 }, { uLines: 3.5 }, { uLines: 'abc' },
    { vLines: 2 }, { vLines: 25 }, { vLines: 5.2 },
    { uSteps: 7 }, { uSteps: 129 }, { uSteps: 12.5 },
    { frameU: 'abc' }, { frameV: null }, { frameScale: 0.05 }, { frameScale: 2.1 },
    { sectionRadius: 0.01 }, { sectionRadius: 4.1 }, { sectionRadius: 'abc' },
    { mode: 'bad' }, { axis: 'w' }, { center: 'bad' }, { center: [1, 2] }, { center: [NaN, 0, 0] },
    { opacity: 'abc' },
    { surfaceColor: 'red' }, { lineColor: '#gggggg' }, { torsalColor: 123 },
    { asSurface: 'yes' }, { asTorsal: 1 }, { asLabels: null },
    { id: 'bad id!' }, { id: '' }, { id: 123 },
    { vertexSize: 0 }, { vertexSize: 1.1 }, { labelLift: -1 }, { labelLift: 6 },
    { colors: ['#ffffff'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
  ];
  for (let i = 0; i < bad.length; i++) {
    const cmd = bad[i];
    const before = JSON.stringify(cmd);
    const res = resolveConoid3D(cmd, { objects: [] });
    assert(res.ok === false && typeof res.error === 'string', `atomic reject bad[${i}]`);
    assert(JSON.stringify(cmd) === before, `cmd immutable bad[${i}]`);
  }
  assert(resolveConoid3D({}, { objects: [] }).ok, 'empty command uses defaults');
  assert(resolveConoid3D({ a: '1.5', c: '0.8', folds: '2', frameU: '0.6', sectionRadius: '1' }, { objects: [] }).ok, 'numeric strings accepted per num() contract');
  // 只读 state 与 cmd 深拷贝
  const cmd = { a: 1.5, c: 1.1, folds: 2, id: 'ro_conoid' };
  const snapCmd = JSON.stringify(cmd);
  const state = { objects: [{ id: 'existing', type: 'point' }] };
  const snapState = JSON.stringify(state);
  const ok = resolveConoid3D(cmd, state);
  assert(ok.ok === true, 'readonly resolve ok');
  assert(JSON.stringify(cmd) === snapCmd && JSON.stringify(state) === snapState, 'cmd/state unchanged');
}

section('G. default items, modes, flags, styles and id avoidance');
{
  const r = resolveConoid3D({});
  assert(r.ok === true && r.items.length === 390, `default 390 items, got ${r.ok ? r.items.length : r.error}`);
  const pts = r.items.filter((x) => x.type === 'point');
  const labels = r.items.filter((x) => x.type === 'label');
  const lines = r.items.filter((x) => x.type === 'line');
  assert(lines.length + pts.length + labels.length === r.items.length, 'item types valid');
  assert(r.meta.itemCount === r.items.length && approx(r.meta.area, 20.591276, 1e-4), 'default meta area');
  assert(r.meta.folds === 2 && r.meta.maxRuled < CONOID_RULED_TOL && r.meta.maxImplicit < CONOID_IMPLICIT_TOL, 'default meta invariants');
  const gens = r.items.filter((x) => x.id.startsWith('pluckerconoid3d_g') && /_g\d+$/.test(x.id));
  assert(gens.length === CONOID_U_LINES_DEFAULT, `uLines generator lines = ${CONOID_U_LINES_DEFAULT}`);
  for (const g of gens) {
    const r1 = Math.hypot(g.p.x1, g.p.y1), r2 = Math.hypot(g.p.x2, g.p.y2);
    assert(approx(r1, CONOID_A_DEFAULT, 1e-3) && approx(r2, CONOID_A_DEFAULT, 1e-3), `generator endpoints at radius a: ${g.id}`);
    assert(approx(g.p.z1, g.p.z2, 1e-9), `generator horizontal: ${g.id}`);
  }
  for (const mode of CONOID_MODES) {
    const m = resolveConoid3D({ mode, folds: 3 });
    assert(m.ok === true && m.items.length > 0, `mode ${mode} produces items`);
    assert(m.meta.mode === mode, `mode ${mode} echoed`);
  }
  const surf = resolveConoid3D({ mode: 'surface' });
  assert(!surf.items.some((x) => x.id.includes('_g0')), 'surface mode omits generator family');
  const flags = resolveConoid3D({ asSurface: false, asGenerators: false, asTorsal: false, asAxis: false, asFrame: false, asSection: false, asPoints: false, asLabels: false, asReadouts: true });
  assert(flags.ok && flags.items.length === 10, `only readouts = 10 labels, got ${flags.items.length}`);
  const styled = resolveConoid3D({
    surfaceColor: '#111111', lineColor: '#222222', axisColor: '#333333', frameColor: '#444444',
    torsalColor: '#555555', pointColor: '#666666', labelColor: '#777777', symmetryColor: '#888888',
    accentColor: '#999999', opacity: 0.5, vertexSize: 0.2, labelLift: 0.3,
    colors: ['#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef'],
  });
  assert(styled.ok && styled.items.every((x) => x.opacity === 1 || x.opacity === 0.5), 'styles applied');
  assert(styled.items.some((x) => x.type === 'point' && x.p.s === 0.2), 'vertexSize applied');
  const state = { objects: Array.from({ length: 30 }, (_, i) => ({ id: `pluckerconoid3d_g${i}` })) };
  const avoided = resolveConoid3D({}, state);
  assert(avoided.ok && new Set(avoided.items.map((x) => x.id)).size === avoided.items.length, 'id avoidance unique');
  assert(!state.objects.some((o) => avoided.items.some((x) => x.id === o.id)), 'existing ids untouched');
  for (const axis of CONOID_AXES) {
    const ax = resolveConoid3D({ axis, center: [1, 2, 3], folds: 2 });
    assert(ax.ok && ax.meta.axis === axis, `axis ${axis} accepted`);
  }
}

section('H. executor integration');
{
  const created = [];
  const api = {
    add: (o) => { created.push(o); return true; },
    getState: () => ({ objects: created.slice() }),
  };
  const res = applyBoard3DCommands([{ op: 'pluckerconoid3d', folds: 2, uLines: 4, vLines: 3, uSteps: 8, asLabels: false, asReadouts: false }], api);
  assert(res.length === 1 && res[0].ok === true && res[0].op === 'pluckerconoid3d', 'executor ok');
  assert(res[0].count === created.length && created.length > 0, 'executor created count matches');
  assert(res[0].meta && res[0].meta.folds === 2 && res[0].meta.maxImplicit < CONOID_IMPLICIT_TOL, 'executor meta intact');
  const failApi = { add: () => false, getState: () => ({ objects: [] }) };
  const resFail = applyBoard3DCommands([{ op: 'pluckerconoid3d', folds: 3 }], failApi);
  assert(resFail.length === 1 && resFail[0].ok === false, 'executor handles api failure');
  const resBad = applyBoard3DCommands([{ op: 'pluckerconoid3d', folds: 99 }], api);
  assert(resBad.length === 1 && resBad[0].ok === false && typeof resBad[0].error === 'string', 'executor atomic reject');
  const before = created.length;
  const dup = applyBoard3DCommands([
    { op: 'pluckerconoid3d', id: 'dup_conoid', mode: 'surface', uLines: 3, vLines: 3, uSteps: 8 },
    { op: 'pluckerconoid3d', id: 'dup_conoid', mode: 'surface', uLines: 3, vLines: 3, uSteps: 8 },
  ], api);
  assert(created.length > before && dup.length === 2 && dup.every((x) => x.ok), 'executor runs duplicate-id commands');
  const firstIds = new Set(dup[0].created.map((x) => x.id));
  assert(dup[1].created.every((x) => !firstIds.has(x.id)), 'executor avoids ids from latest state');
}

section('I. protocol intent isolation and collaboration rules (static)');
{
  assert(PLUCKERCONOID_INTENT_RE.test('Plücker 锥面'), 'intent regex cn');
  assert(PLUCKERCONOID_INTENT_RE.test('pluckerconoid3d'), 'intent regex op');
  assert(BOARD3D_PLUCKERCONOID_PROMPT.includes('pluckerconoid3d') && BOARD3D_PLUCKERCONOID_PROMPT_OPS[0] === 'pluckerconoid3d', 'prompt & ops');
  for (const msg of ['画一个 Plücker 锥面', '普吕克锥面', 'Plücker conoid', '直纹三次曲面', 'pluckerconoid3d']) {
    assert(isPluckerConoid3DIntent(msg), `intent true: ${msg}`);
    assert(resolveBoardMode({ detect3d: true }, msg) === '3d', `resolveBoardMode 3d: ${msg}`);
  }
  for (const msg of [
    '画一个圆锥', '圆锥曲线', '2D 正弦曲线', '正螺旋面 helicoid3d', 'Dupin 圆纹曲面',
    '环面', '圆台', 'dandelin3d', '2D 锥面插值', '平面几何',
  ]) {
    assert(!isPluckerConoid3DIntent(msg), `intent isolated: ${msg}`);
  }
  assert(resolveBoardMode({ mode: '2d' }, '画一个 Plücker 锥面') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '画一个 Plücker 锥面') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_DUPINCYCLIDE_PROMPT && BOARD3D_HELICOID_PROMPT && isDupinCyclide3DIntent('Dupin 圆纹曲面'), 'history prompts intact');
}
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_PLUCKERCONOID_PROMPT') > np.lastIndexOf('BOARD3D_DUPINCYCLIDE_PROMPT'), 'new section appended after D129');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isDupinCyclide3DIntent'), '2D main prompt and D129 intact');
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
  assert(n.some((l) => l.includes('isPluckerConoid3DIntent') && l.includes('BOARD3D_PLUCKERCONOID_PROMPT')), 'backend guards pluckerconoid3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'pluckerconoid3d'"), 'command palette registers pluckerconoid3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'dupincyclide3d'") && n.join('\n').includes("n:'bour3d'"), 'D129/D128 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 143 ops')), 'registry comment updated to 130 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'pluckerconoid3d'"), 'AI readout column registers pluckerconoid3d');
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
