/**
 * Tesseract (tesseract3d · D135) headless regression.
 * Run: node tests/board3d_tesseract.mjs
 */
import {
  TESSERACT_INTENT_RE, isTesseract3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_TESSERACT_PROMPT, BOARD3D_TESSERACT_PROMPT_OPS,
  BOARD3D_MONKEY_PROMPT, BOARD3D_BOHEMIAN_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_TESSERACT_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  TESSERACT_A_DEFAULT, TESSERACT_A_MIN, TESSERACT_A_MAX,
  TESSERACT_EYE_DEFAULT, TESSERACT_EYE_MIN, TESSERACT_EYE_MAX,
  TESSERACT_ALPHA_DEFAULT, TESSERACT_BETA_DEFAULT,
  TESSERACT_ANGLE_MIN, TESSERACT_ANGLE_MAX,
  TESSERACT_MODE_DEFAULT, TESSERACT_MODES, TESSERACT_AXES, TESSERACT_COLORS,
  TESSERACT_VERTEX_SIZE_DEFAULT, TESSERACT_VERTEX_SIZE_MIN, TESSERACT_VERTEX_SIZE_MAX,
  TESSERACT_LABEL_LIFT_DEFAULT, TESSERACT_FRAME_SCALE_DEFAULT,
  TESSERACT_FRAME_SCALE_MIN, TESSERACT_FRAME_SCALE_MAX,
  TESSERACT_ROTATION_SEGMENTS, TESSERACT_TOL,
  TESSERACT_V, TESSERACT_E, TESSERACT_F, TESSERACT_C,
  TESSERACT_DUAL_V, TESSERACT_DUAL_E, TESSERACT_DUAL_F, TESSERACT_DUAL_C,
  add4, sub4, mul4, dot4, norm4, dist4,
  add3, sub3, mul3, dot3, norm3, cross3, r4Vec,
  tesseractVertices4, hamming4, tesseractEdges4, tesseractFaces4, tesseractCells4,
  tesseractDualVertices4, tesseractDualEdges4, tesseractEdgeRole,
  tesseractDoubleRotate4, tesseractRotationMatrix4, tesseractSchlegelProject4,
  tesseractSchlegelRatio, tesseractOrient, tesseractRotationPlanePoint,
  tesseractOrthogonalityError, tesseractFaceSquareError, tesseractRadialError,
  tesseractGeometry, resolveTesseract3D,
} from '../js/board3d-tesseract.js';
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

