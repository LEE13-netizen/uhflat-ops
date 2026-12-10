-- 0053 되돌리기: 남의 방 저장 검사를 끄고 도우미 함수를 지운다. 청소표 이름 칸(profiles.clean_name)은 값 보존을 위해 남긴다
-- (칸까지 지우려면 마지막 줄 주석을 푼다 — 맞춰 둔 청소표 이름이 사라진다).
drop trigger if exists ops_docs_svc_own on public.ops_docs;
drop function if exists private.ops_svc_own();
drop function if exists private.own_same(text, text);
drop function if exists private.own_split(text);
drop function if exists private.own_norm(text);
-- alter table public.profiles drop constraint if exists profiles_clean_name_len; alter table public.profiles drop column if exists clean_name;
