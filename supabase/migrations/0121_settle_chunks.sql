-- 0121 정산 연동 묶음을 나눠서 저장 — 대표 결정 626 = 가(2027-01-01, 원문 "626 가 고치기"): 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림
-- 왜: 2027-01-01 신관 12월 묶음(2.7MB)만 세 번 모두 57014(8초 한도)로 저장되지 않았다. 저장 1번이 묶음 전체를 풀어 메모리를 약 85MB(로컬) 쓰고,
--     서버 메모리가 모자라면 디스크를 대신 쓰느라 몇십 배 느려진다(로컬에서 메모리를 줄여 같은 57014를 재현 — docs/정산-예약표연동-270-설계.md). 그동안 직원 화면도 함께 느려졌다.
-- 바꾸는 것
--   1) 새 표 private.settle_sheet_stage: 보내는 중인 토막(실행 번호마다 따로). RLS 켬 · 직원 · 서버 역할 모두 직접 못 씀 · 한 시간 지난 것은 저절로 지움(다음 저장 때 · 매일 정리)
--   2) settle_sheet_part에 src_fp: 서버 함수가 계산한 조각 지문. 같으면 그 조각은 보내지도 않는다
--   3) 새 함수 settle_sheet_piece(토막 몇 개 맡기기) · settle_sheet_commit(다 왔으면 한 거래로 바꾸기) — service_role만(지금 settle_sheet_put과 같은 권한)
--      다 오지 않았거나, 안 보낸 조각이 그 사이 바뀌었으면 아무것도 바꾸지 않고 stale을 돌려준다(옛 자료 그대로)
--   4) 묶음마다 저장 실패를 남김(settle_sheet_month.fail_at · fail_msg, 다시 저장되면 비움)과 화면용 읽기 settle_sheet_fails — 한 묶음만 실패하면 다음 묶음의 성공이 연동 상태를 덮어 화면이 조용하던 것
-- 그대로: 저장된 글자(조각마다 통째 저장과 같음) · 볼 사람 · 저장하지 않는 것 · 1년 삭제 · 8MB 한도 · 연동 상태 기록 · settle_sheet_put(옛 서버 함수가 그대로 돎) · 읽기 함수
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0121_settle_chunks.down.sql. 시험: tools/qa/sql/settle-chunks-table.js

create unlogged table if not exists private.settle_sheet_stage (   -- 잃어도 다시 보내면 되는 자료라 기록(WAL)을 남기지 않는다
  run uuid not null,
  part text not null check (part in ('base', 'memo', 'ledger', 'checks')),
  k text not null,                                                   -- 묶음의 칸 이름(cells · memo …)
  seq integer not null check (seq between 0 and 999),
  kind text not null check (kind in ('v', 'a', 'o')),                -- v = 칸 전체 · a = 배열의 한 토막 · o = 객체의 한 토막
  body text not null,
  at timestamptz not null default now(),
  primary key (run, part, k, seq)
);
alter table private.settle_sheet_stage enable row level security;
revoke all on private.settle_sheet_stage from public, anon, authenticated, service_role;
do $c$ begin alter table private.settle_sheet_stage alter column body set compression lz4; exception when feature_not_supported then null; end $c$;
create index if not exists settle_sheet_stage_at on private.settle_sheet_stage (at);

alter table public.settle_sheet_part add column if not exists src_fp text check (src_fp ~ '^[0-9a-f]{32}$'), add column if not exists len integer;   -- len = 글자 바이트 수(8MB 한도를 볼 때 자료를 다시 풀지 않게)
update public.settle_sheet_part set len = octet_length(data::text) where len is null;
alter table public.settle_sheet_month add column if not exists fail_at timestamptz, add column if not exists fail_code text, add column if not exists fail_msg text;

