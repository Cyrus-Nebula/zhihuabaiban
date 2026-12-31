/**
 * Bohemian dome (bohemiandome3d · D133) headless regression.
 * Run: node tests/board3d_bohemian.mjs
 */
import {
  BOHEMIAN_INTENT_RE, isBohemian3DIntent,
  BOARD3D_SYSTEM_PROMPT, isBoard3DIntent,
  BOARD3D_BOHEMIAN_PROMPT, BOARD3D_BOHEMIAN_PROMPT_OPS,
  BOARD3D_WALLIS_PROMPT, isWallis3DIntent,
  BOARD3D_CAYLEY_PROMPT, BOARD3D_PLUCKERCONOID_PROMPT, BOARD3D_DUPINCYCLIDE_PROMPT,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_BOHEMIAN_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  BOHEMIAN_A_DEFAULT, BOHEMIAN_A_MIN, BOHEMIAN_A_MAX,
  BOHEMIAN_R_DEFAULT, BOHEMIAN_R_MIN, BOHEMIAN_R_MAX, BOHEMIAN_AR_GAP_MIN,
  BOHEMIAN_U_LINES_DEFAULT, BOHEMIAN_U_LINES_MIN, BOHEMIAN_U_LINES_MAX,
  BOHEMIAN_V_LINES_DEFAULT, BOHEMIAN_V_LINES_MIN, BOHEMIAN_V_LINES_MAX,
  BOHEMIAN_STEPS_DEFAULT, BOHEMIAN_STEPS_MIN, BOHEMIAN_STEPS_MAX,
  BOHEMIAN_FRAME_U_DEFAULT, BOHEMIAN_FRAME_V_DEFAULT,
  BOHEMIAN_FRAME_SCALE_DEFAULT, BOHEMIAN_FRAME_SCALE_MIN, BOHEMIAN_FRAME_SCALE_MAX,
  BOHEMIAN_QUAD_LO, BOHEMIAN_QUAD_HI, BOHEMIAN_DIFF_H,
  BOHEMIAN_DERIV_TOL, BOHEMIAN_CURV_TOL, BOHEMIAN_CIRCLE_TOL,
  BOHEMIAN_IMPLICIT_TOL, BOHEMIAN_GRAD_TOL, BOHEMIAN_AREA_TOL,
  BOHEMIAN_MODE_DEFAULT, BOHEMIAN_MODES, BOHEMIAN_AXES, BOHEMIAN_COLORS,
  BOHEMIAN_VERTEX_SIZE_DEFAULT, BOHEMIAN_VERTEX_SIZE_MIN, BOHEMIAN_VERTEX_SIZE_MAX,
  BOHEMIAN_LABEL_LIFT_DEFAULT,
  bohemianPoint, bohemianPartialU, bohemianPartialV, bohemianPartialUU, bohemianPartialUV, bohemianPartialVV,
  bohemianPartialUFD, bohemianPartialVFD, bohemianSecondFD,
  bohemianD2, bohemianD, bohemianCenterU, bohemianCenterV, bohemianCircleResidual, bohemianCircleFit,
  bohemianOrthogonality, bohemianFirstForm, bohemianNormalRaw,
  bohemianImplicitResidual, bohemianImplicitGradient, bohemianGradNormalResidual,
  bohemianSingularParams, bohemianSingularPoints, bohemianSingularResidual,
  bohemianSelfIntersectionCurve, bohemianSelfIntersectionResidual, bohemianSymmetryResidual,
  bohemianSecondForm, bohemianCurvature, bohemianCurvatureFD,
  bohemianAreaElement, bohemianAreaInnerExact, bohemianAreaQuadrature,
  bohemianAreaRichardson, bohemianAreaAnalyticInner, bohemianGeometry, resolveBohemian3D,
} from '../js/board3d-bohemian.js';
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
const dot3 = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross3 = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const TAU = 2 * Math.PI;
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

