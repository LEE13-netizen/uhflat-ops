-- 0100 서버 규칙 보강 묶음(되돌리기 · 권한 맞춤 · 기록 가림) — 대표 결정 471 = 가(2026-12-23): 시험 DB 진행 · PR 합치기, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림
-- 0099 다음에 적용한다(guest_put_sync · gsheet_resv_confirm이 0099 판 바탕). 표 하나 더함(private.audit_key 한 줄), 업무 표 · 칸 · 자료 변경 없음. 여러 번 돌려도 같다.
--  1) 되돌리기: 청소 기록(roomSvc)이 그 방의 그날 첫 기록이어도 되돌리기가 된다(문서를 지우지 않고 그때 넣은 칸만 비움 · 이력 한 줄). 누가 되돌리나는 그대로(결정 35)
--  2) 기록 가림: 가린 칸의 비교 값 방식 · 업무 채팅 번역 칸(새 줄부터, 옛 줄은 그대로 읽고 되돌릴 수 있음)
--  3) 청소 기록 저장 전 검사(0061 판 바탕): 시설 화면이 쓰지 않는 칸 정리
--  4) 로그인 실패 세기 함수(login_fail_add, 서버 함수만)
--  5) 예약자 정보 자동 삭제에 메신저 아이디(결정 211 · 0062) · 객실 창 읽기 정의 하나로(0062 = 0068 뒤 판)
--  6) 예약표 연동: 「변경 없음」이 객실 수 표시를 지우지 않음 · [확인하고 반영] 때도 사라진 예약 표시
--  7) 휴대폰 알림: 알림 회사 주소만 등록 · 쓰는 계정에만 보냄
-- 되돌리기: supabase/rollback/0100_server_bundle.down.sql(0100 → 0099 순서로)

