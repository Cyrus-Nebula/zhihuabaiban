-- ============================================================================
-- 智绘几何 · Supabase 初始化脚本（安全加固版）
-- 项目 ref: gdurwjynamvzhsacpsna  |  URL: https://gdurwjynamvzhsacpsna.supabase.co
--
-- 用法：登录 Supabase 控制台 → 该项目的 SQL Editor → 粘贴本文件全部内容 → Run
-- 只需运行一次。已存在对象会被 CREATE OR REPLACE / IF NOT EXISTS 安全跳过。
--
-- 设计要点：
--   1. 数据权限完全靠 RLS + SECURITY DEFINER 存储过程，service_role 密钥只存于
--      Supabase 侧，不进仓库、不进前端。
--   2. activation_codes 对客户端「完全拒绝」直接访问，只能通过存储过程操作。
--   3. 新用户注册一律普通 user；管理员身份只通过 Supabase Dashboard 手动修改
--      profiles.role，不再有任何「邮箱自动提权」或客户端可调用的提权函数。
--   4. 所有内部辅助函数默认撤销 PUBLIC/anon 执行权限；客户端只能调用业务 RPC，
--      且业务 RPC 内部一律做 is_admin() 校验。
--   5. profiles 的敏感列（role / membership / 时间）由 BEFORE INSERT OR UPDATE
--      触发器保护，普通用户无法自行提权或改会员。
-- ============================================================================

-- 确保 pgcrypto 可用（gen_random_bytes 依赖）
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1) 表结构
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  email             text,
  display_name      text,
  role              text not null default 'user' check (role in ('user', 'admin')),
  membership       text not null default 'none' check (membership in ('none', 'lifetime')),
  membership_since  bigint,
  membership_expires bigint,
  created_at       bigint not null default extract(epoch from now())::bigint
);

create table if not exists public.boards (
  id          text primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null default '未命名画板',
  mode        text not null default '2d' check (mode in ('2d', '3d')),
  content     text,
  created_at  bigint not null default extract(epoch from now())::bigint,
  updated_at  bigint not null default extract(epoch from now())::bigint
);
create index if not exists idx_boards_user on public.boards(user_id, updated_at desc);

create table if not exists public.activation_codes (
  code         text primary key,
  type         text not null default 'lifetime',
  created_by   uuid references auth.users(id) on delete set null,
  created_at   bigint not null default extract(epoch from now())::bigint,
  claimed_by   uuid references auth.users(id) on delete set null,
  claimed_at   bigint,
  active       boolean not null default true
);
create index if not exists idx_codes_claimed on public.activation_codes(claimed_by);

-- 管理员操作审计（只存「谁 / 何时 / 做了什么 / 作用对象」，不存敏感内容）
create table if not exists public.admin_audit (
  id         bigserial primary key,
  actor      uuid,
  action     text not null,
  target     text,
  created_at bigint not null default extract(epoch from now())::bigint
);

-- ---------------------------------------------------------------------------
-- 2) 辅助函数（必须定义在前，供下方 RLS 策略引用）
-- ---------------------------------------------------------------------------

-- 管理员邮箱白名单：仅作内部记录/人工核对，不再被注册触发器使用，客户端不可调用
create or replace function public.admin_emails()
returns text[]
language sql
security definer
set search_path = public
as $$
  select array['3616927242@qq.com'];
$$;

-- 当前用户是否为管理员（供 RLS 策略与存储过程复用）
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
  );
$$;

-- 写审计记录：仅由 SECURITY DEFINER 存储过程内部调用，不授予客户端
create or replace function public.write_admin_audit(p_action text, p_target text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.admin_audit (actor, action, target)
  values (auth.uid(), p_action, p_target);
end;
$$;

-- 保护 profiles 敏感列：
--   - 客户端（anon/authenticated）插入时强制 role='user'、membership='none'
--   - 客户端更新时禁止改动 role / membership / membership_since / membership_expires
--   - SECURITY DEFINER 存储过程（owner = postgres）不受限制，管理员 RPC 与兑换仍能正常工作
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.role is distinct from 'user' or new.membership is distinct from 'none' then
        raise exception 'forbidden: protected columns';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.role is distinct from old.role
         or new.membership is distinct from old.membership
         or new.membership_since is distinct from old.membership_since
         or new.membership_expires is distinct from old.membership_expires then
        raise exception 'forbidden: protected columns';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) 行级安全（RLS）
-- ---------------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.boards            enable row level security;
alter table public.activation_codes  enable row level security;
alter table public.admin_audit       enable row level security;

