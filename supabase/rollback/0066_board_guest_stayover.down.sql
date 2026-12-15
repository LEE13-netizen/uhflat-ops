-- 0066 되돌리기: guest_board를 0054 판(입실 [입실] 기록이 있는 손님만 성함)으로 돌린다. 데이터는 바꾸지 않는다. 여러 번 돌려도 같다.
create or replace function public.guest_board(p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; t date := (now() at time zone 'Asia/Seoul')::date; rows jsonb; n int; u uuid;
begin
  a := private.guest_actor(); b := private.fb_branch();
  if p_date is null or p_date < t - 7 or p_date > t + 1 then
    raise exception '판 성함은 오늘 앞뒤(7일 전 ~ 내일)만 봅니다.' using errcode = '22023';
  end if;
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('room', g.room_id, 'name', g.name,
           'k', case when g.plan_out = p_date then 'out' else 'in' end) order by g.room_id), '[]'::jsonb), count(*)
    into rows, n
    from public.guest_info g
   where g.branch_id = b and g.noshow_at is null and g.gone_at is null and g.name is not null
     and g.ci_date <= p_date
     and (g.plan_out > p_date or (g.plan_out = p_date and g.co_at is null and g.ci_date < p_date))
     and private.guest_ci_done(b, g);
  u := (a ->> 'uid')::uuid;
  if not exists (select 1 from public.guest_view_log l
                  where l.branch_id = b and l.uid = u and l.act = 'board' and l.ref_date = p_date and l.at > now() - interval '30 minutes') then
    insert into public.guest_view_log (branch_id, uid, dept, act, ref_date, n) values (b, u, a ->> 'dept', 'board', p_date, n);
  end if;
  return jsonb_build_object('rows', rows, 'stale', private.guest_stale());
end $f$;
