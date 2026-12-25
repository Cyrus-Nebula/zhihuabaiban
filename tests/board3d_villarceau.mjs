/**
 * Villarceau circles (villarceau3d · D118) headless regression.
 * Run: node tests/board3d_villarceau.mjs
 */
import {
  BOARD3D_VILLARCEAU_PROMPT, BOARD3D_VILLARCEAU_PROMPT_OPS,
  VILLARCEAU_INTENT_RE, isVillarceau3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_TORUSKNOT_PROMPT, isTorusKnot3DIntent,
  BOARD3D_SECTIONCYLINDER_PROMPT, isSectioncylinder3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_VILLARCEAU_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  VILLARCEAU_R_DEFAULT, VILLARCEAU_R_MIN, VILLARCEAU_R_MAX,
  VILLARCEAU_r_DEFAULT, VILLARCEAU_r_MIN, VILLARCEAU_r_MAX,
  VILLARCEAU_STEPS_DEFAULT, VILLARCEAU_STEPS_MIN, VILLARCEAU_STEPS_MAX,
  VILLARCEAU_FAMILY_COUNT_DEFAULT, VILLARCEAU_FAMILY_COUNT_MIN, VILLARCEAU_FAMILY_COUNT_MAX,
  VILLARCEAU_FAMILY_SEGS_DEFAULT, VILLARCEAU_FAMILY_SEGS_MIN, VILLARCEAU_FAMILY_SEGS_MAX,
  VILLARCEAU_MERIDIANS_DEFAULT, VILLARCEAU_MERIDIANS_MIN, VILLARCEAU_MERIDIANS_MAX,
  VILLARCEAU_PARALLELS_DEFAULT, VILLARCEAU_PARALLELS_MIN, VILLARCEAU_PARALLELS_MAX,
  VILLARCEAU_MERIDIAN_SEGS, VILLARCEAU_PARALLEL_SEGS, VILLARCEAU_CENTER_SEGS,
  VILLARCEAU_QUAD_STEPS, VILLARCEAU_DIFF_H, VILLARCEAU_CHECK_N,
  VILLARCEAU_GEOM_TOL, VILLARCEAU_FD_TOL, VILLARCEAU_CIRCUM_TOL,
  VILLARCEAU_MODE_DEFAULT, VILLARCEAU_MODES, VILLARCEAU_AXES, VILLARCEAU_COLORS,
  VILLARCEAU_VERTEX_SIZE_DEFAULT, VILLARCEAU_VERTEX_SIZE_MIN, VILLARCEAU_VERTEX_SIZE_MAX,
  VILLARCEAU_LABEL_LIFT_DEFAULT, VILLARCEAU_PLANE_SCALE_DEFAULT, VILLARCEAU_PLANE_SCALE_MIN, VILLARCEAU_PLANE_SCALE_MAX,
  num, villarceauC, villarceauAlpha, villarceauCrossAngle, villarceauCenter,
  villarceauPlaneNormal, villarceauPoint, villarceauTangencyPoints, villarceauTorusNormal,
  villarceauImplicitResidual, villarceauTorusResidual, villarceauPlaneResidual, villarceauRadiusResidual,
  villarceauCurvatureFD, villarceauFrame, villarceauPolylineLength, villarceauFoliation,
  villarceauGeometry, resolveVillarceau3D,
} from '../js/board3d-villarceau.js';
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
const rotPhi = (phi, p) => { const c = Math.cos(phi), s = Math.sin(phi); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };
const unit = (a) => { const L = norm3(a); return [a[0] / L, a[1] / L, a[2] / L]; };

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 118 && BOARD3D_ALL_CMDS[117] === 'villarceau3d' && BOARD3D_ALL_CMDS[116] === 'cleliacurve3d', 'registry 118, last = villarceau3d');
assert(BOARD3D_ALL_CMDS[115] === 'scherk2nd3d' && BOARD3D_ALL_CMDS[114] === 'scherk3d' && BOARD3D_ALL_CMDS[113] === 'romansurface3d', 'history tail intact, append only');
assert(BOARD3D_VILLARCEAU_OPS.length === 1 && BOARD3D_VILLARCEAU_OPS[0] === 'villarceau3d', 'new op standalone group');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('villarceau3d')), 'new op not in frozen prefixes');
assert(VILLARCEAU_R_DEFAULT === 3 && VILLARCEAU_R_MIN === 1 && VILLARCEAU_R_MAX === 8, 'R default and bounds');
assert(VILLARCEAU_r_DEFAULT === 1.5 && VILLARCEAU_r_MIN === 0.2 && VILLARCEAU_r_MAX === 6, 'r default and bounds');
assert(VILLARCEAU_STEPS_DEFAULT === 120 && VILLARCEAU_STEPS_MIN === 60 && VILLARCEAU_STEPS_MAX === 360, 'steps default and bounds');
assert(VILLARCEAU_FAMILY_COUNT_DEFAULT === 4 && VILLARCEAU_FAMILY_COUNT_MIN === 2 && VILLARCEAU_FAMILY_COUNT_MAX === 8, 'circlesPerFamily default and bounds');
assert(VILLARCEAU_FAMILY_SEGS_DEFAULT === 60 && VILLARCEAU_FAMILY_SEGS_MIN === 24 && VILLARCEAU_FAMILY_SEGS_MAX === 180, 'familySegments default and bounds');
assert(VILLARCEAU_MERIDIANS_DEFAULT === 8 && VILLARCEAU_MERIDIANS_MIN === 2 && VILLARCEAU_MERIDIANS_MAX === 24, 'meridians default and bounds');
assert(VILLARCEAU_PARALLELS_DEFAULT === 6 && VILLARCEAU_PARALLELS_MIN === 2 && VILLARCEAU_PARALLELS_MAX === 16, 'parallels default and bounds');
assert(VILLARCEAU_MERIDIAN_SEGS === 24 && VILLARCEAU_PARALLEL_SEGS === 32 && VILLARCEAU_CENTER_SEGS === 64, 'reference torus segment constants');
assert(VILLARCEAU_QUAD_STEPS === 128 && VILLARCEAU_DIFF_H === 5e-4 && VILLARCEAU_CHECK_N === 36, 'quadrature/diff/grid constants');
assert(VILLARCEAU_GEOM_TOL === 1e-9 && VILLARCEAU_FD_TOL === 2e-4 && VILLARCEAU_CIRCUM_TOL === 5e-4, 'tolerances');
assert(VILLARCEAU_MODE_DEFAULT === 'both' && VILLARCEAU_MODES.join('-') === 'both-section-torus-families', 'mode enum');
assert(VILLARCEAU_AXES.join('') === 'xyz' && VILLARCEAU_COLORS.length === 9, 'axes and 9 colors');
assert(Object.isFrozen(VILLARCEAU_MODES) && Object.isFrozen(VILLARCEAU_AXES) && Object.isFrozen(VILLARCEAU_COLORS), 'enums frozen');
assert(VILLARCEAU_VERTEX_SIZE_DEFAULT === 0.09 && VILLARCEAU_VERTEX_SIZE_MIN === 0.01 && VILLARCEAU_VERTEX_SIZE_MAX === 1, 'vertex size default and bounds');
assert(VILLARCEAU_LABEL_LIFT_DEFAULT === 0.15 && VILLARCEAU_PLANE_SCALE_DEFAULT === 1.4 && VILLARCEAU_PLANE_SCALE_MIN === 0.2 && VILLARCEAU_PLANE_SCALE_MAX === 3, 'label lift and plane scale');
assert(num('2') === 2 && num('1.5') === 1.5, 'num()');

