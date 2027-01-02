-- 0126 미성년 투숙: 등록 · 안내 보냄 기록 · 보낼 동의서 파일 자리
-- 근거: 대표 지시(2027-01-02, 641 세션 채팅 원문) "새로 만들지말고 그거 그대로 이용하느데 ops 에 미성년자 일 시 등록하고 관련 안내 서류 발송 할 수있게 / 교육자료 통해 멘트까지 합쳐서 발송 구현해달라는것"
--       대표 승인(같은 채팅 원문) "승인하고 만들기". 설계 docs/미성년투숙-641-설계.md 0장
--       승인 범위: 시험 DB 진행 · PR 합치기. 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림.
-- 만드는 것(새 것만 — 기존 표 · 함수 · 자료는 고치지 않는다)
-- 1) private.minor_stay: 등록 하나 = 한 줄. 누가 · 언제 등록했고 보냈는지만. 이름 · 생년월일 · 받은 서류는 저장하지 않는다
-- 2) private.minor_form: 보낼 빈 동의서 파일(지점에 하나). 설정 문서는 모든 직원 기기로 통째로 가므로 여기에 따로 둔다
-- 3) 누가 = 예약자 정보와 같은 판정(private.guest_actor: 개인 계정 · 프론트 · 관리 · OWNER · 서약). 공용 PIN · 키핑 · 시설 = 거절. 파일 바꾸기 = OWNER만
-- 4) 등록은 예약번호로 손님을 따라간다(룸체인지 · 연장 · 달 넘김). 같은 방 · 같은 날 다른 손님에게는 붙지 않는다
-- 5) 삭제: 손님 정보가 지워진 뒤(퇴실 1년) 함께. 등록을 취소한 줄은 취소 1년 뒤
-- 감사 기록: "1203호 미성년 손님 등록 · 등록 취소 · 안내 보냄", "미성년 동의서 파일 바꿈"과 사람 · 시각만
-- 되돌리기: supabase/rollback/0126_minor_stay.down.sql. 여러 번 돌려도 같다. 시험: tools/qa/sql/0126-minor-stay-test.sql

create table if not exists private.minor_stay (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null,
  room_id text not null check (room_id ~ '^[a-z]+-[0-9A-Za-z]{1,8}$'),
  ci_date date not null,
  res_no text,                                 -- 서버 안에서만(손님을 따라가는 데 씀). 화면에 돌려주지 않는다
  reg_at timestamptz not null default now(), reg_uid uuid, reg_name text,
  sent_at timestamptz, sent_uid uuid, sent_name text, sent_lang text check (sent_lang in ('ko', 'en', 'ja', 'zh')),
  off_at timestamptz, off_uid uuid, off_name text
);
create index if not exists minor_stay_room on private.minor_stay (branch_id, room_id, ci_date) where off_at is null;
create index if not exists minor_stay_res on private.minor_stay (branch_id, res_no) where off_at is null;
revoke all on table private.minor_stay from public, anon, authenticated, service_role;
comment on table private.minor_stay is '미성년 투숙 등록(0126). 함수로만. 손님 이름 · 생년월일 · 서류 없음';

create table if not exists private.minor_form (
  branch_id text primary key,
  name text not null check (length(name) between 1 and 80),
  mime text not null check (mime in ('image/png', 'image/jpeg', 'application/pdf')),
  b64 text not null check (length(b64) between 20 and 2800000 and b64 ~ '^[A-Za-z0-9+/]+={0,2}$'),
  at timestamptz not null default now(), by_uid uuid, by_name text
);
revoke all on table private.minor_form from public, anon, authenticated, service_role;
comment on table private.minor_form is '보낼 빈 동의서 파일(0126). 작성된 동의서를 넣는 곳이 아님';

