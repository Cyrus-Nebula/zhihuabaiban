/**
 * Whitney umbrella (whitneyumbrella3d · D125) headless regression.
 * Run: node tests/board3d_whitney.mjs
 */
import {
  BOARD3D_WHITNEY_PROMPT, BOARD3D_WHITNEY_PROMPT_OPS,
  WHITNEY_INTENT_RE, isWhitneyUmbrella3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_CROSSCAP_PROMPT, isCrossCap3DIntent,
  BOARD3D_BOY_PROMPT, isBoy3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_WHITNEY_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  WHITNEY_A_DEFAULT, WHITNEY_A_MIN, WHITNEY_A_MAX,
  WHITNEY_URANGE_DEFAULT, WHITNEY_URANGE_MIN, WHITNEY_URANGE_MAX,
  WHITNEY_VRANGE_DEFAULT, WHITNEY_VRANGE_MIN, WHITNEY_VRANGE_MAX,
  WHITNEY_ULINES_DEFAULT, WHITNEY_ULINES_MIN, WHITNEY_ULINES_MAX,
  WHITNEY_VLINES_DEFAULT, WHITNEY_VLINES_MIN, WHITNEY_VLINES_MAX,
  WHITNEY_USTEPS_DEFAULT, WHITNEY_USTEPS_MIN, WHITNEY_USTEPS_MAX,
  WHITNEY_VSTEPS_DEFAULT, WHITNEY_VSTEPS_MIN, WHITNEY_VSTEPS_MAX,
  WHITNEY_SECTION_COUNT_DEFAULT, WHITNEY_SECTION_COUNT_MIN, WHITNEY_SECTION_COUNT_MAX,
  WHITNEY_QUAD_LO, WHITNEY_QUAD_HI, WHITNEY_DIFF_H,
  WHITNEY_CHECK_U, WHITNEY_CHECK_V, WHITNEY_REGULAR_TOL, WHITNEY_PINCH_TOL,
  WHITNEY_IMPLICIT_TOL, WHITNEY_CURV_TOL, WHITNEY_AREA_TOL,
  WHITNEY_MODE_DEFAULT, WHITNEY_MODES, WHITNEY_AXES, WHITNEY_COLORS,
  WHITNEY_VERTEX_SIZE_DEFAULT, WHITNEY_VERTEX_SIZE_MIN, WHITNEY_VERTEX_SIZE_MAX,
  WHITNEY_LABEL_LIFT_DEFAULT, WHITNEY_FRAME_U_DEFAULT, WHITNEY_FRAME_V_DEFAULT,
  WHITNEY_FRAME_SCALE_DEFAULT, WHITNEY_FRAME_SCALE_MIN, WHITNEY_FRAME_SCALE_MAX,
  whitneyPoint, whitneyPartialU, whitneyPartialV, whitneyNormalVec,
  whitneyTangentRank, whitneyNormal, whitneyImplicitResidual,
  whitneyDoubleLinePairResidual, whitneyDoubleAngle, whitneyCurvature,
  whitneyCurvatureFD, whitneySectionSpec, whitneySectionPoint,
  whitneyMidpointArea, whitneyRichardsonArea, whitneyGeometry, resolveWhitneyUmbrella3D,
} from '../js/board3d-whitney.js';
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
assert(BOARD3D_ALL_CMDS.length === 126 && BOARD3D_ALL_CMDS[124] === 'whitneyumbrella3d', 'registry 125, last = whitneyumbrella3d');
assert(BOARD3D_ALL_CMDS[123] === 'torusgeodesiclink3d' && BOARD3D_ALL_CMDS[122] === 'torusgeodesic3d' && BOARD3D_ALL_CMDS[121] === 'crosscap3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_WHITNEY_OPS.length === 1 && BOARD3D_WHITNEY_OPS[0] === 'whitneyumbrella3d', 'ops standalone');
assert(WHITNEY_A_DEFAULT === 1 && WHITNEY_A_MIN === 0.2 && WHITNEY_A_MAX === 5, 'a domain');
assert(WHITNEY_URANGE_DEFAULT === 1.6 && WHITNEY_URANGE_MIN === 0.5 && WHITNEY_URANGE_MAX === 4, 'uRange domain');
assert(WHITNEY_VRANGE_DEFAULT === 1.4 && WHITNEY_VRANGE_MIN === 0.3 && WHITNEY_VRANGE_MAX === 3, 'vRange domain');
assert(WHITNEY_ULINES_DEFAULT === 9 && WHITNEY_ULINES_MIN === 3 && WHITNEY_ULINES_MAX === 30, 'uLines domain');
assert(WHITNEY_VLINES_DEFAULT === 9 && WHITNEY_VLINES_MIN === 3 && WHITNEY_VLINES_MAX === 30, 'vLines domain');
assert(WHITNEY_USTEPS_DEFAULT === 24 && WHITNEY_USTEPS_MIN === 8 && WHITNEY_USTEPS_MAX === 72, 'uSteps domain');
assert(WHITNEY_VSTEPS_DEFAULT === 24 && WHITNEY_VSTEPS_MIN === 8 && WHITNEY_VSTEPS_MAX === 72, 'vSteps domain');
assert(WHITNEY_SECTION_COUNT_DEFAULT === 4 && WHITNEY_SECTION_COUNT_MIN === 1 && WHITNEY_SECTION_COUNT_MAX === 12, 'sectionCount domain');
assert(WHITNEY_MODE_DEFAULT === 'both' && WHITNEY_MODES.join(',') === 'both,surface,sections,singular', 'modes');
assert(WHITNEY_AXES.join(',') === 'x,y,z' && WHITNEY_COLORS.length === 9, 'axes and 9 colors');
assert(WHITNEY_VERTEX_SIZE_DEFAULT === 0.09 && WHITNEY_VERTEX_SIZE_MIN === 0.01 && WHITNEY_VERTEX_SIZE_MAX === 1, 'vertexSize domain');
assert(WHITNEY_LABEL_LIFT_DEFAULT === 0.15 && WHITNEY_FRAME_U_DEFAULT === 0.65 && WHITNEY_FRAME_V_DEFAULT === 0.55, 'frame defaults');
assert(WHITNEY_FRAME_SCALE_DEFAULT === 0.4 && WHITNEY_FRAME_SCALE_MIN === 0.1 && WHITNEY_FRAME_SCALE_MAX === 2, 'frameScale domain');
assert(WHITNEY_QUAD_LO === 128 && WHITNEY_QUAD_HI === 256 && WHITNEY_DIFF_H === 1e-4, 'quadrature constants');
assert(WHITNEY_CHECK_U === 8 && WHITNEY_CHECK_V === 6 && WHITNEY_REGULAR_TOL === 0.05, 'check constants');
assert(WHITNEY_PINCH_TOL === 1e-9 && WHITNEY_IMPLICIT_TOL === 1e-9 && WHITNEY_CURV_TOL === 2e-3 && WHITNEY_AREA_TOL === 5e-4, 'tolerances');

section('B. parametrization, implicit cubic, double half-line and unique pinch');
{
  for (const a of [0.2, 0.5, 1, 1.7, 3, 5]) {
    for (let i = -8; i <= 8; i++) {
      const u = 1.6 * i / 8;
      for (let j = -6; j <= 6; j++) {
        const v = 1.4 * j / 6;
        const p = whitneyPoint(a, u, v);
        assert(vecApprox(p, [a * u, a * u * v, a * v * v], 1e-12), `param a=${a} u=${u} v=${v}`);
        assert(Math.abs(whitneyImplicitResidual(a, p)) < 1e-12, `implicit a=${a} u=${u} v=${v}`);
        const pu = whitneyPartialU(a, u, v);
        const pv = whitneyPartialV(a, u, v);
        const nv = whitneyNormalVec(a, u, v);
        assert(vecApprox(nv, [
          pu[1] * pv[2] - pu[2] * pv[1],
          pu[2] * pv[0] - pu[0] * pv[2],
          pu[0] * pv[1] - pu[1] * pv[0],
        ], 1e-12), `normal cross a=${a} u=${u} v=${v}`);
        assert(approx(whitneyTangentRank(u, v), Math.hypot(...nv) / (a * a), 1e-12), `rank norm a=${a} u=${u} v=${v}`);
        if (u !== 0 || v !== 0) {
          const n = whitneyNormal(a, u, v);
          assert(approx(Math.hypot(...n), 1, 1e-12), `unit normal a=${a} u=${u} v=${v}`);
          assert(Math.abs(n[0] * pu[0] + n[1] * pu[1] + n[2] * pu[2]) < 1e-12, `n ⟂ r_u a=${a} u=${u} v=${v}`);
          assert(Math.abs(n[0] * pv[0] + n[1] * pv[1] + n[2] * pv[2]) < 1e-12, `n ⟂ r_v a=${a} u=${u} v=${v}`);
        }
      }
    }
  }
  assert(whitneyTangentRank(0, 0) === 0 && vecApprox(whitneyNormalVec(1, 0, 0), [0, 0, 0], 1e-15), 'unique pinch at origin');
  assert(vecApprox(whitneyNormal(1, 0, 0), [0, 0, 0], 1e-15), 'normal undefined at pinch');
  for (let j = 1; j <= 20; j++) {
    const v = 1.4 * j / 20;
    assert(vecApprox(whitneyPoint(1, 0, v), whitneyPoint(1, 0, -v), 1e-15), `double line pair v=${v}`);
    assert(whitneyDoubleLinePairResidual(1, v) === 0, `double pair residual v=${v}`);
    assert(approx(whitneyTangentRank(0, v), 2 * v * Math.sqrt(1 + v * v), 1e-12), `double line regular rank v=${v}`);
    const angle = whitneyDoubleAngle(v);
    assert(approx(Math.cos(angle), (v * v - 1) / (v * v + 1), 1e-12), `two-sheet angle cos v=${v}`);
    assert(approx(angle, 2 * Math.atan(1 / v), 1e-12), `two-sheet angle formula v=${v}`);
  }
  assert(approx(whitneyDoubleAngle(1), Math.PI / 2, 1e-12), 'v=1 two sheets orthogonal');
  // 非 u=0 无自交：两个不同参数像不同
  let distinct = 0;
  for (let i = -5; i <= 5; i++) {
    for (let j = -4; j <= 4; j++) {
      const u = 0.3 * i, v = 0.25 * j;
      if (u === 0) continue;
      for (let i2 = -5; i2 <= 5; i2++) {
        for (let j2 = -4; j2 <= 4; j2++) {
          const u2 = 0.3 * i2, v2 = 0.25 * j2;
          if (u === u2 && v === v2) continue;
          const p1 = whitneyPoint(1, u, v), p2 = whitneyPoint(1, u2, v2);
          if (Math.hypot(p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]) < 1e-9) distinct++;
        }
      }
    }
  }
  assert(distinct === 0, 'no extra self-intersections off u=0');
}

