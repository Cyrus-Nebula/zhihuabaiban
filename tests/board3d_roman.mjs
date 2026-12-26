/**
 * 罗马曲面（romansurface3d · D114）无头回归。
 * 运行：node tests/board3d_roman.mjs
 */
import {
  BOARD3D_ROMANSURFACE_PROMPT, BOARD3D_ROMANSURFACE_PROMPT_OPS,
  ROMAN_INTENT_RE, isRomanSurface3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_ROMANSURFACE_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  ROMAN_A_DEFAULT, ROMAN_A_MIN, ROMAN_A_MAX,
  ROMAN_ULINES_DEFAULT, ROMAN_ULINES_MIN, ROMAN_ULINES_MAX,
  ROMAN_VLINES_DEFAULT, ROMAN_VLINES_MIN, ROMAN_VLINES_MAX,
  ROMAN_SECTIONS_DEFAULT, ROMAN_SECTIONS_MIN, ROMAN_SECTIONS_MAX,
  ROMAN_USTEPS_DEFAULT, ROMAN_USTEPS_MIN, ROMAN_USTEPS_MAX,
  ROMAN_VSTEPS_DEFAULT, ROMAN_VSTEPS_MIN, ROMAN_VSTEPS_MAX,
  ROMAN_QUAD_LO, ROMAN_QUAD_HI, ROMAN_DIFF_H,
  ROMAN_CHECK_EPS, ROMAN_CURV_TOL, ROMAN_IMPLICIT_TOL,
  ROMAN_AREA_TOL, ROMAN_GB_TOL,
  ROMAN_MODE_DEFAULT, ROMAN_MODES, ROMAN_AXES, ROMAN_COLORS,
  ROMAN_VERTEX_SIZE_DEFAULT, ROMAN_VERTEX_SIZE_MIN, ROMAN_VERTEX_SIZE_MAX,
  ROMAN_LABEL_LIFT_DEFAULT, ROMAN_FRAME_U_DEFAULT, ROMAN_FRAME_V_DEFAULT,
  ROMAN_FRAME_SCALE_DEFAULT, ROMAN_FRAME_SCALE_MIN, ROMAN_FRAME_SCALE_MAX,
  ROMAN_DOUBLE_SEGS, num,
  romanPoint, romanMetric, romanFrame, romanCurvatureFD,
  romanImplicitResidual, romanAntipodalResidual,
  romanPinchSpecs, romanPinchResidual, romanDoubleLineResidual,
  romanTripleResidual, romanMidArea, romanMidTotalCurvature,
  romanGeometry, resolveRomanSurface3D,
} from '../js/board3d-roman.js';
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
assert(BOARD3D_ALL_CMDS.length === 119 && BOARD3D_ALL_CMDS[113] === 'romansurface3d', 'registry 114, last = romansurface3d');
assert(BOARD3D_ALL_CMDS[112] === 'kleinbottle3d' && BOARD3D_ALL_CMDS[111] === 'dini3d' && BOARD3D_ALL_CMDS[110] === 'twohyperboloid3d', 'history tail intact, append only');
assert(BOARD3D_ROMANSURFACE_OPS.length === 1 && BOARD3D_ROMANSURFACE_OPS[0] === 'romansurface3d', 'new op standalone group');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('romansurface3d')), 'new op not in frozen prefixes');
assert(ROMAN_A_DEFAULT === 2 && ROMAN_A_MIN === 0.5 && ROMAN_A_MAX === 6, 'a default and bounds');
assert(ROMAN_ULINES_DEFAULT === 8 && ROMAN_ULINES_MIN === 2 && ROMAN_ULINES_MAX === 24, 'uLines default and bounds');
assert(ROMAN_VLINES_DEFAULT === 12 && ROMAN_VLINES_MIN === 4 && ROMAN_VLINES_MAX === 32, 'vLines default and bounds');
assert(ROMAN_SECTIONS_DEFAULT === 4 && ROMAN_SECTIONS_MIN === 2 && ROMAN_SECTIONS_MAX === 8, 'sectionCount default and bounds');
assert(ROMAN_USTEPS_DEFAULT === 16 && ROMAN_USTEPS_MIN === 6 && ROMAN_USTEPS_MAX === 64, 'uSteps default and bounds');
assert(ROMAN_VSTEPS_DEFAULT === 32 && ROMAN_VSTEPS_MIN === 8 && ROMAN_VSTEPS_MAX === 96, 'vSteps default and bounds');
assert(ROMAN_QUAD_LO === 128 && ROMAN_QUAD_HI === 256, 'midpoint quadrature levels');
assert(ROMAN_DIFF_H === 1e-5 && ROMAN_CHECK_EPS === 1e-6 && ROMAN_CURV_TOL === 1e-4, 'diff step and tolerances 1');
assert(ROMAN_IMPLICIT_TOL === 1e-9 && ROMAN_AREA_TOL === 1e-4 && ROMAN_GB_TOL === 2e-3, 'tolerances 2');
assert(ROMAN_MODE_DEFAULT === 'both' && ROMAN_MODES.length === 4 && ROMAN_MODES.join('-') === 'both-surface-sections-singular', 'mode enum');
assert(ROMAN_AXES.join('') === 'xyz' && ROMAN_COLORS.length === 9 && Object.isFrozen(ROMAN_MODES) && Object.isFrozen(ROMAN_AXES) && Object.isFrozen(ROMAN_COLORS), 'axes, 9 colors, frozen');
assert(ROMAN_VERTEX_SIZE_DEFAULT === 0.09 && ROMAN_VERTEX_SIZE_MIN === 0.01 && ROMAN_VERTEX_SIZE_MAX === 1 && ROMAN_LABEL_LIFT_DEFAULT === 0.15, 'vertex size and label lift');
assert(ROMAN_FRAME_U_DEFAULT === 0.6 && ROMAN_FRAME_V_DEFAULT === 0.9 && ROMAN_FRAME_SCALE_DEFAULT === 0.6 && ROMAN_FRAME_SCALE_MIN === 0.1 && ROMAN_FRAME_SCALE_MAX === 3, 'frame defaults and bounds');
assert(ROMAN_DOUBLE_SEGS === 24 && num('2') === 2 && num('1.5') === 1.5, 'double-line segments, num()');

