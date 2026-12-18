-- 0075 업무 채팅 2 — 답장 · 버튼 자동 글 · 푸시 · AI 부르기 · AI 호출 기록
-- 근거(CLAUDE.md 2026-12-18 대표 결정 289 ~ 296, 설계 docs/업무채팅-웹푸시-설계메모.md 3-1 · 4-3 · 4-6 · 5 · 8 · 11장):
--   · 0074와 같은 승인 범위(결정 292 문구 "시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림" — Ops 10기 해석, 2026-12-18).
--   · 296 = 가: 답장으로 "완료"면 그 일 완료 → 답장 대상 글 번호(reply_to) 칸. 완료 처리 자체는 해석 규칙(다음 규칙)이 한다.
--   · 대표 방향 정리(2026-12-18) 원칙 1: 단추를 누르면 채팅에 자동 글, 넘치지 않게 묶음("✓ 청소 완료 2실 · 1203 1207 · 김메이드").
--   · 원칙 3 · 설계 5장: 푸시는 넷만(내 동 · 내 부서 몫 / 내 담당 방 / 나를 부른 글 / 다시 울림). 이 파일은 "나를 부른 글 · 부른 부서 · 내 담당 방"까지.
--     해석으로 생긴 할 일 몫 · 다시 울림은 해석 규칙(다음 규칙)이 같은 보낼 줄(chat_out)에 넣는다.
--   · 294 = 라 · Ops 지시(2026-12-18): AI 함수 chat-ai는 「업무 채팅 C」가 만든다. 이 파일은 부르는 쪽 + 호출 기록(본문 없음) + 하루 호출 수.
--   · Ops 지시(2026-12-18): service_role 키를 사람이 옮기지 않는다 → DB 안에서 무작위 비밀을 만들어 Vault 'chat_fn_secret'에 두고
--     pg_net 호출 헤더 x-ops-secret로 보낸다. 서버 함수(push-send · chat-ai)는 chat_fn_secret_ok(값)로 비교한다(service_role만 실행).
--     함수 주소(https://<ref>.supabase.co)도 사람이 넣지 않는다 — 서버 함수가 불릴 때 chat_cfg_init(SUPABASE_URL)로 한 번 적는다. 그전에는 보낼 줄만 쌓이고 1분마다 다시 보낸다.
--
-- 바꾸는 것
-- 1) chat_msgs 칸 더함: reply_to(같은 지점 글만) · auto(자동 글 묶음 정보 {key, n, rooms, uid, last})
-- 2) chat_send 새 판(p_reply · p_parse 더함). 옛 판(3개 인자)은 지우고 같은 이름 · 기본값으로 대신한다(옛 화면 호출 그대로 됨)
--    p_parse = 화면 규칙 해석(js/chatparse.js) 결과. 서버는 모양만 거르고 parse · parse_src='rule'로 둔다(기록 만들기는 다음 규칙)
-- 3) 버튼 자동 글: private.biz_audit에 줄이 생길 때(트리거) 정해 둔 동작만 chat_msgs kind='auto'로. 같은 사람 · 같은 동작 5분 안이면 한 줄에 묶음
--    동작 표 = private.chat_auto_rules(설정 한 곳, 원칙 4). 서버(연동) · 예약표 · 손님 정보 · 채팅 자신은 올리지 않는다
-- 4) 보낼 줄 private.chat_out(push-send · chat-ai 부르기) + private.chat_out_send(번호) + 1분마다 다시 보내기(10분까지) · 30일 삭제
--    받을 사람 = 부른 사람(@이름) + 부른 부서의 근무 중 개인 계정(키핑은 글의 동과 담당 동이 맞을 때) + 글 안 호수의 오늘 담당(roomSvc asg.to), 쓴 사람 빼고
--    근무 중 = 오늘 · 어제 duty 기록에서 마지막이 "시작"이고 14시간 안(화면 dutySpans와 같은 규칙)
-- 5) AI 부르기: 사람 글이 한국어가 아니거나(한글 없음) · 화면 규칙 결과가 없고 호수 또는 요청 낱말이 있을 때 chat-ai {act:"parse"}
-- 6) AI 호출 기록 private.chat_ai_calls + public.chat_ai_log(…) · public.chat_ai_today(지점)(service_role만). 본문은 남기지 않는다. 1년 삭제
--    + (보안 점검 B1 · B2, Ops 10기 2026-12-18) public.chat_ai_take(지점, 사람, 종류, 글) — 하루 지점 상한 · 사람당 1분 · 1시간 제한을 한 번에 세고 넘으면 거절,
--      통과하면 "진행 중" 줄을 넣고 번호를 돌려줌(동시 요청도 넘지 않게 지점 잠금). 결과는 public.chat_ai_done(번호, …)으로 채움. 상한 = chat_cfg 한 곳(ai_day 2000 · ai_per_min 20 · ai_per_hour 200)
-- 7) 설정: private.chat_cfg(fn_base) · public.chat_cfg_init(url) · public.chat_fn_secret_ok(값) (service_role만)
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0075_work_chat_auto.down.sql
-- 시험: tools/qa/sql/0075-work-chat-auto-local-test.sql(로컬)

