(() => {
  const picker = document.querySelector('.demo-picker');
  const buttons = picker.querySelectorAll('button');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 720px), (pointer: coarse)');
  let current;
  let visible = false;
  let pausedByViewer = false;
  let replayTimer;

  function stopReplay() {
    clearTimeout(replayTimer);
    replayTimer = undefined;
  }

  function replayAfterHold(video) {
    if (replayTimer !== undefined) return;
    replayTimer = setTimeout(() => {
      replayTimer = undefined;
      if (video !== current || !visible || document.hidden || pausedByViewer || reduced.matches) return;
      video.currentTime = 0;
      play(video);
    }, 1200);
    syncControls(video);
  }

  function play(video) {
    if (!video.hasAttribute('src')) video.src = video.dataset.src;
    video.play().catch(() => {
      // Power-saving modes can require a tap even for silent video.
    });
  }

  function sync() {
    if (!visible || document.hidden) {
      stopReplay();
      current.pause();
      return;
    }
    if (!current.hasAttribute('poster')) current.poster = current.dataset.poster;
    // With preload=none, native controls can offer manual playback without preloading.
    if (!compact.matches && !current.hasAttribute('src')) current.src = current.dataset.src;
    if (pausedByViewer || reduced.matches) return;
    if (current.ended) replayAfterHold(current);
    else play(current);
  }

  function syncControls(video) {
    video.controls = !compact.matches;
    if (compact.matches) {
      video.tabIndex = 0;
      video.setAttribute('role', 'button');
      const action = video.paused && replayTimer === undefined ? 'Play' : 'Pause';
      video.setAttribute('aria-label', action + ' demo: ' + video.dataset.description);
    } else {
      video.removeAttribute('tabindex');
      video.removeAttribute('role');
      video.setAttribute('aria-label', video.dataset.description);
    }
  }

  function togglePlayback(video) {
    if (video.paused && replayTimer === undefined) {
      pausedByViewer = false;
      play(video);
    } else {
      pausedByViewer = true;
      stopReplay();
      video.pause();
      syncControls(video);
    }
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.target !== current) continue;
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
      sync();
    }
  }, { threshold: [0, 0.5] });

  function select(button) {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    const video = panel.querySelector('video');
    if (video === current) return;
    observer.disconnect();
    stopReplay();
    if (current) current.pause();
    current = video;
    pausedByViewer = false;
    visible = false;
    for (const option of buttons) {
      const active = option === button;
      document.getElementById(option.getAttribute('aria-controls')).hidden = !active;
      option.setAttribute('aria-pressed', String(active));
    }
    observer.observe(video);
  }

  for (const button of buttons) {
    const video = document.getElementById(button.getAttribute('aria-controls')).querySelector('video');
    video.dataset.description = video.getAttribute('aria-label');
    video.style.height = 'auto';
    button.addEventListener('click', () => select(button));
    video.addEventListener('click', () => { if (compact.matches) togglePlayback(video); });
    video.addEventListener('keydown', event => {
      if (compact.matches && (event.key === ' ' || event.key === 'Enter')) {
        event.preventDefault();
        if (!event.repeat) togglePlayback(video);
      }
    });
    video.addEventListener('ended', () => { if (video === current) sync(); });
    video.addEventListener('play', () => {
      if (video === current) {
        stopReplay();
        pausedByViewer = false;
      }
      syncControls(video);
    });
    video.addEventListener('pause', () => {
      if (video === current && visible && !document.hidden && !reduced.matches && video.paused && !video.ended) pausedByViewer = true;
      syncControls(video);
    });
    compact.addEventListener('change', () => syncControls(video));
    syncControls(video);
  }

  picker.hidden = false;
  select(buttons[0]);
  reduced.addEventListener('change', () => {
    if (reduced.matches) {
      stopReplay();
      current.pause();
      syncControls(current);
    }
    else sync();
  });
  document.addEventListener('visibilitychange', sync);
})();
