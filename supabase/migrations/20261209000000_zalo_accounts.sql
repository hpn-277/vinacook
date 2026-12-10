-- "Đăng nhập bằng Zalo". Anyone may sign in with Zalo; that creates (or reuses) the auth user below, but only an active
-- staff row on the same auth user lets them in. Accounts with no staff row wait on /admin/staff until a manager adds
-- them as new staff or links them to an existing staff member.
-- zalo_user_id is Zalo's per-app user id; Zalo shares no phone or email with login apps.

create table zalo_accounts (
  zalo_user_id text primary key,
  auth_user_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  last_login_at timestamptz not null default now()
);

alter table zalo_accounts enable row level security;
