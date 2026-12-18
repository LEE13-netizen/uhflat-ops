-- 0081 업무 채팅 「중요」 고정(결정 298 = 가) — 부서장 · OWNER가 채팅 글을 고정하면 메인 알림 띠(업무 채팅 A, js/app.js chatPins)에 최대 3개로 함께 보인다
-- 근거: CLAUDE.md 2026-12-18 대표 결정 297~300 = 가 중 298 "「중요」 고정 줄 — 메인 알림 띠와 하나로, 최대 3개. 서버 저장이 필요하면 DB 규칙에 넣음(Ops 정리)".
--   승인: 결정 292 문구 — 채팅 DB 규칙 = 시험 DB 진행 · PR 합치기 승인, 운영 적용은 화면이 나갈 때 합친 뒤 백업 · 적용 직전 대표 알림(Ops 10기 해석).
-- 만드는 것
-- 1) public.chat_pins   고정 한 줄(글 번호마다 하나). 읽기 = 같은 지점 로그인 직원 전원(공용 PIN 포함 — 띠에 보임). 넣기 · 내리기는 함수만
-- 2) public.chat_pin(글 번호, 켬/끔) — 개인 계정 부서장 · OWNER만. 같은 지점 · 지우지 않은 사람 글 · 자동 글만. 켠 채 다시 켜면 그대로(한 줄)
-- 3) 감사 기록(0039) · 실시간 출판 · 글이 지워지면(1년 삭제 chat_purge) 고정도 함께 지워짐(외래 키 cascade)
-- 하지 않는 것: "끝나면 자동 내림"은 화면(web/chat.js OPS.ChatPins.list)이 연결 기록 상태(chat_ref_status)로 거른다 — 서버 줄은 그대로(누가 내렸는지 남기기 위해)
-- 손님 정보: 고정 줄에는 글 번호 · 고정한 사람 · 시각만. 글 본문은 chat_msgs 그대로(0074 규칙)
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0081_work_chat_pins.down.sql
-- 시험: tools/qa/sql/0081-work-chat-pins-local-test.sql(로컬)

create table if not exists public.chat_pins (
  msg_id bigint primary key references public.chat_msgs(id) on delete cascade,
  branch_id text not null references public.branches(id),
  by_uid uuid not null,
  by_name text,
  at timestamptz not null default now(),
  off_at timestamptz,                 -- 내린 시각(null = 고정 중)
  off_by uuid
);
create index if not exists chat_pins_on on public.chat_pins (branch_id, at desc) where off_at is null;
comment on table public.chat_pins is '업무 채팅 「중요」 고정(0081, 결정 298). 넣기 · 내리기는 chat_pin만. 글이 지워지면 함께';
revoke all on table public.chat_pins from public, anon, authenticated;
grant select on table public.chat_pins to authenticated;
grant select on table public.chat_pins to service_role;
alter table public.chat_pins enable row level security;
drop policy if exists "chat pins same branch" on public.chat_pins;
create policy "chat pins same branch" on public.chat_pins for select to authenticated
  using (branch_id = (select private.fb_branch()));

-- 고정 · 내리기. 돌려줌 {id, on, at}
create or replace function public.chat_pin(p_id bigint, p_on boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); me uuid := auth.uid(); br text; m record; n int;
begin
  if a is null or me is null or a ->> 'kind' <> 'personal' then
    raise exception '개인 계정만 고정할 수 있습니다' using errcode = '42501';
  end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false)) then
    raise exception '「중요」 고정은 부서장 · SYSTEM OWNER만 합니다' using errcode = '42501';
  end if;
  select pr.branch_id into br from public.profiles pr where pr.user_id = me and pr.active;
  select x.id, x.kind, x.deleted_at into m from public.chat_msgs x where x.id = p_id and x.branch_id = br;
  if not found then raise exception '없는 글입니다' using errcode = 'P0002'; end if;
  if coalesce(p_on, true) then
    if m.deleted_at is not null then raise exception '지운 글은 고정할 수 없습니다' using errcode = '23514'; end if;
    select count(*) into n from public.chat_pins p where p.branch_id = br and p.off_at is null and p.msg_id <> p_id;
    if n >= 20 then raise exception '고정은 20개까지입니다. 끝난 것을 먼저 내려 주세요' using errcode = '23514'; end if;
    insert into public.chat_pins (msg_id, branch_id, by_uid, by_name, at)
    values (p_id, br, me, a ->> 'name', now())
    on conflict (msg_id) do update set by_uid = excluded.by_uid, by_name = excluded.by_name, at = excluded.at, off_at = null, off_by = null
      where public.chat_pins.off_at is not null;
    return jsonb_build_object('id', p_id, 'on', true, 'at', (select p.at from public.chat_pins p where p.msg_id = p_id));
  end if;
  update public.chat_pins set off_at = now(), off_by = me where msg_id = p_id and branch_id = br and off_at is null;
  return jsonb_build_object('id', p_id, 'on', false, 'at', null);
end $f$;
revoke execute on function public.chat_pin(bigint, boolean) from public, anon;
grant execute on function public.chat_pin(bigint, boolean) to authenticated;

-- 감사 기록(0039): 누가 · 언제 고정 · 내림
select private.audit_attach('public.chat_pins', '업무 채팅 고정', array['FO', 'HK', 'FM', 'MG'], null, '{}');
drop trigger if exists zz_biz_audit on public.chat_pins;
create trigger zz_biz_audit after insert or update on public.chat_pins for each row execute function private.biz_audit_row();

-- 실시간(띠가 바로 바뀌게)
do $$ begin
  alter publication supabase_realtime add table public.chat_pins;
exception when duplicate_object then null; when undefined_object then raise notice '실시간 출판 없음(로컬)'; end $$;
