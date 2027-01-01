/**
 * Hopf fibration stereographic projection (hopffibration3d · D141) headless regression.
 * Run: node tests/board3d_hopf.mjs
 */
import {
  HOPF_INTENT_RE, isHopf3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_HOPF_PROMPT, BOARD3D_HOPF_PROMPT_OPS,
  BOARD3D_CLEBSCH_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_HOPF_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  HOPF_RADIUS_DEFAULT, HOPF_RADIUS_MIN, HOPF_RADIUS_MAX,
  HOPF_LAT_STEPS_DEFAULT, HOPF_LAT_STEPS_MIN, HOPF_LAT_STEPS_MAX,
  HOPF_LON_STEPS_DEFAULT, HOPF_LON_STEPS_MIN, HOPF_LON_STEPS_MAX,
  HOPF_SEGMENTS_DEFAULT, HOPF_SEGMENTS_MIN, HOPF_SEGMENTS_MAX,
  HOPF_BASE_RADIUS_DEFAULT, HOPF_BASE_RADIUS_MIN, HOPF_BASE_RADIUS_MAX,
  HOPF_FRAME_SCALE_DEFAULT, HOPF_FRAME_SCALE_MIN, HOPF_FRAME_SCALE_MAX,
  HOPF_VERTEX_SIZE_DEFAULT, HOPF_VERTEX_SIZE_MIN, HOPF_VERTEX_SIZE_MAX,
  HOPF_LABEL_LIFT_DEFAULT, HOPF_PHI_MIN, HOPF_PHI_MAX,
  HOPF_LINE_HALF_LENGTH, HOPF_TOL, HOPF_MODE_DEFAULT, HOPF_MODES, HOPF_AXES, HOPF_COLORS,
  hopfMap4, hopfBasePoint, hopfFiberPoint4, hopfStereoProject, hopfStereoInverse,
  hopfComplexLineNormals, hopfProjectedSurface, hopfIntersectSurfaces, hopfProjectedCircle,
  hopfFiberSamples, hopfEtaSamples, hopfDiskIntersectionCount, hopfLinkingMagnitude,
  hopfGeometry, resolveHopfFibration3D,
} from '../js/board3d-hopffibration.js';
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
const dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
const norm3 = (a) => Math.hypot(a[0], a[1], a[2]);

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 142 && BOARD3D_ALL_CMDS[140] === 'hopffibration3d'
  && BOARD3D_ALL_CMDS[139] === 'clebschcubic3d' && BOARD3D_ALL_CMDS[138] === 'onehundredtwentycell3d'
  && BOARD3D_ALL_CMDS[137] === 'sixhundredcell3d' && BOARD3D_ALL_CMDS[134] === 'tesseract3d',
'registry 141, last = hopffibration3d, history tail intact');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_HOPF_OPS.length === 1 && BOARD3D_HOPF_OPS[0] === 'hopffibration3d', 'ops standalone');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('hopffibration3d')), 'new command not in frozen historical prefixes');
assert(HOPF_RADIUS_DEFAULT === 1 && HOPF_RADIUS_MIN === 0.5 && HOPF_RADIUS_MAX === 4, 'radius domain');
assert(HOPF_LAT_STEPS_DEFAULT === 3 && HOPF_LAT_STEPS_MIN === 1 && HOPF_LAT_STEPS_MAX === 6, 'latSteps domain');
assert(HOPF_LON_STEPS_DEFAULT === 6 && HOPF_LON_STEPS_MIN === 2 && HOPF_LON_STEPS_MAX === 12, 'lonSteps domain');
assert(HOPF_SEGMENTS_DEFAULT === 48 && HOPF_SEGMENTS_MIN === 16 && HOPF_SEGMENTS_MAX === 128, 'segments domain');
assert(HOPF_BASE_RADIUS_DEFAULT === 0.32 && HOPF_BASE_RADIUS_MIN === 0.05 && HOPF_BASE_RADIUS_MAX === 1.5, 'baseRadius domain');
assert(HOPF_FRAME_SCALE_DEFAULT === 0.35 && HOPF_FRAME_SCALE_MIN === 0.05 && HOPF_FRAME_SCALE_MAX === 2, 'frameScale domain');
assert(HOPF_VERTEX_SIZE_DEFAULT === 0.09 && HOPF_VERTEX_SIZE_MIN === 0.01 && HOPF_VERTEX_SIZE_MAX === 1, 'vertexSize domain');
assert(HOPF_LABEL_LIFT_DEFAULT === 0.15 && HOPF_LINE_HALF_LENGTH === 4 && HOPF_TOL === 1e-9, 'label/line/tol constants');
assert(approx(HOPF_PHI_MIN, Math.PI / 6) && approx(HOPF_PHI_MAX, (2 * Math.PI) / 3), 'latitude band');
assert(HOPF_MODE_DEFAULT === 'both' && HOPF_MODES.join(',') === 'both,fibers,analysis', 'mode domain');
assert(HOPF_AXES.join(',') === 'x,y,z' && HOPF_COLORS.length === 7, 'axes and palette');

