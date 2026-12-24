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
# Other people's work that doesn't bring its licence along is listed in one file: in the package, and in the app's account page.
node "$root/scripts/notices.mjs" public/notices.txt
inside="$(node -p 'const [, server, notices] = process.argv; JSON.stringify({ bundle: { resources: { [server]: "server.tar.gz", [notices]: "NOTICES.txt" } } })' "$file" "$root/app/public/notices.txt")"
if [[ " $* " == *" --bundles "* ]]; then kind=(); elif [[ "$(uname)" == Darwin ]]; then kind=(--bundles app); else kind=(--no-bundle); fi
npx tauri build ${kind[@]+"${kind[@]}"} --config "$inside" "$@"

out="$root/app/src-tauri/target/release"; debug=(); for a in "$@"; do [[ "$a" == --debug ]] && out="$root/app/src-tauri/target/debug" debug=(--debug); done

# An AppImage carries libraries of the system it is built on. Which ones is known once it is packed: name them and
# where their source is, and pack it once more with that list and their licences.
if [[ "$(uname)" == Linux && " $* " == *appimage* ]]; then
  libraries="$(node "$root/scripts/appimage-libraries.mjs" "$out/bundle/appimage/Seedee.AppDir" "$out/appimage-libraries")"
  npx tauri bundle ${debug[@]+"${debug[@]}"} --bundles appimage --config "$inside" --config "$libraries"
fi

echo; if [[ ${#kind[@]} == 0 ]]; then echo "Ready: in $out/bundle"; elif [[ "$(uname)" == Darwin ]]; then echo "Ready: open \"$out/bundle/macos/Seedee.app\""; else echo "Ready: $out/seedee"; fi
