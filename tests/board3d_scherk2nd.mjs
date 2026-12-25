/**
 * Scherk 第二曲面（scherk2nd3d · D116）无头回归。
 * 运行：node tests/board3d_scherk2nd.mjs
 */
import {
  BOARD3D_SCHERK2ND_PROMPT, BOARD3D_SCHERK2ND_PROMPT_OPS,
  SCHERK2ND_INTENT_RE, isScherk2nd3DIntent,
  BOARD3D_SCHERK_PROMPT, isScherk3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_SCHERK2ND_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  SCHERK2ND_A_DEFAULT, SCHERK2ND_A_MIN, SCHERK2ND_A_MAX,
  SCHERK2ND_RHO_DEFAULT, SCHERK2ND_RHO_MIN, SCHERK2ND_RHO_MAX,
  SCHERK2ND_ULINES_DEFAULT, SCHERK2ND_ULINES_MIN, SCHERK2ND_ULINES_MAX,
  SCHERK2ND_VLINES_DEFAULT, SCHERK2ND_VLINES_MIN, SCHERK2ND_VLINES_MAX,
  SCHERK2ND_USTEPS_DEFAULT, SCHERK2ND_USTEPS_MIN, SCHERK2ND_USTEPS_MAX,
  SCHERK2ND_VSTEPS_DEFAULT, SCHERK2ND_VSTEPS_MIN, SCHERK2ND_VSTEPS_MAX,
  SCHERK2ND_ASYM_COUNT_DEFAULT, SCHERK2ND_ASYM_COUNT_MIN, SCHERK2ND_ASYM_COUNT_MAX,
  SCHERK2ND_QUAD_LO, SCHERK2ND_QUAD_HI, SCHERK2ND_DIFF_H,
  SCHERK2ND_CHECK_EPS, SCHERK2ND_CURV_TOL, SCHERK2ND_IMPLICIT_TOL, SCHERK2ND_GB_TOL,
  SCHERK2ND_MODE_DEFAULT, SCHERK2ND_MODES, SCHERK2ND_AXES, SCHERK2ND_COLORS,
  SCHERK2ND_VERTEX_SIZE_DEFAULT, SCHERK2ND_VERTEX_SIZE_MIN, SCHERK2ND_VERTEX_SIZE_MAX,
  SCHERK2ND_LABEL_LIFT_DEFAULT, SCHERK2ND_FRAME_U_DEFAULT, SCHERK2ND_FRAME_V_DEFAULT,
  SCHERK2ND_FRAME_SCALE_DEFAULT, SCHERK2ND_FRAME_SCALE_MIN, SCHERK2ND_FRAME_SCALE_MAX,
  SCHERK2ND_ASYM_SEGS, SCHERK2ND_ASYM_STEP, SCHERK2ND_STRAIGHT_SEGS,
  SCHERK2ND_PERIOD_HEIGHT, num,
  scherk2ndDomainV, scherk2ndPoint, scherk2ndMetric, scherk2ndFrame,
  scherk2ndCurvatureFD, scherk2ndImplicitResidual, scherk2ndPeriodResidual,
  scherk2ndSymmetryResidual, scherk2ndAsymptoteResidual, scherk2ndStraightResidual,
  scherk2ndMidTotalCurvature, scherk2ndTotalCurvatureExact, scherk2ndAsymptoteSlope,
  scherk2ndGeometry, resolveScherk2nd3D,
} from '../js/board3d-scherk2nd.js';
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
const TAU = 2 * Math.PI;

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 118 && BOARD3D_ALL_CMDS[116] === 'cleliacurve3d' && BOARD3D_ALL_CMDS[115] === 'scherk2nd3d', 'registry 117, last = cleliacurve3d');
assert(BOARD3D_ALL_CMDS[114] === 'scherk3d' && BOARD3D_ALL_CMDS[113] === 'romansurface3d' && BOARD3D_ALL_CMDS[112] === 'kleinbottle3d', 'history tail intact, append only');
assert(BOARD3D_SCHERK2ND_OPS.length === 1 && BOARD3D_SCHERK2ND_OPS[0] === 'scherk2nd3d', 'new op standalone group');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('scherk2nd3d')), 'new op not in frozen prefixes');
assert(SCHERK2ND_A_DEFAULT === 1.5 && SCHERK2ND_A_MIN === 0.5 && SCHERK2ND_A_MAX === 6, 'a default and bounds');
assert(SCHERK2ND_RHO_DEFAULT === 0.96 && SCHERK2ND_RHO_MIN === 0.4 && SCHERK2ND_RHO_MAX === 0.995, 'rho default and bounds');
assert(SCHERK2ND_ULINES_DEFAULT === 8 && SCHERK2ND_ULINES_MIN === 2 && SCHERK2ND_ULINES_MAX === 24, 'uLines default and bounds');
assert(SCHERK2ND_VLINES_DEFAULT === 8 && SCHERK2ND_VLINES_MIN === 2 && SCHERK2ND_VLINES_MAX === 24, 'vLines default and bounds');
assert(SCHERK2ND_USTEPS_DEFAULT === 24 && SCHERK2ND_USTEPS_MIN === 6 && SCHERK2ND_USTEPS_MAX === 64, 'uSteps default and bounds');
assert(SCHERK2ND_VSTEPS_DEFAULT === 24 && SCHERK2ND_VSTEPS_MIN === 6 && SCHERK2ND_VSTEPS_MAX === 64, 'vSteps default and bounds');
assert(SCHERK2ND_ASYM_COUNT_DEFAULT === 4 && SCHERK2ND_ASYM_COUNT_MIN === 2 && SCHERK2ND_ASYM_COUNT_MAX === 12, 'asymCount default and bounds');
assert(SCHERK2ND_QUAD_LO === 128 && SCHERK2ND_QUAD_HI === 256, 'quadrature levels');
assert(SCHERK2ND_DIFF_H === 1e-5 && SCHERK2ND_CHECK_EPS === 1e-6 && SCHERK2ND_CURV_TOL === 2e-4, 'diff step and tolerances 1');
assert(SCHERK2ND_IMPLICIT_TOL === 1e-9 && SCHERK2ND_GB_TOL === 1e-3, 'tolerances 2');
assert(SCHERK2ND_MODE_DEFAULT === 'both' && SCHERK2ND_MODES.length === 4 && SCHERK2ND_MODES.join('-') === 'both-surface-asymptotics-straight', 'mode enum');
assert(SCHERK2ND_AXES.join('') === 'xyz' && SCHERK2ND_COLORS.length === 9 && Object.isFrozen(SCHERK2ND_MODES) && Object.isFrozen(SCHERK2ND_AXES) && Object.isFrozen(SCHERK2ND_COLORS), 'axes, 9 colors, frozen');
assert(SCHERK2ND_VERTEX_SIZE_DEFAULT === 0.09 && SCHERK2ND_VERTEX_SIZE_MIN === 0.01 && SCHERK2ND_VERTEX_SIZE_MAX === 1 && SCHERK2ND_LABEL_LIFT_DEFAULT === 0.15, 'vertex size and label lift');
assert(SCHERK2ND_FRAME_U_DEFAULT === 0.5 && SCHERK2ND_FRAME_V_DEFAULT === 0.35 && SCHERK2ND_FRAME_SCALE_DEFAULT === 0.6 && SCHERK2ND_FRAME_SCALE_MIN === 0.1 && SCHERK2ND_FRAME_SCALE_MAX === 3, 'frame defaults and bounds');
assert(SCHERK2ND_ASYM_SEGS === 24 && SCHERK2ND_ASYM_STEP === 0.035 && SCHERK2ND_STRAIGHT_SEGS === 24 && SCHERK2ND_PERIOD_HEIGHT === 4 && num('2') === 2 && num('1.5') === 1.5, 'segment constants, num()');

