import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4000';
const CHROME =
  process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const errors = [];
const results = [];

function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? 'PASS' : 'FAIL'} ${name}${condition ? '' : ` — ${detail}`}`);
}

// Login through the actual Angular form, using a demo-account shortcut.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(`login: ${error.message}`));
  await page.goto(`${BASE}/admin/login`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Администратор/ }).click();
  await page.waitForURL(/\/admin\/dashboard/, { timeout: 15000 });
  check('admin form login works', page.url().includes('/dashboard'));
  await context.close();
}

// Create and delete a product through the admin modal.
{
  const login = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin@krastech.ru', password: 'Admin123!' })
  }).then((response) => response.json());

  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addInitScript((token) => localStorage.setItem('kt_token', token), login.token);
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(`products: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`products console: ${message.text()}`);
  });
  await page.goto(`${BASE}/admin/products`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Добавить товар/ }).click();
  const modal = page.locator('.modal');
  await modal.waitFor();
  await modal.locator('input[formcontrolname="title"]').fill('UI Test Speaker');
  await modal.locator('input[formcontrolname="brand"]').fill('KrasTech Test');
  await modal.locator('input[formcontrolname="price"]').fill('12345');
  await modal.locator('input[formcontrolname="oldPrice"]').fill('15000');
  await modal.locator('input[formcontrolname="stock"]').fill('3');
  await modal.locator('input[formcontrolname="short"]').fill('Проверка формы');
  await modal.locator('textarea[formcontrolname="description"]').fill('Товар, созданный из UI.');
  await page.getByRole('button', { name: 'Создать товар' }).click();
  await page.waitForSelector('.admin-toast--success', { timeout: 10000 });
  await page.waitForTimeout(600);
  const row = page.locator('tr', { hasText: 'UI Test Speaker' });
  check('product created through modal', (await row.count()) === 1);

  await page.getByRole('button', { name: 'Удалить UI Test Speaker' }).click();
  await page.waitForSelector('.confirm');
  await page.getByRole('button', { name: 'Удалить', exact: true }).click();
  await page.waitForTimeout(800);
  check('product deleted through modal', (await page.locator('tr', { hasText: 'UI Test Speaker' }).count()) === 0);
  await context.close();
}

await browser.close();
console.log(`\n${results.filter((item) => item.ok).length}/${results.length} checks passed`);
if (errors.length) {
  console.log(errors.join('\n'));
  process.exitCode = 1;
}
if (results.some((item) => !item.ok)) process.exitCode = 1;
