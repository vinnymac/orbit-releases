const form = document.querySelector('form');
const invite = document.querySelector('#invite');
const temporaryRoomHelp = document.querySelector('#temporary-room-help');
const gateway = document.querySelector('#gateway');
const gatewayOptions = document.querySelector('#gateway-options');
const gatewayVisibility = document.querySelector('#gateway-visibility');
const launch = document.querySelector('.actions [type=submit]');
const offline = document.querySelector('#offline');
const status = document.querySelector('#status');
const desktop = document.querySelector('#desktop');
const sound = document.querySelector('#sound');
const stop = document.querySelector('#stop');
const meetingOrigin = 'https://meet.vinnymac.dev';
const defaultGateway = new URL('./wisp', location.href);
defaultGateway.protocol = 'wss:';
let active;
let runtime;

function roomInvite(value) {
  if (!value.trim()) return null;
  const url = URL.parse(value.trim());
  if (!url || url.protocol !== 'https:' || url.username || url.password)
    throw new Error('Enter an HTTPS Orbit room invite.');
  return url;
}

function updateRelayHelp() {
  const url = URL.parse(invite.value.trim());
  temporaryRoomHelp.hidden = url?.protocol !== 'https:' ||
    !url.hostname.endsWith('.trycloudflare.com');
}

invite.addEventListener('input', updateRelayHelp);
updateRelayHelp();

function showGateway(visible) {
  gateway.type = visible ? 'text' : 'password';
  const label = visible ? 'Hide' : 'Show';
  gatewayVisibility.textContent = label;
  gatewayVisibility.setAttribute('aria-label', label + ' gateway URL');
}

gatewayVisibility.addEventListener('click', () => showGateway(gateway.type === 'password'));

function gatewayUrl(value) {
  if (!value.trim()) return null;
  const url = URL.parse(value.trim());
  const local = url?.protocol === 'ws:' && url.hostname === '127.0.0.1';
  if (!url || (url.protocol !== 'wss:' && !local) || url.username || url.password || url.hash)
    throw new Error('Enter a secure Wisp URL or the local relay URL shown below.');
  return url.href;
}

function finish(run, message) {
  if (active !== run) return;
  active = undefined;
  run.gatewayCheck?.close();
  run.display?.dispose();
  run.vm?.stop();
  for (const device of [run.audio, run.microphone, run.camera])
    void device?.close().catch(() => {});
  desktop.replaceChildren();
  desktop.hidden = true;
  sound.hidden = true;
  stop.hidden = true;
  launch.disabled = false;
  offline.disabled = false;
  gateway.disabled = false;
  gatewayVisibility.disabled = false;
  invite.disabled = false;
  desktop.parentElement.classList.remove('running');
  status.textContent = message;
}

function checkGateway(run, url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    run.gatewayCheck = socket;
    socket.binaryType = 'arraybuffer';
    const timeout = setTimeout(() => settle(new Error('The Wisp gateway did not respond.')), 15000);
    let settled = false;
    function settle(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      socket.close();
      run.gatewayCheck = undefined;
      if (error) reject(error);
      else resolve();
    }
    socket.addEventListener('message', ({data}) => {
      const bytes = data instanceof ArrayBuffer && new Uint8Array(data);
      settle(bytes && bytes.length >= 9 && bytes[0] === 3 && !bytes.subarray(1, 5).some(Boolean)
        ? undefined : new Error('This endpoint did not send a Wisp v1 greeting.'));
    }, {once: true});
    const connectionError = url === defaultGateway.href
      ? 'Could not connect to Orbit’s Wisp gateway. Try again or choose another gateway in Connection options.'
      : url.startsWith('ws:')
      ? 'Could not connect to the local Wisp relay. Check that it is running and allow local network access.'
      : 'Could not connect to the Wisp gateway. Check the full WebSocket URL, including any password in its path.';
    socket.addEventListener('error', () => settle(new Error(connectionError)), {once: true});
    socket.addEventListener('close', () => settle(new Error('The Wisp gateway closed the connection.')), {once: true});
  });
}

