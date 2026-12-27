# 「오늘 불출 가능」(질문 558) 그림 — 가짜 자료, 앱 코드는 바꾸지 않음
- 설명 · 질문: `docs/오늘불출가능-558-설계메모.md`
- 그림마다 왼쪽 = 지금 앱, 오른쪽 = 새것. `phone-*`(390) · `pc-*`(1440)
  - 1-morning 키핑 아침 · 2-form 프론트 불출 칸 · 3-chat 채팅 결과 줄 · 4-zero-form / 4-zero-chat 0개일 때 · 5-back 회수 확인 · 6-before-count 아직 안 적은 날
- `calc.js` 남은 수 계산 초안, `node calc-test.js` 검산. `render.js`는 run-all 시험 서버(8765)와 점검 폴더 `S`가 있어야 돈다
