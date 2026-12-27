/**
 * Boy's surface / Bryant–Kusner parametrization (boysurface3d · D121) headless regression.
 * Run: node tests/board3d_boy.mjs
 */
import {
  BOARD3D_BOY_PROMPT, BOARD3D_BOY_PROMPT_OPS,
  BOY_INTENT_RE, isBoy3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_ROMANSURFACE_PROMPT, isRomanSurface3DIntent,
  BOARD3D_CONJ_ENNEPER_PROMPT, isConjugateEnneper3DIntent,
  BOARD3D_KLEINBOTTLE_PROMPT, isKleinBottle3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_BOY_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  BOY_POLE_RADIUS, BOY_POLE_RADIUS_REF, BOY_WILLMORE_TARGET, BOY_GAUSS_BONNET_TARGET,
  BOY_AREA_REF, BOY_BOUNDARY_LENGTH_REF,
  BOY_A_DEFAULT, BOY_A_MIN, BOY_A_MAX,
  BOY_RADIAL_LINES_DEFAULT, BOY_RADIAL_LINES_MIN, BOY_RADIAL_LINES_MAX,
  BOY_RING_LINES_DEFAULT, BOY_RING_LINES_MIN, BOY_RING_LINES_MAX,
  BOY_RADIAL_STEPS_DEFAULT, BOY_RADIAL_STEPS_MIN, BOY_RADIAL_STEPS_MAX,
  BOY_RING_STEPS_DEFAULT, BOY_RING_STEPS_MIN, BOY_RING_STEPS_MAX,
  BOY_QUAD_LO, BOY_QUAD_HI, BOY_DIFF_H,
  BOY_CHECK_RINGS, BOY_CHECK_ANGLES, BOY_POLE_PROBE_EPS,
  BOY_CONFORMAL_TOL, BOY_INVARIANT_TOL,
  BOY_MODE_DEFAULT, BOY_MODES, BOY_AXES, BOY_COLORS,
  BOY_VERTEX_SIZE_DEFAULT, BOY_VERTEX_SIZE_MIN, BOY_VERTEX_SIZE_MAX,
  BOY_LABEL_LIFT_DEFAULT, BOY_FRAME_RHO_DEFAULT, BOY_FRAME_THETA_DEFAULT,
  BOY_FRAME_SCALE_DEFAULT, BOY_FRAME_SCALE_MIN, BOY_FRAME_SCALE_MAX,
  num, boyUnitPoint, boyPoint, boyDenominatorSq, boyMetricFD, boyCurvatureFD,
  boyPoleSpecs, boyInvolutionResidual, boyBoundaryResidual, boySymmetryResidual,
  boyBoundaryLength, boyPolarIntegrals, boyGeometry, resolveBoySurface3D,
} from '../js/board3d-boy.js';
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
const vecApprox = (x, b, eps = 2e-3) =>
  Array.isArray(x) && x.length === 3 && x.every((v, i) => approx(v, b[i], eps));
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};
const dot3 = (x, b) => x[0] * b[0] + x[1] * b[1] + x[2] * b[2];
const norm3 = (x) => Math.hypot(x[0], x[1], x[2]);
const sub3 = (x, b) => [x[0] - b[0], x[1] - b[1], x[2] - b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const PI = Math.PI, TAU = 2 * PI, SQ3 = Math.sqrt(3);

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 125 && BOARD3D_ALL_CMDS[120] === 'boysurface3d', 'registry 121, last = boysurface3d');
assert(BOARD3D_ALL_CMDS[119] === 'conjugateenneper3d' && BOARD3D_ALL_CMDS[118] === 'toruslink3d' && BOARD3D_ALL_CMDS[117] === 'villarceau3d', 'history tail intact, append only');
assert(BOARD3D_ALL_CMDS[113] === 'romansurface3d' && BOARD3D_ALL_CMDS[112] === 'kleinbottle3d' && BOARD3D_ALL_CMDS[108] === 'enneper3d', 'RP2/nonorientable ancestors intact');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_BOY_OPS.length === 1 && BOARD3D_BOY_OPS[0] === 'boysurface3d', 'new op standalone group');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('boysurface3d')), 'new op not in frozen prefixes');
assert(approx(BOY_POLE_RADIUS, BOY_POLE_RADIUS_REF, 1e-9), 'pole radius r = cbrt((3−√5)/2)');
assert(approx(BOY_WILLMORE_TARGET, 12 * PI, 1e-12) && approx(BOY_GAUSS_BONNET_TARGET, 2 * PI, 1e-12), 'exact Willmore 12π and Gauss–Bonnet 2π');
assert(approx(BOY_AREA_REF, 29.40104, 1e-5) && approx(BOY_BOUNDARY_LENGTH_REF, 13.48666, 1e-5), 'area and boundary length references');
assert(BOY_A_DEFAULT === 1 && BOY_A_MIN === 0.2 && BOY_A_MAX === 5, 'a default and bounds');
assert(BOY_RADIAL_LINES_DEFAULT === 12 && BOY_RADIAL_LINES_MIN === 4 && BOY_RADIAL_LINES_MAX === 36, 'radialLines default and bounds');
assert(BOY_RING_LINES_DEFAULT === 7 && BOY_RING_LINES_MIN === 3 && BOY_RING_LINES_MAX === 25, 'ringLines default and bounds');
assert(BOY_RADIAL_STEPS_DEFAULT === 24 && BOY_RADIAL_STEPS_MIN === 8 && BOY_RADIAL_STEPS_MAX === 72, 'radialSteps default and bounds');
assert(BOY_RING_STEPS_DEFAULT === 36 && BOY_RING_STEPS_MIN === 12 && BOY_RING_STEPS_MAX === 96, 'ringSteps default and bounds');
assert(BOY_QUAD_LO === 64 && BOY_QUAD_HI === 128 && BOY_DIFF_H === 1e-4, 'quadrature and diff constants');
assert(BOY_CHECK_RINGS === 6 && BOY_CHECK_ANGLES === 8 && BOY_POLE_PROBE_EPS === 1e-5, 'check grid and pole probe');
assert(BOY_CONFORMAL_TOL === 1e-4 && BOY_INVARIANT_TOL === 2e-3, 'tolerances');
assert(BOY_MODE_DEFAULT === 'both' && BOY_MODES.join('-') === 'both-surface-symmetry-singular', 'mode enum');
assert(BOY_AXES.join('') === 'xyz' && BOY_COLORS.length === 9, 'axes and 9 colors');
assert(Object.isFrozen(BOY_MODES) && Object.isFrozen(BOY_AXES) && Object.isFrozen(BOY_COLORS), 'enums frozen');
assert(BOY_VERTEX_SIZE_DEFAULT === 0.09 && BOY_VERTEX_SIZE_MIN === 0.01 && BOY_VERTEX_SIZE_MAX === 1, 'vertex size default and bounds');
assert(BOY_LABEL_LIFT_DEFAULT === 0.15, 'label lift default');
assert(BOY_FRAME_RHO_DEFAULT === 0.5 && BOY_FRAME_THETA_DEFAULT === 0.4, 'frame defaults');
assert(BOY_FRAME_SCALE_DEFAULT === 0.6 && BOY_FRAME_SCALE_MIN === 0.1 && BOY_FRAME_SCALE_MAX === 3, 'frame scale bounds');
assert(num('1.5') === 1.5 && num('abc') === null, 'num()');

