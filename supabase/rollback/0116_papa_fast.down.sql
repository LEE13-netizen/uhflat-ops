-- 0116 되돌리기: 두 함수를 0109 그대로
create or replace function private.papa_match(r public.papa_rides) returns table (room text, ci date, why text[], near int) language sql stable security definer set search_path = '' as $f$
  select distinct on (q.room_id) q.room_id, q.ci_date, q.why, q.near from (
    select g.room_id, g.ci_date,
           array_remove(array[case when private.papa_tel8(p.phone) && (private.papa_tel8(g.phone1) || private.papa_tel8(g.phone2)) then 'phone' end,
                              case when private.papa_words(p.name) = private.papa_words(g.name) then 'name' end], null) as why,
           case when case r.kind when 'send' then g.plan_out else g.ci_date end = r.ride_date then 0 when r.ride_date between g.ci_date and g.plan_out then 1 else 2 end as near
      from public.papa_pax p join public.guest_info g on g.branch_id = r.branch_id and g.gone_at is null and g.noshow_at is null
       and g.ci_date <= r.ride_date + 1 and g.plan_out >= r.ride_date - 1 and split_part(g.room_id, '-', 1) = r.bld
     where p.ride_id = r.id) q
   where cardinality(q.why) > 0 and private.papa_ours(r.branch_id, q.room_id) order by q.room_id, q.near, q.ci_date
$f$;
create or replace function private.papa_state(r public.papa_rides) returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare rm text[]; fit text[]; c record; ncand int := 0; best text; bw text[]; t date := (now() at time zone 'Asia/Seoul')::date; st text; why text; same boolean;
begin
  if r.gone_at is not null then return jsonb_build_object('st', 'gone', 'rooms', to_jsonb(coalesce(array[r.pick_room], r.rooms))); end if;
  rm := array(select x from unnest(r.rooms) x where private.papa_ours(r.branch_id, x));
  if r.car = 'fail' then return jsonb_build_object('st', 'fail', 'rooms', to_jsonb(case when r.mark = 'pick' and not r.recheck then array[r.pick_room] when cardinality(rm) > 0 then rm else r.rooms end)); end if;
  if not r.recheck and r.mark = 'other' then return jsonb_build_object('st', 'other', 'why', 'hand', 'rooms', to_jsonb(r.rooms)); end if;
  if not r.recheck and r.mark = 'pick' then return jsonb_build_object('st', 'our', 'by', 'hand', 'rooms', to_jsonb(array[r.pick_room])); end if;
  if cardinality(r.rooms) > 0 and cardinality(rm) = 0 then return jsonb_build_object('st', 'other', 'why', 'notlist', 'rooms', to_jsonb(r.rooms)); end if;
  if r.ride_date is null then return jsonb_build_object('st', 'check', 'why', 'date', 'rooms', to_jsonb(rm)); end if;
  if r.ride_date < t then   -- 지난 예약: 할 일이 아니므로 투숙 날짜를 따지지 않음(연동 전 예약은 손님 줄이 없음)
    return jsonb_build_object('st', case when cardinality(rm) > 0 then 'our' else 'check' end, 'why', case when cardinality(rm) = 0 then 'noroom' end, 'rooms', to_jsonb(rm));
  end if;
  fit := array(select x from unnest(rm) x where (private.papa_guest(r.branch_id, x, r.ride_date, r.kind)).id is not null);
  select count(*), min(m.room) into ncand, best from private.papa_match(r) m where m.near = (select min(z.near) from private.papa_match(r) z);
  if ncand = 1 then select m.why into bw from private.papa_match(r) m where m.room = best; end if;
  same := cardinality(rm) > 0 and exists (select 1 from private.papa_match(r) m where m.room = any (rm));
  why := case when r.recheck then 'changed' when cardinality(rm) = 0 then 'noroom' when cardinality(fit) = 0 then 'stay' when ncand = 1 and not same then 'moved' end;
  st := case when why is null then 'our' else 'check' end;
  return jsonb_build_object('st', st, 'why', why, 'rooms', to_jsonb(case when st = 'our' then fit else rm end),
    'may', case when st = 'check' and ncand = 1 then best end, 'mayBy', case when st = 'check' and ncand = 1 then to_jsonb(bw) end);
end $f$;
revoke execute on function private.papa_match(public.papa_rides), private.papa_state(public.papa_rides) from public, anon, authenticated, service_role;
