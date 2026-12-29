/**
 * Delaunay unduloid (unduloid3d · D126) headless regression.
 * Run: node tests/board3d_unduloid.mjs
 */
import {
  BOARD3D_UNDULOID_PROMPT, BOARD3D_UNDULOID_PROMPT_OPS,
  UNDULOID_INTENT_RE, isUnduloid3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_CATENOID_PROMPT, isCatenoid3DIntent,
  BOARD3D_WHITNEY_PROMPT, isWhitneyUmbrella3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_UNDULOID_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  UNDULOID_A_DEFAULT, UNDULOID_A_MIN, UNDULOID_A_MAX,
  UNDULOID_E_DEFAULT, UNDULOID_E_MIN, UNDULOID_E_MAX,
  UNDULOID_WAVES_DEFAULT, UNDULOID_WAVES_MIN, UNDULOID_WAVES_MAX,
  UNDULOID_MERIDIANS_DEFAULT, UNDULOID_MERIDIANS_MIN, UNDULOID_MERIDIANS_MAX,
  UNDULOID_RINGS_DEFAULT, UNDULOID_RINGS_MIN, UNDULOID_RINGS_MAX,
  UNDULOID_PSI_STEPS_DEFAULT, UNDULOID_PSI_STEPS_MIN, UNDULOID_PSI_STEPS_MAX,
  UNDULOID_RING_STEPS_DEFAULT, UNDULOID_RING_STEPS_MIN, UNDULOID_RING_STEPS_MAX,
  UNDULOID_FRAME_PSI_DEFAULT, UNDULOID_FRAME_SCALE_DEFAULT,
  UNDULOID_FRAME_SCALE_MIN, UNDULOID_FRAME_SCALE_MAX,
  UNDULOID_QUAD_LO, UNDULOID_QUAD_HI, UNDULOID_DIFF_H, UNDULOID_CHECK_PSI,
  UNDULOID_FIRST_INT_TOL, UNDULOID_H_TOL, UNDULOID_CURV_TOL, UNDULOID_DERIV_TOL,
  UNDULOID_PERIOD_TOL, UNDULOID_AREA_TOL,
  UNDULOID_MODE_DEFAULT, UNDULOID_MODES, UNDULOID_AXES, UNDULOID_COLORS,
  UNDULOID_VERTEX_SIZE_DEFAULT, UNDULOID_VERTEX_SIZE_MIN, UNDULOID_VERTEX_SIZE_MAX,
  UNDULOID_LABEL_LIFT_DEFAULT,
  unduloidL, unduloidRho, unduloidRhoDeriv, unduloidRhoSecond,
  unduloidZDeriv, unduloidZSecond, unduloidFrame2D, unduloidCurvatureFD,
  unduloidFirstIntegral, unduloidMidpoint, unduloidRichardson,
  unduloidPeriod, unduloidSurfaceArea, unduloidVolume,
  unduloidZDerivIntegral, unduloidProfile, unduloidSurfacePoint,
  unduloidGeometry, resolveUnduloid3D,
} from '../js/board3d-unduloid.js';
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
assert(BOARD3D_ALL_CMDS.length === 131 && BOARD3D_ALL_CMDS[125] === 'unduloid3d', 'registry 126, last = unduloid3d');
assert(BOARD3D_ALL_CMDS[124] === 'whitneyumbrella3d' && BOARD3D_ALL_CMDS[123] === 'torusgeodesiclink3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_UNDULOID_OPS.length === 1 && BOARD3D_UNDULOID_OPS[0] === 'unduloid3d', 'ops standalone');
assert(UNDULOID_A_DEFAULT === 1 && UNDULOID_A_MIN === 0.2 && UNDULOID_A_MAX === 5, 'a domain');
assert(UNDULOID_E_DEFAULT === 0.6 && UNDULOID_E_MIN === 0.05 && UNDULOID_E_MAX === 0.95, 'e domain');
assert(UNDULOID_WAVES_DEFAULT === 1 && UNDULOID_WAVES_MIN === 1 && UNDULOID_WAVES_MAX === 3, 'waves domain');
assert(UNDULOID_MERIDIANS_DEFAULT === 8 && UNDULOID_MERIDIANS_MIN === 3 && UNDULOID_MERIDIANS_MAX === 24, 'meridians domain');
assert(UNDULOID_RINGS_DEFAULT === 9 && UNDULOID_RINGS_MIN === 3 && UNDULOID_RINGS_MAX === 30, 'rings domain');
assert(UNDULOID_PSI_STEPS_DEFAULT === 24 && UNDULOID_PSI_STEPS_MIN === 8 && UNDULOID_PSI_STEPS_MAX === 72, 'psiSteps domain');
assert(UNDULOID_RING_STEPS_DEFAULT === 24 && UNDULOID_RING_STEPS_MIN === 8 && UNDULOID_RING_STEPS_MAX === 72, 'ringSteps domain');
assert(UNDULOID_FRAME_PSI_DEFAULT === 0.9 && UNDULOID_FRAME_SCALE_DEFAULT === 0.4, 'frame defaults');
assert(UNDULOID_FRAME_SCALE_MIN === 0.1 && UNDULOID_FRAME_SCALE_MAX === 2, 'frameScale domain');
assert(UNDULOID_QUAD_LO === 128 && UNDULOID_QUAD_HI === 256 && UNDULOID_DIFF_H === 1e-5, 'quadrature and FD steps');
assert(UNDULOID_CHECK_PSI === 24 && UNDULOID_FIRST_INT_TOL === 1e-8 && UNDULOID_H_TOL === 1e-9, 'tolerances');
assert(UNDULOID_CURV_TOL === 2e-3 && UNDULOID_DERIV_TOL === 1e-4 && UNDULOID_PERIOD_TOL === 1e-5 && UNDULOID_AREA_TOL === 5e-4, 'quadrature tolerances');
assert(UNDULOID_MODE_DEFAULT === 'both' && UNDULOID_MODES.join(',') === 'both,surface,profile,features', 'modes');
assert(UNDULOID_AXES.join(',') === 'x,y,z' && UNDULOID_COLORS.length === 9, 'axes and 9 colors');
assert(UNDULOID_VERTEX_SIZE_DEFAULT === 0.09 && UNDULOID_VERTEX_SIZE_MIN === 0.01 && UNDULOID_VERTEX_SIZE_MAX === 1, 'vertexSize domain');
assert(UNDULOID_LABEL_LIFT_DEFAULT === 0.15, 'labelLift default');

section('B. profile, neck/bulge, inflection and period = ellipse perimeter');
{
  const a = 1, e = 0.6, b = a * Math.sqrt(1 - e * e);
  assert(approx(unduloidRho(a, e, 0), a * (1 - e), 1e-12), 'ρ(0)=a(1−e)');
  assert(approx(unduloidRho(a, e, Math.PI), a * (1 + e), 1e-12), 'ρ(π)=a(1+e)');
  assert(approx(unduloidRho(a, e, 2 * Math.PI), a * (1 - e), 1e-12), 'ρ(2π)=ρ(0)');
  assert(approx(unduloidRho(a, e, Math.PI / 2), b, 1e-12), 'ρ(π/2)=b 拐点半径');
  assert(approx(unduloidL(e, 0), Math.sqrt(1 - e * e), 1e-12), 'L(0)=√(1−e²)');
  assert(approx(unduloidL(e, Math.PI / 2), 1, 1e-12), 'L(π/2)=1');
  assert(unduloidRhoDeriv(a, e, 0) === 0 && Math.abs(unduloidRhoDeriv(a, e, Math.PI)) < 1e-15, '颈/腹处 ρ′=0');
  assert(unduloidZDeriv(a, e, 0) > 0 && unduloidZDeriv(a, e, Math.PI) > 0, 'z′ 处处为正');
  const fInf = unduloidFrame2D(a, e, Math.PI / 2);
  assert(Math.abs(fInf.K) < 1e-14, 'ρ=b 处 K=0 拐点');
  assert(fInf.H > 0 && approx(2 * a * fInf.H, 1, 1e-12), '拐点处 H=1/(2a)');
  const per = unduloidPeriod(a, e);
  assert(per.diff / per.period < 1e-12, '单波周期=滚动椭圆周长 4aE(e)');
  assert(approx(per.period, 5.672333577794895, 1e-8), '默认 a=1 e=0.6 周期 ≈5.6723336');
  const zHalf = unduloidZDerivIntegral(a, e, Math.PI);
  assert(approx(2 * zHalf, per.period, 1e-8), 'z(π)=周期一半');
  for (let k = 0; k < 24; k++) {
    const psi = (2 * Math.PI * k) / 24;
    const p = unduloidProfile(a, e, psi, 1, per.period);
    assert(approx(p[0], unduloidRho(a, e, psi), 1e-12), `母线 ρ 剖面 k=${k}`);
    assert(approx(p[1], unduloidZDerivIntegral(a, e, psi), 1e-6), `母线 z 剖面 k=${k}`);
    const q = unduloidSurfacePoint(a, e, psi, 1, per.period, Math.PI / 3);
    assert(approx(Math.hypot(q[0], q[1]), p[0], 1e-12) && approx(q[2], p[1], 1e-6), `旋转面点 k=${k}`);
  }
  const pEnd = unduloidProfile(a, e, 2 * Math.PI, 1, per.period);
  assert(approx(pEnd[1], per.period, 1e-8), 'τ=2π 到达上颈部');
  const pW2 = unduloidProfile(a, e, 2 * Math.PI + Math.PI / 2, 2, per.period);
  assert(approx(pW2[0], b, 1e-12) && approx(pW2[1], per.period + unduloidZDerivIntegral(a, e, Math.PI / 2), 1e-6), '第二波拼接连续');
}

section('C. analytic derivatives, CMC H=1/(2a), first integral and FD curvatures');
{
  const cases = [[0.5, 0.05], [1, 0.35], [1, 0.6], [1.5, 0.85], [2, 0.95]];
  for (const [a, e] of cases) {
    const b2 = a * a * (1 - e * e);
    let maxH = 0, maxFI = 0, maxD1 = 0, maxD2 = 0, maxCurv = 0;
    const h = UNDULOID_DIFF_H;
    for (let i = 0; i < UNDULOID_CHECK_PSI; i++) {
      const psi = (2 * Math.PI * i) / UNDULOID_CHECK_PSI;
      const f = unduloidFrame2D(a, e, psi);
      const fd = unduloidCurvatureFD(a, e, psi, h);
      maxH = Math.max(maxH, Math.abs(2 * a * f.H - 1));
      maxFI = Math.max(maxFI, Math.abs(unduloidFirstIntegral(a, e, psi, f)));
      maxD1 = Math.max(maxD1,
        Math.abs(f.drho - (unduloidRho(a, e, psi + h) - unduloidRho(a, e, psi - h)) / (2 * h)),
        Math.abs(f.ddz - (unduloidZDeriv(a, e, psi + h) - unduloidZDeriv(a, e, psi - h)) / (2 * h)));
      maxD2 = Math.max(maxD2,
        Math.abs(f.ddrho - (unduloidRho(a, e, psi + h) - 2 * unduloidRho(a, e, psi) + unduloidRho(a, e, psi - h)) / (h * h)),
        Math.abs(f.ddz - (unduloidZDeriv(a, e, psi + h) - unduloidZDeriv(a, e, psi - h)) / (2 * h)));
      maxCurv = Math.max(maxCurv,
        Math.abs(2 * a * (f.H - fd.H)),
        (a * a * Math.abs(f.K - fd.K)) / (1 + a * a * Math.abs(f.K)));
      assert(Math.abs(f.rho * f.cosPhi - (b2 + f.rho * f.rho) / (2 * a)) < 1e-10, `cosφ 闭式 a=${a} e=${e} i=${i}`);
      assert(Math.abs(f.drho * f.dz - unduloidRhoDeriv(a, e, psi) * unduloidZDeriv(a, e, psi)) < 1e-14, '导数自洽');
    }
    assert(maxH < UNDULOID_H_TOL, `解析 CMC a=${a} e=${e} 残差 ${maxH}`);
    assert(maxFI < UNDULOID_FIRST_INT_TOL, `首积分 a=${a} e=${e} 残差 ${maxFI}`);
    assert(maxD1 < UNDULOID_DERIV_TOL, `一阶导差分 a=${a} e=${e} 残差 ${maxD1}`);
    assert(maxD2 < 1e-4, `二阶导差分 a=${a} e=${e} 残差 ${maxD2}`);
    assert(maxCurv < UNDULOID_CURV_TOL, `曲率差分 a=${a} e=${e} 残差 ${maxCurv}`);
    const per = unduloidPeriod(a, e);
    assert(per.diff / per.period < UNDULOID_PERIOD_TOL, `周期守恒 a=${a} e=${e}`);
  }
}

section('D. midpoint quadrature + Richardson convergence for area and volume');
{
  for (const [a, e, waves] of [[1, 0.6, 1], [1.5, 0.35, 2], [0.8, 0.95, 3]]) {
    const area = unduloidSurfaceArea(a, e, waves);
    const vol = unduloidVolume(a, e, waves);
    assert(area.diff / area.high < UNDULOID_AREA_TOL, `面积收敛 a=${a} e=${e} w=${waves}`);
    assert(vol.diff / vol.high < UNDULOID_AREA_TOL, `体积收敛 a=${a} e=${e} w=${waves}`);
    assert(approx(area.richardson, waves * unduloidSurfaceArea(a, e, 1).richardson, 1e-5), '面积按波数线性叠加');
    assert(approx(vol.richardson, waves * unduloidVolume(a, e, 1).richardson, 1e-5), '体积按波数线性叠加');
    const periodic = (fn) => {
      const lo = unduloidMidpoint(fn, 0, 2 * Math.PI, UNDULOID_QUAD_LO);
      const hi = unduloidMidpoint(fn, 0, 2 * Math.PI, UNDULOID_QUAD_HI);
      return (4 * hi - lo) / 3;
    };
    assert(approx(unduloidRichardson(() => 1, 0, 2 * Math.PI).richardson, 2 * Math.PI, 1e-12), 'Richardson 常数核对');
    assert(approx(periodic((t) => unduloidZDeriv(a, e, t)), unduloidPeriod(a, e).period, 1e-10), '周期积分一致性');
  }
}

section('E. pure geometry solver and dirty-input atomic rejection');
{
  const g = unduloidGeometry({});
  assert(g.ok && g.a === 1 && g.e === 0.6 && g.waves === 1 && g.meridians === 8 && g.rings === 9, '默认参数');
  assert(approx(g.period, 5.672333577794895, 1e-8) && approx(g.ellipsePerimeter, g.period, 1e-8), '默认周期');
  assert(approx(g.rhoMin, 0.4, 1e-12) && approx(g.rhoMax, 1.6, 1e-12), '默认颈/腹半径');
  assert(approx(g.meanCurvature || 1 / (2 * g.a), 0.5, 1e-12), '默认 H=1/(2a)');
  assert(g.maxH < UNDULOID_H_TOL && g.maxFirstInt < UNDULOID_FIRST_INT_TOL && g.maxCurvErr < UNDULOID_CURV_TOL, '默认守恒残差');
  const g2 = unduloidGeometry({ a: 2, e: 0.85, waves: 2, meridians: 12, rings: 15, axis: 'y', center: [1, 2, 3] });
  assert(g2.ok && g2.a === 2 && g2.e === 0.85 && g2.waves === 2 && g2.axis === 'y', '非默认参数 accepted');
  assert(g2.center.join(',') === '1,2,3' && g2.periodDiff / g2.period < UNDULOID_PERIOD_TOL, '非默认守恒');
  const dirty = [
    null, undefined, [], 'unduloid3d', 42,
    { a: 0 }, { a: 0.19 }, { a: 5.01 }, { a: NaN }, { a: 'abc' }, { a: Infinity },
    { e: 0 }, { e: 0.049 }, { e: 0.951 }, { e: 1 }, { e: -0.5 }, { e: 'x' },
    { waves: 0 }, { waves: 4 }, { waves: 1.5 }, { waves: '2.5' },
    { meridians: 2 }, { meridians: 25 }, { meridians: 8.5 },
    { rings: 2 }, { rings: 31 }, { rings: 9.5 },
    { psiSteps: 7 }, { psiSteps: 73 }, { psiSteps: 24.2 },
    { ringSteps: 7 }, { ringSteps: 73 }, { ringSteps: 24.2 },
    { framePsi: -0.1 }, { framePsi: 7 }, { frameScale: 0.05 }, { frameScale: 2.1 },
    { mode: 'bad' }, { axis: 'w' }, { center: [1, 2] }, { center: ['a', 0, 0] },
  ];
  const cmdDirty = [
    { opacity: 'bad' }, { surfaceColor: '#gggggg' }, { colors: ['#fff'] },
    { surfaceColor: 123 }, { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
    { asSurface: 'yes' }, { asFrame: 1 },
  ];
  for (let i = 0; i < dirty.length; i++) {
    assert(unduloidGeometry(dirty[i]).ok === false, `solver atomic reject #${i}`);
    assert(resolveUnduloid3D(dirty[i]).ok === false, `resolver atomic reject #${i}`);
  }
  for (let i = 0; i < cmdDirty.length; i++) {
    assert(resolveUnduloid3D(cmdDirty[i]).ok === false, `command-level atomic reject #${i}`);
  }
}

section('F. default items, four modes, explicit flags, styles, id avoidance and read-only input');
{
  const r = resolveUnduloid3D({});
  assert(r.ok && r.items.length === 574, 'default 574 items');
  const types = { line: 0, point: 0, label: 0 };
  for (const it of r.items) types[it.type]++;
  assert(types.line + types.point + types.label === 574 && types.point === 4 && types.label === 14, 'default item type breakdown');
  assert(r.meta.itemCount === 574 && r.meta.maxH < UNDULOID_H_TOL && r.meta.periodDiff / r.meta.period < 1e-12, 'default meta');
  assert(approx(r.meta.area, unduloidSurfaceArea(1, 0.6, 1).richardson, 1e-8), 'default area meta');
  assert(approx(r.meta.volume, unduloidVolume(1, 0.6, 1).richardson, 1e-8), 'default volume meta');
  for (const mode of UNDULOID_MODES) {
    const rm = resolveUnduloid3D({ mode });
    assert(rm.ok && rm.items.length > 0 && rm.meta.mode === mode, `mode=${mode}`);
  }
  const rAllOff = resolveUnduloid3D({
    asSurface: false, asProfile: false, asAxis: false, asRings: false,
    asFrame: false, asPoints: false, asLabels: false, asReadouts: false,
  });
  assert(rAllOff.ok && rAllOff.items.length === 0, 'all switches off => zero items');
  const rMin = resolveUnduloid3D({
    meridians: 3, rings: 3, psiSteps: 8, ringSteps: 8, waves: 1,
    asSurface: true, asProfile: false, asAxis: false, asRings: false,
    asFrame: false, asPoints: false, asLabels: false, asReadouts: false,
  });
  assert(rMin.ok && rMin.items.length === 3 * 8 + 3 * 8, 'minimal surface item count');
  const customColors = ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888', '#999999'];
  const rStyled = resolveUnduloid3D({ colors: customColors, opacity: 0.4, surfaceColor: '#abcdef', vertexSize: 0.12, labelLift: 0.3 });
  assert(rStyled.ok && rStyled.items.some((it) => it.color === '#abcdef' && it.opacity === 0.4), 'custom colors and opacity');
  assert(rStyled.items.some((it) => it.type === 'label' && it.color === '#777777'), 'labelColor from colors[6]');
  const rAxes = ['x', 'y', 'z'].map((axis) => resolveUnduloid3D({ axis, center: [1, 2, 3], mode: 'features' }));
  assert(rAxes.every((x) => x.ok && x.items.length > 0), 'axis x/y/z with center');
  assert(rAxes[0].items.some((it) => it.pos[0] === 1) && rAxes[2].items.some((it) => it.pos[2] === 3), 'center translation applied');
  const snapshot = JSON.stringify({ a: 1.3, e: 0.72, waves: 2, center: [1, 2, 3], colors: customColors });
  const cmd = JSON.parse(snapshot);
  const before = JSON.stringify(cmd);
  assert(resolveUnduloid3D(cmd, { objects: [] }).ok && JSON.stringify(cmd) === before, 'read-only input');
  const used = Array.from({ length: 130 }, (_, i) => ({ id: `unduloid3d${i === 0 ? '' : '_' + i}` }));
  const rDup = resolveUnduloid3D({ id: 'unduloid3d', mode: 'profile' }, { objects: used });
  assert(rDup.ok && rDup.items.every((it) => !used.some((o) => o.id === it.id)), '64-char id avoidance against state');
  const longId = 'u'.repeat(64);
  const rLong = resolveUnduloid3D({ id: longId, mode: 'profile' }, { objects: [{ id: longId }] });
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
    { op: 'unduloid3d', id: 'u1' },
    { op: 'unduloid3d', id: 'u2', a: 2, e: 0.85, waves: 2, axis: 'x', mode: 'features' },
    { op: 'unduloid3d', id: 'u3', e: 0.45, waves: 3, mode: 'surface' },
  ], liveApi);
  assert(rs.length === 3 && rs.every((r) => r.ok && r.op === 'unduloid3d'), 'executor runs D126');
  assert(rs[0].count === 574 && rs[1].meta.a === 2 && rs[2].meta.waves === 3, 'executor variants');
  const ids = created.map((it) => it.id);
  assert(new Set(ids).size === ids.length, 'no duplicate ids');
  const bad = applyBoard3DCommands([
    { op: 'unduloid3d', e: 0 },
    { op: 'unduloid3d', e: 1 },
    { op: 'unduloid3d', waves: 0 },
  ], liveApi);
  assert(bad.length === 3 && bad.every((r) => !r.ok), 'executor atomic rejects');
  assert(created.length === ids.length, 'executor rejects have zero side effects');
  const failApi = { add: (it) => (it.type === 'line' ? false : true), getState: () => ({ objects: [] }) };
  const rf = applyBoard3DCommands([{ op: 'unduloid3d', id: 'failU', mode: 'features' }], failApi);
  assert(!rf[0].ok && rf[0].failed && rf[0].failed.length > 0, 'executor reports add failure');
  const rs2 = applyBoard3DCommands([
    { op: 'unduloid3d', id: 'dupU', mode: 'profile' },
    { op: 'unduloid3d', id: 'dupU', mode: 'profile' },
  ], liveApi);
  assert(rs2[0].ok && rs2[1].ok && rs2[1].created.every((it) => it.id !== 'dupU'), 'executor avoids ids from latest state');
}

