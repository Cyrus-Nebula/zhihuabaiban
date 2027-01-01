/**
 * Darboux cyclide implicit quartic and two analytic circle families (darbouxcyclide3d · D143)
 * headless regression.
 * Run: node tests/board3d_darboux.mjs
 */
import {
  DARBOUX_INTENT_RE, isDarboux3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_DARBOUX_PROMPT, BOARD3D_DARBOUX_PROMPT_OPS,
  BOARD3D_PENTACHORON_PROMPT, BOARD3D_HOPF_PROMPT, BOARD3D_CLEBSCH_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_DARBOUX_OPS, BOARD3D_PENTACHORON_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  DARBOUX_K_DEFAULT, DARBOUX_K_MIN, DARBOUX_K_MAX,
  DARBOUX_D_DEFAULT, DARBOUX_D_MIN, DARBOUX_D_MAX,
  DARBOUX_ULINES_DEFAULT, DARBOUX_ULINES_MIN, DARBOUX_ULINES_MAX,
  DARBOUX_SEGMENTS_DEFAULT, DARBOUX_SEGMENTS_MIN, DARBOUX_SEGMENTS_MAX,
  DARBOUX_VLINES_DEFAULT, DARBOUX_VLINES_MIN, DARBOUX_VLINES_MAX,
  DARBOUX_VMESH_DEFAULT, DARBOUX_VMESH_MIN, DARBOUX_VMESH_MAX,
  DARBOUX_MODE_DEFAULT, DARBOUX_MODES, DARBOUX_AXES,
  DARBOUX_POINT_SIZE_DEFAULT, DARBOUX_POINT_SIZE_MIN, DARBOUX_POINT_SIZE_MAX,
  DARBOUX_FRAME_SCALE_DEFAULT, DARBOUX_FRAME_SCALE_MIN, DARBOUX_FRAME_SCALE_MAX,
  DARBOUX_LABEL_LIFT_DEFAULT, DARBOUX_TOL, DARBOUX_COLORS,
  DARBOUX_FAMILIES, DARBOUX_DUPIN_K,
  add3, sub3, mul3, dot3, norm3, cross3, dot4, norm4, r4Vec,
  darbouxImplicit, darbouxImplicitGrad, darbouxQuadric4,
  darbouxStereoProject4, darbouxStereoInverse3,
  darbouxCrossAngle, darbouxIsDupin, darbouxZ0Radii, darbouxTopHeight,
  darbouxCircleGeometry, darbouxCirclePoint, darbouxS3Point,
  darbouxSurfacePoint, darbouxRotateZ, darbouxOrient,
  darbouxGradientError, darbouxGeometry, resolveDarbouxCyclide3D,
} from '../js/board3d-darboux.js';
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
const TAU = 2 * Math.PI;

