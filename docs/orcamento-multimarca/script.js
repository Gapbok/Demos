(() => {
  const root = document.documentElement;
  const themeToggle = document.getElementById('theme-toggle');
  const metaTheme = document.querySelector('meta[name="theme-color"]');

  const currentTheme = () => (root.dataset.theme === 'light' ? 'light' : 'dark');

  const applyTheme = (theme, persist = true) => {
    root.dataset.theme = theme === 'light' ? 'light' : 'dark';
    if (themeToggle) themeToggle.setAttribute('aria-pressed', String(root.dataset.theme === 'light'));
    if (metaTheme) metaTheme.setAttribute('content', root.dataset.theme === 'light' ? '#F2EEE4' : '#070A0C');
    if (persist) {
      try { localStorage.setItem('mf-theme', root.dataset.theme); } catch (error) { /* private mode */ }
    }
    document.dispatchEvent(new CustomEvent('mf:theme', { detail: { theme: root.dataset.theme } }));
  };

  applyTheme(currentTheme(), false);

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    });
  }

  const dialog = document.getElementById('quote-dialog');
  const form = document.getElementById('quote-form');
  const closeButton = document.getElementById('quote-close');
  const serviceSelect = document.getElementById('quote-service');
  const summary = document.getElementById('quote-summary');
  const success = document.getElementById('form-success');
  const submitButton = form ? form.querySelector('button[type="submit"]') : null;
  const fine = form ? form.querySelector('.fine') : null;

  const openQuote = (serviceKey) => {
    if (!dialog) return;

    if (serviceKey && serviceSelect) {
      const option = Array.from(serviceSelect.options).find((item) => item.value === serviceKey);
      if (option) {
        serviceSelect.value = serviceKey;
        if (summary) summary.textContent = option.textContent;
      }
    }
    if (summary && !serviceKey) summary.textContent = 'Orçamento geral';
    if (success) success.hidden = true;
    if (submitButton) submitButton.hidden = false;
    if (fine) fine.hidden = false;

    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');

    window.setTimeout(() => serviceSelect?.focus({ preventScroll: true }), 40);
  };

  document.querySelectorAll('[data-quote]').forEach((button) => {
    button.addEventListener('click', () => openQuote(button.dataset.service));
  });

  closeButton?.addEventListener('click', () => dialog.close());
  dialog?.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog?.addEventListener('close', () => {
    if (success) success.hidden = true;
    if (submitButton) submitButton.hidden = false;
    if (fine) fine.hidden = false;
  });

  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    if (submitButton) submitButton.hidden = true;
    if (fine) fine.hidden = true;
    if (success) {
      success.hidden = false;
      success.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  });

  const videos = Array.from(document.querySelectorAll('video[data-video]'));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  if ('IntersectionObserver' in window) {
    const videoObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const video = entry.target;
        if (reduceMotion.matches) {
          video.pause();
          return;
        }
        if (entry.isIntersecting) video.play().catch(() => {});
        else video.pause();
      });
    }, { threshold: 0.2 });

    videos.forEach((video) => {
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      videoObserver.observe(video);
    });
  }

  if (reduceMotion.matches) videos.forEach((video) => video.pause());
})();

