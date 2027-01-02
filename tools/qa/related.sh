#!/usr/bin/env bash
# 바꾼 파일로 "관련 화면 시험"만 고른다(2026-12-12 대표 지시 "빠른 반영 괜찮은건 진행", Ops 질문 213 방안 1)
#   작업 세션은 자기 컴퓨터에서 이것만 돌리고 PR을 올린다. 전체 run-all(배포 판정 "결과: 통과")은 GitHub이 PR마다 돌린다.
#   이 목록은 "빨리 걸러 보기"용이다. 빠진 시험이 있어도 GitHub 전체 점검이 잡는다 — 이것으로 통과를 보고하지 않는다.
# 사용: bash tools/qa/related.sh              → 최신 origin/main과 비교해 바뀐 파일(커밋 + 아직 커밋 안 한 것)
#       bash tools/qa/related.sh 파일 ...     → 준 파일로
#       bash tools/qa/related.sh --run       → 고른 시험을 바로 돌림(bash tools/qa/run-all.sh <시험들>)
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; QA="$ROOT/tools/qa"; cd "$ROOT"
RUN=0; FILES=""
for a in "$@"; do case "$a" in --run) RUN=1;; *) FILES="$FILES $a";; esac; done
if [ -z "$FILES" ]; then
  BASE=$(git merge-base origin/main HEAD 2>/dev/null) || { echo "origin/main을 찾지 못함 — git fetch origin main 뒤 다시"; exit 2; }
  FILES=$( { git diff --name-only "$BASE"; git ls-files --others --exclude-standard; } | sort -u)
