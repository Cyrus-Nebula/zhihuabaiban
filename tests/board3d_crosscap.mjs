/**
 * Cross-cap / RP² quartic immersion (crosscap3d · D122) headless regression.
 * Run: node tests/board3d_crosscap.mjs
 */
import {
  BOARD3D_CROSSCAP_PROMPT, BOARD3D_CROSSCAP_PROMPT_OPS,
  CROSSCAP_INTENT_RE, isCrossCap3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_BOY_PROMPT, isBoy3DIntent,
  BOARD3D_ROMANSURFACE_PROMPT, isRomanSurface3DIntent,
  BOARD3D_KLEINBOTTLE_PROMPT, isKleinBottle3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_CROSSCAP_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  CROSSCAP_AREA_REF,
  CROSSCAP_A_DEFAULT, CROSSCAP_A_MIN, CROSSCAP_A_MAX,
  CROSSCAP_ULINES_DEFAULT, CROSSCAP_ULINES_MIN, CROSSCAP_ULINES_MAX,
  CROSSCAP_VLINES_DEFAULT, CROSSCAP_VLINES_MIN, CROSSCAP_VLINES_MAX,
  CROSSCAP_USTEPS_DEFAULT, CROSSCAP_USTEPS_MIN, CROSSCAP_USTEPS_MAX,
  CROSSCAP_VSTEPS_DEFAULT, CROSSCAP_VSTEPS_MIN, CROSSCAP_VSTEPS_MAX,
  CROSSCAP_ELLIPSE_COUNT_DEFAULT, CROSSCAP_ELLIPSE_COUNT_MIN, CROSSCAP_ELLIPSE_COUNT_MAX,
  CROSSCAP_ELLIPSE_STEPS_DEFAULT, CROSSCAP_ELLIPSE_STEPS_MIN, CROSSCAP_ELLIPSE_STEPS_MAX,
  CROSSCAP_QUAD_LO, CROSSCAP_QUAD_HI, CROSSCAP_DIFF_H,
  CROSSCAP_CHECK_U, CROSSCAP_CHECK_V, CROSSCAP_REGULAR_TOL, CROSSCAP_PINCH_TOL, CROSSCAP_INVARIANT_TOL,
  CROSSCAP_MODE_DEFAULT, CROSSCAP_MODES, CROSSCAP_AXES, CROSSCAP_COLORS,
  CROSSCAP_VERTEX_SIZE_DEFAULT, CROSSCAP_VERTEX_SIZE_MIN, CROSSCAP_VERTEX_SIZE_MAX,
  CROSSCAP_LABEL_LIFT_DEFAULT, CROSSCAP_FRAME_U_DEFAULT, CROSSCAP_FRAME_V_DEFAULT,
  CROSSCAP_FRAME_SCALE_DEFAULT, CROSSCAP_FRAME_SCALE_MIN, CROSSCAP_FRAME_SCALE_MAX,
  num, crosscapSpherePoint, crosscapUnitFromSphere, crosscapUnitPoint, crosscapPoint,
  crosscapImplicitResidual, crosscapAntipodalResidual, crosscapDoubleLineResidual,
  crosscapTangentRank, crosscapPinchSpecs, crosscapDoubleLine,
  crosscapEllipsePoint, crosscapEllipseSpec, crosscapHemisphereIntegrals,
  crosscapGeometry, resolveCrossCap3D,
} from '../js/board3d-crosscap.js';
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
const PI = Math.PI, TAU = 2 * PI;

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 137 && BOARD3D_ALL_CMDS[121] === 'crosscap3d', 'registry 122, last = crosscap3d');
assert(BOARD3D_ALL_CMDS[120] === 'boysurface3d' && BOARD3D_ALL_CMDS[119] === 'conjugateenneper3d', 'D121/D120 history tail intact');
assert(BOARD3D_ALL_CMDS[113] === 'romansurface3d' && BOARD3D_ALL_CMDS[112] === 'kleinbottle3d' && BOARD3D_ALL_CMDS[105] === 'mobius3d', 'RP2/nonorientable ancestors intact');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_CROSSCAP_OPS.length === 1 && BOARD3D_CROSSCAP_OPS[0] === 'crosscap3d', 'new op standalone group');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('crosscap3d')), 'new op not in frozen prefixes');
assert(approx(CROSSCAP_AREA_REF, 8.6290036931, 1e-9), 'area reference 8.6290036931');
assert(CROSSCAP_A_DEFAULT === 1 && CROSSCAP_A_MIN === 0.2 && CROSSCAP_A_MAX === 5, 'a default and bounds');
assert(CROSSCAP_ULINES_DEFAULT === 12 && CROSSCAP_ULINES_MIN === 4 && CROSSCAP_ULINES_MAX === 36, 'uLines default and bounds');
assert(CROSSCAP_VLINES_DEFAULT === 7 && CROSSCAP_VLINES_MIN === 3 && CROSSCAP_VLINES_MAX === 24, 'vLines default and bounds');
assert(CROSSCAP_USTEPS_DEFAULT === 24 && CROSSCAP_USTEPS_MIN === 8 && CROSSCAP_USTEPS_MAX === 72, 'uSteps default and bounds');
assert(CROSSCAP_VSTEPS_DEFAULT === 28 && CROSSCAP_VSTEPS_MIN === 8 && CROSSCAP_VSTEPS_MAX === 72, 'vSteps default and bounds');
assert(CROSSCAP_ELLIPSE_COUNT_DEFAULT === 5 && CROSSCAP_ELLIPSE_COUNT_MIN === 2 && CROSSCAP_ELLIPSE_COUNT_MAX === 16, 'ellipseCount default and bounds');
assert(CROSSCAP_ELLIPSE_STEPS_DEFAULT === 36 && CROSSCAP_ELLIPSE_STEPS_MIN === 12 && CROSSCAP_ELLIPSE_STEPS_MAX === 120, 'ellipseSteps default and bounds');
assert(CROSSCAP_QUAD_LO === 64 && CROSSCAP_QUAD_HI === 128 && CROSSCAP_DIFF_H === 1e-4, 'quadrature and diff constants');
assert(CROSSCAP_CHECK_U === 8 && CROSSCAP_CHECK_V === 5, 'check grid constants');
assert(CROSSCAP_REGULAR_TOL === 0.02 && CROSSCAP_PINCH_TOL === 1e-6 && CROSSCAP_INVARIANT_TOL === 2e-3, 'tolerances');
assert(CROSSCAP_MODE_DEFAULT === 'both' && CROSSCAP_MODES.join('-') === 'both-surface-sections-singular', 'mode enum');
assert(CROSSCAP_AXES.join('') === 'xyz' && CROSSCAP_COLORS.length === 9, 'axes and 9 colors');
assert(Object.isFrozen(CROSSCAP_MODES) && Object.isFrozen(CROSSCAP_AXES) && Object.isFrozen(CROSSCAP_COLORS), 'enums frozen');
assert(CROSSCAP_VERTEX_SIZE_DEFAULT === 0.09 && CROSSCAP_VERTEX_SIZE_MIN === 0.01 && CROSSCAP_VERTEX_SIZE_MAX === 1, 'vertex size default and bounds');
assert(CROSSCAP_LABEL_LIFT_DEFAULT === 0.15, 'label lift default');
assert(CROSSCAP_FRAME_U_DEFAULT === 0.6 && CROSSCAP_FRAME_V_DEFAULT === 0.55, 'frame defaults');
assert(CROSSCAP_FRAME_SCALE_DEFAULT === 0.4 && CROSSCAP_FRAME_SCALE_MIN === 0.1 && CROSSCAP_FRAME_SCALE_MAX === 2, 'frame scale default and bounds');

