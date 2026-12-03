-- 0020 청소 기록(roomSvc) 이력 보호. 2026-12-02 전수 검사 ERR-001(청소 기록 부분) · ERR-019(이력 20줄 제한)
--
-- 1) 저장 전 검사 private.ops_svc_guard() — SYSTEM OWNER와 서버 함수(service_role)는 검사하지 않음
--    · 이력(log)은 새 줄을 앞에 덧붙이기만(한 번에 3줄까지). 남아 있는 줄을 고치거나 지우면 거절
--      (20줄을 넘으면 오래된 줄이 뒤에서 빠지는 것은 지금 저장 함수 ops_merge와 같이 허용)
--    · 청소 상태 칸을 바꾸면서 이력 줄을 남기지 않는 저장은 거절
--    · 새 줄의 작성자(uid·role·by)는 서버가 로그인 계정으로 채움(0018 작성자 규칙과 같음. 공용 계정은 이름을 바꾸지 않음)
-- 2) 저장 후 보관 private.ops_svc_log — 새 이력 줄과 바뀐 칸을 계속 쌓는다(20줄 제한 없음, 앱에서는 읽지 못함)
--    지금 있는 이력도 한 번 옮겨 담는다(source = 'backfill')
-- 화면 동작·기존 데이터·표 구조는 바꾸지 않는다. 되돌리기: supabase/rollback/0020_roomsvc_log_guard.down.sql
-- 번호: 같은 날 0019_sales_close와 번호가 겹쳐 저장소 파일 번호만 0019→0020으로 바꿈. 운영·시험 DB 적용 이력 이름은 0019_roomsvc_log_guard

create table if not exists private.ops_svc_log (
  seq bigserial primary key,
  doc_id text not null,                          -- ops_docs.id (날짜__객실)
  svc_date text,
  room_id text,
  entry jsonb not null,                          -- 이력 한 줄 {at, by, uid, role, act}
  changed jsonb not null default '{}'::jsonb,    -- 그 저장에서 바뀐 칸과 새 값(이력·updatedAt 제외)
  actor uuid,                                    -- 저장한 로그인 계정(auth.uid)
  source text not null default 'live',
  logged_at timestamptz not null default now()
);
create index if not exists ops_svc_log_doc on private.ops_svc_log (doc_id, seq);
create index if not exists ops_svc_log_date on private.ops_svc_log (svc_date);
revoke all on table private.ops_svc_log from public, anon, authenticated;
revoke all on sequence private.ops_svc_log_seq_seq from public, anon, authenticated;

insert into private.ops_svc_log (doc_id, svc_date, room_id, entry, actor, source, logged_at)
select d.id, d.data ->> 'date', d.data ->> 'roomId', e.v,
       case when e.v ->> 'uid' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (e.v ->> 'uid')::uuid end,
       'backfill',
       coalesce(case when e.v ->> 'at' ~ '^[0-9]{10,14}$' then to_timestamp((e.v ->> 'at')::double precision / 1000) end, d.updated_at)
  from public.ops_docs d
  cross join lateral jsonb_array_elements(case when jsonb_typeof(d.data -> 'log') = 'array' then d.data -> 'log' else '[]'::jsonb end) with ordinality as e(v, o)
 where d.col = 'roomSvc'
   and not exists (select 1 from private.ops_svc_log b where b.source = 'backfill')
 order by d.id, e.o desc;

-- 새 이력 줄 수: n의 앞 k줄을 빼면 o의 앞부분과 같아지는 가장 작은 k(0..maxk). 없으면 null
-- 오래된 줄은 lim(화면·ops_merge 모두 20)줄을 넘을 때만 뒤에서 빠질 수 있다: n 길이 >= least(o 길이 + k, lim)
create or replace function private.svc_new_count(n jsonb, o jsonb, maxk int, lim int)
returns int language plpgsql immutable set search_path = '' as $f$
declare ln int; lo int; i int;
begin
  n := case when jsonb_typeof(n) = 'array' then n else '[]'::jsonb end;
  o := case when jsonb_typeof(o) = 'array' then o else '[]'::jsonb end;
  ln := jsonb_array_length(n); lo := jsonb_array_length(o);
  for i in 0 .. least(ln, maxk) loop
    if ln - i <= lo and ln >= least(lo + i, lim) and
       (select coalesce(jsonb_agg(t.e order by t.x), '[]'::jsonb) from jsonb_array_elements(n) with ordinality t(e, x) where t.x > i)
     = (select coalesce(jsonb_agg(t.e order by t.x), '[]'::jsonb) from jsonb_array_elements(o) with ordinality t(e, x) where t.x <= ln - i)
    then return i; end if;
  end loop;
  return null;
