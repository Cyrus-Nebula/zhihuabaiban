# 审计整改进度看板（000AAA v1.0）

- 整改依据：`docs/audit/000AAA.md`（《智绘几何（zhihuabaiban）工程审计与逐项修改说明》v1.0）
- 建立时间：2027-01-02
- 旧 8 个日常维护定时任务（3D 自研 / AI 对标大角）在**本表全部条目为 `[x]` 之前保持 PAUSED**，任何整改任务不得恢复、暂停或修改任何定时任务状态。
- 状态标记：`[ ]` 未开始 · `[~]` 进行中（有半成品/待验证）· `[x]` 已完成（必须附验收证据和 commit）
- 再次开工前先读本表；只认领自己泳道的条目，只改自己泳道的行。
- 遇到必须由用户在外部控制台完成的操作（Supabase Dashboard、Cloudflare 绑定/环境变量等），写入 `docs/audit/NEEDS-USER.md`，条目保持 `[~]`。

## 已确认决策（对话侧写入，所有泳道共同遵守）

- 2027-01-02：AI 限流/配额/熔断存储统一使用 **Supabase 表**（不采用 Cloudflare KV/D1）。表与原子 RPC 写进 `supabase/setup.sql`，开启 RLS 且不给 anon/authenticated 策略，只允许 service_role 访问；Cloudflare Functions 通过 `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` 环境变量调用。
- 2027-01-02：默认配额：未登录 401；登录用户每日 2D 对话 100 / 3D 100 / 图片 20 / 视频 5；单 IP 每分钟 20 次；全站每日 2000 次熔断（可用环境变量覆盖）。
- 2027-01-02：检测到 Supabase 项目 `gdurwjynamvzhsacpsna` 状态 INACTIVE（数据库暂不可访问），线上验证相关条目需等用户恢复项目后再验。

## 泳道分工（8 条整改线，每天 00/03/06/09/12/15/18/21 点）

| 时间 | 泳道 | 负责条目 | 负责文件（其他泳道文件不要动） |
| --- | --- | --- | --- |
| 00:00 | A1 安全鉴权与请求防护 | A-01、A-03 | `functions/api/ai/*`、`ai/shared/*`（新增）、`ai/ai-backend.js`、`ai/generate-backend.js`、`ai/board-backend.js` 仅入口鉴权/限流/请求读取处 |
| 03:00 | A2 账号云同步、本地代理与数据库审计 | A-02、A-04、A-05、A-06、A-07、D-03、D-04 | `server/local-proxy.mjs`、`js/auth.js`、`supabase/setup.sql`、`supabase/README.md`、`supabase/verify.sql`（新增） |
| 06:00 | B 测试与发布门禁 | B-01~B-06、TEST-05 | `package.json`、`package-lock.json`、`scripts/` 或 `tools/`、`tests/*`、`.github/workflows/*` |
| 09:00 | C1 提示词拆分与 3D 意图 | C-01、C-02、C-03 | `ai/board-prompt.js`、`ai/prompts/*`（新增）、`ai/board-backend.js` 仅提示词选择/3D 意图路由/token 预算函数 |
| 12:00 | C2 AI 接口语义、上游与模型治理 | C-04、C-05、C-06、C-07、C-08 | `ai/ai-backend.js`、`ai/generate-backend.js`、`ai/board-backend.js` 仅错误码与上游 fetch 调用处、`ai/models.js`、`js/models.js` |
| 15:00 | D1 前端资源、PWA 与隐私 | D-01、D-02、D-07、D-08 | `index.html`、`open.html`、`files.html`、`board.html`、`board3d.html`、`sw.js`、新增 `privacy.html` |
| 18:00 | D2 CSS 设计令牌与样式统一 | D-05、D-06、D-09 | `css/*.css`、`admin.html`、`reset.html`、`404.html`、`_headers` |
| 21:00 | E 结构拆分与文档收口 | E-01~E-07 | `js/board.js` → `js/board/*`、`js/board3d-executor.js` → `js/board3d/*`、`js/site-improve.js`、`README.md`、`DESIGN.md`、`docs/*`（`docs/audit/` 仅改本表行） |

