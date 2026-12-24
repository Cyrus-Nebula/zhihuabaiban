/**
 * 克莱因瓶（kleinbottle3d · D113）无头回归。
 *
 * 覆盖：常量与历史契约、kleinFigure8/kleinFigure8Residual/kleinPoint/
 *       kleinNonorientResidual/kleinDoubleCircleGap（8 字截面、不可定向粘合、
 *       自交双重点圆）、kleinMetric/kleinFrame（解析 E/F/G、EG−F²>0、单位法向、
 *       解析二阶偏导 P_uu/P_uv/P_vv 与 e/f/g/H/K）、kleinCurvatureFD（中心差分独立复算）、
 *       kleinSimpsonArea/kleinSimpsonTotalCurvature（面积收敛与 Gauss–Bonnet χ=0）、
 *       kleinGeometry（默认与多组参数、换轴/平移不变、脏输入原子拒绝）、
 *       resolveKleinBottle3D（图元/开关/样式/64 字符 id/state 避让/只读）、
 *       执行器集成、协议两侧一致性、协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_klein.mjs
 */
import {
  BOARD3D_KLEINBOTTLE_PROMPT, BOARD3D_KLEINBOTTLE_PROMPT_OPS,
  KLEIN_INTENT_RE, isKleinBottle3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_KLEINBOTTLE_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  KLEIN_R_DEFAULT, KLEIN_R_MIN, KLEIN_R_MAX,
  KLEIN_ULINES_DEFAULT, KLEIN_ULINES_MIN, KLEIN_ULINES_MAX,
  KLEIN_VLINES_DEFAULT, KLEIN_VLINES_MIN, KLEIN_VLINES_MAX,
  KLEIN_SECTIONS_DEFAULT, KLEIN_SECTIONS_MIN, KLEIN_SECTIONS_MAX,
  KLEIN_USTEPS_DEFAULT, KLEIN_USTEPS_MIN, KLEIN_USTEPS_MAX,
  KLEIN_VSTEPS_DEFAULT, KLEIN_VSTEPS_MIN, KLEIN_VSTEPS_MAX,
  KLEIN_AREA_CHECK_LO, KLEIN_AREA_CHECK_HI,
  KLEIN_DIFF_H, KLEIN_CHECK_EPS, KLEIN_CURV_TOL, KLEIN_TOTALK_TOL,
  KLEIN_MODE_DEFAULT, KLEIN_MODES, KLEIN_AXES,
  KLEIN_COLORS, KLEIN_VERTEX_SIZE_DEFAULT, KLEIN_VERTEX_SIZE_MIN,
  KLEIN_VERTEX_SIZE_MAX, KLEIN_LABEL_LIFT_DEFAULT,
  num, kleinFigure8, kleinFigure8Residual, kleinPoint,
  kleinMetric, kleinFrame, kleinCurvatureFD, kleinNonorientResidual,
  kleinDoubleCircleGap, kleinSimpsonArea, kleinSimpsonTotalCurvature,
  kleinGeometry, resolveKleinBottle3D,
} from '../js/board3d-klein.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const readHead = (p) => execFileSync('git', ['show', `HEAD:${p}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

