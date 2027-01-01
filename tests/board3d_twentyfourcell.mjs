/**
 * 24-cell (twentyfourcell3d · D137) headless regression.
 * Run: node tests/board3d_twentyfourcell.mjs
 */
import {
  TWENTYFOURCELL_INTENT_RE, isTwentyfourcell3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_TWENTYFOURCELL_PROMPT, BOARD3D_TWENTYFOURCELL_PROMPT_OPS,
  BOARD3D_SIXTEENCELL_PROMPT, BOARD3D_TESSERACT_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_TWENTYFOURCELL_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  TWENTYFOURCELL_A_DEFAULT, TWENTYFOURCELL_A_MIN, TWENTYFOURCELL_A_MAX,
  TWENTYFOURCELL_EYE_DEFAULT, TWENTYFOURCELL_EYE_MIN, TWENTYFOURCELL_EYE_MAX,
  TWENTYFOURCELL_ALPHA_DEFAULT, TWENTYFOURCELL_BETA_DEFAULT,
  TWENTYFOURCELL_ANGLE_MIN, TWENTYFOURCELL_ANGLE_MAX,
  TWENTYFOURCELL_MODE_DEFAULT, TWENTYFOURCELL_MODES, TWENTYFOURCELL_AXES, TWENTYFOURCELL_COLORS,
  TWENTYFOURCELL_VERTEX_SIZE_DEFAULT, TWENTYFOURCELL_VERTEX_SIZE_MIN, TWENTYFOURCELL_VERTEX_SIZE_MAX,
  TWENTYFOURCELL_LABEL_LIFT_DEFAULT, TWENTYFOURCELL_FRAME_SCALE_DEFAULT,
  TWENTYFOURCELL_FRAME_SCALE_MIN, TWENTYFOURCELL_FRAME_SCALE_MAX,
  TWENTYFOURCELL_ROTATION_SEGMENTS, TWENTYFOURCELL_TOL,
  TWENTYFOURCELL_V, TWENTYFOURCELL_E, TWENTYFOURCELL_F, TWENTYFOURCELL_C,
  TWENTYFOURCELL_DUAL_V, TWENTYFOURCELL_DUAL_E, TWENTYFOURCELL_DUAL_F, TWENTYFOURCELL_DUAL_C,
  TWENTYFOURCELL_N4, TWENTYFOURCELL_B4, TWENTYFOURCELL_H_RATIO,
  add4, sub4, mul4, dot4, norm4, dist4,
  add3, sub3, mul3, dot3, norm3, cross3, r4Vec,
  twentyfourcellVertices4, twentyfourcellIsEdge, twentyfourcellEdges4,
  twentyfourcellFaces4, twentyfourcellCells4, twentyfourcellDualVertices4,
  twentyfourcellDualEdges4, twentyfourcellDualFaces4, twentyfourcellEdgeRole,
  twentyfourcellDoubleRotate4, twentyfourcellRotationMatrix4,
  twentyfourcellSchlegelProject4, twentyfourcellSchlegelLift4,
  twentyfourcellSchlegelRatio, twentyfourcellOrient, twentyfourcellRotationPlanePoint,
  twentyfourcellOrthogonalityError, twentyfourcellFaceError, twentyfourcellCellError,
  twentyfourcellDualError, twentyfourcellGeometry, resolveTwentyfourcell3D,
} from '../js/board3d-twentyfourcell.js';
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

const CASES = [
  { a: 1, eye: 4, alpha: 0, beta: 0 },
  { a: 0.2, eye: 1.5, alpha: 0.7, beta: 1.2 },
  { a: 5, eye: 10, alpha: Math.PI / 3, beta: Math.PI / 4 },
  { a: 1.5, eye: 2.2, alpha: 2.5, beta: 5.7 },
  { a: 0.8, eye: 1.6, alpha: 6.283185307179586, beta: 0 },
  { a: 2.5, eye: 3.5, alpha: 0, beta: 2 * Math.PI },
];

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 144 && BOARD3D_ALL_CMDS[136] === 'twentyfourcell3d'
  && BOARD3D_ALL_CMDS[135] === 'sixteencell3d' && BOARD3D_ALL_CMDS[134] === 'tesseract3d', 'registry 137, last = twentyfourcell3d');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_TWENTYFOURCELL_OPS.length === 1 && BOARD3D_TWENTYFOURCELL_OPS[0] === 'twentyfourcell3d', 'ops standalone');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('twentyfourcell3d')), 'new command not in frozen historical prefixes');
