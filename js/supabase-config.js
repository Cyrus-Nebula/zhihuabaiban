/**
 * 智绘几何 · Supabase 连接配置
 *
 * SUPABASE_URL       项目地址（公开，已填好）
 * SUPABASE_ANON_KEY  项目的 Publishable key（sb_publishable_...，公开，已填好）
 *
 * 说明：publishable key 是可公开的前端密钥，放进公开仓库无安全风险——
 * 真正的数据权限由数据库 RLS 兜底。secret key（sb_secret_...）仅存于服务端环境变量，不进仓库。
 * 变量名沿用 SUPABASE_ANON_KEY，js/auth.js 与 reset.html 都读取它；底层已换成新版 publishable key。
 */
window.SUPABASE_URL = 'https://gdurwjynamvzhsacpsna.supabase.co';
window.SUPABASE_ANON_KEY = 'sb_publishable_7KWrrWwJdGArHYnDaVgoPg_h5TkdC3l';
