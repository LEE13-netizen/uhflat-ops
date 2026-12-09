# 운영 시뮬레이션 도구

계획 · 가정 · 시나리오 목록 · 판정 기준: [docs/운영-시뮬레이션-계획.md](../../docs/운영-시뮬레이션-계획.md). 모든 자료는 지어낸 값입니다.
`run-all.sh`에는 넣지 않았습니다(기존 `ops-day-sim.js` · `hotspot-sim.js`만 run-all 2번에서 돕니다).

| 파일 | 내용 | 실행 |
|---|---|---|
| `month-sim.js` | 한 달 × 35명 엔진 시뮬레이션 + 끼워 넣는 시나리오(역방향 · 동시 · 휴먼 에러 · 권한 우회 · 끊김 · 날짜 경계) + 데이터 대조 | `node tools/sim/month-sim.js --seed 7 --days 30 --out r.json --md r.md [--dump month.json] [--inject 0]` |
| `lib/` | 가상 시계 · 엔진 불러오기(`engine.js`), 가짜 서버 · 쓰기 규칙 흉내(`server.js`), seed 난수(`rng.js`) | |
| `ui-site.sh` · `ui-sim.js` | 로컬 시험판(포트 8766)에서 화면 시나리오(page.clock) | `W=$(mktemp -d); bash tools/sim/ui-site.sh $W && S=$W node tools/sim/ui-sim.js --dump month.json --out ui.json; kill $(cat $W/srv.pid)` |
| `staging/probe-sql.js` | 시험 DB 서버 규칙 점검 SQL 만들기(끝에 모두 되돌림) · 결과 표 | `node tools/sim/staging/probe-sql.js > probe.sql` → 시험 DB에서 실행 → 오류 글 저장 → `node tools/sim/staging/probe-sql.js --parse 결과.txt` |
| `ops-day-sim.js` · `hotspot-sim.js` | (기존) 하루 34대 · 한 카드 50명 동시 | run-all 2번 |

- 재현: 같은 seed · 일수 · 시작일 · 같은 코드 = 같은 `stateHash`.
- 운영 DB(`vtlzettgvppkjrvipvyj`)에는 쓰지 않습니다. `probe-sql.js`는 시험 DB(`vgdavojjtfchdlfzngtk`)에서만 실행합니다.
- 시험 DB 접속 키 · 비밀번호는 쓰지 않습니다(SQL 안에서 JWT sub로 로그인을 흉내). 실제 로그인 시험을 덧붙일 때도 키는 저장소 밖 환경 변수에 둡니다.
