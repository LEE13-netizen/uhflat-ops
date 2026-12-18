-- 0074 업무 채팅 기본 — 지점마다 전체 방 하나(글 · 읽음 · 실시간 · 1년 자동 삭제)
-- 근거(CLAUDE.md 2026-12-18 대표 결정 289 ~ 294, 설계 docs/업무채팅-웹푸시-설계메모.md 2 · 3 · 9 · 10 · 11장):
--   · 289 · 291: 업무 채팅 = 지점마다 전체 방 하나(받는 곳 고르기 없음, @이름 · 부서 이름으로 부름).
--   · 292 = 나: 글 1년 보관. "시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림"(질문 문구).
--   · 293 = 가: 채팅 글 해석 → 부서 할 일(해석 결과 칸만 이 파일에 둠 — 만들기 · 고치기 함수는 다음 규칙).
--   · 294 = 라: AI 보조 · 번역(원문 언어 · 번역 칸만 이 파일에 둠 — 채우는 것은 서버 함수 chat-ai).
--   · 결정 200: 키핑은 한 동 → 글마다 서버가 동(bld)을 붙인다.
--
-- 만드는 것
-- 1) public.chat_msgs   글 한 줄. 표에 직접 넣기 · 고치기 · 지우기 없음(함수만). 읽기 = 같은 지점 로그인 직원 전원(공용 PIN 포함)
-- 2) public.chat_reads  사람당 마지막으로 읽은 글 번호(본인 줄만 읽음)
-- 3) public.chat_day    하루(근무) 끝 AI 정리(요약 · 놓친 것). 채우기 = 서버 함수(service_role)만
-- 4) 함수  public.chat_send(글, client_id, 부른 사람들)  — 개인 계정 + 서약 동의만. 같은 client_id면 같은 줄(연타 · 다시 보내기 1줄)
--          public.chat_read(마지막 번호)                 — 읽음(앞으로만)
--          public.chat_delete(글 번호)                   — 본인 5분 안 · 부서장 · OWNER. 줄은 남기고 글 · 사진 칸을 비움(지운 사람 · 시각 남김)
-- 5) 감사 기록(0039): chat_msgs에 붙임 — 글 · 지움이 남는다. 글 본문은 메모처럼 전화 꼴 숫자를 가려서 남긴다(audit_mark_t)
-- 6) 실시간: supabase_realtime 출판에 chat_msgs
-- 7) 1년 자동 삭제: private.chat_purge() — 매일 04:40(한국). 건수는 private.audit_purge_log
-- 하지 않는 것(다음 규칙): 버튼 자동 글 트리거 · 푸시 호출(pg_net → push-send) · 해석 결과로 기록 만들기 · 사진 저장 칸
-- 손님 정보: 시스템은 글에 손님 이름 · 연락처를 덧붙이지 않는다(0028 조건 3). 채팅 글은 가림 없음(2026-12-18 대표, 설계 메모 9장 예외)
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0074_work_chat.down.sql
-- 시험: tools/qa/sql/0074-work-chat-local-test.sql(로컬) · tools/qa/sql/0074-work-chat-test.sql(시험 DB, 끝에 되돌림)