/* ---------------- A. 常量与历史契约 ---------------- */
section('A. constants and historical registry contract');
assert(approx(DARBOUX_K_DEFAULT, 1.6) && approx(DARBOUX_K_MIN, 0.15) && approx(DARBOUX_K_MAX, 3), 'k bounds');
assert(approx(DARBOUX_D_DEFAULT, 0.5) && approx(DARBOUX_D_MIN, 0.05) && approx(DARBOUX_D_MAX, 0.95), 'd bounds');
assert(DARBOUX_ULINES_DEFAULT === 12 && DARBOUX_ULINES_MIN === 4 && DARBOUX_ULINES_MAX === 24, 'uLines bounds');
assert(DARBOUX_SEGMENTS_DEFAULT === 48 && DARBOUX_SEGMENTS_MIN === 12 && DARBOUX_SEGMENTS_MAX === 96, 'segments bounds');
assert(DARBOUX_VLINES_DEFAULT === 10 && DARBOUX_VLINES_MIN === 4 && DARBOUX_VLINES_MAX === 24, 'vLines bounds');
assert(DARBOUX_VMESH_DEFAULT === 24 && DARBOUX_VMESH_MIN === 8 && DARBOUX_VMESH_MAX === 64, 'vMesh bounds');
assert(DARBOUX_MODE_DEFAULT === 'both' && DARBOUX_MODES.length === 5 && DARBOUX_AXES.length === 3, 'mode and axes');
assert(approx(DARBOUX_POINT_SIZE_DEFAULT, 0.06) && approx(DARBOUX_FRAME_SCALE_DEFAULT, 0.25) && approx(DARBOUX_LABEL_LIFT_DEFAULT, 0.12), 'style defaults');
assert(DARBOUX_TOL === 1e-9 && DARBOUX_COLORS.length === 9, 'tolerance and palette');
assert(DARBOUX_FAMILIES[0] === 1 && DARBOUX_FAMILIES[1] === -1 && DARBOUX_DUPIN_K === 1, 'circle families and Dupin k');
assert(BOARD3D_DARBOUX_OPS.length === 1 && BOARD3D_DARBOUX_OPS[0] === 'darbouxcyclide3d' && Object.isFrozen(BOARD3D_DARBOUX_OPS), 'ops frozen');
assert(BOARD3D_PENTACHORON_OPS.length === 1 && Object.isFrozen(BOARD3D_PENTACHORON_OPS), 'D142 ops intact');
assert(BOARD3D_OPS && BOARD3D_ALL_OPS && BOARD3D_FULL_OPS && BOARD3D_ALL_CMDS.includes('darbouxcyclide3d'), 'registry includes new op');
assert(Object.isFrozen(BOARD3D_ALL_CMDS) && BOARD3D_ALL_CMDS.length === 143 && BOARD3D_ALL_CMDS[142] === 'darbouxcyclide3d', 'registry 143 ops');
assert(BOARD3D_ALL_CMDS[141] === 'pentachoron3d' && BOARD3D_ALL_CMDS[140] === 'hopffibration3d' && BOARD3D_ALL_CMDS[139] === 'clebschcubic3d', 'history tail intact');
assert(new Set(BOARD3D_ALL_CMDS).size === 143 && COMPLETE_PREFIXES.length === 46, 'no duplicates, prefix snapshots intact');

