# 需要用户在外部控制台手动操作的事项

> 整改 agent 无法操作 Supabase Dashboard / Cloudflare Dashboard 等外部控制台。遇到这类依赖时，在此追加一条，并保持对应条目为 `[~]`。

## 待用户确认/操作

- [ ] **执行新版 `supabase/setup.sql`（A-01 线上验收前置）**：登录 Supabase Dashboard → SQL Editor，重新粘贴并 Run 整个 `supabase/setup.sql`（增量新增 `ai_rate_limits`、`ai_video_tasks` 两张表，以及 `ai_consume_request`、`ai_video_task_bind`、`ai_video_task_owner` 三个 RPC；两表开启 RLS 且不向 anon/authenticated 开放任何策略，仅 service_role 可访问）。未执行前 AI 接口会因 RPC 不存在按 fail-closed 返回 503（不会绕过鉴权、也不会消耗 LLM 额度）。同时确认 Cloudflare Pages 生产环境已配置 `SUPABASE_URL` 与新的 `sb_secret_...` `SUPABASE_SERVICE_ROLE_KEY` 并重新部署，之后再做线上验收：匿名 POST 三个 AI 接口返回 401、登录后正常、超额 429、熔断生效。
- [ ] **Supabase Dashboard → Authentication 认证策略决定**（A-07 / DB-02 需记录核验）：
  - Confirm email：当前 `mailer_autoconfirm=true`（免邮箱验证，注册后直接可登录）。是否保持？开启后注册需邮箱验证。
  - CAPTCHA / Attack Protection：是否启用 hCaptcha / Turnstile（Dashboard 内查看并决定）。
  - URL Configuration：确认 Site URL 与 Redirect URLs（当前登录/重置密码用 PKCE 回调，需含 `https://geora.de5.net/reset.html`）。
  - OAuth：当前除 email 外全部关闭，只需确认保持现状即可。
- [ ] **真机验收**（全部条目改完后）：iPad / Safari 触屏体验、移动端视口人工抽查。

## 已完成

- [x] 2027-01-02：**恢复 Supabase 项目** — 项目 `gdurwjynamvzhsacpsna`（Geora）已恢复可访问（profiles 2 / boards 1 / auth.users 2）。
- [x] 2027-01-02：**Cloudflare Pages 环境变量** — 已在生产环境添加 `SUPABASE_SERVICE_ROLE_KEY`（密钥类型）与 `SUPABASE_URL`（文本，`https://gdurwjynamvzhsacpsna.supabase.co`）；按页面提示需重新部署后对 Functions 生效。
- [x] 2027-01-02：GitHub Actions 已启用（`enabled: true`），无需操作。
- [x] 2027-01-02：限流/配额/熔断存储方案已定：Supabase 表（不采用 Cloudflare KV/D1）。
- [x] 2027-01-02：**前端 Supabase key 迁移** — `js/supabase-config.js` 已从 legacy anon JWT 换成 publishable key `sb_publishable_...`（commit 8e25e72），验证：新 key 调 /auth/v1/settings 200、线上配置已更新、首页无头加载正常。
- [x] 2027-01-02：**legacy API keys 迁移完成** — 用户在 Supabase Dashboard 禁用了 legacy `anon` / `service_role`（实测 legacy anon → 401 "Legacy API keys are disabled"；publishable key → 200；线上首页无头加载正常、无 JS 报错）。Cloudflare 的 `SUPABASE_SERVICE_ROLE_KEY` 已换为 `sb_secret_...`（用户确认）。
