-- 0079 되돌리기: 자동 글 줄 23(노쇼) · 어제 입실 처리 안 된 방 · 윙스 대조할 시간 알림 지움, chat_from_audit는 0075 판으로
do $$ begin
  perform cron.unschedule('chat_arr_miss') where exists (select 1 from cron.job where jobname = 'chat_arr_miss');
  perform cron.unschedule('chat_wings_due') where exists (select 1 from cron.job where jobname = 'chat_wings_due');
exception when invalid_schema_name or undefined_table or undefined_function then null; end $$;
drop function if exists private.chat_wings_tick(timestamptz);
drop function if exists private.chat_arr_miss_cron();
drop function if exists private.chat_arr_miss_tick(date);
delete from private.chat_cfg where k = 'arr_miss_at';
delete from private.chat_auto_rules where ord = 23;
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
