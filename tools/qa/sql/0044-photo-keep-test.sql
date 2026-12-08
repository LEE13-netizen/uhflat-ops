-- 0044 사진 보관 1년 서버 규칙 시험 — 시험 DB(uhc-ops-staging)에서만. 끝에서 일부러 오류를 내어 모두 되돌린다(남는 것 없음, 결과는 그 오류 글).
--   Storage 서버가 하는 일을 SQL로 흉내 낸다: 로그인 = request.jwt.claims + role authenticated, 작업 종류 = storage.operation.
--   실제 파일은 만들지 않는다(storage.objects 줄만 넣었다가 되돌림). 실제 휴대폰 · 실제 Storage API는 이 시험이 보지 못한다.
--   계정은 등급 · 부서로만 고른다(이름 · 아이디를 적지 않음): 키핑 일반 2명 · 시설 일반 · 키핑 부서장 · SYSTEM OWNER · 프론트 일반.
-- 확인: 91일 · 364일 된 사진 = 볼 사람은 그대로 읽음, 일반 직원은 못 지움 / 366일 = 누구도 못 읽음 · 지울 대상으로만 보임 · 같은 지점 직원이 지움 / 다른 지점 · 서명 주소 · 로그인 안 함 = 0
do $$
declare
  K1 text; K2 text; F text; H text; O text; X text;
  BR text; r jsonb := '{}'::jsonb; n int; msg text; U text;
  T91 text := 'szt44repair91'; T364 text := 'szt44repair364'; T366 text := 'szt44repair366'; TOWN text := 'szt44repairown';