create or replace function private.minor_note(a jsonb, b text, rid text, k text, label text)
returns void language sql security definer set search_path = '' as $f$
  insert into private.biz_audit (branch_id, actor_uid, actor_name, actor_kind, actor_dept, actor_grade, tbl, col, doc_id, op, paths, after, depts, room, label)
  values (b, (a ->> 'uid')::uuid, a ->> 'name', 'personal', a ->> 'dept',
          case when (a ->> 'owner')::boolean then 'owner' when (a ->> 'head')::boolean then 'head' when (a ->> 'lead')::boolean then 'lead' else 'staff' end,
          'minor', 'minor', coalesce(rid, 'form'), 'note', array['st'], jsonb_build_object('kind', k, 'room', split_part(rid, '-', 2)), array['FO', 'MG'], rid, label)
$f$;
revoke execute on function private.minor_note(jsonb, text, text, text, text) from public, anon, authenticated;

-- 이 방 · 이 입실일 손님의 등록 한 줄(없으면 null)
create or replace function private.minor_find(b text, rid text, ci date)
returns private.minor_stay language sql stable security definer set search_path = '' as $f$
  with g as (select (select x.res_no from public.guest_info x where x.branch_id = b and x.room_id = rid and x.ci_date = ci and x.gone_at is null) r)
  select m from private.minor_stay m, g
   where m.branch_id = b and m.off_at is null
     and ((m.room_id = rid and m.ci_date = ci and (m.res_no is null or g.r is null or m.res_no = g.r))
       or (m.res_no = g.r and (m.room_id = rid
            -- 예약 하나로 방을 둘 쓰는 손님의 다른 방에는 붙지 않는다: 등록한 방의 숙박이 끝났거나 없어졌을 때만 옮긴 것으로 본다
            or coalesce((select max(o.plan_out) from public.guest_info o where o.branch_id = b and o.room_id = m.room_id and o.res_no = m.res_no and o.gone_at is null) <= ci, true))))
   order by (m.room_id = rid and m.ci_date = ci) desc, m.reg_at desc limit 1
$f$;
revoke execute on function private.minor_find(text, text, date) from public, anon, authenticated;

create or replace function private.minor_row(m private.minor_stay)
returns jsonb language sql immutable set search_path = '' as $f$
  select case when m.id is null then jsonb_build_object('on', false) else jsonb_build_object('on', true, 'at', m.reg_at, 'by', m.reg_name, 'uid', m.reg_uid,
    'sentAt', m.sent_at, 'sentBy', m.sent_name, 'lang', m.sent_lang) end
$f$;
revoke execute on function private.minor_row(private.minor_stay) from public, anon, authenticated;

create or replace function public.minor_get(p_room text, p_ci date)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor();
begin return private.minor_row(private.minor_find(private.fb_branch(), p_room, p_ci)); end $f$;

