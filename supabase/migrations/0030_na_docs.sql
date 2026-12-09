-- 0030 야간 검수(na/) 공용 기록을 OPS 서버에 저장한다 — 나이트 오딧 2차(2026-12-06 대표 승인 "나이트 오딧 2차 승인, DB 진행")
-- 설계: docs/나이트오딧-OPS-통합.md "2차". 화면 연결: na/na-store.js. 시험 흉내: tools/qa/guard-shim.js(__naGuard)
--
-- 새 표 public.na_docs(지점, 모음, 번호, 내용). 기존 ops_docs에 넣지 않는 이유:
--   ops_docs는 "같은 지점이면 누구나 읽기"가 기본이라 막을 모음을 하나씩 빼야 한다(빠뜨리면 샘).
--   이 표는 기본이 "아무도 못 봄"이고 아래 정책이 허락한 모음 · 사람만 연다.
-- 이번에 여는 모음(개인정보 없음, 표 제약으로 고정 — 다른 모음은 넣을 수 없다):
--   관리자(OWNER)만 : teamConfig(ciMap = 체크인 파일 칸 맞춤만, 팀 PIN은 없앰) · staffAttrConfig(윙스 아이디 연결표)
--   프론트 + OWNER : lounge · loungeReplies(팀 라운지). 넣기 = 프론트 전원, 고치기 = OWNER, 지우기 = 본인 · OWNER
--   키핑 · 시설 : 모두 못 봄
-- 열지 않는 것: 월 마감(monthLocks) · 점유 통계(occAggregate)는 정산 재설계(docs/정산엔진-재설계.md)의 월 정산 · 월 마감과 겹쳐
--   두 곳에서 따로 마감되지 않게 이 표에 넣지 않는다(기기 저장 유지). 예약번호 · 손님 이름이 들어가는 7개는 정산 재설계의 특이사항 모델이 대신한다(2026-12-06).
-- 되돌리기: supabase/rollback/0030_na_docs.down.sql (표를 지우므로 되돌리기 전에 내보내기)

-- 1) 누구인가 ------------------------------------------------------------------
-- 관리자용 판 = OWNER(화면 js/app.js adminOk와 같다). 넓힐 때는 이 함수 하나만 고친다
create or replace function private.na_admin()
returns boolean language sql stable security definer set search_path = '' as $f$
  select coalesce((select private.fb_owner()), false)
$f$;

-- 라운지 = 야간 검수가 보이는 사람(프론트 화면 · 관리 화면 계정) + OWNER. ops_actor의 dept가 FO(관리 부서 일반 계정도 FO)
create or replace function private.na_lounge_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor();
begin
  return a is not null and (coalesce((a ->> 'owner')::boolean, false) or a ->> 'dept' = 'FO');
end $f$;
revoke execute on function private.na_admin(), private.na_lounge_ok() from public, anon;
grant execute on function private.na_admin(), private.na_lounge_ok() to authenticated;

-- 2) 표 ------------------------------------------------------------------------
create table if not exists public.na_docs (
  branch_id text not null references public.branches(id),
  col text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (branch_id, col, id),
  constraint na_docs_col check (col in ('teamConfig', 'staffAttrConfig', 'lounge', 'loungeReplies')),
  constraint na_docs_id check (id ~ '^[A-Za-z0-9_\-]{1,64}$'),
  constraint na_docs_obj check (jsonb_typeof(data) = 'object'),
  constraint na_docs_size check (pg_column_size(data) <= 1048576)
);
comment on table public.na_docs is '야간 검수(na/) 공용 기록(0030). 읽기 · 쓰기는 정책이 허락한 모음 · 사람만';
alter table public.na_docs enable row level security;
alter table public.na_docs replica identity full;

revoke all on table public.na_docs from public, anon, authenticated;
grant select, insert, update, delete on table public.na_docs to authenticated;
grant all on table public.na_docs to service_role;

-- 3) 저장 직전 검사 · 채우기 ------------------------------------------------------
create or replace function private.na_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb;
  t text;
