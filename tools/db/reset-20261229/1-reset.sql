-- 시험 운영 전 기록 비우기(대표 결정 568) ② 백업 → 건수 확인 → 비우기 → 남긴 것 확인. 한 트랜잭션, 하나라도 다르면 모두 되돌림
-- 비울 것 = 2026-12-29 00:00(KST) 전에 만들어지고 그 뒤에 아무도 손대지 않은 것. 0시 앞뒤로 이어진 것 · 29일 객실 기록 · 0시에 근무 중이던 시작은 남긴다
-- 막는 장치(트리거 · 규칙)는 끄지 않는다. 감사 기록은 지우지 않고, 지운 문서마다 자동 기록 + 요약 한 줄이 더해진다
begin isolation level repeatable read;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
lock table public.ops_docs, public.chat_msgs, public.chat_links, public.chat_day, public.chat_reads in share row exclusive mode;
select set_config('reset.expect', '{"roomSvc":124,"tasks":14,"taskEvents":70,"deliveries":9,"duty":112,"chat_msgs":101,"chat_links":1,"chat_day":2,"chat_reads":18}', true);
-- 비울 목록(0-preflight.sql과 같은 식). 함수 안의 이름과 섞이지 않게 밖에서 만든다
create temp table reset_del on commit drop as
with recursive cut as (select timestamptz '2026-12-29 00:00+09' c, extract(epoch from timestamptz '2026-12-29 00:00+09') * 1000 ms),
doc as (select o.col, o.id, o.data, o.updated_at,
               case o.col when 'tasks' then (o.data ->> 'createdAt')::numeric when 'roomSvc' then null else (o.data ->> 'at')::numeric end at
          from public.ops_docs o where o.col in ('roomSvc', 'tasks', 'taskEvents', 'deliveries', 'duty')),
d as (select id, coalesce(data ->> 'type', '') ty, at, data ->> 'cancelOf' cof,
             case when coalesce(data ->> 'uid', '') <> '' and data ->> 'personal' = 'true' then 'u:' || (data ->> 'uid')
                  else 'n:' || coalesce(data ->> 'dept', '') || ':' || lower(regexp_replace(coalesce(data ->> 'name', ''), '\s', '', 'g')) end k
        from doc where col = 'duty'),
