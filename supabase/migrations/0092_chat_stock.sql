-- 0092 재고 한 곳(재고 장부) + 채팅 재고 양쪽 확정 — 대표 결정 389 = 가(넓힌 범위) · 390~397 = 가(2026-12-21 Ops 11기 전달)
-- 근거(CLAUDE.md 389 · 390~397 줄):
--   389 대표 원문 "가로 하고 채팅방에서 몇장이 맞을까요 픽스 날떄 채팅방에 확정 이라고 클릭 컨펌되어야 이제 반영되는 식으로"
--   넓힌 범위 원문(12/21 09시경) "그냥 재고품목 있잖아 거기에 모든 재고에 관한걸 기록 할 수있게 둬야함 / 총재고량 불출량 폐기량 부터 전부 …
--     품목에 없는건  기타로 둬서 … / 채팅방에서 확정은 보낸사람 + 물어본사람 양 쪽 확정으로 두고. / 실제 재고실에서 수량 수정 및 파악 관리하는건 키핑 부서장 + 책임매니저(총괄매니저 + 프론트 부서장 / 본관 신관 구별 해서"
--   390~397 = 가(원문 "전체 가로 진행해주고 / 서로 교차 확인하자 인거니까"), 설계 docs/채팅-재고기록-389-설계메모.md(v2) 9장
--   승인: 389 = 가 — 시험 DB 진행 · PR 합치기, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림
--
-- 만드는 것
-- 1) 해석 칸: kind "stock" = { kind, ask?, b?, lines:[{id, qty?, unit?}] ≤ 12, need?, urgent? } (multi 안에는 넣지 않음)
-- 2) public.stock_items  — 품목(린넨 8 + 불출 비품 10 + 「기타」). 지우지 않고 on_ = false
-- 3) public.stock_moves  — 재고 사건, 추가만 · 지우지 않음(396): count 실사 · in 입고 · note 참고 · fix 고침 · void 취소. 동(main | annex) 필수
-- 4) public.stock_chat_ok — 채팅 확정 표시: writer(보낸 사람) + asker(물어본 사람) / 묻는 글이 없으면 writer + mgr(재고 관리자, 392). 두 쪽이 모이면 stock_moves에 줄
--    → 확정한 사람 중 그 동 재고 관리자가 있으면 count(실사), 없으면 note(참고)(393)
-- 5) 재고 관리자(391) = 키핑 부서장 · 책임 매니저(어느 부서든) · 프론트 부서장 · OWNER, 개인 계정만. 키핑 사람은 담당 동만(결정 200 · 201)
-- 6) 읽기 = 같은 지점 로그인 직원(395). 투입 · 회수 · 불출 · 폐기는 지금 기록을 화면이 그대로 셈(이 파일은 건드리지 않음)
-- 7) chat_need에 재고 확정 대기 · 규칙이 못 읽은 재고 글은 AI로(chat_after_insert)
-- 손님 정보 칸 없음. 메모 · 품목 이름은 긴 숫자를 막음. 감사 기록(0039) 세 표.
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0092_chat_stock.down.sql. 시험: tools/qa/sql/0092-chat-stock-local-test.sql

-- 1) 해석 모양 ------------------------------------------------------------------------------------
create or replace function private.chat_parse_one(p jsonb)
returns jsonb language sql immutable set search_path = '' as $f$
  select case
    when p is null or jsonb_typeof(p) <> 'object' or coalesce(p ->> 'kind', '') not in ('deliv', 'defect', 'lost', 'hand', 'chat', 'clean', 'stock', 'none') then null
    when p ->> 'kind' = 'stock' then jsonb_strip_nulls(jsonb_build_object(
      'kind', 'stock',
      'ask', case when (p ->> 'ask') = 'true' then true end,
      'b', case when (p ->> 'b') in ('main', 'annex') then p ->> 'b' end,
      'lines', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', e ->> 'id',
                   'qty', case when coalesce(e ->> 'qty', '') ~ '^[0-9]{1,5}$' then (e ->> 'qty')::int end,
                   'unit', case when (e ->> 'unit') in ('장', '개', '병', '롤', '박스', '통', '세트', 'ea', 'pcs') then e ->> 'unit' end)) order by i), '[]'::jsonb)
                  from (select e, i from jsonb_array_elements(case when jsonb_typeof(p -> 'lines') = 'array' then p -> 'lines' else '[]'::jsonb end) with ordinality t(e, i)
                         where jsonb_typeof(e) = 'object' and coalesce(e ->> 'id', '') ~ '^[a-z0-9_]{1,20}$' limit 12) s),
      'urgent', case when (p ->> 'urgent') = 'true' then true end,
      'need', case when (p ->> 'need') in ('bld', 'check') then p ->> 'need' end))
    else jsonb_strip_nulls(jsonb_build_object(
      'kind', p ->> 'kind',
      'room', nullif(left(regexp_replace(coalesce(p ->> 'room', ''), '[^0-9A-Za-z-]', '', 'g'), 8), ''),
      'rid', nullif(left(regexp_replace(coalesce(p ->> 'rid', ''), '[^0-9a-z_-]', '', 'g'), 30), ''),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('id', left(e ->> 'id', 20), 'qty', least(greatest(coalesce((e ->> 'qty')::int, 1), 1), 99))), '[]'::jsonb)
                  from (select e from jsonb_array_elements(case when jsonb_typeof(p -> 'items') = 'array' then p -> 'items' else '[]'::jsonb end) e
                         where coalesce(e ->> 'id', '') ~ '^[a-z0-9_]{1,20}$' and coalesce(e ->> 'qty', '1') ~ '^[0-9]{1,3}$' limit 10) s),
      'how', nullif(left(regexp_replace(coalesce(p ->> 'how', ''), '[^a-z]', '', 'g'), 12), ''),
      'urgent', case when (p ->> 'urgent') = 'true' then true end,
      'need', case when (p ->> 'need') in ('room', 'bld', 'check') then p ->> 'need' end,
      'from', case when p ->> 'kind' = 'clean' and coalesce(p ->> 'from', '') ~ '^([01][0-9]|2[0-4]):[0-5][0-9]$' then p ->> 'from' end,
      'to', case when p ->> 'kind' = 'clean' and coalesce(p ->> 'to', '') ~ '^([01][0-9]|2[0-4]):[0-5][0-9]$' then p ->> 'to' end,
      'kinds', case when p ->> 'kind' = 'clean' then (select coalesce(jsonb_agg(x.k order by x.i), '[]'::jsonb) from (
                  select distinct on (k) k, i from jsonb_array_elements_text(case when jsonb_typeof(p -> 'kinds') = 'array' then p -> 'kinds' else '[]'::jsonb end) with ordinality t(k, i)
                  where k in ('정비', '전체 정비', '쓰레기 수거', '수건 교체', '침구 교체') order by k, i) x) end,
      'only', case when p ->> 'kind' = 'clean' and (p ->> 'only') in ('towel', 'none') then p ->> 'only' end,
      'pm', case when p ->> 'kind' = 'clean' and (p ->> 'pm') = 'true' then true end))
  end
