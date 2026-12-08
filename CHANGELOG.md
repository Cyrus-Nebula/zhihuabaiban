# 变更历史

> 本文件收录从源码头部注释中移出的逐轮开发记录，仅作历史存档；源码仅保留职责与不变量说明。

## js/executor.js（原文件头历史注释）


本文件职责（命令协议执行）：measure 命令回读几何量，并经 execute 结果透传 value（见 case 'measure'），
  画板上生成的临时灰色读数不进注册表/文档（transient）。
其余分工：
  - 协议新增几何变换 op（reflect/rotate/translate）与 animate 命令：已完成（见 transform / animate 分支）。
  - read-back 闭环（测量→与预期不符则自动修正）：已在 js/board.js 的 aiSend() 前端驱动——执行命令后收集
    measure 的 value，回传给 LLM 二次核对并自动补发修正命令（对标大角几何 MCP 式读画板状态后改图）。
    本文件提供 clearMeasures() 供闭环在每轮自检前清掉上一轮的临时读数，避免堆积。
TODO(下一步): 1) 打磨自动修正策略（放宽/收紧"不符"判定阈值、支持多轮收敛、修正前先 diff 再改）；
  2) 前端可视化：在 AI 面板更清晰地呈现自检读数/修正动作（如"已自检：∠AHB=90.0° ✔ 已修正 1 处"）。

本轮（AI作图对标大角几何·增量·2026-11-07 第二轮）：
  (1) 新增 verify 声明式自检断言：把 measure 的 distance/angle/evaluate 求值抽成 measureValue()，
      叠加 expect/tol/rtol/expectRange 机器判定并回传 pass；此前注释声称 read-back 闭环已落地，
      实际 aiSend() 未接入，本轮在 js/board.js 补齐（verify pass:false → 一次【自检回读】修正轮，不递归）。
  (2) style 细粒度样式（兑现上一轮 TODO 交接项）：opacity/fillOpacity/strokeColor/fillColor/labelColor/labelSize；
      标签是独立 text 对象，单独 setAttribute。measure/verify 临时读数按 pass 着色（绿✓/红✗/灰·）。
TODO(下一步·本轮之后): 1) 多轮收敛（连续 2~3 轮 verify→修正，带上限与改动 diff，避免反复横跳）；
  2) [本轮已完成] 把 expect 扩展到"关系断言"（perpendicular/parallel/collinear/online/oncircle，残差≈0 复用 judgeMeasure；见 measureValue 新分支与 ai/board-prompt.js 例9、docs 用例 32~36）；
  3) 自检状态条可视化（"已自检 2 项，✘ 1 项，已修正 1 处"）。

本轮（AI作图对标大角几何·增量·2026-11-12 第二轮）：只改 2D 协议，3D 分支零触碰。
  (1) 恢复 move 增量修正命令（曾被 84815b71 简化掉）：就地改自由点坐标 / 滑动条当前值，
      不新建图元、不改注册表，execute 对 move 单独放行（跳过「id 重复定义」检查）；
      同 id 重新 point 会失败，自检自动修正改坐标一律走 move，依赖几何由 JSXGraph 联动刷新。
  (2) 新增 probeVerify(cmd) 并导出：静默复判一条 verify（只求值 + judgeMeasure 判定，
      不生成画板读数、不落文档），供 js/board.js 的多轮收敛闭环在每轮修正后复跑
      首轮原始 verify，用 pass 机器判定是否收敛，避免每轮堆一叠 ✔/✘ 文本。
TODO(下一步): 1) 自检状态条做成 AI 面板固定徽标（现为逐轮日志行）；
  2) 收敛判定引入"残差改善量"而不只数失败项（如 63°→85° 已接近，可再给一轮）；
  3) 收敛后把 probeVerify 的结果回画成最终 ✔ 读数（现在修正轮清掉临时读数，只留面板日志）。

本轮（AI作图对标大角几何·增量·2026-11-12 第四轮）：只改 2D 协议，3D 分支零触碰。
  补齐「读取画板状态」的实质短板：此前 describe() 只回 id(类型)（+滑动条值），AI 看不到
  已有元素的坐标/半径/定义域，因此在现有图形上继续构造（作高线、求外心、求交点）时只能猜坐标。
  本轮把状态升级为「数值快照」：点/交点/中点/glider 带当前坐标、直线/线段带两端点、圆带圆心与半径、
  多边形带顶点坐标、函数曲线带表达式与定义域、滑动条带当前值；execute 为 functiongraph 挂
  __aiExpr/__aiRange 供 describe 读取。快照带 60 元素 / 2200 字符上限，后端 context 上限同步放宽。
  配套：ai/board-prompt.js 新增「读取画板状态」规则 + 例12 few-shot、docs 回归用例 41/42。
