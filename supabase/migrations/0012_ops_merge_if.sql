-- 동시 누름 방어(2026-11-29): "내가 본 값이 아직 그대로일 때만" 바꾼다.
-- 시뮬레이션(tools/sim/hotspot-sim.js, 50명이 2초 안에 같은 카드):
--   · 업무 상태: 15건 반영 중 14건이 이미 바뀐 상태에서 출발한 변경(예: 보류된 업무에 완료 보고)
--   · 객실: "퇴실 완료 취소"와 "입실 가능"이 엇갈려 "퇴실 안 했는데 입실 가능"이 남음
-- p_expect의 키마다 지금 값과 같아야 한다(없는 키 = JSON null 로 본다). 같으면 ops_merge와 같은 규칙으로 합치고 true,
-- 다르면 아무것도 바꾸지 않고 false. 문서가 없으면 빈 문서({})를 기준으로 본다(조건이 맞으면 만든다).
-- 행을 잠그고(for update) 비교하므로 동시에 들어와도 한 번에 하나씩 판단한다.
-- security invoker: ops_docs 행 수준 보안(RLS)·기록 보호(0009·0011)가 그대로 적용된다.
create or replace function public.ops_merge_if(p_col text, p_id text, p_patch jsonb, p_expect jsonb, p_log_max int default 20)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  cur jsonb;
  found_row boolean;
  k text;
  newlog jsonb := p_patch -> 'log';
  rest jsonb := p_patch - 'log';
begin
  select d.data into cur from public.ops_docs d where d.col = p_col and d.id = p_id for update;
  found_row := found;
  if not found_row then cur := '{}'::jsonb; end if;
  if p_expect is not null and jsonb_typeof(p_expect) = 'object' then
    for k in select jsonb_object_keys(p_expect) loop
      if coalesce(cur -> k, 'null'::jsonb) is distinct from coalesce(p_expect -> k, 'null'::jsonb) then
        return false;
      end if;
    end loop;
  end if;
  if not found_row then
    insert into public.ops_docs (col, id, data)
    values (p_col, p_id, rest || case when newlog is null then '{}'::jsonb else jsonb_build_object('log', newlog) end)
    on conflict (col, id) do nothing;
    return found;
  end if;
  update public.ops_docs d set data = d.data || rest || case when newlog is null then '{}'::jsonb else jsonb_build_object('log',
    (select coalesce(jsonb_agg(t.e order by t.o), '[]'::jsonb)
       from jsonb_array_elements(newlog || coalesce(d.data -> 'log', '[]'::jsonb)) with ordinality as t(e, o)
      where t.o <= greatest(1, least(p_log_max, 50)))) end
  where d.col = p_col and d.id = p_id;
  return found;
end $$;
revoke execute on function public.ops_merge_if(text, text, jsonb, jsonb, int) from public, anon;
grant execute on function public.ops_merge_if(text, text, jsonb, jsonb, int) to authenticated;
-- "한 번만 만들기"(비번 변경 업무 등)는 새 함수 없이 정해진 id로 insert → 이미 있으면 기본 키 충돌(23505)로 막힌다.
