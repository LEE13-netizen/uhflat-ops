#!/usr/bin/env bash
# GitHub 점검의 webkit 작업이 받는 우분투 패키지(.deb)를 캐시 폴더와 apt 폴더 사이에서 옮긴다(.github/workflows/run-all.yml, 2026-12-24).
#   in <폴더>  : 캐시 → apt 폴더. 저장할 때 적은 지문(SHA256SUMS)과 맞는 파일만 넣고, 틀리거나 지문이 없는 파일은 버린다. 캐시가 없어도 실패하지 않는다(apt가 새로 받음).
#   out <폴더> : apt 폴더 → 캐시. 지문을 새로 적는다. 담을 것이 없으면 실패(빈 캐시를 저장하지 않게).
# 시험용: APT_ARCH=apt 폴더(기본 /var/cache/apt/archives) · SUDO="" 면 sudo 없이
set -uo pipefail
cmd=${1:-}; dir=${2:-}; arch=${APT_ARCH:-/var/cache/apt/archives}; SUDO=${SUDO-sudo}
[ -n "$dir" ] || { echo "쓰는 법: apt-cache.sh in|out <폴더>"; exit 2; }
case "$cmd" in
  in)
    ok=0; bad=0
    if [ -f "$dir/SHA256SUMS" ]; then
      while read -r sum name; do
        f="$dir/$name"
        case "$name" in */*|""|[!A-Za-z0-9]*) bad=$((bad+1)); continue ;; *.deb) ;; *) bad=$((bad+1)); continue ;; esac
        if [ -f "$f" ] && [ "$(sha256sum < "$f" | cut -d' ' -f1)" = "$sum" ] && $SUDO cp "$f" "$arch/"; then ok=$((ok+1)); else bad=$((bad+1)); fi
      done < "$dir/SHA256SUMS"
    fi
    echo "apt 캐시: 넣음 $ok · 버림 $bad (버린 것과 없는 것은 apt가 새로 받음)" ;;
  out)
    rm -rf "$dir"; mkdir -p "$dir"
    find "$arch" -maxdepth 1 -name '*.deb' -type f -exec cp {} "$dir/" \;
    n=$(find "$dir" -name '*.deb' | wc -l)
    [ "$n" -gt 0 ] || { echo "apt 캐시: 담을 패키지 없음"; exit 1; }
    ( cd "$dir" && sha256sum -- *.deb | sed 's/  */ /' > SHA256SUMS )
    echo "apt 캐시: 담음 $n개 · $(du -sm "$dir" | cut -f1)MB" ;;
  *) echo "쓰는 법: apt-cache.sh in|out <폴더>"; exit 2 ;;
esac
