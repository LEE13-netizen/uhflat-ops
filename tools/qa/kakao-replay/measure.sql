-- 단톡 재생(364) 계측 — 시험 DB에서만(MCP execute_sql 등). :since = 재생 시작 시각(UTC). 숫자만 돌려줌(글 본문 없음)
-- 쓰는 법: 아래 '2026-12-19 00:00+00'을 재생 시작 시각으로 바꿔 실행
with s as (select timestamptz '2026-12-19 00:00+00' as t0),
     acc as (select user_id from public.profiles where login_id like 'qa364%')
select
  (select count(*) from public.chat_msgs m, s where m.at >= s.t0 and m.uid in (select user_id from acc)) as msgs_user,
  (select count(*) from public.chat_msgs m, s where m.at >= s.t0 and m.kind <> 'user') as msgs_auto,
  (select json_object_agg(coalesce(k, '-'), n) from (select m.parse_src || ':' || coalesce(m.parse->>'kind', 'null') k, count(*) n from public.chat_msgs m, s where m.at >= s.t0 and m.uid in (select user_id from acc) group by 1) z) as parse_by_src_kind,
  (select count(*) from public.chat_msgs m, s where m.at >= s.t0 and m.ref_id is not null and m.uid in (select user_id from acc)) as linked_one,
  (select count(*) from public.chat_links l join public.chat_msgs m on m.id = l.msg_id, s where m.at >= s.t0 and m.uid in (select user_id from acc)) as linked_multi,
  (select json_object_agg(coalesce(act || ':' || coalesce(code, case when ok then 'ok' else 'run' end), '-'), n) from (select act, code, ok, count(*) n from private.chat_ai_calls c, s where c.at >= s.t0 group by 1, 2, 3) z) as ai_calls,
  (select json_build_object('in', sum(tok_in), 'out', sum(tok_out), 'usd_est', round((sum(tok_in) * 2.0 + sum(tok_out) * 10.0) / 1e6, 3)) from private.chat_ai_calls c, s where c.at >= s.t0) as ai_tokens,   -- Sonnet 5.5 $2 · $10 / 1M(캐시 할인 빼고 — 상한 쪽)
  (select json_object_agg(fn, n) from (select fn, count(*) n from private.chat_out o, s where o.at >= s.t0 group by 1) z) as out_rows,
  pg_total_relation_size('public.chat_msgs') as chat_msgs_bytes,
  (select count(*) from public.chat_msgs) as chat_msgs_rows,
  pg_total_relation_size('public.chat_links') as chat_links_bytes,
  pg_total_relation_size('private.chat_ai_calls') as ai_calls_bytes,
  pg_total_relation_size('private.chat_out') as chat_out_bytes,
  pg_total_relation_size('public.ops_docs') as ops_docs_bytes;
