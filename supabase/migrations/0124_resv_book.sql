-- 0124 새 예약표로 바꾸기(대표 결정 637, 2027-01-01) — 설계: docs/시트연동-파일찾기-637.md
--   직원이 다른 예약표 파일에 적기 시작하면: 서버가 후보를 세고(바뀐 횟수 · 기간) 내용을 견준 결과(호수 · 밤 %)를 남긴다 → 프론트가 [이 예약표로 바꾸기] · [되돌리기].
--   저절로 바꾸기(auto_on)는 처음에 꺼짐 = 판정만 지켜봄. SYSTEM OWNER가 켠다. 저절로 바꾼 것도 같은 기록 · 같은 [되돌리기].
--   1) private.resv_book(쓰는 파일 번호 · 켜짐) · resv_cand(후보) · resv_book_log(바꾼 기록). 파일 번호는 직원 화면으로 나가지 않는다(md5 열쇠만)
--   2) 서버 함수만: gsheet_book_get · gsheet_book_stay · gsheet_book_seen · gsheet_book_peek · gsheet_book_auto
--   3) 보기(resv_book) = 프론트 · 관리 · OWNER 개인 계정 / 바꾸기 · 되돌리기(resv_book_pick · resv_book_undo) = 프론트 · 관리 부서장 · OWNER 개인 계정 / OWNER: resv_book_auto_set
--   이 규칙이 없어도 서버 함수는 지금처럼 돈다(함수가 없으면 마지막으로 반영한 파일). 판정 기준값은 서버 함수 한 곳(resv-sync-core BOOK).
--   승인: 637(시험 DB 진행 · PR 합치기). 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림.

create table if not exists private.resv_book (
  one boolean primary key default true check (one),
  file_id text, file_name text,              -- null = 마지막으로 반영한 파일을 계속(지금과 같음)
  auto_on boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into private.resv_book (one) values (true) on conflict do nothing;

create table if not exists private.resv_cand (
  file_id text primary key check (length(file_id) between 1 and 100),
  name text not null, mod text not null,     -- mod = 마지막으로 본 수정 시각(구글 글자 그대로)
  base text not null default '',             -- 쓰는 예약표의 수정 시각: 이것이 바뀌면(쓰던 예약표에 다시 적음) 처음부터 다시 센다
  mods integer not null default 0,           -- base 뒤에 바뀐 횟수(처음 본 것은 세지 않음)
  mod_first timestamptz, mod_last timestamptz,
  peek_mod text, peek_at timestamptz, rooms_pct smallint, nights_pct smallint, peek_fail text,
  no_auto boolean not null default false,    -- 되돌린 적이 있음 → 저절로는 다시 바꾸지 않음
  seen_at timestamptz not null default now()
);
create table if not exists private.resv_book_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  act text not null check (act in ('would', 'switch', 'undo')), how text not null check (how in ('auto', 'staff')),
  from_id text, from_name text, to_id text, to_name text, info jsonb, uid uuid, by_name text
);
alter table private.resv_book enable row level security;
alter table private.resv_cand enable row level security;
alter table private.resv_book_log enable row level security;
revoke all on private.resv_book, private.resv_cand, private.resv_book_log from public, anon, authenticated;

-- 지금 쓰는 파일 번호 · 이름
create or replace function private.resv_book_now()
returns table (id text, name text) language sql stable security definer set search_path = '' as $f$
  select coalesce(b.file_id, s.file_id), coalesce(case when b.file_id is not null then b.file_name end, s.file_name)
    from private.resv_book b left join public.sync_state s on s.source = 'resv' $f$;

