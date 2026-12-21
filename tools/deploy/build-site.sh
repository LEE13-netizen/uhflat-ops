#!/usr/bin/env bash
# 사이트 한 묶음 만들기(2026-12-21 대표 결정 422 = 가, 설계 docs/배포-안전장치-422.md 2장)
#   /       = 운영 판(꼬리표 커밋) — 꼬리표 설명의 v · rel로 찍는다 → 같은 꼬리표면 몇 번을 다시 만들어도 파일이 같다(휴대폰 캐시 그대로)
#   /next/  = 미리 보기(main 최신) — 시험 DB 고정(web/config.js) · 「미리 보기 · 시험 DB」 띠(web/auth.js) · 검색 수집 막기 · 설치 이름 "미리 보기"
#             tools/ · docs/ 는 넣지 않는다(크기)
# 쓰는 법: bash tools/deploy/build-site.sh <저장소> <운영 커밋> <운영 release.json> <미리 보기 커밋> <미리 보기 release.json> <만들 폴더>
#   두 release.json은 tools/deploy/release.py가 만든다(v · rel 키 필수).
# 찍기 자체(OPS_V · ?v= · OPS_REL)와 그 검사는 지금 판 tools/deploy/stamp.sh가 그대로 한다(옛 커밋을 찍을 때도 지금 판 stamp.sh).
set -eu
REPO="$(cd "${1:?저장소}" && pwd)"; LIVE="${2:?운영 커밋}"; LIVE_J="${3:?운영 release.json}"; NEXT="${4:?미리 보기 커밋}"; NEXT_J="${5:?미리 보기 release.json}"; OUT="${6:?만들 폴더}"
HERE="$(cd "$(dirname "$0")" && pwd)"
T="$(mktemp -d)"; trap 'git -C "$REPO" worktree remove --force "$T/live" >/dev/null 2>&1 || true; git -C "$REPO" worktree remove --force "$T/next" >/dev/null 2>&1 || true; rm -rf "$T"' EXIT
jget(){ python3 -c 'import json,sys; v=json.load(open(sys.argv[1],encoding="utf-8")).get(sys.argv[2]); print(v if v is not None else "")' "$1" "$2"; }
LV="$(jget "$LIVE_J" v)"; LR="$(jget "$LIVE_J" rel)"; NV="$(jget "$NEXT_J" v)"; NR="$(jget "$NEXT_J" rel)"
[ -n "$LV" ] && [ -n "$LR" ] && [ -n "$NV" ] && [ -n "$NR" ] || { echo "::error title=사이트 묶기::release.json에 v · rel이 없음"; exit 1; }
git -C "$REPO" worktree add -q --detach "$T/live" "$LIVE"
git -C "$REPO" worktree add -q --detach "$T/next" "$NEXT"
echo "운영 판(/): ${LIVE:0:7} · v$LR · $LV"
bash "$HERE/stamp.sh" "$T/live" "$OUT" "$LV" "$LR"
rm -f "$OUT/.git"                                  # worktree 표식 파일(사이트에 넣지 않음)
cp "$LIVE_J" "$OUT/release.json"
echo "미리 보기(/next/): ${NEXT:0:7} · v$NR · $NV"
bash "$HERE/stamp.sh" "$T/next" "$T/nsite" "$NV" "$NR"
rm -rf "$T/nsite/.git" "$T/nsite/tools" "$T/nsite/docs"
cp "$NEXT_J" "$T/nsite/release.json"
# 검색 수집 막기 + 설치 이름(홈 화면에 운영 앱과 헷갈리지 않게)
python3 - "$T/nsite" <<'PY'
import json, re, sys, os
d = sys.argv[1]
p = os.path.join(d, "index.html"); s = open(p, encoding="utf-8").read()
s2, n = re.subn(r"<head>", '<head><meta name="robots" content="noindex,nofollow">', s, count=1)
if n != 1: raise SystemExit("next/index.html에 <head>가 없음")
open(p, "w", encoding="utf-8").write(s2)
m = os.path.join(d, "manifest.webmanifest")
if os.path.exists(m):
    j = json.load(open(m, encoding="utf-8")); j["name"] = "UHC OPS 미리 보기"; j["short_name"] = "OPS 미리 보기"
    json.dump(j, open(m, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
PY
[ ! -e "$OUT/next" ] || { echo "::error title=사이트 묶기::운영 판에 next/ 폴더가 이미 있음"; exit 1; }
mv "$T/nsite" "$OUT/next"
grep -q 'name="robots" content="noindex' "$OUT/next/index.html" || { echo "::error title=사이트 묶기::next/ noindex 없음"; exit 1; }
grep -q '"preview": true' "$OUT/next/release.json" || { echo "::error title=사이트 묶기::next/release.json preview 표시 없음"; exit 1; }
echo "묶음: $(du -sh "$OUT" | cut -f1) (/next/ $(du -sh "$OUT/next" | cut -f1))"
