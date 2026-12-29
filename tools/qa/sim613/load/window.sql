\timing off
select max(updated_at) m from ops_docs where col in ('tasks','deliveries') \gset
\set ME '00000000-0000-4000-9000-000000000009'
begin; select set_config('request.jwt.claim.sub', :'ME', true), set_config('request.jwt.claims', json_build_object('sub', :'ME', 'role','authenticated','app_metadata','{}'::json)::text, true) \g /dev/null
set local role authenticated;
\timing on
select '14일' d, count(*) n, round(sum(length(data::text))/1048576.0,1) mb from ops_docs where updated_at > :'m'::timestamptz - interval '14 days' and (col in ('tasks','taskEvents','deliveries','handovers','handoffs'));
select '35일' d, count(*) n, round(sum(length(data::text))/1048576.0,1) mb from ops_docs where updated_at > :'m'::timestamptz - interval '35 days' and (col in ('tasks','taskEvents','deliveries','handovers','handoffs'));
select '62일' d, count(*) n, round(sum(length(data::text))/1048576.0,1) mb from ops_docs where updated_at > :'m'::timestamptz - interval '62 days' and (col in ('tasks','taskEvents','deliveries','handovers','handoffs'));
select '열린 것' d, col, count(*) n from ops_docs where (col='tasks' and data->>'status' not in ('완료','취소')) or (col='deliveries' and data->'done' is null and data->'cancel' is null) group by 2;
select '나머지 모음' d, count(*) n, round(sum(length(data::text))/1048576.0,1) mb from ops_docs where col in ('roomDays','daySnap','lostFound','tplVar','linenCfg','property','stayIndex','tpl','roomNotes','settings','staff','stock','ooo','manualStays');
rollback;
