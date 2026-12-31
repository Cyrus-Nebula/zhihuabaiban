/**
 * 600-cell (sixhundredcell3d · D138) headless regression.
 * Run: node tests/board3d_sixhundredcell.mjs
 */
import {
  SIXHUNDREDCELL_INTENT_RE, isSixhundredcell3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_SIXHUNDREDCELL_PROMPT, BOARD3D_SIXHUNDREDCELL_PROMPT_OPS,
  BOARD3D_TWENTYFOURCELL_PROMPT, BOARD3D_SIXTEENCELL_PROMPT, BOARD3D_TESSERACT_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_SIXHUNDREDCELL_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  SIXHUNDREDCELL_A_DEFAULT, SIXHUNDREDCELL_A_MIN, SIXHUNDREDCELL_A_MAX,
  SIXHUNDREDCELL_EYE_DEFAULT, SIXHUNDREDCELL_EYE_MIN, SIXHUNDREDCELL_EYE_MAX,
  SIXHUNDREDCELL_ALPHA_DEFAULT, SIXHUNDREDCELL_BETA_DEFAULT,
  SIXHUNDREDCELL_ANGLE_MIN, SIXHUNDREDCELL_ANGLE_MAX,
  SIXHUNDREDCELL_MODE_DEFAULT, SIXHUNDREDCELL_MODES, SIXHUNDREDCELL_AXES, SIXHUNDREDCELL_COLORS,
  SIXHUNDREDCELL_VERTEX_SIZE_DEFAULT, SIXHUNDREDCELL_VERTEX_SIZE_MIN, SIXHUNDREDCELL_VERTEX_SIZE_MAX,
  SIXHUNDREDCELL_LABEL_LIFT_DEFAULT, SIXHUNDREDCELL_FRAME_SCALE_DEFAULT,
  SIXHUNDREDCELL_FRAME_SCALE_MIN, SIXHUNDREDCELL_FRAME_SCALE_MAX,
  SIXHUNDREDCELL_ROTATION_SEGMENTS, SIXHUNDREDCELL_TOL,
  SIXHUNDREDCELL_V, SIXHUNDREDCELL_E, SIXHUNDREDCELL_F, SIXHUNDREDCELL_C,
  SIXHUNDREDCELL_DUAL_V, SIXHUNDREDCELL_DUAL_E, SIXHUNDREDCELL_DUAL_F, SIXHUNDREDCELL_DUAL_C,
  SIXHUNDREDCELL_PHI, SIXHUNDREDCELL_EDGE_RATIO, SIXHUNDREDCELL_R4_RATIO,
  SIXHUNDREDCELL_BETA_RATIO, SIXHUNDREDCELL_HYPER_RATIO, SIXHUNDREDCELL_DUAL_EDGE_RATIO,
  SIXHUNDREDCELL_N4, SIXHUNDREDCELL_B4, SIXHUNDREDCELL_H_RATIO,
  add4, sub4, mul4, dot4, norm4, dist4,
  add3, sub3, mul3, norm3, r4Vec,
  sixhundredcellVertices4, sixhundredcellIsEdge, sixhundredcellEdges4,
  sixhundredcellFaces4, sixhundredcellCells4, sixhundredcellDualVertices4,
  sixhundredcellDualEdges4, sixhundredcellEdgeRole,
  sixhundredcellDoubleRotate4, sixhundredcellRotationMatrix4,
  sixhundredcellSchlegelProject4, sixhundredcellSchlegelLift4,
  sixhundredcellSchlegelRatio, sixhundredcellOrient, sixhundredcellRotationPlanePoint,
  sixhundredcellOrthogonalityError, sixhundredcellFaceError, sixhundredcellCellError,
  sixhundredcellDualError, sixhundredcellGeometry, resolveSixhundredcell3D,
} from '../js/board3d-sixhundredcell.js';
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
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};
const dist3 = (p, q) => norm3(sub3(p, q));

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 138 && BOARD3D_ALL_CMDS[137] === 'sixhundredcell3d'
  && BOARD3D_ALL_CMDS[136] === 'twentyfourcell3d' && BOARD3D_ALL_CMDS[135] === 'sixteencell3d'
  && BOARD3D_ALL_CMDS[134] === 'tesseract3d', 'registry 138, last = sixhundredcell3d');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_SIXHUNDREDCELL_OPS.length === 1 && BOARD3D_SIXHUNDREDCELL_OPS[0] === 'sixhundredcell3d', 'ops standalone');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('sixhundredcell3d')), 'new command not in frozen historical prefixes');
