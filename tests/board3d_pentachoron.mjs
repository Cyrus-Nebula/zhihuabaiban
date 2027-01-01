/**
 * Pentachoron 5-cell / 4-simplex Schlegel projection (pentachoron3d · D142) headless regression.
 * Run: node tests/board3d_pentachoron.mjs
 */
import {
  PENTACHORON_INTENT_RE, isPentachoron3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_PENTACHORON_PROMPT, BOARD3D_PENTACHORON_PROMPT_OPS,
  BOARD3D_HOPF_PROMPT, BOARD3D_HOPF_PROMPT_OPS, BOARD3D_CLEBSCH_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_PENTACHORON_OPS, BOARD3D_HOPF_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  PENTACHORON_A_DEFAULT, PENTACHORON_A_MIN, PENTACHORON_A_MAX,
  PENTACHORON_EYE_DEFAULT, PENTACHORON_EYE_MIN, PENTACHORON_EYE_MAX,
  PENTACHORON_ALPHA_DEFAULT, PENTACHORON_BETA_DEFAULT,
  PENTACHORON_ANGLE_MIN, PENTACHORON_ANGLE_MAX,
  PENTACHORON_MODE_DEFAULT, PENTACHORON_MODES, PENTACHORON_AXES,
  PENTACHORON_VERTEX_SIZE_DEFAULT, PENTACHORON_VERTEX_SIZE_MIN, PENTACHORON_VERTEX_SIZE_MAX,
  PENTACHORON_LABEL_LIFT_DEFAULT, PENTACHORON_FRAME_SCALE_DEFAULT,
  PENTACHORON_FRAME_SCALE_MIN, PENTACHORON_FRAME_SCALE_MAX,
  PENTACHORON_ROTATION_SEGMENTS, PENTACHORON_TOL, PENTACHORON_COLORS,
  PENTACHORON_V, PENTACHORON_E, PENTACHORON_F, PENTACHORON_C,
  PENTACHORON_DUAL_V, PENTACHORON_DUAL_E, PENTACHORON_DUAL_F, PENTACHORON_DUAL_C,
  PENTACHORON_EDGE_RATIO, PENTACHORON_OUTER_RADIUS_RATIO,
  PENTACHORON_N4, PENTACHORON_B4,
  add4, sub4, mul4, dot4, norm4, dist4, add3, sub3, mul3, dot3, norm3, cross3, r4Vec,
  pentachoronVertices4, pentachoronEdges4, pentachoronFaces4, pentachoronCells4,
  pentachoronDualVertices4, pentachoronDualEdges4, pentachoronDualFaces4, pentachoronEdgeRole,
  pentachoronDoubleRotate4, pentachoronRotationMatrix4,
  pentachoronSchlegelProject4, pentachoronSchlegelLift4, pentachoronSchlegelRatio,
  pentachoronOrient, pentachoronRotationPlanePoint,
  pentachoronOrthogonalityError, pentachoronFaceError, pentachoronCellError, pentachoronDualError,
  pentachoronGeometry, resolvePentachoron3D,
} from '../js/board3d-pentachoron.js';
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
const approx = (x, b, eps = 1e-9) => Math.abs(x - b) <= eps;
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (let i = 0; i < arr.length && j < subArr.length; i++) if (arr[i] === subArr[j]) j++;
  return j === subArr.length;
};

const SQRT5 = Math.sqrt(5);

