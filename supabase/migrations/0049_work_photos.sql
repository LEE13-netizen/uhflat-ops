-- 0049 업무 사진 1장
--   (2026-12-09 대표 결정 106 = 가 "업무 완료 · 시설 조치 완료 · 분실물 등록 단추에 사진 1장 선택, 1년 보관" — 0049 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표 알림)
--   (2026-12-09 대표 결정 111 = 가 "분실물 사진 = 분실물 기록을 볼 수 있는 사람 모두" · 112 = 가 "1년 전 지우기 = 올린 사람 24시간 안 + 부서장 · OWNER 언제나, 지운 것은 감사 로그" · 113 = 가 "고장 신고 사진(0038) 보는 사람은 그대로")
--
-- 왜: 완료할 때 · 분실물을 등록할 때 사진 1장을 붙인다(선택 — 안 붙여도 완료 · 등록된다). 고장 신고 사진(0038 · 0044)과 같은 방식.
-- 만드는 것
--   1) 비공개 저장 칸(Storage 버킷) work-photos: JPEG만 · 1MB 이하
--      파일 이름  완료 사진   = <지점>/t/<업무 id>-<1~3>.jpg  (완료 1번에 1장 · 반려 뒤 다시 완료하면 새 1장 · 업무당 3장까지, 덮어쓰기 없음)
--                 분실물 사진 = <지점>/l/<분실물 id>.jpg       (분실물마다 1장)
--   2) 서버 규칙(storage.objects 정책 — 이 버킷만)
--      - 올리기: 완료 사진 = 같은 지점의 "완료 대기 · 완료" 업무 + (맡은 부서 · 요청 부서 · 프론트 · 관리 · 부서장 · 책임 매니저 · SYSTEM OWNER)
--                분실물 사진 = 같은 지점의 분실물 기록 + (등록한 사람 · 프론트 · 관리 · 부서장 · 책임 매니저 · SYSTEM OWNER)
--      - 읽기(내려받기 · 정보): 올린 지 365일 안 + 같은 지점의 로그인한 직원(= 그 업무 · 분실물 기록을 볼 수 있는 사람, 결정 111). 서명 주소(sign) 만들기는 허용하지 않는다
--      - 목록: 위 읽기 대상 + (지울 대상을 찾기 위해) 365일 지난 같은 지점 파일
--      - 지우기: 365일 지난 같은 지점 파일은 로그인한 직원 누구나(화면이 로그인 때 하루 1번) · 그 전에는 올린 사람(24시간 안) · 부서장 · SYSTEM OWNER(결정 112)
--        지운 것은 화면이 업무 이력(taskEvents "사진 삭제") · 분실물 기록(photoDel)에 남기고, 그 줄이 감사 기록(0039)에 들어간다
--      - 고치기 · 옮기기: 없음(정책을 두지 않음)
-- 한계(0038과 같음): 서버가 보증하는 것은 "1년에 읽기 차단"이다. 파일은 그 뒤 누군가 로그인할 때 지워진다.
--   분실물 기록의 "등록한 사람"(data.uid)은 화면이 적는 값이다(서버가 강제하지 않음 — 0029 대상). 그래서 올리기는 같은 지점 · 그 기록이 있음까지가 서버 보증이다.
-- 건드리지 않는 것: fault-photos(0038 · 0044)의 저장 칸 · 정책 · 함수 · 파일, public 표, 기존 규칙
-- 되돌리기: supabase/rollback/0049_work_photos.down.sql

-- 1) 저장 칸 --------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('work-photos', 'work-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

-- 2) 판정 함수 ------------------------------------------------------------------------
-- 이름이 "<내 지점>/t/<업무 id>-<1~3>.jpg" 또는 "<내 지점>/l/<분실물 id>.jpg" 모양인가
create or replace function private.work_photo_mine(p_name text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select p_name ~ '^[A-Za-z0-9_-]{1,40}/(t/[a-z0-9]{6,40}-[1-3]|l/[a-z0-9]{6,40})\.jpg$'
     and split_part(p_name, '/', 1) = (select private.fb_branch())
$f$;

-- 올릴 수 있는가
create or replace function private.work_photo_put_ok(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor();
  k text := split_part(p_name, '/', 2);
  ref text := regexp_replace(split_part(p_name, '/', 3), '(-[1-3])?\.jpg$', '');
  d jsonb; top boolean;
begin
  if a is null then return false; end if;
  top := coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false)
         or a ->> 'dept' in ('FO', 'MG');
  if k = 't' then
    select x.data into d from public.ops_docs x where x.col = 'tasks' and x.id = ref and x.branch_id = (select private.fb_branch());
    if d is null or d ->> 'status' not in ('완료 대기', '완료') then return false; end if;
    return top or a ->> 'dept' in (d ->> 'toDept', d ->> 'fromDept');
  elsif k = 'l' then
    select x.data into d from public.ops_docs x where x.col = 'lostFound' and x.id = ref and x.branch_id = (select private.fb_branch());
    if d is null then return false; end if;
    return top or (d ->> 'uid' is not null and d ->> 'uid' = a ->> 'uid');
  end if;
  return false;
end $f$;

-- 1년 전에 지울 사람(결정 112): 올린 사람은 올린 지 24시간 안 · 부서장 · SYSTEM OWNER는 언제나
create or replace function private.work_photo_deleter(p_owner text, p_created timestamptz)
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor();
begin
  if a is null then return false; end if;
  if coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false) then return true; end if;
  return p_owner is not null and p_owner = a ->> 'uid' and p_created > now() - interval '24 hours';
end $f$;

revoke execute on function private.work_photo_mine(text), private.work_photo_put_ok(text), private.work_photo_deleter(text, timestamptz) from public, anon;
grant execute on function private.work_photo_mine(text), private.work_photo_put_ok(text), private.work_photo_deleter(text, timestamptz) to authenticated;

-- 3) 정책(이 버킷만) --------------------------------------------------------------------
drop policy if exists "work photos insert" on storage.objects;
drop policy if exists "work photos read" on storage.objects;
drop policy if exists "work photos purge list" on storage.objects;
drop policy if exists "work photos delete" on storage.objects;

create policy "work photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'work-photos' and private.work_photo_mine(name) and private.work_photo_put_ok(name));

create policy "work photos read" on storage.objects for select to authenticated
  using (bucket_id = 'work-photos' and private.work_photo_mine(name)
         and created_at > now() - interval '365 days'
         and (select private.ops_actor()) is not null
         and storage.allow_any_operation(array['storage.object.get_authenticated', 'storage.object.info_authenticated',
               'object.get_authenticated_info', 'object.head_authenticated_info',
               'storage.object.list', 'storage.object.list_v2', 'storage.object.delete', 'storage.object.delete_many']));

create policy "work photos purge list" on storage.objects for select to authenticated
  using (bucket_id = 'work-photos' and private.work_photo_mine(name)
         and created_at <= now() - interval '365 days'
         and (select private.ops_actor()) is not null
         and storage.allow_any_operation(array['storage.object.list', 'storage.object.list_v2', 'storage.object.delete', 'storage.object.delete_many']));

create policy "work photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'work-photos' and private.work_photo_mine(name)
         and (select private.ops_actor()) is not null
         and (created_at <= now() - interval '365 days' or private.work_photo_deleter(owner_id, created_at)));
