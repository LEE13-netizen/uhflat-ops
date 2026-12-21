-- 0094 업무 채팅 사진 — 한 글에 최대 20장(0077의 5장을 넓힘)
-- 근거(CLAUDE.md 2026-12-21 대표 결정 423 = 가, Ops 11기 전달, 대표 원문 "20장까진가능하게해야지"):
--   질문 423 가 = "20장까지 — 새 DB 규칙 1개(0077의 5장 제한 · 파일 이름 규칙 1~5 → 1~20) … '가'면 시험 DB 진행 · PR 합치기 승인,
--   운영 적용은 합친 뒤 백업 · 적용 직전 알림".
-- 바꾸는 것(0077 storage 정책 4개는 아래 함수를 부르므로 정책은 그대로 두어도 20장까지 따라온다)
-- 0) 표 제약 chat_msgs_photos_n(0074): cardinality(photos) <= 5 → <= 20
-- 1) private.chat_photo_mine(경로) · private.chat_photo_msg(경로): 경로 꼴 <지점>/c/<글 번호>-<1~20>.jpg (21 이상 · 0 · 01 같은 앞 0은 거절)
-- 2) public.chat_photo_set(글 번호, 경로[]): 한 글 최대 20장, 저장 순서 = 번호 순(1, 2, … 10 — 글자 순 1, 10, 2 아님)
-- 그대로인 것: 보는 사람 · 올리는 사람(글 쓴 본인 · 1시간 안) · 지우는 사람 · 1년 보관 · 파일 1MB · JPEG(0049 저장 칸) · 0049 업무 사진.
-- 되돌리기: supabase/rollback/0094_chat_photo_20.down.sql(0077 함수로 돌아감 — 이미 6장 넘게 붙은 글의 photos 값과 파일은 남지만,
--   6번 이상 파일은 0077 꼴에 안 맞아 보기 · 지우기 정책에서 빠진다).

alter table public.chat_msgs drop constraint if exists chat_msgs_photos_n;
alter table public.chat_msgs add constraint chat_msgs_photos_n check (cardinality(photos) <= 20);

create or replace function private.chat_photo_mine(p_name text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select p_name ~ '^[A-Za-z0-9_-]{1,40}/c/[0-9]{1,18}-([1-9]|1[0-9]|20)\.jpg$'
     and split_part(p_name, '/', 1) = (select private.fb_branch())
$f$;
create or replace function private.chat_photo_msg(p_name text)
returns bigint language sql immutable set search_path = '' as $f$
  select case when p_name ~ '^[^/]+/c/[0-9]{1,18}-([1-9]|1[0-9]|20)\.jpg$' then split_part(split_part(p_name, '/', 3), '-', 1)::bigint end   -- 다른 경로(업무 사진 등)에서 오류 내지 않음
$f$;

create or replace function public.chat_photo_set(p_id bigint, p_names text[])
returns text[] language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); me uuid := auth.uid(); br text; m record; ok text[];
begin
  if a is null or me is null or a ->> 'kind' <> 'personal' then raise exception '개인 계정만 사진을 올릴 수 있습니다' using errcode = '42501'; end if;
  select pr.branch_id into br from public.profiles pr where pr.user_id = me and pr.active;
  select * into m from public.chat_msgs x where x.id = p_id and x.branch_id = br for update;
  if not found or m.kind <> 'user' or m.deleted_at is not null then raise exception '없는 글입니다' using errcode = 'P0002'; end if;
  if m.uid is distinct from me then raise exception '글을 쓴 사람만 사진을 붙입니다' using errcode = '42501'; end if;
  if cardinality(coalesce(p_names, '{}')) > 20 then raise exception '사진은 한 글에 20장까지입니다' using errcode = '23514'; end if;
  select coalesce(array_agg(n order by substring(n from '-([0-9]+)\.jpg$')::int), '{}') into ok from (
    select distinct n from unnest(coalesce(p_names, '{}')) n
     where n ~ ('^' || br || '/c/' || p_id || '-([1-9]|1[0-9]|20)\.jpg$')
       and exists (select 1 from storage.objects o where o.bucket_id = 'work-photos' and o.name = n)) s;
  update public.chat_msgs set photos = ok where id = m.id;
  return ok;
end $f$;
revoke execute on function public.chat_photo_set(bigint, text[]) from public, anon;
grant execute on function public.chat_photo_set(bigint, text[]) to authenticated;
revoke execute on function private.chat_photo_mine(text), private.chat_photo_msg(text) from public, anon;
grant execute on function private.chat_photo_mine(text), private.chat_photo_msg(text) to authenticated;
