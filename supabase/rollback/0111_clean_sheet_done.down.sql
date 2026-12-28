-- 0111 되돌리기: 읽기 함수만 뺀다(자료는 settle_clean_day 그대로). 화면은 함수가 없으면 청소표 완료를 보이지 않고 예전 모양 그대로다
drop function if exists public.clean_sheet_done(date, date, text, text);
