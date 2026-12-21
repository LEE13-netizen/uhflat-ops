#!/usr/bin/env bash
# 결정 422 ② 흐름 시험 한 번 돌리기(Actions 안에서만): 후보 커밋 화면을 127.0.0.1:8765에 띄우고 tools/qa/flow-staging/flow.js
#   쓰는 법: bash tools/deploy/flow-run.sh <후보 커밋> <결과 요약 파일>
#   끝 코드 = flow.js 그대로(0 통과 · 1 실패 · 2 준비 안 됨). 실패하면 1번 더 돌린다(같은 후보) — 두 번째 통과면 "1번 실패 뒤 통과"
#   시험 코드(flow.js)는 지금 main 판, 화면은 후보 커밋 판.
set -u
SHA="${1:?후보 커밋}"; SUM="${2:?요약 파일}"
D="$(mktemp -d)"; git worktree add -q --detach "$D/site" "$SHA" || exit 1
( cd "$D/site" && python3 -m http.server 8765 --bind 127.0.0.1 >/dev/null 2>&1 ) & SRV=$!
trap 'kill $SRV 2>/dev/null; git worktree remove --force "$D/site" >/dev/null 2>&1; rm -rf "$D"' EXIT
sleep 2
one(){ BASE=http://127.0.0.1:8765/ node tools/qa/flow-staging/flow.js > "$D/out.txt" 2>&1; local rc=$?; cat "$D/out.txt"; return $rc; }
one; RC=$?
if [ $RC = 1 ]; then echo "1번 실패 — 같은 후보로 1번 더"; one; RC=$?; [ $RC = 0 ] && echo "NOTE=1번 실패 뒤 통과" >> "$SUM"; fi
grep -E "^(단계|결과|흐름 시험 없음|준비 안 됨|화면 오류)" "$D/out.txt" | head -30 >> "$SUM"
exit $RC
