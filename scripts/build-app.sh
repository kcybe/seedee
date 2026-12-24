#!/bin/bash
# Builds the desktop app for the computer this runs on, with the server packed inside.
#   scripts/build-app.sh           the finished app
#   scripts/build-app.sh --debug   builds faster, and has the web inspector
#   scripts/build-app.sh --bundles dmg   a package to give away instead: dmg, deb, appimage or nsis
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
command -v cargo >/dev/null || { echo "Rust is missing: https://rustup.rs" >&2; exit 1; }

"$root/scripts/bundle-server.sh"
file="$root/dist/seedee-server-$(node -p 'process.platform + "-" + process.arch').tar.gz"
SEEDEE_SERVER_SHA256="$(cat "${file%.tar.gz}.sha256")"; export SEEDEE_SERVER_SHA256

cd app
npm ci --no-audit --no-fund --silent
inside="$(node -p 'JSON.stringify({ bundle: { resources: { [process.argv[1]]: "server.tar.gz" } } })' "$file")"
if [[ " $* " == *" --bundles "* ]]; then kind=(); elif [[ "$(uname)" == Darwin ]]; then kind=(--bundles app); else kind=(--no-bundle); fi
npx tauri build ${kind[@]+"${kind[@]}"} --config "$inside" "$@"

out="$root/app/src-tauri/target/release"; for a in "$@"; do [[ "$a" == --debug ]] && out="$root/app/src-tauri/target/debug"; done
echo; if [[ ${#kind[@]} == 0 ]]; then echo "Ready: in $out/bundle"; elif [[ "$(uname)" == Darwin ]]; then echo "Ready: open \"$out/bundle/macos/Seedee.app\""; else echo "Ready: $out/seedee"; fi
