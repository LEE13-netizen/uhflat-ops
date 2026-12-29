-- 0116 시험: 옛 함수(0109 그대로, t 자리)와 새 함수를 무작위 손님 · 예약으로 비교. 시험 · 운영 DB에서 돌리지 않는다
\set ON_ERROR_STOP 1
create schema t;
create or replace function t.papa_match(r public.papa_rides) returns table (room text, ci date, why text[], near int) language sql stable security definer set search_path = '' as $f$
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
create or replace function t.papa_state(r public.papa_rides) returns jsonb language plpgsql stable security definer set search_path = '' as $f$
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
  select count(*), min(m.room) into ncand, best from t.papa_match(r) m where m.near = (select min(z.near) from t.papa_match(r) z);
  if ncand = 1 then select m.why into bw from t.papa_match(r) m where m.room = best; end if;
  same := cardinality(rm) > 0 and exists (select 1 from t.papa_match(r) m where m.room = any (rm));
  why := case when r.recheck then 'changed' when cardinality(rm) = 0 then 'noroom' when cardinality(fit) = 0 then 'stay' when ncand = 1 and not same then 'moved' end;
  st := case when why is null then 'our' else 'check' end;
  return jsonb_build_object('st', st, 'why', why, 'rooms', to_jsonb(case when st = 'our' then fit else rm end),
    'may', case when st = 'check' and ncand = 1 then best end, 'mayBy', case when st = 'check' and ncand = 1 then to_jsonb(bw) end);
end $f$;
create function t.ok(b boolean, m text) returns text language plpgsql as $$ begin if b is not true then raise exception '실패: %', m; end if; return '통과: ' || m; end $$;
create function t.pick(a text[]) returns text language sql volatile as $$ select a[1 + floor(random() * cardinality(a))::int] $$;
insert into public.branches (id, name) values ('SEOCHO', '서초') on conflict do nothing;
alter table public.guest_info drop constraint guest_info_phone1_check, drop constraint guest_info_phone2_check, drop constraint guest_info_name_check;   -- 이 로컬 시험에서만: 실제로는 숫자뿐이지만 거친 글자도 견줌
delete from public.ops_docs where col in ('property', 'settings');
insert into public.ops_docs (col, id, branch_id, data) values
  ('property', 'main', 'SEOCHO', jsonb_build_object('rooms', (select jsonb_object_agg(b || '-' || n, '{}'::jsonb) from unnest(array['main', 'annex']) b, generate_series(101, 140) n))),
  ('settings', 'main', 'SEOCHO', '{"excl":{"main-103":{},"annex-105":{}}}');
create function t.nm() returns text language sql volatile as $$ select case when random() < .06 then null when random() < .08 then t.pick(array['', 'KIM', '김', 'Mr', '123', 'mr. 7', '( )', '-']) else
  t.pick(array['', '', 'Mr ', 'MS. ', ' ']) || t.pick(array['KIM', 'Kim', 'kim', 'LEE', 'Ánna', 'ANNA', '가짜일', '가짜이', 'Kimmy', 'O''Neil', 'İpek', '王小']) || t.pick(array[' ', ', ', '-', '  ', '/', '']) || t.pick(array['MINA', 'mina', 'Bo', 'BO', '', 'Lee', 'Kim', '小明', '2', 'ß']) end $$;
