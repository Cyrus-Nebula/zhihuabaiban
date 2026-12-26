/**
 * Torus links T(p,q) (toruslink3d · D119) headless regression.
 * Run: node tests/board3d_toruslink.mjs
 */
import {
  BOARD3D_TORUSLINK_PROMPT, BOARD3D_TORUSLINK_PROMPT_OPS,
  TORUSLINK_INTENT_RE, isTorusLink3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_TORUSKNOT_PROMPT, isTorusKnot3DIntent,
  BOARD3D_VILLARCEAU_PROMPT, isVillarceau3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_TORUSLINK_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  TORUSLINK_R_DEFAULT, TORUSLINK_R_MIN, TORUSLINK_R_MAX,
  TORUSLINK_r_DEFAULT, TORUSLINK_r_MIN, TORUSLINK_r_MAX,
  TORUSLINK_P_DEFAULT, TORUSLINK_P_MIN, TORUSLINK_P_MAX,
  TORUSLINK_Q_DEFAULT, TORUSLINK_Q_MIN, TORUSLINK_Q_MAX,
  TORUSLINK_SAMPLES_DEFAULT, TORUSLINK_SAMPLES_MIN, TORUSLINK_SAMPLES_MAX,
  TORUSLINK_SLICES_DEFAULT, TORUSLINK_SLICES_MIN, TORUSLINK_SLICES_MAX,
  TORUSLINK_MINOR_DEFAULT, TORUSLINK_MINOR_MIN, TORUSLINK_MINOR_MAX,
  TORUSLINK_ARC_SIMPSON_STEPS, TORUSLINK_ARC_POLY_STEPS,
  TORUSLINK_SEP_SAMPLES, TORUSLINK_LINK_SAMPLES, TORUSLINK_WINDING_STEPS,
  TORUSLINK_CHECK_N, TORUSLINK_DIFF_H, TORUSLINK_GEOM_TOL, TORUSLINK_FD_TOL,
  TORUSLINK_ARC_TOL, TORUSLINK_WINDING_TOL, TORUSLINK_LINK_TOL,
  TORUSLINK_MODE_DEFAULT, TORUSLINK_MODES, TORUSLINK_AXES, TORUSLINK_COLORS,
  TORUSLINK_VERTEX_SIZE_DEFAULT, TORUSLINK_VERTEX_SIZE_MIN, TORUSLINK_VERTEX_SIZE_MAX,
  TORUSLINK_LABEL_LIFT_DEFAULT, TORUSLINK_PROJECTIONS,
  num, torusLinkGcd, torusLinkDecompose, torusLinkPhiOffset,
  torusLinkSurfacePoint, torusLinkPoint, torusLinkFrame, torusLinkCurvatureFD,
  torusLinkSurfaceResidual, torusLinkWinding, torusLinkArcLengthSimpson,
  torusLinkPolylineLength, torusLinkMinSeparation, torusLinkLinking,
  torusLinkGeometry, resolveTorusLink3D,
} from '../js/board3d-toruslink.js';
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
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const TAU = 2 * Math.PI;

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 119 && BOARD3D_ALL_CMDS[118] === 'toruslink3d' && BOARD3D_ALL_CMDS[117] === 'villarceau3d', 'registry 119, last = toruslink3d');
assert(BOARD3D_ALL_CMDS[116] === 'cleliacurve3d' && BOARD3D_ALL_CMDS[115] === 'scherk2nd3d' && BOARD3D_ALL_CMDS[114] === 'scherk3d', 'history tail intact, append only');
assert(BOARD3D_TORUSLINK_OPS.length === 1 && BOARD3D_TORUSLINK_OPS[0] === 'toruslink3d', 'new op standalone group');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('toruslink3d')), 'new op not in frozen prefixes');
assert(TORUSLINK_R_DEFAULT === 3 && TORUSLINK_R_MIN === 1 && TORUSLINK_R_MAX === 20, 'R default and bounds');
assert(TORUSLINK_r_DEFAULT === 1 && TORUSLINK_r_MIN === 0.1 && TORUSLINK_r_MAX === 10, 'r default and bounds');
assert(TORUSLINK_P_DEFAULT === 2 && TORUSLINK_P_MIN === 1 && TORUSLINK_P_MAX === 9, 'p default and bounds');
assert(TORUSLINK_Q_DEFAULT === 2 && TORUSLINK_Q_MIN === 1 && TORUSLINK_Q_MAX === 9, 'q default and bounds');
assert(TORUSLINK_SAMPLES_DEFAULT === 192 && TORUSLINK_SAMPLES_MIN === 24 && TORUSLINK_SAMPLES_MAX === 1024, 'samples default and bounds');
assert(TORUSLINK_SLICES_DEFAULT === 20 && TORUSLINK_SLICES_MIN === 8 && TORUSLINK_SLICES_MAX === 64, 'slices default and bounds');
assert(TORUSLINK_MINOR_DEFAULT === 10 && TORUSLINK_MINOR_MIN === 6 && TORUSLINK_MINOR_MAX === 32, 'minorSegments default and bounds');
assert(TORUSLINK_ARC_SIMPSON_STEPS === 256 && TORUSLINK_ARC_POLY_STEPS === 1024, 'quadrature constants');
assert(TORUSLINK_SEP_SAMPLES === 180 && TORUSLINK_LINK_SAMPLES === 180 && TORUSLINK_WINDING_STEPS === 720, 'sampling constants');
assert(TORUSLINK_CHECK_N === 36 && TORUSLINK_DIFF_H === 5e-4, 'check grid and diff step');
assert(TORUSLINK_GEOM_TOL === 1e-9 && TORUSLINK_FD_TOL === 5e-4 && TORUSLINK_ARC_TOL === 5e-4, 'tolerances A');
assert(TORUSLINK_WINDING_TOL === 1e-6 && TORUSLINK_LINK_TOL === 1e-9, 'tolerances B');
assert(TORUSLINK_MODE_DEFAULT === 'both' && TORUSLINK_MODES.join('-') === 'both-link-torus', 'mode enum');
assert(TORUSLINK_AXES.join('') === 'xyz' && TORUSLINK_COLORS.length === 9, 'axes and 9 colors');
assert(Object.isFrozen(TORUSLINK_MODES) && Object.isFrozen(TORUSLINK_AXES) && Object.isFrozen(TORUSLINK_COLORS), 'enums frozen');
assert(TORUSLINK_PROJECTIONS.length === 3 && Object.isFrozen(TORUSLINK_PROJECTIONS), 'projection candidates');
assert(TORUSLINK_VERTEX_SIZE_DEFAULT === 0.09 && TORUSLINK_VERTEX_SIZE_MIN === 0.01 && TORUSLINK_VERTEX_SIZE_MAX === 1, 'vertex size default and bounds');
assert(TORUSLINK_LABEL_LIFT_DEFAULT === 0.15, 'label lift default');
assert(num('2') === 2 && num('1.5') === 1.5, 'num()');

