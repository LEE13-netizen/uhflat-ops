-- 0070 되돌리기(시험 DB에서만 의미 있음 — 운영에는 원래 없던 권한이라 운영에서 돌리지 않는다)
grant select, insert, update, delete on table
  public.ops_docs, public.guest_info, public.guest_purge_log, public.guest_sync_fail, public.guest_view_log,
  public.linen_laundry, public.linen_log
to service_role;
grant delete on table public.clean_make, public.clean_room_ref to service_role;
do $$
declare f text;
begin
  foreach f in array array[
    'public.audit_list(jsonb)', 'public.audit_mine(jsonb)', 'public.audit_note(text, jsonb)', 'public.audit_undo(bigint, boolean)',
    'public.clean_make_request(date)', 'public.clean_make_seen(date)', 'public.clean_memo_set(text, text)', 'public.gsheet_resv_confirm()',
    'public.guest_board(date)', 'public.guest_get(text, date)', 'public.guest_heavy()', 'public.guest_list(date)', 'public.guest_log_list(date, date)',
    'public.guest_move(text, date, text)', 'public.guest_put(jsonb, integer)', 'public.guest_put_many(jsonb, text)', 'public.guest_recon(date, date)',
    'public.ops_login_cfg()', 'public.ops_merge(text, text, jsonb, integer)', 'public.ops_merge_if(text, text, jsonb, jsonb, integer)', 'public.ops_patch(text, text, jsonb)'
  ] loop
    if to_regprocedure(f) is not null then execute format('grant execute on function %s to service_role', f); end if;
  end loop;
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'guest_search' loop
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
