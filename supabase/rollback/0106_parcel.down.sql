-- 0106 되돌리기. 사진이 남아 있으면 멈춘다: 파일은 SQL이 아니라 Storage API(대시보드 parcel-photos 비우기 또는 parcel-purge)로 먼저 비운다.
-- 표 private.parcel(기록)과 빈 저장 칸은 남긴다. 표까지 지우려면 대표 승인 뒤 따로.
do $$ begin
  if exists (select 1 from storage.objects where bucket_id = 'parcel-photos') then raise exception 'parcel-photos에 사진이 남아 있습니다. Storage API로 먼저 비우십시오'; end if;
end $$;
do $$ begin perform cron.unschedule('parcel_tick'); exception when others then null; end $$;
drop policy if exists "parcel photos insert" on storage.objects;
drop policy if exists "parcel photos read" on storage.objects;
drop function if exists private.parcel_tick();
drop function if exists public.parcel_purge_take();
drop function if exists public.parcel_purge_done();
drop function if exists private.parcel_file_ok(text, boolean);
drop function if exists public.parcel_undo(uuid);
drop function if exists public.parcel_end(uuid[], text);
drop function if exists public.parcel_photo(uuid);
drop function if exists public.parcel_shot_done(uuid);
drop function if exists public.parcel_shot(uuid);
drop function if exists public.parcel_link(uuid, jsonb);
drop function if exists public.parcel_add(jsonb);
drop function if exists private.parcel_pick(text, jsonb);
drop function if exists public.parcel_find(text);
drop function if exists public.parcel_room(text);
drop function if exists public.parcel_list();
drop function if exists private.parcel_row(private.parcel);
drop function if exists private.parcel_match(private.parcel, boolean);
drop function if exists private.parcel_note(jsonb, text, text, text, text);
drop function if exists private.parcel_due(private.parcel);
drop function if exists private.parcel_stay(private.parcel);
drop function if exists private.parcel_who(text, text);
drop function if exists private.parcel_places(text);
drop function if exists private.parcel_today();
drop function if exists private.parcel_ok();
drop function if exists private.parcel_cfg();
