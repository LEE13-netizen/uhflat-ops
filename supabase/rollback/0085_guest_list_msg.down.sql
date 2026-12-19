-- 0085 되돌리기: guest_list를 0068 판으로(msgKind 없음, 조회 기록 칸 이름 null)
create or replace function public.guest_list(p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; rows jsonb; n int;
begin
  a := private.guest_actor(); b := private.fb_branch();
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('room', g.room_id, 'name', g.name,
           'phone1', g.phone1, 'phone1Src', g.phone1_src, 'phone2', g.phone2, 'phone2Src', g.phone2_src) order by g.room_id), '[]'::jsonb),
         count(*)
    into rows, n
    from (select distinct on (x.room_id) x.* from public.guest_info x
           where x.branch_id = b and x.ci_date < p_date and x.plan_out > p_date and x.gone_at is null and x.noshow_at is null   -- 0068
           order by x.room_id, x.ci_date desc) g
    join public.ops_docs d on d.col = 'roomDays' and d.id = to_char(p_date, 'YYYY-MM-DD') and d.branch_id = b
   where d.data -> 'rooms' -> g.room_id ->> 'stay' = '연박';
  perform private.guest_log(a, 'list', null, p_date, n, null);
  return jsonb_build_object('rows', rows, 'stale', private.guest_stale(), 'coFail', private.guest_cofail());
end $f$;
revoke execute on function public.guest_list(date) from public, anon;
grant execute on function public.guest_list(date) to authenticated;
