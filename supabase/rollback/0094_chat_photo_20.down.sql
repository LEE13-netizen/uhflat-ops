-- 0094 되돌리기: 0077의 함수 정의(5장 · 경로 1~5)로 돌아감. 정책 · 올린 파일 · 글의 photos 값은 그대로 둔다
-- 표 제약은 5장으로 되돌리므로, 6장 넘게 붙은 글이 있으면 제약 추가가 실패한다 — 그때는 되돌리기 전에 그 글 수를 Ops에 알린다(지우지 않음).
-- (6번 이상 파일은 0077 꼴에 안 맞아 보기 · 지우기 정책에서 빠진다 — 필요하면 되돌리기 전에 6장 넘는 글 수를 센다)

create or replace function private.chat_photo_mine(p_name text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select p_name ~ '^[A-Za-z0-9_-]{1,40}/c/[0-9]{1,18}-[1-5]\.jpg$'
     and split_part(p_name, '/', 1) = (select private.fb_branch())
$f$;
create or replace function private.chat_photo_msg(p_name text)
returns bigint language sql immutable set search_path = '' as $f$
  select case when p_name ~ '^[^/]+/c/[0-9]{1,18}-[1-5]\.jpg$' then split_part(split_part(p_name, '/', 3), '-', 1)::bigint end   -- 다른 경로(업무 사진 등)에서 오류 내지 않음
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
  if cardinality(coalesce(p_names, '{}')) > 5 then raise exception '사진은 한 글에 5장까지입니다' using errcode = '23514'; end if;
  select coalesce(array_agg(n order by n), '{}') into ok from (
    select distinct n from unnest(coalesce(p_names, '{}')) n
     where n ~ ('^' || br || '/c/' || p_id || '-[1-5]\.jpg$')
       and exists (select 1 from storage.objects o where o.bucket_id = 'work-photos' and o.name = n)) s;
  update public.chat_msgs set photos = ok where id = m.id;
  return ok;
end $f$;
revoke execute on function public.chat_photo_set(bigint, text[]) from public, anon;
grant execute on function public.chat_photo_set(bigint, text[]) to authenticated;
revoke execute on function private.chat_photo_mine(text), private.chat_photo_msg(text) from public, anon;
grant execute on function private.chat_photo_mine(text), private.chat_photo_msg(text) to authenticated;

alter table public.chat_msgs drop constraint if exists chat_msgs_photos_n;
alter table public.chat_msgs add constraint chat_msgs_photos_n check (cardinality(photos) <= 5);
