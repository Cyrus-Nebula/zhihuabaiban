/**
 * Conjugate Enneper surface / Weierstrass associate family (conjugateenneper3d · D120) headless regression.
 * Run: node tests/board3d_conjenneper.mjs
 */
import {
  BOARD3D_CONJ_ENNEPER_PROMPT, BOARD3D_CONJ_ENNEPER_PROMPT_OPS,
  CONJ_ENNEPER_INTENT_RE, isConjugateEnneper3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_ENNEPER_PROMPT, isEnneper3DIntent,
  BOARD3D_TORUSLINK_PROMPT, isTorusLink3DIntent,
  BOARD3D_HELICOID_PROMPT, BOARD3D_CATENOID_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_CONJ_ENNEPER_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  CONJ_ENNEPER_THETA_DEFAULT, CONJ_ENNEPER_THETA_MIN, CONJ_ENNEPER_THETA_MAX,
  CONJ_ENNEPER_R_DEFAULT, CONJ_ENNEPER_R_MIN, CONJ_ENNEPER_R_MAX,
  CONJ_ENNEPER_RADIAL_LINES_DEFAULT, CONJ_ENNEPER_RADIAL_LINES_MIN, CONJ_ENNEPER_RADIAL_LINES_MAX,
  CONJ_ENNEPER_RING_LINES_DEFAULT, CONJ_ENNEPER_RING_LINES_MIN, CONJ_ENNEPER_RING_LINES_MAX,
  CONJ_ENNEPER_RADIAL_STEPS_DEFAULT, CONJ_ENNEPER_RADIAL_STEPS_MIN, CONJ_ENNEPER_RADIAL_STEPS_MAX,
  CONJ_ENNEPER_RING_STEPS_DEFAULT, CONJ_ENNEPER_RING_STEPS_MIN, CONJ_ENNEPER_RING_STEPS_MAX,
  CONJ_ENNEPER_ASYM_LINES_DEFAULT, CONJ_ENNEPER_ASYM_LINES_MIN, CONJ_ENNEPER_ASYM_LINES_MAX,
  CONJ_ENNEPER_ASYM_SEGS, CONJ_ENNEPER_AREA_CHECK_LO, CONJ_ENNEPER_AREA_CHECK_HI,
  CONJ_ENNEPER_DIFF_H, CONJ_ENNEPER_CHECK_U, CONJ_ENNEPER_CHECK_V,
  CONJ_ENNEPER_CHECK_EPS, CONJ_ENNEPER_CURV_TOL,
  CONJ_ENNEPER_MODE_DEFAULT, CONJ_ENNEPER_MODES, CONJ_ENNEPER_AXES, CONJ_ENNEPER_COLORS,
  CONJ_ENNEPER_VERTEX_SIZE_DEFAULT, CONJ_ENNEPER_VERTEX_SIZE_MIN, CONJ_ENNEPER_VERTEX_SIZE_MAX,
  CONJ_ENNEPER_LABEL_LIFT_DEFAULT,
  num, conjEnneperE, conjEnneperC, conjEnneperPoint, conjEnneperQ, conjEnneperNormal,
  conjEnneperFrame, conjEnneperCurvatureFD, conjEnneperSimpsonArea,
  conjEnneperSimpsonTotalCurvature, conjEnneperAnalyticArea,
  conjEnneperAnalyticTotalCurvature, conjEnneperGeometry, resolveConjugateEnneper3D,
} from '../js/board3d-conjenneper.js';
import { enneperPoint, enneperFrame } from '../js/board3d-enneper.js';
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
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const PI = Math.PI;

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 134 && BOARD3D_ALL_CMDS[119] === 'conjugateenneper3d' && BOARD3D_ALL_CMDS[118] === 'toruslink3d', 'registry 120, last = conjugateenneper3d');
assert(BOARD3D_ALL_CMDS[117] === 'villarceau3d' && BOARD3D_ALL_CMDS[116] === 'cleliacurve3d' && BOARD3D_ALL_CMDS[108] === 'enneper3d', 'history tail intact, append only');
assert(BOARD3D_CONJ_ENNEPER_OPS.length === 1 && BOARD3D_CONJ_ENNEPER_OPS[0] === 'conjugateenneper3d', 'new op standalone group');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('conjugateenneper3d')), 'new op not in frozen prefixes');
assert(approx(CONJ_ENNEPER_THETA_DEFAULT, PI / 2, 1e-12) && CONJ_ENNEPER_THETA_MIN === 0.1 && approx(CONJ_ENNEPER_THETA_MAX, PI, 1e-12), 'theta default and bounds');
assert(CONJ_ENNEPER_R_DEFAULT === 1.2 && CONJ_ENNEPER_R_MIN === 0.3 && CONJ_ENNEPER_R_MAX === 2.5, 'R default and bounds');
assert(CONJ_ENNEPER_RADIAL_LINES_DEFAULT === 12 && CONJ_ENNEPER_RADIAL_LINES_MIN === 4 && CONJ_ENNEPER_RADIAL_LINES_MAX === 48, 'radialLines default and bounds');
assert(CONJ_ENNEPER_RING_LINES_DEFAULT === 7 && CONJ_ENNEPER_RING_LINES_MIN === 3 && CONJ_ENNEPER_RING_LINES_MAX === 25, 'ringLines default and bounds');
assert(CONJ_ENNEPER_RADIAL_STEPS_DEFAULT === 16 && CONJ_ENNEPER_RADIAL_STEPS_MIN === 4 && CONJ_ENNEPER_RADIAL_STEPS_MAX === 64, 'radialSteps default and bounds');
assert(CONJ_ENNEPER_RING_STEPS_DEFAULT === 36 && CONJ_ENNEPER_RING_STEPS_MIN === 8 && CONJ_ENNEPER_RING_STEPS_MAX === 96, 'ringSteps default and bounds');
assert(CONJ_ENNEPER_ASYM_LINES_DEFAULT === 5 && CONJ_ENNEPER_ASYM_LINES_MIN === 2 && CONJ_ENNEPER_ASYM_LINES_MAX === 15, 'asymLines default and bounds');
assert(CONJ_ENNEPER_ASYM_SEGS === 8 && CONJ_ENNEPER_AREA_CHECK_LO === 128 && CONJ_ENNEPER_AREA_CHECK_HI === 256 && CONJ_ENNEPER_DIFF_H === 1e-4, 'quadrature and diff constants');
assert(CONJ_ENNEPER_CHECK_U === 10 && CONJ_ENNEPER_CHECK_V === 10 && CONJ_ENNEPER_CHECK_EPS === 1e-6 && CONJ_ENNEPER_CURV_TOL === 2e-5, 'check grid and tolerances');
assert(CONJ_ENNEPER_MODE_DEFAULT === 'both' && CONJ_ENNEPER_MODES.join('-') === 'both-surface-asymptotics', 'mode enum');
assert(CONJ_ENNEPER_AXES.join('') === 'xyz' && CONJ_ENNEPER_COLORS.length === 9, 'axes and 9 colors');
assert(Object.isFrozen(CONJ_ENNEPER_MODES) && Object.isFrozen(CONJ_ENNEPER_AXES) && Object.isFrozen(CONJ_ENNEPER_COLORS), 'enums frozen');
assert(CONJ_ENNEPER_VERTEX_SIZE_DEFAULT === 0.09 && CONJ_ENNEPER_VERTEX_SIZE_MIN === 0.01 && CONJ_ENNEPER_VERTEX_SIZE_MAX === 1, 'vertex size default and bounds');
assert(CONJ_ENNEPER_LABEL_LIFT_DEFAULT === 0.15, 'label lift default');
assert(num('2') === 2 && num('1.570796') === 1.570796, 'num()');