section('B. decomposition, parametrization, torus membership, branch closure');
assert(torusLinkGcd(2, 2) === 2 && torusLinkGcd(2, 4) === 2 && torusLinkGcd(6, 9) === 3 && torusLinkGcd(3, 3) === 3 && torusLinkGcd(4, 6) === 2, 'gcd');
assert(torusLinkGcd(2, 3) === 1 && torusLinkGcd(8, 9) === 1, 'gcd coprime');
{
  const d22 = torusLinkDecompose(2, 2);
  assert(d22.d === 2 && d22.p2 === 1 && d22.q2 === 1 && d22.linking === 1 && d22.offsets.length === 2, 'T(2,2) -> d=2, (1,1), link 1');
  assert(approx(d22.offsets[1], Math.PI, 1e-12), 'T(2,2) offset pi');
  const d24 = torusLinkDecompose(2, 4);
  assert(d24.d === 2 && d24.p2 === 1 && d24.q2 === 2 && d24.linking === 2, 'T(2,4) -> d=2, (1,2), link 2');
  const d69 = torusLinkDecompose(6, 9);
  assert(d69.d === 3 && d69.p2 === 2 && d69.q2 === 3 && d69.linking === 6 && d69.offsets.length === 3, 'T(6,9) -> d=3, (2,3), link 6');
  assert(approx(d69.offsets[1], TAU / 6, 1e-12) && approx(d69.offsets[2], 2 * TAU / 6, 1e-12), 'T(6,9) offsets 2pi k/p');
  const d33 = torusLinkDecompose(3, 3);
  assert(d33.d === 3 && d33.p2 === 1 && d33.q2 === 1 && d33.linking === 1, 'T(3,3) -> d=3, (1,1), link 1');
  assert(approx(torusLinkPhiOffset(6, 2), 2 * TAU / 6, 1e-12), 'phi offset 2pi k/p');
}
for (const [R, r] of [[3, 1], [5, 2], [2, 0.5], [8, 3]]) {
  for (const [p, q] of [[2, 2], [2, 4], [3, 3], [4, 6]]) {
    const { d, p2, q2 } = torusLinkDecompose(p, q);
    for (let k = 0; k < d; k++) {
      for (const u of [0, 0.43, 1.9, 3.7, 5.5]) {
        const P = torusLinkPoint(R, r, p, q, k, u);
        assert(torusLinkSurfaceResidual(R, r, P) < 1e-9, 'point lies on torus (implicit residual)');
        const th = p2 * u, ph = q2 * u + TAU * k / p;
        const S = torusLinkSurfacePoint(R, r, th, ph);
        assert(norm3(sub3(P, S)) < 1e-9, 'point = surface point (theta,phi)');
        assert(approx(P[2], r * Math.sin(ph), 1e-9), 'z = r sin phi');
        assert(approx(Math.hypot(P[0], P[1]), R + r * Math.cos(ph), 1e-9), 'rho = R + r cos phi');
      }
      const P0 = torusLinkPoint(R, r, p, q, k, 0);
      const P1 = torusLinkPoint(R, r, p, q, k, TAU);
      assert(norm3(sub3(P0, P1)) < 1e-10, 'branch closed P(u+2pi)=P(u)');
      assert(approx(Math.atan2(P0[2], Math.hypot(P0[0], P0[1]) - R), Math.atan2(Math.sin(TAU * k / p), Math.cos(TAU * k / p)), 1e-9), 'initial tube angle 2pi k/p');
    }
    for (let k1 = 0; k1 < d; k1++) {
      for (let k2 = k1 + 1; k2 < d; k2++) {
        const a = torusLinkPoint(R, r, p, q, k1, 0.7), b = torusLinkPoint(R, r, p, q, k2, 0.7);
        assert(norm3(sub3(a, b)) > 1e-6, 'branches distinct at same u');
      }
    }
  }
}