assert(TWENTYFOURCELL_A_DEFAULT === 1 && TWENTYFOURCELL_A_MIN === 0.2 && TWENTYFOURCELL_A_MAX === 5, 'a domain');
assert(TWENTYFOURCELL_EYE_DEFAULT === 4 && TWENTYFOURCELL_EYE_MIN === 1.5 && TWENTYFOURCELL_EYE_MAX === 10, 'eye domain');
assert(TWENTYFOURCELL_ALPHA_DEFAULT === 0 && TWENTYFOURCELL_BETA_DEFAULT === 0 && TWENTYFOURCELL_ANGLE_MIN === 0
  && approx(TWENTYFOURCELL_ANGLE_MAX, 2 * Math.PI, 1e-12), 'angle domain');
assert(TWENTYFOURCELL_MODE_DEFAULT === 'both' && TWENTYFOURCELL_MODES.join(',') === 'both,schlegel,rotation,skeleton', 'mode domain');
assert(TWENTYFOURCELL_AXES.join(',') === 'x,y,z' && TWENTYFOURCELL_COLORS.length === 9, 'axes and palette');
assert(TWENTYFOURCELL_VERTEX_SIZE_DEFAULT === 0.085 && TWENTYFOURCELL_VERTEX_SIZE_MIN === 0.01
  && TWENTYFOURCELL_VERTEX_SIZE_MAX === 1 && TWENTYFOURCELL_LABEL_LIFT_DEFAULT === 0.15, 'vertex/label defaults');
assert(TWENTYFOURCELL_FRAME_SCALE_DEFAULT === 0.35 && TWENTYFOURCELL_FRAME_SCALE_MIN === 0.1
  && TWENTYFOURCELL_FRAME_SCALE_MAX === 2 && TWENTYFOURCELL_ROTATION_SEGMENTS === 48
  && TWENTYFOURCELL_TOL === 1e-9, 'frame/rotation defaults');
assert(TWENTYFOURCELL_V === 24 && TWENTYFOURCELL_E === 96 && TWENTYFOURCELL_F === 96 && TWENTYFOURCELL_C === 24, '24-cell combinatorics');
assert(TWENTYFOURCELL_DUAL_V === 24 && TWENTYFOURCELL_DUAL_E === 96
  && TWENTYFOURCELL_DUAL_F === 96 && TWENTYFOURCELL_DUAL_C === 24, 'self-dual combinatorics');
assert(TWENTYFOURCELL_V - TWENTYFOURCELL_E + TWENTYFOURCELL_F - TWENTYFOURCELL_C === 0, 'generalized Euler characteristic zero');
assert(approx(TWENTYFOURCELL_H_RATIO, 1 / Math.SQRT2, 1e-12), 'Schlegel facet plane constant 1/√2');