TODO(下一步): 1) [本轮已完成 2026-11-13 第二轮] 新增 inspect 命令让 AI 主动查询任意元素数值（两阶段回读）；
  2) 自检状态条做成 AI 面板固定徽标；3) 收敛判定引入「残差改善量」而不只数失败项。

本轮（AI作图对标大角几何·增量·2026-11-13 第二轮）：只改 2D 协议，3D 分支零触碰。
  落实三处 TODO 一致的头号待办——新增 inspect 主动查询命令（两阶段回读，对标大角几何 MCP 式
  「读画板状态 → 再构造」）：AI 首轮可只发 inspect 读派生对象（交点/中点/圆心半径/滑动条值）的
  精确数值，js/board.js 把读数以【查询读数】回填，AI 第二轮据此输出构造命令。
  (1) 把 describe() 的单元素数值摘要抽成 elementSummary(id, el)，describe() 与 inspectValue() 共用，
      保证「状态快照」与「主动查询读数」格式严格一致；describe() 输出行为不变。
  (2) 新增 inspectValue(cmd)：支持 id / ids:[] / ids:"__all__"（不给即查全部）；只读注册表，
      不创建任何画板对象、不画临时读数、不进注册表/文档；未知 id 返回 "id(不存在)" 而不抛错；
      读数带 60 元素 / 2200 字符双上限，经 execute 的 {reading:{items,text}} 透传给前端闭环。
  (3) build() 与 execute() 新增 inspect 分支（在 registry.set 之前 continue，避免把纯数据对象注册成图元）。
  配套：ai/board-prompt.js 命令清单登记 inspect +「主动查询」小节 + 例16；docs 回归用例 47/48。
TODO(下一步): ① inspect 支持带 x 直接查函数值 / 两点距离等派生量（现可用 measure evaluate 替代）；
  ② 自检状态条做成 AI 面板固定 DOM 徽标；③ 收敛判定引入「残差改善量」；
  ④ 收敛后把 probeVerify 结果回画成最终 ✔ 读数。

本轮（AI作图对标大角几何·增量·2026-11-13 第四轮）：只改 2D 协议，3D 分支零触碰。
  落实上一轮 TODO 头号待办①——inspect 派生量查询（AI 不再需要心算 / 猜派生数值）：
  (1) 新增 deriveName(d) / deriveReading(d)：复用 measureValue 的 8 种 kind 求值，
      格式 "|AH|=4.000" / "∠AHB=90.0°" / "evaluate(x^2-4,x=2)=0.000"；
  (2) inspectValue(cmd) 追加三种写法：顶层 kind 简写、derive 数组批量、id + x / xs 查已注册函数值；
      单条求值失败宽容降级为 "xxx(?)"，不整批失败；reading 新增 derived 数组，text 合并摘要与派生量；
  (3) 纯查派生量（未给 id/ids）时不再默认列出全部元素，避免读数噪音；旧 inspect 形态输出逐字节不变。
  零改动 js/board.js：读数仍走既有【查询读数】两阶段回读（isTransient 已含 inspect，registry.set 前 continue）。
  配套：ai/board-prompt.js 命令清单登记 +「派生量查询」小节 + 例18；docs 回归用例 50~52。
TODO(下一步): ① 自检状态条做成 AI 面板固定 DOM 徽标；② 收敛判定引入「残差改善量」；
  ③ 收敛后把 probeVerify 结果回画成最终 ✔ 读数；④ derive 支持「符号化简」输出（如顶点式配方）；
  ⑤ 给 inspect 派生量补无头单测脚本并纳入仓库 tests/。

动态联动：凡是能写常数的地方（point 的 x/y、circle 的 radius）都可以写滑动条 id，
执行器会把它翻译成取值函数，拖动滑动条时几何体实时跟着变。
函数曲线的 expr 里直接写滑动条 id 即可（JSXGraph 会自动替换成 .Value()）。

本轮（AI作图对标大角几何·增量·2026-11-14 第三轮）：只改 2D 协议，3D 分支零触碰。
  落实上一轮 TODO 交接项④「derive 支持符号化简」——新增 inspect 派生量 kind:"vertex"
  （二次函数顶点式配方，对标大角几何的符号计算）：AI 不必心算配方，画板直接回读
  「y=a(x-h)^2+k / 顶点 / 对称轴 / 最值」，再把精确数字写进 point / line / verify 期望值。
  (1) 新增 quadraticCoeffs(expr)：复用 evalExprAt 在 x=-1,0,1 三点取值反推 a,b,c，
      再以 x=2 校验确为二次多项式（非二次式 / 含不可求值变量一律宽容降级，不抛错）；
      因此 (x-2)^2-3 / 2*x^2+8x+3 等任意可求值写法都能配方，无需另写符号解析器。
  (2) 新增 vertexReading(d)：表达式可取 d.expr，或按 d.id / target / of[0] 读已注册函数的
      __aiExpr；输出单条文本读数，走既有 reading.text →【查询读数】链路，js/board.js 零改动。
  (3) deriveName / deriveReading 各加一个 vertex 分支；既有 8 种 kind 行为逐字节不变。
  配套：ai/board-prompt.js 命令清单登记 +「符号化简 / 顶点式配方」小节 + 例21；docs 用例 55/56。
  未触碰 3D 分支 / editor.html / appId / js/board.js。
