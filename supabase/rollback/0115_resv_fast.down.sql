-- 0115 되돌리기 — guest_put_sync는 0107 정의로, audit_strip은 0039 정의로. 자료 변경 없음
create or replace function public.guest_put_sync(p_rows jsonb, p_branch text, p_seen jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare e jsonb; ok int := 0; skip int := 0; changed int := 0; held int := 0; r jsonb; a jsonb := jsonb_build_object('uid', null, 'dept', 'SYS');
  w jsonb := '{"gone":0,"moved":0,"goneHold":null,"goneCur":0,"goneCurHold":null,"forced":false,"notes":0}';
begin
  if auth.uid() is not null then raise exception '서버 연동 전용입니다' using errcode = '42501'; end if;
  if not exists (select 1 from public.branches b where b.id = p_branch) then raise exception '지점을 알 수 없습니다' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception '한 번에 2000건까지 넣을 수 있습니다.' using errcode = '22023';
  end if;
  perform set_config('ops.sync_branch', p_branch, true);
  perform set_config('ops.system_actor', 'gsheet', true);
  perform private.guest_first_lock(p_branch);   -- 0107
  for e in select x from jsonb_array_elements(p_rows) x loop
    begin
      e := private.guest_first_sync(p_branch, e);   -- 0107
      if e is null then held := held + 1; continue; end if;
      r := private.guest_upsert(a, e - 'src' - 'from' || jsonb_build_object('src', 'sheet', 'from', 'resv',
             'phones', (select coalesce(jsonb_agg(jsonb_build_object('n', v, 's', 'resv')), '[]'::jsonb)
                          from jsonb_array_elements_text(coalesce(e -> 'phones', '[]'::jsonb)) v)), null);
      ok := ok + 1;
      if jsonb_array_length(r -> 'fields') > 0 then changed := changed + 1; end if;
    exception when sqlstate '22023' or sqlstate '23514' or sqlstate '22007' or sqlstate '22008' then skip := skip + 1;
    end;
  end loop;

  if p_seen is not null then
    -- 0107: 예약표에서 다시 지워지면 표시도 풀림(제3의 방 · 이 방에 적힌 것)
    update public.ops_docs x set data = x.data #- '{pre,other}'
     where x.col = 'manualStays' and x.branch_id = p_branch and x.data -> 'pre' ? 'other'
       and not (p_seen -> 'keys' @> jsonb_build_array(jsonb_build_array(x.data -> 'pre' -> 'other', x.data -> 'start')));
    update public.ops_docs x set data = x.data #- '{pre,seen}' #- '{pre,conf}'
     where x.col = 'manualStays' and x.branch_id = p_branch and x.data -> 'pre' ?| array['seen', 'conf']
       and not (p_seen -> 'keys' @> jsonb_build_array(jsonb_build_array(x.data -> 'roomId', x.data -> 'start')));
    w := private.guest_sweep(p_branch, p_seen);
  end if;

  if changed > 0 or (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int > 0 then
    insert into public.guest_view_log (branch_id, uid, dept, act, n, fields)
    values (p_branch, null, 'SYS', 'import', changed + (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int, array['resv']);
  end if;
  return jsonb_build_object('ok', ok, 'changed', changed, 'skipped', skip, 'held', held) || w;
end $f$;
revoke execute on function public.guest_put_sync(jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.guest_put_sync(jsonb, text, jsonb) to service_role;

create or replace function private.audit_strip(v jsonb, masks text[])
returns jsonb language sql immutable set search_path = '' as $f$
  select jsonb_build_object('data', private.audit_strip_v(v, masks, '{}'), 'stripped', private.audit_strip_p(v, masks, '{}'))
$f$;

drop function if exists private.guest_sync_same(text, jsonb);
