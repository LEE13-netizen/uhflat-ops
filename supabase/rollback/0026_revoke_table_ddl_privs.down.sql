-- 0026 되돌리기: 걷어 낸 표 관리 권한을 적용 전과 똑같이 되돌린다.
-- 적용 전 authenticated는 6개 표 모두 TRUNCATE · REFERENCES · TRIGGER · MAINTAIN을 가졌고, anon은 없었다(그래서 anon에는 다시 주지 않는다).
-- 주의: 되돌리면 authenticated가 다시 표를 통째로 비울 수 있는 권한(TRUNCATE, RLS · 트리거 우회)을 갖는다. 0026이 원인으로 확인된 장애가 있을 때만 쓴다.
grant truncate, references, trigger, maintain on table
  public.app_settings, public.audit_logs, public.branches,
  public.departments, public.ops_docs, public.profiles
to authenticated;

-- 기본 권한: 적용 전에는 staging · 운영 모두 anon · authenticated에 이 4개가 있었다(나머지 arwd는 0026이 건드리지 않았으므로 그대로)
alter default privileges for role postgres in schema public
  grant truncate, references, trigger, maintain on tables to anon, authenticated;
