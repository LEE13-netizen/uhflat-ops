-- 0021 청소·재실 기록(roomSvc)에서 프론트가 정하는 칸은 프론트(관리자 포함)만 바꾼다. 2026-12-03 운영 요청
--   청소 종류(kindSet)·재실 요청(reply)·재실 안내 발송(sent)·VIP 지정(vip)·레이트(late)·연장(ext)·우선 준비(prio)·비번 제공(pwGiven)·프론트 확인(foAck·foCoAck)
--   키핑·시설이 현장에서 손님 요청을 들으면 프론트에 업무로 전달하고 프론트가 반영한다(화면: 객실 상세 "손님 요청 → 프론트에 전달")
--   키핑이 하는 것(퇴실 확인·청소 단계·완료·VIP 인스펙·담당·손님 아직 있음)은 그대로
-- "프론트" = 0018 private.ops_actor()의 dept = 'FO'(프론트 직원, SYSTEM OWNER가 아닌 관리자도 FO로 봄). SYSTEM OWNER·서버 함수는 검사하지 않음
-- 표 구조·데이터·기존 규칙(0018·0020 청소 기록 이력 보호)은 바꾸지 않는다. 되돌리기: supabase/rollback/0021_roomsvc_fo_only.down.sql
-- 번호: 같은 날 0019_sales_close와 번호가 겹쳐 저장소 파일 번호만 0020→0021로 바꿈. 시험 DB 적용 이력 이름은 0020_roomsvc_fo_only

create or replace function private.ops_svc_fo_only()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb; k text; bad text[] := '{}';
  names constant jsonb := '{"kindSet":"청소 종류","reply":"재실 요청","sent":"재실 안내 발송","vip":"VIP 지정","late":"레이트","ext":"연장","prio":"우선 준비","pwGiven":"비번 제공","foAck":"프론트 확인","foCoAck":"프론트 확인"}';
begin
  if auth.uid() is null then return new; end if;                 -- 서버 함수(초기화·되살리기)
  a := private.ops_actor();
  if a is null or (a ->> 'owner')::boolean or a ->> 'dept' = 'FO' then return new; end if;   -- 허용 계정이 아니면 RLS가 막음
  for k in select jsonb_object_keys(names) loop
    if (case when tg_op = 'UPDATE' then (new.data -> k) is distinct from (old.data -> k)
             else coalesce(new.data -> k, 'null'::jsonb) <> 'null'::jsonb end)
       and not (names ->> k = any(bad)) then
      bad := bad || (names ->> k);
    end if;
  end loop;
  if cardinality(bad) > 0 then
    raise exception '프론트가 정하는 항목입니다(%). 손님 요청은 프론트에 전달해 주십시오', array_to_string(bad, '·') using errcode = '42501';
  end if;
  return new;
end $f$;

drop trigger if exists ops_docs_svc_fo on public.ops_docs;
create trigger ops_docs_svc_fo before insert or update on public.ops_docs
  for each row when (new.col = 'roomSvc') execute function private.ops_svc_fo_only();
