-- 45박 넘는 투숙(결정 613 ②): 건수만, 읽기만. guest_info 기준
with t as (select (now() at time zone 'Asia/Seoul')::date d),
live as (select g.* from public.guest_info g, t where g.gone_at is null and g.co_at is null and g.noshow_at is null and g.ci_date <= t.d and g.plan_out > t.d),
old as (select g.* from public.guest_info g, t where g.gone_at is not null and g.co_at is null and g.noshow_at is null and g.ci_date < t.d - 45 and g.plan_out > t.d)
select '1 입실일이 1일로 바뀐 투숙 중 손님' k, count(*) n from live l where extract(day from l.ci_date) = 1 and exists (select 1 from old o where o.branch_id = l.branch_id and o.room_id = l.room_id and o.ci_date < l.ci_date and (o.res_no = l.res_no or o.name = l.name))
union all select '2 묵는 중인데 손님 줄이 없는 방(성함 사라짐 후보)', count(distinct o.room_id) from old o where not exists (select 1 from live l where l.branch_id = o.branch_id and l.room_id = o.room_id)
union all select '3 앞으로 45박을 넘길 투숙 중 손님', count(*) from live l, t where l.plan_out > l.ci_date + 46 and l.ci_date >= t.d - 45
union all select '4 그중 7일 안에 바뀔 손님', count(*) from live l, t where l.plan_out > l.ci_date + 46 and l.ci_date between t.d - 45 and t.d - 39
union all select '5 입실일이 1일인 투숙 중 손님(위 1 포함 상한 — 정말 1일에 들어온 손님도 섞임, OPS 시작 전부터 묵은 손님은 1에 안 잡힘)', count(*) from live l where extract(day from l.ci_date) = 1
order by 1;
