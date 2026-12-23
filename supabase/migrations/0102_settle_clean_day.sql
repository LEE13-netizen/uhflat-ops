-- 0102 청소 정산 — 구글 청소표 전체에서 자동(질문 483). 시험 DB 먼저, PR 합친 뒤 백업하고 적용 직전 대표 알림
--
-- 왜: 청소 정산은 OPS 청소 완료 기록만 셌다 → 직원이 아직 OPS를 쓰지 않아 하루 0~21건만 보인다. 업체와 쓰는 원본은 드라이브의 「MMDD 청소표」다.
--     회사 계정 스크립트가 청소표를 정산 엔진(js/settle/clean.js 사본)으로 읽어 방마다 판정 "결과"만 보낸다. 설계 docs/청소정산-드라이브자동-설계.md
-- 바꾸는 것
--   1) 새 표 public.settle_clean_day(지점 · 날짜 · 동마다 1줄) — 방 줄(호수 · 객실구분 · 종류 · 판정 · 까닭 코드 · 완료 · 배달 수), 확인 코드, 그 달 정산 탭 건수, 원본 수정 시각.
--      담지 않는 것: 비번 · 연락처 · 담당 이름 · 메모 글 · 손님 정보 · 금액(담는 쪽 clean-settle-core가 정해 둔 말만 통과시킴).
--      읽지 못한 날은 code만 적고 옛 자료를 남긴다. 줄 수가 갑자기 절반 아래로 줄면(40줄 이상이던 표) 옛 자료를 남기고 code = 'shrink'
--   2) 새 표 public.settle_clean_list(지점 · 달마다 1줄) — 그 달 드라이브에 있는 청소표 날짜 · 같은 이름이 2개인 날짜 · 마지막 확인 시각(화면 "청소표 파일 없음" · 멈춤 확인)
--   3) 함수: settle_clean_list_put(p) · settle_clean_put(p) = 서버 함수(service_role)만 / settle_clean_read(달) = 청소 정산을 보는 사람(0043 결과 등급 + 0046 키핑 부서장)
--   4) 감사 기록(0039): settle_clean_day에 붙임 — 고친 파일을 다시 읽은 날마다 한 줄(건수 앞 · 뒤), 방 줄(payload)은 전체 대신 지문 · 앞부분 조금만(손님 정보 없음)
-- 사람은 두 표를 직접 못 읽고 못 쓴다. 기존 표 · 함수 · 권한은 바꾸지 않는다. 손님 정보가 없어 자동 삭제를 두지 않는다(정산 근거).
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0102_settle_clean_day.down.sql(원본은 드라이브라 다시 채울 수 있음)

create table if not exists public.settle_clean_day (
  branch_id    text not null references public.branches(id),
  date         date not null,
  bld          text not null check (bld in ('main', 'annex')),
  payload      jsonb check (payload is null or (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 262144)),
  rows         integer not null default 0 check (rows between 0 and 1500),
  counted      integer not null default 0 check (counted between 0 and 1500),
  skipped      integer not null default 0 check (skipped between 0 and 1500),
  deliv        integer not null default 0 check (deliv between 0 and 99999),
  checks       integer not null default 0 check (checks between 0 and 3000),
  src_modified timestamptz,                                              -- payload를 읽은 파일의 마지막 수정 시각
  mark         text not null check (length(mark) <= 60),                 -- 마지막으로 읽어 본 판(엔진 판 | 수정 시각) — 같으면 다시 읽지 않음
  code         text check (code in ('tab', 'header', 'gperm', 'shrink')),-- 마지막 읽기가 안 된 까닭(null = 잘 읽음)
  updated_at   timestamptz not null default now(),
  primary key (branch_id, date, bld)
);
alter table public.settle_clean_day enable row level security;
revoke all on public.settle_clean_day from public, anon, authenticated, service_role;

