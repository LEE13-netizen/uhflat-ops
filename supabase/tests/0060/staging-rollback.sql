-- 0060 시험 DB 확인(2026-12-18): 가짜 방(main-9901 · 9902)만, 맨 끝 예외로 모두 되돌린다(남는 줄 0). 결과는 오류 글 "RESULT …"로 나온다.
-- 기대: r1={"changed": 2, "reverted": 0} at9901=true at9902=true memo9901=1 | 9902 requests 남음=false at9902>at9901=true at9901 그대로=true memo9901 지움=true
--       | 메모 글 거절=22023 | 연동이 requestsAt 보냄 거절=22023
do $$
declare d text := to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD'); r jsonb; doc jsonb; a1 bigint; a2 bigint; bad text := 'none'; out text;
begin
  r := public.gsheet_apply_clean(jsonb_build_object('date', d,
        'set', jsonb_build_object('requests', jsonb_build_object('main-9901', jsonb_build_object('from','13:00','to','15:00'), 'main-9902', jsonb_build_object('from','14:00','to','16:00')), 'memoFlag', jsonb_build_object('main-9901', 1)),
        'del', '{}'::jsonb, 'revert', '[]'::jsonb, 'seen', '{}'::jsonb,
        'changes', jsonb_build_array(jsonb_build_object('room','main-9901','fields',jsonb_build_array('requests','memoFlag')), jsonb_build_object('room','main-9902','fields',jsonb_build_array('requests'))),
        'file', jsonb_build_object('id','T','name','시험','modified','m'), 'ms', 1, 'why', 'button'));
  select data into doc from public.ops_docs where col = 'roomDays' and id = d;
  a1 := (doc -> 'requestsAt' ->> 'main-9901')::bigint;
  out := 'r1=' || r::text || ' at9901=' || (a1 is not null)::text || ' at9902=' || (doc -> 'requestsAt' ? 'main-9902')::text || ' memo9901=' || coalesce(doc -> 'memoFlag' ->> 'main-9901','-');
  perform pg_sleep(0.02);
  r := public.gsheet_apply_clean(jsonb_build_object('date', d, 'set', '{}'::jsonb,
        'del', jsonb_build_object('requests', jsonb_build_array('main-9902'), 'memoFlag', jsonb_build_array('main-9901')), 'revert', '[]'::jsonb, 'seen', '{}'::jsonb,
        'changes', jsonb_build_array(jsonb_build_object('room','main-9902','fields',jsonb_build_array('requests')), jsonb_build_object('room','main-9901','fields',jsonb_build_array('memoFlag'))),
        'file', jsonb_build_object('id','T','name','시험','modified','m2'), 'ms', 1, 'why', 'button'));
  select data into doc from public.ops_docs where col = 'roomDays' and id = d;
  a2 := (doc -> 'requestsAt' ->> 'main-9902')::bigint;
  out := out || ' | 9902 requests 남음=' || (doc -> 'requests' ? 'main-9902')::text || ' at9902>at9901=' || (a2 > a1)::text
             || ' at9901 그대로=' || ((doc -> 'requestsAt' ->> 'main-9901')::bigint = a1)::text || ' memo9901 지움=' || (not (coalesce(doc -> 'memoFlag','{}'::jsonb) ? 'main-9901'))::text;
  begin
    perform public.gsheet_apply_clean(jsonb_build_object('date', d, 'set', jsonb_build_object('memoFlag', jsonb_build_object('main-9901', '메모 글')), 'del','{}'::jsonb,'revert','[]'::jsonb,'seen','{}'::jsonb,
      'changes', jsonb_build_array(jsonb_build_object('room','main-9901','fields',jsonb_build_array('memoFlag'))), 'file', jsonb_build_object('id','T','name','시험','modified','m3'), 'ms', 1, 'why', 'button'));
  exception when others then bad := sqlstate; end;
  out := out || ' | 메모 글 거절=' || bad;
  bad := 'none';
  begin
    perform public.gsheet_apply_clean(jsonb_build_object('date', d, 'set', jsonb_build_object('requestsAt', jsonb_build_object('main-9901', 1)), 'del','{}'::jsonb,'revert','[]'::jsonb,'seen','{}'::jsonb,
      'changes', jsonb_build_array(jsonb_build_object('room','main-9901','fields',jsonb_build_array('x'))), 'file', jsonb_build_object('id','T','name','시험','modified','m4'), 'ms', 1, 'why', 'button'));
  exception when others then bad := sqlstate; end;
  out := out || ' | 연동이 requestsAt 보냄 거절=' || bad;
  raise exception 'RESULT %', out;
end $$;