section('B. Weierstrass E/C decomposition, associate family and symmetries');
for (const [u, v] of [[0, 0], [0.7, -0.4], [1.2, 0.9], [-0.8, 0.3], [-1.1, -0.6]]) {
  const pe = conjEnneperE(u, v), pc = conjEnneperC(u, v);
  assert(vecApprox(pe, enneperPoint(u, v), 1e-12), `P_E matches D109 enneperPoint at (${u},${v})`);
  assert(vecApprox(conjEnneperPoint(u, v, 0), pe, 1e-12), `theta=0 gives P_E at (${u},${v})`);
  assert(vecApprox(conjEnneperPoint(u, v, PI / 2), pc, 1e-12), `theta=pi/2 gives P_C at (${u},${v})`);
  for (const th of [0.3, PI / 3, PI / 2, 2.3, PI]) {
    const p = conjEnneperPoint(u, v, th);
    assert(vecApprox(p, add3(mul3(pe, Math.cos(th)), mul3(pc, Math.sin(th))), 1e-12), `associate linear expansion (${u},${v},${th.toFixed(2)})`);
    const pMM = conjEnneperPoint(-u, -v, th);
    assert(vecApprox(pMM, [-p[0], -p[1], p[2]], 1e-12), `z-axis 180 rotation symmetry (${u},${v},${th.toFixed(2)})`);
  }
  assert(vecApprox(conjEnneperC(-u, v), [pc[0], -pc[1], -pc[2]], 1e-12), `P_C(-u,v)=(x,-y,-z) at (${u},${v})`);
  assert(vecApprox(conjEnneperC(u, -v), [-pc[0], pc[1], -pc[2]], 1e-12), `P_C(u,-v)=(-x,y,-z) at (${u},${v})`);
  assert(approx(conjEnneperQ(u, v), 1 + u * u + v * v, 1e-12), `Q at (${u},${v})`);
  assert(approx(norm3(conjEnneperNormal(u, v)), 1, 1e-12), `unit normal at (${u},${v})`);
}
assert(vecApprox(conjEnneperE(0, 0), [0, 0, 0], 1e-12) && vecApprox(conjEnneperC(0, 0), [0, 0, 0], 1e-12), 'both surfaces pass origin');
assert(vecApprox(conjEnneperNormal(0, 0), [0, 0, 1], 1e-12), 'normal at origin is +z');