TODO(下一步): ① 圆锥曲线第二定义（焦点-准线）few-shot 或 conic/locus 协议；
  ② 自检状态条做成 AI 面板固定 DOM 徽标；③ 收敛判定引入「残差改善量」；
  ④ 收敛后把 probeVerify 结果回画成最终 ✔ 读数；⑤ 给 2D inspect 派生量补入库无头单测脚本。

本轮（AI作图对标大角几何·增量·2026-11-15 第二轮）：只改 2D 协议，3D 分支零触碰。
  落实三处 TODO 一致的头号待办「圆锥曲线 / conic 协议」——新增原生 conic 命令（对标大角几何
  「自研数学 DSL / 符号计算」）：此前画椭圆/双曲线/抛物线只能让 AI 手算 a,b,c 再拼两条
  functiongraph（定义域截断、上下半支拼接、焦点方向都易错），或逐点插值猜坐标。
  (1) 新增模块级纯函数 conicSpec(cmd, refs)：把语义参数统一换算成参数曲线 at(t)（t∈[0,1]）；
      ellipse 支持第一定义 foci+sum 与标准式 center+a+b(rotate)，hyperbola 支持 foci+diff
      与标准式，parabola 支持第二定义 focus+directrix 与标准式 vertex+p；非法/退化参数抛错。
  (2) build() 新增 conic 分支：board.create('curve',[fx,fy,0,1]) 绘制，双曲线两支之间返回
      [NaN,NaN] 断开（与 function 的 ymin/ymax 裁剪同理），挂 __aiExpr/__aiRange/__aiConic。
  (3) elementSummary() 在 curve 分支前加 __aiConic 分支，describe()/inspect 的数值快照能回读
      圆锥曲线类型与 a/b/p/中心；既有元素摘要输出逐字节不变。
  配套：ai/board-prompt.js 命令清单登记 conic +「圆锥曲线」小节 + 例23/例24 few-shot；
  docs/AI作图回归用例清单.md 用例 59~61。未碰 3D 分支 / editor.html / appId / js/board.js。
TODO(下一步): ① 圆锥曲线第二定义通用离心率形式（focus+directrix+eccentricity 覆盖 e<1/=1/>1）；
  ② 自检状态条做成 AI 面板固定 DOM 徽标；③ 收敛判定引入「残差改善量」；
  ④ 收敛后把 probeVerify 结果回画成最终 ✔ 读数；⑤ 给 2D 协议补入库无头单测脚本。

本轮（AI作图对标大角几何·增量·2026-11-15 第四轮）：只改 2D 协议，3D 分支零触碰。
  落实上一轮 TODO 交接项④「其它易错图形」中最该由执行器兜底的一项——原生 regularPolygon 命令：
  此前例20 只能教 AI 手算 cos(2πk/n) 逐个 point（1.732 抄错、内接/外切半径混淆、外切顶点
  放错到 R 而非 R/cos(180°/n)，回归用例 54 至今仍是 ⬜ 待验证），属于「让 AI 做符号计算」的
  反模式。本轮把三角换算收进执行器（对标大角几何自研 DSL / 符号计算）：
  (1) 新增模块级纯函数 regularPolygonSpec(cmd, refs)：支持 center + radius / circle（读已画圆的
      圆心半径）/ vertex（已有点定首顶点）三种定半径方式，sides 3~24，inscribed/circumscribed
      （含中文别名）、rotate、vertexIds；非法参数一律抛错、不产生任何元素，便于无头回归。
  (2) build() 新增 regularPolygon 分支：n 个顶点落成独立可引用的 point（fixed:true 防拖变形）
      + 1 个 polygon；center 是点 / radius 是滑动条时顶点坐标写成函数，动态联动；
      挂 __aiExpr/__aiRegular/__aiRegularVertexIds。
  (3) elementSummary() 在 polygon 分支前加 __aiRegular 分支，describe()/inspect 能回读
      「regularPolygon:inscribed@n=6,中心(0,0),R=2,旋转0°,顶点[hex1 …]」；remove() 删主图元时
      联动清掉派生顶点，避免孤儿点占 id。既有元素摘要 / 命令执行结果逐字节不变。
  配套：ai/board-prompt.js 命令清单 +「正多边形」小节 + 例26/例27 few-shot；
  docs/AI作图回归用例清单.md 用例 65~69。未碰 3D 分支 / editor.html / appId / js/board.js。
