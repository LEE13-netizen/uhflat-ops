-- 0088 업무 채팅: 한 글에 요청 여러 개 → 나눠서 각각 업무로(2026-12-19 대표 결정 350 = 가, 원문 "350 가")
--   질문 350(Ops 전달): "한 글에 요청이 여러 개면? 가(권장): 나눠서 각각 업무로 — 방 번호 기준으로 글을 나눔('1203 …, 1507 …, 1810 …' → 불출 2건 + 하자 1건),
--   결과 줄에 '이 글에서 3건: 1203 불출 · 1507 불출 · 1810 시설' + 건마다 [취소], AI 해석도 여러 건을 돌려주게, 지금 글 하나 = 연결 하나라 새 DB 규칙 1개 —
--   '가'면 시험 DB 진행 · PR 합치기 승인으로 기록, 운영 적용은 백업 · 적용 직전 알림. 한계: 방 번호 없이 '옆방도'처럼 쓰면 못 나눔 → '확인 필요' / 나: 첫 번째만 만들고 경고"
--
-- 바꾸는 것
-- 1) 해석 모양: kind "multi" = { kind:"multi", list:[한 건 모양 최대 10개], urgent? } — 한 건 모양은 지금 그대로(private.chat_parse_one = 0082 판 chat_parse_ok 본문).
--    한 건만 있는 글은 지금 모양 그대로(바뀌는 것 없음).
-- 2) 표 public.chat_links(글, 몇 번째 건, 모음, 기록 id, 다시 울림 단계) — 여러 건 글의 연결. 한 건 글은 지금처럼 chat_msgs.ref_col · ref_id(옛 연결도 그대로 읽힘).
--    읽기 = 같은 지점 로그인 직원(채팅과 같은 범위), 쓰기 = 함수만. 연결마다 감사 기록(0039)에 남는다.
-- 3) public.chat_link(글, 모음, 기록, 몇 번째 건 = null) — 건 번호가 없으면 지금과 같다. 있으면 그 건 종류와 모음이 맞을 때만, 건마다 한 번만, 그 건 몫 푸시 1번(0084: 열린 기록만).
-- 4) chat_ref_status · chat_ring_tick · chat_need가 건마다 본다(상태 · 다시 울림 10/20분 · 「확인 필요」).
-- 그대로: 기록(불출 · 시설 업무 · 분실물)은 보낸 사람 화면이 지금 저장 함수로 만든다(서버가 남의 이름으로 기록을 만드는 길 없음). 손님 정보 칸 없음.
-- 되돌리기: supabase/rollback/0088_work_chat_multi.down.sql. 시험: tools/qa/sql/0088-work-chat-multi-local-test.sql

-- 1) 해석 모양 ------------------------------------------------------------------------------------
create or replace function private.chat_parse_one(p jsonb)
returns jsonb language sql immutable set search_path = '' as $f$
  select case
    when p is null or jsonb_typeof(p) <> 'object' or coalesce(p ->> 'kind', '') not in ('deliv', 'defect', 'lost', 'hand', 'chat', 'clean', 'none') then null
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

create or replace function private.chat_parse_ok(p jsonb)
returns jsonb language sql immutable set search_path = '' as $f$
  select case
    when p is null or jsonb_typeof(p) <> 'object' then null
    when p ->> 'kind' = 'multi' then (
      select case when count(*) = 0 then null
                  else jsonb_strip_nulls(jsonb_build_object('kind', 'multi', 'list', jsonb_agg(x.v order by x.i),
                         'urgent', case when (p ->> 'urgent') = 'true' then true end)) end
        from (select private.chat_parse_one(e) v, i
                from jsonb_array_elements(case when jsonb_typeof(p -> 'list') = 'array' then p -> 'list' else '[]'::jsonb end) with ordinality t(e, i)
               where i <= 10) x
       where x.v is not null and x.v ->> 'kind' in ('deliv', 'defect', 'lost', 'clean', 'hand', 'none'))
    else private.chat_parse_one(p)
  end
$f$;