$f$;
revoke execute on function private.chat_parse_one(jsonb) from public, anon, authenticated;
-- chat_parse_ok(0088)는 그대로: multi 안에는 deliv · defect · lost · clean · hand · none만 남으므로 stock은 여러 건에 들어가지 않는다.

-- 2) 품목 목록 ---------------------------------------------------------------------------------------
-- 키는 지금 키 그대로(린넨 = 청소 도장 · 세탁 대조 키, 비품 = 불출 키) — 지난 기록이 이어진다. 「기타」는 재고 관리자가 더함(id = x + 8자)
create table if not exists public.stock_items (
  branch_id text not null references public.branches(id),
  id text not null check (id ~ '^[a-z0-9_]{1,20}$'),
  cat text not null check (cat in ('linen', 'supply', 'etc')),
  name text not null check (char_length(name) between 1 and 20),
  unit text not null default '개' check (unit in ('장', '개', '병', '롤', '박스', '통', '세트', 'ea', 'pcs')),
  sort int not null default 500,
  on_ boolean not null default true,
  by_uid uuid,
  at timestamptz not null default now(),
  primary key (branch_id, id)
);
comment on table public.stock_items is '재고 품목(0092, 결정 389 넓힘 · 390~397). 린넨 8 + 불출 비품 + 기타. 쓰기 = stock_item_put만, 지우지 않음(on_ = false)';
insert into public.stock_items (branch_id, id, cat, name, unit, sort)
select b.id, x.id, x.cat, x.name, x.unit, x.sort from public.branches b cross join (values
  ('large', 'linen', '바스 타월', '장', 10), ('small', 'linen', '페이스 타월', '장', 20), ('mq', 'linen', '매트리스 커버 퀸(침대)', '장', 30),
  ('tq', 'linen', '매트리스 커버 퀸(토퍼)', '장', 40), ('ms', 'linen', '매트리스 커버 싱글(침대)', '장', 50), ('ts', 'linen', '매트리스 커버 싱글(토퍼)', '장', 60),
  ('pc', 'linen', '베개 커버', '장', 70), ('dc', 'linen', '이불 커버', '장', 80),
  ('water', 'supply', '생수', '병', 110), ('roll', 'supply', '롤휴지', '롤', 120), ('tissue', 'supply', '각티슈', '개', 130), ('pillow', 'supply', '베개', '개', 140),
  ('blanket', 'supply', '이불', '개', 150), ('topper', 'supply', '토퍼', '개', 160), ('detergent', 'supply', '세제', '개', 170), ('bag', 'supply', '쓰레기봉투', '장', 180),
  ('hanger', 'supply', '옷걸이', '개', 190), ('iron', 'supply', '스팀다리미', '개', 200)) x(id, cat, name, unit, sort)
on conflict (branch_id, id) do nothing;

-- 3) 재고 사건(추가만) -----------------------------------------------------------------------------
--   count = 실사(센 값, 그 동 기준이 바뀜) · in = 입고 · note = 참고(채팅 확정인데 재고 관리자가 확정에 없음, 393 = 가)
--   fix = 앞 줄(ref) 수를 바로잡음 · void = 앞 줄(ref) 취소. 지우지 않는다(396 = 가 — 1년 삭제 없음)
create table if not exists public.stock_moves (
  id bigint generated always as identity primary key,
  branch_id text not null references public.branches(id),
  b text not null check (b in ('main', 'annex')),
  item text not null check (item ~ '^[a-z0-9_]{1,20}$'),
  kind text not null check (kind in ('count', 'in', 'note', 'fix', 'void')),
  qty int check (qty between 0 and 99999),
  calc int check (calc between -999999 and 999999),           -- 실사 순간 화면이 계산한 값(차이 기록용, 선택)
  note text check (char_length(note) <= 40),
  src text not null default 'hand' check (src in ('hand', 'chat')),
  msg_id bigint references public.chat_msgs(id) on delete set null,
  ref bigint references public.stock_moves(id),
  by_uid uuid not null,
  by_name text,
  by_dept text,
  at timestamptz not null default now(),
  constraint stock_moves_shape check (
    (kind in ('count', 'in', 'note') and qty is not null and ref is null)
    or (kind = 'fix' and qty is not null and ref is not null)
    or (kind = 'void' and qty is null and ref is not null))
);
create index if not exists stock_moves_branch_at on public.stock_moves (branch_id, at);
create index if not exists stock_moves_msg on public.stock_moves (msg_id) where msg_id is not null;
create index if not exists stock_moves_ref on public.stock_moves (ref) where ref is not null;
comment on table public.stock_moves is '재고 사건(0092). 추가만 · 지우지 않음(396). 쓰기 = stock_* 함수만';