section('C. fundamental forms, analytic vs FD curvature and sections');
{
  for (const a of [0.5, 1, 2.5]) {
    for (let i = -6; i <= 6; i++) {
      const u = 1.2 * i / 6;
      for (let j = -5; j <= 5; j++) {
        const v = 1.1 * j / 5;
        if (Math.abs(u) < 0.2 && Math.abs(v) < 0.2) continue;
        const an = whitneyCurvature(a, u, v);
        const fd = whitneyCurvatureFD(a, u, v);
        assert(an.K <= 1e-14, `K<=0 a=${a} u=${u} v=${v}`);
        assert(Math.abs(an.K - fd.K) * a * a < 1e-4, `K FD a=${a} u=${u} v=${v}`);
        assert(Math.abs(an.H - fd.H) * a < 1e-4, `H FD a=${a} u=${u} v=${v}`);
        const lam = whitneyTangentRank(u, v);
        assert(approx(fd.E / (a * a), 1 + v * v, 1e-6), `E a=${a} u=${u} v=${v}`);
        assert(approx(fd.F / (a * a), u * v, 1e-6), `F a=${a} u=${u} v=${v}`);
        assert(approx(fd.G / (a * a), u * u + 4 * v * v, 1e-6), `G a=${a} u=${u} v=${v}`);
        assert(approx(fd.E * fd.G - fd.F * fd.F, a * a * a * a * lam * lam, 1e-6), `EG-F² a=${a} u=${u} v=${v}`);
        assert(Math.abs(fd.e) / a < 1e-6, `e=0 a=${a} u=${u} v=${v}`);
        const disc = an.H * an.H - an.K;
        assert(disc >= -1e-12, `H²-K>=0 a=${a} u=${u} v=${v}`);
      }
    }
  }
  for (const a of [0.5, 1, 2]) {
    for (let k = 1; k <= 8; k++) {
      const c = a * 1.4 * 1.4 * k / 9;
      const sp = whitneySectionSpec(a, c);
      assert(approx(sp.slope, Math.sqrt(c / a), 1e-12), `section slope a=${a} c=${c}`);
      assert(approx(sp.angle, 2 * Math.atan(Math.sqrt(c / a)), 1e-12), `section angle a=${a} c=${c}`);
      assert(sp.orthogonal === (Math.abs(c - a) < 1e-9), `orthogonal iff c=a a=${a} c=${c}`);
      for (const side of [-1, 1]) {
        for (const x of [-a * 1.6, -a * 0.5, 0, a * 0.5, a * 1.6]) {
          const p = whitneySectionPoint(a, c, x, side);
          assert(approx(p[2], c, 1e-12), `section z=c a=${a} c=${c}`);
          assert(Math.abs(whitneyImplicitResidual(a, p)) < 1e-12, `section implicit a=${a} c=${c} x=${x}`);
        }
      }
    }
    assert(whitneySectionSpec(a, a).orthogonal, `z=a orthogonal a=${a}`);
  }
}

