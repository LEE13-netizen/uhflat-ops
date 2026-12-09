-- 0031 되돌리기: 린넨 기준표(linenCfg) 쓰기 제한을 없앤다(0030까지의 상태)
-- linenCfg 문서 자체는 지우지 않는다. 되돌린 뒤에는 같은 지점 계정이면 누구나 넣고 고칠 수 있다(화면에서만 막음)
drop policy if exists "ops linencfg insert" on public.ops_docs;
drop policy if exists "ops linencfg update" on public.ops_docs;
drop function if exists private.linen_cfg_ok();