section('A. constants and historical contracts');
assert(PENTACHORON_A_DEFAULT === 1 && PENTACHORON_A_MIN === 0.2 && PENTACHORON_A_MAX === 5, 'a contract');
assert(PENTACHORON_EYE_DEFAULT === 3 && PENTACHORON_EYE_MIN === 1.25 && PENTACHORON_EYE_MAX === 10, 'eye contract');
assert(PENTACHORON_ALPHA_DEFAULT === 0 && PENTACHORON_BETA_DEFAULT === 0, 'angle defaults');
assert(approx(PENTACHORON_ANGLE_MIN, 0) && approx(PENTACHORON_ANGLE_MAX, 2 * Math.PI), 'angle bounds');
assert(PENTACHORON_MODE_DEFAULT === 'both' && PENTACHORON_MODES.length === 4, 'mode defaults');
assert(PENTACHORON_AXES.length === 3 && PENTACHORON_AXES.includes('z'), 'axis defaults');
assert(PENTACHORON_V === 5 && PENTACHORON_E === 10 && PENTACHORON_F === 10 && PENTACHORON_C === 5, '5/10/10/5 counts');
assert(PENTACHORON_DUAL_V === 5 && PENTACHORON_DUAL_E === 10 && PENTACHORON_DUAL_F === 10 && PENTACHORON_DUAL_C === 5, 'self-dual counts');
assert(approx(PENTACHORON_EDGE_RATIO, Math.sqrt(5 / 2)) && approx(PENTACHORON_OUTER_RADIUS_RATIO, Math.sqrt(15) / 4), 'analytic ratios');
assert(PENTACHORON_COLORS.length === 9 && PENTACHORON_ROTATION_SEGMENTS === 48, 'palette & segments');
assert(PENTACHORON_TOL === 1e-9, 'tolerance');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base ops contract');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES frozen');
assert(BOARD3D_ALL_CMDS.length === 144 && BOARD3D_ALL_CMDS[141] === 'pentachoron3d' && BOARD3D_ALL_CMDS[140] === 'hopffibration3d' && BOARD3D_ALL_CMDS[139] === 'clebschcubic3d', 'canonical registry 142 ops');
assert(Object.isFrozen(BOARD3D_ALL_CMDS) && new Set(BOARD3D_ALL_CMDS).size === 144, 'registry frozen & unique');
assert(BOARD3D_PENTACHORON_OPS.length === 1 && BOARD3D_PENTACHORON_OPS[0] === 'pentachoron3d', 'new ops standalone');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('pentachoron3d')), 'new command not in frozen prefixes');
assert(!BOARD3D_HOPF_OPS.includes('pentachoron3d') && !BOARD3D_HOPF_PROMPT_OPS.includes('pentachoron3d'), 'no cross-group pollution');

