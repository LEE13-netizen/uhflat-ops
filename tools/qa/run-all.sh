#!/usr/bin/env bash
# 전체 점검 한 번에: 문법 → 동시 사용 시뮬레이션(기록 손실 0) → 불러오기 시험 → 화면 시나리오(로컬 1인 모드)
# 사용: bash tools/qa/run-all.sh   (실제 예약 패턴을 쓰려면 tools/qa/data/stayIndex.json 을 두면 됨 — 저장소에 올리지 않음)
# 끝에 "결과: 통과"면 배포해도 된다. (교대·인수인계·근무 마감 D2·D3·E1도 이제 통과해야 한다)
# 조각 나누기(2026-12-12, Ops 질문 213 방안 2 — GitHub 자동 점검을 동시에 여러 조각으로):
#   bash tools/qa/run-all.sh --shard 2/5   → 2번 조각만(항목 나누기 = tools/qa/shard.py + shard-weights.tsv). 인자 없으면 지금처럼 전부.
#   bash tools/qa/run-all.sh --list        → 전체 항목 이름(GitHub의 "run-all" 모음 단계가 조각들이 빠짐없이 돌았는지 맞춰 봄)
#   bash tools/qa/run-all.sh ui-asg ui-dirty → 이름을 준 화면 시험만(작업 세션용 "관련 시험만" — DEVELOPMENT.md). 이것은 "결과: 통과" 판정이 아니다.
#   bash tools/qa/run-all.sh --sweep        → 전체 자동 점검만(tools/qa/sweep-buttons.js — 직급별 모든 버튼 누르기, 판정이 아니라 표: tools/qa/out/). 시험 이름과 같이 주면 그 시험도
#   QA_BROWSER=webkit → 화면 시험 · 점검을 Safari 엔진으로(tools/qa/browser-pick.js — 시험 파일은 그대로). 기본 chromium
#   QA_PORT=8766 → 시험 서버 포트(기본 8765, 한 컴퓨터에서 조각 여러 개를 동시에 돌릴 때). QA_DONE=파일 → 돈 항목 이름을 그 파일에 적음.
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; QA="$ROOT/tools/qa"
PORT="${QA_PORT:-8765}"; SHARD=""; LIST=0; PICK=""; SWEEP=0
while [ $# -gt 0 ]; do
  case "$1" in
    --shard) SHARD="$2"; shift 2;;
    --shard=*) SHARD="${1#--shard=}"; shift;;
    --list) LIST=1; shift;;
    --sweep) SWEEP=1; shift;;
    -h|--help) sed -n '2,10p' "$0"; exit 0;;
    *) PICK="$PICK ${1%.js}"; shift;;
  esac
done
# 화면 시험 목록 = tools/qa/ui-*.js 전부(이름순). 시험이 아닌 파일 · 따로 돌리는 파일은 그 파일 첫 줄에 "qa:skip 이유"를 적는다
# (2026-12-08 대표 결정 질문 20 · 화면 PR 대기 줄 개선 ②: 공용 목록 줄을 PR마다 고치다 충돌하던 것을 없앰)
UI_TESTS=$(cd "$QA" && for f in ui-*.js; do head -1 "$f" | grep -q 'qa:skip' || echo "${f%.js}"; done | LC_ALL=C sort)
# 전체 항목: base(화면 시험 밖 1~4 · 6~9단계) + sql(10단계 서버 규칙 시험, 621) + clock(11단계 base를 여섯 시각으로, 621) + 화면 시험 + 로그인 화면 시험 2개(ui-auth-tab · ui-pledge, 진짜 supabase-js로 따로 돈다)
ALL_ITEMS=$(printf '%s\n' base clock sql $UI_TESTS ui-auth-tab ui-pledge | grep . | LC_ALL=C sort)
[ $LIST = 1 ] && { printf '%s\n' "$ALL_ITEMS"; exit 0; }
if [ -n "$SHARD" ]; then
  case "$SHARD" in [0-9]*/[0-9]*) ;; *) echo "잘못된 --shard 값: $SHARD (예: 2/5)"; exit 2;; esac
  MINE=$(printf '%s\n' "$ALL_ITEMS" | python3 "$QA/shard.py" "$QA/shard-weights.tsv" "${SHARD#*/}" "${SHARD%/*}") || exit 2
elif [ -n "$PICK" ]; then
  for t in $PICK; do printf '%s\n' "$ALL_ITEMS" | grep -qx "$t" || { echo "없는 시험 이름: $t (목록: bash tools/qa/run-all.sh --list)"; exit 2; }; done
  MINE=$(printf '%s\n' $PICK)