begin
  if auth.uid() is null then return new; end if;                  -- 서버 함수(service_role)
  if tg_op = 'INSERT' then
    new.branch_id := private.fb_branch();                          -- 지점은 서버가 정한다(화면 값을 믿지 않음)
    if new.branch_id is null then
      raise exception '지점을 알 수 없는 계정입니다' using errcode = '42501';
    end if;
    new.created_at := now();
  else
    if new.branch_id is distinct from old.branch_id or new.col is distinct from old.col or new.id is distinct from old.id then
      raise exception '기록의 지점 · 모음 · 번호는 바꿀 수 없습니다' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();

  -- 번호 형식(모음마다 정해진 문서만)
  if new.col = 'teamConfig' and new.id <> 'ciMap' then
    raise exception '팀 설정은 체크인 파일 칸 맞춤(ciMap)만 저장합니다. 팀 PIN은 OPS 로그인으로 대신합니다' using errcode = '42501';
  elsif new.col = 'staffAttrConfig' and new.id not in ('aliases', 'access') then
    raise exception '기입자 설정 번호가 올바르지 않습니다' using errcode = '42501';
  end if;

  -- 라운지: 작성자는 로그인 계정, 글 길이, 답글은 있는 글에만
  if new.col in ('lounge', 'loungeReplies') then
    a := private.ops_actor();
    if tg_op = 'INSERT' then
      new.data := new.data || jsonb_build_object('uid', auth.uid()::text)
                  || case when a ->> 'kind' = 'personal' and a ->> 'name' is not null then jsonb_build_object('by', a ->> 'name') else '{}'::jsonb end;
    elsif (new.data ->> 'uid') is distinct from (old.data ->> 'uid') then
      raise exception '라운지 작성자는 바꿀 수 없습니다' using errcode = '42501';
    end if;
    t := coalesce(new.data ->> 'text', '');
    if t = '' or length(t) > 3000 then
      raise exception '라운지 글은 1~3,000자입니다' using errcode = '22023';
    end if;
    if new.col = 'loungeReplies' and not exists (
        select 1 from public.na_docs p where p.branch_id = new.branch_id and p.col = 'lounge' and p.id = new.data ->> 'postId') then
      raise exception '답글을 달 글이 없습니다(지워졌을 수 있습니다)' using errcode = '23503';
    end if;
  end if;
  return new;
end $f$;
revoke execute on function private.na_guard() from public, anon;
drop trigger if exists na_docs_guard on public.na_docs;
create trigger na_docs_guard before insert or update on public.na_docs
  for each row execute function private.na_guard();

-- 라운지 글을 지우면 달린 답글(다른 사람 것 포함)도 서버가 함께 지운다
create or replace function private.na_lounge_cascade()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  delete from public.na_docs r where r.branch_id = old.branch_id and r.col = 'loungeReplies' and r.data ->> 'postId' = old.id;
  return old;
end $f$;
revoke execute on function private.na_lounge_cascade() from public, anon;
drop trigger if exists na_docs_lounge_cascade on public.na_docs;
create trigger na_docs_lounge_cascade after delete on public.na_docs
  for each row when (old.col = 'lounge') execute function private.na_lounge_cascade();

-- 4) 정책(허락만 둔다. 이 밖은 모두 거절) ---------------------------------------
drop policy if exists "na read" on public.na_docs;
drop policy if exists "na insert" on public.na_docs;
drop policy if exists "na update" on public.na_docs;
drop policy if exists "na delete" on public.na_docs;
create policy "na read" on public.na_docs for select to authenticated
  using (branch_id = (select private.fb_branch()) and (
    (col in ('teamConfig', 'staffAttrConfig') and (select private.na_admin()))
    or (col in ('lounge', 'loungeReplies') and (select private.na_lounge_ok()))));
create policy "na insert" on public.na_docs for insert to authenticated
  with check (branch_id = (select private.fb_branch()) and (
    (col in ('teamConfig', 'staffAttrConfig') and (select private.na_admin()))
    or (col in ('lounge', 'loungeReplies') and (select private.na_lounge_ok()) and data ->> 'uid' = (select auth.uid())::text)));
create policy "na update" on public.na_docs for update to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.na_admin()))
  with check (branch_id = (select private.fb_branch()) and (select private.na_admin()));
create policy "na delete" on public.na_docs for delete to authenticated
  using (branch_id = (select private.fb_branch()) and (
    (select private.na_admin())
    or (col in ('lounge', 'loungeReplies') and (select private.na_lounge_ok()) and data ->> 'uid' = (select auth.uid())::text)));

-- 5) 실시간(화면이 다른 기기의 저장을 바로 받음) ----------------------------------
do $$ begin
  alter publication supabase_realtime add table public.na_docs;
exception when duplicate_object then null; end $$;
