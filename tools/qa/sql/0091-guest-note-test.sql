-- 0091 객실 특이사항 시험 — 시험 DB(uhc-ops-staging), 0091 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다
-- 계정: fo01(프론트) · hk.admin(키핑) · fm01(시설) · boss.test(OWNER) + 프로필 없는 가짜 uid(쓰기 거절 확인). 서약은 이 묶음 안에서만.
-- 손님 이름 · 번호는 지어낸 것, 객실은 시험용 *-T91-*. 로컬판 = 0091-guest-note-local-test.sql
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated')
    || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
create or replace function pg_temp.tryj(q text) returns jsonb language plpgsql as $w$
declare j jsonb;
begin execute q into j; return coalesce(j, '{}'::jsonb) || '{"_ok":true}'; exception when others then return jsonb_build_object('_err', sqlstate, 'msg', sqlerrm); end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; t date := (now() at time zone 'Asia/Seoul')::date; v int; n1 int; n2 int;
  fo uuid; fo2 uuid; hk uuid; fm uuid; own uuid; dFO uuid; dHK uuid; dFM uuid; gid uuid;
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  select id into dFM from public.departments where code = 'FM' and branch_id = 'SEOCHO';
  select user_id into fo from public.profiles where login_id = 'fo01'; select user_id into hk from public.profiles where login_id = 'hk.admin';
  select user_id into fm from public.profiles where login_id = 'fm01'; select user_id into own from public.profiles where login_id = 'boss.test'; fo2 := gen_random_uuid();
  if exists (select 1 from public.guest_info where room_id like '%-T91-%') then raise exception '시험 객실 *-T91-*에 이미 기록 있음'; end if;
  foreach gid in array array[fo, hk, fm, own] loop
    if not exists (select 1 from public.staff_pledges where user_id = gid and version >= 3) then
      perform pg_temp.who(gid); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', gid, 3, 'ko');
    end if;
  end loop;
  perform pg_temp.who(null);
  -- 가짜 예약: T91-1 투숙 중 · T91-2 오늘 입실(입실 전) · T91-3 노쇼 · T91-4 사라짐
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, src) values
    ('SEOCHO', 'main-T91-1', t - 1, t + 2, '가짜구일', 'ZZ-9100001', 'sheet'),
    ('SEOCHO', 'main-T91-2', t, t + 1, '가짜구이', 'ZZ-9100002', 'sheet'),
    ('SEOCHO', 'main-T91-3', t - 1, t + 1, '가짜구삼', 'ZZ-9100003', 'sheet'),
    ('SEOCHO', 'main-T91-4', t - 1, t + 1, '가짜구사', 'ZZ-9100004', 'sheet');
  update public.guest_info set noshow_at = now() where room_id = 'main-T91-3';

  -- 1 프론트가 쓰기: 전화번호 꼴 가림 · 날짜는 그대로 · 조회 기록 edit/note
  select version into v from public.guest_info where room_id = 'main-T91-1';
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.guest_note_set(%L, %L::date, %L, %s)', 'main-T91-1', t - 1, '  유아 동반, 연락 010-1234-5678 · 2026-12-20 10:30 체크아웃 늦음  ', v));
  perform pg_temp.who(null);
  ok := j ->> '_ok' = 'true' and j ->> 'note' = '유아 동반, 연락 [번호 가림] · 2026-12-20 10:30 체크아웃 늦음' and j ? 'noteAt'
    and exists (select 1 from public.guest_view_log where uid = fo and act = 'edit' and fields = array['note']);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 프론트 쓰기 · 번호 가림 · 날짜 그대로 · 조회 기록 — ' || coalesce(j ->> 'note', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 판(version)이 옛것이면 거절
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.guest_note_set(%L, %L::date, %L, %s)', 'main-T91-1', t - 1, '덮어쓰기', v));
  perform pg_temp.who(null);
  ok := j ->> '_err' = '40001';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 옛 판으로 쓰기 거절 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 키핑 · 서약 안 한 프론트 · 없는 줄은 쓰기 거절
  select version into v from public.guest_info where room_id = 'main-T91-2';
  perform pg_temp.who(hk);  j := pg_temp.tryj(format('select public.guest_note_set(%L, %L::date, %L, %s)', 'main-T91-2', t, '키핑', v));
  ok := j ->> '_err' = '42501';
  perform pg_temp.who(fo2); j := pg_temp.tryj(format('select public.guest_note_set(%L, %L::date, %L, %s)', 'main-T91-2', t, '서약전', v));
  ok := ok and j ->> '_err' = '42501';
  perform pg_temp.who(fo);  j := pg_temp.tryj(format('select public.guest_note_set(%L, %L::date, %L, %s)', 'main-T91-9', t, '없음', 1));
  ok := ok and j ->> '_err' = 'P0002';
  perform pg_temp.who(null);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 키핑 · 프로필 없는 계정 · 없는 줄 쓰기 거절' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 오늘 입실(입실 전) · 노쇼 줄에도 적어 둠(노쇼는 판에서 빠지는지 6에서)
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.guest_note_set(%L, %L::date, %L, %s)', 'main-T91-2', t, '늦은 도착 23시', v));
  perform pg_temp.who(null); select version into v from public.guest_info where room_id = 'main-T91-3'; perform pg_temp.who(fo);
  perform pg_temp.tryj(format('select public.guest_note_set(%L, %L::date, %L, %s)', 'main-T91-3', t - 1, '노쇼 줄 메모', v));
  perform pg_temp.who(null); select version into v from public.guest_info where room_id = 'main-T91-4'; perform pg_temp.who(fo);
  perform pg_temp.tryj(format('select public.guest_note_set(%L, %L::date, %L, %s)', 'main-T91-4', t - 1, '사라진 줄 메모', v));
  perform pg_temp.who(null);
  update public.guest_info set gone_at = now() where room_id = 'main-T91-4';
  ok := j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 오늘 입실 예정 줄에 쓰기' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 키핑 · 시설이 판 읽기: 글만(이름 · 예약번호 · 날짜 없음), 오늘 입실 전 방 포함
  select count(*) into n1 from public.guest_view_log where uid = hk and act = 'note';
  perform pg_temp.who(hk); j := pg_temp.tryj(format('select public.guest_note_board(%L::date)', t)); perform pg_temp.who(null);
  ok := j ->> '_ok' = 'true' and position('가짜' in j::text) = 0 and position('ZZ' in j::text) = 0
    and jsonb_path_exists(j, '$.rows[*] ? (@.room == "main-T91-1" && @.k == "in")')
    and jsonb_path_exists(j, '$.rows[*] ? (@.room == "main-T91-2" && @.note == "늦은 도착 23시")')
    and not exists (select 1 from jsonb_array_elements(j -> 'rows') e where e - 'room' - 'k' - 'note' <> '{}'::jsonb);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 키핑 판 읽기: 글만 · 오늘 입실 전 방 포함 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 노쇼 · 사라진 줄은 판에서 빠짐
  ok := not jsonb_path_exists(j, '$.rows[*] ? (@.room == "main-T91-3" || @.room == "main-T91-4")');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 노쇼 · 사라진 줄 빠짐' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 조회 기록: 부를 때 1줄, 30분 안 다시 부르면 늘지 않음 · 시설도 읽음
  perform pg_temp.who(hk); perform pg_temp.tryj(format('select public.guest_note_board(%L::date)', t)); perform pg_temp.who(null);
  select count(*) into n2 from public.guest_view_log where uid = hk and act = 'note';
  perform pg_temp.who(fm); j := pg_temp.tryj(format('select public.guest_note_board(%L::date)', t)); perform pg_temp.who(null);
  ok := n2 = n1 + 1 and j ->> '_ok' = 'true' and exists (select 1 from public.guest_view_log where uid = fm and act = 'note');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 조회 기록 1줄(30분 묶음) · 시설 읽기 — ' || n1 || '→' || n2 || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 기간 밖 · 공용(부서 PIN) 계정 거절
  perform pg_temp.who(hk); j := pg_temp.tryj(format('select public.guest_note_board(%L::date)', t + 5)); perform pg_temp.who(null);
  ok := j ->> '_err' = '22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 기간 밖 거절 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 빈 글 = 지움
  select version into v from public.guest_info where room_id = 'main-T91-2';
  perform pg_temp.who(fo); j := pg_temp.tryj(format('select public.guest_note_set(%L, %L::date, %L, %s)', 'main-T91-2', t, '   ', v)); perform pg_temp.who(null);
  ok := j ->> '_ok' = 'true' and (select note is null and note_at is null from public.guest_info where room_id = 'main-T91-2');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 빈 글 → 지움' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 10 옮김: 같은 예약번호가 다른 방으로 새로 들어오면 사라진 옛 줄(T91-4)의 특이사항이 따라감
  perform set_config('ops.sync_branch', 'SEOCHO', true);
  j := private.guest_upsert(jsonb_build_object('uid', null, 'dept', null),
        jsonb_build_object('room', 'main-T91-5', 'ci', t - 1, 'out', t + 1, 'name', '가짜구사', 'resNo', 'ZZ-9100004', 'src', 'sheet', 'from', 'resv'), null);
  ok := (select note = '사라진 줄 메모' from public.guest_info where room_id = 'main-T91-5');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 옮긴 예약에 특이사항 따라감 — ' || coalesce((select note from public.guest_info where room_id = 'main-T91-5'), 'null') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 11 감사 기록: note 값이 남음(가림 대상 아님) · 이름은 여전히 가림
  ok := exists (select 1 from private.biz_audit x where x.tbl = 'public.guest_info' and x.after::text like '%늦은 도착 23시%');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 감사 기록에 특이사항 값 남음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 12 200자 넘으면 잘림
  ok := length(private.guest_note_clean(repeat('가', 250))) = 200 and private.guest_note_clean('+82 10 1234 5678 문의') = '[번호 가림] 문의'
    and private.guest_note_clean('1203호 2명') = '1203호 2명';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 12 200자 · 해외 번호 가림 · 호수는 그대로' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'0091 시험 결과(되돌림): 통과 % / 실패 %\n%', npass, fails, out;
end $t$;