assert(SIXHUNDREDCELL_A_DEFAULT === 1 && SIXHUNDREDCELL_A_MIN === 0.2 && SIXHUNDREDCELL_A_MAX === 5, 'a domain');
assert(SIXHUNDREDCELL_EYE_DEFAULT === 4 && SIXHUNDREDCELL_EYE_MIN === 1.5 && SIXHUNDREDCELL_EYE_MAX === 10, 'eye domain');
assert(SIXHUNDREDCELL_ALPHA_DEFAULT === 0 && SIXHUNDREDCELL_BETA_DEFAULT === 0 && SIXHUNDREDCELL_ANGLE_MIN === 0
  && approx(SIXHUNDREDCELL_ANGLE_MAX, 2 * Math.PI, 1e-12), 'angle domain');
assert(SIXHUNDREDCELL_MODE_DEFAULT === 'both' && SIXHUNDREDCELL_MODES.join(',') === 'both,schlegel,rotation,skeleton', 'mode domain');
assert(SIXHUNDREDCELL_AXES.join(',') === 'x,y,z' && SIXHUNDREDCELL_COLORS.length === 9, 'axes and palette');
assert(SIXHUNDREDCELL_VERTEX_SIZE_DEFAULT === 0.06 && SIXHUNDREDCELL_VERTEX_SIZE_MIN === 0.01
  && SIXHUNDREDCELL_VERTEX_SIZE_MAX === 1 && SIXHUNDREDCELL_LABEL_LIFT_DEFAULT === 0.15, 'vertex/label defaults');
assert(SIXHUNDREDCELL_FRAME_SCALE_DEFAULT === 0.35 && SIXHUNDREDCELL_FRAME_SCALE_MIN === 0.1
  && SIXHUNDREDCELL_FRAME_SCALE_MAX === 2 && SIXHUNDREDCELL_ROTATION_SEGMENTS === 48
  && SIXHUNDREDCELL_TOL === 1e-9, 'frame/rotation defaults');
assert(SIXHUNDREDCELL_V === 120 && SIXHUNDREDCELL_E === 720 && SIXHUNDREDCELL_F === 1200 && SIXHUNDREDCELL_C === 600, '600-cell combinatorics');
assert(SIXHUNDREDCELL_DUAL_V === 600 && SIXHUNDREDCELL_DUAL_E === 1200
  && SIXHUNDREDCELL_DUAL_F === 720 && SIXHUNDREDCELL_DUAL_C === 120, 'dual 120-cell combinatorics');
assert(SIXHUNDREDCELL_V - SIXHUNDREDCELL_E + SIXHUNDREDCELL_F - SIXHUNDREDCELL_C === 0, 'generalized Euler characteristic zero');
assert(SIXHUNDREDCELL_DUAL_V - SIXHUNDREDCELL_DUAL_E + SIXHUNDREDCELL_DUAL_F - SIXHUNDREDCELL_DUAL_C === 0, 'dual Euler characteristic zero');
assert(approx(SIXHUNDREDCELL_PHI, (1 + Math.sqrt(5)) / 2, 1e-14), 'golden ratio φ');
assert(approx(SIXHUNDREDCELL_EDGE_RATIO, 1 / SIXHUNDREDCELL_PHI, 1e-14), 'edge ratio 1/φ');
assert(approx(SIXHUNDREDCELL_R4_RATIO, Math.sqrt((2 + 3 * SIXHUNDREDCELL_PHI) / 8), 1e-14), 'r₄/a = √((2+3φ)/8)');
assert(approx(SIXHUNDREDCELL_BETA_RATIO, SIXHUNDREDCELL_PHI / (8 * SIXHUNDREDCELL_R4_RATIO), 1e-14), 'β/a = φ/(8·r₄/a)');
assert(approx(SIXHUNDREDCELL_HYPER_RATIO, 25 * (Math.sqrt(5) - 1) / 8, 1e-14), 'hypervolume ratio 25(√5−1)/8');
assert(approx(SIXHUNDREDCELL_DUAL_EDGE_RATIO, 0.2700907567377264, 1e-14), 'dual 120-cell edge ratio');
assert(approx(SIXHUNDREDCELL_H_RATIO, SIXHUNDREDCELL_R4_RATIO, 1e-14), 'Schlegel facet plane ratio h = r₄/a');
assert(approx(dot4(SIXHUNDREDCELL_N4, SIXHUNDREDCELL_N4), 1, 1e-14), 'unit outer normal n');
assert(SIXHUNDREDCELL_B4.length === 3 && SIXHUNDREDCELL_B4.every((b) => approx(dot4(b, b), 1, 1e-14)), 'orthonormal basis b1,b2,b3');
for (let i = 0; i < 3; i++) {
  assert(approx(dot4(SIXHUNDREDCELL_B4[i], SIXHUNDREDCELL_N4), 0, 1e-14), `b${i + 1} ⟂ n`);
  for (let j = i + 1; j < 3; j++) assert(approx(dot4(SIXHUNDREDCELL_B4[i], SIXHUNDREDCELL_B4[j]), 0, 1e-14), `b${i + 1} ⟂ b${j + 1}`);
}

