-- 0120 손님이 바뀐 줄(대표 결정 619) 로컬 시험 — 가짜 자료. 돌리기: bash tools/qa/sql/0120-guest-replace-local.sh
\set ON_ERROR_STOP on
begin;
create temp table r(n serial, ok boolean, m text) on commit drop;
create temp table cf as select (now() at time zone 'Asia/Seoul')::date + 3 d;
insert into public.branches(id, name) values ('GRT', '시험 지점') on conflict do nothing;
create function pg_temp.row_(room text, nm text, no text, ph text[] default '{}', msg text default null) returns jsonb language sql as $$
  select jsonb_build_object('room', room, 'ci', (select d from cf), 'out', (select d + 2 from cf), 'name', nm, 'resNo', no, 'phones', to_jsonb(ph), 'platform', '시험', 'msg', case when msg is null then null else jsonb_build_object('id', msg, 'kind', '라인') end) $$;
create function pg_temp.sync(variadic rows jsonb[]) returns jsonb language plpgsql as $$ declare v jsonb; begin
  v := public.guest_put_sync(to_jsonb(rows), 'GRT', jsonb_build_object('from', (now() at time zone 'Asia/Seoul')::date, 'to', (select d + 5 from cf), 'keys', (select jsonb_agg(jsonb_build_array(x ->> 'room', x ->> 'ci')) from unnest(rows) x)));
  return v; end $$;
