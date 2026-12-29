#!/usr/bin/env bash
# 검산기 이빨 시험: 검산기 규칙을 일부러 하나 틀리게 → 「다름」이 나와야 검산이 실제로 보고 있는 것. teeth.sh <make jsonl> <stock jsonl> <settle jsonl>
cd "$(dirname "$0")"; T=$(mktemp -d)
one() { python3 - "$1" "$2" "$3" "$T/$5.py" <<'P'
import sys; s=open(sys.argv[1]).read(); assert s.count(sys.argv[2])>=1, '바꿀 곳 없음: '+sys.argv[2]; open(sys.argv[4],'w').write(s.replace(sys.argv[2],sys.argv[3],1))
P
echo "$1 → $6: $(python3 "$T/$5.py" "$4" 2>/dev/null | head -1)"; }
m=$1; k=$2; e=$3
(one oracle_make.py '.days >= 3' '.days >= 4' $m m1 '주기 3일 → 4일') & (one oracle_make.py 'c[1] * 2 < c[0]' 'c[1] * 2 <= c[0]' $m m2 '절반 이상 → 절반 초과') & (one oracle_make.py "or 999" "or 0" $m m3 'UH기준 없으면 맨 앞') &
(one oracle_make.py "D(ref[rid]['full_ok']) >= Y" "D(ref[rid]['full_ok']) > Y" $m m4 '어제 마친 것도 넘김') & wait
(one oracle_stock.py "g['flow'] != 'soil' and g['st'] == 'ok'" "(g['flow'] == 'soil' or g['st'] == 'ok')" $k s1 '오염도 뺌') & (one oracle_stock.py "m['o'] > w[1])" "True)" $k s2 '실사 전 입고도 더함') & (one oracle_stock.py "and not m['void'] and (m['b']" "and (m['b']" $k s3 '취소한 입고도 더함') & wait
(one oracle_settle.py "'미퇴실')" "'미퇴실x')" $e e1 '미퇴실도 셈') & (one oracle_settle.py " or dn == ''" "" $e e2 '빈칸 재실도 셈') & (one oracle_settle.py "w['D']['재실'] += dv" "pass" $e e3 '본관 배달 빠짐') & wait
