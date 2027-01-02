# 개발 방식

**이 저장소가 화면·DB·서버 함수·로그인·권한 모두의 원본입니다.** 작업 원칙과 범위는 [CLAUDE.md](CLAUDE.md), 권한 정답표와 감사 기준은 [docs/운영투입-감사-기준.md](docs/운영투입-감사-기준.md)를 따릅니다.

- 처음(2026-11-26)에는 claude.ai 아티팩트 "통합 업무 시스템"(v0.19)의 화면을 옮겨 왔습니다(`tools/artifact-base/`, `tools/port-artifact.ps1`). 그 뒤로는 화면도 이 저장소에서 직접 고칩니다. 아티팩트 옮기기 도구는 2026-11-26 이후 쓰지 않았고 기록으로만 남겨 둡니다.
- `js/app.js`의 `[web]` 표시는 아티팩트 원본과 달라진 웹 수정이라는 뜻입니다.

## 고치는 순서
1. 브랜치를 따서 고친다. 묶음 하나 = PR 하나.
2. 배포 버전(`OPS_V` · `?v=`)은 **손대지 않는다** — 저장소에는 표식 `dev`만 두고 배포 때 자동으로 찍힌다(아래 "배포 버전", 2026-12-08~). 새 화면 파일을 붙이면 주소 끝에 `?v=dev`만 붙인다.
3. 자기 컴퓨터에서는 **관련 시험만** 돌린다: `bash tools/qa/related.sh --run`(아래 "관련 시험만"). 전체 `run-all`은 PR을 올리면 GitHub이 돌리고, 그 **GitHub "run-all" 성공이 "결과: 통과" 판정**이다(2026-12-12~). 새 기능은 `tools/qa/`에 시험을 하나 더 넣는다.
4. PR 설명에 자동화 전/후(입력·누름 수), 반대 관점, 시험 결과를 적는다(CLAUDE.md "기능 평가 기준").
5. 합친다. 문서만 바꾼 PR과 DB 변경 없이 run-all을 통과한 화면 수정은 **Ops 세션 검토 통과 → 바로 합침**(2026-12-04 대표 결정). DB 규칙이 든 PR은 대표가 합치라고 할 때만. 합치면 1~2분 뒤 **미리 보기 주소 `/next/`**(시험 DB)에 반영되고, **운영 화면은 정기 배포(14:00 · 23:30 KST)** 때 나간다(2026-12-21 결정 422 — 아래 "배포 안전장치").
6. DB 규칙(`supabase/migrations`)이 있는 묶음은: 설계 승인 → 코드 main 합침 → 운영 DB 백업 → 운영 적용 → 확인. 운영 적용은 대표 승인 뒤에만 한다.

