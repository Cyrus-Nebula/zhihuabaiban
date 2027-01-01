/**
 * Wallis's conical edge (wallisconicaledge3d · D132) headless regression.
 * Run: node tests/board3d_wallis.mjs
 */
import {
  BOARD3D_WALLIS_PROMPT, BOARD3D_WALLIS_PROMPT_OPS,
  WALLIS_INTENT_RE, isWallis3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_CAYLEY_PROMPT, isCayley3DIntent,
  BOARD3D_PLUCKERCONOID_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_WALLIS_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  WALLIS_A_DEFAULT, WALLIS_A_MIN, WALLIS_A_MAX,
  WALLIS_B_DEFAULT, WALLIS_B_MIN, WALLIS_B_MAX, WALLIS_AB_GAP_MIN,
  WALLIS_C_DEFAULT, WALLIS_C_MIN, WALLIS_C_MAX,
  WALLIS_V_RANGE_DEFAULT, WALLIS_V_RANGE_MIN, WALLIS_V_RANGE_MAX,
  WALLIS_DIRECTRIX_RADIUS_DEFAULT, WALLIS_DIRECTRIX_RADIUS_MIN, WALLIS_DIRECTRIX_RADIUS_MAX,
  WALLIS_U_LINES_DEFAULT, WALLIS_U_LINES_MIN, WALLIS_U_LINES_MAX,
  WALLIS_V_LINES_DEFAULT, WALLIS_V_LINES_MIN, WALLIS_V_LINES_MAX,
  WALLIS_U_STEPS_DEFAULT, WALLIS_U_STEPS_MIN, WALLIS_U_STEPS_MAX,
  WALLIS_FRAME_U_DEFAULT, WALLIS_FRAME_V_DEFAULT,
  WALLIS_FRAME_SCALE_DEFAULT, WALLIS_FRAME_SCALE_MIN, WALLIS_FRAME_SCALE_MAX,
  WALLIS_QUAD_LO, WALLIS_QUAD_HI, WALLIS_DIFF_H,
  WALLIS_DERIV_TOL, WALLIS_CURV_TOL, WALLIS_RULED_TOL,
  WALLIS_IMPLICIT_TOL, WALLIS_GRAD_TOL, WALLIS_TORSAL_TOL, WALLIS_AREA_TOL,
  WALLIS_MODE_DEFAULT, WALLIS_MODES, WALLIS_AXES, WALLIS_COLORS,
  WALLIS_VERTEX_SIZE_DEFAULT, WALLIS_VERTEX_SIZE_MIN, WALLIS_VERTEX_SIZE_MAX,
  WALLIS_LABEL_LIFT_DEFAULT,
  wallisD2, wallisD, wallisHeight, wallisHeightDeriv, wallisHeightSecond,
  wallisPoint, wallisPartialU, wallisPartialV, wallisPartialUU, wallisPartialUV, wallisPartialVV,
  wallisPartialUFD, wallisPartialVFD, wallisSecondFD,
  wallisAxisPoint, wallisGeneratorDir, wallisDirectrix, wallisRuledResidual,
  wallisImplicitResidual, wallisImplicitGradient, wallisNormalRaw, wallisGradNormalResidual,
  wallisFirstForm, wallisSecondForm, wallisCurvature, wallisCurvatureFD,
  wallisAreaElement, wallisAreaInnerExact, wallisAreaQuadrature, wallisAreaRichardson,
  wallisAreaAnalyticInner, wallisTorsalParams, wallisTorsalResidual,
  wallisHorizontalSection, wallisSymmetryResidual, wallisGeometry, resolveWallis3D,
} from '../js/board3d-wallis.js';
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
  [1.4, 0.9, 1, 1.6, 1.2],
  [2, 0.5, 0.6, 2.5, 0.7],
  [0.8, 0.65, 1.8, 0.9, 2.2],
  [3, 1.2, 0.4, 3.5, 1.5],
  [0.55, 0.45, 0.3, 0.6, 0.4],
  [4, 0.9, 2.5, 1.2, 3.5],
];

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 143 && BOARD3D_ALL_CMDS[131] === 'wallisconicaledge3d', 'registry 132, last = wallisconicaledge3d');
assert(BOARD3D_ALL_CMDS[130] === 'cayleyruledcubic3d' && BOARD3D_ALL_CMDS[129] === 'pluckerconoid3d' && BOARD3D_ALL_CMDS[128] === 'dupincyclide3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_WALLIS_OPS.length === 1 && BOARD3D_WALLIS_OPS[0] === 'wallisconicaledge3d', 'ops standalone');
assert(WALLIS_A_DEFAULT === 1.4 && WALLIS_A_MIN === 0.5 && WALLIS_A_MAX === 4, 'a domain');
assert(WALLIS_B_DEFAULT === 0.9 && WALLIS_B_MIN === 0.1 && WALLIS_B_MAX === 3 && WALLIS_AB_GAP_MIN === 0.05, 'b domain & a−b gap');
assert(WALLIS_C_DEFAULT === 1 && WALLIS_C_MIN === 0.2 && WALLIS_C_MAX === 3, 'c domain');
assert(WALLIS_V_RANGE_DEFAULT === 1.6 && WALLIS_V_RANGE_MIN === 0.5 && WALLIS_V_RANGE_MAX === 4, 'vRange domain');
assert(WALLIS_DIRECTRIX_RADIUS_DEFAULT === 1.2 && WALLIS_DIRECTRIX_RADIUS_MIN === 0.1 && WALLIS_DIRECTRIX_RADIUS_MAX === 4, 'directrixRadius domain');
assert(WALLIS_U_LINES_DEFAULT === 14 && WALLIS_U_LINES_MIN === 3 && WALLIS_U_LINES_MAX === 48, 'uLines domain');
assert(WALLIS_V_LINES_DEFAULT === 7 && WALLIS_V_LINES_MIN === 3 && WALLIS_V_LINES_MAX === 24, 'vLines domain');
assert(WALLIS_U_STEPS_DEFAULT === 48 && WALLIS_U_STEPS_MIN === 8 && WALLIS_U_STEPS_MAX === 128, 'uSteps domain');
assert(WALLIS_FRAME_U_DEFAULT === 0.7 && WALLIS_FRAME_V_DEFAULT === 0.8, 'frame defaults');
assert(WALLIS_FRAME_SCALE_DEFAULT === 0.35 && WALLIS_FRAME_SCALE_MIN === 0.1 && WALLIS_FRAME_SCALE_MAX === 2, 'frameScale domain');
assert(WALLIS_QUAD_LO === 128 && WALLIS_QUAD_HI === 256, 'quadrature grid');
assert(WALLIS_DIFF_H === 1e-4 && WALLIS_DERIV_TOL === 3e-4 && WALLIS_CURV_TOL === 2e-2, 'difference tolerances');
assert(WALLIS_RULED_TOL === 1e-10 && WALLIS_IMPLICIT_TOL === 1e-8 && WALLIS_GRAD_TOL === 1e-8 && WALLIS_TORSAL_TOL === 1e-10 && WALLIS_AREA_TOL === 1e-4, 'invariant tolerances');
assert(WALLIS_MODE_DEFAULT === 'both' && WALLIS_MODES.join(',') === 'both,surface,generators,features', 'mode domain');
assert(WALLIS_AXES.join(',') === 'x,y,z' && WALLIS_COLORS.length === 9, 'axes and palette');
assert(WALLIS_VERTEX_SIZE_DEFAULT === 0.09 && WALLIS_VERTEX_SIZE_MIN === 0.01 && WALLIS_VERTEX_SIZE_MAX === 1 && WALLIS_LABEL_LIFT_DEFAULT === 0.15, 'visual defaults');

section('B. parametrization, analytic derivatives, FD and ruled structure');
for (const [a, b, c, V, R] of CASES) {
  for (let i = 0; i < 5; i++) {
    const u = (2 * Math.PI * (i + 0.17)) / 5;
    for (let j = 0; j < 5; j++) {
      const v = -V + (2 * V * (j + 0.31)) / 5;
      const D = wallisD(a, b, u);
      const p = wallisPoint(a, b, c, u, v);
      assert(wallisD2(a, b, u) > 0 && approx(D, Math.sqrt(a * a - b * b * Math.cos(u) ** 2), 1e-12), 'D = √(a²−b²cos²u) > 0');
      assert(approx(p[0], v * Math.cos(u), 1e-12) && approx(p[1], v * Math.sin(u), 1e-12), 'x,y = v(cos u, sin u)');
      assert(approx(p[2], c * D, 1e-12) && approx(wallisHeight(a, b, c, u), c * D, 1e-12), 'z = ρ(u) = c·D');
      const pu = wallisPartialU(a, b, c, u, v);
      const pv = wallisPartialV(a, b, c, u, v);
      const puFD = wallisPartialUFD(a, b, c, u, v, WALLIS_DIFF_H);
      const pvFD = wallisPartialVFD(a, b, c, u, v, WALLIS_DIFF_H);
      assert(norm3(sub3(pu, puFD)) < WALLIS_DERIV_TOL, `P_u FD (${a},${b},${c},${u.toFixed(2)},${v.toFixed(2)})`);
      assert(norm3(sub3(pv, pvFD)) < WALLIS_DERIV_TOL, `P_v FD (${a},${b},${c},${u.toFixed(2)},${v.toFixed(2)})`);
      assert(norm3(wallisPartialVV(a, b, c, u, v)) === 0, 'P_vv ≡ 0');
      const { puu, puv, pvv } = wallisSecondFD(a, b, c, u, v, WALLIS_DIFF_H);
      assert(norm3(sub3(wallisPartialUU(a, b, c, u, v), puu)) < 3e-3, 'P_uu FD');
      assert(norm3(sub3(wallisPartialUV(a, b, c, u, v), puv)) < 3e-3, 'P_uv FD');
      assert(norm3(pvv) < 3e-3, 'P_vv FD ≈ 0');
      const rp = wallisHeightDeriv(a, b, c, u);
      const rpp = wallisHeightSecond(a, b, c, u);
      assert(approx(rp, (c * b * b * Math.sin(u) * Math.cos(u)) / D, 1e-12), 'ρ′ closed form');
      assert(approx(rpp, (c * b * b * (a * a * Math.cos(2 * u) - b * b * Math.cos(u) ** 4)) / (D ** 3), 1e-12), 'ρ″ closed form');
      assert(approx(rp, (wallisHeight(a, b, c, u + WALLIS_DIFF_H) - wallisHeight(a, b, c, u - WALLIS_DIFF_H)) / (2 * WALLIS_DIFF_H), 1e-5), 'ρ′ FD');
      assert(approx(rpp, (wallisHeight(a, b, c, u + WALLIS_DIFF_H) - 2 * wallisHeight(a, b, c, u) + wallisHeight(a, b, c, u - WALLIS_DIFF_H)) / (WALLIS_DIFF_H ** 2), 3e-3), 'ρ″ FD');
      const A = wallisAxisPoint(a, b, c, u);
      const d = wallisGeneratorDir(u);
      const B = wallisDirectrix(a, b, c, R, u);
      assert(A[0] === 0 && A[1] === 0 && approx(A[2], c * D, 1e-12), 'axis anchor A(u)');
      assert(approx(d[0], Math.cos(u), 1e-12) && approx(d[1], Math.sin(u), 1e-12) && d[2] === 0, 'horizontal generator dir δ(u)');
      assert(approx(B[0], R * Math.cos(u), 1e-12) && approx(B[1], R * Math.sin(u), 1e-12) && approx(B[2], c * D, 1e-12), 'directrix B(u)');
      assert(wallisRuledResidual(a, b, c, R, u, v) < WALLIS_RULED_TOL, 'ruled residual');
      // 直母线中任意两点连线仍在直母线上（严格线性）
      const pA = wallisPoint(a, b, c, u, -V);
      const pB = wallisPoint(a, b, c, u, V);
      const lam = (v + V) / (2 * V);
      assert(norm3(sub3(p, add3(pA, mul3(sub3(pB, pA), lam)))) < WALLIS_RULED_TOL, 'generator affine linearity');
      assert(wallisSymmetryResidual(a, b, c, u, v) < WALLIS_IMPLICIT_TOL, 'mirror + half-turn + reflection symmetry');
    }
  }
}

section('C. quartic implicit, gradient-normal identity, fundamental forms and curvature');
for (const [a, b, c, V, R] of CASES) {
  for (let i = 0; i < 5; i++) {
    const u = (2 * Math.PI * (i + 0.11)) / 5;
    for (let j = 0; j < 5; j++) {
      const v = -V + (2 * V * (j + 0.43)) / 5;
      const p = wallisPoint(a, b, c, u, v);
      assert(wallisImplicitResidual(a, b, c, p) < WALLIS_IMPLICIT_TOL, 'quartic implicit residual');
      const g = wallisImplicitGradient(a, b, c, p);
      const nRaw = wallisNormalRaw(a, b, c, u, v);
      const target = mul3(nRaw, -2 * v * wallisHeight(a, b, c, u));
      assert(norm3(sub3(g, target)) < 1e-8, '∇F = −2vρ·N₀');
      assert(wallisGradNormalResidual(a, b, c, u, v) < WALLIS_GRAD_TOL, 'gradient-normal residual');
      const pu = wallisPartialU(a, b, c, u, v);
      const pv = wallisPartialV(a, b, c, u, v);
      assert(norm3(sub3(cross3(pu, pv), nRaw)) < 1e-10, 'N₀ = P_u × P_v');
      const I = wallisFirstForm(a, b, c, u, v);
      assert(approx(I.E, dot3(pu, pu), 1e-12), 'E');
      assert(I.F === 0 && approx(dot3(pu, pv), 0, 1e-12), 'F ≡ 0 orthogonal net');
      assert(I.G === 1 && approx(dot3(pv, pv), 1, 1e-12), 'G = 1');
      assert(approx(I.W2, dot3(nRaw, nRaw), 1e-10), 'EG−F² = |N₀|²');
      const N = mul3(nRaw, 1 / norm3(nRaw));
      const II = wallisSecondForm(a, b, c, u, v);
      assert(approx(II.e, dot3(N, wallisPartialUU(a, b, c, u, v)), 1e-12), 'e');
      assert(approx(II.f, dot3(N, wallisPartialUV(a, b, c, u, v)), 1e-12), 'f');
      assert(II.g === 0 && approx(dot3(N, wallisPartialVV(a, b, c, u, v)), 0, 1e-12), 'g ≡ 0');
      const ca = wallisCurvature(a, b, c, u, v);
      const fd = wallisCurvatureFD(a, b, c, u, v, WALLIS_DIFF_H);
      assert(ca.K <= 0 && ca.K <= 1e-12, 'K ≤ 0');
      assert(Math.abs(ca.K - fd.K) / Math.max(1e-6, Math.abs(ca.K)) < WALLIS_CURV_TOL, 'K analytic vs FD');
      assert(Math.abs(ca.H - fd.H) / Math.max(1e-6, Math.abs(ca.H)) < WALLIS_CURV_TOL, 'H analytic vs FD');
      assert(approx(ca.K, -((wallisHeightDeriv(a, b, c, u)) ** 2) / (I.W2 ** 2), 1e-12), 'K closed form');
      assert(approx(wallisAreaElement(a, b, c, u, v), Math.sqrt(I.W2), 1e-12), 'area element = |N₀|');
      // 水平截面 z₀=ρ(u) 的 cos²u 归属
      const sec = wallisHorizontalSection(a, b, c, p[2]);
      assert(sec !== null && approx(sec, Math.cos(u) ** 2, 1e-10), 'horizontal section cos²u');
    }
  }
  assert(wallisHorizontalSection(a, b, c, c * (a + 1)) === null, 'horizontal section out of range returns null');
}

section('D. torsal generators, H=0 axis segment, two-level area quadrature and analytic inner primitive');
for (const [a, b, c, V, R] of CASES) {
  const torsal = wallisTorsalParams();
  assert(torsal.length === 4, 'four torsal generators');
  for (const u of torsal) {
    assert(wallisTorsalResidual(a, b, c, u) < WALLIS_TORSAL_TOL, 'torsal ρ′=0');
    for (const v of [-V, -0.3 * V, 0.4 * V, V]) {
      assert(Math.abs(wallisCurvature(a, b, c, u, v).K) < 1e-12, 'torsal K=0');
    }
  }
  for (const u of [0.4, 1.1, 2.3, 4.8]) {
    assert(Math.abs(wallisCurvature(a, b, c, u, 0).H) < 1e-12, 'H=0 on z-axis segment');
  }
  // 4 个参数奇点 (u=kπ/2, v=0) 的解析曲率有定义（取 0）
  for (const u of torsal) {
    const cu = wallisCurvature(a, b, c, u, 0);
    assert(Number.isFinite(cu.K) && Number.isFinite(cu.H) && cu.K === 0 && cu.H === 0, 'singular parameter point handled');
  }
  const q = wallisAreaRichardson(a, b, c, V, WALLIS_QUAD_LO, WALLIS_QUAD_HI);
  const exact = wallisAreaAnalyticInner(a, b, c, V, 4000);
  assert(q.hi > q.lo, 'midpoint quadrature refines upward');
  assert(Math.abs(q.richardson - exact) / exact < WALLIS_AREA_TOL, `Richardson vs analytic inner (${a},${b},${c})`);
  assert(Math.abs(q.hi - exact) / exact < 5e-3, 'hi grid vs analytic inner');
  for (const u of [0.2, 0.8, 1.9, 3.3, 5.1]) {
    let mid = 0;
    const nv = 400;
    const dv = (2 * V) / nv;
    for (let j = 0; j < nv; j++) mid += wallisAreaElement(a, b, c, u, -V + (j + 0.5) * dv);
    assert(Math.abs(mid * dv - wallisAreaInnerExact(a, b, c, u, V)) / Math.max(1e-6, mid * dv) < 1e-5, 'inner primitive');
  }
}
assert(approx(wallisAreaAnalyticInner(1.4, 0.9, 1, 1.6, 4000), 17.088498384, 1e-5), 'default area reference 17.0884984');
assert(approx(wallisAreaAnalyticInner(1.01, 1, 1, 1, 4000), 10.047279327, 1e-5), 'a→b+ limit area reference 10.0472793');

section('E. pure geometry solve and dirty-input atomic rejection');
for (const cfg of CASES.map(([a, b, c, vRange, directrixRadius]) => ({ a, b, c, vRange, directrixRadius }))) {
  const g = wallisGeometry(cfg);
  assert(g.ok === true, `geometry ok ${JSON.stringify(cfg)}`);
  assert(g.maxImplicit < WALLIS_IMPLICIT_TOL && g.maxGrad < WALLIS_GRAD_TOL && g.maxRuled < WALLIS_RULED_TOL, 'geometry invariants');
  assert(g.maxCurvErr < WALLIS_CURV_TOL && g.maxDerivErr < WALLIS_DERIV_TOL && g.areaDiff < WALLIS_AREA_TOL, 'geometry FD & area');
  assert(approx(g.zMin, cfg.c * Math.sqrt(cfg.a * cfg.a - cfg.b * cfg.b), 1e-12) && approx(g.zMax, cfg.c * cfg.a, 1e-12), 'z-axis segment bounds');
}
const DIRTY_GEO = [
  null, undefined, [], 'wallisconicaledge3d', 42,
  { a: 0.49 }, { a: 4.01 }, { a: 'x' }, { a: NaN }, { a: Infinity },
  { b: 0.09 }, { b: 3.01 }, { b: null }, { b: {} }, { a: 1, b: 0.96 }, { a: 0.5, b: 0.5 },
  { c: 0.19 }, { c: 3.01 }, { c: -1 }, { c: false },
  { vRange: 0.49 }, { vRange: 4.01 }, { vRange: 'x' },
  { directrixRadius: 0.09 }, { directrixRadius: 4.01 }, { directrixRadius: [] },
  { uLines: 2 }, { uLines: 49 }, { uLines: 12.5 }, { uLines: 'x' },
  { vLines: 2 }, { vLines: 25 }, { vLines: 9.2 },
  { uSteps: 7 }, { uSteps: 129 }, { uSteps: 24.1 },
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
  const g = wallisGeometry(cmd);
  const r = resolveWallis3D(cmd, { objects: [] });
  assert(g.ok === false && typeof g.error === 'string', `geometry rejects ${JSON.stringify(cmd)}`);
  assert(r.ok === false && typeof r.error === 'string' && !r.items, `resolve rejects ${JSON.stringify(cmd)}`);
}
for (const cmd of DIRTY_CMD) {
  const r = resolveWallis3D(cmd, { objects: [] });
  assert(r.ok === false && typeof r.error === 'string' && !r.items, `resolve rejects ${JSON.stringify(cmd)}`);
}

section('F. default items, modes, flags, styles and id avoidance');
{
  const r = resolveWallis3D({});
  assert(r.ok === true && r.items.length === 424, `default 424 items, got ${r.ok ? r.items.length : r.error}`);
  const pts = r.items.filter((x) => x.type === 'point');
  const labels = r.items.filter((x) => x.type === 'label');
  const lines = r.items.filter((x) => x.type === 'line');
  assert(lines.length + pts.length + labels.length === r.items.length, 'item types valid');
  assert(lines.length === 410 && pts.length === 4 && labels.length === 10, 'default 410 line + 4 point + 10 label');
  assert(r.meta.itemCount === r.items.length && approx(r.meta.area, 17.088498384, 1e-4), 'default meta area');
  assert(r.meta.maxImplicit < WALLIS_IMPLICIT_TOL && r.meta.maxRuled < WALLIS_RULED_TOL && r.meta.maxGrad < WALLIS_GRAD_TOL && r.meta.maxTorsal < WALLIS_TORSAL_TOL, 'default meta invariants');
  const gens = r.items.filter((x) => x.id.startsWith('wallisconicaledge3d_g') && /_g\d+$/.test(x.id));
  assert(gens.length === WALLIS_U_LINES_DEFAULT, `uLines generator lines = ${WALLIS_U_LINES_DEFAULT}`);
  for (const g of gens) {
    const u = (2 * Math.PI * Number(g.id.split('_g')[1])) / WALLIS_U_LINES_DEFAULT;
    assert(approx(g.p.z1, g.p.z2, 1e-3), `horizontal generator z const: ${g.id}`);
    assert(approx(g.p.x1, -WALLIS_V_RANGE_DEFAULT * Math.cos(u), 1e-3) && approx(g.p.y1, -WALLIS_V_RANGE_DEFAULT * Math.sin(u), 1e-3), `generator start: ${g.id}`);
    assert(approx(Math.hypot(g.p.x2 - g.p.x1, g.p.y2 - g.p.y1), 2 * WALLIS_V_RANGE_DEFAULT, 1e-3), `generator length 2V: ${g.id}`);
  }
  for (const mode of WALLIS_MODES) {
    const m = resolveWallis3D({ mode, c: 1.3 });
    assert(m.ok === true && m.items.length > 0, `mode ${mode} produces items`);
    assert(m.meta.mode === mode, `mode ${mode} echoed`);
  }
  const surf = resolveWallis3D({ mode: 'surface' });
  assert(!surf.items.some((x) => /_g\d+$/.test(x.id) || x.id.endsWith('_ga')), 'surface mode omits generator family');
  const flags = resolveWallis3D({ asSurface: false, asGenerators: false, asDirectrix: false, asAxis: false, asFrame: false, asPoints: false, asLabels: false, asReadouts: true });
  assert(flags.ok && flags.items.length === 7, `only readouts = 7 labels, got ${flags.items.length}`);
  const styled = resolveWallis3D({
    surfaceColor: '#111111', lineColor: '#222222', axisColor: '#333333', frameColor: '#444444',
    directrixColor: '#555555', pointColor: '#666666', labelColor: '#777777', symmetryColor: '#888888',
    accentColor: '#999999', opacity: 0.5, vertexSize: 0.2, labelLift: 0.3,
    colors: ['#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef', '#abcdef'],
  });
  assert(styled.ok && styled.items.every((x) => x.opacity === 1 || x.opacity === 0.5), 'styles applied');
  assert(styled.items.some((x) => x.type === 'point' && x.p.s === 0.2), 'vertexSize applied');
  assert(styled.items.some((x) => x.type === 'label' && x.color === '#777777'), 'custom label color applied');
  const state = { objects: Array.from({ length: 30 }, (_, i) => ({ id: `wallisconicaledge3d_g${i}` })) };
  const avoided = resolveWallis3D({}, state);
  assert(avoided.ok && new Set(avoided.items.map((x) => x.id)).size === avoided.items.length, 'id avoidance unique');
  assert(!state.objects.some((o) => avoided.items.some((x) => x.id === o.id)), 'existing ids untouched');
  for (const axis of WALLIS_AXES) {
    const ax = resolveWallis3D({ axis, center: [1, 2, 3] });
    assert(ax.ok && ax.meta.axis === axis, `axis ${axis} accepted`);
  }
  // 换轴/平移保持图元数量与相对结构（仅整体刚体变换）
  const base = resolveWallis3D({});
  const shifted = resolveWallis3D({ center: [1, 2, 3] });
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
  const cmd = { a: 2.1, b: 0.7, c: 1.2, vRange: 1.3, directrixRadius: 0.9, frameU: 0.3, frameV: 0.4 };
  const snapCmd = JSON.stringify(cmd);
  const st = { objects: [{ id: 'existing', type: 'point' }] };
  const snapSt = JSON.stringify(st);
  assert(resolveWallis3D(cmd, st).ok === true, 'readonly resolve ok');
  assert(JSON.stringify(cmd) === snapCmd && JSON.stringify(st) === snapSt, 'cmd/state unchanged');
}

section('G. executor integration');
{
  const created = [];
  const api = {
    add: (o) => { created.push(o); return true; },
    getState: () => ({ objects: created.slice() }),
  };
  const res = applyBoard3DCommands([{ op: 'wallisconicaledge3d', uLines: 4, vLines: 3, uSteps: 8, asLabels: false, asReadouts: false }], api);
  assert(res.length === 1 && res[0].ok === true && res[0].op === 'wallisconicaledge3d', 'executor ok');
  assert(res[0].count === created.length && created.length > 0, 'executor created count matches');
  assert(res[0].meta && res[0].meta.maxImplicit < WALLIS_IMPLICIT_TOL && res[0].meta.maxGrad < WALLIS_GRAD_TOL, 'executor meta intact');
  const failApi = { add: () => false, getState: () => ({ objects: [] }) };
  const resFail = applyBoard3DCommands([{ op: 'wallisconicaledge3d', c: 1.3 }], failApi);
  assert(resFail.length === 1 && resFail[0].ok === false, 'executor handles api failure');
  const resBad = applyBoard3DCommands([{ op: 'wallisconicaledge3d', a: 1, b: 0.99 }], api);
  assert(resBad.length === 1 && resBad[0].ok === false && typeof resBad[0].error === 'string', 'executor atomic reject');
  const before = created.length;
  const dup = applyBoard3DCommands([
    { op: 'wallisconicaledge3d', id: 'dup_wallis', mode: 'surface', vLines: 3, uSteps: 8 },
    { op: 'wallisconicaledge3d', id: 'dup_wallis', mode: 'surface', vLines: 3, uSteps: 8 },
  ], api);
  assert(created.length > before && dup.length === 2 && dup.every((x) => x.ok), 'executor runs duplicate-id commands');
  const firstIds = new Set(dup[0].created.map((x) => x.id));
  assert(dup[1].created.every((x) => !firstIds.has(x.id)), 'executor avoids ids from latest state');
}

section('H. protocol intent isolation and collaboration rules (static)');
{
  assert(WALLIS_INTENT_RE.test('wallisconicaledge3d'), 'intent regex op');
  assert(WALLIS_INTENT_RE.test("Wallis's conical edge"), 'intent regex en');
  assert(BOARD3D_WALLIS_PROMPT.includes('wallisconicaledge3d') && BOARD3D_WALLIS_PROMPT_OPS[0] === 'wallisconicaledge3d', 'prompt & ops');
  for (const msg of ['画一个 Wallis 锥刃', '沃利斯锥刃', "Wallis's conical edge", 'wallisconicaledge3d', '锥刃曲面']) {
    assert(isWallis3DIntent(msg), `intent true: ${msg}`);
    assert(resolveBoardMode({ detect3d: true }, msg) === '3d', `resolveBoardMode 3d: ${msg}`);
  }
  for (const msg of [
    '画一个 Plücker 锥面', '普吕克锥面', '直纹三次曲面', 'Cayley 三次直纹面', '凯莱三次直纹面',
    'Dupin 圆纹曲面', '环面', '圆锥', '正螺旋面 helicoid3d', '双曲抛物面',
    '2D 圆锥曲线', '平面几何',
  ]) {
    assert(!isWallis3DIntent(msg), `intent isolated: ${msg}`);
  }
  assert(resolveBoardMode({ mode: '2d' }, '画一个 Wallis 锥刃') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '画一个 Wallis 锥刃') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_PLUCKERCONOID_PROMPT && BOARD3D_CAYLEY_PROMPT && isCayley3DIntent('Cayley 三次直纹面'), 'history prompts intact');
}
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_WALLIS_PROMPT') > np.lastIndexOf('BOARD3D_CAYLEY_PROMPT'), 'new section appended after D131');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isCayley3DIntent'), '2D main prompt and D131 intact');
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
  assert(n.some((l) => l.includes('isWallis3DIntent') && l.includes('BOARD3D_WALLIS_PROMPT')), 'backend guards wallisconicaledge3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'wallisconicaledge3d'"), 'command palette registers wallisconicaledge3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'cayleyruledcubic3d'") && n.join('\n').includes("n:'pluckerconoid3d'"), 'D131/D130 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 143 ops')), 'registry comment updated to 132 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'wallisconicaledge3d'"), 'AI readout column registers wallisconicaledge3d');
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