-- 2) 기록 가림 ------------------------------------------------------------------------
create table if not exists private.audit_key (one boolean primary key default true check (one), k text not null);
revoke all on table private.audit_key from public, anon, authenticated;
insert into private.audit_key (k) values (replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict do nothing;
-- 가린 칸의 비교 값(새 판 16자리). 옛 줄(8자리)은 audit_h_ok · audit_same이 옛 방식으로 견준다
create or replace function private.audit_h(v jsonb)
returns text language sql stable security definer set search_path = '' as $f$
  select left(encode(sha256(convert_to((select x.k from private.audit_key x) || v::text, 'UTF8')), 'hex'), 16)
$f$;
create or replace function private.audit_h_ok(v jsonb, m jsonb)
returns boolean language sql stable security definer set search_path = '' as $f$
  select v is not null and m ->> 'h' is not null and m ->> 'h' = case when length(m ->> 'h') > 8 then private.audit_h(v) else left(md5(v::text), 8) end
$f$;
create or replace function private.audit_mark(v jsonb)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select case when v is null or v = 'null'::jsonb then v
         else jsonb_build_object('_m', 1,
                'n', case when jsonb_typeof(v) = 'string' then length(v #>> '{}') else length(v::text) end,
                'h', case when current_setting('ops.audit_h', true) = 'old' then left(md5(v::text), 8) else private.audit_h(v) end) end
$f$;
alter function private.audit_mark_t(jsonb) stable;
alter function private.audit_mval(text[], jsonb, text[]) stable;
alter function private.audit_diff(jsonb, jsonb, text[], text[], text[], boolean) stable;
alter function private.audit_unmask(jsonb, jsonb, jsonb) stable;
-- 지금 값이 그 기록의 "후"와 같은가(안쪽에 가린 칸이 있는 객체 포함, 옛 줄은 옛 방식으로 한 번 더)
create or replace function private.audit_same(p text[], v jsonb, masks text[], av jsonb)
returns boolean language plpgsql volatile security definer set search_path = '' as $f$
declare ok boolean;
begin
  if private.audit_mval(p, v, masks) is not distinct from av then return true; end if;
  if coalesce(av::text, '') !~ '"_m"' then return false; end if;
  perform set_config('ops.audit_h', 'old', true);
  ok := private.audit_mval(p, v, masks) is not distinct from av;
  perform set_config('ops.audit_h', '', true);
  return ok;
end $f$;
revoke execute on function private.audit_h(jsonb), private.audit_h_ok(jsonb, jsonb), private.audit_same(text[], jsonb, text[], jsonb) from public, anon;
revoke execute on function private.audit_h(jsonb) from authenticated;
grant execute on function private.audit_h_ok(jsonb, jsonb), private.audit_same(text[], jsonb, text[], jsonb) to authenticated;   -- audit_undo가 로그인한 사람 권한으로 돈다(private는 API에 열리지 않음)

create or replace function private.audit_unmask(bv jsonb, cv jsonb, pv jsonb default null)
returns jsonb language plpgsql stable set search_path = '' as $f$
declare k text; x jsonb; out jsonb;
begin
  if jsonb_typeof(bv) <> 'object' then return bv; end if;
  out := bv;
  for k in select jsonb_object_keys(bv) loop
    x := bv -> k;
    continue when not (jsonb_typeof(x) = 'object' and x ? '_m' and x ? 'h');
    if jsonb_typeof(cv -> (k || '__prev')) = 'object' and private.audit_h_ok((cv -> (k || '__prev') -> 'v'), x) then
      out := jsonb_set(out, array[k], cv -> (k || '__prev') -> 'v');
    elsif cv -> k is not null and private.audit_h_ok((cv -> k), x) then
      out := jsonb_set(out, array[k], cv -> k);
    elsif pv -> k is not null and private.audit_h_ok((pv -> k), x) then
      out := jsonb_set(out, array[k], pv -> k);
    else
      raise exception '바로 전 메모가 남아 있지 않아 되돌릴 수 없습니다(메모는 한 단계만 돌아갑니다)' using errcode = '22023';
    end if;
  end loop;
  return out;
end $f$;

select private.audit_mask('public.chat_msgs', array['tr']);   -- 번역도 본문(body)과 같게

-- 1) 되돌리기 ------------------------------------------------------------------------
-- 그 기록 뒤에 다른 사람(그 기록을 남긴 사람이 아닌)이 같은 문서를 바꿨으면 이름 · 시각
create or replace function private.audit_other_touch(p_id bigint)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select jsonb_build_object('id', b.id, 'at', b.at, 'name', coalesce(b.actor_name, case b.actor_kind when 'legacy' then '공용 계정(' || coalesce(b.actor_dept, '') || ')' when 'system' then '시스템' else '알 수 없음' end))
    from private.biz_audit o join private.biz_audit b on b.tbl = o.tbl and b.col is not distinct from o.col and b.doc_id = o.doc_id and b.id > o.id
   where o.id = p_id and b.op <> 'note' and b.actor_uid is distinct from o.actor_uid and private.audit_get_for_undo(p_id) is not null
   order by b.id desc limit 1
$f$;
revoke execute on function private.audit_other_touch(bigint) from public, anon;
grant execute on function private.audit_other_touch(bigint) to authenticated;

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
                   when r ->> 'col' = 'roomSvc' and not coalesce((r ->> 'too_big')::boolean, false) then 'R'   -- 0100: 그날 첫 기록도 넣은 칸만 비운다(문서 · 이력은 남김)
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
    if r ->> 'op' = 'insert' then                                       -- 0100: 첫 기록은 그 뒤 다른 사람 기록이 있으면 되돌리지 않는다
      lt := private.audit_other_touch(p_id);
      if lt is not null then
        raise exception '그 뒤에 %님이 (%) 바꿔서 되돌릴 수 없습니다', lt ->> 'name', to_char((lt ->> 'at')::timestamptz at time zone 'Asia/Seoul', 'MM-DD HH24:MI') using errcode = '40001';
      end if;
    end if;
    d := cur;
    for p in select jsonb_array_elements(r -> 'pk') loop
      pa := array(select jsonb_array_elements_text(p));
      continue when r ->> 'op' = 'insert' and pa[1] in ('date', 'roomId', 'propertyId');   -- 0100: 어느 방 · 날짜인지는 남긴다
      bv := r -> 'before' #> pa; av := r -> 'after' #> pa; cv := cur #> pa;
      masked := (jsonb_typeof(av) = 'object' and av ? '_m') or (jsonb_typeof(bv) = 'object' and bv ? '_m');
      if masked then
        -- P: 지금 글이 그 기록의 "후"와 같을 때만 바로 전 글로
        if (av is null and cv is not null) or (av is not null and (cv is null or not private.audit_h_ok(cv, av))) then
          lt := private.audit_last_touch(p_id, array_to_string(pa, '.'));
          raise exception '그 뒤에 %님이 (%) 바꿔서 되돌릴 수 없습니다', coalesce(lt ->> 'name', '다른 사람'),
            coalesce(to_char((lt ->> 'at')::timestamptz at time zone 'Asia/Seoul', 'MM-DD HH24:MI'), '') using errcode = '40001';
        end if;
        if bv is null then d := d #- pa;                                -- 메모가 없던 칸 → 지움
        else
          prev := cur #> (pa[1:cardinality(pa) - 1] || (pa[cardinality(pa)] || '__prev'));
          if prev is null or not private.audit_h_ok(prev -> 'v', bv) then
            raise exception '바로 전 메모가 남아 있지 않아 되돌릴 수 없습니다(메모는 한 단계만 돌아갑니다)' using errcode = '22023';
          end if;
          d := private.audit_set(d, pa, prev -> 'v');
        end if;
        memo := memo + 1;
      else
        if not private.audit_same(pa, cv, ms, av) then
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

-- 3) 청소 기록 저장 전 검사 ----------------------------------------------------------
create or replace function private.ops_svc_own()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb; me uuid := auth.uid(); p record;
  keys constant text[] := array['start', 'cleaned', 'done', 'stillIn', 'hkAck', 'co'];
  k text; step boolean := false; asgch boolean; asg jsonb; who text; d text; rid text; rb text; other text;
