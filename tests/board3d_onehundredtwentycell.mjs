/**
 * 120-cell (onehundredtwentycell3d · D139) headless regression.
 * Run: node tests/board3d_onehundredtwentycell.mjs
 */
import {
  ONEHUNDREDTWENTYCELL_INTENT_RE, isOnehundredtwentycell3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_ONEHUNDREDTWENTYCELL_PROMPT, BOARD3D_ONEHUNDREDTWENTYCELL_PROMPT_OPS,
  BOARD3D_SIXHUNDREDCELL_PROMPT, BOARD3D_TWENTYFOURCELL_PROMPT,
  BOARD3D_SIXTEENCELL_PROMPT, BOARD3D_TESSERACT_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_ONEHUNDREDTWENTYCELL_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  ONEHUNDREDTWENTYCELL_A_DEFAULT, ONEHUNDREDTWENTYCELL_A_MIN, ONEHUNDREDTWENTYCELL_A_MAX,
  ONEHUNDREDTWENTYCELL_EYE_DEFAULT, ONEHUNDREDTWENTYCELL_EYE_MIN, ONEHUNDREDTWENTYCELL_EYE_MAX,
  ONEHUNDREDTWENTYCELL_ALPHA_DEFAULT, ONEHUNDREDTWENTYCELL_BETA_DEFAULT,
  ONEHUNDREDTWENTYCELL_ANGLE_MIN, ONEHUNDREDTWENTYCELL_ANGLE_MAX,
  ONEHUNDREDTWENTYCELL_MODE_DEFAULT, ONEHUNDREDTWENTYCELL_MODES, ONEHUNDREDTWENTYCELL_AXES,
  ONEHUNDREDTWENTYCELL_COLORS, ONEHUNDREDTWENTYCELL_VERTEX_SIZE_DEFAULT,
  ONEHUNDREDTWENTYCELL_VERTEX_SIZE_MIN, ONEHUNDREDTWENTYCELL_VERTEX_SIZE_MAX,
  ONEHUNDREDTWENTYCELL_LABEL_LIFT_DEFAULT, ONEHUNDREDTWENTYCELL_FRAME_SCALE_DEFAULT,
  ONEHUNDREDTWENTYCELL_FRAME_SCALE_MIN, ONEHUNDREDTWENTYCELL_FRAME_SCALE_MAX,
  ONEHUNDREDTWENTYCELL_ROTATION_SEGMENTS, ONEHUNDREDTWENTYCELL_TOL,
  ONEHUNDREDTWENTYCELL_V, ONEHUNDREDTWENTYCELL_E, ONEHUNDREDTWENTYCELL_F, ONEHUNDREDTWENTYCELL_C,
  ONEHUNDREDTWENTYCELL_DUAL_V, ONEHUNDREDTWENTYCELL_DUAL_E, ONEHUNDREDTWENTYCELL_DUAL_F,
  ONEHUNDREDTWENTYCELL_DUAL_C, ONEHUNDREDTWENTYCELL_PHI, ONEHUNDREDTWENTYCELL_EDGE_RATIO,
  ONEHUNDREDTWENTYCELL_H_RATIO, ONEHUNDREDTWENTYCELL_CELL_VOLUME_RATIO,
  ONEHUNDREDTWENTYCELL_HYPER_RATIO, ONEHUNDREDTWENTYCELL_N4, ONEHUNDREDTWENTYCELL_B4,
  ONEHUNDREDTWENTYCELL_H, add4, sub4, mul4, dot4, norm4, dist4,
  add3, sub3, mul3, norm3, r4Vec,
  onehundredtwentycellVertices4, onehundredtwentycellEdges4,
  onehundredtwentycellPentagonFaces4, onehundredtwentycellDodecahedronCells4,
  onehundredtwentycellEdgeRole, onehundredtwentycellDoubleRotate4,
  onehundredtwentycellRotationMatrix4, onehundredtwentycellSchlegelProject4,
  onehundredtwentycellSchlegelLift4, onehundredtwentycellSchlegelRatio,
  onehundredtwentycellOrient, onehundredtwentycellRotationPlanePoint,
  onehundredtwentycellOrthogonalityError, onehundredtwentycellCross4,
  onehundredtwentycellPentagonError, onehundredtwentycellCellError,
  onehundredtwentycellDualError, onehundredtwentycellGeometry,
  resolveOnehundredtwentycell3D,
} from '../js/board3d-onehundredtwentycell.js';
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

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 141 && BOARD3D_ALL_CMDS[138] === 'onehundredtwentycell3d'
  && BOARD3D_ALL_CMDS[137] === 'sixhundredcell3d' && BOARD3D_ALL_CMDS[136] === 'twentyfourcell3d',
