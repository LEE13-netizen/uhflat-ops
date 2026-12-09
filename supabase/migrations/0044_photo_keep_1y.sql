-- 0044 사진 보관 기간 90일 → 1년 (2026-12-08 대표 결정, 질문 84 = 다 "모든사진 1년" — 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표 알림)
--
-- 왜: 고장 신고 사진(0038)을 90일이 아니라 1년 동안 볼 수 있게 한다. 폐수건 사진(0042)도 같은 1년(그 규칙 파일에서 정함).
-- 바꾸는 것: 0038이 만든 정책 3개의 기간 조건만 — interval '90 days' → interval '365 days'
--   - "fault photos read"       : 올린 지 365일 안에만 읽기(올린 사람 · 시설 부서 · 부서장 · 책임 매니저 · SYSTEM OWNER, 같은 지점)
--   - "fault photos purge list" : 365일 지난 파일만 지울 대상으로 보임
--   - "fault photos delete"     : 365일 지난 파일은 로그인한 직원 누구나, 그 전 파일은 SYSTEM OWNER만
-- 바꾸지 않는 것: 저장 칸(버킷) 설정 · 올리기 정책 · 판정 함수 3개 · 다른 표와 규칙. 정책의 대상 역할 · 동작 종류도 그대로(alter policy는 조건만 바꾼다).
-- 화면도 같이 바뀐다(js/app.js PH_DAYS 365 · 안내 문구). 순서: 화면이 먼저 나가도 지워지는 사진은 없다(화면은 365일 전 파일을 지우지 않고, 서버는 그동안 90일에 읽기만 끊는다).
-- 한계(0038과 같음): 서버가 보증하는 것은 "1년에 읽기 차단"이고, 파일 자체는 그 뒤 누군가 로그인할 때 지워진다.
-- 0038이 먼저 적용되어 있어야 한다(정책이 없으면 이 파일은 오류로 멈춘다 — 의도한 것).
-- 되돌리기: supabase/rollback/0044_photo_keep_1y.down.sql (주의: 되돌리면 90일~1년 사이 사진을 다시 못 읽고, 지울 대상이 된다)

alter policy "fault photos read" on storage.objects
  using (bucket_id = 'fault-photos' and private.fault_photo_mine(name)
         and created_at > now() - interval '365 days'
         and private.fault_photo_reader(owner_id)
         and storage.allow_any_operation(array['storage.object.get_authenticated', 'storage.object.info_authenticated',
               'object.get_authenticated_info', 'object.head_authenticated_info',
               'storage.object.list', 'storage.object.list_v2', 'storage.object.delete', 'storage.object.delete_many']));

alter policy "fault photos purge list" on storage.objects
  using (bucket_id = 'fault-photos' and private.fault_photo_mine(name)
         and created_at <= now() - interval '365 days'
         and (select private.ops_actor()) is not null
         and storage.allow_any_operation(array['storage.object.list', 'storage.object.list_v2', 'storage.object.delete', 'storage.object.delete_many']));

alter policy "fault photos delete" on storage.objects
  using (bucket_id = 'fault-photos' and private.fault_photo_mine(name)
         and (select private.ops_actor()) is not null
         and ((select private.fb_owner()) or created_at <= now() - interval '365 days'));
