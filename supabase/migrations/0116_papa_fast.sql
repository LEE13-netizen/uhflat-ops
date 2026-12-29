-- 0116 PAPA 목록을 가볍게 — 대표 결정 592 = 가(2026-12-29, 원문 "둘다 권장안으로"): 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림
-- 왜: 예약 한 줄을 보일 때마다 같은 짝 찾기(papa_match)를 최대 5번 하고, 그때마다 탑승자 성함 · 번호를 손님 수만큼 다시 풀고 그 동 손님 모두의 성함 · 번호를 낱말로 풀었다
-- 바꾸는 것(함수 둘 — 표 · 권한 · 돌려주는 값 · 조회 기록은 그대로, 따로 저장해 두는 것 없음)
--   1) private.papa_match: 탑승자는 한 번만 풀고, 글자로 봐도 맞을 수 없는 손님은 먼저 거름
--   2) private.papa_state: 짝 찾기를 한 번만
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0116_papa_fast.down.sql. 시험: tools/qa/sql/0116-papa-fast-local.sh(무작위 자료로 옛 함수와 비교)

create or replace function private.papa_match(r public.papa_rides) returns table (room text, ci date, why text[], near int) language sql stable security definer set search_path = '' as $f$
  with p as materialized (select private.papa_tel8(x.phone) t, private.papa_words(x.name) w from public.papa_pax x where x.ride_id = r.id)
  select distinct on (q.room_id) q.room_id, q.ci_date, q.why, q.near from (
    select g.room_id, g.ci_date,
           array_remove(array[case when p.t && (private.papa_tel8(g.phone1) || private.papa_tel8(g.phone2)) then 'phone' end,
                              case when p.w = private.papa_words(g.name) then 'name' end], null) as why,
           case when case r.kind when 'send' then g.plan_out else g.ci_date end = r.ride_date then 0 when r.ride_date between g.ci_date and g.plan_out then 1 else 2 end as near
      from p join public.guest_info g on g.branch_id = r.branch_id and g.gone_at is null and g.noshow_at is null
       and g.ci_date <= r.ride_date + 1 and g.plan_out >= r.ride_date - 1 and split_part(g.room_id, '-', 1) = r.bld
     -- 먼저 거르기(맞을 수 없는 손님만 뺌): 낱말이 같으려면 낱말마다 성함에 글자로 있어야 하고, 뒤 8자리가 같으려면 그 숫자가 번호에 그대로 있어야 한다
     where (strpos(lower(g.name), p.w[1]) > 0 and not exists (select 1 from unnest(p.w) k where strpos(lower(g.name), k) = 0))
        or exists (select 1 from unnest(p.t) k where strpos(translate(g.phone1, ' ().-', ''), k) > 0 or strpos(translate(g.phone2, ' ().-', ''), k) > 0)) q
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
  -- 0116: 짝 찾기는 한 번만(예전에는 같은 것을 최대 5번)
  with m as materialized (select x.room, x.why, x.near from private.papa_match(r) x), k as (select count(*) c, min(m.room) b from m where m.near = (select min(z.near) from m z))
  select k.c, k.b, case when k.c = 1 then (select m.why from m where m.room = k.b) end, cardinality(rm) > 0 and exists (select 1 from m where m.room = any (rm)) into ncand, best, bw, same from k;
  why := case when r.recheck then 'changed' when cardinality(rm) = 0 then 'noroom' when cardinality(fit) = 0 then 'stay' when ncand = 1 and not same then 'moved' end;
  st := case when why is null then 'our' else 'check' end;
  return jsonb_build_object('st', st, 'why', why, 'rooms', to_jsonb(case when st = 'our' then fit else rm end),
    'may', case when st = 'check' and ncand = 1 then best end, 'mayBy', case when st = 'check' and ncand = 1 then to_jsonb(bw) end);
end $f$;
revoke execute on function private.papa_match(public.papa_rides), private.papa_state(public.papa_rides) from public, anon, authenticated, service_role;