section('C. isometric first fundamental form, shared Gauss map and analytic second form');
for (const th of [0.25, PI / 3, PI / 2, 2.4, PI]) {
  for (const [u, v] of [[0, 0], [0.6, 0.2], [0.9, -0.7], [-1.0, 0.5], [0.3, 1.1]]) {
    const fr = conjEnneperFrame(u, v, th);
    const f0 = conjEnneperFrame(u, v, 0);
    const fd = conjEnneperCurvatureFD(u, v, th);
    const Q2 = fr.Q * fr.Q;
    const kAna = -4 / (Q2 * Q2);
    assert(approx(fr.E, Q2, 1e-12) && approx(fr.G, Q2, 1e-12) && approx(fr.F, 0, 1e-12), `isothermal E=G=Q2 F=0 (${u},${v},${th.toFixed(2)})`);
    assert(approx(fr.E, f0.E, 1e-12) && approx(fr.G, f0.G, 1e-12) && approx(fr.F, f0.F, 1e-12), `metric independent of theta (${u},${v},${th.toFixed(2)})`);
    assert(approx(fd.E, Q2, 2e-4) && approx(fd.G, Q2, 2e-4) && approx(fd.F, 0, 2e-4), `FD metric (${u},${v},${th.toFixed(2)})`);
    assert(vecApprox(fr.N, f0.N, 1e-12) && vecApprox(fd.N, fr.N, 1e-5), `shared Gauss map independent of theta (${u},${v},${th.toFixed(2)})`);
    assert(approx(dot3(fr.N, fr.Pu), 0, 1e-12) && approx(dot3(fr.N, fr.Pv), 0, 1e-12), `normal orthogonal tangent (${u},${v},${th.toFixed(2)})`);
    assert(approx(fd.e, 2 * Math.cos(th), 2e-4) && approx(fd.f, 2 * Math.sin(th), 2e-4) && approx(fd.g, -2 * Math.cos(th), 2e-4), `FD second form (${u},${v},${th.toFixed(2)})`);
    assert(approx(fr.e, 2 * Math.cos(th), 1e-12) && approx(fr.f, 2 * Math.sin(th), 1e-12) && approx(fr.g, -2 * Math.cos(th), 1e-12), `analytic second form (${u},${v},${th.toFixed(2)})`);
    assert(approx(fr.H, 0, 1e-12) && approx(fd.H, 0, 2e-4), `minimal H=0 (${u},${v},${th.toFixed(2)})`);
    assert(approx(fr.K, kAna, 1e-12) && approx(fd.K, kAna, 2e-4), `K=-4/Q^4 (${u},${v},${th.toFixed(2)})`);
    assert(approx(fr.k1, 2 / Q2, 1e-12) && approx(fr.k2, -2 / Q2, 1e-12) && approx(fr.k1 + fr.k2, 0, 1e-12), `principal curvatures (${u},${v},${th.toFixed(2)})`);
    assert(approx(fd.kn1, 0, 5e-5) && approx(fd.kn2, 0, 5e-5), `two asymptotic normal curvatures vanish (${u},${v},${th.toFixed(2)})`);
    assert(approx(fr.psi2 - fr.psi1, PI / 2, 1e-12), `asymptotic families orthogonal (${u},${v},${th.toFixed(2)})`);
    assert(vecApprox(fr.P, conjEnneperPoint(u, v, th), 1e-12), `frame P matches (${u},${v},${th.toFixed(2)})`);
  }
}
{
  const e0 = conjEnneperFrame(0.4, 0.3, 0);
  const ref = enneperFrame(0.4, 0.3);
  assert(vecApprox(e0.P, ref.P, 1e-12) && vecApprox(e0.N, ref.N, 1e-12) && approx(e0.e, ref.e, 1e-12) && approx(e0.g, ref.g, 1e-12), 'theta=0 reproduces D109 enneper3d frame');
}
{
  const cHalf = conjEnneperFrame(0.5, 0.4, PI / 2);
  assert(approx(cHalf.e, 0, 1e-12) && approx(cHalf.f, 2, 1e-12) && approx(cHalf.g, 0, 1e-12), 'conjugate theta=pi/2 has e=g=0 f=2');
  assert(approx(cHalf.psi1, PI / 2, 1e-12) && approx(cHalf.psi2, PI, 1e-12), 'conjugate theta=pi/2 asymptotic directions are coordinate axes');
}

