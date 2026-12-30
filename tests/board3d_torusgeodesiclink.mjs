/**
 * Torus geodesic link (torusgeodesiclink3d · D124) headless regression.
 * Run: node tests/board3d_torusgeodesiclink.mjs
 */
import {
  BOARD3D_TORUSGEODESICLINK_PROMPT, BOARD3D_TORUSGEODESICLINK_PROMPT_OPS,
  TORUSGEODESICLINK_INTENT_RE, isTorusGeodesicLink3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_TORUSGEODESIC_PROMPT, isTorusGeodesic3DIntent,
  BOARD3D_TORUSLINK_PROMPT, isTorusLink3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_TORUSGEODESICLINK_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  TORUSGEODESICLINK_R_DEFAULT, TORUSGEODESICLINK_R_MIN, TORUSGEODESICLINK_R_MAX,
  TORUSGEODESICLINK_RADIUS_DEFAULT, TORUSGEODESICLINK_RADIUS_MIN, TORUSGEODESICLINK_RADIUS_MAX,
  TORUSGEODESICLINK_P_DEFAULT, TORUSGEODESICLINK_Q_DEFAULT,
  TORUSGEODESICLINK_D_MIN, TORUSGEODESICLINK_D_MAX,
  TORUSGEODESICLINK_STEPS_DEFAULT, TORUSGEODESICLINK_ULINES_DEFAULT, TORUSGEODESICLINK_VLINES_DEFAULT,
  TORUSGEODESICLINK_MODES, TORUSGEODESICLINK_BRANCHES, TORUSGEODESICLINK_AXES, TORUSGEODESICLINK_COLORS,
  TORUSGEODESICLINK_MIN_GAP_TOL, TORUSGEODESICLINK_LINK_SAMPLES, TORUSGEODESICLINK_PROJECTIONS,
  torusgeodesiclinkGcd, torusgeodesiclinkDecompose, torusgeodesiclinkPhase,
  torusgeodesiclinkRotateStates, torusgeodesiclinkBranchPoints, torusgeodesiclinkPolylineLength,
  torusgeodesiclinkProjectionBasis, torusgeodesiclinkMinGap, torusgeodesiclinkCrossingsAlong,
  torusgeodesiclinkLinking, torusgeodesiclinkGeometry, resolveTorusGeodesicLink3D,
} from '../js/board3d-torusgeodesiclink.js';
import { torusgeodesicPoint, torusgeodesicImplicitResidual } from '../js/board3d-torusgeodesic.js';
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
assert(BOARD3D_ALL_CMDS.length === 136 && BOARD3D_ALL_CMDS[123] === 'torusgeodesiclink3d', 'registry 124, last = torusgeodesiclink3d');
assert(BOARD3D_ALL_CMDS[122] === 'torusgeodesic3d' && BOARD3D_ALL_CMDS[121] === 'crosscap3d' && BOARD3D_ALL_CMDS[120] === 'boysurface3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_TORUSGEODESICLINK_OPS.length === 1 && BOARD3D_TORUSGEODESICLINK_OPS[0] === 'torusgeodesiclink3d', 'ops standalone');
assert(TORUSGEODESICLINK_R_DEFAULT === 3 && TORUSGEODESICLINK_R_MIN === 1 && TORUSGEODESICLINK_R_MAX === 8, 'R domain');
assert(TORUSGEODESICLINK_RADIUS_DEFAULT === 1 && TORUSGEODESICLINK_RADIUS_MIN === 0.1 && TORUSGEODESICLINK_RADIUS_MAX === 4, 'r domain');
assert(TORUSGEODESICLINK_P_DEFAULT === 4 && TORUSGEODESICLINK_Q_DEFAULT === 6 && TORUSGEODESICLINK_D_MIN === 2 && TORUSGEODESICLINK_D_MAX === 6, 'p/q/d domains');
assert(TORUSGEODESICLINK_STEPS_DEFAULT === 360 && TORUSGEODESICLINK_ULINES_DEFAULT === 12 && TORUSGEODESICLINK_VLINES_DEFAULT === 8, 'sampling defaults');
assert(TORUSGEODESICLINK_MODES.join(',') === 'both,link,torus,clairaut', 'modes');
assert(TORUSGEODESICLINK_BRANCHES.join(',') === 'through', 'only through branch (T(p,q) homotopy)');
assert(TORUSGEODESICLINK_AXES.join(',') === 'x,y,z' && TORUSGEODESICLINK_COLORS.length === 9, 'axes and 9 colors');
assert(TORUSGEODESICLINK_MIN_GAP_TOL === 1e-3 && TORUSGEODESICLINK_LINK_SAMPLES === 180 && TORUSGEODESICLINK_PROJECTIONS.length === 6, 'numeric constants');

section('B. decomposition, phase, torus frame and crossing/linking algorithms');
{
  assert(torusgeodesiclinkGcd(4, 6) === 2 && torusgeodesiclinkGcd(6, 9) === 3 && torusgeodesiclinkGcd(2, 2) === 2, 'gcd');
  const d46 = torusgeodesiclinkDecompose(4, 6);
  assert(d46.d === 2 && d46.p2 === 2 && d46.q2 === 3 && d46.linking === 6, 'T(4,6) -> d=2, (2,3), Lk=6');
  assert(d46.offsets.length === 2 && approx(d46.offsets[1], TAU / 6, 1e-12), 'T(4,6) offsets 2pi k/q');
  const d69 = torusgeodesiclinkDecompose(6, 9);
  assert(d69.d === 3 && d69.p2 === 2 && d69.q2 === 3 && d69.linking === 6 && d69.offsets.length === 3, 'T(6,9) -> d=3, (2,3), Lk=6');
  assert(approx(torusgeodesiclinkPhase(2, 9), 2 * TAU / 9, 1e-12), 'phase formula');
  // 投影基正交归一
  for (const dir of TORUSGEODESICLINK_PROJECTIONS) {
    const b = torusgeodesiclinkProjectionBasis(dir);
    assert(approx(Math.hypot(...b.dn), 1, 1e-12) && approx(Math.hypot(...b.e1), 1, 1e-12) && approx(Math.hypot(...b.e2), 1, 1e-12), 'orthonormal basis');
    assert(approx(b.dn[0] * b.e1[0] + b.dn[1] * b.e1[1] + b.dn[2] * b.e1[2], 0, 1e-12), 'dn ⟂ e1');
    assert(approx(b.e1[0] * b.e2[0] + b.e1[1] * b.e2[1] + b.e1[2] * b.e2[2], 0, 1e-12), 'e1 ⟂ e2');
  }
  // 环面点归属与旋转等距
  for (let i = 0; i < 20; i++) {
    const u = TAU * i / 20, v = TAU * ((i * 3) % 20) / 20;
    const p = torusgeodesicPoint(3, 1, u, v);
    assert(Math.abs(torusgeodesicImplicitResidual(3, 1, p)) < 1e-12, 'point on torus');
    const pr = torusgeodesicPoint(3, 1, u + 0.7, v);
    assert(Math.hypot(p[0] * Math.cos(0.7) - p[1] * Math.sin(0.7) - pr[0], p[0] * Math.sin(0.7) + p[1] * Math.cos(0.7) - pr[1], p[2] - pr[2]) < 1e-12, 'u shift = rotation about z');
  }
  // 与 toruslink3d 参数化分支的环绕数交叉对照（T(4,6) 与 T(6,9)）
  for (const [p, q, d, p2, q2] of [[4, 6, 2, 2, 3], [6, 9, 3, 2, 3]]) {
    const n = 240;
    // 直接由环面参数生成，确保与 D124 相位一致
    const param = (shiftU, shiftV) => {
      const out = [];
      for (let i = 0; i <= n; i++) {
        const u = TAU * i / n, th = p2 * u + shiftU, ph = q2 * u + shiftV;
        const rho = 3 + Math.cos(ph);
        out.push([rho * Math.cos(th), rho * Math.sin(th), Math.sin(ph)]);
      }
      return out;
    };
    const A = param(0, 0);
    const B = param(TAU / q, 0);
    assert(Math.abs(torusgeodesiclinkLinking(A, B)) === p2 * q2, `T(${p},${q}) phase u=2pi/q linking p'q'`);
    const Bphi = param(0, TAU / p);
    assert(Math.abs(torusgeodesiclinkLinking(A, Bphi)) === p2 * q2, `T(${p},${q}) phase v=2pi/p linking p'q'`);
    assert(torusgeodesiclinkMinGap(A, B).minGap > 0, `T(${p},${q}) phases disjoint`);
    assert(d >= 2, 'decomposition d>=2');
  }
}

section('C. closed through-type geodesic link invariants across (p,q) matrix');
{
  let okCombos = 0, rejCombos = 0;
  for (let p = 2; p <= 12; p++) {
    for (let q = 2; q <= 12; q++) {
      const g = torusgeodesiclinkGeometry({ p, q });
      if (!g.ok) {
        rejCombos++;
        assert(typeof g.error === 'string' && g.error.length > 0, `reject (${p},${q}) atomic`);
        continue;
      }
      okCombos++;
      assert(g.d === torusgeodesiclinkGcd(p, q) && g.d >= 2, `(${p},${q}) d=gcd`);
      assert(g.p2 * g.d === p && g.q2 * g.d === q && torusgeodesiclinkGcd(g.p2, g.q2) === 1, `(${p},${q}) coprime reduced`);
      assert(g.branches.length === g.d && g.cycles === g.q2, `(${p},${q}) branch count & cycles`);
      assert(approx(g.duPerCycle, TAU * p / q, 1e-6) && approx(g.targetDu, TAU * g.p2, 1e-6), `(${p},${q}) DU targets`);
      assert(g.checks.maxSpeedErr < 1e-4 && g.checks.maxClairautErr < 1e-4, `(${p},${q}) unit speed & Clairaut`);
      assert(g.checks.maxImplicitErr < 1e-4 && g.checks.maxGeodesicErr < 2e-3, `(${p},${q}) torus & geodesic curvature`);
      assert(g.checks.duErr < 2e-2 && g.checks.closureErr < 2e-2, `(${p},${q}) closure`);
      assert(g.minGap > TORUSGEODESICLINK_MIN_GAP_TOL, `(${p},${q}) disjoint branches`);
      assert(g.linkingPairs.every((x) => Number.isInteger(x.linking) && Math.abs(x.linking) === g.linking), `(${p},${q}) pairwise linking = p'q'`);
      assert(g.lengthSpread <= 1e-6 && g.totalLength > 0, `(${p},${q}) equal branch lengths`);
      assert(g.area > 0 && g.rhoMin === 2 && g.rhoMax === 4 && g.vm === null, `(${p},${q}) through branch meta`);
      assert(g.branches.every((b) => b.closureErr < 2e-2 && b.points.length === g.steps + 1), `(${p},${q}) branch samples`);
    }
  }
  assert(okCombos === 26 && rejCombos === 95, `121 (p,q) matrix: 26 ok / 95 atomic rejected (got ${okCombos}/${rejCombos})`);
}

section('D. command layer resolve: defaults, variants, styling, atomic rejection');
{
  const def = resolveTorusGeodesicLink3D({}, { objects: [] });
  assert(def.ok, 'default resolves');
  assert(def.meta.itemCount === 2368 && def.meta.segmentCount + def.meta.pointCount + def.meta.labelCount === def.meta.itemCount, 'default item counts consistent');
  assert(def.meta.d === 2 && def.meta.p === 4 && def.meta.q === 6 && def.meta.linking === 6 && def.meta.branch === 'through', 'default (4,6) through link');
  assert(def.meta.closureErr < 2e-2 && def.meta.maxGeodesicErr < 2e-3 && def.meta.minGap > 1e-3, 'default checks');
  assert(def.items.every((it) => it.id && it.type && Array.isArray(it.pos) && Array.isArray(it.rot) && Array.isArray(it.scale)), 'all items well-formed');
  assert(def.items.some((it) => it.type === 'label' && it.text.includes('环绕数')), 'labels present');
  assert(def.items.some((it) => it.type === 'line' && it.color === '#2563eb'), 'branch color present');
  const styles = resolveTorusGeodesicLink3D({
    id: 'tglStyled', linkColor: '#112233', torusColor: '#223344', clairautColor: '#334455',
    axisColor: '#445566', frameColor: '#556677', pointColor: '#667788', labelColor: '#778899',
    equatorColor: '#8899aa', centerColor: '#99aabb', opacity: 0.5,
    vertexSize: 0.2, labelLift: 0.3, frameScale: 0.8, frameT: 0.6,
    colors: Array(9).fill('#abcdef'),
  }, { objects: [] });
  assert(styles.ok && styles.meta.linkColor === '#112233' && styles.meta.centerColor === '#99aabb' && styles.meta.opacity === 0.5, 'custom colors/opacity');
  assert(styles.meta.vertexSize === 0.2 && styles.meta.labelLift === 0.3 && styles.meta.frameScale === 0.8 && styles.meta.frameT === 0.6, 'custom sizing');
  for (const [f, defOn] of Object.entries({ asLink: true, asTorus: true, asClairaut: true, asAxis: true, asFrame: true, asPoints: true, asLabels: true, asReadouts: true })) {
    const off = resolveTorusGeodesicLink3D({ [f]: false }, { objects: [] });
    assert(off.ok && off.meta.flags[f] === false, `flag ${f} toggles`);
    assert(f !== 'asLink' || off.meta.segmentCount < def.meta.segmentCount, 'asLink reduces lines');
  }
  for (const mode of TORUSGEODESICLINK_MODES) {
    const r = resolveTorusGeodesicLink3D({ mode }, { objects: [] });
    assert(r.ok && r.meta.mode === mode, `mode=${mode} resolves`);
  }
  const rotated = resolveTorusGeodesicLink3D({ axis: 'x', center: [1, 2, 3] }, { objects: [] });
  assert(rotated.ok && vecApprox(rotated.meta.center, [1, 2, 3]), 'axis/center applied');
  const basePts = def.items.filter((i) => i.type === 'point').map((i) => i.pos);
  const rotPts = rotated.items.filter((i) => i.type === 'point').map((i) => i.pos);
  assert(basePts.length === rotPts.length && basePts.every((p, i) => approx(
    Math.hypot(p[0], p[1], p[2]),
    Math.hypot(rotPts[i][0] - 1, rotPts[i][1] - 2, rotPts[i][2] - 3),
    1e-3,
  )), 'rotation + translation preserves point norms');
  const dup = resolveTorusGeodesicLink3D({ id: 'tgl' }, { objects: [{ id: 'tgl' }, { id: 'tgl_2' }] });
  assert(dup.ok && !dup.items.some((it) => it.id === 'tgl' || it.id === 'tgl_2'), 'id dedup against state');
  const bad = [
    null, [], { R: 0.5 }, { R: 9 }, { r: 0.05 }, { r: 5 }, { R: 3, r: 2.9 },
    { p: 1 }, { p: 13 }, { q: 1 }, { q: 13 }, { p: 2, q: 3 }, { p: 4, q: 5 },
    { p: 1.5, q: 4 }, { p: 6, q: 4 }, { branch: 'bounded' }, { branch: 'auto' },
    { branch: 'bad' }, { mode: 'bad' }, { axis: 'w' }, { center: [1, 2] },
    { steps: 100 }, { steps: 1300 }, { steps: 10.5 },
    { uLines: 3 }, { vLines: 25 }, { gridSteps: 100 },
    { opacity: null }, { colors: ['#fff'] }, { vertexSize: 0 }, { labelLift: -1 },
    { frameScale: 5 }, { frameT: 2 }, { asLink: 'yes' }, { id: 'bad id' },
  ];
  for (let i = 0; i < bad.length; i++) {
    const r = resolveTorusGeodesicLink3D(bad[i], { objects: [] });
    assert(!r.ok && typeof r.error === 'string' && r.error.length > 0, `atomic reject ${JSON.stringify(bad[i])}`);
  }
}

section('E. executor integration');
{
  const created = [];
  const liveApi = {
    add: (it) => { created.push(it); return true; },
    getState: () => ({ objects: created.slice() }),
  };
  const rs = applyBoard3DCommands([
    { op: 'torusgeodesiclink3d', id: 't1', p: 2, q: 2 },
    { op: 'torusgeodesiclink3d', id: 't2', p: 6, q: 9 },
    { op: 'torusgeodesiclink3d', id: 't3', p: 4, q: 8, mode: 'link' },
  ], liveApi);
  assert(rs.length === 3 && rs.every((r) => r.ok && r.op === 'torusgeodesiclink3d'), 'executor runs D124');
  assert(rs[0].meta.d === 2 && rs[0].meta.linking === 1 && rs[1].meta.d === 3 && rs[1].meta.linking === 6, 'executor variants');
  const ids = created.map((it) => it.id);
  assert(new Set(ids).size === ids.length, 'no duplicate ids');
  const bad = applyBoard3DCommands([
    { op: 'torusgeodesiclink3d', p: 2, q: 3 },
    { op: 'torusgeodesiclink3d', branch: 'bounded' },
  ], liveApi);
  assert(bad.length === 2 && bad.every((r) => !r.ok), 'executor atomic rejects');
  const rs2 = applyBoard3DCommands([
    { op: 'torusgeodesiclink3d', id: 'dupT', p: 2, q: 2, steps: 120, uLines: 4, vLines: 3, gridSteps: 12 },
    { op: 'torusgeodesiclink3d', id: 'dupT', p: 2, q: 2, steps: 120, uLines: 4, vLines: 3, gridSteps: 12 },
  ], liveApi);
  assert(rs2[0].ok && rs2[1].ok && rs2[1].created.every((it) => it.id !== 'dupT'), 'executor avoids ids from latest state');
}

section('F. protocol consistency on both sides and D124 intent isolation');
{
  assert(BOARD3D_TORUSGEODESICLINK_PROMPT.includes('torusgeodesiclink3d'), 'prompt has command name');
  assert(BOARD3D_TORUSGEODESICLINK_PROMPT.includes('环面测地线链环') && BOARD3D_TORUSGEODESICLINK_PROMPT.includes('Clairaut'), 'prompt has names');
  assert(BOARD3D_TORUSGEODESICLINK_PROMPT.includes('|Lk|=p′q′') && BOARD3D_TORUSGEODESICLINK_PROMPT.includes('κ_g≡0'), 'prompt has invariants');
  assert(BOARD3D_TORUSGEODESICLINK_PROMPT.includes('torusgeodesic3d') && BOARD3D_TORUSGEODESICLINK_PROMPT.includes('toruslink3d') && BOARD3D_TORUSGEODESICLINK_PROMPT.includes('2D'), 'prompt isolates others and 2D');
  assert(BOARD3D_TORUSGEODESICLINK_PROMPT_OPS.length === 1 && BOARD3D_TORUSGEODESICLINK_PROMPT_OPS[0] === 'torusgeodesiclink3d', 'prompt ops standalone');
  assert(TORUSGEODESICLINK_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(isTorusGeodesicLink3DIntent('画一个环面测地线链环') && isTorusGeodesicLink3DIntent('torusgeodesiclink3d'), 'intent hits A');
  assert(isTorusGeodesicLink3DIntent('测地线链环 T(4,6)') && isTorusGeodesicLink3DIntent('多分支环面测地线'), 'intent hits B');
  assert(isTorusGeodesicLink3DIntent('torus geodesic link'), 'intent hits C');
  assert(!isTorusGeodesicLink3DIntent('2D 抛物线') && !isTorusGeodesicLink3DIntent('平面直角坐标系中的圆'), '2D not stolen');
  assert(!isTorusGeodesicLink3DIntent('画一个环面链环') && !isTorusGeodesicLink3DIntent('toruslink3d'), 'toruslink not stolen');
  assert(!isTorusGeodesicLink3DIntent('画一条环面测地线') && !isTorusGeodesicLink3DIntent('torusgeodesic3d'), 'single geodesic not stolen');
  assert(!isTorusGeodesicLink3DIntent('环面纽结') && !isTorusGeodesicLink3DIntent('Villarceau 圆'), 'other torus ops not stolen');
  assert(!isTorusGeodesicLink3DIntent('画一个交叉帽') && !isTorusGeodesicLink3DIntent('画一个球体'), 'D122/base not stolen');
  assert(isTorusGeodesic3DIntent('画一条环面测地线') && !isTorusGeodesic3DIntent('画一个交叉帽'), 'D123 intent intact');
  assert(isTorusLink3DIntent('画一个环面链环') && !isTorusLink3DIntent('画一个交叉帽'), 'D119 intent intact');
  assert(isBoard3DIntent('画一个三维空间中的球'), 'base 3D board intent intact');
  assert(resolveBoardMode({ detect3d: true }, '画一个 T(4,6) 环面测地线链环') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, 'torus geodesic link') === '3d', 'backend routes English to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, '环面测地线链环') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '环面测地线链环') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_TORUSGEODESIC_PROMPT && BOARD3D_TORUSLINK_PROMPT, 'history prompts still exported');
}

section('G. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_TORUSGEODESICLINK_PROMPT') > np.lastIndexOf('BOARD3D_TORUSGEODESIC_PROMPT'), 'new section appended after D123');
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
  assert(n.some((l) => l.includes('isTorusGeodesicLink3DIntent') && l.includes('BOARD3D_TORUSGEODESICLINK_PROMPT')), 'backend guards torusgeodesiclink3d prompt');
  assert(n.some((l) => l.includes('isTorusGeodesic3DIntent') && l.includes('BOARD3D_TORUSGEODESIC_PROMPT')), 'backend guards torusgeodesic3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'torusgeodesiclink3d'"), 'command palette registers torusgeodesiclink3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'torusgeodesic3d'") && n.join('\n').includes("n:'crosscap3d'"), 'D123/D122 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 136 ops')), 'registry comment updated to 124 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'torusgeodesiclink3d'"), 'AI readout column registers torusgeodesiclink3d');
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
