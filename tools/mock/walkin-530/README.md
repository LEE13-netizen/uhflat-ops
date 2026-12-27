# 당일 손님 바로 입실(질문 530) 그림 — 가짜 자료, 화면 코드는 바꾸지 않음
`node tools/mock/walkin-530/render.js`로 다시 만든다. 설명: `docs/당일입실-530-설계메모.md`

- phone-1 목록 · phone-2 당일 손님 · phone-3 누른 뒤 · phone-4 방 바꾸기 · phone-5 예약표가 아직/다를 때 · phone-6 방금 나간 방
- pc-1 · pc-4(주간) 당일 손님 · pc-2 방 바꾸기 · pc-3 예약표가 아직/다를 때 + 다른 직원 화면

- `app-1~4-*.png`: 실제 앱 코드로 찍은 화면(가짜 자료, `SHOT=폴더 bash tools/qa/run-all.sh ui-walkin`).
- app-6 · app-7: 2026-12-27 새 배치(#931 · #938 포함 main) 위에서 찍은 「당일 손님 입실」 창(가짜 자료)