-- 바꾸기 한 곳. 멈춰 둔 반영(pending)은 앞 파일 것이라 지운다 — 새 파일은 다음 실행에서 읽고, 크게 다르면 다시 멈춘다(결정 92 그대로)
create or replace function private.resv_book_move(p_id text, p_name text, p_act text, p_how text, p_info jsonb)
returns void language plpgsql security definer set search_path = '' as $f$
declare n record; a jsonb := private.ops_actor();
begin
  perform 1 from private.resv_book for update;
  select * into n from private.resv_book_now();
  update private.resv_book set file_id = p_id, file_name = left(p_name, 100), updated_at = now();
  update public.sync_state set pending = null, hold_at = null, hold_diff = null where source = 'resv' and hold_at is not null;
  insert into private.resv_book_log (act, how, from_id, from_name, to_id, to_name, info, uid, by_name)
  values (p_act, p_how, n.id, n.name, p_id, left(p_name, 100), p_info, auth.uid(), a ->> 'name');
  insert into private.biz_audit (branch_id, actor_uid, actor_name, actor_kind, actor_dept, actor_grade, tbl, col, doc_id, op, paths, after, depts, label)
  values (coalesce(private.fb_branch(), 'SEOCHO'), auth.uid(), coalesce(a ->> 'name', '구글 연동'), coalesce(a ->> 'kind', 'system'), a ->> 'dept',
          case when (a ->> 'owner')::boolean then 'owner' when (a ->> 'head')::boolean then 'head' when a is not null then 'staff' end,
          'screen', 'resv_book', p_act, 'note', array['from', 'to'], jsonb_build_object('from', left(n.name, 60), 'to', left(p_name, 60), 'how', p_how), array['FO'],
          case p_act when 'undo' then '예약표 되돌림: ' else '읽는 예약표 바꿈: ' end || left(p_name, 60));
end $f$;

-- 2) 서버 함수(service_role)만 ---------------------------------------------------------
create or replace function public.gsheet_book_get()
returns jsonb language sql stable security definer set search_path = '' as $f$
  select jsonb_build_object('id', b.file_id, 'auto', b.auto_on) from private.resv_book b $f$;

-- p = { base: 쓰는 예약표의 수정 시각, files: [{ id, name, mod }] } → 후보 전부. 같은 내용을 다시 보내도 횟수가 늘지 않는다
create or replace function public.gsheet_book_seen(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare f jsonb; b text := left(coalesce(p ->> 'base', ''), 40); m text; t timestamptz; cur text;
begin
  select n.id into cur from private.resv_book_now() n;
  for f in select x from jsonb_array_elements(case when jsonb_typeof(p -> 'files') = 'array' then p -> 'files' else '[]'::jsonb end) x limit 20 loop
    m := left(f ->> 'mod', 40);
    continue when coalesce(f ->> 'id', '') = '' or length(f ->> 'id') > 100 or coalesce(m, '') = '' or f ->> 'id' = cur;
    begin t := m::timestamptz; exception when others then continue; end;
    insert into private.resv_cand as c (file_id, name, mod, base) values (f ->> 'id', left(coalesce(f ->> 'name', ''), 100), m, b)
    on conflict (file_id) do update set name = excluded.name, seen_at = now(), mod = excluded.mod, base = excluded.base,
      mods = case when c.base <> excluded.base then 0 when c.mod <> excluded.mod then c.mods + 1 else c.mods end,
      mod_first = case when c.base <> excluded.base then null when c.mod <> excluded.mod then coalesce(c.mod_first, t) else c.mod_first end,
      mod_last = case when c.base <> excluded.base then null when c.mod <> excluded.mod then t else c.mod_last end;
  end loop;
  delete from private.resv_cand where seen_at < now() - interval '14 days' and not no_auto;
  return jsonb_build_object('auto', (select auto_on from private.resv_book), 'cands', coalesce((select jsonb_agg(jsonb_build_object('id', c.file_id, 'name', c.name, 'mod', c.mod, 'mods', c.mods,
    'first', c.mod_first, 'last', c.mod_last, 'peekMod', c.peek_mod, 'peekAt', c.peek_at, 'rooms', c.rooms_pct, 'nights', c.nights_pct, 'fail', c.peek_fail, 'noAuto', c.no_auto))
    from private.resv_cand c where c.seen_at > now() - interval '1 hour' and c.file_id is distinct from cur), '[]'::jsonb));
end $f$;

-- 견줄 것 = 지금 OPS의 투숙 기간(방마다 [입실, 퇴실]만 — 손님 정보 없음)
create or replace function public.gsheet_book_stay()
returns jsonb language sql stable security definer set search_path = '' as $f$
  select coalesce(o.data -> 'rooms', '{}'::jsonb) from public.ops_docs o where o.col = 'stayIndex' and o.id = 'main' $f$;

-- 살펴본 결과 = 숫자만(방 · 손님 값은 저장하지 않음)
create or replace function public.gsheet_book_peek(p jsonb)
returns boolean language plpgsql security definer set search_path = '' as $f$
begin
  update private.resv_cand set peek_mod = left(p ->> 'mod', 40), peek_at = now(), peek_fail = left(p ->> 'fail', 20),
         rooms_pct = (p ->> 'rooms')::smallint, nights_pct = (p ->> 'nights')::smallint
   where file_id = p ->> 'id';
  return found;
end $f$;

-- 확실할 때 서버가 부른다. 꺼져 있으면 바꾸지 않고 "바꿨을 것"만 남긴다(1주 지켜보기 · 같은 파일은 하루 1줄). → 'switch' | 'would' | 'no'
create or replace function public.gsheet_book_auto(p jsonb)
returns text language plpgsql security definer set search_path = '' as $f$
declare c private.resv_cand; n record;
begin
  select * into c from private.resv_cand where file_id = p ->> 'id';
  select * into n from private.resv_book_now();
  if c.file_id is null or c.no_auto or n.id is null or c.file_id = n.id or n.id is distinct from p ->> 'from' then return 'no'; end if;
  if (select auto_on from private.resv_book) then
    perform private.resv_book_move(c.file_id, c.name, 'switch', 'auto', p -> 'info'); return 'switch';
  end if;
  insert into private.resv_book_log (act, how, from_id, from_name, to_id, to_name, info)
  select 'would', 'auto', n.id, n.name, c.file_id, c.name, p -> 'info'
   where not exists (select 1 from private.resv_book_log l where l.act = 'would' and l.to_id = c.file_id and l.at > now() - interval '1 day');
  return 'would';
end $f$;

-- 3) 화면 ------------------------------------------------------------------------------
create or replace function private.resv_book_who()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  if a is null or a ->> 'kind' <> 'personal' or not (coalesce((a ->> 'owner')::boolean, false) or a ->> 'dept' in ('FO', 'MG')) then
    raise exception '예약표 바꾸기는 프론트 · 관리 개인 계정만 할 수 있습니다' using errcode = '42501';
  end if;
  return a;
