# 第三方依赖版本清单（前端 CDN）

> 由泳道 D1（15:00 · 前端资源、PWA 与隐私）维护。所有 CDN 依赖必须**固定到具体版本**，禁止使用 `@2`、`@5`、`@latest` 之类的浮动大版本标记（审计条目 HTML-03 / D-02）。
> 升级任一依赖时，在同一 PR/commit 内完成：改本清单 → 改全站 HTML 引用 → 回归账号登录、OAuth/PKCE 回调、云同步、RLS 与离线缓存。

| 依赖 | 固定版本 | 引用位置 | 加载地址 | 备注 |
| --- | --- | --- | --- | --- |
| `@supabase/supabase-js`（UMD） | **2.121.0** | `index.html`、`files.html`、`board.html`、`board3d.html`、`templates.html`、`quickstart.html`、`generate.html`、`about.html`、`admin.html`、`reset.html` | `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0` | 2027-01-02 由 `@2` 浮动标记固定；固定地址内容与当时 `@2` 解析结果（2.121.0）逐字节一致（sha384 相同）。`admin.html`、`reset.html` 属 18:00 泳道文件，已于 2027-01-02 18:00 同步为同一版本（D-06） |
| `@fontsource-variable/manrope` | **5.3.2** | `index.html`、`open.html` | `https://cdn.jsdelivr.net/npm/@fontsource-variable/manrope@5.3.2/index.min.css` | 2027-01-02 由 `@5` 浮动标记固定（当时 `@5` 解析为 5.3.2）；每页只保留一条引用（HTML-01 / D-01）；字体仅影响外观，缺失时回退系统字体 |

## 说明

- `supabase-js` 属于账号体系（登录墙 / 云同步），断网时会加载失败，此时 2D/3D 本地绘图仍可用，页面会隐藏登录态入口（见 `libs/three/README.md` 边界说明）。
- 本地自托管依赖（不走上表）：`vendor/jsxgraphcore.js`、`vendor/jsxgraph.css`、`libs/three/*`，版本随仓库提交锁定。
