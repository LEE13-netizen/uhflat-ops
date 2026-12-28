-- 0115 예약표 반영을 가볍게 — 대표 결정 592 = 가(2026-12-29, 원문 "둘다 권장안으로"): 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림
-- 왜: 예약표 연동은 하루 약 70번, 한 번에 손님 줄 수백 개를 보내는데 대부분은 이미 저장된 것과 똑같다. 그래도 줄마다 함수 10여 개를 불러 1초 넘게 걸렸다(지난 12/27 전에는 색인도 없었음 — 0108).
--     판 저장(gsheet_apply_resv)은 시간의 대부분이 감사 기록의 "저장 직전 판에서 손님 정보 칸 빼기"였다(뺄 칸이 없는 문서도 칸마다 확인).
-- 바꾸는 것(함수 둘 — 표 · 권한 · 자료 · 돌려주는 값 · 감사 기록 · 조회 기록은 그대로)
--   1) private.guest_sync_same(지점, 줄 묶음): 저장된 것과 똑같아 아무것도 바꾸지 않을 줄의 순서 번호. 하나라도 애매하면 넣지 않는다
--      guest_put_sync: 그 줄은 "받음(ok)"으로 세기만 하고, 나머지 줄은 지금 함수(guest_first_sync · guest_upsert) 그대로
--   2) private.audit_strip: 뺄 칸 이름이 문서에 하나도 없으면 그대로 돌려준다(결과는 예전과 같음)
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0115_resv_fast.down.sql. 시험: tools/qa/sql/0115-resv-fast-local.sh(무작위 자료로 옛 함수와 표 · 기록 전체 비교)

-- 똑같은 줄 고르기: guest_upsert(예약표 길)가 그 줄에서 칸을 하나도 바꾸지 않고, 특이사항 옮기기 · 사라진 줄 지우기 · 당일 입실(0107) 처리도 하지 않는 경우만.
--   날짜 · 번호는 형 변환 없이 글자로 견준다(이상한 값이면 같지 않음 → 예전 길에서 지금처럼 걸러짐)
create or replace function private.guest_sync_same(p_branch text, p_rows jsonb)
returns int[] language sql stable security definer set search_path = '' as $f$
  with t as (select (now() at time zone 'Asia/Seoul')::date d),
  e as (
    select x.n::int n, x.e, x.e ->> 'room' room, x.e ->> 'ci' ci, x.e ->> 'out' o, nullif(btrim(x.e ->> 'name'), '') nm, nullif(btrim(x.e ->> 'resNo'), '') rn,
           nullif(btrim(x.e ->> 'platform'), '') pf, nullif(btrim(x.e ->> 'sheetPos'), '') sp, x.e -> 'phones' ph,
           nullif(btrim(x.e -> 'msg' ->> 'id'), '') mid, nullif(btrim(x.e -> 'msg' ->> 'kind'), '') mk,
           count(*) over (partition by btrim(x.e ->> 'room'), x.e ->> 'ci') dup
      from jsonb_array_elements(p_rows) with ordinality x(e, n) where jsonb_typeof(x.e) = 'object'),
  g as (select g.*, to_char(g.ci_date, 'YYYY-MM-DD') ci, to_char(g.plan_out, 'YYYY-MM-DD') o, regexp_replace(g.phone1, '[^0-9]', '', 'g') d1, regexp_replace(g.phone2, '[^0-9]', '', 'g') d2
          from public.guest_info g, t where g.branch_id = p_branch and g.plan_out >= t.d - 7 and g.gone_at is null)
  select coalesce(array_agg(e.n), '{}') from e join g on g.room_id = e.room and g.ci = e.ci
   where e.dup = 1 and e.room = btrim(e.room) and g.o = e.o and g.noshow_at is null and (g.co_at is null or g.co_at > now() - interval '30 days') and g.moved_from is null and g.first_doc is null
     and (e.nm is null or 'name' = any (g.locked) or g.name = e.nm)
     and (e.rn is null or 'res_no' = any (g.locked) or g.res_no = e.rn)
     and (e.pf is null or g.platform = e.pf) and (e.sp is null or g.sheet_pos = e.sp)
     and (not e.e ? 'msg' or (e.mid is null and g.msg_id is null and g.msg_kind is null) or (g.msg_id = e.mid and g.msg_kind = e.mk))
     -- 연락처: 예약표 번호가 앞, 저장된 번호가 뒤, 같은 번호는 한 번 — 그 결과가 지금 저장된 두 칸과 같은 경우
     and (g.phone2 is null or (g.d1 <> g.d2 and case g.phone1_src when 'resv' then 0 when 'manual' then 1 else 2 end <= case g.phone2_src when 'resv' then 0 when 'manual' then 1 else 2 end))
     and case when e.ph is null then true when jsonb_typeof(e.ph) <> 'array' then false
              when jsonb_array_length(e.ph) = 0 then true
              when jsonb_array_length(e.ph) = 1 then g.phone1_src = 'resv' and g.phone1 = regexp_replace(e.ph ->> 0, '[^0-9+]', '', 'g')
              when jsonb_array_length(e.ph) = 2 then g.phone1_src = 'resv' and g.phone2_src = 'resv' and g.phone1 = regexp_replace(e.ph ->> 0, '[^0-9+]', '', 'g') and g.phone2 = regexp_replace(e.ph ->> 1, '[^0-9+]', '', 'g')
              else false end
     -- 같은 예약번호의 사라진 줄이 있으면(글 옮기기 · 지우기) 예전 길로
     and (g.res_no is null or not exists (select 1 from public.guest_info x, t where x.branch_id = p_branch and private.guest_reskey(x.res_no) = private.guest_reskey(g.res_no) and x.gone_at is not null
                                            and (x.note is not null or (x.src <> 'manual' and x.ci_date > t.d))))
     -- 당일 입실(0107)로 넣은 손님이 있는 입실일은 모두 예전 길로
     and not exists (select 1 from public.guest_info x where x.branch_id = p_branch and x.first_doc is not null and x.ci_date = g.ci_date)
