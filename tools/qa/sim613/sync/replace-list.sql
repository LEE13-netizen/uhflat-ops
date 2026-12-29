-- 이미 섞였을 수 있는 줄의 호수(결정 613 ②): 읽기만. 성함 · 번호 · 글은 나오지 않는다. 먼저 replace-count.sql로 건수를 보고, 있으면 이것을 돌린다
with ch as (select distinct on (a.doc_id) a.doc_id, a.at, a.paths from private.biz_audit a where a.tbl = 'public.guest_info' and a.op = 'update' and a.actor_kind = 'system'
              and a.paths @> array['name','res_no'] and jsonb_typeof(a.before -> 'res_no') = 'object' and jsonb_typeof(a.before -> 'name') = 'object' order by a.doc_id, a.at desc)
select g.room_id 호수, g.ci_date 입실일, g.plan_out 퇴실일, to_char(c.at at time zone 'Asia/Seoul', 'MM-DD HH24:MI') 손님이_바뀐_때,
       case when g.phone1 is not null and not ('phone1' = any(c.paths)) then '전화 확인' else '' end 전화, case when g.note is not null and g.note_at < c.at then '특이사항 확인' else '' end 특이사항
  from ch c join public.guest_info g on g.id::text = c.doc_id, (select (now() at time zone 'Asia/Seoul')::date d) t
 where g.gone_at is null and g.co_at is null and g.noshow_at is null and g.plan_out > t.d
   and ((g.phone1 is not null and not ('phone1' = any(c.paths))) or (g.note is not null and g.note_at < c.at))
 order by 2, 1;