end $f$;
revoke execute on function private.svc_new_count(jsonb, jsonb, int, int) from public, anon;

create or replace function private.ops_svc_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb; dept text; uid text; nm text;
  n jsonb; k int; forced jsonb;
  meta constant text[] := array['log','updatedAt','date','roomId','propertyId'];
begin
  if auth.uid() is null then return new; end if;
  a := private.ops_actor();
  if a is null or (a ->> 'owner')::boolean then return new; end if;
  dept := a ->> 'dept'; uid := a ->> 'uid';
  nm := case when a ->> 'kind' = 'personal' then a ->> 'name' end;
  n := coalesce(new.data -> 'log', '[]'::jsonb);
  if jsonb_typeof(n) <> 'array' then
    raise exception '청소 기록 이력 형식이 맞지 않습니다' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    k := private.svc_new_count(n, old.data -> 'log', 3, 20);
    if k is null then
      raise exception '청소 기록 이력은 고치거나 지울 수 없습니다(새 줄을 앞에 덧붙이기만 됩니다)' using errcode = '42501';
    end if;
    if k = 0 and (new.data - meta) is distinct from (old.data - meta) then
      raise exception '청소 상태를 바꿀 때는 이력이 한 줄 남아야 합니다' using errcode = '42501';
    end if;
  else
    k := jsonb_array_length(n);
  end if;
  if k > 0 then
    select jsonb_agg(case when t.x <= k and jsonb_typeof(t.e) = 'object'
                          then t.e || jsonb_build_object('uid', uid, 'role', dept)
                                   || case when nm is not null then jsonb_build_object('by', nm) else '{}'::jsonb end
                          else t.e end order by t.x)
      into forced from jsonb_array_elements(n) with ordinality t(e, x);
    new.data := jsonb_set(new.data, '{log}', forced);
  end if;
  return new;
end $f$;

create or replace function private.ops_svc_archive()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare n jsonb; k int; ch jsonb;
begin
  if auth.uid() is null then return null; end if;                -- 서버 함수(초기화·복구)는 보관하지 않음
  n := case when jsonb_typeof(new.data -> 'log') = 'array' then new.data -> 'log' else '[]'::jsonb end;
  if tg_op = 'UPDATE' then
    k := coalesce(private.svc_new_count(n, old.data -> 'log', 50, 20), jsonb_array_length(n));   -- 규칙 밖(SYSTEM OWNER) 변경은 남은 줄 전부를 새 줄로 보관
    select coalesce(jsonb_object_agg(x.key, new.data -> x.key), '{}'::jsonb) into ch
      from jsonb_object_keys(new.data || old.data) as x(key)
     where x.key not in ('log', 'updatedAt') and (new.data -> x.key) is distinct from (old.data -> x.key);
    -- 새 줄 없이 이력이 줄었으면(SYSTEM OWNER 정리 등) 지운 줄 수를 남긴다. 보통 저장은 줄을 더할 때만 오래된 줄이 빠진다
    if k = 0 and jsonb_array_length(n) < (case when jsonb_typeof(old.data -> 'log') = 'array' then jsonb_array_length(old.data -> 'log') else 0 end) then
      ch := ch || jsonb_build_object('(지운 이력 줄 수)', jsonb_array_length(old.data -> 'log') - jsonb_array_length(n));
    end if;
  else
    k := jsonb_array_length(n);
    ch := new.data - 'log' - 'updatedAt';
  end if;
  if k = 0 then
    if ch <> '{}'::jsonb then
      insert into private.ops_svc_log (doc_id, svc_date, room_id, entry, changed, actor)
      values (new.id, new.data ->> 'date', new.data ->> 'roomId', '{"act":"(이력 줄 없이 바뀜)"}'::jsonb, ch, auth.uid());
    end if;
    return null;
  end if;
  insert into private.ops_svc_log (doc_id, svc_date, room_id, entry, changed, actor)
  select new.id, new.data ->> 'date', new.data ->> 'roomId', t.e, case when t.x = 1 then ch else '{}'::jsonb end, auth.uid()
    from jsonb_array_elements(n) with ordinality t(e, x)
   where t.x <= k
   order by t.x desc;
  return null;
end $f$;

drop trigger if exists ops_docs_svc_guard on public.ops_docs;
create trigger ops_docs_svc_guard before insert or update on public.ops_docs
  for each row when (new.col = 'roomSvc') execute function private.ops_svc_guard();
drop trigger if exists ops_docs_svc_archive on public.ops_docs;
create trigger ops_docs_svc_archive after insert or update on public.ops_docs
  for each row when (new.col = 'roomSvc') execute function private.ops_svc_archive();
