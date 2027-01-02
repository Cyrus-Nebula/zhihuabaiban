/**
 * 立体画板 AI 面板（路线B · 3D 分支，本轮增量 优先级 3）
 *
 * 与 2D 侧完全平行、互不引用：
 *   - 不 import js/executor.js、不 import js/board.js；
 *   - 命令只经 js/board3d-executor.js 的 applyBoard3DCommands() 执行；
 *   - 固定以 mode:'3d' 调 /api/ai/board，让后端切到 BOARD3D_SYSTEM_PROMPT。
 *
 * 画板副作用全部走 board3dApi（窄接口），本文件只负责面板交互与请求编排。
 */
import { board3dApi } from './board3d.js';
import { applyBoard3DCommands, describeBoard3DState } from './board3d-executor.js';

const CFG = window.DAJIAO_CONFIG || {};
const ENDPOINT = CFG.boardAiEndpoint || '/api/ai/board';

let panel, logEl, inputEl, sendBtn;
const history = [];

const $ = (id) => document.getElementById(id);

function appendLog(role, text) {
  if (!logEl) return;
  const div = document.createElement('div');
  div.className = 'b3d-ai-msg ' + role;
  div.textContent = text;
  logEl.appendChild(div);
  logEl.scrollTop = logEl.scrollHeight;
}

/** 当前场景摘要，作为「当前画板对象」发给 LLM */
function sceneContext() {
  try { return describeBoard3DState(board3dApi.getState()); }
  catch (_) { return '（场景读取失败）'; }
}

