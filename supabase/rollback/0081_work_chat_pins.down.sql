-- 0081 되돌리기: 고정 함수 · 표 · 감사 등록 · 실시간 출판에서 뺌. 고정 줄은 사라진다(글 · 감사 기록은 그대로)
do $$ begin
  alter publication supabase_realtime drop table public.chat_pins;
exception when undefined_object then null; when others then raise notice '실시간 출판에서 빼지 못함: %', sqlerrm; end $$;
drop function if exists public.chat_pin(bigint, boolean);
delete from private.audit_tables where tbl = 'public.chat_pins';
drop table if exists public.chat_pins;