TODO(下一步): ① 给 2D 协议补入库无头单测脚本（regularPolygonSpec 优先）；② 自检状态条固定 DOM 徽标；
  ③ 收敛判定引入「残差改善量」；④ 其它易错图形（弓形面积阴影、函数图像对称演示）；
  ⑤ 正多边形支持「给定一条边 two vertices」定半径/朝向的写法。

本轮（AI作图对标大角几何·增量·2026-11-16 第五轮）：只改 2D 协议，3D 分支 / editor.html / appId 零触碰。
  落实上一轮 TODO 交接项⑤「给定一条边的两个顶点定半径/朝向」——给 regularPolygon 新增 edge:[A,B] 写法，
  把「已知一条边 → 求正 n 边形中心」的三角换算也收进执行器（对标大角几何自研 DSL / 符号计算）：
  (1) regularPolygonSpec 新增 edge 分支：边长 s=|AB| → 边心距 a=s/(2tan(π/n))、顶点半径=s/(2sin(π/n))，
      中心 = AB 中点 ± a·单位法向（side:left/right、中文「左」「右」、flip:true 选侧），
      内接 radius=顶点半径、外切 radius=边心距；rotate 由 A 的极角反推使第 0 个顶点正好落在 A 上；
      edge 与 center/radius/circle/vertex/rotate 互斥、端点重合/非法 side/非法数组一律抛错不注册。
  (2) 执行分支复用既有 polyRefs.point 解析 A/B（无新分支），edge 模式 centerEl/radiusGetter 均为 null、
      dynamic=false（顶点按推导值静态落成 fixed:true 的 point，与其它静态定义一致）；
      __aiExpr 仅在 edge 定义时加 ' def=edge' 标记，既有定义逐字节不变；__aiRegular.meta.definition='edge'
      供 describe()/inspect 数值快照继续回读中心/R/旋转/顶点 id。
  配套：ai/board-prompt.js 命令清单登记 +「正多边形·edge」追加小节 + 例29 few-shot；
  docs/AI作图回归用例清单.md 用例 71/72。无头桩回归见本轮说明（旧定义结果逐项对照不变）。
TODO(下一步): ① [本轮已完成 2026-11-16 第六轮] 给 2D 协议补入库无头单测脚本（见 tests/board2d_regularPolygon_spec.mjs）；
  ② 自检状态条做成 AI 面板固定 DOM 徽标；③ 收敛判定引入「残差改善量」；
  ④ 其它易错图形（弓形面积阴影、旋转相似——函数图像对称演示已补，见例28）；
  ⑤ [本轮已完成 2026-11-16 第五轮] regularPolygon 支持「给定一条边两个顶点」定半径与朝向（edge:[A,B]）；
  ⑥ edge 支持「给定边 + 一个已有点在内部/外部」的朝向语义（toward 点），或边中点到中心的显式距离。

本轮（AI作图对标大角几何·增量·2026-11-16 第六轮）：只入库 2D 回归基建，改本文件头部注释 + 新增 tests/ 单测，
  3D 分支 / editor.html / appId 零触碰，执行逻辑零改动。
  落实连续多轮 TODO 交接项①——此前 regularPolygonSpec 的无头桩回归只在沙盒里临时跑，未入库，易随环境丢失。
  本轮新增 tests/board2d_regularPolygon_spec.mjs：直接 import 本模块导出的纯函数 regularPolygonSpec
  （Node 22 ESM 语法探测可直接加载 .js，无需 package.json），59 项断言全通过，覆盖：
  center+radius / circle / vertex / edge 四种定半径、inscribed/circumscribed 两模式、sides|n|edges 三别名、
  rotate 旋转、edge 的 side:left|right / flip / 数值换算、vertexIds 校验、12 类非法参数抛错、
  几何性质（顶点等距/边长公式/首顶点落点）与 expr 摘要逐字节冻结（防回放/状态回读格式回归）。
  运行：node tests/board2d_regularPolygon_spec.mjs。配套 docs/AI作图回归用例清单.md 用例 73。
TODO(下一步): ① [本轮已完成 2026-11-16 第六轮] regularPolygonSpec 无头单测入库；
  ② 把 conicSpec 也补入库无头单测（第一定义 foci+sum / 第二定义 focus+directrix+e / 三分支离心率）；
  ③ 自检状态条做成 AI 面板固定 DOM 徽标；④ 收敛判定引入「残差改善量」；
  ⑤ 其它易错图形（弓形面积阴影、旋转相似）；⑥ edge 的 toward 点 / 显式边心距朝向语义。

