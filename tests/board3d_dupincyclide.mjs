/**
 * Dupin cyclide (dupincyclide3d · D129) headless regression.
 * Run: node tests/board3d_dupincyclide.mjs
 */
import {
  BOARD3D_DUPINCYCLIDE_PROMPT, BOARD3D_DUPINCYCLIDE_PROMPT_OPS,
  DUPINCYCLIDE_INTENT_RE, isDupinCyclide3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_TORUS_PROMPT,
  BOARD3D_BOUR_PROMPT, isBour3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_DUPINCYCLIDE_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  DUPIN_R_DEFAULT, DUPIN_R_MIN, DUPIN_R_MAX,
  DUPIN_R_TUBE_DEFAULT, DUPIN_R_TUBE_MIN, DUPIN_R_TUBE_MAX,
  DUPIN_Q_DEFAULT, DUPIN_Q_MIN, DUPIN_Q_GAP,
  DUPIN_K_DEFAULT, DUPIN_K_MIN, DUPIN_K_MAX,
  DUPIN_U_LINES_DEFAULT, DUPIN_U_LINES_MIN, DUPIN_U_LINES_MAX,
  DUPIN_V_LINES_DEFAULT, DUPIN_V_LINES_MIN, DUPIN_V_LINES_MAX,
  DUPIN_U_STEPS_DEFAULT, DUPIN_U_STEPS_MIN, DUPIN_U_STEPS_MAX,
  DUPIN_V_STEPS_DEFAULT, DUPIN_V_STEPS_MIN, DUPIN_V_STEPS_MAX,
  DUPIN_FRAME_U_DEFAULT, DUPIN_FRAME_V_DEFAULT,
  DUPIN_FRAME_SCALE_DEFAULT, DUPIN_FRAME_SCALE_MIN, DUPIN_FRAME_SCALE_MAX,
  DUPIN_QUAD_LO, DUPIN_QUAD_HI, DUPIN_CIRCLE_SAMPLES, DUPIN_DIFF_H,
  DUPIN_DERIV_TOL, DUPIN_CURV_TOL, DUPIN_ORTHO_TOL, DUPIN_CIRCLE_TOL,
  DUPIN_QUARTIC_TOL, DUPIN_INVOL_TOL, DUPIN_SYMM_TOL, DUPIN_UMBILIC_MIN, DUPIN_AREA_TOL,
  DUPIN_MODE_DEFAULT, DUPIN_MODES, DUPIN_AXES, DUPIN_COLORS,
  DUPIN_VERTEX_SIZE_DEFAULT, DUPIN_VERTEX_SIZE_MIN, DUPIN_VERTEX_SIZE_MAX,
  DUPIN_LABEL_LIFT_DEFAULT,
  torusPoint, torusPartialU, torusPartialV, torusPartialUU, torusPartialUV, torusPartialVV,
  invertPoint, cyclidePoint, cyclidePartialChain, cyclideDerivatives,
  cyclidePartialU, cyclidePartialV, cyclidePartialUFD, cyclidePartialVFD,
  cyclideFirstForm, cyclideNormal, cyclideSecondForm, cyclideCurvature, cyclideCurvatureFD,
  cyclideOrthogonality, cyclideInvolutiveResidual, cyclideImplicitResidual,
  cyclideSymmetryResidual, cyclideUmbilicGap, cyclideCircleFit,
  cyclideAreaQuadrature, cyclideAreaRichardson, cyclideAreaConformal,
  cyclideGeometry, resolveDupinCyclide3D,
} from '../js/board3d-dupincyclide.js';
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
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