-- 1) 표 --------------------------------------------------------------------------------
create table if not exists public.chat_msgs (
  id bigint generated always as identity primary key,
  branch_id text not null references public.branches(id),
  at timestamptz not null default clock_timestamp(),
  uid uuid,                                   -- 쓴 사람(자동 글 · 서버 = null)
  name text,                                  -- 그때 이름(계정 이름이 바뀌어도 그대로)
  dept text,                                  -- FO · HK · FM · MG
  kind text not null default 'user',          -- user(사람 글) · auto(버튼 자동 글) · card(버튼 카드)
  body text not null default '',
  lang text,                                  -- 원문 언어(ko · en · …, 모르면 null)
  tr jsonb,                                   -- 번역 {"ko": "...", "en": "..."}(chat-ai가 채움)
  rooms text[] not null default '{}',         -- 글 안 호수 중 객실 목록에 있는 것(객실 id "main-1713")
  bld text not null default 'common',         -- 글의 동(호수의 동 · 없으면 쓴 사람 담당 동 · 그것도 없으면 common)
  mention_uids uuid[] not null default '{}',  -- @부른 사람
  mention_depts text[] not null default '{}', -- 부른 부서(글 안 "프론트 · 키핑 · 시설 · 관리")
  parse jsonb,                                -- 해석 결과(종류 · 호수 · 품목 · 수 · 방법) — 다음 규칙이 채움
  parse_src text,                             -- rule · ai · edit
  ref_col text,                               -- 연결 기록(ops_docs 모음 · id)
  ref_id text,
  photos text[] not null default '{}',        -- 사진 경로(최대 5, 다음 규칙)
  client_id text,                             -- 화면이 만든 보내기 번호(연타 · 다시 보내기 1줄)
  audit_id bigint,                            -- 자동 글의 원천 감사 기록 번호(다음 규칙)
  deleted_at timestamptz,
  deleted_by uuid
);
alter table public.chat_msgs drop constraint if exists chat_msgs_kind_chk;
alter table public.chat_msgs add constraint chat_msgs_kind_chk check (kind in ('user', 'auto', 'card'));
alter table public.chat_msgs drop constraint if exists chat_msgs_body_len;
alter table public.chat_msgs add constraint chat_msgs_body_len check (length(body) <= 2000);
alter table public.chat_msgs drop constraint if exists chat_msgs_bld_fmt;
alter table public.chat_msgs add constraint chat_msgs_bld_fmt check (bld ~ '^[a-z0-9_]{1,20}$');
alter table public.chat_msgs drop constraint if exists chat_msgs_photos_n;
alter table public.chat_msgs add constraint chat_msgs_photos_n check (cardinality(photos) <= 5);
alter table public.chat_msgs drop constraint if exists chat_msgs_src_chk;
alter table public.chat_msgs add constraint chat_msgs_src_chk check (parse_src is null or parse_src in ('rule', 'ai', 'edit'));
create unique index if not exists chat_msgs_client on public.chat_msgs (branch_id, uid, client_id) where client_id is not null;
create unique index if not exists chat_msgs_audit on public.chat_msgs (audit_id) where audit_id is not null;
create index if not exists chat_msgs_branch_id on public.chat_msgs (branch_id, id desc);
create index if not exists chat_msgs_branch_at on public.chat_msgs (branch_id, at);
create index if not exists chat_msgs_rooms on public.chat_msgs using gin (rooms);
comment on table public.chat_msgs is '업무 채팅 글(0074, 결정 289 ~ 294). 넣기 · 지우기는 함수만. 1년 보관(292)';

create table if not exists public.chat_reads (
  uid uuid primary key references public.profiles(user_id) on delete cascade,
  branch_id text not null references public.branches(id),
  last_id bigint not null default 0,
  at timestamptz not null default now()
);
comment on table public.chat_reads is '업무 채팅 읽음(0074) — 사람당 마지막으로 읽은 글 번호. 쓰기는 chat_read만';

create table if not exists public.chat_day (
  branch_id text not null references public.branches(id),
  day date not null,
  shift text not null default 'day',          -- day(0시 기준 하루) · night(야간 근무)
  summary text,
  missed jsonb not null default '[]',         -- 놓친 것(글 번호 · 종류 · 호수)
  status text not null default 'ok',          -- ok · fail(오늘 정리 못 함)
  at timestamptz not null default now(),
  primary key (branch_id, day, shift)
);
comment on table public.chat_day is '업무 채팅 하루 끝 AI 정리(0074, 결정 294). 채우기 = 서버 함수만. 1년 보관';

