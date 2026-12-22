-- 0096 린넨 줄어듦 구분: 폐기 8품목 + 오염 · 분실 · 타지점 불출, 재고 합계 읽기
-- 근거: CLAUDE.md 2026-12-22 결정 463 = 가(457을 합침) · 456 = 가. 승인 범위: 시험 DB 진행 · PR 합치기. 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림(Ops 신호 뒤).
-- Ops 확인(대표 결정 아님): 타지점 불출 = 재고 관리자만 · 분실 · 타지점 불출도 부서장 확인 · 오염은 확인 없음 · 오염률 분모 = 이 기간 회수(화면)
--
-- 바꾸는 것
--   1) public.linen_log 칸 2개: flow(discard 폐기 | soil 오염 — 세탁해 다시 씀 | lost 분실 | out 타지점 불출) · dest(받는 곳, out만)
--      옛 줄 · 옛 화면이 보내는 줄은 flow = discard. 확인 · 돌려보냄 · 취소 줄의 flow는 서버가 가리키는 줄에서 채움
--   2) 품목 = 0092 stock_items의 린넨(줄을 더하면 코드 없이 늘어남) + 옛 커버 3개(폐기만). 수량 1~50, 타지점 불출만 1~500
--   3) public.linen_loss_list(기간): 날짜 · 동 · 품목 · 구분별 합계 + 기간 시작 · 지금 장부재고. 같은 지점 로그인 직원(395 = 가)
--      누가 · 메모 · 받는 곳 · 객실은 돌려주지 않는다. 폐기 장부를 못 보는 계정도 총재고가 맞게 나오게 하려는 것
-- 총재고 = 마지막 실사 + 그 뒤 입고 − 그 뒤 확인된 (폐기 + 분실 + 타지점 불출). 결정 394("실사 + 입고 − 폐기")를 이만큼 넓힌다. 오염은 빼지 않는다.
-- 바꾸지 않는 것: 추가만 되는 기록 · 확인자(54 · 57) · 취소 규칙 · 읽기 정책 · 감사 기록(0039) · 폐기 사진(0055)
-- 여러 번 돌려도 같다. 0042 · 0055 · 0092 뒤. 되돌리기: supabase/rollback/0096_linen_flow.down.sql · 시험: tools/qa/sql/0096-linen-flow-test.sql

-- 1) 칸 · 모양 ---------------------------------------------------------------------------
alter table public.linen_log add column if not exists flow text not null default 'discard';
alter table public.linen_log add column if not exists dest text;
alter table public.linen_log drop constraint if exists linen_log_flow_check;
alter table public.linen_log add constraint linen_log_flow_check check (flow in ('discard', 'soil', 'lost', 'out'));
alter table public.linen_log drop constraint if exists linen_log_dest_check;
alter table public.linen_log add constraint linen_log_dest_check check (char_length(dest) between 2 and 40);
alter table public.linen_log drop constraint if exists linen_log_item_check;
alter table public.linen_log add constraint linen_log_item_check check (item ~ '^[a-z0-9_]{1,20}$');
alter table public.linen_log drop constraint if exists linen_log_qty_check;
alter table public.linen_log add constraint linen_log_qty_check check (qty between 1 and case when flow = 'out' then 500 else 50 end);
alter table public.linen_log drop constraint if exists linen_log_shape;
alter table public.linen_log add constraint linen_log_shape check (
    (kind = 'discard' and ref is null and item is not null and qty is not null
      and (case flow when 'discard' then why is not null when 'soil' then true else why is null end)
      and ((flow = 'out') = (dest is not null)))
    or (kind <> 'discard' and ref is not null and item is null and qty is null and why is null and room is null and dest is null));
comment on column public.linen_log.flow is '구분(0096): discard 폐기 · soil 오염(다시 씀, 총재고 그대로) · lost 분실 · out 타지점 불출';
comment on column public.linen_log.dest is '타지점 불출의 받는 곳(0096). 짧은 글, 긴 숫자 금지';

-- 2) 저장 직전 검사(0042를 넓힘) ------------------------------------------------------------
create or replace function private.linen_log_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb;
  r public.linen_log;
  live text;
  me jsonb;
