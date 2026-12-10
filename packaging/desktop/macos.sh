#!/usr/bin/env bash
set -euo pipefail

tag=$1
arch=$2
input=$(cd "$3" && pwd -P)
mkdir -p "$4"
output=$(cd "$4" && pwd -P)
cd "$(dirname "$0")"
case "$arch" in
  arm64) mach=arm64 ;;
  x64) mach=x86_64 ;;
  *) exit 2 ;;
esac
archive="Orbit-macOS-$arch.zip"
node ../linux/verify-inputs.cjs "$tag" "$input" "$archive"
work=$(mktemp -d)
mounted=
cleanup() {
  if [[ -n "$mounted" ]]; then hdiutil detach "$mounted" -quiet || return; fi
  rm -rf "$work"
}
trap cleanup EXIT
ditto -x -k "$input/$archive" "$work/input"
app="$work/input/Orbit.app"
test "$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")" = "${tag#v}"
lipo "$app/Contents/MacOS/Orbit" -verify_arch "$mach"
dmg="$work/Orbit-macOS-$arch.dmg"
dmgbuild -s dmg-settings.py -D "app=$app" -D "background=$PWD/dmg-background.png" 'Install Orbit' "$dmg"
hdiutil verify "$dmg" -quiet
mkdir "$work/mounted"
hdiutil attach "$dmg" -nobrowse -readonly -mountpoint "$work/mounted" -quiet
mounted="$work/mounted"
test "$(readlink "$mounted/Applications")" = /Applications
python3 - "$mounted/.DS_Store" <<'PY'
import sys
from ds_store import DSStore

with DSStore.open(sys.argv[1], "r") as store:
    assert store["Orbit.app"]["Iloc"] == (173, 181)
    assert store["Applications"]["Iloc"] == (485, 181)
PY
mkdir "$work/Applications"
ditto "$mounted/Orbit.app" "$work/Applications/Orbit.app"
codesign --verify --deep --strict "$work/Applications/Orbit.app"
cmp "$app/Contents/Resources/app.asar" "$work/Applications/Orbit.app/Contents/Resources/app.asar"
cmp "$app/Contents/MacOS/Orbit" "$work/Applications/Orbit.app/Contents/MacOS/Orbit"
mv "$dmg" "$output/"