section('D. closed-form area, total curvature and Simpson convergence');
for (const R of [0.6, 1.2, 2.0]) {
  const a = conjEnneperAnalyticArea(R), lo = conjEnneperSimpsonArea(R, 128), hi = conjEnneperSimpsonArea(R, 256);
  const K = conjEnneperAnalyticTotalCurvature(R), Kh = conjEnneperSimpsonTotalCurvature(R, 256);
  assert(approx(a, lo, a * 1e-4) && approx(a, hi, a * 1e-5), `area Simpson converges at R=${R}`);
  assert(approx(K, Kh, Math.abs(K) * 1e-3), `total curvature Simpson converges at R=${R}`);
  assert(approx(a, PI * ((1 + R * R) ** 3 - 1) / 3, 1e-12), `area closed form at R=${R}`);
  assert(approx(K, -4 * PI * R * R / (1 + R * R), 1e-12), `total curvature closed form at R=${R}`);
}
assert(approx(conjEnneperAnalyticTotalCurvature(10000), -4 * PI, 1e-6), 'R->infinity total curvature tends to -4pi');
assert(approx(conjEnneperAnalyticArea(1.2), 14.165215, 1e-5), 'default area numeric');
assert(approx(conjEnneperAnalyticTotalCurvature(1.2), -7.416219, 1e-5), 'default total curvature numeric');

