-- 0062 시험 DB 확인(2026-12-18): 가짜 값만, 맨 끝 예외로 모두 되돌린다(남는 줄 0). 결과는 오류 글 "RESULT …"로 나온다.
-- 기대: 1 저장=라인/fakeline01 | 2 칸없음 그대로=true | 3 null→비움=true | 4 전화꼴 버림=true ok=1 모르는종류 버림=true | 5 표검사=거절 |
--       6 기한지남 안받음=true 삭제가지움=true | 7 감사줄=n 값없음=true 칸이름=true
do $$
declare t date := (now() at time zone 'Asia/Seoul')::date; r jsonb; g public.guest_info; out text := ''; n0 bigint; aud text; row1 jsonb;
begin
  select coalesce(max(id),0) into n0 from private.biz_audit;
  row1 := jsonb_build_object('room','main-9901','ci',t,'out',t+2,'name','가짜손님','resNo','AG99001','phones','[]'::jsonb);
  r := public.guest_put_sync(jsonb_build_array(row1 || jsonb_build_object('msg', jsonb_build_object('id','fakeline01','kind','라인'))), 'SEOCHO');
  select * into g from public.guest_info where branch_id='SEOCHO' and room_id='main-9901' and ci_date=t;
  out := '1 저장=' || coalesce(g.msg_kind,'-') || '/' || coalesce(g.msg_id,'-');
  r := public.guest_put_sync(jsonb_build_array(row1), 'SEOCHO');
  select * into g from public.guest_info where branch_id='SEOCHO' and room_id='main-9901' and ci_date=t;
  out := out || ' | 2 칸없음 그대로=' || (g.msg_id = 'fakeline01')::text;
  r := public.guest_put_sync(jsonb_build_array(row1 || jsonb_build_object('msg', null)), 'SEOCHO');
  select * into g from public.guest_info where branch_id='SEOCHO' and room_id='main-9901' and ci_date=t;
  out := out || ' | 3 null→비움=' || (g.msg_id is null and g.msg_kind is null)::text;
  r := public.guest_put_sync(jsonb_build_array(row1 || jsonb_build_object('msg', jsonb_build_object('id','a12345678','kind','라인'))), 'SEOCHO');
  select * into g from public.guest_info where branch_id='SEOCHO' and room_id='main-9901' and ci_date=t;
  out := out || ' | 4 전화꼴 버림=' || (g.msg_id is null)::text || ' ok=' || (r->>'ok');
  r := public.guest_put_sync(jsonb_build_array(row1 || jsonb_build_object('msg', jsonb_build_object('id','fakeid01','kind','텔레그램'))), 'SEOCHO');
  select * into g from public.guest_info where branch_id='SEOCHO' and room_id='main-9901' and ci_date=t;
  out := out || ' 모르는종류 버림=' || (g.msg_id is null)::text;
  begin update public.guest_info set msg_id='a12345678', msg_kind='라인' where id=g.id; out := out || ' | 5 표검사=통과(X)';
  exception when check_violation then out := out || ' | 5 표검사=거절'; end;
  r := public.guest_put_sync(jsonb_build_array(jsonb_build_object('room','main-9902','ci',t-120,'out',t-100,'name','가짜옛손님','phones','[]'::jsonb,'msg', jsonb_build_object('id','fakeold01','kind','왓츠앱'))), 'SEOCHO');
  select * into g from public.guest_info where branch_id='SEOCHO' and room_id='main-9902' and ci_date=t-120;
  out := out || ' | 6 기한지남 안받음=' || (g.msg_id is null)::text;
  update public.guest_info set msg_id='fakeold01', msg_kind='왓츠앱' where id=g.id;
  perform private.guest_purge_branch('SEOCHO');
  select * into g from public.guest_info where id=g.id;
  out := out || ' 삭제가지움=' || (g.msg_id is null)::text;
  select string_agg(x::text, ' ') into aud from private.biz_audit x where x.id > n0;
  out := out || ' | 7 감사줄=' || (select count(*) from private.biz_audit where id > n0)::text || ' 값없음=' || (position('fakeline01' in coalesce(aud,'')) = 0 and position('fakeold01' in coalesce(aud,'')) = 0)::text
             || ' 칸이름=' || (position('msg_id' in coalesce(aud,'')) > 0)::text;
  raise exception 'RESULT %', out;
end $$;
