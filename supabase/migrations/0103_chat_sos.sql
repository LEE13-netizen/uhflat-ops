-- 0103 긴급 알림 — 사람 위험 · 화재 · 가스 글은 호수가 없어도 근무 중 전 부서 + 부서장에게 바로(대표 결정 485 = 가, 2026-12-23)
-- 근거(CLAUDE.md 3단계 웹 푸시 줄 아래 "485"): 대표 원문 "485가". 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림.
-- Ops 판단(대표 결정 아님, 2026-12-23 Ops 11기): 받는 사람 · 묶음 · 한도 · 다시 알리기 · 공용 PIN 예외 — 아래 각 줄.
--
-- 만드는 것
--   1) private.chat_sos_kind(본문) → 'person' | 'fire' | null — 서버 판정(js/chatparse.js sos와 같은 정답표, tools/qa/chat-sos-same-test.js)
--      사람 = 다침 · 쓰러짐 · 의식 · 숨 · 자해 · 갇힘 · 침입 · 위협 · 폭행 · 감전 · 구급 · 119 / 화재 = 불 · 연기 · 탄내 · 가스 · 화재경보기. 둘 다면 fire.
--      빼는 것: "점검 끝 · 이상 없음 · 괜찮아졌 · 껐습니다 · 꺼졌 · 어제/아까 ~났던" · 사용법 물음 — 단 "다시 · 또 · 아직 · 계속"이 있으면 빼지 않음.
--      "~였어요 · ~했어요" 말끝은 빼지 않는다(진짜 신고 말끝: 쓰러지셨어요 · 불이 났어요 · 다치셨어요 · 갇히셨어요).
--   2) 판정 = 서버 또는 화면(규칙 · AI) 어느 한쪽이라도 sos면 울림. 어긋난 건은 chat_sos.srv_kind · scr_kind에 남는다(글 번호 · 종류만).
--   3) public.chat_sos: 긴급 한 건(첫 글 · 묶인 글 · 확인한 사람 · 끝 · 다시 알리기). 본문 없음. 같은 지점 로그인 직원 읽기(실시간).
--      묶음: 같은 방 · 같은 종류 10분, 또는 같은 사람 · 같은 종류 3분(한쪽에 호수가 없거나 호수가 같을 때만). 둘 다 호수 없는 다른 사람 글은 묶지 않음. 닫힌 건에는 묶지 않음.
--      첫 글에 호수가 없었는데 묶인 글이 호수를 알려 주면 위치를 채우고 "위치: 본관 1503" 알림을 한 번 더.
--      울리기에서 오류가 나도 글은 저장되고 보통 채팅 푸시(긴급 표시)로 나감, 오류는 private.chat_sos_err. 한 사람 제한은 개인 계정만.
--   4) 받는 사람 = 근무 중 전 부서 + 모든 부서장 · 책임 매니저 · OWNER + 근무 중 0명인 부서는 그 부서 활성 전원 + 글에서 부른 사람. 동 구분 없음 · 쓴 사람 · 비활성 제외.
--   5) 푸시 = 종류 · 위치만("긴급 — 사람이 다침 · 갇힘 · 본관 1503 · 확인", 호수 없으면 "○○에게 전화" — 낸 사람이 위치를 가장 빨리 앎). 글 본문 · 손님 정보 없음. 누르면 그 글.
--      아무도 [확인했습니다]를 안 누르면 ring1u(3분) · ring2u(6분)에 다시 울림. 한 사람 10분 5건(sos_user_min · sos_user_max)을 넘으면 화면 띠만.
--      지점 하루 sos_day_warn(10)건째에 OWNER에게 "잘못 울림이 많음" 1번. 지점 하루 한도는 두지 않음(진짜가 조용해지지 않게).
--   6) chat_sos_ack · chat_sos_end('end' | 'false') · chat_sos_reopen([다시 알리기]) · chat_sos_list — 개인 · 공용 PIN 모두. 끝 · 다시 알리기는 받은 사람에게 1번 더.
--   7) chat_send: 공용 PIN 계정은 긴급 글(서버 또는 화면 sos)만 보낼 수 있음(그 밖은 지금처럼 읽기만). 긴급 글은 서약 확인으로 막지 않음.
--      chat_parse_ok: sos 칸(바깥 · 여러 건 안)을 남김.
--   8) chat-ai가 늦게 sos를 넣으면(parse_src 'ai') 같은 길로.
--   10) 휴대폰 알림 켠 직원(대표 결정 487 = 가): push_coverage() — OWNER 전체 · 부서장 자기 부서, 이름과 켬/안 켬만.
--   9) [긴급] 단추(대표 결정 486 = 가, 같은 PR): chat_sos_send(종류, 글, 보내기 번호) — 본문 판정 없이 울림(src 'button'), 글이 없으면 "긴급 — 사람 · 위치 확인 중".
--      AI로 위험 글을 한 번 더 보는 것은 하지 않음(결정 356 그대로).
-- 그대로인 것: 시설 업무 만들기(호수가 있을 때만 — 화면 규칙) · 다른 채팅 푸시 · 표 권한. 긴급 글은 일반 채팅 푸시를 따로 보내지 않음(같은 사람에게 두 번 울리지 않게).
-- 되돌리기: supabase/rollback/0103_chat_sos.down.sql(chat_after_insert · chat_send · chat_parse_ok를 앞 판으로, chat_sos 표는 남김).