section('D. area quadrature and Richardson convergence');
{
  for (const a of [0.5, 1, 2, 3]) {
    const ar = whitneyRichardsonArea(a, 1.6, 1.4);
    assert(ar.high > ar.low && ar.low > 0, `monotone area a=${a}`);
    assert(ar.diff / ar.high < WHITNEY_AREA_TOL, `area convergence a=${a}`);
    assert(approx(ar.richardson, ar.high, ar.diff), `Richardson close a=${a}`);
    assert(approx(ar.high / (a * a), whitneyRichardsonArea(1, 1.6, 1.4).high, 1e-9), `area scales a² a=${a}`);
    const quad1 = whitneyMidpointArea(a, 1.6, 1.4, 64, 64);
    const quad2 = whitneyMidpointArea(a, 1.6, 1.4, 128, 128);
    const quad3 = whitneyMidpointArea(a, 1.6, 1.4, 256, 256);
    assert(quad1 < quad2 && quad2 < quad3, `quadrature monotone refinement a=${a}`);
  }
  const g = whitneyGeometry({});
  assert(g.ok && approx(g.area, 20.042164, 1e-4), 'default area ≈20.042164');
}

section('E. pure geometry solution and atomic dirty-input rejection');
{
  const g = whitneyGeometry({});
  assert(g.ok && g.a === 1 && g.uRange === 1.6 && g.vRange === 1.4, 'default geometry');
  assert(g.maxImplicit < WHITNEY_IMPLICIT_TOL && g.maxDoublePair < WHITNEY_IMPLICIT_TOL, 'invariants hold');
  assert(g.pinchRank < WHITNEY_PINCH_TOL && g.minRegular > WHITNEY_REGULAR_TOL, 'pinch and regular');
  assert(g.maxCurvErr < WHITNEY_CURV_TOL && g.areaDiff / g.area < WHITNEY_AREA_TOL, 'curvature and area');
  assert(g.sections.length === 4 && approx(g.doubleAngle, Math.PI / 2, 1e-12), 'sections and orthogonal angle');
  for (const a of [0.2, 0.7, 1, 1.5, 3, 5]) {
    const q = whitneyGeometry({ a });
    assert(q.ok && q.maxImplicit < WHITNEY_IMPLICIT_TOL && q.maxCurvErr < WHITNEY_CURV_TOL, `geometry scale a=${a}`);
  }
  const cmd = { a: 1, uRange: 1.6, vRange: 1.4 };
  const snap = JSON.stringify(cmd);
  resolveWhitneyUmbrella3D(cmd, { objects: [] });
  assert(JSON.stringify(cmd) === snap, 'read-only input');
  const dup = resolveWhitneyUmbrella3D({ id: 'wu' }, { objects: [{ id: 'wu' }, { id: 'wu_2' }] });
  assert(dup.ok && !dup.items.some((it) => it.id === 'wu' || it.id === 'wu_2'), 'id dedup against state');
  const bad = [
    null, [], 'x', { a: 0.1 }, { a: 6 }, { a: null }, { uRange: 0.2 }, { uRange: 5 },
    { vRange: 0.1 }, { vRange: 4 }, { uLines: 2 }, { uLines: 31 }, { uLines: 4.5 },
    { vLines: 2 }, { vLines: 31 }, { uSteps: 7 }, { uSteps: 73 }, { vSteps: 7 }, { vSteps: 73 },
    { sectionCount: 0 }, { sectionCount: 13 }, { sectionCount: 1.5 },
    { frameU: 5 }, { frameV: -5 }, { frameU: 0, frameV: 0 }, { frameU: 0.01, frameV: 0.01 },
    { frameScale: 0.05 }, { frameScale: 3 }, { mode: 'bad' }, { axis: 'w' },
    { center: [1, 2] }, { center: [NaN, 0, 0] }, { opacity: null }, { vertexSize: 0 },
    { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 }, { colors: ['#fff'] },
    { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] }, { surfaceColor: 'red' }, { asSurface: 'yes' },
    { id: 'bad id' }, { id: '' },
  ];
  for (let i = 0; i < bad.length; i++) {
    const r = resolveWhitneyUmbrella3D(bad[i], { objects: [] });
    assert(!r.ok && typeof r.error === 'string' && r.error.length > 0, `atomic reject ${JSON.stringify(bad[i])}`);
  }
}

