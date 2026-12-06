"""Stage immutable Worker assets from a prepared Orbit disk and native archive."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
import json
import shutil


def stage(source, blocks):
    chunk_size = (8 if source.name.endswith(".tar.gz") else 4) * 1024 * 1024
    chunks = []
    zeros = bytes(chunk_size)
    digest = sha256()
    with source.open("rb") as stream:
        for block in iter(lambda: stream.read(chunk_size), b""):
            digest.update(block)
            if block == zeros[:len(block)]:
                chunks.append(None)
                continue
            key = sha256(block).hexdigest()
            path = blocks / f"{key}.bin"
            if not path.exists():
                path.write_bytes(block)
            chunks.append(key)
    return dict(size=source.stat().st_size, sha256=digest.hexdigest(), chunkSize=chunk_size, chunks=chunks)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("debian", type=Path)
    parser.add_argument("orbit_disk", type=Path)
    parser.add_argument("archive", type=Path)
    parser.add_argument("node_modules", type=Path)
    args = parser.parse_args()
    root = Path(__file__).resolve().parent.parent / ".unkernel-runtime"
    assets = root / "assets"
    blocks = assets / "blocks"
    blocks.mkdir(parents=True, exist_ok=True)
    for package, directory in [("unkernel", "sdk"), ("wland", "wland")]:
        sdk = args.node_modules / package
        shutil.copytree(sdk / "dist", assets / directory, dirs_exist_ok=True)
        for notice in ("LICENSE", "LICENSE-MIT", "LICENSE-MPL", "THIRD-PARTY.md"):
            if (sdk / notice).is_file():
                shutil.copyfile(sdk / notice, assets / directory / notice)
    inputs = {
        "debian.erofs": args.debian,
        "orbit.ext4": args.orbit_disk,
        "Orbit-Linux-arm64.tar.gz": args.archive,
    }
    manifest = {name: stage(path, blocks) for name, path in inputs.items()}
    pending_manifest = root / "manifest.pending.json"
    pending_manifest.write_text(json.dumps(manifest))
    pending_manifest.replace(root / "manifest.json")
    present = {key for entry in manifest.values() for key in entry["chunks"] if key}
    for block in blocks.glob("*.bin"):
        if block.stem not in present:
            block.unlink()
    (assets / "SHA256SUMS").write_text(
        "".join(f"{entry['sha256']}  {name}\n" for name, entry in manifest.items())
    )


if __name__ == "__main__":
    main()