-- 0) 설정 기본값(chat_cfg 한 곳) -----------------------------------------------------------
insert into private.chat_cfg (k, v) values ('sos_user_min', '10'), ('sos_user_max', '5'), ('sos_day_warn', '10'),
  ('sos_group_room', '10'), ('sos_group_user', '3')
on conflict (k) do nothing;

-- 1) 서버 판정 ------------------------------------------------------------------------------
create or replace function private.chat_sos_kind(p_body text)
returns text language plpgsql immutable set search_path = '' as $f$
declare b text := lower(coalesce(p_body, '')); f boolean; p boolean;
begin
  if b = '' then return null; end if;
  f := b ~ '(불이 ?(났|나(요|서|는|고|$)|붙)|불 ?났|불이야|불 ?붙|불길|불 ?타|불꽃(?! ?놀이)|화재(?! ?(보험|훈련|예방|안전 ?교육))|연기(가|도)? ?(나(요|서|는|고|네|와|옵|$|[ .!?~])|자욱|많|차|냄새|보여|보이|올라|피어|퍼져|가득)|탄 ?내|타는 ?냄새|그을|(방|복도|실내|객실|거실)[^.!?]{0,6}뿌(예|옇)|가스 ?(냄새|누출|새|샘|샌|소리)|경보기(가)? ?(울|작동)|스파크|스프링클러|소화기 ?(써|썼|사용했|뿌)|\mfire\M(?! ?(extinguisher|exit|escape|drill|insurance))|smoke|spark|burning smell|gas (leak|smell)|smells? (of |like )?gas)'
       or b ~ '^[^가-힣a-z]*((본관|신관) ?)?([0-9]+ ?(층|호)? ?)?(복도|계단|방|객실)?(에서|에)? ?연기[ !.~?]*$';   -- "4층 연기"처럼 짧은 말(Ops 11기 3)
  -- 담배 연기는 불이 아님(단 "불이 · 화재 · fire"가 함께 있으면 울림)
  if f and b ~ '(담배|흡연|cigarette|smoking|vape)' and b !~ '(불이|불 ?났|불 ?붙|불길|불꽃|화재|\mfire\M)' then f := false; end if;
  p := b ~ '(다쳤|다치셨|다침|다친 ?(분|사람|손님|직원)|부상|피가 ?(나|많이)|피(를)? ?흘리|출혈|쓰러|기절|실신|의식(이)? ?(없|잃)|숨(을)? ?(안|못) ?(쉬|쉼)|호흡(이)? ?(곤란|없|이상)|안 ?일어나(세요|셔|요|신|시)|깨워도|반응(이)? ?(없|안)|(머리|얼굴|사람|손님)[^.!?]{0,8}부딪|부딪히셨|계단에서 ?(굴|구르|넘어|떨어)|(엘리베이터|엘베|승강기)[^.!?]{0,15}(사람|갇)|안에 사람 ?(있|갇)|(모르는|낯선) ?사람[^.!?]{0,12}(들어|있)|칼(을)? ?(들|휘두)|흉기|며칠째|비상 ?벨|자해|자살|갇혔|갇히|갇혀|갇힘|침입|위협|폭행|감전|구급(차|대)|(^|[^0-9])119([^0-9호동]|$)|injur|hurt|bleed|unconscious|faint|collaps|not breathing|can''?t breathe|trapped|stuck (in|inside) (the |an? )?(elevator|lift|room|bathroom|toilet)|fell (down|over)|has fallen|intruder|self.?harm|suicide|assault|ambulance|electric shock)';
  if not (f or p) then return null; end if;
  if b !~ '(다시|또 |또$|아직|계속|again|still)'
     and b ~ '(점검 ?(끝|완료|했|함|예정|일정)|소방 ?(점검|훈련)|이상 ?(없|무)|괜찮아(졌|짐|지셨)|(지금은|이제는?|현재는?) ?(괜찮|이상 ?없|정상|안 ?나)|껐(습니다|어요|음)|꺼졌|(어제|아까|지난번|지난 ?주|며칠 ?전)[^.!?]{0,15}(났던|었던|였던|했던|있었)|사용법|하는 ?법|방법(이|은)? ?(뭐|어떻게|알려))' then
    return null;
  end if;
  return case when f then 'fire' else 'person' end;
end $f$;
revoke execute on function private.chat_sos_kind(text) from public, anon;
grant execute on function private.chat_sos_kind(text) to authenticated, service_role;   -- 화면 · 서버 함수가 정답표 비교에 씀(본문을 받아 종류만 돌려줌)