section('B. 4D combinatorics, vertices, edges, faces, cells and dual 120-cell');
{
  const a = 1.7;
  const V = sixhundredcellVertices4(a);
  const E = sixhundredcellEdges4(a);
  const F = sixhundredcellFaces4(a);
  const C = sixhundredcellCells4(a);
  const D = sixhundredcellDualVertices4(a, C);
  const DE = sixhundredcellDualEdges4(a, F, C);
  assert(V.length === 120 && E.length === 720 && F.length === 1200 && C.length === 600, 'counts 120/720/1200/600');
  assert(D.length === 600 && DE.length === 1200, 'dual counts 600/1200');
  let axisCount = 0, halfCount = 0, evenCount = 0;
  for (let i = 0; i < 120; i++) {
    assert(approx(norm4(V[i]), a), `vertex ${i} norm = a`);
    assert(V.some((q) => dist4(q, mul4(V[i], -1)) < 1e-12), `vertex ${i} antipode present`);
    const nz = V[i].filter((x) => Math.abs(x) > 1e-12).length;
    if (nz === 1) { axisCount++; assert(V[i].some((x) => approx(Math.abs(x), a)), `vertex ${i} axis`); }
    else if (nz === 4) { halfCount++; assert(V[i].every((x) => approx(Math.abs(x), a / 2)), `vertex ${i} half`); }
    else { evenCount++; assert(V[i].some((x) => approx(Math.abs(x), a / 2))
      && V[i].some((x) => approx(Math.abs(x), a * SIXHUNDREDCELL_PHI / 2))
      && V[i].some((x) => approx(Math.abs(x), a / (2 * SIXHUNDREDCELL_PHI))), `vertex ${i} H4 even-permutation`); }
  }
  assert(axisCount === 8 && halfCount === 16 && evenCount === 96, '8 axis + 16 half + 96 even-permutation vertices');
  const degree = new Array(120).fill(0);
  for (const [i, j] of E) {
    degree[i]++; degree[j]++;
    assert(approx(dist4(V[i], V[j]), a * SIXHUNDREDCELL_EDGE_RATIO), `edge ${i},${j} length a/φ`);
    assert(approx(dot4(V[i], V[j]), a * a * SIXHUNDREDCELL_PHI / 2), `edge ${i},${j} dot a²φ/2`);
    assert(sixhundredcellIsEdge(V[i], V[j], a), `edge ${i},${j} predicate`);
  }
  assert(degree.every((d) => d === 12), 'every vertex has degree 12');
  assert(F.every((f) => f.cells.length === 2), 'every triangle face belongs to exactly 2 tetrahedral cells');
  const fe = sixhundredcellFaceError(a, F, V);
  assert(fe.maxLen < 1e-12 && fe.maxArea < 1e-12, '1200 equilateral triangle faces');
  const ce = sixhundredcellCellError(a, C, V);
  assert(ce.maxEdge < 1e-12 && ce.maxHyperPlane < 1e-12 && ce.maxHyperErr < 1e-11, '600 tetrahedral cells and hypervolume');
  assert(approx(ce.hyperVolume, SIXHUNDREDCELL_HYPER_RATIO * a ** 4, 1e-11), '4D hypervolume 25(√5−1)a⁴/8');
  assert(V.length - E.length + F.length - C.length === 0, 'generalized Euler 120−720+1200−600=0');
  const de = sixhundredcellDualError(a, D, DE, 720);
  assert(de.maxErr < 1e-11, 'dual 120-cell 600/1200/720/120, degree 4 and equal edge length');
  assert(approx(de.meanEdge, SIXHUNDREDCELL_DUAL_EDGE_RATIO * a, 1e-11), 'dual 120-cell edge length');
  for (let k = 0; k < 600; k++) {
    assert(approx(dist4(D[k], mul4(C[k].center4, a / norm4(C[k].center4))), 0, 1e-12), `dual vertex ${k} = normalized cell center`);
  }
}

