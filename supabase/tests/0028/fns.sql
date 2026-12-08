create or replace function private.fb_branch()
returns text language sql stable security definer set search_path = '' as $f$
  select coalesce(
    (select p.branch_id from public.profiles p where p.user_id = (select auth.uid()) and p.active),
    case when (select auth.jwt() -> 'app_metadata' ->> 'dept') in ('FO','HK','FM','MG')
          and (select private.legacy_on()) then 'SEOCHO' end)
$f$;
create or replace function private.fb_owner()
returns boolean language sql stable security definer set search_path = '' as $f$
  select coalesce((select p.role::text = 'super_admin' from public.profiles p where p.user_id = (select auth.uid()) and p.active), false)
      or (coalesce((select auth.jwt() -> 'app_metadata' ->> 'owner') = 'true', false) and (select private.legacy_on()))
$f$;
create or replace function private.ops_actor()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare
  u uuid := auth.uid();
  p record;
  m jsonb;
  own boolean;
  d text;
begin
  if u is null then return null; end if;
  select pr.name, pr.role::text as role, pr.lead, pr.dept_id, dp.code into p
    from public.profiles pr left join public.departments dp on dp.id = pr.dept_id
   where pr.user_id = u and pr.active;
  if found then
    own := p.role = 'super_admin';
    d := case when p.code in ('FO','HK','FM') then p.code when p.code = 'MG' and own then 'MG' else 'FO' end;
    return jsonb_build_object('uid', u::text, 'kind', 'personal', 'name', p.name, 'dept', d,
                              'owner', own, 'head', (not own and p.role = 'dept_admin'),
                              'lead', (p.role = 'staff' and coalesce(p.lead, false)),        -- 0025 책임 매니저
                              'dept_id', p.dept_id::text);                                    -- 0025 실제 소속 부서(자기 부서 검사용)
  end if;
  m := auth.jwt() -> 'app_metadata';
  if (m ->> 'dept') in ('FO','HK','FM','MG') and private.legacy_on() then
    own := coalesce(m ->> 'owner', '') = 'true';
    d := case when m ->> 'dept' = 'MG' then case when own then 'MG' else 'FO' end else m ->> 'dept' end;
    return jsonb_build_object('uid', u::text, 'kind', 'legacy', 'name', null, 'dept', d, 'owner', own, 'head', false, 'lead', false, 'dept_id', null);
  end if;
  return null;
end $f$;
grant execute on all functions in schema private to authenticated;