begin
  if me is null then return new; end if;                                   -- 서버 함수(연동 · 초기화)
  -- 0059: 화면 저장(ops_merge)의 insert 단계는 바뀐 칸만 있어 넘기고, 합친 뒤 UPDATE 검사(전체 기록)에서 판정한다
  if tg_op = 'INSERT' and exists (select 1 from public.ops_docs o where o.col = new.col and o.id = new.id) then return new; end if;
  a := private.ops_actor();
  if a ->> 'dept' = 'FM' and not coalesce((a ->> 'owner')::boolean, false) then   -- 0100: 시설은 이 칸들을 바꾸지 않는다(화면은 보기만)
    foreach k in array keys || 'asg'::text loop
      if (case when tg_op = 'UPDATE' then (new.data -> k) is distinct from (old.data -> k) else coalesce(new.data -> k, 'null'::jsonb) <> 'null'::jsonb end) then
        raise exception '퇴실 · 청소 단계 · 담당은 프론트와 키핑이 정합니다' using errcode = '42501';
      end if;
    end loop;
    return new;
  end if;
  if a is null or a ->> 'kind' <> 'personal' or a ->> 'dept' <> 'HK'
     or coalesce((a ->> 'owner')::boolean, false) then
    return new;                                                            -- 대상 아님(지금대로)
  end if;
  select pr.name, pr.clean_name, pr.title, pr.branch_id, pr.home_b into p from public.profiles pr where pr.user_id = me and pr.active;
  if not found then return new; end if;

  asgch := case when tg_op = 'UPDATE' then (new.data -> 'asg') is distinct from (old.data -> 'asg')
                else coalesce(new.data -> 'asg', 'null'::jsonb) <> 'null'::jsonb end;
  foreach k in array keys loop
    if (case when tg_op = 'UPDATE' then (new.data -> k) is distinct from (old.data -> k)
             else coalesce(new.data -> k, 'null'::jsonb) <> 'null'::jsonb end) then step := true; exit; end if;
  end loop;
  if not asgch and not step then return new; end if;

  d := split_part(new.id, '__', 1); rid := split_part(new.id, '__', 2); rb := split_part(rid, '-', 1);
  -- a) 동 검사(0061, 결정 200): 부서장 · 하우스맨 포함. 담당 동이 비면 넘김(201 = 가)
  if coalesce(p.home_b, '') <> '' and rb <> '' and rb <> p.home_b then
    raise exception '%호는 다른 동 방입니다. 담당 동 방만 누를 수 있습니다', split_part(rid, '-', 2) using errcode = '42501';
  end if;

  -- b) 담당 검사: 일반 직원만(부서장 · 책임자 · 하우스맨은 동 안에서 지금대로 — 0053 · 0059와 같음)
  if coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false)
     or btrim(coalesce(p.title, '')) = '하우스맨' then return new; end if;

  -- ① 담당 칸: 나에게로만
  if asgch then
    if not (jsonb_typeof(new.data -> 'asg') = 'object' and new.data -> 'asg' ->> 'to' = me::text) then
      raise exception '담당은 부서장이 바꿉니다. 룸메이드는 [이 방 내가 할게요]로 내 방으로 가져오기만 할 수 있습니다' using errcode = '42501';
    end if;
  end if;
  if not step then return new; end if;

  -- ② 청소 단계 칸
  asg := new.data -> 'asg';
  if jsonb_typeof(asg) = 'object' then
    if coalesce(asg ->> 'to', '') <> '' then
      if asg ->> 'to' = me::text then return new; end if;                  -- 계정으로 정한 내 방
      raise exception '%호는 다른 직원 담당입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2) using errcode = '42501';
    end if;
    who := coalesce(asg ->> 'name', '');
  else
    select o.data -> 'assign' ->> rid into who from public.ops_docs o where o.col = 'roomDays' and o.id = d;   -- 청소표 담당
  end if;
  if not exists (select 1 from private.own_split(who)) then                -- 0059: 배정 안 된 방
    raise exception '%호는 배정 안 된 방입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2) using errcode = '42501';
  end if;
  -- 내 방(화면과 같은 넓은 비교) → 허용
  if exists (select 1 from private.own_split(who) n where private.own_same(n, p.name) or private.own_same(n, p.clean_name)) then return new; end if;
  -- 남의 방(다른 활성 키핑 계정과 정확히 같은 이름) → 그 이름으로 거절
  select o.name into other
    from private.own_split(who) n
    join public.profiles o on o.active and o.user_id <> me and o.branch_id = p.branch_id
                          and (private.own_norm(o.name) = private.own_norm(n) or (o.clean_name is not null and private.own_norm(o.clean_name) = private.own_norm(n)))
    join public.departments dp on dp.id = o.dept_id and dp.code = 'HK'
   limit 1;
  if other is not null then
    raise exception '%호는 %님 담당입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2), other using errcode = '42501';
  end if;
  -- 0061(200 ④, 148 바꿈): 아무 계정과도 안 맞는 이름 = 담당 확인 안 됨 → 거절
  raise exception '%호는 담당 확인이 안 된 방입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2) using errcode = '42501';
