# 智绘几何 · Supabase 迁移交接指南

代码已合并到 `main`（GitHub：`Cyrus-Nebula/zhihuabaiban`），Supabase 版本即为线上版本。
本指南是「你这边需要手动做的几步」，我无法在沙箱里直连你的 Supabase 库，所以建表 SQL 需要你点一下 Run。

## 一、建库（一次性，约 1 分钟）

1. 打开 Supabase 控制台 → 项目 `gdurwjynamvzhsacpsna` → 左侧 **SQL Editor**
2. 新建一个查询，把本目录 `setup.sql` 的**全部内容**粘贴进去
3. 点 **Run** 一次（已用 `if not exists` / `or replace`，可重复运行）

脚本会创建：
- 四张表：`profiles`（账号资料/角色/会员）、`boards`（画板云端同步）、`activation_codes`（激活码）、`admin_audit`（管理员操作审计）
- RLS 行级安全：`boards` 仅本人；`activation_codes` 客户端完全不可直接访问；`admin_audit` 仅管理员可读
- 触发器保护：`profiles` 的 `role` / `membership` / `membership_since` / `membership_expires` 不允许客户端自行修改
- 存储过程（`SECURITY DEFINER`，前端用 anon key 即可调用，内部一律做权限校验）：
  - `redeem_activation_code` 兑换会员（单条原子 UPDATE，消除并发竞态）
  - `admin_list_codes` / `admin_create_codes` / `admin_disable_code` 管理员激活码
  - `admin_list_users` / `admin_set_membership` 管理员用户管理
  - `delete_self_account` 自助删号（删除前留审计记录）
  - `handle_new_user` 触发器：新用户自动建 profile，**一律普通 user，不再按邮箱自动提权**
- 内部辅助函数（`admin_emails` / `is_admin` / `protect_profile_columns` / `write_admin_audit`）已撤销 PUBLIC/anon 执行权限

4. 管理员提权方式：**Supabase Dashboard → Table Editor → `profiles` → 把目标账号的 `role` 改成 `admin`**，让用户重新登录刷新 JWT。仓库里已删除 `set_admin()` 临时提权函数。

## 二、开启第三方登录（OAuth）

> 本次只保留 **Google + GitHub**（微信/QQ 暂未接，不影响邮箱密码登录）。

Supabase 控制台 → **Authentication → Providers**：
- 打开 **Google**：去 Google Cloud 建 OAuth 客户端，填 Client ID / Secret（回调 `https://gdurwjynamvzhsacpsna.supabase.co/auth/v1/callback`）
- 打开 **GitHub**：去 GitHub Developer Settings 建 OAuth App，填 Client ID / Secret（回调同上）
- 前端会自动检测已启用的 provider 并显示按钮

## 三、注册方式

- 当前线上仍是「注册免邮箱验证」（`mailer_autoconfirm = true`）。审计报告建议开启 Confirm email，但按本次要求**暂不修改该 Dashboard 开关**。
- 代码侧已堵住「用公开管理员邮箱注册即自动提权」的漏洞：即使免验证注册，新账号也是普通 `user`。

## 四、找回密码

已改为 Supabase **PKCE** 流程：`resetPasswordForEmail` → 邮件链接带 `code`（兼容旧 `token_hash`）→ `reset.html` 用 `exchangeCodeForSession` / `verifyOtp` 兑换临时会话 → 设新密码。令牌不再出现在 URL 片段中。

## 五、部署

Cloudflare Pages：
- 生产分支为 `main`：代码推送到 `main` 即自动部署到 `https://geora.de5.net`（Pages 项目的生产分支已连 `main`，不再使用其他分支部署）。
- **环境变量**：无需新增。anon key 已写进 `js/supabase-config.js`；`service_role` 仅存于 Supabase 侧。
- 既有 `LLM_API_KEY` 等 AI 配置保持不动，AI 接口不受影响。

## 六、隐私说明

会员/管理员的高权限逻辑现在在 **Supabase 数据库（存储过程）** 里，不在 GitHub 仓库中。因此仓库保持 **public** 也不会暴露会员算法代码——这正是之前「会员代码不想开源」诉求的解法。

## 七、回退

若线上出现故障：在 Cloudflare Pages 的部署记录里 **Rollback 到上一个正常部署**（或 `git revert` 对应提交后重新推送 `main`）。账号数据在 Supabase 侧独立存放，回退代码不会影响已建账号；不要再切回早期的 D1 分支。

## 八、安全加固记录（2026-12-12）

已按安全审计报告完成以下修复（用户指定「Supabase Dashboard 开启 Confirm email」一项本次跳过）：

| 编号 | 问题 | 修复 |
| --- | --- | --- |
| C1 | `set_admin()` 匿名可调用，自我提权 | 直接删除该函数；线上已 `drop function`；提权只走 Dashboard |
| C2 | 用户可自行改 `role` / `membership` | 新增 `BEFORE INSERT OR UPDATE` 触发器保护敏感列 |
| C3-2 | 注册按邮箱自动提权 | `handle_new_user()` 固定写入 `role='user'`、`membership='none'` |
| C3-3 | `admin_emails()` 匿名可读 | 撤销 PUBLIC/anon/authenticated 执行权限 |
| M1 | 激活码并发竞态 | 兑换改为单条原子 `UPDATE ... RETURNING` |
| M2 | 高权限函数默认 PUBLIC 可执行 | 统一 `revoke all ... from public, anon`，业务 RPC 仅开放给 `authenticated` |
| M3 | 管理后台邮箱 `innerHTML` 存储型 XSS | 邮箱单元格改为 `textContent` 渲染 |
| P2 | 密码重置隐式流 token 入 URL | 客户端启用 PKCE，`reset.html` 兼容 `code` 与 `token_hash` |
| P2 | 无 CSP / 无审计 | 新增 `_headers`（CSP、nosniff、Referrer-Policy）与 `admin_audit` 审计表 |

**仍需在 Dashboard 手动完成（本次未做）**：
1. Authentication → 开启 **Confirm email**（按用户要求暂缓）。
2. Authentication → CAPTCHA：建议开启 Cloudflare Turnstile 或 hCaptcha。
