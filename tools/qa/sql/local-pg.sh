#!/usr/bin/env bash
# 로컬 PostgreSQL(시험 DB · 운영 DB 아님)에 Supabase 흉내 + supabase/migrations 전부를 올리고, 시험 SQL 하나를 돌린다.
# 쓰는 곳: 새 DB 규칙(예: 0042)을 시험 DB에 쓰기 전에 문법 · 직급별 허용/거절을 먼저 보는 것. 시험 DB 쓰기는 따로 Ops에 알리고 한다.
# 사용: bash tools/qa/sql/local-pg.sh tools/qa/sql/0042-linen-grade-test.sql
# 알려진 차이(Supabase와 다른 점 — 해당 파일의 그 줄 뒤는 로컬에서 안 올라감, 0042 시험과 무관):
#   0002(vault 스키마 없음) · 0026(PostgreSQL 16에 "maintain" 권한 없음)
set -u
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"; T="${1:?시험 SQL 파일}"
PGB=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1); D=/tmp/pglocal-qa; PORT=55433
pkill -f "postgres -D $D" 2>/dev/null; rm -rf "$D"; mkdir -p "$D"; chown postgres "$D" 2>/dev/null
RUN() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
RUN "$PGB/initdb -D $D/data -U postgres -A trust" >/dev/null || exit 1
RUN "$PGB/pg_ctl -D $D/data -o '-p $PORT -k $D' -l $D/log start" >/dev/null || exit 1
sleep 2; P="psql -h $D -p $PORT -U postgres -q"
$P -c "create database ops" && $P -d ops -v ON_ERROR_STOP=1 -f "$ROOT/tools/qa/sql/local-supabase-stub.sql" || exit 1
for f in "$ROOT"/supabase/migrations/0*.sql; do e=$($P -d ops -v ON_ERROR_STOP=1 -f "$f" 2>&1 | grep ERROR | head -1); [ -n "$e" ] && echo "알림: $(basename "$f") — $e"; done
$P -d ops -f "$T" 2>&1 | grep -vE "^CONTEXT|^psql:.*NOTICE"
RUN "$PGB/pg_ctl -D $D/data stop" >/dev/null
