/**
 * 克利利亚曲线（cleliacurve3d · D117）无头回归。
 * 运行：node tests/board3d_clelia.mjs
 */
import {
  BOARD3D_CLELIA_PROMPT, BOARD3D_CLELIA_PROMPT_OPS,
  CLELIA_INTENT_RE, isClelia3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_LOXODROME_PROMPT, isLoxodrome3DIntent,
  BOARD3D_TORUSKNOT_PROMPT, isTorusKnot3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_CLELIA_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  CLELIA_R_DEFAULT, CLELIA_R_MIN, CLELIA_R_MAX,
  CLELIA_P_DEFAULT, CLELIA_P_MIN, CLELIA_P_MAX,
  CLELIA_Q_DEFAULT, CLELIA_Q_MIN, CLELIA_Q_MAX,
  CLELIA_STEPS_DEFAULT, CLELIA_STEPS_MIN, CLELIA_STEPS_MAX,
  CLELIA_MERIDIANS_DEFAULT, CLELIA_MERIDIANS_MIN, CLELIA_MERIDIANS_MAX,
  CLELIA_PARALLELS_DEFAULT, CLELIA_PARALLELS_MIN, CLELIA_PARALLELS_MAX,
  CLELIA_MERIDIAN_SEGS, CLELIA_PARALLEL_SEGS, CLELIA_EQUATOR_SEGS,
  CLELIA_QUAD_LO, CLELIA_QUAD_HI, CLELIA_POLYLINE_N,
  CLELIA_DIFF_H, CLELIA_CHECK_N,
  CLELIA_SPHERE_TOL, CLELIA_FRENET_TOL, CLELIA_QUAD_TOL,
  CLELIA_MODE_DEFAULT, CLELIA_MODES, CLELIA_AXES, CLELIA_COLORS,
  CLELIA_VERTEX_SIZE_DEFAULT, CLELIA_VERTEX_SIZE_MIN, CLELIA_VERTEX_SIZE_MAX,
  CLELIA_LABEL_LIFT_DEFAULT, CLELIA_FRAME_SCALE_DEFAULT, CLELIA_FRAME_SCALE_MIN, CLELIA_FRAME_SCALE_MAX,
  num, cleliaGcd, cleliaPeriod, cleliaK, cleliaSpherical, cleliaPoint, cleliaBasis,
  cleliaCurvatureFD, cleliaSphereResidual, cleliaClosureResidual, cleliaLatLonResidual,
  cleliaMeusnierResidual, cleliaArcLengthSimpson, cleliaPolylineLength,
  cleliaTotalCurvatureSimpson, cleliaGeometry, resolveClelia3D,
} from '../js/board3d-clelia.js';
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
const TAU = 2 * Math.PI;

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 117 && BOARD3D_ALL_CMDS[116] === 'cleliacurve3d' && BOARD3D_ALL_CMDS[115] === 'scherk2nd3d', 'registry 117, last = cleliacurve3d');
assert(BOARD3D_ALL_CMDS[114] === 'scherk3d' && BOARD3D_ALL_CMDS[113] === 'romansurface3d' && BOARD3D_ALL_CMDS[112] === 'kleinbottle3d', 'history tail intact, append only');
assert(BOARD3D_CLELIA_OPS.length === 1 && BOARD3D_CLELIA_OPS[0] === 'cleliacurve3d', 'new op standalone group');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('cleliacurve3d')), 'new op not in frozen prefixes');
assert(CLELIA_R_DEFAULT === 2 && CLELIA_R_MIN === 0.5 && CLELIA_R_MAX === 8, 'R default and bounds');
assert(CLELIA_P_DEFAULT === 3 && CLELIA_P_MIN === 1 && CLELIA_P_MAX === 12, 'p default and bounds');
assert(CLELIA_Q_DEFAULT === 1 && CLELIA_Q_MIN === 1 && CLELIA_Q_MAX === 12, 'q default and bounds');
assert(CLELIA_STEPS_DEFAULT === 360 && CLELIA_STEPS_MIN === 60 && CLELIA_STEPS_MAX === 1440, 'steps default and bounds');
assert(CLELIA_MERIDIANS_DEFAULT === 6 && CLELIA_MERIDIANS_MIN === 2 && CLELIA_MERIDIANS_MAX === 16, 'meridians default and bounds');
assert(CLELIA_PARALLELS_DEFAULT === 4 && CLELIA_PARALLELS_MIN === 2 && CLELIA_PARALLELS_MAX === 12, 'parallels default and bounds');
assert(CLELIA_MERIDIAN_SEGS === 24 && CLELIA_PARALLEL_SEGS === 32 && CLELIA_EQUATOR_SEGS === 96, 'reference sphere segment constants');
assert(CLELIA_QUAD_LO === 128 && CLELIA_QUAD_HI === 256 && CLELIA_POLYLINE_N === 4096, 'quadrature/polyline levels');
assert(CLELIA_DIFF_H === 5e-4 && CLELIA_CHECK_N === 36, 'diff step and grid size');
assert(CLELIA_SPHERE_TOL === 1e-9 && CLELIA_FRENET_TOL === 2e-4 && CLELIA_QUAD_TOL === 1e-3, 'tolerances');
assert(CLELIA_MODE_DEFAULT === 'both' && CLELIA_MODES.join('-') === 'both-curve-sphere-frame', 'mode enum');
assert(CLELIA_AXES.join('') === 'xyz' && CLELIA_COLORS.length === 9, 'axes and 9 colors');
assert(Object.isFrozen(CLELIA_MODES) && Object.isFrozen(CLELIA_AXES) && Object.isFrozen(CLELIA_COLORS), 'enums frozen');
assert(CLELIA_VERTEX_SIZE_DEFAULT === 0.09 && CLELIA_VERTEX_SIZE_MIN === 0.01 && CLELIA_VERTEX_SIZE_MAX === 1 && CLELIA_LABEL_LIFT_DEFAULT === 0.15, 'vertex size and label lift');
assert(CLELIA_FRAME_SCALE_DEFAULT === 0.6 && CLELIA_FRAME_SCALE_MIN === 0.1 && CLELIA_FRAME_SCALE_MAX === 3, 'frame scale default and bounds');
assert(num('2') === 2 && num('1.5') === 1.5 && cleliaGcd(12, 8) === 4 && cleliaGcd(3, 1) === 1, 'num() and gcd()');

