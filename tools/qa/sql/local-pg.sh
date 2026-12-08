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
# 적용 순서 = 파일 번호순, 단 번호보다 늦게 적용하는 규칙(CLAUDE.md "DB 규칙 순서": 0034 → 0028 → 0039 → 0043 → 0041 → 0042 → 0040)은 맨 뒤에.
#   0042는 0043 · 0044 뒤에 적용한다(0043이 settle_config 읽기 정책을 다시 만들기 때문 — 번호순으로 돌리면 0042가 더한 키핑 부서장 읽기가 지워짐)
LATE="0042"
APPLY() { e=$($P -d ops -v ON_ERROR_STOP=1 -f "$1" 2>&1 | grep ERROR | head -1); [ -n "$e" ] && echo "알림: $(basename "$1") — $e"; }
for f in "$ROOT"/supabase/migrations/0*.sql; do case " $LATE " in *" $(basename "$f" | cut -c1-4) "*) continue;; esac; APPLY "$f"; done
for n in $LATE; do for f in "$ROOT"/supabase/migrations/${n}_*.sql; do [ -f "$f" ] && APPLY "$f"; done; done
$P -d ops -f "$T" 2>&1 | grep -vE "^CONTEXT|^psql:.*NOTICE"
RUN "$PGB/pg_ctl -D $D/data stop" >/dev/null