-- 2) 여러 건 연결 표 ---------------------------------------------------------------------------------
create table if not exists public.chat_links (
  msg_id bigint not null references public.chat_msgs(id) on delete cascade,
  idx smallint not null check (idx between 0 and 9),
  branch_id text not null references public.branches(id),
  col text not null check (col in ('deliveries', 'tasks', 'lostFound')),
  ref text not null,
  at timestamptz not null default now(),
  by_uid uuid,
  ring smallint not null default 0,
  primary key (msg_id, idx)
);
create index if not exists chat_links_open on public.chat_links (branch_id, at) where ring < 2;
revoke all on table public.chat_links from public, anon, authenticated;
grant select on table public.chat_links to authenticated, service_role;
alter table public.chat_links enable row level security;
drop policy if exists "chat links read" on public.chat_links;
create policy "chat links read" on public.chat_links for select to authenticated using (branch_id = (select private.fb_branch()));
comment on table public.chat_links is '업무 채팅 한 글 여러 건 연결(0088, 대표 결정 350 = 가) — 건마다 기록 하나. 한 건 글은 chat_msgs.ref_col · ref_id 그대로';

select private.audit_attach('public.chat_links', '채팅 건 연결', array['FO', 'HK', 'FM', 'MG'], null, '{}');
drop trigger if exists zz_biz_audit on public.chat_links;
create trigger zz_biz_audit after insert on public.chat_links for each row execute function private.biz_audit_row();   -- ring(다시 울림)만 바뀌는 것은 남기지 않음

do $$ begin
  alter publication supabase_realtime add table public.chat_links;
exception when undefined_object or duplicate_object then null; end $$;

-- 3) 연결 ------------------------------------------------------------------------------------------
drop function if exists public.chat_link(bigint, text, text);
create or replace function public.chat_link(p_id bigint, p_col text, p_ref text, p_idx smallint default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); me uuid := auth.uid(); br text; m public.chat_msgs; it jsonb; l public.chat_links;
  want constant jsonb := '{"deliv":"deliveries","defect":"tasks","lost":"lostFound"}';
begin
  if a is null or me is null or a ->> 'kind' <> 'personal' then raise exception '개인 계정만 연결할 수 있습니다' using errcode = '42501'; end if;
  select pr.branch_id into br from public.profiles pr where pr.user_id = me and pr.active;
  select * into m from public.chat_msgs x where x.id = p_id and x.branch_id = br for update;
  if not found or m.kind <> 'user' or m.deleted_at is not null then raise exception '없는 글입니다' using errcode = 'P0002'; end if;
  if p_col not in ('deliveries', 'tasks', 'lostFound') then raise exception '연결할 수 없는 기록입니다' using errcode = '22023'; end if;
  if not (m.uid = me or coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false)) then
    raise exception '글을 쓴 사람이나 부서장만 연결합니다' using errcode = '42501';
  end if;
  if not exists (select 1 from public.ops_docs d where d.col = p_col and d.id = p_ref and d.branch_id = br) then
    raise exception '그 기록을 찾을 수 없습니다' using errcode = 'P0002';
  end if;
  if p_idx is null then   -- 한 건 글(0076 그대로)
    if m.parse ->> 'kind' = 'multi' then raise exception '여러 건 글은 건 번호가 필요합니다' using errcode = '22023'; end if;
    if m.ref_id is not null then
      if m.ref_col = p_col and m.ref_id = p_ref then return jsonb_build_object('id', m.id, 'already', true); end if;
      raise exception '이미 다른 기록과 연결된 글입니다' using errcode = '23505';
    end if;
    update public.chat_msgs set ref_col = p_col, ref_id = p_ref where id = m.id returning * into m;
    perform private.chat_push_ref(m, false, '');
    return jsonb_build_object('id', m.id, 'already', false);
  end if;
  -- 여러 건 글: 그 건 종류와 모음이 맞아야 함
  if m.parse ->> 'kind' is distinct from 'multi' then raise exception '여러 건 글이 아닙니다' using errcode = '22023'; end if;
  it := m.parse -> 'list' -> p_idx::int;
  if it is null or (want ->> (it ->> 'kind')) is distinct from p_col then raise exception '그 건과 맞지 않는 기록입니다' using errcode = '22023'; end if;
  select * into l from public.chat_links x where x.msg_id = m.id and x.idx = p_idx;
  if found then
    if l.col = p_col and l.ref = p_ref then return jsonb_build_object('id', m.id, 'idx', p_idx, 'already', true); end if;
    raise exception '이 건은 이미 다른 기록과 연결됐습니다' using errcode = '23505';
  end if;
  insert into public.chat_links (msg_id, idx, branch_id, col, ref, by_uid) values (m.id, p_idx, br, p_col, p_ref, me);
  update public.chat_msgs set ring = ring where id = m.id;   -- 실시간: 다른 화면이 결과 줄을 다시 읽게(감사 기록에는 남지 않음 — 0076 조건)
  m.ref_col := p_col; m.ref_id := p_ref; m.parse := it || case when (m.parse ->> 'urgent') = 'true' then '{"urgent":true}'::jsonb else '{}'::jsonb end;   -- 글 전체 "급해요" = 건마다 긴급
  m.rooms := case when it ? 'rid' then array[it ->> 'rid'] else '{}'::text[] end;   -- 푸시 제목 = 그 건의 호수
  perform private.chat_push_ref(m, false, '');
  return jsonb_build_object('id', m.id, 'idx', p_idx, 'already', false);
