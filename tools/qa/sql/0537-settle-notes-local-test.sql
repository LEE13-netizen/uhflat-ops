-- 특이사항 앞머리 · 처리 예정일 · 상태 바꾸기가 지금 서버 규칙(0033 settle_issue_guard)을 지나는지 — 빈 로컬 PostgreSQL에서만(운영 · 시험 DB 아님). 끝에 되돌림
--   쓰는 법: 빈 로컬 DB에 0033의 표(settle_files · runs · issues · issue_log · month_close)와 settle_issue_guard, 가짜 auth.uid() · fb_branch() · settle_manage_ok()=false를 먼저 넣고 psql -v ON_ERROR_STOP=1 -f 이 파일
begin;
do $$
declare v uuid; r record; t text;
begin
  insert into public.settle_issues (branch_id, occurred_on, kind, room, res_last4, amount_before, amount_after, cause, evidence_note)
    values ('x', '2026-11-05', 'daily', '504', '6666', 90000, 0, '[환불 대기|아고다] 손님 취소, 90,000원 환불 확인 전', '처리 예정 2026-11-20') returning id into v;
  select * into r from public.settle_issues where id = v;
  if r.status <> '미처리' or r.version <> 1 or r.period <> '2026-11' or r.created_by is null then raise exception 'FAIL 1 저장'; end if;
  raise notice 'PASS 1 앞머리 · 처리 예정일 저장, 처음 상태 = 미처리';
  update public.settle_issues set status = '처리' where id = v and version = 1;
  select count(*) as n, min(field) as f into r from public.settle_issue_log where issue_id = v;
  if r.n <> 1 or r.f <> 'status' then raise exception 'FAIL 2 이력'; end if;
  update public.settle_issues set status = '미처리' where id = v and version = 1;
  if found then raise exception 'FAIL 2 옛 판으로 덮어씀'; end if;
  raise notice 'PASS 2 상태 바꾸기 = 이력 1줄, 옛 판으로는 0줄';
  foreach t in array array['[기타] 010-0000-0000 으로 연락', '[기타] 예약번호 123456789'] loop
    begin insert into public.settle_issues (branch_id, occurred_on, kind, cause) values ('x', '2026-11-05', 'daily', t); raise exception 'FAIL 3 %', t; exception when sqlstate '22023' then null; end;
  end loop;
  raise notice 'PASS 3 전화 · 긴 번호는 거절(22023)';
  insert into public.settle_issues (branch_id, occurred_on, kind, cause) values ('x', '2026-11-12', 'daily', '[요율 변경] 예약 없이 적음');
  raise notice 'PASS 4 객실 · 번호 · 금액 없이도 저장';
  insert into public.settle_month_close (branch_id, ym, round) values ('x', '2026-11', 1);
  begin insert into public.settle_issues (branch_id, occurred_on, kind, cause) values ('x', '2026-11-12', 'daily', '[기타] 늦게 적음'); raise exception 'FAIL 5'; exception when sqlstate '42501' then if sqlerrm not like '%마감%' then raise; end if; end;
  begin update public.settle_issues set status = '처리' where id = v; raise exception 'FAIL 5b'; exception when sqlstate '42501' then if sqlerrm not like '%마감%' then raise; end if; end;
  raise notice 'PASS 5 마감된 달은 적기 · 상태 바꾸기 모두 거절(관리만), 까닭 글에 "마감"';
end $$;
rollback;
