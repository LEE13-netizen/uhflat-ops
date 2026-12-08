\set ON_ERROR_STOP 1
-- 계정: FO 개인 · HK 개인 · FM 개인 · MG 부서장 · OWNER · FO 공용(PIN)
insert into public.departments(id, branch_id, code) values
 ('00000000-0000-0000-0000-0000000000f0','SEOCHO','FO'),('00000000-0000-0000-0000-0000000000a0','SEOCHO','HK'),
 ('00000000-0000-0000-0000-0000000000b0','SEOCHO','FM'),('00000000-0000-0000-0000-0000000000c0','SEOCHO','MG');
insert into public.profiles(user_id,name,role,dept_id) values
 ('11111111-0000-0000-0000-000000000001','시험FO','staff','00000000-0000-0000-0000-0000000000f0'),
 ('11111111-0000-0000-0000-000000000002','시험HK','staff','00000000-0000-0000-0000-0000000000a0'),
 ('11111111-0000-0000-0000-000000000003','시험FM','dept_admin','00000000-0000-0000-0000-0000000000b0'),
 ('11111111-0000-0000-0000-000000000004','시험MG장','dept_admin','00000000-0000-0000-0000-0000000000c0'),
 ('11111111-0000-0000-0000-000000000005','시험OWN','super_admin','00000000-0000-0000-0000-0000000000c0');
-- 오늘 연박 객실 2개(main-1201, main-1202), 퇴실 1개(main-1203)
insert into public.ops_docs(col,id,data) values ('roomDays', to_char(current_date,'YYYY-MM-DD'),
 jsonb_build_object('rooms', '{"main-1201":{"stay":"연박"},"main-1202":{"stay":"연박"},"main-1203":{"stay":"퇴실"}}'::jsonb));

create function pg_temp.who(u text, pledge int, jwt text default '') returns void language plpgsql as $$
begin perform set_config('test.uid', u, false); perform set_config('test.pledge', pledge::text, false); perform set_config('test.jwt', jwt, false); end $$;
create function pg_temp.expect(label text, q text, code text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlstate = code then raise notice '[PASS] %', label; return; end if;
    raise notice '[FAIL] % — 다른 오류 % %', label, sqlstate, sqlerrm; return;
  end;
  raise notice '[FAIL] % — 오류 없이 지나감', label;
end $$;
create function pg_temp.ok(label text, cond boolean) returns void language plpgsql as $$
begin raise notice '% %', case when cond then '[PASS]' else '[FAIL]' end, label; end $$;
grant execute on all functions in schema pg_temp to authenticated;
