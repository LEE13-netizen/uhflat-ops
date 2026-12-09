-- 0045 로컬 시험용 추가 흉내(0028이 쓰는 것): 지점 표 · fb_branch · 서약 판정. 로컬 빈 DB에서만.
create table if not exists public.branches (id text primary key, name text);
insert into public.branches values ('SEOCHO', '가짜 지점') on conflict do nothing;
create or replace function private.fb_branch() returns text language sql stable as $$ select case when auth.uid() is not null then 'SEOCHO' end $$;
create or replace function private.pledge_cur() returns int language sql stable as $$ select 2 $$;
create or replace function private.pledge_ok(v int) returns boolean language sql stable as $$ select true $$;