-- 4) 채팅 양쪽 확정 표시 ---------------------------------------------------------------------------
--   side: writer = 수를 쓴 사람 · asker = 그 글이 답장한 "묻는 글"을 쓴 사람 · mgr = 묻는 글이 없을 때 두 번째 확정(재고 관리자, 392 = 가)
create table if not exists public.stock_chat_ok (
  msg_id bigint not null references public.chat_msgs(id) on delete cascade,
  side text not null check (side in ('writer', 'asker', 'mgr')),
  branch_id text not null references public.branches(id),
  uid uuid not null,
  name text,
  at timestamptz not null default now(),
  undone_at timestamptz,
  primary key (msg_id, side)
);
comment on table public.stock_chat_ok is '채팅 재고 양쪽 확정(0092, 결정 389 · 392 · 393, 대표 "서로 교차 확인"). 쓰기 = stock_chat_* 함수만';

revoke all on table public.stock_items, public.stock_moves, public.stock_chat_ok from public, anon, authenticated;
grant select on table public.stock_items, public.stock_moves, public.stock_chat_ok to authenticated, service_role;
alter table public.stock_items enable row level security;
alter table public.stock_moves enable row level security;
alter table public.stock_chat_ok enable row level security;
drop policy if exists "stock items same branch" on public.stock_items;
create policy "stock items same branch" on public.stock_items for select to authenticated using (branch_id = (select private.fb_branch()));
drop policy if exists "stock moves same branch" on public.stock_moves;
create policy "stock moves same branch" on public.stock_moves for select to authenticated using (branch_id = (select private.fb_branch()));   -- 395 = 가
drop policy if exists "stock chat ok same branch" on public.stock_chat_ok;
create policy "stock chat ok same branch" on public.stock_chat_ok for select to authenticated using (branch_id = (select private.fb_branch()));

select private.audit_attach('public.stock_items', '재고 품목', array['HK', 'FO', 'MG'], null, '{}');
drop trigger if exists zz_biz_audit on public.stock_items;
create trigger zz_biz_audit after insert or update on public.stock_items for each row execute function private.biz_audit_row();
select private.audit_attach('public.stock_moves', '재고', array['HK', 'FO', 'MG'], null, '{}');
drop trigger if exists zz_biz_audit on public.stock_moves;
create trigger zz_biz_audit after insert on public.stock_moves for each row execute function private.biz_audit_row();
select private.audit_attach('public.stock_chat_ok', '채팅 재고 확정', array['FO', 'HK', 'FM', 'MG'], null, '{}');
drop trigger if exists zz_biz_audit on public.stock_chat_ok;
create trigger zz_biz_audit after insert or update on public.stock_chat_ok for each row execute function private.biz_audit_row();

-- 5) 누구인가 -------------------------------------------------------------------------------------
-- 지금 계정(개인 계정만): uid · name · code(실제 부서) · branch · owner · head · lead(책임 매니저) · home(담당 동)
create or replace function private.stock_me()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); p record;
begin
  if a is null or a ->> 'kind' <> 'personal' then return null; end if;
  select pr.role::text role, coalesce(pr.lead, false) lead, coalesce(pr.home_b, '') home, pr.branch_id, pr.name, dp.code into p
    from public.profiles pr left join public.departments dp on dp.id = pr.dept_id where pr.user_id = auth.uid() and pr.active;
  if not found then return null; end if;
  return jsonb_build_object('uid', auth.uid()::text, 'name', p.name, 'code', coalesce(p.code, a ->> 'dept'), 'branch', coalesce(p.branch_id, (select private.fb_branch())),
    'owner', p.role = 'super_admin', 'head', p.role = 'dept_admin', 'lead', p.role = 'staff' and p.lead, 'home', p.home);
end $f$;
revoke execute on function private.stock_me() from public, anon, authenticated;

-- 재고 관리자(391 = 가): 키핑 부서장 · 책임 매니저(어느 부서든) · 프론트 부서장 · OWNER. 키핑 사람은 담당 동만(결정 200, 담당 동이 비면 두 동 — 201)
--   p_b = null이면 "어느 동이든 관리자인가"
create or replace function private.stock_mgr(me jsonb, p_b text)
returns boolean language sql immutable as $f$
  select me is not null and (
    coalesce((me ->> 'owner')::boolean, false)
    or ((coalesce((me ->> 'head')::boolean, false) and me ->> 'code' in ('HK', 'FO')) or coalesce((me ->> 'lead')::boolean, false))
       and (me ->> 'code' <> 'HK' or coalesce(me ->> 'home', '') = '' or p_b is null or me ->> 'home' = p_b))
$f$;
revoke execute on function private.stock_mgr(jsonb, text) from public, anon, authenticated;