> 共享文件（`ai/board-backend.js`、`js/auth.js` 等）只做最小行级改动；推送前必须 `git fetch origin && git rebase origin/main`，冲突时保留双方改动。

## 逐条进度

### 阶段 A：安全与数据正确性

- [~] A-01 AI API 身份验证、用户配额、IP 限流、全局熔断（SEC-01）｜证据：新增 `ai/shared/{auth,limits,gate,request}.js`，三个 Pages Functions 入口统一走 `gateAiRequest`：`authenticateRequest` 用 `Authorization: Bearer <用户令牌>` + `apikey: <service key>` 调 Supabase `/auth/v1/user` 服务端校验（不信任前端 user_id），匿名/过期/非法令牌分别 401 `UNAUTHENTICATED`/`TOKEN_EXPIRED`/`TOKEN_INVALID`；`consumeAiQuota` 走 `supabase/setup.sql` 第 7 节新增 `ai_rate_limits`、`ai_video_tasks` 表与原子 RPC `ai_consume_request`（两表开启 RLS 且不向 anon/authenticated 开放任何策略，仅 service_role；service key 只放 `apikey` 头、不进 Authorization Bearer）；默认登录用户每日 2D 100 / 3D 100 / 图片 20 / 视频 5、单 IP 每分钟 20、全站每日 2000 熔断（可用 `AI_QUOTA_DAILY_2D/3D/IMAGE/VIDEO`、`AI_IP_RATE_PER_MINUTE`、`AI_GLOBAL_DAILY_LIMIT` 覆盖）；超额 429 `RATE_LIMITED`/`QUOTA_EXCEEDED`、熔断 503 `CIRCUIT_OPEN` 均带 `Retry-After` 与统一结构 `{ok:false,code,message,error}`；视频 create 登记 taskId↔用户、query 校验归属，跨用户或未登记 taskId 返回 404 `TASK_NOT_FOUND` 且不触达上游；生成幂等键按用户隔离；审计日志仅记录 requestId/摘要 IP/摘要 userId/kind/model/status/耗时，不含提示词/邮箱/图片 base64；环境变量缺失或 Supabase 异常全部 fail-closed 503；`js/auth.js` 仅追加同源 `/api/ai/*` 请求自动附带 Authorization 头。验证：`node tests/ai_auth_guard.mjs` 62/62（匿名 401、有效 JWT、过期/非法 JWT、跨用户 taskId、额度耗尽、IP 限流、全局熔断、fail-closed、日志脱敏），`tests/ai_upstream_fetch.mjs` 61/61、`tests/architecture.mjs` 106/106、`tests/board3d_ai_branch.mjs` 116/116、`tests/models_consistency.mjs` 62/62 无回归。**待验证**：需用户在 Supabase SQL Editor 执行新版 `supabase/setup.sql`（见 `docs/audit/NEEDS-USER.md`）并确认 Cloudflare 生产环境变量后做线上验收 ｜提交：877a0bb
- [x] A-02 本地代理只监听 loopback、CORS 白名单、请求体上限（SEC-02）｜证据：`server/local-proxy.mjs` 重写——`server.listen(PORT, '127.0.0.1')` 仅监听 loopback（可用 `PORT` 覆盖端口，不提供监听地址覆盖）；CORS 去 `*` 改为白名单（默认 `http://localhost:8000`、`http://127.0.0.1:8000`，可用 `ALLOWED_ORIGINS` 扩展），带非白名单 `Origin` 的请求与 `OPTIONS` 一律 403 且不返回任何 `Access-Control-Allow-*` 头，白名单内 `OPTIONS` 204 + `Vary: Origin`；请求体按路由设上限（普通 JSON 1 MB，`/api/ai/run`、`/api/ai/board` 因可带图片 dataURL 设 8 MB），`Content-Length` 仅作快速拒绝、流式累计真实字节超限立即停止读取并 413（`Connection: close`）；仅接受 POST + `Content-Type: application/json`（非 POST 405 带 `Allow`，错误类型 415，未知路径 404）；请求体读取超时 30s 返回 408、单请求总处理超时 120s 返回 504（可用 `PROXY_BODY_TIMEOUT_MS`/`PROXY_TOTAL_TIMEOUT_MS` 覆盖），客户端断连即 `AbortController.abort()` 并把 `request.signal` 传给三个 handler 取消上游，响应流式回写带 `drain` 背压；未预期异常只在本机日志记录 `stack`，响应统一 `{ok:false,code:'PROXY_ERROR',error:'internal proxy error'}` 不泄堆栈/异常原文；启动日志打印仅监听 `127.0.0.1`、白名单与上限。验证（本机 Node 22 实测，临时脚本不入库）：`ss -ltnp` 仅见 `127.0.0.1:<port>` 无 `0.0.0.0`/`*`；14/14 通过（白名单 Origin OPTIONS 204 带 ACAO、非法 Origin 的 POST/OPTIONS 403 无 ACAO、无 Origin 的 OPTIONS 403、GET 405、未知路径 404、错 Content-Type 415、超大 Content-Length 413、2 MB 分块流式体 413、合法 POST 到达 handler、响应无 `.mjs:行号` 堆栈）；另测读体超时（`PROXY_BODY_TIMEOUT_MS=400` 半截请求）返回 408 `BODY_TIMEOUT`；`node --check server/local-proxy.mjs` 通过 ｜提交：43feb36
- [x] A-03 三条 AI API 统一请求大小限制与字段校验（SEC-03）｜证据：`ai/shared/request.js` 新增 `readJsonLimited(request, maxBytes)` 按流统计真实字节（Content-Length 仅作快速拒绝，超限立即 cancel 流并 413）；新增 `validateRunPayload` / `validateBoardPayload` / `validateGeneratePayload`：message 8000、context 8000、history ≤20 条且每条 ≤4000、run input ≤20000 字/≤100 条、prompt ≤2000、size 格式、嵌套深度 ≤8、顶层必须普通对象；图片仅允许 JPEG/PNG/WebP 的 base64 dataURL（拒绝 SVG/GIF/未知 MIME、空 dataURL、非法 base64），解码后 >5MB 返回 413；纯文本请求体 256KB、生成接口 64KB 上限；所有拒绝路径返回 400/413 统一结构且不回显请求原文；三个 Functions 入口与 `handleAiRun`/`handleBoardAi`/`handleGenerate` 直调路径均接入校验。验证：`node tests/ai_request_limits.mjs` 43/43 通过（超大 JSON、超长 message、过多/超长 history、错误 MIME、非法 dataURL、嵌套深度等全部在上游调用前被拒，合法图片与三接口合法请求仍 200），`tests/ai_auth_guard.mjs` 62/62、`tests/ai_upstream_fetch.mjs` 61/61、`tests/architecture.mjs` 106/106 无回归 ｜提交：16edefb
- [x] A-04 修复云端 3D 文件路由（DATA-01）｜证据：`js/auth.js` 的 `openCloudBoard()` 改为对 `data.mode` 做白名单归一（trim+小写，只接受 `2d`/`3d`，其他值/缺失按 `2d` 并 `console.warn`），`Store.upsert({id,name,mode,content})` 保留 id/name/mode/content 四项，跳转按 `mode` 选择 `board3d.html` 或 `board.html` 并保留 `?id=` 参数；`board3d.js`/`board.js` 启动即 `Store.get(id)` 还原内容与视图设置。验证（无头 Chromium + Playwright，真实加载 `js/auth.js`，stub supabase/Store，拦截导航）：5/5 用例通过——`3d`→`board3d.html?id=a%2F1`（id 正确编码）、`2d`→`board.html?id=b2`、非法 `webgl;drop`→`board.html?id=c3` 且 Store 落 `mode=2d`、缺失 mode→`board.html?id=d4`、` ' 3D ' `→`board3d.html?id=e5`；每个用例 Store 写入记录均含原 id/name/content 与归一后 mode；`node --check js/auth.js` 通过、`node tests/architecture.mjs` 106/106 通过 ｜提交：ad59ac9
- [ ] A-05 保留原始创建时间（DATA-02）｜证据：— ｜提交：—
- [ ] A-06 激活码明文不写审计表（SEC-04）｜证据：— ｜提交：—
- [ ] A-07 真实 Supabase 权限快照与手工配置核验（DB-01、DB-02）｜证据：— ｜提交：—

