-- 0095 객실 도어락 비번 — 보기 · 고치기 · 붙여 넣기 저장
-- 근거: CLAUDE.md "안정성 우선 규칙" 개인정보 줄 아래 결정 448 = 나 · 449 = 가 · 450 = 다 · 451 = 가 · 452 = 가
--       (2026-12-22 대표, Ops 11기 채팅 원문 "450 다 나머지 가" — 앞선 원문 "비밀번호 넣어줘도되는데 이제 수정도가능하게 구현해 두고. /
--        보는건 키핑 부서장 하우스맨 / 프론트 시설 전체 이렇게만"). 12/7 결정 ③ "도어락 번호는 저장하지 않는다"를 이만큼 바꾼다.
--       승인 범위: 시험 DB 진행 · PR 합치기. 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림.
--
-- 만드는 것(새 것만 — 기존 표 · 함수는 고치지 않는다)
-- 1) 표 private.door_pw(지점 · 방 → 비번 한 칸). private 스키마라 앱이 직접 읽거나 쓰지 못한다 — 아래 함수로만.
--    0039 감사 트리거(zz_biz_audit)는 붙이지 않는다(번호 값이 biz_audit에 들어가지 않게). 옛 번호는 남기지 않는다(덮어씀). 기간 삭제 없음(방 정보).
-- 2) 누가(서버 판정 = profiles의 실제 부서 코드. ops_actor는 관리 비-OWNER를 FO로 바꿔 쓰므로 여기서는 쓰지 않는다)
--    개인 계정 · 활성 · 같은 지점만(공용 PIN(legacy) 계정 · 비활성 · 다른 지점 = 못 봄, 449 = 가)
--    OWNER(super_admin)        봄 · 고침(452 = 가)
--    프론트(FO) 전원 · 시설(FM) 전원  봄 · 고침
--    키핑(HK) 부서장(dept_admin) · 직급 '하우스맨'  봄 · 고침. 담당 동(home_b)이 있으면 그 동 방만(결정 200 · 202와 같은 방향). 룸메이드(그 밖 키핑) = 못 봄
--    관리(MG, OWNER 아님)       보기만(452 = 가)
-- 3) 함수(security definer, 로그인 사용자만 실행)
--    public.door_pw_can()               → {view, edit, b}  화면이 단추를 보일지 정함
--    public.door_pw_list()              → 볼 수 있는 방의 [{room, pw, at, by}]
--    public.door_pw_set(방, 비번)        → 한 방 저장(빈 값 = 지움). 같으면 아무것도 안 함
--    public.door_pw_bulk(줄들)           → 붙여 넣기 저장 [{room, pw}] 최대 400줄 → {new, changed, same, cleared}
--    비번 모양 = 숫자 · * · # · - 1~16자. 방 = 그 지점 property.main rooms에 있는 id만
-- 4) 감사 기록(값 없음): 한 방 고침 = biz_audit op 'note' 한 줄 "1203호 도어락 비번 바뀜"(새로 · 지움), after = {kind, room}.
--    붙여 넣기 = 한 줄 "도어락 비번 n실 바뀜(붙여 넣기) · 1203 · 1204 …", after = {kind 'bulk', new, changed, rooms(호수)}. 번호 값은 어디에도 없다. 조회 기록 없음(Ops 답 (b))
-- 되돌리기: supabase/rollback/0095_door_pw.down.sql. 여러 번 돌려도 같다(if not exists · create or replace).
-- 시험: tools/qa/sql/0095-door-pw-test.sql(시험 DB, 끝에서 되돌림) · tools/qa/sql/local-pg.sh로 로컬 PG에서도 같은 시험

create table if not exists private.door_pw (
  branch_id text not null,
  room_id text not null,
  pw text not null,
  updated_by uuid,
  updated_name text,
  updated_at timestamptz not null default now(),
  primary key (branch_id, room_id)
);
alter table private.door_pw drop constraint if exists door_pw_shape;
alter table private.door_pw add constraint door_pw_shape check (pw ~ '^[0-9*#-]{1,16}$' and room_id ~ '^[a-z]+-[0-9A-Za-z]{1,8}$');
revoke all on private.door_pw from public, anon, authenticated;
comment on table private.door_pw is '객실 도어락 비번(0095, 결정 448). 함수로만 읽고 쓴다. 감사 트리거 없음 — 바뀜 사실만 biz_audit note로. 옛 번호 남기지 않음';

