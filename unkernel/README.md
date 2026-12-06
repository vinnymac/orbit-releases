# Orbit on Unkernel preview

The downloads Worker serves the unlisted preview at `/unkernel/`. The separate
`orbit-unkernel-runtime` Worker serves the pinned SDK, Debian and Orbit disk
images, and the downloadable native Linux arm64 archive. A normal deployment
of the downloads site can reuse the runtime Worker.

The browser runs Orbit's standard Linux arm64 archive using Unkernel's Debian
guest and wland. The guest uses a per-tab writable overlay. Launching offline
does not open a Wisp connection. For a call, enter a trusted Wisp gateway and
use the usual Orbit launcher to open the room invite. The supplied loopback relay
permits TCP to the exact endpoints you provide, so list the room HTTPS endpoint
and any external TURN-over-TCP endpoints the room uses. For Orbit's HTTPS media
bridge, the room HTTPS endpoint carries signaling and media. No room credentials
are needed by this page or by either Worker.

Install the pinned JavaScript packages with `npm ci --prefix unkernel`. The
Unkernel release is `v0.3.0-261202-b033dc7` and its Debian image SHA-256 is
`3287d779063081d036e1e616ef0b41c601736ad46ad778ad048644a26eaa7450`.
Obtain the image from the [Unkernel release](https://github.com/pithings/unkernel/releases/tag/v0.3.0-261202-b033dc7).
Unkernel and wland source are available from their respective upstream
repositories. Debian package source is available from Debian's package archive.

Place the verified Linux arm64 archive, named `Orbit-Linux-arm64.tar.gz`,
and `install-guest.sh` in a dedicated payload directory. Boot the pinned image
with the pinned `unkernel` CLI:

```sh
node --experimental-wasm-jspi unkernel/node_modules/unkernel/dist/cli.mjs \
  --distro /absolute/work/debian.erofs --mem 1024 --data /absolute/work/orbit.ext4 \
  --mount /absolute/work/payload:/payload:ro --input-delay 2 --timeout 480 \
  --input "$(printf 'sh /payload/install-guest.sh\n ')"
```

Use a fresh data disk and wait for `ORBIT_INSTALLED` and a clean shutdown.
The ext4 disk can be shrunk with `e2fsck -f` and `resize2fs -M` on Linux.
Stage the assets and deploy the runtime Worker before the site Worker:

```sh
python3 unkernel/stage-runtime.py /absolute/work/debian.erofs \
  /absolute/work/orbit.ext4 /absolute/work/payload/Orbit-Linux-arm64.tar.gz unkernel/node_modules
npx wrangler@4.171.0 deploy --config unkernel/wrangler.jsonc
npx wrangler@4.171.0 deploy
```
