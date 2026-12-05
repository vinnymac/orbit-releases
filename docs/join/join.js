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
          url.pathname !== '/' || !url.searchParams.get('room')?.trim()) return;
      return url;
    } catch {
      return;
    }
  }

  function validate() {
    const url = destination();
    const error = invite.value && !url ? 'Paste the full HTTPS room invite from your host.' : '';
    invite.setCustomValidity(error);
    status.textContent = url ? 'Room host: ' + url.host : error;
    return url;
  }
  invite.addEventListener('input', validate);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const url = validate();
    if (url) location.assign(url.href);
    else invite.reportValidity();
  });
  form.hidden = false;
})();