end $f$;

-- 바꾸기 · 되돌리기는 예약표 전체가 바뀌는 일이라 부서장 · OWNER만(관리 부서장도 ops_actor의 dept는 FO)
create or replace function private.resv_book_can(a jsonb)
returns boolean language sql immutable set search_path = '' as $f$ select coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false) $f$;
create or replace function private.resv_book_head()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.resv_book_who();
begin
  if not private.resv_book_can(a) then raise exception '예약표를 바꾸거나 되돌리는 것은 프론트 · 관리 부서장과 OWNER만 할 수 있습니다 — 부서장에게 알려 주십시오' using errcode = '42501'; end if;
  return a;
end $f$;

-- 열쇠(key) = md5(파일 번호): 파일 번호를 화면에 보내지 않는다
create or replace function public.resv_book()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.resv_book_who(); n record; l private.resv_book_log;
begin
  select * into n from private.resv_book_now();
  select * into l from private.resv_book_log where act <> 'would' order by id desc limit 1;
  return jsonb_build_object('now', n.name, 'auto', (select auto_on from private.resv_book), 'owner', coalesce((a ->> 'owner')::boolean, false), 'can', private.resv_book_can(a),
    'last', case when l.id is not null then jsonb_build_object('id', l.id, 'at', l.at, 'act', l.act, 'how', l.how, 'from', l.from_name, 'to', l.to_name, 'by', l.by_name,
                 'undo', l.act = 'switch' and l.from_id is not null and l.to_id = n.id) end,
    'would', (select jsonb_build_object('n', count(*), 'last', max(at)) from private.resv_book_log where act = 'would' and at > now() - interval '30 days'),
    'cands', coalesce((select jsonb_agg(jsonb_build_object('key', md5(c.file_id), 'name', c.name, 'mods', c.mods, 'first', c.mod_first, 'last', c.mod_last, 'mod', c.mod,
                 'rooms', c.rooms_pct, 'nights', c.nights_pct, 'fail', c.peek_fail, 'fresh', c.peek_mod is not null and c.peek_at > now() - interval '1 day') order by c.mod_last desc nulls last, c.mod desc)
                 from private.resv_cand c where c.seen_at > now() - interval '1 hour' and c.file_id is distinct from n.id), '[]'::jsonb));
end $f$;

