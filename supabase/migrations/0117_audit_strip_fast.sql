-- 0117 감사 기록의 "저장 직전 판"을 가볍게 — 대표 결정 592 = 가(2026-12-29, 원문 "둘다 권장안으로"): 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림
-- 왜: 객실 상태 · 예약표 기간 · 객실 정보 · 설정 · 월 매출을 저장할 때마다 바로 전 판에서 손님 정보 · 메모 칸을 빼는데, 뺄 칸이 하나도 없는 큰 문서도 칸마다 확인해 저장 시간의 대부분을 썼다
-- 바꾸는 것(함수 하나): 뺄 칸 이름이 문서에 하나도 없으면 그대로 돌려준다. 하나라도 보이면 예전처럼 하나하나 확인한다. 남는 기록 · 가리는 칸 · 권한은 그대로
-- 모든 저장에 걸리는 함수라 예약표 규칙(0115)과 따로 둔다. 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0117_audit_strip_fast.down.sql. 시험: tools/qa/sql/0117-audit-strip-local.sh(등록된 모음 전부, 옛 함수와 비교)

-- 저장 직전 판에서 뺄 칸(손님 정보 · 이전 메모 · 가릴 칸)이 문서 어디에도 없으면 그대로. 칸 이름이 글자로 보이기만 해도 예전처럼 하나하나 확인한다
create or replace function private.audit_strip(v jsonb, masks text[])
returns jsonb language sql immutable set search_path = '' as $f$
  select case when v is not null and strpos(t, '__prev": ') = 0
                and not exists (select 1 from unnest(array['guest','guestName','name','name_raw','resNo','res_no','resno','phone','phone1','phone2','tel','mobile','contact','booker','bookerName']
                                  || array(select regexp_replace(ltrim(m, '!'), '^.*[.]', '') from unnest(coalesce(masks, '{}')) m)) k where k = '*' or strpos(t, to_json(k)::text || ': ') > 0)
         then jsonb_build_object('data', v, 'stripped', '[]'::jsonb)
         else jsonb_build_object('data', private.audit_strip_v(v, masks, '{}'), 'stripped', private.audit_strip_p(v, masks, '{}')) end
    from (select v::text t offset 0) q
$f$;
revoke execute on function private.audit_strip(jsonb, text[]) from public, anon, authenticated;