section('B. Hopf map, S3 representative and stereographic inverse');
{
  const etas = [
    [0, 0, 1], [0, 0, -1], [1, 0, 0], [0, 1, 0], [-1, 0, 0],
    [Math.sqrt(3) / 3, Math.sqrt(3) / 3, Math.sqrt(3) / 3],
  ];
  for (let i = 0; i < etas.length; i++) {
    const eta = etas[i];
    const base = hopfBasePoint(eta);
    assert(approx(dot4(base, base), 1), `base unit ${i}`);
    for (const R of [0.5, 1, 2.5]) {
      for (let k = 0; k < 32; k++) {
        const theta = (2 * Math.PI * k) / 32;
        const x = hopfFiberPoint4(base, theta, R);
        assert(approx(dot4(x, x), R * R, 1e-12), `S3 radius ${i}.${R}.${k}`);
        const h = hopfMap4(x[0], x[1], x[2], x[3], R);
        assert(approx(h[0], eta[0], 1e-12) && approx(h[1], eta[1], 1e-12) && approx(h[2], eta[2], 1e-12), `Hopf map invariant ${i}.${R}.${k}`);
        const [A, B] = hopfComplexLineNormals(base);
        assert(approx(dot4(A, A), 1) && approx(dot4(B, B), 1) && approx(dot4(A, B), 0, 1e-12), `normals orthonormal ${i}.${R}.${k}`);
        assert(approx(dot4(A, x), 0, 1e-12) && approx(dot4(B, x), 0, 1e-12), `complex line ${i}.${R}.${k}`);
        if (Math.abs(x[3] - R) > 1e-6) {
          const P = hopfStereoProject(x, R);
          const back = hopfStereoInverse(P, R);
          assert(approx(back[0], x[0], 1e-10) && approx(back[1], x[1], 1e-10)
            && approx(back[2], x[2], 1e-10) && approx(back[3], x[3], 1e-10), `stereo roundtrip ${i}.${R}.${k}`);
        }
      }
    }
  }
}
{
  // 极点的解析纤维形状
  const north = hopfProjectedCircle(hopfBasePoint([0, 0, 1]), 1);
  assert(!north.isLine && approx(norm3(north.center), 0) && approx(north.radius, 1), 'north fiber = unit circle z=0');
  assert(approx(Math.abs(dot3(north.normal, [0, 0, 1])), 1), 'north circle plane z=0');
  const south = hopfProjectedCircle(hopfBasePoint([0, 0, -1]), 1);
  assert(south.isLine && approx(Math.abs(Math.abs(south.dir[2]) - 1), 0), 'south fiber = z axis line');
  assert(hopfFiberSamples(hopfBasePoint([0, 0, -1]), 1, 48) === null, 'south fiber has no finite sample list');
  const eq = hopfProjectedCircle(hopfBasePoint([1, 0, 0]), 1);
  assert(!eq.isLine && approx(eq.radius, Math.SQRT2) && approx(norm3(eq.center), 1), 'equator fiber circle (0,1,0) radius sqrt2');
  assert(approx(eq.center[0], 0) && approx(eq.center[1], 1) && approx(eq.center[2], 0), 'equator circle center');
}