-- 공용 검사: 메모 글 긴 숫자 막음(전화 · 카드 꼴) · 품목 있음
create or replace function private.stock_note(p text)
returns text language plpgsql immutable set search_path = '' as $f$
declare t text := nullif(btrim(coalesce(p, '')), '');
begin
  if t is null then return null; end if;
  if char_length(t) > 40 then raise exception '메모는 40자 안으로 적어 주세요' using errcode = '22023'; end if;
  if t ~ '[0-9][0-9 .-]{6,}[0-9]' then raise exception '메모에 긴 숫자(전화 · 카드 번호 꼴)는 적지 않습니다' using errcode = '22023'; end if;
  return t;
end $f$;
revoke execute on function private.stock_note(text) from public, anon, authenticated;

-- 6) 손으로 적기: 실사 · 입고 --------------------------------------------------------------------------
--   p_lines = [{item, qty, calc?, note?}] 최대 60줄. 돌려줌 {n, ids}
create or replace function public.stock_put(p_kind text, p_b text, p_lines jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare me jsonb := private.stock_me(); e jsonb; i bigint; ids bigint[] := '{}';
begin
  if me is null then raise exception '재고는 개인 계정으로 적습니다' using errcode = '42501'; end if;
  if p_kind not in ('count', 'in') then raise exception '실사 · 입고만 적습니다' using errcode = '22023'; end if;
  if p_b not in ('main', 'annex') then raise exception '본관 · 신관을 골라 주세요' using errcode = '22023'; end if;
  if not private.stock_mgr(me, p_b) then raise exception '실사 · 입고는 키핑 부서장 · 책임 매니저 · 프론트 부서장 · SYSTEM OWNER가 적습니다(키핑은 담당 동만)' using errcode = '42501'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 60 then raise exception '적을 품목이 없습니다' using errcode = '22023'; end if;
  for e in select x from jsonb_array_elements(p_lines) x loop
    if not exists (select 1 from public.stock_items s where s.branch_id = me ->> 'branch' and s.id = e ->> 'item' and s.on_) then
      raise exception '없는 품목입니다: %', left(coalesce(e ->> 'item', ''), 20) using errcode = '22023';
    end if;
    if coalesce(e ->> 'qty', '') !~ '^[0-9]{1,5}$' then raise exception '수량은 0~99,999로 적어 주세요' using errcode = '22023'; end if;
    insert into public.stock_moves (branch_id, b, item, kind, qty, calc, note, src, by_uid, by_name, by_dept)
    values (me ->> 'branch', p_b, e ->> 'item', p_kind, (e ->> 'qty')::int,
            case when coalesce(e ->> 'calc', '') ~ '^-?[0-9]{1,6}$' then (e ->> 'calc')::int end, private.stock_note(e ->> 'note'), 'hand',
            (me ->> 'uid')::uuid, me ->> 'name', me ->> 'code')
    returning id into i;
    ids := ids || i;
  end loop;
  return jsonb_build_object('n', cardinality(ids), 'ids', to_jsonb(ids));
end $f$;
revoke execute on function public.stock_put(text, text, jsonb) from public, anon;
grant execute on function public.stock_put(text, text, jsonb) to authenticated;

-- 고치기(fix: 새 수) · 취소(void). 대상 = count · in · note 줄(이미 취소된 줄 제외). 그 동 재고 관리자만
create or replace function public.stock_fix(p_id bigint, p_qty int, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare me jsonb := private.stock_me(); m public.stock_moves; i bigint;
begin
  if me is null then raise exception '재고는 개인 계정으로 고칩니다' using errcode = '42501'; end if;
  select * into m from public.stock_moves x where x.id = p_id and x.branch_id = me ->> 'branch' for update;
  if not found or m.kind not in ('count', 'in', 'note') then raise exception '고칠 수 없는 줄입니다' using errcode = 'P0002'; end if;
  if not private.stock_mgr(me, m.b) then raise exception '이 동 재고를 고칠 수 없습니다' using errcode = '42501'; end if;
  if exists (select 1 from public.stock_moves v where v.ref = m.id and v.kind = 'void') then raise exception '취소된 줄입니다' using errcode = '23514'; end if;
  if p_qty is null then
    insert into public.stock_moves (branch_id, b, item, kind, ref, note, src, msg_id, by_uid, by_name, by_dept)
    values (m.branch_id, m.b, m.item, 'void', m.id, private.stock_note(p_note), m.src, m.msg_id, (me ->> 'uid')::uuid, me ->> 'name', me ->> 'code') returning id into i;
  else
    if p_qty < 0 or p_qty > 99999 then raise exception '수량은 0~99,999로 적어 주세요' using errcode = '22023'; end if;
    insert into public.stock_moves (branch_id, b, item, kind, qty, ref, note, src, msg_id, by_uid, by_name, by_dept)
    values (m.branch_id, m.b, m.item, 'fix', p_qty, m.id, private.stock_note(p_note), m.src, m.msg_id, (me ->> 'uid')::uuid, me ->> 'name', me ->> 'code') returning id into i;
  end if;
  return jsonb_build_object('id', i);
end $f$;
revoke execute on function public.stock_fix(bigint, int, text) from public, anon;
grant execute on function public.stock_fix(bigint, int, text) to authenticated;

-- 품목 더하기 · 고치기. p_id null = 「기타」 새로. 기본 품목(린넨 · 비품)은 쓰는 중(on)만 바꿈
create or replace function public.stock_item_put(p_id text, p_name text, p_unit text, p_on boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare me jsonb := private.stock_me(); it public.stock_items; nm text := btrim(coalesce(p_name, '')); nid text;
begin
  if me is null or not private.stock_mgr(me, null) then raise exception '품목은 재고 관리자(키핑 부서장 · 책임 매니저 · 프론트 부서장 · SYSTEM OWNER)가 바꿉니다' using errcode = '42501'; end if;
  if p_id is not null then
    select * into it from public.stock_items s where s.branch_id = me ->> 'branch' and s.id = p_id for update;
    if not found then raise exception '없는 품목입니다' using errcode = 'P0002'; end if;
  end if;
  if p_id is null or it.cat = 'etc' then
    if char_length(nm) not between 2 and 20 then raise exception '품목 이름은 2~20자로 적어 주세요' using errcode = '22023'; end if;
    if nm ~ '[0-9]{3,}' then raise exception '품목 이름에 숫자 3자리 넘게는 적지 않습니다(호수 · 번호 방지)' using errcode = '22023'; end if;
    if p_unit not in ('장', '개', '병', '롤', '박스', '통', '세트', 'ea', 'pcs') then raise exception '단위를 골라 주세요' using errcode = '22023'; end if;
    if exists (select 1 from public.stock_items s where s.branch_id = me ->> 'branch' and s.name = nm and s.id is distinct from p_id) then
      raise exception '같은 이름의 품목이 있습니다' using errcode = '23505';
    end if;
  end if;
  if p_id is null then
    nid := 'x' || substr(md5(gen_random_uuid()::text), 1, 8);
    insert into public.stock_items (branch_id, id, cat, name, unit, sort, on_, by_uid) values (me ->> 'branch', nid, 'etc', nm, p_unit, 900, true, (me ->> 'uid')::uuid);
    return jsonb_build_object('id', nid);
  end if;
  update public.stock_items set name = case when cat = 'etc' then nm else name end, unit = case when cat = 'etc' then p_unit else unit end,
         on_ = coalesce(p_on, true), by_uid = (me ->> 'uid')::uuid, at = now()
   where branch_id = me ->> 'branch' and id = p_id;
  return jsonb_build_object('id', p_id);
end $f$;
revoke execute on function public.stock_item_put(text, text, text, boolean) from public, anon;
grant execute on function public.stock_item_put(text, text, text, boolean) to authenticated;

-- 7) 읽기: 기간 사건 + 기간 앞 기준(마지막 실사, 고침 · 취소 반영) — 같은 지점 로그인 직원(395 = 가) ---------------
create or replace function public.stock_moves_list(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare br text := (select private.fb_branch()); a jsonb := private.ops_actor(); t0 timestamptz; t1 timestamptz;
begin
  if a is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then raise exception '기간은 1년 안으로 골라 주세요' using errcode = '22023'; end if;
  t0 := (p_from::timestamp) at time zone 'Asia/Seoul'; t1 := ((p_to + 1)::timestamp) at time zone 'Asia/Seoul';
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'cat', s.cat, 'name', s.name, 'unit', s.unit, 'sort', s.sort, 'on', s.on_) order by s.sort, s.name)
                         from public.stock_items s where s.branch_id = br), '[]'::jsonb),
    -- 기간 안 사건(고침 · 취소 줄도 그대로 — 화면이 ref로 묶음)
    'moves', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'b', m.b, 'item', m.item, 'kind', m.kind, 'qty', m.qty, 'calc', m.calc, 'note', m.note,
                         'src', m.src, 'msg', m.msg_id, 'ref', m.ref, 'by', m.by_name, 'dept', m.by_dept, 'at', m.at) order by m.at, m.id)
                         from public.stock_moves m where m.branch_id = br and m.at >= t0 and m.at < t1), '[]'::jsonb),
    -- 기준: 기간 시작 앞 동 · 품목마다 마지막 실사(취소 안 된 것, 고침이 있으면 마지막 고침 값) + 그 뒤 기간 시작까지 입고 합
    'base', coalesce((select jsonb_agg(jsonb_build_object('b', z.b, 'item', z.item, 'qty', z.qty, 'at', z.at, 'in_after', z.in_after)) from (
        select c.b, c.item, coalesce((select f.qty from public.stock_moves f where f.ref = c.id and f.kind = 'fix' order by f.id desc limit 1), c.qty) qty, c.at,
               (select coalesce(sum(coalesce((select f.qty from public.stock_moves f where f.ref = n.id and f.kind = 'fix' order by f.id desc limit 1), n.qty)), 0)
                  from public.stock_moves n where n.branch_id = br and n.b = c.b and n.item = c.item and n.kind = 'in' and n.at > c.at and n.at < t0
                   and not exists (select 1 from public.stock_moves v where v.ref = n.id and v.kind = 'void')) in_after
          from (select distinct on (m.b, m.item) m.* from public.stock_moves m
                 where m.branch_id = br and m.kind = 'count' and m.at < t0 and not exists (select 1 from public.stock_moves v where v.ref = m.id and v.kind = 'void')
                 order by m.b, m.item, m.at desc, m.id desc) c) z), '[]'::jsonb));