end $f$;

-- 4) 로그인 실패 세기 -----------------------------------------------------------------
-- 잠금 기준(누적 10회, 그 뒤 5회마다 p_min분 — 결정 302)은 서버 함수 _shared/common.ts lockFor와 같다
create or replace function public.login_fail_add(p_uid uuid, p_min int default 30)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare g public.auth_guard;
begin
  insert into public.auth_guard as x (user_id, failed_count, last_failed_at) values (p_uid, 1, now())
  on conflict (user_id) do update set failed_count = x.failed_count + 1, last_failed_at = now(),
    locked_until = case when x.failed_count + 1 >= 10 and (x.failed_count + 1 - 10) % 5 = 0 then now() + make_interval(mins => least(greatest(p_min, 1), 1440)) else x.locked_until end
  returning * into g;
  return jsonb_build_object('failed', g.failed_count, 'until', g.locked_until, 'locked', g.failed_count >= 10 and (g.failed_count - 10) % 5 = 0);
end $f$;
revoke execute on function public.login_fail_add(uuid, int) from public, anon, authenticated;
grant execute on function public.login_fail_add(uuid, int) to service_role;

-- 5) 예약자 정보 --------------------------------------------------------------------
create or replace function private.guest_purge()
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare np int; nr int; nl int;
begin
  update public.guest_info g set phone1 = null, phone1_src = null, phone2 = null, phone2_src = null, msg_id = null, msg_kind = null   -- 0100: 메신저 아이디도(0062 guest_purge_branch와 같게)
   where (g.phone1 is not null or g.phone2 is not null or g.msg_id is not null) and private.guest_phone_due(g) <= now();
  get diagnostics np = row_count;
  delete from public.guest_info g where private.guest_row_due(g) <= now();
  get diagnostics nr = row_count;
  delete from public.guest_view_log l where l.at < now() - interval '1 year';
  get diagnostics nl = row_count;
  insert into public.guest_purge_log (phones, rows_del, logs_del) values (np, nr, nl);
  delete from public.guest_purge_log p where p.at < now() - interval '1 year';
  delete from public.guest_sync_fail f where f.at < now() - interval '1 year';
  return jsonb_build_object('phones', np, 'rows', nr, 'logs', nl);
