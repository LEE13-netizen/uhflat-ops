-- 0121 되돌리기 — 저장된 자료는 그대로(조각 모양이 0114와 같음), 함수를 0114 · 0072 정의로. 보내는 중이던 토막과 묶음별 실패 기록만 사라진다.
-- 새 서버 함수는 나눠 저장이 없으면 통째 저장(settle_sheet_put)으로 저절로 돌아간다. 화면도 settle_sheet_fails가 없으면 예전처럼 보인다.
drop function if exists public.settle_sheet_piece(jsonb);
drop function if exists public.settle_sheet_commit(jsonb);
drop function if exists public.settle_sheet_fails();

create or replace function public.settle_sheet_put(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare v_b text := p ->> 'branch'; v_ym text := p ->> 'ym'; v_bld text := p ->> 'bld'; v_fp text := p ->> 'fp'; v_old text; v_ch boolean;
begin
  if v_b is null or not exists (select 1 from public.branches x where x.id = v_b) then raise exception '지점이 없습니다' using errcode = '22023'; end if;
  if jsonb_typeof(p -> 'payload') is distinct from 'object' then raise exception '정산 줄 묶음이 없습니다' using errcode = '22023'; end if;
  select s.fp into v_old from public.settle_sheet_month s where s.branch_id = v_b and s.ym = v_ym and s.bld = v_bld;
  v_ch := v_old is distinct from v_fp;
  insert into public.settle_sheet_month as t (branch_id, ym, bld, payload, src_modified, fp, cells, nights, synced_at, changed_at)
    values (v_b, v_ym, v_bld, '{}', left(p ->> 'src_modified', 40), v_fp,
            greatest(coalesce((p ->> 'cells')::int, 0), 0), greatest(coalesce((p ->> 'nights')::int, 0), 0), now(), now())
  on conflict (branch_id, ym, bld) do update
    set payload = case when v_ch then '{}'::jsonb else t.payload end, src_modified = excluded.src_modified, fp = excluded.fp, cells = excluded.cells, nights = excluded.nights,
        synced_at = now(), changed_at = case when v_ch then now() else t.changed_at end;
  if v_ch then perform private.settle_sheet_part_put(v_b, v_ym, v_bld, p -> 'payload'); end if;
  update public.sync_state set last_ok_at = now(), last_try_at = now(), fail_streak = 0, last_code = null, last_msg = null,
         last_change_at = case when v_ch then now() else last_change_at end, file_modified = left(p ->> 'src_modified', 40)
   where source = 'settle';
  if v_ch then insert into public.sync_runs (source, status, why, code, msg) values ('settle', 'ok', 'push', null, left(v_ym || ' ' || v_bld || ' ' || v_fp, 300)); end if;
  return jsonb_build_object('changed', v_ch);
end $f$;

create or replace function private.settle_sheet_part_put(p_branch text, p_ym text, p_bld text, p jsonb)
returns void language plpgsql security definer set search_path = '' as $f$
declare s record; h text; n bigint := 0;
begin
  for s in select x.part, x.data from private.settle_sheet_split(p) x loop
    h := md5(s.data); if s.data <> '{}' then n := n + octet_length(s.data); end if;
    insert into public.settle_sheet_part as t (branch_id, ym, bld, part, data, fp, changed_at) values (p_branch, p_ym, p_bld, s.part, s.data::json, h, now())
    on conflict (branch_id, ym, bld, part) do update set data = excluded.data, fp = excluded.fp, changed_at = now() where t.fp <> excluded.fp;
  end loop;
  if n > 8388608 then raise exception '정산 줄 묶음이 8MB를 넘습니다' using errcode = '23514'; end if;
end $f$;

create or replace function public.settle_sheet_srv(p_branch text, p_ym text, p_bld text)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select jsonb_build_object('fp', s.fp, 'ledger', coalesce((select t.data::jsonb -> 'ledger' from public.settle_sheet_part t
           where t.branch_id = s.branch_id and t.ym = s.ym and t.bld = s.bld and t.part = 'ledger'), '[]'::jsonb), 'changed_at', s.changed_at)
    from public.settle_sheet_month s where s.branch_id = p_branch and s.ym = p_ym and s.bld = p_bld
$f$;

create or replace function public.settle_sheet_fail(p jsonb)
returns void language plpgsql security definer set search_path = '' as $f$
declare s public.sync_state; code text := left(coalesce(p ->> 'code', ''), 20); msg text := left(coalesce(p ->> 'msg', ''), 300);
begin
  select * into s from public.sync_state where source = 'settle' for update;
  update public.sync_state set last_code = code, last_msg = msg, last_try_at = now(), fail_streak = fail_streak + 1 where source = 'settle';
  if s.last_code is distinct from code or s.fail_logged_at is null or s.fail_logged_at < now() - interval '1 hour' then
    insert into public.sync_runs (source, status, why, code, msg) values ('settle', 'fail', 'push', code, msg);
    update public.sync_state set fail_logged_at = now() where source = 'settle';
  end if;
end $f$;

create or replace function private.gsheet_purge()
returns void language plpgsql security definer set search_path = '' as $function$
begin
  delete from public.sync_runs where at < now() - interval '1 year';
  delete from private.gsheet_seen where date < (now() at time zone 'Asia/Seoul')::date - 7;
  delete from public.settle_sheet_month where ym < to_char((now() at time zone 'Asia/Seoul')::date - interval '12 months', 'YYYY-MM');   -- 0072
end $function$;

drop function if exists private.settle_sheet_mark(jsonb);
drop table if exists private.settle_sheet_stage;
alter table public.settle_sheet_part drop column if exists src_fp, drop column if exists len;
alter table public.settle_sheet_month drop column if exists fail_at, drop column if exists fail_code, drop column if exists fail_msg;
