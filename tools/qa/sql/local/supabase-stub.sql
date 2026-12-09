-- 로컬 PostgreSQL 전용 흉내(Supabase에만 있는 것): 역할 · auth.uid() · 계정 표 · ops_docs · cron · net · vault.
-- 운영 · 시험 DB에는 절대 돌리지 않는다. tools/qa/sql/local/run-0041.sh가 빈 로컬 DB에서만 쓴다.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end $$;
create schema if not exists auth; create schema if not exists private; create schema if not exists cron; create schema if not exists net; create schema if not exists vault;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
create table public.departments (id uuid primary key default gen_random_uuid(), code text);
create table public.profiles (user_id uuid primary key, name text, role text, dept_id uuid references public.departments(id), active boolean default true, lead boolean default false);
create or replace function private.legacy_on() returns boolean language sql as $$ select false $$;
-- 0025 private.ops_actor()와 같은 판정(요약)
create or replace function private.ops_actor() returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare u uuid := auth.uid(); p record; own boolean; d text;
begin
  if u is null then return null; end if;
  select pr.name, pr.role, pr.lead, dp.code into p from public.profiles pr left join public.departments dp on dp.id = pr.dept_id where pr.user_id = u and pr.active;
  if not found then return null; end if;
  own := p.role = 'super_admin';
  d := case when p.code in ('FO','HK','FM') then p.code when p.code = 'MG' and own then 'MG' else 'FO' end;
  return jsonb_build_object('uid', u::text, 'kind', 'personal', 'name', p.name, 'dept', d, 'owner', own, 'head', (not own and p.role = 'dept_admin'), 'lead', (p.role = 'staff' and coalesce(p.lead, false)));
end $f$;
create table public.ops_docs (col text not null, id text not null, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now(), updated_by uuid default auth.uid(), primary key (col, id));
create table cron.job (jobid bigserial primary key, jobname text, schedule text, command text);
create or replace function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job (jobname, schedule, command) values (n, s, c) returning jobid $$;
create or replace function cron.unschedule(j bigint) returns boolean language sql as $$ delete from cron.job where jobid = j returning true $$;
create or replace function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ select 1::bigint $$;
create table vault.decrypted_secrets (name text, decrypted_secret text);
grant select on public.profiles to authenticated;   -- Supabase에서도 로그인한 직원은 계정 표를 읽음(RLS)
