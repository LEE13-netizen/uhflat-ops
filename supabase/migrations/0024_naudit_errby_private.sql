-- 야간 기록의 "기입 오류자"는 관리자급과 적은 본인만 본다(2026-12-03).
-- 0023으로 야간 파트가 야간 기록(naIssue)을 함께 보게 되면서, 기록 안에 있던 기입 오류자(errBy)도 동료에게 보였다.
-- 바꾸는 것: 기입 오류자를 야간 기록에서 떼어 같은 번호의 별도 문서(col = 'naErr', data = { uid: 기록 주인, errBy, log })로 저장하고,
--   읽고 쓰는 사람을 "관리자급 또는 그 기록을 적은 본인"으로 제한한다. 화면만 가리는 것이 아니라 서버가 내려 주지 않는다.
--   · 관리자급 = private.na_err_ok(): SYSTEM OWNER · 관리 부서(private.na_ok) · 프론트 부서장
--     → 직급이 더 나뉘면(일반 매니저 / 중간 등급 / 부서장) 이 함수 한 곳만 고친다(화면은 js/app.js naErrOk 한 곳)
--   · 적은 본인 = naErr.data.uid = 내 계정. 넣거나 고칠 때는 같은 번호의 naIssue가 실제로 내 기록이어야 한다(남의 기록에 기입 오류자를 심지 못하게)
--   · naIssue에 errBy 칸이 들어오면 저장 직전에 떼어 낸다(예전 화면 파일을 쓰는 기기 · 실수 방어)
--   · 금액 · 플랫폼 · 상태 등 나머지 공동 처리(0023) · 월 매출 · 정산 마감 · 지우기 · 이력 고치기 금지는 그대로
-- 이미 있는 기록의 errBy는 naErr로 옮긴다(여러 번 돌려도 같다). 되돌리기: supabase/rollback/0024_naudit_errby_private.down.sql
create or replace function private.na_err_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb;
begin
  if coalesce((select private.na_ok()), false) then return true; end if;
  a := private.ops_actor();
  return a is not null and a ->> 'kind' = 'personal' and a ->> 'dept' = 'FO' and coalesce((a ->> 'head')::boolean, false);
end $f$;

create or replace function private.na_err_mine(p_id text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select exists (
    select 1 from public.ops_docs i
     where i.col = 'naIssue' and i.id = p_id and i.branch_id = (select private.my_branch())
       and i.data ->> 'uid' = (select auth.uid())::text)
$f$;
revoke execute on function private.na_err_ok(), private.na_err_mine(text) from public, anon;
grant execute on function private.na_err_ok(), private.na_err_mine(text) to authenticated;

drop policy if exists "ops naerr read" on public.ops_docs;
drop policy if exists "ops naerr insert" on public.ops_docs;
drop policy if exists "ops naerr update" on public.ops_docs;
create policy "ops naerr read" on public.ops_docs as restrictive for select to authenticated
  using (col <> 'naErr' or (select private.na_err_ok()) or data ->> 'uid' = (select auth.uid())::text);
create policy "ops naerr insert" on public.ops_docs as restrictive for insert to authenticated
  with check (col <> 'naErr' or (select private.na_err_ok())
    or (data ->> 'uid' = (select auth.uid())::text and private.na_err_mine(id)));
create policy "ops naerr update" on public.ops_docs as restrictive for update to authenticated
  using (col <> 'naErr' or (select private.na_err_ok()) or data ->> 'uid' = (select auth.uid())::text)
  with check (col <> 'naErr' or (select private.na_err_ok())
    or (data ->> 'uid' = (select auth.uid())::text and private.na_err_mine(id)));

-- naIssue에는 errBy를 두지 않는다
create or replace function private.na_issue_no_err()
returns trigger language plpgsql set search_path = '' as $f$
begin
  new.data := new.data - 'errBy';
  return new;
end $f$;
drop trigger if exists ops_docs_na_no_err on public.ops_docs;
create trigger ops_docs_na_no_err before insert or update on public.ops_docs
  for each row when (new.col = 'naIssue' and new.data ? 'errBy') execute function private.na_issue_no_err();

-- 이미 있는 값 옮기기(naErr에 없을 때만), 그다음 naIssue에서 지운다
insert into public.ops_docs (col, id, data, branch_id)
select 'naErr', i.id,
       jsonb_strip_nulls(jsonb_build_object('uid', i.data ->> 'uid', 'errBy', i.data ->> 'errBy', 'uAt', (extract(epoch from now()) * 1000)::bigint, 'uBy', '0024 옮김')),
       i.branch_id
  from public.ops_docs i
 where i.col = 'naIssue' and coalesce(i.data ->> 'errBy', '') <> ''
on conflict (col, id) do nothing;
update public.ops_docs set data = data - 'errBy' where col = 'naIssue' and data ? 'errBy';