end $f$;

create or replace function public.guest_get(p_room text, p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; g public.guest_info;
begin
  a := private.guest_actor(); b := private.fb_branch();
  perform private.guest_purge_branch(b);
  select * into g from public.guest_info x
   where x.branch_id = b and x.room_id = p_room and x.ci_date <= p_date and x.plan_out >= p_date
   order by (x.gone_at is null and x.noshow_at is null) desc, x.ci_date desc limit 1;   -- 0068: 살아 있는 줄 먼저
  perform private.guest_log(a, 'view', p_room, p_date, case when found then 1 else 0 end, null);
  -- 0062: 메신저 아이디 · 종류는 객실 카드(이 함수)에만 붙인다 — 장부 · 손님 목록 · DB 명단(guest_row를 쓰는 다른 함수)에는 넣지 않음
  return jsonb_build_object('row', case when found then private.guest_row(g) || jsonb_build_object('msgId', g.msg_id, 'msgKind', g.msg_kind) end, 'stale', private.guest_stale(), 'coFail', private.guest_cofail());
end $f$;

-- 6) 예약표 연동 -------------------------------------------------------------------
create or replace function public.gsheet_resv_mark(p jsonb)
returns void language plpgsql security definer set search_path = '' as $f$
declare s public.sync_state; st text := p ->> 'status'; code text := left(coalesce(p ->> 'code', ''), 20); msg text := left(coalesce(p ->> 'msg', ''), 300);
begin
  select * into s from public.sync_state where source = 'resv' for update;
  if st = 'nochange' then
    update public.sync_state set last_ok_at = now(), fail_streak = 0,
           last_code = case when s.last_code = 'roomsless' then s.last_code end, last_msg = case when s.last_code = 'roomsless' then s.last_msg end   -- 0100: 객실 수 표시는 다음 반영까지 남긴다
     where source = 'resv';
  elsif st = 'fail' then
    update public.sync_state set last_code = code, last_msg = msg, fail_streak = fail_streak + 1 where source = 'resv';
    if s.last_code is distinct from code or s.fail_logged_at is null or s.fail_logged_at < now() - interval '1 hour' then
      insert into public.sync_runs (source, status, why, code, msg) values ('resv', 'fail', coalesce(p ->> 'why', ''), code, msg);
      update public.sync_state set fail_logged_at = now() where source = 'resv';
    end if;
  else
    raise exception '알 수 없는 상태입니다' using errcode = '22023';
  end if;
end $f$;

