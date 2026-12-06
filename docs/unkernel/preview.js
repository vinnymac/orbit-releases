const form = document.querySelector('form');
const invite = document.querySelector('#invite');
const gateway = document.querySelector('#gateway');
const launch = form.querySelector('[type=submit]');
const status = document.querySelector('#status');
const desktop = document.querySelector('#desktop');
const sound = document.querySelector('#sound');
const stop = document.querySelector('#stop');
let active;
let runtime;

function inviteArgument(value) {
  if (!value.trim()) return [];
  const url = URL.parse(value.trim());
  if (!url || url.protocol !== 'https:' || url.username || url.password)
    throw new Error('Enter an HTTPS Orbit room invite.');
  const deepLink = new URL('orbit://join');
  deepLink.searchParams.set('invite', url.href);
  return [deepLink.href];
}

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
  run.display?.dispose();
  run.vm?.stop();
  for (const device of [run.audio, run.microphone, run.camera])
    void device?.close().catch(() => {});
  desktop.replaceChildren();
  desktop.hidden = true;
  sound.hidden = true;
  stop.hidden = true;
  launch.disabled = false;
  gateway.disabled = false;
  invite.disabled = false;
  desktop.parentElement.classList.remove('running');
  status.textContent = message;
}

async function start(run, server, args) {
  const { kernel, compositor } = runtime;
  run.audio = kernel.createAudioOut({
    onChange: state => { if (active === run) sound.hidden = state !== 'waiting'; }
  });
  run.audio.resume();
  run.microphone = kernel.createAudioIn();
  run.camera = kernel.createCamera();
  run.vm = await kernel.createKernel({
    worker: true, cpus: 2, memoryMiB: 1536, shm: true,
    distro: './runtime/debian.erofs',
    disks: [{kind: 'http', url: './runtime/orbit.ext4', chunkSize: 1024 * 1024, prefetch: false}],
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
      if (active === run && run.display?.windows().length)
        status.textContent = server ? 'Orbit is ready. Open your invite in the launcher.' : 'Orbit is ready in offline mode.';
    }
  });
  if (active !== run) return run.display.dispose();
  status.textContent = 'Starting the Orbit launcher…';
  const orbit = await run.vm.spawn('/usr/lib/kw/bin/wland', [
    '/opt/Orbit-linux-arm64/Orbit', '--ozone-platform=wayland', '--disable-gpu', ...args
  ]);
  void orbit.output.pipeTo(new WritableStream({write() {}})).catch(() => {});
  void orbit.ended.then(result => finish(run, result.code === 0 ? 'Orbit closed.' : 'Orbit exited before the preview could continue.'));
  void run.vm.exited.then(() => finish(run, 'The Linux guest stopped.'));
}

form.addEventListener('submit', event => {
  event.preventDefault();
  if (active || !runtime) return;
  let server;
  let args;
  try {
    server = gatewayUrl(gateway.value);
    args = inviteArgument(invite.value);
    if (args.length && !server) throw new Error('Enter a Wisp gateway to open a room invite.');
  }
  catch (error) { status.textContent = error.message; return; }
  const run = {};
  active = run;
  launch.disabled = true;
  gateway.disabled = true;
  invite.disabled = true;
  invite.value = '';
  stop.hidden = false;
  status.textContent = 'Starting Linux and fetching the Orbit runtime…';
  void start(run, server, args).catch(error => {
    console.error(error);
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
    status.textContent = 'Ready to start.';
  } catch (error) {
    console.error(error);
    status.textContent = 'The preview runtime could not be loaded.';
  }
}
