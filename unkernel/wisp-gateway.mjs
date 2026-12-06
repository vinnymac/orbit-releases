const FLY_HOST = 'unkernel-wisp-ff389cdf.fly.dev';
const DESTINATIONS = new Set(['meet.vinnymac.dev', 'orbit-turn.vinnymac.dev']);
const CONNECT = 1, DATA = 2, CONTINUE = 3, CLOSE = 4;
const HOST_UNREACHABLE = 0x42;
const decoder = new TextDecoder();

function closeStream(socket, id) {
  const frame = new Uint8Array([CLOSE, 0, 0, 0, 0, HOST_UNREACHABLE]);
  new DataView(frame.buffer).setUint32(1, id, true);
  socket.send(frame);
}

// Require the first TLS handshake to name the allowed host. Meet's Cloudflare
// addresses serve other sites, so the CONNECT hostname alone is insufficient.
function clientHelloName(bytes) {
  let offset = 0;
  const take = length => {
    if (offset + length > bytes.length) throw new RangeError('Truncated ClientHello');
    const start = offset;
    offset += length;
    return start;
  };
  const u8 = () => bytes[take(1)];
  const u16 = () => (u8() << 8) | u8();
  take(34); // legacy_version and random
  take(u8()); // session ID
  take(u16()); // cipher suites
  take(u8()); // legacy compression methods
  const extensions = u16();
  const end = offset + extensions;
  if (end !== bytes.length) return null;
  let name = null;
  while (offset < end) {
    const type = u16();
    const size = u16();
    if (type !== 0) {
      take(size);
      continue;
    }
    const names = u16();
    if (name !== null || size !== names + 2 || u8() !== 0) return null;
    const length = u16();
    if (names !== length + 3) return null;
    const start = take(length);
    name = decoder.decode(bytes.subarray(start, start + length)).toLowerCase();
  }
  return name;
}

function tlsServerName(records) {
  const hello = new Uint8Array(records.length);
  let offset = 0;
  let length = 0;
  while (offset + 5 <= records.length) {
    const size = (records[offset + 3] << 8) | records[offset + 4];
    if (records[offset] !== 22 || size > 16384) return null;
    if (offset + 5 + size > records.length) return undefined;
    hello.set(records.subarray(offset + 5, offset + 5 + size), length);
    offset += 5 + size;
    length += size;
    if (length < 4) continue;
    const sizeOfHello = (hello[1] << 16) | (hello[2] << 8) | hello[3];
    if (hello[0] !== 1 || sizeOfHello > 16384) return null;
    if (length < sizeOfHello + 4) continue;
    try { return clientHelloName(hello.subarray(4, sizeOfHello + 4)); }
    catch { return null; }
  }
}

export function forwardClientFrames(client, upstream, streams) {
  return ({data}) => {
    if (!(data instanceof ArrayBuffer) || data.byteLength < 5 || data.byteLength > 131072) {
      client.close(1002, 'Expected a Wisp frame');
      upstream.close();
      return;
    }
    const bytes = new Uint8Array(data);
    const id = new DataView(data).getUint32(1, true);
    const type = bytes[0];
    const stream = streams.get(id);
    if (type === CONNECT) {
      if (!id || stream) return;
      const host = decoder.decode(bytes.subarray(8)).toLowerCase();
      if (bytes[5] !== 1 || bytes[6] !== 187 || bytes[7] !== 1 ||
          !DESTINATIONS.has(host) || streams.size >= 32) {
        closeStream(client, id);
        return;
      }
      streams.set(id, { host, connect: data, pending: [], total: 0 });
      return;
    }
    if (!stream) return;
    if (type === CLOSE) {
      streams.delete(id);
      if (!stream.pending) upstream.send(data);
      return;
    }
    if (type !== DATA) return;
    if (!stream.pending) {
      upstream.send(data);
      return;
    }
    stream.total += bytes.length - 5;
    stream.pending.push(bytes);
    if (stream.total > 18432 || stream.pending.length >= 16) {
      streams.delete(id);
      closeStream(client, id);
      return;
    }
    const payload = new Uint8Array(stream.total);
    let offset = 0;
    for (const frame of stream.pending) {
      payload.set(frame.subarray(5), offset);
      offset += frame.length - 5;
    }
    const name = tlsServerName(payload);
    if (name === undefined) return;
    if (name !== stream.host) {
      streams.delete(id);
      closeStream(client, id);
      return;
    }
    upstream.send(stream.connect);
    for (const frame of stream.pending) upstream.send(frame);
    stream.pending = undefined;
    stream.connect = undefined;
  };
}

export async function openWisp(request, env) {
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
    return new Response('WebSocket upgrade required', {status: 426});
  }
  const origin = new URL(request.url).origin;
  if (request.headers.get('Origin') !== origin) {
    return new Response('Origin not allowed', {status: 403});
  }
  if (!env.FLY_WISP_PASSWORD) return new Response('Gateway unavailable', {status: 503});
  let upstream;
  try {
    const path = encodeURIComponent(env.FLY_WISP_PASSWORD.trim());
    const response = await fetch('https://' + FLY_HOST + '/' + path + '/', {
      headers: {Upgrade: 'websocket', Origin: origin}, redirect: 'manual'
    });
    upstream = response.webSocket;
  } catch {
    return new Response('Gateway unavailable', {status: 502});
  }
  if (!upstream) return new Response('Gateway unavailable', {status: 502});

  const [guest, client] = Object.values(new WebSocketPair());
  const streams = new Map();
  client.binaryType = upstream.binaryType = 'arraybuffer';
  client.addEventListener('message', forwardClientFrames(client, upstream, streams));
  upstream.addEventListener('message', ({data}) => {
    if (!(data instanceof ArrayBuffer) || data.byteLength < 5) return;
    const frame = new DataView(data);
    const id = frame.getUint32(1, true);
    const type = frame.getUint8(0);
    if (type === CLOSE && !streams.delete(id)) return;
    if (type === CONTINUE || type === CLOSE || (type === DATA && streams.has(id))) client.send(data);
  });
  for (const [source, destination] of [[client, upstream], [upstream, client]]) {
    source.addEventListener('close', () => destination.close());
    source.addEventListener('error', () => destination.close(1011, 'Wisp gateway disconnected'));
  }
  client.accept();
  upstream.accept();
  return new Response(null, {status: 101, webSocket: guest});
}
