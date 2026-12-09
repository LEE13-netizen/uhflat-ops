#!/usr/bin/env bash
# 화면 위쪽 버전 번호(2026-12-09 대표 지시 "업데이트 메인에 반영된 기준으로 … 열번이면 0.10 백번이면 1.00")
#   버전 = main에 합친 횟수 ÷ 100, 소수 둘째 자리.  1번 → 0.01 · 10번 → 0.10 · 100번 → 1.00 · 207번 → 2.07 · 1000번 → 10.00
#   합친 횟수 = git rev-list --count --merges --first-parent HEAD (main 줄기에 합친 커밋 수. 전체 이력이 있어야 한다 — deploy.yml의 fetch-depth: 0)
# 쓰는 법: bash tools/deploy/rel.sh <합친 횟수>      → 버전 글자(예: 2.07)를 한 줄로 내놓는다
#          bash tools/deploy/rel.sh --count <저장소>  → 그 저장소 HEAD의 합친 횟수를 세어 버전 글자를 내놓는다(얕은 복제면 실패)
# 시작 번호(한 곳): BASE = 빼는 수. 0 = 처음부터 센다. "어느 날부터 0.01로 다시"로 정해지면 그날 직전의 합친 횟수를 여기에 적는다.
set -u
BASE=0
if [ "${1:-}" = "--count" ]; then
  R="${2:?저장소 폴더}"
  [ "$(git -C "$R" rev-parse --is-shallow-repository 2>/dev/null)" = "false" ] || { echo "rel.sh: 전체 이력이 없어 합친 횟수를 셀 수 없음(얕은 복제 — checkout fetch-depth: 0 필요)" >&2; exit 1; }
  N="$(git -C "$R" rev-list --count --merges --first-parent HEAD 2>/dev/null)" || { echo "rel.sh: 합친 횟수를 세지 못함" >&2; exit 1; }
else
  N="${1:?합친 횟수}"
fi
[[ "$N" =~ ^[0-9]+$ ]] || { echo "rel.sh: 합친 횟수가 숫자가 아님: $N" >&2; exit 1; }
N=$((10#$N - BASE))
[ "$N" -ge 1 ] || { echo "rel.sh: 합친 횟수 - 시작 번호가 1보다 작음($N)" >&2; exit 1; }
printf '%d.%02d\n' $((N / 100)) $((N % 100))