-- 사라진 예약 표시(0068 · 0099의 guest_put_sync 뒷부분을 그대로 떼어 냄). p_confirmed = 사람이 확인한 반영: 투숙 중 줄은 많이 줄어도 멈추지 않는다
create or replace function private.guest_sweep(p_branch text, p_seen jsonb, p_confirmed boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare t date := (now() at time zone 'Asia/Seoul')::date; s_from date; s_to date;
  mv record; nnote int := 0;
  nfut int; ncand int; ncur int; ccand int; ngone int := 0; ncgone int := 0; nmoved int := 0;
  hold boolean := false; chold boolean := false; force boolean := false;
begin
  if jsonb_typeof(p_seen -> 'keys') <> 'array' or jsonb_array_length(p_seen -> 'keys') > 20000 then
    raise exception 'p_seen.keys는 2만 개까지 배열입니다.' using errcode = '22023';
  end if;
  s_from := (p_seen ->> 'from')::date; s_to := (p_seen ->> 'to')::date;
  if s_from is null or s_to is null or s_to < s_from then raise exception 'p_seen.from · to가 필요합니다.' using errcode = '22023'; end if;
  create temp table if not exists guest_seen_tmp (room text, ci date) on commit drop;
  truncate guest_seen_tmp;
  insert into guest_seen_tmp select k ->> 0, (k ->> 1)::date from jsonb_array_elements(p_seen -> 'keys') k;
  -- 1회 정리(③): 기한 안의 표시가 있으면 이번 한 번 멈춤 장치 없이 적고 표시를 지운다
  delete from private.guest_sweep_once w where w.branch_id = p_branch and w.until > now();
  force := found;

  -- 미래 줄(0054와 같음)
  select count(*) into nfut from public.guest_info g
   where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null;
  select count(*) into ncand from public.guest_info g
   where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null
     and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
  -- 투숙 중 줄(0068): 읽은 범위 시작일(s_from ≤ 오늘)에 걸친 줄
  select count(*) into ncur from public.guest_info g
   where g.branch_id = p_branch and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.co_at is null and g.noshow_at is null;
  select count(*) into ccand from public.guest_info g
   where g.branch_id = p_branch and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.co_at is null and g.noshow_at is null
     and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
  hold := not force and ncand > 5 and ncand * 10 > nfut * 3;   -- 한꺼번에 많이 사라짐 = 읽기 잘못일 가능성 → 적지 않음
  chold := not force and not p_confirmed and ccand > 5 and ccand * 10 > ncur * 3;

  -- 0099: 이번에 사라지는 줄의 특이사항을, 지우거나 표시하기 전에 같은 예약번호의 살아 있는 줄로 옮긴다(앞으로 올 예약 · 투숙 중 모두, 같은 연동 안에서).
  --   옮길 줄이 여럿이면(한 예약에 방 둘) 이번 연동에서 새로 나타나거나 바뀐 줄 → 글이 빈 줄 → 입실일이 가까운 줄 순서
  for mv in
    select g.id, (select y.id from public.guest_info y
                   where y.branch_id = p_branch and y.id <> g.id and y.gone_at is null and private.guest_reskey(y.res_no) = private.guest_reskey(g.res_no)
                     and exists (select 1 from guest_seen_tmp s2 where s2.room = y.room_id and s2.ci = y.ci_date)
                   order by (y.updated_at = now()) desc, (y.note is null) desc, abs(y.ci_date - g.ci_date), y.room_id limit 1) dst
      from public.guest_info g
     where g.branch_id = p_branch and g.note is not null and g.gone_at is null and private.guest_reskey(g.res_no) is not null
       and ((not hold and g.ci_date > t and g.ci_date between s_from and s_to)
         or (not chold and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.co_at is null and g.noshow_at is null))
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date)
     order by g.note_at desc nulls last loop
    if mv.dst is not null and private.guest_note_carry(mv.id, mv.dst) then nnote := nnote + 1; end if;
  end loop;

  if not hold and ncand > 0 then
    -- 옮김: 같은 예약번호가 살아 있는 다른 줄에 있으면 지움(0054 그대로, 미래 줄만)
    delete from public.guest_info g
     where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null and g.src <> 'manual'   -- 직접 넣은 줄은 지우지 않고 아래에서 표시만
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date)
       and g.note is null   -- 0099: 특이사항을 옮기지 못한 줄은 지우지 않고 아래에서 표시만
       and private.guest_reskey(g.res_no) is not null
       and exists (select 1 from public.guest_info y where y.branch_id = p_branch and y.id <> g.id and y.gone_at is null
                      and private.guest_reskey(y.res_no) = private.guest_reskey(g.res_no)
                      and exists (select 1 from guest_seen_tmp s2 where s2.room = y.room_id and s2.ci = y.ci_date));
    get diagnostics nmoved = row_count;
    update public.guest_info g set gone_at = now(), updated_at = now(), updated_by = null, version = g.version + 1
     where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
    get diagnostics ngone = row_count;
  end if;
  if not chold and ccand > 0 then
    -- 투숙 중 줄은 지우지 않고 표시만(기록 보존 · 되돌리기 = gone_at 비움)
    update public.guest_info g set gone_at = now(), updated_at = now(), updated_by = null, version = g.version + 1
     where g.branch_id = p_branch and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.co_at is null and g.noshow_at is null
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
    get diagnostics ncgone = row_count;
  end if;
  return jsonb_build_object('gone', ngone, 'moved', nmoved, 'goneHold', case when hold then ncand end, 'goneCur', ncgone, 'goneCurHold', case when chold then ccand end, 'forced', force, 'notes', nnote);
