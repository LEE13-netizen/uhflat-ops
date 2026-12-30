#!/usr/bin/env bash
# 서버 규칙(SQL) 시험을 배포 전 점검에서 한꺼번에(대표 결정 621 = 가). 이 컴퓨터 안의 PostgreSQL만 쓴다 — 시험 DB · 운영 DB에 접속하지 않는다.
#   틀(ops) = Supabase 흉내 + supabase/migrations 전부를 한 번 올리고, 시험마다 그 복사본에서 돌린 뒤 버린다(시험끼리 섞이지 않음).
# 사용: bash tools/qa/sql/sql-run.sh              → sql-list.tsv에 적힌 시험 전부      bash tools/qa/sql/sql-run.sh 0120-guest-replace-test.sql → 그것만
#   JOBS=4(한 번에 도는 수) · SQL_AT="2027-01-01 00:10:00"(libfaketime이 있으면 DB 시계를 그 한국 시각으로 — 시각에 기대는 시험 찾기용)
# 실패로 치는 것: PostgreSQL이 없음 · 규칙이 끝까지 올라가지 않음(아래 KNOWN 밖) · [FAIL] · 통과 수가 적어 둔 수보다 적음(중간에 멈춤) · 목록에 없는 새 시험 파일
set -u
H="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$H/../../.." && pwd)"; L="$H/sql-list.tsv"; BAD=0
PGB=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1); E=$(ls -d /usr/share/postgresql/*/extension 2>/dev/null | sort -V | tail -1)
[ -n "$PGB" ] && [ -x "$PGB/initdb" ] && [ -n "$E" ] && command -v psql >/dev/null || { echo "[FAIL] PostgreSQL이 없어 서버 규칙 시험을 하지 못함(apt-get install postgresql)"; exit 1; }
as_pg(){ if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else sudo -n -u postgres bash -c "$*"; fi; }
as_root(){ if [ "$(id -u)" = 0 ]; then "$@"; else sudo -n "$@"; fi; }
D=$(mktemp -d /tmp/sqlqa.XXXXXX); chmod 755 "$D"; mkdir "$D/o"; as_root install -d -o postgres "$D/pg"
stop(){ as_pg "$PGB/pg_ctl -D $D/pg/data -m immediate stop" >/dev/null 2>&1; as_root rm -rf "$D"; }; trap stop EXIT; trap 'exit 130' INT TERM HUP
# pg_cron · pg_net 자리만 만드는 가짜 확장(0118-sheet-memo-local.sh와 같은 것) — 진짜가 깔려 있으면 건드리지 않는다
cat > "$D/pg_cron--1.0.sql" <<'SQL'
create schema cron; create table cron.job (jobid bigserial, jobname text, schedule text, command text, active boolean default true);
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ delete from cron.job where jobname = a; insert into cron.job (jobname, schedule, command) values (a, b, c) returning jobid $$;
create function cron.unschedule(a text) returns boolean language sql as $$ delete from cron.job where jobname = a; select true $$;
create function cron.unschedule(a bigint) returns boolean language sql as $$ delete from cron.job where jobid = a; select true $$;
SQL
printf "default_version = '1.0'\nrelocatable = false\nschema = pg_catalog\n" > "$D/pg_cron.control"; printf "default_version = '1.0'\nrelocatable = true\n" > "$D/pg_net.control"; echo "select 1;" > "$D/pg_net--1.0.sql"
for x in pg_cron pg_net; do [ -f "$E/$x.control" ] || as_root install -m 644 "$D/$x.control" "$D/$x--1.0.sql" "$E/"; done
PORT="${SQL_PORT:-55640}"; FT=""
if [ -n "${SQL_AT:-}" ]; then SO=$(ls /usr/lib/*/faketime/libfaketime.so.1 2>/dev/null | head -1); [ -n "$SO" ] || { echo "[FAIL] SQL_AT에는 libfaketime이 필요함(apt-get install libfaketime)"; exit 1; }
  FT="LD_PRELOAD=$SO DONT_FAKE_MONOTONIC=1 FAKETIME='@$(TZ=UTC date -d "TZ=\"Asia/Seoul\" $SQL_AT" '+%F %T')' TZ=UTC"; echo "DB 시계: 한국 $SQL_AT 부터"; fi
as_pg "$PGB/initdb -D $D/pg/data -U postgres -A trust --no-sync" >/dev/null && as_pg "$FT $PGB/pg_ctl -w -t 60 -D $D/pg/data -o '-p $PORT -k $D/pg -c listen_addresses= -c fsync=off -c synchronous_commit=off -c full_page_writes=off -c max_connections=60' -l $D/pg/log start" >/dev/null || { echo "[FAIL] 로컬 PostgreSQL을 켜지 못함"; as_root tail -5 "$D/pg/log" 2>/dev/null; exit 1; }
export PGHOST="$D/pg" PGPORT="$PORT" PGUSER=postgres
T0=$SECONDS; psql -qc "create database ops" 2>/dev/null && psql -q -d ops -v ON_ERROR_STOP=1 -f "$H/local-supabase-stub.sql" >/dev/null 2>"$D/stub.err" || { echo "[FAIL] Supabase 흉내를 올리지 못함"; exit 1; }
# 이 컴퓨터에서는 원래 끝까지 올라가지 않는 규칙(Supabase에만 있는 것). 이 밖의 규칙이 멈추면 그 뒤 시험은 믿을 수 없어 실패로 친다
KNOWN=" $(grep -vE '^#' "$L" | awk -F'\t' '$2=="mig"{printf "%s ",$1}')"
for f in "$ROOT"/supabase/migrations/0*.sql; do b=$(basename "$f"); e=$(psql -q -d ops -v ON_ERROR_STOP=1 -f "$f" 2>&1 | grep ERROR | head -1)
  [ -z "$e" ] || case "$KNOWN" in *" $b "*) ;; *) echo "[FAIL] 규칙이 끝까지 올라가지 않음: $b — $e"; BAD=1;; esac; done