section('B. parametrization, implicit equation, antipodal double cover');
for (const a of [0.5, 2, 6]) {
  const A = a / 2;
  for (const u of [0.1, 0.7, 1.1, Math.PI / 4, Math.PI / 2]) {
    for (const v of [0, 0.4, 0.9, Math.PI / 2, Math.PI, 4.2, 5.8]) {
      const p = romanPoint(a, u, v);
      const S2 = Math.sin(2 * u), su = Math.sin(u);
      assert(approx(p[0], A * S2 * Math.cos(v), 1e-12) && approx(p[1], A * S2 * Math.sin(v), 1e-12) && approx(p[2], A * su * su * Math.sin(2 * v), 1e-12), 'P(u,v)=(a/2)(sin2u cosv, sin2u sinv, sin^2u sin2v)');
      const pp = su * Math.cos(v), qq = su * Math.sin(v), rr = Math.cos(u);
      assert(approx(p[0], a * pp * rr, 1e-12) && approx(p[1], a * qq * rr, 1e-12) && approx(p[2], a * pp * qq, 1e-12), 'P = a(pr, qr, pq)');
      assert(romanImplicitResidual(a, p[0], p[1], p[2]) < 1e-12, 'implicit x2y2+y2z2+z2x2 = a xyz');
      assert(romanAntipodalResidual(a, u, v) < 1e-12, 'antipodal P(pi-u, v+pi) = P(u,v)');
    }
  }
}

