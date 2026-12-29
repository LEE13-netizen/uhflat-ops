#!/usr/bin/env bash
# 일꾼 N개를 SEC초 동안: OUT=폴더 bash run.sh N SEC 씨앗시작
cd "$(dirname "$0")"; export NODE_PATH=${NODE_PATH:-/opt/node22/lib/node_modules}; N=$1; SEC=$2; B=$3; export SIM_OUT=$OUT; mkdir -p $OUT
for i in $(seq 1 $N); do SIM_W=$i SIM_SEC=$SEC node fuzz.js $((B + i*10000)) > $OUT/log-w$i-$B.txt 2>&1 & done; wait
