#!/bin/bash
# The Mac download, as somebody gets it: marked as downloaded, opened from its disk image and dragged to Applications.
# Apple has no WebDriver for its web view, so the window is used through accessibility (mac.swift). For try.yml.
set -euo pipefail
cd "$(dirname "$0")/../.."
dmg="$(ls download/*.dmg)"; work="$(mktemp -d)"; app=/Applications/Seedee.app
data="$HOME/Library/Application Support/io.github.kcybe.seedee"
mkdir -p shots
ok() { echo "ok   $1"; }
no() { echo "FAIL $1"; screencapture -x shots/failed.png || true; ps -Ao pcpu,rss,comm -r | head -8 || true; "$work/ax" text | head -200 || true; tail -20 "$data/home/server.log" 2>/dev/null || true; exit 1; }
shot() { screencapture -x "shots/$1.png" || echo "(no picture of the screen: $1)"; }
# generous: the Intel runner has no graphics card to draw the room with
until_() { local what="$1" end=$((SECONDS+300)); shift; while ((SECONDS < end)); do if "$@"; then return 0; fi; sleep .5; done; no "$what"; }
# that a page is there says nothing of the picture behind it: on GitHub's macOS 26 none that WebGL draws gets to the screen
drawn() { "$work/ax" drawn "shots/$1.png" || no "nothing is drawn in $1"; }
says() { "$work/ax" text | grep -qF -- "$1"; }
ax() { "$work/ax" "$@" || no "$1 ${2:-}"; }
gone() { ! pgrep -x seedee >/dev/null && ! pgrep -f 'bin/server\.js' >/dev/null; }

swiftc -O -o "$work/ax" scripts/try-download/mac.swift

echo "::group::As downloaded"
sw_vers
# what a browser leaves on what it downloads
xattr -w com.apple.quarantine "0083;$(printf %x "$(date +%s)");Safari;$(uuidgen)" "$dmg"
hdiutil attach "$dmg" -nobrowse -mountpoint "$work/dmg" >/dev/null
ls -l "$work/dmg"
ditto "$work/dmg/Seedee.app" "$app"
hdiutil detach "$work/dmg" >/dev/null
xattr -p com.apple.quarantine "$app" || no "the copy in Applications is not marked as downloaded"
codesign --verify --deep --strict --verbose=2 "$app" || no "the signature does not cover the app"
codesign --display --verbose=2 --entitlements - "$app" 2>&1
codesign --display --verbose=2 "$app" 2>&1 | grep -q 'Signature=adhoc' || no "it is not signed ad hoc"
ok "signed ad hoc, and whole"
spctl --assess --type execute -vv "$app" 2>&1 && no "Gatekeeper accepts it, so the steps in docs/install.md are wrong" || ok "Gatekeeper turns it down, as for any app that is not notarised"

# The first opening, with whatever macOS shows for it. `open` does not come back while the warning is up, and the
# app's process is there already, held: what shows that it did not run is that it started no server.
warning() { APP=com.apple.coreservices.uiagent "$work/ax" text 2>/dev/null; }
open "$app" & opener=$!
end=$((SECONDS+120)); until warning | grep -q Seedee || ((SECONDS > end)); do sleep .5; done
shot 1-first-open
echo "What the warning says:"; warning || true
warning | grep -q Seedee || echo "(the warning was not read: see the picture)"
pgrep -f 'bin/server\.js' >/dev/null && no "it ran without being asked about"
ok "macOS holds it back the first time"
APP=com.apple.coreservices.uiagent "$work/ax" press Done || echo "(the warning could not be answered)"
sleep 3
echo "Left of it after Done: $(pgrep -x seedee | wc -l | tr -d ' ') process(es)"
kill "$opener" 2>/dev/null || true; pkill -9 -x seedee || true
until_ "the held app does not go away" gone
open 'x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension'
sleep 8; shot 2-settings
echo "What System Settings says about it:"; APP=com.apple.systempreferences "$work/ax" text | grep -iE 'seedee|anyway|blocked' || echo "(nothing found)"
killall 'System Settings' 2>/dev/null || true
# Open Anyway wants a password, so what it does is done here instead: the mark goes
xattr -dr com.apple.quarantine "$app"
echo "::endgroup::"

# Nothing may be asked of outside services: the server's own requests go to a proxy where nobody listens.
for v in SEEDEE_DOWNLOADS=0 YTDLP_PATH=/nowhere NODE_USE_ENV_PROXY=1 HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 NO_PROXY=127.0.0.1,localhost; do launchctl setenv "${v%%=*}" "${v#*=}"; done
# the server's folder is named after the version and what is in it
packed() { local p; p="$(pgrep -f 'bin/server\.js')" && lsof -a -p "$p" -d cwd -Fn | grep -qE 'io\.github\.kcybe\.seedee/server/[0-9.]+-[0-9a-f]{12}$'; }

