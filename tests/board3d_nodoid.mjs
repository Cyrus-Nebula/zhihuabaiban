/**
 * Delaunay nodoid (nodoid3d · D127) headless regression.
 * Run: node tests/board3d_nodoid.mjs
 */
import {
  BOARD3D_NODOID_PROMPT, BOARD3D_NODOID_PROMPT_OPS,
  NODOID_INTENT_RE, isNodoid3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_UNDULOID_PROMPT, isUnduloid3DIntent,
  BOARD3D_CATENOID_PROMPT, isCatenoid3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_NODOID_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  NODOID_A_DEFAULT, NODOID_A_MIN, NODOID_A_MAX,
  NODOID_E_DEFAULT, NODOID_E_MIN, NODOID_E_MAX,
  NODOID_WAVES_DEFAULT, NODOID_WAVES_MIN, NODOID_WAVES_MAX,
  NODOID_MERIDIANS_DEFAULT, NODOID_MERIDIANS_MIN, NODOID_MERIDIANS_MAX,
  NODOID_RINGS_DEFAULT, NODOID_RINGS_MIN, NODOID_RINGS_MAX,
  NODOID_PSI_STEPS_DEFAULT, NODOID_PSI_STEPS_MIN, NODOID_PSI_STEPS_MAX,
  NODOID_RING_STEPS_DEFAULT, NODOID_RING_STEPS_MIN, NODOID_RING_STEPS_MAX,
  NODOID_FRAME_PSI_DEFAULT, NODOID_FRAME_SCALE_DEFAULT,
  NODOID_FRAME_SCALE_MIN, NODOID_FRAME_SCALE_MAX,
  NODOID_QUAD_LO, NODOID_QUAD_HI, NODOID_PERIOD_QUAD, NODOID_DIFF_H, NODOID_CHECK_PSI,
  NODOID_FIRST_INT_TOL, NODOID_H_TOL, NODOID_E_TOL, NODOID_CURV_TOL, NODOID_DERIV_TOL,
  NODOID_PERIOD_TOL, NODOID_AREA_TOL, NODOID_SELF_INT_TOL,
  NODOID_MODE_DEFAULT, NODOID_MODES, NODOID_AXES, NODOID_COLORS,
  NODOID_VERTEX_SIZE_DEFAULT, NODOID_VERTEX_SIZE_MIN, NODOID_VERTEX_SIZE_MAX,
  NODOID_LABEL_LIFT_DEFAULT,
  nodoidB, nodoidD, nodoidRhoMin, nodoidRhoMax,
  nodoidRho, nodoidRhoDeriv, nodoidRhoSecond,
  nodoidZDeriv, nodoidZSecond, nodoidFrame2D, nodoidCurvatureFD,
  nodoidFirstIntegral, nodoidSimpson, nodoidRichardson, nodoidZDerivIntegral,
  nodoidPeriod, nodoidInflectionPsi, nodoidSelfIntersection,
  nodoidSurfaceArea, nodoidVolume, nodoidProfile, nodoidSurfacePoint,
  nodoidGeometry, resolveNodoid3D,
} from '../js/board3d-nodoid.js';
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
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 132 && BOARD3D_ALL_CMDS[126] === 'nodoid3d', 'registry 127, last = nodoid3d');
assert(BOARD3D_ALL_CMDS[125] === 'unduloid3d' && BOARD3D_ALL_CMDS[124] === 'whitneyumbrella3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_NODOID_OPS.length === 1 && BOARD3D_NODOID_OPS[0] === 'nodoid3d', 'ops standalone');
assert(NODOID_A_DEFAULT === 1 && NODOID_A_MIN === 0.2 && NODOID_A_MAX === 5, 'a domain');
assert(NODOID_E_DEFAULT === 0.6 && NODOID_E_MIN === 0.05 && NODOID_E_MAX === 0.95, 'e domain');
assert(NODOID_WAVES_DEFAULT === 1 && NODOID_WAVES_MIN === 1 && NODOID_WAVES_MAX === 3, 'waves domain');
assert(NODOID_MERIDIANS_DEFAULT === 8 && NODOID_MERIDIANS_MIN === 3 && NODOID_MERIDIANS_MAX === 24, 'meridians domain');
assert(NODOID_RINGS_DEFAULT === 9 && NODOID_RINGS_MIN === 3 && NODOID_RINGS_MAX === 30, 'rings domain');
assert(NODOID_PSI_STEPS_DEFAULT === 24 && NODOID_PSI_STEPS_MIN === 8 && NODOID_PSI_STEPS_MAX === 72, 'psiSteps domain');
assert(NODOID_RING_STEPS_DEFAULT === 24 && NODOID_RING_STEPS_MIN === 8 && NODOID_RING_STEPS_MAX === 72, 'ringSteps domain');
assert(NODOID_FRAME_PSI_DEFAULT === 0.9 && NODOID_FRAME_SCALE_DEFAULT === 0.4, 'frame defaults');
assert(NODOID_FRAME_SCALE_MIN === 0.1 && NODOID_FRAME_SCALE_MAX === 2, 'frameScale domain');
assert(NODOID_QUAD_LO === 128 && NODOID_QUAD_HI === 256 && NODOID_PERIOD_QUAD === 512 && NODOID_DIFF_H === 1e-5, 'quadrature and FD steps');
assert(NODOID_CHECK_PSI === 24 && NODOID_FIRST_INT_TOL === 1e-8 && NODOID_H_TOL === 1e-9 && NODOID_E_TOL === 1e-10, 'tolerances');
assert(NODOID_CURV_TOL === 2e-3 && NODOID_DERIV_TOL === 1e-4 && NODOID_PERIOD_TOL === 1e-7 && NODOID_AREA_TOL === 5e-4 && NODOID_SELF_INT_TOL === 1e-7, 'convergence tolerances');
assert(NODOID_MODE_DEFAULT === 'both' && NODOID_MODES.join(',') === 'both,surface,profile,features', 'modes');
assert(NODOID_AXES.join(',') === 'x,y,z' && NODOID_COLORS.length === 9, 'axes and 9 colors');
assert(NODOID_VERTEX_SIZE_DEFAULT === 0.09 && NODOID_VERTEX_SIZE_MIN === 0.01 && NODOID_VERTEX_SIZE_MAX === 1, 'vertexSize domain');
assert(NODOID_LABEL_LIFT_DEFAULT === 0.15, 'labelLift default');

section('B. closed-form profile, neck/bulge, inflection and self-intersection loop');
{
  const a = 1, e = 0.6, b = nodoidB(a, e), d = nodoidD(a, e);
  assert(approx(b, 0.8, 1e-12), 'b = a√(1−e²)');
  assert(approx(d, Math.sqrt(1.64), 1e-12), 'd = √(a²+b²)');
  assert(approx(nodoidRhoMin(a, e), d - a, 1e-12) && nodoidRhoMin(a, e) > 0, 'ρ_min = d−a > 0');
  assert(approx(nodoidRhoMax(a, e), d + a, 1e-12), 'ρ_max = d+a');
  assert(approx(nodoidRhoMin(a, e) * nodoidRhoMax(a, e), b * b, 1e-12), 'ρ_min·ρ_max = b²');
  assert(approx(nodoidRhoMax(a, e) - nodoidRhoMin(a, e), 2 * a, 1e-12), 'ρ_max−ρ_min = 2a');
  assert(approx(nodoidRho(a, e, 0), d - a, 1e-12) && approx(nodoidRho(a, e, Math.PI), d + a, 1e-12), 'ρ(0)/ρ(π) closed form');
  assert(approx(nodoidRho(a, e, 2 * Math.PI), nodoidRho(a, e, 0), 1e-12), 'ρ periodic');
  assert(approx(nodoidZDeriv(a, e, 0), -a, 1e-12) && approx(nodoidZDeriv(a, e, Math.PI), a, 1e-12), 'z′(0)=−a, z′(π)=a');
  assert(Math.abs(nodoidRhoDeriv(a, e, 0)) < 1e-14 && Math.abs(nodoidRhoDeriv(a, e, Math.PI)) < 1e-14, '颈/腹 ρ′=0');
  const psiC = nodoidInflectionPsi(a, e);
  const fInf = nodoidFrame2D(a, e, psiC);
  assert(approx(Math.cos(psiC), a / d, 1e-12) && approx(nodoidRho(a, e, psiC), b, 1e-12), 'ψ_c = arccos(a/d), ρ=b');
  assert(Math.abs(fInf.K) < 1e-11 && Math.abs(fInf.dz) < 1e-10 && Math.abs(Math.abs(fInf.drho) - a) < 1e-10, '拐点 K=0, z′=0, |ρ′|=a');
  assert(approx(2 * a * fInf.H, 1, 1e-12), '拐点 H=1/(2a)');
  const self = nodoidSelfIntersection(a, e);
  assert(self.psiC < self.psiStar && self.psiStar < Math.PI, 'ψ*∈(ψ_c,π)');
  assert(approx(self.rhoStar, nodoidRho(a, e, self.mirrorPsi), 1e-12), '自交环两参数半径相同');
  assert(Math.abs(self.zStar) < 1e-10 && approx(self.zMirror, self.period, 1e-8), 'z(ψ*)=0, z(2π−ψ*)=Δz');
  assert(self.gap < 1e-8, '自交环间隙 <1e−8');
  assert(approx(self.rhoStar, 1.6451924594351135, 1e-7), '默认 a=1 e=0.6 自交环半径 ≈1.6451925');
  assert(self.rhoStar > b && self.rhoStar < nodoidRhoMax(a, e), '自交环半径介于 b 与 ρ_max 之间');
  const per = nodoidPeriod(a, e);
  assert(approx(per.period, 2.7053812572369025, 1e-8), '默认 a=1 e=0.6 单波 Δz ≈2.7053813');
  assert(per.halfDiff / per.period < 1e-12, '∫₀^π z′ = Δz/2 半周期对称');
  const zHalf = nodoidZDerivIntegral(a, e, Math.PI);
  assert(approx(2 * zHalf, per.period, 1e-8), 'z(π)=Δz/2');
  for (let k = 0; k < 24; k++) {
    const psi = (2 * Math.PI * k) / 24;
    const p = nodoidProfile(a, e, psi, 1, per.period);
    assert(approx(p[0], nodoidRho(a, e, psi), 1e-12), `母线 ρ 剖面 k=${k}`);
    assert(approx(p[1], nodoidZDerivIntegral(a, e, psi), 1e-6), `母线 z 剖面 k=${k}`);
    const q = nodoidSurfacePoint(a, e, psi, 1, per.period, Math.PI / 3);
    assert(approx(Math.hypot(q[0], q[1]), p[0], 1e-12) && approx(q[2], p[1], 1e-6), `旋转面点 k=${k}`);
  }
  const pEnd = nodoidProfile(a, e, 2 * Math.PI, 1, per.period);
  assert(approx(pEnd[1], per.period, 1e-8), 'τ=2π 到达上颈部');
  const pW2 = nodoidProfile(a, e, 2 * Math.PI + Math.PI / 2, 2, per.period);
  assert(approx(pW2[0], nodoidRho(a, e, Math.PI / 2), 1e-12) && approx(pW2[1], per.period + nodoidZDerivIntegral(a, e, Math.PI / 2), 1e-6), '第二波拼接连续');
}

section('C. analytic derivatives, CMC H=1/(2a), first integral, E≡a² and FD curvatures');
{
  const cases = [[0.5, 0.05], [1, 0.35], [1, 0.6], [1.5, 0.85], [2, 0.95], [5, 0.9]];
  for (const [a, e] of cases) {
    const h = NODOID_DIFF_H;
    for (let k = 0; k < 12; k++) {
      const psi = (2 * Math.PI * k) / 12 + 0.07;
      const f = nodoidFrame2D(a, e, psi);
      const fd = nodoidCurvatureFD(a, e, psi, h);
      assert(Math.abs(2 * a * f.H - 1) < 1e-9, `H≡1/(2a) a=${a} e=${e} k=${k}`);
      assert(Math.abs(nodoidFirstIntegral(a, e, psi, f)) < 1e-8, `首积分 −b²/(2a) a=${a} e=${e} k=${k}`);
      assert(Math.abs(f.E - a * a) / (a * a) < 1e-10, `E≡a² a=${a} e=${e} k=${k}`);
      assert(Math.abs(f.drho - (nodoidRho(a, e, psi + h) - nodoidRho(a, e, psi - h)) / (2 * h)) < 1e-4, `ρ′ FD a=${a} e=${e} k=${k}`);
      assert(Math.abs(f.ddrho - (nodoidRhoDeriv(a, e, psi + h) - nodoidRhoDeriv(a, e, psi - h)) / (2 * h)) < 1e-3, `ρ″ FD a=${a} e=${e} k=${k}`);
      assert(Math.abs(f.ddz - (nodoidZDeriv(a, e, psi + h) - nodoidZDeriv(a, e, psi - h)) / (2 * h)) < 1e-3, `z″ FD a=${a} e=${e} k=${k}`);
      assert(Math.abs(2 * a * (f.H - fd.H)) < 2e-3, `H FD a=${a} e=${e} k=${k}`);
      assert((a * a * Math.abs(f.K - fd.K)) / (1 + a * a * Math.abs(f.K)) < 2e-3, `K FD a=${a} e=${e} k=${k}`);
      const d = nodoidD(a, e);
      const kClosed = (d * (a - d * Math.cos(psi)) * (d - a * Math.cos(psi))) / (a * f.rho ** 4);
      assert(Math.abs(f.K - kClosed) < 1e-10, `K 闭式 a=${a} e=${e} k=${k}`);
      assert(Math.abs(f.cosPhi - (f.rho * f.rho - nodoidB(a, e) ** 2) / (2 * a * f.rho)) < 1e-10, `z_s 闭式 a=${a} e=${e} k=${k}`);
    }
  }
}

section('D. two-level Simpson integrals, Richardson convergence and self-intersection matrix');
{
  for (const [a, e] of [[0.2, 0.05], [1, 0.3], [1, 0.6], [1.5, 0.8], [2, 0.85], [5, 0.95]]) {
    const per = nodoidPeriod(a, e);
    const A = nodoidSurfaceArea(a, e, 1);
    const V = nodoidVolume(a, e, 1);
    const S = nodoidSelfIntersection(a, e);
    assert(per.halfDiff / per.period < 1e-7, `周期对称 a=${a} e=${e}`);
    assert(A.diff / A.high < 5e-4, `面积收敛 a=${a} e=${e}`);
    assert(V.diff / Math.max(1e-12, Math.abs(V.high)) < 5e-4, `体积收敛 a=${a} e=${e}`);
    assert(S.gap / Math.max(1, S.period) < 1e-7, `自交环残差 a=${a} e=${e}`);
    assert(Math.abs(S.rhoMirror - S.rhoStar) < 1e-10, `自交两参数半径一致 a=${a} e=${e}`);
    assert(Math.abs(nodoidRho(a, e, 0) - nodoidRhoMin(a, e)) < 1e-12, `ρ(0)=ρ_min a=${a} e=${e}`);
    assert(Math.abs(nodoidRho(a, e, Math.PI) - nodoidRhoMax(a, e)) < 1e-12, `ρ(π)=ρ_max a=${a} e=${e}`);
    assert(nodoidGeometry({ a, e, waves: 2 }).ok, `geo waves=2 a=${a} e=${e}`);
    const int = nodoidSimpson((t) => t * t, 0, 1, 128);
    assert(Math.abs(int - 1 / 3) < 1e-12, `Simpson 三次精确基准 a=${a} e=${e}`);
    assert(Math.abs(nodoidSimpson((t) => 1, 0, 2 * Math.PI, 129) - 2 * Math.PI) < 1e-12, `奇数段自动补偶 a=${a} e=${e}`);
    assert(nodoidZDerivIntegral(a, e, -0.4) > 0 && nodoidZDerivIntegral(a, e, 0) === 0, `z 积分奇性 a=${a} e=${e}`);
  }
}

section('E. pure geometry solutions and dirty-input atomic rejection');
{
  assert(nodoidGeometry({}).ok, 'default geometry ok');
  for (const [a, e, waves] of [[0.2, 0.05, 1], [5, 0.95, 3], [1, 0.6, 2], [2.5, 0.4, 3]]) {
    const g = nodoidGeometry({ a, e, waves });
    assert(g.ok && g.maxH < 1e-9 && g.selfIntGap < 1e-6, `geometry grid ${a}/${e}/${waves}`);
    assert(g.rhoMin > 0 && g.rhoStar > g.b && g.rhoStar < g.rhoMax, `geometry radii order ${a}/${e}`);
  }
  const badGeo = [
    { a: 0.19 }, { a: 5.01 }, { a: 0 }, { a: -1 }, { a: null }, { a: NaN }, { a: Infinity },
    { e: 0.04 }, { e: 0.96 }, { e: 0 }, { e: 1 }, { e: -0.5 }, { e: null }, { e: NaN },
    { waves: 0 }, { waves: 4 }, { waves: 1.5 }, { waves: null },
    { meridians: 2 }, { meridians: 25 }, { meridians: 2.5 }, { meridians: null },
    { rings: 2 }, { rings: 31 }, { rings: 3.2 }, { rings: null },
    { psiSteps: 7 }, { psiSteps: 73 }, { psiSteps: 12.5 }, { psiSteps: null },
    { ringSteps: 7 }, { ringSteps: 73 }, { ringSteps: 8.1 }, { ringSteps: null },
    { framePsi: -0.1 }, { framePsi: 2 * Math.PI + 0.1 },
    { frameScale: 0.09 }, { frameScale: 2.1 },
    { mode: 'bad' }, { mode: 1 }, { mode: null },
    { axis: 'w' }, { axis: 3 }, { axis: null },
    { center: [1, 2] }, { center: ['a', 2, 3] }, { center: 'abc' }, { center: null },
  ];
  for (const c of badGeo) {
    assert(!nodoidGeometry(c).ok, `geometry reject ${JSON.stringify(c)}`);
    assert(!resolveNodoid3D(c).ok, `atomic reject ${JSON.stringify(c)}`);
  }
  const badCmd = [
    { opacity: 'abc' }, { opacity: {} },
    { vertexSize: 0.005 }, { vertexSize: 1.1 },
    { labelLift: -0.1 }, { labelLift: 5.1 },
    { surfaceColor: 'red' }, { surfaceColor: 123 }, { profileColor: '#zzz' },
    { axisColor: '' }, { labelColor: null }, { inflectionColor: '#12345' },
    { colors: ['#38bdf8'] }, { colors: 'palette' }, { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
    { asSurface: 'true' }, { asProfile: 1 }, { asRings: null }, { asFrame: [] },
    { id: '' }, { id: 'bad id' }, { id: 42 }, { id: '#x' },
  ];
  for (const c of badCmd) assert(!resolveNodoid3D(c).ok, `command reject ${JSON.stringify(c)}`);
  assert(!resolveNodoid3D(null).ok && !resolveNodoid3D([]).ok && !resolveNodoid3D('nodoid3d').ok, 'non-object rejected');
}

section('F. default items, four modes, explicit switches, styles, id avoidance and read-only input');
{
  const r = resolveNodoid3D({});
  assert(r.ok && r.items.length === 599, 'default 599 items');
  const count = (items, type) => items.filter((it) => it.type === type).length;
  assert(count(r.items, 'line') === 580 && count(r.items, 'point') === 4 && count(r.items, 'label') === 15, 'default 580 lines + 4 points + 15 labels');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, 'default ids unique');
  for (const [mode, n, lines, pts, labs] of [
    ['both', 599, 580, 4, 15],
    ['surface', 408, 408, 0, 0],
    ['profile', 25, 25, 0, 0],
    ['features', 149, 145, 4, 0],
  ]) {
    const x = resolveNodoid3D({ mode });
    assert(x.ok && x.items.length === n && count(x.items, 'line') === lines && count(x.items, 'point') === pts && count(x.items, 'label') === labs, `mode ${mode} item counts`);
  }
  assert(resolveNodoid3D({ waves: 2 }).items.length === 935, 'waves=2 extends profile and rings');
  assert(resolveNodoid3D({ waves: 2, mode: 'features' }).items.length === 269, 'waves=2 features rings');
  const minSw = resolveNodoid3D({ asSurface: false, asProfile: false, asAxis: false, asRings: false, asFrame: false, asPoints: false, asLabels: false, asReadouts: false });
  assert(minSw.ok && minSw.items.length === 0, 'all switches off yields zero items');
  const customColors = ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888', '#999999'];
  const st = resolveNodoid3D({ mode: 'features', colors: customColors, opacity: 0.6, vertexSize: 0.12, labelLift: 0.4 });
  assert(st.ok && st.items[0].color === '#333333' && st.items[0].opacity === 0.6, 'custom neckColor and opacity');
  const stSurf = resolveNodoid3D({ mode: 'surface', colors: customColors });
  assert(stSurf.ok && stSurf.items[0].color === '#111111', 'custom surfaceColor');
  assert(st.items.some((it) => it.type === 'point' && it.p.s === 0.12), 'vertexSize applied');
  for (const ax of ['x', 'y', 'z']) {
    const rAx = resolveNodoid3D({ axis: ax, center: [1, 2, 3], mode: 'features' });
    assert(rAx.ok && rAx.meta.axis === ax, `axis ${ax}`);
  }
  const rAxes = ['x', 'y', 'z'].map((axis) => resolveNodoid3D({ axis, center: [1, 2, 3], mode: 'features' }));
  assert(rAxes[0].items.some((it) => it.pos[0] === 1) && rAxes[2].items.some((it) => it.pos[2] === 3), 'center translation applied');
  const snapshot = JSON.stringify({ a: 1.3, e: 0.72, waves: 2, center: [1, 2, 3], colors: customColors });
  const cmd = JSON.parse(snapshot);
  const before = JSON.stringify(cmd);
  assert(resolveNodoid3D(cmd, { objects: [] }).ok && JSON.stringify(cmd) === before, 'read-only input');
  const used = Array.from({ length: 130 }, (_, i) => ({ id: `nodoid3d${i === 0 ? '' : '_' + i}` }));
  const rDup = resolveNodoid3D({ id: 'nodoid3d', mode: 'profile' }, { objects: used });
  assert(rDup.ok && rDup.items.every((it) => !used.some((o) => o.id === it.id)), '64-char id avoidance against state');
  const longId = 'n'.repeat(64);
  const rLong = resolveNodoid3D({ id: longId, mode: 'profile' }, { objects: [{ id: longId }] });
  assert(rLong.ok && rLong.items.every((it) => it.id.length <= 64 && it.id !== longId), 'id collision with 64-char cap');
}

section('G. executor integration with state avoidance and api failures');
{
  const created = [];
  const liveApi = {
    add: (it) => { created.push(it); return true; },
    getState: () => ({ objects: created.slice() }),
  };
  const rs = applyBoard3DCommands([
    { op: 'nodoid3d', id: 'n1' },
    { op: 'nodoid3d', id: 'n2', a: 2, e: 0.85, waves: 2, axis: 'x', mode: 'features' },
    { op: 'nodoid3d', id: 'n3', e: 0.45, waves: 3, mode: 'surface' },
  ], liveApi);
  assert(rs.length === 3 && rs.every((r) => r.ok && r.op === 'nodoid3d'), 'executor runs D127');
  assert(rs[0].count === 599 && rs[1].meta.a === 2 && rs[2].meta.waves === 3, 'executor variants');
  const ids = created.map((it) => it.id);
  assert(new Set(ids).size === ids.length, 'no duplicate ids');
  const bad = applyBoard3DCommands([
    { op: 'nodoid3d', e: 0 },
    { op: 'nodoid3d', e: 1 },
    { op: 'nodoid3d', waves: 0 },
  ], liveApi);
  assert(bad.length === 3 && bad.every((r) => !r.ok), 'executor atomic rejects');
  assert(created.length === ids.length, 'executor rejects have zero side effects');
  const failApi = { add: (it) => (it.type === 'line' ? false : true), getState: () => ({ objects: [] }) };
  const rf = applyBoard3DCommands([{ op: 'nodoid3d', id: 'failN', mode: 'features' }], failApi);
  assert(!rf[0].ok && rf[0].failed && rf[0].failed.length > 0, 'executor reports add failure');
  const rs2 = applyBoard3DCommands([
    { op: 'nodoid3d', id: 'dupN', mode: 'profile' },
    { op: 'nodoid3d', id: 'dupN', mode: 'profile' },
  ], liveApi);
  assert(rs2[0].ok && rs2[1].ok && rs2[1].created.every((it) => it.id !== 'dupN'), 'executor avoids ids from latest state');
}

section('H. protocol consistency on both sides and D127 intent isolation');
{
  assert(BOARD3D_NODOID_PROMPT.includes('nodoid3d'), 'prompt has command name');
  assert(BOARD3D_NODOID_PROMPT.includes('Delaunay') && BOARD3D_NODOID_PROMPT.includes('悬节面'), 'prompt has names');
  assert(BOARD3D_NODOID_PROMPT.includes('H≡1/(2a)') && BOARD3D_NODOID_PROMPT.includes('−b²/(2a)'), 'prompt has CMC invariants');
  assert(BOARD3D_NODOID_PROMPT.includes('自交环') && BOARD3D_NODOID_PROMPT.includes('unduloid3d') && BOARD3D_NODOID_PROMPT.includes('2D'), 'prompt isolates others');
  assert(BOARD3D_NODOID_PROMPT_OPS.length === 1 && BOARD3D_NODOID_PROMPT_OPS[0] === 'nodoid3d', 'prompt ops standalone');
  assert(NODOID_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(isNodoid3DIntent('画一个 Delaunay 悬节面') && isNodoid3DIntent('nodoid3d'), 'intent hits A');
  assert(isNodoid3DIntent('画悬珠面') && isNodoid3DIntent('双曲滚动焦点轨迹'), 'intent hits B');
  assert(isNodoid3DIntent('自交常平均曲率旋转面') && isNodoid3DIntent('Nodoid'), 'intent hits C');
  assert(!isNodoid3DIntent('2D 双曲线方程') && !isNodoid3DIntent('平面直角坐标系中的圆'), '2D not stolen');
  assert(!isNodoid3DIntent('画一个波节面') && !isNodoid3DIntent('unduloid3d'), 'D126 unduloid not stolen');
  assert(!isNodoid3DIntent('画一个悬链面') && !isNodoid3DIntent('catenoid3d'), 'D103 catenoid not stolen');
  assert(!isNodoid3DIntent('画一个圆柱') && !isNodoid3DIntent('revolve3d 旋转体'), 'cylinder/revolve not stolen');
  assert(!isNodoid3DIntent('画一个惠特尼伞') && !isNodoid3DIntent('whitneyumbrella3d'), 'D125 not stolen');
  assert(!isNodoid3DIntent('画一个球体'), 'base 3D not stolen');
  assert(isUnduloid3DIntent('画一个波节面') && !isUnduloid3DIntent('画一个悬节面'), 'D126 intent intact');
  assert(isCatenoid3DIntent('画一个悬链面') && !isCatenoid3DIntent('画一个悬节面'), 'catenoid intent intact');
  assert(isBoard3DIntent('画一个三维空间中的球'), 'base 3D board intent intact');
  assert(resolveBoardMode({ detect3d: true }, '画一个 Delaunay 悬节面并标出自交环') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, 'Nodoid') === '3d', 'backend routes English to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, '悬节面') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '悬节面') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_CATENOID_PROMPT && BOARD3D_UNDULOID_PROMPT, 'history prompts still exported');
}

section('I. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_NODOID_PROMPT') > np.lastIndexOf('BOARD3D_UNDULOID_PROMPT'), 'new section appended after D126');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isUnduloid3DIntent'), '2D main prompt and D126 intact');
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
  assert(n.some((l) => l.includes('isNodoid3DIntent') && l.includes('BOARD3D_NODOID_PROMPT')), 'backend guards nodoid3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'nodoid3d'"), 'command palette registers nodoid3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'unduloid3d'") && n.join('\n').includes("n:'whitneyumbrella3d'"), 'D126/D125 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 132 ops')), 'registry comment updated to 127 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'nodoid3d'"), 'AI readout column registers nodoid3d');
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