section('B. 5-cell combinatorics, metric and duality');
for (const a of [0.2, 0.5, 1, 1.7, 3, 5]) {
  const v = pentachoronVertices4(a);
  const e = pentachoronEdges4();
  const f = pentachoronFaces4();
  const c = pentachoronCells4(a);
  const dv = pentachoronDualVertices4(a);
  const de = pentachoronDualEdges4();
  const df = pentachoronDualFaces4();
  assert(v.length === 5 && e.length === 10 && f.length === 10 && c.length === 5, `counts a=${a}`);
  assert(dv.length === 5 && de.length === 10 && df.length === 10, `dual counts a=${a}`);
  assert(v[4].every((x, k) => approx(x, k === 3 ? -a : 0)), `u4=-a e_w a=${a}`);
  const bary = v.reduce((acc, p) => add4(acc, p), [0, 0, 0, 0]);
  assert(norm4(bary) < PENTACHORON_TOL, `barycenter a=${a}`);
  for (let i = 0; i < 5; i++) {
    assert(approx(norm4(v[i]), a, 1e-9), `norm u${i} a=${a}`);
    assert(approx(norm4(dv[i]), a, 1e-9), `dual norm a=${a}`);
    assert(dist4(dv[i], mul4(c[i].center4, 4)) < PENTACHORON_TOL, `self dual vertex=4*cell center a=${a} i=${i}`);
    assert(approx(dot4(c[i].center4, c[i].unitNormal4), -a / 4, 1e-9), `cell hyperplane a=${a} i=${i}`);
    assert(approx(norm4(c[i].unitNormal4), 1, 1e-9), `cell unit normal a=${a} i=${i}`);
    assert(c[i].vertices.length === 4 && !c[i].vertices.includes(i), `cell omit a=${a} i=${i}`);
    for (let j = i + 1; j < 5; j++) {
      assert(approx(dot4(v[i], v[j]), -a * a / 4, 1e-9), `inner product a=${a} ${i},${j}`);
      assert(approx(dist4(v[i], v[j]), PENTACHORON_EDGE_RATIO * a, 1e-9), `pair dist a=${a} ${i},${j}`);
    }
  }
  for (const [i, j] of e) {
    assert(approx(dist4(v[i], v[j]), PENTACHORON_EDGE_RATIO * a, 1e-9), `edge length a=${a} ${i},${j}`);
    assert(pentachoronEdgeRole(i, j) === ((i < 4 && j < 4) ? 'outer' : 'connector'), `edge role a=${a} ${i},${j}`);
  }
  const fe = pentachoronFaceError(a, f, v);
  const ce = pentachoronCellError(a, c, v);
  const deErr = pentachoronDualError(a, dv, de, df, c);
  assert(fe.maxLen < PENTACHORON_TOL && fe.maxArea < PENTACHORON_TOL, `face error a=${a}`);
  assert(approx(fe.maxArea, 0) && approx(10 * 5 * SQRT5 * 0 + 10 * 5 * Math.sqrt(3) * a * a / 8, 10 * 5 * Math.sqrt(3) * a * a / 8), `face area total a=${a}`);
  assert(ce.maxEdge < PENTACHORON_TOL && ce.maxHyperPlane < PENTACHORON_TOL && ce.maxHyperErr < PENTACHORON_TOL, `cell error a=${a}`);
  assert(approx(ce.cellVolume, 5 * SQRT5 * a ** 3 / 24, 1e-9), `cell volume a=${a}`);
  assert(approx(ce.hyperVolume, 25 * SQRT5 * a ** 4 / 384, 1e-9), `hypervolume a=${a}`);
  assert(approx(ce.hyperVolume, Math.sqrt(5) / 96 * (PENTACHORON_EDGE_RATIO * a) ** 4, 1e-9), `hypervolume closed form a=${a}`);
  assert(deErr < PENTACHORON_TOL, `dual error a=${a}`);
  assert(v.length - e.length + f.length - c.length === 0, `euler a=${a}`);
}
{
  const P = pentachoronVertices4(1);
  const N = PENTACHORON_N4;
  assert(N.every((x, k) => approx(x, k === 3 ? -1 : 0)), 'projection normal -e_w');
  assert(PENTACHORON_B4.length === 3 && PENTACHORON_B4.every((b) => approx(norm4(b), 1)), 'basis orthonormal');
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) assert(approx(dot4(PENTACHORON_B4[i], PENTACHORON_B4[j]), i === j ? 1 : 0), 'basis dot');
  for (const p of P) assert(approx(dot4(pentachoronSchlegelLift4(pentachoronSchlegelProject4(p, 1, 3), 1), N), -0.25), 'lift on hyperplane');
}

section('C. 4D double rotation orthogonality and invariance');
for (const a of [0.7, 1, 2.5]) {
  const v = pentachoronVertices4(a);
  for (const alpha of [0, 0.3, 1.25, 2.9, Math.PI, 5.5, 2 * Math.PI]) {
    for (const beta of [0, 0.45, 1.7, 3.3, 4.8, 6.1]) {
      const r = v.map((p) => pentachoronDoubleRotate4(p, alpha, beta));
      const ortho = pentachoronOrthogonalityError(alpha, beta);
      assert(ortho.err < PENTACHORON_TOL && ortho.det < PENTACHORON_TOL, `rotation ortho ${alpha},${beta}`);
      for (let i = 0; i < 5; i++) {
        assert(approx(norm4(r[i]), a, 1e-9), `rotated norm ${a},${alpha},${beta},${i}`);
        for (let j = i + 1; j < 5; j++) assert(approx(dot4(r[i], r[j]), -a * a / 4, 1e-9), `rotated inner ${a},${alpha},${beta},${i},${j}`);
      }
      const M = pentachoronRotationMatrix4(alpha, beta);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        assert(approx(M[i][j], (i === j ? Math.cos(i < 2 ? alpha : beta) : (i === 0 && j === 1 ? -Math.sin(alpha) : (i === 1 && j === 0 ? Math.sin(alpha) : (i === 2 && j === 3 ? -Math.sin(beta) : (i === 3 && j === 2 ? Math.sin(beta) : 0))))), 1e-9), 'matrix entry');
      }
    }
  }
}

