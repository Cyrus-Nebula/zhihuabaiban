/**
 * Monkey saddle (monkeysaddle3d · D134) headless regression.
 * Run: node tests/board3d_monkey.mjs
 */
import {
  MONKEY_INTENT_RE, isMonkeySaddle3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_MONKEY_PROMPT, BOARD3D_MONKEY_PROMPT_OPS,
  BOARD3D_BOHEMIAN_PROMPT, BOARD3D_WALLIS_PROMPT,
  SADDLE_INTENT_RE,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_MONKEY_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  MONKEY_A_DEFAULT, MONKEY_A_MIN, MONKEY_A_MAX,
  MONKEY_R_DEFAULT, MONKEY_R_MIN, MONKEY_R_MAX,
  MONKEY_RADIAL_LINES_DEFAULT, MONKEY_RADIAL_LINES_MIN, MONKEY_RADIAL_LINES_MAX,
  MONKEY_RING_LINES_DEFAULT, MONKEY_RING_LINES_MIN, MONKEY_RING_LINES_MAX,
  MONKEY_RADIAL_STEPS_DEFAULT, MONKEY_RADIAL_STEPS_MIN, MONKEY_RADIAL_STEPS_MAX,
  MONKEY_RING_STEPS_DEFAULT, MONKEY_RING_STEPS_MIN, MONKEY_RING_STEPS_MAX,
  MONKEY_SECTION_STEPS_DEFAULT, MONKEY_SECTION_STEPS_MIN, MONKEY_SECTION_STEPS_MAX,
  MONKEY_FRAME_R_DEFAULT, MONKEY_FRAME_THETA_DEFAULT,
  MONKEY_FRAME_SCALE_DEFAULT, MONKEY_FRAME_SCALE_MIN, MONKEY_FRAME_SCALE_MAX,
  MONKEY_QUAD_LO, MONKEY_QUAD_HI, MONKEY_DIFF_H,
  MONKEY_DERIV_TOL, MONKEY_CURV_TOL, MONKEY_IMPLICIT_TOL, MONKEY_GRAD_TOL, MONKEY_AREA_TOL,
  MONKEY_MODE_DEFAULT, MONKEY_MODES, MONKEY_AXES, MONKEY_COLORS,
  MONKEY_VERTEX_SIZE_DEFAULT, MONKEY_VERTEX_SIZE_MIN, MONKEY_VERTEX_SIZE_MAX,
  MONKEY_LABEL_LIFT_DEFAULT,
  monkeyHeight, monkeyPoint, monkeyPartialR, monkeyPartialTheta,
  monkeyPartialRR, monkeyPartialRTheta, monkeyPartialThetaTheta,
  monkeyPartialRFD, monkeyPartialThetaFD, monkeySecondFD,
  monkeyW2, monkeyW, monkeyFirstForm, monkeyNormalRaw,
  monkeyImplicitResidual, monkeyImplicitGradient, monkeyGradNormalResidual,
  monkeySecondForm, monkeyCurvature, monkeyCurvatureMonge, monkeyCurvatureFD,
  monkeyRidgeParams, monkeyRidgeLines, monkeyRidgeResidual, monkeyStraightLineResidual,
  monkeySymmetryResidual, monkeyPeakValley, monkeyHorizontalSection,
  monkeyAreaElement, monkeyAreaInnerClosed, monkeyAreaClosed,
  monkeyAreaQuadrature, monkeyAreaRichardson, monkeyGeometry, resolveMonkeySaddle3D,
} from '../js/board3d-monkey.js';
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
const sub3 = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const dot3 = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross3 = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const mul3 = (p, s) => [p[0] * s, p[1] * s, p[2] * s];
const TAU = 2 * Math.PI;
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

