-- 0099 특이사항이 예약을 따라감 — 로컬 PostgreSQL(bash tools/qa/sql/local-pg.sh tools/qa/sql/0099-guest-note-carry-test.sql) · 시험 DB 겸용
-- 가짜 손님만(직원 계정을 만들지 않음). 연동 함수(guest_put_sync)를 실제 순서대로 부른다. 끝에서 일부러 오류를 내어 모두 되돌린다. 운영 DB에서는 돌리지 않는다.
do $l$ begin   -- 로컬 전용: 0045가 로컬에서 끝까지 올라가지 않아(예약 작업 확장 없음) 빠진 한 줄. 시험 DB는 이미 비울 수 있는 칸이라 건너뜀
  if exists (select 1 from pg_attribute where attrelid = 'public.guest_view_log'::regclass and attname = 'uid' and attnotnull) then alter table public.guest_view_log alter column uid drop not null; end if;
end $l$;
create or replace function pg_temp.r99(room text, ci date, o date, res text) returns jsonb language sql as $w$
  select jsonb_build_object('room', room, 'ci', ci, 'out', o, 'name', '가짜구구', 'resNo', res) $w$;
-- 연동 1번: 읽은 줄 = 저장할 줄 + 바뀌지 않은 줄(열쇠만). 다른 줄을 건드리지 않게 이 시험의 줄이 아닌 것은 모두 "읽음"으로 넣는다
create or replace function pg_temp.sync99(rows jsonb, keep jsonb default '[]') returns jsonb language plpgsql as $w$
declare t date := (now() at time zone 'Asia/Seoul')::date; k jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_array(g.room_id, g.ci_date)), '[]') into k from public.guest_info g where g.branch_id = 'SEOCHO' and g.room_id not like 'main-T99-%';
  k := k || keep || coalesce((select jsonb_agg(jsonb_build_array(r ->> 'room', r ->> 'ci')) from jsonb_array_elements(rows) r), '[]');
  return public.guest_put_sync(rows, 'SEOCHO', jsonb_build_object('from', t - 45, 'to', t + 90, 'keys', k));
end $w$;
create or replace function pg_temp.n99(room text, d int) returns text language sql as $w$
  select g.note from public.guest_info g where g.branch_id = 'SEOCHO' and g.room_id = 'main-T99-' || room and g.ci_date = (now() at time zone 'Asia/Seoul')::date + d $w$;
create or replace function pg_temp.set99(room text, d int, v text, ago interval default '1 day') returns void language sql as $w$
  update public.guest_info g set note = v, note_at = now() - ago, updated_at = now() - ago where g.branch_id = 'SEOCHO' and g.room_id = 'main-T99-' || room and g.ci_date = (now() at time zone 'Asia/Seoul')::date + d $w$;
