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
-- 0028 뒤: 예약자 정보 저장소의 읽기 정책이 "현재 판에 동의한 계정"을 이 표로 확인한다(그때 판 번호를 서버 설정에도 둔다 — 이번 범위 아님).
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

-- 2) 저장 직전 검사 · 채우기 / 고치기 · 지우기 · 비우기 거절 ---------------------------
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
  return new;
end $f$;
revoke execute on function private.pledge_guard() from public, anon, authenticated;

drop trigger if exists staff_pledges_guard on public.staff_pledges;
create trigger staff_pledges_guard before insert or update or delete on public.staff_pledges
  for each row execute function private.pledge_guard();
drop trigger if exists staff_pledges_no_truncate on public.staff_pledges;
create trigger staff_pledges_no_truncate before truncate on public.staff_pledges
  for each statement execute function private.pledge_guard();

-- 3) 정책(허락만 둔다. 고치기 · 지우기 정책은 만들지 않는다 = 모두 거절) ----------------
drop policy if exists "pledge read" on public.staff_pledges;
drop policy if exists "pledge insert" on public.staff_pledges;
create policy "pledge read" on public.staff_pledges for select to authenticated
  using (user_id = (select auth.uid())
      or (branch_id = (select private.fb_branch()) and (select private.na_ok())));
create policy "pledge insert" on public.staff_pledges for insert to authenticated
  with check (user_id = (select auth.uid()) and branch_id = (select private.fb_branch()));
