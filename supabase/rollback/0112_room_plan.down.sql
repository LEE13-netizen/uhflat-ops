-- 0112 되돌리기: 정책 · 함수 · 감사 등록만 뺀다(올린 도면 자료와 호수별 배치는 그대로 남음). 뺀 뒤에는 같은 지점 직원 누구나 roomPlan 문서를 쓸 수 있으므로 화면(web/room-plan.js)을 먼저 되돌린다
drop policy if exists "ops roomplan insert" on public.ops_docs;
drop policy if exists "ops roomplan update" on public.ops_docs;
drop function if exists private.room_plan_ok(text);
delete from private.audit_cols where col = 'roomPlan';
