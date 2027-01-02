# 泳道 D2：CSS 设计令牌与样式统一 — 迁移记录与验证方法

> 对应 `docs/audit/000AAA.md` 条目 D-05（CSS-01、CSS-03）、D-06（CSS-02、HTML-04）、D-09（SEC-05）。
> 负责文件：`css/*.css`、`admin.html`、`reset.html`、`404.html`、`_headers`。
> 本文是 D2 泳道的执行日志与验证说明，每次改动追加一节，不重排旧内容。

## 统一后的样式入口（当前约定）

| 页面类型 | 样式入口 | 说明 |
| --- | --- | --- |
| 首页 / 画板 / 生成页（旧视觉系统） | `app.css` → `style.css` (+ `unslop.css`/`redesign.css` 等) | 尚未迁移（属 D1 泳道页面），继续使用旧入口 |
| 子页（about / templates / files / quickstart） | `/css/app.css` → `/css/pages.css` | 已统一 |
| 功能页（admin / reset / 404） | `/css/app.css` → `/css/pages.css` | 本次迁移完成 |

`app.css` 是所有页面第一个加载的样式表，只放设计令牌、跨页组件（登录卡片、弹窗、页脚、提示条）。
`pages.css` 是子页框架：基础元素、导航、按钮、卡片、表单、消息状态，外加少量页面专属前缀规则。

---

## 2027-01-02 · D-06 分页迁移旧 CSS 页面（完成）

### 改动

| 文件 | 改动 |
| --- | --- |
| `admin.html` | 样式入口 `css/style.css?v=blue1` → `/css/app.css?v=acct1` + `/css/pages.css?v=func1`；内联 `style="overflow:auto"` → `.admin-table-wrap`；Supabase CDN `@2` → `@2.121.0` |
| `reset.html` | 删除整块内联 `<style>`（4 条规则）与 4 处内联 `style=`；`body` 加 `auth-page`；失效提示改用既有组件 `.auth-warn`（删除重复的 `.reset-token-warn`）；成功提示改用新增的 `.auth-ok`；Supabase CDN 同步 `@2.121.0` |
| `404.html` | 删除 `style.css` + `site-improve.css` 两条旧入口，改 `/css/app.css` + `/css/pages.css`；删除内联 `<style>` 与 2 处内联 `style=`，改用 `.nf-title` / `.nf-text` |
| `css/pages.css` | 新增「功能页」小节：`.hidden`（去掉 `!important`）、`.btn-ghost`、`.toast`、`.admin-*`（管理后台）、`.nf-*`（404） |
| `css/app.css` | 新增重置密码页布局与 `.auth-ok`（复用 `.auth-card`，不再单独写卡片样式） |
| `css/style.css` | 删除管理后台整块（`.admin-*` / `.code-chip` / `.pill*`），改为一行指向 `pages.css` 的注释 |
| `css/site-improve.css` | 删除 404 专用的 `.nf-*` 整块（页面已不加载本文件） |

原则：**只搬家、不重做视觉**。迁到 `pages.css` 的规则保持原有数值（字号、圆角、间距），只把颜色/圆角/边框换成
`app.css` 的语义令牌（`--ink` `--muted` `--line` `--card` `--brand` `--bg`），因此三页出现的像素差异全部来自
令牌值（背景 `#f5f6f8` → `#f7faff`、文字 `#111827` → `#0f172a`、辅助文字 `#6b7280` → `#64748b`、
reset 页背景由紫调渐变改为统一底色），没有布局位移。

### 验证（无头 Chromium，本地静态服务）

采集脚本要点：Playwright + `/usr/bin/chromium`（`--disable-gpu`），对
`admin.html`（默认态 + 解锁后的管理面板态）、`reset.html`（失效提示态 + 表单态）、`404.html` 三页，
在 1440×900 / 1024×768 / 390×844 三个视口各截一张，同时记录 `pageerror` 与 console error。

结果：

- 样式表数量：`admin.html` 迁移前只加载 `/css/style.css`，迁移后 `/css/app.css` + `/css/pages.css`，**不再引用 style.css**。
- 三页 9 张截图 × 2 态：`pageerror` 0、console error 0、横向溢出 0（`scrollWidth - innerWidth = 0`，含 390 宽）。
- 兄弟子页零回归：`about.html`、`files.html` 在同视口下的截图与迁移前**逐像素完全一致**（它们共用 `pages.css`，用来证明新增规则没有溢出到别的页面）。
- 计算样式抽查（迁移后）：`.admin-card` 背景 `rgb(255,255,255)`、圆角 `14px`；`#authBtn` 圆角 `999px`（走 `app.css` 登录胶囊）；`#gate`/`#panel`/`#toast` 初始 `display` 分别为 `block`/`none`/`none`，解锁后为 `block`/`block`/`block`、`position: fixed`；`.admin-table-wrap` 为 `overflow: auto`；reset 卡片宽 `420px`、`#tokenWarn` 前景 `rgb(180,35,52)`/底色 `rgb(255,244,245)`；404 的 `404` 字号 `56px`（与原样式一致）、五个入口链接地址未变。
- 功能抽查：
  - `reset.html` 表单校验：两次密码不一致 → `#err` 显示「两次输入的密码不一致」；长度不足 → 「密码至少 8 位」。说明迁移到 `app.css` 的 `.auth-field` / `.auth-err` / `.auth-submit` 与内联 JS 仍配合正常。
  - `404.html` 语义路径：拦截 `/resources` 返回 404 页后，页面脚本仍跳转到 `/index.html#templates`。
  - `admin.html` 结构：`#userRows`、`#codeList` 等钩子 id 全部保留（JS 未改）。