-- 권한: 읽기만(넣기 · 고치기 · 지우기는 아래 함수). 서버 함수(service_role)는 자동 글 · 번역 · 정리를 쓴다
revoke all on table public.chat_msgs, public.chat_reads, public.chat_day from public, anon, authenticated;
grant select on table public.chat_msgs, public.chat_reads, public.chat_day to authenticated;
grant select, insert, update on table public.chat_msgs, public.chat_day to service_role;
grant select on table public.chat_reads to service_role;
alter table public.chat_msgs enable row level security;
alter table public.chat_reads enable row level security;
alter table public.chat_day enable row level security;
drop policy if exists "chat read same branch" on public.chat_msgs;
create policy "chat read same branch" on public.chat_msgs for select to authenticated
  using (branch_id = (select private.fb_branch()));
drop policy if exists "chat reads own" on public.chat_reads;
create policy "chat reads own" on public.chat_reads for select to authenticated
  using (uid = (select auth.uid()));
drop policy if exists "chat day same branch" on public.chat_day;
create policy "chat day same branch" on public.chat_day for select to authenticated
  using (branch_id = (select private.fb_branch()));

-- 2) 글 안 호수 → 객실 id · 동 ----------------------------------------------------------------
-- 3~4자리 숫자 중 객실 목록(property.main.rooms의 "<동>-<호수>")에 있는 것만. 시각 · 가격 · 수량 꼴은 뺀다
-- ("14시" · "2개" · "30,000" · "10:30" · "3병"). 앞뒤가 숫자 · 쉼표 · 점 · 쌍점이면 호수가 아니다
create or replace function private.chat_rooms(p_branch text, p_body text)
returns text[] language sql stable security definer set search_path = '' as $f$
  with nums as (
    select distinct m[1] as n
      from regexp_matches(coalesce(p_body, ''),
             '(?:^|[^0-9,.:])([0-9]{3,4})(?![0-9,.:])(?!\s*(?:시|분|개|병|원|명|박|장|층|일|월|년|%|번째|회|만|천))', 'g') m
  ), keys as (
    select k from public.ops_docs o, jsonb_object_keys(case when jsonb_typeof(o.data -> 'rooms') = 'object' then o.data -> 'rooms' else '{}'::jsonb end) k
     where o.col = 'property' and o.id = 'main' and o.branch_id = p_branch
  )
  select coalesce(array_agg(distinct keys.k order by keys.k), '{}') from keys join nums on keys.k ~ ('^[a-z0-9_]+-' || nums.n || '$')
$f$;
revoke execute on function private.chat_rooms(text, text) from public, anon, authenticated;

-- 동: 호수가 한 동이면 그 동, 두 동이 섞이면 common, 호수가 없으면 쓴 사람 담당 동(키핑 0061 home_b), 없으면 common
create or replace function private.chat_bld(p_rooms text[], p_uid uuid)
returns text language sql stable security definer set search_path = '' as $f$
  select coalesce(
    (select case when count(distinct split_part(r, '-', 1)) = 1 then min(split_part(r, '-', 1)) else 'common' end
       from unnest(p_rooms) r having count(*) > 0),
    (select nullif(pr.home_b, '') from public.profiles pr where pr.user_id = p_uid and pr.active),
    'common')
$f$;
revoke execute on function private.chat_bld(text[], uuid) from public, anon, authenticated;

-- 부른 부서: 글 안 부서 이름(앞에 @가 있어도 없어도). 하우스키핑 · 룸메이드 = 키핑
create or replace function private.chat_depts(p_body text)
returns text[] language sql immutable set search_path = '' as $f$
  select coalesce(array_agg(d order by d), '{}') from (
    select 'FO' d where p_body ~* '(프론트|front)'
    union select 'HK' where p_body ~* '(키핑|하우스키핑|룸메이드|housekeeping|\mHK\M)'
    union select 'FM' where p_body ~* '(시설|facility|maintenance)'
    union select 'MG' where p_body ~ '(관리팀|관리 부서|관리부)') s
$f$;