-- 2) 표 ------------------------------------------------------------------------------------
create table if not exists public.chat_sos (
  id bigint generated always as identity primary key,
  branch_id text not null references public.branches(id),
  msg_id bigint not null unique references public.chat_msgs(id) on delete cascade,
  kind text not null check (kind in ('person', 'fire')),
  srv_kind text check (srv_kind in ('person', 'fire')),        -- 서버 판정(없으면 null)
  scr_kind text check (scr_kind in ('person', 'fire')),        -- 화면 · AI 판정(없으면 null) — 둘이 다르면 어긋남
  src text not null check (src in ('server', 'screen', 'both', 'ai', 'button')),   -- button = [긴급] 단추(결정 486)
  rid text,                                                     -- 첫 호수(객실 id), 없으면 null
  by_uid uuid, by_name text,
  at timestamptz not null default now(),
  armed_at timestamptz not null default now(),                  -- 다시 울림 기준(처음 · [다시 알리기])
  msgs bigint[] not null default '{}',                          -- 묶인 뒤 글
  acks jsonb not null default '[]',                             -- [{uid, name, at}]
  ended_at timestamptz, ended_by uuid, ended_name text,
  end_why text check (end_why in ('end', 'false')),
  reopened jsonb not null default '[]',                         -- [다시 알리기] [{uid, name, at}]
  ring int not null default 0,
  pushes int not null default 0,
  limited boolean not null default false                        -- 한 사람 제한에 걸려 푸시 없이 화면만
);
create index if not exists chat_sos_open on public.chat_sos (branch_id, at desc);
alter table public.chat_sos enable row level security;
revoke all on table public.chat_sos from public, anon, authenticated;
grant select on table public.chat_sos to authenticated;
drop policy if exists "chat sos same branch" on public.chat_sos;
create policy "chat sos same branch" on public.chat_sos for select to authenticated
  using (branch_id = (select private.fb_branch()));
comment on table public.chat_sos is '긴급 알림(0103, 결정 485). 글 본문 없음. 함수로만 씀';
-- 울리기 오류 기록(글 번호 · 오류 코드 · 오류 글만, 본문 없음). 직원 접근 없음
create table if not exists private.chat_sos_err (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  msg_id bigint, state text, err text
);
revoke all on table private.chat_sos_err from public, anon, authenticated;

-- 3) 받는 사람 ------------------------------------------------------------------------------
create or replace function private.chat_sos_targets(p_branch text, p_except uuid, p_extra uuid[])
returns uuid[] language sql stable security definer set search_path = '' as $f$
  with duty as (select d.uid, d.dept from private.chat_on_duty(p_branch) d),
  staff as (select p.user_id, dp.code, p.role::text as role, coalesce(p.lead, false) as lead
              from public.profiles p left join public.departments dp on dp.id = p.dept_id
             where p.branch_id = p_branch and p.active)
  select coalesce(array_agg(distinct x), '{}') from (
    select uid as x from duty
    union select s.user_id from staff s where s.role in ('dept_admin', 'super_admin') or s.lead
    union select s.user_id from staff s where s.code is not null and not exists (select 1 from duty d where d.dept = s.code)
    union select e from unnest(coalesce(p_extra, '{}')) e
  ) t
  where x is not null and x is distinct from p_except
    and exists (select 1 from staff s where s.user_id = t.x)
$f$;
revoke execute on function private.chat_sos_targets(text, uuid, uuid[]) from public, anon, authenticated, service_role;

create or replace function private.chat_sos_place(p_rid text)
returns text language sql immutable set search_path = '' as $f$
  select case when coalesce(p_rid, '') = '' then '위치는 글 확인'
              else case split_part(p_rid, '-', 1) when 'main' then '본관' when 'annex' then '신관' else split_part(p_rid, '-', 1) end
                   || ' ' || split_part(p_rid, '-', 2) end
$f$;
revoke execute on function private.chat_sos_place(text) from public, anon, authenticated;

-- 푸시 한 번(본문 없음). p_tag = '' · '위치'(나중에 호수가 옴) · '다시 알림' · '응답 없음 n분' · '상황 끝' · '잘못 울림'
create or replace function private.chat_sos_push(s public.chat_sos, p_tag text)
returns void language plpgsql security definer set search_path = '' as $f$
declare u uuid[]; m public.chat_msgs; lbl text;
begin
  select * into m from public.chat_msgs where id = s.msg_id;
  u := private.chat_sos_targets(s.branch_id, s.by_uid, coalesce(m.mention_uids, '{}'));
  if cardinality(u) = 0 then return; end if;
  lbl := case s.kind when 'person' then '사람이 다침 · 갇힘' else '불 · 연기 · 가스' end;   -- [긴급] 단추와 같은 말(원칙 6)
  perform private.chat_out_put('push-send', s.msg_id, jsonb_build_object('act', 'send', 'branch', s.branch_id, 'uids', to_jsonb(u), 'kind', 'sos',
    'ref', s.msg_id::text,
    'title', case when p_tag in ('상황 끝', '잘못 울림') then p_tag || ' — ' || lbl || ' · ' || case when s.rid is null and coalesce(s.by_name, '') <> '' then s.by_name || '에게 전화' else private.chat_sos_place(s.rid) end
                  when p_tag = '위치' then '긴급 — ' || lbl || ' · 위치: ' || private.chat_sos_place(s.rid)
                  else '긴급 — ' || lbl || ' · ' || case when s.rid is null and coalesce(s.by_name, '') <> '' then s.by_name || '에게 전화' else private.chat_sos_place(s.rid) end || ' · ' || case when p_tag <> '' then p_tag else '확인' end end,
    'body', '', 'url', '?chat=' || s.msg_id, 'tag', 'sos-' || s.id, 'urgent', p_tag not in ('상황 끝', '잘못 울림')));
  update public.chat_sos set pushes = pushes + 1 where id = s.id;
