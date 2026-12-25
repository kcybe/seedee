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
# Named after the version (app/src-tauri/src/server.rs looks for that): on Windows a new version is put beside the old
# one, and if that is cut off the old one still has its own.
inside="$(node -p 'const [, server, notices] = process.argv; JSON.stringify({ bundle: { resources: { [server]: `server-${require("./src-tauri/tauri.conf.json").version}.tar.gz`, [notices]: "NOTICES.txt" } } })' "$file" "$root/app/public/notices.txt")"
if [[ " $* " == *" --bundles "* ]]; then kind=(); elif [[ "$(uname)" == Darwin ]]; then kind=(--bundles app); else kind=(--no-bundle); fi
# On a Mac the disk image is packed in a step of its own: GitHub's Macs now and then find "Resource busy" there, which
# the next go doesn't, while a fault of the build still fails at once.
args=("$@"); dmg=''
if [[ "$(uname)" == Darwin ]]; then
  for ((i = 1; i < ${#args[@]}; i++)); do
    if [[ ${args[i-1]} == --bundles && ${args[i]} == *dmg* ]]; then args[i]=app; dmg=1; fi
  done
fi
npx tauri build ${kind[@]+"${kind[@]}"} --config "$inside" ${args[@]+"${args[@]}"}
# A failed go leaves nothing in the next one's way: its half-made image and its mount point have names of their own.
if [[ $dmg ]]; then
  for go in 1 2 3 4; do
    if npx tauri bundle --config "$inside" "$@"; then break; fi
    if [[ $go == 4 ]]; then echo "The disk image could not be packed in $go goes." >&2; exit 1; fi
    echo "Packing the disk image failed, go $go of 4. Another in 10 s." >&2; sleep 10
  done
fi

out="$root/app/src-tauri/target/release"; debug=(); for a in "$@"; do [[ "$a" == --debug ]] && out="$root/app/src-tauri/target/debug" debug=(--debug); done

# An AppImage carries libraries of the system it is built on. Which ones is known once it is packed: name them and
# where their source is, and pack it once more with that list and their licences.
if [[ "$(uname)" == Linux && " $* " == *appimage* ]]; then
  libraries="$(node "$root/scripts/appimage-libraries.mjs" "$out/bundle/appimage/Seedee.AppDir" "$out/appimage-libraries")"
  npx tauri bundle ${debug[@]+"${debug[@]}"} --bundles appimage --config "$inside" --config "$libraries"
fi

echo; if [[ ${#kind[@]} == 0 ]]; then echo "Ready: in $out/bundle"; elif [[ "$(uname)" == Darwin ]]; then echo "Ready: open \"$out/bundle/macos/Seedee.app\""; elif [[ "${OS:-}" == Windows_NT ]]; then echo "Ready: $out/seedee.exe"; else echo "Ready: $out/seedee"; fi
