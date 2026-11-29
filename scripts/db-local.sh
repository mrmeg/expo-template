#!/usr/bin/env bash
# Scratch Postgres for local runs and the database suites: a throwaway cluster
# from Homebrew's `initdb` and `pg_ctl` (after packages/ops/scripts/pg.sh), TCP
# on 127.0.0.1 only (no Unix socket in the tree), trust auth, superuser
# "template", databases "template" (DATABASE_URL) and "template_test" (the
# *.db.test.ts suites). No Docker, no shared server.
#
#   bun run db:local [up]     start it (initdb on first use) and print both URLs
#   bun run db:local url      print the DATABASE_URL
#   bun run db:local test-url print the TEMPLATE_TEST_DATABASE_URL
#   bun run db:local status | down | destroy
#
# Then, against it:
#   DATABASE_URL=$(bun run --silent db:local url) bun run db:migrate
#   DATABASE_URL=$(bun run --silent db:local url) bun run db:install
#
# The data lives in .pg/ at the repo root (gitignored; Jest, tsc and ESLint
# skip it), or TEMPLATE_PG_DIR. TEMPLATE_PG_PORT picks the port (default
# 54481, next to packages/ops/scripts/pg.sh's 54471); PG_BIN the binaries
# (default: `pg_config --bindir` on PATH, else Homebrew's postgresql@18, @17 or
# postgresql).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${TEMPLATE_PG_PORT:-54481}"
DIR="${TEMPLATE_PG_DIR:-$ROOT/.pg}"
DIR="${DIR%/}"
DATA="$DIR/data"
LOG="$DIR/server.log"
URL="postgres://template@127.0.0.1:${PORT}/template"
TEST_URL="postgres://template@127.0.0.1:${PORT}/template_test"

find_bin() {
  if [ -n "${PG_BIN:-}" ]; then echo "$PG_BIN"; return; fi
  if command -v pg_config >/dev/null 2>&1; then pg_config --bindir; return; fi
  for candidate in /opt/homebrew/opt/postgresql@18/bin /opt/homebrew/opt/postgresql@17/bin /opt/homebrew/opt/postgresql/bin \
    /usr/local/opt/postgresql@18/bin /usr/local/opt/postgresql@17/bin /usr/local/opt/postgresql/bin; do
    if [ -x "$candidate/pg_ctl" ]; then echo "$candidate"; return; fi
  done
  echo "db-local: no Postgres binaries found; install them (brew install postgresql@18) or set PG_BIN" >&2
  exit 1
}

ensure_database() {
  local bin="$1" name="$2"
  "$bin/psql" -h 127.0.0.1 -p "$PORT" -U template -d postgres -tAc "select 1 from pg_database where datname='$name'" | grep -q 1 \
    || "$bin/psql" -h 127.0.0.1 -p "$PORT" -U template -d postgres -qc "create database $name"
}

up() {
  local bin
  bin="$(find_bin)"
  if [ ! -d "$DATA" ]; then
    mkdir -p "$DIR"
    "$bin/initdb" -D "$DATA" -U template --auth=trust --encoding=UTF8 --no-locale >/dev/null
  fi
  if ! "$bin/pg_ctl" -D "$DATA" status >/dev/null 2>&1; then
    "$bin/pg_ctl" -D "$DATA" -l "$LOG" -w \
      -o "-p $PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories='' -c max_connections=100 -c fsync=off" start >/dev/null
  fi
  ensure_database "$bin" template
  ensure_database "$bin" template_test
  echo "DATABASE_URL=$URL"
  echo "TEMPLATE_TEST_DATABASE_URL=$TEST_URL"
}

case "${1:-up}" in
  up) up ;;
  url) echo "$URL" ;;
  test-url) echo "$TEST_URL" ;;
  status) "$(find_bin)/pg_ctl" -D "$DATA" status ;;
  down) "$(find_bin)/pg_ctl" -D "$DATA" -m fast stop ;;
  destroy)
    "$(find_bin)/pg_ctl" -D "$DATA" -m fast stop 2>/dev/null || true
    rm -rf "$DIR"
    ;;
  *) echo "usage: bun run db:local [up|url|test-url|status|down|destroy]" >&2; exit 2 ;;
esac