### 阶段 B：测试与发布机制

- [ ] B-01 修复/恢复 package scripts，不保留死脚本（TEST-01）｜证据：— ｜提交：—
- [x] B-02 完整测试聚合入口，失败非零退出｜证据：新增 `tests/run-all.mjs`——自动发现 `tests/` 下全部非 `run-` 前缀的 `*.mjs` 套件（本次 167 个：3D 151、2D 11、AI 3、架构 1、模型一致性 1，含 `board3d_persist.mjs` 与 WebGL 浏览器渲染 `board3d_webgl_render.mjs`），串行 `node` 执行、解析并累加各套件通过/失败/跳过断言数，失败套件回放输出尾部；任一失败/超时（`TEST_TIMEOUT_MS`，默认 300s）/无法启动均在结尾 `exit 1`，支持 `--list` / `--filter=` / `--bail`；`package.json` 仅把 `test` 脚本由不存在的 `tools/run-tests.mjs` 改为 `node tests/run-all.mjs`（其余死脚本 `check:smells`/`check:shell`/`lint:js` 的 `tools` 路径留给 B-01）；顺带修复 `tests/board3d_plane.mjs` 用 `git show` 读取数 MB 提示词文件时 `execFileSync` 默认 1MB `maxBuffer` 报 ENOBUFS 的测试缺陷（显式放大到 64MB）。验证：`node tests/run-all.mjs` 167/167 套件通过（断言通过 439088 / 失败 0 / 跳过 0 / 超时 0，耗时 54s）；临时注入失败套件（exit 1）时总命令真实退出码 1，`--filter` 无匹配退出码 1；干净 clone + `npm ci` 后 `npm test` 同样 167/167、exit 0 ｜提交：70d3681
- [ ] B-03 补充 Playwright / GitHub Actions CI（TEST-02）｜证据：— ｜提交：—
- [ ] B-04 WebGL 关键组不允许无条件 SKIP（TEST-04）｜证据：— ｜提交：—
- [x] B-05 增加 lockfile / engines，干净环境可复现安装｜证据：`package.json` 增加 `engines.node: ">=20"`；新增 `package-lock.json`（lockfileVersion 3，188 个包，`resolved` 全部指向 `https://registry.npmjs.org` 且带 integrity，无任何私有镜像地址；devDependencies 版本声明未改动）。验证：临时空目录仅放 `package.json`+`package-lock.json` 执行 `npm ci --ignore-scripts` 成功（188 packages，eslint 9.39.5 / prettier 3.10.3 / stylelint 16.26.1）；另在干净 clone（含 70d3681、5b3ab41）中 `npm ci` 成功且 `npm test` 167/167 通过（439088 断言 / 0 失败） ｜提交：5b3ab41
- [ ] B-06 3D 持久化测试使用真实 serializer（TEST-03）｜证据：— ｜提交：—
- [ ] TEST-05 修正架构测试过期说明数字（137 → 实际条数）｜证据：— ｜提交：—

