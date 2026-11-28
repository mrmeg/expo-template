#!/usr/bin/env bash
# End-to-end smoke: run the demo's Bun.serve entry against the BUILT package
# (dist, no source condition) and a fresh database on the scratch cluster,
# then curl one write and one read.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="${PG_BIN:-/opt/homebrew/opt/postgresql@18/bin}"
PSQL=("$BIN/psql" -h 127.0.0.1 -p 54471 -U ops -d postgres -q)
HTTP_PORT=8791
BASE="http://127.0.0.1:${HTTP_PORT}/api/ops"
LOG="$ROOT/.pg/smoke-server.log"

[ -f "$ROOT/packages/ops/dist/http/index.js" ] || { echo "smoke: build the package first"; exit 1; }
"${PSQL[@]}" -c "drop database if exists ops_smoke_test" -c "create database ops_smoke_test"

cd "$ROOT/demo"
echo "smoke: @mrmeg/ops/http resolves to $(bun -e 'console.log(import.meta.resolve("@mrmeg/ops/http"))' | sed "s#.*/packages/ops/#packages/ops/#")"
DATABASE_URL="postgres://ops@127.0.0.1:54471/ops_smoke_test" PORT="$HTTP_PORT" bun server/main.ts >"$LOG" 2>&1 &
PID=$!
trap 'kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true' EXIT
for _ in $(seq 1 50); do grep -q "listening" "$LOG" 2>/dev/null && break; sleep 0.2; done
grep -q "listening" "$LOG" || { echo "smoke: server did not start"; cat "$LOG"; exit 1; }
head -1 "$LOG"

echo "--- POST events.create"
WRITE=$(curl -sS -D - -X POST "$BASE/events.create" \
  -H 'content-type: application/json' -H 'authorization: Bearer alice' -H 'Idempotency-Key: smoke-create-1' \
  -d '{"title":"Smoke test","startsAt":"2026-12-24T18:00:00.000Z","capacity":50,"priceCents":2500}')
echo "$WRITE"
echo "$WRITE" | head -1 | grep -q " 200" || { echo "smoke: write was not 200"; exit 1; }

echo "--- POST events.create again (same key)"
AGAIN=$(curl -sS -D - -X POST "$BASE/events.create" \
  -H 'content-type: application/json' -H 'authorization: Bearer alice' -H 'Idempotency-Key: smoke-create-1' \
  -d '{"title":"Smoke test","startsAt":"2026-12-24T18:00:00.000Z","capacity":50,"priceCents":2500}')
echo "$AGAIN" | grep -i "idempotent-replayed: true" || { echo "smoke: repeat was not replayed"; exit 1; }

echo "--- GET events.list"
READ=$(curl -sS -D - "$BASE/events.list?input=%7B%22limit%22%3A5%7D")
echo "$READ"
echo "$READ" | head -1 | grep -q " 200" || { echo "smoke: read was not 200"; exit 1; }
echo "$READ" | grep -qi "cache-control: public, max-age=60" || { echo "smoke: read is not cacheable"; exit 1; }
echo "$READ" | grep -q '"title":"Smoke test"' || { echo "smoke: read does not show the write"; exit 1; }
echo "$READ" | grep -q 'internal' && { echo "smoke: internal field leaked"; exit 1; }
echo "smoke: ok"
