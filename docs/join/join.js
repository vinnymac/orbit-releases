(() => {
  const form = document.querySelector('form');
  const invite = document.querySelector('#invite');
  const status = document.querySelector('#status');

  function destination() {
    try {
      const value = invite.value.trim();
      if (!/^https:\/\//i.test(value) || /[\\\s]/.test(value)) return;
      const url = new URL(value);
      if (url.username || url.password || url.origin === location.origin ||
          url.pathname !== '/') return;
      const hangar = url.searchParams.get('room')?.trim();
      const satellite = url.searchParams.get('instance')?.trim();
      if (!hangar && !satellite) return;
      return url;
    } catch {
      return;
    }
  }

  function validate() {
    const url = destination();
    const error = invite.value && !url ? 'Paste the full HTTPS invite from your host.' : '';
    invite.setCustomValidity(error);
    status.textContent = url ? 'Hosted at ' + url.host : error;
    return url;
  }
  invite.addEventListener('input', validate);
  const call = document.querySelector('#call');
  const prejoin = document.querySelector('#prejoin');
  const siteNav = document.querySelector('#site-nav');
  const direct = document.querySelector('#direct');
  const leave = document.querySelector('#leave');
  const submit = form.querySelector('button');

  async function supportsEmbedding(origin) {
    try {
      const response = await fetch(origin + '/.well-known/orbit-web', {
        credentials:'omit', referrerPolicy:'no-referrer', redirect:'error',
        signal:AbortSignal.timeout(3500)
      });
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return false;
      const capability = await response.json();
      return capability.version === 1 && capability.embed === true;
    } catch {
      return false;
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const url = validate();
    if (!url) { invite.reportValidity(); return; }
    if (submit.disabled) return;
    submit.disabled = true;
    invite.readOnly = true;
    status.textContent = 'Connecting to ' + url.host + '…';
    if (url.searchParams.has('instance') || !await supportsEmbedding(url.origin)) {
      submit.disabled = false;
      invite.readOnly = false;
      location.assign(url.href);
      return;
    }
    const frame = document.createElement('iframe');
    frame.title = 'Orbit Hangar on ' + url.host;
    frame.referrerPolicy = 'no-referrer';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-downloads allow-popups allow-modals allow-presentation');
    frame.allow = "camera 'src'; microphone 'src'; display-capture 'src'; fullscreen 'src'; autoplay 'src'; clipboard-write 'src'; speaker-selection 'src'";
    frame.src = url.href;
    direct.href = url.href;
    document.querySelector('#host-name').textContent = url.host;
    siteNav.hidden = true;
    prejoin.hidden = true;
    call.hidden = false;
    call.append(frame);
    leave.focus();
    invite.value = '';
    invite.readOnly = false;
    submit.disabled = false;
  });
  leave.addEventListener('click', () => {
    call.querySelector('iframe')?.remove();
    direct.removeAttribute('href');
    call.hidden = true;
    siteNav.hidden = false;
    prejoin.hidden = false;
    validate();
    invite.focus();
  });
  form.hidden = false;
})();
