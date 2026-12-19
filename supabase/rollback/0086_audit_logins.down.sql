-- 0086 되돌리기: audit_list를 0039판(사람 줄 거르기 없음)으로, audit_logins · audit_logout 지움.
--   이미 남은 login_fail · logout 줄(audit_logs)은 지우지 않는다(추가만 되는 기록, 1년 자동 삭제 그대로).
--   서버 함수 login도 0086 전 판으로 다시 배포해야 login_fail · dev가 더 남지 않는다.
drop function if exists public.audit_logins(jsonb);
drop function if exists public.audit_logout(text);
create or replace function public.audit_list(p jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare v jsonb := private.audit_viewer(); lim int := least(greatest(coalesce((p ->> 'limit')::int, 100), 1), 500); rows jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(z) order by z.id desc), '[]'::jsonb) into rows from (
    select b.id, b.at, b.actor_uid, b.actor_name, b.actor_kind, b.actor_dept, b.actor_grade, b.tbl, b.col, b.doc_id, b.op,
           b.paths, b.before, b.after, b.depts, b.room, b.label, b.undo_of, b.undone_by, b.too_big,
           (select u.at from private.biz_audit u where u.id = b.undone_by) as undone_at,
           (select coalesce(u.actor_name, '공용 계정') from private.biz_audit u where u.id = b.undone_by) as undone_name
      from private.biz_audit b
     where b.branch_id = v ->> 'branch'
       and ((v ->> 'all')::boolean or b.depts @> array[v ->> 'dept'])
       and (p ->> 'before_id' is null or b.id < (p ->> 'before_id')::bigint)
       and (p ->> 'from' is null or b.at >= ((p ->> 'from')::date::timestamp at time zone 'Asia/Seoul'))
       and (p ->> 'to' is null or b.at < (((p ->> 'to')::date + 1)::timestamp at time zone 'Asia/Seoul'))
       and (p ->> 'uid' is null or b.actor_uid = (p ->> 'uid')::uuid)
       and (p ->> 'dept' is null or b.depts @> array[p ->> 'dept'])
       and (p ->> 'room' is null or b.room = p ->> 'room')
       and (p ->> 'col' is null or b.col = p ->> 'col')
       and (p ->> 'q' is null or b.label ilike '%' || (p ->> 'q') || '%' or b.room ilike '%' || (p ->> 'q') || '%' or b.doc_id ilike '%' || (p ->> 'q') || '%')
     order by b.id desc limit lim) z;
  return jsonb_build_object('rows', rows, 'all', (v ->> 'all')::boolean);
end $f$;
revoke execute on function public.audit_list(jsonb) from public, anon;
grant execute on function public.audit_list(jsonb) to authenticated;

