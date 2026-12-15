-- 0058 손님 장부 찾기를 1년 · 100줄 쪽 넘기기로 — guest_search(0050) 한 함수
-- 근거(CLAUDE.md 2026-12-11):
--   · 대표 지시(Ops 4기 09:14 UTC) "손님 목록은 전체 고객목록으로 해서 시트에 있는 모든 1년치 예약건 조회 가능하게 해야함 …
--     윙스 전체 고객목록 참고해서 만들어줘 우리형식에 맞게"
--   · 대표 결정 183 = 가(원문 09:29 UTC "182가 183 가 184가"): 기간 최대 1년, 100줄씩 다음 쪽, 결정 135(하루 100번 알림) 그대로.
--     "시험 DB 진행과 PR 합치기까지 승인 … 운영 DB 적용은 합친 뒤 백업하고, 적용 직전에 알려 드립니다"(질문 문구, Ops 전달).
--   · 182 = 가(목록은 예약번호 뒤 4자리, 줄을 누르면 전체 — guest_get, 조회 기록) · 184 = 가(국적 칸 없음): 돌려주는 칸은 그대로.
--
-- 바꾸는 것: public.guest_search
--   ① 기간 31일 → 366일(1년, 윤년 포함)
--   ② 한 번에 50줄 → 100줄, p_offset(0, 100, 200 …)으로 다음 쪽. 돌려주는 값에 total(조건에 맞는 전체 건수) · offset 추가
--      (마지막 쪽 뒤를 부르면 rows = [] · total = 0 · more = false)
--   ③ 인자 하나(p_offset, 기본 0)가 늘어 옛 함수(5인자)는 지우고 새로 만든다 — 옛 화면(p_q · p_from · p_to만 보냄)도 그대로 돈다
-- 그대로인 것: 볼 사람(private.guest_actor = 프론트 · 관리 · OWNER 개인 계정) · 찾기어 규칙(이름 2글자 · 번호 4자리) · 돌려주는 칸
--   (이름 · 예약번호 뒤 4자리 · 플랫폼 · 상태 · 연락처 있음 여부 — 전체 예약번호 · 연락처는 guest_get만) · 조회 기록(쪽마다 한 줄,
--   찾기어는 남기지 않음) · 자동 삭제 · 결정 135 알림(쪽 넘기기도 1번으로 셈).
-- 되돌리기: supabase/rollback/0058_guest_search_year.down.sql(0050 판으로). 여러 번 돌려도 같다.

drop function if exists public.guest_search(text, date, date, text, text);

create or replace function public.guest_search(p_q text, p_from date, p_to date, p_room text default null, p_state text default null, p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; q text := nullif(btrim(coalesce(p_q, '')), ''); qd text; qn text; rows jsonb; n int; tot int; off int := coalesce(p_offset, 0);
begin
  a := private.guest_actor(); b := private.fb_branch();
  if p_from is null or p_to is null or p_to < p_from then raise exception '기간을 골라 주십시오.' using errcode = '22023'; end if;
  if p_to - p_from > 366 then raise exception '기간은 1년까지 볼 수 있습니다.' using errcode = '22023'; end if;
  if off < 0 or off > 100000 or off % 100 <> 0 then raise exception '쪽 값이 올바르지 않습니다.' using errcode = '22023'; end if;
  if p_state is not null and p_state not in ('gone','noshow','out','stay','future') then raise exception '상태 값이 올바르지 않습니다.' using errcode = '22023'; end if;
  if q is not null then
    qd := regexp_replace(q, '[^0-9]', '', 'g');
    qn := lower(regexp_replace(q, '[\s.,·]', '', 'g'));
    if not (length(qd) >= 4 or (qd = '' and char_length(qn) >= 2)) then
      raise exception '이름은 2글자, 번호는 4자리 이상 넣어 주십시오.' using errcode = '22023';
    end if;
  end if;
  perform private.guest_purge_branch(b);
  with hit as (
    select g.*, private.guest_state(g) st from public.guest_info g
     where g.branch_id = b and g.ci_date <= p_to and g.plan_out >= p_from
       and (p_room is null or g.room_id = p_room)
       and (p_state is null or private.guest_state(g) = p_state)
       and (q is null
            or (qd <> '' and length(qd) >= 4 and (regexp_replace(coalesce(g.res_no, ''), '[^0-9]', '', 'g') like '%' || qd || '%'
                                               or regexp_replace(coalesce(g.phone1, ''), '[^0-9]', '', 'g') like '%' || qd || '%'
                                               or regexp_replace(coalesce(g.phone2, ''), '[^0-9]', '', 'g') like '%' || qd || '%'
                                               or private.guest_reskey(g.res_no) like '%' || upper(regexp_replace(q, '[^A-Za-z0-9]', '', 'g')) || '%'))
            or (qd = '' and lower(regexp_replace(coalesce(g.name, ''), '[\s.,·]', '', 'g')) like '%' || qn || '%'))),
  pg as (
    select hit.*, count(*) over () tot from hit
     order by hit.ci_date desc, hit.room_id
     offset off limit 100)
  select coalesce(jsonb_agg(jsonb_build_object('room', h.room_id, 'ci', h.ci_date, 'out', h.plan_out, 'nights', h.plan_out - h.ci_date,
           'name', h.name, 'resLast4', right(private.guest_reskey(h.res_no), 4), 'platform', h.platform,
           'state', h.st, 'hasPhone', h.phone1 is not null, 'sheetPos', h.sheet_pos) order by h.ci_date desc, h.room_id), '[]'::jsonb),
         count(*), coalesce(max(h.tot), 0)
    into rows, n, tot
    from pg h;
  perform private.guest_log(a, case when q is null then 'book' else 'search' end, p_room, p_from, n, null);
  return jsonb_build_object('rows', rows, 'more', off + n < tot, 'total', tot, 'offset', off, 'stale', private.guest_stale());
end $f$;

revoke execute on function public.guest_search(text, date, date, text, text, integer) from public, anon;
grant execute on function public.guest_search(text, date, date, text, text, integer) to authenticated;
