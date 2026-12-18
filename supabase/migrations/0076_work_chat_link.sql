-- 0076 업무 채팅 3 — 글 ↔ 기록 연결 · 해석 고치기 · 해석 몫 푸시 · 다시 울림
-- 근거(CLAUDE.md 2026-12-18 대표 결정 293 = 가 · 296 = 가, 대표 방향 정리 원칙 3 · 4, 설계 docs/업무채팅-웹푸시-설계메모.md 4-3 · 5장):
--   · 0074 · 0075와 같은 승인 범위(결정 292 문구, Ops 10기 해석): 시험 DB 진행 · PR 합치기, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림.
--   · 기록(불출 · 시설 업무 · 분실물)은 보낸 사람 화면이 지금 쓰는 저장 함수로 만든다 — 서버 권한 검사(0018 · 0025 · 0032 …)가 그대로 걸리고,
--     서버가 남의 이름으로 기록을 만드는 길을 새로 열지 않는다(Ops에 보낸 0076 설계 요점 1 · 2, 2026-12-18). 이 파일은 그 뒤의 연결 · 알림만.
--
-- 바꾸는 것
-- 1) chat_msgs.ring(다시 울림 단계 0 · 1 · 2)
-- 2) public.chat_link(글, 모음, 기록 id) — 글 쓴 사람 · 부서장 · OWNER만, 한 번만, 같은 지점에 그 기록이 있을 때만.
--    연결되면 해석 몫 푸시 1번(불출 = 그 동 키핑 근무 중 · 시설 업무 = 받는 부서 근무 중 · 분실물 = 프론트 근무 중, 쓴 사람 빼고)
-- 3) public.chat_parse_edit(글, 결과) — 결과 줄 1번 고치기(로그인 개인 계정 누구나, parse_src = 'edit', 감사 기록에 남음). 연결된 기록은 바꾸지 않는다(화면이 기록 쪽에서 고침)
-- 4) 다시 울림(설계 4-3, 13장 A): 1분마다 — 연결된 불출이 출발 · 완료 · 못 함 · 취소 없이, 시설 업무가 접수 · 배정 그대로
--    10분(긴급 3분) 지나면 그 부서 근무 중에게 다시 푸시, 20분(긴급 6분)이면 그 부서 부서장. 시간은 chat_cfg 한 곳(ring1 · ring2 · ring1u · ring2u, 분)
--    ※ 이 시간 값은 Ops 정리 값이다(설계 메모 13장 A — 대표 결정 아님). 시험 운영 뒤 조정한다(Ops 10기 지시 2026-12-18).
-- 5) public.chat_need() — 「확인 필요」 목록(Ops 10기 지시 2026-12-18 ① · 대표 지시 "자유 글 정리" 1): 같은 지점 로그인 직원 누구나 읽음(채팅과 같은 범위)
--    unlinked = 해석은 됐는데(불출 · 하자 · 분실물) 3분 넘게 기록 연결이 없음(쓴 사람 몫, 10분부터 받는 부서장 몫도 — head_after)
--    unknown  = AI가 "모르겠음"(parse_src = ai, kind none)인데 호수가 있는 글
--    noroom   = 낱말은 있는데 호수가 없음(규칙 결과 need = room)
--    bld      = 같은 호수가 본관 · 신관 둘 다 있고 쓴 사람 근무 동 · 소속 동으로도 못 정함(need = bld, 결과 줄 [본관 | 신관] 1번 — Ops 10기 2026-12-18)
--    check    = AI가 확실하지 않음(need = check, 업무 채팅 C와 맞춤)
--    정리되면 빠짐: 연결됨 · 결과를 고침(edit) · 지움 · 하루(chat_cfg need_hours, 기본 12시간 — Ops 정리 값) 지남(하루 끝 정리 "놓친 것"으로 넘어감)
-- 6) public.chat_ref_status(글 번호[]) — 연결 기록 상태(open · doing · done · fail · cancel) — 업무별 모아 보기(대표 원문 2026-12-18 "접수된 작업이든 완료된거든 업무별로 따로 확인")
-- 그대로인 것: 0074 · 0075 함수 · 표, 기존 업무 · 불출 · 분실물 저장 규칙.
-- 되돌리기: supabase/rollback/0076_work_chat_link.down.sql. 시험: tools/qa/sql/0076-work-chat-link-local-test.sql

alter table public.chat_msgs add column if not exists ring smallint not null default 0;
create index if not exists chat_msgs_ref_open on public.chat_msgs (branch_id, at) where ref_id is not null and kind = 'user' and ring < 2;

insert into private.chat_cfg (k, v) values ('ring1', '10'), ('ring2', '20'), ('ring1u', '3'), ('ring2u', '6') on conflict (k) do nothing;
-- 숫자 설정 읽기 private.chat_cfg_n은 0075에 있음(1~6자리)