let passed = 0, failed = 0;
function assert(cond, msg) {
  if (cond) { passed++; } else { failed++; console.log('  ✗ ' + msg); }
}
function section(t) { console.log('\n' + t); }
const approx = (x, b, eps = 2e-3) => Math.abs(x - b) <= eps;
const vecApprox = (x, b, eps = 2e-3) => Array.isArray(x) && x.length === 3 && x.every((v, i) => approx(v, b[i], eps));
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};
const dot3 = (x, b) => x[0] * b[0] + x[1] * b[1] + x[2] * b[2];
const norm3 = (x) => Math.hypot(x[0], x[1], x[2]);
const TAU = 2 * Math.PI;

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 114 && BOARD3D_ALL_CMDS[112] === 'kleinbottle3d', 'canonical 注册表第 113 条为 kleinbottle3d');
assert(BOARD3D_ALL_CMDS[111] === 'dini3d' && BOARD3D_ALL_CMDS[110] === 'twohyperboloid3d' && BOARD3D_ALL_CMDS[109] === 'pseudosphere3d', 'D109~D112 末条仍保留、仅追加');
assert(BOARD3D_KLEINBOTTLE_OPS.length === 1 && BOARD3D_KLEINBOTTLE_OPS[0] === 'kleinbottle3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('kleinbottle3d')), '新命令未并入任何历史冻结前缀');
assert(KLEIN_R_DEFAULT === 2 && KLEIN_R_MIN === 1.5 && KLEIN_R_MAX === 6, 'r 边界/默认（r>1 光滑浸入）');
assert(KLEIN_ULINES_DEFAULT === 10 && KLEIN_ULINES_MIN === 3 && KLEIN_ULINES_MAX === 32, 'uLines 边界/默认');
assert(KLEIN_VLINES_DEFAULT === 6 && KLEIN_VLINES_MIN === 2 && KLEIN_VLINES_MAX === 16, 'vLines 边界/默认');
assert(KLEIN_SECTIONS_DEFAULT === 4 && KLEIN_SECTIONS_MIN === 2 && KLEIN_SECTIONS_MAX === 12, 'sectionCount 边界/默认');
assert(KLEIN_USTEPS_DEFAULT === 24 && KLEIN_USTEPS_MIN === 8 && KLEIN_USTEPS_MAX === 96, 'uSteps 边界/默认');
assert(KLEIN_VSTEPS_DEFAULT === 32 && KLEIN_VSTEPS_MIN === 8 && KLEIN_VSTEPS_MAX === 96, 'vSteps 边界/默认');
assert(KLEIN_AREA_CHECK_LO === 128 && KLEIN_AREA_CHECK_HI === 256, '面积/总曲率核对步数');
assert(KLEIN_DIFF_H === 1e-5 && KLEIN_CHECK_EPS === 1e-6 && KLEIN_CURV_TOL === 1e-4 && KLEIN_TOTALK_TOL === 1e-4, '差分步长与容差');
assert(KLEIN_MODE_DEFAULT === 'both' && KLEIN_MODES.join('') === 'bothsurfacesectionsnonorientable' && KLEIN_AXES.join('') === 'xyz', 'mode/axis 枚举');
assert(KLEIN_COLORS.length === 9 && Object.isFrozen(KLEIN_MODES) && Object.isFrozen(KLEIN_AXES) && Object.isFrozen(KLEIN_COLORS), '配色 9 色、枚举冻结');
assert(KLEIN_VERTEX_SIZE_DEFAULT === 0.09 && KLEIN_VERTEX_SIZE_MIN === 0.01 && KLEIN_VERTEX_SIZE_MAX === 1 && KLEIN_LABEL_LIFT_DEFAULT === 0.15, '特征点大小/抬升边界与默认');
assert(num('2') === 2 && num('1.5') === 1.5, 'num 数字字符串解析');

section('二、8 字截面、不可定向粘合与自交双重点圆');
{
  const r = 2;
  for (const u of [0, 0.7, 1.9, Math.PI, 4.5, TAU]) {
    for (const v of [0, 0.4, 0.9, Math.PI, 4.2, 5.8]) {
      const f = kleinFigure8(u, v);
      const ca = Math.cos(u / 2), sa = Math.sin(u / 2);
      assert(approx(f.qr, ca * Math.sin(v) - sa * Math.sin(2 * v), 1e-12), `截面径向 q_r=R_α(sin v,sin 2v)_x (u=${u},v=${v})`);
      assert(approx(f.qz, sa * Math.sin(v) + ca * Math.sin(2 * v), 1e-12), `截面轴向 q_z=R_α(sin v,sin 2v)_y (u=${u},v=${v})`);
      assert(kleinFigure8Residual(u, v) < 1e-12, `逆旋转 R_{−u/2}q=(sin v,sin 2v) (u=${u},v=${v})`);
      const p = kleinPoint(r, u, v);
      assert(approx(Math.hypot(p[0], p[1]), r + f.qr, 1e-12), `径向距离 ρ=r+q_r (u=${u},v=${v})`);
      assert(approx(p[2], f.qz, 1e-12), `轴向 z=q_z (u=${u},v=${v})`);
      const no = kleinNonorientResidual(r, u, v);
      assert(no.pointErr < 1e-12, `不可定向点粘合 P(u+2π,v)=P(u,−v) (u=${u},v=${v})`);
      assert(no.normalErr < 1e-9, `不可定向法向反号 N(u+2π,v)=−N(u,−v) (u=${u},v=${v})`);
    }
  }
  for (const u of [0, 0.8, 2.3, Math.PI, 5.5]) {
    assert(kleinDoubleCircleGap(r, u) < 1e-12, `自交双重点圆 P(u,0)=P(u,π) (u=${u})`);
    assert(vecApprox(kleinPoint(r, u, 0), [r * Math.cos(u), r * Math.sin(u), 0], 1e-12), `双重点圆落 z=0 半径 r 的圆 (u=${u})`);
  }
  // 两分支横截：v=0 与 v=π 处 P_v 不平行
  const fr0 = kleinFrame(r, 0.7, 0), frPi = kleinFrame(r, 0.7, Math.PI);
  assert(norm3([
    fr0.Pv[1] * frPi.Pv[2] - fr0.Pv[2] * frPi.Pv[1],
    fr0.Pv[2] * frPi.Pv[0] - fr0.Pv[0] * frPi.Pv[2],
    fr0.Pv[0] * frPi.Pv[1] - fr0.Pv[1] * frPi.Pv[0],
  ]) > 0.5, '自交圆两分支切向横截不平行');
}

section('三、解析活动标架、基本形式与中心差分独立复算');
{
  const r = 2, u = 0.7, v = 0.9;
  const fr = kleinFrame(r, u, v);
  const fd = kleinCurvatureFD(r, u, v);
  const f = kleinFigure8(u, v);
  const rho = r + f.qr;
  const s = Math.sin(v), s2 = Math.sin(2 * v), c = Math.cos(v), c2 = Math.cos(2 * v);
  assert(approx(fr.E, 0.25 * (s * s + s2 * s2) + rho * rho, 1e-12), 'E=¼(sin²v+sin²2v)+ρ²');
  assert(approx(fr.F, -s * s * s, 1e-12), 'F=−sin³v');
  assert(approx(fr.G, c * c + 4 * c2 * c2, 1e-12), 'G=cos²v+4cos²2v');
  assert(fr.den > 0 && approx(fr.den, fr.E * fr.G - fr.F * fr.F, 1e-12), 'EG−F²>0 处处正则浸入');
  assert(approx(fr.areaDensity, Math.sqrt(fr.den), 1e-12), '面积元 √(EG−F²)');
  assert(approx(norm3(fr.N), 1, 1e-12) && approx(dot3(fr.N, fr.Pu), 0, 1e-12) && approx(dot3(fr.N, fr.Pv), 0, 1e-12), '单位法向 N 正交于切平面');
  assert(approx(kleinMetric(r, u, v).den, fr.den, 1e-12), 'kleinMetric 与 kleinFrame 一致');
  assert(approx(fd.E, fr.E, 1e-7) && approx(fd.F, fr.F, 1e-7) && approx(fd.G, fr.G, 1e-7), '差分第一基本形式与解析一致');
  assert(approx(fd.e, fr.e, 1e-5) && approx(fd.f, fr.f, 1e-5) && approx(fd.g, fr.g, 1e-5), '差分第二基本形式与解析一致');
  assert(approx(fd.H, fr.H, 1e-5) && approx(fd.K, fr.K, 1e-5), '差分 H/K 与解析一致');
}
{
  for (const r of [1.5, 2, 3.5]) {
    for (const u of [0, 1.4, 3.1, 5.2]) {
      for (const v of [0.3, 1.1, 2.7, 4.5]) {
        const fr = kleinFrame(r, u, v);
        const fd = kleinCurvatureFD(r, u, v);
        assert(fr.den > 0, `处处正则 EG−F²>0 (r=${r},u=${u},v=${v})`);
        assert(approx(fd.E, fr.E, 1e-6) && approx(fd.F, fr.F, 1e-6) && approx(fd.G, fr.G, 1e-6), `差分度量一致 (r=${r},u=${u},v=${v})`);
        assert(approx(fd.e, fr.e, 1e-4) && approx(fd.f, fr.f, 1e-4) && approx(fd.g, fr.g, 1e-4), `差分 e/f/g 一致 (r=${r},u=${u},v=${v})`);
        assert(approx(fd.H, fr.H, 1e-4) && approx(fd.K, fr.K, 1e-4), `差分 H/K 一致 (r=${r},u=${u},v=${v})`);
      }
    }
  }
}

section('四、面积与总曲率两级 Simpson（χ=0 总曲率归零）');
{
  for (const r of [1.5, 2, 4]) {
    const lo = kleinSimpsonArea(r, KLEIN_AREA_CHECK_LO);
    const hi = kleinSimpsonArea(r, KLEIN_AREA_CHECK_HI);
    const tLo = kleinSimpsonTotalCurvature(r, KLEIN_AREA_CHECK_LO);
    const tHi = kleinSimpsonTotalCurvature(r, KLEIN_AREA_CHECK_HI);
    assert(Math.abs(hi - lo) / hi < 1e-6, `128²/256² Simpson 面积收敛 (r=${r})`);
    assert(Math.abs(tHi - tLo) / hi < 1e-4, `128²/256² Simpson 总曲率收敛 (r=${r})`);
    assert(Math.abs(tHi) / hi < 1e-6, `Gauss–Bonnet ∫∫K dA=2πχ=0 (r=${r})`);
  }
  assert(approx(kleinSimpsonArea(2, KLEIN_AREA_CHECK_HI), 119.7198621442, 1e-6), '默认 r=2 单次覆盖面积 A≈119.7199');
}

section('五、纯几何解 kleinGeometry');
{
  const g = kleinGeometry({});
  assert(g.ok === true, '默认解成功');
  assert(g.r === 2 && g.axis === 'z' && g.mode === 'both' && g.uLines === 10 && g.vLines === 6 && g.sectionCount === 4 && g.uSteps === 24 && g.vSteps === 32, '默认参数');
  assert(approx(g.area, 119.7198621442, 1e-6) && Math.abs(g.totalCurvature) < 1e-4, '默认面积与总曲率≈0');
  assert(g.kMin < 0 && g.kMax > 0, '高斯曲率有正有负（非恒定曲率）');
  for (const [key, val] of Object.entries(g.checks)) {
    const limit = key === 'curvErr' ? KLEIN_CURV_TOL
      : key === 'areaErr' || key === 'totalCurvErr' || key === 'eulerErr' ? KLEIN_TOTALK_TOL
        : KLEIN_CHECK_EPS;
    assert(Number.isFinite(val) && val <= limit, `默认守恒 ${key}=${val.toExponential(2)} ≤ ${limit}`);
  }
  for (const cmd of [
    { r: 1.5 }, { r: 6 }, { r: 3.5 }, { r: '2.5' },
    { axis: 'x', center: [1, 2, 3] }, { axis: 'y', center: [-2, 0.5, 4] },
    { mode: 'surface' }, { mode: 'sections' }, { mode: 'nonorientable' },
    { uSteps: 32, vSteps: 48 },
  ]) {
    const gg = kleinGeometry(cmd);
    assert(gg.ok === true, `参数组合成功 ${JSON.stringify(cmd)}`);
    if (gg.ok) {
      assert(Math.abs(gg.totalCurvature) / gg.area < 1e-6, `∫∫K dA≈0 (${JSON.stringify(cmd)})`);
      for (const [key, val] of Object.entries(gg.checks)) {
        const limit = key === 'curvErr' ? KLEIN_CURV_TOL
          : key === 'areaErr' || key === 'totalCurvErr' || key === 'eulerErr' ? KLEIN_TOTALK_TOL
            : KLEIN_CHECK_EPS;
        assert(Number.isFinite(val) && val <= limit, `守恒 ${key} ≤ ${limit} (${JSON.stringify(cmd)})`);
      }
    }
  }
  const g1 = kleinGeometry({ axis: 'z', center: [0, 0, 0] });
  const g2 = kleinGeometry({ axis: 'x', center: [5, -3, 2] });
  assert(g1.ok && g2.ok && approx(g1.area, g2.area, 1e-9) && approx(g1.totalCurvature, g2.totalCurvature, 1e-9), '换轴/平移不变性（几何解量与 axis/center 无关）');
  const badGeo = [
    null, undefined, 42, 'kleinbottle3d', [],
    { r: 0.5 }, { r: 1 }, { r: 1.4 }, { r: 7 }, { r: 'x' }, { r: null }, { r: NaN },
    { axis: 'w' }, { axis: 3 }, { mode: 'invalid' },
    { center: [1, 2] }, { center: ['x', 0, 0] },
    { uLines: 2 }, { uLines: 33 }, { uLines: 3.5 },
    { vLines: 1 }, { vLines: 17 },
    { sectionCount: 1 }, { sectionCount: 13 },
    { uSteps: 6 }, { uSteps: 98 }, { uSteps: 9 },
    { vSteps: 6 }, { vSteps: 98 }, { vSteps: 11 },
  ];
  for (const cmd of badGeo) {
    const r = kleinGeometry(cmd);
    assert(r.ok === false && typeof r.error === 'string', `几何脏输入原子拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('六、图元解析 resolveKleinBottle3D');
{
  const cmd = { op: 'kleinbottle3d' };
  const snap = JSON.stringify(cmd);
  const r = resolveKleinBottle3D(cmd);
  assert(r.ok === true && JSON.stringify(cmd) === snap, 'resolve 成功且不修改 cmd');
  assert(r.items.length === r.meta.itemCount && r.items.length === 926, '默认 926 图元与计数一致');
  assert(r.meta.segmentCount === 911 && r.meta.pointCount === 5 && r.meta.labelCount === 10, '图元分类计数自洽');
  assert(r.items.every((it) => typeof it.id === 'string' && it.id.length > 0 && it.id.length <= 64), '全部 id 为 1~64 字符');
  assert(new Set(r.items.map((it) => it.id)).size === r.items.length, '图元 id 无重复');
  assert(r.items.every((it) => ['line', 'point', 'label'].includes(it.type)), '仅生成 line/point/label 图元');
  assert(r.items.every((it) => it.pos.length === 3 && it.rot.length === 3 && it.scale.length === 3), '图元含完整位姿');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('不可定向 P(u+2π,v)=P(u,−v)')), '含不可定向标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('自交双重点圆')), '含自交双重点圆标注');
  assert(r.items.some((it) => it.type === 'label' && it.text.includes('Gauss–Bonnet')), '含 Gauss–Bonnet 读数');
  assert(new Set(r.items.filter((it) => it.type === 'line').map((it) => it.color)).size >= 7, '多色区分曲面/截面/闭合线/自交圆/轴/标架/反法向');
  for (const mode of KLEIN_MODES) {
    const rm = resolveKleinBottle3D({ mode });
    assert(rm.ok === true && rm.items.length > 0, `resolve mode=${mode} 成功`);
    assert(rm.meta.flags.asSurface === (mode === 'both' || mode === 'surface'), `mode=${mode} 曲面开关`);
    assert(rm.meta.flags.asNonorient === (mode === 'both' || mode === 'nonorientable'), `mode=${mode} 不可定向开关`);
    assert(rm.meta.flags.asFrame === (mode === 'both'), `mode=${mode} 标架开关`);
  }
  const custom = resolveKleinBottle3D({
    id: 'kb', r: 3, axis: 'x', center: [1, 2, 3],
    surfaceColor: '#112233', sectionColor: '#abc', closedColor: '#ff0000',
    doubleColor: '#00ff00', axisColor: '#0000ff', frameColor: '#123456',
    pointColor: '#654321', labelColor: '#abcdef', flipColor: '#aabbcc',
    opacity: 0.7, vertexSize: 0.2, labelLift: 0.4, frameScale: 1.2,
    frameU: 1.2, frameV: 2.1, uLines: 5, vLines: 4, sectionCount: 3,
    asFrame: false, asReadouts: false,
    colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888', '#999999'],
  });
  assert(custom.ok === true && custom.meta.surfaceColor === '#112233' && custom.meta.closedColor === '#ff0000', '自定义颜色');
  assert(custom.meta.opacity === 0.7 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 0.4, '自定义样式');
  assert(custom.meta.flags.asFrame === false && custom.meta.flags.asReadouts === false, '显式布尔开关覆盖 mode');
  assert(custom.meta.uLines === 5 && custom.meta.vLines === 4 && custom.meta.sectionCount === 3 && custom.meta.frameU === 1.2 && custom.meta.frameV === 2.1, '自定义线数与标架基点');
  const state = { objects: [{ id: 'kb' }, { id: 'kb_2' }] };
  const stateSnap = JSON.stringify(state);
  const dup = resolveKleinBottle3D({ id: 'kb' }, state);
  assert(dup.ok === true && dup.meta.id === 'kb' && dup.items.every((it) => !['kb', 'kb_2'].includes(it.id)), 'state 已有 id 全部避让');
  assert(JSON.stringify(state) === stateSnap, 'resolve 不修改 state');
  const longId = resolveKleinBottle3D({ id: 's'.repeat(80) }, { objects: [] });
  assert(longId.ok === false && /id 非法/.test(longId.error || ''), '超长 id 原子拒绝（isId 限 64 字符）');
  const badResolve = [
    { r: 0.5 }, { opacity: 'x' }, { surfaceColor: 'red' }, { id: 'bad id!' },
    { vertexSize: 0 }, { labelLift: 9 }, { frameScale: 9 },
    { frameU: 9 }, { frameV: -0.1 }, { asSurface: 'yes' },
    { colors: ['#111111'] }, { colors: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
  ];
  for (const cmd of badResolve) {
    const r = resolveKleinBottle3D(cmd, { objects: [] });
    assert(r.ok === false && typeof r.error === 'string', `resolve 脏输入拒绝 ${JSON.stringify(cmd)}`);
  }
}

section('七、执行器集成');
{
  const api = { add: (it) => it, getState: () => ({ objects: [] }) };
  const rs = applyBoard3DCommands([{ op: 'kleinbottle3d', r: 2 }], api);
  assert(rs.length === 1 && rs[0].op === 'kleinbottle3d' && rs[0].ok === true, '执行器接受 kleinbottle3d');
  assert(rs[0].count === rs[0].created.length && rs[0].meta.r === 2 && rs[0].meta.itemCount === 926, '执行器返回计数与 meta');
  const rs2 = applyBoard3DCommands([{ op: 'kleinbottle3d', r: 0.5 }], api);
  assert(rs2[0].ok === false && /r 需/.test(rs2[0].error || ''), '执行器对非法 r 原子拒绝');
  const rs3 = applyBoard3DCommands([{ op: 'kleinbottle3d' }], { add: () => false, getState: () => ({}) });
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const rs4 = applyBoard3DCommands([{ op: 'point', id: 'p' }], api);
  assert(rs4[0].op === 'point', '3D 分支仍接受基础 3D 命令');
  const live = { objects: [] };
  const liveApi = { add: (it) => { live.objects.push(it); return it; }, getState: () => live };
  const rs5 = applyBoard3DCommands([{ op: 'kleinbottle3d', id: 'dupk' }, { op: 'kleinbottle3d', id: 'dupk' }], liveApi);
  assert(rs5[0].ok === true && rs5[1].ok === true && rs5[1].created.every((it) => it.id !== 'dupk'), '执行器基于最新 state 自动避让已有 id');
}

section('八、协议两侧一致性');
{
  assert(BOARD3D_KLEINBOTTLE_PROMPT.includes('kleinbottle3d'), '提示词含命令名');
  assert(BOARD3D_KLEINBOTTLE_PROMPT.includes('克莱因瓶') && BOARD3D_KLEINBOTTLE_PROMPT.includes('Klein bottle'), '提示词含名称');
  assert(BOARD3D_KLEINBOTTLE_PROMPT.includes('P(u+2π,v)=P(u,−v)') && BOARD3D_KLEINBOTTLE_PROMPT.includes('N(u+2π,v)=−N(u,−v)'), '提示词含不可定向口径');
  assert(BOARD3D_KLEINBOTTLE_PROMPT.includes('mobius3d') && BOARD3D_KLEINBOTTLE_PROMPT.includes('2D'), '提示词含与莫比乌斯带对照与 2D 隔离声明');
  assert(BOARD3D_KLEINBOTTLE_PROMPT_OPS.length === 1 && BOARD3D_KLEINBOTTLE_PROMPT_OPS[0] === 'kleinbottle3d', '提示词 ops 独立成组');
  assert(isKleinBottle3DIntent('画一个克莱因瓶') && isKleinBottle3DIntent('Klein bottle')
    && isKleinBottle3DIntent('Klein 瓶') && isKleinBottle3DIntent('kleinbottle3d'), '意图词命中');
  assert(!isKleinBottle3DIntent('画一个莫比乌斯带') && !isKleinBottle3DIntent('环面')
    && !isKleinBottle3DIntent('Dini 螺旋伪球面') && !isKleinBottle3DIntent('不可定向曲面')
    && !isKleinBottle3DIntent('画一个半径为2的圆'), '意图词隔离（莫比乌斯带/环面/泛称/2D 不误切）');
  assert(KLEIN_INTENT_RE instanceof RegExp, '意图正则导出');
  assert(resolveBoardMode({ detect3d: true }, '画一个 r=2 的克莱因瓶并标出自交双重点圆') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个半径为2的平面圆') === '2d', '后端普通 2D 语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '克莱因瓶 χ=0') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '克莱因瓶') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('九、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_KLEINBOTTLE_PROMPT') > np.lastIndexOf('BOARD3D_DINI_PROMPT'), '新段追加在既有段之后');
  assert(np.includes('BOARD_SYSTEM_PROMPT'), '2D 主干仍在');
}
{
  const h = readHead('ai/board-backend.js').split('\n');
  const n = read('ai/board-backend.js').split('\n');
  assert(n.length === h.length, '后端行数未变（delta=' + (n.length - h.length) + '）');
  const inlineOnly = h.every((line, i) => {
    const now = n[i];
    if (line === now) return true;
    let j = 0;
    for (let k = 0; k < now.length && j < line.length; k++) if (now[k] === line[j]) j++;
    return j === line.length;
  });
  assert(inlineOnly, '后端历史行未被删除或改写（仅行内追加）');
}
{
  const h = readHead('board3d.html').split('\n');
  const n = read('board3d.html').split('\n');
  assert(isSubseq(h, n), 'board3d.html 历史行完整保留、仅追加命令面板项');
  assert(n.join('\n').includes("n:'kleinbottle3d'"), '命令面板登记 kleinbottle3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'dini3d'"), 'D112 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 114 ops')), '注册表注释随 113 条更新');
}
{
  const h = readHead('js/board3d-ai.js').split('\n');
  const n = read('js/board3d-ai.js').split('\n');
  assert(isSubseq(h, n), 'board3d-ai.js 历史行完整保留、仅追加读数列');
}
{
  const ed = read('js/editor.js');
  const cfg = read('js/config.js');
  const wb = read('js/workbench.js');
  assert(ed.includes('@dajiaoai/algeo-sdk') || ed.includes('algeo'), 'editor.js 大角 SDK 引用仍在');
  assert(cfg.includes('appId'), 'config.js appId 配置仍在');
  assert(wb.includes('editor.html') || wb.includes('appId'), 'workbench.js 旧 3D 路由仍在');
}

console.log(`\n通过 ${passed}，失败 ${failed}`);
if (failed > 0) process.exit(1);