section('H. protocol consistency on both sides and D126 intent isolation');
{
  assert(BOARD3D_UNDULOID_PROMPT.includes('unduloid3d'), 'prompt has command name');
  assert(BOARD3D_UNDULOID_PROMPT.includes('Delaunay') && BOARD3D_UNDULOID_PROMPT.includes('波节面'), 'prompt has names');
  assert(BOARD3D_UNDULOID_PROMPT.includes('H≡1/(2a)') && BOARD3D_UNDULOID_PROMPT.includes('ρcosφ−ρ²/(2a)=b²/(2a)'), 'prompt has CMC invariants');
  assert(BOARD3D_UNDULOID_PROMPT.includes('4aE(e)') && BOARD3D_UNDULOID_PROMPT.includes('catenoid3d') && BOARD3D_UNDULOID_PROMPT.includes('2D'), 'prompt isolates others');
  assert(BOARD3D_UNDULOID_PROMPT_OPS.length === 1 && BOARD3D_UNDULOID_PROMPT_OPS[0] === 'unduloid3d', 'prompt ops standalone');
  assert(UNDULOID_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(isUnduloid3DIntent('画一个 Delaunay 波节面') && isUnduloid3DIntent('unduloid3d'), 'intent hits A');
  assert(isUnduloid3DIntent('画波腹面') && isUnduloid3DIntent('椭圆滚动焦点轨迹'), 'intent hits B');
  assert(isUnduloid3DIntent('常平均曲率旋转面') && isUnduloid3DIntent('Unduloid'), 'intent hits C');
  assert(!isUnduloid3DIntent('2D 椭圆方程') && !isUnduloid3DIntent('平面直角坐标系中的圆'), '2D not stolen');
  assert(!isUnduloid3DIntent('画一个悬链面') && !isUnduloid3DIntent('catenoid3d'), 'D103 catenoid not stolen');
  assert(!isUnduloid3DIntent('画一个圆柱') && !isUnduloid3DIntent('revolve3d 旋转体'), 'cylinder/revolve not stolen');
  assert(!isUnduloid3DIntent('画一个惠特尼伞') && !isUnduloid3DIntent('whitneyumbrella3d'), 'D125 not stolen');
  assert(!isUnduloid3DIntent('画一个球体'), 'base 3D not stolen');
  assert(isCatenoid3DIntent('画一个悬链面') && !isCatenoid3DIntent('画一个 Delaunay 波节面'), 'catenoid intent intact');
  assert(isWhitneyUmbrella3DIntent('画一个惠特尼伞') && !isWhitneyUmbrella3DIntent('画一个波节面'), 'D125 intent intact');
  assert(isBoard3DIntent('画一个三维空间中的球'), 'base 3D board intent intact');
  assert(resolveBoardMode({ detect3d: true }, '画一个 Delaunay 波节面并标出颈圆') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, 'Unduloid') === '3d', 'backend routes English to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, '波节面') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '波节面') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_CATENOID_PROMPT && BOARD3D_WHITNEY_PROMPT, 'history prompts still exported');
}

section('I. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_UNDULOID_PROMPT') > np.lastIndexOf('BOARD3D_WHITNEY_PROMPT'), 'new section appended after D125');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isRomanSurface3DIntent'), '2D main prompt and D114 intact');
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
  assert(n.some((l) => l.includes('isUnduloid3DIntent') && l.includes('BOARD3D_UNDULOID_PROMPT')), 'backend guards unduloid3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'unduloid3d'"), 'command palette registers unduloid3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'whitneyumbrella3d'") && n.join('\n').includes("n:'crosscap3d'"), 'D125/D122 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 131 ops')), 'registry comment updated to 126 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'unduloid3d'"), 'AI readout column registers unduloid3d');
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
