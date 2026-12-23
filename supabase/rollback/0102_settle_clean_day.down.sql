-- 0102 되돌리기: 청소 정산 자동 자료를 지운다(원본은 드라이브 청소표 — 다시 채울 수 있음). 화면은 읽기 함수가 없으면 저절로 예전 방식(OPS 완료 기록)으로 돈다.
--   감사 기록(0039 biz_audit)에 남은 줄은 지우지 않는다.
drop function if exists public.settle_clean_read(text);
drop function if exists public.settle_clean_put(jsonb);
drop function if exists public.settle_clean_list_put(jsonb);
delete from private.audit_tables where tbl = 'public.settle_clean_day';
drop table if exists public.settle_clean_day;
drop table if exists public.settle_clean_list;
