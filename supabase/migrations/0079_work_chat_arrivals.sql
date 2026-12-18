-- 0079 업무 채팅 6 — 금일 입실(결정 284) 자동 글: 노쇼 · 윙스 대조 · 어제 입실 처리 안 된 방
--   근거: CLAUDE.md 6단계 결정 284(2026-12-18) · 질문 286 · 288 = 가(대표 원문 "285가 286가 287 가 288 가.") · 설계 docs/금일입실-284-설계메모.md
--         업무 채팅 자동 글 = 결정 292 승인 범위(시험 DB 진행 · PR 합치기, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림 — Ops 10기 해석)
--   요청: 284 작업 세션 → Ops 10기 전달(2026-12-18). 0073(노쇼)이 0075보다 먼저 돌아 그 파일에는 자동 글 줄을 넣지 못함 → 여기서.
--
-- 바꾸는 것
-- 1) 자동 글 줄(private.chat_auto_rules) 23 = 객실 기록 "노쇼" → "✕ 노쇼"(화면 기록 이름 svc.noshow). "노쇼 취소"는 기존 22번 '(취소|해제)$' 줄이 받음.
-- 2) private.chat_from_audit: 화면 동작 기록 audit_note('wings_check', {kind, rows, n})도 자동 글로 — 묶지 않고 매번 한 줄
--    "⚠ 윙스 대조 · 확인할 것 n건(다름 · 배정 안 된 오늘 입실) · 윙스 r줄 · 이름" / n = 0이면 "✓ 윙스 대조 · 모두 맞음 · 윙스 r줄 · 이름".
--    값은 숫자 둘만(손님 이름 · 예약번호 · 호수 없음 — 284 화면이 보내는 칸 그대로). 나머지 동작은 0075와 같다.
-- 3) private.chat_arr_miss_tick(): 매일 05:30(한국, chat_cfg arr_miss_at — Ops 정리 값, 대표 결정 아님) 어제 날짜에
--    예약표 "입실" · "퇴실·입실"인데 [입실](roomSvc ci) · [노쇼](ns) · 연장(ext) 기록이 없는 방을 동마다 한 줄:
--    "⚠ 어제(M/D) 입실 처리 안 된 방 n실 · 1203 1207 … — [입실] · [노쇼]는 06:00까지"(질문 286 = 가: 06:00 전까지 어제 날짜 처리 가능).
--    0실이면 쓰지 않음 · 같은 날 · 같은 동은 한 번만. 판정은 화면 roomPhase와 같은 칸(stay · ci · ns · ext)만 읽음(원칙 4, 손님 정보 없음).
-- 4) private.chat_wings_tick(): 윙스 대조 권하는 시각(질문 285 = 가, settings.main.wingsAt — 284 화면과 같은 칸 · 기본 14:00 · 18:00 · 22:30, Ops 정리 값)
--    그 시각부터 15분 안에 "⏰ 윙스 대조할 시간입니다(HH:MM)" 한 줄, 앞 시각 뒤 이미 대조했으면 쓰지 않음. cron chat_wings_due 5분마다.
-- 5) audit_note arrival_missing(「오늘 입실」 목록에 없는 손님, 284)도 자동 글 "⚠ 오늘 입실 목록에 없는 손님 도착 — 예약표 · 윙스 확인 · 직원 이름"(손님 값 없음).
--    자동 글의 "이름"은 모두 누른 직원 이름(biz_audit actor_name) — 손님 이름이 아님.
-- 그대로인 것: 0074~0078 표 · 함수, 0073 노쇼 저장 규칙, 푸시(자동 글은 푸시 없음 — 0075와 같음).
-- 되돌리기: supabase/rollback/0079_work_chat_arrivals.down.sql. 여러 번 돌려도 같다.
-- 시험: tools/qa/sql/0079-work-chat-arrivals-local-test.sql(로컬) · 0079-work-chat-arrivals-test.sql(시험 DB)

-- 1) 노쇼 줄 ---------------------------------------------------------------------------------
insert into private.chat_auto_rules (ord, col, op, label_re, key, head) values
  (23, 'roomSvc', null, '^노쇼$', 'svc_ns', '✕ 노쇼')
on conflict (ord) do nothing;

-- 2) 자동 글: 윙스 대조(화면 동작 기록) 더함 -----------------------------------------------------
create or replace function private.chat_from_audit()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  ru record; no text; m record; vrooms text[]; n int; who text; txt text; vbld text; t0 timestamptz := clock_timestamp();
  wn int; wr int;