const CASES = [
  [2, 1.2], [3, 0.8], [1.5, 1.4], [0.8, 0.7], [4, 1], [2.5, 0.3], [0.6, 0.5], [3.5, 2.5],
];

section('A. constants and history contract');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, 'base contracts 7/8/9');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'prefix snapshots 10..54');
assert(BOARD3D_ALL_CMDS.length === 139 && BOARD3D_ALL_CMDS[132] === 'bohemiandome3d' && BOARD3D_ALL_CMDS[131] === 'wallisconicaledge3d', 'registry 133, last = bohemiandome3d');
assert(BOARD3D_ALL_CMDS[130] === 'cayleyruledcubic3d' && BOARD3D_ALL_CMDS[129] === 'pluckerconoid3d' && BOARD3D_ALL_CMDS[128] === 'dupincyclide3d', 'history tail intact, append only');
assert(new Set(BOARD3D_ALL_CMDS).size === BOARD3D_ALL_CMDS.length, 'registry has no duplicates');
assert(BOARD3D_BOHEMIAN_OPS.length === 1 && BOARD3D_BOHEMIAN_OPS[0] === 'bohemiandome3d', 'ops standalone');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('bohemiandome3d')), 'new command not in frozen historical prefixes');
assert(BOHEMIAN_A_DEFAULT === 2 && BOHEMIAN_A_MIN === 0.5 && BOHEMIAN_A_MAX === 4, 'a domain');
assert(BOHEMIAN_R_DEFAULT === 1.2 && BOHEMIAN_R_MIN === 0.1 && BOHEMIAN_R_MAX === 3 && BOHEMIAN_AR_GAP_MIN === 0.05, 'r domain & a−r gap');
assert(BOHEMIAN_U_LINES_DEFAULT === 12 && BOHEMIAN_U_LINES_MIN === 3 && BOHEMIAN_U_LINES_MAX === 36, 'uLines domain');
assert(BOHEMIAN_V_LINES_DEFAULT === 10 && BOHEMIAN_V_LINES_MIN === 3 && BOHEMIAN_V_LINES_MAX === 32, 'vLines domain');
assert(BOHEMIAN_STEPS_DEFAULT === 36 && BOHEMIAN_STEPS_MIN === 8 && BOHEMIAN_STEPS_MAX === 96, 'steps domain');
assert(BOHEMIAN_FRAME_U_DEFAULT === 0.7 && BOHEMIAN_FRAME_V_DEFAULT === 0.8, 'frame defaults');
assert(BOHEMIAN_FRAME_SCALE_DEFAULT === 0.35 && BOHEMIAN_FRAME_SCALE_MIN === 0.1 && BOHEMIAN_FRAME_SCALE_MAX === 2, 'frameScale domain');
assert(BOHEMIAN_QUAD_LO === 128 && BOHEMIAN_QUAD_HI === 256 && BOHEMIAN_DIFF_H === 1e-4, 'quadrature and FD step');
assert(BOHEMIAN_DERIV_TOL === 3e-4 && BOHEMIAN_CURV_TOL === 2e-2 && BOHEMIAN_CIRCLE_TOL === 1e-10
  && BOHEMIAN_IMPLICIT_TOL === 1e-8 && BOHEMIAN_GRAD_TOL === 1e-8 && BOHEMIAN_AREA_TOL === 1e-4, 'invariant tolerances');
assert(BOHEMIAN_MODE_DEFAULT === 'both' && BOHEMIAN_MODES.join(',') === 'both,surface,circles,features', 'mode domain');
assert(BOHEMIAN_AXES.join(',') === 'x,y,z' && BOHEMIAN_COLORS.length === 9, 'axes and palette');
assert(BOHEMIAN_VERTEX_SIZE_DEFAULT === 0.09 && BOHEMIAN_VERTEX_SIZE_MIN === 0.01 && BOHEMIAN_VERTEX_SIZE_MAX === 1
  && BOHEMIAN_LABEL_LIFT_DEFAULT === 0.15, 'vertex/label defaults');

