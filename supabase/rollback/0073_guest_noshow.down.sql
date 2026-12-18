-- 0073 되돌리기: 노쇼 옮겨 적기 트리거를 지우고, 프론트만 쓰는 칸을 0054 판(ns 없음)으로. 여러 번 돌려도 같다.
-- 이미 옮겨 적힌 guest_info.noshow_at은 지우지 않는다(기록 보존 — 보관 기한 계산에 쓰임). 필요하면 운영에서 따로 정한다.
drop trigger if exists ops_docs_guest_ns on public.ops_docs;
drop function if exists private.guest_ns_sync();

create or replace function private.ops_svc_fo_only()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb; k text; bad text[] := '{}';
  names constant jsonb := '{"kindSet":"청소 종류","reply":"재실 요청","sent":"재실 안내 발송","vip":"VIP 지정","late":"레이트","ext":"연장","prio":"우선 준비","pwGiven":"비번 제공","foAck":"프론트 확인","foCoAck":"프론트 확인","ci":"입실"}';
begin
  if auth.uid() is null then return new; end if;
  a := private.ops_actor();
  if a is null or (a ->> 'owner')::boolean or a ->> 'dept' = 'FO' then return new; end if;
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