-- profiles：用户读写自己；管理员（is_admin()）读写全部
drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self on public.profiles for select using (auth.uid() = id);
drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles for insert with check (auth.uid() = id);
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_all on public.profiles for all using (public.is_admin()) with check (public.is_admin());

-- 敏感列保护触发器（RLS 只决定「能不能改这行」，触发器决定「能不能改这些列」）
drop trigger if exists trg_protect_profiles on public.profiles;
create trigger trg_protect_profiles
  before insert or update on public.profiles
  for each row execute function public.protect_profile_columns();

-- boards：仅本人
drop policy if exists boards_all on public.boards;
create policy boards_all on public.boards for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- activation_codes：不创建任何 policy → 客户端默认全部被拒，只能通过存储过程访问

-- admin_audit：仅管理员可读；写入只能走 SECURITY DEFINER 函数
drop policy if exists admin_audit_select_admin on public.admin_audit;
create policy admin_audit_select_admin on public.admin_audit for select using (public.is_admin());

-- ---------------------------------------------------------------------------
-- 4) 高权限存储过程（SECURITY DEFINER）
-- ---------------------------------------------------------------------------

-- 兑换激活码为长期会员：用单条原子 UPDATE 抢占激活码，消除 TOCTOU 并发竞态
create or replace function public.redeem_activation_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_code  text;
  v_claimed text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated');
  end if;
  v_code := upper(trim(p_code));
  if v_code = '' then
    return jsonb_build_object('ok', false, 'error', 'missing_code');
  end if;

  -- 原子占位：只有 active 且未领取的码才会被更新，并发下只会有一个请求成功
  update public.activation_codes
     set claimed_by = v_uid,
         claimed_at = extract(epoch from now())::bigint
   where code = v_code
     and active
     and claimed_by is null
  returning code into v_claimed;

  if v_claimed is null then
    if not exists (select 1 from public.activation_codes where code = v_code) then
      return jsonb_build_object('ok', false, 'error', 'invalid_code');
    end if;
    if not exists (select 1 from public.activation_codes where code = v_code and active) then
      return jsonb_build_object('ok', false, 'error', 'code_disabled');
    end if;
    return jsonb_build_object('ok', false, 'error', 'code_used');
  end if;

  update public.profiles
     set membership = 'lifetime',
         membership_since = extract(epoch from now())::bigint,
         membership_expires = null
   where id = v_uid;
  return jsonb_build_object('ok', true, 'membership', 'lifetime');
end;
$$;

-- 管理员：列出激活码
create or replace function public.admin_list_codes()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at desc), '[]'::jsonb)
            from public.activation_codes c);
end;
$$;

-- 管理员：批量生成激活码
create or replace function public.admin_create_codes(n integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  i      int;
  j      int;
  v_code text;
  v_codes text[] := '{}';
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 去除易混字符 I/O/0/1
  buf    bytea;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  n := greatest(1, least(50, coalesce(n, 1)));
  for i in 1..n loop
    buf := extensions.gen_random_bytes(12);
    v_code := '';
    for j in 0..11 loop
      v_code := v_code || substr(alphabet, (get_byte(buf, j) % length(alphabet)) + 1, 1);
    end loop;
    insert into public.activation_codes (code, type, created_by, created_at, active)
      values (v_code, 'lifetime', v_uid, extract(epoch from now())::bigint, true)
      on conflict (code) do nothing;
    v_codes := array_append(v_codes, v_code);
  end loop;
  perform public.write_admin_audit('admin_create_codes', (select array_to_string(v_codes, ',')));
  return to_jsonb(v_codes);
end;
$$;

-- 管理员：停用某个激活码
create or replace function public.admin_disable_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(trim(p_code));
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  update public.activation_codes set active = false where code = v_code;
  perform public.write_admin_audit('admin_disable_code', v_code);
  return jsonb_build_object('ok', true);
end;
$$;

-- 管理员：列出全部用户
create or replace function public.admin_list_users()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
           'id', u.id, 'email', u.email,
           'created_at', p.created_at * 1000,
           'role', p.role, 'membership', p.membership,
           'membership_since', p.membership_since
         ) order by p.created_at desc nulls last), '[]'::jsonb)
            from auth.users u
            left join public.profiles p on p.id = u.id);
end;
$$;

