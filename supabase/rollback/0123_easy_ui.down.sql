-- 0123 되돌리기: 먼저 staff-admin을 옛 판으로 바꾼 뒤에(지금 판은 이 칸을 읽는다). 누가 쉬운 화면이었는지만 사라진다
alter table public.profiles drop column if exists easy_ui;