elif [ $SWEEP = 1 ]; then MINE=""
else MINE="$ALL_ITEMS"; fi
# Safari 엔진(2026-12-17): 시험 파일이 부르는 playwright.chromium을 webkit으로 바꾸는 미리 싣기
[ "${QA_BROWSER:-chromium}" = webkit ] && export NODE_OPTIONS="${NODE_OPTIONS:-} --require $QA/browser-pick.js" && echo "브라우저: webkit(Safari 엔진)"
# 시계 옮기기(결정 621): QA_AT=2026-12-31T23:50:00+09:00 → 시험을 그 시각에 시작한 것처럼(tools/qa/clock-at.js, 여러 시각은 clock-times.sh)
[ -n "${QA_AT:-}" ] && export NODE_OPTIONS="${NODE_OPTIONS:-} --require $QA/clock-at.js" && echo "시계: $QA_AT 부터"
mine(){ printf '%s\n' "$MINE" | grep -qx "$1"; }
done_(){ [ -n "${QA_DONE:-}" ] && echo "$1" >> "$QA_DONE"; true; }
W="$(mktemp -d)"; mkdir -p "$W/data" "$W/site" "$W/shots"; FAIL=0; T_ALL=$SECONDS
# 점검이 중간에 끊겨도(Ctrl+C · 시간 초과로 종료) 화면 시험 서버를 끈다 — 남은 서버가 8765 포트를 잡고 있으면 다음 점검이 그 서버의 화면 파일로 돈다
trap 'kill "$(cat "$W/srv.pid" 2>/dev/null)" 2>/dev/null' EXIT
trap 'exit 130' INT TERM HUP
say(){ printf '\n== %s\n' "$1"; }
# 시험 도구를 못 받으면 건너뛰지 않고 실패로 친다(결정 621 — 시험을 안 했는데 "결과: 통과"가 나오지 않게). 내려받기가 잠깐 끊기는 일이 있어 3번까지 다시 시도
npm_i(){ local i; for i in 1 2 3; do (cd "$W" && timeout 120 npm i "$@" --silent >/dev/null 2>&1) && return 0; [ $i -lt 3 ] && sleep $((i*5)); done; return 1; }
no_tool(){ echo "[FAIL] 시험 도구를 받지 못해 시험하지 못함: $1"; FAIL=1; }
[ -n "$SHARD" ] && echo "조각 $SHARD: 항목 $(printf '%s\n' "$MINE" | grep -c .)개 / 전체 $(printf '%s\n' "$ALL_ITEMS" | grep -c .)개"
[ -n "$PICK" ] && echo "고른 시험만: $PICK  (전체 점검이 아님 — 배포 판정은 GitHub run-all)"
if mine base; then
T_BASE=$SECONDS
say "1. 문법"
for f in "$ROOT"/js/*.js "$ROOT"/web/*.js; do node --check "$f" || { echo "문법 오류: $f"; FAIL=1; }; done
say "2. 동시 사용 시뮬레이션(34대, 하루)"
for sd in 7 21; do
  node "$ROOT/tools/sim/ops-day-sim.js" hybrid $sd smart urgent normal > "$W/sim-$sd.json" || FAIL=1
  python3 -c "import json,sys; d=json.load(open('$W/sim-$sd.json')); ok=d['lostUpdates']['count']==0 and d['errorCount']==0; print('시드 $sd: 기록 손실', d['lostUpdates']['count'], '· 엔진 오류', d['errorCount'], '·', '통과' if ok else '실패'); sys.exit(0 if ok else 1)" || FAIL=1
done
say "2-1. 한 카드 50명 동시(같은 객실·같은 업무, 2초 안)"
for sd in 7 21; do
  node "$ROOT/tools/sim/hotspot-sim.js" 50 2000 $sd > "$W/hot-$sd.json" || FAIL=1
  python3 -c "
import json,sys; c=json.load(open('$W/hot-$sd.json'))['cases']
pw=c['1 퇴실 완료 동시']['비번변경업무']; bad3=c['3 반대 동작 동시(입실 가능 vs 퇴실 취소)']['모순상태']; bad6=c['6 업무 상태 동시 변경(시설)']['이력과맞지않는변경']
conv=all(v.get('모든화면일치',True) for v in c.values())
ok=pw==1 and not bad3 and bad6==0 and conv
print('시드 $sd: 비번 변경 업무',pw,'· 모순 상태',bad3,'· 지난 화면 기준 상태 변경',bad6,'· 모든 화면 일치',conv,'·','통과' if ok else '실패'); sys.exit(0 if ok else 1)" || FAIL=1
done
say "3. 청소 기록 불러오기(서버 거르기·자동 전환)"
node "$QA/ww-test.js" "$ROOT" || FAIL=1
node "$QA/store-page-test.js" "$ROOT" || FAIL=1   # 2026-12-23 1,000줄 넘는 목록이 빠지거나 겹치지 않음
say "3-0a. 실시간 허브: 구독 준비 틈 · 서버 구독 오류 · 받기 중 알림 · 바뀐 줄만 받기(50명 점검 11-3)"
node "$QA/hub-rt-test.js" "$ROOT" || FAIL=1
node "$QA/rt-channel-test.js" "$ROOT" || FAIL=1   # 2026-12-24 채팅 · 공지 구독도 같은 방식
say "3-0b. 불출 동시 처리: [완료] ↔ [불가] 하나만(50명 점검 11-2 X3)"
node "$QA/desk-race-test.js" "$ROOT" || FAIL=1
node "$QA/avail-test.js" || FAIL=1   # 2026-12-27 「오늘 가능」 셈(결정 558)
node "$QA/tetris-test.js" || FAIL=1   # 2026-12-29 룸체인지 방 찾기 · 예약 테트리스 계산(595)
node "$QA/tetris-sweep.js" all 3 4 0 1 || FAIL=1   # 방 3 × 4밤의 모든 배치 × 정답지(많이 돌리는 법은 파일 머리말)
node "$QA/tetris-sweep.js" mix 10000 1 || FAIL=1
node "$QA/tetris-life.js" best 8 1 || FAIL=1   # 가장 나은 자리를 고르는지 정답지와 견줌
node "$QA/tetris-life.js" life 8 1 || FAIL=1   # 호텔을 날마다 굴림(하자 · 냄새 · 정비 전 · 새 예약 · 고치다 멈춤)
node "$QA/tetris-abuse.js" junk 20000 1 || FAIL=1   # 망가진 예약 자료(겹침 · 뒤집힌 날짜 · 빈값)를 넣어도 멈추지 않고 겹치는 방을 권하지 않는지
say "3-1. 저장 창구: 바꾼 칸만 저장한 뒤 화면 사본 유지(전수 검사 ERR-004)"
node "$QA/store-merge-test.js" "$ROOT" > "$W/store-merge.log" 2>&1 || FAIL=1
grep -E "FAIL|결과|Error" "$W/store-merge.log"
say "3-1b. 청소 단계 도장은 아직 없을 때만(동시 사용 H2 — 두 사람 [청소 완료] · 다시 보내기)"
node "$QA/svc-stage-test.js" "$ROOT" > "$W/svc-stage.log" 2>&1 || FAIL=1
grep -E "FAIL|결과|Error" "$W/svc-stage.log"
node "$QA/ready-rule-test.js" "$ROOT" || FAIL=1   # 613: 손님이 쓴 방은 퇴실 청소를 끝낸 기록이 있어야 입실 가능
node "$QA/req-done-test.js" "$ROOT" || FAIL=1   # 618: 재실 요청 · 청소 X를 저장해도 끝난 청소 기록이 남음(순서 10가지)
node "$QA/dlv-test.js" "$ROOT" || FAIL=1   # 622: [배달만 함]은 청소로 세지 않고 전체재실은 다음 날 다시 나온다
say "3-2. 저장 실패 안내: 한국어 문장 · 두 번 저장 막기(ERR-050)"
node "$QA/saveerr-test.js" "$ROOT" || FAIL=1
node "$QA/save-sure-test.js" "$ROOT" || FAIL=1   # 2026-12-30 결정 615 저장은 됐는데 답만 못 받은 때(두 번 저장 · 틀린 실패 글 0)
node "$QA/webpush-test.js" "$ROOT" || FAIL=1   # 2026-12-18 웹 푸시 암호화 · VAPID(0035, supabase/functions/_shared/webpush.js)
node "$QA/push-kind-test.js" "$ROOT" || FAIL=1   # 2026-12-24 DB가 보내는 알림 종류 · 칸을 push-send가 모두 받음(chat-deliveries 거절되던 것)
bash "$QA/apt-cache-test.sh" || FAIL=1   # 2026-12-24 GitHub 점검 webkit 작업의 우분투 패키지 캐시(깨진 파일 버리기 · 없을 때 새로 받기)
node "$QA/push-send-run-test.js" "$ROOT" || FAIL=1   # 2026-12-24 push-send 함수를 그대로 돌림(DB · 푸시 서버만 대역)
say "3-3a. 업무 채팅 AI 보조(chat-ai) 순수 부분: 지어낸 호수 · 품목 버림 · 프롬프트 경계(가짜 응답)"
node "$QA/chat-ai-test.js" "$ROOT" || FAIL=1
node "$QA/kakao-replay-test.js" "$ROOT" || FAIL=1   # 2026-12-19 단톡 재생(364) 파서 · 가림(가짜 글)
node "$QA/qty-big-test.js" "$ROOT" || FAIL=1   # 2026-12-22 큰 불출 수(결정 465) — 재고 합계 · 감사 로그
node "$QA/chat-rooms-same-test.js" "$ROOT" || FAIL=1   # 2026-12-23 채팅 호수 읽기 화면 = 서버(결정 466)
node "$QA/chat-sos-same-test.js" "$ROOT" || FAIL=1   # 2026-12-23 긴급 낱말 화면 = 서버 정답표(결정 485, DB 규칙 0103)
node "$QA/chat-answer-test.js" || FAIL=1   # 2026-12-23 채팅 해석 정답표 272문장(재검수 ① · Ops) — 규칙을 고칠 때 되돌아간 것 0
node "$QA/chat-reads-test.js" "$ROOT" || FAIL=1   # 2026-12-20 채팅 청소 상태 한 번 읽기(단톡 재생 F2)
node "$QA/chat-aimake-test.js" "$ROOT" || FAIL=1   # 2026-12-20 AI 결과 → 보낸 사람 화면이 기록 만들기(단톡 재생 F3)
say "3-3. 업무 검색 1차: 낱말 사전 · 찾기 계산(AI 없음)"
node "$QA/search-test.js" "$ROOT" > "$W/search-test.log" 2>&1 || FAIL=1
node "$QA/room-stay-test.js" || FAIL=1   # 2026-12-27 투숙 기간 기록 계산(web/room-stay.js)
node "$QA/insp-test.js" "$ROOT" > "$W/insp-test.log" 2>&1 || FAIL=1   # 2026-12-09 인스펙 계산(web/hk-insp.js — 가짜 항목)
grep -E "FAIL|결과|Error" "$W/search-test.log"
grep -E "FAIL|결과|Error" "$W/insp-test.log"
say "3-5. 정답을 손으로 적은 표 시험(대표 결정 621 = 가 — 일부러 틀리게 고친 코드를 기존 시험이 못 잡던 곳) · 찾았던 결함이 되돌아오지 않는지"
for f in "$QA"/tables/*.js; do   # 확인한 것이 0개여도 실패로 친다
  echo "   $(basename "$f" .js)"; O=$(node "$f" "$ROOT" 2>&1); RC=$?; printf '%s\n' "$O" | tail -30 | sed 's/^/     /'
  [ $RC -eq 0 ] && printf '%s\n' "$O" | grep -qE '^통과 [1-9]' || FAIL=1
done
node "$QA/clock-pin-test.js" || FAIL=1   # 화면 시험이 시계를 정해 두는지(621)
node "$QA/known/run.js" || FAIL=1   # 화면이 필요한 것은 5단계 ui-known
say "3-4. 외부 스크립트 무결성(SRI): jsDelivr(npm 원본) 주소 · 판 고정 · 해시 = npm 원본(보안 점검 C1)"
mkdir -p "$W/sri" && node "$QA/sri-test.js" "$ROOT" "$W/sri" > "$W/sri-test.log" 2>&1 || FAIL=1
grep -E "FAIL|ALL PASS" "$W/sri-test.log"
say "4. 청소표 담당 읽기"
if npm_i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz jszip@3.10.1; then (cd "$W" && cp "$QA/clean-sheet-parse-test.js" . && node clean-sheet-parse-test.js "$ROOT") || FAIL=1; say "4-00. 구글 청소표 연동(0041) 어댑터: 파일 올리기와 같은 결과 · 받지 않는 칸"; (cd "$W" && cp "$QA/gsheet-adapter-test.js" . && node gsheet-adapter-test.js "$ROOT") || FAIL=1; (cd "$W" && cp "$QA/gsheet-core-test.js" . && node gsheet-core-test.js "$ROOT") || FAIL=1; (cd "$W" && cp "$QA/gsheet-bundle-test.js" . && node gsheet-bundle-test.js "$ROOT") || FAIL=1; node "$QA/gsheet-push-test.js" "$ROOT" || FAIL=1; node "$QA/gsheet-make-test.js" "$ROOT" || FAIL=1; node "$QA/gsheet-contact-test.js" "$ROOT" | grep -E "FAIL|통과"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1; node "$QA/gsheet-ledger-test.js" "$ROOT" || FAIL=1; node "$QA/gsheet-budget-test.js" "$ROOT" | grep -E "FAIL|ALL PASS|가장 많은"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1; node "$QA/gsheet-push-year-test.js" "$ROOT" | grep -E "FAIL|해 넘김 시험"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1; node "$QA/sheet-move-test.js" "$ROOT" | grep -vE "^\[PASS\]"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1; node "$QA/sheet-pin-test.js" "$ROOT" | grep -vE "^\[PASS\]"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1; node "$QA/gsheet-invoice-test.js" "$ROOT" || FAIL=1; node "$QA/gsheet-yearroll-test.js" "$ROOT" | grep -E "FAIL|해 넘김 시험"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1; node "$QA/clean-make-test.js" "$ROOT" || FAIL=1; (cd "$W" && cp "$QA/clean-settle-test.js" . && node clean-settle-test.js "$ROOT" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ]) || FAIL=1; node "$QA/ct-make-test.js" "$ROOT" || FAIL=1; node "$ROOT/tools/deploy/gsheet-push-build.js" "$ROOT" --check || FAIL=1; (cd "$W" && cp "$QA/gsheet-resv-test.js" . && node gsheet-resv-test.js "$ROOT") || FAIL=1; (cd "$W" && node "$QA/resv-bundle-test.js" "$ROOT" "$W") || FAIL=1; say "4-0. 정산 계산(월 매출 · 나이트 오딧 가져오기)"; (cd "$W" && cp "$QA/settle-test.js" . && node settle-test.js "$ROOT" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; exit ${PIPESTATUS[0]}) || FAIL=1; say "4-01. 트립닷컴 파일 한 개에 체크인 여러 날 = OPS 월 정산 날짜별 대조(12/15 대표 지적)"; (cd "$W" && cp "$QA/settle-trip-days-test.js" . && node settle-trip-days-test.js "$ROOT" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; exit ${PIPESTATUS[0]}) || FAIL=1; else no_tool "xlsx · jszip(4단계 전부)"; fi
say "4-1. 당일 입실 판정(예약표 → 청소 목록)"
node "$QA/sameday-test.js" "$ROOT" || FAIL=1
say "4-2. 성함이 다른 연박 = 확인 필요(예약표 → 확정 → 다시 올리기)"
node "$QA/stayfix-test.js" "$ROOT" || FAIL=1
node "$QA/view-as-test.js" "$ROOT" || FAIL=1   # 2027-01-01 대표 지시 636 직원 화면 보기: 막는 요청 표 · 읽기 목록 = 서버 규칙
node "$QA/memo-words-test.js" "$ROOT" || FAIL=1; node "$QA/sheet-memo-test.js" "$ROOT" || FAIL=1   # 0118 청소표 메모 글 가림 · 길이 · 같은 줄(결정 596)
node "$QA/req-latest-test.js" "$ROOT" || FAIL=1   # 0060 재실 요청 시간 더 나중 쪽(결정 197)
say "4-3. WINGS 명단 ↔ OPS 전체 고객 목록 대조 계산(0050 · 대표 결정 138 = 가)"
XLSX_PATH="$W/node_modules/xlsx" node "$QA/settle-db-recon-test.js" "$ROOT" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1
say "4-4. 정산 연동(결정 270): 구글 안 경로(Settle.gs) = 파일 올리기(엔진 입력 8가지 · 같은 가짜 예약표)"
python3 "$QA/sales-fixture.py" "$W/stfx" >/dev/null 2>&1 || { echo "[FAIL] 가짜 예약표를 만들지 못함"; FAIL=1; }
echo "인보이스 메일 바로 보내기(625):"; node "$QA/invoice-mail-test.js" "$ROOT" || FAIL=1
echo "PAPA 시트 줄 해석(545):"; node "$QA/papa-core-test.js" || FAIL=1; node "$QA/gsheet-papa-test.js" "$ROOT" || FAIL=1
node "$QA/gsheet-settle-test.js" "$ROOT" "$W/node_modules/xlsx" "$W/stfx/예약표_시험.xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1
node "$QA/settle-tok-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "FAIL|통과"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1   # 결정 620: 가짜 예약번호 만들기가 끝나지 않던 것
say "4-5. 정산 연동(결정 270 · 272): 예약표 파일 대신 구글이 보낸 정산 줄로 일일 · 월 대조 = 파일 올리기(가짜 예약표 + 플랫폼 5종) · 묶음에 손님 값 없음 · 서버 검사"
python3 "$QA/settle-sync-fixture.py" "$W/ssfx" >/dev/null 2>&1 || { echo "[FAIL] 가짜 자료를 만들지 못함"; FAIL=1; }
node "$QA/settle-sync-test.js" "$ROOT" "$W/node_modules/xlsx" "$W/ssfx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1
# 결정 592 · 0114: 금액 먼저 · 메모는 대조할 때만 · 섞이지 않게
node "$QA/settle-parts-test.js" "$ROOT" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1
# 재검수 ③: 파일을 올리기 전 · 뒤 예약표 금액이 같은지, 빠진 예약 · 나뉜 차이가 풀이되는지(지어낸 값)
node "$QA/settle-same-sheet-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1
node "$QA/settle-infile-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1
node "$QA/settle-two-files-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1
node "$QA/settle-direct-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1
node "$QA/settle-sales-same-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1   # 보관함 월 매출 = 월 정산 = 시트 합계(2026-12-24)
node "$QA/settle-nov-files-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1   # 2026-12-24 실제 파일 모양(A1~A8)
node "$QA/settle-fee-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1   # 2026-12-25 실제 수수료 요율(결정 517)
node "$QA/settle-soft-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1   # 2026-12-25 돈이 다른 것(빨강) · 예약표 고칠 것(주황)
node "$QA/settle-wings-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1   # 2026-12-25 결정 516 · 519 윙스 한 줄 대조
node "$QA/name-near-test.js" "$ROOT" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1   # 2027-01-01 결정 632 청소표 담당 이름의 한 글자 다른 표기
node "$QA/settle-notes-test.js" "$ROOT" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1   # 2026-12-27 대표 지시 537 특이사항 앞머리(유형 · 플랫폼) · 상태 바꾸기
node "$QA/settle-edge-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1   # 2026-12-27 숙박이 예약표 자료 없는 달에 걸친 예약 = 대조 못 함
node "$QA/settle-linkpay-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1   # 2026-12-27 대표 답 544 링크페이 = 직접 확인
node "$QA/settle-month-cross-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1   # 2026-12-24 달을 넘기는 예약
node "$QA/settle-fix597-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1   # 2026-12-29 무작위 시험 597에서 찾은 놓침 두 가지
node "$QA/settle-fuzz-short.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|^   지어낸|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1   # 2026-12-29 대표 결정 601: 무작위 시험 짧은 판 — 새 문제가 나오면 실패
node "$QA/settle-verdict-test.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1
T_BASE=$((SECONDS-T_BASE))
fi
UI_MINE=$(printf '%s\n' "$MINE" | grep -x 'ui-.*')
if [ -n "$UI_MINE" ] || [ $SWEEP = 1 ]; then
say "5. 화면 시나리오"
if node -e "require('playwright')" 2>/dev/null; then
  if [ -f "$QA/data/stayIndex.json" ]; then cp "$QA/data/stayIndex.json" "$W/data/"; echo "실제 예약 패턴 사용"; else python3 "$QA/gen-stays.py" "$W/data/stayIndex.json"; fi
  python3 "$QA/seed.py" "$W" >/dev/null && python3 "$QA/seed.py" "$W" --left >/dev/null || no_tool "시험 자료(seed.py)"
  # 화면 시험 몇 개(엑셀 · zip 읽기: ui-settle-* · ui-stayfix · ui-tplzip 등)가 4단계에서 받은 xlsx · jszip을 쓴다.
  # 조각으로 돌아 4단계(base)가 이 조각에 없으면 여기서 같은 판을 받는다(전체로 돌 때는 이미 있어 건너뜀)
  [ -d "$W/node_modules/xlsx" ] && [ -d "$W/node_modules/jszip" ] || npm_i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz jszip@3.10.1 || no_tool "xlsx · jszip(엑셀을 읽는 화면 시험)"
  ln -s "$ROOT/js" "$W/site/js"; ln -s "$ROOT/web" "$W/site/web"; ln -s "$ROOT/na" "$W/site/na"; ln -s "$ROOT/settle" "$W/site/settle"   # 야간 검수(2026-12-06 OPS 안으로)
  python3 - "$ROOT/index.html" "$W/site/local.html" <<'PY'
import sys
src=open(sys.argv[1],encoding='utf-8').read(); i=src.index('<script>window.OPS_APP_SCRIPTS'); j=src.index('</body>')
files=["js/model.js","js/store.js","js/core.js","js/seocho-ct.js","js/office-crypto.js","js/rooms.js","js/layout.js","js/stays.js","js/i18n.js","js/desk.js","js/svc.js","js/dash.js","js/naudit.js","settle/bld.js","settle/sheet-mode.js","settle/notes.js","web/settle-notes.js","js/sales.js","web/roommix.js","web/plan-seocho.js","web/center-hero.js","web/room-plan.js","js/tpl.js","web/csv.js","web/csv-sets.js","web/hk-linen.js","web/room-stay.js","web/memo-words.js","web/sheet-memo.js","web/linen-ledger.js","web/laundry.js","web/stock.js","web/hk-insp.js","js/search.js","js/guest.js","web/parcel.js","web/minor.js","js/clean-make-core.js","web/ct-make.js","web/avail.js","web/photo-view.js","js/tetris.js","web/room-move.js","web/resv-book.js","web/easy.js","js/app.js","web/presence.js","web/icons.js"]
out=src[:i]+'<style>#gate{display:none!important}</style>\n'+"\n".join(f'<script src="{f}"></script>' for f in files)+"\n"+src[j:]
open(sys.argv[2],'w',encoding='utf-8').write(out.replace('<body class="gated">','<body>'))
PY
  # 서버 쓰기 규칙(0018·0020·0021 · 템플릿 예정 규칙)을 흉내 내는 검사기: 화면이 정상 동작 중 서버에서 거절될 저장을 하면 srv.log에 "__guard"가 남는다(아래에서 실패로 셈)
  cp "$QA/guard-shim.js" "$W/site/" && sed -i 's#<script src="js/store.js"></script>#<script src="js/store.js"></script><script src="guard-shim.js"></script>#' "$W/site/local.html"
  grep -q 'guard-shim.js' "$W/site/local.html" || { echo "검사기를 넣지 못함(local.html 구조 바뀜)"; FAIL=1; }
  mkdir -p "$W/na" && node "$QA/na-fixtures.js" "$W/na" >/dev/null   # 나이트 오딧 내보내기 시험 파일(가짜 자료)
  python3 "$QA/sales-fixture.py" "$W/sales" >/dev/null   # 월 매출 시험 예약표(가짜 자료, openpyxl)
  cp "$ROOT/index.html" "$W/site/gate.html"   # 로그인 첫 화면 시험용(ui-brand: Supabase 라이브러리·서버 응답은 시험 안에서 대신 준다)
  # 시험이 대신 주는 가짜 Supabase 라이브러리는 무결성 해시(SRI)와 맞지 않아 브라우저가 거절한다 → 시험 사본에서만 integrity를 뺀다
  # (해시가 맞는지는 3-4 sri-test가 npm 원본으로 따로 확인 — 실제 화면 index.html은 그대로)
  sed -i -E 's# integrity="sha384-[A-Za-z0-9+/=]+" crossorigin="anonymous"##g' "$W/site/gate.html"
  # 로그인 인트로(web/space-intro.js, 로그인 화면이 뜰 때마다 6초 — 결정 491)는 시험 사본에서 끈다(opsFrameUi:introOff, 화면에는 없는 값) — 새 창으로 여는 시험마다 6초를 기다리지 않게. 인트로 자체는 ui-space-intro가 ?intro=1로 본다
  python3 -c "import sys;p=sys.argv[1];s=open(p,encoding='utf-8').read();open(p,'w',encoding='utf-8').write(s.replace('<head>','<head><script>try{if(!/intro=1/.test(location.search))localStorage.setItem(\"opsFrameUi:introOff\",\"1\")}catch(e){}</script>',1))" "$W/site/gate.html"
  # 엑셀 도구(jsDelivr — 2026-12-18 보안 점검 C1 전에는 cdnjs)를 못 받는 환경(사내망·클라우드 작업 환경)이면 4단계에서 받은 같은 판(xlsx 0.18.5)을 미리 넣는다. 안내를 남긴다
  # (조각으로 돌면 4단계가 다른 조각에 있을 수 있어 xlsx도 여기서 받는다)
  if ! curl -s -o /dev/null -m 5 -I https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js 2>/dev/null && { [ -f "$W/node_modules/xlsx/dist/xlsx.full.min.js" ] || (cd "$W" && npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz --silent >/dev/null 2>&1); }; then
    (cd "$W" && npm i jszip@3.10.1 node-forge@1.4.0 --silent >/dev/null 2>&1)
    for f in node_modules/xlsx/dist/xlsx.full.min.js node_modules/jszip/dist/jszip.min.js node_modules/node-forge/dist/forge.min.js; do [ -f "$W/$f" ] && cp "$W/$f" "$W/site/"; done
    python3 - "$W/site/local.html" <<'PY2'
import sys,os
p=sys.argv[1]; d=os.path.dirname(p); s=open(p,encoding='utf-8').read()
pre="".join(f'<script src="{f}"></script>' for f in ["xlsx.full.min.js","jszip.min.js","forge.min.js"] if os.path.exists(os.path.join(d,f)))
open(p,'w',encoding='utf-8').write(s.replace('<script src="js/model.js"></script>',pre+'\n<script src="js/model.js"></script>',1))
PY2
    echo "알림: jsDelivr에 연결할 수 없어 엑셀 도구를 로컬 사본으로 넣고 시험함(같은 판)"
  fi
  # 글꼴(Google Fonts) 링크는 시험 페이지에서 항상 뺀다(2026-12-08, Ops 판단 "가") — 시험 도구만, 실제 화면(index.html)은 그대로.
  # 왜: ① 글꼴 서버가 응답 없이 막힌 환경에서는 페이지를 열 때마다 30초씩 멈춘다 ② 시작할 때는 연결되다가 도중에 끊기면
  #     "net::ERR_TUNNEL_CONNECTION_FAILED" 콘솔 오류가 나서 "화면 오류 없음" 검사가 화면과 상관없이 실패한다(12/8 ui-asgtool에서 실제로 있었음).
  # 한계: 치수 검사(글자 넘침 · 단추 크기 등)가 웹 글꼴이 아니라 기기 기본 글꼴 기준이 된다. 실제 글꼴로 보는 것은 시험용 주소 · 실기기 확인에서 한다.
  sed -i '/fonts\.googleapis\.com/d' "$W/site/local.html"
  echo "알림: 시험 페이지에서 글꼴 링크를 빼고 시험함(기기 기본 글꼴 기준 — 치수 검사의 한계)"
  # exec: 저장한 번호가 서버 자체여야 끝에 확실히 끈다(전에는 감싼 셸 번호라 서버가 남아, 다음 회차가 이전 화면 파일로 시험됐다)
  (cd "$W/site" && exec python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>"$W/srv.log") & echo $! > "$W/srv.pid"
  # 8765 포트에서 답하는 서버가 "이번 점검이 띄운 서버"인지 표식 파일로 확인한다. 다른 서버(끊긴 이전 점검이 남긴 것 · 손으로 띄운 시험 서버)가 포트를 잡고 있으면
  # 새 서버는 조용히 못 뜨고 시험이 남의 화면 파일로 돈다 → 첫 화면 시험(ui-brand · ui-signup · ui-ia · ui-auth-tab)만 엉뚱하게 실패하거나, 예전 파일로 통과해 버린다
  echo "$W" > "$W/site/__qa-run.txt"; SRV_OK=0
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    [ "$(python3 -c "import sys,urllib.request as u; print(u.build_opener(u.ProxyHandler({})).open('http://127.0.0.1:$PORT/__qa-run.txt',timeout=2).read().decode().strip())" 2>/dev/null)" = "$W" ] && { SRV_OK=1; break; }
    kill -0 "$(cat "$W/srv.pid")" 2>/dev/null || break; sleep 0.5
  done
  if [ $SRV_OK != 1 ]; then
    echo "실패: $PORT 포트에서 이번 점검의 시험 서버가 답하지 않음 — 화면 시험을 돌리지 않음"
    if grep -q "Address already in use" "$W/srv.log" 2>/dev/null; then
      echo "   원인: 다른 프로그램이 $PORT 포트를 이미 쓰고 있음(끊긴 이전 점검이 남긴 서버 · 손으로 띄운 시험 서버)"
      (ss -ltnp 2>/dev/null | grep ":$PORT " || pgrep -af "http.server $PORT" 2>/dev/null) | sed 's/^/     /'
      echo "   해결: 그 서버를 끈 뒤 다시 돌린다 →  pkill -f 'http.server $PORT'"
    else echo "   서버 기록:"; tail -3 "$W/srv.log" 2>/dev/null | sed 's/^/     /'; fi
    say "결과: 실패  (기록: $W)"; exit 1
  fi
  export QA_DIR="$QA"   # ui-known.js가 찾았던 결함 목록(tools/qa/known)을 여기서 읽음
  cp "$QA"/ui-*.js "$QA/v3-rules.js" "$W/"; mkdir -p "$W/scripts"; cp "$QA"/ui-*.js "$W/scripts/"
  # 포트를 바꿔 돌릴 때(QA_PORT)는 복사본의 시험 주소만 바꾼다(원본 시험 파일은 8765 그대로)
  [ "$PORT" != 8765 ] && sed -i "s#127\.0\.0\.1:8765#127.0.0.1:$PORT#g" "$W"/ui-*.js "$W"/scripts/ui-*.js
  echo "   시험 $(printf '%s\n' "$UI_TESTS" | grep -c .)개(tools/qa/ui-*.js 자동, 첫 줄 qa:skip 제외: $(cd "$QA" && for f in ui-*.js; do head -1 "$f" | grep -q 'qa:skip' && printf '%s ' "${f%.js}"; done))"
  [ "$MINE" != "$ALL_ITEMS" ] && echo "   이번에 도는 화면 시험: $(printf '%s\n' "$UI_MINE" | grep -c .)개"
  for t in $UI_TESTS; do
    mine "$t" || continue
    echo "-- $t"; T0=$SECONDS; S="$W" timeout 600 node "$W/$t.js" > "$W/$t.log" 2>&1; RC=$?; done_ "$t"
    printf '%s\t%s\n' "$t" $((SECONDS-T0)) >> "$W/times.tsv"; echo "   ($((SECONDS-T0))초)"
    # 시험 스크립트가 중간에 죽으면(예외·시간 초과) FAIL 줄이 없어도 실패로 친다
    [ $RC -ne 0 ] && { echo "   시험 중단(종료 코드 $RC):"; grep -E "Error|Timeout|at " "$W/$t.log" | head -3 | sed 's/^/     /'; FAIL=1; }
    grep -E "^\[(PASS|FAIL|ERROR|NOTE)\]" "$W/$t.log" | sed 's/ — .*//' | sort | uniq -c | sed 's/^/   /' | head -40
    BAD=$(grep -E "^\[(FAIL|ERROR)\]|^errors" "$W/$t.log" | head -5)
    [ -n "$BAD" ] && { echo "   예상 밖 실패:"; echo "$BAD" | sed 's/^/     /'; FAIL=1; }
    # 시험이 준비물이 없어 스스로 건너뛴 확인(621) = 전체 점검에서는 실패. 이름을 골라 돌릴 때는 알리기만(작업 환경은 외부 주소가 막힌 곳이 있음) · "화면이 느려"는 그 컴퓨터 속도 몫
    SKP=$([ "${QA_BROWSER:-chromium}" = chromium ] && grep -E "^(\[NOTE\].*)?건너뜀|^\[NOTE\].*건너뜀" "$W/$t.log" | grep -v "화면이 느려" | head -3); [ -n "$SKP" ] && { echo "   하지 못한 확인:"; echo "$SKP" | sed 's/^/     /'; [ -n "$PICK" ] || FAIL=1; }
  done
  if [ $SWEEP = 1 ]; then
    say "5-0. 전체 자동 점검(직급별 모든 버튼 누르기 — 판정이 아니라 표)"
    S="$W" QA_PORT=$PORT SWEEP_OUT="${SWEEP_OUT:-$QA/out}" timeout "${SWEEP_TIMEOUT:-3600}" node "$QA/sweep-buttons.js" 2>&1 | tee "$W/sweep.log" | grep -E "^\[SWEEP\]"
    SRC=${PIPESTATUS[0]}; [ "$SRC" != 0 ] && { echo "   점검 도구 종료 코드 $SRC"; [ "${SWEEP_STRICT:-0}" = 1 ] && FAIL=1; }
  fi
  export GATE_URL="http://127.0.0.1:$PORT/gate.html"
  if mine ui-auth-tab || mine ui-pledge; then
  if npm_i @supabase/supabase-js@2.45.4; then
    if mine ui-auth-tab; then
    echo "-- ui-auth-tab(로그인은 이 창에만)"; T0=$SECONDS
    timeout 300 node "$QA/ui-auth-tab.js" "$W/node_modules/@supabase/supabase-js/dist/umd/supabase.js" > "$W/ui-auth-tab.log" 2>&1 || { FAIL=1; grep -q "^\[FAIL\]" "$W/ui-auth-tab.log" || { echo "   시험 중단:"; grep -E "Error|Timeout|at " "$W/ui-auth-tab.log" | head -3 | sed 's/^/     /'; }; }
    grep -E "^\[(PASS|FAIL)\]" "$W/ui-auth-tab.log" | sed 's/ — .*//' | sed 's/^/   /'
    done_ ui-auth-tab; printf '%s\t%s\n' ui-auth-tab $((SECONDS-T0)) >> "$W/times.tsv"; echo "   ($((SECONDS-T0))초)"
    fi
    if mine ui-pledge; then
    echo "-- ui-pledge(직원 보호 서약: 로그인 직후 동의)"; T0=$SECONDS
    timeout 300 node "$QA/ui-pledge.js" "$W/node_modules/@supabase/supabase-js/dist/umd/supabase.js" > "$W/ui-pledge.log" 2>&1 || { FAIL=1; grep -q "^\[FAIL\]" "$W/ui-pledge.log" || { echo "   시험 중단:"; grep -E "Error|Timeout|at " "$W/ui-pledge.log" | head -3 | sed 's/^/     /'; }; }
    grep -E "^\[(PASS|FAIL)\]" "$W/ui-pledge.log" | sed 's/ — .*//' | sort | uniq -c | sed 's/^/   /'
    grep -E "^\[FAIL\]" "$W/ui-pledge.log" | head -5 | sed 's/^/     /'
    done_ ui-pledge; printf '%s\t%s\n' ui-pledge $((SECONDS-T0)) >> "$W/times.tsv"; echo "   ($((SECONDS-T0))초)"
    fi
  else no_tool "supabase-js(ui-auth-tab · ui-pledge)"; fi
  fi
  kill "$(cat "$W/srv.pid")" 2>/dev/null
  say "5-1. 서버 쓰기 규칙(0018·0020·0021)에 걸린 화면 저장"
  GV=$(grep -c "__guard" "$W/srv.log" 2>/dev/null); GV=${GV:-0}
  if [ "$GV" -gt 0 ]; then echo "   $GV 건 — 화면 동작이 서버에서 거절됨:"; grep -o "__guard?[^ ]*" "$W/srv.log" | python3 -c "import sys,urllib.parse; [print('     '+urllib.parse.unquote(l.strip()[8:])) for l in sys.stdin]" | sort | uniq -c | head -20
    # 전체 자동 점검만 돌린 때는 표에 남기고 실패로 세지 않는다(모든 버튼을 누르므로 권한 밖 저장 시도도 찾은 것으로 본다)
    if [ $SWEEP = 1 ] && [ -z "$UI_MINE" ]; then grep -o "__guard?[^ ]*" "$W/srv.log" | python3 -c "import sys,urllib.parse; [print(urllib.parse.unquote(l.strip()[8:])) for l in sys.stdin]" | sort | uniq -c > "${SWEEP_OUT:-$QA/out}/sweep-guard${QA_BROWSER:+-$QA_BROWSER}.txt"; else FAIL=1; fi
  else echo "   0건"; fi
