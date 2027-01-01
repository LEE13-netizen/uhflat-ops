-- 0123 메이드 「쉬운 화면」을 계정마다 켜는 칸 하나 — 대표 결정 634(2027-01-01 KST, 원문 "둘 다 만들기"):
--   시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림
-- 바꾸는 것: profiles.easy_ui(예/아니오, 처음 값 = 아니오 → 모든 직원이 지금 화면 그대로). 이것뿐
-- 그대로: 읽기(같은 지점 직원) · 쓰기(직원은 profiles에 직접 못 씀 — 0002) · 청소 기록 규칙 · 감사 기록
-- 누가 바꾸나: 서버 함수 staff-admin만(키핑 부서장 = 자기 동의 일반 메이드, OWNER = 모두). 화면 모양만 바꾸는 값이라 저장 권한은 넓어지지 않는다
-- 순서: 이 규칙 → staff-admin 배포 → 화면. 화면은 이 칸이 없어도 예전처럼 로그인된다
-- 되돌리기: supabase/rollback/0123_easy_ui.down.sql · 시험: tools/qa/sql/0123-easy-ui-local-test.sql. 여러 번 돌려도 같다
alter table public.profiles add column if not exists easy_ui boolean not null default false;
comment on column public.profiles.easy_ui is '메이드 쉬운 화면(결정 634) — 화면 모양만. staff-admin만 바꾼다';
