-- 0090 되돌리기: private.chat_rooms를 0074 판(숫자만 맞춤 · 글에 쓴 동 안 봄)으로
create or replace function private.chat_rooms(p_branch text, p_body text)
returns text[] language sql stable security definer set search_path = '' as $f$
  with nums as (
    select distinct m[1] as n
      from regexp_matches(coalesce(p_body, ''),
             '(?:^|[^0-9,.:])([0-9]{3,4})(?![0-9,.:])(?!\s*(?:시|분|개|병|원|명|박|장|층|일|월|년|%|번째|회|만|천))', 'g') m
  ), keys as (
    select k from public.ops_docs o, jsonb_object_keys(case when jsonb_typeof(o.data -> 'rooms') = 'object' then o.data -> 'rooms' else '{}'::jsonb end) k
     where o.col = 'property' and o.id = 'main' and o.branch_id = p_branch
  )
  select coalesce(array_agg(distinct keys.k order by keys.k), '{}') from keys join nums on keys.k ~ ('^[a-z0-9_]+-' || nums.n || '$')
$f$;
revoke execute on function private.chat_rooms(text, text) from public, anon, authenticated;