create function t.ph() returns text language sql volatile as $$ select case when random() < .25 then null else t.pick(array['010-1234-560', '01012345 60', '+82 10-1234-560', '(+81) 90.1234.560', '8210123456 0', '1234 560', '0101234560', 'x01012345', '9999999999990101234560']) || floor(random() * 6)::int || t.pick(array['', '', ' / 010 9999 0001', '/01099990002', '-1', ' (2)', E'\t3', '.']) end $$;
create table t.st (n bigint default 0, diff bigint default 0, matched bigint default 0, multi bigint default 0, mv bigint default 0, may bigint default 0);
insert into t.st default values;
create procedure t.loop(k int) language plpgsql as $$
declare i int; d date := (now() at time zone 'Asia/Seoul')::date; r public.papa_rides; a jsonb; b jsonb; ma jsonb; mb jsonb; bad text;
begin
  for i in 1..k loop
    delete from public.papa_rides; delete from public.guest_info;
    insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, phone1, phone1_src, phone2, phone2_src, src, gone_at, noshow_at)
      select 'SEOCHO', x.rm, x.ci, x.ci + 1 + floor(random() * 4)::int, t.nm(), x.p1, case when x.p1 is not null then 'resv' end, x.p2, case when x.p2 is not null then 'resv' end, 'sheet', case when random() < .05 then now() end, case when random() < .04 then now() end
        from (select distinct on (rm, ci) *, case when p1 is not null then p2x end p2 from (select t.pick(array['main', 'annex']) || '-' || (101 + floor(random() * 42)::int) rm, d - 3 + floor(random() * 9)::int ci, left(t.ph(), 40) p1, left(t.ph(), 40) p2x, random() from generate_series(1, 120)) y) x;
    insert into public.papa_rides (branch_id, n, bld, rooms, kind, ride_date, ride_time, car, gone_at, mark, mark_at, pick_room, recheck)
      select 'SEOCHO', g, z.b, case floor(random() * 5)::int when 0 then '{}' when 1 then array[z.b || '-' || z.x, z.b || '-' || (z.x + 1)] when 2 then array[z.b || '-103'] else array[z.b || '-' || z.x] end,
             t.pick(array['pickup', 'send']), case when random() < .05 then null else d - 1 + floor(random() * 6)::int end, time '08:00', t.pick(array['papa', 'ext', 'wait', 'papa', 'fail']), case when random() < .05 then now() end,
             z.mk, case when z.mk is not null then now() end, case when z.mk = 'pick' then z.b || '-' || z.x end, random() < .1
        from (select g, t.pick(array['main', 'annex']) b, 101 + floor(random() * 42)::int x, case when random() < .1 then 'pick' when random() < .1 then 'other' end mk from generate_series(1, 60) g) z;
    -- 탑승자 절반은 실제 손님 성함 · 번호 그대로
    insert into public.papa_pax (ride_id, name, phone) select q.id, case when random() < .5 then (select h.name from public.guest_info h where h.id = q.gid) else t.nm() end, case when random() < .4 then (select h.phone1 from public.guest_info h where h.id = q.gid) else t.ph() end
      from (select x.id, (select h.id from public.guest_info h order by md5(h.id::text || x.id) limit 1) gid from public.papa_rides x) q where q.id % 17 <> 0;
    for r in select * from public.papa_rides loop
      a := t.papa_state(r); b := private.papa_state(r);
      select jsonb_agg(to_jsonb(m) order by m.room) into ma from t.papa_match(r) m; select jsonb_agg(to_jsonb(m) order by m.room) into mb from private.papa_match(r) m;
      if a::text is distinct from b::text or ma::text is distinct from mb::text then bad := coalesce(bad, a::text || ' / ' || b::text || ' / ' || coalesce(ma::text, '-') || ' / ' || coalesce(mb::text, '-')); end if;
      update t.st set n = n + 1, diff = diff + (a::text is distinct from b::text or ma::text is distinct from mb::text)::int, matched = matched + (ma is not null)::int, multi = multi + coalesce((jsonb_array_length(ma) > 1)::int, 0), mv = mv + coalesce((a ->> 'why' = 'moved')::int, 0), may = may + (a ->> 'may' is not null)::int;
    end loop;
    if bad is not null then raise warning '%', bad; end if;
    commit;
  end loop;
end $$;
call t.loop(60);
\t
select 'n=' || n || ' diff=' || diff || ' matched=' || matched || ' multi=' || multi || ' moved=' || mv || ' may=' || may from t.st;
select t.ok((select n = 3600 and diff = 0 from t.st), '① 무작위 예약 3,600줄: 상태 · 짝 찾기가 옛 함수와 글자까지 같음');
select t.ok((select matched > 500 and multi > 200 and mv > 30 and may > 100 from t.st), '② 짝이 있는 줄 · 여럿인 줄 · 다른 방에 있는 줄이 고루 섞임');
select t.ok(not exists (select 1 from pg_proc p, unnest(array['anon', 'authenticated', 'service_role']) u where p.pronamespace = 'private'::regnamespace and p.proname in ('papa_match', 'papa_state') and has_function_privilege(u, p.oid, 'execute')), '③ 바깥에서 바로 부를 수 없음(예전 그대로)');
