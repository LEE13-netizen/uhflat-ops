-- 0087 되돌리기: 공지 표 · 함수를 지운다(공지 · 확인 기록도 함께 지워짐 — 운영에서는 백업 뒤에만)
do $$ begin alter publication supabase_realtime drop table public.notices; exception when others then null; end $$;
drop function if exists public.notice_reads_of(bigint);
drop function if exists public.notice_list(boolean);
drop function if exists public.notice_ack(bigint);
drop function if exists public.notice_off(bigint);
drop function if exists public.notice_put(bigint, text, text, text, date, date, bigint);
drop function if exists private.notice_can(text, text, boolean, uuid, jsonb);
drop function if exists private.notice_me();
drop table if exists public.notice_reads;
drop table if exists public.notices;