async function send() {
  const text = inputEl.value.trim();
  if (!text) return;
  if (!board3dApi.isReady()) {
    appendLog('err', '3D 内核未就绪（当前浏览器可能不支持 WebGL），无法执行命令。');
    return;
  }
  appendLog('user', text);
  history.push({ role: 'user', content: text });
  inputEl.value = '';
  sendBtn.disabled = true;
  sendBtn.textContent = '生成中…';
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: text,
        mode: '3d',
        detect3d: true,
        context: sceneContext(),
        history: history.slice(-10),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.error || 'HTTP ' + res.status);

    // 旧版后端没有 3D 分支时不会返回 mode；有新分支但没切到 3D 属异常，先提示再执行
    if (data.mode && data.mode !== '3d') {
      appendLog('err', `后端按 ${data.mode} 协议应答了，请确认线上 /api/ai/board 已部署 3D 分支。`);
    }

    const cmds = Array.isArray(data.commands) ? data.commands : [];
    if (cmds.length) {
      const results = applyBoard3DCommands(cmds, board3dApi);
      const ok = results.filter((r) => r.ok).length;
      const bad = results.filter((r) => !r.ok);
      let line = `已执行 ${ok}/${results.length} 条 3D 命令`;
      if (bad.length) line += '；失败：' + bad.map((b) => `${b.op || '?'}(${b.error})`).join('、');
      appendLog('ai', line);
      // measure3d 是只读量测命令：把画板按当前场景真实坐标算出的结果逐条展示，
      // 数值以画板返回为准，避免 LLM 在 message 里凭空估算。
      for (const m of results) {
        if (m.ok && m.op === 'measure3d' && m.text) appendLog('ai', '量测：' + m.text);
      }
      // transform3d 是相对变换：展示画板按「当前真实值 + 增量」算出的目标值，
      // 数值以画板返回为准，避免 LLM 在 message 里凭空估算绝对坐标。
      for (const t of results) {
        if (!t.ok || t.op !== 'transform3d' || !t.patch) continue;
        const bits = Object.keys(t.patch)
          .map((k) => `${k}=[${t.patch[k].join(', ')}]`).join('  ');
        appendLog('ai', `变换 ${t.id}：${bits}`);
      }
      // 2026-11-15 D8：ids 批量变换同样逐 id 展示画板算出的目标值；
      // 单 id 结果没有 batch 标记，既有循环与这里互不重复。
      for (const t of results) {
        if (t.op !== 'transform3d' || t.batch !== true || !Array.isArray(t.applied)) continue;
        for (const a of t.applied) {
          const bits = Object.keys(a.patch)
            .map((k) => `${k}=[${a.patch[k].join(', ')}]`).join('  ');
          appendLog('ai', `批量变换 ${a.id}：${bits}`);
        }
      }
      // 2026-11-16 D9：duplicate3d 复制对象展示画板实际新建的 id 与数量。
      for (const d of results) {
        if (!d.ok || d.op !== 'duplicate3d' || !Array.isArray(d.created)) continue;
        const ids = d.created.map((c) => c.id).join('、');
        appendLog('ai', `已复制 ${d.created.length} 个对象：${ids}`);
      }
      // 2026-11-16 D10：radial3d 环形阵列展示画板实际生成的份数、环绕轴与 id。
      for (const r of results) {
        if (!r.ok || r.op !== 'radial3d' || !Array.isArray(r.created)) continue;
        const axis = r.meta && r.meta.axis ? r.meta.axis : '?';
        const ids = r.created.map((c) => c.id).join('、');
        appendLog('ai', `已绕 ${axis} 轴环形阵列 ${r.created.length} 个对象：${ids}`);
      }      // 2026-11-16 D10：radial3d 环形阵列展示画板实际生成的份数、环绕轴与 id。
      for (const r of results) {
        if (!r.ok || r.op !== 'radial3d' || !Array.isArray(r.created)) continue;
        const axis = r.meta && r.meta.axis ? r.meta.axis : '?';
        const ids = r.created.map((c) => c.id).join('、');
        appendLog('ai', `已绕 ${axis} 轴环形阵列 ${r.created.length} 个对象：${ids}`);
      }
      // 2026-11-16 D11：mirror3d 镜像复制展示画板实际生成的副本、镜像平面与位置。
      for (const r of results) {
        if (!r.ok || r.op !== 'mirror3d' || !Array.isArray(r.created)) continue;
        const axis = r.meta && r.meta.axis ? r.meta.axis : '?';
        const through = r.meta && typeof r.meta.through === 'number' ? r.meta.through : 0;
        const c = r.created[0];
        const pos = c && Array.isArray(c.pos) ? c.pos.join(', ') : '';
        appendLog('ai', `已关于 ${axis}=${through} 平面镜像生成 ${c ? c.id : '?'}：pos=[${pos}]`);
      }
      // 2026-11-17 D12：grid3d 网格阵列展示画板实际生成的份数、size 与 id。
      for (const g of results) {
        if (!g.ok || g.op !== 'grid3d' || !Array.isArray(g.created)) continue;
        const size = g.meta && Array.isArray(g.meta.size) ? g.meta.size.join('×') : '?';
        const ids = g.created.map((c) => c.id).join('、');
        appendLog('ai', `已生成 ${size} 网格阵列 ${g.created.length} 个对象：${ids}`);
      }
      // 2026-11-17 D13：align3d 展示画板按当前真实坐标算出的目标轴坐标（数值以画板返回为准）。
      // 2026-11-19 D18：多轴写法（al.axes 数组）优先按 axes 逐轴展示；单轴路径逐字未动。
      for (const al of results) {
        if (!al.ok || al.op !== 'align3d' || !Array.isArray(al.applied)) continue;
        const axes = Array.isArray(al.axes) && al.axes.length ? al.axes : null;
        if (axes) {
          // 多轴：每个对象展示形如 a→x=0,y=-3，数值以画板回读的 patch.pos 为准。
          const bits = al.applied.map((a) => {
            const pos = a.patch && a.patch.pos;
            const kv = axes.map((ax) => `${ax}=${Array.isArray(pos) ? pos[['x', 'y', 'z'].indexOf(ax)] : '?'}`).join(',');
            return `${a.id}→${kv}`;
          }).join('、');
          appendLog('ai', `已在 ${axes.join('/')} 轴对齐 ${al.applied.length} 个对象：${bits}`);
          continue;
        }
        const axis = al.axis || '?';
        const mode = al.mode || '?';
        const bits = al.applied
          .map((a) => `${a.id}→${axis}=${Array.isArray(a.patch && a.patch.pos) ? a.patch.pos[['x', 'y', 'z'].indexOf(axis)] : '?'}`)
          .join('、');
        appendLog('ai', `已按 ${mode} 对齐 ${al.applied.length} 个对象：${bits}`);
      }
      // 2026-11-17 D14：helix3d 展示画板按参数方程生成的螺旋线段数（与 meta 一致）。
      for (const hx of results) {
        if (!hx.ok || hx.op !== 'helix3d') continue;
        const m = hx.meta || {};
        const shape = m.axis ? `绕 ${String(m.axis).toUpperCase()} 轴` : '';
        const turns = m.turns != null ? `、${m.turns} 圈` : '';
        appendLog('ai', `已生成螺旋线 ${hx.created.length} 段${shape ? '（' + shape + turns + '）' : ''}。`);
      }
      // 2026-11-17 D15：bezier3d 展示画板按控制点生成的曲线段数与次数（数值以画板返回为准）。
      for (const bz of results) {
        if (!bz.ok || bz.op !== 'bezier3d') continue;
        const m = bz.meta || {};
        const deg = m.degree != null ? `（${m.degree} 次）` : '';
        appendLog('ai', `已生成贝塞尔曲线 ${bz.created.length} 段${deg}。`);
      }
      // 2026-11-18 D16：arc3d 展示画板按圆心/半径/起止角生成的圆弧段数与扫角（数值以画板返回为准）。
      for (const ac of results) {
        if (!ac.ok || ac.op !== 'arc3d') continue;
        const m = ac.meta || {};
        const sweep = m.sweep != null ? `、扫角 ${m.sweep}°` : '';
        appendLog('ai', `已生成空间圆弧 ${ac.created.length} 段${sweep}。`);
      }
      // 2026-11-19 D17：polyhedron3d 展示画板按标准坐标生成的立体种类 / 顶点 / 棱 / 面数（数值以画板返回为准）。
      for (const ph of results) {
        if (!ph.ok || ph.op !== 'polyhedron3d') continue;
        const m = ph.meta || {};
        const kind = m.kind || '?';
        const v = m.vertexCount != null ? m.vertexCount : '?';
        const e = m.edgeCount != null ? m.edgeCount : '?';
        const f = m.faceCount != null ? m.faceCount : '?';
        const marked = m.labelVertices ? '，已标注顶点' : '';
        appendLog('ai', `已生成正多面体 ${kind}：${v} 顶点 / ${e} 棱 / ${f} 面${marked}。`);
      }
      // 2026-11-19 D19：revolve3d 展示母线点数 / 轴 / 段数 / 经线纬线圈与采样点（数值以画板返回为准）。
      for (const rv of results) {
        if (!rv.ok || rv.op !== 'revolve3d') continue;
        const m = rv.meta || {};
        const axis = m.axis || '?';
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.meridianCount) parts.push(`${m.meridianCount} 经线`);
        if (m.ringCount) parts.push(`${m.ringCount} 纬线圈`);
        if (m.pointCount) parts.push(`${m.pointCount} 标记点`);
        const sweep = m.closed ? '' : `、扫角 ${m.sweep}°`;
        appendLog('ai', `已生成旋转体（绕 ${axis} 轴，母线 ${m.profileCount || '?'} 点）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}${sweep}。`);
      }
      // 2026-11-19 D20：torus3d 展示环心 / 对称轴 / 主圆半径 R / 管半径 r / 经线圆纬线圈与采样点（数值以画板返回为准）。
      for (const tr of results) {
        if (!tr.ok || tr.op !== 'torus3d') continue;
        const m = tr.meta || {};
        const axis = m.axis || '?';
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.meridianCount) parts.push(`${m.meridianCount} 经线圆`);
        if (m.ringCount) parts.push(`${m.ringCount} 纬线圈`);
        if (m.pointCount) parts.push(`${m.pointCount} 标记点`);
        appendLog('ai', `已生成圆环面（绕 ${axis} 轴，主圆 R=${m.R != null ? m.R : '?'}、管半径 r=${m.r != null ? m.r : '?'}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-20 D21：ellipsoid3d 展示极轴 / 三半轴 / 经线纬线圈与采样点（数值以画板返回为准）。
      for (const el of results) {
        if (!el.ok || el.op !== 'ellipsoid3d') continue;
        const m = el.meta || {};
        const axis = m.axis || '?';
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.meridianCount) parts.push(`${m.meridianCount} 经线`);
        if (m.parallelCount) parts.push(`${m.parallelCount} 纬线圈`);
        if (m.pointCount) parts.push(`${m.pointCount} 标记点`);
        appendLog('ai', `已生成椭球（${axis} 轴，半轴 a=${m.a != null ? m.a : '?'}、b=${m.b != null ? m.b : '?'}、c=${m.c != null ? m.c : '?'}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-21 D22：capsule3d 展示对称轴 / 半径 / 两球心距 / 经线纬线圈与采样点（数值以画板返回为准）。
      for (const cp of results) {
        if (!cp.ok || cp.op !== 'capsule3d') continue;
        const m = cp.meta || {};
        const axis = m.axis || '?';
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.meridianCount) parts.push(`${m.meridianCount} 经线`);
        if (m.ringCount) parts.push(`${m.ringCount} 纬线圈`);
        if (m.pointCount) parts.push(`${m.pointCount} 标记点`);
        appendLog('ai', `已生成胶囊体（${axis} 轴，半径 r=${m.radius != null ? m.radius : '?'}、两球心距 h=${m.length != null ? m.length : '?'}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-22 D23：tube3d 展示路径控制点数 / 采样点数 / 管半径 / 截面圆环与母线（数值以画板返回为准）。
      for (const tb of results) {
        if (!tb.ok || tb.op !== 'tube3d') continue;
        const m = tb.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.ringCount) parts.push(`${m.ringCount} 截面圆环`);
        if (m.meridianCount) parts.push(`${m.meridianCount} 母线`);
        if (m.pointCount) parts.push(`${m.pointCount} 标记点`);
        appendLog('ai', `已生成管道（${m.path && m.path.length ? m.path.length : '?'} 个路径控制点 → ${m.sampleCount != null ? m.sampleCount : '?'} 个采样截面，管半径 r=${m.radius != null ? m.radius : '?'}，每段细分 ${m.steps != null ? m.steps : '?'}，截面 ${m.radialSegments != null ? m.radialSegments : '?'} 段）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-22 D24：prism3d 展示底面顶点数 / 拉伸向量与高度 / 底面顶面侧棱与顶点标注（数值以画板返回为准）。
      for (const pr of results) {
        if (!pr.ok || pr.op !== 'prism3d') continue;
        const m = pr.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.baseEdgeCount) parts.push(`${m.baseEdgeCount} 底边`);
        if (m.topEdgeCount) parts.push(`${m.topEdgeCount} 顶边`);
        if (m.sideEdgeCount) parts.push(`${m.sideEdgeCount} 侧棱`);
        if (m.pointCount) parts.push(`${m.pointCount} 顶点球`);
        if (m.labelCount) parts.push(`${m.labelCount} 顶点标注`);
        appendLog('ai', `已生成棱柱（${m.vertexCount != null ? m.vertexCount : '?'} 边形底面，拉伸向量 [${m.vector && m.vector.length ? m.vector.join(',') : '?'}、高度 ${m.height != null ? m.height : '?'}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-22 D25：pyramid3d 展示底面顶点数 / 顶点与抬升方式 / 底面侧棱与顶点标注（数值以画板返回为准）。
      for (const py of results) {
        if (!py.ok || py.op !== 'pyramid3d') continue;
        const m = py.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.baseEdgeCount) parts.push(`${m.baseEdgeCount} 底边`);
        if (m.sideEdgeCount) parts.push(`${m.sideEdgeCount} 侧棱`);
        if (m.pointCount) parts.push(`${m.pointCount} 顶点球`);
        if (m.labelCount) parts.push(`${m.labelCount} 顶点标注`);
        const apexDesc = m.apexMode === 'explicit'
          ? `显式顶点 [${m.apex && m.apex.length ? m.apex.join(',') : '?'}]`
          : `质心沿 ${m.axis || '?'} 抬升 ${m.height != null ? m.height : '?'}`;
        appendLog('ai', `已生成棱锥（${m.vertexCount != null ? m.vertexCount : '?'} 边形底面，${apexDesc}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-22 D26：frustum3d 展示底面顶点数 / 相似比与抬升方式 / 底面顶边侧棱与顶点标注（数值以画板返回为准）。
      for (const fr of results) {
        if (!fr.ok || fr.op !== 'frustum3d') continue;
        const m = fr.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.baseEdgeCount) parts.push(`${m.baseEdgeCount} 底边`);
        if (m.topEdgeCount) parts.push(`${m.topEdgeCount} 顶边`);
        if (m.sideEdgeCount) parts.push(`${m.sideEdgeCount} 侧棱`);
        if (m.pointCount) parts.push(`${m.pointCount} 顶点球`);
        if (m.labelCount) parts.push(`${m.labelCount} 顶点标注`);
        const topDesc = m.topMode === 'explicit'
          ? '显式顶面顶点'
          : `相似比 ${m.ratio != null ? m.ratio : '?'} 沿 ${m.axis || '?'} 抬升 ${m.height != null ? m.height : '?'}`;
        appendLog('ai', `已生成棱台（${m.vertexCount != null ? m.vertexCount : '?'} 边形底面，${topDesc}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-23 D27：vector3d 展示起点→终点、长度与方向、箭头尺寸、杆/底圈/母线与端点标注（数值以画板返回为准）。
      for (const vc of results) {
        if (!vc.ok || vc.op !== 'vector3d') continue;
        const m = vc.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.shaftCount) parts.push(`${m.shaftCount} 杆`);
        if (m.headRingCount) parts.push(`${m.headRingCount} 底圈`);
        if (m.headRibCount) parts.push(`${m.headRibCount} 母线`);
        if (m.pointCount) parts.push(`${m.pointCount} 端点球`);
        if (m.labelCount) parts.push(`${m.labelCount} 端点标注`);
        const dir = m.direction && m.direction.length ? `[${m.direction.join(',')}]` : '?';
        const headDesc = m.headLengthClamped ? `${m.headLength}（已按杆长钳制）` : `${m.headLength}`;
        appendLog('ai', `已生成空间向量（[${m.from && m.from.length ? m.from.join(',') : '?'}] → [${m.to && m.to.length ? m.to.join(',') : '?'}]，长度 ${m.length != null ? m.length : '?'}，方向 ${dir}，箭头长 ${headDesc}/半径 ${m.headRadius != null ? m.headRadius : '?'}/${m.headSegments != null ? m.headSegments : '?'} 分段）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-23 D28：cone3d 展示正/斜圆锥、底面圆心与法向、半径/高（或显式顶点）、底圈/母线与顶点标注（数值以画板返回为准）。
      for (const cc of results) {
        if (!cc.ok || cc.op !== 'cone3d') continue;
        const m = cc.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.baseRingCount) parts.push(`${m.baseRingCount} 底圈`);
        if (m.sideCount) parts.push(`${m.sideCount} 母线`);
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push(`${m.labelCount} 标注`);
        const kind = m.isRight ? '正圆锥' : '斜圆锥';
        const apexDesc = m.apexExplicit
          ? `顶点 [${m.apex && m.apex.length ? m.apex.join(',') : '?'}]`
          : `高 ${m.height != null ? m.height : '?'} 沿 [${m.axis && m.axis.length ? m.axis.join(',') : '?'}]`;
        appendLog('ai', `已生成${kind}（圆心 [${m.base && m.base.length ? m.base.join(',') : '?'}]，半径 ${m.radius != null ? m.radius : '?'}，${apexDesc}，母线 ${m.slantHeight != null ? m.slantHeight : '?'}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-23 D29：cylinder3d 展示正/斜圆柱、底面圆心与法向、半径/高（或显式顶面圆心）、底圈/顶圈/侧母线与圆心标注（数值以画板返回为准）。
      for (const cc of results) {
        if (!cc.ok || cc.op !== 'cylinder3d') continue;
        const m = cc.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.baseRingCount) parts.push(`${m.baseRingCount} 底圈`);
        if (m.topRingCount) parts.push(`${m.topRingCount} 顶圈`);
        if (m.sideCount) parts.push(`${m.sideCount} 侧母线`);
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push(`${m.labelCount} 标注`);
        const kind = m.isRight ? '正圆柱' : '斜圆柱';
        const topDesc = m.topExplicit
          ? `顶面圆心 [${m.top && m.top.length ? m.top.join(',') : '?'}]`
          : `高 ${m.height != null ? m.height : '?'} 沿 [${m.axis && m.axis.length ? m.axis.join(',') : '?'}]`;
        appendLog('ai', `已生成${kind}（圆心 [${m.base && m.base.length ? m.base.join(',') : '?'}]，半径 ${m.radius != null ? m.radius : '?'}，${topDesc}，侧母线长 ${m.sideLength != null ? m.sideLength : '?'}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-23 D30：plane3d 展示中心与法向、宽高与网格、边界/网格/法向量线、角点小球与 O/A/B/C/D 标注（数值以画板返回为准）。
      for (const pc of results) {
        if (!pc.ok || pc.op !== 'plane3d') continue;
        const m = pc.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.borderCount) parts.push(`${m.borderCount} 边界`);
        if (m.gridLineCount) parts.push(`${m.gridLineCount} 网格`);
        if (m.normalCount) parts.push(`${m.normalCount} 法向量`);
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push(`${m.labelCount} 标注`);
        const fromDesc = m.byPoints ? '三点定面' : `法向 [${m.axis && m.axis.length ? m.axis.join(',') : '?'}]`;
        appendLog('ai', `已生成平面面片（中心 [${m.center && m.center.length ? m.center.join(',') : '?'}]，${fromDesc}，宽 ${m.width != null ? m.width : '?'} × 高 ${m.height != null ? m.height : '?'}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-24 D31：conefrustum3d 展示正/斜圆台、下底圆心与法向、上下底半径/高（或显式顶面圆心）、底圈/顶圈/侧母线与圆心标注（数值以画板返回为准）。
      for (const fc of results) {
        if (!fc.ok || fc.op !== 'conefrustum3d') continue;
        const m = fc.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.baseRingCount) parts.push(`${m.baseRingCount} 下底圈`);
        if (m.topRingCount) parts.push(`${m.topRingCount} 上底圈`);
        if (m.sideCount) parts.push(`${m.sideCount} 侧母线`);
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push(`${m.labelCount} 标注`);
        const kind = m.degenerate === 'cone' ? '圆锥（退化）' : (m.degenerate === 'cylinder' ? '圆柱（退化）' : (m.isRight ? '正圆台' : '斜圆台'));
        const topDesc = m.topExplicit
          ? `上底圆心 [${m.top && m.top.length ? m.top.join(',') : '?'}]`
          : `高 ${m.height != null ? m.height : '?'} 沿 [${m.axis && m.axis.length ? m.axis.join(',') : '?'}]`;
        const apexDesc = m.apex ? `，锥顶 [${m.apex.join(',')}]` : '';
        appendLog('ai', `已生成${kind}（圆心 [${m.base && m.base.length ? m.base.join(',') : '?'}]，下底半径 ${m.radiusBottom != null ? m.radiusBottom : '?'} / 上底半径 ${m.radiusTop != null ? m.radiusTop : '?'}，${topDesc}，母线 ${m.slantHeight != null ? m.slantHeight : '?'}${apexDesc}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-24 D32：dihedral3d 展示二面角平面角大小、棱与垂足、两半平面射线与圆弧读数（数值以画板返回为准）。
      for (const dh of results) {
        if (!dh.ok || dh.op !== 'dihedral3d') continue;
        const m = dh.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.edgeCount) parts.push(`${m.edgeCount} 棱`);
        if (m.rayCount) parts.push(`${m.rayCount} 平面角边`);
        if (m.arcCount) parts.push(`${m.arcCount} 圆弧`);
        if (m.chordCount) parts.push(`${m.chordCount} 连线`);
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push(`${m.labelCount} 角度标注`);
        const edgeDesc = m.edge && m.edge.length === 2 ? `[${m.edge[0].join(',')}]→[${m.edge[1].join(',')}]` : '?';
        const footDesc = m.footExplicit ? `显式垂足 [${m.foot && m.foot.length ? m.foot.join(',') : '?'}]` : `垂足 [${m.foot && m.foot.length ? m.foot.join(',') : '?'}]（棱上 ${m.footT != null ? m.footT : '?'}）`;
        appendLog('ai', `已生成二面角（平面角 ${m.angleDeg != null ? m.angleDeg : '?'}°，棱 ${edgeDesc}，${footDesc}，射线长 ${m.rayLength != null ? m.rayLength : '?'} / 弧半径 ${m.arcRadius != null ? m.arcRadius : '?'}${m.arcRadiusClamped ? '（已钳制）' : ''}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-24 D33：lineplane3d 展示线面角大小、斜足/垂足、斜线/垂线/射影与圆弧读数（数值以画板返回为准）。
      for (const lp of results) {
        if (!lp.ok || lp.op !== 'lineplane3d') continue;
        const m = lp.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.lineCount) parts.push('直线');
        if (m.planeCount) parts.push('平面面片');
        if (m.arcCount) parts.push(`${m.arcCount} 圆弧`);
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push('角度标注');
        const footDesc = m.foot && m.foot.length ? `[${m.foot.join(',')}]` : '?';
        const perpDesc = m.perpFoot && m.perpFoot.length ? `[${m.perpFoot.join(',')}]` : '?';
        appendLog('ai', `已生成线面角（${m.angleDeg != null ? m.angleDeg : '?'}°，斜足 ${footDesc}、垂足 ${perpDesc}，斜线长 ${m.rayLength != null ? m.rayLength : '?'} / 弧半径 ${m.arcRadius != null ? m.arcRadius : '?'}${m.arcRadiusClamped ? '（已钳制）' : ''}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-24 D34：pointplane3d 展示点面距、垂足与垂线 / 直角符号 / 法向杆读数（数值以画板返回为准）。
      for (const pp of results) {
        if (!pp.ok || pp.op !== 'pointplane3d') continue;
        const m = pp.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.planeCount) parts.push('平面面片');
        if (m.perpCount) parts.push('垂线段');
        if (m.rightAngleCount) parts.push('直角符号');
        if (m.normalCount) parts.push('法向量杆');
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push('距离/名称标注');
        const footDesc = m.foot && m.foot.length ? `[${m.foot.join(',')}]` : '?';
        appendLog('ai', `已生成点面距（d=${m.distance != null ? m.distance : '?'}，垂足 ${footDesc}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-25 D35：skewline3d 展示异面直线距离、公垂线两端与直角符号读数（数值以画板返回为准）。
      for (const sk of results) {
        if (!sk.ok || sk.op !== 'skewline3d') continue;
        const m = sk.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.lineCount) parts.push('两条直线');
        if (m.commonCount) parts.push('公垂线段');
        if (m.rightAngleCount) parts.push('两处直角符号');
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push('距离/垂足标注');
        const mDesc = m.footM && m.footM.length ? `[${m.footM.join(',')}]` : '?';
        const nDesc = m.footN && m.footN.length ? `[${m.footN.join(',')}]` : '?';
        const kindDesc = m.kind === 'skew' ? '异面' : m.kind === 'parallel' ? '平行' : m.kind === 'intersect' ? '相交' : m.kind === 'collinear' ? '共线' : (m.kind || '?');
        appendLog('ai', `已生成${kindDesc}直线公垂线（d=${m.distance != null ? m.distance : '?'}，垂足 M ${mDesc} / N ${nDesc}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-25 D36：lineangle3d 展示两直线夹角、相交/异面类型与辅助线/圆弧读数（数值以画板返回为准）。
      for (const la of results) {
        if (!la.ok || la.op !== 'lineangle3d') continue;
        const m = la.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.lineCount) parts.push('两条直线');
        if (m.copyCount) parts.push('平行辅助线');
        if (m.rayCount) parts.push('夹角射线');
        if (m.arcCount) parts.push(`${m.arcCount} 段圆弧`);
        if (m.rightAngleCount) parts.push('直角符号');
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push('角度/顶点标注');
        const oDesc = m.origin && m.origin.length ? `[${m.origin.join(',')}]` : '?';
        const kindDesc = m.kind === 'intersect' ? '相交' : m.kind === 'skew' ? '异面' : m.kind === 'parallel' ? '平行' : m.kind === 'collinear' ? '共线' : (m.kind || '?');
        appendLog('ai', `已生成${kindDesc}直线夹角（θ=${m.angleDeg != null ? m.angleDeg : '?'}°，顶点 O ${oDesc}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-25 D37：pointline3d 展示点到直线距离、垂足坐标与各输出项读数（数值以画板返回为准）。
      for (const pl of results) {
        if (!pl.ok || pl.op !== 'pointline3d') continue;
        const m = pl.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.lineCount) parts.push('空间直线');
        if (m.perpCount) parts.push('垂线段');
        if (m.rightAngleCount) parts.push('直角符号');
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push('距离/顶点标注');
        const hDesc = m.foot && m.foot.length ? `[${m.foot.join(',')}]` : '?';
        const clampDesc = m.clamped ? '（垂足已钳制到线段，直角符号省略）' : '';
        appendLog('ai', `已生成点到直线距离（d=${m.distance != null ? m.distance : '?'}，垂足 H ${hDesc}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}${clampDesc}。`);
      }
      // 2026-11-25 D38：relation3d 展示空间平行 / 垂直关系、锚点与符号读数（数值以画板返回为准）。
      for (const rl of results) {
        if (!rl.ok || rl.op !== 'relation3d') continue;
        const m = rl.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.lineCount) parts.push('主体线框');
        if (m.helperDrawn) parts.push('平行辅助线');
        if (m.markCount) parts.push(m.relation === 'parallel' ? '平行记号' : '直角符号');
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push('关系/名称标注');
        const oDesc = m.origin && m.origin.length ? `[${m.origin.join(',')}]` : '?';
        const kindDesc = m.kind === 'line-plane' ? '线面' : '两直线';
        const relDesc = m.relation === 'parallel' ? '∥ 平行' : m.relation === 'perpendicular' ? '⊥ 垂直' : (m.relation || '?');
        appendLog('ai', `已标注${kindDesc}${relDesc}（|dot|=${m.absDot != null ? m.absDot : '?'}，锚点 ${oDesc}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-26 D39：circumsphere3d 展示四点外接球心 / 半径与输出项读数（数值以画板返回为准）。
      for (const cs of results) {
        if (!cs.ok || cs.op !== 'circumsphere3d') continue;
        const m = cs.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.greatCircleCount) parts.push(`${m.greatCircleCount} 正交大圆`);
        if (m.radiusCount) parts.push(`${m.radiusCount} 半径线段`);
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push(`${m.labelCount} 标注`);
        const oDesc = m.center && m.center.length ? `[${m.center.join(',')}]` : '?';
        appendLog('ai', `已生成四点外接球（球心 ${oDesc}，半径 R=${m.radius != null ? m.radius : '?'}，轴 ${m.axis || '?'}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-26 D40：insphere3d 展示四面体内切球的内心 / 半径 / 体积与输出项读数（数值以画板返回为准）。
      for (const is of results) {
        if (!is.ok || is.op !== 'insphere3d') continue;
        const m = is.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.sphereCount) parts.push(`${m.sphereCount} 正交大圆`);
        if (m.edgeCount) parts.push(`${m.edgeCount} 棱`);
        if (m.radiusCount) parts.push(`${m.radiusCount} 半径线段`);
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push(`${m.labelCount} 标注`);
        const iDesc = m.center && m.center.length ? `[${m.center.join(',')}]` : '?';
        appendLog('ai', `已生成四面体内切球（内心 ${iDesc}，半径 r=${m.radius != null ? m.radius : '?'}，体积 V=${m.volume != null ? m.volume : '?'}，轴 ${m.axis || '?'}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-26 D41：euler3d 展示外接球 / 内切球心、R/r/d 与不等式守恒读数（数值以画板返回为准）。
      for (const eu of results) {
        if (!eu.ok || eu.op !== 'euler3d') continue;
        const m = eu.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.edgeCount) parts.push(`${m.edgeCount} 棱`);
        if (m.circumCircleCount) parts.push(`${m.circumCircleCount} 外接大圆`);
        if (m.inCircleCount) parts.push(`${m.inCircleCount} 内切大圆`);
        if (m.radiusCount) parts.push(`${m.radiusCount} 半径线段`);
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push(`${m.labelCount} 标注`);
        const oDesc = m.center && m.center.length ? `[${m.center.join(',')}]` : '?';
        const iDesc = m.incenter && m.incenter.length ? `[${m.incenter.join(',')}]` : '?';
        appendLog('ai', `已生成四面体双球与欧拉不等式（外心 ${oDesc}，内心 ${iDesc}，R=${m.radius != null ? m.radius : '?'}，r=${m.inradius != null ? m.inradius : '?'}，d=${m.centerDistance != null ? m.centerDistance : '?'}，R/r=${m.ratio != null ? m.ratio : '?'}，余量 ${m.margin != null ? m.margin : '?'}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-26 D42：centroid3d 展示四面体重心、3:1 中线比例与体积四等分读数（数值以画板返回为准）。
      for (const ct of results) {
        if (!ct.ok || ct.op !== 'centroid3d') continue;
        const m = ct.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.edgeCount) parts.push(`${m.edgeCount} 棱`);
        if (m.medianCount) parts.push(`${m.medianCount} 中线`);
        if (m.faceMedianCount) parts.push(`${m.faceMedianCount} 面内半中线`);
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push(`${m.labelCount} 标注`);
        const gDesc = m.center && m.center.length ? `[${m.center.join(',')}]` : '?';
        appendLog('ai', `已生成四面体重心与四条中线（重心 ${gDesc}，体积 V=${m.volume != null ? m.volume : '?'}，${m.ratioText || 'P₀G:GG₀=3:1'}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-27 D43：solidmetrics3d 展示正多面体双球、棱长与欧拉公式读数（数值以画板返回为准）。
      for (const sm of results) {
        if (!sm.ok || sm.op !== 'solidmetrics3d') continue;
        const m = sm.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const parts = [];
        if (m.edgeLineCount) parts.push(`${m.edgeLineCount} 棱`);
        if (m.circumCircleCount) parts.push(`${m.circumCircleCount} 外接大圆`);
        if (m.inCircleCount) parts.push(`${m.inCircleCount} 内切大圆`);
        if (m.pointCount) parts.push(`${m.pointCount} 小球`);
        if (m.labelCount) parts.push(`${m.labelCount} 标注`);
        appendLog('ai', `已生成${m.name || '正多面体'}双球与欧拉公式（R=${m.radius != null ? m.radius : '?'}，r=${m.inRadius != null ? m.inRadius : '?'}，a=${m.edgeLength != null ? m.edgeLength : '?'}，${m.eulerText || 'V−E+F=2'}）：${seg} 段${parts.length ? ' / ' + parts.join(' + ') : ''}。`);
      }
      // 2026-11-27 D44：sectionsphere3d 展示平面截球截面圆读数（数值以画板返回为准）。
      for (const ss of results) {
        if (!ss.ok || ss.op !== 'sectionsphere3d') continue;
        const m = ss.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成平面截球截面圆（球心 [${(m.center || []).join(',')}]，R=${m.radius != null ? m.radius : '?'}，d=${m.distance != null ? m.distance : '?'}，r=${m.sectionRadius != null ? m.sectionRadius : '?'}，r²+d²=R²）：${seg} 段。`);
      }
      // 2026-11-27 D45：circumcircle3d 展示空间三点定圆读数（数值以画板返回为准）。
      for (const cc of results) {
        if (!cc.ok || cc.op !== 'circumcircle3d') continue;
        const m = cc.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成空间三点定圆（圆心 [${(m.center || []).join(',')}]，R=${m.radius != null ? m.radius : '?'}，三点到圆心等距、采样点共面）：${seg} 段。`);
      }
      // 2026-11-27 D46：sphericalcap3d 展示球冠 / 球缺 / 球台读数（数值以画板返回为准）。
      for (const sc of results) {
        if (!sc.ok || sc.op !== 'sphericalcap3d') continue;
        const m = sc.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        const kind = m.mode === 'zone' ? '球台' : '球冠';
        appendLog('ai', `已生成${kind}（R=${m.radius != null ? m.radius : '?'}，h=${m.height != null ? m.height : '?'}，a=${m.baseRadius != null ? m.baseRadius : '?'}，S=2πRh=${m.surface != null ? m.surface : '?'}，V=${m.volume != null ? m.volume : '?'}）：${seg} 段。`);
      }
      // 2026-11-27 D47：spheresector3d 展示球扇形 / 球锥读数（数值以画板返回为准）。
      for (const ss of results) {
        if (!ss.ok || ss.op !== 'spheresector3d') continue;
        const m = ss.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成球扇形（R=${m.radius != null ? m.radius : '?'}，h=${m.height != null ? m.height : '?'}，d=${m.distance != null ? m.distance : '?'}，a=${m.baseRadius != null ? m.baseRadius : '?'}，S=${m.surface != null ? m.surface : '?'}，V=2πR²h/3=${m.volume != null ? m.volume : '?'}）：${seg} 段。`);
      }
      // 2026-11-28 D48：sphericalwedge3d 展示球楔 / 球瓣读数（数值以画板返回为准）。
      for (const sw of results) {
        if (!sw.ok || sw.op !== 'sphericalwedge3d') continue;
        const m = sw.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成球楔（R=${m.radius != null ? m.radius : '?'}，α=${m.angleDeg != null ? m.angleDeg : '?'}°，S曲=2αR²=${m.surfaceCurved != null ? m.surfaceCurved : '?'}，S=${m.surface != null ? m.surface : '?'}，V=2αR³/3=${m.volume != null ? m.volume : '?'}）：${seg} 段。`);
      }
      // 2026-11-28 D49：spheresphere3d 展示两球相交公共圆读数（数值以画板返回为准）。
      for (const sph of results) {
        if (!sph.ok || sph.op !== 'spheresphere3d') continue;
        const m = sph.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成两球相交公共圆（r1=${m.radius1 != null ? m.radius1 : '?'}，r2=${m.radius2 != null ? m.radius2 : '?'}，d=${m.distance != null ? m.distance : '?'}，x=${m.planeOffset != null ? m.planeOffset : '?'}，a=√(r1²−x²)=${m.circleRadius != null ? m.circleRadius : '?'}）：${seg} 段。`);
      }
      // 2026-11-28 D50：sectioncylinder3d 展示平面截圆柱截面椭圆读数（数值以画板返回为准）。
      for (const sci of results) {
        if (!sci.ok || sci.op !== 'sectioncylinder3d') continue;
        const m = sci.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成平面截圆柱截面椭圆（r=${m.radius != null ? m.radius : '?'}，θ=${m.angleDeg != null ? m.angleDeg : '?'}°，a=r/sinθ=${m.semiMajor != null ? m.semiMajor : '?'}，b=r=${m.semiMinor != null ? m.semiMinor : '?'}，S=πab=${m.area != null ? m.area : '?'}）：${seg} 段。`);
      }
      // 2026-11-29 D51：sectioncone3d 展示平面截圆锥截面椭圆读数（数值以画板返回为准）。
      for (const scn of results) {
        if (!scn.ok || scn.op !== 'sectioncone3d') continue;
        const m = scn.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成平面截圆锥截面椭圆（α=${m.halfAngleDeg != null ? m.halfAngleDeg : '?'}°，θ=${m.angleDeg != null ? m.angleDeg : '?'}°，a=${m.semiMajor != null ? m.semiMajor : '?'}，b=${m.semiMinor != null ? m.semiMinor : '?'}，S=πab=${m.area != null ? m.area : '?'}）：${seg} 段。`);
      }
      // 2026-11-29 D52：sectionpyramid3d 展示棱锥平行截面读数（数值以画板返回为准）。
      for (const spy of results) {
        if (!spy.ok || spy.op !== 'sectionpyramid3d') continue;
        const m = spy.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成棱锥平行截面（k=${m.ratio != null ? m.ratio : '?'}，S截=k²S底=${m.sectionArea != null ? m.sectionArea : '?'}，V小=k³V=${m.smallVolume != null ? m.smallVolume : '?'}，V台=(1−k³)V=${m.frustumVolume != null ? m.frustumVolume : '?'}）：${seg} 段。`);
      }
      // 2026-11-29 D53：sectionprism3d 展示棱柱平行截面读数（数值以画板返回为准）。
      for (const spr of results) {
        if (!spr.ok || spr.op !== 'sectionprism3d') continue;
        const m = spr.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成棱柱平行截面（k=${m.ratio != null ? m.ratio : '?'}，S截=S底=${m.sectionArea != null ? m.sectionArea : '?'}，V下=kV=${m.lowerVolume != null ? m.lowerVolume : '?'}，V上=(1−k)V=${m.upperVolume != null ? m.upperVolume : '?'}）：${seg} 段。`);
      }
      // 2026-11-29 D54：sectioncuboid3d 展示平面截正方体/长方体截面读数（数值以画板返回为准）。
      for (const scb of results) {
        if (!scb.ok || scb.op !== 'sectioncuboid3d') continue;
        const m = scb.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成${m.sidesName != null ? m.sidesName : '截面'}（截平面 d=${m.height != null ? m.height : '?'}，S截=${m.area != null ? m.area : '?'}，L截=${m.perimeter != null ? m.perimeter : '?'}）：${seg} 段。`);
      }
      // 平面截正八面体截面读数（数值以画板返回为准）。
      for (const soo of results) {
        if (!soo.ok || soo.op !== 'sectionoctahedron3d') continue;
        const m = soo.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成${m.sidesName != null ? m.sidesName : '截面'}（截平面 d=${m.height != null ? m.height : '?'}，S截=${m.area != null ? m.area : '?'}，L截=${m.perimeter != null ? m.perimeter : '?'}，体积=${m.volume != null ? m.volume : '?'}）：${seg} 段。`);
      }
      // 平面截正四面体截面读数（数值以画板返回为准）。
      for (const sot of results) {
        if (!sot.ok || sot.op !== 'sectiontetrahedron3d') continue;
        const m = sot.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成${m.sidesName != null ? m.sidesName : '截面'}（截平面 d=${m.height != null ? m.height : '?'}，S截=${m.area != null ? m.area : '?'}，L截=${m.perimeter != null ? m.perimeter : '?'}，棱长=${m.edge != null ? m.edge : '?'}，体积=${m.volume != null ? m.volume : '?'}）：${seg} 段。`);
      }
      // 平面截正二十面体截面读数（数值以画板返回为准）。
      for (const soi of results) {
        if (!soi.ok || soi.op !== 'sectionicosahedron3d') continue;
        const m = soi.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成${m.sidesName != null ? m.sidesName : '截面'}（截平面 d=${m.height != null ? m.height : '?'}，S截=${m.area != null ? m.area : '?'}，L截=${m.perimeter != null ? m.perimeter : '?'}，棱长=${m.edge != null ? m.edge : '?'}，体积=${m.volume != null ? m.volume : '?'}）：${seg} 段。`);
      }
      // 平面截正十二面体截面读数（数值以画板返回为准）。
      for (const sod of results) {
        if (!sod.ok || sod.op !== 'sectiondodecahedron3d') continue;
        const m = sod.meta || {};
        const seg = m.segmentCount != null ? m.segmentCount : '?';
        appendLog('ai', `已生成${m.sidesName != null ? m.sidesName : '截面'}（截平面 d=${m.height != null ? m.height : '?'}，S截=${m.area != null ? m.area : '?'}，L截=${m.perimeter != null ? m.perimeter : '?'}，棱长=${m.edge != null ? m.edge : '?'}，体积=${m.volume != null ? m.volume : '?'}）：${seg} 段。`);
      }
      // 五种柏拉图立体截面对照表读数（数值以画板返回为准）。
      for (const spl of results) {
        if (!spl.ok || spl.op !== 'sectionplatonic3d') continue;
        const m = spl.meta || {};
        const rows = Array.isArray(m.rows) ? m.rows : [];
        const brief = rows.map((r) => `${r.name} ${r.sides}边 S/R²=${r.normArea != null ? r.normArea : '?'}`).join('；');
        appendLog('ai', `已生成五种柏拉图立体截面对照表（${brief || '行数待回读'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 球面两点大圆与球面最短距离读数（数值以画板返回为准）。
      for (const gc of results) {
        if (!gc.ok || gc.op !== 'greatcircle3d') continue;
        const m = gc.meta || {};
        appendLog('ai', `已生成球面大圆劣弧（球心角 θ=${m.thetaDeg != null ? m.thetaDeg : '?'}°，球面距离 d=${m.distance != null ? m.distance : '?'}，弦长=${m.chord != null ? m.chord : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 球面三角形与球面盈余读数（数值以画板返回为准）。
      for (const st of results) {
        if (!st.ok || st.op !== 'sphericaltriangle3d') continue;
        const m = st.meta || {};
        appendLog('ai', `已生成球面三角形（∠A=${m.angleA != null ? m.angleA : '?'}° / ∠B=${m.angleB != null ? m.angleB : '?'}° / ∠C=${m.angleC != null ? m.angleC : '?'}°，球面盈余 E=${m.excessDeg != null ? m.excessDeg : '?'}°，面积 S=R²E=${m.area != null ? m.area : '?'}，周长 L=${m.perimeter != null ? m.perimeter : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 两平面交线与夹角读数（数值以画板返回为准）。
      for (const pp of results) {
        if (!pp.ok || pp.op !== 'planeplane3d') continue;
        const m = pp.meta || {};
        appendLog('ai', `已求两平面交线（交线方向 w=(${m.dir ? m.dir.join(',') : '?'}），交点 P₀=(${m.point ? m.point.join(',') : '?'})，锐角夹角 θ=${m.angleDeg != null ? m.angleDeg : '?'}°）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 三视图正交投影读数（数值以画板返回为准）。
      for (const tv of results) {
        if (!tv.ok || tv.op !== 'threeview3d') continue;
        const m = tv.meta || {};
        appendLog('ai', `已生成三视图（${m.vertexCount != null ? m.vertexCount : '?'} 顶点 / ${m.edgeCount != null ? m.edgeCount : '?'} 棱，长对正=${m.checkLen != null ? m.checkLen : '?'}、高平齐=${m.checkHeight != null ? m.checkHeight : '?'}、宽相等=${m.checkWidth != null ? m.checkWidth : '?'}）：${m.segmentCount != null ? m.segmentCount : '?'} 段投影线，共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 二面角平分面读数（数值以画板返回为准）。
      for (const bp of results) {
        if (!bp.ok || bp.op !== 'bisectorplane3d') continue;
        const m = bp.meta || {};
        appendLog('ai', `已求二面角平分面（二面角 θ=${m.thetaDeg != null ? m.thetaDeg : '?'}°、半角=${m.halfDeg != null ? m.halfDeg : '?'}°，两平分面垂直校验=${m.perpCheck != null ? m.perpCheck : '?'}、共线校验=${m.lineCheck != null ? m.lineCheck : '?'}）：交线 P₀=(${m.point ? m.point.join(',') : '?'})，共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 三直角四面体读数（数值以画板返回为准）。
      for (const dg of results) {
        if (!dg.ok || dg.op !== 'deguatetrahedron3d') continue;
        const m = dg.meta || {};
        appendLog('ai', `已画三直角四面体（三棱 ${m.lengths ? [m.lengths.a, m.lengths.b, m.lengths.c].join('/') : '?'}，三直角面 S=${m.rightAreas ? [m.rightAreas.OAB, m.rightAreas.OBC, m.rightAreas.OCA].join('/') : '?'}，斜面 S=${m.slantArea != null ? m.slantArea : '?'}，V=${m.volume != null ? m.volume : '?'}，外接球 R=${m.circumRadius != null ? m.circumRadius : '?'}，de Gua 残差=${m.deGuaCheck != null ? m.deGuaCheck : '?'}）：高 h=${m.altitude != null ? m.altitude : '?'}，共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 三垂线定理读数（数值以画板返回为准）。
      for (const tp of results) {
        if (!tp.ok || tp.op !== 'threeperp3d') continue;
        const m = tp.meta || {};
        appendLog('ai', `已画三垂线定理（${m.mode === 'converse' ? '逆定理' : m.mode === 'general' ? '一般恒等式' : '正定理'}：射影 OA=${m.projection && m.projection.length != null ? m.projection.length : '?'}、斜线 PA=${m.slant && m.slant.length != null ? m.slant.length : '?'}、高 h=${m.perpendicular && m.perpendicular.height != null ? m.perpendicular.height : '?'}，d·OA=${m.dotOA != null ? m.dotOA : '?'}、d·PA=${m.dotPA != null ? m.dotPA : '?'}，恒等式残差=${m.identityCheck != null ? m.identityCheck : '?'}）：射影⊥=${m.projPerp}、斜线⊥=${m.slantPerp}，倾角=${m.inclinationDeg != null ? m.inclinationDeg : '?'}°，共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 任意四面体体积 / 混合积读数（数值以画板返回为准）。
      for (const tv of results) {
        if (!tv.ok || tv.op !== 'tetrahedronvolume3d') continue;
        const m = tv.meta || {};
        appendLog('ai', `已画四面体体积（混合积 [u,v,w]=${m.det != null ? m.det : '?'}，体积 V=${m.volume != null ? m.volume : '?'}，平行六面体 6V=${m.parallelotope != null ? m.parallelotope : '?'}；双算残差=${m.detCheck != null ? m.detCheck : '?'}、置换残差=${m.permutationCheck != null ? m.permutationCheck : '?'}、面高守恒=${m.areaHeightCheck != null ? m.areaHeightCheck : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 正四面体对棱垂直 / 对棱中点连线读数（数值以画板返回为准）。
      for (const to of results) {
        if (!to.ok || to.op !== 'tetrahedronortho3d') continue;
        const m = to.meta || {};
        const ds = m.pairs ? m.pairs.map((p) => p.dotOpposite).join('/') : '?';
        appendLog('ai', `已画正四面体对棱垂直（棱长 a=${m.a != null ? m.a : '?'}，三组对棱点积=${ds}≈0，对棱中点连线=${m.connectorLength != null ? m.connectorLength : '?'}=a/√2；三连线互相垂直残差=${m.mutualCheck != null ? m.mutualCheck : '?'}、共重心残差=${m.centroidCheck != null ? m.centroidCheck : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 正方体三球切接读数（数值以画板返回为准）。
      for (const cb of results) {
        if (!cb.ok || cb.op !== 'cubeballs3d') continue;
        const m = cb.meta || {};
        appendLog('ai', `已画正方体三球切接（棱长 a=${m.a != null ? m.a : '?'}，外接球 R=${m.R != null ? m.R : '?'}=√3a/2、棱切球 ρ=${m.rho != null ? m.rho : '?'}=√2a/2、内切球 r=${m.r != null ? m.r : '?'}=a/2，R:ρ:r=√3:√2:1；半径链 R²−ρ²−r²=${m.pythResidual != null ? m.pythResidual : '?'}≈0）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 四面体中点截面读数（数值以画板返回为准）。
      for (const mt of results) {
        if (!mt.ok || mt.op !== 'medialtetrahedron3d') continue;
        const m = mt.meta || {};
        appendLog('ai', `已画四面体中点截面（原体积 V=${m.volume != null ? m.volume : '?'}，四角四面体各 V/8=${m.cornerVolumes ? m.cornerVolumes.join('/') : '?'}、中点八面体 V/2=${m.octaVolume != null ? m.octaVolume : '?'}；四分割残差=${m.splitResidual != null ? m.splitResidual : '?'}≈0、中点棱减半残差=${m.midEdgeResidual != null ? m.midEdgeResidual : '?'}≈0）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 正四面体三球切接读数（数值以画板返回为准）。
      for (const tb of results) {
        if (!tb.ok || tb.op !== 'tetraballs3d') continue;
        const m = tb.meta || {};
        appendLog('ai', `已画正四面体三球切接（棱长 a=${m.a != null ? m.a : '?'}，外接球 R=${m.R != null ? m.R : '?'}=√6a/4、棱切球 ρ=${m.rho != null ? m.rho : '?'}=√2a/4、内切球 r=${m.r != null ? m.r : '?'}=R/3，R:ρ:r=3:√3:1；高 h=${m.h != null ? m.h : '?'}=4r、体积 V=${m.volume != null ? m.volume : '?'}=√2a³/12，等比中项残差 ρ²−R·r=${m.gmResidual != null ? m.gmResidual : '?'}≈0）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 正八面体三球切接读数（数值以画板返回为准）。
      for (const ob of results) {
        if (!ob.ok || ob.op !== 'octaballs3d') continue;
        const m = ob.meta || {};
        appendLog('ai', `已画正八面体三球切接（棱长 a=${m.a != null ? m.a : '?'}，外接球 R=${m.R != null ? m.R : '?'}=√2a/2、棱切球 ρ=${m.rho != null ? m.rho : '?'}=a/2、内切球 r=${m.r != null ? m.r : '?'}=√6a/6，R:ρ:r=√6:√3:√2；体对角线=${m.diag != null ? m.diag : '?'}=2R、体积 V=${m.volume != null ? m.volume : '?'}=√2a³/3，倒数平方残差 1/r²−1/R²−1/ρ²=${m.recipResidual != null ? m.recipResidual : '?'}≈0）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 四面体内切球/旁切球读数（数值以画板返回为准）。
      for (const es of results) {
        if (!es.ok || es.op !== 'exsphere3d') continue;
        const m = es.meta || {};
        appendLog('ai', `已画四面体内切球/旁切球（体积 V=${m.volume != null ? m.volume : '?'}、总表面积 S=${m.surface != null ? m.surface : '?'}，内心 I：内切球 r=3V/S=${m.r != null ? m.r : '?'}；四个旁切球 rᵢ=${m.exRadii ? m.exRadii.join('/') : '?'}，正四面体 r旁=2r=${m.isRegular ? '是' : '否'}；体积分解残差 S·r/3−V=${m.volInCheck != null ? m.volInCheck : '?'}≈0）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 拟柱体/辛普森体积读数（数值以画板返回为准）。
      for (const pz of results) {
        if (!pz.ok || pz.op !== 'prismatoid3d') continue;
        const m = pz.meta || {};
        appendLog('ai', `已画拟柱体并标中截面（S₀=${m.s0 != null ? m.s0 : '?'}、Sₘ=${m.sm != null ? m.sm : '?'}、S₁=${m.s1 != null ? m.s1 : '?'}、h=${m.height != null ? m.height : '?'}，V=h/6(S₀+4Sₘ+S₁)=${m.volume != null ? m.volume : '?'}；${m.isPrism ? '棱柱 V=S₀h' : m.isPyramid ? '棱锥 V=S₀h/3' : m.isFrustum ? '棱台 V=h/3(S₀+√S₀S₁+S₁)' : '一般拟柱体'}；分块 Simpson 残差=${m.volumePartCheck != null ? m.volumePartCheck : '?'}≈0）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 正二十面体三球切接读数（数值以画板返回为准）。
      for (const ib of results) {
        if (!ib.ok || ib.op !== 'icoballs3d') continue;
        const m = ib.meta || {};
        appendLog('ai', `已画正二十面体三球切接（棱长 a=${m.a != null ? m.a : '?'}，12 顶点/30 棱/20 面；外接球 R=${m.R != null ? m.R : '?'}≈√(10+2√5)a/4、棱切球 ρ=${m.rho != null ? m.rho : '?'}≈(1+√5)a/4、内切球 r=${m.r != null ? m.r : '?'}≈√3(3+√5)a/12，r<ρ<R；恒等式 R²+3r²−4ρ²=${m.quadResidual != null ? m.quadResidual : '?'}≈0）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 正十二面体三球切接读数（数值以画板返回为准）。
      for (const db of results) {
        if (!db.ok || db.op !== 'dodecaballs3d') continue;
        const m = db.meta || {};
        appendLog('ai', `已画正十二面体三球切接（棱长 a=${m.a != null ? m.a : '?'}，20 顶点/30 棱/12 面；外接球 R=${m.R != null ? m.R : '?'}≈√3(1+√5)a/4、棱切球 ρ=${m.rho != null ? m.rho : '?'}≈(3+√5)a/4、内切球 r=${m.r != null ? m.r : '?'}≈√(250+110√5)a/20，r<ρ<R；恒等式 R²+15r²−12ρ²=${m.quadResidual != null ? m.quadResidual : '?'}≈0）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 柏拉图立体对偶嵌套读数（数值以画板返回为准）。
      for (const d3 of results) {
        if (!d3.ok || d3.op !== 'dualpolyhedron3d') continue;
        const m = d3.meta || {};
        appendLog('ai', `已画柏拉图立体对偶（${m.name != null ? m.name : '?'} ↔ ${m.dualName != null ? m.dualName : '?'}；拓扑 V${m.vertexCount != null ? m.vertexCount : '?'}/E${m.edgeCount != null ? m.edgeCount : '?'}/F${m.faceCount != null ? m.faceCount : '?'} → 对偶 V${m.dualVertexCount != null ? m.dualVertexCount : '?'}/E${m.dualEdgeCount != null ? m.dualEdgeCount : '?'}/F${m.dualFaceCount != null ? m.dualFaceCount : '?'}，欧拉=${m.dualEuler != null ? m.dualEuler : '?'}；对偶棱⊥原棱残差=${m.perpCheck != null ? m.perpCheck : '?'}≈0）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 长方体表面最短路径读数（数值以画板返回为准）。
      for (const sp of results) {
        if (!sp.ok || sp.op !== 'surfacepath3d') continue;
        const m = sp.meta || {};
        appendLog('ai', `已画长方体表面最短路径（蚂蚁爬行；w=${m.w != null ? m.w : '?'}/h=${m.h != null ? m.h : '?'}/d=${m.d != null ? m.d : '?'}；三展开 xy=${m.candidates && m.candidates[0] ? m.candidates[0].length : '?'}、xz=${m.candidates && m.candidates[1] ? m.candidates[1].length : '?'}、yz=${m.candidates && m.candidates[2] ? m.candidates[2].length : '?'} → 最短=${m.shortest != null ? m.shortest : '?'}（${m.best != null ? m.best.key : '?'}）；折点 |A−F|+|F−B|=展开直线残差=${m.segCheckMax != null ? m.segCheckMax : '?'}≈0，体对角线=${m.bodyDiagonal != null ? m.bodyDiagonal : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 圆柱侧面展开最短路径读数（数值以画板返回为准）。
      for (const cu of results) {
        if (!cu.ok || cu.op !== 'cylunfold3d') continue;
        const m = cu.meta || {};
        appendLog('ai', `已画圆柱侧面展开最短路径（蚂蚁绕柱；r=${m.radius != null ? m.radius : '?'}/h=${m.height != null ? m.height : '?'} 周长=${m.circumference != null ? m.circumference : '?'}；角差 ${m.fromAngle != null ? m.fromAngle : '?'}°→${m.toAngle != null ? m.toAngle : '?'}°；候选绕圈 ${m.candidates ? m.candidates.map((c) => c.k).join('/') : '?'} → 最短=${m.shortest != null ? m.shortest : '?'}（k=${m.best != null ? m.best.k : '?'}）；螺旋弧长残差=${m.arcErr != null ? m.arcErr : '?'}≈0，穿内部弦长=${m.chord3D != null ? m.chord3D : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 圆锥侧面展开最短路径读数（数值以画板返回为准）。
      for (const cn of results) {
        if (!cn.ok || cn.op !== 'coneunfold3d') continue;
        const m = cn.meta || {};
        appendLog('ai', `已画圆锥侧面展开最短路径（蚂蚁绕锥；r=${m.radius != null ? m.radius : '?'}/h=${m.height != null ? m.height : '?'} 母线 L=${m.slant != null ? m.slant : '?'} 扇形张角 Φ=${m.sectorAngle != null ? m.sectorAngle : '?'}rad；母线分数 ${m.fromT != null ? m.fromT : '?'}→${m.toT != null ? m.toT : '?'}、方位 ${m.fromAngle != null ? m.fromAngle : '?'}°→${m.toAngle != null ? m.toAngle : '?'}°；候选绕圈 ${m.candidates ? m.candidates.map((c) => c.k).join('/') : '?'} → 最短=${m.shortest != null ? m.shortest : '?'}（k=${m.best != null ? m.best.k : '?'}）；锥面测地线弧长残差=${m.arcErr != null ? m.arcErr : '?'}≈0，穿内部弦长=${m.chord3D != null ? m.chord3D : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 正方体内接正四面体读数（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'inscribedtetra3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画正方体内接正四面体（相间顶点；棱长 a=${m.edge != null ? m.edge : '?'} 面对角线 s=a√2=${m.s != null ? m.s : '?'} 外接球 R=√3a/2=${m.R != null ? m.R : '?'} 内切球 r=R/3=${m.r != null ? m.r : '?'}；体积 V=a³/3=${m.V != null ? m.V : '?'}、4 角四面体各=${m.cornerV != null ? m.cornerV : '?'}、V+4角=a³=${m.cubeVol != null ? m.cubeVol : '?'}；取向=${m.orientation != null ? m.orientation : '?'}，欧拉=${m.euler != null ? m.euler : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 空间四边形瓦里尼翁平行四边形读数（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'varignon3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画空间四边形瓦里尼翁平行四边形（四边中点共面；对角线 |AC|=${m.AC != null ? m.AC : '?'} / |BD|=${m.BD != null ? m.BD : '?'}；周长 P=|AC|+|BD|=${m.perimeter != null ? m.perimeter : '?'}，面积 S=|AC×BD|/4=${m.area != null ? m.area : '?'}（空间四边形向量面积 ${m.vectorArea != null ? m.vectorArea : '?'} 之半）；中点对角线交于重心=${m.center != null ? m.center.join(',') : '?'},四点不共面 det=${m.volume6 != null ? m.volume6 : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 圆台侧面展开最短路径读数（蚂蚁绕台 / 环扇形 / 台面测地线）
      for (const it of results) {
        if (!it.ok || it.op !== 'frustunfold3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画圆台侧面展开最短路径（R=${m.bottomRadius != null ? m.bottomRadius : '?'} r=${m.topRadius != null ? m.topRadius : '?'} h=${m.height != null ? m.height : '?'}；母线 L=${m.slant != null ? m.slant : '?'} ratio=(R−r)/L=${m.ratio != null ? m.ratio : '?'} 环扇形张角 Φ=${m.sectorAngle != null ? m.sectorAngle : '?'}rad ρ_top=${m.rhoTop != null ? m.rhoTop : '?'} ρ_bottom=${m.rhoBottom != null ? m.rhoBottom : '?'}；最短=${m.shortest != null ? m.shortest : '?'}（k=${m.best && m.best.k != null ? m.best.k : '?'}，合法候选 ${m.candidates != null ? m.candidates.length : '?'} 个、过孔拒绝 ${m.holeReject != null ? m.holeReject : '?'} 个）；展开直线=台面测地线弧长残差=${m.arcErr != null ? m.arcErr : '?'}≈0，穿内部弦长=${m.chord3D != null ? m.chord3D : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 等腰四面体 / 等面四面体读数（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'disphenoid3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画等腰四面体（等面四面体；半轴 x=${m.x != null ? m.x : '?'}/y=${m.y != null ? m.y : '?'}/z=${m.z != null ? m.z : '?'}；对棱 |AB|=|CD|=${m.edges && m.edges.AB != null ? m.edges.AB : '?'}, |AC|=|BD|=${m.edges && m.edges.AC != null ? m.edges.AC : '?'}, |AD|=|BC|=${m.edges && m.edges.AD != null ? m.edges.AD : '?'}；四 face 全等 S_face=${m.Sface != null ? m.Sface : '?'}、S=${m.S != null ? m.S : '?'}；体积 V=8xyz/3=${m.V != null ? m.V : '?'}、外接球 R=${m.R != null ? m.R : '?'}、内切球 r=3V/S=${m.r != null ? m.r : '?'}；外心=重心、欧拉=${m.euler != null ? m.euler : '?'}、R−3r=${m.ineqMargin != null ? m.ineqMargin : '?'}≥0）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 正多面体二面角对照表读数（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'platonicdihedral3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画正多面体二面角对照（${m.solidCn != null ? m.solidCn : '?'} solid=${m.solid != null ? m.solid : '?'}；拓扑 V=${m.V != null ? m.V : '?'}/E=${m.E != null ? m.E : '?'}/F=${m.F != null ? m.F : '?'} 欧拉=${m.euler != null ? m.euler : '?'}=2；外接球 R=${m.radius != null ? m.radius : '?'}、棱长 a=${m.edgeLength != null ? m.edgeLength : '?'}；内二面角 cosθ=−(n₁·n₂)=${m.cosTheta != null ? m.cosTheta : '?'}（理论 ${m.cosTheory != null ? m.cosTheory : '?'}）、θ=${m.thetaDeg != null ? m.thetaDeg : '?'}°）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 阿波罗尼斯球读数（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'apollonius3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画阿波罗尼斯球（k=${m.k != null ? m.k : '?'}、A=(${m.A ? m.A.join(',') : '?'})、B=(${m.B ? m.B.join(',') : '?'})；球心 C=(${m.center ? m.center.join(',') : '?'})、半径 r=${m.radius != null ? m.radius : '?'}；球心分比 |CA|/|CB|=k²=${m.ratioCenter != null ? m.ratioCenter : '?'}(理论 ${m.k2 != null ? m.k2 : '?'})、内分点定比=${m.ratioInterior != null ? m.ratioInterior : '?'}、外分点定比=${m.ratioExterior != null ? m.ratioExterior : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 祖暅原理球体积推导读数（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'zunheng3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画祖暅原理球体积推导（R=${m.R != null ? m.R : '?'};等高截面 S(z)=π(R²−z²)=πR²−πz² 逐层恒等；V柱=${m.Vcyl != null ? m.Vcyl : '?'}−V锥=${m.Vcone != null ? m.Vcone : '?'}=${m.Vring != null ? m.Vring : '?'}=V半球=⅔πR³，数值积分=${m.VhemiNumeric != null ? m.VhemiNumeric : '?'};V球=⁴⁄₃πR³=${m.Vsphere != null ? m.Vsphere : '?'}=2×V半球）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 祖暅球缺/球台体积推导读数（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'zuhengzone3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画祖暅球缺/球台体积推导（R=${m.R != null ? m.R : '?'}，z₁=${m.z1 != null ? m.z1 : '?'}，z₂=${m.z2 != null ? m.z2 : '?'}；等高截面 S(z)=π(R²−z²)=πR²−πz² 逐层恒等；V柱=${m.Vcyl != null ? m.Vcyl : '?'}−V锥台=${m.Vfrustum != null ? m.Vfrustum : '?'}=V球带=${m.Vzone != null ? m.Vzone : '?'}=Vcap(z₁)−Vcap(z₂)=${m.capDiff != null ? m.capDiff : '?'}，数值积分=${m.Vnumeric != null ? m.Vnumeric : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 祖暅球楔体积推导读数（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'zuhengwedge3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画祖暅球楔体积推导（R=${m.R != null ? m.R : '?'}，夹角=${m.angle != null ? m.angle : '?'}°，轴=${m.axis || '?'}；等高截面 S(w)=θ(R²−w²)/2=θR²/2−θw²/2 逐层恒等；V扇形柱=${m.Vcyl != null ? m.Vcyl : '?'}−V双圆锥扇形=${m.Vcone != null ? m.Vcone : '?'}=V楔=${m.Vwedge != null ? m.Vwedge : '?'}=占比×球体积，数值积分=${m.Vnumeric != null ? m.Vnumeric : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 祖暅球扇形体积推导读数（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'zuhengsector3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画祖暅球扇形体积推导（R=${m.R != null ? m.R : '?'}，冠高 h=${m.h != null ? m.h : '?'}，z₁=${m.z1 != null ? m.z1 : '?'}，r₁=${m.r1 != null ? m.r1 : '?'}；锥段 πρ²=πr₁²(w/z₁)² 与球段 π(R²−w²)=πR²−πw² 逐层恒等；V锥=${m.Vcone != null ? m.Vcone : '?'} + V冠=${m.Vcap != null ? m.Vcap : '?'}=V扇形=${m.Vanalytic != null ? m.Vanalytic : '?'}=⅔πR²h，祖暅对照 V柱−V锥台=${m.Vcompare != null ? m.Vcompare : '?'}，球冠面积 S=${m.Scap != null ? m.Scap : '?'}·R/3，数值积分=${m.Vnumeric != null ? m.Vnumeric : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 阿基米德球体积定理（墓碑 2:3:1）读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'archimedes3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画阿基米德球体积定理（R=${m.R != null ? m.R : '?'}，轴=${m.axis || '?'}；S球=π(R²−w²)+S锥=πw²=S柱=πR² 逐层恒等；V球=${m.Vsphere != null ? m.Vsphere : '?'} + V双锥=${m.Vcone != null ? m.Vcone : '?'}=V柱=${m.Vcyl != null ? m.Vcyl : '?'}，比值 ${m.ratio || '?'}，数值积分=${m.Vnumeric != null ? m.Vnumeric : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 阿基米德旋转抛物体体积定理读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'paraboloid3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画旋转抛物体体积定理（R=${m.R != null ? m.R : '?'}，高 h=${m.h != null ? m.h : '?'}，轴=${m.axis || '?'}；S抛=πR²t/h+S逆=πR²(h−t)/h=S柱=πR² 逐层恒等；V抛=${m.Vpara != null ? m.Vpara : '?'}=½πR²h=(3/2)·V锥=${m.Vcone != null ? m.Vcone : '?'}，V抛+V逆=${m.Vinv != null ? m.Vinv : '?'}=V柱=${m.Vcyl != null ? m.Vcyl : '?'}，比值 ${m.ratio || '?'}，数值积分=${m.Vnumeric != null ? m.Vnumeric : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 帕普斯质心旋转体体积定理读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'pappus3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画帕普斯质心旋转体体积定理（R=${m.R != null ? m.R : '?'}，母圆 r=${m.radius != null ? m.radius : '?'}，轴=${m.axis || '?'}；形心路程 Lc=2πR=${m.Lc != null ? m.Lc : '?'}、面积 A=πr²=${m.A != null ? m.A : '?'}、周长 s=2πr=${m.s != null ? m.s : '?'}；V=A·Lc=${m.V != null ? m.V : '?'}=2π²Rr²、S=s·Lc=${m.S != null ? m.S : '?'}=4π²Rr、V/S=${m.ratio != null ? m.ratio : '?'}=r/2）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 牟合方盖体积定理读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'steinmetz3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画牟合方盖（r=${m.r != null ? m.r : '?'}，极轴=${m.axis || '?'}；逐层 S方/S球=4/π 恒定；V盖=16r³/3=${m.Vcap != null ? m.Vcap : '?'}、V球=(π/4)V盖=${m.Vsphere != null ? m.Vsphere : '?'}，V盖=${m.cubeRatio != null ? m.cubeRatio : '?'}=2/3 外接立方体）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 三圆柱公共体读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'tricylinder3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画三圆柱公共体（r=${m.r != null ? m.r : '?'}，极轴=${m.axis || '?'}；A(0)=πr²、|w|=r/√2 分段连续；V=8(2−√2)r³=${m.V != null ? m.V : '?'}、V/V牟=${m.ratio != null ? m.ratio : '?'}=(3/2)(2−√2)、V/(8r³)=${m.cubeRatio != null ? m.cubeRatio : '?'}=2−√2）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 球带面积定理读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'spherezone3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画球带面积定理（R=${m.r != null ? m.r : '?'}，极轴=${m.axis || '?'}；带高 h=${m.h != null ? m.h : '?'}；S=2πRh=${m.S != null ? m.S : '?'}、S柱=2πRh=${m.Scyl != null ? m.Scyl : '?'}、S/S柱=${m.ratio != null ? m.ratio : '?'}=1；全球 4πR²=${m.Sfull != null ? m.Sfull : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 丹德林双球定理读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'dandelin3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画丹德林双球定理（α=${m.alpha != null ? m.alpha : '?'}°、β=${m.beta != null ? m.beta : '?'}°、d=${m.d != null ? m.d : '?'}、轴=${m.axis || '?'}；PF₁+PF₂=2a=${m.focusSum != null ? m.focusSum : '?'}（恒定）；a=${m.a != null ? m.a : '?'}、c=${m.c != null ? m.c : '?'}、b=${m.b != null ? m.b : '?'}；e=c/a=${m.e != null ? m.e : '?'}=cosβ/cosα=${m.eTheory != null ? m.eTheory : '?'};两球 ρ₁=${m.rho1 != null ? m.rho1 : '?'}、ρ₂=${m.rho2 != null ? m.rho2 : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }

      // 丹德林双球定理·双曲线分支读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'dandelinhyper3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画丹德林双球·双曲线（α=${m.alpha != null ? m.alpha : '?'}°、β=${m.beta != null ? m.beta : '?'}°、d=${m.d != null ? m.d : '?'}、轴=${m.axis || '?'}；|PF₁−PF₂|=2a=${m.focusDiff != null ? m.focusDiff : '?'}（恒定）；a=${m.a != null ? m.a : '?'}、b=${m.b != null ? m.b : '?'}、c=${m.c != null ? m.c : '?'}；e=c/a=${m.e != null ? m.e : '?'}=cosβ/cosα=${m.eTheory != null ? m.eTheory : '?'};两球 ρ₁=${m.rho1 != null ? m.rho1 : '?'}、ρ₂=${m.rho2 != null ? m.rho2 : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 丹德林单球定理·抛物线读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'dandelinpara3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画丹德林单球·抛物线（α=${m.alpha != null ? m.alpha : '?'}°、d=${m.d != null ? m.d : '?'}、轴=${m.axis || '?'}；|PF|=dist(P,准线)、离心率 e=1；球心 h=${m.h != null ? m.h : '?'}、ρ=${m.rho != null ? m.rho : '?'}、焦距参数 p=${m.p != null ? m.p : '?'})：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 维维亚尼曲线读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'viviani3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画维维亚尼曲线（R=${m.R != null ? m.R : '?'}、r=${m.r != null ? m.r : '?'}、轴=${m.axis || '?'}、叶=${m.mode || '?'}；xz 投影 w²=R(R−a)；球面窗口面积 S=2R²(π−2)≈${m.windowArea != null ? m.windowArea : '?'}，占球面 ${m.windowRatio != null ? m.windowRatio : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 球面斜航线读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'loxodrome3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画球面斜航线/恒向线（R=${m.R != null ? m.R : '?'}、α=${m.alpha != null ? m.alpha : '?'}°、φ=${m.lat0 != null ? m.lat0 : '?'}°→${m.lat1 != null ? m.lat1 : '?'}°、${m.dir || '?'}；弧长 L=${m.arcLen != null ? m.arcLen : '?'}，大圆最短路 L_gc=${m.gcLen != null ? m.gcLen : '?'}，多走 ${m.extraRatio != null ? m.extraRatio : '?'}；墨卡托投影为直线）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 圆锥曲线第二定义读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'conicdirectrix3d') continue;
        const m = it.meta || {};
        const kindCn = m.kind === 'ellipse' ? '椭圆' : m.kind === 'parabola' ? '抛物线' : m.kind === 'hyperbola' ? '双曲线' : '?';
        appendLog('ai', `已画圆锥曲线第二定义（e=${m.e != null ? m.e : '?'}、d=${m.d != null ? m.d : '?'}、${kindCn}、轴=${m.axis || '?'}；|PF|=e·dist(P,准线)、r=ed/(1−e cosθ)、半通径 p=${m.p != null ? m.p : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 环面纽结读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'torusknot3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画环面纽结 T(${m.p != null ? m.p : '?'},${m.q != null ? m.q : '?'})（R=${m.R != null ? m.R : '?'}、r=${m.r != null ? m.r : '?'}、轴=${m.axis || '?'}；T·n=0、弧长 L=${m.arcLength != null ? m.arcLength : '?'}、ρ∈[${m.rhoMin != null ? m.rhoMin : '?'},${m.rhoMax != null ? m.rhoMax : '?'}]）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 正螺旋面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'helicoid3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画正螺旋面（c=${m.c != null ? m.c : '?'}、U=${m.U != null ? m.U : '?'}、V=${m.V != null ? m.V : '?'}、轴=${m.axis || '?'}；H=0、K=−c²/(u²+c²)²、螺距 h=${m.pitch != null ? m.pitch : '?'}、面积 A=${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 悬链面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'catenoid3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画悬链面（a=${m.a != null ? m.a : '?'}、H=${m.H != null ? m.H : '?'}、V=${m.V != null ? m.V : '?'}、轴=${m.axis || '?'}；H=0、K=−1/(a²cosh⁴(s/a))、喉圆=${m.throatRadius != null ? m.throatRadius : '?'}、边界圆=${m.rimRadius != null ? m.rimRadius : '?'}、面积 A=${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 莫比乌斯带读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'mobius3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画莫比乌斯带（R=${m.R != null ? m.R : '?'}、w=${m.w != null ? m.w : '?'}、轴=${m.axis || '?'}；单侧 N(u+2π,−v)=−N(u,v)、单边界长 L=${m.boundaryLength != null ? m.boundaryLength : '?'}、K=−R²/(4E²)<0、面积 A=${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 单叶双曲面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'hyperboloid3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画单叶双曲面（a=${m.a != null ? m.a : '?'}、c=${m.c != null ? m.c : '?'}、U=${m.U != null ? m.U : '?'}、轴=${m.axis || '?'}；双族直母线与轴恒角=${m.axisAngle != null ? m.axisAngle : '?'}rad、喉圆=${m.throatRadius != null ? m.throatRadius : '?'}、K=−c²/W²<0、面积 A=${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 双曲抛物面/马鞍面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'hyperbolicparaboloid3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画双曲抛物面/马鞍面（a=${m.a != null ? m.a : '?'}、b=${m.b != null ? m.b : '?'}、c=${m.c != null ? m.c : '?'}、轴=${m.axis || '?'}；鞍点主曲率 kₓ=${m.kSaddleX != null ? m.kSaddleX : '?'}、kᵧ=${m.kSaddleY != null ? m.kSaddleY : '?'}、K(O)=${m.kSaddle != null ? m.kSaddle : '?'}、渐近网 e=g=0、面积 A=${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }

      // 恩内佩尔极小曲面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'enneper3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画恩内佩尔极小曲面（R=${m.R != null ? m.R : '?'}、轴=${m.axis || '?'}；H≡0、K=−4/Q⁴、面积 A=${m.area != null ? m.area : '?'}、总曲率=${m.totalCurv != null ? m.totalCurv : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }

      // 伪球面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'pseudosphere3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画伪球面（a=${m.a != null ? m.a : '?'}、s0=${m.s0 != null ? m.s0 : '?'}、S=${m.S != null ? m.S : '?'}、叶=${m.leaves || '?'}、轴=${m.axis || '?'}；K≡−1/a²=${m.K != null ? m.K : '?'}、切线长恒 a、面积 A=${m.area != null ? m.area : '?'}、总曲率=${m.totalCurv != null ? m.totalCurv : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }

      // 双叶双曲面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'twohyperboloid3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画双叶双曲面（a=${m.a != null ? m.a : '?'}、c=${m.c != null ? m.c : '?'}、U=${m.U != null ? m.U : '?'}、叶=${m.leaves || '?'}、轴=${m.axis || '?'}；K=c²/W²>0、顶点 K=${m.vertexK != null ? m.vertexK : '?'}、主曲率半径 a²/c=${m.vertexRadius != null ? m.vertexRadius : '?'}、面积 A=${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // Dini 螺旋伪球面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'dini3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Dini 螺旋伪球面（a=${m.a != null ? m.a : '?'}、b=${m.b != null ? m.b : '?'}、U=${m.U != null ? m.U : '?'}、v∈[${m.v0 != null ? m.v0 : '?'},${m.v1 != null ? m.v1 : '?'}]、轴=${m.axis || '?'}；K≡−1/(a²+b²)=${m.K != null ? m.K : '?'}、螺距 h=${m.pitch != null ? m.pitch : '?'}、面积 A=${m.area != null ? m.area : '?'}、总曲率=${m.totalCurvature != null ? m.totalCurvature : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 克莱因瓶读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'kleinbottle3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画克莱因瓶（r=${m.r != null ? m.r : '?'}、轴=${m.axis || '?'}；不可定向 P(u+2π,v)=P(u,−v)、法向反号残差=${m.nonorientNormalErr != null ? m.nonorientNormalErr : '?'}、面积 A=${m.area != null ? m.area : '?'}、总曲率 ∫∫K dA=${m.totalCurvature != null ? m.totalCurvature : '?'}≈0）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 罗马曲面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'romansurface3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画罗马曲面（Steiner 罗马曲面，a=${m.a != null ? m.a : '?'}、轴=${m.axis || '?'}；RP² 浸入 χ=1 不可定向、对径二重覆盖 P(π−u,v+π)=P(u,v)、3 条二重线、6 个 pinch 点、原点三重点；面积 A=${m.area != null ? m.area : '?'}、总曲率 ∫∫K dA=${m.totalCurvature != null ? m.totalCurvature : '?'}≈2π）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // Scherk 第一曲面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'scherk3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Scherk 第一曲面（双周期极小曲面，a=${m.a != null ? m.a : '?'}、轴=${m.axis || '?'}、周期 πa=${m.period != null ? m.period : '?'}；H≡0、K<0、渐近线闭式 asinh(tan v)∓asinh(tan u)=const、曲面内直线 z=0；单胞腔总曲率 ∫∫K dA=${m.totalCurvature != null ? m.totalCurvature : '?'}≈−2π）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // Scherk 第二曲面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'scherk2nd3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Scherk 第二曲面（周期极小曲面，a=${m.a != null ? m.a : '?'}、轴=${m.axis || '?'}、ρ=${m.rho != null ? m.rho : '?'}、z 向周期 2πa=${m.period != null ? m.period : '?'}；H≡0、K=−sech²u sech²v/a²<0、隐式 sin(z/a)=sinh(x/a)sinh(y/a)、曲面含两条正交坐标轴直线；全曲面总曲率 ∫∫K dA=${m.totalCurvature != null ? m.totalCurvature : '?'}≈−2π）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 克利利亚曲线读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'cleliacurve3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画克利利亚曲线（球面螺旋，R=${m.R != null ? m.R : '?'}、p=${m.p != null ? m.p : '?'}、q=${m.q != null ? m.q : '?'}、轴=${m.axis || '?'}、周期 2πp=${m.period != null ? m.period : '?'}；|P|≡R、φ=(q/p)θ、κ≥1/R、κ(N·er)=−1/R；椭圆积分弧长 L=${m.arcLength != null ? m.arcLength : '?'}、Fenchel 总曲率 ∮κ ds=${m.totalCurvature != null ? m.totalCurvature : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 环面 Villarceau 圆读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'villarceau3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画环面 Villarceau 圆（斜截圆，R=${m.R != null ? m.R : '?'}、r=${m.r != null ? m.r : '?'}、c=√(R²−r²)=${m.c != null ? m.c : '?'}、轴=${m.axis || '?'}、倾角 α=${m.alphaDeg != null ? m.alphaDeg + '°' : '?'}、两圆交角 ψ=${m.crossAngleDeg != null ? m.crossAngleDeg + '°' : '?'}；半径恒 R、κ≡1/R、τ≡0、双切点法向平行、两族叶状结构）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 环面链环读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'toruslink3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画环面链环 T(${m.p != null ? m.p : '?'},${m.q != null ? m.q : '?'})（非互质链环，d=gcd(p,q)=${m.d != null ? m.d : '?'} 条分支，各支型 T(${m.p2 != null ? m.p2 : '?'},${m.q2 != null ? m.q2 : '?'})、两两环绕数 |Lk|=${m.linking != null ? m.linking : '?'}、R=${m.R != null ? m.R : '?'}、r=${m.r != null ? m.r : '?'}、轴=${m.axis || '?'}；各支弧长 L=${m.arcLength != null ? m.arcLength : '?'}、总长 ${m.totalLength != null ? m.totalLength : '?'}、最小间距 ${m.minSep != null ? m.minSep : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 共轭恩内佩尔曲面 / Weierstrass 伴随族读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'conjugateenneper3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画共轭恩内佩尔面 / Weierstrass 伴随族（θ=${m.theta != null ? m.theta : '?'}≈${m.thetaDeg != null ? m.thetaDeg : '?'}°、R=${m.R != null ? m.R : '?'}、轴=${m.axis || '?'}；E=G=Q² 与 θ 无关故全族局部等距、共享高斯映射 N、H≡0、K=−4/Q⁴、渐近方向 ψ₁=${m.psi1 != null ? m.psi1 : '?'}；面积 ${m.area != null ? m.area : '?'}、总曲率 ${m.totalCurv != null ? m.totalCurv : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // Boy 曲面 / Bryant–Kusner 参数化读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'boysurface3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Boy 曲面 / Bryant–Kusner 参数化（a=${m.a != null ? m.a : '?'}、轴=${m.axis || '?'}；RP² 无 pinch 浸入、唯一三重点 O、三重旋转对称、共形 E=G/F=0；面积 ${m.area != null ? m.area : '?'}、Gauss–Bonnet ∫∫K dA=${m.totalCurvature != null ? m.totalCurvature : '?'}≈2π、Willmore ∫∫H² dA=${m.willmore != null ? m.willmore : '?'}≈12π、边界 Möbius 闭曲线长 ${m.boundaryLength != null ? m.boundaryLength : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 交叉帽 / RP² 四次浸入读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'crosscap3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画交叉帽 / cross-cap（a=${m.a != null ? m.a : '?'}、轴=${m.axis || '?'}；F=(BC,2AB,A²−B²) 给 RP² 四次浸入、唯一自交线段 O→T 与两处 pinch 点、过 z 轴椭圆截口；面积 ${m.area != null ? m.area : '?'}≈8.629004 a²、内部正则最小奇异值 ${m.minRegularSigma != null ? m.minRegularSigma : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 环面测地线 / Clairaut 守恒读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'torusgeodesic3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画环面测地线（R=${m.R != null ? m.R : '?'}、r=${m.r != null ? m.r : '?'}、p=${m.p != null ? m.p : '?'}、q=${m.q != null ? m.q : '?'}、分支=${m.branch || '?'}；Clairaut c=${m.clairaut != null ? m.clairaut : '?'}、κ_g≡0 最大切向残差 ${m.maxGeodesicErr != null ? m.maxGeodesicErr : '?'}、闭合残差 ${m.closureErr != null ? m.closureErr : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 环面测地线链环 / 非互质多分支读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'torusgeodesiclink3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画环面测地线链环 T(${m.p != null ? m.p : '?'},${m.q != null ? m.q : '?'})（d=${m.d != null ? m.d : '?'} 条分支，每支型 T(${m.p2 != null ? m.p2 : '?'},${m.q2 != null ? m.q2 : '?'})，R=${m.R != null ? m.R : '?'}、r=${m.r != null ? m.r : '?'}；Clairaut c=${m.clairaut != null ? m.clairaut : '?'}、κ_g≡0 最大切向残差 ${m.maxGeodesicErr != null ? m.maxGeodesicErr : '?'}、两两环绕数 |Lk|=${m.linking != null ? m.linking : '?'}、最小间距 ${m.minGap != null ? m.minGap : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 惠特尼伞 / RP² 奇点局部规范形读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'whitneyumbrella3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画惠特尼伞 / Whitney umbrella（a=${m.a != null ? m.a : '?'}、轴=${m.axis || '?'}；隐式 a·y²=x²·z、唯一 pinch 点 O、自交半直线 P(0,v)=P(0,−v)、z=a 截口正交 ψ=π/2；隐式残差 ${m.maxImplicit != null ? m.maxImplicit : '?'}、曲率中心差分残差 ${m.maxCurvErr != null ? m.maxCurvErr : '?'}、面积≈${m.area != null ? m.area : '?'} a²）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // Delaunay 波节面 / 常平均曲率旋转面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'unduloid3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Delaunay 波节面 / Unduloid（a=${m.a != null ? m.a : '?'}、e=${m.e != null ? m.e : '?'}、波数=${m.waves != null ? m.waves : '?'}、轴=${m.axis || '?'}；H≡1/(2a)=${m.meanCurvature != null ? m.meanCurvature : '?'}、ρ_min=${m.rhoMin != null ? m.rhoMin : '?'}、ρ_max=${m.rhoMax != null ? m.rhoMax : '?'}、单波周期 4aE(e)=${m.period != null ? m.period : '?'}；首积分残差 ${m.maxFirstInt != null ? m.maxFirstInt : '?'}、曲率差分残差 ${m.maxCurvErr != null ? m.maxCurvErr : '?'}、面积≈${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // Delaunay 悬节面 / 自交常平均曲率旋转面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'nodoid3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Delaunay 悬节面 / Nodoid（a=${m.a != null ? m.a : '?'}、e=${m.e != null ? m.e : '?'}、波数=${m.waves != null ? m.waves : '?'}、轴=${m.axis || '?'}；H≡1/(2a)=${m.meanCurvature != null ? m.meanCurvature : '?'}、ρ_min=${m.rhoMin != null ? m.rhoMin : '?'}、ρ_max=${m.rhoMax != null ? m.rhoMax : '?'}、K=0 拐点 ρ=b=${m.b != null ? m.b : '?'}、自交环 ρ*=${m.rhoStar != null ? m.rhoStar : '?'}、单波 Δz=${m.period != null ? m.period : '?'}；首积分残差 ${m.maxFirstInt != null ? m.maxFirstInt : '?'}、E≡a² 残差 ${m.maxE != null ? m.maxE : '?'}、自交间隙 ${m.selfIntGap != null ? m.selfIntGap : '?'}、面积≈${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // Bour 极小曲面 / k=2 Weierstrass 读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'bour3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Bour 极小曲面 k=2 / Weierstrass f=1,g=w²（a=${m.a != null ? m.a : '?'}、R=${m.radius != null ? m.radius : '?'}、轴=${m.axis || '?'}；H≡0、K=−16|w|²/[a²(1+|w|⁴)⁴]、高斯映射次数 ${m.gaussDegree != null ? m.gaussDegree : '?'} ⇒ ∫∫K dA≈${m.totalCurvature != null ? m.totalCurvature : '?'}（精确 −8π）；面积≈${m.area != null ? m.area : '?'}、伸展≈${m.reach != null ? m.reach : '?'}、H 残差 ${m.maxH != null ? m.maxH : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // Dupin 圆纹曲面 / 环面球面反演读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'dupincyclide3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Dupin 圆纹曲面 / Dupin cyclide（R=${m.R != null ? m.R : '?'}、r=${m.tube != null ? m.tube : '?'}、q=${m.q != null ? m.q : '?'}、k=${m.k != null ? m.k : '?'}、轴=${m.axis || '?'}；两族曲率线全为圆弧且 C_u·C_v≡0、四次隐式残差 ${m.maxQuartic != null ? m.maxQuartic : '?'}、共圆残差 ${m.maxCircle != null ? m.maxCircle : '?'}、最小主曲率差 ${m.minUmbilicGap != null ? m.minUmbilicGap : '?'}、面积≈${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // Plücker 锥面 / 直纹三次曲面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'pluckerconoid3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Plücker 锥面 / Plücker conoid（a=${m.a != null ? m.a : '?'}、c=${m.c != null ? m.c : '?'}、f=${m.folds != null ? m.folds : '?'}、轴=${m.axis || '?'}；P_vv≡0 直纹且 F≡0、分布参数 δ=c·f·cos(f·u)、K=−δ²/E²≤0、扭母线切触平面 z=±c、隐式残差 ${m.maxImplicit != null ? m.maxImplicit : '?'}、直纹残差 ${m.maxRuled != null ? m.maxRuled : '?'}、面积≈${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // Cayley 三次直纹面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'cayleyruledcubic3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Cayley 三次直纹面 / Cayley ruled cubic（a=${m.a != null ? m.a : '?'}、b=${m.b != null ? m.b : '?'}、c=${m.c != null ? m.c : '?'}、轴=${m.axis || '?'}；P_vv≡0 直纹、三次隐式 a²c·x·y−b·c·x³−a³b·z=0、∇F=−a²(P_u×P_v)、K≤0、隐式残差 ${m.maxImplicit != null ? m.maxImplicit : '?'}、梯度法向残差 ${m.maxGrad != null ? m.maxGrad : '?'}、面积≈${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
    }
      // Wallis 锥刃读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'wallisconicaledge3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Wallis 锥刃 / Wallis's conical edge（a=${m.a != null ? m.a : '?'}、b=${m.b != null ? m.b : '?'}、c=${m.c != null ? m.c : '?'}、轴=${m.axis || '?'}；四次隐式 (x²+y²)z²−c²[(a²−b²)x²+a²y²]=0、∇F=−2vρ·N₀、F≡0 正交网、K=−ρ′²/E²≤0、隐式残差 ${m.maxImplicit != null ? m.maxImplicit : '?'}、梯度法向残差 ${m.maxGrad != null ? m.maxGrad : '?'}、面积≈${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 波希米亚穹顶读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'bohemiandome3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画波希米亚穹顶 / Bohemian dome（a=${m.a != null ? m.a : '?'}、r=${m.r != null ? m.r : '?'}、轴=${m.axis || '?'}；P(u,v)=(a·cos u, a·sin u+r·cos v, r·sin v)、两族圆但非正交网 F=−a·r·cos u·sin v、四次隐式 ∇F=8y·N₀、H=−y/(2ar·D³)、K=sin u·cos v/(ar·D⁴)、隐式残差 ${m.maxImplicit != null ? m.maxImplicit : '?'}、梯度法向残差 ${m.maxGrad != null ? m.maxGrad : '?'}、面积≈${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 猴鞍面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'monkeysaddle3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画猴鞍面 / Monkey saddle（a=${m.a != null ? m.a : '?'}、R=${m.R != null ? m.R : '?'}、轴=${m.axis || '?'}；z=a(x³−3xy²)、∇F=N₀/r、三条直母线/渐近线 H≡0、H=−27a³r⁵cos3θ/W³、K=−36a²r²/W⁴≤0、隐式残差 ${m.maxImplicit != null ? m.maxImplicit : '?'}、梯度法向残差 ${m.maxGrad != null ? m.maxGrad : '?'}、面积≈${m.area != null ? m.area : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 四维超立方体读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'tesseract3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画四维超立方体 / Tesseract（a=${m.a != null ? m.a : '?'}、eye=${m.eye != null ? m.eye : '?'}、α=${m.alpha != null ? m.alpha : '?'}、β=${m.beta != null ? m.beta : '?'}、轴=${m.axis || '?'}；V=16/E=32/F=24/C=8、欧拉示性数 ${m.euler != null ? m.euler : '?'}、内外边长比 s=${m.scale != null ? m.scale : '?'}、径向共点残差 ${m.maxRadial != null ? m.maxRadial : '?'}、对偶 16-cell 残差 ${m.maxDualErr != null ? m.maxDualErr : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 正十六胞体读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'sixteencell3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画正十六胞体 / 16-cell（a=${m.a != null ? m.a : '?'}、eye=${m.eye != null ? m.eye : '?'}、α=${m.alpha != null ? m.alpha : '?'}、β=${m.beta != null ? m.beta : '?'}、轴=${m.axis || '?'}；V=8/E=24/F=32/C=16、欧拉示性数 ${m.euler != null ? m.euler : '?'}、内外四面体边长比 s=${m.scale != null ? m.scale : '?'}、Schlegel 反演残差 ${m.maxSchlegelInvErr != null ? m.maxSchlegelInvErr : '?'}、对偶 8-cell 残差 ${m.maxDualErr != null ? m.maxDualErr : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }
      // 正二十四胞体读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'twentyfourcell3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画正二十四胞体 / 24-cell（a=${m.a != null ? m.a : '?'}、eye=${m.eye != null ? m.eye : '?'}、α=${m.alpha != null ? m.alpha : '?'}、β=${m.beta != null ? m.beta : '?'}、轴=${m.axis || '?'}；V=24/E=96/F=96/C=24、自对偶、欧拉示性数 ${m.euler != null ? m.euler : '?'}、内外八面体反演比 −s（s=${m.scale != null ? m.scale : '?'}）、超体积 ${m.hyperVolume != null ? m.hyperVolume : '?'}（理论 2a⁴）、自对偶残差 ${m.maxDualErr != null ? m.maxDualErr : '?'}）：共 ${m.itemCount != null ? m.itemCount : '?'} 个图元。`);
      }

      // 正六百胞体读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'sixhundredcell3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画正六百胞体 / 600-cell（a=${m.a != null ? m.a : '?'}、eye=${m.eye != null ? m.eye : '?'}、ℓ=${m.edge != null ? m.edge : '?'}、α=${m.alpha != null ? m.alpha : '?'}、β=${m.beta != null ? m.beta : '?'}、轴=${m.axis || '?'}；V=120/E=720/F=1200/C=600、对偶 120-cell 600/1200/720/120、双欧拉示性数 ${m.euler != null ? m.euler : '?'}/${m.dualEuler != null ? m.dualEuler : '?'}、外胞最小反演比 s=${m.scale != null ? m.scale : '?'}、超体积 ${m.hyperVolume != null ? m.hyperVolume : '?'}（理论 25(√5−1)a⁴/8）、对偶残差 ${m.maxDualErr != null ? m.maxDualErr.toExponential(2) : '?'}、共 ${m.itemCount != null ? m.itemCount : '?'} 个图元）。`);
      }

      // 正一百二十胞体读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'onehundredtwentycell3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画正一百二十胞体 / 120-cell（a=${m.a != null ? m.a : '?'}、eye=${m.eye != null ? m.eye : '?'}、ℓ=${m.edge != null ? m.edge : '?'}、α=${m.alpha != null ? m.alpha : '?'}、β=${m.beta != null ? m.beta : '?'}、轴=${m.axis || '?'}；V=600/E=1200/F=720/C=120、对偶 600-cell 120/720/1200/600、双欧拉示性数 ${m.euler != null ? m.euler : '?'}/${m.dualEuler != null ? m.dualEuler : '?'}、外胞最小反演比 s=${m.scale != null ? m.scale : '?'}、超体积 ${m.hyperVolume != null ? m.hyperVolume : '?'}（理论 30(15+7√5)ℓ³h/4）、对偶残差 ${m.maxDualErr != null ? m.maxDualErr.toExponential(2) : '?'}、共 ${m.itemCount != null ? m.itemCount : '?'} 个图元）。`);
      }

      // Clebsch 对角三次曲面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'clebschcubic3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Clebsch 对角三次曲面（R=${m.R != null ? m.R : '?'}、轴=${m.axis || '?'}；27 条直线=15 实+12 复、3 条在无穷远 W=0、12 条仿射实直线含 3 条过 O 与 9 条过 A/B/C、光滑性最小 |F|=${m.minSingResidual != null ? m.minSingResidual : '?'}（=3/4）、直线恒等残差 ${m.maxLineCoeff != null ? m.maxLineCoeff.toExponential(2) : '?'}、隐式网格残差 ${m.maxImplicit != null ? m.maxImplicit.toExponential(2) : '?'}、共 ${m.itemCount != null ? m.itemCount : '?'} 个图元）。`);
      }

      // Hopf 纤维族读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'hopffibration3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Hopf 纤维族（R=${m.radius != null ? m.radius : '?'}、轴=${m.axis || '?'}；${m.fiberCount != null ? m.fiberCount : '?'} 条纤维=${m.circleCount != null ? m.circleCount : '?'} 圆+${m.lineCount != null ? m.lineCount : '?'} 直线、全部 ${m.checkedPairs != null ? m.checkedPairs : '?'} 对链接数 |Lk|=1、Hopf 映射残差 ${m.maxHopfResidual != null ? m.maxHopfResidual.toExponential(2) : '?'}、解析圆残差 ${m.maxCircleResidual != null ? m.maxCircleResidual.toExponential(2) : '?'}、共 ${m.itemCount != null ? m.itemCount : '?'} 个图元）。`);
      }
      // 正五胞体读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'pentachoron3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画正五胞体 5-cell（a=${m.a != null ? m.a : '?'}、eye=${m.eye != null ? m.eye : '?'}、轴=${m.axis || '?'}；5 顶点/10 棱/10 面/5 胞、棱长 a√(5/2)=${m.edgeLength != null ? m.edgeLength.toFixed(4) : '?'}、超体积 25√5a⁴/384=${m.hyperVolume != null ? m.hyperVolume.toFixed(6) : '?'}、自对偶偏差 ${m.maxDualErr != null ? m.maxDualErr.toExponential(2) : '?'}、共 ${m.itemCount != null ? m.itemCount : '?'} 个图元）。`);
      }
      // Darboux 圆纹曲面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'darbouxcyclide3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Darboux 圆纹曲面（k=${m.k != null ? m.k : '?'}、d=${m.d != null ? m.d : '?'}、轴=${m.axis || '?'}；${m.isDupin ? 'Dupin 正交特例' : '非 Dupin'}，两族圆交角 α=${m.crossAngle != null ? (m.crossAngle * 180 / Math.PI).toFixed(2) : '?'}°、cos α=${m.cosAlpha != null ? m.cosAlpha.toFixed(4) : '?'}、圆半径 ${m.circleRadius != null ? m.circleRadius.toFixed(4) : '?'}、ρ_out/ρ_in=${m.z0Outer != null ? m.z0Outer.toFixed(4) : '?'}/${m.z0Inner != null ? m.z0Inner.toFixed(4) : '?'}、|z|_max=${m.zMax != null ? m.zMax.toFixed(4) : '?'}；隐式残差 ${m.maxImplicitErr != null ? m.maxImplicitErr.toExponential(2) : '?'}`);
      }
      // Kusner 极小曲面与反演 Willmore 曲面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'kusner3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Kusner 极小曲面（p=${m.p != null ? m.p : '?'}、mode=${m.mode || '?'}、轴=${m.axis || '?'}；${m.ends != null ? m.ends : '?'} 个平面端且渐近平面共点于原点、极半径 ρ=${m.rho != null ? m.rho.toFixed(4) : '?'}、𝒲=8πp=${m.willmore != null ? m.willmore.toFixed(4) : '?'}${m.isRP2 ? `（RP² 商 4πp=${m.rp2Willmore != null ? m.rp2Willmore.toFixed(4) : '?'}）` : ''}、全曲率 ${m.totalCurvature != null ? m.totalCurvature.toFixed(4) : '?'}；零导残差 ${m.maxNullErr != null ? m.maxNullErr.toExponential(2) : '?'}、共 ${m.itemCount != null ? m.itemCount : '?'} 个图元）。`);
      }
      // Henneberg 极小曲面读数列（数值以画板返回为准）。
      for (const it of results) {
        if (!it.ok || it.op !== 'henneberg3d') continue;
        const m = it.meta || {};
        appendLog('ai', `已画 Henneberg 极小曲面（uMax=${m.uMax != null ? m.uMax.toFixed(4) : '?'}、mode=${m.mode || '?'}、轴=${m.axis || '?'}；不可定向 RP² 去点商，两条正交直母线 y=±x,z=0 与两条 Neile 抛物线测地线；∫KdA 二重覆盖=${m.totalCurvatureDouble != null ? m.totalCurvatureDouble.toFixed(4) : '?'}、RP² 商=${m.totalCurvatureQuotient != null ? m.totalCurvatureQuotient.toFixed(4) : '?'}；零导残差 ${m.maxNullErr != null ? m.maxNullErr.toExponential(2) : '?'}、有限差分 |H| ${m.maxH != null ? m.maxH.toExponential(2) : '?'}、共 ${m.itemCount != null ? m.itemCount : '?'} 个图元）。`);
      }
    if (data.message) {
      appendLog('ai', data.message);
      history.push({ role: 'assistant', content: data.message });
    }
  } catch (e) {
    appendLog('err', '⚠️ ' + (e && e.message ? e.message : String(e)));
  } finally {
    sendBtn.disabled = false;
    sendBtn.textContent = '生成';
  }
}

function init() {
  panel = $('b3dAiPanel');
  logEl = $('b3dAiLog');
  inputEl = $('b3dAiInput');
  sendBtn = $('b3dAiSend');
  if (!panel || !logEl || !inputEl || !sendBtn) return;

  const openBtn = $('btn-ai3d');
  if (openBtn) openBtn.addEventListener('click', () => { panel.classList.remove('hidden'); inputEl.focus(); });
  const closeBtn = $('b3dAiClose');
  if (closeBtn) closeBtn.addEventListener('click', () => panel.classList.add('hidden'));
  sendBtn.addEventListener('click', send);
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  });
  appendLog('ai', '立体画板 AI 助手已就绪。试试说：「画一个棱长 2 的正方体，标出顶点 A」。');
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