section('C. analytic derivatives, Frenet frame, curvature/torsion vs FD');
for (const [R, r, p, q] of [[3, 1, 2, 2], [5, 2, 2, 4], [3, 1, 3, 3], [4, 1.5, 4, 6], [6, 2, 6, 9], [3, 2, 2, 2]]) {
  const { d, p2, q2 } = torusLinkDecompose(p, q);
  const K0 = Math.max(1, p2, q2);
  for (let k = 0; k < d; k++) {
    for (const u of [0.19, 0.83, 1.57, 2.61, 4.05, 5.71]) {
      const fr = torusLinkFrame(R, r, p, q, k, u);
      const fd = torusLinkCurvatureFD(R, r, p, q, k, u);
      assert(Math.abs(norm3(fr.T) - 1) < 1e-10 && Math.abs(norm3(fr.N) - 1) < 1e-10 && Math.abs(norm3(fr.B) - 1) < 1e-10, 'frame unit');
      assert(Math.abs(dot3(fr.T, fr.N)) < 1e-10 && Math.abs(dot3(fr.T, fr.B)) < 1e-10 && Math.abs(dot3(fr.N, fr.B)) < 1e-10, 'frame orthogonal');
      assert(norm3(sub3(fr.B, cross3(fr.T, fr.N))) < 1e-10, 'B = T x N');
      assert(Math.abs(fr.speed - Math.sqrt(p2 * p2 * fr.rho * fr.rho + q2 * q2 * r * r)) < 1e-10, 'speed closed form');
      assert(norm3(sub3(fr.dP, fd.dP)) / fr.speed < TORUSLINK_FD_TOL, 'dP matches FD');
      assert(norm3(sub3(fr.d2P, fd.d2P)) / (fr.speed * K0) < TORUSLINK_FD_TOL, 'd2P matches FD');
      assert(norm3(sub3(fr.d3P, fd.d3P)) / (fr.speed * K0 * K0) < TORUSLINK_FD_TOL, 'd3P matches FD');
      assert(Math.abs(fr.speed - fd.speed) / fr.speed < 1e-5, 'speed matches FD');
      assert(Math.abs(fr.kappa - fd.kappa) / fr.kappa < TORUSLINK_FD_TOL, 'kappa matches FD');
      assert(Math.abs(fr.tau - fd.tau) / Math.max(1, Math.abs(fr.tau)) < TORUSLINK_FD_TOL, 'tau matches FD');
      assert(norm3(sub3(fr.T, fd.T)) < TORUSLINK_FD_TOL && norm3(sub3(fr.N, fd.N)) < TORUSLINK_FD_TOL && norm3(sub3(fr.B, fd.B)) < TORUSLINK_FD_TOL, 'Frenet frame matches FD');
      assert(fr.kappa > 0 && Number.isFinite(fr.tau), 'kappa>0, tau finite');
    }
  }
}

