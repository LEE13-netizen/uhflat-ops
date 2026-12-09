-- 0050 되돌리기: 손님 장부 → 0045 · 0028 상태로(함수 · 판만). 2026-12-09
-- 주의(설계 10-2): 되돌리면 기한이 30일 · 14일로 돌아가, 다음 04:10(또는 다음 읽기)에 퇴실 30일 넘은 줄 · 14일 넘은 연락처가 지워진다 = 1년 보관 포기.
-- 지우지 않는 것(기록 보존): 새 칸 platform · gone_at · sheet_pos · locked와 그 값, guest_view_log의 search · book · recon 줄(검사를 NOT VALID로 되돌림),
--   guest_info_ci 색인. 조회 기록 act 검사는 새 값(search · book · recon)을 그대로 허용(이미 남은 줄 보존). 서약 판 3에 동의한 직원은 판 2 확인도 그대로 통과(판 이상 동의).
-- 순서: 서버 함수 gsheet-resv가 p_seen을 보내는 판이면 먼저 그 함수를 0045 판으로 되돌린다(아니면 guest_put_sync 호출이 실패).
drop function if exists public.guest_search(text, date, date, text, text);
drop function if exists public.guest_recon(date, date);
drop function if exists public.guest_heavy();
drop function if exists public.guest_put_sync(jsonb, text, jsonb);
alter table public.guest_view_log drop constraint if exists guest_view_log_act_check;
alter table public.guest_view_log add constraint guest_view_log_act_check check (act in ('view','list','edit','import','search','book','recon')) ;


create or replace function private.guest_phone_due(g public.guest_info)
returns timestamptz language sql stable set search_path = '' as $f$
  select least(private.guest_kst(g.plan_out, 14), g.co_at + interval '14 days', g.noshow_at + interval '14 days')
$f$;

create or replace function private.guest_row_due(g public.guest_info)
returns timestamptz language sql stable set search_path = '' as $f$
  select least(private.guest_kst(g.plan_out, 30), g.noshow_at + interval '30 days')
$f$;

create or replace function private.guest_actor()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb;
begin
  a := private.ops_actor();
  if a is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  if a ->> 'kind' <> 'personal' then
    raise exception '공용 계정으로는 예약자 정보를 볼 수 없습니다. 개인 계정으로 들어와 주십시오.' using errcode = '42501';
  end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or a ->> 'dept' in ('FO','MG')) then
    raise exception '예약자 정보는 프론트 · 관리만 볼 수 있습니다.' using errcode = '42501';
  end if;
  if not coalesce(private.pledge_ok(private.pledge_cur()), false) then
    raise exception '개인정보 보호 서약(판 2)에 동의한 뒤 볼 수 있습니다.' using errcode = '42501', hint = 'pledge';
  end if;
  if private.fb_branch() is null then raise exception '지점을 알 수 없습니다.' using errcode = '42501'; end if;
  return a;
end $f$;

create or replace function private.guest_row(g public.guest_info)
returns jsonb language sql stable set search_path = '' as $f$
  select jsonb_build_object('room', g.room_id, 'ci', g.ci_date, 'out', g.plan_out,
    'name', g.name, 'resNo', g.res_no,
    'phone1', g.phone1, 'phone1Src', g.phone1_src, 'phone2', g.phone2, 'phone2Src', g.phone2_src,
    'checkedOut', g.co_at is not null, 'version', g.version)
$f$;

create or replace function private.guest_upsert(a jsonb, p jsonb, p_version int)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare b text := coalesce(private.fb_branch(), case when auth.uid() is null then nullif(current_setting('ops.sync_branch', true), '') end); g public.guest_info; ph jsonb; manual boolean; cur jsonb;
  v_room text := nullif(btrim(p ->> 'room'), ''); v_ci date := (p ->> 'ci')::date; v_out date := (p ->> 'out')::date;
  v_src text := coalesce(p ->> 'src', 'manual'); f text[] := '{}';
