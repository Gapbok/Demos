/* MEL & SER — interactions: menu, reveals, flour field, reservation demo. */
(() => {
  'use strict';

  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const body = document.body;
  const header = document.querySelector('[data-header]');

  /* ---------- Theme ---------- */
  const themeToggle = document.getElementById('themeToggle');
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const THEME_KEY = 'mel-ser-theme';

  function applyTheme(theme, persist = false, animate = false) {
    const root = document.documentElement;
    const isDark = theme === 'dark';
    root.dataset.theme = theme;

    if (themeToggle) {
      themeToggle.setAttribute('aria-pressed', String(isDark));
      themeToggle.setAttribute('aria-label', isDark ? 'Ativar modo claro' : 'Ativar modo escuro');
    }

    if (themeMeta) themeMeta.setAttribute('content', isDark ? '#14110E' : '#F3ECE1');

    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch (error) {}
    }

    if (animate && !reduceQuery.matches) {
      root.classList.add('theme-transition');
      window.setTimeout(() => root.classList.remove('theme-transition'), 420);
    }
  }

  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch (error) {}
    applyTheme(saved === 'dark' ? 'dark' : 'light', false, false);

    if (themeToggle) {
      themeToggle.addEventListener('click', () => {
        const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme(next, true, true);
      });
    }
  }

  initTheme();

  /* ---------- Loader ---------- */
  const pageLoader = document.getElementById('pageLoader');

  function hidePageLoader() {
    if (!pageLoader || pageLoader.classList.contains('is-hidden')) return;
    pageLoader.classList.add('is-hidden');
  }

  function initPageLoader() {
    if (!pageLoader) return;
    const started = performance.now();
    const minimum = reduceQuery.matches ? 100 : 650;

    const showLater = () => {
      const remaining = Math.max(0, minimum - (performance.now() - started));
      window.setTimeout(hidePageLoader, remaining);
    };

    if (document.readyState === 'complete') showLater();
    else window.addEventListener('load', showLater, { once: true });

    window.setTimeout(hidePageLoader, 2400);
  }

  initPageLoader();

  /* ---------- Custom cursor (fine pointers only) ---------- */
  const cursor = document.getElementById('cursor');
  const cursorLabel = cursor ? cursor.querySelector('.cursor-label') : null;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  let cursorX = 0;
  let cursorY = 0;
  let cursorTargetX = 0;
  let cursorTargetY = 0;
  let cursorVisible = false;
  let cursorFrame = null;

  function cursorLoop() {
    if (!cursor) return;
    cursorX += (cursorTargetX - cursorX) * 0.16;
    cursorY += (cursorTargetY - cursorY) * 0.16;
    cursor.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0)`;
    cursorFrame = window.requestAnimationFrame(cursorLoop);
  }

  function initCursor() {
    if (!cursor || !finePointer.matches || reduceQuery.matches) return;

    document.documentElement.classList.add('custom-cursor');
    cursorX = window.innerWidth / 2;
    cursorY = window.innerHeight / 2;
    cursorTargetX = cursorX;
    cursorTargetY = cursorY;

    const onMove = (event) => {
      cursorTargetX = event.clientX;
      cursorTargetY = event.clientY;

      if (!cursorVisible) {
        cursorVisible = true;
        cursorX = cursorTargetX;
        cursorY = cursorTargetY;
        cursor.classList.add('is-visible');
      }

      const target = event.target instanceof Element ? event.target : null;
      const field = target?.closest('input, textarea, .field');
      const product = target?.closest('.product-card');
      const theme = target?.closest('.theme-toggle');
      const menu = target?.closest('.menu-toggle');
      const reservation = target?.closest('a, button');
      const isReservation = Boolean(reservation && /reservar/i.test(reservation.textContent || ''));

      if (field) {
        cursor.classList.add('is-native');
        cursor.classList.remove('is-label');
      } else {
        cursor.classList.remove('is-native');
        let label = 'Ver';
        if (product) label = 'Ver';
        else if (theme) label = 'Tema';
        else if (menu) label = 'Menu';
        else if (isReservation) label = 'Reservar';
        else if (target?.closest('a, button')) label = 'Ver';

        cursor.classList.toggle('is-label', Boolean(label));
        if (cursorLabel) cursorLabel.textContent = label;
      }

      if (!cursorFrame) cursorFrame = window.requestAnimationFrame(cursorLoop);
    };

    const onLeave = () => {
      cursorVisible = false;
      cursor.classList.remove('is-visible');
      if (cursorFrame) {
        window.cancelAnimationFrame(cursorFrame);
        cursorFrame = null;
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', onLeave);
  }

  initCursor();

  /* ---------- Scroll progress ---------- */
  const progressBar = document.querySelector('.scroll-progress span');

  function updateScrollProgress() {
    if (!progressBar) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    progressBar.style.transform = `scaleX(${ratio})`;
  }

  window.addEventListener('scroll', updateScrollProgress, { passive: true });
  window.addEventListener('resize', updateScrollProgress);
  updateScrollProgress();

  /* ---------- Mobile menu ---------- */
  const menuButton = document.getElementById('menuButton');
  const mobileMenu = document.getElementById('mobileMenu');

  function setMenu(open, returnFocus = true) {
    if (!menuButton || !mobileMenu) return;
    const focusWasInside = mobileMenu.contains(document.activeElement);
    mobileMenu.classList.toggle('open', open);

    if (open) {
      mobileMenu.inert = false;
      menuButton.setAttribute('aria-expanded', 'true');
      menuButton.setAttribute('aria-label', 'Fechar menu');
      document.body.style.overflow = 'hidden';
      const first = mobileMenu.querySelector('a');
      if (first) first.focus();
    } else {
      if (returnFocus && focusWasInside) menuButton.focus();
      mobileMenu.inert = true;
      menuButton.setAttribute('aria-expanded', 'false');
      menuButton.setAttribute('aria-label', 'Abrir menu');
      document.body.style.overflow = '';
    }
  }

  if (menuButton && mobileMenu) {
    menuButton.addEventListener('click', () => setMenu(!mobileMenu.classList.contains('open')));
    mobileMenu.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => setMenu(false, false)));
    document.addEventListener('keydown', (event) => {
      if (!mobileMenu.classList.contains('open')) return;

      if (event.key === 'Escape') {
        setMenu(false);
        return;
      }

      if (event.key !== 'Tab') return;

      const links = Array.from(mobileMenu.querySelectorAll('a[href]'));
      if (!links.length) return;

      const first = links[0];
      const last = links[links.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 900 && mobileMenu.classList.contains('open')) setMenu(false);
    });
  }

  /* ---------- Header ---------- */
  function onScroll() {
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 24);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Scroll reveals ---------- */
  const revealEls = Array.from(document.querySelectorAll('.reveal'));

  function showAllReveals() {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  if (reduceQuery.matches || !('IntersectionObserver' in window)) {
    showAllReveals();
  } else {
    body.classList.add('reveal-ready');
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.14, rootMargin: '0px 0px -7% 0px' });

    revealEls.forEach((el) => observer.observe(el));
  }

  /* ---------- Flour field ---------- */
  const canvas = document.getElementById('flour');
  const hero = document.querySelector('.hero');
  const stage = document.querySelector('.pastry-stage');
  const ctx = canvas ? canvas.getContext('2d') : null;

  let particles = [];
  let raf = null;
  let running = false;
  let pointer = { x: 0, y: 0, active: false };
  let wave = null;
  let cssWidth = 0;
  let cssHeight = 0;

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    cssWidth = Math.max(1, rect.width);
    cssHeight = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(cssWidth * dpr);
    canvas.height = Math.floor(cssHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function buildParticles() {
    if (!canvas) return;
    const count = Math.max(16, Math.min(58, Math.round((cssWidth * cssHeight) / 26000)));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * cssWidth,
      y: Math.random() * cssHeight,
      r: Math.random() * 1.7 + 0.55,
      vx: (Math.random() - 0.5) * 0.16,
      vy: -Math.random() * 0.24 - 0.04,
      a: Math.random() * 0.42 + 0.22,
      phase: Math.random() * Math.PI * 2
    }));
  }

  function tick() {
    if (!ctx) return;
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    for (const p of particles) {
      p.phase += 0.012;
      p.x += p.vx + Math.cos(p.phase) * 0.075;
      p.y += p.vy + Math.sin(p.phase * 0.7) * 0.055;

      if (pointer.active) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 130 && distance > 0.001) {
          p.x += (dx / distance) * 0.22;
          p.y += (dy / distance) * 0.22;
        }
      }

      if (wave) {
        const dx = p.x - wave.x;
        const dy = p.y - wave.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 260 && distance > 0.001) {
          const life = 1 - (performance.now() - wave.start) / 900;
          const force = (1 - distance / 260) * life * 1.6;
          p.x += (dx / distance) * force;
          p.y += (dy / distance) * force;
        }
      }

      if (p.y < -20) {
        p.y = cssHeight + 12;
        p.x = Math.random() * cssWidth;
      }
      if (p.x < -20) p.x = cssWidth + 10;
      if (p.x > cssWidth + 20) p.x = -10;

      ctx.beginPath();
      ctx.fillStyle = `rgba(251,246,236,${p.a})`;
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (wave) {
      const life = 1 - (performance.now() - wave.start) / 900;
      if (life > 0) {
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, 40 + (1 - life) * 260, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(251,246,236,${(life * 0.18).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        wave = null;
      }
    }

    raf = window.requestAnimationFrame(tick);
  }

  function startFlour() {
    if (!canvas || !ctx || reduceQuery.matches || running) return;
    resizeCanvas();
    buildParticles();
    running = true;
    raf = window.requestAnimationFrame(tick);
  }

  function stopFlour() {
    if (raf) window.cancelAnimationFrame(raf);
    raf = null;
    running = false;
  }

  if (canvas && ctx) {
    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        resizeCanvas();
        buildParticles();
      }, 150);
    }, { passive: true });

    if (hero) {
      hero.addEventListener('pointermove', (event) => {
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        pointer.x = event.clientX - rect.left;
        pointer.y = event.clientY - rect.top;
        pointer.active = true;
      }, { passive: true });

      hero.addEventListener('pointerleave', () => {
        pointer.active = false;
      });

      hero.addEventListener('pointerdown', (event) => {
        if (!canvas || reduceQuery.matches) return;
        const rect = canvas.getBoundingClientRect();
        wave = {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
          start: performance.now()
        };
      }, { passive: true });
    }

    if ('IntersectionObserver' in window) {
      const flourObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) startFlour();
          else stopFlour();
        });
      }, { threshold: 0.02 });
      flourObserver.observe(canvas);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopFlour();
      else if (!reduceQuery.matches && canvas && canvas.getBoundingClientRect().width > 0) startFlour();
    });
  }

  /* ---------- Processo sticky ---------- */
  const steps = Array.from(document.querySelectorAll('.step-list .step'));
  const faces = Array.from(document.querySelectorAll('.processo-face'));
  const processoIndex = document.querySelector('.processo-index');
  const processoFaces = document.querySelector('.processo-faces');
  const processProgress = document.querySelector('.processo-progress span');

  function setProcess(active) {
    steps.forEach((step, index) => step.classList.toggle('is-active', index === active));
    faces.forEach((face, index) => face.classList.toggle('is-active', index === active));
    if (processoIndex) {
      processoIndex.textContent = `${String(active + 1).padStart(2, '0')} / 03`;
    }
    if (processoFaces) processoFaces.classList.toggle('is-shining', active === 2);
    if (processProgress) processProgress.style.width = `${(active / 2) * 100}%`;
  }

  if (steps.length) {
    setProcess(0);

    if (!reduceQuery.matches && 'IntersectionObserver' in window) {
      const processObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setProcess(steps.indexOf(entry.target));
        });
      }, { rootMargin: '-45% 0px -45% 0px', threshold: 0 });

      steps.forEach((step) => processObserver.observe(step));
    }
  }

  /* ---------- Magnetic micro-interaction ---------- */
  const magneticTargets = Array.from(document.querySelectorAll('.btn, .text-link'));
  const magneticFine = window.matchMedia('(hover: hover) and (pointer: fine)');

  function moveMagnetic(event) {
    if (!magneticFine.matches || reduceQuery.matches) return;
    const target = event.currentTarget;
    const rect = target.getBoundingClientRect();
    const x = (event.clientX - rect.left - rect.width / 2) * 0.07;
    const y = (event.clientY - rect.top - rect.height / 2) * 0.07;
    target.style.setProperty('--magnetic-x', `${x.toFixed(2)}px`);
    target.style.setProperty('--magnetic-y', `${y.toFixed(2)}px`);
  }

  function resetMagnetic(event) {
    const target = event.currentTarget;
    target.style.setProperty('--magnetic-x', '0px');
    target.style.setProperty('--magnetic-y', '0px');
  }

  magneticTargets.forEach((target) => {
    target.addEventListener('pointermove', moveMagnetic);
    target.addEventListener('pointerleave', resetMagnetic);
  });

  /* ---------- Reservation form (demo only) ---------- */
  const form = document.getElementById('reservationForm');
  const formStatus = document.getElementById('formStatus');

  function fieldFor(input) {
    return input.closest('.field');
  }

  function errorFor(input) {
    return form?.querySelector(`[data-error-for="${input.name}"]`);
  }

  function setError(input, message) {
    const field = fieldFor(input);
    const error = errorFor(input);
    if (field) field.classList.toggle('has-error', Boolean(message));
    if (error) error.textContent = message || '';
    if (input) input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  function validate() {
    let firstInvalid = null;

    const name = document.getElementById('name');
    const email = document.getElementById('email');
    const date = document.getElementById('date');
    const guests = document.getElementById('guests');

    const nameValue = name.value.trim();
    const emailValue = email.value.trim();
    const dateValue = date.value;
    const guestsValue = Number(guests.value);

    if (nameValue.length < 2) {
      setError(name, 'Informe seu nome (mínimo de 2 caracteres).');
      firstInvalid = firstInvalid || name;
    } else setError(name, '');

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailPattern.test(emailValue)) {
      setError(email, 'Informe um e-mail válido.');
      firstInvalid = firstInvalid || email;
    } else setError(email, '');

    if (!dateValue) {
      setError(date, 'Informe uma data.');
      firstInvalid = firstInvalid || date;
    } else setError(date, '');

    if (!Number.isInteger(guestsValue) || guestsValue < 1 || guestsValue > 12) {
      setError(guests, 'Use um número de 1 a 12.');
      firstInvalid = firstInvalid || guests;
    } else setError(guests, '');

    return { valid: !firstInvalid, firstInvalid };
  }

  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const { valid, firstInvalid } = validate();

      if (!valid) {
        if (formStatus) formStatus.textContent = 'Revise os campos destacados.';
        firstInvalid?.focus();
        return;
      }

      if (formStatus) {
        formStatus.textContent = 'Recebemos sua solicitação (simulação). Nenhum dado foi enviado ou armazenado.';
      }
      form.reset();
      form.querySelectorAll('.field.has-error').forEach((field) => field.classList.remove('has-error'));
      form.querySelectorAll('.field-error').forEach((error) => { error.textContent = ''; });
      form.querySelectorAll('input, textarea').forEach((input) => input.setAttribute('aria-invalid', 'false'));
    });

    form.querySelectorAll('input, textarea').forEach((input) => {
      input.addEventListener('input', () => {
        if (input.closest('.field')?.classList.contains('has-error')) setError(input, '');
      });
    });
  }

  /* ---------- Degustação background video ---------- */
  const tastingVideo = document.querySelector('.degustacao-media video');
  if (tastingVideo) {
    const playTastingVideo = () => {
      if (tastingVideo.paused) tastingVideo.play().catch(() => {});
    };

    if ('IntersectionObserver' in window) {
      const videoObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) playTastingVideo();
        });
      }, { threshold: 0.15 });
      videoObserver.observe(tastingVideo);
    } else {
      playTastingVideo();
    }

    tastingVideo.addEventListener('canplay', playTastingVideo, { once: true });
  }

  /* ---------- Footer year ---------- */
  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
})();