answers() { curl -sf --noproxy '*' http://127.0.0.1:5190/api/server >/dev/null; }
start() {
  open "$app"
  until_ "the app does not open" pgrep -x seedee
  [[ -z "${1:-}" ]] || ax press "$1"
  until_ "the server does not answer" answers
  packed && ok "the packed server runs" || no "the server that runs is not the one packed in the app"
}
# the server answers before there is a window
close() { until_ "there is no window to close" "$work/ax" close; until_ "closing leaves something running" gone; ok "closing leaves nothing running"; }

# GitHub’s Intel Macs are virtual machines whose graphics give a web view no usable WebGL, and the room is drawn with
# it: there the window says so and nothing plays. That it does, and what is behind the window, can still be tried.
drawn=0; "$work/ax" webgl || drawn=$?
((drawn == 0)) || [[ $drawn == 3 && "$(uname -m)" == x86_64 ]] || no "this web view cannot draw (webgl: $drawn)"

if ((drawn == 0)); then
start "On this computer"
until_ "the room does not show" says Collection
sleep 8; shot 3-room; drawn 3-room
ok "the player is to be seen"
ax press "Sign in"
sleep 1; says "Create an account" || no "there is no way to an account"
"$work/ax" text | grep -qxF Name || "$work/ax" press "Create an account"
ax type Name Ada
ax type Email ada@example.com
ax type Password "a tone for testing"
ax press "Create account"
until_ "no account is made" says "Your account, Ada"
ok "an account is made"
ax press Collection
ax press "Add your music"
# the file panel of macOS: to the first tone, which puts it inside the folder (going to the folder only marks it in the
# one above), everything there, open
step() { sleep 2; shot "$1"; }
step 4a-panel
tones=("$PWD"/tones/*)
ax keys cmd+shift+g; sleep 1; ax keys "${tones[0]}"; step 4b-go-to
ax keys return; step 4c-folder
ax keys cmd+a; step 4d-chosen
ax keys return
until_ "the files are not added" says "Test tones"
ok "own files are added"
shot 4-collection
ax press "Test tones"
ax press "Play disc"
now() { "$work/ax" text | grep -xE '0:[0-9]{2}' | head -1; }
plays() { says "$1" && local a b && a="$(now)" && sleep 2 && b="$(now)" && [[ -n "$a" && "$a" != "$b" ]]; }
n=1
for song in "First tone" "Second tone" "Third tone" "Fourth tone"; do
  ((n == 1)) || ax press "Next track"
  until_ "$song does not play" plays "$song"
  ok "$song plays (the time goes on)"
  shot "5-playing-$n"; n=$((n+1))
done

# one's own room: in through the small one beside the name, a sofa more in it, and out again. The way in is filmed.
into() {
  ax press "Your account, Ada"
  ax press Profile
  until_ "the profile does not show" says "Who can see your profile"
  sleep 5; shot "$1-profile"
  screencapture -v -V 6 "shots/$1-way.mov" & film=$!; sleep 2
  ax press "Your room"
  until_ "the room does not open" says Decorate
  sleep 5; kill -INT $film 2>/dev/null || true; wait $film || echo "(no film of the way in)"
  shot "$1-room"; drawn "$1-room"
  ax press Decorate
}
sofa() { (($("$work/ax" text | grep -c Chesterfield) > 1)); } # once is the one there is to add
ax press "All discs"
into 6
ax press Chesterfield
until_ "there is no sofa" sofa
sleep 2; shot 6-sofa
ax press Done
until_ "the decorating does not end" says Decorate
sleep 2; shot 6-done
ax press Back
until_ "the profile does not come back" says "Who can see your profile"
sleep 3; shot 6-back
ok "the room has a sofa more, and one comes back out"
close

start
until_ "it does not open again" says "Your account, Ada"
ok "the account is still signed in"
ax press Collection
until_ "the disc is gone" says "Test tones"
ok "the disc is still on the shelf"
shot 7-again
into 7
ax press "In this room" # there each thing is called by its colour too
kept() { "$work/ax" text | grep -q '^Chesterfield, '; }
until_ "the sofa is gone" kept
sleep 2; shot 7-sofa
ok "the sofa is still in the room"
close
else
echo "::warning title=Window not tried::The web view on this runner has no usable WebGL, so the room cannot be drawn here. The app, the server packed in it and its files are tried, and that the window says so; the room is not."
start "On this computer"
until_ "the window does not say why there is no player" says "Seedee can’t draw its player here"
ok "the window says that it cannot draw"
shot 3-window
node scripts/try-download/api.mjs first tones
close

start
node scripts/try-download/api.mjs again tones
close
fi

echo "::group::Inside the app"
plutil -p "$app/Contents/Info.plist"
node scripts/try-download/inside.mjs "$app" seedee
unpacked="$(ls -d "$data"/server/*/)"
echo "Marked as downloaded among the unpacked server’s files: $(xattr -r "$unpacked" 2>/dev/null | grep -c com.apple.quarantine || true)"
codesign --display --verbose=2 "$unpacked/node" 2>&1 | grep -E 'Authority|flags|TeamIdentifier' || true
echo "Refused on the way out: $(grep -c ECONNREFUSED "$data/home/server.log" || true)"
echo "::endgroup::"
ls -l download