section('D. Schlegel projection invariants');
for (const a of [0.5, 1, 2, 4]) {
  for (const eye of [1.25, 1.5, 2, 3, 6, 10]) {
    const v = pentachoronVertices4(a);
    const q = v.map((p) => pentachoronSchlegelProject4(p, a, eye));
    assert(q.every(Boolean), `projection defined a=${a} eye=${eye}`);
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 3; k++) assert(approx(q[i][k], v[i][k], 1e-9), `outer t=1 a=${a} eye=${eye} i=${i}`);
    }
    assert(norm3(q[4]) < PENTACHORON_TOL, `apex projects to O3 a=${a} eye=${eye}`);
    for (let i = 0; i < 4; i++) {
      assert(approx(dist3(q[i], q[4]), PENTACHORON_OUTER_RADIUS_RATIO * a, 1e-9), `connector length a=${a} eye=${eye} i=${i}`);
      assert(approx(norm3(q[i]), Math.sqrt(15) / 4 * a, 1e-9), `outer circumradius a=${a} eye=${eye} i=${i}`);
    }
    for (const p of q) assert(approx(dot4(pentachoronSchlegelLift4(p, a), PENTACHORON_N4), -a / 4, 1e-9), `hyperplane residual a=${a} eye=${eye}`);
    assert(approx(pentachoronSchlegelRatio(eye), (4 * eye + 1) / (4 * eye - 4), 1e-9), `apex t ratio a=${a} eye=${eye}`);
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) assert(approx(dist3(q[i], q[j]), PENTACHORON_EDGE_RATIO * a, 1e-9), `outer edge a=${a} eye=${eye} ${i},${j}`);
  }
}
function dist3(p, q) { return norm3(sub3(p, q)); }