section('B. 4D combinatorics, vertices, edges, faces, cells');
{
  const a = 1.7;
  const V = twentyfourcellVertices4(a);
  const E = twentyfourcellEdges4(a);
  const F = twentyfourcellFaces4(a);
  const C = twentyfourcellCells4(a);
  assert(V.length === 24 && E.length === 96 && F.length === 96 && C.length === 24, 'counts 24/96/96/24');
  let axisCount = 0, halfCount = 0;
  for (let i = 0; i < 24; i++) {
    assert(approx(norm4(V[i]), a), `vertex ${i} norm = a`);
    if (i < 8) { axisCount++; assert(V[i].filter((x) => x !== 0).length === 1, `vertex ${i} on coordinate axis`); }
    else { halfCount++; assert(V[i].every((x) => approx(Math.abs(x), a / 2)), `vertex ${i} half-integer`); }
    // 中心对称：−V[i] 仍在顶点集中
    assert(V.some((q) => dist4(q, mul4(V[i], -1)) < 1e-12), `vertex ${i} antipode present`);
  }
  assert(axisCount === 8 && halfCount === 16, '8 axis + 16 half vertices');
  const degree = new Array(24).fill(0);
  for (const [i, j] of E) {
    degree[i]++; degree[j]++;
    assert(approx(dist4(V[i], V[j]), a), `edge ${i},${j} length a`);
    assert(approx(dot4(V[i], V[j]), a * a / 2), `edge ${i},${j} dot a²/2`);
  }
  assert(degree.every((d) => d === 8), 'every vertex has degree 8');
  const fe = twentyfourcellFaceError(a, F, V);
  assert(fe.maxLen < 1e-12 && fe.maxArea < 1e-12,
    `96 equilateral faces, area √3·a²/4 (${fe.maxLen}, ${fe.maxArea})`);
  const ce = twentyfourcellCellError(a, C, V);
  assert(ce.maxEdge < 1e-12 && ce.maxOpposite < 1e-12 && ce.maxHyperPlane < 1e-12 && ce.maxHyperErr < 1e-12,
    `24 octa cells, edge a, opposite √2·a, hyperplane a/√2, 4-volume 2a⁴ (${ce.maxEdge}, ${ce.maxOpposite}, ${ce.maxHyperPlane}, ${ce.maxHyperErr})`);
  assert(approx(ce.hyperVolume, 2 * a ** 4, 1e-12), '4-volume exact 2a⁴');
  assert(approx(Math.SQRT2 * a ** 3 / 3, ce.hyperVolume / (24 * (1 / 4) * (a / Math.SQRT2)), 1e-12), 'octahedron 3-volume √2·a³/3');
  for (const c of C) {
    assert(c.vertices.length === 6, 'octahedron cell has 6 vertices');
    let edges = 0;
    for (let u = 0; u < 6; u++) for (let v = u + 1; v < 6; v++) {
      if (twentyfourcellIsEdge(V[c.vertices[u]], V[c.vertices[v]], a)) edges++;
    }
    assert(edges === 12, 'octahedron cell has 12 edges');
    assert(approx(norm4(c.center4), a / Math.SQRT2), 'cell center norm a/√2');
  }
  let outer = 0, inner = 0, conn = 0;
  for (const [i, j] of E) {
    const r = twentyfourcellEdgeRole(i, j, V);
    if (r === 'outer') outer++;
    else if (r === 'inner') inner++;
    else conn++;
  }
  assert(outer === 12 && inner === 12 && conn === 72, 'edge roles 12 outer / 12 inner / 72 connectors');
}

section('C. 4D double rotation and invariants');
{
  assert(approx(dot4(TWENTYFOURCELL_N4, TWENTYFOURCELL_N4), 1, 1e-12), 'n unit');
  for (let i = 0; i < 3; i++) {
    assert(approx(dot4(TWENTYFOURCELL_B4[i], TWENTYFOURCELL_N4), 0, 1e-12), `b${i} ⟂ n`);
    assert(approx(norm4(TWENTYFOURCELL_B4[i]), 1, 1e-12), `b${i} unit`);
    for (let j = i + 1; j < 3; j++) assert(approx(dot4(TWENTYFOURCELL_B4[i], TWENTYFOURCELL_B4[j]), 0, 1e-12), `b${i} ⟂ b${j}`);
  }
  for (const { a, alpha, beta } of CASES) {
    const V = twentyfourcellVertices4(a);
    const R = V.map((p) => twentyfourcellDoubleRotate4(p, alpha, beta));
    const ortho = twentyfourcellOrthogonalityError(alpha, beta);
    assert(ortho.err < 1e-12 && ortho.det < 1e-12, `RᵀR=I₄, det=1 (α=${alpha}, β=${beta})`);
    for (let i = 0; i < 24; i++) {
      assert(approx(norm4(R[i]), a, 1e-11), `rotated vertex norm a (${a}, ${alpha}, ${beta})`);
      for (let j = 0; j < 24; j++) {
        assert(approx(dot4(R[i], R[j]), dot4(V[i], V[j]), 1e-11), `R preserves 4D inner product ${i},${j}`);
      }
    }
    const g = twentyfourcellGeometry({ a, eye: 4, alpha, beta });
    assert(g.ok && g.maxNormErr < 1e-11 && g.maxRotEdgeErr < 1e-11 && g.maxOrthoErr < 1e-12 && g.maxDetErr < 1e-12,
      `geometry invariants (a=${a}, α=${alpha}, β=${beta})`);
    assert(g.maxFaceLenErr < 1e-10 && g.maxFaceAreaErr < 1e-10 && g.maxCellEdgeErr < 1e-10 && g.maxHyperErr < 1e-10,
      `face/cell/hypervolume invariants (a=${a})`);
  }
}

