/**
 * Scherk 第一曲面（scherk3d · D115）无头回归。
 * 运行：node tests/board3d_scherk.mjs
 */
import {
  BOARD3D_SCHERK_PROMPT, BOARD3D_SCHERK_PROMPT_OPS,
  SCHERK_INTENT_RE, isScherk3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_SCHERK_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  SCHERK_A_DEFAULT, SCHERK_A_MIN, SCHERK_A_MAX,
  SCHERK_ULINES_DEFAULT, SCHERK_ULINES_MIN, SCHERK_ULINES_MAX,
  SCHERK_VLINES_DEFAULT, SCHERK_VLINES_MIN, SCHERK_VLINES_MAX,
  SCHERK_USTEPS_DEFAULT, SCHERK_USTEPS_MIN, SCHERK_USTEPS_MAX,
  SCHERK_VSTEPS_DEFAULT, SCHERK_VSTEPS_MIN, SCHERK_VSTEPS_MAX,
  SCHERK_ASYM_COUNT_DEFAULT, SCHERK_ASYM_COUNT_MIN, SCHERK_ASYM_COUNT_MAX,
  SCHERK_QUAD_LO, SCHERK_QUAD_HI, SCHERK_DIFF_H,
  SCHERK_CHECK_EPS, SCHERK_CURV_TOL, SCHERK_IMPLICIT_TOL, SCHERK_GB_TOL,
  SCHERK_U_LIM, SCHERK_MODE_DEFAULT, SCHERK_MODES, SCHERK_AXES, SCHERK_COLORS,
  SCHERK_VERTEX_SIZE_DEFAULT, SCHERK_VERTEX_SIZE_MIN, SCHERK_VERTEX_SIZE_MAX,
  SCHERK_LABEL_LIFT_DEFAULT, SCHERK_FRAME_U_DEFAULT, SCHERK_FRAME_V_DEFAULT,
  SCHERK_FRAME_SCALE_DEFAULT, SCHERK_FRAME_SCALE_MIN, SCHERK_FRAME_SCALE_MAX,
  SCHERK_ASYM_SEGS, SCHERK_STRAIGHT_SEGS, SCHERK_PLANE_HEIGHT, num,
  scherkPoint, scherkMetric, scherkFrame, scherkCurvatureFD,
  scherkImplicitResidual, scherkPeriodResidual, scherkAsymptoteResidual,
  scherkStraightResidual, scherkMidTotalCurvature,
  scherkGeometry, resolveScherk3D,
} from '../js/board3d-scherk.js';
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
assert(BOARD3D_ALL_CMDS.length === 115 && BOARD3D_ALL_CMDS[114] === 'scherk3d', 'registry 115, last = scherk3d');
assert(BOARD3D_ALL_CMDS[113] === 'romansurface3d' && BOARD3D_ALL_CMDS[112] === 'kleinbottle3d' && BOARD3D_ALL_CMDS[111] === 'dini3d', 'history tail intact, append only');
assert(BOARD3D_SCHERK_OPS.length === 1 && BOARD3D_SCHERK_OPS[0] === 'scherk3d', 'new op standalone group');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('scherk3d')), 'new op not in frozen prefixes');
assert(SCHERK_A_DEFAULT === 1.5 && SCHERK_A_MIN === 0.5 && SCHERK_A_MAX === 6, 'a default and bounds');
assert(SCHERK_ULINES_DEFAULT === 8 && SCHERK_ULINES_MIN === 2 && SCHERK_ULINES_MAX === 24, 'uLines default and bounds');
assert(SCHERK_VLINES_DEFAULT === 8 && SCHERK_VLINES_MIN === 2 && SCHERK_VLINES_MAX === 24, 'vLines default and bounds');
assert(SCHERK_USTEPS_DEFAULT === 24 && SCHERK_USTEPS_MIN === 6 && SCHERK_USTEPS_MAX === 64, 'uSteps default and bounds');
assert(SCHERK_VSTEPS_DEFAULT === 24 && SCHERK_VSTEPS_MIN === 6 && SCHERK_VSTEPS_MAX === 64, 'vSteps default and bounds');
assert(SCHERK_ASYM_COUNT_DEFAULT === 4 && SCHERK_ASYM_COUNT_MIN === 2 && SCHERK_ASYM_COUNT_MAX === 12, 'asymCount default and bounds');
assert(SCHERK_QUAD_LO === 128 && SCHERK_QUAD_HI === 256, 'quadrature levels');
assert(SCHERK_DIFF_H === 1e-5 && SCHERK_CHECK_EPS === 1e-6 && SCHERK_CURV_TOL === 2e-4, 'diff step and tolerances 1');
assert(SCHERK_IMPLICIT_TOL === 1e-9 && SCHERK_GB_TOL === 1e-3, 'tolerances 2');
assert(SCHERK_U_LIM > 1.39 && SCHERK_U_LIM < Math.PI / 2, 'u clip limit');
assert(SCHERK_MODE_DEFAULT === 'both' && SCHERK_MODES.length === 4 && SCHERK_MODES.join('-') === 'both-surface-asymptotics-straight', 'mode enum');
assert(SCHERK_AXES.join('') === 'xyz' && SCHERK_COLORS.length === 9 && Object.isFrozen(SCHERK_MODES) && Object.isFrozen(SCHERK_AXES) && Object.isFrozen(SCHERK_COLORS), 'axes, 9 colors, frozen');
assert(SCHERK_VERTEX_SIZE_DEFAULT === 0.09 && SCHERK_VERTEX_SIZE_MIN === 0.01 && SCHERK_VERTEX_SIZE_MAX === 1 && SCHERK_LABEL_LIFT_DEFAULT === 0.15, 'vertex size and label lift');
assert(SCHERK_FRAME_U_DEFAULT === 0.5 && SCHERK_FRAME_V_DEFAULT === 0.35 && SCHERK_FRAME_SCALE_DEFAULT === 0.6 && SCHERK_FRAME_SCALE_MIN === 0.1 && SCHERK_FRAME_SCALE_MAX === 3, 'frame defaults and bounds');
assert(SCHERK_ASYM_SEGS === 24 && SCHERK_STRAIGHT_SEGS === 24 && SCHERK_PLANE_HEIGHT === 4 && num('2') === 2 && num('1.5') === 1.5, 'segment constants, num()');

