-- 0086 감사 로그 「로그인 기록」 칸 · 「업무 기록」 사람 줄만 거르기
-- 근거: 2026-12-19 대표 결정 333 = 가 · 334(Ops 10기 전달, 원문 "333 사람이 한일 334 감사기록도 나눠서 로그인기록 , 업무기록 나누자").
--   334 문구(Ops 전달): "로그인 · 로그아웃도 감사 로그에? 가: 넣음 — 보는 사람 = 감사 로그 보는 사람과 같음, DB 규칙 1개(시험 DB 진행 · PR 합치기 승인,
--   운영 적용은 백업 · 직전 알림)" → 대표 답 = 감사 로그를 「업무 기록」 · 「로그인 기록」 두 칸으로 나눔.
--   Ops 해석(대표 결정 아님): 보는 사람 = 감사 로그 보는 사람(결정 139 — OWNER · 프론트 부서장 = 전체, 키핑 · 시설 · 관리 부서장 = 자기 부서 계정만),
--   IP 값은 보이지 않음. audit_list의 "사람 줄만" 거르기(p.human)는 읽는 사람 · 범위를 넓히지 않아 이 승인 범위로 본다(Ops 판단).
--
-- 바꾸는 것
--   1) public.audit_list: p.human = true면 서버 · 연동 줄(actor_kind = 'system')을 뺀다. p.human이 없으면 지금과 같은 결과(기본 = 거르지 않음).
--      → 333 화면(web/auditlog.js)이 500줄씩 여러 번 읽던 것을 없앤다.
--   2) public.audit_logins(p): 계정 동작 기록(public.audit_logs) 중 로그인 관련 줄만 읽는다.
--      동작 = login(로그인) · login_fail(PIN 틀림, 잠기기 전) · login_locked(잠김) · logout(로그아웃) · unlock(잠금 해제) · pin_changed · pin_reset.
--      범위 = private.audit_viewer()와 같다: 전체를 보는 사람이 아니면 그 줄 계정의 실제 소속 부서(private.dept_code_of)가 내 부서인 줄만.
--      돌려주는 칸 = id · 시각 · 동작 · 계정 uid · 지금 이름 · 부서 · 기기 종류(after.dev, "휴대폰 · iPhone" 꼴) · 틀린 횟수 · 잠긴 때까지.
--      IP · IP 표식 · 아이디(login_id) · PIN 관련 값은 돌려주지 않는다.
--   3) public.audit_logout(p_dev): 개인 계정이 [로그아웃](잠금)을 누를 때 화면이 부른다 — audit_logs에 logout 한 줄(본인 uid, 기기 종류만).
--      기기 종류는 짧은 글(24자, 글자 · 숫자 · 공백 · 점 · 가운뎃점만)로 줄인다. 공용 계정 · 로그인 없음은 아무것도 남기지 않는다(오류 없이).
--   (같이 바뀌는 서버 함수 login: PIN 틀림 = login_fail 한 줄, 로그인 · 실패 줄에 기기 종류(dev) — 배포는 운영 적용 때 함께)
-- 한계
--   - 공용 PIN 계정 로그인(결정 301 = 가로 비활성화)은 이 서버 함수를 거치지 않아 남지 않는다. 남더라도 계정 이름(부서)으로만 남는다.
--   - 아이디가 틀린 시도(없는 아이디)는 계정을 몰라 남기지 않는다(같은 곳 시도 막기 0080이 따로 센다).
--   - 탭을 그냥 닫거나 자동 로그아웃이 화면 밖에서 일어나면 logout 줄이 없을 수 있다.
--   - 보관 = audit_logs 1년 자동 삭제(결정 63 = 가) 그대로.
-- 되돌리기: supabase/rollback/0086_audit_logins.down.sql