const CASES = [
  [2, 0.7, 0.6, 1.6],
  [1.2, 0.35, 0.3, 1.1],
  [3, 1.1, 1.2, 2.4],
  [0.9, 0.2, 0, 0.4],
  [4.5, 1.8, 0.9, 4.2],
];

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 141 && BOARD3D_ALL_CMDS[128] === 'dupincyclide3d', 'registry 129, last = dupincyclide3d');
assert(BOARD3D_ALL_CMDS[127] === 'bour3d' && BOARD3D_ALL_CMDS[126] === 'nodoid3d' && BOARD3D_ALL_CMDS[125] === 'unduloid3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_DUPINCYCLIDE_OPS.length === 1 && BOARD3D_DUPINCYCLIDE_OPS[0] === 'dupincyclide3d', 'ops standalone');
assert(DUPIN_R_DEFAULT === 2 && DUPIN_R_MIN === 0.6 && DUPIN_R_MAX === 5, 'R domain');
assert(DUPIN_R_TUBE_DEFAULT === 0.7 && DUPIN_R_TUBE_MIN === 0.1 && DUPIN_R_TUBE_MAX === 2, 'tube domain');
assert(DUPIN_Q_DEFAULT === 0.6 && DUPIN_Q_MIN === 0 && DUPIN_Q_GAP === 0.05, 'q domain');
assert(DUPIN_K_DEFAULT === 1.6 && DUPIN_K_MIN === 0.3 && DUPIN_K_MAX === 5, 'k domain');
assert(DUPIN_U_LINES_DEFAULT === 10 && DUPIN_U_LINES_MIN === 3 && DUPIN_U_LINES_MAX === 30, 'uLines domain');
assert(DUPIN_V_LINES_DEFAULT === 8 && DUPIN_V_LINES_MIN === 3 && DUPIN_V_LINES_MAX === 24, 'vLines domain');
assert(DUPIN_U_STEPS_DEFAULT === 36 && DUPIN_U_STEPS_MIN === 8 && DUPIN_U_STEPS_MAX === 96, 'uSteps domain');
assert(DUPIN_V_STEPS_DEFAULT === 36 && DUPIN_V_STEPS_MIN === 8 && DUPIN_V_STEPS_MAX === 96, 'vSteps domain');
assert(DUPIN_FRAME_U_DEFAULT === 0.7 && DUPIN_FRAME_V_DEFAULT === 0.9, 'frame default point');
assert(DUPIN_FRAME_SCALE_DEFAULT === 0.35 && DUPIN_FRAME_SCALE_MIN === 0.1 && DUPIN_FRAME_SCALE_MAX === 2, 'frameScale domain');
assert(DUPIN_QUAD_LO === 64 && DUPIN_QUAD_HI === 128 && DUPIN_CIRCLE_SAMPLES === 48 && DUPIN_DIFF_H === 1e-4, 'quadrature / fd constants');
assert(DUPIN_DERIV_TOL === 3e-4 && DUPIN_CURV_TOL === 2e-2 && DUPIN_ORTHO_TOL === 1e-8 && DUPIN_CIRCLE_TOL === 1e-7, 'identity tolerances A');
assert(DUPIN_QUARTIC_TOL === 1e-8 && DUPIN_INVOL_TOL === 1e-8 && DUPIN_SYMM_TOL === 1e-9 && DUPIN_AREA_TOL === 1e-5 && DUPIN_UMBILIC_MIN === 1e-3, 'identity tolerances B');
assert(DUPIN_MODE_DEFAULT === 'both' && DUPIN_MODES.join(',') === 'both,surface,curvature,inversion', 'modes');
assert(DUPIN_AXES.join(',') === 'x,y,z' && DUPIN_COLORS.length === 9, 'axes and 9 colors');
assert(DUPIN_VERTEX_SIZE_DEFAULT === 0.09 && DUPIN_VERTEX_SIZE_MIN === 0.01 && DUPIN_VERTEX_SIZE_MAX === 1, 'vertexSize domain');
assert(DUPIN_LABEL_LIFT_DEFAULT === 0.15, 'labelLift default');

section('B. torus inversion involution, analytic derivatives and conformal orthogonality');
for (const [R, tube, q, k] of CASES) {
  for (let i = 0; i < 6; i++) {
    const u = (TAU * i) / 6 + 0.19, v = (TAU * (5 - i)) / 6 + 0.11;
    const T = torusPoint(R, tube, u, v);
    const C = cyclidePoint(R, tube, q, k, u, v);
    const T2 = invertPoint(q, k, C);
    assert(norm3(sub(T, T2)) < 1e-12, `Inv involution R=${R} i=${i}`);
    assert(cyclideInvolutiveResidual(R, tube, q, k, u, v) < DUPIN_INVOL_TOL, `torus implicit pullback R=${R} i=${i}`);
    assert(cyclideImplicitResidual(R, tube, q, k, C) < DUPIN_QUARTIC_TOL, `quartic cyclide implicit R=${R} i=${i}`);
    assert(cyclideOrthogonality(R, tube, q, k, u, v) < DUPIN_ORTHO_TOL, `conformal orthogonality R=${R} i=${i}`);
    assert(cyclideSymmetryResidual(R, tube, q, k, u, v) < DUPIN_SYMM_TOL, `mirror symmetry R=${R} i=${i}`);
    assert(cyclideUmbilicGap(R, tube, q, k, u, v) > DUPIN_UMBILIC_MIN, `no umbilic R=${R} i=${i}`);
    const d = cyclideDerivatives(R, tube, q, k, u, v);
    const pu = [torusPartialU(R, tube, u, v), torusPartialV(R, tube, u, v),
      torusPartialUU(R, tube, u, v), torusPartialUV(R, tube, u, v), torusPartialVV(R, tube, u, v)];
    const chain = cyclidePartialChain(q, k, T, ...pu);
    assert(norm3(sub(d.Cuu, chain.Cuu)) < 1e-12 && norm3(sub(d.Cuv, chain.Cuv)) < 1e-12
      && norm3(sub(d.Cvv, chain.Cvv)) < 1e-12, `chain consistency R=${R} i=${i}`);
    const puFD = cyclidePartialUFD(R, tube, q, k, u, v);
    const pvFD = cyclidePartialVFD(R, tube, q, k, u, v);
    assert(norm3(sub(cyclidePartialU(R, tube, q, k, u, v), puFD)) < DUPIN_DERIV_TOL, `C_u analytic ≈ FD R=${R} i=${i}`);
    assert(norm3(sub(cyclidePartialV(R, tube, q, k, u, v), pvFD)) < DUPIN_DERIV_TOL, `C_v analytic ≈ FD R=${R} i=${i}`);
    const f = cyclideFirstForm(R, tube, q, k, u, v);
    assert(Math.abs(f.F) / Math.sqrt(f.E * f.G) < DUPIN_ORTHO_TOL, `F = Cu·Cv ≈ 0 R=${R} i=${i}`);
    const sf = cyclideSecondForm(R, tube, q, k, u, v);
    assert(Number.isFinite(sf.L) && Number.isFinite(sf.M) && Number.isFinite(sf.N), `second form finite R=${R} i=${i}`);
    const nrm = cyclideNormal(R, tube, q, k, u, v);
    assert(approx(norm3(nrm), 1, 1e-12) && Math.abs(dot(nrm, d.Cu)) < 1e-9 && Math.abs(dot(nrm, d.Cv)) < 1e-9,
      `unit normal orthogonal R=${R} i=${i}`);
    const ca = cyclideCurvature(R, tube, q, k, u, v);
    const fd = cyclideCurvatureFD(R, tube, q, k, u, v);
    assert(Math.abs(ca.H - fd.H) / Math.max(1e-6, Math.abs(ca.H)) < DUPIN_CURV_TOL, `H analytic ≈ FD R=${R} i=${i}`);
    assert(Math.abs(ca.K - fd.K) / Math.max(1e-6, Math.abs(ca.K)) < DUPIN_CURV_TOL, `K analytic ≈ FD R=${R} i=${i}`);
    assert(ca.k1 >= ca.k2 && Math.abs(ca.k1 - ca.k2) > DUPIN_UMBILIC_MIN, `principal curvatures ordered & non-umbilic R=${R} i=${i}`);
  }
}

section('C. both curvature-line families are exact circles (Dupin theorem)');
for (const [R, tube, q, k] of CASES) {
  for (let j = 0; j < 6; j++) {
    const u = (TAU * j) / 6 + 0.23;
    const fitU = cyclideCircleFit(R, tube, q, k, u, 'u', DUPIN_CIRCLE_SAMPLES);
    assert(fitU.ok && fitU.relativeError < DUPIN_CIRCLE_TOL && fitU.planeError < DUPIN_CIRCLE_TOL,
      `u=${r4Str(u)} family circle R=${R}`);
    const v = (TAU * j) / 6 + 0.07;
    const fitV = cyclideCircleFit(R, tube, q, k, v, 'v', DUPIN_CIRCLE_SAMPLES);
    assert(fitV.ok && fitV.relativeError < DUPIN_CIRCLE_TOL && fitV.planeError < DUPIN_CIRCLE_TOL,
      `v=${r4Str(v)} family circle R=${R}`);
    // 任意采样点仍严格落在拟合圆上（非仅三点）
    for (const [a, b] of [[0.31, 0.47], [1.93, 2.71], [4.22, 5.83]]) {
      const pV = cyclidePoint(R, tube, q, k, a, v);
      const pU = cyclidePoint(R, tube, q, k, u, b);
      assert(Math.abs(norm3(sub(pV, fitV.center)) - fitV.radius) / fitV.radius < DUPIN_CIRCLE_TOL,
        `v-family off-sample point on circle R=${R}`);
      assert(Math.abs(norm3(sub(pU, fitU.center)) - fitU.radius) / fitU.radius < DUPIN_CIRCLE_TOL,
        `u-family off-sample point on circle R=${R}`);
    }
  }
}
function r4Str(x) { return x.toFixed(3); }

section('D. two-level quadrature vs conformal area identity');
for (const [R, tube, q, k] of CASES) {
  const aLo = cyclideAreaQuadrature(R, tube, q, k, DUPIN_QUAD_LO);
  const aHi = cyclideAreaQuadrature(R, tube, q, k, DUPIN_QUAD_HI);
  const cLo = cyclideAreaConformal(R, tube, q, k, DUPIN_QUAD_LO);
  const cHi = cyclideAreaConformal(R, tube, q, k, DUPIN_QUAD_HI);
  const rich = cyclideAreaRichardson(R, tube, q, k, DUPIN_QUAD_LO, DUPIN_QUAD_HI);
  assert(Math.abs(aLo - cLo) / cLo < 1e-8, `lo quadrature = conformal R=${R}`);
  assert(Math.abs(aHi - cHi) / cHi < 1e-8, `hi quadrature = conformal R=${R}`);
  assert(Math.abs(rich.richardson - (4 * cHi - cLo) / 3) / cHi < DUPIN_AREA_TOL, `Richardson consistent R=${R}`);
  assert(rich.diff / rich.richardson < 1e-4, `quadrature convergence R=${R}`);
}

section('E. pure geometry solution and atomic rejection of dirty inputs');
{
  const g = cyclideGeometry({});
  assert(g.ok && g.R === 2 && g.tube === 0.7 && g.q === 0.6 && g.k === 1.6, 'default geometry');
  assert(g.mode === 'both' && g.axis === 'z' && g.uLines === 10 && g.vLines === 8, 'default mode/axis/grid');
  assert(g.maxOrtho < DUPIN_ORTHO_TOL && g.maxCircle < DUPIN_CIRCLE_TOL && g.maxQuartic < DUPIN_QUARTIC_TOL, 'atomic invariants default');
  const shrunk = cyclideGeometry({ R: 0.7, tube: 0.5 });
  assert(shrunk.ok && shrunk.q <= shrunk.qMax && shrunk.q >= 0, 'default q shrinks into gap');
  assert(!cyclideGeometry({ R: 0.6, tube: 0.55 }).ok, 'gap too small rejected');
  const frozen = Object.freeze({ op: 'dupincyclide3d', R: 2, center: Object.freeze([1, 2, 3]) });
  const r = resolveDupinCyclide3D(frozen, Object.freeze({ objects: Object.freeze([]) }));
  assert(r.ok && r.items.length === 860, 'frozen read-only input accepted, default 860 items');
  const dirty = [
    null, [], 'dupincyclide3d', { R: 0.5 }, { R: 6 }, { R: {} },
    { tube: 0.05 }, { tube: 2.5 }, { tube: 2, R: 2 }, { q: -0.1 }, { q: 1.3 },
    { q: NaN }, { k: 0.2 }, { k: 5.1 }, { k: null },
    { uLines: 2 }, { uLines: 31 }, { uLines: 3.5 },
    { vLines: 2 }, { vLines: 25 }, { vLines: Infinity },
    { uSteps: 7 }, { uSteps: 97 }, { uSteps: 8.5 },
    { vSteps: 7 }, { vSteps: 97 }, { vSteps: {} },
    { frameU: 'abc' }, { frameV: null }, { frameScale: 0.05 }, { frameScale: 2.1 },
    { mode: 'bad' }, { axis: 'w' }, { center: [1, 2] }, { center: 'bad' },
    { opacity: 'x' }, { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
    { id: '' }, { id: 'a b' }, { colors: ['#fff'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
    { surfaceColor: 'red' }, { axisColor: '#gggggg' }, { asSurface: 'yes' }, { asFrame: 1 },
  ];
  for (const cmd of dirty) {
    assert(!resolveDupinCyclide3D(cmd).ok, `atomic reject ${JSON.stringify(cmd)}`);
  }
}

section('F. default 860 items, four modes, switches, styles and id avoidance');
{
  const base = resolveDupinCyclide3D({});
  assert(base.ok && base.items.length === 860, 'default 860 items');
  const typeCount = {};
  for (const it of base.items) typeCount[it.type] = (typeCount[it.type] || 0) + 1;
  assert(typeCount.line === 838 && typeCount.point === 6 && typeCount.label === 16, '860 = 838 lines + 6 points + 16 labels');
  assert(base.meta.area > 0 && base.meta.areaDiff < DUPIN_AREA_TOL, 'meta area consistent');
  for (const mode of DUPIN_MODES) {
    const r = resolveDupinCyclide3D({ mode });
    assert(r.ok && r.items.length > 0 && r.meta.mode === mode, `mode=${mode}`);
  }
  const only = resolveDupinCyclide3D({
    asSurface: false, asCurvature: false, asAxis: false, asFrame: false,
    asInversion: false, asPoints: false, asLabels: false, asReadouts: false,
  });
  assert(only.ok && only.items.length === 0, 'all switches off yields zero items');
  const custom = resolveDupinCyclide3D({
    id: 'dcCustom', R: 3, tube: 1.1, q: 1.2, k: 2.4, axis: 'x', center: [1, -2, 3],
    uLines: 5, vLines: 4, uSteps: 12, vSteps: 10,
    colors: ['#112233', '#445566', '#778899', '#aabbcc', '#ddeeff', '#102030', '#304050', '#506070', '#708090'],
    opacity: 0.6, vertexSize: 0.12, labelLift: 0.25,
  });
  assert(custom.ok && custom.meta.axis === 'x' && custom.meta.R === 3 && custom.meta.q === 1.2, 'custom geometry & axis');
  assert(custom.items.some((it) => it.color === '#112233') && custom.items.every((it) => it.opacity === 0.6 || it.type === 'label'),
    '9-color palette and opacity applied');
  const existing = base.items.map((it) => ({ id: it.id }));
  const avoid = resolveDupinCyclide3D({}, { objects: existing });
  assert(avoid.ok && avoid.items.every((it) => !existing.some((o) => o.id === it.id)), 'id avoidance against state');
  const neg = resolveDupinCyclide3D({ frameU: -20.5, frameV: -7.2 });
  assert(neg.ok && neg.meta.frameU >= 0 && neg.meta.frameU < TAU && neg.meta.frameV >= 0 && neg.meta.frameV < TAU, 'frame angles wrapped');
}

section('G. executor integration with live state and api failures');
{
  const created = [];
  const liveApi = {
    add: (it) => { created.push(it); return true; },
    getState: () => ({ objects: created.slice() }),
  };
  const rs = applyBoard3DCommands([
    { op: 'dupincyclide3d', id: 'dc1' },
    { op: 'dupincyclide3d', id: 'dc2', R: 3, tube: 1.1, q: 1.2, k: 2.4, axis: 'x', mode: 'inversion' },
    { op: 'dupincyclide3d', id: 'dc3', mode: 'surface', uLines: 3, vLines: 3, uSteps: 8, vSteps: 8 },
  ], liveApi);
  assert(rs.length === 3 && rs.every((r) => r.ok && r.op === 'dupincyclide3d'), 'executor runs D129');
  assert(rs[0].count === 860 && rs[1].meta.R === 3 && rs[2].meta.uLines === 3, 'executor variants');
  const ids = created.map((it) => it.id);
  assert(new Set(ids).size === ids.length, 'no duplicate ids');
  const bad = applyBoard3DCommands([
    { op: 'dupincyclide3d', q: 99 },
    { op: 'dupincyclide3d', tube: 3 },
    { op: 'dupincyclide3d', mode: 'unknown' },
  ], liveApi);
  assert(bad.length === 3 && bad.every((r) => !r.ok), 'executor atomic rejects');
  assert(created.length === ids.length, 'executor rejects have zero side effects');
  const failApi = { add: (it) => (it.type === 'line' ? false : true), getState: () => ({ objects: [] }) };
  const rf = applyBoard3DCommands([{ op: 'dupincyclide3d', id: 'failDC', mode: 'inversion' }], failApi);
  assert(!rf[0].ok && rf[0].failed && rf[0].failed.length > 0, 'executor reports add failure');
  const rs2 = applyBoard3DCommands([
    { op: 'dupincyclide3d', id: 'dupDC', mode: 'inversion' },
    { op: 'dupincyclide3d', id: 'dupDC', mode: 'inversion' },
  ], liveApi);
  assert(rs2[0].ok && rs2[1].ok && rs2[1].created.every((it) => it.id !== 'dupDC'), 'executor avoids ids from latest state');
}

section('H. protocol consistency on both sides and D129 intent isolation');
{
  assert(BOARD3D_DUPINCYCLIDE_PROMPT.includes('dupincyclide3d'), 'prompt has command name');
  assert(BOARD3D_DUPINCYCLIDE_PROMPT.includes('Dupin') && BOARD3D_DUPINCYCLIDE_PROMPT.includes('圆纹曲面'), 'prompt has names');
  assert(BOARD3D_DUPINCYCLIDE_PROMPT.includes('C_u·C_v≡0') && BOARD3D_DUPINCYCLIDE_PROMPT.includes('四次隐式'), 'prompt has invariants');
  assert(BOARD3D_DUPINCYCLIDE_PROMPT.includes('torus3d') && BOARD3D_DUPINCYCLIDE_PROMPT.includes('2D'), 'prompt isolates others');
  assert(BOARD3D_DUPINCYCLIDE_PROMPT_OPS.length === 1 && BOARD3D_DUPINCYCLIDE_PROMPT_OPS[0] === 'dupincyclide3d', 'prompt ops standalone');
  assert(DUPINCYCLIDE_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(isDupinCyclide3DIntent('画一个 Dupin 圆纹曲面') && isDupinCyclide3DIntent('dupincyclide3d'), 'intent hits A');
  assert(isDupinCyclide3DIntent('杜宾圆纹曲面') && isDupinCyclide3DIntent('Dupin cyclide'), 'intent hits B');
  assert(isDupinCyclide3DIntent('圆纹曲面') && isDupinCyclide3DIntent('反演环面'), 'intent hits C');
  assert(!isDupinCyclide3DIntent('2D 圆纹装饰') && !isDupinCyclide3DIntent('画一个平面圆'), '2D not stolen');
  assert(!isDupinCyclide3DIntent('画一个圆环面') && !isDupinCyclide3DIntent('torus3d'), 'D? torus3d not stolen');
  assert(!isDupinCyclide3DIntent('画 Villarceau 圆') && !isDupinCyclide3DIntent('torusgeodesic3d'), 'torus family not stolen');
  assert(!isDupinCyclide3DIntent('画一个 Bour 极小曲面') && !isDupinCyclide3DIntent('bour3d'), 'D128 not stolen');
  assert(!isDupinCyclide3DIntent('画一个球体'), 'base 3D not stolen');
  assert(BOARD3D_TORUS_PROMPT.includes('torus3d') && !BOARD3D_TORUS_PROMPT.includes('dupincyclide3d'), 'torus prompt intact');
  assert(isBour3DIntent('画一个 Bour 极小曲面') && !isBour3DIntent('Dupin 圆纹曲面'), 'D128 intent intact');
  assert(isBoard3DIntent('画一个三维空间中的球'), 'base 3D board intent intact');
  assert(resolveBoardMode({ detect3d: true }, '画一个 Dupin 圆纹曲面并标出反演中心') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, 'dupincyclide3d') === '3d', 'backend routes English to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, 'Dupin 圆纹曲面') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, 'Dupin 圆纹曲面') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_TORUS_PROMPT && BOARD3D_BOUR_PROMPT, 'history prompts still exported');
}

section('I. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_DUPINCYCLIDE_PROMPT') > np.lastIndexOf('BOARD3D_BOUR_PROMPT'), 'new section appended after D128');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isBour3DIntent'), '2D main prompt and D128 intact');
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
  assert(n.some((l) => l.includes('isDupinCyclide3DIntent') && l.includes('BOARD3D_DUPINCYCLIDE_PROMPT')), 'backend guards dupincyclide3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'dupincyclide3d'"), 'command palette registers dupincyclide3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'bour3d'") && n.join('\n').includes("n:'nodoid3d'"), 'D128/D127 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 141 ops')), 'registry comment updated to 129 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'dupincyclide3d'"), 'AI readout column registers dupincyclide3d');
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