section('B. parametrization, implicit graph, pi*a double periodicity');
for (const a of [0.5, 1.5, 6]) {
  for (const u of [-1.2, -0.5, 0, 0.3, 1.1]) {
    for (const v of [-1.1, -0.4, 0, 0.7, 1.2]) {
      const p = scherkPoint(a, u, v);
      assert(approx(p[0], a * u, 1e-12) && approx(p[1], a * v, 1e-12)
        && approx(p[2], a * Math.log(Math.cos(u) / Math.cos(v)), 1e-12), 'P(u,v)=(a u, a v, a ln(cos u/cos v))');
      assert(scherkImplicitResidual(a, p[0], p[1], p[2]) < 1e-12, 'implicit z = a ln|cos(x/a)/cos(y/a)|');
      assert(scherkPeriodResidual(a, u, v) < 1e-12, 'double period: P(u+pi,v)=P(u,v)+[pi a,0,0], P(u,v+pi)=P(u,v)+[0,pi a,0]');
    }
  }
}

section('C. analytic metric, frame, and independent central-difference recomputation');
{
  const a = 1.5;
  for (const u of [-1.1, -0.6, 0.2, 1.0]) {
    for (const v of [-0.9, -0.2, 0.5, 1.2]) {
      const tu = Math.tan(u), tv = Math.tan(v);
      const su = 1 / Math.cos(u), sv = 1 / Math.cos(v);
      const W0 = 1 + tu * tu + tv * tv;
      const m = scherkMetric(a, u, v);
      assert(approx(m.E, a * a * su * su, 1e-12 * Math.max(1, m.E)), 'E = a^2 sec^2 u');
      assert(approx(m.F, -a * a * tu * tv, 1e-12 * Math.max(1, Math.abs(m.F))), 'F = -a^2 tan u tan v');
      assert(approx(m.G, a * a * sv * sv, 1e-12 * Math.max(1, m.G)), 'G = a^2 sec^2 v');
      assert(approx(m.W0, W0, 1e-12) && approx(m.den, Math.pow(a, 4) * W0, 1e-12 * m.den), 'EG-F2 = a^4 W0');
      assert(approx(m.areaDensity, Math.sqrt(m.den), 1e-12), 'area density sqrt(EG-F2)');
      const fr = scherkFrame(a, u, v);
      const fd = scherkCurvatureFD(a, u, v);
      assert(fr.singular === false && approx(norm3(fr.N), 1, 1e-12), '|N|=1');
      assert(approx(fr.N[2], 1 / Math.sqrt(W0), 1e-12) && fr.N[2] > 0, 'N points upward');
      assert(Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu) < 1e-9 && Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv) < 1e-9, 'N orthogonal to Pu and Pv');
      assert(approx(fr.E, fd.E, 1e-5 * Math.max(1, fr.E)) && approx(fr.F, fd.F, 1e-4 * Math.max(1, Math.abs(fr.F)) + 1e-9) && approx(fr.G, fd.G, 1e-5 * Math.max(1, fr.G)), 'E,F,G match central differences');
      assert(approx(fr.e, fd.e, 2e-4 * Math.max(1, Math.abs(fr.e))) && approx(fr.f, fd.f, 2e-4 * Math.max(1, Math.abs(fr.f))) && approx(fr.g, fd.g, 2e-4 * Math.max(1, Math.abs(fr.g))), 'e,f,g match central differences');
      assert(approx(fr.H, fd.H, 2e-4) && approx(fr.K, fd.K, 2e-4 * Math.max(1, Math.abs(fr.K))), 'H,K match central differences');
      assert(Math.abs(fr.H) < 1e-12 && Math.abs(fd.H) < 1e-4, 'minimal H = 0 both analytic and FD');
      assert(approx(fr.K, -su * su * sv * sv / (a * a * W0 * W0), 1e-12), 'closed form K = -sec2u sec2v/(a2 W0^2)');
      assert(fr.K < 0 && approx(fr.k1, su * sv / (a * W0), 1e-12) && approx(fr.k2, -fr.k1, 1e-12), 'hyperbolic everywhere, k1 = -k2, no umbilics');
    }
  }
}

