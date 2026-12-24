/**
 * 球面斜航线 / 恒向线（loxodrome3d · D101）无头回归。
 *
 * 覆盖：常量与历史契约、loxodromeGeometry（球面归属、解析/差分恒角 α、
 *       墨卡托直线性与斜率 σ·cotα、弧长 L=R|Δφ|/cosα 与 2048 段折线积分核对、
 *       大圆最短路下界 L≥L_gc、反向/东西向/极端参数、换轴/平移/数字字符串、
 *       mode 三态、脏输入原子拒绝）、resolveLoxodrome3D（图元、开关、样式、
 *       64 字符 id、state 避让、只读）、执行器集成、协议两侧一致性、
 *       协作铁律与硬约束静态复核。
 *
 * 运行：node tests/board3d_loxodrome.mjs
 */
import {
  BOARD3D_LOXODROME_PROMPT, BOARD3D_LOXODROME_PROMPT_OPS,
  LOXODROME_INTENT_RE, isLoxodrome3DIntent,
} from '../ai/board-prompt.js';
import { resolveBoardMode } from '../ai/board-backend.js';
import {
  applyBoard3DCommands, BOARD3D_OPS, BOARD3D_ALL_OPS, BOARD3D_FULL_OPS,
  BOARD3D_LOXODROME_OPS, BOARD3D_ALL_CMDS, COMPLETE_PREFIXES,
} from '../js/board3d-executor.js';
import {
  LOXODROME_R_DEFAULT, LOXODROME_R_MIN, LOXODROME_R_MAX,
  LOXODROME_ALPHA_DEFAULT, LOXODROME_ALPHA_MIN, LOXODROME_ALPHA_MAX,
  LOXODROME_LAT_DEFAULT, LOXODROME_LAT1_DEFAULT, LOXODROME_LAT_MIN, LOXODROME_LAT_MAX,
  LOXODROME_LAT_SPAN_MIN, LOXODROME_LON_DEFAULT, LOXODROME_LON_MIN, LOXODROME_LON_MAX,
  LOXODROME_DIR_DEFAULT, LOXODROME_DIRS, LOXODROME_CHECK_EPS, LOXODROME_ARC_STEPS,
  LOXODROME_SAMPLES_DEFAULT, LOXODROME_SAMPLES_MIN, LOXODROME_SAMPLES_MAX,
  LOXODROME_SLICES_DEFAULT, LOXODROME_SLICES_MIN, LOXODROME_SLICES_MAX,
  LOXODROME_LAT_LINES, LOXODROME_LON_LINES, LOXODROME_BEARING_STATIONS,
  LOXODROME_BEARING_ARC_STEPS, LOXODROME_MODE_DEFAULT, LOXODROME_MODES, LOXODROME_AXES,
  LOXODROME_COLORS, LOXODROME_VERTEX_SIZE_DEFAULT, LOXODROME_VERTEX_SIZE_MIN,
  LOXODROME_VERTEX_SIZE_MAX, LOXODROME_LABEL_LIFT_DEFAULT, LOXODROME_BEARING_SCALE_DEFAULT,
  LOXODROME_BEARING_SCALE_MIN, LOXODROME_BEARING_SCALE_MAX,
  num, parseLoxodromeCenter, loxodromeMercator, loxodromeGeometry, resolveLoxodrome3D,
} from '../js/board3d-loxodrome.js';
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
const approx = (a, b, eps = 2e-3) => Math.abs(a - b) <= eps;
const vecApprox = (a, b, eps = 2e-3) => Array.isArray(a) && a.length === 3 && a.every((x, i) => approx(x, b[i], eps));
const isSubseq = (subArr, arr) => {
  let j = 0;
  for (const x of arr) if (j < subArr.length && subArr[j] === x) j++;
  return j === subArr.length;
};