end $f$;
revoke execute on function private.chat_sos_push(public.chat_sos, text) from public, anon, authenticated, service_role;

-- 4) 울리기(새 글 · AI 늦은 판정) -------------------------------------------------------------
create or replace function private.chat_sos_raise(m public.chat_msgs, p_srv text, p_scr text, p_src text)
returns void language plpgsql security definer set search_path = '' as $f$
declare s public.chat_sos; k text; v_rid text; n int; owners uuid[];
  gr int := private.chat_cfg_n('sos_group_room', 10); gu int := private.chat_cfg_n('sos_group_user', 3);
  um int := private.chat_cfg_n('sos_user_min', 10); ux int := private.chat_cfg_n('sos_user_max', 5); dw int := private.chat_cfg_n('sos_day_warn', 10);
begin
  k := case when 'fire' in (p_srv, p_scr) then 'fire' else coalesce(p_srv, p_scr) end;
  if k is null or m.kind <> 'user' or m.deleted_at is not null then return; end if;
  if exists (select 1 from public.chat_sos x where x.msg_id = m.id or m.id = any(x.msgs)) then return; end if;   -- 같은 글은 한 번만
  v_rid := case when cardinality(m.rooms) > 0 then m.rooms[1] end;
  -- 묶음(놓치지 않는 쪽): 같은 방 · 같은 종류 gr분, 또는 같은 사람 · 같은 종류 gu분. 닫힌 건에는 묶지 않음
  select * into s from public.chat_sos x
   where x.branch_id = m.branch_id and x.kind = k and x.ended_at is null
     and ((v_rid is not null and x.rid = v_rid and x.at > m.at - make_interval(mins => gr))
          or (m.uid is not null and x.by_uid = m.uid and x.at > m.at - make_interval(mins => gu)
              and (x.rid is null or v_rid is null or x.rid = v_rid)))   -- 같은 사람이라도 다른 방이면 따로 울림(Ops 11기 1)
   order by x.at desc limit 1;
  if found then
    if s.rid is null and v_rid is not null then   -- [긴급] 단추 → 나중에 호수: 위치를 채우고 위치 알림 한 번 더
      update public.chat_sos set msgs = msgs || m.id, rid = v_rid where id = s.id returning * into s;
      if not s.limited then perform private.chat_sos_push(s, '위치'); end if;
    else
      update public.chat_sos set msgs = msgs || m.id where id = s.id;
    end if;
    return;
  end if;
  -- 한 사람 제한은 개인 계정만(공용 PIN 계정은 여러 사람이 씀 — Ops 11기 4)
  select count(*) into n from public.chat_sos x where m.uid is not null and x.by_uid = m.uid and x.at > now() - make_interval(mins => um)
     and exists (select 1 from public.profiles pr where pr.user_id = m.uid);
  insert into public.chat_sos (branch_id, msg_id, kind, srv_kind, scr_kind, src, rid, by_uid, by_name, limited)
  values (m.branch_id, m.id, k, p_srv, p_scr, p_src, v_rid, m.uid, m.name, n >= ux)
  returning * into s;
  if not s.limited then perform private.chat_sos_push(s, ''); end if;
  -- 지점 하루 dw건째: OWNER에게 1번
  select count(*) into n from public.chat_sos x where x.branch_id = m.branch_id
     and x.at >= ((now() at time zone 'Asia/Seoul')::date::timestamp at time zone 'Asia/Seoul');
  if n = dw then
    select coalesce(array_agg(p.user_id), '{}') into owners from public.profiles p where p.branch_id = m.branch_id and p.active and p.role::text = 'super_admin';
    if cardinality(owners) > 0 then
      perform private.chat_out_put('push-send', m.id, jsonb_build_object('act', 'send', 'branch', m.branch_id, 'uids', to_jsonb(owners), 'kind', 'sos_warn',
        'ref', m.id::text, 'title', '오늘 긴급 알림 ' || n || '건 — 잘못 울림이 많은지 확인', 'body', '', 'url', '?chat=' || m.id, 'tag', 'sos-warn', 'urgent', false));
    end if;
  end if;
end $f$;
revoke execute on function private.chat_sos_raise(public.chat_msgs, text, text, text) from public, anon, authenticated, service_role;