begin
  if new.actor_kind <> 'personal' or new.branch_id is null then return null; end if;
  -- 윙스 대조(284, audit_note) — 숫자 둘만, 묶지 않음
  if new.tbl = 'screen' and new.op = 'note' and new.col = 'wings_check' then
    wn := case when coalesce(new.after ->> 'n', '') ~ '^[0-9]{1,5}$' then (new.after ->> 'n')::int end;
    wr := case when coalesce(new.after ->> 'rows', '') ~ '^[0-9]{1,5}$' then (new.after ->> 'rows')::int end;
    if wn is null then return null; end if;
    txt := case when wn = 0 then '✓ 윙스 대조 · 모두 맞음' else '⚠ 윙스 대조 · 확인할 것 ' || wn || '건(다름 · 배정 안 된 오늘 입실)' end
           || case when wr is not null then ' · 윙스 ' || wr || '줄' else '' end
           || case when coalesce(new.actor_name, '') <> '' then ' · ' || new.actor_name else '' end;
    insert into public.chat_msgs (branch_id, at, uid, name, dept, kind, body, rooms, bld, audit_id, auto)
    values (new.branch_id, t0, null, null, new.actor_dept, 'auto', left(txt, 2000), '{}', 'common', new.id,
            jsonb_build_object('key', 'wings', 'n', 1, 'uid', coalesce(new.actor_uid::text, ''), 'last', new.id))
    on conflict (audit_id) where audit_id is not null do nothing;
    return null;
  end if;
  -- 「오늘 입실」 목록에 없는 손님(284, audit_note arrival_missing) — 손님 값 없음, 누른 직원 이름만
  if new.tbl = 'screen' and new.op = 'note' and new.col = 'arrival_missing' then
    txt := '⚠ 오늘 입실 목록에 없는 손님 도착 — 예약표 · 윙스 확인'
           || case when coalesce(new.actor_name, '') <> '' then ' · ' || new.actor_name else '' end;
    insert into public.chat_msgs (branch_id, at, uid, name, dept, kind, body, rooms, bld, audit_id, auto)
    values (new.branch_id, t0, null, null, new.actor_dept, 'auto', left(txt, 2000), '{}', 'common', new.id,
            jsonb_build_object('key', 'arr_unlisted', 'n', 1, 'uid', coalesce(new.actor_uid::text, ''), 'last', new.id))
    on conflict (audit_id) where audit_id is not null do nothing;
    return null;
  end if;
  -- 사람이 누른 것만(서버 연동 · 시스템 제외), 채팅 자신 · 손님 정보 · 예약표 등 표 기록 제외
  if new.tbl <> 'public.ops_docs' or new.col is null then return null; end if;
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

-- 3) 어제 입실 처리 안 된 방(질문 286) ---------------------------------------------------------
insert into private.chat_cfg (k, v) values ('arr_miss_at', '05:30') on conflict (k) do nothing;

-- p_day: 시험용(null = 한국 어제). 돌려줌 = 쓴 줄 수
create or replace function private.chat_arr_miss_tick(p_day date default null)
returns int language plpgsql security definer set search_path = '' as $f$
declare
  d date := coalesce(p_day, (now() at time zone 'Asia/Seoul')::date - 1);
  r record; n int := 0; txt text;
begin
  for r in
    select x.branch_id, split_part(x.rid, '-', 1) as bld, array_agg(x.rid order by x.rid) as rids
      from (select dd.branch_id, rm.key as rid
              from public.ops_docs dd, jsonb_each(case when jsonb_typeof(dd.data -> 'rooms') = 'object' then dd.data -> 'rooms' else '{}'::jsonb end) rm
             where dd.col = 'roomDays' and dd.id = to_char(d, 'YYYY-MM-DD')
               and rm.value ->> 'stay' in ('입실', '퇴실·입실')
               and rm.key ~ '^[a-z0-9_]{1,20}-[0-9A-Za-z]{1,8}$'
               and not exists (select 1 from public.ops_docs s
                                where s.col = 'roomSvc' and s.branch_id = dd.branch_id and s.id = to_char(d, 'YYYY-MM-DD') || '__' || rm.key
                                  and (coalesce(s.data -> 'ci', 'null'::jsonb) <> 'null'::jsonb
                                    or coalesce(s.data -> 'ns', 'null'::jsonb) <> 'null'::jsonb
                                    or coalesce(s.data -> 'ext', 'null'::jsonb) not in ('null'::jsonb, 'false'::jsonb)))) x
     where x.branch_id is not null
     group by x.branch_id, split_part(x.rid, '-', 1)
  loop
    if exists (select 1 from public.chat_msgs c where c.branch_id = r.branch_id and c.kind = 'auto' and c.bld = r.bld
                and c.auto ->> 'key' = 'arr_miss' and c.auto ->> 'day' = to_char(d, 'YYYY-MM-DD')) then continue; end if;
    txt := '⚠ 어제(' || extract(month from d)::int || '/' || extract(day from d)::int || ') 입실 처리 안 된 방 ' || cardinality(r.rids) || '실 · '
           || array_to_string(array(select split_part(x, '-', 2) from unnest(r.rids[1:30]) x), ' ')
           || case when cardinality(r.rids) > 30 then ' 외 ' || (cardinality(r.rids) - 30) || '실' else '' end
           || ' — [입실] · [노쇼]는 06:00까지';
    insert into public.chat_msgs (branch_id, at, uid, name, dept, kind, body, rooms, bld, auto)
    values (r.branch_id, clock_timestamp(), null, null, 'FO', 'auto', left(txt, 2000), r.rids[1:30], r.bld,
            jsonb_build_object('key', 'arr_miss', 'n', cardinality(r.rids), 'uid', '', 'day', to_char(d, 'YYYY-MM-DD')));
    n := n + 1;
  end loop;
  return n;
