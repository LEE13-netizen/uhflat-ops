-- local-supabase-stub.sql 뒤 · 마이그레이션 전: Supabase 기본 권한 · vault · net 흉내
create schema if not exists vault; create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text, description text);
create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
create function vault.create_secret(a text, b text default null, c text default null) returns uuid language sql as $$ insert into vault.secrets(name, secret, description) values (b, a, c) returning id $$;
create schema if not exists net; create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ select 1::bigint $$;
create function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ select 1::bigint $$;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
grant usage on schema storage to anon, service_role; grant all on all tables in schema storage to anon, authenticated, service_role;
