#!/usr/bin/env bash
# 운영 판 꼬리표 만들고 올리기(결정 422). 쓰는 법: bash tools/deploy/tag-push.sh <plan.json> <흐름 시험 결과 글>
#   꼬리표 설명 = release.py finalize가 만든 JSON(= 운영 release.json). 꼬리표는 추가만(이미 있으면 실패 — 덮어쓰지 않음).
#   GitHub Actions 출력: tagged=1
set -eu
P="${1:?plan.json}"; FLOW="${2:?흐름 시험 결과}"
D="$(cd "$(dirname "$0")" && pwd)"
M="$(mktemp)"; python3 "$D/release.py" finalize --plan "$P" --flow "$FLOW" --out-msg "$M"
NEW="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["tag"])' "$M")"
SHA="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["sha"])' "$M")"
git config user.name >/dev/null || git config user.name "github-actions[bot]"
git config user.email >/dev/null || git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git tag -a "$NEW" "$SHA" -F "$M"
ok=0; for i in 1 2 3; do if git push -q origin "refs/tags/$NEW"; then ok=1; break; fi; echo "꼬리표 올리기 실패($i/3)"; sleep $((i*10)); done
[ $ok = 1 ] || { echo "::error title=꼬리표::$NEW 올리기 실패 — 운영 판이 바뀌지 않음. 이 실행을 다시 돌려 주세요"; exit 1; }
echo "::notice title=운영 판::$NEW · ${SHA::7} · $(python3 -c 'import json,sys;j=json.load(open(sys.argv[1]));print(j["kindKo"]+" · 흐름 시험 "+j["flow"])' "$M")"
[ -n "${GITHUB_OUTPUT:-}" ] && echo "tagged=1" >> "$GITHUB_OUTPUT"
true