section('D. winding numbers, arc length (Simpson vs polyline), min separation, linking');
for (const [R, r, p, q] of [[3, 1, 2, 2], [3, 1, 2, 4], [3, 1, 3, 3], [3, 1, 4, 6], [3, 1, 6, 9], [5, 2, 4, 2]]) {
  const { d, p2, q2, linking } = torusLinkDecompose(p, q);
  const arcs = [];
  for (let k = 0; k < d; k++) {
    const w = torusLinkWinding(R, r, p, q, k, TORUSLINK_WINDING_STEPS);
    assert(Math.abs(w.thetaTurns - p2) < TORUSLINK_WINDING_TOL, 'theta winding = p/d');
    assert(Math.abs(w.phiTurns - q2) < TORUSLINK_WINDING_TOL, 'phi winding = q/d');
    const sim = torusLinkArcLengthSimpson(R, r, p, q, k, TORUSLINK_ARC_SIMPSON_STEPS);
    const poly = torusLinkPolylineLength(R, r, p, q, k, TORUSLINK_ARC_POLY_STEPS);
    assert(Math.abs(sim - poly) / sim < TORUSLINK_ARC_TOL, 'Simpson arc ~ polyline arc');
    arcs.push(sim);
  }
  for (const a of arcs) assert(Math.abs(a - arcs[0]) / arcs[0] < 1e-6, 'branch arcs equal');
  assert(approx(torusLinkArcLengthSimpson(R, r, p, q, 0, 1024), arcs[0], 2e-3), 'quadrature converged');
  for (let k1 = 0; k1 < d; k1++) {
    for (let k2 = k1 + 1; k2 < d; k2++) {
      const sep = torusLinkMinSeparation(R, r, p, q, k1, k2, TORUSLINK_SEP_SAMPLES);
      assert(sep > 0 && Number.isFinite(sep), 'branches disjoint (minSep>0)');
      const lk = torusLinkLinking(R, r, p, q, k1, k2, TORUSLINK_LINK_SAMPLES);
      assert(Number.isInteger(lk), 'linking number is integer');
      assert(Math.abs(Math.abs(lk) - linking) < TORUSLINK_LINK_TOL, '|Lk| = p\'q\' = pq/d^2');
    }
  }
}
{
  const lk22 = Math.abs(torusLinkLinking(3, 1, 2, 2, 0, 1, TORUSLINK_LINK_SAMPLES));
  const lk24 = Math.abs(torusLinkLinking(3, 1, 2, 4, 0, 1, TORUSLINK_LINK_SAMPLES));
  const lk33 = Math.abs(torusLinkLinking(3, 1, 3, 3, 0, 1, TORUSLINK_LINK_SAMPLES));
  const lk69 = Math.abs(torusLinkLinking(3, 1, 6, 9, 0, 1, TORUSLINK_LINK_SAMPLES));
  assert(lk22 === 1 && lk24 === 2 && lk33 === 1 && lk69 === 6, 'Hopf 1, T(2,4) 2, T(3,3) 1, T(6,9) 6');
  assert(approx(torusLinkMinSeparation(3, 1, 2, 2, 0, 1, TORUSLINK_SEP_SAMPLES), 2, 1e-6), 'T(2,2) minSep = 2r');
  assert(torusLinkMinSeparation(3, 1, 3, 3, 0, 1, TORUSLINK_SEP_SAMPLES) > 1.5, 'T(3,3) pairwise sep');
  assert(torusLinkArcLengthSimpson(3, 1, 2, 2, 0) > 0 && approx(torusLinkArcLengthSimpson(3, 1, 2, 2, 1), torusLinkArcLengthSimpson(3, 1, 2, 2, 0), 1e-9), 'T(2,2) branches same arc');
}

