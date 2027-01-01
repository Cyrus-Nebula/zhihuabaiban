/**
 * Clebsch diagonal cubic surface (clebschcubic3d · D140) headless regression.
 * Run: node tests/board3d_clebsch.mjs
 */
import {
  CLEBSCH_INTENT_RE, isClebsch3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_CLEBSCH_PROMPT, BOARD3D_CLEBSCH_PROMPT_OPS,
  BOARD3D_ONEHUNDREDTWENTYCELL_PROMPT, BOARD3D_MONKEY_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_CLEBSCH_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  CLEBSCH_R_DEFAULT, CLEBSCH_R_MIN, CLEBSCH_R_MAX,
  CLEBSCH_Z_SLICES_DEFAULT, CLEBSCH_Z_SLICES_MIN, CLEBSCH_Z_SLICES_MAX,
  CLEBSCH_GRID_DEFAULT, CLEBSCH_GRID_MIN, CLEBSCH_GRID_MAX,
  CLEBSCH_MAX_MESH_DEFAULT, CLEBSCH_MAX_MESH_MIN, CLEBSCH_MAX_MESH_MAX,
  CLEBSCH_FRAME_SCALE_DEFAULT, CLEBSCH_FRAME_SCALE_MIN, CLEBSCH_FRAME_SCALE_MAX,
  CLEBSCH_VERTEX_SIZE_DEFAULT, CLEBSCH_VERTEX_SIZE_MIN, CLEBSCH_VERTEX_SIZE_MAX,
  CLEBSCH_LABEL_LIFT_DEFAULT, CLEBSCH_NEWTON_TOL, CLEBSCH_LINE_TOL,
  CLEBSCH_MODE_DEFAULT, CLEBSCH_MODES, CLEBSCH_AXES, CLEBSCH_COLORS,
  clebschImplicit, clebschGrad, clebschSingularCandidates, clebschSymmetryResidual,
  clebschNewtonProject, clebschLineCoeffs, clebschAffineLines, clebschClipLine,
  clebschSurfaceMesh, clebschFramePoint, clebschGeometry, resolveClebschCubic3D,
} from '../js/board3d-clebsch.js';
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
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 144 && BOARD3D_ALL_CMDS[139] === 'clebschcubic3d'
  && BOARD3D_ALL_CMDS[138] === 'onehundredtwentycell3d' && BOARD3D_ALL_CMDS[137] === 'sixhundredcell3d'
  && BOARD3D_ALL_CMDS[136] === 'twentyfourcell3d' && BOARD3D_ALL_CMDS[135] === 'sixteencell3d'
  && BOARD3D_ALL_CMDS[134] === 'tesseract3d' && BOARD3D_ALL_CMDS[133] === 'monkeysaddle3d',
'registry 141, [139] = clebschcubic3d, history tail intact');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_CLEBSCH_OPS.length === 1 && BOARD3D_CLEBSCH_OPS[0] === 'clebschcubic3d', 'ops standalone');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('clebschcubic3d')), 'new command not in frozen historical prefixes');
assert(CLEBSCH_R_DEFAULT === 2 && CLEBSCH_R_MIN === 0.8 && CLEBSCH_R_MAX === 4, 'R domain');
assert(CLEBSCH_Z_SLICES_DEFAULT === 13 && CLEBSCH_Z_SLICES_MIN === 5 && CLEBSCH_Z_SLICES_MAX === 25, 'zSlices domain');
assert(CLEBSCH_GRID_DEFAULT === 20 && CLEBSCH_GRID_MIN === 8 && CLEBSCH_GRID_MAX === 32, 'grid domain');
assert(CLEBSCH_MAX_MESH_DEFAULT === 700 && CLEBSCH_MAX_MESH_MIN === 100 && CLEBSCH_MAX_MESH_MAX === 1500, 'maxMesh domain');
assert(CLEBSCH_FRAME_SCALE_DEFAULT === 0.35 && CLEBSCH_FRAME_SCALE_MIN === 0.05 && CLEBSCH_FRAME_SCALE_MAX === 2, 'frameScale domain');
assert(CLEBSCH_VERTEX_SIZE_DEFAULT === 0.09 && CLEBSCH_VERTEX_SIZE_MIN === 0.01 && CLEBSCH_VERTEX_SIZE_MAX === 1, 'vertexSize domain');
assert(CLEBSCH_LABEL_LIFT_DEFAULT === 0.15 && CLEBSCH_NEWTON_TOL === 1e-9 && CLEBSCH_LINE_TOL === 1e-9, 'label/tol constants');
assert(CLEBSCH_MODE_DEFAULT === 'both' && CLEBSCH_MODES.join(',') === 'both,surface,lines,analysis', 'mode domain');
assert(CLEBSCH_AXES.join(',') === 'x,y,z' && CLEBSCH_COLORS.length === 9, 'axes and palette');