-- 5) 해석 모양 거르기: sos 칸을 남김(0088 + sos) ----------------------------------------------------
create or replace function private.chat_parse_ok(p jsonb)
returns jsonb language sql immutable set search_path = '' as $f$
  select case when r is null and sos is not null then jsonb_build_object('kind', 'none', 'sos', sos)
              when r is not null and sos is not null then r || jsonb_build_object('sos', sos)
              else r end
  from (select
    case
      when p is null or jsonb_typeof(p) <> 'object' then null
      when p ->> 'kind' = 'multi' then (
        select case when count(*) = 0 then null
                    else jsonb_strip_nulls(jsonb_build_object('kind', 'multi', 'list', jsonb_agg(x.v order by x.i),
                           'urgent', case when (p ->> 'urgent') = 'true' then true end)) end
          from (select private.chat_parse_one(e)
                       || case when (e ->> 'sos') in ('person', 'fire') then jsonb_build_object('sos', e ->> 'sos') else '{}'::jsonb end v, i
                  from jsonb_array_elements(case when jsonb_typeof(p -> 'list') = 'array' then p -> 'list' else '[]'::jsonb end) with ordinality t(e, i)
                 where i <= 10) x
         where x.v is not null and x.v ->> 'kind' in ('deliv', 'defect', 'lost', 'clean', 'hand', 'none'))
      else private.chat_parse_one(p)
    end as r,
    case when jsonb_typeof(p) = 'object' and (p ->> 'sos') in ('person', 'fire') then p ->> 'sos' end as sos) q
$f$;

-- 6) 새 글 트리거(0092 + 긴급) ---------------------------------------------------------------------
create or replace function private.chat_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare u uuid[]; urg boolean; plain boolean; ks text; kc text;
begin
  if new.kind <> 'user' then return null; end if;
  ks := private.chat_sos_kind(new.body);
  kc := case when (new.parse ->> 'sos') in ('person', 'fire') then new.parse ->> 'sos' end;
  if ks is not null or kc is not null then
    begin   -- 울리기에서 오류가 나도 글은 남기고 보통 채팅 푸시(긴급 표시)로라도 보냄. 오류는 chat_sos_err에(Ops 11기 2)
      perform private.chat_sos_raise(new, case when new.parse ->> 'btn' = 'true' then null else ks end, kc,
        case when new.parse ->> 'btn' = 'true' then 'button' when ks is not null and kc is not null then 'both' when ks is not null then 'server' else 'screen' end);
    exception when others then
      insert into private.chat_sos_err (msg_id, state, err) values (new.id, sqlstate, left(sqlerrm, 300));
      begin   -- 받는 사람은 긴급과 같게, 그것도 안 되면 보통 채팅 받는 사람
        u := private.chat_sos_targets(new.branch_id, new.uid, coalesce(new.mention_uids, '{}'));
      exception when others then
        u := private.chat_targets(new);
      end;
      if cardinality(u) > 0 then
        perform private.chat_out_put('push-send', new.id, jsonb_build_object('act', 'send', 'branch', new.branch_id, 'uids', to_jsonb(u), 'kind', 'chat',
          'ref', new.id::text, 'title', '긴급 — ' || coalesce(new.name, ''), 'body', '', 'url', '?chat=' || new.id, 'tag', 'chat-' || new.id, 'urgent', true));
      end if;
    end;
  else
    u := private.chat_targets(new);
    urg := new.body ~* '(긴급|급해요|급합니다|urgent|asap)';
    if cardinality(u) > 0 then
      perform private.chat_out_put('push-send', new.id, jsonb_build_object('act', 'send', 'branch', new.branch_id, 'uids', to_jsonb(u), 'kind', 'chat',
        'ref', new.id::text, 'title', coalesce(new.name, '') || case when cardinality(new.rooms) > 0 then ' · ' || array_to_string(array(select split_part(r, '-', 2) from unnest(new.rooms) r), ' ') else '' end,
        'body', left(new.body, 80), 'url', '?chat=' || new.id, 'tag', 'chat-' || new.id, 'urgent', urg));
    end if;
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

-- AI가 늦게 sos를 넣음(chat-ai writeBack, parse_src 'ai')
create or replace function private.chat_after_parse()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare kc text;
begin
  if new.kind <> 'user' or new.parse_src is distinct from 'ai' then return null; end if;
  kc := coalesce(case when (new.parse ->> 'sos') in ('person', 'fire') then new.parse ->> 'sos' end,
                 (select e ->> 'sos' from jsonb_array_elements(case when jsonb_typeof(new.parse -> 'list') = 'array' then new.parse -> 'list' else '[]'::jsonb end) e
                   where (e ->> 'sos') in ('person', 'fire') order by (e ->> 'sos') = 'fire' desc limit 1));
  if kc is not null and (old.parse is null or old.parse ->> 'sos' is distinct from kc) then
    begin
      perform private.chat_sos_raise(new, private.chat_sos_kind(new.body), kc, 'ai');
    exception when others then
      insert into private.chat_sos_err (msg_id, state, err) values (new.id, sqlstate, left(sqlerrm, 300));
    end;
  end if;
  return null;
end $f$;
revoke execute on function private.chat_after_parse() from public, anon, authenticated, service_role;
drop trigger if exists chat_sos_ai on public.chat_msgs;
create trigger chat_sos_ai after update of parse on public.chat_msgs for each row execute function private.chat_after_parse();

