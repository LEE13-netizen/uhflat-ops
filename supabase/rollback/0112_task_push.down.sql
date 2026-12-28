-- 0112 되돌리기: 트리거와 함수만 뺀다(업무 · 불출 자료 그대로). 뺀 뒤에는 채팅에서 생긴 일만 휴대폰에 울린다(0112 전과 같음)
drop trigger if exists zy_task_push_new on public.ops_docs;
drop trigger if exists zy_task_push_end on public.ops_docs;
drop function if exists private.task_push();
drop function if exists private.task_push_put(text, uuid[], text, text, text, text, text, boolean, text);
drop function if exists private.task_push_place(jsonb);