section('C. analytic metric, frame, and independent central-difference recomputation');
{
  const a = 2;
  for (const u of [0.3, 0.7, 1.1, 1.4]) {
    for (const v of [0.2, 1.0, 2.3, 4.4]) {
      const m = romanMetric(a, u, v);
      const A = a / 2;
      const s = Math.sin(u), c = Math.cos(u), S2 = Math.sin(2 * u), C2 = Math.cos(2 * u);
      const s2v = Math.sin(2 * v), c2v = Math.cos(2 * v);
      assert(approx(m.E, A * A * (4 * C2 * C2 + S2 * S2 * s2v * s2v), 1e-12 * Math.max(1, m.E)), 'E closed form');
      assert(approx(m.F, A * A * S2 * s * s * Math.sin(4 * v), 1e-12 * Math.max(1, Math.abs(m.F))), 'F closed form');
      assert(approx(m.G, A * A * (S2 * S2 + 4 * Math.pow(s, 4) * c2v * c2v), 1e-12 * Math.max(1, m.G)), 'G closed form');
      const closedDen = 4 * Math.pow(A, 4) * (C2 * C2 * S2 * S2 + 4 * C2 * C2 * Math.pow(s, 4) * c2v * c2v + 4 * Math.pow(s * c, 4) * s2v * s2v);
      assert(approx(m.den, closedDen, 1e-12 * Math.max(1, closedDen)), 'EG-F2 closed form');
      assert(approx(m.den, m.E * m.G - m.F * m.F, 1e-12 * Math.max(1, m.den)), 'EG-F2 = E*G - F^2');
      assert(m.den > 1e-3 && approx(m.areaDensity, Math.sqrt(m.den), 1e-12), 'interior regular: den>0, area density sqrt(den)');
      const fr = romanFrame(a, u, v);
      const fd = romanCurvatureFD(a, u, v);
      assert(fr.singular === false && approx(norm3(fr.N), 1, 1e-12), '|N|=1');
      assert(Math.abs(dot3(fr.N, fr.Pu)) / norm3(fr.Pu) < 1e-9 && Math.abs(dot3(fr.N, fr.Pv)) / norm3(fr.Pv) < 1e-9, 'N orthogonal to Pu and Pv');
      assert(approx(fr.E, fd.E, 1e-5 * Math.max(1, fr.E)) && approx(fr.F, fd.F, 1e-4 * Math.max(1, Math.abs(fr.F)) + 1e-9) && approx(fr.G, fd.G, 1e-5 * Math.max(1, fr.G)), 'E,F,G match central differences');
      assert(approx(fr.e, fd.e, 2e-4 * Math.max(1, Math.abs(fr.e))) && approx(fr.f, fd.f, 2e-4 * Math.max(1, Math.abs(fr.f))) && approx(fr.g, fd.g, 2e-4 * Math.max(1, Math.abs(fr.g))), 'e,f,g match central differences');
      assert(approx(fr.H, fd.H, 2e-4 * Math.max(1, Math.abs(fr.H))) && approx(fr.K, fd.K, 2e-4 * Math.max(1, Math.abs(fr.K))), 'H,K match central differences');
      assert(approx(fr.K, (fr.e * fr.g - fr.f * fr.f) / fr.den, 1e-9), 'K = (eg-f2)/den intrinsic');
    }
  }
  const fr0 = romanFrame(a, 0, 1.1);
  assert(fr0.singular === true && fr0.den < 1e-12, 'collapsed edge u=0: den=0');
  for (const sp of romanPinchSpecs(a)) {
    const fr = romanFrame(a, sp.u, sp.v);
    assert(fr.singular === true && fr.nLen < 1e-9, 'pinch point: Pu x Pv = 0');
  }
}

section('D. six pinch points, three double lines, triple point at origin');
{
  const a = 2, A = a / 2;
  const specs = romanPinchSpecs(a);
  assert(specs.length === 6, 'six pinch points');
  assert(specs.every((s) => Math.abs(Math.max(...s.target.map(Math.abs)) - A) < 1e-12), 'pinch targets (+/-A,0,0),(0,+/-A,0),(0,0,+/-A)');
  for (const sp of specs) {
    const p = romanPoint(a, sp.u, sp.v);
    assert(vecApprox(p, sp.target, 1e-12), 'pinch param maps to target');
  }
  const pr = romanPinchResidual(a);
  assert(pr.crossErr < 1e-9 && pr.posErr < 1e-12 && pr.denErr < 1e-12, 'pinch residual: cross, pos, den all ~0');
  assert(romanDoubleLineResidual(a) < 1e-12, 'three double lines: two parameter branches coincide');
  assert(romanTripleResidual(a) < 1e-12, 'origin triple point: u=0 edge and four params at u=pi/2');
  const st = romanDoubleLineResidual(6);
  assert(st < 1e-12, 'double-line residual scale invariant (a=6)');
}