section('B. spherical parametrization, closure, latitude-longitude linearity');
for (const [p, q] of [[3, 1], [5, 2], [2, 1], [7, 3], [1, 1], [4, 3], [12, 5], [11, 12]]) {
  assert(cleliaGcd(p, q) === 1, `gcd(${p},${q})=1`);
  assert(approx(cleliaPeriod(p), TAU * p, 1e-12), `period T=2*pi*p for p=${p}`);
  assert(approx(cleliaK(p, q), q / p, 1e-12), `k=q/p for (${p},${q})`);
  for (const R of [0.5, 2, 8]) {
    for (const t of [0, 0.37, 1.5, 3.2, 7.9, TAU * p / 2]) {
      const P = cleliaPoint(R, p, q, t);
      const phi = (q / p) * t;
      assert(vecApprox(P, [R * Math.cos(phi) * Math.cos(t), R * Math.cos(phi) * Math.sin(t), R * Math.sin(phi)], 1e-12), 'P(t)=R(cos(kt)cos t,cos(kt)sin t,sin(kt))');
      assert(cleliaSphereResidual(R, p, q, t) < CLELIA_SPHERE_TOL, '|P(t)|=R (spherical)');
      assert(cleliaClosureResidual(R, p, q, t) < CLELIA_SPHERE_TOL, 'P(t+2pi p)=P(t) (closed)');
      assert(cleliaLatLonResidual(p, q, t) < CLELIA_SPHERE_TOL, 'phi=(q/p) theta');
      const sph = cleliaSpherical(p, q, t);
      assert(approx(sph.theta, t, 1e-12) && approx(sph.phi, phi, 1e-12), 'spherical angles');
    }
  }
}
assert(norm3(sub3(cleliaPoint(2, 3, 1, 0), [2, 0, 0])) < 1e-12, 'start point P(0)=(R,0,0)');
assert(Math.abs(cleliaPoint(2, 3, 1, Math.PI / 2)[2] - 2 * Math.sin(Math.PI / 6)) < 1e-12, 'mid-latitude extremum');

