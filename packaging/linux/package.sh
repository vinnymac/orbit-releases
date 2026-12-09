#!/usr/bin/env bash
set -euo pipefail

tag=$1
arch=$2
input=$(realpath "$3")
mkdir -p "$4"
output=$(realpath "$4")
case "$arch" in
  x64) platform_arch=amd64; distro_arch=x86_64 ;;
  arm64) platform_arch=arm64; distro_arch=aarch64 ;;
  *) exit 2 ;;
esac

cd "$(dirname "$0")"
archive="Orbit-Linux-$arch.tar.gz"
node verify-inputs.cjs "$tag" "$input" "$archive"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
python3 - "$input/$archive" "$work" <<'PY'
import sys
import tarfile

with tarfile.open(sys.argv[1], "r:gz") as archive:
    archive.extractall(sys.argv[2], filter="data")
PY
export ORBIT_ARCH=$platform_arch ORBIT_VERSION=${tag#v} ORBIT_PAYLOAD="$work/Orbit-linux-$arch/"
test -x "${ORBIT_PAYLOAD}Orbit"
test -f "${ORBIT_PAYLOAD}resources/app.asar"
python3 - "$work/nfpm.yaml" <<'PYTHON'
import os
import sys
from pathlib import Path
from string import Template

template = Template(Path("nfpm.yaml").read_text())
Path(sys.argv[1]).write_text(template.substitute(os.environ))
PYTHON
nfpm package -f "$work/nfpm.yaml" -p deb -t "$output/orbit_${ORBIT_VERSION}-1_$platform_arch.deb"
nfpm package -f "$work/nfpm.yaml" -p rpm -t "$output/orbit-$ORBIT_VERSION-1.$distro_arch.rpm"
nfpm package -f "$work/nfpm.yaml" -p archlinux -t "$output/orbit-$ORBIT_VERSION-1-$distro_arch.pkg.tar.zst"