## 구조
| 위치 | 내용 |
|---|---|
| `index.html`, `js/` | 업무 화면과 엔진 (`app.js` 화면 · `rooms.js`·`seocho-ct.js`·`stays.js` 예약표·청소표 해석 · `svc.js` 청소 · `desk.js` 불출·재고 · `naudit.js` 나이트 오딧 · `sales.js` 월 매출 · `tpl.js` 고객 응대 템플릿 · `i18n.js` 언어) |
| `web/config.js` | 운영/시험 Supabase 주소·공개 키(공개되어도 되는 키), 부서 공용 계정 목록(지금은 쓰지 않음, 아래 "로그인") |
| `web/auth.js` | 로그인 화면(개인 아이디 + PIN), 가입 신청, 첫 로그인 PIN 변경, 잠금, 자동 로그아웃 |
| `web/space-intro.js` | 로그인 화면의 우주 공간 그림 · 인트로(장식만, 로그인 동작과 분리 — `docs/로그인-우주인트로.md`) |
| `web/header.js`, `web/presence.js`, `web/feedback.js` | 머리글, 접속 중 표시, 의견 보내기 |
| `web/roommix.js`, `web/plan-seocho.js` | 룸 믹스(건물 전체 운영 현황) 올리기, 서초 층 배치도(PC 배치도는 `PlanView` = 세 건물 윗선을 맞춘 좌표, 나머지는 원래 도면 `PlanGeo`. 칸 글자는 글자 크기를 재지 말고 칸 너비로 판단 — Safari 「최소 글꼴 크기」, 시험 `ui-board-align`) |
| `web/room-plan.js`, `web/room-plan.css`, `web/plan-real.js` | 객실 구조(운영판 세 번째 보기, DB 규칙 0112 `roomPlan`) — 판매 타입별 호수 목록 → 방 하나 입체 그림 · 호수별 침대 배치 저장. `plan-real.js`(그리기)와 three.js는 방을 처음 열 때만 받는다. 도면 자료는 저장소에 넣지 않는다. 설계 `docs/객실구조-설계메모.md`, 시험 `ui-room-plan` |
| `supabase/functions/_shared/name-near.js` | 청소표 담당 이름의 한 글자 다른 표기 찾기(대표 결정 632 · DB 규칙 0122 `clean_alts`). 계산은 여기 하나, 화면은 `js/app.js` canonB · namesOf로 기억한 표기만 찾는다 — 담당 이름을 비교할 때는 splitNames(asgOf(id)) 대신 namesOf(id)를 쓴다. 시험 `name-near-test` · `ui-altname` |
| `web/staff.js` | 직원·권한 창, 일반 설정, 감사 로그 |
| `web/push.js`, `sw.js`, `manifest.webmanifest` | 잠금 화면 알림(웹 푸시, DB 규칙 0035 · 서버 함수 `push-send` · 암호화 `supabase/functions/_shared/webpush.js`). 서비스 워커는 화면 파일을 저장하지 않는다(알림만) |
| `web/sos.js`, `web/sos.css` | 긴급 알림 띠(대표 결정 485, DB 규칙 0103 `chat_sos`) — 사람 위험 · 화재 글이면 모든 화면 맨 위 빨간 띠 · [확인했습니다] · [상황 끝] · [잘못 울림] · [다시 알리기]. 서버 판정 `private.chat_sos_kind`와 화면 `js/chatparse.js` sos는 `tools/qa/chat-sos-same-test.js`로 맞춘다 |
| `web/chat.js` 글 끝 상태 | 채팅 글의 상태 한 낱말(stOf) · 사람이 할 일 단추(askOf) · 글을 누르면 자세히(resLine · needLine 그대로) — 대표 지시 588. 단추와 권한 판정은 resLine · needLine 한 곳에서만 고친다. 시험 `ui-chat-quiet`, 예전 결과 줄을 보는 시험은 `OPS.Chat.all(true)` |
| `web/view-as.js` | 직원 화면 보기(대표 지시 636) — SYSTEM OWNER가 책임자 · 부서장 · 하우스맨 · 룸메이드 화면을 보기만. 계정을 만든 직후 `OPS.Auth`를 그 직원 값으로 바꾸고, 저장은 서버로 나가는 요청(fetch) 한 곳에서 막는다(읽기 목록 `READ`에 있는 것만 지나감). **새 읽기용 서버 함수를 만들면 `READ`에 더한다**(빠지면 `view-as-test`가 실패로 알림). 서버가 「누구인가」로 답하는 화면을 새로 만들면 `OPS.Auth.view`일 때도 맞춘다. 시험 `ui-viewas` · `view-as-test` |
| `web/photo-view.js`, `web/photo-view.css` | 사진 크게 보기 한 곳(대표 결정 605) — 채팅 · 업무 · 하자 · 분실물 · 폐기 · 택배 사진. 새 사진 칸도 `OPS.PhotoView.open({ n, i, src, title })`로 연다(받기 · 권한 · 주소 놓기는 부르는 쪽). 시험 `ui-photozoom` |
| `web/chat-en.js` | 영어 화면의 채팅 글(대표 지시 576) — 저장된 번역 → 사전(흔한 말 · 불출) → 화면에 보이는 글만 서버 함수 `chat-ai` translate. 화면 글은 `js/i18n.js` 한 곳. 시험 `ui-en-chat` |
| `web/store-supabase.js` | 저장 창구(`OPS.Store`)를 Supabase로 연결 |
| `web/web.css` | 로그인·직원 창 스타일, 시험 환경 경고 띠 |
| `supabase/` | DB 규칙(migrations), 서버 함수(functions: login · signup · change-pin · staff-admin · ops-reset) |
| `tools/qa/` | 전체 점검(`run-all.sh`)과 시험들 |
| `tools/port-artifact.ps1`, `tools/artifact-base/` | 처음 아티팩트 → 웹 옮기기 도구와 원본(기록용, 지금은 쓰지 않음) |
| `docs/` | 분석 보고서, 설계서 |
| `backups/` | 내려받은 운영 데이터 백업 자리 (저장소에 올리지 않음) |

