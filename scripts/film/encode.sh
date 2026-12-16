#!/usr/bin/env bash
# Assembles "The First Thread" and the box clip from rendered frames.
#
#   scripts/film/encode.sh <renders-dir> [master-dir]
#
# Film = macro film (168 frames) -> dissolve into the silk close to the lens ->
# the silk passes the camera over the finished hero photograph. It ends on the
# exact picture the page shows underneath, so removing the video is invisible.
#
# Short keyframe intervals on purpose: the page seeks these files to follow the
# visitor's scroll, and a long interval makes every seek decode from far away.
set -euo pipefail
R=$1; MASTER=${2:-}
OUT=public/atelier/film
mkdir -p "$OUT"

# film <frames> <silk frames> <hero still> <width> <height> <crf> <output> [extra ffmpeg args]
film() {
  local frames=$1 silk=$2 hero=$3 w=$4 h=$5 crf=$6 out=$7; shift 7
  # On the narrow frame the cloth is still leaving when the film ends, so its
  # last half second is carried on out of shot at the pace it already has.
  local carry="x=0:y=0"
  if [ "$w" -lt "$h" ]; then carry="x='if(gt(n,25),-W*pow((n-25)/7.5,1.7),0)':y='if(gt(n,25),-H*0.10*pow((n-25)/7.5,1.7),0)'"; fi
  ffmpeg -v error -y \
    -framerate 24 -i "$frames/%04d.png" \
    -framerate 24 -start_number 1 -i "$silk/%04d.png" \
    -loop 1 -framerate 24 -t 1.4167 -i "$hero" \
    -i "$R/thread.wav" \
    -filter_complex "
      [0:v]scale=$w:$h:flags=lanczos,setsar=1,format=yuv420p,settb=1/24[a];
      [2:v]scale=$w:$h:flags=lanczos,setsar=1[h];
      [1:v]scale=$w:$h:flags=lanczos,setsar=1[s];
      [h][s]overlay=$carry:shortest=1:format=auto,format=yuv420p,settb=1/24[b];
      [a][b]xfade=transition=fade:duration=0.33:offset=6.67[v]" \
    -map "[v]" -map 3:a -t 8.08 -r 24 \
    -c:v libx264 -preset slow -crf "$crf" -g 12 -keyint_min 12 -sc_threshold 0 -profile:v high -pix_fmt yuv420p \
    -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
    -c:a aac -b:a 96k -movflags +faststart "$@" "$out"
  echo "$out $(du -h "$out" | cut -f1)"
}

# box <frames> <width> <height> <output>
box() {
  ffmpeg -v error -y -framerate 24 -i "$1/%04d.png" -vf "scale=$2:$3:flags=lanczos,setsar=1" \
    -c:v libx264 -preset slow -crf 25 -g 4 -keyint_min 4 -sc_threshold 0 -pix_fmt yuv420p -an -movflags +faststart "$4"
  echo "$4 $(du -h "$4" | cut -f1)"
}

L=$R/filmLs; [ -f "$R/film4k/0167.png" ] && L=$R/film4k
if [ -f "$L/0167.png" ]; then
  film "$L" "$R/wipeLs" "$R/final/hero-L.png" 1600 900  29 "$OUT/first-thread-wide-1600.mp4"
  film "$L" "$R/wipeLs" "$R/final/hero-L.png" 1280 720  29 "$OUT/first-thread-wide-1280.mp4"
fi
film "$R/filmPs"    "$R/wipePs" "$R/final/hero-P.png" 720  1280 29 "$OUT/first-thread-tall-720.mp4"
[ -f "$R/boxL/0071.png" ] && box "$R/boxL" 1280 720 "$OUT/dstyle-box-wide.mp4"
[ -f "$R/boxP/0071.png" ] && box "$R/boxP" 720  900 "$OUT/dstyle-box-tall.mp4"

if [ -n "$MASTER" ] && [ -f "$R/film4k/0167.png" ]; then
  mkdir -p "$MASTER"
  film "$R/film4k" "$R/wipeLs" "$R/final/hero-L.png" 3840 2160 14 "$MASTER/first-thread-master-2160p.mp4"
fi
