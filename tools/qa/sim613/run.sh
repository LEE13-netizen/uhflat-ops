#!/bin/bash
# 50초씩 끊어 이어 돌림. run.sh <서버> <몇 분> <씨앗 바탕> <일 이름…>  결과 = $OUT/<이름>.log(한 조각 = 머리줄 + 출력)
cd "$(dirname "$0")"; OUT=${OUT:-/tmp/s613out}; mkdir -p $OUT; SV=$1; END=$(( $(date +%s) + $2 * 60 )); B=$3; shift 3; k=0; export SEC=48
while [ $(date +%s) -lt $END ]; do for j in "$@"; do [ $(date +%s) -ge $END ] && break; s=$(( B + k * 100000 )); k=$((k+1))
 case $j in a1) c="node sync/a1.js $s 99999";; a1all) c="env ALL=1 node sync/a1.js $s 99999";; a2) c="node sync/a2.js $SV $s 99999";; a3) c="node sync/a3.js $s 99999";; a8) c="node sync/a8.js $SV $s 99999";; a7) c="node sync/a7.js $SV $s 99999";; a5) c="node sync/a5.js $SV $s 99999";; b1) c="node tetris/b1.js $s 99999";; b1s) c="node tetris/b1.js $s 9999999 small";; c1) c="env SKIP=1 node chat/c1.js $s 99999 6";; c2) c="node chat/c2.js $SV $s 99999";; d1) c="node db/d1.js $SV $s 99999";; d3) c="node db/d3.js $SV $s 99999";; d4) c="node db/d4.js $SV $s 99999";; e1) c="node settle/e1.js $s 99999";; a6) c="node sync/a6.js $SV $s 99999";; d7) c="node db/d7.js $SV $s 99999";; d6) c="node db/d6.js $SV $s 25";; esac
 { echo "=== $j $s"; timeout 110 $c 2>&1 | cut -c1-400 | head -60; } >> $OUT/$j.log; done; done