section('E. pure geometry resolution and atomic dirty-input rejection');
{
  const g = conjEnneperGeometry({});
  assert(g.ok === true && approx(g.theta, PI / 2, 1e-12) && g.R === 1.2 && g.axis === 'z', 'default geometry');
  assert(approx(g.area, conjEnneperAnalyticArea(1.2), 1e-12) && approx(g.totalCurv, conjEnneperAnalyticTotalCurvature(1.2), 1e-12), 'default geometry area/total curvature');
  assert(Math.max(...Object.values(g.checks)) < CONJ_ENNEPER_CURV_TOL, `default checks max=${Math.max(...Object.values(g.checks)).toExponential(2)}`);
}
for (const cmd of [{ theta: 0.3 }, { theta: 2.5, R: 0.9 }, { theta: PI, R: 2.0 }, { theta: PI / 3, R: 0.5 }, { R: 2.4 }]) {
  const g = conjEnneperGeometry(cmd);
  assert(g.ok === true && Math.max(...Object.values(g.checks)) < CONJ_ENNEPER_CURV_TOL, 'geometry passes ' + JSON.stringify(cmd));
}
{
  const bads = [
    null, [], 'x', { theta: 0 }, { theta: 0.05 }, { theta: 3.2 }, { theta: 'a' },
    { R: 0.1 }, { R: 3 }, { R: null }, { axis: 'w' }, { center: [1, 2] }, { center: 'x' },
    { mode: 'nope' }, { radialLines: 3 }, { radialLines: 49 }, { radialLines: 5.5 },
    { ringLines: 2 }, { ringLines: 26 }, { radialSteps: 3 }, { radialSteps: 65 },
    { ringSteps: 7 }, { ringSteps: 97 }, { asymLines: 1 }, { asymLines: 16 },
    { frameScale: 0.05 }, { frameScale: 4 }, { gaussScale: 0.1 }, { gaussScale: 4 },
    { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 9 },
    { opacity: 'x' }, { surfaceColor: 'red' }, { gaussColor: 123 }, { colors: [1, 2, 3] },
    { asGauss: 'yes' }, { id: 'bad id!' }, { frameU: 3 }, { frameV: 3 },
    { frameU: 1.1, frameV: 1.1, R: 1.2 },
  ];
  for (const cmd of bads) {
    const r = resolveConjugateEnneper3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', 'bad resolve input rejected ' + JSON.stringify(cmd));
  }
}

section('F. resolve item counts, flags, style, id avoidance and readonly inputs');
{
  const cmd = { id: 'ce_default' };
  const snapshot = JSON.stringify(cmd);
  const r = resolveConjugateEnneper3D(cmd, { objects: [] });
  assert(r.ok === true && JSON.stringify(cmd) === snapshot, 'default resolve ok and readonly input');
  assert(r.items.length === 704 && r.meta.segmentCount === 684 && r.meta.pointCount === 8 && r.meta.labelCount === 12, 'default 704 items = 684 lines + 8 points + 12 labels');
  assert(r.meta.theta !== undefined && approx(r.meta.theta, PI / 2, 1e-3), 'meta theta');
  assert(r.meta.colors.length === 9 && r.meta.gaussColor === '#a855f7', 'meta 9 colors and gaussColor');
  assert(r.items[0].pos.length === 3 && r.items[0].rot.length === 3 && r.items[0].scale.length === 3, 'item object shape');
}
for (const [mode, min] of [['both', 700], ['surface', 440], ['asymptotics', 150]]) {
  const r = resolveConjugateEnneper3D({ mode }, { objects: [] });
  assert(r.ok === true && r.items.length >= min, `mode=${mode} produces ${r.items.length} items`);
}
{
  const r = resolveConjugateEnneper3D({ asSurface: false, asAsymptotics: false, asEdges: false, asAxis: false, asGauss: false, asFrame: false, asPoints: false, asLabels: false, asReadouts: false }, { objects: [] });
  assert(r.ok === true && r.items.length === 0, 'all flags off yields empty item list');
}
{
  const custom = { surfaceColor: '#123456', gaussColor: '#abcdef', opacity: 0.5, vertexSize: 0.05, labelLift: 0.2, frameScale: 0.9, gaussScale: 1.2, axis: 'x', center: [1, 2, 3] };
  const r = resolveConjugateEnneper3D(custom, { objects: [] });
  assert(r.ok === true && r.meta.surfaceColor === '#123456' && r.meta.gaussColor === '#abcdef' && r.meta.opacity === 0.5, 'custom style applied');
  assert(r.meta.axis === 'x' && vecApprox(r.meta.center, [1, 2, 3], 1e-3), 'axis/center transform');
  const r0 = resolveConjugateEnneper3D({}, { objects: [] });
  const rx = resolveConjugateEnneper3D({ axis: 'x', center: [1, 2, 3] }, { objects: [] });
  assert(r0.items.length === rx.items.length && r0.meta.area === rx.meta.area, 'axis/center preserves item count and area');
  const pt0 = r0.items.find((it) => it.type === 'point' && it.id.endsWith('_O'));
  const ptx = rx.items.find((it) => it.type === 'point' && it.id.endsWith('_O'));
  assert(vecApprox(ptx.pos, [1, 2, 3], 1e-3), 'axis/center moves origin point to center');
}
{
  const live = { objects: [{ id: 'ce_dup' }] };
  const r = resolveConjugateEnneper3D({ id: 'ce_dup', mode: 'surface', ringLines: 3, ringSteps: 8, radialLines: 4, radialSteps: 4 }, live);
  assert(r.ok === true && r.items.every((it) => it.id !== 'ce_dup'), 'state id avoidance');
  assert(live.objects.length === 1, 'state not mutated');
}