section('F. default primitives, modes, switches and styles');
{
  const r = resolveWhitneyUmbrella3D({});
  const counts = { line: 0, point: 0, label: 0 };
  for (const it of r.items) counts[it.type]++;
  assert(r.ok && r.items.length === 465 && counts.line === 446 && counts.point === 4 && counts.label === 15, 'default 465 = 446 lines + 4 points + 15 labels');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, 'default ids unique');
  assert(r.meta.itemCount === 465 && r.meta.maxImplicit < 1e-9 && r.meta.maxCurvErr < 2e-3, 'default meta');
  for (const [mode, min] of [['both', 400], ['surface', 400], ['sections', 10], ['singular', 5]]) {
    const m = resolveWhitneyUmbrella3D({ mode });
    assert(m.ok && m.items.length >= min, `mode ${mode} >= ${min}`);
  }
  const s = resolveWhitneyUmbrella3D({ uLines: 3, vLines: 3, uSteps: 8, vSteps: 8, sectionCount: 1 });
  assert(s.ok && s.items.length < 200, 'small sampling reduces item count');
  const allOff = resolveWhitneyUmbrella3D({
    asSurface: false, asDoubleLine: false, asSections: false, asPinch: false,
    asFrame: false, asPoints: false, asLabels: false, asReadouts: false,
  });
  assert(allOff.ok && allOff.items.length === 0, 'all switches off produces empty items');
  const styled = resolveWhitneyUmbrella3D({
    a: 2, axis: 'x', center: [1, 2, 3], opacity: 0.6, vertexSize: 0.2, labelLift: 0.3,
    surfaceColor: '#112233', doubleColor: '#445566', sectionColor: '#667788',
    colors: ['#aaaaaa', '#bbbbbb', '#cccccc', '#dddddd', '#eeeeee', '#111111', '#222222', '#333333', '#444444'],
  });
  assert(styled.ok && styled.items.every((it) => it.opacity >= 0.1 && it.opacity <= 1), 'styled opacity');
  assert(styled.items.some((it) => it.color === '#112233') && styled.items.some((it) => it.color === '#445566'), 'styled colors');
  assert(styled.items.some((it) => it.type === 'point' && Math.abs(it.pos[0] - 1) < 1e-9 && Math.abs(it.pos[1] - 2) < 1e-9 && Math.abs(it.pos[2] - 3) < 1e-9), 'axis x and center translation');
  const sy = resolveWhitneyUmbrella3D({ axis: 'y', center: [1, 2, 3], mode: 'singular' });
  assert(sy.ok && sy.items.some((it) => it.id.endsWith('_O') && vecApprox(it.pos, [1, 2, 3], 1e-9)), 'axis y pinch at center');
}

