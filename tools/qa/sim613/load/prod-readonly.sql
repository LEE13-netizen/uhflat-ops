-- 타워가 운영에서 읽기만으로 볼 것(값 · 이름 없음, 건수 · 크기 · 시간만). 613-6이 정한 하루 양이 실제와 얼마나 다른지 맞추는 용도
-- ① 모음별 줄 수 · 크기 · 최근 7일 하루 평균 → 통째로 받는 양이 언제 커지나
select col, count(*) n, round(sum(length(data::text)) / 1024.0) kb, round(count(*) filter (where updated_at > now() - interval '7 days') / 7.0, 1) per_day_7d from public.ops_docs group by col order by 3 desc;
-- ② 안 끝난 시설 업무 수(많으면 프론트 화면이 느려짐)
select data ->> 'toDept' dept, count(*) from public.ops_docs where col = 'tasks' and data ->> 'status' not in ('완료', '취소') group by 1;
-- ③ 두 번 저장 흔적: 같은 직원 · 같은 방 · 같은 내용이 3분 안에 또 생긴 것(건수만)
select a.col, count(*) from public.ops_docs a join public.ops_docs b on a.col = b.col and a.id < b.id and a.data ->> 'roomId' = b.data ->> 'roomId'
  and coalesce(a.data ->> 'uid', a.data ->> 'createdUid') = coalesce(b.data ->> 'uid', b.data ->> 'createdUid')
  and coalesce(a.data -> 'items', to_jsonb(a.data ->> 'title'), to_jsonb(a.data ->> 'item')) = coalesce(b.data -> 'items', to_jsonb(b.data ->> 'title'), to_jsonb(b.data ->> 'item'))
  and abs(coalesce((a.data ->> 'at')::bigint, (a.data ->> 'createdAt')::bigint) - coalesce((b.data ->> 'at')::bigint, (b.data ->> 'createdAt')::bigint)) < 180000
 where a.col in ('deliveries', 'tasks', 'lostFound') group by 1;
-- ④ 표 크기 상위
select n.nspname || '.' || c.relname t, c.reltuples::bigint n, pg_size_pretty(pg_total_relation_size(c.oid)) from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and n.nspname in ('public', 'private', 'realtime', 'storage') order by pg_total_relation_size(c.oid) desc limit 12;
-- ⑤ 밤 자동 삭제가 실제로 돌았나(최근 3일)
select j.jobname, d.status, d.start_time, round(extract(epoch from d.end_time - d.start_time)::numeric, 2) sec from cron.job_run_details d join cron.job j using (jobid) where d.start_time > now() - interval '3 days' and j.jobname ~ 'purge' order by d.start_time desc;
-- ⑥ 가장 오래 걸린 요청 · 연결 수 · 실시간 설정
select calls, round(mean_exec_time::numeric, 1) ms, round(max_exec_time::numeric) max_ms, left(regexp_replace(query, '\s+', ' ', 'g'), 120) q from extensions.pg_stat_statements order by total_exec_time desc limit 12;
select count(*) filter (where state <> 'idle') active, count(*) total, current_setting('max_connections') lim, current_setting('shared_buffers') sb from pg_stat_activity;
