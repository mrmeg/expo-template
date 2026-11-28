#!/usr/bin/env bash
# Scratch Postgres for the prototype: a throwaway cluster under ops-proto/.pg,
# TCP on 127.0.0.1:54471 only (no Unix socket), trust auth, superuser "ops",
# database "ops_test". No Docker, no shared server.
#
#   scripts/pg.sh up | down | url | status | destroy
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="${PG_BIN:-/opt/homebrew/opt/postgresql@18/bin}"
DATA="$ROOT/.pg/data"
LOG="$ROOT/.pg/server.log"
PORT="${OPS_PG_PORT:-54471}"
URL="postgres://ops@127.0.0.1:${PORT}/ops_test"

up() {
  if [ ! -d "$DATA" ]; then
    mkdir -p "$ROOT/.pg"
    "$BIN/initdb" -D "$DATA" -U ops --auth=trust --encoding=UTF8 --no-locale >/dev/null
  fi
  if ! "$BIN/pg_ctl" -D "$DATA" status >/dev/null 2>&1; then
    "$BIN/pg_ctl" -D "$DATA" -l "$LOG" -w \
      -o "-p $PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c max_connections=60 -c fsync=off" start >/dev/null
  fi
  "$BIN/psql" -h 127.0.0.1 -p "$PORT" -U ops -d postgres -tAc "select 1 from pg_database where datname='ops_test'" | grep -q 1 \
    || "$BIN/psql" -h 127.0.0.1 -p "$PORT" -U ops -d postgres -qc "create database ops_test"
  echo "$URL"
}

case "${1:-}" in
  up) up ;;
  url) echo "$URL" ;;
  status) "$BIN/pg_ctl" -D "$DATA" status ;;
  down) "$BIN/pg_ctl" -D "$DATA" -m fast stop ;;
  destroy) "$BIN/pg_ctl" -D "$DATA" -m fast stop 2>/dev/null || true; rm -rf "$ROOT/.pg" ;;
  *) echo "usage: scripts/pg.sh up|down|url|status|destroy" >&2; exit 2 ;;
esac
