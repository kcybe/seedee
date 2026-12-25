#!/bin/bash
# Tones to play, one in each of the formats songs come in, for the tries of try.yml. Needs ffmpeg.
# In stereo, as songs are. The first has a cover inside, which the server makes smaller for the disc of them all.
set -euo pipefail
mkdir -p "$1"; i=1
cover="$(mktemp -d)/cover.png"; ffmpeg -v error -f lavfi -i color=teal:size=900x900 -frames:v 1 "$cover"
for tone in First:mp3:libmp3lame:440 Second:m4a:aac:554 Third:webm:libopus:659 Fourth:opus:libopus:784; do
  IFS=: read -r name kind codec hz <<< "$tone"
  picture=(); ((i > 1)) || picture=(-i "$cover" -map 0 -map 1 -c:v copy -disposition:v attached_pic)
  ffmpeg -v error -y -f lavfi -i "sine=frequency=$hz:duration=90:sample_rate=48000" ${picture[@]+"${picture[@]}"} -ac 2 -c:a "$codec" \
    -metadata title="$name tone" -metadata artist="Seedee Check" -metadata album="Test tones" -metadata track=$i "$1/0$i $name tone.$kind"
  i=$((i+1))
done
