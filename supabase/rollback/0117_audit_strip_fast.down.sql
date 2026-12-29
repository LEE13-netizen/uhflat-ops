-- 0117 되돌리기 — audit_strip을 0039 정의로. 자료 변경 없음
create or replace function private.audit_strip(v jsonb, masks text[])
returns jsonb language sql immutable set search_path = '' as $f$
  select jsonb_build_object('data', private.audit_strip_v(v, masks, '{}'), 'stripped', private.audit_strip_p(v, masks, '{}'))
$f$;
revoke execute on function private.audit_strip(jsonb, text[]) from public, anon, authenticated;