-- 달 줄 · 연동 상태 기록(통째 저장과 나눠 저장이 같이 씀). 돌려줌 = 지문이 바뀌었는지
create or replace function private.settle_sheet_mark(p jsonb)
returns boolean language plpgsql security definer set search_path = '' as $f$
declare v_b text := p ->> 'branch'; v_ym text := p ->> 'ym'; v_bld text := p ->> 'bld'; v_fp text := p ->> 'fp'; v_old text; v_ch boolean;
begin
  select s.fp into v_old from public.settle_sheet_month s where s.branch_id = v_b and s.ym = v_ym and s.bld = v_bld;
  v_ch := v_old is distinct from v_fp;
  insert into public.settle_sheet_month as t (branch_id, ym, bld, payload, src_modified, fp, cells, nights, synced_at, changed_at)
    values (v_b, v_ym, v_bld, '{}', left(p ->> 'src_modified', 40), v_fp,
            greatest(coalesce((p ->> 'cells')::int, 0), 0), greatest(coalesce((p ->> 'nights')::int, 0), 0), now(), now())
  on conflict (branch_id, ym, bld) do update
    set payload = case when v_ch then '{}'::jsonb else t.payload end, src_modified = excluded.src_modified, fp = excluded.fp, cells = excluded.cells, nights = excluded.nights,
        synced_at = now(), changed_at = case when v_ch then now() else t.changed_at end, fail_at = null, fail_code = null, fail_msg = null;
  update public.sync_state set last_ok_at = now(), last_try_at = now(), fail_streak = 0, last_code = null, last_msg = null,
         last_change_at = case when v_ch then now() else last_change_at end, file_modified = left(p ->> 'src_modified', 40)
   where source = 'settle';
  if v_ch then insert into public.sync_runs (source, status, why, code, msg) values ('settle', 'ok', 'push', null, left(v_ym || ' ' || v_bld || ' ' || v_fp, 300)); end if;
  return v_ch;
end $f$;

-- 통째 저장(옛 서버 함수 · 같은 묶음 "받음")은 지금 그대로 — 내용이 바뀐 조각의 src_fp만 비운다(남아 있으면 나눠 저장이 "같다"고 잘못 봄)
create or replace function private.settle_sheet_part_put(p_branch text, p_ym text, p_bld text, p jsonb)
returns void language plpgsql security definer set search_path = '' as $f$
declare s record; h text; n bigint := 0;
begin
  for s in select x.part, x.data from private.settle_sheet_split(p) x loop
    h := md5(s.data); if s.data <> '{}' then n := n + octet_length(s.data); end if;
    insert into public.settle_sheet_part as t (branch_id, ym, bld, part, data, fp, len, changed_at) values (p_branch, p_ym, p_bld, s.part, s.data::json, h, octet_length(s.data), now())
    on conflict (branch_id, ym, bld, part) do update set data = excluded.data, fp = excluded.fp, len = excluded.len, src_fp = null, changed_at = now() where t.fp <> excluded.fp;
  end loop;
  if n > 8388608 then raise exception '정산 줄 묶음이 8MB를 넘습니다' using errcode = '23514'; end if;
end $f$;

create or replace function public.settle_sheet_put(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare v_b text := p ->> 'branch'; v_ch boolean;
begin
  if v_b is null or not exists (select 1 from public.branches x where x.id = v_b) then raise exception '지점이 없습니다' using errcode = '22023'; end if;
  if jsonb_typeof(p -> 'payload') is distinct from 'object' then raise exception '정산 줄 묶음이 없습니다' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('settle_sheet|' || v_b || '|' || (p ->> 'ym') || '|' || (p ->> 'bld'), 0));
  v_ch := private.settle_sheet_mark(p - 'payload');
  if v_ch and p -> 'payload' = '{"v":1}' then raise exception '그 사이 다른 자료가 저장되었습니다' using errcode = '40001'; end if;   -- "같은 묶음" 표시(빈 묶음)가 그 사이 바뀐 자료를 지우지 않게
  if v_ch then perform private.settle_sheet_part_put(v_b, p ->> 'ym', p ->> 'bld', p -> 'payload'); end if;
  return jsonb_build_object('changed', v_ch);
end $f$;

-- 토막 맡기기: p = { run, items: [{ part, k, seq, kind, data }] }. 저장된 자료는 아직 바뀌지 않는다. 같은 토막을 다시 보내도 같다(끊긴 뒤 다시 보내기)
create or replace function public.settle_sheet_piece(p jsonb)
returns integer language plpgsql security definer set search_path = '' as $f$
declare n integer; z bigint;
begin
  if jsonb_typeof(p -> 'items') is distinct from 'array' then raise exception '토막이 없습니다' using errcode = '22023'; end if;
  delete from private.settle_sheet_stage where at < now() - interval '1 hour';
  insert into private.settle_sheet_stage as t (run, part, k, seq, kind, body)
    select (p ->> 'run')::uuid, i ->> 'part', i ->> 'k', (i ->> 'seq')::int, i ->> 'kind',
           case when i ->> 'kind' = 'v' then (i -> 'data')::text
                when jsonb_typeof(i -> 'data') = case i ->> 'kind' when 'a' then 'array' when 'o' then 'object' end and i -> 'data' not in ('[]', '{}')
                  then (select substr(x, 2, length(x) - 2) from (select (i -> 'data')::text x offset 0) q) end   -- 꼴이 다르면 null → 저장 거절
      from jsonb_array_elements(p -> 'items') i
  on conflict (run, part, k, seq) do update set kind = excluded.kind, body = excluded.body, at = now();
  get diagnostics n = row_count;
  select sum(octet_length(s.body)) into z from private.settle_sheet_stage s where s.run = (p ->> 'run')::uuid;
  if z > 8388608 then raise exception '정산 줄 묶음이 8MB를 넘습니다' using errcode = '23514'; end if;
  return n;
