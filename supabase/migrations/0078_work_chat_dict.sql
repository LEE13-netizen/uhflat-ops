-- 0078 업무 채팅 5 — 대화(인사 · 짧은 답) 거르기 · 추가 사전(낱말 학습) · 하루 끝 정리 부르기
-- 근거(CLAUDE.md 2026-12-18 대표 지시 "업무 채팅 — 자유 글 정리 · 사용량 줄이기 · 낱말 학습"(Ops 10기 전달), 결정 293 · 294):
--   · 승인: 채팅 DB 규칙 범위(결정 292 문구 — Ops 10기 해석 "0078 예상 … 채팅 DB 규칙 범위로 봄"): 시험 DB 진행 · PR 합치기, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림.
--   · 2 "일상 대화는 AI 사용량에서 뺀다": 화면 규칙(js/chatparse.js)이 인사 · 짧은 답을 kind "chat"으로 보낸다 → 서버는 그 글을 AI에 보내지 않는다.
--     화면 규칙이 없는 옛 화면을 위해 서버도 아주 짧은 글(공백 빼고 5자 이하, 숫자 없음)은 보내지 않는다.
--   · 3 "낱말 학습 = OPS 규칙 낱말 사전에 표현을 추가"(AI 학습 아님): 추가 사전 public.chat_dict(지점별 표현 조각 · 종류 · 품목 · 더한 사람 · 시각 · 뺀 시각).
--     더하는 사람 = 프론트 부서 전원(대표 결정) — 개인 계정만(공용 PIN 막음). OWNER도 됨. 다른 부서는 결과 고치기만(0076 chat_parse_edit).
--     표현 모양 검사(Ops 정리): 2~20자 · 숫자 3자리 이상 · 전화 꼴 · 직원 이름 금지(호수 · 손님 정보 · 사람 이름이 들어가지 않게) · 같은 표현 중복 금지.
--     미리보기 = 지난 30일 글 중 이 표현이 든 글 수(chat_dict_preview) — 바뀌는 결과는 화면이 chatparse로 계산해 보인다. 기본 사전과의 충돌 경고도 화면(같은 파일 DICT).
--     빼기 = removed_at(줄은 남김), 언제든. 더하기 · 빼기는 감사 기록(0039)에 남는다.
--   · 1 "확인 필요"에서 안 치운 글은 하루 끝 정리 "놓친 것"으로: 하루 끝 정리 부르기 cron(00:05 한국) → chat-ai {act:"day"}(업무 채팅 C가 chat_day에 씀).
--     한계(설계 메모 13장 D의 야간 근무 이어 보기): 지금은 0시 기준 하루만. 야간 근무 끝 정리는 화면 [근무 끝]에서 부르는 길을 다음에(Ops와 정함).
-- 바꾸는 것
-- 1) private.chat_parse_ok: kind "chat" 받음
-- 2) private.chat_after_insert: kind chat · 아주 짧은 글은 AI에 보내지 않음(푸시는 그대로 — @부른 글은 짧아도 감)
-- 3) public.chat_dict + 함수 chat_dict_add · chat_dict_remove · chat_dict_preview, 읽기 = 같은 지점 로그인 직원(화면 · 서버 함수 사본이 기본 + 추가 사전을 합쳐 씀)
-- 4) private.chat_day_tick() + cron chat_day_tick(15:05 UTC = 00:05 한국)
-- 되돌리기: supabase/rollback/0078_work_chat_dict.down.sql. 시험: tools/qa/sql/0078-work-chat-dict-local-test.sql

-- 1) 해석 결과 모양: chat 받음 · need room · bld · check(0076과 같음) ----------------------------------------
create or replace function private.chat_parse_ok(p jsonb)
returns jsonb language sql immutable set search_path = '' as $f$
  select case
    when p is null or jsonb_typeof(p) <> 'object' or coalesce(p ->> 'kind', '') not in ('deliv', 'defect', 'lost', 'hand', 'chat', 'none') then null
    else jsonb_strip_nulls(jsonb_build_object(
      'kind', p ->> 'kind',
      'room', nullif(left(regexp_replace(coalesce(p ->> 'room', ''), '[^0-9A-Za-z-]', '', 'g'), 8), ''),
      'rid', nullif(left(regexp_replace(coalesce(p ->> 'rid', ''), '[^0-9a-z_-]', '', 'g'), 30), ''),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('id', left(e ->> 'id', 20), 'qty', least(greatest(coalesce((e ->> 'qty')::int, 1), 1), 99))), '[]'::jsonb)
                  from (select e from jsonb_array_elements(case when jsonb_typeof(p -> 'items') = 'array' then p -> 'items' else '[]'::jsonb end) e
                         where coalesce(e ->> 'id', '') ~ '^[a-z0-9_]{1,20}$' and coalesce(e ->> 'qty', '1') ~ '^[0-9]{1,3}$' limit 10) s),
      'how', nullif(left(regexp_replace(coalesce(p ->> 'how', ''), '[^a-z]', '', 'g'), 12), ''),
      'urgent', case when (p ->> 'urgent') = 'true' then true end,
      'need', case when (p ->> 'need') in ('room', 'bld', 'check') then p ->> 'need' end))
  end
