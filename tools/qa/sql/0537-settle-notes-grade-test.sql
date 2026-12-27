-- 특이사항(대표 지시 537~539) 등급별 적기 · 상태 바꾸기 · 읽기 — 시험 DB(uhc-ops-staging)에서만. 새 계정 없음, 끝에서 일부러 오류를 내어 모두 되돌린다(결과 = 그 오류 글)
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated') || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; ok boolean; n int; m int; k text; kd text; can boolean; v uuid; msg text; got text;
  fo uuid; mn uuid; hk uuid; hkh uuid; leg uuid := gen_random_uuid(); fodept uuid; hkdept uuid; dn uuid; mnote uuid;
begin
  select user_id into fo from public.profiles where login_id = 'fo01'; select user_id into mn from public.profiles where login_id = 'mn01';
  select user_id into hk from public.profiles where login_id = 'hk02'; select user_id into hkh from public.profiles where login_id = 'hk.admin';
  if fo is null or mn is null or hk is null or hkh is null then raise exception '시험 계정이 없습니다'; end if;
  select id into fodept from public.departments where code = 'FO' and branch_id = 'SEOCHO'; select id into hkdept from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  update public.profiles set dept_id = fodept, role = 'staff', lead = false, active = true where user_id = fo;
  update public.profiles set dept_id = fodept, role = 'dept_admin', lead = false, active = true where user_id = mn;
  update public.profiles set dept_id = hkdept, role = 'staff', lead = false, active = true where user_id = hk;
  update public.profiles set dept_id = hkdept, role = 'dept_admin', lead = false, active = true where user_id = hkh;
  insert into public.app_settings (branch_id, legacy_dept_login) values ('SEOCHO', true) on conflict (branch_id) do update set legacy_dept_login = true;
  -- 바탕: 프론트 일반이 적은 일일 1줄, 부서장이 적은 월 1줄(2031년 = 실제 자료 없는 달)
  perform pg_temp.who(fo); insert into public.settle_issues (branch_id, occurred_on, kind, room, res_last4, amount_before, amount_after, cause, evidence_note, status) values ('SEOCHO', '2031-01-05', 'daily', '504', '6666', 90000, 0, '[환불 대기|아고다] 시험 글', '처리 예정 2031-01-20', '미처리') returning id into dn;
  perform pg_temp.who(mn); insert into public.settle_issues (branch_id, occurred_on, kind, cause, status) values ('SEOCHO', '2031-01-05', 'month', '값불일치 — 시험 글', '미처리') returning id into mnote;
  -- 누구 · 종류 → 되나(적기 = 읽기 = 상태 바꾸기)
  for k, kd, can in select * from (values ('fo','daily',true),('fo','month',false),('foh','daily',true),('foh','month',true),('leg','daily',true),('leg','month',false),('hk','daily',false),('hk','month',false),('hkh','daily',false),('hkh','month',false)) t(a,b,c) loop
    case k when 'fo' then perform pg_temp.who(fo); when 'foh' then perform pg_temp.who(mn); when 'leg' then perform pg_temp.who(leg, '{"dept":"FO"}'); when 'hk' then perform pg_temp.who(hk); else perform pg_temp.who(hkh); end case;
    v := null; msg := '';
    begin insert into public.settle_issues (branch_id, occurred_on, kind, cause, status) values ('SEOCHO', '2031-01-06', kd, '이상 없음 확인', '처리') returning id into v; exception when others then msg := sqlstate; end;
    select count(*) into n from public.settle_issues where id = case kd when 'daily' then dn else mnote end;                              -- 다른 사람이 적은 것 읽기
    begin update public.settle_issues set status = case status when '처리' then '미처리' else '처리' end where id = case kd when 'daily' then dn else mnote end; get diagnostics m = row_count; exception when others then m := -1; end;
    ok := (v is not null) = can and (n = 1) = can and (m = 1) = can; if not ok then fails := fails + 1; end if;
    out := out || format(E'\n[%s] %s · %s: 적기 %s%s · 남이 적은 것 읽기 %s · 상태 바꾸기 %s(기대 %s)', case when ok then 'PASS' else 'FAIL' end, k, kd, v is not null, case when msg <> '' then ' ' || msg else '' end, n = 1, m = 1, can);
  end loop;
  -- 지우기는 누구도 못 함 · 이력이 남음
  perform pg_temp.who(mn); begin delete from public.settle_issues where id = dn; get diagnostics m = row_count; exception when others then m := 0; end;
  select count(*) into n from public.settle_issue_log where issue_id = dn and field = 'status'; ok := m = 0 and n = 3; if not ok then fails := fails + 1; end if;
  out := out || format(E'\n[%s] 지우기 %s줄 · 상태 이력 %s줄(기대 0 · 3)', case when ok then 'PASS' else 'FAIL' end, m, n);
  -- 마감된 달: 프론트 일반은 적기 · 상태 바꾸기 모두 거절 + 까닭 글
  perform pg_temp.who(null); insert into public.settle_month_close (branch_id, ym, round) values ('SEOCHO', '2031-01', 1);
  perform pg_temp.who(fo); msg := ''; got := '';
  begin insert into public.settle_issues (branch_id, occurred_on, kind, cause) values ('SEOCHO', '2031-01-07', 'daily', '[기타] 늦게'); exception when others then msg := sqlerrm; end;
  begin update public.settle_issues set status = '처리' where id = dn; exception when others then got := sqlerrm; end;
  ok := msg like '%마감%' and got like '%마감%'; if not ok then fails := fails + 1; end if; out := out || format(E'\n[%s] 마감된 달(프론트 일반): 적기 "%s" · 상태 "%s"', case when ok then 'PASS' else 'FAIL' end, msg, got);
  perform pg_temp.who(null);
  raise exception '시험 끝(일부러 되돌림) — FAIL % %', fails, out;
end $t$;
