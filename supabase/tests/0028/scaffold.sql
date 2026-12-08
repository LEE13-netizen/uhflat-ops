-- 로컬 시험용 바탕(Supabase 흉내). 운영 · 시험 DB와 무관
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$; do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema auth; create schema private;
grant usage on schema auth, private, public to anon, authenticated;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
create table public.branches(id text primary key); insert into public.branches values ('SEOCHO');
create table public.app_settings(branch_id text primary key, legacy_dept_login boolean);
create table public.departments(id uuid primary key default gen_random_uuid(), branch_id text not null, code text not null);
create type public.staff_role as enum ('super_admin','dept_admin','staff');
create table public.profiles(user_id uuid primary key, branch_id text not null default 'SEOCHO', name text, role public.staff_role, lead boolean default false, dept_id uuid, active boolean default true);
create table public.ops_docs(col text not null, id text not null, data jsonb not null default '{}', branch_id text not null default 'SEOCHO', updated_at timestamptz default now(), primary key (col, id));
alter table public.ops_docs enable row level security;
grant select, insert, update on public.ops_docs to authenticated;
create policy r on public.ops_docs for select to authenticated using (true);
create policy w on public.ops_docs for all to authenticated using (true) with check (true);
create function private.legacy_on() returns boolean language sql stable security definer set search_path = '' as $$ select true $$;
-- 서약 스텁(0034 대신): test.pledge 값 이상 판에 동의했다고 본다
create function private.pledge_ok(p int) returns boolean language sql stable security definer set search_path = '' as $$ select coalesce(nullif(current_setting('test.pledge', true), '')::int, 0) >= p $$;
grant execute on function private.pledge_ok(int) to authenticated;
create function private.pledge_cur() returns integer language sql immutable set search_path = '' as $$ select 1 $$;
grant execute on function private.pledge_cur() to authenticated;
