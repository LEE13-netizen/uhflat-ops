-- 결정 475(Miss = 빈방) 배포 뒤: 하루 당겨져 있던 손님 줄(입실일 = 어제)이 다음 연동에서 바른 입실일(오늘)로 바뀔 때 0099가 특이사항을 옮기는가
-- 시험 DB 전용(0099가 있어야 함). 가짜 손님만, 끝에서 일부러 오류를 내어 모두 되돌린다. 운영 DB에서는 돌리지 않는다.
do $t$
declare t date := (now() at time zone 'Asia/Seoul')::date; k jsonb; j jsonb; out text := ''; f int := 0; ok boolean; r record;
begin
  perform set_config('request.jwt.claims', '', true); perform set_config('request.jwt.claim.sub', '', true);
  select coalesce(jsonb_agg(jsonb_build_array(g.room_id, g.ci_date)), '[]') into k from public.guest_info g where g.branch_id = 'SEOCHO';
  -- 배포 전 꼴: 입실일이 어제(Miss 밤)로 당겨진 줄 둘(예약번호 있음 · 없음)
  j := public.guest_put_sync(jsonb_build_array(
    jsonb_build_object('room', 'main-T475-1', 'ci', t - 1, 'out', t + 2, 'name', '가짜칠오', 'resNo', 'ZZ-4750001'),
    jsonb_build_object('room', 'main-T475-2', 'ci', t - 1, 'out', t + 2, 'name', '가짜칠륙')), 'SEOCHO',
    jsonb_build_object('from', t, 'to', t + 7, 'keys', k || jsonb_build_array(jsonb_build_array('main-T475-1', t - 1), jsonb_build_array('main-T475-2', t - 1))));
  update public.guest_info g set note = '늦은 도착', note_at = now() - interval '1 hour' where g.branch_id = 'SEOCHO' and g.room_id like 'main-T475-%';
  -- 배포 뒤 첫 연동: 입실일 = 오늘
  j := public.guest_put_sync(jsonb_build_array(
    jsonb_build_object('room', 'main-T475-1', 'ci', t, 'out', t + 2, 'name', '가짜칠오', 'resNo', 'ZZ-4750001'),
    jsonb_build_object('room', 'main-T475-2', 'ci', t, 'out', t + 2, 'name', '가짜칠륙')), 'SEOCHO',
    jsonb_build_object('from', t, 'to', t + 7, 'keys', k || jsonb_build_array(jsonb_build_array('main-T475-1', t), jsonb_build_array('main-T475-2', t))));
  select n.note nn, n.gone_at ng, o.note oo, o.gone_at og into r from public.guest_info n join public.guest_info o on o.room_id = n.room_id and o.ci_date = t - 1 where n.room_id = 'main-T475-1' and n.ci_date = t;
  ok := r.nn = '늦은 도착' and r.ng is null and r.oo is null and r.og is not null; if not coalesce(ok, false) then f := f + 1; end if;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 예약번호 있음: 새 줄(오늘 입실)에 특이사항 · 옛 줄은 사라짐 표시만' || E'\n';
  select n.note nn, o.note oo, o.gone_at og into r from public.guest_info n join public.guest_info o on o.room_id = n.room_id and o.ci_date = t - 1 where n.room_id = 'main-T475-2' and n.ci_date = t;
  ok := r.oo = '늦은 도착' and r.og is not null; if not coalesce(ok, false) then f := f + 1; end if;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 예약번호 없음: 글은 옛 줄에 남음(지워지지 않음, 새 줄: ' || coalesce(r.nn, '빈칸') || ')' || E'\n';
  raise exception E'시험 끝(모두 되돌림) 실패 %\n%', f, out;
end $t$;
