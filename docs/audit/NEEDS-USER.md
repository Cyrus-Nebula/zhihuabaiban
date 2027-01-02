# 需要用户在外部控制台手动操作的事项

> 整改 agent 无法操作 Supabase Dashboard / Cloudflare Dashboard 等外部控制台。遇到这类依赖时，在此追加一条，并保持对应条目为 `[~]`。

## 待用户确认/操作

- [ ] **恢复 Supabase 项目**：项目 `gdurwjynamvzhsacpsna`（Geora）当前状态 INACTIVE（数据库不可访问）。请到 Supabase Dashboard 点 Restore/Resume 恢复。恢复前，登录、云同步及 A-01/A-07 的线上验证都要等待。
- [ ] **Cloudflare Pages 环境变量**：`SUPABASE_SERVICE_ROLE_KEY`（Supabase Dashboard → Project Settings → API → service_role）。A-01 的 Supabase 限流表需要它在 Functions 里读写；另外确认 `SUPABASE_URL` 是否已配置（若未配置则一起加，值为 `https://gdurwjynamvzhsacpsna.supabase.co`）。
- [ ] **Supabase Dashboard 认证配置**（A-07 / DB-02 核验）：Confirm email 是否开启、CAPTCHA 是否启用（hCaptcha / Turnstile）、Site URL 与 Redirect URLs 是否需要调整。

## 已完成

- （暂无）
