#!/usr/bin/env bash
# 본보기 PostgreSQL(ops_seed까지 만든 것)을 일꾼 수만큼 복사해 띄운다: bash workers.sh 4
set -u; N=${1:-4}; D=${SIM_PG:-/tmp/pglocal-sim613}; PGB=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
su postgres -c "$PGB/pg_ctl -D $D/data stop -m fast" >/dev/null 2>&1
for i in $(seq 1 $N); do W=/tmp/sim613-w$i; [ -f $W/data/postmaster.pid ] && su postgres -c "$PGB/pg_ctl -D $W/data stop -m immediate" >/dev/null 2>&1; rm -rf $W $W.x; mkdir -p $W $W.x; cp $D.x/* $W.x/; chmod a+rX $W.x $W.x/*; cp -r $D/data $W/data; chown -R postgres $W; chmod 700 $W/data
  su postgres -c "SIM_CLOCK=$W.x/clock LD_PRELOAD=$W.x/clock.so $PGB/pg_ctl -D $W/data -o '-p $((55700+i)) -k $W -c max_connections=60 -c fsync=off -c synchronous_commit=off -c full_page_writes=off -c shared_buffers=128MB -c timezone=UTC -c max_worker_processes=2 -c autovacuum=off' -l $W/log start" >/dev/null || echo "일꾼 $i 실패"; done
