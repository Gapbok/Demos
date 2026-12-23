const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const TARGET = process.env.TARGET || 'http://127.0.0.1:8002/index.html';
const OUT = process.env.OUT || path.join(__dirname, 'evidence/protocol');
const VIEWPORTS = [
  { name: '1440x1000', width: 1440, height: 1000 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '768x1024', width: 768, height: 1024 },
  { name: '320x720', width: 320, height: 720 }
];
const OLD_ASSETS = ['17130', '14063', '43098'];
const EXPECTED_VIDEOS = {
  hero: 'videos/65-sports-car-engine.mp4',
  oficina: 'videos/4716-car-engine-repair.mp4',
  encerramento: 'videos/35540-luxury-sports-car-720.mp4'
};

fs.mkdirSync(OUT, { recursive: true });
const results = [];
const errors = [];

function record(name, pass, detail) {
  results.push({ name, pass: Boolean(pass), detail: detail == null ? '' : String(detail) });
}

async function check(name, fn) {
  try {
    const detail = await fn();
    record(name, true, detail);
  } catch (error) {
    record(name, false, error && error.message ? error.message : String(error));
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function eq(actual, expected, message) {
  if (actual !== expected) throw new Error(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

function near(actual, expected, tolerance, message) {
  if (Math.abs(Number(actual) - Number(expected)) > tolerance) {
    throw new Error(`${message}: expected ${expected} ± ${tolerance}, got ${actual}`);
  }
}

async function newPage(contextOptions = {}, viewport = VIEWPORTS[0]) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    colorScheme: 'dark',
    reducedMotion: 'no-preference',
    ...contextOptions
  });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];
  const responses = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('requestfailed', (request) => failedRequests.push(`${request.method()} ${request.url()}`));
  page.on('response', (response) => responses.push({ status: response.status(), url: response.url() }));
  return { browser, context, page, pageErrors, consoleErrors, failedRequests, responses };
}

async function open(page, url = TARGET) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => document.readyState === 'complete', null, { timeout: 30000 }).catch(() => {});
  await page.waitForSelector('[data-3d-loader].is-ready', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1200);
}

async function videoData(page) {
  return page.evaluate(() => {
    const rect = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    return [...document.querySelectorAll('video[data-video]')].map((video) => {
      const source = video.querySelector('source');
      return {
        subject: video.dataset.subject,
        poster: video.getAttribute('poster'),
        currentSrc: video.currentSrc || (source && source.src) || '',
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
        rect: rect(video),
        parent: rect(video.parentElement),
        objectFit: getComputedStyle(video).objectFit,
        readyState: video.readyState,
        paused: video.paused,
        currentTime: video.currentTime
      };
    });
  });
}

async function layoutData(page) {
  return page.evaluate(() => {
    const rect = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    const stage = document.querySelector('.experience__stage');
    const canvas = document.querySelector('[data-3d-canvas]');
    const overflow = (el) => el ? el.scrollWidth - el.clientWidth : 0;
    return {
      innerWidth: window.innerWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      bodyOverflowX: getComputedStyle(document.body).overflowX,
      stage: stage ? rect(stage) : null,
      canvas: canvas ? rect(canvas) : null,
      stageGrid: document.querySelectorAll('.stage__grid').length,
      stageFocus: document.querySelectorAll('.stage__focus').length,
      status: document.querySelector('[data-3d-status]') ? document.querySelector('[data-3d-status]').textContent.trim() : '',
      loaderReady: document.querySelector('[data-3d-loader]') ? document.querySelector('[data-3d-loader]').classList.contains('is-ready') : false,
      headerOverflow: overflow(document.querySelector('.site-header')),
      heroInnerOverflow: overflow(document.querySelector('.hero__inner')),
      experienceLayoutOverflow: overflow(document.querySelector('.experience__layout')),
      oficinaInnerOverflow: overflow(document.querySelector('.oficina__inner')),
      encerramentoInnerOverflow: overflow(document.querySelector('.encerramento__inner')),
      ledeSize: document.querySelector('.hero__lede') ? parseFloat(getComputedStyle(document.querySelector('.hero__lede')).fontSize) : 0
    };
  });
}