section('D. Schlegel projection, scale ratio and orientation');
{
  for (const { a, eye } of CASES) {
    const s = twentyfourcellSchlegelRatio(eye);
    assert(approx(s, (Math.SQRT2 * eye - 1) / (Math.SQRT2 * eye + 1), 1e-12), `scale s (eye=${eye})`);
    assert(s > 0 && s < 1, 'inner octahedron strictly smaller than outer');
    const V = twentyfourcellVertices4(a);
    const P = V.map((p) => twentyfourcellSchlegelProject4(p, a, eye));
    assert(P.every((p) => p !== null), 'all 24 projected vertices finite');
    let maxInv = 0, maxOuter = 0, maxPlane = 0;
    for (let i = 0; i < 24; i++) {
      const p = V[i];
      const pn = dot4(p, TWENTYFOURCELL_N4);
      if (approx(pn, a / Math.SQRT2, 1e-10)) {
        for (let k = 0; k < 3; k++) maxOuter = Math.max(maxOuter, Math.abs(P[i][k] - dot4(p, TWENTYFOURCELL_B4[k])));
      }
      if (approx(pn, -a / Math.SQRT2, 1e-10)) {
        for (let k = 0; k < 3; k++) maxInv = Math.max(maxInv, Math.abs(P[i][k] - s * dot4(p, TWENTYFOURCELL_B4[k])));
      }
      const h = dot4(twentyfourcellSchlegelLift4(P[i], a), TWENTYFOURCELL_N4);
      maxPlane = Math.max(maxPlane, Math.abs(h - a / Math.SQRT2));
    }
    assert(maxOuter < 1e-10, `outer facet t=1 (${maxOuter})`);
    assert(maxInv < 1e-10, `inner facet Π(−p)=−s·Π(p) (${maxInv})`);
    assert(maxPlane < 1e-11, `projection lies on hyperplane p·n=a/√2 (${maxPlane})`);
    const E = twentyfourcellEdges4(a);
    let outerLen = 0, innerLen = 0, outerCount = 0, innerCount = 0;
    for (const [i, j] of E) {
      const len = dist4([...P[i], 0], [...P[j], 0]);
      const role = twentyfourcellEdgeRole(i, j, V);
      if (role === 'outer') { outerLen = len; outerCount++; }
      if (role === 'inner') { innerLen = len; innerCount++; }
    }
    assert(outerCount === 12 && innerCount === 12, '12 outer + 12 inner octahedron edges');
    assert(approx(outerLen, a, 1e-10), `outer octahedron edge a (eye=${eye})`);
    assert(approx(innerLen, a * s, 1e-10), `inner octahedron edge a·s (eye=${eye})`);
    for (const plane of ['xy', 'zw']) {
      const pt = twentyfourcellRotationPlanePoint(a, eye, plane, 0.25);
      assert(pt && pt.every(Number.isFinite), `rotation plane ${plane} reference point finite`);
      assert(approx(dot4(twentyfourcellSchlegelLift4(pt, a), TWENTYFOURCELL_N4), a / Math.SQRT2, 1e-10),
        `rotation plane ${plane} on hyperplane`);
    }
  }
  {
    const p = [1.2, -0.7, 0.4];
    const c = [1, 2, 3];
    for (const axis of TWENTYFOURCELL_AXES) {
      const q = twentyfourcellOrient(axis, [0, 0, 0], p);
      assert(approx(norm3(q), norm3(p), 1e-12), `orient ${axis} preserves norm`);
      assert(approx(dist3(q, twentyfourcellOrient(axis, c, p)), norm3(c), 1e-12), `orient ${axis} translates by center`);
    }
  }
}