section('一、常量与历史契约');
assert(BOARD3D_OPS.length === 7 && BOARD3D_ALL_OPS.length === 8 && BOARD3D_FULL_OPS.length === 9, '基础契约 7/8/9 条');
assert(COMPLETE_PREFIXES.length === 46 && COMPLETE_PREFIXES[0].length === 10 && COMPLETE_PREFIXES[45].length === 54, 'COMPLETE_PREFIXES 冻结快照 10~54 条不变');
assert(BOARD3D_ALL_CMDS.length === 113 && BOARD3D_ALL_CMDS[100] === 'loxodrome3d', 'canonical 注册表第 101 条为 loxodrome3d');
assert(BOARD3D_ALL_CMDS[99] === 'viviani3d' && BOARD3D_ALL_CMDS[98] === 'dandelinpara3d', 'D100/D99 末条仍保留、仅追加');
assert(BOARD3D_LOXODROME_OPS.length === 1 && BOARD3D_LOXODROME_OPS[0] === 'loxodrome3d', '新命令独立成组');
assert(!COMPLETE_PREFIXES.some((ops) => ops.includes('loxodrome3d')), '新命令未并入任何历史冻结前缀');
assert(LOXODROME_R_DEFAULT === 3 && LOXODROME_R_MIN === 0.5 && LOXODROME_R_MAX === 20 && LOXODROME_CHECK_EPS === 1e-6, '球半径边界/默认与容差');
assert(LOXODROME_ALPHA_DEFAULT === 45 && LOXODROME_ALPHA_MIN === 5 && LOXODROME_ALPHA_MAX === 85, '恒角 alpha 边界与默认');
assert(LOXODROME_LAT_DEFAULT === -30 && LOXODROME_LAT1_DEFAULT === 50 && LOXODROME_LAT_MIN === -80 && LOXODROME_LAT_MAX === 80 && LOXODROME_LAT_SPAN_MIN === 5, '纬度边界与默认');
assert(LOXODROME_LON_DEFAULT === -60 && LOXODROME_LON_MIN === -360 && LOXODROME_LON_MAX === 360, '经度边界与默认');
assert(LOXODROME_DIR_DEFAULT === 'east' && LOXODROME_DIRS.join('') === 'eastwest', 'dir 默认与枚举');
assert(LOXODROME_ARC_STEPS === 2048, '弧长数值积分段数');
assert(LOXODROME_SAMPLES_DEFAULT === 64 && LOXODROME_SAMPLES_MIN === 12 && LOXODROME_SAMPLES_MAX === 256, '采样边界与默认');
assert(LOXODROME_SLICES_DEFAULT === 32 && LOXODROME_SLICES_MIN === 8 && LOXODROME_SLICES_MAX === 128, '折线分段边界与默认');
assert(LOXODROME_LAT_LINES === 6 && LOXODROME_LON_LINES === 8 && LOXODROME_BEARING_STATIONS.length === 3 && LOXODROME_BEARING_ARC_STEPS === 3, '经纬网与恒角示范常量');
assert(LOXODROME_MODE_DEFAULT === 'both' && LOXODROME_MODES.length === 3 && LOXODROME_AXES.join('') === 'xyz', 'mode 默认与枚举、axis 三轴');
assert(LOXODROME_COLORS.length === 7 && Object.isFrozen(LOXODROME_MODES) && Object.isFrozen(LOXODROME_DIRS) && Object.isFrozen(LOXODROME_AXES) && Object.isFrozen(LOXODROME_COLORS), '配色 7 色、枚举冻结');
assert(LOXODROME_VERTEX_SIZE_DEFAULT === 0.09 && LOXODROME_VERTEX_SIZE_MIN === 0.01 && LOXODROME_VERTEX_SIZE_MAX === 1 && LOXODROME_LABEL_LIFT_DEFAULT === 0.15, '特征点大小/抬升边界与默认');
assert(LOXODROME_BEARING_SCALE_DEFAULT === 0.35 && LOXODROME_BEARING_SCALE_MIN === 0.1 && LOXODROME_BEARING_SCALE_MAX === 1, '恒角箭头比例边界与默认');

