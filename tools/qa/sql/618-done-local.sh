#!/usr/bin/env bash
# 618 로컬 시험(시험 · 운영 DB 연결 없음): main의 DB 규칙 전부 + 화면이 실제로 보내는 저장
set -eu; cd "$(dirname "$0")/../../.."; a=$(grep -n '^E=' tools/qa/sql/0113-task-push-local.sh | cut -d: -f1); b=$(grep -n 'pg_net.control' tools/qa/sql/0113-task-push-local.sh | cut -d: -f1); T=$(mktemp -d); chmod 755 "$T"
sed -n "${a},${b}p" tools/qa/sql/0113-task-push-local.sh > "$T/ext.sh"; bash "$T/ext.sh"; D=$(TZ=Asia/Seoul date +%F); node tools/qa/sql/618-done-gen.js "$D" > "$T/s.json"
python3 - "$T" "$D" <<'P'
import sys; t, d = sys.argv[1:]; q = open('tools/qa/sql/618-done-local-test.sql', encoding='utf-8').read(); open(t + '/t.sql', 'w', encoding='utf-8').write(q.replace('__STEPS__', open(t + '/s.json', encoding='utf-8').read().replace("'", "''")).replace('__DAY__', d))
P
bash tools/qa/sql/local-pg.sh "$T/t.sql" 2>&1 | grep -v -i "wal_level"; rm -rf "$T"
