-- 0117 시험 — **로컬 PostgreSQL 전용**. 저장소 맨 위에서: bash tools/qa/sql/0117-audit-strip-local.sh
-- 감사 기록에 등록된 모음 전부(audit_cols)에 무작위 문서를 넣고 · 고치고 · 지워, 옛 함수와 새 함수가 남긴 감사 기록 · 저장 직전 판이 글자까지 같은지 본다. 값은 모두 지어낸 것
\set ON_ERROR_STOP 1
create schema t; create table t.r (n serial, ok boolean, what text, note text);
create function t.ck(ok boolean, what text, note text default '') returns void language sql as $w$ insert into t.r (ok, what, note) values (coalesce(ok, false), what, note) $w$;
create function t.pick(a text[]) returns text language sql volatile as $w$ select a[1 + floor(random() * array_length(a, 1))::int] $w$;
\i supabase/rollback/0117_audit_strip_fast.down.sql
select pg_get_functiondef('private.audit_strip(jsonb,text[])'::regprocedure) old_def \gset
create table t.def (k text primary key, d text); insert into t.def values ('old', :'old_def');
\i supabase/migrations/0117_audit_strip_fast.sql
insert into t.def select 'new', pg_get_functiondef('private.audit_strip(jsonb,text[])'::regprocedure);
select t.ck(count(distinct d) = 2, '옛 · 새 함수가 서로 다른 정의') from t.def;
alter function private.audit_strip(jsonb, text[]) rename to new_strip; select d from t.def where k = 'old' \gset
:d;
alter function private.audit_strip(jsonb, text[]) rename to old_strip;
-- 무작위 문서: 그 모음의 가릴 칸 이름 · 손님 정보 이름 · 이전 메모 · 비슷하지만 아닌 이름 · 글 속에 든 이름을 여러 깊이에
create function t.doc(ms text[], depth int, p float) returns jsonb language plpgsql volatile as $w$
declare o jsonb := '{}'; i int; k text; v jsonb; seg text[]; begin
  select coalesce(array_agg(distinct s), '{x}') into seg from unnest(coalesce(ms, '{}')) m, unnest(string_to_array(ltrim(m, '!'), '.')) s where s <> '*';
  for i in 1..1 + floor(random() * 4)::int loop
    k := case when random() < p then case floor(random() * 4)::int when 0 then t.pick(array['guest','guestName','name','name_raw','resNo','res_no','resno','phone','phone1','phone2','tel','mobile','contact','booker','bookerName'])
           when 1 then t.pick(seg) when 2 then t.pick(seg) || '__prev' else t.pick(array['text__prev', 'a"b__prev', '메모__prev', 'x\y__prev']) end
         else t.pick(array['a','rooms','main-101','annex-102','st','names','phone_no','__prevx','Name','no','2026-12-29','q"r','가','day','log']) end;
    v := case floor(random() * 8)::int when 0 then to_jsonb(random()) when 1 then to_jsonb(t.pick(array['name', '"name": ', '__prev": ', 'phone": 1', '가짜', ''])) when 2 then 'null' when 3 then jsonb_build_array(t.doc(ms, 0, p), 1, 'name')
         when 4 then '{}' when 5 then 'true' else case when depth > 0 then t.doc(ms, depth - 1, p) else to_jsonb(i) end end;
    o := o || jsonb_build_object(k, v);
  end loop; return o; end $w$;
do $t$ declare c record; i int; v jsonb; a jsonb; n int := 0; bad int := 0; hit int := 0; fast int := 0; cols int := 0; f text; begin perform setseed(0.117);
  for c in select col, masks from private.audit_cols union all select '(표) ' || tbl, masks from private.audit_tables union all select '(없음)', null union all select '(깊은 가림)', '{!a,rooms.*,*.memo,a.b.c}' loop cols := cols + 1;
    for i in 1..400 loop v := t.doc(c.masks, 5, (array[0, 0, .08, .3])[1 + i % 4]); if i % 60 = 0 then v := (array['null'::jsonb, '[]'::jsonb, '3'::jsonb, null, '{}'::jsonb, '"name"'::jsonb])[1 + (i / 60) % 6]; end if;
      a := private.old_strip(v, c.masks); n := n + 1; if a::text is distinct from private.new_strip(v, c.masks)::text then bad := bad + 1; f := coalesce(f, c.col || ' ' || v::text); end if;
      if jsonb_array_length(a -> 'stripped') > 0 then hit := hit + 1; else fast := fast + 1; end if; end loop; end loop;
  perform t.ck(bad = 0 and hit > 3000 and fast > 3000 and cols > 30, '칸 빼기: 등록된 모음 · 표 전부의 무작위 문서가 옛 함수와 글자까지 같음', '모음 ' || cols || ' · 문서 ' || n || ' · 다른 것 ' || bad || ' · 뺀 칸 있음 ' || hit || ' · 없음 ' || fast || coalesce(' · ' || left(f, 300), ''));
