-- 0027 되돌리기: 템플릿(tpl · tplVar) 읽기 · 쓰기 제한과 이력 보호를 없앤다(0026까지의 상태)
-- 템플릿 문서 자체는 지우지 않는다. 되돌린 뒤에는 같은 지점 계정이면 누구나 읽고 쓸 수 있다(화면에서만 막음)
drop trigger if exists ops_docs_tpl_guard on public.ops_docs;
drop policy if exists "ops tpl read" on public.ops_docs;
drop policy if exists "ops tpl insert" on public.ops_docs;
drop policy if exists "ops tpl update" on public.ops_docs;
drop function if exists private.tpl_guard();
drop function if exists private.tpl_read_ok();
drop function if exists private.tpl_edit_ok();
