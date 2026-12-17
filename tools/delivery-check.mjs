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
  body: JSON.stringify({ email: 'ekaterina@example.com', password: 'User123!' })
}).then((response) => response.json());
if (!session.token) {
  console.error('No token', session);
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

await page.goto(`${BASE}/product/mx-master-3s`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /В корзину/ }).click();
await page.waitForTimeout(500);
await page.goto(`${BASE}/checkout`, { waitUntil: 'networkidle' });
await page.waitForSelector('.delivery-map__leaflet', { timeout: 15000 });
await page.waitForSelector('.leaflet-tile-loaded', { timeout: 20000 }).catch(() => undefined);
await page.waitForSelector('.delivery-eta', { timeout: 15000 });
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(OUT, 'delivery-checkout.png'), fullPage: true });
console.log('saved delivery-checkout.png');
console.log('quote:', await page.locator('.delivery-eta strong').innerText());
console.log('nearest:', await page.locator('.nearest-pickup > strong').innerText());

await page.locator('.option-card').filter({ hasText: 'Самовывоз' }).click();
await page.waitForSelector('.pickup-option', { timeout: 15000 });
await page.waitForTimeout(700);
console.log('pickup points:', await page.locator('.pickup-option').count());
console.log('pickup times:', await page.locator('.pickup-option__body small').allInnerTexts());
await page.locator('.pickup-option').filter({ hasText: 'Центр' }).click();
await page.waitForTimeout(600);
console.log('selected pickup:', await page.locator('.nearest-pickup > strong').innerText());
await page.screenshot({ path: path.join(OUT, 'delivery-checkout-pickup.png'), fullPage: true });
console.log('saved delivery-checkout-pickup.png');

if (process.env.SKIP_ORDER !== '1') {
  await page.locator('.checkout-summary button[type="submit"]').click();
  await page.waitForURL(/\/orders\?new=/, { timeout: 15000 });
  await page.waitForSelector('.order-success', { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, 'delivery-order-success.png'), fullPage: true });
  console.log('order success:', await page.locator('.order-success h2').innerText());
  console.log('order delivery:', await page.locator('.order-info').first().locator('div').first().innerText());
}
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