section('B. analytic derivatives, FD and two circle families');
for (const [a, r] of CASES) {
  for (let i = 0; i < 8; i++) {
    const u = (TAU * (i + 0.13)) / 8;
    for (let j = 0; j < 8; j++) {
      const v = (TAU * (j + 0.29)) / 8;
      const p = bohemianPoint(a, r, u, v);
      assert(approx(p[0], a * Math.cos(u), 1e-12) && approx(p[1], a * Math.sin(u) + r * Math.cos(v), 1e-12)
        && approx(p[2], r * Math.sin(v), 1e-12), `point a=${a} r=${r}`);
      const pu = bohemianPartialU(a, r, u), pv = bohemianPartialV(a, r, v);
      const puFD = bohemianPartialUFD(a, r, u, v), pvFD = bohemianPartialVFD(a, r, u, v);
      for (let d = 0; d < 3; d++) {
        assert(Math.abs(pu[d] - puFD[d]) < BOHEMIAN_DERIV_TOL, `pu analytic vs FD d=${d}`);
        assert(Math.abs(pv[d] - pvFD[d]) < BOHEMIAN_DERIV_TOL, `pv analytic vs FD d=${d}`);
      }
      const sd = bohemianSecondFD(a, r, u, v);
      for (let d = 0; d < 3; d++) {
        assert(Math.abs(bohemianPartialUU(a, r, u)[d] - sd.puu[d]) < 3e-3, `puu FD d=${d}`);
        assert(Math.abs(bohemianPartialUV()[d] - sd.puv[d]) < 3e-3, `puv ≡ 0 d=${d}`);
        assert(Math.abs(bohemianPartialVV(a, r, v)[d] - sd.pvv[d]) < 3e-3, `pvv FD d=${d}`);
      }
      assert(bohemianCircleResidual(a, r, u, v) < BOHEMIAN_CIRCLE_TOL, `two circle families a=${a} r=${r}`);
      const fit = bohemianCircleFit(a, r, u, v, 10);
      assert(fit.u.radiusErr < 1e-9 && Math.abs(fit.u.planeErr) < 1e-9 && fit.u.coplanarErr < 1e-9, `u-circle 3-pt fit`);
      assert(fit.v.radiusErr < 1e-9 && Math.abs(fit.v.planeErr) < 1e-9 && fit.v.coplanarErr < 1e-9, `v-circle 3-pt fit`);
      const ff = bohemianFirstForm(a, r, u, v);
      assert(approx(ff.E, a * a, 1e-12) && approx(ff.G, r * r, 1e-12), 'E=a² G=r²');
      assert(Math.abs(ff.F - (-a * r * Math.cos(u) * Math.sin(v))) < 1e-12, 'non-orthogonal F');
      assert(Math.abs(ff.F - bohemianOrthogonality(a, r, u, v)) < 1e-12 && approx(ff.EG_F2, (a * r * bohemianD(u, v)) ** 2, 1e-10), 'EG−F²=a²r²D²');
      assert(Math.abs(norm3(bohemianNormalRaw(a, r, u, v)) - a * r * bohemianD(u, v)) < 1e-10, '|N₀|=a·r·D');
    }
  }
}
// 正交网仅在 cos u=0 或 sin v=0 时成立，与环面正交网严格区分
for (const [a, r] of CASES) {
  assert(Math.abs(bohemianOrthogonality(a, r, Math.PI / 2, 0.9)) < 1e-12, 'F=0 at cos u=0');
  assert(Math.abs(bohemianOrthogonality(a, r, 0.7, 0)) < 1e-12, 'F=0 at sin v=0');
  assert(Math.abs(bohemianOrthogonality(a, r, 0.4, 0.6)) > 0.05, 'F≠0 generic (not orthogonal net)');
}

