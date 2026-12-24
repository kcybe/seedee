#!/bin/bash
# Packs the server with its own Node, for the kind of computer this runs on:
#   dist/seedee-server-<system>-<processor>.tar.gz, and its checksum beside it
# scripts/build-app.sh puts this inside the app. Run it with the Node version that should go in.
set -euo pipefail
cd "$(dirname "$0")/../server"
out="$(cd .. && pwd)/dist"; mkdir -p "$out"
node -e 'process.exit(process.versions.node.split(".")[0] >= 24 ? 0 : 1)' || { echo "This needs Node 24 or newer; here is $(node -v)." >&2; exit 1; }
name="seedee-server-$(node -p 'process.platform + "-" + process.arch')"
exe="$(node -p 'process.execPath')"

npm ci --no-audit --no-fund --silent
rm -rf build && node ace build
cd build
npm ci --omit=dev --no-audit --no-fund --silent
cp "$exe" . && chmod u+w node
env -i ./node -e 0 || { echo "This Node ($exe) doesn't run on its own. Use the one from https://nodejs.org and try again." >&2; exit 1; }
[[ "$(uname)" == Darwin ]] && otool -L node | grep -E '/(homebrew|Cellar)/' >/dev/null && echo "Note: this Node uses parts of Homebrew, so the app will only work on this Mac." >&2
# things that only matter to people developing these packages
find node_modules -type f \( -name '*.map' -o -name '*.d.ts' -o -name '*.d.mts' -o -name '*.d.cts' -o -name '*.md' -o -name '*.markdown' \) -delete
rm -rf node_modules/better-sqlite3/{deps,src} node_modules/typescript
[[ "$(uname)" == Linux ]] && strip --strip-debug node 2>/dev/null || true
COPYFILE_DISABLE=1 tar -czf "$out/$name.tar.gz" .
cd "$out"
if command -v sha256sum >/dev/null; then sha256sum "$name.tar.gz"; else shasum -a 256 "$name.tar.gz"; fi | cut -d' ' -f1 > "$name.sha256"
echo "$name.tar.gz  $(du -h "$name.tar.gz" | cut -f1)  $(cat "$name.sha256")"
