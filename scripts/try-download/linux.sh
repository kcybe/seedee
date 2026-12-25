#!/bin/bash
# The Linux downloads in a clean Ubuntu, the oldest they are meant for and a newer one: installed as somebody would,
# by somebody who isn't root, then used through the real window with no network at all. For the runners of try.yml.
set -euo pipefail
cd "$(dirname "$0")/../.."
work="$(mktemp -d)" driver="${RUNNER_TEMP:-/tmp}/driver"; mkdir -p shots
cargo install tauri-driver --locked --quiet --root "$driver" # scripts/try-update/linux.sh uses it as well
cp -r tones "$work/"
cp download/*.deb "$work/seedee.deb"; cp download/*.AppImage "$work/Seedee.AppImage"
cp "$(command -v node)" "$driver/bin/tauri-driver" scripts/try-download/{drive,window}.mjs "$work/"

# Inside the container: a screen, a window manager, a sound server whose speakers can be listened to, and the driver.
cat > "$work/session.sh" <<'SESSION'
set -e
export SEEDEE_DOWNLOADS=0 YTDLP_PATH=/nowhere DISPLAY=:99 SPEAKERS=speakers.monitor
Xvfb :99 -screen 0 1400x900x24 >/tmp/x.log 2>&1 &
sleep 1
openbox >/tmp/wm.log 2>&1 &
pulseaudio --start --exit-idle-time=-1
pactl load-module module-null-sink sink_name=speakers >/dev/null
pactl set-default-sink speakers
/work/tauri-driver --native-driver /usr/bin/WebKitWebDriver >/tmp/driver.log 2>&1 &
sleep 2
for run in first again; do /work/node /work/drive.mjs "$run" "$1" /work/tones /shots || { grep -vi mesa /tmp/driver.log | tail -30; exit 1; }; done
SESSION

tools="xvfb openbox wmctrl dbus-x11 pulseaudio pulseaudio-utils webkit2gtk-driver procps libgl1-mesa-dri tcpdump fuse3 ca-certificates" # the last two are on every Ubuntu desktop
chmod -R a+rX "$work" # mktemp's folder is the runner's alone, and ada has to read it
for ubuntu in 22.04 24.04; do
  for kind in deb AppImage; do
    echo "::group::$kind on Ubuntu $ubuntu"
    # the deb goes in first, so that what it forgets to ask for stays missing
    if [[ $kind == deb ]]; then package='COPY seedee.deb /tmp/
RUN apt-get install -y /tmp/seedee.deb'; app=/usr/bin/seedee; else package=""; app=/home/ada/Seedee.AppImage; fi
    image="seedee-${kind,,}-$ubuntu" # Docker takes no capitals
    docker build --quiet --tag "$image" --file - "$work" <<IMAGE
FROM ubuntu:$ubuntu
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update
$package
RUN apt-get install -y $tools
RUN useradd --create-home ada
IMAGE
    # An AppImage mounts itself, which a container has to be allowed to do.
    docker run --rm --network none --device /dev/fuse --cap-add SYS_ADMIN --security-opt apparmor:unconfined --shm-size 1g \
      --volume "$work:/work:ro" --volume "$PWD/shots:/screens" "$image" bash -c '
        mkdir /shots && chown ada /shots
        if [[ $1 == *.AppImage ]]; then install -o ada -m 755 /work/Seedee.AppImage "$1"; fi
        tcpdump -Z root -i lo -s 1500 -U -w /tmp/lo.pcap >/dev/null 2>&1 &
        su ada -c "cd ~ && dbus-run-session -- bash /work/session.sh $1"; code=$?
        # for a song that does not start: whether it was asked for, and what the server answered
        ((code == 0)) || tcpdump -r /tmp/lo.pcap -A -n 2>/dev/null | awk "/^[0-9][0-9]:/ { at = \$1; way = \$3 \" \" \$4 \" \" \$5; next } match(\$0, /(GET|POST) \/api\/[^ ?]+|HTTP\/1.1 [0-9]+|^[Rr]ange: [^ ]+|^[Cc]ontent-[Rr]ange: bytes [^ ]+/) { print at, way, substr(\$0, RSTART, RLENGTH) }" | tail -60
        for f in /shots/*.png; do cp "$f" "/screens/$2-$(basename "$f")"; done
        exit $code' _ "$app" "$kind-$ubuntu"
    echo "::endgroup::"
    echo "ok   the $kind works on Ubuntu $ubuntu"
  done
done

echo "::group::Inside the files"
dpkg-deb --field "$work/seedee.deb"
dpkg-deb --field "$work/seedee.deb" Depends | grep -q libayatana-appindicator3-1 || { echo "FAIL the deb does not ask for the tray’s library"; exit 1; }
dpkg-deb --extract "$work/seedee.deb" "$work/deb"
node scripts/try-download/inside.mjs "$work/deb" seedee
(cd "$work" && chmod +x Seedee.AppImage && ./Seedee.AppImage --appimage-extract >/dev/null)
node scripts/try-download/inside.mjs "$work/squashfs-root" seedee
# where Debian’s kind of package keeps a licence
for of in deb squashfs-root; do cmp LICENSE "$work/$of/usr/share/doc/seedee/copyright"; done
find "$work/squashfs-root/usr/lib" -name 'libayatana-appindicator3.so*' | grep -q . || { echo "FAIL the AppImage does not carry the tray’s library"; exit 1; }
echo "ok   the licence and the tray’s library are where they belong"
echo "Copyright files in the AppImage: $(find "$work/squashfs-root/usr/share/doc" -name copyright 2>/dev/null | wc -l)"
find "$work/squashfs-root/usr/lib" -name 'libgst*' -printf '%f\n' | grep -E 'libav|x264|x265|faad|mpg123' || true
du -sm "$work/squashfs-root"
find "$work/squashfs-root/usr/lib" -type f -size +3M -printf '%s %f\n' | sort -rn | head -25
echo "::endgroup::"
# the sources beside the AppImage: the ones its list names, each with its .dsc, and no others
listed="$(sed -n 's/^- \([^ ]*\) \([^ ]*\): .*/\1_\2/p' "$work/squashfs-root/usr/share/doc/seedee/system-libraries.txt" | sort)"
packed="$(tar -tf download/*-AppImage-sources.tar | sed -n 's|^\([^/]*\)/.*\.dsc$|\1|p' | sort)"
[[ -n "$listed" && "$listed" == "$packed" ]] || { echo "FAIL the sources beside the AppImage are not the ones its list names:"; printf '%s\n' "$listed" -- "$packed"; exit 1; }
echo "ok   the sources beside the AppImage are those of: ${packed//$'\n'/, }"
ls -l download
