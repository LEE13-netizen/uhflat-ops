-- 0044 되돌리기: 사진 보관 기간을 1년 → 90일(0038 그대로)로 돌린다.
-- 주의: 되돌리는 순간 올린 지 90일~1년 사이 사진은 누구도 읽지 못하고, 다음 로그인 때 화면이 지울 수 있는 대상이 된다(화면도 PH_DAYS 90으로 같이 돌렸을 때).
--   되돌리기 전에 그 사이 사진이 몇 장인지 먼저 센다. 사진을 지키려면 화면(js/app.js PH_DAYS)을 먼저 돌리지 않는다.
alter policy "fault photos read" on storage.objects
  using (bucket_id = 'fault-photos' and private.fault_photo_mine(name)
         and created_at > now() - interval '90 days'
         and private.fault_photo_reader(owner_id)
         and storage.allow_any_operation(array['storage.object.get_authenticated', 'storage.object.info_authenticated',
               'object.get_authenticated_info', 'object.head_authenticated_info',
               'storage.object.list', 'storage.object.list_v2', 'storage.object.delete', 'storage.object.delete_many']));

alter policy "fault photos purge list" on storage.objects
  using (bucket_id = 'fault-photos' and private.fault_photo_mine(name)
         and created_at <= now() - interval '90 days'
         and (select private.ops_actor()) is not null
         and storage.allow_any_operation(array['storage.object.list', 'storage.object.list_v2', 'storage.object.delete', 'storage.object.delete_many']));

alter policy "fault photos delete" on storage.objects
  using (bucket_id = 'fault-photos' and private.fault_photo_mine(name)
         and (select private.ops_actor()) is not null
         and ((select private.fb_owner()) or created_at <= now() - interval '90 days'));