const CASES = [
  [0.35, 2], [0.8, 1.5], [0.05, 4], [1.5, 0.5], [0.2, 3], [1.1, 2.5], [0.5, 1], [0.9, 3.2],
];

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 135 && BOARD3D_ALL_CMDS[133] === 'monkeysaddle3d' && BOARD3D_ALL_CMDS[132] === 'bohemiandome3d', 'registry 134, last = monkeysaddle3d');
assert(BOARD3D_ALL_CMDS[131] === 'wallisconicaledge3d' && BOARD3D_ALL_CMDS[130] === 'cayleyruledcubic3d' && BOARD3D_ALL_CMDS[129] === 'pluckerconoid3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_MONKEY_OPS.length === 1 && BOARD3D_MONKEY_OPS[0] === 'monkeysaddle3d', 'ops standalone');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('monkeysaddle3d')), 'new command not in frozen historical prefixes');
assert(MONKEY_A_DEFAULT === 0.35 && MONKEY_A_MIN === 0.05 && MONKEY_A_MAX === 1.5, 'a domain');
assert(MONKEY_R_DEFAULT === 2 && MONKEY_R_MIN === 0.5 && MONKEY_R_MAX === 4, 'R domain');
assert(MONKEY_RADIAL_LINES_DEFAULT === 12 && MONKEY_RADIAL_LINES_MIN === 3 && MONKEY_RADIAL_LINES_MAX === 36, 'radialLines domain');
assert(MONKEY_RING_LINES_DEFAULT === 8 && MONKEY_RING_LINES_MIN === 3 && MONKEY_RING_LINES_MAX === 24, 'ringLines domain');
assert(MONKEY_RADIAL_STEPS_DEFAULT === 24 && MONKEY_RADIAL_STEPS_MIN === 8 && MONKEY_RADIAL_STEPS_MAX === 96, 'radialSteps domain');
assert(MONKEY_RING_STEPS_DEFAULT === 48 && MONKEY_RING_STEPS_MIN === 8 && MONKEY_RING_STEPS_MAX === 128, 'ringSteps domain');
assert(MONKEY_SECTION_STEPS_DEFAULT === 16 && MONKEY_SECTION_STEPS_MIN === 4 && MONKEY_SECTION_STEPS_MAX === 64, 'sectionSteps domain');
assert(MONKEY_FRAME_R_DEFAULT === 1.2 && MONKEY_FRAME_THETA_DEFAULT === 0.7, 'frame defaults');
assert(MONKEY_FRAME_SCALE_DEFAULT === 0.35 && MONKEY_FRAME_SCALE_MIN === 0.1 && MONKEY_FRAME_SCALE_MAX === 2, 'frameScale domain');
assert(MONKEY_QUAD_LO === 128 && MONKEY_QUAD_HI === 256 && MONKEY_DIFF_H === 1e-4, 'quadrature and FD step');
assert(MONKEY_DERIV_TOL === 3e-4 && MONKEY_CURV_TOL === 2e-2 && MONKEY_IMPLICIT_TOL === 1e-8
  && MONKEY_GRAD_TOL === 1e-8 && MONKEY_AREA_TOL === 1e-4, 'invariant tolerances');
assert(MONKEY_MODE_DEFAULT === 'both' && MONKEY_MODES.join(',') === 'both,surface,features,analysis', 'mode domain');
assert(MONKEY_AXES.join(',') === 'x,y,z' && MONKEY_COLORS.length === 9, 'axes and palette');
assert(MONKEY_VERTEX_SIZE_DEFAULT === 0.09 && MONKEY_VERTEX_SIZE_MIN === 0.01 && MONKEY_VERTEX_SIZE_MAX === 1
  && MONKEY_LABEL_LIFT_DEFAULT === 0.15, 'vertex/label defaults');

section('B. Monge height, analytic/FD derivatives, implicit equation and gradient');
for (const [a, R] of CASES) {
  for (let i = 0; i < 8; i++) {
    const r = R * (0.12 + (0.84 * i) / 7);
    for (let j = 0; j < 8; j++) {
      const t = (TAU * (j + 0.13)) / 8;
      const p = monkeyPoint(a, r, t);
      const x = p[0], y = p[1];
      assert(approx(p[2], monkeyHeight(a, x, y), 1e-10), `Monge height ${a}/${R}/${i}/${j}`);
      assert(monkeyImplicitResidual(a, p) < 1e-14, `implicit residual ${a}/${R}/${i}/${j}`);
      const pr = monkeyPartialR(a, r, t), pt = monkeyPartialTheta(a, r, t);
      const prFD = monkeyPartialRFD(a, r, t, MONKEY_DIFF_H);
      const ptFD = monkeyPartialThetaFD(a, r, t, MONKEY_DIFF_H);
      for (let d = 0; d < 3; d++) {
        assert(Math.abs(pr[d] - prFD[d]) < MONKEY_DERIV_TOL, `P_r FD ${a}/${R}/${i}/${j}/${d}`);
        assert(Math.abs(pt[d] - ptFD[d]) < MONKEY_DERIV_TOL, `P_theta FD ${a}/${R}/${i}/${j}/${d}`);
      }
      const { prr, prt, ptt } = monkeySecondFD(a, r, t, MONKEY_DIFF_H);
      for (let d = 0; d < 3; d++) {
        assert(Math.abs(prr[d] - monkeyPartialRR(a, r, t)[d]) < 3e-4, `P_rr FD ${a}/${R}/${i}/${j}/${d}`);
        assert(Math.abs(prt[d] - monkeyPartialRTheta(a, r, t)[d]) < 3e-4, `P_rtheta FD ${a}/${R}/${i}/${j}/${d}`);
        assert(Math.abs(ptt[d] - monkeyPartialThetaTheta(a, r, t)[d]) < 3e-4, `P_thetatheta FD ${a}/${R}/${i}/${j}/${d}`);
      }
      const g = monkeyImplicitGradient(a, p);
      const nDiv = mul3(monkeyNormalRaw(a, r, t), 1 / r);
      assert(norm3(sub3(g, nDiv)) / Math.max(1, norm3(g)) < MONKEY_GRAD_TOL, `grad = N0/r ${a}/${R}/${i}/${j}`);
      assert(monkeyGradNormalResidual(a, r, t) < MONKEY_GRAD_TOL, `grad-normal residual ${a}/${R}/${i}/${j}`);
      assert(approx(monkeyW2(a, r), 1 + 9 * a * a * r ** 4, 1e-12), `W2 closed form ${a}/${R}/${i}`);
      assert(approx(monkeyW2(a, r), 1 + g[0] * g[0] + g[1] * g[1], 1e-10), `W2 = 1+fx^2+fy^2 ${a}/${R}/${i}/${j}`);
      assert(approx(monkeyAreaElement(a, r, t), r * monkeyW(a, r), 1e-12), `area element ${a}/${R}/${i}/${j}`);
    }
  }
}

section('C. first/second forms, analytic H/K, Monge and FD curvature, K<=0');
for (const [a, R] of CASES) {
  for (let i = 0; i < 8; i++) {
    const r = R * (0.15 + (0.8 * i) / 7);
    for (let j = 0; j < 8; j++) {
      const t = (TAU * (j + 0.21)) / 8;
      const ff = monkeyFirstForm(a, r, t);
      const pr = monkeyPartialR(a, r, t), pt = monkeyPartialTheta(a, r, t);
      assert(approx(ff.E, dot3(pr, pr), 1e-10), `E ${a}/${R}/${i}/${j}`);
      assert(approx(ff.F, dot3(pr, pt), 1e-10), `F ${a}/${R}/${i}/${j}`);
      assert(approx(ff.G, dot3(pt, pt), 1e-10), `G ${a}/${R}/${i}/${j}`);
      assert(approx(ff.EG_F2, ff.E * ff.G - ff.F * ff.F, 1e-9), `EG-F^2 ${a}/${R}/${i}/${j}`);
      assert(approx(ff.EG_F2, r * r * ff.W2, 1e-9), `EG-F^2 = r^2 W^2 ${a}/${R}/${i}/${j}`);
      assert(approx(norm3(monkeyNormalRaw(a, r, t)), r * ff.W, 1e-9), `|N0| = r W ${a}/${R}/${i}/${j}`);
      const sf = monkeySecondForm(a, r, t);
      const n = mul3(monkeyNormalRaw(a, r, t), 1 / (r * ff.W));
      assert(approx(sf.e, dot3(monkeyPartialRR(a, r, t), n), 1e-9), `e ${a}/${R}/${i}/${j}`);
      assert(approx(sf.f, dot3(monkeyPartialRTheta(a, r, t), n), 1e-9), `f ${a}/${R}/${i}/${j}`);
      assert(approx(sf.g, dot3(monkeyPartialThetaTheta(a, r, t), n), 1e-9), `g ${a}/${R}/${i}/${j}`);
      const H = (ff.E * sf.g - 2 * ff.F * sf.f + ff.G * sf.e) / (2 * ff.EG_F2);
      const K = (sf.e * sf.g - sf.f * sf.f) / ff.EG_F2;
      const c = monkeyCurvature(a, r, t);
      const mg = monkeyCurvatureMonge(a, r * Math.cos(t), r * Math.sin(t));
      const fd = monkeyCurvatureFD(a, r, t, MONKEY_DIFF_H);
      assert(approx(c.H, H, 1e-10), `H from II ${a}/${R}/${i}/${j}`);
      assert(approx(c.K, K, 1e-10), `K from II ${a}/${R}/${i}/${j}`);
      assert(Math.abs(c.H - mg.H) / Math.max(1e-6, Math.abs(c.H)) < MONKEY_IMPLICIT_TOL, `H = Monge H ${a}/${R}/${i}/${j}`);
      assert(Math.abs(c.K - mg.K) / Math.max(1e-6, Math.abs(c.K)) < MONKEY_IMPLICIT_TOL, `K = Monge K ${a}/${R}/${i}/${j}`);
      assert(Math.abs(c.H - fd.H) / Math.max(1e-6, Math.abs(c.H)) < MONKEY_CURV_TOL, `H = FD H ${a}/${R}/${i}/${j}`);
      assert(Math.abs(c.K - fd.K) / Math.max(1e-6, Math.abs(c.K)) < MONKEY_CURV_TOL, `K = FD K ${a}/${R}/${i}/${j}`);
      assert(c.K < 0 && c.K <= 1e-12, `K<0 for r>0 ${a}/${R}/${i}/${j}`);
    }
  }
  assert(monkeyCurvature(a, 0, 0).singular && monkeyCurvature(a, 0, 0).K === 0, `origin is planar point ${a}`);
}

section('D. three straight asymptotic ridges, H=0, symmetry, peaks/valleys and level curves');
for (const [a, R] of CASES) {
  assert(monkeyRidgeParams().length === 6 && monkeyRidgeLines().length === 3, '6 rays = 3 straight lines');
  for (const t of monkeyRidgeParams()) {
    assert(Math.abs(Math.cos(3 * t)) < 1e-12, `cos3t=0 on ridge ${t}`);
    for (const r of [0.1 * R, 0.35 * R, 0.7 * R, R]) {
      const p = monkeyPoint(a, r, t);
      assert(Math.abs(p[2]) < 1e-10, `ridge z=0 ${a}/${R}/${r}/${t}`);
      assert(Math.abs(monkeyCurvature(a, r, t).H) < 1e-10, `ridge H=0 ${a}/${R}/${r}/${t}`);
      assert(monkeyCurvature(a, r, t).K < 0, `ridge K<0 ${a}/${R}/${r}/${t}`);
      assert(monkeyRidgeResidual(a, r, t) < 1e-9, `ridge residual ${a}/${R}/${r}/${t}`);
      assert(monkeyStraightLineResidual(a, r, t) < 1e-4, `straight line residual ${a}/${R}/${r}/${t}`);
    }
  }
  for (let i = 0; i < 12; i++) {
    const r = R * (0.1 + 0.85 * i / 11);
    for (let j = 0; j < 12; j++) {
      const t = (TAU * (j + 0.31)) / 12;
      assert(monkeySymmetryResidual(a, r, t) < 1e-10, `3-fold/mirror/inversion symmetry ${a}/${R}/${i}/${j}`);
    }
  }
  const pv = monkeyPeakValley(a, R);
  assert(pv.peaks.length === 3 && pv.valleys.length === 3, '3 peaks + 3 valleys');
  assert(pv.peaks.every((p) => approx(p[2], a * R ** 3, 1e-10)), 'peaks at +aR^3');
  assert(pv.valleys.every((p) => approx(p[2], -a * R ** 3, 1e-10)), 'valleys at -aR^3');
  for (const level of [0.25, 0.5, 0.75, -0.25, -0.5, -0.75]) {
    const arcs = monkeyHorizontalSection(a, R, level, 10);
    assert(arcs.length === 3, `3 level lobes ${a}/${R}/${level}`);
    for (const arc of arcs) {
      assert(arc.length === 11, `lobe steps ${a}/${R}/${level}`);
      assert(approx(Math.hypot(arc[0][0], arc[0][1]), R, 1e-9), `lobe start on boundary ${a}/${R}/${level}`);
      assert(approx(Math.hypot(arc.at(-1)[0], arc.at(-1)[1]), R, 1e-9), `lobe end on boundary ${a}/${R}/${level}`);
      for (const p of arc) {
        assert(Math.hypot(p[0], p[1]) <= R + 1e-9, `lobe inside disk ${a}/${R}/${level}`);
        assert(approx(p[2], level * a * R ** 3, 1e-9), `lobe constant z ${a}/${R}/${level}`);
        assert(monkeyImplicitResidual(a, p) < 1e-8, `lobe on surface ${a}/${R}/${level}`);
      }
    }
  }
  assert(monkeyHorizontalSection(a, R, 0).length === 0 && monkeyHorizontalSection(a, R, 1).length === 0, 'degenerate level returns empty');
}

section('E. area closed form, two-level quadrature and Richardson');
for (const [a, R] of CASES) {
  const inner = monkeyAreaInnerClosed(a, R);
  const exact = monkeyAreaClosed(a, R);
  const q = monkeyAreaQuadrature(a, R, 64, 128);
  const ri = monkeyAreaRichardson(a, R, MONKEY_QUAD_LO, MONKEY_QUAD_HI);
  assert(Math.abs(inner - (R * R / 4) * Math.sqrt(1 + 9 * a * a * R ** 4) - Math.asinh(3 * a * R * R) / (12 * a)) < 1e-12, `inner antiderivative ${a}/${R}`);
  assert(Math.abs(ri.richardson - exact) / exact < MONKEY_AREA_TOL, `Richardson matches closed form ${a}/${R}`);
  assert(Math.abs(ri.hi - exact) / exact < MONKEY_AREA_TOL, `hi quadrature matches closed form ${a}/${R}`);
  assert(Math.abs(q.hi - exact) / exact < 1e-3, `coarse quadrature converges ${a}/${R}`);
  assert(Math.abs(ri.richardson - q.hi) < Math.abs(ri.richardson - q.lo), `Richardson improves accuracy ${a}/${R}`);
}

section('F. pure geometry solver and atomic rejection of dirty inputs');
{
  const g = monkeyGeometry({});
  assert(g.ok && approx(g.areaExact, 30.331657817, 1e-6), 'default closed-form area ≈ 30.331657817');
  assert(g.maxImplicit < MONKEY_IMPLICIT_TOL && g.maxGrad < MONKEY_GRAD_TOL && g.maxMongeErr < MONKEY_IMPLICIT_TOL, 'default invariants');
  assert(g.maxDerivErr < MONKEY_DERIV_TOL && g.maxCurvErr < MONKEY_CURV_TOL && g.maxKPos <= 1e-12, 'default curvature invariants');
  assert(g.areaDiff < MONKEY_AREA_TOL, 'default area crosscheck');
  const bad = [
    null, undefined, [], 'x', 42,
    { a: 0.049 }, { a: 1.501 }, { a: NaN }, { a: 'x' },
    { R: 0.49 }, { R: 4.01 }, { R: null }, { R: [] },
    { radialLines: 2 }, { radialLines: 37 }, { radialLines: 4.5 },
    { ringLines: 2 }, { ringLines: 25 }, { ringLines: 'x' },
    { radialSteps: 7 }, { radialSteps: 97 }, { radialSteps: 1.2 }, { radialSteps: 'x' },
    { ringSteps: 7 }, { ringSteps: 129 }, { ringSteps: {} }, { ringSteps: 'x' },
    { sectionSteps: 3 }, { sectionSteps: 65 }, { sectionSteps: 3.7 }, { sectionSteps: 'x' },
    { frameR: -0.1 }, { frameR: 2.1 }, { frameTheta: 'x' },
    { frameScale: 0.09 }, { frameScale: 2.01 },
    { mode: 'other' }, { axis: 'w' }, { center: [0, 0] }, { center: [1, 'x', 0] },
    { vertexSize: 0.005 }, { vertexSize: 1.2 },
    { labelLift: -0.1 }, { labelLift: 5.1 },
    { opacity: 'x' }, { surfaceColor: '#gggggg' }, { ridgeColor: 123 },
    { colors: ['#111111'] }, { colors: Array(9).fill(1) }, { id: 'bad id!' },
  ];
  for (const c of bad) {
    const res = resolveMonkeySaddle3D(c);
    assert(res.ok === false && typeof res.error === 'string', 'atomic reject: ' + JSON.stringify(c));
  }
}

section('G. item generation, modes, styles, id avoidance and rigid transforms');
{
  const def = resolveMonkeySaddle3D({});
  assert(def.ok && def.items.length === 942, `default 942 items, got ${def.items.length}`);
  const counts = def.items.reduce((acc, x) => (acc[x.type] = (acc[x.type] || 0) + 1, acc), {});
  assert(counts.line === 924 && counts.point === 8 && counts.label === 10, 'default 924 lines + 8 points + 10 labels');
  assert(def.meta.itemCount === def.items.length && def.meta.amplitude > 0 && def.meta.extent > 0, 'meta consistent');
  for (const mode of MONKEY_MODES) {
    const res = resolveMonkeySaddle3D({ mode, radialLines: 4, ringLines: 3, radialSteps: 8, ringSteps: 8 });
    assert(res.ok && res.items.length > 0 && res.meta.mode === mode, `mode=${mode} produces items`);
  }
  const onlySurface = resolveMonkeySaddle3D({
    asSurface: true, asRidges: false, asSections: false, asAxis: false,
    asFrame: false, asPoints: false, asLabels: false, asReadouts: false,
    radialLines: 4, ringLines: 3, radialSteps: 8, ringSteps: 8,
  });
  assert(onlySurface.ok && onlySurface.items.length === 3 * 8 + 4 * 8 && onlySurface.items.every((x) => x.type === 'line'), 'only polar net = (3×8 + 4×8) lines');
  const onlyReadouts = resolveMonkeySaddle3D({
    asSurface: false, asRidges: false, asSections: false, asAxis: false,
    asFrame: false, asPoints: false, asLabels: false, asReadouts: true,
  });
  assert(onlyReadouts.ok && onlyReadouts.items.length === 7 && onlyReadouts.items.every((x) => x.type === 'label'), 'only readouts = 7 labels');
  const styled = resolveMonkeySaddle3D({
    surfaceColor: '#111111', radialColor: '#222222', ridgeColor: '#333333', sectionColor: '#444444',
    axisColor: '#555555', frameColor: '#666666', pointColor: '#777777', labelColor: '#888888',
    accentColor: '#999999', opacity: 0.5, vertexSize: 0.2, labelLift: 0.3,
    colors: Array(9).fill('#abcdef'),
  });
  assert(styled.ok && styled.items.every((x) => x.opacity === 1 || x.opacity === 0.5), 'styles applied');
  assert(styled.items.some((x) => x.type === 'point' && x.p.s === 0.2), 'vertexSize applied');
  assert(styled.items.some((x) => x.type === 'label' && x.color === '#888888'), 'custom label color applied');
  const state = { objects: Array.from({ length: 30 }, (_, i) => ({ id: `monkeysaddle3d_ring${i}_1` })) };
  const avoided = resolveMonkeySaddle3D({}, state);
  assert(avoided.ok && new Set(avoided.items.map((x) => x.id)).size === avoided.items.length, 'id avoidance unique');
  assert(!state.objects.some((o) => avoided.items.some((x) => x.id === o.id)), 'existing ids untouched');
  for (const axis of MONKEY_AXES) {
    const ax = resolveMonkeySaddle3D({ axis, center: [1, 2, 3], radialLines: 4, ringLines: 3, radialSteps: 8, ringSteps: 8 });
    assert(ax.ok && ax.meta.axis === axis, `axis ${axis} accepted`);
  }
  const base = resolveMonkeySaddle3D({ radialLines: 4, ringLines: 3, radialSteps: 8, ringSteps: 8 });
  const shifted = resolveMonkeySaddle3D({ center: [1, 2, 3], radialLines: 4, ringLines: 3, radialSteps: 8, ringSteps: 8 });
  assert(base.items.length === shifted.items.length, 'translation preserves item count');
  for (let k = 0; k < base.items.length; k++) {
    const i0 = base.items[k], i1 = shifted.items[k];
    const c0 = i0.type === 'line'
      ? [i0.p.x1, i0.p.y1, i0.p.z1, i0.p.x2, i0.p.y2, i0.p.z2]
      : [i0.pos[0], i0.pos[1], i0.pos[2]];
    const c1 = i1.type === 'line'
      ? [i1.p.x1, i1.p.y1, i1.p.z1, i1.p.x2, i1.p.y2, i1.p.z2]
      : [i1.pos[0], i1.pos[1], i1.pos[2]];
    const shift = i0.type === 'line' ? [1, 2, 3, 1, 2, 3] : [1, 2, 3];
    for (let d = 0; d < c0.length; d++) {
      assert(approx(c1[d] - c0[d], shift[d], 1e-3), `translation component ${d} of ${i0.id}`);
    }
  }
  const cmd = { a: 0.6, R: 2.6, frameR: 0.3, frameTheta: 0.4 };
  const snapCmd = JSON.stringify(cmd);
  const st = { objects: [{ id: 'existing', type: 'point' }] };
  const snapSt = JSON.stringify(st);
  assert(resolveMonkeySaddle3D(cmd, st).ok === true, 'readonly resolve ok');
  assert(JSON.stringify(cmd) === snapCmd && JSON.stringify(st) === snapSt, 'cmd/state unchanged');
}

section('H. executor integration');
{
  const created = [];
  const api = {
    add: (o) => { created.push(o); return true; },
    getState: () => ({ objects: created.slice() }),
  };
  const res = applyBoard3DCommands([{ op: 'monkeysaddle3d', radialLines: 4, ringLines: 3, radialSteps: 8, ringSteps: 8, asLabels: false, asReadouts: false }], api);
  assert(res.length === 1 && res[0].ok === true && res[0].op === 'monkeysaddle3d', 'executor ok');
  assert(res[0].count === created.length && created.length > 0, 'executor created count matches');
  assert(res[0].meta && res[0].meta.maxImplicit < MONKEY_IMPLICIT_TOL && res[0].meta.maxGrad < MONKEY_GRAD_TOL, 'executor meta intact');
  const failApi = { add: () => false, getState: () => ({ objects: [] }) };
  const resFail = applyBoard3DCommands([{ op: 'monkeysaddle3d', a: 0.5 }], failApi);
  assert(resFail.length === 1 && resFail[0].ok === false, 'executor handles api failure');
  const resBad = applyBoard3DCommands([{ op: 'monkeysaddle3d', a: 2 }], api);
  assert(resBad.length === 1 && resBad[0].ok === false && typeof resBad[0].error === 'string', 'executor atomic reject');
  const before = created.length;
  const dup = applyBoard3DCommands([
    { op: 'monkeysaddle3d', id: 'dup_monkey', mode: 'surface', radialLines: 4, ringLines: 3, radialSteps: 8, ringSteps: 8 },
    { op: 'monkeysaddle3d', id: 'dup_monkey', mode: 'surface', radialLines: 4, ringLines: 3, radialSteps: 8, ringSteps: 8 },
  ], api);
  assert(created.length > before && dup.length === 2 && dup.every((x) => x.ok), 'executor runs duplicate-id commands');
  const firstIds = new Set(dup[0].created.map((x) => x.id));
  assert(dup[1].created.every((x) => !firstIds.has(x.id)), 'executor avoids ids from latest state');
}

section('I. protocol intent isolation and collaboration rules (static)');
{
  assert(MONKEY_INTENT_RE.test('monkeysaddle3d'), 'intent regex op');
  assert(MONKEY_INTENT_RE.test('Monkey saddle'), 'intent regex en');
  assert(BOARD3D_MONKEY_PROMPT.includes('monkeysaddle3d') && BOARD3D_MONKEY_PROMPT_OPS[0] === 'monkeysaddle3d', 'prompt & ops');
  for (const msg of ['画一个猴鞍面', '猴鞍', '猴马鞍', 'Monkey saddle', 'monkeysaddle3d', 'monkey saddle 曲面']) {
    assert(isMonkeySaddle3DIntent(msg), `intent true: ${msg}`);
    assert(resolveBoardMode({ detect3d: true }, msg) === '3d', `resolveBoardMode 3d: ${msg}`);
  }
  for (const msg of [
    '画一个双曲抛物面', '马鞍面', 'hyperbolic paraboloid', 'saddle3d', 'saddle surface',
    'Enneper 极小曲面', '画一个波希米亚穹顶', 'Wallis 锥刃', 'Cayley 三次直纹面',
    'Plücker 锥面', 'Dupin 圆纹曲面', '惠特尼伞', '环面', '圆锥', '正螺旋面 helicoid3d',
    '2D 三次函数', '平面直角坐标系', '平面几何',
  ]) {
    assert(!isMonkeySaddle3DIntent(msg), `intent isolated: ${msg}`);
  }
  assert(SADDLE_INTENT_RE.test('画一个双曲抛物面') && !SADDLE_INTENT_RE.test('画一个猴鞍面'), 'legacy saddle intent not hijacked');
  assert(resolveBoardMode({ mode: '2d' }, '画一个猴鞍面') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '画一个猴鞍面') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_BOHEMIAN_PROMPT && BOARD3D_WALLIS_PROMPT
    && isBoard3DIntent('画一个正方体'), 'history prompts intact');
}
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_MONKEY_PROMPT') > np.lastIndexOf('BOARD3D_BOHEMIAN_PROMPT'), 'new section appended after D133');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isBohemian3DIntent'), '2D main prompt and D133 intact');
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
  assert(n.some((l) => l.includes('isMonkeySaddle3DIntent') && l.includes('BOARD3D_MONKEY_PROMPT')), 'backend guards monkeysaddle3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'monkeysaddle3d'"), 'command palette registers monkeysaddle3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'bohemiandome3d'") && n.join('\n').includes("n:'wallisconicaledge3d'"), 'D133/D132 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 135 ops')), 'registry comment updated to 134 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'monkeysaddle3d'"), 'AI readout column registers monkeysaddle3d');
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
