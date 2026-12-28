-- 0114 정산 연동 자료를 네 조각으로 나눠 저장 · 읽기 — 대표 결정 592 = 가(2026-12-29, 원문 "둘다 권장안으로"): 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림
-- 왜: 달 × 동 묶음 하나가 JSON 한 덩어리(12월 신관 2.7MB)라 금액 한 칸만 바뀌어도 통째로 다시 압축 · 저장하고, 금액 표만 볼 때도 통째로 보냈다. 그동안 다른 요청이 함께 느려졌다.
--     크기의 63%는 플랫폼 파일과 맞춰 볼 때만 쓰는 메모 낱말 묶음, 15%는 화면이 쓰지 않는 장부 · 점검이다.
-- 바꾸는 것
--   1) 새 표 public.settle_sheet_part(지점 · 달 · 동 · 조각마다 1줄): base = 금액 쪽 전부 · memo = memo · tk · rmap · ledger · checks. 사람은 직접 못 읽고 못 씀(0072와 같음)
--      settle_sheet_month는 지문 · 시각 · 건수만 남고 payload는 '{}'(칸은 둠 — 되돌리기용). 지금 있는 자료는 이 규칙이 옮긴다
--   2) settle_sheet_put: 바뀐 조각만 다시 씀. 받는 값 · 돌려주는 값 · 지문 판단 · 8MB 한도 · 연동 상태 기록은 그대로
--   3) settle_sheet_read · settle_sheet_srv · settle_sheet_checks: 조각을 붙여 예전과 글자까지 같은 값(옛 화면 · 지금 서버 함수가 그대로 돈다)
--   4) 새 읽기 settle_sheet_parts(달, 받을 조각, 이미 가진 base 지문): 화면이 필요한 조각만. 볼 사람 = settle_sheet_read와 같은 검사(settle_sheet_ok)
-- 그대로: 볼 사람 · 저장하지 않는 것(메모 원문 · 이름 · 연락처 · 예약번호 전체) · 1년 삭제(gsheet_purge가 달 줄을 지우면 조각도 같이 지워짐)
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0114_settle_parts.down.sql. 시험: tools/qa/sql/0114-settle-parts-local.sh

create table if not exists public.settle_sheet_part (
  branch_id text not null,
  ym text not null,
  bld text not null,
  part text not null check (part in ('base', 'memo', 'ledger', 'checks')),
  data json not null,
  fp text not null check (fp ~ '^[0-9a-f]{32}$'),
  changed_at timestamptz not null default now(),
  primary key (branch_id, ym, bld, part),
  foreign key (branch_id, ym, bld) references public.settle_sheet_month (branch_id, ym, bld) on delete cascade
);
alter table public.settle_sheet_part enable row level security;
revoke all on public.settle_sheet_part from public, anon, authenticated, service_role;
do $c$ begin alter table public.settle_sheet_part alter column data set compression lz4; exception when feature_not_supported then null; end $c$;   -- 빠른 압축(없는 서버면 기본 압축)

-- 묶음 → 조각. 조각을 모두 합치면 원래 묶음(칸이 겹치지 않음)
create or replace function private.settle_sheet_split(p jsonb)
returns table (part text, data text) language sql immutable set search_path = '' as $f$
  select 'base', (p - array['memo', 'tk', 'rmap', 'ledger', 'checks'])::text
  union all select 'memo', (select coalesce(jsonb_object_agg(k, p -> k), '{}') from unnest(array['memo', 'tk', 'rmap']) k where p ? k)::text
  union all select 'ledger', (case when p ? 'ledger' then jsonb_build_object('ledger', p -> 'ledger') else '{}' end)::text
  union all select 'checks', (case when p ? 'checks' then jsonb_build_object('checks', p -> 'checks') else '{}' end)::text
$f$;
-- 바뀐 조각만 쓴다. 8MB 한도는 예전 표 검사와 같은 값 · 같은 코드(조각 글자 수를 더하면 묶음 글자 수와 같다 — 빈 조각 빼고)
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
-- 조각 → 묶음(글자를 이어 붙여 한 번만 푼다 — jsonb끼리 합치는 것보다 빠름)
create or replace function private.settle_sheet_join(p_branch text, p_ym text, p_bld text)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select coalesce('{' || string_agg(substr(d, 2, length(d) - 2), ', ') || '}', '{}')::jsonb
    from (select t.data::text d from public.settle_sheet_part t where t.branch_id = p_branch and t.ym = p_ym and t.bld = p_bld offset 0) q where d <> '{}'
$f$;
revoke execute on function private.settle_sheet_split(jsonb), private.settle_sheet_part_put(text, text, text, jsonb), private.settle_sheet_join(text, text, text) from public, anon, authenticated, service_role;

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

