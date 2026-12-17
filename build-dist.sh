#!/bin/sh
set -eu
cd "$(dirname "$0")"
version=$(python3 tools/version.py)

# A classic bundled script also runs when index.html is opened from disk.
# Everything of the build lives in one folder named after the world.
mkdir -p dist
stage=$(mktemp -d dist/.build.XXXXXXXX)
trap 'rm -r "$stage"' EXIT
out="$stage/sierra roja"
mkdir -p "$out/assets"
if [ -n "${ESBUILD_BIN:-}" ]; then
  set -- "$ESBUILD_BIN"
else
  set -- npm exec --yes --package=esbuild@0.25.12 -- esbuild
fi
"$@" src/main.js src/fahrzeug.js style.css \
  --bundle --format=iife --minify --target=es2022 --entry-names='[name]' --outdir="$out/assets"
sed -e 's|href="style.css"|href="assets/style.css"|' \
    -e '/data-offline-entry/d' \
    -e 's|type="module" src="src/main.js"|defer src="assets/main.js"|' \
    -e 's|href="src/fahrzeug.html"|href="assets/fahrzeug.html"|' \
    -e "s|data-program-version>…|data-program-version>v$version|" \
    index.html > "$out/index.html"
sed -e 's|type="module" src="fahrzeug.js"|defer src="fahrzeug.js"|' \
    -e '/data-offline-entry/d' \
    -e "s|data-program-version>…|data-program-version>v$version|" \
    src/fahrzeug.html > "$out/assets/fahrzeug.html"
# Publish only the files from this build. Keep the last working build
# in place until the bundle and both entry points are ready.
if [ -d 'dist/sierra roja' ]; then
  mv 'dist/sierra roja' "$stage/previous"
fi
mv "$out" dist/
printf 'Splatdrive v%s\n' "$version"