section('E. geometry resolution and dirty-input atomic rejection');
{
  const g = torusLinkGeometry({});
  assert(g.ok === true && g.R === 3 && g.r === 1 && g.p === 2 && g.q === 2 && g.axis === 'z' && g.mode === 'both', 'default geometry');
  assert(g.d === 2 && g.p2 === 1 && g.q2 === 1 && g.linking === 1, 'default decomposition');
  assert(g.samples === 192 && g.slices === 20 && g.minorSegments === 10, 'default discretization');
  assert(approx(g.arcLength, 19.92233174, 1e-5) && approx(g.totalLength, 39.84466348, 1e-5), 'default arc lengths');
  assert(approx(g.minSep, 2, 1e-6), 'default minSep 2');
  assert(g.linkingPairs.length === 1 && Math.abs(Math.abs(g.linkingPairs[0].lk) - 1) < 1e-9, 'default linking pair');
  for (const [key, val] of Object.entries(g.checks)) {
    const lim = ['derivErr', 'frenetErr', 'curvErr', 'torsionErr'].includes(key) ? TORUSLINK_FD_TOL
      : key === 'speedErr' ? 1e-5
        : key === 'windingErr' ? TORUSLINK_WINDING_TOL
          : key === 'arcErr' ? TORUSLINK_ARC_TOL
            : key === 'linkingErr' ? TORUSLINK_LINK_TOL : TORUSLINK_GEOM_TOL;
    assert(Number.isFinite(val) && val <= lim, 'check ' + key + ' within tolerance');
  }
  const g2 = torusLinkGeometry({ R: 5, r: 2, p: 4, q: 6, axis: 'x', center: [1, 2, 3], mode: 'link', samples: 64, slices: 12, minorSegments: 8 });
  assert(g2.ok === true && g2.R === 5 && g2.r === 2 && g2.d === 2 && g2.p2 === 2 && g2.q2 === 3 && g2.linking === 6, 'custom T(4,6) geometry');
  assert(g2.axis === 'x' && g2.mode === 'link' && g2.samples === 64 && g2.slices === 12 && g2.minorSegments === 8, 'custom options kept');
  assert(vecApprox(g2.center, [1, 2, 3], 1e-12), 'custom center kept');
  const g3 = torusLinkGeometry({ p: 6, q: 9, R: 4, r: 1.2, samples: 48, slices: 8, minorSegments: 6 });
  assert(g3.ok === true && g3.d === 3 && g3.linking === 6 && g3.linkingPairs.length === 3, 'T(6,9) three branches, three pairs');
  const bads = [null, undefined, 5, [], 'toruslink3d', { center: [1, 2] }, { center: ['x', 0, 0] }, { axis: 'w' }, { mode: 'all' },
    { R: 0 }, { R: 21 }, { R: 'x' }, { r: 0 }, { r: 11 }, { r: 'x' }, { R: 1, r: 1.5 }, { R: 2, r: 2 },
    { p: 0 }, { p: 10 }, { p: 1.5 }, { q: 0 }, { q: 10 }, { q: 2.5 },
    { p: 2, q: 3 }, { p: 3, q: 4 }, { p: 99, q: 99 },
    { samples: 10 }, { samples: 2000 }, { samples: 3.5 },
    { slices: 4 }, { slices: 100 }, { slices: 2.5 },
    { minorSegments: 2 }, { minorSegments: 40 }, { minorSegments: 3.5 },
    { p: 2, q: 4, samples: 10 }, { p: 2, q: 4, R: 2, r: 3 }];
  for (const cmd of bads) {
    const r = torusLinkGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string', 'bad geometry rejected ' + JSON.stringify(cmd));
  }
  const coprime = torusLinkGeometry({ p: 2, q: 3 });
  assert(coprime.ok === false && /torusknot3d/.test(coprime.error), 'coprime pair points to torusknot3d');
}