-- 1) 칸 ---------------------------------------------------------------------------------
alter table public.chat_msgs add column if not exists reply_to bigint;
alter table public.chat_msgs add column if not exists auto jsonb;
create index if not exists chat_msgs_reply on public.chat_msgs (reply_to) where reply_to is not null;
create index if not exists chat_msgs_auto on public.chat_msgs (branch_id, ((auto ->> 'key')), at desc) where kind = 'auto';
comment on column public.chat_msgs.reply_to is '답장 대상 글 번호(0075, 결정 296 = 가) — 같은 지점 글만';
comment on column public.chat_msgs.auto is '자동 글 묶음 정보(0075): key · n · rooms · uid · last';

-- 2) 보내기 새 판 -------------------------------------------------------------------------
drop function if exists public.chat_send(text, text, uuid[]);
create or replace function public.chat_send(p_body text, p_client_id text, p_mentions uuid[] default '{}', p_reply bigint default null, p_parse jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor(); me uuid := auth.uid(); br text; b text; rr text[]; mu uuid[]; r record; pz jsonb;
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
  if p_reply is not null and not exists (select 1 from public.chat_msgs x where x.id = p_reply and x.branch_id = br) then
    raise exception '답장할 글이 없습니다' using errcode = '23514';
  end if;
  pz := private.chat_parse_ok(p_parse);

  rr := private.chat_rooms(br, b);
  select coalesce(array_agg(distinct pr.user_id), '{}') into mu from public.profiles pr
   where pr.branch_id = br and pr.active and pr.user_id <> me
     and (pr.user_id = any(coalesce(p_mentions, '{}'))
          or position('@' || pr.name in b) > 0);
  insert into public.chat_msgs (branch_id, uid, name, dept, kind, body, rooms, bld, mention_uids, mention_depts, client_id, reply_to, parse, parse_src)
  values (br, me, a ->> 'name', a ->> 'dept', 'user', b, rr, private.chat_bld(rr, me), mu, private.chat_depts(b), p_client_id, p_reply,
          pz, case when pz is not null then 'rule' end)
  on conflict (branch_id, uid, client_id) where client_id is not null do nothing
  returning id, at, rooms, bld into r;
  if r.id is null then
    select m.id, m.at, m.rooms, m.bld into r from public.chat_msgs m where m.branch_id = br and m.uid = me and m.client_id = p_client_id;
    return jsonb_build_object('id', r.id, 'at', r.at, 'dup', true, 'rooms', to_jsonb(r.rooms), 'bld', r.bld);
  end if;
  return jsonb_build_object('id', r.id, 'at', r.at, 'dup', false, 'rooms', to_jsonb(r.rooms), 'bld', r.bld);
end $f$;
revoke execute on function public.chat_send(text, text, uuid[], bigint, jsonb) from public, anon;
grant execute on function public.chat_send(text, text, uuid[], bigint, jsonb) to authenticated;

-- 화면 규칙 해석 결과 모양 거르기(C와 맞춘 모양): kind deliv · defect · lost · hand · none, items [{id, qty 1~99}] 최대 10, 그 밖 칸은 버림
create or replace function private.chat_parse_ok(p jsonb)
returns jsonb language sql immutable set search_path = '' as $f$
  select case
    when p is null or jsonb_typeof(p) <> 'object' or coalesce(p ->> 'kind', '') not in ('deliv', 'defect', 'lost', 'hand', 'none') then null
    else jsonb_strip_nulls(jsonb_build_object(
      'kind', p ->> 'kind',
      'room', nullif(left(regexp_replace(coalesce(p ->> 'room', ''), '[^0-9A-Za-z-]', '', 'g'), 8), ''),
      'rid', nullif(left(regexp_replace(coalesce(p ->> 'rid', ''), '[^0-9a-z_-]', '', 'g'), 30), ''),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('id', left(e ->> 'id', 20), 'qty', least(greatest(coalesce((e ->> 'qty')::int, 1), 1), 99))), '[]'::jsonb)
                  from (select e from jsonb_array_elements(case when jsonb_typeof(p -> 'items') = 'array' then p -> 'items' else '[]'::jsonb end) e
                         where coalesce(e ->> 'id', '') ~ '^[a-z0-9_]{1,20}$' and coalesce(e ->> 'qty', '1') ~ '^[0-9]{1,3}$' limit 10) s),
      'how', nullif(left(regexp_replace(coalesce(p ->> 'how', ''), '[^a-z]', '', 'g'), 12), ''),
      'urgent', case when (p ->> 'urgent') = 'true' then true end))
  end
