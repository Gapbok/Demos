const { chromium } = require('playwright');
const path = require('path');

const OUT = path.join(__dirname, 'evidence/review');
const TARGET = process.env.TARGET || 'http://127.0.0.1:8002/index.html';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await page.goto(TARGET, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('[data-3d-loader]')?.classList.contains('is-ready'), null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1500);

  const keys = await page.$$eval('.chapter', (nodes) => nodes.map((node) => node.dataset.service));
  for (const key of keys) {
    await page.evaluate((service) => {
      const chapter = document.querySelector(`.chapter[data-service="${service}"]`);
      const rect = chapter.getBoundingClientRect();
      window.scrollBy(0, rect.top - window.innerHeight * 0.45);
    }, key);
    await page.waitForTimeout(2200);
    const out = path.join(OUT, `explosion-${key}.png`);
    await page.screenshot({ path: out });
    console.log(key, out);
  }
  await browser.close();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});