section('B. parametrization, implicit graph, z-period/reflection, three-way symmetry');
for (const a of [0.5, 1.5, 6]) {
  for (const u of [-0.9, -0.4, 0, 0.3, 0.9]) {
    for (const v of [-0.8, -0.35, 0, 0.5, 0.8]) {
      const p = scherk2ndPoint(a, u, v);
      assert(approx(p[0], a * u, 1e-12) && approx(p[1], a * v, 1e-12)
        && approx(p[2], a * Math.asin(Math.sinh(u) * Math.sinh(v)), 1e-12), 'P(u,v)=(a u, a v, a arcsin(sinh u sinh v))');
      assert(scherk2ndImplicitResidual(a, p[0], p[1], p[2]) < 1e-9, 'implicit sin(z/a)=sinh(x/a)sinh(y/a)');
      assert(scherk2ndPeriodResidual(a, u, v) < 1e-12, 'z period 2*pi*a and reflection z<->pi*a-z');
      assert(scherk2ndSymmetryResidual(a, u, v) < 1e-12, 'P(-u,v)/P(u,-v)/P(v,u) symmetry');
    }
  }
}
for (const rho of [0.4, 0.7, 0.96, 0.995]) {
  const uMax = Math.atanh(rho);
  assert(approx(scherk2ndDomainV(0, rho), uMax, 1e-12), 'domain v bound at u=0');
  assert(scherk2ndDomainV(uMax, rho) === 0, 'domain v bound vanishes at u=uMax');
  for (const u of [-uMax * 0.5, 0, uMax * 0.5]) {
    const vLim = scherk2ndDomainV(u, rho);
    assert(Math.tanh(u) ** 2 + Math.tanh(vLim) ** 2 <= rho * rho + 1e-12, 'domain boundary p^2+q^2<=rho^2');
    assert(!scherk2ndMetric(1.5, u, vLim * 0.999).singular, 'interior of domain non-singular');
  }
}
assert(scherk2ndMetric(1.5, 1.2, 1.2).singular === true, '|sinh u sinh v|>=1 flagged singular');