-- 管理员：设置某用户会员状态
create or replace function public.admin_set_membership(p_user uuid, p_type text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_type not in ('none', 'lifetime') then raise exception 'bad_type'; end if;
  update public.profiles
     set membership = p_type,
         membership_since = case when p_type = 'none' then null else extract(epoch from now())::bigint end,
         membership_expires = null
   where id = p_user;
  perform public.write_admin_audit('admin_set_membership', p_user::text || ':' || p_type);
  return jsonb_build_object('ok', true);
end;
$$;

-- 自助删除账号：删除前留审计记录（软留档），避免账号云画板被删后完全无迹可循
create or replace function public.delete_self_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'unauthenticated'; end if;
  perform public.write_admin_audit('delete_self_account', auth.uid()::text);
  delete from auth.users where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- 5) 新用户自动建 profile（一律普通用户，不再按邮箱自动提权）
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, role, membership)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
    'user',
    'none'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 6) 权限收紧：撤销 PUBLIC/anon 默认执行权，只给业务 RPC 保留 authenticated
-- ---------------------------------------------------------------------------

-- 内部辅助函数：客户端一律不可直接调用
revoke all on function public.admin_emails() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.protect_profile_columns() from public, anon, authenticated;
revoke all on function public.write_admin_audit(text, text) from public, anon, authenticated;

-- is_admin 被 RLS 策略引用，authenticated 需要 EXECUTE；anon 与 PUBLIC 不需要
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 业务 RPC：只开放给 authenticated，函数内部已做登录/管理员校验
revoke all on function public.redeem_activation_code(text) from public, anon;
grant execute on function public.redeem_activation_code(text) to authenticated;

revoke all on function public.admin_list_codes() from public, anon;
grant execute on function public.admin_list_codes() to authenticated;

revoke all on function public.admin_create_codes(integer) from public, anon;
grant execute on function public.admin_create_codes(integer) to authenticated;

revoke all on function public.admin_disable_code(text) from public, anon;
grant execute on function public.admin_disable_code(text) to authenticated;

revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

revoke all on function public.admin_set_membership(uuid, text) from public, anon;
grant execute on function public.admin_set_membership(uuid, text) to authenticated;

revoke all on function public.delete_self_account() from public, anon;
grant execute on function public.delete_self_account() to authenticated;

-- 临时提权函数已删除：管理员身份请到 Supabase Dashboard → Table Editor → profiles 手动改 role
drop function if exists public.set_admin(text);

-- ============================================================================
-- 管理提示
--   1. Dashboard → Authentication → Providers → Email：开启 Confirm email（本次按用户要求暂不改动）。
--   2. Dashboard → Authentication → CAPTCHA：建议开启 Cloudflare Turnstile / hCaptcha。
--   3. 提权/降权只改 profiles.role，改完让用户重新登录以刷新 JWT 缓存。
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 7) AI 接口限流 / 每日配额 / 全局熔断 / 视频任务归属（A-01 / SEC-01）
--    存储方案：Supabase 表 + 原子 RPC；RLS 开启且不给 anon/authenticated 任何策略，
--    仅允许 service_role（Cloudflare Functions 用 SUPABASE_SERVICE_ROLE_KEY 调用）访问。
--    计数窗口：IP 按分钟（UTC 分钟）、用户与全站按 UTC 日。
-- ---------------------------------------------------------------------------
create table if not exists public.ai_rate_limits (
  bucket       text primary key,
  window_start bigint not null,
  count        integer not null default 0 check (count >= 0),
  updated_at   bigint not null default extract(epoch from now())::bigint
);
create index if not exists idx_ai_rate_limits_window on public.ai_rate_limits(window_start);
alter table public.ai_rate_limits enable row level security;
revoke all on table public.ai_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.ai_rate_limits to service_role;

-- 视频（异步生成）任务与创建用户的绑定表：查询 taskId 时校验归属，跨用户一律拒绝
create table if not exists public.ai_video_tasks (
  task_id    text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  model      text,
  created_at bigint not null default extract(epoch from now())::bigint
);
create index if not exists idx_ai_video_tasks_user on public.ai_video_tasks(user_id);
alter table public.ai_video_tasks enable row level security;
revoke all on table public.ai_video_tasks from public, anon, authenticated;
grant select, insert, update, delete on table public.ai_video_tasks to service_role;