fi
ALL=$(bash "$QA/run-all.sh" --list)
has(){ printf '%s\n' "$ALL" | grep -qx "$1"; }
PICK=""; NOTE=""
add(){ for t in "$@"; do has "$t" && PICK="$PICK $t"; done; true; }
addglob(){ for g in "$@"; do add $(printf '%s\n' "$ALL" | grep -E "^${g}\$"); done; }
# 바꾼 곳 → 시험(이름 앞부분). 새 화면 파일을 붙이면 여기에 한 줄 더한다(빠뜨려도 GitHub 전체 점검이 잡음)
for f in $FILES; do
  b=$(basename "$f")
  case "$f" in
    tools/qa/ui-common.js|tools/qa/guard-shim.js|tools/qa/seed.py|tools/qa/gen-stays.py|tools/qa/run-all.sh|tools/qa/shard.py)
      NOTE="$NOTE\n  · $f = 모든 화면 시험이 쓰는 도구 → 관련 시험을 고를 수 없음. 맛보기 시험만 돌고, 판정은 GitHub 전체 점검";;
    tools/qa/ui-*.js) add "${b%.js}";;
    tools/qa/*|tools/sim/*|tools/deploy/*|supabase/*|.github/*) add base;;
    js/settle/*|settle/*) addglob 'ui-settle-.*'; add base;;
    na/*|js/naudit.js) addglob 'ui-na.*' ui-night ui-nlog; add base;;
    web/view-as.js) add ui-viewas ui-ia base;;
    web/easy.js|web/easy.css) add ui-easy ui-fsundo ui-fieldsimple ui-chatparse base;;
    web/hk-linen.js|web/linen-ledger.js|web/laundry.js) addglob 'ui-linen.*' ui-laundry ui-settle-hk ui-hk-stock-width;;
    web/hk-insp.js) addglob 'ui-insp.*' ui-vip; add base;;
    web/chat-en.js) add ui-en-chat ui-chat ui-center;;
    web/resv-book.js) add ui-resvbook ui-resvsync ui-resvchip base;;
    web/avail.js|web/avail.css) add ui-avail ui-center ui-chat ui-work base;;
    js/tetris.js|web/room-move.js|web/room-move.css) add ui-roommove ui-roomcard base;;
    web/invoice.js|web/ui-invoice.css|tools/invoice-mail/*) add ui-invoice ui-guest-past ui-guest-side base;;
    web/csv.js|web/csv-sets.js) add ui-csv-sets ui-linen-csv;;
    js/guest.js) addglob 'ui-guest.*' 'ui-stay.*' ui-resvsync ui-board-ci ui-msgid;;
    js/tpl.js) addglob 'ui-tpl.*';;
    js/search.js) addglob 'ui-search.*'; add base;;
    js/sales.js) add ui-sales ui-sales-sync ui-settle-month ui-settle-monthly; add base;;
    js/rooms.js|js/seocho-ct.js|js/stays.js) addglob 'ui-ct.*' 'ui-stay.*' ui-msgid ui-sheetdiff ui-dropstay ui-hidrow ui-cleantype ui-resvsync; add base;;
    web/auth.js|web/space-intro.js|web/pledge.js|web/config.js|index.html) add ui-space-intro ui-login-v3 ui-login-con ui-gate-back ui-boot-cover ui-brand ui-signup ui-auth-tab ui-pledge ui-loginen ui-ver;;
    web/audit.js|web/auditlog.js) addglob 'ui-audit.*';;
    web/mine.js) add ui-mine ui-hvmine;;
    web/staff.js) add ui-grade ui-mgr ui-auditlog ui-signup-sheetname ui-clean-name ui-altname;;
    web/icons.js|web/web.css|web/tokens.css|web/ui-v2.css|web/ui-a.css|web/ui-b.css|web/ui-c.css|web/header.js) add ui-color ui-d-contrast ui-floorplan ui-roomdlg-v3 ui-title ui-ver ui-board-fit ui-brand;;
    web/center-v8.css) add ui-centerfind ui-map-color ui-center-one ui-center ui-board-align ui-hero-all;;
    web/center-hero.js|web/center-hero.css) add ui-map-color ui-hero ui-hero-all ui-center ui-center-one ui-board-align ui-slim;;
    web/photo-view.js|web/photo-view.css) add ui-photozoom ui-chat ui-workphoto ui-faultphoto ui-photoarch ui-parcel ui-linen-disc;;
    web/papa.js|web/papa.css) add ui-papa;;
    web/minor.js|web/minor.css) add ui-minor ui-guest-side ui-guest-tag base;;
    web/room-plan.js|web/plan-real.js|web/room-plan.css) add ui-room-plan ui-homecc ui-ia; add base;;
    web/roommix.js|web/plan-seocho.js) addglob 'ui-board.*' ui-floorplan;;
    js/app.js|js/core.js|js/svc.js|js/desk.js|js/store.js|js/model.js|js/dash.js|js/layout.js|js/i18n.js|web/store-supabase.js|web/presence.js)
      NOTE="$NOTE\n  · $f = 여러 화면이 함께 쓰는 파일 → 고친 화면의 시험 이름을 직접 더한다(예: bash tools/qa/run-all.sh ui-asg ui-dirty). 고르기 어려우면 맛보기만 돌리고 GitHub 전체 점검에 맡김";;
    docs/*|*.md) ;;   # 문서만: 화면 시험 없음
    *) NOTE="$NOTE\n  · $f = 표에 없는 파일 → 맛보기만(필요하면 시험 이름을 직접 더함)";;
  esac
done
# 이름이 같은 화면 시험(예: web/laundry.js → ui-laundry)
for f in $FILES; do case "$f" in js/*|web/*) b=$(basename "$f"); add "ui-${b%.*}";; esac; done
# 화면 시험이 파일 이름을 직접 적어 둔 경우(예: 'web/mine.js')
for f in $FILES; do case "$f" in js/*|web/*|settle/*|na/*) b=$(basename "$f"); for t in $(cd "$QA" && grep -l -F -- "$b" ui-*.js 2>/dev/null); do add "${t%.js}"; done;; esac; done
# 맛보기(화면을 바꿨으면 늘 같이): 메뉴 · 첫 화면 · 사용자 통합 시나리오
if printf '%s\n' $FILES | grep -qE '^(js|web|settle|na)/|^index\.html$|^tools/qa/'; then add ui-ia ui-home ui-scen; fi
PICK=$(printf '%s\n' $PICK | grep . | LC_ALL=C sort -u | tr '\n' ' ')
echo "바꾼 파일: $(printf '%s\n' $FILES | grep -c .)개"
[ -n "$NOTE" ] && printf "알림:$NOTE\n"
if [ -z "$PICK" ]; then echo "관련 시험: 없음(문서만 바꿈 등) — GitHub run-all이 전체를 본다"; exit 0; fi
echo "관련 시험($(printf '%s\n' $PICK | grep -c .)개): $PICK"
echo "돌리기: bash tools/qa/run-all.sh $PICK"
[ $RUN = 1 ] && exec bash "$QA/run-all.sh" $PICK
exit 0
