-- 0087 공지(부서 공지 · 전체 공지 · 기간 공지) — 대표 결정 345 = 가 · 346 = 가 · 348 = 나(2026-12-19, Ops 10기 전달)
-- 근거(CLAUDE.md 다음 문서 PR에 345 · 346 · 348 줄):
--   345 "부서별 공지 — 가(권장): 「중요」 고정을 공지로 넓힘, 받는 곳(전체 / 프론트 / 키핑 / 시설 / 관리), 그 부서 직원에게만 알림 띠 · 커맨드 센터 맨 위,
--        받은 사람은 [확인했습니다] 1번, 부서장은 '읽음 n / 전체 m', 공지는 '내림' 누를 때까지 남김(채팅 1년 삭제와 따로), 새 DB 규칙 1개" = 가
--   346 "고정 특이사항(공사 기간 등) — 가(권장): 공지에 '기간' 칸(시작일 · 끝날), 끝날 다음 날 저절로 내림" = 가
--   348 "공지는 누가 쓸까요? 나(권장): 부서 공지 = 그 부서 직원 누구나(개인 계정), 전체 공지 = 부서장 · OWNER만. 부서장 · OWNER는 내리기 · 고치기, 누가 썼는지 감사 기록" = 나
--   대표 원문(346과 같은 메시지) "노션에 적을 인수인계 공지등을 각 부서별로 사용하고 + 전체도 볼수있는 전체공지도 둘려고 하는거"
--   승인: 345 문구 "'가'면 시험 DB 진행 · PR 합치기 승인으로 기록, 운영 적용은 백업 · 적용 직전 알림"
-- 설계(업무 채팅 B, Ops에 보고):
--   · 공지는 채팅 글과 따로 둔다(public.notices) — 직원이 직접 쓰고(348), 채팅 1년 삭제에 걸리지 않게(345). 채팅 글에서 만들면 글 번호만 이어 둔다(msg_id, 글이 지워지면 null)
--   · 화면 이름은 「공지」 하나. 보기 = 같은 지점 로그인 직원 전원(다른 부서 공지도 보기만). 띠(메인 알림)에는 부서장 · OWNER가 올린 것만(by_lead) — 화면이 거름
--   · 쓰는 사람 검사는 한 곳: private.notice_can(행동, 받는 곳, 기간 여부, 쓴 사람, 지금 계정) — 바꾸려면 이 함수 하나
--   · [확인했습니다] = public.notice_reads 한 줄(추가만, 계정 · 시각). 공용 PIN 계정은 계정 이름으로만 남는다(한계)
--   · 기간 공지(346): to_d 다음 날(한국 날짜)부터 화면 · 띠에서 빠짐(서버 notice_list가 거름). 줄은 지우지 않음(기록)
--   · 손님 정보: 시스템이 넣지 않음. 화면 입력 칸에 "손님 이름 · 연락처 · 카드 정보는 적지 마세요" 한 줄
--   · 감사 기록(0039): 공지 쓰기 · 고치기 · 내리기, 확인
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0087_notices.down.sql

create table if not exists public.notices (
  id bigint generated always as identity primary key,
  branch_id text not null references public.branches(id),
  scope text not null check (scope in ('ALL', 'FO', 'HK', 'FM', 'MG')),   -- 받는 곳: 전체 · 프론트 · 키핑 · 시설 · 관리
  title text not null check (char_length(title) between 1 and 80),
  body text not null default '' check (char_length(body) <= 2000),
  from_d date,                                    -- 346 기간(둘 다 있거나 둘 다 없음)
  to_d date,
  by_uid uuid not null,
  by_name text,
  by_dept text,                                   -- 쓴 사람 실제 부서 코드
  by_lead boolean not null default false,         -- 부서장 · OWNER가 쓴 것(띠에 오름)
  msg_id bigint references public.chat_msgs(id) on delete set null,   -- 채팅 글에서 만든 경우
  at timestamptz not null default now(),
  edited_at timestamptz,
  edited_by uuid,
  off_at timestamptz,                             -- 내린 시각(null = 걸려 있음)
  off_by uuid,
  constraint notices_period check ((from_d is null) = (to_d is null) and (to_d is null or to_d >= from_d))
);
create index if not exists notices_on on public.notices (branch_id, at desc) where off_at is null;
comment on table public.notices is '공지(0087, 결정 345 · 346 · 348). 쓰기 · 고치기 · 내리기는 notice_put · notice_off만. 지우지 않음';

