#!/usr/bin/env bash
set -euo pipefail

tag=$1
architecture=$2
input=$(realpath "$3")
output=$(realpath -m "$4")
cd "$(dirname "$0")"
branch=26.08
id=dev.vinnymac.orbit
case "$architecture" in
  x64) flatpak_arch=x86_64; base_commit=b91eabd5bd9a7ac4f7684aeba9126ec381d8c87be64cb834b775ffc35915a541 ;;
  arm64) flatpak_arch=aarch64; base_commit=f48fa8a368ee1e9ee8c3f07573a07284283d325de44db98092044cf81f52fce5 ;;
  *) exit 2 ;;
esac
test "$(flatpak --default-arch)" = "$flatpak_arch"
archive=Orbit-Linux-$architecture.tar.gz
"${NODE:-node}" verify-inputs.cjs "$tag" "$input" "$archive"

base=org.electronjs.Electron2.BaseApp
base_ref="app/$base/$flatpak_arch/$branch"
flatpak --user remote-add --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
flatpak --user install -y --noninteractive --no-related flathub "org.freedesktop.Platform//$branch" "$base_ref"
flatpak --user update -y --noninteractive --no-related --commit="$base_commit" "$base_ref"
test "$(flatpak --user info --show-commit "$base_ref")" = "$base_commit"

mkdir -p "$output"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
stage=$work/build
flatpak build-init --arch="$flatpak_arch" --base="$base" \
  --base-version="$branch" "$stage" "$id" "org.freedesktop.Platform//$branch" "org.freedesktop.Platform//$branch" stable
sed -i "s|^sdk=org.freedesktop.Platform/|sdk=org.freedesktop.Sdk/|" "$stage/metadata"

payload="$stage/files/opt"
mkdir -p "$payload" "$stage/files/bin" "$stage/files/share/applications" \
  "$stage/files/share/icons/hicolor/512x512/apps"
python3 - "$input/$archive" "$payload" <<'PY'
import sys
import tarfile

with tarfile.open(sys.argv[1], "r:gz") as archive:
    archive.extractall(sys.argv[2], filter="data")
PY
mv "$payload/Orbit-linux-$architecture" "$payload/orbit"
test -x "$payload/orbit/Orbit"
test -f "$payload/orbit/resources/app.asar"
rm "$payload/orbit/chrome-sandbox"
cat > "$stage/files/bin/orbit" <<'SH'
#!/bin/sh
exec zypak-wrapper /app/opt/orbit/Orbit --ozone-platform=x11 "$@"
SH
chmod 755 "$stage/files/bin/orbit"
sed 's|^Exec=.*|Exec=orbit -- %u|' orbit.desktop \
  > "$stage/files/share/applications/$id.desktop"
install -m644 ../../docs/icons/orbit-512.png \
  "$stage/files/share/icons/hicolor/512x512/apps/$id.png"
flatpak build-finish --command=orbit --share=network --share=ipc \
  --socket=x11 --socket=pulseaudio --device=all "$stage"
flatpak build-export "$work/repo" "$stage" stable
flatpak build-bundle --arch="$flatpak_arch" --runtime-repo=https://dl.flathub.org/repo/flathub.flatpakrepo \
  "$work/repo" "$output/Orbit-${tag#v}-$flatpak_arch.flatpak" "$id" stable
stat -c '%s bytes %n' "$output/Orbit-${tag#v}-$flatpak_arch.flatpak"
