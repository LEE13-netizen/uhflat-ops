-- 브라우저 역할(anon · authenticated)에 남아 있던 표 관리 권한을 걷어 낸다(2026-12-03, 방어 계층 보강).
-- 원인: Supabase 기본 설정은 public 스키마에 새로 만든 표마다 anon · authenticated에 모든 권한을 준다(default privileges).
--   0002는 insert · update · delete만 걷었고, 0001은 필요한 권한만 더 줬을 뿐 나머지를 걷지 않아 아래 4개가 남았다.
--   (0007 feedback은 "revoke all 후 필요한 것만 grant"라 남은 것이 없다)
-- 걷는 것(4개 표 권한, 표 6개):
--   TRUNCATE   : 표 전체를 한 번에 비운다. RLS와 행 단위 트리거(0018 ops_guard 등)를 거치지 않는다 → 업무 기록 · 감사 로그 통째 삭제 가능
--   REFERENCES : 이 표를 가리키는 외래 키를 만들 수 있다(브라우저 역할이 할 일이 아님)
--   TRIGGER    : 이 표에 트리거를 만들 수 있다(쓰기 규칙을 우회하는 트리거를 심을 여지)
--   MAINTAIN   : (PostgreSQL 17) VACUUM · ANALYZE · REINDEX · CLUSTER · LOCK TABLE. 표 잠금으로 전 직원 저장을 멈출 여지
--     ※ MAINTAIN은 information_schema.table_privileges에 나오지 않는다. pg_class.relacl의 'm'으로 확인했다.
-- LOCK TABLE은 이 변경 뒤에도 ops_docs에서는 막히지 않는다(staging 시험으로 확인, 판단: 그대로 둔다).
--   근거: PostgreSQL은 UPDATE · DELETE · TRUNCATE · MAINTAIN 중 하나만 있어도 모든 잠금 모드를 허용한다.
--   ops_docs는 화면 저장에 UPDATE · DELETE가 꼭 필요하므로 권한으로는 막을 수 없다(막으면 저장이 멈춘다).
--   PostgREST는 LOCK 문을 내주지 않으므로 브라우저 API로는 쓸 수 없다. 다른 표 5개(읽기만)는 이제 ACCESS EXCLUSIVE 잠금이 막힌다.
--   만약 앞으로 authenticated가 임의 SQL을 실행할 경로가 생기면 그때는 권한이 아니라 그 경로 자체를 막아야 한다.
-- 지금 바로 악용되는 경로는 없다: PostgREST(브라우저 API)는 TRUNCATE · LOCK 등을 내주지 않는다.
--   다만 앞으로 SECURITY INVOKER 함수나 다른 SQL 경로가 authenticated로 실행되면 바로 열리는 구멍이라 미리 닫는다.
-- 바꾸지 않는 것: SELECT · INSERT · UPDATE · DELETE(화면이 쓰는 권한), feedback의 칸 단위 UPDATE, service_role 권한, RLS 정책, 트리거.
-- 앞으로 만들 표에도 다시 붙지 않게, postgres가 public에 만드는 표의 기본 권한에서도 같은 4개를 뺀다.
--   (supabase_admin의 기본 권한은 postgres가 바꿀 수 없어 그대로 둔다. 이 저장소의 표는 모두 postgres 소유)
-- 적용 전 상태(staging · 운영 같음, pg_class.relacl):
--   app_settings · audit_logs · branches · departments · profiles : authenticated=rDxtm (SELECT + TRUNCATE · REFERENCES · TRIGGER · MAINTAIN)
--   ops_docs : authenticated=arwdDxtm
--   anon: 6개 표 모두 권한 없음(0002 · 0001에서 이미 걷음) — 아래 revoke는 확인 차원으로 함께 둔다
--   기본 권한(postgres, public, 표): staging anon · authenticated=arwdDxtm / 운영 anon · authenticated=Dxtm
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0026_revoke_table_ddl_privs.down.sql

revoke truncate, references, trigger, maintain on table
  public.app_settings, public.audit_logs, public.branches,
  public.departments, public.ops_docs, public.profiles
from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke truncate, references, trigger, maintain on tables from anon, authenticated;

-- 적용 확인: 하나라도 남아 있으면 실패시켜 반쯤 적용된 상태로 끝나지 않게 한다
do $chk$
declare
  t text; r text; p text;
begin
  foreach t in array array['app_settings','audit_logs','branches','departments','ops_docs','profiles'] loop
    foreach r in array array['anon','authenticated'] loop
      foreach p in array array['TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] loop
        if has_table_privilege(r, 'public.' || t, p) then
          raise exception '0026: % still has % on public.%', r, p, t;
        end if;
      end loop;
    end loop;
  end loop;
  -- 화면이 쓰는 권한은 그대로여야 한다(has_table_privilege에 'A,B'를 넘기면 "하나라도"라서 하나씩 본다)
  foreach p in array array['SELECT','INSERT','UPDATE','DELETE'] loop
    if not has_table_privilege('authenticated', 'public.ops_docs', p) then
      raise exception '0026: authenticated lost % on public.ops_docs', p;
    end if;
  end loop;
  foreach t in array array['app_settings','audit_logs','branches','departments','profiles'] loop
    if not has_table_privilege('authenticated', 'public.' || t, 'SELECT') then
      raise exception '0026: authenticated lost SELECT on public.%', t;
    end if;
  end loop;
end $chk$;
