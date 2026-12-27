-- 시험 운영 전 기록 비우기(대표 결정 568) ① 실행 직전 건수 — 읽기만. 나온 expect 값을 1-reset.sql의 expect에 그대로 넣는다
with d as (
  select id, coalesce(data ->> 'type', '') ty, (data ->> 'at')::numeric at, data ->> 'cancelOf' cof,
         case when coalesce(data ->> 'uid', '') <> '' and data ->> 'personal' = 'true' then 'u:' || (data ->> 'uid')
              else 'n:' || coalesce(data ->> 'dept', '') || ':' || lower(regexp_replace(coalesce(data ->> 'name', ''), '\s', '', 'g')) end k
    from public.ops_docs where col = 'duty'),
keep as (   -- 열린 근무 = 14시간 안의 근무 시작, 그 뒤 근무 끝 · 새 시작 없음, 취소 안 됨(js/app.js dutySpans와 같은 기준)
  select s.id from d s where s.ty = 'start' and s.at > extract(epoch from now()) * 1000 - 14 * 3600000
     and not exists (select 1 from d c where c.cof = s.id)
     and not exists (select 1 from d e where e.k = s.k and e.ty in ('start', 'end') and e.at > s.at and not exists (select 1 from d c where c.cof = e.id)))
select jsonb_build_object(
  'roomSvc', (select count(*) from public.ops_docs where col = 'roomSvc'), 'tasks', (select count(*) from public.ops_docs where col = 'tasks'),
  'taskEvents', (select count(*) from public.ops_docs where col = 'taskEvents'), 'deliveries', (select count(*) from public.ops_docs where col = 'deliveries'),
  'duty', (select count(*) from d where id not in (select id from keep)),
  'chat_msgs', (select count(*) from public.chat_msgs), 'chat_links', (select count(*) from public.chat_links),
  'chat_day', (select count(*) from public.chat_day), 'chat_reads', (select count(*) from public.chat_reads)) as expect,
  (select count(*) from keep) as duty_keep,
  jsonb_build_object('chat_pins', (select count(*) from public.chat_pins), 'stock_chat_ok', (select count(*) from public.stock_chat_ok), 'chat_sos', (select count(*) from public.chat_sos),
    'notices', (select count(*) from public.notices where msg_id is not null), 'stock_moves', (select count(*) from public.stock_moves where msg_id is not null)) as must_be_zero;
