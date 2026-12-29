#!/usr/bin/env bash
# 화면 시험판을 사본마다 하나씩 띄움(run-all.sh 5단계의 준비 부분을 그대로 뽑아 씀 — 같은 화면 · 같은 검사기). 사용: bash site.sh <사본> <작업폴더> <포트> <node_modules>
set -u
ROOT="$(cd "$1" && pwd)"; QA="$ROOT/tools/qa"; W="$2"; PORT="$3"; NM="$4"; FAIL=0; UI_TESTS=""; MINE=""; ALL_ITEMS=""; UI_MINE=""; say(){ :; }
[ -e "$W" ] && { [ -f "$W/srv.pid" ] && kill "$(cat "$W/srv.pid")" 2>/dev/null; rm -rf "$W"; }
mkdir -p "$W/data" "$W/site" "$W/shots"; W="$(cd "$W" && pwd)"; ln -s "$NM" "$W/node_modules"
npm(){ return 0; }   # 준비 부분의 npm i가 같이 쓰는 node_modules를 지우지 않게
a=$(grep -n 'stayIndex.json" \]; then cp' "$QA/run-all.sh" | cut -d: -f1); b=$(grep -n "s#127..0..0..1:8765#127.0.0.1" "$QA/run-all.sh" | cut -d: -f1)
sed -n "${a},${b}p" "$QA/run-all.sh" > "$W/prep.sh"; . "$W/prep.sh" >"$W/prep.log" 2>&1
echo "$W http://127.0.0.1:$PORT 준비 $SRV_OK"