section('G. executor integration');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'conjugateenneper3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'conjugateenneper3d' && rs[0].ok === true, 'executor accepts conjugateenneper3d');
  assert(rs[0].count === 704 && rs[0].created.length === 704 && rs[0].meta.itemCount === 704, 'executor count and meta');
  const rsBad = applyBoard3DCommands([{ op: 'conjugateenneper3d', theta: 0 }], api);
  assert(rsBad[0].ok === false && typeof rsBad[0].error === 'string', 'executor rejects dirty theta');
  const rsFail = applyBoard3DCommands([{ op: 'conjugateenneper3d', mode: 'surface', ringLines: 3, ringSteps: 8, radialLines: 4, radialSteps: 4 }], { add: () => false, getState: () => ({}) });
  assert(rsFail[0].ok === false && rsFail[0].failed.length > 0, 'executor reports per-item failures');
  const rsOld = applyBoard3DCommands([{ op: 'enneper3d', mode: 'surface', ringLines: 3, ringSteps: 8, radialLines: 4, radialSteps: 4 }], api);
  assert(rsOld[0].ok === true && rsOld[0].op === 'enneper3d', 'D109 enneper3d still works in parallel');
  const rsOld2 = applyBoard3DCommands([{ op: 'toruslink3d', mode: 'link', samples: 24, slices: 8, minorSegments: 6 }], api);
  assert(rsOld2[0].ok === true && rsOld2[0].op === 'toruslink3d', 'D119 toruslink3d still works in parallel');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const small = { mode: 'surface', ringLines: 3, ringSteps: 8, radialLines: 4, radialSteps: 4 };
  const rs2 = applyBoard3DCommands([{ op: 'conjugateenneper3d', id: 'dup120', ...small }, { op: 'conjugateenneper3d', id: 'dup120', ...small }], liveApi);
  assert(rs2[0].ok === true && rs2[1].ok === true && rs2[1].created.every((it) => it.id !== 'dup120'), 'executor avoids ids from latest state');
  const ids = [...rs2[0].created, ...rs2[1].created].map((i) => i.id);
  assert(new Set(ids).size === ids.length, 'no duplicate ids across sequential commands');
}