section('C. projected sphere/plane surfaces and analytic circle closure');
for (const R of [1, 2]) {
  const etas = hopfEtaSamples(3, 6);
  assert(etas.length === 20, `eta count 20 (R=${R})`);
  assert(etas[0].kind === 'north' && etas[19].kind === 'south', 'north/south poles present');
  for (const entry of etas) {
    const base = hopfBasePoint(entry.eta);
    const [A, B] = hopfComplexLineNormals(base);
    const sA = hopfProjectedSurface(A, R);
    const sB = hopfProjectedSurface(B, R);
    const c = hopfIntersectSurfaces(sA, sB);
    const c2 = hopfProjectedCircle(base, R);
    assert(c.isLine === c2.isLine, `circle/line classification ${entry.name}`);
    if (c.isLine) continue;
    assert(approx(c.center[0], c2.center[0]) && approx(c.center[1], c2.center[1]) && approx(c.center[2], c2.center[2]), `center match ${entry.name}`);
    assert(approx(c.radius, c2.radius), `radius match ${entry.name}`);
    const pts = hopfFiberSamples(base, R, 128);
    let maxCircle = 0, maxPlane = 0, maxHopf = 0;
    for (const P of pts) {
      maxCircle = Math.max(maxCircle, Math.abs(norm3([
        P[0] - c.center[0], P[1] - c.center[1], P[2] - c.center[2],
      ]) - c.radius));
      maxPlane = Math.max(maxPlane, Math.abs(dot3([
        P[0] - c.center[0], P[1] - c.center[1], P[2] - c.center[2],
      ], c.normal)));
      const x = hopfStereoInverse(P, R);
      const h = hopfMap4(x[0], x[1], x[2], x[3], R);
      maxHopf = Math.max(maxHopf, Math.abs(h[0] - entry.eta[0]), Math.abs(h[1] - entry.eta[1]), Math.abs(h[2] - entry.eta[2]));
    }
    assert(maxCircle < HOPF_TOL, `analytic circle residual ${entry.name} R=${R}: ${maxCircle}`);
    assert(maxPlane < HOPF_TOL, `circle plane residual ${entry.name} R=${R}: ${maxPlane}`);
    assert(maxHopf < HOPF_TOL, `Hopf residual ${entry.name} R=${R}: ${maxHopf}`);
    assert(approx(dot3(c2.e1, c2.e1), 1) && approx(dot3(c2.e2, c2.e2), 1) && approx(dot3(c2.e1, c2.e2), 0)
      && approx(dot3(c2.e1, c2.normal), 0) && approx(dot3(c2.e2, c2.normal), 0), `circle frame orthonormal ${entry.name}`);
  }
}

section('D. linking number one for every fiber pair');
{
  const g = hopfGeometry({});
  assert(g.ok, 'default geometry ok');
  assert(g.fiberCount === 20 && g.circleCount === 19 && g.lineCount === 1 && g.checkedPairs === 190, '20 fibers = 19 circles + 1 line, 190 pairs');
  assert(g.allLinkingOne, 'all 190 pairs |Lk|=1');
  assert(g.maxHopfResidual < HOPF_TOL && g.maxSphereResidual < HOPF_TOL
    && g.maxComplexResidual < HOPF_TOL && g.maxCircleResidual < HOPF_TOL && g.maxPlaneResidual < HOPF_TOL, 'geometry conservation');
  for (let i = 0; i < g.fibers.length; i++) {
    for (let j = i + 1; j < g.fibers.length; j++) {
      const ci = g.fibers[i].circle, cj = g.fibers[j].circle;
      assert(hopfDiskIntersectionCount(ci.isLine ? cj : ci, ci.isLine ? ci : cj) === 1, `disk intersection ${i}.${j} forward`);
      assert(hopfLinkingMagnitude(ci, cj) === 1, `|Lk| ${i}.${j}`);
    }
  }
}

