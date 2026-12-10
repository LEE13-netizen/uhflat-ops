-- 0055 폐기 사진(work-photos d/) 직급별 시험 — **로컬 PostgreSQL 전용**(Supabase 흉내 + supabase/migrations 전부). 가짜 계정, 끝에서 일부러 오류로 모두 되돌림.
-- 확인: 적은 본인만 올림(다른 키핑 · 부서장 · 프론트 거절) · 취소된 기입 · 남의 지점 · 이상한 이름 거절 · 읽기 = 폐기 목록 볼 수 있는 사람 + 본인(키핑 일반 남 · 프론트 일반 0) · t/ · l/ 규칙 그대로
grant select, insert, delete on storage.objects to authenticated;
do $t$
declare
  out text := ''; fails int := 0; ok boolean; n int;
  hk uuid := (select id from public.departments where code = 'HK' and branch_id = 'SEOCHO');
  fo uuid := (select id from public.departments where code = 'FO' and branch_id = 'SEOCHO');
  u_hkh uuid := gen_random_uuid(); u_hk1 uuid := gen_random_uuid(); u_hk2 uuid := gen_random_uuid(); u_fol uuid := gen_random_uuid(); u_fo uuid := gen_random_uuid();
  d1 uuid; d2 uuid; p1 text; p2 text;
begin
  insert into auth.users (id) select unnest(array[u_hkh, u_hk1, u_hk2, u_fol, u_fo]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin) values
    (u_hkh, 't.hkh', 't.hkh@x', '키핑부서장', hk, 'dept_admin', false, false),
    (u_hk1, 't.hk1', 't.hk1@x', '룸메이드1', hk, 'staff', false, false),
    (u_hk2, 't.hk2', 't.hk2@x', '룸메이드2', hk, 'staff', false, false),
    (u_fol, 't.fol', 't.fol@x', '프론트책임', fo, 'staff', true, false),
    (u_fo, 't.fo', 't.fo@x', '프론트일반', fo, 'staff', false, false);
  -- 룸메이드1: 폐기 2건(하나는 취소)
  perform set_config('request.jwt.claim.sub', u_hk1::text, true); execute 'set local role authenticated';
  insert into public.linen_log (b, kind, item, qty, why) values ('main', 'discard', 'large', 1, 'torn') returning id into d1;
  insert into public.linen_log (b, kind, item, qty, why) values ('main', 'discard', 'small', 1, 'stain') returning id into d2;
  insert into public.linen_log (b, kind, ref) values ('main', 'void', d2);
  p1 := 'SEOCHO/d/' || d1 || '.jpg'; p2 := 'SEOCHO/d/' || d2 || '.jpg';
  insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', p1, u_hk1::text);
  out := out || E'\n[PASS] ① 적은 본인이 자기 폐기 사진 올림';
  begin insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', p2, u_hk1::text); out := out || E'\n[FAIL] ① 취소된 기입 사진 올라감'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ① 취소된 기입 사진 거절'; end;
  begin insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', 'OTHER/d/' || d1 || '.jpg', u_hk1::text); out := out || E'\n[FAIL] ① 남의 지점 이름'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ① 남의 지점 이름 거절'; end;
  begin insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', 'SEOCHO/d/abc.jpg', u_hk1::text); out := out || E'\n[FAIL] ① 이상한 이름'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ① 이상한 이름 거절'; end;
  reset role;
  -- 다른 사람은 올리지 못함
  perform set_config('request.jwt.claim.sub', u_hk2::text, true); execute 'set local role authenticated';
  begin insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', 'SEOCHO/d/' || gen_random_uuid() || '.jpg', u_hk2::text); out := out || E'\n[FAIL] ② 없는 폐기 사진'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ② 없는 폐기 id 거절'; end;
  select count(*) into n from storage.objects where name = p1;
  ok := n = 0; out := out || format(E'\n[%s] ② 키핑 일반(남): 남의 폐기 사진 읽기 %s', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  reset role;
  perform set_config('request.jwt.claim.sub', u_hkh::text, true); execute 'set local role authenticated';
  select count(*) into n from storage.objects where name = p1;
  ok := n = 1; out := out || format(E'\n[%s] ③ 키핑 부서장: 읽기 %s', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  reset role;
  perform set_config('request.jwt.claim.sub', u_fol::text, true); execute 'set local role authenticated';
  select count(*) into n from storage.objects where name = p1;
  ok := n = 1; out := out || format(E'\n[%s] ③ 프론트 책임(폐기 확인하는 사람): 읽기 %s', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  reset role;
  perform set_config('request.jwt.claim.sub', u_fo::text, true); execute 'set local role authenticated';
  select count(*) into n from storage.objects where name = p1;
  ok := n = 0; out := out || format(E'\n[%s] ③ 프론트 일반: 읽기 %s', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  reset role;
  perform set_config('request.jwt.claim.sub', u_hk1::text, true); execute 'set local role authenticated';
  select count(*) into n from storage.objects where name = p1;
  ok := n = 1; out := out || format(E'\n[%s] ③ 적은 본인: 읽기 %s', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  reset role;
  -- ④ 0049 규칙 그대로: t/ · l/ 이름 모양은 여전히 맞음 · 읽기 판정은 d/가 아니면 그대로(true)
  ok := private.work_photo_read_ok('SEOCHO/t/abcdef1-1.jpg') and private.work_photo_read_ok('SEOCHO/l/abcdef1.jpg');
  out := out || format(E'\n[%s] ④ t/ · l/ 읽기 판정은 0049 그대로', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  raise exception E'시험 끝(되돌림) — 실패 %개%', fails, out;
end $t$;