section('B. parametrization, torus membership, bitangent plane, circle radius');
for (const [R, r] of [[3, 1.5], [5, 3], [2, 0.5], [4, 2.5], [8, 6], [1.6, 1.2]]) {
  const c = villarceauC(R, r);
  assert(approx(c, Math.sqrt(R * R - r * r), 1e-12) && c > 0, 'c=sqrt(R^2-r^2)');
  assert(approx(Math.sin(villarceauAlpha(R, r)), r / R, 1e-12), 'sin(alpha)=r/R');
  assert(approx(Math.cos(villarceauCrossAngle(R, r)), (R * R - 2 * r * r) / (R * R), 1e-12), 'cos(psi)');
  for (const phi of [0, 0.4, 1.9, Math.PI]) {
    for (const sigma of [1, -1]) {
      for (const theta of [0, 0.31, 1.27, 2.6, 4.1, 5.3]) {
        const p = villarceauPoint(sigma, R, r, theta, phi);
        assert(villarceauTorusResidual(R, r, p) < 1e-9, 'torus standard residual');
        assert(villarceauImplicitResidual(R, r, p) < 1e-9, 'torus implicit residual');
        assert(villarceauPlaneResidual(R, r, phi, p) < 1e-9, 'bitangent plane residual');
        assert(villarceauRadiusResidual(sigma, R, r, theta, phi) < 1e-9, 'circle radius = R');
        const rho = Math.hypot(p[0], p[1]);
        assert(approx(rho, R + sigma * r * Math.cos(theta), 1e-9), 'rho=R+sigma r cos(theta)');
        assert(approx(p[2], r * Math.sin(theta), 1e-9), 'z=r sin(theta)');
      }
    }
  }
  const p0 = villarceauPoint(1, R, r, 0.7), p1 = villarceauPoint(1, R, r, 0.7 + TAU);
  assert(norm3(sub3(p0, p1)) < 1e-10, 'closed circle');
}