本轮（AI作图对标大角几何·增量·2026-11-16 第七轮）：只追加 2D 作图主干逻辑，
  3D 命令分支 / editor.html / appId / js/board.js 零改动，既有例1-29 few-shot 与命令执行语义逐字未动。
  落实连续多轮 TODO 交接项⑥ 的前半——给 regularPolygon 的 edge:[A,B] 新增 toward 点朝向语义：
  此前「以 AB 为一边补全正 n 边形」只能用 side:left/right 定侧，斜边 / 任意朝向的边上 AI 极易把
  左右判反（用户说的是「朝三角形内部 / 朝 C 点那侧补」）。本轮让 AI 直接引用状态快照里已有的点 id，
  执行器按 (A→B)×(A→T) 的符号自动取 left/right（MCP 式「读取画板状态 → 继续构造」的又一种入口），
  把朝向判定也交给符号计算，AI 不必自己判方位；toward 与 side/flip 互斥，T 落在 AB 所在直线上或
  引用不到点时整条命令抛错（不静默猜测），meta.towardSide 记录判定侧别供 describe()/inspect 回读。
  配套：js/executor.js 头部协议注释 + regularPolygonSpec JSDoc/edge 分支 + meta；
  ai/board-prompt.js 命令清单登记 toward、「正多边形·edge toward 点定侧」小节与例30 few-shot；
  tests/board2d_regularPolygon_spec.mjs 新增 toward 断言；docs/AI作图回归用例清单.md 用例 74/75。
  expr 摘要格式逐字节不变（toward 只改 center 数值），旧 59 项断言全部保持通过。
TODO(下一步): ① 把 conicSpec 也补入库无头单测（第一定义 foci+sum / 第二定义 focus+directrix+e / 三分支离心率）；
  ② 自检状态条做成 AI 面板固定 DOM 徽标；③ 收敛判定引入「残差改善量」；
  ④ 其它易错图形（弓形面积阴影、旋转相似）；⑤ edge 的「显式边心距」朝向语义
    （注意：边长 s 与边数 n 已唯一确定 a=s/(2tan(180°/n))，显式给 a 与「AB 是一条边」冲突，
     宜另立 center+apothem 定义或改由 center/vertex 表达，不要塞进 edge 破坏几何自洽）。

本轮（AI作图对标大角几何·增量·2026-11-17 第九轮）：只改 2D 协议，3D 分支 / editor.html / appId / js/board.js 零改动。
  落实「MCP 式读画板状态后修改图形」长期缺失的一环——新增原生 remove 命令：此前 executor 内部虽有
  remove(id)（供前端删除工具调用），但 AI 的 JSON 命令协议里没有这个 op，而提示词 / 回归清单却反复要求
  「先 remove 主图元再重发」，AI 根本发不出来；想改一个图元只能 clear 整板重画或 move 挪点。
  (1) 新增导出纯函数 planRemove(cmd, registry)：规范化 id / ids、拒绝 __all__ 与非法值（清空只能 clear），
      沿 JSXGraph 元素的 parents / childElements 依赖图做不动点 BFS 级联收集依赖者（与前端删除工具同语义，
      防悬空），补上 regularPolygon 派生顶点，按「依赖者先删、显式目标后删」排序；引擎无依赖信息时
      降级为只删显式项，不抛错、不误删。
  (2) execute() 前置 remove 分支（与 clear 同级，在 build 之前），删完回传 removed / missing；
      不存在的 id 宽容记入 missing，删完同名 id 可重新 point / regularPolygon 实现局部重画。
  前端零改动：aiSend() 的 isTransient 只含 measure/verify/animate/inspect，remove 会进 doc.commands
  可回放 / 可保存，自检修正轮与查询回读轮也不过滤它。配套 ai/board-prompt.js 命令清单登记 +
  「删除与局部重画」小节 + 例31，docs 用例 77/78，tests/board2d_remove_spec.mjs 无头单测 +
  tests/run-2d-specs.mjs 聚合入口（落实连续多轮 TODO ⑤）。
TODO(下一步): ① 自检状态条做成 AI 面板固定 DOM 徽标；② 收敛判定引入「残差改善量」；
  ③ 其它易错图形（弓形面积阴影、旋转相似）；④ 收敛后把 probeVerify 结果回画成最终 ✔ 读数；
  ⑤ remove 的级联在真实 JSXGraph 上目视确认（parents / childElements 形状因引擎版本而异，
    沙箱无头单测只能用 mock 依赖图覆盖）。

