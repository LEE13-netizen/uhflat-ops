-- 0039 업무 감사 기록 · 되돌리기 — 2026-12-08 대표 결정(질문 30 · 31 · 32 · 35 = 가, 결정 59 ~ 63 · 67 · 68 = 가)
-- 설계: docs/업무감사기록-0039-설계.md · 버튼 목록: docs/업무감사기록-0039-버튼목록.md
-- 순서: 0034 → 0028 → 0039(이 파일) → 0041 → 0042 → 0040. 0028(guest_info)이 먼저 들어가 있어야 그 표에도 붙는다(없으면 건너뜀).
--
-- 바꾸는 것(새 것만 만든다 — 기존 검사 함수 ops_guard · ops_svc_guard · tpl_guard · na_guard · settle_* · guest_* 정의는 고치지 않는다)
-- 1) 새 표(private, 앱에서 직접 못 읽음)
--    biz_audit     업무 저장 한 줄 = 한 기록(누가 · 언제 · 어디 · 바뀐 칸 전/후). 메모 본문은 전화 꼴 · 7자리 넘는 숫자를 가린 글로(결정 88 = 가),
--                  손님 이름 · 예약번호 · 연락처(0028)는 값 없이(글자 수 · 해시 8자만)
--    audit_tables  기록을 붙인 표(담당 부서 · 객실 칸 · 가릴 칸)
--    audit_cols    ops_docs · na_docs 모음별 담당 부서 · 가릴 칸(메모) · 판 보관 여부 · 이름
--    doc_versions  통째로 덮어쓰는 큰 문서(예약표 · 지점 · 설정)의 저장 직전 판(문서마다 5판 · 30일). 손님 정보 · 메모 · 이전 메모 칸은 빼고 둔다
--    audit_purge_log  자동 삭제 건수
-- 2) 트리거(새 이름만)
--    zz_biz_audit   AFTER insert/update/delete — 모든 BEFORE 검사가 끝난 최종 값만 남는다(거절된 저장은 남지 않음)
--    zz_memo_prev   BEFORE update(ops_docs) — 메모 칸이 바뀌면 바로 전 글 1개를 같은 문서 안 "칸__prev"에 둔다(결정 68 = 가, P)
-- 3) 함수
--    private.audit_attach / audit_mask / audit_col — 앞으로 새 표 · 새 모음은 규칙 파일 끝에 1~3줄로 붙인다(설계 2-5)
--    public.audit_list(거르기)          — 읽기: OWNER · 책임 매니저 = 전체, 부서장 = 자기 부서 기록(설계 3장), 그 밖 거절
--    public.audit_undo(번호, 확인)      — 되돌리기(security invoker: 되돌림 저장도 누른 사람 권한으로 기존 규칙을 그대로 통과)
--                                         확인 = false면 미리 보기(방법 · 칸 · 함께 저장한 기록 수)만 돌려준다
--    private.biz_audit_purge()          — 매일 04:20(한국) biz_audit · audit_logs 1년 지난 줄, doc_versions 30일 지난 판 지움(결정 63 = 가)
--    public.audit_note(동작, 내용)      — 화면에서만 일어나는 동작(CSV 내보내기 등) 한 줄. 허용 칸만 · 손님 정보 값 거절 · 되돌리기 없음
--    private.staff_purge()              — 매일 04:30(한국) "삭제 예정" 30일 지난 계정만 실제로 지움(결정 67 = 가)
-- 4) profiles.delete_at · delete_by(직원 삭제 = 비활성 + 30일 삭제 예정). 서버 함수 staff-admin이 쓴다(같은 PR)
--
-- 되돌리기 방법(설계 6-2)
--    R 값 되돌림   바뀐 칸을 전 값으로. 그 뒤에 누가 같은 칸을 바꿨으면 거절하고 누가 · 언제인지 알려 준다
--    P 바로 전 메모 메모 칸은 문서 안 "__prev"로(지금 글의 해시가 그 기록의 "후" 해시와 같을 때만). 한 단계만
--    V 판 되돌림   값이 너무 커서(64KB) 경로만 남은 큰 저장은 doc_versions 판으로(그 뒤 문서가 바뀌었으면 거절)
--    C 취소        추가만 되는 기록(업무 이력 · 인수인계 · 근무 · 하루 기록 · 월 마감 기록)은 지우지 않고 "취소 기록"(cancelOf)을 하나 더 넣는다
--                  새 업무 = 상태 "취소"(업무 흐름 규칙 그대로), 새 불출 = cancel 칸(지금 불출 [취소]와 같은 칸)
--    A 계정        직원 · 권한은 서버 함수(staff-admin)의 반대 동작 — 이 파일 밖(기록은 audit_logs)
--    되돌리지 않는 것(이유를 그대로 돌려줌): 되돌림의 되돌림(결정 62), 이미 되돌린 줄, 정산 실행 · 결과 · 파일 기록, 월 마감(월 마감 취소 단추),
--                  예약자 정보(객실 창에서 직접 고침 — 값을 기록하지 않음)
--
-- 여러 번 돌려도 같다(if not exists · create or replace · drop trigger if exists). 되돌리기: supabase/rollback/0039_biz_audit.down.sql
-- 시험: supabase/tests/0039/(로컬 임시 DB) · tools/qa/sql/0039-biz-audit-test.sql(시험 DB, 한 묶음 안에서 하고 끝에 되돌림)

-- 1) 표 ------------------------------------------------------------------------
create table if not exists private.biz_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default clock_timestamp(),
  branch_id text,
  actor_uid uuid,
  actor_name text,
  actor_kind text not null,            -- personal · legacy(공용 계정, 이름 없음) · system(서버 함수)
  actor_dept text,
  actor_grade text,                    -- owner · head(부서장) · lead(책임 매니저) · staff
  tbl text not null,
  col text,                            -- ops_docs · na_docs 모음
  doc_id text not null,
  op text not null,                    -- insert · update · delete · undo · note(화면 동작, audit_note)
  paths text[] not null default '{}',  -- 바뀐 칸(화면 표시 · 찾기, "memo.text" 꼴)
  pk jsonb not null default '[]',      -- 되돌릴 수 있는 칸 경로(["memo","text"] 꼴). 이력 배열(log · hist · edits)은 빠진다
  before jsonb,                        -- 바뀐 칸의 전 값(같은 모양으로 중첩). 가린 칸 = {"_m":1,"n":글자 수,"h":해시 8자}
  after jsonb,
  doc_h text,                          -- 저장 뒤 문서 전체 해시(판 보관 모음만 — V 충돌 검사)
  depts text[] not null default '{}',  -- 이 기록이 속한 부서(부서장 읽기 판정)
  room text,
  label text,
  undo_of bigint,
  undone_by bigint,
  act_id text,                         -- 같은 누름 묶음(2단계, 지금은 비어 있음)
  too_big boolean not null default false
);
alter table private.biz_audit drop constraint if exists biz_audit_op_check;
alter table private.biz_audit add constraint biz_audit_op_check check (op in ('insert', 'update', 'delete', 'undo', 'note'));
create index if not exists biz_audit_at on private.biz_audit (branch_id, at desc);
create index if not exists biz_audit_doc on private.biz_audit (tbl, col, doc_id, id desc);
create index if not exists biz_audit_actor on private.biz_audit (actor_uid, at desc);
create index if not exists biz_audit_room on private.biz_audit (room, at desc) where room is not null;
create index if not exists biz_audit_depts on private.biz_audit using gin (depts);
comment on table private.biz_audit is '업무 감사 기록(0039). 트리거만 넣고 서버 함수로만 읽는다. 메모 · 손님 정보 값 없음. 1년 보관';

create table if not exists private.audit_tables (
  tbl text primary key,                -- 'public.ops_docs'
  name text,                           -- 화면 이름
  depts text[] not null default '{}',  -- 담당 부서(모음 설정이 없을 때)
  room_col text,
  pk_cols text[] not null default '{}',
  masks text[] not null default '{}',  -- 값을 남기지 않을 칸(표 칸 이름)
  jdoc boolean not null default false  -- data(jsonb) 문서 표(ops_docs · na_docs)
);
create table if not exists private.audit_cols (
  col text primary key,                -- ops_docs · na_docs 모음
  name text,
  depts text[] not null default '{}',
  masks text[] not null default '{}',  -- 메모 칸 경로("memo.text", "*.text")
  hist text[] not null default '{log,hist,edits}',
  ver boolean not null default false,  -- 저장 직전 판을 doc_versions에 둔다(V)
  append_only boolean not null default false   -- 추가만 되는 기록 → 되돌리기 = 취소 기록(C)
);
create table if not exists private.doc_versions (
  id bigint generated always as identity primary key,
  at timestamptz not null default clock_timestamp(),
  tbl text not null, col text, doc_id text not null,
  audit_id bigint not null,
  data jsonb not null,                 -- 손님 정보 · 메모 · 이전 메모 칸을 뺀 판
  stripped jsonb not null default '[]' -- 뺀 칸 경로(되돌릴 때 지금 값을 다시 채운다)
);
create index if not exists doc_versions_doc on private.doc_versions (tbl, col, doc_id, id desc);
create index if not exists doc_versions_audit on private.doc_versions (audit_id);
create table if not exists private.audit_purge_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null, n bigint not null
);
revoke all on table private.biz_audit, private.audit_tables, private.audit_cols, private.doc_versions, private.audit_purge_log
  from public, anon, authenticated, service_role;