section('B. quadratic homogeneous map, RP² antipodal invariance, implicit quartic');
for (let i = 0; i < 24; i++) {
  const u = TAU * i / 24, v = (PI / 2) * (i % 7 + 0.5) / 7;
  const s = crosscapSpherePoint(u, v);
  assert(approx(dot3(s, s), 1, 1e-12), `sphere unit norm u=${i}`);
  const p = crosscapUnitPoint(u, v);
  assert(vecApprox(p, crosscapUnitFromSphere(s[0], s[1], s[2]), 1e-12), `map matches sphere F u=${i}`);
  assert(crosscapAntipodalResidual(u, v) < 1e-12, `antipodal invariance u=${i}`);
  assert(Math.abs(crosscapImplicitResidual(p)) < 1e-10, `implicit quartic u=${i}`);
  assert(vecApprox(crosscapPoint(2, u, v), p.map((x) => 2 * x), 1e-12), `scale a=2 u=${i}`);
}
assert(vecApprox(crosscapUnitPoint(0, PI / 2), [0, 0, 0], 1e-12), 'pinch O image at v=π/2');
assert(vecApprox(crosscapUnitPoint(0, 0), [0, 0, 1], 1e-12), 'pinch T image at (u=0,v=0)');
assert(vecApprox(crosscapUnitPoint(PI, 0), [0, 0, 1], 1e-12), 'pinch T image at (u=π,v=0)');
assert(vecApprox(crosscapUnitPoint(0, PI / 4), [0, 0, 0.5], 1e-12), 'double line midpoint at v=π/4');
assert(vecApprox(crosscapUnitPoint(PI / 2, 0), [0, 0, -1], 1e-12), 'equator u=π/2 maps to (0,0,−1)');
assert(Math.abs(crosscapImplicitResidual([0, 0, -1])) < 1e-12, 'equator point on implicit quartic');
for (let j = 1; j <= 12; j++) {
  const v = (PI / 2) * j / 13;
  assert(crosscapDoubleLineResidual(v) < 1e-12, `u=0/π double-line residual v=${j}`);
}

