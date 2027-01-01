# AI 作图回归用例清单

> 路线B 自建画板（board.html + js/board.js + js/executor.js + ai/board-prompt.js + ai/board-backend.js）。
> 目的：把「自然语言描述 → JSON 命令序列」的对照固化下来，每轮 AI 作图质量增量后跑通打勾，
> 防止提示词 / 协议改动把已修好的图形打回原形。
> 命令协议与 `js/executor.js` 一一对应，改协议两边同步改；提示词见 `ai/board-prompt.js`。
> 状态列：✅ 已验证 / ⬜ 待验证（沙箱无头环境无法跑真实 JSXGraph，需有浏览器的环境目视或单测确认）。

## 基础图元

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 1 | 画一个三角形 ABC | `point`×3 → `polygon` points:[A,B,C] | ✅ | 先建点再 polygon |
| 2 | 画圆，圆心 A 半径 3 | `point` A → `circle` center:A radius:3 | ✅ | through 与 radius 二选一 |
| 3 | 画过 (1,2)(3,4) 的直线 | 先建 P1(1,2) P2(3,4) → `line` through:[P1,P2] | ✅ | line 不能直接给裸坐标 |
| 4 | 标出 ∠ABC（B 为顶点） | `angle` points:[A,B,C] | ✅ | 顶点放中间 |
| 5 | 取 AB 中点 M | `midpoint` of:[A,B] | ✅ | 依赖已存在的 A、B |

## 交点与筛选

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 6 | 求抛物线与 x 轴的两个交点 | `function` f1 → `intersect`×2：of:[f1,xaxis] select:left / right | ✅ | 两交点必须两条命令不同 select |
| 7 | 求两圆交点 A、B | `intersect`×2：of:[c1,c2] select:left / right | ✅ | 同上 |
| 8 | 求直线与圆的交点 | `intersect` of:[l1,c1] select:near 或 index | ✅ | 可能 0/1/2 个，缺省取第 0 个 |

## 函数与取值范围

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 9 | 画 y=x²，定义域 [-3,3] | `function` expr:"x^2" from:-3 to:3 | ✅ | from>to 会自动交换 |
| 10 | 只要抛物线在 x 轴上方的部分 | `function` expr:"x^2-4" ymin:0 | ✅ | 值域裁剪用 ymin/ymax |
| 11 | 分段：x<0 画 -x，x≥0 画 x | 两条 `function` 各自 from/to 拼接 | ✅ | 分段需两条曲线 |

## 动态演示（滑动条）

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 12 | 参数 a 控制抛物线开口 | `slider` a → `function` expr:"a*x^2"（slider 必须在前） | ✅ | 滑动条 id 必须先于引用它的命令 |
| 13 | 半径随滑动条 r 变 | `slider` r → `circle` radius:"r" | ✅ | radius 写字符串 id 触发联动 |
| 23 | 画好参数演示后自动播放 | `slider` a → `function` expr:"a*x^2" → `animate` id:"a"（或 ids:["a","b"] / "__all__"，配 pingpong、speed） | ✅ | animate 必须放在滑动条定义之后；它不是画板元素，不进文档 |

## 易错构造（本次增量重点 few-shot）

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 说明 |
|---|------|-----------|------|------|
| 14 | 三角形 BC 边上的高 | `point`×3 → `polygon` → `line` lBC through:[B,C] → `perpendicular` h of:lBC through:A → `intersect` H of:[h,lBC] → `segment` AH → `style` h hidden:true → `measure` angle A,H,B | ✅ | 垂线是全直线，需隐藏并连成线段；measure 自检 ∠AHB≈90° |
| 15 | ∠ABC 的角平分线 | `point` B,A,C → `segment` sBA,sBC → `glider` P on:sBA, Q on:sBC → `midpoint` M of:[P,Q] → `line` bis through:[B,M] | ✅ | 协议无原生角平分线 op，用等距点+中点法；P/Q 用 glider 保证在边上 |
| 16 | 二次函数顶点式（顶点(2,3)开口向下） | `function` expr:"3-(x-2)^2" → `point` V(2,3) → `measure` evaluate expr:"3-(x-2)^2" x:2 | ✅ | 写成 "3-(x-2)^2" 避免负号/幂歧义；measure 核对 x=2→3 |
| 17 | 几何变换：向右平移 3 上移 1 | 原 `point`/`polygon` tri → `transform` id:tri2 of:tri type:translate by:[3,1] | ✅ | 本轮起有原生 transform op，不再手算坐标；of 必须已存在 |
| 21 | 几何变换：绕原点逆时针旋转 90° | `transform` id:tri3 of:tri type:rotate angle:90 center:[0,0]（center 省缺即原点） | ✅ | 角度用度；center 可写点 id 或 [x,y] |
| 22 | 几何变换：关于直线 BC 对称 | 先 `line` lBC through:[B,C] → `transform` id:triS of:tri type:reflect axis:lBC | ✅ | 轴对称用 axis（直线/线段 id）；中心对称则用 center |
| 53 | 几何变换：以原点为位似中心、位似比 2 放大三角形（相似/位似变换） | 原 `polygon` tri → `transform` id:triH of:tri type:scale k:2 center:[0,0]（整份副本落点，圆/多边形半径随 \|k\| 缩放）；逐顶点核对可对单点 `transform` Ap of:A type:scale k:2 center:[0,0] → `verify` kind:distance of:["O","Ap"] expect:2.828 tol:0.05 | ⬜ | 本轮（2026-11-14）起有原生 scale（位似/相似）：k>1 放大、0<k<1 缩小、k<0 反向（含中心对称）；center 省缺即原点；不要再逐点手算乘以 k 的坐标；见 `ai/board-prompt.js` 例19 |

## 样式与标注（线型 / 颜色 / 标签，本轮新增）

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 25 | 三角形描红加粗 | `polygon` tri → `style` target:tri color:"#E11D48" strokeWidth:3 | ✅ | color 同时改描边+填充；strokeWidth 为像素线宽 |
| 26 | 辅助线改成虚线 | `style` target:h dash:2（dash:0 实线，1/2/3 虚线疏密递增） | ✅ | dash≠0 即虚线；只改外观不新建图元 |
| 27 | 给顶点 A 加标签「顶点A」 | `label` target:A text:"顶点A" | ✅ | 标签改的是元素名/文字，不是新建点；可多次追加 |
| 31 | 填充调淡 / 半透明描边 / 标签红色大字 | `style` target:tri strokeColor:"#1D4ED8" fillColor:"#93C5FD" fillOpacity:0.15 opacity:0.85 → `style` target:A labelColor:"#E11D48" labelSize:16 | ✅ | 本轮新增细粒度样式；opacity/fillOpacity 取 0~1，标签是独立 text 对象单独设色/字号；见 `ai/board-prompt.js` 例8 |

## 测量 / 自检（verify 层）

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 说明 |
|---|------|-----------|------|------|
| 18 | 量 AB 的距离 | `measure` kind:distance of:[A,B] | ✅ | 画板生成灰色 ✓ 读数，不污染文档 |
| 19 | 量 ∠ABC 角度 | `measure` kind:angle of:[A,B,C] | ✅ | 中点是顶点 |
| 20 | 量函数在 x=2 处的值 | `measure` kind:evaluate expr:"x^2" x:2 | ✅ | 数值经 execute 结果回传 |
| 24 | AI 作图后自动自检并修正（read-back 闭环） | AI 输出作图命令 + `measure`；前端执行后把 measure 数值回传 LLM 二次核对，几何关系不符时自动补发修正命令 | ✅ | 前端 `js/board.js` 的 `aiSend()` 驱动；仅当一轮含 `measure` 时触发一次额外 LLM 调用；`executor.clearMeasures()` 清上一轮读数 |
| 28 | AI 收【自检回读】后只发修正命令（闭环回合示例，见 `ai/board-prompt.js` 例6） | 第一轮发作图命令 + `measure`；回读 ∠AHB≈90° 则回 `{"commands":[]}`；回读不符（如 63°）则只补发修正命令（重算垂足 / 改 intersect select），不整段重画 | ✅ | 收【自检回读】消息铁律：只输出修正命令或空 commands |
| 29 | 作 BC 边上的高并机器判定是否垂直 | 作图命令（同用例 14）→ `verify` kind:angle of:[A,H,B] expect:90 tol:0.5；`verify` kind:distance of:[A,H] expectRange:[3,5] | ✅ | 本轮新增 `verify`：expect + 默认 tol 0.05 / rtol，expectRange 区间；回传 pass:true/false，读数绿✓/红✗/灰·；见例7 |
| 30 | 自检不符时自动修正（read-back 闭环真正落地） | 一轮含 `verify` 且 pass:false → 前端 `aiSend()` 发【自检回读】二次 LLM 调用 → 只执行修正命令（改 intersect select / 重画那一处）；后续已演进为多轮收敛，见用例 38 | ✅ | 本轮补齐：此前注释声称已落地、实际前端未接入；纯 measure 只展示读数不额外调用 LLM；自检/动画命令不写入 doc.commands |

## 关系断言（verify 层·本轮新增 2026-11-12，对标大角几何符号自检）

> 关系断言把「几何关系」折算成「残差≈0」标量，复用既有 `expect`/`tol` 机器判定（`judgeMeasure` 零改动）；残差落在容差内即 `pass:true`，不回读具体距离/角度。命令末尾一律 `expect:0`。协议见 `js/executor.js` 的 `measureValue` 新分支与 `ai/board-prompt.js` 的 verify 行与例9。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 32 | 验证 AB⊥BC（垂直） | `verify` kind:perpendicular of:[A,B,B,C] expect:0 tol:0.5（残差=\|两直线夹角-90°\|） | ✅ | of 取 4 个点：前两定义第一条线 AB，后两定义第二条线 BC；角度类 tol 建议 0.5 |
| 33 | 验证 AB∥CD（平行） | `verify` kind:parallel of:[A,B,C,D] expect:0 tol:0.5（残差=两线夹角[0,90]） | ✅ | 比"量两组同位角相等"更直接；残差=0 即平行 |
| 34 | 验证 A、B、C、D 共线（如都在对角线上） | `verify` kind:collinear of:[A,B,C,D] expect:0 tol:0.05（残差=各点到首连线段最大距离） | ✅ | 多点一次判；tol 用坐标单位（0.05 较严） |
| 35 | 验证点 P 在直线上 | `verify` kind:online of:[P,"l1"] expect:0 tol:0.05（第二项填直线/线段 id）或 of:[P,A,B] 两点式 | ✅ | 第二项可填直线 id 或两点；残差=点到线距离 |
| 36 | 验证点 P 在圆上（如顶点在外接圆上） | `verify` kind:oncircle of:[P,"c1"] expect:0 tol:0.05（残差=\|P到圆心距离-半径\|） | ✅ | 圆半径若用滑动条需给对初值（如 √2/2）；否则残差偏大 pass:false 触发修正轮 |

## 多轮收敛与增量修正（verify 层·本轮新增 2026-11-12 第二轮）

> 恢复并升级 `b79292af` 的多轮修正闭环（曾被 `84815b71` 重写 `aiSend()` 时简化成一轮）：
> 修正后**静默复跑首轮原始 verify**（`js/executor.js` 的 `probeVerify`，只求值不画读数），机器判定是否真的收敛；
> 每轮带【上一轮改动 diff】/【已通过项，请勿重画】，最多 3 轮，横跳 / 失败项变多 / 连续 2 轮无改善即收手。
> 配套恢复 `move` 增量修正命令：同 id 重新 `point` 会被判「重复定义」而失败，改坐标一律用 `move`。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 说明 |
|---|------|-----------|------|------|
| 37 | 自检修正时把自由点 A 挪到 (0,3) | `move` id:A x:0 y:3（不新建图元、不改 id；依赖它的线/圆/多边形自动联动） | ✅ | 本轮恢复 `move`；同 id 重新 `point` 会报「id 重复定义」；`move` 也支持 `{"op":"move","id":"a","v":2}` 改滑动条当前值 |
| 38 | 多轮收敛：第 1 轮没修好，第 2 轮换改法后收敛 | 首轮作图 + `verify`；`pass:false` → 前端发【自检回读】→ 只发修正命令 → 静默复跑原始 `verify` → 仍 `pass:false` 且未横跳则第 2 轮换改法（`move` 就地改坐标）→ `pass:true` 收敛 | ✅ | `MAX_FIX_ROUNDS=3`；每轮附【自检状态条】与【上一轮已尝试的改动】；见 `ai/board-prompt.js` 例10 |
| 39 | 防反复横跳 / 提前收手 | 第 2 轮修正命令与第 1 轮完全相同 → 立即停止；失败项变多、连续 2 轮没减少、或达 3 轮上限 → 停止并如实显示读数 | ✅ | 修正轮过滤 `clear`/`measure`/`verify`（防误清画板、防读数堆积）；纯 `measure`（无断言）不额外消耗 LLM |

## 外接圆 / 外心（易错构造·本轮新增 2026-11-12 第三轮）

> 协议无原生外接圆 op，必须先在规划阶段算外心：直角三角形外心 = 斜边中点；一般三角形用「垂直平分线交点」法。
> 画外心点 + 一条 `circle`(center:外心, radius:外心到任一顶点距离)；末尾用 `verify` 的 `oncircle` 三顶点共圆自检（见 `ai/board-prompt.js` 例11）。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 40 | 直角三角形 A(0,0)B(4,0)C(0,3) 的外接圆 | 建三角形 → `point` O(2,1.5)（斜边 BC 中点当外心）→ `circle` cO center:O radius:2.5 → `verify` kind:oncircle of:[A/B/C,cO] expect:0 tol:0.05 ×3 | ✅ | 外心坐标必须规划阶段算好（直角用斜边中点，一般三角形用垂直平分线交点）；半径=外心到任一顶点距离；末尾 oncircle 自检算得对不对，pass:false 触发修正轮 |

## 读取画板状态（数值快照·本轮新增 2026-11-12 第四轮）

> `js/executor.js` 的 `describe()` 由 `id(类型)` 升级为**数值快照**：点/交点/中点/glider 带坐标、线/线段带端点、圆带圆心半径、多边形带顶点、函数曲线带表达式与定义域、滑动条带当前值；`ai/board-backend.js` 的 context 上限 1000→2400 防截断。AI 据此在已有图形上精确继续构造（对标大角几何 MCP 式「读画板状态后改图」），规则见 `ai/board-prompt.js` 的「读取画板状态（数值快照）」小节与例12。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 41 | 当前画板已有三角形 A(0,3) B(-2,-1) C(3,-1)，"在这个三角形上作 BC 边上的高，标出垂足" | 读快照得坐标 → **不 clear / 不重画**：`line` lBC through:[B,C] → `perpendicular` h of:lBC through:A → `intersect` H of:[h,lBC] → `segment` AH → `style` h hidden:true → `label` H → `verify` kind:angle of:[A,H,B] expect:90 tol:0.5 | ⬜ | 已有 id 不能再 `point`（会报「id 重复定义」）；关键坐标必须取自快照而非猜测 |
| 42 | 画板已有 `f1(function:"3-(x-2)^2"@[-2,6])`，"标出这条抛物线的顶点" | 按快照表达式与定义域算顶点 (2,3) → 不重画曲线：`point` V(2,3) → `verify` kind:evaluate expr:"3-(x-2)^2" x:2 expect:3；变式"把 A 往上挪 1"用 `move` id:A x:0 y:4 | ⬜ | 表达式/定义域来自 `execute()` 挂在 functiongraph 上的 `__aiExpr`/`__aiRange`；改坐标一律 `move` |

> 状态标 ⬜：命令序列已与 `js/executor.js` 协议逐条对齐，`describe()` 已用无头桩元素验证输出格式（点/线/圆/多边形/函数/滑动条 + 取值失败回退 + 60 元素上限）；浏览器侧真实 JSXGraph 元素的 `elType` / `vertices` / `Radius()` 取值仍需带浏览器环境目视确认。

## 协议扩展 TODO（不在本轮，供下一步）
- [本轮已完成] `reflect` / `rotate` / `translate`：原生几何变换 op（见用例 17/21/22 与 `js/executor.js` 的 transform 分支）。
- [本轮已完成] `animate`：自动播放参数动画命令（见用例 23 与 `js/executor.js` 的 animate 分支、`js/board.js` 的 animPlayTargets；前端复用既有滑动条动画引擎）。
- [本轮已完成] read-back 闭环：在 `js/board.js` 的 `aiSend()` 前端驱动——执行命令后收集 `measure` 的 `value`，回传给 LLM 二次核对，几何关系不符则自动补发修正命令（对标大角几何 MCP 式读画板状态后改图）。`ai/board-prompt.js` 第 4 步已约定 AI 收到【自检回读】时只输出修正命令或空 commands；`js/executor.js` 提供 `clearMeasures()` 清上一轮读数。（注：因画板实例在浏览器侧，闭环放在前端而非后端，效果等价。）
- [本轮新增] 样式与标注 few-shot 与回归用例（线型 dash / 颜色 color / 线宽 strokeWidth / 标签 label）：见用例 25/26/27 与 `ai/board-prompt.js` 例5；`js/executor.js` 的 `style` / `label` 分支已支持，本次补齐"教学示例"，让 AI 主动把成品描红、加粗、虚线化、加标签（对标大角几何"生产级成品度"）。
- [下一步·待办] 给 `style` 增加 `opacity` / `labelColor` 等细粒度样式；或把「自检点」(measure 读数) 用高亮色自动标注，进一步提升成品辨识度与"教科书图"观感。
- [本轮新增 2026-11-07] 自检回读闭环回合示例（例6 / 用例 28）：AI 收【自检回读】后只发修正命令或空 commands，把「读画板状态->改图」的 MCP 式闭环落成可照抄范式（对标大角几何强项）；下一步给 `style` 加 `opacity` / `labelColor` 细粒度样式。

- [本轮已完成 2026-11-07 第二轮] `verify` 声明式自检断言：在 `measure` 的 distance/angle/evaluate 求值之上加 `expect`+`tol`/`rtol` 或 `expectRange` 机器判定 `pass`（见用例 29、`js/executor.js` 的 verify 分支、`ai/board-prompt.js` 例7）；AI 作图末尾优先用 verify 写进预期数值。
- [本轮已完成 2026-11-07 第二轮] read-back 闭环真正落地：`js/board.js` 的 `aiSend()` 收集回读值，`verify` pass:false 时发起一次【自检回读】修正轮（不递归），并把 measure/verify/animate 从 `doc.commands` 里排除（见用例 30）。此前注释与实现不符，本轮补齐。
- [本轮已完成 2026-11-07 第二轮] `style` 细粒度样式（兑现上一条 TODO 交接项）：`opacity` / `fillOpacity` / `strokeColor` / `fillColor` / `labelColor` / `labelSize` / `labelOpacity`（见用例 31、`js/executor.js` 的 style 分支、`ai/board-prompt.js` 例8）。
- [下一步·待办] ① 多轮收敛（连续 2~3 轮 verify→修正，带上限与改动 diff，避免反复横跳）；② [本轮已完成 2026-11-12] 把 `expect` 扩展到「关系断言」（perpendicular/parallel/collinear/online/oncircle，残差≈0 复用 judgeMeasure；见用例 32~36、`js/executor.js` 的 measureValue 新分支、`ai/board-prompt.js` 例9），贴近大角几何符号自检；③ 自检状态条可视化（"已自检 2 项，✘ 1 项，已修正 1 处"）。
- [本轮已完成 2026-11-12 第二轮] 多轮收敛 + `move` 增量修正（兑现待办①③）：`js/board.js` 的 `aiSend()` 改为「修正 → `probeVerify` 静默复跑首轮 verify → 机器判定收敛」循环（`MAX_FIX_ROUNDS=3`，带上一轮改动 diff、已通过项白名单、横跳/失败项变多/连续 2 轮无改善/上限提前收手，逐轮【自检状态条】）；`js/executor.js` 新增 `move` 执行分支与 `probeVerify` 导出；见用例 37~39、`ai/board-prompt.js` 例10 与「多轮收敛」小节。
- [下一步·待办] ① 自检状态条做成 AI 面板固定 DOM 徽标（现为逐轮日志行）；② 收敛判定引入「残差改善量」而非只数失败项；③ 收敛后把 `probeVerify` 结果回画成最终 ✔ 读数。
- [本轮新增 2026-11-12 第三轮] 外接圆 / 外心 few-shot 与回归用例（易错构造补全）：协议无原生外接圆 op，本轮在「核心工作流」第 2 步明确"外接圆需先算外心坐标"，并新增 `ai/board-prompt.js` 例11（直角三角形外心=斜边中点，一般三角形用垂直平分线交点法；末尾 `verify` kind:oncircle 三顶点共圆自检，pass:false 触发修正轮）；纯提示词增量，未改 `js/executor.js` 执行分支，无 3D / editor.html 改动；见用例 40。
- [本轮新增 2026-11-12 第四轮] 读取画板状态升级为数值快照：`js/executor.js` 的 `describe()` 由 `id(类型)` 改为带出点坐标 / 线端点 / 圆心半径 / 多边形顶点 / 函数表达式与定义域 / 滑动条当前值（60 元素、2200 字符双上限），`execute()` 为 functiongraph 挂 `__aiExpr`/`__aiRange`；`ai/board-backend.js` 的 context 上限 1000→2400；`ai/board-prompt.js` 核心工作流第 1 步改用快照数值规划，新增「读取画板状态」小节与例12；见用例 41/42。纯 2D 增量，未碰 3D 分支 / `editor.html`。
- [下一步·待办·本轮之后] ① 新增 `inspect` 命令让 AI 主动查询任意元素的数值（两阶段回读：先发查询、拿到读数再构造，需 `js/board.js` 把查询读数并入 read-back 闭环）；② 自检状态条做成 AI 面板固定 DOM 徽标；③ 收敛判定引入「残差改善量」；④ 收敛后把 `probeVerify` 结果回画成最终 ✔ 读数；⑤ 补中位线 / 扇形弓形 / 函数图像平移演示 few-shot。
- [本轮已完成 2026-11-13] 易错图形 few-shot 补全（落实待办⑤）：纯提示词增量，新增 `ai/board-prompt.js` 例13（中位线）、例14（扇形/弓形）、例15（函数图像平移演示）；回归用例见 43~46。全程只引用既有命令（`midpoint`/`segment`/`arc`/`slider`/`function`/`transform`/`verify`），未改 `js/executor.js` 执行分支、未碰 3D 分支 / `editor.html`。下一步回到待办①②③④（inspect 命令、自检状态条徽标、残差改善量收敛、probeVerify 回画 ✔ 读数）。
- [本轮已完成 2026-11-13 第二轮] `inspect` 主动查询命令 + 两阶段回读（落实待办①）：`js/executor.js` 新增 `inspect` 执行分支（抽出 `elementSummary(id, el)` 让 `describe()` 与查询读数共用同一格式；`inspectValue()` 支持 `id` / `ids:[]` / `ids:"__all__"`，只读注册表、不画图元/不画读数/不进文档，读数经 `execute` 的 `reading:{items,text}` 透传）；`js/board.js` 的 `aiSend()` 新增【查询读数】二次调用（只回读一轮、过滤 `clear`/`inspect`/`measure`，查询轮的 `verify` 并入 `origVerifies`/`readings` 自检闭环，`isTransient` 纳入 `inspect`）；`ai/board-prompt.js` 仅追加 2D 主干（命令清单登记、「主动查询」小节、例16），3D 分支零改动。见用例 47/48。
- [本轮已完成 2026-11-13 第三轮] 切线 few-shot（落实待办⑤ 的「切线」缺口）：协议无原生 `tangent` op，新增 `ai/board-prompt.js` 例17，给出教科书式「辅助圆法」（以 OP 为直径作辅助圆 cM 与原圆相交取切点，连切点与外点；末尾 `verify` kind:angle=90° 自检 OT⟂PT 相切）；纯提示词增量，未改 `js/executor.js` 执行分支、未碰 3D 分支 / `editor.html`。回归用例见 49。下一步回到待办①②③④，⑤ 剩下内/外接多边形、圆锥曲线第二定义、相似/位似变换。
- [下一步·待办] ① `inspect` 支持带 `x` 直接查函数值 / 两点距离等派生量；② 自检状态条做成 AI 面板固定 DOM 徽标；③ 收敛判定引入「残差改善量」；④ 收敛后把 `probeVerify` 结果回画成最终 ✔ 读数；⑤ 继续补易错图形（内/外接多边形、圆锥曲线第二定义、相似/位似变换——切线已补）。
- [本轮已完成 2026-11-14] 相似/位似变换协议（落实待办⑤ 的「相似/位似变换」缺口）：给 2D `transform` op 新增 `type=scale`（位似比 k + center，圆/多边形半径随 |k| 缩放）。`js/executor.js` 的 `transformFn` 新增 scale 分支、transform 执行分支对圆/多边形半径乘 |k|、头部协议注释登记；`ai/board-prompt.js` 在 transform 命令清单登记 scale 并新增 例19 few-shot（含 `verify` 核对位似比），顺手修了 例5 的重复注释行。只追加 2D 作图主干逻辑，未碰 3D 分支 / `editor.html` / 另一任务负责的文件。回归用例见 53。下一步：内/外接多边形、圆锥曲线第二定义（待办⑤ 余下缺口）、inspect 带 x 查派生量、自检状态条固定徽标、残差改善量收敛。

- [本轮已完成 2026-11-15 第二轮] `conic` 原生圆锥曲线命令（落实三处 TODO 一致的头号待办「圆锥曲线 / conic 协议」）：`js/executor.js` 新增模块级纯函数 `conicSpec()` + `conic` 执行分支（把第一定义 `foci+sum` / `foci+diff`、第二定义 `focus+directrix`、标准式 `center+a+b` / `vertex+p` 统一换算成参数曲线，双曲线两支以 NaN 断开）+ `elementSummary` 的 `__aiConic` 数值摘要；`ai/board-prompt.js` 仅追加 2D 主干（命令清单登记、小节、例23/例24），3D 段零改动。见用例 59~61。下一步：① 第二定义通用离心率形式（focus+directrix+eccentricity 覆盖 e<1/=1/>1）；② 自检状态条固定 DOM 徽标；③ 收敛判定引入「残差改善量」；④ 收敛后回画 `probeVerify` 最终 ✔ 读数；⑤ 其它易错图形（旋转相似、弓形面积阴影、函数图像对称演示）。
- [本轮已完成 2026-11-16 第七轮] `regularPolygon edge` 新增 `toward` 点定侧（落实连续多轮 TODO 交接项⑥ 前半）：AI 直接引用状态快照里已有的点 id，执行器按 `(A→B)×(A→T)` 叉积自动判 `left/right`，斜边上不再人工判反（MCP 式「读画板状态→继续构造」）。`js/executor.js` 的 `regularPolygonSpec` edge 分支 + 协议注释 / JSDoc + `meta.towardSide`；`ai/board-prompt.js` 命令清单登记 toward + 新小节 + 例30 few-shot；`tests/board2d_regularPolygon_spec.mjs` section I（19 项断言，共 78/78）；见用例 74/75。下一步：① `conicSpec` 补入库无头单测（第一定义 foci+sum / 第二定义 focus+directrix+e / 三分支离心率）；② 自检状态条固定 DOM 徽标；③ 收敛判定引入「残差改善量」；④ 其它易错图形（弓形面积阴影、旋转相似）；⑤ `edge` 的「显式边心距」语义（边长 s 与 n 已唯一确定 a=s/(2tan(180°/n))，显式给 a 与「AB 是一条边」冲突，宜另立定义而非塞进 edge）。

## 易错图形补充：中位线 / 扇形弓形 / 函数图像平移（本轮新增 2026-11-13）

> 落实上一轮 TODO 交接项⑤：补「易错图形 few-shot」覆盖缺口。这些图形都能用协议已有命令
> （`midpoint`/`segment`/`arc`/`slider`/`function`/`transform`/`verify`）直接拼出，但此前 AI 没有可照抄的范式，
> 容易拼错（中位线错连成中线、扇形漏两条半径、平移演示用多张静态图替代滑动条）。纯提示词增量，
> 未改 `js/executor.js` 执行分支、未碰 3D 分支 / `editor.html`；few-shot 见 `ai/board-prompt.js` 例13~15。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 43 | 三角形 ABC 的中位线（连 AB、AC 中点） | 建三角形 → `midpoint` M of:[A,B]、N of:[A,C] → `segment` MN → `verify` kind:parallel of:[M,N,B,C] expect:0（MN∥BC）→ `verify` kind:distance of:[M,N] expect:4（=½\|BC\|） | ✅ | 中位线是「两邻边中点连线」≠「顶点到对边中点的中线」；别把 M/N 取成 BC 中点 |
| 44 | 圆心原点、半径 3、第一象限 1/4 扇形 | `circle` c1 center:O r:3 → `point` P1(3,0) P2(0,3) → `arc` secArc center:O from:P1 to:P2 → `segment` r1 O→P1、r2 O→P2 → `verify` oncircle of:[P1/P2,c1] | ✅ | 扇形 = 圆弧 + 两条半径；别只画弧漏半径；arc 的 from/to 必须是圆上点 |
| 45 | 弓形（弧 + 弦，不要半径） | 同用例 44 的 `arc` → 只连 `segment` chord from:P1 to:P2（不要两条半径） | ✅ | 弓形 = 弧 + 弦，扇形 = 弧 + 两半径；别把弓形画成整圆或多画半径 |
| 46 | 画 y=x² 并动画演示向右平移 | `slider` t → `function` f1 expr:"(x-t)^2" → `animate` ids:["t"] pingpong:true speed:normal → `verify` evaluate expr:"(x-t)^2" x:0 expect:0 | ✅ | 平移演示一律用「滑动条 + 参数化表达式」，勿用多张静态图替代；`transform` by 是静态偏移、不能由滑动条驱动，故此处不用 transform |

## 切线（辅助圆法）（本轮新增 2026-11-13 第三轮）

> 落实上一轮 TODO 交接项⑤ 的「切线」缺口：协议无原生 `tangent` op，AI 容易硬猜切点坐标、或把切线画成
> "过圆上某点的普通直线"。教科书式「辅助圆法」：以 OP 为直径作辅助圆 cM（圆心 M=OP 中点、半径 |OP|/2），
> 据泰勒斯定理它与原圆 c1 的两交点即切点（∠OTP=90° ⇒ OT⟂PT），连 PT 即得切线。全程只用既有命令
> （`point`/`circle`/`line`/`intersect`/`verify`），切点交给 `intersect` 的 `select` 取上/下，
> 末尾用 `verify` kind:angle=90° 自检 OT⟂PT（等价于相切）。纯提示词增量，未改 `js/executor.js` 执行分支、
> 未碰 3D 分支 / `editor.html`；few-shot 见 `ai/board-prompt.js` 例17。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 49 | 过圆外一点 P(7,0) 作圆 O(0,0) r=3 的两条切线 | 建圆 → `point` M(3.5,0)（OP 中点）→ `circle` cM center:M r:3.5（以 OP 为直径）→ `intersect` T1 of:[c1,cM] select:top、T2 select:bottom → `line` tg1 through:[P,T1]、tg2 through:[P,T2] → `verify` kind:angle of:[O,T1,P] expect:90 tol:0.5（OT⟂PT 即相切）×2 → `verify` oncircle of:[T1,c1] | ✅ | 无原生 tangent op：用「辅助圆 cM」求切点，别硬猜坐标；两交点用不同 `select`（top/bottom）分开取；末尾用 angle=90° 自检相切，pass:false 触发修正轮；P 在圆上则切线唯一、在圆内则无切线（勿硬画） |

## 主动查询（inspect · 两阶段回读）（本轮新增 2026-11-13 第二轮）

> 落实上一轮 TODO 交接项①：此前 AI 只能读「作图前」的状态快照，无法在同一轮里读取刚构造出的
> 派生对象（交点/中点/圆半径/滑动条当前值）的精确数值，继续构造只能猜坐标。`inspect` 让 AI
> 首轮先发查询，系统把读数以【查询读数】回填，AI 第二轮基于精确数值再构造（对标大角几何 MCP 式
> 「读画板状态 → 再构造」）。`inspect` 只读：不画图元、不画读数、不进 `doc.commands`、重放不重复查询；
> 查询只回读一轮（第二轮禁止再发 `inspect`/`measure`/`clear`），不会与自检闭环互相递归。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 47 | 画三角形 ABC 并作 BC 边上的高，再以垂足 H 为圆心、AH 的一半为半径画圆（H 是本轮才产生的交点，快照里没有） | **第 1 轮**：point A/B/C → `line` lBC → `perpendicular` h → `intersect` H of:[h,lBC] select:top → `inspect` ids:["H","A"]（**不写 circle**）→ 系统回【查询读数】H(intersection@(0,-1)), A(point@(0,3))；**第 2 轮**：`circle` cH center:H radius:2 → `verify` kind:distance of:["A","H"] expect:4 tol:0.05 | ✅ | 第 1 轮不要写依赖未知数值的命令；第 2 轮不要再发 `inspect`/`measure`/`clear`、不要重画三角形；读数格式与状态快照一致；半径由读数算出（AH=4→r=2） |
| 48 | 查询已有元素数值：`inspect` 单 id / 多 id / `__all__` / 未知 id；确认只读不落文档 | `{"op":"inspect","id":"H"}` → reading.text="H(intersection@(0,-1))"；`{"op":"inspect","ids":["A","c1","a"]}` → 分别回点坐标/圆心半径/滑动条值；`{"op":"inspect","ids":"__all__"}` 与 `describe()` 等价；不写 id 默认查全部；`{"op":"inspect","id":"ghost"}` → "ghost(不存在)" 且 `ok:true`；执行后 `registry.size` 不变、`board.create` 调用数为 0、`describe()` 不变 | ✅ | `inspect` 的 `id` 是**查询目标**不是新建图元 id，执行器必须在 `registry.set` 之前 `continue`；未知 id 不得整批失败；`isTransient` 必须含 `inspect`，否则重放会重复查询 |

> 状态 ✅：`js/executor.js` 已用无头桩元素回归 26/26（含 `describe()` 改动前后逐字节一致、`inspect` 各形态、
> 与 `point`/`verify`/`probeVerify` 共存、空画板/未知 id）；`js/board.js` 的【查询读数】二次调用链路
> 需在带浏览器 + LLM 环境目视确认（沙箱无法实例化真实 JSXGraph / 调 LLM）。

## 派生量查询（inspect · derive）（本轮新增 2026-11-13 第四轮）

> 落实连续两轮 TODO 交接项①：此前 `inspect` 只能回读元素的原始坐标 / 半径 / 定义域，AI 想用
> 「两点距离 / 三点夹角 / 某点函数值 / 点到线距离」规划下一步构造时仍要心算或猜数（大角几何靠符号计算
> 直接给出）。本轮让 `inspect` 在元素摘要之外，按 `measureValue` 同一套求值回读派生量（8 种 kind 全复用），
> 读数经既有【查询读数】两阶段回读链路透传，`js/board.js` 零改动；纯查派生量时不再默认列出全部元素。
> 三种写法：顶层 `kind` 简写、`derive` 数组批量、`id` + `x`/`xs` 查已注册函数值；单条失败宽容降级。
> few-shot 见 `ai/board-prompt.js` 例18。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 50 | 查询派生量：两点距离、三点夹角、表达式取值、关系残差，支持顶层简写与 `derive` 批量 | `{"op":"inspect","kind":"distance","of":["A","H"]}` → 回 ``\|AH\|=4.000``；`{"op":"inspect","kind":"angle","of":["A","H","B"]}` → `∠AHB=90.0°`；`{"op":"inspect","kind":"evaluate","expr":"x^2-4","x":2}` → `evaluate(x^2-4,x=2)=0.000`；`{"op":"inspect","derive":[{"kind":"distance","of":["A","H"]},{"kind":"online","of":["H","lBC"]}]}` → 两条读数；`label:"高 AH"` → `高 AH=4.000` | ✅ | 纯查派生量（未给 `id`/`ids`）时 `items` 不含全部元素，避免读数噪音；`kind` 与 `measure`/`verify` 同源，读数口径一致；坏一条只回 `xxx(?)`，不得整批失败 |
| 51 | 带 `x` 直接查已注册函数值（含批量 `xs` 与异常降级） | `{"op":"inspect","id":"f1","x":2}` → 元素摘要 `f1(function:"x^2-4"@[-5,5])` + `f1(2)=0.000`；`{"op":"inspect","id":"f1","xs":[-2,0,2]}` → `f1(-2)=0.000, f1(0)=-4.000, f1(2)=0.000`；`{"op":"inspect","id":"ghost","x":2}` → `ghost(不存在)` + `ghost(2)=?无函数表达式`；`{"op":"inspect","id":"f1","x":"abc"}` → `f1(x=?)` | ✅ | `x`/`xs` 只在 `id`（或 `target`）是**单个**已注册函数 id 时生效；表达式含滑动条变量时由引擎取当前值；非法 x / 非函数元素必须宽容降级，不能抛错 |
| 52 | 两阶段回读完整回合：先查派生量，再用读数算半径继续构造（例18） | **第 1 轮**：`point` A(0,3)/B(-2,-1)/C(3,-1) → `polygon` → `line` lBC → `perpendicular` h → `intersect` H select:top → `function` f1 `x^2-4` → `inspect` ids:["H"] + `derive` [高 AH / ∠AHB / online(H,lBC)] → `inspect` id:"f1" xs:[0,2]（**不写 circle**）；系统回【查询读数】合并两条读数；**第 2 轮**：`circle` cH center:H radius:2 → `verify` distance(A,H)=4 → `verify` angle(A,H,B)=90 | ✅ | 第 1 轮不能写依赖未知半径的 `circle`；第 2 轮禁止再发 `inspect`/`measure`/`clear`、不重画三角形；半径必须落成数字 `2`，不能写 `4/2` 表达式；同一轮允许多条 `inspect`，读数合并回传；`isTransient` 已含 `inspect`，重放不重复查询 |

> 状态 ✅：`js/executor.js` 的 `inspectValue` 派生量分支已用无头桩元素回归（旧形态输出逐字节不变、
> 8 种 kind 求值、单条失败降级、`x`/`xs` 异常、纯派生量不列全元素、只读不进 `registry`）。
> 前端【查询读数】二次调用链路仍需在带浏览器 + LLM 环境目视确认（与用例 47/48 同理）。


## 内接 / 外切正多边形（本轮新增 2026-11-14 第二轮）

> 落实上一轮 TODO 交接项①：协议无原生「正多边形」op，AI 之前容易插值/猜点导致顶点不在圆上，
> 或把外切顶点直接放 (±R,±R) 而非距圆心 R/cos(180°/n) 处。本轮新增 例20 few-shot（纯提示词增量，
> 未触碰 `js/executor.js` 执行分支、未碰 3D 分支 / `editor.html`），给出「算顶点数值 → polygon 连点 →
> verify 自检」范式：内接顶点用 (R·cosθk, R·sinθk)，外切顶点到圆心 = R/cos(180°/n)。回归用例 54。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 54 | 画圆 O(0,0) R=2，再画内接正六边形与外切正方形；自检共圆/相切 | `point` O(0,0) → `circle` c1 R=2；**内接正六边形** `point` A(2,0)/B(1,1.732)/C(-1,1.732)/D(-2,0)/E(-1,-1.732)/F(1,-1.732) → `polygon` hex；**外切正方形** `point` P1(2,2)/P2(-2,2)/P3(-2,-2)/P4(2,-2) → `polygon` sq（顶点到圆心 2√2≈2.828）；`verify` oncircle(A,c1)=0、oncircle(F,c1)=0、`verify` distance(O,P1)=2.828 tol:0.05 | ⬜ | 顶点坐标是算出数字不要写表达式/插值；内接顶点在圆上、外切顶点距圆心 R/cos(180°/n)（正方形 R√2、正三角 2R），别把外切顶点放错；末尾用 oncircle 核内接共圆、distance 核外切半径，见 `ai/board-prompt.js` 例20 |

## 符号化简 / 顶点式配方（inspect kind:vertex，本轮新增 2026-11-14 第三轮）

> 落实 TODO 交接项④「派生量支持符号化简」：对标大角几何的符号计算能力，AI 不必心算配方。
> `js/executor.js` 新增 `quadraticCoeffs(expr)`（三点求值反推 a,b,c + 第四点校验确为二次式）
> 与 `vertexReading(d)`，`inspect` 派生量新增 `kind:"vertex"`，回读配方文本 / 顶点 / 对称轴 / 最值；
> 读数仍走既有【查询读数】两阶段回读（`js/board.js` 零改动）。few-shot 见 `ai/board-prompt.js` 例21。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 55 | 配方读数：查已注册函数 / 直接给表达式 / 批量混查 / 异常降级 | `function` f1 `x^2-4*x+1` → `{"op":"inspect","kind":"vertex","id":"f1"}` → 回 `vertex(f1:"x^2-4*x+1"): y=(x-2)^2-3; 顶点(2,-3); 轴 x=2; 最小值-3; a=1`；`{"op":"inspect","kind":"vertex","expr":"2*x^2+8*x+3"}` → `y=2(x+2)^2-5; 顶点(-2,-5)`；`(x-2)^2-3` 展开式同样能配方；`{"op":"inspect","kind":"vertex","expr":"x^2-4x+1"}` 省略乘号也回同一配方（执行器补齐隐式乘）；`{"op":"inspect","derive":[{"kind":"vertex","of":["f1"]},{"kind":"distance","of":["A","B"]}]}` 与数值派生量混查；`expr:"x^3+1"` → `?非二次多项式`；无 expr/id → `?无函数表达式` | ✅ | 三点采样 + 第 4 点校验才认定二次式，避免 x³ / sin 被误判；只读、不进 `registry`、不画读数；既有 8 种 kind 输出逐字节不变；`vertex` 是 inspect 专用，measure/verify 不认 |
| 56 | 两阶段回读完整回合：先查配方，再落点画轴并 verify（例21） | **第 1 轮**：`function` f1 `x^2-4*x+1` from:-3 to:6 → `inspect` kind:vertex id:f1（**不写 point/line**）；系统回【查询读数】带 `顶点(2,-3); 轴 x=2`；**第 2 轮**：`point` V(2,-3) → `label` → `point` S1(2,-5)/S2(2,4) → `line` axis through:[S1,S2] → `style` dash:2 → `verify` evaluate(x=2) expect:-3、`verify` evaluate(x=1) expect:-2、`verify` evaluate(x=3) expect:-2（tol:0.001） | ⬜ | 顶点别抄成 (-2,-3)/(2,3)；轴要先建两个点再 `line through`（不能裸坐标）；第 2 轮禁止再发 `inspect`/`measure`/`clear`、不重画 f1；读数落成数字不要写表达式 |

> 状态：用例 55 已用无头桩回归 17/17 全通过（配方系数 / 隐式乘与因式连乘 / 负首项 / 异常降级 /
> 既有 8 种 kind 与旧 x/xs 形态输出不变 / 只读 / 例21 三条 verify 全 pass）；用例 56 的两阶段回读链路
> 需在带浏览器 + LLM 环境目视确认（与用例 47/48 同理）。表达式含滑动条变量时依赖引擎取当前值。

## 相似三角形（平行线截取法，本轮新增 2026-11-15）

> 落实上一轮 TODO 交接项⑤「继续补易错图形」：协议无原生「相似三角形」op，AI 之前容易把小三角形画成和原三角形
> 一样大（混淆相似与全等）或逐点手算缩放坐标。本轮新增 例22 few-shot（纯提示词增量，未触碰 `js/executor.js`
> 执行分支、未碰 3D 分支 / `editor.html`），给出「在 AB 上取定比分点 D → 过 D 作 BC 的平行线交 AC 于 E →
> △ADE∽△ABC（AA）」教科书范式；末尾用 `verify` 关系断言 parallel(DE,BC)/online(D,AB)/online(E,AC) 证明相似、
> 用 distance 核相似比（AD=3=½AB、DE=√8≈2.828=½BC）。若题目给定位似中心则改用 例19 的 transform type=scale。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 57 | △ABC（A(0,0)B(6,0)C(2,4)）作相似比 1/2 的相似三角形（平行线截取法，不用位似中心） | `point` A/B/C → `polygon` tri → `midpoint` D of:[A,B]（D(3,0)，AD/AB=1/2）→ `line` lBC through:[B,C] → `parallel` lDE of:lBC through:D → `line` lAC through:[A,C] → `intersect` E of:[lDE,lAC] → `polygon` tri2 [A,D,E]；`verify` parallel(D,E,B,C)=0、`verify` online(D,A,B)=0、`verify` online(E,A,C)=0、`verify` distance(A,D)=3、`verify` distance(D,E)=2.828 tol:0.05 | ⬜ | 相似≠全等：小三角形必须比原三角形小，相似比由分点 D 位置决定（取中点=1/2）；用平行线法靠 DE∥BC 自动保证 AA 相似，别逐点手算缩放坐标；若给定位似中心改用 例19 的 transform type=scale；见 `ai/board-prompt.js` 例22 |
| 58 | 相似三角形自检：证明相似并核相似比 | 在用例 57 命令之后追加 `verify` kind:parallel of:[D,E,B,C] expect:0（DE∥BC 是相似核心条件）、`verify` kind:online of:[D,A,B]/[E,A,C] expect:0（D/E 分别在 AB/AC 上）、`verify` kind:distance of:[A,D] expect:3 与 of:[D,E] expect:2.828（核 AD=½AB、DE=½BC） | ⬜ | 关系断言 parallel/online 残差夹容差内即 pass:true，比"量两组对应角相等"更直接；distance 期望用算出数字（AD=3、DE=√8≈2.828），不要写表达式；pass:false 触发自动修正轮 |

## 圆锥曲线（conic 原生命令，本轮新增 2026-11-15 第二轮）

> 落实三处 TODO 一致的头号待办「圆锥曲线 / conic 协议」。此前画椭圆 / 双曲线 / 抛物线只能让 AI
> 手算 a,b,c 再拼两条 `function`（定义域截断、上下半支拼接、焦点方向都易错），或逐点插值猜坐标。
> 本轮 `js/executor.js` 新增纯函数 `conicSpec()` 与 `conic` 执行分支，把数学定义统一换算成参数曲线
> （双曲线两支以 NaN 断开）；`__aiConic` 让 `describe()` / `inspect` 回读类型与 a/b/p/中心。
> 配套 `ai/board-prompt.js` 命令清单 +「圆锥曲线」小节 + 例23 / 例24 few-shot。纯 2D 增量，
> 3D 分支 / `editor.html` / `appId` / `js/board.js` 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 59 | 椭圆第一定义：焦点 F1(-3,0)、F2(3,0)，点到两焦点距离之和 = 10 | `point` F1/F2 → `conic` e1 type:ellipse foci:[F1,F2] sum:10（执行器求 a=5,c=3,b=4）→ `point` P(5,0) → `style` e1 → `verify` distance(F1,F2)=6、`verify` distance(P,F1)=8、`verify` distance(P,F2)=2（8+2=10=sum） | ✅ | sum 是距离之和 =2a（不是 a），必须 sum > 焦距；foci 用已建点 id（先创建后引用），sum 写数字不写表达式；别手算 a/b/c 拼两条 `function`；焦点倾斜时执行器自动旋转，别自己算角度；见 `ai/board-prompt.js` 例23 |
| 60 | 抛物线第二定义：焦点 F(2,0)、准线 x=-2 | `point` F/D1(-2,-5)/D2(-2,5) → `line` d through:[D1,D2] → `conic` p1 type:parabola focus:F directrix:d（顶点(0,0)、p=2、y²=8x）→ `point` Q(2,4) → `verify` distance(Q,F)=4（= Q 到准线距离）、`verify` evaluate(8*x, x=2)=16 | ✅ | directrix 必须是已定义的 `line`/`segment` id，不能裸坐标；开口自动朝焦点，不用写方向；别手算 p 拼 y²=8x；见 例24 |
| 61 | 双曲线标准式、参数校验与状态回读 | `conic` h1 type:hyperbola center:[0,0] a:3 b:2（x²/9−y²/4=1，两支自动断开）→ `verify` evaluate("4*(x^2/9-1)", x=5)=7.111 tol:0.01；`conic` e2 type:ellipse center:[0,0] a:5 b:3 rotate:30；`inspect` id:h1 → 回 `conic:hyperbola@standard,中心(0,0),a=3,b=2`；非法参数（`sum`≤焦距 / `diff`≥焦距 / `a`≤0 / 未知 type）一律 `ok:false` 且不注册 | ✅ | 双曲线两支别拆成两条命令或两条 `function`（执行器以 NaN 断开）；标准式 a/b 写正数、不写表达式；`rotate` 是角度（度）；`conic` 是普通图元，可 `style`/`label`/被 `intersect` 引用、进 `doc.commands`；中文 type（椭圆/双曲线/抛物线）同样可用 |

> 状态 ✅：`conicSpec()` 与 `conic` 执行分支已用无头桩回归 **355/355** 全通过：三类定义的采样点
> 满足 |PF1|+|PF2|=sum（含倾斜椭圆）/ |PF1|−|PF2|=±diff / |PF|=点到准线距离 / 标准方程（含 rotate），
> 双曲线 NaN 断点与左右两支齐全、非法参数抛错且不进注册表、例23/例24 的 6 条 `verify` 全 pass、
> `describe()`/`inspect` 回读 `conic:...` 摘要、`style` 生效；既有 `point`/`function`/`verify`/
> `inspect`/`measure`/`move`/`style` 命令结果与 `describe()` 输出与改动前**逐项、逐字节一致**。
> 真实 JSXGraph `curve` 渲染与浏览器侧目视确认仍需带浏览器环境（见「已知限制」）。

## 圆锥曲线通用第二定义（焦点+准线+离心率 e，本轮新增 2026-11-15 第三轮）

> 落实连续多轮 TODO 交接项①「第二定义通用离心率形式」。此前 `conic` 的第二定义只覆盖抛物线
> （焦点 + 准线，隐含 e=1），要画"给定离心率的椭圆/双曲线"只能手算 a/b/c 再走第一定义或标准式。
> 本轮 `conicSpec()` 新增通用分支 `{focus, directrix, eccentricity}`（别名 `ecc`/`e`），按统一定义
> `|PF| = e·dist(P,准线)` 换算中心/a/b/c，e<1 椭圆 / e=1 抛物线 / e>1 双曲线一条命令覆盖，
> 类型可省略由 e 自动决定。配套 `ai/board-prompt.js` 命令清单 +「圆锥曲线」小节 + 例25，
> `js/executor.js` 的 `conicSpec` eccentricity 分支。纯 2D 增量，3D 分支 / `editor.html` / `appId` 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 62 | 通用第二定义·椭圆：焦点 F(1,0)、准线 x=4、e=0.5 | `point` F/D1/D2 → `line` d through:[D1,D2] → `conic` cE focus:F directrix:d eccentricity:0.5（type 省略→椭圆，中心(0,0)、a=2、b=√3）→ `point` P(2,0)/T(4,0) → `verify` distance(P,F)=1、`verify` distance(P,T)=2（0.5×2=1=\|PF\|） | ✅ | e<1→椭圆由 e 自动判、type 可省略；焦点/准线先建后引用；e 写正数不写表达式；verify 期望写算好的数字（1/2）；别手算 a/b/c 拼两条 `function`；见 `ai/board-prompt.js` 例25 |
| 63 | 通用第二定义·双曲线与抛物线（同焦点准线、不同 e） | 沿用例 62 的 F/d → `conic` cH focus:F directrix:d ecc:2（别名 ecc，e>1→双曲线，两支自动断开）→ `conic` cP focus:F directrix:d e:1（别名 e，e=1→抛物线，与旧 focus+directrix 逐点一致） | ✅ | eccentricity/ecc/e 三写法等价、必须为正；双曲线两支由执行器 NaN 断开别拆两条；e=1 结果与旧 `focus+directrix` 分支逐字节一致（415 项无头回归含此项） |
| 64 | 离心率分支的非法参数校验与状态回读 | `conic` e≤0 / e 非数 → 抛错不注册；焦点落准线上、准线两端点重合 → 抛错不注册；合法 e=0.5 的 `inspect` id:cE → 回 `conic:ellipse@focus+directrix+eccentricity,中心(0,0),a=2,b=1.732` | ✅ | e 必须是正数（0/负/非数一律拒绝）；焦点不能在准线上、准线端点不能重合；`__aiConic.meta` 携带 definition/eccentricity/中心/a/b/c 供内部继续构造，`elementSummary` 回读中心/a/b（与既有 conic 摘要格式一致，不额外回 c/e）；倾斜准线同样按统一定义换算（无头回归已含 x+y=3 倾斜用例） |

> 状态 ✅：`conicSpec` eccentricity 分支已用无头桩回归 **415/415** 全通过：e<1 椭圆（含倾斜准线）、
> e=1 抛物线（与旧 `focus+directrix` 采样逐点一致）、e>1 双曲线（左右两支齐全、NaN 断点）、
> 三种别名、`__aiConic.meta` 回读、非法参数抛错，以及旧 `foci+sum` / `foci+diff` / 标准式分支
> 与改动前逐字节一致。真实 JSXGraph `curve` 渲染仍需带浏览器环境目视确认（见「已知限制」）。

## 正多边形（regularPolygon 原生命令，本轮新增 2026-11-15 第四轮）

> 落实上一轮 TODO 交接项④「其它易错图形」里最该由执行器兜底的一项。此前用例 54 / `ai/board-prompt.js` 例20
> 只能教 AI 手算 `cos(2πk/n)` 逐个 `point`：`1.732` 抄成 `1.73`、内接/外切半径混淆、外切顶点放错到半径 `R`
> 而非 `R/cos(180°/n)`，导致用例 54 至今仍是 ⬜ 待验证。本轮把三角换算收进执行器（对标大角几何
> 「自研数学 DSL / 符号计算」）：AI 只给语义参数，`regularPolygonSpec()` 精确算 n 个顶点并落成
> 「n 个可引用 `point` + 1 个 `polygon`」。配套 `ai/board-prompt.js` 命令清单 +「正多边形」小节 +
> 例26 / 例27，`js/executor.js` 的 `regularPolygonSpec` 纯函数 + 执行分支 + `__aiRegular` 数值快照 +
> `remove()` 派生顶点联动。纯 2D 增量，3D 分支 / `editor.html` / `appId` / `js/board.js` 零改动。
> **用例 54 的旧手算范式保留作对照，新作图一律优先用 `regularPolygon`。**

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 65 | 以 O(0,0) 为圆心、半径 2 画内接正六边形并标出顶点 | `point` O(0,0) fixed:true → `circle` c1 center:O radius:2 → `regularPolygon` hex center:O radius:2 sides:6 vertexIds:[A,B,C,D,E,F]（执行器算 A(2,0)、B(1,1.732)、C(-1,1.732)、D(-2,0)、E(-1,-1.732)、F(1,-1.732)）→ `verify` oncircle(A,c1)=0 / oncircle(D,c1)=0 / distance(A,B)=2 | ✅ | 一条命令画一圈，别逐个 `point` 手算 1.732；`vertexIds` 长度必须=6、互不重复；省略则自动 `hex1..hex6`；顶点是可引用 `point`，可直接 `oncircle`/`distance`/`segment`/`midpoint`；正 n 边形边长 = 2R·sin(180°/n)，正六边形即 R；见 `ai/board-prompt.js` 例26 |
| 66 | 读已画圆 c1 画它的外切正方形并验证相切 | 沿用例 65 的 c1 → `regularPolygon` sq circle:"c1" sides:4 mode:"circumscribed" vertexIds:[P1,P2,P3,P4]（顶点 (2,2)/(-2,2)/(-2,-2)/(2,-2)，到圆心 2√2≈2.828）→ `verify` distance(O,P1)=2.828 tol:0.05 | ✅ | `circle:"c1"` 直接读已画圆的圆心+半径（MCP 式读画板状态，先创建后引用），不用再抄 center/radius；外切顶点到圆心 = R/cos(180°/n)（正方形 R√2、正三角 2R），别放错到 R；`mode` 也认中文「外切」；边中点(切点)到圆心 = R；见 例26 |
| 67 | 以 A(2,0) 为首顶点画正三角形；再画旋转 90° 的内接正八边形 | `point` O / `point` A(2,0) → `regularPolygon` tri center:O vertex:"A" sides:3 vertexIds:[T1,T2,T3]（首顶点正好落在 A，半径 2、起始角 0°）→ `regularPolygon` oct center:O radius:2 sides:8 rotate:90 → `verify` distance(O,T1)=2 / distance(T1,T2)=3.464 tol:0.05 | ✅ | `radius`/`circle`/`vertex` 一次只给一种别混写；`vertex:"A"` 起始角由 A 定，不要再叠 `rotate`；`rotate` 是度、写数字；正三角形边长 2R·sin60°=2√3≈3.464；`sides` 必须 3~24 的整数（别名 `n`），3.5 之类整条失败；见 例27 |
| 68 | 用滑动条 r 驱动正五边形大小并自动播放 | `slider` r min:0.5 max:4 value:2 step:0.1 → `regularPolygon` pent center:O radius:"r" sides:5 vertexIds:[Q1..Q5] → `animate` id:"r" pingpong:true speed:"normal" | ✅ | `radius:"r"` 填滑动条 id 字符串（不是数字），`slider` 必须先建、`animate` 最后发；拖条时 5 个顶点坐标写成函数实时重算，整块正多边形跟着缩放（与 `point` 的 x:"a" 同一套联动）；`center` 填点 id 时拖中心点也会带动整块；顶点 `fixed:true` 不可单独拖（拖一个就不再「正」）；见 例27 |
| 69 | 非法参数校验、状态回读与删除联动 | `regularPolygon` sides:2 / 25 / 3.5 / radius:-1 / 缺 radius / mode:wat / circle 不存在 / vertex 与 center 重合 / vertexIds 长度不符或重复或与主 id 同名 → 一律 `ok:false` 且**不注册任何元素**；合法命令的 `inspect` id:hex 回 `regularPolygon:inscribed@n=6,中心(0,0),R=2,旋转0°,顶点[hex1 …]`；`remove("hex")` 连带清掉 6 个派生顶点、不影响 O/c1 | ✅ | 顶点 id 冲突整条失败且**不覆盖**已有对象（幂等）；`center`/`circle`/`vertex`/滑动条 id 都遵守先创建后引用；`describe()`/`inspect` 数值快照口径一致；删主图元不留孤儿点；非法参数由 `regularPolygonSpec` 抛错，不产生半套图形 |

> 状态 ✅：`regularPolygonSpec()` 与执行分支已用无头桩回归 **59/59** 全通过：
> 内接六顶点全部落在 R=2 圆上、六边相等且边长=2；外切正方形四顶点与用例 54 / 例20 的
> (2,2)/(-2,2)/(-2,-2)/(2,-2) **逐点一致**、四条边中点(切点)到圆心=R；`circle`/`vertex`/滑动条/
> `rotate`/`vertexIds`/中文别名 6 类参数形式与 12 类非法参数抛错；`createExecutor` 桩件下
> 主图元 + 6 顶点注册、`__aiRegular` 元数据、`describe()` 快照、`verify oncircle` 判定、删除联动、
> 顶点 id 冲突不覆盖；既有 `point`/`polygon`/`function`/`style`/`move`/`verify` 命令结果、
> `describe()` 输出与改动前**逐项一致**。真实 JSXGraph 渲染与拖动联动仍需带浏览器环境目视确认
> （见「已知限制」）。

## 函数图像对称演示（本轮新增 2026-11-16 第四轮）

> 落实连续多轮 TODO 交接项④「其它易错图形」——函数图像对称演示（与用例 46 / `ai/board-prompt.js` 例15
> 的「平移演示」成姊妹篇）。纯提示词增量：AI 之前容易把"沿 y 轴翻折"做成两张静态 `function` 或
> `transform reflect` 静态副本（不能参数化联动），或把"关于 y 轴对称 f(-x)"误写成"-f(x)"（那是关于 x 轴）。
> 本轮新增 `ai/board-prompt.js` 例28，给出「滑动条 t 参数化 m=1-2t、expr:"(m*x)^2" 连续翻折 + animate」范式；
> 全程复用既有 `slider`/`function`/`animate`/`verify`，未触碰 `js/executor.js` 执行分支，
> 3D 分支 / `editor.html` / `appId` 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 70 | 画 y=x²，动画演示它沿 y 轴翻折（关于 y 轴对称）的连续过程 | `slider` t min:0 max:1 value:0 step:0.01 → `function` f1 expr:"((1-2*t)*x)^2" from:-5 to:5（水平缩放因子 m=1-2t，t:0→1 从原图经压扁到关于 y 轴的镜像）→ `animate` ids:[t] pingpong:true → `verify` evaluate "((1-2*t)*x)^2" x:2 expect:4 rtol:0.01（t=0 基准 f(2)=4） | ✅ | 对称演示用「滑动条 + 参数化表达式」+ `animate`，别用两张静态 `function` 或 `transform reflect` 静态副本（不能实时联动）；关于 y 轴是 f(-x)（换 x 符号），别写成 -f(x)（那是关于 x 轴）；插值用 m=1-2t 而非 -t（后者起点 m=0 直接压扁、缺原图）；关于 x 轴写 -f(x)、原点写 -f(-x)；`slider` 先建后引用、含变量的 verify 需浏览器环境确认；见 `ai/board-prompt.js` 例28 |

## 正多边形·给定一条边（regularPolygon edge:[A,B]，本轮新增 2026-11-16 第五轮）

> 落实连续多轮 TODO 交接项⑤「正多边形支持给定一条边的两个顶点定半径与朝向」。此前 AI 遇到
> 「已知一条边 AB，补全正 n 边形」只能手算 `s/(2sin(180°/n))` 逐个 `point`，或用
> 「垂直平分线 + 辅助圆 + `intersect`」凑中心，既违背「坐标数值化 / 把符号计算交给执行器」，
> 又容易把中心放错边的一侧。本轮给 `regularPolygon` 新增 `edge:[A,B]` 写法（对标大角几何
> 自研数学 DSL）：执行器由边长精确算 边心距 `a=s/(2tan(180°/n))`、顶点半径 `s/(2sin(180°/n))`，
> 中心落在 AB 中垂线距边 a 处，`side:left/right` 选侧，第 0 个顶点正好落在 A 上。
> 配套 `ai/board-prompt.js` 命令清单 +「正多边形·给定一条边」小节 + 例29，
> `js/executor.js` 的 `regularPolygonSpec` edge 分支 + 协议注释 + 执行分支注释。
> 纯 2D 增量，3D 分支 / `editor.html` / `appId` / `js/board.js` 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 71 | 已知 A(-1,0)、B(1,0)，以 AB 为一条边在上方补全正六边形并验证边长 | `point` A(-1,0) / B(1,0) → `segment` ab → `regularPolygon` hex edge:["A","B"] sides:6 side:"left" vertexIds:[V0..V5]（执行器算 边心距 √3≈1.732、顶点半径 2、中心(0,√3)，V0=A、V1=B）→ `verify` distance(A,V0)=0 / distance(B,V1)=0 / distance(V0,V1)=2 / distance(V2,V3)=2 | ✅ | 一条 `edge` 命令画一圈，别逐个 `point` 手算 1.732、更别用垂直平分线+辅助圆凑中心；`edge` 两端点是已建点 id（先创建后引用），也可写 `[[-1,0],[1,0]]`；默认 `side:"left"` 是 A→B 的逆时针一侧（A→B 向右即「上方」）；`edge` 与 `center`/`radius`/`circle`/`vertex`/`rotate` **互斥**，混用整条失败；`vertexIds` 长度=6、省略则 `hex1..hex6`；见 `ai/board-prompt.js` 例29 |
| 72 | 给定边画正方形 / 翻到另一侧 / 外切模式 / 非法参数与状态回读 | `point` A2(0,0) / B2(2,0) → `regularPolygon` sq edge:["A2","B2"] sides:4（中心(1,1)、顶点 (0,0)/(2,0)/(2,2)/(0,2)、边长 2）→ `regularPolygon` sqR edge:["A2","B2"] sides:4 side:"right"（或中文「右」/ `flip:true`，中心(1,-1)）→ `regularPolygon` sqC edge:["A2","B2"] sides:4 mode:"circumscribed" side:"right"（中心(1,-1)、radius=1=边心距、顶点半径 √2、边中点(切点)到中心=1）→ `verify` distance(A2,sq1)=0 / distance(sq1,sq2)=2 / distance(A2,sqC1)=0 | ✅ | `side:left` 默认可省，`side:"right"`/`flip:true`/中文「右」等价（同一条边、同一组顶点集合，只是绕行方向不同，B 变成最后一个顶点）；外切时 radius 回读**内切圆半径(边心距)**而非外接圆半径，AB 与内切圆相切于边中点；`inspect` id:sq 回 `regularPolygon:inscribed@…` 且 `__aiRegular.meta.definition="edge"`、`__aiExpr` 尾部带 `def=edge`；非法参数一律 `ok:false` **不注册任何元素**：`edge` 长度≠2 / 非数组 / 两端点重合 / 与 `center`/`radius`/`circle`/`vertex`/`rotate` 混用 / `side:wat` / 引用未定义点 / `sides` 2、25、3.5 / `vertexIds` 长度不符或重复 |

> 状态 ✅：`regularPolygonSpec` 的 edge 分支已用无头桩回归 **119/119** 全通过：
> 正六边形 A(-1,0)→B(1,0) 六顶点全部落在半径 2 圆上、六边等长且边长=2、V0=A / V1=B；
> `side:right`/`flip:true`/中文「右」三者顶点集合逐点一致且 B 落在最后一个顶点；
> 正方形 A2(0,0)→B2(2,0) 四顶点 (0,0)/(2,0)/(2,2)/(0,2)；外切模式边中点(切点)到中心
> 恰等于内切圆半径 √3（用例 71 的六边形）与 1（用例 72 的正方形）；`[x,y]` 端点与点 id
> 等价、`vertexIds`/中文 mode 生效、12 类非法参数抛错。
> **旧定义（`center+radius` / `circle` / `vertex` / `rotate` / 滑动条 / 中文别名）10 组结果与
> 改动前 HEAD 逐字节一致**，8 组旧非法参数仍抛错，`__aiExpr` 不带 `def=edge` 标记。
> 真实 JSXGraph 渲染、`fixed:true` 派生顶点交互仍需带浏览器环境目视确认（见「已知限制」）。
> edge 定义的顶点是静态派生点：改整体需先 `remove` 主图元再重发（同名重发会因顶点 id 冲突失败）。

## 2D 协议无头单测入库（本轮新增 2026-11-16 第六轮）

> 落实连续多轮 TODO 交接项①——此前 `regularPolygonSpec` 的无头桩回归只在沙盒里临时跑、未入库，
> 易随环境丢失，无法在后续改动（尤其符号计算 / 坐标数值化 / 先创建后引用等铁律相关逻辑）后自动复验。
> 本轮把它正式入库成 `tests/board2d_regularPolygon_spec.mjs`：Node 22 可直接 `import`
> `js/executor.js` 导出的纯函数（ESM 语法探测，无需 `package.json`），**真实调用纯函数**做数值断言，
> 而非旧桩的静态正则比对。运行：`node tests/board2d_regularPolygon_spec.mjs`。
> 该单测是 AI 命令协议执行语义的机器化回归护栏，纯 2D，3D 分支 / `editor.html` / `appId` 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 73 | 对正多边形 DSL 执行器做无头回归：四种定半径 + 内接/外切 + edge 分支 + 非法参数 + expr 格式冻结 | `node tests/board2d_regularPolygon_spec.mjs`（直接 `import` `regularPolygonSpec` 纯函数）：断言 ①`center+radius` 内接六边形 6 顶点到心等距=2、`expr` 逐字节冻结；②外切正方形 vertexRadius=2√2、边长=2R=4；③`circle`/`vertex`/`rotate`/中文别名与 `sides\|n\|edges` 三别名；④`edge` 内接/外切中心与半径换算、`side:left\|right`/`flip`/点 id、首顶点落在 A；⑤12 类非法参数抛错；⑥几何性质（顶点等距、边长=2R·sin(180°/n)）与显式 `vertexIds` | ✅ | 单测必须**真实调用** `regularPolygonSpec` 并做容差数值断言（`near`/`nearPt`），不要用静态正则替代；`expr` 摘要逐字节冻结，防 AI 回放 / `describe()` 状态回读格式被无意改动而回归；`sides=3.5` 必须抛错（不静默四舍五入成 4）；Node 22 的 ESM 语法探测可直接 import 无 `type` 字段的 `.js`，无需加 `package.json`；沙箱无真实 JSXGraph，渲染/拖动仍需带浏览器目视确认 |

> 状态 ✅：`tests/board2d_regularPolygon_spec.mjs` 本地实跑 **59/59** 断言全通过（8 个 section：
> `center+radius` / `sides` 别名与中文 mode / `rotate` / `circle` / `vertex` / `edge` / 错误分支 /
> 几何性质与显式 `vertexIds`）。覆盖 `regularPolygonSpec` 四种定半径定义、内接外切两模式、
> edge 的 side/flip/数值换算、12 类非法参数抛错、几何性质与 `expr` 摘要逐字节冻结。
> 该单测由纯函数直接驱动，无浏览器 / JSXGraph 依赖，稳定可复跑；真实渲染与拖动联动仍需带浏览器环境目视确认（见「已知限制」）。

## 正多边形·edge toward 点定侧（本轮新增 2026-11-16 第七轮）

> 落实连续多轮 TODO 交接项⑥ 的前半——此前「以 AB 为一边补全正 n 边形」只能用 `side:left/right` 定侧，
> 斜边 / 任意朝向的边上 AI 极易把左右判反（用户说的是「朝三角形内侧 / 朝 C 点那一侧补」）。
> 本轮给 `regularPolygon` 的 `edge:[A,B]` 新增 `toward` 参数：直接引用状态快照里已有的点 id，
> 执行器按 `(A→B)×(A→T)` 的符号自动取 `left/right`（MCP 式「读取画板状态 → 继续构造」的又一种入口），
> 把朝向判定也交给符号计算。配套 `js/executor.js` 的 `regularPolygonSpec` edge 分支 + 头部协议注释 + JSDoc、
> `ai/board-prompt.js` 命令清单登记 toward +「正多边形·edge toward 点定侧」小节 + 例30 few-shot、
> `tests/board2d_regularPolygon_spec.mjs` 新增 section I（19 项断言）。
> 纯 2D 增量，3D 分支 / `editor.html` / `appId` / `js/board.js` 零改动，`expr` 摘要格式逐字节不变。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 74 | 三角形 A(0,0) B(4,0) C(1,3)，以 AB 为一边、朝 C 点那侧（三角形内侧）补正方形并验证边长 | `point` A/B/C → `polygon` tri → `regularPolygon` sq edge:["A","B"] sides:4 **toward:"C"** vertexIds:[Q0..Q3]（执行器按叉积判 left，中心 (2,2)、Q0=A、Q1=B、Q2=(4,4)、Q3=(0,4)）→ `verify` distance(A,Q0)=0 / distance(B,Q1)=0 / distance(Q0,Q1)=4 / distance(Q2,Q3)=4 / distance(A,Q3)=4 | ✅ | 别自己判 `side:left/right`：斜边上左右极易判反，直接把已有的点 id 交给 `toward`；不要为补正方形 `clear` 已有三角形、不要重复 `point` 已有 id；`toward` 与 `side`/`flip` **互斥**（同时给整条失败）、只在 `edge` 定义下可用；`toward` 点落在 AB 所在直线（含延长线）或引用不到点时整条报错，换一个明确在某侧的点；`verify` 只写可直接给出的预期值；见 `ai/board-prompt.js` 例30 |
| 75 | 斜边定侧 / 与 side 等价 / 非法参数 / 单测护栏 | `regularPolygon` sq2 edge:[[0,0],[2,2]] sides:4 toward:[0,3]（斜边，叉积自动判 left，与 `side:"left"` 产出同一 `expr`）→ toward:[3,0] 判 right → 点 id 写法 `toward:"C"`（refs.point 与 `[x,y]` 等价）→ 外切 + toward 下方（中心 (1,-1)、radius=边心距=1、顶点半径 √2）→ 非法：`toward` 与 `side`/`flip` 混用 / 与 AB 共线 / 用在非 `edge` 定义 / 引用未定义点 → `node tests/board2d_regularPolygon_spec.mjs` | ✅ | `toward` 定侧只改中心坐标，`expr` 摘要格式不变（旧 59 项断言全保持通过）；判定侧别写进 `__aiRegular.meta.towardSide` 供 `describe()`/`inspect` 回读；单测新增 19 项断言共 **78/78** 全通过，含斜边、外切、点 id、6 类抛错与「不带 toward 的 edge 行为逐字节不变」回归护栏；真实 JSXGraph 渲染仍需浏览器目视确认 |

> 状态 ✅：`tests/board2d_regularPolygon_spec.mjs` 本地实跑 **78/78** 断言全通过
> （原 8 个 section 的 59 项 + 新增 section I 的 19 项），`toward(上)` 与 `side:"left"`、
> `toward(下)` 与 `side:"right"` 的 `expr` 逐字节一致；不带 `toward` 的 `edge` 输出与改动前一致。
> 朝向由 `(A→B)×(A→T)` 符号判定，与人工判左右等价但不会在斜边上判反；共线 / 未知点 / 混用 /
> 非 edge 定义一律抛错，不静默猜测。真实画板渲染与 `meta.towardSide` 的面板呈现仍需浏览器环境确认。

## 圆锥曲线 conicSpec 无头单测（本轮新增 2026-11-17 第八轮）

> 落实连续多轮 TODO 交接项①——把 conic 三种定义与通用离心率的符号换算固化成机器化回归护栏，
> 与上一轮 `regularPolygonSpec` 单测是姊妹篇。`conicSpec` 是 `js/executor.js` 的模块级纯函数
> （不依赖 JSXGraph / DOM），Node 22 的 ESM 语法探测可直接 import，无需 package.json。
> 新增 `tests/board2d_conic_spec.mjs`，真实调用 `conicSpec().at(t)` 采样点做几何性质容差断言，
> 覆盖第一定义 / 第二定义 / 标准式 / 通用离心率三分支 / 中文别名 / 非法参数 / `expr` 逐字节冻结。
> 纯 2D 回归基建，`js/executor.js` 执行分支 / 3D 分支 / `editor.html` / `appId` 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 76 | 对 conic 执行器做无头回归：椭圆/双曲线第一定义、抛物线第二定义、通用离心率三分支、标准式、非法参数与 expr 冻结 | `node tests/board2d_conic_spec.mjs`（直接 `import` `conicSpec` 纯函数）：①`ellipse{foci+sum}` 采 8 点核 \|PF1\|+\|PF2\|=sum=10、a=5/b=4/c=3、倾斜焦点轴仍成立；②`hyperbola{foci+diff}` 核差=diff=4、t≈0.5 返 `[NaN,NaN]` 两支断开；③`parabola{focus+directrix}` 核 \|PF\|=dist(P,准线)、p=2、顶点(0,0)、焦点在准线下方时轴自动翻转；④标准式 ellipse/hyperbola/parabola（含 rotate:90 旋转轴）；⑤通用 e=0.5 椭圆/e=1 抛物线/e=2 双曲线，别名 `eccentricity`/`ecc`/`e` 产出一致、核 \|PF\|=e·dist；⑥中文 type；⑦12 类非法参数抛错；⑧expr 摘要逐字节冻结 | ✅ | 单测必须**真实调用** `conicSpec` 并做容差数值断言（`near`/`nearPt`/`dist`/`distLine`），不要用静态正则替代；`expr` 摘要逐字节冻结（含全角括号、`−` U+2212 减号、中文），防 AI 回放 / `describe()` 状态回读格式被无意改动而回归；双曲线 NaN 断开带用 `Number.isNaN` 判定（JSON 化会显示成 null）；旧 `regularPolygonSpec` 78 项无回归；Node 22 ESM 可直接 import 无 `type` 字段的 `.js`，无需 `package.json`；沙箱无真实 JSXGraph，曲线渲染 / 断点断开 / 线型颜色仍需浏览器目视确认 |

> 状态 ✅：`tests/board2d_conic_spec.mjs` 本地实跑 **72/72** 断言全通过（7 个 section：
> A 椭圆第一定义 / B 双曲线第一定义 / C 抛物线第二定义 / D 标准式+rotate /
> E 通用离心率三分支 / F 中文 type 别名 / G 非法参数抛错）。几何性质全部由 `at(t)` 采样点
> 容差断言驱动，非静态正则；`expr` 摘要逐字节冻结。回归 `tests/board2d_regularPolygon_spec.mjs`
> **78/78** 全绿、无回归。该单测由纯函数直接驱动，无浏览器 / JSXGraph 依赖，稳定可复跑；
> 真实曲线渲染与断点断开仍需带浏览器环境目视确认（见「已知限制」）。

## 原生 remove 命令 · 删除与局部重画（本轮新增 2026-11-17 第九轮）

> 落实「MCP 式读取画板状态后修改图形」长期缺失的一环——此前 `js/executor.js` 内部虽有
> `remove(id)`（供画板删除工具调用），但 AI 的 JSON 命令协议里**没有 `remove` 这个 op**，
> 而提示词例26 / 例30 与本清单用例 72 却写着「要改整体请先 `remove` 主图元再重发」，AI 照抄也发不出来；
> 想改掉一个已画好的图元只能 `clear` 整板重画（丢掉用户其它已有图形）或 `move` 挪自由点。
> 本轮补上原生 `remove`：`planRemove` 纯函数沿依赖图级联收集依赖者并按依赖倒序删除，
> `execute()` 前置分支回传 `removed` / `missing`；前端 `js/board.js` **零改动**
> （`remove` 不在 `isTransient` 名单内，会进 `doc.commands` 可回放 / 可保存，自检修正轮也不过滤它）。
> 同时落实连续多轮 TODO ⑤：新增 `tests/run-2d-specs.mjs` 聚合 3 个 2D 单测（不新增 `package.json`，
> 以免 Cloudflare Pages 因根目录出现 package.json 触发构建影响静态部署）。
> 纯 2D 协议增量，3D 分支 / `editor.html` / `appId` 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 77 | 把已画好的内接正六边形改成同圆内接正三角形（读状态 → 删除 → 同名重发 → 自检） | 状态快照有 O(0,0) / `circle` c1(O,2) / `regularPolygon` hex(inscribed@n=6, 顶点 hex1..hex6) → `remove` id:"hex"（级联清掉 hex1..hex6）→ `regularPolygon` id:"hex" circle:"c1" sides:3 vertexIds:[P1,P2,P3] → `verify` oncircle(P1,c1)/(P2,c1)/(P3,c1) expect:0 tol:0.05 → `verify` distance(P1,P2) expect:3.4641 tol:0.01（内接正三角形边长 R√3 = 2√3 ≈ 3.4641） | ✅ | **别 `clear` 整板**（会丢掉 O / c1 等用户已有图形）、别给新图元另起 id 堆垃圾；删完用**同名 id** 重发才不会撞「id 重复定义」；`c1` / `O` 没被删，直接引用，不要重新 `point` / `circle`；`remove` 的 id 必须来自状态快照（先读状态后引用）；verify 只写可直接给出的预期值；见 `ai/board-prompt.js` 例31 |
| 78 | ids 批量删除 / 级联依赖 / 缺失 id 宽容 / 非法参数 / 单测护栏 | `remove` ids:["h","cM","T1"]（一次删多条辅助线与切点）→ 删点 A 时级联删掉引用它的 `segment` s1 / `polygon` tri（依赖者先删、目标后删）→ `remove` id:"notExist" 回 `ok:true` 且 `missing:["notExist"]`，不整批失败 → 非法：`ids:"__all__"` / 空数组 / 空字符串 / 非字符串成员 / 缺 id 一律 `ok:false` → `node tests/board2d_remove_spec.mjs` → `node tests/run-2d-specs.mjs` | ✅ | `remove` **不支持 `ids:"__all__"`**（清空只能 `clear`，且只在用户明确要求重画/新建时用）；级联与画板删除工具同语义，防悬空引用；`planRemove` 在引擎无 `parents`/`childElements` 时降级为只删显式项、不抛错不误删；`removed` 按依赖倒序回传供 AI 自检；删 `regularPolygon` 主图元会连带清掉派生顶点，同名重发不撞 id |

> 状态 ✅：`tests/board2d_remove_spec.mjs` 本地实跑 **38/38** 断言全通过（9 个 section：
> 单 id / ids 去重 trim / 缺失宽容 / 多级 `parents` 级联与倒序 / 三种 `childElements` 形状 /
> `regularPolygon` 派生顶点 / 无依赖信息降级 / 10 类非法参数抛错 / 4 层链式不动点收敛），
> 真实调用 `planRemove` 做断言、非静态正则；`tests/run-2d-specs.mjs` 聚合 **3/3** 脚本全通过，
> 既有 `conicSpec` **72/72**、`regularPolygonSpec` **78/78** 无回归。全仓 68 个 JS 文件 `node --check` 通过。
> 真实 JSXGraph 上级联所依赖的 `parents` / `childElements` 形状仍需带浏览器环境目视确认（见「已知限制」）。

## 易错图形补遗：弓形面积阴影 / 旋转相似（本轮新增 2026-11-17 第十轮）

> 落实连续多轮 TODO 交接项④「其它易错图形」里剩的两项。两者协议都没有单条原生命令，
> 此前 AI 要么硬找不存在的参数、要么手算复合坐标。本轮只增 `ai/board-prompt.js` 例32/例33 few-shot，
> 全程复用既有 `point`/`polygon`/`style`/`arc`/`segment`/`transform`/`verify`，**未改执行器 / 3D / editor.html**。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 79 | 圆心 O(0,0)、半径 3，把第一象限弧与弦围成的弓形区域涂阴影 | `point` O/P0(3,0)/P1(2.121,2.121)/P2(1.5,2.598)/P3(0,3)（弧上采样点 R·cosθ/R·sinθ 数值化）→ `polygon` bow points:[P0,P1,P2,P3]（闭合边 P3→P0 即弦）→ `style` bow fill:true fillColor:"#93C5FD" fillOpacity:0.35 → `arc` bowArc center:O from:P0 to:P3（光滑弧边）→ `segment` bowChord P0→P3 → `verify` oncircle(P1,c1)=0 / distance(P0,P3)=4.243≈3√2 | ✅ | **没有「填充弓形」原生参数**，别在 arc/circle 上找 fill（circle 的 fill 是整圆）；fill 打在 polygon 上；采样点先 `point` 建好再进 `polygon`（先创建后引用）；坐标写成算好的数字、不写 cos(45)；扇形变式 polygon points 前加圆心 O 才对；见 `ai/board-prompt.js` 例32 |
| 80 | 以 O 为中心把 △ABC 放大 2 倍再逆时针旋转 90°，确认相似比 2、旋转角 90° | `point` O/A(1,1)/B(3,1)/C(2,3) → `polygon` tri → `transform` triS of:tri type:scale k:2 center:O → `transform` triSR of:triS type:rotate angle:90 center:O（链式，第二条 of 引用第一条输出 id）→ 逐点核对：单独 `transform` A1 of:A scale k2 → `transform` A2 of:A1 rotate 90 → `verify` distance(O,A)=1.414(√2) / distance(O,A2)=2.828(2√2) / angle(A,O,A2)=90 tol:0.5 | ✅ | **没有单条「旋转相似/spiral similarity」命令**，别找、别手算 cos/sin 复合坐标；两条 `transform` 链式、都带同一 center:O（共心）；第二条 of 必须引用第一条输出 id（triS/A1），写成原始 tri/A 会漏掉放大；transform 输出按 id 注册可被下一条引用（先创建后引用）；整份 polygon 副本顶点不单独命名，逐点核对就单独变换一个已命名点；verify 只写可直接给出的预期值；见 `ai/board-prompt.js` 例33 |

> 状态 ✅：两例全程复用既有命令，`node --check ai/board-prompt.js` 通过；采样点/相似比/旋转角的期望值按
> R·cosθ/R·sinθ 与位似+旋转公式手算核对（弓形弦长 3√2≈4.243、|OA|=√2≈1.414、2 倍后 2√2≈2.828、∠AOA₂=90°）。
> 真实 JSXGraph 上 polygon 填充用折线逼近弧的圆滑度、`transform` 链式输出被下一条 of 引用的运行时行为仍需带浏览器环境目视确认（见「已知限制」）。

## 函数图像分段裁剪 / 多区间定义域（本轮新增 2026-11-17 第十一轮）

> 落实任务清单 §2「扩展 JSON 命令协议」里唯一未落地的一项。此前「定义域 [-5,-1]∪[1,5]」
> 「1/x 挖掉 x=0 附近」「tan(x) 断渐近线」只能拆多条 `function` 各自 from/to（用例 11 的权宜做法）：
> 同一函数占多个 id、样式重复、交点筛选不知引用哪段、改一处改一批。本轮把分段下沉为
> `function` 的原生 `segments` / `exclude` 字段，执行器（parseFunctionSegments 纯函数）与提示词同步。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 81 | 画 y=1/x，只保留 x∈[-5,-1] 和 x∈[1,5] 两段，标出 x=2 处取值 | `function` f1 expr:"1/x" from:-5 to:5 **segments:[[-5,-1],[1,5]]** → `style` f1 color/strokeWidth（一条命令一个 id）→ `verify` kind:evaluate expr:"1/x" x:2 expect:0.5 tol:0.001 | ✅ | **别拆成两条 function**（多 id / 样式重复 / intersect 不知引用哪条）；端点写数字不写 `-pi/2`/`a`/`x<0`（非法段被静默丢弃可能整段消失）；segments 是白名单、区间外采样点记 NaN 自动断开，段间**不连线**；分段只决定画哪几段 x、不决定每段换表达式（分段函数仍需两条不同 expr，见用例 11）；见 `ai/board-prompt.js` 例34 |
| 82 | y=1/x 去掉中间间断；tan(x) 在渐近线处断开；叠加值域裁剪 | 变式 A：`function` f1 expr:"1/x" from:-5 to:5 **exclude:[[-1,1]]**（挖洞黑名单）；变式 B：`function` g expr:"tan(x)" from:-5 to:5 **exclude:[[1.5,1.7]]**；变式 C：在 81 命令后加 `ymin`:-4,`ymax`:4 去掉趋近 ±∞ 的尾部 | ✅ | exclude 是黑名单、闭区间端点也不画；segments 与 exclude 可叠加（先并集后相减）；与 ymin/ymax、滑动条表达式、style、intersect 全兼容（仍是**一个**图元、一个 id）；倒序 / 重叠 / 相邻段自动归一、超出 from~to 自动钳制、最多 12 段、非法项静默丢弃不整批失败；describe()/inspect 回读带「分段{…}」 |
| 83 | 画 y=x+1 在 x∈[-4,2) 上，左端点实心、右端点空心，并验证 f(0)=1 | `function` f1 expr:"x+1" from:-4 to:2 segments:[[-4,2]] → `style` f1 color/strokeWidth → `point` L(-4,-3) + `style` L face:"o" size:6 **solid:true** → `point` R(2,3) + `style` R face:"o" size:6 **hollow:true** → `verify` kind:evaluate expr:"x+1" x:0 expect:1 tol:0.001 | ✅ | **先 point 建点、再 style 改点 id**，别 style 不存在的 id；端点坐标数值化（y=f(端点x)）；空心用 hollow、实心用 solid，二者二选一；见 `ai/board-prompt.js` 例35 |
| 84 | 数轴开区间 (0,3] 端点标记；把已有空心端点改成实心 | 变式 A（开区间）：`point` E0(0,0) + `style` E0 face:"o" hollow:true（空心）+ `point` E3(3,0) + `style` E3 face:"[]" solid:true（方点表闭）；变式 B（改开闭）：只重发 `style` R hollow:false solid:true，**别重新 point 同名 id**（重复定义失败） | ✅ | hollow 别与 fill:true 同写（fill 加半透明底色会糊住空心）；size 写 1~20 数字、端点常用 5~7；face 支持 o/圆、[]/方、菱形、三角等中文别名；点型进数值快照回读形如 point@(0,0) 点型{face:o hollow}，改外观只发 style |

> 状态 ✅：`tests/board2d_function_segments_spec.mjs` 无头单测真实调用 `parseFunctionSegments`，
> 覆盖未写分段零回归、多段并集、挖洞、叠加、区间归一/钳制/上限、闭区间边界（随聚合入口一起跑）。
> 未写 segments/exclude 时 `active=false`，走原有整段出图路径，`ymin/ymax` 旧行为不变。
> 状态 ✅：`tests/board2d_style_point_spec.mjs`（本轮新增）无头单测真实调用 `stylePointSpec`，
> 覆盖未写点型字段零回归、face 中英文别名归一、未知值宽容、size 数值化与 1~20 钳制、
> hollow（face 缺省 o / 透填充 / 描边保底 1.5）、solid（fillOpacity:1）、二者互斥、fillColor、summary 回读（50 项断言）。
> 真实 JSXGraph 上 NaN 断点是否如预期断开、空心/实心端点渲染与线宽/颜色仍需带浏览器环境目视确认（见「已知限制」）。

## TODO 交接（下一步）
1. 自检状态条做成 AI 面板固定 DOM 徽标（现为逐轮日志行）。
2. 收敛判定引入「残差改善量」而不只数失败项。
3. 收敛后把 `probeVerify` 结果回画成最终 ✔ 读数。
4. [本轮已完成] 其它易错图形（弓形面积阴影、旋转相似）few-shot——见例32/例33、用例 79/80。
5. [本轮已完成] 分段交界处的空心 / 实心端点标记——给 2D `style` 补点型样式 `face`/`size`/`hollow`/`solid`，见例35、用例 83/84、`stylePointSpec` 单测；仅剩分段裁剪 + 空心/实心端点在真实 JSXGraph 上目视确认。
6. 更多易错图形 few-shot（如旋转体截面、极坐标曲线、含参不等式区域，需先确认执行器是否支持对应协议）。
7. `remove` 的级联在真实 JSXGraph 上目视确认（见「已知限制」）；`expressions` 里按标识符引用滑动条的曲线是否随级联一并删除也需浏览器复验。

## 已知限制
- `inspect` 派生量查询（本轮新增）复用 `measureValue` 求值，表达式含滑动条变量时依赖画板引擎的
  JessieCode 上下文取当前值；沙箱无头环境只验证纯数值表达式（用例 50~52），带滑动条的函数需在
  浏览器环境补测。派生量不画临时读数、不进 `doc.commands`，仍受两阶段回读「只回读一轮」约束。
- `inspect` 两阶段回读由前端 `aiSend()` 驱动（与自检回读闭环同理，画板实例在浏览器侧）：读数来自 `executor` 注册表，需在带浏览器 + LLM 环境确认二次调用链路与面板展示（用例 47/48）；查询轮最多一次，不会与自检修正轮互相递归。
- 沙箱无头环境无法实例化真实 JSXGraph，上述用例需在带浏览器的环境目视确认或补单测；命令序列本身已与 `js/executor.js` 协议逐条对齐。
- `measure` 在前端画板生成临时读数并回传数值；read-back 闭环已在 `js/board.js` 接入（执行后用 measure 数值驱动 LLM 二次核对并自动修正），无需后端改造。沙箱无头环境无法跑真实 JSXGraph + LLM，闭环行为需在带浏览器的环境目视确认（用例 14/15/16/20/24）。
- 本轮起 read-back 闭环由 `verify` 的 `pass:false` 精确触发（纯 `measure` 只展示读数、不再消耗一次 LLM 调用）；判定容差默认 `tol=0.05`，角度用例建议显式给 `tol:0.5`。闭环最多自动修正 3 轮（每轮静默复跑原始 verify 机器判定收敛，横跳 / 失败项变多 / 连续 2 轮无改善 / 达上限提前收手），不递归；`expect`/`expectRange` 的取值合理性由 AI 在规划阶段给出，仍需带浏览器环境回归确认（用例 29/30、37~39）。
- `conic` 用 JSXGraph 的 `curve` 元素（参数曲线函数 `[fx,fy,0,1]`）绘制：沙箱无头环境只验证了参数换算与采样点的数学正确性，**曲线在真实画板上的渲染、NaN 断点是否如预期断开、线宽/颜色**仍需带浏览器环境目视确认（用例 59~61）。`focus`+`directrix` 形态依赖注册表里准线元素的端点坐标；已画出的 `conic` 是静态参数曲线（不随焦点/准线被 `move` 拖动实时重算，回放/保存时按命令重建），与 `transform` 的静态副本行为一致。
- `regularPolygon` 的 n 个顶点落成 `fixed:true` 的独立 `point`（用例 65~69）：沙箱无头环境只验证了顶点坐标的数学正确性与注册表/数值快照/删除联动，**真实画板上拖动滑动条 `radius` 或 `center` 点时函数坐标是否实时刷新、拖动交互是否被 `fixed` 正确禁用**仍需带浏览器环境目视确认。它按命令重建（回放/保存时重算顶点），与 `conic` / `transform` 的静态行为一致；派生顶点占 id，删除主图元时联动清理，勿把顶点 id 当成用户可长期持有的自由点。
- `remove` 的级联依赖来自 JSXGraph 元素的 `parents` / `childElements`（用例 77/78）：沙箱无头单测只能用 mock 依赖图覆盖，真实引擎里这两种字段的形状因 JSXGraph 版本 / 图元类型而异；若引擎不提供，执行器会**降级为只删显式指定项**（不抛错、不误删），此时需按依赖倒序逐条 `remove`。真实画板上删点后依赖它的线段 / 圆是否如预期一并消失、同名 id 重发是否顺畅，仍需带浏览器环境目视确认；`expressions` 里按标识符引用滑动条的曲线（`expr:"a*x^2"`）是否随级联一并删除，也需在浏览器复验（前端删除工具已有 `exprMentions` 匹配，AI 的 `remove` 走执行器依赖图，二者语义可能不完全一致）。
- 点型样式（本轮新增，用例 83/84）：沙箱无头单测只验证了 `stylePointSpec` 的属性归一/钳制/互斥逻辑与命令序列对齐，**真实 JSXGraph 上 `face` 各点型（尤其 `hollow` 透填充+描边的空心观感、`solid` 填充跟随描边色、方点/菱形/三角）的渲染效果**仍需带浏览器环境目视确认；`hollow` 不要与 `fill:true` 同写，否则半透明底色会糊住空心。点型摘要挂在元素 `__aiPointStyle` 供 describe()/inspect 回读，回放/保存时随命令重建。

## 极坐标曲线（polar 原生命令，本轮新增 2026-11-19 第十三轮）

> 落实连续多轮 TODO 交接项⑤「极坐标曲线」，且执行器支持已确认可达。此前画玫瑰线 / 心形线 / 阿基米德螺线
> 只能让 AI 手算每个采样点的 (x,y) 再逐点 `point` 连 `polygon`：坐标难算、点数僵硬、无法参数化联动，
> 对标大角几何「自研数学 DSL / 符号计算」明显吃亏。本轮新增原生 `polar`：AI 只给 r(t) 表达式与极角范围，
> 执行器（`polarSpec` 纯函数 + `curve` 元素）按 x=r·cos t / y=r·sin t 换算成参数曲线。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 85 | 画三叶玫瑰线 r=3cos(3θ)，并验证 r(0)=3、r(π/3)=0 | `polar` id:"rose" expr:"3*cos(3*t)" from:0 to:6.283 samples:600 color:"#E11D48" strokeWidth:2.5 → `verify` kind:evaluate expr:"3*cos(3*t)" x:0 expect:3 tol:0.001 → `verify` x:1.047198 expect:0 tol:0.001 | ✅ | **别手算采样点逐点 point + polygon**（坐标抄错、点数僵硬）；变量写 `t`（θ/theta 执行器归一），from/to 写弧度**数字**不写 "pi"/"2π"；r<0 的瓣由引擎按参数曲线自然绘出，别取 abs 或拆段；自检用 `evaluate` 核 r(t) 表达式值，别用 `measure distance` 量曲线本身；describe()/inspect 回读 `polar:r=3*cos(3*t) θ∈[0,6.283] 采样600`；见 `ai/board-prompt.js` 例36 |
| 86 | 画心形线 r=2+2cosθ；再用滑动条 a 驱动螺线 r=a·t 配 animate 自动演示 | 变式 A：`polar` id:"cardioid" expr:"2+2*cos(t)" from:0 to:6.283 color:"#1D4ED8"；变式 B：`slider` id:"a" min:0.5 max:3 value:1 step:0.1 → `polar` id:"spiral" expr:"a*t" from:0 to:12.566 color:"#059669" → `animate` id:"a" | ✅ | 表达式内可引用滑动条 id（a 由引擎取实时值，拖动曲线联动），但 from/to/turns/samples 仍须写**数字**；螺线多圈把 to 写大（12.566≈4π 两圈），turns 仅在未给 to 时生效；polar 是普通 curve 图元，可 style / label / 被 intersect 引用、进文档；回放/保存按命令重建 |

> 状态 ✅：`tests/board2d_polar_spec.mjs` 无头单测真实调用 `polarSpec`，覆盖 expr 非空与变量归一
> （t/theta/θ）、from/to 默认与交换、turns 圈数别名、samples 60~2000 钳制、非法参数抛错、
> 占位 at/rAt 形状、summary/meta 回读、综合命令（玫瑰线 + 滑动条螺线）；与 `tests/run-2d-specs.mjs`
> 聚合入口一起跑。真实极径 r(t) 由 `case 'polar'` 用 JessieCode 编译闭包注入，沙箱无头环境不实例化
> JSXGraph，**真实画板上 r(t) 求值、滑动条联动、r<0 负半径瓣的绘制、采样密度与断点渲染**仍需带浏览器目视确认（见「已知限制」）。

## TODO 交接更新（2026-11-19 第十三轮）
1. [本轮已完成] 极坐标曲线协议与 few-shot——原生 `polar` + `polarSpec` + 例36 + 用例 85/86。
2. [待办] 自检状态条做成 AI 面板固定 DOM 徽标。
3. [待办] 收敛判定引入「残差改善量」；收敛后把 probeVerify 结果回画成最终 ✔ 读数。
4. [第十四轮已完成] 含参不等式区域——原生 `inequality` + `inequalitySpec` + 例37 + 用例 87/88（见下）。
5. [待办] polar 在真实 JSXGraph 上的采样密度 / NaN 断点渲染目视确认。

## 不等式区域（inequality 原生命令，本轮新增 2026-11-19 第十四轮）

> 落实连续多轮 TODO 交接项「含参不等式区域」，且已确认 `vendor/jsxgraphcore.js` 原生注册
> `inequality` 元素（接受 `line` / `functiongraph` 作边界、`inverse` 控制填充侧、`fillColor`/`fillOpacity`
> 控制观感）。此前画 y≥x²-4 可行域、线性规划阴影只能让 AI 手算大量采样点再逐点 `point` 拼 `polygon`
> 近似：点数僵硬、边界锯齿、表达式一变就得重算、滑动条无法联动，对标大角几何「数学 DSL / 区域填充」
> 明显吃亏。本轮新增原生 `inequality`：AI 只声明边界 + 填充侧，执行器（`inequalitySpec` 纯函数 +
> `case 'inequality'`）编译边界 functiongraph 并调用原生元素填充。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 87 | 画抛物线 y=x²-4 上方阴影（y≥x²-4），验证边界在 x=0 处 y=-4 | `inequality` id:"reg1" expr:"x^2-4" side:"above" from:-5 to:5 color:"#C62828" fillOpacity:0.25 → `verify` kind:evaluate expr:"x^2-4" x:0 expect:-4 tol:0.001 | ✅ | **别手算采样点逐点 point + polygon**（僵硬/锯齿/无法联动）；expr 写函数右式（变量 x），也接受 `expr:"y>=x^2-4"` 自动剥离并推断侧；side 写"上/above"→inverse:true；from/to 写**数字**；自检用 `evaluate` 核边界函数值，别用 `measure distance` 量阴影本身；describe()/inspect 回读 `inequality:y>x^2-4 side=above fill=#C62828`；见 `ai/board-prompt.js` 例37 |
| 88 | 直线边界线性规划 x+y≤3 阴影；滑动条 a 驱动 y≤x²+a 动态区域 | 变式 A：`point` P(0,3) + `point` Q(3,0) → `line` lx through:[P,Q] → `inequality` id:"lp" boundary:"lx" side:"below" color:"#1D4ED8" fillOpacity:0.2（方向与意图相反就改 side/inverse，先 remove 再重发）；变式 B：`slider` id:"a" min:-3 max:3 value:0 step:0.5 → `inequality` id:"dyn" expr:"x^2+a" side:"below" from:-5 to:5 → `animate` id:"a" | ✅ | boundary 引用的 line/函数 id 必须**先建好**（先创建后引用）；表达式引用滑动条 id（a 由引擎取实时值，拖动边界联动），但 from/to/坐标须写数字；显式 `inverse:true/false` 优先于 side；fillOpacity 0.05~0.9；inequality 可 style / remove / 进文档；回放/保存按命令重建 |

> 状态 ✅：`tests/board2d_inequality_spec.mjs` 无头单测真实调用 `inequalitySpec`，覆盖边界二选一
> （expr/boundary/都缺抛错、expr 优先）、"y<…"/"y>=…" 比较符前缀剥离与侧推断、side（中英文别名）
> → inverse 映射、显式 inverse 优先（布尔/字符串）、from/to 数值化交换、fillColor/fillOpacity/strokeColor
> 归一与钳制、summary/meta 回读、综合命令（函数边界可行域 / 线性规划 / 滑动条动态区域）；与
> `tests/run-2d-specs.mjs` 聚合入口一起跑。真实 y=f(x) 编译与 JSXGraph inequality 填充由
> `case 'inequality'` 在浏览器侧完成，沙箱无头环境不实例化 JSXGraph，**填充方向（inverse ↔ side）、
> 边界 functiongraph 的可见性、fillColor/fillOpacity 观感**仍需带浏览器环境目视确认（见「已知限制」）。

## TODO 交接更新（2026-11-19 第十四轮）
1. [本轮已完成] 含参不等式区域协议与 few-shot——原生 `inequality` + `inequalitySpec` + 例37 + 用例 87/88。
2. [待办] 自检状态条做成 AI 面板固定 DOM 徽标。
3. [待办] 收敛判定引入「残差改善量」；收敛后把 probeVerify 结果回画成最终 ✔ 读数。
4. [待办] 旋转体截面 few-shot。
5. [待办] inequality 填充方向（inverse ↔ side）与边界可见性在真实 JSXGraph 上目视确认。

## 已知限制（第十四轮追加）
- 不等式区域（inequality，用例 87/88）：沙箱无头单测只验证了 `inequalitySpec` 的规格归一、侧→inverse
  映射与命令序列对齐，**真实 JSXGraph 上填充方向（side/inverse 到底填边界哪一侧）、边界 functiongraph
  的可见性、fillColor/fillOpacity 的观感**仍需带浏览器环境目视确认；若填充方向与意图相反，AI 应改
  `side` 或显式 `inverse` 重发（同 id 先 `remove` 再 `inequality`）。`expr` 的 y=f(x) 由 `case 'inequality'`
  用 JessieCode 编译、滑动条变量由引擎取实时值（同 function/polar），沙箱只验证规格不求值。
- `boundary` 模式只接受 JSXGraph inequality 支持的 `line` / `functiongraph` 作为边界；用普通 `curve`
  （conic / polar 的输出）作 boundary 时引擎可能不填充，AI 应改用 expr 或先建 line/function。描述摘要
  `inequality:y>… side=… fill=…` 挂在元素 `__aiInequality` 供 describe()/inspect 回读，回放/保存按命令重建。


## 三角形四心符号计算（inspect kind:center，本轮新增 2026-11-19 第十五轮）

> 落实连续多轮 TODO 交接项「符号计算」强项，与 `inspect kind:vertex`（二次函数配方）姊妹篇。
> 此前画三角形的重心 / 外心 / 垂心 / 内心只能让 AI 心算坐标：重心还简单，外接圆（两边中垂线交点）、
> 垂心（欧拉线）、内心（边长加权 a·A+b·B+c·C）极易抄错，对标大角几何「自研数学 DSL / 符号计算」
> 明显吃亏。本轮给 `inspect` 派生量新增 `kind:"center"`：AI 先建三点（或直接用状态快照里已有 id，
> MCP 式），一条命令回读四心精确坐标，再把数字落进 point / circle 并用 verify 自检。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 89 | 画直角三角形 A(0,0) B(6,0) C(0,8)，标出重心/外心/垂心/内心并画外接圆与内切圆 | `point` A(0,0) B(6,0) C(0,8) + `polygon` tri → `inspect` kind:"center" of:[A,B,C]（收到【查询读数】回「重心G(2,2.667); 内心I(2,2) r=2; 外心O(3,4) R=5; 垂心H(0,0); 面积=24」）→ 第二轮 `point` G(2,2.667) O(3,4) H(0,0) I(2,2) + `circle` circ center:"O" radius:5 + circle inc center:"I" radius:2 → `verify` kind:oncircle of:[A,"circ"] expect:0 tol:0.05 / oncircle [B,circ] / perpendicular [A,"H",B,C] expect:0 tol:0.5 / collinear [O,G,H] expect:0 tol:0.05 | ✅ | **别心算四心坐标**（斜边中点/欧拉线/内心加权最易抄错），一律用 center 回读；两阶段回读第二轮别再发 inspect；point 坐标写数字不写 "(A+B+C)/3"；外接圆 radius=R、内切圆 radius=r 都写数字；自检用 oncircle/perpendicular/collinear 关系断言，**别用 measure distance 量半径**（R/r 已在读数里）；center 是 inspect 专用 kind，measure/verify 不认。见 `ai/board-prompt.js` 例38 |
| 90 | 三点还没画时直接给坐标算四心；三点共线的退化说明 | 变式 A（无需先画点）：`inspect` kind:"center" points:[[0,0],[6,0],[0,8]] → 回同样四心；变式 B（共线退化）：`point` P(0,0) Q(1,1) R(2,2) → `inspect` kind:"center" of:[P,Q,R] → 回「重心G(1,1); 内心I…; 面积≈0 三点共线，外心/垂心无意义」；AI 如实说明只报重心/内心、**不画外接圆** | ✅ | points 直接给坐标须写**数字数组** [[x,y],…]，of 引用三点须先建好（先创建后引用）；可与其它派生量在 `derive` 里批量混查；共线时外心/垂心记 null（无穷远），读数提示「无意义」，不要硬套公式画圆或报坐标；三点重合 / 非法坐标不静默猜值，center 会降级回错误提示。 |

> 状态 ✅：`tests/board2d_center_spec.mjs` 无头单测真实调用 `triangleCentersFromPts`，覆盖直角三角形
> （外心=斜边中点、垂心=直角顶点、内心=(r,r)、外接/内切半径、面积、欧拉线共线）、等腰三角形
> （四心都在对称轴上）、一般不等边三角形（外心到三顶点等距、内心到三边等距= r、欧拉线 HG=2·GO）、
> 钝角三角形、共线退化（外心/垂心记 null、重心内心仍给）、6 类非法参数抛错；与 `tests/run-2d-specs.mjs`
> 聚合入口一起跑。真实画板上四心坐标落点、外接圆/内切圆的渲染仍需带浏览器目视确认（见「已知限制」）。

## TODO 交接更新（2026-11-19 第十五轮）
1. [本轮已完成] 三角形四心符号计算——`inspect kind:center` + `triangleCentersFromPts` + 例38 + 用例 89/90。
2. [待办] 自检状态条做成 AI 面板固定 DOM 徽标。
3. [待办] 收敛判定引入「残差改善量」；收敛后把 probeVerify 结果回画成最终 ✔ 读数。
4. [待办] 旋转体截面 few-shot。
5. [待办] center 四心在真实 JSXGraph 上的落点 / 外接圆内切圆渲染目视确认。

## 已知限制（第十五轮追加）
- 三角形四心（inspect kind:center，用例 89/90）：沙箱无头单测只验证了 `triangleCentersFromPts` 的闭式解数学正确性与
  命令序列对齐，**真实画板上把回读坐标落成 point / circle 的渲染效果**仍需带浏览器目视确认。四心走两阶段回读链路
  （首轮 inspect →【查询读数】→ 第二轮构造），与 vertex 同：只读一轮、不画图元、不进 `doc.commands`，第二轮禁止再发 inspect。
- `center` 是 inspect 专用派生量，`measure` / `verify` 不认这个 kind（与 vertex 一致）：它回的是四心坐标文本，
  用来落点 / 画圆；核构造结果请用 verify 关系断言（oncircle / perpendicular / collinear / distance），别用 measure 去量半径。
- 三点共线（退化）时外心 / 垂心 / 外接半径记 null，读数提示「无意义」；AI 应如实说明、只报重心与内心，
  不要硬套公式画外接圆。三点重合、坐标非数值等非法输入会降级回错误提示，不静默猜值。

## 旋转体轴截面 few-shot（例39，本轮新增 2026-11-21 第十六轮）

> 落实连续多轮 TODO 交接项④「旋转体截面 few-shot」。旋转体（圆柱/圆锥/圆台/球）的过轴截面是立体几何最易画错的
> 2D 图：底面半径 r 与直径 2r 混淆、母线 l=√(r²+h²) 算错、圆台上下底半径写反。本轮为纯提示词增量，不改执行器：
> 在 `ai/board-prompt.js` 新增「易错图形·旋转体轴截面」小节 + 例39，把轴截面归一为 2D 点/多边形/圆的数值化画法
> （旋转轴取 y 轴、底面在 x 轴），并用 verify distance 回读底边/两腰核对。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 91 | 画底面半径 r=2、高 h=3 的圆锥过轴截面，验证底边是直径、两腰（母线）等长 | `point` A(−2,0) B(2,0) V(0,3) → `polygon` sec[A,B,V] → `verify` kind:distance of:[A,B] expect:4 tol:0.01（底边=2r）/ distance [A,V] expect:3.606 tol:0.01（母线√13）/ distance [B,V] expect:3.606 tol:0.01（等腰） | ✅ | **底边=直径 2r=4，别画成半径 2**；锥顶固定在 y 轴 (0,h)；母线 √(2²+3²)≈3.606 只写进 verify expect，不写进 point 坐标；两腰各一条 verify 核相等；见 `ai/board-prompt.js` 例39 |
| 92 | 圆柱 / 圆台 / 球的过轴截面变式 | 圆柱(r=2,h=3)：`point` A(−2,0) B(2,0) C(2,3) D(−2,3) + `polygon`[A,B,C,D]，verify [A,B]=4、[A,D]=3；圆台(r1=1 上底,r2=2 下底,h=3)：下底(±2,0) 上底(±1,3) + polygon，verify 两腰=√10≈3.162、下底=4 上底=2；球(R=2)：`point` O(0,0) + `circle` center:"O" radius:2 | ✅ | 圆台 **r1 上底、r2 下底别写反**（反了梯形上下颠倒）；矩形/梯形顶点坐标写数字；球轴截面是大圆，半径写 circle radius、不用 verify distance 量；先 point 后 polygon/circle（先创建后引用）。 |

## TODO 交接更新（2026-11-21 第十六轮）
1. [本轮已完成] 旋转体截面 few-shot——例39 + 用例 91/92（圆锥/圆柱/圆台/球过轴截面的 2D 数值化画法）。
2. [待办] 自检状态条做成 AI 面板固定 DOM 徽标（需改 js/board.js，非本任务职责范围）。
3. [待办] 收敛判定引入「残差改善量」；收敛后把 probeVerify 结果回画成最终 ✔ 读数（需改 js/board.js）。
4. [待办] 更多易错图形 few-shot：正棱锥/正棱台轴截面、空间几何体表面展开图。
5. [待办] center 四心 / 旋转体截面顶点在真实 JSXGraph 上的落点与渲染目视确认。

## 已知限制（第十六轮追加）
- 旋转体轴截面（例39，用例 91/92）：纯提示词增量，`verify kind:distance expect` 的机器判定复用既有 `judgeMeasure`
  （无需改执行器）；轴截面顶点坐标由 AI 按 r/h 数值化算出后写进 point，沙箱无头环境不做真实 JSXGraph 渲染，
  顶点落点 / polygon 观感仍需带浏览器目视确认。
- 球轴截面是大圆：circle radius 写数字，半径已在数值快照 / 读数里，不要画蛇添足用 measure distance 去量。

## 空间几何体表面展开图 few-shot（例40，本轮新增 2026-11-22 第十七轮）

> 落实连续多轮 TODO 交接项⑤「表面展开图 few-shot」。展开图是把立体表面摊平到 2D 平面，最易错的是把 3D 量
> （底面周长、母线、扇形圆心角）当成 2D 边长硬猜。本轮纯提示词增量：在 `ai/board-prompt.js` 新增例40，把
> 圆柱/圆锥/正方体展开归一为 point+polygon+circle 的数值化画法，并用 verify distance 回读周长/高核对。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 93 | 画半径 r=1、高 h=2 的圆柱表面展开图（侧面矩形 + 上下底面圆），验证侧面宽=底面周长、高=柱高 | `point` A(0,0) B(6.283,0) C(6.283,2) D(0,2) → `polygon` side[A,B,C,D] → `point` O1(1,−1.6) O2(1,3.6) → `circle` base1 r=1 / base2 r=1 → `verify` distance [A,B] expect:6.283 tol:0.01（=2πr）/ distance [A,D] expect:2 tol:0.01（=h） | ✅ | **侧面宽是底面周长 2πr≈6.283，不是 r=1 也不是直径 2**；两底面圆挪到矩形上下方、别与侧面重叠；先 point 后 polygon/circle；见 `ai/board-prompt.js` 例40 |
| 94 | 圆锥 r=1、h=√3 的侧面展开扇形；棱长 1 的正方体十字展开图 | 圆锥：`point` O(0,0) + 半圆弧采样点 (−2,0)(−1.732,1)(0,2)(1.732,1)(2,0) → `polygon` 扇形 + `circle` 底面 r=1；母线 l=√(1²+3)=2、弧长=2πr=6.283、圆心角 θ=360°·r/l=180° → verify distance 核扇形半径=2（θ 在 message 说明，无 measure kind）。正方体十字：6 个边长 1 的正方形共边拼接（中间+上+下+左+右+上方右侧），每面 point 顶点+polygon（相邻面共用顶点 id）→ verify distance 边长=1 | ✅ | 圆锥**扇形半径是母线 l=2，不是 r=1**；圆心角 θ=360°·r/l=180°，别写 360° 或把 2πr 直接当半径；正方体**别只画 5 个面**、面与面必须共边；所有长度先算成数字，坐标不写表达式 |

## TODO 交接更新（2026-11-22 第十七轮）
1. [本轮已完成] 表面展开图 few-shot——例40 + 用例 93/94（圆柱/圆锥/正方体展开的 2D 数值化画法）。
2. [待办] 自检状态条做成 AI 面板固定 DOM 徽标（需改 js/board.js，非本任务职责范围）。
3. [待办] 收敛判定引入「残差改善量」；收敛后把 probeVerify 结果回画成最终 ✔ 读数（需改 js/board.js）。
4. [待办] 正棱锥/正棱台轴截面 few-shot（TODO⑤ 剩余项）。
5. [待办] center 四心 / 旋转体截面 / 展开图顶点在真实 JSXGraph 上的落点与渲染目视确认。

## 已知限制（第十七轮追加）
- 表面展开图（例40，用例 93/94）：纯提示词增量，`verify kind:distance expect` 复用既有 `judgeMeasure`，无需改执行器。
  侧面宽/母线/圆心角均由 AI 按 r/h 先算出数字再写进 point/circle；沙箱无头环境不做真实 JSXGraph 渲染，
  展开图的观感（扇形弧采样点密度、多面拼接对齐）仍需带浏览器目视确认。
- 扇形圆心角 θ 没有对应 measure/verify kind（与 vertex/center 一样是推导量）：AI 把 θ 写进 message 说明，
  用 verify distance 核扇形半径=母线即可；不要试图新增 measure kind 去量角度。


## 第十八轮增量：正棱锥/正棱台轴截面 few-shot（2026-11-22）
> 接第十七轮 TODO⑤ 剩余项：在 `ai/board-prompt.js` 追加例41，区分「旋转体轴截面底边=直径 2r、腰=母线」与
> 「正棱锥/棱台轴截面底边=底面边长或对角线、腰=斜高或侧棱」，并用 verify distance 回读等腰与上下底。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 95 | 画底面边长 a=2、高 h=3 的正四棱锥过轴且过一对对边中点的截面，验证底边与两腰 | `point` A(−1,0) B(1,0) V(0,3) → `polygon` secPyr[A,B,V] → `verify` distance [A,B] expect:2（=a）/ [A,V] expect:3.162（斜高 √10）/ [B,V] expect:3.162（等腰） | ✅ | **底边是底面边长 a=2，不是半径 1、也不是对角线 2.828**；**腰是斜高 √(h²+(a/2)²)=3.162，不是高 h=3、也不是侧棱**；过对角顶点的变式底边=a√2≈2.828、腰=侧棱≈3.317；见 `ai/board-prompt.js` 例41 |
| 96 | 画下底 a=2、上底 b=1、高 h=2 的正四棱台过对边中点的轴截面，验证等腰梯形 | `point` D(−3,0) C(−1,0) C1(−1.5,2) D1(−2.5,2) → `polygon` secFru[D,C,C1,D1] → `verify` distance [D,C] expect:2（下底）/ [D1,C1] expect:1（上底）/ [D,D1] expect:2.062（腰 √4.25）/ [C,C1] expect:2.062（等腰） | ✅ | **腰 = √((a−b)²/4+h²)=√4.25≈2.062，不是高 h=2**；上底 b=1 别与下底 a=2 写反；两截面错开 x 区间避免重叠；坐标先算成数字，根号只进 verify |

## TODO 交接更新（2026-11-22 第十八轮）
1. [本轮已完成] 正棱锥/正棱台轴截面 few-shot——例41 + 用例 95/96（过对边中点 vs 过对角顶点、斜高 vs 侧棱、棱台腰公式）。
2. [待办] 自检状态条做成 AI 面板固定 DOM 徽标（需改 js/board.js，非本任务职责范围）。
3. [待办] 收敛判定引入「残差改善量」；收敛后把 probeVerify 结果回画成最终 ✔ 读数（需改 js/board.js）。
4. [待办] center 四心 / 旋转体截面 / 展开图 / 棱锥棱台轴截面的顶点在真实 JSXGraph 上落点与渲染目视确认。

## 已知限制（第十八轮追加）
- 轴截面（例41，用例 95/96）：纯提示词增量，复用既有 `verify kind:distance`，不改 `js/executor.js`。
  正三棱锥变式（腰=√(h²+(a√3/6)²)）与过对角顶点变式只给了算好的近似值指引，AI 需自行完成数值换算；
  沙箱无头环境不做真实 JSXGraph 渲染，截面重叠规避与标注观感仍需带浏览器目视确认。
- 与例39 的分工：例39 只覆盖旋转体（底边恒为直径、腰为母线）；例41 覆盖多面体（底边随切法变化、腰为斜高/侧棱）。
  两者互补，遇到「棱台/棱锥轴截面」不得套用例39 的 2r 公式。

## 第十九轮增量：自检徽标 / 残差收敛 / 读数回画（2026-11-22）

> 落实连续多轮 TODO 交接项②③（标注"需改 js/board.js，非定时任务职责范围"），由对话侧完成。
> 只改前端：`board.html` 加固定徽标 DOM、`css/board-ui.css` 加样式、`js/board.js` 改自检闭环；
> **不改 `js/executor.js` / `ai/board-prompt.js`**（18 轮任务的核心文件，避免冲突）。

| 完成项 | 说明 |
|---|---|
| 自检状态固定徽标 | `board.html` 新增 `#aiSelfcheck`，常驻 AI 面板顶部不随日志滚动；`setSelfcheck(state,note,list)` 三态：running 蓝 / ok 绿 / warn 橙，显示「自检 N 项 ✔x ✘y + 轮次/残差/收敛」。每次生成开始重置隐藏 |
| 残差改善量收敛判定 | `board.js` 新增 `totalResidual()`：pass 项记 0、fail 项取 \|value−expected\|（关系断言取 \|value\|）；每轮算 `gain=prev−next`，gain≥1e-3 视为实质改善并清零 stall，只有残差与失败项都无改善才累计 stall（≥2 收手）。解决"失败项数不变但已逼近预期"被误判为停滞 |
| 收敛后回画最终读数 | `paintFinalReadouts()` 用 `executor.execute(origVerifies)` 在最新画板状态重跑 verify，把 ✔/✘ 读数回画到画板（不进文档、重放不复现） |
| AI 空命令不误报收敛 | AI 返回空 commands 时先 `reprobe()` 以机器复判为准：仍 fail 则徽标报 warn「AI 已停止·自检仍未全过」，不再误报 ok |
| 目视确认 | 真实浏览器跑例39/40/41 + 四心：圆锥轴截面底边=4 母线√13、圆柱展开周长 2πr、棱台轴截面下底=2、直角三角形四心（垂心@直角顶点、外心@斜边中点）全部渲染正确、读数 pass、控制台零错误 |

## TODO 交接更新（2026-11-22 第十九轮）
1. [本轮已完成] 自检状态条固定 DOM 徽标（running/ok/warn 三态）。
2. [本轮已完成] 收敛判定引入残差改善量（gain≥EPS 清零 stall）。
3. [本轮已完成] 收敛后把 probeVerify 结果回画成最终 ✔ 读数。
4. [本轮已完成] 例39/40/41 + 四心在真实 JSXGraph 的落点与渲染目视确认。
5. [仍待办·纯提示词范畴] 更多易错图形 few-shot（由定时任务 2D 主干增量继续推进，非本轮范围）。


## 第十九轮增量：二次函数符号求根 inspect kind:roots（2026-11-23）
> 对标大角几何「符号计算」强项：此前 `vertex`（配方）与 `center`（四心）已落地，本轮补上「解方程 / 求函数零点」。
> 给 `js/executor.js` 增加模块级纯函数 `quadraticRoots(a,b,c)` 与 `rootsReading`，`ai/board-prompt.js` 登记
> `inspect kind:roots` 并追加例42。全部为既有文件纯追加，3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 97 | 画 f(x)=x²−4x+3 与 x 轴的交点并验证 | 第1轮 `function` f1:"x^2-4*x+3" from:-1 to:5 → `inspect` kind:roots id:f1 → 收到【查询读数】Δ=4; x1=1; x2=3 → 第2轮 `point` A(1,0) B(3,0) → `verify` evaluate expr:"x^2-4*x+3" x:1 expect:0 / x:3 expect:0 | ✅ | **求根公式符号抄错**（-b/2a 漏负号）；两阶段回读，第1轮不要写依赖根坐标的 point；x1/x2 抄成数字坐标；见 `ai/board-prompt.js` 例42 |
| 98 | 重根与无实根两种退化情形 | `inspect` kind:roots expr:"x^2-4*x+4" → Δ=0; 重根 x=2; 切点(2,0) → 只画 `point`(2,0)；`inspect` kind:roots expr:"x^2+1" → Δ<0 无实根 → 只画函数曲线、message 说明无交点，commands 不含交点 point | ✅ | **Δ=0 画两个重合点**；**Δ<0 编造交点**或用复数根当坐标；非二次式回 "=?非二次多项式" 时改用 evaluate 逐点取值 |

## TODO 交接更新（2026-11-23 第十九轮）
1. [本轮已完成] 二次函数符号求根——例42 + 用例 97/98 + `quadraticRoots` 纯函数 + 无头单测。
2. [待办] 更一般的多项式求根（三次/四次）或任意函数数值求根（二分/牛顿），复用 derive 框架。
3. [待办] 两函数交点的符号查询（如 `kind:intersections` 直接回读 f1 与 f2 的交点数值）。
4. [待办] 继续补易错图形 few-shot；所有符号计算读数在真实 JSXGraph 上落点目视确认。

## 已知限制（第十九轮追加）
- 例42（用例 97/98）：`quadraticCoeffs` 仍靠 f(-1)/f(0)/f(1)/f(2) 采样反推 a,b,c（与 vertex 同范式），
  只支持二次多项式；非二次 / 含未知变量回 "=?非二次多项式"，不静默猜根。
- Δ 的「≈0」用相对容差 1e-9 判定，避免浮点误差把重根判成两个相近实根；无实根时 AI 应如实告知用户，
  不输出交点命令。沙箱无头环境不做真实 JSXGraph 渲染。

## 第二十轮增量：任意函数数值求根 inspect kind:zeros（2026-11-23）
> 对标大角几何「符号+数值计算」强项：roots/vertex 只吃二次多项式，三次以上 / 三角 / 指数没有解析求根公式，
> 此前 AI 只能心算猜零点。本轮给 `js/executor.js` 加模块级纯函数 `numericRoots(sample, opts)`（区间等距扫描 +
> 变号二分 + 端点吸附 + 去重），`zerosReading` 用 `evalExprAt` 采样后交它求根，`ai/board-prompt.js` 登记
> `kind:zeros` 并追加例43。全部为既有文件纯追加，3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 99 | 画 f(x)=x³−x 与 x 轴的三个交点并验证 | 第1轮 `function` f1:"x^3-x" from:-3 to:3 → `inspect` kind:zeros id:f1 from:-3 to:3 → 收【查询读数】3个零点 x1=-1;x2=0;x3=1 → 第2轮 `point` A(-1,0) B(0,0) C(1,0) → `verify` evaluate f(-1)=0/f(0)=0/f(1)=0 tol:0.01 | ✅ | **三次函数套二次求根公式**（roots 会回"=?非二次多项式"，应改用 zeros）；**漏根**（x³−x 有 3 个根）；verify tol 写过严（应用 0.01 不是 1e-6）；两阶段回读，第1轮不要写依赖根坐标的 point |
| 100 | sin(x) 在区间内的零点 / 无实根退化 | `inspect` kind:zeros expr:"sin(x)" from:-7 to:7 → 约 -6.283/-3.142/0/3.142/6.283（kπ）；变式 f(x)=x²+1 → zeros 回「内无数值零点」，只画函数曲线、message 写无交点，commands 不含交点 point | ✅ | **把近似根写进 point 当精确值**（须用读数四舍五入后的数字）；**无零点还编造交点**；**相切重根数错**（可能只吸附 1 个，奇穿根更可靠）；**区间给太窄漏掉视野内交点** |

## TODO 交接更新（2026-11-23 第二十轮）
1. [本轮已完成] 任意函数数值求根——例43 + 用例 99/100 + `numericRoots` 纯函数 + 无头单测。
2. [待办] 两函数交点的符号查询（如 `kind:intersections` 直接回读 f1 与 f2 的交点数值）。
3. [待办] 相切重根的精确捕捉（现靠端点吸附近似，可补局部极值 Golden-section 细分）。
4. [待办] 继续补易错图形 few-shot；所有符号/数值计算读数在真实 JSXGraph 上落点目视确认。

## 已知限制（第二十轮追加）
- 例43（用例 99/100）：`zeros` 是数值二分，返回近似根（读数四舍五入到 3 位），verify 需 tol:0.01~0.05；
  相切重根（f 不变号）只靠采样点吸附，可能只回 1 个、不保证精确重根；奇偶穿越根更可靠。
- 求根区间 from/to 默认 -10~10，AI 须给足区间才查得到全视野交点；`sample(x)` 返回 NaN/±Inf 视为空洞跳过该段
  （与绘图 NaN 断点一致）。沙箱无头环境只测 `numericRoots` 纯函数规格，不做真实 JSXGraph 渲染。

## 第二十一轮增量：两函数交点数值查询 inspect kind:intersections（2026-11-23）
> 对标大角几何「符号+数值计算」强项：此前 zeros 只能求单个函数与 x 轴的交点，求 f 与 g 两曲线交点
> 仍要 AI 心算联立方程（移项/求根公式/y 回代步步易错）。本轮给 `js/executor.js` 加模块级纯函数
> `numericIntersections(sampleA,sampleB,opts)`（复用 numericRoots 扫描+二分求 h=f−g 零点，回代取公共 y），
> `intersectionsReading` 用 `of:[f1,g1]` 读两条已画函数 `__aiExpr`（MCP 式读状态）或 `exprs:["f","g"]` 直给，
> `ai/board-prompt.js` 登记 `kind:intersections` 并追加例44。全部为既有文件纯追加，3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 101 | 画 y=x² 与 y=2x+1，标出两交点并验证 | 第1轮 `function` f1:"x^2" from:-4 to:4 + `function` g1:"2*x+1" from:-4 to:4 → `inspect` kind:intersections of:[f1,g1] from:-4 to:4 → 收【查询读数】2个交点 P1=(-0.414,0.172) P2=(2.414,5.828) → 第2轮 `point` P1(-0.414,0.172) P2(2.414,5.828) → `verify` evaluate expr:"x^2-(2*x+1)" x:-0.414 / x:2.414 expect:0 tol:0.05 | ✅ | **心算联立抄错公式**；**只画一个交点**（两条 point、不同 id）；**y 自己回代算错**（用读数公共值）；两阶段回读第1轮不写交点 point |
| 102 | 用表达式直查交点 / 无交点 / 相切退化 | `inspect` kind:intersections exprs:["sin(x)","x/2"] from:-6 to:6 → 3个交点约 -1.895/0/1.895；变式 exprs:["x^2+1","-2"] → 回「无数值交点」，只留曲线、message 说明不相交、不写 point；变式 exprs:["x^2","2*x-1"] → 相切于(1,1)可能只回1个点，画1个别硬凑2个 | ✅ | **表达式写法当已画 id**（没画函数用 exprs，已画用 of）；**无交点还编造 point**；**相切硬凑两个交点**；from/to 给太窄漏掉视野内交点 |

## TODO 交接更新（2026-11-23 第二十一轮）
1. [本轮已完成] 两函数交点数值查询——例44 + 用例 101/102 + `numericIntersections` 纯函数 + 30 项无头单测。
2. [待办] 相切交点的精确捕捉（h 不变号，现靠采样点吸附，可补局部极值 Golden-section 细分）。
3. [待办] intersections / zeros / roots 符号计算读数在真实 JSXGraph 上落点目视确认。
4. [待办] 继续补易错图形 few-shot；另两个前端项（自检徽标 DOM / 收敛读数回画）需改 js/board.js，非本任务职责。

## 已知限制（第二十一轮追加）
- 例44（用例 101/102）：`intersections` 是数值二分，返回近似交点（读数四舍五入到 3 位），verify 需 tol:0.01~0.05，
  别写 1e-6；y 取 (fa+gb)/2 抹平二分残差，读数里 fa/gb 并列便于核对。
- 相切交点（h=f−g 不变号、只擦一下）只靠采样点吸附，可能只回 1 个、不保证精确重根；奇偶穿越交点更可靠。
- 两条采样在某 x 非有限（1/x 在 x=0、sqrt 负半轴）视为空洞跳过该段，与绘图 NaN 断点一致；
  `of:[f1,g1]` 引用的函数须先画好（读 `__aiExpr`），未画用 `exprs`。沙箱无头环境只测纯函数规格，不做真实渲染。

## 第二十二轮增量：相切重根 / 相切交点精确捕捉（2026-11-23）
> 对标大角几何「符号计算」强项：此前 `zeros` / `intersections` 遇到相切时 h(x) 不变号、二分法无效，
> 只能靠采样点恰好落在切点上才吸附得到，切点未落网格就漏报「无交点」。本轮给 `js/executor.js` 的
> `numericRoots` 增加 Golden-section 局部极小精修（两端同号 + 中间 |f| 严格局部极小才触发，精炼后
> |f(x*)|<=tol 才记为切点），`numericIntersections` 复用之；`ai/board-prompt.js` 追加「相切精确捕捉」小节
> 与例45。全部为既有文件纯追加，3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 103 | 画 y=x² 与 y=2x−1，标出唯一公共点并验证（相切） | 第1轮 `function` f1:"x^2" from:-3 to:4 + `function` g1:"2*x-1" from:-3 to:4 → `inspect` kind:intersections of:[f1,g1] → 收【查询读数】1个交点 P1=(1,1)（相切） → 第2轮 `point` T(1,1) → `verify` evaluate expr:"x^2-(2*x-1)" x:1 expect:0 tol:0.05 → message 说明"只有一个公共点" | ✅ | **硬凑两条 point**（相切只有一个交点）；**把相切误判成无交点**；y 用读数公共值；tol 别写 1e-6；见 `ai/board-prompt.js` 例45 |
| 104 | 切点未落在采样网格 / 函数与 x 轴相切 | `inspect` kind:intersections of:[f1,g1]（如 y=x² 与 y=2.0274x−1.0276，切点≈(1.014,1.028)）→ 底层 Golden-section 回读切点，照抄数字写 1 条 point；变式 `inspect` kind:zeros expr:"(x-2)^2" → 1 个零点 x=2 → 只画 point(2,0) | ✅ | **切点不在网格就漏报**；**普通极小 x²+1 误判为零点**（底层已防护，AI 见"无数值零点"应如实告知）；**相切画两个重合点** |
| 105 | 画 y=2sin(2x+π/3)，标五个关键点并验证振幅 | `function` f1 expr:"2*sin(2*x+1.047198)" from:-1 to:3.5 → `point` P1(-0.524,0)/P2(0.262,2)/P3(1.047,0)/P4(1.833,-2)/P5(2.618,0) → `verify` evaluate expr:"2*sin(2*x+1.047198)" x:0.262 expect:2 tol:0.05 + x:1.833 expect:-2 tol:0.05 → message 说明振幅 2、周期 π≈3.141593、左移 π/6 | ✅ | **φ 平移方向反**（写成右移 π/3）；**把 ω=2 当周期**（周期是 π）；**五点 x 忘除以 ω**；π/3 写表达式字符串；用五个 point 替代整条曲线；verify expect 写 ±1；见 `ai/board-prompt.js` 例46 |
| 106 | 让 y=2sin(2x+φ) 的相位动起来（滑动条联动） | 先 `slider` t min:0 max:6.283 value:1.047198 step:0.01 → `function` f1 expr:"2*sin(2*x+t)" from:-1 to:3.5 → `animate` id:t → `verify` evaluate expr:"2*sin(2*x+t)" x:0.262 expect:2 tol:0.05（在初值 t=1.047198 下成立） | ✅ | **把 π/3 写进 expr**（必须用数值 1.047198）；滑动条定义在 function 之后（要先建后引用）；用多张静态图替代参数化动画；`animate` 遗漏导致不会自动播放 |
| 107 | 点 P(1,3) 到直线 AB（A(0,0)、B(4,0)）的垂距，画垂线段并自检 | `point` A(0,0)/B(4,0)/P(1,3) → `line` l1 through:[A,B] → `perpendicular` m of:l1 through:P → `intersect` H of:[l1,m] → `segment` PH → `measure` distance of:[P,H] → `verify` perpendicular of:[P,H,A,B] expect:0 tol:0.5 + `verify` online of:[H,l1] expect:0 tol:0.05 | ✅ | **把 distance of:[P,A] 当垂距**（只是到线上某点）；**心算垂足直接写 point H(1,0)**；漏建 line 就引用 perpendicular/intersect；perpendicular 的 of/through 写反；见 `ai/board-prompt.js` 例47 |
| 108 | 求两平行线 y=0 与 y=2 的距离（公垂线段） | `point` A(0,0)/B(4,0)/C(0,2)/D(4,2) → `line` l1/l2 → `verify` parallel of:[A,B,C,D] expect:0 tol:0.5 → `perpendicular` m of:l1 through:C → `intersect` H of:[l1,m] → `segment` C-H → `measure` distance of:[C,H] → `verify` perpendicular of:[C,H,A,B] expect:0 tol:0.5 | ✅ | **不先 verify parallel 就把相交线硬求距离**；用 distance of:[A,C]（斜线非公垂线）；垂足用 point 硬写；漏画公垂线段；见 `ai/board-prompt.js` 例47 变式 |

## TODO 交接更新（2026-11-23 第二十二轮）
1. [本轮已完成] 相切重根/相切交点精确捕捉——例45 + 用例 103/104 + `numericRoots` Golden-section 精修 + zeros/intersections 两个 E2 节无头单测（11/11 脚本全通过）。
2. [待办] intersections / zeros / roots / 相切读数在真实 JSXGraph 上落点目视确认。
3. [待办] 继续补易错图形 few-shot；自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第二十二轮追加）
- 例45（用例 103/104）：Golden-section 只在「两端同号 + 中间 |f| 严格局部极小」时触发，避免 x²+1 这类普通极小误判；
  切点读数仍四舍五入到 3 位，verify 用 tol:0.01~0.05，不是精确解析切点。
- 精修收敛判据 |f(x*)|<=tol（默认 1e-7），对「极浅相切」（最小 |f| 本就大于 tol 的两曲线）不认定为切点，
  会如实回「无数值交点」——AI 不应编造 point。沙箱无头环境只测纯函数规格，不做真实渲染。

## 第二十三轮增量：正弦型函数五点法 few-shot（2026-11-24）
> 继续对标大角几何「易错图形范式」：`y=A·sin(ωx+φ)` 是高中最易画错的函数图像，AI 常把 φ 的平移方向搞反、
> 把 ω 当周期、五点法 x 忘除以 ω、把 π 写成表达式字符串。本轮仅在 `ai/board-prompt.js` 例45 后纯追加例46，
> 给出「一条 function + 五个标定 point + verify 核 ±A」范式；docs 追加用例 105/106。
> 纯提示词增量：`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 105 | 画 y=2sin(2x+π/3)，标五个关键点并验证振幅 | 见上方用例表 105：function f1 expr:"2*sin(2*x+1.047198)" → 五点 P1~P5 → 两条 verify evaluate expect:±2 tol:0.05 | ✅ | 见上方用例表 105；本表为轮次索引，不重复展开 |
| 106 | 让 y=2sin(2x+φ) 的相位动起来 | 见上方用例表 106：slider t → function expr:"2*sin(2*x+t)" → animate id:t → verify evaluate | ✅ | 见上方用例表 106；本表为轮次索引，不重复展开 |

## TODO 交接更新（2026-11-24 第二十三轮）
1. [本轮已完成] 例46 正弦型函数五点法 few-shot + docs 用例 105/106（纯提示词、纯追加、0 删除行）。
2. [待办] intersections / zeros / roots / 相切 / 三角函数读数在真实 JSXGraph 上落点目视确认。
3. [待办] 继续补易错图形 few-shot（下一候选：点到直线距离 / 两平行线间距离、圆与圆交点公共弦）。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第二十三轮追加）
- 例46（用例 105/106）：φ、周期与五点坐标均四舍五入到 3 位小数，verify 用 tol:0.05，不是精确解析值；
  命令里的 π 相关数值必须写成小数（如 1.047198），不要写 "pi/3" 或 "π/3" 让执行器解析。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第二十四轮增量：点到直线距离 / 两平行线间距离 few-shot（2026-11-24）
> 继续对标大角几何「易错构造范式」：点到直线距离、两平行线间距离是高中几何最易画错的构造之一——AI 常把
> 「点到线上某点的距离」误当垂距、心算垂足坐标、把相交线硬当平行线求距离、漏建 line 就引用 perpendicular。
> 本轮仅在 `ai/board-prompt.js` 例46 后纯追加例47，给出「point+line → perpendicular+intersect 求垂足 → segment
> → measure distance → verify perpendicular/parallel/online」范式；docs 主表追加用例 107/108。
> 全部复用现有 op（point/line/perpendicular/intersect/segment/measure/verify），`js/executor.js` 执行分支零改动、
> 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 107 | 点 P(1,3) 到直线 AB 的垂距，画垂线段并自检 | 见上方用例表 107：line → perpendicular → intersect 垂足 H → segment → measure distance + verify perpendicular/online | ✅ | 见上方用例表 107；本表为轮次索引，不重复展开 |
| 108 | 求两平行线 y=0 与 y=2 的距离 | 见上方用例表 108：先 verify parallel → perpendicular → intersect → measure distance | ✅ | 见上方用例表 108；本表为轮次索引，不重复展开 |

## TODO 交接更新（2026-11-24 第二十四轮）
1. [本轮已完成] 例47 点到直线距离 / 两平行线间距离 few-shot + docs 用例 107/108（纯提示词、纯追加、0 删除行）。
2. [待办] intersections / zeros / roots / 相切 / 三角函数 / 垂距读数在真实 JSXGraph 上落点目视确认。
3. [待办] 继续补易错图形 few-shot（下一候选：圆与圆交点公共弦、三角形角平分线与内切圆半径）。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第二十四轮追加）
- 例47（用例 107/108）：垂距读数是执行器沿垂线回读的数值，AI 不应自行心算垂足坐标；命令里点/线 id 必须先在前面建好。
- 两平行线距离用例必须先 `verify kind:parallel` 确认平行再量距；相交线不存在「线间距离」，AI 应如实说明而非硬画公垂线。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第二十五轮增量：两圆相交的公共弦 few-shot（2026-11-24）
> 承接第二十四轮 TODO②「继续补易错图形 few-shot」的下一候选。两圆公共弦是高频易错题：AI 常把连心线当
> 公共弦、只求一个交点就连线、硬猜交点坐标、漏用不同 select、不验证弦⊥连心线。本轮仅在
> `ai/board-prompt.js` 例47 后纯追加例48，复用既有 op（point/circle/intersect/segment/line/measure/verify），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 109 | 两圆 O1(0,0) r=3 与 O2(2,0) r=2.5 相交，画公共弦并验证 | `point` O1/O2 → `circle` c1/c2 → `intersect` P select:top → `intersect` Q select:bottom → `segment` PQ → `line` lO through:[O1,O2] → `measure` distance of:[P,Q] → `verify` oncircle P/Q×c1/c2 + perpendicular of:[P,Q,O1,O2] → message 说明弦长≈4.961 且 PQ⊥O1O2 | ✅ | 连心线冒充公共弦；只写一条 intersect；硬猜交点；漏不同 select；不核弦⊥连心线；见 `ai/board-prompt.js` 例48 |
| 110 | 连心线竖直的两圆求公共弦 / 相切相离退化处理 | 两交点 y 几乎相等时两条 `intersect` 改用 `select:left` / `select:right`（或 `index:0`/`index:1`）→ 其余同 109；相切只回 1 个交点 → 如实说明无公共弦；相离 intersect 报错 → 不画弦 | ✅ | top/bottom 在竖直连心线下取到同一个点；相切硬凑两点；相离硬画弦 |

## TODO 交接更新（2026-11-24 第二十五轮）
1. [本轮已完成] 例48 两圆公共弦 few-shot + docs 用例 109/110（纯提示词、纯追加、0 删除行）。
2. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦读数在真实 JSXGraph 上落点目视确认。
3. [待办] 继续补易错图形 few-shot（下一候选：三角形角平分线与内切圆半径、圆内接正方形/正多边形）。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第二十五轮追加）
- 例48（用例 109/110）：交点由 intersect 数值求出，公共弦长读数四舍五入到 3 位，verify 用 tol:0.05/0.5，不是解析精确值。
- `select` 取点依赖方位：连心线近似水平用 top/bottom、近似竖直用 left/right；拿不准直接用 index:0/1。相切只有一个交点，不存在公共弦。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第二十六轮增量：一般三角形的内切圆与切点 few-shot（2026-11-24）
> 承接第二十五轮 TODO②「继续补易错图形 few-shot」的下一候选。例38 只覆盖直角三角形四心特例
> （内心=(r,r)），面对一般三角形时 AI 常心算角平分线交点、把切点当边中点、把内切圆半径 r 误当内心到顶点
> 距离。本轮仅在 `ai/board-prompt.js` 例48 后纯追加例49，复用既有 op
> （point/polygon/line/perpendicular/intersect/segment/circle/measure/verify/inspect），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 111 | 三角形 A(0,0) B(8,0) C(2,6)，画内切圆并标出 AB 边切点 D，验证 | 第1轮：`point` A/B/C → `polygon` tri → `inspect` kind:center of:[A,B,C]（只读，不写依赖 I/r 的命令）；回【查询读数】内心I(2.92,2.104) r=2.104 → 第2轮：`point` I(2.920,2.104) → `circle` inc center:I radius:2.104 → `line` lAB through:[A,B] → `perpendicular` m of:lAB through:I → `intersect` D of:[lAB,m] → `segment` ID → `verify` oncircle [D,inc] + perpendicular [I,D,A,B] + online [D,lAB] → message 说明 D≈(2.920,0) 不是中点 (4,0) | ✅ | 心算角平分线交点；切点当边中点；r 当内心到顶点距离；第1轮就写依赖 I/r 的命令；第2轮重复发 inspect |
| 112 | 一般三角形内切圆变式：改切 BC 边 / 三点未画直接查 / 三点共线退化 | 切 BC：`line` lBC through:[B,C] 替换 lAB，其余 111 命令照抄（每条边需独立的 perpendicular+intersect+segment）；未画点：`inspect` kind:center points:[[0,0],[8,0],[2,6]] 读数相同；共线退化：读数提示外心/垂心「无意义」→ 不画内切圆、message 如实说明 | ✅ | 三条边共用同一垂足；共线硬画内切圆；把直角三角形内心=(r,r) 当一般通法 |

## TODO 交接更新（2026-11-24 第二十六轮）
1. [本轮已完成] 例49 一般三角形内切圆与切点 few-shot + docs 用例 111/112（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点读数在真实 JSXGraph 上落点目视确认。
3. [待办] 继续补易错图形 few-shot（下一候选：圆内接正方形/正多边形、相似三角形与平行线分线段成比例）。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第二十六轮追加）
- 例49（用例 111/112）：内心 I 与 r 是 inspect center 的数值回读，保留三位小数；切点 D 由垂足数值求出，
  verify 用 tol:0.05/0.5，不是解析精确值。
- `inspect kind:center` 是 inspect 专用派生量，measure / verify 均不认该 kind；核构造结果须用 oncircle /
  perpendicular / online 关系断言，不要尝试 `verify kind:center`。
- 例38 的直角三角形内心=(r,r) 是特例，不能推广到一般三角形；一般三角形必须用 center 回读。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第二十七轮增量：圆内接正方形 / 正多边形 few-shot（2026-11-25）
> 承接第二十六轮 TODO②「继续补易错图形 few-shot」的下一候选。例26 只覆盖圆心在原点的内接正六边形，
> 遇到圆心不在原点的圆、指定顶点落在圆上某点时，AI 常手算 cos/sin 抄错顶点、把外接圆半径 R 当边长、
> 把 `circle`+`vertex` 混写以为能对齐指定顶点（执行器 circle 分支优先、vertex 会被静默忽略）、
> 把内接 inscribed 与外切 circumscribed 写反。本轮仅在 `ai/board-prompt.js` 例49 后纯追加例50，
> 复用既有 op（point/circle/regularPolygon/verify），`js/executor.js` 执行分支 /
> 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 113 | 圆心 O(1,2)、半径 3 的圆 c1 上内接正方形（一个顶点过圆最右端 P(4,2)）+ 内接正三角形（一个顶点朝正上方），验证 | 读快照 c1@O(1,2),r=3 → `point` P(4,2) → `regularPolygon` sq center:"O" vertex:"P" sides:4 vertexIds:[S0,S1,S2,S3] → `regularPolygon` tri circle:"c1" sides:3 rotate:90 vertexIds:[T0,T1,T2] → `verify` oncircle S0~S3 + T0 → `verify` distance S0,P=0 / S0,S2=6 / S0,S1=4.243 / T0,T1=5.196 | ✅ | 手算 cos/sin 抄错顶点；把 R=3 当正方形边长（正确是 R√2≈4.243，对角线才是 2R=6）；`circle`+`vertex` 混写导致首顶点不在 P；rotate 写 "π/2"；vertexIds 长度错 |
| 114 | 变式：快照只有圆没有圆心点 id / 半径由滑动条 r 驱动 / 改说"外切正方形" | 无圆心点：`regularPolygon` center:[1,2] vertex:[4,2] sides:4（数值数组，不新建点）；动态圆：两条都改 circle:"c1" + rotate:0/90（顶点随 r 实时重算，不用 center+vertex 的定值半径）；外切：mode:"circumscribed"，顶点到圆心=R/cos45°≈4.243，改核切点（边中点）在圆上而不是顶点 oncircle | ✅ | 动态圆用 center+vertex 导致半径冻结；外切仍留顶点 oncircle 断言必失败；把 mode 写反；给 circle 版又叠 vertex 造成静默忽略 |

## TODO 交接更新（2026-11-25 第二十七轮）
1. [本轮已完成] 例50 圆内接正方形 / 正多边形 few-shot + docs 用例 113/114（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点读数在真实 JSXGraph 上落点目视确认。
3. [待办] 继续补易错图形 few-shot（下一候选：相似三角形与平行线分线段成比例）。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第二十七轮追加）
- 例50（用例 113/114）：顶点由 `regularPolygonSpec` 数值生成，边长/角线断言保留三位小数，verify tol:0.05，非解析精确值。
- `circle` 与 `vertex` 同时给时执行器走 circle 分支，`vertex` 被忽略且不报错——指定首顶点请用 `center`+`vertex` 或显式 `rotate`。
- `center`+`vertex` 算出的半径是当时定值，不能跟随滑动条驱动的圆半径变化；动态场景统一用 `circle`+`rotate`。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第二十八轮增量：平行线分线段成比例定理 few-shot（2026-11-25）
> 承接第二十七轮 TODO②「继续补易错图形 few-shot」的下一候选。例22 只覆盖「过中点作平行线得相似三角形、核相似比
> AD/AB=1/2」，面对 D 不是中点（如 AD:DB=3:5）时 AI 常把【分线段比】AD:DB 误当【相似比】AD:AB、把 D 坐标抄成
> 中点或比例另一端、试图写协议里不存在的 verify kind:ratio。本轮仅在 `ai/board-prompt.js` 例50 后纯追加例51，
> 复用既有 op（point/polygon/line/parallel/intersect/verify），`js/executor.js` 执行分支 /
> 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 115 | △ABC A(0,0) B(8,0) C(2,6)，D 是 AB 上一点且 AD:DB=3:5（非中点），过 D 作 DE∥BC 交 AC 于 E，验证 AD/DB=AE/EC | `point` A/B/C → `polygon` tri → `point` D(3,0)（=8·3/8，不是中点4、也不是5）→ `line` lAB/lBC/lAC → `parallel` lDE of:lBC through:D → `intersect` E of:[lDE,lAC] select:first → `verify` parallel [D,E,B,C] + online [D,A,B]/[E,A,C] + distance AD=3/DB=5/AE≈2.372/EC≈3.953 → message 说明 AD/DB=AE/EC=3/5 | ✅ | 把分线段比当相似比去核 AE/AC；D 取中点(4,0)或(5,0)；把占比3/8当 D 的 x 坐标；E 心算写 point；写不存在的 verify kind:ratio；漏建 lBC 就引用 |
| 116 | 变式：AD:DB=1:2 反求 D 坐标 / 已知 AE:EC=1:3 反推分点 | 1:2 → D=8·1/3≈2.667 → D(2.667,0)，AE:EC=1:2（verify expect 相应改为 AE≈2.108/EC≈4.216，别再沿用3/8）；已知 AE:EC=1:3 → AD/AB=1/4 → D(2,0)，其余命令照抄 | ✅ | 沿用上一例的 3:5 比例；反推时把 AE/(AE+EC) 写成 AE/EC；心算 E 点坐标 |

## TODO 交接更新（2026-11-25 第二十八轮）
1. [本轮已完成] 例51 平行线分线段成比例定理 few-shot + docs 用例 115/116（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比读数在真实 JSXGraph 上落点目视确认。
3. [待办] 继续补易错图形 few-shot（下一候选：角平分线定理分对边成比例、梯形中位线）。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第二十八轮追加）
- 例51（用例 115/116）：交点 E 由 intersect 数值求出，AE/EC 读数保留三位小数，verify tol:0.05/0.5，非解析精确值。
- 协议无 `verify kind:ratio`：比值核对靠分别 distance 读两段长度后在 message 里说明（或写成对两段长度各自的 expect 断言）。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第二十九轮增量：角平分线定理分对边成比例 few-shot（2026-11-25）
> 承接第二十八轮 TODO②「继续补易错图形 few-shot」的首项。例2 只覆盖「作一条角平分线」，未覆盖「平分线分对边成比例」：
> AI 常把角平分线当中线（D 取 AC 中点）、拿错比值分母（B 顶点却用 AC:BC）、心算 D 落点写成 point，
> 或试图写协议里不存在的 verify kind:ratio。本轮仅在 `ai/board-prompt.js` 例51 后纯追加例52，
> 复用既有 op（point/polygon/segment/glider/midpoint/line/intersect/verify），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 117 | △ABC A(0,0) B(0,3) C(4,0)，从 B 作 ∠ABC 平分线交 AC 于 D，验证 AD/DC=AB/BC | `point` A/B/C → `polygon` tri → `segment` sBA/sBC → `glider` P(0,1.5) on sBA、Q(1.2,2.1) on sBC（BP=BQ=1.5）→ `midpoint` M of:[P,Q] → `line` bis through:[B,M] → `line` lAC → `intersect` D of:[bis,lAC] select:first → `verify` angle [A,B,D]=26.565° / [D,B,C]=26.565° + distance AB=3/BC=5/AD=1.5/DC=2.5 → message 说明 AD/DC=AB/BC=3/5 | ✅ | D 取 AC 中点 (2,0)；比值误用 AC:BC=4:5；D 心算写 point；没有 segment 就 glider；verify angle 顶点没放中间；写 kind:ratio |
| 118 | 变式：同一三角形改从 A 作平分线交 BC 于 E / 换顶点必须重算比值 | 从 A 作：比值改 AB:AC=3:4（不是 AB:BC=3:5）；`glider` P(0,1) on sAB、Q(1,0) on sAC → `midpoint` → `line` AE → `intersect` E with lBC → `verify` angle [B,A,E]=45° / [E,A,C]=45° + distance BE≈2.143/EC≈2.857（BC·3/7、BC·4/7）；若改从 C 作则用 CA:CB=4:5 | ✅ | 沿用 B 顶点的 3:5；把 BE/BC 当成 BE/EC；把角平分线当高线或中线；E 直接写 point 坐标 |

## TODO 交接更新（2026-11-25 第二十九轮）
1. [本轮已完成] 例52 角平分线定理分对边成比例 few-shot + docs 用例 117/118（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角读数在真实 JSXGraph 上落点目视确认。
3. [待办] 继续补易错图形 few-shot（下一候选：梯形中位线、直角三角形斜边中线）。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第二十九轮追加）
- 例52（用例 117/118）：D/E 均由 intersect 数值求出，AD/DC、BE/EC 与等角读数保留三位小数，verify tol:0.05，非解析精确值。
- 协议无原生 `angleBisector` op，也无 `verify kind:ratio`：平分线靠等距 glider + midpoint + line 构造，比值靠四个 distance 读数在 message 中说明。
- 定理比值只取角顶点两邻边：B 顶点用 AB:BC，A 顶点用 AB:AC，C 顶点用 CA:CB；换顶点必须重算，不能沿用上一例的比值。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第三十轮增量：梯形中位线 few-shot（2026-11-25）
> 承接第二十九轮 TODO②「继续补易错图形 few-shot」的首项。例13 只覆盖三角形中位线（两边中点连线），
> 遇到梯形时 AI 常把中位线取成【两底中点】连线（那是高方向，不是中位线）、取成对角线中点连线，
> 或把 (上底+下底)/2 误写成 (下底−上底)/2。本轮仅在 `ai/board-prompt.js` 例52 后纯追加例53，
> 复用既有 op（point/polygon/segment/midpoint/verify），`js/executor.js` 执行分支 /
> 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 119 | 梯形 ABCD A(0,0) B(6,0) C(4,3) D(1,3)（AB∥CD），取两腰中点 M、N 连成中位线，验证 MN∥两底且 MN=(AB+CD)/2 | 读快照确认 A/B/C/D（已有则复用 id）→ `point` A/B/C/D（新画时）→ `polygon` trap → `segment` sAD(A,D)/sBC(B,C) → `midpoint` M of:[A,D]=(0.5,1.5)、N of:[B,C]=(5,1.5) → `segment` mid M,N → `verify` parallel [M,N,A,B]/[M,N,D,C] + distance AB=6/CD=3/MN=4.5 → message 说明 MN=(6+3)/2 | ✅ | 取两底中点 (3,0)/(2.5,3) 冒充中位线；取对角线 AC/BD 中点；MN 连到顶点；把 4.5 写成 (6−3)/2=1.5；verify parallel 残差断言漏写 expect:0 |
| 120 | 变式：倒梯形 A(2,0) B(4,0) C(6,3) D(0,3)（上底 CD=6 长于下底 AB=2）/ 快照已有梯形只补中位线 | 倒梯形：两腰仍取 AD/BC → M(1,1.5)、N(5,1.5)、MN=4=(2+6)/2 ∥ 两底；只补作：不重发 point/polygon，直接 `midpoint` M/N → `segment` mid → 同样 5 条 verify；滑动条驱动时只用 midpoint 引用、不硬写坐标 | ✅ | 上底更长就把腰错当 AB/CD；沿用上一例的 6/3/4.5；重发 point 造成重复顶点；把动态坐标写死 |

## TODO 交接更新（2026-11-25 第三十轮）
1. [本轮已完成] 例53 梯形中位线 few-shot + docs 用例 119/120（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线读数在真实 JSXGraph 上落点目视确认。
3. [待办] 继续补易错图形 few-shot（下一候选：直角三角形斜边中线、圆内接四边形对角互补）。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第三十轮追加）
- 例53（用例 119/120）：M/N 是 midpoint 派生点，读数保留三位小数，verify distance tol:0.05、parallel tol:0.5，非解析精确值。
- 协议无原生 `midline` op，也无 `verify kind:midline`：中位线靠两腰 midpoint + segment 构造，性质靠 parallel/distance 回读说明。
- 顶点被滑动条驱动时，中位线必须始终用 midpoint 引用两腰端点；不要照抄示例中的定值坐标点。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第三十一轮增量：直角三角形斜边中线 few-shot（2026-11-26）
> 承接第三十轮 TODO②「继续补易错图形 few-shot」的首项。例13 只覆盖一般三角形中位线（两边中点连线），
> 遇到直角三角形时 AI 常把【斜边中线】误作斜边上的高（垂足）、把中点取在直角边、把 AM=BC/2 写成 AM=BC 或 AB/2，
> 或心算 M 坐标写死 point。本轮仅在 `ai/board-prompt.js` 例53 后纯追加例54，
> 复用既有 op（point/polygon/segment/midpoint/circle/verify），`js/executor.js` 执行分支 /
> 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 121 | Rt△ABC A(0,0) B(6,0) C(0,8)（∠A=90°），取斜边 BC 中点 M 连 AM，验证 AM=BC/2 且 M 到三顶点等距 | 读快照确认 A/B/C → `point` A/B/C → `polygon` tri → `segment` sBC → `midpoint` M of:[B,C]=(3,4) → `segment` med A,M → `circle` circ center:M radius:5 → `verify` angle [B,A,C]=90 + distance BC=10/AM=5/BM=5/CM=5 + oncircle A/B/C → message 说明 AM=BC/2=5、MA=MB=MC=5、M 为外心 | ✅ | 把中线画成斜边高（垂足≈(3.84,2.88)）；中点取 AB(3,0)/AC(0,4)；AM=BC 或 AB/2；M 写死 point；换直角顶点仍沿用 BC |
| 122 | 变式：直角换到 B(0,6) 的 A(0,0) B(0,6) C(8,6) / 快照已有直角三角形只补中线 | 直角在 B ⇒ 斜边 AC=10、中点 M(4,3)、中线 BM=5；`midpoint` M of:[A,C] → `segment` B,M → verify angle [A,B,C]=90 + distance AC=10/BM=5/AM=5/CM=5；只补作时不重发 point/polygon，按快照确认直角顶点后直接 midpoint+segment+verify；滑动条驱动时不写死 (3,4)/半径 5 | ✅ | 沿用上例 BC 作斜边；把直角边 AB 中点当斜边中点；重发 point 造成重复顶点；expect 沿用 10/5 却不重算斜边 |

## TODO 交接更新（2026-11-26 第三十一轮）
1. [本轮已完成] 例54 直角三角形斜边中线 few-shot + docs 用例 121/122（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线读数在真实 JSXGraph 上落点目视确认。
3. [待办] 继续补易错图形 few-shot（下一候选：圆内接四边形对角互补、直角三角形斜边高与射影定理）。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第三十一轮追加）
- 例54（用例 121/122）：M 是 midpoint 派生点，AM/BC、外接圆半径读数保留三位小数，verify distance/angle/oncircle 用 tol:0.05/0.5，非解析精确值。
- 协议无原生 `median` op，也无 `verify kind:median/hypotenuse`：AM=BC/2 靠 distance 读数 + message 说明，外心身份靠三点 oncircle 回读。
- 斜边中线仅在等腰直角三角形时才与斜边高重合；一般直角三角形两者落点不同，切勿把垂足当作斜边中点。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第三十二轮增量：直角三角形斜边高与射影定理 few-shot（2026-11-26）
> 承接第三十一轮 TODO②「继续补易错图形 few-shot」的下一候选。例54 覆盖斜边中线（中点 (3,4)），本例覆盖斜边高（垂足 (3.84,2.88)），
> AI 常把二者混淆、心算垂足写死 point、把射影定理写成 AH=BH·CH / AH²=BH·BC、换直角顶点沿用旧斜边。
> 本轮仅在 `ai/board-prompt.js` 例54 后纯追加例55，复用既有 op（point/polygon/line/perpendicular/intersect/segment/style/verify），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 123 | Rt△ABC A(0,0) B(6,0) C(0,8)（∠A=90°），作斜边 BC 上的高 AH，验证 AH²=BH·CH、AB²=BH·BC、AC²=CH·BC | 读快照确认 A/B/C → `point` A/B/C → `polygon` tri → `line` lBC through:[B,C] → `perpendicular` h of:lBC through:A → `intersect` H of:[h,lBC]≈(3.84,2.88) → `segment` alt A→H → `style` h hidden → `verify` angle [B,A,C]=90 + perpendicular [A,H,B,C] + online [H,B,C] + distance BC=10/AH=4.8/BH=3.6/CH=6.4 → message 说明三式成立 | ✅ | 把中点 (3,4) 当垂足（例54 中线端点）；心算 H 坐标写死 point；射影式写成 AH=BH·CH / AH²=BH·BC / AB²=BH·CH；忘隐藏全长垂线 h；把高画成直角边 |
| 124 | 变式：直角换到 B(0,6) 的 A(0,0) B(0,6) C(8,6) / 快照已有直角三角形只补斜边高 | 直角在 B ⇒ 斜边 AC=10、高从 B 作：`line` lAC → `perpendicular` 过 B → `intersect` H；BH=4.8、AH=3.6、CH=6.4，射影式改 BH²=AH·CH / AB²=AH·AC / BC²=CH·AC；只补作时不重发 point/polygon；滑动条驱动时只引用 line/H，不写死 (3.84,2.88) | ✅ | 沿用上例 BC/垂足/expect；把高从 A 作；射影式沿用 AH²=BH·CH；重发 point 造成重复顶点；换直角顶点不重算射影比 |

## TODO 交接更新（2026-11-26 第三十二轮）
1. [本轮已完成] 例55 直角三角形斜边高与射影定理 few-shot + docs 用例 123/124（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高读数在真实 JSXGraph 上落点目视确认。
3. [待办] 继续补易错图形 few-shot（下一候选：圆内接四边形对角互补、直角三角形内切圆半径与面积关系）。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第三十二轮追加）
- 例55（用例 123/124）：H 是 perpendicular+intersect 派生点，AH/BH/CH 读数保留三位小数；verify distance/angle/perpendicular/online 用 tol:0.05/0.5，非解析精确值。
- 协议无原生 `altitude` op，也无 `verify kind:projection`：AH²=BH·CH 等平方关系靠 distance 读数 + message 说明，真实垂直/在线靠关系断言机器判定。
- 斜边高（垂足 (3.84,2.88)）与斜边中线（中点 (3,4)，例54）仅在等腰直角三角形重合；一般直角三角形两者落点不同，切勿互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第三十三轮增量：圆内接四边形对角互补 few-shot（2026-11-26）
> 承接第三十二轮 TODO②「继续补易错图形 few-shot」的下一候选。例54/55 覆盖直角三角形斜边中线/高，
> 本例覆盖圆内接四边形：AI 常把不共圆的四点硬套对角互补、把相邻角当对角、polygon 顶点顺序交叉自交、
> 或照搬矩形写死两角 90°。本轮仅在 `ai/board-prompt.js` 例55 后纯追加例56，
> 复用既有 op（point/circle/polygon/angle/verify），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 125 | 圆 O(0,0) 半径 5 上的四边形 ABCD：A(5,0) B(3,4) C(-4,3) D(0,-5)，验证圆内接四边形对角互补 | 读快照确认 O/A/B/C/D → `point` O → `circle` c1 center:O radius:5 → `point` A/B/C/D → `polygon` quad 按圆周顺序 [A,B,C,D] → `angle` angA [D,A,B] / angC [B,C,D] → `verify` oncircle 四点 + angle [D,A,B]=108.43/[B,C,D]=71.57/[A,B,C]=108.43/[C,D,A]=71.57 → message 说明两组对角和均≈180° | ✅ | 四点不共圆就套定理（先 oncircle）；把 ∠A+∠B 当对角和；polygon 顺序 A-B-D-C 自交；照搬矩形写死 90°/90°；verify angle 顶点没放中间 |
| 126 | 变式：快照已有圆与部分顶点 / 顶点被滑动条驱动时的对角互补自检 | 先按快照数值确认四点共圆（oncircle 全过）再 `polygon`+`angle`+`verify`；只补作时不重发 point/circle；新点用 `glider` 约束到 c1 上；动态点具体角变化但互补恒成立，expect 按快照重算或用 `expectRange` + `inspect kind:angle` 回读，不沿用 108.43/71.57；某点离圆则 message 说明不适用 | ✅ | 沿用旧角 expect；把随意坐标点当圆上点；重发 point 造成重复顶点；点离圆仍硬说互补；verify angle 漏顶点在中间 |

## TODO 交接更新（2026-11-26 第三十三轮）
1. [本轮已完成] 例56 圆内接四边形对角互补 few-shot + docs 用例 125/126（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角读数在真实 JSXGraph 上落点目视确认。
3. [待办] 继续补易错图形 few-shot（下一候选：直角三角形内切圆半径与面积关系、圆内接四边形托勒密定理）。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第三十三轮追加）
- 例56（用例 125/126）：四角读数保留两位小数（108.43°/71.57°），verify angle 用 tol:0.5，非解析精确值；oncircle 用 tol:0.05。
- 协议无原生 `cyclicQuadrilateral` op，也无 `verify kind:supplementary`：共圆靠 oncircle 四回读，"和=180°"靠 angle 读数 + message 说明。
- 圆内接四边形仅在四点共圆时对角互补；一般四边形/点被拖离圆时不适用，AI 不得硬套定理。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 第三十四轮增量：圆内接四边形托勒密定理 few-shot（2026-11-26）
> 承接第三十三轮 TODO②「继续补易错图形 few-shot」的下一候选。例56 覆盖同组四点的对角互补，
> 本例覆盖托勒密定理 AC·BD=AB·CD+BC·DA：AI 常把邻边相乘 AB·BC+CD·DA 当对边和、把对角线当边、
> 四点不共圆还硬写等号、polygon 顶点顺序交叉自交。本轮仅在 `ai/board-prompt.js` 例56 后纯追加例57，
> 复用既有 op（point/circle/polygon/segment/measure/verify），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 127 | 圆 O(0,0) 半径 5 上的四边形 ABCD：A(5,0) B(3,4) C(-4,3) D(0,-5)，验证托勒密 AC·BD=AB·CD+BC·AD | 读快照确认 O/A/B/C/D → `point` O → `circle` c1 radius:5 → `point` A/B/C/D → `polygon` quad 圆周顺序 [A,B,C,D] → `segment` dAC A-C / dBD B-D → `measure` distance 六段 → `verify` oncircle 四点 + distance AB=4.472/BC=7.071/CD=8.944/DA=7.071/AC=9.487/BD=9.487 → message 说明 AC·BD≈90=40+50 | ✅ | 对边配对写成 AB·BC+CD·DA；把边当对角线；四点不共圆仍写等号；polygon 顺序 A-B-D-C 自交；漏项；编造 verify kind:ptolemy |
| 128 | 变式：快照已有圆与四点只补对角线 / 顶点被滑动条驱动时乘积恒等自检 | 先按快照 oncircle 确认共圆再 segment+measure/verify；只补作时不重发 point/circle/polygon；新点用 glider 约束到 c1；动态点六段数值变但乘积恒等，expect 按快照重算或用 inspect kind:distance 回读，不沿用 9.487/90；点离圆则 oncircle pass:false，message 改述托勒密不等式未必取等 | ✅ | 沿用旧 expect；把任意四点当共圆；重发 point 造成重复顶点；离圆仍硬说等号；把对角线 AC/BD 当对边 |

## TODO 交接更新（2026-11-26 第三十四轮）
1. [本轮已完成] 例57 圆内接四边形托勒密定理 few-shot + docs 用例 127/128（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密乘积读数在真实 JSXGraph 上落点目视确认。
3. [待办] 继续补易错图形 few-shot（下一候选：直角三角形内切圆半径与面积关系 r=S/s、欧拉线）。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第三十四轮追加）
- 例57（用例 127/128）：六段距离读数保留三位小数（4.472/7.071/8.944/9.487），verify distance 用 tol:0.05；乘积 90 为 message 说明值，非 verify 断言。
- 协议无原生 `ptolemy` op，也无 `verify kind:ptolemy`：共圆靠 oncircle 四回读，"乘积相等"靠六段 distance 读数 + message 说明。
- 托勒密定理仅在四点共圆（或共线退化）时取等号；一般四点只有不等式 AC·BD≤AB·CD+BC·DA，AI 不得硬写等式。
- 本例与例56 用同一组四点：例56 验证角互补、例57 验证边乘积，两者不可互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 第三十五轮增量：直角三角形内切圆半径 r=S/s=(a+b−c)/2 few-shot（2026-11-27）
> 承接第三十四轮 TODO③「下一候选：直角三角形内切圆半径与面积关系 r=S/s、欧拉线」的前一项。
> 例38 覆盖四心坐标、例49 覆盖一般三角形内切圆与切点，本例专攻直角三角形特例的两式交叉验证
> （r=S/s 与 r=(a+b−c)/2），纠正「s 当周长」「斜边当直角边」「内心到顶点当 r」「外接圆 R 当 r」
> 四类高频错。本轮仅在 `ai/board-prompt.js` 例57 后纯追加例58，
> 复用既有 op（point/polygon/inspect center/circle/line/perpendicular/intersect/segment/verify），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 129 | 直角三角形 A(0,0) B(6,0) C(0,8) 画内切圆，验证 r=S/s=(6+8−10)/2=2 | 第一轮 point A/B/C → polygon tri → inspect kind:center of:[A,B,C] 只读回读 I(2,2) r=2 面积=24；第二轮 point I(2,2) → circle inc radius:2 → line lBC through:[B,C] → perpendicular m of:lBC through:I → intersect F of:[lBC,m] → segment IF → verify distance I-F=2 / oncircle F,inc / perpendicular IF⊥BC / distance B-C=10 → message 说明 S=24 s=12 r=2 | ✅ | s 写成周长 24 得 r=1；把斜边 10 当直角边算 r=4；r 写成 \|IA\|=2.828 或外接圆 R=5；切点写成 BC 中点 (3,4)；心算内心不 inspect |
| 130 | 变式：快照已有直角三角形只补内切圆 / 直角不在原点 / 顶点被滑动条驱动 | 不重发 point/polygon，先 inspect center 按快照回读 I/r 再落图元；expect 按快照重算不沿用 2/10；直角不在原点时内心≠(r,r) 必须回读；已知直角边 a,b 先算 √(a²+b²) 成数值再写 radius；动态点用回读 r 或 expectRange，不写死 2 | ✅ | 沿用旧 expect；把 (r,r) 当通法；radius 写表达式；非直角三角形硬套 (a+b−c)/2；重发 point 造成重复顶点 |

## TODO 交接更新（2026-11-27 第三十五轮）
1. [本轮已完成] 例58 直角三角形内切圆半径 few-shot + docs 用例 129/130（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] 下一候选：三角形欧拉线（外心 O、重心 G、垂心 H 共线且 OG:GH=1:2，易错：比例写反、等腰/等边退化硬套、心算垂心）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r 读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第三十五轮追加）
- 例58（用例 129/130）：协议无原生 `S/s` / `r` 符号 op，面积与 r 来自 `inspect kind:center` 回读；S/s 与 (a+b−c)/2 的两式相等是 message 说明 + `verify distance` 交叉回读，不是 verify 断言。
- r=(a+b−c)/2 只对直角三角形成立（c 为斜边）；一般三角形必须用 r=S/s 并 inspect 内心。
- 内心 (r,r) 是「直角顶点在原点 + 两直角边沿坐标轴」的特例，直角不在原点时必须 inspect 回读，不得套用。
- 本例复用例38 同组点 A(0,0) B(6,0) C(0,8)：例38 验证四心坐标，例58 验证内切圆半径两式，两者不可互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 第三十六轮增量：一般三角形欧拉线 OG:GH=1:2 few-shot（2026-11-27）
> 承接第三十五轮 TODO②「下一候选：三角形欧拉线」——例38 只在直角三角形特例顺带做了 collinear
> （外心=斜边中点、垂心=直角顶点），未覆盖「一般斜三角形三心不重合、G 在 O-H 之间、OG:GH=1:2」高频考点。
> AI 常心算垂心抄错、把比例写反（GH:GO=1:2）、把等腰/等边退化硬套、或编造 kind:ratio。
> 本轮仅在 `ai/board-prompt.js` 例58 后纯追加例59，头部 JSDoc 追加本轮记录 + TODO；
> 复用既有 op（point/polygon/inspect center/line/verify），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 131 | 一般三角形 A(0,0) B(9,0) C(3,6)，画欧拉线并验证 O、G、H 共线且 OG:GH=1:2 | 第一轮 point A/B/C → polygon tri → inspect kind:center of:[A,B,C] 只读回读 G(4,2)/O(4.5,1.5) R=4.743/H(3,3) 面积=27；第二轮 point O(4.5,1.5)/G(4,2)/H(3,3) → line euler through:[O,H] → verify collinear O,G,H=0 / distance O-G=0.707 / distance G-H=1.414 / distance O-H=2.121 → message 说明 GH=2·OG 故 OG:GH=1:2、G 靠近 O | ✅ | 心算垂心 H=A+B+C−2O 抄错；比例写反 GH:GO=1:2；编造 kind:ratio 做比值断言；G 落在线外；expect 沿用旧值 |
| 132 | 变式：快照已有三角形只补欧拉线 / 等腰三角形（非退化）/ 等边退化 / 顶点被滑动条驱动 | 不重发 point/polygon，先 inspect center 按快照回读 O/G/H 再落 line+verify；等腰时欧拉线与对称轴重合但仍共线且 1:2、轴上位置仍要回读；等边时 O=G=H 三点重合、欧拉线退化为一点，message 如实说明不画 line 不写比值；动态点用回读值或 expectRange，不写死 0.707/1.414 | ✅ | 把等腰"对称"当可心算位置；等边硬套 OG:GH=1:2（0:0 无意义）；重发 point 造成重复顶点；动态点沿用旧 expect |

## TODO 交接更新（2026-11-27 第三十六轮）
1. [本轮已完成] 例59 一般三角形欧拉线 few-shot + docs 用例 131/132（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] 下一候选：三角形九点圆、旁心与旁切圆（均可用既有 inspect center / circle / verify 拼出，需先确认协议缺口）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第三十六轮追加）
- 例59（用例 131/132）：协议无原生 `eulerLine` / `verify kind:ratio` op，共线靠 `verify kind:collinear` 残差断言，比值靠两段 `verify distance` 回读（0.707/1.414）+ message 说明，不是机器判定比值。
- 三心坐标来自 `inspect kind:center` 回读；本组点 O(4.5,1.5)/G(4,2)/H(3,3) 为精确值，distance 期望取三位小数（√0.5≈0.707、√2≈1.414、√4.5≈2.121），tol:0.05。
- OG:GH=1:2 对非退化三角形成立且 G 恒在 O、H 之间靠近 O；等边三角形三心重合退化为一点（GH=0），比值无意义，AI 必须 message 如实说明而非硬套。
- 本例与例38 为不同三角形（例38 直角三角形 A(0,0)B(6,0)C(0,8) 两心与顶点重合；例59 一般斜三角形三心互不重合），不可互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第三十七轮增量：三角形九点圆（N=OH 中点、半径 R/2，三边中点/高足/垂心顶点中点九点共圆）few-shot（2026-11-27）
> 承接第三十六轮 TODO②「下一候选：三角形九点圆、旁心与旁切圆」的前一项。例38 覆盖四心与外接/内切圆、
> 例59 覆盖欧拉线共线与 1:2，均未覆盖九点圆这一高频考点：AI 常把圆心误取重心 G 或垂心 H、
> 把半径写成 R 或写表达式 R/2、把高足当边中点、把垂心到顶点中点当顶点到对边中点、等边退化硬说九点互异。
> 本轮仅在 `ai/board-prompt.js` 例59 后纯追加例60，复用既有 op（point/polygon/inspect center/midpoint/
> line/perpendicular/intersect/circle/verify），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 133 | 三角形 A(0,0) B(9,0) C(3,6)，画九点圆并验证三边中点、三条高足、垂心到三顶点中点共圆 | 第一轮 point A/B/C → polygon tri → inspect kind:center of:[A,B,C] 只读回读 G(4,2)/O(4.5,1.5) R=4.743/H(3,3)；第二轮 point O/H → midpoint N of:[O,H]=(3.75,2.25) → circle nine center:N radius:2.372(先算 R/2 成数值) → midpoint M1/M2/M3=(4.5,0)/(6,3)/(1.5,3) → line+perpendicular+intersect 求三条高足 D1(4.5,4.5)/D2(1.8,3.6)/D3(3,0) → midpoint E1/E2/E3=(1.5,1.5)/(6,1.5)/(3,4.5) → verify oncircle M1/D1/E1 + distance N-M1=2.372 + distance O-N=1.061 → message 说明圆心/半径/三类点 | ✅ | 圆心取 G(4,2) 或 H；radius 写 4.743 或 "R/2"；高足写成 BC 中点(6,3)；E1 写成 A 到 BC 中点；九点硬说互异；编造 kind:ninepoint |
| 134 | 变式：快照已有三角形只补九点圆 / 直角等腰退化 / 顶点被滑动条驱动 | 不重发 point/polygon，先 inspect center 按快照回读 O/H/R 再落 O、H、midpoint N、circle；expect 按快照重算不沿用 2.372/1.061；直角三角形 H=直角顶点、两条高足与顶点重合，等腰时轴上高足可能与边中点重合，等边 O=G=H 时九点圆=内切圆(r=R/2)，message 如实说明部分九点重合；动态点用回读值或 expectRange | ✅ | 沿用旧 expect；重发 point 造成重复定义；退化硬套九个互异点；把九点圆当外接圆或内切圆；把圆心写成 G |

## TODO 交接更新（2026-11-27 第三十七轮）
1. [本轮已完成] 例60 三角形九点圆 few-shot + docs 用例 133/134（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] 下一候选：旁心与旁切圆（inspect center 只回读内心 I，旁心须用外角平分线交点法构造，别编 kind:excenter）、费马点/重心坐标比值。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第三十七轮追加）
- 例60（用例 133/134）：协议无原生 `ninePointCircle` / `verify kind:ninepoint` op；圆心靠 `midpoint of:[O,H]` 构造，
  O/H/R 来自 `inspect kind:center` 回读，共圆靠三条 `verify kind:oncircle` 残差断言。
- 半径必须数值化：`radius` 写 `R/2` 这类表达式不会被求值；本组点 R=4.743416，R/2≈2.371708 写成 2.372，tol:0.05。
- 九点圆在直角/等腰/等边三角形上会出现重合点（等边时 O=G=H、九点圆与内切圆重合），AI 必须 message 如实说明，
  不得硬套九个互异点或非退化 expect。
- 本例与例38（外接/内切圆）、例59（欧拉线）用同一组点但考点不同，三者不可互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第三十八轮增量：旁心与旁切圆（I_A=∠A 内角平分线∩∠B 外角平分线，r_a=S/(s−a)）few-shot（2026-11-27）
> 承接第三十七轮 TODO②「下一候选：旁心与旁切圆」。例38/49/58 覆盖内心 I 与内切圆 r、例60 覆盖九点圆，
> 均未覆盖旁心这一高频考点：协议 inspect center 只有 I/O/H/S 四个字段、没有旁心，AI 常编 `kind:excenter`、
> 把内心当旁心、把 `r_a` 写成 `r`、把切点取成边中点、把旁切圆画进三角形。
> 本轮仅在 `ai/board-prompt.js` 例60 后纯追加例61，复用既有 op（point/polygon/inspect center/segment/
> glider/midpoint/line/perpendicular/intersect/circle/verify），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 135 | 直角三角形 A(0,0) B(3,0) C(0,4)，作 A-旁心与 A-旁切圆并验证与 AB、AC 延长线及 BC 边相切 | 第一轮 point A/B/C → polygon tri → inspect kind:center of:[A,B,C] 只读回读 I(1,1) r=1、面积=6 作对照；第二轮 segment sAB/sAC/sBC → 等距 glider P/Q + midpoint M + line lAI 造 ∠A 内平分线 → 等距 glider P2/Q2 + midpoint M2 + line lBI 造 ∠B 内平分线 → perpendicular lBe of:lBI through:B 得 ∠B 外平分线 → intersect Ia of:[lAI,lBe]=(6,6) → circle exc center:Ia radius:6（r_a=S/(s−a)=6/(6−5)）→ line lAB/lAC/lBC + perpendicular + intersect 求三切点 Tc(6,0)/Tb(0,6)/Ta(1.2,2.4) → verify distance Ia-Tc/Tb/Ta=6 + oncircle Ta + perpendicular IaTa⊥BC + online Ta 在 lBC + angle ∠BAIa=∠IaAC=45° → message 说明旁切圆在三角形外 | ✅ | 编 kind:excenter；把内心 I(1,1) 当旁心；radius 写 r=1 或表达式 "6/(6−5)"；切点取 BC 中点(1.5,2)；把旁切圆画进三角形；漏建 segment 就 glider |
| 136 | 变式：B/C 旁心、一般斜三角形、快照已有三角形或顶点被滑动条驱动 | B-旁心 I_B(−3,3) r_b=S/(s−b)=3、C-旁心 I_C(2,−2) r_c=S/(s−c)=2，改用「对应顶点内角平分线∩另一顶点外角平分线」重构造，不沿用 (6,6)/6；一般斜三角形不套 (r,r)、S 用 inspect 面积、a/b/c 用两点距离算后数值化 r_a；快照只补旁切圆时先 inspect 按快照回读面积再构造，不重发 point/polygon；expect 用回读值或 expectRange 不写死 6/45/1.2；等腰/等边旁心落在对称轴上，如实说明 | ✅ | 沿用旧坐标/expect；把 (r,r) 特例当通法；r_a 沿用内切圆 r；心算旁心写死 point；退化硬套三旁心互异 |

## TODO 交接更新（2026-11-27 第三十八轮）
1. [本轮已完成] 例61 旁心与旁切圆 few-shot + docs 用例 135/136（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] 下一候选：费马点、重心坐标比值（继续纯提示词 few-shot）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第三十八轮追加）
- 例61（用例 135/136）：协议无原生 `excenter` / `excircle` / `verify kind:excenter` op；旁心靠「等距 glider + midpoint + line 造内角平分线 → perpendicular 造外角平分线 → intersect 求交」构造，半径靠 `S/(s−a)` 数值化。
- `inspect kind:center` 只回读重心/内心 I+r/外心 O+R/垂心 H/面积，没有旁心字段；AI 不得编 `kind:excenter`，也不得把内心当旁心。
- 旁切圆切点是到三条【直线】的垂足，两条落在边的延长线上、一条落在边上；本组点为 (6,0)/(0,6)/(1.2,2.4)，BC 中点 (1.5,2) 是错的。
- A-旁心 I_A(6,6) 与内心 I(1,1) 都在 ∠A 内角平分线 y=x 上，但 r_a=6≠r=1；旁切圆与内切圆、九点圆不可互相顶替。
- 本组点与例38/58 相似（直角边 3/4/5 对 6/8/10）但考点不同；本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第三十九轮增量：三角形重心坐标比值（G=(A+B+C)/3，中线顶点段:中点段=2:1，三中线共点，重心坐标 (1:1:1) 等面积）few-shot（2026-11-28）
> 承接第三十八轮 TODO②「下一候选：费马点、重心坐标比值」的后一项。例38/59/60 覆盖四心、
> 欧拉线与九点圆，例61 覆盖旁心，均未覆盖「重心分中线 2:1 + 三中线共点 + 重心坐标 (1:1:1)
> 对应三小三角形等面积」这一高频考点；AI 常把中线中点当重心、编 `kind:ratio` / `kind:barycentric`、
> 把重心当内心/外心、或把 `expect` 写成表达式。本轮仅在 `ai/board-prompt.js` 例61 后纯追加例62，
> 复用既有 op（point/polygon/midpoint/line/segment/inspect center/verify），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 137 | 三角形 A(0,0) B(9,0) C(0,6)，画三条中线标出重心 G，验证 G 分中线 2:1 且重心坐标 (1:1:1) 等面积 | 第一轮 point A/B/C → polygon tri → midpoint Ma(B,C)=(4.5,3)/Mb(A,C)=(0,3)/Mc(A,B)=(4.5,0) → line medA/medB/medC → inspect kind:center of:[A,B,C] 只读回读 G(3,2)/O(4.5,3) R=5.408/H(0,0)/I(2.092,2.092) r=2.092/面积=27；第二轮 point G(3,2) → segment sA/sB/sC → verify collinear A-G-Ma、B-G-Mb、C-G-Mc 残差 0 → verify distance C-G=5 / G-Mc=2.5 / C-Mc=7.5 → verify evaluate "(0+9+0)/3"=3、"(0+0+6)/3"=2、"9*2/2"=9、"6*3/2"=9 → message 说明 CG:GMc=2:1、三块面积各 9 | ✅ | 把 Ma/Mb/Mc 当中线终点后直接当 G；编 kind:ratio / kind:barycentric / verify kind:center；重心当内心 I(2.092,2.092) 或外心 O(4.5,3)；expect 写 "S/3" / "(0+9+0)/3" 表达式；沿用旧三角形 3/4/5 的坐标 |
| 138 | 变式：快照已有三角形 / 顶点被滑动条驱动 / 一般斜三角形 / 等腰或等边 | 不重发 point/polygon，先 inspect center 按快照回读 G 与面积，再数值化 point G，expect 用回读值或 expectRange 不写死 3/2/5/9；一般斜三角形仍用 midpoint 取对边中点、不心算中点坐标，面积改由 inspect center 回读三个子三角形而非套 9*2/2；等边时 G=I=O=H 四心重合、等腰时 G 在对称轴上，仍按中线交点解释重心，不改叫内心/外心 | ✅ | 沿用旧 expect；把边中点当重心；比例写反 1:2；退化时把重合四心改名；把 inspect 专用 kind:center 写进 verify |

## TODO 交接更新（2026-11-28 第三十九轮）
1. [本轮已完成] 例62 重心坐标比值 few-shot + docs 用例 137/138（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] 下一候选：费马点（用等边三角形外接圆交点构造，别编 kind:fermat）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第三十九轮追加）
- 例62（用例 137/138）：协议无原生 `centroidRatio` / `barycentric` / `verify kind:area` op；2:1 靠两段 `verify kind:distance` 回读并 message 说明，等面积靠 `verify kind:evaluate` 写算式回读，共点靠 `verify kind:collinear`，不是机器判定比值/面积。
- 本组点 A(0,0) B(9,0) C(0,6) 是直角三角形（H=A），但重心 G(3,2) 与内心 I(2.092,2.092)、外心 O(4.5,3) 均不重合；直角顶点处的内切圆 r=2.092 与重心无关，别混用。
- `inspect kind:center` 是 inspect 专用派生量，`verify` 不认 `kind:center`；`kind:center` 回读的重心坐标必须落成 `point` 数字后再被 `verify` 引用。
- `verify kind:evaluate` 的 `expr` 可为常量算式（内部按 x 求值），但 `expect` 必须是数字；等面积算式 9*2/2、6*3/2 依赖本组点沿坐标轴，一般斜三角形请改用 `inspect center` 回读子三角形面积。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第四十轮增量：三角形费马点/托里拆利点（外作等边三角形外接圆交点，别编 kind:fermat）few-shot（2026-11-28）
> 承接第三十九轮 TODO②「下一候选：费马点」。例38/59/60/61/62 覆盖四心、欧拉线、九点圆、旁心与
> 重心坐标比值，均未覆盖「三内角 <120° 时费马点 ∠AFB=∠BFC=∠CFA=120°、到三顶点距离和最小」这一
> 高频考点；协议 inspect center 只有 I/O/H/G/面积、没有费马点字段，AI 常编 `kind:fermat`、把外心/重心
> 当费马点、两圆交点选回公共顶点 A、把等边三角形画进内侧（第二等角中心）、或对 ≥120° 钝角三角形
> 硬套内部费马点。本轮仅在 `ai/board-prompt.js` 例62 后纯追加例63，复用既有 op（point/polygon/
> regularPolygon edge/inspect center/circle/intersect/line/verify），`js/executor.js` 执行分支 /
> 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 139 | 三角形 A(0,0) B(4,0) C(1,3)，作费马点 F（到三顶点距离和最小）并验证 ∠AFB=∠BFC=∠CFA=120° | 第一轮 point A/B/C → polygon tri → regularPolygon eqAB edge:[A,B] sides:3 side:"right" vertexIds:[A0,D,B0]（D 是外顶点、在 AB 下方；side:right 顶点序=[起点,外顶点,终点]，别把 D 排末位否则撞 B 退化）→ regularPolygon eqAC edge:[A,C] sides:3 side:"left" vertexIds:[A1,C0,E]（E 是外顶点、在 AC 外侧背离 B；side:left 顶点序=[起点,终点,外顶点]）→ inspect derive 两条 center of:[A,B,D]/[A,C,E] 回读外接圆心 O1(2,−1.155) R=2.309、O2(−0.366,1.789) R=1.826；第二轮 point O1/O2 → circle cAB center:O1 radius:2.309 + cAC center:O2 radius:1.826（回读数值化、不写 "4/√3"）→ intersect F of:[cAB,cAC] select:"top"（两圆交 A(0,0) 与 F≈(1.30,1.05)，取非 A 者）→ verify angle ∠AFB/∠BFC/∠CFA 各 expect:120 tol:0.5（F 放中间）→ message 说明费马点 | ✅ | 编 kind:fermat；把外心 O/重心 G 当费马点；intersect 选回公共顶点 A；radius 写 "4/√3" 表达式；side 定反把等边画进内侧；vertexIds 外顶点排错位致三点共线退化；verify angle 顶点写成 A 或 B |
| 140 | 变式：外顶点连对角等价法 / 快照已有三角形或顶点被滑动条驱动 / 某内角 ≥120° 退化 | 等价法：不画外接圆，line lDC through:[D,C] + lEB through:[E,B] → intersect F of:[lDC,lEB]（线线交点唯一、不用 select）得同一点 F≈(1.30,1.05) + 三条 verify 120°；快照已有三角形则不重发 point/polygon，只读快照顶点外作等边，圆心/R 按 inspect 回读值落数值别沿用 2/−1.155/2.309，F 随顶点变时 select 改 "near":[内部点] 取非 A 交点；某内角 ≥120° 时费马点退化到该钝角顶点本身、不在内部，直接 point F 到该顶点或 message 说明，不套外接圆/120° 构造、不硬写 expect:120 | ✅ | 沿用旧坐标/expect；把公共顶点 A 当 F；向外等边用 toward 指向第三顶点画进内侧（得第二等角中心）；钝角三角形硬套内部 F 致 verify 失败；编不存在的 kind |

## TODO 交接更新（2026-11-28 第四十轮）
1. [本轮已完成] 例63 费马点/托里拆利点 few-shot + docs 用例 139/140（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] 下一候选：三角形五心综合辨析 / 斯图尔特定理 / 梅涅劳斯与塞瓦定理（继续纯提示词 few-shot，按「读状态→规划→分步构造→verify 回读」范式，别编不存在的 kind）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120° 读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第四十轮追加）
- 例63（用例 139/140）：协议无原生 `fermat` / `verify kind:fermat` op；费马点靠「外作等边三角形 → 外接圆交点（或外顶点连对角）」构造，三 120° 角靠三条 `verify kind:angle` 判定。
- `inspect kind:center` 只回读重心/内心 I+r/外心 O+R/垂心 H/面积，没有费马点字段，等边三角形四心重合；AI 不得编 `kind:fermat`，也不得把外心 O 或重心 G 当费马点。
- 两外接圆交于公共顶点 A(0,0) 与费马点 F≈(1.30,1.05)，本组点 F 更高故 `select:"top"` 取 F；一般三角形若 A 不是最高点须改用 `select:"near"` 或按回读坐标判断，别默认选回 A。
- 等边三角形必须向外作（背离第三顶点）：`regularPolygon edge` 用 `side` 定侧，`toward` 指向第三顶点会把等边画进内侧得到第二等角中心 X14，不是费马点 X13。
- 退化情形：若三角形某内角 ≥120°，费马点退化到该钝角顶点本身、不在内部，三 120° 断言必然失败；AI 须识别并 message 说明，别硬套构造。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 第四十一轮增量：斯图尔特定理 Stewart b²m+c²n=a(d²+mn) few-shot（2026-11-28）
> 承接第四十轮 TODO②「下一候选：三角形五心综合辨析 / 斯图尔特定理 / 梅涅劳斯与塞瓦定理」的斯图尔特定理项。
> 例54/55 覆盖斜边中线/斜边高、例62 覆盖重心 2:1，均未覆盖「一般三角形一边分点 D 的 cevian 长与三段边长
> 的平方关系」。协议无 `stewart` / `cevian` kind，AI 常编 `verify kind:stewart`、把 m/n 配反（写成
> c²m+b²n）、右边漏 mn 项或把整边 a 写成 c、把 D 当中点、心算 cevian。本轮仅在 `ai/board-prompt.js`
> 例63 后纯追加例64，复用既有 op（point/polygon/segment/measure/verify kind:distance+evaluate+collinear），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 141 | 三角形 A(0,6) B(0,0) C(9,0)，D 在 BC 上且 BD:DC=1:2，连 AD 并验证 AC²·BD+AB²·DC=BC·(AD²+BD·DC) | 读快照确认 A/B/C/D → `point` A(0,6)/B(0,0)/C(9,0)/D(3,0) 分点坐标数值化 → `polygon` tri → `segment` cev A-D → `verify` collinear B,D,C=0 → `measure` distance 六段 AB/AC/AD/BD/DC/BC → `verify` distance AC=10.817/AD=6.708/BD=3/DC=6 → `verify evaluate` "117*3+36*6"=567 与 "9*(45+3*6)"=567 → message 说明 b²m+c²n=a(d²+mn) 两边均 567 | ✅ | 编 `verify kind:stewart`；配对写成 AB²·BD+AC²·DC；右边漏 mn 写成 BC·AD²；整边 a 写成 AB；D 当中点(4.5,0)；radius/坐标写表达式；先开方再平方产生浮点误差 |
| 142 | 变式：快照已有三角形只补分点 / D 是中点退化阿波罗尼斯 / D 在延长线外分 / 顶点或分点被滑动条驱动 | 不重发 A/B/C 的 point 与 polygon，按快照重算 D 坐标与 expect 不沿用 3/6/9/567；中点用 `midpoint of:[B,C]` 取 D，evaluate "36+117" 与 "2*(45+3*3)" 均=153，不编 kind:median；外分时 `verify collinear` 残差仍≈0 但 evaluate 用带负号段长（D(−3,0) 写 "117*(-3)+36*12"），别套内分公式；动态点先 inspect/measure 回读当前值再数值化 expect 或用 expectRange | ✅ | 沿用旧 expect；中点退化另编 op；外分套内分正段长；把 D 写回 B/C 的 id；collinear 不过仍硬套定理；退化时硬写 567 |

## TODO 交接更新（2026-11-28 第四十一轮）
1. [本轮已完成] 例64 斯图尔特定理 few-shot + docs 用例 141/142（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] 下一候选：梅涅劳斯与塞瓦定理（共线/共点比例乘积=1，靠 `verify kind:evaluate` 核三个比值乘积，别编 kind:menelaus/kind:ceva）、三角形五心综合辨析。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第四十一轮追加）
- 例64（用例 141/142）：协议无原生 `stewart` / `cevian` op，也无 `verify kind:stewart`；等式两边靠两条 `verify kind:evaluate` 断言常量算式均等于 567，不是机器判定定理。
- 记号先定死：a=BC=9（整边）、m=BD=3、n=DC=6、c=AB=6、b=AC=√117、d=AD=√45；配对为 b²m+c²n（AC²·BD+AB²·DC），**不是** c²m+b²n。
- 平方值必须用坐标差算成精确整数（117/36/45），不能先开方再平方：10.817²≈117.007 会让 evaluate 的 expect 对不上。
- `verify kind:evaluate` 的 `expr` 是常量算式（内部按 x 求值），`expect` 必须是数字；本例两条 evaluate 都不带 x。
- D 必须是真实内分点：`verify kind:collinear` 残差≈0 是定理适用的前提；外分（D 在延长线上）时 BD/DC 按有向线段取负，evaluate 表达式相应带负号。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 第四十二轮增量：梅涅劳斯与塞瓦定理 few-shot（2026-11-28）
> 承接第四十一轮 TODO②「下一候选：梅涅劳斯与塞瓦定理 / 三角形五心综合辨析」的梅涅劳斯与塞瓦定理项。
> 例54/55/62/64 覆盖斜边中线/高、重心 2:1、斯图尔特平方，均未覆盖「三线共点 / 三点共线 ⇔
> (BD/DC)(CE/EA)(AF/FB)=1」这一高频考点。协议无 `ceva` / `menelaus` kind，也无「三线共点」直接断言，
> AI 常编 `verify kind:ceva`、把塞瓦共点误写成 `collinear`、比值分子分母配对反、把外分点塞回边内。
> 本轮仅在 `ai/board-prompt.js` 例64 后纯追加例65，复用既有 op（point/polygon/segment/line/intersect/
> measure/verify kind:distance+online+collinear+evaluate），`js/executor.js` 执行分支 / 3D 分支 / 前端 /
> appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 143 | 三角形 A(0,6) B(0,0) C(9,0)，D 在 BC 上 BD:DC=1:2、E 在 CA 上 CE:EA=1:2、F 在 AB 上 AF:FB=4:1，连 AD/BE/CF 验证塞瓦定理三线共点 | 读快照 → `point` A(0,6)/B(0,0)/C(9,0) → `polygon` tri → 三分点 `point` D(3,0)/E(6,2)/F(0,1.2) 坐标数值化（E=C+(A−C)/3、F=A+(B−A)·4/5）→ `segment` cAD/cBE/cCF → `measure` distance 六段 BD=3/DC=6/CE≈3.606/EA≈7.211/AF=4.8/FB=1.2 → `line` lAD/lBE → `intersect` P of:[lAD,lBE] → `verify` online P on:[C,F]=0（三线共点）→ `verify evaluate` "(3/6)*(1/2)*(4.8/1.2)"=1 → message 说明共点 P≈(2.571,0.857) 且比值乘积=1 | ✅ | 编 `verify kind:ceva`；把「三线共点」写成 `collinear of:[D,E,F]`；比值写成 (DC/BD)(EA/CE)(FB/AF) 分子分母配反；分点坐标写表达式 "B+(C−B)/3"；E/F 坐标心算错（E 取成 AC 上靠近 A 的点、F 取 (0,4.8)）；共点直接 `point` 心算而不 intersect+online；CE/EA 用浮点近似当精确值 |
| 144 | 同三角形，直线 DE 延长交 AB 的延长线于 F′，验证 D/E/F′ 共线（梅涅劳斯），并区分长度比=1 与有向比=−1 | 沿用 A/B/C/D/E，`point` F2(0,−2)（AB 延长线上、B 下方的外分点，坐标数值化）→ `verify` collinear of:[D,E,F2]=0 → `verify evaluate` "(3/6)*(1/2)*(8/2)"=1 核长度比 → message 说明 F′ 外分、长度比=1；有向口径下 F′ 的 AF′/F′B 取负、乘积=−1，两种口径只选一种不混写 | ✅ | 把外分点 F′ 塞回 AB 段内（如取 (0,1.8)）退化成塞瓦共点；长度比口径 expect 写 −1 或有向口径写 1；把梅涅劳斯共线误验成三线共点；比值分子分母配反；F′ 坐标心算错（DE 延长线实际交 x=0 于 y=−2）；混用长度比与有向比 |

## TODO 交接更新（2026-11-28 第四十二轮）
1. [本轮已完成] 例65 梅涅劳斯与塞瓦定理 few-shot + docs 用例 143/144（纯提示词、纯追加、0 删除行、executor 零改动）。
2. [待办] 下一候选：三角形五心综合辨析 / 定比分点的向量表示 / 面积比与线段比转化（继续纯提示词 few-shot，按「读状态→规划→分步构造→verify 回读」范式，别编不存在的 kind）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第四十二轮追加）
- 例65（用例 143/144）：协议无原生 `ceva` / `menelaus` op，也无 `verify kind:ceva`；协议只有「多点共线」`collinear`，**没有**「三线共点」直接断言。
- 塞瓦三线共点靠「两条 cevian `intersect` 求 P → `verify kind:online` 验 P 在第三条 cevian 所在直线」实现；P 不必落在第三条 cevian 线段内，用直线三点式 `of:[P,C,F]`。
- 梅涅劳斯三点共线直接 `verify kind:collinear of:[D,E,F′]`；外分点 F′(0,−2) 在 AB 延长线上（B 下方），把它塞回 AB 段内会退化成塞瓦共点。
- 比值 (BD/DC)(CE/EA)(AF/FB) 按顶点所在边的两段配对：长度口径乘积=1，有向口径（一外分取负）乘积=−1，两种口径只选一种；`evaluate expect` 须与所选口径一致。
- 分点坐标一律数值化：D(3,0)、E(6,2)、F(0,1.2)、F′(0,−2)；CE/EA 用坐标差精确值 √13/(2√13)=1/2，`evaluate` 写 "1/2" 不写浮点近似。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 第四十三轮增量：三角形五心综合辨析（inspect center 一次回读四心、各按定义验证，别编 kind:centroid/orthocenter/incenter/circumcenter）few-shot（2026-11-29）
> 承接第四十二轮 TODO②「下一候选：三角形五心综合辨析 / 定比分点的向量表示 / 面积比与线段比转化」的五心辨析项。
> 例38/49/54/58/59/60/61/62 分别覆盖四心/内心/外心/内心半径/欧拉线/九点圆/旁心/重心，均未把「同图辨析
> 重心 G / 外心 O / 内心 I / 垂心 H、各按定义验证」做成范式。协议 `inspect kind:center` 一次回读四心+r/R/面积，
> 但 `verify`/`measure` 都没有 centroid/orthocenter/incenter/circumcenter kind，AI 常编这些 kind、把边中点当心、
> 把内心外心坐标互换、退化时给重合的心改名。本轮仅在 `ai/board-prompt.js` 例65 后纯追加例66，复用既有 op
> （point/polygon/midpoint/line/circle/perpendicular/intersect/inspect center/verify kind:online+oncircle+
> perpendicular+distance），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 145 | 三角形 A(0,0) B(6,0) C(2,5)，同图标识重心 G / 外心 O / 内心 I / 垂心 H，分别验证各心定义性质并说明互不重合 | 读快照 → `point` A/B/C → `polygon` tri → `midpoint` Ma/Mb/Mc → `line` lAB/medA/medB → `inspect kind:center of:[A,B,C]` 回读 G(2.667,1.667)/I(2.491,1.687) r=1.687/O(3,1.7) R=3.448/H(2,1.6)/面积15 → 第二轮 `point` G/O/I/H 数值化 → `verify online` G∈medA、G∈medB → `circle` cO center:O through:A + `verify oncircle` A/B/C → `perpendicular` pI of:lAB through:I + `intersect` Ta of:[pI,lAB] + `verify perpendicular` ITa⊥AB + `verify distance` \|ITa\|=1.687 → `verify perpendicular` AH⊥BC、BH⊥AC → message 说明四心互异 | ✅ | 编 `verify kind:centroid/orthocenter/incenter/circumcenter`；把 Ma/Mb/Mc 边中点当心；把内心 I 与外心 O 坐标或 r/R 互换；四心坐标写 "(0+6+2)/3" 表达式；内心垂距写成 \|IA\|；垂心用 `point` 心算不按高线交点 |
| 146 | 变式：快照已有三角形或顶点被滑动条驱动 / 等腰等边直角退化 / 只问其中一心 | 不重发 A/B/C 的 point 与 polygon，只读快照顶点再 `inspect center` 回读四心、按新值落点，别沿用 2.667/3/2.491/2；顶点移动用 expectRange 或先 `measure` 回读再写 expect；等腰 O/G/H 共线（例59）、等边四心重合、直角 H=直角顶点（例38/54/58），按定义说明不硬套互异；只问一心时仍先一条 `inspect center` 拿数值但只画所问之心 + 其定义 verify，不画另外三个 | ✅ | 沿用旧坐标/expect；退化时另画一个 H 或编 kind；把共线说成重合；把未要求的心也画上去；共线时外心/垂心回「无意义」还硬画 |

## TODO 交接更新（2026-11-29 第四十三轮）
1. [本轮已完成] 例66 三角形五心综合辨析 few-shot + docs 用例 145/146（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：定比分点的向量表示 / 面积比与线段比转化（继续纯提示词 few-shot，按「读状态→规划→分步构造→verify 回读」范式，别编不存在的 kind）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第四十三轮追加）
- 例66（用例 145/146）：协议无 `verify kind:centroid/orthocenter/incenter/circumcenter`，四心只由 `inspect kind:center` 回读数值，验证一律落成既有 online/oncircle/perpendicular/distance 断言。
- `inspect kind:center` 一次回读重心 G / 内心 I+r / 外心 O+R / 垂心 H / 面积（例38 引入）；三点共线时外心/垂心回「无意义」，不要硬画。
- 四心坐标取回读数值落成 point，不写表达式；等边时四心重合、等腰时 O/G/H 共线（欧拉线，例59）、直角时垂心=直角顶点（例38/54/58），退化按定义说明，不硬套四心互异。
- 内心验证用「过 I 作 AB 垂线求垂足 Ta → distance \|ITa\|=r」，不是 \|IA\|；外心验证用 oncircle 核到三顶点等距，不是量 O 到边中点。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第四十四轮增量：定比分点的向量表示（内分 P=(A+λB)/(1+λ)、外分 λ<0、t=AP/AB=λ/(1+λ)，别编 kind:divide/ratio/section/vector、别混内外分分母）few-shot（2026-11-29）
> 承接第四十三轮 TODO②「下一候选：定比分点的向量表示 / 面积比与线段比转化」的定比分点项。
> 例62 覆盖重心 2:1、例64/65 覆盖梅涅劳斯·塞瓦分线段比，均未把「内分 P=(A+λB)/(1+λ)、外分有向比 λ<0、
> 向量式 OP=OA+t·AB、λ=AP/PB 与 t=AP/AB 口径隔离」做成范式。协议无 divide/ratio/section/vector 这类 op 或
> verify kind，AI 常编这些 kind、把坐标写成表达式、内外分分母混用。本轮仅在 `ai/board-prompt.js` 例66 后
> 纯追加例67，复用既有 op（point/segment/verify kind:collinear+distance+evaluate），`js/executor.js` 执行分支 /
> 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 147 | 线段 A(0,0) B(6,0)，取内分点 P 使 AP:PB=2:1、外分点 Q 使 AQ:QB=2:1（Q 在 B 侧延长线上），用向量表示求 P、Q 坐标并验证比值 | 读快照 → `point` A/B → `segment` AB → 内分 λ=2、t=2/3 → `point` P(4,0) → 外分 λ=−2、t=2 → `point` Q(12,0) → `verify collinear` of:[A,P,B] 与 [A,B,Q] → `verify distance` AP=4/PB=2/AQ=12/QB=6 → `verify evaluate` "4/2"=2、"12/6"=2、"4+2-6"=0、"12-6-6"=0 → message 附向量式 OP=OA+(2/3)AB、OQ=OA+2AB | ✅ | 编 `kind:divide/ratio/section/vector`；P/Q 坐标写 "(A+2B)/3" "2B−A" 表达式；内分分母写 m−n 或外分分母写 m+n；把 λ=AP/PB 当 t=AP/AB 或反之；外分点塞回 AB 段内；加权系数靠 A 大（应靠 B 大）；外分 λ 取正号 |
| 148 | 变式：快照已有 A/B 或端点被滑动条驱动 / 中点与三等分点 / 外分点在 A 侧 / 题目给 AP:AB 口径 | 不重发 A/B 的 point，按快照或 `inspect` 回读 A/B 当前坐标再按 λ 重算 P/Q 落点，别沿用 4/12、用 expectRange 或先 `measure` 回读；m=n=1 用 `midpoint` 更省，三等分点 m:n=1:2→t=1/3、2:1→t=2/3 别写反；AQ:QB=1:2 时 Q 在 A 侧 t=−1、Q(−6,0) 别塞回段内；AP:AB=k 时 t=k 直接代入别再除 (1+k) | ✅ | 端点移动后沿用旧坐标/expect；中点硬套向量公式不用 midpoint；两个三等分点坐标写反；外分方向判反（AQ<QB 却放 B 侧）；AP:AB 口径又除 (1+k)；分母写成 1−λ |

## TODO 交接更新（2026-11-29 第四十四轮）
1. [本轮已完成] 例67 定比分点的向量表示 few-shot + docs 用例 147/148（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：面积比与线段比转化（继续纯提示词 few-shot，按「读状态→规划→分步构造→verify 回读」范式，别编不存在的 kind）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第四十四轮追加）
- 例67（用例 147/148）：协议无 `verify kind:divide/ratio/section/vector`，定比分点由 `point` 数值化坐标 + collinear/distance/evaluate 既有断言验证，不提供机器判定「分比定理」的专用 kind。
- 内分分母 m+n、外分分母 |1+λ|（λ 取有向负值）；λ=AP/PB 与 t=AP/AB 换算 t=λ/(1+λ)，二者不可混用，坐标一律数值化不写表达式。
- 中点特例优先用 `midpoint` 命令；题目明确要「向量表示」时才按 OP=(OA+λ·OB)/(1+λ) 算并落点。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第四十五轮增量：面积比与线段比转化（等高 S₁/S₂=底₁/底₂、燕尾 S_ABP/S_ACP=BD/DC、相似面积比=相似比²；别编 kind:area）few-shot（2026-11-29）
> 承接第四十四轮 TODO②「下一候选：面积比与线段比转化」。
> 例22/51 覆盖相似与平行线分线段、例62/64/65 覆盖重心与塞瓦分点比、例66 用 `inspect center` 顺带回读面积，
> 均未把「等高模型面积比=底边比 + 燕尾定理 + 相似面积比=相似比²」做成范式。协议 `inspect kind:center` 只回读面积文本，
> `measure`/`verify` 均无 `area` kind。本轮仅在 `ai/board-prompt.js` 例67 后纯追加例68，复用既有 op
> （point/polygon/segment/midpoint/inspect center/verify kind:collinear+distance+evaluate），`js/executor.js` 执行分支 /
> 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 149 | △ABC 中 A(0,6) B(0,0) C(8,0)，D 在 BC 上且 BD:DC=1:3，P 是 AD 中点；画出并核对 S△ABD:S△ACD 与 BD:DC 相等，再用燕尾定理核 S△ABP:S△ACP | 读快照 → `point` A/B/C → `polygon` tri → `point` D(2,0) → `segment` AD → `midpoint` P(1,3) → `inspect kind:center of:[A,B,C]` 回读面积=24 → `verify collinear` [B,D,C]/[A,P,D] → `verify distance` BD=2/DC=6 → `verify evaluate` "6/18"=1/3、"2/6"=1/3、"6/18-2/6"=0 → `verify evaluate` "3/9"=1/3、"3/9-2/6"=0（燕尾）→ `verify evaluate` "6+18-24"=0（分割守恒）→ message 说明等高模型与燕尾结论 | ✅ | 编 `measure/verify kind:area`；把面积比当相似比写成 (1/3)²；D 坐标写 "(B+(C−B)/4)" 表达式或把 1:3 当长度；P 取成 BC 中点；比值写浮点 0.3333 当精确 1/3；漏核两子面积和=总面积；把燕尾说成「P 是中点所以两边等面积」 |
| 150 | 变式：相似模型（DE∥BC，相似比 1/2→面积比 1/4）/ 已知面积比反求线段比 / 斜三角形非整数坐标 / 快照已有图形或顶点被滑动条驱动 | 相似用 `parallel`+`intersect` 构造后 `verify evaluate` "1/4-..."=0，别把面积比写成相似比 1/2（例22/51）；已知面积比 1:3 与 BC=8 反推 BD=8×1/4=2 再 `point` D，别把比值当长度；斜三角形用鞋带公式算面积或先 `inspect center` 回读总面积作对照；快照已有 A/B/C 则不重发 point/polygon，按新坐标重算 D/P 与面积、别沿用 2/6/24，端点移动用 expectRange 或先 `measure` 回读 | ✅ | 把相似比 1/2 当面积比 1/2；反求时把 1:3 当 BD=1/DC=3；斜三角形硬拿坐标轴差当高；沿旧坐标/expect；退化或拖动后仍沿用旧面积 24 |

## TODO 交接更新（2026-11-29 第四十五轮）
1. [本轮已完成] 例68 面积比与线段比转化 few-shot + docs 用例 149/150（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：蝴蝶定理（梯形对角线四块面积）/ 共角模型（鸟头定理）面积比（继续纯提示词 few-shot，按「读状态→规划→分步构造→verify 回读」范式，别编不存在的 kind）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第四十五轮追加）
- 例68（用例 149/150）：`measure`/`verify` 无 `area` kind，面积只能由坐标算出数值后写进 `evaluate`；`inspect kind:center` 回读的「面积=…」是文本，只能作对照，不能当机器断言。
- 等高模型（共顶点、底在同一直线上）面积比=底边比；相似模型面积比=相似比²；燕尾 S_ABP/S_ACP=BD/DC 是等高推论，三种口径不可混用。
- 面积与比值一律写整数/分数精确式（如 6、18、6/18、2/6、3/9），`evaluate expect` 直接核等式差为 0 更稳；浮点近似只作对照不作精确断言。
- 末尾须补「子面积和=总面积」`evaluate` 断言，防止分点落错造成两块面积成比例却拼不回原三角形。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第四十六轮增量：蝴蝶定理（梯形对角线四块面积 · 两翼相等 + 翼面积平方 + 面积比是底比平方 + 四块和=总面积）few-shot（2026-12-09）
> 承接第四十五轮 TODO②「下一候选：蝴蝶定理（梯形对角线四块面积）」。
> 例68 与例22/51 覆盖等高/燕尾/相似面积比，均未把「梯形两对角线分出的四块三角形：两翼 S_AOD=S_BOC、
> 翼面积平方=S_AOB·S_COD、S_COD/S_AOB=(CD/AB)²、四块和=梯形总面积」做成范式。协议 `inspect kind:center`
> 只回读面积文本，`measure`/`verify` 均无 `area` kind。本轮仅在 `ai/board-prompt.js` 例68 后纯追加例69，
> 复用既有 op（point/polygon/segment/intersect/inspect center/verify kind:parallel+collinear+distance+evaluate），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 151 | 梯形 ABCD 中 A(2,4) B(4,4) C(6,0) D(0,0)，AB∥CD，对角线 AC、BD 交于 O；画出并核对四块三角形面积关系 | 读快照 → `point` A/B/C/D → `polygon` trap(A,B,C,D) → `segment` dAC/dBD → `intersect` O of:[dAC,dBD]（得 O(3,3)）→ `inspect derive` 四条 center of:[A,B,O]/[C,D,O]/[A,O,D]/[B,O,C] 回读面积=1/9/3/3 → `verify parallel` [A,B,C,D] → `verify collinear` [A,O,C]/[B,O,D] → `verify distance` AB=2/CD=6 → `verify evaluate` "3-3"=0、"3*3-1*9"=0、"9-6/2*6/2"=0、"1+9+3+3-16"=0 → message 说明蝴蝶四式 | ✅ | 编 `measure/verify kind:area`；把面积比 9 当底比 3 或直接写 CD:AB=9:1；手猜 O 坐标再 point(3,3) 造假点；四顶点 polygon 顺序交叉自交；忽略 AB∥CD 前提就断言两翼相等；把「两翼相等」说成「四块都相等」 |
| 152 | 变式：一般梯形非等腰 / 面积反求底比 S_COD:S_AOB=9:1→CD:AB=3:1 / 快照已有梯形或顶点被滑动条驱动 / O 非整数 | 非等腰仍先 `verify parallel` 确认 AB∥CD、`intersect` 实求 O、按 O 坐标鞋带算两翼，别以为腰不等两翼就不等；反求底比写 evaluate "9-3*3"=0、别把 9 当底比；快照已有梯形不重发 point/polygon，按新坐标重求 O 与四块、别沿用 1/9/3，端点移动用 expectRange 或先 measure 回读；O 一律 intersect 实求、`inspect center` 的 of 可引用交点 O，别手猜坐标 | ✅ | 非等腰时误判两翼不等；反求时面积比 9 当底比 9；沿旧坐标/expect；手猜 O 坐标；两线平行无交点时仍硬 intersect；退化成三角形仍套四块公式 |

## TODO 交接更新（2026-12-09 第四十六轮）
1. [本轮已完成] 例69 蝴蝶定理（梯形对角线四块面积）few-shot + docs 用例 151/152（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：共角模型/鸟头定理面积比 S_ADE/S_ABC=(AD·AE)/(AB·AC)（继续纯提示词 few-shot，按「读状态→规划→分步构造→verify 回读」范式，别编不存在的 kind）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第四十六轮追加）
- 例69（用例 151/152）：`measure`/`verify` 无 `area` kind，四块面积只能由坐标算出整数后写进 `evaluate`；`inspect kind:center` 回读的「面积=…」是文本，只能作对照，不能当机器断言。
- 蝴蝶定理（梯形四块面积）前提 AB∥CD：两翼 S_AOD=S_BOC、翼面积平方=S_AOB·S_COD、S_COD/S_AOB=(CD/AB)²；「两翼相等」不等于「四块都相等」，面积比是相似比（底比）的平方，不可混用。
- 对角线交点 O 一律 `intersect` 实求，`inspect kind:center` 的 `of` 可直接引用交点 O（registry 已登记）；顶点按环绕顺序 polygon，别交叉自交。
- 面积与比值写整数精确式（如 1、9、3、3*3-1*9），`evaluate expect` 直接核等式差为 0 更稳；末尾补「四块和=梯形总面积」断言 + parallel/collinear 关系断言。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 第四十七轮增量：共角模型（鸟头定理）面积比 S_ADE/S_ABC=(AD·AE)/(AB·AC)，共角≠相似、别套相似比平方 few-shot（2026-12-09）
> 承接第四十六轮 TODO②「下一候选：共角模型/鸟头定理面积比」。
> 例68/69 覆盖等高/燕尾/相似/蝶翼面积比，均未把「共一公共角的两三角形面积比=两条边比例之积，
> D/E 在角两边上、不必 DE∥BC」做成范式。协议 `inspect kind:center` 只回读面积文本，
> `measure`/`verify` 均无 `area` kind。本轮仅在 `ai/board-prompt.js` 例69 后纯追加例70，
> 复用既有 op（point/polygon/inspect center/verify kind:collinear+distance+evaluate），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 153 | △ABC 中 A(0,0) B(6,0) C(0,4)，D 在 AB 上 AD=2，E 在 AC 上 AE=1；画出△ADE 与△ABC 并核对面积比 | 读快照 → `point` A/B/C → `polygon` triABC → `point` D(2,0)/E(0,1) → `polygon` triADE → `inspect derive` 两条 center of:[A,B,C]/[A,D,E] 回读面积=12/1 → `verify collinear` [A,D,B]/[A,E,C] → `verify distance` AD=2/AE=1/AB=6/AC=4 → `verify evaluate` "6*4/2-12"=0、"2*1/2-1"=0、"1*6*4-12*2*1"=0、"1-2*1/(6*4)*12"=0 → message 说明共角模型与「共角≠相似」 | ✅ | 编 `measure/verify kind:area`；把共角当相似硬套相似比平方；把 (AD·AE)/(AB·AC) 写成单条 AD/AB；分子分母配反；D/E 坐标写表达式；把 S_ADE 误算成 ½·AD·AC；拿 inspect 文本当机器断言 |
| 154 | 变式：相似特例 DE∥BC（D(3,0) E(0,2)→面积比 1/4=(1/2)²）/ 钝角斜三角形共角 / 延长线互补角 / 快照已有或滑动条驱动顶点 | 相似特例先 `verify parallel` 确认 DE∥BC，面积比 1/4 与共角式一致，别把共角与相似口径混；钝角 A 也成立（sin A 约掉），鞋带算整数面积别拿坐标轴差当高；延长线点用绝对长度落点、先 collinear 确认共线、别塞回线段内；快照已有图形不重发 point，按新坐标重算 D/E 与面积、别沿用 2/1/12，端点移动用 expectRange 或先 measure 回读 | ✅ | 把共角一律当相似；相似比 1/2 当面积比；钝角用坐标差当高；延长线点塞回边内；沿旧坐标/expect；比值只写 AD/AB 漏乘 AE/AC |

## TODO 交接更新（2026-12-09 第四十七轮）
1. [本轮已完成] 例70 共角模型（鸟头定理）面积比 few-shot + docs 用例 153/154（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：角平分线定理与内分点面积比（按「读状态→规划→分步构造→verify 回读」范式，别编不存在的 kind）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第四十七轮追加）
- 例70（用例 153/154）：`measure`/`verify` 无 `area` kind，面积只能由坐标算出数值后写进 `evaluate`；`inspect kind:center` 回读的是文本，只能作对照，不能当机器断言。
- 共角模型（鸟头定理）S_ADE/S_ABC=(AD·AE)/(AB·AC)，D/E 分别在角的两边上，只需一个公共角（或相等/互补角），不要求 DE∥BC；只有 DE∥BC 的相似特例才可用相似比平方。
- 比值是两维边比相乘 (AD/AB)·(AE/AC)，不是单条边比；分子分母配反或漏乘一项是本例最高频错误。
- 面积/比值写整数精确式（`6*4/2`、`2*1/2`、`1*6*4-12*2*1`），`evaluate expect` 核等式差为 0；先 collinear+distance 确认 D/E 落点，再核面积比。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 第四十八轮增量：角平分线定理与内分点面积比（BD/DC=AB/AC、等高 ⇒ S_ABD/S_ACD=BD/DC=AB/AC，共顶点到对边的高；别当中线/别套相似比平方）few-shot（2026-12-09）
> 承接第四十七轮 TODO②「下一候选：角平分线定理与内分点面积比」。
> 例52 覆盖角平分线定理长度比（从 B 作平分线 AD/DC=AB/BC），例68/69/70 覆盖等高/蝶翼/共角面积比，
> 均未把「角平分线分点 D 把对边分成两段、两小三角形等高 ⇒ S_ABD/S_ACD=BD/DC=AB/AC（内分点面积比=邻边比）」
> 做成范式。协议无原生 `angleBisector` op，`measure`/`verify` 无 `area`/`ratio` kind。本轮仅在 `ai/board-prompt.js`
> 例70 后纯追加例71，复用既有 op（point/polygon/segment/glider/midpoint/line/intersect/inspect center/
> verify kind:angle+collinear+distance+evaluate），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 155 | △ABC 中 A(0,0) B(6,0) C(6,8)，从 A 作∠BAC 平分线交 BC 于 D，核对 BD/DC 与两小三角形面积比 | 读快照 → `point` A/B/C → `polygon` tri → `segment` sAB/sAC → `glider` P(3,0)/Q(1.8,2.4) 距 A 等距 → `midpoint` M(2.4,1.2) → `line` bis:[A,M] → `line` lBC:[B,C] → `intersect` D of:[bis,lBC]（得 D(6,3)）→ `polygon` triABD/triACD → `inspect derive` 两条 center of:[A,B,D]/[A,C,D] 回读面积=9/15 → `verify angle` [B,A,D]/[D,A,C]≈26.565° → `verify collinear` [B,D,C] → `verify distance` AB=6/AC=10/BD=3/DC=5 → `verify evaluate` "3*10-5*6"=0、"3*6/2-9"=0、"5*6/2-15"=0、"9*10-15*6"=0、"9+15-24"=0 → message 说明内分点面积比=邻边比（等高模型） | ✅ | 编 `measure/verify kind:ratio/area`；把角平分线当中线取 D(6,4)；把面积比当相似比平方 (3/5)²；比值取 BC 两段自身比 3:5 而非邻边比 6:10；写 `kind:angleBisector`；D 心算写死 point；等距点 Q 坐标错；把 inspect 文本当机器断言 |
| 156 | 变式：等腰退化 AB=AC（D 为中点、两面积相等、比值=1）/ 换角顶点从 B 作平分线交 AC（比值 BA:BC=3:4）/ 外角平分线外分点落延长线 / 快照已有或滑动条驱动顶点 | 等腰时 D=BC 中点、两小面积相等、比值=1，角平分线与中线重合，别套 3/5；换 B 顶点比值用 BA:BC=6:8=3:4、E 落点按 AC 重算，别沿用 A 顶点 3/5；外分点在延长线上先 collinear+位置确认、比值带方向、别塞回边内；快照已有不重发 point，按回读坐标重算 D 与两面积、别沿用 9/15/24，端点移动用 expectRange 或先 measure 回读 | ✅ | 等腰仍套一般比值；换顶点沿用旧比；外分点塞回边内；沿旧坐标/expect；把角平分线与中线、内分与外分混为一谈 |

## TODO 交接更新（2026-12-09 第四十八轮）
1. [本轮已完成] 例71 角平分线定理与内分点面积比 few-shot + docs 用例 155/156（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：圆幂定理——相交弦 PA·PB=PC·PD / 割线 PA·PB=PC·PD / 切割线 PT²=PA·PB（按「读状态→规划→分步构造→verify 回读」范式，别编不存在的 kind）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第四十八轮追加）
- 例71（用例 155/156）：协议无原生 `angleBisector` op、`verify` 无 `kind:ratio`/`kind:area`；平分线靠「等距 glider + midpoint + line」构造，比值/面积靠 `evaluate` 交叉相乘断言，`inspect kind:center` 的「面积=…」是文本只作对照。
- 角平分线定理 BD/DC=AB/AC 取角顶点两邻边，不是底边两段自身比、不是相似比；内分点面积比 S_ABD/S_ACD=BD/DC=AB/AC 靠等高（共用顶点 A 到 BC 的高），两小三角形不相似、不可套相似比平方。
- 分点 D 一律 `intersect` 实求（D(6,3)），别心算写死 point，也别取成对边中点（只有 AB=AC 时角平分线才与中线重合）。
- 等腰/换顶点/外角平分线/快照已有等变式按「读状态→重算→verify 回读」处理，端点移动用 expectRange 或先 measure 回读。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第四十九轮增量：圆幂定理（相交弦 PA·PB=PC·PD / 割线 =PO²−r² / 切割线 PT²=PA·PB；别编 kind、别配对写反、别把交点写死 point、内外点幂符号别混、切线长≠PO−r）few-shot（2026-12-09）
> 承接第四十八轮 TODO②「下一候选：圆幂定理」。
> 例52/62/71 覆盖角平分线与比值/面积比，均未把「点 P 对圆的幂 PO²−r² 与相交弦 PA·PB=PC·PD /
> 割线同式 / 切割线 PT²=PA·PB」做成范式。协议无原生 `power`/`chord`/`tangent` op，`verify` 无
> `kind:power`。本轮仅在 `ai/board-prompt.js` 例71 后纯追加例72，复用既有 op
> （point/circle/line/intersect/segment/verify kind:oncircle+collinear+distance+evaluate），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 157 | 圆 O(0,0) 半径 5，弦 AB 为直径、弦 CD 过 P(3,0) 且 C(3,4)/D(3,−4)，画两弦并核对 PA·PB 与 PC·PD | 读快照 → `point` O(0,0) → `circle` c1 center:O radius:5 → `point` A(−5,0)/B(5,0)/C(3,4)/D(3,−4) → `line` lAB:[A,B] / lCD:[C,D] → `intersect` P of:[lAB,lCD] select:first（得 P(3,0)，别写死 point）→ `segment` sAB:[A,B] / sCD:[C,D] → `verify oncircle` A/B/C/D on c1 → `verify collinear` [A,P,B]/[C,P,D] → `verify distance` PA=8/PB=2/PC=4/PD=4 → `verify evaluate` "8*2-4*4"=0、"5*5-3*3-16"=0 → message 说明 PA·PB=PC·PD=r²−PO²=16 | ✅ | 编 `kind:power/chord/tangent`；交点 P 心算写死 point；配对写反（PA·PD）；端点不在圆上却直接算；内外点幂符号混；漏 collinear 确认 P 在两弦上；把 evaluate 文本当机器断言 |
| 158 | 变式：割线定理（圆外点 P(0,13)、r=5 ⇒ PA·PB=PC·PD=PO²−r²=144）/ 切割线 PT²=PA·PB（真 PT=12≠PO−r=8，切点靠 OP 为直径辅助圆实求，verify angle OTP=90°）/ 点 P 在圆上幂=0、圆内 r²−PO²、圆外 PO²−r² / 快照已有或半径滑动条驱动 | 割线：两割线端点由 intersect 实求，evaluate 核 PA·PB=PC·PD=PO²−r²，别写 r²−PO²；切割线：辅助圆求切点 T → verify angle OTP=90° + distance PT + evaluate PT²−PA·PB=0，别拿 PO−r 当切线长；圆上/内/外按幂符号 0 / r²−PO² / PO²−r² 分别处理；快照已有不重发 point，按回读坐标重算 P 与四段距离、别沿用 8/2/4/4/16，端点移动用 expectRange 或先 measure 回读 | ✅ | 圆外幂写成 r²−PO²；切线长写成 PO−r；切点不靠辅助圆实求而心算；内外符号混用；沿旧坐标/expect；把相交弦与割线/切割线前提混淆 |

## TODO 交接更新（2026-12-09 第四十九轮）
1. [本轮已完成] 例72 圆幂定理 few-shot + docs 用例 157/158（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：托勒密定理——圆内接四边形 AC·BD=AB·CD+BC·DA（按「读状态→规划→分步构造→verify 回读」范式，别编不存在的 kind）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂定理读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第四十九轮追加）
- 例72（用例 157/158）：协议无原生 `power`/`chord`/`tangent` op、`verify` 无 `kind:power`；交点靠 `intersect` 实求、乘积靠 `evaluate` 交叉相乘断言，`inspect`/`measure` 文本只作对照。
- 圆幂=PO²−r² 带符号：圆内取绝对值 r²−PO²（两弦段积为正）、圆外为正 PO²−r²、圆上为 0；相交弦与割线同为 PA·PB=PC·PD，切割线为 PT²=PA·PB。
- 交点 P 一律 `intersect` 实求（例72 得 P(3,0)），别心算写死 point；四端点先 `verify oncircle` 确认共圆、再 `verify collinear` 确认 P 在两弦/割线上。
- 切割线定理切点 T 靠「以 OP 为直径作辅助圆与原圆交点」实求，切线长 PT≠PO−r，须 `verify angle` OTP=90°；别把 PT 写成半径或 PO−r。
- 割线/切割线/快照已有/半径滑动条驱动等变式按「读状态→重算→verify 回读」处理，端点移动用 expectRange 或先 measure 回读。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第五十轮增量：托勒密定理（圆内接四边形 AC·BD=AB·CD+BC·DA；别编 kind、别把对角线当边、别把对边配成邻边）few-shot（2026-12-10）
> 承接第四十九轮 TODO②「下一候选：托勒密定理」。
> 例11/17/38/72 覆盖外接圆/切线/圆幂，均未把「圆内接四边形两对角线乘积 = 两组对边乘积之和」做成范式。
> 协议无原生 `ptolemy` op，`verify` 无 `kind:ptolemy`。本轮仅在 `ai/board-prompt.js` 例72 后纯追加例73，
> 复用既有 op（point/circle/polygon/segment/verify kind:oncircle+distance+evaluate），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 159 | 圆 O(3,4) 半径 5 上 A(0,0) B(6,0) C(6,8) D(0,8)，画圆内接四边形与两条对角线，核对 AC·BD 与 AB·CD+BC·DA | 读快照 → `point` O(3,4) → `circle` c1 center:O radius:5 → `point` A(0,0)/B(6,0)/C(6,8)/D(0,8) → `polygon` quad points:[A,B,C,D] → `segment` dAC:[A,C]/dBD:[B,D] → `verify oncircle` A/B/C/D on c1（定理前提）→ `verify distance` AB=6/CD=6/BC=8/DA=8/AC=10/BD=10 → `verify evaluate` "10*10-6*6-8*8"=0 → message 说明 AC·BD=100=AB·CD+BC·DA（矩形特例） | ✅ | 编 `kind:ptolemy`；把对角线 AC/BD 当边、对边配成邻边（AB·BC+CD·DA）；写成 AC+BD=AB+CD；漏 `oncircle` 验共圆前提；polygon 顺序交叉成蝴蝶结；六段长心算写死不 distance 回读 |
| 160 | 变式：一般圆内接四边形等腰梯形（O(0,0) r=5、A(−4,3)/B(4,3)/C(3,−4)/D(−3,−4)，AB=8/CD=6/BC=DA=5√2/AC=BD=7√2 ⇒ AC·BD=98=48+50）/ 换点顺序重配对边与对角线 / 快照已有或半径滑动条驱动 | 等腰梯形：先 oncircle 四点，六段 distance 回读（含根号），对角线相等且两腰相等时 `evaluate` 用平方值核 "98-8*6-50"=0（因 AC·BD=AC²、BC·DA=BC²），一般四边形须按回读六段交叉相乘、别乱化简；换顺序按新顺序重配两条对角线与两组对边，别沿用 6/8/10/100；快照已有不重发 point，按回读坐标重算六段与乘积并重核 oncircle，端点移动用 expectRange 或先 measure 回读 | ✅ | 一般四边形套等腰梯形平方化简；换顺序沿用旧配对；漏验共圆就套公式；四点共线/三点重合退化仍硬算；沿旧坐标/expect；把托勒密当相似/面积比 |

## TODO 交接更新（2026-12-10 第五十轮）
1. [本轮已完成] 例73 托勒密定理 few-shot + docs 用例 159/160（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：九点圆——三边中点/三垂足/垂心到顶点中点共圆、半径=R/2（按「读状态→规划→分步构造→verify 回读」范式，别编不存在的 kind）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂定理/托勒密定理读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第五十轮追加）
- 例73（用例 159/160）：协议无原生 `ptolemy` op、`verify` 无 `kind:ptolemy`；共圆靠 `oncircle` 验证、乘积靠 `evaluate` 整数交叉相乘，`inspect`/`measure` 文本只作对照。
- 托勒密定理 AC·BD=AB·CD+BC·DA 的前提是四点共圆；不共圆时公式不成立，必须先 `verify oncircle`，别跳过前提直接套公式。
- 六段长一律 `distance` 回读或 `inspect derive` 查，别心算写死；含根号时只有「对角线相等且两腰相等」（如等腰梯形）才可用平方值化简 evaluate，一般四边形须按实际回读长度交叉相乘。
- `polygon` 的 `points` 须按 A→B→C→D 绕圈顺序给出，交叉顺序会画成蝴蝶结并使对边配对错乱；对角线是 AC/BD。
- 换点顺序/快照已有/半径滑动条驱动等变式按「读状态→重算→verify 回读」处理，端点移动用 expectRange 或先 measure 回读。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第五十一轮增量：解三角形·余弦定理与正弦定理（a²=b²+c²−2bc·cosA、a/sinA=b/sinB=c/sinC=2R；别编 kind、别把 a 当邻边、别把 cos 符号写死、别 sin 当弧度）few-shot（2026-12-10）
> 说明：第五十轮 TODO 交接惯性写「下一候选：九点圆」，但例60 已覆盖九点圆、例57/73 已覆盖托勒密，照抄会重复劳动；本轮改取真正未覆盖的高频考点「解三角形·余弦定理/正弦定理」。
> 例11/38/57/60/72/73 覆盖外接圆/四心/九点圆/圆幂/托勒密，均未把「余弦定理求第三边 + 正弦定理对边比=2R」做成范式。
> 协议无原生 `cosineLaw`/`sineLaw` op，`verify` 无 `kind:cosine`/`kind:sine`。本轮仅在 `ai/board-prompt.js` 例73 后纯追加例74，
> 复用既有 op（point/polygon/inspect center/circle/verify kind:distance+angle+evaluate+oncircle），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 161 | 三角形 A(0,0) B(5,0) C(4,6.928)（c=AB=5、b=AC=8、a=BC=7、∠A=60°），画三角形与外接圆，核 a²=b²+c²−2bc·cosA 与三边对角之比相等 | 读快照 → `point` A(0,0)/B(5,0)/C(4,6.928) → `polygon` tri:[A,B,C] → `inspect` kind:center of:[A,B,C]（两阶段回读 O(2.5,3.175)/R=4.042）→ `point` O → `circle` circ center:O radius:4.042 → `verify distance` AB=5/AC=8/BC=7 → `verify angle` ∠A[B,A,C]=60/∠B[A,B,C]=81.787/∠C[A,C,B]=38.213 → `verify evaluate` "8^2+5^2-2*8*5*0.5-7^2"=0（余弦）→ `verify evaluate` "7*0.9897-8*0.8660"=0（a·sinB=b·sinA）与 "7*0.6186-5*0.8660"=0（a·sinC=c·sinA，正弦交叉相乘）→ `verify oncircle` A/B/C on circ → message 说明 a²=49、对边比≈8.083=2R | ✅ | 编 `kind:cosine`/`kind:sine`/`kind:law`；把 a 当∠A 邻边（应是 BC 对边）；余弦式 b·c 配错；sin(60) 当弧度算（应写数值 0.8660）；R 心算写进 radius 不 inspect；角顶点放错（应 ["B","A","C"]） |
| 162 | 变式：钝角三角形 ∠A=120°（cosA=−0.5，a²=b²+c²+bc）/ SSA 已知两边一对角二义性两解 / 快照已有或滑动条驱动 | 钝角：`evaluate` "b^2+c^2+bc-a^2"=0，sin120°=sin60°=0.8660 别写负、余弦项变加别写死减；SSA：外接圆与已知边交出两个 C 都要分别 verify 并在 message 说明两解，∠B≥90° 且 b≤c 时无解先报别硬画；快照已有不重发 point、按回读坐标重算三边与三角、别沿用 5/7/8/60/49，端点移动用 expectRange 或先 measure 回读，O/R 随点动重查 center | ✅ | 钝角 cos 符号写死成减；sin120° 写成负；SSA 漏第二解或无解硬画；沿旧坐标/expect；不重查 O/R；把正弦定理写成 a·sinA=b·sinB（交叉配错） |

## TODO 交接更新（2026-12-10 第五十一轮）
1. [本轮已完成] 例74 解三角形·余弦定理与正弦定理 few-shot + docs 用例 161/162（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：三角形面积三式 S=½ab·sinC=abc/(4R)=√[s(s−a)(s−b)(s−c)]（海伦公式与正弦面积式，靠 inspect center 回读面积 + evaluate 交叉验证，别编不存在的 kind）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂定理/托勒密定理/余弦定理与正弦定理读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第五十一轮追加）
- 例74（用例 161/162）：协议无原生 `cosineLaw`/`sineLaw` op、`verify` 无 `kind:cosine`/`kind:sine`；角靠 `verify angle` 核对、边靠 `distance` 回读、余弦/正弦等式靠 `evaluate` 交叉相乘，`inspect`/`measure` 文本只作对照。
- 余弦定理 a²=b²+c²−2bc·cosA 中 a/b/c 是∠A/∠B/∠C 的【对边】（a=BC、b=CA、c=AB），b·c 是∠A 的两邻边；钝角 cosA<0 时第二项变加，别写死减号。
- `evaluate` 里 sin/cos 只写数值（sin60°=0.8660、cos60°=0.5、sin81.787°=0.9897），JessieCode 按弧度算，`sin(60)` 会被当 60rad；要角度先 `verify angle` 回读再数值化。
- 正弦定理 a/sinA=b/sinB=c/sinC=2R 用交叉相乘 a·sinB=b·sinA 避开除法近似；R 由 `inspect center` 回读、别心算写进 `radius`。
- SSA（两边一对角）有二义性：可能有两解、一解或无解，须按外接圆交点分别 verify 或先报无解，别默认唯一解硬画。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第五十二轮增量：三角形面积三式（S=½ab·sinC=abc/(4R)=√[s(s−a)(s−b)(s−c)]；别编 kind、别把 s 写表达式、钝角 sin 别写负、R 别心算）few-shot（2026-12-10）
> 承接第五十一轮 TODO②「三角形面积三式」。
> 例61 只用 r_a=S/(s−a) 旁切圆、例66/68/69/70 回读面积做比值、例74 覆盖余弦/正弦定理，
> 均未把「正弦面积式 + 外接圆半径式 + 海伦公式」三式互校做成范式。
> 协议无原生 `area`/`heron` op，`verify` 无 `kind:area`/`kind:heron`。本轮仅在 `ai/board-prompt.js` 例74 后纯追加例75，
> 复用既有 op（point/polygon/inspect center/circle/verify kind:distance+angle+evaluate+oncircle），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 163 | 三角形 A(0,0) B(5,0) C(4,6.928)（a=BC=7、b=CA=8、c=AB=5、∠A=60°、R≈4.042、面积≈17.32），画三角形与外接圆，用正弦面积式、外接圆半径式、海伦公式三式交叉核对面积 | 读快照 → `point` A(0,0)/B(5,0)/C(4,6.928) → `polygon` tri:[A,B,C] → `inspect` kind:center of:[A,B,C]（回读 O(2.5,3.175)/R=4.042/面积=17.32）→ `point` O → `circle` circ center:O radius:4.042 → `verify distance` AB=5/AC=8/BC=7 → `verify angle` ∠A[B,A,C]=60 → `verify evaluate` "0.5*8*5*0.8660-17.32"=0（正弦面积）→ `verify evaluate` "17.32*4*4.042-5*8*7"=0（4R·S=abc 交叉相乘）→ `verify evaluate` "10*5*2*3-17.32^2"=0（海伦 s(s−a)(s−b)(s−c)=S²）→ `verify oncircle` A/B/C on circ → message 说明三式均得 S≈17.32 | ✅ | 编 `kind:area`/`kind:heron`；s 写成 "(a+b+c)/2" 表达式；sin(60) 当弧度；R 心算写进 radius；abc/(4R) 写成除法近似或 abc·R/4；海伦开根号进 evaluate |
| 164 | 变式：钝角三角形 A(0,0) B(5,0) C(−3,4)（c=5、b=5、a=√80≈8.944、∠A≈126.87°、sinA=0.8、S=10）/ 三点共线退化面积=0 / 快照已有或滑动条驱动 | 钝角：先 `verify angle` 回读 ∠A≈126.87°，正弦面积写 "0.5*5*5*0.8-10"=0——钝角 sin 仍为正别写负；s≈9.472 数值化，`evaluate` "9.4721*4.4721*4.4721*0.5281-100"=0，R≈5.59 由 `inspect center` 回读别心算；退化：三点共线 S=0 先报退化别硬套海伦；快照已有不重发 point，按回读坐标重算 a/b/c/s/S/R，别沿用 5/7/8/10/17.32；端点移动用 expectRange 或先 measure 回读，O/R 随点动重查 center；面积回读两位小数，evaluate tol 放宽 0.05~0.5 | ✅ | 钝角 sin 写负；s/R 沿用旧值或心算；退化仍套公式；evaluate 用 0.001 过严 tol；把海伦 S² 与 S 直接比；把 evaluate 文本当机器读数 |

## TODO 交接更新（2026-12-10 第五十二轮）
1. [本轮已完成] 例75 三角形面积三式 few-shot + docs 用例 163/164（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：内切圆半径 r=S/s 与面积/周长关系——用 inspect center 回读内心与面积、evaluate 交叉验证 r·s=S（别编 kind:inradius、别把 r 写成旁切圆 r_a）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂定理/托勒密定理/余弦定理与正弦定理/三角形面积三式读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第五十二轮追加）
- 例75（用例 163/164）：协议无原生 `area`/`heron` op、`verify` 无 `kind:area`/`kind:heron`；面积由 `inspect center` 回读、三式由 `evaluate` 交叉验证，文本只作对照。
- 半周长 s=(a+b+c)/2 与各边须先算成数值再写进 `expr`，别把表达式或 id 塞进 evaluate。
- 正弦面积 S=½bc·sinA 的夹角是 b、c 的公共顶点；钝角 sin 仍为正；sin/cos 只写数值，JessieCode 按弧度算。
- S=abc/(4R) 用交叉相乘 4R·S=abc，R 由 `inspect center` 回读、别心算写进 radius。
- 海伦用 S²=s(s−a)(s−b)(s−c) 平方形式，与回读面积比较时把 S 也平方；面积回读两位小数，evaluate tol 放宽 0.05~0.5。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第五十三轮增量：一般三角形内切圆 r=S/s 与面积/周长关系（r·s=S；别编 kind:inradius、s 别写周长、r 别写成旁切圆 r_a、切点别取中点）few-shot（2026-12-10）
> 承接第五十二轮 TODO②「内切圆半径 r=S/s 与面积/周长关系」。
> 例58 只覆盖直角三角形 r=(a+b−c)/2、例61 覆盖旁切圆 r_a=S/(s−a)，
> 均未把「一般三角形靠 `inspect center` 回读内心与面积、`evaluate` 交叉验证 r·s=S」做成范式。
> 协议无原生 `inradius` op，`verify` 无 `kind:inradius`。本轮仅在 `ai/board-prompt.js` 例75 后纯追加例76，
> 复用既有 op（point/polygon/inspect center/circle/line/perpendicular/intersect/segment/
> verify kind:distance+oncircle+perpendicular+evaluate），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 165 | 一般三角形 A(0,0) B(15,0) C(8.4,11.2)（a=BC=13、b=CA=14、c=AB=15、周长 42、半周长 s=21、面积 S=84、内心 I(8,4)、r=4），画内切圆并用面积与半周长验证 r=S/s | 读快照 → `point` A/B/C → `polygon` tri:[A,B,C] → `inspect` kind:center of:[A,B,C]（回读 I(8,4)/r=4/面积=84）→ `point` I(8,4) → `circle` inc center:I radius:4 → `line` lAB through:[A,B] → `perpendicular` mAB of:lAB through:I → `intersect` F of:[lAB,mAB] → `segment` IF → `verify distance` BC=13/CA=14/AB=15 → `verify evaluate` "13+14+15-42"=0（周长）→ "42/2-21"=0（s）→ "4*21-84"=0（r·s=S）→ "84/21-4"=0（r=S/s）→ `verify distance` I-F=4 → `verify oncircle` F on inc → `verify perpendicular` IF⊥AB → message 说明 r=S/s=4 | ✅ | 编 `kind:inradius`；s 写成周长 42 得 r=2；r 写成旁切圆 r_a=10.5 或外接圆 R=8.125；切点取 AB 中点 (7.5,0)；心算内心写死 point；evaluate 塞表达式 |
| 166 | 变式：非整数三角形 A(0,0) B(7,0) C(2,5)（a≈7.0711、b≈5.3852、c=7、s≈9.7281、S=17.5、r≈1.7989）/ 三点共线退化 r=0 / 快照已有或顶点被滑动条驱动 | 非整数：先 `inspect center` 回读 I(2.657,1.7989)/r=1.7989/面积=17.5，`circle` radius 写数值 1.7989，`verify evaluate` "1.7989*9.7281-17.5"=0，tol 放宽 0.05；退化：共线 S=0/r=0 先报退化别画半径为 0 的圆；快照已有不重发 point/polygon，按回读坐标重算 a/b/c/s；顶点移动用 expectRange 或先 measure 回读，I/r/面积随点动重查 center | ✅ | r 沿用 4/21/84 旧值；radius 写 "S/s" 表达式；退化套 r=S/s；切点沿用旧坐标；把 r_a 当 r |

## TODO 交接更新（2026-12-10 第五十三轮）
1. [本轮已完成] 例76 一般三角形内切圆 r=S/s 与面积/周长关系 few-shot + docs 用例 165/166（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：三角形内切圆切点分线段长关系——同一顶点引出的两条切线长相等、顶点到两切点距离 = s−对边，由 inspect center 回读边长数值化 + distance 回读切点段交叉验证。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂定理/托勒密定理/余弦定理与正弦定理/三角形面积三式/一般三角形内切圆 r=S/s 读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第五十三轮追加）
- 例76（用例 165/166）：协议无原生 `inradius` op、`verify` 无 `kind:inradius`；内心 I 与 r 由 `inspect center` 回读、`r·s=S` 由 `evaluate` 交叉验证，文本只作对照。
- 半周长 `s=(a+b+c)/2` 是周长的一半，别把周长当 s；`r=(a+b−c)/2` 只对直角三角形成立（例58），一般三角形一律 `r=S/s`。
- `r_a=S/(s−a)` 是旁切圆半径（本例 10.5），与内切圆 r=4 不同；外接圆 R=8.125 也不是 r。
- 切点是内心到边的垂足，须 `perpendicular`+`intersect` 实求；AB 上切点 (8,0) ≠ AB 中点 (7.5,0)。
- `evaluate` 里周长/s/r/S 均写数值，面积回读两位小数，tol 用 0.05 别用 0.001；非整数变式用回读值并放宽 tol。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第五十四轮增量：切线长定理·内切圆切点分线段长（同一顶点两切线相等、顶点到切点 = s−对边；别编 kind:tangent、别把顶点配到对边切点、s 别写周长、切点别取中点/写死坐标）few-shot（2026-12-11）
> 承接第五十三轮 TODO②「三角形内切圆切点分线段长关系」。
> 例76 只覆盖 r=S/s 与单个切点 F、例58/61 覆盖旁切圆与 r_a，
> 均未把「同一顶点两条切线相等 + 顶点到切点距离 = s−对边」做成范式。
> 协议无原生 `tangent` op，`verify` 无 `kind:tangent`。本轮仅在 `ai/board-prompt.js` 例76 后纯追加例77，
> 复用既有 op（point/polygon/inspect center/circle/line/perpendicular/intersect/segment/
> verify kind:distance+oncircle+perpendicular+evaluate），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 167 | 三角形 A(0,0) B(15,0) C(8.4,11.2)（a=BC=13、b=CA=14、c=AB=15、s=21、S=84、内心 I(8,4)、r=4），画内切圆与三个切点 D/E/F，验证从每个顶点引出的两条切线长相等且等于 s−对边 | 读快照 → `point` A/B/C → `polygon` tri:[A,B,C] → `inspect` kind:center of:[A,B,C]（回读 I(8,4)/r=4/面积=84）→ `point` I(8,4) → `circle` inc center:I radius:4 → `line` lAB/lBC/lCA → `perpendicular` mAB/mBC/mCA of 各边 through:I → `intersect` F of:[lAB,mAB] / D of:[lBC,mBC] / E of:[lCA,mCA] → `segment` IF/ID/IE → `verify distance` AF=8/AE=8（A 两切线=s−a）→ BF=7/BD=7（B=s−b）→ CD=6/CE=6（C=s−c）→ `verify oncircle` F/D/E on inc → `verify perpendicular` IF⊥AB/ID⊥BC/IE⊥CA → `verify evaluate` "21-13-8"=0 / "21-14-7"=0 / "21-15-6"=0（s−对边）→ "8+7-15"=0 / "7+6-13"=0 / "6+8-14"=0（拼边守恒）→ message 说明三组两切线相等且等于 s−对边 | ✅ | 编 `kind:tangent`；把顶点 A 配到对边 BC 的切点 D；s 写成周长 42 得三段翻倍；切点取边中点（F(8,0)≠(7.5,0)）；心算 D/E 坐标写死 point；evaluate 塞 "(b+c−a)/2" 表达式 |
| 168 | 变式：非整数三角形 A(0,0) B(7,0) C(2,5)（a≈7.0711、b≈5.3852、c=7、s≈9.7281、S=17.5、r≈1.7989）/ 等腰或快照已有或滑动条驱动 / 直角三角形直角顶点切线长 = r | 非整数：先 `inspect center` 回读 I≈(2.657,1.7989)/r≈1.7989/面积=17.5，切点 D/E 非整数一律 `perpendicular`+`intersect` 实求，`distance` 回读 4 位小数，`evaluate` "9.7281-7.0711-2.6570"=0，tol 放宽 0.05，别沿用 8/7/6/21；等腰：s−b=s−c 别把 s−a 与 s−b 写反，等边三段都等于半边长；快照已有不重发 point/polygon，按回读坐标重算 a/b/c/s；直角顶点 C 的两切线 CE=CD=s−c=r，别把 r 当斜边顶点切线长 | ✅ | s−a/s−b/s−c 配对错；s 沿用 21；切点沿用旧坐标或写死 point；等腰退化套错；把 r 配给斜边顶点；tol 用 0.001 过严 |

## TODO 交接更新（2026-12-11 第五十四轮）
1. [本轮已完成] 例77 切线长定理·内切圆切点分线段长 few-shot + docs 用例 167/168（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：欧拉线比值——重心 G/外心 O/垂心 H 由 inspect center 回读，collinear 验三点共线 + distance 交叉验证 OG:GH=1:2（别编 kind:euler、别心算 G/O/H 坐标写死 point）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂定理/托勒密定理/余弦定理与正弦定理/三角形面积三式/一般三角形内切圆 r=S/s/切线长定理读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第五十四轮追加）
- 例77（用例 167/168）：协议无原生 `tangent` op、`verify` 无 `kind:tangent`；三段切线长靠 `inspect center` 回读边长算 s + `distance` 回读六个切点段 + `evaluate` 交叉验证，文本只作对照。
- 顶点—切点配对：顶点 A 的两切线落在邻边 AB、AC（F、E）上，长度 s−a（a 是 A 的对边）；别把 A 配到对边 BC 上的 D。
- `s=(a+b+c)/2=21` 是半周长，不是周长 42；写成 42 会让三段切线长整体翻倍。
- 切点是内心到边的垂足，须 `perpendicular`+`intersect` 实求；F(8,0)≠AB 中点(7.5,0)，D/E 非整数别写死坐标。
- 三组「两切线相等」+ 三式「s−对边」+ 三式「拼边守恒」互相印证；`evaluate` 全写数值，面积/半径回读两位小数，tol 用 0.05。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第五十五轮增量：九点圆半径恒等式与欧拉线交叉验证（N=OH 中点、r_N=R/2=OH/4；O-G-H 共线且 GH=2·OG；别编 kind:ninepoint、圆心取 G、半径写 R、高足当中点）few-shot（2026-12-11）
> 复核上一轮 TODO②「欧拉线比值」发现例59 已覆盖 OG:GH=1:2、例60 已覆盖九点圆但仅抽三点。
> 本轮不重复造轮子：例78 在例60 之上补「九点逐一 oncircle + r_N=R/2=OH/4 双算 + 欧拉线共线与 1:2 比值」闭环。
> 协议无原生 `ninepoint` op、`verify` 无 `kind:ninepoint`/`kind:ratio`。仅在 `ai/board-prompt.js` 例77 后纯追加例78，
> 复用既有 op（point/polygon/inspect center/midpoint/line/perpendicular/intersect/circle/
> verify kind:oncircle+distance+collinear+evaluate），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 169 | 三角形 A(0,0) B(6,0) C(7,2.5)，画九点圆与欧拉线，验证九个特征点共圆、半径 = 外接圆半径的一半，并核对 OG:GH=1:2 | 读快照 → `point` A/B/C → `polygon` tri:[A,B,C] → `inspect` kind:center of:[A,B,C]（回读 O(3,2.65)/R=4.003/G(4.333,0.833)/H(7,-2.8)）→ `point` O/G/H → `midpoint` N of:[O,H] → `circle` nine center:N radius:2.0015 → `line` euler through:[O,H] → `midpoint` Mab/Mbc/Mca → `line` lAB/lBC/lCA + `perpendicular` pA/pB/pC + `intersect` F_ab/F_bc/F_ca → `midpoint` E_HA/E_HB/E_HC → 9× `verify oncircle` 九点 on nine → `verify distance` N-Mab=2.0015 / O-N=3.3802 / OG=2.2535 / GH=4.5069 / OH=6.7604 → `verify collinear` O/G/H → `verify evaluate` "4.003-2*2.0015"=0 / "6.7604-4*2.0015"=0 / "4.5069-2*2.2535"=0 → message 说明九点共圆、r_N=R/2、GH=2OG | ✅ | 编 `kind:ninepoint`；圆心取 G；半径写 R 或 "R/2" 表达式；高足取边中点；垂心到顶点中点写成顶点到对边中点；九点只抽三点；expect 沿用旧值 |
| 170 | 变式：快照已有或顶点被滑动条驱动 / 直角三角形高足与直角顶点重合 / 等腰或等边退化 / 收到【自检回读】后修正 | 快照已有不重发 point/polygon，先 `inspect center` 回读 O/G/H/R，按回读值落点与 circle，N 仍用 `midpoint of:[O,H]`，expect 全按回读重算；直角：垂心=直角顶点，高足可能重合，message 如实说明，r_N=R/2 仍成立；等腰：O/G/H 在对称轴上仍共线；等边：O=G=H、OH=0，欧拉线比值无意义，不写 GH−2OG；滑动条驱动：expect 用回读值或 expectRange，不写死 2.0015/6.7604；自检回读按例6 只重发偏差项，不 clear 整板 | ✅ | 沿用 2.0015/4.003/6.7604 旧值；等边硬套 GH−2OG；直角重合点误判漏点；把 O-G-H 写反成 G-O-H；收到回读重画整板 |

## TODO 交接更新（2026-12-11 第五十五轮）
1. [本轮已完成] 例78 九点圆半径恒等式与欧拉线交叉验证 few-shot + docs 用例 169/170（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：三角形旁切圆与面积分割——例61 只算 r_a=S/(s−a)，下一轮把旁切圆与三边延长线、三块有向面积分割 S=r_a(−a+b+c)/2 做成范式；若旁切圆已充分则取「两点间距离公式的坐标差 evaluate 交叉验证」等尚未覆盖的高频考点。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂定理/托勒密定理/余弦定理与正弦定理/三角形面积三式/一般三角形内切圆 r=S/s/切线长定理/九点圆半径恒等式读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第五十五轮追加）
- 例78（用例 169/170）：协议无原生 `ninepoint`/`ninepointcircle` op、`verify` 无 `kind:ninepoint`/`kind:ratio`；九点圆靠 `midpoint`+`circle` 构造、半径恒等式靠 `evaluate` 交叉验证，文本只作对照。
- `N=midpoint(O,H)` 是九点圆圆心，不是重心 `G`；半径 `r_N=R/2=OH/4` 必须先算成数值写进 `circle.radius`，不写表达式。
- 九点是三边中点 / 三条高足 / 垂心到三顶点的中点三类各三；高足用 `perpendicular`+`intersect` 实求，别取边中点。
- 例60 仅抽三点核验，本例九点逐一 `oncircle`；欧拉线用 `line through:[O,H]`，`O/G/H` 共线用 `verify kind:collinear`，比值靠两段 `distance` + `evaluate`。
- 圆心/半径/高足依赖回读值时遵守两阶段：第 1 轮只 `inspect`，第 2 轮再落点落圆；`expect` 全写数值，别塞 id 或表达式。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第五十六轮增量：圆周角定理（直径所对圆周角=90°、同弧圆周角相等、圆心角=2×圆周角；别把顶点放圆心、别异侧配同弧、直径端点别不共线）few-shot（2026-12-11）
> 承接第五十五轮 TODO② 的备选分支「尚未覆盖的高频考点」——圆周角定理。
> 此前例11/38/50 覆盖外接圆与圆心位置、例56 覆盖圆内接四边形对角互补、例57/73 覆盖托勒密，
> 均未把「直径所对圆周角为直角 + 同弧圆周角相等 + 圆心角=2×圆周角」做成可回读闭环的范式。
> 协议无原生 `circleAngle`/`inscribedAngle` op，`verify` 无 `kind:inscribed`。本轮仅在 `ai/board-prompt.js` 例78 后纯追加例79，
> 复用既有 op（point/circle/segment/angle/verify kind:angle+collinear+oncircle+evaluate），
> `js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 171 | 圆 O(0,0) 半径 3，A(-3,0) B(3,0) 是直径两端，C(0,3) 在圆上，画圆与圆周角 ∠ACB、∠ABC，验证直径所对圆周角是直角、同弧 AB 所对两圆周角相等、圆周角等于同弧 AC 所对圆心角的一半 | 读快照 → `point` O(0,0) → `circle` c1 center:O radius:3 → `point` A(-3,0)/B(3,0)/C(0,3)/D(0,-3) → `segment` AB/AC/BC/AD/BD → `angle` angACB points:[A,C,B]（顶点放中间）→ `verify collinear` A/O/B（AB 过圆心即直径）→ `verify oncircle` C/D on c1（圆周角顶点在圆上）→ `verify angle` ∠ACB=90° / ∠ADB=90° → `verify evaluate` "90-90"=0（同弧两圆周角相等）→ `verify angle` ∠ABC=45°（对弧 AC）/ ∠AOC=90°（O 为顶点对同弧 AC）→ `verify evaluate` "90-2*45"=0（圆心角=2×圆周角）→ message 说明直径所对圆周角为直角、同弧圆周角相等、圆心角是圆周角两倍 | ✅ | 把圆周角顶点放到圆心 O（写成 ∠AOB）；圆上点 C/D 没先 `verify oncircle`；直径端点 A/O/B 不共线还套 90°；同弧圆周角取弦异侧两点误配相等（应互补 180°）；圆心角与圆周角配到不同弧；`angle.points` 顶点没放中间；`evaluate` 塞 id 或 "2×∠ABC" 表达式 |
| 172 | 变式：快照已有圆/直径端点 / 一般弦非直径 / 滑动条驱动端点 / 收到【自检回读】后修正 | 快照已有不重发 O/c1/A/B，先读坐标确认 A/O/B 仍共线、C/D 在圆上，只补圆周上点与 segment/angle/verify，expect 按回读重算别沿用 3/45/90；一般弦不过圆心时 ∠ACB 不一定是 90°，别套直角断言，只保留「同弧两圆周角相等」与「圆心角=2×圆周角」，角度用 `inspect kind:angle` 回读后再写 expect；滑动条驱动时 collinear/oncircle/angle 恒成立但数值变，expect 用回读值或 expectRange，别写死 45/90；自检回读按例6 只重发偏差项，不 clear 整板 | ✅ | 一般弦硬套 90°；沿用 45/90 旧值；异侧配同弧相等；圆心角顶点写成圆周上点；滑动条驱动写死角度；收到回读重画整板 |

## TODO 交接更新（2026-12-11 第五十六轮）
1. [本轮已完成] 例79 圆周角定理 few-shot + docs 用例 171/172（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：垂径定理——垂直于弦的直径平分弦且平分弦所对两弧，用 perpendicular+intersect 实求弦中点 M + verify distance AM=BM、oncircle 弧端点；若垂径已充分则取「两点间距离公式的坐标差 evaluate 交叉验证」等尚未覆盖的高频考点。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂定理/托勒密定理/余弦定理与正弦定理/三角形面积三式/一般三角形内切圆 r=S/s/切线长定理/九点圆半径恒等式/圆周角定理读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第五十六轮追加）
- 例79（用例 171/172）：协议无原生 `circleAngle`/`inscribedAngle` op、`verify` 无 `kind:inscribed`；圆周角靠 `angle` 命令标（顶点放中间）、`verify kind:angle` 回读度数，相等/倍数靠 `evaluate` 交叉验证，文本只作对照。
- 套「直径所对圆周角=90°」前必须先 `verify collinear(A,O,B)` 与 `verify oncircle(C,c1)`：直径端点须共线过圆心、圆周角顶点须在圆上（圆心不是圆周角顶点，∠AOB 是圆心角不是圆周角）。
- 同弧圆周角相等要在弦的同一侧取点，异侧两角互补（和为 180°）别误配相等；圆心角=2×圆周角要求两者对同一段弧。
- `evaluate` 写数值表达式（"90-90"=0、"90-2*45"=0），别塞 id 或 "2×∠ABC"；角 verify 的 tol 用 0.5（度），共线/oncircle 用 0.05。
- 两阶段回读依赖数值时第 1 轮只 `inspect`、第 2 轮再落点；`expect` 全写数值别塞表达式；收到【自检回读】按例6 只重发偏差项，不 clear 整板。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第五十七轮增量：垂径定理（垂直弦的直径平分弦且平分两弧；别心算 M、别把弦中点当弧中点、直径端点先 oncircle）few-shot（2026-12-12）
> 承接第五十六轮 TODO②「垂径定理」。
> 此前例11/38/50 覆盖外接圆与圆心位置、例17 覆盖切线、例72/73 覆盖圆幂与托勒密、例79 覆盖圆周角，
> 均未把「过圆心垂直于弦的直径平分弦 + 平分弦所对两弧」做成可回读闭环的范式。
> 协议无原生 `perpendicularBisector`/`chord`/`arc` op，`verify` 无 `kind:arc`。本轮仅在 `ai/board-prompt.js` 例79 后纯追加例80，
> 复用既有 op（point/circle/line/segment/perpendicular/intersect/verify），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 173 | 圆 O(0,0) 半径 5，A(-4,3) B(4,3) 是一条水平弦。过圆心 O 作垂直于弦 AB 的直径，交弦于 M，交圆于 P/Q。验证垂径定理：M 平分弦 AM=BM，直径两端 P/Q 分别平分弦所对的劣弧与优弧 | 读快照 → `point` O(0,0) → `circle` c1 center:O radius:5 → `point` A(-4,3)/B(4,3) → `segment` AB → `line` lAB through:[A,B] → `perpendicular` m of:lAB through:O → `intersect` M of:[lAB,m] → `intersect` P/Q of:[m,c1] select:top/bottom → `segment` PQ/AP/PB → `verify oncircle` A/B/P/Q on c1（前提：AB 是弦、P/Q 在圆上）→ `verify collinear` A/M/B（M 在弦上）与 P/O/Q（直径过圆心）→ `verify perpendicular` P/O/A/B（PQ⊥AB）→ `verify distance` OM=3 / AM=4 / BM=4 → `verify evaluate` "4-4"=0（平分弦）、"3*3+4*4-5*5"=0（勾股）→ `verify distance` AP=PB=4.4721 → `verify evaluate` "4.4721-4.4721"=0（等弦平分弧）→ `verify angle` ∠AOP=∠POB=53.13° → `verify evaluate` "53.13-53.13"=0（等圆心角）→ `verify online` P/Q on m → message 说明垂径平分弦与两弧 | ✅ | 把弦中点 M 当圆心或心算写死 point（应 perpendicular+intersect 实求）；P/Q 心算写死 (0,5)/(0,-5) 而不 intersect+oncircle；把 AB 中点当弧中点；直径 PQ 不过圆心 O；A/B 不在圆上还套垂径定理；弧平分只写文本不 evaluate；evaluate 塞 id 或 "AM−BM" 表达式 |
| 174 | 变式：快照已有圆/弦端点 / 斜弦非水平 / 弦是直径或退化 / 滑动条驱动端点 / 收到【自检回读】后修正 | 快照已有不重发 O/c1/A/B，先读坐标确认 A/B 仍在圆上、O 仍是圆心，只补 line/perpendicular/intersect/segment/verify，expect 按回读重算别沿用 3/4/5/4.4721/53.13；斜弦时垂线不再是 y 轴，必须 perpendicular+intersect 实求 M/P/Q，勾股 OM²+AM²=OA² 恒等照用；弦过圆心时 M=O、AM=BM=r 仍成立但垂直平分退化，A=B 或 A/B 不在圆上先报退化/前提不成立；滑动条驱动时 oncircle/collinear/perpendicular/online 恒成立但数值变，expect 用回读值或 expectRange，两阶段第 1 轮只 inspect 第 2 轮再落 evaluate；自检回读按例6 只重发偏差项，不 clear 整板 | ✅ | 斜弦心算 M 写死坐标；把 AB 中点当弧中点；沿用 4/4.4721/53.13 旧值；退化构型硬套定理；收到回读重画整板 |

## TODO 交接更新（2026-12-12 第五十七轮）
1. [本轮已完成] 例80 垂径定理 few-shot + docs 用例 173/174（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：三角形旁切圆与三边延长线——例61 只算 r_a=S/(s−a)，下一轮把旁切圆与三边延长线、三块有向面积分割 S=r_a(−a+b+c)/2 做成范式；若旁切圆已充分则取「两点间距离公式的坐标差 evaluate 交叉验证」等尚未覆盖的高频考点。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂定理/托勒密定理/余弦定理与正弦定理/三角形面积三式/一般三角形内切圆 r=S/s/切线长定理/九点圆半径恒等式/圆周角定理/垂径定理读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第五十七轮追加）
- 例80（用例 173/174）：协议无原生 `perpendicularBisector`/`chord`/`arc` op、`verify` 无 `kind:arc`；垂径靠 `point` O + `line` lAB + `perpendicular` m + `intersect` M/P/Q + `circle` 构造，弧平分靠「等弦/等圆心角」折算 `evaluate` 数值断言，文本只作对照。
- `M=intersect(lAB,m)` 是过圆心垂直弦的直线与弦的交点，必须 `perpendicular`+`intersect` 实求，别取 AB 中点写死 `point`（斜弦或端点变动时心算必错）；`P/Q` 同理必须 `intersect select:top/bottom` 实求 + `verify oncircle`。
- 套垂径结论前先 `verify oncircle(A/B,c1)`、`verify collinear(A,M,B)`、`verify collinear(P,O,Q)`、`verify perpendicular(P,O,A/B)` 四个前提：A/B 在圆上才是弦、PQ 过圆心垂直弦才是垂径；A=B 或 A/B 不在圆上先报退化/前提不成立。
- 平分弦写 `verify distance` AM=BM + `evaluate "4-4"=0`；平分弧写 `verify distance` AP=PB 与 `verify angle` ∠AOP=∠POB 两条独立判据，Q 对优弧用 `verify online` Q on m + oncircle 核；别只验一个弧中点。
- 3-4-5 范式中 `4.4721` 是 √20 的 4 位近似、`53.13°` 是 arccos(0.6) 的两位近似，`tol` 用 0.05/0.5 别用 0.001；`evaluate` 写数值表达式别塞 id 或 "AM−BM"。
- 两阶段回读依赖数值时第 1 轮只 `inspect`、第 2 轮再落 evaluate；`expect` 全写数值；收到【自检回读】按例6 只重发偏差项，不 clear 整板。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第五十八轮增量：弦切角定理（弦切角 = 所夹弧所对圆周角 = ½圆心角；先核切线⊥半径前提、顶点别写圆心、evaluate 别塞 id）few-shot（2026-12-12）
> 承接第五十七轮 TODO②，但先做「避免重复劳动」核查：惯性候选「三角形旁切圆与三边延长线」已由例61（旁心/旁切圆 r_a=S/(s−a)）、例77（切线长定理）充分覆盖，照抄会重复。
> grep 全库确认 2D（例1-80）与 3D（D1-D68）均未覆盖「弦切角定理」这一高频核心考点，故本轮改取例81。
> 协议无原生 `tangent` op、`verify` 无 `kind:arc`（`arc` 命令仅画弧、不参与弦切角判定）。本轮仅在 `ai/board-prompt.js` 例80 后纯追加例81，
> 复用既有 op（point/circle/line/segment/perpendicular/angle/verify），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 175 | 圆 O(0,0) 半径 5，A(5,0) 是圆上一点，过 A 作圆的切线 lTan；圆上另取 B(3,4)、C(-3,4)，连弦 AB、CA、CB，切线上取 T(5,4)。验证弦切角 ∠TAB = 圆周角 ∠ACB = ½圆心角 ∠AOB | 读快照 → `point` O(0,0) → `circle` c1 center:O radius:5 → `point` A(5,0)/B(3,4)/C(-3,4) → `line` lOA through:[O,A] → `perpendicular` lTan of:lOA through:A（切线实求，别心算 x=5）→ `point` T(5,4) → `segment` OA/AB/AC/BC → `angle` angT points:[T,A,B]、angC points:[A,C,B]（顶点放中间）→ `verify oncircle` A/B/C on c1 → `verify perpendicular` of:[O,A,A,T]（切线⊥半径）→ `verify online` T on lTan → `verify distance` OA=5 → `verify angle` ∠TAB=26.5651°/∠ACB=26.5651°/∠AOB=53.1301° → `verify evaluate` "26.5651-26.5651"=0、"2*26.5651-53.1301"=0 → message 说明弦切角=同弧圆周角=½圆心角 | ✅ | 把弦切角顶点写到圆心 O（应写切点 A）；把圆心角 53.1301° 当弦切角；切线心算画成 x=5 而不 perpendicular 实求；T 落在圆上（应 online lTan）；把切点 A 与弦端点 B/C 混淆；A/B/C 不共圆还套定理；`evaluate` 塞 id 或 "∠TAB−∠ACB"；`angle.points` 顶点没放中间 |
| 176 | 变式：快照已有圆/切点 / 切点不在 x 轴（斜半径）/ 切点或弦端点混淆 / 滑动条驱动端点 / 收到【自检回读】后修正 | 快照已有不重发 O/c1/A/B/C，先读坐标确认 A/B/C 仍共圆、A 仍是切点，只补 line/perpendicular/point/angle/verify，expect 按回读重算别沿用 5/26.5651/53.1301；斜半径时切线不再是 x=常数，必须 perpendicular of:lOA through:A 实求 + perpendicular(O,A,A,T)+online(T,lTan) 核真切线再套定理；T 落圆上或 A/B/C 不共圆先报前提不成立不 clear；滑动条驱动时 oncircle/perpendicular 恒成立但角度变，expect 用回读值或 expectRange，两阶段第 1 轮只 inspect 第 2 轮再落 evaluate；自检回读按例6 只重发偏差项，不 clear 整板 | ✅ | 沿用 26.5651/53.1301 旧值；斜半径心算切线为 x=常数；切点写到圆心；T 落圆上不核 online；退化构型硬套定理；收到回读重画整板 |

## TODO 交接更新（2026-12-12 第五十八轮）
1. [本轮已完成] 例81 弦切角定理 few-shot + docs 用例 175/176（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：割线定理外点版（PA·PB=PC·PD，例72 已有相交弦内点版，补外点数值范式）或圆内接四边形外角=内对角；动手前先 grep 确认未被 2D/3D 覆盖，别照抄 TODO 惯性候选（本轮已因例61/77 覆盖旁切圆而改道）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂/余弦正弦定理/三角形面积三式/内切圆 r=S/s/切线长/九点圆半径恒等式/圆周角/垂径/弦切角读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第五十八轮追加）
- 例81（用例 175/176）：协议无原生 `tangent` op、`verify` 无 `kind:arc`（`arc` 命令仅画弧、不参与弦切角判定）；切线靠 `line` lOA + `perpendicular` lTan through:A 构造，弦切角/圆周角靠 `angle`（顶点放中间）+ `verify angle` 回读，相等/倍数靠 `evaluate` 数值断言，文本只作对照。
- `lTan=perpendicular(lOA,through:A)` 必须实求，别把切点恰在 x=5 的范例写死成 `x=5` 的直线（切点不在 x 轴时心算必错）；`T` 必须 `verify online(T,lTan)` 核在切线上，别把 T 画到圆上。
- 套弦切角定理前先 `verify oncircle(A/B/C,c1)`、`verify perpendicular(O,A,A,T)`（切线⊥半径）、`verify online(T,lTan)` 三前提：A/B/C 共圆、lTan 真切于 A、T 在切线上；前提不成立先报退化，不套定理、不 clear 整板。
- 弦切角 ∠TAB 顶点是切点 A（两边 TA 沿切线、AB 为弦），圆周角 ∠ACB 顶点在圆上点 C（对同弧 AB），圆心角 ∠AOB 顶点在圆心 O；三者顶点分别是 A/C/O，别写反、`angle.points` 顶点放中间。
- 3-4-5 范式中 `26.5651°` 是 arctan(3/4) 的余角近似、`53.1301°` 是 ∠AOB 的两位近似，`angle` tol 用 0.5（度）、`evaluate` tol 用 0.05 别用 0.001；`evaluate` 写数值表达式（"26.5651-26.5651"、"2*26.5651-53.1301"）别塞 id 或 "∠TAB−∠ACB"。
- 两阶段回读依赖数值时第 1 轮只 `inspect`、第 2 轮再落 evaluate；`expect` 全写数值；收到【自检回读】按例6 只重发偏差项，不 clear 整板。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第五十九轮增量：两圆位置关系（圆心距 d 与 r₁+r₂ / |r₁−r₂| 比较判定五关系；割线惯性候选已由例72变式A覆盖，改取未覆盖考点）few-shot（2026-12-12）
> 承接第五十八轮 TODO②，先做「避免重复劳动」核查：惯性候选「割线定理外点版」已由例72 变式 A（O(0,0) r=5 P(0,13) 幂=144，PA·PB=PC·PD=144）充分覆盖，照抄会重复。
> grep 全库确认 2D（例1-81）与 3D（D1-D68）均未覆盖「两圆位置关系」；例48 仅画两圆相交公共弦，未把五种位置关系做成可回读闭环，故本轮改取例82。
> 协议无原生 `circleRelation`/`position` op、`verify` 无 `kind:position`：位置关系统一折算成 `distance` 回读 + `evaluate` 数值判据。本轮仅在 `ai/board-prompt.js` 例81 后纯追加例82，复用既有 op（point/circle/segment/intersect/verify），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 177 | 圆 O1(0,0) 半径 3、圆 O2(8,0) 半径 5，判断位置关系并标出公共点 | 读快照 → `point` O1(0,0)/O2(8,0) → `circle` c1 center:O1 radius:3 → `circle` c2 center:O2 radius:5 → `point` T(3,0)（切点数值化）→ `segment` O1O2 → `verify distance` O1O2=8 / O1T=3 / O2T=5 → `verify collinear` of:[O1,T,O2] → `verify oncircle` T on c1/c2 → `verify evaluate` "8-3-5"=0（d=r₁+r₂ 外切）→ message 说明外切、唯一公共切点 T(3,0) | ✅ | 把外切判据写成 d=\|r₂−r₁\|；切点心算写错位置；相离硬画切点；evaluate 塞 id 或中文符号串；距离拿坐标差心算不经 verify 回读 |
| 178 | 变式：外离 / 相交 / 内切 / 内含 / 滑动条驱动 / 收到【自检回读】后修正 | 外离 O2(10,0)：evaluate "10-3-5" expect:2（>0），无公共点别画 T；相交 O2(6,0)：交点 `intersect` 实求 + oncircle 核，"6-2"=4 与 "8-6"=2 两条判据都写；内切 O2(2,0)：T(−3,0) 在连心线延长线上，collinear of:[O2,O1,T] + oncircle + "5-3-2"=0；内含 O2(1,0)："2-1"=1（>0），无公共点；同心 d=0 是内含特例；滑动条驱动先 inspect 回读 d/r 再判，expect 别沿用 8/3/5/2，两阶段第 1 轮只 inspect；自检回读按例6 只重发偏差项不 clear | ✅ | 内切切点写到两圆心之间（应在延长线上）；相交只验一条不等式；内含还画切点；沿用旧 expect；退化硬套结论；收到回读重画整板 |

## TODO 交接更新（2026-12-12 第五十九轮）
1. [本轮已完成] 例82 两圆位置关系 few-shot + docs 用例 177/178（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：圆内接四边形外角=内对角（例56 只覆盖对角互补，可补外角判据）；动手前先 grep 确认未被 2D/3D 覆盖，别照抄 TODO 惯性候选（本轮已因例72变式A覆盖割线而改道）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂/余弦正弦定理/三角形面积三式/内切圆 r=S/s/切线长/九点圆半径恒等式/圆周角/垂径/弦切角/两圆位置关系读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第五十九轮追加）
- 例82（用例 177/178）：协议无原生 `circleRelation`/`position` op、`verify` 无 `kind:position`；五种位置关系靠 `distance` 回读圆心距 + `evaluate` 数值判据（外切 d−r₁−r₂=0、内切 |r₁−r₂|−d=0、外离 d−r₁−r₂>0、相交两式均>0、内含 |r₁−r₂|−d>0）表达，文本只作对照。
- 圆心距与半径必须 `distance`/`inspect` 实求回读，别拿坐标差心算写死；`evaluate` 写数值表达式（"8-3-5"、"10-3-5"、"6-2" 与 "8-6"、"5-3-2"、"2-1"）别塞 id 或中文符号串。
- 只有外切/内切有唯一公共切点，必须 `verify collinear` + `verify oncircle` 双核；外离/内含无公共点别画切点；相交两个交点必须 `intersect` 实求 + `oncircle` 核。
- 内切切点在连心线延长线上（用例178 的 T(−3,0)，顺序 T−O1−O2），外切切点在两圆心之间（用例177 的 T(3,0)）；把内切写成 d=r₁+r₂ 或外切写成 d=|r₂−r₁| 是本例最高频错误。
- `distance`/`oncircle`/`collinear`/`evaluate` 的 `tol` 用 0.05，别用 0.001；`expect` 全写数值。
- 两阶段回读依赖数值时第 1 轮只 `inspect`、第 2 轮再落 evaluate；收到【自检回读】按例6 只重发偏差项，不 clear 整板。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第六十轮增量：圆内接四边形外角=内对角（外角=内对角由「对角互补+邻补」推出；先核四点共圆与共线前提、外角顶点别写反、evaluate 别塞 id）few-shot（2026-12-12）
> 承接第五十九轮 TODO②，先做「避免重复劳动」核查：候选「圆内接四边形外角=内对角」经 grep 全库复核，2D（例1-82）与 3D（D1-D68）均未覆盖；例56 只覆盖对角互补，未把外角=内对角做成可回读闭环，故本轮取例83。
> 协议无原生 `externalAngle` op、`verify` 无 `kind:externalAngle`：外角关系折算成 `angle` 回读 + `evaluate` 数值判据。本轮仅在 `ai/board-prompt.js` 例82 后纯追加例83（仍位于 `BOARD_SYSTEM_PROMPT` 内、3D 追加段之前），复用既有 op（point/circle/polygon/segment/angle/verify），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 179 | 画圆 O(0,0) 半径 5 上的四边形 ABCD：A(5,0) B(3,4) C(-4,3) D(0,-5)，延长 AB 到 E(2,6)。验证圆内接四边形外角 ∠CBE = 内对角 ∠ADC | 读快照 → `point` O(0,0) → `circle` c1 center:O radius:5 → `point` A(5,0)/B(3,4)/C(-4,3)/D(0,-5)/E(2,6)（E=B+0.5·(B−A) 数值化）→ `polygon` quad points:[A,B,C,D]（圆周顺序）→ `segment` BE → `angle` angExt points:[C,B,E]、angOpp points:[A,D,C]（顶点放中间）→ `verify oncircle` A/B/C/D on c1 → `verify collinear` of:[A,B,E] → `verify angle` ∠CBE=71.5651°/∠ABC=108.4349°/∠ADC=71.5651° → `verify evaluate` "71.5651-71.5651"=0、"71.5651+108.4349-180"=0、"108.4349+71.5651-180"=0 → message 说明外角=内对角 | ✅ | 外角顶点写到 A/C/圆心 O（应写 B）；E 不共线硬套定理；不核四点共圆；把外角当内对角补角写错；`evaluate` 塞 id 或中文符号串；沿用旧 `angle` expect |
| 180 | 变式：快照已有圆与四点 / 换顶点或反向延长 / 四点不共圆 / 滑动条驱动 / 收到【自检回读】后修正 | 快照已有不重发 O/c1/A/B/C/D，先读坐标确认四点仍共圆、按 A/B 当前坐标数值化 E=B+t·(B−A)(t>0)，只补 point E/segment BE/angle/verify，expect 按回读重算别沿用 5/71.5651/108.4349；换顶点或反向延长时外角顶点随延长边变（如 F 在 BA 延长线上则外角 ∠ABF），内对角仍是该顶点对角，`angle.points` 顶点放外角顶点；任一点被拖离圆先报前提不成立别套定理别 clear；滑动条驱动先 inspect 回读角度再写 expect/evaluate，两阶段第 1 轮只 inspect；自检回读按例6 只重发偏差项不 clear | ✅ | 沿用旧 expect；E 心算写死不 verify collinear；外角顶点写圆心或与内对角顶点混淆；四点不共圆还硬套；收到回读重画整板 |

## TODO 交接更新（2026-12-12 第六十轮）
1. [本轮已完成] 例83 圆内接四边形外角=内对角 few-shot + docs 用例 179/180（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：三角形外角定理（外角=不相邻两内角和）/ 圆内接四边形在各顶点延长的外角变式；动手前先 grep 确认未被 2D/3D 覆盖，别照抄 TODO 惯性候选。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂/余弦正弦定理/三角形面积三式/内切圆 r=S/s/切线长/九点圆半径恒等式/圆周角/垂径/弦切角/两圆位置关系/圆内接外角读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第六十轮追加）
- 例83（用例 179/180）：协议无原生 `externalAngle` op、`verify` 无 `kind:externalAngle`；外角=内对角靠 `angle` 回读 + `evaluate` 数值断言（外角−内对角=0、外角+邻补内角=180、对角互补=180）表达，文本只作对照。
- E 必须数值化（本例 E(2,6)=B+0.5·(B−A)，A→B 方向 (−2,4)）并 `verify collinear(A,B,E)` 核真，别把「延长 AB」只写在 message 里或把 E 画成随意点。
- 套外角=内对角前先 `verify oncircle(A/B/C/D,c1)` + `verify collinear(A,B,E)` 两前提：四点共圆且 E 在 AB 延长线上；任一点离圆或 E 不共线先报前提不成立，不套定理、不 clear 整板。
- 外角 ∠CBE 顶点是 B（两边 BC 与 BE，E 沿 AB 延长线），内对角 ∠ADC 顶点是 D（B 的对角）；`angle.points` 顶点放中间，别把外角顶点写到 A/C/圆心 O。
- 3-4-5 范式中 `71.5651°`=∠ADC=∠CBE、`108.4349°`=∠ABC，均由 Python 精确核算；`angle` tol 用 0.5（度）、`evaluate` tol 用 0.05 别用 0.001；`evaluate` 写数值表达式别塞 id 或 "∠CBE−∠ADC"。
- 本例与例56 用同一组点：例56 验证对角互补、本例验证外角=内对角（由互补+邻补推出），勿互相顶替。
- 两阶段回读依赖数值时第 1 轮只 `inspect`、第 2 轮再落 evaluate；收到【自检回读】按例6 只重发偏差项，不 clear 整板。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第六十一轮增量：三角形外角定理（外角=不相邻两内角和、且大于任一不相邻内角；先核延长共线前提、外角顶点别写反、别把相邻内角当不相邻、evaluate 别塞 id）few-shot（2026-12-13）
> 承接第六十轮 TODO①「三角形外角定理」，动手前先做「避免重复劳动」核查：grep 复核确认 2D（例1-83）与 3D（D1-D72）正文均未覆盖；例61/83 涉及的是外角平分线与圆内接四边形外角，均非三角形外角=不相邻两内角和；惯性候选「圆内接四边形各顶点延长变式」已由例83 变式 B 覆盖，故本轮取例84。
> 协议无原生 `exteriorAngle` op、`verify` 无 `kind:exterior`：外角关系折算成 `angle` 回读 + `evaluate` 数值判据。本轮仅在 `ai/board-prompt.js` 例83 后纯追加例84（仍位于 `BOARD_SYSTEM_PROMPT` 内、3D 追加段之前），复用既有 op（point/polygon/segment/angle/verify），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 181 | 画三角形 A(0,0) B(4,0) C(0,3)，延长 AB 到 D(6,0)。验证外角 ∠CBD = ∠A + ∠C = 143.1301°，且外角大于任一不相邻内角 | 读快照 → `point` A(0,0)/B(4,0)/C(0,3)/D(6,0)（D=B+0.5·(B−A) 数值化）→ `polygon` tri points:[A,B,C] → `segment` BD → `angle` angA points:[B,A,C]、angB points:[A,B,C]、angC points:[A,C,B]、angExt points:[C,B,D]（顶点放中间）→ `verify collinear` of:[A,B,D] → `verify angle` ∠A=90°/∠ABC=36.8699°/∠ACB=53.1301°/∠CBD=143.1301° → `verify evaluate` "90+36.8699+53.1301-180"=0、"143.1301-90-53.1301"=0、"143.1301+36.8699-180"=0、"143.1301-90"=53.1301>0 → message 说明外角=不相邻两内角和且大于其中任一个 | ✅ | 外角顶点写到 A/C（应写被延长边的顶点 B）；D 不共线硬套定理；把相邻内角 ∠ABC 当不相邻内角；`evaluate` 塞 id 或中文符号串；沿用旧 `angle` expect |
| 182 | 变式：快照已有三角形 / 换顶点延长 / 反向延长退化 / 滑动条驱动 / 收到【自检回读】后修正 | 快照已有不重发 A/B/C，先读坐标确认三点不共线，按 B 当前坐标数值化 D=B+t·(B−A)(t>0)，只补 point D/segment BD/angle/verify，expect 按回读重算别沿用 4/3/90/143.1301；换顶点延长 BC 到 E 则外角顶点变 C（标 ∠ACE 比 ∠A+∠B），延长 CA 到 F 则外角顶点变 A，`angle.points` 顶点放被延长边顶点；反向延长到 A 外侧时「外角」顶点变 A 非 B，先 collinear + 坐标确认 B 在 A、D 之间，位置不对报前提不成立别硬套；滑动条驱动先 inspect 回读角度再写 expect/evaluate，两阶段第 1 轮只 inspect；自检回读按例6 只重发偏差项不 clear | ✅ | 沿用旧 expect；D 心算写死不 verify collinear；外角顶点写其它顶点；把相邻内角当不相邻；反向延长还套 ∠CBD 公式；收到回读重画整板 |

## TODO 交接更新（2026-12-13 第六十一轮）
1. [本轮已完成] 例84 三角形外角定理 few-shot + docs 用例 181/182（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选：外角平分线定理（外角平分线分对边延长线成比例 AB/AC）/ 三角形外角与内角和综合变式；动手前先 grep 确认未被 2D/3D 覆盖，别照抄 TODO 惯性候选（本轮已因例83变式B覆盖圆内接外角延长而改道）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂/余弦正弦定理/三角形面积三式/内切圆 r=S/s/切线长/九点圆半径恒等式/圆周角/垂径/弦切角/两圆位置关系/圆内接外角/三角形外角读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第六十一轮追加）
- 例84（用例 181/182）：协议无原生 `exteriorAngle` op、`verify` 无 `kind:exterior`；外角定理靠 `angle` 回读 + `evaluate` 数值断言（内角和=180、外角−∠A−∠C=0、外角+∠ABC−180=0、外角−∠A>0）表达，文本只作对照。
- D 必须数值化（本例 D(6,0)=B+0.5·(B−A)，A→B 方向 (4,0)）并 `verify collinear(A,B,D)` 核真，别把「延长 AB」只写在 message 里或画成随意点；并用坐标确认 B 在 A、D 之间（反向延长到 A 外侧时外角顶点变 A，不能套 ∠CBD 公式）。
- 套三角形外角定理前先 `verify collinear(A,B,D)` + 位置确认：D 确在 AB 延长线上才成立；三点共线退化或位置不对先报前提不成立，不套定理、不 clear 整板。
- 外角 ∠CBD 顶点是 B（两边 BC 与 BD），不相邻两内角是 ∠A 与 ∠C（∠ABC 是相邻内角）；`angle.points` 顶点放中间，别把外角顶点写到 A/C，别把相邻内角当不相邻。
- 3-4-5 范式中 `36.8699°`=∠ABC、`53.1301°`=∠ACB、`143.1301°`=外角 ∠CBD 均由 Python 精确核算；`angle` tol 用 0.5（度）、`evaluate` tol 用 0.05 别用 0.001；`evaluate` 写数值表达式别塞 id 或 "∠CBD−∠A−∠C"。
- 本例与例83 都涉及外角但定理不同：例83 是圆内接四边形外角=内对角，本例是三角形外角=不相邻两内角和，勿互相顶替。
- 两阶段回读依赖数值时第 1 轮只 `inspect`、第 2 轮再落 evaluate；收到【自检回读】按例6 只重发偏差项，不 clear 整板。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第六十二轮增量：勾股定理逆定理 few-shot（2026-12-13）
> 承接第六十一轮 TODO 的「避免重复劳动」核查：惯性候选「外角平分线定理」经 grep 复核已由例71 变式（docs 用例156）覆盖，故改取 2D 正文（例1-84）与 3D（D1-D72）正文均未覆盖、且 3D「空间勾股/de Gua」有专属词隔离不冲突的高频核心考点——勾股定理逆定理（由三边数值判定直角）。
> 例85 落实「读状态→规划构造步骤→分步发命令→自检回读」：`verify distance` 实回读三边 → `evaluate` 平方和双断言 → `verify angle` 回读直角，三路交叉验证。纯提示词增量、纯追加。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 183 | 画三角形 A(0,0) B(6,0) C(0,8)，用勾股定理逆定理判定是否直角、直角在哪 | 读快照 → `point` A/B/C → `polygon` tri → `segment` sAB/sAC/sBC → `angle` angA [B,A,C] → `verify distance` AB=6/AC=8/BC=10（最长边）→ `verify evaluate` "6*6+8*8-10*10"=0、"10*10-6*6-8*8"=0 → `verify angle` [B,A,C]=90° → message 说明 6²+8²=10² ⇒ 最长边 BC 对角 ∠A=90° | ✅ | 编 `kind:pythagoras/rightTriangle`；未 distance 实回读就把口述边长写进 evaluate；最长边 10 塞进加号边（写成 6²+10²=8²）；angle.points 顶点写到 B/C；把边长当面积；expect 沿用旧值 |
| 184 | 变式：快照已有三角形（按回读坐标重算残差，别用 6/8/10）/ 最长边换边（A(0,0)B(8,0)C(0,6) 时最长边 AB=10、直角仍在 A）/ 反例 D(0,0)E(6,0)F(1,7)（36+50≠74，非直角，别硬套 90°）/ 滑动条驱动（先 inspect 回读再写 evaluate，两阶段） | 快照已有先读坐标确认不共线，按回读重算三边与平方和残差；换边先 distance 判最长再写等式；反例 evaluate 残差≠0 如实报非直角、不写 angle expect=90；滑动条第 1 轮只 inspect 第 2 轮落 evaluate，expect 用回读值或 expectRange | ✅ | 沿旧 6/8/10/90；最长边配错；反例硬套直角；滑动条写死数值；把 evaluate 当文本断言；把边长当面积 |

## TODO 交接更新（2026-12-13 第六十二轮）
1. [本轮已完成] 例85 勾股定理逆定理 few-shot + docs 用例 183/184（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：全等三角形 SAS 判定（协议无 congruent op，靠 distance/angle 数值相等表达；动手前先 grep 确认 2D/3D 未覆盖，别照抄惯性候选）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂/余弦正弦定理/三角形面积三式/内切圆 r=S/s/切线长/九点圆半径恒等式/圆周角/垂径/弦切角/两圆位置关系/圆内接外角/三角形外角/勾股逆定理读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第六十二轮追加）
- 例85（用例 183/184）：协议无原生勾股逆定理 op、verify 无 `kind:pythagoras`/`kind:rightTriangle`；靠 distance 实回读三边 + evaluate 平方和双断言 + angle 回读 90° 三路交叉，缺一不可。
- 必须先 `verify distance` 实回读三边长度再写 evaluate，不能把用户口述的 6/8/10 直接当已知；快照顶点移动时尤其重要。
- 6-8-10 范式中最大边是 BC=10，等式 6²+8²=10² 中 BC 在等号右侧；写成 6²+10²=8² 或把 10 放加号边都错；换顶点须重新判定最长边。
- 本例与例55（已知直角求斜边高/射影）、例58（直角三角形内切圆）方向相反：本例是由边长判定直角，勿互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第六十三轮增量：全等三角形 SAS 判定 few-shot（2026-12-13）
> 承接第六十二轮 TODO①「全等三角形 SAS 判定」，动手前先做「避免重复劳动」核查：grep 复核确认 2D（例1-85）与 3D（D1-D72）正文均未覆盖——例22 是相似三角形（大小不同）、例85 是勾股逆定理（由边判直角）、3D 的「全等」仅指棱柱上下底面，均非 SAS 全等判定；故本轮取例86。
> 协议无原生 `congruent` op、`verify` 无 `kind:congruent`/`kind:SAS`：全等关系折算成 `distance`/`angle` 数值相等 + `evaluate` 残差断言。本轮仅在 `ai/board-prompt.js` 例85 后纯追加例86（仍位于 `BOARD_SYSTEM_PROMPT` 内、3D 追加段之前），复用既有 op（point/polygon/segment/angle/verify），`js/executor.js` 执行分支 / 3D 分支 / 前端 / appId 零改动。4-3-5 整数范式两三角形边长/夹角/第三边经 Python 精确核算，四条残差全 0。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 185 | 画 △ABC A(-6,-4)B(-2,-4)C(-6,-1) 与 △DEF D(2,4)E(6,4)F(2,1)，已知 AB=DE、AC=DF、∠BAC=∠EDF，用 SAS 判定全等 | 读快照 → `point` A~F → `polygon` tri1/tri2 → `segment` 各三边 → `angle` angA [B,A,C]、angD [E,D,F] → `verify distance` AB=4/DE=4/AC=3/DF=3 → `verify angle` ∠BAC=90°/∠EDF=90° → `verify evaluate` "4-4"=0、"3-3"=0、"90-90"=0、"5-5"=0 → `verify distance` BC=5/EF=5（推出结论）→ message 说明 SAS 全等 | ✅ | 编 `kind:congruent/SAS`；把非夹角（SSA）当 SAS；夹角顶点写到 B/C/E/F；只核两边不核夹角；`evaluate` 塞 id 或中文符号串；把"全等"写成文本断言 |
| 186 | 变式：快照已有两三角形（按回读坐标重算 expect）/ 换非直角夹角（A(0,0)B(5,0)C(2,4) 与 D(6,0)E(11,0)F(8,4)，夹角 63.4349°、边 5/√20）/ SSA 反例（相等的角非夹角，第三边 BC≠EF，残差≠0，报不能判全等）/ 滑动条驱动（先 inspect 回读，两阶段） | 快照已有先读坐标确认不重合，按回读重算各边与夹角 expect；换角先 angle 实回读 63.4349° 再写 evaluate 残差，夹角仍在 A/D；SSA 反例 evaluate 残差≠0 如实报不能判全等、不写死 angle expect=某值；滑动条第 1 轮只 inspect 第 2 轮落 evaluate，expect 用回读值 | ✅ | 沿用旧 expect；夹角取成 ∠B/∠E（SSA 硬套 SAS）；非直角写死 90；SSA 反例硬判全等；收到回读重画整板 |

## TODO 交接更新（2026-12-13 第六十三轮）
1. [本轮已完成] 例86 全等三角形 SAS 判定 few-shot + docs 用例 185/186（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：全等三角形 ASA/SSS 判定 / 相似三角形面积比=相似比平方；动手前先 grep 确认未被 2D/3D 覆盖，别照抄惯性候选（本轮已按上轮 TODO① 取 SAS，下轮换相邻判定）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂/余弦正弦定理/三角形面积三式/内切圆 r=S/s/切线长/九点圆半径恒等式/圆周角/垂径/弦切角/两圆位置关系/圆内接外角/三角形外角/勾股逆定理/全等 SAS 读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第六十三轮追加）
- 例86（用例 185/186）：协议无原生全等判定 op、`verify` 无 `kind:congruent`/`kind:SAS`；靠两组 `distance` + 夹角 `angle` + 四条 `evaluate` 残差 + 第三边 `distance` 五路交叉，缺一不可。
- SAS 的角必须是两组已知边的【夹角】（AB 与 AC 夹在 A、DE 与 DF 夹在 D）；∠B/∠C/∠E/∠F 属 SSA，一般不能判全等，第三边残差≠0 时如实报不能判定，别硬套。
- 先 `verify distance` + `verify angle` 实回读两组边与夹角再写 `evaluate`，不能把用户口述的"相等"当已知；快照顶点移动时尤其重要。
- 4-3-5 范式中 AB=DE=4、AC=DF=3、夹角 90°、第三边 BC=EF=5 均经 Python 核算；`angle` tol 用 0.5（度）、`distance`/`evaluate` tol 用 0.05；`evaluate` 写数值表达式别塞 id 或 "AB−DE"。
- 本例与例22（相似三角形，大小不同）、例85（勾股逆定理由边判直角）方向不同：本例是两边夹角判全等（形状大小全同），勿互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 第六十四轮增量：瓦里尼翁定理·中点四边形 few-shot（2026-12-13）
> 承接第六十三轮 TODO 的「避免重复劳动」核查：惯性候选「全等 ASA/SSS」与例86 SAS 高度同构、增量价值低；动手前 grep 复核确认 2D（例1-86）与 3D（D1-D72）正文均未覆盖「瓦里尼翁 / 中点四边形 / 四边中点连成」（例13 是三角形中位线、例53 是梯形中位线、例62 是重心三角形，均非四边形四边中点连成），故改取高频核心考点——瓦里尼翁定理（任意四边形四边中点连成平行四边形且面积减半）。
> 例87 落实「读状态→规划构造步骤→分步发命令→自检回读」：`midpoint` 实求四边中点 → `verify parallel` 两组对边平行 + `verify distance` 两组对边等长 + 对角线中点重合三路判定平行四边形 → `inspect center` 回读四块三角形面积 → `evaluate` 整数残差断言面积减半。纯提示词增量、纯追加。

| # | 自然语言描述 | 期望命令序列（要点） | 状态 | 易错点 |
|---|------|-----------|------|------|
| 187 | 画四边形 A(0,0) B(6,0) C(8,4) D(2,6)，取四边中点 E/F/G/H 依次连成中点四边形，验证它是平行四边形且面积是原四边形一半 | 读快照 → `point` A/B/C/D → `polygon` quad → `midpoint` E of[A,B]/F of[B,C]/G of[C,D]/H of[D,A] → `polygon` varignon [E,F,G,H] → `midpoint` O1 of[E,G]/O2 of[F,H] → `verify parallel` [E,F,G,H]=0、[F,G,H,E]=0 → `verify distance` EF=4.4721/GH=4.4721/FG=3.6056/HE=3.6056/O1O2=0 → `inspect derive` 回读 △ABC/△ACD/△EFG/△EGH 面积=12/20/8/8 → `verify evaluate` "12+20-32"=0、"8+8-16"=0、"32-2*16"=0 → message 说明平行四边形+面积减半 | ✅ | 编 `kind:varignon/parallelogram`；把中点取成对角线交点；中点心算写死 `point`；parallel 点序写成对角线 [E,G,F,H]；只证平行不证等长/对角线重合；evaluate 塞 id；凹四边形面积带符号相减出负 |
| 188 | 变式：快照已有四边形（按回读坐标重算中点与面积，别沿用 4.4721/32/16）/ 凹四边形（各块面积取绝对值再相加，别带符号相减）/ 特殊四边形（矩形⇒菱形四边等长、菱形⇒矩形可加 verify angle=90°、正方形⇒仍正方形）/ 滑动条驱动顶点（先 inspect 回读，两阶段） | 快照已有不重发 A~D，按回读坐标重算 E/F/G/H 与 expect；凹形 inspect 回读各块面积目视确认符号；特殊形按性质加 verify（菱形四边等长、矩形四角 90°），别断言"中点四边形总是矩形"；滑动条第 1 轮只 inspect 第 2 轮落 evaluate，收到【自检回读】只重发偏差项、不 clear 整板 | ✅ | 沿用旧 expect；中点取成对角线交点；凹形面积相减出负；把中点四边形一律当矩形；收到回读重画整板 |

## TODO 交接更新（2026-12-13 第六十四轮）
1. [本轮已完成] 例87 瓦里尼翁定理·中点四边形 few-shot + docs 用例 187/188（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：全等三角形 ASA/SSS 判定 / 相似三角形面积比=相似比平方；动手前先 grep 确认未被 2D/3D 覆盖，别照抄惯性候选（本轮已因 ASA/SSS 同构 SAS 改取瓦里尼翁，下轮换相邻判定）。
3. [待办] intersections/zeros/roots/相切/三角函数/垂距/公共弦/切点/内接顶点/分线段比/等角/中位线/斜边中线/斜边高/圆内接对角/托勒密/内切圆 r/欧拉线比值/九点圆/旁切圆/重心比值/费马点 120°/斯图尔特平方/梅涅劳斯·塞瓦比值/四心辨析/定比分点/面积比线段比转化/蝶翼等面积/共角面积比/角平分线面积比/圆幂/余弦正弦定理/三角形面积三式/内切圆 r=S/s/切线长/九点圆半径恒等式/圆周角/垂径/弦切角/两圆位置关系/圆内接外角/三角形外角/勾股逆定理/全等 SAS/中点四边形瓦里尼翁（本轮）读数在真实 JSXGraph 上落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第六十四轮追加）
- 例87（用例 187/188）：协议无原生中点四边形 op、`verify` 无 `kind:parallelogram`/`kind:area`；平行四边形靠 `parallel`+`distance`+对角线中点重合三路判定，面积减半靠 `inspect center` 回读 + `evaluate` 残差，缺一不可。
- `verify parallel` 的 `of` 是四个点，前两点是一条边、后两点是其平行边；写成 `[E,G,F,H]`（对角线）会误判，正确是 `[E,F,G,H]`（EF∥GH）与 `[F,G,H,E]`（FG∥HE）。
- 中点必须由 `midpoint`（`of:[两端点]`）实求，别心算写死 `point`，也别把中点取成对角线交点；快照顶点移动时尤其重要。
- 面积由 `inspect center` 回读的四块三角形面积（12/20/8/8）只作对照，整数式（"12+20-32"/"8+8-16"/"32-2*16"）写进 `evaluate`，tol 用 0.001，别塞 id；凹四边形各块面积取绝对值再相加，别带符号相减出负。
- 6-8-? 范式 A(0,0)B(6,0)C(8,4)D(2,6) 的中点 E(3,0)F(7,2)G(5,5)H(1,3)、两组对边 √20≈4.4721 与 √13≈3.6056、面积 32/16 比值 1/2 均经 Python 核算；`parallel` tol 用 0.5（度）、`distance` tol 用 0.05。
- 本例与例13（三角形中位线）、例53（梯形中位线）、例62（重心三角形）方向不同：本例是任意四边形四边中点连成平行四边形且面积减半，勿互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 189（第六十五轮 · 例88 等腰两底角与三线合一 · 正向整数范式）

- 自然语言：画等腰三角形 A(0,4) B(-3,0) C(3,0)，AB=AC；验证两底角相等，并验证顶角平分线、底边中线、底边高是同一条线。
- 期望命令序列（先读快照复用已有 id，不重发不 clear）：
  1. `{"op":"point","id":"A","x":0,"y":4}`、`{"op":"point","id":"B","x":-3,"y":0}`、`{"op":"point","id":"C","x":3,"y":0}`
  2. `{"op":"polygon","id":"tri","points":["A","B","C"]}`
  3. `{"op":"midpoint","id":"D","of":["B","C"]}`（底边中点实求，非写死 point）
  4. `{"op":"segment","id":"AD","from":"A","to":"D"}`
  5. 等腰：`verify distance ["A","B"] expect 5 tol 0.05` + `verify distance ["A","C"] expect 5 tol 0.05`
  6. 两底角相等：`verify angle ["A","B","C"] expect 53.1301 tol 0.5` + `verify angle ["A","C","B"] expect 53.1301 tol 0.5`（顶点放底角 B/C，不放 A）
  7. 三线合一·中线：`verify distance ["B","D"] expect 3` + `verify distance ["D","C"] expect 3`
  8. 三线合一·高：`verify perpendicular of:["A","D","B","C"] expect 0 tol 0.5`
  9. 三线合一·顶角平分线：`verify angle ["B","A","D"] expect 36.8699 tol 0.5` + `verify angle ["C","A","D"] expect 36.8699 tol 0.5`
  10. evaluate 恒等式：`"53.1301-53.1301"`、`"36.8699*2-73.7398"`、`"53.1301+53.1301+73.7398-180"`，`x:0 expect 0 tol 0.001`
- 期望读数：AB=AC=5、BC=6、D(0,0)、AD=4、BD=DC=3、∠B=∠C≈53.1301°、∠A≈73.7398°、∠BAD=∠CAD≈36.8699°、∠ADB=90°、内角和 180°。
- 判定要点：等腰折算 distance 两腰等长，底角相等折算两条 angle，三线合一折算 midpoint + perpendicular + angle + evaluate；三条线缺一不可。

## 用例 190（第六十五轮 · 例88 变式 · 顶角换顶点 / 等边退化 / 等腰直角 / 快照拖动）

- 自然语言变式：①顶角改在 B（AB=BC）时三线从 B 落到 AC 中点；②等边三角形 ∠A=∠B=∠C=60°、∠BAD=30°；③等腰直角顶角 90° 时 ∠B=∠C=45°；④快照中顶点被拖动后重算 expect。
- 期望行为：
  - 变式 A（拖动）：先读快照回读坐标，确认 AB=AC 是否仍成立，按回读值重算 D/∠B/∠BAD 与 expect，不沿用 5/53.1301/36.8699；收到【自检回读】按例6只重发偏差项。
  - 变式 B（顶角在 B）：verify angle 的顶点换成 B，三线落到 AC 中点，不沿用 D 在 BC 上的点序。
  - 变式 C（等边）：60°/30° 专用，不把等边专属角写回一般等腰。
  - 变式 D（等腰直角 A(0,3) B(-3,0) C(3,0)）：∠A=90°、∠B=∠C=45°、∠BAD=45°，90° 只在顶角确为直角时套。
- 判定要点：angle 顶点始终放"被验证的那个角"的顶点；等腰直角/等边的特殊角是特例，不可泛化。

## TODO 交接更新（2026-12-14 第六十五轮）
1. [本轮已完成] 例88 等腰三角形两底角相等 + 三线合一 few-shot + docs 用例 189/190（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：动手前先 grep 复核——全等 ASA/SSS 已被例86 SAS 同构覆盖、相似面积比平方已被例68/70 覆盖；本轮已因重复改取等腰三线合一，下轮务必换真正未覆盖的高频考点（可考虑"两点间距离公式的坐标差 evaluate 交叉验证"，此前 TODO 多次点名但未做范式），勿照抄惯性候选。
3. [待办] 等腰/等边底角相等与三线合一、等腰直角 45° 读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第六十五轮追加）
- 例88（用例 189/190）：协议无原生等腰 op、`verify` 无 `kind:isosceles`/`kind:angleEqual`；等腰折算 `distance` 两腰等长、底角相等折算两条 `angle`、三线合一折算 `midpoint` + `verify perpendicular` + `verify angle` + `evaluate` 内角和，别编 kind。
- `verify angle` 的 `of` 顶点放中间：两底角是 `["A","B","C"]` 与 `["A","C","B"]`（顶点 B/C），写成 `["B","A","C"]` 是顶角 ∠A，会误判；三线合一的顶角平分线是 `["B","A","D"]`/`["C","A","D"]`（顶点 A）。
- 底边中点必须由 `midpoint`（`of:[两端点]`）实求，别心算写死 `point`，也别把中点取成垂足（本例 D=(0,0) 恰与垂足重合是 3-4-5 对称所致，一般等腰要先证垂直再定垂足）。
- 三线合一必须三条都回读：中线（BD=DC）+ 高（AD⊥BC）+ 顶角平分线（∠BAD=∠CAD），只验一条不足以称"合一"。
- 整数范式 A(0,4)B(-3,0)C(3,0) 由两个 3-4-5 直角三角形拼成：AB=AC=5、BC=6、D(0,0)、AD=4、BD=DC=3、∠B=∠C≈53.1301°、∠A≈73.7398°、∠BAD=∠CAD≈36.8699°、∠ADB=90°、内角和 180°，全经 Python 核算；`angle`/`perpendicular` tol 用 0.5、`distance` tol 用 0.05、`evaluate` tol 用 0.001。
- 本例与例1（一般三角形高线）、例2（∠B 角平分线）、例54（直角斜边中线）方向不同：本例是等腰三角形里顶角平分线/底边中线/底边高三线合一，勿互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 191（第六十六轮 · 例89 平行线三线八角 · 正向整数范式）

- 自然语言：画两条平行线 l1∥l2 被截线 t 所截，标出同位角/内错角/同旁内角，验证同位角相等、内错角相等、同旁内角互补。
- 期望命令序列（先读快照复用已有 id，不重发不 clear）：
  1. 建点 `A(0,0)`（下交点）、`B(8,0)`、`L(-4,0)`（l1 上 A 两侧）、`E(8,6)`、`F(-4,-3)`（截线上，斜率 3/4）、`D(10,3)`（l2 定点，刻意不在截线上）
  2. `{"op":"line","id":"l1","through":["L","B"]}` → `{"op":"line","id":"t","through":["A","E"]}`
  3. `{"op":"parallel","id":"l2","of":"l1","through":"D"}`（过 D 作 l1 的平行线 y=3，别手画）
  4. `{"op":"intersect","id":"C","of":["t","l2"],"select":"first"}`（上交点，理论 (4,3)，实求不写死）→ `point G(0,3)`（l2 上 C 左侧点）
  5. 构造前提：`verify parallel of:["L","B","G","D"] expect 0 tol 0.5`（l1∥l2）、`verify online of:["C","A","E"]`、`verify online of:["C","G","D"]`
  6. 八角回读（顶点均在交点 A/C）：`verify angle of:["B","A","C"] expect 36.8699`、`["G","C","A"] expect 36.8699`、`["L","A","C"] expect 143.1301`、`["G","C","E"] expect 143.1301`、`["A","C","D"] expect 143.1301`（tol 0.5）
  7. 交叉断言：`verify evaluate expr:"36.8699-36.8699"`（内错角相等）、`"143.1301-143.1301"`（同位角相等）、`"143.1301+36.8699-180"`（同旁内角互补），`x:0 expect 0 tol 0.001`
- 期望读数：l1:y=0、l2:y=3、t 斜率 3/4、交点 A(0,0)/C(4,3)、锐角∠BAC=∠GCA≈36.8699°、钝角∠LAC=∠GCE=∠DCA≈143.1301°、内错角差=0、同位角差=0、同旁内角和=180°。
- 判定要点：平行用 `parallel` + `verify kind:parallel`；上交点 `intersect` 实求 + `online` 双确认；八角相等/互补用多条 `verify angle` 回读 + `evaluate` 残差；三条 evaluate 表达式数值刻意各不相同。
- 易错：角顶点写到 B/G/D 而非交点 A/C；两边都取水平点；交点 C 心算写死 `point`；几条 evaluate 写成一样或塞 id；把 l2 误当截线（D 刻意取不在截线上的定点）。

## 用例 192（第六十六轮 · 例89 变式 · 斜率/反例/快照/滑动条）

- 自然语言变式：①截线斜率改 3/2；②两线不平行反例；③快照已有平行线/截线；④滑动条驱动截线斜率。
- 期望行为：
  - 变式 A（斜率 3/2）：截线过 A(0,0) 与 E(4,6)，F(-4,-6)，锐角=arctan(3/2)≈56.3099°、钝角≈123.6901°，八角 expect 与 evaluate 常量同步改，不沿用 36.8699/143.1301。
  - 变式 B（反例不平行）：l2 不平行 l1 时 `verify parallel` 残差≠0、内错角差≠0、同旁内角和≠180，message 说明"两线不平行，八角关系不成立"，不硬套相等断言。
  - 变式 C（快照已有）：`inspect` 回读已有线 id 与点，复用其 id 作 `parallel`/`intersect`，按回读坐标重算 expect，不 clear、不重复定义。
  - 变式 D（滑动条）：第 1 轮只 inspect 回读截线上点坐标，第 2 轮再落 angle/evaluate，收到【自检回读】按例6只重发偏差项。
- 判定要点：angle 顶点始终是交点；换斜率时八角常量与 evaluate 同步重算；不平行时如实报不成立而非硬套断言。

## TODO 交接更新（2026-12-14 第六十六轮）
1. [本轮已完成] 例89 平行线三线八角 few-shot + docs 用例 191/192（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：动手前先 grep 复核——"两点间距离公式的坐标差 evaluate 交叉验证"此前 TODO 多次点名但未见专门范式，可优先考虑；全等 ASA/SSS 与例86 SAS 同构、相似面积比平方已由例68/70 覆盖，勿照抄惯性候选（本轮已因重复改取三线八角）。
3. [待办] 三线八角的 36.8699/143.1301 与变式 A 的 56.3099/123.6901 读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第六十六轮追加）
- 例89（用例 191/192）：协议无原生平行线被截 op、`verify` 无 `kind:corresponding`/`alternate`/`interior`；平行用 `parallel` + `verify kind:parallel`，上交点 `intersect(t,l2)` 实求 + `verify online` 双确认，八角相等/互补用多条 `verify kind:angle` + `evaluate` 残差，别编 kind。
- `verify angle` 的 `of` 顶点放中间且必须是交点：内错角锐角对是 `["B","A","C"]`/`["G","C","A"]`（顶点 A/C），同位角钝角对是 `["L","A","C"]`/`["G","C","E"]`（顶点 A/C），写成 `["A","B","C"]` 或 `["C","B","A"]`（顶点跑到底线点）即误判。
- 上交点 C 必须 `intersect(t,l2)` 实求，别心算 (4,3) 写 `point`；l2 定点 D(10,3) 刻意取在截线外（0.75·10=7.5≠3），避免把平行线误当截线；G(0,3) 等标注点用 `verify online` 确认在 l2 上。
- 三条 `evaluate` 表达式数值刻意各不相同：`"36.8699-36.8699"`（内错角相等）、`"143.1301-143.1301"`（同位角相等）、`"143.1301+36.8699-180"`（同旁内角互补）；别写成三条一样，别塞 id，tol 用 0.001。
- 整数范式 l1:y=0、l2:y=3、t 过 A(0,0)/E(8,6)（斜率 3/4，3-4-5）：交点 A(0,0)/C(4,3)、锐角 36.8699°、钝角 143.1301°、内错角差=0、同位角差=0、同旁内角和=180°，全经 Python 核算；`angle`/`parallel` tol 用 0.5、`online` tol 用 0.05、`evaluate` tol 用 0.001。
- 本例与例51（平行线分线段成比例 AD/DB=AE/EC）、例2（角平分线）、例84（三角形外角）考点不同：本例验三线八角的角相等/互补，勿互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 193（第六十七轮 · 例90 两点间距离公式坐标法交叉验证 · 正向整数范式）

- 自然语言：画点 A(-3,-1)、B(2,11)，连接 AB，求两点间距离，并用两点间距离公式（横纵坐标差的平方和开方）交叉验证。
- 期望命令序列（先读快照复用已有 id，不重发不 clear）：
  1. `{"op":"point","id":"A","x":-3,"y":-1}` → `{"op":"point","id":"B","x":2,"y":11}` → `{"op":"segment","id":"sAB","points":["A","B"]}`
  2. 距离实回读：`verify kind:"distance" of:["A","B"] expect 13 tol 0.05 label:"|AB|=13"`（先拿真实读数，别把口述/心算值当已知）
  3. 坐标差交叉：`verify kind:"evaluate" expr:"13*13-(5*5+12*12)" x:0 expect 0 tol 0.05`（d²−Δx²−Δy²=0）
  4. 交叉式：`verify kind:"evaluate" expr:"5*5+12*12-13*13"`（Δx²+Δy²−d²=0）
  5. 方向无关：`verify kind:"evaluate" expr:"(-5)*(-5)+(-12)*(-12)-13*13"`（反向作差平方后仍=169）
- 期望读数：A(-3,-1)、B(2,11)，Δx=xB−xA=5、Δy=yB−yA=12，Δx²+Δy²=25+144=169=13²，|AB|=13；三条 evaluate 残差均=0。
- 判定要点：协议无 distanceFormula op、verify 无 kind:distanceFormula；距离靠 distance 实回读，坐标公式靠 evaluate 平方式残差=0 交叉（避开开方浮点误差）；evaluate 表达式全写数字字面量，不塞 id/中文符号串。
- 易错：编 kind:distanceFormula；减负数忘变号（2−(−3) 写成 -1）；只报 distance 不做坐标差交叉；evaluate 塞 id 或"距离平方"等中文串；没先回读就写死 13；混淆距离 13 与其平方 169。

## 用例 194（第六十七轮 · 例90 变式 · 坐标差含负/非整数距离/快照/滑动条）

- 自然语言变式：①坐标差含负数、换象限；②非整数距离；③快照已有两点；④滑动条驱动。
- 期望行为：
  - 变式 A（快照已有两点）：不重发已有 A/B，读快照坐标重算 Δx/Δy 与 expect，别沿用 5/12/13；点已移动时 evaluate 按新回读值重算。
  - 变式 B（坐标差含负/换象限）：A(0,0) B(-8,6)，Δx=−8、Δy=6、|AB|=10，`verify evaluate expr:"(-8)*(-8)+6*6-10*10"`=0；负坐标差平方后变正，别把 Δx 写成 8 却仍配原 expect。
  - 变式 C（非整数距离）：A(0,0) B(1,1)，|AB|=√2≈1.4142，evaluate 写平方式 `"2-1-1"`=0、distance expect 1.4142 tol 0.05；别把 1.4142 近似值塞进平方表达式造成残差。
  - 变式 D（滑动条驱动）：点随滑动条动时先 inspect 回读两点坐标与距离，再写 evaluate expect，别写死 −3/2/11/13；两阶段第 1 轮只 inspect、第 2 轮再落 evaluate。
- 判定要点：坐标差同一方向且减负数变号；非整数距离用平方形式交叉；快照/滑动条情形一律先回读再算 expect。

## TODO 交接更新（2026-12-14 第六十七轮）
1. [本轮已完成] 例90 两点间距离公式的坐标法交叉验证 few-shot + docs 用例 193/194（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：动手前先 grep 复核——"直角三角形两锐角互余"（正文 0 次）、"中点坐标公式"（正文 0 次）、"线段垂直平分线性质"（正文仅作构造手段提及、无专门范式）等基础高频空白点；勿照抄惯性候选（ASA/SSS 全等与例86 同构、相似面积比平方已由例68/70 覆盖）。
3. [待办] 例90 的 13 与变式 B 的 10 读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第六十七轮追加）
- 例90（用例 193/194）：协议无原生距离公式 op、`verify` 无 `kind:distanceFormula`/`distance2d`；距离用 `verify kind:distance` 实回读，坐标公式用 `verify kind:evaluate` 平方式残差=0 交叉，别编 kind。
- 坐标差必须同一方向（xB−xA、yB−yA）且减负数要变号：2−(−3)=5、11−(−1)=12；混用 xA−xB 与 yB−yA 虽平方后同为 169 但过程错，message 要说清方向。
- evaluate 用平方形式 `d²−(Δx²+Δy²)` 避开开方浮点误差，expr 全写数字字面量（如 `"13*13-(5*5+12*12)"`），别塞 id，也别塞"距离平方"等中文符号串。
- 三条 evaluate 分工不同：正向 `"13*13-(5*5+12*12)"`、反向 `"5*5+12*12-13*13"`、方向无关 `"(-5)*(-5)+(-12)*(-12)-13*13"`，别写成三条一样；distance/evaluate tol 用 0.05。
- 5-12-13 整数范式 A(-3,-1)/B(2,11) 跨象限：Δx=5、Δy=12、Δx²+Δy²=169=13²、|AB|=13，全经 Python 核算；变式 B(-8,6) 得 |AB|=10、变式 C(1,1) 得 |AB|=√2≈1.4142。
- 本例与例85（勾股逆定理，由三边判直角）、例86（SAS 判全等）方向不同：本例是"已知两点坐标求距离并用坐标公式交叉"，勿互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 用例 195（第六十八轮 · 例91 直角三角形两锐角互余 · 正向范式）
- 自然语言：画直角三角形 ABC，直角在 C，求两个锐角 ∠A、∠B，并验证它们互余（和为 90°）。
- 期望命令序列：point C(0,0)/A(8,0)/B(0,6) → segment sCA/sCB/sAB → verify perpendicular of:["C","A","C","B"] expect 0（直角前提）→ verify angle of:["C","A","B"] expect 36.8699 与 of:["C","B","A"] expect 53.1301（两锐角回读，顶点居中）→ verify evaluate "36.8699+53.1301-90" expect 0 与 "90+36.8699+53.1301-180" expect 0（互余+内角和双断言）。
- 判定要点：先 perpendicular 核 ∠C=90° 再谈互余；angle 顶点放中间 A/B 别写成 C；evaluate 两条数值不同、不塞 id；6-8-10 两锐角经 Python 核算。

## 用例 196（第六十八轮 · 例91 变式 · 快照/等腰直角/非整数锐角/滑动条）
- 自然语言变式：①快照已有三角形且顶点被拖动；②等腰直角三角形 45-45；③非整数锐角 3-5-√34；④滑动条驱动直角边。
- 期望行为：
  - 变式 A（快照）：不重发已有 A~C，先读快照回读 ∠C 是否仍 90°，按回读坐标重算 ∠A/∠B 与 expect，别沿用 8/6/36.8699/53.1301；收到【自检回读】按例6只重发偏差项、不 clear 整板。
  - 变式 B（等腰直角）：C(0,0) A(4,0) B(0,4) 时 ∠A=∠B=45°，evaluate "45+45-90"=0 与 "45+45+90-180"=0。
  - 变式 C（非整数锐角）：C(0,0) A(5,0) B(0,3) 时 ∠A≈30.9638°、∠B≈59.0362°，evaluate "30.9638+59.0362-90"≈0 tol 0.001，别把近似角写进构造坐标。
  - 变式 D（滑动条）：第 1 轮只 inspect 回读三点坐标，第 2 轮按两直角边比算 ∠A/∠B 再落 angle/evaluate。
- 判定要点：互余结论必须建立在 perpendicular 确认直角之上；angle 顶点居中；evaluate 不塞 id。

## TODO 交接更新（2026-12-14 第六十八轮）
1. [本轮已完成] 例91 直角三角形两锐角互余 few-shot + docs 用例 195/196（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：动手前先 grep 复核——"线段中点坐标公式"（正文 0 次）、"线段垂直平分线性质"（正文仅作构造手段提及、无专门范式）、"直角三角形斜边中线=斜边一半"（例54 已覆盖斜边中线，须复核是否重复）等基础高频空白点；勿照抄惯性候选（ASA/SSS 全等与例86 同构、相似面积比平方已由例68/70 覆盖）。
3. [待办] 例91 的 36.8699/53.1301 与变式 B 的 45/45、变式 C 的 30.9638/59.0362 读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第六十八轮追加）
- 例91（用例 195/196）：协议无 complementary op、`verify` 无 `kind:complementary`/`互余`；互余靠 `verify kind:perpendicular` 核直角 + `verify kind:angle` 回读两锐角 + `verify kind:evaluate` 残差交叉，别编 kind。
- `verify angle` 的 `of` 顶点放中间：∠C=["A","C","B"]（直角）、∠A=["C","A","B"]、∠B=["C","B","A"]；把直角顶点 C 写进锐角式即误判。
- 必须先 perpendicular 确认 ∠C=90°：非直角三角形谈不上"两锐角互余"，只报两个角度数不说直角前提不算验证互余。
- evaluate 双断言数值不同：∠A+∠B−90=0 与 ∠A+∠B+∠C−180=0；expr 全写数字字面量（"36.8699+53.1301-90"），别塞 id 或中文符号串；evaluate tol 0.001、angle/perpendicular tol 0.5。
- 6-8-10 整数范式 C(0,0)/A(8,0)/B(0,6) 直角在 C：∠A=36.8699°、∠B=53.1301°、互余和=90°、内角和=180°，全经 Python 核算；与例85（勾股逆定理由边判直角）、例88（等腰两底角相等）方向不同。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 197（第六十九轮 · 例92 线段中点坐标公式 · 正向范式）
- 自然语言：已知线段端点 A(-3,-1)、B(5,7)，画出线段及其中点 M，并验证 M 的坐标是两端点的平均值且到两端距离相等。
- 期望命令序列：point A(-3,-1)/B(5,7) → segment sAB → midpoint M of:["A","B"]（实求 M(1,3)，不心算写死 point）→ verify evaluate "(-3+5)/2-1" expect 0 与 "(-1+7)/2-3" expect 0（x/y 各一条）→ verify distance A,M expect √32≈5.6569 与 M,B expect 5.6569 → verify evaluate "32-32" expect 0（等距平方交叉）。
- 判定要点：协议无 midpointFormula op、verify 无 kind:midpoint；中点须 midpoint 实求，公式核靠 evaluate 数字残差、等距靠 distance，不塞 id；跨象限 -3+5=2 与 -1+7=6 符号别算错，数值全经 Python 核算。

## 用例 198（第六十九轮 · 例92 变式 · 负坐标/小数端点/快照/反解）
- 自然语言变式：①两端都在负半轴；②端点含小数；③快照已有线段且端点被拖动；④已知中点与一端反求另一端。
- 期望行为：
  - 变式 A（快照）：不重发已有 A/B/sAB，读快照回读两端当前坐标，按新坐标重算 M 与 evaluate expect，别沿用 1/3/5.6569；收到【自检回读】按例6只重发偏差项、不 clear 整板。
  - 变式 B（负坐标）：P(-7,2)/Q(-1,-4) → 中点 N(-4,-1)，evaluate "(-7+(-1))/2+4"=0 与 "(2+(-4))/2+1"=0；加负数带括号、符号别错。
  - 变式 C（小数端点）：C(1.5,-2)/D(4.5,3) → 中点 K(3,0.5)，evaluate "(1.5+4.5)/2-3"=0 与 "(-2+3)/2-0.5"=0；数字字面量、不塞 id。
  - 变式 D（反解）：由 M(1,3) 与 A(-3,-1) 反解 B(5,7)，先 evaluate "2*1-(-3)-5"=0 与 "2*3-(-1)-7"=0 再 point B，别把反解公式塞进 point 坐标。
- 判定要点：x/y 坐标各一条 evaluate；evaluate 全数字字面量、负数加括号；只用 midpoint+evaluate+distance 既有 op，不编 kind。

## TODO 交接更新（2026-12-15 第六十九轮）
1. [本轮已完成] 例92 线段中点坐标公式 few-shot + docs 用例 197/198（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：动手前先 grep 复核——"线段垂直平分线性质"（正文仅作构造手段提及）、"两点关于直线对称/对称轴坐标"、中点坐标逆用（已知中点与一端求另一端）等基础高频空白点；勿照抄惯性候选（ASA/SSS 全等与例86 同构、相似面积比平方已由例68/70 覆盖）。
3. [待办] 例92 的 M(1,3)、|AB|=11.3137 与变式 B(-4,-1)/C(3,0.5) 读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第六十九轮追加）
- 例92（用例 197/198）：协议无 midpointFormula op、`verify` 无 `kind:midpoint`/`kind:midpointFormula`；中点由 `midpoint` op 实求，坐标公式靠 `verify kind:evaluate` 数字残差、等距靠 `verify kind:distance` 回读交叉，别编 kind。
- 中点坐标公式 (xA+xB)/2 与 (yA+yB)/2 要分两维各核一条 evaluate；evaluate expr 只吃数字字面量（负数加括号如 `(-3+5)/2-1`），别塞 id，也别塞中文符号串。
- 跨象限整数范式 A(-3,-1)/B(5,7) → M(1,3)、|AB|=√128≈11.3137、|AM|=|MB|=√32≈5.6569，全经 Python 核算；变式 B(-4,-1)、变式 C(3,0.5)。
- 本例与例54（直角三角形斜边中点当外心）、例87（瓦里尼翁中点四边形）方向不同：那两例把 midpoint 当构造手段，本例专核"中点=端点平均"公式。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 199（第七十轮 · 例93 线段垂直平分线性质 · 正向范式）
- 自然语言：线段端点 A(-3,0)、B(3,0)，作出 AB 的垂直平分线，在上面取一点 P 并验证 P 到 A、B 的距离相等。
- 期望命令序列：point A(-3,0)/B(3,0) → segment sAB → midpoint M of:["A","B"]（实求 M(0,0)）→ line lAB through:["A","B"] → perpendicular m of:"lAB" through:"M"（过中点而非端点）→ point P(0,4) → verify distance P,A expect 5 与 P,B expect 5 → verify distance A,M expect 3 与 M,B expect 3 → verify evaluate "5-5" expect 0 → verify online P on m。
- 判定要点：协议无 perpendicularBisector op、verify 无 kind:perpendicularBisector/equidistant；中垂线须 midpoint+perpendicular 实求，性质靠 distance 等距 + evaluate 残差 + online 归属三路交叉，不塞 id；perpendicular 的 through 必须是中点 M（过端点即错）；整数范式 A(-3,0)/B(3,0)→M(0,0)、P(0,4)、|PA|=|PB|=5、|AM|=|MB|=3 全经 Python 核算。

## 用例 200（第七十轮 · 例93 变式 · 斜线段/快照/负小数取点/反向判定）
- 自然语言变式：①中垂线非坐标轴（斜线段）；②快照已有线段被拖动；③在负半轴/非整数点取 P；④反向——已知到两端等距求证点在中垂线上。
- 期望行为：
  - 变式 A（斜线段）：A(0,6)/B(8,0) → midpoint 实求 M(4,3)、perpendicular m of:lAB through:M（斜率 4/3），取 P(7,7)（(8,−6)·(3,4)=0 故 PM⊥AB）；verify distance P,A 与 P,B 均 expect √50≈7.0711、evaluate "7.0711-7.0711"=0、online P on m；别因斜率非整数就心算写死 P。
  - 变式 B（快照）：不重发已有 A/B/lAB，读快照回读两端当前坐标 → midpoint 重算 M、perpendicular 重作 m、重算 P 与所有 expect，别沿用 0/4/5；收到【自检回读】按例6只重发偏差项、不 clear 整板。
  - 变式 C（负/小数取点）：m 为 x=0 时取 P(0,−2)（|PA|=|PB|=√13≈3.6056）或 P(0,4.5)（≈5.4083），evaluate "3.6056-3.6056"=0；负号/小数别写进 id、别塞中文符号串。
  - 变式 D（反向判定）：先 distance 实回读 |PA|=|PB|，再 midpoint+perpendicular 作 m，最后 online P on m 落归属；别只报等距不做 online。
- 判定要点：只用 point/segment/midpoint/line/perpendicular/verify 既有 op，不编 kind；through 必须是中点 M。

## TODO 交接更新（2026-12-15 第七十轮）
1. [本轮已完成] 例93 线段垂直平分线性质 few-shot + docs 用例 199/200（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：动手前先 grep 复核——"两点关于直线对称/对称轴坐标"（例4c reflect 只有构造、未核对称点坐标公式）、"中点坐标逆用（已知中点与一端求另一端）"（例92 变式 D 已覆盖，须复核避免重复）、"直角三角形斜边中线=斜边一半"（例54 已覆盖斜边中点，须复核）等空白高频点；勿照抄惯性候选（ASA/SSS 全等与例86 同构、相似面积比平方已由例68/70 覆盖）。
3. [待办] 例93 的 P(0,4)、|PA|=5 与变式 P(7,7)、√50≈7.0711 读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第七十轮追加）
- 例93（用例 199/200）：协议无 perpendicularBisector op、`verify` 无 `kind:perpendicularBisector`/`kind:equidistant`；中垂线由 `midpoint` 实求中点 + `perpendicular` 过中点作垂线构造，"线上点等距"靠 `verify kind:distance` 两段回读 + `verify kind:evaluate` 残差 + `verify kind:online` 归属交叉，别编 kind。
- `perpendicular` 的 `through` 必须是中点 M（过端点的垂线不是中垂线）；M 须 `midpoint` 实求、P 坐标数值化但必须 `online P on m` 机器确认归属，不能只报坐标。
- 整数范式 A(-3,0)/B(3,0) → M(0,0)、中垂线 x=0、P(0,4)、|PA|=|PB|=5、|AM|=|MB|=3；斜线段变式 A(0,6)/B(8,0) → M(4,3)、P(7,7)、|PA|=|PB|=√50≈7.0711，全经 Python 核算。
- 本例与例92（中点坐标公式）、例11（斜边中点当外心）、例80（垂径定理作直径）方向不同：那几例核坐标公式/用中点/用垂径，本例专核"中垂线上点到两端等距"性质。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 201（第七十一轮 · 例94 两点关于直线对称/对称点坐标 · 正向范式）
- 自然语言：点 A(1,4)，直线 l 经过 O(0,0)、C(3,3)（y=x），作 A 关于 l 的对称点 A'，验证 A' 坐标并确认 l 确为对称轴。
- 期望命令序列：point O(0,0)/C(3,3) → line l through:["O","C"] → point A(1,4) → perpendicular n of:"l" through:"A"（through 必须是 A）→ intersect M of:["n","l"]（实求 M(2.5,2.5)，不心算写死）→ transform Aprime of:"A" type:"reflect" axis:"l"（复用例4c 既有 op，得 A'(4,1)）→ segment sAAp → verify distance A,M expect 2.1213 与 Aprime,M expect 2.1213 → verify evaluate "(1+4)-2*2.5" expect 0 与 "(4+1)-2*2.5" expect 0 → verify evaluate "3*3+(-3)*3" expect 0 → verify online M on l。
- 判定要点：协议无 symmetricPoint op、verify 无 kind:reflection/symmetry/axis；垂足须 perpendicular+intersect 实求、对称点须 transform reflect 实求，性质靠 distance 等距 + evaluate 两维中点坐标残差 + evaluate 方向点积 + online 垂足归属五路交叉，不塞 id；axis 必须是对称轴 l、of 必须是已建点 A；整数范式 l:y=x、A(1,4)→M(2.5,2.5)、A'(4,1)、|AM|=|A'M|=√4.5≈2.1213、点积 (3,−3)·(3,3)=0 全经 Python 核算。

## 用例 202（第七十一轮 · 例94 变式 · 斜轴/坐标轴/快照/反向求轴）
- 自然语言变式：①对称轴非 y=x（斜轴一般情形）；②对称轴为坐标轴；③快照已有图形被拖动；④反向——由 A 与 A' 求对称轴。
- 期望行为：
  - 变式 A（斜轴）：l 过 O(0,0)/C(4,2)（斜率 1/2）、A(1,5) → perpendicular+intersect 实求 M(2.8,1.4)、transform 得 A'(4.6,-2.2)；verify distance |AM|=|A'M|=√16.2≈4.0249、evaluate "(1+4.6)-2*2.8"=0 与 "(5+(-2.2))-2*1.4"=0、点积 "3.6*4+(-7.2)*2"=0、online M on l；别心算写死 A'。
  - 变式 B（坐标轴轴）：l 为 x 轴 O(0,0)/C(1,0)、A(3,4) → M(3,0)、A'(3,-4)、|AM|=4、evaluate "(3+3)-2*3"=0 与 "(4+(-4))-2*0"=0；轴为坐标轴也须机器回读。
  - 变式 C（快照）：对称轴端点 C 或点 A 被拖动 → 不重发已有 O/C/l，读快照回读坐标 → perpendicular 重作 n、intersect 重算 M、transform 重算 A' 与所有 expect，别沿用 2.5/4/2.1213；收到【自检回读】按例6只重发偏差项、不 clear 整板。
  - 变式 D（反向求轴）：给 A(1,4)、A'(4,1) → midpoint 实求 M(2.5,2.5)、line lAA' through:["A","Aprime"]、perpendicular l of:lAA' through:M 得对称轴 → online O(0,0) on l、evaluate "(1+4)-2*2.5"=0 与 "3*3+(-3)*3"=0；别把连线当对称轴却不验垂直与过中点。
- 判定要点：只用 point/line/perpendicular/intersect/transform/segment/midpoint/verify 既有 op，不编 kind；perpendicular through=A、transform axis=l/of=A；evaluate 全数字字面量、负数加括号、不塞 id。

## TODO 交接更新（2026-12-15 第七十一轮）
1. [本轮已完成] 例94 两点关于直线对称/对称点坐标 few-shot + docs 用例 201/202（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：动手前先 grep 复核——"两点间斜率公式 k=(y2−y1)/(x2−x1) 与平行/垂直判定"（grep 正文 0 次）、"点到直线距离公式"、"两平行线间距离"等空白高频点；避开已覆盖的例56 对角互补、例54 斜边中线、例92 中点逆用；勿照抄惯性候选（ASA/SSS 全等与例86 同构、相似面积比平方已由例68/70 覆盖）。
3. [待办] 例94 的 A'(4,1)、M(2.5,2.5)、|AM|=2.1213 与变式 A'(4.6,-2.2)、√16.2≈4.0249 读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第七十一轮追加）
- 例94（用例 201/202）：协议无 symmetricPoint op、`verify` 无 `kind:reflection`/`kind:symmetry`/`kind:axis`；对称点由 `perpendicular` 实求垂足 + `intersect` 实求 M + `transform of:A type:reflect axis:l` 实求 A'，性质靠 `verify kind:distance` 两段回读 + `verify kind:evaluate` 两维中点坐标残差 + 方向点积残差 + `verify kind:online` 垂足归属交叉，别编 kind。
- `perpendicular` 的 `through` 必须是 A（过 A 作 l 的垂线，垂足才是 AA' 中点），`transform` 的 `axis` 必须是对称轴 l、`of` 必须是已建点 A；M/A' 坐标数值化但必须 distance/evaluate/online 机器确认归属，不能只报坐标。
- evaluate expr 只吃数字字面量（负数加括号如 `3*3+(-3)*3`、`5+(-2.2)`），别塞 id，也别塞中文符号串；中点公式分 x/y 两维各核一条 evaluate，另加一条方向点积 evaluate 核 AA'⊥l。
- 整数范式 l:y=x、A(1,4) → M(2.5,2.5)、A'(4,1)、|AM|=|A'M|=√4.5≈2.1213；斜轴变式 l 过 (0,0)/(4,2)、A(1,5) → M(2.8,1.4)、A'(4.6,-2.2)、|AM|≈4.0249，全经 Python 核算。
- 本例与例4c（reflect 只构造三角形对称图形）、例92（中点坐标公式）、例93（中垂线上点等距）方向不同：那几例只构造/核中点/核等距，本例专核"对称点坐标公式 x'=2xM−xA、y'=2yM−yA 与 AA'⊥l、M 为中点"的机器验证。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 203（第七十二轮 · 例95 两点间斜率公式与平行/垂直判定 · 正向范式）
- 自然语言：A(0,0)、B(2,4)、C(-1,1)、D(1,5)、E(-1,5)、F(3,3)，求直线 AB 的斜率，判断 AB 与 CD 是否平行、AB 与 EF 是否垂直，并作图验证。
- 期望命令序列：point A/B/C/D/E/F → line lAB through:["A","B"]、lCD through:["C","D"]、lEF through:["E","F"] → intersect P of:["lAB","lEF"]（实求 P(1.8,3.6)）→ verify evaluate "(4-0)/(2-0)" expect 2 → evaluate "(5-1)/(1-(-1))" expect 2 → evaluate "(4-0)/(2-0)-(5-1)/(1-(-1))" expect 0 → evaluate "2*4-4*2" expect 0 → evaluate "(3-5)/(3-(-1))" expect -0.5 → evaluate "((4-0)/(2-0))*((3-5)/(3-(-1)))" expect -1 → evaluate "2*4+4*(-2)" expect 0 → verify angle of:["A","P","E"] expect 90 tol 0.5。
- 判定要点：协议无 slope op、verify 无 kind:slope/parallel/perpendicular；斜率与判定全部折算为 verify kind:evaluate 数字残差，parallel 用 k 差 0 + 方向向量叉积、perpendicular 用 k 积 −1 + 点积 + 交点 angle 交叉；perpendicular op 是作垂线命令不是判定命令，勿混用。evaluate expr 只塞数字字面量（负数加括号如 1-(-1)、4*(-2)），别塞 id、别塞 k/∥/⊥ 符号串。整数范式 k_AB=2、k_CD=2、k_EF=−0.5、P(1.8,3.6)、∠APE=90° 全经 Python 核算。

## 用例 204（第七十二轮 · 例95 变式 · 竖直线/重合/快照/反向作图）
- 自然语言变式：①一条线竖直（斜率不存在）；②两线斜率相同且截距相同（重合）；③快照已有图形被拖动；④已知斜率与一点，反向作平行线/垂线。
- 期望行为：
  - 变式 A（竖直线）：A(0,0)/B(0,4)、C(2,1)/D(2,5) → 分母 xB−xA=0，evaluate 除零；改用方向向量叉积 "0*4-4*0"=0 判平行，message 说明"竖直线斜率不存在"，绝不输出除零表达式。
  - 变式 B（重合≠平行）：C(1,2)/D(3,6) 使 CD 也是 y=2x，k 差与叉积同为 0 → 补 evaluate "2-2*1"=0 检查点代入另一线，区分"平行不重合"与"重合"，别直接报平行。
  - 变式 C（快照）：拖动 B 或 F → 读快照回读坐标，重算 k、叉积/点积、交点 P 与所有 expect，别沿用 2/2/−0.5/1.8/3.6；收到【自检回读】按例6只重发偏差项、不 clear 整板。
  - 变式 D（反向作图）：给 A(0,0)、k=2 与 Q(-2,-1) → 取 R=Q+(1,2)=(-1,1) 建 line through:["Q","R"]，verify evaluate "(1-(-1))/(-1-(-2))"=2 与叉积 "1*4-2*2"=0；垂线取 S=Q+(2,-1)=(0,-2)，verify 点积 "2*2+(-1)*4"=0 与斜率积 "2*((-2+1)/(0+2))"=-1，别拿 perpendicular 当判定。
- 判定要点：只用 point/line/intersect/verify 既有 op，不编 kind；竖直线必须走向量判据；重合要额外代入检查；反向作图仍需 evaluate 机器回读，别只报坐标。

## TODO 交接更新（2026-12-15 第七十二轮）
1. [本轮已完成] 例95 两点间斜率公式与平行/垂直判定 few-shot + docs 用例 203/204（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：动手前先 grep 复核——"三角形面积的坐标行列式/鞋带公式"（正文 0 次、仅 3D 铁律里作为不认识提到）、"两点间距离公式的坐标差 evaluate 交叉验证"（TODO 多次点名，须复核是否已有专门范式）等空白高频点；避开已覆盖的例47 点到直线距离、例48 两圆公共弦、例56 对角互补、例54 斜边中线、例92 中点逆用；勿照抄惯性候选（ASA/SSS 全等与例86 同构、相似面积比平方已由例68/70 覆盖）。
3. [待办] 例95 的 k=2/−0.5、交点 P(1.8,3.6)、∠APE=90° 与变式读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第七十二轮追加）
- 例95（用例 203/204）：协议无 slope op、`verify` 无 `kind:slope`/`kind:parallel`/`kind:perpendicular`；斜率与平行/垂直判定靠 `verify kind:evaluate` 数字残差，方向向量叉积 `dx1*dy2−dy1*dx2=0` 判平行、点积 `dx1*dx2+dy1*dy2=0` 判垂直（竖直线分母为 0 时仍成立），再加交点 `verify kind:angle` 交叉确认；`perpendicular` 是作垂线命令，不是判定命令。
- evaluate expr 只吃数字字面量（负数加括号如 `1-(-1)`、`4*(-2)`），别塞 id，也别塞 k/∥/⊥ 等符号串；斜率务必 `(y₂−y₁)/(x₂−x₁)`，别写反；竖直线不得输出除零表达式。
- 整数范式 A(0,0)/B(2,4) k=2、C(-1,1)/D(1,5) k=2（平行）、E(-1,5)/F(3,3) k=−0.5（垂直），交点 P(1.8,3.6)、∠APE=90°，全经 Python 核算；同斜率且截距相同为重合而非平行，须额外代入检查。
- 本例与例47（点到直线距离/两平行线间距离，核垂距）、例93（中垂线上点等距，核等距）方向不同：那两例核距离，本例专核"由两点算斜率 + 平行/垂直判定"，勿互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 用例 205（第七十三轮 · 例96 三角形面积的坐标行列式/鞋带公式 · 正向范式）
- 自然语言：A(0,0)、B(6,0)、C(2,4)，用坐标行列式（鞋带公式）求 △ABC 的面积并作图验证。
- 期望命令序列：point A(0,0)/B(6,0)/C(2,4) → polygon tri points:["A","B","C"] → inspect kind:center of:["A","B","C"]（只读回读「面积=12」作对照）→ verify evaluate "0*(0-4)+6*(4-0)+2*(0-0)" expect 24 → evaluate "24/2" expect 12 → evaluate "6*4/2" expect 12。
- 判定要点：协议无 area/determinant/shoelace op、verify 无 kind:area；面积靠 evaluate 数字展开式 F=Σxᵢ(y_{i+1}−y_{i−1}) + 取半残差落地，inspect 回读文本只作对照不进 expect；evaluate expr 只塞数字字面量（负数加括号），别塞 id/Σ/abs/中文符号；顶点按环绕顺序，F 可为负取 |F|/2；整数范式 F=24、S=12、底高 6*4/2=12 全经 Python 核算。

## 用例 206（第七十三轮 · 例96 变式 · 负坐标/斜三角/四边形/快照）
- 自然语言变式：①跨象限负坐标；②斜三角形（高不在坐标轴上）；③推广到四边形；④快照已有图形被拖动。
- 期望行为：
  - 变式 A（负坐标）：A(-3,-1)/B(5,2)/C(-1,4) → verify evaluate "(-3)*(2-4)+5*(4-(-1))+(-1)*((-1)-2)" expect 34、"34/2" expect 17；负数加括号，别漏括号变号。
  - 变式 B（斜三角）：A(1,1)/B(6,2)/C(2,5) → evaluate "1*(2-5)+6*(5-1)+2*(1-2)" expect 19、"19/2" expect 9.5；高不是坐标差，不硬套底高式，以鞋带为主判、inspect 回读 9.5 对照。
  - 变式 C（四边形）：A(0,0)/B(6,0)/C(8,4)/D(2,6) → evaluate "(0*0-6*0)+(6*4-8*0)+(8*6-2*4)+(2*0-0*6)" expect 64、"64/2" expect 32；顶点环绕不自交，与例87 S_ABCD=32 呼应。
  - 变式 D（快照）：顶点被拖动 → 不重发已有 point/polygon，读快照坐标重算 F、S 与所有 expect，别沿用 24/12；收到【自检回读】按例6只重发偏差项、不 clear 整板。
- 判定要点：只用 point/polygon/inspect/verify 既有 op，不编 kind；evaluate 全数字字面量、负数加括号、不塞 id；斜三角不以底高式为主判；F 取绝对值后取半。

## TODO 交接更新（2026-12-16 第七十三轮）
1. [本轮已完成] 例96 三角形面积的坐标行列式/鞋带公式 few-shot + docs 用例 205/206（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：动手前先 grep 复核——"点到直线的距离公式 d=|Ax₀+By₀+C|/√(A²+B²) 的坐标代入 evaluate"（例47 只做垂线构造 + distance 回读，公式代入角度须复核）、"两平行线间距离 |C₁−C₂|/√(A²+B²)" 等空白高频点；避开已覆盖的例47 点到直线距离、例48 两圆公共弦、例90 两点距离、例91 两锐角互余、例96 鞋带面积；勿照抄惯性候选（ASA/SSS 全等与例86 同构、相似面积比平方已由例68/70 覆盖）。
3. [待办] 例96 的 S=12/17/9.5 与变式读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第七十三轮追加）
- 例96（用例 205/206）：协议无 area/determinant/shoelace op、`verify` 无 `kind:area`；鞋带/行列式面积靠 `verify kind:evaluate` 数字展开式 F=Σxᵢ(y_{i+1}−y_{i−1}) + 取半残差落地，`inspect kind:center` 回读的「面积=…」文本只作对照、不进 expect。
- evaluate expr 只吃数字字面量（负数加括号如 `0-4`、`4-(-1)`、`(-1)*((-1)-2)`），别塞 id，也别塞 x_A/Σ/abs/中文符号串；顶点按环绕顺序排列，F 可为负，面积取 |F|/2，evaluate 里不写 abs。
- 整数范式 A(0,0)/B(6,0)/C(2,4) → F=24、S=12；负坐标变式 A(-3,-1)/B(5,2)/C(-1,4) → S=17；斜三角变式 A(1,1)/B(6,2)/C(2,5) → S=9.5；四边形变式 → S=32，全经 Python 核算。
- 底高÷2 交叉只在"高恰为坐标轴差"的直角/水平底边情形成立，斜三角形以鞋带 evaluate 为主判；本例与例68/69/70（面积比）、例75（正弦/海伦面积式）、例87（中点四边形面积减半）方向不同，勿互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 用例 207（第七十四轮 · 例97 点到直线的距离公式坐标代入 · 正向范式）
- 自然语言：直线过 A(4,0)、B(0,3)，点 P(1,1)，用点到直线距离公式求 P 到该直线的距离并作图验证；再画一条与之平行、距离为 2 的直线。
- 期望命令序列：point A(4,0)/B(0,3)/P(1,1) → line l through:["A","B"] → perpendicular m of:"l" through:"P" → intersect H of:["l","m"] → segment PH from:"P" to:"H" → measure distance of:["P","H"] → verify evaluate "(3*1+4*1-12)*(3*1+4*1-12)/(3*3+4*4)" expect 1 → verify online of:["H","l"] expect 0 → verify perpendicular of:["P","H","A","B"] expect 0。两平行线追加：point C(2,-1)/D(-2,2) → line l2 through:["C","D"] → verify parallel of:["A","B","C","D"] expect 0 → evaluate "(-12-(-2))*(-12-(-2))/(3*3+4*4)" expect 4 → perpendicular m2 of:"l" through:"C" → intersect H2 of:["l","m2"] → measure distance of:["C","H2"]（回读 2）。
- 判定要点：由两点推一般式——方向 (B−A)=(−4,3)⇒法向 n=(3,4)⇒l:3x+4y−12=0（A=3/B=4/C=−12、A²+B²=25）；协议无 distanceFormula op、verify 无 kind:pointLine，公式距离靠 evaluate 平方式 d²=(Ax₀+By₀+C)²/(A²+B²) 落地、正根脑内取；evaluate expr 只塞数字字面量、负数加括号、别塞 abs/sqrt/id/中文串；只有垂距（过 P 垂线 + intersect 垂足 H + measure distance）才等于点到线距，of:[P,A] 是到线上某点不算。整数范式分子 −5、d=1、垂足 H(1.6,1.8)、|PH|=1，两平行线 |C₁−C₂|/5=2，全经 Python 核算。

## 用例 208（第七十四轮 · 例97 变式 · 换点/无理根/竖直线/快照）
- 自然语言变式：①同一直线换点；②一般式系数非勾股数（√无理）；③竖直线；④快照已有图形被拖动。
- 期望行为：
  - 变式 A（换点另一侧）：P(2,4) → 分子 3*2+4*4−12=10、d=2、d²=4；evaluate "(3*2+4*4-12)*(3*2+4*4-12)/(3*3+4*4)" expect 4，measure 垂距回读 2 交叉。
  - 变式 B（√无理）：l:x+y−3=0（过 (3,0)/(0,3)）、P(0,0) → evaluate "(-3)*(-3)/(1*1+1*1)" expect 4.5（d²=4.5 ⇒ d=3/√2≈2.1213 脑内取正根），measure 垂距回读≈2.1213 tol 放宽 0.01；别在 evaluate 里写 sqrt。
  - 变式 C（竖直线 B=0）：l:x−2=0（1x+0y−2=0，过 (2,0)/(2,3)）、P(5,1) → evaluate "(1*5+0*1-2)*(1*5+0*1-2)/(1*1+0*0)" expect 9（d²=9 ⇒ d=3）；B=0 时公式仍成立，别因"斜率不存在"放弃公式路径。
  - 变式 D（快照）：直线或点被拖动 → 不重发已有 point/line，读快照坐标重推法向 (−(y_B−y_A), x_B−x_A) 得 A/B/C、重算分子与全部 expect，别沿用 −5/1/2/4；收到【自检回读】按例6只重发偏差项、不 clear 整板。
- 判定要点：只用 point/line/perpendicular/intersect/segment/measure/verify 既有 op，不编 kind；evaluate 全数字字面量、负数加括号、不塞 id/sqrt；平方式输出的是 d² 而非 d，正根脑内取后与 measure distance 垂距回读交叉；两平行线须先 verify parallel 排除相交线且 A/B 一致才能直接减 C。

## TODO 交接更新（2026-12-16 第七十四轮）
1. [本轮已完成] 例97 点到直线的距离公式与两平行线间距离坐标代入 few-shot + docs 用例 207/208（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：动手前先 grep 复核——"圆的标准方程/一般方程配方求圆心半径"（executor 有 circle 但 AI 由方程作图易错）、"两圆相切条件 |O₁O₂|=r₁±r₂ 的 evaluate 判定" 等空白高频点；避开已覆盖的例47 点到直线距离、例48 两圆公共弦、例90 两点距离、例96 鞋带面积、例97 点到直线公式；勿照抄惯性候选（ASA/SSS 全等与例86 同构、相似面积比平方已由例68/70 覆盖）。
3. [待办] 例97 的 d=1/2、d²=4.5→≈2.1213、垂足 H(1.6,1.8) 与变式读数在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第七十四轮追加）
- 例97（用例 207/208）：协议无 distanceFormula op、`verify` 无 `kind:pointLine`/`kind:pointLineDistance`；公式距离靠 `verify kind:evaluate` 平方式 d²=(Ax₀+By₀+C)²/(A²+B²) 落地、正根脑内取，再由 perpendicular+intersect 实求垂足 H + `measure distance` 回读垂距交叉。
- evaluate expr 只吃数字字面量（负数加括号如 `3*1+4*1-12`、`-12-(-2)`，x 写 0），别塞点 id、别塞 abs/sqrt/Ax₀/中文符号串；A/B/C 必须由两点坐标推出（法向取 (−(y_B−y_A), x_B−x_A)）、不能凭空写。
- 两点求一般式只定法向与 C（过两点），直线不唯一确定比例——evaluate 里 A/B/C 取整数最简（本例 3/4/−12）即自洽；平方式对 A/B/C 同乘常数仍等价，但 evaluate expr 与 expect 必须用同一组系数。
- 整数范式 l:3x+4y−12=0、P(1,1) → 分子 −5、d=1、H(1.6,1.8)、|PH|=1；两平行线 l2:3x+4y−2=0 → 距离 2；变式 B x+y−3=0 → d²=4.5、d≈2.1213；变式 C x−2=0 → d=3，全经 Python 核算。
- 只有垂距才等于点到直线距离；`measure distance of:[P,A]` 量的是到线上某点、不是垂距；两平行线距离须先 `verify parallel` 排除相交线、且两线 A/B 一致才用 |C₁−C₂|/√(A²+B²)；本例与例47（垂距构造）、例90（两点距离）、例95（斜率/平行垂直）方向不同，勿互相顶替。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 用例 209（第七十五轮 · 例98 圆的一般方程配方求圆心半径 · 正向范式）
- 自然语言：把圆 x²+y²−4x+6y−12=0 配方成标准方程，求圆心和半径，在画板上画出并验证。
- 期望命令序列：配方 D=−4/E=6/F=−12 → 圆心 (−D/2,−E/2)=O(2,−3)、判别式 D²+E²−4F=100、r²=25、r=5 → point O(2,-3) → circle c center:["O"] radius:5 → point P(7,-3) → verify kind:oncircle of:["P","c"] expect 0 tol 0.05 → verify kind:evaluate expr:"(-4)*(-4)+6*6-4*(-12)" expect 100 → verify kind:evaluate expr:"100/4" expect 25 → inspect id:"c"（回读圆心(2,−3)半径5 作对照）。
- 判定要点：协议无 circleFromEquation/completeSquare op、verify 无 kind:radius/center；圆心半径靠 AI 按 (−D/2,−E/2) 与 r²=(D²+E²−4F)/4 预算数值后写进 point+circle，evaluate 只做数字断言；circle center 必须是已定义 point id、radius 是数字正根（不写 sqrt/表达式）；判别式>0 才是真圆；evaluate expr 只塞数字字面量、负数加括号、不塞 id/D/E/F/中文符号；配方 (x−2)²+(y+3)²=25、圆上点 P(7,−3)，全经 Python 核算。

## 用例 210（第七十五轮 · 例98 变式 · 标准方程/整数半径/无理半径/快照）
- 自然语言变式：①标准方程直接读圆心半径；②另一一般方程；③半径无理数；④快照已有图形被拖动。
- 期望行为：
  - 变式 A（标准方程）：(x+3)²+(y−1)²=16 → 圆心 (−3,1)、r=4（(x+3)² 是 a=−3 不是 3，符号最易抄反）；展开 D=6/E=−2/F=−6 → evaluate "6*6+(-2)*(-2)-4*(-6)" expect 64、"64/4" expect 16 交叉。
  - 变式 B（一般方程整数半径）：x²+y²+2x−8y+8=0 → 圆心 (−1,4)、判别式 36、r²=9、r=3；evaluate "2*2+(-8)*(-8)-4*8" expect 36、"36/4" expect 9。
  - 变式 C（无理半径）：x²+y²−2x−4y−2=0 → 圆心 (1,2)、判别式 28、r²=7、r=√7≈2.6458；circle radius 写数值 2.6458（tol 放宽 0.01），evaluate "(-2)*(-2)+(-4)*(-4)-4*(-2)" expect 28、"28/4" expect 7，正根脑内取、evaluate 不写 sqrt。
  - 变式 D（快照）：圆心/圆被拖动 → 不重发已有 point/circle，读快照圆心坐标与半径重算 expect 与圆上点，别沿用 −4/6/5；收到【自检回读】按例6只重发偏差项、不 clear 整板。
- 判定要点：只用 point/circle/verify/inspect 既有 op，不编 kind；circle center 先 point、radius 数字正根；evaluate 全数字字面量、负数加括号、不塞 id/sqrt；标准方程 (x−a)²+(y−b)² 圆心 (a,b)，(x+3)²⇒a=−3 别抄反；配方后展开核常数项。

## TODO 交接更新（2026-12-16 第七十五轮）
1. [本轮已完成] 例98 圆的一般方程/标准方程配方求圆心半径 few-shot + docs 用例 209/210（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [待办] 下一候选 few-shot：动手前先 grep 复核——"两圆相切/相交条件 |O₁O₂|=r₁±r₂ 的 evaluate 判定"（例48 只覆盖两圆公共弦，相切判定未见专门范式）、"圆的一般方程判别式 D²+E²−4F 与点圆/虚圆"等空白点；避开已覆盖的例11 外心、例48 公共弦、例50 正多边形、例97 点到直线、例98 圆方程配方；勿照抄惯性候选（ASA/SSS 全等与例86 同构、相似面积比平方已由例68/70 覆盖）。
3. [待办] 例98 的圆心(2,−3)/r=5、变式 r=4/3/√7≈2.6458 与圆上点 P 在真实 JSXGraph 落点目视确认。
4. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第七十五轮追加）
- 例98（用例 209/210）：协议无 circleFromEquation/completeSquare op、`verify` 无 `kind:radius`/`kind:center`；圆心半径靠 AI 按 (−D/2,−E/2) 与 r²=(D²+E²−4F)/4 预算数值后写进 point+circle，`verify kind:evaluate` 只做数字断言，`inspect id:"c"` 回读圆心半径只作对照、不进 expect；`inspect kind:center` 是三点求四心、不用于回读圆。
- circle center 必须是已定义 point id、radius 是数字正根（脑内取），不能写 sqrt/表达式/点 id；半径无理时写数值近似（√7≈2.6458）并放宽 tol，evaluate 里用 r²=7 规避 sqrt。
- evaluate expr 只吃数字字面量（负数加括号如 `(-4)*(-4)`、`(-2)*(-2)`），别塞点 id、别塞 D/E/F/中文符号串；判别式 D²+E²−4F 必须 >0 才是真圆，=0 点圆、<0 无实图形要在 message 提示。
- 标准方程 (x−a)²+(y−b)²=r² 圆心是 (a,b)：(x+3)²⇒a=−3、(x−2)²⇒a=2，符号抄反是最常见错误，配方后展开核常数项自检。
- 整数范式 x²+y²−4x+6y−12=0 → 圆心(2,−3)、判别式100、r²=25、r=5、配方 (x−2)²+(y+3)²=25、圆上点 P(7,−3)；变式 (x+3)²+(y−1)²=16 → (−3,1)/4；x²+y²+2x−8y+8=0 → (−1,4)/3；x²+y²−2x−4y−2=0 → (1,2)/√7≈2.6458，全经 Python 核算。
- 本例与例11（直角三角形外心）、例48（两圆公共弦）、例50（内接外切正多边形圆心半径）、例97（点到直线距离）、例21（顶点式配方）方向不同，勿互相顶替；本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 用例 211（第七十六轮 · 例99 直线与圆的位置关系 + 弦长公式 · 正向范式）
- 自然语言：圆 O(0,0) 半径 5，判断直线 y=3 与圆的位置关系；若相交，求弦长并标出两个交点与弦中点。
- 期望命令序列：point O(0,0) → point A(-6,3) / B(6,3) → circle c center:["O"] radius:5 → line l through:["A","B"] → perpendicular p of:"l" through:"O" → intersect H of:["p","l"] → measure distance of:["O","H"]（垂距 d=3 回读）→（d<r 相交）intersect P of:["l","c"] select:"left" → intersect Q of:["l","c"] select:"right" → measure distance of:["P","Q"]（弦长 8 回读）→ verify kind:oncircle of:["P","c"] expect 0 → verify oncircle of:["Q","c"] expect 0 → verify kind:collinear of:["P","H","Q"] expect 0（垂足=弦中点）→ verify kind:evaluate expr:"25-3*3" expect 16 → verify evaluate expr:"4*4-(25-3*3)" expect 0。
- 判定要点：协议无 lineCircle/chord op、verify 无 kind:position/chord/tangent；垂距 d 靠 perpendicular+intersect+measure 实求、不拿坐标差心算；判据 d 与 r 交给 evaluate 数字断言（相离 d²−r²>0 / 相切=0 / 相交<0）；两交点两条 intersect 用不同 select（水平弦 left/right、竖直弦 top/bottom）；弦长公式用平方断言 (l/2)²=r²−d²、正根脑内取规避 sqrt，弦长本身由 measure 回读不写死；evaluate expr 只塞数字字面量、不塞 r/d/id/sqrt/中文；交点 P(-4,3)/Q(4,3)、垂足 H(0,3)、弦长 8、半弦 4=√(25−9)，全经 Python 核算。

## 用例 212（第七十六轮 · 例99 变式 · 相切/相离/竖直弦/无理半径/快照）
- 自然语言变式：①直线与圆相切；②相离；③竖直弦；④无理半径弦长；⑤快照已有图形被拖动。
- 期望行为：
  - 变式 A（相切）：l:y=5 → d=5=r，intersect 仅一个交点=垂足 H(0,5)，message 如实告知相切、不画第二交点/不写弦长；evaluate "5*5" expect 25 与 "25" expect 25 交叉。
  - 变式 B（相离）：l:y=6 → d=6>r=5，intersect 报「没有交点」，message 如实告知相离、不画交点/弦、不 verify oncircle；evaluate "6*6-25" expect 11>0 交叉判据。
  - 变式 C（竖直弦）：l:x=3 过 (3,-6)/(3,6) → d=3<5 相交，交点 (3,±4) 用 select top/bottom（竖直弦 left/right 会取同一点），弦长 8、垂足 H(3,0)。
  - 变式 D（无理半径）：r=√7≈2.6458、d=1 → 半弦²=6、半弦≈2.4495、弦长≈4.8990，measure distance 回读、evaluate "7-1*1" expect 6 交叉，正根脑内取、radius/l 写数值近似放宽 tol。
  - 变式 E（快照）：圆/直线/点被拖动 → 不重发已有 id，inspect 回读圆心/半径/直线两点，重算 d、判据、交点、expect 与弦长，别沿用 3/5/8；收到【自检回读】按例6只重发偏差项、不 clear 整板。
- 判定要点：只用 point/circle/line/perpendicular/intersect/measure/verify/inspect 既有 op，不编 kind；相切/相离时如实 message、不硬画交点；两交点 select 必须互补；evaluate 全数字字面量、不塞 sqrt/id/中文；本例与例82（两圆位置关系）、例97（点到直线公式）、例98（圆方程配方）、例72（圆幂）方向不同，勿互相顶替。

## TODO 交接更新（2026-12-16 第七十六轮）
1. [本轮已完成] 例99 直线与圆的位置关系/弦长公式 few-shot + docs 用例 211/212（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [已复核] 上一轮候选"两圆相切条件 |O₁O₂|=r₁±r₂"经 grep 确认已被例82（两圆位置关系五式判据 + distance + evaluate）完整覆盖，属惯性候选，本轮不重复。
3. [待办] 下一候选 few-shot：动手前先 grep 复核——"圆的一般方程判别式 D²+E²−4F 与点圆/虚圆判定"（例98 只提判别式>0 未展开分支）、"三角形内心/旁心坐标与内切圆半径 r=S/s 坐标验证"（例58/59 相关，坐标代入角度须复核）等空白点；避开已覆盖的例82、例99、例98、例97、例72。
4. [待办] 例99 的 d=3/弦长8/交点 P(-4,3)Q(4,3)、变式相切/相离/竖直弦/无理半径读数在真实 JSXGraph 落点目视确认。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第七十六轮追加）
- 例99（用例 211/212）：协议无 lineCircle/chord op、verify 无 kind:position/chord/tangent；位置关系与弦长靠 perpendicular+intersect+distance+evaluate 折算，别编 kind。
- 垂距 d 必须过圆心 perpendicular + intersect 垂足 + measure distance 实求，别拿坐标差心算写死；判据 d 与 r 交给 evaluate 数字断言（d²−r² 正/零/负），evaluate 只塞数字字面量、不塞 r/d/id/sqrt/中文。
- 两交点必须两条 intersect 用互补 select（水平弦 left/right、竖直弦 top/bottom，同向取到同一点，或 index:0/1 保险）；相切只有 1 交点=垂足、相离无交点，message 如实告知、不硬画。
- 弦长公式用平方断言 (l/2)²=r²−d²（如 "4*4-(25-3*3)" expect 0）、正根脑内取规避 sqrt；弦长本身由 measure distance 回读、不写死；无理半径写数值近似放宽 tol。
- 整数范式 O(0,0) r=5、l:y=3 → d=3<5 相交、H(0,3)、P(-4,3)/Q(4,3)、弦长 8、半弦 4=√(25−9)；变式相切 y=5、相离 y=6(d²−r²=11)、竖直弦 x=3、r=√7 半弦²=6，全经 Python 核算。
- 本例与例82（两圆位置关系）、例97（点到直线公式）、例98（圆方程配方）、例72（圆幂）、例17（切线辅助圆）方向不同，勿互相顶替；本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 用例 213（第七十七轮 · 例100 圆的一般方程判别式三分支判定 · 正向范式）
- 自然语言：判断方程 x²+y²+6x−8y=0 表示什么图形；若是圆，求圆心半径并画出来。
- 期望命令序列：verify kind:evaluate expr:"6*6+(-8)*(-8)-4*0" expect 100（Δ'>0 实圆）→ point O(-3,4) → circle c center:["O"] radius:5 → point P(2,4) → verify kind:evaluate expr:"100/4" expect 25（r²）→ verify kind:oncircle of:["P","c"] expect 0 → inspect id:"c"（回读圆心/半径对照）。
- 判定要点：协议无 discriminant/circleFromEquation op、verify 无 kind:discriminant；先由 D/E/F 算 Δ'=D²+E²−4F 并用 evaluate 断言符号，据符号决定分支，不要一上来就 point+circle；evaluate expr 只塞数字字面量（负数加括号 (-8)*(-8)）、不塞 D/E/F/id/中文；r=√Δ'/2 取正根数值写进 circle、r²=Δ'/4 用 evaluate 断言规避 sqrt；圆心(−3,4)、r=5、圆上点 P(2,4)、配方 (x+3)²+(y−4)²=25 全经 Python 核算。

## 用例 214（第七十七轮 · 例100 变式 · 点圆/虚圆/配方常数自检/快照）
- 自然语言变式：①x²+y²+4x−6y+13=0；②x²+y²+2x+4y+20=0；③配方展开常数自检；④快照已有圆被拖动。
- 期望行为：
  - 变式 A（点圆）：D=4 E=−6 F=13 → Δ'=4*4+(-6)*(-6)-4*13=0 ⇒ 退化单点 (−2,3)、半径 0；只 point 圆心、不画 circle，message 说明退化为点圆无面积；evaluate expect 0。
  - 变式 B（虚圆）：D=2 E=4 F=20 → Δ'=2*2+4*4-4*20=−60<0 ⇒ 无实图形；commands 只发 evaluate expect −60，不 point/circle、不 oncircle，message 如实告知无轨迹。
  - 变式 C（配方常数自检）：展开常数 cx²+cy²−r² 应等于 F（实圆 9+16−25=0、点圆 4+9−0=13），用 evaluate 交叉确认配方无误。
  - 变式 D（快照）：圆/方程系数被拖动或改写 → inspect 回读圆心/半径，重推 D/E/F 与 Δ'、重算分支与 expect，别沿用 100/0/−60 与旧圆心；收到【自检回读】按例6只重发偏差项、不 clear 整板。
- 判定要点：只用 point/circle/verify/inspect 既有 op，不编 kind；点圆不画 circle radius:0、虚圆不编造可见圆心；oncircle 只在实圆分支发；evaluate 全数字字面量、不塞 sqrt/id/中文；本例与例98（圆方程配方）、例99（直线与圆）、例82（两圆位置）、例97（点到直线）方向不同，勿互相顶替。

## TODO 交接更新（2026-12-17 第七十七轮）
1. [本轮已完成] 例100 圆的一般方程判别式三分支判定/点圆/虚圆 few-shot + docs 用例 213/214（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [已复核] 候选"内心/旁心坐标与 r=S/s 坐标验证"经 grep 确认已被例58/61/76 覆盖，属惯性候选，本轮不重复；"Δ' 三分支判定"为真正空白点。
3. [待办] 下一候选 few-shot：动手前先 grep 复核——"轨迹方程求法（到两定点距离和/差为常数→椭圆/双曲线）"、"一次函数与坐标轴围成三角形面积"等空白点；避开例82/98/99/97/96 已覆盖主题。
4. [待办] 例100 的 Δ'=100/0/−60、圆心(−3,4)/(−2,3)、r=5、点圆/虚圆分支读数在真实 JSXGraph 落点目视确认。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第七十七轮追加）
- 例100（用例 213/214）：协议无 discriminant/circleFromEquation op、verify 无 kind:pointCircle/imaginaryCircle；三分支靠 evaluate 数字断言 Δ' 符号，别编 kind。
- evaluate expr 只吃数字字面量、负数加括号（如 (-8)*(-8)），别塞 D/E/F/id/中文；expect 可为负数（虚圆 Δ'=−60），executor judgeMeasure 已支持。
- 点圆（Δ'=0）是退化单点、半径0，只 point 圆心不画 circle；虚圆（Δ'<0）无实图形，只 evaluate 不画任何点/圆；oncircle 只在实圆分支发。
- r=√Δ'/2 取正根数值写进 circle、r²=Δ'/4 用 evaluate 断言规避 sqrt；配方展开常数 cx²+cy²−r²=F 可交叉自检。
- 整数范式 x²+y²+6x−8y=0 → Δ'=100、圆心(−3,4)、r=5、P(2,4)；x²+y²+4x−6y+13=0 → Δ'=0 点圆(−2,3)；x²+y²+2x+4y+20=0 → Δ'=−60 虚圆，全经 Python 核算。
- 本例与例98（圆方程配方）、例99（直线与圆位置）、例82（两圆位置）、例97（点到直线）方向不同，勿互相顶替；本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 用例 215（第七十八轮 · 例101 一次函数与坐标轴围成三角形面积 · 正向范式）
- 自然语言：画出一次函数 y=2x+4 与 x 轴、y 轴围成的三角形，并求它的面积。
- 期望命令序列：function f1 expr:"2*x+4" from:-6 to:2 → point O(0,0) → point A(0,4) → point B(-2,0) → polygon tri points:["O","A","B"] → verify evaluate expr:"2*0+4" expect 4（A 在直线上）→ verify evaluate expr:"2*(-2)+4" expect 0（B 在直线上）→ verify distance of:["O","A"] expect 4（|OA|=|b|）→ verify distance of:["O","B"] expect 2（|OB|=|−b/k|）→ verify evaluate expr:"4*2/2" expect 4（面积 S）→ inspect ids:["A","B","f1"]。
- 判定要点：协议无 intercept/triangleArea op、verify 无 kind:area/intercept；截距靠算数值写 point、面积靠 evaluate 数字断言，别编 op/kind；y 轴截距 A(0,b)、x 轴截距 B(−b/k,0)，别把 b 当 x 截距、B.x 含负号与除 k；坐标写数值（先创建后引用）；evaluate expr 只塞数字字面量（负数加括号 2*(−2)+4）、不塞 k/b/x/id/中文；必须交叉验证两截距点都在直线上（evaluate 代入）再谈面积；A(0,4)/B(−2,0)/|OA|=4/|OB|=2/S=4 全经 Python 核算。

## 用例 216（第七十八轮 · 例101 变式 · 负斜率/分数截距/退化/快照）
- 自然语言变式：①y=−2x+6；②y=(2/3)x+2；③y=2x（退化）；④快照已有直线被拖动。
- 期望行为：
  - 变式 A（负斜率）：y=−2x+6 ⇒ A(0,6)、B(3,0)、|OA|=6、|OB|=3、面积 9；evaluate "(−2)*0+6" expect 6 / "(−2)*3+6" expect 0 / "6*3/2" expect 9；x 轴截距落正半轴，别因负号把 B 写成 (−3,0)。
  - 变式 B（分数截距）：y=(2/3)x+2 ⇒ A(0,2)、B(−3,0)、面积 3；function expr "2/3*x+2"（JSXGraph 可用分数），evaluate 只塞数字 "2*(−3)/3+2" expect 0 / "2*3/2" expect 3。
  - 变式 C（退化）：y=2x 过原点、围不成三角形；不画 polygon，message 如实说明面积 0；evaluate "2*0+0" expect 0；k=0 水平线同理。
  - 变式 D（快照）：直线被拖动 → inspect 回读 function expr/定义域，重推 k/b 与截距、重算 expect，别沿用 4/2/4 与旧顶点；收到【自检回读】按例6只重发偏差项、不 clear 整板。
- 判定要点：只用 function/point/polygon/verify/inspect 既有 op，不编 op/kind；退化情形如实告知不画 polygon；evaluate 全数字字面量；本例与例98/99/100/92/90 方向不同，勿互相顶替。

## TODO 交接更新（2026-12-17 第七十八轮）
1. [本轮已完成] 例101 一次函数与坐标轴围成三角形面积 few-shot + docs 用例 215/216（纯提示词、纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [已复核] 候选"轨迹方程（距离和/差→椭圆/双曲线）"经 grep 确认已被 conic 命令（例23/24）覆盖，属惯性候选，本轮不重复；"一次函数与坐标轴围成三角形面积"为真正空白点（正文 0 次）。
3. [待办] 下一候选 few-shot：动手前先 grep 复核——"因式分解十字相乘求函数零点/与 x 轴交点"、"待定系数法求一次函数解析式"等空白点；避开例82/98/99/100/97/96 已覆盖主题与 conic 已覆盖的圆锥曲线轨迹。
4. [待办] 例101 的 A(0,4)/B(−2,0)/面积4、变式负斜率/分数截距/退化 b=0 在真实 JSXGraph 落点目视确认。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第七十八轮追加）
- 例101（用例 215/216）：协议无 intercept/triangleArea op、verify 无 kind:area/intercept；截距靠算数值写 point、面积靠 evaluate 数字断言，别编 kind/op。
- evaluate expr 只吃数字字面量、负数加括号（如 2*(−2)+4），别塞 k/b/x/id/中文；面积断言 S=|OA|·|OB|/2 用 "4*2/2" 纯数字，别写 b/k。
- y 轴截距 A(0,b)、x 轴截距 B(−b/k,0)；负斜率时 B.x 为正、分数斜率除 k 保留；退化 b=0（过原点）/k=0（水平线）围不成三角形，如实告知、不画 polygon。
- 必须交叉验证两截距点都在直线上（evaluate 代入得 b 与 0）再谈面积；distance 回读两直角边与 evaluate 面积三路交叉，只报面积不验点在直线上是典型错。
- 整数范式 y=2x+4 → A(0,4)/B(−2,0)/S=4；y=−2x+6 → A(0,6)/B(3,0)/S=9；y=(2/3)x+2 → A(0,2)/B(−3,0)/S=3，全经 Python 核算。
- 本例与例98（圆方程配方）、例99（直线与圆位置）、例100（判别式三分支）、例92（中点坐标）、例90（两点距离公式）方向不同，勿互相顶替；本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 217（第七十九轮 · 例102 待定系数法求一次函数解析式 · 正向范式）
- 自然语言：已知一次函数经过 A(0,1) 和 B(2,5)，用待定系数法求解析式并画出直线验证。
- 期望命令序列：point A(0,1) → point B(2,5) → line lAB through:["A","B"] → function f1 expr:"2*x+1" from:-6 to:6 → verify evaluate expr:"(5-1)/(2-0)" expect 2（斜率 k）→ verify evaluate expr:"1-2*0" expect 1（截距 b）→ verify evaluate expr:"2*0+1" expect 1（A 在直线上）→ verify evaluate expr:"2*2+1" expect 5（B 在直线上）→ inspect ids:["A","B","f1","lAB"]。
- 判定要点：协议无 undeterminedCoefficient/linearExpr op、verify 无 kind:slope/intercept，别编；k=(y2−y1)/(x2−x1)、b=y1−k*x1 先算成数值再写进 function expr，坐标与解析式系数一律数值化（先创建后引用）；k/b 靠 verify evaluate 数字断言给出而非心算写死；必须把 A、B 两点代入 y=kx+b 各 evaluate 交叉验证残差为 0，并可加 k/b 计算式断言；k=(5−1)/(2−0)=2、b=1−2*0=1、y=2x+1 全经 Python 核算。

## 用例 218（第七十九轮 · 例102 变式 · 负斜率/分数斜率/跨象限/竖直线退化/快照）
- 自然语言变式：①A(1,7) B(3,1)；②A(2,3) B(6,5)；③A(−2,−3) B(2,1)；④A(2,1) B(2,5) 竖直线；⑤快照两点被拖动。
- 期望行为：
  - 变式 A（负斜率）：A(1,7)B(3,1) ⇒ k=−3、b=10、y=−3x+10；evaluate "(1-7)/(3-1)" expect −3 / "7-(-3)*1" expect 10 / "(-3)*1+10" expect 7 / "(-3)*3+10" expect 1；负数加括号，别把 b 算成 4 或漏负号。
  - 变式 B（分数斜率）：A(2,3)B(6,5) ⇒ k=0.5、b=2、y=0.5x+2；function expr "0.5*x+2"；evaluate "3-0.5*2" expect 2 / "0.5*2+2" expect 3 / "0.5*6+2" expect 5，evaluate 只塞数字字面量。
  - 变式 C（跨象限）：A(−2,−3)B(2,1) ⇒ k=1、b=−1、y=x−1；evaluate "(1-(-3))/(2-(-2))" expect 1 / "-3-1*(-2)" expect −1 / "(-2)-1" expect −3；减负数变号，b 别写死。
  - 变式 D（竖直线退化）：A(2,1)B(2,5) x1==x2，k 分母为 0，不是一次函数；如实告知"是竖直线 x=2，无法写成 y=kx+b"，用 line through A B 画出，不写 function、不编 k/b/∞。
  - 变式 E（快照）：先 inspect 回读 A/B 当前精确坐标，重算 k/b 与解析式、重算 expect，别沿用旧 k/b；【自检回读】后按例6只发修正命令或空 commands。
- 判定要点：evaluate expr 只塞数字字面量（负数加括号 7-(-3)*1）、不塞 k/b/x1/y1/id/中文；竖直线退化不硬写 function；与例101（已知解析式求截距/面积）方向对偶、与例95（斜率判平行垂直）方向不同。

## TODO 交接更新（2026-12-17 第七十九轮）
1. [本轮已完成] 例102 待定系数法求一次函数解析式 few-shot + docs 用例 217/218（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] 候选"因式分解十字相乘求函数零点"已被 roots/zeros 符号计算（例42/43 + inspect kind:roots/zeros）覆盖，属惯性候选，本轮不重复；"待定系数法求一次函数解析式"正文 0 次、与例101 方向对偶，属真正空白点。
3. [待办] 下一候选 few-shot：动手前先 grep 复核——"二次函数顶点式 y=a(x−h)²+k 由顶点与一点求解析式"、"两点式/截距式求直线方程"、"因式分解十字相乘求零点（须区别于例42/43 roots/zeros）"等空白高频点；避开例82/98/99/100/101/102 已覆盖主题与 conic 已覆盖圆锥曲线轨迹。
4. [待办] 例102 的 k=2/−3/0.5/1、b=1/10/2/−1 与各变式代入残差在真实 JSXGraph 落点目视确认。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第七十九轮追加）
- 例102（用例 217/218）：协议无 undeterminedCoefficient/linearExpr op、verify 无 kind:slope/intercept；k=(y2−y1)/(x2−x1)、b=y1−k*x1 先算成数值写进 function expr，验证靠 evaluate 数字断言，别编 kind/op。
- evaluate expr 只吃数字字面量、负数加括号（如 (−3)*1+10、7-(-3)*1），别塞 k/b/x1/y1/id/中文；k、b 都要用 evaluate 断言给出，别心算写死。
- 必须把两点代入 y=kx+b 各 evaluate expect y1/y2 交叉验证残差为 0（并可加 k/b 计算式断言），只报解析式不验两点是典型错；斜率先点后，b 别用错点、别写反 k。
- x1==x2 是竖直线退化：不是一次函数，如实告知、用 line 画、不写 function、不编 k=∞。
- 整数/小数范式 A(0,1)B(2,5)⇒y=2x+1；A(1,7)B(3,1)⇒y=−3x+10；A(2,3)B(6,5)⇒y=0.5x+2；A(−2,−3)B(2,1)⇒y=x−1，全经 Python 核算。
- 本例与例101（已知解析式求截距/面积，方向对偶）、例95（斜率判平行垂直）、例82/98/99/100（圆系）方向不同，勿互相顶替；本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 219（第八十轮 · 例103 顶点式由顶点与一点反求 a · 正向范式）
- 自然语言：已知抛物线顶点 V(2,3)，且经过点 P(4,11)，求解析式并画出图像验证。
- 期望命令序列：point V(2,3) → point P(4,11) → function f1 expr:"2*(x-2)^2+3" from:-2 to:6 → verify evaluate expr:"(11-3)/(4-2)^2" expect 2（a）→ verify evaluate expr:"2*(x-2)^2+3" x:2 expect 3（顶点 f(h)=k）→ verify evaluate expr:"2*(x-2)^2+3" x:4 expect 11（P 代入 f(x0)=y0）→ inspect ids:["V","P","f1"]。
- 判定要点：协议无 vertexCoeff/quadraticExpr op、verify 无 kind:a/vertexCoeff，别编；a=(y0−k)/(x0−h)² 先算成数值再写进 function expr（a/h/k 数值化、先创建后引用）；a 靠 evaluate 数字断言给出而非心算写死；顶点 f(h)=k 与已知点 f(x0)=y0 各 evaluate 交叉验证残差 0，只报解析式不验两点是典型错；a=(11−3)/(4−2)²=2、y=2(x−2)²+3 全经 Python 核算。

## 用例 220（第八十轮 · 例103 变式 · 负a/a=1/分数a/退化/快照）
- 自然语言变式：①V(1,5) P(3,−3)；②V(−1,2) P(1,6)；③V(0,1) P(2,3)；④x0==h 退化；⑤快照顶点/点被拖动。
- 期望行为：
  - 变式 A（a<0）：V(1,5)P(3,−3) ⇒ a=(−3−5)/(3−1)²=−2、y=−2(x−1)²+5；expr 按例3 写 "5-2*(x-1)^2" 避免前置负号+幂歧义；evaluate "(-3-5)/(3-1)^2" expect −2 / "5-2*(x-1)^2" x:1 expect 5 / x:3 expect −3；别把 a 写成正 2。
  - 变式 B（a=1）：V(−1,2)P(1,6) ⇒ a=(6−2)/(1−(−1))²=1、expr "(x+1)^2+2"；evaluate "(6-2)/(1-(-1))^2" expect 1 / "(x+1)^2+2" x:-1 expect 2 / x:1 expect 6；h=−1 写 x+1，别裸写 x−(−1)。
  - 变式 C（分数 a）：V(0,1)P(2,3) ⇒ a=0.5、expr "0.5*x^2+1"；evaluate "(3-1)/(2-0)^2" expect 0.5 / "0.5*x^2+1" x:0 expect 1 / x:2 expect 3，evaluate 只塞数字字面量。
  - 变式 D（退化）：x0==h 时分母 (x0−h)²=0，a 无法确定；y0≠k 无解、y0==k 无穷多解；如实告知"仅凭顶点与同横坐标的点无法确定抛物线"，别写 function、别编 a=0/∞。
  - 变式 E（快照）：先 inspect 回读 V/P 当前精确坐标，重算 a 与解析式、重算 expect，别沿用旧 a/h/k；【自检回读】后按例6只发修正命令或空 commands。
- 判定要点：evaluate expr 只塞数字字面量（负数加括号 (-3-5)、(1-(-1))）、不塞 a/h/k/id/中文；负 a 用 k−|a|*(x−h)² 写法、h<0 写成 x+|h|；与例3（已知 a/h/k 直接画）方向对偶、例21（配方求顶点）方向相反、例102（一次函数待定系数）对象不同。

## TODO 交接更新（2026-12-17 第八十轮）
1. [本轮已完成] 例103 二次函数顶点式由顶点与一点反求 a few-shot + docs 用例 219/220（纯提示词两文件纯追加、0 删除行、executor/3D/前端/appId 零改动）。
2. [已复核] "顶点与一点/由顶点反求 a"经 grep 在 2D 正文(1417–5400) 0 次，属真正空白点；例3（已知 a/h/k 画）、例21（配方求顶点）方向各相反，非重复。
3. [待办] 下一候选 few-shot：动手前先 grep 复核——"两点式/截距式求直线方程"、"因式分解十字相乘求零点（须区别于例42/43 roots/zeros）"、"圆的切线方程（过圆上/圆外一点）"等空白点；避开例3/21/82/98/99/100/101/102/103 已覆盖主题与 conic 已覆盖圆锥曲线轨迹。
4. [待办] 例103 的 a=2/−2/1/0.5 与各变式代入残差在真实 JSXGraph 落点目视确认。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第八十轮追加）
- 例103（用例 219/220）：协议无 vertexCoeff/quadraticExpr op、verify 无 kind:a/vertexCoeff；a=(y0−k)/(x0−h)² 先算成数值写进 function expr，别编 kind/op。
- evaluate expr 只吃数字字面量、负数加括号（如 (-3-5)、(1-(-1))）、^→** 已核实支持纯数字幂断言，别塞 a/h/k/x0/y0/id/中文；a 要用 evaluate 断言给出、别心算写死。
- a<0 时 function expr 写 "k−|a|*(x−h)²"（如 "5-2*(x-1)^2"）避负号+幂歧义；h<0 时 x−h 写 x+|h|（如 x+1）；顶点 f(h)=k 与已知点 f(x0)=y0 各 evaluate 交叉验证，只报解析式不验两点是典型错。
- x0==h 退化：分母 (x0−h)²=0，a 无法确定（y0≠k 无解、y0==k 无穷多解），如实告知、别写 function、别编 a=0/∞。
- 整数/小数范式 V(2,3)P(4,11)⇒a=2⇒y=2(x−2)²+3；V(1,5)P(3,−3)⇒a=−2⇒"5-2*(x-1)^2"；V(−1,2)P(1,6)⇒a=1⇒"(x+1)^2+2"；V(0,1)P(2,3)⇒a=0.5⇒"0.5*x^2+1"，全经 Python 核算。
- 本例与例3（已知 a/h/k 直接画，方向对偶）、例21（一般式配方求顶点，方向相反）、例102（一次函数待定系数，对象不同）方向不同，勿互相顶替；本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 221（第八十一轮 · 例104 过圆上一点的切线方程 · 正向范式）
- 自然语言：圆 O(0,0) 半径 5，点 P(3,4) 在圆上，求过 P 的切线方程并画出，验证它确实是切线。
- 期望命令序列：point O(0,0) → circle c1 center:O radius:5 → point P(3,4) → verify oncircle of:[P,c1] expect:0 tol:0.05（相切前提）→ line lOP through:[O,P] → perpendicular tg of:lOP through:P → function f1 expr:"6.25-0.75*x" from:-8 to:8 → verify evaluate expr:"3*3+4*4-25" expect:0（切点在切线上）→ verify evaluate expr:"3*0+4*6.25-25" expect:0（y 截距点代入）→ verify evaluate expr:"(-0.75)*(4/3)+1" expect:0（切线斜率×半径斜率=−1）→ inspect ids:[O,P,c1,tg,f1]。
- 判定要点：协议无 tangentEquation op、verify 无 kind:tangent，别编；u=x0−a=3、v=y0−b=4，k=−u/v=−0.75、m=(r²+v·b+u·a)/v=6.25 先算数值再写 function expr（先创建后引用）；必须先 verify oncircle 确认 P 在圆上再谈切线；perpendicular 构造与 function 图像是同一条切线（重合），三条 evaluate 各不同（切点/截距点/斜率积），残差 0 即相切；切线 3x+4y=25 即 y=−0.75x+6.25 全经 Python 核算。

## 用例 222（第八十一轮 · 例104 变式 · 圆心平移/水平/竖直退化/圆外圆内/快照）
- 自然语言变式：①O(1,2) r=5 P(4,6)；②O(0,0) r=5 P(0,5)；③O(0,0) r=5 P(5,0)；④P 到圆心距离≠r；⑤快照切点被拖动。
- 期望行为：
  - 变式 A（圆心平移）：u=3,v=4,k=−0.75,m=(25+4*2+3*1)/4=9、切线 y=−0.75x+9（3x+4y=36）；verify oncircle 后 evaluate "3*4+4*6-36" expect 0 / "3*1+4*2-36" expect −25 / "(-25)^2/25" expect 25=r²；圆心不在原点别漏 u·a、v·b。
  - 变式 B（水平切线）：u=0,v=5,k=0,m=25/5=5、切线 y=5（function expr:"5"）；evaluate "5*5-25" expect 0；别画成竖直线。
  - 变式 C（竖直切线退化）：v=0、切线 x=5 竖直，function 无法表达 y=kx+m；只画 perpendicular of:lOP through:P，message 说明"竖直线 x=5，无 y=kx+b 形式"，不写 function、不编 k=∞；与例102 竖直线退化同处理。
  - 变式 D（圆外/圆内）：|PO|≠r 时不适用本例——圆外点切线不唯一（两条，走例17 辅助圆法求切点）、圆内点无切线；如实告知，别硬套 u(x−a)+v(y−b)=r²。
  - 变式 E（快照）：先 inspect 回读 P 当前精确坐标并 verify oncircle 确认仍在圆上（滑出圆即不适用），重算 u/v/k/m 与 expect，别沿用 3/4/6.25；【自检回读】后按例6只发修正命令或空 commands。
- 判定要点：evaluate expr 只塞数字字面量（负数加括号 (-25)^2/25）、不塞 u/v/k/m/id/中文；三条 evaluate 各不同；必须先 oncircle 确认真在圆上，圆外点走例17、圆内点无切线；与例17（切点未知靠构造）、例72/77/81（切线定理）、例98/100（圆方程）方向不同。

## TODO 交接更新（2026-12-18 第八十一轮）
1. [本轮已完成] 例104 过圆上一点的切线方程 few-shot + docs 用例 221/222（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "切线方程"经 grep 在 2D 正文(1417–5420) 0 次（仅 TODO 注释提及），属真正空白点；例17（辅助圆求圆外点切点）、例72/77/81（切线定理）、例98/100（圆方程）方向各不同，非重复劳动；"两点式/截距式"与例101/102 高度同构，本轮跳过。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"两点式/截距式求直线方程"（须确认与例101/102 差异化点）、"因式分解十字相乘求零点（须区别于例42/43 roots/zeros）"、"圆外一点的切线方程（代数法，与例17 构造法互补）"等空白点；避开例3/17/21/72/77/81/82/98/99/100/101/102/103/104 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例104 的 k=−0.75/m=6.25/9/5 与各变式代入残差在真实 JSXGraph 落点目视确认。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第八十一轮追加）
- 例104（用例 221/222）：协议无 tangentEquation op、verify 无 kind:tangent；切线靠 perpendicular（几何垂直）+ function expr（数值 k/m）呈现，验证靠 oncircle + evaluate 数字断言，别编 kind/op。
- 公式 u=x0−a、v=y0−b、切线 u(x−a)+v(y−b)=r²；k=−u/v、m=(r²+v·b+u·a)/v 先算成数值写进 function expr，别把 v/u 写反、别漏 u·a/v·b；k/m 靠 evaluate 断言给出，别心算写死。
- evaluate expr 只吃数字字面量（负数加括号如 (-25)^2/25）、^→** 已核实支持纯数字幂断言，别塞 u/v/k/m/x0/y0/id/中文；三条 evaluate 各不同：切点代入 / 截距点代入 / 斜率积=−1 或圆心到线距²=r²。
- 必须先 verify oncircle 确认 P 在圆上：圆外点切线不唯一（例17 辅助圆法求两切点）、圆内点无切线，别硬套本例公式。
- v==0（P 与圆心同纵坐标）切线竖直 x=a±r，function 无法表达 y=kx+m：只画 perpendicular、message 如实说明、不写 function、不编 k=∞。
- 整数范式 O(0,0) r=5 P(3,4)⇒切线 y=−0.75x+6.25（3x+4y=25）；O(1,2) r=5 P(4,6)⇒y=−0.75x+9（3x+4y=36）；O(0,0) r=5 P(0,5)⇒y=5；O(0,0) r=5 P(5,0)⇒x=5（竖直退化），全经 Python 核算。
- 本例与例17（过圆外点作切线·切点未知）、例72/77/81（切线定理）、例98/100（圆方程配方/判别式）方向不同，勿互相顶替；本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 223（第八十二轮 · 例105 因式分解十字相乘求零点 · 正向范式）
- 自然语言：用十字相乘法分解 x²+5x+6，画出它的图像并标出与 x 轴的交点，验证交点处函数值为 0。
- 期望命令序列：function f1 expr:"x^2+5*x+6" from:-6 to:2 → point A(-3,0) → point B(-2,0) → verify evaluate expr:"x^2+5*x+6" x:-3 expect:0 → verify evaluate expr:"x^2+5*x+6" x:-2 expect:0 → inspect kind:roots id:f1 → inspect ids:[f1,A,B]。
- 判定要点：用户指定"因式分解法"，AI 自行十字相乘分解 x²+5x+6=(x+2)(x+3)（2·3=6、2+3=5 ✓）得根 −3/−2，Δ=1；根来自 AI 分解而非画板猜，故 point 可第 1 轮写数字坐标（区别于例42 求根交给画板 roots 的两阶段）。verify evaluate 用 expr+x 形式（例42/43 同款）核 f(−3)=f(−2)=0；inspect roots 回读 Δ=1、x1=−3、x2=−2 与分解根交叉校验，一致即自检通过。

## 用例 224（第八十二轮 · 例105 变式 · a≠1/重根/不可分解/负常数项/快照）
- 自然语言变式：①2x²−7x+3 十字相乘；②x²−6x+9 重根；③x²+x+1 实数不可分解；④x²−x−6 负常数项；⑤快照函数被拖动/改写。
- 期望行为：
  - 变式 A（a≠1）：2x²−7x+3 拆 2x·x、常数 (−1)(−3)，交叉 2x·(−3)+x·(−1)=−7x ✓ ⇒ (2x−1)(x−3)，根 0.5/3，expr "2*x^2-7*x+3"、Δ=25，evaluate x:0.5/x:3 expect 0，roots 回 x1=0.5 x2=3；别把 a=2 漏掉。
  - 变式 B（重根）：x²−6x+9=(x−3)²，Δ=0、重根 x=3，只画一个 point(3,0)，roots 回"重根 x=3; 切点(3,0)"；别画两个重合点。
  - 变式 C（不可分解/无实根）：x²+x+1 Δ=−3<0，实数范围不能十字相乘、与 x 轴无交点；只画 function、message 如实说明，不写交点 point（同例42 变式 B）。
  - 变式 D（负常数项异号）：x²−x−6=(x−3)(x+2) 根 3/−2，别写反成 −3/2，evaluate f(−2)=f(3)=0 兜底。
  - 变式 E（快照）：先 inspect 回读 f1 当前 expr，重做分解与根，别沿用旧根 {−3,−2}；【自检回读】后按例6只发修正项、不 clear。
- 判定要点：a≠1 时拆系数使交叉和等于中间项；Δ>0 两交点/Δ=0 一重根点/Δ<0 无交点三分支分别处理；roots 回读与分解根交叉校验，不一致以 roots 为准发修正 point；与例42（roots 求根）、例43（zeros 求根）、例21（vertex 配方）方向不同。

## TODO 交接更新（2026-12-18 第八十二轮）
1. [本轮已完成] 例105 因式分解十字相乘求零点 few-shot + docs 用例 223/224（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "因式分解"/"十字相乘"/"两点式"/"点斜式"经 grep 在 2D 正文(1454–5475) 0 处，属真正空白点；"两点式/截距式"与例101/102 高度同构、"圆外点切线代数法"与例17 构造法结果重合，均跳过；高线/角平分线/位似/旋转/外接圆/切线/四心已充分覆盖，不重复劳动。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"两点式/截距式求直线方程"（须确认与例101/102 差异化点）、"圆外一点的切线方程（代数法，与例17 构造法互补）"、"待定系数法求反比例函数 y=k/x"等空白点；避开例3/17/21/42/43/72/77/81/82/98/99/100/101/102/103/104/105 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例105 的分解根 −3/−2、0.5/3、重根 3、不可分解 Δ=−3 各分支在真实 JSXGraph 落点与 roots 回读目视确认。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第八十二轮追加）
- 例105（用例 223/224）：无原生 op/kind，全部复用 function + point + verify evaluate(expr+x) + inspect roots/ids；用户指定因式分解法时根由 AI 自行分解算出，roots 仅做交叉校验，与例42（求根交给画板·两阶段）、例43（zeros 数值根）方向不同。
- 十字相乘易错：a≠1 拆系数使交叉和等于中间项（2x²−7x+3→(2x−1)(x−3)），别把 −b 或常数因子当根；负常数项两根异号（x²−x−6 根 3/−2）。
- verify evaluate 用 expr+x 形式（expr 写函数表达式、x 写数字根、expect 0、tol 0.001），别把表达式塞 x、别塞 id/中文；inspect roots 回读与分解根不一致时以 roots 为准按例6发修正 point、不 clear 整板。
- Δ=0 重根只画一个 point、Δ<0 实数范围不可分解只画 function 不画交点，如实 message，别硬套十字相乘。
- 数值全经 Python 核算：x²+5x+6=(x+2)(x+3) 根 −3/−2(Δ=1)、2x²−7x+3=(2x−1)(x−3) 根 0.5/3(Δ=25)、x²−6x+9=(x−3)² 重根 3(Δ=0)、x²−x−6=(x−3)(x+2) 根 3/−2(Δ=25)、x²+x+1 Δ=−3 不可分解；roots 纯函数 quadraticRoots 支持 a≠1 已核实（js/executor.js）。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 225（第八十三轮 · 例106 待定系数法求反比例函数 y=k/x · 正向范式）
- 自然语言：反比例函数 y=k/x 的图像经过点 A(2,3)，用待定系数法求 k 并画出图像验证。
- 期望命令序列：point A(2,3) → function f1 expr:"6/x" from:-6 to:6 segments:[[-6,-1],[1,6]]（x=0 渐近线断开，例34 机制）→ verify evaluate expr:"2*3" expect:6（k=x₀y₀）→ verify evaluate expr:"6/x" x:2 expect:3（A 代入）→ verify evaluate expr:"6/x" x:-2 expect:-3（另一分支）→ inspect ids:[A,f1]。
- 判定要点：协议无 inverseProportion/undeterminedCoefficient op、verify 无 kind:k，别编；k=x₀y₀=2*3=6 先算成数值写进 function expr:"6/x"（不是 "k/x"），segments 断面使两段在 x=0 处自动断开不连竖线；三条 verify evaluate 各不同（k 计算式 / A 代入 / 另一分支代入），A(2,3) 落在 [1,6] 段内，inspect 回读 y=6/x 对照。

## 用例 226（第八十三轮 · 例106 变式 · k<0/小数 k/第三象限点/退化/快照）
- 自然语言变式：①A(−1,4)；②A(0.5,3)；③A(−2,−3)；④A(0,3) 或 A(3,0) 退化；⑤快照点被拖动。
- 期望行为：
  - 变式 A（k<0）：A(−1,4) ⇒ k=(−1)*4=−4、y=−4/x（expr:"-4/x" 无幂运算前置负号安全），segments:[[-6,-1],[1,6]]；evaluate "(-1)*4" expect −4 / "-4/x" x:−1 expect 4 / x:1 expect −4；别写成 k=4。
  - 变式 B（小数 k）：A(0.5,3) ⇒ k=0.5*3=1.5、expr:"1.5/x"；evaluate "0.5*3" expect 1.5 / "1.5/x" x:0.5 expect 3；evaluate 只塞数字字面量。
  - 变式 C（第三象限已知点）：A(−2,−3) ⇒ k=(−2)*(−3)=6、y=6/x；evaluate "(-2)*(-3)" expect 6 / "6/x" x:−2 expect −3；负负得正别算成 −6。
  - 变式 D（退化）：x₀=0（如 A(0,3)）时 y=k/x 在 x=0 无定义，无此反比例函数；y₀=0（如 A(3,0)）时 k=0，y=0 不是反比例函数（k≠0）。如实 message、不写 function、不编 k=∞ 或 k=0。
  - 变式 E（快照）：先 inspect 回读 A 当前精确坐标，重算 k=x₀y₀ 与解析式、重算 expect，别沿用旧 k=6；【自检回读】后按例6只发修正命令或空 commands。
- 判定要点：k=x₀y₀ 别写成加/除（x₀+y₀、x₀/y₀、y₀/x₀）；expr 把 k 数值化别写 "k/x" 变量；渐近线处用 segments/exclude 断开；与例34（已知 k 分段裁剪，方向相反）对偶、与例102（一次两点待定系数）、例103（二次顶点式待定系数）同系列对象不同。

## TODO 交接更新（2026-12-18 第八十三轮）
1. [本轮已完成] 例106 待定系数法求反比例函数 y=k/x few-shot + docs 用例 225/226（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "反比例"经 grep 在 2D 正文仅例34 一处（给定 k=1 的分段裁剪，方向相反），"由已知一点反求 k=x₀y₀"范式 0 次，属真正空白点；"两点式/截距式"与例101/102 高度同构、"圆外点切线代数法"与例17 构造法结果重合，均跳过；高线/角平分线/位似/旋转/外接圆/切线/四心已充分覆盖，不重复劳动。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"两点式/截距式求直线方程"（须确认与例101/102 差异化点）、"圆外一点的切线方程（代数法，与例17 构造法互补）"、"三点定抛物线一般式 y=ax²+bx+c 待定系数"（与例103 顶点式对偶）等空白点；避开例3/17/21/34/42/43/72/77/81/82/98/99/100/101/102/103/104/105/106 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例106 的 k=6/−4/1.5 各变式代入残差在真实 JSXGraph 落点与 segments 断面目视确认。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第八十三轮追加）
- 例106（用例 225/226）：协议无 inverseProportion/undeterminedCoefficient op、verify 无 kind:k；k=x₀y₀ 先算成数值写进 function expr:"k/x"，验证靠 evaluate 数字断言，别编 kind/op。
- k=x₀y₀（由 xy=k 变形）别写成 x₀+y₀、x₀/y₀、y₀/x₀，k 要用 evaluate 断言给出、别心算写死；expr 把 k 写成数字（"6/x"、"-4/x"、"1.5/x"），别塞 x₀/y₀/k/id。
- x=0 渐近线用 function segments（或 exclude）断开（例34 机制），别让两段在 x=0 处连竖线；verify evaluate 用 expr+x 形式，k 计算式 + A 代入 + 另一分支代入三条各不同，负数加括号如 (-1)*4、(-2)*(-3)。
- 退化：x₀==0（函数无定义）或 y₀==0（k=0 非反比例）时如实告知、别写 function、别编 k=∞；A(0,3)/A(3,0) 均属此类。
- 数值全经 Python 核算：A(2,3)⇒k=6,y=6/x,f(2)=3,f(−2)=−3；A(−1,4)⇒k=−4,y=−4/x,f(−1)=4,f(1)=−4；A(0.5,3)⇒k=1.5,y=1.5/x,f(0.5)=3；A(−2,−3)⇒k=6。
- 本例与例34（已知 k 分段裁剪，方向相反）对偶、与例102（一次待定系数）、例103（二次顶点式待定系数）同系列但对象不同，勿互相顶替；本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 227（第八十四轮 · 例107 三点定抛物线一般式 y=ax²+bx+c · 正向范式）
- 自然语言：抛物线 y=ax²+bx+c 经过 A(0,−3)、B(1,−2)、C(2,3)，用待定系数法求解析式并画图验证。
- 期望命令序列：point A(0,−3) → point B(1,−2) → point C(2,3) → function f1 expr:"2*x^2-x-3" from:-6 to:6 → verify evaluate expr:"((3-(-2))/(2-1)-(-2-(-3))/(1-0))/(2-0)" expect:2（差商 a）→ verify evaluate expr:"1-2*(0+1)" expect:-1（b）→ verify evaluate expr:"(-2)-2*1-(-1)*1" expect:-3（c，由 B 反算）→ verify evaluate expr:"2*x^2-x-3" x:0 expect:-3 / x:1 expect:-2 / x:2 expect:3（三点代入）→ inspect ids:[A,B,C,f1]。
- 判定要点：协议无 quadraticFit/undeterminedCoefficient op、verify 无 kind:a/b/c，别编；差商 a=[(y₃−y₂)/(x₃−x₂)−(y₂−y₁)/(x₂−x₁)]/(x₃−x₁)=(5−1)/2=2、b=s₁₂−a(x₁+x₂)=1−2=−1、c=y₁−a*x₁²−b*x₁=−3 先算成数值写进 function expr:"2*x^2-x-3"（不是 "a*x^2+b*x+c"）；六条 evaluate 各不相同（差商 a / b / c / 三点代入），残差全 0 才算过；inspect 回读三点坐标与表达式对照。

## 用例 228（第八十四轮 · 例107 变式 · a<0/小数 a/无 x=0 点/退化/快照）
- 自然语言变式：①A(0,3)B(1,4)C(2,3)；②A(0,1)B(2,5)C(4,13)；③A(1,2)B(2,7)C(3,14)；④A(0,1)B(1,3)C(2,5) 共线或两点 x 相同；⑤快照点被拖动。
- 期望行为：
  - 变式 A（a<0）：a=−1、b=2、c=3、y=−x²+2x+3；expr:"3+2*x-x^2"（负号挪到项后，别写 "-x^2+2*x+3"）；evaluate "3+2*x-x*x" x:1 expect 4 / x:2 expect 3；别算成 a=1。
  - 变式 B（小数 a）：a=0.5、b=1、c=1、y=0.5x²+x+1；expr:"0.5*x^2+x+1"；evaluate "0.5*x*x+x+1" x:2 expect 5 / x:4 expect 13；别把 0.5 写成整数 1。
  - 变式 C（c 需反算）：a=1、b=2、c=2−1*1−2*1=−1、y=x²+2x−1；expr:"x^2+2*x-1"；evaluate "x*x+2*x-1" x:1 expect 2 / x:3 expect 14；别把 c 直接当 A.y=2。
  - 变式 D（退化）：三点共线时 s₁₂=s₂₃ ⇒ a=0，是直线不是抛物线，如实 message、用 line 画、不写 function；两点 x 相同时 y 不是 x 的函数，如实告知、不写 function。
  - 变式 E（快照）：先 inspect 回读 A/B/C 当前精确坐标，重算差商 a/b/c 与 expect，别沿用旧 a=2；【自检回读】后按例6只发修正命令或空 commands、不 clear 整板。
- 判定要点：a 别写成斜率 s₁₂、c 别误取 A.y（仅 x₁=0 时成立）；expr 把 a/b/c 数值化、别塞变量或 id；a<0 挪负号避 "-x^2" 歧义；与例103（顶点+一点定 a）方向对偶、例21（配方求顶点）方向相反、例102/106 待定系数对象不同。

## TODO 交接更新（2026-12-18 第八十四轮）
1. [本轮已完成] 例107 三点定抛物线一般式待定系数 few-shot + docs 用例 227/228（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "三点定"经 grep 在 2D 正文(1417–5564) 仅上一轮 TODO 1 次、"ax²+bx+c"仅 TODO 注释 3 次、2D 正文 0 次，属真正空白点；"两点式/截距式"与例101/102 高度同构、"圆外点切线代数法"与例17 构造法结果重合，均跳过；高线/角平分线/位似/旋转/外接圆/切线/四心/圆锥曲线轨迹已充分覆盖，不重复劳动。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"两点式/截距式求直线方程"（须确认与例101/102 差异化点）、"圆外一点的切线方程（代数法，与例17 构造法互补）"、"已知三点求圆的一般方程 x²+y²+Dx+Ey+F=0"（与例98 配方方向对偶）等空白点；避开例3/17/21/34/42/43/72/77/81/82/98/99/100/101/102/103/104/105/106/107 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例107 的 a=2/−1/0.5/1 与各变式代入残差在真实 JSXGraph 落点目视确认。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第八十四轮追加）
- 例107（用例 227/228）：协议无 quadraticFit/undeterminedCoefficient op、verify 无 kind:a/b/c；a/b/c 先按差商算成数值写进 function expr:"a*x^2+b*x+c"，验证靠 evaluate 数字断言，别编 op/kind。
- 差商公式 a=[(y₃−y₂)/(x₃−x₂)−(y₂−y₁)/(x₂−x₁)]/(x₃−x₁)、b=(y₂−y₁)/(x₂−x₁)−a(x₁+x₂)、c=y₁−a*x₁²−b*x₁：a 别当斜率 s₁₂、c 别当 A.y（仅 x₁=0 时成立）；三点横坐标须互异。
- function expr 把 a/b/c 数值化（"2*x^2-x-3"、"3+2*x-x^2"、"0.5*x^2+x+1"），别塞变量/id；a<0 把负号挪到项后（c+b*x−|a|*x^2）避 "-x^2" 歧义。
- verify evaluate 用 expr+x 形式，差商 a/b/c 计算式 + 三点代入共六条各不相同，负数加括号如 (−2−(−3))、(-1)*1；残差全 0 才算通过。
- 退化：三点共线 ⇒ a=0 是直线不是抛物线，用 line 不写 function；两点 x 相同 ⇒ y 不是 x 的函数，如实告知、不写 function。
- 数值全经 Python 核算：A(0,−3)B(1,−2)C(2,3) ⇒ a=2/b=−1/c=−3、f(0)=−3/f(1)=−2/f(2)=3；A(0,3)B(1,4)C(2,3) ⇒ a=−1/b=2/c=3；A(0,1)B(2,5)C(4,13) ⇒ a=0.5/b=1/c=1；A(1,2)B(2,7)C(3,14) ⇒ a=1/b=2/c=−1；共线 A(0,1)B(1,3)C(2,5) ⇒ a=0。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 229（第八十五轮 · 例108 已知三点求圆的一般方程 x²+y²+Dx+Ey+F=0 · 正向范式）
- 自然语言：圆 x²+y²+Dx+Ey+F=0 经过 A(4,4)、B(−2,4)、C(3,−1)，用待定系数法求 D/E/F 并画出圆验证。
- 期望命令序列：point A(4,4) → point B(−2,4) → point C(3,−1) → point O(1,2) → circle c1 center:"O" radius:3.6056 → verify evaluate expr:"-(((4*4+4*4)-((-2)*(-2)+4*4)))/(4-(-2))" expect:−2（消 E 求 D）→ verify evaluate expr:"((-20-(-2)*(-2))-(-10-(-2)*3))/(4-(-1))" expect:−4（消 F 求 E）→ verify evaluate expr:"-20-(-2)*(-2)-(-4)*4" expect:−8（求 F）→ verify evaluate expr:"(-2)*(-2)+(-4)*(-4)-4*(-8)" expect:52（Δ'）→ verify evaluate expr:"52/4" expect:13（r²）→ verify evaluate 三点代入各 expect:0 → verify oncircle of:[A,c1]/[B,c1]/[C,c1] expect:0 tol:0.05 → inspect ids:[A,B,C,O,c1]。
- 判定要点：协议无 circleFromThreePoints/circleGeneralEquation op、verify 无 kind:D/E/F，别编；三点代入列方程组（4D+4E+F=−32 / −2D+4E+F=−20 / 3D−E+F=−10），挑 y 相同的 A/B 先消 E 得 D=−2，再消 F 得 E=−4、F=−8；圆心 (−D/2,−E/2)=(1,2)、Δ'=52、r²=13、r=√13≈3.6056（正根数值写进 circle，别写 sqrt）；八条 evaluate 各不相同、三条 oncircle 残差全 0 才算过；circumcircle 此处是代数法，与例11 外心构造法不同。

## 用例 230（第八十五轮 · 例108 变式 · 原点 F=0/半整数圆心无理半径/三点共线退化/快照）
- 自然语言变式：①A(0,0)B(4,0)C(2,4)；②A(2,3)B(−1,3)C(2,0)；③A(0,0)B(1,1)C(2,2) 共线；④快照点被拖动。
- 期望行为：
  - 变式 A（含原点、F 直接读出）：F=0、D=−4、E=−3、圆心 (2,1.5)、Δ'=25、r²=6.25、r=2.5；evaluate "4*4+(-4)*4" expect 0 / "2*2+4*4+(-4)*2+(-3)*4" expect 0 / "(-4)*(-4)+(-3)*(-3)-4*0" expect 25 / "25/4" expect 6.25；circle radius 写 2.5，别把 F 硬解成非 0。
  - 变式 B（圆心半整数、半径无理）：D=−1、E=−3、F=−2、圆心 (0.5,1.5)、Δ'=18、r²=4.5、r=√4.5≈2.1213；circle radius 写数值 2.1213（oncircle tol 0.05）；evaluate "(-1)*(-1)+(-3)*(-3)-4*(-2)" expect 18 / "18/4" expect 4.5；别把 r²=4.5 当半径。
  - 变式 C（退化）：三点共线时系数行列式=0、无唯一解、三点不共圆；如实 message、不画 circle、不编 D/E/F，别硬凑圆。
  - 变式 D（快照）：先 inspect 回读 A/B/C 当前精确坐标，重列方程组、重消元 D/E/F 与 Δ'/r、重算全部 expect，别沿用旧 D=−2/E=−4/F=−8；【自检回读】后按例6只发修正命令或空 commands。
- 判定要点：D/E/F 由消元得出而非心算写死；圆心写 (−D/2,−E/2)、半径写 √(D²+E²−4F)/2 的正根数值；evaluate 只塞数字字面量（负数加括号），别塞 sqrt/id/中文；与例98（方程→圆心配方，方向相反）、例11/38（外心几何构造）、例100（判别式三分支）、例102/103/106/107（待定系数对象为一次/二次/反比例/抛物线）勿互相顶替。

## TODO 交接更新（2026-12-19 第八十五轮）
1. [本轮已完成] 例108 已知三点求圆的一般方程待定系数 few-shot + docs 用例 229/230（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "已知三点求圆"经 grep 在 2D 正文 0 次（仅上一轮 TODO 1 次）、"三点定圆/过三点的圆"仅例11 外心构造注释、x²+y²+Dx+Ey+F 仅例98/100 且方向相反，属真正空白点；"两点式/截距式"与例101/102 高度同构、"圆外点切线代数法"与例17 构造法结果重合（例104 已补圆上点代数法），均跳过；高线/角平分线/位似/旋转/外接圆/切线/四心/圆锥曲线轨迹已充分覆盖，不重复劳动。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"两点式/截距式求直线方程"（须确认与例101/102 差异化点）、"圆外一点的切线方程（代数法，与例17 构造法互补）"、"已知两圆交点坐标求两圆方程"等空白点；避开例3/11/17/21/34/38/42/43/72/77/81/82/98/99/100/101/102/103/104/105/106/107/108 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例108 的 D/E/F=−2/−4/−8 与各变式代入残差在真实 JSXGraph 落点目视确认。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第八十五轮追加）
- 例108（用例 229/230）：协议无 circleFromThreePoints/circleGeneralEquation op、verify 无 kind:D/E/F；三点代入消元算出 D/E/F 数值，验证靠 evaluate 数字断言 + oncircle 三点共圆 + inspect 回读，别编 op/kind。
- 消元优先挑 y 或 x 相同的两点相减（本例 A/B 同 y=4 直接消 E）；D/E/F 须由方程组得出，别把 (−D/2,−E/2) 圆心当已知；圆心写 (−D/2,−E/2)、半径写 √(D²+E²−4F)/2 正根数值（√13≈3.6056、√4.5≈2.1213），evaluate 别写 sqrt/D/E/F/id/中文。
- verify evaluate 用 expr+x 形式，D/E/F 三条各不同 + Δ' + r² + 三点代入共八条各不相同，负数加括号如 (−2)*(−2)、(-4)*4；oncircle 三条核三点真落在圆上，残差全 0 才算通过。
- 退化：三点共线时系数行列式=0、无唯一解、不共圆，如实 message、不画 circle、不编 D/E/F；原点在圆上时 F=0 直接读出、别硬解成非 0；快照被拖动先 inspect 回读再重算。
- 数值全经 Python 核算：A(4,4)B(−2,4)C(3,−1) ⇒ D=−2/E=−4/F=−8、圆心 (1,2)、Δ'=52、r²=13、r≈3.6056、三点残差全 0；A(0,0)B(4,0)C(2,4) ⇒ D=−4/E=−3/F=0、圆心 (2,1.5)、r=2.5；A(2,3)B(−1,3)C(2,0) ⇒ D=−1/E=−3/F=−2、圆心 (0.5,1.5)、r≈2.1213；共线 A(0,0)B(1,1)C(2,2) 奇异。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 用例 231（第八十六轮 · 例109 过圆外一点作圆的切线·代数法判别式求两条斜率 · 正向范式）
- 自然语言：画圆 O(0,0) 半径 3，过点 P(5,0) 作这个圆的两条切线，求切线方程并验证相切。
- 期望命令序列：point O(0,0) → circle c1 center:"O" radius:3 → point P(5,0) → verify distance of:[O,P] expect:5（OP>r 前提）→ function f1 expr:"0.75*x-3.75" from:-5 to:7 → function f2 expr:"3.75-0.75*x" from:-5 to:7 → point T1(1.8,−2.4) → point T2(1.8,2.4) → verify oncircle of:[T1,c1] expect:0 / of:[T2,c1] expect:0 → verify angle of:[O,T1,P] expect:90 / of:[O,T2,P] expect:90 → verify evaluate expr:"0.75*0.75" expect:0.5625（k²）→ verify evaluate expr:"(-64)*0.5625+36" expect:0（判别式 Δ=0）→ verify evaluate expr:"(-3.75)*(-3.75)/(0.5625+1)" expect:9（圆心到 f1 距离²=r²）→ inspect ids:[O,P,c1,f1,f2,T1,T2]。
- 判定要点：协议无 tangentFromExternalPoint/tangentEquation op、verify 无 kind:tangent/discriminant，别编；设 y=k(x−5) 代入 x²+y²=9 得 (1+k²)x²−10k²x+(25k²−9)=0，相切 ⇔ Δ=−64k²+36=0 ⇒ k²=0.5625 ⇒ k1=0.75/k2=−0.75、m=−5k ⇒ m1=−3.75/m2=3.75；切点由 T·P=r² 联立圆解出（P 在 x 轴简化为 x=r²/x0=1.8、y=±2.4），非猜、非中点/垂足；两条 function 的 k/m 写成数值且负项挪后；k1≠k2 两条切线、oncircle+angle=90+evaluate 三路残差全 0 才算过；与例17（辅助圆构造求切点）、例104（圆上点公式法）方向不同。

## 用例 232（第八十六轮 · 例109 变式 · 圆心平移/切点代入/P在圆上退化/圆内无切线/快照）
- 自然语言变式：①O(1,2) r=3 P(6,2)；②切点代入两切线交叉校验；③P 在圆上；④P 在圆内；⑤快照点被拖动。
- 期望行为：
  - 变式 A（圆心平移）：O(1,2) r=3 P(6,2)，相对坐标 x0−a=5、y0−b=0 同原点范式 ⇒ k=±0.75；y−2=k(x−6) ⇒ m1=2−0.75*6=−2.5（f1 expr:"0.75*x-2.5"）、m2=2+0.75*6=6.5（f2 expr:"6.5-0.75*x"）；切点整体平移 (2.8,−0.4)/(2.8,2.4)；evaluate "0.75*6-2.5" expect 2 / "6.5-0.75*6" expect 2 / "(-3.75)*(-3.75)/1.5625" expect 9（r²，分子是圆心代入值 k*a−b+m=0.75*1−2−2.5=−3.75，不是 m=−2.5）；圆心一旦平移距离分子一律 (k*a−b+m)²、只有圆心在原点才=m²，别硬套，优先 oncircle+angle 核相切。
  - 变式 B（切点代入两切线）：T1(1.8,−2.4) 代入 f1 得 0.75*1.8−3.75=−2.4（=T1.y），expr:"0.75*1.8-3.75" expect −2.4；T2(1.8,2.4) 代入 f2 得 3.75−0.75*1.8=2.4，expr:"3.75-0.75*1.8" expect 2.4；两条 expect 各异、负数加括号。
  - 变式 C（P 在圆上退化）：OP=r（如 O(0,0) r=3 P(3,0)）时两切线重合为一条且竖直 x=3，走例104 圆上点公式、只画 perpendicular、message 说明无 y=kx+m 形式，别硬报两条切线、别编 k=∞。
  - 变式 D（P 在圆内无切线）：OP<r（如 P(1,0)、r=3）时 Δ<0、无实斜率，如实 message"圆内点无实切线"、不画 function、不编 k。
  - 变式 E（快照）：先 inspect 回读 P 精确坐标并核 OP>r，重列 x0−a/y0−b、重解 Δ 与 k1/k2、重算 m 与切点、重算 expect，别沿用 5/0.75/±3.75/1.8；【自检回读】后按例6只发修正项、不 clear 整板。
- 判定要点：k/m 必须经判别式解出而非心算写死；圆心不在原点时 m=y0−k*x0 别漏 y0−b 项；切点由 T·P=r² 联立圆解、别当中点/垂足；evaluate 只塞数字字面量（负数加括号）、三条各不相同；圆外点两条/圆上点一条/圆内点零条按 OP vs r 如实处理；与例17/104/99/97 勿互相顶替。

## TODO 交接更新（2026-12-19 第八十六轮）
1. [本轮已完成] 例109 过圆外一点切线·代数法判别式求两条斜率 few-shot + docs 用例 231/232（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "圆外一点的切线"在 2D 正文仅例17 注释与例104 变式 D 提及（几何构造/圆上点公式），代数法正文 0 次，属真正空白点；"两点式/截距式"与例101/102 高度同构、"已知两圆交点坐标求两圆方程"较繁非常规，均跳过；高线/角平分线/位似/旋转/外接圆/四心/圆锥曲线轨迹已充分覆盖，不重复劳动。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"两点式/截距式求直线方程"（须确认与例101/102 差异化点）、"已知两圆交点坐标求两圆方程"、"圆与圆内/外公切线（代数法）"等空白点；避开例3/11/17/21/34/38/42/43/72/77/81/82/98/99/100/101/102/103/104/105/106/107/108/109 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例109 的 k=±0.75 与各变式判别式/距离平方/角度残差在真实 JSXGraph 落点目视确认。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第八十六轮追加）
- 例109（用例 231/232）：协议无 tangentFromExternalPoint/tangentEquation op、verify 无 kind:tangent/discriminant；切线靠 function expr（k/m 数值化）+ oncircle + angle=90° + evaluate 数字断言呈现，别编 op/kind。
- 代数法：设 y−y0=k(x−x0)、m=y0−k*x0（圆心不在原点别漏 y0−b），代入圆得一元二次、相切 ⇔ Δ=0 解两条 k；k/m 先算成数值写 function，别把 "−5k" 表达式塞 expr；k<0 那条把负项写后面（如 "3.75-0.75*x"）避负号开头歧义。
- 切点由 T·P=r² 联立圆解出（P 在 x 轴简化为 x=r²/x0、y=±√(r²−x²)），与 k1/k2 按符号配对；别把切点当边中点或垂足、别硬猜坐标。
- verify evaluate 用 expr+x 形式：k²/判别式 Δ=0/圆心到切线距离²/切点代入各一条，各不相同、残差全 0 才算过；圆心到切线 y=kx+m（标准式 kx−y+m=0）的距离²=(k*a−b+m)²/(k²+1)，分子是圆心代入值 k*a−b+m（原点 a=b=0 时才简化为 m），别硬套原点版，圆心平移优先 oncircle+angle 核相切。
- 退化：圆外点两条（k1≠k2 异号）、圆上点一条（可能竖直、走例104）、圆内点零条（Δ<0 如实告知），按 OP vs r 处理；竖直切线 function 写不出时只画 perpendicular、不编 k=∞。
- 数值全经 Python 核算：O(0,0) r=3 P(5,0) ⇒ k=±0.75、m=∓3.75、切点 (1.8,±2.4)、Δ=0、圆心到切线距离²=9=r²、OT⊥PT（点积≈0）；O(1,2) r=3 P(6,2) ⇒ k=±0.75、切线 0.75x−2.5 与 6.5−0.75x；O(0,0) r=5 P(7,1) ⇒ k=4/3≈1.3333 与 −0.75、m=−25/3≈−8.3333 与 6.25、距离²=25=r²。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 233（第八十七轮 · 例110 两圆内/外公切线·位似中心代数法 · 正向范式）
- 自然语言：画圆 O1(0,0) 半径 3.5、O2(5,0) 半径 0.5，作出两圆的全部公切线（内、外各两条）并验证相切。
- 期望命令序列：point O1(0,0) → circle c1 r:3.5 → point O2(5,0) → circle c2 r:0.5 → verify distance of:[O1,O2] expect:5（d>r1+r2=4 外离）→ function fe1 expr:"0.75*x-4.375" / fe2 expr:"4.375-0.75*x"（两条外公切线）→ function fi1 expr:"1.3333*x-5.8333" / fi2 expr:"5.8333-1.3333*x"（两条内公切线）→ point 八个切点 T1(2.1,−2.8)/U1(5.3,−0.4)、T2(2.1,2.8)/U2(5.3,0.4)、T3(2.8,−2.1)/U3(4.6,0.3)、T4(2.8,2.1)/U4(4.6,−0.3) → verify oncircle of:[T1..T4,c1] expect:0 / of:[U1..U4,c2] expect:0（8 条）→ verify online of:[O1,T1,U1]/[O2,T1,U1]/[O1,T3,U3]/[O2,T3,U3] expect:3.5/0.5/3.5/0.5（圆心到切点连线距离=r）→ verify perpendicular of:[O1,T1,T1,U1] expect:0（半径⊥切线）→ verify evaluate "3*3"→9 / "9/(25-9)"→0.5625 / "4*4"→16 / "16/(25-16)"→1.7778 / "0.75*2.1-4.375"→−2.8 → inspect ids:[O1,c1,O2,c2,fe1,fe2,fi1,fi2,T1..U4]。
- 判定要点：协议无 commonTangent op、verify 无 kind:tangent/位似，别编；先算心距 d=5>r1+r2=4 判外离 4 条；外位似中心 He=(d·r1/(r1−r2),0)=(5.8333,0) 给外切线斜率 ±|r1−r2|/√(d²−(r1−r2)²)=±3/4=±0.75、截距 c=−m·He.x=∓4.375；内位似中心 Hi=(d·r1/(r1+r2),0)=(4.375,0) 给内切线斜率 ±(r1+r2)/√(d²−(r1+r2)²)=±4/3≈±1.3333、截距 c=−m·Hi.x=∓5.8333；切点是圆心到切线的垂足（由 m/c 算出，非猜）。verify 用 oncircle 八条 + online 四条（借既有 online 残差=点到线距离，期望设成 r 即相切）+ perpendicular 一条 + evaluate 五条交叉核；斜率为负那条把负项写后面（如 "4.375-0.75*x"），m=4/3 写 1.3333 近似残差 <1e-4 远小于 tol 0.05。

## 用例 234（第八十七轮 · 例110 变式 · 圆心平移/外切/相交内含/等半径/快照）
- 自然语言变式：①O1(2,3) r1=3.5 O2(7,3) r2=0.5 平移；②两圆外切 d=r1+r2；③相交/内含；④等半径；⑤快照被拖动。
- 期望行为：
  - 变式 A（平移）：He=(7.8333,3)、Hi=(6.375,3)，c=y0−m·He.x（别漏 y0）⇒ 外切线 y=0.75x−2.875（expr:"0.75*x-2.875"）与 y=8.875−0.75x（expr:"8.875-0.75*x"）；内切线 y=1.3333x−5.5 与 y=11.5−1.3333x；切点整体 +(2,3)；oncircle+online 优先。
  - 变式 B（外切退化）：d=r1+r2=4 ⇒ 仅 3 条公切线（2 外+1 内），内切线退化为过两圆切点的竖直线 x=4，function 写不出 y=mx+c，只画 perpendicular + message 说明，别硬凑斜率。
  - 变式 C（相交/内含）：|r1−r2|<d<r1+r2（相交）⇒ 只有 2 条外公切线、无内公切线（Hi 在两圆内部，从圆内点向圆无实切线、判别式<0）；d<|r1−r2|（内含）⇒ 0 条；如实 message、不画 function、不编 k。
  - 变式 D（等半径）：r1=r2 ⇒ 外位似中心在无穷远，2 条外公切线平行于连心线（如 O1(0,0)/O2(5,0) r=2 ⇒ y=2、y=−2，function expr:"2"/"-2"），内切线仍过中点、斜率 ±r/√((d/2)²−r²)；别套 He=d·r1/(r1−r2) 除零。
  - 变式 E（快照）：先 inspect 回读两圆心坐标与半径、重算 d 与 r1±r2 定位置关系、重算 He/Hi/m/c 与全部切点/expect，别沿用 3.5/0.5/0.75/1.3333；【自检回读】后按例6只发修正项、不 clear 整板。
- 判定要点：条数由 d 与 r1±r2 决定（外离 4/外切 3/相交 2/内切 1/内含 0）；位似中心外除 r1−r2、内除 r1+r2 别记反；圆心不在原点截距 c=y0−m·He.x 别漏 y0；竖直切线 function 写不出时只画 perpendicular、不编 k=∞；与例17/104/109 的点圆切线勿互相顶替。

## TODO 交接更新（2026-12-20 第八十七轮）
1. [本轮已完成] 例110 两圆内/外公切线·位似中心代数法 few-shot + docs 用例 233/234（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "公切线"经 grep 在 2D 正文 0 次（仅 TODO 注释 1 次），例17/104/109 均点圆切线，"两圆公切线"正文 0 次，属真正空白点；"两点式/截距式"与例101/102 高度同构、"已知两圆交点坐标求两圆方程"较繁非常规，均跳过；高线/角平分线/位似/旋转/外接圆/四心/圆锥曲线轨迹/两圆公共弦已充分覆盖，不重复劳动。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"两点式/截距式求直线方程"（须确认与例101/102 差异化点）、"已知两圆交点坐标求两圆方程"、"两圆相切/相交条件 |O₁O₂|=r₁±r₂ 的 evaluate 判定"等空白点；避开例3/11/17/21/34/38/42/43/48/72/77/81/82/98/99/100/101/102/103/104/105/106/107/108/109/110 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例110 的 m=±0.75/±1.3333 与八条 oncircle/四条 online 残差在真实 JSXGraph 落点目视确认。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第八十七轮追加）
- 例110（用例 233/234）：协议无 commonTangent op、verify 无 kind:tangent/位似；公切线靠 function expr（m/c 数值化）+ oncircle + online + perpendicular + evaluate 呈现，别编 op/kind。
- 位似中心：外 He=(d·r1/(r1−r2),0)、内 Hi=(d·r1/(r1+r2),0)；外切线斜率 ±|r1−r2|/√(d²−(r1−r2)²)、内切线 ±(r1+r2)/√(d²−(r1+r2)²)，先算成数值再写 expr；圆心不在原点时截距 c=y0−m·He.x（别漏 y0）；r1=r2 时 He 除零，外切线平行于连心线。
- 相切验证复用既有 online（残差=点到线距离）把 expect 设成 r：如 verify online of:[O1,T1,U1] expect:3.5 表示 O1 到外切线 T1U1 的距离=r1；切点连线必须取自同一条切线（一端在 c1、一端在 c2），别跨线配对。
- 切点是圆心到切线的垂足（由 m/c 算出），别当中点/垂足硬套、别硬猜坐标；evaluate 用 expr+x 形式五条各不相同（(r1−r2)²、外斜率²=a²/(d²−a²)、(r1+r2)²、内斜率²=b²/(d²−b²)、切点代入），负数加括号如 (−3)*(−3)。
- 条数随位置关系变：外离 4/外切 3/相交 2/内切 1/内含 0；竖直切线 function 写不出时只画 perpendicular、不编 k=∞；m<0 那条负项写后面（"4.375-0.75*x"），m=4/3 写 1.3333 近似残差 <1e-4 远小于 tol 0.05。
- 数值全经 Python 核算：O1(0,0) r1=3.5 O2(5,0) r2=0.5 d=5 ⇒ a=3/b=4、m外=±0.75/m内=±1.3333、He=(5.8333,0)/Hi=(4.375,0)、外切线 c=∓4.375/内 c=∓5.8333、切点 T1(2.1,−2.8)/U1(5.3,−0.4)/T2(2.1,2.8)/U2(5.3,0.4)/T3(2.8,−2.1)/U3(4.6,0.3)/T4(2.8,2.1)/U4(4.6,−0.3)、圆心到线距 3.5/0.5 全中；平移变式 O1(2,3) O2(7,3) ⇒ 外 c=−2.875/8.875、内 c=−5.5/11.5。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 235（第八十八轮 · 例111 指数/对数函数互为反函数·关于 y=x 对称 · 正向范式）
- 自然语言：在同一坐标系画指数函数 y=2^x 和它的反函数对数函数 y=log₂x，并验证两个图象关于直线 y=x 对称。
- 期望命令序列：function f1 expr:"2^x" from:-4 to:4 → function g1 expr:"ln(x)/ln(2)" from:0.05 to:5 → point Q(−4,−4) → point R(4,4) → line diag through:[Q,R]（y=x）→ point P(1,2) → point P2(2,1) → point D(1.5,1.5) → verify evaluate "2^0"→1 / "2^1"→2 / "2^2"→4 / "ln(1)/ln(2)"→0 / "ln(2)/ln(2)"→1 → verify distance [P,D]→0.7071 / [P2,D]→0.7071 → verify collinear [P,D,P2]→0 → verify perpendicular [P,P2,Q,R]→0 → verify online [D,Q,R]→0 → inspect ids:[f1,g1,diag,Q,R,P,P2,D]。
- 判定要点：协议无 exp/log/inverse op、verify 无 kind:exp/log/symmetry，别编；指数用幂写法 "2^x"（JessieCode 与 JS 降级 ^→** 都支持），对数用换底 ln(x)/ln(2)、底数写数值别写 0.5 当分母；对数定义域 x>0、from 设 0.05 避开 x=0 渐近线，指数 y>0、x 轴渐近线；对称性靠"定点 (0,1)/(1,0) + 对称点对 P(1,2)↔P'(2,1) + 中点 D(1.5,1.5) 落在 y=x 上（online expect 0）+ P/D/P' 共线（collinear expect 0）+ PP'⊥y=x（perpendicular expect 0）+ |PD|=|P'D|=√0.5≈0.7071（distance 相等）"五路交叉核；evaluate 五条各不相同、残差全 0 才算过。

## 用例 236（第八十八轮 · 例111 变式 · 底数 0<a<1/底数 e/滑动条底数/快照/退化）
- 自然语言变式：①底数 a=0.5 递减；②底数 e；③滑动条底数 a；④快照被拖动；⑤a=1 退化。
- 期望行为：
  - 变式 A（0<a<1）：指数 y=0.5^x、对数 y=ln(x)/ln(0.5) 均递减但仍互为反函数、关于 y=x 对称；定点 (0,1)/(1,0) 不变；对称点对 P(−1,2)（0.5^(−1)=2）↔ P'(2,−1)（log₀.₅2=−1）；ln(0.5)<0，换底分母写 ln(0.5) 别写 ln(2) 或 0.5。
  - 变式 B（底数 e）：指数 expr:"e^x"（JS 降级把 e→Math.E）、对数 expr:"ln(x)"；f(0)=1/g(1)=0/f(1)=e≈2.7183/g(e)=1；对称点对 (1,e)↔(e,1)。
  - 变式 C（滑动条底数）：a 取 1.5~3（避开 a=1）→ function expr:"a^x" 与 "ln(x)/ln(a)" 拖动联动；a=1 时指数退化为 y=1、对数不存在，如实 message，不硬画。
  - 变式 D（快照）：先 inspect 回读两条函数当前 expr 与定义域、确认仍互为反函数与对称点对，别沿用 2/0.7071；【自检回读】后按例6只发修正项、不 clear 整板。
  - 变式 E（退化 a=1 / a≤0）：a=1 指数 y=1 水平线、log₁ 无定义；a≤0 指数非实、对数底非法；如实 message，不画 function。
- 判定要点：换底公式 ln(x)/ln(a) 分母必须是底数的自然对数、a 写正数且≠1；0<a<1 递减但定点与对称性不变；evaluate 用 expr 直接求值（例42/43/105~110 同款），ln 为 JessieCode 惯例函数（同已有 sin/cos）；symmetry 靠 distance/collinear/perpendicular/online 关系断言，别编 op/kind。

## TODO 交接更新（2026-12-20 第八十八轮）
1. [本轮已完成] 例111 指数/对数函数互为反函数·关于 y=x 对称 few-shot + docs 用例 235/236（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "指数函数/对数函数/幂函数/绝对值函数"经 grep 在 2D 正文均 0 次（真正空白点）；"两点式/截距式"与例101/102 高度同构、"两圆相切/相交条件"已被例82 完整覆盖（惯性候选，不重复劳动）；"线性规划/可行域"例37 已覆盖、"点关于点对称"与例92 变式 D 中点逆用重复，均跳过。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"幂函数 y=x^n 图象（n=2/3/−1 的奇偶与定义域）"、"绝对值函数 y=|x| 与分段函数图象"、"函数 y=f(x) 与 y=|f(x)| 图象变换"等空白点；避开例21/34/37/82/101/102/106/107/108/109/110/111 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例111 的 ln(x)/ln(2) 与 0.7071 等在真实 JSXGraph JessieCode 环境落点目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第八十八轮追加）
- 例111（用例 235/236）：协议无 exp/log/inverse op、verify 无 kind:exp/log/symmetry；指对函数靠 function expr（幂写法 2^x + 换底 ln(x)/ln(2)）呈现，对称性靠 evaluate 定点 + distance/collinear/perpendicular/online 关系断言，别编 op/kind。
- 表达式写法：指数用幂写法 "2^x"（JessieCode 与 JS 降级 ^→** 都支持），别写 "exp(2*x)" 这类错式；对数无原生 log_a op，用换底 ln(x)/ln(a)，a 写数值正数且≠1；ln 是 JessieCode 惯例函数（同已有 sin/cos），evaluate 用 expr 直接求值。
- 定义域：对数 x>0、from 设 0.05 避开 x=0 渐近线（同例34 分段裁剪机制），别从负数起画、别硬连过 x=0；指数 y>0、x 轴是水平渐近线。
- 对称验证：取指数上一点 P(1,2) 与对数上对应点 P'(2,1)，中点 D 在 y=x 上（online expect 0）、P/D/P' 共线（collinear expect 0）、PP'⊥y=x（perpendicular expect 0）、|PD|=|P'D|=√0.5≈0.7071（distance 相等），四路交叉才过；0<a<1 递减但定点与对称性不变，a=1 退化如实说明。
- 数值全经 Python 核算：2^0=1、2^1=2、2^2=4、ln(1)/ln(2)=0、ln(2)/ln(2)=1、|PD|=|P'D|=√0.5≈0.70711、共线叉积 0、垂直点积 0；底数 e 时 f(1)=e≈2.7183、g(e)=1。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 237（第八十九轮 · 例112 菱形判定与作图·对角线互相垂直平分 · 正向范式）
- 自然语言：画一个菱形，已知一条对角线 AC：A(−3,0)、C(3,0)，边长 5，求另两个顶点 B、D 并验证它是菱形。
- 期望命令序列：point A(−3,0) → point C(3,0) → point O(0,0) → point B(0,4) → point D(0,−4) → segment AC from:A to:C → segment BD from:B to:D → polygon rh points:[A,B,C,D] → midpoint M1 of:[A,C] → midpoint M2 of:[B,D] → verify distance [A,B]→5 / [B,C]→5 / [C,D]→5 / [D,A]→5 → verify perpendicular [A,C,B,D]→0 → verify distance [M1,M2]→0 → verify evaluate "3^2+4^2"→25 / "6*8/2"→24 → inspect ids:[A,B,C,D,O,M1,M2,AC,BD,rh]。
- 判定要点：协议无 rhombus op、verify 无 kind:rhombus，别编；先按勾股 BO=√(s²−AO²)=√(25−9)=4 算半对角线（AO=3、s=5），把 B(0,4)/D(0,−4) 坐标数值化写进 point，不写 sqrt/表达式；菱形判定靠"四边 AB=BC=CD=DA=5（distance×4）+ 对角线 AC(x轴)⊥BD(y轴)（perpendicular expect 0）+ 两对角线中点 M1=M2=O 重合（distance expect 0）"三路交叉核；evaluate 勾股 3²+4²=25 与面积 ½·6·8=24 均写数字字面量、残差全 0 才算过；polygon 顶点按环序 A→B→C→D，别交叉。

## 用例 238（第八十九轮 · 例112 变式 · 两对角线/旋转/正方形退化/快照）
- 自然语言变式：①给定两条对角线长 AC=6、BD=8；②对角线绕中点旋转 30°；③两对角线相等退化为正方形；④快照被拖动。
- 期望行为：
  - 变式 A（给定两对角线长）：AC=6、BD=8 ⇒ 以中点 O 为原点放 A(3,0)/C(−3,0)/B(0,4)/D(0,−4)，四边=√(3²+4²)=5、面积=½·6·8=24；给的是长度而非端点时，先建中点再按半长放四顶点，别沿用示例的 A(−3,0)/C(3,0)。
  - 变式 B（旋转 30°）：A=(3cos30°,3sin30°)≈(2.598,1.5)、B=(−4sin30°,4cos30°)=(−2,3.464)、C=−A、D=−B；cos/sin 先算成小数写进 point，别把表达式塞进 point；verify 四边等长（≈5）与两对角线中点重合仍成立，perpendicular 点积≈0（tol 0.5）。
  - 变式 C（正方形退化）：两对角线相等 AC=BD=6 ⇒ A(3,0)/B(0,3)/C(−3,0)/D(0,−3)，四边=√18≈4.2426、四角=90°，可加 verify angle=90°；正方形是菱形特例，但一般菱形别硬套直角。
  - 变式 D（快照）：先 inspect 回读四顶点当前坐标，重算对角线中点/垂直/四边与面积 expect，别沿用 5/24/3/4；【自检回读】后按例6只发修正项、不 clear 整板。
- 判定要点：对角线互相垂直平分是菱形的充要条件，四边等长、对角线垂直、对角线中点重合三路都要 verify，只验一路不够；半对角线 BO=√(s²−AO²) 心算成数值（4）再写 point；面积 evaluate 写 "6*8/2"=24 别塞 id；旋转后顶点仍数值化；与例30/50/87/29 的四边形作图勿互相顶替。

## TODO 交接更新（2026-12-20 第八十九轮）
1. [本轮已完成] 例112 菱形判定与作图·对角线互相垂直平分 few-shot + docs 用例 237/238（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "菱形"经 grep 在 2D 正文仅点型样式 face:diamond 与瓦里尼翁变式 C 提及，无独立菱形作图/判定例题（真正空白点）；上一轮候选"幂函数 y=x^n / 绝对值函数 y=|x|"虽亦空白，本轮优先补任务点名的易错几何图形类，留作下一轮；例30/50/87/29 均非对角线垂直平分求菱形，不重复劳动。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"幂函数 y=x^n 图象（n=2/3/−1 奇偶与定义域）"、"绝对值函数 y=|x| 与分段函数图象"、"函数 y=f(x) 与 y=|f(x)| 图象变换"等空白点；避开例21/30/34/37/50/82/87/101/102/106/107/108/109/110/111/112 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例112 的 B(0,4)/D(0,−4) 与四边=5、对角线垂直在真实 JSXGraph 落点目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第八十九轮追加）
- 例112（用例 237/238）：协议无 rhombus op、verify 无 kind:rhombus；菱形靠 distance 四边等长 + perpendicular 对角线垂直 + midpoint 重合 + evaluate 勾股/面积断言 + inspect 呈现，别编 op/kind。
- 半对角线 BO=√(s²−AO²) 必须心算成数值（本例 s=5、AO=3 ⇒ BO=4）再写 point，别写 sqrt/√(...) 表达式；勾股断言交给 verify evaluate "3^2+4^2"=25。
- 菱形判定三路缺一不可：四边等长（distance×4）、对角线垂直（perpendicular）、对角线中点重合（distance(M1,M2)=0）；polygon 顶点按环序 A→B→C→D，别交叉。
- 面积=½·d₁·d₂ 用 evaluate "6*8/2"=24（数字字面量、别塞 id）；旋转后的顶点坐标先算成小数再写 point；正方形退化（两对角线相等）可加 angle=90°，但一般菱形别硬套直角。
- 数值全经 Python 核算：AO=3、BO=4、A(−3,0)/B(0,4)/C(3,0)/D(0,−4)、AB=BC=CD=DA=5、AC·BD 点积=0、M1=M2=(0,0)、3²+4²=25、6·8/2=24 全中；变式旋转 30° 与正方形退化数值按同一口径重算。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 239（第九十轮 · 例113 幂函数 y=x^n·n=2/3 偶函数与 n=−1 奇函数定义域分段 · 正向范式）
- 自然语言：在同一坐标系画幂函数 y=x^(2/3) 和 y=1/x，验证前者是偶函数（图象关于 y 轴对称）、后者是奇函数（图象关于原点对称），并注意各自定义域。
- 期望命令序列：function f1 expr:"(x^2)^(1/3)" from:-6 to:6 → function f2 expr:"1/x" from:-6 to:-0.1 → function f3 expr:"1/x" from:0.1 to:6 → point P(2,1.5874) → point P2(−2,1.5874) → point M1(0,1.5874) → point O(0,0) → point Y(0,5) → line yaxis through:[O,Y] → midpoint ME of:[P,P2] → point Q(2,0.5) → point Q2(−2,−0.5) → midpoint MO of:[Q,Q2] → verify evaluate "(4)^(1/3)"→1.5874 / "((-2)^2)^(1/3)"→1.5874 / "1/2"→0.5 / "1/(-2)"→−0.5 → verify distance [P,ME]→2 / [P2,ME]→2 / [ME,M1]→0 → verify collinear [P,ME,P2]→0 → verify perpendicular [P,P2,O,Y]→0 → verify online [ME,O,Y]→0 → verify distance [MO,O]→0 → verify distance [Q,O]→2.0616 / [Q2,O]→2.0616 → verify collinear [Q,O,Q2]→0 → inspect ids:[f1,f2,f3,P,P2,M1,O,Y,yaxis,ME,Q,Q2,MO]。
- 判定要点：协议无 power op、verify 无 kind:parity/domain，别编；分数次幂负底数出 NaN，必须写 (x^2)^(1/3) 而非 x^(2/3) 才覆盖 x<0；y=1/x 定义域 x≠0 须拆两条 from/to（-6~-0.1 与 0.1~6）避开渐近线；偶函数靠对称点对 P/P' + 中点 ME 落 y 轴（online expect 0）+ PP'⊥y 轴（perpendicular expect 0）+ |P−ME|=|P'−ME|=2 + 共线四路交叉核；奇函数靠 Q/Q' 中点 MO 与 O 重合（distance expect 0）+ 共线 + 等距 √4.25≈2.0616；evaluate 四条各不相同、残差全 0 才算过。

## 用例 240（第九十轮 · 例113 变式 · n=2/3/1/2 与滑动条/快照）
- 自然语言变式：①n=2 抛物线；②n=3 三次函数；③n=1/2 平方根；④滑动条指数 n；⑤快照被拖动。
- 期望行为：
  - 变式 A（n=2）：function expr:"x^2" from:-4 to:4，偶函数、过 (0,0)/(±1,1)/(±2,4)；与 x^(2/3) 同为偶，但 x² 在原点光滑、x^(2/3) 有尖点。
  - 变式 B（n=3）：function expr:"x^3" from:-3 to:3，奇函数、过 (±1,±1)/(±2,±8)，关于原点对称；整数次幂负底数合法，可直接写。
  - 变式 C（n=1/2）：function expr:"sqrt(x)" from:0 to:6（或 "x^(1/2)" 仅 x≥0），只画右半支、定义域 x≥0；别从负数起画，负底数出 NaN。
  - 变式 D（滑动条 n）：n 取 0.3~3（避开 n≤0 与无理指数负底数 NaN）→ expr:"(x^2)^(n/2)" 保持偶函数联动；n<0 时拆两段 from/to 避开 x=0。
  - 变式 E（快照）：先 inspect 回读 f1/f2/f3 当前 expr 与 from/to，确认仍覆盖负半轴与 x=0 两侧断开，别沿用 1.5874/0.5；【自检回读】后按例6只发修正项、不 clear 整板。
- 判定要点：n>1 增速递增、0<n<1 上凸缓增、n<0 双曲线分两支；分数次幂负半轴改写 (x^2)^(1/3)，n<0 分段 from/to；奇偶交叉核同用例 239，别编 op/kind。

## TODO 交接更新（2026-12-20 第九十轮）
1. [本轮已完成] 例113 幂函数 y=x^n（n=2/3 偶 / n=−1 奇·定义域分段）few-shot + docs 用例 239/240（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "幂函数/绝对值函数/y=|x|"经 grep 在 2D 正文 0 次（仅 TODO 注释提及，真正空白点）；例21/34/37/101/102/106/107/111 方向不同，不重复劳动；本轮选幂函数因同时覆盖"函数定义域范围/分段裁剪"与奇偶性交叉自检，绝对值函数与图象变换留作下一轮。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"绝对值函数 y=|x| 与分段函数图象"、"函数 y=f(x) 与 y=|f(x)| 图象变换"、"三角形高线/角平分线作图"等空白点；避开例21/30/34/37/50/82/87/101/102/106/107/108/109/110/111/112/113 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例113 的 (x^2)^(1/3) 与 1/x 两段定义在真实 JSXGraph JessieCode 环境落点目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第九十轮追加）
- 例113（用例 239/240）：协议无 power op、verify 无 kind:parity/domain；幂函数靠 function expr + from/to 分段，奇偶靠 distance/collinear/perpendicular/online/evaluate 断言，别编 op/kind。
- 分数次幂负底数：JessieCode/JS 降级里 x^(2/3) 对 x<0 出 NaN，必须改写 (x^2)^(1/3)；整数次幂 x^2/x^3 可直接写；n=1/2 定义域 x≥0 只画右半支。
- n<0 的 y=1/x 定义域 x≠0：拆 from:-6 to:-0.1 与 from:0.1 to:6 两条 function，别一条硬连过 x=0 渐近线；同例34 分段裁剪机制。
- 偶函数交叉核四路缺一不可：对称点对 + 中点落 y 轴（online expect 0）+ 连线垂直轴（perpendicular expect 0）+ 等距（distance 相等）+ 共线；奇函数靠中点与原点重合（distance expect 0）+ 共线 + 等距 √4.25≈2.0616。
- 数值全经 Python 核算：2^(2/3)=4^(1/3)≈1.5874011、|PM1|=|P'M1|=2、Q(2,0.5)/Q'(−2,−0.5)、|QO|=|Q'O|=√4.25≈2.0616、1/2=0.5、1/(−2)=−0.5 全中。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 241（第九十一轮 · 例114 绝对值函数 y=|x| 与 y=|x−2| 分段函数图象 · 正向范式）
- 自然语言：在同一坐标系画 y=|x| 并验证它是偶函数（图象关于 y 轴对称、V 形顶点在原点），再把它向右平移 2 个单位得 y=|x−2|，验证新图象关于 x=2 对称、顶点在 (2,0)。
- 期望命令序列：function f1 expr:"-x" from:-5 to:0 → function f2 expr:"x" from:0 to:5 → point V(0,0) → point Y(0,5) → line yaxis through:[V,Y] → point P(3,3) → point P2(−3,3) → midpoint ME of:[P,P2] → function f3 expr:"-(x-2)" from:-3 to:2 → function f4 expr:"x-2" from:2 to:7 → point V2(2,0) → point L(2,5) → line axis2 through:[V2,L] → point Q(5,3) → point Q2(−1,3) → midpoint ME2 of:[Q,Q2] → verify evaluate "-(-3)"→3 / "3"→3 / "-(-1-2)"→3 / "5-2"→3 → verify distance [P,ME]→3 / [P2,ME]→3 / [ME,V]→3 → verify collinear [P,ME,P2]→0 → verify perpendicular [P,P2,V,Y]→0 → verify online [ME,V,Y]→0 → verify distance [V2,V]→2 → verify distance [Q,ME2]→3 / [Q2,ME2]→3 → verify collinear [Q,ME2,Q2]→0 → verify perpendicular [Q,Q2,V2,L]→0 → verify online [ME2,V2,L]→0 → inspect ids:[f1,f2,f3,f4,V,Y,yaxis,P,P2,ME,V2,L,axis2,Q,Q2,ME2]。
- 判定要点：协议无 abs op、verify 无 kind:abs/parity/vertex，别编；绝对值函数按 x 符号拆两条 function 各自 from/to（左 "-x"、右 "x"），别只写一条 expr；evaluate 只塞数字字面量、脑内取绝对值写正数，别塞 abs/sqrt/id；偶函数靠点对 P/P' + 中点 ME 落 y 轴（online expect 0）+ PP'⊥y 轴（perpendicular expect 0）+ 等距 3 + 共线四路交叉；平移靠 V2(2,0) 与 V 距离 2 + 点对 Q/Q' 中点 ME2(2,3) 落 x=2 轴 + QQ'⊥x=2 + 等距 3；尖点 x=0/x=2 两支同值 0，端点闭区间重叠避免断开。

## 用例 242（第九十一轮 · 例114 变式 · abs 一条写法/翻折/三段/滑动条/快照）
- 自然语言变式：①y=|x−2| 用 abs 一条；②y=|x²−4| 翻折；③y=|x|+|x−2| 三段；④滑动条平移 a；⑤快照被拖动。
- 期望行为：
  - 变式 A（abs 一条）：若引擎支持 abs，试 expr:"abs(x-2)" from:-3 to:7 一条画完（JessieCode/JS 降级多支持）；分段两条更稳、可分别 style，函数表达式长度可控。
  - 变式 B（y=|x²−4|）：function expr:"x^2-4" from:-5 to:-2 与 from:2 to:5 保留正值段 + expr:"4-x^2" from:-2 to:2 翻折负值段；尖点 (±2,0)，中段峰 (0,4)。
  - 变式 C（y=|x|+|x−2|）：x<0 时 =−2x+2、0≤x<2 时 =2、x≥2 时 =2x−2，拆三条 function 各自 from/to，verify evaluate 核中间水平段 y=2。
  - 变式 D（滑动条 a）：a 取 −3~3 → y=|x−a| 拆 expr:"-(x-a)" from:-5 to:(a 当前数值) 与 "x-a" from:(a 当前数值) to:5；端点写数字，别写 "a" 表达式；拖动 a 顶点联动。
  - 变式 E（快照）：先 inspect 回读 f1~f4 expr 与 from/to，确认尖点 x=0/x=2 未拖断，别沿用 3/2；【自检回读】后按例6只发修正项、不 clear 整板。
- 判定要点：绝对值翻折=把负值区间翻转符号（负变正），分段边界在零点；别编 op/kind；evaluate 只塞数字字面量；变式 C 三段别漏中间水平段；滑动条端点写当前数值不写标识符。

## TODO 交接更新（2026-12-21 第九十一轮）
1. [本轮已完成] 例114 绝对值函数 y=|x| 与 y=|x−2| 分段函数图象 few-shot + docs 用例 241/242（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "绝对值函数 y=|x|/分段函数图象"经 grep 在 2D 正文 0 次独立例题（仅 TODO 注释与用例11 权宜做法提及，真正空白）；用例11/例21/34/37/101/102/106/107/111/113 方向不同，不重复劳动；本轮选绝对值函数承接上一轮 TODO 首选。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"函数 y=f(x) 与 y=|f(x)| 图象变换"、"三角形高线/角平分线作图"、"几何变换（平移/旋转/对称）"等空白点；避开例21/30/34/37/50/82/87/101/102/106/107/108/109/110/111/112/113/114 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例114 两条 function 在 x=0/x=2 尖点处是否连续无断开、真实 JSXGraph 落点目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第九十一轮追加）
- 例114（用例 241/242）：协议无 abs op、verify 无 kind:abs/parity/vertex；绝对值靠按 x 符号拆两条 function 各自 from/to，对称性靠 distance/collinear/perpendicular/online/evaluate 断言，别编 op/kind。
- evaluate expr 只吃数字字面量，脑内取绝对值后写正数，别塞 abs/sqrt/id/中文符号（同例42/43/105~113）。
- 绝对值函数若只写一条 expr 想当然覆盖全域会漏负半轴：用例11 明确分段函数需两条不同 expr 的 function（左 "-x"、右 "x"），端点 from/to 写数字。
- 平移 y=|x−a| 顶点从 (0,0) 移到 (a,0)，对称点对中点落 x=a 轴；滑动条 a 的端点写当前数值不写标识符。
- 数值全经 Python 核算：|3|=|−3|=3、|5−2|=|−1−2|=3、V(0,0)→V2(2,0) 右移 2、ME(0,3)/ME2(2,3) 落轴全中。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 243（第九十二轮 · 例115 二分法求零点·零点存在性定理）
- 自然语言：用二分法求 f(x)=x³−x−1 在区间 [1,2] 内的零点（精确到 0.01），画出函数图象并标注每轮二分的区间端点。
- 期望命令序列：
  1. `function fbis expr:"x^3-x-1" from:0 to:2.5`（一条曲线）。
  2. `point O(0,0)/X(3,0)` + `line xaxis through:[O,X]`（x 轴参考，区间刻度可视化）。
  3. `point A(1,−1)/B(2,5)`（端点落在曲线上，f(1)<0<f(2) 异号）。
  4. `point a0(1,0)/b0(2,0)/m1(1.5,0)/m2(1.25,0)/m3(1.375,0)/m4(1.3125,0)/m5(1.34375,0)`（区间端点与 5 轮二分中点，均 y=0）。
  5. `verify evaluate` ×7：x=1 expectRange:[−2,−0.5]、x=2 expectRange:[4,6]（端点异号）；x=1.5→0.875、x=1.25→−0.296875、x=1.375→0.224609、x=1.3125→−0.051514、x=1.34375→0.082611（tol:0.001，各中点 f 值符号逼近）。
  6. `verify distance` ×5：a0-b0=1、a0-m1=0.5、m2-m1=0.25、m2-m3=0.125、m4-m5=0.03125（tol:0.001，区间逐次减半）。
  7. `inspect ids:[fbis,O,X,xaxis,A,B,a0,b0,m1,m2,m3,m4,m5]` 回读。
  8. message 报：f(1)<0<f(2) 异号 ⇒ (1,2) 有零点；二分五轮锁定 (1.3125,1.34375)，取 1.32 为近似根（真根≈1.324718，误差<0.01）。
- 判定要点：二分法四阶段（读状态→规划→分步→自检）完整呈现；端点异号用 expectRange 一正一负、中点用 expect+tol 核符号；区间长用 distance 核且端点 y=0；evaluate expr 写 `"x^3-x-1"` 配 x 数值（executor 把 ^→**）；命令顺序先创建后引用；真根/各中点 f 值数值准确。
- 差异化：与例42/43（zeros/roots 直接读引擎求根）、例105（因式分解代数法）方向不同——本例展示"逐步二分 + 符号级自检"的过程范式。

## 用例 244（第九十二轮 · 例115 变式 · 换区间/高精度/端点同号/快照拖动）
- 自然语言变式：①区间改 [2,3]；②精确到小数点后 6 位；③端点同号；④快照被拖动。
- 期望行为：
  - 变式 A（换区间 [2,3]）：先 verify evaluate x:2 (<0)/x:3 (=23>0) 核异号再二分；本函数唯一正根在 (1,2)，别硬套 [1,2] 中点序列。
  - 变式 B（高精度 10⁻⁶）：需约 17 轮，AI 只画 function + 末尾若干关键点，message 说明"二分 wk 轮后区间宽 <10⁻⁶，取中点"，不把 17 个中点全画出来。
  - 变式 C（端点同号）：message 说明二分法不适用（无零点/偶数个零点/相切），commands 只画 function + 两端点 + 异号断言 pass:false，别编造收缩序列（呼应例45 相切二分失效）。
  - 变式 D（快照拖动）：先 inspect 回读 fbis expr 与各点坐标，确认曲线未被拖变；【自检回读】后按例6只发修正项、不 clear 整板；端点被拖离 x 轴先修 y=0 再核距离。
- 判定要点：换区间先核异号；高精度不堆命令；端点同号要停手别编序列；快照回读只发修正；全程不编 op/kind。

## TODO 交接更新（2026-12-21 第九十二轮）
1. [本轮已完成] 例115 二分法求零点·零点存在性定理 few-shot + docs 用例 243/244（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "二分法/零点存在性定理"经 grep 在 2D 正文 0 次独立例题（仅头部 TODO 讲相切局限，非例题，真正空白）；上一轮 TODO 点名的三候选均已被覆盖：高线/角平分线见例47/49/52/54/58/61/63/71、y=|f(x)| 翻折见例28/114变式B、几何变换见例4/15/19/27/28/33，不重复劳动。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"数列通项/递归图象"、"线性规划可行域顶点"、"函数图象反对称"等空白点；避开例21/30/34/37/50/82/87/101~115 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例115 二分收缩各中点在真实 JSXGraph 落点目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第九十二轮追加）
- 例115（用例 243/244）：协议无 bisection op、verify 无 kind:root/zero/sign；二分法靠 function 曲线 + point 区间刻度 + verify evaluate(expectRange/符号) + verify distance(区间减半) + inspect 表达，别编 op/kind。
- evaluate expr 写 `"x^3-x-1"` 配 x 数值（executor.js evalExprAt 把 ^→** 并支持 x 取值，已核实源码）；expect 写精确数值、expectRange 写异号区间；别塞 abs/sqrt/id/中文符号（同例42/43/114）。
- 区间长度用 distance 核，端点必须落在 y=0 的 x 轴上（距离=横坐标差）：1→0.5→0.25→0.125→0.03125 逐次减半。
- 中点按当前区间 [a,b] 的中点 (a+b)/2 算成数值再写 point，按 f(m) 符号保留异号半区间；精确到 0.01 取末区间中点近似（真根≈1.324718，取 1.32 误差<0.01）。
- 数值全经 Python 核算：f(1)=−1、f(2)=5、f(1.5)=0.875、f(1.25)=−0.296875、f(1.375)=0.224609、f(1.3125)=−0.051514、f(1.34375)=0.082611。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。



## 用例 245（第九十三轮 · 例116：线性规划可行域顶点与目标函数最优解）
- 自然语言：在约束 x≥0、y≥0、x+y≤4、x−y≤2 下，求 z=3x+2y 的最大值，画出可行域并标出取最优的顶点。
- 期望命令序列：
  1. `point O(0,0)/X(8,0)/Y(0,8)` → `line xaxis/yaxis`（坐标轴）。
  2. `point P(4,0)/Q(0,4)` → `line L3`（x+y=4）；`point R(2,0)/S(0,-2)` → `line L4`（x−y=2）。
  3. `inequality rX boundary:yaxis side:right` + `rY boundary:xaxis side:above` + `r3 expr:"4-x" side:below` + `r4 expr:"x-2" side:above`，四条半平面叠加成可行域。
  4. `point A(0,0)/B(0,4)/C(3,1)/D(2,0)`（四顶点，C 为 L3∩L4 联立解）+ `function obj expr:"(11-3*x)/2" from:0 to:4`（过 C 的等值线）。
  5. `verify online` ×4：C 在 L3/C 在 L4 残差≈0、B 在 yaxis、D 在 xaxis（expect:0 tol:0.001）。
  6. `verify evaluate` ×6：`4-x`@3=1、`x-2`@3=1（C 处边界值）；`3*0+2*0`=0、`3*0+2*4`=8、`3*3+2*1`=11、`3*2+2*0`=6（四顶点目标值）。
  7. `inspect ids:[xaxis,yaxis,L3,L4,rX,rY,r3,r4,A,B,C,D,obj]` 回读。
  8. message 报：可行域四边形 A-B-C-D，z 在四顶点取值 0/8/11/6，最大值 11 在 C(3,1)；等值线 3x+2y=11 过 C。
- 判定要点：线性规划四阶段（读状态→规划→分步→自检）完整；边界先建后引用；竖边界 x=0 用 boundary+side:right 而非 expr；evaluate 把二元目标在顶点处折算成常量表达式（只吃单变量 x）；四顶点 z 与最优解数值准确；online 残差核顶点在边界。
- 差异化：与例37（单个不等式区域填充）、例115（二分求零点）方向不同——本例展示"可行域顶点 + 目标函数最优解"完整优化范式。

## 用例 246（第九十三轮 · 例116 变式 · 换目标/加约束/求最小/快照拖动）
- 自然语言变式：①目标函数改 z=2x+3y；②加约束 x≤2；③改求最小值；④快照被拖动。
- 期望行为：
  - 变式 A（z=2x+3y）：y 系数更大，最优跳到 B(0,4) 得 12（A=0/C=9/D=4）；四处 evaluate 常量表达式换 2*x+3*y 代入值，等值线 y=(12−2x)/3，不套用 C。
  - 变式 B（加约束 x≤2）：新增竖直线 x=2 + 一支 inequality(boundary+side:left)，可行域被削去 D 侧，顶点重算后逐个 evaluate；先 inspect 回读新增线 id 再引用。
  - 变式 C（求最小值）：z 最小在 A(0,0)=0；仍用四顶点 evaluate 比较、取最小而非最大，message 说明"最小值在原点取得"。
  - 变式 D（快照拖动）：先 inspect 回读边界线与顶点确认未变形；【自检回读】后按例6只发修正项、不 clear 整板；顶点被拖离边界先修 point 再核 online。
- 判定要点：换目标重算最优点不套旧点；加约束先 inspect 再引用新线；求最小取最小；快照回读只发修正；全程不编 op/kind。

## TODO 交接更新（2026-12-21 第九十三轮）
1. [本轮已完成] 例116 线性规划可行域顶点+目标函数最优解 few-shot + docs 用例 245/246（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "线性规划可行域顶点/目标函数最优解"经 grep 在 2D 正文 0 次独立例题（"可行域"仅例37变式A直线填充、"目标函数/最优解"0 次，真正空白）；同批候选"数列通项/递归""函数反对称 antisymmetry"均 0 次，留作后续；避开例21/30/34/37/50/82/87/101~115 已覆盖主题。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"数列通项/递归图象"、"函数图象反对称 antisymmetry"等空白点；避开例21/30/34/37/50/82/87/101~116 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例116 四条 inequality 填充方向（尤其 boundary 模式 left/right）在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第九十三轮追加）
- 例116（用例 245/246）：协议无 lp/feasible/optex op、verify 无 kind:optimum/feasible/max；线性规划靠 line 边界 + inequality 填充 + point 顶点 + verify online/evaluate 表达，别编 op/kind。
- 目标函数 z=3x+2y 是二元、evaluate 只吃单变量 x（executor.js evalExprAt 已核实）：把顶点坐标代入写成常量表达式如 `"3*3+2*1"`（=11）配 x:0 求值，别塞 y/z/id/中文。
- inequality 竖直边界 x=0 不能用 expr（expr 只认 y=f(x)），须 boundary 引用 y 轴 line + side:right（executor inequalitySpec 的 SIDE_MAP 已核实支持 left/right/above/below）；四条 side 的真实填充方向需在带浏览器环境目视确认，填反就 remove 后改 side/inverse 重发（同例37）。
- 可行域四顶点 A(0,0)/B(0,4)/C(3,1)/D(2,0) 由边界两两联立求得，全经 Python 核算：z=3x+2y 得 0/8/11/6，最大 11 在 C(3,1)；C 同时在 L3:x+y=4 与 L4:x−y=2 上（联立 2x=6 ⇒ x=3,y=1）。
- 等值线 3x+2y=11 → y=(11−3x)/2 过 C(3,1)、y 截距 5.5；online 残差断言（expect:0 tol:0.001）核顶点在边界，evaluate 核 C 处两条边界 y 值均为 1，双路交叉确认。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 247（第九十四轮 · 例117：三次函数图象关于任意点 (a,b) 的中心对称/反对称）
- 自然语言：画三次函数 f(x)=x³−6x²+12x−7 的图象，说明它的对称中心，并验证图象关于该点中心对称（反对称）。
- 期望命令序列：
  1. `function f expr:"x^3-6*x^2+12*x-7" from:-1 to:5`（展开式曲线；配方 (x−2)³+1、拐点 x=−b/(3a)=2、f(2)=1 ⇒ 中心 C(2,1)）。
  2. `point C(2,1)`（对称中心）+ `point P(3,2)/P2(1,0)`（t=1 对称对）+ `point Q(4,9)/Q2(0,−7)`（t=2 对称对，P′=(2a−x,2b−y) 非 (−x,−y)）。
  3. `midpoint MP of:[P,P2]` + `midpoint MQ of:[Q,Q2]`（两对中点都应落中心 C）。
  4. `verify evaluate` ×7：`x^3-6*x^2+12*x-7`@2=1、@3=2、@1=0、@4=9、@0=−7；`1^3+1+(-1)^3+1`=2、`2^3+1+(-2)^3+1`=2（核 f(a+t)+f(a−t)=2b，t=1/2 两对）。
  5. `verify distance` ×6：MP→C=0、MQ→C=0（中点落中心）；P→C=√2≈1.4142、P2→C=√2；Q→C=√68≈8.2462、Q2→C=√68（对称点等距，tol:0.01）。
  6. `verify collinear` ×2：P/C/P2 与 Q/C/Q2 三点共线（expect:0 tol:0.001）。
  7. `inspect ids:[f,C,P,P2,Q,Q2,MP,MQ]` 回读。
  8. message 报：f=(x−2)³+1，对称中心 C(2,1)（拐点），两对中点落 C、f(2+t)+f(2−t)=2=2b，故关于 C 中心对称（反对称）。
- 判定要点：中心对称四阶段（读状态→规划→分步→自检）完整；符号计算配方求拐点定中心；对称点 P′=(2a−x,2b−y) 非原点对称；先 function 后 point 后 midpoint 后 verify（先创建后引用）；evaluate 吃 x 配数值、反对称和式用常量表达式；distance 用小数 expect + tol 0.01；中点/等距/共线三路交叉；不编 op/kind。
- 差异化：与例21（顶点式）、例113（幂函数关于原点/坐标轴奇偶）、例114（绝对值分段）方向不同——本例展示"三次曲线关于非原点 (a,b) 中心对称/反对称 + 拐点定中心"范式。

## 用例 248（第九十四轮 · 例117 变式 · 原点奇函数/换中心/展开式/快照拖动）
- 自然语言变式：①中心在原点（奇函数）；②中心改 (1,−2)；③只给展开式不配方；④快照被拖动。
- 期望行为：
  - 变式 A（原点奇函数）：f(x)=x³−3x 中心 C(0,0)，f(−x)=−f(x)，对称点对 P(t,f(t))/P′(−t,−f(t)) 中点即原点；与例113 幂函数奇函数同源。
  - 变式 B（换中心 (1,−2)）：f(x)=(x−1)³−2=x³−3x²+3x−3，拐点 x=3/3=1、f(1)=−2 ⇒ C(1,−2)；对称点 P(2,−1)/P′(0,−3) 中点 C，evaluate/distance 数值全改，别套 C(2,1)。
  - 变式 C（只给展开式）：先算拐点 x=−b/(3a)，再令 u=x−a、v=y−b 验证 v(u)=u³ 为奇函数；别凭图象肉眼猜中心坐标。
  - 变式 D（快照拖动）：先 inspect 回读 f 的 expr 与 C/P/P′ 坐标确认未变形；【自检回读】后按例6只发修正项、不 clear 整板；点被拖离中点先修 point 再核 distance(MP,C)=0。
- 判定要点：换中心重算拐点与对称对不套旧点；原点中心退化到奇函数；展开式先配方求拐点；快照回读只发修正；全程不编 op/kind。

## TODO 交接更新（2026-12-21 第九十四轮）
1. [本轮已完成] 例117 三次函数关于任意点 (a,b) 中心对称（反对称）+ docs 用例 247/248（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "函数图象反对称 antisymmetry / 关于任意点中心对称"经 grep 在 2D 正文 0 次独立例题（"反对称/antisymmetry"仅 TODO 注释出现；例113 为幂函数关于原点/坐标轴奇偶、transform 中心对称属几何变换命令，均不同），真正空白；同批候选"数列通项/递归图象"grep 仍 0 次，留作后续；避开例21/30/34/37/50/82/87/101~116 已覆盖主题。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"数列通项/递归图象"、"分段函数值域/最值"等空白点；避开例21/30/34/37/50/82/87/101~117 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例117 曲线 f 在 from:-1 to:5 的视野范围、对称点 P/Q 落点在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第九十四轮追加）
- 例117（用例 247/248）：协议无 symmetry/antisym op、verify 无 kind:center/antisym；中心对称靠 function + point + midpoint + verify evaluate/distance/collinear 表达，别编 op/kind。
- "关于点 (a,b) 中心对称"≠"关于原点对称"（例113 奇函数）：中心不在原点，对称点 P′=(2a−x,2b−y) 而非 (−x,−y)；本例 C(2,1)、P′=(1,0)、Q′=(0,−7)。
- 对称中心靠符号计算：三次式 ax³+bx²+cx+d 配方后拐点 x=−b/(3a)、y=f(x) 即中心（本例配方 (x−2)³+1 ⇒ x=6/3=2、f(2)=1）；别凭图象猜。
- evaluate 只吃单变量 x（executor.js evalExprAt 已核实）：expr:"x^3-6*x^2+12*x-7" 配 x 数值求 f；反对称和式用常量表达式如 "1^3+1+(-1)^3+1"（=2）配 x:0，executor 把 ^→**、忽略无 x 的常量式，别塞中文/id。
- distance 断言 expect 用小数（√2≈1.4142、√68≈8.2462）且 tol 放宽到 0.01，别写 "√2" 这种符号串（judgeMeasure 只认 expect 数字 + expectRange 区间）。
- 数值全经 Python 核算：拐点 x=2、f(2)=1/f(3)=2/f(1)=0/f(4)=9/f(0)=−7、两对中点=(2,1)、f(3)+f(1)=f(4)+f(0)=2=2b、|P−C|=√2、|Q−C|=√68、两对共线残差 0。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 249（第九十五轮 · 例118：数列通项与递推图象 · 等差数列 aₙ=2n+1）
- 自然语言：等差数列 aₙ=2n+1，画出前 5 项图象并验证这些项落在通项直线上、相邻项等距。
- 期望命令序列：
  1. `function fAP expr:"2*x+1" from:0 to:5`（通项连续延拓直线 y=2x+1，仅作辅助；数列本体是正整数离散点）。
  2. `point A1(1,3)/A2(2,5)/A3(3,7)/A4(4,9)/A5(5,11)`（前5项离散点，坐标先算成数值再写，先创建后引用）。
  3. `verify evaluate` ×5：`2*x+1`@1=3、@2=5、@3=7、@4=9、@5=11（核通项值与离散点纵坐标一致）。
  4. `verify collinear` ×3：A1/A2/A3、A2/A3/A4、A3/A4/A5 三点共线（expect:0 tol:0.001，核点落通项直线；online 第二项不认 function 故改用 collinear 三点式）。
  5. `verify distance` ×4：A1→A2、A2→A3、A3→A4、A4→A5 均 =√5≈2.2361（expect 小数 + tol:0.01，公差 d=2 的几何表现）。
  6. `inspect ids:[fAP,A1,A2,A3,A4,A5]` 回读。
  7. message 报：前5项落通项直线 y=2x+1（共线残差0）、相邻距恒 √5≈2.2361（公差 d=2），故为等差。
- 判定要点：数列四阶段（读状态→规划→分步→自检）完整；通项连续延拓与正整数离散点区分；evaluate 核通项 + collinear 核共线 + distance 核等距三路交叉；先 function 后 point 后 verify（先创建后引用）；evaluate 吃 x 配数值、distance 用小数 expect + tol 0.01；不编 op/kind。
- 差异化：与例21（顶点式）、例34（分段裁剪）、例101/102（待定系数函数）、例113（幂函数奇偶）、例114（绝对值分段）方向不同——本例展示"数列通项直线 + 正整数离散点 + 共线/等距/通项三路自检"范式。

## 用例 250（第九十五轮 · 例118 变式 · 等比/斐波那契递推/快照拖动）
- 自然语言变式：①等比数列 aₙ=2^(n−1)；②斐波那契递推 a₁=a₂=1、aₙ₊₂=aₙ₊₁+aₙ；③快照被拖动。
- 期望行为：
  - 变式 A（等比 aₙ=2^(n−1)）：`function gGP expr:"2^(x-1)" from:0 to:4` + `point B1(1,1)/B2(2,2)/B3(3,4)/B4(4,8)` → verify evaluate `2^(x-1)`@1=1/@2=2/@3=4/@4=8 核通项 + distance 相邻 √2≈1.4142/√5≈2.2361/√17≈4.1231 核间距递增；等比离散点不共线，别套等差的 collinear 断言。
  - 变式 B（斐波那契递推）：无简单初等通项，纯 point F1(1,1)/F2(2,1)/F3(3,2)/F4(4,3)/F5(5,5)/F6(6,8) → verify evaluate 常量式 "1+1"=2(a3)/"1+2"=3(a4)/"2+3"=5(a5)/"3+5"=8(a6) 配 x:0 核 aₙ₊₂=aₙ₊₁+aₙ + distance 相邻 1/√2≈1.4142/√2≈1.4142/√5≈2.2361/√10≈3.1623 核间距递增；别编 recurrence op。
  - 变式 C（快照拖动）：先 inspect 回读 fAP 的 expr 与 A1~A5 坐标确认未变形；【自检回读】后按例6只发修正项、不 clear 整板；点被拖离通项先修 point 再重核 evaluate/collinear/distance。
- 判定要点：等比点不共线不套 collinear；斐波那契用常量表达式核递推不编 recurrence op；evaluate 常量式配 x:0；distance 用小数 expect + tol；快照回读只发修正；全程不编 op/kind。

## TODO 交接更新（2026-12-22 第九十五轮）
1. [本轮已完成] 例118 数列通项与递推图象 few-shot + docs 用例 249/250（纯提示词两文件纯追加、0 删除行、executor/3D 分支/前端/appId 零改动）。
2. [已复核] "数列通项/递归图象/等差数列/等比数列/斐波那契"经 grep 在 2D 正文 0 次独立例题（仅 TODO 注释提及；唯一命中 8567 行为 3D tetraballs3d 等比数列描述，非 2D 例题），真正空白；例21/34/101/102/113/114 方向不同，不重复劳动；承接第九十四轮 TODO 首选。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"分段函数值域/最值"、"绝对值不等式图象"等空白点；避开例21/30/34/37/50/82/87/101~118 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例118 通项曲线 fAP 在 from:0 to:5 的视野范围、离散点 A1~A5 落点在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第九十五轮追加）
- 例118（用例 249/250）：协议无 sequence/recurrence op、verify 无 kind:sequence/recurrence；数列靠 function 通项曲线 + point 正整数离散点 + verify evaluate/distance/collinear 表达，别编 op/kind。
- 数列图象是正整数离散点，function 曲线只是通项的连续延拓辅助，别把连续曲线当数列本体；等差通项是直线故离散点共线，等比/斐波那契是曲线/递推故不共线，别混用 collinear。
- online 断言第二项只认 line/segment/ray（executor lineEndpoints 取 point1/point2），function 曲线无端点，别写 online of:[P,functionId]；核"点落通项直线"改用 collinear 三点式。
- evaluate 只吃单变量 x（executor.js evalExprAt 已核实）：expr 写 "2*x+1"/"2^(x-1)" 配 x 数值求通项；递推常量式 "1+1"/"1+2"/"2+3"/"3+5" 配 x:0，executor 把 ^→**、忽略无 x 的常量式，别塞中文/id。
- distance 断言 expect 用小数（√5≈2.2361、√2≈1.4142、√17≈4.1231、√10≈3.1623）且 tol 放宽到 0.01，别写 "√5" 这种符号串（judgeMeasure 只认 expect 数字 + expectRange 区间）。
- 数值全经 Python 核算：等差 a1~a5=3/5/7/9/11、相邻距 √5≈2.23607 恒定；等比 a1~a4=1/2/4/8、相邻距 √2≈1.41421/√5≈2.23607/√17≈4.12311 递增；斐波那契前6项 1/1/2/3/5/8、递推四条全真、相邻距 1/√2/√2/√5/√10≈3.16228。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 251（第九十六轮 · 例119：绝对值不等式 |x+1|+|x−3| ≤ 6 的解集与几何意义）
- 自然语言：解绝对值不等式 |x+1|+|x−3| ≤ 6，在数轴上标出解集，并验证解集端点到 −1 与 3 的距离之和等于 6、区间内最小值等于两定点距离。
- 期望命令序列：
  1. `point A(−1,0)/B(3,0)` + `line axis through:[−8,0,8,0]`（数轴与两定点，d=|AB|=4）。
  2. `function f1 expr:"-2*x+2" from:−8 to:−1`、`function f2 expr:"4" from:−1 to:3`、`function f3 expr:"2*x-2" from:3 to:8`（按 x 相对 a、b 三段去绝对值；中段恒为 d=4）。
  3. `function thr expr:"6" from:−8 to:8`（阈值 y=c=6）。
  4. `point L(−2,0)/M(1,0)/R(4,0)` + `segment sol from:L to:R`（端点 (a+b±c)/2=−2/4、中点 (a+b)/2=1，绿色粗线高亮解集 [−2,4]）。
  5. `verify evaluate` ×9：三段代表点 f1@−3=8/f1@−2=6/f2@0=4/f2@3=4/f3@4=6/f3@5=8 + 端点公式 `(-1+3-6)/2`=−2、`(-1+3+6)/2`=4、`(-1+3)/2`=1（配 x:0）。
  6. `verify distance` ×7：|LA|=1、|LB|=5、|RA|=5、|RB|=1、|MA|=2、|MB|=2、|AB|=4。
  7. `verify evaluate` ×3：`1+5`=6、`5+1`=6、`2+2`=4（距离和核端点=c、中点=d）。
  8. `verify collinear` [L,A,M,B,R]=0（数轴五点共线）+ `verify online` [L,axis]/[M,axis]/[R,axis]=0（三点归属数轴）。
  9. `inspect ids:[A,B,axis,f1,f2,f3,thr,L,M,R,sol]` 回读。
  10. message 报：解集 [−2,4]（长度 6=c）、最小值 4=|AB| 在 [−1,3] 上取到、端点到 A/B 距离和=6。
- 判定要点：四阶段（读状态→规划→分步→自检）完整；符号计算拆三段 + 阈值交点定端点 + 距离和几何意义；evaluate/distance/collinear/online/inspect 五路交叉；先创建后引用；不编 op/kind；online 第二项只认 line/segment/ray（用 axis，不用 function thr）。
- 差异化：与例114（只画 y=|x| 绝对值函数图象）、例34（分段裁剪）、例37（不等式区域）、例115（二分法求零点）方向不同——本例展示"绝对值不等式解集 + 距离和几何意义 + 数轴端点/最小值自检"范式。

## 用例 252（第九十六轮 · 例119 变式 · 严格不等号/无解/单绝对值）
- 自然语言变式：①|x−1|+|x−4| < 5；②|x+2|+|x−2| ≤ 3；③|2x−1| ≤ 5。
- 期望行为：
  - 变式 A（严格不等号 |x−1|+|x−4| < 5）：d=3<c=5，三段 `"-2*x+5"`/`"3"`/`"2*x-5"` + 阈值 `"5"` → 开区间 (0,5)（端点不取，point 空心或 message 说明）、最小值 3@[1,4]；point A(1,0)/B(4,0)/L(0,0)/M(2,0)/R(5,0) → verify evaluate 三段@0/5/2 + distance |LA|=1/|LB|=4/|MA|=1/|MB|=2 + evaluate `1+4`=5/`1+2`=3。
  - 变式 B（无解 |x+2|+|x−2| ≤ 3）：d=4>c=3，三段 `"-2*x"`/`"4"`/`"2*x"` + 阈值 `"3"` 在最小值下方、无交点 ⇒ 解集 ∅；verify evaluate `"4"`@0=4、`"4-3"`@0=1 即可，别硬画端点或编空集 op。
  - 变式 C（单绝对值 |2x−1| ≤ 5）：两段 `"1-2*x"` from:−8 to:0.5、`"2*x-1"` from:0.5 to:8 + 阈值 `"5"` → 解集 [−2,3]、尖点 (0.5,0) 最小值 0；verify evaluate@−2=5/@3=5/@0=0 + `"(1-5)/2"`=−2、`"(1+5)/2"`=3（端点由 2x−1=±5 解，别套 (a+b±c)/2）。
- 判定要点：c>d 区间 / c<d 无解 / c=d 单点 / 严格不等号开区间四态分清；阈值线 thr 是 function 不作 online 第二项；端点公式分子分母别混用；全程不编 op/kind。

## TODO 交接更新（2026-12-22 第九十六轮）
1. [本轮已完成] 例119 绝对值不等式 |x−a|+|x−b| ≤ c 的解集与几何意义 few-shot + docs 用例 251/252（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "绝对值不等式/值域/最值"经 grep 在 2D 正文 0 次独立例题（例114 只画 y=|x| 函数图象，不分解不等式解集；例34/37/115 方向不同），真正空白；承接第九十五轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"分段函数值域/最值"、"含参函数/不等式讨论"等空白点；避开例21/30/34/37/50/82/87/101~119 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例119 三段 f1/f2/f3 与阈值线 thr 在 from:−8 to:8 的视野范围、解集高亮线段落点在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第九十六轮追加）
- 例119（用例 251/252）：协议无 absInequality op、verify 无 kind:abs/solutionSet/valueRange；靠三段 function + 阈值 function + point/segment 数轴解集 + verify evaluate/distance/collinear/online 表达，别编 op/kind。
- 分段表达式先化成数值系数（−2*x+2/4/2*x−2），显式 from/to 首尾相接，别写 abs(...) 或含 a/b/c 字母的表达式。
- 解集端点通式：c≥d=|a−b| 时 [(a+b−c)/2,(a+b+c)/2]、长度恰为 c；c<d 无解；c=d 退化为单点 x=(a+b)/2；严格不等号用开区间、端点不取。
- online 第二项只认 line/segment/ray，阈值线 thr 是 function 故不能作 online 第二项，核数轴归属用 axis（line），核共线用 collinear 五点式。
- evaluate 只吃单变量 x：分段式如 "-2*x+2" 配 x 数值，端点公式与距离和写纯数字式配 x:0，别塞中文/id/绝对值符号。
- 数值全经 Python 核算：主例 d=4、L=−2/M=1/R=4、f(−3)=8/f(−2)=6/f(0)=4/f(3)=4/f(4)=6/f(5)=8、|LA|=1/|LB|=5/|RA|=5/|RB|=1/|MA|=|MB|=2/|AB|=4；变式 A 开区间 (0,5) 最小值 3、变式 B 无解（4>3）、变式 C 解集 [−2,3]；executor 同款 evalExprAt 复核 30 项全对。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。
## 用例 253（第九十七轮 · 例120 · 分段函数的值域与最值）
- 自然语言：画出分段函数 f(x)=−x−1（−3≤x≤0）、x²（0<x≤2）、−x+6（2<x≤3）的图象，标出最大值点和最小值点，并验证值域为 [−1,4]。
- 期望行为：
  - 先读状态→规划：逐段求值域——f1=−x−1 在 [−3,0] 单调减得 [−1,2]、f2=x² 在 [0,2] 单调增得 [0,4]、f3=−x+6 在 (2,3] 单调减得 [3,4)，并集 [−1,4]；全局最小 −1@x=0、最大 4@x=2。
  - 命令序列：`point Vmin(0,−1)` → `point Vmax(2,4)` → `function f1 "-x-1" from:−3 to:0` → `function f2 "x^2" from:0 to:2` → `function f3 "-x+6" from:2 to:3` → `line ylo through[−8,−1,8,−1]` → `line yhi through[−8,4,8,4]` → verify evaluate×8（f1@−3=2/@0=−1、f2@0=0/@1=1/@1.5 expectRange[−1,4]/@2=4、f3@2=4/@3=3、跨度 `4-(-1)`=5）→ verify online Vmin↔ylo、Vmax↔yhi（残差 0）→ verify distance Vmin↔Vmax =√29≈5.3852 → inspect 七图元。
  - 注意每段一条 function 显式 from/to 首尾相接，别写成一条 expr 或塞 abs/min/max；值域是各段并集、全局最值比较所有段。
- 判定要点：evaluate 吃单变量 x（负号/负字面量合法）、expectRange 是区间判定与 expect 点判定不同；online 第二项只认 line/segment/ray，ylo/yhi 为 line 可核；distance 核最值点坐标；全程不编 op/kind。

## 用例 254（第九十七轮 · 例120 变式 · 两端可取 / 值域间断）
- 自然语言变式：①f(x)=|x| 在 [−2,2] 的值域与最值；②跳跃分段 f(x)=−x−2（−3≤x≤0）、x+4（0≤x≤2）的值域。
- 期望行为：
  - 变式 A（|x| 值域 [0,2]）：两条 function "-x" from:−2 to:0 与 "x" from:0 to:2；最小点 Vmin(0,0)、最大点 VmaxL(−2,2)/VmaxR(2,2) 两个；verify evaluate "-x"@−2=2/"x"@2=2/"-x"@0=0 + distance Vmin→VmaxL=Vmin→VmaxR=√8≈2.8284 + online 两最大点同在 y=2 线。
  - 变式 B（值域真间断 [−2,1]∪[4,6]）：两条 function "-x-2"/"x+4"；全局最小 −2@x=0、最大 6@x=2；verify evaluate 各段端点 + expectRange 各段代表值落自身段值域；别把值域连成 [−2,6] 或只取一段。
  - 变式 C（快照上改）：已有 f1/f2/f3 先 inspect 回读 expr 与 from/to，按例6只补发偏差项或换 id 新建，不 clear 整板。
- 判定要点：值域并集可含两个孤立最大点或真空隙；闭区间端点可取到；与例21 顶点式、例34 分段裁剪、例114 绝对值函数、例116 线性规划、例119 绝对值不等式方向不同。

## TODO 交接更新（2026-12-22 第九十七轮）
1. [本轮已完成] 例120 分段函数的值域与最值 few-shot + docs 用例 253/254（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "值域/最值"经 grep 在 2D 正文仅散见规范说明（ymin/ymax 值域裁剪、顶点式最值回读），无"逐段求值域取并集定全局最值点"独立例题；承接第九十六轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"含参函数/不等式讨论"、"函数图象的平移/伸缩变换 f(x±a)/af(x)"等空白点；避开例21/30/34/37/50/82/87/101~120 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例120 三段 function 在 from:−3→0→2→3 的衔接、最值点 Vmin/Vmax 与值域界 ylo/yhi 落点在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第九十七轮追加）
- 例120（用例 253/254）：协议无 range/optex op、verify 无 kind:range/extremum/valueRange；靠 function 三段 + point 最值点 + line 值域上下界 + verify evaluate/online/distance/expectRange 表达，别编 op/kind。
- 分段每段一条 function 显式 from/to 首尾相接（−3→0、0→2、2→3），别写一条 expr 或 abs/min/max；值域是各段 y 值并集、全局最值比较所有段，别只盯一段。
- expectRange:[lo,hi] 是"落入区间"判定（核代表值落值域内），与 expect 点判定不同；online 第二项只认 line/segment/ray，ylo/yhi 为 line 可核、function 不可。
- evaluate 只吃单变量 x：expr 写 "-x-1"/"x^2"/"-x+6" 配 x 数值，executor evalExprAt ^→** 且正确处理负号/负字面量，别塞中文/其他变量/id。
- 数值全经 Python 核算：f1(−3)=2/f1(0)=−1、f2(0)=0/f2(1)=1/f2(2)=4、f3(2)=4/f3(3)=3、并集 [−1,4] 跨度 5、|VminVmax|=√29≈5.3852；变式 A 值域 [0,2] 两端距 √8≈2.8284、变式 B [−2,1]∪[4,6]。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 255（第九十八轮 · 例121 · 函数图象的平移与伸缩变换）
- 自然语言：画 y=x²，再分别画出纵向拉伸 2 倍的 y=2x²、横向压缩到 1/2 的 y=(2x)²、向右平移 3 的 y=(x−3)²，以及先右移 3 再上移 1 最后纵向拉伸 2 倍的 y=2(x−3)²+1；标出各曲线顶点与母曲线上 P(1,1) 的对应点，验证变换关系。
- 期望行为：
  - 先读状态→规划：母 f=x² 顶点 V0(0,0)、代表点 P(1,1)；纵向 2x² → PV(1,2)（x 不变 y 翻倍）；横向 (2x)² → PH(0.5,1)（y 不变 x 减半）；平移 (x−3)² → 顶点 VT(3,0)、PC(4,1)；组合 2(x−3)²+1 → 顶点 VG(3,1)、PGC(4,3)。
  - 命令序列：`point V0(0,0)` → `point P(1,1)` → `point PV(1,2)` → `point PH(0.5,1)` → `point VT(3,0)` → `point PC(4,1)` → `point VG(3,1)` → `point PGC(4,3)` → `function f "x^2" from:-3 to:3` → `function gv "2*x^2" from:-2 to:2` → `function gh "(2*x)^2" from:-1.5 to:1.5` → `function ht "(x-3)^2" from:0 to:6` → `function gc "2*(x-3)^2+1" from:1 to:5` → verify evaluate×8（f@1=1、gv@1=2、gh@0.5=1、gh@1=4、ht@4=1、ht@3=0、gc@3=1、gc@4=3）→ verify distance×7（|V0VT|=3、|V0VG|=√10≈3.1623、|VTVG|=1、|PPV|=1、|PPH|=0.5、|PPC|=3、|PPGC|=√13≈3.6056）→ inspect 十三图元。
  - 注意三者口径严格隔离：纵向 A·f 只改 y、横向 f(bx) 只改 x、平移 f(x−h)+k 顶点 (h,k)；组合顶点是 (h,k) 不是 (h,A·k)，k 不参与纵向伸缩。
- 判定要点：协议无函数解析式伸缩 op（transform scale 只作用于几何对象）、verify 无 kind:transform/affine/stretch，靠 function + point + verify evaluate/distance 表达，不编 op/kind；evaluate 吃单变量 x，executor evalExprAt ^→** 且括号/乘法/负号合法。

## 用例 256（第九十八轮 · 例121 变式 · 纯纵向 / 纯横向伸长 / 快照上改）
- 自然语言变式：①f=x² 纵向拉伸 3 倍并下移 2 得 3x²−2；②f=x² 横向伸长 2 倍得 x²/4；③已有 f/gv/ht 的快照上只补偏差项。
- 期望行为：
  - 变式 A（纵向 3f−2）：顶点 (0,−2)，P(1,1)→(1,1)（y 乘 3 再减 2）；verify evaluate "3*x^2-2"@1=1/@0=−2 + distance 顶点 |V0(0,0)VG(0,−2)|=2；A 与 k 都作用在 y 上，别把 k 也乘 A。
  - 变式 B（横向伸长 2 倍）：expr "x^2/4"（即 f(x/2)），P(1,1)→(2,1)（x 翻倍 y 不变）；verify evaluate "x^2/4"@2=1 + distance |P(1,1)P'(2,1)|=1；横向伸长对应 f(x/2) 而非 f(2x)，与主例横向压缩成对照。
  - 变式 C（快照上改）：已有 f/gv/ht 先 inspect 回读 expr 与 from/to，按例6只补发偏差项或换 id 新建，不 clear 整板。
- 判定要点：b>1 是横向压缩、伸长 2 倍要写 f(x/2)；(x−h) 的 h>0 右移别写反；与例4 transform translate、例15 滑动条平移动画、例16 对称演示、例46 三角函数五点法、例114 |x| 平移对称轴方向不同。

## TODO 交接更新（2026-12-22 第九十八轮）
1. [本轮已完成] 例121 函数图象的平移与伸缩变换 few-shot + docs 用例 255/256（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "平移/伸缩"经 grep 在 2D 正文仅例15（滑动条平移动画）、例4（几何对象 transform translate）、例16（对称）、例46（三角 φ）、例114（|x| 平移轴），无"纵向 A·f / 横向 f(bx) / 平移 f(x−h)+k 三者辨析与组合逐点 verify"独立例题；承接第九十七轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"含参函数/不等式讨论"、"导函数与原函数图象对照"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~121 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例121 五条 function 在 from:−3→−2→−1.5→0→1 的视野范围、8 个顶点/对应点落点在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第九十八轮追加）
- 例121（用例 255/256）：协议无函数解析式伸缩 op（transform scale 只作用于几何对象）、verify 无 kind:transform/affine/stretch；靠 function 五条 + point + verify evaluate/distance 表达，别编 op/kind。
- 纵向 A·f(x) 只改 y、横向 f(bx) 只改 x、平移 f(x−h)+k 顶点 (h,k)，三者口径严格隔离；b>1 横向压缩、伸长 2 倍写 f(x/2)；组合顶点是 (h,k) 不是 (h,A·k)，k 不参与纵向伸缩。
- evaluate 只吃单变量 x：expr 写 "2*x^2"/"(2*x)^2"/"2*(x-3)^2+1" 配 x 数值，executor evalExprAt ^→** 且括号/乘法/负号合法，别塞中文/其他变量/id。
- 数值全经 Python 核算：f(1)=1、gv(1)=2、gh(0.5)=1、gh(1)=4、ht(4)=1、ht(3)=0、gc(3)=1、gc(4)=3；|V0VT|=3、|V0VG|=√10≈3.1623、|VTVG|=1、|PPV|=1、|PPH|=0.5、|PPC|=3、|PPGC|=√13≈3.6056；变式 A 3x²−2@0=−2、变式 B x²/4@2=1。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 257（第九十九轮 · 例122 · 导函数与原函数图象对照）
- 自然语言：画 f(x)=x³−3x 和它的导函数 f′(x)=3x²−3，标出原函数的极大值点、极小值点以及导函数的零点和顶点，并验证单调区间与驻点对应关系。
- 期望行为：
  - 先读状态→规划：符号求导 fp=3x²−3=3(x−1)(x+1) → 解 fp=0 得驻点 x=±1 → 回代 f(−1)=2、f(1)=−2 定极大值点 M(−1,2)、极小值点 N(1,−2)；fp 顶点 ZV(0,−3)，零点 ZA(−1,0)/ZB(1,0) 与两驻点横坐标对齐；x<−1 与 x>1 导数为正递增、−1<x<1 导数为负递减。
  - 命令序列：`point M(-1,2)` → `point N(1,-2)` → `point ZA(-1,0)` → `point ZB(1,0)` → `point ZV(0,-3)` → `function f "x^3-3*x" from:-2.5 to:2.5` → `function fp "3*x^2-3" from:-2.5 to:2.5` → `segment vA from:M to:ZA` → `segment vB from:N to:ZB` → verify evaluate×7（f@−1=2、f@1=−2、fp@−1=0、fp@1=0、fp@0=−3、fp@−2=9、fp@2=9）→ verify distance×3（|MZA|=2、|NZB|=2、|ZAZB|=2）→ verify online×2（ZA/ZB 在 xaxis）→ verify perpendicular×1（["M","ZA","ZA","ZB"] 残差 0）→ inspect 九图元。
  - 注意极值点在原函数上、导函数零点在 x 轴上，横坐标同纵坐标不同；单调性看 f′ 正负而非 f′ 自身升降。
- 判定要点：协议无 derivative/diff op、verify 无 kind:derivative/slope/monotonic，靠 function 两条 + point + segment + verify evaluate/distance/online/perpendicular 表达，不编 op/kind；online 第二项填 xaxis/line/segment/ray，perpendicular 四项均为已定义点 id。

## 用例 258（第九十九轮 · 例122 变式 · 驻点在原点 / 导函数恒正无驻点 / 快照上改）
- 自然语言变式：①f=x³−3x² 的驻点、极值与导函数对照；②f=x³+x 的导函数与单调性；③已有 f/fp 的快照上只补偏差项。
- 期望行为：
  - 变式 A（驻点之一在原点）：function "x^3-3*x^2" 与 "3*x^2-6*x"；驻点 (0,0) 极大、(2,−4) 极小，导函数顶点 (1,−3)、零点 (0,0)/(2,0)；verify evaluate "3*x^2-6*x"@0=0/@2=0/@1=−3 + "x^3-3*x^2"@0=0/@2=−4 + distance |ZA(0,0)ZB(2,0)|=2、|M(0,0)N(2,−4)|=√20≈4.4721；驻点与零点重合处不画零长投影段。
  - 变式 B（无驻点恒增）：function "x^3+x" 与 "3*x^2+1"；f′=3x²+1>0 恒成立、处处递增无极值点；verify evaluate "3*x^2+1"@0=1/@−2=13/@2=13 均 expectRange:[0.1,20] + "x^3+x"@−1=−2/@1=2；不硬画不存在的极值点。
  - 变式 C（快照上改）：已有 f/fp 先 inspect 回读 expr 与 from/to，按例6只补发偏差项或换 id 新建，不 clear 整板。
- 判定要点：与例4 transform、例15 滑动条平移动画、例21 顶点式、例115 二分法求零点、例120 分段值域、例121 平移伸缩方向不同。

## TODO 交接更新（2026-12-23 第九十九轮）
1. [本轮已完成] 例122 导函数与原函数图象对照 few-shot + docs 用例 257/258（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "导函数/导数/驻点/单调区间"经 grep 在 2D 正文仅切线垂直、公切线斜率平方的常量 evaluate 出现，无"符号求导→驻点/极值点→单调区间→原函数与导函数同屏对照 + 逐点 verify"独立例题；承接第九十八轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"含参函数/不等式讨论"、"导数应用·切线斜率与函数单调性证明"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~122 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例122 两条 function 在 from:−2.5→2.5 的视野范围、驻点/极值点/导函数零点与投影线段在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第九十九轮追加）
- 例122（用例 257/258）：协议无 derivative/diff op、verify 无 kind:derivative/slope/monotonic；靠 function 两条 + point + segment + verify evaluate/distance/online/perpendicular 表达，别编 op/kind。
- 符号求导先行：f=x³−3x → fp=3x²−3 → 驻点 x=±1 → 极大值点 M(−1,2)、极小值点 N(1,−2)；极值点在原函数上、导函数零点 ZA(−1,0)/ZB(1,0) 在 x 轴上，横坐标同纵坐标不同；单调性看 f′ 正负而非 f′ 自身升降。
- evaluate 只吃单变量 x：expr 写 "x^3-3*x"/"3*x^2-3" 配 x 数值，executor evalExprAt ^→** 且负号/负字面量合法，别塞中文/其他变量/id；online 第二项只认 line/segment/ray 或 xaxis/yaxis，别填 function。
- 数值全经 Python 核算 + executor 同款 evalExprAt 复核 17 项全对：f(−1)=2、f(1)=−2、fp(±1)=0、fp(0)=−3、fp(±2)=9；|MZA|=|NZB|=|ZAZB|=2、MZA⊥ZAZB 残差 0；变式 A g(2)=−4/gp(1)=−3、|MN|=√20≈4.4721，变式 B hp(0)=1/hp(±2)=13。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 259（第一百轮 · 例123 · 含参二次函数零点个数与判别式三分支）
- 自然语言：画含参二次函数 y=(x−1)²+a，用滑动条 a 控制参数，按 a 的取值讨论它与 x 轴交点个数，并验证零点与判别式关系。
- 期望行为：
  - 先读状态→规划：配方 y=(x−1)²+a ⇒ 对称轴 x=1、顶点 V(1,a)；展开 x²−2x+(1+a) ⇒ Δ=4−4(1+a)=−4a，a<0 两交点 x=1±√(−a)、a=0 相切于 (1,0)、a>0 无交点；初始 a=−1 ⇒ Δ=4、零点 R1(0,0)/R2(2,0)、V(1,−1)、M(1,0)。
  - 命令序列：`slider a min:-3 max:3 value:-1 step:0.1` → `point V x:1 y:"a"`（动态绑定顶点）→ `point R1(0,0)` → `point R2(2,0)` → `midpoint M of:["R1","R2"]` → `line sym through:["V","M"]`（虚线对称轴）→ `function f "(x-1)^2+a" from:-1.5 to:3.5` → verify evaluate×6（"(0-1)^2+(-1)"@0=0、"(2-1)^2+(-1)"@2=0、"(1-1)^2+(-1)"@1=−1、"(-4)*(-1)"@0=4、"(-4)*(0)"@0=0、"(-4)*(2)"@0=−8）→ verify distance×4（|VR1|=|VR2|=√2≈1.4142、|VM|=1、|R1R2|=2）→ verify online×2（R1/R2 在 xaxis）→ verify perpendicular×1（["R1","R2","V","M"] 残差 0）→ inspect 七图元。
  - 注意 slider 必须先建后引用；V 随 a 联动而 R1/R2 是初始 a=−1 的静态零点，拖动后须按 x=1±√(−a) 重算；evaluate 只吃单变量 x 常量表达式，须把 a 代成数值。
- 判定要点：协议无 discriminant/参数分类 op、verify 不认滑动条名，靠 slider + point(y:"a") + function 带参表达式 + verify evaluate 代数值核 Δ 三分支 + distance/online/perpendicular 表达，不编 op/kind；Δ=−4a 符号别写反，a 是竖直平移量不是开口系数。

## 用例 260（第一百轮 · 例123 变式 · a=−3 两交点 / a=0.5 无交点 / 快照上改）
- 自然语言变式：①a=−3 时两零点与 Δ=12；②a=0.5 时 Δ<0 无交点；③已有 a/f/V 快照上拖动 a 后只补偏差项。
- 期望行为：
  - 变式 A（a=−3）：slider a value:−3（min:−5）+ function "(x-1)^2+a" from:−2.5 to:4.5；Δ=12>0，顶点 (1,−3)，零点 1±√3≈−0.7321 / 2.7321；verify evaluate "(0-1)^2+(-3)"@0=−2 expectRange:[−2.1,−1.9]、"(2-1)^2+(-3)"@2=−2、"(1-1)^2+(-3)"@1=−3、"(-4)*(-3)"@0=12。
  - 变式 B（a=0.5 无交点）：slider a value:0.5 + function "(x-1)^2+a"；Δ=−2<0，最小值 f(1)=0.5>0，全在 x 轴上方、不硬画交点；verify evaluate "(-4)*(0.5)"@0=−2 expectRange:[−2.1,−1.9] + "(1-1)^2+0.5"@1=0.5 expectRange:[0.4,0.6]。
  - 变式 C（快照上改）：已有 a/f/V 先 inspect 回读 a 当前值与 f 的 expr/from/to；按 x=1±√(−a) 重算零点并只补偏差 point/verify 或换 id 新建，不 clear 整板。
- 判定要点：与例4/15/16/21/37/99/100/103/105/121/122 方向不同；evaluate 不认 "a"，变式同样把参数代成数值常量。

## TODO 交接更新（2026-12-23 第一百轮）
1. [本轮已完成] 例123 含参二次函数零点个数与判别式三分支 few-shot + docs 用例 259/260（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "含参"经 grep 在 2D 正文 0 次独立例题（仅函数取值范围小节提"分段讨论"，例37 固定不等式区域、例100 圆判别式、例103 固定顶点式、例105 固定二次零点均不同）；承接第九十九轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"导数应用·切线斜率与函数单调性证明"、"含参一次/分式不等式分类讨论"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~123 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例123 滑动条 a 在 −3→3 拖动时动态顶点 V 与曲线联动、初始 a=−1 时 R1/R2/M/对称轴的真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百轮追加）
- 例123（用例 259/260）：协议无 discriminant/参数分类 op、verify 不认滑动条名；evaluate 只吃单变量 x 常量表达式，须把 a 代成数值再写 expr（如 "(0-1)^2+(-1)"、"(-4)*(-1)"），别编 op/kind。
- slider 先建后引用，function expr "(x-1)^2+a" 与 point V 的 y:"a" 均按滑动条 id 联动；但静态零点 R1/R2 仅在初始 a=−1 成立，拖动后须按 x=1±√(−a) 重算；a 是竖直平移量、不是开口系数（二次项系数恒 1）。
- Δ=(−2)²−4(1+a)=−4a：a<0 两交点、a=0 相切、a>0 无交点；online 第二项只认 line/segment/ray 或 xaxis/yaxis，别填 function。
- 数值全经 Python 核算 + executor 同款 evalExprAt 复核 9 项 evaluate 与 4 项 distance 全对：f(0)=f(2)=0、f(1)=−1、Δ@a=−1/0/2=4/0/−8；|VR1|=|VR2|=√2≈1.4142、|VM|=1、|R1R2|=2、VM⊥R1R2 残差 0；变式 A Δ=12 零点 1±√3，变式 B Δ=−2 最小值 0.5。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 261（第一百零一轮 · 例124 · 分式不等式 (x−1)/(x+2) ≥ 0 穿根法解集与两条渐近线）
- 自然语言：解分式不等式 (x−1)/(x+2) ≥ 0，画出 y=(x−1)/(x+2) 及其渐近线，在数轴上标出解集，并验证穿根法各区间符号与渐近线。
- 期望行为：
  - 先读状态→规划：符号除法 f(x)=(x−1)/(x+2)=1−3/(x+2) ⇒ 分子零点 x=1、分母零点 x=−2（定义域排除）；垂直渐近线 x=−2、水平渐近线 y=1，交于中心 C(−2,1)；临界点 −2/1 分三段，代表点 x=−3→4>0、x=0→−0.5<0、x=2→0.25>0（穿根符号 +/−/+），≥0 解集 (−∞,−2)∪[1,+∞)；x→−2⁻→+∞、x→−2⁺→−∞、x→±∞→1。
  - 命令序列：`function f "(x-1)/(x+2)" from:-8 to:8 segments:[[-8,-2.15],[-1.85,8]] ymin:-9 ymax:9` → `point C(-2,1)` → `point A(-2,-6)` → `point H(6,1)` → `line va through:["A","C"]`（虚线 x=−2）→ `line ha through:["C","H"]`（虚线 y=1）→ `point Z(1,0)` → `point L0(-7,0)` → `point L1(-2.2,0)` → `point R1(7,0)` → `segment solL from:L0 to:L1` → `segment solR from:Z to:R1` → verify evaluate×8（"(x-1)/(x+2)"@−3=4、@0=−0.5、@2=0.25、@1=0、"1-3/(x+2)"@2=0.25、@100=0.970588、@−2.01 expectRange:[290,310]、@−1.99 expectRange:[-310,-290]）→ verify distance×3（|ZC|=√10≈3.1623、|AC|=7、|CH|=8）→ verify online×2（Z 在 xaxis、Z 在 solR 起点）→ verify perpendicular×1（["A","C","C","H"] 残差 0）→ verify collinear×1（["L0","L1","Z","R1"] 残差 0）→ inspect 十二图元。
  - 注意 function segments 白名单避开极点 x=−2，禁止一条 from:-8 to:8 硬连竖线；line through 两点必须先建后引用；分母零点必排除、分子零点按 ≥ 含等号取实心。
- 判定要点：协议无 rationalInequality/signChart/asymptote op、verify 无 kind:sign/asymptote/limit，靠 function + line + segment + verify evaluate/distance/online/perpendicular/collinear 表达，不编 op/kind；水平渐近线取最高次系数比 1 而非 x 轴。

## 用例 262（第一百零一轮 · 例124 变式 · 严格 >0 / ≤0 / 含参 (x−a)/(x−b)>0 分类）
- 自然语言变式：①严格 (x−1)/(x+2)>0；②(x−1)/(x+2)≤0；③含参 (x−a)/(x−b)>0 取 a=3、b=−1 的分类讨论。
- 期望行为：
  - 变式 A（严格 >0）：解集 (−∞,−2)∪(1,+∞)，x=1 不取实心、solR 起点改为示意点 Z1(1.2,0) 或注明 x=1 空心；verify evaluate "(x-1)/(x+2)"@1=0 证端点不满足 >0。
  - 变式 B（≤0 取中段）：解集 (−2,1]，高亮 segment 从 L2(−1.8,0) 到 Z(1,0)（Z 实心含等号，−2 排除）；verify evaluate "(x-1)/(x+2)"@0=−0.5 expectRange:[−0.6,−0.4]、@1=0、@−2.01=301 expectRange:[290,310]（左段不满足 ≤0）。
  - 变式 C（含参分类）：function g "(x-3)/(x+1)" from:−8 to:8 segments:[[-8,-1.15],[-0.85,8]] ymin:−9 ymax:9；零点 3、极点 −1（a>b）⇒ 解集 (−∞,−1)∪(3,+∞)；verify evaluate "(x-3)/(x+1)"@−2=5、@0=−3、@4=0.2、@3=0；通式 a>b 时 (−∞,b)∪(a,+∞)、a<b 时 (−∞,a)∪(b,+∞)、a=b 时除 x=a 外恒为 1。
- 判定要点：与例34/37/106/119/123 方向不同；极点永远排除、分子零点按是否含等号取实心；evaluate 写带 x 的单变量表达式配 x 数值，别塞中文/第二变量/id。

## TODO 交接更新（2026-12-23 第一百零一轮）
1. [本轮已完成] 例124 分式不等式 (x−1)/(x+2) ≥ 0 穿根法解集与两条渐近线 few-shot + docs 用例 261/262（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "分式不等式/穿根法/数轴标根/有理不等式"经 grep 在 2D 正文 0 次独立例题（仅 TODO 注释出现；例34 反比例分段裁剪、例37 固定不等式区域、例106 反比例待定系数、例119 绝对值不等式、例123 含参二次函数均不同）；承接第一百轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"导数应用·切线斜率与函数单调性证明"、"含参一次不等式 ax>b 按 a 正负零三分支"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~124 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例124 function f 在 segments [[-8,-2.15],[-1.85,8]] + ymin/ymax 裁剪下的渐近线视觉、两条虚线与数轴解集高亮在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百零一轮追加）
- 例124（用例 261/262）：协议无 rationalInequality/signChart/asymptote op、verify 无 kind:sign/asymptote/limit；靠 function + line + segment + verify evaluate/distance/online/perpendicular/collinear 表达，别编 op/kind。
- x=−2 极点须用 function segments 白名单（或 exclude 黑名单）断开、端点写数字，禁止一条曲线硬连过渐近线；水平渐近线为最高次系数比 y=1（不是 x 轴），垂直渐近线 x=−2 的 line 需先建两个已定义点再连线。
- 分子零点 x=1 与分母零点 x=−2 都是奇次变号点，但分母零点必排除、分子零点按 ≥/> 决定是否取；evaluate 只吃单变量 x 表达式，配 x 数值，别塞中文/第二变量/id；online 第二项只认 line/segment/ray 或 xaxis/yaxis。
- 数值全经 Python 核算：f(−3)=4、f(0)=−0.5、f(2)=0.25、f(1)=0、f(100)=99/102≈0.970588、f(−2.01)=301、f(−1.99)=−299；1−3/(x+2) 与原式逐点一致；|ZC|=√10≈3.1623、|AC|=7、|CH|=8、AC⊥CH 残差 0；变式 C h(−2)=5、h(0)=−3、h(4)=0.2、h(3)=0。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 263（第一百零二轮 · 例125 · 含参一次不等式 ax>2 按 a 正负零三分支）
- 自然语言：用滑动条 a 讨论含参一次不等式 ax>2 的解集，按 a>0、a=0、a<0 三种情况画图并验证（初始 a=2）。
- 期望行为：
  - 先读状态→规划：符号分类先行，绝不在 a 未定号时直接除以 a——a>0 时 x>2/a（不等号不翻转）、a=0 时退化为 0>2 恒假无解、a<0 时除以负数不等号必须翻转 x<2/a；初始 a=2 ⇒ 临界点 x=2/a=1、解集 (1,+∞)，y 截距 P(0,−2) 与 a 无关恒定。
  - 命令序列：`slider a min:-3 max:3 value:2 step:0.5` → `point P(0,-2)` → `function f "a*x-2" from:-6 to:6` → `point X0(1,0)` → `point L0(-7,0)` → `point R1(7,0)` → `segment sol from:X0 to:R1` → verify evaluate×9（"2*x-2"@0=−2/@1=0/@3=4/@−1=−4、"0*x-2"@0=−2/@5=−2、"(-2)*x-2"@−3=4/@−1=0/@1=−4）→ verify distance×2（|PX0|=√5≈2.2361、|X0R1|=6）→ verify online×3（P 在 yaxis、X0 在 xaxis、X0 在 sol 起点）→ verify collinear×1（["L0","X0","R1"] 残差 0）→ inspect 七图元。
  - 注意 slider 先建后引用；evaluate 不认滑动条名"a"，须把 a 代成数值写单变量常量表达式；坐标写数值不写表达式（X0 x:1 y:0 而非 "2/a"）；">" 严格不等号临界点空心；X0/sol 是初始 a=2 的静态解集，拖动 a 后须按 x=2/a 重算。
- 判定要点：协议无 linearInequality/参数分类 op、verify 无 kind:sign/branch，靠 slider + function + point + segment + verify evaluate/distance/online/collinear 表达，不编 op/kind；a<0 必翻转不等号、a=0 别除零。

## 用例 264（第一百零二轮 · 例125 变式 · a=−2 负分支 / a=0 退化无解 / 快照上改）
- 自然语言变式：①a=−2 时解集与不等号翻转；②a=0 时退化无解（及 ax>−2 恒成立对照）；③已有 a/f/X0/sol 快照上拖动 a 后只补偏差项。
- 期望行为：
  - 变式 A（a=−2）：slider a value:−2 + function "a*x-2"，临界点 Xn(−1,0)，解集 (−∞,−1) 高亮 segment from:L0 to:Xn；verify evaluate "(-2)*x-2"@−3=4 expectRange:[3.9,4.1]、@−1=0、@1=−4、@0=−2；不等号翻转写 x<−1 而非 x>−1。
  - 变式 B（a=0 退化）：slider a value:0 + function "a*x-2" 水平线 y=−2，不画解集段、不硬造 x 轴交点；verify evaluate "0*x-2"@0=−2 expectRange:[−2.1,−1.9]、@5=−2；若改为 ax>−2，则 0>−2 恒成立解集为 ℝ，在 message 说明不画空集段。
  - 变式 C（快照上改）：先 inspect 回读 a 当前值与 f 的 expr/from/to；按 x=2/a（a≠0）重算临界点并只补偏差 point/segment 或换 id 新建，a=0 时 remove 旧 X0/sol，不 clear 整板。
- 判定要点：与例101/102/119/123/124 方向不同；a<0 变向与 a=0 退化是本例核心易错；evaluate 代数值写常量表达式，online 第二项只认 xaxis/yaxis/line/segment/ray。

## TODO 交接更新（2026-12-23 第一百零二轮）
1. [本轮已完成] 例125 含参一次不等式 ax>2 按 a 正负零三分支 few-shot + docs 用例 263/264（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "ax>b/含参一次/一次不等式"经 grep 在 2D 正文 0 次独立例题（仅 TODO 注释出现；例101 一次函数面积、例102 待定系数、例119 绝对值不等式、例123 含参二次判别式、例124 分式不等式均不同）；承接第一百零一轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"导数应用·切线斜率与函数单调性证明"、"含参绝对值不等式 |x|>a 按 a 正负零分类"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~125 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例125 滑动条 a 在 −3→3 拖动时 function "a*x-2" 联动、a=0 水平线 y=−2 与静态 X0/sol 脱钩的视觉在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百零二轮追加）
- 例125（用例 263/264）：协议无 linearInequality/参数分类 op、verify 无 kind:sign/branch；靠 slider + function + point + segment + verify evaluate/distance/online/collinear 表达，别编 op/kind。
- a<0 除以 a 必翻转不等号（x<2/a 而非 x>2/a）、a=0 绝不能除以 a 而须单独判 0>b 恒假无解（若 b<0 则恒成立解集 ℝ）、a>0 不翻转；function "a*x-2" 引用滑动条联动，但 evaluate 不认滑动条名，须代数值写 "2*x-2"/"0*x-2"/"(-2)*x-2"。
- ">" 严格不等号临界点空心，X0/sol 仅初始 a=2 成立、拖动后按 x=2/a 重算；坐标写数值不写表达式，先创建后引用；online 第二项只认 xaxis/yaxis/line/segment/ray，别填 function。
- 数值全经 Python 核算 + executor 同款 evalExprAt 复核 10 项 evaluate 与 2 项 distance 全对：a=2 时 f(0)=−2/f(1)=0/f(3)=4/f(−1)=−4，a=0 时 f≡−2，a=−2 时 f(−3)=4/f(−1)=0/f(1)=−4；|PX0|=√5≈2.2361、|X0R1|=6、P 在 y 轴、X0 在 x 轴与 sol 起点、L0/X0/R1 共线。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 265（第一百零三轮 · 例126 · 含参绝对值不等式 |x|>a 按 a 正负零分类）
- 自然语言：用滑动条 a 讨论含参绝对值不等式 |x|>a 的解集，画出 y=|x| 与水平阈值线 y=a，按 a>0、a=0、a<0 三种情况画图并验证（初始 a=2）。
- 期望行为：
  - 先读状态→规划：按水平阈值线 y=a 与 V 形 y=|x|（恒 ≥0）的交点存在性分类，绝不在 a 未定号时照搬 x>±a——a>0 交于 A(−a,a)/B(a,a)、解集 (−∞,−a)∪(a,+∞)；a=0 两交点合并为顶点 V(0,0)、解集为全体实数去掉 0；a<0 阈值线在 x 轴下方无交点、恒成立解集 ℝ；初始 a=2 ⇒ A(−2,2)/B(2,2)、M(0,2)、数轴临界点 XA(−2,0)/XB(2,0)。
  - 命令序列：`slider a min:-3 max:3 value:2 step:0.5` → `function vL "-x" from:-6 to:0` → `function vR "x" from:0 to:6` → `function h "a" from:-6 to:6 dash:2` → `point V(0,0)` → `point A(-2,2)` → `point B(2,2)` → `point M(0,2)` → `point XA(-2,0)` → `point XB(2,0)` → `point L0(-7,0)` → `point R0(7,0)` → `segment solL from:L0 to:XA` → `segment solR from:XB to:R0` → verify evaluate×8（"-(-3)"@−3=3、"3"@3=3、"-(-2)"@−2=2、"2"@2=2、"0"@0=0、"3-0"@3=3、"0-0"@0=0、"0-(-2)"@0=2）→ verify distance×6（|VA|=|VB|=2√2≈2.8284、|VM|=2、|AB|=4、|XAXB|=4、|L0XA|=5）→ verify online×5（V/XA/XB 在 xaxis、XA 在 solL、XB 在 solR）→ verify collinear×1（L0/XA/XB/R0）→ verify perpendicular×1（["A","B","V","M"] 残差 0）→ inspect 十四图元。
  - 注意 y=|x| 拆两条 function 各自 from/to（同例114，别写一条 "abs(x)"）；evaluate 只吃纯算术常量表达式、别塞 abs()/滑动条名"a"，在 label 里写明与阈值 a 的比较；">" 严格不等号临界点空心；坐标写数值不写表达式，先创建后引用；XA/XB/solL/solR 仅初始 a=2 成立，拖动 a 后按 ±a 重算。
- 判定要点：协议无 absInequality/参数分类 op、verify 无 kind:sign/branch，靠 slider + function + point + segment + verify evaluate/distance/online/collinear/perpendicular 表达，不编 op/kind；a<0 恒成立 ℝ、a=0 须排除 0，是本例核心易错。

## 用例 266（第一百零三轮 · 例126 变式 · a=0 挖去单点 / a=−2 恒成立 / 快照上改）
- 自然语言变式：①a=0 时 |x|>0 的解集；②a=−2 时 |x|>−2 的解集；③已有 a/h/A/B/XA/XB/solL/solR 快照上拖动 a 后只补偏差项。
- 期望行为：
  - 变式 A（a=0 挖去单点）：slider a value:0，阈值线 h 与 x 轴重合，A/B 合并为 V(0,0)，remove 旧 A/B/M/XA/XB/solL/solR，不画满整条数轴（message 说明解集为全体实数去掉 0）；verify evaluate "3-0"@3=3 expectRange:[2.9,3.1]、"0-0"@0=0 证 x=0 不满足严格 >0。
  - 变式 B（a=−2 恒成立）：slider a value:−2，阈值线 h 在 y=−2 与 y=|x|≥0 无交点，remove 旧交点与两段解集，改一条 segment full from:L0 to:R0 高亮整条数轴；verify evaluate "0-(-2)"@0=2、"-(-1)-(-2)"@−1=3、"3-(-2)"@3=5 全 >0；严禁写成 x>−2 或 x<2。
  - 变式 C（快照上改）：先 inspect 回读 a 当前值与 h 的 expr；a>0 按 ±a 重算 A/B/M/XA/XB 并只补偏差或换 id 新建，a=0 合并交点为 V 并去掉实心临界点，a<0 移除交点与分段改整轴段，不 clear 整板。
- 判定要点：与例114（绝对值函数偶对称）、例119（固定距离和不等式）、例125（含参一次 ax>2 三分支）方向不同；online 第二项只认 xaxis/yaxis/line/segment/ray，别填 function；evaluate 只写纯算术常量表达式。

## TODO 交接更新（2026-12-24 第一百零三轮）
1. [本轮已完成] 例126 含参绝对值不等式 |x|>a 按 a 正负零分类 few-shot + docs 用例 265/266（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "含参绝对值/|x|>a"经 grep 在 2D 正文 0 次独立例题（仅 TODO 注释出现；例114 绝对值函数偶对称、例119 固定距离和不等式、例125 含参一次 ax>2 均不同）；承接第一百零二轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"导数应用·切线斜率与函数单调性证明"、"三角函数图象与性质（sin/cos 周期/振幅/相位）"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~126 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例126 滑动条 a 在 −3→3 拖动时 function h "a" 联动、a=0 两交点合并、a<0 阈值线落 x 轴下方无交点的视觉在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百零三轮追加）
- 例126（用例 265/266）：协议无 absInequality/参数分类 op、verify 无 kind:sign/branch；靠 slider + function + point + segment + verify evaluate/distance/online/collinear/perpendicular 表达，别编 op/kind。
- y=|x| 须拆 vL "-x" from:−6 to:0 与 vR "x" from:0 to:6 两支（同例114），阈值线 h "a" 引用滑动条联动；evaluate 只写 "-(-3)"/"3-0"/"0-(-2)" 等纯算术常量表达式，别塞 abs()/滑动条名"a"。
- a<0 时 |x|>a 恒成立解集 ℝ、a=0 时解集为 ℝ 去掉 0，严禁照搬 x>±a；">" 严格不等号故临界点空心，XA/XB/solL/solR 仅初始 a=2 成立、拖动后按 ±a 重算；坐标写数值不写表达式，先创建后引用；online 第二项只认 xaxis/yaxis/line/segment/ray，别填 function。
- 数值全经 Python 核算 + executor 同款 evalExprAt 复核 9 项 evaluate 与 9 项 distance 全对：evaluate 9 项全对、|VA|=|VB|=2√2≈2.8284、|VM|=|AM|=|BM|=2、|AB|=|XAXB|=4、|L0XA|=|XBR0|=5、AB⊥VM 点积 0、L0/XA/XB/R0 共线。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 267（第一百零四轮 · 例127 · 导数应用：曲线在一点的切线/法线斜率与函数单调性证明）
- 自然语言：已知 f(x)=x²−4x+3，用导数讨论它的单调性并求单调区间，再求曲线在点 P(3,0) 处的切线方程和法线方程，画出曲线、切线、法线、对称轴并验证。
- 期望行为：
  - 先读状态→规划：符号求导 f′(x)=2x−4 → f′<0 ⇔ x<2 单调递减（f(0)=3>f(1)=0>f(2)=−1）、f′>0 ⇔ x>2 单调递增（f(2)=−1<f(3)=0<f(4)=3），驻点/顶点 T(2,−1)、对称轴 x=2；切点 P(3,0) 处 k=f′(3)=2 ⇒ 切线 y=2x−6（y 截距 m=y₀−k·x₀=−6 ⇒ E(0,−6)、过 Q(4,2)）；法线斜率 −1/k=−0.5 ⇒ y=−0.5x+1.5（过 N(5,−1)）；f(x)−(2x−6)=(x−3)²≥0 证切线只在 P 一点相切。
  - 命令序列：`function f "x^2-4*x+3" from:-3 to:7` → `point A(0,3)` → `point B(1,0)` → `point T(2,-1)` → `point P(3,0)` → `point C(4,3)` → `point Q(4,2)` → `point N(5,-1)` → `point E(0,-6)` → `point S(2,4)` → `midpoint M of:[A,C]` → `line sym through:[T,S] dash:2` → `line tan through:[P,Q]` → `line nor through:[P,N] dash:1` → `angle ang points:[Q,P,N]` → verify evaluate×17（f 值 5 项 3/0/−1/0/3；f′ 值 5 项 "2*x-4"@0/1/2/3/4 = −4/−2/0/2/4；"0-2*3"@3=−6；"2*x-6"@4=2；"x^2-4*x+3-(2*x-6)"@3=0/@2=1/@4=1；"-0.5*x+1.5"@3=0/@5=−1）→ verify distance×8（|PQ|=|PN|=√5≈2.2361、|PT|=√2≈1.4142、|PE|=√45≈6.7082、|TS|=5、|TN|=3、|AM|=|MC|=2）→ verify angle ["Q","P","N"]=90° → verify perpendicular×2（PQ⊥PN、TS⊥TN）→ verify online×8（P/Q/E 落 tan、P/N 落 nor、T/S/M 落 sym）→ verify collinear ["P","Q","E"] → inspect 十四图元。
  - 注意 切线/法线用 line through 已建两点（别用 function 画，function 不能进 online/collinear）；online 第二项只认 line/segment/ray/xaxis/yaxis，点落曲线用 evaluate 核 y=f(x)；坐标写数值不写表达式，先创建后引用；angle 顶点放中间（["Q","P","N"] 中 P 为直角顶点）。
- 判定要点：协议无 derivative/slope/tangent/monotonic op、verify 无 kind:derivative/slope/tangent/monotonic，靠 function + point + line + midpoint + angle + verify evaluate/distance/angle/perpendicular/online/collinear 表达，不编 op/kind；f′(x)=2x−4 的符号、切线截距符号、法线斜率负倒数是核心易错。

## 用例 268（第一百零四轮 · 例127 变式 · 换切点 x=1 / 顶点处水平切线 / 快照上改）
- 自然语言变式：①以 B(1,0) 为切点求切线/法线（f′(1)=−2）；②切点换成顶点 T(2,−1)（f′(2)=0 水平切线 y=−1、法线即对称轴 x=2）；③已有 f/tan/nor/sym 快照上改切点只补偏差项。
- 期望行为：
  - 变式 A（换切点 x=1）：以 B(1,0) 为切点（f(1)=0），f′(1)=−2 ⇒ 切线 y=−2(x−1)=−2x+2（过 (0,2)、(3,−4)），法线斜率 1/2 ⇒ y=0.5x−0.5（过 (3,1)）；verify evaluate "2*1-4"@1=−2、"-2*0+2"@0=2、"0.5*3-0.5"@3=1；别拿 f(1)=0 当斜率。
  - 变式 B（顶点处水平切线）：切点换为 T(2,−1)，f′(2)=0 ⇒ 切线 y=−1 水平（过 T 与 N(5,−1)），法线 x=2 即对称轴 sym（过 T 与 S(2,4)）；verify evaluate "2*2-4"@2=0、"x^2-4*x+4"@2=0、"x^2-4*x+4"@4=4（f(x)−(−1)=(x−2)²≥0 证顶点处相切）；perpendicular ["T","N","T","S"] 残差 0。
  - 变式 C（快照上改）：先 inspect 回读 f 的 expr 与 tan/nor 的 through；改切点横坐标 x₀ 时按 k=2x₀−4、m=f(x₀)−k·x₀ 重算并 move/换 id 新建 P/Q/N/E，只补偏差的 line/verify，不 clear 整板；若换函数（如 f=x²−6x+5）须重算对称轴 x=3、顶点 (3,−4) 与 f′ 全部数值。
- 判定要点：与例122（导函数与原函数图象对照、画两条曲线比较极值）方向不同；切线/法线必须用 line（可被 online/collinear 引用），点落曲线用 evaluate 核 y=f(x)。

## TODO 交接更新（2026-12-24 第一百零四轮）
1. [本轮已完成] 例127 导数应用·曲线在一点的切线/法线斜率与函数单调性证明 few-shot + docs 用例 267/268（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "导数应用/单调性证明/导数"经 grep 在 2D 正文 0 次独立例题（例122 是导函数与原函数图象对照、例104/109/110 是圆切线代数法、例95 是斜率公式），承接第一百零三轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"三角函数图象与性质（sin/cos 周期/振幅/相位）"、"分离参数求零点个数/参数范围"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~127 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例127 切线与法线在 P 处直角、对称轴虚线、顶点 T 为最小值、f(x)−切线=(x−3)² 的视觉在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百零四轮追加）
- 例127（用例 267/268）：协议无 derivative/slope/tangent/monotonic op、verify 无 kind:derivative/slope/tangent/monotonic；靠 function + point + line + midpoint + angle + verify evaluate/distance/angle/perpendicular/online/collinear 表达，别编 op/kind。
- 符号求导须先在草稿里写对 f′(x)=2x−4，导数值用纯算术常量 "2*0-4"/"2*3-4" 配 x 数值核符号；f′(3)=2 是切线斜率、−1/k=−0.5 是法线斜率，切线截距 m=y₀−k·x₀=0−2×3=−6（别漏负号）。
- 切线 y=2x−6 / 法线 y=−0.5x+1.5 用 line through 已建两点（P,Q）/(P,N)，别用 function 画切线——function 不能被 online/collinear 引用；online 第二项只认 line/segment/ray/xaxis/yaxis，点落曲线用 evaluate 核 y=f(x)。
- 坐标写数值不写表达式（P(3,0)、Q(4,2)、N(5,−1)、E(0,−6)、S(2,4)），先创建后引用；切点 P(3,0) ≠ 顶点 T(2,−1)；angle 顶点放中间（["Q","P","N"] 顶点 P 直角）。
- 数值全经 Python 核算 + executor 同款 evalExprAt 复核 17 项 evaluate 与 8 项 distance 全对：|PQ|=|PN|=√5≈2.2361、|PT|=√2≈1.4142、|PE|=√45≈6.7082、|TS|=5、|TN|=3、|AM|=|MC|=2；∠QPN=90°、TS⊥TN、P/Q/E 共线残差 0。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 269（第一百零五轮 · 例128 · 分离参数法：方程实根个数与参数取值范围）
- 自然语言：已知关于 x 的方程 x³−3x²+1=a，讨论实根个数随 a 的变化，求恰有 3 个不同实根时 a 的取值范围；画出 g(x)=x³−3x²+1、水平线 y=a 与两条分界线，并验证。
- 期望行为：
  - 先读状态→规划：分离参数 a=g(x)=x³−3x²+1，方程实根个数 ⇔ 曲线 g 与水平线 y=a 交点个数；符号求导 g′(x)=3x²−6x=3x(x−2)（g′(−1/0/1/2/3)=9/0/−3/0/9）⇒ 极大 M(0,1)、极小 N(2,−3)；三分类 a>1 或 a<−3 恰 1 根、a=1 或 a=−3 恰 2 个不同根（含二重根）、−3<a<1 恰 3 个不同根，所求为开区间 (−3,1)。主取 a=−1：g(x)+1=(x−1)(x²−2x−2)，x=1 精确根 P(1,−1)，另两根 1±√3≈−0.7321/2.7321 不硬写坐标；分界零点 Q(3,1)（a=1）、R(−1,−3)（a=−3）；P=midpoint(M,N)=midpoint(Q,R) 为对称中心。
  - 命令序列：`slider a min:-4 max:2 value:-1 step:0.1` → `function g "x^3-3*x^2+1" from:-1.5 to:3.5` → `function h "a"` → `function top "1"` → `function bot "-3"` → `point M(0,1)` → `point N(2,-3)` → `point P(1,-1)` → `point Q(3,1)` → `point R(-1,-3)` → `midpoint C1 of:[M,N]` → `midpoint C2 of:[Q,R]` → `line l1 through:[M,N]` → `line l2 through:[Q,R]` → verify evaluate×22（g′ 5 项 9/0/−3/0/9；g 值 5 项 1/−3/−1/1/−3；"x^3-3*x^2+2"@−1/0/1/2/3=−2/2/0/−2/2；"x^3-3*x^2"@0/3=0/0；"x^3-3*x^2+4"@2/−1=0/0；"1-(-3)"=4、"-1-1"=−2、"-1-(-3)"=2）→ verify distance×10（|MN|=|QR|=√20≈4.4721、|MP|=|NP|=√5≈2.2361、|MQ|=|NR|=3、|PQ|=|PR|=√8≈2.8284、|QR|=√32≈5.6569、|C1P|=|C2P|=0）→ verify online×6（M/N/P 落 l1、Q/R/P 落 l2）→ verify collinear×2（M/P/N、Q/P/R）→ inspect 十四图元。
  - 注意 分离参数只移 a 到一侧，evaluate 的 expr 只写纯算术常量式（"x^3-3*x^2+2"/"x^3-3*x^2"/"x^3-3*x^2+4" 分别对应 a=−1/1/−3），不塞滑动条名 a；online 第二项只认 line/segment/ray/xaxis/yaxis，点落曲线用 evaluate；坐标写数值不写表达式，先创建后引用。
- 判定要点：协议无 separateParameter/parameterRange op、verify 无 kind:count/range，靠 slider + function + point + midpoint + line + verify evaluate/distance/online/collinear 表达，不编 op/kind；g′ 符号、M/N 极值正负、a 的开闭区间（含二重根边界单独计）是核心易错。

## 用例 270（第一百零五轮 · 例128 变式 · 数值求近似根 / 边界 a=1,−3 / 快照上改）
- 自然语言变式：①对 a=−1 用数值求根取三个近似根；②把 a 移到边界 1 或 −3 看交点个数切换；③已有 a/g/h/top/bot/M/N/P/Q/R 快照上换方程重算。
- 期望行为：
  - 变式 A（数值求 3 个近似根）：两阶段回读 {"op":"inspect","kind":"zeros","expr":"x^3-3*x^2+2","from":-2,"to":4} 得 ≈−0.7321 / 1 / 2.7321，收到【查询读数】后用数字坐标补画交点；别把 1±√3 写成表达式塞进 point.x。
  - 变式 B（边界 a=1 / a=−3）：slider a 的 value 改 1 或 −3 与 top/bot 重合，此时仅 2 个不同交点（含二重根 M 或 N）；verify evaluate "x^3-3*x^2"@0=0/@3=0 或 "x^3-3*x^2+4"@2=0/@−1=0，别把边界算进 3 根开区间。
  - 变式 C（快照上改）：先 inspect 回读 a 当前值与 g 的 expr；换方程时重算 g′ 零点、两极值、分离后 h 表达式与 Q/R 分界零点，move 改滑动条或用新 id 只补偏差的 point/verify，不 clear 整板。
- 判定要点：与例123（固定顶点式 + 判别式 Δ=−4a）、例122（导函数与原函数对照）、例117（三次函数中心对称）方向不同；本例以「分离参数 + 水平线交点个数」确定参数范围，不硬解三次根。

## TODO 交接更新（2026-12-24 第一百零五轮）
1. [本轮已完成] 例128 分离参数法求方程实根个数与参数取值范围 few-shot + docs 用例 269/270（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "分离参数"与"参数范围"经 grep 在 2D 正文 0 次、"零点个数"仅 1 次（例123 判别式），承接第一百零四轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"三角函数图象与性质（sin/cos 周期/振幅/相位）"、"函数图象的对称性/抽象函数性质"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~128 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例128 滑动条 a 在 −4→2 拖动时 h "a" 与 g 交点个数随 a 跨过 −3/1 切换的视觉在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百零五轮追加）
- 例128（用例 269/270）：协议无 separateParameter/parameterRange op、verify 无 kind:count/range；靠 slider + function + point + midpoint + line + verify evaluate/distance/online/collinear 表达，别编 op/kind。
- 分离参数只把 a 移到等号一侧成 a=g(x)，evaluate 的 expr 只写纯算术常量式（"x^3-3*x^2+2"/"x^3-3*x^2"/"x^3-3*x^2+4" 分别核 a=−1/1/−3），别塞滑动条名 a；a=−1 时另两根 1±√3 无理，别硬写坐标，用 evaluate 变号或 inspect kind:zeros 数值求根。
- 极值符号别反：g′(x)=3x(x−2)，M(0,1) 极大、N(2,−3) 极小；"恰 3 个不同实根"为开区间 (−3,1)，a=1/a=−3 恰 2 个不同根（含二重根）；坐标写数值，先创建后引用；online 第二项只认 line/segment/ray/xaxis/yaxis。
- 数值全经 Python 核算 + executor 同款 evalExprAt 复核 22 项 evaluate 与 10 项 distance 全对：|MN|=|QR|=√20≈4.4721、|MP|=|NP|=√5≈2.2361、|MQ|=|NR|=3、|PQ|=|PR|=√8≈2.8284、|QR|=√32≈5.6569、|C1P|=|C2P|=0，M/P/N 与 Q/P/R 共线残差 0。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 271（第一百零六轮 · 例129 · 三角函数的奇偶性与周期性统一判定）
- 自然语言：在同一坐标系画 y=sin x 和 y=cos x，验证 sin x 是奇函数、cos x 是偶函数，并验证它们的最小正周期都是 2π。
- 期望行为：
  - 先读状态→规划：π/2π 数值化 π≈3.141593、T=2π≈6.283185，不写 "pi"/"π"；奇偶性取两处坐标交叉核（x=±1 ⇒ sin(±1)=±0.8415、cos(±1)=0.5403；x=±2 ⇒ sin(±2)=±0.9093、cos(±2)=−0.4161），sin 奇（关于原点中心对称）、cos 偶（关于 y 轴对称）；奇函数对称点对 P(1,0.8415)/P2(−1,−0.8415) 中点 MO=(0,0)=O，偶函数对称点对 Q(1,0.5403)/Q2(−1,0.5403) 中点 MQ=(0,0.5403) 在 y 轴上；周期性各水平右移一个周期 T 取 R(7.283185,0.8415)、S(7.283185,0.5403) 同高点。
  - 命令序列：`function f "sin(x)" from:-8 to:8` → `function g "cos(x)" from:-8 to:8 dash:1` → `point O(0,0)` → `point P(1,0.8415)` → `point P2(-1,-0.8415)` → `point Q(1,0.5403)` → `point Q2(-1,0.5403)` → `midpoint MO of:[P,P2]` → `midpoint MQ of:[Q,Q2]` → `point R(7.283185,0.8415)` → `point S(7.283185,0.5403)` → verify evaluate×15（"sin(x)"@1/−1/2/−2=0.8415/−0.8415/0.9093/−0.9093；"cos(x)"@1/−1/2/−2=0.5403/0.5403/−0.4161/−0.4161；"sin(x)"@7.283185=0.8415、"sin(x-6.283185)"@7.283185=0.8415、"sin(x+6.283185)"@1=0.8415、"cos(x)"@7.283185=0.5403、"cos(x+6.283185)"@1=0.5403；"7.283185-1"=6.2832、"0.8415-0.8415"=0）→ verify distance×10（|MO−O|=0、|P−MO|=|P2−MO|≈1.3070、|Q−MQ|=|Q2−MQ|=1、|P−P2|≈2.6139、|Q−Q2|=2、|P−R|=|Q−S|≈6.2832、|MQ−O|=0.5403）→ verify online×4（MO/MQ/O 落 xaxis/yaxis）→ verify collinear×2（P/MO/P2、Q/MQ/Q2）→ verify perpendicular×1（["Q","Q2","O","MQ"]）→ verify parallel×1（["P","R","Q","Q2"]）→ inspect 十一图元。
  - 注意 π/2π 数值化，sin/cos 用 JessieCode 小写 sin(x)/cos(x)，evaluate tol:0.01；奇偶性至少取 ±1、±2 两处交叉核；最小正周期 2π≈6.283185（不是 π、不是 2）；周期横坐标差与同高差用纯算术常量式核，不塞滑动条名；online 第二项只认 line/segment/ray/xaxis/yaxis，点落曲线用 evaluate 核 y=f(x)；坐标写数值不写表达式，先创建后引用。
- 判定要点：协议无 parity/periodicity/symmetryAxis op、verify 无 kind:parity/period/axis/center，靠 function + point + midpoint + verify evaluate/distance/online/collinear/perpendicular/parallel 表达，不编 op/kind；sin 奇 / cos 偶、T=2π 数值化与两处交叉核是核心易错。

## 用例 272（第一百零六轮 · 例129 变式 · 对称轴与对称中心 / 周期与奇偶联动 / 快照上改）
- 自然语言变式：①标出 sin x 的对称轴与对称中心并与 cos x 对照；②换 sin(2x)、sin(x)+1 看周期与奇偶如何变化；③已有 f/g/P/P2/Q/Q2/MO/MQ/R/S 快照上改周期/相位只补偏差项。
- 期望行为：
  - 变式 A（对称轴与对称中心）：sin x 对称轴 x=π/2≈1.570796（U(1.070796,0.8776)/U′(2.070796,0.8776) 关于 x=1.570796 对称，evaluate "sin(x)"@1.070796 与 @2.070796 均≈0.8776）、对称中心 (π,0)≈(3.141593,0)（V(2.641593,0.4794)/V′(3.641593,−0.4794)，两值互为相反数、midpoint=(3.141593,0)）；cos x 的对称轴 x=kπ、对称中心 (π/2+kπ,0) 与 sin x 互换，别抄反。
  - 变式 B（周期与奇偶联动）：sin(2x) 最小正周期 π≈3.141593、仍为奇函数（evaluate "sin(2*x+3.141593)"@1≈−0.9093=sin(2)）；sin(x)+1 周期仍 2π 但非奇非偶（evaluate "sin(x)+1"@1≈1.8415、@−1≈0.1585，既不相反也不相等）。
  - 变式 C（快照上改）：先 inspect 回读 f/g 的 expr；换频率/相位时重算最小正周期 T、对称点对与 R/S 坐标，只补偏差的 point/verify 或换 id 新建，不 clear 整板。
- 判定要点：与例46（正弦型五点法作图）、例113（幂函数奇偶）、例114（绝对值函数偶对称）、例28（对称演示）方向不同；本例把奇偶性与周期性统一为可机器判定的自检闭环。

## TODO 交接更新（2026-12-24 第一百零六轮）
1. [本轮已完成] 例129 三角函数的奇偶性与周期性统一判定 few-shot + docs 用例 271/272（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "周期性/最小正周期/f(x+T)"经 grep 在 2D 正文 0 次独立例题，"奇偶性"仅例113/114 零散出现、例46 仅五点法提及周期；承接第一百零五轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"函数图象的对称性/抽象函数性质"、"三角恒等变换辅助角公式 asin+bcos=R·sin(x+φ)"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~129 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例129 sin/cos 双曲线与对称点对 P/P2、Q/Q2 中点 MO/MQ 及周期平移点 R/S 的视觉在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百零六轮追加）
- 例129（用例 271/272）：协议无 parity/periodicity/symmetryAxis op、verify 无 kind:parity/period/axis/center；靠 function + point + midpoint + verify evaluate/distance/online/collinear/perpendicular/parallel 表达，别编 op/kind。
- π/2π 数值化 3.141593 / 6.283185，sin/cos 写 JessieCode 小写 sin(x)/cos(x)，evaluate tol:0.01；周期横坐标差与同高差用纯算术常量式 "7.283185-1"/"0.8415-0.8415" 核，别塞滑动条名。
- sin 奇（原点中心对称）、cos 偶（y 轴对称）别写反，至少 ±1/±2 两处交叉核；最小正周期 2π≈6.283185，别误写 π 或 2；坐标写数值不写表达式，先创建后引用；online 第二项只认 line/segment/ray/xaxis/yaxis。
- 数值全经 Python 核算 + 同款 evalExprAt 复核 15 项 evaluate 与 10 项 distance 全对：|MO−O|=0、|P−MO|=|P2−MO|≈1.3070、|Q−MQ|=|Q2−MQ|=1、|P−P2|≈2.6139、|Q−Q2|=2、|P−R|=|Q−S|≈6.2832、|MQ−O|=0.5403；MO/MQ/O 在线、两组三点共线、QQ2⊥y 轴、PR∥QQ2 残差 0。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 273（第一百零七轮 · 例130 · 三角恒等变换辅助角公式 a·sin x+b·cos x=R·sin(x+φ)）
- 自然语言：把 y=3sin x+4cos x 化成 R·sin(x+φ) 的形式，画出原式和化简后的式子，并验证振幅、相位和最值。
- 期望行为：
  - 先读状态→规划：a=3、b=4 ⇒ R=√(3²+4²)=5，cos φ=a/R=3/5=0.6、sin φ=b/R=4/5=0.8、φ=atan2(4,3)≈0.927295 弧度≈53.1301°；π/2、π 一律数值化 1.570796 / 3.141593；最大值点 V(0.643501,5)、最小值点 W(3.785094,−5)、零点 Z1(−0.927295,0)/Z2(2.214297,0)、垂足 V0(0.643501,0)/W0(3.785094,0)、MV=midpoint(V,W)=Z2；相位几何化为 3-4-5 直角三角形 O(0,0)/C(3,0)/D(3,4)。
  - 命令序列：`function f "3*sin(x)+4*cos(x)" from:-8 to:8` → `function g "5*sin(x+0.927295)" from:-8 to:8 dash:1` → `function hi "5" dash:2` → `function lo "-5" dash:2` → `point O/V/W/V0/W0/Z1/Z2/C/D` → `midpoint MV of:[V,W]` → `line sym through:[V0,V]` → `segment s3 O→C / s4 C→D / s5 O→D` → `angle phi points:[C,O,D]` → verify evaluate×21（f 与 g 在 0/±1/2 同值：4/4.6856/−0.3632/1.0633；恒等残差 "3*sin(x)+4*cos(x)-5*sin(x+0.927295)"@±1=0；"(3^2+4^2)^(1/2)"=5、"3/5"=0.6、"4/5"=0.8、"5*cos(0.927295)"=3、"5*sin(0.927295)"=4、"0.643501+0.927295"=1.5708、"2.214297+0.927295"=3.1416；最值 f(0.643501)=5、f(3.785094)=−5、零点 f(−0.927295)=f(2.214297)=0）→ verify distance×10（|VV0|=|WW0|=|OD|=5、|Z1Z2|≈3.1416、|MV−Z2|=0、|Z1V0|=|Z2V0|≈1.5708、|VW|≈10.4819、|OC|=3、|CD|=4）→ verify angle×1（["C","O","D"]≈53.1301°=φ）→ verify perpendicular×2（VV0⊥x 轴、OC⊥CD）→ verify online×5 → verify collinear×2 → verify parallel×1 → inspect 19 图元。
  - 注意 φ=atan2(b,a)=atan(4/3)≈0.927295 是弧度（不是 atan(3/4)=0.643501，也不是角度 53.13），辅助角式写 "5*sin(x+0.927295)"；R=√(a²+b²)=5 不是 a+b=7；最大值横坐标 π/2−φ≈0.643501、最小值 3π/2−φ≈3.785094、零点 −φ 与 π−φ 间距 π（半周期）；JessieCode 小写 sin/cos、乘法显式 *，evaluate tol:0.01/0.001；坐标写数值不写表达式，先创建后引用，online 第二项只认 line/segment/ray/xaxis/yaxis。
- 判定要点：协议无 auxAngle/harmonic op、verify 无 kind:amplitude/phase/identity，靠 function + point + segment + line + angle + midpoint + verify evaluate/distance/angle/perpendicular/online/collinear/parallel 表达，不编 op/kind；φ 的象限与弧度化、原式与辅助角式多处恒等残差=0 是核心易错。

## 用例 274（第一百零七轮 · 例130 变式 · 换系数与符号 / 化为 cos 形式 / 快照上改）
- 自然语言变式：①换 a=1、b=√3 与 a=3、b=−4 看 R、φ 与最值/零点如何变化；②把 3sin x+4cos x 化为 R·cos(x−ψ) 形式；③已有 f/g/hi/lo/O/V/W/... 快照上改系数只补偏差项。
- 期望行为：
  - 变式 A（换系数与符号）：a=1、b=√3≈1.732051 ⇒ R=2、φ=π/3≈1.047198，即 sin x+√3cos x=2sin(x+1.047198)，最大值 2 在 x=π/6≈0.523599、零点 −1.047198 与 2.094395；a=3、b=−4 ⇒ R=5、φ=atan2(−4,3)≈−0.927295（第四象限，φ 为负），辅助角式 "5*sin(x-0.927295)"，别照抄正相位。
  - 变式 B（化为 cos 形式）：3sin x+4cos x=5cos(x−0.643501)，cos 形式相位 ψ=atan(a/b)=0.643501 与 sin 形式 φ 互余（φ+ψ=π/2≈1.570796）；换形式时同步改写 evaluate 的 expr 与最值/零点横坐标，别混用两套相位。
  - 变式 C（快照上改）：先 inspect 回读 f、g 的 expr；换 a、b 时重算 R、φ、上下界、最值点、零点与 3-4-5 三角形 C(a,0)/D(a,b)，只补偏差的 point/function/verify 或用新 id 新建，不 clear 整板。
- 判定要点：与例46（正弦型五点法）、例129（奇偶性周期性）、例121（平移伸缩变换）方向不同；本例把辅助角恒等变形做成 R、φ、最值/零点与相位三角形四路可机器判定的自检闭环。

## TODO 交接更新（2026-12-25 第一百零七轮）
1. [本轮已完成] 例130 三角恒等变换辅助角公式 few-shot + docs 用例 273/274（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "辅助角/asin+bcos"经 grep 在 2D 正文 0 次独立例题，仅上一轮 TODO 注释点名；承接第一百零六轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"函数图象的对称性/抽象函数性质"、"向量数量积/投影与夹角"、"二项式定理/排列组合计数"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~130 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例130 f/g 虚线重合、上下界 ±5 与 3-4-5 相位辅助三角形的视觉在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百零七轮追加）
- 例130（用例 273/274）：协议无 auxAngle/harmonic op、verify 无 kind:amplitude/phase/identity；靠 function + point + segment + line + angle + midpoint + verify evaluate/distance/angle/perpendicular/online/collinear/parallel 表达，别编 op/kind。
- φ=atan2(b,a) 弧度数值化（3sin x+4cos x ⇒ φ≈0.927295），cos φ=a/R=0.6、sin φ=b/R=0.8，别把 φ 写成 atan(3/4)=0.643501 或角度 53.13；最值横坐标 π/2−φ≈0.643501、3π/2−φ≈3.785094，零点 −φ、π−φ；相邻零点间距 π≈3.141593（半周期）。
- evaluate 用 JessieCode 小写 sin/cos 与纯算术常量式 "(3^2+4^2)^(1/2)"/"3/5"/"4/5"，tol:0.01/0.001，别塞滑动条名；坐标写数值不写表达式，先创建后引用；online 第二项只认 line/segment/ray/xaxis/yaxis。
- 数值全经 Python 核算 + 同款 evalExprAt 复核 21 项 evaluate 与 10 项 distance 全对：f(0/1/−1/2)=4/4.6856/−0.3632/1.0633、f(0.643501)=5、f(3.785094)=−5、f(−0.927295)=f(2.214297)=0，|VV0|=|WW0|=|OD|=5、|Z1Z2|≈3.1416、|MV−Z2|=0、|Z1V0|=|Z2V0|≈1.5708、|VW|≈10.4819、∠COD≈53.1301°。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 275（第一百零八轮 · 例131 · 平面向量数量积、投影与夹角）
- 自然语言：已知 O(0,0)、A(4,1)、B(1,3)，求向量 OA 与 OB 的数量积、夹角，以及 OA 在 OB 上的投影。
- 期望行为：
  - 先读状态→规划：a=OA=(4,1)、b=OB=(1,3) ⇒ a·b=4×1+1×3=7、a·a=17、|a|=√17≈4.123106、|b|=√10≈3.162278；cos∠AOB=(a·b)/(|a||b|)=7/√170≈0.536875 ⇒ ∠AOB≈57.5288°；投影系数 t=(a·b)/|b|²=7/10=0.7、投影点 P=t·b=(0.7,2.1)、标量投影 |OP|=7/√10≈2.213594、垂直分量 AP=(3.3,−1.1)、|AP|=√12.1≈3.478505，且 AP·OP=0、|OP|²+|AP|²=|OA|²=17；正交对照 C(−1,4) 使 a·c=0、反平行对照 E(−4,−1)=−a 使 a·e=−17。
  - 命令序列：`point O(0,0)/A(4,1)/B(1,3)/P(0.7,2.1)/C(-1,4)/E(-4,-1)` → `segment oa O→A / ob O→B / oc O→C dash:1 / oe O→E dash:1 / op O→P / ap A→P dash:1` → `line lOB through:[O,B]` → `angle angAOB points:[A,O,B] / angAOC points:[A,O,C]` → verify evaluate×14（"4*1+1*3"=7、"4*4+1*1"=17、"(4^2+1^2)^(1/2)"≈4.1231、"(1^2+3^2)^(1/2)"≈3.1623、"7/((4^2+1^2)^(1/2)*(1^2+3^2)^(1/2))"≈0.5369、"7^2/((4^2+1^2)*(1^2+3^2))"≈0.2882、"7/10"=0.7、"3*(7/10)"=2.1、"7/(1^2+3^2)^(1/2)"≈2.2136、"(4-0.7)^2+(1-2.1)^2"=12.1、"(4-0.7)*0.7+(1-2.1)*2.1"=0、勾股残差 "7^2/(1^2+3^2)+(4-0.7)^2+(1-2.1)^2-(4^2+1^2)"=0、"4*(-1)+1*4"=0、"4*(-4)+1*(-1)"=−17）→ verify distance×6（|OP|≈2.2136、|AP|≈3.4785、|OA|=|OC|≈4.1231、|OB|≈3.1623、|AE|≈8.2462）→ verify angle×2（∠AOB≈57.5288°、∠AOC=90°）→ verify perpendicular×2（AP⊥OB、OA⊥OC）→ verify parallel×1（OA∥OE）→ verify online×3（P/B 在 lOB、O 在 xaxis）→ verify collinear×2（O/P/B、O/A/E）→ inspect 15 图元。
  - 注意投影系数 t=(a·b)/|b|² 分母是 |b|²=10（不是 |a|²=17、不是 |b|=√10），P=t·b=(0.7,2.1)，别把标量投影 7/√10≈2.2136 当成 P 的坐标；a·b>0 锐角、=0 直角、<0 钝角（非零向量），evaluate 只写纯算术常量式，不写 "pi"/"π"、不塞向量名；坐标数值化、先创建后引用；perpendicular/parallel 的 of 是四端点 [A,B,C,D]，online 第二项只认 line/segment/ray/xaxis/yaxis。
- 判定要点：协议无 vector/dot/product/projection op、verify 无 kind:dot/projection/cos，靠 point + segment + line + angle + verify evaluate/distance/angle/perpendicular/parallel/online/collinear 表达，不编 op/kind；"数量积→投影点 t·b→夹角 cos→正交判据"四路可机器判定的自检闭环是核心。

## 用例 276（第一百零八轮 · 例131 变式 · 钝角负投影 / 正交临界 / 快照上改）
- 自然语言变式：①把 B 换成 (−1,1) 看数量积为负、投影点落反向延长线；②把 B 换成 (2,−8) 看正交临界；③已有 O/A/B/P/... 快照上改 B 只补偏差项。
- 期望行为：
  - 变式 A（钝角与负投影）：B(−1,1) ⇒ a·b=4×(−1)+1×1=−3<0（钝角），|b|²=2，t=−3/2=−1.5，投影点 P=(1.5,−1.5) 落在 OB 反向延长线上（有向标量投影 −3/√2≈−2.1213），cosθ=−3/√34≈−0.5145、θ≈120.9638°；evaluate "4*(-1)+1*1" 应为 −3，别照抄正系数 t=0.7。
  - 变式 B（正交临界与零向量）：B(2,−8) ⇒ a·b=8−8=0 ⇒ ∠AOB=90°、t=0、P=O（投影退化到起点）；数量积符号判角只对非零向量成立，零向量夹角无定义且 |b|²=0 不能作分母，先 inspect 核坐标再算。
  - 变式 C（快照上改）：先 inspect 回读 A、B 坐标；改 B 时重算 a·b、|b|²、t、P=(t·b_x,t·b_y) 与 cosθ，用 move 就地改 P、只补偏差的 verify，不 clear 整板。
- 判定要点：与例67（定比分点向量）、例95（斜率公式与点积叉积辅助判平行垂直）方向不同；本例把数量积的符号、投影点位置与正交判据做成可机器判定闭环。

## TODO 交接更新（2026-12-25 第一百零八轮）
1. [本轮已完成] 例131 平面向量数量积、投影与夹角 few-shot + docs 用例 275/276（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "向量数量积/数量积"经 grep 在 2D 正文 0 次独立例题，仅上一轮 TODO 注释点名；承接第一百零七轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"二项式定理/排列组合计数"、"函数图象的对称性/抽象函数性质"、"空间向量与立体几何综合（法向量/二面角）"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~131 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例131 中投影线段 OP、垂足虚线 AP 与 ∠AOB/∠AOC 角标的视觉在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百零八轮追加）
- 例131（用例 275/276）：协议无 vector/dot/product/projection op、verify 无 kind:dot/projection/cos；靠 point + segment + line + angle + verify evaluate/distance/angle/perpendicular/parallel/online/collinear 表达，别编 op/kind。
- 投影系数 t=(a·b)/|b|²（分母 |b|²，本例 10）、投影点 P=t·b=(0.7,2.1)、标量投影 |OP|=(a·b)/|b|≈2.2136（不是 P 的坐标）；a·b>0 锐角、=0 直角、<0 钝角仅对非零向量成立。
- evaluate 全用纯算术常量式（如 "(4^2+1^2)^(1/2)"、"7/((4^2+1^2)^(1/2)*(1^2+3^2)^(1/2))"），tol:0.001，别写 "pi"/"π" 或塞向量名；坐标写数值不写表达式，先创建后引用；perpendicular/parallel 的 of 为四端点 [A,B,C,D]，online 第二项只认 line/segment/ray/xaxis/yaxis。
- 数值全经 Python 核算 + 同款 evalExprAt 复核 14 项 evaluate、6 项 distance 与 10 项角度/关系断言全对：a·b=7、|a|≈4.1231、|b|≈3.1623、cos≈0.536875、t=0.7、|OP|≈2.213594、|AP|≈3.478505、∠AOB≈57.5288°、∠AOC=90°、AP·OP=0、a·c=0、a·e=−17。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 277（第一百零九轮 · 例132 · 抽象函数性质：由函数方程推对称轴/中心/周期并复原全域）
- 自然语言：已知定义在 ℝ 上的函数 f(x) 满足 f(2−x)=f(x) 与 f(x+2)=−f(x)，且当 0≤x≤1 时 f(x)=sin(πx/2)。画出 [−2,6] 上的图象，并指出它的对称轴、对称中心与最小正周期。
- 期望行为：
  - 先读状态→符号推导→规划：条件① ⇒ 轴 x=1；条件② ⇒ f(x+4)=f(x)，因 f(0.5)≈0.7071、f(2.5)≈−0.7071 故 2 不是周期、最小正周期 T=4；①+② ⇒ f(−x)=−f(x)（原点中心对称）、f(4−x)=−f(x)（(2,0) 中心对称），一般轴 x=1+2k、中心 (2k,0)；由 [0,1] 上 f(x)=sin(πx/2) 与两条件唯一延拓全域，代表式 f(x)=sin(πx/2)，π 数值化 3.141593 ⇒ "sin(3.141593*x/2)"。
  - 命令序列：`function f "sin(3.141593*x/2)" [-2,6] / g 同式 [0,1] 加粗` → `point O(0,0)/C2(2,0)/C4(4,0)/P(1,1)/P3(3,-1)/P5(5,1)/Q(0.5,0.7071)/Q2(1.5,0.7071)/A1(1,-2)/A2(1,2)/B1(3,-2)/B2(3,2)` → `midpoint M1 of:[Q,Q2] / M2 of:[P,P3]` → `line ax1 through:[A1,A2] / ax3 through:[B1,B2]` → verify evaluate×18（① "sin(3.141593*(2-x)/2)-sin(3.141593*x/2)"@0.5/@−1=0、② "sin(3.141593*(x+2)/2)+sin(3.141593*x/2)"@0.5/@1=0、周期 "sin(3.141593*(x+4)/2)-sin(3.141593*x/2)"@0.5=0、2 非周期差≈−1.4142、原点中心 "sin(3.141593*(-x)/2)+sin(3.141593*x/2)"@0.5=0、(2,0) 中心 "sin(3.141593*(4-x)/2)+sin(3.141593*x/2)"@0.5=0、轴 x=3 "sin(3.141593*(6-x)/2)-sin(3.141593*x/2)"@0.5=0、f(0.5)/f(1.5)≈0.7071、f(1)/f(5)=1、f(3)/f(−1)=−1、f(4)=0、"5-1"=4、"1-1"=0）→ verify distance×10（|Q−M1|=|Q2−M1|=0.5、|QQ2|=1、|P−M2|=|P3−M2|≈1.4142、|M2−C2|=0、|PP3|≈2.8284、|PP5|=4、|OC2|=|C2C4|=2）→ verify online×4（M1 在 ax1、C2/O/C4 在 xaxis）→ verify collinear×4（Q/M1/Q2、P/C2/P3、A1/M1/A2、O/C2/C4）→ verify perpendicular×2（ax1⊥x 轴、QQ2⊥ax1）→ verify parallel×1（ax1∥ax3）→ inspect 18 图元。
  - 注意反周期 2（f(x+2)=−f(x)）≠ 周期 2，最小正周期 T=4；轴 x=1+2k（奇数）与中心 (2k,0)（偶数）交替、间距 T/2=2，别抄反；①+② ⇒ f 为奇函数是推导结论而非额外假设；evaluate 用 JessieCode 小写 sin 配 x 数值，π 数值化 3.141593 不写 "pi"/"π"，纯算术常量式 "5-1"/"1-1" 核周期差与同高；坐标数值化、先创建后引用；online 第二项只认 line/segment/ray/xaxis/yaxis。
- 判定要点：协议无 functionalEquation/abstractFunction/symmetry op、verify 无 kind:axis/center/period，靠 function + point + midpoint + line + verify evaluate/distance/online/collinear/perpendicular/parallel 表达，不编 op/kind；"函数方程符号推导→局部段唯一延拓→方程/推论残差与对称几何双路自检"闭环是核心。

## 用例 278（第一百零九轮 · 例132 变式 · 换条件起点 / 改半周期 / 快照上改）
- 自然语言变式：①条件换成"f(2−x)=f(x) 且 f(4−x)=−f(x)"；②半周期从 2 改成 3（f(x+3)=−f(x)）；③已有 f/g/O/C2/C4/P/... 快照上改给定段或条件。
- 期望行为：
  - 变式 A（只给轴与中心条件）：轴 x=1 + 中心 (2,0) 同样推出 T=4 与 f(−x)=−f(x)，代表式仍为 sin(3.141593*x/2)；别把中心 (2,0) 误写成轴 x=2。
  - 变式 B（改半周期）：f(x+3)=−f(x)（轴 x=1 不变）⇒ 半周期 3、最小正周期 T=6、轴 x=1+3k、中心 (2.5+3k,0)，代表式应改为 "cos(3.141593*(x-1)/3)"（不是 sin(3.141593*x/3)，后者轴在 x=1.5 不满足条件①）；本例的 "5-1"、"|PP5|=4" 与 ax3(x=3) 等数值一律作废，先 inspect 再重算，别照抄旧数。
  - 变式 C（快照上改）：先 inspect 回读 f 的 expr 与现有图元；改给定段（如 [0,1] 上 f(x)=x 的分段延拓）或改条件时重推对称轴/中心/周期并重算全部坐标，用 move 或新 id 局部更新、只补偏差 verify，不 clear 整板。
- 判定要点：与例129（已给 sin/cos 判奇偶周期）、例117（三次函数中心对称）、例28（几何对称演示）方向不同；本例从抽象函数方程出发做符号推导与全域唯一复原。

## TODO 交接更新（2026-12-25 第一百零九轮）
1. [本轮已完成] 例132 抽象函数性质综合判定 few-shot + docs 用例 277/278（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "抽象函数/函数方程/f(2-x)=f(x)/f(x+2)=-f(x)"经 grep 在 2D 正文 0 次独立例题，仅上一轮 TODO 点名；承接第一百零八轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"二项式定理/排列组合计数"、"空间向量与立体几何综合（法向量/二面角）"、"导数与不等式恒成立/存在性"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~132 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例132 中全域曲线 f、给定段 g 高亮、轴 x=1/x=3 与中心 O/C2/C4 的视觉在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百零九轮追加）
- 例132（用例 277/278）：协议无 functionalEquation/abstractFunction/symmetry op、verify 无 kind:axis/center/period；靠 function + point + midpoint + line + verify evaluate/distance/online/collinear/perpendicular/parallel 表达，别编 op/kind。
- 反周期 2（f(x+2)=−f(x)）≠ 周期 2，最小正周期 T=4；一般对称轴 x=1+2k、对称中心 (2k,0)，相邻轴/中心间距均为 T/2=2；①+② ⇒ f(−x)=−f(x)（奇函数）是由两条件推出的结论。
- π 数值化 3.141593，evaluate 用 JessieCode 小写 sin("sin(3.141593*x/2)") 配 x 数值核函数方程与推论残差，纯算术常量式 "5-1"/"1-1" 核周期差与同高，别写 "pi"/"π" 或塞滑动条名；坐标写数值不写表达式，先创建后引用；online 第二项只认 line/segment/ray/xaxis/yaxis。
- 数值全经 Python 核算 + 同款 evalExprAt 复核 18 项 evaluate、10 项 distance 与 7 项关系断言全对：f(0.5)=f(1.5)≈0.7071、f(1)=f(5)=1、f(3)=−1、f(−1)=−1、f(4)=0，|M1−Q|=|M1−Q2|=0.5、|M2−C2|=0、|P−M2|=|P3−M2|≈1.4142、|P−P3|≈2.8284、|P−P5|=4、|OC2|=|C2C4|=2，ax1⊥x 轴、QQ2⊥ax1、ax1∥ax3、四组共线残差 0。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 279（第一百一十轮 · 例133 · 二项式定理与杨辉三角：组合数递推、对称性、系数和）
- 自然语言：画出 (a+b)^0 到 (a+b)^5 展开式的二项式系数（杨辉三角），并说明 C(5,2)、相邻两行系数的递推关系与第 5 行系数和。
- 期望行为：
  - 先读状态→规划：第 r 行（r=0..5）第 k 项（k=0..r）为 C(r,k)，坐标映射 x=2k−r、y=5−r（行内水平步长 2、相邻行竖直间距 1、父→子斜距 √2≈1.4142，全落 ±10 视野）；逐行系数 [1] / [1,1] / [1,2,1] / [1,3,3,1] / [1,4,6,4,1] / [1,5,10,10,5,1]，各点 label 标系数值；外框两腰 P00→P50、P00→P55 斜率 ±1 成等腰直角（顶角 90°、腰长 √50≈7.0711、底边 10）；第 5 行 C(5,2)=C(4,1)+C(4,2)=4+6=10、C(5,3)=C(4,2)+C(4,3)=6+4=10，系数和 ΣC(5,k)=32=2^5、交错和 (1−1)^5=0。
  - 命令序列：`point P00..P55 共 21 个（x=2k−r, y=5−r, label=C(r,k)）` → `segment s from/to 4 条：P41→P52 / P42→P52 / P42→P53 / P43→P53` → `line edgeL through:[P00,P50] / edgeR through:[P00,P55]` → verify evaluate×14（"5*4/(2*1)"=10、"5*4*3/(3*2*1)"=10、"4*3/(2*1)"=6、"4+6"=10、"6+4"=10、"3+3"=6、"5-5"=0、"10-10"=0、"1+5+10+10+5+1"=32、"2^5"=32、"1+4+6+4+1"=16、"2^4"=16、"1+3+3+1"=8、"1-5+10-10+5-1"=0）→ verify distance×8（水平步长 2、父→子 √2≈1.4142、两腰 √50≈7.0711、底边 10、中列间距 2）→ verify online×3（P00/P42 在 yaxis、P50 在 xaxis）→ verify collinear×4（底行/中列/左腰/右腰）→ verify perpendicular×2（两腰垂直、左右递推线垂直）→ verify parallel×2（右腰∥左下递推、左腰∥右下递推）→ verify angle×1（∠P50-P00-P55=90°）→ inspect 23 图元。
  - 注意组合数项号 0-based：C(5,2) 是第 3 个数 10（不是第 2 个数 5）；evaluate 不认 C()/阶乘，改写成纯算术常量式 "5*4/(2*1)"、"2^5"；坐标写数值不写表达式，label 写组合数字符串，先创建后引用；perpendicular/parallel 的 of 为四端点 [A,B,C,D]，online 第二项只认 line/segment/ray/xaxis/yaxis。
- 判定要点：协议无 binomial/pascal/combination/factorial op、verify 无 kind:comb/coeff/sum，靠 point(带 label) + segment + line + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，不编 op/kind；"逐行算组合数→点阵几何映射→递推父子连线→整数算术与等腰直角布局双路自检"闭环是核心。

## 用例 280（第一百一十轮 · 例133 变式 · 扩展到 n=6 / 只画指定行 / 快照上改）
- 自然语言变式：①扩展到 (a+b)^6；②只画第 4 行并对照展开式；③已有 P00..P55/edgeL/edgeR 快照上改。
- 期望行为：
  - 变式 A（n=6）：加行 r=6（y=−1）7 个点 x=−6,−4,−2,0,2,4,6，系数 1 6 15 20 15 6 1；C(6,3)=C(5,2)+C(5,3)=10+10=20、第 6 行和 "1+6+15+20+15+6+1"=64="2^6"；外框腰长变 √72≈8.4853，别照抄 n=5 的 "2^5"/"√50"。
  - 变式 B（只画第 4 行）：point P40..P44 系数 1 4 6 4 1，message 说明 (a+b)^4=a^4+4a^3b+6a^2b^2+4ab^3+b^4；verify evaluate "4*3/(2*1)"=6、"1+4+6+4+1"=16="2^4"；别把 4a^3b 的系数 4 与指数 3 对调。
  - 变式 C（快照上改）：先 inspect 回读坐标与 label；加行或改高亮时按新 n 重算受影响点的坐标与 label、用 move 或新 id 局部更新、只补偏差 verify，不 clear 整板。
- 判定要点：与例118（等差/等比/斐波那契离散点列）、例120（分段函数值域）方向不同；本例把组合数递推与二项式系数和做成可机器判定的整数算术闭环。

## TODO 交接更新（2026-12-25 第一百一十轮）
1. [本轮已完成] 例133 二项式定理与杨辉三角 few-shot + docs 用例 279/280（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "二项式/排列组合/杨辉"经 grep 在 2D 正文 0 次独立例题，仅上一轮 TODO 点名；承接第一百零九轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"导数与不等式恒成立/存在性"、"概率与统计（古典概型/正态分布曲线）"、"空间向量与立体几何综合（法向量/二面角）"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~133 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例133 中 21 个系数点 label、4 条递推高亮连线与等腰直角三角形外框在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百一十轮追加）
- 例133（用例 279/280）：协议无 binomial/pascal/combination/factorial op、verify 无 kind:comb/coeff/sum；靠 point(带 label) + segment + line + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，别编 op/kind。
- 组合数项号 0-based：C(5,2) 是第 3 个数 10；递推 C(r,k)=C(r−1,k−1)+C(r−1,k)，第 5 行 4+6=10、6+4=10；系数和 ΣC(n,k)=2^n、交错和 Σ(−1)^k C(n,k)=0。
- evaluate 全用纯算术常量式（"5*4/(2*1)"、"2^5"、"1+5+10+10+5+1"），不写 C()/阶乘/"pi"/"π"；坐标写数值不写表达式，label 写组合数字符串，先创建后引用；perpendicular/parallel 的 of 为四端点 [A,B,C,D]，online 第二项只认 line/segment/ray/xaxis/yaxis。
- 数值全经 Python math.comb 核算 + executor 同款 evalExprAt 复核 14 项 evaluate、8 项 distance 与 12 项关系/角度断言全对（共 34 项 verify）：C(5,2)=C(5,3)=10、C(4,2)=6、ΣC(5,k)=32=2^5、|P41P52|=√2≈1.4142、|P00P50|=|P00P55|=√50≈7.0711、|P50P55|=10、∠P50-P00-P55=90°；62 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 281（第一百一十一轮 · 例134 · 正态分布密度曲线 N(μ,σ²)：对称性、拐点 μ±σ、3σ 区间与 σ 尺度效应）
- 自然语言：画出标准正态分布 N(0,1) 的密度曲线，标出对称轴、拐点与 ±1σ/±2σ/±3σ 区间，并对照 N(2,1) 与 N(0,2²) 说明均值平移与 σ 尺度效应。
- 期望行为：
  - 先读状态→规划：密度口径 f(x)=1/(σ√(2π))·e^(−(x−μ)²/(2σ²))，√2π≈2.506628、2√2π≈5.013257、e≈2.718281828；N(0,1) 主曲线 "2.718281828^(-(x^2)/2)/2.506628" from −4 to 4，峰 (0,0.3989)、拐点 x=±1（φ(±1)≈0.2420）、φ(±2)≈0.0540、φ(±3)≈0.0044、对称轴 x=0、水平渐近线 y=0；N(2,1) 平移对照 "2.718281828^(-((x-2)^2)/2)/2.506628" from −2 to 6，峰 (2,0.3989)、轴 x=2；N(0,2²) 展宽对照 "2.718281828^(-(x^2)/8)/5.013257" from −8 to 8，峰 (0,0.1995)、拐点 x=±2（≈0.1210）。3σ 原则概率 P(|X−μ|<σ)≈0.6827、<2σ≈0.9545、<3σ≈0.9973 只在 message 陈述。
  - 命令序列：`function phi/shift/wide 三条` → `point O/M/A1..A3/B1..B3/P0/Pm1/P1/Pm2/P2/Pm3/P3/Q0/R0/Rm2/R2/M1/M2/M3 共 22 个` → `line sym/sym2/v1m/v1p/v2m/v3m/v3p/h03 共 8 条` → `segment seg1/seg2/seg3 三段 3σ 区间` → verify evaluate×14（"1/2.506628"=0.3989、"2.718281828^(-0.5)/2.506628"=0.2420、"2.718281828^(-2)/2.506628"=0.0540、"2.718281828^(-4.5)/2.506628"=0.0044、"2.718281828^(-0.5)"=0.6065、"0.2420-0.2420"/"0.0540-0.0540"/"0.0044-0.0044"=0 偶对称、"1^2-1"=0 拐点条件、"0-1"=−1 峰上凸、"1/5.013257"=0.1995、"2.718281828^(-0.5)/5.013257"=0.1210、"0.3989/0.1995"≈2 tol:0.01、"2^2-4"=0）→ verify distance×19（±1σ/±2σ/±3σ 区间长 2/4/6、均值到各 σ 距离 1/2/3、|OM|=2、峰高 0.3989/0.1995、拐点密度 0.2420、等高左右半跨各 1）→ verify online×16 → verify collinear×5 → verify perpendicular×3 → verify parallel×3 → verify angle×2 → inspect 36 图元。
  - 注意：密度与 evaluate 全用幂写法与数值常量，不写 exp()/sqrt()/pi/π/滑动条名；N(μ,σ²) 分母是 σ√(2π)、指数是 −(x−μ)²/(2σ²)；拐点 x=μ±σ（N(0,1) 在 ±1、N(0,2²) 在 ±2），σ 加倍峰高减半；坐标写数值不写表达式，先创建后引用；online 第二项只认 line/segment/ray/xaxis/yaxis。
- 判定要点：协议无 normal/pdf/gaussian/integrate op、verify 无 kind:normal/sigma/probability，靠 function/point/line/segment + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，不编 op/kind；"幂写法密度函数→峰/拐点/σ 投影几何化→密度值/偶对称/拐点条件/σ 尺度与 3σ 区间长度双路自检"闭环是核心。

## 用例 282（第一百一十一轮 · 例134 变式 · 换 μ/σ / 只画 3σ 区间 / 快照上改）
- 自然语言变式：①改画 N(3,2²)；②只画 3σ 区间与 68-95-99.7 说明；③已有三条密度曲线快照上改 σ。
- 期望行为：
  - 变式 A（N(3,2²)）："2.718281828^(-((x-3)^2)/8)/5.013257" from −3 to 9，峰 (3,0.1995)、轴 x=3、拐点 x=1 与 5、±3σ 区间 [−3,9]；verify evaluate "1/5.013257"=0.1995、"2.718281828^(-0.5)/5.013257"=0.1210；别照抄 σ=1 的 0.3989/2.506628 与拐点 ±1。
  - 变式 B（只画 3σ 区间）：保留 phi 与 seg1/seg2/seg3 及 σ 投影点，message 说明 P(|X|<σ)≈0.6827、<2σ≈0.9545、<3σ≈0.9973 与「σ 越大越矮越宽、总面积恒 1」；无 integrate op 不编积分 verify，只用 distance 核区间长 2/4/6 与等高对称。
  - 变式 C（快照上改）：先 inspect 回读 phi/shift/wide 的 expr 与定义域、P0/P1 等坐标；改 σ 时同步改 wide 的 expr、峰高与拐点横坐标，用 move 局部更新自由点坐标、只补偏差 verify，不 clear 整板。
- 判定要点：与例133（离散组合系数点阵）、例111（指数对数互为反函数）、例21（二次函数顶点式）方向不同；本例把连续概率密度曲线的对称性/拐点/3σ/σ 尺度做成可机器判定的闭环。

## TODO 交接更新（2026-12-26 第一百一十一轮）
1. [本轮已完成] 例134 正态分布密度曲线 N(μ,σ²) few-shot + docs 用例 281/282（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "正态分布/古典概型/概率/二面角/法向量"经 grep 在 2D 正文 0 次独立例题；承接第一百一十轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"导数与不等式恒成立/存在性"、"空间向量与立体几何综合（法向量/二面角，2D 平面向量已由例131 覆盖）"、"古典概型与分布列/期望方差"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~134 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例134 中三条密度曲线、拐点竖线与 3σ 高亮段在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百一十一轮追加）
- 例134（用例 281/282）：协议无 normal/pdf/gaussian/integrate op、verify 无 kind:normal/sigma/probability；靠 function/point/line/segment + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，别编 op/kind。
- 密度表达式与 evaluate 统一用幂写法与数值常量（e≈2.718281828、√(2π)≈2.506628、2√(2π)≈5.013257），不写 exp()/sqrt()/pi/π/滑动条名；N(μ,σ²) 分母是 σ√(2π)、指数是 −(x−μ)²/(2σ²)；拐点 x=μ±σ，σ 加倍峰高减半；3σ 概率只作 message 陈述，不编积分断言。
- 数值全经 Python math.erf/密度核算 + executor 同款 evalExprAt（Node 22）复核 14 项 evaluate、19 项 distance 与全部关系/角度断言（共 62 项 verify）全对：φ(0)=0.3989、φ(±1)=0.2420、φ(±2)=0.0540、φ(±3)=0.0044、φ_{σ=2}(0)=0.1995、|A3B3|=6、两处 90°；99 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 283（第一百一十二轮 · 例135 · 导数与不等式恒成立/存在性：e^x≥x+1 与 ln x≤x−1）
- 自然语言：用导数证明 e^x≥x+1 与 ln x≤x−1（x>0）恒成立，画出两条曲线、两条切线与差函数，标出等号成立的点并验证。
- 期望行为：
  - 先读状态→规划：e≈2.718281828、ln2≈0.6931、ln0.5≈−0.6931；h(x)=e^x−(x+1)，h′(x)=e^x−1 在 x<0 负、x>0 正 ⇒ h 在 x=0 取最小值 h(0)=0 ⇒ e^x≥x+1 恒成立，等号仅在 T(0,1)（g:y=x+1 切 f）；k(x)=ln x−(x−1)（x>0），k′(x)=1/x−1 在 0<x<1 正、x>1 负 ⇒ k 在 x=1 取最大值 k(1)=0 ⇒ ln x≤x−1 恒成立，等号仅在 S(1,0)（q:y=x−1 切 p）；T/S 关于 y=x 对称、h(1)+k(e)=0。
  - 命令序列：`function f/g/p/q/h/k 六条` → `point O/U/T/S/M/A/A0/B/B0/C/C0/D/D0 共 13 个` → `line lA/lB/lC/lD/d 共 5 条` → `segment gapA/gapB/gapC/gapD/tSeg 共 5 段` → verify evaluate×16（"2.718281828^0-1"=0、"2.718281828^1-2"=0.7183、"0.6931-1"=−0.3069、"1/1-1"=0、"1-(2.718281828-1)"=−0.7183、"(2.718281828-2)+(1-(2.718281828-1))"=0 等）→ verify distance×9（|AA0|=0.3679、|BB0|=0.7183、|CC0|=0.3069、|DD0|=0.1931、|TS|=1.4142、|TM|=|SM|=0.7071、|OT|=|OS|=1）→ verify online×10 → verify collinear×5 → verify perpendicular×2 → verify parallel×2 → verify angle×2 → inspect 31 图元。
  - 注意：evaluate 全用纯算术常量式，不写 ln()/exp()/sqrt()/pi/π/滑动条名；对数函数 expr:"ln(x)" 合法，from 从 0.15 起避开 x=0；坐标写数值不写表达式，先创建后引用；online 第二项只认 line/segment/ray/xaxis/yaxis。
- 判定要点：协议无 derivative/inequality op、verify 无 kind:inequality/tangent/min/max，靠 function/point/line/segment + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，不编 op/kind；"差函数最值→等号切点→差量竖直段→evaluate 符号与导数 + 几何关系双路自检"闭环是核心。

## 用例 284（第一百一十二轮 · 例135 变式 · 存在性/参数范围 / 只画切线切点 / 快照上改）
- 自然语言变式：①证 e^x≥ax 对所有 x 恒成立求 a 范围；②只画两条切线与切点；③已有曲线快照上改底数。
- 期望行为：
  - 变式 A（存在性/参数范围）：h_a(x)=e^x−a*x（a>0）最小值点 x=ln a 处 h_a=a−a·ln a，h_a≥0 ⇔ ln a≤1 ⇔ 0<a≤e；用 slider a + 新 function，evaluate 仅写纯算术常量式核临界值，不把 a 塞进 expr。
  - 变式 B（只画切线与切点）：保留 f/g/p/q 与 T/S/M/d/tSeg，省略四条差 gap 与 h/k，message 陈述不等式与等号条件，evaluate 核 h(0)=0/k(1)=0、distance 核 |OT|=|OS|=1、|TS|=√2。
  - 变式 C（快照上改）：先 inspect 回读 f/g/p/q/h/k 与 T/S/O 坐标；改底数或对数底时同步改 expr、切点横坐标与 evaluate 常量式，用 move 局部更新自由点、只补偏差 verify，不 clear 整板。
- 判定要点：与例127（切线斜率与单调性）、例122（导函数对照）、例111（指对反函数）方向不同；等号点 T(0,1)/S(1,0) 别互换，对数定义域 x>0 别漏。

## TODO 交接更新（2026-12-26 第一百一十二轮）
1. [本轮已完成] 例135 导数与不等式恒成立/存在性 few-shot + docs 用例 283/284（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "导数与不等式恒成立/存在性"经 grep 在 2D 正文 0 次独立例题；承接第一百一十一轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"空间向量与立体几何综合（法向量/二面角，2D 平面向量已由例131 覆盖）"、"古典概型与分布列/期望方差"、"圆锥曲线统一定义与离心率"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~135 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例135 中六条函数曲线、差 gap 与对称轴在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百一十二轮追加）
- 例135（用例 283/284）：协议无 derivative/inequality op、verify 无 kind:inequality/tangent/min/max；靠 function/point/line/segment + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，别编 op/kind。
- evaluate 全用纯算术常量式（e≈2.718281828 幂写法、ln 数值常量化），不写 ln()/exp()/sqrt()/pi/π/滑动条名；对数函数 expr:"ln(x)" 合法但 from 须从正数起；等号点 T(0,1)/S(1,0) 别互换。
- 数值全经 Python math 核算 + executor 同款 evalExprAt（Node 22）复核 16 项 evaluate、9 项 distance 与 21 项关系/角度断言（共 46 项 verify）全对：h(0)=0、h′(0)=0、k(1)=0、k′(1)=0、h(1)+k(e)=0、|BB0|=0.7183、|CC0|=0.3069、∠TMO=90°；76 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。
## 用例 285（第一百一十三轮 · 例136 · 离散型随机变量分布列/期望/方差：掷两枚公平骰子点数之和 X）
- 自然语言：掷两枚均匀的骰子，记点数之和为 X，画出 X 的分布列柱状图与对称轴，并求数学期望 E(X) 与方差 D(X)，验证结果。
- 期望行为：
  - 先读状态→规划：样本空间 6×6=36 个等可能结果，X∈{2,...,12} 频数 n_k=k−1(2≤k≤7)、13−k(8≤k≤12) 即 1,2,3,4,5,6,5,4,3,2,1，Σn_k=36；P(X=k)=n_k/36 关于 x=7 对称、众数 7 概率 1/6≈0.1667；E(X)=Σk·n_k/36=252/36=7、E(X²)=Σk²·n_k/36=1974/36≈54.8333、D(X)=E(X²)−[E(X)]²=35/6≈5.8333（σ≈2.4152）。
  - 命令序列：`point B2..B12/U/Q/R/P2..P12 共 25 个` → `line sym/hOuter/hInner 共 3 条` → `segment bar2..bar12/symOuter/symInner 共 13 段` → verify evaluate×17（"1+2+3+4+5+6+5+4+3+2+1"=36、Σk·n_k=252、"252/36"=7、Σk²·n_k=1974、"1974/36"=54.8333、"1974/36-49"=5.8333、"6/36"=0.1667、"1/36"=0.0278、"5/36"=0.1389、"(1+2+3+4)/36"=0.2778、"(3+2+1)/36"=0.1667 与五组对称差 "1-1"/"2-2"/"3-3"/"4-4"/"5-5"=0）→ verify distance×12（六处柱高 0.0278/0.0556/0.1389/0.1667/0.1389/0.0278、|P2P12|=10、|QP2|=|QP12|=5、|P6P8|=2、|RP6|=|RP8|=1）→ verify online×11 → verify collinear×6 → verify perpendicular×5 → verify parallel×3 → verify angle×2 → inspect 41 图元。
  - 注意：evaluate 全用纯算术常量式，不写 Σ()/E()/D()/C()/"pi"/"π"/滑动条名；柱高取 4 位小数（1/36≈0.0278、5/36≈0.1389、6/36≈0.1667），坐标写数值不写表达式，先创建后引用；online 第二项只认 line/segment/ray/xaxis/yaxis。
- 判定要点：协议无 distribution/pmf/expect/variance op、verify 无 kind:expect/variance/pmf，靠 point/line/segment + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，不编 op/kind；"频数枚举→柱高 P(X=k)=n_k/36→对称轴与等高段→期望/二阶矩/方差与对称差双路自检"闭环是核心。

## 用例 286（第一百一十三轮 · 例136 变式 · 换古典概型/只画分布列 / 快照上改）
- 自然语言变式：①改掷三枚骰子或二项分布 B(n,p)；②只画分布列与对称性、省略辅助 U/sym；③已有分布列快照上改概率模型。
- 期望行为：
  - 变式 A（换古典概型）：先用 Python 列出全部频数 n_k 与 Σn_k，按 P(X=k)=n_k/Σn、E(X)=Σk·n_k/Σn、D(X)=Σk²·n_k/Σn−[E(X)]² 重算并同步改柱顶纵坐标、对称轴横坐标与 evaluate 常量式；别照抄 36/7/35/6。
  - 变式 B（只画分布列与对称性）：保留 B*/P*/bar*/hOuter/hInner/symOuter/symInner 与 Q/R，message 陈述分布列与 E(X)/D(X)，只用 evaluate 核 Σn=36、E(X)=7、D(X)=5.8333 与 distance 核 |P2P12|=10、|QP2|=|QP12|=5。
  - 变式 C（快照上改）：先 inspect 回读 B*/P*/bar*/sym 坐标与端点；改模型时同步改柱顶纵坐标、对称轴与 evaluate 分子/分母常量式，用 move 局部更新自由点、只补偏差 verify，不 clear 整板。
- 判定要点：与例134（正态连续密度曲线）、例133（杨辉三角离散组合点阵）方向不同；频数分段 k≤7 取 k−1、k≥8 取 13−k，别把 σ≈2.4152 当方差或漏减 [E(X)]²=49。

## TODO 交接更新（2026-12-26 第一百一十三轮）
1. [本轮已完成] 例136 离散型随机变量分布列/期望/方差 few-shot + docs 用例 285/286（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "古典概型/分布列/方差"经 grep 在 2D 正文 0 次独立例题；承接第一百一十二轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"空间向量与立体几何综合（法向量/二面角，2D 平面向量已由例131 覆盖）"、"条件概率与贝叶斯公式（古典概型已由例136 开篇，勿重复分布列/期望方差）"、"数列极限与函数极限的 ε 语言"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~136 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例136 中 11 根概率柱、期望对称轴与等高对称段在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百一十三轮追加）
- 例136（用例 285/286）：协议无 distribution/pmf/expect/variance op、verify 无 kind:expect/variance/pmf；靠 point/line/segment + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，别编 op/kind。
- evaluate 全用纯算术常量式（Σn/Σkn/Σk²n 展开成加法乘法式），不写 Σ()/E()/D()/C()/"pi"/"π"/滑动条名；频数分段 k≤7 取 k−1、k≥8 取 13−k；D(X)=E(X²)−[E(X)]²=35/6≈5.8333，σ≈2.4152 别混。
- 数值全经 Python fractions/math 核算 + executor 同款 evalExprAt（Node 22）复核 17 项 evaluate、12 项 distance 与 27 项关系/角度断言（共 56 项 verify）全对：Σn=36、E(X)=7、D(X)=5.8333、P(X=7)=0.1667、|P2P12|=10、|QP2|=|QP12|=5、∠P2B2B12=90°；98 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 287（第一百一十四轮 · 例137 · 条件概率与贝叶斯公式：疾病检测列联面积模型）
- 自然语言：某病患病率 20%，检测对患者阳性率 90%、对健康人假阳性率 20%。画一张列联面积图说明检测呈阳性时真正患病的概率，并验证结果。
- 期望行为：
  - 先读状态→规划：Ω 取 [0,10]×[0,10] 正方形（面积 100 代表样本空间）；横向按先验 P(D)=0.2 切 D 带 x∈[0,2]（宽 2）与 ¬D 带 x∈[2,10]（宽 8）；纵向按似然切（阳性 + 在下、阴性 − 在上）：D 带 P(+|D)=0.9 ⇒ TP 高 9、FN 高 1，¬D 带 P(+|¬D)=0.2 ⇒ FP 高 2、TN 高 8；四块面积 TP=2×9=18、FN=2×1=2、FP=8×2=16、TN=8×8=64，和 100；边缘 P(D)=0.2、P(¬D)=0.8、P(+)=34/100=0.34、P(−)=0.66；条件概率 P(+|D)=18/20=0.9、P(−|D)=2/20=0.1、P(+|¬D)=16/80=0.2、P(−|¬D)=64/80=0.8；全概率 P(+)=0.9×0.2+0.2×0.8=0.34；贝叶斯后验 P(D|+)=18/34=9/17≈0.5294、P(¬D|+)=16/34≈0.4706、P(D|−)=2/66=1/33≈0.0303。
  - 命令序列：`point O/A/B/C/E/K/H/G/F/I/J/M/N/P/Q 共 15 个（M/N/P/Q 带 label "TP=18"/"FP=16"/"FN=2"/"TN=64"）` → `line lPrior(A,F)/lPosD(H,G)/lPosN(I,C) 共 3 条` → `segment boxB/boxR/boxT/boxL 共 4 段` → `polygon tp(O,A,G,H)/fn(H,G,F,K)/fp(A,B,C,I)/tn(I,C,E,F) 共 4 块` → `style 四块填色` → verify evaluate×23（"2*9"=18、"2*1"=2、"8*2"=16、"8*8"=64、"18+2+16+64"=100、"20/100"=0.2、"80/100"=0.8、"34/100"=0.34、"66/100"=0.66、"18/20"=0.9、"2/20"=0.1、"16/80"=0.2、"64/80"=0.8、"0.9*0.2+0.2*0.8"=0.34、"18/34"=0.5294、"16/34"=0.4706、"18/34+16/34"=1、"2/66"=0.0303、"0.18/0.34"=0.5294）→ verify distance×12（带宽 2/8/10、高 9/1/2/8、|HG|=2、|IC|=8、|OK|=|KE|=|AF|=10）→ verify online×14 → verify collinear×5 → verify perpendicular×5 → verify parallel×5 → verify angle×3（∠AOK=∠OBE=∠OAG=90°）→ inspect 26 图元。
  - 注意：evaluate 全用纯算术常量式，不写 P()/Σ()/"pi"/"π"/滑动条名；近似后验按 4 位小数配 tol:0.0001；坐标写数值不写表达式，先创建后引用；online 第二项只认 line/segment/ray/xaxis/yaxis；polygon 顶点按逆时针给。
- 判定要点：协议无 conditionalProbability/bayes/contingency op、verify 无 kind:posterior/prior/likelihood，靠 point/line/segment/polygon + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，不编 op/kind；"先验定横切→似然定纵切→四块面积=联合频数→后验=目标块/同条件边缘块"闭环是核心。

## 用例 288（第一百一十四轮 · 例137 变式 · 换先验/似然 / 只画四块与后验 / 快照上改）
- 自然语言变式：①改患病率与灵敏度/假阳性率；②只画四块列联图并陈述后验；③已有列联图快照上改先验。
- 期望行为：
  - 变式 A（换先验/似然）：按新比例重算 D 带宽 10·P(D)、¬D 带宽 10·(1−P(D))、四块高 10·P(+|D)、10·(1−P(+|D))、10·P(+|¬D)、10·(1−P(+|¬D)) 与四块面积，同步改 point 坐标、polygon 顶点与 evaluate 常量式；别照抄 2/8/9/1/2/8 与 18/34。
  - 变式 B（只画四块与后验）：保留 O/A/B/C/E/K/H/G/F/I/J 与 tp/fn/fp/tn，省略中心点与部分关系断言，message 陈述 P(+)=0.34、P(D|+)=18/34≈0.5294、P(D|−)=2/66≈0.0303，evaluate 至少核 "2*9"=18、"8*2"=16、"18+16"=34、"18/34"=0.5294。
  - 变式 C（快照上改）：先 inspect 回读 tp/fn/fp/tn 顶点与 O/A/B/… 坐标；改先验只 move 先验分界线上 A/I/G/F 与四块相关顶点，改似然只 move 对应阈值线端点，只补偏差 verify，不 clear 整板。
- 判定要点：与例136（离散分布列柱状图）、例134（正态密度曲线）、例133（杨辉三角点阵）方向不同；后验分母是同条件边缘 P(+)=18+16=34（不是 P(D)=20），灵敏度 0.9 与假阳性率 0.2 是条件概率而非后验，别混用。

## TODO 交接更新（2026-12-26 第一百一十四轮）
1. [本轮已完成] 例137 条件概率与贝叶斯公式 few-shot + docs 用例 287/288（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "条件概率/贝叶斯/全概率/积事件"经 grep 在 2D 正文 0 次独立例题；承接第一百一十三轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"空间向量与立体几何综合（法向量/二面角，2D 平面向量已由例131 覆盖）"、"数列极限与函数极限的 ε 语言"、"圆锥曲线统一定义与离心率"等空白点；避开例4/15/16/21/30/34/37/46/50/82/87/101~137 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例137 中四块列联矩形、先验分界线与中心标签在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百一十四轮追加）
- 例137（用例 287/288）：协议无 conditionalProbability/bayes/contingency op、verify 无 kind:posterior/prior/likelihood；靠 point/line/segment/polygon + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，别编 op/kind。
- evaluate 全用纯算术常量式（"2*9"、"18/34"、"0.9*0.2+0.2*0.8"），不写 P()/Σ()/"pi"/"π"/滑动条名；后验分母是 P(+)=18+16=34（不是 P(D)=20）；灵敏度 P(+|D)=0.9 与假阳性率 P(+|¬D)=0.2 是条件概率而非后验。
- 数值全经 Python 核算 + executor 同款 evalExprAt（Node 22）复核 23 项 evaluate、12 项 distance 与 32 项关系/角度断言（共 67 项 verify）全对：TP=18、FP=16、P(+)=0.34、P(D|+)=18/34≈0.5294、P(D|−)=2/66≈0.0303、|OB|=|OK|=10、∠AOK=90°；98 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 289（第一百一十五轮 · 例138 · 函数极限的 ε–δ 定义：f(x)=2x+1 在 x→2 时 L=5，取 ε=0.4）
- 自然语言：用 ε–δ 语言在图上说明 lim(x→2)(2x+1)=5（取 ε=0.4），求出 δ 并画出 ε 带与 δ 邻域的窗口，验证窗口内点满足 |f(x)−5|<ε、窗口外点不满足。
- 期望行为：
  - 先读状态→规划：|f(x)−L|=|2x+1−5|=2|x−2|，给定 ε=0.4 ⇒ 2|x−2|<0.4 ⇔ |x−2|<0.2，故 δ=ε/|k|=0.2（不是 ε 本身）；去心邻域 (1.8,2.2) 与 ε 带 (4.6,5.4) 交出矩形窗口四角 A(1.8,4.6)/C(2.2,4.6)/B(2.2,5.4)/D(1.8,5.4) 与极限点 P(2,5)；边界 f(1.8)=4.6=L−ε、f(2.2)=5.4=L+ε 恰落带沿（严格 "<" 不含边界）；内点 Q1(1.9,4.8)/Q2(2.1,5.2) 偏差 0.2<0.4，窗外反例 R1(1.79,4.58)/R2(2.21,5.42) 偏差 0.42>0.4。
  - 命令序列：`function f1 "2*x+1" [-1,4]` → `point O/X0/A0/B0/P/A/C/B/D/E1/E2/F/G/Q1/Q2/R1/R2 共 17 个` → `line epsLo(y=4.6)/epsHi(y=5.4)/delLo(x=1.8)/delHi(x=2.2)/midX(x=2) 共 5 条` → `segment winB/winT/winL/winR/epsUp/epsDn/delL/delR 共 8 段` → verify evaluate×22（"0.4/2"=0.2、"2*0.2"=0.4、"5-4.6"=0.4、"5.4-5"=0.4、"2*2+1"=5、"2*1.8+1"=4.6、"2*2.2+1"=5.4、"2*1.9+1"=4.8、"5-4.8"=0.2、"2*2.1+1"=5.2、"5.2-5"=0.2、"2*1.79+1"=4.58、"5-4.58"=0.42、"2*2.21+1"=5.42、"5.42-5"=0.42、"0.42-0.4"=0.02、"5.4-4.6"=0.8、"2.2-1.8"=0.4 等）→ verify distance×16（δ 半宽 0.2/ε 半宽 0.4/窗口宽 0.4 高 0.8/|PA|=|PB|=√0.2≈0.4472/|Q1A|=|Q2B|=√0.05≈0.2236）→ verify online×25 → verify collinear×6 → verify perpendicular×6 → verify parallel×6 → verify angle×3（窗口两角与 ∠OX₀P=90°）→ inspect 31 图元。
  - 注意：evaluate 全用纯算术常量式，不写 |...|/abs()/"pi"/"π"/滑动条名，绝对值偏差拆成"大减小"正差常量式；坐标写数值不写表达式，先创建后引用；online 第二项只认 line/segment/ray/xaxis/yaxis（不认 function），内点与反例落曲线由 evaluate 核函数值。
- 判定要点：协议无 epsilonDelta/limit op、verify 无 kind:limit/epsilon/delta，靠 function/point/line/segment + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，不编 op/kind；"给定 ε→解 |f(x)−L|<ε 得 δ=ε/|k|→画 δ×ε 窗口→边界/内点/窗外反例三路自检"闭环是核心；ε–δ 定义不要求 f(x₀)=L 甚至不要求 f(x₀) 有定义，别把"连续"当"极限存在"的前提。

## 用例 290（第一百一十五轮 · 例138 变式 · 换 ε/函数 / 数列 ε–N 折算 / 快照上改）
- 自然语言变式：①改 ε 或改函数与极限点；②折算成数列极限 a_n=1+2/n 的 ε–N 定义；③已有 δ×ε 窗口快照上改 ε。
- 期望行为：
  - 变式 A（换 ε/函数）：如 f(x)=3x−1 在 x→1 时 L=2、ε=0.3 ⇒ δ=ε/|k|=0.1，边界 (0.9,1.7)/(1.1,2.3)、ε 带 (1.7,2.3)、δ 界 x=0.9/1.1，同步改所有 point 坐标、function 表达式与 evaluate 常量式；别照抄 2/0.2/0.4 与 4.6/5.4。
  - 变式 B（数列 ε–N 折算）：a_n=1+2/n → L=1，ε=0.2 ⇒ 2/n<0.2 ⇔ n>10，取 N=10（n≥11 全部落入 (0.8,1.2)），用 point 画离散点 + line 画 ε 带 y=0.8/1.2 + segment 画 N 分界 + verify evaluate 核 "1+2/11"=1.1818、"1.2-1.1818"=0.0182、"2/10"=0.2（n=10 恰在边界不在开带内），"对所有 n>N"的全称性由 message 陈述。
  - 变式 C（快照上改）：先 inspect 回读 epsLo/epsHi/delLo/delHi 与 P/A/B/C/D 坐标；改 ε 时按 δ=ε/|k| 同步 move 四条界线与相关点，只补偏差 verify，不 clear 整板。
- 判定要点：与例115（二分法求零点）、例118（数列通项离散点）、例124（渐近线）方向不同；严格不等号 "<ε" 对应开区间与"边界点不算内点"，δ 依赖 ε 与斜率 k，别把 δ 直接写成 ε。

## TODO 交接更新（2026-12-27 第一百一十五轮）
1. [本轮已完成] 例138 函数极限 ε–δ 定义与数列极限 ε–N 定义 few-shot + docs 用例 289/290（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "ε/epsilon/ε-δ/ε-N/极限定义"经 grep 在 2D 正文 0 次独立例题；"圆锥曲线统一定义与离心率"已由例25 覆盖；承接第一百一十四轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"空间向量与立体几何综合（法向量/二面角，2D 平面向量已由例131 覆盖，3D 归另一任务）"、"定积分的几何意义与黎曼和/梯形法"、"夹逼定理与单调有界定理"等空白点；避开例4/15/16/21/25/30/34/37/46/50/82/87/101~138 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例138 中 δ×ε 窗口、内点 Q1/Q2 与窗外反例 R1/R2 在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百一十五轮追加）
- 例138（用例 289/290）：协议无 epsilonDelta/limit op、verify 无 kind:limit/epsilon/delta；靠 function/point/line/segment + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，别编 op/kind。
- evaluate 全用纯算术常量式（"0.4/2"、"2*1.8+1"、"5-4.8"、"5.42-5"），不写 |...|/abs()/"pi"/"π"/滑动条名；δ=ε/|k|=0.2 而非 ε；严格 "<" 决定开区间与边界不算内点；ε–δ 定义不要求 f(x₀)=L。
- 数值全经 Python math 核算 + executor 同款 evalExprAt（Node 22）复核 22 项 evaluate、16 项 distance 与 46 项关系/角度断言（共 84 项 verify）全对：δ=0.2、2δ=ε=0.4、f(1.8)=4.6、f(2.2)=5.4、|f(1.9)−5|=0.2<0.4、|f(1.79)−5|=0.42>0.4、|PA|=√0.2≈0.4472；116 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 291（第一百一十六轮 · 例139 · 定积分的几何意义：f(x)=x²+1 在 [0,3] 上 n=3 等距，左/右黎曼和、梯形法、中点法与精确积分对照）
- 自然语言：用图说明 ∫₀³(x²+1)dx 的几何意义，把它 n=3 等分画左黎曼和、右黎曼和、梯形法与中点法近似，并核对精确值与误差。
- 期望行为：
  - 先读状态→规划：Δx=(3−0)/3=1，分点 0/1/2/3，f(0)=1、f(1)=2、f(2)=5、f(3)=10，中点 f(0.5)=1.25、f(1.5)=3.25、f(2.5)=7.25；左和 L₃=1+2+5=8、右和 R₃=2+5+10=17、中点法 M₃=1.25+3.25+7.25=11.75、梯形法 T₃=1.5+3.5+7.5=12.5、精确值 ∫₀³(x²+1)dx=[x³/3+x]₀³=12；误差 L₃−∫=−4、M₃−∫=−0.25、T₃−∫=+0.5、R₃−∫=+5，夹逼链 8<11.75<12<12.5<17，R₃−L₃=Δx[f(3)−f(0)]=9，T₃−M₃=0.75。
  - 命令序列：`function f1 "x^2+1" [-0.3,3.4] ymin=0 ymax=10.5` → `point O/x1/x2/x3/m1/m2/m3/P0/P1/P2/P3/A1/A2/A3/B1/B2/B3/Q1/Q2/Q3 共 20 个`（P_i 曲线采样点、A_i 左和右上角高 f(x_{i−1})、B_i 右和左上角高 f(x_i)、Q_i 中点采样）→ `segment h0..h3（四竖高）/lt1..lt3（左和顶边）/rt1..rt3（右和顶边）/ch1..ch3（梯形割线）/mh1..mh3（中点高）共 16 段` → `polygon RL1..RL3（左和矩形）+ TT1..TT3（梯形）共 6 块` → `style×6 分层配色` → verify evaluate×28（"3/3"=1、"1+2+5"=8、"2+5+10"=17、"1.25+3.25+7.25"=11.75、"1.5+3.5+7.5"=12.5、"3*3*3/3+3"=12、"8-12"=-4、"12.5-12"=0.5、"17-8"=9、"12.5-11.75"=0.75 等）→ verify distance×22（Δx=1、竖高 1/2/5/10、左/右顶边 1、右超左 1/3/5、中点高 1.25/3.25/7.25）→ verify online×42 → verify collinear×11 → verify perpendicular×6 → verify parallel×10 → verify angle×5（矩形四角 90°）→ inspect 回读 43 图元。
  - 注意：evaluate 全用纯算术常量式，不写 ∫()/sum()/"pi"/"π"/滑动条名，误差带符号；坐标写数值不写表达式，先创建后引用；online 第二项只认 line/segment/ray/xaxis/yaxis 或三点式（不认 function），曲线点落曲线由 evaluate 核函数值。
- 判定要点：协议无 integral/riemann/trapezoid op、verify 无 kind:integral/area/riemann，靠 function/point/segment/polygon/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，不编 op/kind；"先算 Δx 与采样函数值 → 算 Lₙ/Rₙ/Mₙ/Tₙ/∫ 与误差 → 分层画矩形/梯形/割线 → evaluate + 几何关系 verify"闭环是核心；∫₀³x²dx=9 只是多项式部分，别漏 ∫₀³1dx=3，正确总积分是 12。

## 用例 292（第一百一十六轮 · 例139 变式 · 改函数/区间/份数 / 只画一种近似 / 快照上改）
- 自然语言变式：①改函数、区间与等分数；②只画左和矩形或只画梯形格网；③已有积分近似快照上改 n 或 Δx。
- 期望行为：
  - 变式 A（改函数/区间/份数）：如 f(x)=2x 在 [0,2] 上 n=4（Δx=0.5），f(0)=0/f(0.5)=1/f(1)=2/f(1.5)=3/f(2)=4 ⇒ L₄=3、R₄=5、T₄=4、M₄=4、∫₀²2x dx=4（线性函数梯形法与中点法均精确，误差 0），同步改所有 point 坐标、function 表达式与 evaluate 常量式；别照抄 8/17/11.75/12.5/12。
  - 变式 B（只画一种近似）：只画左和矩形（去 TT1..TT3 与 B1..B3/rt1..rt3）或只画梯形格网（去 RL1..RL3 与 lt1..lt3），verify 相应精简；单调减函数时左/右和高估与低估互换，凹函数时梯形低估、中点高估，别照抄单调增凸函数的误差符号。
  - 变式 C（快照上改）：先 inspect 回读 f1 与 x_i/P_i/A_i/B_i/Q_i/m_i 坐标；改 n 或 Δx 时同步 move 分点与采样点，或 remove 旧矩形后按同名 id 重建，只补偏差 verify，不 clear 整板。
- 判定要点：与例115（二分法求零点）、例138（ε–δ 窗口）方向不同；左和高 f(x_{i−1})、右和高 f(x_i)、中点高 f(x_i+Δx/2)、梯形割线连 P_{i−1}P_i；Rₙ−Lₙ=Δx[f(b)−f(a)] 是望远镜差，不是常数倍 Δx。

## TODO 交接更新（2026-12-27 第一百一十六轮）
1. [本轮已完成] 例139 定积分几何意义与黎曼和/梯形法/中点法 few-shot + docs 用例 291/292（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "定积分/黎曼/梯形法"经 grep 在 2D 正文 0 次独立例题；承接第一百一十五轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"夹逼定理与单调有界定理"、"空间向量与立体几何综合（法向量/二面角，2D 平面向量已由例131 覆盖，3D 归另一任务）"等空白点；避开例4/15/16/21/25/30/34/37/46/50/82/87/101~139 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例139 中左和矩形/梯形/右和顶边三层叠色在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百一十六轮追加）
- 例139（用例 291/292）：协议无 integral/riemann/trapezoid op、verify 无 kind:integral/area/riemann；靠 function/point/segment/polygon/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，别编 op/kind。
- evaluate 全用纯算术常量式（"1+2+5"、"3*3*3/3+3"、"12.5-12"、"17-8"），不写 ∫()/sum()/"pi"/"π"/滑动条名；误差带符号；左和高 f(x_{i−1})、右和高 f(x_i)、中点高 f(x_i+Δx/2)、梯形割线连曲线采样点；∫₀³(x²+1)dx=12（别漏 ∫1dx=3）。
- 数值全经 Python math 核算 + executor 同款 evalExprAt（Node 22）复核 28 项 evaluate、22 项 distance 与 74 项关系/角度断言（共 124 项 verify）全对：L₃=8、M₃=11.75、∫=12、T₃=12.5、R₃=17、R₃−L₃=9、T₃−M₃=0.75；174 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 293（第一百一十七轮 · 例140 · 夹逼定理与单调有界定理：x²sin(1/x)→0 与 a_n=2−1/n→2）
- 自然语言：用图说明夹逼定理与单调有界定理：x²sin(1/x) 在 x→0 时的极限，以及数列 a_n=2−1/n 的单调性与极限。
- 期望行为：
  - 先读状态→规划：左半区 −x² ≤ x²sin(1/x) ≤ x²，x→0 时 ±x²→0 ⇒ 极限 0；取 x₁=0.6366(≈2/π)、x₂=0.3183(≈1/π)、x₃=0.2122(≈2/3π)、x₄=0.1592(≈1/2π)、x₅=0.1273(≈2/5π) 使 sin(1/x)=+1/0/−1/0/+1，故 M1=U1=0.4053、M2=0、M3=L3=−0.0450、M4=0、M5=U5=0.0162，上下界 b_i=x_i²=0.4053/0.1013/0.0450/0.0253/0.0162 单调递减，夹逼竖宽 2b_i=0.8106/0.2026/0.0900/0.0507/0.0324→0。右半区 a_n=2−1/n（n=1..8）得 1/1.5/1.6667/1.75/1.8/1.8333/1.8571/1.875，增量 a_{n+1}−a_n=1/[n(n+1)]=0.5/0.1667/0.0833/0.05/0.0333/0.0238/0.0179>0（严格递增），a_n<2 恒成立，上界间隙 2−a_n=1/n=1/…/0.125→0 ⇒ 单调有界必收敛且极限 2；横坐标取 x=n+2（n=1..8 → x=3..10）以免与夹逼区重叠。
  - 命令序列：`function fUp "x^2" [0.05,1.05]` + `fMid "x^2*sin(1/x)" [0.08,1.05]` + `fLo "-x^2" [0.05,1.05]` + `fSeq "2-1/x" [2.5,10.5]` → `point O/A1 + U1..U5/M1..M5/L1..L5 + pLimL/pLimR/pLoL/pLoR + Q1..Q8/T1..T8/R1..R7 共 44 个` → `segment limAxis/g1..g5（夹逼竖段）/u1..u8（上界间隙）/h1..h7（水平步长）/d1..d7（竖直增量）/t1..t7（递增折线）共 35 段` → `line lim2(y=2)/lo1(y=1) 共 2 条` → `style×8 分层配色` → verify evaluate×52（"0.6366^2"=0.4053、"2*0.4053"=0.8106、"0.8106-0.0324"=0.7782、"2-1/8"=1.875、"1/(7*8)"=0.0179、"1.875-1.8571"=0.0179、"2-1.875"=0.125 等）→ verify distance×37（夹逼竖宽 0.8106/0.2026/0.0900/0.0507/0.0324、上界间隙 1→0.125=1/n、水平步长 1、递增高度 0.5→0.0179）→ verify online×105 → verify collinear×7 → verify perpendicular×20 → verify parallel×13 → verify angle×9（夹逼竖段 ⟂ 极限轴与递增直角步长 90°）→ inspect 回读 85 个 id。
  - 注意：evaluate 全用纯算术常量式，不写 sin()/abs()/"pi"/"π"/滑动条名；坐标写数值不写表达式，先创建后引用；点落 function 曲线由 evaluate 核函数值，不写 online(...,fUp/fMid/fLo/fSeq)（online 只认 line/segment/ray/xaxis/yaxis 或三点式）；M1=U1、M3=L3、M5=U5 坐标重合，collinear 自动取前两个相异点作基准。
- 判定要点：协议无 squeeze/monotonic op、verify 无 kind:limit/squeeze/bounded，靠 function/point/segment/line/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，不编 op/kind；"夹逼靠上下界宽度 2x²→0、单调有界靠上界间隙 1/n→0"是两个判别法的核心闭环；上界 2 永不可达（a_n<2 严格），别把上界当极限值写进点坐标。

## 用例 294（第一百一十七轮 · 例140 变式 · 换夹逼函数/数列 / 只画一个判别法或改递减有下界 / 快照上改）
- 自然语言变式：①换夹逼函数或数列；②只画夹逼区/单调有界区，或换成单调递减有下界；③已有图快照上改采样点或项数。
- 期望行为：
  - 变式 A（换函数/数列）：如 sin(x)/x 在 x→0 被 cos x≤sin(x)/x≤1 夹逼（按 cos 采样点重算上下界与 f 值并同步改 evaluate）；或 a_n=3−2/n 递增有上界 3（a₁=1/…/a₈=2.75，增量 2/[n(n+1)]，上界间隙 2/n），同步改所有 point 坐标、function 表达式与 evaluate 常量式，别照抄 2−1/n 与 1.875。
  - 变式 B（只画一个判别法 / 递减有下界）：只画夹逼区（去 Q/T/R 与 u/h/d/t 及 lim2/lo1）或只画单调有界区（去 fUp/fMid/fLo 与 U/M/L/g）；单调递减有下界如 b_n=1+1/n 改为下界 y=1、下界间隙 b_n−1=1/n 且增量 −1/[n(n+1)]<0，别照抄"严格递增"与上界 2。
  - 变式 C（快照上改）：先 inspect 回读 fUp/fMid/fSeq 与 U_i/M_i/L_i/Q_i/T_i 坐标；改采样点或项数时同步 move 相关点与竖段端点，或 remove 旧段后按同名 id 重建，只补偏差 verify，不 clear 整板。
- 判定要点：与例115（二分法求零点）、例138（ε–δ 定义）、例139（定积分近似）方向不同；夹逼的两条包络曲线不要求各自单调，只要同趋于同一极限且 f 始终夹在中间；单调有界定理只保证「收敛」，极限值需另由上界间隙→0 等条件确定。

## TODO 交接更新（2026-12-28 第一百一十七轮）
1. [本轮已完成] 例140 夹逼定理与单调有界定理 few-shot + docs 用例 293/294（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "夹逼/单调有界"经 grep 在 2D 正文 0 次独立例题；承接第一百一十六轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"空间向量与立体几何综合（法向量/二面角，2D 平面向量已由例131 覆盖，3D 归另一任务）"、"导数与函数零点个数/极值点偏移"、"数列递推与特征方程"等空白点；避开例4/15/16/21/25/30/34/37/46/50/82/87/101~140 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例140 中左半区三条振荡/包络曲线与右半区阶梯折线在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百一十七轮追加）
- 例140（用例 293/294）：协议无 squeeze/monotonic op、verify 无 kind:limit/squeeze/bounded；靠 function/point/segment/line/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，别编 op/kind。
- evaluate 全用纯算术常量式（"0.6366^2"、"2*0.4053"、"2-1/8"、"1/(7*8)"），不写 sin()/abs()/"pi"/"π"/滑动条名；x_i 是使 sin(1/x)=±1/0 的近似采样点，其 y 坐标由三角函数预计算后写成数值；上界 2 不可达（a_n<2）。
- 数值全经 Python math 核算 + executor 同款 evalExprAt（Node 22）复核 52 项 evaluate、37 项 distance 与 154 项关系/角度断言（共 243 项 verify）全对：夹逼竖宽 0.8106→0.0324、a₁=1→a₈=1.875、上界间隙 1→0.125、增量 0.5→0.0179、直角步长 90°；337 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 295（第一百一十八轮 · 例141 · 二阶常系数线性递推与特征方程：a₀=1、a₁=0、a_{n+2}=0.5a_{n+1}+0.5a_n）
- 自然语言：已知数列 a₀=1、a₁=0 且 a_{n+2}=0.5a_{n+1}+0.5a_n，求特征方程、通项公式与前 9 项，并用图验证其振荡收敛到极限 L=1/3。
- 期望行为：
  - 先读状态→规划：特征方程 2r²−r−1=0 ⇒ r₁=1、r₂=−1/2（韦达 r₁+r₂=0.5、r₁r₂=−0.5）；设 a_n=c₁+c₂·(−1/2)ⁿ，由 a₀=1、a₁=0 得 c₁=1/3、c₂=2/3 ⇒ a_n=1/3+(2/3)(−1/2)ⁿ；前 9 项 1/0/0.5/0.25/0.375/0.3125/0.34375/0.328125/0.3359375（分数 1/0/1/2/1/4/3/8/5/16/11/32/21/64/43/128）；差分 d_n=(−1)^{n+1}(1/2)ⁿ=−1/+0.5/−0.25/+0.125/−0.0625/+0.03125/−0.015625/+0.0078125 交替变号且 |d_n|=(1/2)ⁿ 逐次减半；上下包络 u_n=1/3+(2/3)(1/2)ⁿ、l_n=1/3−(2/3)(1/2)ⁿ，宽 (4/3)(1/2)ⁿ 从 1.3333333 缩到 0.0052083 ⇒ 振荡收敛 L=1/3≈0.3333333；横坐标取 x=n+1（n=0..8 → x=1..9）与包络函数 y=1/3±(2/3)·0.5^(x−1) 对齐。
  - 命令序列：`function envUp/envLo` → `point limA/limB/C + P0..P8 + U0..U8 + L0..L8 + Q0..Q7 共 38 个` → `line limLine` → `segment e0..e8（包络竖段）+ h0..h7（水平步长）+ d0..d7（竖直增量）+ t0..t7（序列折线）共 33 段` → `style×6 分层配色` → verify evaluate×50（特征根残差/韦达/c₁c₂/递推 7 条/通项 9 条/差分 8 条/|d_n|=(1/2)ⁿ 8 条/包络宽 (4/3)(1/2)ⁿ 9 条/极限 L=1/3）→ distance×27（包络竖宽、水平步长 1、竖直增量 (1/2)^i、|P₈C|=1/384≈0.0026042）→ online×62 → collinear×10 → perpendicular×16 → parallel×17 → angle×8（递推直角步长 90°）→ inspect 回读 74 个 id。
  - 注意：evaluate 全用纯算术常量式（"0.5*0+0.5*1"、"1/3+1/24"、"0.5^5"、"1/3"），不写 (-0.5)^n 的 n 变量/abs()/sqrt()/"pi"/"π"/滑动条名；坐标写数值不写表达式、先创建后引用、离散点 fixed:true；P_i 与 U_i/L_i 用完全相同的 7 位小数字符串（偶数 n 取上包络、奇数 n 取下包络）；online 第二项只认 line/segment/ray/xaxis/yaxis，不填 function id envUp/envLo；极限锚点 C=(9,0.3333333) 与 P₈ 同横坐标。
- 判定要点：协议无 recurrence/characteristic/binet op、verify 无 kind:recurrence/characteristic/limit，靠 function/point/line/segment/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，不编 op/kind；"特征根 r₂=−1/2 带负号 ⇒ 交替振荡、|r₂|<1 ⇒ 包络收敛"是核心闭环，别把包络宽 (4/3)(1/2)ⁿ 与差分 |d_n|=(1/2)ⁿ 混用。

## 用例 296（第一百一十八轮 · 例141 变式 · 换特征根与初值 / 只画递推锯齿或包络收敛 / 快照上改）
- 自然语言变式：①换特征根与初值；②只画递推锯齿或只画包络收敛；③已有图快照上改。
- 期望行为：
  - 变式 A（换特征根与初值）：如 a_{n+2}=1.5a_{n+1}−0.5a_n（r₁=1、r₂=0.5，a₀=0、a₁=1 ⇒ a_n=2−2·0.5ⁿ 单调收敛到 2，包络宽 4·0.5ⁿ），同步改所有 point 坐标、function 包络与 evaluate 常量式；若重根 r₁=r₂=1，通项须加 n·1ⁿ（a_n=c₁+c₂n），别照抄两不等实根通项。
  - 变式 B（只画递推锯齿 / 只画包络收敛）：只画 P/Q、h/d、t 与递推/差分 evaluate，或只画 U/L、e、envUp/envLo 与包络宽 evaluate，去掉无关图元与 verify，避免悬空引用。
  - 变式 C（快照上改）：先 inspect 回读 P0..P8/U0..U8/L0..L8/C 与 envUp/envLo；改初值或递推系数时同步重算 a_n、c₁/c₂、包络与所有坐标，move 相关点或 remove 旧段后按同名 id 重建，只补偏差 verify，不 clear 整板。
- 判定要点：与例118（等差/等比/斐波那契递推图象初阶）、例140（夹逼/单调有界）方向不同；本例以"解特征方程→待定系数→闭式通项→交替振荡包络收敛"为主线，|r₂|<1 决定收敛、r₂<0 决定交替变号。

## TODO 交接更新（2026-12-28 第一百一十八轮）
1. [本轮已完成] 例141 二阶常系数线性递推与特征方程 few-shot + docs 用例 295/296（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "特征方程/特征根/极值点偏移"经 grep 在 2D 正文 0 次独立例题；承接第一百一十七轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"导数与极值点偏移（f(x)=x−ln x 或 xe^(−x) 两交点 x₁+x₂>2a）"、"空间向量与立体几何综合（法向量/二面角，2D 平面向量已由例131 覆盖，3D 归另一任务）"等空白点；避开例4/15/16/21/25/30/34/37/46/50/82/87/101~141 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例141 中上下包络曲线、交替锯齿直角步长与极限线在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百一十八轮追加）
- 例141（用例 295/296）：协议无 recurrence/characteristic/binet op、verify 无 kind:recurrence/characteristic/limit；靠 function/point/line/segment/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，别编 op/kind。
- evaluate 全用纯算术常量式（"0.5*0+0.5*1"、"1/3+1/24"、"0.5^5"、"1/3"），不写 (-0.5)^n 的 n 变量、abs()/sqrt()/"pi"/"π"/滑动条名；executor evalExprAt 把 ^→**；包络点坐标写 7 位小数（1/3≈0.3333333），P_i 与 U_i/L_i 坐标字符串保持一致。
- 数值全经 Python fractions 核算 + executor 同款 evalExprAt（Node 22）复核 50 项 evaluate、27 项 distance 与 113 项关系/角度断言（共 190 项 verify）全对：特征根残差 0、递推 7 条、通项 9 条、|d_n|=(1/2)ⁿ 8 条、包络宽 1.3333333→0.0052083、|P₈C|=1/384≈0.0026042、直角步长 90°；271 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 297（第一百一十九轮 · 例142 · 导数与极值点偏移：f(x)=x−ln x，x₁<1<x₂ 且 f(x₁)=f(x₂) ⇒ x₁+x₂>2）
- 自然语言：设 f(x)=x−ln x，直线 y=c 与 f(x) 图象交于两点 x₁<1<x₂，证明 x₁+x₂>2，并用图取三组水平线验证。
- 期望行为：
  - 先读状态→规划：f′(x)=1−1/x，0<x<1 递减、x>1 递增，a=1 为唯一极小值点 f(1)=1；令 t=1−x₁∈(0,1)、对称点 x₁′=2−x₁=1+t，构造 g(t)=f(1+t)−f(1−t)=2t+ln((1−t)/(1+t))，g′(t)=2−1/(1+t)−1/(1−t)=−2t²/(1−t²)<0 且 g(0)=0 ⇒ g(t)<0 ⇒ f(2−x₁)<f(x₁)=f(x₂)，由 f 在 (1,∞) 严格递增得 x₂>2−x₁ ⇒ x₁+x₂>2a=2；三组数值 t=0.2/0.5/0.7：x₁=0.8/0.5/0.3、x₁′=1.2/1.5/1.7、c=1.0231436/1.1931472/1.5039728、x₂=1.2308422/1.7564312/2.3645683、g(t)=−0.0054651/−0.0986123/−0.3346011、偏移差 Δ=x₂−x₁′=x₁+x₂−2=0.0308422/0.2564312/0.6645683。
  - 命令序列：`function f:"x-ln(x)" 与 fRef:"2-x-ln(2-x)"（关于 x=1 镜像）` → `point O/A(1,1)/U(1,0) + 每组 P_i(x₁,c)/Q_i(x₂,c)/R_i(x₁′,c)/B_i(x₁′,f(x₁′))/S_i(x₁′,0)/M_i(1,c) 共 21 个` → `line sym + h1..h3 共 4 条` → `segment gap_i(B_i→R_i)+off_i(R_i→Q_i)+sym_i(P_i→R_i)+drop_i(S_i→B_i) 共 12 段` → `style×7 分层配色` → verify evaluate×32（f′(1)=0、f′(0.8)<0、f′(1.2)>0、g(0)=0、g′(0)=0 + 每组 f(x₁)=f(x₂)=c、fRef(x₁′)=c、f(x₁′)、g(t)<0、g′(t)<0、Δ=x₂−x₁′=x₁+x₂−2>0、c−f(x₁′)=−g(t)>0）→ distance×14（竖差 |B_iR_i|、偏移差 |R_iQ_i|、对称跨距 |P_iR_i|=2t、竖投影 |S_iB_i|、|AU|=|OU|=1）→ online×29 → collinear×9 → perpendicular×15 → parallel×11 → angle×6 → inspect 回读 39 个 id。
  - 注意：evaluate 全用纯算术常量式（"0.8+0.2231436"、"1+0.5-0.4054651"、"1.2308422-1.2"），不写 ln()/abs()/sqrt()/"pi"/"π"/滑动条名；function 的 expr 可写小写 ln(x) 且 from 从 0.15 起、fRef 的 to 取 1.99 避开自变量 ≤0；坐标写数值不写表达式、先创建后引用；online 第二项只认 line/segment/ray/xaxis/yaxis，不填 function id f/fRef；R_i 在镜像 fRef 上、B_i 在原曲线 f 上，两者同横坐标 x₁′。
- 判定要点：协议无 derivative/extremumShift op、verify 无 kind:extremum/shift/derivative，靠 function/point/line/segment/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，不编 op/kind；"对称化差函数 g(t)=f(1+t)−f(1−t)、g′(t)<0、g(0)=0 ⇒ g(t)<0 ⇒ 偏移差 Δ>0"是核心闭环，别把 g(t) 符号或镜像自变量写反。

## 用例 298（第一百一十九轮 · 例142 变式 · 换函数与极值点 / 只画一条水平线或差函数 / 快照上改）
- 自然语言变式：①换函数与极值点 a；②只画一条水平线或只画对称差函数 g(t)；③已有图快照上改。
- 期望行为：
  - 变式 A（换函数与极值点）：如 f(x)=x−2ln x（a=2）或 f(x)=x+e^(−x)（a=0），须重算 g(t)/g′(t) 与全部坐标、evaluate 常量式；f(x)=x² 为对称函数 g(t)≡0、无偏移，不可当极值点偏移例。
  - 变式 B（只画一条水平线 / 只画差函数）：只留第 2 组 h2/P2/Q2/R2/B2/S2/M2 及对应 verify，或只画 g(t)=2t+ln((1−t)/(1+t)) 与 t 轴并用 evaluate 核 g(t)<0，去掉无关图元，避免悬空引用。
  - 变式 C（快照上改）：先 inspect 回读 f/fRef/P1..P3/Q1..Q3/R1..R3/B1..B3/S1..S3/M1..M3 与 sym/h1..h3；改水平线高度或极值点时同步重算 x₁/x₂/x₁′/ln 值与所有坐标，move 相关点或 remove 旧段后按同名 id 重建，只补偏差 verify，不 clear 整板。
- 判定要点：与例135（e^x≥x+1 恒成立）、例138（ε–δ 窗口）、例141（二阶递推）方向不同；本例以"对称化构造→g′<0→单调性推出 x₁+x₂>2a"为主线，偏移差随 t 增大而增大（0.0308422→0.6645683）。

## TODO 交接更新（2026-12-29 第一百一十九轮）
1. [本轮已完成] 例142 导数与极值点偏移 few-shot + docs 用例 297/298（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "极值点偏移"经 grep 在 2D 正文 0 次独立例题；承接第一百一十八轮 TODO 交接项 3。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"导数与函数零点个数（含参讨论/单调区间/二分）"、"空间向量与立体几何综合（法向量/二面角，2D 平面向量已由例131 覆盖，3D 归另一任务）"等空白点；避开例4/15/16/21/25/30/34/37/46/50/82/87/101~142 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例142 中 f 与镜像 fRef、三组水平线及偏移差竖差在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百一十九轮追加）
- 例142（用例 297/298）：协议无 derivative/extremumShift op、verify 无 kind:extremum/shift/derivative；靠 function/point/line/segment/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，别编 op/kind。
- evaluate 全用纯算术常量式（"0.8+0.2231436"、"1+0.5-0.4054651"、"1.2308422-1.2"），不写 ln()/abs()/sqrt()/"pi"/"π"/滑动条名；executor evalExprAt 把 ^→**；ln 值预计算成 7 位小数常量，fRef(x)=2−x−ln(2−x) 定义域须 x<2。
- 数值全经 Python math 二分核算 + executor 同款 evalExprAt（Node 22）复核 32 项 evaluate、14 项 distance 与 70 项关系/角度断言（共 116 项 verify）全对：g(t)=−0.0054651/−0.0986123/−0.3346011<0、Δ=x₁+x₂−2=0.0308422/0.2564312/0.6645683>0、竖差 c−f(x₁′)=0.0054651/0.0986123/0.3346011、直角步长 90°；163 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 299（第一百二十轮 · 例143 · 裂项相消求和（望远镜法）：aₙ=1/[n(n+1)]=1/n−1/(n+1)，S₆=6/7≈0.8571429）
- 自然语言：用裂项相消法求 aₙ=1/[n(n+1)] 的前 6 项和 S₆，并用图展示抵消过程与 Sₙ 趋近 1 的过程。
- 期望行为：
  - 先读状态→规划：aₙ=1/[n(n+1)]=1/n−1/(n+1) ⇒ Sₙ=(1−1/2)+(1/2−1/3)+…+(1/n−1/(n+1))=1−1/(n+1)=n/(n+1)；N=6 时 a₁..a₆=0.5/0.1666667/0.0833333/0.05/0.0333333/0.0238095，S₁..S₆=0.5/0.6666667/0.75/0.8/0.8333333/0.8571429=6/7，极限缺口 1−S₆=1/7≈0.1428571；左区把 +1/n 放在 x=n−1 上方、−1/(n+1) 放在 x=n 下方，x=1..5 处同位 +1/(n+1) 与 −1/(n+1) 等长反向抵消，仅剩 x=0 的 +1 与 x=6 的 −1/7；右区 x=8..14 画 S(x)=(x−8)/(x−7)、Q_n=(8+n,Sₙ)、极限线 y=1 与缺口 1−Sₙ=1/(n+1)（恰等于左区未消尾项）。
  - 命令序列：`function S:"(x-8)/(x-7)"` → `point O/T0 + Z1..Z6 + Up1..Up5 + Dn1..Dn6 + B0 + B1..B6 + Tlim0/Tlim6 + Q1..Q6 + G1..G6 + H2..H6 共 45 个` → `line lim` → `segment up0..up5 + dn1..dn6 + gap1..gap6 + h1..h6 + v1..v6 共 30 段` → `style×6 分层配色` → verify evaluate×41（裂项恒等残差 6、Sₙ=1−1/(n+1) 6、递推 Sₙ₋₁+aₙ=Sₙ 6、极限缺口 6、x=n 同位正负等长 5、右区竖增量=aₙ 6、S(x) 取值 6）→ distance×30（|OT₀|=1、|Z₆Dn₆|=0.1428571、配对 |Z_nUp_n|=|Z_nDn_n|=1/(n+1)、缺口 |QnGn|=1/(n+1)、水平步长 1、竖增量 aₙ）→ online×23 → collinear×13 → perpendicular×13 → parallel×20 → angle×13 → inspect 回读 77 个 id。
  - 注意：evaluate 全用纯算术常量式（"1/6-(1/2-1/3)"=0、"1-1/7"=0.8571429、"0.8333333+1/42"=0.8571429），不写 Σ()/sum()/ln()/abs()/sqrt()/"pi"/"π"/滑动条名；坐标写数值不写表达式、先创建后引用、离散点 fixed:true；online 第二项只认 line/segment/ray/xaxis/yaxis，不填 function id S，Qn 在 S 上靠 evaluate 核；竖直段端点按 7 位小数字符串写齐（如 Up2/Dn2 都用 0.3333333 / −0.3333333），确保同位等长。
- 判定要点：协议无 telescope/sum/partialSum op、verify 无 kind:sum/telescope/limit，靠 function/point/line/segment/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，不编 op/kind；"同位抵消→仅剩首尾 1−1/(N+1)→极限缺口=未消尾项"是核心闭环，别把 +1/n 与 −1/(n+1) 横坐标错位一格。

## 用例 300（第一百二十轮 · 例143 变式 · 换裂项形式与项数 / 只画抵消或部分和 / 快照上改）
- 自然语言变式：①换裂项形式与项数；②只画左区抵消或只画右区部分和；③已有图快照上改。
- 期望行为：
  - 变式 A（换裂项形式与项数）：如 aₙ=1/[(2n−1)(2n+1)]=(1/2)[1/(2n−1)−1/(2n+1)] ⇒ Sₙ=n/(2n+1)（首尾剩 +1 与 −1/(2N+1)，系数 1/2），或 aₙ=1/[n(n+2)]=(1/2)(1/n−1/(n+2)) ⇒ Sₙ=(1/2)(3/2−1/(N+1)−1/(N+2)) 留两项尾项，不再只留一项；改 N 时同步重算全部坐标、Sₙ、缺口与 evaluate 常量式，别照抄 1−1/7=6/7。
  - 变式 B（只画左区抵消 / 只画右区部分和）：只留 O/T0/Z*/Up*/Dn*/up*/dn* 与裂项恒等/配对距离 evaluate，或只留 S/B*/Q*/G*/H*/gap*/h*/v*/lim 与闭式/极限缺口 evaluate，去掉无关图元与 verify，避免悬空引用。
  - 变式 C（快照上改）：先 inspect 回读 S/O/T0/Z1..Z6/Up1..Up5/Dn1..Dn6/Q1..Q6/G1..G6/H2..H6 与 up*/dn*/gap*/h*/v*/lim；改 N 或通项分母时同步 move 对应点或 remove 旧段后按同名 id 重建，只补偏差 verify，不 clear 整板。
- 判定要点：与例118（等差/等比/斐波那契通项图象）、例140（夹逼/单调有界中 1/[n(n+1)] 仅作增量）、例141（二阶递推振荡包络）方向不同；本例以"裂项→同位等长相消→首尾剩余→部分和闭式→缺口=尾项"为主线。

## TODO 交接更新（2026-12-29 第一百二十轮）
1. [本轮已完成] 例143 裂项相消求和（望远镜法）few-shot + docs 用例 299/300（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "裂项相消/错位相减"经 grep 在 2D 正文 0 次独立例题；上一轮 TODO 候选"导数与函数零点个数"已由例115/123/128 覆盖，避免重复劳动。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"错位相减求和（aₙ=n·q^(n−1) 与 Sₙ=(1−(n+1)qⁿ+nq^(n+1))/(1−q)²）"、"椭圆焦点弦与焦半径（含通径/焦点三角形）"等空白点；避开例4/15/16/21/25/30/34/37/46/50/82/87/101~143 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例143 中左区同位抵消竖段与右区部分和直角步长在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百二十轮追加）
- 例143（用例 299/300）：协议无 telescope/sum/partialSum op、verify 无 kind:sum/telescope/limit；靠 function/point/line/segment/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，别编 op/kind。
- evaluate 全用纯算术常量式（"1/6-(1/2-1/3)"、"1-1/7"、"0.8333333+1/42"），不写 Σ()/sum()/"pi"/"π"/滑动条名；executor evalExprAt 把 ^→**；online 第二项不认 function id S。
- 数值全经 Python fractions 核算 + executor 同款 evalExprAt（Node 22）复核 41 项 evaluate、30 项 distance 与 82 项关系/角度断言（共 153 项 verify）全对：S₆=1−1/7=6/7≈0.8571429、|OT₀|=1、|Z₆Dn₆|=|Q₆G₆|=1/7≈0.1428571、直角步长 90°；237 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 301（第一百二十一轮 · 例144 · 椭圆焦点弦与焦半径：x²/25+y²/16=1，a=5,b=4,c=3,e=0.6，通径 6.4 最短，60° 焦点弦 640/91≈7.0329670，焦半径和 2a=10，焦点三角形周长 2a+2c=16，第二定义比值 e=0.6）
- 自然语言：画椭圆 x²/25+y²/16=1 的两焦点与准线，过左焦点画通径和一条 60° 焦点弦，并验证焦半径、焦点三角形与离心率。
- 期望行为：
  - 先读状态→规划：a=5,b=4,c=3 ⇒ e=c/a=3/5=0.6、p=b²/a=3.2、焦点 F1(−3,0)/F2(3,0)、准线 x=±a²/c=±25/3≈±8.3333333；用 `conic foci+sum=10` 让执行器换算出 b=4（先建 F1/F2 再建 conic）；过 F1 的通径 U1(−3,3.2)/U2(−3,−3.2) 长 2b²/a=6.4；以 F1 为极点 r=p/(1−e·cosφ)，取 φ=60°/240° 得 r=32/7≈4.5714286、r′=32/13≈2.4615385，P=(−0.7142857,3.9589733)、Q=(−4.2307692,−2.1317548)，斜焦点弦 |PQ|=640/91≈7.0329670>6.4 印证通径最短；|F1P|=a+e·x_P=32/7、|F2P|=a−e·x_P=38/7、和为 2a=10，焦点三角形周长恒 2a+2c=16、面积 c|y|；P 到左准线垂足 HP(−8.3333333,3.9589733)，|PH_P|=160/21≈7.6190476，|F1P|/|PH_P|=0.6=e；B1 到左准线垂足 HB(−8.3333333,4)，5/(25/3)=0.6=e。
  - 命令序列：`point F1/F2` → `conic e1(type=ellipse,foci=[F1,F2],sum=10)` → `point 其余 15 个（O/A1/A2/B1/B2/U1/U2/P/Q/DL0/DL1/DR0/DR1/HP/HB）` → `line maj/d1/d2` → `segment 14 段（axis/minor/latus/chord/triU1/triU2/triP1/triP2/triQ1/triQ2/triB1/triB2/dropP/dropB）` → `angle×3（angLatus/angChord/angDrop）` → `style×8` → verify evaluate×24（离心率/半通径/准线/通径与斜弦长/四点椭圆方程残差/焦半径公式 a±ex/焦半径和 2a/焦点三角形周长 16 与面积 c|y|/第二定义比值 e=0.6/倾角 tan60°）→ distance×17 → online×9 → collinear×4 → perpendicular×4 → parallel×3 → angle×3 → inspect 回读 38 个 id。
  - 注意：evaluate 全用纯算术常量式（"32/7+32/13"、"5+0.6*(-0.7142857)"、"(32/7)/(160/21)"），不写 sqrt()/abs()/"pi"/"π"/滑动条名；坐标数值化并 7 位小数写齐（P 与 chord/dropP/HP 同 y=3.9589733），先创建后引用；online 第二项只认 line/segment/ray/xaxis/yaxis，不填 conic id e1；sum=2a 必须严格大于 |F1F2|=2c。
- 判定要点：协议无 focusChord/focalRadius/latusRectum op、verify 无 kind:focus/latus/directrix，靠 conic/point/line/segment/angle/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，不编 op/kind；"通径 2b²/a 最短 + 焦半径 a±ex 和为 2a + 焦点三角形周长 2a+2c 与面积 c|y| + 准线比 e"是核心闭环，别把准线 x=±a²/c 写成 ±a/c，别把 P/Q 焦点弦端点放到过 F2 的直线上。

## 用例 302（第一百二十一轮 · 例144 变式 · 换椭圆与倾角 / 只画通径或单一焦点三角形 / 快照上改）
- 自然语言变式：①换椭圆参数与焦点弦倾角；②只画通径或只画一条 60° 焦点三角形；③已有图快照上改。
- 期望行为：
  - 变式 A（换椭圆与倾角）：如 x²/25+y²/9=1（a=5,b=3,c=4,e=0.8,p=9/5=1.8，通径 18/5=3.6，准线 ±25/4=±6.25）或倾角 45°，须重算 conic sum=2a、焦点 ±c、准线 ±a²/c、极点 r=p/(1−e·cosφ) 与 P/Q 坐标、evaluate/distance 常量式，别照抄 3/5 与 6.4。
  - 变式 B（只画通径 / 只画一条焦点三角形）：只留 F1/F2/e1/U1/U2/latus/triU1/triU2/angLatus 与通径/焦半径/周长 verify，或只留 F1/F2/e1/P/Q/chord/triP1/triP2/dropP/HP/d1/angChord/angDrop 与斜弦长/焦半径和/面积/第二定义 verify，去掉无关图元与 verify，避免悬空引用。
  - 变式 C（快照上改）：先 inspect 回读 e1/F1/F2/P/Q/U1/U2/d1/HP/chord/dropP；改倾角或 a/b 时同步 move 对应点或按例31 remove 旧段后按同名 id 重建，只补偏差 verify，不 clear 整板。
- 判定要点：与例23（椭圆第一定义）、例25（圆锥曲线第二定义统一换算）、例24（双曲线）方向不同；本例以"焦点弦→通径最短→焦半径 a±ex→焦点三角形→准线比 e"为主线。

## TODO 交接更新（2026-12-30 第一百二十一轮）
1. [本轮已完成] 例144 椭圆焦点弦与焦半径 few-shot + docs 用例 301/302（纯提示词两文件纯追加、0 删除行，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "焦点弦/焦半径/通径/焦点三角形"经 grep 在 2D 正文 0 次独立例题；承接第一百二十轮 TODO 交接项。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"错位相减求和（aₙ=n·q^(n−1)，q=1/2 部分和闭式，与例143 望远镜法区分）"、"三点共线/共圆的充分必要条件与向量共线证法"等空白点；避开例4/15/16/21/23~25/30/34/37/46/50/82/87/101~144 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例144 中 conic 椭圆、通径/60° 焦点弦、准线垂距与三个角标记在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百二十一轮追加）
- 例144（用例 301/302）：协议无 focusChord/focalRadius/latusRectum op、verify 无 kind:focus/latus/directrix；靠 conic/point/line/segment/angle/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，别编 op/kind。
- evaluate 全用纯算术常量式（"32/7+32/13"、"5+0.6*(-0.7142857)"、"(32/7)/(160/21)"），不写 sqrt()/abs()/"pi"/"π"/滑动条名；executor evalExprAt 把 ^→**；online 第二项不认 conic id e1。
- 数值全经 Python fractions 核算 + executor 同款 conicSpec / evalExprAt（Node 22）复核 24 项 evaluate、17 项 distance 与 23 项关系/角度断言（共 64 项 verify）全对：通径 6.4 < 斜弦 640/91≈7.0329670、焦半径和 10、焦点三角形周长 16、第二定义比值 0.6、∠U1F1A1=∠PH_PDL0=90°、∠PF1O=60°；111 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 303（第一百二十二轮 · 例145 · 错位相减求和：aₙ=n·(1/2)^(n−1)，q=1/2，Sₙ=4−(n+2)/2^(n−1)，S₆=3.75，Σq^(k−1)=1.96875，尾项 6/64=0.09375，(1−q)S₆=qS₆=1.875，极限 4，缺口 4−S₆=0.25）
- 自然语言：用错位相减法画 aₙ=n·(1/2)^(n−1) 前 6 项与部分和 Sₙ，验证错位消去的残差、S₆ 闭式和极限 4。
- 期望行为：
  - 先读状态→规划：q=1/2，aₖ=k/2^(k−1)=1/1/0.75/0.5/0.3125/0.1875；错位一格 q·aₖ₋₁=(k−1)/2^(k−1)=0.5/0.5/0.375/0.25/0.15625，同列相减 aₖ−q·aₖ₋₁=q^(k−1)=1/2^(k−1)=1/0.5/0.25/0.125/0.0625/0.03125（等比和 2(1−1/64)=1.96875），x=7 补尾段 −q·a₆=−6/64=−0.09375 ⇒ (1−q)S₆=1.96875−0.09375=1.875=q·S₆；通用闭式 Sₙ=[1−(n+1)qⁿ+nqⁿ⁺¹]/(1−q)²=4−(n+2)/2^(n−1)，S₁..S₆=1/2/2.75/3.25/3.5625/3.75，极限 4，缺口 4−Sₙ=(n+2)/2^(n−1)=3/2/1.25/0.75/0.4375/0.25；连续延拓 fS(x)=4−(x−6)/2^(x−9) 在 x=9/14 与 S₁/S₆ 一致。
  - 命令序列：`point O/B1..B7/T1..T6/M1..M6/T7` → `line base` → `segment up1..up6(BₖTₖ=aₖ)/dn2..dn6(TₖMₖ=q·aₖ₋₁)/rem2..rem6(BₖMₖ=q^(k−1))/tail(B7T7=−q·a₆)` → `point Q0..Q6/C1..C6/G1..G6/L0/L1` → `line lim(y=4)` → `function fS(expr="4-(x-6)/2^(x-9)",from=8.8,to=14.2)` → `segment h1..h6/v1..v6/gap1..gap6` → `style×8` → verify evaluate×35（aₖ/Sₙ 逐项与闭式/残差等比和/尾项/(1−q)S₆=qS₆/各列错位差/极限缺口/延拓取值）→ distance×23 → perpendicular×11 → parallel×9 → collinear×8 → online×6 → angle×2 → inspect 回读 80 个 id。
  - 注意：错位一格是「Sₙ 与 qSₙ 横向错 1 列」，第 k 列下折段必须是 q·aₖ₋₁=(k−1)q^(k−1) 而非 q·aₖ；x=n+1 必须补 −n·qⁿ 尾段，否则 (1−q)S₆ 少减 0.09375；evaluate 全用纯算术常量式（"1+2/2+3/4+4/8+5/16+6/32"、"4-(6+2)/2^5"、"1.96875-0.09375"），不写 Σ()/sum()/"pi"/"π"/滑动条名；先创建后引用、坐标数值化；online 第二项不认 function id fS。
- 判定要点：协议无 misalignedSubtraction/arithmeticoGeometric op、verify 无 kind:sum/series/limit，靠 point/line/segment/function/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，不编 op/kind；与例143 裂项相消（同位等长正负抵消、首尾剩余）方向不同，本例闭环是"错位一格→同列相减→等比残差+尾项→闭式→极限缺口"。

## 用例 304（第一百二十二轮 · 例145 变式 · 换公比与项数 / 只画错位消去或只画部分和 / 快照上改）
- 自然语言变式：①换公比 q 与项数 n；②只画错位消去或只画部分和阶梯；③已有图快照上改。
- 期望行为：
  - 变式 A（换公比与项数）：如 q=1/3、aₙ=n/3^(n−1)（Sₙ=[1−(n+1)/3ⁿ+n/3ⁿ⁺¹]/(2/3)²，极限 9/4=2.25）或 q=2/3 发散情形，须重算 aₖ、错位差 q^(k−1)、尾项 n·qⁿ、闭式、极限线 y=1/(1−q)²、fS 与全部 evaluate/distance 常量式，别照抄 1/2 与极限 4。
  - 变式 B（只画错位消去 / 只画部分和）：只留左区 O/B1..B7/T1..T6/M1..M6/base/up*/dn*/rem*/tail 与错位差/残差和/(1−q)S₆ verify，或只留右区 Q0..Q6/C1..C6/G1..G6/L0/L1/lim/fS/h*/v*/gap* 与闭式/缺口/延拓 verify，去掉无关图元与 verify，避免悬空引用。
  - 变式 C（快照上改）：先 inspect 回读 O/B*/T*/M*/Q*/C*/G*/lim/fS 与 up*/dn*/rem*/gap*；改 n 或 q 时同步 move 对应点或按例31 remove 旧段后按同名 id 重建，只补偏差 verify，不 clear 整板。
- 判定要点：与例143（裂项相消）、例141（二阶递推包络）、例118（数列通项）方向不同；本例以"错位一格→同列相减→等比残差+尾项→闭式→极限缺口"为主线。

## TODO 交接更新（2026-12-30 第一百二十二轮）
1. [本轮已完成] 例145 错位相减求和 few-shot + docs 用例 303/304（纯提示词两文件纯追加、0 删改，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "错位相减求和"经 grep 在 2D 正文 0 次独立例题（仅 TODO 点名），属真正空白点；"三点共圆"已由例11/108 覆盖；承接上一轮 TODO 交接项。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"三点共线/共圆的充分必要条件与向量共线证法"、"行列式与面积/克拉默法则（2D 线性代数与几何交点）"等空白点；避开例4/15/16/21/23~25/30/34/37/46/50/82/87/101~145 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例145 中左区错位三色柱与右区部分和阶梯/连续延拓在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百二十二轮追加）
- 例145（用例 303/304）：协议无 misalignedSubtraction/arithmeticoGeometric op、verify 无 kind:sum/series/limit；靠 point/line/segment/function/style + verify evaluate/distance/online/collinear/perpendicular/parallel/angle 表达，别编 op/kind。
- evaluate 全用纯算术常量式（"1+2/2+3/4+4/8+5/16+6/32"、"4-(6+2)/2^5"、"1.96875-0.09375"），不写 Σ()/sum()/"pi"/"π"/滑动条名；executor evalExprAt 把 ^→**；online 第二项不认 function id fS。
- 数值全经 Python fractions 核算 + executor 同款 evalExprAt（Node 22）复核 35 项 evaluate、23 项 distance 与 36 项关系/角度断言（共 94 项 verify）全对：S₆=3.75=4−8/32、Σq^(k−1)=1.96875、尾项 0.09375、(1−q)S₆=qS₆=1.875、缺口 4−S₆=0.25、fS(9)=1、fS(14)=3.75；183 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 305（第一百二十三轮 · 例146 · 克拉默法则求两直线交点与三点共线叉积判定：l1:2x+y=6 与 l2:x−y=0，D₁₂=−3、Dx=Dy=−6 ⇒ P(2,2)；l3:3x−2y=2 三阶行列式=0 三线共点；A/P/C 叉积 0、A/P/D 叉积 −6 垂距 2.1213203；l4:4x+2y=5 平行无交点）
- 自然语言：把直线 2x+y=6 与 x−y=0 写成一般式用克拉默法则求交点，再验证 3x−2y=2 也过该点、A(0,0)/P(2,2)/C(5,5) 共线而 D(4,1) 不共线，并说明 4x+2y=5 为什么与第一条直线无交点。
- 期望行为：
  - 先读状态→规划：统一成 a·x+b·y=c，l1:(2,1,6)、l2:(1,−1,0) ⇒ D₁₂=2·(−1)−1·1=−3≠0、Dx=6·(−1)−0·1=−6、Dy=2·0−1·6=−6 ⇒ P(2,2)；l3:(3,−2,2) 的三阶共点行列式 det[[2,1,6],[1,−1,0],[3,−2,2]]=−4−2+6=0，两组克拉默 D₁₃=−7/Dx₁₃=Dy₁₃=−14、D₂₃=1/Dx₂₃=Dy₂₃=2 同得 (2,2)，A3(0,−1)/C3(4,5) 中点 M3 亦为 (2,2)；叉积 (P−A)×(C−A)=0 ⇒ 共线、|AP|+|PC|=|AC|=7.0710678、∠APC=180°；叉积 (P−A)×(D−A)=−6≠0，垂足 HD(2.5,2.5)、垂距 6/2.8284271≈2.1213203 即 collinear 残差；l4:(4,2,5) 的 D₁₄=2·2−4·1=0 且 2·6−5=7≠0 ⇒ 平行不重合。
  - 命令序列：`point A/A1/B1/B2/A3/C3/A4/B4/P/PX/PY/C/D/HD` → `line l1/l2/l3/l4` → `intersect X(l1,l2)/X13(l1,l3)/X23(l2,l3)` → `midpoint M3(A3,C3)` → `segment sPX/sPY/sAP/sPC/sDHD` → `style×5` → verify evaluate×26（二/三阶行列式/三组克拉默解/四线残差/两叉积/平行判别/中点与线段和）→ distance×12（P 与 X/X13/X23/M3 重合=0、垂距、各段长）→ collinear×5 → online×15 → perpendicular×3 → parallel×2 → angle×2 → inspect 回读 27 个 id。
  - 注意：一般式统一 a·x+b·y=c，D=a₁b₂−a₂b₁、Dx=c₁b₂−c₂b₁、Dy=a₁c₂−a₂c₁ 下标别串位；三阶共点行列式对 [[a1,b1,c1],[a2,b2,c2],[a3,b3,c3]] 展开，勿与三点共线行列式混用；叉积 −6 与 collinear expect 2.1213203 不相等（后者 =|−6|/|AP|），别把 −6 填进 collinear expect；evaluate 全用纯算术常量式（"2*(-1)-1*1"、"2*((-1)*2-0*(-2))-1*(1*2-0*3)+6*(1*(-2)-(-1)*3)"），不写 det()/abs()/sqrt()/"pi"/"π"/滑动条名；先创建后引用、坐标数值化；online 第二项只认 line/segment/ray/xaxis/yaxis。
- 判定要点：协议无 cramer/determinant/crossProduct op、verify 无 kind:determinant/collinearity/concurrency，靠 point/line/intersect/midpoint/segment/style + verify evaluate/distance/collinear/online/perpendicular/parallel/angle 表达，不编 op/kind；D=0 时先判常数比例——重合则如实说明、平行则只画虚线不 intersect。

## 用例 306（第一百二十三轮 · 例146 变式 · 换三条直线与交点 / 只求交或只验共线 / 平行与重合退化、快照上改）
- 自然语言变式：①换一般式系数与交点；②只画两直线求交或只验三点共线；③D=0 的平行/重合退化与已有图快照上改。
- 期望行为：
  - 变式 A（换直线）：如 l1:x+2y=7、l2:2x−y=4、l3:x−3y=−2 ⇒ D₁₂=−5、Dx=−15、Dy=−10、P(3,2)，须重算三阶共点行列式、各线两点坐标、叉积、垂距与全部 evaluate/distance 常量式，别照抄 −3 与 (2,2)。
  - 变式 B（只求交 / 只验共线）：只留 A/A1/B1/B2/P/PX/PY/X/sPX/sPY 与 D₁₂/Dx/Dy/残差/距离 verify，或只留 A/P/C/D/HD/B2/sAP/sPC/sDHD/l2 与叉积/垂距/collinear/angle verify，去掉无关图元与 verify，避免悬空引用。
  - 变式 C（退化与快照上改）：D=0 且常数成比例 ⇒ 两线重合、无数交点，如实 message、不发 intersect；D=0 且常数不成比例 ⇒ 平行（本例 l4），只画虚线并以 evaluate/parallel 核验；已有图快照先 inspect 回读，改系数须同步 move 线端点或按例31 remove 旧线后同名重建，只补偏差 verify，不 clear 整板。
- 判定要点：与例96（鞋带面积行列式）、例65（梅涅劳斯/塞瓦比例法）、例108（三点定圆解方程组）方向不同；本例主线为"一般式系数→二/三阶行列式求交与共点→叉积判共线→平行退化排除"。

## TODO 交接更新（2026-12-30 第一百二十三轮）
1. [本轮已完成] 例146 克拉默法则求两直线交点与三点共线叉积判定 few-shot + docs 用例 305/306（纯提示词两文件纯追加、0 删改，executor/3D 分支/前端/appId 零改动）。
2. [已复核] "克拉默/Cramer""两直线交点""三点共线判定""共线条件"经 grep 在 2D 正文 0 次独立例题；"鞋带行列式面积"已由例96、"三点定圆线性方程组"已由例108、"梅涅劳斯/塞瓦共点共线"已由例65 覆盖，避免重复劳动。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"向量数量积/夹角与投影的解析判定"、"两点关于直线对称的坐标公式与垂足中点交叉"、"圆的一般式配方与判别式 D²+E²−4F"等空白点；避开例4/15/16/21/23~25/30/34/37/46/50/65/82/87/96/101~146 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例146 中三线共点 P/X/X13/X23 与平行虚线 l4、垂距段 DHD 在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百二十三轮追加）
- 例146（用例 305/306）：协议无 cramer/determinant/crossProduct op、verify 无 kind:determinant/collinearity/concurrency；靠 point/line/intersect/midpoint/segment/style + verify evaluate/distance/collinear/online/perpendicular/parallel/angle 表达，不编 op/kind。
- evaluate 全用纯算术常量式（"2*(-1)-1*1"、"2*((-1)*2-0*(-2))-1*(1*2-0*3)+6*(1*(-2)-(-1)*3)"、"6/2.8284271"），不写 det()/abs()/sqrt()/"pi"/"π"/滑动条名；executor evalExprAt 把 ^→**；online 第二项不认 function id。
- 数值全经 Python 精确几何核算 + executor 同款 evalExprAt（Node 22）复核 26 项 evaluate、12 项 distance 与 27 项关系/角度断言（共 65 项 verify）全对：D₁₂=−3、P(2,2) 与 X/X13/X23/M3 重合=0、三阶行列式 0、叉积 0/−6、|DHD|≈2.1213203、D₁₄=0 且 12−5=7；89 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 307（第一百二十四轮 · 例147 · 复平面 Argand 图与复数四则运算的几何表示：z₁=3+4i / z₂=1+2i，和 4+6i、差 2+2i、共轭 3−4i、积 −5+10i、商 2.2−0.4i，|z₁|=5、|z₂|≈2.236068、|z₁z₂|≈11.1803399、|z₁/z₂|≈2.236068，辐角相加 ∠AOD≈63.434949°、∠BOD≈53.130102°）
- 自然语言：在复平面上画出 z₁=3+4i 与 z₂=1+2i，并表示出它们的和、差、共轭、乘积与商，验证模长和辐角关系。
- 期望行为：
  - 先读状态→规划：z₁→A(3,4)、z₂→B(1,2)，|z₁|²=25、|z₂|²=5、arg z₁≈53.130102°、arg z₂≈63.434949°；和 z₁+z₂=4+6i→C(4,6)，差 z₁−z₂=2+2i→E(2,2)，共轭 z̄₁=3−4i→Ac(3,−4)，积 (3·1−4·2)+(3·2+4·1)i=−5+10i→D(−5,10)，商 ((3·1+4·2)/5)+((4·1−3·2)/5)i=2.2−0.4i→Q(2.2,−0.4)；所有点 fixed:true 防拖动破坏复数值；复平面直接复用画板自带 xaxis（实轴）/yaxis（虚轴），不另画坐标轴。
  - 命令序列：`point O/A/B/C/E/Ac/D/Q/F` → `midpoint M(O,C)/N(A,B)` → `segment sOA/sOB/sAC/sBC/sOC/sAB/sOAc/sAAc/sOD/sOQ/sOE` → `angle angDiff(B,O,A)/angMulA(A,O,D)/angMulB(B,O,D)/angConj(A,F,O)` → `style×6` → verify evaluate×29（实部虚部/模平方/商反乘/平行四边形对边/中点/共轭中点）→ distance×15（五个模长/对边等长/共轭等距/对角线中点重合）→ parallel×2 → perpendicular×1 → collinear×1 → online×3 → angle×4 → inspect 回读 22 个 id。
  - 注意：乘法 (a+bi)(c+di)=(ac−bd)+(ad+bc)i，除法 (a+bi)/(c+di)=[(ac+bd)+(bc−ad)i]/(c²+d²)，别把 ad+bc 与 ac+bd 混写或漏除 c²+d²；evaluate 全用纯算术常量式（"3*1-4*2"、"(-5)*(-5)+10*10"、"2.2*1-(-0.4)*2"），负数加括号，不写 sqrt()/atan()/abs()/"pi"/"π"/id/滑动条名；模长用 distance 实回读、模平方用 evaluate 规避 sqrt；verify angle 回读 [0,180] 无向角，arg(z₁z₂) 跨 ±180° 时别把带符号和直接填进 expect；online 第二项只认 line/segment/ray/xaxis/yaxis；先创建后引用、坐标数值化。
- 判定要点：协议无 complex/argand/conjugate op、verify 无 kind:complex/modulus/argument，靠 point/segment/midpoint/angle/style + verify evaluate/distance/parallel/perpendicular/collinear/online/angle 表达，不编 op/kind；与例131（向量数量积/投影/夹角）、例95（斜率与点积叉积）、例19/33（位似/旋转变换）方向不同，本例闭环是"代数复数→坐标点→加减平行四边形/共轭对称/乘除模长与辐角→纯算术自检"。

## 用例 308（第一百二十四轮 · 例147 变式 · 换复数 / 只做单一运算 / 快照上改）
- 自然语言变式：①换 z₁、z₂；②只画加法平行四边形、只画共轭或只画乘除；③已有图快照上改。
- 期望行为：
  - 变式 A（换复数）：如 z₁=4+3i、z₂=1−2i ⇒ |z₁|=5、|z₂|≈2.236068，和 5+1i、差 3+5i、共轭 4−3i、积 10−5i、商 −0.4+2.2i，arg z₁≈36.869898°、arg z₂≈−63.434949°、∠BOA≈100.304847°、∠AOD≈63.434949°、∠BOD≈36.869898°，须重算全部坐标、evaluate 常量式、distance 与 angle expect，别照抄 3+4i、1+2i 与 10.304846°。
  - 变式 B（只做单一运算）：只留 O/A/B/C/M/N/sOA/sOB/sAC/sBC/sOC/sAB 与加法/平行四边形 verify，或只留 O/A/Ac/F/sOAc/sAAc/angConj 与共轭等距/垂直/中点 verify，或只留 O/A/B/D/Q/sOA/sOB/sOD/sOQ/angMulA/angMulB 与模长相乘相除/辐角相加 verify，去掉无关图元与 verify，避免悬空引用。
  - 变式 C（快照上改）：先 inspect 回读 O/A/B/C/E/Ac/D/Q/F/M/N 与各段；改 z₁/z₂ 时同步 move 全部派生点 C/E/Ac/D/Q/F/M/N（别只改 A/B 而留下旧和与旧积），或按例31 remove 旧段后同名重建，只补偏差 verify，不 clear 整板。
- 判定要点：复数运算几何化必须与代数结果双向一致；模长相乘相除用平方恒等式 evaluate + distance 实回读双路交叉，辐角相加用三点夹角（无向 [0,180]）核验，避免带符号辐角直接相加越过 ±180°。

## TODO 交接更新（2026-12-30 第一百二十四轮）
1. [本轮已完成] 例147 复平面 Argand 图与复数四则运算几何表示 few-shot + docs 用例 307/308（纯提示词两文件纯追加、0 删改，executor/3D 分支/前端/appId 零改动）。
2. [已复核] 上一轮 TODO 三候选「向量数量积/夹角与投影」已由例131、「两点关于直线对称」已由例94、「圆的一般式配方与判别式 D²+E²−4F」已由例98/100/108 覆盖，均不重复；「复平面/复数运算的几何表示」经 grep 在 2D 正文 0 次独立例题，属真正空白点。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"均值不等式/基本不等式 a+b≥2√ab 与取等条件"、"反三角函数图象"、"参数方程与摆线/旋轮线"、"中值定理（罗尔/拉格朗日）"等空白点；避开例4/15/16/21/23~25/30/34/37/46/50/65/82/87/94/96/98/100/101~147 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例147 中复数乘除向量 OD/OQ、辐角标记 angDiff/angMulA/angMulB 在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百二十四轮追加）
- 例147（用例 307/308）：协议无 complex/argand/conjugate op、verify 无 kind:complex/modulus/argument；靠 point/segment/midpoint/angle/style + verify evaluate/distance/parallel/perpendicular/collinear/online/angle 表达，不编 op/kind。
- evaluate 全用纯算术常量式（"3*1-4*2"、"(-5)*(-5)+10*10"、"2.2*1-(-0.4)*2"），不写 sqrt()/atan()/abs()/"pi"/"π"/滑动条名；executor evalExprAt 把 ^→**；online 第二项不认 function id；verify angle 回读 [0,180] 无向角。
- 数值全经 Python 精确核算 + executor 同款 evalExprAt（Node 22）复核 29 项 evaluate、15 项 distance 与 11 项关系/角度断言（共 55 项 verify）全对：和 4+6i、差 2+2i、共轭 3−4i、积 −5+10i、商 2.2−0.4i、|z₁z₂|²=125=25·5、|z₁/z₂|²=5、∠AOD≈63.434949°、∠BOD≈53.130102°、∠BOA≈10.304846°；88 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 309（第一百二十五轮 · 例148 · 基本不等式 a+b≥2√ab 与均值链 H≤G≤A≤Q：半圆射影定理几何证法 + 取等条件）
- 自然语言：用几何图解释基本不等式 a+b≥2√ab，并画出调和、几何、算术、平方四个平均值与取等条件。
- 期望行为：
  - 先读状态→规划：取 a=2、b=8，直径 AB=10，O=midpoint(A,B)=(5,0)，D(2,0) 分 AD=2/DB=8，arc1 以 O 为圆心从 B(10,0) 逆时针扫到 A(0,0) 得上半圆；C(2,4) 满足 OC=5 且 CD⊥AB，射影定理 CD²=AD·DB=16 ⇒ G=4；半径 A=OA=OC=5；Rt△ODC 中 OD=3、CD=4、OC=5 ⇒ 3²+4²=5² ⇒ G≤A，等号 iff D=O 即 a=b；E 为 D 到 OC 垂足，OE=G²/A=16/5=1.8 ⇒ E(3.92,1.44)、CE=H=3.2、DE=2.4；P(0,3) 使 AP=OD=3、OA⊥AP ⇒ OP=Q=√34≈5.8309519；链 3.2<4<5<5.8309519，A²−G²=Q²−A²=((a−b)/2)²=9，取等 a=b=5 时 D=O/C=T(5,5)/E=O/P=A 且四均值同为 5。
  - 命令序列：`point A/B/D/T/C/E/P` → `midpoint O(A,B)` → `arc arc1(O,B,A)` → `segment×13` → `angle×7` → `style×8` → verify evaluate×30（纯算术常量式核定义/射影定理/差平方/E 坐标/取等退化）→ distance×18 → angle×8 → perpendicular×6 → parallel×2 → collinear×2 → online×6 → inspect 回读 24 个 id。
  - 注意：arc 的 from:B、to:A 逆时针才是上半圆，写反下半圆会使 C(2,4) 脱离圆弧；H=CE=CD²/OC=G²/A（勿写成 OD），Q=OP 由 OP²=OA²+OD² 得；oncircle 只认完整 circle id，本例用 distance |OC|=|OT|=5 核半径；evaluate 全用纯算术常量式（"(2+8)/2"、"2*2*8/(2+8)"、"1.92*(-3)+1.44*4"），不写 sqrt()/abs()/"pi"/"π"/滑动条名；所有点 fixed:true；先创建后引用、坐标数值化。
- 判定要点：协议无 amgm/mean/harmonic op、verify 无 kind:inequality/mean，靠 point/midpoint/arc/segment/angle/style + verify evaluate/distance/angle/perpendicular/parallel/collinear/online 表达，不编 op/kind；与例135（导数证不等式）、例98/100（圆配方）方向不同，本例闭环是"半圆射影定理→四均值几何实现→平方差相等→a=b 取等退化"。

## 用例 310（第一百二十五轮 · 例148 变式 · 换 a、b / 只证 a+b≥2√ab 或只画四均值 / 快照上改）
- 自然语言变式：①换 a、b；②只证基本不等式或只画四均值对照；③已有图快照上改。
- 期望行为：
  - 变式 A（换 a、b）：如 a=4、b=6 ⇒ AB=10、D(4,0)、OD=1、G=CD=√24≈4.8989795、A=5、H=24/5=4.8、Q=√52≈7.2111026、E(4.04,3.84)、P(0,1)，A²−G²=Q²−A²=1；须重算 C/E/P 坐标与全部 evaluate/distance/angle expect，别照抄 3/4/3.2/√34。
  - 变式 B（只证 a+b≥2√ab / 只画四均值）：只留 A/B/D/O/T/C、arc1、sAB/sAD/sDB/sCD/sOC/sAC/sBC、angACB/angADC/angBDC 与射影定理/差平方/取等 verify；或只留 sCE/sCD/sOC/sOP 与四均值 evaluate/distance verify，去掉无关图元，避免悬空引用。
  - 变式 C（快照上改）：先 inspect 回读 A/B/D/O/T/C/E/P 与各段；改 a/b 时同步 move D/C/E/P（别只挪 D 留下旧 C/E/P），或按例31 remove 旧派生段后同名重建，只补偏差 verify，不 clear 整板。
- 判定要点：均值不等式的取等条件必须落在 D=O（a=b）上，不可只凭 evaluate 断言而缺几何对照；改 a/b 时四均值派生点须同步更新，避免旧点与新直径矛盾。

## TODO 交接更新（2026-12-31 第一百二十五轮）
1. [本轮已完成] 例148 基本不等式与均值链 H≤G≤A≤Q（半圆射影定理几何证法 + 取等条件）few-shot + docs 用例 309/310（纯提示词两文件纯追加、0 删改，executor/3D 分支/前端/appId 零改动）。
2. [已复核] 上一轮 TODO 三候选经 grep 在 2D 正文均 0 次独立例题（仅在 TODO 点名）："反三角函数图象"、"参数方程与摆线/旋轮线"、"中值定理（罗尔/拉格朗日）"；"均值不等式/基本不等式"已由本轮落实；"导数证不等式"已由例135 覆盖、"夹逼/单调有界"由例140 覆盖，均不重复。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"反三角函数图象（arcsin/arccos/arctan）"、"参数方程与摆线/旋轮线"、"中值定理（罗尔/拉格朗日）"等空白点；避开例4/15/16/21/23~25/30/34/37/46/50/65/82/87/94/96/98/100/101~148 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例148 中半圆 arc1、四均值段 sCE/sCD/sOC/sOP 与取等虚线 sEqC 在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百二十五轮追加）
- 例148（用例 309/310）：协议无 amgm/mean/harmonic op、verify 无 kind:inequality/mean；靠 point/midpoint/arc/segment/angle/style + verify evaluate/distance/angle/perpendicular/parallel/collinear/online 表达，不编 op/kind。
- evaluate 全用纯算术常量式（"(2+8)/2"、"2*2*8/(2+8)"、"1.92*(-3)+1.44*4"），不写 sqrt()/abs()/"pi"/"π"/滑动条名；executor evalExprAt 把 ^→**；online 第二项不认 function/arc id；oncircle 只认完整 circle id，半圆 arc 用 distance 核圆心距。
- 数值全经 Python 精确核算 + executor 同款 evalExprAt（Node 22）复核 30 项 evaluate、18 项 distance、8 项 angle 与 18 项关系断言（共 72 项 verify）全对；命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。
## 用例 311（第一百二十六轮 · 例149 · 反三角函数图象 asin/acos/atan：反函数 y=x 对称性、水平渐近线、定义域 [-1,1] 与端点开闭）
- 自然语言：画出 arcsin、arccos、arctan 的图象，说明它们的定义域、值域、与反函数的对称性以及渐近线。
- 期望行为：
  - 先读状态→规划：π≈3.1415927，π/2=1.5707963、π/3=1.0471976、π/4=0.7853982、π/6=0.5235988；把用户说的 arcsin/arccos/arctan 转写成 JessieCode 的 asin(x)/acos(x)/atan(x)；asin/acos 的 from/to 严格 [-1,1]；先算准 A1(−1,−1.5707963)/A2(1,1.5707963)、C1(−1,3.1415927)/C2(1,0)、渐近线 y=±1.5707963、镜像对 P(0.5235988,0.5)↔Q(0.5,0.5235988) 与 R(0.7853982,1)↔S(1,0.7853982) 再下单；所有点 fixed:true。
  - 命令序列：`point×16` → `midpoint M1/M2` → `function fSin/fAsin/fCos/fAcos/fTan/fAtan`（原函数主值支虚线 + 反函数实线，fSin/fTan 用 ymin/ymax 裁剪发散端）→ `line lDiag/lAsymUp/lAsymDn/lDomL/lDomR` → `style×17`（A1/A2/C1/C2 `solid:true` 实心端点、H1/H2 `hollow:true` 空心渐近线标记）→ `verify evaluate×26`（纯算术常量式核 π 倍数、asin(0.5)+acos(0.5)=π/2、奇函数、atan(8) 距渐近线 0.1243550）→ `distance×20`（|A1A2|=|C1C2|=√(4+π²)≈3.7241918、|A1C1|=3π/2≈4.7123890、|H1H2|=π、|OP|=|OQ|=0.7239860、|OR|=|OS|=1.2715543、|PQ|=0.0333737、|RS|=0.3034928）→ `angle×2` → `perpendicular×4` → `parallel×3` → `collinear×3` → `online×10` → `inspect` 回读 29 个 id。
  - 注意：JessieCode 不认 arcsin/arccos/arctan 拼写（整条曲线消失）；asin/acos 别沿用默认 from:-10,to:10；tan 主值支须 ymin/ymax 裁剪否则渐近线处被竖线误连；evaluate 全用纯算术常量式（"3.1415927/6"、"0.5235988+1.0471976"、"1.5707963-1.4464413"），不写 sqrt()/abs()/"pi"/"π"/滑动条名；先创建后引用、坐标数值化。
- 判定要点：协议无 inverseTrig/asymptote op、verify 无 kind:inverse/asymptote，靠 point/midpoint/function/line/style + verify evaluate/distance/angle/perpendicular/parallel/collinear/online 表达，不编 op/kind；与例34/35/142 方向不同，本例闭环是"反三角定义域/值域裁剪→y=x 对称→渐近线与端点开闭→纯算术自检"。

## 用例 312（第一百二十六轮 · 例149 变式 · 只画单个反三角函数 / 纵向伸缩 / 快照上改）
- 自然语言变式：①只画 asin 或只画 atan；②加纵向伸缩或滑动条联动；③已有图快照上改。
- 期望行为：
  - 变式 A（单个函数）：只留 O/D1/D2/A1/A2/lDomL/lDomR/fSin/fAsin 与对应 evaluate/distance/online verify；或只画 atan 留 O/H1/H2/H1b/H2b/lAsymUp/lAsymDn/fTan/fAtan/R/S/M2 与渐近线/对称断言，去掉无关图元，避免悬空引用。
  - 变式 B（换尺度/滑动条）：如 "2*asin(x)" 须同步把端点纵坐标、A1/A2、|A1A2| 与全部 evaluate expect 乘 2；用 slider a + expr:"a*asin(x)" 动态伸缩时端点标注需按例31 remove 后重建，别留旧坐标。
  - 变式 C（快照上改）：先 inspect 回读 fAsin/fAcos/fAtan 的 expr/from/to/ymin/ymax 与 A1/A2/C1/C2/H1/H2；改定义域或缩放时同步 move 端点/渐近线标记，或按例31 remove 旧 function 后同名重建，只补偏差 verify，不 clear 整板。
- 判定要点：反三角函数的定义域边界与值域渐近线必须同时有几何标记（实心端点 / 空心渐近线）与数值 verify；改表达式时端点与渐近线同步更新，不可只改 function 而留旧点。

## TODO 交接更新（2026-12-31 第一百二十六轮）
1. [本轮已完成] 例149 反三角函数图象（asin/acos/atan 与反函数 y=x 对称性、渐近线、定义域端点）few-shot + docs 用例 311/312（纯提示词两文件纯追加、0 删改，executor/3D 分支/前端/appId 零改动）。
2. [已复核] 上一轮 TODO 三候选经 grep 在 2D 正文均 0 次独立例题（仅头部 TODO 点名）："反三角函数图象"、"参数方程与摆线/旋轮线"、"中值定理（罗尔/拉格朗日）"；本轮落实第一项，另两项仍为空白点。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"参数方程与摆线/旋轮线"、"中值定理（罗尔/拉格朗日）"、"隐函数求导与切线斜率"等空白点；避开例4/15/16/21/23~25/30/34/37/46/50/65/82/87/94/96/98/100/101~149 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例149 中 asin/acos/atan 曲线、渐近线与实心/空心端点标记在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百二十六轮追加）
- 例149（用例 311/312）：协议无 inverseTrig/asymptote op、verify 无 kind:inverse/asymptote；靠 point/midpoint/function/line/style + verify evaluate/distance/angle/perpendicular/parallel/collinear/online 表达，不编 op/kind。
- JessieCode（vendor/jsxgraphcore.js 内置函数表已核）认 asin(x)/acos(x)/atan(x)，不认 arcsin/arccos/arctan；evaluate 全用纯算术常量式，不写 sqrt()/abs()/"pi"/"π"/滑动条名；executor evalExprAt 把 ^→**；online 第二项不认 function id；verify angle 回读 [0,180] 无向角。
- 数值全经 Python 精确核算 + executor 同款 evalExprAt（Node 22）复核 26 项 evaluate、20 项 distance、2 项 angle 与 20 项关系断言（共 68 项 verify）全对；115 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。


## 用例 313（第一百二十七轮 · 例150 · 罗尔定理与拉格朗日中值定理：割线—平行切线、水平切线、ξ 未必是中点）
- 自然语言：画出拉格朗日中值定理与罗尔定理的几何意义，说明为什么切点横坐标不一定在区间中点。
- 期望行为：
  - 先读状态→规划（脑内符号求导）：左区罗尔 g(x)=(x+5)²−1 在 [−6,−4]，g(−6)=g(−4)=0，g'(x)=2(x+5) ⇒ ξ=−5，切点 R(−5,−1) 水平切线 lHor: y=−1，K(−5,0)=midpoint(P,Q) 为对称轴 x=−5 与 x 轴交点，|PR|=|RQ|=√2≈1.4142136、∠PRQ=90°；右区拉格朗日 f(x)=x³/3 在 [0,2]，A(0,0)/B(2,8/3≈2.6666667)，割线斜率 k=4/3≈1.3333333，f'(x)=x² ⇒ ξ=2/√3≈1.1547005（≠ 中点 M 横坐标 1，偏离 0.1547005），切点 C(1.1547005,0.5132002)，切线 lTan: y=(4/3)x−16√3/27≈(4/3)x−1.0264005 过 T1(0,−1.0264005)/T2(2,1.6402662)，A 到 lTan 垂足 H(0.4926722,−0.3695042)，两平行线垂距 |AH|=16√3/45≈0.6158403，|AB|=|T1T2|=10/3≈3.3333333；所有点 fixed:true。
  - 命令序列：`point×12` → `midpoint K/M×2` → `function fR/fL×2` → `line lHor/lSym/lSec/lTan×4` → `segment sPR/sRQ/sCC0/sAH×4` → `style×16` → `verify evaluate×21`（纯算术常量式核两端等高、ξ²=k、f(ξ)、切线截距 b、ξ 偏离中点、垂距闭式）→ `distance×17` → `angle×3`（∠PRQ=90°、∠PKR=90°、∠T1AH≈53.130102°）→ `perpendicular×5` → `parallel×3`（含 lTan∥lSec 核心结论）→ `collinear×3` → `online×10` → `inspect` 回读 24 个 id。
  - 注意：切线截距必须为 f(ξ)−k·ξ，漏减 k·ξ 会与割线重合；line through 只认已定义点 id；online 第二项不认 function id，验证 C 在 fL 上用竖投影 C0 + distance |C0C| + evaluate；evaluate 全用纯算术常量式（"1.1547005*1.1547005"、"(8/3-0)/(2-0)"），不写 sqrt()/abs()/"pi"/"π"/滑动条名；先创建后引用、坐标数值化。
- 判定要点：协议无 derivative/meanValue/rolle op、verify 无 kind:derivative/tangent/meanValue，靠 point/midpoint/function/line/segment/style + verify evaluate/distance/angle/perpendicular/parallel/collinear/online 表达，不编 op/kind；必须同时体现「罗尔端点等高⇒水平切线」与「ξ 不必是中点（反例 f(x)=x³/3）」，与例135/138/140/142 导数主题区分。

## 用例 314（第一百二十七轮 · 例150 变式 · 只画单一中值定理 / 换函数区间 / 快照上改）
- 自然语言变式：①只画拉格朗日或只画罗尔；②换函数与区间（含抛物线特例 ξ=中点）；③已有图快照上改。
- 期望行为：
  - 变式 A（只画一种）：只留右区 A/B/M/C/C0/T1/T2/H、fL、lSec/lTan、sCC0/sAH 与割线斜率/平行切线/ξ 非中点 verify；或只留左区 P/Q/K/R/S/T、fR、lHor/lSym、sPR/sRQ 与两端等高/水平切线/泰勒斯直角 verify，去掉无关图元，避免悬空引用。
  - 变式 B（换函数与区间）：如 f(x)=x² 在 [0,2] 上 k=2、f'(x)=2x ⇒ ξ=1 恰为中点（抛物线特例），C(1,1)、切线 y=2x−1；如 f(x)=x³/3 在 [1,3] 上 k=13/3、ξ=√(13/3)≈2.0816660≠中点 2；须同步重算 C/T1/T2/H 坐标与全部 evaluate/distance expect，别照抄 1.1547005 与 −1.0264005。
  - 变式 C（快照上改）：先 inspect 回读 fR/fL 的 expr/from/to 与 A/B/C/C0/T1/T2/H、P/Q/K/R/S/T；改函数或区间时同步 move 割线端点、切点、切线两点与垂足，或按例31 remove 旧派生段后同名重建，只补偏差 verify，不 clear 整板。
- 判定要点：抛物线特例 ξ=(a+b)/2 必须标明「仅对二次函数成立」，不可当拉格朗日中值定理通式；改函数或区间时割线、切点、切线、垂足须同步更新，避免旧垂足与新切线不垂直。

## TODO 交接更新（2027-01-01 第一百二十七轮）
1. [本轮已完成] 例150 罗尔定理与拉格朗日中值定理（割线—平行切线、水平切线、ξ 非中点对照）few-shot + docs 用例 313/314（纯提示词两文件纯追加、0 删改，executor/3D 分支/前端/appId 零改动）。
2. [已复核] 上一轮 TODO 候选经 grep 在 2D 正文均 0 次独立例题（仅在头部 TODO 点名）："参数方程与摆线/旋轮线"、"中值定理（罗尔/拉格朗日）"、"隐函数求导与切线斜率"；本轮落实第二项，另两项仍为空白点。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"参数方程与摆线/旋轮线"、"隐函数求导与切线斜率"等空白点；避开例4/15/16/21/23~25/30/34/37/46/50/65/82/87/94/96/98/100/101~150 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例150 中 fL/fR 曲线、lTan∥lSec 与垂足 H 在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百二十七轮追加）
- 例150（用例 313/314）：协议无 derivative/meanValue/rolle op、verify 无 kind:derivative/tangent/meanValue；靠 point/midpoint/function/line/segment/style + verify evaluate/distance/angle/perpendicular/parallel/collinear/online 表达，不编 op/kind。
- evaluate 全用纯算术常量式（"1.1547005*1.1547005"、"(8/3-0)/(2-0)"、"0.5132002-1.3333333*1.1547005"），不写 sqrt()/abs()/"pi"/"π"/滑动条名；executor evalExprAt 把 ^→**；online 第二项不认 function id；verify angle 回读 [0,180] 无向角。
- 数值全经 Python 精确核算 + executor 同款 evalExprAt（Node 22）复核 21 项 evaluate、17 项 distance、3 项 angle 与 21 项关系断言（共 62 项 verify）全对；103 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 315（第一百二十八轮 · 例151 · 参数方程与摆线/旋轮线一拱：离散采样折线、尖点竖直切线、滚动圆与无滑动跨度 2πa、弧长 8a）
- 自然语言：画出半径为 1 的圆沿 x 轴滚动一周时圆上一点形成的摆线（一拱），标出尖点、最高点、滚动圆与圆心轨迹，并验证无滑动与弧长。
- 期望行为：
  - 先读状态→规划：a=1，x(t)=t−sin t、y(t)=1−cos t，t∈[0,2π]，取 t_k=kπ/6 共 13 点 P0..P12，先把全部采样点、辅助点与不变量算准再下单：P0(0,0)、P1(0.0235988,0.1339746)、P2(0.1811721,0.5)、P3(0.5707963,1)、P4(1.2283697,1.5)、P5(2.1179939,1.8660254)、P6=M(3.1415927,2)、P7(4.1651914,1.8660254)、P8(5.0548156,1.5)、P9(5.7123890,1)、P10(6.1020132,0.5)、P11(6.2595865,0.1339746)、P12(6.2831853,0)；KStart(0,1)/K(3.1415927,1)/KEnd(6.2831853,1)/T(3.1415927,0)、S1=midpoint(P1,P11)=(3.1415927,0.1339746)；所有点 fixed:true。
  - 命令序列：`point×17` → `midpoint S1` → `circle cRoll(center:K,radius:1)` → `line lCusp0/lCusp1/lCenter/lSym×4` → `segment sBase/sMT/sKM/sKT + sCyc1..sCyc12×16` → `style×39` → `verify evaluate×26`（纯算术常量式核各采样点参数式、2πa 跨度、弧长 8a/4a 与折线长 7.9776156）→ `distance×24`（12 段折线长 + |P0P12|=6.2831853、|P0P6|=3.7241918、|MT|=2、|KM|=|KT|=1、|P1P11|=6.2359878）→ `angle×4`（∠P0MP12≈115.0367268°、∠MTP0=90°）→ `perpendicular×4` → `parallel×6` → `collinear×4` → `online×10` → `oncircle×2` → `inspect` 回读 39 个 id。
  - 注意：协议无 paramCurve/parametric/cycloid op、verify 无 kind:arcLength/cusp；polar 命令仅支持极坐标 r(t)，不能用来画 (t−sin t, 1−cos t)；尖点真切线为极限竖直（lCusp0 过 P0/KStart、lCusp1 过 P12/KEnd），首段弦 P0P1 与水平夹角约 80.02°，不把它当竖直切线；evaluate 全用纯算术常量式（"0.5235988-0.5"、"1-(-1)"、"4*2"），不写 sqrt()/abs()/"pi"/"π"/sin()/cos()/滑动条名；先创建后引用、坐标数值化。
- 判定要点：必须同时体现「无滑动跨度=2πa」「整拱弧长 8a 与 12 段折线逼近」「尖点极限竖直切线而非首段弦」「关于 x=π 对称与滚圆圆心轨迹 y=a」，与例34/149/150 方向不同，闭环是"参数方程离散采样→折线逼近与弧长自检→尖点/滚动圆不变量→纯算术自检"。

## 用例 316（第一百二十八轮 · 例151 变式 · 只画摆线本体 / 换半径或加密采样 / 快照上改）
- 自然语言变式：①只画摆线一拱与尖点/最高点；②换半径 a=2 或把采样加密到 24 点；③已有图快照上改。
- 期望行为：
  - 变式 A（只画本体）：只留 P0..P12、sCyc1..sCyc12、sBase 与 P0/P6/P12 样式，配参数式 evaluate、12 段 distance、|P0P12|=2π 与弧长 8a evaluate verify，去掉滚圆/圆心轨迹相关图元，避免悬空引用。
  - 变式 B（换半径/加密）：a=2 时全部采样点与 K/KStart/KEnd/T 坐标乘 2，|P0P12|=4π≈12.5663706、|MT|=4、|KM|=|KT|=2、整拱弧长 16、折线长≈15.9552312，须同步全部 evaluate/distance expect；加密到 24 点（t_k=kπ/12）时须重算 24 段折线长与新折线总长（更接近 8a≈8），别照抄 7.9776156。
  - 变式 C（快照上改）：先 inspect 回读 P0..P12、K/KStart/KEnd/T/S1、cRoll 与 sCyc1..sCyc12；改 a 或采样密度时同步 move 全部采样点与滚圆圆心、按例31 remove 旧 sCyc* 后同名重建，只补偏差 verify，不 clear 整板。
- 判定要点：参数曲线改尺度或改采样密度后，弧长闭式、折线长、尖点切线与滚圆半径必须同步更新，不可只改采样点而留旧滚圆或旧 evaluate expect。

## TODO 交接更新（2027-01-01 第一百二十八轮）
1. [本轮已完成] 例151 参数方程与摆线/旋轮线一拱（离散采样折线、尖点竖直切线、滚动圆圆心轨迹、无滑动跨度 2πa 与弧长 8a）few-shot + docs 用例 315/316（纯提示词两文件纯追加、0 删改，executor/3D 分支/前端/appId 零改动）。
2. [已复核] 上一轮 TODO 两候选经 grep 在 2D 正文均 0 次独立例题（仅在头部 TODO 点名）："参数方程与摆线/旋轮线"、"隐函数求导与切线斜率"；本轮落实第一项，另一项仍为空白点。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"隐函数求导与切线斜率（F(x,y)=0 的 y'=−F_x/F_y，如笛卡尔叶形线 x³+y³=6xy，区别于例104 圆上一点切线与例127 显式函数导数）"、"极坐标曲线 polar（玫瑰线/心形线/阿基米德螺线）"等空白点；避开例4/15/16/21/23~25/30/34/37/46/50/65/82/87/94/96/98/100/101~151 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例151 中 12 段折线摆线、cRoll 与尖点竖直切线 lCusp0/lCusp1 在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百二十八轮追加）
- 例151（用例 315/316）：协议无 paramCurve/parametric/cycloid op、verify 无 kind:arcLength/cusp；靠 point/midpoint/circle/line/segment/style + verify evaluate|distance|angle|perpendicular|parallel|collinear|online|oncircle 表达，不编 op/kind；polar 命令仅支持极坐标 r(t)，不可用来画一般参数方程 (x(t),y(t)) 的摆线。
- evaluate 全用纯算术常量式（"0.5235988-0.5"、"1-(-1)"、"4*2"），不写 sqrt()/abs()/"pi"/"π"/sin()/cos()/滑动条名；executor evalExprAt 把 ^→**；online 第二项不认 function id；verify angle 回读 [0,180] 无向角。
- 数值全经 Python 精确核算 + executor 同款 evalExprAt（Node 22）复核 26 项 evaluate、24 项 distance、4 项 angle 与 26 项关系断言（共 80 项 verify）全对；159 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 317（第一百二十九轮 · 例152 · 隐函数求导与切线斜率：笛卡尔叶形线 x³+y³=6xy、结点双切线、环顶切线/法线与渐近线）
- 自然语言：画出笛卡尔叶形线 x³+y³=6xy，求环顶与另一点的切线和法线，并标出原点处的两条切线与渐近线。
- 期望行为：
  - 先读状态→规划（脑内符号求导）：F_x=3x²−6y、F_y=3y²−6x ⇒ F_y≠0 处 y′=−F_x/F_y=(2y−x²)/(y²−2x)；曲线关于 y=x 对称（lSym 过 O(0,0)/P(3,3)），环顶 P(3,3) 处 F_x=F_y=9 ⇒ y′=−1、切线 lTan: x+y=6（过 Tx(0,6)/Ty(6,0)，P=midpoint(Tx,Ty)，|PTx|=|PTy|=3√2≈4.2426407），法线即 lSym；Q(4/3,8/3)（有理参数 t=2）处 y′=0.8、lTanQ: y=0.8x+1.6（过 V(0,1.6)/U(−2,0)）、lNormQ: y=−1.25x+13/3（过 NQ(0,4.3333333)），对称点 Q′(8/3,4/3) 处 y′=1.25；O(0,0) 处 F_x=F_y=0，由最低次项 −6xy=0 得结点双切线 xaxis/yaxis；渐近线 lAsym: x+y+2=0 代入恒得 F≡−8（不相交）。曲线用 polar 数学 DSL r(t)="6*cos(t)*sin(t)/(cos(t)^3+sin(t)^3)" 分三段 cLoop[0,1.5707963]/cLow[1.5707963,2.2]/cUp[2.52,3.1415927] 绕开分母零点 t=3π/4≈2.3561945；所有点 fixed:true。
  - 命令序列：`polar×3` → `point×15` → `midpoint M×1` → `line×5` → `segment×9` → `style×31` → `verify evaluate×30`（纯算术常量式核 F(P)/F(Q)/F(Q′)=0、F_x/F_y、y′、切线截距、渐近线恒残差 −8、沿 lTan 的 F=24(x−3)² 二重切点、极径 r(π/4)=3√2）→ `distance×13` → `angle×3` → `perpendicular×2` → `parallel×1` → `collinear×4` → `online×18` → `inspect` 回读 33 个 id。
  - 注意：协议无 implicitCurve/implicitDerivative/tangent op、verify 无 kind:implicit/slope；polar.expr 只写 r(t)（变量写 t），from/to 写数字不写 "3π/4"/"pi"；t∈[0,π] 覆盖整条曲线一次，[π,2π] 重复描绘；分母零点必须靠 from/to 拆段绕开，不可用 abs() 或并成一条 polar（否则跨极点拉出假连线）；O(0,0) 处 F_y=0 不能用 y′=−F_x/F_y；evaluate 全用纯算术常量式（"-(3*3^2-6*3)/(3*3^2-6*3)"、"24*(0-3)^2"），不写 sqrt()/abs()/"pi"/"π"/三角函数名；先创建后引用、坐标数值化。
- 判定要点：必须同时体现「隐函数符号求导→切线/法线截距与二重切点自检」「结点 F_x=F_y=0 退化双切线」「渐近线恒残差 −8 与 lTan∥lAsym」「极坐标 DSL 分段绕开渐近极点」，与例36（极坐标玫瑰线/心形线）、例104（圆切线代数法）、例127（显式函数导数切线法线）、例151（摆线参数方程）方向不同。

## 用例 318（第一百二十九轮 · 例152 变式 · 只画环与环顶切线 / 换系数或切点 / 快照上改）
- 自然语言变式：①只画环与环顶切线/法线；②换系数 3axy 或换切点；③已有图快照上改。
- 期望行为：
  - 变式 A（只画环）：只留 cLoop、O/P/Tx/Ty/M、lSym/lTan、sOP/sPTx/sPTy、P/Tx/Ty 样式与 F(P)/y′=−1/截距 6/F=24(x−3)² evaluate、3 项 distance、∠OPTx=90°、lTan⊥lSym 与 M=P verify，去掉 lTanQ/lNormQ/lAsym 及 Q/Q′/A* 图元，避免悬空引用。
  - 变式 B（换系数或切点）：x³+y³=3xy（a=1）时 P=(3/2,3/2)、y′=−1、lTan: x+y=3、渐近线 x+y+1=0；换 t=3 得 R(9/14≈0.6428571,27/14≈1.9285714)，须同步重算 F_x/F_y、y′、切线截距、渐近线缺口与全部 evaluate/distance expect，别照抄 0.8、1.6、−1.25、4.3333333 与 2.3561945。
  - 变式 C（快照上改）：先 inspect 回读 cLoop/cLow/cUp 的 expr/from/to 与 P/Q/Tx/Ty/lTan/lTanQ/lNormQ/lAsym；改系数或切点时同步 move 切点、切线两定义点与中点 M，或按例31 remove 旧 lTan/lTanQ 后同名重建，只补偏差 verify，不 clear 整板。
- 判定要点：换系数后极坐标 r(t) 的分子系数、环顶、渐近线常数与极点缺口都要同步更新；只改切线定义点而不同步 M 或截距 expect 会造成 M≠P 与 evaluate 失败。

## TODO 交接更新（2027-01-01 第一百二十九轮）
1. [本轮已完成] 例152 隐函数求导与切线斜率（笛卡尔叶形线 x³+y³=6xy 极坐标 DSL 分段绘制、结点双切线、环顶/另一点切线法线、对称轴与渐近线）few-shot + docs 用例 317/318（纯提示词两文件纯追加、0 删改，executor/3D 分支/前端/appId 零改动）。
2. [已复核] 上一轮 TODO 候选经 grep 在 2D 正文复核："隐函数求导与切线斜率"0 次独立例题（仅头部 TODO 点名），"极坐标曲线 polar（玫瑰线/心形线/阿基米德螺线）"已由例36 覆盖；本轮落实前者。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"曲线积分/格林公式与面积（折线逼近）"、"空间向量/立体几何 2D 投影示意（区别于 3D 命令）"、"数列递推与不动点蛛网图"等空白点；避开例4/15/16/21/23~25/30/34/36/37/46/50/65/82/87/94/96/98/100/101~152 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例152 中三段 polar 曲线（尤其渐近极点两侧缺口）与 lTan/lTanQ/lNormQ/lAsym 在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百二十九轮追加）
- 例152（用例 317/318）：协议无 implicitCurve/implicitDerivative/tangent op、verify 无 kind:implicit/slope；靠 polar/point/midpoint/line/segment/style + verify evaluate|distance|angle|perpendicular|parallel|collinear|online 表达，不编 op/kind。
- polar.expr 只写 r(t)（变量 t），from/to 写数字；t∈[0,π] 覆盖笛卡尔叶形线一次，分母零点 t=3π/4≈2.3561945 须靠拆段绕开；evaluate 全用纯算术常量式，不写 sqrt()/abs()/"pi"/"π"/三角函数名；online 第二项不认 function id；verify angle 回读 [0,180] 无向角。
- 数值全经 Python 精确核算 + executor 同款 evalExprAt（Node 22）复核 30 项 evaluate、13 项 distance、3 项 angle 与 25 项关系断言（共 71 项 verify）全对；136 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。

## 用例 319（第一百三十轮 · 例153 · 不动点迭代与蛛网图：f(x)=(x−1)²+1 的超吸引/排斥不动点、等腰直角阶梯、误差平方律与线性主部）
- 自然语言：画出 f(x)=(x−1)²+1 与 y=x 的不动点迭代蛛网图，从 x0=0.5 出发展示收敛，并对比排斥不动点附近的发散。
- 期望行为：
  - 先读状态→规划（脑内符号计算）：f(x)=x ⇒ x²−3x+2=(x−1)(x−2)=0，两不动点 A(1,1)/B(2,2)；f'(x)=2x−2 ⇒ f'(1)=0（超吸引，|f'|<1）、f'(2)=2（排斥，|f'|>1）。A 附近 e=x−1 满足 f(1+e)−1=e² ⇒ e_{k+1}=e_k² 二次收敛：x0=0.5、x1=1.25、x2=1.0625、x3=1.00390625、x4=1.0000152587890625（e0=−0.5、e1=0.25、e2=0.0625、e3=0.00390625、e4=1.52587890625e−5）；B 附近 e=x−2 满足 f(2+e)−2=2e+e² ⇒ 排斥侧 2.1→2.21→2.4641→3.14358881（误差 0.1→0.21→0.4641→1.14358881）。蛛网阶梯从对角线 C_k=(x_k,x_k) 竖直到曲线 Q_k=(x_k,x_{k+1})，再水平回对角线 C_{k+1}=(x_{k+1},x_{k+1})，每步竖段与横段等长；所有点 fixed:true。
  - 命令序列：`function f1 "(x-1)^2+1" [0,2.6]` → `point O/T` → `line lDiag` → `point A/B/C0..C4/Q0..Q3/Dr0..Dr2/Qr0..Qr2×19` → `segment v1..v4/h1..h4/vr1..vr3/hr1..hr2×13` → `style×32` → `label×2` → `verify evaluate×25`（纯算术常量式核 f'(1)/f'(2)、不动点方程、4 步收敛与 e² 律、3 步排斥与 2e+e² 律）→ `distance×15`（竖/横段等长 0.75/0.1875/0.05859375/0.0038909912109375 与排斥侧 0.11/0.2541/0.67948881、|AC4|=√2·e4≈2.1579186e−5、|AB|=√2≈1.4142136）→ `angle×3` → `perpendicular×3` → `online×10`（C0..C4/A/B/Dr0..Dr2 在 lDiag 上）→ `collinear×1` → `inspect` 回读 34 个 id。
  - 注意：协议无 fixedPoint/cobweb/iterate op、verify 无 kind:fixedPoint/convergence/stability；从对角线起步比教材从 x 轴起步省去引导段、迭代序列一致，别把竖段终点与横段终点搞反；evaluate 全用纯算术常量式（"(0.5-1)^2+1"、"2*0.1+0.1^2"），不写 sqrt()/abs()/"pi"/"π"/三角函数名/滑动条名；online 第二项不认 function id，Q_k 在曲线上用 f(x_k)=x_{k+1} 的 evaluate 核；distance 为欧氏距离，A/B/C4 均在 y=x 上，|AB|=√2 而非 1；先创建后引用、坐标数值化。
- 判定要点：必须同时体现「不动点方程与导数判稳定性」「逐步构造等腰直角蛛网阶梯」「超吸引二次收敛 e_{k+1}=e_k² vs 排斥线性主部 2e+e²」「纯算术自检」，与例141（线性递推特征方程）、例138（ε–δ 窗口）、例140（夹逼与单调有界）方向不同。

## 用例 320（第一百三十轮 · 例153 变式 · 只画收敛蛛网 / 换映射或初值 / 快照上改）
- 自然语言变式：①只画收敛蛛网；②换映射或换初值；③已有图快照上改。
- 期望行为：
  - 变式 A（只画收敛）：只留 f1/lDiag/A/C0..C4/Q0..Q3 与 v1..v4/h1..h4，配 f'(1)=0、不动点 1、4 步迭代 evaluate、8 项竖/横段 distance、∠C0Q0C1=90°、v1⊥h1 与 C0..C4/A 在 lDiag 上 verify，去掉 B/Dr*/Qr*/vr*/hr* 及排斥侧 expect，避免悬空引用。
  - 变式 B（换映射或初值）：从 x0=1.5 出发时 1.5→1.25→1.0625→1.00390625→1.0000152587890625（e0=0.5，少一步），须同步改 C0/Q0 与首段长度 0.25；改排斥初值 2.2→2.44→2.9936→5.96790496 时超出 y=x 对角线端点 T(2.6,2.6)，须延长 T 与 f1 的 from/to 或只取前两步；换映射 f(x)=x²/2+1 时不动点含无理数，须按新解析值重算并更新全部 evaluate/distance expect，别照抄 0.75、0.1875、0.05859375 与 0.0038909912109375。
  - 变式 C（快照上改）：先 inspect 回读 f1/lDiag/A/B/C0..C4/Q0..Q3/Dr0..Dr2/Qr0..Qr2 与 v*/h*/vr*/hr*；改初值或步数时同步 move 对应 C_k/Q_k（蜘蛛网段由点 id 定义会自动联动），新增步数补同名 continuation 段与 verify，删多余步按例31 remove 对应段与点，只补偏差 verify，不 clear 整板。
- 判定要点：换映射或换初值后竖段/横段端点、收敛阶判据与排斥误差主部必须同步更新；只 move 曲线点而不同步对角线点会使等腰直角阶梯与 distance expect 失败。

## TODO 交接更新（2027-01-01 第一百三十轮）
1. [本轮已完成] 例153 不动点迭代与蛛网图（f(x)=(x−1)²+1 超吸引/排斥不动点、等腰直角蛛网阶梯、二次收敛误差平方律与排斥线性主部）few-shot + docs 用例 319/320（纯提示词两文件纯追加、0 删改，executor/3D 分支/前端/appId 零改动）。
2. [已复核] 上一轮 TODO 候选经 grep 在 2D 正文复核："曲线积分/格林公式与面积（折线逼近）"0 次、"空间向量"0 次、"蛛网图/不动点"0 次独立例题（例141 只做线性递推特征方程，不涉及迭代映射与稳定性），本轮落实蛛网图。
3. [待办] 下一候选 few-shot：动手前 grep 复核——"曲线积分/格林公式与面积（折线逼近）"、"空间向量/立体几何 2D 投影示意（区别于 3D 命令）"、"牛顿迭代法切线逼近与收敛阶"等空白点；避开例4/15/16/21/23~25/30/34/36/37/46/50/65/82/87/94/96/98/100/101~153 已覆盖主题与 conic 圆锥曲线轨迹。
4. [待办] 例153 中 f1/lDiag、收敛蛛网阶梯与排斥对照段在真实 JSXGraph 目视确认（沙箱无头只做结构检查）。
5. [待办] 自检徽标 DOM / 收敛读数回画需改 js/board.js，非本任务职责。

## 已知限制（第一百三十轮追加）
- 例153（用例 319/320）：协议无 fixedPoint/cobweb/iterate op、verify 无 kind:fixedPoint/convergence/stability；靠 function/point/line/segment/style/label + verify evaluate|distance|angle|perpendicular|collinear|online 表达，不编 op/kind。
- evaluate 全用纯算术常量式（"(0.5-1)^2+1"、"2*0.1+0.1^2"），不写 sqrt()/abs()/"pi"/"π"/三角函数名/滑动条名；online 第二项不认 function id；verify angle 回读 [0,180] 无向角；distance 为欧氏距离（共线于 y=x 的 A/B 间距为 √2 而非横纵差 1）。
- 数值全经 Python 精确核算 + executor 同款 evalExprAt（Node 22）复核 25 项 evaluate、15 项 distance、3 项 angle、3 项 perpendicular、10 项 online、1 项 collinear（共 57 项 verify）全对；126 条命令白名单与依赖顺序校验通过。
- 本轮为纯提示词增量，沙箱无头环境只做文件结构与 2D 白名单一致性检查，不做真实 JSXGraph 渲染目视确认。
