#!/usr/bin/env bash
# tools/qa/apt-cache.sh 시험(가짜 파일): 옮기기 · 깨진 파일 버리기 · 캐시 없음 · 빈 캐시 저장 안 함
set -u; cd "$(dirname "$0")"; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; export SUDO=""; F=0
ok(){ if eval "$2"; then echo "[PASS] $1"; else echo "[FAIL] $1"; F=1; fi; }
mkdir "$T/a" "$T/b" "$T/e"; echo one > "$T/a/one_1%3a1.0-1_amd64.deb"; echo two > "$T/a/two_1_all.deb"; echo x > "$T/a/lock"
APT_ARCH="$T/a" bash apt-cache.sh out "$T/c" > "$T/o"; ok "담기: 패키지 2개만" 'grep -q "담음 2개" "$T/o" && [ ! -e "$T/c/lock" ]'
APT_ARCH="$T/b" bash apt-cache.sh in "$T/c" > "$T/o"; ok "넣기: 2개 그대로" 'grep -q "넣음 2 · 버림 0" "$T/o" && cmp -s "$T/a/one_1%3a1.0-1_amd64.deb" "$T/b/one_1%3a1.0-1_amd64.deb"'
rm -f "$T"/b/*; echo twO > "$T/c/two_1_all.deb"; echo new > "$T/c/no-sum.deb"; echo "aa ../evil.deb" >> "$T/c/SHA256SUMS"
APT_ARCH="$T/b" bash apt-cache.sh in "$T/c" > "$T/o"; ok "깨진 파일 · 지문 없는 파일 · 이상한 이름은 버림" 'grep -q "넣음 1 · 버림 2" "$T/o" && [ "$(ls "$T/b" | wc -l)" = 1 ]'
APT_ARCH="$T/b" bash apt-cache.sh in "$T/none" > "$T/o"; r=$?; ok "캐시가 없어도 실패하지 않음" '[ $r = 0 ] && grep -q "넣음 0" "$T/o"'
APT_ARCH="$T/e" bash apt-cache.sh out "$T/d" > "$T/o"; r=$?; ok "담을 것이 없으면 실패(빈 캐시 저장 안 함)" '[ $r = 1 ]'
Y=../../.github/workflows/run-all.yml
ok "워크플로: 이름에 우분투 · Playwright 판, install-deps와 같은 판" '[ "$(grep -c "apt-webkit-ubuntu-24.04-playwright-1.63.0-" $Y)" = 3 ] && grep -q "playwright@1.63.0" $Y'
[ $F = 0 ] && echo "모두 통과"; exit $F
