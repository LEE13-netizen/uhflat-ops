-- 0030 되돌리기: 야간 검수 공용 기록 표(na_docs)와 규칙을 없앤다(0029까지의 상태)
-- 주의: 표를 지우므로 서버에 쌓인 팀 칸 맞춤 · 기입자 연결표 · 라운지 글이 사라진다.
--       되돌리기 전에 내보낸다: create table private.backup_na_docs_0030 as select * from public.na_docs;
-- 화면(na/na-store.js)은 표가 없으면 저장이 실패한다 → 화면도 함께 되돌린다(이전 판 = 이 기기 저장)
do $$ begin
  alter publication supabase_realtime drop table public.na_docs;
exception when undefined_object or undefined_table then null; end $$;
drop table if exists public.na_docs;
drop function if exists private.na_guard();
drop function if exists private.na_lounge_cascade();
drop function if exists private.na_admin();
drop function if exists private.na_lounge_ok();
