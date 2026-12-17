import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword } from './auth.js';
import { products } from './catalog.js';
import {
  DEMO_USER_LOCATIONS,
  buildInitialStocks,
  clonePickupPoints,
  cloneWarehouses,
  etaWindow,
  haversineKm,
  nearestPickupPoint,
  resolveLocation,
  roundKm
} from './delivery.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(HERE, '..', 'data');

const now = Date.now();
const hoursAgo = (hours) => new Date(now - hours * 60 * 60 * 1000).toISOString();

const demoUsers = [
  {
    id: 'u-admin',
    name: 'Марина Ковалёва',
    email: 'admin@krastech.ru',
    password: 'Admin123!',
    role: 'admin',
    phone: '+7 999 100-20-30',
    city: 'Москва',
    address: 'ул. Лесная, 5, кв. 12',
    createdAt: '2024-02-12T09:00:00.000Z',
    lastLoginAt: hoursAgo(1)
  },
  {
    id: 'u-manager',
    name: 'Артём Соколов',
    email: 'manager@krastech.ru',
    password: 'Manager123!',
    role: 'manager',
    phone: '+7 999 200-40-50',
    city: 'Санкт-Петербург',
    address: 'Лиговский пр-т, 30, кв. 7',
    createdAt: '2024-06-03T09:00:00.000Z',
    lastLoginAt: hoursAgo(4)
  },
  {
    id: 'u-anna',
    name: 'Анна Лебедева',
    email: 'anna@example.com',
    password: 'User123!',
    role: 'customer',
    phone: '+7 916 320-18-44',
    city: 'Москва',
    address: 'ул. Тверская, 18, кв. 42',
    createdAt: '2025-01-18T12:30:00.000Z',
    lastLoginAt: hoursAgo(2)
  },
  {
    id: 'u-dmitry',
    name: 'Дмитрий Орлов',
    email: 'dmitry@example.com',
    password: 'User123!',
    role: 'customer',
    phone: '+7 921 445-77-12',
    city: 'Санкт-Петербург',
    address: 'Невский пр-т, 74, кв. 11',
    createdAt: '2025-03-07T16:10:00.000Z',
    lastLoginAt: hoursAgo(26)
  },
  {
    id: 'u-sofia',
    name: 'София Волкова',
    email: 'sofia@example.com',
    password: 'User123!',
    role: 'customer',
    phone: '+7 903 882-31-09',
    city: 'Казань',
    address: 'ул. Баумана, 9, кв. 5',
    createdAt: '2025-05-22T10:05:00.000Z',
    lastLoginAt: hoursAgo(51)
  },
  {
    id: 'u-ilya',
    name: 'Илья Морозов',
    email: 'ilya@example.com',
    password: 'User123!',
    role: 'customer',
    phone: '+7 923 118-64-70',
    city: 'Новосибирск',
    address: 'Красный пр-т, 101, кв. 88',
    createdAt: '2025-09-14T08:45:00.000Z',
    lastLoginAt: hoursAgo(73)
  },
  {
    id: 'u-ekaterina',
    name: 'Екатерина Ветрова',
    email: 'ekaterina@example.com',
    password: 'User123!',
    role: 'customer',
    phone: '+7 391 555-24-18',
    city: 'Красноярск',
    address: 'проспект Мира, 91, кв. 25',
    createdAt: '2026-02-02T11:20:00.000Z',
    lastLoginAt: hoursAgo(3)
  }
];

function productById(id) {
  return products.find((item) => item.id === id);
}

function orderItem(id, qty) {
  const item = productById(id);
  return {
    productId: item.id,
    title: item.title,
    brand: item.brand,
    image: item.image,
    price: item.price,
    qty
  };
}

function makeOrder({
  id,
  number,
  userId,
  userName,
  userEmail,
  items,
  status,
  hours,
  city,
  address,
  delivery = 'courier',
  payment = 'card',
  promo = null
}) {
  const lines = items.map(([productId, qty]) => orderItem(productId, qty));
  const subtotal = lines.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discount = promo === 'KT10' ? Math.round(subtotal * 0.1) : 0;
  const deliveryPrice = delivery === 'pickup' || subtotal >= 5000 ? 0 : 490;
  const total = subtotal - discount + deliveryPrice;
  const createdAt = hoursAgo(hours);
  const statusFlow = {
    new: ['new'],
    processing: ['new', 'processing'],
    shipped: ['new', 'processing', 'shipped'],
    done: ['new', 'processing', 'shipped', 'done'],
    cancelled: ['new', 'cancelled']
  };
  return {
    id,
    number,
    userId,
    customer: {
      name: userName,
      email: userEmail,
      phone: '+7 900 000-00-00',
      city,
      address,
      comment: ''
    },
    items: lines,
    subtotal,
    discount,
    deliveryPrice,
    total,
    promo,
    delivery,
    payment,
    status,
    history: statusFlow[status].map((value, index) => ({
      status: value,
      ts: new Date(new Date(createdAt).getTime() + index * 5 * 60 * 60 * 1000).toISOString(),
      by: index === 0 ? 'system' : 'manager@krastech.ru'
    })),
    createdAt,
    updatedAt: hoursAgo(Math.max(hours - 5, 0.2))
  };
}