do $t$
declare out text := ''; f int := 0; n int := 0; ok boolean; j jsonb; t date := (now() at time zone 'Asia/Seoul')::date; long text := repeat('가', 150); v text;
begin
  perform set_config('request.jwt.claims', '', true); perform set_config('request.jwt.claim.sub', '', true);

  -- 1 앞으로 올 예약: 방만 바뀜
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-1', t + 5, t + 7, 'ZZ-9900001'))); perform pg_temp.set99('1', 5, '늦은 도착');
  j := pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-2', t + 5, t + 7, 'ZZ-9900001')));
  ok := pg_temp.n99('2', 5) = '늦은 도착' and pg_temp.n99('1', 5) is null and (j ->> 'moved')::int = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 앞으로 올 예약 방 바뀜 → 특이사항 따라감 — ' || coalesce(pg_temp.n99('2', 5), '사라짐') || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 2 같은 방, 날짜만 바뀜(시각 · 쓴 사람 칸도 그대로)
  j := pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-2', t + 8, t + 9, 'ZZ-9900001')));
  ok := pg_temp.n99('2', 8) = '늦은 도착' and (select g.note_at < now() from public.guest_info g where g.room_id = 'main-T99-2' and g.ci_date = t + 8);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 날짜만 바뀜 → 따라감 · 적은 시각 그대로' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 3 새 줄에 이미 다른 글이 있으면 둘 다 남음(더 나중 글이 앞)
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-3', t + 5, t + 7, 'ZZ-9900003'), pg_temp.r99('main-T99-4', t + 5, t + 7, 'ZZ-9900003')));
  perform pg_temp.set99('3', 5, '유아 침대', '2 days'); perform pg_temp.set99('4', 5, '높은 층', '1 day');
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-4', t + 5, t + 7, 'ZZ-9900003')));
  v := pg_temp.n99('4', 5); ok := v = '높은 층 / 유아 침대';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 양쪽에 글 → 둘 다 남음 — ' || coalesce(v, 'null') || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 4 같은 글이면 두 번 적지 않음
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-5', t + 5, t + 7, 'ZZ-9900005'), pg_temp.r99('main-T99-6', t + 5, t + 7, 'ZZ-9900005')));
  perform pg_temp.set99('5', 5, '조용한 방'); perform pg_temp.set99('6', 5, '조용한 방');
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-6', t + 5, t + 7, 'ZZ-9900005')));
  ok := pg_temp.n99('6', 5) = '조용한 방';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 같은 글은 한 번만 — ' || coalesce(pg_temp.n99('6', 5), 'null') || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 5 합치면 200자를 넘음 → 옛 줄을 지우지 않고 "사라짐" 표시로 남김(글을 자르지 않음), 다음 연동에도 그대로
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-7', t + 5, t + 7, 'ZZ-9900007'), pg_temp.r99('main-T99-8', t + 5, t + 7, 'ZZ-9900007')));
  perform pg_temp.set99('7', 5, long); perform pg_temp.set99('8', 5, repeat('나', 150));
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-8', t + 5, t + 7, 'ZZ-9900007')));
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-8', t + 5, t + 7, 'ZZ-9900007')));
  ok := pg_temp.n99('7', 5) = long and pg_temp.n99('8', 5) = repeat('나', 150) and (select g.gone_at is not null from public.guest_info g where g.room_id = 'main-T99-7' and g.ci_date = t + 5);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 200자 넘음 → 두 줄 모두 남음(다음 연동에도)' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 6 투숙 중 손님: 같은 연동 안에서 바로 따라감 · 옛 줄은 남고 표시만
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-9', t - 1, t + 3, 'ZZ-9900009'))); perform pg_temp.set99('9', -1, '수건 자주');
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-10', t - 1, t + 3, 'ZZ-9900009')));
  ok := pg_temp.n99('10', -1) = '수건 자주' and (select g.gone_at is not null and g.note is null from public.guest_info g where g.room_id = 'main-T99-9' and g.ci_date = t - 1);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 투숙 중 방 바뀜 → 같은 연동에서 바로 — ' || coalesce(pg_temp.n99('10', -1), '아직 없음') || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 7 옮긴 뒤 직원이 지운 글은 다음 연동에 되살아나지 않음
  update public.guest_info set note = null, note_at = null where room_id = 'main-T99-10';
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-10', t - 1, t + 3, 'ZZ-9900009')));
  ok := pg_temp.n99('10', -1) is null;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 지운 글이 되살아나지 않음 — ' || coalesce(pg_temp.n99('10', -1), 'null') || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 8 한 예약번호에 방 둘: 한 방만 옮기면 새로 나타난 방으로 감(그대로인 방의 글은 안 바뀜)
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-11', t + 5, t + 7, 'ZZ-9900011'), pg_temp.r99('main-T99-12', t + 5, t + 7, 'ZZ-9900011')));
  perform pg_temp.set99('11', 5, '아기 의자'); perform pg_temp.set99('12', 5, null);
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-12', t + 5, t + 7, 'ZZ-9900011'), pg_temp.r99('main-T99-13', t + 5, t + 7, 'ZZ-9900011')));
  ok := pg_temp.n99('13', 5) = '아기 의자' and pg_temp.n99('12', 5) is null;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 방 둘인 예약: 새 방으로만 — 12=' || coalesce(pg_temp.n99('12', 5), 'null') || ' 13=' || coalesce(pg_temp.n99('13', 5), 'null') || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 9 취소(옮긴 곳 없음) · 예약번호 없음 → 옛 줄에 글 그대로
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-14', t + 5, t + 7, 'ZZ-9900014'), pg_temp.r99('main-T99-15', t + 5, t + 7, null)));
  perform pg_temp.set99('14', 5, '취소될 글'); perform pg_temp.set99('15', 5, '번호 없는 글');
  perform pg_temp.sync99('[]');
  ok := pg_temp.n99('14', 5) = '취소될 글' and pg_temp.n99('15', 5) = '번호 없는 글';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 취소 · 예약번호 없음 → 글 그대로' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 10 사라졌던 미래 예약이 며칠 뒤 다른 방에 다시 나타남(guest_upsert 쪽 지우기) — 새 줄에 먼저 적은 글이 있어도 둘 다 남음
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-16', t + 5, t + 7, null))); perform pg_temp.set99('16', 5, '새 글', '1 hour');
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-16', t + 5, t + 7, 'ZZ-9900014')));
  v := pg_temp.n99('16', 5); ok := v = '새 글 / 취소될 글' and not exists (select 1 from public.guest_info g where g.room_id = 'main-T99-14');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 다시 나타난 예약 → 둘 다 남음 — ' || coalesce(v, 'null') || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 12 방 · 날짜가 함께 바뀜
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-17', t + 5, t + 7, 'ZZ-9900017'))); perform pg_temp.set99('17', 5, '생일');
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-18', t + 9, t + 12, 'ZZ-9900017')));
  ok := pg_temp.n99('18', 9) = '생일' and pg_temp.n99('17', 5) is null;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 12 방 · 날짜 둘 다 바뀜 → 따라감' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 13 예약번호 없는 손님: 같은 이름이 다른 방에 나타나도 짐작으로 옮기지 않음(글은 옛 줄에 남음)
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-19', t + 5, t + 7, null))); perform pg_temp.set99('19', 5, '번호 없음');
  perform pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-20', t + 5, t + 7, null)));
  ok := pg_temp.n99('20', 5) is null and pg_temp.n99('19', 5) = '번호 없음';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 13 예약번호 없음 → 짐작으로 옮기지 않음' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 11 한꺼번에 많이 사라짐(읽기 잘못, 멈춤 장치) → 아무것도 옮기지 · 지우지 않음
  perform pg_temp.sync99((select jsonb_agg(pg_temp.r99('main-T99-' || i, t + 20, t + 22, 'ZZ-99010' || i)) from generate_series(30, 59) i));
  update public.guest_info set note = '멈춤 시험' where room_id between 'main-T99-30' and 'main-T99-59';
  if (select count(*) from public.guest_info g where g.branch_id = 'SEOCHO' and g.ci_date > t and g.room_id not like 'main-T99-%') < 60 then
    j := pg_temp.sync99(jsonb_build_array(pg_temp.r99('main-T99-60', t + 20, t + 22, 'ZZ-9901030')));
    ok := (j ->> 'goneHold') is not null and pg_temp.n99('30', 20) = '멈춤 시험' and pg_temp.n99('60', 20) is null;
    out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 많이 사라짐 = 멈춤 → 그대로' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  else out := out || '[건너뜀] 11 다른 예약이 많아 멈춤 비율을 만들 수 없음' || E'\n'; end if;

  raise exception E'0099 시험 결과(되돌림): 통과 % / 실패 %\n%', n, f, out;
end $t$;
