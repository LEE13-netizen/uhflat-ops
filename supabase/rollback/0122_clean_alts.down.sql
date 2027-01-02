-- 0122 되돌리기: 저장 검사를 0101 정의로, 새 함수 · 표를 지운다(기억한 표기만 사라짐 — 청소표 · 기록은 그대로, 감사 기록은 남음)
-- 서버 함수 · 화면은 이 표 · 함수가 없어도 예전처럼 돈다
create or replace function private.ops_svc_own()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb; me uuid := auth.uid(); p record;
  keys constant text[] := array['start', 'cleaned', 'done', 'stillIn', 'hkAck', 'co'];
  k text; step boolean := false; asgch boolean; asg jsonb; who text; d text; rid text; rb text; other text; dk text; ds text;
begin
  if me is null then return new; end if;                                   -- 서버 함수(연동 · 초기화)
  -- 0059: 화면 저장(ops_merge)의 insert 단계는 바뀐 칸만 있어 넘기고, 합친 뒤 UPDATE 검사(전체 기록)에서 판정한다
  if tg_op = 'INSERT' and exists (select 1 from public.ops_docs o where o.col = new.col and o.id = new.id) then return new; end if;
  a := private.ops_actor();
  if a ->> 'dept' = 'FM' and not coalesce((a ->> 'owner')::boolean, false) then   -- 0100: 시설은 이 칸들을 바꾸지 않는다(화면은 보기만)
    foreach k in array keys || 'asg'::text loop
      if (case when tg_op = 'UPDATE' then (new.data -> k) is distinct from (old.data -> k) else coalesce(new.data -> k, 'null'::jsonb) <> 'null'::jsonb end) then
        raise exception '퇴실 · 청소 단계 · 담당은 프론트와 키핑이 정합니다' using errcode = '42501';
      end if;
    end loop;
    return new;
  end if;
  if a is null or a ->> 'kind' <> 'personal' or a ->> 'dept' <> 'HK'
     or coalesce((a ->> 'owner')::boolean, false) then
    return new;                                                            -- 대상 아님(지금대로)
  end if;
  select pr.name, pr.clean_name, pr.title, pr.branch_id, pr.home_b into p from public.profiles pr where pr.user_id = me and pr.active;
  if not found then return new; end if;

  asgch := case when tg_op = 'UPDATE' then (new.data -> 'asg') is distinct from (old.data -> 'asg')
                else coalesce(new.data -> 'asg', 'null'::jsonb) <> 'null'::jsonb end;
  foreach k in array keys loop
    if (case when tg_op = 'UPDATE' then (new.data -> k) is distinct from (old.data -> k)
             else coalesce(new.data -> k, 'null'::jsonb) <> 'null'::jsonb end) then step := true; exit; end if;
  end loop;
  if not asgch and not step then return new; end if;

  d := split_part(new.id, '__', 1); rid := split_part(new.id, '__', 2); rb := split_part(rid, '-', 1);
  -- a) 동 검사(0061, 결정 200): 부서장 · 하우스맨 포함. 담당 동이 비면 넘김(201 = 가)
  if coalesce(p.home_b, '') <> '' and rb <> '' and rb <> p.home_b then
    raise exception '%호는 다른 동 방입니다. 담당 동 방만 누를 수 있습니다', split_part(rid, '-', 2) using errcode = '42501';
  end if;

  -- b) 담당 검사: 일반 직원만(부서장 · 책임자 · 하우스맨은 동 안에서 지금대로 — 0053 · 0059와 같음)
  if coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false)
     or btrim(coalesce(p.title, '')) = '하우스맨' then return new; end if;

  -- 0101(474 = 가 · 결정 217 · 223): 퇴실 방 [입실 가능]은 부서장 · 하우스맨 · 책임자가 누른다. 새로 넣을 때만 본다(지우기 · 고치기는 그대로).
  --   퇴실 방 = 그날 객실 상태가 퇴실이고 청소표가 재실 · 전체재실이 아닌 방(예약표 상태가 없으면 청소표 객실청소). 둘이 다르거나 연장 · 확인 필요 · 자료 없음이면 막지 않는다(재실 [청소 완료]와 같은 칸이라)
  if coalesce(new.data -> 'done', 'null'::jsonb) <> 'null'::jsonb and (tg_op = 'INSERT' or coalesce(old.data -> 'done', 'null'::jsonb) = 'null'::jsonb)
     and coalesce(new.data -> 'ext', 'null'::jsonb) in ('null'::jsonb, 'false'::jsonb) then
    select o.data -> 'rooms' -> rid ->> 'stay', o.data -> 'cleanSheet' ->> rid into ds, dk
      from public.ops_docs o where o.col = 'roomDays' and o.id = d and coalesce(o.data #> array['rooms', rid, 'ask'], '0'::jsonb) in ('0'::jsonb, 'false'::jsonb, 'null'::jsonb);
    if (ds in ('퇴실', '퇴실·입실') and coalesce(dk, '') not in ('재실청소', '전체재실')) or (ds is null and dk = '객실청소') then
      raise exception '%호 입실 가능은 부서장 · 하우스맨이 방을 확인하고 누릅니다', split_part(rid, '-', 2) using errcode = '42501';
    end if;
  end if;

  -- ① 담당 칸: 나에게로만
  if asgch then
    if not (jsonb_typeof(new.data -> 'asg') = 'object' and new.data -> 'asg' ->> 'to' = me::text) then
      raise exception '담당은 부서장이 바꿉니다. 룸메이드는 [이 방 내가 할게요]로 내 방으로 가져오기만 할 수 있습니다' using errcode = '42501';
    end if;
  end if;
  if not step then return new; end if;

  -- ② 청소 단계 칸
  asg := new.data -> 'asg';
  if jsonb_typeof(asg) = 'object' then
    if coalesce(asg ->> 'to', '') <> '' then
      if asg ->> 'to' = me::text then return new; end if;                  -- 계정으로 정한 내 방
      raise exception '%호는 다른 직원 담당입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2) using errcode = '42501';
    end if;
    who := coalesce(asg ->> 'name', '');
  else
    select o.data -> 'assign' ->> rid into who from public.ops_docs o where o.col = 'roomDays' and o.id = d;   -- 청소표 담당
  end if;
  if not exists (select 1 from private.own_split(who)) then                -- 0059: 배정 안 된 방
    raise exception '%호는 배정 안 된 방입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2) using errcode = '42501';
  end if;
  -- 내 방(화면과 같은 넓은 비교) → 허용
  if exists (select 1 from private.own_split(who) n where private.own_same(n, p.name) or private.own_same(n, p.clean_name)) then return new; end if;
  -- 남의 방(다른 활성 키핑 계정과 정확히 같은 이름) → 그 이름으로 거절
  select o.name into other
    from private.own_split(who) n
    join public.profiles o on o.active and o.user_id <> me and o.branch_id = p.branch_id
                          and (private.own_norm(o.name) = private.own_norm(n) or (o.clean_name is not null and private.own_norm(o.clean_name) = private.own_norm(n)))
    join public.departments dp on dp.id = o.dept_id and dp.code = 'HK'
   limit 1;
  if other is not null then
    raise exception '%호는 %님 담당입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2), other using errcode = '42501';
  end if;
  -- 0061(200 ④, 148 바꿈): 아무 계정과도 안 맞는 이름 = 담당 확인 안 됨 → 거절
  raise exception '%호는 담당 확인이 안 된 방입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2) using errcode = '42501';
end $f$;
drop function if exists public.clean_alt_set(text, text, text, text);
drop function if exists public.clean_alt_fill(jsonb);
drop function if exists public.clean_alt_input(date);
drop function if exists private.clean_canon(text, text, text);
drop function if exists private.clean_exact(text, text);
drop table if exists public.clean_alts;
