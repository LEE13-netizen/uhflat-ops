-- 0085 재실 안내 목록(guest_list)이 메신저 종류도 돌려줌 — 「청소 · 재실」 표 연락수단 칸
-- 근거(CLAUDE.md 기록은 Ops가 함):
--   · 대표 지시(2026-12-19, Ops 10기 전달) "청소표는 기존 폼을 유지해줘야 키핑에서 육안으로 적응이 빠를거라 이걸 최대한 청소표에 맞춰주되 디자인 적으로만 ops로"
--   · 대표 결정 337 = 가(Ops 10기 전달, 원문 "가 336가 337 가"). 물은 것(docs/청소표-모양맞추기-차이표.md 6장 C):
--     "가(권장): 재실 안내 목록 서버 함수(guest_list)가 메신저 종류도 돌려주게 — 새 DB 규칙 1개(값 = 0062 칸, 볼 사람 · 공용 PIN 막음 · 조회 기록 ·
--     3개월 삭제 그대로). 그 전까지는 번호 모양으로만 / 나: 번호 모양으로만" — 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림.
--   · 번호 0085 = Ops 10기 확정(0084는 업무 채팅 B 후보).
--
-- 바뀌는 것(0068 public.guest_list만 다시 만듦)
--   · 돌려주는 칸에 msgKind(0062 guest_info.msg_kind — 라인 · 왓츠앱 · 위챗 · 카톡 중 하나 또는 null)를 더함. 메신저 아이디(msg_id)는 돌려주지 않는다(표에 필요 없음).
--   · 조회 기록: 칸 이름만 msg(값 없음, 0028 조건 3) — 예전처럼 null이 아니라 array['phone','msg'].
-- 그대로인 것: 볼 사람 = private.guest_actor()(개인 계정 · 프론트 · 관리 · OWNER · 서약 판 3 · 공용 PIN 거절) · 줄 고르기(연박 · 사라짐 · 노쇼 제외 · 방마다 한 줄, 0068) ·
--   부르기 전 guest_purge_branch(연락처 · 메신저 3개월 삭제) · 돌려주는 다른 칸 · 권한(authenticated 실행, anon · public 없음).
-- 먼저 있어야 하는 것: 0062(msg_kind 칸) · 0068. 되돌리기: supabase/rollback/0085_guest_list_msg.down.sql(0068 판). 여러 번 돌려도 같다.

create or replace function public.guest_list(p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; rows jsonb; n int;
begin
  a := private.guest_actor(); b := private.fb_branch();
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('room', g.room_id, 'name', g.name,
           'phone1', g.phone1, 'phone1Src', g.phone1_src, 'phone2', g.phone2, 'phone2Src', g.phone2_src, 'msgKind', g.msg_kind) order by g.room_id), '[]'::jsonb),
         count(*)
    into rows, n
    from (select distinct on (x.room_id) x.* from public.guest_info x
           where x.branch_id = b and x.ci_date < p_date and x.plan_out > p_date and x.gone_at is null and x.noshow_at is null   -- 0068
           order by x.room_id, x.ci_date desc) g
    join public.ops_docs d on d.col = 'roomDays' and d.id = to_char(p_date, 'YYYY-MM-DD') and d.branch_id = b
   where d.data -> 'rooms' -> g.room_id ->> 'stay' = '연박';
  perform private.guest_log(a, 'list', null, p_date, n, array['phone', 'msg']);
  return jsonb_build_object('rows', rows, 'stale', private.guest_stale(), 'coFail', private.guest_cofail());
end $f$;
revoke execute on function public.guest_list(date) from public, anon;
grant execute on function public.guest_list(date) to authenticated;
