#!/usr/bin/env bash
# Every relative specifier in the built .js must end in .js (Node ESM needs
# it). Declarations keep the source's .ts specifiers (tsc does not rewrite
# them); the dist-consumer typechecks prove TypeScript resolves those.
set -euo pipefail
DIST="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/packages/ops/dist"
js=$(grep -rhoE "(from|import)[[:space:]]*\(?[[:space:]]*[\"'][.]{1,2}/[^\"']+[\"']" "$DIST" --include='*.js' | sed -E "s/.*[\"']([.][^\"']+)[\"']/\1/")
dts=$(grep -rhoE "(from|import)[[:space:]]*\(?[[:space:]]*[\"'][.]{1,2}/[^\"']+[\"']" "$DIST" --include='*.d.ts' | sed -E "s/.*[\"']([.][^\"']+)[\"']/\1/")
bad=$(printf '%s\n' "$js" | grep -vE '[.]js$' || true)
echo "dist .js relative specifiers: $(printf '%s\n' "$js" | grep -c .) (all .js: $([ -z "$bad" ] && echo yes || echo no))"
echo "dist .d.ts relative specifiers: $(printf '%s\n' "$dts" | grep -c .), ending .ts: $(printf '%s\n' "$dts" | grep -cE '[.]ts$' || true)"
echo "node: imports in dist .js: $(grep -rhoE "from [\"']node:[^\"']+[\"']" "$DIST" --include='*.js' | sort -u | tr '\n' ' ')"
[ -z "$bad" ] || { echo "not ending in .js:"; printf '%s\n' "$bad"; exit 1; }