$f$;

-- 2) 사람 글 들어오면: 대화 · 아주 짧은 글은 AI 안 부름 -------------------------------------------------
create or replace function private.chat_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare u uuid[]; urg boolean; plain boolean;
begin
  if new.kind <> 'user' then return null; end if;
  u := private.chat_targets(new);
  urg := new.body ~* '(긴급|급해요|급합니다|urgent|asap)';
  if cardinality(u) > 0 then
    perform private.chat_out_put('push-send', new.id, jsonb_build_object('act', 'send', 'branch', new.branch_id, 'uids', to_jsonb(u), 'kind', 'chat',
      'ref', new.id::text, 'title', coalesce(new.name, '') || case when cardinality(new.rooms) > 0 then ' · ' || array_to_string(array(select split_part(r, '-', 2) from unnest(new.rooms) r), ' ') else '' end,
      'body', left(new.body, 80), 'url', '?chat=' || new.id, 'tag', 'chat-' || new.id, 'urgent', urg));
  end if;
  plain := coalesce(new.parse ->> 'kind', '') = 'chat' or (length(regexp_replace(new.body, '\s', '', 'g')) <= 5 and new.body !~ '[0-9]');
  if not plain and (new.body !~ '[가-힣]' and new.body ~ '[A-Za-z]{2,}'
     or (new.parse is null and (cardinality(new.rooms) > 0 or new.body ~* '(부탁|주세요|필요|해 ?주|please|need)'))) then
    perform private.chat_out_put('chat-ai', new.id, jsonb_build_object('act', 'parse', 'branch', new.branch_id, 'msgId', new.id, 'text', new.body,
      'lang', case when new.body ~ '[가-힣]' then 'ko' end, 'bld', new.bld));
  end if;
  return null;
end $f$;
revoke execute on function private.chat_after_insert() from public, anon, authenticated, service_role;

-- 3) 추가 사전 ----------------------------------------------------------------------------------
create table if not exists public.chat_dict (
  id bigint generated always as identity primary key,
  branch_id text not null references public.branches(id),
  phrase text not null,
  kind text not null,
  item text,
  added_by uuid, added_name text, added_at timestamptz not null default now(),
  removed_by uuid, removed_at timestamptz
);
alter table public.chat_dict drop constraint if exists chat_dict_kind_chk;
alter table public.chat_dict add constraint chat_dict_kind_chk check (kind in ('deliv', 'defect', 'lost', 'hand', 'chat'));
create unique index if not exists chat_dict_live on public.chat_dict (branch_id, lower(phrase)) where removed_at is null;
revoke all on table public.chat_dict from public, anon, authenticated;
grant select on table public.chat_dict to authenticated, service_role;
alter table public.chat_dict enable row level security;
drop policy if exists "chat dict read" on public.chat_dict;
create policy "chat dict read" on public.chat_dict for select to authenticated using (branch_id = (select private.fb_branch()));
comment on table public.chat_dict is '업무 채팅 추가 사전(0078, 대표 지시 2026-12-18 낱말 학습) — 표현 조각만, 더하기 = 프론트 · OWNER 개인 계정, 빼기 = removed_at';

create or replace function private.chat_dict_who()
returns record language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); r record; br text;
begin
  if a is null or a ->> 'kind' <> 'personal' then raise exception '개인 계정만 사전을 고칠 수 있습니다' using errcode = '42501'; end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or a ->> 'dept' = 'FO') then
    raise exception '사전 추가 · 빼기는 프론트 부서만 합니다. 결과 줄 고치기는 누구나 됩니다' using errcode = '42501';
  end if;
  select pr.branch_id into br from public.profiles pr where pr.user_id = auth.uid() and pr.active;
  select auth.uid() as uid, a ->> 'name' as name, br as branch into r;
  return r;
end $f$;
revoke execute on function private.chat_dict_who() from public, anon;
grant execute on function private.chat_dict_who() to authenticated;