section('C. spherical frame, derivatives, Frenet, curvature/torsion, Meusnier');
for (const [p, q] of [[3, 1], [5, 2], [2, 1], [7, 3], [11, 12]]) {
  for (const R of [0.5, 2, 6]) {
    for (const t of [0.21, 1.13, 2.77, 4.51, 6.09]) {
      const b = cleliaBasis(R, p, q, t), fd = cleliaCurvatureFD(R, p, q, t);
      const k = q / p, phi = k * t, s = Math.sin(phi), c = Math.cos(phi);
      const A = k * k + c * c;
      const D = s * s * Math.pow(c * c + 2 * k * k, 2) + A * A * A;
      assert(vecApprox(b.er, [c * Math.cos(t), c * Math.sin(t), s], 1e-12), 'er spherical radial basis');
      assert(vecApprox(b.etheta, [-Math.sin(t), Math.cos(t), 0], 1e-12), 'e_theta basis');
      assert(vecApprox(b.ephi, [-s * Math.cos(t), -s * Math.sin(t), c], 1e-12), 'e_phi basis');
      assert(approx(dot3(b.er, b.er), 1, 1e-12) && approx(dot3(b.etheta, b.etheta), 1, 1e-12) && approx(dot3(b.ephi, b.ephi), 1, 1e-12), 'spherical basis unit');
      assert(Math.abs(dot3(b.er, b.etheta)) < 1e-12 && Math.abs(dot3(b.er, b.ephi)) < 1e-12 && Math.abs(dot3(b.etheta, b.ephi)) < 1e-12, 'spherical basis orthogonal');
      assert(vecApprox(b.P, cleliaPoint(R, p, q, t), 1e-12), 'P=R er');
      assert(approx(b.speed, R * Math.sqrt(A), 1e-12) && Math.abs(b.speed - fd.speed) / b.speed < 1e-4, '|P\'|=R sqrt(A) and FD');
      assert(norm3(sub3(b.dP, fd.dP)) / Math.max(1, norm3(b.dP)) < CLELIA_FRENET_TOL, 'analytic dP matches FD');
      assert(norm3(sub3(b.d2P, fd.d2P)) / Math.max(1, norm3(b.d2P)) < CLELIA_FRENET_TOL, 'analytic d2P matches FD');
      assert(norm3(sub3(b.d3P, fd.d3P)) / Math.max(1, norm3(b.d3P)) < CLELIA_FRENET_TOL, 'analytic d3P matches FD');
      assert(Math.abs(norm3(b.T) - 1) < 1e-12 && Math.abs(norm3(b.N) - 1) < 1e-12 && Math.abs(norm3(b.B) - 1) < 1e-12, 'Frenet frame unit');
      assert(Math.abs(dot3(b.T, b.N)) < 1e-12 && Math.abs(dot3(b.T, b.B)) < 1e-12 && Math.abs(dot3(b.N, b.B)) < 1e-12, 'Frenet frame orthogonal');
      assert(norm3(sub3(b.B, [b.T[1] * b.N[2] - b.T[2] * b.N[1], b.T[2] * b.N[0] - b.T[0] * b.N[2], b.T[0] * b.N[1] - b.T[1] * b.N[0]])) < 1e-12, 'B=T x N');
      assert(norm3(sub3(b.T, fd.T)) < CLELIA_FRENET_TOL && norm3(sub3(b.N, fd.N)) < CLELIA_FRENET_TOL && norm3(sub3(b.B, fd.B)) < CLELIA_FRENET_TOL, 'Frenet frame matches FD');
      assert(approx(b.A, A, 1e-12) && approx(b.D, D, 1e-12), 'A=k^2+c^2, D=s^2(c^2+2k^2)^2+A^3');
      assert(approx(b.kappa, Math.sqrt(D) / (R * Math.pow(A, 1.5)), 1e-12), 'kappa=sqrt(D)/(R A^{3/2})');
      assert(b.kappa >= 1 / R - 1e-12, 'kappa>=1/R lower bound');
      assert(Math.abs(b.kappa - fd.kappa) / b.kappa < CLELIA_FRENET_TOL, 'kappa matches FD');
      assert(Math.abs(b.tau - fd.tau) / Math.max(1, Math.abs(b.tau)) < CLELIA_FRENET_TOL, 'tau matches FD');
      assert(approx(b.kg, Math.abs(s) * (c * c + 2 * k * k) / (R * Math.pow(A, 1.5)), 1e-12), 'geodesic curvature kg');
      assert(Math.abs(b.kg - Math.sqrt(Math.max(0, b.kappa * b.kappa - 1 / (R * R)))) < 1e-10, 'kg=sqrt(kappa^2-1/R^2)');
      assert(cleliaMeusnierResidual(R, p, q, t) < CLELIA_SPHERE_TOL, 'Meusnier kappa(N*er)=-1/R');
    }
  }
}
// 赤道交点 phi=0 时 kappa=1/R、kg=0、tau 有限且解析
{
  const b = cleliaBasis(2, 3, 1, 0);
  assert(approx(b.kappa, 0.5, 1e-12) && approx(b.kg, 0, 1e-12), 'equator crossing: kappa=1/R, kg=0');
  assert(Number.isFinite(b.tau), 'equator crossing torsion finite');
}