end $f$;
revoke execute on function public.stock_moves_list(date, date) from public, anon;
grant execute on function public.stock_moves_list(date, date) to authenticated;

-- 8) 채팅 양쪽 확정 -----------------------------------------------------------------------------------
-- 그 글의 확정 쪽: writer(쓴 사람) + asker(묻는 글 쓴 사람, 다른 사람일 때) / 묻는 글이 없으면 writer + mgr(재고 관리자, 쓴 사람이 관리자면 writer만)
create or replace function private.stock_chat_ctx(c public.chat_msgs)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare q public.chat_msgs; asker uuid; wm boolean;
begin
  if c.reply_to is not null then
    select * into q from public.chat_msgs x where x.id = c.reply_to and x.branch_id = c.branch_id and x.deleted_at is null;
    if found and q.parse ->> 'kind' = 'stock' and (q.parse ->> 'ask') = 'true' and q.uid is not null and q.uid is distinct from c.uid then asker := q.uid; end if;
  end if;
  -- 쓴 사람이 재고 관리자인가(그 글의 동) — 프로필로 판정
  select private.stock_mgr(jsonb_build_object('owner', pr.role = 'super_admin', 'head', pr.role = 'dept_admin', 'lead', pr.role = 'staff' and coalesce(pr.lead, false),
           'code', dp.code, 'home', coalesce(pr.home_b, '')), c.parse ->> 'b') into wm
    from public.profiles pr left join public.departments dp on dp.id = pr.dept_id where pr.user_id = c.uid and pr.active;
  return jsonb_build_object('asker', asker, 'wmgr', coalesce(wm, false),
    'sides', case when asker is not null then '["writer","asker"]'::jsonb when coalesce(wm, false) then '["writer"]'::jsonb else '["writer","mgr"]'::jsonb end);