section('B. implicit equation, gradient, smoothness and S3 symmetry');
{
  // 展开对照：F = −3(x²y + x²z + x² + xy² + 2xyz + 2xy + xz² + 2xz + x + y²z + y² + yz² + 2yz + y + z² + z)
  const terms = [
    [2, 1, 0, -3], [2, 0, 1, -3], [2, 0, 0, -3], [1, 2, 0, -3], [1, 1, 1, -6],
    [1, 1, 0, -6], [1, 0, 2, -3], [1, 0, 1, -6], [1, 0, 0, -3], [0, 2, 1, -3],
    [0, 2, 0, -3], [0, 1, 2, -3], [0, 1, 1, -6], [0, 1, 0, -3], [0, 0, 2, -3], [0, 0, 1, -3],
  ];
  for (let i = 0; i < 300; i++) {
    const x = ((i * 37) % 41) / 7 - 2.5;
    const y = ((i * 53) % 37) / 9 - 1.8;
    const z = ((i * 71) % 43) / 11 - 2.0;
    let expanded = 0;
    for (const [a, b, c, k] of terms) expanded += k * (x ** a) * (y ** b) * (z ** c);
    assert(approx(clebschImplicit(x, y, z), expanded, 1e-10), `expanded identity ${i}`);
    const S = x + y + z + 1;
    assert(approx(clebschGrad(x, y, z)[0], 3 * (x * x - S * S), 1e-12), `grad x ${i}`);
    assert(approx(clebschGrad(x, y, z)[1], 3 * (y * y - S * S), 1e-12), `grad y ${i}`);
    assert(approx(clebschGrad(x, y, z)[2], 3 * (z * z - S * S), 1e-12), `grad z ${i}`);
    const h = 1e-5;
    const fd = [
      (clebschImplicit(x + h, y, z) - clebschImplicit(x - h, y, z)) / (2 * h),
      (clebschImplicit(x, y + h, z) - clebschImplicit(x, y - h, z)) / (2 * h),
      (clebschImplicit(x, y, z + h) - clebschImplicit(x, y, z - h)) / (2 * h),
    ];
    for (let k = 0; k < 3; k++) assert(approx(clebschGrad(x, y, z)[k], fd[k], 1e-5), `FD grad ${i}.${k}`);
    assert(clebschSymmetryResidual(x, y, z) < 1e-9, `S3 symmetry ${i}`);
  }
}
{
  const cands = clebschSingularCandidates();
  assert(cands.length === 5, 'five grad=0 candidates');
  const expected = [0.75, 0.75, 0.75, 0.75, 0.9375];
  cands.forEach((p, k) => {
    assert(approx(Math.abs(clebschImplicit(...p)), expected[k], 1e-12), `smoothness candidate ${k}`);
    assert(norm3(clebschGrad(...p)) < 1e-12, `grad zero candidate ${k}`);
  });
}
{
  // Newton 投影：从等值线中点出发应收敛到 F=0
  for (let i = 0; i < 200; i++) {
    const x = ((i * 19) % 31) / 8 - 1.9;
    const y = ((i * 29) % 23) / 7 - 1.6;
    const z = ((i * 41) % 37) / 9 - 2.0;
    const f0 = clebschImplicit(x, y, z);
    const g0 = clebschGrad(x, y, z);
    const n2 = dot3(g0, g0);
    if (n2 < 1e-6) continue;
    const p = [x - f0 * g0[0] / n2, y - f0 * g0[1] / n2, z - f0 * g0[2] / n2];
    const proj = clebschNewtonProject(p);
    assert(proj.residual < CLEBSCH_NEWTON_TOL, `Newton projection ${i}`);
  }
}

