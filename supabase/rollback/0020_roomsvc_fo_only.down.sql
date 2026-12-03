-- 0020 되돌리기: 프론트 전용 칸 검사만 지운다(0018·0019 규칙과 데이터는 그대로)
drop trigger if exists ops_docs_svc_fo on public.ops_docs;
drop function if exists private.ops_svc_fo_only();