-- p_act: reg 등록 · off 등록 취소(등록한 본인 · 프론트/관리 부서장 · OWNER) · sent 안내 보냄(다시 보내면 마지막 것으로, 지난 것은 감사 기록에)
create or replace function public.minor_act(p_room text, p_ci date, p_act text, p_lang text default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); u uuid := (a ->> 'uid')::uuid; m private.minor_stay; no text := split_part(p_room, '-', 2);
begin
  if p_act is null or p_act not in ('reg', 'off', 'sent') then raise exception '모르는 동작입니다.' using errcode = '22023'; end if;
  if p_ci is null or p_ci not between (now() at time zone 'Asia/Seoul')::date - 400 and (now() at time zone 'Asia/Seoul')::date + 400
     or not exists (select 1 from public.ops_docs o where o.col = 'property' and o.id = 'main' and o.branch_id = b and o.data -> 'rooms' ? p_room) then
    raise exception '객실과 입실일을 확인해 주세요.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('minor:' || b, 0));
  m := private.minor_find(b, p_room, p_ci);
  if p_act = 'reg' then
    if m.id is not null then return private.minor_row(m); end if;   -- 두 번 눌러도 · 두 사람이 눌러도 한 줄
    insert into private.minor_stay (branch_id, room_id, ci_date, res_no, reg_uid, reg_name)
      values (b, p_room, p_ci, (select x.res_no from public.guest_info x where x.branch_id = b and x.room_id = p_room and x.ci_date = p_ci and x.gone_at is null), u, a ->> 'name') returning * into m;
    perform private.minor_note(a, b, p_room, 'reg', no || '호 미성년 손님 등록');
  elsif m.id is null then raise exception '등록이 취소되었습니다. 다시 등록해 주세요.' using errcode = '22023';
  elsif p_act = 'off' then
    if not (m.reg_uid is not distinct from u or coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'owner')::boolean, false)) then
      raise exception '등록한 %님이나 부서장만 취소할 수 있습니다.', coalesce(m.reg_name, '직원') using errcode = '42501'; end if;
    update private.minor_stay set off_at = now(), off_uid = u, off_name = a ->> 'name' where id = m.id;
    perform private.minor_note(a, b, p_room, 'off', no || '호 미성년 손님 등록 취소');
    m := null;
  else
    if p_lang is null or p_lang not in ('ko', 'en', 'ja', 'zh') then raise exception '보낸 언어를 확인해 주세요.' using errcode = '22023'; end if;
    update private.minor_stay set sent_at = now(), sent_uid = u, sent_name = a ->> 'name', sent_lang = p_lang where id = m.id returning * into m;
    perform private.minor_note(a, b, p_room, 'sent', no || '호 미성년 안내 보냄');
  end if;
  return private.minor_row(m);
end $f$;

create or replace function public.minor_form()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor();
begin return (select jsonb_build_object('name', f.name, 'mime', f.mime, 'b64', f.b64, 'at', f.at) from private.minor_form f where f.branch_id = private.fb_branch()); end $f$;

create or replace function public.minor_form_put(p_name text, p_mime text, p_b64 text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch();
begin
  if not coalesce((a ->> 'owner')::boolean, false) then raise exception '동의서 파일은 대표 계정만 바꿀 수 있습니다.' using errcode = '42501'; end if;
  insert into private.minor_form (branch_id, name, mime, b64, by_uid, by_name) values (b, btrim(p_name), p_mime, p_b64, (a ->> 'uid')::uuid, a ->> 'name')
    on conflict (branch_id) do update set name = excluded.name, mime = excluded.mime, b64 = excluded.b64, at = now(), by_uid = excluded.by_uid, by_name = excluded.by_name;
  perform private.minor_note(a, b, null, 'form', '미성년 동의서 파일 바꿈');
  return public.minor_form();
end $f$;
revoke execute on function public.minor_get(text, date), public.minor_act(text, date, text, text), public.minor_form(), public.minor_form_put(text, text, text) from public, anon;
grant execute on function public.minor_get(text, date), public.minor_act(text, date, text, text), public.minor_form(), public.minor_form_put(text, text, text) to authenticated;

-- 손님 줄(guest_info)이 퇴실 1년 뒤 지워지면 등록도 지운다
create or replace function private.minor_purge()
returns int language plpgsql security definer set search_path = '' as $f$
declare n int;
begin
  delete from private.minor_stay m where m.off_at < now() - interval '1 year'
     or (m.reg_at < now() - interval '1 year' and not exists (select 1 from public.guest_info x where x.branch_id = m.branch_id
           and ((m.res_no is not null and x.res_no = m.res_no) or (x.room_id = m.room_id and x.ci_date = m.ci_date))));
  get diagnostics n = row_count; return n;
end $f$;
revoke execute on function private.minor_purge() from public, anon, authenticated, service_role;
do $$ begin
  perform cron.schedule('minor_purge', '40 19 * * *', 'select private.minor_purge()');   -- 매일 04:40 KST
exception when invalid_schema_name or undefined_function then raise notice 'pg_cron 없음 — minor_purge 예약 안 함';
end $$;
