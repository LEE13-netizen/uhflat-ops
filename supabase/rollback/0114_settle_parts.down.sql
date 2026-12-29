-- 0114 되돌리기 — 조각을 다시 한 덩어리(settle_sheet_month.payload)로 모으고 함수 네 개를 0072 정의로. 자료는 사라지지 않는다.
-- 새 화면은 settle_sheet_parts가 없으면 settle_sheet_read로 읽으므로 화면을 되돌리지 않아도 된다.
drop function if exists public.settle_sheet_parts(text, text[], jsonb);

create or replace function public.settle_sheet_put(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare v_b text := p ->> 'branch'; v_ym text := p ->> 'ym'; v_bld text := p ->> 'bld'; v_fp text := p ->> 'fp'; v_old text; v_ch boolean;
begin
  if v_b is null or not exists (select 1 from public.branches x where x.id = v_b) then raise exception '지점이 없습니다' using errcode = '22023'; end if;
  if jsonb_typeof(p -> 'payload') is distinct from 'object' then raise exception '정산 줄 묶음이 없습니다' using errcode = '22023'; end if;
  select s.fp into v_old from public.settle_sheet_month s where s.branch_id = v_b and s.ym = v_ym and s.bld = v_bld;
  v_ch := v_old is distinct from v_fp;
  insert into public.settle_sheet_month as t (branch_id, ym, bld, payload, src_modified, fp, cells, nights, synced_at, changed_at)
    values (v_b, v_ym, v_bld, p -> 'payload', left(p ->> 'src_modified', 40), v_fp,
            greatest(coalesce((p ->> 'cells')::int, 0), 0), greatest(coalesce((p ->> 'nights')::int, 0), 0), now(), now())
  on conflict (branch_id, ym, bld) do update
    set payload = case when v_ch then excluded.payload else t.payload end,
        src_modified = excluded.src_modified, fp = excluded.fp, cells = excluded.cells, nights = excluded.nights,
        synced_at = now(), changed_at = case when v_ch then now() else t.changed_at end;
  update public.sync_state set last_ok_at = now(), last_try_at = now(), fail_streak = 0, last_code = null, last_msg = null,
         last_change_at = case when v_ch then now() else last_change_at end, file_modified = left(p ->> 'src_modified', 40)
   where source = 'settle';
  if v_ch then insert into public.sync_runs (source, status, why, code, msg) values ('settle', 'ok', 'push', null, left(v_ym || ' ' || v_bld || ' ' || v_fp, 300)); end if;
  return jsonb_build_object('changed', v_ch);
end $f$;

create or replace function public.settle_sheet_srv(p_branch text, p_ym text, p_bld text)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select jsonb_build_object('fp', s.fp, 'ledger', coalesce(s.payload -> 'ledger', '[]'::jsonb), 'changed_at', s.changed_at)
    from public.settle_sheet_month s where s.branch_id = p_branch and s.ym = p_ym and s.bld = p_bld
$f$;

create or replace function public.settle_sheet_read(p_ym text)
returns table (bld text, payload jsonb, synced_at timestamptz, changed_at timestamptz, src_modified text, fp text)
language plpgsql stable security definer set search_path = '' as $f$
begin
  if not (select private.settle_sheet_ok()) then raise exception '정산 자료를 볼 수 없는 계정입니다(개인 계정 · 정산 권한)' using errcode = '42501'; end if;
  if p_ym is null or p_ym !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception '달 형식이 맞지 않습니다' using errcode = '22023'; end if;
  return query select s.bld, s.payload, s.synced_at, s.changed_at, s.src_modified, s.fp
    from public.settle_sheet_month s where s.branch_id = (select private.fb_branch()) and s.ym = p_ym order by s.bld;
end $f$;

create or replace function public.settle_sheet_checks(p_date date)
returns integer language plpgsql stable security definer set search_path = '' as $f$
declare n integer;
begin
  if not coalesce((select private.settle_result_ok()), false) then raise exception '정산 자료를 볼 수 없는 계정입니다' using errcode = '42501'; end if;
  select count(*) into n from public.settle_sheet_month s, jsonb_array_elements(coalesce(s.payload -> 'checks', '[]'::jsonb)) c
   where s.branch_id = (select private.fb_branch()) and s.ym = to_char(p_date, 'YYYY-MM') and c ->> 'd' = to_char(p_date, 'YYYY-MM-DD');
  return n;
end $f$;

-- 함수를 먼저 되돌린 뒤 모은다(그 사이 들어온 새 묶음은 옛 함수가 한 덩어리로 넣은 것이라 건드리지 않음)
do $m$ begin
  lock table public.settle_sheet_month in share row exclusive mode;
  update public.settle_sheet_month m set payload = private.settle_sheet_join(m.branch_id, m.ym, m.bld)
   where m.payload = '{}'::jsonb and exists (select 1 from public.settle_sheet_part t where t.branch_id = m.branch_id and t.ym = m.ym and t.bld = m.bld);
end $m$;

drop function if exists private.settle_sheet_part_put(text, text, text, jsonb);
drop function if exists private.settle_sheet_join(text, text, text);
drop function if exists private.settle_sheet_split(jsonb);
drop table if exists public.settle_sheet_part;