end $f$;
revoke execute on function private.chat_arr_miss_tick(date) from public, anon, authenticated, service_role;

-- 10분마다 보고, 설정 시각(arr_miss_at, 한국) 지났고 06:00 전이면 한 번 씀(같은 날 · 동은 위에서 한 번만)
create or replace function private.chat_arr_miss_cron()
returns int language plpgsql security definer set search_path = '' as $f$
declare
  t time := (now() at time zone 'Asia/Seoul')::time;
  at0 time := coalesce((select case when v ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then v::time end from private.chat_cfg where k = 'arr_miss_at'), '05:30'::time);
begin
  if t < at0 or t >= '06:00'::time then return 0; end if;
  return private.chat_arr_miss_tick(null);
end $f$;
revoke execute on function private.chat_arr_miss_cron() from public, anon, authenticated, service_role;
do $$ begin
  perform cron.unschedule('chat_arr_miss') where exists (select 1 from cron.job where jobname = 'chat_arr_miss');
  perform cron.schedule('chat_arr_miss', '*/10 * * * *', 'select private.chat_arr_miss_cron()');
exception when invalid_schema_name or undefined_table or undefined_function then raise notice 'pg_cron 없음(로컬)'; end $$;

-- 4) 윙스 대조할 시간(질문 285 = 가) -------------------------------------------------------------
--   시각 = settings 문서(id 'main') data.wingsAt ["HH:MM", …](한국) — 284 화면(js/app.js ARR_WINGS_AT)과 같은 칸 · 같은 기본값 ["14:00","18:00","22:30"](원칙 4, Ops 정리 값).
--   그 시각부터 15분 안에 한 번 "⏰ 윙스 대조할 시간입니다(HH:MM)". 앞 시각(첫 시각이면 그날 00:00) 뒤에 이미 윙스 대조(audit_note wings_check)를 했으면 쓰지 않음.
--   p_now: 시험용(null = 지금). 돌려줌 = 쓴 줄 수
create or replace function private.chat_wings_tick(p_now timestamptz default null)
returns int language plpgsql security definer set search_path = '' as $f$
declare
  t timestamptz := coalesce(p_now, now()); d date := (coalesce(p_now, now()) at time zone 'Asia/Seoul')::date;
  b record; slots text[]; i int; ts timestamptz; w0 timestamptz; n int := 0;
begin
  for b in select br.id, (select x.data from public.ops_docs x where x.col = 'settings' and x.id = 'main' and x.branch_id = br.id) as cfg from public.branches br loop
    slots := array(select v from jsonb_array_elements_text(case when jsonb_typeof(b.cfg -> 'wingsAt') = 'array' and jsonb_array_length(b.cfg -> 'wingsAt') > 0
                                                                then b.cfg -> 'wingsAt' else '["14:00","18:00","22:30"]'::jsonb end) v
                   where v ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' order by v);
    for i in 1 .. coalesce(cardinality(slots), 0) loop
      ts := (d + slots[i]::time) at time zone 'Asia/Seoul';
      if t < ts or t >= ts + interval '15 minutes' then continue; end if;
      w0 := case when i > 1 then (d + slots[i - 1]::time) at time zone 'Asia/Seoul' else d::timestamp at time zone 'Asia/Seoul' end;
      if exists (select 1 from private.biz_audit a where a.branch_id = b.id and a.tbl = 'screen' and a.op = 'note' and a.col = 'wings_check' and a.at >= w0 and a.at <= t) then continue; end if;
      if exists (select 1 from public.chat_msgs c where c.branch_id = b.id and c.kind = 'auto' and c.auto ->> 'key' = 'wings_due'
                  and c.auto ->> 'day' = to_char(d, 'YYYY-MM-DD') and c.auto ->> 'slot' = slots[i]) then continue; end if;
      insert into public.chat_msgs (branch_id, at, uid, name, dept, kind, body, rooms, bld, auto)
      values (b.id, clock_timestamp(), null, null, 'FO', 'auto', '⏰ 윙스 대조할 시간입니다(' || slots[i] || ') — 「오늘 입실」에서 [윙스 파일 올리기]', '{}', 'common',
              jsonb_build_object('key', 'wings_due', 'n', 1, 'uid', '', 'day', to_char(d, 'YYYY-MM-DD'), 'slot', slots[i]));
      n := n + 1;
    end loop;
  end loop;
  return n;
end $f$;
revoke execute on function private.chat_wings_tick(timestamptz) from public, anon, authenticated, service_role;
do $$ begin
  perform cron.unschedule('chat_wings_due') where exists (select 1 from cron.job where jobname = 'chat_wings_due');
  perform cron.schedule('chat_wings_due', '*/5 * * * *', 'select private.chat_wings_tick(null)');
exception when invalid_schema_name or undefined_table or undefined_function then raise notice 'pg_cron 없음(로컬)'; end $$;