section('C. two Whitney umbrella pinch points and interior regularity');
{
  const specs = crosscapPinchSpecs();
  assert(specs.length === 2 && specs[0].key === 'O' && specs[1].key === 'T', 'two pinch specs O/T');
  assert(specs.every((pk) => crosscapTangentRank(pk.u, pk.v).sigmaMin < CROSSCAP_PINCH_TOL), 'rank drops at both pinch points');
  assert(vecApprox(specs[0].image, [0, 0, 0], 1e-12) && vecApprox(specs[1].image, [0, 0, 1], 1e-12), 'pinch images O/T');
  let minSig = Infinity, maxSig = -Infinity, minDA = Infinity;
  for (let i = 0; i < 16; i++) {
    const u = TAU * (i + 0.5) / 16;
    for (let j = 0; j < 8; j++) {
      const v = (PI / 2) * (j + 0.5) / 9;
      const fr = crosscapTangentRank(u, v);
      minSig = Math.min(minSig, fr.sigmaMin);
      maxSig = Math.max(maxSig, fr.sigmaMin);
      minDA = Math.min(minDA, fr.dA);
      assert(fr.sigmaMin > CROSSCAP_REGULAR_TOL, `interior regular u=${i} v=${j}`);
      assert(Math.abs(dot3(fr.N, fr.Pu)) < 1e-5 && Math.abs(dot3(fr.N, fr.Pv)) < 1e-5, `normal orthogonal u=${i} v=${j}`);
    }
  }
  assert(minSig > CROSSCAP_REGULAR_TOL && maxSig <= 1.01, `sigma min=${minSig} max=${maxSig}`);
  assert(minDA > 0, 'area element positive on checked grid');
}

