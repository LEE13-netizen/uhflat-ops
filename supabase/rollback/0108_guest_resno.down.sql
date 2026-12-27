-- 0108 되돌리기: 손님 찾기 = 0058, 기한 정리 = 0062 모양, 색인 지움(자료는 그대로)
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
           'name', h.name, 'resLast4', right(private.guest_reskey(h.res_no), 4), 'platform', h.platform,
           'state', h.st, 'hasPhone', h.phone1 is not null, 'sheetPos', h.sheet_pos) order by h.ci_date desc, h.room_id), '[]'::jsonb),
         count(*), coalesce(max(h.tot), 0)
    into rows, n, tot
    from pg h;
  perform private.guest_log(a, case when q is null then 'book' else 'search' end, p_room, p_from, n, null);
  return jsonb_build_object('rows', rows, 'more', off + n < tot, 'total', tot, 'offset', off, 'stale', private.guest_stale());
end $f$;
revoke execute on function public.guest_search(text, date, date, text, text, integer) from public, anon;
grant execute on function public.guest_search(text, date, date, text, text, integer) to authenticated;
create or replace function private.guest_purge_branch(b text)
returns void language plpgsql security definer set search_path = '' as $f$
begin
  update public.guest_info g set phone1 = null, phone1_src = null, phone2 = null, phone2_src = null, msg_id = null, msg_kind = null
   where g.branch_id = b and (g.phone1 is not null or g.phone2 is not null or g.msg_id is not null) and private.guest_phone_due(g) <= now();
  delete from public.guest_info g where g.branch_id = b and private.guest_row_due(g) <= now();
end $f$;
revoke execute on function private.guest_purge_branch(text) from public, anon, authenticated;
drop index if exists public.guest_info_reskey;
