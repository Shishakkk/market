import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { createInMemoryRepos } from './inMemoryRepos.js';

let server;
let baseUrl;
let closeApp;
let repos;

async function req(method, path, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
}

async function loginAs(email, password) {
  const r = await req('POST', '/api/auth/login', { body: { email, password } });
  assert.equal(r.status, 200, `login failed for ${email}: ${r.text}`);
  return r.json;
}

before(async () => {
  repos = createInMemoryRepos();
  const config = loadConfig({
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '0',
    AUTH_SECRET: 'test-integration-secret-key-at-least-32-chars'
  });
  const created = createApp({ config, repos });
  closeApp = created.close;
  server = http.createServer(created.app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  closeApp?.();
  await new Promise((resolve) => server.close(resolve));
});

describe('System, OpenAPI & Security Headers', () => {
  it('GET /api/health возвращает состояние API и MSSQL, а заголовки включают CSP', async () => {
    const r = await req('GET', '/api/health');
    assert.equal(r.status, 200);
    assert.equal(r.json.ok, true);
    assert.equal(r.json.database, 'mssql');
    assert.ok(r.json.products >= 16);
    assert.equal(r.json.warehouses, 5);
    assert.equal(r.json.pickupPoints, 15);
    assert.ok(r.headers.get('content-security-policy'));
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  });

  it('GET /api/openapi.json и /api/docs отдают Swagger-документацию', async () => {
    const spec = await req('GET', '/api/openapi.json');
    assert.equal(spec.status, 200);
    assert.equal(spec.json.openapi, '3.0.3');
    assert.ok(spec.json.paths['/api/orders']);

    const docs = await req('GET', '/api/docs/');
    assert.equal(docs.status, 200);
    assert.match(docs.text, /swagger/i);
  });
});

describe('Auth, Refresh Rotation, Revocation, Password Change & Profile (Красноярск)', () => {
  it('регистрирует пользователя, обновляет профиль на Красноярск, ротирует refresh-токен и отзывает сессию при logout', async () => {
    const reg = await req('POST', '/api/auth/register', {
      body: {
        name: 'Дмитрий Тестов',
        email: 'dmitry@example.com',
        password: 'Password123',
        city: 'Новосибирск'
      }
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.json.token);
    assert.ok(reg.json.refreshToken);

    // Обновление города профиля на Красноярск (раньше было багом в тексте ошибки)
    const patch = await req('PATCH', '/api/auth/profile', {
      token: reg.json.token,
      body: { city: 'Красноярск', address: 'пр. Мира, 50' }
    });
    assert.equal(patch.status, 200);
    assert.equal(patch.json.user.city, 'Красноярск');

    // Ротация refresh-токена
    const refreshed = await req('POST', '/api/auth/refresh', {
      body: { refreshToken: reg.json.refreshToken }
    });
    assert.equal(refreshed.status, 200);
    assert.ok(refreshed.json.token);
    assert.notEqual(refreshed.json.refreshToken, reg.json.refreshToken);

    // Повторное использование старого refresh-токена запрещено
    const replay = await req('POST', '/api/auth/refresh', {
      body: { refreshToken: reg.json.refreshToken }
    });
    assert.equal(replay.status, 401);

    // Logout реально отзывает текущий access-токен
    const out = await req('POST', '/api/auth/logout', { token: refreshed.json.token });
    assert.equal(out.status, 204);

    const afterLogout = await req('GET', '/api/auth/me', { token: refreshed.json.token });
    assert.equal(afterLogout.status, 401);
  });

  it('смена пароля отзывает старые сессии и позволяет войти с новым паролем', async () => {
    const login = await loginAs('anna@example.com', 'User123!');
    const ch = await req('POST', '/api/auth/change-password', {
      token: login.token,
      body: { currentPassword: 'User123!', newPassword: 'NewUser456!' }
    });
    assert.equal(ch.status, 200);
    assert.ok(ch.json.token);

    // Старый токен недействителен
    const oldMe = await req('GET', '/api/auth/me', { token: login.token });
    assert.equal(oldMe.status, 401);

    // Старый пароль больше не подходит
    const badLogin = await req('POST', '/api/auth/login', {
      body: { email: 'anna@example.com', password: 'User123!' }
    });
    assert.equal(badLogin.status, 401);

    // Новый пароль работает
    const goodLogin = await loginAs('anna@example.com', 'NewUser456!');
    assert.equal(goodLogin.user.email, 'anna@example.com');
  });

  it('POST /api/events требует авторизацию и валидирует события', async () => {
    const anon = await req('POST', '/api/events', { body: { action: 'page.view' } });
    assert.equal(anon.status, 401);

    const user = await loginAs('ekaterina@example.com', 'User123!');
    const ok = await req('POST', '/api/events', {
      token: user.token,
      body: { action: 'page.view', meta: { page: '/catalog' } }
    });
    assert.ok(ok.status === 200 || ok.status === 202 || ok.status === 204);
  });
});

describe('RBAC, User Blocking & Last Admin Protection', () => {
  it('ограничивает доступ по ролям, блокирует пользователя и защищает последнего админа', async () => {
    const customer = await loginAs('ekaterina@example.com', 'User123!');
    const manager = await loginAs('manager@krastech.ru', 'Manager123!');
    const admin = await loginAs('admin@krastech.ru', 'Admin123!');

    // Покупатель не может открыть админ-статистику
    assert.equal((await req('GET', '/api/admin/stats', { token: customer.token })).status, 403);

    // Менеджер видит статистику, но не может менять роли/статусы пользователей
    assert.equal((await req('GET', '/api/admin/stats', { token: manager.token })).status, 200);
    assert.equal(
      (await req('PATCH', '/api/admin/users/u-ekaterina/status', {
        token: manager.token,
        body: { status: 'blocked' }
      })).status,
      403
    );

    // Админ не может разжаловать или заблокировать самого себя / последнего админа
    assert.equal(
      (await req('PATCH', '/api/admin/users/u-admin/role', {
        token: admin.token,
        body: { role: 'manager' }
      })).status,
      409
    );
    assert.equal(
      (await req('PATCH', '/api/admin/users/u-admin/status', {
        token: admin.token,
        body: { status: 'blocked' }
      })).status,
      409
    );

    // Блокировка покупателя отзывает его сессию и запрещает вход
    const blk = await req('PATCH', '/api/admin/users/u-ekaterina/status', {
      token: admin.token,
      body: { status: 'blocked' }
    });
    assert.equal(blk.status, 200);
    assert.equal(blk.json.user.status, 'blocked');
    assert.equal((await req('GET', '/api/auth/me', { token: customer.token })).status, 401);
    assert.equal(
      (await req('POST', '/api/auth/login', {
        body: { email: 'ekaterina@example.com', password: 'User123!' }
      })).status,
      403
    );

    // Разблокируем обратно
    const unblk = await req('PATCH', '/api/admin/users/u-ekaterina/status', {
      token: admin.token,
      body: { status: 'active' }
    });
    assert.equal(unblk.status, 200);
  });
});

describe('Catalog, Archive, Favorites & Delivery', () => {
  it('управляет избранным и архивацией товара (soft-hide is_active)', async () => {
    const admin = await loginAs('admin@krastech.ru', 'Admin123!');
    const customer = await loginAs('ekaterina@example.com', 'User123!');

    const list = await req('GET', '/api/products');
    assert.equal(list.status, 200);
    const firstId = list.json.items[0].id;

    // Избранное
    const favAdd = await req('POST', `/api/favorites/${firstId}`, { token: customer.token });
    assert.ok(favAdd.status === 200 || favAdd.status === 201);
    assert.ok(favAdd.json.items.includes(firstId));

    const favDel = await req('DELETE', `/api/favorites/${firstId}`, { token: customer.token });
    assert.equal(favDel.status, 200);
    assert.equal(favDel.json.items.includes(firstId), false);

    // Создание и архивация товара
    const created = await req('POST', '/api/admin/products', {
      token: admin.token,
      body: {
        title: 'Тестовый Смартфон КТ-1',
        brand: 'KrasTech',
        category: 'smartphones',
        price: 29990,
        stock: 12
      }
    });
    assert.equal(created.status, 201);
    const newId = created.json.product.id;

    const arch = await req('PATCH', `/api/admin/products/${newId}/archive`, {
      token: admin.token,
      body: { active: false }
    });
    assert.equal(arch.status, 200);

    // Скрыт на витрине, но виден в админке
    assert.equal((await req('GET', `/api/products/${newId}`)).status, 404);
    const adminProds = await req('GET', '/api/admin/products', { token: admin.token });
    assert.ok(adminProds.json.items.some((p) => p.id === newId));
  });

  it('рассчитывает доставку для Красноярска', async () => {
    const est = await req(
      'GET',
      '/api/delivery/estimate?city=' + encodeURIComponent('Красноярск') + '&address=' + encodeURIComponent('пр. Мира, 91') + '&items=' + encodeURIComponent(repos._raw.products[0].id + ':1')
    );
    assert.equal(est.status, 200);
    const destCity = est.json.quote?.destination?.city;
    assert.equal(destCity, 'Красноярск');
  });
});

describe('Orders: Duplicate Limit, Stock Deduction, Customer Cancel & UTC+7 Stats', () => {
  it('блокирует обход лимита 10 шт., списывает и возвращает остатки при отмене и считает статистику в UTC+7', async () => {
    const customer = await loginAs('ekaterina@example.com', 'User123!');
    const manager = await loginAs('manager@krastech.ru', 'Manager123!');

    const prods = await req('GET', '/api/products');
    const target = prods.json.items.find((p) => p.stock >= 5);
    assert.ok(target, 'нужен товар с остатком >= 5');
    const stockBefore = target.stock;

    // 1. Попытка обойти лимит 10 шт. двумя строками — отклонена (422)
    const bypass = await req('POST', '/api/orders', {
      token: customer.token,
      body: {
        items: [
          { productId: target.id, qty: 6 },
          { productId: target.id, qty: 5 }
        ],
        customer: {
          name: 'Екатерина Сибирякова',
          email: 'ekaterina@example.com',
          phone: '+7 391 215-40-12',
          city: 'Красноярск',
          address: 'ул. Карла Маркса, 95'
        },
        delivery: 'courier',
        payment: 'card'
      }
    });
    assert.equal(bypass.status, 422);

    // 2. Корректный заказ с дублирующимися строками (1 + 1 = 2)
    const orderRes = await req('POST', '/api/orders', {
      token: customer.token,
      body: {
        items: [
          { productId: target.id, qty: 1 },
          { productId: target.id, qty: 1 }
        ],
        customer: {
          name: 'Екатерина Сибирякова',
          email: 'ekaterina@example.com',
          phone: '+7 391 215-40-12',
          city: 'Красноярск',
          address: 'ул. Карла Маркса, 95'
        },
        delivery: 'courier',
        payment: 'sbp',
        promo: 'KT10'
      }
    });
    assert.equal(orderRes.status, 201);
    const order = orderRes.json.order;
    assert.equal(order.items.length, 1);
    assert.equal(order.items[0].qty, 2);
    assert.ok(order.discount > 0);

    // Остаток уменьшился на 2
    const afterOrder = await req('GET', `/api/products/${target.id}`);
    assert.equal(afterOrder.json.product.stock, stockBefore - 2);

    // 3. Покупатель отменяет свой заказ в статусе new -> остаток возвращается
    const cancelled = await req('POST', `/api/orders/${order.id}/cancel`, {
      token: customer.token
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.json.order.status, 'cancelled');

    const afterCancel = await req('GET', `/api/products/${target.id}`);
    assert.equal(afterCancel.json.product.stock, stockBefore);

    // 4. Заказ в 20:00 UTC должен попадать на СЛЕДУЮЩИЙ день в Красноярске (UTC+7 = 03:00+1)
    const order2Res = await req('POST', '/api/orders', {
      token: customer.token,
      body: {
        items: [{ productId: target.id, qty: 1 }],
        customer: {
          name: 'Екатерина Сибирякова',
          email: 'ekaterina@example.com',
          phone: '+7 391 215-40-12',
          city: 'Красноярск',
          address: 'ул. Карла Маркса, 95'
        },
        delivery: 'courier',
        payment: 'card'
      }
    });
    assert.equal(order2Res.status, 201);
    const rawOrder = repos._raw.orders.find((o) => o.id === order2Res.json.order.id);
    rawOrder.createdAt = '2026-12-24T20:00:00.000Z'; // 2026-12-25 03:00 в Красноярске (UTC+7)

    const stats = await req('GET', '/api/admin/stats', { token: manager.token });
    assert.equal(stats.status, 200);
    assert.ok(
      stats.json.stats.salesByDay.some((d) => d.date === '2026-12-25'),
      `Ожидалась дата 2026-12-25 (UTC+7), получено: ${JSON.stringify(stats.json.stats.salesByDay)}`
    );
  });
});

describe('Admin Warehouses, Stocks & Audit Logs', () => {
  it('обновляет остаток на складе и записывает событие в журнал аудита', async () => {
    const admin = await loginAs('admin@krastech.ru', 'Admin123!');
    const wh = await req('GET', '/api/admin/warehouses', { token: admin.token });
    assert.equal(wh.status, 200);
    assert.equal(wh.json.warehouses.length, 5);

    const whId = wh.json.warehouses[0].id;
    const prodId = wh.json.products[0].id;
    const patch = await req('PATCH', `/api/admin/warehouses/${whId}/stocks/${prodId}`, {
      token: admin.token,
      body: { qty: 25 }
    });
    assert.equal(patch.status, 200);
    assert.equal(patch.json.stock.qty, 25);

    const logs = await req('GET', '/api/admin/logs?action=admin.stock.update', {
      token: admin.token
    });
    assert.equal(logs.status, 200);
    assert.ok(logs.json.total >= 1);
  });
});
