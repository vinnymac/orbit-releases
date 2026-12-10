# Install Orbit on Linux

Choose x64 for a 64-bit Intel or AMD system and ARM64 for a 64-bit Arm system. The native packages and portable archive require glibc 2.39 or newer. [Download the packages](https://orbit.vinnymac.dev/#downloads)

| Distribution | Download | Install the file you downloaded |
| --- | --- | --- |
| Ubuntu 24.04 or newer, Debian 13 or newer | Debian package | `sudo apt install ./orbit_<version>-1_<arch>.deb` |
| Fedora | RPM | `sudo dnf install ./orbit-<version>-1.<arch>.rpm` |
| Arch Linux and Arch Linux ARM | Pacman package | `sudo pacman -U ./orbit-<version>-1-<arch>.pkg.tar.zst` |
| Gentoo with glibc | Portage overlay | Extract the overlay and follow the steps below. |
| Alpine Edge | Signed APK | [Install the APK and its pinned Electron dependency](#alpine-edge). |
| Flatpak | Single-file bundle | [Install the runtime and bundle](../../README.md#linux-flatpak-beta). |
| Other glibc distributions | Portable archive | Extract the archive and run `./Orbit` from the extracted folder. |

The native packages add an Orbit launcher and register the `orbit://` handler. Install subsequent native package versions through the same package manager. The portable archive uses the host's GTK, NSS, ALSA, XKB, and Vulkan libraries.

## Gentoo

Extract the archive into `/var/db/repos` so it creates `/var/db/repos/orbit-overlay`. Register it with Portage in `/etc/portage/repos.conf/orbit.conf`.

```ini
[orbit]
location = /var/db/repos/orbit-overlay
masters = gentoo
auto-sync = no
```

The overlay contains a binary ebuild and hashes for both Orbit archives. Accept the `~amd64` or `~arm64` keyword for `net-im/orbit-bin` on your host and install it with `sudo emerge --ask net-im/orbit-bin`.

## Alpine Edge

Download the APK matching `uname -m` and the Orbit APK signing key from the same [signed release](https://github.com/vinnymac/orbit-releases/releases). Verify them against the release checksum manifest before installing the key. Run these commands as root from the download directory.

```sh
install -m 644 orbit-apk-v1.rsa.pub /etc/apk/keys/orbit-apk-v1.rsa.pub
grep -qxF '@testing https://dl-cdn.alpinelinux.org/alpine/edge/testing' /etc/apk/repositories ||
    printf '%s\n' '@testing https://dl-cdn.alpinelinux.org/alpine/edge/testing' >> /etc/apk/repositories
apk update
apk add 'electron@testing=42.11.18-r0' "./orbit-0.1.3-r0.$(uname -m).apk"
```

The APKs use Alpine Edge's Electron 42.11.18-r0. When Edge rotates that version out of its index, installation requires a compatible Orbit APK built against the newer Electron package or a snapshot of the tested signed dependencies.

## How the release is built

The private Orbit build or a trusted maintainer machine compiles the desktop application. Public Actions build the macOS DMGs and Windows Setup from the same signed portable inputs. The public draft receives the binaries intended for distribution and the signed checksum manifest. **Package Orbit releases** runs on GitHub-hosted runners when dispatched with the draft tag. It checks the signature and hashes before extracting the Linux inputs. Packaging jobs have read-only repository access. Separate jobs read the draft and attach the results. The publisher signs the complete checksum manifest before promoting the draft. The Alpine packages contain native musl helpers and are built on trusted machines. Their APK signatures and the APK public key are covered by the input manifest. The workflow’s optional publish input performs this step when the protected `release-signing` environment has an `ORBIT_UPDATE_SIGNING_KEY`. The private build can dispatch packaging after signing the draft. A maintainer can also dispatch it directly after uploading local builds.

If moving compilation to this repository, use a GitHub App installed only on the private source repository with **Contents: read**. Mint a short-lived installation token inside an environment restricted to the trusted workflow branch. Check out the approved private commit with credential persistence disabled. Watch for private source appearing in public logs, uploaded artifacts, caches, and debug output. Keep the release-signing key in a separate protected environment and provide it only to the manifest-signing job. Fork workflows do not participate in the release.

Flatpak bundles use the supplied Freedesktop runtime and launch through X11 or XWayland. Orbit’s portable updater is disabled inside Flatpak. Install the next signed bundle through Flatpak to upgrade.