-- 기록의 담당 부서 · 동 · 아직 아무도 손대지 않았나 · 긴급
create or replace function private.chat_ref_state(p_branch text, p_col text, p_id text)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select case p_col
    when 'deliveries' then jsonb_build_object('dept', 'HK', 'b', coalesce(d.data ->> 'b', ''), 'urgent', coalesce((d.data ->> 'urgent')::boolean, false),
           'open', jsonb_typeof(d.data -> 'go') is distinct from 'object' and jsonb_typeof(d.data -> 'done') is distinct from 'object'
                   and jsonb_typeof(d.data -> 'fail') is distinct from 'object' and jsonb_typeof(d.data -> 'cancel') is distinct from 'object')
    when 'tasks' then jsonb_build_object('dept', d.data ->> 'toDept', 'b', coalesce(d.data ->> 'building', ''), 'urgent', coalesce(d.data ->> 'priority', '') = '긴급',
           'open', coalesce(d.data ->> 'status', '') in ('접수', '배정'))
    when 'lostFound' then jsonb_build_object('dept', 'FO', 'b', coalesce(d.data ->> 'b', ''), 'urgent', false, 'open', jsonb_typeof(d.data -> 'seen') is distinct from 'object')
  end
  from public.ops_docs d where d.col = p_col and d.id = p_id and d.branch_id = p_branch
$f$;
revoke execute on function private.chat_ref_state(text, text, text) from public, anon, authenticated, service_role;

-- 부서 근무 중(동이 정해지면 그 동 · 동 모르는 근무자 포함) 또는 부서장(heads = true)
create or replace function private.chat_dept_uids(p_branch text, p_dept text, p_b text, p_heads boolean)
returns uuid[] language sql stable security definer set search_path = '' as $f$
  select coalesce(array_agg(distinct x), '{}') from (
    select d.uid x from private.chat_on_duty(p_branch) d
     where not p_heads and d.dept = p_dept and (coalesce(p_b, '') = '' or d.b = '' or d.b = p_b)
    union
    select p.user_id from public.profiles p join public.departments dp on dp.id = p.dept_id
     where p_heads and p.branch_id = p_branch and p.active and p.role = 'dept_admin' and dp.code = p_dept
       and (p_dept <> 'HK' or coalesce(p_b, '') = '' or coalesce(p.home_b, '') = '' or p.home_b = p_b)
  ) t where x is not null
$f$;
revoke execute on function private.chat_dept_uids(text, text, text, boolean) from public, anon, authenticated, service_role;

create or replace function private.chat_push_ref(m public.chat_msgs, p_heads boolean, p_tag text)
returns void language plpgsql security definer set search_path = '' as $f$
declare s jsonb; u uuid[]; nm constant jsonb := '{"deliveries":"불출","tasks":"시설 업무","lostFound":"분실물"}';
begin
  s := private.chat_ref_state(m.branch_id, m.ref_col, m.ref_id);
  if s is null then return; end if;
  u := array(select x from unnest(private.chat_dept_uids(m.branch_id, s ->> 'dept', s ->> 'b', p_heads)) x where x is distinct from m.uid);
  if cardinality(u) = 0 then return; end if;
  perform private.chat_out_put('push-send', m.id, jsonb_build_object('act', 'send', 'branch', m.branch_id, 'uids', to_jsonb(u), 'kind', 'chat-' || m.ref_col,
    'ref', m.id::text, 'title', case when p_tag <> '' then p_tag || ' · ' else '' end || (nm ->> m.ref_col)
      || case when cardinality(m.rooms) > 0 then ' · ' || array_to_string(array(select split_part(r, '-', 2) from unnest(m.rooms) r), ' ') else '' end,
    'body', left(m.body, 80), 'url', '?chat=' || m.id, 'tag', 'chat-' || m.id, 'urgent', coalesce((s ->> 'urgent')::boolean, false) or coalesce((m.parse ->> 'urgent')::boolean, false)));
end $f$;
revoke execute on function private.chat_push_ref(public.chat_msgs, boolean, text) from public, anon, authenticated, service_role;

