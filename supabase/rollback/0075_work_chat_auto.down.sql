-- 0075 업무 채팅 2 되돌리기 → 0074 판으로. 답장 · 자동 글 칸(reply_to · auto)은 남긴다(값 보존). Vault 'chat_fn_secret'은 남긴다
do $$ begin perform cron.unschedule('chat_out_tick') where exists (select 1 from cron.job where jobname = 'chat_out_tick');
exception when invalid_schema_name or undefined_table or undefined_function then null; end $$;
drop trigger if exists chat_from_audit on private.biz_audit;
drop trigger if exists chat_after_insert on public.chat_msgs;
drop trigger if exists zz_biz_audit on public.chat_msgs;
create trigger zz_biz_audit after insert or update on public.chat_msgs for each row execute function private.biz_audit_row();
drop function if exists private.chat_from_audit();
drop function if exists private.chat_after_insert();
drop function if exists private.chat_targets(public.chat_msgs);
drop function if exists private.chat_on_duty(text);
drop function if exists private.chat_out_tick();
drop function if exists private.chat_out_put(text, bigint, jsonb);
drop function if exists private.chat_out_send(bigint);
drop function if exists public.chat_fn_secret_ok(text);
drop function if exists private.chat_secret();
drop function if exists public.chat_cfg_init(text);
drop function if exists public.chat_ai_log(text, bigint, text, text, int, int, boolean, text);
drop function if exists public.chat_ai_today(text);
drop function if exists public.chat_ai_take(text, uuid, text, bigint);
drop function if exists public.chat_ai_done(bigint, text, int, int, boolean, text);
drop function if exists private.chat_cfg_n(text, int);
drop table if exists private.chat_auto_rules;
drop table if exists private.chat_out;
drop table if exists private.chat_ai_calls;
drop table if exists private.chat_cfg;
-- chat_send 0074 판(3인자)으로: 0074_work_chat.sql의 3) 보내기 부분을 다시 실행한다
drop function if exists public.chat_send(text, text, uuid[], bigint, jsonb);
drop function if exists private.chat_parse_ok(jsonb);
-- chat_purge 0074 판: 0074_work_chat.sql의 8) 부분을 다시 실행한다
