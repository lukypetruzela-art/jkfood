#!/usr/bin/env bash
# Spustí všechny kontroly webu: statickou (lint.py), běhovou (smoke.js) a katalog (catalog.js).
# Potřeba: python3, node a knihovna playwright (npm i -g playwright; npx playwright install chromium).
set -u
cd "$(dirname "$0")/../.."
PORT="${PORT:-8123}"
python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
sleep 1
export BASE="http://127.0.0.1:$PORT"
rc=0
python3 tools/tests/lint.py || rc=1
node tools/tests/smoke.js || rc=1
node tools/tests/catalog.js || rc=1
node tools/tests/home.js || rc=1
[ $rc -eq 0 ] && echo "VŠE V POŘÁDKU" || echo "NĚCO SELHALO"
exit $rc