section('B. Bryant–Kusner core, RP² involution, boundary gluing and 3-fold symmetry');
assert(vecApprox(boyUnitPoint(0, 0), [0, 0, -2], 1e-12), 'P(0) = (0,0,−2)');
assert(vecApprox(boyPoint(2, 0, 0), [0, 0, -4], 1e-12), 'scaling a=2');
assert(vecApprox(boyPoint(1, 1, 0), boyUnitPoint(1, 0), 1e-12), 'unit disk boundary');
assert(vecApprox(boyPoint(1, 1 / Math.SQRT2, 1 / Math.SQRT2), boyUnitPoint(1 / Math.SQRT2, 1 / Math.SQRT2), 1e-12), 'boundary diagonal');
const poles = boyPoleSpecs();
assert(poles.length === 3, 'three triple-point preimages');
for (let k = 0; k < 3; k++) {
  const pk = poles[k];
  assert(pk.k === k && approx(pk.rho, BOY_POLE_RADIUS, 1e-12), `pole ${k} radius`);
  assert(approx(pk.theta, TAU * k / 3, 1e-12), `pole ${k} angle`);
  assert(boyDenominatorSq(pk.u, pk.v) < 1e-28, `D(w_${k}) = 0`);
  assert(boyUnitPoint(pk.u, pk.v) === null, `boyUnitPoint rejects pole ${k}`);
  for (const eps of [1e-4, 1e-5, 1e-6]) {
    const q = boyUnitPoint(pk.u + eps, pk.v);
    assert(q && norm3(q) < 3.5 * eps && norm3(q) > 3.3 * eps, `P(w_${k}+${eps})→O linearly`);
  }
}
for (let i = 0; i < 12; i++) {
  const rho = 0.15 + 0.75 * (i + 0.5) / 12, th = 0.37 + i * 0.53;
  const u = rho * Math.cos(th), v = rho * Math.sin(th);
  assert(boyInvolutionResidual(u, v) < 1e-12, `involution P(w)=P(−1/w*) #${i}`);
  assert(boyInvolutionResidual(-u, -v) < 1e-12, `involution mirrored #${i}`);
}
for (let j = 0; j < 32; j++) {
  assert(boyBoundaryResidual(TAU * (j + 0.5) / 32) < 1e-12, `boundary antipodal P(e^{iθ})=P(−e^{iθ}) #${j}`);
}
for (let i = 0; i < 24; i++) {
  const rho = 0.15 + 0.8 * (i + 0.5) / 24, th = 0.41 + i * 0.71;
  const u = rho * Math.cos(th), v = rho * Math.sin(th);
  assert(boySymmetryResidual(u, v) < 1e-12, `3-fold symmetry P(ζw)=R_z(−120°)P(w) #${i}`);
  const p0 = boyUnitPoint(u, v), z2 = rho * Math.cos(th + 4 * PI / 3), w2 = rho * Math.sin(th + 4 * PI / 3);
  const p2 = boyUnitPoint(z2, w2);
  assert(vecApprox(p2, [(-0.5 * p0[0] - SQ3 / 2 * p0[1]), (SQ3 / 2 * p0[0] - 0.5 * p0[1]), p0[2]], 1e-12), `P(ζ²w)=R_z(+120°)P(w) #${i}`);
  assert(approx(p2[2], p0[2], 1e-12) && approx(norm3(p2), norm3(p0), 1e-12), `z and radius invariant under ζ #${i}`);
}
assert(approx(boyBoundaryLength(), BOY_BOUNDARY_LENGTH_REF, 1e-5), 'Möbius boundary curve length');