section('D. Simpson/Richardson arc length vs polyline, Fenchel total curvature');
for (const [R, p, q] of [[2, 3, 1], [3, 5, 2], [1, 1, 1], [2.5, 4, 3], [0.8, 7, 3]]) {
  const lo = cleliaArcLengthSimpson(R, p, q, CLELIA_QUAD_LO);
  const hi = cleliaArcLengthSimpson(R, p, q, CLELIA_QUAD_HI);
  const rich = (16 * hi - lo) / 15;
  const poly = cleliaPolylineLength(R, p, q, CLELIA_POLYLINE_N);
  assert(Math.abs(rich - poly) / rich < CLELIA_QUAD_TOL, 'Richardson arc length matches 4096 polyline');
  assert(poly <= rich + 1e-9, 'polyline length is lower bound');
  assert(Math.abs(rich - hi) / rich < CLELIA_QUAD_TOL, 'Simpson convergence');
  const tcLo = cleliaTotalCurvatureSimpson(R, p, q, CLELIA_QUAD_LO);
  const tcHi = cleliaTotalCurvatureSimpson(R, p, q, CLELIA_QUAD_HI);
  const tcRich = (16 * tcHi - tcLo) / 15;
  assert(tcRich >= TAU - 1e-6, 'Fenchel total curvature >= 2*pi');
  assert(Math.abs(tcRich - tcHi) / tcRich < CLELIA_QUAD_TOL, 'total curvature Simpson convergence');
}
assert(approx(cleliaArcLengthSimpson(2, 3, 1, 256), 27.948835654, 1e-6), 'default arc length ~27.9488');
assert(approx(cleliaTotalCurvatureSimpson(2, 3, 1, 256), 24.307613794, 1e-6), 'default total curvature ~24.3076');
assert(cleliaArcLengthSimpson(4, 3, 1, 256) === 2 * cleliaArcLengthSimpson(2, 3, 1, 256), 'arc length scales linearly with R');
assert(approx(cleliaTotalCurvatureSimpson(4, 3, 1, 256), cleliaTotalCurvatureSimpson(2, 3, 1, 256), 1e-12), 'total curvature independent of R');

