# 메일 예약 자동 접수 (사본 시험)

예약 알림 메일(10개 플랫폼)을 회사 계정 Apps Script가 5분마다 읽어 **시험 시트**에 한 줄씩 넣습니다.

- `parse.js` — 메일 읽기 규칙(Apps Script에는 `parse`라는 스크립트 파일로 그대로 붙여 넣음)
- `Code.gs` — 5분마다 실행, 시트 쓰기, 중복 방지, 취소·변경 표시
- 시험: `node tools/qa/mail-booking-test.js` (가짜 견본, `run-all.sh` 4-3)

설계·한계·설치 순서: [docs/메일-예약-자동접수-설계.md](../../docs/메일-예약-자동접수-설계.md)

`parse.js`를 고치면 Apps Script의 `parse` 파일도 같은 내용으로 바꿔 붙여 넣어야 합니다.
