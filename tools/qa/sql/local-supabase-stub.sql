-- Supabase 흉내(로컬 검사 전용, tools/qa/sql/local-pg.sh가 씀): 역할 · auth 스키마 · storage · 확장 · 0039 감사 함수 자리(불렀는지만 남김). 시험 DB · 운영 DB에 쓰지 않는다
do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; end if; end $$;
create schema auth; create schema storage; create schema extensions;
create extension if not exists pgcrypto;
create table auth.users (id uuid primary key, email text, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}', created_at timestamptz default now());
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create or replace function auth.role() returns text language sql stable as $$ select coalesce(auth.jwt() ->> 'role', 'anon') $$;
grant usage on schema auth to anon, authenticated; grant execute on all functions in schema auth to anon, authenticated;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now());
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, owner_id text, created_at timestamptz default now(), metadata jsonb);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
-- 0039 흉내: 이름 · 인자는 설계 2-5절 그대로. 불렀는지만 남긴다
create schema if not exists private;
create table if not exists private.audit_calls (fn text, tbl text, a text, b text);
create or replace function private.audit_attach(p_table text, p_dept text, p_room text) returns void language sql as $$ insert into private.audit_calls values ('attach', p_table, p_dept, p_room) $$;
create or replace function private.audit_mask(p_table text, p_cols text[]) returns void language sql as $$ insert into private.audit_calls values ('mask', p_table, array_to_string(p_cols, ','), null) $$;
create publication supabase_realtime;
create or replace function extensions.gen_random_bytes(int) returns bytea language sql as $$ select public.gen_random_bytes($1) $$;
create or replace function extensions.crypt(text, text) returns text language sql as $$ select public.crypt($1, $2) $$;
create or replace function extensions.gen_salt(text) returns text language sql as $$ select public.gen_salt($1) $$;
create or replace function extensions.gen_salt(text, int) returns text language sql as $$ select public.gen_salt($1, $2) $$;
create or replace function storage.allow_any_operation(text[]) returns boolean language sql as $$ select true $$;
create or replace function storage.allow_only_operation(text) returns boolean language sql as $$ select true $$;
grant usage on schema extensions to anon, authenticated;