end $f$;

-- 다 왔으면 바꾸기(한 거래): p = { branch, ym, bld, run, fp, src_modified, cells, nights, parts: { base: { fp, n }, memo: …, ledger: …, checks: … } }
--   fp = 서버 함수가 계산한 조각 지문, n = 이번에 보낸 토막 수(0 = 안 보냄 — 저장된 조각의 src_fp가 그 지문과 같아야 함)
--   돌려줌: { changed } 또는 { stale: 조각 이름 }(아무것도 바꾸지 않음 → 부르는 쪽이 모두 다시 보냄)
create or replace function public.settle_sheet_commit(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare v_b text := p ->> 'branch'; v_ym text := p ->> 'ym'; v_bld text := p ->> 'bld'; v_run uuid := (p ->> 'run')::uuid; s record; d text; h text; z bigint := 0; v_ch boolean;
begin
  if v_b is null or not exists (select 1 from public.branches x where x.id = v_b) then raise exception '지점이 없습니다' using errcode = '22023'; end if;
  if (select count(*) from jsonb_object_keys(p -> 'parts') x where x in ('base', 'memo', 'ledger', 'checks')) <> 4 then raise exception '조각 목록이 맞지 않습니다' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('settle_sheet|' || v_b || '|' || v_ym || '|' || v_bld, 0));   -- 두 실행이 겹쳐도 한 번에 하나
  if (select m.fp from public.settle_sheet_month m where m.branch_id = v_b and m.ym = v_ym and m.bld = v_bld) = p ->> 'fp' then   -- 이미 들어온 묶음(답을 못 받아 다시 부른 것)
    delete from private.settle_sheet_stage where run = v_run;
    return jsonb_build_object('changed', private.settle_sheet_mark(p));
  end if;
  -- 먼저 모두 확인하고 그다음에 쓴다
  for s in select e.key as part, e.value ->> 'fp' as fp, (e.value ->> 'n')::int as n from jsonb_each(p -> 'parts') e loop
    if s.n is null or s.fp is null then raise exception '조각 목록이 맞지 않습니다' using errcode = '22023'; end if;
    if s.n <> (select count(*) from private.settle_sheet_stage g where g.run = v_run and g.part = s.part)
       or (s.n = 0 and not exists (select 1 from public.settle_sheet_part t where t.branch_id = v_b and t.ym = v_ym and t.bld = v_bld and t.part = s.part and t.src_fp = s.fp)) then
      delete from private.settle_sheet_stage where run = v_run;
      return jsonb_build_object('stale', s.part);
    end if;
  end loop;
  v_ch := private.settle_sheet_mark(p);
  for s in select e.key as part, e.value ->> 'fp' as fp from jsonb_each(p -> 'parts') e where (e.value ->> 'n')::int > 0 loop
    -- 토막을 이어 붙인 글 = 통째 저장이 넣는 글(jsonb의 칸 순서: 이름 길이 → 글자)
    --   토막에 앞뒤 글을 붙여 한 번만 이어 붙인다(겹겹이 이으면 큰 글의 사본이 그만큼 생김)
    select string_agg(case when q.k1 = 1 then case when q.r = 1 then '{' else ', ' end || to_json(q.k)::text || ': ' || case q.kind when 'a' then '[' when 'o' then '{' else '' end else ', ' end
             || q.body || case when q.kl = 1 then case q.kind when 'a' then ']' when 'o' then '}' else '' end else '' end || case when q.rl = 1 then '}' else '' end, '' order by q.r) into d
      from (select g.k, g.kind, g.body, row_number() over w as r, row_number() over (partition by g.k order by g.seq) as k1, row_number() over (partition by g.k order by g.seq desc) as kl,
                   count(*) over () + 1 - row_number() over w as rl
              from private.settle_sheet_stage g where g.run = v_run and g.part = s.part window w as (order by octet_length(g.k), g.k collate "C", g.seq)) q;
    h := md5(d);
    update public.settle_sheet_part t set src_fp = s.fp where t.branch_id = v_b and t.ym = v_ym and t.bld = v_bld and t.part = s.part and t.fp = h;
    if not found then
      insert into public.settle_sheet_part as t (branch_id, ym, bld, part, data, fp, src_fp, len, changed_at) values (v_b, v_ym, v_bld, s.part, d::json, h, s.fp, octet_length(d), now())
      on conflict (branch_id, ym, bld, part) do update set data = excluded.data, fp = excluded.fp, src_fp = excluded.src_fp, len = excluded.len, changed_at = now();
    end if;
  end loop;
  select sum(coalesce(t.len, 0)) into z from public.settle_sheet_part t where t.branch_id = v_b and t.ym = v_ym and t.bld = v_bld;
  if z > 8388608 then raise exception '정산 줄 묶음이 8MB를 넘습니다' using errcode = '23514'; end if;
  delete from private.settle_sheet_stage where run = v_run;
  return jsonb_build_object('changed', v_ch);