section('C. conformal metric, immersion regularity and FD curvature structure');
for (let i = 0; i < BOY_CHECK_RINGS; i++) {
  const rho = 0.18 + 0.72 * (i + 0.5) / BOY_CHECK_RINGS;
  for (let j = 0; j < BOY_CHECK_ANGLES; j++) {
    const th = TAU * (j + 0.5) / BOY_CHECK_ANGLES;
    const u = rho * Math.cos(th), v = rho * Math.sin(th);
    if (poles.some((pk) => Math.hypot(u - pk.u, v - pk.v) < 0.14)) continue;
    const fr = boyCurvatureFD(u, v), coarse = boyCurvatureFD(u, v, 2 * BOY_DIFF_H);
    const me = boyMetricFD(u, v);
    assert(me && fr, `frame defined at (${u.toFixed(2)},${v.toFixed(2)})`);
    assert(Math.abs(fr.E - fr.G) / fr.E < BOY_CONFORMAL_TOL, `conformal E=G #${i}_${j}`);
    assert(Math.abs(fr.F) / fr.E < BOY_CONFORMAL_TOL, `conformal F=0 #${i}_${j}`);
    assert(Math.abs(fr.det - fr.E * fr.G) / (fr.E * fr.G) < BOY_CONFORMAL_TOL, `det=E² #${i}_${j}`);
    assert(approx(norm3(fr.N), 1, 1e-12), `unit normal #${i}_${j}`);
    assert(Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu) < 1e-10, `N⊥Pu #${i}_${j}`);
    assert(Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv) < 1e-10, `N⊥Pv #${i}_${j}`);
    assert(Math.abs(fr.dA / Math.sqrt(fr.E * fr.G) - 1) < 1e-8, `no pinch: |Pu×Pv|/√(EG)=1 #${i}_${j}`);
    assert(Math.abs(me.E - fr.E) / fr.E < 1e-12, `metricFD and curvatureFD consistent #${i}_${j}`);
    assert(Math.abs(coarse.E - fr.E) / fr.E < 1e-3, `FD step stability E #${i}_${j}`);
    assert(Math.abs(coarse.H - fr.H) < 5e-3 && Math.abs(coarse.K - fr.K) < 5e-2, `FD step stability H/K #${i}_${j}`);
    const disc = Math.max(0, fr.H * fr.H - fr.K);
    const k1 = fr.H + Math.sqrt(disc), k2 = fr.H - Math.sqrt(disc);
    assert(approx((k1 + k2) / 2, fr.H, 1e-12), `k1+k2=2H #${i}_${j}`);
    assert(approx(k1 * k2, fr.K, 1e-9), `k1k2=K #${i}_${j}`);
    assert(fr.H * fr.H - fr.K >= -1e-12, `real principal curvatures #${i}_${j}`);
    assert(vecApprox(fr.P, boyUnitPoint(u, v), 1e-12), `P agreement #${i}_${j}`);
  }
}