## 환경
- 운영: https://lee13-netizen.github.io/uhflat-ops/ → Supabase `vtlzettgvppkjrvipvyj`
- 시험: localhost 또는 `?env=staging` → Supabase `vgdavojjtfchdlfzngtk` (화면 맨 위 빨간 "시험 환경" 띠)

## 로그인 (2026-12-04 기준)
- **개인 계정만** 씁니다(개인 아이디 + PIN). 새 직원은 로그인 화면의 "가입 신청" → SYSTEM OWNER·부서장 승인, 또는 관리자가 설정에서 직접 추가합니다.
- 부서 공용 PIN 로그인은 **꺼져 있습니다**. 서버 설정 `app_settings.legacy_dept_login = false`가 우선하며(SYSTEM OWNER 설정의 스위치), `web/config.js`의 `legacyDeptLogin: true`는 서버 값을 못 읽을 때만 쓰는 기본값입니다. 코드는 아직 남아 있습니다.
- 직급: 매니저 · 책임 매니저 · 부서장(DB 규칙 0025), 모두 자기 부서만. SYSTEM OWNER는 전체.

## 지켜야 할 것
- 저장은 `OPS.Store` 창구로만 한다. 화면 코드에서 Supabase를 직접 부르지 않는다.
- DB 규칙을 운영에 적용하기 전에는 바뀌는 표를 DB 안에 먼저 백업한다(`private.backup_before_00NN`, 적용 보고에 행 수를 적는다). 유료 요금제 전환 뒤에는 자동 백업도 함께 본다.
- DB 규칙 되돌리기: `supabase/rollback/00NN_*.down.sql`을 쓴다. **0018 뒤로 0056 · 0064 · 0065 · 0084 네 규칙은 되돌림 파일이 없다**(0001~0017도 없음). 필요하면 이렇게 한다(대표 승인 뒤, 적용 전 백업 `private.backup_before_00NN…`이 있는지 먼저 확인):
  - 0056(내일 청소표 표 · 함수): 표를 지우면 고정 메모 · 청소기준 · 마지막 전체재실 날짜가 사라지고 청소표 연동의 기준 숫자 저장도 실패한다 → 지우지 않는다. 구글 자동 생성만 끄려면 함수 비밀 `GDRIVE_CLEAN_TEMPLATE`을 비운다.
  - 0064(`gsheet_make_input`) · 0065(`gsheet_resv_input`): 새로 만든 읽기 함수라 되돌릴 옛 정의가 없다. 되돌리기 = 함수 삭제인데, 지금은 서버 함수(0064 = gsheet-sync · signup · staff-admin · chat-ai, 0065 = gsheet-resv)가 부르므로 그 함수들을 먼저 옛 판으로 바꾼 뒤에만.
  - 0084(`private.chat_push_ref`): 0076 파일의 같은 함수 정의를 다시 실행한다.
- 비밀 키(service_role)·PIN 비밀값은 코드에 넣지 않는다(서버 함수·Vault에만).
- 운영 반영 전에 시험 환경에서 먼저 확인한다.

## 변경할 때마다 자동 점검 (2026-11-26~)
무엇을 고치든 배포 전에 한 번 전체 점검 **"결과: 통과"**. 2026-12-12부터 이 판정은 **GitHub Actions의 점검 "run-all" 성공**이다(PR마다 · main에 합칠 때마다 자동).
```
bash tools/qa/run-all.sh            # 전체(지금처럼 한 번에, 약 1시간)
bash tools/qa/run-all.sh --shard 2/7  # 7조각 중 2번만(GitHub이 이렇게 7조각을 동시에 돌림)
bash tools/qa/run-all.sh --list     # 전체 항목 이름(base · clock · sql + 화면 시험)
bash tools/qa/run-all.sh ui-asg ui-dirty   # 고른 시험만(빠른 확인용 — "결과: 통과" 판정이 아님)
```