section('D. asymptotic direction closed form and straight lines on surface');
{
  const a = 1.5;
  for (const u of [-1.0, -0.3, 0.4, 1.1]) {
    for (const v of [-0.8, 0.1, 0.6, 1.0]) {
      const as = scherkAsymptoteResidual(a, u, v);
      assert(as.curv < 1e-10, 'asymptotic normal curvature dv/du = +/-cos v/cos u is 0');
      assert(as.invErr < 1e-8, 'Gudermannian invariant asinh(tan v) - asinh(tan u) conserved');
      const G = (t) => Math.asinh(Math.tan(t));
      assert(Math.abs((G(v) - G(u)) - (G(v) - G(u))) < 1e-15, 'closed-form branch identity');
    }
  }
  for (let i = 0; i <= 10; i++) {
    const t = -SCHERK_U_LIM + 2 * SCHERK_U_LIM * i / 10;
    assert(scherkStraightResidual(a, t) < 1e-12, 'u=+/-v gives z=0 straight lines x=+/-y');
    assert(vecApprox(scherkPoint(a, t, t), [a * t, a * t, 0], 1e-12), 'P(t,t)=(a t,a t,0)');
    assert(vecApprox(scherkPoint(a, t, -t), [a * t, -a * t, 0], 1e-12), 'P(t,-t)=(a t,-a t,0)');
  }
  const as1 = scherkAsymptoteResidual(0.5, 0.3, 0.7);
  const as6 = scherkAsymptoteResidual(6, 0.3, 0.7);
  assert(as1.curv < 1e-10 && as6.curv < 1e-10, 'asymptotic direction independent of a');
}

section('E. single-cell total curvature = -2*pi (128^2/256^2 midpoint + Richardson)');
{
  for (const a of [0.5, 1, 1.5, 4, 6]) {
    const lo = scherkMidTotalCurvature(a, SCHERK_QUAD_LO);
    const hi = scherkMidTotalCurvature(a, SCHERK_QUAD_HI);
    const rich = 2 * hi - lo;
    assert(Math.abs(lo + TAU) / TAU < 3e-3, '128^2 total curvature ~ -2*pi');
    assert(Math.abs(hi + TAU) / TAU < 3e-3, '256^2 total curvature ~ -2*pi');
    assert(Math.abs(rich + TAU) / TAU < 1e-4, 'Richardson total curvature ~ -2*pi');
  }
  const q1 = scherkMidTotalCurvature(1, SCHERK_QUAD_HI);
  const q6 = scherkMidTotalCurvature(6, SCHERK_QUAD_HI);
  assert(Math.abs(q1 - q6) < 1e-12, 'total curvature independent of a (scale invariant)');
}