### 阶段 C：AI 提示词与后端性能

- [ ] C-01 拆基础 prompt 与专题 prompt，按意图加载（AI-01、PERF-03）｜证据：— ｜提交：—
- [ ] C-02 3D 意图注册表，替换超长 OR 表达式（AI-04）｜证据：— ｜提交：—
- [ ] C-03 全模型统一 token 预算｜证据：— ｜提交：—
- [x] C-04 上游 fetch 超时、取消、重试、幂等（AI-03）｜证据：新增 `ai/upstream.js`（`fetchWithTimeout` 超时/取消/有限重试 + `readBodyText` 正文时限与 cancel + `UpstreamError` code↔状态表）；`ai/board-backend.js`、`ai/ai-backend.js`（流式长持 AbortController，断开即中止上游流）、`ai/generate-backend.js` 全部接入，超时→504 / 客户端取消→499 / 断网→502 且带 `code`；视频 create 不自动重放并加幂等登记表（`idempotencyKey` 优先、否则模型+提示词+尺寸短时哈希，TTL 120s）；`node tests/ai_upstream_fetch.mjs` 61/61 通过（真实挂起 HTTP 服务验证超时与取消真正生效）；`node --check` 三后端 + 新模块通过；`tests/board3d_ai_branch.mjs` 116/116、`tests/architecture.mjs` 106/106 无回归 ｜提交：67bb179
- [x] C-05 统一模型元数据源（AI-05）｜证据：新增单一来源 `ai/models.catalog.json`（id/label/kind/vision/async/endpoint/maxInputTokens/status/deprecatedAt + retired 列表）与生成器 `ai/models.gen.mjs`（生成 `ai/models.js`、`js/models.js`，两产物带自动生成头）；新增 `tests/models_consistency.mjs` 62/62 通过（catalog 自洽、后端产物与 catalog 字段级一致、前端与后端一致、已下线 `glm-4-flash` 被白名单拒绝、README 计数/条目不再出现已移除模型）；README 删掉失效 `glm-4-flash` 行并改为 8 款/6 款对话/5 款不裁剪，注明唯一来源 ｜提交：4d16b12
- [ ] C-06 HTTP 错误码与 Retry-After（AI-02）｜证据：— ｜提交：—
- [ ] C-07 生成图片尺寸白名单（AI-06）｜证据：— ｜提交：—
- [ ] C-08 生成图片上游 URL 协议白名单（AI-07）｜证据：— ｜提交：—