-- 고를 수 있는 것 = 서버가 하루 안에 살펴봤고 호수가 90% 넘게 같은 파일만(다른 지점 · 못 읽는 파일은 거절)
create or replace function public.resv_book_pick(p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.resv_book_head(); c private.resv_cand;
begin
  select * into c from private.resv_cand where md5(file_id) = p_key and seen_at > now() - interval '1 hour';
  if c.file_id is null then raise exception '그 예약표가 보이지 않습니다 — 화면을 새로 열고 다시 골라 주십시오' using errcode = '22023'; end if;
  if c.peek_at is null or c.peek_at < now() - interval '1 day' or coalesce(c.rooms_pct, 0) < 90 then
    raise exception '우리 예약표인지 확인되지 않아 바꿀 수 없습니다' using errcode = '22023'; end if;
  if c.file_id = (select n.id from private.resv_book_now() n) then return jsonb_build_object('ok', true, 'same', true); end if;
  perform private.resv_book_move(c.file_id, c.name, 'switch', 'staff', jsonb_build_object('rooms', c.rooms_pct, 'nights', c.nights_pct, 'mods', c.mods));
  return jsonb_build_object('ok', true, 'to', c.name);
end $f$;

-- 되돌리기: 마지막으로 바꾼 것 하나. 화면이 본 번호(p_id)와 다르면(그 사이 다른 사람이 바꿈) 거절. 되돌린 파일은 저절로 다시 바뀌지 않는다
create or replace function public.resv_book_undo(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.resv_book_head(); l private.resv_book_log; n record;
begin
  perform 1 from private.resv_book for update;
  select * into l from private.resv_book_log where act <> 'would' order by id desc limit 1;
  select * into n from private.resv_book_now();
  if l.id is null or l.id is distinct from p_id or l.act <> 'switch' or l.from_id is null or l.to_id is distinct from n.id then
    raise exception '그 사이 바뀌어 되돌릴 수 없습니다 — 화면을 새로 열어 확인해 주십시오' using errcode = '22023'; end if;
  insert into private.resv_cand (file_id, name, mod, no_auto) values (l.to_id, coalesce(l.to_name, ''), '', true)
  on conflict (file_id) do update set no_auto = true;
  perform private.resv_book_move(l.from_id, coalesce(l.from_name, ''), 'undo', 'staff', null);
  return jsonb_build_object('ok', true, 'to', l.from_name);
end $f$;

create or replace function public.resv_book_auto_set(p_on boolean)
returns boolean language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.resv_book_who();
begin
  if not coalesce((a ->> 'owner')::boolean, false) then raise exception '저절로 바꾸기는 SYSTEM OWNER만 켜고 끕니다' using errcode = '42501'; end if;
  update private.resv_book set auto_on = coalesce(p_on, false), updated_at = now();
  insert into private.biz_audit (branch_id, actor_uid, actor_name, actor_kind, actor_dept, actor_grade, tbl, col, doc_id, op, paths, after, depts, label)
  values (coalesce(private.fb_branch(), 'SEOCHO'), auth.uid(), a ->> 'name', 'personal', a ->> 'dept', 'owner', 'screen', 'resv_book', 'auto', 'note', array['auto'], jsonb_build_object('auto', coalesce(p_on, false)), array['FO'],
          '새 예약표로 저절로 바꾸기 ' || case when p_on then '켬' else '끔' end);
  return coalesce(p_on, false);
end $f$;

revoke execute on function private.resv_book_now(), private.resv_book_move(text, text, text, text, jsonb), private.resv_book_who(), private.resv_book_can(jsonb), private.resv_book_head() from public, anon, authenticated;
revoke execute on function public.gsheet_book_get(), public.gsheet_book_stay(), public.gsheet_book_seen(jsonb), public.gsheet_book_peek(jsonb), public.gsheet_book_auto(jsonb) from public, anon, authenticated;
grant execute on function public.gsheet_book_get(), public.gsheet_book_stay(), public.gsheet_book_seen(jsonb), public.gsheet_book_peek(jsonb), public.gsheet_book_auto(jsonb) to service_role;
revoke execute on function public.resv_book(), public.resv_book_pick(text), public.resv_book_undo(bigint), public.resv_book_auto_set(boolean) from public, anon;
grant execute on function public.resv_book(), public.resv_book_pick(text), public.resv_book_undo(bigint), public.resv_book_auto_set(boolean) to authenticated;
notify pgrst, 'reload schema';
