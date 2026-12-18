-- 0035 웹 푸시 — 휴대폰이 잠겨 있어도 받는 알림의 기반(구독 저장 · 보낸 기록 · 연 기록)
-- 근거(CLAUDE.md):
--   · 2026-12-06 대표 결정 "웹 푸시 포함"(3단계, 설계 docs/현장직원-단순화면-설계.md 7-5)
--   · 2026-12-18 대표 결정 289 · 291(업무 채팅 · 웹 푸시) · 292 = 나("어느 답이든 웹 푸시(0035) · 채팅 DB 규칙은 시험 DB 진행 · PR 합치기 승인으로 기록,
--     운영 적용은 백업 · 적용 직전 알림") — 설계 docs/업무채팅-웹푸시-설계메모.md 8장
--
-- 만드는 것
--   1) public.push_subs: 기기 하나의 푸시 구독(브라우저가 준 endpoint · 공개 키 p256dh · auth). 표는 잠그고 함수로만 쓴다.
--      개인 계정만(공용 PIN 계정은 누가 받는지 모름 — 결정 25 · 86과 같은 이유). 한 사람 최대 10기기(오래된 것부터 끔).
--   2) public.push_log: 보낸 알림 한 줄(누구 · 어느 기기 · 종류 · 연결 글 · 결과 · 연 시각). 글 내용은 남기지 않는다(제목만, 80자).
--      90일 뒤 자동 삭제(설계 8장). 본인 줄만 읽음.
--   3) 함수(로그인한 직원): push_subscribe · push_unsubscribe · push_my_subs · push_opened
--      함수(서버 함수 push-send = service_role만): push_targets(받을 사람 → 켜진 구독) · push_log_start / push_log_done(보낸 결과 기록, gone이면 구독 끔 · 실패 5번이면 끔)
--   4) 매일 04:50(한국) 자동 삭제: push_log 90일 · 꺼진 구독 30일
-- 아직 넣지 않는 것: 채팅 글이 생길 때 푸시를 부르는 트리거(pg_net) · 근무 중 판정 — 채팅 DB 규칙(0074 예상)에서. 이 규칙만으로는 [알림 시험]만 울린다.
-- 비밀: VAPID 개인 키는 Supabase Vault 'push_vapid'(서버 함수가 처음 불릴 때 만듦) 또는 서버 함수 비밀 VAPID_PRIVATE_JWK. 저장소 · 채팅에는 없다.
-- 되돌리기: supabase/rollback/0035_web_push.down.sql. 여러 번 돌려도 같다.

-- 1) 표 ----------------------------------------------------------------------------
create table if not exists public.push_subs (
  id bigint generated always as identity primary key,
  branch_id text not null,
  uid uuid not null,
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 40 and 200),
  auth text not null check (length(auth) between 10 and 100),
  device text not null default '' check (length(device) <= 60),
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),     -- 마지막으로 화면이 "아직 켜져 있음"을 알린 때
  last_ok_at timestamptz,
  fail_n int not null default 0,
  off_at timestamptz,                             -- 꺼짐(본인이 끔 · 만료 404/410 · 기기 수 초과)
  off_why text check (off_why in ('user','gone','limit','fail'))
);
create index if not exists push_subs_uid on public.push_subs (uid) where off_at is null;
alter table public.push_subs enable row level security;
revoke all on table public.push_subs from public, anon, authenticated;
comment on table public.push_subs is '웹 푸시 구독(0035). 함수로만 쓴다. 개인 계정만';

create table if not exists public.push_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  branch_id text not null,
  uid uuid not null,
  sub_id bigint,
  kind text not null check (kind ~ '^[a-z][a-z0-9_]{0,19}$'),   -- test · chat · task · deliv · retry …
  ref text check (length(ref) <= 60),                           -- 연결 글 · 기록 id(값 없음)
  title text not null default '' check (length(title) <= 80),
  status text not null check (status in ('sent','gone','fail')),
  http int,
  opened_at timestamptz
);
create index if not exists push_log_uid on public.push_log (uid, at desc);
create index if not exists push_log_at on public.push_log (at);
alter table public.push_log enable row level security;
revoke all on table public.push_log from public, anon, authenticated;
comment on table public.push_log is '웹 푸시 보낸 기록(0035). 글 내용 없음. 90일 삭제';