begin
  if auth.uid() is null then return new; end if;                  -- 서버 함수(service_role)
  a := private.ops_actor();
  new.branch_id := private.fb_branch();
  if a is null or new.branch_id is null then raise exception '지점을 알 수 없는 계정입니다' using errcode = '42501'; end if;
  new.by_uid := auth.uid(); new.by_name := coalesce(a ->> 'name', ''); new.by_dept := a ->> 'dept'; new.at := now();
  perform private.linen_no_long_digits(new.note, '사유');
  if new.kind = 'discard' then
    -- 품목: 지금 쓰는 린넨 품목(0092 stock_items) — 목록을 여기 박지 않는다. 옛 화면이 보내는 커버 3개는 폐기로만 받는다
    if not exists (select 1 from public.stock_items s where s.branch_id = new.branch_id and s.id = new.item and s.cat = 'linen' and s.on_)
       and not (new.flow = 'discard' and new.item in ('cover_m', 'cover_d', 'cover_p')) then
      raise exception '없는 린넨 품목입니다: %', left(coalesce(new.item, ''), 20) using errcode = '22023';
    end if;
    if new.flow = 'out' then
      -- 타지점 불출: 그 동 재고 관리자(391)만, 키핑은 담당 동만
      me := private.stock_me();
      if new.b not in ('main', 'annex') then raise exception '본관 · 신관을 골라 주세요' using errcode = '22023'; end if;
      if me is null or not private.stock_mgr(me, new.b) then
        raise exception '타지점 불출은 키핑 부서장 · 책임 매니저 · 프론트 부서장 · SYSTEM OWNER가 적습니다(키핑은 담당 동만)' using errcode = '42501';
      end if;
      new.dest := btrim(new.dest);
      perform private.linen_no_long_digits(new.dest, '받는 곳');
      return new;
    end if;
    if not (private.linen_hk_personal() or coalesce((a ->> 'owner')::boolean, false)) then
      raise exception '폐기 · 오염 · 분실은 키핑 개인 계정으로 적습니다' using errcode = '42501';
    end if;
    return new;
  end if;
  -- ok · back · void: 가리키는 줄은 같은 지점이어야 한다
  select * into r from public.linen_log l where l.id = new.ref and l.branch_id = new.branch_id;
  if not found then raise exception '가리키는 폐기 기록이 없습니다' using errcode = '22023'; end if;
  new.b := r.b; new.flow := r.flow; new.dest := null;
  if new.kind in ('ok', 'back') then
    if r.kind <> 'discard' then raise exception '확인 · 돌려보내기는 폐기 기입에만 합니다' using errcode = '22023'; end if;
    if r.flow = 'soil' then raise exception '오염은 확인하지 않습니다(재고가 줄지 않는 기록)' using errcode = '22023'; end if;
    if not private.linen_review_ok() then raise exception '폐기 확인은 키핑 부서장 · 프론트 책임 매니저 · OWNER가 합니다' using errcode = '42501'; end if;
    -- 이미 취소된 기입 · 이미 살아 있는 확인/돌려보냄이 있으면 거절(중복 확인 막기)
    if exists (select 1 from public.linen_log v where v.ref = r.id and v.kind = 'void') then
      raise exception '취소된 폐기 기록입니다' using errcode = '22023';
    end if;
    select x.kind into live from public.linen_log x
     where x.ref = r.id and x.kind in ('ok', 'back')
       and not exists (select 1 from public.linen_log v where v.ref = x.id and v.kind = 'void')
     limit 1;
    if live is not null then raise exception '이미 % 처리된 기록입니다 — 먼저 그 처리를 취소하세요', case live when 'ok' then '확인' else '돌려보냄' end using errcode = '22023'; end if;
    if new.kind = 'back' and new.note is null then raise exception '돌려보낼 때는 사유를 적습니다' using errcode = '22023'; end if;
    return new;
  end if;
  -- void(취소): 두 번 취소 · 취소를 취소하기는 막는다(결정 62 = 가)
  if r.kind = 'void' then raise exception '취소를 다시 취소할 수 없습니다' using errcode = '22023'; end if;
  if exists (select 1 from public.linen_log v where v.ref = r.id and v.kind = 'void') then raise exception '이미 취소된 기록입니다' using errcode = '22023'; end if;
  if r.kind = 'discard' then
    -- 기입 취소: 적은 본인(아직 확인 전) · 키핑 부서장 · OWNER(질문 35 = 가)
    if coalesce((select private.linen_cfg_ok()), false) then return new; end if;
    if r.by_uid = auth.uid() and not exists (
         select 1 from public.linen_log x where x.ref = r.id and x.kind in ('ok', 'back')
            and not exists (select 1 from public.linen_log v where v.ref = x.id and v.kind = 'void')) then
      return new;
    end if;
    raise exception '확인된 폐기는 키핑 부서장이 취소합니다' using errcode = '42501';
  end if;
  -- 확인 · 돌려보냄 취소: 그 처리를 한 본인 · 키핑 부서장 · OWNER
  if coalesce((select private.linen_cfg_ok()), false) or (r.by_uid = auth.uid() and private.linen_review_ok()) then return new; end if;
  raise exception '이 처리는 처리한 사람이나 키핑 부서장이 취소합니다' using errcode = '42501';