end $f$;
revoke execute on function private.stock_chat_ctx(public.chat_msgs) from public, anon, authenticated;

create or replace function public.stock_chat_confirm(p_msg bigint)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare me jsonb := private.stock_me(); c public.chat_msgs; p jsonb; x jsonb; sd text; need text[]; got text[]; anymgr boolean; k text; e jsonb; n int := 0;
begin
  if me is null then raise exception '재고 확정은 개인 계정으로 합니다' using errcode = '42501'; end if;
  select * into c from public.chat_msgs m where m.id = p_msg and m.branch_id = me ->> 'branch' and m.kind = 'user' and m.deleted_at is null for update;
  if not found then raise exception '없는 글입니다' using errcode = 'P0002'; end if;
  p := c.parse;
  if coalesce(p ->> 'kind', '') <> 'stock' then raise exception '재고 글이 아닙니다' using errcode = '22023'; end if;
  if (p ->> 'ask') = 'true' then raise exception '재고를 묻는 글은 확정하지 않습니다 — 답한 글에서 확정해 주세요' using errcode = '22023'; end if;
  if (p ->> 'need') = 'bld' or coalesce(p ->> 'b', '') not in ('main', 'annex') then raise exception '본관 · 신관을 먼저 골라 주세요([고치기])' using errcode = '22023'; end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(p -> 'lines', '[]'::jsonb)) l where l ? 'qty') then raise exception '수량이 없습니다 — [고치기]로 수를 넣어 주세요' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(p -> 'lines') l where l ? 'qty'
               and not exists (select 1 from public.stock_items s where s.branch_id = c.branch_id and s.id = l ->> 'id' and s.on_)) then
    raise exception '목록에 없는 품목이 있습니다 — [고치기]로 품목을 골라 주세요' using errcode = '22023';
  end if;
  if exists (select 1 from public.stock_moves m where m.msg_id = c.id and m.kind in ('count', 'note') and not exists (select 1 from public.stock_moves v where v.ref = m.id and v.kind = 'void')) then
    raise exception '이미 확정되어 재고에 남았습니다' using errcode = '23505';
  end if;
  x := private.stock_chat_ctx(c);
  -- 내가 누를 쪽
  sd := case when c.uid::text = me ->> 'uid' then 'writer'
             when x ->> 'asker' = me ->> 'uid' then 'asker'
             when x -> 'sides' ? 'mgr' and private.stock_mgr(me, p ->> 'b') then 'mgr' end;
  if sd is null then
    raise exception '%', case when x ->> 'asker' is not null then '이 재고는 보낸 사람과 물어본 사람이 확정합니다'
                              else '이 재고는 보낸 사람과 재고 관리자(키핑 부서장 · 책임 매니저 · 프론트 부서장 · OWNER)가 확정합니다' end using errcode = '42501';
  end if;
  if exists (select 1 from public.stock_chat_ok o where o.msg_id = c.id and o.side = sd and o.undone_at is null) then raise exception '이미 확정했습니다' using errcode = '23505'; end if;
  insert into public.stock_chat_ok (msg_id, side, branch_id, uid, name) values (c.id, sd, c.branch_id, (me ->> 'uid')::uuid, me ->> 'name')
    on conflict (msg_id, side) do update set uid = excluded.uid, name = excluded.name, at = now(), undone_at = null;
  need := array(select jsonb_array_elements_text(x -> 'sides'));
  got := array(select o.side from public.stock_chat_ok o where o.msg_id = c.id and o.undone_at is null);
  if need <@ got then
    -- 393 = 가: 확정한 사람 중 한 명이라도 그 동 재고 관리자면 실사(count), 아니면 참고(note)
    anymgr := coalesce((x ->> 'wmgr')::boolean, false) or exists (
      select 1 from public.stock_chat_ok o join public.profiles pr on pr.user_id = o.uid left join public.departments dp on dp.id = pr.dept_id
       where o.msg_id = c.id and o.undone_at is null and pr.active
         and private.stock_mgr(jsonb_build_object('owner', pr.role = 'super_admin', 'head', pr.role = 'dept_admin', 'lead', pr.role = 'staff' and coalesce(pr.lead, false),
               'code', dp.code, 'home', coalesce(pr.home_b, '')), p ->> 'b'));
    k := case when anymgr then 'count' else 'note' end;
    for e in select l from jsonb_array_elements(p -> 'lines') l where l ? 'qty' loop
      insert into public.stock_moves (branch_id, b, item, kind, qty, src, msg_id, by_uid, by_name, by_dept)
      values (c.branch_id, p ->> 'b', e ->> 'id', k, (e ->> 'qty')::int, 'chat', c.id, (me ->> 'uid')::uuid, me ->> 'name', me ->> 'code');
      n := n + 1;
    end loop;
    return jsonb_build_object('msg', c.id, 'side', sd, 'done', true, 'kind', k, 'n', n);
  end if;
  return jsonb_build_object('msg', c.id, 'side', sd, 'done', false, 'wait', to_jsonb(array(select unnest(need) except select unnest(got))));