-- 原子消费一次请求：先检查全局熔断 / IP 分钟限流 / 用户每日额度，全部通过才自增
-- 返回：{ ok:true, ip, user, global } 或 { ok:false, scope:'ip'|'user'|'global', retry_after:秒 }
create or replace function public.ai_consume_request(
  p_ip_bucket text,
  p_user_bucket text,
  p_global_bucket text,
  p_ip_limit integer,
  p_user_limit integer,
  p_global_limit integer,
  p_ip_window bigint,
  p_user_window bigint,
  p_global_window bigint,
  p_ip_retry integer default 60,
  p_user_retry integer default 3600,
  p_global_retry integer default 3600
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now_ms bigint := extract(epoch from now()) * 1000;
  v_ip integer := 0;
  v_user integer := 0;
  v_global integer := 0;
  v_has_user boolean := coalesce(p_user_bucket, '') <> '' and p_user_limit > 0;
begin
  -- 顺带清理两天前的过期计数桶
  delete from public.ai_rate_limits where window_start < v_now_ms - 172800000;

  if p_global_limit > 0 then
    insert into public.ai_rate_limits (bucket, window_start, count)
      values (p_global_bucket, p_global_window, 0)
      on conflict (bucket) do update
        set count = case when public.ai_rate_limits.window_start = excluded.window_start
                         then public.ai_rate_limits.count else 0 end,
            window_start = excluded.window_start;
    select count into v_global
      from public.ai_rate_limits where bucket = p_global_bucket for update;
    if v_global >= p_global_limit then
      return jsonb_build_object('ok', false, 'scope', 'global', 'retry_after', p_global_retry);
    end if;
  end if;

  if p_ip_limit > 0 and coalesce(p_ip_bucket, '') <> '' then
    insert into public.ai_rate_limits (bucket, window_start, count)
      values (p_ip_bucket, p_ip_window, 0)
      on conflict (bucket) do update
        set count = case when public.ai_rate_limits.window_start = excluded.window_start
                         then public.ai_rate_limits.count else 0 end,
            window_start = excluded.window_start;
    select count into v_ip
      from public.ai_rate_limits where bucket = p_ip_bucket for update;
    if v_ip >= p_ip_limit then
      return jsonb_build_object('ok', false, 'scope', 'ip', 'retry_after', p_ip_retry);
    end if;
  end if;

  if v_has_user then
    insert into public.ai_rate_limits (bucket, window_start, count)
      values (p_user_bucket, p_user_window, 0)
      on conflict (bucket) do update
        set count = case when public.ai_rate_limits.window_start = excluded.window_start
                         then public.ai_rate_limits.count else 0 end,
            window_start = excluded.window_start;
    select count into v_user
      from public.ai_rate_limits where bucket = p_user_bucket for update;
    if v_user >= p_user_limit then
      return jsonb_build_object('ok', false, 'scope', 'user', 'retry_after', p_user_retry);
    end if;
  end if;

  -- 各项均未超限：统一自增（同一事务内持有行锁，并发请求不会超发）
  update public.ai_rate_limits
     set count = count + 1, updated_at = extract(epoch from now())::bigint
   where bucket = p_global_bucket and p_global_limit > 0 and window_start = p_global_window;
  update public.ai_rate_limits
     set count = count + 1, updated_at = extract(epoch from now())::bigint
   where bucket = p_ip_bucket and p_ip_limit > 0 and window_start = p_ip_window;
  if v_has_user then
    update public.ai_rate_limits
       set count = count + 1, updated_at = extract(epoch from now())::bigint
     where bucket = p_user_bucket and window_start = p_user_window;
  end if;

  return jsonb_build_object(
    'ok', true,
    'ip', v_ip + 1,
    'user', case when v_has_user then v_user + 1 else 0 end,
    'global', v_global + 1
  );
end;
$$;

-- 登记视频任务归属（幂等：同一 taskId 只记录第一个创建者）
create or replace function public.ai_video_task_bind(
  p_task_id text,
  p_user_id uuid,
  p_model text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  if coalesce(p_task_id, '') = '' or p_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'bad_args');
  end if;
  insert into public.ai_video_tasks (task_id, user_id, model)
    values (p_task_id, p_user_id, p_model)
    on conflict (task_id) do nothing;
  select user_id into v_owner from public.ai_video_tasks where task_id = p_task_id;
  return jsonb_build_object('ok', true, 'owner', v_owner::text);
end;
$$;

-- 查询视频任务归属用户（无记录返回 null）
create or replace function public.ai_video_task_owner(p_task_id text)
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_owner uuid;
begin
  select user_id into v_owner from public.ai_video_tasks where task_id = p_task_id;
  return jsonb_build_object('owner', v_owner::text);
end;
$$;

revoke all on function public.ai_consume_request(text, text, text, integer, integer, integer, bigint, bigint, bigint, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.ai_consume_request(text, text, text, integer, integer, integer, bigint, bigint, bigint, integer, integer, integer) to service_role;

revoke all on function public.ai_video_task_bind(text, uuid, text) from public, anon, authenticated;
grant execute on function public.ai_video_task_bind(text, uuid, text) to service_role;

revoke all on function public.ai_video_task_owner(text) from public, anon, authenticated;
grant execute on function public.ai_video_task_owner(text) to service_role;