-- 7) 글 보내기(0075 + 공용 PIN은 긴급 글만) ------------------------------------------------------
create or replace function public.chat_send(p_body text, p_client_id text, p_mentions uuid[] default '{}', p_reply bigint default null, p_parse jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor(); me uuid := auth.uid(); br text; b text; rr text[]; mu uuid[]; r record; pz jsonb; sos boolean; nm text;
begin
  if a is null or me is null then raise exception '로그인한 직원만 보낼 수 있습니다' using errcode = '42501'; end if;
  b := btrim(coalesce(p_body, ''));
  pz := private.chat_parse_ok(p_parse);
  sos := private.chat_sos_kind(b) is not null or coalesce((pz ->> 'sos') in ('person', 'fire'), false);   -- null이 섞이면 거절이 빠지므로 coalesce
  if a ->> 'kind' <> 'personal' and not sos then
    raise exception '공용 계정은 업무 채팅을 읽기만 합니다. 개인 계정으로 보내 주세요' using errcode = '42501';
  end if;
  if not sos and not private.pledge_ok(private.pledge_cur()) then   -- 긴급 글은 서약 확인으로 막지 않음(0103)
    raise exception '서약 동의 뒤에 보낼 수 있습니다' using errcode = '42501';
  end if;
  if a ->> 'kind' = 'personal' then
    select pr.branch_id into br from public.profiles pr where pr.user_id = me and pr.active;
    nm := a ->> 'name';
  else
    br := private.fb_branch();
    nm := coalesce(a ->> 'name', case a ->> 'dept' when 'FO' then '프론트' when 'HK' then '키핑' when 'FM' then '시설' else '관리' end || ' 공용');
  end if;
  if br is null then raise exception '지점을 알 수 없는 계정입니다' using errcode = '42501'; end if;
  if b = '' then raise exception '빈 글은 보낼 수 없습니다' using errcode = '23514'; end if;
  if length(b) > 2000 then raise exception '글은 2,000자까지입니다' using errcode = '23514'; end if;
  if p_client_id is null or p_client_id !~ '^[A-Za-z0-9_-]{8,40}$' then
    raise exception '보내기 번호가 맞지 않습니다' using errcode = '23514';
  end if;
  select m.id, m.at, m.rooms, m.bld into r from public.chat_msgs m where m.branch_id = br and m.uid = me and m.client_id = p_client_id;
  if found then return jsonb_build_object('id', r.id, 'at', r.at, 'dup', true, 'rooms', to_jsonb(r.rooms), 'bld', r.bld); end if;
  if p_reply is not null and not exists (select 1 from public.chat_msgs x where x.id = p_reply and x.branch_id = br) then
    raise exception '답장할 글이 없습니다' using errcode = '23514';
  end if;

  rr := private.chat_rooms(br, b);
  select coalesce(array_agg(distinct pr.user_id), '{}') into mu from public.profiles pr
   where pr.branch_id = br and pr.active and pr.user_id <> me
     and (pr.user_id = any(coalesce(p_mentions, '{}'))
          or position('@' || pr.name in b) > 0);
  insert into public.chat_msgs (branch_id, uid, name, dept, kind, body, rooms, bld, mention_uids, mention_depts, client_id, reply_to, parse, parse_src)
  values (br, me, nm, a ->> 'dept', 'user', b, rr, private.chat_bld(rr, me), mu, private.chat_depts(b), p_client_id, p_reply,
          pz, case when pz is not null then 'rule' end)
  on conflict (branch_id, uid, client_id) where client_id is not null do nothing
  returning id, at, rooms, bld into r;
  if r.id is null then
    select m.id, m.at, m.rooms, m.bld into r from public.chat_msgs m where m.branch_id = br and m.uid = me and m.client_id = p_client_id;
    return jsonb_build_object('id', r.id, 'at', r.at, 'dup', true, 'rooms', to_jsonb(r.rooms), 'bld', r.bld);
  end if;
  return jsonb_build_object('id', r.id, 'at', r.at, 'dup', false, 'rooms', to_jsonb(r.rooms), 'bld', r.bld, 'sos', sos);
end $f$;
revoke execute on function public.chat_send(text, text, uuid[], bigint, jsonb) from public, anon;
grant execute on function public.chat_send(text, text, uuid[], bigint, jsonb) to authenticated;

-- 7-1) [긴급] 단추(대표 결정 486 = 가): 고른 종류로 본문 판정 없이 울림. 글이 없어도 됨. 이미 로그인한 활성 계정(공용 PIN 포함)만
create or replace function public.chat_sos_send(p_kind text, p_body text, p_client_id text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); me uuid := auth.uid(); br text := private.fb_branch(); b text; rr text[]; r record; nm text;
begin
  if a is null or me is null or br is null then raise exception '로그인한 직원만 보낼 수 있습니다' using errcode = '42501'; end if;
  if p_kind not in ('person', 'fire') then raise exception '긴급 종류가 맞지 않습니다' using errcode = '22023'; end if;
  if p_client_id is null or p_client_id !~ '^[A-Za-z0-9_-]{8,40}$' then raise exception '보내기 번호가 맞지 않습니다' using errcode = '23514'; end if;
  select m.id, m.at into r from public.chat_msgs m where m.branch_id = br and m.uid = me and m.client_id = p_client_id;
  if found then return jsonb_build_object('id', r.id, 'at', r.at, 'dup', true, 'sos', true); end if;
  b := left(btrim(coalesce(p_body, '')), 2000);
  if b = '' then b := '긴급 — ' || case p_kind when 'person' then '사람' else '불 · 가스' end || ' · 위치 확인 중'; end if;
  nm := coalesce(a ->> 'name', case a ->> 'dept' when 'FO' then '프론트' when 'HK' then '키핑' when 'FM' then '시설' else '관리' end || ' 공용');
  rr := private.chat_rooms(br, b);
  insert into public.chat_msgs (branch_id, uid, name, dept, kind, body, rooms, bld, mention_depts, client_id, parse, parse_src)
  values (br, me, nm, a ->> 'dept', 'user', b, rr, private.chat_bld(rr, me), private.chat_depts(b), p_client_id,
          jsonb_build_object('kind', 'none', 'sos', p_kind, 'btn', true), 'rule')
  on conflict (branch_id, uid, client_id) where client_id is not null do nothing
  returning id, at into r;
  if r.id is null then
    select m.id, m.at into r from public.chat_msgs m where m.branch_id = br and m.uid = me and m.client_id = p_client_id;
    return jsonb_build_object('id', r.id, 'at', r.at, 'dup', true, 'sos', true);
  end if;
  return jsonb_build_object('id', r.id, 'at', r.at, 'dup', false, 'sos', true,
    'sosId', (select x.id from public.chat_sos x where x.msg_id = r.id or r.id = any(x.msgs) limit 1),
    'limited', coalesce((select x.limited from public.chat_sos x where x.msg_id = r.id limit 1), false));   -- 한 사람 제한 → 화면이 "휴대폰 알림은 나가지 않았습니다 — 전화하세요"(Ops 11기 5)
