-- 0092 업무 채팅 → 재고 기록(대표 결정 389 = 가 + 확정 단계, 2026-12-21 Ops 11기 전달)
-- 근거: 대표 원문 "가로 하고 채팅방에서 몇장이 맞을까요 픽스 날떄 채팅방에 확정 이라고 클릭 컨펌되어야 이제 반영되는 식으로"
--   질문 389(Ops 문구)의 승인 문구: "새 DB 규칙 1개 — 가면 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업 · 적용 직전 알림"
--   설계: docs/채팅-재고기록-389-설계메모.md. Q1~Q4 = Ops 판단(대표 결정 아님, 2026-12-21): Q1 가 · Q2 가 · Q3 나 · Q4 가
--
-- 바꾸는 것
-- 1) 해석 모양: kind "stock" = { kind:"stock", ask?:true, b?:"main"|"annex", lines:[{id, qty?, unit?}] 최대 12, need?, urgent? }
--    qty 0~99999(묻는 글은 비어도 됨), unit = 장 · 개 · 병 · 롤 · 박스 · 통 · 세트 · ea · pcs 중 하나. 여러 건(multi) 안에는 넣지 않는다.
-- 2) 표 public.stock_counts — [확정]된 재고 한 줄 = 품목 하나. 손님 정보 · 글 원문 칸 없음. 읽기 = 같은 지점 로그인 직원(Q4 가), 쓰기 = 함수만.
--    감사 기록(0039) · 1년 뒤 자동 삭제(chat_purge에 붙임, 결정 292와 같은 기간)
-- 3) public.stock_confirm(글) — 확정. 확정할 수 있는 사람(Q1 가) = 글 쓴 본인 · 쓴 사람 부서의 부서장 · OWNER, 개인 계정만(공용 PIN 막음)
--    public.stock_undo(글) — 되돌리기(같은 사람 범위). 지우지 않고 undone_at만 찍음. 되돌린 뒤 다시 확정할 수 있음
--    public.stock_list(시작일, 끝날) — 보관함 「재고 기록」(최대 1년)
-- 4) public.chat_need()에 "재고 확정 대기"(why = stock) — 확정도 [재고 아님]도 안 한 재고 글
-- 5) private.chat_after_insert: 규칙이 못 읽은 글에 재고 낱말이 있으면 AI로 넘김(지금 조건 + 재고 낱말)
-- 그대로: 린넨실 수(ops_docs stock)는 화면이 지금 저장 길(OPS.Desk.setStock)로 바꾼다(Q2 가 — 키핑 부서장 · OWNER가 확정할 때만). 새 권한 없음.
--   chat_dict(추가 사전)는 넓히지 않는다(Q3 나).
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

-- 2) 재고 기록 표 ---------------------------------------------------------------------------------
create table if not exists public.stock_counts (
  id bigint generated always as identity primary key,
  branch_id text not null references public.branches(id),
  msg_id bigint references public.chat_msgs(id) on delete set null,   -- 확정한 채팅 글(글이 지워져도 기록은 남음)
  b text check (b is null or b in ('main', 'annex')),                  -- 동(모르면 null)
  item text not null check (item ~ '^[a-z0-9_]{1,20}$'),               -- 품목 id(불출 · 린넨 8품목 · 비품 — js/chatparse.js 사전)
  qty int not null check (qty between 0 and 99999),
  unit text check (unit is null or unit in ('장', '개', '병', '롤', '박스', '통', '세트', 'ea', 'pcs')),
  by_uid uuid not null,                                                -- 확정한 사람
  by_name text,
  by_dept text,
  writer_uid uuid,                                                     -- 수를 쓴 사람(글 쓴 사람)
  at timestamptz not null default now(),
  undone_at timestamptz,
  undone_by uuid
);
create index if not exists stock_counts_branch_at on public.stock_counts (branch_id, at desc);
create index if not exists stock_counts_msg on public.stock_counts (msg_id) where undone_at is null;
comment on table public.stock_counts is '채팅 재고 기록(0092, 결정 389). [확정]된 줄만. 쓰기 = stock_confirm · stock_undo만. 1년 보관';
revoke all on table public.stock_counts from public, anon, authenticated;
grant select on table public.stock_counts to authenticated, service_role;
alter table public.stock_counts enable row level security;
drop policy if exists "stock counts same branch" on public.stock_counts;
create policy "stock counts same branch" on public.stock_counts for select to authenticated
  using (branch_id = (select private.fb_branch()));