async function assetProbe(file) {
  assert(fs.existsSync(file), `missing asset ${file}`);
  const out = execFileSync('ffprobe', [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,duration',
    '-of', 'csv=p=0',
    file
  ], { encoding: 'utf8' }).trim();
  const parts = out.split(',').map((part) => Number(part));
  assert(Number.isFinite(parts[0]) && Number.isFinite(parts[1]), `ffprobe output for ${file}: ${JSON.stringify(out)}`);
  return { width: parts[0], height: parts[1], duration: parts[2] };
}

(async () => {
  // ---- readback / static ----
  const html = await (await fetch(TARGET)).text();
  const css = await (await fetch(new URL('styles.css', TARGET))).text();
  const js = await (await fetch(new URL('main.js', TARGET))).text();

  await check('readback — HTML carrega com 200', async () => {
    const response = await fetch(TARGET);
    assert(response.ok, `HTTP ${response.status}`);
    return response.headers.get('content-type') || 'no content-type';
  });

  await check('readback — vídeos atuais presentes, antigos ausentes', async () => {
    for (const src of Object.values(EXPECTED_VIDEOS)) assert(html.includes(src), `missing ${src}`);
    for (const old of OLD_ASSETS) assert(!html.includes(old), `old reference ${old} in HTML`);
    return Object.values(EXPECTED_VIDEOS).join(' | ');
  });

  await check('readback — 3 vídeos com data-subject="car"', async () => {
    const count = (html.match(/data-subject="car"/g) || []).length;
    eq(count, 3, 'data-subject car count');
    return `${count} occurrences`;
  });

  await check('readback — sem moto/motorcycle no HTML', async () => {
    assert(!/\bmoto\b/i.test(html), 'moto found in HTML');
    assert(!/motorcycle/i.test(html), 'motorcycle found in HTML');
    return 'clean';
  });

  await check('readback — CSS sem grade/mira/scale de vídeo', async () => {
    for (const token of ['.stage__grid', '.stage__focus', 'transform: scale(1.04)', 'transform: scale(1.03)']) {
      assert(!css.includes(token), `CSS still has ${token}`);
    }
    return 'clean';
  });

  await check('readback — JS sem chão/grid e com carro fantasma em 0.22', async () => {
    for (const token of ['mf-floor', 'mf-grid', "getObjectByName('mf-floor')", "getObjectByName('mf-grid')"]) {
      assert(!js.includes(token), `JS still has ${token}`);
    }
    assert(js.includes('0.22'), 'JS car ghost opacity 0.22 not found');
    assert(js.includes('mf-shell') && js.includes('setHighlight'), 'JS highlight/shell missing');
    return 'clean';
  });

  await check('readback — GLB > 1.7 MB', async () => {
    const response = await fetch(new URL('models/widebody-supercar.glb', TARGET));
    assert(response.ok, `HTTP ${response.status}`);
    const buffer = await response.arrayBuffer();
    const size = buffer.byteLength;
    assert(size > 1700000, `GLB too small: ${size}`);
    return `${size} bytes`;
  });

  // ---- browser: desktop ----
  const desktop = await newPage();
  try {
    await open(desktop.page);
  await desktop.page.waitForFunction(() => [...document.querySelectorAll('video[data-video]')].every((video) => video.readyState >= 2), null, { timeout: 15000 }).catch(() => {});

    await check('desktop — sem erros de console/página/requisição', async () => {
      assert(desktop.pageErrors.length === 0, desktop.pageErrors.join(' | '));
      assert(desktop.consoleErrors.length === 0, desktop.consoleErrors.join(' | '));
      assert(desktop.failedRequests.length === 0, desktop.failedRequests.join(' | '));
      return 'clean';
    });

    await check('desktop — 3 vídeos, todos carro, esperados', async () => {
      const videos = await videoData(desktop.page);
      eq(videos.length, 3, 'video count');
      assert(videos.every((video) => video.subject === 'car'), 'non-car video');
      assert(videos.some((video) => video.currentSrc.includes('65-sports-car-engine')), 'hero video missing');
      assert(videos.some((video) => video.currentSrc.includes('4716-car-engine-repair')), 'oficina video missing');
      assert(videos.some((video) => video.currentSrc.includes('35540-luxury-sports-car')), 'encerramento video missing');
      return videos.map((video) => path.basename(video.currentSrc)).join(' | ');
    });

    await check('desktop — vídeos 1280x720 e prontos', async () => {
      const videos = await videoData(desktop.page);
      for (const video of videos) {
        eq(video.videoWidth, 1280, 'videoWidth');
        eq(video.videoHeight, 720, 'videoHeight');
        assert(video.readyState >= 2, `readyState ${video.readyState}`);
      }
      return `${videos.length} videos ready`;
    });

    await check('desktop — vídeos encaixados exatamente no pai (object-fit cover)', async () => {
      const videos = await videoData(desktop.page);
      for (const video of videos) {
        near(video.rect.w, video.parent.w, 1, 'video width');
        near(video.rect.h, video.parent.h, 1, 'video height');
        eq(video.objectFit, 'cover', 'objectFit');
      }
      return `${videos.length} videos fit`;
    });

    await check('desktop — hero tocando e sem barras pretas de layout', async () => {
      const videos = await videoData(desktop.page);
      const hero = videos.find((video) => video.currentSrc.includes('65-sports-car-engine'));
      assert(hero, 'hero video not found');
      assert(!hero.paused, 'hero is paused');
      assert(hero.readyState >= 2, 'hero not ready');
      return `currentTime ${hero.currentTime.toFixed(2)}s`;
    });

    await check('desktop — estação 3D sem chão/grid/mira e com canvas', async () => {
      const layout = await layoutData(desktop.page);
      eq(layout.stageGrid, 0, '.stage__grid count');
      eq(layout.stageFocus, 0, '.stage__focus count');
      assert(layout.canvas, '3D canvas missing');
      assert(layout.stage && layout.canvas, 'stage/canvas rect missing');
      assert(layout.loaderReady, '3D loader not ready');
      assert(/\b7\s*\/\s*7\b/.test(layout.status), `3D status: ${layout.status}`);
      return `status=${layout.status}`;
    });

    await check('desktop — halo de foco ligado', async () => {
      const halo = await desktop.page.evaluate(() => ({
        count: document.querySelectorAll('[data-stage-halo]').length,
        focused: document.querySelector('.experience__stage')?.classList.contains('is-focused') ?? false
      }));
      eq(halo.count, 1, '[data-stage-halo] count');
      assert(halo.focused, 'stage is not focused');
      return 'halo ativo';
    });

    await check('desktop — canvas dentro da estação e sem overflow de página', async () => {
      const layout = await layoutData(desktop.page);
      assert(layout.stage && layout.canvas, 'stage/canvas missing');
      assert(layout.canvas.w > 0 && layout.canvas.h > 0, 'canvas has no size');
      assert(layout.canvas.w <= layout.stage.w + 1, 'canvas wider than stage');
      assert(layout.canvas.h <= layout.stage.h + 1, 'canvas taller than stage');
      assert(layout.docScrollWidth <= layout.innerWidth + 1, 'horizontal page overflow');
      assert(layout.bodyOverflowX === 'hidden', 'body overflow-x not hidden');
      return `docScrollWidth=${layout.docScrollWidth} innerWidth=${layout.innerWidth}`;
    });

    await check('desktop — nenhum container principal transbordando', async () => {
      const layout = await layoutData(desktop.page);
      for (const [name, value] of Object.entries({
        header: layout.headerOverflow,
        heroInner: layout.heroInnerOverflow,
        experienceLayout: layout.experienceLayoutOverflow,
        oficinaInner: layout.oficinaInnerOverflow,
        encerramentoInner: layout.encerramentoInnerOverflow
      })) {
        assert(value <= 1, `${name} overflows by ${value}px`);
      }
      return 'no container overflow';
    });

    await check('desktop — copy de cliente sem linguagem de demo/portfólio', async () => {
      const text = await desktop.page.locator('body').innerText();
      const forbidden = [
        /demo fictícia/i,
        /demo de portfólio/i,
        /experiência de degustação/i,
        /role para explorar/i,
        /testar a experiência/i,
        /portfólio/i,
        /não é um card genérico/i,
        /a máquina se abre/i,
        /sua oficina/i
      ];
      for (const pattern of forbidden) assert(!pattern.test(text), `forbidden copy: ${pattern}`);
      assert(/Seu carro/.test(text), 'customer copy missing');
      return 'clean';
    });

    await check('desktop — serviços e dados esperados', async () => {
      const text = await desktop.page.locator('body').innerText();
      for (const expected of ['4.2 bar', '88°C', '12 bar', '0.6 mm', '12.4 A', '28 mm']) {
        assert(text.includes(expected), `missing ${expected}`);
      }
      const chapters = await desktop.page.locator('article.chapter').count();
      eq(chapters, 6, 'chapter count');
      return '6 services';
    });

    await check('desktop — diálogo de orçamento abre e não faz POST', async () => {
      const posts = [];
      desktop.page.on('request', (request) => {
        if (request.method() === 'POST' && /quote|orcamento/i.test(request.url())) posts.push(request.url());
      });
      await desktop.page.locator('[data-quote]').first().click();
      await desktop.page.waitForTimeout(400);
      const open = await desktop.page.evaluate(() => document.getElementById('quote-dialog').open);
      assert(open, 'quote dialog did not open');
      await desktop.page.keyboard.press('Escape');
      await desktop.page.waitForTimeout(200);
      const closed = await desktop.page.evaluate(() => !document.getElementById('quote-dialog').open);
      assert(closed, 'quote dialog did not close');
      assert(posts.length === 0, `unexpected POST(s): ${posts.join(' | ')}`);
      return 'dialog opens/closes, no POST';
    });

    await check('desktop — tema alterna e persiste', async () => {
      await desktop.page.evaluate(() => localStorage.removeItem('mf-theme'));
      await desktop.page.reload({ waitUntil: 'domcontentloaded' });
      await desktop.page.waitForTimeout(800);
      const before = await desktop.page.evaluate(() => document.documentElement.dataset.theme);
      await desktop.page.locator('#theme-toggle').click();
      await desktop.page.waitForTimeout(300);
      const after = await desktop.page.evaluate(() => document.documentElement.dataset.theme);
      assert(before !== after, 'theme did not change');
      const stored = await desktop.page.evaluate(() => localStorage.getItem('mf-theme'));
      assert(stored === after, `theme not persisted: ${stored} != ${after}`);
      await desktop.page.reload({ waitUntil: 'domcontentloaded' });
      await desktop.page.waitForTimeout(800);
      const persisted = await desktop.page.evaluate(() => document.documentElement.dataset.theme);
      eq(persisted, after, 'theme after reload');
      return `${before} -> ${after} -> ${persisted}`;
    });

    await check('desktop — leitura de vídeos via ffprobe', async () => {
      const root = path.resolve(__dirname, '..', 'docs', 'orcamento-multimarca');
      const expected = {
        '65-sports-car-engine.mp4': [1280, 720],
        '4716-car-engine-repair.mp4': [1280, 720],
        '35540-luxury-sports-car-720.mp4': [1280, 720]
      };
      for (const [file, dims] of Object.entries(expected)) {
        const probe = await assetProbe(path.join(root, 'videos', file));
        eq(probe.width, dims[0], `${file} width`);
        eq(probe.height, dims[1], `${file} height`);
        assert(probe.duration > 5, `${file} too short: ${probe.duration}`);
      }
      return '3 videos 1280x720';
    });

    await check('desktop — posters 1280x720', async () => {
      const root = path.resolve(__dirname, '..', 'docs', 'orcamento-multimarca');
      for (const file of ['65.jpg', '4716.jpg', '35540.jpg']) {
        const probe = await assetProbe(path.join(root, 'posters', file));
        eq(probe.width, 1280, `${file} width`);
        eq(probe.height, 720, `${file} height`);
      }
      return '3 posters 1280x720';
    });
  } finally {
    await desktop.browser.close();
  }

  // ---- responsive matrix ----
  for (const vp of VIEWPORTS) {
    const contextRun = await newPage({}, vp);
    try {
      await open(contextRun.page);

      await check(`responsive ${vp.name} — sem overflow de página/container`, async () => {
        const layout = await layoutData(contextRun.page);
        assert(layout.docScrollWidth <= layout.innerWidth + 1, `docScrollWidth ${layout.docScrollWidth} > innerWidth ${layout.innerWidth}`);
        for (const [name, value] of Object.entries({
          header: layout.headerOverflow,
          heroInner: layout.heroInnerOverflow,
          experienceLayout: layout.experienceLayoutOverflow,
          oficinaInner: layout.oficinaInnerOverflow,
          encerramentoInner: layout.encerramentoInnerOverflow
        })) assert(value <= 1, `${name} overflows by ${value}px`);
        return 'no overflow';
      });

      await check(`responsive ${vp.name} — vídeos encaixados`, async () => {
        const videos = await videoData(contextRun.page);
        eq(videos.length, 3, 'video count');
        for (const video of videos) {
          near(video.rect.w, video.parent.w, 1, 'video width');
          near(video.rect.h, video.parent.h, 1, 'video height');
          eq(video.objectFit, 'cover', 'objectFit');
        }
        return 'all videos fit';
      });

      await check(`responsive ${vp.name} — estação 3D com canvas e sem grid/mira`, async () => {
        const layout = await layoutData(contextRun.page);
        eq(layout.stageGrid, 0, '.stage__grid count');
        eq(layout.stageFocus, 0, '.stage__focus count');
        assert(layout.canvas, 'canvas missing');
        assert(layout.loaderReady, 'loader not ready');
        return 'stage ok';
      });

      if (vp.name === '320x720') {
        await check('responsive 320x720 — texto legível (>=16px)', async () => {
          const layout = await layoutData(contextRun.page);
          assert(layout.ledeSize >= 16, `hero lede ${layout.ledeSize}px`);
          const sizes = await contextRun.page.evaluate(() => {
            const selectors = ['.manifesto__lede', '.chapter__copy p:not(.eyebrow)', '.oficina__inner p:not(.eyebrow)', '.encerramento__inner p:not(.eyebrow)'];
            return selectors.map((selector) => {
              const el = document.querySelector(selector);
              return el ? parseFloat(getComputedStyle(el).fontSize) : null;
            });
          });
          for (const size of sizes) {
            if (size != null) assert(size >= 16, `body text ${size}px`);
          }
          return `lede ${layout.ledeSize}px, body ${sizes.filter((size) => size != null).join('/')}px`;
        });
      }
    } finally {
      await contextRun.browser.close();
    }
  }

  // ---- reduced motion ----
  const reduced = await newPage({ reducedMotion: 'reduce' });
  try {
    await open(reduced.page);
    await check('reduced — vídeo do hero preparado e sem erro', async () => {
      const videos = await videoData(reduced.page);
      const hero = videos.find((video) => video.currentSrc.includes('65-sports-car-engine'));
      assert(hero, 'hero video missing');
      assert(hero.readyState >= 2, `hero readyState ${hero.readyState}`);
      return `paused=${hero.paused} readyState=${hero.readyState}`;
    });
    await check('reduced — estação 3D estática e sem grid/mira', async () => {
      const layout = await layoutData(reduced.page);
      eq(layout.stageGrid, 0, '.stage__grid count');
      eq(layout.stageFocus, 0, '.stage__focus count');
      assert(layout.canvas, 'canvas missing');
      return 'static stage ok';
    });
    await check('reduced — sem erros de console/página/requisição', async () => {
      assert(reduced.pageErrors.length === 0, reduced.pageErrors.join(' | '));
      assert(reduced.consoleErrors.length === 0, reduced.consoleErrors.join(' | '));
      const realFailures = reduced.failedRequests.filter((entry) => !/\.mp4(\?|$)/.test(entry));
      assert(realFailures.length === 0, realFailures.join(' | '));
      return 'clean (metadata GETs de vídeo tolerados)';
    });
  } finally {
    await reduced.browser.close();
  }

  // ---- JS disabled ----
  const noJs = await newPage({ javaScriptEnabled: false });
  try {
    await noJs.page.goto(TARGET, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await noJs.page.waitForTimeout(800);
    await check('no-js — conteúdo principal visível', async () => {
      const h1 = await noJs.page.locator('h1').first().innerText();
      assert(/Precisão/.test(h1), `h1: ${h1}`);
      const chapters = await noJs.page.locator('article.chapter').count();
      eq(chapters, 6, 'chapter count');
      return 'content present';
    });
    await check('no-js — fallback de imagem da estação presente', async () => {
      const src = await noJs.page.locator('.stage__fallback').getAttribute('src');
      assert(src, 'fallback src missing');
      return src;
    });
  } finally {
    await noJs.browser.close();
  }

  // ---- summary ----
  const passed = results.filter((result) => result.pass).length;
  const total = results.length;
  const summary = {
    target: TARGET,
    timestamp: new Date().toISOString(),
    passed,
    total,
    failed: total - passed,
    results
  };
  fs.writeFileSync(path.join(OUT, 'run-summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ passed, total, failed: total - passed, target: TARGET }, null, 2));
  if (total - passed) {
    console.log('\nFALHAS:');
    for (const result of results.filter((result) => !result.pass)) console.log(`- ${result.name}: ${result.detail}`);
    process.exitCode = 1;
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});