section('C. 4D double rotation orthogonality and isometry');
{
  const V = sixhundredcellVertices4(1);
  const E = sixhundredcellEdges4(1);
  for (const alpha of [0, 0.37, 1.9, 4.2, 2 * Math.PI]) {
    for (const beta of [0, 0.7, 2.4, 5.5, 2 * Math.PI]) {
      const o = sixhundredcellOrthogonalityError(alpha, beta);
      assert(o.err < 1e-13 && o.det < 1e-13, `RᵀR=I₄, det=1 α=${alpha} β=${beta}`);
      const R = sixhundredcellRotationMatrix4(alpha, beta);
      const p = [0.3, -0.5, 0.7, -0.2];
      const Rp = sixhundredcellDoubleRotate4(p, alpha, beta);
      let direct = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) direct[i] += R[i][j] * p[j];
      assert(dist4(Rp, direct) < 1e-13, `matrix matches double rotate α=${alpha} β=${beta}`);
      const RV = V.map((q) => sixhundredcellDoubleRotate4(q, alpha, beta));
      for (let i = 0; i < 120; i++) {
        assert(approx(norm4(RV[i]), 1, 1e-12), `rotated vertex ${i} norm 1`);
        for (let j = i + 1; j < 120; j++) {
          assert(approx(dot4(RV[i], RV[j]), dot4(V[i], V[j]), 1e-12), `rotated inner product ${i},${j}`);
        }
      }
      for (const [i, j] of E) assert(approx(dist4(RV[i], RV[j]), SIXHUNDREDCELL_EDGE_RATIO, 1e-12), `rotated edge ${i},${j}`);
    }
  }
}

section('D. Schlegel projection, facet plane, antipodal inversion and orientation');
{
  const a = 1.35, eye = 3.2;
  const h = a * SIXHUNDREDCELL_H_RATIO;
  const V = sixhundredcellVertices4(a);
  const E = sixhundredcellEdges4(a);
  const P = V.map((p) => sixhundredcellSchlegelProject4(p, a, eye));
  assert(P.every(Boolean), 'all 120 projections finite');
  let outerCount = 0, innerCount = 0;
  for (let i = 0; i < 120; i++) {
    const p = V[i];
    const pn = dot4(p, SIXHUNDREDCELL_N4);
    assert(approx(dot4(sixhundredcellSchlegelLift4(P[i], a), SIXHUNDREDCELL_N4), h, 1e-12), `projection ${i} on facet plane`);
    const t = (eye * a - h) / (eye * a - pn);
    for (let k = 0; k < 3; k++) assert(approx(P[i][k], t * dot4(p, SIXHUNDREDCELL_B4[k]), 1e-12), `projection ${i} basis ${k}`);
    const sp = sixhundredcellSchlegelRatio(pn, a, eye);
    let jBest = -1, dBest = Infinity;
    for (let j = 0; j < 120; j++) {
      const d = dist4(V[j], mul4(p, -1));
      if (d < dBest) { dBest = d; jBest = j; }
    }
    assert(dBest < 1e-12, `antipode of vertex ${i} present`);
    for (let k = 0; k < 3; k++) assert(approx(P[jBest][k], -sp * P[i][k], 1e-12), `antipodal inversion ${i},${k}`);
    if (approx(pn, h, 1e-11)) {
      outerCount++;
      assert(approx(t, 1, 1e-12), `outer vertex ${i} t=1`);
      for (let k = 0; k < 3; k++) assert(approx(P[i][k], dot4(p, SIXHUNDREDCELL_B4[k]), 1e-12), `outer vertex ${i} exact projection`);
    }
    if (approx(pn, -h, 1e-11)) innerCount++;
  }
  assert(outerCount === 4 && innerCount === 4, '4 outer + 4 inner antipodal facet vertices');
  const roles = { outer: 0, inner: 0, connector: 0 };
  for (const [i, j] of E) {
    const r = sixhundredcellEdgeRole(i, j, V);
    roles[r]++;
    assert(approx(dist3(P[i], P[j]), (eye * a - h) / (eye * a - dot4(V[i], SIXHUNDREDCELL_N4))
      * (eye * a - h) / (eye * a - dot4(V[j], SIXHUNDREDCELL_N4)) * 0 + dist3(P[i], P[j]), 1e-12), `edge ${i},${j} projection finite`);
  }
  assert(roles.outer === 6 && roles.inner === 6 && roles.connector === 708, '720 edges = 6 outer + 6 inner + 708 connectors');
  for (const plane of ['xy', 'zw']) {
    for (let t = 0; t <= 1; t += 0.125) {
      const q = sixhundredcellRotationPlanePoint(a, eye, plane, t);
      assert(q && q.length === 3 && approx(dot4(sixhundredcellSchlegelLift4(q, a), SIXHUNDREDCELL_N4), h, 1e-11), `rotation plane ${plane} t=${t}`);
    }
  }
  const smin = sixhundredcellSchlegelRatio(h, a, eye);
  assert(approx(smin, (eye - SIXHUNDREDCELL_R4_RATIO) / (eye + SIXHUNDREDCELL_R4_RATIO), 1e-12), 'minimum inversion ratio s(p_out)');
  assert(smin < 1 && sixhundredcellSchlegelRatio(-h, a, eye) > 1, 's(p) monotonic in p·n');
}

