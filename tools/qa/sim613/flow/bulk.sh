#!/bin/bash
# 대량 실행: bulk.sh <결과 폴더> <첫 씨앗> <동시 수> <한 번에 초> <동작> <일>  — 씨앗은 계속 올라간다. 멈추기: 결과 폴더에 STOP 파일
cd "$(dirname "$0")"; OUT=$1; S=$2; J=$3; SEC=$4; A=$5; D=$6
one(){ local s=$1; while [ ! -e "$OUT/STOP" ]; do [ -e "$OUT/PAUSE" ] && { sleep 5; continue; }; timeout $((SEC+240)) node --max-old-space-size=1500 sim.js --seed $s --n 200 --secs $SEC --acts $A --days $D --fast ${FAST:-0} --out "$OUT/r$s.json" 2>>"$OUT/err.txt" || echo "실패 $s" >>"$OUT/err.txt"; s=$((s+J*200)); done; }
for ((i=0;i<J;i++)); do one $((S+i*200)) & done; wait
