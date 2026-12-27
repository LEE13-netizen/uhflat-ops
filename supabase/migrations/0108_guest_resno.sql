-- 0108 손님 장부: 예약번호 전체 표시 · 예약번호 색인 · 기한 정리 가볍게 (2026-12-27 대표 결정 534 = 가 · 536 = 가)
--   534(원문 "534 가"): 손님 목록(guest_search)이 전체 예약번호(resNo)도 돌려준다. resLast4는 그대로(옛 화면이 깨지지 않게). 결정 182(뒤 4자리)를 바꿈
--       볼 사람(프론트 · 관리 · OWNER 개인 계정) · 공용 PIN 막기 · 조회 기록 · 1년 · 100줄 · 하루 100번 알림(135)은 그대로
--   536(원문 "536 가"): ① 예약번호 색인 — guest_upsert가 줄마다 같은 예약번호를 찾는데 색인이 없어 줄이 늘면 매일 도는 예약표 연동이 느려짐
--       ② guest_purge_branch(손님 정보를 읽을 때마다 도는 기한 정리): 지울 수 있는 줄만 먼저 골라 기한을 잼. 지우는 기준은 그대로(guest_phone_due · guest_row_due)
--   표 자료는 바꾸지 않는다. 0107(먼저 입실)의 앞뒤 어느 순서로 넣어도 된다(0107은 이 두 함수를 바꾸지 않음). 여러 번 돌려도 같다
--   되돌리기: supabase/rollback/0108_guest_resno.down.sql

-- 1) 예약번호 색인. 만드는 동안 이 표 쓰기가 잠깐 기다린다(줄 2만에서 0.1초 안쪽)
create index if not exists guest_info_reskey on public.guest_info (branch_id, private.guest_reskey(res_no));

-- 2) 기한 정리: 앞 조건은 기한이 될 수 있는 줄을 하루 넉넉하게 고르는 것, 지울지는 지금처럼 기한 함수가 정한다
create or replace function private.guest_purge_branch(b text)
returns void language plpgsql security definer set search_path = '' as $f$
declare t date := (now() at time zone 'Asia/Seoul')::date;
begin
  update public.guest_info g set phone1 = null, phone1_src = null, phone2 = null, phone2_src = null, msg_id = null, msg_kind = null
   where g.branch_id = b and (g.phone1 is not null or g.phone2 is not null or g.msg_id is not null)
     and (g.plan_out <= t - 89 or g.co_at <= now() - interval '89 days' or g.noshow_at <= now() - interval '89 days' or g.gone_at <= now() - interval '89 days')
     and private.guest_phone_due(g) <= now();
  delete from public.guest_info g where g.branch_id = b
     and (g.plan_out <= t - 364 or g.noshow_at <= now() - interval '364 days')
     and private.guest_row_due(g) <= now();
end $f$;
revoke execute on function private.guest_purge_branch(text) from public, anon, authenticated;

-- 3) 손님 찾기: 0058 그대로 + 전체 예약번호 한 칸
create or replace function public.guest_search(p_q text, p_from date, p_to date, p_room text default null, p_state text default null, p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; q text := nullif(btrim(coalesce(p_q, '')), ''); qd text; qn text; rows jsonb; n int; tot int; off int := coalesce(p_offset, 0);
begin
  a := private.guest_actor(); b := private.fb_branch();
  if p_from is null or p_to is null or p_to < p_from then raise exception '기간을 골라 주십시오.' using errcode = '22023'; end if;
  if p_to - p_from > 366 then raise exception '기간은 1년까지 볼 수 있습니다.' using errcode = '22023'; end if;
  if off < 0 or off > 100000 or off % 100 <> 0 then raise exception '쪽 값이 올바르지 않습니다.' using errcode = '22023'; end if;
  if p_state is not null and p_state not in ('gone','noshow','out','stay','future') then raise exception '상태 값이 올바르지 않습니다.' using errcode = '22023'; end if;
  if q is not null then
    qd := regexp_replace(q, '[^0-9]', '', 'g');
    qn := lower(regexp_replace(q, '[\s.,·]', '', 'g'));
    if not (length(qd) >= 4 or (qd = '' and char_length(qn) >= 2)) then
      raise exception '이름은 2글자, 번호는 4자리 이상 넣어 주십시오.' using errcode = '22023';
    end if;
  end if;
  perform private.guest_purge_branch(b);
  with hit as (
    select g.*, private.guest_state(g) st from public.guest_info g
     where g.branch_id = b and g.ci_date <= p_to and g.plan_out >= p_from
       and (p_room is null or g.room_id = p_room)
       and (p_state is null or private.guest_state(g) = p_state)
       and (q is null
            or (qd <> '' and length(qd) >= 4 and (regexp_replace(coalesce(g.res_no, ''), '[^0-9]', '', 'g') like '%' || qd || '%'
                                               or regexp_replace(coalesce(g.phone1, ''), '[^0-9]', '', 'g') like '%' || qd || '%'
                                               or regexp_replace(coalesce(g.phone2, ''), '[^0-9]', '', 'g') like '%' || qd || '%'
                                               or private.guest_reskey(g.res_no) like '%' || upper(regexp_replace(q, '[^A-Za-z0-9]', '', 'g')) || '%'))
            or (qd = '' and lower(regexp_replace(coalesce(g.name, ''), '[\s.,·]', '', 'g')) like '%' || qn || '%'))),
  pg as (
    select hit.*, count(*) over () tot from hit
     order by hit.ci_date desc, hit.room_id
     offset off limit 100)
  select coalesce(jsonb_agg(jsonb_build_object('room', h.room_id, 'ci', h.ci_date, 'out', h.plan_out, 'nights', h.plan_out - h.ci_date,
           'name', h.name, 'resLast4', right(private.guest_reskey(h.res_no), 4), 'resNo', h.res_no,   -- 0108: 전체 예약번호(결정 534)
           'platform', h.platform,
           'state', h.st, 'hasPhone', h.phone1 is not null, 'sheetPos', h.sheet_pos) order by h.ci_date desc, h.room_id), '[]'::jsonb),
         count(*), coalesce(max(h.tot), 0)
    into rows, n, tot
    from pg h;
  perform private.guest_log(a, case when q is null then 'book' else 'search' end, p_room, p_from, n, null);
  return jsonb_build_object('rows', rows, 'more', off + n < tot, 'total', tot, 'offset', off, 'stale', private.guest_stale());
end $f$;
revoke execute on function public.guest_search(text, date, date, text, text, integer) from public, anon;
grant execute on function public.guest_search(text, date, date, text, text, integer) to authenticated;