### 阶段 D：前端与渲染质量

- [x] D-01 去除重复资源引用（HTML-01、HTML-02）｜证据：`index.html`、`open.html` 各只保留 1 条 Manrope 字体样式（删除 `media=print/onload` + `<noscript>` 双份写法，改为普通 `link`，去掉内联事件）；`files.html`、`templates.html` 删除重复的 `/js/store.js` 并统一为无 query 引用（与 `sw.js` 预缓存及其他页面一致，依赖顺序 store→auth→page-shell 不变）。无头 Chromium（本地 HTTP 服务，统计实际发出的请求）：index/open/files/templates 四页字体 1/1/0/0 条、store.js 1/0/1/1 条，页内无 pageerror；`files.html` 功能回归：列表 2 条、统计 2、删除后 1 条、`Store.importFile` 后 2 条、导出 `立体测试.json` 成功，`Store` 仅定义一次；`node tests/architecture.mjs` 106/106 通过 ｜提交：dd74a1b
- [~] D-02 统一第三方依赖版本，固定 Supabase 构建（HTML-03）｜证据：`index.html`、`files.html`、`board.html`、`board3d.html`、`templates.html`、`quickstart.html`、`generate.html`、`about.html` 共 8 页的 Supabase CDN 由 `@2` 固定为 `@2.121.0`（固定地址与当时 `@2` 解析结果 2.121.0 的 sha384 一致）；`index.html`/`open.html` 的 Manrope 字体由 `@5` 固定为 `@5.3.2`（sha384 与 `@5` 一致）；新增 `docs/DEPENDENCIES.md` 记录依赖版本、引用页面与升级回归要求。无头 Chromium：8 页均只请求 `.../supabase-js@2.121.0` 且 `window.supabase.createClient` 为 function、无 pageerror；`node tests/architecture.mjs` 106/106。**未完成**：`admin.html`、`reset.html` 属 18:00 泳道文件范围（本泳道按约束未改），仍为 `@2`，需 18:00 泳道同步为 `2.121.0` 后本条目方可转 [x] ｜提交：95ec9c9
- [ ] D-03 Auth 订阅可释放（AUTH-01）｜证据：— ｜提交：—
- [ ] D-04 Dialog 焦点管理与读屏支持（AUTH-02）｜证据：— ｜提交：—
- [~] D-05 统一 CSS tokens 与 layers 收敛（CSS-01、CSS-03）｜证据：**部分完成**。已做：`app.css` 仍是唯一令牌源，迁入 `pages.css`/`app.css` 的功能页样式全部改用 `--card`/`--line`/`--ink`/`--muted`/`--brand`/`--bg`，未新增颜色字面量；同一组件不再两处定义（`style.css` 删除 `.admin-*`/`.code-chip`/`.pill*`，`site-improve.css` 删除 `.nf-*`，reset 的失效提示并入既有 `.auth-warn`）；`pages.css` 内 `!important` 计数为 0（admin/reset 不再依赖 `style.css` 的 `.hidden{display:none!important}`）。剩余：`style.css`/`unslop.css`/`redesign.css`/`board-ui.css`/`site-improve.css` 之间重复选择器（`.site-nav`、`.steps`、`.btn-primary`、`.section-title` 等）与 `redesign.css`(229 处)/`board-ui.css`(99 处) 的 `!important` 未收敛，`@layer` 顺序未引入——这些文件服务首页/画板/3D 画板，须逐页迁移+截图回归，不能一次性合并。详见 `docs/audit/D2-style-migration.md` ｜提交：e4ac047（部分）
- [x] D-06 分页迁移旧 CSS 页面（CSS-02、HTML-04）｜证据：`admin.html`、`reset.html`、`404.html` 样式入口统一为 `/css/app.css`+`/css/pages.css`，三页**不再引用 style.css**（404 同时摘掉 site-improve.css）；内联 `<style>` 2 块、内联 `style=` 7 处全部清零（改用 `.admin-table-wrap`/`.reset-brand`/`.auth-title-center`/`.nf-title`/`.nf-text` 等类）；新增 `css/pages.css`「功能页」小节（`.hidden`/`.btn-ghost`/`.toast`/`.admin-*`/`.nf-*`）与 `css/app.css` 重置页布局+`.auth-ok`；`style.css`、`site-improve.css` 删除对应旧块（同一组件单一来源）；`admin.html`/`reset.html` 的 Supabase CDN 同步为 `@2.121.0`（D-02 可据此核销）。验证（无头 Chromium+Playwright，本地静态服务）：admin(默认/面板)、reset(失效提示/表单)、404 三页 × 1440×900/1024×768/390×844 共 21 张截图，`pageerror` 0、console error 0、横向溢出 0；兄弟子页 `about.html`、`files.html` 截图与迁移前**逐像素一致**（共用 pages.css 无回归）；计算样式抽查：`.admin-card` 圆角 14px、`#gate/#panel/#toast` 显隐与 `position:fixed` 正确、reset 卡片 420px、404 标题字号 56px 与原值一致；功能抽查：reset 表单提示「两次输入的密码不一致」「密码至少 8 位」、404 `/resources`→`/index.html#templates` 跳转、admin 表格滚动容器与 toast 均正常；删除旧块后 index/board/board3d/open/files/templates/about/quickstart/generate/editor 上 `.admin-*`/`.code-chip`/`.pill`/`.nf-*` 命中数全为 0；`tinycss2` 解析 pages.css(98 规则/391 声明)、app.css(82 规则/371 声明) 语法错误 0。记录见 `docs/audit/D2-style-migration.md`。遗留：`editor.html` 仍只引 style.css（不在本泳道文件清单） ｜提交：e4ac047
- [ ] D-07 修复 SW 资源清单、预缓存与路由回退（SW-01、SW-02、SW-03）｜证据：— ｜提交：—
- [ ] D-08 加入隐私告知（PRIV-01）｜证据：— ｜提交：—
- [ ] D-09 分阶段收紧 CSP unsafe-inline（SEC-05）｜证据：前置审计已做（见 `docs/audit/D2-style-migration.md`：index/board/board3d/generate/open/files/templates/admin/reset/404 共 9 页仍有内联 `<script>`，`js/page-shell.js` 还会写 `style="…"` 属性，故全局 `script-src`/`style-src` 的 `'unsafe-inline'` 现阶段不能直接移除；本泳道三页已把内联 `<style>` 与 `style=` 清零，具备按路径收紧的前置条件，但按路径改 `_headers` 需先与他泳道页面/脚本排期，`_headers` 本次未改）｜提交：—

