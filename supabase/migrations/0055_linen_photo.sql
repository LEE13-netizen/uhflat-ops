-- 0055 폐수건(폐기) 사진 1장 — 0049 업무 사진 저장 칸(work-photos)을 같이 쓴다
--   근거: CLAUDE.md "DB 규칙 0042 = 린넨 장부(폐기 · 회수 · 세탁) · 폐수건 사진"(질문 38 = 가 — 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업 · 직전 대표 알림)
--         + 결정 41 = 가(사진은 폐수건 증빙만) · 84 = 다(모든 사진 1년) · 51 = 가(사진 선택, 없으면 "사진 없음") · 55 = 가(0042는 장부 먼저, 사진은 뒤)
--         + Ops 3기 2026-12-09 "폐기 사진 = 가": 새 버킷을 만들지 않고 0049 work-photos를 같이 씀(원칙 4 한 벌), 번호 = 0055
--   설계: docs/키핑-린넨세탁-고도화-설계.md 2장 · 7장(사진)
-- 바꾸는 것(0049 위에 경로 하나만 더함 — 업무 완료 사진 t/ · 분실물 사진 l/ 규칙은 그대로)
--   1) 파일 이름: <지점>/d/<폐기 기록 id(uuid)>.jpg   (폐기 기입마다 1장, 덮어쓰기 없음)
--   2) 올리기: 그 폐기를 적은 본인(linen_log.by_uid = 나) · 취소되지 않은 기입만
--   3) 읽기: 폐기 목록을 볼 수 있는 사람(0042 private.linen_read_all — 키핑 부서장 · 책임 · OWNER · 확인하는 사람 · 상세 등급) + 적은 본인.
--      t/ · l/ 사진의 읽기는 0049 그대로(같은 지점 로그인 직원).
--   4) 지우기 · 1년 차단 · 목록: 0049 그대로(올린 사람 24시간 안 · 부서장 · OWNER, 365일 지나면 읽기 막힘 · 로그인 때 지움)
-- 손님 정보 없음(사진 안내 문구: 손님 얼굴 · 문서 · 도어락 화면이 찍히지 않게 — 화면에서). 감사 기록: 사진 올리기 · 지우기는 화면이 폐기 장부에 남기지 않는다(0049와 같음 — 저장 칸 동작)
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0055_linen_photo.down.sql(0049 판으로)

-- 1) 이름 모양: d/<uuid> 더함 ------------------------------------------------------------
create or replace function private.work_photo_mine(p_name text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select p_name ~ '^[A-Za-z0-9_-]{1,40}/(t/[a-z0-9]{6,40}-[1-3]|l/[a-z0-9]{6,40}|d/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jpg$'
     and split_part(p_name, '/', 1) = (select private.fb_branch())
$f$;

-- 2) 올리기: d/ = 그 폐기를 적은 본인 · 취소 안 된 기입(0049의 변수 ref → rid: linen_log.ref 칸과 이름이 겹쳐서)
create or replace function private.work_photo_put_ok(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor();
  k text := split_part(p_name, '/', 2);
  rid text := regexp_replace(split_part(p_name, '/', 3), '(-[1-3])?\.jpg$', '');
  d jsonb; top boolean;
begin
  if a is null then return false; end if;
  top := coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false)
         or a ->> 'dept' in ('FO', 'MG');
  if k = 't' then
    select x.data into d from public.ops_docs x where x.col = 'tasks' and x.id = rid and x.branch_id = (select private.fb_branch());
    if d is null or d ->> 'status' not in ('완료 대기', '완료') then return false; end if;
    return top or a ->> 'dept' in (d ->> 'toDept', d ->> 'fromDept');
  elsif k = 'l' then
    select x.data into d from public.ops_docs x where x.col = 'lostFound' and x.id = rid and x.branch_id = (select private.fb_branch());
    if d is null then return false; end if;
    return top or (d ->> 'uid' is not null and d ->> 'uid' = a ->> 'uid');
  elsif k = 'd' then
    return exists (select 1 from public.linen_log l
                    where l.id::text = rid and l.kind = 'discard' and l.branch_id = (select private.fb_branch()) and l.by_uid = auth.uid()
                      and not exists (select 1 from public.linen_log v where v.ref = l.id and v.kind = 'void'));
  end if;
  return false;
end $f$;

-- 3) 읽기: d/ = 폐기 목록을 볼 수 있는 사람 + 적은 본인 / 그 밖 = 0049 그대로 --------------------
create or replace function private.work_photo_read_ok(p_name text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select case when split_part(p_name, '/', 2) <> 'd' then true
    else exists (select 1 from public.linen_log l
                  where l.id::text = regexp_replace(split_part(p_name, '/', 3), '\.jpg$', '') and l.branch_id = (select private.fb_branch())
                    and (coalesce((select private.linen_read_all()), false) or l.by_uid = (select auth.uid()))) end
$f$;

revoke execute on function private.work_photo_mine(text), private.work_photo_put_ok(text), private.work_photo_read_ok(text) from public, anon;
grant execute on function private.work_photo_mine(text), private.work_photo_put_ok(text), private.work_photo_read_ok(text) to authenticated;

drop policy if exists "work photos read" on storage.objects;
create policy "work photos read" on storage.objects for select to authenticated
  using (bucket_id = 'work-photos' and private.work_photo_mine(name)
         and created_at > now() - interval '365 days'
         and (select private.ops_actor()) is not null
         and private.work_photo_read_ok(name)
         and storage.allow_any_operation(array['storage.object.get_authenticated', 'storage.object.info_authenticated',
               'object.get_authenticated_info', 'object.head_authenticated_info',
               'storage.object.list', 'storage.object.list_v2', 'storage.object.delete', 'storage.object.delete_many']));