create table if not exists public.notice_reads (
  notice_id bigint not null references public.notices(id) on delete cascade,
  uid uuid not null,
  name text,
  personal boolean not null default true,
  at timestamptz not null default now(),
  primary key (notice_id, uid)
);
comment on table public.notice_reads is '공지 [확인했습니다](0087). 추가만, notice_ack만 씀';

revoke all on table public.notices, public.notice_reads from public, anon, authenticated;
grant select on table public.notices to authenticated;
grant select on table public.notices, public.notice_reads to service_role;
alter table public.notices enable row level security;
alter table public.notice_reads enable row level security;
drop policy if exists "notices same branch" on public.notices;
create policy "notices same branch" on public.notices for select to authenticated
  using (branch_id = (select private.fb_branch()));
-- notice_reads는 직접 읽지 않음(함수 notice_reads_of · notice_list만)

-- 지금 계정의 실제 부서 코드(관리 부서 포함 — ops_actor의 dept는 관리 일반 직원을 FO로 봄)
create or replace function private.notice_me()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); code text; br text;
begin
  if a is null then return null; end if;
  select dp.code, pr.branch_id into code, br from public.profiles pr left join public.departments dp on dp.id = pr.dept_id
   where pr.user_id = auth.uid() and pr.active;
  if br is null then br := (select private.fb_branch()); end if;
  return a || jsonb_build_object('code', coalesce(code, a ->> 'dept'), 'branch', br,
    'lead', coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false));
end $f$;
revoke execute on function private.notice_me() from public, anon, authenticated;

-- 쓰는 사람 검사 한 곳(348 = 나). 행동: 'write'(새로) · 'edit'(고치기) · 'off'(내리기)
--   새로: 부서 공지 = 그 부서 개인 계정(부서장 포함), 전체 · 기간 공지 = 부서장 · OWNER. OWNER는 아무 곳
--   고치기 · 내리기: 쓴 본인 · 그 받는 곳 부서장(전체 공지는 아무 부서장) · OWNER
create or replace function private.notice_can(p_act text, p_scope text, p_period boolean, p_by uuid, me jsonb)
returns boolean language sql immutable as $f$
  select me is not null and me ->> 'kind' = 'personal' and (
    coalesce((me ->> 'owner')::boolean, false)
    or case p_act
         when 'write' then case when p_scope = 'ALL' or p_period then coalesce((me ->> 'lead')::boolean, false)
                                else me ->> 'code' = p_scope end
         else (p_by::text = me ->> 'uid')
              or (coalesce((me ->> 'head')::boolean, false) and (p_scope = 'ALL' or me ->> 'code' = p_scope))
       end)
$f$;
revoke execute on function private.notice_can(text, text, boolean, uuid, jsonb) from public, anon, authenticated;