section('F. geometry solution scherkGeometry');
{
  const g = scherkGeometry({});
  assert(g.ok === true, 'default geometry ok');
  assert(g.a === 1.5 && g.axis === 'z' && g.mode === 'both' && g.uLines === 8 && g.vLines === 8 && g.uSteps === 24 && g.vSteps === 24 && g.asymCount === 4, 'default params');
  assert(approx(g.totalCurvature, -TAU, 1e-3) && g.kMax <= 0 && g.kMin < 0 && Math.abs(g.hMax) < 1e-6 && Math.abs(g.hMin) < 1e-6, 'default curvature invariants');
  for (const [key, val] of Object.entries(g.checks)) {
    const limit = key === 'curvErr' ? SCHERK_CURV_TOL
      : key === 'minimalErr' ? SCHERK_CURV_TOL
        : key === 'implicitErr' ? SCHERK_IMPLICIT_TOL
          : key === 'gaussBonnetErr' ? SCHERK_GB_TOL
            : SCHERK_CHECK_EPS;
    assert(Number.isFinite(val) && val <= limit, 'default invariant ' + key + ' = ' + val.toExponential(2) + ' <= ' + limit);
  }
  for (const cmd of [
    { a: 0.5 }, { a: 6 }, { a: 3.5 }, { a: '2.5' },
    { axis: 'x', center: [1, 2, 3] }, { axis: 'y', center: [-2, 0.5, 4] },
    { mode: 'surface' }, { mode: 'asymptotics' }, { mode: 'straight' },
    { uSteps: 32, vSteps: 48, asymCount: 8 },
  ]) {
    const gg = scherkGeometry(cmd);
    assert(gg.ok === true, 'param combo ok ' + JSON.stringify(cmd));
    if (gg.ok) {
      assert(Math.abs(gg.totalCurvature + TAU) / TAU < SCHERK_GB_TOL, 'total curvature ~ -2*pi ' + JSON.stringify(cmd));
      assert(gg.checks.curvErr <= SCHERK_CURV_TOL && gg.checks.minimalErr <= SCHERK_CURV_TOL, 'curv/minimal check ' + JSON.stringify(cmd));
      assert(gg.checks.periodErr <= SCHERK_CHECK_EPS && gg.checks.asymCurvErr <= SCHERK_CHECK_EPS && gg.checks.implicitErr <= SCHERK_IMPLICIT_TOL, 'period/asym/implicit check ' + JSON.stringify(cmd));
    }
  }
  const g1 = scherkGeometry({ axis: 'z', center: [0, 0, 0] });
  const g2 = scherkGeometry({ axis: 'x', center: [5, -3, 2] });
  assert(g1.ok && g2.ok && approx(g1.totalCurvature, g2.totalCurvature, 1e-9), 'axis/center invariance');
  const badGeo = [
    null, undefined, 42, 'scherk3d', [],
    { a: 0.4 }, { a: 0 }, { a: 6.5 }, { a: 'x' }, { a: null }, { a: NaN },
    { axis: 'w' }, { axis: 3 }, { mode: 'invalid' },
    { center: [1, 2] }, { center: ['x', 0, 0] },
    { uLines: 1 }, { uLines: 25 }, { uLines: 3.5 },
    { vLines: 1 }, { vLines: 25 },
    { uSteps: 5 }, { uSteps: 65 }, { uSteps: 9.5 },
    { vSteps: 5 }, { vSteps: 65 },
    { asymCount: 1 }, { asymCount: 13 }, { asymCount: 2.5 },
  ];
  for (const cmd of badGeo) {
    const r = scherkGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string', 'bad geometry input rejected ' + JSON.stringify(cmd));
  }
}