section('C. 27 lines, 15 real, 12 affine identities and box clipping');
{
  const lines = clebschAffineLines();
  assert(lines.length === 12, '12 affine real lines');
  const groups = lines.reduce((m, L) => (m[L.group] = (m[L.group] || 0) + 1, m), {});
  assert(groups.origin === 3 && groups.A === 3 && groups.B === 3 && groups.C === 3, '3+9 line groups');
  assert(new Set(lines.map((L) => L.name)).size === 12, 'line names unique');
  assert(new Set(lines.map((L) => L.partition)).size === 12, 'partitions unique');
  for (const L of lines) {
    assert(L.maxCoeff < CLEBSCH_LINE_TOL, `${L.name} F(P0+t*d) identically zero`);
    assert(approx(clebschImplicit(...L.P0), 0, 1e-12), `${L.name} base point on surface`);
    for (let k = -10; k <= 10; k++) {
      const t = k * 0.37;
      const p = L.P0.map((v, j) => v + t * L.dir[j]);
      assert(Math.abs(clebschImplicit(...p)) < 1e-9, `${L.name} t=${t}`);
    }
    const seg = clebschClipLine(L.P0, L.dir, 2);
    assert(seg && seg.length === 2, `${L.name} clipped in box`);
    for (const p of seg) {
      assert(p.every((v) => Math.abs(v) <= 2 + 1e-9), `${L.name} clip inside box`);
      assert(Math.abs(clebschImplicit(...p)) < 1e-9, `${L.name} clip on surface`);
    }
  }
  const O = lines.filter((L) => L.group === 'origin');
  for (const L of O) {
    assert(dot3(L.P0, L.dir) === 0 && L.P0[0] + L.P0[1] + L.P0[2] === 0, 'origin line through O');
    assert(L.P0[0] + L.P0[1] + L.P0[2] + L.dir[0] + L.dir[1] + L.dir[2] === 0, 'origin line in x+y+z=0');
  }
  const abc = [[-1, 0, 0], [0, -1, 0], [0, 0, -1]];
  for (let i = 0; i < 3; i++) {
    const p = abc[i];
    assert(approx(p[0] + p[1] + p[2], -1, 1e-12), `ABC plane ${i}`);
    assert(Math.abs(clebschImplicit(...p)) < 1e-12, `ABC on surface ${i}`);
    const q = abc[(i + 1) % 3];
    assert(approx(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), Math.SQRT2, 1e-12), `ABC equilateral ${i}`);
  }
  // 解析四系数公式与直接采样交叉核对
  for (const [P0, d] of [[[0, 0, 0], [1, -1, 0]], [[-1, 0, 0], [0, -1, 1]], [[0.3, -0.2, 0.1], [0.7, 1.1, -0.4]]]) {
    const coeffs = clebschLineCoeffs(P0, d);
    for (const t of [-2, -1, 0, 1, 2, 3.5]) {
      const direct = clebschImplicit(P0[0] + t * d[0], P0[1] + t * d[1], P0[2] + t * d[2]);
      const poly = coeffs[0] + coeffs[1] * t + coeffs[2] * t * t + coeffs[3] * t ** 3;
      assert(approx(direct, poly, 1e-10), `coeff reconstruction t=${t}`);
    }
  }
}

