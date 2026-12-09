-- 0049 업무 사진 서버 규칙 시험 — 시험 DB(uhc-ops-staging)에서만. 끝에서 일부러 오류를 내어 모두 되돌린다(남는 것 없음, 결과는 그 오류 글).
--   Storage 서버가 하는 일을 SQL로 흉내 낸다: 로그인 = request.jwt.claims + role authenticated, 작업 종류 = storage.operation.
--   실제 파일은 만들지 않는다(storage.objects · ops_docs 줄만 넣었다가 되돌림). 실제 휴대폰 · 실제 Storage API는 이 시험이 보지 못한다.
--   계정은 등급 · 부서로만 고른다(이름 · 아이디를 적지 않음): 키핑 일반 2명 · 시설 일반 · 키핑 부서장 · SYSTEM OWNER · 프론트 일반.
-- 확인
--   올리기: 끝난 업무(완료 대기 · 완료)에만 · 맡은/요청 부서와 프론트 · 부서장급만 · 번호 1~3만 · 진행 중인 업무 · 없는 업무 · 다른 지점 · 이름 모양이 다르면 거절
--           분실물 = 등록한 사람 · 프론트 · 부서장급 / 다른 일반 직원 거절
--   읽기: 완료 사진 · 분실물 사진 = 같은 지점 직원 누구나(결정 111) · 366일 = 누구도 못 읽음 · 서명 주소 0 · 다른 지점 0 · 로그인 안 함 0
--   지우기: 365일 전 = 올린 사람 24시간 안 · 부서장 · SYSTEM OWNER(결정 112) · 366일 = 같은 지점 직원 누구나 · 다른 지점 0
--   0038 저장 칸(fault-photos)은 그대로(읽기 · 올리기 규칙이 바뀌지 않음)
do $$
declare
  K1 text; K2 text; F text; H text; O text; X text;
  BR text; r jsonb := '{}'::jsonb; n int; msg text; U text; nm text;
  TI text := 'szt49taskgoing'; TD text := 'szt49taskdone1'; TH text := 'szt49taskhkjob'; LO text := 'szt49lostitem1'; LX text := 'szt49lostitem2';