section('C. quartic implicit, ∇F=8yN₀, symmetries and 4 singular points');
for (const [a, r] of CASES) {
  for (let i = 0; i < 10; i++) {
    const u = (TAU * (i + 0.11)) / 10;
    for (let j = 0; j < 10; j++) {
      const v = (TAU * (j + 0.37)) / 10;
      const p = bohemianPoint(a, r, u, v);
      assert(bohemianImplicitResidual(a, r, p) < BOHEMIAN_IMPLICIT_TOL, `quartic implicit a=${a} r=${r}`);
      assert(bohemianGradNormalResidual(a, r, u, v) < BOHEMIAN_GRAD_TOL, `∇F=8y·N₀ a=${a} r=${r}`);
      assert(bohemianSymmetryResidual(a, r, u, v) < BOHEMIAN_CIRCLE_TOL, 'three mirror symmetries');
      assert(bohemianSelfIntersectionResidual(a, r, u, v) < BOHEMIAN_GRAD_TOL, 'self-intersection line check');
      const [x, y, z] = p;
      const A = y * y + z * z - x * x + a * a - r * r;
      assert(Math.abs(A - 2 * a * y * Math.sin(u)) < 1e-9, 'A=2ay·sin u identity');
    }
  }
  const sp = bohemianSingularParams(), pts = bohemianSingularPoints(a, r);
  assert(sp.length === 4 && pts.length === 4, '4 singular params and points');
  for (let k = 0; k < 4; k++) {
    assert(bohemianSingularResidual(a, r, sp[k][0], sp[k][1]) < 1e-30, `D²=0 at singular ${k}`);
    assert(norm3(sub3(bohemianPoint(a, r, sp[k][0], sp[k][1]), pts[k])) < 1e-12, `singular is (±a,0,±r) ${k}`);
    assert(bohemianImplicitResidual(a, r, pts[k]) < BOHEMIAN_IMPLICIT_TOL, `implicit at singular ${k}`);
    assert(norm3(bohemianImplicitGradient(a, r, pts[k])) < 1e-12, `∇F=0 at singular ${k}`);
    assert(bohemianCurvature(a, r, sp[k][0], sp[k][1]).singular === true, `curvature guarded at singular ${k}`);
    assert(bohemianCurvatureFD(a, r, sp[k][0], sp[k][1]).singular === true, `FD curvature guarded at singular ${k}`);
  }
  const curve = bohemianSelfIntersectionCurve(a, r, 24);
  assert(curve.length === 50, 'two hyperbola branches sampled');
  for (const q of curve) {
    assert(Math.abs(q[1]) < 1e-12, 'self-intersection curve y=0');
    assert(Math.abs(q[0] * q[0] - q[2] * q[2] - (a * a - r * r)) < 1e-10, 'self-intersection hyperbola x²−z²=a²−r²');
    assert(norm3(bohemianImplicitGradient(a, r, q)) < 1e-10, '∇F=0 along self-intersection line');
  }
}

