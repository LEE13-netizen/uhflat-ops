-- 0089 되돌리기: notice_put을 0087 판(p_ver 없음)으로
drop function if exists public.notice_put(bigint, text, text, text, date, date, bigint, timestamptz);
create or replace function public.notice_put(p_id bigint, p_scope text, p_title text, p_body text, p_from date default null, p_to date default null, p_msg bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare me jsonb := private.notice_me(); n public.notices; t text := btrim(coalesce(p_title, '')); b text := btrim(coalesce(p_body, '')); i bigint;
begin
  if me is null or me ->> 'kind' <> 'personal' then raise exception '공지는 개인 계정으로 씁니다' using errcode = '42501'; end if;
  if p_scope not in ('ALL', 'FO', 'HK', 'FM', 'MG') then raise exception '받는 곳을 골라 주세요' using errcode = '22023'; end if;
  if t = '' then raise exception '제목을 적어 주세요' using errcode = '22023'; end if;
  if (p_from is null) <> (p_to is null) or p_to < p_from then raise exception '기간은 시작일과 끝날을 함께, 끝날이 시작일 뒤로 적어 주세요' using errcode = '22023'; end if;
  if p_msg is not null and not exists (select 1 from public.chat_msgs x where x.id = p_msg and x.branch_id = me ->> 'branch' and x.deleted_at is null) then
    raise exception '그 채팅 글을 찾을 수 없습니다' using errcode = 'P0002';
  end if;
  if p_id is null then
    if not private.notice_can('write', p_scope, p_from is not null, null, me) then
      raise exception '%', case when p_scope = 'ALL' then '전체 공지는 부서장 · SYSTEM OWNER가 씁니다' when p_from is not null then '기간 공지는 부서장 · SYSTEM OWNER가 씁니다' else '자기 부서 공지만 쓸 수 있습니다' end using errcode = '42501';
    end if;
    insert into public.notices (branch_id, scope, title, body, from_d, to_d, by_uid, by_name, by_dept, by_lead, msg_id)
    values (me ->> 'branch', p_scope, t, b, p_from, p_to, (me ->> 'uid')::uuid, me ->> 'name', me ->> 'code', coalesce((me ->> 'lead')::boolean, false), p_msg)
    returning id into i;
    return jsonb_build_object('id', i);
  end if;
  select * into n from public.notices x where x.id = p_id and x.branch_id = me ->> 'branch' for update;
  if not found then raise exception '없는 공지입니다' using errcode = 'P0002'; end if;
  if n.off_at is not null then raise exception '내린 공지는 고칠 수 없습니다' using errcode = '23514'; end if;
  if not private.notice_can('edit', n.scope, false, n.by_uid, me) then
    raise exception '이 공지를 고칠 수 없습니다(쓴 사람 · 그 부서 부서장 · SYSTEM OWNER)' using errcode = '42501';
  end if;
  if (p_scope <> n.scope or p_from is distinct from n.from_d or p_to is distinct from n.to_d)
     and not private.notice_can('write', p_scope, p_from is not null, null, me) then
    raise exception '받는 곳 · 기간을 그렇게 바꿀 수 없습니다(전체 · 기간 공지는 부서장 · SYSTEM OWNER)' using errcode = '42501';
  end if;
  update public.notices set scope = p_scope, title = t, body = b, from_d = p_from, to_d = p_to, edited_at = now(), edited_by = (me ->> 'uid')::uuid where id = p_id;
  return jsonb_build_object('id', p_id);
end $f$;
revoke execute on function public.notice_put(bigint, text, text, text, date, date, bigint) from public, anon;
grant execute on function public.notice_put(bigint, text, text, text, date, date, bigint) to authenticated;
