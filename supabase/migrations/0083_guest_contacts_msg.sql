-- 0083 DB 명단 연락처 칸에 메신저도 — guest_contacts가 0062 메신저 아이디 · 종류도 돌려줌
-- 근거(CLAUDE.md 기록은 Ops가 함):
--   · 대표 지적(2026-12-18, Ops 10기 전달) "db 다 좋은데 연락처가 아예 빠져나오네, 왓츠앱,왓츠앱2 라인 위챗 등등"
--   · 대표 결정 329 = 가(Ops 10기 채팅 원문 "329 가"). 물은 것(Ops 전달): "DB 명단 연락처 칸에 메신저(왓츠앱 · 라인 · 위챗 등)도 넣을까요?
--     가(권장): 넣음 — 전화번호가 있으면 번호, 없으면 메신저 종류 + 아이디를 예전처럼 '왓츠앱 …' 꼴로. 새 DB 규칙 1개(guest_contacts가 메신저도
--     돌려줌) — 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업 · 적용 직전 알림. 볼 사람 · 공용 PIN 막음 · 조회 기록 · 3개월 삭제 그대로 /
--     나: 전화번호만"
--
-- 바뀌는 것(0071 public.guest_contacts만 다시 만듦)
--   · 줄 조건: 전화번호가 있거나(phone1) 메신저 아이디가 있는(msg_id) 예약 — 예전에는 phone1이 있는 줄만.
--   · 돌려주는 칸: room · ci · resKey · phone1 · phone2에 msgId · msgKind를 더함(0062 칸, 값 모양은 guest_msg_ok가 이미 막음).
--   · 조회 기록: 칸 이름만 phone · msg(값 없음, 0028 조건 3). 건수는 돌려준 줄 수.
-- 그대로인 것: 볼 사람 = private.guest_actor()(개인 계정 · 프론트 · 관리 · OWNER · 서약 판 3 · 공용 PIN 거절) · 기간 최대 366일 ·
--   사라진 줄 · 노쇼 줄 제외 · 부르기 전 guest_purge_branch(연락처 · 메신저 3개월 삭제, 0050 · 0062) · 결정 135 하루 100번 셈(0071) · 저장 없음.
-- 먼저 있어야 하는 것: 0062(guest_info.msg_id · msg_kind 칸). 되돌리기: supabase/rollback/0083_guest_contacts_msg.down.sql(0071 판). 여러 번 돌려도 같다.

create or replace function public.guest_contacts(p_from date, p_to date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; rows jsonb; n int;
begin
  a := private.guest_actor(); b := private.fb_branch();
  if p_from is null or p_to is null or p_to < p_from then raise exception '기간을 골라 주십시오.' using errcode = '22023'; end if;
  if p_to - p_from > 366 then raise exception '기간은 1년까지입니다.' using errcode = '22023'; end if;
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('room', g.room_id, 'ci', g.ci_date, 'resKey', private.guest_reskey(g.res_no),
           'phone1', g.phone1, 'phone2', g.phone2, 'msgId', g.msg_id, 'msgKind', g.msg_kind) order by g.ci_date, g.room_id), '[]'::jsonb), count(*)
    into rows, n
    from (select * from public.guest_info x
           where x.branch_id = b and x.ci_date between p_from and p_to
             and (x.phone1 is not null or x.msg_id is not null) and x.gone_at is null and x.noshow_at is null
           order by x.ci_date, x.room_id limit 5000) g;
  perform private.guest_log(a, 'contacts', null, p_from, n, array['phone', 'msg']);
  return jsonb_build_object('rows', rows, 'n', n, 'stale', private.guest_stale());
end $f$;
revoke execute on function public.guest_contacts(date, date) from public, anon;
grant execute on function public.guest_contacts(date, date) to authenticated;
