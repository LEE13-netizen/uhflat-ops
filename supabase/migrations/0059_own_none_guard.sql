-- 0059 담당 없는 방(배정 대기)의 청소 단계 저장도 서버에서 막기 — 0053 저장 전 검사(ops_svc_own)를 넓힘
-- 근거(CLAUDE.md 2026-12-11):
--   · 대표 결정 181 = 가(원문 09:15 UTC "… 181 가 …"): 담당 없는 방도 룸메이드는 [이 방 내가 할게요]를 먼저 누른다(화면 #331).
--   · 대표 결정 190 = 가(원문 12:37 UTC "190가 0054 예약표 연동은 진행"): 서버에서도 막는다 — 개인 계정 룸메이드는 [이 방 내가 할게요]로
--     담당이 된 뒤에만 저장. "새 DB 규칙 필요, 시험 DB 진행 · PR 합치기 승인으로 기록, 운영 적용은 합친 뒤 백업 · 직전 알림"(질문 문구, Ops 전달).
--     번호 0059 = Ops 4기 정리(0058 = 손님 찾기 1년 · 100줄 다음).
--
-- 바꾸는 것: private.ops_svc_own() 한 함수(트리거 · 대상 계정 · 담당 칸 검사 · 남의 방 판정은 0053 그대로)
--   청소 단계 칸(start · cleaned · done · stillIn · hkAck · co)을 바꿀 때, 그 방 담당이 없으면(기록 asg 이름 · 계정 없음 → 그날 청소표 담당도 없음)
--   0053은 허용했지만 0059는 거절("○○호는 배정 안 된 방입니다. [이 방 내가 할게요]를 먼저 눌러 주세요").
--   대상은 0053과 같다: 키핑 개인 계정 · 일반 직원(부서장 · 책임자 · OWNER 아님) · 직급 하우스맨 아님.
--   공용 PIN(legacy) · 하우스맨 · 부서장 · 프론트 · 서버 함수(연동)는 그대로(검사 안 함) — 화면(#331 ownTake: 개인 계정만)과 같은 범위.
--   [이 방 내가 할게요](asg.to = 나)는 담당 칸 검사 ①을 그대로 통과하고, 그 뒤 단계 저장은 "계정으로 정한 내 방"이라 허용.
-- 함께 고침(0053부터 있던 문제, 운영 포함): 화면은 청소 단계를 ops_merge(insert … on conflict do update, 바뀐 칸만)로 저장한다.
--   이 검사가 insert 단계의 new(바뀐 칸만, 기존 asg 없음)로 판정해 [이 방 내가 할게요] 뒤 [청소 시작]이 "○○님 담당입니다"로 거절됐다.
--   → 이미 있는 기록이면 insert 단계는 넘기고, 합친 뒤의 UPDATE 검사(전체 기록)에서 판정한다.
-- 그대로인 것: 148 = 가(담당 이름이 어느 계정과도 안 맞는 방 = 막지 않음) · 0018 · 0020 · 0021 · 0054 검사 · 0039 감사 기록 · 표 구조.
-- 되돌리기: supabase/rollback/0059_own_none_guard.down.sql(0053 판으로). 여러 번 돌려도 같다.

create or replace function private.ops_svc_own()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb; me uuid := auth.uid(); p record;
  keys constant text[] := array['start', 'cleaned', 'done', 'stillIn', 'hkAck', 'co'];
  k text; step boolean := false; asg jsonb; who text; d text; rid text; nm text; other text;
begin
  if me is null then return new; end if;                                   -- 서버 함수(연동 · 초기화)
  -- 0059 고침: 화면 저장(ops_merge = insert … on conflict do update)은 바뀐 칸만 보낸다. 그 insert 단계의 new에는 기존 담당(asg)이 없어
  --   [이 방 내가 할게요] 뒤 [청소 시작]이 거절됐다(0053부터, 운영 포함). 이미 있는 기록이면 여기서 넘기고, 합친 뒤(UPDATE 검사 · 전체 기록)에서 판정한다
  if tg_op = 'INSERT' and exists (select 1 from public.ops_docs o where o.col = new.col and o.id = new.id) then return new; end if;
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
  else
    select o.data -> 'assign' ->> rid into who from public.ops_docs o where o.col = 'roomDays' and o.id = d;   -- 청소표 담당
  end if;
  -- 0059(결정 181 · 190 = 가): 담당 없는 방(배정 대기 — 기록 담당 · 청소표 담당 모두 비었거나 이름이 없음)은 [이 방 내가 할게요]로 내 담당이 된 뒤에만
  if not exists (select 1 from private.own_split(who)) then
    raise exception '%호는 배정 안 된 방입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2) using errcode = '42501';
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