section('C. analytic derivatives, Frenet, kappa=1/R, tau=0, plane normal');
for (const [R, r] of [[3, 1.5], [5, 3], [2, 0.5], [4, 2.5]]) {
  for (const sigma of [1, -1]) {
    for (const theta of [0.21, 1.13, 2.77, 4.51, 6.09]) {
      const phi = 0.37;
      const fr = villarceauFrame(sigma, R, r, theta, phi);
      const fd = villarceauCurvatureFD(sigma, R, r, theta);
      const n = villarceauPlaneNormal(R, r, phi);
      assert(approx(fr.kappa, 1 / R, 1e-12) && fr.tau === 0, 'kappa=1/R, tau=0');
      assert(Math.abs(norm3(fr.T) - 1) < 1e-12 && Math.abs(norm3(fr.N) - 1) < 1e-12 && Math.abs(norm3(fr.B) - 1) < 1e-12, 'frame unit');
      assert(Math.abs(dot3(fr.T, fr.N)) < 1e-12 && Math.abs(dot3(fr.T, fr.B)) < 1e-12 && Math.abs(dot3(fr.N, fr.B)) < 1e-12, 'frame orthogonal');
      assert(Math.abs(dot3(fr.T, n)) < 1e-12 && Math.abs(dot3(fr.N, n)) < 1e-12, 'T,N lie in bitangent plane');
      assert(norm3(sub3(fr.B, [-n[0], -n[1], -n[2]])) < 1e-12, 'B = -plane normal');
      assert(norm3(sub3(fr.dP, rotPhi(phi, fd.dP))) / R < VILLARCEAU_FD_TOL, 'dP matches FD');
      assert(norm3(sub3(fr.d2P, rotPhi(phi, fd.d2P))) / R < VILLARCEAU_FD_TOL, 'd2P matches FD');
      assert(norm3(sub3(fr.d3P, rotPhi(phi, fd.d3P))) / R < VILLARCEAU_FD_TOL, 'd3P matches FD');
      assert(Math.abs(fr.speed - fd.speed) / fr.speed < 1e-5, 'speed matches FD');
      assert(Math.abs(fr.kappa - fd.kappa) / fr.kappa < VILLARCEAU_FD_TOL, 'kappa matches FD');
      assert(Math.abs(fr.tau - fd.tau) < VILLARCEAU_FD_TOL, 'tau matches FD');
      assert(norm3(sub3(fr.T, rotPhi(phi, fd.T))) < VILLARCEAU_FD_TOL, 'T matches FD');
      assert(norm3(sub3(fr.B, rotPhi(phi, fd.B))) < VILLARCEAU_FD_TOL, 'B matches FD');
    }
  }
}

