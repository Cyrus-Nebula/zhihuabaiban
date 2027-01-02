# 需要用户在外部控制台手动操作的事项

> 整改 agent 无法操作 Supabase Dashboard / Cloudflare Dashboard 等外部控制台。遇到这类依赖时，在此追加一条，并保持对应条目为 `[~]`。

## 待用户确认/操作

- [ ] **Supabase Dashboard → Authentication 认证策略决定**（A-07 / DB-02 需记录核验）：
  - Confirm email：当前 `mailer_autoconfirm=true`（免邮箱验证，注册后直接可登录）。是否保持？开启后注册需邮箱验证。
  - CAPTCHA / Attack Protection：是否启用 hCaptcha / Turnstile（Dashboard 内查看并决定）。
  - URL Configuration：确认 Site URL 与 Redirect URLs（当前登录/重置密码用 PKCE 回调，需含 `https://geora.de5.net/reset.html`）。
  - OAuth：当前除 email 外全部关闭，只需确认保持现状即可。
- [ ] **Supabase legacy API keys 迁移提醒**：Dashboard 提示 legacy API keys 将于 2027 年初退役。网站前端仍用 legacy anon key（`js/supabase-config.js`），Cloudflare 的 `SUPABASE_SERVICE_ROLE_KEY` 也来自 legacy `service_role`。需要计划迁移到新的 publishable key（`sb_publishable_...`）与 secret key（`sb_secret_...`），并同步更新前端配置与 Cloudflare 变量。
- [ ] **真机验收**（全部条目改完后）：iPad / Safari 触屏体验、移动端视口人工抽查。

## 已完成

- [x] 2027-01-02：**恢复 Supabase 项目** — 项目 `gdurwjynamvzhsacpsna`（Geora）已恢复可访问（profiles 2 / boards 1 / auth.users 2）。
- [x] 2027-01-02：**Cloudflare Pages 环境变量** — 已在生产环境添加 `SUPABASE_SERVICE_ROLE_KEY`（密钥类型）与 `SUPABASE_URL`（文本，`https://gdurwjynamvzhsacpsna.supabase.co`）；按页面提示需重新部署后对 Functions 生效。
- [x] 2027-01-02：GitHub Actions 已启用（`enabled: true`），无需操作。
- [x] 2027-01-02：限流/配额/熔断存储方案已定：Supabase 表（不采用 Cloudflare KV/D1）。