section('D. global invariants: area, Gauss–Bonnet 2π and Willmore 12π');
const lo = boyPolarIntegrals(BOY_QUAD_LO);
const hi = boyPolarIntegrals(BOY_QUAD_HI);
const rich = (a, b) => (4 * b - a) / 3;
assert(lo && hi && lo.nR === 64 && lo.nT === 128 && hi.nR === 128 && hi.nT === 256, 'two-level polar quadrature');
assert(approx(hi.area, BOY_AREA_REF, 1e-3), `area ${hi.area} ≈ ${BOY_AREA_REF}`);
assert(approx(rich(lo.area, hi.area), BOY_AREA_REF, 1e-4), 'Richardson area');
assert(Math.abs(rich(lo.area, hi.area) - BOY_AREA_REF) < Math.abs(hi.area - BOY_AREA_REF), 'Richardson improves area');
assert(approx(hi.totalK, BOY_GAUSS_BONNET_TARGET, 1e-3), `Gauss–Bonnet ∫K dA=${hi.totalK}`);
assert(approx(rich(lo.totalK, hi.totalK), BOY_GAUSS_BONNET_TARGET, 1e-4), 'Richardson Gauss–Bonnet = 2π');
assert(Math.abs(rich(lo.totalK, hi.totalK) - BOY_GAUSS_BONNET_TARGET) < Math.abs(hi.totalK - BOY_GAUSS_BONNET_TARGET), 'Richardson improves Gauss–Bonnet');
assert(approx(hi.willmore, BOY_WILLMORE_TARGET, 1e-3), `Willmore ∫H² dA=${hi.willmore}`);
assert(approx(rich(lo.willmore, hi.willmore), BOY_WILLMORE_TARGET, 1e-4), 'Richardson Willmore = 12π');
assert(Math.abs(rich(lo.willmore, hi.willmore) - BOY_WILLMORE_TARGET) < Math.abs(hi.willmore - BOY_WILLMORE_TARGET), 'Richardson improves Willmore');
assert(hi.hMin < -1.6 && hi.hMax > 1.9 && hi.hMin >= -1.67 && hi.hMax <= 1.93, 'H sample range');
assert(hi.kMin < -53 && hi.kMax > 2.2 && hi.kMax < 2.26, 'K sample range (negative near poles, positive on lobes)');
assert(boyPolarIntegrals(16).nR === 16 && boyPolarIntegrals(16, 48).nT === 48, 'quadrature parameter override');