-- 쓰기 · 고치기. p_id null = 새로. 돌려줌 {id}
create or replace function public.notice_put(p_id bigint, p_scope text, p_title text, p_body text, p_from date default null, p_to date default null, p_msg bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare me jsonb := private.notice_me(); n public.notices; t text := btrim(coalesce(p_title, '')); b text := btrim(coalesce(p_body, '')); i bigint;
begin
  if me is null or me ->> 'kind' <> 'personal' then raise exception '공지는 개인 계정으로 씁니다' using errcode = '42501'; end if;
  if p_scope not in ('ALL', 'FO', 'HK', 'FM', 'MG') then raise exception '받는 곳을 골라 주세요' using errcode = '22023'; end if;
  if t = '' then raise exception '제목을 적어 주세요' using errcode = '22023'; end if;
  if (p_from is null) <> (p_to is null) or p_to < p_from then raise exception '기간은 시작일과 끝날을 함께, 끝날이 시작일 뒤로 적어 주세요' using errcode = '22023'; end if;
  if p_msg is not null and not exists (select 1 from public.chat_msgs x where x.id = p_msg and x.branch_id = me ->> 'branch' and x.deleted_at is null) then
    raise exception '그 채팅 글을 찾을 수 없습니다' using errcode = 'P0002';
  end if;
  if p_id is null then
    if not private.notice_can('write', p_scope, p_from is not null, null, me) then
      raise exception '%', case when p_scope = 'ALL' then '전체 공지는 부서장 · SYSTEM OWNER가 씁니다' when p_from is not null then '기간 공지는 부서장 · SYSTEM OWNER가 씁니다' else '자기 부서 공지만 쓸 수 있습니다' end using errcode = '42501';
    end if;
    insert into public.notices (branch_id, scope, title, body, from_d, to_d, by_uid, by_name, by_dept, by_lead, msg_id)
    values (me ->> 'branch', p_scope, t, b, p_from, p_to, (me ->> 'uid')::uuid, me ->> 'name', me ->> 'code', coalesce((me ->> 'lead')::boolean, false), p_msg)
    returning id into i;
    return jsonb_build_object('id', i);
  end if;
  select * into n from public.notices x where x.id = p_id and x.branch_id = me ->> 'branch' for update;
  if not found then raise exception '없는 공지입니다' using errcode = 'P0002'; end if;
  if n.off_at is not null then raise exception '내린 공지는 고칠 수 없습니다' using errcode = '23514'; end if;
  if not private.notice_can('edit', n.scope, false, n.by_uid, me) then
    raise exception '이 공지를 고칠 수 없습니다(쓴 사람 · 그 부서 부서장 · SYSTEM OWNER)' using errcode = '42501';
  end if;
  if (p_scope <> n.scope or p_from is distinct from n.from_d or p_to is distinct from n.to_d)
     and not private.notice_can('write', p_scope, p_from is not null, null, me) then
    raise exception '받는 곳 · 기간을 그렇게 바꿀 수 없습니다(전체 · 기간 공지는 부서장 · SYSTEM OWNER)' using errcode = '42501';
  end if;
  update public.notices set scope = p_scope, title = t, body = b, from_d = p_from, to_d = p_to, edited_at = now(), edited_by = (me ->> 'uid')::uuid where id = p_id;
  return jsonb_build_object('id', p_id);
end $f$;
revoke execute on function public.notice_put(bigint, text, text, text, date, date, bigint) from public, anon;
grant execute on function public.notice_put(bigint, text, text, text, date, date, bigint) to authenticated;

-- 내리기. 돌려줌 {id, off}
create or replace function public.notice_off(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare me jsonb := private.notice_me(); n public.notices;
begin
  if me is null or me ->> 'kind' <> 'personal' then raise exception '개인 계정만 내립니다' using errcode = '42501'; end if;
  select * into n from public.notices x where x.id = p_id and x.branch_id = me ->> 'branch' for update;
  if not found then raise exception '없는 공지입니다' using errcode = 'P0002'; end if;
  if not private.notice_can('off', n.scope, false, n.by_uid, me) then
    raise exception '이 공지를 내릴 수 없습니다(쓴 사람 · 그 부서 부서장 · SYSTEM OWNER)' using errcode = '42501';
  end if;
  if n.off_at is null then update public.notices set off_at = now(), off_by = (me ->> 'uid')::uuid where id = p_id; end if;
  return jsonb_build_object('id', p_id, 'off', true);
end $f$;
revoke execute on function public.notice_off(bigint) from public, anon;
grant execute on function public.notice_off(bigint) to authenticated;

-- [확인했습니다]: 같은 지점 로그인 직원 누구나(공용 PIN 포함 — 계정 이름으로만 남음). 두 번 눌러도 한 줄
create or replace function public.notice_ack(p_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare me jsonb := private.notice_me();
begin
  if me is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  if not exists (select 1 from public.notices x where x.id = p_id and x.branch_id = me ->> 'branch') then raise exception '없는 공지입니다' using errcode = 'P0002'; end if;
  insert into public.notice_reads (notice_id, uid, name, personal) values (p_id, (me ->> 'uid')::uuid, me ->> 'name', me ->> 'kind' = 'personal')
  on conflict (notice_id, uid) do nothing;
  return jsonb_build_object('id', p_id, 'ack', true);
end $f$;
revoke execute on function public.notice_ack(bigint) from public, anon;
grant execute on function public.notice_ack(bigint) to authenticated;

-- 화면 목록 {me, items}: 걸려 있는 공지(기간이 지난 것 · 내린 것 빼고, p_all = true면 내린 것 · 지난 것도 최근 200개) + 내가 확인했는지 + (볼 수 있는 사람에게) 읽음 n / 전체 m
--   읽음 수를 보는 사람 = 쓴 본인 · 그 받는 곳 부서장(전체 공지는 아무 부서장) · OWNER. 그 밖은 n · m 없음
create or replace function public.notice_list(p_all boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare me jsonb := private.notice_me(); br text; d date := (now() at time zone 'Asia/Seoul')::date; r jsonb;
begin
  if me is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  br := me ->> 'branch';
  select coalesce(jsonb_agg(z order by (z ->> 'at') desc), '[]') into r from (
    select jsonb_build_object('id', n.id, 'scope', n.scope, 'title', n.title, 'body', n.body, 'from', n.from_d, 'to', n.to_d,
             'by', n.by_name, 'by_uid', n.by_uid, 'by_dept', n.by_dept, 'lead', n.by_lead, 'msg', n.msg_id, 'at', n.at, 'edited', n.edited_at,
             'off', n.off_at, 'live', n.off_at is null and (n.to_d is null or n.to_d >= d) and (n.from_d is null or n.from_d <= d),
             'mine', exists (select 1 from public.notice_reads q where q.notice_id = n.id and q.uid = (me ->> 'uid')::uuid),
             'can_edit', n.off_at is null and private.notice_can('edit', n.scope, false, n.by_uid, me),
             'reads', case when private.notice_can('edit', n.scope, false, n.by_uid, me) then (select count(*) from public.notice_reads q where q.notice_id = n.id and q.personal) end,
             'total', case when private.notice_can('edit', n.scope, false, n.by_uid, me) then (
               select count(*) from public.profiles p left join public.departments dp on dp.id = p.dept_id
                where p.active and p.branch_id = br and (n.scope = 'ALL' or dp.code = n.scope)) end) as z
      from public.notices n
     where n.branch_id = br
       and (p_all or (n.off_at is null and (n.to_d is null or n.to_d >= d)))
     order by n.at desc limit 200) s;
  -- 화면이 쓰는 "나"(서버 판정 그대로 — 관리 부서 코드 포함): 받는 곳 기본값 · 띠 거르기 · 쓰기 단추
  return jsonb_build_object('me', jsonb_build_object('code', me ->> 'code', 'personal', me ->> 'kind' = 'personal',
           'lead', coalesce((me ->> 'lead')::boolean, false), 'owner', coalesce((me ->> 'owner')::boolean, false), 'head', coalesce((me ->> 'head')::boolean, false)),
         'items', r);
end $f$;
revoke execute on function public.notice_list(boolean) from public, anon;
grant execute on function public.notice_list(boolean) to authenticated;

-- 확인한 사람 목록(읽음 수를 볼 수 있는 사람만): 이름 · 시각. 공용 계정은 "계정 이름"으로 표시
create or replace function public.notice_reads_of(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare me jsonb := private.notice_me(); n public.notices;
begin
  select * into n from public.notices x where x.id = p_id and x.branch_id = me ->> 'branch';
  if not found then raise exception '없는 공지입니다' using errcode = 'P0002'; end if;
  if not private.notice_can('edit', n.scope, false, n.by_uid, me) then raise exception '확인한 사람은 쓴 사람 · 부서장 · SYSTEM OWNER가 봅니다' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('name', q.name, 'personal', q.personal, 'at', q.at) order by q.at) from public.notice_reads q where q.notice_id = p_id), '[]');
end $f$;
revoke execute on function public.notice_reads_of(bigint) from public, anon;
grant execute on function public.notice_reads_of(bigint) to authenticated;

-- 감사 기록(0039): 공지 쓰기 · 고치기 · 내리기 · 확인
select private.audit_attach('public.notices', '공지', array['FO', 'HK', 'FM', 'MG'], null, '{}');
drop trigger if exists zz_biz_audit on public.notices;
create trigger zz_biz_audit after insert or update on public.notices for each row execute function private.biz_audit_row();
select private.audit_attach('public.notice_reads', '공지 확인', array['FO', 'HK', 'FM', 'MG'], null, '{}');
drop trigger if exists zz_biz_audit on public.notice_reads;
create trigger zz_biz_audit after insert on public.notice_reads for each row execute function private.biz_audit_row();

-- 실시간(새 공지 · 내림이 바로 보이게 — 목록은 notice_list로 다시 읽음)
do $$ begin
  alter publication supabase_realtime add table public.notices;
exception when duplicate_object then null; when undefined_object then raise notice '실시간 출판 없음(로컬)'; end $$;
