# Orbit

Private team calls on your LAN or VPN. Host a Hangar, send the invite, and join from Orbit or a browser.

## Downloads

[Download Orbit v0.1.5 beta](https://orbit.vinnymac.dev/) or read the [release notes](https://github.com/vinnymac/orbit-releases/releases/tag/v0.1.5).

- **macOS**. Choose the Apple silicon or Intel DMG. Open it and drag Orbit to Applications.
- **Windows x64**. Run Orbit Setup. It installs for your Windows account and adds a Start menu shortcut and an uninstall entry.
- **Linux** · Choose a Debian/Ubuntu, Fedora, Arch, Gentoo, Alpine Edge, or Flatpak package. A portable archive is available for glibc distributions. [Install commands and requirements](packaging/linux/README.md)

## Linux Flatpak beta

The Linux packaging workflow builds a single-file bundle on each native architecture. It verifies the portable archive against the signed release manifest, packages it with the pinned Electron2 BaseApp and Zypak, and stages both bundle digests for the final signed manifest. The beta uses X11 or XWayland, PulseAudio or PipeWire-Pulse for audio, device access for cameras and graphics, and network access for calls and hosting.

For a release that includes Flatpak bundles, download the one matching `uname -m`. From the download directory, install the runtime and bundle for your user. To upgrade, install the newer bundle the same way.

```sh
version=0.1.5
flatpak --user remote-add --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
flatpak --user install flathub org.freedesktop.Platform//26.08
flatpak --user install --bundle "Orbit-$version-$(uname -m).flatpak"
flatpak run dev.vinnymac.orbit
```

To smoke-test the installed bundle, quit any running Orbit instance, then run the following commands. The geometry check prints native window bounds. The launcher uses synthetic audio and video inputs. Host a test Hangar, enable the camera and microphone, and join from a second test peer to check media in both directions.

```sh
flatpak --user info --show-permissions dev.vinnymac.orbit
flatpak run --command=/app/opt/orbit/resources/native/orbit-native dev.vinnymac.orbit \
  --floating-bounds 0 0 1280 800
flatpak run dev.vinnymac.orbit --use-fake-device-for-media-stream --use-fake-ui-for-media-stream
```