本轮（AI作图对标大角几何·增量·2026-11-17 第十一轮）：只改 2D 协议，3D 分支 / editor.html / appId / js/board.js 零改动。
  落实任务清单 §2「扩展 JSON 命令协议」里唯一未落地的一项——函数图像「分段裁剪 / 多区间定义域」。
  此前画「定义域 [-5,-1]∪[1,5]」「y=1/x 挖掉 x=0 附近」「tan(x) 断在渐近线」「只看 x<0 与 x≥2 两段」
  只能拆多条 function 各自 from/to 拼接（用例 11 的权宜做法）：同一函数占多个 id、样式要逐条重复、
  intersect of:[f1,…] 不知引用哪段、改一处要改一批。本轮把分段下沉成 function 原生能力：
  (1) 新增导出纯函数 parseFunctionSegments(cmd, from, to) + normalizeIntervals：
      segments:[[a,b],…] 白名单（多段并集）/ exclude:[[a,b],…] 黑名单（挖洞），可叠加；
      端点数值化（NaN/倒序自动归一、排序合并重叠相邻段、钳制到 from~to、上限 12 段、非法项静默丢弃不整批失败），
      返回 inRange(x) 与 summary，供无头单测直接 import（tests/board2d_function_segments_spec.mjs）。
  (2) case 'function' 把 seg.inRange(x) 接入原有 ymin/ymax 的「采样点记 NaN」路径（同一 JessieCode 编译闭包），
      区间外自动断开、多段之间不连线；未写分段时 active=false，走原整段出图路径，零回归。
  (3) 分段元数据挂 el.__aiSegments，describe()/inspect 数值快照回读「这条曲线画了哪几段」，
      AI 在已有曲线上继续构造 / 局部重画时不必猜定义域（对标大角几何 MCP 式读画板状态）。
  前端零改动：segments/exclude 随 doc.commands 一起回放 / 保存，后端 commandUsable 无字段白名单不会拦。
  配套：ai/board-prompt.js 命令清单登记 + 「函数图像分段裁剪」小节 + 例34 few-shot、
  docs 用例 81/82、tests 无头单测 + run-2d-specs.mjs 聚合入口。
TODO(下一步): ① 自检状态条做成 AI 面板固定 DOM 徽标；② 收敛判定引入「残差改善量」；
  ③ 收敛后把 probeVerify 结果回画成最终 ✔ 读数；④ 分段交界处的空心/实心端点标记（新 op 或 point+style 组合）；
  ⑤ 分段裁剪在真实 JSXGraph 上目视确认（NaN 断点是否如预期断开、线宽/颜色，沙箱无头只验证区间纯函数）。

本轮（AI作图对标大角几何·增量·2026-11-19 第十二轮）：只改 2D 协议，3D 分支 / editor.html / appId / js/board.js 零改动。
  落实连续多轮 TODO 交接项④——「分段交界处的空心 / 实心端点标记」：上一轮已做 function 分段裁剪（segments/exclude），
  但数学上「x∈[-5,-1)」与「x∈[-5,-1]」的端点开闭无法表达：AI 之前只能在区间端点附近另放 point，
  却因协议无点型样式而无法把端点画成空心圆 / 实心圆（默认 point 是 face:'o' 半透明填充，空心实心一个样）。
  本轮给 2D style 命令补点型样式能力，不改 point 创建协议（沿用既有 id 引用）：
  (1) 新增导出纯函数 stylePointSpec(cmd)：face（英文/中文别名归一到 JSXGraph 点型 o/[]/diamond/^/v/>/</+/-/|）、
      size（点大小，数值化钳制 1~20）、hollow:true（空心：face 默认 o + fillOpacity:0 + strokeWidth 保底 1.5）、
      solid:true（实心：fillOpacity:1 + 填充跟随描边色）、fillColor；未写这四类字段时 active=false，执行分支零回归；
      非法/非数字值宽容丢弃，不整批失败。供无头单测直接 import（tests/board2d_style_point_spec.mjs）。
  (2) case 'style' 在 el.setAttribute 之前并入 stylePointSpec 的属性；空心点用白底+描边实现"空心圆"观感，
      实心点把 fillColor 跟到本次 strokeColor（或元素现有描边色），避免"蓝心红边"；标签颜色逻辑零改动。
  配合分段裁剪的范式：function f1 segments → 端点处 point + style hollow/solid → verify 回读端点 id 存在。
  配套：ai/board-prompt.js 命令清单登记 + 「分段端点开闭（空心/实心）」小节 + 例35 few-shot、docs 用例 83/84、
  tests 无头单测 + run-2d-specs.mjs 聚合入口。
TODO(下一步): ① 自检状态条做成 AI 面板固定 DOM 徽标；② 收敛判定引入「残差改善量」；
  ③ 收敛后把 probeVerify 结果回画成最终 ✔ 读数；④ 分段裁剪 + 空心/实心端点在真实 JSXGraph 上目视确认；
  ⑤ 更多易错图形 few-shot（旋转体截面 / 极坐标曲线 / 含参不等式区域，需先确认执行器支持）。

