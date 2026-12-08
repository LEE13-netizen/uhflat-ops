-- 0039 되돌리기: 감사 트리거 · 이전 메모 트리거 · 함수 · 표 · 예약 작업 · 직원 삭제 예정 칸을 지운다.
-- 주의: biz_audit(감사 기록) · doc_versions(판)이 사라진다. 되돌리기 전에 필요한 기간을 내보낸다.
-- 문서 안 "…__prev"(이전 메모) 칸은 남는다(문서 내용이라 지우지 않음. 화면은 이 칸을 쓰지 않는다).
-- 삭제 예정이던 직원(delete_at)은 칸이 사라지면 비활성 그대로 남는다 → 되돌리기 전에 목록을 확인하고 직원 관리에서 정리한다.
select cron.unschedule('biz_audit_purge') where exists (select 1 from cron.job where jobname = 'biz_audit_purge');
select cron.unschedule('staff_purge') where exists (select 1 from cron.job where jobname = 'staff_purge');

do $d$
declare t text;
begin
  for t in select tbl from private.audit_tables loop
    if to_regclass(t) is not null then execute format('drop trigger if exists zz_biz_audit on %s', t); end if;
  end loop;
end $d$;
drop trigger if exists zz_memo_prev on public.ops_docs;
drop trigger if exists zz_memo_prev on public.na_docs;

drop function if exists public.audit_undo(bigint, boolean);
drop function if exists public.audit_list(jsonb);
drop function if exists public.audit_note(text, jsonb);
drop function if exists private.audit_unmask(jsonb, jsonb, jsonb);
drop function if exists private.audit_set(jsonb, text[], jsonb);
drop function if exists private.audit_siblings(bigint);
drop function if exists private.audit_version(bigint);
drop function if exists private.audit_last_touch(bigint, text);
drop function if exists private.audit_get_for_undo(bigint);
drop function if exists private.audit_viewer();
drop function if exists private.audit_attach(text, text, text[], text, text[]);
drop function if exists private.audit_mask(text, text[]);
drop function if exists private.audit_col(text, text, text[], text[], boolean, boolean);
drop function if exists private.memo_prev();
drop function if exists private.biz_audit_row();
drop function if exists private.biz_audit_purge();
drop function if exists private.staff_purge();
drop function if exists private.audit_strip(jsonb, text[]);
drop function if exists private.audit_strip_p(jsonb, text[], text[]);
drop function if exists private.audit_strip_v(jsonb, text[], text[]);
drop function if exists private.audit_hit(text[], text[]);
drop function if exists private.audit_diff(jsonb, jsonb, text[], text[], text[], boolean);
drop function if exists private.audit_hist_new(jsonb, jsonb);
drop function if exists private.audit_mval(text[], jsonb, text[]);
drop function if exists private.audit_pmatch(text[], text[]);
drop function if exists private.audit_mark_t(jsonb);
drop function if exists private.audit_redact(text);
drop function if exists private.audit_mark(jsonb);

drop table if exists private.doc_versions;
drop table if exists private.audit_purge_log;
drop table if exists private.audit_cols;
drop table if exists private.audit_tables;
drop table if exists private.biz_audit;

alter table public.profiles drop column if exists delete_by;
alter table public.profiles drop column if exists delete_at;
