-- 0059 되돌리기: 저장 전 검사를 0053 판으로 돌린다(담당 없는 방은 다시 누구나 저장 — 결정 146 그대로).
-- 주의: 0053 판에는 ops_merge 저장 때 [이 방 내가 할게요] 뒤 [청소 시작]이 거절되는 문제가 있다(0059가 함께 고친 것). 되돌리면 그 문제도 돌아온다.
-- 데이터는 바꾸지 않는다. 여러 번 돌려도 같다.
create or replace function private.ops_svc_own()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb; me uuid := auth.uid(); p record;
  keys constant text[] := array['start', 'cleaned', 'done', 'stillIn', 'hkAck', 'co'];
  k text; step boolean := false; asg jsonb; who text; d text; rid text; nm text; other text;
begin
  if me is null then return new; end if;                                   -- 서버 함수(연동 · 초기화)
  a := private.ops_actor();
  if a is null or a ->> 'kind' <> 'personal' or a ->> 'dept' <> 'HK'
     or coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false) then
    return new;                                                            -- 대상 아님(지금대로)
  end if;
  select pr.name, pr.clean_name, pr.title, pr.branch_id into p from public.profiles pr where pr.user_id = me and pr.active;
  if not found or btrim(coalesce(p.title, '')) = '하우스맨' then return new; end if;   -- 하우스맨 = 두 동 전체(지금대로)

  -- ① 담당 칸: 나에게로만
  if (case when tg_op = 'UPDATE' then (new.data -> 'asg') is distinct from (old.data -> 'asg')
           else coalesce(new.data -> 'asg', 'null'::jsonb) <> 'null'::jsonb end) then
    if not (jsonb_typeof(new.data -> 'asg') = 'object' and new.data -> 'asg' ->> 'to' = me::text) then
      raise exception '담당은 부서장이 바꿉니다. 룸메이드는 [이 방 내가 할게요]로 내 방으로 가져오기만 할 수 있습니다' using errcode = '42501';
    end if;
  end if;

  -- ② 청소 단계 칸이 바뀌는가
  foreach k in array keys loop
    if (case when tg_op = 'UPDATE' then (new.data -> k) is distinct from (old.data -> k)
             else coalesce(new.data -> k, 'null'::jsonb) <> 'null'::jsonb end) then step := true; exit; end if;
  end loop;
  if not step then return new; end if;

  d := split_part(new.id, '__', 1); rid := split_part(new.id, '__', 2);
  asg := new.data -> 'asg';
  if jsonb_typeof(asg) = 'object' then
    if coalesce(asg ->> 'to', '') <> '' then
      if asg ->> 'to' = me::text then return new; end if;                  -- 계정으로 정한 내 방
      raise exception '%호는 다른 직원 담당입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2) using errcode = '42501';
    end if;
    who := coalesce(asg ->> 'name', '');
    if who = '' then return new; end if;                                   -- 담당 없음(배정 대기)
  else
    select o.data -> 'assign' ->> rid into who from public.ops_docs o where o.col = 'roomDays' and o.id = d;   -- 청소표 담당
    if coalesce(who, '') = '' then return new; end if;
  end if;

  -- 내 방(화면과 같은 넓은 비교) → 허용
  if exists (select 1 from private.own_split(who) n where private.own_same(n, p.name) or private.own_same(n, p.clean_name)) then return new; end if;
  -- 남의 방(정확히 같은 이름 · 청소표 이름의 다른 활성 키핑 계정) → 거절. 아무와도 안 맞으면 허용(148 = 가)
  select o.name into other
    from private.own_split(who) n
    join public.profiles o on o.active and o.user_id <> me and o.branch_id = p.branch_id
                          and (private.own_norm(o.name) = private.own_norm(n) or (o.clean_name is not null and private.own_norm(o.clean_name) = private.own_norm(n)))
    join public.departments dp on dp.id = o.dept_id and dp.code = 'HK'
   limit 1;
  if other is not null then
    raise exception '%호는 %님 담당입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2), other using errcode = '42501';
  end if;
  return new;
end $f$;
revoke execute on function private.ops_svc_own() from public, anon;