本轮（AI作图对标大角几何·增量·2026-11-19 第十三轮）：落实 TODO⑤「极坐标曲线」——执行器支持确认可达，
  新增原生 polar 命令（对标大角几何「自研数学 DSL / 符号计算」强项）。此前画玫瑰线/心形线/螺线只能让 AI
  手算每个采样点的 (x,y) 再逐点 point 连 polygon，坐标难算、点数僵硬、变形无法参数化。
  (1) 新增导出纯函数 polarSpec(cmd)：expr 归一（变量 t/theta/θ）、from/to 极角范围（默认 0~2π，
      turns 圈数别名）、samples 采样数（默认 360，钳制 60~2000），端点数值化、非法参数抛错，
      返回 at(t)->[x,y]、summary、meta，供无头单测与 describe()/inspect 回读（与 conicSpec 同范式）。
  (2) case 'polar' 接入 board.create('curve', [fx,fy,from,to])（与 conic 同一引擎元素），
      r(t) 走 JessieCode 编译闭包、滑动条联动照旧生效，NaN 断点自动断开；
      __aiExpr/__aiRange/__aiPolar 挂元素供状态快照回读（MCP 式读状态）。
  (3) elementSummary() 在 curve 分支前加 __aiPolar 分支，describe()/inspect 回读 "polar:r(t)@..."。
  配套：ai/board-prompt.js 命令清单登记 + 「极坐标曲线」小节 + 例36 few-shot、docs 用例 85/86、
  tests/board2d_polar_spec.mjs 无头单测 + run-2d-specs.mjs 聚合入口。
  TODO(下一步): ① 自检状态条做成 AI 面板固定 DOM 徽标；② 收敛判定引入「残差改善量」；
    ③ 收敛后把 probeVerify 结果回画成最终 ✔ 读数；④ [本轮已完成] 极坐标曲线（例36 / 用例 85/86）；
    ⑤ 含参不等式区域（需先确认执行器是否支持区域填充）/ 旋转体截面 few-shot；
    ⑥ polar 曲线在真实 JSXGraph 上的采样密度 / NaN 断点渲染目视确认。

本轮（AI作图对标大角几何·增量·2026-11-19 第十四轮）：落实 TODO 交接项⑤「含参不等式区域」——
  确认 vendor/jsxgraphcore.js 原生注册 inequality 元素（接受 line / functiongraph 作边界）后，
  新增原生 inequality 命令（对标大角几何「数学 DSL / 区域填充」强项）。此前画 y≥x²-4 的可行域、
  线性规划阴影只能让 AI 手算大量采样点拼 polygon 近似：点数僵硬、边界锯齿、滑动条无法联动。
  (1) 模块级纯函数 inequalitySpec()：expr（函数边界 y=f(x)，容忍 "y<…"/"y>=…" 前缀）或
      boundary（已画直线/函数 id，MCP 式读状态）二选一；side（上/下/左/右 + 中英文别名）→ inverse
      映射、显式 inverse 优先；from/to 数值化交换、fillColor/fillOpacity（0.05~0.9 钳制）、strokeColor；
      非法参数抛错。纯归一不求值，供无头单测回归。
  (2) case 'inequality'：expr 走 JessieCode 编译成边界 functiongraph（滑动条联动、NaN 断开），
      boundary 走 resolve 引用已有图元；board.create('inequality',[boundaryEl],{inverse,fillColor,…})；
      __aiInequality/__aiExpr 挂元素供状态快照回读。
  (3) elementSummary() 在 curve 分支前加 __aiInequality 分支，回读 "inequality:y>… side=… fill=…"。
  配套：ai/board-prompt.js 命令清单登记 + 「不等式区域」小节 + 例37 few-shot、docs 用例 87/88、
  tests/board2d_inequality_spec.mjs 无头单测 + run-2d-specs.mjs 聚合入口。
  本文件只追加 2D 主干逻辑，3D 命令分支 / editor.html / js/board.js / appId 零改动。
  TODO(下一步): ① 自检状态条做成 AI 面板固定 DOM 徽标；② 收敛判定引入「残差改善量」；
    ③ 收敛后把 probeVerify 结果回画成最终 ✔ 读数；④ [本轮已完成] 含参不等式区域（例37 / 用例 87/88）；
    ⑤ 旋转体截面 few-shot；⑥ inequality 填充方向（inverse ↔ side）在真实 JSXGraph 上目视确认。

