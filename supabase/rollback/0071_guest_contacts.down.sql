-- 0071 되돌리기: guest_contacts 지움 · guest_heavy를 0050 판(search · book만 셈)으로. 여러 번 돌려도 같다.
-- 조회 기록 종류 'contacts'는 남긴다 — 이미 남은 조회 기록(누가 · 언제 · 건수)을 지우지 않기 위해(기록 보존 규칙). 1년 뒤 자동 삭제로 사라진다.
drop function if exists public.guest_contacts(date, date);

create or replace function public.guest_heavy()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); b text := private.fb_branch();
begin
  if a is null or not coalesce((a ->> 'owner')::boolean, false) then raise exception 'SYSTEM OWNER만 봅니다.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('uid', l.uid, 'who', pr.name, 'n', l.n) order by l.n desc)
                     from (select x.uid, count(*)::int n from public.guest_view_log x
                            where x.branch_id = b and x.act in ('search','book') and x.uid is not null
                              and x.at >= private.guest_kst((now() at time zone 'Asia/Seoul')::date, 0)
                            group by x.uid having count(*) > 100) l
                     left join public.profiles pr on pr.user_id = l.uid), '[]'::jsonb);
end $f$;
revoke execute on function public.guest_heavy() from public, anon;
grant execute on function public.guest_heavy() to authenticated;