$f$;

-- 3) 설정 · 비밀 ---------------------------------------------------------------------------
create table if not exists private.chat_cfg (k text primary key, v text not null, at timestamptz not null default now());
revoke all on table private.chat_cfg from public, anon, authenticated, service_role;

create or replace function public.chat_cfg_init(p_url text)
returns boolean language plpgsql security definer set search_path = '' as $f$
begin
  if p_url is null or p_url !~ '^https://[a-z0-9]{20}\.supabase\.co$' then return false; end if;
  insert into private.chat_cfg (k, v) values ('fn_base', p_url) on conflict (k) do nothing;
  return true;
end $f$;
revoke execute on function public.chat_cfg_init(text) from public, anon, authenticated;
grant execute on function public.chat_cfg_init(text) to service_role;

-- 무작위 비밀(있으면 그대로). Vault가 없는 곳(로컬 시험)은 chat_cfg에 둔다
create or replace function private.chat_secret()
returns text language plpgsql security definer set search_path = '' as $f$
declare s text;
begin
  begin
    select decrypted_secret into s from vault.decrypted_secrets where name = 'chat_fn_secret';
    if s is null then
      perform pg_advisory_xact_lock(hashtext('chat_fn_secret'));
      select decrypted_secret into s from vault.decrypted_secrets where name = 'chat_fn_secret';
      if s is null then
        s := encode(extensions.gen_random_bytes(32), 'hex');
        perform vault.create_secret(s, 'chat_fn_secret', '업무 채팅 → 서버 함수(push-send · chat-ai) 호출 확인(0075). 사람이 옮기지 않음');
      end if;
    end if;
    return s;
  exception when invalid_schema_name or undefined_table or undefined_function then
    select v into s from private.chat_cfg where k = 'secret_local';
    if s is null then s := encode(extensions.gen_random_bytes(32), 'hex'); insert into private.chat_cfg (k, v) values ('secret_local', s) on conflict (k) do nothing; end if;
    return s;
  end;
end $f$;
revoke execute on function private.chat_secret() from public, anon, authenticated, service_role;

create or replace function public.chat_fn_secret_ok(p text)
returns boolean language sql security definer set search_path = '' as $f$
  select p is not null and length(p) = 64 and p = private.chat_secret()
$f$;
revoke execute on function public.chat_fn_secret_ok(text) from public, anon, authenticated;
grant execute on function public.chat_fn_secret_ok(text) to service_role;
select private.chat_secret();   -- 지금 만들어 둠

-- 4) 보낼 줄 ------------------------------------------------------------------------------
create table if not exists private.chat_out (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  fn text not null,                    -- push-send · chat-ai
  msg_id bigint,
  body jsonb not null,
  tries int not null default 0,
  sent_at timestamptz,
  req_id bigint,                       -- pg_net 요청 번호
  code text                            -- nourl · nonet · err
);
alter table private.chat_out drop constraint if exists chat_out_fn_chk;
alter table private.chat_out add constraint chat_out_fn_chk check (fn in ('push-send', 'chat-ai'));
create index if not exists chat_out_wait on private.chat_out (at) where sent_at is null;
revoke all on table private.chat_out from public, anon, authenticated, service_role;

