-- 시험 운영 전 기록 비우기(대표 결정 568) ② 백업 → 건수 확인 → 비우기 → 남긴 것 확인. 한 트랜잭션, 하나라도 다르면 모두 되돌림
-- 막는 장치(트리거 · 규칙)는 끄지 않는다. 감사 기록은 지우지 않고, 지운 문서마다 자동 기록 + 요약 한 줄이 더해진다
begin isolation level repeatable read;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
lock table public.ops_docs, public.chat_msgs, public.chat_links, public.chat_day, public.chat_reads in share row exclusive mode;
select set_config('reset.expect', '{"roomSvc":114,"tasks":13,"taskEvents":69,"deliveries":7,"duty":109,"chat_msgs":73,"chat_links":1,"chat_day":2,"chat_reads":13}', true);
do $reset$
declare
  want jsonb := current_setting('reset.expect')::jsonb; got jsonb; b0 jsonb := '{}'; b1 jsonb := '{}'; t record; n bigint; m bigint; h0 text; h1 text; keepn int;
  cols constant text[] := array['roomSvc', 'tasks', 'taskEvents', 'deliveries', 'duty'];
  wiped constant text[] := array['public.chat_msgs', 'public.chat_links', 'public.chat_day', 'public.chat_reads', 'public.ops_docs', 'private.biz_audit', 'private.doc_versions'];