end $f$;

-- 이전 묶음(지문 · 장부)에 조각 지문을 더해 돌려줌 — 옛 서버 함수는 더한 칸을 보지 않는다
create or replace function public.settle_sheet_srv(p_branch text, p_ym text, p_bld text)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select jsonb_build_object('fp', s.fp, 'ledger', coalesce((select t.data::jsonb -> 'ledger' from public.settle_sheet_part t
           where t.branch_id = s.branch_id and t.ym = s.ym and t.bld = s.bld and t.part = 'ledger'), '[]'::jsonb), 'changed_at', s.changed_at,
           'parts', (select coalesce(jsonb_object_agg(t.part, t.src_fp), '{}') from public.settle_sheet_part t where t.branch_id = s.branch_id and t.ym = s.ym and t.bld = s.bld and t.src_fp is not null))
    from public.settle_sheet_month s where s.branch_id = p_branch and s.ym = p_ym and s.bld = p_bld
$f$;

-- 실패 기록: 어느 묶음인지(ym · bld)를 주면 그 묶음에도 남긴다. 나머지는 0072 그대로
create or replace function public.settle_sheet_fail(p jsonb)
returns void language plpgsql security definer set search_path = '' as $f$
declare s public.sync_state; code text := left(coalesce(p ->> 'code', ''), 20); msg text := left(coalesce(p ->> 'msg', ''), 300);
begin
  select * into s from public.sync_state where source = 'settle' for update;
  update public.sync_state set last_code = code, last_msg = msg, last_try_at = now(), fail_streak = fail_streak + 1 where source = 'settle';
  if p ? 'ym' then update public.settle_sheet_month m set fail_at = now(), fail_code = code, fail_msg = msg where m.branch_id = p ->> 'branch' and m.ym = p ->> 'ym' and m.bld = p ->> 'bld'; end if;
  if s.last_code is distinct from code or s.fail_logged_at is null or s.fail_logged_at < now() - interval '1 hour' then
    insert into public.sync_runs (source, status, why, code, msg) values ('settle', 'fail', 'push', code, msg);
    update public.sync_state set fail_logged_at = now() where source = 'settle';
  end if;
end $f$;

-- 화면용: 마지막 저장이 실패한 묶음(달 · 동 · 시각 · 까닭 — 금액 · 손님 값 없음). 볼 사람 = 정산 자료를 보는 사람
create or replace function public.settle_sheet_fails()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
begin
  if not (select private.settle_sheet_ok()) then raise exception '정산 자료를 볼 수 없는 계정입니다(개인 계정 · 정산 권한)' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('ym', m.ym, 'bld', m.bld, 'at', m.fail_at, 'code', m.fail_code, 'msg', m.fail_msg) order by m.ym, m.bld), '[]')
            from public.settle_sheet_month m where m.branch_id = (select private.fb_branch()) and m.fail_at is not null);
end $f$;

create or replace function private.gsheet_purge()
returns void language plpgsql security definer set search_path = '' as $function$
begin
  delete from public.sync_runs where at < now() - interval '1 year';
  delete from private.gsheet_seen where date < (now() at time zone 'Asia/Seoul')::date - 7;
  delete from public.settle_sheet_month where ym < to_char((now() at time zone 'Asia/Seoul')::date - interval '12 months', 'YYYY-MM');   -- 0072
  delete from private.settle_sheet_stage where at < now() - interval '1 hour';   -- 0121: 보내다 만 토막
end $function$;

revoke execute on function private.settle_sheet_mark(jsonb), private.settle_sheet_part_put(text, text, text, jsonb) from public, anon, authenticated, service_role;
revoke execute on function public.settle_sheet_piece(jsonb), public.settle_sheet_commit(jsonb) from public, anon, authenticated;
grant execute on function public.settle_sheet_piece(jsonb), public.settle_sheet_commit(jsonb) to service_role;
revoke execute on function public.settle_sheet_fails() from public, anon;
grant execute on function public.settle_sheet_fails() to authenticated;