section('G. primitive resolution resolveScherk3D');
{
  const cmd = { op: 'scherk3d' };
  const snap = JSON.stringify(cmd);
  const r = resolveScherk3D(cmd);
  assert(r.ok === true && JSON.stringify(cmd) === snap, 'resolve ok and does not mutate cmd');
  assert(r.items.length === r.meta.itemCount && r.items.length === 850, 'default 850 primitives, count matches');
  assert(r.meta.segmentCount === 839 && r.meta.pointCount === 2 && r.meta.labelCount === 9, 'per-type counts');
  assert(r.items.every((it) => typeof it.id === 'string' && it.id.length > 0 && it.id.length <= 64), 'all ids 1..64 chars');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, 'ids unique');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), 'only line/point/label primitives');
  assert(r.items.every((it) => it.pos.length === 3 && it.rot.length === 3 && it.scale.length === 3), 'complete pose fields');
  assert(r.items.every((it) => it.color === undefined || /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(it.color)), 'all colors well-formed');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('H≡0')), 'label mentions minimal H=0');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('−2π')), 'label mentions Gauss-Bonnet -2*pi');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('渐近线闭式')), 'label mentions asymptotic closed form');
  assert(new Set(r.items.filter((it) => it.type === 'line').map((it) => it.color)).size >= 6, 'multi-color: surface/section/asym/straight/plane/frame');
  const expect = { both: 850, surface: 384, asymptotics: 454, straight: 102 };
  for (const mode of SCHERK_MODES) {
    const rm = resolveScherk3D({ mode });
    assert(rm.ok === true && rm.items.length === expect[mode], 'mode ' + mode + ' count ' + expect[mode]);
    const f = rm.meta.flags;
    assert(f.asSurface === (mode === 'both' || mode === 'surface'), 'mode ' + mode + ' asSurface flag');
    assert(f.asAsymptotics === (mode === 'both' || mode === 'asymptotics'), 'mode ' + mode + ' asAsymptotics flag');
    assert(f.asStraight === (mode !== 'surface') && f.asPlanes === (mode !== 'surface'), 'mode ' + mode + ' straight/plane flags');
    assert(f.asFrame === (mode === 'both') && f.asPoints === (mode !== 'surface'), 'mode ' + mode + ' frame/points flags');
  }
  const custom = resolveScherk3D({
    id: 'sk', a: 3, axis: 'x', center: [1, 2, 3],
    surfaceColor: '#112233', sectionColor: '#abc', asymColor: '#ff0000',
    straightColor: '#00ff00', planeColor: '#0000ff', frameColor: '#123456',
    pointColor: '#654321', labelColor: '#abcdef', centerColor: '#aabbcc',
    opacity: 0.7, vertexSize: 0.2, labelLift: 0.4, frameScale: 1.2,
    frameU: 0.9, frameV: -0.6, uLines: 5, vLines: 4, uSteps: 8, vSteps: 10, asymCount: 2,
    asFrame: false, asReadouts: false,
  });
  assert(custom.ok === true && custom.meta.surfaceColor === '#112233' && custom.meta.asymColor === '#ff0000', 'custom colors');
  assert(custom.meta.opacity === 0.7 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 0.4 && custom.meta.frameScale === 1.2, 'custom style');
  assert(custom.meta.flags.asFrame === false && custom.meta.flags.asReadouts === false, 'explicit booleans override mode defaults');
  assert(custom.meta.uLines === 5 && custom.meta.vLines === 4 && custom.meta.uSteps === 8 && custom.meta.vSteps === 10 && custom.meta.asymCount === 2, 'custom line counts');
  assert(custom.meta.frameU === 0.9 && custom.meta.frameV === -0.6 && custom.meta.period === 9.4248, 'custom frame base and period');
  const state = { objects: [{ id: 'sk' }, { id: 'sk_2' }] };
  const stateSnap = JSON.stringify(state);
  const dup = resolveScherk3D({ id: 'sk' }, state);
  assert(dup.ok === true && dup.meta.id === 'sk' && dup.items.every((it) => !['sk', 'sk_2'].includes(it.id)), 'state ids avoided');
  assert(JSON.stringify(state) === stateSnap, 'resolve does not mutate state');
  const longId = resolveScherk3D({ id: 's'.repeat(80) }, { objects: [] });
  assert(longId.ok === false && /id/.test(longId.error || ''), 'over-long id rejected');
  const badResolve = [
    { a: 0 }, { opacity: 'x' }, { surfaceColor: 'red' }, { id: 'bad id!' },
    { vertexSize: 0 }, { labelLift: 9 }, { frameScale: 9 },
    { frameU: 9 }, { frameV: -1.4 }, { asSurface: 'yes' },
    { colors: ['#111111'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
  ];
  for (const cmd of badResolve) {
    const r = resolveScherk3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', 'bad resolve input rejected ' + JSON.stringify(cmd));
  }
}

section('H. executor integration');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'scherk3d', a: 1.5 }], api);
  assert(rs.length === 1 && rs[0].op === 'scherk3d' && rs[0].ok === true, 'executor accepts scherk3d');
  assert(rs[0].count === rs[0].created.length && rs[0].count === 850 && rs[0].meta.a === 1.5 && rs[0].meta.itemCount === 850, 'executor count and meta');
  const rs2 = applyBoard3DCommands([{ op: 'scherk3d', a: 0.1 }], api);
  assert(rs2[0].ok === false && /a /.test(rs2[0].error || ''), 'executor rejects bad a');
  const rs3 = applyBoard3DCommands([{ op: 'scherk3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, 'executor reports per-item failures');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D branch still accepts basic commands');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const small = { uLines: 2, vLines: 2, uSteps: 6, vSteps: 6, asymCount: 2 };
  const rs5 = applyBoard3DCommands([{ op: 'scherk3d', id: 'dupsk', ...small }, { op: 'scherk3d', id: 'dupsk', ...small }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dupsk'), 'executor avoids ids from latest state');
  const ids5 = [...rs5[0].created, ...rs5[1].created].map((i) => i.id);
  assert(new Set(ids5).size === ids5.length, 'no duplicate ids across sequential commands');
}

section('I. protocol consistency on both sides');
{
  assert(BOARD3D_SCHERK_PROMPT.includes('scherk3d'), 'prompt has command name');
  assert(BOARD3D_SCHERK_PROMPT.includes('Scherk') && BOARD3D_SCHERK_PROMPT.includes('舍尔克'), 'prompt has names');
  assert(BOARD3D_SCHERK_PROMPT.includes('a ln|cos(x/a)/cos(y/a)|'), 'prompt has implicit graph');
  assert(BOARD3D_SCHERK_PROMPT.includes('asinh(tan v)∓asinh(tan u)=const'), 'prompt has asymptotic closed form');
  assert(BOARD3D_SCHERK_PROMPT.includes('−2π'), 'prompt has Gauss-Bonnet total curvature');
  assert(BOARD3D_SCHERK_PROMPT.includes('enneper3d') && BOARD3D_SCHERK_PROMPT.includes('2D'), 'prompt compares with existing minimal surfaces and isolates 2D');
  assert(BOARD3D_SCHERK_PROMPT_OPS.length === 1 && BOARD3D_SCHERK_PROMPT_OPS[0] === 'scherk3d', 'prompt ops standalone');
  assert(isScherk3DIntent('画一个 Scherk 第一曲面') && isScherk3DIntent('Scherk surface') && isScherk3DIntent('Scherk\'s first surface') && isScherk3DIntent('舍尔克曲面') && isScherk3DIntent('双周期极小曲面') && isScherk3DIntent('scherk3d'), 'intent hits');
  assert(!isScherk3DIntent('画一个正螺旋面') && !isScherk3DIntent('悬链面') && !isScherk3DIntent('Enneper 面') && !isScherk3DIntent('罗马曲面') && !isScherk3DIntent('克莱因瓶') && !isScherk3DIntent('极小曲面') && !isScherk3DIntent('画一个半径为2的圆'), 'intent isolation');
  assert(SCHERK_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(resolveBoardMode({ detect3d: true }, '画一个 a=1.5 的 Scherk 第一曲面并标出渐近线') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, 'Scherk 第一曲面 H≡0') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, 'Scherk 第一曲面') === '2d', 'without detect3d default stays 2D');
}

section('J. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_SCHERK_PROMPT') > np.lastIndexOf('BOARD3D_ROMANSURFACE_PROMPT'), 'new section appended after old ones');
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
  assert(n.join('\n').includes("n:'scherk3d'"), 'command palette registers scherk3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'romansurface3d'"), 'D114 entry still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 115 ops')), 'registry comment updated to 115 ops');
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
