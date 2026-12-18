-- 0076 업무 채팅 3 되돌리기 → 0075 판. ring 칸 · 연결 값(ref_col · ref_id)은 남긴다
do $$ begin perform cron.unschedule('chat_ring_tick') where exists (select 1 from cron.job where jobname = 'chat_ring_tick');
exception when invalid_schema_name or undefined_table or undefined_function then null; end $$;
drop trigger if exists zz_biz_audit_upd on public.chat_msgs;
drop trigger if exists zz_biz_audit on public.chat_msgs;
create trigger zz_biz_audit after insert or update on public.chat_msgs for each row when (new.kind <> 'auto') execute function private.biz_audit_row();
drop function if exists public.chat_link(bigint, text, text);
drop function if exists public.chat_parse_edit(bigint, jsonb);
drop function if exists private.chat_ring_tick();
drop function if exists private.chat_push_ref(public.chat_msgs, boolean, text);
drop function if exists private.chat_dept_uids(text, text, text, boolean);
drop function if exists private.chat_ref_state(text, text, text);
drop function if exists private.chat_cfg_n(text, int);
delete from private.chat_cfg where k in ('ring1', 'ring2', 'ring1u', 'ring2u');
drop function if exists public.chat_need();
drop function if exists public.chat_ref_status(bigint[]);
delete from private.chat_cfg where k in ('need_min', 'need_head_min', 'need_hours');
-- chat_parse_ok는 0075 판(need 없음)으로: 0075_work_chat_auto.sql의 chat_parse_ok 부분을 다시 실행한다