section('D. implicit mesh, Newton projection residuals and moving frame');
{
  const mesh = clebschSurfaceMesh(2, 13, 20, 700);
  assert(mesh.rawCount > 300 && mesh.segments.length === mesh.rawCount, 'mesh density without truncation');
  assert(mesh.maxResidual < CLEBSCH_NEWTON_TOL, 'mesh Newton residual');
  for (const seg of mesh.segments) {
    for (const p of seg) {
      assert(p.every((v) => Math.abs(v) <= 2 + 1e-6), 'mesh endpoint inside box');
      assert(Math.abs(clebschImplicit(...p)) < CLEBSCH_NEWTON_TOL, 'mesh endpoint on F=0');
    }
  }
  const capped = clebschSurfaceMesh(2, 13, 20, 100);
  assert(capped.segments.length === 100 && capped.maxResidual < CLEBSCH_NEWTON_TOL, 'maxMesh cap');
  const frame = clebschFramePoint(2);
  assert(frame.ok && frame.residual < CLEBSCH_NEWTON_TOL, 'frame point on surface');
  assert(approx(norm3(frame.normal), 1, 1e-12), 'frame normal unit');
  assert(approx(norm3(frame.e1), 1, 1e-12) && approx(norm3(frame.e2), 1, 1e-12), 'frame tangents unit');
  assert(Math.abs(dot3(frame.normal, frame.e1)) < 1e-12 && Math.abs(dot3(frame.normal, frame.e2)) < 1e-12
    && Math.abs(dot3(frame.e1, frame.e2)) < 1e-12, 'frame orthonormal');
  const g = clebschGrad(...frame.point);
  assert(approx(frame.normal[0], g[0] / norm3(g), 1e-12), 'frame normal parallel to grad');
}