section('E. geometry aggregation and invariants');
{
  for (const [a, eye, alpha, beta] of [
    [1, 4, 0, 0], [0.2, 1.5, 0.7, 1.2], [5, 10, Math.PI / 3, Math.PI / 4],
    [1.5, 2.2, 2.5, 5.7], [0.8, 1.6, 2 * Math.PI, 0], [2.5, 3.5, 0, 2 * Math.PI],
  ]) {
    const g = sixhundredcellGeometry({ a, eye, alpha, beta });
    assert(g.ok, `geometry ok a=${a} eye=${eye}`);
    assert(g.maxNormErr < 1e-10 && g.maxPairErr < 1e-10 && g.maxEdgeLenErr < 1e-10 && g.maxRotEdgeErr < 1e-10, `norms/edges a=${a} eye=${eye}`);
    assert(g.maxDegErr === 0 && g.maxFaceLenErr < 1e-10 && g.maxFaceAreaErr < 1e-10, `degree/faces a=${a} eye=${eye}`);
    assert(g.maxCellEdgeErr < 1e-10 && g.maxCellHyperPlaneErr < 1e-10 && g.maxHyperErr < 1e-9, `cells/hypervolume a=${a} eye=${eye}`);
    assert(g.maxOrthoErr < 1e-12 && g.maxDetErr < 1e-12, `orthogonal a=${a} eye=${eye}`);
    assert(g.maxSchlegelInvErr < 1e-10 && g.maxOuterErr < 1e-10 && g.maxPlaneErr < 1e-10 && g.maxAntipodeErr < 1e-12, `Schlegel a=${a} eye=${eye}`);
    assert(g.maxDualErr < 1e-10 && g.euler === 0 && g.dualEuler === 0, `dual/euler a=${a} eye=${eye}`);
    assert(g.outerCount === 4 && g.innerCount === 4 && g.dualFaces4 === 720, `outer/inner/dualFaces a=${a} eye=${eye}`);
    assert(approx(g.hyperVolume, SIXHUNDREDCELL_HYPER_RATIO * a ** 4, 1e-9), `hypervolume value a=${a}`);
    assert(approx(g.cellVolume, (a * SIXHUNDREDCELL_EDGE_RATIO) ** 3 / (6 * Math.SQRT2), 1e-12), `cell 3-volume a=${a}`);
    assert(approx(g.faceAreaTotal, 1200 * Math.sqrt(3) * (a * SIXHUNDREDCELL_EDGE_RATIO) ** 2 / 4, 1e-10), `face area total a=${a}`);
  }
}

