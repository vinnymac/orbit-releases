(() => {
  const gallery = document.querySelector('.demos');
  const picker = gallery.querySelector('.demo-picker');
  const buttons = Array.from(picker.querySelectorAll('button'));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let current;
  let visible = false;
  let pausedByViewer = false;

  function updatePlayback() {
    if (!visible || document.hidden || reducedMotion.matches || pausedByViewer) {
      current.pause();
    } else {
      current.play().catch(() => {});
    }
  }

  function select(button) {
    for (const option of buttons) {
      const panel = document.getElementById(option.getAttribute('aria-controls'));
      const selected = option === button;
      const video = panel.querySelector('video');
      option.setAttribute('aria-pressed', String(selected));
      panel.hidden = !selected;
      if (selected) current = video;
      else video.pause();
    }
    pausedByViewer = false;
    updatePlayback();
  }

  for (const button of buttons) {
    button.addEventListener('click', () => select(button));
    const video = document.getElementById(button.getAttribute('aria-controls')).querySelector('video');
    video.addEventListener('pause', () => {
      if (video === current && visible && !document.hidden && !reducedMotion.matches && video.paused) pausedByViewer = true;
    });
    video.addEventListener('play', () => { if (video === current) pausedByViewer = false; });
  }
  picker.hidden = false;
  select(buttons[0]);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePlayback();
  }, {threshold: 0}).observe(gallery);
  reducedMotion.addEventListener('change', updatePlayback);
  document.addEventListener('visibilitychange', updatePlayback);
})();