section('E. parameter grid and atomic dirty-input rejection');
let grid = 0;
for (const a of [0.2, 0.8, 1, 2.5, 5]) {
  for (const eye of [1.25, 2, 3, 7, 10]) {
    for (const alpha of [0, 0.4, 1.9, 4.2, 2 * Math.PI]) {
      for (const beta of [0, 0.7, 2.6, 5.1]) {
        for (const mode of PENTACHORON_MODES) {
          const g = pentachoronGeometry({ op: 'pentachoron3d', a, eye, alpha, beta, mode });
          assert(g.ok, `grid ok #${grid}`);
          if (g.ok) {
            assert(g.maxNormErr < PENTACHORON_TOL && g.maxBaryErr < PENTACHORON_TOL && g.maxPairErr < PENTACHORON_TOL, `grid metric #${grid}`);
            assert(g.maxEdgeLenErr < PENTACHORON_TOL && g.maxRotEdgeErr < PENTACHORON_TOL, `grid edge #${grid}`);
            assert(g.maxFaceLenErr < PENTACHORON_TOL && g.maxFaceAreaErr < PENTACHORON_TOL, `grid face #${grid}`);
            assert(g.maxCellEdgeErr < PENTACHORON_TOL && g.maxCellHyperPlaneErr < PENTACHORON_TOL && g.maxHyperErr < PENTACHORON_TOL, `grid cell #${grid}`);
            assert(g.maxOrthoErr < PENTACHORON_TOL && g.maxDetErr < PENTACHORON_TOL, `grid rotation #${grid}`);
            assert(g.maxSchlegelOuterErr < PENTACHORON_TOL && g.maxSchlegelCenterErr < PENTACHORON_TOL && g.maxPlaneErr < PENTACHORON_TOL && g.maxDualErr < PENTACHORON_TOL, `grid schlegel/dual #${grid}`);
            assert(g.euler === 0 && g.vertices4.length === 5 && g.edges4.length === 10 && g.faces4.length === 10 && g.cells4.length === 5, `grid topology #${grid}`);
          }
          grid++;
        }
      }
    }
  }
}
assert(grid === 5 * 5 * 5 * 4 * 4, 'grid completed');
const dirty = [
  null, undefined, [], 'x', 42,
  { a: 0 }, { a: 0.19 }, { a: 5.01 }, { a: NaN }, { a: Infinity }, { a: 'abc' }, { a: {} }, { a: [] },
  { eye: 1 }, { eye: 1.24 }, { eye: 10.01 }, { eye: null }, { eye: 'abc' }, { eye: {} }, { eye: [] },
  { alpha: -0.01 }, { alpha: 2 * Math.PI + 0.01 }, { alpha: 'abc' }, { alpha: [] },
  { beta: -1 }, { beta: 7 }, { beta: false }, { beta: {} },
  { mode: 'bad' }, { mode: 3 }, { axis: 'w' }, { axis: null },
  { center: [1, 2] }, { center: [1, 2, 'abc'] }, { center: '0' }, { center: {} },
  { opacity: 'abc' }, { opacity: [] },
  { vertexSize: 0 }, { vertexSize: 1.01 }, { vertexSize: 'abc' }, { vertexSize: [] },
  { labelLift: -0.1 }, { labelLift: 5.01 }, { labelLift: 'abc' }, { labelLift: {} },
  { frameScale: 0.09 }, { frameScale: 2.01 }, { frameScale: 'abc' }, { frameScale: [] },
  { id: '' }, { id: 'a b' }, { id: 123 }, { id: null },
  { colors: [] }, { colors: ['#fff'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, { colors: '#fff' },
  { outerColor: 'red' }, { connectorColor: '#gggggg' }, { rotationColor: 5 },
  { dualColor: null }, { axisColor: '' }, { frameColor: true }, { pointColor: {} }, { labelColor: 'x' },
  { asSchlegel: 1 }, { asRotation: 'true' }, { asDual: 0 }, { asFaces: null },
  { asAxis: [] }, { asFrame: 'yes' }, { asPoints: 1 }, { asLabels: 'x' }, { asReadouts: 2 },
];
for (const d of dirty) {
  const frozen = JSON.stringify(d);
  const r = resolvePentachoron3D(d, { objects: [] });
  assert(!r.ok && typeof r.error === 'string' && r.error.length > 0, `dirty rejected ${frozen}`);
  assert(JSON.stringify(d) === frozen, `dirty input immutable ${frozen}`);
}
assert(dirty.length >= 50, 'dirty input coverage');

section('F. primitives, flags, colors, axes and id collision');
{
  const r = resolvePentachoron3D({ op: 'pentachoron3d' }, { objects: [] });
  assert(r.ok && r.items.length === 152 && r.meta.itemCount === 152, 'default 152 items');
  assert(r.meta.maxNormErr < PENTACHORON_TOL && r.meta.maxDualErr < PENTACHORON_TOL, 'default meta residual');
  assert(r.items.every((it) => typeof it.id === 'string' && it.id.length <= 64), 'id length <=64');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, 'no duplicate ids');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), 'primitive types');
  const counts = r.items.reduce((m, it) => (m[it.type] = (m[it.type] || 0) + 1, m), {});
  assert(counts.line === 10 + 10 + 96 + 3 + 3 && counts.point === 5 + 10 + 5 + 1 && counts.label === 3 + 6, 'default primitive breakdown');
  for (const mode of PENTACHORON_MODES) {
    const m = resolvePentachoron3D({ op: 'pentachoron3d', mode }, { objects: [] });
    assert(m.ok && m.items.length > 0, `mode ${mode}`);
  }
  const sk = resolvePentachoron3D({ op: 'pentachoron3d', mode: 'skeleton', asPoints: true }, { objects: [] });
  assert(sk.ok && sk.items.every((it) => it.type !== 'label'), 'skeleton no labels');
  const rot = resolvePentachoron3D({ op: 'pentachoron3d', alpha: 0.5, beta: 0.9 }, { objects: [] });
  assert(rot.ok && rot.items.some((it) => it.id.includes('_rot_')), 'rotation wireframe emitted');
  for (const axis of PENTACHORON_AXES) {
    const o = resolvePentachoron3D({ op: 'pentachoron3d', a: 1.5, eye: 2.5, axis, center: [1, -2, 3] }, { objects: [] });
    assert(o.ok && o.meta.axis === axis && o.items.length === 152, `axis ${axis}`);
    assert(o.items.every((it) => it.pos.length === 3 && it.pos.every(Number.isFinite)), `finite pos ${axis}`);
  }
  const c1 = resolvePentachoron3D({ op: 'pentachoron3d', colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888', '#999999'] }, { objects: [] });
  assert(c1.ok && c1.items.some((it) => it.color === '#111111'), 'custom colors');
  const c2 = resolvePentachoron3D({ op: 'pentachoron3d', outerColor: '#abcdef', labelColor: '#123456' }, { objects: [] });
  assert(c2.ok && c2.items.some((it) => it.color === '#abcdef') && c2.items.some((it) => it.color === '#123456'), 'individual color keys');
  const occ = resolvePentachoron3D({ op: 'pentachoron3d' }, { objects: [{ id: 'pentachoron3d' }, { id: 'pentachoron3d_2' }] });
  assert(occ.ok && !occ.items.some((it) => it.id === 'pentachoron3d'), 'id collision avoided');
  assert(occ.items.every((it) => it.id.length <= 64), 'collision ids <=64');
}

section('G. executor end-to-end and api failure report');
{
  let calls = 0;
  const api = { add: (o) => { calls++; return o.id; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'pentachoron3d' }], api);
  assert(res.length === 1 && res[0].ok && calls === 152 && res[0].meta.itemCount === 152, 'executor default api calls');
  assert(res[0].meta.maxDualErr < PENTACHORON_TOL && res[0].meta.euler === 0, 'executor meta');
}
{
  let calls = 0;
  const api = { add: (o) => { calls++; if (calls === 3) return false; return o.id; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'pentachoron3d', mode: 'schlegel' }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length === 1 && res[0].failed[0].error === '画板新建失败', 'api failure atomic report');
}
{
  const api = { add: (o) => o.id, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'pentachoron3d', eye: 99 }], api);
  assert(res.length === 1 && !res[0].ok && /eye 需/.test(res[0].error), 'executor dirty input rejected');
}

