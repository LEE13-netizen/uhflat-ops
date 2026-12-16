-- 0071 DB 명단 연락처 칸 — 기간 단위 연락처 읽기 함수 public.guest_contacts(p_from, p_to)
-- 근거(CLAUDE.md 기록은 Ops가 함):
--   · 대표 지시(2026-12-17, Ops 9기 전달) "db명단은 예약표가 연동인데 왜 두 번 올려야해 … 윙스 자료 넣으면 바로 출력되게" ·
--     "디비 명단 출력에 필요한건 고객 성함 체크인아웃 날짜 리드타임 뭐 금액 투숙객단위 … 해봐야 연락처정도인데"
--   · 대표 결정 258 = 가(Ops 9기 채팅 원문 "258 가"). 물은 것(Ops 전달): "DB 명단의 연락처 칸 — 가: 새 DB 규칙으로 채움, DB 명단을 보는 사람이
--     기간 단위로 연락처를 한 번에 읽고 조회 기록은 1번만, 공용 PIN 막음, 연락처 볼 사람은 지금처럼 프론트 · 관리 · OWNER, '가'면 시험 DB 진행 ·
--     PR 합치기 승인으로 기록, 운영 적용은 백업 · 적용 직전 알림, 대가: 손님 연락처가 한 화면에 수십 건 / 나: 객실번호 유지"
--
-- 만드는 것
--   1) public.guest_contacts(p_from date, p_to date): 입실일이 [p_from, p_to]인 예약 중 연락처가 있는 줄만, 방 · 입실일 · 예약번호 비교 키 ·
--      연락처 1 · 2를 돌려준다. 이름 · 메모 · 플랫폼은 돌려주지 않는다(16열의 성함은 윙스에서 옴).
--      볼 사람 = private.guest_actor() 그대로(개인 계정 · 프론트 · 관리 · OWNER · 서약 판 3 · 공용 PIN 거절).
--      기간 = 최대 366일(DB 명단 화면이 받는 윙스 파일 범위 1년과 같음) — 한 번 부르면 끝나도록.
--      사라진 줄(gone_at) · 노쇼 줄은 넣지 않는다.
--      조회 기록 = 부를 때마다 guest_view_log 한 줄(act 'contacts', 기간 시작일 · 건수, 칸 이름 phone만 — 값 없음).
--   2) guest_view_log 종류에 'contacts' 추가.
--   3) public.guest_heavy(결정 135 하루 100번 알림): 세는 종류에 'contacts'를 더함(한 번 부르면 1번).
-- 그대로인 것: 표 잠금(함수로만) · 연락처 자동 삭제(3개월, 0050) — 부르기 전에 guest_purge_branch로 기한 지난 연락처를 먼저 지움 ·
--   감사 기록 · 로그에 값을 복사하지 않음(0028 조건 3) · 저장 없음(화면은 내려받기 · 행 복사에만 넣음).
-- 되돌리기: supabase/rollback/0071_guest_contacts.down.sql. 여러 번 돌려도 같다.

-- 1) 조회 기록 종류 ------------------------------------------------------------------
alter table public.guest_view_log drop constraint if exists guest_view_log_act_check;
alter table public.guest_view_log add constraint guest_view_log_act_check
  check (act in ('view','list','edit','import','search','book','recon','board','move','contacts'));

-- 2) 기간 단위 연락처 읽기 ------------------------------------------------------------
create or replace function public.guest_contacts(p_from date, p_to date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; rows jsonb; n int;
begin
  a := private.guest_actor(); b := private.fb_branch();
  if p_from is null or p_to is null or p_to < p_from then raise exception '기간을 골라 주십시오.' using errcode = '22023'; end if;
  if p_to - p_from > 366 then raise exception '기간은 1년까지입니다.' using errcode = '22023'; end if;
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('room', g.room_id, 'ci', g.ci_date, 'resKey', private.guest_reskey(g.res_no),
           'phone1', g.phone1, 'phone2', g.phone2) order by g.ci_date, g.room_id), '[]'::jsonb), count(*)
    into rows, n
    from (select * from public.guest_info x
           where x.branch_id = b and x.ci_date between p_from and p_to
             and x.phone1 is not null and x.gone_at is null and x.noshow_at is null
           order by x.ci_date, x.room_id limit 5000) g;
  perform private.guest_log(a, 'contacts', null, p_from, n, array['phone']);
  return jsonb_build_object('rows', rows, 'n', n, 'stale', private.guest_stale());
end $f$;
revoke execute on function public.guest_contacts(date, date) from public, anon;
grant execute on function public.guest_contacts(date, date) to authenticated;

-- 3) 많이 찾은 계정(135 = 가): contacts도 1번으로 셈 ----------------------------------------
create or replace function public.guest_heavy()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); b text := private.fb_branch();
begin
  if a is null or not coalesce((a ->> 'owner')::boolean, false) then raise exception 'SYSTEM OWNER만 봅니다.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('uid', l.uid, 'who', pr.name, 'n', l.n) order by l.n desc)
                     from (select x.uid, count(*)::int n from public.guest_view_log x
                            where x.branch_id = b and x.act in ('search','book','contacts') and x.uid is not null
                              and x.at >= private.guest_kst((now() at time zone 'Asia/Seoul')::date, 0)
                            group by x.uid having count(*) > 100) l
                     left join public.profiles pr on pr.user_id = l.uid), '[]'::jsonb);
end $f$;
revoke execute on function public.guest_heavy() from public, anon;
grant execute on function public.guest_heavy() to authenticated;