section('D. second fundamental form, analytic H/K and independent FD curvature');
for (const [a, r] of CASES) {
  for (let i = 0; i < 12; i++) {
    const u = (TAU * (i + 0.19)) / 12;
    for (let j = 0; j < 12; j++) {
      const v = (TAU * (j + 0.43)) / 12;
      if (bohemianD(u, v) < 0.05) continue;
      const ff = bohemianFirstForm(a, r, u, v);
      const D2 = ff.EG_F2 / (a * a * r * r);
      const sf = bohemianSecondForm(a, r, u, v);
      const ca = bohemianCurvature(a, r, u, v);
      const fd = bohemianCurvatureFD(a, r, u, v);
      assert(Math.abs(D2 - bohemianD2(u, v)) < 1e-11, 'D²=(EG−F²)/(a²r²)');
      assert(Math.abs(sf.e - (-a * Math.cos(v) / Math.sqrt(D2))) < 1e-9, 'e=−a·cos v/D');
      assert(sf.f === 0, 'f≡0');
      assert(Math.abs(sf.g - (-r * Math.sin(u) / Math.sqrt(D2))) < 1e-9, 'g=−r·sin u/D');
      assert(Math.abs(ca.H - (-(a * Math.sin(u) + r * Math.cos(v)) / (2 * a * r * D2 ** 1.5))) < 1e-9, 'H=−y/(2ar·D³)');
      assert(Math.abs(ca.K - (Math.sin(u) * Math.cos(v) / (a * r * D2 * D2))) < 1e-9, 'K=sin u·cos v/(ar·D⁴)');
      assert(Math.abs(ca.H - fd.H) / Math.max(1e-6, Math.abs(ca.H)) < BOHEMIAN_CURV_TOL, 'H analytic vs FD');
      assert(Math.abs(ca.K - fd.K) / Math.max(1e-6, Math.abs(ca.K)) < BOHEMIAN_CURV_TOL, 'K analytic vs FD');
      const p = bohemianPoint(a, r, u, v);
      if (Math.abs(p[1]) < 1e-9) {
        assert(Math.abs(ca.H) < 1e-9, 'H=0 on self-intersection curve');
      }
    }
  }
  // 显式沿 y=0 参数曲线取点验证 H=0 与 ∇F=0：sin u = −(r/a)·cos v
  for (let k = 0; k < 12; k++) {
    const v = -Math.PI / 2 + 0.15 + ((Math.PI - 0.3) * k) / 11;
    const u = Math.asin(Math.max(-1, Math.min(1, -(r / a) * Math.cos(v))));
    assert(Math.abs(bohemianPoint(a, r, u, v)[1]) < 1e-9, `param on y=0 curve k=${k}`);
    assert(Math.abs(bohemianCurvature(a, r, u, v).H) < 1e-8, `H=0 on self-intersection k=${k}`);
    assert(norm3(bohemianImplicitGradient(a, r, bohemianPoint(a, r, u, v))) < 1e-9, `∇F=0 on self-intersection k=${k}`);
  }
}

section('E. area: two-level midpoint, Richardson and elliptic-integral path');
for (const [a, r] of CASES) {
  const q = bohemianAreaRichardson(a, r, 64, 128);
  const q2 = bohemianAreaRichardson(a, r, BOHEMIAN_QUAD_LO, BOHEMIAN_QUAD_HI);
  const an = bohemianAreaAnalyticInner(a, r, 600, 600);
  assert(Math.abs(q2.hi - q2.lo) / q2.hi < 5e-3, 'two-level midpoint sums consistent');
  assert(Math.abs(q2.richardson - an) / an < BOHEMIAN_AREA_TOL, `Richardson vs 4E(m) Simpson a=${a} r=${r}`);
  assert(Math.abs(q2.richardson - q.richardson) / q2.richardson < 1e-3, 'grid refinement convergence');
  assert(approx(bohemianAreaElement(a, r, 0.7, 0.8), a * r * bohemianD(0.7, 0.8), 1e-12), 'area element a·r·D');
  assert(Math.abs(bohemianAreaInnerExact(Math.PI / 2, 1000) - TAU) < 1e-10, 'inner E(0)=π/2 ⇒ 2π');
  assert(Math.abs(bohemianAreaAnalyticInner(a, r) / (a * r) - bohemianAreaAnalyticInner(1, 1)) < 1e-10, 'area scales as a·r');
  const g = bohemianGeometry({ a, r, uLines: 4, vLines: 3, steps: 8 });
  assert(g.ok && Math.abs(g.area - an) / an < BOHEMIAN_AREA_TOL, `geometry area meta a=${a} r=${r}`);
}

