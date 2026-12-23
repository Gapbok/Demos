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

  await check('readback — 9 vídeos com data-subject="car"', async () => {
      const count = (html.match(/data-subject="car"/g) || []).length;
      eq(count, 9, 'data-subject car count');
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

  await check('readback — 3D fora do build, sem canvas/stage/chapters', async () => {
      for (const token of ['main.js', 'importmap', 'data-3d-stage', 'stage__canvas', 'class="chapter"', 'article.chapter']) {
        assert(!html.includes(token), `HTML still has ${token}`);
      }
      return '3D fora do build';
    });

  await check('readback — modelos 3D continuam fora do build', async () => {
      assert(html.includes('models/widebody-supercar.glb') === false, 'HTML references a GLB');
      const response = await fetch(new URL('models/widebody-supercar.glb', TARGET));
      assert(response.ok, `HTTP ${response.status}`);
      const buffer = await response.arrayBuffer();
      assert(buffer.byteLength > 1700000, `GLB too small: ${buffer.byteLength}`);
      return `${buffer.byteLength} bytes, fora do HTML`;
    });

  // ---- browser: desktop ----
  const desktop = await newPage();
  try {
    await open(desktop.page);
  await desktop.page.waitForFunction(() => [...document.querySelectorAll('video[data-video]')].every((video) => video.readyState >= 2), null, { timeout: 15000 }).catch(() => {});

    await check('desktop — sem erros de console/página/requisição', async () => {
      assert(desktop.pageErrors.length === 0, desktop.pageErrors.join(' | '));
            assert(desktop.consoleErrors.length === 0, desktop.consoleErrors.join(' | '));
            const realFailures = desktop.failedRequests.filter((entry) => !/\.mp4(\?|$)/.test(entry));
            assert(realFailures.length === 0, realFailures.join(' | '));
            return 'clean (metadata GETs de vídeo tolerados)';
    });

    await check('desktop — 9 vídeos, todos carro, esperados', async () => {
          const videos = await videoData(desktop.page);
          eq(videos.length, 9, 'video count');
          assert(videos.every((video) => video.subject === 'car'), 'non-car video');
          for (const file of ['65-sports-car-engine', '4716-car-engine-repair', '35540-luxury-sports-car', '24193', '15056', '24815', '33324']) {
            assert(videos.some((video) => video.currentSrc.includes(file)), `missing ${file}`);
          }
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

    await check('desktop — sem 3D/canvas/halo e sem overflow', async () => {
          const layout = await desktop.page.evaluate(() => ({
            canvas: Boolean(document.querySelector('[data-3d-canvas]')),
            stage: Boolean(document.querySelector('[data-3d-stage]')),
            halo: document.querySelectorAll('[data-stage-halo]').length,
            overflow: document.documentElement.scrollWidth - window.innerWidth
          }));
          assert(!layout.canvas && !layout.stage, '3D canvas/stage present');
          eq(layout.halo, 0, '[data-stage-halo] count');
          assert(layout.overflow <= 0, `page overflow ${layout.overflow}`);
          return 'sem 3D/overflow';
              });

              await check('desktop — sem overflow de página', async () => {
                const layout = await layoutData(desktop.page);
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
      const parts = await desktop.page.locator('article.part').count();
            eq(parts, 6, 'part count');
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
        eq(videos.length, 9, 'video count');
        for (const video of videos) {
          near(video.rect.w, video.parent.w, 1, 'video width');
          near(video.rect.h, video.parent.h, 1, 'video height');
          eq(video.objectFit, 'cover', 'objectFit');
        }
        return 'all videos fit';
      });

      await check(`responsive ${vp.name} — sem 3D e 6 partes`, async () => {
              const data = await contextRun.page.evaluate(() => ({
                canvas: Boolean(document.querySelector('[data-3d-canvas]')),
                stage: Boolean(document.querySelector('[data-3d-stage]')),
                parts: document.querySelectorAll('article.part').length
              }));
              assert(!data.canvas && !data.stage, '3D canvas/stage present');
              eq(data.parts, 6, 'part count');
              return 'sem 3D/6 parts';
            });

      if (vp.name === '320x720') {
        await check('responsive 320x720 — texto legível (>=16px)', async () => {
          const layout = await layoutData(contextRun.page);
          assert(layout.ledeSize >= 16, `hero lede ${layout.ledeSize}px`);
          const sizes = await contextRun.page.evaluate(() => {
            const selectors = ['.manifesto__lede', '.part__copy p:not(.eyebrow)', '.oficina__inner p:not(.eyebrow)', '.encerramento__inner p:not(.eyebrow)'];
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
    await check('reduced — sem 3D/grid/mira', async () => {
          const data = await reduced.page.evaluate(() => ({
            canvas: Boolean(document.querySelector('[data-3d-canvas]')),
            stage: Boolean(document.querySelector('[data-3d-stage]')),
            grid: document.querySelectorAll('.stage__grid').length,
            focus: document.querySelectorAll('.stage__focus').length
          }));
          assert(!data.canvas && !data.stage, '3D canvas/stage present');
          eq(data.grid, 0, '.stage__grid count');
          eq(data.focus, 0, '.stage__focus count');
          return 'sem 3D';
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
      const parts = await noJs.page.locator('article.part').count();
            eq(parts, 6, 'part count');
            return 'content present';
          });
          await check('no-js — poster/vídeo da peça presente', async () => {
            const poster = await noJs.page.locator('.part__media video').first().getAttribute('poster');
            assert(poster, 'poster missing');
            return poster;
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