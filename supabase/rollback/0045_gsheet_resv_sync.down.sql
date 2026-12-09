-- 0045 되돌리기: 예약표 연동 함수 삭제 · guest_upsert를 0028 판으로 · 상태 표의 resv 줄과 칸 삭제.
-- 지우지 않는 것(기록 보존): roomDays · stayIndex · property에 들어간 값(파일 올리기와 같은 자리) · guest_info(0028 기한대로 지워짐) ·
--   guest_view_log의 서버 연동 줄(uid 없음) — 그래서 uid는 비어 있어도 되는 채로 둔다. sync_runs의 resv 줄은 지우기 전에 내보낸다.
drop function if exists public.gsheet_resv_confirm();
drop function if exists public.gsheet_apply_resv(jsonb);
drop function if exists private.resv_write(jsonb, text);
drop function if exists public.gsheet_resv_mark(jsonb);
drop function if exists public.gsheet_resv_try_start();
drop function if exists public.guest_put_sync(jsonb, text);
create or replace function private.guest_upsert(a jsonb, p jsonb, p_version int)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare b text := private.fb_branch(); g public.guest_info; ph jsonb; manual boolean; cur jsonb;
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
revoke execute on function private.guest_upsert(jsonb, jsonb, int) from public, anon, authenticated;
delete from public.sync_runs where source = 'resv';
delete from public.sync_state where source = 'resv';
alter table public.sync_state drop column if exists pending, drop column if exists hold_at, drop column if exists hold_diff;
alter table public.sync_runs drop constraint if exists sync_runs_source;
alter table public.sync_runs add constraint sync_runs_source check (source in ('clean'));
alter table public.sync_state drop constraint if exists sync_state_source;
alter table public.sync_state add constraint sync_state_source check (source in ('clean'));
