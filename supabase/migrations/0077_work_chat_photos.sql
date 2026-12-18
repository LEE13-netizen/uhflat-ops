-- 0077 업무 채팅 4 — 사진 여러 장(한 글에 최대 5장)
-- 근거(CLAUDE.md 2026-12-18 대표 결정 293 = 가 "사진도 여러 장", 설계 docs/업무채팅-웹푸시-설계메모.md 4-5):
--   · 0074 ~ 0076과 같은 승인 범위(결정 292 문구, Ops 10기 해석): 시험 DB 진행 · PR 합치기, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림.
--   · 저장 = 업무 사진 저장 칸(0049 work-photos)을 같이 쓴다. 경로 <지점>/c/<글 번호>-<1~5>.jpg. 1년 보관(84 = 다 · 292와 같음).
--   · 보기 = 채팅을 보는 사람 전원(같은 지점 로그인 직원, 공용 PIN 포함). 지우기 = 올린 사람 24시간 안 · 부서장 · OWNER(결정 112와 같음), 1년 지난 것은 누구나(로그인 때 정리 — 0049와 같은 한계).
--   · 올리기 = 그 글을 쓴 사람(개인 계정)만 · 글이 지워지지 않았고 쓴 지 1시간 안.
-- 바꾸는 것
-- 1) storage.objects 정책 4개(이 경로만): chat photos insert · read · purge list · delete
-- 2) public.chat_photo_set(글 번호, 경로[]) — 글 쓴 사람이 올린 뒤 글에 사진 경로를 적음(저장 칸에 실제로 있는 것만, 최대 5, 같은 글 경로만)
-- 그대로인 것: 0049 업무 사진 정책 · 함수 · 파일, 0038 고장 신고 사진.
-- 되돌리기: supabase/rollback/0077_work_chat_photos.down.sql. 시험: tools/qa/sql/0077-work-chat-photos-local-test.sql

create or replace function private.chat_photo_mine(p_name text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select p_name ~ '^[A-Za-z0-9_-]{1,40}/c/[0-9]{1,18}-[1-5]\.jpg$'
     and split_part(p_name, '/', 1) = (select private.fb_branch())
$f$;
create or replace function private.chat_photo_msg(p_name text)
returns bigint language sql immutable set search_path = '' as $f$
  select case when p_name ~ '^[^/]+/c/[0-9]{1,18}-[1-5]\.jpg$' then split_part(split_part(p_name, '/', 3), '-', 1)::bigint end   -- 다른 경로(업무 사진 등)에서 오류 내지 않음
$f$;
create or replace function private.chat_photo_put_ok(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); m record;
begin
  if a is null or a ->> 'kind' <> 'personal' or not private.chat_photo_mine(p_name) then return false; end if;
  select x.uid, x.at, x.deleted_at, x.kind into m from public.chat_msgs x
   where x.id = private.chat_photo_msg(p_name) and x.branch_id = (select private.fb_branch());
  if not found then return false; end if;
  return m.kind = 'user' and m.deleted_at is null and m.uid::text = a ->> 'uid' and m.at > now() - interval '1 hour';
end $f$;
revoke execute on function private.chat_photo_mine(text), private.chat_photo_msg(text), private.chat_photo_put_ok(text) from public, anon;
grant execute on function private.chat_photo_mine(text), private.chat_photo_msg(text), private.chat_photo_put_ok(text) to authenticated;

drop policy if exists "chat photos insert" on storage.objects;
drop policy if exists "chat photos read" on storage.objects;
drop policy if exists "chat photos purge list" on storage.objects;
drop policy if exists "chat photos delete" on storage.objects;
create policy "chat photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'work-photos' and private.chat_photo_mine(name) and private.chat_photo_put_ok(name));
create policy "chat photos read" on storage.objects for select to authenticated
  using (bucket_id = 'work-photos' and private.chat_photo_mine(name)
         and created_at > now() - interval '365 days'
         and (select private.ops_actor()) is not null
         and storage.allow_any_operation(array['storage.object.get_authenticated', 'storage.object.info_authenticated',
               'object.get_authenticated_info', 'object.head_authenticated_info',
               'storage.object.list', 'storage.object.list_v2', 'storage.object.delete', 'storage.object.delete_many']));
create policy "chat photos purge list" on storage.objects for select to authenticated
  using (bucket_id = 'work-photos' and private.chat_photo_mine(name)
         and created_at <= now() - interval '365 days'
         and (select private.ops_actor()) is not null
         and storage.allow_any_operation(array['storage.object.list', 'storage.object.list_v2', 'storage.object.delete', 'storage.object.delete_many']));
create policy "chat photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'work-photos' and private.chat_photo_mine(name)
         and (select private.ops_actor()) is not null
         and (created_at <= now() - interval '365 days' or private.work_photo_deleter(owner_id, created_at)));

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