section('F. resolveTorusLink3D item counts, modes, id avoidance, read-only inputs');
{
  const r0 = resolveTorusLink3D({});
  assert(r0.ok === true && r0.meta.itemCount === 818 && r0.meta.segmentCount === 805 && r0.meta.pointCount === 4 && r0.meta.labelCount === 9, 'default resolve item counts');
  assert(r0.meta.R === 3 && r0.meta.r === 1 && r0.meta.p === 2 && r0.meta.q === 2 && r0.meta.d === 2 && r0.meta.p2 === 1 && r0.meta.q2 === 1 && r0.meta.linking === 1, 'default meta');
  assert(r0.meta.arcLength === 19.9223 && r0.meta.totalLength === 39.8447 && r0.meta.minSep === 2, 'default meta arc/sep');
  assert(r0.items.length === r0.meta.itemCount && r0.items.every((it) => it && typeof it.id === 'string' && it.type), 'all items well-formed');
  assert(new Set(r0.items.map((it) => it.id)).size === r0.items.length, 'no duplicate ids');
  assert(r0.items.some((it) => it.type === 'label' && it.text.includes('环面链环')), 'readout label present');
  const modes = {};
  for (const mode of TORUSLINK_MODES) modes[mode] = resolveTorusLink3D({ mode });
  assert(modes.both.meta.itemCount === 818 && modes.link.meta.itemCount === 389 && modes.torus.meta.itemCount === 421, 'both 818 / link 389 / torus 421');
  assert(modes.link.meta.segmentCount === 385 && modes.link.meta.pointCount === 4 && modes.link.meta.labelCount === 0, 'link isolates branches + axis + points');
  assert(modes.link.meta.flags.asLink === true && modes.link.meta.flags.asTorus === false && modes.link.meta.flags.asCore === false && modes.link.meta.flags.asLabels === false, 'link flags');
  assert(modes.torus.meta.segmentCount === 421 && modes.torus.meta.pointCount === 0 && modes.torus.meta.flags.asTorus === true && modes.torus.meta.flags.asLink === false && modes.torus.meta.flags.asCore === true, 'torus isolates reference torus + core + axis');
  const toggled = resolveTorusLink3D({ mode: 'torus', asLink: true, asCore: false, asAxis: false, asPoints: true, asLabels: true, asReadouts: true });
  assert(toggled.ok && toggled.meta.flags.asLink === true && toggled.meta.flags.asCore === false && toggled.meta.flags.asAxis === false && toggled.meta.flags.asPoints === true && toggled.meta.flags.asLabels === true && toggled.meta.flags.asReadouts === true, 'explicit boolean overrides mode');
  assert(toggled.meta.itemCount === 384 + 400 + 4 + 3 + 6 && toggled.meta.segmentCount === 784 && toggled.meta.pointCount === 4 && toggled.meta.labelCount === 9, 'toggle counts');
  const styled = resolveTorusLink3D({ torusColor: '#112233', axisColor: '#223344', coreColor: '#334455', pointColor: '#445566', labelColor: '#556677', opacity: 0.5, vertexSize: 0.2, labelLift: 0.3, colors: Array(9).fill('#abcdef') });
  assert(styled.ok && styled.meta.torusColor === '#112233' && styled.meta.axisColor === '#223344' && styled.meta.coreColor === '#334455' && styled.meta.pointColor === '#445566' && styled.meta.labelColor === '#556677', 'color options');
  assert(styled.meta.opacity === 0.5 && styled.meta.vertexSize === 0.2 && styled.meta.labelLift === 0.3 && styled.meta.colors.every((c) => c === '#abcdef'), 'style options');
  assert(styled.items.some((it) => it.id.endsWith('_c0_0') && it.color === '#abcdef'), 'palette override applied to branches');
  const multi = resolveTorusLink3D({ p: 3, q: 3 });
  assert(multi.ok && multi.meta.d === 3 && multi.meta.itemCount === 1012, 'T(3,3) resolve counts 1012');
  assert(new Set(multi.items.map((it) => it.id)).size === multi.items.length, 'T(3,3) no duplicate ids');
  const bc = new Set(multi.items.filter((it) => /_c\d+_\d+$/.test(it.id)).map((it) => it.color));
  assert(bc.size === 3, 'three branch colors');
  const state = { objects: [{ id: 'toruslink3d' }, { id: 'toruslink3d_c0_0' }] };
  const avoid = resolveTorusLink3D({}, state);
  assert(avoid.ok && avoid.items.every((it) => it.id !== 'toruslink3d' && it.id !== 'toruslink3d_c0_0'), 'state id avoidance');
  const cmdFreeze = Object.freeze({ op: 'toruslink3d', p: 2, q: 4 });
  const rf = resolveTorusLink3D(cmdFreeze, Object.freeze({ objects: [] }));
  assert(rf.ok === true && cmdFreeze.p === 2 && rf.meta.q === 4, 'frozen cmd/state accepted without mutation');
  const bads = [null, undefined, 5, [], 'toruslink3d', { opacity: 'x' }, { torusColor: 123 }, { axisColor: '#12345' }, { colors: ['#111111'] },
    { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 9 },
    { asLink: 'yes' }, { asTorus: 1 }, { asPoints: 0 }, { id: 'bad id!' }, { p: 2, q: 3 }, { mode: 'nope' }];
  for (const cmd of bads) {
    const r = resolveTorusLink3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', 'bad resolve input rejected ' + JSON.stringify(cmd));
  }
}

