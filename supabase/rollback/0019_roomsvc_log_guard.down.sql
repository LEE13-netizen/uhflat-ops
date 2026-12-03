-- 0019 되돌리기: 트리거와 함수만 지운다. 보관해 둔 이력 표(private.ops_svc_log)는 남긴다(지우면 되돌릴 수 없음).
-- 보관 표까지 지워야 할 때만 마지막 줄의 주석을 풀 것.
drop trigger if exists ops_docs_svc_archive on public.ops_docs;
drop trigger if exists ops_docs_svc_guard on public.ops_docs;
drop function if exists private.ops_svc_archive();
drop function if exists private.ops_svc_guard();
drop function if exists private.svc_new_count(jsonb, jsonb, int, int);
-- drop table if exists private.ops_svc_log;
