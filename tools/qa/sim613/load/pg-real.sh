#!/usr/bin/env bash
# 같은 자료로 PostgreSQL을 작은 서버처럼 다시 띄운다: CPU 2개 · 연결 60 · shared_buffers 256MB · 디스크 기록 켬. 사용: bash pg-real.sh [CPU 목록=0,1]
D=${SIM_PG:?}; PORT=${SIM_PGPORT:?}; B=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
su postgres -c "$B/pg_ctl -D $D/data stop -m fast" >/dev/null 2>&1
su postgres -c "SIM_CLOCK=$D.x/clock LD_PRELOAD=$D.x/clock.so taskset -c ${1:-0,1} $B/pg_ctl -D $D/data -o '-p $PORT -k $D -c max_connections=60 -c shared_buffers=256MB -c effective_cache_size=700MB -c work_mem=2184kB -c maintenance_work_mem=64MB -c random_page_cost=1.1 -c shared_preload_libraries=pg_stat_statements -c pg_stat_statements.track=all -c fsync=on -c synchronous_commit=on -c timezone=UTC -c max_worker_processes=6 -c max_parallel_workers_per_gather=1 -c log_lock_waits=on -c max_wal_size=1GB' -l $D/log start" | tail -1
