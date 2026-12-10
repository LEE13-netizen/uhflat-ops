-- 0055 시험 DB(uhc-ops-staging) 직급별 시험 — 기존 시험 계정(fo01 · mn01 · hk02 · hk.admin)의 등급을 묶음 안에서 잠시 고정하고,
-- 끝에서 일부러 오류를 내어 모두 되돌린다(결과는 그 오류 글). 로컬 PostgreSQL용(가짜 계정)은 0055-linen-photo-test.sql. 2026-12-10 시험 DB 적용 뒤 13/13 통과.
-- Storage 서버 흉내: 작업 종류 = storage.operation(0049 시험과 같음). 저장 칸 파일은 만들지 않는다(storage.objects 줄만 넣었다가 되돌림).
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare
  out text := ''; fails int := 0; ok boolean; n int; d1 uuid; d2 uuid; p1 text; p2 text;
  fo uuid; mn uuid; hk uuid; hkh uuid; fodept uuid; hkdept uuid;
begin
  select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into mn from public.profiles where login_id = 'mn01';
  select user_id into hk from public.profiles where login_id = 'hk02';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  if fo is null or mn is null or hk is null or hkh is null then raise exception '시험 계정이 없습니다'; end if;
  select id into fodept from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  select id into hkdept from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  update public.profiles set dept_id = fodept, role = 'staff', lead = false, active = true where user_id = fo;
  update public.profiles set dept_id = fodept, role = 'staff', lead = true, active = true where user_id = mn;
  update public.profiles set dept_id = hkdept, role = 'staff', lead = false, active = true where user_id = hk;
  update public.profiles set dept_id = hkdept, role = 'dept_admin', lead = false, active = true where user_id = hkh;
  -- ① 키핑 일반(hk02): 폐기 2건 적고 하나 취소 → 자기 사진 올림, 취소 · 남의 지점 · 이상한 이름 거절
  perform pg_temp.who(hk);
  insert into public.linen_log (b, kind, item, qty, why) values ('main', 'discard', 'large', 1, 'torn') returning id into d1;
  insert into public.linen_log (b, kind, item, qty, why) values ('main', 'discard', 'small', 1, 'stain') returning id into d2;
  insert into public.linen_log (b, kind, ref) values ('main', 'void', d2);
  p1 := 'SEOCHO/d/' || d1 || '.jpg'; p2 := 'SEOCHO/d/' || d2 || '.jpg';
  begin perform set_config('storage.operation', 'storage.object.upload', true); insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', p1, hk::text); out := out || E'\n[PASS] ① 적은 본인이 자기 폐기 사진 올림';
  exception when others then out := out || E'\n[FAIL] ① 본인 사진 못 올림: ' || sqlerrm; fails := fails + 1; end;
  begin perform set_config('storage.operation', 'storage.object.upload', true); insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', p2, hk::text); out := out || E'\n[FAIL] ① 취소된 기입 사진 올라감'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ① 취소된 기입 사진 거절'; end;
  begin perform set_config('storage.operation', 'storage.object.upload', true); insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', 'OTHER/d/' || d1 || '.jpg', hk::text); out := out || E'\n[FAIL] ① 남의 지점 이름'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ① 남의 지점 이름 거절'; end;
  begin perform set_config('storage.operation', 'storage.object.upload', true); insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', 'SEOCHO/d/abc.jpg', hk::text); out := out || E'\n[FAIL] ① 이상한 이름'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ① 이상한 이름 거절'; end;
  perform set_config('storage.operation', 'storage.object.get_authenticated', true);
  select count(*) into n from storage.objects where name = p1;
  ok := n = 1; out := out || format(E'\n[%s] ① 적은 본인: 읽기 %s', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  -- ② 키핑 부서장: 남의 폐기 사진 못 올림(적은 본인만), 읽기는 됨
  perform pg_temp.who(hkh);
  begin perform set_config('storage.operation', 'storage.object.upload', true); insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', 'SEOCHO/d/' || d1 || '-x.jpg', hkh::text); out := out || E'\n[FAIL] ② 부서장 이름 바꿔 올림'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ② 부서장: 다른 이름으로 올리기 거절'; end;
  begin perform set_config('storage.operation', 'storage.object.upload', true); insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', 'SEOCHO/d/' || gen_random_uuid() || '.jpg', hkh::text); out := out || E'\n[FAIL] ② 없는 폐기 id 올라감'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ② 없는 폐기 id 거절'; end;
  perform set_config('storage.operation', 'storage.object.get_authenticated', true);
  select count(*) into n from storage.objects where name = p1;
  ok := n = 1; out := out || format(E'\n[%s] ② 키핑 부서장: 읽기 %s', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  -- ③ 프론트 책임(폐기 확인하는 사람): 읽기 됨 / 프론트 일반: 0
  perform pg_temp.who(mn);
  perform set_config('storage.operation', 'storage.object.get_authenticated', true);
  select count(*) into n from storage.objects where name = p1;
  ok := n = 1; out := out || format(E'\n[%s] ③ 프론트 책임: 읽기 %s', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(fo);
  perform set_config('storage.operation', 'storage.object.get_authenticated', true);
  select count(*) into n from storage.objects where name = p1;
  ok := n = 0; out := out || format(E'\n[%s] ③ 프론트 일반: 읽기 %s', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  -- ④ 다른 키핑 일반(fo01을 잠시 키핑 일반으로): 남의 폐기 사진 읽기 0 · 올리기 거절
  perform pg_temp.who(null);
  update public.profiles set dept_id = hkdept, role = 'staff', lead = false where user_id = fo;
  perform pg_temp.who(fo);
  perform set_config('storage.operation', 'storage.object.get_authenticated', true);
  select count(*) into n from storage.objects where name = p1;
  ok := n = 0; out := out || format(E'\n[%s] ④ 다른 키핑 일반: 남의 폐기 사진 읽기 %s', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  begin perform set_config('storage.operation', 'storage.object.upload', true); insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', p2, fo::text); out := out || E'\n[FAIL] ④ 남의 폐기 사진 올라감'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ④ 다른 키핑 일반: 남의 폐기 사진 올리기 거절'; end;
  -- ⑤ 0049 규칙 그대로: d/가 아니면 읽기 판정 true
  perform pg_temp.who(null);
  ok := private.work_photo_read_ok('SEOCHO/t/abcdef1-1.jpg') and private.work_photo_read_ok('SEOCHO/l/abcdef1.jpg');
  out := out || format(E'\n[%s] ⑤ t/ · l/ 읽기 판정은 0049 그대로', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  raise exception E'시험 끝(되돌림) — 실패 %개%', fails, out;
end $t$;
