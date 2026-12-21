(() => {
  const root = document.documentElement;
  const toggle = document.getElementById('theme-toggle');
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const storageKey = 'mf-theme';

  const applyTheme = (theme) => {
    root.dataset.theme = theme;
    const isLight = theme === 'light';
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(isLight));
      toggle.setAttribute('aria-label', isLight ? 'Ativar tema escuro' : 'Ativar tema claro');
    }
    if (themeMeta) themeMeta.setAttribute('content', isLight ? '#F4F0E7' : '#06090B');
  };

  const storedTheme = (() => {
    try {
      return localStorage.getItem(storageKey);
    } catch (error) {
      return null;
    }
  })();

  applyTheme(storedTheme || root.dataset.theme || 'dark');

  if (toggle) {
    toggle.addEventListener('click', () => {
      const next = root.dataset.theme === 'light' ? 'dark' : 'light';
      applyTheme(next);
      try {
        localStorage.setItem(storageKey, next);
      } catch (error) {
        // A demo continua funcionando sem persistência.
      }
    });
  }

  const experience = document.querySelector('.experience');
  const chapters = Array.from(document.querySelectorAll('.chapter'));
  const stageLabel = document.getElementById('stage-label');
  const stageValue = document.getElementById('stage-value');
  const stageNote = document.getElementById('stage-note');
  const carParts = Array.from(document.querySelectorAll('.car-part'));

  const serviceLabels = {
    motor: 'Motor / performance',
    arrefecimento: 'Arrefecimento / temperatura',
    hvac: 'Ar-condicionado / HVAC',
    suspensao: 'Suspensão / direção',
    eletrica: 'Elétrica / fracionamento',
    freios: 'Freios / segurança'
  };

  const setActiveService = (service) => {
    if (!experience || !service) return;
    experience.dataset.service = service;

    chapters.forEach((chapter) => {
      chapter.classList.toggle('is-active', chapter.dataset.service === service);
    });

    carParts.forEach((part) => {
      part.classList.toggle('is-active', part.dataset.service === service);
    });

    const chapter = chapters.find((item) => item.dataset.service === service);
    if (!chapter) return;

    if (stageLabel) stageLabel.textContent = chapter.dataset.label || serviceLabels[service] || service;
    if (stageValue) stageValue.textContent = chapter.dataset.value || '';
    if (stageNote) stageNote.textContent = chapter.dataset.note || '';
  };

  if ('IntersectionObserver' in window && chapters.length) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) setActiveService(entry.target.dataset.service);
      });
    }, {
      rootMargin: '-35% 0px -50% 0px',
      threshold: 0
    });

    chapters.forEach((chapter) => observer.observe(chapter));
  } else {
    setActiveService('motor');
  }

  const dialog = document.getElementById('quote-dialog');
  const form = document.getElementById('quote-form');
  const success = document.getElementById('form-success');
  const closeButton = document.getElementById('quote-close');
  const serviceSelect = document.getElementById('quote-service');
  const quoteButtons = Array.from(document.querySelectorAll('[data-quote]'));
  const serviceSelectMap = {
    Motor: 'Motor / performance',
    Arrefecimento: 'Arrefecimento / temperatura',
    'Ar-condicionado': 'Ar-condicionado / HVAC',
    Suspensão: 'Suspensão / direção',
    Elétrica: 'Elétrica / fracionamento',
    Freios: 'Freios / segurança'
  };

  const openDialog = (service) => {
    if (!dialog) return;
    const mapped = serviceSelectMap[service];
    if (serviceSelect && mapped) serviceSelect.value = mapped;
    if (!dialog.open) dialog.showModal();
  };

  quoteButtons.forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      openDialog(button.dataset.service || 'Orçamento geral');
    });
  });

  if (closeButton && dialog) {
    closeButton.addEventListener('click', () => dialog.close());
  }

  if (dialog) {
    dialog.addEventListener('close', () => {
      if (form) {
        form.reset();
        form.hidden = false;
      }
      if (success) success.hidden = true;
    });
  }

  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      form.hidden = true;
      if (success) success.hidden = false;
    });
  }
})();
