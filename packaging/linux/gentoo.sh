#!/usr/bin/env bash
set -euo pipefail
tag=$1
source=$(realpath "$2")
mkdir -p "$3"
output=$(realpath "$3")

cd "$(dirname "$0")"
inputs=(Orbit-Linux-x64.tar.gz Orbit-Linux-arm64.tar.gz)
node verify-inputs.cjs "$tag" "$source" "${inputs[@]}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
version=${tag#v}
overlay="$work/orbit-overlay"
recipe="$overlay/net-im/orbit-bin"
mkdir -p "$overlay/profiles" "$overlay/metadata" "$recipe/files"
printf 'orbit\n' > "$overlay/profiles/repo_name"
printf 'net-im\n' > "$overlay/profiles/categories"
printf 'masters = gentoo\nthin-manifests = true\n' > "$overlay/metadata/layout.conf"
install -m 644 orbit-bin.ebuild "$recipe/orbit-bin-$version.ebuild"
install -m 644 managed-install "$recipe/files/managed-install"
install -m 644 orbit.desktop "$recipe/files/orbit.desktop"
install -m 644 ../../docs/icon.svg "$recipe/files/orbit.svg"
bash -n "$recipe/orbit-bin-$version.ebuild"

python3 - "$source" "${inputs[@]}" > "$recipe/Manifest" <<'PY'
from hashlib import file_digest
from pathlib import Path
from sys import argv

for name in sorted(argv[2:]):
    path = Path(argv[1], name)
    with path.open("rb") as stream:
        blake = file_digest(stream, "blake2b").hexdigest()
    with path.open("rb") as stream:
        sha = file_digest(stream, "sha512").hexdigest()
    print(f"DIST {name} {path.stat().st_size} BLAKE2B {blake} SHA512 {sha}")
PY

tar -czf "$output/Orbit-Gentoo-$version.tar.gz" -C "$work" orbit-overlay