end $f$;
revoke execute on function public.chat_link(bigint, text, text, smallint) from public, anon;
grant execute on function public.chat_link(bigint, text, text, smallint) to authenticated;

-- 4) 상태 · 다시 울림 · 확인 필요 -------------------------------------------------------------------------
create or replace function private.chat_ref_st(p_col text, d jsonb)
returns text language sql immutable set search_path = '' as $f$
  select case p_col
    when 'deliveries' then case when jsonb_typeof(d -> 'cancel') = 'object' then 'cancel' when jsonb_typeof(d -> 'fail') = 'object' then 'fail'
                                when jsonb_typeof(d -> 'done') = 'object' then 'done' when jsonb_typeof(d -> 'go') = 'object' then 'doing' else 'open' end
    when 'tasks' then case when d ->> 'status' in ('완료', '완료 대기') then 'done' when d ->> 'status' = '취소' then 'cancel'
                           when d ->> 'status' in ('진행 중', '보류') then 'doing' else 'open' end
    when 'lostFound' then case when jsonb_typeof(d -> 'seen') = 'object' then 'done' else 'open' end
  end
$f$;
revoke execute on function private.chat_ref_st(text, jsonb) from public, anon, authenticated;

create or replace function public.chat_ref_status(p_ids bigint[])
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare br text := (select private.fb_branch());
begin
  if private.ops_actor() is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  if cardinality(coalesce(p_ids, '{}')) > 500 then raise exception '한 번에 500개까지' using errcode = '22023'; end if;
  return coalesce((select jsonb_agg(r) from (
    select jsonb_build_object('id', c.id, 'col', c.ref_col, 'ref', c.ref_id, 'state', private.chat_ref_st(c.ref_col, d.data), 'gone', d.id is null) r
      from public.chat_msgs c left join public.ops_docs d on d.col = c.ref_col and d.id = c.ref_id and d.branch_id = c.branch_id
     where c.branch_id = br and c.id = any(p_ids) and c.ref_id is not null
    union all
    select jsonb_build_object('id', l.msg_id, 'idx', l.idx, 'col', l.col, 'ref', l.ref, 'state', private.chat_ref_st(l.col, d.data), 'gone', d.id is null)
      from public.chat_links l left join public.ops_docs d on d.col = l.col and d.id = l.ref and d.branch_id = l.branch_id
     where l.branch_id = br and l.msg_id = any(p_ids)) s), '[]'::jsonb);
end $f$;
revoke execute on function public.chat_ref_status(bigint[]) from public, anon;
grant execute on function public.chat_ref_status(bigint[]) to authenticated;