section('二、默认几何解与恒向线守恒恒等式');
{
  const g = loxodromeGeometry({});
  assert(g.ok, '默认几何解成功');
  assert(vecApprox(g.center, [0, 0, 0]) && g.axis === 'z' && g.mode === 'both' && g.dir === 'east', '默认 center/axis/mode/dir');
  assert(g.R === 3 && g.alpha === 45 && g.lat0 === -30 && g.lat1 === 50 && g.lon0 === -60, '默认 R/alpha/lat0/lat1/lon0');
  assert(approx(g.lon1, 29.3808, 1e-3), '按 λ(φ)=λ₀+tanα·(m(φ)−m(φ₀)) 算得 λ₁≈29.3808°');
  assert(approx(g.arcLen, 3 * (80 * Math.PI / 180) / Math.cos(Math.PI / 4), 1e-9) && approx(g.arcLen, 5.9238439, 1e-6), '弧长 L=R|Δφ|/cosα≈5.92384');
  assert(approx(g.polyLen, g.arcLen, 1e-6), '2048 段折线弧长与解析弧长一致');
  assert(approx(g.gcLen, 5.8720752, 1e-5) && approx(g.extraRatio, 0.0088161, 1e-4), '大圆最短 L_gc≈5.87208，多走约 0.8816%');
  assert(approx(g.mercScale, 0.25, 1e-9), '默认墨卡托条带自适应比例 0.25');
  for (const [k, v] of Object.entries(g.checks)) {
    assert(Math.abs(v) < 1e-6, `守恒残差 ${k}≈0（${Number(v).toExponential(2)}）`);
  }
  assert(g.pts.length === 64 && g.pts[0].phi === -30 && g.pts[63].phi === 50, '默认 64 个采样点覆盖 φ=−30°→50°');
  assert(approx(g.pts[0].lam, -60) && approx(g.pts[63].lam, 29.3808, 1e-3), '采样首尾经度与 λ₀/λ₁ 一致');
  assert(g.pts.every((pt) => approx(Math.hypot(...pt.P), g.R, 1e-3)), '逐采样点落在球面上（r4 序列化精度内）');
  assert(g.pts.every((pt) => approx(pt.tan[0] ** 2 + pt.tan[1] ** 2 + pt.tan[2] ** 2, 1, 1e-3)), '切向单位化（r4 序列化精度内）');
  assert(approx(loxodromeMercator(0), 0, 1e-12), 'm(0)=0');
  assert(approx(loxodromeMercator(-Math.PI / 6), -0.5493061, 1e-6), 'm(−30°)=ln tan(π/4−π/12)≈−0.5493');
}