create or replace function public.settle_sheet_srv(p_branch text, p_ym text, p_bld text)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select jsonb_build_object('fp', s.fp, 'ledger', coalesce((select t.data::jsonb -> 'ledger' from public.settle_sheet_part t
           where t.branch_id = s.branch_id and t.ym = s.ym and t.bld = s.bld and t.part = 'ledger'), '[]'::jsonb), 'changed_at', s.changed_at)
    from public.settle_sheet_month s where s.branch_id = p_branch and s.ym = p_ym and s.bld = p_bld
$f$;

create or replace function public.settle_sheet_read(p_ym text)
returns table (bld text, payload jsonb, synced_at timestamptz, changed_at timestamptz, src_modified text, fp text)
language plpgsql stable security definer set search_path = '' as $f$
begin
  if not (select private.settle_sheet_ok()) then raise exception '정산 자료를 볼 수 없는 계정입니다(개인 계정 · 정산 권한)' using errcode = '42501'; end if;
  if p_ym is null or p_ym !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception '달 형식이 맞지 않습니다' using errcode = '22023'; end if;
  return query select s.bld, private.settle_sheet_join(s.branch_id, s.ym, s.bld), s.synced_at, s.changed_at, s.src_modified, s.fp
    from public.settle_sheet_month s where s.branch_id = (select private.fb_branch()) and s.ym = p_ym order by s.bld;
end $f$;

-- 필요한 조각만: p_want = {base} | {memo} | {base,memo}. p_have = { "main": 가진 base 지문, … } — 같으면 base를 다시 보내지 않는다(base = null).
--   base_fp는 늘 돌려준다: 메모만 받은 화면이 "그 사이 금액 쪽이 바뀌었는지"를 안다(다른 때의 금액과 메모를 섞어 대조하지 않게)
create or replace function public.settle_sheet_parts(p_ym text, p_want text[] default '{base}', p_have jsonb default '{}')
returns table (bld text, synced_at timestamptz, changed_at timestamptz, src_modified text, fp text, base_fp text, base json, memo json)
language plpgsql stable security definer set search_path = '' as $f$
begin
  if not (select private.settle_sheet_ok()) then raise exception '정산 자료를 볼 수 없는 계정입니다(개인 계정 · 정산 권한)' using errcode = '42501'; end if;
  if p_ym is null or p_ym !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception '달 형식이 맞지 않습니다' using errcode = '22023'; end if;
  if p_want is null or not p_want <@ array['base', 'memo'] then raise exception '받을 조각이 맞지 않습니다' using errcode = '22023'; end if;
  return query select s.bld, s.synced_at, s.changed_at, s.src_modified, s.fp, b.fp,
      case when 'base' = any (p_want) and (p_have ->> s.bld) is distinct from b.fp then b.data end, m.data
    from public.settle_sheet_month s
    join public.settle_sheet_part b on b.branch_id = s.branch_id and b.ym = s.ym and b.bld = s.bld and b.part = 'base'
    left join public.settle_sheet_part m on 'memo' = any (p_want) and m.branch_id = s.branch_id and m.ym = s.ym and m.bld = s.bld and m.part = 'memo'
   where s.branch_id = (select private.fb_branch()) and s.ym = p_ym order by s.bld;
end $f$;
revoke execute on function public.settle_sheet_parts(text, text[], jsonb) from public, anon;
grant execute on function public.settle_sheet_parts(text, text[], jsonb) to authenticated;

create or replace function public.settle_sheet_checks(p_date date)
returns integer language plpgsql stable security definer set search_path = '' as $f$
declare n integer;
begin
  if not coalesce((select private.settle_result_ok()), false) then raise exception '정산 자료를 볼 수 없는 계정입니다' using errcode = '42501'; end if;
  select count(*) into n from public.settle_sheet_part s, jsonb_array_elements(coalesce(s.data::jsonb -> 'checks', '[]'::jsonb)) c
   where s.branch_id = (select private.fb_branch()) and s.ym = to_char(p_date, 'YYYY-MM') and s.part = 'checks' and c ->> 'd' = to_char(p_date, 'YYYY-MM-DD');
  return n;
end $f$;

-- 지금 있는 자료 옮기기(한 번 — 옮긴 줄은 payload가 '{}'라 다시 돌려도 건드리지 않음)
do $m$ declare s record; begin
  lock table public.settle_sheet_month in share row exclusive mode;
  for s in select m.branch_id, m.ym, m.bld, m.payload from public.settle_sheet_month m where m.payload <> '{}'::jsonb loop
    perform private.settle_sheet_part_put(s.branch_id, s.ym, s.bld, s.payload);
    if private.settle_sheet_join(s.branch_id, s.ym, s.bld) is distinct from s.payload then raise exception '정산 조각이 원래 묶음과 다릅니다(% %)', s.ym, s.bld; end if;
    update public.settle_sheet_month m set payload = '{}' where m.branch_id = s.branch_id and m.ym = s.ym and m.bld = s.bld;
  end loop;
end $m$;