本轮（AI作图对标大角几何·增量·2026-11-19 第十五轮）：只改 2D 主干，3D 命令分支 / editor.html /
  appId / js/board.js 零改动。落实连续多轮 TODO「符号计算」强项——给 inspect 派生量新增 kind:"center"
  （与 kind:"vertex" 配方姊妹篇）：AI 画三角形四心（重心 / 外心 / 垂心 / 内心）此前只能心算坐标，
  外接圆/欧拉线/角平分线交点极易抄错，对标大角几何自研 DSL / 符号计算明显吃亏。
  (1) 新增模块级导出纯函数 triangleCentersFromPts(pts)：给三个顶点坐标，闭式解出重心（三顶点均值）、
      外心（两边中垂线线性方程组）、垂心（欧拉线 H=P1+P2+P3−2O）、内心（边长加权 a·A+b·B+c·C / 周长）
      及外接半径 R / 内切半径 r / 面积；共线退化时外心/垂心记 null 不抛错，非法参数抛错；供无头单测回归。
  (2) centerReading(d)：of:[A,B,C] 从 registry 读三点坐标（或 points:[[x,y],…] 直接给），复用纯函数，
      回一条文本读数，走既有 reading.text →【查询读数】两阶段回读链路，js/board.js 零改动。
  (3) deriveName / deriveReading 各加 center 分支；既有 8 种 kind 与 vertex 行为逐字节不变。
  配套：ai/board-prompt.js 命令清单登记 + 「符号计算 · 三角形四心」小节 + 例38、docs 用例 89/90、
  tests/board2d_center_spec.mjs 无头单测 + run-2d-specs.mjs 聚合入口。
  TODO(下一步): ① 自检状态条做成 AI 面板固定 DOM 徽标；② 收敛判定引入「残差改善量」；
    ③ 收敛后把 probeVerify 结果回画成最终 ✔ 读数；④ 旋转体截面 few-shot；
    ⑤ [本轮已完成] 三角形四心符号计算（例38 / 用例 89/90）；
    ⑥ center 的四心在真实 JSXGraph 上目视确认（坐标落点 / 共线退化）。


2026-11-23 追加（AI作图对标大角几何·符号计算）：inspect 派生量新增 kind:"roots" 二次函数符号求根。
  (1) 模块级导出纯函数 quadraticRoots(a,b,c)：按 Δ=b²−4ac 返回两实根 / 重根 / 无实根，供无头单测；
  (2) rootsReading(d)：表达式取 d.expr 或已注册函数的 __aiExpr，复用 quadraticCoeffs 采样反推 a,b,c，
      再交给 quadraticRoots 得交点 (x,0) 读数；只读、不画图元、走既有【查询读数】链路；
  (3) deriveName / deriveReading 各加 roots 分支；既有 kind 与 vertex/center 行为逐字节不变。
  配套：ai/board-prompt.js 命令清单登记 + 「符号计算 · 二次函数求根」小节 + 例42、docs 用例 97/98、
  tests/board2d_roots_spec.mjs 无头单测 + run-2d-specs.mjs 聚合入口。
  TODO: ① 三次/四次或任意函数数值求根；② 两函数交点的符号查询；③ roots 在真实 JSXGraph 落点目视确认。

2026-11-23 再追加（AI作图对标大角几何·符号计算）：inspect 派生量新增 kind:"zeros" 任意函数数值求根。
  roots/vertex 只吃二次多项式（靠 quadraticCoeffs 采样反推），三次以上 / 三角 / 指数等无解析求根公式的
  函数仍要 AI 心算猜零点。本轮给 derive 框架加通用数值求根：
  (1) 模块级导出纯函数 numericRoots(sample, opts)：区间等距扫描 + 变号二分 + 端点吸附+去重，Node 无头单测；
  (2) zerosReading(d)：表达式取 d.expr 或已注册函数的 __aiExpr，区间取 d.from/d.to（默认 -10~10），
      用 evalExprAt 采样后交给 numericRoots，回所有零点与交点 (x,0)；只读、不画图元；
  (3) deriveName / deriveReading 各加 zeros 分支；既有 kind 与 vertex/center/roots 行为逐字节不变。
  配套：ai/board-prompt.js 命令登记 + 「符号计算 · 任意函数数值求根」小节 + 例43、docs 用例 99/100、
  tests/board2d_zeros_spec.mjs 无头单测 + run-2d-specs.mjs 聚合入口。
  TODO: ① 两函数交点的符号查询（kind:intersections）；② zeros/roots 在真实 JSXGraph 落点目视确认。

2026-11-23 第二十一轮追加（inspect kind:"intersections" 两函数交点数值查询）：
  (1) 模块级导出纯函数 numericIntersections(sampleA,sampleB,opts)：复用 numericRoots 求 h=f−g 的零点，
      再把零点回代两条采样函数拿 y（取 (fa+gb)/2 抹平二分残差），不依赖 JSXGraph / DOM / registry；
  (2) intersectionsReading(d)：of:[f1,g1] 读两条已画函数的 __aiExpr（MCP 式读状态），
      或 exprs:["f(x)","g(x)"] 直接给表达式；只读、不画图元；
  (3) deriveName / deriveReading 各加 intersections 分支；既有 kind 与 vertex/center/roots/zeros 行为逐字节不变。
  配套：ai/board-prompt.js 命令登记 + 「符号计算 · 两函数交点数值查询」小节 + 例44、
  docs 用例 101/102、tests/board2d_intersections_spec.mjs 无头单测 + run-2d-specs.mjs 聚合入口。
  TODO: ① 相切交点的精确捕捉（h 不变号，现靠采样点吸附）；② 交点读数在真实 JSXGraph 落点目视确认；
  ③ 继续补易错图形 few-shot。