section('三、非默认参数、东西向/反向、换轴/平移/数字字符串与极端参数');
{
  const g = loxodromeGeometry({ alpha: 60, dir: 'west', R: 4, lat0: -20, lat1: 40, lon0: 10 });
  assert(g.ok && g.sigma === -1 && approx(g.lon1, -101.0773, 1e-3), '西行 α=60 几何解成功、λ₁≈−101.0773°');
  assert(approx(g.arcLen, 4 * (60 * Math.PI / 180) / Math.cos(60 * Math.PI / 180), 1e-9), '非默认弧长随 R|Δφ|/cosα 缩放');
  assert(g.checks.finiteBearingErr < 1e-6 && g.checks.mercatorErr < 1e-9 && g.checks.arcErr < 1e-6, '非默认参数恒角/墨卡托/弧长残差≈0');

  const rev = loxodromeGeometry({ lat0: 50, lat1: -30 });
  assert(rev.ok && approx(rev.lon1, -149.3808, 1e-3), '反向南行几何解成功、λ₁≈−149.3808°');
  assert(approx(rev.arcLen, g0arc(), 1e-9) && approx(rev.gcLen, g0gc(), 1e-9), '南北反向与时间反演不改变弧长与大圆距离');
  assert(rev.checks.finiteBearingErr < 1e-6, '反向南行恒角差分校验通过');

  const a = loxodromeGeometry({});
  const shifted = loxodromeGeometry({ center: [5, -3, 7] });
  assert(shifted.ok && vecApprox(shifted.center, [5, -3, 7], 1e-9), '整体平移 center 生效');
  assert(approx(shifted.arcLen, a.arcLen, 1e-9) && approx(shifted.gcLen, a.gcLen, 1e-9), '平移不改变几何量');
  for (const axis of LOXODROME_AXES) {
    const g2 = loxodromeGeometry({ axis });
    assert(g2.ok && approx(g2.arcLen, a.arcLen, 1e-9) && approx(g2.gcLen, a.gcLen, 1e-9), `axis=${axis} 几何量不变`);
  }
  for (const mode of LOXODROME_MODES) assert(loxodromeGeometry({ mode }).ok, `mode=${mode} 几何解成功`);
  const strs = loxodromeGeometry({ R: '4', alpha: '30', lat0: '-10', lat1: '40', lon0: '20', samples: '32', center: ['1', '2', '3'], dir: 'west', axis: 'x' });
  assert(strs.ok && strs.R === 4 && strs.alpha === 30 && strs.samples === 32 && vecApprox(strs.center, [1, 2, 3], 1e-9), '数字字符串参数接受');
  assert(num('2.5') === 2.5 && num('abc') === null, 'num 解析');
  assert(vecApprox(parseLoxodromeCenter(['1', '2', '3']), [1, 2, 3]) && parseLoxodromeCenter([1, 2]) === null, 'parseLoxodromeCenter');

  const steep = loxodromeGeometry({ alpha: 85, lat0: -75, lat1: 75, R: 6 });
  assert(steep.ok && steep.mercScale < 0.25 && steep.extraRatio > 5, '极端 α=85 自适应缩小墨卡托条带、多走路长远大于 5 倍');
  const shallow = loxodromeGeometry({ alpha: 5, dir: 'west', lat0: -80, lat1: 80, lon0: -360, R: 0.5 });
  assert(shallow.ok && shallow.extraRatio < 0.01, 'α=5 接近经线、与大圆距离几乎相同');
}
function g0arc() { return loxodromeGeometry({}).arcLen; }
function g0gc() { return loxodromeGeometry({}).gcLen; }

section('四、脏输入原子拒绝');
const geoRejects = [
  null, [], 'x', 3,
  { R: 0 }, { R: 0.4 }, { R: 21 }, { R: 'abc' }, { R: -3 },
  { alpha: 4 }, { alpha: 86 }, { alpha: 0 }, { alpha: 'bad' },
  { lat0: -81 }, { lat0: 81 }, { lat1: -81 }, { lat1: 81 },
  { lat0: 20, lat1: 22 }, { lat0: 20, lat1: 20 },
  { lon0: -361 }, { lon0: 361 }, { lon0: 'bad' },
  { dir: 'north' }, { dir: 3 }, { dir: null },
  { center: [1, 2] }, { center: ['x', 0, 0] }, { center: null },
  { axis: 'w' }, { axis: 3 }, { axis: null },
  { mode: 'x' }, { mode: 3 },
  { samples: 11 }, { samples: 257 }, { samples: 12.5 },
];
for (const c of geoRejects) assert(loxodromeGeometry(c).ok === false, '几何原子拒绝：' + JSON.stringify(c).slice(0, 60));
const resolveRejects = [
  { R: 0 }, { R: 400 }, { alpha: 90 }, { lat0: 90 }, { lat1: -90 }, { lon0: 500 },
  { dir: 'up' }, { mode: 'x' }, { axis: 'q' },
  { samples: 3 }, { samples: 300 }, { slices: 4 }, { slices: 200 }, { slices: 12.5 },
  { vertexSize: 0 }, { vertexSize: 2 }, { labelLift: -1 }, { labelLift: 6 },
  { bearingScale: 0 }, { bearingScale: 2 }, { bearingScale: 'big' },
  { asSphere: 'yes' }, { asCurve: 1 }, { asMeridians: 'no' }, { asBearing: 0 },
  { asGreatCircle: 1 }, { asMercator: 0 }, { asAxis: 1 }, { asLabels: 0 }, { asReadouts: 1 },
  { sphereColor: 'red' }, { curveColor: 'nothex' }, { meridianColor: 'bad' }, { gcColor: 'bad' },
  { mercColor: 'bad' }, { axisColor: 'bad' }, { labelColor: 'bad' },
  { colors: ['#fff'] }, { opacity: 'abc' }, { id: 'bad id' },
];
for (const c of resolveRejects) assert(resolveLoxodrome3D(c).ok === false, 'resolve 原子拒绝：' + JSON.stringify(c).slice(0, 60));