section('F. pure geometry and dirty input atomic rejection');
{
  const g0 = bohemianGeometry({});
  assert(g0.ok, 'default geometry ok');
  assert(approx(g0.area, 79.7829553837902, 1e-4), 'default area ≈79.78296');
  assert(approx(g0.selfX, Math.sqrt(4 - 1.44), 1e-12), 'self-intersection vertex x=√(a²−r²)');
  assert(g0.maxImplicit < BOHEMIAN_IMPLICIT_TOL && g0.maxGrad < BOHEMIAN_GRAD_TOL
    && g0.maxCircle < BOHEMIAN_CIRCLE_TOL && g0.maxSym < BOHEMIAN_CIRCLE_TOL, 'default invariants');
  const bad = [
    { a: null }, { a: 'x' }, { a: 0.49 }, { a: 4.01 }, { a: NaN }, { a: Infinity },
    { r: null }, { r: 'x' }, { r: 0.09 }, { r: 3.01 }, { r: -1 },
    { a: 2, r: 1.99 }, { a: 1, r: 0.98 }, { a: 0.5, r: 0.46 },
    { uLines: 2 }, { uLines: 37 }, { uLines: 3.5 }, { uLines: '12x' }, { uLines: null },
    { vLines: 2 }, { vLines: 33 }, { vLines: 10.2 }, { vLines: null },
    { steps: 7 }, { steps: 97 }, { steps: 12.5 }, { steps: null },
    { frameU: 'a' }, { frameV: null }, { frameScale: 0.09 }, { frameScale: 2.01 }, { frameScale: 'x' },
    { mode: 'bad' }, { mode: 3 }, { axis: 'w' }, { axis: null },
    { center: [1, 2] }, { center: ['x', 0, 0] }, { center: '0,0,0' },
  ];
  for (const cmd of bad) {
    assert(bohemianGeometry(cmd).ok === false, `bohemianGeometry rejects ${JSON.stringify(cmd)}`);
    assert(resolveBohemian3D(cmd).ok === false, `resolveBohemian3D rejects ${JSON.stringify(cmd)}`);
  }
  for (const v of [null, undefined, 42, [], 'op']) {
    assert(bohemianGeometry(v).ok === false && resolveBohemian3D(v).ok === false, `reject non-object ${String(v)}`);
  }
  const colorsBad = [
    { opacity: 'x' }, { surfaceColor: 'red' }, { circleColor: '#12345' }, { axisColor: 1 },
    { frameColor: '#zzzzzz' }, { singularColor: [] }, { pointColor: '#gggggg' }, { labelColor: 0 },
    { symmetryColor: '' }, { accentColor: '#1234' },
    { vertexSize: 0.005 }, { vertexSize: 1.1 }, { labelLift: -0.1 }, { labelLift: 5.1 },
    { asSurface: 'true' }, { asCircles: 1 }, { asSingular: null }, { asAxis: 'x' },
    { asFrame: 0 }, { asPoints: [] }, { asLabels: 'yes' }, { asReadouts: 1 },
    { id: 'bad id!' }, { id: '' }, { id: 'a'.repeat(65) },
    { colors: ['#ffffff'] }, { colors: Array(9).fill(1) },
  ];
  for (const cmd of colorsBad) {
    assert(resolveBohemian3D(cmd).ok === false, `resolveBohemian3D style/flag rejects ${JSON.stringify(cmd)}`);
  }
}