'registry 140, [138] = onehundredtwentycell3d');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_ONEHUNDREDTWENTYCELL_OPS.length === 1 && BOARD3D_ONEHUNDREDTWENTYCELL_OPS[0] === 'onehundredtwentycell3d', 'ops standalone');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('onehundredtwentycell3d')), 'new command not in frozen historical prefixes');
assert(ONEHUNDREDTWENTYCELL_A_DEFAULT === 1 && ONEHUNDREDTWENTYCELL_A_MIN === 0.2 && ONEHUNDREDTWENTYCELL_A_MAX === 5, 'a domain');
assert(ONEHUNDREDTWENTYCELL_EYE_DEFAULT === 4 && ONEHUNDREDTWENTYCELL_EYE_MIN === 1.5 && ONEHUNDREDTWENTYCELL_EYE_MAX === 10, 'eye domain');
assert(ONEHUNDREDTWENTYCELL_ALPHA_DEFAULT === 0 && ONEHUNDREDTWENTYCELL_BETA_DEFAULT === 0 && ONEHUNDREDTWENTYCELL_ANGLE_MIN === 0
  && approx(ONEHUNDREDTWENTYCELL_ANGLE_MAX, 2 * Math.PI, 1e-12), 'angle domain');
assert(ONEHUNDREDTWENTYCELL_MODE_DEFAULT === 'both' && ONEHUNDREDTWENTYCELL_MODES.join(',') === 'both,schlegel,rotation,skeleton', 'mode domain');
assert(ONEHUNDREDTWENTYCELL_AXES.join(',') === 'x,y,z' && ONEHUNDREDTWENTYCELL_COLORS.length === 9, 'axes and palette');
assert(ONEHUNDREDTWENTYCELL_VERTEX_SIZE_DEFAULT === 0.035 && ONEHUNDREDTWENTYCELL_VERTEX_SIZE_MIN === 0.01
  && ONEHUNDREDTWENTYCELL_VERTEX_SIZE_MAX === 1 && ONEHUNDREDTWENTYCELL_LABEL_LIFT_DEFAULT === 0.15, 'vertex/label defaults');
assert(ONEHUNDREDTWENTYCELL_FRAME_SCALE_DEFAULT === 0.35 && ONEHUNDREDTWENTYCELL_FRAME_SCALE_MIN === 0.1
  && ONEHUNDREDTWENTYCELL_FRAME_SCALE_MAX === 2 && ONEHUNDREDTWENTYCELL_ROTATION_SEGMENTS === 48
  && ONEHUNDREDTWENTYCELL_TOL === 1e-9, 'frame/rotation defaults');
assert(ONEHUNDREDTWENTYCELL_V === 600 && ONEHUNDREDTWENTYCELL_E === 1200
  && ONEHUNDREDTWENTYCELL_F === 720 && ONEHUNDREDTWENTYCELL_C === 120, '120-cell combinatorics');
assert(ONEHUNDREDTWENTYCELL_DUAL_V === 120 && ONEHUNDREDTWENTYCELL_DUAL_E === 720
  && ONEHUNDREDTWENTYCELL_DUAL_F === 1200 && ONEHUNDREDTWENTYCELL_DUAL_C === 600, 'dual 600-cell combinatorics');
assert(ONEHUNDREDTWENTYCELL_V - ONEHUNDREDTWENTYCELL_E + ONEHUNDREDTWENTYCELL_F - ONEHUNDREDTWENTYCELL_C === 0, 'Euler characteristic zero');
assert(ONEHUNDREDTWENTYCELL_DUAL_V - ONEHUNDREDTWENTYCELL_DUAL_E + ONEHUNDREDTWENTYCELL_DUAL_F - ONEHUNDREDTWENTYCELL_DUAL_C === 0, 'dual Euler zero');
assert(approx(ONEHUNDREDTWENTYCELL_PHI, (1 + Math.sqrt(5)) / 2, 1e-14), 'golden ratio φ');
assert(approx(ONEHUNDREDTWENTYCELL_EDGE_RATIO, 1 / (ONEHUNDREDTWENTYCELL_PHI ** 2 * Math.SQRT2), 1e-14)
  && approx(ONEHUNDREDTWENTYCELL_EDGE_RATIO, 0.2700907567377264, 1e-14), 'edge ratio 1/(φ²√2)');