section('E. geometry invariants, parameter grid and dirty input atomic rejection');
{
  const g0 = clebschGeometry({ op: 'clebschcubic3d' });
  assert(g0.ok && g0.itemCount === undefined && g0.totalLineCount === 27 && g0.originLineCount === 3
    && g0.affineLineCount === 12 && g0.infinityLineCount === 3 && g0.complexLineCount === 12, '27 = 15 + 12 and 12 affine');
  assert(g0.minSingResidual === 0.75 && g0.maxSym < 1e-9 && g0.maxLineCoeff === 0, 'geometry invariants');
  for (const R of [0.8, 1.2, 2, 3, 4]) {
    for (const zSlices of [5, 13, 25]) {
      for (const grid of [8, 20, 32]) {
        const g = clebschGeometry({ op: 'clebschcubic3d', R, zSlices, grid, maxMesh: 300 });
        assert(g.ok && g.mesh.maxResidual < CLEBSCH_NEWTON_TOL && g.frame.ok, `grid R=${R} z=${zSlices} g=${grid}`);
        assert(g.mesh.segments.length <= 300, `grid cap R=${R} z=${zSlices} g=${grid}`);
      }
    }
  }
  const dirty = [
    null, undefined, [], 42, 'clebsch',
    { R: 0 }, { R: 0.79 }, { R: 4.01 }, { R: NaN }, { R: Infinity }, { R: '2x' }, { R: true },
    { zSlices: 4 }, { zSlices: 26 }, { zSlices: 13.5 }, { zSlices: NaN }, { zSlices: '13x' },
    { grid: 7 }, { grid: 33 }, { grid: 20.5 }, { grid: null }, { grid: false },
    { maxMesh: 99 }, { maxMesh: 1501 }, { maxMesh: 700.2 }, { maxMesh: '700x' },
    { frameScale: 0.01 }, { frameScale: 3 }, { frameScale: NaN }, { frameScale: [] },
    { mode: 'bad' }, { mode: 3 }, { mode: null },
    { axis: 'w' }, { axis: 1 }, { axis: null },
    { center: [0, 0] }, { center: [0, 0, '0x'] }, { center: '0,0,0' }, { center: null },
    { opacity: '0.5x' }, { vertexSize: 0 }, { vertexSize: 2 }, { vertexSize: null },
    { labelLift: -1 }, { labelLift: 6 }, { labelLift: '0.1x' },
    { asSurface: 'yes' }, { asLines: 1 }, { asAxis: null }, { asFrame: [] },
    { asPoints: 'true' }, { asLabels: 0 }, { asReadouts: {} },
    { id: 'bad id!' }, { id: '' }, { id: 123 },
    { colors: [] }, { colors: ['#111111'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
    { surfaceColor: 'red' }, { originLineColor: '#gggggg' }, { affineLineColor: 123 },
    { axisColor: null }, { frameColor: '' }, { pointColor: '#12345' },
    { labelColor: '#1234567' }, { accentColor: '#zzzzzz' },
  ];
  for (const cmd of dirty) {
    const r = resolveClebschCubic3D(cmd, {});
    assert(!r.ok && typeof r.error === 'string' && r.items === undefined, `dirty rejected: ${JSON.stringify(cmd)}`);
  }
}

section('F. item generation, switches, modes, axis transform and readouts');
{
  const def = resolveClebschCubic3D({ op: 'clebschcubic3d' }, {});
  assert(def.ok && def.items.length === 661 && def.meta.itemCount === 661, 'default 661 items');
  const types = def.items.reduce((m, it) => (m[it.type] = (m[it.type] || 0) + 1, m), {});
  assert(types.line === 646 && types.point === 5 && types.label === 10, 'default 646 line + 5 point + 10 label');
  assert(def.meta.meshCount === 626 && def.meta.rawMeshCount === 626 && def.meta.visibleLineCount === 12, 'default mesh/line counts');
  assert(new Set(def.items.map((o) => o.id)).size === def.items.length, 'unique ids');
  assert(def.items.every((o) => o.pos.length === 3 && o.rot.length === 3 && o.scale.length === 3), 'item shape contract');
  assert(def.items.some((o) => o.type === 'label' && o.text.includes('27 条直线')), 'readout text present');
  assert(def.items.some((o) => o.type === 'label' && o.text.includes('∇F=0')), 'smoothness readout present');
  assert(def.items.some((o) => o.type === 'label' && o.text.includes('等边三角形')), 'ABC readout present');
  const cmd = { op: 'clebschcubic3d', R: 1.6, zSlices: 9, grid: 12 };
  const frozen = JSON.stringify(cmd);
  resolveClebschCubic3D(cmd, { objects: [] });
  assert(JSON.stringify(cmd) === frozen, 'resolve does not mutate cmd');
  for (const mode of CLEBSCH_MODES) {
    const r = resolveClebschCubic3D({ mode }, { objects: [] });
    assert(r.ok && r.items.length > 0 && r.meta.mode === mode, `mode ${mode}`);
  }
  const onlyLines = resolveClebschCubic3D({ asSurface: false, asAxis: false, asFrame: false, asPoints: false, asLabels: false, asReadouts: false }, {});
  assert(onlyLines.ok && onlyLines.items.length === 12 && onlyLines.items.every((o) => o.type === 'line'), '12 lines only');
  const onlySurface = resolveClebschCubic3D({ mode: 'surface', asAxis: false, asFrame: false, asPoints: false, asLabels: false, asReadouts: false }, {});
  assert(onlySurface.ok && onlySurface.items.length === 626 && onlySurface.items.every((o) => o.type === 'line'), 'surface only');
  const full = resolveClebschCubic3D({
    asSurface: true, asLines: true, asAxis: true, asFrame: true, asPoints: true, asLabels: true, asReadouts: true,
    colors: ['#112233', '#223344', '#334455', '#445566', '#556677', '#667788', '#778899', '#8899aa', '#99aabb'],
    opacity: 0.6, vertexSize: 0.05, labelLift: 0.2,
  }, {});
  assert(full.ok && full.items.length > 600 && full.items.some((o) => o.color === '#112233')
    && full.items.some((o) => o.color === '#99aabb') && full.items.every((o) => o.opacity === 0.6 || o.type === 'label'),
  'all switches + 9 colors + opacity');
  for (const axis of CLEBSCH_AXES) {
    const r = resolveClebschCubic3D({ axis, center: [1, 2, 3], R: 1.5, zSlices: 7, grid: 10 }, {});
    assert(r.ok && r.items.every((o) => o.pos.every(Number.isFinite)), `axis ${axis} + center`);
  }
  const shifted = resolveClebschCubic3D({ center: [1, 2, 3], R: 1.5, zSlices: 7, grid: 10, asSurface: false, asLabels: false, asReadouts: false }, {});
  const base = resolveClebschCubic3D({ R: 1.5, zSlices: 7, grid: 10, asSurface: false, asLabels: false, asReadouts: false }, {});
  for (let k = 0; k < base.items.length; k++) {
    const u = base.items[k], v = shifted.items[k];
    if (u.type === 'line') {
      const p = u.p, q = v.p;
      assert(approx(q.x1, p.x1 + 1, 1e-3) && approx(q.y1, p.y1 + 2, 1e-3) && approx(q.z1, p.z1 + 3, 1e-3)
        && approx(q.x2, p.x2 + 1, 1e-3) && approx(q.y2, p.y2 + 2, 1e-3) && approx(q.z2, p.z2 + 3, 1e-3), `center shift line ${k}`);
    } else {
      const a = u.pos, b = v.pos;
      assert(approx(b[0], a[0] + 1, 1e-3) && approx(b[1], a[1] + 2, 1e-3) && approx(b[2], a[2] + 3, 1e-3), `center shift ${k}`);
    }
  }
  const collision = resolveClebschCubic3D({ asSurface: false, asLabels: false, asReadouts: false }, { objects: [{ id: 'clebschcubic3d_ln_O1' }] });
  assert(collision.ok && !collision.items.some((o) => o.id === 'clebschcubic3d_ln_O1'), 'state id collision avoided');
}

section('G. executor integration and api failure');
{
  let calls = 0;
  const api = { add: (o) => { calls++; return o.id; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'clebschcubic3d' }], api);
  assert(res.length === 1 && res[0].ok && res[0].op === 'clebschcubic3d' && res[0].count === 661, 'executor default 661');
  assert(calls === 661 && res[0].meta.lineCount === 27 && res[0].meta.minSingResidual === 0.75, 'executor api calls and meta');
}
{
  let calls = 0;
  const api = { add: (o) => { calls++; if (calls === 3) return false; return o.id; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'clebschcubic3d', asSurface: false, asLabels: false, asReadouts: false }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length === 1 && res[0].failed[0].error === '画板新建失败', 'api failure atomic report');
}
{
  const api = { add: (o) => o.id, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'clebschcubic3d', R: 99 }], api);
  assert(res.length === 1 && !res[0].ok && /R 需/.test(res[0].error), 'executor dirty input rejected');
}