end $f$;
revoke execute on function public.chat_sos_send(text, text, text) from public, anon;
grant execute on function public.chat_sos_send(text, text, text) to authenticated;

-- 8) 확인 · 끝 · 다시 알리기 · 목록(개인 · 공용 PIN 모두) ---------------------------------------------
create or replace function private.chat_sos_actor()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); br text := private.fb_branch();
begin
  if a is null or auth.uid() is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  return jsonb_build_object('uid', auth.uid(), 'branch', br,
    'name', coalesce(a ->> 'name', case a ->> 'dept' when 'FO' then '프론트' when 'HK' then '키핑' when 'FM' then '시설' else '관리' end || ' 공용'));
end $f$;
revoke execute on function private.chat_sos_actor() from public, anon;

create or replace function public.chat_sos_ack(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare c jsonb := private.chat_sos_actor(); s public.chat_sos;
begin
  select * into s from public.chat_sos where id = p_id and branch_id = c ->> 'branch' for update;
  if not found then raise exception '긴급 알림이 없습니다' using errcode = '23514'; end if;
  if not exists (select 1 from jsonb_array_elements(s.acks) e where e ->> 'uid' = c ->> 'uid') then
    update public.chat_sos set acks = acks || jsonb_build_array(jsonb_build_object('uid', c ->> 'uid', 'name', c ->> 'name', 'at', now()))
     where id = p_id returning * into s;
  end if;
  return to_jsonb(s);
end $f$;

create or replace function public.chat_sos_end(p_id bigint, p_why text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare c jsonb := private.chat_sos_actor(); s public.chat_sos;
begin
  if p_why not in ('end', 'false') then raise exception '끝낸 까닭이 맞지 않습니다' using errcode = '22023'; end if;
  select * into s from public.chat_sos where id = p_id and branch_id = c ->> 'branch' for update;
  if not found then raise exception '긴급 알림이 없습니다' using errcode = '23514'; end if;
  if s.ended_at is not null then return to_jsonb(s); end if;   -- 두 번 눌러도 알림은 한 번
  update public.chat_sos set ended_at = now(), ended_by = (c ->> 'uid')::uuid, ended_name = c ->> 'name', end_why = p_why, ring = 2
   where id = p_id returning * into s;
  perform private.chat_sos_push(s, case p_why when 'end' then '상황 끝' else '잘못 울림' end);
  return to_jsonb(s);
end $f$;

create or replace function public.chat_sos_reopen(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare c jsonb := private.chat_sos_actor(); s public.chat_sos;
begin
  select * into s from public.chat_sos where id = p_id and branch_id = c ->> 'branch' for update;
  if not found then raise exception '긴급 알림이 없습니다' using errcode = '23514'; end if;
  if s.ended_at is null then return to_jsonb(s); end if;
  update public.chat_sos set ended_at = null, ended_by = null, ended_name = null, end_why = null, ring = 0, armed_at = now(), acks = '[]',
         reopened = reopened || jsonb_build_array(jsonb_build_object('uid', c ->> 'uid', 'name', c ->> 'name', 'at', now(), 'was', s.end_why, 'by', s.ended_name))
   where id = p_id returning * into s;
  perform private.chat_sos_push(s, '다시 알림');
  return to_jsonb(s);
end $f$;

-- 화면용: 열린 것 + 6시간 안에 끝난 것(본문 없음 — 본문은 chat_msgs에서 같은 권한으로)
create or replace function public.chat_sos_list()
returns jsonb language sql stable security definer set search_path = '' as $f$
  select coalesce(jsonb_agg(to_jsonb(s) order by s.ended_at is not null, s.at desc), '[]'::jsonb)
    from public.chat_sos s
   where s.branch_id = private.fb_branch() and auth.uid() is not null
     and (s.ended_at is null or s.ended_at > now() - interval '6 hours')
     and s.at > now() - interval '2 days'
$f$;
revoke execute on function public.chat_sos_ack(bigint), public.chat_sos_end(bigint, text), public.chat_sos_reopen(bigint), public.chat_sos_list() from public, anon;
grant execute on function public.chat_sos_ack(bigint), public.chat_sos_end(bigint, text), public.chat_sos_reopen(bigint), public.chat_sos_list() to authenticated;

-- 8-1) 휴대폰 알림 켠 직원(대표 결정 487 = 가): OWNER = 전체, 부서장 = 자기 부서(키핑 부서장은 담당 동 — 담당 동이 비면 키핑 전체 + "담당 동 없음")
--   켬 = 최근 30일 안에 이 직원의 기기가 알림을 켠 상태(push_subs 꺼지지 않음 · seen_at 30일 안). 기기 정보 · 주소 · 키 없음. 개인 계정만(공용 PIN 없음)
create or replace function public.push_coverage()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); br text := private.fb_branch(); own boolean; dcode text; hb text; nohb boolean := false;
begin
  if a is null or a ->> 'kind' <> 'personal' or br is null then raise exception '개인 계정으로 들어와 주십시오' using errcode = '42501'; end if;
  own := coalesce((a ->> 'owner')::boolean, false);
  if not own and not coalesce((a ->> 'head')::boolean, false) then raise exception 'OWNER와 부서장만 볼 수 있습니다' using errcode = '42501'; end if;
  select dp.code, nullif(p.home_b, '') into dcode, hb from public.profiles p left join public.departments dp on dp.id = p.dept_id where p.user_id = auth.uid();
  if not own and dcode = 'HK' and hb is null then nohb := true; end if;
  return (
    with ppl as (
      select p.user_id, p.name, dp.code as dept, nullif(p.home_b, '') as b,
             exists (select 1 from public.push_subs s where s.uid = p.user_id and s.off_at is null and s.seen_at > now() - interval '30 days') as on_
        from public.profiles p left join public.departments dp on dp.id = p.dept_id
       where p.branch_id = br and p.active
         and (own or (dp.code = dcode and (dcode <> 'HK' or hb is null or coalesce(p.home_b, '') = hb)))
    )
    select jsonb_build_object('scope', case when own then 'all' else 'dept' end, 'dept', dcode, 'b', hb, 'noHomeB', nohb,
      'on', (select count(*) from ppl where on_), 'total', (select count(*) from ppl),
      'byDept', coalesce((select jsonb_agg(jsonb_build_object('dept', d.dept, 'on', d.n_on, 'total', d.n) order by d.dept)
                            from (select dept, count(*) filter (where on_) n_on, count(*) n from ppl group by dept) d), '[]'::jsonb),
      'people', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'dept', x.dept, 'b', x.b, 'on', x.on_) order by x.on_, x.dept, x.name) from ppl x), '[]'::jsonb))
  );