select private.audit_attach('public.stock_counts', '재고 기록', array['FO', 'HK', 'FM', 'MG'], null, '{}');
drop trigger if exists zz_biz_audit on public.stock_counts;
create trigger zz_biz_audit after insert or update on public.stock_counts for each row execute function private.biz_audit_row();

-- 3) 확정 · 되돌리기 · 목록 -------------------------------------------------------------------------
-- 확정할 수 있나(Q1 가): 개인 계정 + (글 쓴 본인 · 쓴 사람 부서의 부서장 · OWNER). 바꾸려면 이 함수 하나
create or replace function private.stock_can(c public.chat_msgs, me jsonb)
returns boolean language sql immutable as $f$
  select me is not null and me ->> 'kind' = 'personal' and (
    coalesce((me ->> 'owner')::boolean, false)
    or c.uid::text = me ->> 'uid'
    or (coalesce((me ->> 'head')::boolean, false) and me ->> 'code' = c.dept))
$f$;
revoke execute on function private.stock_can(public.chat_msgs, jsonb) from public, anon, authenticated;

create or replace function public.stock_confirm(p_msg bigint)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare me jsonb := private.notice_me(); c public.chat_msgs; p jsonb; w record; n int;
begin
  if me is null or me ->> 'kind' <> 'personal' then raise exception '재고 확정은 개인 계정으로 합니다' using errcode = '42501'; end if;
  select * into c from public.chat_msgs x where x.id = p_msg and x.branch_id = me ->> 'branch' and x.kind = 'user' and x.deleted_at is null for update;
  if not found then raise exception '없는 글입니다' using errcode = 'P0002'; end if;
  if not private.stock_can(c, me) then
    raise exception '이 재고는 글 쓴 사람 · 그 부서 부서장 · SYSTEM OWNER가 확정합니다' using errcode = '42501';
  end if;
  p := c.parse;
  if coalesce(p ->> 'kind', '') <> 'stock' then raise exception '재고 글이 아닙니다' using errcode = '22023'; end if;
  if (p ->> 'ask') = 'true' then raise exception '재고를 묻는 글은 확정하지 않습니다 — 답한 글에서 확정해 주세요' using errcode = '22023'; end if;
  if (p ->> 'need') = 'bld' then raise exception '동을 먼저 골라 주세요' using errcode = '22023'; end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(p -> 'lines', '[]'::jsonb)) e where e ? 'qty') then
    raise exception '수량이 없습니다 — [고치기]로 수를 넣어 주세요' using errcode = '22023';
  end if;
  select s.by_name, s.at into w from public.stock_counts s where s.msg_id = c.id and s.undone_at is null limit 1;
  if found then raise exception '이미 확정했습니다(% · %)', coalesce(w.by_name, ''), to_char(w.at at time zone 'Asia/Seoul', 'HH24:MI') using errcode = '23505'; end if;
  insert into public.stock_counts (branch_id, msg_id, b, item, qty, unit, by_uid, by_name, by_dept, writer_uid)
  select c.branch_id, c.id, p ->> 'b', e ->> 'id', (e ->> 'qty')::int, e ->> 'unit', (me ->> 'uid')::uuid, me ->> 'name', me ->> 'code', c.uid
    from jsonb_array_elements(p -> 'lines') e where e ? 'qty';
  get diagnostics n = row_count;
  return jsonb_build_object('msg', c.id, 'n', n, 'by', me ->> 'name', 'at', now());
end $f$;
revoke execute on function public.stock_confirm(bigint) from public, anon;
grant execute on function public.stock_confirm(bigint) to authenticated;

create or replace function public.stock_undo(p_msg bigint)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare me jsonb := private.notice_me(); c public.chat_msgs; n int;
begin
  if me is null or me ->> 'kind' <> 'personal' then raise exception '되돌리기는 개인 계정으로 합니다' using errcode = '42501'; end if;
  select * into c from public.chat_msgs x where x.id = p_msg and x.branch_id = me ->> 'branch';
  if not found then raise exception '없는 글입니다' using errcode = 'P0002'; end if;
  if not private.stock_can(c, me) then
    raise exception '이 재고 확정은 글 쓴 사람 · 그 부서 부서장 · SYSTEM OWNER가 되돌립니다' using errcode = '42501';
  end if;
  update public.stock_counts set undone_at = now(), undone_by = (me ->> 'uid')::uuid where msg_id = c.id and undone_at is null;
  get diagnostics n = row_count;
  if n = 0 then raise exception '확정된 재고가 없습니다' using errcode = 'P0002'; end if;
  return jsonb_build_object('msg', c.id, 'n', n);