section('E. geometry resolution and dirty-input atomic rejection');
{
  const g = cleliaGeometry({});
  assert(g.ok === true && g.R === 2 && g.p === 3 && g.q === 1 && g.axis === 'z' && g.mode === 'both', 'default geometry');
  assert(approx(g.arcLength, 27.948835654, 1e-6) && approx(g.totalCurvature, 24.307613794, 1e-6), 'default arc length and total curvature');
  assert(approx(g.period, TAU * 3, 1e-12) && approx(g.k, 1 / 3, 1e-12), 'default period and k');
  assert(g.kappaMin >= 0.5 - 1e-12 && approx(g.kappaMax, 2.843182772, 1e-6), 'default curvature range');
  assert(g.tauMin < 0 && g.tauMax > 0 && approx(g.tauMin, -g.tauMax, 1e-6), 'torsion range symmetric');
  for (const [key, val] of Object.entries(g.checks)) {
    const lim = ['frenetErr', 'derivErr', 'curvErr', 'torsionErr'].includes(key) ? CLELIA_FRENET_TOL
      : key === 'speedErr' ? 1e-5
        : ['arcPolyErr', 'arcQuadErr', 'fenchelErr'].includes(key) ? CLELIA_QUAD_TOL : CLELIA_SPHERE_TOL;
    assert(Number.isFinite(val) && val <= lim, 'check ' + key + ' within tolerance');
  }
  const g2 = cleliaGeometry({ R: 3, p: 5, q: 2, axis: 'x', center: [1, 2, 3], mode: 'curve', steps: 96, meridians: 4, parallels: 3 });
  assert(g2.ok === true && g2.R === 3 && g2.p === 5 && g2.q === 2 && g2.axis === 'x' && vecApprox(g2.center, [1, 2, 3]), 'custom geometry');
  assert(approx(g2.totalCurvature, cleliaTotalCurvatureSimpson(3, 5, 2, 256), 1e-5), 'custom total curvature');
  for (const cmd of [
    null, undefined, 5, [], 'cleliacurve3d',
    { center: [1, 2] }, { center: ['x', 0, 0] }, { axis: 'w' }, { mode: 'all' },
    { R: 0 }, { R: 9 }, { R: 'bad' },
    { p: 0 }, { p: 13 }, { p: 2.5 }, { p: 'x' },
    { q: 0 }, { q: 13 }, { q: 2.5 }, { q: 'x' },
    { p: 2, q: 2 }, { p: 6, q: 3 }, { p: 10, q: 4 }, { p: 12, q: 9 },
    { steps: 10 }, { steps: 2000 }, { steps: 3.5 },
    { meridians: 1 }, { meridians: 20 }, { meridians: 4.5 },
    { parallels: 1 }, { parallels: 15 }, { parallels: 3.5 },
  ]) {
    const r = cleliaGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string', 'bad geometry rejected ' + JSON.stringify(cmd));
  }
}