section('G. executor integration');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'toruslink3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'toruslink3d' && rs[0].ok === true, 'executor accepts toruslink3d');
  assert(rs[0].count === rs[0].created.length && rs[0].count === 818 && rs[0].meta.d === 2 && rs[0].meta.linking === 1, 'executor count and meta');
  const rs2 = applyBoard3DCommands([{ op: 'toruslink3d', p: 2, q: 3 }], api);
  assert(rs2[0].ok === false && /torusknot3d|互质/.test(rs2[0].error || ''), 'executor rejects coprime pair');
  const rs3 = applyBoard3DCommands([{ op: 'toruslink3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, 'executor reports per-item failures');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D branch still accepts basic commands');
  const rsOld = applyBoard3DCommands([{ op: 'villarceau3d', mode: 'families', steps: 60, familySegments: 24, circlesPerFamily: 2 }], api);
  assert(rsOld[0].ok === true && rsOld[0].op === 'villarceau3d', 'D118 villarceau3d still works in parallel');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const small = { mode: 'link', samples: 24, slices: 8, minorSegments: 6 };
  const rs5 = applyBoard3DCommands([{ op: 'toruslink3d', id: 'dups119', ...small }, { op: 'toruslink3d', id: 'dups119', ...small }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dups119'), 'executor avoids ids from latest state');
  const ids5 = [...rs5[0].created, ...rs5[1].created].map((i) => i.id);
  assert(new Set(ids5).size === ids5.length, 'no duplicate ids across sequential commands');
}

section('H. protocol consistency on both sides');
{
  assert(BOARD3D_TORUSLINK_PROMPT.includes('toruslink3d'), 'prompt has command name');
  assert(BOARD3D_TORUSLINK_PROMPT.includes('环面链环') && BOARD3D_TORUSLINK_PROMPT.includes('Hopf'), 'prompt has names');
  assert(BOARD3D_TORUSLINK_PROMPT.includes('θ_k(u)=p′u') && BOARD3D_TORUSLINK_PROMPT.includes('φ_k(u)=q′u+2πk/p'), 'prompt has parametrization');
  assert(BOARD3D_TORUSLINK_PROMPT.includes('|Lk|=p′q′=pq/d²') && BOARD3D_TORUSLINK_PROMPT.includes('d=gcd(p,q)'), 'prompt has core invariants');
  assert(BOARD3D_TORUSLINK_PROMPT.includes('torusknot3d') && BOARD3D_TORUSLINK_PROMPT.includes('torus3d') && BOARD3D_TORUSLINK_PROMPT.includes('villarceau3d') && BOARD3D_TORUSLINK_PROMPT.includes('2D'), 'prompt isolates other commands and 2D');
  assert(BOARD3D_TORUSLINK_PROMPT_OPS.length === 1 && BOARD3D_TORUSLINK_PROMPT_OPS[0] === 'toruslink3d', 'prompt ops standalone');
  assert(TORUSLINK_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(isTorusLink3DIntent('画一个环面链环') && isTorusLink3DIntent('torus link') && isTorusLink3DIntent('画一个 Hopf 链环') && isTorusLink3DIntent('toruslink3d'), 'intent hits A');
  assert(isTorusLink3DIntent('画一个 T(2,2)') && isTorusLink3DIntent('Torus Link T(2,4)') && isTorusLink3DIntent('画一个 T(6,9) 链环') && isTorusLink3DIntent('互扣环'), 'intent hits B');
  assert(!isTorusLink3DIntent('画一个三叶结') && !isTorusLink3DIntent('torusknot3d') && !isTorusLink3DIntent('画一个 T(2,3)') && !isTorusLink3DIntent('环面结 T(3,4)'), 'intent isolation A');
  assert(!isTorusLink3DIntent('画一个环面') && !isTorusLink3DIntent('画一个环面 Villarceau 斜截圆') && !isTorusLink3DIntent('画一个圆柱螺旋') && !isTorusLink3DIntent('画一个半径为2的平面圆') && !isTorusLink3DIntent('2D 圆'), 'intent isolation B');
  assert(!isTorusLink3DIntent('画一个环面纽结'), 'intent isolation C');
  assert(isTorusKnot3DIntent('画一个三叶结') && !isTorusKnot3DIntent('画一个环面链环 T(2,2)') && !isTorusKnot3DIntent('画一个 Hopf 链环'), 'torusknot intent not stolen');
  assert(isVillarceau3DIntent('画一个维拉尔索圆') && !isVillarceau3DIntent('画一个环面链环 T(2,2)'), 'villarceau intent not stolen');
  assert(isBoard3DIntent('画一个三维空间中的球'), 'base 3D board intent intact');
  assert(resolveBoardMode({ detect3d: true }, '画一个环面链环 T(2,2)') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个 T(2,4) 链环') === '3d', 'backend routes T(2,4) link to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, '环面链环') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '环面链环') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_TORUSKNOT_PROMPT && BOARD3D_VILLARCEAU_PROMPT, 'history prompts still exported');
}

section('I. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_TORUSLINK_PROMPT') > np.lastIndexOf('BOARD3D_VILLARCEAU_PROMPT'), 'new section appended after D118');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isTorusKnot3DIntent'), '2D main prompt and torusknot intact');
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
  assert(n.some((l) => l.includes('isTorusLink3DIntent') && l.includes('BOARD3D_TORUSLINK_PROMPT')), 'backend guards toruslink prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'toruslink3d'"), 'command palette registers toruslink3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'villarceau3d'"), 'D118 entry still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 119 ops')), 'registry comment updated to 119 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'toruslink3d'"), 'AI readout column registers toruslink3d');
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
