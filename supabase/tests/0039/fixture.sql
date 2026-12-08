-- 로컬 임시 DB 전용 시험 계정(시험 DB에 이미 있는 login_id와 같은 이름). 부서는 규칙 파일이 만든 것을 쓴다. 운영 · 시험 DB와 무관
insert into public.departments(branch_id, code, name, en)
select 'SEOCHO', c, c, c from unnest(array['FO','HK','FM','MG']) c
 where not exists (select 1 from public.departments d where d.branch_id = 'SEOCHO' and d.code = c);
insert into auth.users(id) values ('11111111-0000-0000-0000-000000000001'),('11111111-0000-0000-0000-000000000002'),
 ('11111111-0000-0000-0000-000000000003'),('11111111-0000-0000-0000-000000000004'),('11111111-0000-0000-0000-000000000005');
insert into public.profiles(user_id, login_id, auth_email, name, role, dept_id)
select u::uuid, l, l || '@t', n, r::public.staff_role, (select id from public.departments where branch_id = 'SEOCHO' and code = c)
  from (values ('11111111-0000-0000-0000-000000000001','fo01','시험프론트','staff','FO'),
               ('11111111-0000-0000-0000-000000000002','hk02','시험키핑','staff','HK'),
               ('11111111-0000-0000-0000-000000000003','hk.admin','시험키핑장','dept_admin','HK'),
               ('11111111-0000-0000-0000-000000000004','mn01','시험관리','staff','MG'),
               ('11111111-0000-0000-0000-000000000005','boss.test','시험대표','super_admin','MG')) v(u, l, n, r, c);
