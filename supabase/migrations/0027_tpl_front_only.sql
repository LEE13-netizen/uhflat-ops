-- 0027 고객 응대 템플릿(노션 대체 1차): 서버가 프론트 전용으로 지킨다(2026-12-04)
-- 설계: docs/노션-대체-설계.md 2-6 · 2-8 · 2-13(대표 결정). 화면: js/app.js "템플릿"(tpSee · tpEdit · tpDel), 시험 흉내: tools/qa/guard-shim.js
--
-- 바꾸는 것(모음 tpl = 템플릿, tplVar = 공통 값. 다른 모음은 그대로)
-- 1) 읽기: 프론트 · 관리 화면 계정과 SYSTEM OWNER만. 키핑 · 시설 계정에는 서버가 내려 주지 않는다(화면에서 가리는 것만이 아님)
--    = private.ops_actor()의 dept가 'FO'(관리 부서 일반 · 부서장 계정과 예전 MN 계정도 서버에서는 'FO') 또는 SYSTEM OWNER
--    → 화면 tpAcct(OPS.Auth.dept가 FO · MG · MN 또는 owner)와 같다
-- 2) 넣기 · 고치기: 프론트 부서장 + SYSTEM OWNER만(책임 매니저 · 일반 매니저 · 공용 부서 계정은 안 됨)
--    프론트 부서장 = 개인 계정 · dept_admin · 실제 소속 부서 코드가 FO(또는 예전 MN = 화면에서 프론트로 보임)
--    ※ ops_actor()의 dept만 보면 관리 부서(MG) 부서장도 'FO'로 나와 통과하므로, 실제 부서 코드(departments.code)로 확인한다
--      (화면에서 관리 부서 부서장은 MN 화면이고 tpEdit = false → 같다)
-- 3) 지우기: 바꾸지 않음. 0009 "ops guard delete"가 이미 SYSTEM OWNER만 허용(직접 추가 예약 manualStays 제외)
-- 4) 고친 이력(edits) 보호(저장 직전 검사 · SYSTEM OWNER 포함 모두):
--    · 새로 넣을 때 이력은 빈 목록으로 시작(지어낸 이력을 넣지 못함)
--    · 고칠 때 이력은 "맨 앞에 1개 추가(10개를 넘으면 오래된 것이 빠짐)" 또는 "그대로"만. 고치거나 지우기 금지
--    · 맨 앞에 추가된 1개는 서버가 고치기 전 내용으로 다시 채운다(화면이 보낸 값을 믿지 않음)
--    · 내용(템플릿: 제목 · 분류 · 본문 / 공통 값: 값 · 확인됨)을 바꾸면서 이력을 남기지 않는 저장은 막는다
--    · 작성자(uid · 개인 계정이면 이름 by)는 로그인 계정으로 채운다(ERR-002와 같은 원칙)
-- 되돌리기: supabase/rollback/0027_tpl_front_only.down.sql

-- 1) · 2) 누구인가 ------------------------------------------------------------------
create or replace function private.tpl_read_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor();
begin
  return a is not null and (coalesce((a ->> 'owner')::boolean, false) or a ->> 'dept' = 'FO');
end $f$;

create or replace function private.tpl_edit_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor();
begin
  if a is null then return false; end if;
  if coalesce((a ->> 'owner')::boolean, false) then return true; end if;
  return a ->> 'kind' = 'personal' and coalesce((a ->> 'head')::boolean, false)
     and exists (select 1 from public.departments d where d.id::text = a ->> 'dept_id' and d.code in ('FO', 'MN'));
end $f$;
revoke execute on function private.tpl_read_ok(), private.tpl_edit_ok() from public, anon;
grant execute on function private.tpl_read_ok(), private.tpl_edit_ok() to authenticated;

-- restrictive: 기존 허용 정책(같은 지점 · 부서 계정)과 AND로 걸린다. 다른 모음에는 영향 없음
drop policy if exists "ops tpl read" on public.ops_docs;
drop policy if exists "ops tpl insert" on public.ops_docs;
drop policy if exists "ops tpl update" on public.ops_docs;
create policy "ops tpl read" on public.ops_docs as restrictive for select to authenticated
  using (col not in ('tpl', 'tplVar') or (select private.tpl_read_ok()));