end $f$;
revoke execute on function private.guest_sweep(text, jsonb, boolean) from public, anon, authenticated;

create or replace function public.guest_put_sync(p_rows jsonb, p_branch text, p_seen jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare e jsonb; ok int := 0; skip int := 0; changed int := 0; r jsonb; a jsonb := jsonb_build_object('uid', null, 'dept', 'SYS');
  w jsonb := '{"gone":0,"moved":0,"goneHold":null,"goneCur":0,"goneCurHold":null,"forced":false,"notes":0}';
begin
  if auth.uid() is not null then raise exception '서버 연동 전용입니다' using errcode = '42501'; end if;
  if not exists (select 1 from public.branches b where b.id = p_branch) then raise exception '지점을 알 수 없습니다' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception '한 번에 2000건까지 넣을 수 있습니다.' using errcode = '22023';
  end if;
  perform set_config('ops.sync_branch', p_branch, true);
  perform set_config('ops.system_actor', 'gsheet', true);
  for e in select x from jsonb_array_elements(p_rows) x loop
    begin
      r := private.guest_upsert(a, e - 'src' - 'from' || jsonb_build_object('src', 'sheet', 'from', 'resv',
             'phones', (select coalesce(jsonb_agg(jsonb_build_object('n', v, 's', 'resv')), '[]'::jsonb)
                          from jsonb_array_elements_text(coalesce(e -> 'phones', '[]'::jsonb)) v)), null);
      ok := ok + 1;
      if jsonb_array_length(r -> 'fields') > 0 then changed := changed + 1; end if;
    exception when sqlstate '22023' or sqlstate '23514' or sqlstate '22007' or sqlstate '22008' then skip := skip + 1;
    end;
  end loop;

  if p_seen is not null then w := private.guest_sweep(p_branch, p_seen); end if;   -- 0100: 뒷부분은 private.guest_sweep(하는 일 · 결과 칸은 그대로)

  if changed > 0 or (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int > 0 then
    insert into public.guest_view_log (branch_id, uid, dept, act, n, fields)
    values (p_branch, null, 'SYS', 'import', changed + (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int, array['resv']);
  end if;
  return jsonb_build_object('ok', ok, 'changed', changed, 'skipped', skip) || w;
end $f$;

create or replace function public.gsheet_resv_confirm()
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); s public.sync_state; r jsonb; b text := private.fb_branch(); t date := (now() at time zone 'Asia/Seoul')::date; w jsonb; keys jsonb;
begin
  if a is null or a ->> 'kind' <> 'personal' or not (coalesce((a ->> 'owner')::boolean, false) or a ->> 'dept' in ('FO', 'MG')) then
    raise exception '예약표 반영 확인은 프론트 · 관리 개인 계정만 할 수 있습니다' using errcode = '42501';
  end if;
  select * into s from public.sync_state where source = 'resv' for update;
  if s.pending is null then raise exception '확인을 기다리는 예약표 반영이 없습니다' using errcode = '22023'; end if;
  -- 0099: 30분은 "처음 멈춘 시각(hold_at)"이 아니라 "마지막으로 읽은 시각(pending.at)"부터 센다. 읽은 시각이 없으면 예전처럼 hold_at
  if coalesce((s.pending ->> 'at')::bigint, (extract(epoch from s.hold_at) * 1000)::bigint, 0) < (extract(epoch from now() - interval '30 minutes') * 1000)::bigint then
    raise exception '확인을 기다린 지 30분이 지났습니다. 다음 자동 읽기(10분 안) 뒤 다시 확인해 주십시오' using errcode = '22023';
  end if;
  r := private.resv_write(s.pending, 'button');
  -- 0100: 대기 때는 예약자 줄을 넣기만 하고 사라진 예약 표시는 건너뛴다(gsheet-resv) → 확인한 지금 한다.
  --   읽은 숙박 목록 = 대기 내용의 투숙 기간(stayIndex: [입실, 퇴실] = 예약, 세 번째 값이 있으면 표기 칸) 중 오늘 ~ 7일(연동의 p_seen과 같은 범위). 목록이 비면 하지 않는다
  select jsonb_agg(jsonb_build_array(e.room, x ->> 0)) into keys
    from jsonb_each(s.pending -> 'stayIndex' -> 'rooms') e(room, list), jsonb_array_elements(case when jsonb_typeof(e.list) = 'array' then e.list else '[]'::jsonb end) x
   where jsonb_array_length(x) = 2 and (x ->> 1)::date >= t and (x ->> 0)::date <= t + 7;
  if keys is not null and b is not null then
    w := private.guest_sweep(b, jsonb_build_object('from', t, 'to', t + 7, 'keys', keys), true);
    if (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int > 0 then
      insert into public.guest_view_log (branch_id, uid, dept, act, n, fields)
      values (b, auth.uid(), a ->> 'dept', 'import', (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int, array['resv']);
    end if;
    r := r || jsonb_build_object('gone', (w ->> 'gone')::int + (w ->> 'goneCur')::int);
  end if;
  update public.sync_state set pending = null, hold_at = null, hold_diff = null, last_code = null, last_msg = null,
         last_change_at = now(), rooms_changed = coalesce((s.pending ->> 'n')::int, 0)
   where source = 'resv';
  return r;
end $f$;

-- 7) 휴대폰 알림 -------------------------------------------------------------------
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_device text default '')
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; u uuid; sid bigint; n int;
begin
  a := private.ops_actor();
  if a is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  if a ->> 'kind' <> 'personal' then
    raise exception '공용 계정으로는 알림을 받을 수 없습니다. 개인 계정으로 들어와 주십시오.' using errcode = '42501';
  end if;
  u := (a ->> 'uid')::uuid; b := private.fb_branch();
  if b is null then raise exception '지점을 알 수 없습니다.' using errcode = '42501'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then
    raise exception '알림 주소가 맞지 않습니다.' using errcode = '22023';
  end if;
  -- 0100: 브라우저 알림 회사 주소만(크롬 · 삼성 인터넷 · 엣지 · 파이어폭스 · 사파리)
  if lower(p_endpoint) !~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)(:443)?/' then
    raise exception '이 브라우저의 알림 주소는 아직 쓸 수 없습니다. 크롬 · 사파리 · 삼성 인터넷으로 다시 켜 주십시오.' using errcode = '22023';
  end if;
  insert into public.push_subs as s (branch_id, uid, endpoint, p256dh, auth, device)
  values (b, u, p_endpoint, p_p256dh, p_auth, left(coalesce(p_device, ''), 60))
  on conflict (endpoint) do update
    set branch_id = excluded.branch_id, uid = excluded.uid, p256dh = excluded.p256dh, auth = excluded.auth,
        device = excluded.device, seen_at = now(), fail_n = 0, off_at = null, off_why = null
  returning s.id into sid;
  -- 한 사람 최대 10기기: 넘으면 가장 오래 안 보인 것부터 끔
  select count(*) into n from public.push_subs where uid = u and off_at is null;
  if n > 10 then
    update public.push_subs set off_at = now(), off_why = 'limit'
     where id in (select id from public.push_subs where uid = u and off_at is null and id <> sid
                   order by seen_at asc limit n - 10);
  end if;
  return jsonb_build_object('id', sid, 'on', (select count(*) from public.push_subs where uid = u and off_at is null));
end $f$;

create or replace function public.push_targets(p_branch text, p_uids uuid[])
returns table (id bigint, uid uuid, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = '' as $f$
  select s.id, s.uid, s.endpoint, s.p256dh, s.auth from public.push_subs s
   where s.branch_id = p_branch and s.off_at is null and s.uid = any(p_uids)
     and exists (select 1 from public.profiles p where p.user_id = s.uid and p.active)   -- 0100: 쓰는 계정에만
$f$;
