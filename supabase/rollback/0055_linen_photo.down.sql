-- 0055 되돌리기: work-photos 규칙을 0049 판으로(d/ 경로 없앰). 이미 올라간 d/ 사진 파일은 지우지 않는다(읽기만 막힘 — 1년 지우기는 로그인 때 0049 규칙으로 계속).
create or replace function private.work_photo_mine(p_name text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select p_name ~ '^[A-Za-z0-9_-]{1,40}/(t/[a-z0-9]{6,40}-[1-3]|l/[a-z0-9]{6,40})\.jpg$'
     and split_part(p_name, '/', 1) = (select private.fb_branch())
$f$;
create or replace function private.work_photo_put_ok(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor();
  k text := split_part(p_name, '/', 2);
  ref text := regexp_replace(split_part(p_name, '/', 3), '(-[1-3])?\.jpg$', '');
  d jsonb; top boolean;
begin
  if a is null then return false; end if;
  top := coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false)
         or a ->> 'dept' in ('FO', 'MG');
  if k = 't' then
    select x.data into d from public.ops_docs x where x.col = 'tasks' and x.id = ref and x.branch_id = (select private.fb_branch());
    if d is null or d ->> 'status' not in ('완료 대기', '완료') then return false; end if;
    return top or a ->> 'dept' in (d ->> 'toDept', d ->> 'fromDept');
  elsif k = 'l' then
    select x.data into d from public.ops_docs x where x.col = 'lostFound' and x.id = ref and x.branch_id = (select private.fb_branch());
    if d is null then return false; end if;
    return top or (d ->> 'uid' is not null and d ->> 'uid' = a ->> 'uid');
  end if;
  return false;
end $f$;
drop policy if exists "work photos read" on storage.objects;
create policy "work photos read" on storage.objects for select to authenticated
  using (bucket_id = 'work-photos' and private.work_photo_mine(name)
         and created_at > now() - interval '365 days'
         and (select private.ops_actor()) is not null
         and storage.allow_any_operation(array['storage.object.get_authenticated', 'storage.object.info_authenticated',
               'object.get_authenticated_info', 'object.head_authenticated_info',
               'storage.object.list', 'storage.object.list_v2', 'storage.object.delete', 'storage.object.delete_many']));
drop function if exists private.work_photo_read_ok(text);