seed as (   -- 0시 뒤에 생겼거나 고쳐진 것 · 시각을 모르는 것 · 29일 객실 · 0시에 근무 중이던 시작
  select 'd:' || col || '/' || id n from doc, cut where updated_at is null or updated_at >= c or (col <> 'roomSvc' and (at is null or at >= ms))
     or (col = 'roomSvc' and coalesce(data ->> 'date', '9999') >= '2026-12-29')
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
select col, id from del;
do $reset$
declare
  want jsonb := current_setting('reset.expect')::jsonb; got jsonb; b0 jsonb := '{}'; b1 jsonb := '{}'; t record; n bigint; m bigint; h0 text; h1 text; keepn bigint; cutoff constant timestamptz := '2026-12-29 00:00+09';
  cols constant text[] := array['roomSvc', 'tasks', 'taskEvents', 'deliveries', 'duty'];
  wiped constant text[] := array['public.chat_msgs', 'public.chat_links', 'public.chat_day', 'public.chat_reads', 'public.ops_docs', 'private.biz_audit', 'private.doc_versions'];
begin
  if (select count(distinct branch_id) from public.ops_docs) <> 1 then raise exception '비우기 멈춤: 지점이 하나가 아님'; end if;
  -- 비울 글에 연결된 고정 · 재고 확정 · 긴급 · 공지 · 재고 사건이 한 줄이라도 있으면 멈춤
  if exists (select 1 from reset_del where col = 'chat_msgs' and id::bigint in (select msg_id from public.chat_pins union select msg_id from public.stock_chat_ok union select msg_id from public.chat_sos
       union select msg_id from public.notices where msg_id is not null union select msg_id from public.stock_moves where msg_id is not null)) then
    raise exception '비우기 멈춤: 비울 채팅 글에 연결된 고정 · 재고 확정 · 긴급 · 공지 · 재고 사건이 있음';
  end if;

  -- 1) 백업
  create table private.backup_reset_20261229_ops_docs as select o.* from public.ops_docs o join reset_del x on x.col = o.col and x.id = o.id where o.col = any(cols);
  create table private.backup_reset_20261229_chat_msgs as select m.* from public.chat_msgs m join reset_del x on x.col = 'chat_msgs' and x.id = m.id::text;
  create table private.backup_reset_20261229_chat_links as select l.* from public.chat_links l join reset_del x on x.col = 'chat_links' and x.id = l.msg_id || '/' || l.idx;
  create table private.backup_reset_20261229_chat_day as select y.* from public.chat_day y join reset_del x on x.col = 'chat_day' and x.id = y.ctid::text;
  create table private.backup_reset_20261229_chat_reads as select r.* from public.chat_reads r join reset_del x on x.col = 'chat_reads' and x.id = r.ctid::text;
  -- 한 번 더(고르는 식과 따로): 백업에 0시 뒤 것이 한 줄이라도 있으면 멈춤
  if exists (select 1 from private.backup_reset_20261229_ops_docs where updated_at >= cutoff or coalesce(data ->> 'date', '') >= '2026-12-29' or (data ->> 'at')::numeric >= extract(epoch from cutoff) * 1000 or (data ->> 'createdAt')::numeric >= extract(epoch from cutoff) * 1000)
     or exists (select 1 from private.backup_reset_20261229_chat_msgs where at >= cutoff) or exists (select 1 from private.backup_reset_20261229_chat_links where at >= cutoff)
     or exists (select 1 from private.backup_reset_20261229_chat_day where at >= cutoff) or exists (select 1 from private.backup_reset_20261229_chat_reads where at >= cutoff) then
    raise exception '비우기 멈춤: 29일 0시 뒤 기록이 비울 것에 섞임'; end if;
  for t in select c.oid::regclass r from pg_catalog.pg_class c where c.relnamespace = 'private'::regnamespace and c.relkind = 'r' and c.relname like 'backup\_reset\_20261229\_%' loop
    execute format('revoke all on %s from public, anon, authenticated, service_role', t.r);
    if has_table_privilege('authenticated', t.r::oid, 'select') or has_table_privilege('anon', t.r::oid, 'select') then raise exception '비우기 멈춤: 백업 표를 직원이 읽을 수 있음(%)', t.r; end if;
  end loop;

  -- 2) 건수 확인(대표가 본 숫자와 같아야 함)
  got := (select jsonb_object_agg(c, (select count(*) from private.backup_reset_20261229_ops_docs b where b.col = c)) from unnest(cols) c)
      || jsonb_build_object('chat_msgs', (select count(*) from private.backup_reset_20261229_chat_msgs), 'chat_links', (select count(*) from private.backup_reset_20261229_chat_links),
                            'chat_day', (select count(*) from private.backup_reset_20261229_chat_day), 'chat_reads', (select count(*) from private.backup_reset_20261229_chat_reads));
  if (got - 'chat_reads') <> (want - 'chat_reads') or (got ->> 'chat_reads')::bigint > (want ->> 'chat_reads')::bigint then raise exception '비우기 멈춤: 건수가 다름 — 확인한 숫자 % / 지금 %', want, got; end if;

  -- 남길 것 재기(비우기 전)
  for t in select format('%I.%I', schemaname, tablename) q, schemaname || '.' || tablename k from pg_catalog.pg_tables
            where schemaname in ('public', 'private') and not (schemaname || '.' || tablename = any(wiped)) loop
    execute 'select count(*) from ' || t.q into n; b0 := b0 || jsonb_build_object(t.k, n);
  end loop;
  select md5(coalesce((select string_agg(o::text, '|' order by o.col, o.id) from public.ops_docs o where not exists (select 1 from reset_del x where x.col = o.col and x.id = o.id)), '') || coalesce((select string_agg(cm::text, '|' order by cm.id) from public.chat_msgs cm where not exists (select 1 from reset_del x where x.col = 'chat_msgs' and x.id = cm.id::text)), '')
      || coalesce((select string_agg(l::text, '|' order by l.msg_id, l.idx) from public.chat_links l where not exists (select 1 from reset_del x where x.col = 'chat_links' and x.id = l.msg_id || '/' || l.idx)), '') || coalesce((select string_agg(y::text, '|' order by y::text) from public.chat_day y where not exists (select 1 from reset_del x where x.col = 'chat_day' and x.id = y.ctid::text)), '')
      || coalesce((select string_agg(r::text, '|' order by r.uid) from public.chat_reads r where not exists (select 1 from reset_del x where x.col = 'chat_reads' and x.id = r.ctid::text)), '')) into h0;
  select (select count(*) from public.ops_docs) + (select count(*) from public.chat_msgs) - (select count(*) from reset_del where col = any(cols) or col = 'chat_msgs') into keepn;
  select count(*) into m from private.biz_audit;

  -- 3) 비우기
  perform set_config('ops.system_actor', '시험 기록 비우기(568)', true);
  delete from public.ops_docs o using private.backup_reset_20261229_ops_docs b where o.col = b.col and o.id = b.id;
  get diagnostics n = row_count;
  if n <> (select count(*) from private.backup_reset_20261229_ops_docs) then raise exception '비우기 멈춤: 지운 문서 수가 백업과 다름(%)', n; end if;
  delete from public.chat_links l using reset_del x where x.col = 'chat_links' and x.id = l.msg_id || '/' || l.idx;
  delete from public.chat_day y using reset_del x where x.col = 'chat_day' and x.id = y.ctid::text;
  delete from public.chat_reads r using reset_del x where x.col = 'chat_reads' and x.id = r.ctid::text;
  delete from public.chat_msgs m using reset_del x where x.col = 'chat_msgs' and x.id = m.id::text;

  -- 4) 확인
  if (select count(*) from public.ops_docs) + (select count(*) from public.chat_msgs) <> keepn then raise exception '비우기 멈춤: 남은 줄 수가 맞지 않음'; end if;
  select md5(coalesce((select string_agg(o::text, '|' order by o.col, o.id) from public.ops_docs o), '') || coalesce((select string_agg(cm::text, '|' order by cm.id) from public.chat_msgs cm), '')
      || coalesce((select string_agg(l::text, '|' order by l.msg_id, l.idx) from public.chat_links l), '') || coalesce((select string_agg(y::text, '|' order by y::text) from public.chat_day y), '')
      || coalesce((select string_agg(r::text, '|' order by r.uid) from public.chat_reads r), '')) into h1;
  if h0 is distinct from h1 then raise exception '비우기 멈춤: 남길 문서나 채팅의 내용이 바뀜'; end if;
  for t in select format('%I.%I', schemaname, tablename) q, schemaname || '.' || tablename k from pg_catalog.pg_tables
            where schemaname in ('public', 'private') and not (schemaname || '.' || tablename = any(wiped)) loop
    execute 'select count(*) from ' || t.q into n; b1 := b1 || jsonb_build_object(t.k, n);
  end loop;
  if b0 <> b1 then raise exception '비우기 멈춤: 남길 표의 건수가 바뀜 — %', (select jsonb_object_agg(e.key, jsonb_build_array(b0 -> e.key, e.value)) from jsonb_each(b1) e where b0 -> e.key is distinct from e.value); end if;
  select count(*) into n from private.biz_audit;
  if n <> m + (select count(*) from private.backup_reset_20261229_ops_docs) then raise exception '비우기 멈춤: 감사 기록 수가 맞지 않음(% → %)', m, n; end if;

  -- 5) 감사 기록 요약 한 줄(값 없이 건수만)
  insert into private.biz_audit (branch_id, actor_name, actor_kind, tbl, col, doc_id, op, paths, after, depts, label)
  select min(branch_id), '시험 기록 비우기(568)', 'system', 'screen', 'reset', '2026-12-29', 'note', array(select jsonb_object_keys(got)), got, array['FO', 'HK', 'FM', 'MG'],
         '시험 운영 전 기록 비우기(대표 결정 568) — 백업 뒤 비움' from public.ops_docs;
  perform set_config('ops.system_actor', '', true);
  perform set_config('reset.result', (got || jsonb_build_object('kept_rows', keepn, 'kept_tables', (select count(*) from jsonb_object_keys(b1)), 'audit_added', n - m + 1))::text, true);
end $reset$;
select current_setting('reset.result') as result;
commit;