echo "   규칙 $(ls "$ROOT"/supabase/migrations/0*.sql | wc -l)개를 로컬 DB에 올림($((SECONDS-T0))초)"
if [ $# -gt 0 ]; then W=$(printf '%s\n' "$@" | sed 's#.*/##'); else
  W=$(awk -F'\t' '!/^#/ && $2 ~ /^[0-9]+$/{print $1}' "$L")
  for f in "$H"/*.sql; do b=$(basename "$f"); awk -F'\t' -v b="$b" '!/^#/ && $1==b{f=1} END{exit !f}' "$L" || { echo "[FAIL] 목록에 없는 SQL 파일: $b — tools/qa/sql/sql-list.tsv에 통과 수(또는 돌리지 않는 까닭)를 적으세요"; BAD=1; }; done
fi
one(){ b=$1; x="t_$2"; f="$D/o/$b"; psql -qc "create database $x template ops" >/dev/null 2>"$f.err" || { echo "[FAIL] $b: 복사본을 만들지 못함"; return 1; }
  if [ "${b##*.}" = js ]; then (cd "$ROOT" && timeout 120 node "$H/$b" "$x") > "$f.out" 2>&1; rc=$?   # 정답을 손으로 적은 표 시험(guard-table · retention-table)
  else
  sed "s#-h /tmp/pglocal-qa -p 55433 -U postgres -d ops#-h $PGHOST -p $PGPORT -U postgres -d $x#g" "$H/$b" > "$f"   # 시험 안에서 스스로 접속하는 줄(0107)도 이 복사본으로
  if grep -q '__STEPS__' "$f"; then g="$H/${b%-local-test.sql}-gen.js"; day=$(psql -d "$x" -qtAc "select (now() at time zone 'Asia/Seoul')::date")   # 화면 코드가 만드는 저장 내용을 넣어 보는 시험(613 · 618)
    node "$g" "$day" > "$f.json" && python3 -c "import sys; f,d=sys.argv[1:]; q=open(f,encoding='utf-8').read(); j=open(f+'.json',encoding='utf-8').read(); open(f,'w',encoding='utf-8').write(q.replace('__STEPS__',j.replace(\"'\",\"''\")).replace('__DAY__',d))" "$f" "$day" || echo "[FAIL] 넣을 내용을 만들지 못함" > "$f.gen"; fi
  (cd "$ROOT" && timeout 120 psql -d "$x" -f "$f") > "$f.out" 2>&1; rc=$?; fi; [ -f "$f.gen" ] && cat "$f.gen" >> "$f.out"; psql -qc "drop database if exists $x with (force)" >/dev/null 2>&1
  # 결과 글은 여러 꼴: [PASS] · [FAIL] 줄 / "통과 n · 실패 m" / "n/m 통과" / "통과: …" 줄 / "통과 n 줄"
  read -r p q < <(python3 -c "
import re,sys; t=open(sys.argv[1],encoding='utf-8',errors='replace').read(); p=t.count('[PASS]'); q=t.count('[FAIL]')
for a,b in re.findall(r'통과 (\d+) *[/·,] *실패 (\d+)',t): p=max(p,int(a)); q=max(q,int(b))
for a,b in re.findall(r'(\d+)/(\d+) 통과',t): p=max(p,int(a)); q=max(q,int(b)-int(a))
p=max(p,len(re.findall(r'^\s*통과: ',t,re.M))); q=max(q,len(re.findall(r'^\s*실패: ',t,re.M)))
for a in re.findall(r'통과 (\d+)(?: 줄|$)',t,re.M): p=max(p,int(a))
print(p,q)" "$f.out"); want=$(awk -F'\t' -v b="$b" '!/^#/ && $1==b && $2 ~ /^[0-9]+$/{print $2}' "$L"); want=${want:-1}
  [ "${b##*.}" = js ] && [ $rc -ne 0 ] && q=$((q+1))
  if [ $rc -ne 124 ] && [ "$q" = 0 ] && [ "$p" -ge "$want" ] && [ "$p" -gt 0 ]; then echo "   통과 $p · $b"; return 0; fi
  echo "[FAIL] $b: 통과 $p(적어 둔 수 $want) · 실패 $q$([ $rc = 124 ] && echo ' · 120초 넘음')"; grep -E '\[FAIL\]|ERROR' "$f.out" | head -5 | cut -c1-240 | sed 's/^/     /'; return 1; }
export -f one; export H L D ROOT
n=0; printf '%s\n' $W | awk '{print $1" "NR}' | xargs -P "${JOBS:-4}" -L1 bash -c 'one "$0" "$1"' > "$D/r"; [ $? = 0 ] || BAD=1
cat "$D/r"
echo "서버 규칙 시험 $(printf '%s\n' $W | grep -c .)개 · 확인 $(grep -oE '^   통과 [0-9]+' "$D/r" | awk '{s+=$2} END{print s+0}')가지 · $((SECONDS-T0))초 — $([ $BAD = 0 ] && echo 'ALL PASS' || echo 'SOME FAIL')"
[ -n "${SQL_KEEP:-}" ] && cp -r "$D/o/." "$SQL_KEEP/"
exit $BAD
