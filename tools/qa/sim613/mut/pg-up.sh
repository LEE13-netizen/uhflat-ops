#!/usr/bin/env bash
# 이 컴퓨터 안의 PostgreSQL(시험 · 운영 DB 아님)에 규칙을 모두 올린 틀(ops)을 만든다. 사용: bash pg-up.sh <저장소> <작업폴더>
set -u; ROOT="$(cd "$1" && pwd)"; D="$2"; PORT=55613; PGB=$(ls -d /usr/lib/postgresql/*/bin | tail -1); E=$(ls -d /usr/share/postgresql/*/extension | tail -1)
sed -n "/^printf\|^cat >\|^create \|^SQL/p" "$ROOT/tools/qa/sql/0118-sheet-memo-local.sh" > /dev/null
a=$(grep -n '^printf' "$ROOT/tools/qa/sql/0118-sheet-memo-local.sh" | head -1 | cut -d: -f1); b=$(grep -n 'pg_net.control' "$ROOT/tools/qa/sql/0118-sheet-memo-local.sh" | cut -d: -f1); sed -n "${a},${b}p" "$ROOT/tools/qa/sql/0118-sheet-memo-local.sh" > /tmp/pgext613.sh; E="$E" bash /tmp/pgext613.sh; rm -f /tmp/pgext613.sh
[ -d "$D" ] && { su postgres -c "$PGB/pg_ctl -D $D/data -m immediate stop" >/dev/null 2>&1; rm -rf "$D"; }; mkdir -p "$D"; chown postgres "$D"; chmod 755 "$D"
su postgres -c "$PGB/initdb -D $D/data -U postgres -A trust" >/dev/null && su postgres -c "$PGB/pg_ctl -D $D/data -o '-p $PORT -k $D -c fsync=off -c max_connections=60' -l $D/log start" >/dev/null; sleep 2
P="psql -h $D -p $PORT -U postgres -q"; $P -c "create database ops"; $P -d ops -v ON_ERROR_STOP=1 -f "$ROOT/tools/qa/sql/local-supabase-stub.sql" >/dev/null || exit 1
for f in "$ROOT"/supabase/migrations/0*.sql; do e=$($P -d ops -v ON_ERROR_STOP=1 -f "$f" 2>&1 | grep ERROR | head -1); [ -n "$e" ] && echo "알림: $(basename "$f") — $e"; done; echo 준비