section('D. tangency points, normal parallelism, cross angle psi=2 alpha');
for (const [R, r] of [[3, 1.5], [5, 3], [4, 2], [2, 0.5], [8, 6]]) {
  const c = villarceauC(R, r);
  const n = villarceauPlaneNormal(R, r, 0);
  const [Tp, Tm] = villarceauTangencyPoints(R, r, 0);
  assert(vecApprox(Tp, [0, c * c / R, r * c / R], 1e-12), 'T+ = (0, c^2/R, rc/R)');
  assert(vecApprox(Tm, [0, -c * c / R, -r * c / R], 1e-12), 'T- antipodal');
  assert(norm3(Tp) < R + 1e-9 && Math.hypot(Tp[0], Tp[1]) < R, 'T+ lies on torus tube');
  for (const T of [Tp, Tm]) {
    assert(villarceauTorusResidual(R, r, T) < 1e-9, 'tangency point on torus');
    assert(villarceauPlaneResidual(R, r, 0, T) < 1e-9, 'tangency point on plane');
    const nT = unit(villarceauTorusNormal(R, r, T));
    assert(norm3(cross3(nT, n)) < 1e-9, 'torus normal parallel plane normal');
  }
  assert(norm3(sub3(unit(villarceauTorusNormal(R, r, Tp)), [-n[0], -n[1], -n[2]])) < 1e-9, 'torus normal at T+ = -n');
  const cp = -r / R, cm = r / R, st = c / R;
  const tp = unit([-R * st, c * cp, r * cp]);
  const tm = unit([-R * st, c * cm, r * cm]);
  const psi = Math.acos(Math.min(1, Math.max(-1, dot3(tp, tm))));
  assert(approx(psi, 2 * Math.asin(r / R), 1e-9), 'cross angle psi = 2 arcsin(r/R)');
  assert(approx(Math.cos(psi), (R * R - 2 * r * r) / (R * R), 1e-9), 'cos(psi) = (R^2-2r^2)/R^2');
}

section('E. two foliations and orthogonal special case');
for (const [R, r] of [[3, 1.5], [5, 3], [2, 0.5], [4, 2]]) {
  for (let i = 0; i < 12; i++) {
    const u = (i + 0.37) * TAU / 12, v = (i + 0.61) * TAU / 12;
    const rho = R + r * Math.cos(v);
    const P = [rho * Math.cos(u), rho * Math.sin(u), r * Math.sin(v)];
    for (const sigma of [1, -1]) {
      const f = villarceauFoliation(sigma, R, r, u, v);
      const on = villarceauPoint(sigma, R, r, f.theta, f.phi);
      assert(norm3(sub3(on, P)) < 1e-9 * R, 'foliation maps torus point onto its family circle');
      assert(villarceauTorusResidual(R, r, on) < 1e-9, 'foliation point back on torus');
    }
  }
}
assert(approx(villarceauCrossAngle(Math.SQRT2 * 2, 2), Math.PI / 2, 1e-9), 'R=sqrt2 r gives orthogonal families');
assert(approx(villarceauCrossAngle(3, 1.5), Math.PI / 3, 1e-12), 'default R=3,r=1.5 gives psi=60deg');
assert(approx(villarceauAlpha(3, 1.5), Math.PI / 6, 1e-12), 'default alpha=30deg');
assert(approx(villarceauC(3, 1.5), 2.598076211353316, 1e-12), 'default c=sqrt(6.75)');
assert(approx(villarceauPolylineLength(1, 3, 1.5, 128), 3 * TAU, 3e-2), 'polyline 128 close to 2piR');
assert(approx(villarceauPolylineLength(1, 3, 1.5, 1024), 3 * TAU, 5e-5), 'polyline 1024 close to 2piR');
assert(villarceauPolylineLength(1, 6, 3, 256) - 6 * TAU < 1e-3, 'circumference scales with R');