end $f$;
revoke execute on function public.push_coverage() from public, anon;
grant execute on function public.push_coverage() to authenticated;

-- 9) 다시 울림(아무도 확인 안 함): ring1u · ring2u(0075 긴급 값) -------------------------------------------
create or replace function private.chat_sos_tick()
returns int language plpgsql security definer set search_path = '' as $f$
declare s public.chat_sos; age int; n int := 0; t1 int := private.chat_cfg_n('ring1u', 3); t2 int := private.chat_cfg_n('ring2u', 6);
begin
  for s in select * from public.chat_sos where ended_at is null and ring < 2 and not limited and jsonb_array_length(acks) = 0
            and armed_at > now() - interval '1 day' order by id limit 100 loop
    age := floor(extract(epoch from (now() - s.armed_at)) / 60);
    if s.ring = 0 and age >= t1 and age < t2 then
      perform private.chat_sos_push(s, '다시 알림'); update public.chat_sos set ring = 1 where id = s.id; n := n + 1;
    elsif age >= t2 then
      perform private.chat_sos_push(s, '응답 없음 ' || age || '분'); update public.chat_sos set ring = 2 where id = s.id; n := n + 1;
    end if;
  end loop;
  return n;
end $f$;
revoke execute on function private.chat_sos_tick() from public, anon, authenticated, service_role;
do $d$ begin
  perform cron.unschedule('chat_sos_tick') where exists (select 1 from cron.job where jobname = 'chat_sos_tick');
  perform cron.schedule('chat_sos_tick', '* * * * *', 'select private.chat_sos_tick()');
end $d$;

-- 10) 감사 기록(0039) · 실시간 ----------------------------------------------------------------------
select private.audit_attach('public.chat_sos', '긴급 알림', array['FO', 'HK', 'FM', 'MG'], 'rid');
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_sos') then
    alter publication supabase_realtime add table public.chat_sos;
  end if;
end $$;
