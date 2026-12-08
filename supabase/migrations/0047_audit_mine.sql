-- 0047 내 최근 기록(본인 되돌리기용 읽기) — 0039 승인 범위의 구현 일부(대표 결정 35 = 가 "되돌리기 = 누른 본인 + 그 부서 부서장 + OWNER",
--   결정 61 조건 "청소 완료를 잘못 누르든 되돌리기해서 복구할 기능은 있어야함"). Ops 2기 판단(2026-12-08) — 권한을 넓히지 않고 본인 줄만 읽는다
-- 왜: 일반 직원은 「감사 로그」(audit_list = OWNER · 책임 매니저 · 부서장)를 못 본다. 그래서 본인 것을 되돌리려면
--     화면(객실 창 · 업무 창 · 불출 · 청소 완료)이 "내가 방금 한 일"의 기록 번호를 알아야 한다 → 그 목록만 돌려주는 함수
-- 돌려주는 것: 기록 번호 · 시각 · 모음 · 문서 · 객실 · 동작 이름 · 되돌림 여부 · 되돌릴 수 있는 줄인지
--   돌려주지 않는 것: 바뀐 값(전 · 후) · 바뀐 칸 이름 · 다른 사람 줄 · 화면 동작 기록(note) — 손님 정보 칸은 원래 감사 기록에 값이 없다(0039)
-- 되돌리기 자체는 public.audit_undo(0039) 그대로(누른 사람 권한 · 충돌 검사)
-- 0039 뒤에 적용(private.biz_audit가 있어야 함). 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0047_audit_mine.down.sql
-- p: {col, doc_id, room, hours(기본 24, 최대 72), limit(기본 10, 최대 20)}
create or replace function public.audit_mine(p jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor();
  h int := least(greatest(coalesce((p ->> 'hours')::int, 24), 1), 72);
  lim int := least(greatest(coalesce((p ->> 'limit')::int, 10), 1), 20);
  rows jsonb;
begin
  if a is null or a ->> 'kind' <> 'personal' then
    raise exception '내 기록은 개인 계정으로만 볼 수 있습니다(공용 계정 기록은 부서장에게 요청하세요)' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'at', b.at, 'col', b.col, 'doc_id', b.doc_id, 'room', b.room, 'label', b.label, 'op', b.op,
           'undone', b.undone_by is not null, 'can', b.op not in ('undo', 'note') and b.undone_by is null) order by b.id desc), '[]'::jsonb)
    into rows
    from (select * from private.biz_audit x
           where x.actor_uid = auth.uid() and x.actor_kind = 'personal' and x.branch_id = private.fb_branch()
             and x.op <> 'note' and x.at > now() - make_interval(hours => h)
             and (p ->> 'col' is null or x.col = p ->> 'col')
             and (p ->> 'doc_id' is null or x.doc_id = p ->> 'doc_id')
             and (p ->> 'room' is null or x.room = p ->> 'room')
           order by x.id desc limit lim) b;
  return jsonb_build_object('rows', rows);
end $f$;
revoke execute on function public.audit_mine(jsonb) from public, anon;
grant execute on function public.audit_mine(jsonb) to authenticated;