section('F. geometry resolution and dirty-input atomic rejection');
{
  const g = villarceauGeometry({});
  assert(g.ok === true && g.R === 3 && g.r === 1.5 && g.axis === 'z' && g.mode === 'both' && g.phi === 0, 'default geometry');
  assert(approx(g.c, 2.598076211, 1e-6) && approx(g.alpha, 0.523598776, 1e-9) && approx(g.crossAngle, 1.047197551, 1e-9), 'default c/alpha/psi');
  assert(approx(g.circumference, 18.849555922, 1e-6), 'default circumference 2piR');
  assert(g.steps === 120 && g.circlesPerFamily === 4 && g.familySegments === 60 && g.meridians === 8 && g.parallels === 6, 'default discretization');
  for (const [key, val] of Object.entries(g.checks)) {
    const lim = ['derivErr', 'frenetErr', 'curvErr', 'torsionErr'].includes(key) ? VILLARCEAU_FD_TOL
      : key === 'speedErr' ? 1e-5
        : key === 'circumErr' ? VILLARCEAU_CIRCUM_TOL
          : key === 'crossAngleErr' ? 1e-6 : VILLARCEAU_GEOM_TOL;
    assert(Number.isFinite(val) && val <= lim, 'check ' + key + ' within tolerance');
  }
  const g2 = villarceauGeometry({ R: 5, r: 3, phi: 1.2, axis: 'x', center: [1, 2, 3], mode: 'section', steps: 90, circlesPerFamily: 3, familySegments: 40, meridians: 4, parallels: 3 });
  assert(g2.ok === true && g2.R === 5 && g2.r === 3 && g2.axis === 'x' && g2.mode === 'section' && g2.steps === 90, 'custom geometry');
  assert(vecApprox(g2.center, [1, 2, 3], 1e-12), 'custom center kept');
  const bads = [null, undefined, 5, [], 'villarceau3d', { center: [1, 2] }, { center: ['x', 0, 0] }, { axis: 'w' }, { mode: 'all' },
    { R: 0 }, { R: 9 }, { R: 'bad' }, { r: 0.1 }, { r: 6.5 }, { r: 'x' }, { R: 2, r: 2 }, { R: 2, r: 2.5 },
    { phi: -0.1 }, { phi: 7 }, { phi: 'x' }, { steps: 10 }, { steps: 500 }, { steps: 3.5 },
    { circlesPerFamily: 1 }, { circlesPerFamily: 9 }, { circlesPerFamily: 2.5 },
    { familySegments: 10 }, { familySegments: 200 }, { familySegments: 12.5 },
    { meridians: 1 }, { meridians: 30 }, { meridians: 4.5 }, { parallels: 1 }, { parallels: 20 }, { parallels: 3.5 }];
  for (const cmd of bads) {
    const r = villarceauGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string', 'bad geometry rejected ' + JSON.stringify(cmd));
  }
}

