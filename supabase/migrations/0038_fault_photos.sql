-- 0038 고장 신고 사진 1장 (2026-12-07 대표 결정 ② "고장 신고 + 사진 1장 · 90일 뒤 자동 삭제", 0038 시험 DB 진행 · PR 합치기 승인 — 운영 적용은 합친 뒤 백업하고 적용 직전 대표 알림)
--
-- 왜: 키핑 · 시설 직원이 [문제 알리기]로 시설 수리 업무를 만들 때 사진 1장을 붙인다(선택). 업무 사진 보류는 이 경우에만 푼다.
-- 만드는 것
--   1) 비공개 저장 칸(Storage 버킷) fault-photos: JPEG만 · 1MB 이하. 파일 이름 = <지점>/<업무 id>.jpg (업무마다 1장, 덮어쓰기 없음)
--   2) 서버 규칙(storage.objects 정책 — 이 버킷만)
--      - 올리기: 로그인한 같은 지점 직원, 그 지점에 있는 "시설 수리 업무"의 id로만
--      - 읽기(내려받기 · 정보): 올린 지 90일 안 + (올린 사람 · 시설 부서 · 부서장 · 책임 매니저 · SYSTEM OWNER), 같은 지점만
--        → 90일이 지나면 올린 사람 · SYSTEM OWNER도 못 읽는다. 서명 주소(sign) 만들기는 허용하지 않는다(90일을 넘겨 열리는 주소가 생기지 않게)
--      - 목록: 위 읽기 대상 + (지울 대상을 찾기 위해) 90일 지난 같은 지점 파일 — 목록은 이름 · 시각만 보인다
--      - 지우기: 90일 지난 같은 지점 파일은 로그인한 직원 누구나(화면이 로그인 때 하루 1번 지운다), 90일 전 파일은 SYSTEM OWNER만
--      - 고치기 · 옮기기: 없음(정책을 두지 않음)
-- 한계(원칙 8): 서버가 보증하는 것은 "90일에 읽기 차단"이다. 파일 자체는 그 뒤 누군가 로그인할 때 지워진다(Storage 파일은 SQL로 지우면 안 되고 Storage API로 지워야 함 — Supabase 문서).
--   아무도 로그인하지 않으면 파일은 남지만 읽을 수 없다. 0028(예약자 정보 자동 삭제)에서 서버 예약 작업이 생기면 사진 삭제를 거기로 옮기는 것이 후보.
-- 건드리지 않는 것: 다른 버킷(지금 없음) · public 표 · 기존 규칙
-- 되돌리기: supabase/rollback/0038_fault_photos.down.sql (파일이 남아 있으면 먼저 Storage API로 비운다)

-- 1) 저장 칸 --------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fault-photos', 'fault-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

-- 2) 판정 함수 ------------------------------------------------------------------------
-- 이름이 "<내 지점>/<업무 id>.jpg" 모양인가
create or replace function private.fault_photo_mine(p_name text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select p_name ~ '^[A-Za-z0-9_-]{1,40}/[a-z0-9]{6,40}\.jpg$'
     and split_part(p_name, '/', 1) = (select private.fb_branch())
$f$;

-- 그 이름의 업무가 내 지점의 시설 수리 업무인가(올릴 때)
create or replace function private.fault_photo_task_ok(p_name text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select (select private.ops_actor()) is not null
     and exists (select 1 from public.ops_docs d
                  where d.col = 'tasks' and d.id = regexp_replace(split_part(p_name, '/', 2), '\.jpg$', '')
                    and d.branch_id = (select private.fb_branch())
                    and d.data ->> 'kind' = 'repair' and d.data ->> 'toDept' = 'FM')
$f$;

-- 읽을 사람: 올린 사람 · 시설 부서 · 부서장 · 책임 매니저 · SYSTEM OWNER
create or replace function private.fault_photo_reader(p_owner text)
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor();
begin
  if a is null then return false; end if;
  if coalesce((a ->> 'owner')::boolean, false) then return true; end if;
  if p_owner is not null and p_owner = a ->> 'uid' then return true; end if;
  if a ->> 'dept' = 'FM' then return true; end if;
  return coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false);
end $f$;

revoke execute on function private.fault_photo_mine(text), private.fault_photo_task_ok(text), private.fault_photo_reader(text) from public, anon;
grant execute on function private.fault_photo_mine(text), private.fault_photo_task_ok(text), private.fault_photo_reader(text) to authenticated;

-- 3) 정책(이 버킷만) --------------------------------------------------------------------
drop policy if exists "fault photos insert" on storage.objects;
drop policy if exists "fault photos read" on storage.objects;
drop policy if exists "fault photos purge list" on storage.objects;
drop policy if exists "fault photos delete" on storage.objects;

create policy "fault photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'fault-photos' and private.fault_photo_mine(name) and private.fault_photo_task_ok(name));

-- 90일 안: 읽을 사람만. 내려받기 · 정보 · 목록 · 지우기(SYSTEM OWNER가 90일 전 파일을 지울 때 조회가 필요)만 — 서명 주소 만들기는 빠진다
create policy "fault photos read" on storage.objects for select to authenticated
  using (bucket_id = 'fault-photos' and private.fault_photo_mine(name)
         and created_at > now() - interval '90 days'
         and private.fault_photo_reader(owner_id)
         and storage.allow_any_operation(array['storage.object.get_authenticated', 'storage.object.info_authenticated',
               'object.get_authenticated_info', 'object.head_authenticated_info',
               'storage.object.list', 'storage.object.list_v2', 'storage.object.delete', 'storage.object.delete_many']));

-- 90일 지남: 지울 대상을 찾고 지우는 작업에서만 보인다(내려받기는 누구도 안 됨)
create policy "fault photos purge list" on storage.objects for select to authenticated
  using (bucket_id = 'fault-photos' and private.fault_photo_mine(name)
         and created_at <= now() - interval '90 days'
         and (select private.ops_actor()) is not null
         and storage.allow_any_operation(array['storage.object.list', 'storage.object.list_v2', 'storage.object.delete', 'storage.object.delete_many']));

create policy "fault photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'fault-photos' and private.fault_photo_mine(name)
         and (select private.ops_actor()) is not null
         and ((select private.fb_owner()) or created_at <= now() - interval '90 days'));
