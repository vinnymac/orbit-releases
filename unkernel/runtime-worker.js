import files from '../.unkernel-runtime/manifest.json';

const prefix = '/unkernel/runtime/';

function rangeFor(range, size) {
  if (!range) return [0, size - 1];
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = Math.min(size - 1, match[1] && match[2] ? Number(match[2]) : size - 1);
  return Number.isSafeInteger(start) && start <= end ? [start, end] : null;
}

function bodyFor(env, origin, file, start, end) {
  let offset = start;
  return new ReadableStream({
    async pull(controller) {
      if (offset > end) return controller.close();
      const index = Math.floor(offset / file.chunkSize);
      const inside = offset % file.chunkSize;
      const length = Math.min(end - offset + 1, file.chunkSize - inside);
      const hash = file.chunks[index];
      if (!hash) controller.enqueue(new Uint8Array(length));
      else {
        const response = await env.ASSETS.fetch(new Request(new URL(`/blocks/${hash}.bin`, origin)));
        if (!response.ok) throw new Error('Runtime block is missing');
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.length < inside + length) throw new Error('Runtime block is incomplete');
        controller.enqueue(bytes.subarray(inside, inside + length));
      }
      offset += length;
    }
  });
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith(prefix)) return new Response(null, {status: 404});
    const path = url.pathname.slice(prefix.length);
    if (path.startsWith('sdk/') || path.startsWith('wland/') || path === 'SHA256SUMS')
      return env.ASSETS.fetch(new Request(new URL('/' + path, url), request));
    if (!Object.hasOwn(files, path)) return new Response(null, {status: 404});
    if (request.method !== 'GET' && request.method !== 'HEAD')
      return new Response(null, {status: 405, headers: {Allow: 'GET, HEAD'}});
    const file = files[path];
    const tag = '"' + file.sha256 + '"';
    const validator = request.headers.get('If-Match') || request.headers.get('If-Range');
    if (validator && validator !== tag && validator !== '*') return new Response(null, {status: 412});
    const range = request.headers.get('Range');
    const bounds = rangeFor(range, file.size);
    if (!bounds) return new Response(null, {status: 416, headers: {'Content-Range': `bytes */${file.size}`}});
    const [start, end] = bounds;
    const headers = {
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'Content-Length': String(end - start + 1),
      'Content-Type': 'application/octet-stream',
      ETag: tag
    };
    if (range) headers['Content-Range'] = `bytes ${start}-${end}/${file.size}`;
    if (path.endsWith('.tar.gz')) headers['Content-Disposition'] = `attachment; filename="${path}"`;
    let body = null;
    if (request.method === 'GET') {
      const stream = new FixedLengthStream(end - start + 1);
      void bodyFor(env, url, file, start, end).pipeTo(stream.writable).catch(() => {});
      body = stream.readable;
    }
    return new Response(body, {status: range ? 206 : 200, headers});
  }
};
