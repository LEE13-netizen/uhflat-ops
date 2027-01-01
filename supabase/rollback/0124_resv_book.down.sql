-- 0124 되돌리기: 쓰는 예약표는 마지막으로 반영한 파일(sync_state.file_id)로 돌아간다. 서버 함수는 이 규칙이 없어도 돈다
drop function if exists public.resv_book(), public.resv_book_pick(text), public.resv_book_undo(bigint), public.resv_book_auto_set(boolean),
  public.gsheet_book_get(), public.gsheet_book_stay(), public.gsheet_book_seen(jsonb), public.gsheet_book_peek(jsonb), public.gsheet_book_auto(jsonb),
  private.resv_book_move(text, text, text, text, jsonb), private.resv_book_now(), private.resv_book_head(), private.resv_book_can(jsonb), private.resv_book_who();
drop table if exists private.resv_book_log, private.resv_cand, private.resv_book;
notify pgrst, 'reload schema';