create or replace function private.chat_ring_tick()
returns int language plpgsql security definer set search_path = '' as $f$
declare r record; m public.chat_msgs; l public.chat_links; s jsonb; age int; urg boolean; t1 int; t2 int; n int := 0; ring int; top boolean;
begin
  -- 한 건 글(0076 그대로) + 여러 건 글의 건마다(0088)
  for r in
      select c as cm, null::public.chat_links as lk, c.id as oid from public.chat_msgs c
       where c.kind = 'user' and c.ref_id is not null and c.ref_col in ('deliveries', 'tasks') and c.ring < 2 and c.deleted_at is null
         and c.at > now() - interval '1 day'
      union all
      select c, x, c.id from public.chat_links x join public.chat_msgs c on c.id = x.msg_id
       where x.col in ('deliveries', 'tasks') and x.ring < 2 and c.deleted_at is null and x.at > now() - interval '1 day'
      order by 3 limit 300 loop
    m := r.cm; l := r.lk; top := coalesce((m.parse ->> 'urgent')::boolean, false);
    if l.msg_id is not null then
      m.ref_col := l.col; m.ref_id := l.ref; m.parse := m.parse -> 'list' -> l.idx::int;
      m.rooms := case when m.parse ? 'rid' then array[m.parse ->> 'rid'] else '{}'::text[] end;
      ring := l.ring;
    else ring := m.ring; end if;
    s := private.chat_ref_state(m.branch_id, m.ref_col, m.ref_id);
    if s is null or not coalesce((s ->> 'open')::boolean, false) then
      if l.msg_id is not null then update public.chat_links set ring = 2 where msg_id = l.msg_id and idx = l.idx;
      else update public.chat_msgs set ring = 2 where id = m.id; end if;
      continue;
    end if;
    urg := coalesce((s ->> 'urgent')::boolean, false) or coalesce((m.parse ->> 'urgent')::boolean, false) or top;
    t1 := case when urg then private.chat_cfg_n('ring1u', 3) else private.chat_cfg_n('ring1', 10) end;
    t2 := case when urg then private.chat_cfg_n('ring2u', 6) else private.chat_cfg_n('ring2', 20) end;
    age := floor(extract(epoch from (now() - coalesce(l.at, m.at))) / 60);
    if ring = 0 and age >= t1 and age < t2 then
      perform private.chat_push_ref(m, false, '다시 알림');
      if l.msg_id is not null then update public.chat_links set ring = 1 where msg_id = l.msg_id and idx = l.idx; else update public.chat_msgs set ring = 1 where id = m.id; end if;
      n := n + 1;
    elsif age >= t2 then
      perform private.chat_push_ref(m, true, '응답 없음 ' || age || '분');
      if l.msg_id is not null then update public.chat_links set ring = 2 where msg_id = l.msg_id and idx = l.idx; else update public.chat_msgs set ring = 2 where id = m.id; end if;
      n := n + 1;
    end if;
  end loop;
  return n;
end $f$;
revoke execute on function private.chat_ring_tick() from public, anon, authenticated, service_role;

create or replace function public.chat_need()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare br text := (select private.fb_branch()); a jsonb := private.ops_actor();
  m1 int := private.chat_cfg_n('need_min', 3); m2 int := private.chat_cfg_n('need_head_min', 10); h int := private.chat_cfg_n('need_hours', 12);
begin
  if a is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by x ->> 'at') from (
    -- 한 건 글(0076 그대로)
    select jsonb_build_object('id', c.id, 'at', c.at, 'uid', c.uid, 'name', c.name, 'rooms', to_jsonb(c.rooms), 'kind', c.parse ->> 'kind',
             'why', case c.parse ->> 'need' when 'room' then 'noroom' when 'bld' then 'bld' when 'check' then 'check'
                         else case when c.parse ->> 'kind' in ('deliv', 'defect', 'lost') then 'unlinked' else 'unknown' end end,
             'dept', case c.parse ->> 'kind' when 'deliv' then 'HK' when 'defect' then 'FM' when 'lost' then 'FO' end,
             'head_after', c.at + make_interval(mins => m2)) x
      from public.chat_msgs c
     where c.branch_id = br and c.kind = 'user' and c.deleted_at is null and c.ref_id is null and coalesce(c.parse ->> 'kind', '') <> 'multi'
       and c.at > now() - make_interval(hours => h) and coalesce(c.parse_src, '') <> 'edit'
       and (   (c.parse ->> 'kind' in ('deliv', 'defect', 'lost') and c.at < now() - make_interval(mins => m1))
            or  c.parse ->> 'need' in ('room', 'bld', 'check')
            or (c.parse_src = 'ai' and c.parse ->> 'kind' = 'none' and cardinality(c.rooms) > 0))
    union all
    -- 여러 건 글(0088): 건마다 — 연결 안 된 건(3분 지남) · 호수 없음 · 동 고르기 · 확인 필요. idx = 몇 번째 건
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
     limit 300) s), '[]'::jsonb);
end $f$;
revoke execute on function public.chat_need() from public, anon;
grant execute on function public.chat_need() to authenticated;