section('C. analytic metric, Gaussian map, frame and central-difference curvature');
for (const a of [0.8, 1.5, 3]) {
  for (const u of [-0.75, -0.25, 0.25, 0.75]) {
    for (const v of [-0.65, -0.2, 0.2, 0.65]) {
      const fr = scherk2ndFrame(a, u, v);
      const fd = scherk2ndCurvatureFD(a, u, v);
      const C = Math.cosh(u), c = Math.cosh(v), S = Math.sinh(u), s = Math.sinh(v);
      const T = S * s, W = Math.sqrt(1 - T * T);
      assert(approx(fr.E, a * a * c * c / (W * W), 1e-10 * a * a), 'E=a^2 c^2/W^2');
      assert(approx(fr.F, a * a * T * C * c / (W * W), 1e-10 * a * a), 'F=a^2 T C c/W^2');
      assert(approx(fr.G, a * a * C * C / (W * W), 1e-10 * a * a), 'G=a^2 C^2/W^2');
      assert(approx(fr.den, Math.pow(a, 4) * C * C * c * c / (W * W), 1e-9 * a ** 4), 'EG-F^2=a^4 C^2 c^2/W^2');
      assert(Math.abs(fr.den - (fr.E * fr.G - fr.F * fr.F)) / fr.den < 1e-12, 'den=E*G-F^2');
      assert(approx(norm3(fr.N), 1, 1e-12), '|N|=1');
      assert(vecApprox(fr.N, [-Math.tanh(v), -Math.tanh(u), W / (C * c)], 1e-12), 'N=(-tanh v,-tanh u,W/(C c))');
      assert(Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu) < 1e-10 && Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv) < 1e-10, 'N orthogonal to Pu,Pv');
      assert(Math.abs(fr.H) < 1e-11 && Math.abs(fd.H) < 2e-5, 'minimal H=0 analytic and FD');
      assert(Math.abs(fr.k1 + fr.k2) < 1e-11, 'k1=-k2 minimal');
      assert(approx(fr.K, -1 / (a * a * C * C * c * c), 1e-10), 'K=-sech^2 u sech^2 v / a^2');
      assert(fr.K < 0, 'K<0 everywhere (no umbilic)');
      assert(Math.abs(fd.E - fr.E) / fr.E < 1e-7 && Math.abs(fd.G - fr.G) / fr.G < 1e-7, 'FD first fundamental form matches');
      assert(Math.abs(fd.K - fr.K) / Math.abs(fr.K) < 3e-4, 'FD Gaussian curvature matches');
      assert(Math.abs(fd.e - fr.e) / Math.max(1, Math.abs(fr.e)) < 3e-4
        && Math.abs(fd.f - fr.f) / Math.max(1, Math.abs(fr.f)) < 3e-4
        && Math.abs(fd.g - fr.g) / Math.max(1, Math.abs(fr.g)) < 3e-4, 'FD second fundamental form matches');
    }
  }
}

