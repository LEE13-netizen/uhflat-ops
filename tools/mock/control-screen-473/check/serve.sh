#!/bin/bash
# 점검용 화면을 이 컴퓨터 안(127.0.0.1:8771)에서만 연다. 서버 연결은 rig.js가 가짜로 바꾼다. 멈추기: Ctrl+C
set -eu
ROOT=$(cd "$(dirname "$0")/../../../.." && pwd); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
for d in js web settle; do ln -s "$ROOT/$d" "$T/$d"; done
sed -E 's# integrity="sha384-[A-Za-z0-9+/=]+" crossorigin="anonymous"##g' "$ROOT/index.html" > "$T/gate.html"
cd "$T"; python3 -m http.server 8771 --bind 127.0.0.1
