#!/bin/bash
# Seedee updating itself on Linux, with no network but a stand-in for GitHub inside: the AppImage through its window
# and then through everything that could break it halfway, and what the .deb says instead. After
# scripts/try-download/linux.sh, on the same runner, whose images and driver it uses.
#   linux.sh <folder of the old downloads> <folder of the new> <offers> <old version> <new version>
set -euo pipefail
cd "$(dirname "$0")/../.."
before="$(realpath "$1")" after="$(realpath "$2")" old="$4" new="$5"; mkdir -p shots
# laid out as the offers know it: they say where the files are from where they are themselves
all="$(mktemp -d)"; cp -r scripts tones "$all/"; cp "$(command -v node)" "${RUNNER_TEMP:-/tmp}/driver/bin/tauri-driver" "$all/"
cp -r "$3" "$all/offers"; mkdir "$all/old"; cp "$before"/*.{deb,AppImage} "$all/old/"; mkdir "$all/new"; cp "$after"/*.{deb,AppImage} "$all/new/"
sed -i "s|\"[^\"]*/\(Seedee-[^\"/]*\)\"|\"../new/\1\"|g" "$all/offers/files.json"
cat > "$all/session.sh" <<'SESSION'
set -e
export SEEDEE_DOWNLOADS=0 YTDLP_PATH=/nowhere DISPLAY=:99 SPEAKERS=speakers.monitor PATH="/all:$PATH"
[[ -e /tmp/.X11-unix/X99 ]] || { Xvfb :99 -screen 0 1400x900x24 >/tmp/x.log 2>&1 & sleep 1; }
openbox >/tmp/wm.log 2>&1 &
pulseaudio --start --exit-idle-time=-1
pactl list short sinks | grep -q speakers || pactl load-module module-null-sink sink_name=speakers >/dev/null # the second time it is there
pactl set-default-sink speakers
/all/tauri-driver --native-driver /usr/bin/WebKitWebDriver >/tmp/driver.log 2>&1 &
sleep 2
cd /all/scripts/try-update
bash -e -c "$1" || { grep -vi mesa /tmp/driver.log | tail -30; exit 1; }
SESSION
chmod -R a+rX "$all"

# in_ <image> <name> <as ada> [<as root> <as ada>]
in_() {
  echo "::group::$2"
  docker run --rm --network none --device /dev/fuse --cap-add SYS_ADMIN --security-opt apparmor:unconfined --shm-size 1g --tmpfs /small:exec,size=$(($(stat -c %s "$all"/old/*.AppImage) * 3 / 2)),mode=1777 \
    --volume "$all:/all:ro" --volume "$PWD/shots:/screens" "$1" bash -c '
      mkdir /shots && chown ada /shots; code=0
      as_ada() { su ada -c "cd ~ && dbus-run-session -- bash /all/session.sh $(printf %q "$1")"; }
      as_ada "$2" || code=$?
      if ((code == 0)) && [[ -n "${3:-}" ]]; then bash -e -c "$3" && as_ada "$4" || code=$?; fi
      for f in /shots/*.png; do [[ ! -e "$f" ]] || cp "$f" "/screens/$1-$(basename "$f")"; done
      exit $code' _ "$2" "${@:3}"
  echo "::endgroup::"
  echo "ok   $2"
}
a="\$HOME/Apps/Seedee player.AppImage" was="/all/old/Seedee-$old-linux-x64.AppImage" is="/all/new/Seedee-$new-linux-x64.AppImage"
walk="mkdir \$HOME/Apps; install -m 755 $was \"$a\"; node walk.mjs \"$a\" /all/tones /all/offers /shots $old $new"
in_ seedee-appimage-22.04 AppImage-22.04 "$walk; mkdir \$HOME/locked; install -m 755 $was \"\$HOME/locked/Seedee player.AppImage\"; chmod 555 \$HOME/locked; node halfway.mjs $was $is /all/offers $old $new /small \$HOME/locked"
in_ seedee-appimage-24.04 AppImage-24.04 "$walk"

docker build --quiet --tag seedee-old-deb --file - "$all/old" <<IMAGE
FROM seedee-deb-24.04
COPY Seedee-$old-linux-x64.deb /tmp/
RUN apt-get install -y --allow-downgrades /tmp/Seedee-$old-linux-x64.deb
IMAGE
in_ seedee-old-deb deb "node deb.mjs before /usr/bin/seedee /all/tones /shots $old $new /all/offers" \
  "cd /all/new; apt-get install -y ./Seedee-$new-linux-x64.deb" "node deb.mjs after /usr/bin/seedee /all/tones /shots $old $new"