-- 2) 로그인한 직원이 부르는 함수 ------------------------------------------------------
-- 이 기기 구독 저장(같은 endpoint면 다시 켬 · 주인 바꿈). 개인 계정만
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_device text default '')
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; u uuid; sid bigint; n int;
begin
  a := private.ops_actor();
  if a is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  if a ->> 'kind' <> 'personal' then
    raise exception '공용 계정으로는 알림을 받을 수 없습니다. 개인 계정으로 들어와 주십시오.' using errcode = '42501';
  end if;
  u := (a ->> 'uid')::uuid; b := private.fb_branch();
  if b is null then raise exception '지점을 알 수 없습니다.' using errcode = '42501'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then
    raise exception '알림 주소가 맞지 않습니다.' using errcode = '22023';
  end if;
  insert into public.push_subs as s (branch_id, uid, endpoint, p256dh, auth, device)
  values (b, u, p_endpoint, p_p256dh, p_auth, left(coalesce(p_device, ''), 60))
  on conflict (endpoint) do update
    set branch_id = excluded.branch_id, uid = excluded.uid, p256dh = excluded.p256dh, auth = excluded.auth,
        device = excluded.device, seen_at = now(), fail_n = 0, off_at = null, off_why = null
  returning s.id into sid;
  -- 한 사람 최대 10기기: 넘으면 가장 오래 안 보인 것부터 끔
  select count(*) into n from public.push_subs where uid = u and off_at is null;
  if n > 10 then
    update public.push_subs set off_at = now(), off_why = 'limit'
     where id in (select id from public.push_subs where uid = u and off_at is null and id <> sid
                   order by seen_at asc limit n - 10);
  end if;
  return jsonb_build_object('id', sid, 'on', (select count(*) from public.push_subs where uid = u and off_at is null));
end $f$;

-- 이 기기 구독 끄기(본인 것만)
create or replace function public.push_unsubscribe(p_endpoint text)
returns void language plpgsql security definer set search_path = '' as $f$
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  update public.push_subs set off_at = now(), off_why = 'user'
   where endpoint = p_endpoint and uid = auth.uid() and off_at is null;
end $f$;

-- 내 기기 목록(endpoint · 키는 돌려주지 않음) + 최근 7일 받은 · 연 수
create or replace function public.push_my_subs()
returns jsonb language sql stable security definer set search_path = '' as $f$
  select jsonb_build_object(
    'subs', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'device', s.device, 'created', s.created_at,
                        'lastOk', s.last_ok_at, 'on', s.off_at is null, 'why', s.off_why) order by s.created_at desc)
                       from public.push_subs s where s.uid = auth.uid() and (s.off_at is null or s.off_at > now() - interval '30 days')), '[]'::jsonb),
    'sent7', (select count(*) from public.push_log l where l.uid = auth.uid() and l.at > now() - interval '7 days' and l.status = 'sent'),
    'opened7', (select count(*) from public.push_log l where l.uid = auth.uid() and l.at > now() - interval '7 days' and l.opened_at is not null))
  where auth.uid() is not null
$f$;

-- 알림을 눌러 열었음(본인 줄만, 처음 한 번)
create or replace function public.push_opened(p_id bigint)
returns void language sql security definer set search_path = '' as $f$
  update public.push_log set opened_at = now() where id = p_id and uid = auth.uid() and opened_at is null
$f$;

revoke execute on function public.push_subscribe(text, text, text, text), public.push_unsubscribe(text),
  public.push_my_subs(), public.push_opened(bigint) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text), public.push_unsubscribe(text),
  public.push_my_subs(), public.push_opened(bigint) to authenticated;

