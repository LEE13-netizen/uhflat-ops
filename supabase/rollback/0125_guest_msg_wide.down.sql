-- 0125 되돌리기: guest_list를 0085 판으로. private.guest_msg_ok는 넓힌 판을 그대로 둔다 —
--   좁은 규칙(0062)으로 되돌리면 이미 저장된 「477」 같은 줄이 표 검사에 걸려, 그 줄의 다른 칸을 고치는 예약표 연동까지 멈춘다.
--   아이디 꼴까지 되돌려야 하면 먼저 좁은 규칙에 맞지 않는 값을 비우고(대표 승인 · 백업 뒤) 아래 주석 두 문장을 이 순서로 돌린다.
create or replace function public.guest_list(p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; rows jsonb; n int;
begin
  a := private.guest_actor(); b := private.fb_branch();
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('room', g.room_id, 'name', g.name,
           'phone1', g.phone1, 'phone1Src', g.phone1_src, 'phone2', g.phone2, 'phone2Src', g.phone2_src, 'msgKind', g.msg_kind) order by g.room_id), '[]'::jsonb),
         count(*)
    into rows, n
    from (select distinct on (x.room_id) x.* from public.guest_info x
           where x.branch_id = b and x.ci_date < p_date and x.plan_out > p_date and x.gone_at is null and x.noshow_at is null   -- 0068
           order by x.room_id, x.ci_date desc) g
    join public.ops_docs d on d.col = 'roomDays' and d.id = to_char(p_date, 'YYYY-MM-DD') and d.branch_id = b
   where d.data -> 'rooms' -> g.room_id ->> 'stay' = '연박';
  perform private.guest_log(a, 'list', null, p_date, n, array['phone', 'msg']);
  return jsonb_build_object('rows', rows, 'stale', private.guest_stale(), 'coFail', private.guest_cofail());
end $f$;
revoke execute on function public.guest_list(date) from public, anon;
grant execute on function public.guest_list(date) to authenticated;

-- update public.guest_info set msg_id = null, msg_kind = null where msg_id is not null and not (msg_id ~ '^[A-Za-z][A-Za-z0-9_.-]{2,29}$' and msg_id !~ '[0-9]{8}');
-- create or replace function private.guest_msg_ok(p_id text, p_kind text) returns boolean language sql immutable set search_path = '' as $f$
--   select p_id ~ '^[A-Za-z][A-Za-z0-9_.-]{2,29}$' and p_id !~ '[0-9]{8}' and coalesce(p_kind, '') in ('라인', '왓츠앱', '위챗', '카톡') $f$;