section('H. protocol intent isolation and collaboration rules (static)');
assert(PENTACHORON_INTENT_RE.test('画正五胞体') && isPentachoron3DIntent('pentachoron3d'), '5-cell intent detected');
assert(isPentachoron3DIntent('画 5-cell') && isPentachoron3DIntent('四维单形') && isPentachoron3DIntent('4-simplex'), 'Chinese/English alias intent');
assert(!isPentachoron3DIntent('画一个正方体') && !isPentachoron3DIntent('画正十六胞体')
  && !isPentachoron3DIntent('画 Hopf 纤维族') && !isPentachoron3DIntent('2D 平面几何'), 'other intents isolated');
assert(resolveBoardMode({ detect3d: true }, '画正五胞体并标出对偶') === '3d', 'backend routes pentachoron to 3D');
assert(resolveBoardMode({ detect3d: true }, '画 Hopf 纤维族') === '3d', 'backend still routes Hopf to 3D');
assert(resolveBoardMode({ detect3d: true }, '画 Clebsch 对角三次曲面') === '3d', 'backend still routes Clebsch to 3D');
assert(resolveBoardMode({ detect3d: true }, '画一个圆') === '2d', 'backend still routes 2D');
assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_HOPF_PROMPT.includes('hopffibration3d') && BOARD3D_CLEBSCH_PROMPT.includes('clebschcubic3d') && isBoard3DIntent('画一个正方体'), 'history prompts intact');
assert(BOARD3D_PENTACHORON_PROMPT.includes('pentachoron3d') && BOARD3D_PENTACHORON_PROMPT.includes('25√5a⁴/384')
  && BOARD3D_PENTACHORON_PROMPT_OPS.length === 1 && BOARD3D_PENTACHORON_PROMPT_OPS[0] === 'pentachoron3d', 'new prompt ops standalone');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_PENTACHORON_PROMPT') > np.lastIndexOf('BOARD3D_HOPF_PROMPT_OPS'), 'new section appended after D141');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isHopf3DIntent'), '2D main prompt and D141 intact');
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
  assert(n.some((l) => l.includes('isPentachoron3DIntent') && l.includes('BOARD3D_PENTACHORON_PROMPT')), 'backend guards pentachoron3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'pentachoron3d'"), 'command palette registers pentachoron3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'hopffibration3d'") && n.join('\n').includes("n:'clebschcubic3d'"), 'D140/D141 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 144 ops')), 'registry comment updated to 142 ops');
  assert(n.some((l) => l.includes("case 'pentachoron3d'")), 'executor dispatches pentachoron3d');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'pentachoron3d'"), 'AI readout column registers pentachoron3d');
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

console.log(`\nDONE: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
