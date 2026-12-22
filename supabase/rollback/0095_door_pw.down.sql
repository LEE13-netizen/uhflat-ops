-- 0095 되돌리기: 함수를 지운다. 표(private.door_pw)는 지우지 않는다(넣은 비번 · 기록 보존 — 다시 0095를 올리면 그대로 쓰임).
-- 표까지 지우려면 대표 승인 뒤 따로: drop table private.door_pw;
drop function if exists public.door_pw_bulk(jsonb);
drop function if exists public.door_pw_set(text, text);
drop function if exists public.door_pw_list();
drop function if exists public.door_pw_can();
drop function if exists private.door_norm(text);
drop function if exists private.door_put(jsonb, text, text);
drop function if exists private.door_note(jsonb, text, jsonb, text);
drop function if exists private.door_write(jsonb, text, text);
drop function if exists private.door_room_ok(jsonb, text);
drop function if exists private.door_who();
