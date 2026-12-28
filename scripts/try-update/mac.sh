#!/bin/bash
# Seedee updating itself on a Mac: an old version somebody uses turns down what isn’t right and takes what is, then
# everything that could break it halfway. After scripts/try-download/mac.sh, on the same runner. The window is used
# through accessibility. Where it can’t be drawn there is no player and there are no settings, but what it says about a new
# version is there; the account and the disc are asked of the server.
#   mac.sh <old Seedee.app.tar.gz> <new> <offers> <old version> <new version>
set -euo pipefail
cd "$(dirname "$0")/../.."
before="$1" after="$2" offers="$3" old="$4" new="$5"
app=/Applications/Seedee.app data="$HOME/Library/Application Support/io.github.kcybe.seedee" work="$(mktemp -d)"; mkdir -p shots
export AX="$work/ax"; swiftc -O -o "$AX" scripts/try-download/mac.swift
ok() { echo "ok   $1 ($SECONDS s)"; }
no() { echo "FAIL $1"; screencapture -x shots/update-failed.png || true; "$AX" text | head -60 || true; tail -20 "$data/home/server.log" 2>/dev/null || true; ls -la "$data/update" /Applications/.Seedee* 2>/dev/null || true; exit 1; }
until_() { local what="$1" end=$((SECONDS+180)); shift; while ((SECONDS < end)); do if "$@"; then return 0; fi; sleep .5; done; no "$what"; }
says() { "$AX" text | grep -qF -- "$1"; }
ax() { "$AX" "$@" || no "$1 ${2:-}"; }
shot() { screencapture -x "shots/$1.png" || true; }
runs() { local p; p="$(pgrep -f 'bin/server\.js')" && lsof -a -p "$p" -d cwd -Fn | grep -qF "/server/$1-" && curl -sf --noproxy '*' http://127.0.0.1:5190/api/server >/dev/null; }
gone() { ! pgrep -x seedee >/dev/null && ! pgrep -f 'bin/server\.js' >/dev/null; }
is() { curl -sf --noproxy '*' "http://127.0.0.1:3397/is/$1"; }
asked() { [[ "$(curl -sf --noproxy '*' http://127.0.0.1:3397/asked)" != 0 ]]; }
# the server answers before there is a window
close() { until_ "there is no window to close" "$AX" close; until_ "closing leaves something running" gone; }
nothing_left() { [[ ! -e "$data/update/ready" && ! -e "$data/update/part" && ! -e /Applications/.Seedee.app.new ]]; }
github() { node scripts/try-update/server.mjs "$offers" & github=$!; until_ "the stand-in for GitHub" is ok; }
trap 'kill "${github:-}" 2>/dev/null || true' EXIT

gone || no "Seedee runs already"

# Nothing here may reach the services Seedee asks. This doesn’t rely on a script before it: their names lead nowhere,
# the server’s requests go to a proxy where nobody listens, and without both nothing is started.
sed -n '/^\$names/,/^)/p' .github/block-outside.ps1 | grep -oE "'[a-z0-9.-]+'" | tr -d "'" | awk '{ print "0.0.0.0 " $1; print ":: " $1 }' | sudo tee -a /etc/hosts >/dev/null
sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder || true
for name in music.youtube.com www.youtube.com i.ytimg.com ws.audioscrobbler.com api.listenbrainz.org; do
  node -e "require('dns').lookup('$name', { all: true }, (e, a) => process.exit(e || a.every((x) => ['0.0.0.0', '::'].includes(x.address)) ? 0 : 1))" || no "$name still leads somewhere"
done
for v in SEEDEE_DOWNLOADS=0 YTDLP_PATH=/nowhere NODE_USE_ENV_PROXY=1 HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 NO_PROXY=127.0.0.1,localhost; do
  launchctl setenv "${v%%=*}" "${v#*=}"; [[ "$(launchctl getenv "${v%%=*}")" == "${v#*=}" ]] || no "the environment is not what it has to be"
done
ok "the outside services can’t be reached from here"

# somebody new, with the old version
rm -rf "$app" "$data" ~/Library/WebKit/io.github.kcybe.seedee ~/Library/Caches/io.github.kcybe.seedee
tar -xzf "$before" -C /Applications; codesign --verify --deep --strict "$app"

# with nobody at the other end, and with lists that are no good: not a word
open "$app"; ax press "On this computer"; until_ "$old does not run" runs "$old"
node scripts/try-download/api.mjs first tones
sleep 70; says "is out" && no "it speaks of a new version without a network"
runs "$old" && ok "without a network it says nothing, and $old runs"
close
github
for bad in strange lying older; do
  is $bad; open "$app"; until_ "$old does not run" runs "$old"; until_ "it does not look for a new version ($bad)" asked; sleep 4
  says "is out" && no "it offers what is $bad"
  runs "$old" && nothing_left && ok "$bad: it says nothing, and $old runs"
  close
done

is ok; open "$app"; ax press "Seedee $new is out"; until_ "it does not say what is new" says "Something new to try."; shot update-1-out
is changed; ax press "Update now"; until_ "a changed file is taken" says "What came isn’t what Seedee signed"; ok "a changed file is thrown away"
is cut; ax press "Update now"; until_ "a cut-off one is taken" says "The download broke off"; ok "so is one that broke off"
is big; ax press "Update now"; until_ "one that is too big is taken" says "far too big"; ok "and one that is far too big"
shot update-2-wrong; runs "$old" && nothing_left || no "$old does not run any more, or something is left"
is ok; ax press "Update now"; until_ "the new version is not fetched" says "Seedee $new is ready"; ok "the new version is fetched"
runs "$old" || no "$old does not run any more"
shot update-3-ready
at=$SECONDS; ax press "Restart now"; until_ "$new does not open" runs "$new"; ok "$new is open $((SECONDS-at)) s after “Restart now”"
codesign --verify --deep --strict "$app" || no "the signature does not cover the new app"
[[ "$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")" == "$new" ]] || no "the app that is there is not $new"
sleep 3; nothing_left && ok "nothing is left over"
shot update-4-new
node scripts/try-download/api.mjs again tones
close
open "$app"; until_ "$new does not open again" runs "$new"; node scripts/try-download/api.mjs again tones; close
ok "and it opens again, with everything"

# a disk with room for one Seedee, and a folder that is somebody else’s
size=$(du -sm "$app" | cut -f1); hdiutil create -quiet -size $((size + size / 3 + 20))m -fs APFS -volname Small "$work/small.dmg"
hdiutil attach -quiet -nobrowse -mountpoint "$work/small" "$work/small.dmg"
mkdir "$work/locked"; tar -xzf "$before" -C "$work/locked"; chmod 555 "$work/locked"
node scripts/try-update/halfway.mjs "$before" "$after" "$offers" "$old" "$new" "$work/small" "$work/locked"
chmod 755 "$work/locked"; hdiutil detach -quiet -force "$work/small" || true
if grep -qE 'Sign in to confirm' "$data/home/server.log"; then no "the server reached YouTube"; fi