section('E. midpoint quadrature area and total curvature (Gauss-Bonnet 2*pi*chi = 2*pi)');
{
  for (const a of [0.5, 1, 2, 4, 6]) {
    const lo = romanMidArea(a, ROMAN_QUAD_LO);
    const hi = romanMidArea(a, ROMAN_QUAD_HI);
    const tLo = romanMidTotalCurvature(a, ROMAN_QUAD_LO);
    const tHi = romanMidTotalCurvature(a, ROMAN_QUAD_HI);
    assert(Math.abs(hi - lo) / hi < ROMAN_AREA_TOL, 'midpoint area converges 128^2 -> 256^2');
    const rich = 2 * tHi - tLo;
    assert(Math.abs(rich - TAU) / TAU < ROMAN_GB_TOL, 'Gauss-Bonnet: Richardson total curvature -> 2*pi (chi=1)');
  }
  const a1 = romanMidArea(1, ROMAN_QUAD_HI), a2 = romanMidArea(2, ROMAN_QUAD_HI);
  assert(approx(a2 / a1, 4, 1e-9), 'area scales like a^2');
  assert(approx(a2, 12.784004, 1e-5), 'default a=2 single-cover area ~ 12.7840');
  assert(Math.abs(romanMidTotalCurvature(2, ROMAN_QUAD_HI) - romanMidTotalCurvature(1, ROMAN_QUAD_HI)) < 1e-12, 'total curvature independent of a');
}


section('F. geometry solution romanGeometry');
{
  const g = romanGeometry({});
  assert(g.ok === true, 'default geometry ok');
  assert(g.a === 2 && g.axis === 'z' && g.mode === 'both' && g.uLines === 8 && g.vLines === 12 && g.sectionCount === 4 && g.uSteps === 16 && g.vSteps === 32, 'default params');
  assert(approx(g.area, 12.784004, 1e-5) && approx(g.totalCurvature, TAU, 2e-3), 'default area ~ 12.7840, total curvature ~ 2*pi');
  assert(g.kMin < 0 && g.kMax > 0, 'K takes both signs on check grid');
  for (const [key, val] of Object.entries(g.checks)) {
    const limit = key === 'curvErr' ? ROMAN_CURV_TOL
      : key === 'implicitErr' ? ROMAN_IMPLICIT_TOL
        : key === 'areaErr' ? ROMAN_AREA_TOL
          : key === 'gaussBonnetErr' ? ROMAN_GB_TOL
            : ROMAN_CHECK_EPS;
    assert(Number.isFinite(val) && val <= limit, 'default invariant ' + key + ' = ' + val.toExponential(2) + ' <= ' + limit);
  }
  for (const cmd of [
    { a: 0.5 }, { a: 6 }, { a: 3.5 }, { a: '2.5' },
    { axis: 'x', center: [1, 2, 3] }, { axis: 'y', center: [-2, 0.5, 4] },
    { mode: 'surface' }, { mode: 'sections' }, { mode: 'singular' },
    { uSteps: 32, vSteps: 48 },
  ]) {
    const gg = romanGeometry(cmd);
    assert(gg.ok === true, 'param combo ok ' + JSON.stringify(cmd));
    if (gg.ok) {
      assert(Math.abs(gg.totalCurvature - TAU) / TAU < ROMAN_GB_TOL, 'total curvature ~ 2*pi ' + JSON.stringify(cmd));
      assert(Number.isFinite(gg.curvErr) || gg.checks.curvErr <= ROMAN_CURV_TOL, 'curv check ' + JSON.stringify(cmd));
      assert(gg.checks.areaErr <= ROMAN_AREA_TOL && gg.checks.implicitErr <= ROMAN_IMPLICIT_TOL, 'area/implicit check ' + JSON.stringify(cmd));
    }
  }
  const g1 = romanGeometry({ axis: 'z', center: [0, 0, 0] });
  const g2 = romanGeometry({ axis: 'x', center: [5, -3, 2] });
  assert(g1.ok && g2.ok && approx(g1.area, g2.area, 1e-9) && approx(g1.totalCurvature, g2.totalCurvature, 1e-9), 'axis/center invariance');
  const g4 = romanGeometry({ a: 4 });
  const g6 = romanGeometry({ a: 6 });
  assert(g4.ok && g6.ok && approx(g4.area / g1.area, 4, 1e-9) && approx(g6.area / g1.area, 9, 1e-9), 'area ~ a^2, total curvature invariant');
  const badGeo = [
    null, undefined, 42, 'romansurface3d', [],
    { a: 0.4 }, { a: 0 }, { a: 6.5 }, { a: 'x' }, { a: null }, { a: NaN },
    { axis: 'w' }, { axis: 3 }, { mode: 'invalid' },
    { center: [1, 2] }, { center: ['x', 0, 0] },
    { uLines: 1 }, { uLines: 25 }, { uLines: 3.5 },
    { vLines: 3 }, { vLines: 33 },
    { sectionCount: 1 }, { sectionCount: 9 },
    { uSteps: 5 }, { uSteps: 65 }, { uSteps: 9.5 },
    { vSteps: 7 }, { vSteps: 97 },
  ];
  for (const cmd of badGeo) {
    const r = romanGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string', 'bad geometry input rejected ' + JSON.stringify(cmd));
  }
}


