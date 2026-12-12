-- Staff sign in with a Zalo OTP sent to staff.phone. Supabase Auth looks users up by auth.users.phone, so the
-- trigger below keeps it in step with staff.phone; nothing else writes auth.users.phone.

-- Local form ("09xxxxxxxx", "04xxxxxxxx" AU mobile, "+84 9…") to E.164 digits without the plus; null when not a phone.
-- TS twin: toAuthPhone in packages/core/src/domain/phone.ts.
create function public.auth_phone(p text) returns text
language sql immutable set search_path = '' as $$
  with l as (select regexp_replace(regexp_replace(p, '[\s.()-]', '', 'g'), '^\+(61|84)', '0') as v)
  select case
    when v ~ '^04\d{8}$' then '61' || substr(v, 2)
    when v ~ '^0\d{9,10}$' then '84' || substr(v, 2)
  end from l
$$;

create function public.sync_staff_auth_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := public.auth_phone(new.phone);
begin
  if tg_op = 'UPDATE' and old.auth_user_id is distinct from new.auth_user_id then
    update auth.users set phone = null, phone_confirmed_at = null where id = old.auth_user_id;
  end if;
  if v_phone is not null and exists (select 1 from auth.users where phone = v_phone and id <> new.auth_user_id) then
    raise exception 'Số điện thoại đã dùng cho tài khoản khác';
  end if;
  update auth.users
  set phone = v_phone, phone_confirmed_at = case when v_phone is not null then now() end
  where id = new.auth_user_id and phone is distinct from v_phone;
  return new;
end $$;

create trigger staff_auth_phone after insert or update of phone, auth_user_id on public.staff
for each row execute function public.sync_staff_auth_phone();

-- Backfill. A phone shared by two staff keeps only the first; the other gets a notice instead of failing the deploy.
do $$
declare r record;
begin
  for r in select id from public.staff where phone is not null order by id loop
    begin
      update public.staff set phone = phone where id = r.id;
    exception when raise_exception or unique_violation then
      raise notice 'staff %: %', r.id, sqlerrm;
    end;
  end loop;
end $$;

-- Zalo OA OAuth tokens. The refresh token is single-use, so writers swap it with `where refresh_token = <old>`.
-- RLS with no policies: only the API's secret-key client reads it.
create table public.zalo_tokens (
  id int primary key default 1 check (id = 1),
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.zalo_tokens enable row level security;

-- Each Zalo OTP costs money: at most p_limit sends per auth user per rolling day. Called by the send_sms hook
-- (apps/api/src/routes/hooks.ts) before sending; claims the slot even if Zalo then fails, so retries cannot loop.
create table public.otp_sends (
  id bigint generated always as identity primary key,
  auth_user_id uuid not null references auth.users (id) on delete cascade,
  sent_at timestamptz not null default now()
);
create index otp_sends_user_sent on public.otp_sends (auth_user_id, sent_at);
alter table public.otp_sends enable row level security;

create function public.claim_otp_send(p_user uuid, p_limit int) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('otp_sends:' || p_user));
  if (select count(*) from public.otp_sends where auth_user_id = p_user and sent_at > now() - interval '1 day') >= p_limit then
    return false;
  end if;
  insert into public.otp_sends (auth_user_id) values (p_user);
  return true;
end $$;
revoke execute on function public.claim_otp_send(uuid, int) from public, anon, authenticated;