section('G. executor integration');
{
  const created = [];
  const liveApi = {
    add: (it) => { created.push(it); return true; },
    getState: () => ({ objects: created.slice() }),
  };
  const rs = applyBoard3DCommands([
    { op: 'whitneyumbrella3d', id: 'w1' },
    { op: 'whitneyumbrella3d', id: 'w2', a: 2, axis: 'x', mode: 'singular' },
    { op: 'whitneyumbrella3d', id: 'w3', sectionCount: 6, mode: 'sections' },
  ], liveApi);
  assert(rs.length === 3 && rs.every((r) => r.ok && r.op === 'whitneyumbrella3d'), 'executor runs D125');
  assert(rs[0].count === 465 && rs[1].meta.a === 2 && rs[2].meta.sectionCount === 6, 'executor variants');
  const ids = created.map((it) => it.id);
  assert(new Set(ids).size === ids.length, 'no duplicate ids');
  const bad = applyBoard3DCommands([
    { op: 'whitneyumbrella3d', a: 0 },
    { op: 'whitneyumbrella3d', frameU: 0, frameV: 0 },
  ], liveApi);
  assert(bad.length === 2 && bad.every((r) => !r.ok), 'executor atomic rejects');
  const failApi = { add: (it) => (it.type === 'line' ? false : true), getState: () => ({ objects: [] }) };
  const rf = applyBoard3DCommands([{ op: 'whitneyumbrella3d', id: 'failW', mode: 'singular' }], failApi);
  assert(!rf[0].ok && rf[0].failed && rf[0].failed.length > 0, 'executor reports add failure');
  const rs2 = applyBoard3DCommands([
    { op: 'whitneyumbrella3d', id: 'dupW', mode: 'singular' },
    { op: 'whitneyumbrella3d', id: 'dupW', mode: 'singular' },
  ], liveApi);
  assert(rs2[0].ok && rs2[1].ok && rs2[1].created.every((it) => it.id !== 'dupW'), 'executor avoids ids from latest state');
}