### GitHub 자동 점검 = 7조각 동시(2026-12-12~ 5조각, 2026-12-31부터 7조각)
> (2026-12-12 대표 지시, Ops 5기 채팅 원문 약 07:1x UTC "리스크가 크면, 천천히해도 괜찮고 빠른 반영 괜찮은건 진행" — Ops 질문 213 방안 1 · 2, Ops 해석: 위험이 낮은 1 · 2는 지금 진행) 배경 대표 지적 원문 "지금 ops 사용 전이고 실구동은 10일정도뒤일텐데 메인반영이 늦다보니까 어디까지 진행된건지 바로바로 확인이 안돼" — 화면 PR 하나가 main에 들어가기까지 약 2~2.5시간(작업 세션 run-all 약 1시간 + GitHub run-all 약 1시간).

- `.github/workflows/run-all.yml`이 같은 `run-all.sh`를 `--shard 1/7` ~ `7/7`로 **다른 컴퓨터 7대에서 동시에** 돌린다(조각마다 자기 시험 서버). 점검 결과 이름: `run-all 조각 n/7`.
- 마지막 점검 **`run-all`**(합치기 판정이 보는 이름 그대로)이 ① 7조각 모두 성공 ② 조각들이 돈 항목을 합친 것 = `run-all.sh --list`(빠진 것 0 · 두 번 돈 것 0)를 확인한다. 하나라도 아니면 실패.
- 나누기: `tools/qa/shard.py`가 `tools/qa/shard-weights.tsv`(시험마다 걸린 초)로 조각마다 시간이 비슷하게 나눈다. 같은 목록이면 늘 같은 나누기라 겹치거나 빠지는 시험이 없다. **새 화면 시험은 시간표에 없어도 저절로 들어간다**(가운데 값으로 침). 조각 시간이 많이 벌어지면 GitHub 기록 `run-all-times`(시험마다 걸린 초)로 시간표를 갱신한다.
- 화면 시험 밖 단계(문법 · 시뮬레이션 · 정산 엔진 등 1~4 · 6~9단계)는 항목 이름 `base` 하나로 한 조각에서 돈다.
- **시험 도구를 못 받으면 실패**(2026-12-31 대표 결정 621): xlsx · supabase-js · acorn · playwright · PostgreSQL이 없으면 건너뛰지 않고 "결과: 실패". 화면 시험이 스스로 `[NOTE] … 건너뜀`을 찍어도 전체 점검에서는 실패다(이름을 골라 돌릴 때는 알리기만).
- **새 시험은 시계를 정한다**: 화면 시험은 `ui-common.js`의 `open`이나 `page.clock.install`(없으면 `clock-pin-test`가 실패로 알림), 계산 시험은 시각을 넘겨주거나 Date를 고정한다. 넣기 전에 여러 시각으로 돌려 보기: `bash tools/qa/clock-times.sh ui-이름`(하루 다섯 시각 + 1월 1일). 계산 시험 전부(`base`)는 항목 `clock`이 점검 때마다 여섯 시각으로 돌린다.
- **서버 규칙(SQL) 시험** = 항목 `sql`(`tools/qa/sql/sql-run.sh`): 그 컴퓨터 안의 PostgreSQL에 규칙을 모두 올리고 `sql-list.tsv`에 적힌 시험을 돌린다(시험 · 운영 DB에 접속하지 않음). 새 `.sql` 시험을 만들면 그 목록에 통과 수를 적는다 — 안 적으면 실패로 알린다.
- 한 컴퓨터에서 조각 여러 개를 동시에 돌리려면 포트를 바꾼다: `QA_PORT=8766 bash tools/qa/run-all.sh --shard 2/7`(복사한 시험 파일의 주소만 바뀜).