section('E. pure geometry solver, axis/scale invariance and atomic dirty-input rejection');
const g0 = boyGeometry({});
assert(g0.ok === true, 'default geometry ok');
assert(approx(g0.area, BOY_AREA_REF, 1e-4) && approx(g0.totalCurvature, 2 * PI, 1e-4) && approx(g0.willmore, 12 * PI, 1e-4), 'geometry invariants');
assert(g0.checks.conformalErr < BOY_CONFORMAL_TOL && g0.checks.willmoreErr < BOY_INVARIANT_TOL, 'geometry checks within tolerances');
for (const axis of ['x', 'y', 'z']) {
  const g = boyGeometry({ axis, a: 1.5, center: [1, -2, 3] });
  assert(g.ok === true, `axis=${axis} with scale and offset`);
  assert(approx(g.area, BOY_AREA_REF, 1e-4), `unit area invariant for axis=${axis}`);
  assert(approx(g.totalCurvature, 2 * PI, 1e-4), `Gauss–Bonnet invariant for axis=${axis}`);
  assert(approx(g.willmore, 12 * PI, 1e-4), `Willmore invariant for axis=${axis}`);
  assert(approx(g.boundaryLength, BOY_BOUNDARY_LENGTH_REF, 1e-4), `unit boundary length invariant for axis=${axis}`);
  const meta = resolveBoySurface3D({ axis, a: 1.5, center: [1, -2, 3] }).meta;
  assert(approx(meta.area, BOY_AREA_REF * 2.25, 1e-3), `meta area scales a² for axis=${axis}`);
  assert(approx(meta.boundaryLength, BOY_BOUNDARY_LENGTH_REF * 1.5, 1e-3), `meta boundary length scales a for axis=${axis}`);
}
const dirty = [
  { a: 0 }, { a: 0.19 }, { a: 5.01 }, { a: 'abc' }, { a: null }, { a: NaN }, { a: Infinity },
  { axis: 'w' }, { axis: 1 }, { axis: null },
  { center: [0, 0] }, { center: [0, 0, 'x'] }, { center: null }, { center: 'center' },
  { mode: 'wire' }, { mode: 2 }, { mode: null },
  { radialLines: 3 }, { radialLines: 37 }, { radialLines: 12.5 }, { radialLines: 'four' },
  { ringLines: 2 }, { ringLines: 26 }, { ringLines: 7.2 },
  { radialSteps: 7 }, { radialSteps: 73 }, { radialSteps: 24.1 },
  { ringSteps: 11 }, { ringSteps: 97 }, { ringSteps: 36.5 },
];
for (const c of dirty) {
  const r = resolveBoySurface3D(c);
  assert(r.ok === false && typeof r.error === 'string', `dirty geometry rejected: ${JSON.stringify(c)}`);
}
const dirty2 = [
  { opacity: 'bad' }, { surfaceColor: 'red' }, { boundaryColor: 12 }, { symmetryColor: '#gggggg' },
  { axisColor: '' }, { frameColor: '#12345' }, { pointColor: null }, { labelColor: '#' },
  { centerColor: {} }, { poleColor: true }, { colors: 'x' }, { colors: ['#fff'] },
  { colors: Array(9).fill(0) },
  { vertexSize: 0 }, { vertexSize: 1.01 }, { vertexSize: 's' },
  { labelLift: -0.1 }, { labelLift: 5.1 }, { labelLift: null },
  { frameScale: 0.09 }, { frameScale: 3.01 }, { frameScale: 'f' },
  { frameRho: 0.04 }, { frameRho: 0.99 }, { frameRho: 'r' },
  { frameTheta: -0.1 }, { frameTheta: TAU + 0.1 }, { frameTheta: 't' },
  { frameRho: BOY_POLE_RADIUS, frameTheta: 0 },
  { asSurface: 'yes' }, { asTriple: 1 }, { asFrame: 1 }, { asLabels: null }, { asReadouts: [] },
  { id: 'bad id' }, { id: '中文' }, { id: '' }, { id: 7 },
];
for (const c of dirty2) {
  const r = resolveBoySurface3D(c);
  assert(r.ok === false && typeof r.error === 'string', `dirty style/flags rejected: ${JSON.stringify(c)}`);
}
for (const bad of [null, undefined, [], 42, 'boysurface3d', true]) {
  assert(resolveBoySurface3D(bad).ok === false, `non-object command rejected: ${String(bad)}`);
}
for (const c of [null, [], 5, 'x']) {
  assert(boyGeometry(c).ok === false, `boyGeometry rejects ${String(c)}`);
}
{
  const frozen = Object.freeze({ op: 'boysurface3d', a: 1.2, center: Object.freeze([1, 2, 3]), colors: Object.freeze(['#38bdf8', '#f59e0b', '#22c55e', '#e11d48', '#7c3aed', '#64748b', '#222222', '#0ea5e9', '#d97706']) });
  const snap = JSON.stringify(frozen);
  const r = resolveBoySurface3D(frozen, { objects: [] });
  assert(r.ok === true && JSON.stringify(frozen) === snap, 'frozen cmd untouched');
}