-- 3) 보내기 -------------------------------------------------------------------------------
-- 돌려줌 {id, at, dup(같은 client_id로 이미 보낸 줄이면 true), rooms, bld}
create or replace function public.chat_send(p_body text, p_client_id text, p_mentions uuid[] default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor(); me uuid := auth.uid(); br text; b text; rr text[]; mu uuid[]; r record;
begin
  if a is null or me is null then raise exception '로그인한 직원만 보낼 수 있습니다' using errcode = '42501'; end if;
  if a ->> 'kind' <> 'personal' then
    raise exception '공용 계정은 업무 채팅을 읽기만 합니다. 개인 계정으로 보내 주세요' using errcode = '42501';
  end if;
  if not private.pledge_ok(private.pledge_cur()) then
    raise exception '서약 동의 뒤에 보낼 수 있습니다' using errcode = '42501';
  end if;
  select pr.branch_id into br from public.profiles pr where pr.user_id = me and pr.active;
  if br is null then raise exception '지점을 알 수 없는 계정입니다' using errcode = '42501'; end if;
  b := btrim(coalesce(p_body, ''));
  if b = '' then raise exception '빈 글은 보낼 수 없습니다' using errcode = '23514'; end if;
  if length(b) > 2000 then raise exception '글은 2,000자까지입니다' using errcode = '23514'; end if;
  if p_client_id is null or p_client_id !~ '^[A-Za-z0-9_-]{8,40}$' then
    raise exception '보내기 번호가 맞지 않습니다' using errcode = '23514';
  end if;
  select m.id, m.at, m.rooms, m.bld into r from public.chat_msgs m where m.branch_id = br and m.uid = me and m.client_id = p_client_id;
  if found then return jsonb_build_object('id', r.id, 'at', r.at, 'dup', true, 'rooms', to_jsonb(r.rooms), 'bld', r.bld); end if;

  rr := private.chat_rooms(br, b);
  -- 부른 사람: 화면이 고른 계정(자동 완성) + 글 안 "@이름"이 정확히 맞는 계정. 같은 지점 · 활성만
  select coalesce(array_agg(distinct pr.user_id), '{}') into mu from public.profiles pr
   where pr.branch_id = br and pr.active and pr.user_id <> me
     and (pr.user_id = any(coalesce(p_mentions, '{}'))
          or position('@' || pr.name in b) > 0);
  insert into public.chat_msgs (branch_id, uid, name, dept, kind, body, rooms, bld, mention_uids, mention_depts, client_id)
  values (br, me, a ->> 'name', a ->> 'dept', 'user', b, rr, private.chat_bld(rr, me), mu, private.chat_depts(b), p_client_id)
  on conflict (branch_id, uid, client_id) where client_id is not null do nothing
  returning id, at, rooms, bld into r;
  if r.id is null then   -- 같은 순간 두 번(연타): 먼저 들어간 줄
    select m.id, m.at, m.rooms, m.bld into r from public.chat_msgs m where m.branch_id = br and m.uid = me and m.client_id = p_client_id;
    return jsonb_build_object('id', r.id, 'at', r.at, 'dup', true, 'rooms', to_jsonb(r.rooms), 'bld', r.bld);
  end if;
  return jsonb_build_object('id', r.id, 'at', r.at, 'dup', false, 'rooms', to_jsonb(r.rooms), 'bld', r.bld);
end $f$;
revoke execute on function public.chat_send(text, text, uuid[]) from public, anon;
grant execute on function public.chat_send(text, text, uuid[]) to authenticated;

-- 4) 읽음(앞으로만) -----------------------------------------------------------------------
create or replace function public.chat_read(p_last bigint)
returns bigint language plpgsql security definer set search_path = '' as $f$
declare me uuid := auth.uid(); br text; v bigint;
begin
  select pr.branch_id into br from public.profiles pr where pr.user_id = me and pr.active;
  if br is null then return null; end if;          -- 공용 계정 · 모르는 계정: 읽음을 남기지 않음(화면이 기기에 둠)
  select coalesce(max(m.id), 0) into v from public.chat_msgs m where m.branch_id = br and m.id <= coalesce(p_last, 0);
  insert into public.chat_reads (uid, branch_id, last_id, at) values (me, br, v, now())
  on conflict (uid) do update set last_id = greatest(public.chat_reads.last_id, excluded.last_id), at = now(), branch_id = excluded.branch_id
  returning last_id into v;
  return v;
