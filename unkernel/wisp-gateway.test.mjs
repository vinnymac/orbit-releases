import assert from 'node:assert/strict';
import net from 'node:net';
import { test } from 'node:test';
import tls from 'node:tls';
import { forwardClientFrames } from './wisp-gateway.mjs';

function frame(type, id, data) {
  const bytes = Buffer.alloc(5 + data.length);
  bytes[0] = type;
  bytes.writeUInt32LE(id, 1);
  Buffer.from(data).copy(bytes, 5);
  return bytes;
}

function connectFrame(host) {
  return frame(1, 1, Buffer.concat([Buffer.from([1, 187, 1]), Buffer.from(host)]));
}

async function clientHello(host) {
  let resolveHello;
  const hello = new Promise(resolve => { resolveHello = resolve; });
  const server = net.createServer(socket => socket.once('data', data => {
    resolveHello(data);
    socket.destroy();
  }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const socket = tls.connect({host: '127.0.0.1', port: server.address().port, servername: host});
  socket.on('error', () => {});
  try { return await hello; }
  finally { socket.destroy(); server.close(); }
}

function fixture() {
  const downstream = [], upstream = [];
  const handle = forwardClientFrames(
    { send: data => downstream.push(Buffer.from(data)) },
    { send: data => upstream.push(Buffer.from(data)) }, new Map()
  );
  const send = bytes => handle({data: Uint8Array.from(bytes).buffer});
  return { downstream, upstream, send };
}

test('allows a fragmented TLS ClientHello for the declared host', async () => {
  const { downstream, upstream, send } = fixture();
  const connect = connectFrame('meet.vinnymac.dev');
  const hello = await clientHello('meet.vinnymac.dev');
  const first = frame(2, 1, hello.subarray(0, 20));
  const last = frame(2, 1, hello.subarray(20));
  send(connect);
  send(first);
  assert.equal(upstream.length, 0);
  send(last);
  assert.deepEqual(upstream, [connect, first, last]);
  assert.equal(downstream.length, 0);
});

test('rejects both unlisted destinations and TLS for a different host', async () => {
  const denied = frame(4, 1, [0x42]);
  const { downstream, upstream, send } = fixture();
  send(connectFrame('example.org'));
  assert.deepEqual(downstream, [denied]);
  send(connectFrame('meet.vinnymac.dev'));
  send(frame(2, 1, await clientHello('example.org')));
  assert.deepEqual(downstream, [denied, denied]);
  assert.equal(upstream.length, 0);
});