section('F. items, modes, style and state id avoidance');
{
  const r = resolveBoySurface3D({}, { objects: [] });
  assert(r.ok === true, 'default resolve ok');
  assert(r.items.length === 700 && r.meta.segmentCount === 688 && r.meta.pointCount === 3 && r.meta.labelCount === 9, 'default 700 items = 688 lines + 3 points + 9 labels');
  assert(r.meta.itemCount === 700 && new Set(r.items.map((it) => it.id)).size === 700, 'all ids unique');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), 'only line/point/label');
  assert(r.items.every((it) => /^[A-Za-z0-9_-]{1,64}$/.test(it.id)), 'valid ids');
  assert(r.items.every((it) => it.color && typeof it.color === 'string'), 'all items colored');
  assert(r.items.every((it) => it.pos.length === 3 && it.rot.length === 3 && it.scale.length === 3), 'all transforms present');
  assert(r.items.filter((it) => it.type === 'line').every((it) => [it.p.x1, it.p.y1, it.p.z1, it.p.x2, it.p.y2, it.p.z2].every(Number.isFinite)), 'all endpoints finite');
  assert(r.items.filter((it) => it.type === 'point').every((it) => Number.isFinite(it.p.s)), 'all point sizes finite');
  assert(r.items.every((it) => it.opacity >= 0.1 && it.opacity <= 1), 'opacity clamped');
  const expected = { radialLines: 12, ringLines: 7, radialSteps: 24, ringSteps: 36, poleRadius: r4(BOY_POLE_RADIUS), triplePointCount: 1, pinchPointCount: 0 };
  assert(r.meta.radialLines === expected.radialLines && r.meta.ringLines === expected.ringLines, 'meta grid counts');
  assert(r.meta.triplePointCount === 1 && r.meta.pinchPointCount === 0, 'meta singular structure');
  assert(approx(r.meta.willmore, 12 * PI, 1e-3) && approx(r.meta.totalCurvature, 2 * PI, 1e-3), 'meta invariants');
  assert(r.meta.surfaceColor === BOY_COLORS[0] && r.meta.labelColor === BOY_COLORS[7], 'meta default colors');
}
function r4(x) { return Math.round(x * 1e4) / 1e4; }
for (const mode of BOY_MODES) {
  const r = resolveBoySurface3D({ mode });
  assert(r.ok === true && r.items.length > 0, `mode=${mode} resolve ok`);
  const nLine = r.items.filter((it) => it.type === 'line').length;
  const nPoint = r.items.filter((it) => it.type === 'point').length;
  const nLabel = r.items.filter((it) => it.type === 'label').length;
  assert(r.meta.segmentCount === nLine && r.meta.pointCount === nPoint && r.meta.labelCount === nLabel, `mode=${mode} meta counts consistent`);
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, `mode=${mode} ids unique`);
}
{
  const surfOnly = resolveBoySurface3D({ mode: 'surface' });
  const both = resolveBoySurface3D({ mode: 'both' });
  assert(surfOnly.meta.segmentCount === 540 && surfOnly.meta.labelCount === 0, 'surface mode = 540 grid lines only');
  assert(both.meta.segmentCount > surfOnly.meta.segmentCount, 'both mode superset');
  const custom = resolveBoySurface3D({ asSurface: false, asBoundary: true, asSymmetry: false, asTriple: true, asFrame: false, asPoints: false, asLabels: false, asReadouts: false });
  assert(custom.ok && custom.meta.segmentCount === 36 && custom.meta.pointCount === 2 && custom.meta.labelCount === 0, 'explicit flags override mode');
  const colors = ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888', '#999999'];
  const styled = resolveBoySurface3D({ colors, opacity: 0.4, surfaceColor: '#abcdef', vertexSize: 0.2, labelLift: 0.3, frameScale: 0.9, frameRho: 0.42, frameTheta: 0.8 });
  assert(styled.ok && styled.meta.surfaceColor === '#abcdef' && styled.meta.opacity === 0.4, 'custom color and opacity');
  assert(styled.items.filter((it) => it.type === 'line').every((it) => it.color === '#abcdef' || it.opacity === 0.4), 'style propagates');
  const live = { objects: [{ id: 'boysurface3d' }, { id: 'boysurface3d_mr_0_0' }] };
  const dup = resolveBoySurface3D({ id: 'boysurface3d' }, live);
  assert(dup.ok && dup.items.every((it) => it.id !== 'boysurface3d' && it.id !== 'boysurface3d_mr_0_0'), 'state id avoidance');
  assert(live.objects.length === 2, 'state not mutated');
}

