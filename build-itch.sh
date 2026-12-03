#!/usr/bin/env bash
# Builds the itch.io upload: only the files the game needs, index.html at the zip root.
# Usage: ./build-itch.sh   ->  ../wild-fury-itch.zip
set -euo pipefail
cd "$(dirname "$0")"
OUT="../wild-fury-itch.zip"
rm -f "$OUT"
zip -qr "$OUT" index.html style.css manifest.webmanifest sw.js LICENSE js icons -x "*.DS_Store"
echo "Built $(cd .. && pwd)/wild-fury-itch.zip"
unzip -l "$OUT" | tail -1
