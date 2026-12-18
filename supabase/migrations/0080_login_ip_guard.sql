-- 0080 로그인 · 같은 곳(IP)에서 여러 계정 시도 막기 (대표 결정 302 = 가, 2026-12-18)
--   물은 것(Ops 10기 전달): "로그인 잠금 = 관리자 해제 대신 시간 잠금(예 30분) + 같은 IP에서 여러 계정 시도 막기. 새 DB 규칙 1개 —
--   시험 DB 진행 · PR 합치기 승인, 운영 적용은 백업 뒤 적용 직전 알림". 근거: docs/보안점검-오픈전-20261218.md E1.
--   계정별 시간 잠금은 서버 함수(login · _shared/common.ts lockFor)에서 바꾸고 DB 변경은 없다. 이 규칙은 IP 쪽만.
-- 저장: IP 원문은 저장하지 않는다. 서버 함수가 서버 비밀값(pepper)으로 감싼 HMAC 앞 8바이트(16글자)만 넘긴다(_shared/common.ts ipTag).
--   보관 = 하루(실패를 적을 때마다 하루 지난 줄을 지움 — 예약 작업 없음). 실패만 적는다(성공 · 아이디 · 계정은 적지 않음).
-- 권한: 표는 아무 역할도 직접 읽지 못한다(RLS 켜짐 · 정책 없음 · 권한 회수). 함수 2개는 service_role(서버 함수)만 실행.
-- 되돌리기: supabase/rollback/0080_login_ip_guard.down.sql. 여러 번 돌려도 같다.

create table if not exists public.login_ip_fail (
  id bigint generated always as identity primary key,
  ipt text not null check (ipt ~ '^[0-9a-f]{16}$'),
  at timestamptz not null default now()
);
create index if not exists login_ip_fail_ipt_at on public.login_ip_fail (ipt, at desc);
create index if not exists login_ip_fail_at on public.login_ip_fail (at);
alter table public.login_ip_fail enable row level security;
revoke all on table public.login_ip_fail from public, anon, authenticated, service_role;

-- 최근 p_min분 동안 그 표식의 실패 수
create or replace function public.login_ip_count(p_ipt text, p_min int default 15)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.login_ip_fail f
  where f.ipt = p_ipt and f.at > now() - make_interval(mins => least(greatest(coalesce(p_min, 15), 1), 1440))
$$;

-- 실패 1건 적기 + 하루 지난 줄 지우기. 돌려줌 = 적은 뒤 최근 15분 실패 수
create or replace function public.login_ip_fail_add(p_ipt text)
returns int language plpgsql security definer set search_path = '' as $$
begin
  if p_ipt is null or p_ipt !~ '^[0-9a-f]{16}$' then raise exception 'ipt 형식' using errcode = '22023'; end if;
  delete from public.login_ip_fail where at < now() - interval '1 day';
  insert into public.login_ip_fail (ipt) values (p_ipt);
  return public.login_ip_count(p_ipt, 15);
end $$;

revoke all on function public.login_ip_count(text, int) from public, anon, authenticated;
revoke all on function public.login_ip_fail_add(text) from public, anon, authenticated;
grant execute on function public.login_ip_count(text, int) to service_role;
grant execute on function public.login_ip_fail_add(text) to service_role;