$f$;
revoke execute on function private.guest_sync_same(text, jsonb) from public, anon, authenticated, service_role;

create or replace function public.guest_put_sync(p_rows jsonb, p_branch text, p_seen jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare e jsonb; ok int := 0; skip int := 0; changed int := 0; held int := 0; r jsonb; a jsonb := jsonb_build_object('uid', null, 'dept', 'SYS');
  same int[] := '{}';
  w jsonb := '{"gone":0,"moved":0,"goneHold":null,"goneCur":0,"goneCurHold":null,"forced":false,"notes":0}';
begin
  if auth.uid() is not null then raise exception '서버 연동 전용입니다' using errcode = '42501'; end if;
  if not exists (select 1 from public.branches b where b.id = p_branch) then raise exception '지점을 알 수 없습니다' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception '한 번에 2000건까지 넣을 수 있습니다.' using errcode = '22023';
  end if;
  perform set_config('ops.sync_branch', p_branch, true);
  perform set_config('ops.system_actor', 'gsheet', true);
  perform private.guest_first_lock(p_branch);   -- 0107
  -- 0115: 저장된 것과 똑같은 줄은 세기만 한다(지점을 다르게 읽을 수 있는 계정이면 모두 예전 길)
  if private.fb_branch() is null or private.fb_branch() = p_branch then same := private.guest_sync_same(p_branch, p_rows); ok := cardinality(same); end if;
  for e in select x.v from jsonb_array_elements(p_rows) with ordinality x(v, n) where x.n <> all (same) order by x.n loop
    begin
      e := private.guest_first_sync(p_branch, e);   -- 0107
      if e is null then held := held + 1; continue; end if;
      r := private.guest_upsert(a, e - 'src' - 'from' || jsonb_build_object('src', 'sheet', 'from', 'resv',
             'phones', (select coalesce(jsonb_agg(jsonb_build_object('n', v, 's', 'resv')), '[]'::jsonb)
                          from jsonb_array_elements_text(coalesce(e -> 'phones', '[]'::jsonb)) v)), null);
      ok := ok + 1;
      if jsonb_array_length(r -> 'fields') > 0 then changed := changed + 1; end if;
    exception when sqlstate '22023' or sqlstate '23514' or sqlstate '22007' or sqlstate '22008' then skip := skip + 1;
    end;
  end loop;

  if p_seen is not null then
    -- 0107: 예약표에서 다시 지워지면 표시도 풀림(제3의 방 · 이 방에 적힌 것)
    update public.ops_docs x set data = x.data #- '{pre,other}'
     where x.col = 'manualStays' and x.branch_id = p_branch and x.data -> 'pre' ? 'other'
       and not (p_seen -> 'keys' @> jsonb_build_array(jsonb_build_array(x.data -> 'pre' -> 'other', x.data -> 'start')));
    update public.ops_docs x set data = x.data #- '{pre,seen}' #- '{pre,conf}'
     where x.col = 'manualStays' and x.branch_id = p_branch and x.data -> 'pre' ?| array['seen', 'conf']
       and not (p_seen -> 'keys' @> jsonb_build_array(jsonb_build_array(x.data -> 'roomId', x.data -> 'start')));
    w := private.guest_sweep(p_branch, p_seen);
  end if;

  if changed > 0 or (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int > 0 then
    insert into public.guest_view_log (branch_id, uid, dept, act, n, fields)
    values (p_branch, null, 'SYS', 'import', changed + (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int, array['resv']);
  end if;
  return jsonb_build_object('ok', ok, 'changed', changed, 'skipped', skip, 'held', held) || w;
end $f$;
revoke execute on function public.guest_put_sync(jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.guest_put_sync(jsonb, text, jsonb) to service_role;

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