/** Снимок логистики для демо-заказов: пункт, расстояние и срок. */
function withLogistics(order) {
  const destination = resolveLocation(order.customer.city, order.customer.address);
  const nearest = nearestPickupPoint(destination);
  const point = nearest?.point ?? null;
  const pointDistance = nearest ? roundKm(nearest.distance) : 0;
  const warehouseDistance = point ? roundKm(haversineKm(destination, point) + 6.5) : 8;
  const isPickup = order.delivery === 'pickup';
  const minutes = isPickup
    ? 80 + Math.round(pointDistance * 3) + 20
    : 75 + Math.round(warehouseDistance * 2.4) + 15;
  const eta = etaWindow(minutes);
  return {
    ...order,
    deliveryPoint: isPickup ? point : null,
    deliveryEstimate: {
      mode: order.delivery,
      destination,
      distanceKm: isPickup ? pointDistance : warehouseDistance,
      etaMinutes: eta.etaMinutes,
      etaFrom: eta.etaFrom,
      etaTo: eta.etaTo,
      etaLabel: eta.etaLabel,
      pointId: point?.id ?? null,
      pointName: point?.name ?? null,
      calculatedAt: order.createdAt
    },
    allocations: []
  };
}

export function buildSeedData() {
  const users = demoUsers.map(({ password, ...user }) => {
    const preset = DEMO_USER_LOCATIONS[user.email];
    const location = preset
      ? { lat: preset.lat, lng: preset.lng, label: preset.address, precision: 'street' }
      : resolveLocation(user.city, user.address ?? '');
    return {
      ...user,
      passwordHash: hashPassword(password),
      status: 'active',
      location: { ...location, city: user.city }
    };
  });

  const orders = [
    makeOrder({
      id: 'ord-10249',
      number: 'KT-10249',
      userId: 'u-ekaterina',
      userName: 'Екатерина Ветрова',
      userEmail: 'ekaterina@example.com',
      items: [['airpods-pro-3', 1]],
      status: 'new',
      hours: 1.1,
      city: 'Красноярск',
      address: 'проспект Мира, 91, кв. 25',
      payment: 'sbp'
    }),
    makeOrder({
      id: 'ord-10248',
      number: 'KT-10248',
      userId: 'u-anna',
      userName: 'Анна Лебедева',
      userEmail: 'anna@example.com',
      items: [
        ['sony-wh1000xm6', 1],
        ['airpods-pro-3', 1]
      ],
      status: 'shipped',
      hours: 2.4,
      city: 'Москва',
      address: 'ул. Тверская, 18, кв. 42',
      delivery: 'courier',
      payment: 'card'
    }),
    makeOrder({
      id: 'ord-10247',
      number: 'KT-10247',
      userId: 'u-dmitry',
      userName: 'Дмитрий Орлов',
      userEmail: 'dmitry@example.com',
      items: [['galaxy-s25', 1]],
      status: 'processing',
      hours: 5.8,
      city: 'Санкт-Петербург',
      address: 'Невский пр-т, 74, кв. 11',
      payment: 'sbp'
    }),
    makeOrder({
      id: 'ord-10246',
      number: 'KT-10246',
      userId: 'u-sofia',
      userName: 'София Волкова',
      userEmail: 'sofia@example.com',
      items: [['macbook-air-m4', 1]],
      status: 'new',
      hours: 9.2,
      city: 'Казань',
      address: 'ул. Баумана, 9, кв. 5',
      payment: 'card',
      promo: 'KT10'
    }),
    makeOrder({
      id: 'ord-10245',
      number: 'KT-10245',
      userId: 'u-ilya',
      userName: 'Илья Морозов',
      userEmail: 'ilya@example.com',
      items: [['ps5-slim', 1]],
      status: 'done',
      hours: 30,
      city: 'Новосибирск',
      address: 'Красный пр-т, 101, кв. 88',
      payment: 'card'
    }),
    makeOrder({
      id: 'ord-10244',
      number: 'KT-10244',
      userId: 'u-anna',
      userName: 'Анна Лебедева',
      userEmail: 'anna@example.com',
      items: [['apple-watch-series-11', 1]],
      status: 'done',
      hours: 54,
      city: 'Москва',
      address: 'ул. Тверская, 18, кв. 42',
      delivery: 'pickup',
      payment: 'sbp'
    }),
    makeOrder({
      id: 'ord-10243',
      number: 'KT-10243',
      userId: 'u-dmitry',
      userName: 'Дмитрий Орлов',
      userEmail: 'dmitry@example.com',
      items: [['ipad-air-m3', 1]],
      status: 'done',
      hours: 78,
      city: 'Санкт-Петербург',
      address: 'Невский пр-т, 74, кв. 11',
      payment: 'card'
    }),
    makeOrder({
      id: 'ord-10242',
      number: 'KT-10242',
      userId: 'u-sofia',
      userName: 'София Волкова',
      userEmail: 'sofia@example.com',
      items: [
        ['airpods-pro-3', 2]
      ],
      status: 'cancelled',
      hours: 102,
      city: 'Казань',
      address: 'ул. Баумана, 9, кв. 5',
      payment: 'on_delivery'
    }),
    makeOrder({
      id: 'ord-10241',
      number: 'KT-10241',
      userId: 'u-anna',
      userName: 'Анна Лебедева',
      userEmail: 'anna@example.com',
      items: [['iphone-16', 1]],
      status: 'done',
      hours: 150,
      city: 'Москва',
      address: 'ул. Тверская, 18, кв. 42',
      payment: 'card'
    }),
    makeOrder({
      id: 'ord-10240',
      number: 'KT-10240',
      userId: 'u-ilya',
      userName: 'Илья Морозов',
      userEmail: 'ilya@example.com',
      items: [
        ['keychron-k2-he', 1],
        ['mx-master-3s', 1]
      ],
      status: 'done',
      hours: 190,
      city: 'Новосибирск',
      address: 'Красный пр-т, 101, кв. 88',
      payment: 'sbp'
    })
  ];

  const seededProducts = products.map((item) => ({
    ...item,
    active: true,
    createdAt: item.isNew ? hoursAgo(24 * 4) : hoursAgo(24 * 90)
  }));

  return {
    version: 2,
    createdAt: new Date().toISOString(),
    users,
    products: seededProducts,
    stocks: buildInitialStocks(seededProducts),
    warehouses: cloneWarehouses(),
    pickupPoints: clonePickupPoints(),
    orders: orders.map(withLogistics)
  };
}