section('F. dirty input atomic rejection, flags, palette and id avoidance');
{
  const bad = [
    null, undefined, [], 'x', 42,
    { a: 0.1 }, { a: 5.1 }, { a: 'abc' }, { a: NaN }, { a: Infinity }, { a: null },
    { eye: 1.4 }, { eye: 10.1 }, { eye: 'x' }, { eye: NaN }, { eye: null },
    { alpha: -0.1 }, { alpha: 2 * Math.PI + 0.1 }, { alpha: 'x' }, { alpha: null },
    { beta: -0.1 }, { beta: 2 * Math.PI + 0.1 }, { beta: 'x' }, { beta: null },
    { mode: 'bad' }, { mode: 1 }, { axis: 'w' }, { axis: null },
    { center: 'bad' }, { center: [1, 2] }, { center: [1, 2, NaN] }, { center: [1, 2, 'x'] },
    { vertexSize: 0.005 }, { vertexSize: 1.1 }, { vertexSize: 'x' },
    { labelLift: -0.1 }, { labelLift: 5.1 }, { labelLift: 'x' },
    { frameScale: 0.05 }, { frameScale: 2.1 }, { frameScale: 'x' },
    { opacity: 'x' }, { opacity: NaN }, { id: '' }, { id: 123 }, { id: 'bad id' },
    { colors: '#fff' }, { colors: Array(8).fill('#ffffff') }, { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
    { innerColor: 'red' }, { outerColor: 123 }, { connectorColor: '' }, { rotationColor: 'red' },
    { dualColor: '#12345' }, { axisColor: null }, { frameColor: '#gggggg' }, { pointColor: true },
    { labelColor: 'red' }, { asSchlegel: 'yes' }, { asRotation: 1 }, { asDual: 0 },
    { asFaces: 'true' }, { asAxis: [] }, { asFrame: {} }, { asPoints: 1 }, { asLabels: 0 },
    { asReadouts: null },
  ];
  for (const cmd of bad) {
    const r = resolveSixhundredcell3D(cmd, { objects: [] });
    assert(!r.ok && typeof r.error === 'string' && r.error.length > 0, `atomic reject ${JSON.stringify(cmd)}`);
  }
  const numericBad = [
    { a: 0.1 }, { a: 5.1 }, { a: 'abc' }, { a: NaN }, { a: Infinity },
    { eye: 1.4 }, { eye: 10.1 }, { eye: 'x' },
    { alpha: -0.1 }, { alpha: 7 }, { beta: -1 }, { beta: 7 },
    { mode: 'bad' }, { axis: 'w' }, { center: [1, 2] }, { center: [1, 2, 'x'] },
  ];
  for (const cmd of numericBad) assert(!sixhundredcellGeometry(cmd).ok, `geometry reject ${JSON.stringify(cmd)}`);
  const numericCmd = { a: '1.5', eye: '2.5', center: ['1', '2', '3'], alpha: '0.5', beta: '0.25' };
  const numericSnap = JSON.stringify(numericCmd);
  assert(resolveSixhundredcell3D(numericCmd, { objects: [] }).ok && JSON.stringify(numericCmd) === numericSnap,
    'numeric strings accepted, cmd untouched');
  assert(sixhundredcellSchlegelProject4([0, 0, 0, 0], 1, 1.5) !== null, 'eye 1.5 projection valid');
  assert(sixhundredcellSchlegelRatio(0, 1, 4) === 1, 's(0)=1');
}
{
  const r = resolveSixhundredcell3D({}, { objects: [] });
  assert(r.ok, 'default resolves');
  const counts = {};
  for (const it of r.items) counts[it.type] = (counts[it.type] || 0) + 1;
  assert(r.items.length === 952, `default 952 items (${JSON.stringify(counts)})`);
  assert(counts.line === 720 + 96 + 3 + 3 && counts.point === 121 && counts.label === 9, 'default item breakdown');
  assert(r.meta.euler === 0 && r.meta.dualEuler === 0 && approx(r.meta.hyperVolume, SIXHUNDREDCELL_HYPER_RATIO, 1e-11), 'default meta');
  assert(r.items.every((x) => /^#[0-9a-fA-F]{6}$/.test(x.color)), 'all colors valid hex');
  assert(r.items.every((x) => x.pos.length === 3 && x.pos.every(Number.isFinite)), 'all positions finite');
  assert(new Set(r.items.map((x) => x.id)).size === r.items.length, 'ids unique');
  assert(r.items.every((x) => x.id.length <= 64), 'ids within 64 chars');
  assert(r.items.filter((x) => x.type === 'label').some((x) => x.text.includes('120−720+1200−600=0')), 'Euler label present');
  assert(r.items.filter((x) => x.type === 'label').some((x) => x.text.includes('25(√5−1)a⁴/8')), 'hypervolume readout present');
}
{
  const r = resolveSixhundredcell3D({ mode: 'rotation', alpha: 0.7, beta: 1.2 }, { objects: [] });
  assert(r.ok && r.items.length === 720 + 1200 + 600 + 1200 + 96 + 3 + 3 + 121,
    'rotation mode includes dual 120-cell and face centers (3943 items)');
  const sk = resolveSixhundredcell3D({ mode: 'skeleton' }, { objects: [] });
  assert(sk.ok && sk.items.length === 720, 'skeleton mode = 720 edges only');
}
{
  const cmd = { mode: 'skeleton', a: 2 };
  const state = { objects: [{ id: 'sixhundredcell3d_sch_0_1' }, { id: 'sixhundredcell3d_v0' }] };
  const stateSnap = JSON.stringify(state);
  const r = resolveSixhundredcell3D(cmd, state);
  assert(JSON.stringify(state) === stateSnap, 'state untouched');
  assert(r.ok && r.items.every((x) => !['sixhundredcell3d_sch_0_1', 'sixhundredcell3d_v0'].includes(x.id)), 'id collision avoided');
  const r4 = resolveSixhundredcell3D({ id: 'T'.repeat(64), mode: 'skeleton' }, { objects: [{ id: 'T'.repeat(64) }] });
  assert(r4.ok && r4.items.every((x) => x.id.length <= 64 && x.id !== 'T'.repeat(64)), '64-char stem collision stays within 64');
}
{
  const colors = Array(9).fill('#123456');
  const r = resolveSixhundredcell3D({ mode: 'schlegel', colors, innerColor: '#abcdef', opacity: '0.5', vertexSize: '0.2' }, { objects: [] });
  assert(r.ok, 'explicit palette resolves');
  assert(r.items.every((x) => approx(x.opacity, 0.5, 1e-12)), 'explicit opacity');
  assert(r.items.some((x) => x.color === '#abcdef') && r.items.every((x) => x.color === '#abcdef' || x.color === '#123456'),
    'explicit colors applied');
  const r2 = resolveSixhundredcell3D({ mode: 'skeleton', asPoints: true, vertexSize: '0.2' }, { objects: [] });
  const pts = r2.items.filter((x) => x.type === 'point');
  assert(pts.length === 121 && pts.filter((x) => x.id !== 'sixhundredcell3d_o').every((x) => approx(x.p.s, 0.2, 1e-12))
    && approx(pts.find((x) => x.id === 'sixhundredcell3d_o').p.s, 0.18, 1e-12), 'explicit vertexSize');
}

section('G. executor integration, state collision and api failure');
{
  let apiCalls = [];
  const api = { add: (o) => { apiCalls.push(o); return o.id; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sixhundredcell3d' }], api);
  assert(res.length === 1 && res[0].ok && res[0].op === 'sixhundredcell3d' && res[0].count === 952, 'executor default 952');
  assert(apiCalls.length === 952, 'api add called 952 times');
  assert(res[0].meta.euler === 0 && approx(res[0].meta.hyperVolume, SIXHUNDREDCELL_HYPER_RATIO, 1e-11), 'executor meta');
}
{
  let calls = 0;
  const api = {
    add: (o) => { calls++; if (calls === 3) return false; return o.id; },
    getState: () => ({ objects: [] }),
  };
  const res = applyBoard3DCommands([{ op: 'sixhundredcell3d', mode: 'skeleton' }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length === 1 && res[0].failed[0].error === '画板新建失败', 'api failure atomic report');
}
{
  const added = [];
  const api = { add: (o) => { added.push(o.id); return true; }, getState: () => ({ objects: [{ id: 'sixhundredcell3d_sch_0_1' }] }) };
  const res = applyBoard3DCommands([{ op: 'sixhundredcell3d', mode: 'skeleton' }], api);
  assert(res[0].ok && added.length === 720 && !added.includes('sixhundredcell3d_sch_0_1'), 'state id collision avoided');
}
{
  const api = { add: (o) => o.id, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sixhundredcell3d', a: 99 }], api);
  assert(res.length === 1 && !res[0].ok && /a 需/.test(res[0].error), 'executor dirty input rejected');
}

section('H. protocol intent isolation and collaboration rules (static)');
assert(SIXHUNDREDCELL_INTENT_RE.test('画一个正六百胞体') && isSixhundredcell3DIntent('sixhundredcell3d'), '600-cell intent detected');
assert(isSixhundredcell3DIntent('画 600-cell 的 Schlegel 投影') && isSixhundredcell3DIntent('hecatonicosachoron'), 'Chinese/English/alias intent');
assert(!isSixhundredcell3DIntent('画一个 24-cell') && !isSixhundredcell3DIntent('twentyfourcell3d') && !isSixhundredcell3DIntent('正二十四胞体'), '24-cell isolated');
assert(!isSixhundredcell3DIntent('画 tesseract / 超立方体') && !isSixhundredcell3DIntent('正十六胞体 16-cell'), '8-cell/16-cell isolated');
assert(!isSixhundredcell3DIntent('画正方体') && !isSixhundredcell3DIntent('正多面体') && !isSixhundredcell3DIntent('2D 平面几何'), '3D polyhedra/2D isolated');
assert(resolveBoardMode({ detect3d: true }, '画正六百胞体') === '3d', 'backend routes 600-cell to 3D');
assert(resolveBoardMode({ detect3d: true }, '画正二十四胞体') === '3d', 'backend still routes 24-cell to 3D');
assert(resolveBoardMode({ detect3d: true }, '画一个圆') === '2d', 'backend still routes 2D');
{
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_TESSERACT_PROMPT && BOARD3D_SIXTEENCELL_PROMPT
    && BOARD3D_TWENTYFOURCELL_PROMPT.includes('twentyfourcell3d')
    && BOARD3D_SIXHUNDREDCELL_PROMPT.includes('sixhundredcell3d') && isBoard3DIntent('画一个正方体'), 'history prompts intact');
  assert(BOARD3D_SIXHUNDREDCELL_PROMPT_OPS.length === 1 && BOARD3D_SIXHUNDREDCELL_PROMPT_OPS[0] === 'sixhundredcell3d', 'prompt ops standalone');
}
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_SIXHUNDREDCELL_PROMPT') > np.lastIndexOf('BOARD3D_TWENTYFOURCELL_PROMPT'), 'new section appended after D137');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isTwentyfourcell3DIntent'), '2D main prompt and D137 intact');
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
  assert(n.some((l) => l.includes('isSixhundredcell3DIntent') && l.includes('BOARD3D_SIXHUNDREDCELL_PROMPT')), 'backend guards sixhundredcell3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'sixhundredcell3d'"), 'command palette registers sixhundredcell3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'twentyfourcell3d'") && n.join('\n').includes("n:'sixteencell3d'"), 'D137/D136 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 138 ops')), 'registry comment updated to 138 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'sixhundredcell3d'"), 'AI readout column registers sixhundredcell3d');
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

section('I. parameter grid sweep and readout cross-check');
{
  const as = [0.2, 1, 5];
  const eyes = [1.5, 4, 10];
  const angles = [0, 0.7, 2.5, 2 * Math.PI];
  for (const a of as) {
    for (const eye of eyes) {
      const V = sixhundredcellVertices4(a);
      const P = V.map((p) => sixhundredcellSchlegelProject4(p, a, eye));
      const h = a * SIXHUNDREDCELL_H_RATIO;
      for (let i = 0; i < 120; i++) {
        assert(approx(dot4(sixhundredcellSchlegelLift4(P[i], a), SIXHUNDREDCELL_N4), h, 1e-10),
          `grid plane a=${a} eye=${eye} i=${i}`);
      }
      for (const alpha of angles) {
        for (const beta of angles) {
          const g = sixhundredcellGeometry({ a, eye, alpha, beta });
          assert(g.ok, `grid geometry ok a=${a} eye=${eye} α=${alpha} β=${beta}`);
          assert(g.maxNormErr < 1e-9 && g.maxPairErr < 1e-9 && g.maxRotEdgeErr < 1e-9, `grid 4D norms/pairs/edges a=${a} eye=${eye}`);
          assert(g.maxOrthoErr < 1e-11 && g.maxDetErr < 1e-11, `grid rotation orthogonal a=${a} eye=${eye}`);
          assert(g.maxSchlegelInvErr < 1e-9 && g.maxOuterErr < 1e-9 && g.maxPlaneErr < 1e-9 && g.maxAntipodeErr < 1e-10,
            `grid Schlegel plane/inversion a=${a},eye=${eye},α=${alpha},β=${beta}`);
          assert(g.maxFaceLenErr < 1e-9 && g.maxFaceAreaErr < 1e-9 && g.maxCellEdgeErr < 1e-9
            && g.maxCellHyperPlaneErr < 1e-9 && g.maxHyperErr < 1e-9, `grid face/cell/hypervolume a=${a},eye=${eye}`);
          assert(g.maxDualErr < 1e-9 && g.euler === 0 && g.dualEuler === 0, `grid dual/euler a=${a},eye=${eye}`);
        }
      }
    }
  }
}
{
  const axes = SIXHUNDREDCELL_AXES;
  const centers = [[0, 0, 0], [1, -2, 3], [-4, 0.5, 2.5]];
  const modes = SIXHUNDREDCELL_MODES;
  for (const mode of modes) {
    for (const axis of axes) {
      for (const center of centers) {
        const r = resolveSixhundredcell3D({ mode, axis, center, a: 1.25, eye: 2.4, alpha: 0.4, beta: 0.9 }, { objects: [] });
        assert(r.ok && r.items.length > 0, `mode/axis/center resolve ${mode}/${axis}/${center}`);
        assert(r.items.every((x) => x.pos.length === 3 && x.pos.every(Number.isFinite)), 'item positions finite');
        assert(r.meta.euler === 0 && r.meta.dualEuler === 0 && r.meta.itemCount === r.items.length, 'meta consistent');
        assert(r.items.every((x) => x.id.length <= 64), 'ids within 64 chars');
        assert(new Set(r.items.map((x) => x.id)).size === r.items.length, 'ids unique');
      }
    }
  }
}
{
  const n = resolveSixhundredcell3D({ asReadouts: true }, { objects: [] });
  assert(n.ok && approx(n.meta.hyperVolume, SIXHUNDREDCELL_HYPER_RATIO, 1e-12)
    && approx(n.meta.cellVolume, SIXHUNDREDCELL_EDGE_RATIO ** 3 / (6 * Math.SQRT2), 1e-12),
  'default 4D hypervolume 25(√5−1)a⁴/8 and tetrahedral 3-volume');
  assert(approx(n.meta.faceAreaTotal, 300 * Math.sqrt(3) * SIXHUNDREDCELL_EDGE_RATIO ** 2, 1e-11),
    'total face area 1200·√3·(a/φ)²/4');
  assert(n.meta.maxPlaneErr < 1e-11 && n.meta.maxSchlegelInvErr < 1e-11 && n.meta.maxDualErr < 1e-11, 'default readouts residuals');
  assert(n.items.filter((x) => x.type === 'label').some((x) => x.text.includes('120−720+1200−600=0')), 'Euler label present');
  assert(n.items.filter((x) => x.type === 'label').some((x) => x.text.includes('25(√5−1)a⁴/8')), 'hypervolume readout present');
}

console.log('\npassed ' + passed + ', failed ' + failed);
if (failed > 0) process.exit(1);
