'use strict';

const assert = require('node:assert/strict');
const { sign, verify } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const [tag, metadataPath, input, output] = process.argv.slice(2);
assert.match(tag, /^v(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/);
const version = tag.slice(1);
const portable = [
  'Orbit-Linux-arm64.tar.gz', 'Orbit-Linux-x64.tar.gz', 'Orbit-Windows-x64.zip',
  'Orbit-macOS-arm64.zip', 'Orbit-macOS-x64.zip',
];
const alpine = [
  `orbit-${version}-r0.aarch64.apk`,
  `orbit-${version}-r0.x86_64.apk`,
  'orbit-apk-v1.rsa.pub',
];
const packages = [
  'Orbit-macOS-arm64.dmg', 'Orbit-macOS-x64.dmg', 'Orbit-Windows-x64-Setup.exe',
  `Orbit-${version}-x86_64.flatpak`, `Orbit-${version}-aarch64.flatpak`,
  `Orbit-Gentoo-${version}.tar.gz`,
  `orbit_${version}-1_amd64.deb`, `orbit_${version}-1_arm64.deb`,
  `orbit-${version}-1.x86_64.rpm`, `orbit-${version}-1.aarch64.rpm`,
  `orbit-${version}-1-x86_64.pkg.tar.zst`, `orbit-${version}-1-aarch64.pkg.tar.zst`,
];
const release = JSON.parse(readFileSync(metadataPath, 'utf8'));
assert.equal(release.tag_name, tag);
assert.equal(release.draft, true);
assert.equal(release.prerelease, true);

const key = '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA7vO48gbgw43aJxFz+Hzkfql6LdkRGQIkSkSIYW3ca74=\n-----END PUBLIC KEY-----';
const prefix = Buffer.from('orbit-release-v1\n' + tag + '\n');
const original = readFileSync(join(input, 'SHA256SUMS'));
const signature = Buffer.from(readFileSync(join(input, 'SHA256SUMS.sig'), 'ascii').trim(), 'base64');
assert(original.length <= 8192);
assert(verify(null, Buffer.concat([prefix, original]), key, signature), 'Invalid input manifest');
const entries = original.toString('ascii').trimEnd().split('\n');
const baseAssets = [...portable];
if (alpine.some(name => entries.some(entry => entry.slice(66) === name))) {
  baseAssets.push(...alpine);
}
assert.deepEqual(
  release.assets.map(asset => asset.name).sort(),
  [...baseAssets, ...packages, 'SHA256SUMS', 'SHA256SUMS.sig'].sort(),
);
const packageDigests = JSON.parse(process.env.ORBIT_PACKAGE_DIGESTS);
assert.deepEqual(Object.keys(packageDigests).sort(), [...packages].sort());
const lines = [...baseAssets, ...packages].sort().map(name => {
  const asset = release.assets.find(item => item.name === name);
  assert.equal(asset.state, 'uploaded', name);
  assert.match(asset.digest, /^sha256:[0-9a-f]{64}$/, name);
  const line = asset.digest.slice(7) + '  ' + name;
  if (baseAssets.includes(name)) {
    assert.deepEqual(entries.filter(entry => entry.slice(66) === name), [line], name);
  } else {
    assert.equal(packageDigests[name], asset.digest, name);
  }
  return line;
});
const checksums = Buffer.from(lines.join('\n') + '\n');
const message = Buffer.concat([prefix, checksums]);
const signed = sign(null, message, process.env.ORBIT_UPDATE_SIGNING_KEY);
assert(verify(null, message, key, signed), 'Unexpected signing key');
writeFileSync(join(output, 'SHA256SUMS'), checksums);
writeFileSync(join(output, 'SHA256SUMS.sig'), signed.toString('base64') + '\n');
