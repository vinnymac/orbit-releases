(() => {
  const split = document.querySelector('.split-download');
  const primary = split?.querySelector('.primary-download');
  if (!primary) return;

  // Desktop-mode iPads can report a Mac platform. Orbit ships desktop archives.
  const hints = navigator.userAgentData;
  const ua = navigator.userAgent;
  const mobile = hints?.mobile || /Android|iPhone|iPad|iPod/i.test(ua) ||
    (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  const builds = [
    ['macOS-arm64', 'macOS · Apple silicon'],
    ['macOS-x64', 'macOS · Intel'],
    ['Windows-x64', 'Windows · x64'],
    ['Linux-x64', 'Linux · x64']
  ];
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'download-toggle';
  toggle.setAttribute('aria-label', 'Choose a download');
  toggle.setAttribute('aria-controls', 'download-options');
  toggle.setAttribute('aria-expanded', 'false');

  const options = document.createElement('ul');
  options.className = 'download-options';
  options.id = 'download-options';
  options.hidden = true;

  const archives = new Map();
  for (const [id, label] of builds) {
    const source = document.querySelector('.file-links a[href$="Orbit-' + id + (id === 'Linux-x64' ? '.tar.gz' : '.zip') + '"]');
    if (!source) continue;
    const link = document.createElement('a');
    link.href = source.href;
    link.textContent = label;
    const item = document.createElement('li');
    item.append(link);
    options.append(item);
    archives.set(id, link);
  }
  if (!archives.size) return;
  split.append(toggle, options);

  function disclose(open) {
    options.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.addEventListener('click', () => disclose(options.hidden));
  document.addEventListener('click', event => {
    if (!split.contains(event.target) || options.contains(event.target)) disclose(false);
  });
  document.addEventListener('focusin', event => {
    if (!split.contains(event.target)) disclose(false);
  });
  split.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !options.hidden) {
      disclose(false);
      toggle.focus();
    }
  });

  if (mobile) {
    const status = document.createElement('span');
    status.className = primary.className;
    status.textContent = 'Not supported yet';
    primary.replaceWith(status);
    toggle.setAttribute('aria-label', 'Show desktop downloads');
    document.querySelector('.mobile-support').hidden = false;
    return;
  }

  async function detectBuild() {
    if (/CrOS/i.test(ua)) return;
    let cpu;
    try {
      cpu = await hints?.getHighEntropyValues?.(['architecture', 'bitness']);
    } catch {
      // Some browsers restrict architecture hints.
    }
    const platform = hints?.platform || navigator.platform || ua;
    const isMac = /Mac/i.test(platform);
    const os = isMac ? 'macOS' : /Win/i.test(platform) ? 'Windows' : /Linux/i.test(platform) ? 'Linux' : '';
    if (!os) return;
    if (cpu?.architecture && cpu?.bitness) {
      if (cpu.bitness !== '64') return;
      if (cpu.architecture === 'arm') return isMac ? 'macOS-arm64' : undefined;
      if (cpu.architecture === 'x86') return os + '-x64';
      return;
    }
    // Safari and Firefox can identify Apple silicon as Intel in their UA.
    // Only use an explicit ARM identifier on a Mac. Otherwise show the chooser.
    if (isMac) return /arm64|aarch64/i.test(platform + ' ' + ua) ? 'macOS-arm64' : undefined;
    if (/arm|aarch/i.test(platform + ' ' + ua)) return;
    if (/x86_64|amd64|x64|win64|wow64/i.test(platform + ' ' + ua)) return os + '-x64';
  }

  primary.textContent = 'Choose desktop download';
  primary.addEventListener('click', event => {
    if (primary.getAttribute('href') !== '#downloads') return;
    event.preventDefault();
    disclose(true);
    options.querySelector('a').focus();
  });
  detectBuild().then(id => {
    const archive = archives.get(id);
    if (!archive) return;
    primary.href = archive.href;
    primary.textContent = 'Download for ' + id.split('-')[0];
    primary.setAttribute('aria-label', 'Download Orbit for ' + archive.textContent);
  });
})();