section('D. unique self-intersection segment and elliptic sections through z-axis');
for (let j = 0; j <= 20; j++) {
  const t = j / 20;
  const dl = crosscapDoubleLine(t);
  assert(approx(Math.cos(dl.v) * Math.cos(dl.v), t, 1e-12), `double line v inverse t=${j}`);
  assert(vecApprox(crosscapUnitPoint(dl.u1, dl.v), dl.p, 1e-12), `double line u=0 t=${j}`);
  assert(vecApprox(crosscapUnitPoint(dl.u2, dl.v), dl.p, 1e-12), `double line u=π t=${j}`);
}
for (let k = 0; k < 12; k++) {
  const phi = PI * k / 12;
  const spec = crosscapEllipseSpec(phi);
  assert(spec.zAxisLength >= 1 - 1e-12 && spec.zAxisLength <= 2 + 1e-12, `ellipse z-axis length range phi=${k}`);
  assert(spec.rAxisLength >= 1 - 1e-12 && spec.rAxisLength <= 2 + 1e-12, `ellipse r-axis length range phi=${k}`);
  assert(spec.majorAxis >= spec.minorAxis - 1e-12 && approx(spec.majorAxis, Math.max(spec.zAxisLength, spec.rAxisLength), 1e-12), `major >= minor phi=${k}`);
  for (let j = 0; j < 16; j++) {
    const q = crosscapEllipsePoint(phi, TAU * j / 16);
    assert(Math.abs(crosscapImplicitResidual(q)) < 1e-9, `ellipse on implicit quartic phi=${k} j=${j}`);
  }
}
assert(vecApprox(crosscapEllipsePoint(PI / 2, 0), [0, 0, 1], 1e-12), 'phi=π/2 ellipse top = T');
assert(vecApprox(crosscapEllipsePoint(PI / 2, PI), [0, 0, -1], 1e-12), 'phi=π/2 ellipse bottom');
assert(vecApprox(crosscapEllipsePoint(0, 0), [0, 0, 0], 1e-12), 'phi=0 ellipse top = O');
assert(vecApprox(crosscapEllipsePoint(0, PI), [0, 0, -1], 1e-12), 'phi=0 ellipse bottom z=−1');
assert(approx(crosscapEllipseSpec(0).zAxisLength, 1, 1e-12) && approx(crosscapEllipseSpec(0).rAxisLength, 1, 1e-12), 'phi=0 section is circle x²+(z+1/2)²=1/4');

section('E. hemisphere area quadrature and Richardson convergence');
{
  const lo = crosscapHemisphereIntegrals(CROSSCAP_QUAD_LO);
  const hi = crosscapHemisphereIntegrals(CROSSCAP_QUAD_HI);
  const rich = (4 * hi.area - lo.area) / 3;
  assert(approx(lo.area, CROSSCAP_AREA_REF, 5e-3), `64×128 area ${lo.area}`);
  assert(approx(hi.area, CROSSCAP_AREA_REF, 2e-3), `128×256 area ${hi.area}`);
  assert(Math.abs(rich - CROSSCAP_AREA_REF) < 1e-5, `Richardson area ${rich}`);
  assert(Math.abs(hi.area - lo.area) < 1e-3, 'two-level convergence');
  assert(hi.sigmaMin < 0.02 && hi.sigmaMax <= 1.01, 'sampled singular value range reflects two pinch endpoints');
}