const CASES = [
  { a: 1, eye: 3, alpha: 0, beta: 0 },
  { a: 0.2, eye: 1.5, alpha: 0.7, beta: 1.2 },
  { a: 5, eye: 10, alpha: Math.PI / 3, beta: Math.PI / 4 },
  { a: 1.5, eye: 2.2, alpha: 2.5, beta: 5.7 },
  { a: 0.8, eye: 1.6, alpha: 6.283185307179586, beta: 0 },
  { a: 2.5, eye: 4, alpha: 0, beta: 2 * Math.PI },
];

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 136 && BOARD3D_ALL_CMDS[134] === 'tesseract3d' && BOARD3D_ALL_CMDS[133] === 'monkeysaddle3d', 'registry 135, last = tesseract3d');
assert(BOARD3D_ALL_CMDS[132] === 'bohemiandome3d' && BOARD3D_ALL_CMDS[131] === 'wallisconicaledge3d' && BOARD3D_ALL_CMDS[130] === 'cayleyruledcubic3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_TESSERACT_OPS.length === 1 && BOARD3D_TESSERACT_OPS[0] === 'tesseract3d', 'ops standalone');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('tesseract3d')), 'new command not in frozen historical prefixes');
assert(TESSERACT_A_DEFAULT === 1 && TESSERACT_A_MIN === 0.2 && TESSERACT_A_MAX === 5, 'a domain');
assert(TESSERACT_EYE_DEFAULT === 3 && TESSERACT_EYE_MIN === 1.5 && TESSERACT_EYE_MAX === 10, 'eye domain');
assert(TESSERACT_ALPHA_DEFAULT === 0 && TESSERACT_BETA_DEFAULT === 0 && TESSERACT_ANGLE_MIN === 0
  && approx(TESSERACT_ANGLE_MAX, 2 * Math.PI, 1e-12), 'angle domain');
assert(TESSERACT_MODE_DEFAULT === 'both' && TESSERACT_MODES.join(',') === 'both,schlegel,rotation,skeleton', 'mode domain');
assert(TESSERACT_AXES.join(',') === 'x,y,z' && TESSERACT_COLORS.length === 9, 'axes and palette');
assert(TESSERACT_VERTEX_SIZE_DEFAULT === 0.09 && TESSERACT_VERTEX_SIZE_MIN === 0.01 && TESSERACT_VERTEX_SIZE_MAX === 1
  && TESSERACT_LABEL_LIFT_DEFAULT === 0.15, 'vertex/label defaults');
assert(TESSERACT_FRAME_SCALE_DEFAULT === 0.35 && TESSERACT_FRAME_SCALE_MIN === 0.1 && TESSERACT_FRAME_SCALE_MAX === 2
  && TESSERACT_ROTATION_SEGMENTS === 48 && TESSERACT_TOL === 1e-9, 'frame/rotation defaults');
assert(TESSERACT_V === 16 && TESSERACT_E === 32 && TESSERACT_F === 24 && TESSERACT_C === 8, 'Q4 combinatorics');
assert(TESSERACT_DUAL_V === 8 && TESSERACT_DUAL_E === 24 && TESSERACT_DUAL_F === 32 && TESSERACT_DUAL_C === 16, '16-cell dual combinatorics');
assert(TESSERACT_V - TESSERACT_E + TESSERACT_F - TESSERACT_C === 0, 'generalized Euler characteristic zero');
assert(TESSERACT_C === TESSERACT_DUAL_V && TESSERACT_F === TESSERACT_DUAL_E
  && TESSERACT_E === TESSERACT_DUAL_F && TESSERACT_V === TESSERACT_DUAL_C, 'dual dimension swap');

section('B. Q4 combinatorics, 4D vertex norms, faces and dual 16-cell');
for (const a of [0.2, 0.5, 1, 1.5, 3, 5]) {
  const V = tesseractVertices4(a), E = tesseractEdges4(), F = tesseractFaces4(), C = tesseractCells4(a);
  const D = tesseractDualVertices4(a), DE = tesseractDualEdges4();
  assert(V.length === 16 && E.length === 32 && F.length === 24 && C.length === 8, `counts ${a}`);
  assert(D.length === 8 && DE.length === 24, `dual counts ${a}`);
  assert(V.every((p) => approx(norm4(p), 2 * a, 1e-12)), `vertex norm 2a ${a}`);
  for (let i = 0; i < 16; i++) {
    const deg = E.filter(([u, v]) => u === i || v === i).length;
    assert(deg === 4, `vertex degree 4 ${a}/${i}`);
    for (let j = i + 1; j < 16; j++) {
      assert(approx(dist4(V[i], V[j]), 2 * a * Math.sqrt(hamming4(i, j)), 1e-12), `hamming distance ${a}/${i}/${j}`);
      assert(approx(dot4(V[i], V[j]), a * a * (4 - 2 * hamming4(i, j)), 1e-12), `inner product ${a}/${i}/${j}`);
    }
  }
  const faceErr = tesseractFaceSquareError(a, F, V);
  assert(faceErr.maxLen < 1e-12 && faceErr.maxOrth < 1e-12, `24 square faces ${a}`);
  for (const [i, j] of E) assert(approx(dist4(V[i], V[j]), 2 * a, 1e-12), `edge length 2a ${a}/${i}/${j}`);
  for (let k = 0; k < 8; k++) {
    assert(C[k].vertices.length === 8, `cell has 8 vertices ${a}/${k}`);
    assert(dist4(D[k], C[k].center4) < 1e-12, `dual vertex = cell center ${a}/${k}`);
    assert(approx(norm4(D[k]), a, 1e-12), `dual norm a ${a}/${k}`);
    const cellVerts = C[k].vertices.map((idx) => V[idx]);
    assert(cellVerts.every((p) => approx(p[Math.floor(k / 2)], (k % 2 === 0 ? -1 : 1) * a, 1e-12)), `cell fixed coordinate ${a}/${k}`);
  }
  for (const [i, j] of DE) assert(approx(dist4(D[i], D[j]), Math.SQRT2 * a, 1e-12), `dual edge √2a ${a}/${i}/${j}`);
  let inner = 0, outer = 0, conn = 0;
  for (const [i, j] of E) {
    const role = tesseractEdgeRole(i, j);
    if (role === 'inner') inner++; else if (role === 'outer') outer++; else conn++;
  }
  assert(inner === 12 && outer === 12 && conn === 8, `edge roles 12/12/8 ${a}`);
}

section('C. 4D double rotation orthogonality and isometry');
for (const { a, alpha, beta } of CASES) {
  const V = tesseractVertices4(a), E = tesseractEdges4();
  const R = V.map((p) => tesseractDoubleRotate4(p, alpha, beta));
  const ortho = tesseractOrthogonalityError(alpha, beta);
  assert(ortho.err < 1e-12 && ortho.det < 1e-12, `R^T R = I4, det = 1 ${a}/${alpha}/${beta}`);
  for (let i = 0; i < 16; i++) {
    assert(approx(norm4(R[i]), 2 * a, 1e-11), `rotated norm ${a}/${alpha}/${beta}/${i}`);
    for (let j = i + 1; j < 16; j++) {
      assert(approx(dot4(R[i], R[j]), dot4(V[i], V[j]), 1e-11), `rotated inner product ${a}/${alpha}/${beta}/${i}/${j}`);
    }
  }
  for (const [i, j] of E) assert(approx(dist4(R[i], R[j]), 2 * a, 1e-11), `rotated edge 2a ${a}/${alpha}/${beta}/${i}/${j}`);
  const back = R.map((p) => tesseractDoubleRotate4(p, -alpha, -beta));
  for (let i = 0; i < 16; i++) assert(dist4(back[i], V[i]) < 1e-11, `rotation inverse ${a}/${alpha}/${beta}/${i}`);
}
for (const ang of [0, Math.PI / 6, Math.PI / 2, Math.PI, 3 * Math.PI / 2, 2 * Math.PI]) {
  const p = [1, 2, 3, 4];
  const q = tesseractDoubleRotate4(p, ang, ang);
  if (ang === 0 || ang === 2 * Math.PI) assert(dist4(p, q) < 1e-12, `identity at ${ang}`);
  else assert(approx(norm4(q), norm4(p), 1e-12), `norm preserved at ${ang}`);
}

section('D. Schlegel projection closed form, radial concurrence and orientation');
for (const a of [0.2, 1, 2.5, 5]) {
  for (const eye of [1.5, 2, 3, 5.5, 10]) {
    const d = eye * a, s = tesseractSchlegelRatio(eye);
    const V = tesseractVertices4(a), E = tesseractEdges4();
    const P = V.map((p) => tesseractSchlegelProject4(p, a, eye));
    assert(P.every(Boolean), `projection finite ${a}/${eye}`);
    assert(approx(s, (d + a) / (d - a), 1e-12), `ratio closed form ${a}/${eye}`);
    assert(s > 1 && d > Math.SQRT2 * a, `denominator positive ${a}/${eye}`);
    for (let i = 0; i < 16; i++) {
      const p = V[i], q = P[i];
      const t = (d + a) / (d - p[0]);
      assert(approx(q[0], t * p[1], 1e-11) && approx(q[1], t * p[2], 1e-11) && approx(q[2], t * p[3], 1e-11), `projection formula ${a}/${eye}/${i}`);
      if (p[0] === -a) assert(approx(t, 1, 1e-12), `inner t=1 ${a}/${eye}/${i}`);
      if (p[0] === a) assert(approx(t, s, 1e-12), `outer t=s ${a}/${eye}/${i}`);
      assert(q.every((v) => Math.abs(v) <= a * s + 1e-10), `bounded by outer cube ${a}/${eye}/${i}`);
    }
    const radial = tesseractRadialError(a, P, E);
    assert(radial < 1e-12, `8 connectors concurrent at O3 ${a}/${eye}`);
    let innerLen = 0, outerLen = 0, connCount = 0;
    for (const [i, j] of E) {
      const role = tesseractEdgeRole(i, j);
      const len = norm3(sub3(P[i], P[j]));
      if (role === 'inner') { innerLen = len; assert(approx(len, 2 * a, 1e-11), `inner cube edge ${a}/${eye}/${i}/${j}`); }
      else if (role === 'outer') { outerLen = len; assert(approx(len, 2 * a * s, 1e-11), `outer cube edge ${a}/${eye}/${i}/${j}`); }
      else { connCount++; assert(approx(norm3(cross3(P[i], P[j])), 0, 1e-10), `connector radial ${a}/${eye}/${i}/${j}`); }
    }
    assert(approx(outerLen / innerLen, s, 1e-11), `outer/inner ratio = s ${a}/${eye}`);
    assert(connCount === 8, `8 radial connectors ${a}/${eye}`);
    for (const axis of ['x', 'y', 'z']) {
      const c = [1, -2, 3];
      for (let i = 0; i < 16; i++) {
        const q = tesseractOrient(axis, c, P[i]);
        assert(approx(norm3(sub3(q, c)), norm3(P[i]), 1e-12), `orientation isometry ${a}/${eye}/${axis}/${i}`);
      }
    }
  }
}
{
  const a = 1, eye = 3, rad = a * (1 + 1 / eye), xyEnd = a * Math.sqrt(tesseractSchlegelRatio(eye));
  let maxXy = 0;
  for (let k = 1; k <= 96; k++) {
    const p = tesseractRotationPlanePoint(a, eye, 'xy', k / 96);
    maxXy = Math.max(maxXy, norm3(p));
    assert(approx(p[1], 0, 1e-12) && approx(p[2], 0, 1e-12), `xy rotation plane collapses to x-axis segment ${k}`);
    assert(Math.abs(p[0]) <= xyEnd + 1e-12, `xy segment within ±a√s ${k}`);
  }
  assert(approx(maxXy, xyEnd, 1e-3), 'xy rotation plane segment endpoint ±a√s');
  for (let k = 1; k <= 96; k++) {
    const p = tesseractRotationPlanePoint(a, eye, 'zw', k / 96);
    assert(approx(p[0], 0, 1e-12) && approx(norm3(p), rad, 1e-10), `zw rotation plane projects to circle ${k}`);
  }
}

section('E. tesseractGeometry invariants and atomic dirty-input rejection');
for (const cfg of CASES) {
  const g = tesseractGeometry(cfg);
  assert(g.ok, `geometry ok ${JSON.stringify(cfg)}`);
  assert(g.vertices4.length === 16 && g.edges4.length === 32 && g.faces4.length === 24 && g.cells4.length === 8, `geometry counts ${cfg.a}`);
  assert(g.euler === 0, `geometry euler 0 ${cfg.a}`);
  assert(g.maxNormErr < 1e-11 && g.maxEdgeLenErr < 1e-11 && g.maxRotEdgeErr < 1e-11 && g.maxHammingErr < 1e-11, `norm/edge/hamming errors ${cfg.a}`);
  assert(g.maxFaceLenErr < 1e-11 && g.maxFaceOrthErr < 1e-11, `face errors ${cfg.a}`);
  assert(g.maxOrthoErr < 1e-11 && g.maxDetErr < 1e-11, `orthogonality errors ${cfg.a}`);
  assert(g.maxRadial < 1e-11 && g.maxDualErr < 1e-11, `radial/dual errors ${cfg.a}`);
  assert(approx(g.innerSide, 2 * cfg.a, 1e-11) && approx(g.outerSide, 2 * cfg.a * g.scale, 1e-11), `inner/outer sides ${cfg.a}`);
  assert(g.projected3.length === 16 && g.schlegel3.length === 16 && g.dualProjected3.length === 8 && g.faceCenters3.length === 24, `projected arrays ${cfg.a}`);
  const frozen = JSON.stringify(cfg);
  tesseractGeometry(cfg);
  assert(JSON.stringify(cfg) === frozen, `input unmodified ${cfg.a}`);
}
const DIRTY = [
  null, undefined, 42, 'tesseract3d', [],
  { a: 0 }, { a: 0.19 }, { a: 5.01 }, { a: -1 }, { a: NaN }, { a: Infinity }, { a: 'abc' }, { a: null },
  { eye: 0 }, { eye: 1 }, { eye: 1.49 }, { eye: 10.01 }, { eye: 'x' }, { eye: NaN },
  { alpha: -0.001 }, { alpha: 2 * Math.PI + 0.001 }, { alpha: 'bad' }, { alpha: null },
  { beta: -1 }, { beta: 7 }, { beta: NaN }, { beta: {} },
  { mode: 'features' }, { mode: 'unknown' }, { mode: 3 }, { mode: null },
  { axis: 'w' }, { axis: 1 }, { axis: null },
  { center: [1, 2] }, { center: [1, 2, NaN] }, { center: '0,0,0' }, { center: null },
  { opacity: 'bad' }, { opacity: NaN },
  { vertexSize: 0 }, { vertexSize: 1.01 }, { vertexSize: 'bad' },
  { labelLift: -0.1 }, { labelLift: 5.1 }, { labelLift: null },
  { frameScale: 0.05 }, { frameScale: 2.1 }, { frameScale: 'x' },
  { id: '' }, { id: 'a'.repeat(65) }, { id: 'bad id' }, { id: 123 },
  { colors: ['#ffffff'] }, { colors: Array(9).fill(123) },
  { innerColor: 'red' }, { outerColor: 123 }, { labelColor: '' },
  { asSchlegel: 'yes' }, { asRotation: 1 }, { asDual: null }, { asFaces: 'true' },
  { asAxis: 0 }, { asFrame: [] }, { asPoints: 'x' }, { asLabels: 1 }, { asReadouts: null },
];
for (let i = 0; i < DIRTY.length; i++) {
  const r = resolveTesseract3D(DIRTY[i], { objects: [] });
  assert(!r.ok && typeof r.error === 'string', `atomic reject DIRTY[${i}]`);
}

section('F. item generation, switches, palette, id collision and read-only input');
{
  const r = resolveTesseract3D({}, { objects: [] });
  assert(r.ok, 'default resolves');
  const lines = r.items.filter((x) => x.type === 'line').length;
  const points = r.items.filter((x) => x.type === 'point').length;
  const labels = r.items.filter((x) => x.type === 'label').length;
  assert(r.items.length === 216 && lines === 158 && points === 49 && labels === 9, `default 216 = 158 line + 49 point + 9 label (got ${lines}/${points}/${labels})`);
  assert(r.meta.euler === 0 && r.meta.itemCount === 216 && approx(r.meta.scale, 2, 1e-12), 'default meta');
  assert(r.items.every((x) => /^[A-Za-z0-9_-]{1,64}$/.test(x.id)), 'all item ids valid');
  assert(new Set(r.items.map((x) => x.id)).size === r.items.length, 'all item ids unique');
  assert(r.items.every((x) => Array.isArray(x.pos) && x.pos.length === 3 && x.pos.every(Number.isFinite)), 'all positions finite');
  assert(r.items.every((x) => x.rot.length === 3 && x.scale.length === 3), 'rot/scale shape');
  assert(r.items.every((x) => /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(x.color)), 'all colors valid');
}
for (const mode of TESSERACT_MODES) {
  const r = resolveTesseract3D({ mode }, { objects: [] });
  assert(r.ok && r.meta.mode === mode && r.items.length > 0, `mode ${mode}`);
  const lines = r.items.filter((x) => x.type === 'line').length;
  if (mode === 'skeleton') assert(lines === 32, 'skeleton has 32 edges');
  if (mode === 'rotation') assert(lines >= 32, 'rotation renders edges');
}
for (const [flag, expectAllOff] of [
  ['asSchlegel', 32], ['asRotation', 32], ['asDual', 24], ['asAxis', 3 + 2 * TESSERACT_ROTATION_SEGMENTS],
  ['asFrame', 3], ['asPoints', 17],
]) {
  const cmd = { asLabels: false, asReadouts: false };
  for (const f of ['asSchlegel', 'asRotation', 'asDual', 'asFaces', 'asAxis', 'asFrame', 'asPoints']) cmd[f] = false;
  cmd[flag] = true;
  const r = resolveTesseract3D(cmd, { objects: [] });
  assert(r.ok, `flag ${flag} resolves`);
  const lines = r.items.filter((x) => x.type === 'line').length;
  const points = r.items.filter((x) => x.type === 'point').length;
  if (expectAllOff === 32 || expectAllOff === 24 || expectAllOff === 3 + 2 * TESSERACT_ROTATION_SEGMENTS || expectAllOff === 3) {
    assert(lines === expectAllOff, `flag ${flag} line count = ${expectAllOff} (got ${lines})`);
  } else assert(points === expectAllOff, `flag ${flag} point count = ${expectAllOff} (got ${points})`);
}
{
  const a = { mode: 'skeleton', alpha: 0.7, beta: 1.1, center: [1, 2, 3], axis: 'x' };
  const snap = JSON.stringify(a);
  const r = resolveTesseract3D(a, { objects: [] });
  assert(JSON.stringify(a) === snap, 'cmd untouched');
  const c = [2, 3, 4];
  const r2 = resolveTesseract3D({ mode: 'skeleton', center: c }, { objects: [] });
  assert(JSON.stringify(c) === '[2,3,4]', 'center untouched');
  const state = { objects: [{ id: 'tesseract3d_sch_0_1' }, { id: 'tesseract3d_v0' }] };
  const stateSnap = JSON.stringify(state);
  const r3 = resolveTesseract3D({ mode: 'skeleton' }, state);
  assert(JSON.stringify(state) === stateSnap, 'state untouched');
  assert(r3.ok && r3.items.every((x) => !['tesseract3d_sch_0_1', 'tesseract3d_v0'].includes(x.id)), 'id collision avoided');
  const r4 = resolveTesseract3D({ id: 'T'.repeat(64), mode: 'skeleton' }, { objects: [{ id: 'T'.repeat(64) }] });
  assert(r4.ok && r4.items.every((x) => x.id.length <= 64 && x.id !== 'T'.repeat(64)), '64-char stem collision stays within 64');
}
{
  const colors = Array(9).fill('#123456');
  const r = resolveTesseract3D({ mode: 'skeleton', colors, innerColor: '#abcdef', opacity: '0.5', vertexSize: '0.2' }, { objects: [] });
  assert(r.ok, 'explicit palette resolves');
  assert(r.items.filter((x) => x.type === 'line').every((x) => approx(x.opacity, 0.5, 1e-12)), 'explicit opacity');
  assert(r.items.some((x) => x.color === '#abcdef'), 'explicit innerColor applied');
  assert(r.items.filter((x) => x.type === 'point').every((x) => approx(x.p.s, 0.2, 1e-12)), 'explicit vertexSize');
}

section('G. executor integration, state collision and api failure');
{
  let apiCalls = [];
  const api = { add: (o) => { apiCalls.push(o); return o.id; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'tesseract3d' }], api);
  assert(res.length === 1 && res[0].ok && res[0].op === 'tesseract3d' && res[0].count === 216, 'executor default 216');
  assert(apiCalls.length === 216, 'api add called 216 times');
  assert(res[0].meta.euler === 0 && approx(res[0].meta.scale, 2, 1e-12), 'executor meta');
}
{
  let calls = 0;
  const api = {
    add: (o) => { calls++; if (calls === 3) return false; return o.id; },
    getState: () => ({ objects: [] }),
  };
  const res = applyBoard3DCommands([{ op: 'tesseract3d', mode: 'skeleton' }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length === 1 && res[0].failed[0].error === '画板新建失败', 'api failure atomic report');
}
{
  const added = [];
  const api = { add: (o) => { added.push(o.id); return true; }, getState: () => ({ objects: [{ id: 'tesseract3d_sch_0_1' }] }) };
  const res = applyBoard3DCommands([{ op: 'tesseract3d', mode: 'skeleton' }], api);
  assert(res[0].ok && added.length === 32 && !added.includes('tesseract3d_sch_0_1'), 'state id collision avoided');
}
{
  const api = { add: (o) => o.id, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'tesseract3d', a: 99 }], api);
  assert(res.length === 1 && !res[0].ok && /a 需/.test(res[0].error), 'executor dirty input rejected');
}

