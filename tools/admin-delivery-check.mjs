import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4000';
const CHROME =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT = path.resolve('screenshots');
fs.mkdirSync(OUT, { recursive: true });

const session = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'admin@krastech.ru', password: 'Admin123!' })
}).then((response) => response.json());
if (!session.token) {
  console.error('No admin token', session);
  process.exit(1);
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.addInitScript((token) => localStorage.setItem('kt_token', token), session.token);
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error' && !message.text().includes('favicon')) errors.push(message.text());
});

for (const [url, name] of [
  ['/admin/warehouses', 'admin-warehouses'],
  ['/admin/delivery', 'admin-delivery']
]) {
  await page.goto(`${BASE}${url}`, { waitUntil: 'networkidle' });
  if (url.includes('delivery')) {
    await page.waitForSelector('.delivery-map-leaflet .leaflet-tile-loaded', { timeout: 20000 });
    await page.waitForTimeout(900);
  } else {
    await page.waitForTimeout(900);
  }
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  console.log('saved', name);
  console.log('title:', await page.locator('.admin-topbar__title h1').innerText());
  console.log('body snippet:', (await page.locator('.admin-content').innerText()).slice(0, 220).replace(/\n/g, ' | '));
}
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