-- 누구인가: {ok, view, edit, branch, b(키핑 담당 동 또는 null), uid, name, dept, grade}
create or replace function private.door_who()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare u uuid := auth.uid(); p record; own boolean; v boolean := false; e boolean := false; hb text;
begin
  if u is null then return jsonb_build_object('ok', false); end if;
  select pr.name, pr.role::text as role, pr.title, pr.branch_id, pr.home_b, dp.code into p
    from public.profiles pr left join public.departments dp on dp.id = pr.dept_id
   where pr.user_id = u and pr.active;
  if not found then return jsonb_build_object('ok', false); end if;   -- 공용 PIN(legacy) · 비활성: profiles 줄 없음 → 못 봄
  own := p.role = 'super_admin';
  if own or p.code in ('FO', 'FM') then v := true; e := true;
  elsif p.code = 'MG' then v := true;
  elsif p.code = 'HK' and (p.role = 'dept_admin' or btrim(coalesce(p.title, '')) = '하우스맨') then
    v := true; e := true; hb := nullif(btrim(coalesce(p.home_b, '')), '');
  end if;
  return jsonb_build_object('ok', v, 'view', v, 'edit', e, 'branch', p.branch_id, 'b', hb, 'uid', u::text, 'name', p.name,
    'dept', case when own then 'MG' else p.code end,
    'grade', case when own then 'owner' when p.role = 'dept_admin' then 'head' else 'staff' end);
end $f$;
revoke execute on function private.door_who() from public, anon, authenticated;

-- 그 지점 객실인가(+ 키핑 담당 동)
create or replace function private.door_room_ok(w jsonb, rid text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select rid ~ '^[a-z]+-[0-9A-Za-z]{1,8}$'
     and (w ->> 'b' is null or split_part(rid, '-', 1) = w ->> 'b')
     and exists (select 1 from public.ops_docs o where o.col = 'property' and o.id = 'main' and o.branch_id = w ->> 'branch'
                  and jsonb_typeof(o.data -> 'rooms') = 'object' and (o.data -> 'rooms') ? rid)
$f$;
revoke execute on function private.door_room_ok(jsonb, text) from public, anon, authenticated;

-- 한 방 쓰기(검사 끝난 값, 감사 없음). 돌려줌 'new' · 'changed' · 'same' · 'cleared' · 'none'
create or replace function private.door_write(w jsonb, rid text, v text)
returns text language plpgsql security definer set search_path = '' as $f$
declare cur text;
begin
  select d.pw into cur from private.door_pw d where d.branch_id = w ->> 'branch' and d.room_id = rid for update;
  if v is null then
    if cur is null then return 'none'; end if;
    delete from private.door_pw d where d.branch_id = w ->> 'branch' and d.room_id = rid; return 'cleared';
  elsif cur is null then
    insert into private.door_pw (branch_id, room_id, pw, updated_by, updated_name) values (w ->> 'branch', rid, v, (w ->> 'uid')::uuid, w ->> 'name'); return 'new';
  elsif cur = v then return 'same';
  end if;
  update private.door_pw d set pw = v, updated_by = (w ->> 'uid')::uuid, updated_name = w ->> 'name', updated_at = now()
   where d.branch_id = w ->> 'branch' and d.room_id = rid;
  return 'changed';
end $f$;
revoke execute on function private.door_write(jsonb, text, text) from public, anon, authenticated;

-- 감사 한 줄(값 없음). 한 방 = doc_id 방 · room 방, 붙여 넣기 = doc_id 'bulk' · room 없음 · after.rooms = 호수 목록(Ops 11기 답 "일괄은 'n실 바뀜' 한 줄 + 호수 목록")
create or replace function private.door_note(w jsonb, rid text, after jsonb, label text)
returns void language sql security definer set search_path = '' as $f$
  insert into private.biz_audit (branch_id, actor_uid, actor_name, actor_kind, actor_dept, actor_grade, tbl, col, doc_id, op, paths, after, depts, room, label)
  values (w ->> 'branch', (w ->> 'uid')::uuid, w ->> 'name', 'personal', w ->> 'dept', w ->> 'grade', 'door_pw', 'door_pw', coalesce(rid, 'bulk'), 'note',
          array['pw'], after,
          array(select distinct x from unnest(array[w ->> 'dept', 'FO', 'HK', 'FM']) x where x in ('FO', 'HK', 'FM', 'MG')), rid, label)
$f$;
revoke execute on function private.door_note(jsonb, text, jsonb, text) from public, anon, authenticated;

-- 한 방 저장 + 감사(바뀐 때만)
create or replace function private.door_put(w jsonb, rid text, v text)
returns text language plpgsql security definer set search_path = '' as $f$
declare k text := private.door_write(w, rid, v); no text := split_part(rid, '-', 2);
begin
  if k in ('new', 'changed', 'cleared') then
    perform private.door_note(w, rid, jsonb_build_object('kind', k, 'room', no),
      no || '호 도어락 비번 ' || case k when 'new' then '새로 넣음' when 'cleared' then '지움' else '바뀜' end);
  end if;
  return k;
end $f$;
revoke execute on function private.door_put(jsonb, text, text) from public, anon, authenticated;

-- 비번 글자 다듬기: 앞뒤 공백 · 가운데 공백 뺌. 빈 값 = null(지움). 모양이 틀리면 오류
create or replace function private.door_norm(v text)
returns text language plpgsql immutable set search_path = '' as $f$
declare t text := regexp_replace(coalesce(v, ''), '\s+', '', 'g');
begin
  if t = '' then return null; end if;
  if t !~ '^[0-9*#-]{1,16}$' then raise exception '비번은 숫자 · * · # · - 16자까지입니다' using errcode = '22023'; end if;
  return t;
end $f$;
revoke execute on function private.door_norm(text) from public, anon, authenticated;

create or replace function public.door_pw_can()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare w jsonb := private.door_who();
begin
  return jsonb_build_object('view', coalesce((w ->> 'view')::boolean, false), 'edit', coalesce((w ->> 'edit')::boolean, false), 'b', w -> 'b');
end $f$;
revoke execute on function public.door_pw_can() from public, anon;
grant execute on function public.door_pw_can() to authenticated;

create or replace function public.door_pw_list()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare w jsonb := private.door_who();
begin
  if not coalesce((w ->> 'view')::boolean, false) then raise exception '도어락 비번을 볼 권한이 없습니다' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('room', d.room_id, 'pw', d.pw, 'at', d.updated_at, 'by', d.updated_name) order by d.room_id)
                     from private.door_pw d
                    where d.branch_id = w ->> 'branch' and (w ->> 'b' is null or split_part(d.room_id, '-', 1) = w ->> 'b')), '[]'::jsonb);