create or replace function public.chat_dict_add(p_phrase text, p_kind text, p_item text default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare w record; ph text := btrim(regexp_replace(coalesce(p_phrase, ''), '\s+', ' ', 'g')); i bigint;
begin
  select * into w from private.chat_dict_who() as x(uid uuid, name text, branch text);
  if length(ph) < 2 or length(ph) > 20 then raise exception '표현은 2~20자입니다(글 전체가 아니라 조각만)' using errcode = '23514'; end if;
  if ph ~ '[0-9]{3,}' then raise exception '호수 · 숫자는 넣지 않습니다(표현만)' using errcode = '23514'; end if;
  if ph ~ '(\+?82|0)1[0-9][- .]?[0-9]{3,4}' or ph ~ '@' then raise exception '연락처 · 아이디는 넣지 않습니다' using errcode = '23514'; end if;
  if exists (select 1 from public.profiles p where p.branch_id = w.branch and p.active and length(p.name) >= 2 and position(lower(p.name) in lower(ph)) > 0) then
    raise exception '사람 이름은 넣지 않습니다' using errcode = '23514';
  end if;
  if p_kind not in ('deliv', 'defect', 'lost', 'hand', 'chat') then raise exception '종류가 맞지 않습니다' using errcode = '22023'; end if;
  if p_kind = 'deliv' and coalesce(p_item, '') !~ '^[a-z0-9_]{1,20}$' then raise exception '불출이면 품목을 골라 주세요' using errcode = '22023'; end if;
  if exists (select 1 from public.chat_dict d where d.branch_id = w.branch and d.removed_at is null and lower(d.phrase) = lower(ph)) then
    raise exception '이미 사전에 있는 표현입니다' using errcode = '23505';
  end if;
  insert into public.chat_dict (branch_id, phrase, kind, item, added_by, added_name)
  values (w.branch, ph, p_kind, case when p_kind = 'deliv' then p_item end, w.uid, w.name) returning id into i;
  return jsonb_build_object('id', i, 'phrase', ph, 'kind', p_kind, 'item', case when p_kind = 'deliv' then p_item end);
end $f$;
create or replace function public.chat_dict_remove(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare w record;
begin
  select * into w from private.chat_dict_who() as x(uid uuid, name text, branch text);
  update public.chat_dict set removed_by = w.uid, removed_at = now() where id = p_id and branch_id = w.branch and removed_at is null;
  if not found then raise exception '없거나 이미 뺀 표현입니다' using errcode = 'P0002'; end if;
  return jsonb_build_object('id', p_id, 'removed', true);
end $f$;
create or replace function public.chat_dict_preview(p_phrase text)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare br text := (select private.fb_branch()); ph text := btrim(coalesce(p_phrase, ''));
begin
  if private.ops_actor() is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  if length(ph) < 2 then return jsonb_build_object('n', 0, 'ids', '[]'::jsonb); end if;
  return (select jsonb_build_object('n', count(*), 'ids', coalesce((array_agg(c.id order by c.id desc))[1:20], '{}'))
            from public.chat_msgs c
           where c.branch_id = br and c.kind = 'user' and c.deleted_at is null and c.at > now() - interval '30 days'
             and position(lower(ph) in lower(c.body)) > 0);
end $f$;
revoke execute on function public.chat_dict_add(text, text, text), public.chat_dict_remove(bigint), public.chat_dict_preview(text) from public, anon;
grant execute on function public.chat_dict_add(text, text, text), public.chat_dict_remove(bigint), public.chat_dict_preview(text) to authenticated;
select private.audit_attach('public.chat_dict', '업무 채팅 사전', array['FO']);

-- 4) 하루 끝 정리 부르기(00:05 한국, 어제 0시 ~ 24시) ------------------------------------------------------
create or replace function private.chat_day_tick()
returns int language plpgsql security definer set search_path = '' as $f$
declare b text; d date := (now() at time zone 'Asia/Seoul')::date - 1; n int := 0;
begin
  for b in select distinct c.branch_id from public.chat_msgs c
            where c.kind = 'user' and c.at >= (d::timestamp at time zone 'Asia/Seoul') and c.at < ((d + 1)::timestamp at time zone 'Asia/Seoul') loop
    if exists (select 1 from public.chat_day x where x.branch_id = b and x.day = d and x.shift = 'day' and x.status = 'ok') then continue; end if;
    perform private.chat_out_put('chat-ai', null, jsonb_build_object('act', 'day', 'branch', b, 'day', to_char(d, 'YYYY-MM-DD'), 'shift', 'day',
      'from', (d::timestamp at time zone 'Asia/Seoul'), 'to', ((d + 1)::timestamp at time zone 'Asia/Seoul')));
    n := n + 1;
  end loop;
  return n;
end $f$;
revoke execute on function private.chat_day_tick() from public, anon, authenticated, service_role;
do $$ begin
  perform cron.unschedule('chat_day_tick') where exists (select 1 from cron.job where jobname = 'chat_day_tick');
  perform cron.schedule('chat_day_tick', '5 15 * * *', 'select private.chat_day_tick()');
exception when invalid_schema_name or undefined_table or undefined_function then raise notice 'pg_cron 없음(로컬)'; end $$;
