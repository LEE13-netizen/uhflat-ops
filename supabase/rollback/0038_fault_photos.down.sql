-- 0038 되돌리기: 고장 신고 사진 정책 · 판정 함수를 없앤다.
-- 저장 칸(버킷)과 파일은 SQL로 지우지 않는다(Storage 파일은 SQL로 지우면 파일이 남는다 — Supabase 문서).
--   파일이 있으면 먼저 대시보드 또는 Storage API로 비우고, 버킷도 거기서 지운다. 정책이 없으면 버킷은 아무에게도 열리지 않는다(비공개 + 정책 없음 = 읽기 · 쓰기 불가).
drop policy if exists "fault photos insert" on storage.objects;
drop policy if exists "fault photos read" on storage.objects;
drop policy if exists "fault photos purge list" on storage.objects;
drop policy if exists "fault photos delete" on storage.objects;
drop function if exists private.fault_photo_mine(text);
drop function if exists private.fault_photo_task_ok(text);
drop function if exists private.fault_photo_reader(text);