section('H. protocol intent isolation and collaboration rules (static)');
assert(CLEBSCH_INTENT_RE.test('画 Clebsch 对角三次曲面') && isClebsch3DIntent('clebschcubic3d'), 'Clebsch intent detected');
assert(isClebsch3DIntent('画 Clebsch 曲面与 12 条实直线') && isClebsch3DIntent('对角三次曲面'), 'Chinese/English alias intent');
assert(!isClebsch3DIntent('画一个正方体') && !isClebsch3DIntent('画 Cayley 三次直纹面')
  && !isClebsch3DIntent('画猴鞍面') && !isClebsch3DIntent('2D 平面几何三次函数'), 'other intents isolated');
assert(resolveBoardMode({ detect3d: true }, '画 Clebsch 对角三次曲面') === '3d', 'backend routes Clebsch to 3D');
assert(resolveBoardMode({ detect3d: true }, '画一个 600-cell') === '3d', 'backend still routes 600-cell to 3D');
assert(resolveBoardMode({ detect3d: true }, '画一个圆') === '2d', 'backend still routes 2D');
assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_ONEHUNDREDTWENTYCELL_PROMPT.includes('onehundredtwentycell3d')
  && BOARD3D_MONKEY_PROMPT.includes('monkeysaddle3d') && isBoard3DIntent('画一个正方体'), 'history prompts intact');
assert(BOARD3D_CLEBSCH_PROMPT.includes('clebschcubic3d') && BOARD3D_CLEBSCH_PROMPT.includes('27 条直线')
  && BOARD3D_CLEBSCH_PROMPT_OPS.length === 1 && BOARD3D_CLEBSCH_PROMPT_OPS[0] === 'clebschcubic3d', 'new prompt ops standalone');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_CLEBSCH_PROMPT') > np.lastIndexOf('BOARD3D_ONEHUNDREDTWENTYCELL_PROMPT'), 'new section appended after D139');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isOnehundredtwentycell3DIntent'), '2D main prompt and D139 intact');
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
  assert(n.some((l) => l.includes('isClebsch3DIntent') && l.includes('BOARD3D_CLEBSCH_PROMPT')), 'backend guards clebschcubic3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'clebschcubic3d'"), 'command palette registers clebschcubic3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'onehundredtwentycell3d'"), 'D139 entry still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 144 ops')), 'registry comment updated to 140 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'clebschcubic3d'"), 'AI readout column registers clebschcubic3d');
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