section('G. item generation, modes, styles, id avoidance and rigid transforms');
{
  const def = resolveBohemian3D({});
  assert(def.ok && def.items.length === 1039, `default 1039 items, got ${def.items.length}`);
  const counts = def.items.reduce((acc, x) => (acc[x.type] = (acc[x.type] || 0) + 1, acc), {});
  assert(counts.line === 1019 && counts.point === 10 && counts.label === 10, 'default 1019 lines + 10 points + 10 labels');
  assert(def.meta.itemCount === def.items.length && def.meta.selfX > 0, 'meta consistent');
  for (const mode of BOHEMIAN_MODES) {
    const res = resolveBohemian3D({ mode, uLines: 4, vLines: 3, steps: 8 });
    assert(res.ok && res.items.length > 0 && res.meta.mode === mode, `mode=${mode} produces items`);
  }
  const onlySurface = resolveBohemian3D({ asSurface: true, asCircles: false, asSingular: false, asAxis: false, asFrame: false, asPoints: false, asLabels: false, asReadouts: false, uLines: 4, vLines: 3, steps: 8 });
  assert(onlySurface.ok && onlySurface.items.length === 7 * 8 && onlySurface.items.every((x) => x.type === 'line'), 'only two circle families = (4+3)×8 lines');
  const onlyReadouts = resolveBohemian3D({ asSurface: false, asCircles: false, asSingular: false, asAxis: false, asFrame: false, asPoints: false, asLabels: false, asReadouts: true });
  assert(onlyReadouts.ok && onlyReadouts.items.length === 7 && onlyReadouts.items.every((x) => x.type === 'label'), 'only readouts = 7 labels');
  const styled = resolveBohemian3D({
    surfaceColor: '#111111', circleColor: '#222222', axisColor: '#333333', frameColor: '#444444',
    singularColor: '#555555', pointColor: '#666666', labelColor: '#777777', symmetryColor: '#888888',
    accentColor: '#999999', opacity: 0.5, vertexSize: 0.2, labelLift: 0.3,
    colors: Array(9).fill('#abcdef'),
  });
  assert(styled.ok && styled.items.every((x) => x.opacity === 1 || x.opacity === 0.5), 'styles applied');
  assert(styled.items.some((x) => x.type === 'point' && x.p.s === 0.2), 'vertexSize applied');
  assert(styled.items.some((x) => x.type === 'label' && x.color === '#777777'), 'custom label color applied');
  const state = { objects: Array.from({ length: 30 }, (_, i) => ({ id: `bohemiandome3d_cu${i}_1` })) };
  const avoided = resolveBohemian3D({}, state);
  assert(avoided.ok && new Set(avoided.items.map((x) => x.id)).size === avoided.items.length, 'id avoidance unique');
  assert(!state.objects.some((o) => avoided.items.some((x) => x.id === o.id)), 'existing ids untouched');
  for (const axis of BOHEMIAN_AXES) {
    const ax = resolveBohemian3D({ axis, center: [1, 2, 3], uLines: 4, vLines: 3, steps: 8 });
    assert(ax.ok && ax.meta.axis === axis, `axis ${axis} accepted`);
  }
  const base = resolveBohemian3D({ uLines: 4, vLines: 3, steps: 8 });
  const shifted = resolveBohemian3D({ center: [1, 2, 3], uLines: 4, vLines: 3, steps: 8 });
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
  const cmd = { a: 2.6, r: 0.9, frameU: 0.3, frameV: 0.4 };
  const snapCmd = JSON.stringify(cmd);
  const st = { objects: [{ id: 'existing', type: 'point' }] };
  const snapSt = JSON.stringify(st);
  assert(resolveBohemian3D(cmd, st).ok === true, 'readonly resolve ok');
  assert(JSON.stringify(cmd) === snapCmd && JSON.stringify(st) === snapSt, 'cmd/state unchanged');
}

section('H. executor integration');
{
  const created = [];
  const api = {
    add: (o) => { created.push(o); return true; },
    getState: () => ({ objects: created.slice() }),
  };
  const res = applyBoard3DCommands([{ op: 'bohemiandome3d', uLines: 4, vLines: 3, steps: 8, asLabels: false, asReadouts: false }], api);
  assert(res.length === 1 && res[0].ok === true && res[0].op === 'bohemiandome3d', 'executor ok');
  assert(res[0].count === created.length && created.length > 0, 'executor created count matches');
  assert(res[0].meta && res[0].meta.maxImplicit < BOHEMIAN_IMPLICIT_TOL && res[0].meta.maxGrad < BOHEMIAN_GRAD_TOL, 'executor meta intact');
  const failApi = { add: () => false, getState: () => ({ objects: [] }) };
  const resFail = applyBoard3DCommands([{ op: 'bohemiandome3d', a: 2.2 }], failApi);
  assert(resFail.length === 1 && resFail[0].ok === false, 'executor handles api failure');
  const resBad = applyBoard3DCommands([{ op: 'bohemiandome3d', a: 1, r: 0.99 }], api);
  assert(resBad.length === 1 && resBad[0].ok === false && typeof resBad[0].error === 'string', 'executor atomic reject');
  const before = created.length;
  const dup = applyBoard3DCommands([
    { op: 'bohemiandome3d', id: 'dup_bohemian', mode: 'surface', uLines: 4, vLines: 3, steps: 8 },
    { op: 'bohemiandome3d', id: 'dup_bohemian', mode: 'surface', uLines: 4, vLines: 3, steps: 8 },
  ], api);
  assert(created.length > before && dup.length === 2 && dup.every((x) => x.ok), 'executor runs duplicate-id commands');
  const firstIds = new Set(dup[0].created.map((x) => x.id));
  assert(dup[1].created.every((x) => !firstIds.has(x.id)), 'executor avoids ids from latest state');
}