begin
  select p.user_id::text into K1 from public.profiles p join public.departments d on d.id = p.dept_id where p.active and p.role::text = 'staff' and not coalesce(p.lead, false) and d.code = 'HK' order by p.user_id limit 1;
  select p.user_id::text into K2 from public.profiles p join public.departments d on d.id = p.dept_id where p.active and p.role::text = 'staff' and not coalesce(p.lead, false) and d.code = 'HK' and p.user_id::text <> K1 order by p.user_id limit 1;
  select p.user_id::text into F  from public.profiles p join public.departments d on d.id = p.dept_id where p.active and p.role::text = 'staff' and not coalesce(p.lead, false) and d.code = 'FM' order by p.user_id limit 1;
  select p.user_id::text into H  from public.profiles p join public.departments d on d.id = p.dept_id where p.active and p.role::text = 'dept_admin' and d.code = 'HK' order by p.user_id limit 1;
  select p.user_id::text into O  from public.profiles p where p.active and p.role::text = 'super_admin' order by p.user_id limit 1;
  select p.user_id::text into X  from public.profiles p join public.departments d on d.id = p.dept_id where p.active and p.role::text = 'staff' and not coalesce(p.lead, false) and d.code = 'FO' order by p.user_id limit 1;
  select p.branch_id into BR from public.profiles p where p.user_id::text = K1;
  r := r || jsonb_build_object('00_accounts_found', jsonb_build_object('K1', K1 is not null, 'K2', K2 is not null, 'F', F is not null, 'H', H is not null, 'O', O is not null, 'X', X is not null, 'branch_ok', BR is not null));
  if K1 is null or K2 is null or F is null or O is null or X is null then raise exception 'RESULT %', r; end if;

  -- 준비(관리 권한으로): 업무 3건(프론트 → 시설 진행 중 · 프론트 → 시설 완료 대기 · 키핑 → 키핑 완료) · 분실물 2건(K1 등록 · 프론트 등록)
  insert into public.branches(id, name) values ('ZT49', 'zt') on conflict do nothing;
  insert into public.ops_docs (col, id, data, branch_id) values
    ('tasks', TI, jsonb_build_object('title', 'zt', 'status', '진행 중',   'toDept', 'FM', 'fromDept', 'FO'), BR),
    ('tasks', TD, jsonb_build_object('title', 'zt', 'status', '완료 대기', 'toDept', 'FM', 'fromDept', 'FO'), BR),
    ('tasks', TH, jsonb_build_object('title', 'zt', 'status', '완료',      'toDept', 'HK', 'fromDept', 'HK'), BR),
    ('lostFound', LO, jsonb_build_object('item', 'zt', 'status', '보관', 'uid', K1), BR),
    ('lostFound', LX, jsonb_build_object('item', 'zt', 'status', '보관', 'uid', X), BR);

  -- ===== 올리기 =====
  perform set_config('storage.operation', 'storage.object.upload', true);
  for msg, U, nm in select * from (values
      ('U01_fm_staff_done_task_ok',            F,  BR || '/t/' || TD || '-1.jpg'),
      ('U02_fo_staff_done_task_ok',            X,  BR || '/t/' || TD || '-2.jpg'),
      ('U03_hk_staff_other_dept_task_denied',  K1, BR || '/t/' || TD || '-3.jpg'),
      ('U04_fm_staff_going_task_denied',       F,  BR || '/t/' || TI || '-1.jpg'),
      ('U05_fm_staff_number_4_denied',         F,  BR || '/t/' || TD || '-4.jpg'),
      ('U06_fm_staff_no_such_task_denied',     F,  BR || '/t/szt49nosuchtask-1.jpg'),
      ('U07_fm_staff_other_branch_denied',     F,  'ZT49/t/' || TD || '-1.jpg'),
      ('U08_fm_staff_bad_name_denied',         F,  BR || '/' || TD || '.jpg'),
      ('U09_hk_staff_own_dept_task_ok',        K1, BR || '/t/' || TH || '-1.jpg'),
      ('U10_fm_staff_hk_task_denied',          F,  BR || '/t/' || TH || '-2.jpg'),
      ('U11_hk_head_any_done_task_ok',         H,  BR || '/t/' || TD || '-3.jpg'),
      ('U12_lost_registrant_ok',               K1, BR || '/l/' || LO || '.jpg'),
      ('U13_lost_other_hk_staff_denied',       K2, BR || '/l/' || LX || '.jpg'),
      ('U14_lost_fo_staff_ok',                 X,  BR || '/l/' || LX || '.jpg'),
      ('U15_lost_no_such_record_denied',       X,  BR || '/l/szt49nosuchlost.jpg')) v(a, b, c) loop
    if U is null then r := r || jsonb_build_object(msg, 'no such account'); continue; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', U, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    begin insert into storage.objects(bucket_id, name, owner_id) values ('work-photos', nm, U); r := r || jsonb_build_object(msg, 'inserted');
    exception when others then r := r || jsonb_build_object(msg, 'denied'); end;
    execute 'reset role';
  end loop;
  -- 로그인하지 않은 사람
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  begin insert into storage.objects(bucket_id, name) values ('work-photos', BR || '/t/' || TH || '-3.jpg'); r := r || jsonb_build_object('U16_anon_denied', 'inserted');
  exception when others then r := r || jsonb_build_object('U16_anon_denied', 'denied'); end;
  execute 'reset role';

  -- 준비(관리 권한으로): 366일 된 완료 사진 1장(내 지점) · 366일 된 다른 지점 1장
  insert into storage.objects(bucket_id, name, owner_id, created_at) values
    ('work-photos', BR || '/t/' || TH || '-3.jpg', K1, now() - interval '366 days'),
    ('work-photos', 'ZT49/t/' || TD || '-1.jpg', K1, now() - interval '366 days');

  -- ===== 읽기(내려받기) =====  새 완료 사진 4장(TD-1 · TD-2 · TD-3 · TH-1) · 분실물 사진 2장(LO · LX)
  perform set_config('storage.operation', 'storage.object.get_authenticated', true);
  for msg, U in select * from (values ('R1_hk_staff_K1', K1), ('R2_hk_staff_K2', K2), ('R3_fm_staff', F), ('R4_hk_head', H), ('R5_owner', O), ('R6_fo_staff', X)) v(a, b) loop
    if U is null then r := r || jsonb_build_object(msg, 'no such account'); continue; end if;
    perform set_config('request.jwt.claims', json_build_object('sub', U, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    r := r || jsonb_build_object(msg, jsonb_build_object(
      'done_photos_4',  (select count(*) from storage.objects where bucket_id = 'work-photos' and name like BR || '/t/szt49%' and created_at > now() - interval '1 day'),
      'lost_photos_2',  (select count(*) from storage.objects where bucket_id = 'work-photos' and name like BR || '/l/szt49%'),
      'old_366d_0',     (select count(*) from storage.objects where bucket_id = 'work-photos' and name = BR || '/t/' || TH || '-3.jpg'),
      'other_branch_0', (select count(*) from storage.objects where bucket_id = 'work-photos' and name like 'ZT49/%')));
    execute 'reset role';
  end loop;
  perform set_config('request.jwt.claims', json_build_object('sub', O, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform set_config('storage.operation', 'storage.object.sign', true);
  select count(*) into n from storage.objects where bucket_id = 'work-photos'; r := r || jsonb_build_object('R7_owner_sign_url_sees_0', n);
  -- 0038 저장 칸은 그대로: 업무 사진 이름 모양으로는 고장 신고 사진 저장 칸에 못 올린다
  perform set_config('storage.operation', 'storage.object.upload', true);
  begin insert into storage.objects(bucket_id, name, owner_id) values ('fault-photos', BR || '/t/' || TD || '-1.jpg', O); r := r || jsonb_build_object('R8_fault_bucket_rejects_work_name', 'inserted');
  exception when others then r := r || jsonb_build_object('R8_fault_bucket_rejects_work_name', 'denied'); end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  perform set_config('storage.operation', 'storage.object.get_authenticated', true);
  select count(*) into n from storage.objects where bucket_id = 'work-photos'; r := r || jsonb_build_object('R9_anon_sees_0', n);
  execute 'reset role';

  -- ===== 목록(지울 대상 찾기): 366일 된 내 지점 파일은 목록 · 지우기에서만 보인다 =====
  perform set_config('request.jwt.claims', json_build_object('sub', K2, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform set_config('storage.operation', 'storage.object.list', true);
  select count(*) into n from storage.objects where bucket_id = 'work-photos' and name = BR || '/t/' || TH || '-3.jpg'; r := r || jsonb_build_object('L1_staff_list_sees_366d_1', n);
  select count(*) into n from storage.objects where bucket_id = 'work-photos' and name like 'ZT49/%'; r := r || jsonb_build_object('L2_staff_list_other_branch_0', n);

  -- ===== 지우기 =====  365일 전에는 올린 사람 24시간 안 · 부서장 · SYSTEM OWNER만(결정 112)
  perform set_config('storage.operation', 'storage.object.delete', true);
  perform set_config('storage.allow_delete_query', 'true', true);
  begin delete from storage.objects where bucket_id = 'work-photos' and name = BR || '/t/' || TD || '-1.jpg'; get diagnostics n = row_count; r := r || jsonb_build_object('D1_other_staff_delete_new_rows_0', n);
  exception when others then r := r || jsonb_build_object('D1_other_staff_delete_new_rows_0', 'error ' || sqlerrm); end;
  begin delete from storage.objects where bucket_id = 'work-photos' and name like 'ZT49/%'; get diagnostics n = row_count; r := r || jsonb_build_object('D2_other_staff_delete_other_branch_rows_0', n);
  exception when others then r := r || jsonb_build_object('D2_other_staff_delete_other_branch_rows_0', 'error ' || sqlerrm); end;
  begin delete from storage.objects where bucket_id = 'work-photos' and name = BR || '/t/' || TH || '-3.jpg'; get diagnostics n = row_count; r := r || jsonb_build_object('D3_other_staff_delete_366d_rows_1', n);
  exception when others then r := r || jsonb_build_object('D3_other_staff_delete_366d_rows_1', 'error ' || sqlerrm); end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', F, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin delete from storage.objects where bucket_id = 'work-photos' and name = BR || '/t/' || TD || '-1.jpg'; get diagnostics n = row_count; r := r || jsonb_build_object('D4_uploader_delete_own_new_rows_1', n);
  exception when others then r := r || jsonb_build_object('D4_uploader_delete_own_new_rows_1', 'error ' || sqlerrm); end;
  execute 'reset role';
  -- 올린 지 25시간 된 자기 사진은 못 지운다(관리 권한으로 시각만 옮긴 뒤)
  update storage.objects set created_at = now() - interval '25 hours' where bucket_id = 'work-photos' and name = BR || '/t/' || TD || '-2.jpg';
  perform set_config('request.jwt.claims', json_build_object('sub', X, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin delete from storage.objects where bucket_id = 'work-photos' and name = BR || '/t/' || TD || '-2.jpg'; get diagnostics n = row_count; r := r || jsonb_build_object('D5_uploader_delete_own_25h_rows_0', n);
  exception when others then r := r || jsonb_build_object('D5_uploader_delete_own_25h_rows_0', 'error ' || sqlerrm); end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', H, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin delete from storage.objects where bucket_id = 'work-photos' and name = BR || '/t/' || TD || '-2.jpg'; get diagnostics n = row_count; r := r || jsonb_build_object('D6_head_delete_rows_1', n);
  exception when others then r := r || jsonb_build_object('D6_head_delete_rows_1', 'error ' || sqlerrm); end;
  -- 고치기 · 옮기기는 정책이 없어 0줄
  perform set_config('storage.operation', 'storage.object.move', true);
  begin update storage.objects set name = BR || '/t/' || TH || '-2.jpg' where bucket_id = 'work-photos' and name = BR || '/t/' || TH || '-1.jpg'; get diagnostics n = row_count; r := r || jsonb_build_object('M1_head_move_rows_0', n);
  exception when others then r := r || jsonb_build_object('M1_head_move_rows_0', 'error ' || sqlerrm); end;
  execute 'reset role';

  select count(*) into n from storage.objects where bucket_id = 'work-photos' and (name like BR || '/%/szt49%' or name like 'ZT49/%'); r := r || jsonb_build_object('Z1_test_rows_left_before_rollback', n);
  raise exception 'RESULT %', r;   -- 모두 되돌린다
end $$;
