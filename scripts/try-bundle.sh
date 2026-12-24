#!/bin/bash
# Unpacks the packed server somewhere empty and sees whether it can stand on its own feet:
# it starts, makes an account, takes in a song, plays the starter disc, and stops when the app lets go of it.
set -uo pipefail
cd "$(dirname "$0")/.."
name="seedee-server-$(node -p 'process.platform + "-" + process.arch')"; at="$(mktemp -d)"; port=5197; url="http://127.0.0.1:$port/api"
trap 'rm -rf "$at"' EXIT
mkdir "$at/p" && tar -xzf "dist/$name.tar.gz" -C "$at/p" && cd "$at/p" || exit 1
mkfifo "$at/app"
env -i HOME="$at" PATH=/usr/bin:/bin TMPDIR="$at" SEEDEE_HOME="$at/h" NODE_ENV=production SEEDEE_DOWNLOADS=0 PORT=$port SEEDEE_PARENT=app ./node bin/server.js < "$at/app" > "$at/log" 2>&1 & pid=$!
exec 7> "$at/app"
for i in $(seq 60); do curl -sf -o /dev/null "$url/server" && break; sleep .1; done
bad=0; is() { if [[ "$2" == "$3" ]]; then echo "ok   $1"; else echo "FAIL $1: $2, not $3"; bad=1; fi; }
is "starts" "$(curl -s -o /dev/null -w '%{http_code}' "$url/server")" 200
pass="$(curl -s -H 'content-type: application/json' -d '{"name":"A","email":"a@b.co","password":"password1"}' "$url/sign-up" | ./node -p 'JSON.parse(require("fs").readFileSync(0)).token')"
is "makes the first account" "$([[ ${#pass} -gt 20 ]] && echo yes)" yes
./node -e 'const b=Buffer.alloc(32044,128);b.write("RIFF",0);b.writeUInt32LE(32036,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(8,34);b.write("data",36);b.writeUInt32LE(32000,40);process.stdout.write(b)' > "$at/song.wav"
is "takes in a file" "$(curl -s -o /dev/null -w '%{http_code}' -H "authorization: Bearer $pass" -H 'content-type: application/octet-stream' --data-binary "@$at/song.wav" "$url/music?name=Artist/Album%20(2001)/01%20Song.wav")" 200
is "puts it in its place" "$(ls "$at/h/Music/Artist/Album (2001)")" "01 Song.wav"
is "refuses other host names" "$(curl -s -o /dev/null -w '%{http_code}' -H 'host: evil.example' "$url/server")" 403
[[ "${OFFLINE:-}" ]] || is "plays the starter disc" "$(curl -s -o /dev/null -w '%{http_code}' -H 'range: bytes=0-99' "$url/stream/NUnXxh5U25Y")" 206
exec 7>&-; for i in $(seq 30); do kill -0 $pid 2>/dev/null || break; sleep .1; done
is "stops with the app" "$(kill -0 $pid 2>/dev/null && echo running || echo stopped)" stopped
kill $pid 2>/dev/null; ((bad)) && grep -v '"level":30' "$at/log" | tail -20; exit $bad