section('G. executor integration');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'boysurface3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'boysurface3d' && rs[0].ok === true, 'executor accepts boysurface3d');
  assert(rs[0].count === 700 && rs[0].created.length === 700 && rs[0].meta.itemCount === 700, 'executor count and meta');
  const rsBad = applyBoard3DCommands([{ op: 'boysurface3d', a: 0 }], api);
  assert(rsBad[0].ok === false && typeof rsBad[0].error === 'string', 'executor rejects dirty a');
  const small = { mode: 'surface', radialLines: 4, ringLines: 3, radialSteps: 8, ringSteps: 12 };
  const rsFail = applyBoard3DCommands([{ op: 'boysurface3d', ...small }], { add: () => false, getState: () => ({}) });
  assert(rsFail[0].ok === false && rsFail[0].failed.length > 0, 'executor reports per-item failures');
  const rsOld = applyBoard3DCommands([{ op: 'romansurface3d', mode: 'surface', uLines: 2, vLines: 4, uSteps: 6, vSteps: 8 }], api);
  assert(rsOld[0].ok === true && rsOld[0].op === 'romansurface3d', 'D114 romansurface3d still works in parallel');
  const rsOld2 = applyBoard3DCommands([{ op: 'conjugateenneper3d', mode: 'surface', ringLines: 3, ringSteps: 8, radialLines: 4, radialSteps: 4 }], api);
  assert(rsOld2[0].ok === true && rsOld2[0].op === 'conjugateenneper3d', 'D120 conjugateenneper3d still works in parallel');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const rs2 = applyBoard3DCommands([{ op: 'boysurface3d', id: 'dup121', ...small }, { op: 'boysurface3d', id: 'dup121', ...small }], liveApi);
  assert(rs2[0].ok === true && rs2[1].ok === true && rs2[1].created.every((it) => it.id !== 'dup121'), 'executor avoids ids from latest state');
  const ids = [...rs2[0].created, ...rs2[1].created].map((i) => i.id);
  assert(new Set(ids).size === ids.length, 'no duplicate ids across sequential commands');
}

