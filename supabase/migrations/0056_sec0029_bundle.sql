-- DB 규칙 0029 = 서버 보안 묶음 (파일 번호 0056: 0052 · 0053 · 0055 뒤에 돌아야 0052의 audit_viewer를 덮어쓰지 않는다)
-- 근거: 대표 결정(2026-12-10, Ops 3기 전달) "163가 164 가"
--   163 = 가: 서버 보안 규칙 0029를 지금 만든다(시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림)
--   164 = 가: 관리(MG) 부서장의 감사 로그 범위를 결정 139대로 "자기 부서만"으로
-- 묶음(재점검 2026-12-09 감사 묶음 A — 상세는 비공개 보관, 여기에는 고친 내용만):
--   1) ERR-091 기록의 모음 · 번호 · 지점은 고칠 때 바꿀 수 없다(public.ops_docs). 직접 저장 · ops_patch · ops_merge · ops_merge_if 모두
--      security invoker라 같은 표 트리거를 지난다 → 트리거 하나로 모든 경로. 서버 함수(service_role · auth.uid() 없음)는 검사하지 않음(0030과 같음).
--      OWNER도 막는다(화면에 모음 · 번호를 바꾸는 기능이 없음). 이 트리거 덕에 0018 · 0021 · 0027 · 0031 등의 new.col 검사가 old.col에도 맞게 된다.
--   2) ERR-092 서버에서 막지 않던 쓰기(감사 기준 "기능별 권한" 표 기준)
--      · manualStays(직접 추가한 예약): 넣기 · 고치기 · 지우기 = 프론트 · 관리 · OWNER (0018 property · roomDays · stayIndex와 같은 등급)
--      · ooo(판매 중지): 넣기 · 고치기 = 시설 · 관리 · OWNER (지우기는 0009대로 OWNER만)
--      · roomNotes(객실 비고): 부서 칸(FO · HK · FM)은 자기 부서 칸만 고친다(화면 saveNote와 같음)
--      그대로: property · roomDays · stayIndex(0018), roomSvc 프론트 칸(0021), 설정 · 직원(0018), 템플릿(0027), 린넨 기준표(0031)
--   3) ERR-104(164) 관리 부서장 = 자기 부서(MG) 기록만
--      · 원인: 0025 private.ops_actor()는 OWNER가 아닌 관리 계정을 dept = 'FO'로 돌려준다 → 0052 audit_viewer가 관리 부서장을 프론트 범위로 봄
--      · audit_viewer: 부서장 범위를 실제 소속 부서 코드로(프론트 부서장 = 전체 그대로, 키핑 · 시설 그대로, 관리 부서장 = MG 줄만)
--      · biz_audit 기록 때 관리 직원(개인 · OWNER 아님)의 줄에 부서 'MG'를 더한다(지금은 'FO'로만 붙어 관리 부서장이 못 봄). 기존 줄은 바꾸지 않음
--      · 되돌리기(결정 35 "그 부서 부서장")도 같은 원인: 관리 부서장이 프론트 직원 기록을, 프론트 부서장이 관리 직원 기록을 되돌릴 수 있었음 →
--        부서장은 기록한 사람의 실제 소속 부서가 자기 부서일 때만(본인 · OWNER 그대로)
-- 표 구조 · 데이터는 바꾸지 않는다(트리거 · 함수만). 되돌리기: supabase/rollback/0056_sec0029_bundle.down.sql

-- 0) 실제 소속 부서 코드 ---------------------------------------------------------------
--    개인 계정 = profiles.dept_id의 부서 코드(OWNER 포함 그대로), 공용 계정(스위치 켜짐) = app_metadata.dept
create or replace function private.dept_code_of(p_uid uuid)
returns text language sql stable security definer set search_path = '' as $f$
  select dp.code from public.profiles pr join public.departments dp on dp.id = pr.dept_id
   where pr.user_id = p_uid and pr.active
$f$;
revoke execute on function private.dept_code_of(uuid) from public, anon, authenticated;

create or replace function private.ops_real_dept()
returns text language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  if a is null then return null; end if;
  if a ->> 'kind' = 'personal' then return private.dept_code_of(auth.uid()); end if;
  return auth.jwt() -> 'app_metadata' ->> 'dept';
end $f$;
revoke execute on function private.ops_real_dept() from public, anon;
grant execute on function private.ops_real_dept() to authenticated;

-- 1) ERR-091 모음 · 번호 · 지점 잠금 --------------------------------------------------
create or replace function private.ops_key_lock()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if auth.uid() is null then return new; end if;                  -- 서버 함수(service_role)
  if new.col is distinct from old.col or new.id is distinct from old.id or new.branch_id is distinct from old.branch_id then
    raise exception '기록의 모음 · 번호 · 지점은 바꿀 수 없습니다' using errcode = '42501';
  end if;
  return new;
end $f$;
revoke execute on function private.ops_key_lock() from public, anon, authenticated;
drop trigger if exists aa_ops_docs_key_lock on public.ops_docs;   -- 이름 aa_: 같은 때의 다른 트리거보다 먼저(이름순)
create trigger aa_ops_docs_key_lock before update on public.ops_docs
  for each row execute function private.ops_key_lock();

