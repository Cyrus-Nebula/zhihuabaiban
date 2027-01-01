/**
 * 16-cell (sixteencell3d · D136) headless regression.
 * Run: node tests/board3d_sixteencell.mjs
 */
import {
  SIXTEENCELL_INTENT_RE, isSixteencell3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_SIXTEENCELL_PROMPT, BOARD3D_SIXTEENCELL_PROMPT_OPS,
  BOARD3D_TESSERACT_PROMPT, BOARD3D_MONKEY_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_SIXTEENCELL_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  SIXTEENCELL_A_DEFAULT, SIXTEENCELL_A_MIN, SIXTEENCELL_A_MAX,
  SIXTEENCELL_EYE_DEFAULT, SIXTEENCELL_EYE_MIN, SIXTEENCELL_EYE_MAX,
  SIXTEENCELL_ALPHA_DEFAULT, SIXTEENCELL_BETA_DEFAULT,
  SIXTEENCELL_ANGLE_MIN, SIXTEENCELL_ANGLE_MAX,
  SIXTEENCELL_MODE_DEFAULT, SIXTEENCELL_MODES, SIXTEENCELL_AXES, SIXTEENCELL_COLORS,
  SIXTEENCELL_VERTEX_SIZE_DEFAULT, SIXTEENCELL_VERTEX_SIZE_MIN, SIXTEENCELL_VERTEX_SIZE_MAX,
  SIXTEENCELL_LABEL_LIFT_DEFAULT, SIXTEENCELL_FRAME_SCALE_DEFAULT,
  SIXTEENCELL_FRAME_SCALE_MIN, SIXTEENCELL_FRAME_SCALE_MAX,
  SIXTEENCELL_ROTATION_SEGMENTS, SIXTEENCELL_TOL,
  SIXTEENCELL_V, SIXTEENCELL_E, SIXTEENCELL_F, SIXTEENCELL_C,
  SIXTEENCELL_DUAL_V, SIXTEENCELL_DUAL_E, SIXTEENCELL_DUAL_F, SIXTEENCELL_DUAL_C,
  SIXTEENCELL_N4, SIXTEENCELL_B4,
  add4, sub4, mul4, dot4, norm4, dist4,
  add3, sub3, mul3, dot3, norm3, cross3, r4Vec,
  sixteencellVertices4, sixteencellAntipodal, sixteencellEdges4,
  sixteencellFaces4, sixteencellCells4, sixteencellDualVertices4,
  sixteencellDualEdges4, sixteencellDualFaces4, sixteencellEdgeRole,
  sixteencellDoubleRotate4, sixteencellRotationMatrix4,
  sixteencellSchlegelProject4, sixteencellSchlegelLift4,
  sixteencellSchlegelRatio, sixteencellOrient, sixteencellRotationPlanePoint,
  sixteencellOrthogonalityError, sixteencellFaceError, sixteencellCellError,
  sixteencellDualError, sixteencellGeometry, resolveSixteencell3D,
} from '../js/board3d-sixteencell.js';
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
assert(BOARD3D_ALL_CMDS.length === 141 && BOARD3D_ALL_CMDS[135] === 'sixteencell3d' && BOARD3D_ALL_CMDS[134] === 'tesseract3d', 'registry 136, last = sixteencell3d');
assert(BOARD3D_ALL_CMDS[133] === 'monkeysaddle3d' && BOARD3D_ALL_CMDS[132] === 'bohemiandome3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_SIXTEENCELL_OPS.length === 1 && BOARD3D_SIXTEENCELL_OPS[0] === 'sixteencell3d', 'ops standalone');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('sixteencell3d')), 'new command not in frozen historical prefixes');
assert(SIXTEENCELL_A_DEFAULT === 1 && SIXTEENCELL_A_MIN === 0.2 && SIXTEENCELL_A_MAX === 5, 'a domain');
assert(SIXTEENCELL_EYE_DEFAULT === 3 && SIXTEENCELL_EYE_MIN === 1.5 && SIXTEENCELL_EYE_MAX === 10, 'eye domain');
assert(SIXTEENCELL_ALPHA_DEFAULT === 0 && SIXTEENCELL_BETA_DEFAULT === 0 && SIXTEENCELL_ANGLE_MIN === 0
  && approx(SIXTEENCELL_ANGLE_MAX, 2 * Math.PI, 1e-12), 'angle domain');
assert(SIXTEENCELL_MODE_DEFAULT === 'both' && SIXTEENCELL_MODES.join(',') === 'both,schlegel,rotation,skeleton', 'mode domain');
assert(SIXTEENCELL_AXES.join(',') === 'x,y,z' && SIXTEENCELL_COLORS.length === 9, 'axes and palette');
assert(SIXTEENCELL_VERTEX_SIZE_DEFAULT === 0.09 && SIXTEENCELL_VERTEX_SIZE_MIN === 0.01 && SIXTEENCELL_VERTEX_SIZE_MAX === 1
  && SIXTEENCELL_LABEL_LIFT_DEFAULT === 0.15, 'vertex/label defaults');
assert(SIXTEENCELL_FRAME_SCALE_DEFAULT === 0.35 && SIXTEENCELL_FRAME_SCALE_MIN === 0.1 && SIXTEENCELL_FRAME_SCALE_MAX === 2
  && SIXTEENCELL_ROTATION_SEGMENTS === 48 && SIXTEENCELL_TOL === 1e-9, 'frame/rotation defaults');
assert(SIXTEENCELL_V === 8 && SIXTEENCELL_E === 24 && SIXTEENCELL_F === 32 && SIXTEENCELL_C === 16, '16-cell combinatorics');
assert(SIXTEENCELL_DUAL_V === 16 && SIXTEENCELL_DUAL_E === 32 && SIXTEENCELL_DUAL_F === 24 && SIXTEENCELL_DUAL_C === 8, 'dual 8-cell combinatorics');
assert(SIXTEENCELL_V - SIXTEENCELL_E + SIXTEENCELL_F - SIXTEENCELL_C === 0, 'generalized Euler characteristic zero');
assert(SIXTEENCELL_C === SIXTEENCELL_DUAL_V && SIXTEENCELL_F === SIXTEENCELL_DUAL_E
  && SIXTEENCELL_E === SIXTEENCELL_DUAL_F && SIXTEENCELL_V === SIXTEENCELL_DUAL_C, 'dual dimension swap');

section('B. 4D combinatorics, vertices, edges, faces, cells');
{
  const a = 1.7;
  const V = sixteencellVertices4(a);
  const E = sixteencellEdges4();
  const F = sixteencellFaces4();
  const C = sixteencellCells4(a);
  assert(V.length === 8 && E.length === 24 && F.length === 32 && C.length === 16, 'counts 8/24/32/16');
  let antiCount = 0;
  for (let i = 0; i < 8; i++) {
    assert(approx(norm4(V[i]), a), `vertex ${i} norm = a`);
    const nz = V[i].filter((x) => x !== 0);
    assert(nz.length === 1 && approx(Math.abs(nz[0]), a), `vertex ${i} on axis`);
    for (let j = i + 1; j < 8; j++) {
      const anti = sixteencellAntipodal(i, j);
      if (anti) antiCount++;
      assert(approx(dist4(V[i], V[j]), anti ? 2 * a : Math.SQRT2 * a), `pair ${i},${j} distance`);
    }
  }
  assert(antiCount === 4, '4 antipodal pairs');
  for (const [i, j] of E) {
    assert(!sixteencellAntipodal(i, j) && approx(dist4(V[i], V[j]), Math.SQRT2 * a), `edge ${i},${j} length √2·a`);
  }
  const fe = sixteencellFaceError(a, F, V);
  assert(fe.maxLen < 1e-12 && fe.maxArea < 1e-12, `32 equilateral faces, area √3·a²/2 (${fe.maxLen}, ${fe.maxArea})`);
  const ce = sixteencellCellError(a, C, V);
  assert(ce.maxEdge < 1e-12 && ce.maxHyperPlane < 1e-12 && ce.maxHyperErr < 1e-12,
    `16 regular tetra cells, hyperplane a/2, 4-volume 2a⁴/3 (${ce.maxEdge}, ${ce.maxHyperPlane}, ${ce.maxHyperErr})`);
  assert(approx(ce.hyperVolume, 2 * a ** 4 / 3, 1e-12), '4-volume exact');
  assert(approx(a ** 3 / 3, ce.hyperVolume / (16 * (1 / 4) * (a / 2)), 1e-12), 'cell 3-volume a³/3');
  let inner = 0, outer = 0, conn = 0;
  for (const [i, j] of E) {
    const r = sixteencellEdgeRole(i, j);
    if (r === 'inner') inner++;
    else if (r === 'outer') outer++;
    else conn++;
  }
  assert(inner === 6 && outer === 6 && conn === 12, 'edge roles 6 inner / 6 outer / 12 connectors');
}

section('C. 4D double rotation and invariants');
{
  assert(approx(dot4(SIXTEENCELL_N4, SIXTEENCELL_N4), 1, 1e-12), 'n unit');
  for (let i = 0; i < 3; i++) {
    assert(approx(dot4(SIXTEENCELL_B4[i], SIXTEENCELL_N4), 0, 1e-12), `b${i} ⟂ n`);
    assert(approx(norm4(SIXTEENCELL_B4[i]), 1, 1e-12), `b${i} unit`);
    for (let j = i + 1; j < 3; j++) assert(approx(dot4(SIXTEENCELL_B4[i], SIXTEENCELL_B4[j]), 0, 1e-12), `b${i} ⟂ b${j}`);
  }
  for (const { a, alpha, beta } of CASES) {
    const V = sixteencellVertices4(a);
    const R = sixteencellVertices4(a).map((p) => sixteencellDoubleRotate4(p, alpha, beta));
    const ortho = sixteencellOrthogonalityError(alpha, beta);
    assert(ortho.err < 1e-12 && ortho.det < 1e-12, `RᵀR=I₄, det=1 (α=${alpha}, β=${beta})`);
    for (let i = 0; i < 8; i++) {
      assert(approx(norm4(R[i]), a, 1e-11), `rotated vertex norm a (${a}, ${alpha}, ${beta})`);
      for (let j = 0; j < 8; j++) {
        assert(approx(dot4(R[i], R[j]), dot4(V[i], V[j]), 1e-11), `R preserves 4D inner product ${i},${j}`);
      }
    }
    const g = sixteencellGeometry({ a, eye: 3, alpha, beta });
    assert(g.ok && g.maxNormErr < 1e-11 && g.maxRotEdgeErr < 1e-11 && g.maxOrthoErr < 1e-12 && g.maxDetErr < 1e-12,
      `geometry invariants (a=${a}, α=${alpha}, β=${beta})`);
    assert(g.maxFaceLenErr < 1e-10 && g.maxFaceAreaErr < 1e-10 && g.maxCellEdgeErr < 1e-10 && g.maxHyperErr < 1e-10,
      `face/cell/hypervolume invariants (a=${a})`);
  }
}

section('D. Schlegel projection, scale ratio and orientation');
{
  for (const { a, eye } of CASES) {
    const s = sixteencellSchlegelRatio(eye);
    assert(approx(s, (2 * eye + 1) / (2 * eye - 1), 1e-12), `scale s (eye=${eye})`);
    assert(s > 1, 'outer tetra strictly larger than inner');
    const V = sixteencellVertices4(a);
    const P = V.map((p) => sixteencellSchlegelProject4(p, a, eye));
    assert(P.every((p) => p !== null), 'all 8 projected vertices finite');
    let maxInv = 0, maxPlane = 0;
    for (let axis = 0; axis < 4; axis++) {
      const pOut = P[2 * axis + 1], pIn = P[2 * axis];
      for (let k = 0; k < 3; k++) maxInv = Math.max(maxInv, Math.abs(pOut[k] + s * pIn[k]));
      assert(approx(norm3(pOut), s * norm3(pIn), 1e-10), `outer/inner radius ratio s (axis=${axis})`);
      const cross = norm3(cross3(pOut, pIn));
      const denom = norm3(pOut) * norm3(pIn);
      assert(denom > 0 && cross / denom < 1e-12, `outer ${axis} and inner ${axis} anti-collinear with O3`);
    }
    assert(maxInv < 1e-10, `Π(+a·eⱼ) = −s·Π(−a·eⱼ) (${maxInv})`);
    for (const p of P) {
      const h = dot4(sixteencellSchlegelLift4(p, a), SIXTEENCELL_N4);
      maxPlane = Math.max(maxPlane, Math.abs(h + a / 2));
    }
    assert(maxPlane < 1e-11, `projection lies on hyperplane p·n=−a/2 (${maxPlane})`);
    const E = sixteencellEdges4();
    let innerLen = 0, outerLen = 0;
    for (const [i, j] of E) {
      const len = dist4([...P[i], 0], [...P[j], 0]);
      const role = sixteencellEdgeRole(i, j);
      if (role === 'inner') innerLen = len;
      if (role === 'outer') outerLen = len;
    }
    assert(approx(innerLen, Math.SQRT2 * a, 1e-10), `inner tetra edge √2·a (eye=${eye})`);
    assert(approx(outerLen, Math.SQRT2 * a * s, 1e-10), `outer tetra edge √2·a·s (eye=${eye})`);
    for (const plane of ['xy', 'zw']) {
      const pt = sixteencellRotationPlanePoint(a, eye, plane, 0.25);
      assert(pt && pt.every(Number.isFinite), `rotation plane ${plane} reference point finite`);
      assert(approx(dot4(sixteencellSchlegelLift4(pt, a), SIXTEENCELL_N4), -a / 2, 1e-10), `rotation plane ${plane} on hyperplane`);
    }
  }
  {
    const p = [1.2, -0.7, 0.4];
    const c = [1, 2, 3];
    for (const axis of SIXTEENCELL_AXES) {
      const q = sixteencellOrient(axis, [0, 0, 0], p);
      assert(approx(norm3(q), norm3(p), 1e-12), `orient ${axis} preserves norm`);
      assert(approx(dist3(q, sixteencellOrient(axis, c, p)), norm3(c), 1e-12), `orient ${axis} translates by center`);
    }
  }
}
function dist3(p, q) { return norm3(sub3(p, q)); }

section('E. dual 8-cell (tesseract)');
{
  for (const a of CASES.map((c) => c.a)) {
    const C = sixteencellCells4(a);
    const D = sixteencellDualVertices4(a);
    const DE = sixteencellDualEdges4();
    const DF = sixteencellDualFaces4();
    assert(D.length === 16 && DE.length === 32 && DF.length === 24, `dual counts 16/32/24 (a=${a})`);
    assert(sixteencellDualError(a, D, DE, DF, C) < 1e-12, `dual centers/norm/edges/square faces exact (a=${a})`);
    for (let k = 0; k < 16; k++) {
      assert(approx(norm4(D[k]), a / 2, 1e-12), `dual vertex norm a/2 (${k}, a=${a})`);
    }
    for (const [i, j] of DE) assert(approx(dist4(D[i], D[j]), a / 2, 1e-12), `dual edge a/2 (${i},${j})`);
  }
}

section('F. dirty input atomic rejection and palette');
{
  const bad = [
    null, undefined, [], 'sixteencell3d', 42,
    { a: 0 }, { a: 6 }, { a: 'abc' }, { a: null }, { a: NaN }, { a: Infinity },
    { eye: 0 }, { eye: 1 }, { eye: 11 }, { eye: 'x' },
    { alpha: -0.1 }, { alpha: 7 }, { beta: -1 }, { beta: 7 }, { alpha: 'x' }, { beta: null },
    { mode: 'bad' }, { mode: 3 }, { axis: 'w' }, { axis: null },
    { center: 'bad' }, { center: [1, 2] }, { center: [1, 2, 'x'] },
    { id: '' }, { id: 'bad id' }, { id: 42 },
    { opacity: 'x' }, { opacity: NaN },
    { innerColor: '#12345' }, { outerColor: 'red' }, { connectorColor: 123 },
    { rotationColor: '#gggggg' }, { dualColor: '' }, { axisColor: null },
    { frameColor: '#1234567' }, { pointColor: [] }, { labelColor: '#zzzzzz' },
    { vertexSize: 0 }, { vertexSize: 2 }, { vertexSize: 'x' },
    { labelLift: -0.1 }, { labelLift: 6 }, { labelLift: 'x' },
    { frameScale: 0 }, { frameScale: 3 }, { frameScale: 'x' },
    { asSchlegel: 'yes' }, { asRotation: 1 }, { asDual: 'true' }, { asFaces: 0 },
    { asAxis: 'x' }, { asFrame: [] }, { asPoints: null }, { asLabels: 1 }, { asReadouts: 'y' },
    { colors: ['#111111'] }, { colors: Array(9).fill(null) }, { colors: 'x' },
  ];
  for (const c of bad) {
    const r = resolveSixteencell3D(c, { objects: [] });
    assert(!r.ok && typeof r.error === 'string' && r.error.length > 0, `reject dirty: ${JSON.stringify(c)}`);
  }
  {
    const cmd = { a: '1.5', eye: '2.5', center: ['1', '2', '3'], alpha: '0.5', beta: '0.25' };
    const snap = JSON.stringify(cmd);
    const r = resolveSixteencell3D(cmd, { objects: [] });
    assert(r.ok && JSON.stringify(cmd) === snap, 'numeric strings accepted, cmd untouched');
  }
  {
    const modeCases = SIXTEENCELL_MODES.map((mode) => resolveSixteencell3D({ mode }, { objects: [] }));
    assert(modeCases.every((r) => r.ok && r.items.length > 0), 'all modes resolve');
    assert(modeCases[3].items.length < modeCases[0].items.length, 'skeleton mode fewer items than both');
  }
  {
    const r = resolveSixteencell3D({}, { objects: [] });
    const types = r.items.reduce((acc, x) => { acc[x.type] = (acc[x.type] || 0) + 1; return acc; }, {});
    assert(r.ok && r.items.length === 224 && types.line === 158 && types.point === 57 && types.label === 9,
      `default 224 items = 158 lines + 57 points + 9 labels (${JSON.stringify(types)})`);
    assert(r.meta.euler === 0 && approx(r.meta.scale, 1.4, 1e-12), 'default meta');
    assert(r.items.every((x) => /^#[0-9a-fA-F]{6}$/.test(x.color)), 'all colors valid hex');
    assert(r.items.every((x) => x.pos.length === 3 && x.p && typeof x.id === 'string'), 'all item shapes valid');
  }
  {
    const cmd = { mode: 'skeleton', a: 2 };
    const state = { objects: [{ id: 'sixteencell3d_sch_0_1' }, { id: 'sixteencell3d_v0' }] };
    const stateSnap = JSON.stringify(state);
    const r = resolveSixteencell3D(cmd, state);
    assert(JSON.stringify(state) === stateSnap, 'state untouched');
    assert(r.ok && r.items.every((x) => !['sixteencell3d_sch_0_1', 'sixteencell3d_v0'].includes(x.id)), 'id collision avoided');
    const r4 = resolveSixteencell3D({ id: 'T'.repeat(64), mode: 'skeleton' }, { objects: [{ id: 'T'.repeat(64) }] });
    assert(r4.ok && r4.items.every((x) => x.id.length <= 64 && x.id !== 'T'.repeat(64)), '64-char stem collision stays within 64');
  }
  {
    const colors = Array(9).fill('#123456');
    const r = resolveSixteencell3D({ mode: 'skeleton', colors, innerColor: '#abcdef', opacity: '0.5', vertexSize: '0.2' }, { objects: [] });
    assert(r.ok, 'explicit palette resolves');
    assert(r.items.filter((x) => x.type === 'line').every((x) => approx(x.opacity, 0.5, 1e-12)), 'explicit opacity');
    assert(r.items.some((x) => x.color === '#abcdef'), 'explicit innerColor applied');
    assert(r.items.filter((x) => x.type === 'point').every((x) => approx(x.p.s, 0.2, 1e-12)), 'explicit vertexSize');
  }
}

section('G. executor integration, state collision and api failure');
{
  let apiCalls = [];
  const api = { add: (o) => { apiCalls.push(o); return o.id; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sixteencell3d' }], api);
  assert(res.length === 1 && res[0].ok && res[0].op === 'sixteencell3d' && res[0].count === 224, 'executor default 224');
  assert(apiCalls.length === 224, 'api add called 224 times');
  assert(res[0].meta.euler === 0 && approx(res[0].meta.scale, 1.4, 1e-12), 'executor meta');
}
{
  let calls = 0;
  const api = {
    add: (o) => { calls++; if (calls === 3) return false; return o.id; },
    getState: () => ({ objects: [] }),
  };
  const res = applyBoard3DCommands([{ op: 'sixteencell3d', mode: 'skeleton' }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length === 1 && res[0].failed[0].error === '画板新建失败', 'api failure atomic report');
}
{
  const added = [];
  const api = { add: (o) => { added.push(o.id); return true; }, getState: () => ({ objects: [{ id: 'sixteencell3d_sch_0_1' }] }) };
  const res = applyBoard3DCommands([{ op: 'sixteencell3d', mode: 'skeleton' }], api);
  assert(res[0].ok && added.length === 24 && !added.includes('sixteencell3d_sch_0_1'), 'state id collision avoided');
}
{
  const api = { add: (o) => o.id, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'sixteencell3d', a: 99 }], api);
  assert(res.length === 1 && !res[0].ok && /a 需/.test(res[0].error), 'executor dirty input rejected');
}

section('H. protocol intent isolation and collaboration rules (static)');
{
  for (const s of ['画一个正十六胞体', '十六胞体', '16-cell', '16 cell', 'sixteencell3d', '4D正八面体', '四维正八面体',
    'cross-polytope', '正轴体', '画一个 16-cell 的 Schlegel 投影']) {
    assert(SIXTEENCELL_INTENT_RE.test(s) && isSixteencell3DIntent(s), `intent hits: ${s}`);
  }
  for (const s of ['画一个四维超立方体', 'tesseract', '超立方体', '8-cell', '画一个正方体', '画一个球',
    'draw a cube', '2D 十六胞体', '平面几何中的 16-cell', 'polyhedron3d 正多面体', '正多面体']) {
    assert(!isSixteencell3DIntent(s), `intent isolates: ${s}`);
  }
  assert(resolveBoardMode({ mode: '3d' }, '随便') === '3d', 'explicit 3d wins');
  assert(resolveBoardMode({ mode: '2d' }, '画一个正十六胞体') === '2d', 'explicit 2d wins');
  assert(resolveBoardMode({}, '画一个正十六胞体') === '2d', 'without detect3d default stays 2D');
  assert(resolveBoardMode({ detect3d: true }, '画一个正十六胞体') === '3d', 'detect3d routes 16-cell to 3D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_TESSERACT_PROMPT && BOARD3D_MONKEY_PROMPT
    && BOARD3D_SIXTEENCELL_PROMPT.includes('sixteencell3d') && isBoard3DIntent('画一个正方体'), 'history prompts intact');
  assert(BOARD3D_SIXTEENCELL_PROMPT_OPS.length === 1 && BOARD3D_SIXTEENCELL_PROMPT_OPS[0] === 'sixteencell3d', 'prompt ops standalone');
}
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_SIXTEENCELL_PROMPT') > np.lastIndexOf('BOARD3D_TESSERACT_PROMPT'), 'new section appended after D135');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isTesseract3DIntent'), '2D main prompt and D135 intact');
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
  assert(n.some((l) => l.includes('isSixteencell3DIntent') && l.includes('BOARD3D_SIXTEENCELL_PROMPT')), 'backend guards sixteencell3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'sixteencell3d'"), 'command palette registers sixteencell3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'tesseract3d'") && n.join('\n').includes("n:'monkeysaddle3d'"), 'D135/D134 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 141 ops')), 'registry comment updated to 136 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'sixteencell3d'"), 'AI readout column registers sixteencell3d');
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
  const as = [0.2, 0.75, 1, 3.5, 5];
  const eyes = [1.5, 2, 3, 6, 10];
  const angles = [0, 0.37, 1.9, 4.2, 2 * Math.PI];
  for (const a of as) {
    for (const eye of eyes) {
      const s = sixteencellSchlegelRatio(eye);
      const V = sixteencellVertices4(a);
      const P = V.map((p) => sixteencellSchlegelProject4(p, a, eye));
      for (let axis = 0; axis < 4; axis++) {
        for (let k = 0; k < 3; k++) assert(approx(P[2 * axis + 1][k], -s * P[2 * axis][k], 1e-10), `grid Schlegel inversion a=${a} eye=${eye} axis=${axis}`);
      }
      for (const alpha of angles) {
        for (const beta of angles) {
          const g = sixteencellGeometry({ a, eye, alpha, beta });
          assert(g.ok, `grid geometry ok a=${a} eye=${eye} α=${alpha} β=${beta}`);
          assert(g.maxNormErr < 1e-9 && g.maxPairErr < 1e-9 && g.maxRotEdgeErr < 1e-9, `grid 4D norms/pairs/edges a=${a} eye=${eye}`);
          assert(g.maxOrthoErr < 1e-11 && g.maxDetErr < 1e-11, `grid rotation orthogonal a=${a} eye=${eye}`);
          assert(g.maxSchlegelInvErr < 1e-9 && g.maxPlaneErr < 1e-9, `grid Schlegel plane/inversion a=${a},eye=${eye},α=${alpha},β=${beta}`);
          assert(g.maxFaceLenErr < 1e-9 && g.maxFaceAreaErr < 1e-9 && g.maxCellEdgeErr < 1e-9 && g.maxHyperErr < 1e-9,
            `grid face/cell/hypervolume a=${a},eye=${eye}`);
          assert(g.maxDualErr < 1e-9 && g.euler === 0, `grid dual/euler a=${a},eye=${eye}`);
        }
      }
    }
  }
}
{
  const axes = SIXTEENCELL_AXES;
  const centers = [[0, 0, 0], [1, -2, 3], [-4, 0.5, 2.5]];
  const modes = SIXTEENCELL_MODES;
  for (const mode of modes) {
    for (const axis of axes) {
      for (const center of centers) {
        const r = resolveSixteencell3D({ mode, axis, center, a: 1.25, eye: 2.4, alpha: 0.4, beta: 0.9 }, { objects: [] });
        assert(r.ok && r.items.length > 0, `mode/axis/center resolve ${mode}/${axis}/${center}`);
        assert(r.items.every((x) => x.pos.length === 3 && x.pos.every(Number.isFinite)), 'item positions finite');
        assert(r.meta.euler === 0 && r.meta.itemCount === r.items.length, 'meta consistent');
        assert(r.items.every((x) => x.id.length <= 64), 'ids within 64 chars');
        assert(new Set(r.items.map((x) => x.id)).size === r.items.length, 'ids unique');
      }
    }
  }
}
{
  const n = resolveSixteencell3D({ asReadouts: true }, { objects: [] });
  assert(n.ok && n.meta.hyperVolume > 0 && approx(n.meta.hyperVolume, 2 / 3, 1e-12), 'default 4D hypervolume 2/3');
  assert(approx(n.meta.cellVolume, 1 / 3, 1e-12) && approx(n.meta.faceAreaTotal, 16 * Math.sqrt(3), 1e-12), 'cell volume and total face area');
  assert(n.meta.maxPlaneErr < 1e-11 && n.meta.maxSchlegelInvErr < 1e-11 && n.meta.maxDualErr < 1e-11, 'default readouts residuals');
  assert(n.items.filter((x) => x.type === 'label').some((x) => x.text.includes('8−24+32−16=0')), 'Euler label present');
  assert(n.items.filter((x) => x.type === 'label').some((x) => x.text.includes('2a⁴/3')), 'hypervolume readout present');
}

console.log('\npassed ' + passed + ', failed ' + failed);
if (failed > 0) process.exit(1);