- 旧规则确无残留引用：删除 `style.css` / `site-improve.css` 的相关块后，在
  `index.html`、`board.html`、`board3d.html`、`open.html`、`files.html`、`templates.html`、`about.html`、
  `quickstart.html`、`generate.html`、`editor.html` 上执行 `querySelectorAll` 检查
  `.admin-*`、`.code-chip`、`.pill`、`.nf-*`，命中数全部为 0 —— 因此删除不可能影响这些页面的渲染。
- CSS 语法：`tinycss2` 解析 `css/pages.css`（98 条规则 / 391 条声明）、`css/app.css`（82 条规则 / 371 条声明），解析错误 0；
  `pages.css` 内 `!important` 计数为 0（原 `admin/reset` 依赖的 `style.css .hidden{display:none!important}` 已换成普通规则）。

### 复现步骤

```bash
git clone https://github.com/Cyrus-Nebula/zhihuabaiban.git && cd zhihuabaiban
python3 -m http.server 8102 &            # 迁移后
# 用 Playwright(chromium) 打开 /admin.html /reset.html /404.html，三个视口截图后比对
# 未迁移的对照版本：把 commit 前一个版本的仓库另起一个端口同样截图
```

截图比对可用 `PIL.ImageChops.difference(...).getbbox()` 判定是否逐像素一致。

### 遗留

- `editor.html` 仍只加载 `css/style.css`，它是旧编辑器入口（不在本泳道文件清单内），待后续评估是否下线或迁移。
- `css/style.css` 仍是首页 / 画板 / 生成页的主样式，`redesign.css`、`board-ui.css` 的 `!important` 尚未收敛 —— 属 D-05。

---

## 2027-01-02 · D-05 统一 CSS tokens（部分完成，`[~]`）

已做：

- `app.css` 仍是唯一令牌源；本次把迁过来的功能页样式全部改为引用 `--card` / `--line` / `--ink` / `--muted` / `--brand` / `--bg`，不再新增颜色字面量。
- 同一组件不再有两处定义：`.admin-*` / `.code-chip` / `.pill` 只存在于 `pages.css`；`.nf-*` 只存在于 `pages.css`；reset 的失效提示合并到 `app.css` 既有 `.auth-warn`。
- 去掉了 `admin/reset` 对 `.hidden{display:none!important}` 的依赖。

未做（下一步）：

- `style.css`、`unslop.css`、`redesign.css`、`board-ui.css`、`site-improve.css` 之间重复的选择器（`.site-nav`、`.steps`、`.btn-primary`、`.section-title` 等）与 `redesign.css`/`board-ui.css` 的 `!important` 未处理；`@layer` 顺序未引入。
- 这些文件服务的是首页 / 画板 / 3D 画板，按审计要求必须逐页迁移 + 截图回归，不能一次性合并。

---

## D-09（SEC-05）前置审计快照（尚未动 `_headers`）

内联资源统计（2027-01-02，`git` 当前 main）：

| 页面 | 内联 `<script>` | `<style>` 块 | 内联 `style=` | 内联事件属性 |
| --- | ---: | ---: | ---: | ---: |
| index.html | 0 | 0 | 2 | 0 |
| board.html | 2 | 0 | 1 | 0 |
| board3d.html | 3 | 3 | 1 | 0 |
| generate.html | 1 | 1 | 0 | 0 |
| open.html | 0 | 1 | 0 | 0 |
| files.html | 1 | 0 | 0 | 0 |
| templates.html | 1 | 0 | 0 | 0 |
| admin.html | 1 | 0 | 0（本次清零） | 0 |
| reset.html | 1 | 0（本次清零） | 0（本次清零） | 0 |
| 404.html | 1 | 0（本次清零） | 0（本次清零） | 0 |
| about.html / quickstart.html / editor.html | 0 | 0 | 0 | 0 |

结论与风险：

- 全局 `script-src 'unsafe-inline'` 现在**不能**去掉：9 个页面仍有内联脚本。
- `style-src 'unsafe-inline'` 也**不能**直接去掉：`js/page-shell.js`（about/board/board3d/files/generate/index/open/quickstart/templates 都加载）会写入
  `style="..."` 属性，`board.html`、`board3d.html`、`index.html` 自己也有内联 `style=`。
- 可行路径（需要跨泳道排期，因为涉及他泳道页面与脚本）：
  1. 先清 `js/page-shell.js` 等脚本注入的 `style` 属性，改成语义 class（`app.css`/`pages.css` 已有对应组件）；
  2. 再把各页的内联 `<script>` 抽成 `js/<page>.js` 外部文件；
  3. 最后按路径收紧：`_headers` 支持按 URL 分别设置，可先对 `/admin.html`、`/reset.html`、`/404.html`
     这类已经零内联的页面下更严格的 `script-src`/`style-src`，验证通过后再推广到 `/*`。
- 本次仅完成第 3 步的前置条件（本泳道三页的内联 `<style>` 与 `style=` 已清零），未改 `_headers`，避免页面功能回退。
