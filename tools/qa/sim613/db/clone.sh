#!/usr/bin/env bash
# up.sh로 만든 서버를 n벌 복사(각자 시계 · 포트 55620+i). 사용: clone.sh 4 · clone.sh stop
PGB=$(ls -d /usr/lib/postgresql/*/bin | tail -1); H="$(cd "$(dirname "$0")" && pwd)"
for i in 1 2 3 4 5 6 7 8; do [ -d /tmp/pg613_$i/data ] && su postgres -c "$PGB/pg_ctl -D /tmp/pg613_$i/data -m immediate stop" >/dev/null 2>&1; rm -rf /tmp/pg613_$i; done; [ "$1" = stop ] && exit 0
gcc -shared -fPIC -O2 -o /tmp/pg613ft.so "$H/faketime.c" -ldl; chmod 755 /tmp/pg613ft.so
su postgres -c "$PGB/pg_ctl -D /tmp/pg613/data -m fast stop" >/dev/null
for i in $(seq 1 $1); do D=/tmp/pg613_$i; mkdir -p $D; cp -a /tmp/pg613/data $D/data; head -c 8 /dev/zero > $D/clk; chown -R postgres $D
 su postgres -c "PG613CLK=$D/clk LD_PRELOAD=/tmp/pg613ft.so $PGB/pg_ctl -D $D/data -o '-p $((55620+i)) -k $D -c fsync=off -c synchronous_commit=off -c full_page_writes=off -c max_connections=120 -c shared_buffers=256MB' -l $D/log -w start" >/dev/null; done
