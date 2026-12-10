EAPI=8

DESCRIPTION="Host or join a private Orbit video call"
HOMEPAGE="https://orbit.vinnymac.dev/"
SRC_URI="
    amd64? ( https://github.com/vinnymac/orbit-releases/releases/download/v${PV}/Orbit-Linux-x64.tar.gz )
    arm64? ( https://github.com/vinnymac/orbit-releases/releases/download/v${PV}/Orbit-Linux-arm64.tar.gz )
"

LICENSE="all-rights-reserved"
SLOT="0"
KEYWORDS="~amd64 ~arm64"
RESTRICT="bindist mirror strip test"

RDEPEND="
    >=sys-libs/glibc-2.39
    x11-libs/gtk+:3
    x11-libs/libXScrnSaver
    x11-libs/libxkbcommon[X]
    dev-libs/nss
    media-libs/alsa-lib
    media-libs/mesa
    media-libs/vulkan-loader
"
QA_PREBUILT="opt/orbit/*"

src_unpack() {
    default
    case ${ARCH} in
        amd64) S="${WORKDIR}/Orbit-linux-x64" ;;
        arm64) S="${WORKDIR}/Orbit-linux-arm64" ;;
        *) die "Unsupported Orbit architecture: ${ARCH}" ;;
    esac
}

src_install() {
    dodir /opt/orbit
    cp -pR . "${ED}/opt/orbit" || die
    insinto /opt/orbit/resources
    doins "${FILESDIR}/managed-install"
    dosym ../../opt/orbit/Orbit /usr/bin/orbit

    insinto /usr/share/applications
    newins "${FILESDIR}/orbit.desktop" dev.vinnymac.orbit.desktop
    insinto /usr/share/icons/hicolor/scalable/apps
    newins "${FILESDIR}/orbit.svg" dev.vinnymac.orbit.svg
}