section('H. protocol consistency on both sides and D121 intent isolation');
{
  assert(BOARD3D_BOY_PROMPT.includes('boysurface3d'), 'prompt has command name');
  assert(BOARD3D_BOY_PROMPT.includes('Boy 曲面') && BOARD3D_BOY_PROMPT.includes('Bryant–Kusner'), 'prompt has names');
  assert(BOARD3D_BOY_PROMPT.includes('w⁶+√5 w³−1') && BOARD3D_BOY_PROMPT.includes('P(w)=P(−1/w*)'), 'prompt has parametrization and involution');
  assert(BOARD3D_BOY_PROMPT.includes('唯一三重点') && BOARD3D_BOY_PROMPT.includes('Willmore') && BOARD3D_BOY_PROMPT.includes('12π'), 'prompt has triple point and Willmore');
  assert(BOARD3D_BOY_PROMPT.includes('romansurface3d') && BOARD3D_BOY_PROMPT.includes('kleinbottle3d') && BOARD3D_BOY_PROMPT.includes('2D'), 'prompt isolates other commands and 2D');
  assert(BOARD3D_BOY_PROMPT_OPS.length === 1 && BOARD3D_BOY_PROMPT_OPS[0] === 'boysurface3d', 'prompt ops standalone');
  assert(BOY_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(isBoy3DIntent('画一个 Boy 曲面') && isBoy3DIntent("Boy's surface"), 'intent hits A');
  assert(isBoy3DIntent('鲍伊曲面') && isBoy3DIntent('博伊曲面') && isBoy3DIntent('boysurface3d'), 'intent hits B');
  assert(isBoy3DIntent('Bryant–Kusner 参数化') && isBoy3DIntent('RP2 上 Willmore 能量 12π'), 'intent hits C');
  assert(!isBoy3DIntent('画一个罗马曲面') && !isBoy3DIntent('romansurface3d'), 'Roman surface stays D114');
  assert(!isBoy3DIntent('画一个克莱因瓶') && !isBoy3DIntent('画一个莫比乌斯带'), 'Klein/Mobius not stolen');
  assert(!isBoy3DIntent('画一个共轭恩内佩尔面') && !isBoy3DIntent('画一个环面链环'), 'D120/D119 not stolen');
  assert(!isBoy3DIntent('2D 抛物线') && !isBoy3DIntent('平面圆'), '2D not stolen');
  assert(isRomanSurface3DIntent('画一个罗马曲面') && !isRomanSurface3DIntent('画一个 Boy 曲面'), 'D114 intent intact');
  assert(isConjugateEnneper3DIntent('画一个共轭恩内佩尔面') && !isConjugateEnneper3DIntent('画一个 Boy 曲面'), 'D120 intent intact');
  assert(isKleinBottle3DIntent('画一个克莱因瓶') && !isKleinBottle3DIntent('画一个 Boy 曲面'), 'D113 intent intact');
  assert(isBoard3DIntent('画一个三维空间中的球'), 'base 3D board intent intact');
  assert(resolveBoardMode({ detect3d: true }, '画一个 Boy 曲面') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, 'Willmore 能量 12π 的 RP² 曲面') === '3d', 'backend routes Willmore to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, 'Boy 曲面') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, 'Boy 曲面') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_ROMANSURFACE_PROMPT && BOARD3D_CONJ_ENNEPER_PROMPT && BOARD3D_KLEINBOTTLE_PROMPT, 'history prompts still exported');
}

section('I. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_BOY_PROMPT') > np.lastIndexOf('BOARD3D_CONJ_ENNEPER_PROMPT'), 'new section appended after D120');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isRomanSurface3DIntent'), '2D main prompt and D114 intact');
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
  assert(n.some((l) => l.includes('isBoy3DIntent') && l.includes('BOARD3D_BOY_PROMPT')), 'backend guards boysurface3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'boysurface3d'"), 'command palette registers boysurface3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'conjugateenneper3d'") && n.join('\n').includes("n:'romansurface3d'"), 'D120/D114 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 125 ops')), 'registry comment updated to 121 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'boysurface3d'"), 'AI readout column registers boysurface3d');
}
{
  const ed = read('js/editor.js');
  const cfg = read('js/config.js');
  const wb = read('js/workbench.js');
  assert(ed.includes('@dajiaoai/algeo-sdk') || ed.includes('algeo'), 'editor.js legacy SDK reference intact');
  assert(cfg.includes('appId'), 'config.js appId intact');
  assert(wb.includes('editor.html') || wb.includes('appId'), 'workbench.js legacy route intact');
}

console.log('\npassed ' + passed + ', failed ' + failed);
if (failed > 0) process.exit(1);
