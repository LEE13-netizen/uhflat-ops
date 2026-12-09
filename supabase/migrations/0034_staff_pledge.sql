-- 0034 직원 "개인정보 및 업무정보 보호 서약" 동의 기록 — 추가만 되는 서버 기록
--   (2026-12-07 대표 결정 · 승인: 0028보다 먼저, 모든 직원. 시험 DB 진행 · PR 합치기 승인. 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림)
-- 설계: docs/예약자정보-0028-필수요건.md 2-6. 화면: web/auth.js(로그인 직후) · 문구와 판 번호: web/pledge.js
--
-- 새 표 public.staff_pledges(계정 · 시각 · 판 · 언어 · 지점). 손님 정보는 들어가지 않는다.
--   넣기   = 로그인한 본인만. 계정 · 시각 · 지점은 서버가 채운다(화면이 보낸 값을 믿지 않음). 같은 계정 · 같은 판은 한 줄(다시 넣으면 "이미 있음")
--   고치기 · 지우기 · 비우기 = 아무도 못 한다. 권한 없음 + 정책 없음 + 트리거로 한 번 더(서버 함수 service_role · 관리 SQL도 거절)
--   읽기   = 본인 것(이미 동의했는지 화면이 확인) + 관리 = private.na_ok()(OWNER · 관리 부서 부서장 · 공용 관리 계정(스위치 켜짐), 0016 · 0025와 같은 판정)
-- 계정 표(auth.users · profiles)와 외래 키로 묶지 않는다: 계정을 지워도 동의 기록은 남고, 이 표가 계정 삭제를 막지도 않는다.
-- 본인이 고칠 수 있는 계정 정보(user_metadata)에는 두지 않는다(대표 결정).
-- 0028과의 접점(2026-12-08 추가): 0028은 이 표를 직접 읽지 않고 아래 두 함수만 부른다.
--   private.pledge_cur()        = 서버가 아는 현재 판 번호(지금 1 — 0028 적용 때 2로 올린다). 화면의 판(web/pledge.js ver)과 같아야 한다 → tools/qa/ui-pledge.js가 대조
--   private.pledge_ok(p_ver)    = 지금 로그인한 계정이 판 p_ver 이상에 동의했는가. 계정 기준이다("계정당 1회" 대표 결정 — 지점 조건을 두면 지점이 바뀐 계정이 다시 동의할 길이 없다)
--   판 번호는 pledge_cur()+1까지만 받는다(화면을 거치지 않고 큰 판 번호를 직접 넣어 앞으로의 재서약을 건너뛰지 못하게. +1 = 화면이 먼저 배포되고 DB가 뒤따르는 틈)
--   남은 틈: +1 때문에, 판을 올리기 전에 누군가 화면을 거치지 않고 "다음 판"을 직접 넣어 두면 판이 오를 때 새 글을 보지 않고 통과한다(고의 우회만 해당 · 기록은 남는다).
--            → 판을 올리는 적용(0028) 때 "적용 시각 전에 들어온 다음 판 줄 수 = 0"을 확인한다.
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0034_staff_pledge.down.sql (표를 지움 = 동의 기록이 사라짐 → 되돌리기 전에 내보낸다)

-- 1) 표 ------------------------------------------------------------------------
create table if not exists public.staff_pledges (
  id bigint generated always as identity primary key,
  branch_id text not null references public.branches(id),
  user_id uuid not null,
  version integer not null,
  lang text not null,
  agreed_at timestamptz not null default now(),
  constraint staff_pledges_ver check (version between 1 and 9999),
  constraint staff_pledges_lang check (lang in ('ko', 'en')),
  constraint staff_pledges_once unique (user_id, version)
);
comment on table public.staff_pledges is '직원 보호 서약 동의 기록(0034). 추가만 됨 — 고치기 · 지우기 없음. 읽기는 본인 · 관리';
alter table public.staff_pledges enable row level security;

revoke all on table public.staff_pledges from public, anon, authenticated, service_role;
grant select, insert on table public.staff_pledges to authenticated;
grant select on table public.staff_pledges to service_role;

-- 2) 현재 판 번호 · 동의 확인(0028이 부른다) ------------------------------------------
create or replace function private.pledge_cur()
returns integer language sql stable set search_path = '' as $f$ select 1 $f$;

create or replace function private.pledge_ok(p_ver integer)
returns boolean language sql stable security definer set search_path = '' as $f$
  select p_ver is not null and (select auth.uid()) is not null
     and exists (select 1 from public.staff_pledges s where s.user_id = (select auth.uid()) and s.version >= p_ver)
$f$;
revoke execute on function private.pledge_cur(), private.pledge_ok(integer) from public, anon;
grant execute on function private.pledge_cur(), private.pledge_ok(integer) to authenticated;

-- 3) 저장 직전 검사 · 채우기 / 고치기 · 지우기 · 비우기 거절 ---------------------------
create or replace function private.pledge_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if tg_op <> 'INSERT' then
    raise exception '동의 기록은 고치거나 지울 수 없습니다' using errcode = '42501';
  end if;
  if auth.uid() is null then
    raise exception '동의 기록은 로그인한 본인만 남길 수 있습니다' using errcode = '42501';
  end if;
  new.user_id := auth.uid();                 -- 계정 · 시각 · 지점은 서버가 정한다
  new.agreed_at := now();
  new.branch_id := private.fb_branch();
  if new.branch_id is null then
    raise exception '지점을 알 수 없는 계정입니다' using errcode = '42501';
  end if;
  if new.version > private.pledge_cur() + 1 then
    raise exception '없는 서약 판입니다' using errcode = '23514';
  end if;
  return new;
end $f$;
revoke execute on function private.pledge_guard() from public, anon, authenticated;

drop trigger if exists staff_pledges_guard on public.staff_pledges;
create trigger staff_pledges_guard before insert or update or delete on public.staff_pledges
  for each row execute function private.pledge_guard();
drop trigger if exists staff_pledges_no_truncate on public.staff_pledges;
create trigger staff_pledges_no_truncate before truncate on public.staff_pledges
  for each statement execute function private.pledge_guard();

-- 4) 정책(허락만 둔다. 고치기 · 지우기 정책은 만들지 않는다 = 모두 거절) ----------------
drop policy if exists "pledge read" on public.staff_pledges;
drop policy if exists "pledge insert" on public.staff_pledges;
create policy "pledge read" on public.staff_pledges for select to authenticated
  using (user_id = (select auth.uid())
      or (branch_id = (select private.fb_branch()) and (select private.na_ok())));
create policy "pledge insert" on public.staff_pledges for insert to authenticated
  with check (user_id = (select auth.uid()) and branch_id = (select private.fb_branch()));