section('E. self-dual 24-cell');
{
  for (const a of CASES.map((c) => c.a)) {
    const C = twentyfourcellCells4(a);
    const D = twentyfourcellDualVertices4(a);
    const DE = twentyfourcellDualEdges4(a);
    const DF = twentyfourcellDualFaces4(a);
    assert(D.length === 24 && DE.length === 96 && DF.length === 96, `dual counts 24/96/96 (a=${a})`);
    assert(twentyfourcellDualError(a, D, DE, DF, C) < 1e-12, `self-dual centers/norm/edges/faces exact (a=${a})`);
    for (let k = 0; k < 24; k++) {
      assert(approx(norm4(D[k]), a, 1e-12), `dual vertex norm a (${k}, a=${a})`);
      assert(approx(dist4(D[k], mul4(C[k].center4, Math.SQRT2)), 0, 1e-12), `dual vertex √2·cell center (${k})`);
    }
    for (const [i, j] of DE) assert(approx(dist4(D[i], D[j]), a, 1e-12), `dual edge a (${i},${j})`);
  }
}

section('F. dirty input atomic rejection and palette');
{
  const bad = [
    null, undefined, [], 'twentyfourcell3d', 42,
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
    const r = resolveTwentyfourcell3D(c, { objects: [] });
    assert(!r.ok && typeof r.error === 'string' && r.error.length > 0, `reject dirty: ${JSON.stringify(c)}`);
  }
  {
    const cmd = { a: '1.5', eye: '2.5', center: ['1', '2', '3'], alpha: '0.5', beta: '0.25' };
    const snap = JSON.stringify(cmd);
    const r = resolveTwentyfourcell3D(cmd, { objects: [] });
    assert(r.ok && JSON.stringify(cmd) === snap, 'numeric strings accepted, cmd untouched');
  }
  {
    const modeCases = TWENTYFOURCELL_MODES.map((mode) => resolveTwentyfourcell3D({ mode }, { objects: [] }));
    assert(modeCases.every((r) => r.ok && r.items.length > 0), 'all modes resolve');
    assert(modeCases[3].items.length < modeCases[0].items.length, 'skeleton mode fewer items than both');
  }
  {
    const r = resolveTwentyfourcell3D({}, { objects: [] });
    const types = r.items.reduce((acc, x) => { acc[x.type] = (acc[x.type] || 0) + 1; return acc; }, {});
    assert(r.ok && r.items.length === 448 && types.line === 294 && types.point === 145 && types.label === 9,
      `default 448 items = 294 lines + 145 points + 9 labels (${JSON.stringify(types)})`);
    assert(r.meta.euler === 0 && approx(r.meta.scale, (Math.SQRT2 * 4 - 1) / (Math.SQRT2 * 4 + 1), 1e-12), 'default meta');
    assert(r.items.every((x) => /^#[0-9a-fA-F]{6}$/.test(x.color)), 'all colors valid hex');
    assert(r.items.every((x) => x.pos.length === 3 && x.p && typeof x.id === 'string'), 'all item shapes valid');
  }
  {
    const cmd = { mode: 'skeleton', a: 2 };
    const state = { objects: [{ id: 'twentyfourcell3d_sch_0_1' }, { id: 'twentyfourcell3d_v0' }] };
    const stateSnap = JSON.stringify(state);
    const r = resolveTwentyfourcell3D(cmd, state);
    assert(JSON.stringify(state) === stateSnap, 'state untouched');
    assert(r.ok && r.items.every((x) => !['twentyfourcell3d_sch_0_1', 'twentyfourcell3d_v0'].includes(x.id)), 'id collision avoided');
    const r4 = resolveTwentyfourcell3D({ id: 'T'.repeat(64), mode: 'skeleton' }, { objects: [{ id: 'T'.repeat(64) }] });
    assert(r4.ok && r4.items.every((x) => x.id.length <= 64 && x.id !== 'T'.repeat(64)), '64-char stem collision stays within 64');
  }
  {
    const colors = Array(9).fill('#123456');
    const r = resolveTwentyfourcell3D({ mode: 'skeleton', colors, innerColor: '#abcdef', opacity: '0.5', vertexSize: '0.2' }, { objects: [] });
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
  const res = applyBoard3DCommands([{ op: 'twentyfourcell3d' }], api);
  assert(res.length === 1 && res[0].ok && res[0].op === 'twentyfourcell3d' && res[0].count === 448, 'executor default 448');
  assert(apiCalls.length === 448, 'api add called 448 times');
  assert(res[0].meta.euler === 0 && approx(res[0].meta.hyperVolume, 2, 1e-12), 'executor meta');
}
{
  let calls = 0;
  const api = {
    add: (o) => { calls++; if (calls === 3) return false; return o.id; },
    getState: () => ({ objects: [] }),
  };
  const res = applyBoard3DCommands([{ op: 'twentyfourcell3d', mode: 'skeleton' }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length === 1 && res[0].failed[0].error === '画板新建失败', 'api failure atomic report');
}
{
  const added = [];
  const api = { add: (o) => { added.push(o.id); return true; }, getState: () => ({ objects: [{ id: 'twentyfourcell3d_sch_0_1' }] }) };
  const res = applyBoard3DCommands([{ op: 'twentyfourcell3d', mode: 'skeleton' }], api);
  assert(res[0].ok && added.length === 96 && !added.includes('twentyfourcell3d_sch_0_1'), 'state id collision avoided');
}
{
  const api = { add: (o) => o.id, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'twentyfourcell3d', a: 99 }], api);
  assert(res.length === 1 && !res[0].ok && /a 需/.test(res[0].error), 'executor dirty input rejected');
}

section('H. protocol intent isolation and collaboration rules (static)');
{
  for (const s of ['画一个正二十四胞体', '二十四胞体', '24-cell', '24 cell', 'twentyfourcell3d',
    '24胞体', 'icositetrachoron', '画一个 24-cell 的 Schlegel 投影']) {
    assert(TWENTYFOURCELL_INTENT_RE.test(s) && isTwentyfourcell3DIntent(s), `intent hits: ${s}`);
  }
  for (const s of ['画一个四维超立方体', 'tesseract', '超立方体', '8-cell', '画一个正十六胞体', '16-cell',
    '十六胞体', 'cross-polytope', '画一个正方体', '画一个球', 'draw a cube', '2D 二十四胞体',
    '平面几何中的 24-cell', 'polyhedron3d 正多面体', '正多面体']) {
    assert(!isTwentyfourcell3DIntent(s), `intent isolates: ${s}`);
  }
  assert(resolveBoardMode({ mode: '3d' }, '随便') === '3d', 'explicit 3d wins');
  assert(resolveBoardMode({ mode: '2d' }, '画一个正二十四胞体') === '2d', 'explicit 2d wins');
  assert(resolveBoardMode({}, '画一个正二十四胞体') === '2d', 'without detect3d default stays 2D');
  assert(resolveBoardMode({ detect3d: true }, '画一个正二十四胞体') === '3d', 'detect3d routes 24-cell to 3D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_TESSERACT_PROMPT && BOARD3D_SIXTEENCELL_PROMPT
    && BOARD3D_TWENTYFOURCELL_PROMPT.includes('twentyfourcell3d') && isBoard3DIntent('画一个正方体'), 'history prompts intact');
  assert(BOARD3D_TWENTYFOURCELL_PROMPT_OPS.length === 1 && BOARD3D_TWENTYFOURCELL_PROMPT_OPS[0] === 'twentyfourcell3d', 'prompt ops standalone');
}
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_TWENTYFOURCELL_PROMPT') > np.lastIndexOf('BOARD3D_SIXTEENCELL_PROMPT'), 'new section appended after D136');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isSixteencell3DIntent'), '2D main prompt and D136 intact');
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
  assert(n.some((l) => l.includes('isTwentyfourcell3DIntent') && l.includes('BOARD3D_TWENTYFOURCELL_PROMPT')), 'backend guards twentyfourcell3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'twentyfourcell3d'"), 'command palette registers twentyfourcell3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'sixteencell3d'") && n.join('\n').includes("n:'tesseract3d'"), 'D136/D135 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 144 ops')), 'registry comment updated to 137 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'twentyfourcell3d'"), 'AI readout column registers twentyfourcell3d');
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
  const eyes = [1.5, 2, 4, 6, 10];
  const angles = [0, 0.37, 1.9, 4.2, 2 * Math.PI];
  for (const a of as) {
    for (const eye of eyes) {
      const s = twentyfourcellSchlegelRatio(eye);
      const V = twentyfourcellVertices4(a);
      const P = V.map((p) => twentyfourcellSchlegelProject4(p, a, eye));
      for (let i = 0; i < 24; i++) {
        const p = V[i];
        if (approx(dot4(p, TWENTYFOURCELL_N4), -a / Math.SQRT2, 1e-10)) {
          for (let k = 0; k < 3; k++) assert(approx(P[i][k], s * dot4(p, TWENTYFOURCELL_B4[k]), 1e-10),
            `grid Schlegel inversion a=${a} eye=${eye} i=${i}`);
        }
      }
      for (const alpha of angles) {
        for (const beta of angles) {
          const g = twentyfourcellGeometry({ a, eye, alpha, beta });
          assert(g.ok, `grid geometry ok a=${a} eye=${eye} α=${alpha} β=${beta}`);
          assert(g.maxNormErr < 1e-9 && g.maxPairErr < 1e-9 && g.maxRotEdgeErr < 1e-9, `grid 4D norms/pairs/edges a=${a} eye=${eye}`);
          assert(g.maxOrthoErr < 1e-11 && g.maxDetErr < 1e-11, `grid rotation orthogonal a=${a} eye=${eye}`);
          assert(g.maxSchlegelInvErr < 1e-9 && g.maxOuterErr < 1e-9 && g.maxPlaneErr < 1e-9,
            `grid Schlegel plane/inversion a=${a},eye=${eye},α=${alpha},β=${beta}`);
          assert(g.maxFaceLenErr < 1e-9 && g.maxFaceAreaErr < 1e-9 && g.maxCellEdgeErr < 1e-9 && g.maxCellOppositeErr < 1e-9
            && g.maxCellHyperPlaneErr < 1e-9 && g.maxHyperErr < 1e-9, `grid face/cell/hypervolume a=${a},eye=${eye}`);
          assert(g.maxDualErr < 1e-9 && g.euler === 0, `grid self-dual/euler a=${a},eye=${eye}`);
        }
      }
    }
  }
}
{
  const axes = TWENTYFOURCELL_AXES;
  const centers = [[0, 0, 0], [1, -2, 3], [-4, 0.5, 2.5]];
  const modes = TWENTYFOURCELL_MODES;
  for (const mode of modes) {
    for (const axis of axes) {
      for (const center of centers) {
        const r = resolveTwentyfourcell3D({ mode, axis, center, a: 1.25, eye: 2.4, alpha: 0.4, beta: 0.9 }, { objects: [] });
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
  const n = resolveTwentyfourcell3D({ asReadouts: true }, { objects: [] });
  assert(n.ok && approx(n.meta.hyperVolume, 2, 1e-12) && approx(n.meta.cellVolume, Math.SQRT2 / 3, 1e-12),
    'default 4D hypervolume 2a⁴ and octahedron 3-volume √2·a³/3');
  assert(approx(n.meta.faceAreaTotal, 24 * Math.sqrt(3), 1e-12), 'total face area 96·√3·a²/4 = 24√3·a²');
  assert(n.meta.maxPlaneErr < 1e-11 && n.meta.maxSchlegelInvErr < 1e-11 && n.meta.maxDualErr < 1e-11, 'default readouts residuals');
  assert(n.items.filter((x) => x.type === 'label').some((x) => x.text.includes('24−96+96−24=0')), 'Euler label present');
  assert(n.items.filter((x) => x.type === 'label').some((x) => x.text.includes('2a⁴')), 'hypervolume readout present');
}

console.log('\npassed ' + passed + ', failed ' + failed);
if (failed > 0) process.exit(1);