assert(approx(ONEHUNDREDTWENTYCELL_H_RATIO, Math.sqrt((2 + 3 * ONEHUNDREDTWENTYCELL_PHI) / 8), 1e-14)
  && approx(ONEHUNDREDTWENTYCELL_H, 0.9256147934109581, 1e-14), 'h/a = √((2+3φ)/8)');
assert(approx(ONEHUNDREDTWENTYCELL_HYPER_RATIO, 4.1926274578121046, 1e-12)
  && approx(ONEHUNDREDTWENTYCELL_HYPER_RATIO,
    15 * (15 + 7 * Math.sqrt(5)) * Math.sqrt(2 + 3 * ONEHUNDREDTWENTYCELL_PHI) / (16 * ONEHUNDREDTWENTYCELL_PHI ** 6), 1e-12),
'hypervolume closed form');
assert(approx(ONEHUNDREDTWENTYCELL_CELL_VOLUME_RATIO, (15 + 7 * Math.sqrt(5)) / 4 * ONEHUNDREDTWENTYCELL_EDGE_RATIO ** 3, 1e-14), 'dodecahedron 3-volume');
assert(approx(dot4(ONEHUNDREDTWENTYCELL_N4, ONEHUNDREDTWENTYCELL_N4), 1, 1e-14), 'unit outer normal n=e₁');
assert(ONEHUNDREDTWENTYCELL_B4.length === 3 && ONEHUNDREDTWENTYCELL_B4.every((b) => approx(dot4(b, b), 1, 1e-14)), 'orthonormal basis');
for (let i = 0; i < 3; i++) {
  assert(approx(dot4(ONEHUNDREDTWENTYCELL_B4[i], ONEHUNDREDTWENTYCELL_N4), 0, 1e-14), `b${i + 1} ⟂ n`);
  for (let j = i + 1; j < 3; j++) assert(approx(dot4(ONEHUNDREDTWENTYCELL_B4[i], ONEHUNDREDTWENTYCELL_B4[j]), 0, 1e-14), `b${i + 1} ⟂ b${j + 1}`);
}
assert(approx(norm4(onehundredtwentycellCross4([1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0])), 1, 1e-14), '4D cross4 utility');

section('B. 600 vertices, 1200 edges, 720 pentagons, 120 dodecahedral cells and dual 600-cell');
{
  const a = 1.7;
  const V = onehundredtwentycellVertices4(a);
  const E = onehundredtwentycellEdges4(a);
  const F = onehundredtwentycellPentagonFaces4(a, V);
  const C = onehundredtwentycellDodecahedronCells4(a, V, F);
  assert(V.length === 600 && E.length === 1200 && F.length === 720 && C.length === 120, '600/1200/720/120 counts');
  assert(V.every((p) => approx(norm4(p), a, 1e-12)), 'all 600 vertices norm a');
  const deg = new Array(600).fill(0);
  const edge = a * ONEHUNDREDTWENTYCELL_EDGE_RATIO;
  for (const [i, j] of E) {
    deg[i]++; deg[j]++;
    assert(approx(dist4(V[i], V[j]), edge, 1e-11), 'all 1200 edges length ℓ');
    const role = onehundredtwentycellEdgeRole(i, j, V, a);
    assert(['outer', 'inner', 'connector'].includes(role), 'edge role valid');
  }
  assert(deg.every((d) => d === 4), 'every vertex degree 4');
  const outerEdges = E.filter(([i, j]) => onehundredtwentycellEdgeRole(i, j, V, a) === 'outer').length;
  const innerEdges = E.filter(([i, j]) => onehundredtwentycellEdgeRole(i, j, V, a) === 'inner').length;
  assert(outerEdges === 30 && innerEdges === 30 && E.length - outerEdges - innerEdges === 1140, 'edge roles 30/30/1140');

  const pentErr = onehundredtwentycellPentagonError(a, F, V);
  assert(pentErr.maxEdge < 1e-11 && pentErr.maxDiag < 1e-11 && pentErr.maxPlane < 1e-11 && pentErr.maxArea < 1e-11,
    '720 regular planar pentagons: edge ℓ, diagonal φℓ, 2D coplanar, area closed form');
  const cellErr = onehundredtwentycellCellError(a, C, V, E);
  assert(cellErr.maxCellErr === 0 && cellErr.maxEdge < 1e-11 && cellErr.maxHyperPlane < 1e-11
    && cellErr.maxHyperErr < 1e-10, '120 dodecahedral cells: 20/30/12, hyperplane, hypervolume');
  assert(C.every((c) => c.vertices.length === 20 && c.edges.length === 30 && c.faces.length === 12), 'dodecahedron combinatorics');
  const g = onehundredtwentycellGeometry({ a });
  assert(g.dual4.length === 120 && g.dualEdges4.length === 720 && g.maxDualErr < 1e-11, 'dual 600-cell 120/720 and edge a/φ');
  assert(onehundredtwentycellDualError(a, g.dual4, g.dualEdges4).maxErr < 1e-11, 'dual error utility');
  assert(approx(g.dualEdge, a / ONEHUNDREDTWENTYCELL_PHI, 1e-11), 'dual 600-cell edge a/φ');
  assert(g.euler === 0 && g.dualEuler === 0 && approx(g.hyperVolume, a ** 4 * ONEHUNDREDTWENTYCELL_HYPER_RATIO, 1e-10), 'dual Euler and hypervolume');
}

