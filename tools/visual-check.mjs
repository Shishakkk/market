import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4000';
const CHROME =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT = path.resolve('screenshots');
fs.mkdirSync(OUT, { recursive: true });

const login = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'admin@krastech.ru', password: 'Admin123!' })
}).then((response) => response.json());

const customer = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'anna@example.com', password: 'User123!' })
}).then((response) => response.json());

if (!login.token || !customer.token) {
  console.error('Cannot login to API:', login, customer);
  process.exit(1);
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const errors = [];

async function shot(context, url, name, options = {}) {
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(`${name}: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('favicon')) {
      errors.push(`${name} console: ${message.text()}`);
    }
  });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(900);
  if (options.fullPage ?? true) {
    await page.evaluate(async () => {
      const step = window.innerHeight * 0.75;
      for (let y = 0; y < document.body.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((resolve) => setTimeout(resolve, 90));
      }
      // Большие PNG-фото товаров декодируются лениво; для полноэкранного
      // скриншота принудительно декодируем все изображения.
      await Promise.all(
        Array.from(document.images).map((image) => image.decode().catch(() => undefined))
      );
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(600);
  }
  await page.screenshot({
    path: path.join(OUT, `${name}.png`),
    fullPage: options.fullPage ?? true
  });
  console.log(`saved ${name}.png`);
  await page.close();
}

const desktop = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1
});
await desktop.addInitScript((token) => {
  localStorage.setItem('kt_token', token);
}, login.token);

await shot(desktop, `${BASE}/`, '01-home', { fullPage: true });
await shot(desktop, `${BASE}/catalog`, '02-catalog', { fullPage: true });
await shot(desktop, `${BASE}/product/sony-wh1000xm6`, '03-product', { fullPage: true });
await desktop.close();

const customerContext = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1
});
await customerContext.addInitScript((token) => {
  localStorage.setItem('kt_token', token);
}, customer.token);

await shot(customerContext, `${BASE}/cart`, '04-cart-empty', { fullPage: false });
await shot(customerContext, `${BASE}/account`, '05-account', { fullPage: true });
await shot(customerContext, `${BASE}/orders`, '06-orders', { fullPage: true });
await customerContext.close();

const adminContext = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1
});
await adminContext.addInitScript((token) => {
  localStorage.setItem('kt_token', token);
}, login.token);

await shot(adminContext, `${BASE}/admin/`, '07-admin-dashboard', { fullPage: true });
await shot(adminContext, `${BASE}/admin/products`, '08-admin-products', { fullPage: true });
await shot(adminContext, `${BASE}/admin/orders`, '09-admin-orders', { fullPage: true });
await shot(adminContext, `${BASE}/admin/users`, '10-admin-users', { fullPage: true });
await shot(adminContext, `${BASE}/admin/logs`, '11-admin-logs', { fullPage: true });
await adminContext.close();

const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: true
});
await shot(mobile, `${BASE}/`, '12-home-mobile', { fullPage: true });
await shot(mobile, `${BASE}/catalog`, '13-catalog-mobile', { fullPage: true });
await mobile.close();

const anonymous = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await shot(anonymous, `${BASE}/login`, '14-login', { fullPage: false });
await anonymous.close();

await browser.close();
fs.writeFileSync(path.join(OUT, 'errors.json'), JSON.stringify(errors, null, 2));
console.log(errors.length ? `\n${errors.length} console/page errors` : '\nNo console errors');
if (errors.length) console.log(errors.join('\n'));