section('H. protocol intent isolation and collaboration rules (static)');
{
  for (const s of ['画一个四维超立方体', 'tesseract', 'Tesseract 投影', '超立方体', '八胞体', '8-cell', 'hypercube',
    'Schlegel 投影', '四维旋转', '双旋转', 'tesseract3d', '4D立方体']) {
    assert(TESSERACT_INTENT_RE.test(s) && isTesseract3DIntent(s), `intent hits: ${s}`);
  }
  for (const s of ['画一个正方体', '画一个立方体', '画一个球', '画一个猴鞍面', '画一个双曲抛物面',
    'draw a cube', '2D 超立方体', '平面几何中的超立方体', 'polyhedron3d 正方体', '正多面体']) {
    assert(!isTesseract3DIntent(s), `intent isolates: ${s}`);
  }
  assert(resolveBoardMode({ mode: '3d' }, '随便') === '3d', 'explicit 3d wins');
  assert(resolveBoardMode({ mode: '2d' }, '画一个四维超立方体') === '2d', 'explicit 2d wins');
  assert(resolveBoardMode({}, '画一个四维超立方体') === '2d', 'without detect3d default stays 2D');
  assert(resolveBoardMode({ detect3d: true }, '画一个四维超立方体') === '3d', 'detect3d routes tesseract to 3D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_MONKEY_PROMPT && BOARD3D_BOHEMIAN_PROMPT
    && BOARD3D_TESSERACT_PROMPT.includes('tesseract3d') && isBoard3DIntent('画一个正方体'), 'history prompts intact');
  assert(BOARD3D_TESSERACT_PROMPT_OPS.length === 1 && BOARD3D_TESSERACT_PROMPT_OPS[0] === 'tesseract3d', 'prompt ops standalone');
}
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_TESSERACT_PROMPT') > np.lastIndexOf('BOARD3D_MONKEY_PROMPT'), 'new section appended after D134');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isMonkeySaddle3DIntent'), '2D main prompt and D134 intact');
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
  assert(n.some((l) => l.includes('isTesseract3DIntent') && l.includes('BOARD3D_TESSERACT_PROMPT')), 'backend guards tesseract3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'tesseract3d'"), 'command palette registers tesseract3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'monkeysaddle3d'") && n.join('\n').includes("n:'bohemiandome3d'"), 'D134/D133 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 136 ops')), 'registry comment updated to 135 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'tesseract3d'"), 'AI readout column registers tesseract3d');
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
