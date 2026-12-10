-- DB 규칙 0029(파일 0057) 되돌리기: 트리거 · 새 함수를 지우고 audit_viewer는 0052 판, audit_get_for_undo는 0039 판으로. 표 · 데이터는 그대로(이미 'MG'가 더해진 감사 줄은 남음)
drop trigger if exists aa_ops_docs_key_lock on public.ops_docs;
drop trigger if exists ops_docs_col_guard on public.ops_docs;
drop trigger if exists biz_audit_mg_tag on private.biz_audit;
drop function if exists private.ops_key_lock();
drop function if exists private.ops_col_guard();
drop function if exists private.biz_audit_mg_tag();
create or replace function private.audit_viewer()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  if a is null or a ->> 'kind' <> 'personal' then
    raise exception '감사 기록은 개인 계정(OWNER · 부서장)만 볼 수 있습니다' using errcode = '42501';
  end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false)) then   -- 0052 책임 매니저(lead)만으로는 못 봄
    raise exception '감사 기록은 OWNER · 부서장만 볼 수 있습니다' using errcode = '42501';
  end if;
  return a || jsonb_build_object('all', coalesce((a ->> 'owner')::boolean, false)
                                        or (coalesce((a ->> 'head')::boolean, false) and a ->> 'dept' = 'FO'   -- 프론트 부서장 = 전체(0048)
                                            and exists (select 1 from public.departments dp where dp.id::text = a ->> 'dept_id' and dp.code = 'FO')),   -- 실제 소속이 프론트일 때만(관리 부서장 제외, 0025)
                                 'branch', private.fb_branch());
end $f$;
revoke execute on function private.audit_viewer() from public, anon;
grant execute on function private.audit_viewer() to authenticated;
create or replace function private.audit_get_for_undo(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); r private.biz_audit;
begin
  if a is null or a ->> 'kind' <> 'personal' then
    raise exception '되돌리기는 개인 계정으로만 할 수 있습니다(공용 계정 기록은 부서장에게 요청하세요)' using errcode = '42501';
  end if;
  select * into r from private.biz_audit where id = p_id and branch_id = private.fb_branch();
  if not found then raise exception '기록을 찾을 수 없습니다(1년이 지나 지워졌을 수 있습니다)' using errcode = 'P0002'; end if;
  if not (coalesce((a ->> 'owner')::boolean, false)
          or (r.actor_uid = auth.uid() and r.actor_kind = 'personal')
          or (coalesce((a ->> 'head')::boolean, false) and r.actor_dept = a ->> 'dept')) then
    raise exception '다른 직원이 한 일은 그 부서 부서장이나 OWNER에게 되돌려 달라고 요청하세요' using errcode = '42501';
  end if;
  return to_jsonb(r) || jsonb_build_object(
    'masks', to_jsonb(coalesce((select c.masks from private.audit_cols c where c.col = r.col), (select t.masks from private.audit_tables t where t.tbl = r.tbl), '{}')),
    'append_only', coalesce((select c.append_only from private.audit_cols c where c.col = r.col), false));
end $f$;
revoke execute on function private.audit_get_for_undo(bigint) from public, anon;
grant execute on function private.audit_get_for_undo(bigint) to authenticated;
drop function if exists private.ops_real_dept();
drop function if exists private.dept_code_of(uuid);