section('I. protocol intent isolation and collaboration rules (static)');
{
  assert(BOHEMIAN_INTENT_RE.test('bohemiandome3d'), 'intent regex op');
  assert(BOHEMIAN_INTENT_RE.test('Bohemian dome'), 'intent regex en');
  assert(BOARD3D_BOHEMIAN_PROMPT.includes('bohemiandome3d') && BOARD3D_BOHEMIAN_PROMPT_OPS[0] === 'bohemiandome3d', 'prompt & ops');
  for (const msg of ['画一个波希米亚穹顶', '波希米亚穹', 'Bohemian dome', 'bohemiandome3d', 'bohemian dome 曲面']) {
    assert(isBohemian3DIntent(msg), `intent true: ${msg}`);
    assert(resolveBoardMode({ detect3d: true }, msg) === '3d', `resolveBoardMode 3d: ${msg}`);
  }
  for (const msg of [
    '画一个 Wallis 锥刃', '沃利斯锥刃', 'Cayley 三次直纹面', 'Plücker 锥面', '普吕克锥面',
    'Dupin 圆纹曲面', '环面', '圆锥', '正螺旋面 helicoid3d', '双曲抛物面',
    '2D 圆锥曲线', '平面几何',
  ]) {
    assert(!isBohemian3DIntent(msg), `intent isolated: ${msg}`);
  }
  assert(resolveBoardMode({ mode: '2d' }, '画一个波希米亚穹顶') === '2d', 'explicit mode wins');
  assert(resolveBoardMode({}, '画一个波希米亚穹顶') === '2d', 'without detect3d default stays 2D');
  assert(BOARD3D_SYSTEM_PROMPT && BOARD3D_WALLIS_PROMPT && BOARD3D_CAYLEY_PROMPT
    && BOARD3D_PLUCKERCONOID_PROMPT && BOARD3D_DUPINCYCLIDE_PROMPT
    && isWallis3DIntent('画一个 Wallis 锥刃'), 'history prompts intact');
}
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), 'shared board-prompt.js appended only (history intact)');
  assert(np.lastIndexOf('BOARD3D_BOHEMIAN_PROMPT') > np.lastIndexOf('BOARD3D_WALLIS_PROMPT'), 'new section appended after D132');
  assert(np.includes('BOARD_SYSTEM_PROMPT') && np.includes('isWallis3DIntent'), '2D main prompt and D132 intact');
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
  assert(n.some((l) => l.includes('isBohemian3DIntent') && l.includes('BOARD3D_BOHEMIAN_PROMPT')), 'backend guards bohemiandome3d prompt');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html history lines preserved, append only');
  assert(n.join('\n').includes("n:'bohemiandome3d'"), 'command palette registers bohemiandome3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), 'local vendor Three.js importmap untouched');
  assert(n.join('\n').includes("n:'wallisconicaledge3d'") && n.join('\n').includes("n:'cayleyruledcubic3d'"), 'D132/D131 entries still present');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), 'executor history lines preserved, append-only edits');
  assert(n.some((l) => l.includes('all 139 ops')), 'registry comment updated to 133 ops');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js history lines preserved, readout column appended');
  assert(n.join('\n').includes("it.op !== 'bohemiandome3d'"), 'AI readout column registers bohemiandome3d');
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
