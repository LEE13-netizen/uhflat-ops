-- 시험 운영 전 기록 비우기(대표 결정 568) ③ 되돌리기 — 백업 표에서 되살림. 그 뒤에 새로 생긴 줄은 덮어쓰지 않는다
-- 채팅 글은 kind = 'auto'로 넣은 뒤 원래 종류로 바꾼다: 새 글이 아니므로 직원 휴대폰 알림 · AI 해석이 나가지 않게(트리거는 끄지 않음)
begin isolation level repeatable read;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
lock table public.ops_docs, public.chat_msgs, public.chat_links, public.chat_day, public.chat_reads in share row exclusive mode;
do $undo$
declare r jsonb := '{}'; n bigint; o0 bigint; o1 bigint;
begin
  select coalesce(max(id), 0) into o0 from private.chat_out;
  perform set_config('ops.system_actor', '시험 기록 되살리기(568)', true);
  insert into public.ops_docs (col, id, data, updated_at, updated_by, branch_id)
    select col, id, data, updated_at, updated_by, branch_id from private.backup_reset_20261229_ops_docs on conflict (col, id) do nothing;
  get diagnostics n = row_count; r := r || jsonb_build_object('ops_docs', n, 'ops_docs_skip', (select count(*) from private.backup_reset_20261229_ops_docs) - n);
  insert into public.chat_msgs overriding system value
    select (jsonb_populate_record(null::public.chat_msgs, to_jsonb(b) || '{"kind":"auto"}')).* from private.backup_reset_20261229_chat_msgs b on conflict (id) do nothing;
  get diagnostics n = row_count; r := r || jsonb_build_object('chat_msgs', n);
  update public.chat_msgs c set kind = b.kind from private.backup_reset_20261229_chat_msgs b where b.id = c.id and c.at = b.at and c.kind <> b.kind;
  insert into public.chat_links select * from private.backup_reset_20261229_chat_links on conflict do nothing;
  get diagnostics n = row_count; r := r || jsonb_build_object('chat_links', n);
  insert into public.chat_day select * from private.backup_reset_20261229_chat_day on conflict do nothing;
  get diagnostics n = row_count; r := r || jsonb_build_object('chat_day', n);
  insert into public.chat_reads select * from private.backup_reset_20261229_chat_reads on conflict do nothing;
  get diagnostics n = row_count; r := r || jsonb_build_object('chat_reads', n);
  select coalesce(max(id), 0) into o1 from private.chat_out;
  if o1 <> o0 then raise exception '되살리기 멈춤: 알림이 나가려고 함'; end if;
  insert into private.biz_audit (branch_id, actor_name, actor_kind, tbl, col, doc_id, op, paths, after, depts, label)
  select min(branch_id), '시험 기록 되살리기(568)', 'system', 'screen', 'reset', '2026-12-29', 'note', array(select jsonb_object_keys(r)), r, array['FO', 'HK', 'FM', 'MG'],
         '시험 운영 전 기록 비우기(568) 되돌림' from public.ops_docs;
  perform set_config('ops.system_actor', '', true);
  perform set_config('reset.result', r::text, true);
end $undo$;
select current_setting('reset.result') as result;
commit;
