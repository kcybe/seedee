#!/bin/bash
# Tones to play, one in each of the formats songs come in, for the tries of try.yml. Needs ffmpeg.
# In stereo: WebKit on Linux goes down when a stereo song follows a mono one.
set -euo pipefail
mkdir -p "$1"; i=1
for tone in First:mp3:libmp3lame:440 Second:m4a:aac:554 Third:webm:libopus:659 Fourth:opus:libopus:784; do
  IFS=: read -r name kind codec hz <<< "$tone"
  ffmpeg -v error -y -f lavfi -i "sine=frequency=$hz:duration=90:sample_rate=48000" -ac 2 -c:a "$codec" \
    -metadata title="$name tone" -metadata artist="Seedee Check" -metadata album="Test tones" -metadata track=$i "$1/0$i $name tone.$kind"
  i=$((i+1))
done