-- 2) 연결 ------------------------------------------------------------------------------------
create or replace function public.chat_link(p_id bigint, p_col text, p_ref text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); me uuid := auth.uid(); br text; m public.chat_msgs;
begin
  if a is null or me is null or a ->> 'kind' <> 'personal' then raise exception '개인 계정만 연결할 수 있습니다' using errcode = '42501'; end if;
  select pr.branch_id into br from public.profiles pr where pr.user_id = me and pr.active;
  select * into m from public.chat_msgs x where x.id = p_id and x.branch_id = br for update;
  if not found or m.kind <> 'user' or m.deleted_at is not null then raise exception '없는 글입니다' using errcode = 'P0002'; end if;
  if p_col not in ('deliveries', 'tasks', 'lostFound') then raise exception '연결할 수 없는 기록입니다' using errcode = '22023'; end if;
  if not (m.uid = me or coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false)) then
    raise exception '글을 쓴 사람이나 부서장만 연결합니다' using errcode = '42501';
  end if;
  if m.ref_id is not null then
    if m.ref_col = p_col and m.ref_id = p_ref then return jsonb_build_object('id', m.id, 'already', true); end if;
    raise exception '이미 다른 기록과 연결된 글입니다' using errcode = '23505';
  end if;
  if not exists (select 1 from public.ops_docs d where d.col = p_col and d.id = p_ref and d.branch_id = br) then
    raise exception '그 기록을 찾을 수 없습니다' using errcode = 'P0002';
  end if;
  update public.chat_msgs set ref_col = p_col, ref_id = p_ref where id = m.id returning * into m;
  perform private.chat_push_ref(m, false, '');
  return jsonb_build_object('id', m.id, 'already', false);
end $f$;
revoke execute on function public.chat_link(bigint, text, text) from public, anon;
grant execute on function public.chat_link(bigint, text, text) to authenticated;

-- 3) 결과 줄 고치기 ----------------------------------------------------------------------------
create or replace function public.chat_parse_edit(p_id bigint, p_parse jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); me uuid := auth.uid(); br text; pz jsonb;
begin
  if a is null or me is null or a ->> 'kind' <> 'personal' then raise exception '개인 계정만 고칠 수 있습니다' using errcode = '42501'; end if;
  select pr.branch_id into br from public.profiles pr where pr.user_id = me and pr.active;
  pz := private.chat_parse_ok(p_parse);
  if pz is null then raise exception '해석 결과 모양이 맞지 않습니다' using errcode = '22023'; end if;
  update public.chat_msgs set parse = pz, parse_src = 'edit' where id = p_id and branch_id = br and kind = 'user' and deleted_at is null;
  if not found then raise exception '없는 글입니다' using errcode = 'P0002'; end if;
  return pz;
end $f$;
revoke execute on function public.chat_parse_edit(bigint, jsonb) from public, anon;
grant execute on function public.chat_parse_edit(bigint, jsonb) to authenticated;

-- 해석 결과 모양 거르기에 need를 더함(0075 판 + need): room = 호수 없음 · bld = 두 동에 같은 호수(동 고르기) · check = AI가 확실하지 않음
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
      'urgent', case when (p ->> 'urgent') = 'true' then true end,
      'need', case when (p ->> 'need') in ('room', 'bld', 'check') then p ->> 'need' end))
  end
$f$;

insert into private.chat_cfg (k, v) values ('need_min', '3'), ('need_head_min', '10'), ('need_hours', '12') on conflict (k) do nothing;

create or replace function public.chat_need()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare br text := (select private.fb_branch()); a jsonb := private.ops_actor();
  m1 int := private.chat_cfg_n('need_min', 3); m2 int := private.chat_cfg_n('need_head_min', 10); h int := private.chat_cfg_n('need_hours', 12);
begin
  if a is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by x ->> 'at') from (
    select jsonb_build_object('id', c.id, 'at', c.at, 'uid', c.uid, 'name', c.name, 'rooms', to_jsonb(c.rooms), 'kind', c.parse ->> 'kind',
             'why', case c.parse ->> 'need' when 'room' then 'noroom' when 'bld' then 'bld' when 'check' then 'check'
                         else case when c.parse ->> 'kind' in ('deliv', 'defect', 'lost') then 'unlinked' else 'unknown' end end,
             'dept', case c.parse ->> 'kind' when 'deliv' then 'HK' when 'defect' then 'FM' when 'lost' then 'FO' end,
             'head_after', c.at + make_interval(mins => m2)) x
      from public.chat_msgs c
     where c.branch_id = br and c.kind = 'user' and c.deleted_at is null and c.ref_id is null
       and c.at > now() - make_interval(hours => h) and coalesce(c.parse_src, '') <> 'edit'
       and (   (c.parse ->> 'kind' in ('deliv', 'defect', 'lost') and c.at < now() - make_interval(mins => m1))
            or  c.parse ->> 'need' in ('room', 'bld', 'check')
            or (c.parse_src = 'ai' and c.parse ->> 'kind' = 'none' and cardinality(c.rooms) > 0))
     limit 300) s), '[]'::jsonb);
end $f$;
revoke execute on function public.chat_need() from public, anon;
grant execute on function public.chat_need() to authenticated;