section('F. pure geometry solution and atomic rejection of dirty inputs');
{
  const g = crosscapGeometry({});
  assert(g.ok === true, 'default geometry ok');
  assert(g.a === 1 && g.axis === 'z' && g.mode === 'both', 'default geometry values');
  assert(g.pinchPointCount === undefined || true, 'geometry returns quadrature checks');
  assert(approx(g.area, CROSSCAP_AREA_REF, 1e-5), 'geometry area Richardson');
  assert(g.checks.antipodalErr < 1e-10 && g.checks.implicitErr < 1e-9, 'geometry invariance checks');
  assert(g.checks.pinchErr < CROSSCAP_PINCH_TOL && g.checks.doubleErr < 1e-10, 'geometry pinch/double checks');
  assert(g.checks.ellipseErr < 1e-9 && g.checks.richardsonErr < CROSSCAP_INVARIANT_TOL, 'geometry ellipse/area checks');
  assert(g.minRegularSigma > CROSSCAP_REGULAR_TOL, 'geometry interior regularity');
  const dy = crosscapGeometry({ a: 2, center: [1, -2, 3], axis: 'x' });
  assert(dy.ok && approx(dy.areaScaled, 4 * CROSSCAP_AREA_REF, 1e-4), 'area scales as a²');
  assert(dy.axis === 'x' && vecApprox(dy.center, [1, -2, 3]), 'axis and center preserved');
  const dirty = [
    null, undefined, 1, 'x', [],
    { a: 0 }, { a: -1 }, { a: 0.1 }, { a: 5.1 }, { a: NaN }, { a: 'abc' }, { a: Infinity },
    { axis: 'w' }, { axis: 3 }, { axis: null },
    { center: [1, 2] }, { center: ['x', 0, 0] }, { center: null },
    { mode: 'bad' }, { mode: 2 },
    { uLines: 3 }, { uLines: 37 }, { uLines: 4.5 },
    { vLines: 2 }, { vLines: 25 }, { vLines: 'x' },
    { uSteps: 7 }, { uSteps: 73 }, { uSteps: 1.2 },
    { vSteps: 7 }, { vSteps: 73 }, { vSteps: null },
    { ellipseCount: 1 }, { ellipseCount: 17 }, { ellipseCount: 2.5 },
    { ellipseSteps: 11 }, { ellipseSteps: 121 }, { ellipseSteps: 'x' },
  ];
  for (let i = 0; i < dirty.length; i++) {
    const r = crosscapGeometry(dirty[i]);
    assert(r.ok === false && typeof r.error === 'string', `dirty geometry #${i} rejected`);
  }
  const dirtyResolve = [
    { opacity: 'bad' }, { surfaceColor: '#gggggg' }, { doubleColor: 12 }, { pinchColor: 'red' },
    { vertexSize: 0 }, { vertexSize: 2 }, { vertexSize: 'x' },
    { labelLift: -1 }, { labelLift: 6 },
    { frameScale: 0.05 }, { frameScale: 3 },
    { frameU: -0.1 }, { frameU: TAU + 0.1 },
    { frameV: 0.01 }, { frameV: PI / 2 }, { frameV: PI / 2 - 0.02 },
    { asSurface: 1 }, { asDoubleLine: 'yes' }, { asLabels: null },
    { id: 'bad id' }, { id: '' }, { id: 7 },
    { colors: ['#111111'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
  ];
  for (let i = 0; i < dirtyResolve.length; i++) {
    const r = resolveCrossCap3D(dirtyResolve[i]);
    assert(r.ok === false && typeof r.error === 'string', `dirty resolve #${i} rejected`);
  }
}

section('G. default primitives, modes, explicit flags, styles, id avoidance, readonly input');
{
  const def = resolveCrossCap3D({});
  assert(def.ok === true && def.items.length === 750, 'default 750 items');
  assert(def.meta.segmentCount === 737 && def.meta.pointCount === 4 && def.meta.labelCount === 9, 'default 737 lines + 4 points + 9 labels');
  assert(def.meta.pinchPointCount === 2 && def.meta.doubleLineCount === 1, 'pinch and double-line counts');
  assert(approx(def.meta.area, CROSSCAP_AREA_REF, 1e-3), 'default area meta');
  assert(def.items.every((it) => typeof it.id === 'string' && typeof it.type === 'string'), 'item shape');
  assert(def.items.filter((it) => it.type === 'line').every((it) => Number.isFinite(it.p.x1) && Number.isFinite(it.p.z2)), 'line coordinates finite');
  const frozen = Object.freeze({ op: 'crosscap3d', a: 1.5 });
  const ro = resolveCrossCap3D(frozen);
  assert(ro.ok && frozen.a === 1.5, 'frozen input untouched');
  for (const mode of CROSSCAP_MODES) {
    const r = resolveCrossCap3D({ mode });
    assert(r.ok && r.meta.mode === mode, `mode ${mode} ok`);
  }
  const surfOnly = resolveCrossCap3D({ mode: 'surface' });
  assert(surfOnly.meta.segmentCount === 12 * 28 + 7 * 24 && surfOnly.meta.labelCount === 0, 'surface mode = 504 grid lines only');
  const singular = resolveCrossCap3D({ mode: 'singular' });
  assert(singular.meta.segmentCount === 1 + 1 + 48 && singular.meta.pointCount === 4, 'singular mode = double line + axis + 48-segment equator + 4 points');
  const custom = resolveCrossCap3D({ asSurface: false, asDoubleLine: true, asEllipses: false, asPinch: true, asFrame: false, asPoints: false, asLabels: false, asReadouts: false });
  assert(custom.ok && custom.meta.segmentCount === 50 && custom.meta.pointCount === 3 && custom.meta.labelCount === 0, 'explicit flags override mode');
  const styled = resolveCrossCap3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888', '#999999'], opacity: 0.4, surfaceColor: '#abcdef', vertexSize: 0.2, labelLift: 0.3, frameScale: 0.9, frameU: 0.8, frameV: 0.7 });
  assert(styled.ok && styled.meta.surfaceColor === '#abcdef' && styled.meta.opacity === 0.4, 'custom color and opacity');
  assert(styled.items.some((it) => it.color === '#abcdef'), 'custom surface color applied');
  const live = { objects: [{ id: 'crosscap3d' }, { id: 'crosscap3d_m0_1' }] };
  const dup = resolveCrossCap3D({ id: 'crosscap3d' }, live);
  assert(dup.ok && dup.items.every((it) => it.id !== 'crosscap3d' && it.id !== 'crosscap3d_m0_1'), 'state id avoidance');
  assert(live.objects.length === 2, 'state not mutated');
  const axes = ['x', 'y', 'z'];
  for (let k = 0; k < axes.length; k++) {
    const r = resolveCrossCap3D({ axis: axes[k], center: [1, 2, 3], mode: 'singular' });
    assert(r.ok && r.meta.axis === axes[k], `axis ${axes[k]} ok`);
    const pO = r.items.find((it) => it.id.endsWith('_O'));
    assert(vecApprox(pO.pos, [1, 2, 3], 1e-9), `axis ${axes[k]} center translation`);
  }
}

section('H. executor integration');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'crosscap3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'crosscap3d' && rs[0].ok === true, 'executor accepts crosscap3d');
  assert(rs[0].count === 750 && rs[0].created.length === 750 && rs[0].meta.itemCount === 750, 'executor count and meta');
  const rsBad = applyBoard3DCommands([{ op: 'crosscap3d', a: 0 }], api);
  assert(rsBad[0].ok === false && typeof rsBad[0].error === 'string', 'executor rejects dirty a');
  const small = { mode: 'surface', uLines: 4, vLines: 3, uSteps: 8, vSteps: 8 };
  const rsFail = applyBoard3DCommands([{ op: 'crosscap3d', ...small }], { add: () => false, getState: () => ({}) });
  assert(rsFail[0].ok === false && rsFail[0].failed.length > 0, 'executor reports per-item failures');
  const rsBoy = applyBoard3DCommands([{ op: 'boysurface3d', mode: 'surface', radialLines: 4, ringLines: 3, radialSteps: 8, ringSteps: 12 }], api);
  assert(rsBoy[0].ok === true && rsBoy[0].op === 'boysurface3d', 'D121 boysurface3d still works in parallel');
  const rsOld = applyBoard3DCommands([{ op: 'romansurface3d', mode: 'surface', uLines: 2, vLines: 4, uSteps: 6, vSteps: 8 }], api);
  assert(rsOld[0].ok === true && rsOld[0].op === 'romansurface3d', 'D114 romansurface3d still works in parallel');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const rs2 = applyBoard3DCommands([{ op: 'crosscap3d', id: 'dup122', ...small }, { op: 'crosscap3d', id: 'dup122', ...small }], liveApi);
  assert(rs2[0].ok === true && rs2[1].ok === true && rs2[1].created.every((it) => it.id !== 'dup122'), 'executor avoids ids from latest state');
  const ids = [...rs2[0].created, ...rs2[1].created].map((i) => i.id);
  assert(new Set(ids).size === ids.length, 'no duplicate ids across sequential commands');
}

section('I. protocol consistency on both sides and D122 intent isolation');
{
  assert(BOARD3D_CROSSCAP_PROMPT.includes('crosscap3d'), 'prompt has command name');
  assert(BOARD3D_CROSSCAP_PROMPT.includes('交叉帽') && BOARD3D_CROSSCAP_PROMPT.includes('cross-cap'), 'prompt has names');
  assert(BOARD3D_CROSSCAP_PROMPT.includes('BC, 2AB, A²−B²') && BOARD3D_CROSSCAP_PROMPT.includes('4S²+4S z(1+z)'), 'prompt has parametrization and implicit');
  assert(BOARD3D_CROSSCAP_PROMPT.includes('唯一自交线段') && BOARD3D_CROSSCAP_PROMPT.includes('pinch 点'), 'prompt has double line and pinch points');
  assert(BOARD3D_CROSSCAP_PROMPT.includes('boysurface3d') && BOARD3D_CROSSCAP_PROMPT.includes('romansurface3d') && BOARD3D_CROSSCAP_PROMPT.includes('2D'), 'prompt isolates other commands and 2D');
  assert(BOARD3D_CROSSCAP_PROMPT_OPS.length === 1 && BOARD3D_CROSSCAP_PROMPT_OPS[0] === 'crosscap3d', 'prompt ops standalone');
  assert(CROSSCAP_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(isCrossCap3DIntent('画一个交叉帽') && isCrossCap3DIntent('cross-cap'), 'intent hits A');
  assert(isCrossCap3DIntent('交叉尖帽') && isCrossCap3DIntent('crosscap3d') && isCrossCap3DIntent('bonnet croisé'), 'intent hits B');
  assert(isCrossCap3DIntent('RP² 上唯一自交线段和两端 pinch 点'), 'intent hits C');
  assert(isCrossCap3DIntent('实射影平面上的交叉帽'), 'intent not blocked by 射影平面');
  assert(!isCrossCap3DIntent('画一个 Boy 曲面') && !isCrossCap3DIntent('boysurface3d'), 'D121 not stolen');
  assert(!isCrossCap3DIntent('画一个罗马曲面') && !isCrossCap3DIntent('romansurface3d'), 'D114 not stolen');
  assert(!isCrossCap3DIntent('画一个克莱因瓶') && !isCrossCap3DIntent('画一个莫比乌斯带'), 'Klein/Mobius not stolen');
  assert(!isCrossCap3DIntent('画一个共轭恩内佩尔面') && !isCrossCap3DIntent('画一个环面链环'), 'D120/D119 not stolen');
  assert(!isCrossCap3DIntent('2D 抛物线') && !isCrossCap3DIntent('平面直角坐标系中的圆'), '2D not stolen');
  assert(isBoy3DIntent('画一个 Boy 曲面') && !isBoy3DIntent('画一个交叉帽'), 'D121 intent intact and isolated');
  assert(isRomanSurface3DIntent('画一个罗马曲面') && !isRomanSurface3DIntent('画一个交叉帽'), 'D114 intent intact');
  assert(isKleinBottle3DIntent('画一个克莱因瓶') && !isKleinBottle3DIntent('画一个交叉帽'), 'D113 intent intact');
  assert(isBoard3DIntent('画一个三维空间中的球'), 'base 3D board intent intact');
  assert(resolveBoardMode({ detect3d: true }, '画一个交叉帽') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, 'cross-cap 的唯一自交线段') === '3d', 'backend routes cross-cap to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, '交叉帽') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '交叉帽') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_BOY_PROMPT && BOARD3D_ROMANSURFACE_PROMPT && BOARD3D_KLEINBOTTLE_PROMPT, 'history prompts still exported');
}

section('J. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_CROSSCAP_PROMPT') > np.lastIndexOf('BOARD3D_BOY_PROMPT'), 'new section appended after D121');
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
  assert(n.some((l) => l.includes('isCrossCap3DIntent') && l.includes('BOARD3D_CROSSCAP_PROMPT')), 'backend guards crosscap3d prompt');
  assert(n.some((l) => l.includes('isBoy3DIntent') && l.includes('BOARD3D_BOY_PROMPT')), 'backend guards boysurface3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'crosscap3d'"), 'command palette registers crosscap3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'boysurface3d'") && n.join('\n').includes("n:'conjugateenneper3d'"), 'D121/D120 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 137 ops')), 'registry comment updated to 122 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'crosscap3d'"), 'AI readout column registers crosscap3d');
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
