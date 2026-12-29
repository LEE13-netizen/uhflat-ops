-- 느린 요청의 까닭과 고친 뒤 비교(이 컴퓨터 안, 1년 자료 복사본에서만). 직원 권한으로 잰다
\set QUIET 1
\timing off
set jit = off;
create or replace function pg_temp.ms(q text) returns numeric language plpgsql as $$ declare j json; a numeric[] := '{}'; i int; begin for i in 1..5 loop execute 'explain (analyze, buffers, format json) ' || q into j; a := a || (j->0->>'Execution Time')::numeric; end loop; return (select percentile_cont(.5) within group (order by x) from unnest(a) x)::numeric(10,1); end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-9000-000000000009","role":"authenticated","app_metadata":{}}', false) is null z \gset
select id mid, col mcol from ops_docs where col = 'taskEvents' order by id offset 20000 limit 1 \gset
select id hid from ops_docs where col = 'deliveries' order by id offset 5000 limit 1 \gset
select set_config('request.jwt.claim.sub', '00000000-0000-4000-9000-000000000009', false) is null z2 \gset
set role authenticated;
\set cols '''daySnap'',''ooo'',''tasks'',''taskEvents'',''settings'',''manualStays'',''stayIndex'',''deliveries'',''linenCfg'',''stock'',''handoffs'',''handovers'',''lostFound'',''roomNotes'',''staff'',''property'',''roomDays'''
\pset tuples_only on
\pset format unaligned
select '모음 통째 첫 쪽', pg_temp.ms($q$select col,id,data,updated_at from ops_docs where col in ($q$ || :'cols' || $q$) order by col,id limit 1000$q$);
select '모음 통째 가운데 쪽(지금 방식)', pg_temp.ms(format($q$select col,id,data,updated_at from ops_docs where col in (%s) and (col > %L or (col = %L and id > %L)) order by col,id limit 1000$q$, :'cols', :'mcol', :'mcol', :'mid'));
select '모음 통째 가운데 쪽((col,id) > 한 번에)', pg_temp.ms(format($q$select col,id,data,updated_at from ops_docs where col in (%s) and (col,id) > (%L,%L) order by col,id limit 1000$q$, :'cols', :'mcol', :'mid'));
select '모음 하나만 이어받기(col = , id >)', pg_temp.ms(format($q$select col,id,data,updated_at from ops_docs where col = %L and id > %L order by id limit 1000$q$, :'mcol', :'mid'));
select '청소 기록 하루(지금)', pg_temp.ms($q$select id,data,updated_at from ops_docs where col = 'roomSvc' and data->>'date' = '2026-12-30' order by id limit 1000$q$);
select '청소 기록 하루(번호 앞글자로: id >= 날짜__)', pg_temp.ms($q$select id,data,updated_at from ops_docs where col = 'roomSvc' and id >= '2026-12-30__' and id < '2026-12-30_a' order by id limit 1000$q$);
select '바뀐 줄 1분(지금)', pg_temp.ms($q$select col,id,data,updated_at from ops_docs where updated_at >= '2026-12-31 13:58+09' order by updated_at limit 500$q$);
reset role;
create index if not exists wi_date on ops_docs (col, (data->>'date'), id); create index if not exists wi_upd on ops_docs (updated_at); analyze ops_docs;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-9000-000000000009', false) is null z2 \gset
set role authenticated;
select '청소 기록 하루(색인 col · 날짜 뒤)', pg_temp.ms($q$select id,data,updated_at from ops_docs where col = 'roomSvc' and data->>'date' = '2026-12-30' order by id limit 1000$q$);
select '바뀐 줄 1분(색인 updated_at 뒤)', pg_temp.ms($q$select col,id,data,updated_at from ops_docs where updated_at >= '2026-12-31 13:58+09' order by updated_at limit 500$q$);
select '최근 7일 업무 · 이력 · 불출만', pg_temp.ms($q$select col,id,data,updated_at from ops_docs where col in ('tasks','deliveries') and data->>'date' >= '2026-12-24' order by col,id limit 1000$q$);
reset role;
select '색인 크기 ' || pg_size_pretty(pg_relation_size('wi_date')) || ' · ' || pg_size_pretty(pg_relation_size('wi_upd'));
explain (costs off) select id from ops_docs where col = 'roomSvc' and data->>'date' = '2026-12-30' order by id limit 1000;