/* ---------------- B. 隐式四次曲面与解析梯度 ---------------- */
section('B. implicit quartic and analytic gradient');
for (const k of [0.15, 0.4, 1, 1.6, 2.4, 3]) {
  for (const d of [0.05, 0.2, 0.5, 0.8, 0.95]) {
    const z0 = darbouxZ0Radii(d);
    assert(approx(darbouxImplicit(z0.outer, 0, 0, k, d), 0, 1e-8), `F(rho_out)=0 k=${k} d=${d}`);
    assert(approx(darbouxImplicit(z0.inner, 0, 0, k, d), 0, 1e-8), `F(rho_in)=0 k=${k} d=${d}`);
    assert(approx(z0.outer * z0.inner, 1, 1e-12), `rho_out*rho_in=1 d=${d}`);
    const top = darbouxTopHeight(k, d);
    assert(approx(darbouxImplicit(top.rhoTop, 0, top.zMax, k, d), 0, 1e-8), `F(top)=0 k=${k} d=${d}`);
    assert(approx(1 - d - d * (1 + k) * top.zMax * top.zMax, 0, 1e-12), `discriminant=0 k=${k} d=${d}`);
    assert(darbouxGradientError(k, d, 8) < 1e-8, `gradient FD k=${k} d=${d}`);
    assert(approx(darbouxCrossAngle(k), Math.acos((1 - k) / (1 + k)), 1e-14), `cross angle k=${k}`);
    assert(darbouxIsDupin(k) === (k === 1), `Dupin iff k=1 (k=${k})`);
  }
}
for (const k of [0.35, 1, 1.6, 2.8]) {
  for (const d of [0.15, 0.5, 0.85]) {
    for (const sigma of DARBOUX_FAMILIES) {
      for (let i = 0; i < 8; i++) {
        const theta = TAU * i / 8;
        const g = darbouxCircleGeometry(theta, sigma, k, d);
        assert(approx(norm3(g.u), 1), 'u unit');
        assert(approx(norm3(g.v), 1), 'v unit');
        assert(approx(dot3(g.u, g.v), 0), 'u perp v');
        assert(approx(dot3(g.normal, g.u), 0) && approx(dot3(g.normal, g.v), 0), 'normal perp plane basis');
        assert(approx(dot3(g.planeRaw, g.center), 0), 'plane through circle center');
        assert(approx(g.radius, Math.sqrt(1 - d) / Math.sqrt(d)), 'radius closed form');
        assert(approx(norm3(g.center), 1 / Math.sqrt(d)), 'center radius closed form');
        for (let j = 0; j < 8; j++) {
          const phi = TAU * j / 8;
          const p = darbouxCirclePoint(theta, phi, sigma, k, d);
          assert(Math.abs(darbouxImplicit(p[0], p[1], p[2], k, d)) < 1e-9, 'circle point on quartic');
          assert(Math.abs(dot3(g.planeRaw, p)) / Math.sqrt(1 + k) < 1e-9, 'circle point on plane');
          assert(Math.abs(norm3(sub3(p, g.center)) - g.radius) < 1e-9, 'circle point equidistant');
          const back = darbouxStereoInverse3(p);
          assert(Math.abs(norm4(back) - 1) < 1e-9, 'inverse on S3');
          assert(Math.abs(darbouxQuadric4(back, k, d)) < 1e-9, 'inverse on Q_d');
        }
      }
    }
  }
}

/* ---------------- C. S³ 参数化、立体投影往返与两族交角 ---------------- */
section('C. S3 parametrization, stereographic round-trip and crossing angle');
for (const k of [0.2, 1, 1.6, 2.7]) {
  for (const d of [0.08, 0.5, 0.9]) {
    for (const sigma of DARBOUX_FAMILIES) {
      for (let i = 0; i < 10; i++) {
        for (let j = 0; j < 10; j++) {
          const theta = TAU * i / 10, psi = TAU * j / 10;
          const p4 = darbouxS3Point(theta, psi, sigma, k, d);
          assert(Math.abs(norm4(p4) - 1) < 1e-9, 'S3 norm');
          assert(Math.abs(darbouxQuadric4(p4, k, d)) < 1e-9, 'Q_d residual');
          const p = darbouxSurfacePoint(theta, psi, sigma, k, d);
          const back = darbouxStereoInverse3(p);
          assert(p4.every((v, a) => Math.abs(v - back[a]) < 1e-9), 'stereo round-trip');
          assert(Math.abs(darbouxImplicit(p[0], p[1], p[2], k, d)) < 1e-9, 'projected point on quartic');
        }
      }
    }
    const nA = darbouxCircleGeometry(0.731, 1, k, d).normal;
    const nB = darbouxCircleGeometry(0.731, -1, k, d).normal;
    assert(Math.abs(dot3(nA, nB) - (1 - k) / (1 + k)) < 1e-12, 'family normal dot = (1-k)/(1+k)');
    assert(Math.abs(Math.cos(darbouxCrossAngle(k)) - dot3(nA, nB)) < 1e-12, 'cross angle matches normals');
    // 旋转与镜像对称
    const p = darbouxCirclePoint(0.42, 1.13, 1, k, d);
    const q = darbouxRotateZ(p, 2.345);
    assert(Math.abs(darbouxImplicit(q[0], q[1], q[2], k, d)) < 1e-9, 'rotation symmetry');
    assert(Math.abs(darbouxImplicit(-p[0], p[1], p[2], k, d)) < 1e-9, 'x mirror symmetry');
    assert(Math.abs(darbouxImplicit(p[0], -p[1], p[2], k, d)) < 1e-9, 'y mirror symmetry');
    assert(Math.abs(darbouxImplicit(p[0], p[1], -p[2], k, d)) < 1e-9, 'z mirror symmetry');
  }
}
{
  const p = [1, 2, 3];
  assert(darbouxOrient('z', [0, 0, 0], p).every((v, i) => v === p[i]), 'orient z');
  assert(darbouxOrient('x', [1, 1, 1], p).join(',') === '3,4,2', 'orient x');
  assert(darbouxOrient('y', [1, 1, 1], p).join(',') === '4,2,3', 'orient y');
  assert(r4Vec([-0, 1.23456, -2]).join(',') === '0,1.2346,-2', 'r4Vec normalizes -0');
  const a = add3(p, p), b = sub3(p, p), c = mul3(p, 2);
  assert(a.join(',') === '2,4,6' && b.join(',') === '0,0,0' && c.join(',') === '2,4,6', 'vector helpers');
  assert(approx(dot3(p, p), 14) && approx(norm3([3, 4, 0]), 5) && norm3(cross3([1, 0, 0], [0, 1, 0])) === 1, 'dot/norm/cross');
}

