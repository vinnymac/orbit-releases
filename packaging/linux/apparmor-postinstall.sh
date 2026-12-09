#!/bin/sh
set -e
if command -v apparmor_parser >/dev/null && [ -e /sys/kernel/security/apparmor/profiles ]; then
    apparmor_parser -r /etc/apparmor.d/usr.bin.orbit
fi
