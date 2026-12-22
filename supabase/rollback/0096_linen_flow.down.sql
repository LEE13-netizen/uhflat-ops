-- 0096 되돌리기: 구분 · 받는 곳 칸과 합계 읽기를 없애고 검사를 0042 판으로.
-- 옛 규칙에 담을 수 없는 기록(오염 · 분실 · 타지점 불출, 새 품목 키의 폐기)이 있으면 아무것도 바꾸지 않고 멈춘다 — 기록을 지우지 않기 위해.
--   꼭 되돌려야 하면 먼저 표를 private에 백업하고 그 줄을 어떻게 할지 대표가 정한다.
begin;
do $$ begin
  if exists (select 1 from public.linen_log where flow <> 'discard' or item not in ('large', 'small', 'cover_m', 'cover_d', 'cover_p')) then
    raise exception '0096으로 적은 기록이 있어 되돌리지 않습니다(오염 · 분실 · 타지점 불출 · 새 품목)';
  end if;
end $$;
drop function if exists public.linen_loss_list(date, date);
drop function if exists private.linen_book(text, timestamptz);
drop function if exists private.linen_cut(text);
alter table public.linen_log drop constraint if exists linen_log_shape;
alter table public.linen_log drop constraint if exists linen_log_qty_check;
alter table public.linen_log drop constraint if exists linen_log_item_check;
alter table public.linen_log drop column if exists dest;
alter table public.linen_log drop column if exists flow;
alter table public.linen_log add constraint linen_log_item_check check (item in ('large', 'small', 'cover_m', 'cover_d', 'cover_p'));
alter table public.linen_log add constraint linen_log_qty_check check (qty between 1 and 50);
alter table public.linen_log add constraint linen_log_shape check (
    (kind = 'discard' and ref is null and item is not null and qty is not null and why is not null)
    or (kind <> 'discard' and ref is not null and item is null and qty is null and why is null and room is null));
-- 0042 판
create or replace function private.linen_log_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb;
  r public.linen_log;
  live text;
begin
  if auth.uid() is null then return new; end if;                  -- 서버 함수(service_role)
  a := private.ops_actor();
  new.branch_id := private.fb_branch();
  if a is null or new.branch_id is null then raise exception '지점을 알 수 없는 계정입니다' using errcode = '42501'; end if;
  new.by_uid := auth.uid(); new.by_name := coalesce(a ->> 'name', ''); new.by_dept := a ->> 'dept'; new.at := now();
  perform private.linen_no_long_digits(new.note, '사유');
  if new.kind = 'discard' then
    if not (private.linen_hk_personal() or coalesce((a ->> 'owner')::boolean, false)) then
      raise exception '폐기는 키핑 개인 계정으로 적습니다' using errcode = '42501';
    end if;
    return new;
  end if;
  -- ok · back · void: 가리키는 줄은 같은 지점이어야 한다
  select * into r from public.linen_log l where l.id = new.ref and l.branch_id = new.branch_id;
  if not found then raise exception '가리키는 폐기 기록이 없습니다' using errcode = '22023'; end if;
  new.b := r.b;
  if new.kind in ('ok', 'back') then
    if r.kind <> 'discard' then raise exception '확인 · 돌려보내기는 폐기 기입에만 합니다' using errcode = '22023'; end if;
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
commit;
