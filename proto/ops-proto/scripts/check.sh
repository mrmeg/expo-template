#!/usr/bin/env bash
# Every check, in one run: scratch Postgres up, tests against the package
# SOURCE (dist removed first so a broken condition cannot hide), typechecks,
# build, dist checks, end-to-end smoke against the BUILD, Postgres down.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
FAIL=0
step() { echo; echo "=== $1"; shift; if "$@"; then echo "=== ok"; else echo "=== FAILED"; FAIL=1; fi; }
trap 'scripts/pg.sh down >/dev/null 2>&1 || true' EXIT

step "postgres up" scripts/pg.sh up
step "remove dist" rm -rf packages/ops/dist
step "bun test (source)" bun --conditions=@mrmeg/source test --timeout 30000
step "tsc package (src + tests + type-level tests)" packages/ops/node_modules/.bin/tsc --noEmit -p packages/ops/tsconfig.json
step "tsc package portable entries (no Node/Bun types)" packages/ops/node_modules/.bin/tsc --noEmit -p packages/ops/tsconfig.portable.json
step "tsc demo" demo/node_modules/.bin/tsc --noEmit -p demo/tsconfig.json
step "build package (tsc)" bash -c "cd packages/ops && rm -rf dist && node_modules/.bin/tsc -p tsconfig.build.json"
step "dist .js relative imports all end in .js" scripts/check-dist.sh
step "dist consumer typecheck (bundler)" demo/node_modules/.bin/tsc -p demo/dist-consumer/tsconfig.bundler.json
step "dist consumer typecheck (nodenext)" demo/node_modules/.bin/tsc -p demo/dist-consumer/tsconfig.nodenext.json
step "node loads dist (7 entries, HTTP 404 and 500)" bash -c "cd demo && node scripts/node-smoke.mjs"
step "e2e smoke against dist" scripts/smoke.sh
echo
[ "$FAIL" = 0 ] && echo "ALL CHECKS PASSED" || echo "SOME CHECKS FAILED"
exit "$FAIL"
