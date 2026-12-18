-- 0078 되돌리기. 추가 사전 표(chat_dict)는 값 보존을 위해 남긴다(지우려면 drop table public.chat_dict 따로)
do $$ begin perform cron.unschedule('chat_day_tick') where exists (select 1 from cron.job where jobname = 'chat_day_tick');
exception when invalid_schema_name or undefined_table or undefined_function then null; end $$;
drop function if exists private.chat_day_tick();
drop function if exists public.chat_dict_add(text, text, text);
drop function if exists public.chat_dict_remove(bigint);
drop function if exists public.chat_dict_preview(text);
drop function if exists private.chat_dict_who();
-- chat_parse_ok · chat_after_insert는 0076 · 0075 판으로: 각 파일의 그 함수 부분을 다시 실행한다
