/**
 * Cayley ruled cubic surface (cayleyruledcubic3d · D131) headless regression.
 * Run: node tests/board3d_cayley.mjs
 */
import {
  BOARD3D_CAYLEY_PROMPT, BOARD3D_CAYLEY_PROMPT_OPS,
  CAYLEY_INTENT_RE, isCayley3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_PLUCKERCONOID_PROMPT, isPluckerConoid3DIntent,
  BOARD3D_HELICOID_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_CAYLEY_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  CAYLEY_A_DEFAULT, CAYLEY_A_MIN, CAYLEY_A_MAX,
  CAYLEY_B_DEFAULT, CAYLEY_B_MIN, CAYLEY_B_MAX,
  CAYLEY_C_DEFAULT, CAYLEY_C_MIN, CAYLEY_C_MAX,
  CAYLEY_U_RANGE_DEFAULT, CAYLEY_U_RANGE_MIN, CAYLEY_U_RANGE_MAX,
  CAYLEY_V_RANGE_DEFAULT, CAYLEY_V_RANGE_MIN, CAYLEY_V_RANGE_MAX,
  CAYLEY_U_LINES_DEFAULT, CAYLEY_U_LINES_MIN, CAYLEY_U_LINES_MAX,
  CAYLEY_V_LINES_DEFAULT, CAYLEY_V_LINES_MIN, CAYLEY_V_LINES_MAX,
  CAYLEY_U_STEPS_DEFAULT, CAYLEY_U_STEPS_MIN, CAYLEY_U_STEPS_MAX,
  CAYLEY_FRAME_U_DEFAULT, CAYLEY_FRAME_V_DEFAULT,
  CAYLEY_FRAME_SCALE_DEFAULT, CAYLEY_FRAME_SCALE_MIN, CAYLEY_FRAME_SCALE_MAX,
  CAYLEY_QUAD_LO, CAYLEY_QUAD_HI, CAYLEY_DIFF_H,
  CAYLEY_DERIV_TOL, CAYLEY_CURV_TOL, CAYLEY_RULED_TOL,
  CAYLEY_IMPLICIT_TOL, CAYLEY_GRAD_TOL, CAYLEY_AREA_TOL,
  CAYLEY_MODE_DEFAULT, CAYLEY_MODES, CAYLEY_AXES, CAYLEY_COLORS,
  CAYLEY_VERTEX_SIZE_DEFAULT, CAYLEY_VERTEX_SIZE_MIN, CAYLEY_VERTEX_SIZE_MAX,
  CAYLEY_LABEL_LIFT_DEFAULT,
  cayleyPoint, cayleyPartialU, cayleyPartialV, cayleyPartialUU, cayleyPartialUV, cayleyPartialVV,
  cayleyPartialUFD, cayleyPartialVFD, cayleySecondFD, cayleyDirectrix, cayleyGeneratorDir,
  cayleyRuledResidual, cayleyImplicitResidual, cayleyGradient, cayleyNormalRaw,
  cayleyGradNormalResidual, cayleyFirstForm, cayleySecondForm, cayleyCurvature, cayleyCurvatureFD,
  cayleyAreaElement, cayleyAreaInnerExact, cayleyAreaQuadrature, cayleyAreaRichardson,
  cayleyAreaAnalyticInner, cayleyGeometry, resolveCayley3D,
} from '../js/board3d-cayley.js';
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
const norm3 = (p) => Math.hypot(p[0], p[1], p[2]);
const sub3 = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const add3 = (p, q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
const mul3 = (p, s) => [p[0] * s, p[1] * s, p[2] * s];
const dot3 = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross3 = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

const CASES = [
  [1.2, 1.2, 0.9, 1.5, 1.5],
  [0.5, 2.4, 0.3, 2, 1],
  [3, 0.4, 2, 1, 2.5],
  [0.3, 0.3, 0.2, 0.5, 0.5],
  [4, 4, 3, 3, 3],
  [1.8, 0.7, 1.7, 2.2, 0.8],
];

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 131 && BOARD3D_ALL_CMDS[130] === 'cayleyruledcubic3d', 'registry 131, last = cayleyruledcubic3d');
assert(BOARD3D_ALL_CMDS[129] === 'pluckerconoid3d' && BOARD3D_ALL_CMDS[128] === 'dupincyclide3d' && BOARD3D_ALL_CMDS[127] === 'bour3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_CAYLEY_OPS.length === 1 && BOARD3D_CAYLEY_OPS[0] === 'cayleyruledcubic3d', 'ops standalone');
assert(CAYLEY_A_DEFAULT === 1.2 && CAYLEY_A_MIN === 0.3 && CAYLEY_A_MAX === 4, 'a domain');
assert(CAYLEY_B_DEFAULT === 1.2 && CAYLEY_B_MIN === 0.3 && CAYLEY_B_MAX === 4, 'b domain');
assert(CAYLEY_C_DEFAULT === 0.9 && CAYLEY_C_MIN === 0.2 && CAYLEY_C_MAX === 3, 'c domain');
assert(CAYLEY_U_RANGE_DEFAULT === 1.5 && CAYLEY_U_RANGE_MIN === 0.5 && CAYLEY_U_RANGE_MAX === 3, 'uRange domain');
assert(CAYLEY_V_RANGE_DEFAULT === 1.5 && CAYLEY_V_RANGE_MIN === 0.5 && CAYLEY_V_RANGE_MAX === 3, 'vRange domain');
assert(CAYLEY_U_LINES_DEFAULT === 12 && CAYLEY_U_LINES_MIN === 3 && CAYLEY_U_LINES_MAX === 32, 'uLines domain');
assert(CAYLEY_V_LINES_DEFAULT === 9 && CAYLEY_V_LINES_MIN === 3 && CAYLEY_V_LINES_MAX === 28, 'vLines domain');
assert(CAYLEY_U_STEPS_DEFAULT === 24 && CAYLEY_U_STEPS_MIN === 8 && CAYLEY_U_STEPS_MAX === 64, 'uSteps domain');
assert(CAYLEY_FRAME_U_DEFAULT === 0.6 && CAYLEY_FRAME_V_DEFAULT === 0.5, 'frame defaults');
assert(CAYLEY_FRAME_SCALE_DEFAULT === 0.35 && CAYLEY_FRAME_SCALE_MIN === 0.1 && CAYLEY_FRAME_SCALE_MAX === 2, 'frameScale domain');
assert(CAYLEY_QUAD_LO === 128 && CAYLEY_QUAD_HI === 256, 'quadrature grid');
assert(CAYLEY_DIFF_H === 1e-4 && CAYLEY_DERIV_TOL === 3e-4 && CAYLEY_CURV_TOL === 2e-2, 'difference tolerances');
assert(CAYLEY_RULED_TOL === 1e-10 && CAYLEY_IMPLICIT_TOL === 1e-8 && CAYLEY_GRAD_TOL === 1e-8 && CAYLEY_AREA_TOL === 1e-4, 'invariant tolerances');
assert(CAYLEY_MODE_DEFAULT === 'both' && CAYLEY_MODES.join(',') === 'both,surface,generators,features', 'mode domain');
assert(CAYLEY_AXES.join(',') === 'x,y,z' && CAYLEY_COLORS.length === 9, 'axes and palette');
assert(CAYLEY_VERTEX_SIZE_DEFAULT === 0.09 && CAYLEY_VERTEX_SIZE_MIN === 0.01 && CAYLEY_VERTEX_SIZE_MAX === 1 && CAYLEY_LABEL_LIFT_DEFAULT === 0.15, 'visual defaults');

section('B. parametrization, analytic derivatives, FD and ruled structure');
for (const [a, b, c, U, V] of CASES) {
  for (let i = 0; i < 5; i++) {
    const u = -U + (2 * U * (i + 0.2)) / 5;
    for (let j = 0; j < 5; j++) {
      const v = -V + (2 * V * (j + 0.3)) / 5;
      const p = cayleyPoint(a, b, c, u, v);
      assert(approx(p[0], a * u, 1e-12), `x = a·u (${a},${u})`);
      assert(approx(p[1], b * v, 1e-12), `y = b·v (${b},${v})`);
      assert(approx(p[2], c * (u * v - u ** 3), 1e-12), `z = c(uv−u³) (${c},${u},${v})`);
      const pu = cayleyPartialU(a, b, c, u, v);
      const pv = cayleyPartialV(a, b, c, u, v);
      const puFD = cayleyPartialUFD(a, b, c, u, v, CAYLEY_DIFF_H);
      const pvFD = cayleyPartialVFD(a, b, c, u, v, CAYLEY_DIFF_H);
      assert(norm3(sub3(pu, puFD)) < CAYLEY_DERIV_TOL, `P_u FD (${a},${b},${c},${u},${v})`);
      assert(norm3(sub3(pv, pvFD)) < CAYLEY_DERIV_TOL, `P_v FD (${a},${b},${c},${u},${v})`);
      assert(norm3(cayleyPartialVV(a, b, c, u, v)) === 0, 'P_vv ≡ 0');
      const { puu, puv, pvv } = cayleySecondFD(a, b, c, u, v, CAYLEY_DIFF_H);
      assert(norm3(sub3(cayleyPartialUU(a, b, c, u, v), puu)) < 3e-3, 'P_uu FD');
      assert(norm3(sub3(cayleyPartialUV(a, b, c, u, v), puv)) < 3e-3, 'P_uv FD');
      assert(norm3(pvv) < 3e-3, 'P_vv FD ≈ 0');
      const B = cayleyDirectrix(a, c, u);
      const d = cayleyGeneratorDir(b, c, u);
      assert(approx(B[0], a * u, 1e-12) && B[1] === 0 && approx(B[2], -c * u ** 3, 1e-12), 'directrix B(u)');
      assert(d[0] === 0 && approx(d[1], b, 1e-12) && approx(d[2], c * u, 1e-12), 'generator direction δ(u)');
      assert(norm3(sub3(p, add3(B, mul3(d, v)))) < CAYLEY_RULED_TOL, 'P = B + v·δ (ruled)');
      assert(cayleyRuledResidual(a, b, c, u, v) < CAYLEY_RULED_TOL, 'ruled residual');
      // 直母线中任意两点连线仍在直母线上（严格线性）
      const pA = cayleyPoint(a, b, c, u, -V);
      const pB = cayleyPoint(a, b, c, u, V);
      const lam = (v + V) / (2 * V);
      assert(norm3(sub3(p, add3(pA, mul3(sub3(pB, pA), lam)))) < CAYLEY_RULED_TOL, 'generator affine linearity');
      // 参数化单射：x=a·u 唯一、y=b·v 唯一
      const u2 = p[0] / a, v2 = p[1] / b;
      assert(approx(u2, u, 1e-12) && approx(v2, v, 1e-12), 'parametrization injective');
    }
  }
}

section('C. cubic implicit, gradient-normal identity, fundamental forms and curvature');
for (const [a, b, c, U, V] of CASES) {
  for (let i = 0; i < 5; i++) {
    const u = -U + (2 * U * (i + 0.15)) / 5;
    for (let j = 0; j < 5; j++) {
      const v = -V + (2 * V * (j + 0.45)) / 5;
      const p = cayleyPoint(a, b, c, u, v);
      assert(cayleyImplicitResidual(a, b, c, p) < CAYLEY_IMPLICIT_TOL, 'cubic implicit residual');
      const g = cayleyGradient(a, b, c, p);
      assert(approx(g[2], -(a ** 3) * b, 1e-12), '∂F/∂z = −a³b ≠ 0 (affine regular)');
      const nRaw = cayleyNormalRaw(a, b, c, u, v);
      assert(norm3(sub3(g, mul3(nRaw, -(a * a)))) < 1e-8, '∇F = −a²(P_u×P_v)');
      assert(cayleyGradNormalResidual(a, b, c, u, v) < CAYLEY_GRAD_TOL, 'gradient-normal residual');
      const pu = cayleyPartialU(a, b, c, u, v);
      const pv = cayleyPartialV(a, b, c, u, v);
      assert(norm3(sub3(cross3(pu, pv), nRaw)) < 1e-10, 'N₀ = P_u × P_v');
      const I = cayleyFirstForm(a, b, c, u, v);
      assert(approx(I.E, dot3(pu, pu), 1e-12), 'E');
      assert(approx(I.F, dot3(pu, pv), 1e-12), 'F');
      assert(approx(I.G, dot3(pv, pv), 1e-12), 'G');
      assert(approx(I.W2, dot3(nRaw, nRaw), 1e-10), 'EG−F² = |N₀|²');
      const N = mul3(nRaw, 1 / norm3(nRaw));
      const II = cayleySecondForm(a, b, c, u, v);
      assert(approx(II.e, dot3(N, cayleyPartialUU(a, b, c, u, v)), 1e-12), 'e');
      assert(approx(II.f, dot3(N, cayleyPartialUV(a, b, c, u, v)), 1e-12), 'f');
      assert(II.g === 0 && approx(dot3(N, cayleyPartialVV(a, b, c, u, v)), 0, 1e-12), 'g ≡ 0');
      const ca = cayleyCurvature(a, b, c, u, v);
      const fd = cayleyCurvatureFD(a, b, c, u, v, CAYLEY_DIFF_H);
      assert(ca.K <= 0 && ca.K <= 1e-12, 'K ≤ 0');
      assert(Math.abs(ca.K - fd.K) / Math.max(1e-6, Math.abs(ca.K)) < CAYLEY_CURV_TOL, 'K analytic vs FD');
      assert(Math.abs(ca.H - fd.H) / Math.max(1e-6, Math.abs(ca.H)) < CAYLEY_CURV_TOL, 'H analytic vs FD');
      assert(approx(ca.K, -((a * b * c) ** 2) / (I.W2 ** 2), 1e-12), 'K closed form');
      assert(approx(cayleyAreaElement(a, b, c, u, v), Math.sqrt(I.W2), 1e-12), 'area element = |N₀|');
    }
  }
}

section('D. two-level area quadrature, Richardson and analytic inner primitive');
for (const [a, b, c, U, V] of CASES) {
  const q = cayleyAreaRichardson(a, b, c, U, V, CAYLEY_QUAD_LO, CAYLEY_QUAD_HI);
  const exact = cayleyAreaAnalyticInner(a, b, c, U, V, 4000);
  assert(q.hi > q.lo, 'midpoint quadrature refines upward');
  assert(Math.abs(q.richardson - exact) / exact < CAYLEY_AREA_TOL, `Richardson vs analytic inner (${a},${b},${c})`);
  assert(Math.abs(q.hi - exact) / exact < 5e-3, 'hi grid vs analytic inner');
  for (let i = 0; i < 5; i++) {
    const u = -U + (2 * U * i) / 4;
    let mid = 0;
    const nv = 400;
    const dv = (2 * V) / nv;
    for (let j = 0; j < nv; j++) mid += cayleyAreaElement(a, b, c, u, -V + (j + 0.5) * dv);
    assert(Math.abs(mid * dv - cayleyAreaInnerExact(a, b, c, u, V)) / Math.max(1e-6, mid * dv) < 1e-5, 'inner primitive');
  }
}
assert(approx(cayleyAreaAnalyticInner(1.2, 1.2, 0.9, 1.5, 1.5, 4000), 29.780373793, 1e-5), 'default area reference 29.7803738');

section('E. pure geometry solve and dirty-input atomic rejection');
for (const cfg of CASES.map(([a, b, c, uRange, vRange]) => ({ a, b, c, uRange, vRange }))) {
  const g = cayleyGeometry(cfg);
  assert(g.ok === true, `geometry ok ${JSON.stringify(cfg)}`);
  assert(g.maxImplicit < CAYLEY_IMPLICIT_TOL && g.maxGrad < CAYLEY_GRAD_TOL && g.maxRuled < CAYLEY_RULED_TOL, 'geometry invariants');
  assert(g.maxCurvErr < CAYLEY_CURV_TOL && g.maxDerivErr < CAYLEY_DERIV_TOL && g.areaDiff < CAYLEY_AREA_TOL, 'geometry FD & area');
}
const DIRTY_GEO = [
  null, undefined, [], 'cayleyruledcubic3d', 42,
  { a: 0 }, { a: 0.29 }, { a: 4.01 }, { a: 'x' }, { a: NaN }, { a: Infinity },
  { b: 0.1 }, { b: 4.1 }, { b: null }, { b: {} },
  { c: 0.19 }, { c: 3.01 }, { c: -1 }, { c: false },
  { uRange: 0.49 }, { uRange: 3.01 }, { uRange: 'x' },
  { vRange: 0.49 }, { vRange: 3.01 }, { vRange: [] },
  { uLines: 2 }, { uLines: 33 }, { uLines: 12.5 }, { uLines: 'x' },
  { vLines: 2 }, { vLines: 29 }, { vLines: 9.2 },
  { uSteps: 7 }, { uSteps: 65 }, { uSteps: 24.1 },
  { frameU: 'x' }, { frameV: NaN }, { frameScale: 0.09 }, { frameScale: 2.01 },
  { mode: 'unknown' }, { axis: 'w' }, { center: [0, 0] }, { center: ['a', 0, 0] }, { center: [NaN, 0, 0] },
];
const DIRTY_CMD = [
  { opacity: 'x' }, { vertexSize: 0.005 }, { vertexSize: 1.01 }, { labelLift: -1 }, { labelLift: 6 },
  { id: 'bad id!' }, { id: '' }, { id: 123 },
  { colors: ['#000000'] }, { colors: Array(9).fill(123) },
  { surfaceColor: 'red' }, { lineColor: 123 }, { axisColor: '' }, { directrixColor: 'rgb(0,0,0)' },
  { asSurface: 'true' }, { asFrame: 1 }, { asReadouts: null },
];
for (const cmd of DIRTY_GEO) {
  const g = cayleyGeometry(cmd);
  const r = resolveCayley3D(cmd, { objects: [] });
  assert(g.ok === false && typeof g.error === 'string', `geometry rejects ${JSON.stringify(cmd)}`);
  assert(r.ok === false && typeof r.error === 'string' && !r.items, `resolve rejects ${JSON.stringify(cmd)}`);
}
for (const cmd of DIRTY_CMD) {
  const r = resolveCayley3D(cmd, { objects: [] });
  assert(r.ok === false && typeof r.error === 'string' && !r.items, `resolve rejects ${JSON.stringify(cmd)}`);
}

section('F. default items, modes, flags, styles and id avoidance');
{
  const r = resolveCayley3D({});
  assert(r.ok === true && r.items.length === 275, `default 275 items, got ${r.ok ? r.items.length : r.error}`);
  const pts = r.items.filter((x) => x.type === 'point');
  const labels = r.items.filter((x) => x.type === 'label');
  const lines = r.items.filter((x) => x.type === 'line');
  assert(lines.length + pts.length + labels.length === r.items.length, 'item types valid');
  assert(lines.length === 261 && pts.length === 4 && labels.length === 10, 'default 261 line + 4 point + 10 label');
  assert(r.meta.itemCount === r.items.length && approx(r.meta.area, 29.780373793, 1e-4), 'default meta area');
  assert(r.meta.maxImplicit < CAYLEY_IMPLICIT_TOL && r.meta.maxRuled < CAYLEY_RULED_TOL && r.meta.maxGrad < CAYLEY_GRAD_TOL, 'default meta invariants');
  const gens = r.items.filter((x) => x.id.startsWith('cayleyruledcubic3d_g') && /_g\d+$/.test(x.id));
  assert(gens.length === CAYLEY_U_LINES_DEFAULT, `uLines generator lines = ${CAYLEY_U_LINES_DEFAULT}`);
  for (const g of gens) {
    const u = (-CAYLEY_U_RANGE_DEFAULT + (2 * CAYLEY_U_RANGE_DEFAULT * Number(g.id.split('_g')[1])) / Math.max(1, CAYLEY_U_LINES_DEFAULT - 1));
    assert(approx(g.p.x1, g.p.x2, 1e-3), `generator x const: ${g.id}`);
    assert(approx(g.p.x1, CAYLEY_A_DEFAULT * u, 1e-3), `generator at a·u: ${g.id}`);
    assert(approx(g.p.z2 - g.p.z1, CAYLEY_C_DEFAULT * u * (2 * CAYLEY_V_RANGE_DEFAULT), 1e-3), `generator slope c·u: ${g.id}`);
  }
  for (const mode of CAYLEY_MODES) {
    const m = resolveCayley3D({ mode, c: 1.3 });
    assert(m.ok === true && m.items.length > 0, `mode ${mode} produces items`);
    assert(m.meta.mode === mode, `mode ${mode} echoed`);
  }
  const surf = resolveCayley3D({ mode: 'surface' });
  assert(!surf.items.some((x) => /_g\d+$/.test(x.id) || x.id.endsWith('_g0')), 'surface mode omits generator family');
  const flags = resolveCayley3D({ asSurface: false, asGenerators: false, asDirectrix: false, asAxis: false, asFrame: false, asPoints: false, asLabels: false, asReadouts: true });
  assert(flags.ok && flags.items.length === 7, `only readouts = 7 labels, got ${flags.items.length}`);
  const styled = resolveCayley3D({
    surfaceColor: '#111111', lineColor: '#222222', axisColor: '#333333', frameColor: '#444444',
    directrixColor: '#555555', pointColor: '#666666', labelColor: '#777777', symmetryColor: '#888888',
    accentColor: '#999999', opacity: 0.5, vertexSize: 0.2, labelLift: 0.3,
    colors: ['#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef'],
  });
  assert(styled.ok && styled.items.every((x) => x.opacity === 1 || x.opacity === 0.5), 'styles applied');
  assert(styled.items.some((x) => x.type === 'point' && x.p.s === 0.2), 'vertexSize applied');
  assert(styled.items.some((x) => x.type === 'label' && x.color === '#777777'), 'custom label color applied');
  const state = { objects: Array.from({ length: 30 }, (_, i) => ({ id: `cayleyruledcubic3d_g${i}` })) };
  const avoided = resolveCayley3D({}, state);
  assert(avoided.ok && new Set(avoided.items.map((x) => x.id)).size === avoided.items.length, 'id avoidance unique');
  assert(!state.objects.some((o) => avoided.items.some((x) => x.id === o.id)), 'existing ids untouched');
  for (const axis of CAYLEY_AXES) {
    const ax = resolveCayley3D({ axis, center: [1, 2, 3] });
    assert(ax.ok && ax.meta.axis === axis, `axis ${axis} accepted`);
  }
  // 换轴/平移保持图元数量与相对结构（仅整体刚体变换）
  const base = resolveCayley3D({});
  const shifted = resolveCayley3D({ center: [1, 2, 3] });
  assert(base.items.length === shifted.items.length, 'translation preserves item count');
  for (let k = 0; k < base.items.length; k++) {
    const i0 = base.items[k], i1 = shifted.items[k];
    const c0 = i0.type === 'line'
      ? [i0.p.x1, i0.p.y1, i0.p.z1, i0.p.x2, i0.p.y2, i0.p.z2]
      : [i0.pos[0], i0.pos[1], i0.pos[2]];
    const c1 = i1.type === 'line'
      ? [i1.p.x1, i1.p.y1, i1.p.z1, i1.p.x2, i1.p.y2, i1.p.z2]
      : [i1.pos[0], i1.pos[1], i1.pos[2]];
    const shift = i0.type === 'line' ? [1, 2, 3, 1, 2, 3] : [1, 2, 3];
    for (let d = 0; d < c0.length; d++) {
      assert(approx(c1[d] - c0[d], shift[d], 1e-3), `translation component ${d} of ${i0.id}`);
    }
  }
  const cmd = { a: 1.4, b: 0.8, c: 1.1, uRange: 1.2, vRange: 1.3, frameU: 0.3, frameV: 0.4 };
  const snapCmd = JSON.stringify(cmd);
  const st = { objects: [{ id: 'existing', type: 'point' }] };
  const snapSt = JSON.stringify(st);
  assert(resolveCayley3D(cmd, st).ok === true, 'readonly resolve ok');
  assert(JSON.stringify(cmd) === snapCmd && JSON.stringify(st) === snapSt, 'cmd/state unchanged');
}

section('G. executor integration');
{
  const created = [];
  const api = {
    add: (o) => { created.push(o); return true; },
    getState: () => ({ objects: created.slice() }),
  };
  const res = applyBoard3DCommands([{ op: 'cayleyruledcubic3d', uLines: 4, vLines: 3, uSteps: 8, asLabels: false, asReadouts: false }], api);
  assert(res.length === 1 && res[0].ok === true && res[0].op === 'cayleyruledcubic3d', 'executor ok');
  assert(res[0].count === created.length && created.length > 0, 'executor created count matches');
  assert(res[0].meta && res[0].meta.maxImplicit < CAYLEY_IMPLICIT_TOL && res[0].meta.maxGrad < CAYLEY_GRAD_TOL, 'executor meta intact');
  const failApi = { add: () => false, getState: () => ({ objects: [] }) };
  const resFail = applyBoard3DCommands([{ op: 'cayleyruledcubic3d', c: 1.3 }], failApi);
  assert(resFail.length === 1 && resFail[0].ok === false, 'executor handles api failure');
  const resBad = applyBoard3DCommands([{ op: 'cayleyruledcubic3d', c: 99 }], api);
  assert(resBad.length === 1 && resBad[0].ok === false && typeof resBad[0].error === 'string', 'executor atomic reject');
  const before = created.length;
  const dup = applyBoard3DCommands([
    { op: 'cayleyruledcubic3d', id: 'dup_cayley', mode: 'surface', vLines: 3, uSteps: 8 },
    { op: 'cayleyruledcubic3d', id: 'dup_cayley', mode: 'surface', vLines: 3, uSteps: 8 },
  ], api);
  assert(created.length > before && dup.length === 2 && dup.every((x) => x.ok), 'executor runs duplicate-id commands');
  const firstIds = new Set(dup[0].created.map((x) => x.id));
  assert(dup[1].created.every((x) => !firstIds.has(x.id)), 'executor avoids ids from latest state');
}

section('H. protocol intent isolation and collaboration rules (static)');
{
  assert(CAYLEY_INTENT_RE.test('cayleyruledcubic3d'), 'intent regex op');
  assert(CAYLEY_INTENT_RE.test('Cayley ruled cubic'), 'intent regex en');
  assert(BOARD3D_CAYLEY_PROMPT.includes('cayleyruledcubic3d') && BOARD3D_CAYLEY_PROMPT_OPS[0] === 'cayleyruledcubic3d', 'prompt & ops');
  for (const msg of ['画一个 Cayley 三次直纹面', '凯莱三次直纹面', 'Cayley ruled cubic surface', 'cayleyruledcubic3d']) {
    assert(isCayley3DIntent(msg), `intent true: ${msg}`);
    assert(resolveBoardMode({ detect3d: true }, msg) === '3d', `resolveBoardMode 3d: ${msg}`);
  }
  for (const msg of [
    '画一个 Plücker 锥面', '直纹三次曲面', '普吕克锥面', '惠特尼伞', '双曲抛物面',
    'Cayley 节点三次曲面', '2D 三次函数曲线', '正螺旋面 helicoid3d', 'Dupin 圆纹曲面',
    '环面', '圆锥', '平面几何',
  ]) {
    assert(!isCayley3DIntent(msg), `intent isolated: ${msg}`);
  }
  assert(resolveBoardMode({ mode: '2d' }, '画一个 Cayley 三次直纹面') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '画一个 Cayley 三次直纹面') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_PLUCKERCONOID_PROMPT && BOARD3D_HELICOID_PROMPT && isPluckerConoid3DIntent('Plücker 锥面'), 'history prompts intact');
}
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_CAYLEY_PROMPT') > np.lastIndexOf('BOARD3D_PLUCKERCONOID_PROMPT'), 'new section appended after D130');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isPluckerConoid3DIntent'), '2D main prompt and D130 intact');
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
  assert(n.some((l) => l.includes('isCayley3DIntent') && l.includes('BOARD3D_CAYLEY_PROMPT')), 'backend guards cayleyruledcubic3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'cayleyruledcubic3d'"), 'command palette registers cayleyruledcubic3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'pluckerconoid3d'") && n.join('\n').includes("n:'dupincyclide3d'"), 'D130/D129 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 131 ops')), 'registry comment updated to 131 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'cayleyruledcubic3d'"), 'AI readout column registers cayleyruledcubic3d');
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
