'use strict';

const { createReadStream, readFileSync } = require('node:fs');
const { createHash, verify } = require('node:crypto');
const { join } = require('node:path');
const assert = require('node:assert/strict');

const [tag, directory, ...files] = process.argv.slice(2);
assert.match(tag, /^v(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/);
assert(files.length > 0);
const key = '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA7vO48gbgw43aJxFz+Hzkfql6LdkRGQIkSkSIYW3ca74=\n-----END PUBLIC KEY-----';
const manifest = readFileSync(join(directory, 'SHA256SUMS'));
assert(manifest.length <= 8192);
const signature = readFileSync(join(directory, 'SHA256SUMS.sig'), 'ascii').trim();
assert.match(signature, /^[A-Za-z0-9+/]{86}==$/);
const message = Buffer.concat([Buffer.from('orbit-release-v1\n' + tag + '\n'), manifest]);
assert(verify(null, message, key, Buffer.from(signature, 'base64')), 'Invalid Orbit release signature');

async function check() {
  for (const name of files) {
    assert.match(name, /^Orbit-(?:Linux-(?:x64|arm64)\.tar\.gz|macOS-(?:x64|arm64)\.zip|Windows-x64\.zip)$/);
    const entries = manifest.toString('ascii').split('\n').filter(line => line.slice(66) === name);
    assert.equal(entries.length, 1);
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(join(directory, name))) hash.update(chunk);
    assert.equal(entries[0], hash.digest('hex') + '  ' + name);
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
