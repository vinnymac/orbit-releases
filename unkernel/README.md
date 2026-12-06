# Orbit on Unkernel preview

The downloads Worker serves the unlisted preview at `/unkernel/`. The separate
`orbit-unkernel-runtime` Worker serves the pinned SDK, Debian and Orbit disk
images, and the downloadable native Linux arm64 archive. A normal deployment
of the downloads site can reuse the runtime Worker.

The browser runs Orbit's standard Linux arm64 archive using Unkernel's Debian
guest and wland. The guest uses a per-tab writable overlay. The default gateway
at `/unkernel/wisp` connects to Fly and accepts TLS streams for
`meet.vinnymac.dev:443` (signaling) and `orbit-turn.vinnymac.dev:443` (coturn).
The downloads Worker authenticates to Fly using its `FLY_WISP_PASSWORD` secret.
Set that secret with `npx wrangler@4.171.0 secret put FLY_WISP_PASSWORD` before
deploying the default gateway. The preview also accepts a custom gateway in
Advanced, which offers a separate offline launch. Paste a room invite in the
guest launcher after Orbit opens. The loopback relay
permits TCP to the exact endpoints you provide, so list the room HTTPS endpoint
and any external TURN-over-TCP endpoints the room uses. For Orbit's HTTPS media
bridge, the room HTTPS endpoint carries signaling and media. The room host
issues TURN credentials after admitting each participant.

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
