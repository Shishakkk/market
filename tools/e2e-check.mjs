import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4000';
const CHROME =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT = path.resolve('screenshots');
fs.mkdirSync(OUT, { recursive: true });

async function apiLogin(email, password) {
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data = await response.json();
  if (!data.token) throw new Error(`Login failed for ${email}: ${JSON.stringify(data)}`);
  return data.token;
}

const customerToken = await apiLogin('anna@example.com', 'User123!');
const adminToken = await apiLogin('admin@krastech.ru', 'Admin123!');
const managerToken = await apiLogin('manager@krastech.ru', 'Manager123!');

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const results = [];
const errors = [];

function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition), detail });
  if (!condition) console.error(`FAIL ${name} ${detail}`);
  else console.log(`PASS ${name}`);
}

function watch(page, label) {
  page.on('pageerror', (error) => errors.push(`${label}: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('favicon')) {
      errors.push(`${label} console: ${message.text()}`);
    }
  });
}

// ── Customer purchase flow ────────────────────────────────────────────────
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  watch(page, 'customer');
  await page.goto(`${BASE}/catalog`, { waitUntil: 'networkidle' });
  await page.locator('.product-card__title a').first().click();
  await page.waitForSelector('.product-info__buy');
  check('product page opened', page.url().includes('/product/'));

  await page.getByRole('button', { name: 'В корзину', exact: true }).click();
  await page.waitForSelector('.cart-drawer');
  await page.waitForTimeout(350);
  check('cart drawer opens after add', await page.locator('.cart-drawer').isVisible());
  await page.screenshot({ path: path.join(OUT, '24-cart-drawer.png'), fullPage: false });

  await page.getByRole('link', { name: /Оформить заказ/ }).click();
  await page.waitForURL(/\/login\?next=/);
  check('checkout redirects guest to login', page.url().includes('/login?next='));

  await page.getByRole('button', { name: /Покупатель/ }).click();
  await page.waitForURL(/\/checkout/);
  await page.waitForSelector('.checkout-form');
  check('customer login returns to checkout', page.url().includes('/checkout'));

  await page.getByPlaceholder('Улица, дом, квартира').fill('ул. Тверская, 18, кв. 42');
  await page.getByPlaceholder('Промокод').fill('KT10');
  await page.getByRole('button', { name: 'Применить' }).click();
  check('promo applies', await page.locator('.promo__success').isVisible());
  await page.screenshot({ path: path.join(OUT, '15-checkout.png'), fullPage: true });

  await page.getByRole('button', { name: /Подтвердить заказ/ }).click();
  await page.waitForURL(/\/orders\?new=/, { timeout: 15000 });
  await page.waitForSelector('.order-success');
  check('order placed', await page.locator('.order-success').isVisible());
  await page.screenshot({ path: path.join(OUT, '16-order-success.png'), fullPage: true });
  await context.close();
}

// ── Admin UI: modal, order details, log details ───────────────────────────
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addInitScript((token) => localStorage.setItem('kt_token', token), adminToken);
  const page = await context.newPage();
  watch(page, 'admin');
  await page.goto(`${BASE}/admin/products`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.admin-table');
  check('admin products loaded', (await page.locator('.admin-table tbody tr').count()) >= 16);

  await page.getByRole('button', { name: /Добавить товар/ }).click();
  await page.waitForSelector('.modal');
  await page.waitForTimeout(400);
  check('product modal opens', await page.locator('.modal').isVisible());
  await page.screenshot({ path: path.join(OUT, '17-admin-product-modal.png'), fullPage: false });
  await page.getByRole('button', { name: 'Отмена' }).click();

  await page.goto(`${BASE}/admin/orders`, { waitUntil: 'networkidle' });
  await page.locator('.admin-order__row').first().click();
  check('order details expand', await page.locator('.admin-order__details').isVisible());
  await page.screenshot({ path: path.join(OUT, '18-admin-order-detail.png'), fullPage: true });

  await page.goto(`${BASE}/admin/logs`, { waitUntil: 'networkidle' });
  await page.locator('.log-row__main').first().click();
  check('audit details expand', await page.locator('.log-details').isVisible());
  await page.screenshot({ path: path.join(OUT, '19-admin-log-detail.png'), fullPage: true });
  await context.close();
}

// ── Manager read-only UI and customer denial ──────────────────────────────
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addInitScript((token) => localStorage.setItem('kt_token', token), managerToken);
  const page = await context.newPage();
  watch(page, 'manager');
  await page.goto(`${BASE}/admin/products`, { waitUntil: 'networkidle' });
  check(
    'manager cannot see create button',
    (await page.getByRole('button', { name: /Добавить товар/ }).count()) === 0
  );
  check(
    'manager sees read-only notice',
    (await page.locator('.readonly-note').innerText()).includes('Режим просмотра')
  );
  await page.goto(`${BASE}/admin/users`, { waitUntil: 'networkidle' });
  check('manager has no role selects', (await page.locator('.role-control select').count()) === 0);
  await context.close();
}

{
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addInitScript((token) => localStorage.setItem('kt_token', token), customerToken);
  const page = await context.newPage();
  watch(page, 'customer-admin');
  await page.goto(`${BASE}/admin/`, { waitUntil: 'networkidle' });
  check('customer denied admin panel', page.url().includes('/login'));
  await context.close();
}

// ── Admin login screen (anonymous) ────────────────────────────────────────
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  watch(page, 'admin-login');
  await page.goto(`${BASE}/admin/login`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.auth-admin');
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, '23-admin-login.png'), fullPage: false });
  check('admin login screen renders', await page.locator('.auth-admin__form').isVisible());
  await context.close();
}

// ── Mobile navigation ─────────────────────────────────────────────────────
{
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    deviceScaleFactor: 2
  });
  const page = await context.newPage();
  watch(page, 'mobile');
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '20-mobile-top.png'), fullPage: false });
  await page.getByRole('button', { name: 'Открыть меню' }).click();
  await page.waitForSelector('.mobile-menu');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, '21-mobile-menu.png'), fullPage: false });
  check('mobile menu opens', await page.locator('.mobile-menu').isVisible());

  // Trigger lazy loading of the entire page before a full-page capture.
  await page.getByRole('button', { name: 'Закрыть меню' }).click();
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, '22-home-mobile-full.png'), fullPage: true });
  await context.close();
}

await browser.close();
fs.writeFileSync(path.join(OUT, 'e2e-results.json'), JSON.stringify({ results, errors }, null, 2));
console.log(`\n${results.filter((item) => item.ok).length}/${results.length} checks passed`);
if (errors.length) {
  console.log(`\n${errors.length} console/page errors:\n${errors.join('\n')}`);
  process.exitCode = 1;
} else {
  console.log('No console/page errors');
}
if (results.some((item) => !item.ok)) process.exitCode = 1;