### 阶段 E：代码结构和文档收口

- [ ] E-01 拆分 `js/board.js`（PERF-01/PERF-02）｜证据：— ｜提交：—
- [ ] E-02 拆分 `js/board3d-executor.js`（PERF-02）｜证据：— ｜提交：—
- [ ] E-03 收敛 `js/site-improve.js`（PERF-04）｜证据：— ｜提交：—
- [x] E-04 文档管理员流程以 SQL 为准（DOC-01）｜证据：以 `supabase/setup.sql` 为事实源（`handle_new_user` 固定写 `role='user'`/`membership='none'`、`set_admin()` 已 drop、`admin_emails()` 仅人工核对且撤销执行权）。`README.md` 4 处改写：Cloudflare 变量备注、Supabase 准备第 3 步、后端准备段、管理员章节——删除「邮箱自动提权」与 `select public.set_admin(...)` 操作说明，统一为 Supabase Dashboard → Table Editor → `profiles.role='admin'`（改完重新登录刷新 JWT），并注明 `admin_emails()` 仅作人工核对、不参与注册触发器；`DESIGN.md` 管理员判定/管理员权限两处同步为 `profiles.role='admin'`。`supabase/README.md` 核对已与 SQL 一致（未改）。验证：`grep -n "set_admin\|自动提权" README.md DESIGN.md` 仅剩「已删除 `set_admin()`」「不按邮箱自动提权」的说明性文字、无操作指引；`node tests/models_consistency.mjs` 62/62、`node tests/architecture.mjs` 106/106 通过 ｜提交：768feb0
- [x] E-05 修正 3D 入口与模型清单说明（DOC-02、DOC-03）｜证据：`README.md` 技术路线表重写为三列——`board.html`（自研 2D·JSXGraph）/`board3d.html`（自研 3D·Three.js，首页「立体画板」与工作台 `mode:'3d'` 路由入口）/`editor.html`（旧大角 SDK 编辑器，已无页面入口、待下线），纠正「editor.html 是 3D 入口」的误述；明确两块自研画板 AI 共用 `/api/ai/board`（3D 带 `mode:'3d'`），旧编辑器走 `/api/ai/run`；文件结构补 `board3d.html`/`js/board3d*.js`/`libs/three/` 并标注 `editor.html` 为旧页；删除「3D 画板需填 appId」两处（部署步骤与 FAQ），改为自研 3D 不需要 appId、旧编辑器才需要；模型表加「最后核验日期 2027-01-02」并标注上下文/额度为易变信息，与 `ai/models.catalog.json` 一致（6 对话 + 2 生成 = 8 款）；新增「离线与联网边界」小节区分离线能力（绘制/导出/离线 HTML/嵌入，JSXGraph+Three.js 本地 vendor）与必须联网的能力（AI 接口、Supabase 登录/同步/会员）；`supabase/README.md` 部署段只保留 `main` 生产分支、回退改为 Pages Rollback/`git revert`，删除 `supabase-migration` 与切回 D1 旧分支指引；`server/local-proxy.mjs` 顶部注释仅改模型清单行（7 款→6 款，删已下线 `glm-4-flash`）。验证：`node --check server/local-proxy.mjs` 通过、`node tests/models_consistency.mjs` 62/62、`node tests/architecture.mjs` 106/106 通过 ｜提交：9c172e9
- [ ] E-06 历史规范归档，当前规则与历史分离（DOC-04）｜证据：— ｜提交：—
- [ ] E-07 本地工程 ID 来源不再只靠 Math.random（PERF-05）｜证据：— ｜提交：—

## 全部完成的判定

所有条目均为 `[x]`、且 `docs/audit/000AAA.md` 第 15 节验收标准逐条复核通过后，在下方记录验收结论。**完成标记只由最终验收步骤写入**。

- 验收状态：未完成
- 验收结论：—

## 线上热修记录（非审计条目，后续泳道不得回退）

- 2027-01-02 `27b8f2a`：所有 HTML 的 `supabase-config.js` 加 `?v=key2`、SW 缓存升 `geora-shell-v5`，修复旧 anon key 被 Service Worker 缓存导致 `Legacy API keys are disabled`。
- 2027-01-02 `46da4e1`：所有 HTML 的 `js/auth.js` 加 `?v=ai1`、SW 缓存升 `geora-shell-v6`、JS/CSS/HTML 改 network-first（离线回退缓存），修复 A-01 上线后新版 `auth.js` 被旧 SW 缓存锁死、已登录用户 AI 请求不带 `Authorization` 而报「请先登录后再使用 AI 功能」。
- **约束**：D-07（SW 整改）必须保留「HTML/JS/CSS network-first + 离线回退」与配置/认证脚本的版本参数，避免再次出现部署被旧缓存锁死。
