-- 시험 운영 전 기록 비우기(대표 결정 568) ① 실행 직전 건수 — 읽기만. 나온 expect를 1-reset.sql의 expect에 그대로 넣는다
-- 비울 것 = 2026-12-28 00:00(KST) 전에 만들어지고 그 뒤에 아무도 손대지 않은 것. 고르는 식은 1-reset.sql과 글자까지 같다
with recursive cut as (select timestamptz '2026-12-28 00:00+09' c, extract(epoch from timestamptz '2026-12-28 00:00+09') * 1000 ms),
doc as (select o.col, o.id, o.data, o.updated_at,
               case o.col when 'tasks' then (o.data ->> 'createdAt')::numeric when 'roomSvc' then null else (o.data ->> 'at')::numeric end at
          from public.ops_docs o where o.col in ('roomSvc', 'tasks', 'taskEvents', 'deliveries', 'duty')),
d as (select id, coalesce(data ->> 'type', '') ty, at, data ->> 'cancelOf' cof,
             case when coalesce(data ->> 'uid', '') <> '' and data ->> 'personal' = 'true' then 'u:' || (data ->> 'uid')
                  else 'n:' || coalesce(data ->> 'dept', '') || ':' || lower(regexp_replace(coalesce(data ->> 'name', ''), '\s', '', 'g')) end k
        from doc where col = 'duty'),
seed as (   -- 0시 뒤에 생겼거나 고쳐진 것 · 시각을 모르는 것 · 28일 객실 · 0시에 근무 중이던 시작
  select 'd:' || col || '/' || id n from doc, cut where updated_at is null or updated_at >= c or (col <> 'roomSvc' and (at is null or at >= ms))
     or (col = 'roomSvc' and coalesce(data ->> 'date', '9999') >= '2026-12-28')
  union select 'd:duty/' || s.id from d s, cut where s.ty = 'start' and s.at < ms and not exists (select 1 from d x where x.cof = s.id)
     and not exists (select 1 from d e where e.k = s.k and e.ty in ('start', 'end') and e.at > s.at and e.at < ms and not exists (select 1 from d x where x.cof = e.id))
     and (s.at > ms - 14 * 3600000 or (select e.ty from d e where e.k = s.k and e.ty in ('start', 'end') and e.at >= ms and not exists (select 1 from d x where x.cof = e.id) order by e.at limit 1) = 'end')
  union select 'm:' || m.id from public.chat_msgs m, cut where m.at >= c or m.deleted_at >= c
     or exists (select 1 from public.chat_links l where l.msg_id = m.id and l.at >= c)
     or exists (select 1 from private.biz_audit a where a.id = case when m.auto ->> 'last' ~ '^[0-9]+$' then (m.auto ->> 'last')::bigint end and a.at >= c)
  union select 'd:' || t.col || '/' || t.id from doc t join public.ops_docs h on h.col in ('lostFound', 'handovers', 'handoffs') and position(t.id in h.data::text) > 0 where t.col in ('tasks', 'deliveries')),
e0 as (     -- 이어진 것: 답장 · 글과 업무 · 업무와 이력 · 불출과 업무 · 부모 업무 · 근무 취소 · 객실 기록 안의 업무
  select 'm:' || id a, 'm:' || reply_to b from public.chat_msgs where reply_to is not null
  union select 'm:' || id, 'd:' || ref_col || '/' || ref_id from public.chat_msgs where ref_col is not null and ref_id is not null
  union select 'm:' || msg_id, 'd:' || col || '/' || ref from public.chat_links
  union select 'd:taskEvents/' || id, 'd:tasks/' || (data ->> 'taskId') from doc where col = 'taskEvents' and data ->> 'taskId' <> ''
  union select 'd:tasks/' || id, 'd:tasks/' || (data ->> 'parentId') from doc where col = 'tasks' and data ->> 'parentId' <> ''
  union select 'd:duty/' || id, 'd:duty/' || cof from d where cof <> ''
  union select 'd:' || h.col || '/' || h.id, 'd:' || t.col || '/' || t.id from doc t join doc h on h.col in ('roomSvc', 'deliveries') and position(t.id in h.data::text) > 0 where t.col in ('tasks', 'deliveries') and t.id <> h.id),
edge as (select a, b from e0 union select b, a from e0),
keep as (select n from seed union select e.b from keep k join edge e on e.a = k.n),
del as (
  select col, id from doc where not exists (select 1 from keep where n = 'd:' || col || '/' || id)
  union all select 'chat_msgs', m.id::text from public.chat_msgs m where not exists (select 1 from keep where n = 'm:' || m.id)
  union all select 'chat_links', l.msg_id || '/' || l.idx from public.chat_links l where not exists (select 1 from keep where n = 'm:' || l.msg_id)
  union all select 'chat_day', y.ctid::text from public.chat_day y, cut where y.at < c
  union all select 'chat_reads', r.ctid::text from public.chat_reads r, cut where r.at < c)
, allr as (select col c, id from doc union all select 'chat_msgs', id::text from public.chat_msgs union all select 'chat_links', msg_id || '/' || idx from public.chat_links
  union all select 'chat_day', ctid::text from public.chat_day union all select 'chat_reads', ctid::text from public.chat_reads)
select (select jsonb_object_agg(k, (select count(*) from del where del.col = k)) from unnest(array['roomSvc', 'tasks', 'taskEvents', 'deliveries', 'duty', 'chat_msgs', 'chat_links', 'chat_day', 'chat_reads']) k) as expect,
  (select jsonb_object_agg(k, (select count(*) from allr where allr.c = k) - (select count(*) from del where del.col = k)) from unnest(array['roomSvc', 'tasks', 'taskEvents', 'deliveries', 'duty', 'chat_msgs', 'chat_links', 'chat_day', 'chat_reads']) k) as keep_rows,
  (select count(*) from del where del.col = 'chat_msgs' and del.id::bigint in (select msg_id from public.chat_pins union select msg_id from public.stock_chat_ok union select msg_id from public.chat_sos
     union select msg_id from public.notices where msg_id is not null union select msg_id from public.stock_moves where msg_id is not null)) as must_be_zero;