section('E. parameter grid and clean geometry');
for (const [lat, lon, radius, segments] of [
  [1, 2, 0.5, 16], [2, 5, 1, 32], [3, 6, 1, 48], [4, 8, 2, 64], [6, 12, 4, 128],
]) {
  const g = hopfGeometry({ latSteps: lat, lonSteps: lon, radius, segments });
  assert(g.ok && g.fiberCount === lat * lon + 2 && g.circleCount === lat * lon + 1
    && g.lineCount === 1 && g.allLinkingOne, `grid ${lat}x${lon} R=${radius} segments=${segments}`);
  assert(g.maxHopfResidual < HOPF_TOL && g.maxCircleResidual < HOPF_TOL && g.maxPlaneResidual < HOPF_TOL, `grid ${lat}x${lon} residuals`);
}

section('F. dirty input atomic rejection, switches, colors and id safety');
{
  const dirty = [
    null, undefined, [], 42, 'hopf',
    { radius: 0 }, { radius: 4.01 }, { radius: NaN }, { radius: 'bad' },
    { latSteps: 0 }, { latSteps: 7 }, { latSteps: 2.5 }, { latSteps: 'x' },
    { lonSteps: 1 }, { lonSteps: 13 }, { lonSteps: 3.2 }, { lonSteps: null },
    { segments: 15 }, { segments: 129 }, { segments: 1.5 }, { segments: 'bad' },
    { baseRadius: 0.01 }, { baseRadius: 2 }, { frameScale: 0 }, { frameScale: 3 },
    { mode: 'bad' }, { axis: 'w' }, { center: [1, 2] }, { center: [1, 'x', 3] },
    { opacity: 'bad' }, { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: 6 },
    { asFibers: 'no' }, { asBase: 1 }, { asAxis: [] }, { asFrame: null },
    { asPoints: 'true' }, { asLabels: 0 }, { asReadouts: 'yes' },
    { id: 'has space' }, { id: '' }, { id: 'x'.repeat(65) },
    { colors: ['#fff'] }, { colors: [1, 2, 3, 4, 5, 6, 7] },
    { fiberColor: 'red' }, { polarColor: '#gggggg' }, { baseColor: 123 },
  ];
  for (let i = 0; i < dirty.length; i++) {
    const r = resolveHopfFibration3D(dirty[i], { objects: [] });
    assert(!r.ok && typeof r.error === 'string' && r.error.length > 0, `dirty ${i} rejected`);
  }
}
{
  const cmd = { mode: 'fibers', colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777'], segments: 16, opacity: 0.5 };
  const state = { objects: [{ id: 'hopffibration3d' }] };
  const frozen = JSON.stringify(state);
  const cmdFrozen = JSON.stringify(cmd);
  const r = resolveHopfFibration3D(cmd, state);
  assert(r.ok && r.items.length === 19 * 16 + 1, 'mode fibers default with 16 segments (19 circles + 1 line)');
  assert(r.items.every((it) => it.id !== 'hopffibration3d' && it.id.startsWith('hopffibration3d_')), '64-char id collision avoided');
  assert(r.items.every((it) => (it.color === '#111111' || it.color === '#222222') && it.opacity === 0.5), 'custom colors and opacity applied');
  assert(JSON.stringify(state) === frozen && JSON.stringify(cmd) === cmdFrozen, 'state/cmd not mutated');
}
{
  const r = resolveHopfFibration3D({ id: 'H'.repeat(64), mode: 'analysis', asLabels: false, asReadouts: false }, { objects: [] });
  assert(r.ok && r.items.every((it) => it.id.length <= 64), '64-char id stem safe');
  assert(!r.items.some((it) => it.type === 'label'), 'mode analysis without labels');
  assert(r.items.some((it) => it.type === 'point') && r.items.some((it) => it.color === '#f59e0b'), 'analysis keeps points and axis');
}

section('G. executor integration and api failure');
{
  let calls = 0;
  const api = { add: (o) => { calls++; return o.id; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'hopffibration3d' }], api);
  assert(res.length === 1 && res[0].ok && res[0].op === 'hopffibration3d' && res[0].count === 1155, 'executor default 1155');
  assert(calls === 1155 && res[0].meta.fiberCount === 20 && res[0].meta.circleCount === 19
    && res[0].meta.lineCount === 1 && res[0].meta.allLinkingOne === true, 'executor api calls and meta');
  assert(res[0].meta.maxHopfResidual < HOPF_TOL, 'executor meta residual');
}
{
  let calls = 0;
  const api = { add: (o) => { calls++; if (calls === 3) return false; return o.id; }, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'hopffibration3d', mode: 'fibers', segments: 16 }], api);
  assert(!res[0].ok && res[0].failed && res[0].failed.length === 1 && res[0].failed[0].error === '画板新建失败', 'api failure atomic report');
}
{
  const api = { add: (o) => o.id, getState: () => ({ objects: [] }) };
  const res = applyBoard3DCommands([{ op: 'hopffibration3d', radius: 99 }], api);
  assert(res.length === 1 && !res[0].ok && /radius 需/.test(res[0].error), 'executor dirty input rejected');
}

