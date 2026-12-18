-- 0074 업무 채팅 되돌리기. 채팅 글 · 읽음 · 하루 정리가 모두 지워진다 — 운영에서는 먼저 백업(private.backup_before_0074_*)
do $$ begin perform cron.unschedule('chat_purge') where exists (select 1 from cron.job where jobname = 'chat_purge');
exception when invalid_schema_name or undefined_table or undefined_function then null; end $$;
do $$ begin alter publication supabase_realtime drop table public.chat_msgs;
exception when undefined_object or undefined_table then null; end $$;
delete from private.audit_tables where tbl = 'public.chat_msgs';
drop function if exists public.chat_send(text, text, uuid[]);
drop function if exists public.chat_read(bigint);
drop function if exists public.chat_delete(bigint);
drop function if exists private.chat_purge();
drop function if exists private.chat_rooms(text, text);
drop function if exists private.chat_bld(text[], uuid);
drop function if exists private.chat_depts(text);
drop table if exists public.chat_reads;
drop table if exists public.chat_day;
drop table if exists public.chat_msgs;