export function buildSeedLogs(db) {
  const actor = (email) => {
    const user = db.users.find((item) => item.email === email);
    return user
      ? { id: user.id, name: user.name, email: user.email, role: user.role }
      : null;
  };
  const log = (hours, level, action, email, meta = {}, extra = {}) => ({
    id: `seed-${action}-${hours}`,
    ts: hoursAgo(hours),
    level,
    action,
    source: extra.source ?? 'server',
    actor: actor(email),
    method: extra.method ?? null,
    path: extra.path ?? null,
    status: extra.status ?? null,
    durationMs: extra.durationMs ?? null,
    ip: extra.ip ?? '127.0.0.1',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    meta
  });

  return [
    log(0.4, 'info', 'auth.login', 'admin@krastech.ru', { result: 'success' }, { method: 'POST', path: '/api/auth/login', status: 200, ip: '192.168.1.10' }),
    log(1.1, 'info', 'admin.product.update', 'admin@krastech.ru', { productId: 'iphone-16', fields: ['price', 'stock'] }, { method: 'PUT', path: '/api/admin/products/iphone-16', status: 200, ip: '192.168.1.10' }),
    log(1.4, 'info', 'admin.stock.update', 'admin@krastech.ru', { warehouseId: 'wh-spb', warehouseName: 'Склад «Красноярск Техника — Петербург»', productId: 'keychron-k2-he', before: 3, after: 4, total: 16 }, { method: 'PATCH', path: '/api/admin/warehouses/wh-spb/stocks/keychron-k2-he', status: 200, ip: '192.168.1.10' }),
    log(1.6, 'warn', 'stock.low', 'system', { warehouseId: 'wh-kzn', productId: 'rog-strix-g16', title: 'ROG Strix G16 (2025)', left: 1 }, { ip: '127.0.0.1' }),
    log(1.8, 'info', 'order.status.update', 'manager@krastech.ru', { orderId: 'ord-10248', from: 'processing', to: 'shipped' }, { method: 'PATCH', path: '/api/orders/ord-10248/status', status: 200, ip: '192.168.1.24' }),
    log(1.0, 'info', 'order.created', 'ekaterina@example.com', { orderId: 'ord-10249', number: 'KT-10249', total: 23999, items: 1 }, { method: 'POST', path: '/api/orders', status: 201, ip: '10.0.0.64' }),
    log(2.4, 'info', 'order.created', 'anna@example.com', { orderId: 'ord-10248', number: 'KT-10248', total: 57409, items: 2 }, { method: 'POST', path: '/api/orders', status: 201, ip: '10.0.0.42' }),
    log(2.9, 'info', 'client.product.view', 'anna@example.com', { productId: 'sony-wh1000xm6', productTitle: 'Sony WH-1000XM6' }, { source: 'client', path: '/api/events', status: 204, ip: '10.0.0.42' }),
    log(3.4, 'info', 'client.cart.add', 'anna@example.com', { productId: 'airpods-pro-3', qty: 1 }, { source: 'client', path: '/api/events', status: 204, ip: '10.0.0.42' }),
    log(4.2, 'security', 'access.denied', 'sofia@example.com', { required: 'logs.read', endpoint: '/api/admin/logs' }, { method: 'GET', path: '/api/admin/logs', status: 403, ip: '10.0.0.77' }),
    log(5.6, 'warn', 'auth.login.failed', null, { email: 'sofia@example.com', reason: 'invalid_credentials' }, { method: 'POST', path: '/api/auth/login', status: 401, ip: '10.0.0.77' }),
    log(7.2, 'info', 'admin.user.role_change', 'admin@krastech.ru', { userId: 'u-manager', from: 'customer', to: 'manager' }, { method: 'PATCH', path: '/api/admin/users/u-manager/role', status: 200, ip: '192.168.1.10' }),
    log(9.4, 'info', 'auth.register', 'ilya@example.com', { role: 'customer' }, { method: 'POST', path: '/api/auth/register', status: 201, ip: '10.0.0.91' }),
    log(11.8, 'info', 'order.created', 'dmitry@example.com', { orderId: 'ord-10247', number: 'KT-10247', total: 68488, items: 1 }, { method: 'POST', path: '/api/orders', status: 201, ip: '10.0.0.19' }),
    log(16.5, 'info', 'client.search', 'dmitry@example.com', { query: 'ноутбук', results: 2 }, { source: 'client', path: '/api/events', status: 204, ip: '10.0.0.19' }),
    log(18.2, 'info', 'order.status.update', 'manager@krastech.ru', { orderId: 'ord-10245', from: 'shipped', to: 'done' }, { method: 'PATCH', path: '/api/orders/ord-10245/status', status: 200, ip: '192.168.1.24' }),
    log(21.7, 'warn', 'stock.low', 'system', { productId: 'rog-strix-g16', left: 1 }, { ip: '127.0.0.1' }),
    log(26.3, 'info', 'auth.login', 'anna@example.com', { result: 'success' }, { method: 'POST', path: '/api/auth/login', status: 200, ip: '10.0.0.42' }),
    log(31.1, 'security', 'access.denied', null, { required: 'stats.read', endpoint: '/api/admin/stats', reason: 'missing_token' }, { method: 'GET', path: '/api/admin/stats', status: 401, ip: '10.0.0.55' }),
    log(40.8, 'info', 'client.product.view', null, { productId: 'ps5-slim' }, { source: 'client', path: '/api/events', status: 204, ip: '10.0.0.55' }),
    log(53.9, 'info', 'order.created', 'anna@example.com', { orderId: 'ord-10244', number: 'KT-10244', total: 39999, items: 1 }, { method: 'POST', path: '/api/orders', status: 201, ip: '10.0.0.42' })
  ];
}

function resetFiles() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  for (const name of ['db.json', 'logs.json']) {
    try {
      fs.rmSync(path.join(DATA_DIR, name), { force: true });
    } catch {
      // ignore
    }
  }
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  resetFiles();
  const data = buildSeedData();
  fs.writeFileSync(path.join(DATA_DIR, 'db.json'), JSON.stringify(data, null, 2), 'utf8');
  fs.writeFileSync(
    path.join(DATA_DIR, 'logs.json'),
    JSON.stringify(buildSeedLogs(data), null, 2),
    'utf8'
  );
  console.log(`Seed data written to ${DATA_DIR}`);
}
