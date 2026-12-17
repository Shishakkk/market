import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';

let server;
let base;
let dataDir;
let tokens = {};

async function api(pathname, { method = 'GET', token, body } = {}) {
  const response = await fetch(`${base}${pathname}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: response.status, body: json, headers: response.headers };
}

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krastech-test-'));
  const { app, audit } = createApp({ dataDir, reset: true });
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
  server.on('close', () => audit.close());
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('health and catalog are public', async () => {
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);

  const products = await api('/api/products?limit=4');
  assert.equal(products.status, 200);
  assert.equal(products.body.items.length, 4);
  assert.ok(products.body.total >= 16);

  const search = await api('/api/products?search=macbook');
  assert.equal(search.status, 200);
  assert.ok(search.body.items.every((item) => /macbook/i.test(`${item.title} ${item.brand}`)));

  const categories = await api('/api/categories');
  assert.equal(categories.status, 200);
  assert.equal(categories.body.items.length, 8);
});

test('authentication, role permissions and audit trail', async () => {
  const weak = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Test User', email: 'new-user@example.com', password: 'short' }
  });
  assert.equal(weak.status, 422);
  assert.ok(weak.body.error.fields.password);

  const registered = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Новый Покупатель',
      email: 'new-user@example.com',
      password: 'NewUser123!',
      phone: '+7 999 000-11-22'
    }
  });
  assert.equal(registered.status, 201);
  assert.equal(registered.body.user.role, 'customer');
  assert.ok(registered.body.token);

  const duplicate = await api('/api/auth/register', {
    method: 'POST',
    body: { name: 'Другой', email: 'new-user@example.com', password: 'NewUser123!' }
  });
  assert.equal(duplicate.status, 409);

  const profile = await api('/api/auth/me', { token: registered.body.token });
  assert.equal(profile.status, 200);
  assert.equal(profile.body.user.email, 'new-user@example.com');

  const wrong = await api('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@krastech.ru', password: 'definitely-wrong' }
  });
  assert.equal(wrong.status, 401);

  for (const [role, email, password] of [
    ['admin', 'admin@krastech.ru', 'Admin123!'],
    ['manager', 'manager@krastech.ru', 'Manager123!'],
    ['customer', 'anna@example.com', 'User123!']
  ]) {
    const login = await api('/api/auth/login', {
      method: 'POST',
      body: { email, password }
    });
    assert.equal(login.status, 200, `${role} should login`);
    assert.equal(login.body.user.role, role);
    assert.ok(login.body.token);
    tokens[role] = login.body.token;
  }

  const me = await api('/api/auth/me', { token: tokens.admin });
  assert.equal(me.status, 200);
  assert.ok(me.body.user.permissions.includes('products.write'));

  const guestLogs = await api('/api/admin/logs');
  assert.equal(guestLogs.status, 401);

  const customerLogs = await api('/api/admin/logs', { token: tokens.customer });
  assert.equal(customerLogs.status, 403);
  assert.equal(customerLogs.body.error.code, 'forbidden');

  const managerLogs = await api('/api/admin/logs', { token: tokens.manager });
  assert.equal(managerLogs.status, 200);
  assert.ok(managerLogs.body.items.length > 0);

  const managerCreate = await api('/api/admin/products', {
    method: 'POST',
    token: tokens.manager,
    body: {
      title: 'Forbidden gadget',
      brand: 'Test',
      category: 'audio',
      price: 1000,
      stock: 1
    }
  });
  assert.equal(managerCreate.status, 403);

  const logs = await api('/api/admin/logs?q=auth.login.failed', { token: tokens.admin });
  assert.equal(logs.status, 200);
  assert.ok(logs.body.items.some((entry) => entry.action === 'auth.login.failed'));

  const security = await api('/api/admin/logs?level=security', { token: tokens.admin });
  assert.ok(security.body.items.some((entry) => entry.action === 'access.denied'));
});

test('admin can create, edit and delete a product', async () => {
  const created = await api('/api/admin/products', {
    method: 'POST',
    token: tokens.admin,
    body: {
      title: 'Test Speaker',
      brand: 'Test',
      category: 'audio',
      price: 12345,
      oldPrice: '15000',
      stock: 3,
      short: 'Тестовая колонка',
      description: 'Описание тестового товара',
      specs: [{ label: 'Мощность', value: '10 Вт' }]
    }
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.product.price, 12345);
  const id = created.body.product.id;

  const updated = await api(`/api/admin/products/${id}`, {
    method: 'PUT',
    token: tokens.admin,
    body: { price: 13345, stock: 4 }
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.product.price, 13345);

  const publicList = await api('/api/products?search=Test%20Speaker');
  assert.equal(publicList.body.items.length, 1);

  const removed = await api(`/api/admin/products/${id}`, {
    method: 'DELETE',
    token: tokens.admin
  });
  assert.equal(removed.status, 200);

  const gone = await api(`/api/products/${id}`);
  assert.equal(gone.status, 404);

  const logs = await api('/api/admin/logs?q=admin.product', { token: tokens.admin });
  assert.ok(logs.body.items.some((entry) => entry.action === 'admin.product.create'));
  assert.ok(logs.body.items.some((entry) => entry.action === 'admin.product.update'));
  assert.ok(logs.body.items.some((entry) => entry.action === 'admin.product.delete'));
});

test('customer places an order and stock is reduced', async () => {
  const before = await api('/api/products/mx-master-3s');
  const stockBefore = before.body.product.stock;

  const created = await api('/api/orders', {
    method: 'POST',
    token: tokens.customer,
    body: {
      items: [{ productId: 'mx-master-3s', qty: 2 }],
      customer: {
        name: 'Анна Лебедева',
        email: 'anna@example.com',
        phone: '+7 916 320-18-44',
        city: 'Москва',
        address: 'ул. Тверская, 18, кв. 42',
        comment: 'Позвонить за час'
      },
      delivery: 'courier',
      payment: 'card',
      promo: 'KT10'
    }
  });
  assert.equal(created.status, 201);
  assert.match(created.body.order.number, /^KT-\d+$/);
  assert.equal(created.body.order.discount, Math.round(7799 * 2 * 0.1));
  assert.ok(created.body.order.deliveryEstimate?.etaLabel);
  assert.ok(created.body.order.allocations?.length > 0);

  const after = await api('/api/products/mx-master-3s');
  assert.equal(after.body.product.stock, stockBefore - 2);

  const ownOrders = await api('/api/orders', { token: tokens.customer });
  assert.equal(ownOrders.status, 200);
  assert.ok(ownOrders.body.items.some((order) => order.id === created.body.order.id));

  const allOrders = await api('/api/orders?all=1', { token: tokens.customer });
  assert.equal(allOrders.status, 403);

  const managerOrders = await api('/api/orders?all=1', { token: tokens.manager });
  assert.equal(managerOrders.status, 200);
  assert.ok(managerOrders.body.items.length >= 10);

  const updated = await api(`/api/orders/${created.body.order.id}/status`, {
    method: 'PATCH',
    token: tokens.manager,
    body: { status: 'processing' }
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.order.status, 'processing');

  const customerStatus = await api(`/api/orders/${created.body.order.id}/status`, {
    method: 'PATCH',
    token: tokens.customer,
    body: { status: 'done' }
  });
  assert.equal(customerStatus.status, 403);
});

test('orders reject overstock and invalid promo', async () => {
  const overstock = await api('/api/orders', {
    method: 'POST',
    token: tokens.customer,
    body: {
      items: [{ productId: 'rog-strix-g16', qty: 10 }],
      customer: {
        name: 'Анна Лебедева',
        email: 'anna@example.com',
        phone: '+7 916 320-18-44',
        city: 'Москва',
        address: 'ул. Тверская, 18'
      },
      delivery: 'pickup',
      payment: 'card'
    }
  });
  assert.equal(overstock.status, 409);
  assert.equal(overstock.body.error.code, 'out_of_stock');

  const badPromo = await api('/api/orders', {
    method: 'POST',
    token: tokens.customer,
    body: {
      items: [{ productId: 'mx-master-3s', qty: 1 }],
      customer: {
        name: 'Анна Лебедева',
        email: 'anna@example.com',
        phone: '+7 916 320-18-44',
        city: 'Москва',
        address: 'ул. Тверская, 18'
      },
      delivery: 'courier',
      payment: 'card',
      promo: 'FREE100'
    }
  });
  assert.equal(badPromo.status, 422);
  assert.ok(badPromo.body.error.fields.promo);
});

test('delivery map, warehouse stock and RBAC are available', async () => {
  const points = await api('/api/delivery/points');
  assert.equal(points.status, 200);
  assert.equal(points.body.cities.length, 5);
  assert.equal(points.body.warehouses.length, 5);
  assert.ok(points.body.pickupPoints.length >= 15);

  const estimate = await api(
    `/api/delivery/estimate?city=${encodeURIComponent('Москва')}&address=${encodeURIComponent(
      'ул. Тверская, 18, кв. 42'
    )}&items=mx-master-3s:1&delivery=pickup`
  );
  assert.equal(estimate.status, 200);
  assert.equal(estimate.body.quote.destination.city, 'Москва');
  assert.equal(estimate.body.quote.nearestPointId, 'pvz-msk-tverskaya');
  assert.equal(estimate.body.quote.pickupPoints.length, 3);
  assert.equal(
    estimate.body.quote.pickupPoints.filter((point) => point.isNearest).length,
    1
  );
  assert.ok(estimate.body.quote.pickup.readyMinutes > 0);
  assert.ok(estimate.body.quote.pickup.etaLabel);
  assert.equal(estimate.body.quote.deliveryPrice, 0);
  assert.ok(estimate.body.quote.stock.items[0].available > 0);
  assert.ok(estimate.body.quote.courier.etaLabel);

  const krasnoyarsk = await api(
    `/api/delivery/estimate?city=${encodeURIComponent('Красноярск')}&address=${encodeURIComponent(
      'проспект Мира, 91, кв. 25'
    )}&items=mx-master-3s:1&delivery=pickup`
  );
  assert.equal(krasnoyarsk.status, 200);
  assert.equal(krasnoyarsk.body.quote.destination.city, 'Красноярск');
  assert.equal(krasnoyarsk.body.quote.nearestPointId, 'pvz-krs-center');
  assert.equal(krasnoyarsk.body.quote.pickupPoints.length, 3);
  assert.ok(krasnoyarsk.body.quote.pickup.etaLabel);

  const badCity = await api(
    `/api/delivery/estimate?city=${encodeURIComponent('Норильск')}&address=${encodeURIComponent(
      'ул. Ленина, 1'
    )}&items=mx-master-3s:1&delivery=courier`
  );
  assert.equal(badCity.status, 422);
  assert.equal(badCity.body.error.code, 'city_not_supported');

  const customerWarehouses = await api('/api/admin/warehouses', {
    token: tokens.customer
  });
  assert.equal(customerWarehouses.status, 403);
  const managerWarehouses = await api('/api/admin/warehouses', { token: tokens.manager });
  assert.equal(managerWarehouses.status, 200);
  assert.equal(managerWarehouses.body.warehouses.length, 5);
  assert.equal(managerWarehouses.body.products.length, 16);
  assert.ok(managerWarehouses.body.products.every((product) => product.stocks));
  const managerMap = await api('/api/admin/delivery/map', { token: tokens.manager });
  assert.equal(managerMap.status, 200);
  assert.ok(managerMap.body.users.length >= 7);
  const anna = managerMap.body.users.find((user) => user.email === 'anna@example.com');
  assert.equal(anna.nearestPoint.id, 'pvz-msk-tverskaya');
  assert.ok(anna.distanceKm >= 0);
  assert.ok(anna.etaLabel);
  const customerMap = await api('/api/admin/delivery/map', { token: tokens.customer });
  assert.equal(customerMap.status, 403);

  const managerEdit = await api('/api/admin/warehouses/wh-msk/stocks/keychron-k2-he', {
    method: 'PATCH',
    token: tokens.manager,
    body: { qty: 1 }
  });
  assert.equal(managerEdit.status, 403);

  const before = await api('/api/products/keychron-k2-he');
  const beforeMsk = before.body.product.stockByWarehouse.find(
    (row) => row.warehouseId === 'wh-msk'
  ).qty;
  const updated = await api('/api/admin/warehouses/wh-msk/stocks/keychron-k2-he', {
    method: 'PATCH',
    token: tokens.admin,
    body: { qty: beforeMsk + 2 }
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.stock.qty, beforeMsk + 2);
  assert.equal(updated.body.product.stock, before.body.product.stock + 2);

  const after = await api('/api/products/keychron-k2-he');
  const afterMsk = after.body.product.stockByWarehouse.find(
    (row) => row.warehouseId === 'wh-msk'
  ).qty;
  assert.equal(afterMsk, beforeMsk + 2);
  assert.equal(after.body.product.stock, before.body.product.stock + 2);

  const invalidStock = await api('/api/admin/warehouses/wh-msk/stocks/keychron-k2-he', {
    method: 'PATCH',
    token: tokens.admin,
    body: { qty: -1 }
  });
  assert.equal(invalidStock.status, 422);

  const logs = await api('/api/admin/logs?q=admin.stock.update', { token: tokens.admin });
  assert.ok(logs.body.items.some((entry) => entry.action === 'admin.stock.update'));
});

test('pickup order records ПВЗ, ETA and warehouse allocation; cancel restores stock', async () => {
  const before = await api('/api/products/ipad-air-m3');
  const customer = {
    name: 'Анна Лебедева',
    email: 'anna@example.com',
    phone: '+7 916 320-18-44',
    city: 'Москва',
    address: 'ул. Тверская, 18, кв. 42',
    comment: ''
  };

  const wrongPoint = await api('/api/orders', {
    method: 'POST',
    token: tokens.customer,
    body: {
      items: [{ productId: 'ipad-air-m3', qty: 1 }],
      customer,
      delivery: 'pickup',
      deliveryPointId: 'pvz-spb-nevsky',
      payment: 'card'
    }
  });
  assert.equal(wrongPoint.status, 422);
  assert.equal(wrongPoint.body.error.code, 'pickup_city_mismatch');

  const created = await api('/api/orders', {
    method: 'POST',
    token: tokens.customer,
    body: {
      items: [{ productId: 'ipad-air-m3', qty: 1 }],
      customer,
      delivery: 'pickup',
      deliveryPointId: 'pvz-msk-tverskaya',
      payment: 'card',
      promo: ''
    }
  });
  assert.equal(created.status, 201);
  const order = created.body.order;
  assert.equal(order.deliveryPoint.id, 'pvz-msk-tverskaya');
  assert.equal(order.deliveryPoint.city, 'Москва');
  assert.equal(order.deliveryEstimate.mode, 'pickup');
  assert.equal(order.deliveryEstimate.pointId, 'pvz-msk-tverskaya');
  assert.ok(order.deliveryEstimate.etaLabel);
  assert.ok(order.allocations.length > 0);
  assert.ok(order.allocations.every((allocation) => allocation.warehouseId));

  const during = await api('/api/products/ipad-air-m3');
  assert.equal(during.body.product.stock, before.body.product.stock - 1);
  for (const allocation of order.allocations) {
    for (const item of allocation.items) {
      const oldRow = before.body.product.stockByWarehouse.find(
        (row) => row.warehouseId === allocation.warehouseId
      );
      const newRow = during.body.product.stockByWarehouse.find(
        (row) => row.warehouseId === allocation.warehouseId
      );
      assert.equal(newRow.qty, oldRow.qty - item.qty);
    }
  }

  const logs = await api('/api/admin/logs?q=order.created', { token: tokens.admin });
  const orderLog = logs.body.items.find((entry) => entry.meta?.orderId === order.id);
  assert.ok(orderLog);
  assert.equal(orderLog.meta.deliveryPointId, 'pvz-msk-tverskaya');
  assert.ok(orderLog.meta.etaLabel);

  const cancelled = await api(`/api/orders/${order.id}/status`, {
    method: 'PATCH',
    token: tokens.manager,
    body: { status: 'cancelled' }
  });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.order.status, 'cancelled');

  const restored = await api('/api/products/ipad-air-m3');
  assert.equal(restored.body.product.stock, before.body.product.stock);
  const restoredLogs = await api('/api/admin/logs?q=order.stock.restored', {
    token: tokens.admin
  });
  assert.ok(restoredLogs.body.items.some((entry) => entry.action === 'order.stock.restored'));
});

test('admin manages roles but cannot demote self; client events are audited', async () => {
  const selfDemote = await api('/api/admin/users/u-admin/role', {
    method: 'PATCH',
    token: tokens.admin,
    body: { role: 'customer' }
  });
  assert.equal(selfDemote.status, 409);

  const promote = await api('/api/admin/users/u-sofia/role', {
    method: 'PATCH',
    token: tokens.admin,
    body: { role: 'manager' }
  });
  assert.equal(promote.status, 200);
  assert.equal(promote.body.user.role, 'manager');

  const event = await api('/api/events', {
    method: 'POST',
    token: tokens.customer,
    body: { action: 'product.view', meta: { productId: 'iphone-16' } }
  });
  assert.equal(event.status, 204);

  const invalidEvent = await api('/api/events', {
    method: 'POST',
    token: tokens.customer,
    body: { action: 'password.steal', meta: {} }
  });
  assert.equal(invalidEvent.status, 422);

  const logs = await api('/api/admin/logs?q=client.product.view', { token: tokens.admin });
  assert.ok(logs.body.items.some((entry) => entry.action === 'client.product.view'));

  const stats = await api('/api/admin/stats', { token: tokens.manager });
  assert.equal(stats.status, 200);
  assert.ok(stats.body.stats.revenue > 0);
  assert.ok(stats.body.stats.salesByDay.length === 7);
});
