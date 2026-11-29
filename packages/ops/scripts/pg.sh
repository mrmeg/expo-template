#!/usr/bin/env bash
# Scratch Postgres for the @mrmeg/ops database suites: a throwaway cluster
# from Homebrew's `initdb` and `pg_ctl`, TCP on 127.0.0.1 only (no Unix
# socket), trust auth, superuser "ops", database "ops_test". No Docker, no
# shared server.
#
#   packages/ops/scripts/pg.sh up | down | url | status | destroy
#
#   packages/ops/scripts/pg.sh up
#   OPS_TEST_DATABASE_URL=$(packages/ops/scripts/pg.sh url) bun run --cwd packages/ops test:db
#   packages/ops/scripts/pg.sh down
#
# The data directory lives outside the repo (Jest and tsc walk the tree), in
# OPS_PG_DIR, default "$TMPDIR/mrmeg-ops-pg-<port>". PG_BIN picks the
# binaries (default: `pg_config --bindir` on PATH, else Homebrew's
# postgresql@18, @17 or postgresql); OPS_PG_PORT the port (default 54471).
set -euo pipefail
PORT="${OPS_PG_PORT:-54471}"
DIR="${OPS_PG_DIR:-${TMPDIR:-/tmp}/mrmeg-ops-pg-${PORT}}"
DIR="${DIR%/}"
DATA="$DIR/data"
LOG="$DIR/server.log"
URL="postgres://ops@127.0.0.1:${PORT}/ops_test"

find_bin() {
  if [ -n "${PG_BIN:-}" ]; then echo "$PG_BIN"; return; fi
  if command -v pg_config >/dev/null 2>&1; then pg_config --bindir; return; fi
  for candidate in /opt/homebrew/opt/postgresql@18/bin /opt/homebrew/opt/postgresql@17/bin /opt/homebrew/opt/postgresql/bin \
    /usr/local/opt/postgresql@18/bin /usr/local/opt/postgresql@17/bin /usr/local/opt/postgresql/bin; do
    if [ -x "$candidate/pg_ctl" ]; then echo "$candidate"; return; fi
  done
  echo "pg.sh: no Postgres binaries found; install them (brew install postgresql@18) or set PG_BIN" >&2
  exit 1
}

up() {
  local bin
  bin="$(find_bin)"
  if [ ! -d "$DATA" ]; then
    mkdir -p "$DIR"
    "$bin/initdb" -D "$DATA" -U ops --auth=trust --encoding=UTF8 --no-locale >/dev/null
  fi
  if ! "$bin/pg_ctl" -D "$DATA" status >/dev/null 2>&1; then
    "$bin/pg_ctl" -D "$DATA" -l "$LOG" -w \
      -o "-p $PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c max_connections=100 -c fsync=off" start >/dev/null
  fi
  "$bin/psql" -h 127.0.0.1 -p "$PORT" -U ops -d postgres -tAc "select 1 from pg_database where datname='ops_test'" | grep -q 1 \
    || "$bin/psql" -h 127.0.0.1 -p "$PORT" -U ops -d postgres -qc "create database ops_test"
  echo "$URL"
}

case "${1:-}" in
  up) up ;;
  url) echo "$URL" ;;
  status) "$(find_bin)/pg_ctl" -D "$DATA" status ;;
  down) "$(find_bin)/pg_ctl" -D "$DATA" -m fast stop ;;
  destroy)
    "$(find_bin)/pg_ctl" -D "$DATA" -m fast stop 2>/dev/null || true
    rm -rf "$DIR"
    ;;
  *) echo "usage: packages/ops/scripts/pg.sh up|down|url|status|destroy" >&2; exit 2 ;;
esac