create or replace function private.chat_out_send(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $f$
declare o record; base text; rid bigint;
begin
  select * into o from private.chat_out where id = p_id and sent_at is null for update skip locked;
  if not found then return; end if;
  select v into base from private.chat_cfg where k = 'fn_base';
  if base is null then update private.chat_out set tries = tries + 1, code = 'nourl' where id = p_id; return; end if;
  begin
    select net.http_post(url := base || '/functions/v1/' || o.fn, body := o.body,
                         headers := jsonb_build_object('Content-Type', 'application/json', 'x-ops-secret', private.chat_secret()),
                         timeout_milliseconds := 8000) into rid;
    update private.chat_out set sent_at = now(), req_id = rid, tries = tries + 1, code = null where id = p_id;
  exception when others then
    update private.chat_out set tries = tries + 1, code = left('err:' || sqlstate, 20) where id = p_id;
  end;
end $f$;
revoke execute on function private.chat_out_send(bigint) from public, anon, authenticated, service_role;

create or replace function private.chat_out_put(p_fn text, p_msg bigint, p_body jsonb)
returns bigint language plpgsql security definer set search_path = '' as $f$
declare i bigint;
begin
  insert into private.chat_out (fn, msg_id, body) values (p_fn, p_msg, p_body) returning id into i;
  perform private.chat_out_send(i);
  return i;
end $f$;
revoke execute on function private.chat_out_put(text, bigint, jsonb) from public, anon, authenticated, service_role;

-- 1분마다: 못 보낸 줄(10분 안) 다시 · 30일 지난 줄 지움
create or replace function private.chat_out_tick()
returns void language plpgsql security definer set search_path = '' as $f$
declare i bigint;
begin
  for i in select id from private.chat_out where sent_at is null and at > now() - interval '10 minutes' and tries < 10 order by id limit 50 loop
    perform private.chat_out_send(i);
  end loop;
  delete from private.chat_out where at < now() - interval '30 days';
end $f$;
revoke execute on function private.chat_out_tick() from public, anon, authenticated, service_role;

-- 근무 중 개인 계정(화면 dutySpans와 같은 규칙: 마지막이 "시작"이고 14시간 안)
create or replace function private.chat_on_duty(p_branch text)
returns table (uid uuid, dept text, b text) language sql stable security definer set search_path = '' as $f$
  with ev as (
    select (d.data ->> 'uid') as u, d.data ->> 'dept' as dept, coalesce(d.data ->> 'b', '') as b, d.data ->> 'type' as t,
           coalesce((d.data ->> 'at')::bigint, 0) as at
      from public.ops_docs d
     where d.col = 'duty' and d.branch_id = p_branch and coalesce((d.data ->> 'personal')::boolean, false)
       and d.data ->> 'date' in (to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD'), to_char((now() at time zone 'Asia/Seoul')::date - 1, 'YYYY-MM-DD'))
       and coalesce(d.data ->> 'uid', '') ~ '^[0-9a-f-]{36}$'
  ), last as (
    select distinct on (u) u, dept, b, t, at from ev order by u, at desc
  )
  select l.u::uuid, l.dept, l.b from last l
   join public.profiles p on p.user_id = l.u::uuid and p.active and p.branch_id = p_branch
   where l.t = 'start' and l.at > (extract(epoch from now()) * 1000)::bigint - 14 * 3600000
$f$;
revoke execute on function private.chat_on_duty(text) from public, anon, authenticated, service_role;

-- 받을 사람(쓴 사람 빼고): 부른 사람 · 부른 부서 근무 중(키핑은 동 맞을 때) · 글 안 호수의 오늘 담당
create or replace function private.chat_targets(m public.chat_msgs)
returns uuid[] language sql stable security definer set search_path = '' as $f$
  select coalesce(array_agg(distinct x), '{}') from (
    select unnest(m.mention_uids) x
    union
    select d.uid from private.chat_on_duty(m.branch_id) d
     where d.dept = any(m.mention_depts)
       and (d.dept <> 'HK' or m.bld = 'common' or d.b = '' or d.b = m.bld)
    union
    select (s.data -> 'asg' ->> 'to')::uuid from public.ops_docs s
     where s.col = 'roomSvc' and s.branch_id = m.branch_id
       and s.id = any(select to_char((m.at at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD') || '__' || r from unnest(m.rooms) r)
       and coalesce(s.data -> 'asg' ->> 'to', '') ~ '^[0-9a-f-]{36}$'
  ) t where x is not null and x is distinct from m.uid
$f$;
revoke execute on function private.chat_targets(public.chat_msgs) from public, anon, authenticated, service_role;

-- 5) 사람 글이 들어오면: 푸시(받을 사람이 있을 때) · AI 부르기(조건) ---------------------------------
create or replace function private.chat_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare u uuid[]; urg boolean;
begin
  if new.kind <> 'user' then return null; end if;
  u := private.chat_targets(new);
  urg := new.body ~* '(긴급|급해요|급합니다|urgent|asap)';
  if cardinality(u) > 0 then
    perform private.chat_out_put('push-send', new.id, jsonb_build_object('act', 'send', 'branch', new.branch_id, 'uids', to_jsonb(u), 'kind', 'chat',
      'ref', new.id::text, 'title', coalesce(new.name, '') || case when cardinality(new.rooms) > 0 then ' · ' || array_to_string(array(select split_part(r, '-', 2) from unnest(new.rooms) r), ' ') else '' end,
      'body', left(new.body, 80), 'url', '?chat=' || new.id, 'tag', 'chat-' || new.id, 'urgent', urg));
  end if;
  -- AI: 한글이 없는 글(번역 · 해석) 또는 화면 규칙이 못 잡았는데 호수 · 요청 낱말이 있는 글(결정 294 = 라)
  if new.body !~ '[가-힣]' and new.body ~ '[A-Za-z]{2,}'
     or (new.parse is null and (cardinality(new.rooms) > 0 or new.body ~* '(부탁|주세요|필요|해 ?주|please|need)')) then
    perform private.chat_out_put('chat-ai', new.id, jsonb_build_object('act', 'parse', 'branch', new.branch_id, 'msgId', new.id, 'text', new.body,
      'lang', case when new.body ~ '[가-힣]' then 'ko' end, 'bld', new.bld));
  end if;
  return null;
end $f$;
revoke execute on function private.chat_after_insert() from public, anon, authenticated, service_role;
drop trigger if exists chat_after_insert on public.chat_msgs;
create trigger chat_after_insert after insert on public.chat_msgs for each row execute function private.chat_after_insert();

-- 6) 버튼 자동 글 ----------------------------------------------------------------------------
-- 동작 표(설정 한 곳): 모음 · 동작 · 감사 기록 이름(label) 앞부분 정규식 → 자동 글 머리. 순서(ord) 작은 것부터 첫 일치
create table if not exists private.chat_auto_rules (
  ord int primary key,
  col text not null,
  op text,                    -- null = 아무 동작
  label_re text not null,     -- 감사 기록 이름(label) 정규식
  key text not null,          -- 묶음 열쇠
  head text not null,         -- 자동 글 머리("✓ 청소 완료")
  enabled boolean not null default true
);
revoke all on table private.chat_auto_rules from public, anon, authenticated, service_role;
insert into private.chat_auto_rules (ord, col, op, label_re, key, head) values
  (10, 'roomSvc', null, '^퇴실 확인·청소 시작', 'svc_start', '▶ 청소 시작'),
  (11, 'roomSvc', null, '^청소 시작', 'svc_start', '▶ 청소 시작'),
  (12, 'roomSvc', null, '(^청소 끝·인스펙 대기|→ 인스펙 대기)', 'svc_cleaned', '✓ 청소 끝 · 인스펙 대기'),
  (13, 'roomSvc', null, '^청소 완료', 'svc_done', '✓ 청소 완료'),
  (14, 'roomSvc', null, '^인스펙 끝', 'svc_insp', '✓ 인스펙 완료 · 입실 가능'),
  (15, 'roomSvc', null, '^퇴실 완료$', 'svc_co', '↗ 퇴실 확인'),
  (16, 'roomSvc', null, '^입실$', 'svc_ci', '↘ 입실'),
  (17, 'roomSvc', null, '^손님 아직 있음', 'svc_still', '⚠ 손님 아직 있음'),
  (18, 'roomSvc', null, '^레이트 ', 'svc_late', '⏱ 레이트'),
  (19, 'roomSvc', null, '^연장\(', 'svc_ext', '↻ 연장'),
  (20, 'roomSvc', null, '^더티룸 표시$', 'svc_dirty', '더티룸 표시'),
  (21, 'roomSvc', null, '^재실 요청 ', 'svc_req', '재실 청소 요청'),
  (22, 'roomSvc', null, '(취소|해제)$', 'svc_cancel', '↩ 취소'),
  (30, 'deliveries', 'insert', '.', 'dl_new', '불출 요청'),
  (31, 'deliveries', 'update', '.', 'dl_upd', '불출'),
  (40, 'tasks', 'insert', '.', 'task_new', '업무 생김'),
  (41, 'tasks', 'update', '^업무 상태: .* → 완료 ', 'task_done', '✓ 업무 완료'),
  (42, 'tasks', 'update', '^업무 상태: .* → (보류|취소) ', 'task_hold', '업무 보류 · 취소'),
  (50, 'lostFound', 'insert', '.', 'lost_new', '분실물 발견'),
  (60, 'handovers', 'insert', '.', 'hand_new', '인수인계 보냄'),
  (70, '*', 'undo', '.', 'undo', '↩ 되돌림')
on conflict (ord) do nothing;

create or replace function private.chat_from_audit()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  ru record; no text; m record; vrooms text[]; n int; who text; txt text; vbld text; t0 timestamptz := clock_timestamp();
begin
  -- 사람이 누른 것만(서버 연동 · 시스템 제외), 채팅 자신 · 손님 정보 · 예약표 등 표 기록 제외
  if new.actor_kind <> 'personal' or new.tbl <> 'public.ops_docs' or new.col is null or new.branch_id is null then return null; end if;
  if new.col not in ('roomSvc', 'deliveries', 'tasks', 'lostFound', 'handovers') and new.op <> 'undo' then return null; end if;
  select * into ru from private.chat_auto_rules r
   where r.enabled and (r.col = new.col or r.col = '*') and (r.op is null or r.op = new.op) and coalesce(new.label, '') ~ r.label_re
   order by r.ord limit 1;
  if not found then return null; end if;
  no := nullif(split_part(coalesce(new.room, ''), '-', 2), '');
  who := coalesce(new.actor_name, '');
  vbld := coalesce(nullif(split_part(coalesce(new.room, ''), '-', 1), ''), 'common');
  if vbld !~ '^[a-z0-9_]{1,20}$' then vbld := 'common'; end if;
  -- 같은 사람 · 같은 열쇠 · 같은 동 · 5분 안의 자동 글이 있으면 한 줄에 묶음
  select c.* into m from public.chat_msgs c
   where c.branch_id = new.branch_id and c.kind = 'auto' and c.auto ->> 'key' = ru.key and c.auto ->> 'uid' = coalesce(new.actor_uid::text, '')
     and c.bld = vbld and c.at > t0 - interval '5 minutes'
   order by c.id desc limit 1;
  if found then
    vrooms := m.rooms; if new.room is not null and not (new.room = any(vrooms)) then vrooms := vrooms || new.room; end if;
    n := coalesce((m.auto ->> 'n')::int, 1) + 1;
    txt := ru.head || case when cardinality(vrooms) > 1 then ' ' || cardinality(vrooms) || '실' else '' end
           || case when cardinality(vrooms) > 0 then ' · ' || array_to_string(array(select split_part(r, '-', 2) from unnest(vrooms) r), ' ') else '' end
           || case when cardinality(vrooms) = 0 and n > 1 then ' ' || n || '건' else '' end
           || case when who <> '' then ' · ' || who else '' end;
    update public.chat_msgs set body = left(txt, 2000), rooms = vrooms, auto = m.auto || jsonb_build_object('n', n, 'last', new.id)
     where id = m.id;
  else
    txt := ru.head
           || case when ru.key in ('task_new', 'task_done', 'task_hold') then ' · ' || left(regexp_replace(coalesce(new.label, ''), '^업무 (만들기|상태): (.* → [^ ]+ )?', ''), 60) else '' end
           || case when ru.key = 'undo' then ' · ' || left(regexp_replace(coalesce(new.label, ''), '^되돌리기: ', ''), 40) else '' end
           || case when no is not null then ' · ' || no else '' end
           || case when who <> '' then ' · ' || who else '' end;
    insert into public.chat_msgs (branch_id, at, uid, name, dept, kind, body, rooms, bld, audit_id, ref_col, ref_id, auto)
    values (new.branch_id, t0, null, null, new.actor_dept, 'auto', left(txt, 2000),
            case when new.room is not null then array[new.room] else '{}' end, vbld, new.id, new.col, new.doc_id,
            jsonb_build_object('key', ru.key, 'n', 1, 'uid', coalesce(new.actor_uid::text, ''), 'last', new.id))
    on conflict (audit_id) where audit_id is not null do nothing;
  end if;
  return null;
exception when others then
  return null;   -- 자동 글이 실패해도 업무 저장(감사 기록)은 그대로(원칙: 기록 하나도 사라지면 안 됨)
end $f$;
revoke execute on function private.chat_from_audit() from public, anon, authenticated, service_role;
drop trigger if exists chat_from_audit on private.biz_audit;
create trigger chat_from_audit after insert on private.biz_audit for each row execute function private.chat_from_audit();

-- 자동 글은 감사 기록에 다시 남기지 않는다(원천이 이미 감사 기록 — 두 번 · 되먹임 방지). 사람 글 · 지움은 그대로 남음
drop trigger if exists zz_biz_audit on public.chat_msgs;
create trigger zz_biz_audit after insert or update on public.chat_msgs for each row when (new.kind <> 'auto') execute function private.biz_audit_row();

-- 7) AI 호출 기록(본문 없음) -------------------------------------------------------------------
create table if not exists private.chat_ai_calls (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  branch_id text not null,
  msg_id bigint,
  act text not null,                   -- parse · tr · day
  model text,
  tok_in int, tok_out int,
  ok boolean not null default true,
  code text                            -- off · limit · timeout · err
);
create index if not exists chat_ai_calls_day on private.chat_ai_calls (branch_id, at);
revoke all on table private.chat_ai_calls from public, anon, authenticated, service_role;

create or replace function public.chat_ai_log(p_branch text, p_msg bigint, p_act text, p_model text, p_in int, p_out int, p_ok boolean, p_code text default null)
returns bigint language plpgsql security definer set search_path = '' as $f$
declare i bigint;
begin
  if p_act not in ('parse', 'tr', 'day') then raise exception 'act' using errcode = '22023'; end if;
  insert into private.chat_ai_calls (branch_id, msg_id, act, model, tok_in, tok_out, ok, code)
  values (left(p_branch, 20), p_msg, p_act, left(p_model, 60), greatest(coalesce(p_in, 0), 0), greatest(coalesce(p_out, 0), 0), coalesce(p_ok, false), left(p_code, 20))
  returning id into i;
  return i;
end $f$;
create or replace function public.chat_ai_today(p_branch text)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select jsonb_build_object('n', count(*), 'ok', count(*) filter (where ok), 'tok_in', coalesce(sum(tok_in), 0), 'tok_out', coalesce(sum(tok_out), 0))
    from private.chat_ai_calls where branch_id = p_branch and at >= ((now() at time zone 'Asia/Seoul')::date::timestamp at time zone 'Asia/Seoul')
$f$;
revoke execute on function public.chat_ai_log(text, bigint, text, text, int, int, boolean, text), public.chat_ai_today(text) from public, anon, authenticated;
grant execute on function public.chat_ai_log(text, bigint, text, text, int, int, boolean, text), public.chat_ai_today(text) to service_role;

-- 사람당 · 하루 제한(보안 점검 B1 · B2): 세고 + 넘으면 거절을 한 번에
alter table private.chat_ai_calls add column if not exists uid uuid;
alter table private.chat_ai_calls alter column ok drop not null;   -- null = 진행 중(chat_ai_take 뒤 chat_ai_done 전)
alter table private.chat_ai_calls alter column ok drop default;
create index if not exists chat_ai_calls_uid on private.chat_ai_calls (uid, at) where uid is not null;
insert into private.chat_cfg (k, v) values ('ai_day', '2000'), ('ai_per_min', '20'), ('ai_per_hour', '200') on conflict (k) do nothing;
create or replace function private.chat_cfg_n(p_k text, p_def int)
returns int language sql stable security definer set search_path = '' as $f$
  select coalesce((select case when v ~ '^[0-9]{1,6}$' then v::int end from private.chat_cfg where k = p_k), p_def)
$f$;
revoke execute on function private.chat_cfg_n(text, int) from public, anon, authenticated, service_role;

create or replace function public.chat_ai_take(p_branch text, p_uid uuid, p_act text, p_msg bigint)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare day0 timestamptz := ((now() at time zone 'Asia/Seoul')::date::timestamp at time zone 'Asia/Seoul'); i bigint;
begin
  if p_act not in ('parse', 'tr', 'day') or coalesce(p_branch, '') !~ '^[A-Za-z0-9_-]{1,20}$' then raise exception 'act · branch' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('chat_ai:' || p_branch));   -- 같은 지점 동시 요청은 줄 세움(넘지 않게)
  if (select count(*) from private.chat_ai_calls where branch_id = p_branch and at >= day0) >= private.chat_cfg_n('ai_day', 2000) then
    return jsonb_build_object('ok', false, 'code', 'limit', 'id', null);
  end if;
  if p_uid is not null and (
       (select count(*) from private.chat_ai_calls where uid = p_uid and at > now() - interval '1 minute') >= private.chat_cfg_n('ai_per_min', 20)
    or (select count(*) from private.chat_ai_calls where uid = p_uid and at > now() - interval '1 hour') >= private.chat_cfg_n('ai_per_hour', 200)) then
    return jsonb_build_object('ok', false, 'code', 'rate_user', 'id', null);
  end if;
  insert into private.chat_ai_calls (branch_id, msg_id, act, uid, ok) values (p_branch, p_msg, p_act, p_uid, null) returning id into i;
  return jsonb_build_object('ok', true, 'code', null, 'id', i);
end $f$;
create or replace function public.chat_ai_done(p_id bigint, p_model text, p_in int, p_out int, p_ok boolean, p_code text default null)
returns boolean language plpgsql security definer set search_path = '' as $f$
begin
  update private.chat_ai_calls set model = left(p_model, 60), tok_in = greatest(coalesce(p_in, 0), 0), tok_out = greatest(coalesce(p_out, 0), 0),
         ok = coalesce(p_ok, false), code = left(p_code, 20)
   where id = p_id and ok is null;
  return found;
end $f$;
revoke execute on function public.chat_ai_take(text, uuid, text, bigint), public.chat_ai_done(bigint, text, int, int, boolean, text) from public, anon, authenticated;
grant execute on function public.chat_ai_take(text, uuid, text, bigint), public.chat_ai_done(bigint, text, int, int, boolean, text) to service_role;

-- 8) 1년 삭제에 AI 호출 기록 더함 · 1분 보내기 --------------------------------------------------
create or replace function private.chat_purge()
returns void language plpgsql security definer set search_path = '' as $f$
declare n1 bigint; n2 bigint; n3 bigint;
begin
  delete from public.chat_msgs where at < now() - interval '1 year';
  get diagnostics n1 = row_count;
  delete from public.chat_day where day < (now() at time zone 'Asia/Seoul')::date - 366;
  get diagnostics n2 = row_count;
  delete from private.chat_ai_calls where at < now() - interval '1 year';
  get diagnostics n3 = row_count;
  insert into private.audit_purge_log (kind, n) values ('chat_msgs', n1), ('chat_day', n2), ('chat_ai_calls', n3);
end $f$;
revoke execute on function private.chat_purge() from public, anon, authenticated;
do $$ begin
  perform cron.unschedule('chat_out_tick') where exists (select 1 from cron.job where jobname = 'chat_out_tick');
  perform cron.schedule('chat_out_tick', '* * * * *', 'select private.chat_out_tick()');
exception when invalid_schema_name or undefined_table or undefined_function then raise notice 'pg_cron 없음(로컬)'; end $$;