/* ---------------- D. 参数网格与原子拒绝 ---------------- */
section('D. parameter grid and atomic rejection');
for (const k of [0.15, 0.5, 1, 1.6, 2.5, 3]) {
  for (const d of [0.05, 0.2, 0.5, 0.8, 0.95]) {
    const g = darbouxGeometry({ k, d, uLines: 4, segments: 12, vLines: 4, vMesh: 8 });
    assert(g.ok, `geometry grid ok k=${k} d=${d}`);
    if (g.ok) assert(g.maxErr < DARBOUX_TOL, `geometry residual k=${k} d=${d}`);
  }
}
{
  const dirty = [
    null, undefined, [], 42, 'darbouxcyclide3d',
    { k: 0 }, { k: 3.001 }, { k: -1 }, { k: NaN }, { k: Infinity }, { k: 'abc' }, { k: null },
    { d: 0 }, { d: 0.96 }, { d: -0.5 }, { d: NaN }, { d: null }, { d: 'x' },
    { uLines: 3 }, { uLines: 25 }, { uLines: 4.5 }, { uLines: null },
    { segments: 11 }, { segments: 97 }, { segments: 12.2 }, { segments: null },
    { vLines: 3 }, { vLines: 25 }, { vLines: 7.5 },
    { vMesh: 7 }, { vMesh: 65 }, { vMesh: 9.1 },
    { mode: 'bad' }, { mode: null }, { mode: 3 },
    { axis: 'w' }, { axis: null }, { axis: 2 },
    { center: [1, 2] }, { center: [1, 2, NaN] }, { center: 'bad' }, { center: null },
    { opacity: 'x' }, { opacity: NaN },
    { pointSize: 0 }, { pointSize: 1.01 }, { pointSize: null },
    { frameScale: 0.01 }, { frameScale: 3 }, { frameScale: null },
    { labelLift: -1 }, { labelLift: 6 }, { labelLift: null },
    { id: 'bad id' }, { id: '' }, { id: 'a'.repeat(65) }, { id: 12 },
    { colors: [] }, { colors: ['#ffffff'] }, { colors: Array(9).fill(1) },
    { colorA: '#gggggg' }, { colorB: 12 }, { gridColor: 'bad' }, { sectionColor: 'bad' },
    { axisColor: 'bad' }, { frameColor: 'bad' }, { pointColor: 'bad' }, { labelColor: 'bad' },
    { asCirclesA: 'yes' }, { asCirclesB: 1 }, { asGrid: null }, { asSection: 'true' },
    { asCenters: 0 }, { asAxis: 'x' }, { asFrame: 1 }, { asPoints: 'no' },
    { asLabels: 'no' }, { asReadouts: 1 },
  ];
  for (const bad of dirty) {
    const r = resolveDarbouxCyclide3D(bad, { objects: [] });
    assert(!r.ok && typeof r.error === 'string' && r.error.length > 0, `atomic reject: ${String(JSON.stringify(bad)).slice(0, 80)}`);
  }
}