end $f$;
revoke execute on function public.chat_read(bigint) from public, anon;
grant execute on function public.chat_read(bigint) to authenticated;

-- 5) 지우기(본인 5분 안 · 부서장 · OWNER). 줄은 남기고 글 · 사진 · 번역 · 해석을 비운다 ---------------------
create or replace function public.chat_delete(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); me uuid := auth.uid(); m record; br text;
begin
  if a is null or me is null or a ->> 'kind' <> 'personal' then
    raise exception '개인 계정만 지울 수 있습니다' using errcode = '42501';
  end if;
  select pr.branch_id into br from public.profiles pr where pr.user_id = me and pr.active;
  select * into m from public.chat_msgs x where x.id = p_id and x.branch_id = br;
  if not found then raise exception '없는 글입니다' using errcode = 'P0002'; end if;
  if m.deleted_at is not null then return jsonb_build_object('id', m.id, 'already', true); end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false)
          or (m.kind = 'user' and m.uid = me and m.at > now() - interval '5 minutes')) then
    raise exception '내 글은 보낸 뒤 5분 안에만 지울 수 있습니다. 그 뒤는 부서장에게 요청해 주세요' using errcode = '42501';
  end if;
  update public.chat_msgs set body = '', photos = '{}', tr = null, parse = null, deleted_at = now(), deleted_by = me where id = m.id;
  return jsonb_build_object('id', m.id, 'already', false);
end $f$;
revoke execute on function public.chat_delete(bigint) from public, anon;
grant execute on function public.chat_delete(bigint) to authenticated;

-- 6) 감사 기록(0039) — 글 본문은 메모처럼 전화 꼴 숫자를 가려 남긴다 ---------------------------------
select private.audit_attach('public.chat_msgs', '업무 채팅', array['FO', 'HK', 'FM', 'MG'], null, array['body']);
-- 1년 자동 삭제(chat_purge)가 지운 줄까지 감사 기록에 다시 남지 않게 지우기는 붙이지 않는다(지우기는 chat_purge뿐 — 화면 지움은 고침)
drop trigger if exists zz_biz_audit on public.chat_msgs;
create trigger zz_biz_audit after insert or update on public.chat_msgs for each row execute function private.biz_audit_row();

-- 7) 실시간 ------------------------------------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.chat_msgs;
exception when duplicate_object then null; when undefined_object then raise notice '실시간 출판 없음(로컬)'; end $$;

-- 8) 1년 자동 삭제(결정 292 = 나) ------------------------------------------------------------
create or replace function private.chat_purge()
returns void language plpgsql security definer set search_path = '' as $f$
declare n1 bigint; n2 bigint;
begin
  delete from public.chat_msgs where at < now() - interval '1 year';
  get diagnostics n1 = row_count;
  delete from public.chat_day where day < (now() at time zone 'Asia/Seoul')::date - 366;
  get diagnostics n2 = row_count;
  insert into private.audit_purge_log (kind, n) values ('chat_msgs', n1), ('chat_day', n2);
end $f$;
revoke execute on function private.chat_purge() from public, anon, authenticated;
do $$ begin
  perform cron.unschedule('chat_purge') where exists (select 1 from cron.job where jobname = 'chat_purge');
  perform cron.schedule('chat_purge', '40 19 * * *', 'select private.chat_purge()');
exception when invalid_schema_name or undefined_table or undefined_function then raise notice 'pg_cron 없음(로컬)'; end $$;
