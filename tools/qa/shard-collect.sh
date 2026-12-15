#!/usr/bin/env bash
# run-all 조각 모으기(2026-12-12, Ops 질문 213 방안 2) — GitHub의 마지막 점검 "run-all"이 부른다.
#   통과 조건: ① 조각 작업 결과가 모두 성공 ② 조각들이 돈 항목(done-*.list)을 합친 것이 run-all.sh --list와 같음(빠진 것 0 · 두 번 돈 것 0 · 목록 밖 0)
#             ③ 조각 기록(run-all-K.log)마다 "== 결과: 통과"
# 사용: bash tools/qa/shard-collect.sh <조각 기록 폴더> <조각 수 N> <조각 작업 결과(success 등)>
set -u
D="${1:?조각 기록 폴더}"; N="${2:?조각 수}"; R="${3:-success}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; BAD=0
err(){ echo "::error title=run-all::$1"; echo "   실패: $1" >&2; BAD=1; }
echo "조각 작업 결과: $R"
[ "$R" = success ] || err "조각 중 실패 · 취소된 것이 있음($R) — 'run-all 조각 n/$N' 결과를 보세요"
WANT=$(bash "$ROOT/tools/qa/run-all.sh" --list)
GOT=$(cat "$D"/done-*.list 2>/dev/null | grep . | LC_ALL=C sort)
echo "전체 항목 $(printf '%s\n' "$WANT" | grep -c .)개 · 조각들이 돈 항목 $(printf '%s\n' "$GOT" | grep -c .)개"
MISS=$(LC_ALL=C comm -23 <(printf '%s\n' "$WANT") <(printf '%s\n' "$GOT" | LC_ALL=C sort -u) | grep .)
DUP=$(printf '%s\n' "$GOT" | uniq -d | grep .)
EXTRA=$(LC_ALL=C comm -13 <(printf '%s\n' "$WANT") <(printf '%s\n' "$GOT" | LC_ALL=C sort -u) | grep .)
[ -z "$MISS" ] || err "돌지 않은 항목: $(echo $MISS)"
[ -z "$DUP" ] || err "두 번 돈 항목: $(echo $DUP)"
[ -z "$EXTRA" ] || err "목록에 없는 항목: $(echo $EXTRA)"
for k in $(seq 1 "$N"); do
  f="$D/run-all-$k.log"
  if [ ! -f "$f" ]; then err "조각 $k 기록 없음"; continue; fi
  res=$(grep -E '^== 결과:' "$f" | tail -1); tm=$(grep -E '^걸린 시간:' "$f" | tail -1)
  echo "조각 $k/$N: ${res:-결과 줄 없음} · ${tm:-시간 없음}"
  case "$res" in "== 결과: 통과"*) ;; *) err "조각 $k 결과가 통과가 아님";; esac
done
echo; echo "== 결과: $([ $BAD = 0 ] && echo 통과 || echo 실패)"
exit $BAD