/* ---------------- E. 图元产出、模式、开关、配色与 id 冲突 ---------------- */
section('E. item generation, modes, flags, styles and id conflict avoidance');
{
  const cmd = {};
  const before = JSON.stringify(cmd);
  const state = { objects: [] };
  const r = resolveDarbouxCyclide3D(cmd, state);
  assert(r.ok && r.items.length === 1269, 'default 1269 items');
  assert(JSON.stringify(cmd) === before && state.objects.length === 0, 'read-only cmd/state');
  const types = {};
  for (const it of r.items) types[it.type] = (types[it.type] || 0) + 1;
  assert(types.line === 1255 && types.point === 5 && types.label === 9, 'default item composition');
  assert(r.meta.itemCount === 1269 && !r.meta.isDupin, 'metadata');
  assert(approx(r.meta.z0Outer * r.meta.z0Inner, 1) && approx(r.meta.cosAlpha, (1 - 1.6) / (1 + 1.6)), 'meta invariants');
  assert(r.items.every((it) => /^[A-Za-z0-9_-]{1,64}$/.test(it.id)), 'all ids valid');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, 'all ids unique');
  assert(r.items.every((it) => Number.isFinite(it.opacity) && it.opacity >= 0.1 && it.opacity <= 1), 'all opacity valid');
}
for (const mode of DARBOUX_MODES) {
  const r = resolveDarbouxCyclide3D({ mode, k: 1, d: 0.4, uLines: 6, segments: 16, vLines: 6, vMesh: 12 });
  assert(r.ok && r.items.length > 0, `mode ${mode} ok`);
  assert(r.meta.isDupin === true && approx(r.meta.crossAngle, Math.PI / 2), `mode ${mode} k=1 Dupin`);
}
for (const axis of DARBOUX_AXES) {
  const r = resolveDarbouxCyclide3D({ axis, center: [1, 2, 3], uLines: 4, segments: 12, vLines: 4, vMesh: 8 });
  assert(r.ok && r.items.every((it) => it.id.length <= 64), `axis ${axis} with center`);
}
{
  const c = DARBOUX_COLORS.map((_, i) => ['#123456', '#abcdef', '#333', '#444444', '#555555', '#666', '#777777', '#888', '#999999'][i]);
  const r = resolveDarbouxCyclide3D({ colors: c, colorA: '#ff0000', colorB: '#00ff00', opacity: 0.4, pointSize: 0.08, frameScale: 0.3, labelLift: 0.2, uLines: 4, segments: 12, vLines: 4, vMesh: 8 });
  assert(r.ok && r.items[0].color === '#ff0000' && approx(r.items[0].opacity, 0.4), 'custom colors and opacity');
  const state = { objects: Array.from({ length: 1400 }, (_, i) => ({ id: `darbouxcyclide3d_A_0_${i}` })) };
  const r2 = resolveDarbouxCyclide3D({ uLines: 4, segments: 12, vLines: 4, vMesh: 8 }, state);
  assert(r2.ok && new Set(r2.items.map((it) => it.id)).size === r2.items.length, 'id conflict avoidance');
  assert(r2.items.every((it) => !state.objects.some((o) => o.id === it.id)), 'no collision with existing state');
}