async function start(run, server, args) {
  const { kernel, compositor } = runtime;
  run.audio = kernel.createAudioOut({
    onChange: state => { if (active === run) sound.hidden = state !== 'waiting'; }
  });
  run.audio.resume();
  run.microphone = kernel.createAudioIn();
  run.camera = kernel.createCamera();
  if (server) {
    status.textContent = 'Connecting to the Wisp gateway…';
    try { await checkGateway(run, server); }
    catch (error) { finish(run, error.message); return; }
    if (active !== run) return;
    status.textContent = 'Starting Linux and fetching the Orbit runtime…';
  }
  run.vm = await kernel.createKernel({
    worker: true, cpus: 2, memoryMiB: 1536, shm: true,
    // Some Wisp servers carry their password in the connection URL.
    log() {},
    distro: './runtime/debian.erofs',
    disks: [{kind: 'http', url: './runtime/orbit.ext4', chunkSize: 4 * 1024 * 1024, prefetch: false}],
    net: server ? {kind: 'net', backend: {kind: 'wisp', servers: [server]}} : undefined,
    sound: run.audio, soundIn: run.microphone, camera: run.camera
  });
  if (active !== run) return run.vm.stop();
  desktop.hidden = false;
  desktop.parentElement.classList.add('running');
  run.display = await compositor.createWland({
    container: desktop,
    link: compositor.createStreamLink(run.vm.vsock.listen(1023)),
    buffers: {
      open: handle => run.vm.shm.openId(handle.id),
      view(file, offset, length) {
        try { return file.inPlace ? file.views(offset, length) : null; }
        catch { return null; }
      },
      read: async (file, offset, bytes) => bytes.set(await file.read(offset, bytes.length)),
      close: file => void file.close()
    },
    onWindowsChange() {
      if (active !== run || !run.display?.windows().length) return;
      gateway.value = '';
      invite.value = '';
      updateRelayHelp();
      status.textContent = server ? 'Orbit is ready. Continue in the guest window.' : 'Orbit is ready in offline mode.';
    }
  });
  if (active !== run) return run.display.dispose();
  status.textContent = args.length ? 'Opening the room invite…' : 'Starting the Orbit launcher…';
  const orbit = await run.vm.spawn('/usr/lib/kw/bin/wland', [
    '/opt/Orbit-linux-arm64/Orbit', '--ozone-platform=wayland', '--disable-gpu',
    '--orbit-unkernel', '--disable-dev-shm-usage', '--user-data-dir=/tmp/orbit-preview', ...args
  ]);
  void orbit.output.pipeTo(new WritableStream({write() {}})).catch(() => {});
  void orbit.ended.then(result => finish(run, result.code === 0 ? 'Orbit closed.' : 'Orbit exited before the preview could continue.'));
  void run.vm.exited.then(() => finish(run, 'The Linux guest stopped.'));
}

form.addEventListener('submit', event => {
  event.preventDefault();
  if (active || !runtime) return;
  let server;
  const args = [];
  try {
    if (event.submitter !== offline) {
      const room = roomInvite(invite.value);
      const customGateway = gatewayUrl(gateway.value);
      if (room && room.origin !== meetingOrigin && !customGateway) {
        gatewayOptions.open = true;
        gateway.focus();
        throw new Error('Enter a custom Wisp gateway for this room host.');
      }
      server = customGateway ?? defaultGateway.href;
      if (room) {
        const deepLink = new URL('orbit://join');
        deepLink.searchParams.set('invite', room.href);
        args.push(deepLink.href);
      }
    }
  }
  catch (error) { status.textContent = error.message; return; }
  const run = {};
  active = run;
  launch.disabled = true;
  offline.disabled = true;
  gateway.disabled = true;
  gatewayVisibility.disabled = true;
  showGateway(false);
  invite.disabled = true;
  stop.hidden = false;
  status.textContent = 'Starting Linux and fetching the Orbit runtime…';
  void start(run, server, args).catch(() => {
    finish(run, 'Could not start the preview. Check your browser and network, then try again.');
  });
});

stop.addEventListener('click', () => { if (active) finish(active, 'Orbit stopped.'); });
sound.addEventListener('click', () => { void active?.audio?.resume(); });

if (!crossOriginIsolated || !WebAssembly.Suspending || !WebAssembly.promising) {
  status.textContent = 'This preview needs a browser with WebAssembly JavaScript Promise Integration and shared memory. Try a current desktop Chrome or Edge.';
} else {
  try {
    const [kernel, compositor] = await Promise.all([
      import('./runtime/sdk/web.mjs'), import('./runtime/wland/client.mjs')
    ]);
    runtime = {kernel, compositor};
    launch.disabled = false;
    offline.disabled = false;
    status.textContent = 'Ready to start.';
  } catch (error) {
    console.error(error);
    status.textContent = 'The preview runtime could not be loaded.';
  }
}
