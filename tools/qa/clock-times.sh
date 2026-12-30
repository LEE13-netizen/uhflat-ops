#!/usr/bin/env bash
# 같은 시험을 하루 여러 시각에 시작한 것처럼 돌려 본다(대표 결정 621 = 가). 새 시험을 넣기 전에 한 번:
#   bash tools/qa/clock-times.sh base            (화면 시험 밖 전부)      bash tools/qa/clock-times.sh ui-sos ui-push
#   TIMES="2027-01-31T23:50 2027-02-01T00:10" bash tools/qa/clock-times.sh ui-settle-bld      JOBS=2 (한 번에 도는 수, 기본 3)
# 기본 시각 = 하루 다섯 시각 + 해가 바뀐 직후(한국 시각). 하나라도 실패하면 1로 끝난다. 기록 = 끝에 적힌 폴더.
set -u
Q="$(cd "$(dirname "$0")" && pwd)"; [ $# -gt 0 ] || { sed -n '2,5p' "$0"; exit 2; }
TIMES="${TIMES:-2026-12-31T00:10 2026-12-31T09:00 2026-12-31T15:30 2026-12-31T21:00 2026-12-31T23:50 2027-01-01T00:10}"
O="$(mktemp -d)"; i=0; BAD=0
for t in $TIMES; do
  while [ "$(jobs -rp | wc -l)" -ge "${JOBS:-3}" ]; do wait -n; done
  i=$((i+1)); (env -u QA_AT_OFF -u QA_TIMES -u QA_DONE QA_AT="$t:00+09:00" QA_PORT=$((8800+i)) bash "$Q/run-all.sh" "$@" > "$O/$t.log" 2>&1; echo $? > "$O/$t.rc") &
done; wait
for t in $TIMES; do rc=$(cat "$O/$t.rc" 2>/dev/null || echo "?"); echo "$t 한국 시각: $([ "$rc" = 0 ] && echo 통과 || echo "실패($rc)")"; [ "$rc" = 0 ] || { BAD=1; awk '/^-- /{t=$2} /예상 밖 실패|시험 중단/{print "   "t; n=4} n-->0{print "     "$0} /^ *\[FAIL\]|SOME FAIL|^실패/{print "     "$0}' "$O/$t.log" | awk '!s[$0]++' | cut -c1-260 | head -40; }; done
echo "기록: $O"; exit $BAD
