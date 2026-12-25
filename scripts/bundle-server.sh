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
rm -rf build "$out/server" && node ace build
node scripts/pack.mjs "$out/server" # all of it in one file, with the licences of what is in it
cd "$out/server"
cp "$exe" . && chmod u+w node
env -i ./node -e 0 || { echo "This Node ($exe) doesn't run on its own. Use the one from https://nodejs.org and try again." >&2; exit 1; }
[[ "$(uname)" == Darwin ]] && otool -L node | grep -E '/(homebrew|Cellar)/' >/dev/null && echo "Note: this Node uses parts of Homebrew, so the app will only work on this Mac." >&2
# Node's own, which covers what is built into it: beside the program on Windows, a folder up elsewhere
node -e 'const fs = require("fs"), path = require("path"), at = path.dirname(process.execPath), found = [at, path.dirname(at)].map((d) => path.join(d, "LICENSE")).find((f) => fs.existsSync(f));
  if (found) fs.copyFileSync(found, "NODE-LICENSE"); else console.error("Note: this Node came without its licence file. Add it before you give the app to others.")'
cp ../../LICENSE .
# not on a Mac, where Node is signed as it is
[[ "$(uname)" == Linux ]] && strip node 2>/dev/null || true
COPYFILE_DISABLE=1 tar -czf "$out/$name.tar.gz" .
cd "$out"
if command -v sha256sum >/dev/null; then sha256sum "$name.tar.gz"; else shasum -a 256 "$name.tar.gz"; fi | cut -d' ' -f1 > "$name.sha256"
echo "$name.tar.gz  $(du -h "$name.tar.gz" | cut -f1)  $(cat "$name.sha256")"