### 작업 세션은 "관련 시험만"(2026-12-12~)
- `bash tools/qa/related.sh` → 최신 origin/main과 비교해 바꾼 파일(커밋 + 아직 커밋 안 한 것)로 관련 시험을 골라 보여 준다. `--run`을 붙이면 바로 돈다. 파일을 직접 줄 수도 있다(`bash tools/qa/related.sh web/laundry.js`).
- 고르는 규칙(`related.sh` 안의 표): 바꾼 시험 파일 자체 · 화면 파일별 묶음(예: `web/laundry.js` → `ui-linen*` · `ui-laundry` · `ui-settle-hk`) · 이름이 같은 시험(`web/mine.js` → `ui-mine`) · 그 파일 이름을 적어 둔 시험 · 맛보기 3개(`ui-ia` · `ui-home` · `ui-scen`). `tools/`·`supabase/`·`.github/`·정산 · 검색 엔진을 바꾸면 `base`도.
- 여러 화면이 함께 쓰는 파일(`js/app.js` · `js/core.js` · `js/svc.js` · `js/store.js` 등)은 자동으로 고를 수 없다 → 고친 화면의 시험 이름을 직접 더한다(`bash tools/qa/run-all.sh ui-asg ui-dirty …`).
- 이 목록은 "빨리 걸러 보기"다. 빠진 시험이 있어도 GitHub 전체 점검이 잡는다. **관련 시험만 돌린 결과로 "통과"를 보고하지 않는다** — PR 설명에는 돌린 시험 이름 · 결과를 적고, 판정은 GitHub `run-all`.
- 배포 전 "결과: 통과" 규칙은 그대로다. 바뀐 것은 판정 자리(작업 세션 컴퓨터 → GitHub)뿐.
- 문법 → 34대 동시 사용 하루 시뮬레이션(기록 손실 0이어야 함) → 청소 기록 불러오기 시험 → 청소표 담당 읽기 → 화면 시나리오(프론트·키핑·시설, PC·휴대폰 폭, 분류·미마감·내 방)
- 끝에 **"결과: 통과"**일 때만 운영 반영. (인수인계 · 근무 끝 시험도 이제 통과해야 한다 — 예전의 "알려진 미구현은 통과로 친다"는 없어짐)
- 실제 예약 패턴(날짜만)으로 돌리려면 `tools/qa/data/stayIndex.json`을 둔다(저장소에 올리지 않음). 없으면 가짜 숙박 기간을 만든다
- 새 기능을 넣으면 `tools/qa/`에 시나리오를 하나 더 넣는다. **화면 시험은 `tools/qa/ui-이름.js`로 두기만 하면 run-all이 스스로 찾아 이름순으로 돌린다**(2026-12-08~, 대표 결정 질문 20 ②). `run-all.sh`의 목록 줄을 고치지 않는다. 시험이 아닌 파일(공용 함수 · 측정용)이나 따로 돌리는 파일은 그 파일 **첫 줄에 `// qa:skip 이유`**를 적는다(지금: `ui-common` · `ui-persona` · `ui-auth-tab`). 점검은 화면 시험 앞에 "시험 N개(… 제외: …)"를 찍는다
- 화면 시험은 점검이 직접 띄우는 시험 서버(`127.0.0.1:8765`)를 쓴다. 다른 프로그램이 그 포트를 잡고 있으면(끊긴 이전 점검이 남긴 서버 · 손으로 띄운 시험 서버) 점검이 화면 시험 전에 **"실패: 8765 포트 …"**로 멈춘다 → `pkill -f 'http.server 8765'`로 끄고 다시 돌린다 (2026-12-03~. 전에는 조용히 남의 화면 파일로 돌아, 첫 화면 시험 `ui-brand`·`ui-signup`·`ui-ia`·`ui-auth-tab`만 "첫 화면이 안 그려짐"으로 실패했다)
- 화면 시험은 외부 주소 없이 돈다: Supabase 라이브러리(jsdelivr)·서버 응답은 첫 화면 시험이 대신 주고, 엑셀 도구(cdnjs)는 연결이 안 되면 로컬 사본으로 바꾸고 "알림:" 한 줄을 남긴다. 글꼴(Google Fonts) 링크는 시험 페이지에서 **항상** 뺀다(2026-12-08~. 도중에 연결이 끊기면 화면과 상관없는 콘솔 오류로 시험이 실패했기 때문 — 한계: 치수 검사가 기기 기본 글꼴 기준이라, 실제 글꼴은 시험용 주소 · 실기기에서 본다). npm(`xlsx`·`jszip`·`@supabase/supabase-js` 내려받기)만 필요하다

