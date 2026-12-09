-- 0048 되돌리기: private.audit_viewer()를 0039 때로(전체 = OWNER · 책임 매니저, 부서장 = 자기 부서)
create or replace function private.audit_viewer()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  if a is null or a ->> 'kind' <> 'personal' then
    raise exception '감사 기록은 개인 계정(OWNER · 책임 매니저 · 부서장)만 볼 수 있습니다' using errcode = '42501';
  end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false)) then
    raise exception '감사 기록은 OWNER · 책임 매니저 · 부서장만 볼 수 있습니다' using errcode = '42501';
  end if;
  return a || jsonb_build_object('all', coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'lead')::boolean, false),
                                 'branch', private.fb_branch());
end $f$;
revoke execute on function private.audit_viewer() from public, anon;
grant execute on function private.audit_viewer() to authenticated;
