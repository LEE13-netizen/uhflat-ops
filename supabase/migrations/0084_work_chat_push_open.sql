-- 0084 업무 채팅: 끝난 일은 푸시를 보내지 않음(2026-12-19 대표 결정 338 = 가, 원문 "338 보내지않기")
--   질문 338(Ops 전달): "이미 끝난 일(완료된 불출 등)도 키핑에게 푸시를 보낼까요? 가(권장): 보내지 않음 — 끝난 일이면 푸시를 건너뛰는 작은 DB 규칙 1개(서버 함수 1개만 · 표 변경 없음),
--   시험 DB 진행 · PR 합치기 승인, 운영 적용은 백업 · 직전 알림 / 나: 그대로"
--   배경: 결정 331(이미 한 불출 = 바로 완료)로 채팅 글을 완료된 불출에 연결(chat_link)하면 0076 chat_push_ref가 열린 상태를 보지 않아 근무 중 키핑에게 푸시가 1번 갔다.
--   바꾸는 것: private.chat_push_ref 한 줄 — 연결 기록 상태(private.chat_ref_state)의 open이 참일 때만 보낸다.
--     open = 불출: 출발 · 완료 · 못 함 · 취소 아님 / 시설 업무: 접수 · 배정 / 분실물: 프론트 받음 전(0076 정의 그대로).
--     다시 울림(chat_ring_tick)은 원래 열린 일만 부르므로 동작 같음. 표 · 권한 · 다른 함수 변경 없음.
--   되돌리기: 0076의 chat_push_ref 정의를 다시 실행.

create or replace function private.chat_push_ref(m public.chat_msgs, p_heads boolean, p_tag text)
returns void language plpgsql security definer set search_path = '' as $f$
declare s jsonb; u uuid[]; nm constant jsonb := '{"deliveries":"불출","tasks":"시설 업무","lostFound":"분실물"}';
begin
  s := private.chat_ref_state(m.branch_id, m.ref_col, m.ref_id);
  if s is null or not coalesce((s ->> 'open')::boolean, false) then return; end if;   -- 0084(결정 338): 이미 끝난 · 출발한 · 취소된 기록은 푸시 안 보냄
  u := array(select x from unnest(private.chat_dept_uids(m.branch_id, s ->> 'dept', s ->> 'b', p_heads)) x where x is distinct from m.uid);
  if cardinality(u) = 0 then return; end if;
  perform private.chat_out_put('push-send', m.id, jsonb_build_object('act', 'send', 'branch', m.branch_id, 'uids', to_jsonb(u), 'kind', 'chat-' || m.ref_col,
    'ref', m.id::text, 'title', case when p_tag <> '' then p_tag || ' · ' else '' end || (nm ->> m.ref_col)
      || case when cardinality(m.rooms) > 0 then ' · ' || array_to_string(array(select split_part(r, '-', 2) from unnest(m.rooms) r), ' ') else '' end,
    'body', left(m.body, 80), 'url', '?chat=' || m.id, 'tag', 'chat-' || m.id, 'urgent', coalesce((s ->> 'urgent')::boolean, false) or coalesce((m.parse ->> 'urgent')::boolean, false)));
end $f$;
revoke execute on function private.chat_push_ref(public.chat_msgs, boolean, text) from public, anon, authenticated, service_role;