section('C. 4D double rotation orthogonality and isometry');
for (const [alpha, beta] of [[0, 0], [0.7, 1.2], [Math.PI, 2.5], [6.283185307179586, 0.4]]) {
  const ortho = onehundredtwentycellOrthogonalityError(alpha, beta);
  assert(ortho.err < 1e-13 && ortho.det < 1e-13, `RᵀR=I₄ det=1 α=${alpha} β=${beta}`);
  const g = onehundredtwentycellGeometry({ alpha, beta });
  assert(g.ok && g.maxNormErr < 1e-11 && g.maxPairErr < 1e-11
    && g.maxEdgeLenErr < 1e-11 && g.maxRotEdgeErr < 1e-11, `rotation isometry α=${alpha} β=${beta}`);
}

section('D. Schlegel projection: outer facet t=1, antipodal inversion, axis/center');
{
  const a = 1.3, eye = 3.2;
  const g = onehundredtwentycellGeometry({ a, eye });
  assert(g.outerCount === 20 && g.innerCount === 20, 'outer/inner dodecahedron 20 vertices each');
  assert(g.maxOuterErr < 1e-11 && g.maxPlaneErr < 1e-11 && g.maxSchlegelInvErr < 1e-11 && g.maxAntipodeErr < 1e-10,
    'outer t=1, facet plane, antipodal inversion Π(−p)=−s(p)Π(p)');
  assert(approx(g.scale, (eye - ONEHUNDREDTWENTYCELL_H) / (eye + ONEHUNDREDTWENTYCELL_H), 1e-13), 'inner facet scale s');
  assert(approx(onehundredtwentycellSchlegelRatio(g.h, a, eye), g.scale, 1e-13), 'Schlegel ratio at outer facet');
  assert(approx(g.outerEdge, a * ONEHUNDREDTWENTYCELL_EDGE_RATIO, 1e-12)
    && approx(g.innerEdge, g.outerEdge * g.scale, 1e-12), 'outer/inner edge lengths');
  assert(onehundredtwentycellRotationPlanePoint(a, eye, 'xy', 0).every(Number.isFinite)
    && onehundredtwentycellRotationPlanePoint(a, eye, 'zw', 0.4).every(Number.isFinite), 'rotation plane reference image');
  const c = [2, -1, 0.5];
  assert(dist3(onehundredtwentycellOrient('x', c, [3, 1, 2]), onehundredtwentycellOrient('z', c, [1, 2, 3])) < 1e-14,
    'orient x vs z isometry with center');
  assert(dist3(onehundredtwentycellOrient('y', c, [2, 3, 1]), onehundredtwentycellOrient('z', c, [1, 2, 3])) < 1e-14,
    'orient y vs z isometry with center');
}
function dist3(p, q) { return norm3(sub3(p, q)); }