section('F. resolveClelia3D item counts, modes, id avoidance, read-only inputs');
{
  const r0 = resolveClelia3D({});
  assert(r0.ok === true && r0.meta.itemCount === 770 && r0.meta.segmentCount === 757 && r0.meta.pointCount === 4 && r0.meta.labelCount === 9, 'default resolve item counts');
  assert(r0.meta.R === 2 && r0.meta.p === 3 && r0.meta.q === 1 && r0.meta.period === 18.8496, 'default meta');
  assert(r0.meta.arcLength === 27.9488 && r0.meta.polyLength === 27.9488 && r0.meta.totalCurvature === 24.3076, 'default meta readouts');
  assert(r0.meta.kappaMin === 0.5021 && r0.meta.kappaMax === 2.8432, 'default meta curvature readouts');
  assert(r0.items.length === r0.meta.itemCount && r0.items.every((it) => it && typeof it.id === 'string' && it.type), 'all items well-formed');
  assert(new Set(r0.items.map((it) => it.id)).size === r0.items.length, 'no duplicate ids');
  assert(r0.items.some((it) => it.type === 'label' && it.text.includes('Clelia curve')), 'readout label present');
  const modes = {};
  for (const mode of CLELIA_MODES) modes[mode] = resolveClelia3D({ mode });
  assert(modes.both.meta.itemCount > modes.curve.meta.itemCount && modes.both.meta.itemCount > modes.sphere.meta.itemCount, 'mode both richest');
  assert(modes.curve.meta.segmentCount === 360 && modes.curve.meta.pointCount === 0, 'mode curve isolates main curve');
  assert(modes.sphere.meta.segmentCount === 392 && modes.sphere.meta.flags.asEquator === true && modes.sphere.meta.flags.asCurve === false, 'mode sphere isolates reference sphere');
  assert(modes.frame.meta.pointCount === 4 && modes.frame.meta.flags.asFrame === true && modes.frame.meta.flags.asSphere === false, 'mode frame isolates axis/frame/points');
  const toggled = resolveClelia3D({ mode: 'curve', asFrame: true, asPoints: true, asLabels: true, asReadouts: true, asSphere: true });
  assert(toggled.ok && toggled.meta.flags.asFrame && toggled.meta.flags.asPoints && toggled.meta.flags.asLabels && toggled.meta.flags.asReadouts && toggled.meta.flags.asSphere, 'explicit boolean overrides mode');
  const styled = resolveClelia3D({ curveColor: '#112233', opacity: 0.5, vertexSize: 0.2, labelLift: 0.3, frameScale: 1.2, frameT: 2, colors: Array(9).fill('#abcdef') });
  assert(styled.ok && styled.meta.curveColor === '#112233' && styled.meta.opacity === 0.5 && styled.meta.vertexSize === 0.2 && styled.meta.labelLift === 0.3 && styled.meta.frameScale === 1.2 && styled.meta.frameT === 2, 'style options');
  const state = { objects: [{ id: 'cleliacurve3d' }, { id: 'cleliacurve3d_F' }] };
  const avoid = resolveClelia3D({}, state);
  assert(avoid.ok && avoid.items.every((it) => it.id !== 'cleliacurve3d' && it.id !== 'cleliacurve3d_F'), 'state id avoidance');
  const cmdFreeze = Object.freeze({ op: 'cleliacurve3d', R: 3 });
  const rf = resolveClelia3D(cmdFreeze, Object.freeze({ objects: [] }));
  assert(rf.ok === true && cmdFreeze.R === 3, 'frozen cmd/state accepted without mutation');
  for (const cmd of [
    null, undefined, 5, [], 'cleliacurve3d',
    { opacity: 'x' }, { curveColor: 123 }, { colors: ['#111111'] },
    { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, { vertexSize: 0 }, { labelLift: 9 },
    { frameScale: 9 }, { frameT: 99 }, { asCurve: 'yes' }, { id: 'bad id!' },
  ]) {
    const r = resolveClelia3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', 'bad resolve input rejected ' + JSON.stringify(cmd));
  }
}

section('G. executor integration');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'cleliacurve3d', R: 2 }], api);
  assert(rs.length === 1 && rs[0].op === 'cleliacurve3d' && rs[0].ok === true, 'executor accepts cleliacurve3d');
  assert(rs[0].count === rs[0].created.length && rs[0].count === 770 && rs[0].meta.R === 2 && rs[0].meta.itemCount === 770, 'executor count and meta');
  const rs2 = applyBoard3DCommands([{ op: 'cleliacurve3d', p: 2, q: 2 }], api);
  assert(rs2[0].ok === false && /互质/.test(rs2[0].error || ''), 'executor rejects non-coprime p/q');
  const rs3 = applyBoard3DCommands([{ op: 'cleliacurve3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, 'executor reports per-item failures');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D branch still accepts basic commands');
  const rsOld = applyBoard3DCommands([{ op: 'scherk2nd3d' }], api);
  assert(rsOld[0].ok === true && rsOld[0].op === 'scherk2nd3d', 'D116 scherk2nd3d still works in parallel');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const small = { steps: 60, meridians: 2, parallels: 2, mode: 'curve' };
  const rs5 = applyBoard3DCommands([{ op: 'cleliacurve3d', id: 'dups117', ...small }, { op: 'cleliacurve3d', id: 'dups117', ...small }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dups117'), 'executor avoids ids from latest state');
  const ids5 = [...rs5[0].created, ...rs5[1].created].map((i) => i.id);
  assert(new Set(ids5).size === ids5.length, 'no duplicate ids across sequential commands');
}

section('H. protocol consistency on both sides');
{
  assert(BOARD3D_CLELIA_PROMPT.includes('cleliacurve3d'), 'prompt has command name');
  assert(BOARD3D_CLELIA_PROMPT.includes('克利利亚曲线') && BOARD3D_CLELIA_PROMPT.includes('球面螺旋') && BOARD3D_CLELIA_PROMPT.includes('Clelia'), 'prompt has names');
  assert(BOARD3D_CLELIA_PROMPT.includes('P(t)=R(cos φ cos θ, cos φ sin θ, sin φ)'), 'prompt has parametrization');
  assert(BOARD3D_CLELIA_PROMPT.includes('Meusnier κ(N·er)=−1/R') && BOARD3D_CLELIA_PROMPT.includes('Fenchel'), 'prompt has core invariants');
  assert(BOARD3D_CLELIA_PROMPT.includes('loxodrome3d') && BOARD3D_CLELIA_PROMPT.includes('torusknot3d') && BOARD3D_CLELIA_PROMPT.includes('2D'), 'prompt isolates other curves and 2D');
  assert(BOARD3D_CLELIA_PROMPT_OPS.length === 1 && BOARD3D_CLELIA_PROMPT_OPS[0] === 'cleliacurve3d', 'prompt ops standalone');
  assert(CLELIA_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(isClelia3DIntent('画一个克利利亚曲线') && isClelia3DIntent('Clelia curve') && isClelia3DIntent('球面螺旋') && isClelia3DIntent('spherical spiral') && isClelia3DIntent('cleliacurve3d'), 'intent hits');
  assert(!isClelia3DIntent('画一个球面斜驶线') && !isClelia3DIntent('球面螺旋线') && !isClelia3DIntent('球面等角螺线') && !isClelia3DIntent('loxodrome3d') && !isClelia3DIntent('环面结 T(3,7)') && !isClelia3DIntent('圆柱螺旋线') && !isClelia3DIntent('helix3d') && !isClelia3DIntent('画一个半径为2的圆'), 'intent isolation');
  assert(isLoxodrome3DIntent('球面螺旋线') && !isLoxodrome3DIntent('画一个克利利亚曲线'), 'loxodrome intent not stolen');
  assert(isTorusKnot3DIntent('画一个环面结') && !isTorusKnot3DIntent('画一个克利利亚曲线'), 'torusknot intent not stolen');
  assert(!isClelia3DIntent('画一个圆柱螺旋'), 'base helix3d intent not stolen');
  assert(BOARD3D_LOXODROME_PROMPT.includes('loxodrome3d') && BOARD3D_TORUSKNOT_PROMPT.includes('torusknot3d'), 'existing prompts intact');
  assert(isBoard3DIntent('画一个三维空间中的球'), 'base 3D board intent intact');
  assert(resolveBoardMode({ detect3d: true }, '画一个 R=2、p=3、q=1 的克利利亚曲线并标出 Frenet 标架') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, '克利利亚曲线 κ≥1/R') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '克利利亚曲线') === '2d', 'without detect3d default stays 2D');
}

section('I. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_CLELIA_PROMPT') > np.lastIndexOf('BOARD3D_SCHERK2ND_PROMPT'), 'new section appended after D116');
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
  assert(n.join('\n').includes("n:'cleliacurve3d'"), 'command palette registers cleliacurve3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'scherk2nd3d'"), 'D116 entry still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 117 ops')), 'registry comment updated to 117 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'cleliacurve3d'"), 'AI readout column registers cleliacurve3d');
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
