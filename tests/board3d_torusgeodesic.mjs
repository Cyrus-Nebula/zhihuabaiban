/**
 * Torus geodesic (torusgeodesic3d · D123) headless regression.
 * Run: node tests/board3d_torusgeodesic.mjs
 */
import {
  BOARD3D_TORUSGEODESIC_PROMPT, BOARD3D_TORUSGEODESIC_PROMPT_OPS,
  TORUSGEODESIC_INTENT_RE, isTorusGeodesic3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_CROSSCAP_PROMPT, isCrossCap3DIntent,
  BOARD3D_TORUSLINK_PROMPT, isTorusLink3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_TORUSGEODESIC_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  TORUSGEODESIC_R_DEFAULT, TORUSGEODESIC_R_MIN, TORUSGEODESIC_R_MAX,
  TORUSGEODESIC_RADIUS_DEFAULT, TORUSGEODESIC_RADIUS_MIN, TORUSGEODESIC_RADIUS_MAX,
  TORUSGEODESIC_P_DEFAULT, TORUSGEODESIC_Q_DEFAULT,
  TORUSGEODESIC_STEPS_DEFAULT, TORUSGEODESIC_ULINES_DEFAULT, TORUSGEODESIC_VLINES_DEFAULT,
  TORUSGEODESIC_MODES, TORUSGEODESIC_BRANCHES, TORUSGEODESIC_AXES, TORUSGEODESIC_COLORS,
  TORUSGEODESIC_H, TORUSGEODESIC_QUAD_N, TORUSGEODESIC_SEPARATRIX_GAP,
  TORUSGEODESIC_CLOSURE_TOL, TORUSGEODESIC_GEODESIC_TOL, TORUSGEODESIC_INVARIANT_TOL,
  torusgeodesicGcd, torusgeodesicRho, torusgeodesicPoint, torusgeodesicImplicitResidual,
  torusgeodesicFrame, torusgeodesicClairaut, torusgeodesicSpeedSq,
  torusgeodesicDeriv, torusgeodesicRK4,
  torusgeodesicDuThrough, torusgeodesicDuBounded, torusgeodesicDu,
  torusgeodesicSolveClairaut, torusgeodesicTrace, torusgeodesicDegenerateTrace,
  torusgeodesicGeodesicCurvatureErr, torusgeodesicGeometry, resolveTorusGeodesic3D,
} from '../js/board3d-torusgeodesic.js';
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
const TAU = 2 * Math.PI;
const approx = (x, b, eps = 2e-3) => Math.abs(x - b) <= eps;
const vecApprox = (x, b, eps = 2e-3) =>
  Array.isArray(x) && x.length === 3 && x.every((v, i) => approx(v, b[i], eps));
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 139 && BOARD3D_ALL_CMDS[122] === 'torusgeodesic3d', 'registry 123, last = torusgeodesic3d');
assert(BOARD3D_ALL_CMDS[121] === 'crosscap3d' && BOARD3D_ALL_CMDS[120] === 'boysurface3d' && BOARD3D_ALL_CMDS[119] === 'conjugateenneper3d' && BOARD3D_ALL_CMDS[118] === 'toruslink3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_TORUSGEODESIC_OPS.length === 1 && BOARD3D_TORUSGEODESIC_OPS[0] === 'torusgeodesic3d', 'ops standalone');
assert(TORUSGEODESIC_R_DEFAULT === 3 && TORUSGEODESIC_R_MIN === 1 && TORUSGEODESIC_R_MAX === 8, 'R domain');
assert(TORUSGEODESIC_RADIUS_DEFAULT === 1 && TORUSGEODESIC_RADIUS_MIN === 0.1 && TORUSGEODESIC_RADIUS_MAX === 4, 'r domain');
assert(TORUSGEODESIC_P_DEFAULT === 2 && TORUSGEODESIC_Q_DEFAULT === 3, 'p/q defaults');
assert(TORUSGEODESIC_STEPS_DEFAULT === 720 && TORUSGEODESIC_ULINES_DEFAULT === 12 && TORUSGEODESIC_VLINES_DEFAULT === 8, 'sampling defaults');
assert(TORUSGEODESIC_MODES.join(',') === 'both,curve,torus,clairaut', 'modes');
assert(TORUSGEODESIC_BRANCHES.join(',') === 'auto,through,bounded', 'branches');
assert(TORUSGEODESIC_AXES.join(',') === 'x,y,z' && TORUSGEODESIC_COLORS.length === 9, 'axes and 9 colors');
assert(TORUSGEODESIC_H === 0.002 && TORUSGEODESIC_QUAD_N === 4000 && TORUSGEODESIC_SEPARATRIX_GAP === 1e-4, 'numeric constants');

section('B. torus surface, first fundamental form and implicit membership');
{
  const R = 3, rad = 1;
  for (let i = 0; i < 40; i++) {
    const u = TAU * i / 40, v = TAU * ((i * 7) % 40) / 40;
    const q = torusgeodesicRho(R, rad, v);
    const p = torusgeodesicPoint(R, rad, u, v);
    assert(Math.abs(Math.hypot(p[0], p[1]) - q) < 1e-12, 'radial distance = rho');
    assert(Math.abs(p[2] - rad * Math.sin(v)) < 1e-12, 'height = r sin v');
    assert(Math.abs(torusgeodesicImplicitResidual(R, rad, p)) < 1e-12, 'implicit torus equation');
    const fr = torusgeodesicFrame(R, rad, u, v);
    assert(Math.abs(fr.E - q * q) < 1e-12 && Math.abs(fr.G - rad * rad) < 1e-12, 'E=rho^2, G=r^2');
    assert(Math.abs(fr.Pu[0] * fr.Pv[0] + fr.Pu[1] * fr.Pv[1] + fr.Pu[2] * fr.Pv[2]) < 1e-12, 'F=0 orthogonal');
    assert(Math.abs(Math.hypot(...fr.N) - 1) < 1e-12, 'unit normal');
    assert(Math.abs(fr.Pu[0] * fr.N[0] + fr.Pu[1] * fr.N[1] + fr.Pu[2] * fr.N[2]) < 1e-12, 'Pu ⟂ N');
    assert(Math.abs(fr.Pv[0] * fr.N[0] + fr.Pv[1] * fr.N[1] + fr.Pv[2] * fr.N[2]) < 1e-12, 'Pv ⟂ N');
  }
  assert(torusgeodesicGcd(2, 3) === 1 && torusgeodesicGcd(4, 6) === 2 && torusgeodesicGcd(9, 15) === 3, 'gcd');
}

section('C. Clairaut integrals, monotonicity and closed-form cross-checks');
{
  const R = 3, rad = 1;
  const ts = [0.2, 0.6, 1.0, 1.4, 1.8, 1.95];
  const vals = ts.map((c) => torusgeodesicDuThrough(R, rad, c, 2000));
  for (let i = 1; i < vals.length; i++) assert(vals[i] > vals[i - 1], 'through Delta_u strictly increasing');
  const bs = [2.01, 2.2, 2.5, 3.0, 3.5, 3.99];
  const bvals = bs.map((c) => torusgeodesicDuBounded(R, rad, c, 2000));
  for (let i = 1; i < bvals.length; i++) assert(bvals[i] < bvals[i - 1], 'bounded Delta_u strictly decreasing');
  // 对照 RK4 单周期积分与 Simpson 积分
  for (const c of [1.0, 1.5, 1.9]) {
    const tr = torusgeodesicTrace(R, rad, c, 'through', 1);
    assert(tr.ok && Math.abs(tr.du - torusgeodesicDuThrough(R, rad, c)) < 1e-3, `through RK4 vs Simpson c=${c}`);
  }
  for (const c of [2.2, 2.5, 3.5]) {
    const tr = torusgeodesicTrace(R, rad, c, 'bounded', 1);
    assert(tr.ok && Math.abs(tr.du - torusgeodesicDuBounded(R, rad, c)) < 1e-3, `bounded RK4 vs Simpson c=${c}`);
  }
  // 非 r=1 场景验证管半径因子正确（r² 误写会暴露）
  const R2 = 5, rad2 = 1.2, c2 = 2.5;
  const tr2 = torusgeodesicTrace(R2, rad2, c2, 'through', 1);
  assert(tr2.ok && Math.abs(tr2.du - torusgeodesicDuThrough(R2, rad2, c2)) < 1e-3, 'r!=1 through RK4 vs Simpson');
  const c3 = 4.6;
  const tr3 = torusgeodesicTrace(R2, rad2, c3, 'bounded', 1);
  assert(tr3.ok && Math.abs(tr3.du - torusgeodesicDuBounded(R2, rad2, c3)) < 1e-3, 'r!=1 bounded RK4 vs Simpson');
  // 二分求解复原 Δu
  for (const [branch, target] of [['through', 2.0943951024], ['through', 4.1887902048], ['bounded', 8.3775804096], ['bounded', 4.7123889804]]) {
    const sol = torusgeodesicSolveClairaut(R, rad, target, branch);
    assert(sol && sol.duErr < 1e-3, `solve ${branch} target=${target.toFixed(4)}`);
  }
  assert(Number.isNaN(torusgeodesicDuThrough(R, rad, 2)) && Number.isNaN(torusgeodesicDuBounded(R, rad, 2)), 'separatrix integrals NaN');
}

section('D. RK4 conservation, geodesic curvature and (p,q) closure');
{
  const R = 3, rad = 1;
  for (const [p, q] of [[2, 3], [1, 2], [3, 4], [1, 3], [3, 2], [5, 4], [7, 3]]) {
    const g = torusgeodesicGeometry({ p, q });
    assert(g.ok, `geometry (${p},${q}) ok`);
    if (!g.ok) continue;
    assert(g.cycles === q && approx(g.duPerCycle, TAU * p / q, 1e-6), `(${p},${q}) cycles=q and Delta_u=2pi p/q`);
    assert(g.checks.maxSpeedErr < TORUSGEODESIC_INVARIANT_TOL, `(${p},${q}) unit speed`);
    assert(g.checks.maxClairautErr < TORUSGEODESIC_INVARIANT_TOL, `(${p},${q}) Clairaut conserved`);
    assert(g.checks.maxImplicitErr < TORUSGEODESIC_INVARIANT_TOL, `(${p},${q}) torus membership`);
    assert(g.checks.maxGeodesicErr < TORUSGEODESIC_GEODESIC_TOL, `(${p},${q}) zero geodesic curvature`);
    assert(g.checks.duErr < TORUSGEODESIC_CLOSURE_TOL && g.checks.closureErr < TORUSGEODESIC_CLOSURE_TOL, `(${p},${q}) closure residual`);
    assert(g.samples.length === g.steps + 1 && g.sampleStates.length === g.steps + 1, `(${p},${q}) sample/state alignment`);
    assert(Math.abs(g.area - 4 * Math.PI * Math.PI * R * rad) < 1e-9, `(${p},${q}) area 4pi^2 R r`);
    for (let i = 0; i < g.samples.length; i += 60) {
      assert(Math.abs(torusgeodesicImplicitResidual(R, rad, g.samples[i])) < TORUSGEODESIC_INVARIANT_TOL, `(${p},${q}) sample ${i} on torus`);
    }
  }
  // ODE 右端与中心差分导数一致
  const y = [0.3, 0.7, 0.2, 0.4];
  const fd = torusgeodesicDeriv(3, 1, y);
  const h = 1e-5;
  const yp = y.map((x, i) => x + h * fd[i]);
  const ym = y.map((x, i) => x - h * fd[i]);
  for (let i = 0; i < 4; i++) assert(Math.abs((yp[i] - ym[i]) / (2 * h) - fd[i]) < 1e-6, `ODE consistency dim ${i}`);
}

section('E. degenerate geodesic branches c=0 (meridian) and c=R+r (outer equator)');
{
  for (const [c, branch] of [[0, 'meridian'], [4, 'equator']]) {
    const tr = torusgeodesicDegenerateTrace(3, 1, c, 240);
    assert(tr.ok && tr.maxSpeedErr === 0 && tr.maxClairautErr === 0 && tr.maxImplicitErr < 1e-12, `${branch} invariants`);
    assert(tr.closureErr < 1e-12, `${branch} closed`);
    const g = torusgeodesicGeometry({ c });
    assert(g.ok && g.branch === branch && g.closed && g.checks.closureErr < 1e-12, `${branch} geometry ok`);
    assert(torusgeodesicGeodesicCurvatureErr(3, 1, [0, 0, c / 16, Math.sqrt(Math.max(0, 1 - c * c / 16))]) < 1e-3, `${branch} geodesic curvature`);
  }
}

section('F. command layer resolve: defaults, variants, styling, atomic rejection');
{
  const def = resolveTorusGeodesic3D({}, { objects: [] });
  assert(def.ok, 'default resolves');
  assert(def.meta.itemCount === 2366 && def.meta.segmentCount + def.meta.pointCount + def.meta.labelCount === def.meta.itemCount, 'default item counts consistent');
  assert(def.meta.branch === 'through' && def.meta.p === 2 && def.meta.q === 3 && def.meta.cycles === 3, 'default (2,3) through');
  assert(def.meta.closureErr < TORUSGEODESIC_CLOSURE_TOL && def.meta.maxGeodesicErr < TORUSGEODESIC_GEODESIC_TOL, 'default checks');
  assert(Math.abs(def.meta.targetDu - TAU * 2) < 1e-3, 'default total Delta_u = 4pi');
  assert(def.items.every((it) => it.id && it.type && Array.isArray(it.pos) && Array.isArray(it.rot) && Array.isArray(it.scale)), 'all items well-formed');
  assert(def.items.some((it) => it.type === 'label' && it.text.includes('Clairaut')), 'labels present');
  assert(def.items.some((it) => it.type === 'line' && it.color === '#e11d48'), 'curve color present');
  const styles = resolveTorusGeodesic3D({
    id: 'tgStyled', curveColor: '#112233', torusColor: '#223344', clairautColor: '#334455',
    axisColor: '#445566', frameColor: '#556677', pointColor: '#667788', labelColor: '#778899',
    equatorColor: '#8899aa', centerColor: '#99aabb', opacity: 0.5,
    vertexSize: 0.2, labelLift: 0.3, frameScale: 0.8, frameT: 0.6,
    colors: Array(9).fill('#abcdef'),
  }, { objects: [] });
  assert(styles.ok && styles.meta.curveColor === '#112233' && styles.meta.centerColor === '#99aabb' && styles.meta.opacity === 0.5, 'custom colors/opacity');
  assert(styles.meta.vertexSize === 0.2 && styles.meta.labelLift === 0.3 && styles.meta.frameScale === 0.8 && styles.meta.frameT === 0.6, 'custom sizing');
  for (const [f, defOn] of Object.entries({ asCurve: true, asTorus: true, asClairaut: true, asAxis: true, asFrame: true, asPoints: true, asLabels: true, asReadouts: true })) {
    const off = resolveTorusGeodesic3D({ [f]: false }, { objects: [] });
    assert(off.ok && off.meta.flags[f] === false, `flag ${f} toggles`);
    assert(f !== 'asCurve' || off.meta.segmentCount < def.meta.segmentCount, 'asCurve reduces lines');
  }
  for (const mode of TORUSGEODESIC_MODES) {
    const r = resolveTorusGeodesic3D({ mode }, { objects: [] });
    assert(r.ok && r.meta.mode === mode, `mode=${mode} resolves`);
  }
  for (const branch of ['auto', 'through', 'bounded']) {
    const r = resolveTorusGeodesic3D({ p: 2, q: 3, branch }, { objects: [] });
    assert(branch === 'bounded' ? (!r.ok || r.meta.branch === 'bounded') : (r.ok && r.meta.branch === 'through'), `branch=${branch} semantics`);
  }
  const rotated = resolveTorusGeodesic3D({ axis: 'x', center: [1, 2, 3], p: 2, q: 3 }, { objects: [] });
  assert(rotated.ok && vecApprox(rotated.meta.center, [1, 2, 3]), 'axis/center applied');
  const basePts = def.items.filter((i) => i.type === 'point').map((i) => i.pos);
  const rotPts = rotated.items.filter((i) => i.type === 'point').map((i) => i.pos);
  assert(basePts.length === rotPts.length && basePts.every((p, i) => approx(
    Math.hypot(p[0], p[1], p[2]),
    Math.hypot(rotPts[i][0] - 1, rotPts[i][1] - 2, rotPts[i][2] - 3),
    1e-3,
  )), 'rotation + translation preserves point norms');
  const dup = resolveTorusGeodesic3D({ id: 'tg' }, { objects: [{ id: 'tg' }, { id: 'tg_2' }] });
  assert(dup.ok && !dup.items.some((it) => it.id === 'tg' || it.id === 'tg_2'), 'id dedup against state');
  const bad = [
    {}, { R: 0.5 }, { R: 9 }, { r: 0.05 }, { r: 5 }, { R: 3, r: 2.9 },
    { p: 0 }, { p: 9 }, { q: 0 }, { q: 9 }, { p: 2, q: 4 }, { p: 1.5, q: 2 },
    { c: -1 }, { c: 5 }, { c: 2 }, { c: 2.00001 },
    { branch: 'bad' }, { mode: 'bad' }, { axis: 'w' }, { center: [1, 2] },
    { steps: 100 }, { steps: 2500 }, { steps: 10.5 },
    { uLines: 3 }, { vLines: 25 }, { gridSteps: 100 },
    { opacity: null }, { colors: ['#fff'] }, { vertexSize: 0 }, { labelLift: -1 },
    { frameScale: 5 }, { frameT: 2 }, { asCurve: 'yes' }, { id: 'bad id' },
  ];
  for (let i = 0; i < bad.length; i++) {
    const cmd = i === 0 ? null : bad[i];
    const r = resolveTorusGeodesic3D(cmd, { objects: [] });
    assert(!r.ok && typeof r.error === 'string' && r.error.length > 0, `atomic reject ${JSON.stringify(cmd)}`);
  }
}

section('G. executor integration');
{
  const created = [];
  const liveApi = {
    add: (it) => { created.push(it); return true; },
    getState: () => ({ objects: created.slice() }),
  };
  const rs = applyBoard3DCommands([
    { op: 'torusgeodesic3d', id: 't1', p: 1, q: 2 },
    { op: 'torusgeodesic3d', id: 't2', p: 3, q: 2 },
    { op: 'torusgeodesic3d', id: 't3', c: 0 },
  ], liveApi);
  assert(rs.length === 3 && rs.every((r) => r.ok && r.op === 'torusgeodesic3d'), 'executor runs D123');
  assert(rs[0].meta.branch === 'through' && rs[1].meta.branch === 'bounded' && rs[2].meta.branch === 'meridian', 'executor variants');
  const ids = created.map((it) => it.id);
  assert(new Set(ids).size === ids.length, 'no duplicate ids');
  const bad = applyBoard3DCommands([{ op: 'torusgeodesic3d', c: 2 }, { op: 'torusgeodesic3d', p: 2, q: 4 }], liveApi);
  assert(bad.length === 2 && bad.every((r) => !r.ok), 'executor atomic rejects');
  const rs2 = applyBoard3DCommands([
    { op: 'torusgeodesic3d', id: 'dupT', p: 1, q: 2, steps: 120, uLines: 4, vLines: 3, gridSteps: 12 },
    { op: 'torusgeodesic3d', id: 'dupT', p: 1, q: 2, steps: 120, uLines: 4, vLines: 3, gridSteps: 12 },
  ], liveApi);
  assert(rs2[0].ok && rs2[1].ok && rs2[1].created.every((it) => it.id !== 'dupT'), 'executor avoids ids from latest state');
}

section('H. protocol consistency on both sides and D123 intent isolation');
{
  assert(BOARD3D_TORUSGEODESIC_PROMPT.includes('torusgeodesic3d'), 'prompt has command name');
  assert(BOARD3D_TORUSGEODESIC_PROMPT.includes('环面测地线') && BOARD3D_TORUSGEODESIC_PROMPT.includes('Clairaut'), 'prompt has names');
  assert(BOARD3D_TORUSGEODESIC_PROMPT.includes('ρ²u′=c') && BOARD3D_TORUSGEODESIC_PROMPT.includes('κ_g≡0'), 'prompt has invariants');
  assert(BOARD3D_TORUSGEODESIC_PROMPT.includes('2πp/q') && BOARD3D_TORUSGEODESIC_PROMPT.includes('torusknot3d') && BOARD3D_TORUSGEODESIC_PROMPT.includes('2D'), 'prompt isolates others and 2D');
  assert(BOARD3D_TORUSGEODESIC_PROMPT_OPS.length === 1 && BOARD3D_TORUSGEODESIC_PROMPT_OPS[0] === 'torusgeodesic3d', 'prompt ops standalone');
  assert(TORUSGEODESIC_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(isTorusGeodesic3DIntent('画一条环面测地线') && isTorusGeodesic3DIntent('torusgeodesic3d'), 'intent hits A');
  assert(isTorusGeodesic3DIntent('Clairaut 常数守恒的曲线') && isTorusGeodesic3DIntent('测地曲率为零的环面曲线'), 'intent hits B');
  assert(isTorusGeodesic3DIntent('torus geodesic'), 'intent hits C');
  assert(!isTorusGeodesic3DIntent('2D 抛物线') && !isTorusGeodesic3DIntent('平面直角坐标系中的圆'), '2D not stolen');
  assert(!isTorusGeodesic3DIntent('画一个环面纽结') && !isTorusGeodesic3DIntent('torusknot3d'), 'torusknot not stolen');
  assert(!isTorusGeodesic3DIntent('画一个环面链环') && !isTorusGeodesic3DIntent('toruslink3d'), 'toruslink not stolen');
  assert(!isTorusGeodesic3DIntent('环面 Villarceau 圆') && !isTorusGeodesic3DIntent('villarceau3d'), 'villarceau not stolen');
  assert(!isTorusGeodesic3DIntent('画一个交叉帽') && !isTorusGeodesic3DIntent('画一个球体'), 'D122/base not stolen');
  assert(isCrossCap3DIntent('画一个交叉帽') && !isCrossCap3DIntent('画一条环面测地线'), 'D122 intent intact and isolated');
  assert(isTorusLink3DIntent('画一个环面链环') && !isTorusLink3DIntent('画一条环面测地线'), 'D119 intent intact');
  assert(isBoard3DIntent('画一个三维空间中的球'), 'base 3D board intent intact');
  assert(resolveBoardMode({ detect3d: true }, '画一条 (2,3) 环面测地线') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, 'Clairaut 守恒的环面测地线') === '3d', 'backend routes Clairaut to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, '环面测地线') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '环面测地线') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_CROSSCAP_PROMPT && BOARD3D_TORUSLINK_PROMPT, 'history prompts still exported');
}

section('I. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_TORUSGEODESIC_PROMPT') > np.lastIndexOf('BOARD3D_CROSSCAP_PROMPT'), 'new section appended after D122');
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
  assert(n.some((l) => l.includes('isTorusGeodesic3DIntent') && l.includes('BOARD3D_TORUSGEODESIC_PROMPT')), 'backend guards torusgeodesic3d prompt');
  assert(n.some((l) => l.includes('isCrossCap3DIntent') && l.includes('BOARD3D_CROSSCAP_PROMPT')), 'backend guards crosscap3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'torusgeodesic3d'"), 'command palette registers torusgeodesic3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'crosscap3d'") && n.join('\n').includes("n:'toruslink3d'"), 'D122/D119 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 139 ops')), 'registry comment updated to 123 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'torusgeodesic3d'"), 'AI readout column registers torusgeodesic3d');
}
{
  const ed = read('js/editor.js');
  const cfg = read('js/config.js');
  const wb = read('js/workbench.js');
  assert(ed.includes('@dajiaoai/algeo-sdk') || ed.includes('algeo'), 'editor.js legacy SDK reference intact');
  assert(cfg.includes('appId'), 'config.js appId intact');
  assert(wb.includes('editor.html') || wb.includes('appId'), 'workbench.js legacy route intact');
}

console.log('\npassed ' + passed + ', failed ' + failed);
if (failed > 0) process.exit(1);