create policy "ops tpl insert" on public.ops_docs as restrictive for insert to authenticated
  with check (col not in ('tpl', 'tplVar') or (select private.tpl_edit_ok()));
create policy "ops tpl update" on public.ops_docs as restrictive for update to authenticated
  using (col not in ('tpl', 'tplVar') or (select private.tpl_edit_ok()))
  with check (col not in ('tpl', 'tplVar') or (select private.tpl_edit_ok()));

-- 4) 고친 이력 · 작성자 ------------------------------------------------------------------
create or replace function private.tpl_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb;
  o jsonb; n jsonb; lo int; ln int; k int; hit int := -1;
  keys text[];
  snap jsonb;
begin
  if auth.uid() is null then return new; end if;                 -- 서버 함수(service_role)
  a := private.ops_actor();
  if a is null then return new; end if;                           -- 허용 계정이 아니면 RLS가 막음
  keys := case when new.col = 'tpl' then array['title', 'cat', 'body'] else array['value', 'confirmed'] end;

  -- 작성자
  new.data := new.data || jsonb_build_object('uid', a ->> 'uid')
              || case when a ->> 'kind' = 'personal' and a ->> 'name' is not null then jsonb_build_object('by', a ->> 'name') else '{}'::jsonb end;

  if tg_op = 'INSERT' then
    new.data := new.data || jsonb_build_object('edits', '[]'::jsonb);
    return new;
  end if;

  o := case when jsonb_typeof(old.data -> 'edits') = 'array' then old.data -> 'edits' else '[]'::jsonb end;
  if not (new.data ? 'edits') then new.data := new.data || jsonb_build_object('edits', o); end if;   -- 이력 칸을 빼고 저장해도 이력은 그대로 남긴다
  n := new.data -> 'edits';
  if jsonb_typeof(n) <> 'array' then
    raise exception '템플릿 고친 이력이 목록이 아닙니다' using errcode = '42501';
  end if;
  lo := jsonb_array_length(o); ln := jsonb_array_length(n);
  for k in 0..1 loop
    if ln - k <= lo and ln >= least(lo + k, 10) and ln <= greatest(lo, 10)
       and (select coalesce(jsonb_agg(t.v order by t.i), '[]'::jsonb) from jsonb_array_elements(n) with ordinality t(v, i) where t.i > k)
         = (select coalesce(jsonb_agg(t.v order by t.i), '[]'::jsonb) from jsonb_array_elements(o) with ordinality t(v, i) where t.i <= ln - k) then
      hit := k; exit;
    end if;
  end loop;
  if hit < 0 then
    raise exception '템플릿 고친 이력은 고치거나 지울 수 없습니다' using errcode = '42501';
  end if;
  if hit = 0 then
    if exists (select 1 from unnest(keys) x where (new.data -> x) is distinct from (old.data -> x)) then
      raise exception '템플릿 내용을 바꿀 때는 고친 이력이 남아야 합니다' using errcode = '42501';
    end if;
  else
    -- 맨 앞 1개 = 고치기 전 내용(서버가 채움)
    snap := jsonb_build_object('at', coalesce(old.data -> 'at', '0'::jsonb), 'by', coalesce(old.data -> 'by', '""'::jsonb));
    if new.col = 'tpl' then
      snap := snap || jsonb_build_object('title', coalesce(old.data -> 'title', '""'::jsonb), 'cat', coalesce(old.data -> 'cat', '""'::jsonb), 'body', coalesce(old.data -> 'body', '{}'::jsonb));
    else
      snap := snap || jsonb_build_object('value', coalesce(old.data -> 'value', 'null'::jsonb), 'confirmed', coalesce(old.data -> 'confirmed', 'false'::jsonb));
    end if;
    new.data := jsonb_set(new.data, '{edits}', jsonb_set(n, '{0}', snap));
  end if;
  return new;
end $f$;
revoke execute on function private.tpl_guard() from public, anon;

drop trigger if exists ops_docs_tpl_guard on public.ops_docs;
create trigger ops_docs_tpl_guard before insert or update on public.ops_docs
  for each row when (new.col in ('tpl', 'tplVar')) execute function private.tpl_guard();