create function pg_temp.live(rm text) returns text language sql as $$ select coalesce(string_agg(concat_ws('·', name, res_no, coalesce(phone1, '-'), coalesce(note, '-')), '|'), '없음') from public.guest_info where branch_id = 'GRT' and room_id = rm and gone_at is null $$;
create function pg_temp.gone(rm text) returns text language sql as $$ select coalesce(string_agg(concat_ws('·', name, res_no, coalesce(phone1, '-'), coalesce(note, '-')), '|' order by name), '없음') from public.guest_info where branch_id = 'GRT' and room_id = rm and gone_at is not null $$;
create function pg_temp.note_(rm text, t text) returns void language sql as $$ update public.guest_info set note = t, note_at = now() where branch_id = 'GRT' and room_id = rm and gone_at is null $$;
create function pg_temp.t(ok boolean, m text) returns void language sql as $$ insert into r(ok, m) values (coalesce(ok, false), m) $$;
create function pg_temp.reset_() returns void language sql as $$ delete from public.guest_info where branch_id = 'GRT' $$;
-- 채움 줄(한꺼번에 많이 사라짐 장치에 걸리지 않게)
create function pg_temp.a(ph boolean default true) returns jsonb language sql as $$ select pg_temp.row_('t-1', '김하나', 'AA11111', case when ph then array['01011112222'] else '{}' end) $$;
do $x$ declare v jsonb; n int; begin
  -- 막을 것
  perform pg_temp.sync(pg_temp.a()); perform pg_temp.note_('t-1', '가글'); perform pg_temp.sync(pg_temp.row_('t-1', '박두리', 'BB22222'));
  perform pg_temp.t(pg_temp.live('t-1') = '박두리·BB22222·-·-', '취소 뒤 새 예약(연락처 없음): 앞 손님 전화 · 특이사항을 이어받지 않음 ' || pg_temp.live('t-1'));
  perform pg_temp.t(pg_temp.gone('t-1') = '김하나·AA11111·01011112222·가글', '앞 손님 값은 지워지지 않고 옛 줄로 남음');
  v := pg_temp.sync(pg_temp.row_('t-1', '박두리', 'BB22222')); select count(*) into n from public.guest_info where branch_id = 'GRT';
  perform pg_temp.t((v ->> 'changed')::int = 0 and n = 2, '같은 예약표를 다시 읽어도 그대로(줄이 늘지 않음)');
  perform pg_temp.sync(pg_temp.a()); perform pg_temp.t(pg_temp.live('t-1') = '김하나·AA11111·01011112222·가글' and pg_temp.gone('t-1') like '박두리%' and (select count(*) from public.guest_info where branch_id = 'GRT') = 2, '앞 손님 예약이 되돌아오면 자기 줄(특이사항까지)로 돌아옴');
  perform pg_temp.reset_(); perform pg_temp.sync(pg_temp.a(), pg_temp.row_('t-2', '박두리', 'BB22222')); perform pg_temp.note_('t-1', '가글'); perform pg_temp.note_('t-2', '나글');
  perform pg_temp.sync(pg_temp.row_('t-1', '박두리', 'BB22222'), pg_temp.row_('t-2', '김하나', 'AA11111', array['01011112222']));
  perform pg_temp.t(pg_temp.live('t-1') = '박두리·BB22222·-·나글' and pg_temp.live('t-2') = '김하나·AA11111·01011112222·가글', '두 손님이 방을 바꿈: 특이사항이 각자 따라감 ' || pg_temp.live('t-1') || ' / ' || pg_temp.live('t-2'));
  -- 끊지 말 것
  perform pg_temp.reset_(); perform pg_temp.sync(pg_temp.a()); perform pg_temp.note_('t-1', '가글'); perform pg_temp.sync(pg_temp.row_('t-1', '김하나', 'CC33333'));
  perform pg_temp.t(pg_temp.live('t-1') = '김하나·CC33333·01011112222·가글' and pg_temp.gone('t-1') = '없음', '번호만 바뀐 같은 손님: 그대로');
  perform pg_temp.reset_(); perform pg_temp.sync(pg_temp.a()); perform pg_temp.note_('t-1', '가글'); perform pg_temp.sync(pg_temp.row_('t-1', 'Hana Kim', 'AA11111'));
  perform pg_temp.t(pg_temp.live('t-1') = 'Hana Kim·AA11111·01011112222·가글', '성함 표기만 바뀜(번호 같음): 그대로');
  perform pg_temp.reset_(); perform pg_temp.sync(pg_temp.a()); perform pg_temp.note_('t-1', '가글'); perform pg_temp.sync(pg_temp.row_('t-1', 'Hana Kim', 'CC33333', array['+821011112222']));
  perform pg_temp.t(pg_temp.live('t-1') like 'Hana Kim·CC33333·%·가글', '번호 · 표기 둘 다 바뀌었지만 전화 같음(+82 꼴): 그대로');
  perform pg_temp.reset_(); perform pg_temp.sync(pg_temp.row_('t-1', 'KIM, Hana', 'AA11111')); perform pg_temp.note_('t-1', '가글'); perform pg_temp.sync(pg_temp.row_('t-1', 'Hana Kim', 'CC33333')); 
  perform pg_temp.t(pg_temp.live('t-1') like '%가글' and pg_temp.gone('t-1') = '없음', '영문 성 · 이름 순서만 바뀜: 그대로');
  perform pg_temp.sync(pg_temp.row_('t-1', 'Hana Marie Kim', 'DD44444')); perform pg_temp.t(pg_temp.live('t-1') like '%가글' and pg_temp.gone('t-1') = '없음', '가운데 이름만 더 있음: 그대로');
  perform pg_temp.reset_(); perform pg_temp.sync(pg_temp.row_('t-1', '김하나', 'AA11111', '{}', 'hana_k')); perform pg_temp.note_('t-1', '가글'); perform pg_temp.sync(pg_temp.row_('t-1', 'Hana K', 'CC33333', '{}', 'HANA_K'));
  perform pg_temp.t(pg_temp.live('t-1') like '%가글' and pg_temp.gone('t-1') = '없음', '메신저 아이디 같음: 그대로');
  perform pg_temp.reset_(); perform pg_temp.sync(pg_temp.a()); perform pg_temp.note_('t-1', '가글'); perform pg_temp.sync(pg_temp.row_('t-1', null, 'CC33333'));
  perform pg_temp.t((select name is null and res_no = 'CC33333' and phone1 is null and note is null from public.guest_info where branch_id = 'GRT' and room_id = 't-1' and gone_at is null) and pg_temp.gone('t-1') = '김하나·AA11111·01011112222·가글', '새 성함을 못 읽고 번호가 다름: 앞 성함 · 전화 · 특이사항을 이어받지 않음');
  perform pg_temp.sync(pg_temp.row_('t-1', '박두리', 'CC33333')); perform pg_temp.t(pg_temp.live('t-1') = '박두리·CC33333·-·-' and (select count(*) from public.guest_info where branch_id = 'GRT') = 2, '그 뒤 메모에서 성함이 읽히면 같은 줄이 채워짐');
  perform pg_temp.reset_(); perform pg_temp.sync(pg_temp.a()); perform pg_temp.note_('t-1', '가글'); perform pg_temp.sync(pg_temp.row_('t-1', null, 'AA11111')); perform pg_temp.t(pg_temp.live('t-1') = '김하나·AA11111·01011112222·가글', '번호가 같고 성함만 못 읽음: 그대로');
  perform pg_temp.reset_(); perform pg_temp.sync(pg_temp.a()); perform pg_temp.note_('t-1', '가글'); perform pg_temp.sync(pg_temp.row_('t-1', null, 'CC33333', array['01011112222'])); perform pg_temp.t(pg_temp.live('t-1') = '김하나·CC33333·01011112222·가글', '성함을 못 읽고 번호가 다르지만 전화 같음: 그대로');
  perform pg_temp.reset_(); perform pg_temp.sync(pg_temp.a()); perform pg_temp.note_('t-1', '가글'); perform pg_temp.sync(pg_temp.row_('t-1', null, null)); perform pg_temp.t(pg_temp.live('t-1') = '김하나·AA11111·01011112222·가글', '메모가 비어 아무것도 못 읽음: 그대로');
  perform pg_temp.reset_(); perform pg_temp.sync(pg_temp.a()); perform pg_temp.note_('t-1', '가글'); perform pg_temp.sync(pg_temp.row_('t-1', '박두리', null));
  perform pg_temp.t(pg_temp.gone('t-1') = '없음', '새 번호를 못 읽음: 지금처럼 합침(남는 한계)');
  perform pg_temp.reset_(); perform pg_temp.sync(pg_temp.a()); update public.guest_info set locked = '{name}', name = '김하나님' where branch_id = 'GRT'; perform pg_temp.sync(pg_temp.row_('t-1', '박두리', 'BB22222'));
  perform pg_temp.t(pg_temp.live('t-1') like '김하나님·%' and pg_temp.gone('t-1') = '없음', '사람이 고쳐 잠근 줄: 건드리지 않음(지금과 같음)');
  perform pg_temp.reset_(); perform pg_temp.sync(pg_temp.a()); update public.guest_info set noshow_at = now() where branch_id = 'GRT'; perform pg_temp.sync(pg_temp.row_('t-1', '박두리', 'BB22222'));
  perform pg_temp.t(pg_temp.live('t-1') like '박두리%' and (select noshow_at is null from public.guest_info where branch_id = 'GRT' and gone_at is null) and (select noshow_at is not null from public.guest_info where branch_id = 'GRT' and gone_at is not null), '노쇼 표시가 새 손님에게 옮지 않음');
  perform pg_temp.t((select private.guest_phone_due(g) <= now() + interval '91 days' and private.guest_row_due(g) > now() + interval '300 days' from public.guest_info g where branch_id = 'GRT' and gone_at is not null), '옛 줄의 보관 기한: 전화 3개월 · 성함과 번호 1년 그대로');
  perform pg_temp.t(not has_function_privilege('authenticated', 'private.guest_other(public.guest_info, jsonb)', 'execute') and not has_function_privilege('anon', 'private.guest_nmkey(text)', 'execute') and not has_function_privilege('authenticated', 'private.guest_upsert(jsonb, jsonb, int)', 'execute'), '새 함수를 직원이 직접 부를 수 없음');
end $x$;
select case when ok then '[PASS] ' else '[FAIL] ' end || m from r order by n;
select case when bool_and(ok) and count(*) = 21 then 'ALL PASS ' else 'SOME FAIL ' end || count(*) from r;
rollback;
