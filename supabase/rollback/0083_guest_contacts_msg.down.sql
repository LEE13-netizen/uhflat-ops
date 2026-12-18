-- 0083 되돌리기: guest_contacts를 0071 판(전화번호 줄만 · 메신저 칸 없음)으로. 여러 번 돌려도 같다.
-- 이미 남은 조회 기록(칸 이름 phone · msg)은 지우지 않는다(기록 보존 규칙). 1년 뒤 자동 삭제로 사라진다.
create or replace function public.guest_contacts(p_from date, p_to date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; rows jsonb; n int;
begin
  a := private.guest_actor(); b := private.fb_branch();
  if p_from is null or p_to is null or p_to < p_from then raise exception '기간을 골라 주십시오.' using errcode = '22023'; end if;
  if p_to - p_from > 366 then raise exception '기간은 1년까지입니다.' using errcode = '22023'; end if;
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('room', g.room_id, 'ci', g.ci_date, 'resKey', private.guest_reskey(g.res_no),
           'phone1', g.phone1, 'phone2', g.phone2) order by g.ci_date, g.room_id), '[]'::jsonb), count(*)
    into rows, n
    from (select * from public.guest_info x
           where x.branch_id = b and x.ci_date between p_from and p_to
             and x.phone1 is not null and x.gone_at is null and x.noshow_at is null
           order by x.ci_date, x.room_id limit 5000) g;
  perform private.guest_log(a, 'contacts', null, p_from, n, array['phone']);
  return jsonb_build_object('rows', rows, 'n', n, 'stale', private.guest_stale());
end $f$;
revoke execute on function public.guest_contacts(date, date) from public, anon;
grant execute on function public.guest_contacts(date, date) to authenticated;
