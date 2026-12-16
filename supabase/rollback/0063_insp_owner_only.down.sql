-- 0063 되돌리기: 인스펙 항목도 0031 그대로(OWNER + 키핑 부서장). 여러 번 돌려도 같다
drop policy if exists "ops insp cfg insert" on public.ops_docs;
drop policy if exists "ops insp cfg update" on public.ops_docs;
drop function if exists private.insp_cfg_ok();