section('E. pure geometry resolver and atomic dirty-input rejection');
{
  const cmd = Object.freeze({ op: 'onehundredtwentycell3d', a: 1.2, eye: 2.6, alpha: 0.3, beta: 0.8 });
  const snap = JSON.stringify(cmd);
  const g = onehundredtwentycellGeometry(cmd);
  assert(g.ok && JSON.stringify(cmd) === snap, 'pure geometry resolver does not mutate frozen cmd');
  const dirty = [
    null, [], 'str', { a: 0.1 }, { a: 9 }, { a: 'x' }, { eye: 1 }, { eye: 20 }, { eye: null },
    { alpha: -0.1 }, { alpha: 7 }, { beta: NaN }, { mode: 'other' }, { axis: 'w' },
    { center: [1, 2] }, { center: 'bad' }, { opacity: 'x' }, { outerColor: 'red' },
    { frameColor: 1 }, { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 9 },
    { frameScale: 0 }, { frameScale: 4 }, { asSchlegel: 'yes' }, { asPentagons: 1 },
  ];
  for (const d of dirty) {
    const r = resolveOnehundredtwentycell3D(d, { objects: [] });
    assert(!r.ok && typeof r.error === 'string', 'atomic rejection ' + JSON.stringify(d));
  }
}

section('F. default 1912 items, four modes, ten switches, styling, id avoidance and readonly state');
{
  const r = resolveOnehundredtwentycell3D({}, { objects: [] });
  assert(r.ok && r.items.length === 1912 && r.meta.itemCount === 1912, 'default 1912 items');
  const types = r.items.reduce((acc, x) => (acc[x.type] = (acc[x.type] || 0) + 1, acc), {});
  assert(types.line === 1302 && types.point === 601 && types.label === 9, 'default item type breakdown 1302/601/9');
  assert(new Set(r.items.map((x) => x.id)).size === 1912 && r.items.every((x) => x.id.length <= 64), 'unique ids <= 64');
  assert(r.items.every((x) => x.pos && x.pos.length === 3 && x.pos.every(Number.isFinite)
    || x.a && x.b && x.a.every(Number.isFinite) && x.b.every(Number.isFinite)), 'finite coordinates');
  const st = Object.freeze({ objects: Object.freeze([{ id: 'onehundredtwentycell3d_sch_0' }]) });
  const r2 = resolveOnehundredtwentycell3D({ mode: 'skeleton' }, st);
  assert(r2.ok && !r2.items.some((x) => x.id === 'onehundredtwentycell3d_sch_0'), 'state id collision avoided on frozen state');
  const full = resolveOnehundredtwentycell3D({
    asSchlegel: true, asRotation: true, asDual: true, asPentagons: true, asFaces: true,
    asAxis: true, asFrame: true, asPoints: true, asLabels: true, asReadouts: true,
    outerColor: '#112233', innerColor: '#aabbcc', connectorColor: '#ff00aa',
    rotationColor: '#00ff00', dualColor: '#123456', axisColor: '#654321',
    frameColor: '#abcdef', pointColor: '#fedcba', labelColor: '#000000',
    opacity: 0.5, vertexSize: 0.02, labelLift: 0.2, frameScale: 0.5,
  }, { objects: [] });
  assert(full.ok && full.items.length > 8000 && full.meta.itemCount === full.items.length, 'all ten switches + 9 colors');
  assert(full.items.some((x) => x.color === '#112233') && full.items.some((x) => x.color === '#fedcba'), 'custom colors applied');
  for (const mode of ONEHUNDREDTWENTYCELL_MODES) {
    const m = resolveOnehundredtwentycell3D({ mode, alpha: 0.5, beta: 0.9 }, { objects: [] });
    assert(m.ok && m.items.length > 0, `mode ${mode} works`);
  }
}