end $f$;
revoke execute on function public.stock_undo(bigint) from public, anon;
grant execute on function public.stock_undo(bigint) to authenticated;

-- 보관함 「재고 기록」: 같은 지점 로그인 직원(Q4 가), 최대 1년. 되돌린 줄도 함께(화면이 줄을 긋는다)
create or replace function public.stock_list(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare br text := (select private.fb_branch()); a jsonb := private.ops_actor();
begin
  if a is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then raise exception '기간은 1년 안으로 골라 주세요' using errcode = '22023'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'msg', s.msg_id, 'b', s.b, 'item', s.item, 'qty', s.qty, 'unit', s.unit,
           'by', s.by_name, 'dept', s.by_dept, 'at', s.at, 'undone', s.undone_at is not null) order by s.at desc, s.id)
    from public.stock_counts s
   where s.branch_id = br and (s.at at time zone 'Asia/Seoul')::date between p_from and p_to), '[]'::jsonb);
end $f$;
revoke execute on function public.stock_list(date, date) from public, anon;
grant execute on function public.stock_list(date, date) to authenticated;

-- 확정 상태(채팅 결과 줄): 글 번호 → { by, at } (되돌리지 않은 것만)
create or replace function public.stock_status(p_ids bigint[])
returns jsonb language sql stable security definer set search_path = '' as $f$
  select coalesce(jsonb_object_agg(x.msg_id::text, jsonb_build_object('by', x.by_name, 'at', x.at)), '{}'::jsonb)
    from (select distinct on (s.msg_id) s.msg_id, s.by_name, s.at from public.stock_counts s
           where s.branch_id = (select private.fb_branch()) and s.undone_at is null and s.msg_id = any (coalesce(p_ids, '{}')) and cardinality(coalesce(p_ids, '{}')) <= 500
           order by s.msg_id, s.at) x
   where private.ops_actor() is not null
$f$;
revoke execute on function public.stock_status(bigint[]) from public, anon;
grant execute on function public.stock_status(bigint[]) to authenticated;

-- 4) 「확인 필요」에 재고 확정 대기 -------------------------------------------------------------------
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
    -- 재고 확정 대기(0092, 결정 389): 묻는 글은 빼고, 확정(되돌리지 않은 것)이 없는 재고 글. 고친 글(edit)도 확정 전이면 남는다
    --   [재고 아님] = 결과를 대화로 고침 → kind가 stock이 아니어서 빠짐. 몫 = 쓴 사람, 10분 뒤 그 부서 부서장(head_after)
    select jsonb_build_object('id', c.id, 'at', c.at, 'uid', c.uid, 'name', c.name, 'rooms', '[]'::jsonb, 'kind', 'stock',
             'why', case when c.parse ->> 'need' = 'bld' then 'bld' else 'stock' end, 'dept', c.dept,
             'head_after', c.at + make_interval(mins => m2)) x
      from public.chat_msgs c
     where c.branch_id = br and c.kind = 'user' and c.deleted_at is null and c.parse ->> 'kind' = 'stock' and coalesce(c.parse ->> 'ask', '') <> 'true'
       and c.at > now() - make_interval(hours => h)
       and not exists (select 1 from public.stock_counts s where s.msg_id = c.id and s.undone_at is null)
     limit 300) s), '[]'::jsonb);
end $f$;
revoke execute on function public.chat_need() from public, anon;
grant execute on function public.chat_need() to authenticated;

-- 5) 규칙이 못 읽은 재고 글도 AI로(0078 판 + 재고 낱말) -------------------------------------------------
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

-- 6) 1년 삭제에 재고 기록 더함(0075 판 + stock_counts) ----------------------------------------------------
create or replace function private.chat_purge()
returns void language plpgsql security definer set search_path = '' as $f$
declare n1 bigint; n2 bigint; n3 bigint; n4 bigint;
begin
  delete from public.chat_msgs where at < now() - interval '1 year';
  get diagnostics n1 = row_count;
  delete from public.chat_day where day < (now() at time zone 'Asia/Seoul')::date - 366;
  get diagnostics n2 = row_count;
  delete from private.chat_ai_calls where at < now() - interval '1 year';
  get diagnostics n3 = row_count;
  delete from public.stock_counts where at < now() - interval '1 year';
  get diagnostics n4 = row_count;
  insert into private.audit_purge_log (kind, n) values ('chat_msgs', n1), ('chat_day', n2), ('chat_ai_calls', n3), ('stock_counts', n4);
end $f$;
revoke execute on function private.chat_purge() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'stock_counts') then
    alter publication supabase_realtime add table public.stock_counts;
  end if;
end $$;