end $f$;
revoke execute on function public.stock_chat_confirm(bigint) from public, anon;
grant execute on function public.stock_chat_confirm(bigint) to authenticated;

-- 되돌리기: 재고에 남기 전 = 내 ✓만 취소 / 남은 뒤 = 그 동 재고 관리자가 재고 줄 취소(void) + 확정 표시 모두 취소
create or replace function public.stock_chat_undo(p_msg bigint)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare me jsonb := private.stock_me(); c public.chat_msgs; n int;
begin
  if me is null then raise exception '되돌리기는 개인 계정으로 합니다' using errcode = '42501'; end if;
  select * into c from public.chat_msgs m where m.id = p_msg and m.branch_id = me ->> 'branch' for update;
  if not found then raise exception '없는 글입니다' using errcode = 'P0002'; end if;
  if exists (select 1 from public.stock_moves m where m.msg_id = c.id and m.kind in ('count', 'note') and not exists (select 1 from public.stock_moves v where v.ref = m.id and v.kind = 'void')) then
    if not private.stock_mgr(me, c.parse ->> 'b') then raise exception '재고에 남은 확정은 재고 관리자가 되돌립니다' using errcode = '42501'; end if;
    insert into public.stock_moves (branch_id, b, item, kind, ref, src, msg_id, by_uid, by_name, by_dept)
    select m.branch_id, m.b, m.item, 'void', m.id, 'chat', m.msg_id, (me ->> 'uid')::uuid, me ->> 'name', me ->> 'code'
      from public.stock_moves m where m.msg_id = c.id and m.kind in ('count', 'note') and not exists (select 1 from public.stock_moves v where v.ref = m.id and v.kind = 'void');
    get diagnostics n = row_count;
    update public.stock_chat_ok set undone_at = now() where msg_id = c.id and undone_at is null;
    return jsonb_build_object('msg', c.id, 'voided', n);
  end if;
  update public.stock_chat_ok set undone_at = now() where msg_id = c.id and uid = (me ->> 'uid')::uuid and undone_at is null;
  get diagnostics n = row_count;
  if n = 0 then raise exception '내가 확정한 것이 없습니다' using errcode = 'P0002'; end if;
  return jsonb_build_object('msg', c.id, 'undone', n);
end $f$;
revoke execute on function public.stock_chat_undo(bigint) from public, anon;
grant execute on function public.stock_chat_undo(bigint) to authenticated;

-- 결과 줄 상태: 글 번호 → { sides:[필요한 쪽], ok:{쪽:{by, at}}, done, kind }
create or replace function public.stock_chat_status(p_ids bigint[])
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare br text := (select private.fb_branch()); c public.chat_msgs; r jsonb := '{}'::jsonb; x jsonb; mk text;
begin
  if private.ops_actor() is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  if cardinality(coalesce(p_ids, '{}')) > 300 then raise exception '한 번에 300개까지' using errcode = '22023'; end if;
  for c in select * from public.chat_msgs m where m.branch_id = br and m.id = any (coalesce(p_ids, '{}')) and m.parse ->> 'kind' = 'stock' and coalesce(m.parse ->> 'ask', '') <> 'true' loop
    x := private.stock_chat_ctx(c);
    select m.kind into mk from public.stock_moves m where m.msg_id = c.id and m.kind in ('count', 'note')
       and not exists (select 1 from public.stock_moves v where v.ref = m.id and v.kind = 'void') limit 1;
    r := r || jsonb_build_object(c.id::text, jsonb_build_object('sides', x -> 'sides', 'asker', x -> 'asker', 'done', mk is not null, 'kind', mk,
      'ok', coalesce((select jsonb_object_agg(o.side, jsonb_build_object('by', o.name, 'uid', o.uid, 'at', o.at)) from public.stock_chat_ok o where o.msg_id = c.id and o.undone_at is null), '{}'::jsonb)));
  end loop;
  return r;
end $f$;
revoke execute on function public.stock_chat_status(bigint[]) from public, anon;
grant execute on function public.stock_chat_status(bigint[]) to authenticated;

-- 9) 「확인 필요」에 재고 확정 대기 ---------------------------------------------------------------------
create or replace function public.chat_need()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare br text := (select private.fb_branch()); a jsonb := private.ops_actor();
  m1 int := private.chat_cfg_n('need_min', 3); m2 int := private.chat_cfg_n('need_head_min', 10); h int := private.chat_cfg_n('need_hours', 12);