begin
  if v_room is null or v_ci is null or v_out is null then raise exception '객실 · 입실일 · 퇴실일이 필요합니다.' using errcode = '22023'; end if;
  manual := v_src = 'manual';
  select * into g from public.guest_info x where x.branch_id = b and x.room_id = v_room and x.ci_date = v_ci for update;
  if found then
    if manual and p_version is distinct from g.version then
      raise exception '다른 기기에서 먼저 고쳤습니다. 다시 열어 확인해 주십시오.' using errcode = '40001';
    end if;
    -- 기한 확인은 바뀐 퇴실일 기준
    g.plan_out := greatest(g.plan_out, v_out);
    if manual then g.plan_out := v_out; end if;
  else
    g.branch_id := b; g.room_id := v_room; g.ci_date := v_ci; g.plan_out := v_out; g.src := v_src; g.version := 0;
  end if;
  if private.guest_row_due(g) <= now() then
    raise exception '퇴실 30일이 지난 예약은 저장하지 않습니다.' using errcode = '22023';
  end if;
  if p ? 'name' and (manual or (nullif(btrim(p ->> 'name'), '') is not null and p ->> 'from' is distinct from 'clean')) then
    if g.name is distinct from nullif(btrim(p ->> 'name'), '') then f := f || 'name'::text; end if;
    g.name := nullif(btrim(p ->> 'name'), '');
  end if;
  if p ? 'resNo' and (manual or (nullif(btrim(p ->> 'resNo'), '') is not null and p ->> 'from' is distinct from 'clean')) then
    if g.res_no is distinct from nullif(btrim(p ->> 'resNo'), '') then f := f || 'res_no'::text; end if;
    g.res_no := nullif(btrim(p ->> 'resNo'), '');
  end if;
  if p ? 'phones' then
    if private.guest_phone_due(g) <= now() then
      if jsonb_array_length(coalesce(p -> 'phones', '[]'::jsonb)) > 0 and manual then
        raise exception '퇴실 14일이 지나 연락처는 저장하지 않습니다.' using errcode = '22023';
      end if;
    else
      cur := '[]'::jsonb;
      if g.phone1 is not null then cur := cur || jsonb_build_array(jsonb_build_object('n', g.phone1, 's', g.phone1_src)); end if;
      if g.phone2 is not null then cur := cur || jsonb_build_array(jsonb_build_object('n', g.phone2, 's', g.phone2_src)); end if;
      ph := private.guest_phones(cur, p -> 'phones', manual);
      if ph is distinct from cur then f := f || 'phone'::text; end if;
      g.phone1 := ph -> 0 ->> 'n'; g.phone1_src := ph -> 0 ->> 's';
      g.phone2 := ph -> 1 ->> 'n'; g.phone2_src := ph -> 1 ->> 's';
    end if;
  end if;
  if g.id is null then
    insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, phone1, phone1_src, phone2, phone2_src, src, updated_by, version)
    values (b, v_room, v_ci, g.plan_out, g.name, g.res_no, g.phone1, g.phone1_src, g.phone2, g.phone2_src, v_src, (a ->> 'uid')::uuid, 1)
    returning * into g;
  elsif cardinality(f) > 0 or g.plan_out is distinct from (select x.plan_out from public.guest_info x where x.id = g.id) then
    update public.guest_info x set plan_out = g.plan_out, name = g.name, res_no = g.res_no,
           phone1 = g.phone1, phone1_src = g.phone1_src, phone2 = g.phone2, phone2_src = g.phone2_src,
           updated_at = now(), updated_by = (a ->> 'uid')::uuid, version = x.version + 1
     where x.id = g.id returning * into g;
  end if;
  return jsonb_build_object('row', private.guest_row(g), 'fields', to_jsonb(f));
end $f$;

create or replace function public.guest_put_sync(p_rows jsonb, p_branch text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare e jsonb; ok int := 0; skip int := 0; changed int := 0; r jsonb; a jsonb := jsonb_build_object('uid', null, 'dept', 'SYS');
begin
  if auth.uid() is not null then raise exception '서버 연동 전용입니다' using errcode = '42501'; end if;
  if not exists (select 1 from public.branches b where b.id = p_branch) then raise exception '지점을 알 수 없습니다' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception '한 번에 2000건까지 넣을 수 있습니다.' using errcode = '22023';
  end if;
  perform set_config('ops.sync_branch', p_branch, true);
  perform set_config('ops.system_actor', 'gsheet', true);
  for e in select x from jsonb_array_elements(p_rows) x loop
    begin
      r := private.guest_upsert(a, e - 'src' || jsonb_build_object('src', 'upload', 'from', 'resv',
             'phones', (select coalesce(jsonb_agg(jsonb_build_object('n', v, 's', 'resv')), '[]'::jsonb)
                          from jsonb_array_elements_text(coalesce(e -> 'phones', '[]'::jsonb)) v)), null);
      ok := ok + 1;
      if jsonb_array_length(r -> 'fields') > 0 then changed := changed + 1; end if;
    exception when sqlstate '22023' or sqlstate '23514' or sqlstate '22007' or sqlstate '22008' then skip := skip + 1;
    end;
  end loop;
  if changed > 0 then
    insert into public.guest_view_log (branch_id, uid, dept, act, n, fields) values (p_branch, null, 'SYS', 'import', changed, array['resv']);
  end if;
  return jsonb_build_object('ok', ok, 'changed', changed, 'skipped', skip);
end $f$;

revoke execute on function private.guest_phone_due(public.guest_info), private.guest_row_due(public.guest_info), private.guest_row(public.guest_info),
  private.guest_upsert(jsonb, jsonb, int) from public, anon, authenticated;
revoke execute on function private.guest_actor() from public, anon;
grant execute on function private.guest_actor() to authenticated;
revoke execute on function public.guest_put_sync(jsonb, text) from public, anon, authenticated;
grant execute on function public.guest_put_sync(jsonb, text) to service_role;
drop function if exists private.guest_state(public.guest_info);
drop function if exists private.guest_reskey(text);
comment on table public.guest_info is '예약자 정보(0028). 표 직접 읽기 없음 — guest_* 함수로만. 자동 삭제: 연락처 14일, 줄 30일';


create or replace function private.pledge_cur()
returns integer language sql stable set search_path = '' as $f$ select 2 $f$;
