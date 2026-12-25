-- 0104 되돌리기: 새 8품목을 없애고 옛 8품목으로.
-- 새 품목으로 적은 기록(재고 사건 · 폐기 장부)이 있으면 아무것도 바꾸지 않고 멈춘다 — 이름을 잃은 기록이 생기지 않게. 그때는 대표가 정한다.
begin;
do $$ begin
  if exists (select 1 from public.stock_moves where item in ('dcs', 'dcq', 'mcs', 'mcq', 'pds', 'pdq', 'dfs', 'dfq'))
     or exists (select 1 from public.linen_log where item in ('dcs', 'dcq', 'mcs', 'mcq', 'pds', 'pdq', 'dfs', 'dfq')) then
    raise exception '0104 품목으로 적은 기록이 있어 되돌리지 않습니다';
  end if;
end $$;
delete from public.stock_items where cat = 'linen' and id in ('dcs', 'dcq', 'mcs', 'mcq', 'pds', 'pdq', 'dfs', 'dfq');
update public.stock_items s set name = x.name, sort = x.sort, on_ = true, at = now()
  from (values ('large', '바스 타월', 10), ('small', '페이스 타월', 20), ('mq', '매트리스 커버 퀸(침대)', 30), ('tq', '매트리스 커버 퀸(토퍼)', 40),
               ('ms', '매트리스 커버 싱글(침대)', 50), ('ts', '매트리스 커버 싱글(토퍼)', 60), ('pc', '베개 커버', 70), ('dc', '이불 커버', 80)) x(id, name, sort)
 where s.id = x.id and s.cat = 'linen';
commit;
