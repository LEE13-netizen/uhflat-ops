-- 0104 재고 품목 = 시트 11품목 (대표 결정 505 = 가 · 507 = 가, 2026-12-25)
-- 근거: CLAUDE.md 505 · 507 줄 · docs/재고-11품목-505-설계.md 4장. 승인: 시험 DB 진행 · PR 합치기. 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림.
--
-- 바꾸는 것 = public.stock_items(0092)의 품목 줄만. 표 · 함수 · 권한 · 읽기 정책 변경 없음
--   1) 린넨 줄 8개 더함(이불 커버 · 매트 커버 · 패드 · 이불솜 × S · Q). 새 키 — 옛 키(mq 등)는 청소 기록에서 침대/토퍼를 뜻해 다시 쓰지 않는다
--   2) 베개피 · 바스 타올 · 페이스 타올: 키(pc · large · small)는 그대로, 이름 · 순서만 시트대로
--   3) 옛 5줄(mq · tq · ms · ts · dc)은 지우지 않고 끔(on_ = false) — 지난 기록 · CSV에서 이름이 그대로 보인다
-- 폐기 · 오염 · 분실 · 타지점(0096)과 총재고 계산은 품목표의 린넨 줄을 따라가므로 고칠 것이 없다. 비품 10줄 · 재고 사건은 건드리지 않는다.
-- 순서: 11품목을 아는 화면(PR 2)이 먼저 나간 뒤 적용한다. 거꾸로면 옛 화면의 폐기 적기가 옛 키로 거절된다.
-- 여러 번 돌려도 같다(나중에 사람이 끈 새 품목을 다시 켜지 않음). 되돌리기: supabase/rollback/0104_stock_11items.down.sql · 시험: tools/qa/sql/0104-stock-11items-test.sql
begin;
-- 처음 적용인 지점만(새 줄이 아직 없음) 옛 줄을 끄고 이름을 바꾼다
create temp table t0104 on commit drop as
  select b.id from public.branches b
   where exists (select 1 from public.stock_items s where s.branch_id = b.id and s.cat = 'linen')
     and not exists (select 1 from public.stock_items s where s.branch_id = b.id and s.id = 'mcq');

insert into public.stock_items (branch_id, id, cat, name, unit, sort)
select t.id, x.id, 'linen', x.name, '장', x.sort from t0104 t cross join (values
  ('dcs', '이불 커버 S', 10), ('dcq', '이불 커버 Q', 20), ('mcs', '매트 커버 S', 30), ('mcq', '매트 커버 Q', 40),
  ('pds', '패드 S', 50), ('pdq', '패드 Q', 60), ('dfs', '이불솜 S', 100), ('dfq', '이불솜 Q', 105)) x(id, name, sort)
on conflict (branch_id, id) do nothing;

update public.stock_items s set name = x.name, sort = x.sort, at = now()
  from (values ('pc', '베개피', 70), ('large', '바스 타올', 80), ('small', '페이스 타올', 90)) x(id, name, sort)
 where s.id = x.id and s.cat = 'linen' and s.branch_id in (select id from t0104);

update public.stock_items s set on_ = false, at = now()
 where s.id in ('mq', 'tq', 'ms', 'ts', 'dc') and s.cat = 'linen' and s.on_ and s.branch_id in (select id from t0104);

do $$ begin
  if exists (select 1 from t0104 t where (select count(*) from public.stock_items s where s.branch_id = t.id and s.cat = 'linen' and s.on_) <> 11) then
    raise exception '0104: 켜진 린넨 품목이 11개가 아닙니다 — 적용하지 않습니다';
  end if;
end $$;
commit;