/* ---------------- F. 执行器端到端与失败报告 ---------------- */
section('F. executor end-to-end and failure reporting');
{
  let counter = 0;
  const created = [];
  const api = {
    getState: () => ({ objects: created.slice() }),
    add: (item) => { created.push(item); return ++counter; },
  };
  const res = applyBoard3DCommands([{ op: 'darbouxcyclide3d', uLines: 4, segments: 12, vLines: 4, vMesh: 8 }], api);
  assert(res.length === 1 && res[0].ok && res[0].count > 0 && res[0].created.length === res[0].count, 'executor dispatch ok');
  assert(res[0].meta && res[0].meta.k === 1.6 && res[0].meta.d === 0.5, 'executor meta');
  const bad = applyBoard3DCommands([{ op: 'darbouxcyclide3d', k: 99 }], api);
  assert(bad.length === 1 && !bad[0].ok && typeof bad[0].error === 'string', 'executor rejects bad k');
  const apiFail = {
    getState: () => ({ objects: [] }),
    add: () => false,
  };
  const fail = applyBoard3DCommands([{ op: 'darbouxcyclide3d', uLines: 4, segments: 12, vLines: 4, vMesh: 8 }], apiFail);
  assert(fail.length === 1 && !fail[0].ok && Array.isArray(fail[0].failed) && fail[0].failed.length > 0, 'executor reports add failure');
}

/* ---------------- G. 协议意图隔离与协作静态断言 ---------------- */
section('G. protocol intent isolation and collaboration static assertions');
assert(DARBOUX_INTENT_RE.test('画一个 Darboux 圆纹曲面') && isDarboux3DIntent('画 Darboux cyclide 并标出两族圆'), 'intent positive');
assert(isDarboux3DIntent('darbouxcyclide3d k=2 d=0.4'), 'intent op positive');
assert(!isDarboux3DIntent('画一个圆') && !isDarboux3DIntent('三次函数 x^3-3x 的图象'), 'intent negative 2D');
assert(!isDarboux3DIntent('画正五胞体 5-cell'), 'intent excludes D142');
assert(!isDarboux3DIntent('画 Dupin 圆纹曲面 dupincyclide3d'), 'intent excludes Dupin cyclide');
assert(resolveBoardMode({ detect3d: true }, '画 Darboux 圆纹曲面') === '3d', 'backend routes Darboux to 3D');
assert(resolveBoardMode({ detect3d: true }, '画正五胞体') === '3d', 'backend still routes D142 to 3D');
assert(resolveBoardMode({ detect3d: true }, '画一个圆') === '2d', 'backend still routes 2D');
assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_HOPF_PROMPT.includes('hopffibration3d') && BOARD3D_CLEBSCH_PROMPT.includes('clebschcubic3d') && BOARD3D_PENTACHORON_PROMPT.includes('pentachoron3d') && isBoard3DIntent('画一个正方体'), 'history prompts intact');
assert(BOARD3D_DARBOUX_PROMPT.includes('darbouxcyclide3d') && BOARD3D_DARBOUX_PROMPT.includes('(1−k)/(1+k)')
  && BOARD3D_DARBOUX_PROMPT_OPS.length === 1 && BOARD3D_DARBOUX_PROMPT_OPS[0] === 'darbouxcyclide3d', 'new prompt ops standalone');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_DARBOUX_PROMPT') > np.lastIndexOf('BOARD3D_PENTACHORON_PROMPT_OPS'), 'new section appended after D142');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isPentachoron3DIntent'), '2D main prompt and D142 intact');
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
  assert(n.some((l) => l.includes('isDarboux3DIntent') && l.includes('BOARD3D_DARBOUX_PROMPT')), 'backend guards darbouxcyclide3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'darbouxcyclide3d'"), 'command palette registers darbouxcyclide3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'pentachoron3d'") && n.join('\n').includes("n:'hopffibration3d'"), 'D141/D142 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 143 ops')), 'registry comment updated to 143 ops');
  assert(n.some((l) => l.includes("case 'darbouxcyclide3d'")), 'executor dispatches darbouxcyclide3d');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'darbouxcyclide3d'"), 'AI readout column registers darbouxcyclide3d');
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
