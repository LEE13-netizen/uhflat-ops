# 개발 방식

**업무 화면은 claude.ai 아티팩트 "통합 업무 시스템"에서 만들고, 이 저장소는 그 화면에 웹 기능(개인 로그인·권한·Supabase)을 덧입혀 운영합니다.**
DB·서버 함수·로그인·권한은 이 저장소가 원본입니다.

## 아티팩트에서 바꾼 화면을 웹에 반영할 때
Claude Code에 "아티팩트 바꾼 것 웹판에 반영해줘"라고 요청하면:
1. 아티팩트 최신 파일(index.html, js/*.js)을 받는다.
2. `tools/port-artifact.ps1 -From <받은 폴더>` 실행 → `index.html`, `js/` 갱신 + `js/app.js`에 웹 수정(`[web]`) 덧입힘.
   기준 문장이 바뀌어 맞지 않으면 스크립트가 멈추고 어느 수정인지 알려 준다.
3. 부서·권한 구조가 바뀌었으면 `web/auth.js`, DB(`supabase/migrations`)도 맞춘다.
4. localhost(시험 환경)에서 로그인·권한·화면 확인 → 운영 DB 반영 → GitHub에 올림(1~2분 뒤 반영).

## 구조
| 위치 | 내용 |
|---|---|
| `index.html`, `js/` | 업무 화면과 엔진 (아티팩트에서 옮김) |
| `web/config.js` | 운영/시험 Supabase 주소·공개 키, 부서 공용 계정 목록 |
| `web/auth.js` | 로그인 화면(개인 아이디 + PIN, 부서 공용 PIN), 첫 로그인 PIN 변경, 잠금, 자동 로그아웃 |
| `web/staff.js` | 직원·권한 창, 일반 설정, 감사 로그 |
| `web/store-supabase.js` | 저장 창구(`OPS.Store`)를 Supabase로 연결 |
| `web/web.css` | 로그인·직원 창 스타일, 시험 환경 경고 띠 |
| `supabase/` | DB 변경(migrations), 서버 함수(functions) |
| `tools/port-artifact.ps1` | 아티팩트 → 웹 반영 도구 |
| `docs/` | 분석 보고서, 설계서 |
| `backups/` | 운영 데이터 백업 (저장소에 올리지 않음) |

## 환경
- 운영: https://lee13-netizen.github.io/uhflat-ops/ → Supabase `vtlzettgvppkjrvipvyj`
- 시험: localhost 또는 `?env=staging` → Supabase `vgdavojjtfchdlfzngtk` (화면 맨 위 빨간 "시험 환경" 띠)

## 지켜야 할 것
- 저장은 `OPS.Store` 창구로만 한다. 화면 코드에서 Supabase를 직접 부르지 않는다.
- DB 구조를 바꾸기 전에는 `backups/`에 먼저 백업한다.
- 비밀 키(service_role)·PIN 비밀값은 코드에 넣지 않는다(서버 함수·Vault에만).
- 운영 반영 전에 시험 환경에서 먼저 확인한다.

## 변경할 때마다 자동 점검 (2026-11-26~)
무엇을 고치든 배포 전에 한 번:
```
bash tools/qa/run-all.sh
```
- 문법 → 34대 동시 사용 하루 시뮬레이션(기록 손실 0이어야 함) → 청소 기록 불러오기 시험 → 청소표 담당 읽기 → 화면 시나리오(프론트·키핑·시설, PC·휴대폰 폭, 분류·미마감·내 방)
- 끝에 **"결과: 통과"**일 때만 운영 반영. 알려진 미구현(교대·인수인계·업무 마감)은 따로 표시되고 통과로 친다
- 실제 예약 패턴(날짜만)으로 돌리려면 `tools/qa/data/stayIndex.json`을 둔다(저장소에 올리지 않음). 없으면 가짜 숙박 기간을 만든다
- 새 기능을 넣으면 `tools/qa/`에 시나리오를 하나 더 넣는다
- 화면 시험은 점검이 직접 띄우는 시험 서버(`127.0.0.1:8765`)를 쓴다. 다른 프로그램이 그 포트를 잡고 있으면(끊긴 이전 점검이 남긴 서버 · 손으로 띄운 시험 서버) 점검이 화면 시험 전에 **"실패: 8765 포트 …"**로 멈춘다 → `pkill -f 'http.server 8765'`로 끄고 다시 돌린다 (2026-12-03~. 전에는 조용히 남의 화면 파일로 돌아, 첫 화면 시험 `ui-brand`·`ui-signup`·`ui-ia`·`ui-auth-tab`만 "첫 화면이 안 그려짐"으로 실패했다)
- 화면 시험은 외부 주소 없이 돈다: Supabase 라이브러리(jsdelivr)·서버 응답은 첫 화면 시험이 대신 주고, 엑셀 도구(cdnjs)·글꼴(Google Fonts)은 연결이 안 되면 로컬 사본으로 바꾸거나 빼고 "알림:" 한 줄을 남긴다. npm(`xlsx`·`jszip`·`@supabase/supabase-js` 내려받기)만 필요하다

## 배포 버전(휴대폰 캐시)
`index.html`의 `OPS_V`와 css·js 주소 끝 `?v=`(모두 8곳)를 화면 파일(`js/`·`web/`·`index.html`)을 바꿀 때마다 **지금 시각(한국 시간)**으로 바꾼다.
- 형식: `YYYYMMDD-HHMM` (예: `20261203-1240`). 값 만들기: `TZ=Asia/Seoul date +%Y%m%d-%H%M`
- 안 바꾸면 휴대폰·태블릿이 예전 화면 파일을 한동안(GitHub Pages 기본 10분 이상) 그대로 쓴다.
- 같은 날 PR 여러 개가 합쳐지면 값이 겹치거나 거꾸로 갈 수 있다(2026-12-03 #13·#14가 같은 `20261203g`). 그래서 **합치기 직전에 main을 합치고 다시 검사**한다. main이 더 높으면 지금 시각으로 다시 올린다.
- 검사: `bash tools/qa/ops-v-check.sh`(몇 초, `run-all.sh` 6번에서도 돈다). 실패로 치는 것:
  - `OPS_V`와 `?v=` 값이 서로 다름
  - 이 브랜치가 정한 값이 날짜-시각 형식이 아님(예전 `20261203k` 같은 글자 형식 포함)
  - 화면 파일이 main과 다른데 값이 main보다 **같거나 낮음**(예전 글자 형식은 같은 날 날짜-시각보다 낮게 친다)
- 문서만 바꾼 브랜치는 main 값을 그대로 둬도 된다(화면 파일이 같으면 통과).
- 검사는 먼저 `git fetch origin main`으로 main 최신을 받아 비교한다. 못 받으면 알리고 이 컴퓨터의 `origin/main`과 비교한다.