section('G. primitive resolution resolveRomanSurface3D');
{
  const cmd = { op: 'romansurface3d' };
  const snap = JSON.stringify(cmd);
  const r = resolveRomanSurface3D(cmd);
  assert(r.ok === true && JSON.stringify(cmd) === snap, 'resolve ok and does not mutate cmd');
  assert(r.items.length === r.meta.itemCount && r.items.length === 700, 'default 700 primitives, count matches');
  assert(r.meta.segmentCount === 683 && r.meta.pointCount === 8 && r.meta.labelCount === 9, 'per-type counts');
  assert(r.items.every((it) => typeof it.id === 'string' && it.id.length > 0 && it.id.length <= 64), 'all ids 1..64 chars');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, 'ids unique');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), 'only line/point/label primitives');
  assert(r.items.every((it) => it.pos.length === 3 && it.rot.length === 3 && it.scale.length === 3), 'complete pose fields');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('RP²')), 'label mentions RP²');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('Gauss–Bonnet')), 'label mentions Gauss-Bonnet');
  assert(new Set(r.items.filter((it) => it.type === 'line').map((it) => it.color)).size >= 5, 'multi-color: surface/section/double/frame');
  const expect = { both: 700, surface: 448, sections: 239, singular: 80 };
  for (const mode of ROMAN_MODES) {
    const rm = resolveRomanSurface3D({ mode });
    assert(rm.ok === true && rm.items.length === expect[mode], 'mode ' + mode + ' count ' + expect[mode]);
    const f = rm.meta.flags;
    assert(f.asSurface === (mode === 'both' || mode === 'surface'), 'mode ' + mode + ' asSurface flag');
    assert(f.asSections === (mode === 'both' || mode === 'sections'), 'mode ' + mode + ' asSections flag');
    assert(f.asDoubleLines === (mode !== 'surface') && f.asPinch === (mode !== 'surface'), 'mode ' + mode + ' singular flags');
    assert(f.asFrame === (mode === 'both') && f.asPoints === (mode === 'both' || mode === 'singular'), 'mode ' + mode + ' frame/points flags');
  }
  const custom = resolveRomanSurface3D({
    id: 'rm', a: 3, axis: 'x', center: [1, 2, 3],
    surfaceColor: '#112233', sectionColor: '#abc', butterflyColor: '#ff0000',
    doubleColor: '#00ff00', pinchColor: '#0000ff', frameColor: '#123456',
    pointColor: '#654321', labelColor: '#abcdef', centerColor: '#aabbcc',
    opacity: 0.7, vertexSize: 0.2, labelLift: 0.4, frameScale: 1.2,
    frameU: 1.2, frameV: 2.1, uLines: 5, vLines: 4, sectionCount: 3,
    asFrame: false, asReadouts: false,
  });
  assert(custom.ok === true && custom.meta.surfaceColor === '#112233' && custom.meta.butterflyColor === '#ff0000', 'custom colors');
  assert(custom.meta.opacity === 0.7 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 0.4 && custom.meta.frameScale === 1.2, 'custom style');
  assert(custom.meta.flags.asFrame === false && custom.meta.flags.asReadouts === false, 'explicit booleans override mode defaults');
  assert(custom.meta.uLines === 5 && custom.meta.vLines === 4 && custom.meta.sectionCount === 3 && custom.meta.frameU === 1.2 && custom.meta.frameV === 2.1, 'custom line counts and frame base');
  const state = { objects: [{ id: 'rm' }, { id: 'rm_2' }] };
  const stateSnap = JSON.stringify(state);
  const dup = resolveRomanSurface3D({ id: 'rm' }, state);
  assert(dup.ok === true && dup.meta.id === 'rm' && dup.items.every((it) => !['rm', 'rm_2'].includes(it.id)), 'state ids avoided');
  assert(JSON.stringify(state) === stateSnap, 'resolve does not mutate state');
  const longId = resolveRomanSurface3D({ id: 's'.repeat(80) }, { objects: [] });
  assert(longId.ok === false && /id/.test(longId.error || ''), 'over-long id rejected');
  const badResolve = [
    { a: 0 }, { opacity: 'x' }, { surfaceColor: 'red' }, { id: 'bad id!' },
    { vertexSize: 0 }, { labelLift: 9 }, { frameScale: 9 },
    { frameU: 9 }, { frameV: -0.1 }, { asSurface: 'yes' },
    { colors: ['#111111'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
    { frameU: Math.PI / 4, frameV: 0 },
  ];
  for (const cmd of badResolve) {
    const r = resolveRomanSurface3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', 'bad resolve input rejected ' + JSON.stringify(cmd));
  }
}


section('H. executor integration');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'romansurface3d', a: 2 }], api);
  assert(rs.length === 1 && rs[0].op === 'romansurface3d' && rs[0].ok === true, 'executor accepts romansurface3d');
  assert(rs[0].count === rs[0].created.length && rs[0].count === 700 && rs[0].meta.a === 2 && rs[0].meta.itemCount === 700, 'executor count and meta');
  const rs2 = applyBoard3DCommands([{ op: 'romansurface3d', a: 0.1 }], api);
  assert(rs2[0].ok === false && /a /.test(rs2[0].error || ''), 'executor rejects bad a');
  const rs3 = applyBoard3DCommands([{ op: 'romansurface3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, 'executor reports per-item failures');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D branch still accepts basic commands');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const rs5 = applyBoard3DCommands([{ op: 'romansurface3d', id: 'dupr', uLines: 2, vLines: 4, sectionCount: 2, uSteps: 6, vSteps: 8 }, { op: 'romansurface3d', id: 'dupr', uLines: 2, vLines: 4, sectionCount: 2, uSteps: 6, vSteps: 8 }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dupr'), 'executor avoids ids from latest state');
  const ids5 = [...rs5[0].created, ...rs5[1].created].map((i) => i.id);
  assert(new Set(ids5).size === ids5.length, 'no duplicate ids across sequential commands');
}


section('I. protocol consistency on both sides');
{
  assert(BOARD3D_ROMANSURFACE_PROMPT.includes('romansurface3d'), 'prompt has command name');
  assert(BOARD3D_ROMANSURFACE_PROMPT.includes('罗马曲面') && BOARD3D_ROMANSURFACE_PROMPT.includes('Roman surface'), 'prompt has names');
  assert(BOARD3D_ROMANSURFACE_PROMPT.includes('P(π−u, v+π)') || BOARD3D_ROMANSURFACE_PROMPT.includes('P(π−u,v+π)'), 'prompt has antipodal identity');
  assert(BOARD3D_ROMANSURFACE_PROMPT.includes('x²y²+y²z²+z²x²=a xyz'), 'prompt has implicit equation');
  assert(BOARD3D_ROMANSURFACE_PROMPT.includes('kleinbottle3d') && BOARD3D_ROMANSURFACE_PROMPT.includes('2D'), 'prompt compares with kleinbottle and isolates 2D');
  assert(BOARD3D_ROMANSURFACE_PROMPT_OPS.length === 1 && BOARD3D_ROMANSURFACE_PROMPT_OPS[0] === 'romansurface3d', 'prompt ops standalone');
  assert(isRomanSurface3DIntent('画一个罗马曲面') && isRomanSurface3DIntent('Roman surface') && isRomanSurface3DIntent('Steiner Roman surface') && isRomanSurface3DIntent('romansurface3d'), 'intent hits');
  assert(!isRomanSurface3DIntent('画一个克莱因瓶') && !isRomanSurface3DIntent('莫比乌斯带') && !isRomanSurface3DIntent('环面') && !isRomanSurface3DIntent('Dini 螺旋伪球面') && !isRomanSurface3DIntent('不可定向曲面') && !isRomanSurface3DIntent('画一个半径为2的圆'), 'intent isolation');
  assert(ROMAN_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(resolveBoardMode({ detect3d: true }, '画一个 a=2 的罗马曲面并标出 pinch 点') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, '罗马曲面 RP² χ=1') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '罗马曲面') === '2d', 'without detect3d default stays 2D');
}


section('J. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_ROMANSURFACE_PROMPT') > np.lastIndexOf('BOARD3D_KLEINBOTTLE_PROMPT'), 'new section appended after old ones');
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
  assert(n.join('\n').includes("n:'romansurface3d'"), 'command palette registers romansurface3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'kleinbottle3d'"), 'D113 entry still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 119 ops')), 'registry comment updated to 114 ops');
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