create or replace function public.audit_list(p jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare v jsonb := private.audit_viewer(); lim int := least(greatest(coalesce((p ->> 'limit')::int, 100), 1), 500); rows jsonb;
  hum boolean := coalesce((p ->> 'human')::boolean, false);
begin
  select coalesce(jsonb_agg(to_jsonb(z) order by z.id desc), '[]'::jsonb) into rows from (
    select b.id, b.at, b.actor_uid, b.actor_name, b.actor_kind, b.actor_dept, b.actor_grade, b.tbl, b.col, b.doc_id, b.op,
           b.paths, b.before, b.after, b.depts, b.room, b.label, b.undo_of, b.undone_by, b.too_big,
           (select u.at from private.biz_audit u where u.id = b.undone_by) as undone_at,
           (select coalesce(u.actor_name, '공용 계정') from private.biz_audit u where u.id = b.undone_by) as undone_name
      from private.biz_audit b
     where b.branch_id = v ->> 'branch'
       and ((v ->> 'all')::boolean or b.depts @> array[v ->> 'dept'])
       and (not hum or b.actor_kind <> 'system')   -- 0086: 333 사람이 한 일만
       and (p ->> 'before_id' is null or b.id < (p ->> 'before_id')::bigint)
       and (p ->> 'from' is null or b.at >= ((p ->> 'from')::date::timestamp at time zone 'Asia/Seoul'))
       and (p ->> 'to' is null or b.at < (((p ->> 'to')::date + 1)::timestamp at time zone 'Asia/Seoul'))
       and (p ->> 'uid' is null or b.actor_uid = (p ->> 'uid')::uuid)
       and (p ->> 'dept' is null or b.depts @> array[p ->> 'dept'])
       and (p ->> 'room' is null or b.room = p ->> 'room')
       and (p ->> 'col' is null or b.col = p ->> 'col')
       and (p ->> 'q' is null or b.label ilike '%' || (p ->> 'q') || '%' or b.room ilike '%' || (p ->> 'q') || '%' or b.doc_id ilike '%' || (p ->> 'q') || '%')
     order by b.id desc limit lim) z;
  return jsonb_build_object('rows', rows, 'all', (v ->> 'all')::boolean);
end $f$;
revoke execute on function public.audit_list(jsonb) from public, anon;
grant execute on function public.audit_list(jsonb) to authenticated;

create or replace function public.audit_logins(p jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare v jsonb := private.audit_viewer(); lim int := least(greatest(coalesce((p ->> 'limit')::int, 100), 1), 500); rows jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(z) order by z.id desc), '[]'::jsonb) into rows from (
    select l.id, l.at, l.action, x.uid,
           pr.name, private.dept_code_of(x.uid) as dept,
           left(nullif(l.after ->> 'dev', ''), 24) as dev,
           case when l.action in ('login_fail', 'login_locked') then (l.after ->> 'failed')::int end as failed,
           case when l.action = 'login_locked' then l.after ->> 'until' end as until
      from public.audit_logs l
      cross join lateral (select coalesce(l.actor_id, case when l.target_id ~ '^[0-9a-f-]{36}$' then l.target_id::uuid end) as uid) x
      left join public.profiles pr on pr.user_id = x.uid
     where l.branch_id = v ->> 'branch'
       and l.action in ('login', 'login_fail', 'login_locked', 'logout', 'unlock', 'pin_changed', 'pin_reset')
       and ((v ->> 'all')::boolean or private.dept_code_of(x.uid) = v ->> 'dept')
       and (p ->> 'before_id' is null or l.id < (p ->> 'before_id')::bigint)
       and (p ->> 'from' is null or l.at >= ((p ->> 'from')::date::timestamp at time zone 'Asia/Seoul'))
       and (p ->> 'to' is null or l.at < (((p ->> 'to')::date + 1)::timestamp at time zone 'Asia/Seoul'))
       and (p ->> 'uid' is null or x.uid = (p ->> 'uid')::uuid)
       and (p ->> 'act' is null or l.action = p ->> 'act')
     order by l.id desc limit lim) z;
  return jsonb_build_object('rows', rows, 'all', (v ->> 'all')::boolean);
end $f$;
revoke execute on function public.audit_logins(jsonb) from public, anon;
grant execute on function public.audit_logins(jsonb) to authenticated;

create or replace function public.audit_logout(p_dev text default null)
returns void language plpgsql volatile security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); d text;
begin
  if auth.uid() is null or a is null or a ->> 'kind' <> 'personal' then return; end if;
  d := left(regexp_replace(coalesce(p_dev, ''), '[^0-9A-Za-z가-힣 .·]', '', 'g'), 24);
  insert into public.audit_logs (branch_id, actor_id, action, target_type, target_id, after)
  values (private.fb_branch(), auth.uid(), 'logout', 'profile', auth.uid()::text,
          case when d <> '' then jsonb_build_object('dev', d) end);
end $f$;
revoke execute on function public.audit_logout(text) from public, anon;
grant execute on function public.audit_logout(text) to authenticated;
