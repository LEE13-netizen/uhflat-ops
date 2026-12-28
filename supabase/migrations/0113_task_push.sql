-- 0113 다른 부서에 맡긴 일의 휴대폰 알림 — 대표 결정 572 = 가(2026-12-28, 원문 "권장안으로"): 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림
-- 새 함수 3개 + ops_docs 트리거 2개만. 표 · 권한 · 기존 함수 · 서버 함수 push-send · 알림 키는 그대로. 보내는 길은 채팅 푸시와 같음(0075 chat_out_put → push-send)
--   ① 맡김: 업무(tasks) · 불출(deliveries)이 다른 부서로 새로 생김 → 받는 부서의 근무 중 개인 계정(동이 정해진 일은 그 동 · 동이 빈 근무자). 아무도 없으면 그 부서 부서장(동 맞게)
--      불출은 근무 중인 하우스맨 · 키핑 부서장 · 책임자에게 먼저, 그런 사람이 없으면 근무 중 키핑 전원(채팅 불출 0084는 늘 전원 — 이번에 고치지 않음)
--      채팅에서 생긴 것은 채팅 푸시(0076 · 0084 · 0088)가 울리므로 뺀다: 업무 = 번호가 chat-로 시작 · 불출 = 화면 폼이 적는 via "form"이 있을 때만
--      빼는 것: 같은 부서 안의 업무 · 퇴실 때 저절로 생기는 「비번 변경」
--   ② 못 함 · 일부만(불출) · 조치 불가(업무 「보류」)로 바뀐 순간 → 맡긴 사람이 근무 중이면 그 사람 → 아니면 그 부서 · 그 동의 근무 중 → 아무도 없으면 맡긴 사람. 보통 완료 · 취소는 안 보냄
--   글에는 종류 · 호수만: 업무 제목 · 메모 · 못 한 까닭 · 직접 친 위치 글은 넣지 않음(0028 조건 3)
--   울리지 않는 것: 누른 사람 · 비활성 · 공용 PIN 계정 · 되돌리기(audit_undo) · 로그인 없는 저장(서버) · 만든 지 30분 넘은 기록 · 같은 일 10분 안 두 번째
--   한꺼번에 많이 저장하면(같은 사람 → 같은 곳, 2분 안) 3건까지 따로, 그다음은 "여러 건" 1번만. 긴급은 10건까지 따로
--   알림에서 무엇이 틀려도 업무 저장은 된다(오류를 삼킴)
-- 되돌리기: supabase/rollback/0113_task_push.down.sql. 시험: tools/qa/sql/0113-task-push-local-test.sql. 여러 번 돌려도 같음
-- 번호: 0112로 만들었다가 0113으로 바꿈(2026-12-28). 시험 DB에는 0112_task_push · 0112_task_push_v2 이름으로 적용됨(함수 내용은 경고 글의 번호만 다름)

create or replace function private.task_push_place(d jsonb)
returns text language sql immutable set search_path = '' as $f$
  select case when coalesce(d ->> 'roomId', '') ~ '^[a-z][a-z0-9]{0,11}-[0-9]{1,5}$' then ' · ' || private.chat_sos_place(d ->> 'roomId')
              when d ->> 'building' in ('main', 'annex') then ' · ' || case d ->> 'building' when 'main' then '본관' else '신관' end
              else '' end
$f$;
revoke execute on function private.task_push_place(jsonb) from public, anon, authenticated, service_role;

-- 한 건 보내기: 10분 안 같은 알림 · 한꺼번에 많이 · 번호 모양을 여기서 거른다. grp = 같은 사람이 같은 곳으로 보낸 묶음(push-send는 읽지 않는 칸)
create or replace function private.task_push_put(p_branch text, p_uids uuid[], p_kind text, p_col text, p_id text, p_title text, p_text text, p_urgent boolean, p_grp text)
returns void language plpgsql security definer set search_path = '' as $f$
declare n int; lim int := case when p_urgent then 10 else 3 end; tg text := left(p_kind || '-' || p_id, 60); many boolean; grp text := p_grp || case when p_urgent then '|u' else '' end;
begin
  if coalesce(cardinality(p_uids), 0) = 0 then return; end if;
  if exists (select 1 from private.chat_out o where o.fn = 'push-send' and o.at > now() - interval '10 minutes' and o.body ->> 'tag' = tg) then return; end if;
  select count(*) into n from private.chat_out o where o.fn = 'push-send' and o.at > now() - interval '2 minutes' and o.body ->> 'grp' = grp;
  if n > lim then return; end if;
  many := n = lim;
  perform private.chat_out_put('push-send', null, jsonb_build_object('act', 'send', 'branch', p_branch, 'uids', to_jsonb(p_uids), 'kind', p_kind,
    'ref', case when not many and p_id ~ '^[A-Za-z0-9_:.-]{1,60}$' then p_id end,
    'title', case when many then '일이 여러 건 더 왔습니다' else p_title end, 'body', case when many then '눌러서 처리 대기를 확인하세요' else p_text end,
    'url', case when not many and p_id ~ '^[A-Za-z0-9_.-]{1,100}$' then case p_col when 'tasks' then '?task=' else '?deliv=' end || p_id else '' end,
    'tag', case when many then left('more-' || md5(grp), 60) else tg end, 'urgent', p_urgent, 'grp', grp));