section('G. resolveVillarceau3D item counts, modes, id avoidance, read-only inputs');
{
  const r0 = resolveVillarceau3D({});
  assert(r0.ok === true && r0.meta.itemCount === 1197 && r0.meta.segmentCount === 1182 && r0.meta.pointCount === 6 && r0.meta.labelCount === 9, 'default resolve item counts');
  assert(r0.meta.R === 3 && r0.meta.r === 1.5 && r0.meta.c === 2.5981 && r0.meta.alphaDeg === 30 && r0.meta.crossAngleDeg === 60, 'default meta');
  assert(r0.meta.circumference === 18.8496 && r0.meta.polyLo === 18.8477 && r0.meta.polyHi === 18.8491, 'default meta circumference readouts');
  assert(r0.items.length === r0.meta.itemCount && r0.items.every((it) => it && typeof it.id === 'string' && it.type), 'all items well-formed');
  assert(new Set(r0.items.map((it) => it.id)).size === r0.items.length, 'no duplicate ids');
  assert(r0.items.some((it) => it.type === 'label' && it.text.includes('Villarceau')), 'readout label present');
  const modes = {};
  for (const mode of VILLARCEAU_MODES) modes[mode] = resolveVillarceau3D({ mode });
  assert(modes.both.meta.itemCount === 1197 && modes.section.meta.itemCount === 257, 'both 1197 / section 257');
  assert(modes.torus.meta.itemCount === 451 && modes.families.meta.itemCount === 480, 'torus 451 / families 480');
  assert(modes.section.meta.segmentCount === 251 && modes.section.meta.pointCount === 6 && modes.section.meta.labelCount === 0, 'section isolates primary circles + plane');
  assert(modes.torus.meta.segmentCount === 451 && modes.torus.meta.pointCount === 0 && modes.torus.meta.flags.asTorus === true && modes.torus.meta.flags.asPrimary === false, 'torus isolates reference torus + axis');
  assert(modes.families.meta.segmentCount === 480 && modes.families.meta.flags.asFamilies === true && modes.families.meta.flags.asTorus === false, 'families isolates two circle families');
  const toggled = resolveVillarceau3D({ mode: 'section', asPrimary: true, asPlane: false, asTorus: true, asFamilies: true, asPoints: true, asLabels: true, asReadouts: true });
  assert(toggled.ok && toggled.meta.flags.asPlane === false && toggled.meta.flags.asTorus === true && toggled.meta.flags.asFamilies === true && toggled.meta.flags.asLabels === true && toggled.meta.flags.asReadouts === true, 'explicit boolean overrides mode');
  const styled = resolveVillarceau3D({ circlePosColor: '#112233', circleNegColor: '#223344', opacity: 0.5, vertexSize: 0.2, labelLift: 0.3, planeScale: 1.8, colors: Array(9).fill('#abcdef') });
  assert(styled.ok && styled.meta.circlePosColor === '#112233' && styled.meta.circleNegColor === '#223344' && styled.meta.opacity === 0.5 && styled.meta.vertexSize === 0.2 && styled.meta.labelLift === 0.3 && styled.meta.planeScale === 1.8, 'style options');
  const state = { objects: [{ id: 'villarceau3d' }, { id: 'villarceau3d_Cp' }] };
  const avoid = resolveVillarceau3D({}, state);
  assert(avoid.ok && avoid.items.every((it) => it.id !== 'villarceau3d' && it.id !== 'villarceau3d_Cp'), 'state id avoidance');
  const cmdFreeze = Object.freeze({ op: 'villarceau3d', R: 5 });
  const rf = resolveVillarceau3D(cmdFreeze, Object.freeze({ objects: [] }));
  assert(rf.ok === true && cmdFreeze.R === 5, 'frozen cmd/state accepted without mutation');
  const bads = [null, undefined, 5, [], 'villarceau3d', { opacity: 'x' }, { circlePosColor: 123 }, { colors: ['#111111'] },
    { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, { vertexSize: 0 }, { labelLift: 9 }, { planeScale: 9 }, { planeScale: 0.1 },
    { asPrimary: 'yes' }, { asPlane: 1 }, { id: 'bad id!' }, { R: 2, r: 3 }, { mode: 'nope' }];
  for (const cmd of bads) {
    const r = resolveVillarceau3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', 'bad resolve input rejected ' + JSON.stringify(cmd));
  }
}

section('H. executor integration');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'villarceau3d', R: 3, r: 1.5 }], api);
  assert(rs.length === 1 && rs[0].op === 'villarceau3d' && rs[0].ok === true, 'executor accepts villarceau3d');
  assert(rs[0].count === rs[0].created.length && rs[0].count === 1197 && rs[0].meta.R === 3 && rs[0].meta.itemCount === 1197, 'executor count and meta');
  const rs2 = applyBoard3DCommands([{ op: 'villarceau3d', R: 2, r: 3 }], api);
  assert(rs2[0].ok === false && /严格小于/.test(rs2[0].error || ''), 'executor rejects r >= R');
  const rs3 = applyBoard3DCommands([{ op: 'villarceau3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, 'executor reports per-item failures');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D branch still accepts basic commands');
  const rsOld = applyBoard3DCommands([{ op: 'cleliacurve3d', steps: 60, meridians: 2, parallels: 2, mode: 'curve' }], api);
  assert(rsOld[0].ok === true && rsOld[0].op === 'cleliacurve3d', 'D117 cleliacurve3d still works in parallel');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const small = { mode: 'section', steps: 60, planeScale: 0.5 };
  const rs5 = applyBoard3DCommands([{ op: 'villarceau3d', id: 'dups118', ...small }, { op: 'villarceau3d', id: 'dups118', ...small }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dups118'), 'executor avoids ids from latest state');
  const ids5 = [...rs5[0].created, ...rs5[1].created].map((i) => i.id);
  assert(new Set(ids5).size === ids5.length, 'no duplicate ids across sequential commands');
}

section('I. protocol consistency on both sides');
{
  assert(BOARD3D_VILLARCEAU_PROMPT.includes('villarceau3d'), 'prompt has command name');
  assert(BOARD3D_VILLARCEAU_PROMPT.includes('Villarceau') && BOARD3D_VILLARCEAU_PROMPT.includes('斜截圆'), 'prompt has names');
  assert(BOARD3D_VILLARCEAU_PROMPT.includes('P_σ(θ)=(σ r+R cos θ, c sin θ, r sin θ)'), 'prompt has parametrization');
  assert(BOARD3D_VILLARCEAU_PROMPT.includes('κ≡1/R') && BOARD3D_VILLARCEAU_PROMPT.includes('2 arcsin(r/R)'), 'prompt has core invariants');
  assert(BOARD3D_VILLARCEAU_PROMPT.includes('torus3d') && BOARD3D_VILLARCEAU_PROMPT.includes('torusknot3d') && BOARD3D_VILLARCEAU_PROMPT.includes('sectioncylinder3d') && BOARD3D_VILLARCEAU_PROMPT.includes('2D'), 'prompt isolates other commands and 2D');
  assert(BOARD3D_VILLARCEAU_PROMPT_OPS.length === 1 && BOARD3D_VILLARCEAU_PROMPT_OPS[0] === 'villarceau3d', 'prompt ops standalone');
  assert(VILLARCEAU_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(isVillarceau3DIntent('画一个维拉尔索圆') && isVillarceau3DIntent('Villarceau circles') && isVillarceau3DIntent('环面斜截圆') && isVillarceau3DIntent('villarceau3d') && isVillarceau3DIntent('环面双切平面截出的圆'), 'intent hits');
  assert(!isVillarceau3DIntent('斜截圆柱的截面椭圆') && !isVillarceau3DIntent('斜截圆锥') && !isVillarceau3DIntent('截球所得圆') && !isVillarceau3DIntent('画一个环面结') && !isVillarceau3DIntent('torusknot3d'), 'intent isolation A');
  assert(!isVillarceau3DIntent('画一个圆柱螺旋') && !isVillarceau3DIntent('画一个半径为2的平面圆') && !isVillarceau3DIntent('3D 画一个圆'), 'intent isolation B');
  assert(isTorusKnot3DIntent('画一个环面结') && !isTorusKnot3DIntent('画一个维拉尔索圆'), 'torusknot intent not stolen');
  assert(isSectioncylinder3DIntent('斜截圆柱的截面') && !isSectioncylinder3DIntent('环面 Villarceau 斜截圆'), 'sectioncylinder intent not stolen');
  assert(isBoard3DIntent('画一个三维空间中的球'), 'base 3D board intent intact');
  assert(resolveBoardMode({ detect3d: true }, '画一个 R=3、r=1.5 的环面 Villarceau 圆') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, 'Villarceau 圆') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, 'Villarceau 圆') === '2d', 'without detect3d default stays 2D');
}

section('J. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_VILLARCEAU_PROMPT') > np.lastIndexOf('BOARD3D_CLELIA_PROMPT'), 'new section appended after D117');
  assert(np.includes('BOARD_SYSTEM_PROMPT'), '2D main prompt still present');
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
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'villarceau3d'"), 'command palette registers villarceau3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'cleliacurve3d'"), 'D117 entry still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 118 ops')), 'registry comment updated to 118 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'villarceau3d'"), 'AI readout column registers villarceau3d');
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
