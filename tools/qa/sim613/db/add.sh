#!/usr/bin/env bash
# 서버 한 벌 더: add.sh <번호>
PGB=$(ls -d /usr/lib/postgresql/*/bin | tail -1); i=$1; D=/tmp/pg613_$i; [ -d $D/data ] && su postgres -c "$PGB/pg_ctl -D $D/data -m immediate stop" >/dev/null 2>&1; rm -rf $D; mkdir -p $D
su postgres -c "$PGB/pg_ctl -D /tmp/pg613/data -m fast stop" >/dev/null 2>&1; cp -a /tmp/pg613/data $D/data; head -c 8 /dev/zero > $D/clk; chown -R postgres $D
su postgres -c "PG613CLK=$D/clk LD_PRELOAD=/tmp/pg613ft.so $PGB/pg_ctl -D $D/data -o '-p $((55620+i)) -k $D -c fsync=off -c synchronous_commit=off -c full_page_writes=off -c max_connections=120 -c shared_buffers=256MB' -l $D/log -w start" >/dev/null