begin
  if now() >= '2026-12-28 00:00+09' then raise exception '비우기 멈춤: 시험 운영 첫날(12/28)이 시작됨 — 실제 기록이 지워질 수 있음'; end if;
  if (select count(distinct branch_id) from public.ops_docs) <> 1 then raise exception '비우기 멈춤: 지점이 하나가 아님'; end if;
  -- 채팅 글을 지우면 함께 지워지거나 바뀌는 표: 한 줄이라도 있으면 멈춤(남길 것이 바뀌므로)
  if exists (select 1 from public.chat_pins) or exists (select 1 from public.stock_chat_ok) or exists (select 1 from public.chat_sos)
     or exists (select 1 from public.notices where msg_id is not null) or exists (select 1 from public.stock_moves where msg_id is not null) then
    raise exception '비우기 멈춤: 채팅 글에 연결된 고정 · 재고 확정 · 긴급 · 공지 · 재고 사건이 있음';
  end if;

  -- 남길 근무(열린 근무) — js/app.js dutySpans와 같은 기준
  create temp table reset_keep on commit drop as
  with d as (
    select id, coalesce(data ->> 'type', '') ty, (data ->> 'at')::numeric at, data ->> 'cancelOf' cof,
           case when coalesce(data ->> 'uid', '') <> '' and data ->> 'personal' = 'true' then 'u:' || (data ->> 'uid')
                else 'n:' || coalesce(data ->> 'dept', '') || ':' || lower(regexp_replace(coalesce(data ->> 'name', ''), '\s', '', 'g')) end k
      from public.ops_docs where col = 'duty')
  select s.id from d s where s.ty = 'start' and s.at > extract(epoch from now()) * 1000 - 14 * 3600000
     and not exists (select 1 from d c where c.cof = s.id)
     and not exists (select 1 from d e where e.k = s.k and e.ty in ('start', 'end') and e.at > s.at and not exists (select 1 from d c where c.cof = e.id));
  select count(*) into keepn from reset_keep;

  -- 1) 백업
  create table private.backup_reset_20261227_ops_docs as select * from public.ops_docs where col = any(cols) and not (col = 'duty' and id in (select id from reset_keep));
  create table private.backup_reset_20261227_chat_msgs as select * from public.chat_msgs;
  create table private.backup_reset_20261227_chat_links as select * from public.chat_links;
  create table private.backup_reset_20261227_chat_day as select * from public.chat_day;
  create table private.backup_reset_20261227_chat_reads as select * from public.chat_reads;
  for t in select c.oid::regclass r from pg_catalog.pg_class c where c.relnamespace = 'private'::regnamespace and c.relkind = 'r' and c.relname like 'backup\_reset\_20261227\_%' loop
    execute format('revoke all on %s from public, anon, authenticated, service_role', t.r);
    if has_table_privilege('authenticated', t.r::oid, 'select') or has_table_privilege('anon', t.r::oid, 'select') then raise exception '비우기 멈춤: 백업 표를 직원이 읽을 수 있음(%)', t.r; end if;
  end loop;

  -- 2) 건수 확인(대표가 본 숫자와 같아야 함)
  got := (select jsonb_object_agg(c, (select count(*) from private.backup_reset_20261227_ops_docs b where b.col = c)) from unnest(cols) c)
      || jsonb_build_object('chat_msgs', (select count(*) from private.backup_reset_20261227_chat_msgs), 'chat_links', (select count(*) from private.backup_reset_20261227_chat_links),
                            'chat_day', (select count(*) from private.backup_reset_20261227_chat_day), 'chat_reads', (select count(*) from private.backup_reset_20261227_chat_reads));
  if got <> want then raise exception '비우기 멈춤: 건수가 다름 — 확인한 숫자 % / 지금 %', want, got; end if;

  -- 남길 것 재기(비우기 전)
  for t in select format('%I.%I', schemaname, tablename) q, schemaname || '.' || tablename k from pg_catalog.pg_tables
            where schemaname in ('public', 'private') and not (schemaname || '.' || tablename = any(wiped)) loop
    execute 'select count(*) from ' || t.q into n; b0 := b0 || jsonb_build_object(t.k, n);
  end loop;
  select md5(string_agg(o::text, '|' order by col, id)) into h0 from public.ops_docs o where not (col = any(cols)) or id in (select id from reset_keep) and col = 'duty';
  select count(*) into m from private.biz_audit;

  -- 3) 비우기
  perform set_config('ops.system_actor', '시험 기록 비우기(568)', true);
  delete from public.ops_docs o using private.backup_reset_20261227_ops_docs b where o.col = b.col and o.id = b.id;
  get diagnostics n = row_count;
  if n <> (select count(*) from private.backup_reset_20261227_ops_docs) then raise exception '비우기 멈춤: 지운 문서 수가 백업과 다름(%)', n; end if;
  delete from public.chat_links; delete from public.chat_day; delete from public.chat_reads; delete from public.chat_msgs;

  -- 4) 확인
  if exists (select 1 from public.ops_docs where col = any(cols) and not (col = 'duty' and id in (select id from reset_keep)))
     or exists (select 1 from public.chat_msgs) or exists (select 1 from public.chat_links) or exists (select 1 from public.chat_day) or exists (select 1 from public.chat_reads) then
    raise exception '비우기 멈춤: 비운 뒤에도 남은 줄이 있음';
  end if;
  select md5(string_agg(o::text, '|' order by col, id)) into h1 from public.ops_docs o;
  if h0 is distinct from h1 then raise exception '비우기 멈춤: 남길 문서의 내용이 바뀜'; end if;
  for t in select format('%I.%I', schemaname, tablename) q, schemaname || '.' || tablename k from pg_catalog.pg_tables
            where schemaname in ('public', 'private') and not (schemaname || '.' || tablename = any(wiped)) loop
    execute 'select count(*) from ' || t.q into n; b1 := b1 || jsonb_build_object(t.k, n);
  end loop;
  if b0 <> b1 then raise exception '비우기 멈춤: 남길 표의 건수가 바뀜 — %', (select jsonb_object_agg(e.key, jsonb_build_array(b0 -> e.key, e.value)) from jsonb_each(b1) e where b0 -> e.key is distinct from e.value); end if;
  select count(*) into n from private.biz_audit;
  if n <> m + (select count(*) from private.backup_reset_20261227_ops_docs) then raise exception '비우기 멈춤: 감사 기록 수가 맞지 않음(% → %)', m, n; end if;

  -- 5) 감사 기록 요약 한 줄(값 없이 건수만)
  insert into private.biz_audit (branch_id, actor_name, actor_kind, tbl, col, doc_id, op, paths, after, depts, label)
  select min(branch_id), '시험 기록 비우기(568)', 'system', 'screen', 'reset', '2026-12-27', 'note', array(select jsonb_object_keys(got)), got, array['FO', 'HK', 'FM', 'MG'],
         '시험 운영 전 기록 비우기(대표 결정 568) — 백업 뒤 비움' from public.ops_docs;
  perform set_config('ops.system_actor', '', true);
  perform set_config('reset.result', (got || jsonb_build_object('duty_keep', keepn, 'kept_tables', (select count(*) from jsonb_object_keys(b1)), 'audit_added', n - m + 1))::text, true);
end $reset$;
select current_setting('reset.result') as result;
commit;