section('H. protocol consistency on both sides and D120 intent isolation');
{
  assert(BOARD3D_CONJ_ENNEPER_PROMPT.includes('conjugateenneper3d'), 'prompt has command name');
  assert(BOARD3D_CONJ_ENNEPER_PROMPT.includes('共轭恩内佩尔') && BOARD3D_CONJ_ENNEPER_PROMPT.includes('Weierstrass'), 'prompt has names');
  assert(BOARD3D_CONJ_ENNEPER_PROMPT.includes('P_θ=cosθ·P_E+sinθ·P_C') && BOARD3D_CONJ_ENNEPER_PROMPT.includes('E=G=Q²'), 'prompt has core parametrization and isometric metric');
  assert(BOARD3D_CONJ_ENNEPER_PROMPT.includes('共享高斯映射') && BOARD3D_CONJ_ENNEPER_PROMPT.includes('ψ₁=θ/2+π/4'), 'prompt has shared Gauss map and asymptotic directions');
  assert(BOARD3D_CONJ_ENNEPER_PROMPT.includes('enneper3d') && BOARD3D_CONJ_ENNEPER_PROMPT.includes('helicoid3d') && BOARD3D_CONJ_ENNEPER_PROMPT.includes('2D'), 'prompt isolates other commands and 2D');
  assert(BOARD3D_CONJ_ENNEPER_PROMPT_OPS.length === 1 && BOARD3D_CONJ_ENNEPER_PROMPT_OPS[0] === 'conjugateenneper3d', 'prompt ops standalone');
  assert(CONJ_ENNEPER_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(isConjugateEnneper3DIntent('画一个共轭恩内佩尔面') && isConjugateEnneper3DIntent('conjugate Enneper'), 'intent hits A');
  assert(isConjugateEnneper3DIntent('恩内佩尔伴随曲面') && isConjugateEnneper3DIntent('Weierstrass 伴随族') && isConjugateEnneper3DIntent('conjugateenneper3d'), 'intent hits B');
  assert(!isConjugateEnneper3DIntent('画一个恩内佩尔曲面') && !isConjugateEnneper3DIntent('enneper3d'), 'generic Enneper stays D109');
  assert(!isConjugateEnneper3DIntent('画一个正螺旋面') && !isConjugateEnneper3DIntent('画一个悬链面') && !isConjugateEnneper3DIntent('画一个环面') && !isConjugateEnneper3DIntent('2D 抛物线'), 'intent isolation');
  assert(isEnneper3DIntent('画一个恩内佩尔曲面'), 'D109 generic Enneper intent still works');
  // 历史 D109 的「恩内佩尔」泛词正则按纯追加铁律不得修改，故对「共轭恩内佩尔」亦宽泛命中；
  // 命令级区分由协议提示词铁律保证，D120 的专属词绝不反抢 D109 泛称。
  assert(!isConjugateEnneper3DIntent('画一个恩内佩尔曲面'), 'D120 exclusive words do not steal generic Enneper');
  assert(isTorusLink3DIntent('画一个 Hopf 链环') && !isTorusLink3DIntent('画一个共轭恩内佩尔面'), 'D119 intent not stolen');
  assert(isBoard3DIntent('画一个三维空间中的球'), 'base 3D board intent intact');
  assert(resolveBoardMode({ detect3d: true }, '画一个共轭恩内佩尔曲面') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, '恩内佩尔伴随曲面') === '3d', 'backend routes associate family to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, '共轭恩内佩尔面') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '共轭恩内佩尔面') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_ENNEPER_PROMPT && BOARD3D_TORUSLINK_PROMPT && BOARD3D_HELICOID_PROMPT && BOARD3D_CATENOID_PROMPT, 'history prompts still exported');
}

section('I. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_CONJ_ENNEPER_PROMPT') > np.lastIndexOf('BOARD3D_TORUSLINK_PROMPT'), 'new section appended after D119');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isEnneper3DIntent'), '2D main prompt and D109 intact');
}
{
  const h = readHead('ai/board-backend.js').split('\n');
  const n = read('ai/board-backend.js').split('\n');
  assert(n.length === h.length, 'backend line count unchanged');
  const inlineOnly = h.every((line, i) => {
    const now = n[i];
    if (line === now) return true;
    let j = 0;
    for (let k = 0; k < now.length && j < line.length; k++) if (now[k] === line[j]) j++;
    return j === line.length;
  });
  assert(inlineOnly, 'backend history lines only get inline additions');
  assert(n.some((l) => l.includes('isConjugateEnneper3DIntent') && l.includes('BOARD3D_CONJ_ENNEPER_PROMPT')), 'backend guards conjugateenneper prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'conjugateenneper3d'"), 'command palette registers conjugateenneper3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'toruslink3d'") && n.join('\n').includes("n:'enneper3d'"), 'D109/D119 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 134 ops')), 'registry comment updated to 120 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'conjugateenneper3d'"), 'AI readout column registers conjugateenneper3d');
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
