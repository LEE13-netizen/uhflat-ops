-- 0077 되돌리기(채팅 사진 정책 · 함수). 올린 파일 · 글의 photos 값은 남긴다
drop policy if exists "chat photos insert" on storage.objects;
drop policy if exists "chat photos read" on storage.objects;
drop policy if exists "chat photos purge list" on storage.objects;
drop policy if exists "chat photos delete" on storage.objects;
drop function if exists public.chat_photo_set(bigint, text[]);
drop function if exists private.chat_photo_put_ok(text);
drop function if exists private.chat_photo_msg(text);
drop function if exists private.chat_photo_mine(text);
