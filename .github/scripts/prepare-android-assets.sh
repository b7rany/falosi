#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ICON="$ROOT/client/public/app-assets/app-icon.png"
SPLASH="$ROOT/client/public/app-assets/splash-screen.png"
RES="$ROOT/android/app/src/main/res"

[[ -s "$ICON" ]] || { echo "Missing app icon: $ICON"; exit 1; }
[[ -s "$SPLASH" ]] || { echo "Missing splash image: $SPLASH"; exit 1; }
command -v convert >/dev/null 2>&1 || { echo "ImageMagick (convert) is required"; exit 1; }

# Standard launcher icons for older Android launchers.
for entry in "mdpi:48" "hdpi:72" "xhdpi:96" "xxhdpi:144" "xxxhdpi:192"; do
  density="${entry%%:*}"
  size="${entry##*:}"
  dir="$RES/mipmap-$density"
  mkdir -p "$dir"
  convert "$ICON" -auto-orient -resize "${size}x${size}^" -gravity center -extent "${size}x${size}" "$dir/ic_launcher.png"
  convert "$ICON" -auto-orient -resize "${size}x${size}^" -gravity center -extent "${size}x${size}" "$dir/ic_launcher_round.png"
done

# Adaptive icon foregrounds: keep the artwork inside Android's central safe zone.
for entry in "mdpi:108:72" "hdpi:162:108" "xhdpi:216:144" "xxhdpi:324:216" "xxxhdpi:432:288"; do
  density="$(echo "$entry" | cut -d: -f1)"
  canvas="$(echo "$entry" | cut -d: -f2)"
  safe="$(echo "$entry" | cut -d: -f3)"
  dir="$RES/mipmap-$density"
  convert "$ICON" -auto-orient -resize "${safe}x${safe}" -gravity center -background none -extent "${canvas}x${canvas}" "$dir/ic_launcher_foreground.png"
done

# Generate density-specific portrait and landscape launch backgrounds.
for entry in "mdpi:320:480" "hdpi:480:800" "xhdpi:720:1280" "xxhdpi:1080:1920" "xxxhdpi:1440:2560"; do
  density="$(echo "$entry" | cut -d: -f1)"
  width="$(echo "$entry" | cut -d: -f2)"
  height="$(echo "$entry" | cut -d: -f3)"
  dir="$RES/drawable-port-$density"
  mkdir -p "$dir"
  convert "$SPLASH" -auto-orient -resize "${width}x${height}^" -gravity center -extent "${width}x${height}" "$dir/splash.png"
done

for entry in "mdpi:480:320" "hdpi:800:480" "xhdpi:1280:720" "xxhdpi:1920:1080" "xxxhdpi:2560:1440"; do
  density="$(echo "$entry" | cut -d: -f1)"
  width="$(echo "$entry" | cut -d: -f2)"
  height="$(echo "$entry" | cut -d: -f3)"
  dir="$RES/drawable-land-$density"
  mkdir -p "$dir"
  convert "$SPLASH" -auto-orient -resize "${width}x${height}^" -gravity center -extent "${width}x${height}" "$dir/splash.png"
done

convert "$SPLASH" -auto-orient -resize "1080x1920^" -gravity center -extent "1080x1920" "$RES/drawable/splash.png"

echo "Android launcher and splash assets generated from client/public/app-assets."