section('H. protocol intent isolation and collaboration rules (static)');
assert(HOPF_INTENT_RE.test('画 Hopf 纤维族') && isHopf3DIntent('hopffibration3d'), 'Hopf intent detected');
assert(isHopf3DIntent('画 Hopf fibration') && isHopf3DIntent('霍普夫纤维') && isHopf3DIntent('Hopf 映射'), 'Chinese/English alias intent');
assert(!isHopf3DIntent('画一个正方体') && !isHopf3DIntent('画 Villarceau 圆')
  && !isHopf3DIntent('画 Clebsch 对角三次曲面') && !isHopf3DIntent('2D 平面几何'), 'other intents isolated');
assert(resolveBoardMode({ detect3d: true }, '画 Hopf 纤维族') === '3d', 'backend routes Hopf to 3D');
assert(resolveBoardMode({ detect3d: true }, '画 Clebsch 对角三次曲面') === '3d', 'backend still routes Clebsch to 3D');
assert(resolveBoardMode({ detect3d: true }, '画一个圆') === '2d', 'backend still routes 2D');
assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_CLEBSCH_PROMPT.includes('clebschcubic3d') && isBoard3DIntent('画一个正方体'), 'history prompts intact');
assert(BOARD3D_HOPF_PROMPT.includes('hopffibration3d') && BOARD3D_HOPF_PROMPT.includes('链接数')
  && BOARD3D_HOPF_PROMPT_OPS.length === 1 && BOARD3D_HOPF_PROMPT_OPS[0] === 'hopffibration3d', 'new prompt ops standalone');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_HOPF_PROMPT') > np.lastIndexOf('BOARD3D_CLEBSCH_PROMPT_OPS'), 'new section appended after D140');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isClebsch3DIntent'), '2D main prompt and D140 intact');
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
  assert(n.some((l) => l.includes('isHopf3DIntent') && l.includes('BOARD3D_HOPF_PROMPT')), 'backend guards hopffibration3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'hopffibration3d'"), 'command palette registers hopffibration3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'clebschcubic3d'"), 'D140 entry still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 142 ops')), 'registry comment updated to 141 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'hopffibration3d'"), 'AI readout column registers hopffibration3d');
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