end $f$;
revoke execute on function private.linen_log_guard() from public, anon;

-- 3) 재고 합계 읽기 -------------------------------------------------------------------------
-- 총재고에서 빠지는 줄: 취소 안 됨 + 살아 있는 확인이 있음 + 오염 아님. 커버 옛 키는 8품목 키로(cover_m은 4종 구분이 없어 어느 품목에서도 빼지 않는다)
create or replace function private.linen_cut(p_br text)
returns table (b text, item text, flow text, qty int, at timestamptz)
language sql stable security definer set search_path = '' as $f$
  select l.b, case l.item when 'cover_d' then 'dc' when 'cover_p' then 'pc' else l.item end, l.flow, l.qty, l.at
    from public.linen_log l
   where l.branch_id = p_br and l.kind = 'discard' and l.flow <> 'soil'
     and not exists (select 1 from public.linen_log v where v.ref = l.id and v.kind = 'void')
     and exists (select 1 from public.linen_log k where k.ref = l.id and k.kind = 'ok'
                    and not exists (select 1 from public.linen_log v where v.ref = k.id and v.kind = 'void'))
$f$;
-- p_t 바로 앞의 장부재고(린넨): 마지막 실사(고침 반영 · 취소 뺌) + 그 뒤 입고 − 그 뒤 빠진 것. 실사가 없던 품목은 줄이 없음(= 실사 전)
create or replace function private.linen_book(p_br text, p_t timestamptz)
returns table (b text, item text, qty int, at timestamptz)
language sql stable security definer set search_path = '' as $f$
  with mv as (
    select m.id, m.b, m.item, m.kind, m.at, coalesce((select f.qty from public.stock_moves f where f.ref = m.id and f.kind = 'fix' order by f.id desc limit 1), m.qty) q
      from public.stock_moves m join public.stock_items s on s.branch_id = m.branch_id and s.id = m.item and s.cat = 'linen'
     where m.branch_id = p_br and m.kind in ('count', 'in') and m.at < p_t
       and not exists (select 1 from public.stock_moves v where v.ref = m.id and v.kind = 'void')),
  c as (select distinct on (mv.b, mv.item) mv.b, mv.item, mv.q, mv.at from mv where mv.kind = 'count' order by mv.b, mv.item, mv.at desc, mv.id desc)
  select c.b, c.item,
         (c.q + coalesce((select sum(n.q) from mv n where n.kind = 'in' and n.b = c.b and n.item = c.item and n.at > c.at), 0)
              - coalesce((select sum(x.qty) from private.linen_cut(p_br) x where x.b = c.b and x.item = c.item and x.at > c.at and x.at < p_t), 0))::int, c.at
    from c
$f$;
revoke execute on function private.linen_cut(text), private.linen_book(text, timestamptz) from public, anon, authenticated;

create or replace function public.linen_loss_list(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare br text := (select private.fb_branch()); a jsonb := private.ops_actor(); t0 timestamptz; t1 timestamptz;
begin
  if a is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then raise exception '기간은 1년 안으로 골라 주세요' using errcode = '22023'; end if;
  t0 := (p_from::timestamp) at time zone 'Asia/Seoul'; t1 := ((p_to + 1)::timestamp) at time zone 'Asia/Seoul';
  return jsonb_build_object(
    'days', coalesce((select jsonb_agg(jsonb_build_object('d', z.d, 'b', z.b, 'item', z.item, 'flow', z.flow, 'qty', z.qty) order by z.d, z.b, z.item, z.flow) from (
        select (x.at at time zone 'Asia/Seoul')::date d, x.b, x.item, x.flow, sum(x.qty)::int qty from (
            select c.b, c.item, c.flow, c.qty, c.at from private.linen_cut(br) c
            union all
            select l.b, l.item, l.flow, l.qty, l.at from public.linen_log l
             where l.branch_id = br and l.kind = 'discard' and l.flow = 'soil' and not exists (select 1 from public.linen_log v where v.ref = l.id and v.kind = 'void')) x
         where x.at >= t0 and x.at < t1 group by 1, 2, 3, 4) z), '[]'::jsonb),
    'start', coalesce((select jsonb_agg(jsonb_build_object('b', k.b, 'item', k.item, 'qty', k.qty, 'at', k.at) order by k.b, k.item) from private.linen_book(br, t0) k), '[]'::jsonb),
    'now', coalesce((select jsonb_agg(jsonb_build_object('b', k.b, 'item', k.item, 'qty', k.qty, 'at', k.at) order by k.b, k.item) from private.linen_book(br, 'infinity') k), '[]'::jsonb));
end $f$;
revoke execute on function public.linen_loss_list(date, date) from public, anon;
grant execute on function public.linen_loss_list(date, date) to authenticated;