section('G. executor integration, state collision and api failure');
{
  let apiCalls = [];
  const api = { add: (o) => { apiCalls.push(o); return o.id; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'onehundredtwentycell3d' }], api);
  assert(res.length === 1 && res[0].ok && res[0].op === 'onehundredtwentycell3d' && res[0].count === 1912, 'executor default 1912');
  assert(apiCalls.length === 1912, 'api add called 1912 times');
  assert(res[0].meta.euler === 0 && approx(res[0].meta.hyperVolume, ONEHUNDREDTWENTYCELL_HYPER_RATIO, 1e-11), 'executor meta');
}
{
  let calls = 0;
  const api = { add: (o) => { calls++; if (calls === 3) return false; return o.id; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'onehundredtwentycell3d', mode: 'skeleton' }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length === 1 && res[0].failed[0].error === '画板新建失败', 'api failure atomic report');
}
{
  const added = [];
  const api = { add: (o) => { added.push(o.id); return true; }, getState: () => ({ objects: [{ id: 'onehundredtwentycell3d_sch_0' }] }) };
  const res = applyBoard3DCommands([{ op: 'onehundredtwentycell3d', mode: 'skeleton' }], api);
  assert(res[0].ok && added.length === 1200 && !added.includes('onehundredtwentycell3d_sch_0'), 'state id collision avoided');
}
{
  const api = { add: (o) => o.id, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'onehundredtwentycell3d', a: 99 }], api);
  assert(res.length === 1 && !res[0].ok && /a 需/.test(res[0].error), 'executor dirty input rejected');
}

section('H. protocol intent isolation and collaboration rules (static)');
assert(ONEHUNDREDTWENTYCELL_INTENT_RE.test('画一个正一百二十胞体') && isOnehundredtwentycell3DIntent('onehundredtwentycell3d'), '120-cell intent detected');
assert(isOnehundredtwentycell3DIntent('画 120-cell 的 Schlegel 投影') && isOnehundredtwentycell3DIntent('hecatonicosachoron')
  && isOnehundredtwentycell3DIntent('画正一百二十胞体的 Schlegel 投影与对偶'), 'Chinese/English/alias intent');
assert(!isOnehundredtwentycell3DIntent('画正一百二十胞体的对偶 600-cell'), 'dual 600-cell phrase routed to 600-cell');
assert(!isOnehundredtwentycell3DIntent('画一个 600-cell') && !isOnehundredtwentycell3DIntent('sixhundredcell3d')
  && !isOnehundredtwentycell3DIntent('正六百胞体'), '600-cell isolated');
assert(!isOnehundredtwentycell3DIntent('画一个 24-cell') && !isOnehundredtwentycell3DIntent('画 tesseract')
  && !isOnehundredtwentycell3DIntent('正十六胞体 16-cell'), 'other 4D polytopes isolated');
assert(!isOnehundredtwentycell3DIntent('画正十二面体') && !isOnehundredtwentycell3DIntent('正多面体')
  && !isOnehundredtwentycell3DIntent('2D 平面几何'), '3D dodecahedron/2D isolated');
