#!/bin/bash
# 로컬 임시 PostgreSQL 16(소켓 /tmp/pg39/sock, 포트 55439)에서: 모든 규칙 파일 → 0039 두 번(다시 적용해도 같음) → 시험 → 되돌리기 파일 확인.
# 운영 · 시험 DB에는 연결하지 않는다. base.sql = Supabase 흉내(auth · storage · cron · vault)
cd "$(dirname "$0")"; M=$(cd ../../.. && pwd)
P="psql -h /tmp/pg39/sock -p 55439 -U postgres -q -v ON_ERROR_STOP=1"
$P -c "drop database if exists t39r" -c "create database t39r" >/dev/null 2>&1 || exit 1
$P -d t39r -f base.sql >/dev/null 2>&1 || { echo "base 실패"; exit 1; }
for f in "$M"/supabase/migrations/00*.sql; do
  sed -E '/create extension if not exists pg_cron/d; s/, maintain//Ig; s/maintain, //Ig' "$f" > /tmp/pg39/m.sql
  $P -d t39r -f /tmp/pg39/m.sql >/dev/null 2>/tmp/pg39/err.txt || { case "$f" in *0026*) ;; *) echo "적용 실패: $f"; cat /tmp/pg39/err.txt; exit 1;; esac; }
done
sed '/create extension if not exists pg_cron/d' "$M"/supabase/migrations/0039_biz_audit.sql > /tmp/pg39/m.sql
$P -d t39r -f /tmp/pg39/m.sql >/dev/null 2>&1 && echo "0039 다시 적용: 됨" || echo "0039 다시 적용: 실패"
$P -d t39r -f fixture.sql >/dev/null || exit 1
psql -h /tmp/pg39/sock -p 55439 -U postgres -d t39r -q -f "$M"/tools/qa/sql/0039-biz-audit-test.sql 2>&1 | sed -n '/시험 끝/,/CONTEXT/p' | grep -v CONTEXT
grep -v "^select cron" "$M"/supabase/rollback/0039_biz_audit.down.sql > /tmp/pg39/rb.sql
$P -d t39r -f /tmp/pg39/rb.sql >/dev/null && psql -h /tmp/pg39/sock -p 55439 -U postgres -d t39r -tAc "select '되돌리기 뒤 남은 것: 표 '||(select count(*) from pg_tables where schemaname='private' and tablename in ('biz_audit','audit_tables','audit_cols','doc_versions','audit_purge_log'))||' · 트리거 '||(select count(*) from pg_trigger where tgname in ('zz_biz_audit','zz_memo_prev'))||' · 함수 '||(select count(*) from pg_proc where proname like 'audit%' or proname in ('biz_audit_row','memo_prev','biz_audit_purge','staff_purge'))||' · 칸 '||(select count(*) from information_schema.columns where table_name='profiles' and column_name in ('delete_at','delete_by'))"