begin
  select p.user_id::text into K1 from public.profiles p join public.departments d on d.id = p.dept_id where p.active and p.role::text = 'staff' and not coalesce(p.lead, false) and d.code = 'HK' order by p.user_id limit 1;
  select p.user_id::text into K2 from public.profiles p join public.departments d on d.id = p.dept_id where p.active and p.role::text = 'staff' and not coalesce(p.lead, false) and d.code = 'HK' and p.user_id::text <> K1 order by p.user_id limit 1;
  select p.user_id::text into F  from public.profiles p join public.departments d on d.id = p.dept_id where p.active and p.role::text = 'staff' and not coalesce(p.lead, false) and d.code = 'FM' order by p.user_id limit 1;
  select p.user_id::text into H  from public.profiles p join public.departments d on d.id = p.dept_id where p.active and p.role::text = 'dept_admin' and d.code = 'HK' order by p.user_id limit 1;
  select p.user_id::text into O  from public.profiles p where p.active and p.role::text = 'super_admin' order by p.user_id limit 1;
  select p.user_id::text into X  from public.profiles p join public.departments d on d.id = p.dept_id where p.active and p.role::text = 'staff' and not coalesce(p.lead, false) and d.code = 'FO' order by p.user_id limit 1;
  select p.branch_id into BR from public.profiles p where p.user_id::text = K1;
  r := r || jsonb_build_object('00_accounts_found', jsonb_build_object('K1', K1 is not null, 'K2', K2 is not null, 'F', F is not null, 'H', H is not null, 'O', O is not null, 'X', X is not null, 'branch_ok', BR is not null));
  if K1 is null or K2 is null or O is null then raise exception 'RESULT %', r; end if;

  -- 준비(관리 권한으로): 내 지점 사진 4장(91일 · 364일 · 366일 · 새것) + 다른 지점 366일 1장. 모두 K1이 올린 것
  insert into public.branches(id, name) values ('ZT44', 'zt') on conflict do nothing;
  insert into storage.objects(bucket_id, name, owner_id, created_at) values
    ('fault-photos', BR || '/' || T91  || '.jpg', K1, now() - interval '91 days'),
    ('fault-photos', BR || '/' || T364 || '.jpg', K1, now() - interval '364 days'),
    ('fault-photos', BR || '/' || T366 || '.jpg', K1, now() - interval '366 days'),
    ('fault-photos', BR || '/' || TOWN || '.jpg', K1, now()),
    ('fault-photos', 'ZT44/' || T366 || '.jpg', K1, now() - interval '366 days');

  -- ===== 읽기(내려받기): 91일 · 364일 · 새것 3장은 볼 사람에게 보이고, 366일은 누구에게도 안 보인다 =====
  perform set_config('storage.operation', 'storage.object.get_authenticated', true);
  for msg, U in select * from (values ('R1_uploader_sees_3', K1), ('R2_other_hk_staff_sees_0', K2), ('R3_fm_staff_sees_3', F), ('R4_hk_head_sees_3', H), ('R5_owner_sees_3', O), ('R6_fo_staff_sees_0', X)) v(a, b) loop
    if U is null then r := r || jsonb_build_object(msg, 'no such account'); continue; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', U, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    select count(*) into n from storage.objects where bucket_id = 'fault-photos' and name like BR || '/szt44%';
    r := r || jsonb_build_object(msg, n);
    execute 'reset role';
  end loop;
  -- 하나씩: 올린 사람 기준
  perform set_config('request.jwt.claims', json_build_object('sub', K1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from storage.objects where bucket_id = 'fault-photos' and name = BR || '/' || T91  || '.jpg'; r := r || jsonb_build_object('R7_uploader_reads_91d_1', n);
  select count(*) into n from storage.objects where bucket_id = 'fault-photos' and name = BR || '/' || T364 || '.jpg'; r := r || jsonb_build_object('R8_uploader_reads_364d_1', n);
  select count(*) into n from storage.objects where bucket_id = 'fault-photos' and name = BR || '/' || T366 || '.jpg'; r := r || jsonb_build_object('R9_uploader_reads_366d_0', n);
  execute 'reset role';
  -- SYSTEM OWNER도 366일은 못 읽는다(내려받기 · 정보) · 서명 주소는 새것도 0 · 다른 지점 0
  perform set_config('request.jwt.claims', json_build_object('sub', O, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from storage.objects where bucket_id = 'fault-photos' and name = BR || '/' || T366 || '.jpg'; r := r || jsonb_build_object('R10_owner_reads_366d_0', n);
  perform set_config('storage.operation', 'storage.object.info_authenticated', true);
  select count(*) into n from storage.objects where bucket_id = 'fault-photos' and name = BR || '/' || T366 || '.jpg'; r := r || jsonb_build_object('R11_owner_info_366d_0', n);
  perform set_config('storage.operation', 'storage.object.sign', true);
  select count(*) into n from storage.objects where bucket_id = 'fault-photos'; r := r || jsonb_build_object('R12_owner_sign_url_sees_0', n);
  perform set_config('storage.operation', 'storage.object.get_authenticated', true);
  select count(*) into n from storage.objects where bucket_id = 'fault-photos' and name like 'ZT44/%'; r := r || jsonb_build_object('R13_owner_other_branch_sees_0', n);
  execute 'reset role';
  -- 로그인하지 않은 사람
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  select count(*) into n from storage.objects where bucket_id = 'fault-photos'; r := r || jsonb_build_object('R14_anon_sees_0', n);
  execute 'reset role';

  -- ===== 목록(지울 대상 찾기): 볼 수 없는 일반 직원(K2)에게는 366일 된 내 지점 파일 1개만 보인다 =====
  perform set_config('request.jwt.claims', json_build_object('sub', K2, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform set_config('storage.operation', 'storage.object.list', true);
  select count(*) into n from storage.objects where bucket_id = 'fault-photos'; r := r || jsonb_build_object('L1_other_staff_list_sees_only_366d_1', n);

  -- ===== 지우기: 일반 직원은 91일 · 364일을 못 지우고(옛 기준이면 지워졌을 것), 366일만 지운다 =====
  perform set_config('storage.operation', 'storage.object.delete', true);
  perform set_config('storage.allow_delete_query', 'true', true);   -- Storage 서버가 지울 때 켜는 값
  begin delete from storage.objects where bucket_id = 'fault-photos' and name = BR || '/' || T91 || '.jpg'; get diagnostics n = row_count; r := r || jsonb_build_object('D1_other_staff_delete_91d_rows_0', n);
  exception when others then r := r || jsonb_build_object('D1_other_staff_delete_91d_rows_0', 'error ' || sqlerrm); end;
  begin delete from storage.objects where bucket_id = 'fault-photos' and name = BR || '/' || T364 || '.jpg'; get diagnostics n = row_count; r := r || jsonb_build_object('D2_other_staff_delete_364d_rows_0', n);
  exception when others then r := r || jsonb_build_object('D2_other_staff_delete_364d_rows_0', 'error ' || sqlerrm); end;
  begin delete from storage.objects where bucket_id = 'fault-photos' and name like 'ZT44/%'; get diagnostics n = row_count; r := r || jsonb_build_object('D3_other_staff_delete_other_branch_366d_rows_0', n);
  exception when others then r := r || jsonb_build_object('D3_other_staff_delete_other_branch_366d_rows_0', 'error ' || sqlerrm); end;
  begin delete from storage.objects where bucket_id = 'fault-photos' and name = BR || '/' || T366 || '.jpg'; get diagnostics n = row_count; r := r || jsonb_build_object('D4_other_staff_delete_366d_rows_1', n);
  exception when others then r := r || jsonb_build_object('D4_other_staff_delete_366d_rows_1', 'error ' || sqlerrm); end;
  execute 'reset role';
  -- 올린 사람도 91일 된 자기 사진은 못 지운다(1년 전 지우기 = SYSTEM OWNER만)
  perform set_config('request.jwt.claims', json_build_object('sub', K1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin delete from storage.objects where bucket_id = 'fault-photos' and name = BR || '/' || T91 || '.jpg'; get diagnostics n = row_count; r := r || jsonb_build_object('D5_uploader_delete_91d_rows_0', n);
  exception when others then r := r || jsonb_build_object('D5_uploader_delete_91d_rows_0', 'error ' || sqlerrm); end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', O, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin delete from storage.objects where bucket_id = 'fault-photos' and name = BR || '/' || T91 || '.jpg'; get diagnostics n = row_count; r := r || jsonb_build_object('D6_owner_delete_91d_rows_1', n);
  exception when others then r := r || jsonb_build_object('D6_owner_delete_91d_rows_1', 'error ' || sqlerrm); end;
  execute 'reset role';

  select count(*) into n from storage.objects where bucket_id = 'fault-photos' and (name like BR || '/szt44%' or name like 'ZT44/%'); r := r || jsonb_build_object('Z1_test_rows_left_before_rollback_3', n);
  raise exception 'RESULT %', r;   -- 모두 되돌린다
end $$;