end $t$;
-- 실제 트리거로: 같은 저장을 옛 함수 · 새 함수로 한 번씩(되돌리고 다시) 하고 남은 기록을 통째로 비교
do $x$ declare k record; begin for k in select conname, conrelid::regclass r from pg_constraint where contype = 'c' and conrelid in ('public.ops_docs'::regclass) loop execute format('alter table %s drop constraint %I', k.r, k.conname); end loop; end $x$;
alter table public.ops_docs disable trigger user; alter table public.ops_docs enable trigger zz_biz_audit;
create function t.go(k text, steps jsonb) returns jsonb language plpgsql as $w$ declare s jsonb; o jsonb; begin
  execute (select d from t.def x where x.k = go.k);
  begin
    truncate private.biz_audit cascade; truncate private.doc_versions;
    for s in select x from jsonb_array_elements(steps) x loop
      if s ->> 'op' = 'i' then insert into public.ops_docs (col, id, branch_id, data) values (s ->> 'c', 'd1', 'SEOCHO', s -> 'v') on conflict (col, id) do update set data = excluded.data;
      elsif s ->> 'op' = 'u' then update public.ops_docs set data = s -> 'v' where col = s ->> 'c' and id = 'd1'; else delete from public.ops_docs where col = s ->> 'c' and id = 'd1'; end if;
    end loop;
    o := jsonb_build_object('a', (select jsonb_agg(to_jsonb(b) - 'id' - 'at' - 'undone_by' order by b.id) from private.biz_audit b), 'v', (select jsonb_agg(to_jsonb(b) - 'id' - 'at' - 'audit_id' order by b.id) from private.doc_versions b),
      'nv', (select count(*) from private.doc_versions), 'ns', (select count(*) from private.doc_versions where jsonb_array_length(stripped) > 0), 'na', (select count(*) from private.biz_audit), 'doc', (select jsonb_agg(data order by col, id) from public.ops_docs where id = 'd1'));
    raise exception 'rb'; exception when others then if sqlerrm <> 'rb' then raise; end if; end;
  return o; end $w$;
do $t$ declare c record; i int; j int; st jsonb; a jsonb; b jsonb; bad int := 0; nv int := 0; ns int := 0; na int := 0; cols int := 0; f text; begin
  for c in select col, masks, ver from private.audit_cols order by col loop cols := cols + 1;
    for i in 1..case when c.ver then 12 else 3 end loop
      st := jsonb_build_array(jsonb_build_object('op', 'i', 'c', c.col, 'v', t.doc(c.masks, 4, .1)));
      for j in 1..7 loop st := st || jsonb_build_object('op', 'u', 'c', c.col, 'v', t.doc(c.masks, 4, (array[0, .1, .3])[1 + j % 3])); end loop; st := st || jsonb_build_object('op', 'd', 'c', c.col);
      a := t.go('old', st); b := t.go('new', st); nv := nv + (a ->> 'nv')::int; ns := ns + (a ->> 'ns')::int; na := na + (a ->> 'na')::int;
      if a::text is distinct from b::text then bad := bad + 1; f := coalesce(f, c.col); end if;
    end loop; end loop;
  perform t.ck(bad = 0 and na > 500 and nv > 200 and ns > 30, '모든 모음에 넣기 · 고치기 · 지우기: 감사 기록 · 저장 직전 판 · 문서가 통째로 같음', '모음 ' || cols || ' · 기록 ' || na || ' · 저장 직전 판 ' || nv || '(뺀 칸 있음 ' || ns || ') · 다른 것 ' || bad || coalesce(' · ' || f, ''));
end $t$;
drop function private.audit_strip(jsonb, text[]);
\i supabase/migrations/0117_audit_strip_fast.sql
\i supabase/migrations/0117_audit_strip_fast.sql
select t.ck(not exists (select 1 from unnest(array['anon', 'authenticated']) u where has_function_privilege(u, 'private.audit_strip(jsonb,text[])', 'execute')), '권한 그대로(직원 · 익명이 못 부름) · 두 번 적용해도 됨');
select case when ok then '[PASS] ' else '[FAIL] ' end || what || case when note <> '' then ' — ' || left(note, 700) else '' end from t.r order by n;
select case when bool_and(ok) then '결과: 통과 ' else '결과: 실패 ' end || count(*) filter (where ok) || '/' || count(*) from t.r;
