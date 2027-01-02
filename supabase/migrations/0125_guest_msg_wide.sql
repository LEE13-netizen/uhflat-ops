-- 0125 연락처가 없으면 메신저 아이디라도 — 대표 결정 638(2027-01-02, 원문 "고객정보에 연락처 없으면 아이디라도 넣어줘 위챗 477 카톡 jiny 이런식으로 들어가게" · "고쳐줘"): 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림
-- 바꾸는 것: 함수 두 개(표 · 색인 · 권한 · 저장된 값 변경 없음)
--   1) private.guest_msg_ok: 받는 꼴을 넓힘 — 숫자만 2~7자리(477) · 영문 2자부터 · 숫자로 시작하는 영문 아이디 · 한글 · 한자 · 가나 이름. 안내 글(안내 · 완료 · 발송 …)과 숫자 8자리 이상(전화 · 카드)은 안 받음.
--      옛 규칙(0062)이 받던 값은 모두 그대로 받는다 → 이미 저장된 줄은 표 검사(guest_info_msg_ok)에 계속 맞음. js/seocho-ct.js msgShape와 같은 식(tools/qa/sql/msgid-shape-table.js가 글자까지 비교)
--   2) public.guest_list(재실 안내 · 「청소 · 재실」 표): 돌려주는 칸에 msgId를 더함(0085는 종류만) — 번호가 없는 손님의 연락처 칸에 「위챗 477」
-- 그대로: 볼 사람(guest_actor — 프론트 · 관리 · OWNER 개인 계정 · 공용 PIN 거절) · 조회 기록(칸 이름 msg, 값 없음) · 연락처와 같은 3개월 삭제 · 감사 기록에 값 없음 · guest_upsert(0120) · 같은 손님 판정(guest_other)
-- 옛 서버 함수 · 옛 구글 스크립트와 섞여도 안전(그 칸만 비고 줄은 받음). 되돌리기: supabase/rollback/0125_guest_msg_wide.down.sql. 여러 번 돌려도 같다.

create or replace function private.guest_msg_ok(p_id text, p_kind text)
returns boolean language sql immutable set search_path = '' as $f$
  select case
    when p_id is null or coalesce(p_kind, '') not in ('라인', '왓츠앱', '위챗', '카톡') or char_length(p_id) > 30 or p_id ~ '[0-9]{8}' then false
    when p_id ~ '^[A-Za-z][A-Za-z0-9_.-]+$' or p_id ~ '^[0-9]{2,7}$' or p_id ~ '^[0-9]{1,7}[A-Za-z_][A-Za-z0-9_.-]{2,22}$' then true
    when p_id ~ '[\uAC00-\uD7A3]' then char_length(p_id) between 2 and 10 and p_id ~ '^[A-Za-z\u00C0-\u024F\u0400-\u04FF\u0E00-\u0E7F\u1E00-\u1EFF\u3005\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7A3]+( [A-Za-z\u00C0-\u024F\u0400-\u04FF\u0E00-\u0E7F\u1E00-\u1EFF\u3005\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7A3]+){0,2}$'
      and p_id !~ '(안내|완료|발송|전송|확인|요청|예정|없음|없어|없는|문의|연락|답장|답변|회신|보냄|보내|대기|추가|친구|가능|불가|필요|미기재|모름|추후|고객|손님|투숙|예약|취소|환불|결제|입금|입실|퇴실|체크|객실|호실|수건|침대|청소|조식|주차|번호|아이디|이름|성함|메시지|메세지|문자|전화|상담|안됨|안 됨|거절|차단|등록|오류|변경|연장|사용|으로|에서|에게|통해|내일|오늘|금일|도착|출발|시간)'
    else (char_length(p_id) >= 2 or p_id ~ '^[\u3005\u3040-\u30FF\u3400-\u9FFF]$') and p_id ~ '^[A-Za-z\u00C0-\u024F\u0400-\u04FF\u0E00-\u0E7F\u1E00-\u1EFF\u3005\u3040-\u30FF\u3400-\u9FFF][A-Za-z\u00C0-\u024F\u0400-\u04FF\u0E00-\u0E7F\u1E00-\u1EFF\u3005\u3040-\u30FF\u3400-\u9FFF0-9_.-]*( [A-Za-z\u00C0-\u024F\u0400-\u04FF\u0E00-\u0E7F\u1E00-\u1EFF\u3005\u3040-\u30FF\u3400-\u9FFF][A-Za-z\u00C0-\u024F\u0400-\u04FF\u0E00-\u0E7F\u1E00-\u1EFF\u3005\u3040-\u30FF\u3400-\u9FFF0-9_.-]*){0,2}$'
      and char_length(regexp_replace(p_id, '[^0-9]', '', 'g')) < 8 end
$f$;
revoke execute on function private.guest_msg_ok(text, text) from public, anon;

create or replace function public.guest_list(p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; rows jsonb; n int;
begin
  a := private.guest_actor(); b := private.fb_branch();
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('room', g.room_id, 'name', g.name,
           'phone1', g.phone1, 'phone1Src', g.phone1_src, 'phone2', g.phone2, 'phone2Src', g.phone2_src, 'msgKind', g.msg_kind, 'msgId', g.msg_id) order by g.room_id), '[]'::jsonb),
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
