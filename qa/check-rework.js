const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUT = process.env.OUT || path.join(__dirname, 'evidence/review');
const TARGET = process.env.TARGET || 'http://127.0.0.1:8002/index.html';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, colorScheme: 'dark' });
  const consoleErrors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => consoleErrors.push(String(err)));

  await page.goto(TARGET, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForSelector('[data-3d-loader].is-ready', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(2500);

  const data = await page.evaluate(() => {
    const rectOf = (el) => {
      const r = el.getBoundingClientRect();
      return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
    };
    const videos = [...document.querySelectorAll('video[data-video]')].map((v) => {
      const src = v.currentSrc || v.querySelector('source')?.src || '';
      return {
        subject: v.dataset.subject,
        poster: v.getAttribute('poster'),
        currentSrc: src,
        videoWidth: v.videoWidth,
        videoHeight: v.videoHeight,
        rect: rectOf(v),
        parent: rectOf(v.parentElement),
        objectFit: getComputedStyle(v).objectFit,
        currentTime: +v.currentTime.toFixed(2),
        paused: v.paused,
        readyState: v.readyState,
        loadedMetadata: v.readyState >= 1
      };
    });
    const stage = document.querySelector('.experience__stage');
    const canvas = document.querySelector('[data-3d-canvas]');
    return {
      title: document.title,
      videos,
      stage: stage ? {
        rect: rectOf(stage),
        grid: document.querySelectorAll('.stage__grid').length,
        focus: document.querySelectorAll('.stage__focus').length,
        canvas: !!canvas,
        canvasRect: canvas ? rectOf(canvas) : null
      } : null,
      bodyOverflowX: getComputedStyle(document.body).overflowX,
      docScrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth
    };
  });

  await page.screenshot({ path: path.join(OUT, '01-hero.png'), fullPage: false });
  await page.locator('#oficina').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(OUT, '02-oficina.png'), fullPage: false });
  await page.locator('#orcamento').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(OUT, '04-encerramento.png'), fullPage: false });
  await page.locator('#servicos').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: path.join(OUT, '03-servicos.png'), fullPage: false });
  await page.locator('#servicos').evaluate((el) => window.scrollTo(0, el.offsetTop));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(OUT, '03-servicos-carro.png'), fullPage: false });
  await page.locator('article.chapter').nth(2).scrollIntoViewIfNeeded();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(OUT, '05-estacao-explicada.png'), fullPage: false });
  await page.locator('#servicos').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: path.join(OUT, '05-estacao.png'), fullPage: false });

  const summary = { consoleErrors, data };
  fs.writeFileSync(path.join(OUT, 'check.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  await browser.close();
})().catch((err) => { console.error(err); process.exit(1); });