section('五、resolve 图元/开关/样式/id 避让/只读');
{
  const r = resolveLoxodrome3D({}, {});
  assert(r.ok && r.items.length === 745, '默认 745 图元');
  assert(r.meta.segmentCount === 726 && r.meta.pointCount === 5 && r.meta.labelCount === 14, '726 线 / 5 点 / 14 标签');
  assert(r.meta.itemCount === 745 && approx(r.meta.R, 3, 1e-9) && approx(r.meta.alpha, 45, 1e-9), 'meta 计数与半径/恒角读数一致');
  assert(approx(r.meta.arcLen, 5.92384, 1e-4) && approx(r.meta.gcLen, 5.87208, 1e-4) && approx(r.meta.extraRatio, 0.0088, 1e-3), 'meta 弧长/大圆/多走比例读数');
  const curve = resolveLoxodrome3D({ mode: 'curve' }, {});
  const comp = resolveLoxodrome3D({ mode: 'comparison' }, {});
  assert(curve.ok && curve.meta.segmentCount === 544, 'mode=curve 去掉经线64+恒角15+大圆32+墨卡托71，剩 544 线');
  assert(comp.ok && comp.meta.segmentCount === 167, 'mode=comparison 略去球面480+经线64+恒角15，剩 167 线');
  const noSphere = resolveLoxodrome3D({ asSphere: false }, {});
  assert(noSphere.ok && noSphere.meta.segmentCount === 726 - (LOXODROME_LAT_LINES + 1 + LOXODROME_LON_LINES) * 32, 'asSphere=false 去掉球面纬圈7×32+经线8×32=480 线');
  const noCurve = resolveLoxodrome3D({ asCurve: false }, {});
  assert(noCurve.ok && noCurve.meta.segmentCount === 726 - 63, 'asCurve=false 去掉斜航线 63 线');
  const noMer = resolveLoxodrome3D({ asMeridians: false }, {});
  assert(noMer.ok && noMer.meta.segmentCount === 726 - 64, 'asMeridians=false 去掉起终点经线 64 线');
  const noBear = resolveLoxodrome3D({ asBearing: false }, {});
  assert(noBear.ok && noBear.meta.segmentCount === 726 - LOXODROME_BEARING_STATIONS.length * (2 + LOXODROME_BEARING_ARC_STEPS), 'asBearing=false 去掉恒角示范区 15 线');
  const noGc = resolveLoxodrome3D({ asGreatCircle: false }, {});
  assert(noGc.ok && noGc.meta.segmentCount === 726 - 32, 'asGreatCircle=false 去掉大圆对照 32 线');
  const noMerc = resolveLoxodrome3D({ asMercator: false }, {});
  assert(noMerc.ok && noMerc.meta.segmentCount === 726 - 71, 'asMercator=false 去掉墨卡托展开 71 线');
  const off = resolveLoxodrome3D({ asSphere: false, asCurve: false, asMeridians: false, asBearing: false, asGreatCircle: false, asMercator: false, asAxis: false, asLabels: false, asReadouts: false }, {});
  assert(off.ok && off.items.length === 5 && off.items.every((it) => it.type === 'point'), '关闭所有结构后仅保留 5 个特征点');
  const override = resolveLoxodrome3D({ mode: 'curve', asGreatCircle: true, asMercator: true }, {});
  assert(override.ok && override.meta.flags.asGreatCircle && override.meta.flags.asMercator && !override.meta.flags.asBearing, '显式布尔开关优先于 mode 默认');
  const axisR = resolveLoxodrome3D({ axis: 'x' }, {});
  assert(axisR.ok && axisR.meta.axis === 'x' && axisR.items.length === 745, 'axis=x 正常出图、图元数不变');
  const custom = resolveLoxodrome3D({ curveColor: '#123456', mercColor: '#abcdef', slices: 16, samples: 24, vertexSize: 0.2, labelLift: 1, bearingScale: 0.6, opacity: 0.5 }, {});
  assert(custom.ok && custom.meta.curveColor === '#123456' && custom.meta.mercColor === '#abcdef', '自定义颜色生效');
  assert(custom.meta.slices === 16 && custom.meta.samples === 24 && custom.meta.vertexSize === 0.2 && custom.meta.labelLift === 1 && custom.meta.bearingScale === 0.6 && custom.meta.opacity === 0.5, '自定义尺寸/抬升/箭头比例/透明度/分段生效');
  const arr = resolveLoxodrome3D({ colors: ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777'] }, {});
  assert(arr.ok && arr.meta.sphereColor === '#111111' && arr.meta.curveColor === '#222222'
    && arr.meta.meridianColor === '#333333' && arr.meta.gcColor === '#444444'
    && arr.meta.mercColor === '#555555' && arr.meta.axisColor === '#666666' && arr.meta.labelColor === '#777777', '7 色数组生效');
  assert(!resolveLoxodrome3D({ colors: ['#111111', '#222222'] }, {}).ok, 'colors 非 7 色数组原子拒绝');
  const state = { objects: [{ id: 'loxodrome3d_axis' }, { id: 'loxodrome3d_P0' }] };
  const avoid = resolveLoxodrome3D({ id: 'loxodrome3d' }, state);
  assert(avoid.ok && !avoid.items.some((it) => it.id === 'loxodrome3d_axis' || it.id === 'loxodrome3d_P0'), 'state 已用 id 被避让');
  assert(avoid.items.some((it) => it.id.includes('_2')), '冲突 id 追加 _2 后缀');
  const long = resolveLoxodrome3D({ id: 'x'.repeat(64) }, {});
  assert(long.ok && long.items.every((it) => it.id.length <= 64), '64 字符 id 前缀不越界');
  const ids = new Set(r.items.map((it) => it.id));
  assert(ids.size === r.items.length, '默认图元 id 全局唯一');
  const cmdIn = { op: 'loxodrome3d', R: 5, dir: 'west' };
  const frozen = JSON.stringify(cmdIn);
  const stateIn = { objects: [] };
  const stateFrozen = JSON.stringify(stateIn);
  resolveLoxodrome3D(cmdIn, stateIn);
  assert(JSON.stringify(cmdIn) === frozen && JSON.stringify(stateIn) === stateFrozen, '入参与 state 均未被修改（只读）');
}

section('六、执行器集成');
{
  const added = [];
  const api = { add: (it) => { added.push(it); return it.id; }, getState: () => ({}) };
  const rs = applyBoard3DCommands([{ op: 'loxodrome3d', id: 'loxodrome3d' }], api);
  assert(rs.length === 1 && rs[0].op === 'loxodrome3d' && rs[0].ok === true, '执行器命令成功');
  assert(rs[0].count === 745 && added.length === 745, '执行器落地 745 图元');
  assert(approx(rs[0].meta.R, 3, 1e-9) && approx(rs[0].meta.arcLen, 5.92384, 1e-4), '执行器 meta 读数');
  const apiDup = { add: () => true, getState: () => ({ objects: [{ id: 'loxodrome3d_P0' }] }) };
  const rs2 = applyBoard3DCommands([{ op: 'loxodrome3d', id: 'loxodrome3d' }], apiDup);
  assert(rs2[0].ok === true && rs2[0].failed === undefined, '执行器 state 已用 id 被内部避让、正常落地');
  const apiFail = { add: () => null, getState: () => ({}) };
  const rs3 = applyBoard3DCommands([{ op: 'loxodrome3d' }], apiFail);
  assert(rs3[0].ok === false && rs3[0].failed.length > 0, '执行器 api 失败分项报告');
  const apiBad = { add: () => true, getState: () => ({}) };
  const rs4 = applyBoard3DCommands([{ op: 'loxodrome3d', alpha: 90 }], apiBad);
  assert(rs4[0].ok === false && /alpha/.test(rs4[0].error || ''), '执行器对非法 alpha 原子拒绝');
  const rs5 = applyBoard3DCommands([{ op: 'point', id: 'p' }], apiBad);
  assert(rs5[0].op === 'point', '3D 分支仍接受基础 3D 命令');
}

section('七、协议两侧一致性');
{
  assert(BOARD3D_LOXODROME_PROMPT.includes('loxodrome3d'), '提示词含命令名');
  assert(BOARD3D_LOXODROME_PROMPT.includes('斜航线') && BOARD3D_LOXODROME_PROMPT.includes('R|Δφ|/cosα'), '提示词含名称与弧长公式');
  assert(BOARD3D_LOXODROME_PROMPT.includes('墨卡托') && BOARD3D_LOXODROME_PROMPT.includes('2D'), '提示词含墨卡托直线性与 2D 隔离声明');
  assert(BOARD3D_LOXODROME_PROMPT_OPS.length === 1 && BOARD3D_LOXODROME_PROMPT_OPS[0] === 'loxodrome3d', '提示词 ops 独立成组');
  assert(isLoxodrome3DIntent('球面斜航线') && isLoxodrome3DIntent('恒向线')
    && isLoxodrome3DIntent('rhumb line') && isLoxodrome3DIntent('与每条经线等角')
    && isLoxodrome3DIntent('loxodrome3d'), '意图词命中');
  assert(!isLoxodrome3DIntent('画一个球') && !isLoxodrome3DIntent('螺旋线')
    && !isLoxodrome3DIntent('圆柱螺旋线') && !isLoxodrome3DIntent('大圆最短路径')
    && !isLoxodrome3DIntent('维维亚尼曲线') && !isLoxodrome3DIntent('画一条直线')
    && !isLoxodrome3DIntent('球面三角形'), '意图词隔离（2D 直线/圆柱螺旋线/大圆/维维亚尼/球面三角形 不误切）');
  assert(resolveBoardMode({ detect3d: true }, '画一条与经线成45度的球面恒向线') === '3d', '后端 detect3d 走 3D');
  assert(resolveBoardMode({ detect3d: true }, '画一个球') === '2d', '后端普通球语句仍走 2D');
  assert(resolveBoardMode({ mode: '2d' }, '斜航线') === '2d', '显式 mode 优先');
  assert(resolveBoardMode({}, '斜航线') === '2d', '未显式 detect3d 不改 2D 默认');
}

section('八、协作铁律与硬约束静态复核');
{
  const hp = readHead('ai/board-prompt.js');
  const np = read('ai/board-prompt.js');
  assert(np.startsWith(hp), '共享文件 board-prompt.js 纯追加（历史内容逐字保留）');
  assert(np.lastIndexOf('BOARD3D_LOXODROME_PROMPT') > np.lastIndexOf('BOARD3D_VIVIANI_PROMPT'), '新段追加在既有段之后');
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
  assert(n.join('\n').includes("n:'loxodrome3d'"), '命令面板登记 loxodrome3d');
  assert(n.join('\n').includes('./libs/three/three.module.min.js'), '本地 vendor Three.js importmap 未动');
  assert(n.join('\n').includes("n:'viviani3d'"), 'D100 命令面板项仍在');
}
{
  const h = readHead('js/board3d-executor.js').split('\n');
  const n = read('js/board3d-executor.js').split('\n');
  const skip = (l) => l.includes('Canonical 3D command registry');
  assert(isSubseq(h.filter((l) => !skip(l)), n), '执行器历史行完整保留、仅追加式改动');
  assert(n.some((l) => l.includes('all 113 ops')), '注册表注释随 101 条更新');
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