end $f$;
revoke execute on function public.door_pw_list() from public, anon;
grant execute on function public.door_pw_list() to authenticated;

create or replace function public.door_pw_set(p_room text, p_pw text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare w jsonb := private.door_who(); v text; k text;
begin
  if not coalesce((w ->> 'edit')::boolean, false) then raise exception '도어락 비번을 고칠 권한이 없습니다' using errcode = '42501'; end if;
  if not private.door_room_ok(w, p_room) then raise exception '이 지점(담당 동) 객실이 아닙니다' using errcode = '22023'; end if;
  v := private.door_norm(p_pw);
  k := private.door_put(w, p_room, v);
  return jsonb_build_object('room', p_room, 'kind', k, 'pw', v);
end $f$;
revoke execute on function public.door_pw_set(text, text) from public, anon;
grant execute on function public.door_pw_set(text, text) to authenticated;

-- 붙여 넣기 저장. 한 줄이라도 틀리면 모두 거절(화면 미리보기가 먼저 거름). 같은 방 두 번 = 거절. 빈 비번 줄은 건너뜀(붙여 넣기로는 지우지 않음)
create or replace function public.door_pw_bulk(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare w jsonb := private.door_who(); r jsonb; rid text; v text; k text; seen text[] := '{}';
  n_new int := 0; n_ch int := 0; n_same int := 0; nos text[] := '{}';
begin
  if not coalesce((w ->> 'edit')::boolean, false) then raise exception '도어락 비번을 고칠 권한이 없습니다' using errcode = '42501'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then raise exception '저장할 줄이 없습니다' using errcode = '22023'; end if;
  if jsonb_array_length(p_rows) > 400 then raise exception '한 번에 400줄까지입니다' using errcode = '22023'; end if;
  for r in select x from jsonb_array_elements(p_rows) x loop
    rid := r ->> 'room';
    if rid is null or not private.door_room_ok(w, rid) then raise exception '이 지점(담당 동) 객실이 아닌 줄이 있습니다(%)', coalesce(split_part(rid, '-', 2), '?') using errcode = '22023'; end if;
    if rid = any(seen) then raise exception '같은 호수가 두 번 있습니다(%)', split_part(rid, '-', 2) using errcode = '22023'; end if;
    seen := seen || rid;
    v := private.door_norm(r ->> 'pw');
    continue when v is null;
    k := private.door_write(w, rid, v);
    if k = 'new' then n_new := n_new + 1; elsif k = 'changed' then n_ch := n_ch + 1; else n_same := n_same + 1; end if;
    if k in ('new', 'changed') then nos := nos || split_part(rid, '-', 2); end if;
  end loop;
  if n_new + n_ch > 0 then
    perform private.door_note(w, null, jsonb_build_object('kind', 'bulk', 'new', n_new, 'changed', n_ch, 'rooms', to_jsonb(nos)),
      '도어락 비번 ' || (n_new + n_ch) || '실 바뀜(붙여 넣기) · ' || array_to_string(nos[1:30], ' · ') || case when cardinality(nos) > 30 then ' 외 ' || (cardinality(nos) - 30) || '실' else '' end);
  end if;
  return jsonb_build_object('new', n_new, 'changed', n_ch, 'same', n_same);
end $f$;
revoke execute on function public.door_pw_bulk(jsonb) from public, anon;
grant execute on function public.door_pw_bulk(jsonb) to authenticated;