create or replace function public.chat_ref_status(p_ids bigint[])
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare br text := (select private.fb_branch());
begin
  if private.ops_actor() is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  if cardinality(coalesce(p_ids, '{}')) > 500 then raise exception '한 번에 500개까지' using errcode = '22023'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'col', c.ref_col, 'ref', c.ref_id, 'state',
      case c.ref_col
        when 'deliveries' then case when jsonb_typeof(d.data -> 'cancel') = 'object' then 'cancel' when jsonb_typeof(d.data -> 'fail') = 'object' then 'fail'
                                    when jsonb_typeof(d.data -> 'done') = 'object' then 'done' when jsonb_typeof(d.data -> 'go') = 'object' then 'doing' else 'open' end
        when 'tasks' then case when d.data ->> 'status' in ('완료', '완료 대기') then 'done' when d.data ->> 'status' = '취소' then 'cancel'
                               when d.data ->> 'status' in ('진행 중', '보류') then 'doing' else 'open' end
        when 'lostFound' then case when jsonb_typeof(d.data -> 'seen') = 'object' then 'done' else 'open' end
      end, 'gone', d.id is null))
    from public.chat_msgs c left join public.ops_docs d on d.col = c.ref_col and d.id = c.ref_id and d.branch_id = c.branch_id
   where c.branch_id = br and c.id = any(p_ids) and c.ref_id is not null), '[]'::jsonb);
end $f$;
revoke execute on function public.chat_ref_status(bigint[]) from public, anon;
grant execute on function public.chat_ref_status(bigint[]) to authenticated;

-- 4) 다시 울림 --------------------------------------------------------------------------------
create or replace function private.chat_ring_tick()
returns int language plpgsql security definer set search_path = '' as $f$
declare m public.chat_msgs; s jsonb; age int; urg boolean; t1 int; t2 int; n int := 0;
begin
  for m in select * from public.chat_msgs c
            where c.kind = 'user' and c.ref_id is not null and c.ref_col in ('deliveries', 'tasks') and c.ring < 2 and c.deleted_at is null
              and c.at > now() - interval '1 day'
            order by c.id limit 200 loop
    s := private.chat_ref_state(m.branch_id, m.ref_col, m.ref_id);
    if s is null or not coalesce((s ->> 'open')::boolean, false) then
      update public.chat_msgs set ring = 2 where id = m.id;   -- 누가 손댐(또는 기록 없음) → 더 울리지 않음
      continue;
    end if;
    urg := coalesce((s ->> 'urgent')::boolean, false) or coalesce((m.parse ->> 'urgent')::boolean, false);
    t1 := case when urg then private.chat_cfg_n('ring1u', 3) else private.chat_cfg_n('ring1', 10) end;
    t2 := case when urg then private.chat_cfg_n('ring2u', 6) else private.chat_cfg_n('ring2', 20) end;
    age := floor(extract(epoch from (now() - m.at)) / 60);
    if m.ring = 0 and age >= t1 and age < t2 then
      perform private.chat_push_ref(m, false, '다시 알림'); update public.chat_msgs set ring = 1 where id = m.id; n := n + 1;
    elsif age >= t2 then
      perform private.chat_push_ref(m, true, '응답 없음 ' || age || '분'); update public.chat_msgs set ring = 2 where id = m.id; n := n + 1;
    end if;
  end loop;
  return n;
end $f$;
revoke execute on function private.chat_ring_tick() from public, anon, authenticated, service_role;

-- ring 칸만 바뀐 것은 감사 기록에 남기지 않는다(사람 동작 아님). 사람 글 · 지움 · 연결 · 고침은 그대로 남음
drop trigger if exists zz_biz_audit on public.chat_msgs;
drop trigger if exists zz_biz_audit_upd on public.chat_msgs;
create trigger zz_biz_audit after insert on public.chat_msgs for each row when (new.kind <> 'auto') execute function private.biz_audit_row();
create trigger zz_biz_audit_upd after update on public.chat_msgs for each row
  when (new.kind <> 'auto' and (old.body, old.ref_col, old.ref_id, old.parse, old.parse_src, old.deleted_at, old.tr, old.lang)
                              is distinct from (new.body, new.ref_col, new.ref_id, new.parse, new.parse_src, new.deleted_at, new.tr, new.lang))
  execute function private.biz_audit_row();

do $$ begin
  perform cron.unschedule('chat_ring_tick') where exists (select 1 from cron.job where jobname = 'chat_ring_tick');
  perform cron.schedule('chat_ring_tick', '* * * * *', 'select private.chat_ring_tick()');
exception when invalid_schema_name or undefined_table or undefined_function then raise notice 'pg_cron 없음(로컬)'; end $$;