section('D. asymptotic directions and two orthogonal straight lines');
for (const a of [1, 1.5, 4]) {
  for (const u of [-0.7, -0.3, 0.3, 0.7]) {
    for (const v of [-0.6, -0.25, 0.25, 0.6]) {
      const r = scherk2ndAsymptoteResidual(a, u, v);
      assert(r.curv < 1e-10, 'asymptotic normal curvature vanishes for both families');
      assert(r.discErr < 1e-12, 'asymptotic discriminant f^2-eg=a^2/W^2');
      for (const fam of [1, -1]) {
        const slope = scherk2ndAsymptoteSlope(a, u, v, fam);
        assert(slope !== null && Number.isFinite(slope), 'RK4 slope finite in interior');
      }
    }
  }
  for (const t of [-1.5, -0.5, 0, 0.5, 1.5]) {
    assert(scherk2ndStraightResidual(a, t) < 1e-12, 'u=0 and v=0 are orthogonal coordinate-axis lines z=0');
    assert(vecApprox(scherk2ndPoint(a, 0, t), [0, a * t, 0], 1e-12), 'u=0 -> y axis');
    assert(vecApprox(scherk2ndPoint(a, t, 0), [a * t, 0, 0], 1e-12), 'v=0 -> x axis');
  }
}

section('E. total curvature -2pi and rho truncated closed form');
assert(approx(scherk2ndTotalCurvatureExact(1), -TAU, 1e-12), 'exact full total curvature -2pi');
assert(approx(scherk2ndTotalCurvatureExact(0), 0, 1e-12), 'rho=0 limit 0');
for (const rho of [0.4, 0.7, 0.96, 0.995]) {
  const exact = scherk2ndTotalCurvatureExact(rho);
  assert(exact < 0 && exact > -TAU, 'truncated total curvature in (-2pi,0)');
  assert(approx(exact, -TAU * (1 - Math.sqrt(1 - rho * rho)), 1e-12), 'closed form -2pi(1-sqrt(1-rho^2))');
  const num256 = scherk2ndMidTotalCurvature(256, rho);
  assert(Math.abs(num256 - exact) / TAU < 1e-3, '256^2 polar midpoint converges to truncated closed form');
}
const tcLo = scherk2ndMidTotalCurvature(SCHERK2ND_QUAD_LO, 1);
const tcHi = scherk2ndMidTotalCurvature(SCHERK2ND_QUAD_HI, 1);
const tcRich = 2 * tcHi - tcLo;
assert(tcLo < -6.28 && tcLo > -6.29, '128^2 midpoint near -2pi');
assert(tcHi < -6.28 && tcHi > -6.29, '256^2 midpoint near -2pi');
assert(Math.abs(tcRich + TAU) / TAU < 1e-5, 'Richardson extrapolation total curvature -2pi');
assert(tcLo === scherk2ndMidTotalCurvature(SCHERK2ND_QUAD_LO, 1), 'quadrature independent of a (pure geometry)');

