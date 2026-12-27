-- 0110 되돌리기: 정책 · 함수만 뺀다(적어 둔 자료는 그대로). 뺀 뒤에는 같은 지점 직원 누구나 「오늘 가능」 문서를 쓸 수 있다(0110 전과 같음)
drop policy if exists "ops avail insert" on public.ops_docs;
drop policy if exists "ops avail update" on public.ops_docs;
drop function if exists private.avail_ok(text);