else no_tool "playwright(화면 시험 전부)"; fi
fi
if mine base; then
T_B2=$SECONDS
say "6. 배포 버전(휴대폰 캐시)"
bash "$QA/ops-v-check.sh" || FAIL=1
say "6-1. 배포 안전장치(결정 422 — 운영 판 꼬리표 · 정기 · 긴급 · 되돌리기 · /next/ 미리 보기, 가짜 git 저장소)"
bash "$QA/deploy-release-test.sh" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1
say "7. 야간 검수 저장 연결(나이트 오딧 2차, DB 규칙 0030 — 서버 모음 · 판 확인 · 로그인 없음 막기)"
node "$QA/na-store-test.js" "$ROOT" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1
say "8. 정산 엔진 분리(청소 · DB 변환 · 예약표·플랫폼·월 매출 — na/ 원본과 글자 · 결과가 같은지. 월 매출 실제 대조는 화면 시험 ui-settle-month)"
npm_i acorn@8.12.1 acorn-walk@8.3.4 || no_tool "acorn(예약표 · 플랫폼 글자 대조)"
ACORN_DIR="$W/node_modules" node "$QA/settle-parity.js" "$ROOT" "$W/node_modules/xlsx" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; [ ${PIPESTATUS[0]} -eq 0 ] || FAIL=1
say "9. 감사 기록 빠뜨림 막기(DB 규칙 0039 — 화면이 저장하는 모음이 모두 감사 등록에 있는지)"
python3 "$QA/audit-col-check.py" || FAIL=1
T_BASE=$((T_BASE+SECONDS-T_B2)); done_ base; printf 'base\t%s\n' $T_BASE >> "$W/times.tsv"; echo "   (화면 시험 밖 단계 합계 ${T_BASE}초)"
fi
if mine sql; then
T0=$SECONDS
say "10. 서버 규칙(SQL) 시험 — 이 컴퓨터 안의 PostgreSQL에 규칙을 모두 올리고 직급별 허용 · 거절 · 자동 삭제(시험 · 운영 DB에 접속하지 않음)"
bash "$QA/sql/sql-run.sh" || FAIL=1
done_ sql; printf 'sql\t%s\n' $((SECONDS-T0)) >> "$W/times.tsv"; echo "   ($((SECONDS-T0))초)"
fi
if mine clock; then
T0=$SECONDS
say "11. 시각에 기대는 시험 막기(621) — 계산 시험 전부를 하루 다섯 시각 + 새해 첫날에 시작한 것처럼(12/30 오후 3시 뒤에만 실패하는 시험이 배포를 막은 뒤)"
JOBS=4 bash "$QA/clock-times.sh" base || FAIL=1
done_ clock; printf 'clock\t%s\n' $((SECONDS-T0)) >> "$W/times.tsv"; echo "   ($((SECONDS-T0))초)"
fi
[ -n "${QA_TIMES:-}" ] && cp "$W/times.tsv" "$QA_TIMES" 2>/dev/null
echo "걸린 시간: $((SECONDS-T_ALL))초"
[ $SWEEP = 1 ] && [ -z "$PICK" ] && [ -z "$SHARD" ] && { say "전체 자동 점검 끝 — 판정이 아니라 표: ${SWEEP_OUT:-$QA/out}/sweep-summary*.md  (기록: $W)"; exit $FAIL; }
[ -n "$PICK" ] && { say "고른 시험 결과: $([ $FAIL = 0 ] && echo 통과 || echo 실패) — 전체 점검이 아님(배포 판정은 GitHub run-all)  (기록: $W)"; exit $FAIL; }
say "결과: $([ $FAIL = 0 ] && echo 통과 || echo 실패)  (기록: $W)"
exit $FAIL
