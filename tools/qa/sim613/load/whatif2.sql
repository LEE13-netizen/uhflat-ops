\set QUIET 1
set jit=off;
create index wi_upd on ops_docs (updated_at); analyze ops_docs;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-9000-000000000009","role":"authenticated","app_metadata":{}}', false) is null z \gset
select set_config('request.jwt.claim.sub', '00000000-0000-4000-9000-000000000009', false) is null z2 \gset
set role authenticated;
\echo === 모음 통째 가운데 쪽
explain (analyze, buffers, costs off) select col,id,data,updated_at from ops_docs where col in ('daySnap','ooo','tasks','taskEvents','settings','manualStays','stayIndex','deliveries','linenCfg','stock','handoffs','handovers','lostFound','roomNotes','staff','property','roomDays') and (col > 'taskEvents' or (col = 'taskEvents' and id > 'sm')) order by col,id limit 1000;
\echo === 최근 14일 바뀐 것만
explain (analyze, buffers, costs off) select col,id,data,updated_at from ops_docs where col in ('daySnap','ooo','tasks','taskEvents','settings','manualStays','stayIndex','deliveries','linenCfg','stock','handoffs','handovers','lostFound','roomNotes','staff','property','roomDays') and updated_at >= '2026-12-17' order by updated_at limit 10000;
\echo === 청소 기록 하루(지금 방식)
explain (analyze, buffers, costs off) select id,data,updated_at from ops_docs where col = 'roomSvc' and data->>'date' = '2026-12-30' order by id limit 1000;
