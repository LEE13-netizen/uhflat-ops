-- 0068 예약자 정보 겹침 근본 수정(결정 238) 시험 — 시험 DB(uhc-ops-staging), 0028 · 0050 · 0054 · 0066 · 0068 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다
-- 손님 이름은 지어낸 것, 객실은 시험용 Z* · T68-*. 연동 부분은 시험 지점(zz68)을 만들어 그 안에서만, 판 부분은 fo01 계정 · 그 지점의 T68-* 방만 본다.
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; t date := (now() at time zone 'Asia/Seoul')::date; br text := 'zz68'; r jsonb; i int; x record; fo uuid; B text; bd jsonb; fm text := '';
begin
  insert into public.branches(id, name) values (br, '시험0068');
  -- ① 처음 넣기(연동, p_seen 없음): 같은 방 Z1에 입실일이 다른 두 줄(겹침)
  r := public.guest_put_sync(jsonb_build_array(
    jsonb_build_object('room','Z1','ci',t-2,'out',t+2,'name','가짜A','phones','[]'::jsonb),
    jsonb_build_object('room','Z1','ci',t-1,'out',t+3,'name','가짜B','phones','[]'::jsonb),
    jsonb_build_object('room','Z2','ci',t-1,'out',t+1,'name','가짜C','phones','[]'::jsonb),
    jsonb_build_object('room','Z3','ci',t-1,'out',t+2,'name','가짜D','phones','[]'::jsonb),
    jsonb_build_object('room','Z4','ci',t-3,'out',t+1,'name','가짜E','phones','[]'::jsonb),
    jsonb_build_object('room','Z5','ci',t+3,'out',t+5,'name','가짜F','phones','[]'::jsonb),
    jsonb_build_object('room','Z6','ci',t-1,'out',t+2,'name','가짜G','phones','[]'::jsonb)), br, null);
  update public.guest_info set src = 'manual' where branch_id = br and room_id = 'Z2';                        -- 직접 넣은 줄(결정 94)
  update public.guest_info set moved_from = 'Z9', moved_at = now() where branch_id = br and room_id = 'Z3';    -- OPS에서 옮긴 줄(결정 158)
  update public.guest_info set co_at = now() where branch_id = br and room_id = 'Z4';                         -- 퇴실 처리한 줄
  -- ② 연동: 읽은 숙박 = Z1(t-2, 퇴실일 t+1로 짧아짐) · Z6
  r := public.guest_put_sync(jsonb_build_array(jsonb_build_object('room','Z1','ci',t-2,'out',t+1,'name','가짜A','phones','[]'::jsonb),
         jsonb_build_object('room','Z6','ci',t-1,'out',t+2,'name','가짜G','phones','[]'::jsonb)), br,
         jsonb_build_object('from', t, 'to', t+7, 'keys', jsonb_build_array(jsonb_build_array('Z1', t-2), jsonb_build_array('Z6', t-1))));
  select string_agg(room_id || '@' || (ci_date - t) || '~' || (plan_out - t) || case when gone_at is null then '' else ':gone' end, ' ' order by room_id, ci_date)
    into out from public.guest_info where branch_id = br;
  if out = 'Z1@-2~1 Z1@-1~3:gone Z2@-1~1 Z3@-1~2 Z4@-3~1 Z5@3~5:gone Z6@-1~2' and (r ->> 'goneCur')::int = 1 and (r ->> 'gone')::int = 1
  then npass := npass + 1; else fails := fails + 1; fm := fm || ' ②' || out || r::text; end if;
  -- ③ 다시 나타나면 사라짐이 풀림
  r := public.guest_put_sync(jsonb_build_array(jsonb_build_object('room','Z1','ci',t-1,'out',t+3,'name','가짜B','phones','[]'::jsonb)), br, null);
  if (select gone_at is null from public.guest_info where branch_id = br and room_id = 'Z1' and ci_date = t-1) then npass := npass + 1; else fails := fails + 1; fm := fm || ' ③'; end if;
  -- ④ 사람이 고친 퇴실일은 잠기고 연동이 덮지 않음
  perform set_config('ops.sync_branch', br, true);
  select version into i from public.guest_info where branch_id = br and room_id = 'Z6';
  r := private.guest_upsert(jsonb_build_object('uid', null), jsonb_build_object('room','Z6','ci',t-1,'out',t+4,'src','manual','name','가짜G'), i);
  r := public.guest_put_sync(jsonb_build_array(jsonb_build_object('room','Z6','ci',t-1,'out',t+2,'name','가짜G','phones','[]'::jsonb)), br, null);
  if (select plan_out = t+4 and 'plan_out' = any(locked) from public.guest_info where branch_id = br and room_id = 'Z6') then npass := npass + 1; else fails := fails + 1; fm := fm || ' ④'; end if;
  -- ⑤ 멈춤: 투숙 중 줄 대부분이 안 보이면 적지 않음 · ⑥ 1회 정리 표시가 있으면 한 번만 적고 표시를 지움
  for i in 1..12 loop
    r := public.guest_put_sync(jsonb_build_array(jsonb_build_object('room','Y'||i,'ci',t-1,'out',t+2,'name','가짜','phones','[]'::jsonb)), br, null);
  end loop;
  r := public.guest_put_sync('[]'::jsonb, br, jsonb_build_object('from', t, 'to', t+7, 'keys', '[]'::jsonb));
  if (r ->> 'goneCurHold')::int > 10 and (r ->> 'goneCur')::int = 0 then npass := npass + 1; else fails := fails + 1; fm := fm || ' ⑤' || r::text; end if;
  insert into private.guest_sweep_once(branch_id, until) values (br, now() + interval '1 hour');
  r := public.guest_put_sync('[]'::jsonb, br, jsonb_build_object('from', t, 'to', t+7, 'keys', '[]'::jsonb));
  if (r ->> 'forced')::boolean and (r ->> 'goneCur')::int > 10 and not exists (select 1 from private.guest_sweep_once where branch_id = br)
     and exists (select 1 from public.guest_info where branch_id = br and room_id = 'Z2' and gone_at is null)
     and exists (select 1 from public.guest_info where branch_id = br and room_id = 'Z3' and gone_at is null)
  then npass := npass + 1; else fails := fails + 1; fm := fm || ' ⑥' || r::text; end if;
  -- ⑦ 판(fo01): 방 · 구분마다 한 줄, 같은 구분에 이름이 다르면 dup, 같은 날 나감 + 묵음은 두 줄(겹침 아님)
  select user_id into fo from public.profiles where login_id = 'fo01';
  perform pg_temp.who(fo); B := private.fb_branch();
  if not exists (select 1 from public.staff_pledges where user_id = fo and version >= 3) then
    insert into public.staff_pledges (branch_id, user_id, version, lang) values (B, fo, 3, 'ko');
  end if;
  perform pg_temp.who(null);
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, src, version) values
    (B, 'T68-1', t-2, t+2, '가짜옛', 'sheet', 1), (B, 'T68-1', t-1, t+2, '가짜새', 'sheet', 1),
    (B, 'T68-2', t-3, t, '가짜나감', 'sheet', 1), (B, 'T68-2', t-1, t+3, '가짜묵음', 'sheet', 1),
    (B, 'T68-3', t-2, t+1, '가짜같음', 'sheet', 1), (B, 'T68-3', t-1, t+1, '가짜같음', 'sheet', 1);
  perform pg_temp.who(fo);
  bd := public.guest_board(t);
  perform pg_temp.who(null);
  select string_agg((e ->> 'room') || ':' || (e ->> 'k') || ':' || (e ->> 'name') || coalesce(':' || (e ->> 'dup'), ''), ' ' order by e ->> 'room', e ->> 'k')
    into out from jsonb_array_elements(bd -> 'rows') e where e ->> 'room' like 'T68-%';
  if out = 'T68-1:in:가짜새:true T68-2:in:가짜묵음 T68-2:out:가짜나감 T68-3:in:가짜같음' then npass := npass + 1; else fails := fails + 1; fm := fm || ' ⑦' || coalesce(out, '-'); end if;
  -- ⑧ 객실 창(guest_get): 사라진 줄보다 살아 있는 줄 먼저
  update public.guest_info set gone_at = now() where branch_id = B and room_id = 'T68-1' and ci_date = t-1;
  perform pg_temp.who(fo);
  r := public.guest_get('T68-1', t);
  perform pg_temp.who(null);
  if r -> 'row' ->> 'name' = '가짜옛' then npass := npass + 1; else fails := fails + 1; fm := fm || ' ⑧' || coalesce(r -> 'row' ->> 'name', '-'); end if;
  raise exception '0068 시험: 통과 % · 실패 % — % (일부러 되돌림)', npass, fails, fm;
end $t$;
