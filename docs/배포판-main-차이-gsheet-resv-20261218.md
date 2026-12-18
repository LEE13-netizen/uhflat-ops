# 서버 함수 gsheet-resv — 배포판과 main이 다른 곳 (2026-12-18 정리)

Ops 9기 요청(#527): 다음 정상 배포 때 한 번에 맞추기 위한 기록입니다. 값(손님 정보 · 비밀)은 없고 파일 이름 · 지문만 적습니다.
지문 = 파일 내용 sha256 앞 16자. 시험 · 운영은 Supabase에서 배포된 파일을 다시 읽어 계산했고, main은 `node tools/deploy/gsheet-resv-bundle.js`로 만든 묶음에서 계산했습니다(main = 2026-12-18 01:0x UTC).

| 파일 | main | 시험 v8 (12/18 배포) | 운영 v9 (12/18 배포) |
|---|---|---|---|
| gsheet-resv/index.ts | c595e1b59cef3125 | a521ce0ed815534f | c595e1b59cef3125 (= main) |
| _shared/rooms.js | f33d2e35ff358f12 | 8a5b9c9171b1b7dd | f33d2e35ff358f12 (= main) |
| _shared/resv-sync-core.js | f66ec01b04693dbd | 8cd86dd34e7da5b6 | 6df5df25a0d37aa8 (= #527 브랜치) |
| _shared/seocho-ct.js | 0706a8f86d9159af | cbad3494099ab37a | cbad3494099ab37a (= 시험) |
| _shared/common.ts | 같음 | 같음 | 같음 |

## 무엇이 다른가
- **시험 v8**은 0068(결정 238 — 읽은 숙박 목록 `p_seen`) **이전 판**입니다. `index.ts` · `rooms.js`(stayKeys) · `resv-sync-core.js`(seen)에 0068 코드가 없습니다.
  - 시험 DB에는 0068 규칙이 이미 적용돼 있습니다. 그래서 다음 정상 배포 때 main 묶음을 그대로 올려도 됩니다.
  - 12/13 뒤로 시험 예약표 연동은 돌지 않았습니다(스크립트 RESV_TARGETS = prod).
- **운영 v9**(v8 + #527 한 줄)는 main과 비교해 `seocho-ct.js`만 이전 판입니다. 빠진 main 변경 둘:
  - 9beca06: 4자리씩 띄어 쓴 카드번호 꼴
  - edbf6bb: 손 메모 「플랫폼 - 직원」 줄 뒤에서 이름 · 예약번호 찾기
- **#527(객실 타입 40 → 120)**은 각 환경의 지금 판에 `resv-sync-core.js`의 label 한 줄만 바꿔 배포합니다.
  - 시험: 12/18 배포함. 배포 내용을 다시 읽어 준비한 파일과 글자 대조했고, v7과 다른 줄은 그 한 줄뿐입니다.
  - 운영: 12/18 01:21 UTC 배포함(v9). 같은 방식으로 글자 대조했고, 배포 뒤 예약표 연동 성공 · 실패 0입니다.
  - 그래서 위 차이(0068 · seocho-ct)는 이번 배포로 바뀌지 않습니다.

## 다음 정상 배포 때
1. main 묶음(`gsheet-resv-bundle.js`)을 시험에 배포하고, 시험 예약표 연동 1회를 확인합니다.
2. 같은 묶음을 운영에 배포합니다(운영 0068 적용 여부 먼저 확인).
3. 이 표의 세 열이 모두 main 지문과 같아지면 이 메모를 지웁니다.