-- 2) ERR-092 프론트 · 시설 전용 모음 · 부서 칸 ----------------------------------------
create or replace function private.ops_col_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb; c text; rd text; k text; bad text[] := '{}';
begin
  if auth.uid() is null then return case when tg_op = 'DELETE' then old else new end; end if;   -- 서버 함수
  a := private.ops_actor();
  if a is null or coalesce((a ->> 'owner')::boolean, false) then   -- 허용 계정이 아니면 RLS가 막음 · OWNER 모두 허용
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  c := case when tg_op = 'DELETE' then old.col else new.col end;
  if c = 'manualStays' then
    if a ->> 'dept' <> 'FO' then                                  -- 0018과 같음: OWNER 아닌 관리 계정도 FO
      raise exception '직접 추가한 예약은 프론트 · 관리 · SYSTEM OWNER만 넣고 지울 수 있습니다' using errcode = '42501';
    end if;
  elsif c = 'ooo' then
    rd := private.ops_real_dept();
    if coalesce(rd, '') not in ('FM', 'MG') then
      raise exception '판매 중지는 시설 · 관리 · SYSTEM OWNER만 지정하고 풀 수 있습니다' using errcode = '42501';
    end if;
  elsif c = 'roomNotes' and tg_op <> 'DELETE' then
    for k in select unnest(array['FO', 'HK', 'FM']) loop
      if (case when tg_op = 'UPDATE' then (new.data -> k) is distinct from (old.data -> k)
               else coalesce(new.data -> k, 'null'::jsonb) <> 'null'::jsonb end)
         and k <> a ->> 'dept' then
        bad := bad || k;
      end if;
    end loop;
    if cardinality(bad) > 0 then
      raise exception '다른 부서(%)의 객실 비고는 고칠 수 없습니다', array_to_string(bad, '·') using errcode = '42501';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $f$;
revoke execute on function private.ops_col_guard() from public, anon, authenticated;
drop trigger if exists ops_docs_col_guard on public.ops_docs;
create trigger ops_docs_col_guard before insert or update or delete on public.ops_docs
  for each row execute function private.ops_col_guard();

-- 3) ERR-104(164) 관리 부서장 = 자기 부서 ---------------------------------------------
-- 3-1 기록 때 관리 직원 줄에 'MG'를 더한다(biz_audit에 넣기 직전, 0039 트리거 함수는 그대로)
create or replace function private.biz_audit_mg_tag()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if new.actor_kind = 'personal' and new.actor_uid is not null and coalesce(new.actor_grade, '') <> 'owner'
     and private.dept_code_of(new.actor_uid) = 'MG' and not (new.depts @> array['MG']) then
    new.depts := new.depts || array['MG'];
  end if;
  return new;
end $f$;
revoke execute on function private.biz_audit_mg_tag() from public, anon, authenticated;
drop trigger if exists biz_audit_mg_tag on private.biz_audit;
create trigger biz_audit_mg_tag before insert on private.biz_audit
  for each row execute function private.biz_audit_mg_tag();

-- 3-2 보는 사람(0052 판에서 부서장 범위만 실제 소속으로)
create or replace function private.audit_viewer()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); rd text;
begin
  if a is null or a ->> 'kind' <> 'personal' then
    raise exception '감사 기록은 개인 계정(OWNER · 부서장)만 볼 수 있습니다' using errcode = '42501';
  end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false)) then   -- 0052 책임 매니저(lead)만으로는 못 봄
    raise exception '감사 기록은 OWNER · 부서장만 볼 수 있습니다' using errcode = '42501';
  end if;
  rd := coalesce(private.dept_code_of(auth.uid()), a ->> 'dept');  -- 0029: 실제 소속(관리 부서장 = MG)
  return a || jsonb_build_object('all', coalesce((a ->> 'owner')::boolean, false)
                                        or (coalesce((a ->> 'head')::boolean, false) and rd = 'FO'),   -- 프론트 부서장 = 전체(0048)
                                 'dept', case when coalesce((a ->> 'owner')::boolean, false) then a ->> 'dept' else rd end,
                                 'branch', private.fb_branch());
end $f$;
revoke execute on function private.audit_viewer() from public, anon;
grant execute on function private.audit_viewer() to authenticated;

-- 3-3 되돌리기 권한(0039 판에서 부서장 줄만): 부서장은 기록한 사람의 실제 소속이 자기 부서일 때만
create or replace function private.audit_get_for_undo(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); r private.biz_audit; rd text;
begin
  if a is null or a ->> 'kind' <> 'personal' then
    raise exception '되돌리기는 개인 계정으로만 할 수 있습니다(공용 계정 기록은 부서장에게 요청하세요)' using errcode = '42501';
  end if;
  select * into r from private.biz_audit where id = p_id and branch_id = private.fb_branch();
  if not found then raise exception '기록을 찾을 수 없습니다(1년이 지나 지워졌을 수 있습니다)' using errcode = 'P0002'; end if;
  rd := coalesce(private.dept_code_of(auth.uid()), a ->> 'dept');
  if not (coalesce((a ->> 'owner')::boolean, false)
          or (r.actor_uid = auth.uid() and r.actor_kind = 'personal')
          or (coalesce((a ->> 'head')::boolean, false) and r.actor_dept = a ->> 'dept'
              and coalesce(case when r.actor_kind = 'personal' then private.dept_code_of(r.actor_uid) end, r.actor_dept) = rd)) then   -- 0029
    raise exception '다른 직원이 한 일은 그 부서 부서장이나 OWNER에게 되돌려 달라고 요청하세요' using errcode = '42501';
  end if;
  return to_jsonb(r) || jsonb_build_object(
    'masks', to_jsonb(coalesce((select c.masks from private.audit_cols c where c.col = r.col), (select t.masks from private.audit_tables t where t.tbl = r.tbl), '{}')),
    'append_only', coalesce((select c.append_only from private.audit_cols c where c.col = r.col), false));
end $f$;
revoke execute on function private.audit_get_for_undo(bigint) from public, anon;
grant execute on function private.audit_get_for_undo(bigint) to authenticated;