-- 3) 서버 함수(push-send, service_role)만 부르는 함수 ------------------------------------
-- 받을 사람(uid 목록) → 켜진 구독. 같은 지점만. 보낼 키(endpoint · p256dh · auth)는 서버 함수 안에서만 쓴다
create or replace function public.push_targets(p_branch text, p_uids uuid[])
returns table (id bigint, uid uuid, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = '' as $f$
  select s.id, s.uid, s.endpoint, s.p256dh, s.auth from public.push_subs s
   where s.branch_id = p_branch and s.off_at is null and s.uid = any(p_uids)
$f$;

-- 보낸 기록 id를 미리 잡는다(알림 안에 넣어 "연 기록"을 남기려고). 결과는 push_log_done으로 채운다
create or replace function public.push_log_start(p_branch text, p_uid uuid, p_sub bigint, p_kind text, p_ref text, p_title text)
returns bigint language sql security definer set search_path = '' as $f$
  insert into public.push_log (branch_id, uid, sub_id, kind, ref, title, status)
  values (p_branch, p_uid, p_sub, coalesce(nullif(p_kind, ''), 'test'), left(p_ref, 60), left(coalesce(p_title, ''), 80), 'fail')
  returning id
$f$;
create or replace function public.push_log_done(p_id bigint, p_status text, p_http int)
returns void language plpgsql security definer set search_path = '' as $f$
declare sid bigint;
begin
  if p_status not in ('sent','gone','fail') then raise exception '알 수 없는 상태입니다' using errcode = '22023'; end if;
  update public.push_log set status = p_status, http = p_http where id = p_id returning sub_id into sid;
  if p_status = 'sent' then
    update public.push_subs set last_ok_at = now(), fail_n = 0 where id = sid;
  elsif p_status = 'gone' then
    update public.push_subs set off_at = now(), off_why = 'gone' where id = sid and off_at is null;
  else
    update public.push_subs set fail_n = fail_n + 1,
           off_at = case when fail_n + 1 >= 5 then now() else off_at end,
           off_why = case when fail_n + 1 >= 5 then 'fail' else off_why end
     where id = sid and off_at is null;
  end if;
end $f$;

revoke execute on function public.push_targets(text, uuid[]),
  public.push_log_start(text, uuid, bigint, text, text, text), public.push_log_done(bigint, text, int) from public, anon, authenticated;
grant execute on function public.push_targets(text, uuid[]),
  public.push_log_start(text, uuid, bigint, text, text, text), public.push_log_done(bigint, text, int) to service_role;

-- 3-1) VAPID 키(보내는 쪽 신분 증명) — Supabase Vault(비밀 금고)에 'push_vapid'로 둔다. 저장소 · 채팅에 키가 나오지 않게
--   서버 함수 push-send가 처음 불릴 때 키를 만들어 넣는다(push_vapid_init — 이미 있으면 그대로). 서버 함수 비밀 VAPID_PRIVATE_JWK를 넣으면 그것이 먼저.
--   화면은 공개 키만 받는다(push_vapid_public). 키를 바꾸면 모든 기기 구독이 무효 → 다시 [알림 받기]가 필요하다(바꾸지 않는다).
create or replace function public.push_vapid_get()
returns text language plpgsql stable security definer set search_path = '' as $f$
declare s text;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_vapid';
  return s;
end $f$;
create or replace function public.push_vapid_init(p_secret text)
returns text language plpgsql security definer set search_path = '' as $f$
declare s text;
begin
  perform pg_advisory_xact_lock(hashtext('push_vapid'));
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_vapid';
  if s is not null then return s; end if;
  if p_secret is null or (p_secret::jsonb ->> 'pub') is null or (p_secret::jsonb -> 'jwk' ->> 'd') is null then
    raise exception '키 모양이 맞지 않습니다' using errcode = '22023';
  end if;
  perform vault.create_secret(p_secret, 'push_vapid', '웹 푸시 VAPID 키(0035) — 바꾸면 모든 기기 다시 [알림 받기]');
  return p_secret;
end $f$;
create or replace function public.push_vapid_public()
returns text language plpgsql stable security definer set search_path = '' as $f$
declare s text;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  select decrypted_secret into s from vault.decrypted_secrets where name = 'push_vapid';
  return case when s is null then null else s::jsonb ->> 'pub' end;
end $f$;
revoke execute on function public.push_vapid_get(), public.push_vapid_init(text), public.push_vapid_public() from public, anon, authenticated;
grant execute on function public.push_vapid_get(), public.push_vapid_init(text) to service_role;
grant execute on function public.push_vapid_public() to authenticated;

-- 4) 자동 삭제 ------------------------------------------------------------------------
create or replace function private.push_purge()
returns void language sql security definer set search_path = '' as $f$
  delete from public.push_log where at < now() - interval '90 days';
  delete from public.push_subs where off_at is not null and off_at < now() - interval '30 days';
$f$;
revoke execute on function private.push_purge() from public, anon, authenticated;

create extension if not exists pg_cron;
do $d$ begin
  perform cron.unschedule('push_purge') where exists (select 1 from cron.job where jobname = 'push_purge');
  perform cron.schedule('push_purge', '50 19 * * *', 'select private.push_purge()');   -- 매일 04:50 KST(04:10 · 04:20 · 04:30 · 04:40과 겹치지 않게)
end $d$;