-- 0026과 같이 표 정의 권한은 아무에게도 주지 않는다(위 revoke all로 충분)

-- 직원 삭제 예정(결정 67 = 가)
alter table public.profiles add column if not exists delete_at timestamptz;
alter table public.profiles add column if not exists delete_by uuid;
comment on column public.profiles.delete_at is '직원 삭제 예정 시각(0039). 이 시각이 지나면 staff_purge가 실제로 지운다. 그 전에는 비활성 · 되돌리기 가능';

-- 2) 값 다루기(순수 함수) -----------------------------------------------------------
-- 가린 값 표시: 글자 수 + 해시 8자(바뀌었는지 · 되돌리기 충돌 검사용)
create or replace function private.audit_mark(v jsonb)
returns jsonb language sql immutable set search_path = '' as $f$
  select case when v is null or v = 'null'::jsonb then v
         else jsonb_build_object('_m', 1,
                'n', case when jsonb_typeof(v) = 'string' then length(v #>> '{}') else length(v::text) end,
                'h', left(md5(v::text), 8)) end
$f$;

-- 메모 본문(2026-12-08 대표 결정 88 = 가, 결정 61을 바꿈): 감사 기록에 글도 남긴다. 전화 꼴 · 7자리 넘는 숫자는 가린다. 2,000자까지
create or replace function private.audit_redact(t text)
returns text language sql immutable set search_path = '' as $f$
  select left(regexp_replace(regexp_replace(coalesce(t, ''),
           '(\+?82[- .]?|0)1[0-9][- .]?[0-9]{3,4}[- .]?[0-9]{4}|0[2-9][0-9]?[- .)][0-9]{3,4}[- .][0-9]{4}', '[번호]', 'g'),
           '[0-9]{7,}', '[번호]', 'g'), 2000)   -- 날짜(2026-12-08) · 객실 번호 · 인원은 그대로
$f$;
-- 메모 칸 표시 = 글자 수 · 해시 + 가린 글(t). 해시는 원래 글 기준(되돌리기 충돌 검사), t는 보기용
create or replace function private.audit_mark_t(v jsonb)
returns jsonb language sql immutable set search_path = '' as $f$
  select case when v is null or v = 'null'::jsonb then v
         else private.audit_mark(v) || jsonb_build_object('t', private.audit_redact(case when jsonb_typeof(v) = 'string' then v #>> '{}' else v::text end)) end
$f$;

-- 경로가 가릴 칸과 맞는가("*"는 아무 칸)
create or replace function private.audit_pmatch(p text[], m text[])
returns boolean language sql immutable set search_path = '' as $f$
  select cardinality(p) = cardinality(m)
     and not exists (select 1 from generate_subscripts(p, 1) i where m[i] <> '*' and m[i] <> p[i])
$f$;

-- 한 칸 값을 기록용으로: 가릴 칸이면 표시만, 객체면 그 안의 가릴 칸 · 이전 메모 칸(__prev)을 정리
create or replace function private.audit_mval(p text[], v jsonb, masks text[])
returns jsonb language plpgsql immutable set search_path = '' as $f$
declare m text; ma text[]; k text; out jsonb;
begin
  if v is null then return null; end if;
  -- 가릴 칸: 앞에 "!"가 붙은 칸(손님 이름 · 예약번호 · 연락처, 0028)은 글자 수 · 해시만, 그 밖(메모 본문)은 가린 글도(결정 88 = 가)
  foreach m in array coalesce(masks, '{}') loop
    if private.audit_pmatch(p, string_to_array(ltrim(m, '!'), '.')) then
      return case when left(m, 1) = '!' then private.audit_mark(v) else private.audit_mark_t(v) end;
    end if;
  end loop;
  if jsonb_typeof(v) <> 'object' then return v; end if;
  out := v;
  for k in select jsonb_object_keys(v) loop
    if right(k, 6) = '__prev' then out := out - k; continue; end if;
    foreach m in array coalesce(masks, '{}') loop
      ma := string_to_array(ltrim(m, '!'), '.');
      if cardinality(ma) = cardinality(p) + 1 and private.audit_pmatch(p || k, ma) then
        out := jsonb_set(out, array[k], case when left(m, 1) = '!' then private.audit_mark(v -> k) else private.audit_mark_t(v -> k) end); exit;
      end if;
    end loop;
  end loop;
  return out;
end $f$;

-- 이력 배열에서 새로 붙은 줄만(최대 5)
create or replace function private.audit_hist_new(o jsonb, n jsonb)
returns jsonb language sql immutable set search_path = '' as $f$
  select case when jsonb_typeof(n) <> 'array' then n
              else (select coalesce(jsonb_agg(e order by x), '[]'::jsonb) from (
                      select t.e, t.x from jsonb_array_elements(n) with ordinality t(e, x)
                       where jsonb_typeof(o) <> 'array' or not (o @> jsonb_build_array(t.e))
                       order by t.x limit 5) s) end
$f$;

-- 바뀐 칸 찾기(설계 2-3): 맨 위 칸 + 둘 다 객체면 한 단계 안. 이력 배열은 새 줄만, 메타 칸 · __prev 칸은 뺀다
-- 돌려줌: {paths: [...], pk: [[..],..], b: {...}, a: {...}}
create or replace function private.audit_diff(o jsonb, n jsonb, masks text[], hist text[], meta text[], deep boolean)
returns jsonb language plpgsql immutable set search_path = '' as $f$
declare
  k text; k2 text; ov jsonb; nv jsonb; ov2 jsonb; nv2 jsonb;
  paths text[] := '{}'; pk jsonb := '[]'; b jsonb := '{}'; a jsonb := '{}';
begin
  o := case when jsonb_typeof(o) = 'object' then o else '{}'::jsonb end;
  n := case when jsonb_typeof(n) = 'object' then n else '{}'::jsonb end;
  for k in select x from (select jsonb_object_keys(o) x union select jsonb_object_keys(n)) s order by 1 loop
    continue when k = any(meta) or right(k, 6) = '__prev';
    ov := o -> k; nv := n -> k;
    continue when ov is not distinct from nv;
    if k = any(hist) then
      paths := paths || k;
      a := a || jsonb_build_object(k, private.audit_mval(array[k], private.audit_hist_new(ov, nv), masks));
      continue;
    end if;
    if deep and jsonb_typeof(ov) = 'object' and jsonb_typeof(nv) = 'object' then
      for k2 in select x from (select jsonb_object_keys(ov) x union select jsonb_object_keys(nv)) s order by 1 loop
        continue when right(k2, 6) = '__prev' or k2 = any(meta);
        ov2 := ov -> k2; nv2 := nv -> k2;
        continue when ov2 is not distinct from nv2;
        paths := paths || (k || '.' || k2);
        pk := pk || jsonb_build_array(jsonb_build_array(k, k2));
        if ov2 is not null then b := b || jsonb_build_object(k, coalesce(b -> k, '{}'::jsonb) || jsonb_build_object(k2, private.audit_mval(array[k, k2], ov2, masks))); end if;
        if nv2 is not null then a := a || jsonb_build_object(k, coalesce(a -> k, '{}'::jsonb) || jsonb_build_object(k2, private.audit_mval(array[k, k2], nv2, masks))); end if;
      end loop;
    else
      paths := paths || k;
      pk := pk || jsonb_build_array(jsonb_build_array(k));
      if ov is not null then b := b || jsonb_build_object(k, private.audit_mval(array[k], ov, masks)); end if;
      if nv is not null then a := a || jsonb_build_object(k, private.audit_mval(array[k], nv, masks)); end if;
    end if;
  end loop;
  return jsonb_build_object('paths', to_jsonb(paths), 'pk', pk, 'b', b, 'a', a);
end $f$;

drop function if exists private.audit_strip(jsonb, text[], text[]);   -- 초안(시험 DB 전) 모양
drop function if exists private.audit_unmask(jsonb, jsonb);
-- 판 보관용으로 빼는 칸: 가릴 칸(메모) · __prev · 손님 정보 이름의 칸(어느 깊이든, 4단계까지). 돌려줌 {data, stripped: [[경로],..]}
create or replace function private.audit_hit(p text[], masks text[])
returns boolean language sql immutable set search_path = '' as $f$
  select right(p[cardinality(p)], 6) = '__prev'
      or p[cardinality(p)] = any(array['guest','guestName','name','name_raw','resNo','res_no','resno','phone','phone1','phone2','tel','mobile','contact','booker','bookerName'])
      or exists (select 1 from unnest(coalesce(masks, '{}')) m where private.audit_pmatch(p, string_to_array(ltrim(m, '!'), '.')))
$f$;
create or replace function private.audit_strip_v(v jsonb, masks text[], p text[])
returns jsonb language sql immutable set search_path = '' as $f$
  select case when jsonb_typeof(v) <> 'object' then v else coalesce((
    select jsonb_object_agg(e.k, case when jsonb_typeof(e.x) = 'object' and cardinality(p) < 4 then private.audit_strip_v(e.x, masks, p || e.k) else e.x end)
      from jsonb_each(v) e(k, x) where not private.audit_hit(p || e.k, masks)), '{}'::jsonb) end
$f$;
create or replace function private.audit_strip_p(v jsonb, masks text[], p text[])
returns jsonb language sql immutable set search_path = '' as $f$
  select case when jsonb_typeof(v) <> 'object' then '[]'::jsonb else coalesce((
    select jsonb_agg(z.e) from (
      select to_jsonb(p || e.k) e from jsonb_each(v) e(k, x) where private.audit_hit(p || e.k, masks)
      union all
      select jsonb_array_elements(private.audit_strip_p(e.x, masks, p || e.k)) from jsonb_each(v) e(k, x)
       where jsonb_typeof(e.x) = 'object' and cardinality(p) < 4 and not private.audit_hit(p || e.k, masks)) z), '[]'::jsonb) end
$f$;
create or replace function private.audit_strip(v jsonb, masks text[])
returns jsonb language sql immutable set search_path = '' as $f$
  select jsonb_build_object('data', private.audit_strip_v(v, masks, '{}'), 'stripped', private.audit_strip_p(v, masks, '{}'))
$f$;

revoke execute on function private.audit_mark(jsonb), private.audit_redact(text), private.audit_mark_t(jsonb), private.audit_pmatch(text[], text[]), private.audit_mval(text[], jsonb, text[]),
  private.audit_hist_new(jsonb, jsonb), private.audit_diff(jsonb, jsonb, text[], text[], text[], boolean),
  private.audit_hit(text[], text[]), private.audit_strip_v(jsonb, text[], text[]), private.audit_strip_p(jsonb, text[], text[]),
  private.audit_strip(jsonb, text[]) from public, anon, authenticated;

-- 3) 감사 트리거 ---------------------------------------------------------------------
create or replace function private.biz_audit_row()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  t record; c record; ac jsonb; r jsonb; o jsonb; n jsonb; full_o jsonb; full_n jsonb;
  vtbl text := tg_table_schema || '.' || tg_table_name;
  vcol text; vid text; vbr text; vroom text; vlabel text; vop text; vdepts text[]; vmasks text[]; vhist text[];
  meta text[]; big boolean := false; u bigint; new_id bigint; vdh text; s jsonb; k text;
  nm constant jsonb := '{"insert":"추가","update":"고침","delete":"지움"}';
begin
  select * into t from private.audit_tables where tbl = vtbl;
  full_o := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  full_n := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  vbr := coalesce(full_n ->> 'branch_id', full_o ->> 'branch_id', private.fb_branch());
  if coalesce(t.jdoc, false) then
    vcol := coalesce(full_n ->> 'col', full_o ->> 'col');
    vid := coalesce(full_n ->> 'id', full_o ->> 'id');
    o := full_o -> 'data'; n := full_n -> 'data';
    vhist := '{log,hist,edits}';
    meta := array['updatedAt'];
  else
    vcol := null;
    select string_agg(coalesce(full_n, full_o) ->> x, '|' order by i) into vid from unnest(coalesce(t.pk_cols, '{}')) with ordinality q(x, i);
    vid := coalesce(vid, '');
    o := full_o; n := full_n;
    vhist := '{}';
    meta := array['updated_at', 'updated_by', 'version'];
  end if;
  select * into c from private.audit_cols where col = vcol;     -- 없으면 모든 칸이 null(표 기록 · 등록 안 된 모음)
  if coalesce(t.jdoc, false) then vmasks := coalesce(c.masks, '{}'); vhist := coalesce(c.hist, vhist);
  else vmasks := coalesce(t.masks, '{}'); end if;
  vop := lower(tg_op);
  r := private.audit_diff(o, n, vmasks, vhist, meta, coalesce(t.jdoc, false));
  if vop = 'update' and jsonb_array_length(r -> 'paths') = 0 then return null; end if;   -- 메타 칸만 바뀜
  if octet_length((r -> 'b')::text) + octet_length((r -> 'a')::text) > 65536 then big := true; end if;

  ac := private.ops_actor();
  -- 부서(설계 3장)
  if coalesce(t.jdoc, false) then
    vdepts := case when c.col is null then array['FO'] else c.depts end;
    if vcol = 'tasks' then
      vdepts := array[coalesce(n, o) ->> 'fromDept', coalesce(n, o) ->> 'toDept'];
    elsif vcol = 'roomNotes' then
      select array_agg(distinct split_part(x, '.', 1)) into vdepts
        from jsonb_array_elements_text(r -> 'paths') x where split_part(x, '.', 1) in ('FO', 'HK', 'FM');
    elsif vcol in ('handovers', 'handoffs', 'duty', 'daySnap') then
      vdepts := array[coalesce(n, o) ->> 'dept', coalesce(n, o) ->> 'toDept', coalesce(n, o) ->> 'role'];
    end if;
    vroom := coalesce(n ->> 'roomId', o ->> 'roomId', n ->> 'room', o ->> 'room',
                      case when vcol = 'roomNotes' then vid when vid like '%\_\_%' then split_part(vid, '__', 2) end);
  else
    vdepts := t.depts;
    vroom := case when t.room_col is not null then coalesce(full_n ->> t.room_col, full_o ->> t.room_col) end;
  end if;
  vdepts := coalesce(vdepts, '{}') || case when ac ->> 'dept' is not null then array[ac ->> 'dept'] else '{}'::text[] end;
  select coalesce(array_agg(distinct d) filter (where d in ('FO', 'HK', 'FM', 'MG')), '{}') into vdepts from unnest(vdepts) d;

  -- 동작 이름(화면 표시)
  vlabel := coalesce(c.name, t.name, coalesce(vcol, tg_table_name));
  if vcol = 'roomSvc' and jsonb_typeof(n -> 'log') = 'array' and (r -> 'paths') ? 'log' then
    vlabel := coalesce(n -> 'log' -> 0 ->> 'act', vlabel);
  elsif vcol = 'tasks' and vop = 'insert' then
    vlabel := '업무 만들기: ' || coalesce(n ->> 'title', '');
  elsif vcol = 'tasks' and (o ->> 'status') is distinct from (n ->> 'status') and vop = 'update' then
    vlabel := '업무 상태: ' || coalesce(o ->> 'status', '') || ' → ' || coalesce(n ->> 'status', '') || ' (' || coalesce(n ->> 'title', '') || ')';
  else
    vlabel := vlabel || ' ' || (nm ->> vop);
  end if;

  u := nullif(current_setting('ops.undo_of', true), '')::bigint;
  if coalesce(c.ver, false) then vdh := md5(coalesce(n, 'null'::jsonb)::text); end if;
  insert into private.biz_audit (branch_id, actor_uid, actor_name, actor_kind, actor_dept, actor_grade, tbl, col, doc_id, op,
                                 paths, pk, before, after, doc_h, depts, room, label, undo_of, too_big)
  values (vbr, auth.uid(),
          -- 서버 함수(auth.uid() 없음)는 ops.system_actor로 이름을 알릴 수 있다(예: 0041 구글 연동 = '구글 연동', 40자까지)
          case when ac ->> 'kind' = 'personal' then ac ->> 'name'
               when auth.uid() is null then left(nullif(current_setting('ops.system_actor', true), ''), 40) end,
          case when auth.uid() is null then 'system' when ac is null then 'unknown' else ac ->> 'kind' end,
          ac ->> 'dept',
          case when (ac ->> 'owner')::boolean then 'owner' when (ac ->> 'head')::boolean then 'head' when (ac ->> 'lead')::boolean then 'lead'
               when ac is not null then 'staff' end,
          vtbl, vcol, vid, case when u is not null then 'undo' else vop end,
          array(select jsonb_array_elements_text(r -> 'paths')), case when big then '[]'::jsonb else r -> 'pk' end,
          case when big then null else r -> 'b' end, case when big then null else r -> 'a' end,
          vdh, vdepts, vroom, case when u is not null then '되돌리기: ' else '' end || vlabel, u, big)
  returning id into new_id;
  if u is not null then
    update private.biz_audit set undone_by = new_id where id = u and undone_by is null;
  end if;

  -- 판 보관(V): 저장 직전 판(손님 정보 · 메모 · 이전 메모 칸 뺌), 문서마다 5판 · 30일
  if coalesce(c.ver, false) and vop in ('update', 'delete') then
    s := private.audit_strip(o, vmasks);
    insert into private.doc_versions (tbl, col, doc_id, audit_id, data, stripped)
    values (vtbl, vcol, vid, new_id, s -> 'data', s -> 'stripped');
    delete from private.doc_versions v
     where v.tbl = vtbl and v.col = vcol and v.doc_id = vid
       and (v.at < now() - interval '30 days'
            or v.id not in (select x.id from private.doc_versions x where x.tbl = vtbl and x.col = vcol and x.doc_id = vid order by x.id desc limit 5));
  end if;
  return null;
end $f$;
revoke execute on function private.biz_audit_row() from public, anon, authenticated;

-- 이전 메모(P, 결정 68 = 가): 등록된 메모 칸이 바뀌면 바로 전 글을 같은 문서 "칸__prev"에 {v, at, by}로 둔다.
-- 검사 트리거(ops_docs_guard 등)보다 이름이 뒤라 검사가 끝난 값에 돈다. 화면은 아무것도 보내지 않는다(추가 누름 0)
create or replace function private.memo_prev()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  ms text[]; m text; ma text[]; p text[]; pp text[]; k text; ov jsonb; nv jsonb; ac jsonb;
begin
  select masks into ms from private.audit_cols where col = new.col;
  if ms is null or cardinality(ms) = 0 then return new; end if;
  foreach m in array ms loop
    ma := string_to_array(m, '.');
    for k in select x from (select jsonb_object_keys(case when jsonb_typeof(new.data) = 'object' then new.data else '{}'::jsonb end) x
                            union select jsonb_object_keys(case when jsonb_typeof(old.data) = 'object' then old.data else '{}'::jsonb end)) s
              where (ma[1] = '*' and right(x, 6) <> '__prev') or x = ma[1] loop
      p := array[k] || ma[2:];
      pp := p[1:cardinality(p) - 1] || (p[cardinality(p)] || '__prev');
      if cardinality(p) > 1 and jsonb_typeof(new.data #> p[1:cardinality(p) - 1]) is distinct from 'object' then
        -- 메모가 든 칸(예: memo)을 통째로 지움 → 그 칸 옆 "memo__prev"에 지우기 전 칸을 둔다(그 칸이 있던 자리가 객체일 때)
        if jsonb_typeof(old.data #> p[1:cardinality(p) - 1]) = 'object' and old.data #> p is not null
           and (cardinality(p) = 2 or jsonb_typeof(new.data #> p[1:cardinality(p) - 2]) = 'object') then
          ac := coalesce(ac, private.ops_actor());
          new.data := jsonb_set(new.data, p[1:cardinality(p) - 2] || (p[cardinality(p) - 1] || '__prev'),
            jsonb_build_object('v', (select coalesce(jsonb_object_agg(e.k, e.x), '{}'::jsonb) from jsonb_each(old.data #> p[1:cardinality(p) - 1]) e(k, x) where right(e.k, 6) <> '__prev'),
                               'at', (extract(epoch from now()) * 1000)::bigint, 'by', case when ac ->> 'kind' = 'personal' then ac ->> 'name' end));
        end if;
        continue;
      end if;
      ov := old.data #> p; nv := new.data #> p;
      if ov is distinct from nv then
        if ov is not null and ov <> 'null'::jsonb then
          ac := coalesce(ac, private.ops_actor());
          new.data := jsonb_set(new.data, pp, jsonb_build_object('v', ov, 'at', (extract(epoch from now()) * 1000)::bigint,
                                                                 'by', case when ac ->> 'kind' = 'personal' then ac ->> 'name' end));
        end if;
      elsif new.data #> pp is null and old.data #> pp is not null then
        new.data := jsonb_set(new.data, pp, old.data #> pp);       -- 메모를 안 바꾸고 칸을 통째로 저장해도 이전 메모는 남긴다
      end if;
    end loop;
  end loop;
  return new;
end $f$;
revoke execute on function private.memo_prev() from public, anon, authenticated;

-- 4) 붙이기(설계 2-5): 앞으로 새 표 · 새 모음은 자기 규칙 파일 끝에서 부른다 -------------------
create or replace function private.audit_attach(p_tbl text, p_name text, p_depts text[], p_room_col text default null, p_masks text[] default '{}')
returns void language plpgsql security definer set search_path = '' as $f$
declare rel regclass := to_regclass(p_tbl); pkc text[]; sch text; tn text; jd boolean;
begin
  if rel is null then raise notice '감사 기록: 표 %이(가) 없어 건너뜀', p_tbl; return; end if;
  select n.nspname, c.relname into sch, tn from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.oid = rel;
  select coalesce(array_agg(a.attname::text order by k.i), '{}') into pkc
    from pg_index x cross join lateral unnest(x.indkey) with ordinality k(attnum, i)
    join pg_attribute a on a.attrelid = x.indrelid and a.attnum = k.attnum
   where x.indrelid = rel and x.indisprimary;
  jd := exists (select 1 from pg_attribute a where a.attrelid = rel and a.attname = 'data' and not a.attisdropped)
    and exists (select 1 from pg_attribute a where a.attrelid = rel and a.attname = 'col' and not a.attisdropped);
  insert into private.audit_tables (tbl, name, depts, room_col, pk_cols, masks, jdoc)
  values (sch || '.' || tn, p_name, coalesce(p_depts, '{}'), p_room_col, pkc, coalesce(p_masks, '{}'), jd)
  on conflict (tbl) do update set name = excluded.name, depts = excluded.depts, room_col = excluded.room_col,
    pk_cols = excluded.pk_cols, masks = excluded.masks, jdoc = excluded.jdoc;   -- 가릴 칸은 부를 때마다 통째로(더하기는 audit_mask)
  execute format('drop trigger if exists zz_biz_audit on %I.%I', sch, tn);
  execute format('create trigger zz_biz_audit after insert or update or delete on %I.%I for each row execute function private.biz_audit_row()', sch, tn);
end $f$;
create or replace function private.audit_mask(p_tbl text, p_cols text[])
returns void language sql security definer set search_path = '' as $f$
  update private.audit_tables set masks = (select array(select distinct x from unnest(masks || p_cols) x order by 1))
   where tbl = (select n.nspname || '.' || c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.oid = to_regclass(p_tbl));
$f$;
create or replace function private.audit_col(p_col text, p_name text, p_depts text[], p_masks text[] default '{}', p_ver boolean default false, p_append_only boolean default false)
returns void language sql security definer set search_path = '' as $f$
  insert into private.audit_cols (col, name, depts, masks, ver, append_only) values (p_col, p_name, coalesce(p_depts, '{}'), coalesce(p_masks, '{}'), p_ver, p_append_only)
  on conflict (col) do update set name = excluded.name, depts = excluded.depts, masks = excluded.masks, ver = excluded.ver, append_only = excluded.append_only;
$f$;
revoke execute on function private.audit_attach(text, text, text[], text, text[]), private.audit_mask(text, text[]),
  private.audit_col(text, text, text[], text[], boolean, boolean) from public, anon, authenticated;

-- 모음 등록(담당 부서 · 메모 칸 · 판 보관 · 추가만). 메모 칸 목록 = 설계 4장(확인한 것)
select private.audit_col('roomSvc',    '청소 기록',        array['HK','FO'], array['memo.text','reply.items']);
select private.audit_col('deliveries', '불출',            array['HK'],      array['other','done.note','fail.why']);
select private.audit_col('stock',      '재고',            array['HK'],      array['dry']);
select private.audit_col('lostFound',  '분실물',          array['HK'],      array['item']);
select private.audit_col('linenCfg',   '린넨 기준표',      array['HK']);
select private.audit_col('tasks',      '업무',            array['FO'],      array['detail']);
select private.audit_col('taskEvents', '업무 이력',        array['FO'],      array['note'], false, true);
select private.audit_col('ooo',        '판매 중지',        array['FM','FO'], array['why']);
select private.audit_col('roomNotes',  '객실 비고',        array['FO'],      array['*.text']);
select private.audit_col('handovers',  '인수인계',         array['FO'],      array['memo','why'], false, true);
select private.audit_col('handoffs',   '전달',            array['FO'],      array['items'], false, true);
select private.audit_col('duty',       '근무 시작 · 마감',  array['FO'],      '{}', false, true);
select private.audit_col('daySnap',    '하루 기록',        array['FO'],      '{}', false, true);
select private.audit_col('roomDays',   '객실 상태(예약표)', array['FO'],      '{}', true);
select private.audit_col('stayIndex',  '예약표 기간',      array['FO'],      '{}', true);
select private.audit_col('manualStays','직접 넣은 투숙',    array['FO'],      array['memo']);
select private.audit_col('property',   '객실 · 지점 정보',  array['FO'],      array['*.memo'], true);
select private.audit_col('settings',   '설정',            array['FO'],      '{}', true);
select private.audit_col('staff',      '직원 목록(예전)',   array['FO']);
select private.audit_col('tpl',        '고객 응대 템플릿',  array['FO']);
select private.audit_col('tplVar',     '템플릿 값',        array['FO']);
select private.audit_col('salesMonth', '월 매출',          array['FO'],      '{}', true);
select private.audit_col('salesClose', '월 마감 기록',      array['FO'],      '{}', false, true);
select private.audit_col('naIssue',    '야간 특이사항',     array['FO'],      array['content','action','remark','handler']);
select private.audit_col('naImport',   '야간 가져오기',     array['FO']);
select private.audit_col('naErr',      '예약 오류',        array['FO']);
-- na_docs 모음(야간 검수 서버 4개)
select private.audit_col('teamConfig',      '야간 팀 설정',   array['FO']);
select private.audit_col('staffAttrConfig', '야간 기입자 설정', array['FO']);
select private.audit_col('lounge',          '팀 라운지 글',   array['FO'], array['text']);
select private.audit_col('loungeReplies',   '팀 라운지 답글', array['FO'], array['text']);

-- 표에 붙이기. 0028 guest_info는 값 없이 칸 이름만(손님 이름 · 예약번호 · 연락처 · 출처)
select private.audit_attach('public.ops_docs',           '업무 문서', array['FO']);
select private.audit_attach('public.na_docs',            '야간 검수', array['FO']);
select private.audit_attach('public.settle_config',      '정산 기준값', array['FO']);
select private.audit_attach('public.settle_issues',      '정산 특이사항', array['FO'], 'room', array['cause','action','evidence_note']);
select private.audit_attach('public.settle_runs',        '정산 실행', array['FO']);
select private.audit_attach('public.settle_results',     '정산 결과', array['FO']);
select private.audit_attach('public.settle_files',       '정산 파일 지문', array['FO']);
select private.audit_attach('public.settle_month_close', '정산 월 마감', array['FO']);
select private.audit_attach('public.guest_info',         '예약자 정보', array['FO'], 'room_id',
                            array['!name','!res_no','!phone1','!phone2','!phone1_src','!phone2_src']);   -- "!" = 값 없이 칸 이름만(0028 조건 3)

-- 이전 메모 트리거(ops_docs · na_docs)
drop trigger if exists zz_memo_prev on public.ops_docs;
create trigger zz_memo_prev before update on public.ops_docs for each row execute function private.memo_prev();
drop trigger if exists zz_memo_prev on public.na_docs;
create trigger zz_memo_prev before update on public.na_docs for each row execute function private.memo_prev();

-- 5) 읽기 ---------------------------------------------------------------------------
-- 누가 무엇을 볼 수 있나: 개인 계정만. OWNER · 책임 매니저 = 이 지점 전체, 부서장 = depts에 자기 부서가 있는 줄
create or replace function private.audit_viewer()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  if a is null or a ->> 'kind' <> 'personal' then
    raise exception '감사 기록은 개인 계정(OWNER · 책임 매니저 · 부서장)만 볼 수 있습니다' using errcode = '42501';
  end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false)) then
    raise exception '감사 기록은 OWNER · 책임 매니저 · 부서장만 볼 수 있습니다' using errcode = '42501';
  end if;
  return a || jsonb_build_object('all', coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'lead')::boolean, false),
                                 'branch', private.fb_branch());
end $f$;
revoke execute on function private.audit_viewer() from public, anon;
grant execute on function private.audit_viewer() to authenticated;

-- p: {from, to (날짜 · 한국), uid, dept, room, q(동작 · 객실 · 문서), col, before_id(더 보기), limit(기본 100, 최대 500)}
create or replace function public.audit_list(p jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare v jsonb := private.audit_viewer(); lim int := least(greatest(coalesce((p ->> 'limit')::int, 100), 1), 500); rows jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(z) order by z.id desc), '[]'::jsonb) into rows from (
    select b.id, b.at, b.actor_uid, b.actor_name, b.actor_kind, b.actor_dept, b.actor_grade, b.tbl, b.col, b.doc_id, b.op,
           b.paths, b.before, b.after, b.depts, b.room, b.label, b.undo_of, b.undone_by, b.too_big,
           (select u.at from private.biz_audit u where u.id = b.undone_by) as undone_at,
           (select coalesce(u.actor_name, '공용 계정') from private.biz_audit u where u.id = b.undone_by) as undone_name
      from private.biz_audit b
     where b.branch_id = v ->> 'branch'
       and ((v ->> 'all')::boolean or b.depts @> array[v ->> 'dept'])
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

-- 6) 되돌리기 -------------------------------------------------------------------------
-- 원래 줄 읽기 + 권한(설계 6-1 ①): 본인(개인 계정) · 그 줄 부서(actor_dept)의 부서장 · OWNER. 책임 매니저는 본인 것만
create or replace function private.audit_get_for_undo(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); r private.biz_audit;
begin
  if a is null or a ->> 'kind' <> 'personal' then
    raise exception '되돌리기는 개인 계정으로만 할 수 있습니다(공용 계정 기록은 부서장에게 요청하세요)' using errcode = '42501';
  end if;
  select * into r from private.biz_audit where id = p_id and branch_id = private.fb_branch();
  if not found then raise exception '기록을 찾을 수 없습니다(1년이 지나 지워졌을 수 있습니다)' using errcode = 'P0002'; end if;
  if not (coalesce((a ->> 'owner')::boolean, false)
          or (r.actor_uid = auth.uid() and r.actor_kind = 'personal')
          or (coalesce((a ->> 'head')::boolean, false) and r.actor_dept = a ->> 'dept')) then
    raise exception '다른 직원이 한 일은 그 부서 부서장이나 OWNER에게 되돌려 달라고 요청하세요' using errcode = '42501';
  end if;
  return to_jsonb(r) || jsonb_build_object(
    'masks', to_jsonb(coalesce((select c.masks from private.audit_cols c where c.col = r.col), (select t.masks from private.audit_tables t where t.tbl = r.tbl), '{}')),
    'append_only', coalesce((select c.append_only from private.audit_cols c where c.col = r.col), false));
end $f$;
revoke execute on function private.audit_get_for_undo(bigint) from public, anon;
grant execute on function private.audit_get_for_undo(bigint) to authenticated;

-- 충돌 안내용: 그 줄 뒤에 같은 문서의 그 칸을 마지막으로 바꾼 기록(누가 · 언제)
create or replace function private.audit_last_touch(p_id bigint, p_path text)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select jsonb_build_object('id', b.id, 'at', b.at, 'name', coalesce(b.actor_name, case b.actor_kind when 'legacy' then '공용 계정(' || coalesce(b.actor_dept, '') || ')' when 'system' then '시스템' else '알 수 없음' end))
    from private.biz_audit o join private.biz_audit b on b.tbl = o.tbl and b.col is not distinct from o.col and b.doc_id = o.doc_id and b.id > o.id
   where o.id = p_id and (p_path is null or p_path = any(b.paths) or exists (select 1 from unnest(b.paths) x where x like p_path || '.%' or p_path like x || '.%'))
     and private.audit_get_for_undo(p_id) is not null
   order by b.id desc limit 1
$f$;
-- V 판 읽기(권한은 같은 판정)
create or replace function private.audit_version(p_id bigint)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select jsonb_build_object('data', v.data, 'stripped', v.stripped) from private.doc_versions v
   where v.audit_id = p_id and private.audit_get_for_undo(p_id) is not null order by v.id desc limit 1
$f$;
-- 같은 때(±5초) 같은 사람이 함께 저장한 기록 수(설계 6-3)
create or replace function private.audit_siblings(p_id bigint)
returns integer language sql stable security definer set search_path = '' as $f$
  select count(*)::int from private.biz_audit o join private.biz_audit b
    on b.actor_uid is not distinct from o.actor_uid and b.id <> o.id and b.at between o.at - interval '5 seconds' and o.at + interval '5 seconds'
   where o.id = p_id and b.op <> 'undo' and private.audit_get_for_undo(p_id) is not null
$f$;
revoke execute on function private.audit_last_touch(bigint, text), private.audit_version(bigint), private.audit_siblings(bigint) from public, anon;
grant execute on function private.audit_last_touch(bigint, text), private.audit_version(bigint), private.audit_siblings(bigint) to authenticated;

-- jsonb 칸 하나 넣기 · 빼기(경로 깊이 1~2)
create or replace function private.audit_set(d jsonb, p text[], v jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $f$
begin
  if v is null then return d #- p; end if;
  if cardinality(p) > 1 and jsonb_typeof(d #> p[1:cardinality(p) - 1]) is distinct from 'object' then
    d := jsonb_set(d, p[1:cardinality(p) - 1], '{}'::jsonb, true);
  end if;
  return jsonb_set(d, p, v, true);
end $f$;
revoke execute on function private.audit_set(jsonb, text[], jsonb) from public, anon;
grant execute on function private.audit_set(jsonb, text[], jsonb) to authenticated;

-- 객체 안에 가린 메모 칸이 있는 전 값을 실제 값으로: 그 칸의 바로 전 글(__prev) 또는 지금 글 중 해시가 맞는 것. 없으면 거절
-- pv = 칸을 통째로 지울 때 남긴 "칸__prev"의 v(지우기 전 칸)
create or replace function private.audit_unmask(bv jsonb, cv jsonb, pv jsonb default null)
returns jsonb language plpgsql immutable set search_path = '' as $f$
declare k text; x jsonb; out jsonb;
begin
  if jsonb_typeof(bv) <> 'object' then return bv; end if;
  out := bv;
  for k in select jsonb_object_keys(bv) loop
    x := bv -> k;
    continue when not (jsonb_typeof(x) = 'object' and x ? '_m' and x ? 'h');
    if jsonb_typeof(cv -> (k || '__prev')) = 'object' and left(md5((cv -> (k || '__prev') -> 'v')::text), 8) = x ->> 'h' then
      out := jsonb_set(out, array[k], cv -> (k || '__prev') -> 'v');
    elsif cv -> k is not null and left(md5((cv -> k)::text), 8) = x ->> 'h' then
      out := jsonb_set(out, array[k], cv -> k);
    elsif pv -> k is not null and left(md5((pv -> k)::text), 8) = x ->> 'h' then
      out := jsonb_set(out, array[k], pv -> k);
    else
      raise exception '바로 전 메모가 남아 있지 않아 되돌릴 수 없습니다(메모는 한 단계만 돌아갑니다)' using errcode = '22023';
    end if;
  end loop;
  return out;
end $f$;
-- 되돌리기(security invoker)가 부르는 순수 함수: 값만 다루고 표를 읽지 않는다
grant execute on function private.audit_mark(jsonb), private.audit_redact(text), private.audit_mark_t(jsonb), private.audit_pmatch(text[], text[]), private.audit_mval(text[], jsonb, text[]),
  private.audit_unmask(jsonb, jsonb, jsonb) to authenticated;
revoke execute on function private.audit_unmask(jsonb, jsonb, jsonb) from public, anon;

-- p_confirm = false: 미리 보기만({ok:false, preview:true, method, paths, siblings, note})
-- p_confirm = true : 되돌리고 {ok:true, method, id(새 기록 번호)}. 못 하면 이유와 함께 예외(화면은 message를 그대로 보여 줌)
create or replace function public.audit_undo(p_id bigint, p_confirm boolean default false)
returns jsonb language plpgsql security invoker set search_path = '' as $f$
declare
  r jsonb; cur jsonb; d jsonb; p jsonb; pa text[]; bv jsonb; av jsonb; cv jsonb; prev jsonb; lt jsonb;
  meth text; vv jsonb; sp jsonb; n int; nid bigint; ms text[]; masked boolean; rest int := 0; memo int := 0;
  hist_cols constant text[] := array['taskEvents','handoffs','handovers','duty','daySnap','salesClose'];
  now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
  pkcond text; sets text;
begin
  r := private.audit_get_for_undo(p_id);
  if r ->> 'op' = 'undo' then raise exception '되돌린 기록은 다시 되돌릴 수 없습니다(필요하면 화면에서 다시 하세요)' using errcode = '22023'; end if;
  if r ->> 'undone_by' is not null then raise exception '이미 되돌린 기록입니다' using errcode = '22023'; end if;
  if r ->> 'op' = 'note' then raise exception '화면 동작 기록(내보내기 등)은 되돌릴 수 없습니다. 이미 기기로 나간 파일은 OPS가 거둘 수 없습니다' using errcode = '22023'; end if;

  -- 표마다 방법 정하기
  if r ->> 'tbl' in ('public.settle_runs', 'public.settle_results', 'public.settle_files') then
    raise exception '정산 실행 · 결과 · 파일 기록은 되돌리지 않습니다. 정산 화면에서 다시 실행하면 새 결과가 남습니다' using errcode = '22023';
  elsif r ->> 'tbl' = 'public.settle_month_close' then
    raise exception '정산 월 마감은 정산 화면의 [월 마감 취소]로 되돌립니다' using errcode = '22023';
  elsif r ->> 'tbl' = 'public.guest_info' then
    raise exception '예약자 정보는 값을 기록하지 않아 여기서 되돌릴 수 없습니다. 객실 창에서 직접 고쳐 주십시오' using errcode = '22023';
  end if;

  if r ->> 'tbl' in ('public.ops_docs', 'public.na_docs') then
    ms := array(select jsonb_array_elements_text(r -> 'masks'));
    if r ->> 'tbl' = 'public.ops_docs' then
      select o.data into cur from public.ops_docs o where o.col = r ->> 'col' and o.id = r ->> 'doc_id';
    else
      select o.data into cur from public.na_docs o where o.branch_id = r ->> 'branch_id' and o.col = r ->> 'col' and o.id = r ->> 'doc_id';
    end if;
    if r ->> 'op' = 'insert' then
      meth := case when r ->> 'col' = any(hist_cols) or coalesce((r ->> 'append_only')::boolean, false) then 'C-record'
                   when r ->> 'col' = 'tasks' then 'C-task' when r ->> 'col' = 'deliveries' then 'C-deliv' else 'R-delete' end;
    elsif r ->> 'op' = 'delete' then meth := 'R-insert';
    elsif (r ->> 'too_big')::boolean then meth := 'V';
    else meth := 'R';
    end if;
  elsif r ->> 'tbl' in ('public.settle_config', 'public.settle_issues') then
    meth := case r ->> 'op' when 'update' then 'R-row' else 'none' end;
    if meth = 'none' then raise exception '정산 기준값 · 특이사항을 새로 넣거나 지운 기록은 정산 화면에서 고쳐 주십시오' using errcode = '22023'; end if;
  else
    raise exception '이 기록(%)은 되돌리는 방법이 정해지지 않았습니다', r ->> 'tbl' using errcode = '22023';
  end if;

  if not p_confirm then
    return jsonb_build_object('ok', false, 'preview', true, 'method', left(meth, 1), 'paths', r -> 'paths', 'label', r ->> 'label',
      'siblings', private.audit_siblings(p_id),
      'note', 'OPS 안의 기록만 되돌립니다. 이미 나간 알림 · 문자 · 사람이 한 일은 되돌아가지 않습니다');
  end if;

  perform set_config('ops.undo_of', p_id::text, true);

  if meth = 'C-record' then
    if exists (select 1 from public.ops_docs o where o.col = r ->> 'col' and o.id = (r ->> 'doc_id') || '__cancel') then
      raise exception '이미 취소한 기록입니다' using errcode = '22023';
    end if;
    insert into public.ops_docs (col, id, data)
    values (r ->> 'col', (r ->> 'doc_id') || '__cancel',
            jsonb_strip_nulls(jsonb_build_object('cancelOf', r ->> 'doc_id', 'cancelAudit', p_id, 'at', now_ms,
              'propertyId', cur -> 'propertyId', 'date', cur -> 'date', 'dept', cur -> 'dept', 'taskId', cur -> 'taskId')));
  elsif meth = 'C-task' then
    if cur is null then raise exception '업무가 이미 없습니다' using errcode = 'P0002'; end if;
    if cur ->> 'status' not in ('접수', '배정', '보류') then
      raise exception '이미 진행된 업무(%)는 취소로 되돌릴 수 없습니다. 업무 화면에서 처리해 주십시오', cur ->> 'status' using errcode = '22023';
    end if;
    update public.ops_docs o set data = o.data || jsonb_build_object('status', '취소', 'updatedAt', now_ms)
     where o.col = 'tasks' and o.id = r ->> 'doc_id' and o.data = cur;
    get diagnostics n = row_count;
    if n = 0 then raise exception '되돌릴 권한이 없거나 그 사이 업무가 바뀌었습니다' using errcode = '40001'; end if;
  elsif meth = 'C-deliv' then
    if cur is null then raise exception '불출 요청이 이미 없습니다' using errcode = 'P0002'; end if;
    if cur ? 'cancel' or cur ? 'done' then raise exception '이미 끝났거나 취소된 불출입니다' using errcode = '22023'; end if;
    update public.ops_docs o set data = o.data || jsonb_build_object('cancel', jsonb_build_object('at', now_ms, 'undo', p_id), 'updatedAt', now_ms)
     where o.col = 'deliveries' and o.id = r ->> 'doc_id' and o.data = cur;
    get diagnostics n = row_count;
    if n = 0 then raise exception '되돌릴 권한이 없거나 그 사이 불출이 바뀌었습니다' using errcode = '40001'; end if;
  elsif meth = 'R-delete' then
    if r ->> 'tbl' = 'public.ops_docs' then
      delete from public.ops_docs o where o.col = r ->> 'col' and o.id = r ->> 'doc_id';
    else
      delete from public.na_docs o where o.branch_id = r ->> 'branch_id' and o.col = r ->> 'col' and o.id = r ->> 'doc_id';
    end if;
    get diagnostics n = row_count;
    if n = 0 then
      raise exception '새로 만든 것을 지우는 되돌리기는 지울 권한이 있는 사람(OWNER)만 됩니다. 화면에서 취소 · 상태 바꾸기로 처리해 주십시오' using errcode = '42501';
    end if;
  elsif meth = 'R-insert' then
    if cur is not null then raise exception '같은 문서가 이미 다시 있습니다' using errcode = '22023'; end if;
    d := '{}'::jsonb;
    for p in select jsonb_array_elements(r -> 'pk') loop
      pa := array(select jsonb_array_elements_text(p)); bv := r -> 'before' #> pa;
      if bv is not null and not (jsonb_typeof(bv) = 'object' and bv ? '_m') then d := private.audit_set(d, pa, bv); end if;
    end loop;
    if r ->> 'tbl' = 'public.ops_docs' then
      insert into public.ops_docs (col, id, data, branch_id) values (r ->> 'col', r ->> 'doc_id', d, r ->> 'branch_id');
    else
      insert into public.na_docs (branch_id, col, id, data) values (r ->> 'branch_id', r ->> 'col', r ->> 'doc_id', d);
    end if;
  elsif meth = 'V' then
    if cur is null then raise exception '문서가 이미 없습니다' using errcode = 'P0002'; end if;
    if md5(cur::text) is distinct from r ->> 'doc_h' then
      lt := private.audit_last_touch(p_id, null);
      raise exception '그 뒤에 %님이 (%) 바꿔서 되돌릴 수 없습니다', coalesce(lt ->> 'name', '다른 사람'),
        to_char((lt ->> 'at')::timestamptz at time zone 'Asia/Seoul', 'MM-DD HH24:MI') using errcode = '40001';
    end if;
    vv := private.audit_version(p_id);
    if vv is null then raise exception '보관한 판이 없습니다(30일이 지났거나 최근 5판 밖입니다)' using errcode = 'P0002'; end if;
    d := vv -> 'data';
    for sp in select jsonb_array_elements(vv -> 'stripped') loop          -- 뺀 칸(손님 정보 · 메모)은 지금 값을 그대로
      pa := array(select jsonb_array_elements_text(sp));
      if cur #> pa is not null and (cardinality(pa) = 1 or jsonb_typeof(d #> pa[1:cardinality(pa) - 1]) = 'object') then
        d := jsonb_set(d, pa, cur #> pa, true);
      end if;
    end loop;
    if r ->> 'tbl' = 'public.ops_docs' then
      update public.ops_docs o set data = d where o.col = r ->> 'col' and o.id = r ->> 'doc_id' and o.data = cur;
    else
      update public.na_docs o set data = d where o.branch_id = r ->> 'branch_id' and o.col = r ->> 'col' and o.id = r ->> 'doc_id' and o.data = cur;
    end if;
    get diagnostics n = row_count;
    if n = 0 then raise exception '되돌릴 권한이 없거나 그 사이 문서가 바뀌었습니다' using errcode = '40001'; end if;
  elsif meth = 'R' then
    if cur is null then raise exception '문서가 이미 없습니다' using errcode = 'P0002'; end if;
    d := cur;
    for p in select jsonb_array_elements(r -> 'pk') loop
      pa := array(select jsonb_array_elements_text(p));
      bv := r -> 'before' #> pa; av := r -> 'after' #> pa; cv := cur #> pa;
      masked := (jsonb_typeof(av) = 'object' and av ? '_m') or (jsonb_typeof(bv) = 'object' and bv ? '_m');
      if masked then
        -- P: 지금 글이 그 기록의 "후"와 같을 때만 바로 전 글로
        if (av is null and cv is not null) or (av is not null and (cv is null or left(md5(cv::text), 8) <> av ->> 'h')) then
          lt := private.audit_last_touch(p_id, array_to_string(pa, '.'));
          raise exception '그 뒤에 %님이 (%) 바꿔서 되돌릴 수 없습니다', coalesce(lt ->> 'name', '다른 사람'),
            coalesce(to_char((lt ->> 'at')::timestamptz at time zone 'Asia/Seoul', 'MM-DD HH24:MI'), '') using errcode = '40001';
        end if;
        if bv is null then d := d #- pa;                                -- 메모가 없던 칸 → 지움
        else
          prev := cur #> (pa[1:cardinality(pa) - 1] || (pa[cardinality(pa)] || '__prev'));
          if prev is null or left(md5((prev -> 'v')::text), 8) <> bv ->> 'h' then
            raise exception '바로 전 메모가 남아 있지 않아 되돌릴 수 없습니다(메모는 한 단계만 돌아갑니다)' using errcode = '22023';
          end if;
          d := private.audit_set(d, pa, prev -> 'v');
        end if;
        memo := memo + 1;
      else
        if private.audit_mval(pa, cv, ms) is distinct from av then
          lt := private.audit_last_touch(p_id, array_to_string(pa, '.'));
          raise exception '그 뒤에 %님이 (%) 바꿔서 되돌릴 수 없습니다', coalesce(lt ->> 'name', '다른 사람'),
            coalesce(to_char((lt ->> 'at')::timestamptz at time zone 'Asia/Seoul', 'MM-DD HH24:MI'), '') using errcode = '40001';
        end if;
        d := private.audit_set(d, pa, private.audit_unmask(bv, cv,
               cur #> (pa[1:cardinality(pa) - 1] || (pa[cardinality(pa)] || '__prev')) -> 'v'));   -- 안쪽 메모 칸은 바로 전 글 · 지금 글로 채움
        rest := rest + 1;
      end if;
    end loop;
    if rest + memo = 0 then raise exception '되돌릴 칸이 없습니다(이력 줄만 바뀐 기록)' using errcode = '22023'; end if;
    -- 이력은 지우지 않고 한 줄 덧붙인다(0020 · 0027 규칙: 청소 기록 log · 템플릿 edits)
    if r ->> 'col' = 'roomSvc' then
      d := jsonb_set(d, '{log}', (select coalesce(jsonb_agg(e order by x), '[]'::jsonb) from jsonb_array_elements(
             jsonb_build_array(jsonb_build_object('at', now_ms, 'act', '되돌리기(' || coalesce(r ->> 'label', '') || ')'))
             || case when jsonb_typeof(cur -> 'log') = 'array' then cur -> 'log' else '[]'::jsonb end) with ordinality t(e, x) where x <= 20));
    elsif r ->> 'col' in ('tpl', 'tplVar') then
      d := jsonb_set(d, '{edits}', jsonb_build_array('{}'::jsonb) || case when jsonb_typeof(cur -> 'edits') = 'array' then cur -> 'edits' else '[]'::jsonb end);
    end if;
    if r ->> 'tbl' = 'public.ops_docs' then
      d := d || jsonb_build_object('updatedAt', now_ms);
      update public.ops_docs o set data = d where o.col = r ->> 'col' and o.id = r ->> 'doc_id' and o.data = cur;
    else
      update public.na_docs o set data = d where o.branch_id = r ->> 'branch_id' and o.col = r ->> 'col' and o.id = r ->> 'doc_id' and o.data = cur;
    end if;
    get diagnostics n = row_count;
    if n = 0 then raise exception '되돌릴 권한이 없거나 그 사이 문서가 바뀌었습니다' using errcode = '40001'; end if;
  elsif meth = 'R-row' then
    pkcond := (select string_agg(format('z.%I::text = %L', x, split_part(r ->> 'doc_id', '|', i::int)), ' and ')
                 from unnest(case r ->> 'tbl' when 'public.settle_config' then array['branch_id','key'] else array['id'] end) with ordinality q(x, i));
    sets := ''; d := '{}'::jsonb;
    for p in select jsonb_array_elements(r -> 'pk') loop
      pa := array(select jsonb_array_elements_text(p));
      bv := r -> 'before' -> pa[1]; av := r -> 'after' -> pa[1];
      continue when (jsonb_typeof(av) = 'object' and av ? '_m') or (jsonb_typeof(bv) = 'object' and bv ? '_m');
      sets := sets || case when sets = '' then '' else ', ' end || format('%I = (jsonb_populate_record(null::%s, %L::jsonb)).%I', pa[1], r ->> 'tbl', jsonb_build_object(pa[1], bv), pa[1]);
      pkcond := pkcond || format(' and to_jsonb(z) -> %L is not distinct from %L::jsonb', pa[1], coalesce(av, 'null'::jsonb));
      rest := rest + 1;
    end loop;
    if rest = 0 then raise exception '되돌릴 수 있는 칸이 없습니다(메모 칸은 정산 특이사항 이력에서 확인해 주십시오)' using errcode = '22023'; end if;
    execute format('update %s as z set %s where %s', r ->> 'tbl', sets, pkcond);
    get diagnostics n = row_count;
    if n = 0 then
      lt := private.audit_last_touch(p_id, null);
      raise exception '그 뒤에 %님이 (%) 바꿨거나 되돌릴 권한이 없습니다', coalesce(lt ->> 'name', '다른 사람'),
        coalesce(to_char((lt ->> 'at')::timestamptz at time zone 'Asia/Seoul', 'MM-DD HH24:MI'), '-') using errcode = '40001';
    end if;
  end if;

  perform set_config('ops.undo_of', '', true);
  return jsonb_build_object('ok', true, 'method', left(meth, 1), 'memo', memo, 'fields', rest);
exception when others then
  perform set_config('ops.undo_of', '', true);
  raise;
end $f$;
revoke execute on function public.audit_undo(bigint, boolean) from public, anon;
grant execute on function public.audit_undo(bigint, boolean) to authenticated;

-- 6-1) 화면 동작 기록(Ops 요청 2026-12-08, CSV 설계 docs/자료-내보내기-CSV-설계.md Q2 = 가): 표 저장이 없어 트리거로 안 잡히는 동작
--   (CSV 내보내기 등)을 화면이 한 줄 남긴다. 화면: OPS.Audit.note("export", {kind, from, to, rows}) → web/audit.js
--   받는 칸만(허용 목록): kind · from · to · rows · n · target · room · dept · fmt. 글자 값 60자까지, 7자리 넘는 숫자 줄(전화 · 예약번호 꼴)은 거절 — 손님 정보 값을 넣지 못하게
--   누가: 로그인한 직원 누구나(공용 계정도 남김 — 그 경우 이름 없음). 읽기 · 보관은 다른 감사 줄과 같다(1년). 되돌리기 없음
create or replace function public.audit_note(p_act text, p jsonb default '{}')
returns bigint language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor(); k text; v jsonb; nid bigint; dd text[];
  allow constant text[] := array['kind','from','to','rows','n','target','room','dept','fmt'];
begin
  if a is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  if p_act is null or p_act !~ '^[a-z][a-z0-9_-]{1,30}$' then raise exception '동작 이름 형식이 맞지 않습니다' using errcode = '22023'; end if;
  p := coalesce(p, '{}'::jsonb);
  if jsonb_typeof(p) <> 'object' then raise exception '기록 내용은 객체여야 합니다' using errcode = '22023'; end if;
  for k, v in select e.key, e.value from jsonb_each(p) e loop
    if not (k = any(allow)) then raise exception '기록할 수 없는 칸입니다(%)', k using errcode = '22023'; end if;
    if jsonb_typeof(v) not in ('string', 'number', 'boolean', 'null') then raise exception '칸 %은(는) 글자 · 숫자만 됩니다', k using errcode = '22023'; end if;
    if jsonb_typeof(v) = 'string' and (length(v #>> '{}') > 60 or (v #>> '{}') ~ '[0-9]{7,}' or (v #>> '{}') ~ '[0-9]{2,4}[- ][0-9]{3,4}[- ][0-9]{4}') then
      raise exception '칸 %의 값은 기록할 수 없습니다(긴 숫자 · 60자 넘음)', k using errcode = '22023';
    end if;
  end loop;
  dd := array(select distinct x from unnest(array[a ->> 'dept', p ->> 'dept']) x where x in ('FO', 'HK', 'FM', 'MG'));
  insert into private.biz_audit (branch_id, actor_uid, actor_name, actor_kind, actor_dept, actor_grade, tbl, col, doc_id, op, paths, after, depts, room, label)
  values (private.fb_branch(), auth.uid(), case when a ->> 'kind' = 'personal' then a ->> 'name' end, a ->> 'kind', a ->> 'dept',
          case when (a ->> 'owner')::boolean then 'owner' when (a ->> 'head')::boolean then 'head' when (a ->> 'lead')::boolean then 'lead' else 'staff' end,
          'screen', p_act, coalesce(p ->> 'kind', p_act), 'note', array(select jsonb_object_keys(p)), p, dd, p ->> 'room',
          case p_act when 'export' then '내보내기: ' || coalesce(p ->> 'kind', '') || coalesce(' ' || (p ->> 'rows') || '줄', '')
                     else '화면 동작: ' || p_act || coalesce(' ' || (p ->> 'kind'), '') end)
  returning id into nid;
  return nid;
end $f$;
revoke execute on function public.audit_note(text, jsonb) from public, anon;
grant execute on function public.audit_note(text, jsonb) to authenticated;

-- 7) 자동 삭제(결정 63 = 가 · 결정 67 = 가) -------------------------------------------------
create or replace function private.biz_audit_purge()
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare n1 bigint := 0; n2 bigint := 0; n3 bigint; k bigint;
begin
  loop
    delete from private.biz_audit where id in (select id from private.biz_audit where at < now() - interval '1 year' limit 10000);
    get diagnostics k = row_count; n1 := n1 + k; exit when k < 10000;
  end loop;
  loop
    delete from public.audit_logs where id in (select id from public.audit_logs where at < now() - interval '1 year' limit 10000);
    get diagnostics k = row_count; n2 := n2 + k; exit when k < 10000;
  end loop;
  delete from private.doc_versions where at < now() - interval '30 days';
  get diagnostics n3 = row_count;
  insert into private.audit_purge_log (kind, n) values ('biz_audit', n1), ('audit_logs', n2), ('doc_versions', n3);
  delete from private.audit_purge_log where at < now() - interval '1 year';
  return jsonb_build_object('biz_audit', n1, 'audit_logs', n2, 'doc_versions', n3);
end $f$;
revoke execute on function private.biz_audit_purge() from public, anon, authenticated;

-- 삭제 예정 30일이 지난 계정만 실제로 지운다(계정 표 → 로그인 계정). 업무 기록은 남는다
create or replace function private.staff_purge()
returns integer language plpgsql security definer set search_path = '' as $f$
declare x record; n int := 0;
begin
  for x in select p.user_id, p.branch_id, p.login_id, p.name, p.title, p.role::text as role, d.code
             from public.profiles p left join public.departments d on d.id = p.dept_id
            where p.delete_at is not null and p.delete_at <= now() and not p.active and p.role::text <> 'super_admin' loop
    delete from public.profiles where user_id = x.user_id and delete_at <= now() and not active;
    continue when not found;
    delete from auth.users where id = x.user_id;
    insert into public.audit_logs (branch_id, actor_id, action, target_type, target_id, before, after)
    values (x.branch_id, null, 'staff_delete', 'profile', x.user_id::text,
            jsonb_build_object('login_id', x.login_id, 'name', x.name, 'title', x.title, 'dept', x.code, 'role', x.role),
            jsonb_build_object('by', 'staff_purge', 'after_days', 30));
    n := n + 1;
  end loop;
  insert into private.audit_purge_log (kind, n) values ('staff', n);
  return n;
end $f$;
revoke execute on function private.staff_purge() from public, anon, authenticated;

-- 예약 작업(pg_cron, 결정 71). 시각은 UTC: 19:20 = 한국 04:20, 19:30 = 한국 04:30
create extension if not exists pg_cron;
select cron.schedule('biz_audit_purge', '20 19 * * *', 'select private.biz_audit_purge()');
select cron.schedule('staff_purge', '30 19 * * *', 'select private.staff_purge()');