section('H. protocol consistency on both sides and D125 intent isolation');
{
  assert(BOARD3D_WHITNEY_PROMPT.includes('whitneyumbrella3d'), 'prompt has command name');
  assert(BOARD3D_WHITNEY_PROMPT.includes('惠特尼伞') && BOARD3D_WHITNEY_PROMPT.includes('Whitney umbrella'), 'prompt has names');
  assert(BOARD3D_WHITNEY_PROMPT.includes('a·y²−x²·z=0') && BOARD3D_WHITNEY_PROMPT.includes('P(0,v)=P(0,−v)'), 'prompt has implicit and double line');
  assert(BOARD3D_WHITNEY_PROMPT.includes('K=−4v²/(a²λ⁴)') && BOARD3D_WHITNEY_PROMPT.includes('H=u(1+3v²)/(aλ³)'), 'prompt has curvatures');
  assert(BOARD3D_WHITNEY_PROMPT.includes('crosscap3d') && BOARD3D_WHITNEY_PROMPT.includes('boysurface3d') && BOARD3D_WHITNEY_PROMPT.includes('2D'), 'prompt isolates others');
  assert(BOARD3D_WHITNEY_PROMPT_OPS.length === 1 && BOARD3D_WHITNEY_PROMPT_OPS[0] === 'whitneyumbrella3d', 'prompt ops standalone');
  assert(WHITNEY_INTENT_RE instanceof RegExp, 'intent regex exported');
  assert(isWhitneyUmbrella3DIntent('画一个惠特尼伞') && isWhitneyUmbrella3DIntent('whitneyumbrella3d'), 'intent hits A');
  assert(isWhitneyUmbrella3DIntent('Whitney umbrella') && isWhitneyUmbrella3DIntent('惠特尼伞奇点'), 'intent hits B');
  assert(isWhitneyUmbrella3DIntent('标出自交半直线与唯一 pinch 点'), 'intent hits C');
  assert(!isWhitneyUmbrella3DIntent('2D 抛物线') && !isWhitneyUmbrella3DIntent('平面直角坐标系中的圆'), '2D not stolen');
  assert(!isWhitneyUmbrella3DIntent('画一个交叉帽') && !isWhitneyUmbrella3DIntent('crosscap3d'), 'D122 not stolen');
  assert(!isWhitneyUmbrella3DIntent('画一个 Boy 曲面') && !isWhitneyUmbrella3DIntent('boysurface3d'), 'D121 not stolen');
  assert(!isWhitneyUmbrella3DIntent('画一个环面测地线链环') && !isWhitneyUmbrella3DIntent('torusgeodesiclink3d'), 'D124 not stolen');
  assert(!isWhitneyUmbrella3DIntent('画一个球体'), 'base 3D not stolen');
  assert(isCrossCap3DIntent('画一个交叉帽') && !isCrossCap3DIntent('画一个惠特尼伞'), 'D122 intent intact');
  assert(isBoy3DIntent('画一个 Boy 曲面') && !isBoy3DIntent('画一个惠特尼伞'), 'D121 intent intact');
  assert(isBoard3DIntent('画一个三维空间中的球'), 'base 3D board intent intact');
  assert(resolveBoardMode({ detect3d: true }, '画一个惠特尼伞并标出唯一 pinch 点') === '3d', 'backend detect3d routes to 3D');
  assert(resolveBoardMode({ detect3d: true }, 'Whitney umbrella') === '3d', 'backend routes English to 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', 'plain 2D stays 2D');
  assert(resolveBoardMode({ mode: '2d' }, '惠特尼伞') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '惠特尼伞') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_CROSSCAP_PROMPT && BOARD3D_BOY_PROMPT, 'history prompts still exported');
}

section('I. collaboration rules and hard constraints (static)');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_WHITNEY_PROMPT') > np.lastIndexOf('BOARD3D_TORUSGEODESICLINK_PROMPT'), 'new section appended after D124');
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
  assert(n.some((l) => l.includes('isWhitneyUmbrella3DIntent') && l.includes('BOARD3D_WHITNEY_PROMPT')), 'backend guards whitneyumbrella3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'whitneyumbrella3d'"), 'command palette registers whitneyumbrella3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'torusgeodesiclink3d'") && n.join('\n').includes("n:'crosscap3d'"), 'D124/D122 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 126 ops')), 'registry comment updated to 125 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'whitneyumbrella3d'"), 'AI readout column registers whitneyumbrella3d');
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