create table if not exists public.settle_clean_list (
  branch_id  text not null references public.branches(id),
  ym         text not null check (ym ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  days       date[] not null default '{}',
  dup        date[] not null default '{}',
  checked_at timestamptz not null default now(),
  primary key (branch_id, ym)
);
alter table public.settle_clean_list enable row level security;
revoke all on public.settle_clean_list from public, anon, authenticated, service_role;

-- 달 목록 넣기 → 서버가 가진 판 { "YYYY-MM-DD": mark }. 두 동의 판이 같고 잘 읽은 날만(읽지 못한 날 · 한 동만 있는 날은 다시 읽게)
create or replace function public.settle_clean_list_put(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare v_b text := p ->> 'branch'; v_ym text := p ->> 'ym'; r jsonb;
begin
  if v_b is null or not exists (select 1 from public.branches x where x.id = v_b) then raise exception '지점이 없습니다' using errcode = '22023'; end if;
  insert into public.settle_clean_list as t (branch_id, ym, days, dup, checked_at)
  values (v_b, v_ym, array(select x::date from jsonb_array_elements_text(p -> 'days') x order by 1), array(select x::date from jsonb_array_elements_text(p -> 'dup') x order by 1), now())
  on conflict (branch_id, ym) do update set days = excluded.days, dup = excluded.dup, checked_at = now();
  select coalesce(jsonb_object_agg(q.d, q.m), '{}'::jsonb) into r from (
    select to_char(s.date, 'YYYY-MM-DD') d, min(s.mark) m from public.settle_clean_day s
     where s.branch_id = v_b and s.date >= (v_ym || '-01')::date and s.date < ((v_ym || '-01')::date + interval '1 month')
     group by s.date having count(*) = 2 and min(s.mark) = max(s.mark) and bool_and(s.code is null)) q;
  return r;
end $f$;

-- 하루 넣기: p = { branch, rows: [{ bld, date, mark, modified, payload, rows, counted, skipped, deliv, checks } | { …, code }] }. 돌려줌 = { "main": "ok" | "same" | "kept" , … }
create or replace function public.settle_clean_put(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare v_b text := p ->> 'branch'; x jsonb; o public.settle_clean_day; r jsonb := '{}'::jsonb; v_code text; v_at timestamptz;
begin
  if v_b is null or not exists (select 1 from public.branches b where b.id = v_b) then raise exception '지점이 없습니다' using errcode = '22023'; end if;
  perform set_config('ops.system_actor', '구글 연동', true);   -- 감사 기록의 "누가"
  for x in select * from jsonb_array_elements(p -> 'rows') loop
    v_code := x ->> 'code'; v_at := (x ->> 'modified')::timestamptz; o := null;
    select * into o from public.settle_clean_day s where s.branch_id = v_b and s.date = (x ->> 'date')::date and s.bld = x ->> 'bld' for update;
    if v_code is null and coalesce(o.rows, 0) >= 40 and (x ->> 'rows')::int * 2 < o.rows then v_code := 'shrink'; end if;
    if v_code is not null then
      insert into public.settle_clean_day as t (branch_id, date, bld, mark, code) values (v_b, (x ->> 'date')::date, x ->> 'bld', x ->> 'mark', v_code)
      on conflict (branch_id, date, bld) do update set mark = excluded.mark, code = excluded.code, updated_at = now()
        where t.mark is distinct from excluded.mark or t.code is distinct from excluded.code;
      r := r || jsonb_build_object(x ->> 'bld', 'kept');
    else
      insert into public.settle_clean_day as t (branch_id, date, bld, payload, rows, counted, skipped, deliv, checks, src_modified, mark, code)
      values (v_b, (x ->> 'date')::date, x ->> 'bld', x -> 'payload', (x ->> 'rows')::int, (x ->> 'counted')::int, (x ->> 'skipped')::int, (x ->> 'deliv')::int, (x ->> 'checks')::int, v_at, x ->> 'mark', null)
      on conflict (branch_id, date, bld) do update set payload = excluded.payload, rows = excluded.rows, counted = excluded.counted, skipped = excluded.skipped, deliv = excluded.deliv,
        checks = excluded.checks, src_modified = excluded.src_modified, mark = excluded.mark, code = null, updated_at = now();
      r := r || jsonb_build_object(x ->> 'bld', case when o.payload is not distinct from (x -> 'payload') then 'same' else 'ok' end);
    end if;
  end loop;
  return r;
end $f$;
revoke execute on function public.settle_clean_list_put(jsonb), public.settle_clean_put(jsonb) from public, anon, authenticated;
grant execute on function public.settle_clean_list_put(jsonb), public.settle_clean_put(jsonb) to service_role;

-- 화면용: 그 달 자료 전부. 돌려줌 = { list: { days, dup, checked_at } | null, rows: [{ date, bld, payload, src_modified, code, updated_at }] }
create or replace function public.settle_clean_read(p_ym text)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare v_b text := (select private.fb_branch());
begin
  if not (coalesce((select private.settle_kind_ok('clean')), false) or coalesce((select private.settle_hk_ok()), false)) then
    raise exception '청소 정산을 볼 수 없는 계정입니다' using errcode = '42501'; end if;
  if p_ym is null or p_ym !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception '달 형식이 맞지 않습니다' using errcode = '22023'; end if;
  return jsonb_build_object(
    'list', (select jsonb_build_object('days', to_jsonb(l.days), 'dup', to_jsonb(l.dup), 'checked_at', l.checked_at) from public.settle_clean_list l where l.branch_id = v_b and l.ym = p_ym),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('date', s.date, 'bld', s.bld, 'payload', s.payload, 'src_modified', s.src_modified, 'code', s.code, 'updated_at', s.updated_at) order by s.date, s.bld)
      from public.settle_clean_day s where s.branch_id = v_b and s.date >= (p_ym || '-01')::date and s.date < ((p_ym || '-01')::date + interval '1 month')), '[]'::jsonb));
end $f$;
revoke execute on function public.settle_clean_read(text) from public, anon;
grant execute on function public.settle_clean_read(text) to authenticated;

select private.audit_attach('public.settle_clean_day', '청소 정산(청소표)', array['FO', 'HK'], null, array['payload']);
