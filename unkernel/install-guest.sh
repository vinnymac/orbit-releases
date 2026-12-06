#!/bin/sh
set -eu
sudo apt-get -o Acquire::Retries=2 update
sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
  libgtk-3-0t64 libnss3 libasound2t64 libgbm1 libxss1 libxkbcommon0 libxtst6 \
  libdrm2 libxdamage1 libxfixes3 libxcomposite1 libxrandr2 libcups2t64 libx11-xcb1 \
  fonts-liberation dbus-daemon libvulkan1 xwayland
sudo apt-get clean
sudo find /var/lib/apt/lists -maxdepth 1 -type f -delete
echo DEBIAN_READY
if [ ! -f /payload/Orbit-Linux-arm64.tar.gz ]; then
  echo 'No Orbit archive provided. Shutting down with just the Debian dependencies.'
  sudo poweroff
  exit
fi
sudo tar --no-same-owner -xzf /payload/Orbit-Linux-arm64.tar.gz -C /opt
sudo chmod 755 /opt/Orbit-linux-arm64
test -x /opt/Orbit-linux-arm64/Orbit
echo ORBIT_INSTALLED
sudo poweroff