assert(resolveBoardMode({ detect3d: true }, '画正一百二十胞体') === '3d', 'backend routes 120-cell to 3D');
assert(resolveBoardMode({ detect3d: true }, '画正六百胞体') === '3d', 'backend still routes 600-cell to 3D');
assert(resolveBoardMode({ detect3d: true }, '画一个圆') === '2d', 'backend still routes 2D');
{
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_TESSERACT_PROMPT && BOARD3D_SIXTEENCELL_PROMPT
    && BOARD3D_TWENTYFOURCELL_PROMPT.includes('twentyfourcell3d')
    && BOARD3D_SIXHUNDREDCELL_PROMPT.includes('sixhundredcell3d')
    && BOARD3D_ONEHUNDREDTWENTYCELL_PROMPT.includes('onehundredtwentycell3d') && isBoard3DIntent('画一个正方体'), 'history prompts intact');
  assert(BOARD3D_ONEHUNDREDTWENTYCELL_PROMPT_OPS.length === 1
    && BOARD3D_ONEHUNDREDTWENTYCELL_PROMPT_OPS[0] === 'onehundredtwentycell3d', 'prompt ops standalone');
}
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_ONEHUNDREDTWENTYCELL_PROMPT') > np.lastIndexOf('BOARD3D_SIXHUNDREDCELL_PROMPT'), 'new section appended after D138');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isSixhundredcell3DIntent'), '2D main prompt and D138 intact');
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
  assert(n.some((l) => l.includes('isOnehundredtwentycell3DIntent') && l.includes('BOARD3D_ONEHUNDREDTWENTYCELL_PROMPT')), 'backend guards onehundredtwentycell3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'onehundredtwentycell3d'"), 'command palette registers onehundredtwentycell3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'sixhundredcell3d'"), 'D138 entry still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 141 ops')), 'registry comment updated to 139 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'onehundredtwentycell3d'"), 'AI readout column registers onehundredtwentycell3d');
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
      const V = onehundredtwentycellVertices4(a);
      const P = V.map((p) => onehundredtwentycellSchlegelProject4(p, a, eye));
      const h = a * ONEHUNDREDTWENTYCELL_H;
      for (let i = 0; i < V.length; i += 7) {
        assert(approx(dot4(onehundredtwentycellSchlegelLift4(P[i], a), ONEHUNDREDTWENTYCELL_N4), h, 1e-10),
          `grid plane a=${a} eye=${eye} i=${i}`);
      }
      for (const alpha of angles) {
        for (const beta of angles) {
          const g = onehundredtwentycellGeometry({ a, eye, alpha, beta });
          assert(g.ok, `grid geometry ok a=${a} eye=${eye} α=${alpha} β=${beta}`);
          assert(g.maxNormErr < 1e-9 && g.maxPairErr < 1e-9 && g.maxRotEdgeErr < 1e-9, `grid 4D norms/pairs/edges`);
          assert(g.maxOrthoErr < 1e-11 && g.maxDetErr < 1e-11, `grid rotation orthogonal`);
          assert(g.maxSchlegelInvErr < 1e-9 && g.maxOuterErr < 1e-9 && g.maxPlaneErr < 1e-9 && g.maxAntipodeErr < 1e-10,
            `grid Schlegel plane/inversion`);
          assert(g.maxPentEdgeErr < 1e-9 && g.maxPentDiagErr < 1e-9 && g.maxPentPlaneErr < 1e-9 && g.maxPentAreaErr < 1e-9
            && g.maxCellEdgeErr < 1e-9 && g.maxCellHyperPlaneErr < 1e-9 && g.maxCellErr === 0 && g.maxHyperErr < 1e-9,
          `grid pentagon/cell/hypervolume`);
          assert(g.maxDualErr < 1e-9 && g.euler === 0 && g.dualEuler === 0, `grid dual/euler`);
        }
      }
    }
  }
}
{
  const axes = ONEHUNDREDTWENTYCELL_AXES;
  const centers = [[0, 0, 0], [1, -2, 3], [-4, 0.5, 2.5]];
  for (const mode of ONEHUNDREDTWENTYCELL_MODES) {
    for (const axis of axes) {
      for (const center of centers) {
        const r = resolveOnehundredtwentycell3D({ mode, axis, center, a: 1.25, eye: 2.4, alpha: 0.4, beta: 0.9 }, { objects: [] });
        assert(r.ok && r.items.length > 0, `mode/axis/center resolve ${mode}/${axis}/${center}`);
        assert(r.items.every((x) => x.id.length <= 64), 'ids within 64 chars');
        assert(new Set(r.items.map((x) => x.id)).size === r.items.length, 'ids unique');
        assert(r.meta.euler === 0 && r.meta.dualEuler === 0 && r.meta.itemCount === r.items.length, 'meta consistent');
      }
    }
  }
}
{
  const n = resolveOnehundredtwentycell3D({ asReadouts: true }, { objects: [] });
  assert(n.ok && approx(n.meta.hyperVolume, ONEHUNDREDTWENTYCELL_HYPER_RATIO, 1e-12)
    && approx(n.meta.cellVolume, ONEHUNDREDTWENTYCELL_CELL_VOLUME_RATIO, 1e-12), 'default hypervolume and dodecahedron 3-volume');
  assert(approx(n.meta.pentagonArea, 720 * Math.sqrt(25 + 10 * Math.sqrt(5)) / 4 * ONEHUNDREDTWENTYCELL_EDGE_RATIO ** 2, 1e-11),
    'total pentagon face area');
  assert(n.meta.maxPlaneErr < 1e-11 && n.meta.maxSchlegelInvErr < 1e-11 && n.meta.maxDualErr < 1e-11, 'default readouts residuals');
  assert(n.items.filter((x) => x.type === 'label').some((x) => x.text.includes('600−1200+720−120=0')), 'Euler label present');
  assert(n.items.filter((x) => x.type === 'label').some((x) => x.text.includes('30(15+7√5)ℓ³h/4')), 'hypervolume readout present');
}

console.log('\npassed ' + passed + ', failed ' + failed);
if (failed > 0) process.exit(1);