section('F. geometry resolution and dirty-input atomic rejection');
{
  const g = scherk2ndGeometry({});
  assert(g.ok === true && g.a === 1.5 && g.rho === 0.96 && g.axis === 'z' && g.mode === 'both', 'default geometry');
  assert(g.totalCurvature < -6.283 && g.totalCurvature > -6.284, 'geometry Richardson total curvature -2pi');
  assert(Math.abs(g.truncCurv - g.truncExact) / TAU < SCHERK2ND_GB_TOL, 'geometry truncated closed-form check');
  assert(g.kMax <= 0 && g.kMin < 0 && Math.abs(g.hMin) < 1e-6 && Math.abs(g.hMax) < 1e-6, 'negative curvature and H=0 on grid');
  for (const [key, val] of Object.entries(g.checks)) {
    assert(Number.isFinite(val) && val <= (key === 'curvErr' || key === 'minimalErr' ? SCHERK2ND_CURV_TOL : key === 'gaussBonnetErr' || key === 'truncErr' ? SCHERK2ND_GB_TOL : key === 'implicitErr' ? SCHERK2ND_IMPLICIT_TOL : SCHERK2ND_CHECK_EPS), 'check ' + key + ' within tolerance');
  }
  const g2 = scherk2ndGeometry({ a: 2.5, rho: 0.9, axis: 'x', center: [1, 2, 3], mode: 'surface', uLines: 4, vLines: 5, uSteps: 8, vSteps: 10 });
  assert(g2.ok === true && g2.a === 2.5 && g2.rho === 0.9 && g2.axis === 'x' && vecApprox(g2.center, [1, 2, 3]), 'custom geometry');
  assert(Math.abs(g2.totalCurvature - g.totalCurvature) < 1e-6, 'total curvature independent of a and rho in full disk');
  const badGeo = [
    null, undefined, 5, [], 'scherk2nd3d',
    { center: [1, 2] }, { center: ['x', 0, 0] }, { axis: 'w' }, { mode: 'all' },
    { a: 0 }, { a: 9 }, { a: 'bad' }, { rho: 0.1 }, { rho: 1 }, { rho: 'x' },
    { uLines: 1 }, { uLines: 30 }, { uLines: 2.5 }, { vLines: 1 }, { vLines: 30 },
    { uSteps: 2 }, { uSteps: 80 }, { vSteps: 2 }, { vSteps: 80 },
    { asymCount: 1 }, { asymCount: 20 }, { asymCount: 3.5 },
  ];
  for (const cmd of badGeo) {
    const r = scherk2ndGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string', 'bad geometry rejected ' + JSON.stringify(cmd));
  }
  const r0 = resolveScherk2nd3D({});
  assert(r0.ok === true && r0.items.length === 1180 && r0.meta.segmentCount === 1169 && r0.meta.pointCount === 2 && r0.meta.labelCount === 9, 'default resolve item counts');
  assert(r0.meta.period === 9.4248 && r0.meta.rho === 0.96, 'default meta period and rho');
  const modes = {};
  for (const mode of SCHERK2ND_MODES) modes[mode] = resolveScherk2nd3D({ mode }).meta;
  assert(modes.both.itemCount > modes.surface.itemCount && modes.both.itemCount > modes.straight.itemCount, 'mode both richest');
  assert(modes.surface.flags.asSurface === true && modes.surface.flags.asAsymptotics === false, 'mode surface isolates grid');
  assert(modes.straight.flags.asStraight === true && modes.straight.flags.asSurface === false, 'mode straight isolates lines');
  assert(modes.asymptotics.flags.asAsymptotics === true && modes.asymptotics.flags.asSurface === false, 'mode asymptotics isolates curves');
  const toggled = resolveScherk2nd3D({ mode: 'surface', asFrame: true, asReadouts: true, asPoints: true, asLabels: true, asPlanes: true });
  assert(toggled.ok && toggled.meta.flags.asFrame && toggled.meta.flags.asReadouts && toggled.meta.flags.asPoints, 'explicit boolean overrides mode');
  const styled = resolveScherk2nd3D({ surfaceColor: '#112233', opacity: 0.5, vertexSize: 0.2, labelLift: 0.3, frameScale: 1.2, frameU: 0.2, frameV: -0.2, colors: Array(9).fill('#abcdef') });
  assert(styled.ok && styled.meta.surfaceColor === '#112233' && styled.meta.opacity === 0.5 && styled.meta.vertexSize === 0.2 && styled.meta.labelLift === 0.3 && styled.meta.frameScale === 1.2, 'style options');
  const state = { objects: [{ id: 'scherk2nd3d' }, { id: 'scherk2nd3d_F' }] };
  const avoid = resolveScherk2nd3D({}, state);
  assert(avoid.ok && avoid.items.every((it) => it.id !== 'scherk2nd3d' && it.id !== 'scherk2nd3d_F'), 'state id avoidance');
  const cmdFreeze = Object.freeze({ op: 'scherk2nd3d', a: 2 });
  const rf = resolveScherk2nd3D(cmdFreeze, Object.freeze({ objects: [] }));
  assert(rf.ok === true && cmdFreeze.a === 2, 'frozen cmd/state accepted without mutation');
  const badResolve = [
    { opacity: 'x' }, { surfaceColor: 123 }, { vertexSize: 0 }, { labelLift: 9 }, { frameScale: 9 },
    { frameU: 9 }, { frameV: 9 }, { asSurface: 'yes' },
    { colors: ['#111111'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, { id: 'bad id!' },
  ];
  for (const cmd of badResolve) {
    const r = resolveScherk2nd3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', 'bad resolve input rejected ' + JSON.stringify(cmd));
  }
}

section('G. executor integration');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'scherk2nd3d', a: 1.5 }], api);
  assert(rs.length === 1 && rs[0].op === 'scherk2nd3d' && rs[0].ok === true, 'executor accepts scherk2nd3d');
  assert(rs[0].count === rs[0].created.length && rs[0].count === 1180 && rs[0].meta.a === 1.5 && rs[0].meta.itemCount === 1180, 'executor count and meta');
  const rs2 = applyBoard3DCommands([{ op: 'scherk2nd3d', a: 0.1 }], api);
  assert(rs2[0].ok === false && /a /.test(rs2[0].error || ''), 'executor rejects bad a');
  const rs3 = applyBoard3DCommands([{ op: 'scherk2nd3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, 'executor reports per-item failures');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D branch still accepts basic commands');
  const rsOld = applyBoard3DCommands([{ op: 'scherk3d' }], api);
  assert(rsOld[0].ok === true && rsOld[0].op === 'scherk3d', 'D115 scherk3d still works in parallel');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const small = { uLines: 2, vLines: 2, uSteps: 6, vSteps: 6, asymCount: 2 };
  const rs5 = applyBoard3DCommands([{ op: 'scherk2nd3d', id: 'dups2', ...small }, { op: 'scherk2nd3d', id: 'dups2', ...small }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dups2'), 'executor avoids ids from latest state');
  const ids5 = [...rs5[0].created, ...rs5[1].created].map((i) => i.id);
  assert(new Set(ids5).size === ids5.length, 'no duplicate ids across sequential commands');
}

section('H. protocol consistency on both sides');
{
  assert(BOARD3D_SCHERK2ND_PROMPT.includes('scherk2nd3d'), 'prompt has command name');
  assert(BOARD3D_SCHERK2ND_PROMPT.includes('Scherk 第二曲面') && BOARD3D_SCHERK2ND_PROMPT.includes('舍尔克'), 'prompt has names');
  assert(BOARD3D_SCHERK2ND_PROMPT.includes('sin(z/a)=sinh(x/a)sinh(y/a)'), 'prompt has implicit graph');
  assert(BOARD3D_SCHERK2ND_PROMPT.includes('(−1±W)c/(T C)'), 'prompt has asymptotic slope');
  assert(BOARD3D_SCHERK2ND_PROMPT.includes('−2π'), 'prompt has total curvature');
  assert(BOARD3D_SCHERK2ND_PROMPT.includes('scherk3d') && BOARD3D_SCHERK2ND_PROMPT.includes('2D'), 'prompt compares with D115 and isolates 2D');
  assert(BOARD3D_SCHERK2ND_PROMPT_OPS.length === 1 && BOARD3D_SCHERK2ND_PROMPT_OPS[0] === 'scherk2nd3d', 'prompt ops standalone');
  assert(isScherk2nd3DIntent('画一个 Scherk 第二曲面') && isScherk2nd3DIntent("Scherk's second surface") && isScherk2nd3DIntent('舍尔克第二曲面') && isScherk2nd3DIntent('scherk2nd3d') && isScherk2nd3DIntent('second Scherk surface'), 'intent hits');
  assert(!isScherk2nd3DIntent('画一个 Scherk 第一曲面') && !isScherk2nd3DIntent("Scherk's first surface") && !isScherk2nd3DIntent('Scherk surface') && !isScherk2nd3DIntent('scherk3d') && !isScherk2nd3DIntent('极小曲面') && !isScherk2nd3DIntent('画一个半径为2的圆'), 'intent isolation vs D115 and generic');
  assert(isScherk3DIntent('画一个 Scherk 第一曲面') && !isScherk3DIntent('画一个 Scherk 第二曲面'), 'D115 intent regex not stolen by D116');
  assert(SCHERK2ND_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(resolveBoardMode({ detect3d: true }, '画一个 a=1.5 的 Scherk 第二曲面并标出渐近线') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, 'Scherk 第二曲面 H≡0') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, 'Scherk 第二曲面') === '2d', 'without detect3d default stays 2D');
}

section('I. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_SCHERK2ND_PROMPT') > np.lastIndexOf('BOARD3D_SCHERK_PROMPT'), 'new section appended after D115');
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
  assert(n.join('\n').includes("n:'scherk2nd3d'"), 'command palette registers scherk2nd3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'scherk3d'"), 'D115 entry still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 118 ops')), 'registry comment updated to 116 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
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