begin
  if a is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by x ->> 'at') from (
    -- 한 건 글(0076 그대로, 재고 글은 아래 따로)
    select jsonb_build_object('id', c.id, 'at', c.at, 'uid', c.uid, 'name', c.name, 'rooms', to_jsonb(c.rooms), 'kind', c.parse ->> 'kind',
             'why', case c.parse ->> 'need' when 'room' then 'noroom' when 'bld' then 'bld' when 'check' then 'check'
                         else case when c.parse ->> 'kind' in ('deliv', 'defect', 'lost') then 'unlinked' else 'unknown' end end,
             'dept', case c.parse ->> 'kind' when 'deliv' then 'HK' when 'defect' then 'FM' when 'lost' then 'FO' end,
             'head_after', c.at + make_interval(mins => m2)) x
      from public.chat_msgs c
     where c.branch_id = br and c.kind = 'user' and c.deleted_at is null and c.ref_id is null and coalesce(c.parse ->> 'kind', '') not in ('multi', 'stock')
       and c.at > now() - make_interval(hours => h) and coalesce(c.parse_src, '') <> 'edit'
       and (   (c.parse ->> 'kind' in ('deliv', 'defect', 'lost') and c.at < now() - make_interval(mins => m1))
            or  c.parse ->> 'need' in ('room', 'bld', 'check')
            or (c.parse_src = 'ai' and c.parse ->> 'kind' = 'none' and cardinality(c.rooms) > 0))
    union all
    -- 여러 건 글(0088 그대로)
    select jsonb_build_object('id', c.id, 'idx', e.i - 1, 'at', c.at, 'uid', c.uid, 'name', c.name,
             'rooms', case when e.v ? 'rid' then jsonb_build_array(e.v ->> 'rid') else '[]'::jsonb end, 'kind', e.v ->> 'kind',
             'why', case e.v ->> 'need' when 'room' then 'noroom' when 'bld' then 'bld' when 'check' then 'check' else 'unlinked' end,
             'dept', case e.v ->> 'kind' when 'deliv' then 'HK' when 'defect' then 'FM' when 'lost' then 'FO' end,
             'head_after', c.at + make_interval(mins => m2)) x
      from public.chat_msgs c cross join lateral jsonb_array_elements(c.parse -> 'list') with ordinality e(v, i)
     where c.branch_id = br and c.kind = 'user' and c.deleted_at is null and c.parse ->> 'kind' = 'multi'
       and c.at > now() - make_interval(hours => h) and coalesce(c.parse_src, '') <> 'edit'
       and not exists (select 1 from public.chat_links l where l.msg_id = c.id and l.idx = e.i - 1)
       and (   e.v ->> 'need' in ('room', 'bld', 'check')
            or (e.v ->> 'kind' in ('deliv', 'defect', 'lost') and c.at < now() - make_interval(mins => m1)))
    union all
    -- 재고 확정 대기(0092, 결정 389 · 392): 묻는 글은 빼고, 재고에 아직 안 남은(확정 줄 없음 · 취소됨) 재고 글. 몫 = 쓴 사람(10분 뒤 그 부서 부서장)
    --   [재고 아님] = 결과를 대화로 고침 → kind가 stock이 아니어서 빠짐. 고친 글(edit)도 확정 전이면 남는다
    select jsonb_build_object('id', c.id, 'at', c.at, 'uid', c.uid, 'name', c.name, 'rooms', '[]'::jsonb, 'kind', 'stock',
             'why', case when c.parse ->> 'need' = 'bld' then 'bld' else 'stock' end, 'dept', c.dept,
             'head_after', c.at + make_interval(mins => m2)) x
      from public.chat_msgs c
     where c.branch_id = br and c.kind = 'user' and c.deleted_at is null and c.parse ->> 'kind' = 'stock' and coalesce(c.parse ->> 'ask', '') <> 'true'
       and c.at > now() - make_interval(hours => h)
       and not exists (select 1 from public.stock_moves m where m.msg_id = c.id and m.kind in ('count', 'note')
                         and not exists (select 1 from public.stock_moves v where v.ref = m.id and v.kind = 'void'))
     limit 300) s), '[]'::jsonb);
end $f$;
revoke execute on function public.chat_need() from public, anon;
grant execute on function public.chat_need() to authenticated;

-- 10) 규칙이 못 읽은 재고 글도 AI로(0078 판 + 재고 낱말) ---------------------------------------------
create or replace function private.chat_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare u uuid[]; urg boolean; plain boolean;
begin
  if new.kind <> 'user' then return null; end if;
  u := private.chat_targets(new);
  urg := new.body ~* '(긴급|급해요|급합니다|urgent|asap)';
  if cardinality(u) > 0 then
    perform private.chat_out_put('push-send', new.id, jsonb_build_object('act', 'send', 'branch', new.branch_id, 'uids', to_jsonb(u), 'kind', 'chat',
      'ref', new.id::text, 'title', coalesce(new.name, '') || case when cardinality(new.rooms) > 0 then ' · ' || array_to_string(array(select split_part(r, '-', 2) from unnest(new.rooms) r), ' ') else '' end,
      'body', left(new.body, 80), 'url', '?chat=' || new.id, 'tag', 'chat-' || new.id, 'urgent', urg));
  end if;
  plain := coalesce(new.parse ->> 'kind', '') = 'chat' or (length(regexp_replace(new.body, '\s', '', 'g')) <= 5 and new.body !~ '[0-9]');
  if not plain and (new.body !~ '[가-힣]' and new.body ~ '[A-Za-z]{2,}'
     or (new.parse is null and (cardinality(new.rooms) > 0 or new.body ~* '(부탁|주세요|필요|해 ?주|please|need|재고|수량|몇 ?장|몇 ?개|남은|실사|stock|inventory|how many)'))) then
    perform private.chat_out_put('chat-ai', new.id, jsonb_build_object('act', 'parse', 'branch', new.branch_id, 'msgId', new.id, 'text', new.body,
      'lang', case when new.body ~ '[가-힣]' then 'ko' end, 'bld', new.bld));
  end if;
  return null;
end $f$;
revoke execute on function private.chat_after_insert() from public, anon, authenticated, service_role;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'stock_moves') then
      alter publication supabase_realtime add table public.stock_moves; end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'stock_chat_ok') then
      alter publication supabase_realtime add table public.stock_chat_ok; end if;
  end if;
end $$;
