-- 0043 정산 볼 사람 시험 — 시험 DB(uhc-ops-staging)에서만, 0043 적용 뒤. 끝에서 일부러 오류를 내어 시험 값 · 등급 변경을 모두 되돌린다(결과는 그 오류 글).
-- 시험 계정(login_id): fo01(프론트 일반) · mn01(프론트 부서장으로 잠시 바꿈) · hk02(키핑 일반) · hk.admin(키핑 부서장). 업체 이름은 지어낸 값(시험업체0043)
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated')
    || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare
  out text := ''; fails int := 0; npass int := 0; ok boolean; n int; v text;
  fo uuid; mn uuid; hk uuid; hkh uuid; leg uuid := gen_random_uuid(); fodept uuid; hkdept uuid;
  k text; want jsonb;
begin
  select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into mn from public.profiles where login_id = 'mn01';
  select user_id into hk from public.profiles where login_id = 'hk02';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  if fo is null or mn is null or hk is null or hkh is null then raise exception '시험 계정이 없습니다'; end if;
  select id into fodept from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  select id into hkdept from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  update public.profiles set dept_id = fodept, role = 'staff', lead = false, active = true where user_id = fo;
  update public.profiles set dept_id = fodept, role = 'dept_admin', lead = false, active = true where user_id = mn;
  update public.profiles set dept_id = hkdept, role = 'staff', lead = false, active = true where user_id = hk;
  update public.profiles set dept_id = hkdept, role = 'dept_admin', lead = false, active = true where user_id = hkh;
  insert into public.app_settings (branch_id, legacy_dept_login) values ('SEOCHO', true) on conflict (branch_id) do update set legacy_dept_login = true;
  insert into public.settle_config (branch_id, key, value) values ('SEOCHO', 'clean_vendor', '"시험업체0043"'), ('SEOCHO', 'expedia_rate', '82'), ('SEOCHO', 'tolerance', '0')
    on conflict (branch_id, key) do update set value = excluded.value;

  -- 판정표: 누구 → {daily, clean, sdb, month, 청소 키 읽기, 청소 키 고치기}
  for k, want in select * from (values
      ('fo',  '{"daily":true,"clean":true,"sdb":true,"month":false,"read":true,"write":false}'::jsonb),
      ('foh', '{"daily":true,"clean":true,"sdb":true,"month":true,"read":true,"write":true}'::jsonb),
      ('leg', '{"daily":true,"clean":true,"sdb":false,"month":false,"read":true,"write":false}'::jsonb),
      ('hk',  '{"daily":false,"clean":false,"sdb":false,"month":false,"read":false,"write":false}'::jsonb),
      ('hkh', '{"daily":false,"clean":false,"sdb":false,"month":false,"read":false,"write":false}'::jsonb)) t(a, b) loop
    case k when 'fo' then perform pg_temp.who(fo); when 'foh' then perform pg_temp.who(mn); when 'leg' then perform pg_temp.who(leg, '{"dept":"FO"}');
           when 'hk' then perform pg_temp.who(hk); else perform pg_temp.who(hkh); end case;
    -- 0046(결정 66, 0042 범위)을 적용한 DB: 키핑 부서장은 청소 단가 · 업체 · 허용차를 읽기만 한다(고치기 · 정산 종류는 그대로)
    if k = 'hkh' and exists (select 1 from pg_policy where polname = 'settle config read' and pg_get_expr(polqual, polrelid) like '%linen_cfg_ok%') then want := want || '{"read":true,"tol":true}'::jsonb; end if;
    ok := private.settle_kind_ok('daily') = (want ->> 'daily')::boolean and private.settle_kind_ok('clean') = (want ->> 'clean')::boolean
      and private.settle_kind_ok('sdb') = (want ->> 'sdb')::boolean and private.settle_kind_ok('month') = (want ->> 'month')::boolean;
    select count(*) into n from public.settle_config where key = 'clean_vendor';
    ok := ok and (n = 1) = (want ->> 'read')::boolean;
    select count(*) into n from public.settle_config where key = 'tolerance';                 -- 허용차 = 일일 정산이 읽음
    ok := ok and (n = 1) = coalesce((want ->> 'tol')::boolean, (want ->> 'daily')::boolean);
    select count(*) into n from public.settle_config where key = 'expedia_rate';              -- 월 정산 전용 키 = 상세 등급만
    ok := ok and (n = 1) = (want ->> 'month')::boolean;
    begin
      update public.settle_config set value = '"시험업체0043B"' where key = 'clean_vendor';
      get diagnostics n = row_count;
    exception when others then n := -1; end;
    ok := ok and (n = 1) = (want ->> 'write')::boolean;
    perform pg_temp.who(null);
    update public.settle_config set value = '"시험업체0043"' where key = 'clean_vendor' and branch_id = 'SEOCHO';
    out := out || format(E'\n[%s] %s: 일일 %s · 청소 %s · DB 명단 %s · 월 %s · 단가 · 업체 읽기 %s · 고치기 %s · 허용차 읽기 = 일일 · 수수료율 읽기 = 월', case when ok then 'PASS' else 'FAIL' end,
      case k when 'fo' then '프론트 일반' when 'foh' then '프론트 부서장' when 'leg' then '프론트 공용 계정' when 'hk' then '키핑 일반' else '키핑 부서장' end,
      want ->> 'daily', want ->> 'clean', want ->> 'sdb', want ->> 'month', want ->> 'read', want ->> 'write');
    if not ok then fails := fails + 1; end if;
  end loop;
  -- 정책 정의는 0033 · 0036 그대로(함수만 바뀜): 지문 · 실행 · 특이사항 정책이 settle_kind_ok를 부름
  select count(*) into n from pg_policies where schemaname = 'public' and tablename in ('settle_files', 'settle_runs', 'settle_issues') and (qual like '%settle_kind_ok%' or with_check like '%settle_kind_ok%');
  ok := n >= 7; out := out || format(E'\n[%s] 지문 · 실행 · 특이사항 정책 %s개가 종류별 판정을 씀', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  select count(*) into npass from regexp_matches(out, '\[PASS\]', 'g');
  raise exception '시험 끝(일부러 되돌림) — PASS %, FAIL % %', npass, fails, out;
end $t$;
