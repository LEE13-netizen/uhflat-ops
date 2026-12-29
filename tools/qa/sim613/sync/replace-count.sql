-- 같은 방 · 같은 입실일 줄의 손님이 바뀌었는데 앞 손님 값이 남은 후보(결정 613 ②): 건수만, 읽기만
with ch as (select a.doc_id, a.at, a.paths from private.biz_audit a where a.tbl = 'public.guest_info' and a.op = 'update' and a.actor_kind = 'system'
              and a.paths @> array['name','res_no'] and jsonb_typeof(a.before -> 'res_no') = 'object' and jsonb_typeof(a.before -> 'name') = 'object'),
last as (select distinct on (doc_id) * from ch order by doc_id, at desc),
g as (select g.*, l.at chg_at, l.paths from last l join public.guest_info g on g.id::text = l.doc_id)
select '1 연동이 성함과 예약번호를 함께 바꾼 줄' k, count(*) n from last
union all select '2 그중 전화가 있는데 그때 전화는 안 바뀐 줄(앞 손님 전화 후보)', count(*) from g where phone1 is not null and not ('phone1' = any(paths))
union all select '3 그중 지금 묵거나 앞으로 올 손님', count(*) from g where phone1 is not null and not ('phone1' = any(paths)) and gone_at is null and co_at is null and noshow_at is null and plan_out > (now() at time zone 'Asia/Seoul')::date
union all select '4 특이사항이 바뀌기 전에 적힌 것인 줄(앞 손님 글 후보)', count(*) from g where note is not null and note_at < chg_at
order by 1;