end $f$;
revoke execute on function private.task_push_put(text, uuid[], text, text, text, text, text, boolean, text) from public, anon, authenticated, service_role;

create or replace function private.task_push()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare d jsonb := new.data; me uuid := auth.uid(); is_t boolean := new.col = 'tasks'; fd text; td text; b text; urg boolean; nm text; u uuid[]; cr uuid[]; asker uuid; w text; ms numeric;
begin
  if me is null or coalesce(current_setting('ops.undo_of', true), '') <> '' then return null; end if;
  if is_t and d ->> 'kind' = 'pwchange' then return null; end if;
  fd := case when is_t then d ->> 'fromDept' else d ->> 'role' end;
  td := case when is_t then d ->> 'toDept' else 'HK' end;
  if fd is null or td is null or fd = td then return null; end if;
  b := case when coalesce(d ->> 'roomId', '') ~ '^[a-z][a-z0-9]{0,11}-[0-9]{1,5}$' then split_part(d ->> 'roomId', '-', 1) when is_t then coalesce(d ->> 'building', '') else coalesce(d ->> 'b', '') end;
  urg := case when is_t then coalesce(d ->> 'priority', '') = '긴급' else coalesce(d ->> 'urgent', '') = 'true' end;
  nm := case when not is_t then '불출' when td = 'FM' then '시설 업무'
             else coalesce('{"issue":"이슈","request":"고객 요청","clean":"청소","inspect":"점검","repair":"수리","check":"체크 미완료"}'::jsonb ->> (d ->> 'kind'), '업무') end;

  if tg_op = 'INSERT' then
    if is_t and (new.id like 'chat-%' or d ->> 'status' is distinct from '접수') then return null; end if;
    if not is_t and (d ->> 'via' is distinct from 'form' or private.chat_ref_st('deliveries', d) <> 'open') then return null; end if;
    ms := case when is_t then d ->> 'createdAt' else d ->> 'at' end;
    if ms is null or ms < (extract(epoch from now()) - 1800) * 1000 then return null; end if;
    u := array(select x from unnest(private.chat_dept_uids(new.branch_id, td, b, false)) x where x <> me);
    if not is_t then   -- 불출은 나르는 사람에게 먼저: 하우스맨 · 부서장 · 책임자(룸메이드 화면에는 불출 목록이 없음). 근무 중인 그런 사람이 없으면 근무 중 전원
      cr := array(select p.user_id from public.profiles p where p.user_id = any(u) and (p.role = 'dept_admin' or p.lead or btrim(coalesce(p.title, '')) = '하우스맨'));
      if cardinality(cr) > 0 then u := cr; end if;
    end if;
    if cardinality(u) = 0 then u := array(select x from unnest(private.chat_dept_uids(new.branch_id, td, b, true)) x where x <> me); end if;
    perform private.task_push_put(new.branch_id, u, case when is_t then 'task' else 'deliv' end, new.col, new.id,
      case when urg then '긴급 · ' else '' end || nm || private.task_push_place(d), '새로 맡긴 일이 왔습니다. 눌러서 확인하세요', urg, 'new|' || me || '|' || td || '|' || b);
    return null;
  end if;

  w := case when is_t then '조치 불가' when jsonb_typeof(d -> 'fail') = 'object' then '못 함' else '일부만' end;
  asker := case when coalesce(case when is_t then d ->> 'createdUid' else d ->> 'uid' end, '') ~ '^[0-9a-f-]{36}$' then (case when is_t then d ->> 'createdUid' else d ->> 'uid' end)::uuid end;
  if asker = me then return null; end if;
  if not exists (select 1 from public.profiles p where p.user_id = asker and p.active and p.branch_id = new.branch_id) then asker := null; end if;   -- 공용 PIN · 비활성 · 다른 지점
  if asker is not null and exists (select 1 from private.chat_on_duty(new.branch_id) x where x.uid = asker) then u := array[asker];
  else
    u := array(select x from unnest(private.chat_dept_uids(new.branch_id, fd, b, false)) x where x <> me);
    if cardinality(u) = 0 and asker is not null then u := array[asker]; end if;
  end if;
  perform private.task_push_put(new.branch_id, u, case when is_t then 'task_end' else 'deliv_end' end, new.col, new.id,
    w || ' · ' || nm || private.task_push_place(d), '맡긴 일의 답이 왔습니다. 눌러서 확인하세요', urg, 'end|' || me || '|' || coalesce(asker::text, fd || '|' || b));
  return null;
exception when others then
  raise warning '0113 알림을 만들지 못함(저장은 됨): %', sqlstate;
  return null;
end $f$;
revoke execute on function private.task_push() from public, anon, authenticated, service_role;

drop trigger if exists zy_task_push_new on public.ops_docs;
create trigger zy_task_push_new after insert on public.ops_docs for each row when (new.col in ('tasks', 'deliveries')) execute function private.task_push();
drop trigger if exists zy_task_push_end on public.ops_docs;
create trigger zy_task_push_end after update on public.ops_docs for each row
  when ((new.col = 'tasks' and new.data ->> 'status' = '보류' and old.data ->> 'status' is distinct from '보류')
     or (new.col = 'deliveries' and ((jsonb_typeof(new.data -> 'fail') = 'object' and jsonb_typeof(old.data -> 'fail') is distinct from 'object')
                                  or (new.data #>> '{done,partial}' = 'true' and old.data #>> '{done,partial}' is distinct from 'true'))))
  execute function private.task_push();