## 배포 버전(휴대폰 캐시)
> (2026-12-08 대표 결정, Ops 질문 19~21(2026-12-08)에 원문 "19 가 20가 21. 객실 예약표 시트에 전체 타입 구조. 반영되어있음" 중 20 = 가) **화면 PR 대기 줄 개선**: 배포 버전 번호를 PR마다 손으로 올리지 않게 자동으로, run-all 시험 목록도 자동으로(목록 줄 충돌 없애기), PR마다 자동 점검. 지금은 PR마다 이 번호와 시험 목록이 겹쳐 하나를 합칠 때마다 나머지가 다시 맞추고 다시 점검한다. 바뀐 방식이 main에 들어가기 전까지는 아래 규칙 그대로 따른다.
> (2026-12-08 대표 결정, Ops 질문 22~25(2026-12-08)에 원문 "22~25가" 중 22 = 가) 배포 버전 자동은 GitHub 저장소 Settings → Pages → Source를 "GitHub Actions"로 바꾸는 방식으로 한다(대표가 한 번 직접 설정). 배포할 때 번호가 자동으로 붙고 main에 번호 커밋이 생기지 않는다. 첫 자동 배포가 실패하면 사이트는 직전 판 그대로. 비밀 키 필요 없음. 설정을 바꾸는 시점 = **자동 배포 PR이 main에 합쳐진 직후**(그 전에 바꾸면 배포가 멈춘다).
> (2026-12-08 대표 결정, Ops 질문 75에 원문 "75 가") 자동 배포 PR(#180)을 합치는 즉시 Ops가 알리면 대표가 바로 ① Settings → Pages → Build and deployment → Source = "GitHub Actions" ② Actions → deploy → [Run workflow] → success(초록) 확인을 한다. 버전 번호가 제대로 찍혔는지는 Ops가 확인한다. 설정이 늦으면 그동안 휴대폰에 새 화면이 최대 10분 늦게 반영될 수 있다.

**지금 방식(2026-12-08~, 결정 20 · 22 = 가)**: 저장소에는 표식 `dev`만 둔다.
- `index.html`의 `OPS_V="dev"`와 css · js 주소 끝 `?v=dev`, `settle/*.html` · `na/*.html`의 자기 파일(js · css) 주소 끝 `?v=dev`.
- **PR은 이 줄을 바꾸지 않는다** → 화면 PR끼리 `index.html` 버전 줄 충돌이 없다(전에는 하나 합칠 때마다 나머지가 main을 받고 다시 점검).
- main에 합치면 GitHub Actions `deploy`가 `tools/deploy/stamp.sh`로 `dev`를 **배포 버전 = 한국 시각 + 커밋 7자**(예: `20261208-1712-ab12cd3`)로 바꿔 Pages에 올린다. 시각이 늘 늘어나고 같은 분에 두 번 합쳐도 값이 다르다.
  - 찍기 검사(하나라도 틀리면 **배포하지 않음** — 사이트는 직전 판 그대로, Actions 오류에 파일 · 자리 수가 나온다): 파일마다 "바꾼 수 = 원래 dev 표식 수"(기대 개수를 손으로 적지 않고 센다 → 새 화면 파일도 저절로), 남은 `dev` 0, `index.html` `OPS_V` 1개.
- 휴대폰 캐시: 전과 같다. `index.html`(Pages 캐시 10분)이 새 값을 가지면 js · css를 새로 받는다. 되돌리기(revert)도 새 배포라 새 값이 찍힌다.
- 새 화면 파일을 붙일 때: `index.html` `OPS_APP_SCRIPTS`에 넣은 파일은 `OPS_V`로 저절로 찍힌다. `settle/` · `na/` 화면에 `<script src>`를 더하면 끝에 `?v=dev`를 붙인다(빠뜨리면 검사 실패).
- 검사: `bash tools/qa/ops-v-check.sh`(몇 초, `run-all.sh` 6번에서도 돈다). 실패로 치는 것: `OPS_V`가 `dev`가 아님(손으로 숫자를 넣음) · `?v=` 값이 `dev`가 아님 · `settle/` · `na/` 자기 파일에 `?v=dev`가 없음 · 배포 찍기(stamp.sh) 시험 실패.
- 필요한 설정: 저장소 Settings → Pages → Source = "GitHub Actions"(대표가 한 번, 이 방식이 main에 들어간 직후). 되돌리기: Source를 "Deploy from a branch"(main)로 돌리고 PR을 revert.
- 예전 방식(2026-12-07까지): PR마다 `OPS_V` · `?v=`를 지금 시각으로 올리고, main보다 커야 했다.

### 배포 안전장치(2026-12-21 결정 422 = 가 — 설계 `docs/배포-안전장치-422.md`)
- **운영 판 = 가장 최근 git 꼬리표 `rel/YYYYMMDD-HHMM`(KST).** 꼬리표는 추가만(지우거나 옮기지 않음), 설명 = JSON(종류 · 커밋 · 배포 버전 · 화면 번호 · 바뀐 PR · 흐름 시험 · 사유). 사이트의 `release.json`도 같은 내용.
- `deploy.yml` 두 작업: **release**(판 정하기 → 꼬리표, `group: release`) · **deploy**(늘 "가장 최근 꼬리표 → `/` + main 최신 → `/next/`"를 묶어 올림, `group: pages`). 기다리던 배포가 더 새 배포에 밀려 취소돼도 나중 배포가 최신 꼬리표를 올리므로 판이 뒤로 가지 않는다.
- **정기 배포 시작 전(env `DEPLOY_SCHEDULE_FROM` = 2026-12-28 00:00 KST, 2026-12-22 대표 지시)**: 합칠 때 main 최신을 바로 운영 판으로(꼬리표 `direct`) · 정기 실행은 건너뜀 · 되돌림 상태면 바로 내보내지 않음. 그 시각이 지나면 저절로 아래대로.
- **합칠 때(push)**: 운영 판은 같은 꼬리표에서 같은 파일로 다시 묶고(휴대폰 캐시 그대로) `/next/`만 새로. 꼬리표가 하나도 없으면 그때 main 최신에 처음 꼬리표(`init`).
- **정기 시각(14:00 · 23:30 KST) = `tools/deploy/release.py` `SLOTS` 한 곳.** GitHub 예약은 이 저장소에서 늘 4시간 30분~7시간 30분 늦어(12/22~28, 12번 모두) `deploy-clock.yml`이 매시간 · 합칠 때마다 시작해, 다음 시각이 5시간 30분 안이면 기다렸다가 `deploy.yml` 「정기 배포」를 부른다. 회차마다 한 번 · 60분 넘게 늦으면 안 내보내고 빨간 실패 「정기 배포 놓침」. "취소됨"으로 끝난 deploy-clock은 정상(더 새 것이 줄을 이어받음). 손으로: 60분 안에 Actions → deploy → 「정기 배포」, 그 뒤는 「긴급 배포」.
- **정기 배포가 고르는 판**: main 줄기에서 GitHub `run-all`이 **회차 시각까지 성공으로 끝난** 가장 최근 커밋(14:00에 나가려면 합치기는 13:30쯤까지, 운영 판 커밋에 닿으면 멈춤) → 흐름 시험 → 꼬리표 → 배포. 바뀐 것 없음 · 되돌림 상태면 건너뜀.
- **수동(Actions → deploy → Run workflow → 「종류」, 누르는 사람 = 대표 — Ops 토큰은 Actions 경로가 프록시에서 막힘, 2026-12-21 Ops 확인)**: `긴급 배포`(정기와 같은 후보 · 시험, 흐름 시험 실패해도 나가고 "흐름 시험 실패 · 긴급" 기록 — Ops 판단 Q4) · `되돌리기`(「판」 비우면 바로 앞 판, 새 꼬리표, 2~3분) · `정기 다시 켜기`(되돌림 뒤 고침이 합쳐지면, Ops가 대표에게 요청) · `미리 보기만 새로`.
- **② 흐름 시험**: 시험 계정 비밀이 들어오기 전에는 "없음(시험 계정 비밀 미설정)"으로 기록하고 run-all만 본다(Ops 판단 Q2). 비밀 · 시험 코드는 다음 PR.
- **`/next/`**: `web/config.js`가 주소 `/next/`면 시험 DB 고정(`?env=prod`도 안 들음), `web/auth.js` 띠 「미리 보기 · 시험 DB — 직원 업무용 아님」, `noindex` · 설치 이름 "UHC OPS 미리 보기", `tools/` · `docs/` 뺌(`tools/deploy/build-site.sh`). 운영 화면에 `/next/` 링크를 두지 않는다.
- **「버전」을 누르면** 한 줄 아래 바뀐 것 최대 3줄 + "외 n건"(`release.json`, 미리 보기는 "다음 배포에 들어갈 것").
- 운영 DB · 서버 함수 적용(Ops 판단 Q3): 옛 화면과 같이 돌게 만들어 그 화면이 든 정기 배포보다 먼저 적용, 새 화면만 받는 변경이면 정기 배포 바로 뒤. 적용 직전 대표 알림 그대로.
- 시험: `bash tools/qa/deploy-release-test.sh`(가짜 git 저장소, run-all 6-1) · `ui-ver` ⑥.

### 화면 버전 번호(머리줄의 "v2.07")
> (2026-12-09 대표 지시, 원문 "현재 버전 정보도 상단에 출력해서 몇버전인지 표기 업데이트 메인에 반영된기준으로 한번일시 0.1 열번이면 0.10 백번이면 1.00 이런식") Ops 해석: 1번 = 0.01 · 10번 = 0.10 · 100번 = 1.00(CLAUDE.md 기록).

- **버전 = main에 합친 횟수 ÷ 100, 소수 둘째 자리.** 합친 횟수 = `git rev-list --count --merges --first-parent HEAD`(main 줄기의 합치기 커밋 수). 207번이면 `v2.07`.
- 저장소에는 표식만 둔다: `index.html`의 `OPS_REL="dev"`. **PR은 이 줄을 바꾸지 않는다.** 배포 때 `tools/deploy/rel.sh --count`가 세고 `tools/deploy/stamp.sh`(네 번째 값)가 찍는다. 그래서 `deploy.yml`의 checkout은 `fetch-depth: 0`(전체 이력)이어야 한다 — 얕은 복제면 세지 않고 배포를 멈춘다(틀린 번호를 내보내지 않기 위해).
- 보이는 곳: PC는 머리줄 로고 옆 단추. 휴대폰과 키핑 · 시설 단순 화면은 맨 위 오른쪽 구석의 작은 글자(누르는 것이 아니다 — 휴대폰 머리줄 · 360px 영어 단순 화면에는 44px 단추 자리가 없고, 작은 단추는 디자인 기준 위반이다).
- 누르는 곳(누르면 한 줄 "v2.07 · 2026-12-09 10:12 배포 · 커밋 7자"): PC 머리줄 단추 · 메뉴 맨 아래 "버전 v2.07" · 단순 화면 맨 아래 "버전 v2.07"(모두 44px 이상). 프로그램 안의 `OPS.VERSION`(의견 보내기 · 내보내기 파일)이 같은 값이다. 손으로 적던 `v0.23`은 없앴다.
- 배포본이 아니면(시험 페이지 · 내 컴퓨터) `dev`로 보인다.
- 시작 번호를 바꾸려면 `tools/deploy/rel.sh`의 `BASE`(빼는 수) 한 곳만 고친다(0 = 처음부터).
- 번호가 오르는 때: main에 합칠 때만. 손으로 다시 배포(workflow_dispatch)해도 번호는 같다. 합치기 커밋 없이 main에 직접 넣은 커밋은 세지 않는다.
- 검사: `bash tools/qa/ops-v-check.sh`(표식 · 계산 1 → 0.01 · 10 → 0.10 · 100 → 1.00 · 찍기 · deploy.yml), 화면은 `tools/qa/ui-ver.js`.
