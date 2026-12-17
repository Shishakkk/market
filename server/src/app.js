import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  can,
  getBearer,
  hashPassword,
  issueToken,
  publicUser,
  readSecret,
  ROLE_LABELS,
  ROLES,
  verifyPassword,
  verifyToken
} from './auth.js';
import { categories } from './catalog.js';
import {
  describeUserDelivery,
  getCity,
  parseItemsQuery,
  publicDeliveryData
} from './delivery.js';
import { geocodeAddress } from './geocoder.js';
import { AuditLogger } from './logger.js';
import { buildSeedLogs } from './seed.js';
import { Store } from './store.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(HERE, '..', '..', 'web');
const ADMIN_ROOT = path.resolve(HERE, '..', '..', 'admin');
const ORDER_STATUSES = ['new', 'processing', 'shipped', 'done', 'cancelled'];
const CLIENT_ACTIONS = new Set([
  'page.view',
  'product.view',
  'search',
  'cart.add',
  'cart.remove',
  'cart.clear',
  'checkout.start',
  'checkout.success',
  'favorite.toggle',
  'catalog.filter',
  'admin.open'
]);

class HttpError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

const text = (value, max = 200) => String(value ?? '').trim().slice(0, max);
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fileIfExists(...candidates) {
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function adminIndex() {
  return fileIfExists(
    path.join(ADMIN_ROOT, 'dist', 'admin', 'browser', 'index.html'),
    path.join(ADMIN_ROOT, 'dist', 'admin', 'index.html'),
    path.join(ADMIN_ROOT, 'dist', 'browser', 'index.html')
  );
}

function webIndex() {
  return fileIfExists(path.join(WEB_ROOT, 'dist', 'index.html'));
}

function rateLimit({ windowMs, max, message = 'Слишком много запросов. Попробуйте позже.' }) {
  const buckets = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = `${req.ip}:${req.path}`;
    const bucket = buckets.get(key);
    if (!bucket || bucket.reset < now) {
      buckets.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      res.set('Retry-After', String(Math.ceil((bucket.reset - now) / 1000)));
      return res.status(429).json({ error: { code: 'rate_limited', message } });
    }
    next();
  };
}

function normalizePhone(value) {
  return text(value, 30).replace(/[^\d+()\-\s]/g, '');
}

function requireAuth(req, res, next) {
  if (req.user) return next();
  req.res.locals.auditHandled = true;
  req.app.locals.audit.log({
    level: 'security',
    action: 'access.denied',
    req,
    meta: { reason: req.authError || 'missing_token', endpoint: req.originalUrl },
    status: 401
  });
  return res.status(401).json({
    error: { code: 'unauthorized', message: 'Нужно войти в аккаунт' }
  });
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user) return requireAuth(req, res, next);
    if (can(req.user, permission)) return next();
    res.locals.auditHandled = true;
    req.app.locals.audit.log({
      level: 'security',
      action: 'access.denied',
      req,
      meta: { required: permission, endpoint: req.originalUrl, role: req.user.role },
      status: 403
    });
    return res.status(403).json({
      error: {
        code: 'forbidden',
        message: 'Недостаточно прав для этого действия',
        required: permission
      }
    });
  };
}

function pageMeta(items, total, page, limit) {
  return {
    items,
    total,
    page,
    limit,
    pages: Math.max(Math.ceil(total / limit), 1)
  };
}

export function createApp({ dataDir, reset = false, logger } = {}) {
  const store = new Store({ dataDir, reset });
  const secret = readSecret(store.dataDir);
  const audit =
    logger ??
    new AuditLogger({
      file: path.join(store.dataDir, 'logs.json'),
      seed: buildSeedLogs(store.data)
    });

  const app = express();
  app.locals.audit = audit;
  app.locals.store = store;
  app.disable('x-powered-by');
  app.set('json spaces', 0);
  app.use(express.json({ limit: '250kb' }));
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use('/api', (req, res, next) => {
    const token = getBearer(req);
    if (token) {
      const payload = verifyToken(token, secret);
      const user = payload ? store.findUserById(payload.sub) : null;
      if (user && user.status === 'active') {
        req.user = user;
      } else {
        req.authError = 'invalid_token';
      }
    }
    next();
  });

  // Every mutating API request is audited once. Handlers can mark their own
  // semantic event, in which case this generic fallback stays silent.
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' || req.path === '/events') return next();
    const started = Date.now();
    res.on('finish', () => {
      if (res.locals.auditHandled) return;
      audit.log({
        level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
        action: `api.${req.method.toLowerCase()}`,
        req,
        status: res.statusCode,
        durationMs: Date.now() - started,
        meta: { route: req.originalUrl.split('?')[0] }
      });
    });
    next();
  });

  const loginLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 20,
    message: 'Слишком много попыток входа. Подождите 10 минут.'
  });
  const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 8,
    message: 'Слишком много регистраций с этого адреса.'
  });
  const eventLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    message: 'Слишком много событий.'
  });

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      service: 'krastech-api',
      time: new Date().toISOString(),
      products: store.activeProducts().length,
      warehouses: store.warehouses.length,
      pickupPoints: store.pickupPoints.length,
      orders: store.orders.length
    });
  });

  // ── Authentication ───────────────────────────────────────────────────────
  app.post('/api/auth/register', registerLimiter, (req, res) => {
    const name = text(req.body?.name, 80);
    const email = text(req.body?.email, 120).toLowerCase();
    const password = String(req.body?.password ?? '');
    const phone = normalizePhone(req.body?.phone);
    const fields = {};

    if (name.length < 2) fields.name = 'Укажите имя (минимум 2 символа)';
    if (!emailRe.test(email)) fields.email = 'Проверьте адрес электронной почты';
    if (password.length < 8) fields.password = 'Пароль должен быть не короче 8 символов';
    else if (!/[a-zа-я]/i.test(password) || !/\d/.test(password)) {
      fields.password = 'Добавьте в пароль хотя бы одну букву и цифру';
    }
    if (Object.keys(fields).length) {
      throw new HttpError(422, 'validation_error', 'Проверьте поля формы', fields);
    }
    if (store.findUserByEmail(email)) {
      throw new HttpError(409, 'email_exists', 'Аккаунт с таким email уже существует', {
        email: 'Этот email уже занят'
      });
    }

    const user = store.createUser({
      name,
      email,
      passwordHash: hashPassword(password),
      phone,
      city: text(req.body?.city, 80),
      address: text(req.body?.address, 220)
    });
    const token = issueToken(user, secret);
    res.locals.auditHandled = true;
    audit.log({
      action: 'auth.register',
      req,
      actor: { id: user.id, name: user.name, email: user.email, role: user.role },
      status: 201,
      meta: { role: user.role }
    });
    res.status(201).json({ token, user: publicUser(user) });
  });

  app.post('/api/auth/login', loginLimiter, async (req, res) => {
    const email = text(req.body?.email, 120).toLowerCase();
    const password = String(req.body?.password ?? '');
    const user = store.findUserByEmail(email);
    const valid = Boolean(user && verifyPassword(password, user.passwordHash));

    if (!valid) {
      // A tiny constant-ish delay makes brute-force attempts less pleasant.
      await sleep(120);
      res.locals.auditHandled = true;
      audit.log({
        level: 'warn',
        action: 'auth.login.failed',
        req,
        status: 401,
        meta: { email: email || '[empty]', reason: 'invalid_credentials' }
      });
      throw new HttpError(401, 'invalid_credentials', 'Неверный email или пароль');
    }
    if (user.status !== 'active') {
      res.locals.auditHandled = true;
      audit.log({
        level: 'security',
        action: 'auth.login.blocked',
        req,
        actor: { id: user.id, name: user.name, email: user.email, role: user.role },
        status: 403,
        meta: { reason: 'user_inactive' }
      });
      throw new HttpError(403, 'user_inactive', 'Аккаунт заблокирован');
    }

    store.updateUser(user, { lastLoginAt: new Date().toISOString() });
    const token = issueToken(user, secret);
    res.locals.auditHandled = true;
    audit.log({
      action: 'auth.login',
      req,
      actor: { id: user.id, name: user.name, email: user.email, role: user.role },
      status: 200,
      meta: { result: 'success' }
    });
    res.json({ token, user: publicUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (req.user) {
      res.locals.auditHandled = true;
      audit.log({ action: 'auth.logout', req, status: 204 });
    }
    res.status(204).end();
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: publicUser(req.user) });
  });

  app.patch('/api/auth/profile', requireAuth, requirePermission('profile.write'), async (req, res) => {
    const patch = {};
    if ('name' in req.body) {
      const name = text(req.body.name, 80);
      if (name.length < 2) {
        throw new HttpError(422, 'validation_error', 'Проверьте имя', {
          name: 'Минимум 2 символа'
        });
      }
      patch.name = name;
    }
    if ('phone' in req.body) patch.phone = normalizePhone(req.body.phone);
    if ('city' in req.body) {
      const cityValue = text(req.body.city, 80);
      if (cityValue && !getCity(cityValue)) {
        throw new HttpError(422, 'city_not_supported', 'Доставка в этот город пока недоступна', {
          city: 'Доступны: Москва, Санкт-Петербург, Казань, Новосибирск'
        });
      }
      patch.city = getCity(cityValue)?.name ?? cityValue;
    }
    if ('address' in req.body) patch.address = text(req.body.address, 220);
    if (patch.city !== undefined || patch.address !== undefined) {
      const location = await geocodeAddress(
        patch.city ?? req.user.city ?? 'Москва',
        patch.address ?? req.user.address ?? ''
      );
      patch.location = {
        lat: location.lat,
        lng: location.lng,
        label: location.label,
        precision: location.precision,
        city: patch.city ?? req.user.city ?? location.city
      };
    }
    store.updateUser(req.user, patch);
    res.locals.auditHandled = true;
    audit.log({
      action: 'profile.update',
      req,
      status: 200,
      meta: { fields: Object.keys(patch) }
    });
    res.json({ user: publicUser(req.user) });
  });

  // ── Catalog ──────────────────────────────────────────────────────────────
  app.get('/api/categories', (req, res) => {
    const active = store.activeProducts();
    res.json({
      items: categories.map((category) => ({
        ...category,
        count: active.filter((item) => item.category === category.id).length
      }))
    });
  });

  app.get('/api/products', (req, res) => {
    const search = text(req.query.search, 120).toLowerCase();
    const categoryFilter = text(req.query.category, 200)
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    const brandFilter = text(req.query.brand, 200)
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    const min = req.query.minPrice ? Number(req.query.minPrice) : null;
    const max = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 12, 1), 48);

    let items = store.activeProducts();
    if (search) {
      items = items.filter((item) =>
        [item.title, item.brand, item.short, item.description]
          .join(' ')
          .toLowerCase()
          .includes(search)
      );
    }
    if (categoryFilter.length) items = items.filter((item) => categoryFilter.includes(item.category));
    if (brandFilter.length) items = items.filter((item) => brandFilter.includes(item.brand));
    if (Number.isFinite(min)) items = items.filter((item) => item.price >= min);
    if (Number.isFinite(max)) items = items.filter((item) => item.price <= max);

    const sort = req.query.sort || 'popular';
    const sorters = {
      popular: (a, b) => b.rating * b.reviews - a.rating * a.reviews,
      'price-asc': (a, b) => a.price - b.price,
      'price-desc': (a, b) => b.price - a.price,
      rating: (a, b) => b.rating - a.rating,
      new: (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    };
    items = [...items].sort(sorters[sort] ?? sorters.popular);

    const total = items.length;
    items = items.slice((page - 1) * limit, page * limit);
    res.json({
      ...pageMeta(items, total, page, limit),
      sort,
      facets: {
        categories: categories.map((category) => ({
          id: category.id,
          name: category.name,
          count: store.activeProducts().filter((item) => item.category === category.id).length
        })),
        brands: [...new Set(store.activeProducts().map((item) => item.brand))].sort()
      }
    });
  });

  app.get('/api/products/:id', (req, res) => {
    const product = store.findProduct(req.params.id);
    if (!product || product.active === false) {
      throw new HttpError(404, 'product_not_found', 'Товар не найден');
    }
    const sameCategory = store
      .activeProducts()
      .filter((item) => item.category === product.category && item.id !== product.id);
    const fallback = store
      .activeProducts()
      .filter((item) => item.category !== product.category && item.id !== product.id)
      .sort((a, b) => b.rating - a.rating);
    const related = [...sameCategory, ...fallback].slice(0, 4);
    res.json({
      product: { ...product, stockByWarehouse: store.stockBreakdown(product.id) },
      related
    });
  });

  // ── Delivery: карта, склады и расчёт сроков ─────────────────────────────
  app.get('/api/delivery/points', (req, res) => {
    res.json({
      ...publicDeliveryData(store.warehouses, store.pickupPoints),
      generatedAt: new Date().toISOString()
    });
  });

  app.get('/api/delivery/estimate', async (req, res) => {
    const city = text(req.query.city, 80);
    const address = text(req.query.address, 220);
    const delivery = req.query.delivery === 'pickup' ? 'pickup' : 'courier';
    const pointId = text(req.query.pointId, 80) || null;
    const items = parseItemsQuery(req.query.items).map((item) => ({
      productId: item.productId,
      qty: Math.min(Math.max(Math.trunc(Number(item.qty) || 1), 1), 10)
    }));
    const fields = {};
    const citySupported = Boolean(getCity(city));
    if (!citySupported) fields.city = 'Доставка в этот город пока недоступна';
    if (address.length < 5) fields.address = 'Укажите улицу, дом и квартиру';
    if (!items.length) fields.items = 'Добавьте товары для расчёта';
    if (items.length > 30) fields.items = 'Слишком много позиций';
    if (Object.keys(fields).length) {
      throw new HttpError(
        422,
        citySupported ? 'delivery_estimate_invalid' : 'city_not_supported',
        citySupported ? 'Проверьте адрес доставки' : 'Доставка в этот город пока недоступна',
        fields
      );
    }

    let quote;
    try {
      const destination = await geocodeAddress(city, address);
      quote = store.quoteFor({
        city,
        address,
        items,
        mode: delivery,
        pointId,
        destination
      });
    } catch (error) {
      throw new HttpError(
        error.status || 422,
        error.code || 'delivery_estimate_failed',
        error.message || 'Не удалось рассчитать доставку'
      );
    }
    res.json({ quote, calculatedAt: quote.calculatedAt });
  });

  // ── Client analytics / action journal ───────────────────────────────────
  app.post('/api/events', eventLimiter, (req, res) => {
    const action = text(req.body?.action, 80);
    if (!CLIENT_ACTIONS.has(action)) {
      throw new HttpError(422, 'unknown_event', 'Неизвестное действие');
    }
    const meta = req.body?.meta && typeof req.body.meta === 'object' ? req.body.meta : {};
    audit.log({
      level: 'info',
      action: `client.${action}`,
      req,
      source: 'client',
      status: 204,
      meta
    });
    res.status(204).end();
  });

  // ── Orders ───────────────────────────────────────────────────────────────
  app.post('/api/orders', requireAuth, requirePermission('orders.create'), async (req, res) => {
    const body = req.body ?? {};
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new HttpError(422, 'empty_cart', 'Корзина пуста');
    }
    if (body.items.length > 30) {
      throw new HttpError(422, 'cart_too_large', 'Слишком много позиций в заказе');
    }
    const customer = {
      name: text(body.customer?.name, 80),
      email: text(body.customer?.email, 120).toLowerCase(),
      phone: normalizePhone(body.customer?.phone),
      city: text(body.customer?.city, 80),
      address: text(body.customer?.address, 220),
      comment: text(body.customer?.comment, 500)
    };
    const fields = {};
    const requestedItems = body.items
      .map((item) => ({
        productId: text(item?.productId, 80),
        qty: Math.trunc(Number(item?.qty) || 1)
      }))
      .filter((item) => item.productId);
    if (!requestedItems.length) fields.items = 'Добавьте товары в заказ';
    if (requestedItems.some((item) => item.qty < 1 || item.qty > 10)) {
      fields.items = 'Количество — от 1 до 10 штук';
    }
    if (customer.name.length < 2) fields.name = 'Укажите получателя';
    if (!emailRe.test(customer.email)) fields.email = 'Проверьте email';
    if (customer.phone.replace(/\D/g, '').length < 10) fields.phone = 'Проверьте телефон';
    if (!customer.city) fields.city = 'Укажите город';
    else if (!getCity(customer.city)) fields.city = 'Доставка в этот город пока недоступна';
    const delivery = body.delivery === 'pickup' ? 'pickup' : 'courier';
    if (customer.address.length < 5) {
      fields.address = 'Укажите адрес, чтобы рассчитать доставку';
    }
    if (!['card', 'sbp', 'on_delivery'].includes(body.payment)) {
      fields.payment = 'Выберите способ оплаты';
    }
    const deliveryPointId = text(body.deliveryPointId, 80) || null;
    const promo = text(body.promo, 20).toUpperCase() || null;
    if (promo && promo !== 'KT10') fields.promo = 'Промокод не найден';
    if (Object.keys(fields).length) {
      throw new HttpError(422, 'validation_error', 'Проверьте данные заказа', fields);
    }

    let quote;
    try {
      const destination = await geocodeAddress(customer.city, customer.address);
      quote = store.quoteFor({
        city: customer.city,
        address: customer.address,
        items: requestedItems,
        mode: delivery,
        pointId: deliveryPointId,
        destination
      });
    } catch (error) {
      throw new HttpError(
        error.status || 422,
        error.code || 'delivery_estimate_failed',
        error.message || 'Не удалось рассчитать доставку'
      );
    }

    if (!quote.available) {
      const shortage = quote.shortages[0];
      res.locals.auditHandled = true;
      audit.log({
        level: 'warn',
        action: 'order.rejected',
        req,
        status: 409,
        meta: {
          reason: 'out_of_stock',
          productId: shortage?.productId,
          requested: shortage?.requested,
          available: shortage?.available,
          shortages: quote.shortages
        }
      });
      throw new HttpError(
        409,
        'out_of_stock',
        shortage?.title
          ? `Недостаточно на складе: ${shortage.title} (доступно ${shortage.available})`
          : 'Товара не хватает на складе',
        { items: 'Уменьшите количество или выберите другой товар' }
      );
    }
    if (delivery === 'pickup') {
      if (!quote.selectedPoint) {
        throw new HttpError(422, 'pickup_point_required', 'Выберите пункт выдачи', {
          deliveryPointId: 'Пункт выдачи обязателен'
        });
      }
      if (quote.selectedPoint.city !== customer.city) {
        throw new HttpError(
          422,
          'pickup_city_mismatch',
          'Выбранный пункт выдачи находится в другом городе',
          { deliveryPointId: 'Выберите пункт в вашем городе' }
        );
      }
      if (deliveryPointId && quote.selectedPointId !== deliveryPointId) {
        throw new HttpError(422, 'pickup_point_unavailable', 'Пункт выдачи недоступен', {
          deliveryPointId: 'Выберите другой пункт'
        });
      }
    }

    let order;
    try {
      order = store.createOrder({
        userId: req.user.id,
        customer,
        items: requestedItems,
        delivery,
        payment: body.payment,
        promo,
        deliveryPointId,
        quote
      });
    } catch (error) {
      if (error.code === 'out_of_stock' || error.code === 'product_unavailable') {
        res.locals.auditHandled = true;
        audit.log({
          level: 'warn',
          action: 'order.rejected',
          req,
          status: error.status || 409,
          meta: { reason: error.code, ...(error.meta || {}) }
        });
      }
      throw error;
    }

    res.locals.auditHandled = true;
    audit.log({
      action: 'order.created',
      req,
      status: 201,
      meta: {
        orderId: order.id,
        number: order.number,
        total: order.total,
        items: order.items.reduce((sum, item) => sum + item.qty, 0),
        delivery,
        deliveryPointId: order.deliveryPoint?.id ?? null,
        etaLabel: order.deliveryEstimate?.etaLabel ?? null,
        distanceKm: order.deliveryEstimate?.distanceKm ?? null,
        warehouses: order.allocations?.map((allocation) => allocation.warehouseId) ?? []
      }
    });
    res.status(201).json({ order });
  });

  app.get('/api/orders', requireAuth, (req, res) => {
    const all = req.query.all === '1';
    if (all && !can(req.user, 'orders.read.all')) {
      res.locals.auditHandled = true;
      audit.log({
        level: 'security',
        action: 'access.denied',
        req,
        status: 403,
        meta: { required: 'orders.read.all', endpoint: req.originalUrl }
      });
      throw new HttpError(403, 'forbidden', 'Нет доступа к списку всех заказов');
    }
    res.json({ items: all ? store.allOrders() : store.ordersForUser(req.user.id) });
  });

  app.get('/api/orders/:id', requireAuth, (req, res) => {
    const order = store.findOrder(req.params.id);
    if (!order) throw new HttpError(404, 'order_not_found', 'Заказ не найден');
    if (order.userId !== req.user.id && !can(req.user, 'orders.read.all')) {
      res.locals.auditHandled = true;
      audit.log({
        level: 'security',
        action: 'access.denied',
        req,
        status: 403,
        meta: { required: 'orders.read.all', orderId: order.id }
      });
      throw new HttpError(403, 'forbidden', 'Нет доступа к этому заказу');
    }
    res.json({ order });
  });

  app.patch(
    '/api/orders/:id/status',
    requireAuth,
    requirePermission('orders.update'),
    (req, res) => {
      const order = store.findOrder(req.params.id);
      if (!order) throw new HttpError(404, 'order_not_found', 'Заказ не найден');
      const status = text(req.body?.status, 30);
      if (!ORDER_STATUSES.includes(status)) {
        throw new HttpError(422, 'invalid_status', 'Неизвестный статус');
      }
      const from = order.status;
      let restored = 0;
      try {
        const result = store.updateOrderStatus(order, status, req.user.email);
        restored = result.restored;
      } catch (error) {
        throw new HttpError(error.status || 409, error.code || 'status_error', error.message);
      }
      res.locals.auditHandled = true;
      audit.log({
        level: 'info',
        action: 'order.status.update',
        req,
        status: 200,
        meta: {
          orderId: order.id,
          number: order.number,
          from,
          to: status,
          ...(restored ? { restoredUnits: restored } : {})
        }
      });
      if (restored > 0) {
        audit.log({
          level: 'info',
          action: 'order.stock.restored',
          req,
          status: 200,
          meta: { orderId: order.id, number: order.number, units: restored }
        });
      }
      res.json({ order });
    }
  );

  // ── Admin: products ──────────────────────────────────────────────────────
  app.get(
    '/api/admin/products',
    requireAuth,
    requirePermission('products.read.admin'),
    (req, res) => {
      res.json({ items: store.products, categories });
    }
  );

  function validateProduct(body, partial = false) {
    const fields = {};
    const data = {};
    const stringFields = ['title', 'brand', 'category', 'short', 'description', 'badge', 'color', 'image'];
    for (const key of stringFields) {
      if (key in body) data[key] = text(body[key], key === 'description' ? 1500 : 240);
    }
    if (!partial || 'title' in body) {
      if (!data.title || data.title.length < 2) fields.title = 'Укажите название';
    }
    if (!partial || 'brand' in body) {
      if (!data.brand) fields.brand = 'Укажите бренд';
    }
    if (!partial || 'category' in body) {
      if (!categories.some((category) => category.id === data.category)) {
        fields.category = 'Выберите категорию';
      }
    }
    if (!partial || 'price' in body) {
      data.price = Number(body.price);
      if (!Number.isFinite(data.price) || data.price <= 0) fields.price = 'Цена должна быть больше 0';
    }
    if ('oldPrice' in body) {
      data.oldPrice = body.oldPrice === '' || body.oldPrice === null ? null : Number(body.oldPrice);
      const currentPrice = Number.isFinite(data.price) ? data.price : null;
      if (
        data.oldPrice !== null &&
        (!Number.isFinite(data.oldPrice) ||
          data.oldPrice <= 0 ||
          (currentPrice !== null && data.oldPrice <= currentPrice))
      ) {
        fields.oldPrice = 'Старая цена должна быть выше текущей';
      }
    }
    if ('stock' in body) {
      data.stock = Number(body.stock);
      if (!Number.isInteger(data.stock) || data.stock < 0) fields.stock = 'Остаток — целое число ≥ 0';
    }
    if ('rating' in body) {
      data.rating = Number(body.rating);
      if (!Number.isFinite(data.rating) || data.rating < 0 || data.rating > 5) {
        fields.rating = 'Рейтинг от 0 до 5';
      }
    }
    if ('reviews' in body) {
      data.reviews = Number(body.reviews);
      if (!Number.isInteger(data.reviews) || data.reviews < 0) fields.reviews = 'Некорректное число отзывов';
    }
    if ('isNew' in body) data.isNew = Boolean(body.isNew);
    if ('isHit' in body) data.isHit = Boolean(body.isHit);
    if ('colors' in body) {
      data.colors = Array.isArray(body.colors)
        ? body.colors.filter((color) => /^#[0-9a-f]{3,8}$/i.test(String(color))).slice(0, 6)
        : [];
    }
    if ('specs' in body) {
      data.specs = Array.isArray(body.specs)
        ? body.specs
            .filter((item) => item && item.label && item.value)
            .slice(0, 10)
            .map((item) => ({ label: text(item.label, 60), value: text(item.value, 120) }))
        : [];
    }
    if (Object.keys(fields).length) {
      throw new HttpError(422, 'validation_error', 'Проверьте поля товара', fields);
    }
    return data;
  }

  app.post(
    '/api/admin/products',
    requireAuth,
    requirePermission('products.write'),
    (req, res) => {
      const data = validateProduct(req.body ?? {});
      let product;
      try {
        product = store.createProduct({ ...data, id: req.body?.id });
      } catch (error) {
        throw new HttpError(error.status || 400, error.code || 'product_error', error.message);
      }
      res.locals.auditHandled = true;
      audit.log({
        action: 'admin.product.create',
        req,
        status: 201,
        meta: { productId: product.id, title: product.title, price: product.price }
      });
      res.status(201).json({ product });
    }
  );

  app.put(
    '/api/admin/products/:id',
    requireAuth,
    requirePermission('products.write'),
    (req, res) => {
      const product = store.findProduct(req.params.id);
      if (!product) throw new HttpError(404, 'product_not_found', 'Товар не найден');
      const data = validateProduct(req.body ?? {}, true);
      const changed = Object.keys(data).filter(
        (key) => JSON.stringify(product[key]) !== JSON.stringify(data[key])
      );
      store.updateProduct(product, data);
      res.locals.auditHandled = true;
      audit.log({
        action: 'admin.product.update',
        req,
        status: 200,
        meta: { productId: product.id, title: product.title, fields: changed }
      });
      res.json({ product });
    }
  );

  app.delete(
    '/api/admin/products/:id',
    requireAuth,
    requirePermission('products.write'),
    (req, res) => {
      const product = store.findProduct(req.params.id);
      if (!product) throw new HttpError(404, 'product_not_found', 'Товар не найден');
      res.locals.auditHandled = true;
      audit.log({
        level: 'warn',
        action: 'admin.product.delete',
        req,
        status: 200,
        meta: { productId: product.id, title: product.title }
      });
      store.deleteProduct(product);
      res.json({ ok: true });
    }
  );

  // ── Admin: warehouses & delivery map ─────────────────────────────────────
  app.get(
    '/api/admin/warehouses',
    requireAuth,
    requirePermission('warehouses.read'),
    (req, res) => {
      const totals = Object.fromEntries(store.warehouses.map((warehouse) => [warehouse.id, 0]));
      const skuCounts = Object.fromEntries(store.warehouses.map((warehouse) => [warehouse.id, 0]));
      const products = store.products.map((product) => {
        const breakdown = store.stockBreakdown(product.id);
        const stocks = {};
        for (const row of breakdown) {
          stocks[row.warehouseId] = row.qty;
          totals[row.warehouseId] += row.qty;
          if (row.qty > 0) skuCounts[row.warehouseId] += 1;
        }
        return {
          id: product.id,
          title: product.title,
          brand: product.brand,
          category: product.category,
          image: product.image,
          price: product.price,
          stock: product.stock,
          active: product.active !== false,
          stocks
        };
      });
      res.json({
        warehouses: store.warehouses.map((warehouse) => ({
          ...warehouse,
          totalUnits: totals[warehouse.id] ?? 0,
          skuCount: skuCounts[warehouse.id] ?? 0
        })),
        products,
        updatedAt: new Date().toISOString()
      });
    }
  );

  app.patch(
    '/api/admin/warehouses/:warehouseId/stocks/:productId',
    requireAuth,
    requirePermission('warehouses.write'),
    (req, res) => {
      const qty = Number(req.body?.qty);
      if (!Number.isInteger(qty) || qty < 0 || qty > 100000) {
        throw new HttpError(422, 'validation_error', 'Остаток должен быть целым числом от 0', {
          qty: 'Введите целое число от 0'
        });
      }
      let result;
      try {
        result = store.setWarehouseStock(
          req.params.warehouseId,
          req.params.productId,
          qty
        );
      } catch (error) {
        throw new HttpError(error.status || 404, error.code || 'stock_error', error.message);
      }
      res.locals.auditHandled = true;
      audit.log({
        action: 'admin.stock.update',
        req,
        status: 200,
        meta: {
          warehouseId: result.warehouse.id,
          warehouseName: result.warehouse.name,
          productId: result.product.id,
          productTitle: result.product.title,
          before: result.before,
          after: result.after,
          total: result.product.stock
        }
      });
      if (result.after <= 3 && result.before > result.after) {
        audit.log({
          level: 'warn',
          action: 'stock.low',
          req,
          status: 200,
          meta: {
            warehouseId: result.warehouse.id,
            productId: result.product.id,
            title: result.product.title,
            left: result.after
          }
        });
      }
      res.json({
        stock: {
          warehouseId: result.warehouse.id,
          productId: result.product.id,
          qty: result.after
        },
        product: {
          ...result.product,
          stockByWarehouse: store.stockBreakdown(result.product.id)
        }
      });
    }
  );

  app.get(
    '/api/admin/delivery/map',
    requireAuth,
    requirePermission('delivery.map.read'),
    (req, res) => {
      const users = store.users.map((user) => {
        const description = describeUserDelivery(
          user,
          store.pickupPoints,
          store.warehouses
        );
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          city: user.city,
          address: user.address ?? '',
          location: description.location,
          nearestPoint: description.nearestPoint,
          distanceKm: description.distanceKm,
          travelMode: description.travelMode ?? 'walk',
          travelLabel: description.travelLabel ?? '',
          readyMinutes: description.readyMinutes ?? 0,
          etaLabel: description.etaLabel ?? ''
        };
      });
      const withDistance = users.filter((user) => user.distanceKm > 0);
      const average = withDistance.length
        ? Math.round(
            (withDistance.reduce((sum, user) => sum + user.distanceKm, 0) /
              withDistance.length) *
              10
          ) / 10
        : 0;
      res.json({
        ...publicDeliveryData(store.warehouses, store.pickupPoints),
        users,
        stats: {
          users: users.length,
          pickupPoints: store.pickupPoints.length,
          warehouses: store.warehouses.length,
          cities: store.warehouses.map((warehouse) => warehouse.city).length,
          averageDistanceKm: average
        },
        generatedAt: new Date().toISOString()
      });
    }
  );

  // ── Admin: users ─────────────────────────────────────────────────────────
  app.get('/api/admin/users', requireAuth, requirePermission('users.read'), (req, res) => {
    const items = store.users.map((user) => {
      const userOrders = store.orders.filter((order) => order.userId === user.id);
      return {
        ...publicUser(user),
        ordersCount: userOrders.length,
        totalSpent: userOrders
          .filter((order) => order.status !== 'cancelled')
          .reduce((sum, order) => sum + order.total, 0)
      };
    });
    res.json({ items, roles: ROLES.map((role) => ({ id: role, label: ROLE_LABELS[role] })) });
  });

  app.patch(
    '/api/admin/users/:id/role',
    requireAuth,
    requirePermission('users.roles.write'),
    (req, res) => {
      const target = store.findUserById(req.params.id);
      if (!target) throw new HttpError(404, 'user_not_found', 'Пользователь не найден');
      const role = text(req.body?.role, 20);
      if (!ROLES.includes(role)) {
        throw new HttpError(422, 'invalid_role', 'Неизвестная роль');
      }
      if (target.id === req.user.id) {
        throw new HttpError(409, 'self_role_change', 'Нельзя изменить собственную роль');
      }
      if (target.role === 'admin' && role !== 'admin') {
        const admins = store.users.filter((user) => user.role === 'admin' && user.status === 'active');
        if (admins.length <= 1) {
          throw new HttpError(409, 'last_admin', 'Нельзя оставить систему без администратора');
        }
      }
      const from = target.role;
      store.updateUser(target, { role });
      res.locals.auditHandled = true;
      audit.log({
        level: 'security',
        action: 'admin.user.role_change',
        req,
        status: 200,
        meta: { userId: target.id, email: target.email, from, to: role }
      });
      res.json({ user: publicUser(target) });
    }
  );

  // ── Admin: audit & stats ─────────────────────────────────────────────────
  app.get('/api/admin/logs', requireAuth, requirePermission('logs.read'), (req, res) => {
    res.json(
      audit.list({
        level: req.query.level,
        action: req.query.action,
        q: req.query.q,
        actorId: req.query.actorId,
        limit: req.query.limit,
        offset: req.query.offset
      })
    );
  });

  app.get('/api/admin/stats', requireAuth, requirePermission('stats.read'), (req, res) => {
    res.json({ stats: store.stats(), logs: audit.summary() });
  });

  // ── Static frontends ─────────────────────────────────────────────────────
  app.use(
    '/media',
    express.static(path.join(WEB_ROOT, 'public', 'media'), {
      maxAge: '7d',
      fallthrough: true
    }),
    express.static(path.join(WEB_ROOT, 'dist', 'media'), { fallthrough: true })
  );

  app.use(
    '/admin',
    express.static(path.join(ADMIN_ROOT, 'dist', 'admin', 'browser'), {
      fallthrough: true
    }),
    express.static(path.join(ADMIN_ROOT, 'dist', 'admin'), {
      fallthrough: true
    })
  );

  app.use('/admin', (req, res, next) => {
    if (req.method !== 'GET') return next();
    const index = adminIndex();
    if (index) return res.sendFile(index);
    return next();
  });

  app.use(express.static(path.join(WEB_ROOT, 'dist'), { fallthrough: true }));

  app.get('/', (req, res, next) => {
    const index = webIndex();
    if (index) return res.sendFile(index);
    res.json({
      ok: true,
      message: 'KrasTech API запущен'
    });
  });

  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      const index = webIndex();
      if (index) return res.sendFile(index);
    }
    next();
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'Метод API не найден' } });
  });

  app.use((req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'Страница не найдена' } });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    const status = error.status || (error.type === 'entity.parse.failed' ? 400 : 500);
    if (!res.locals.auditHandled && status >= 400) {
      res.locals.auditHandled = true;
      audit.log({
        level: status >= 500 ? 'error' : 'warn',
        action: status >= 500 ? 'server.error' : 'api.error',
        req,
        status,
        meta: {
          code: error.code || 'error',
          message: String(error.message || '').slice(0, 300)
        }
      });
    }
    if (status >= 500) console.error('[api]', error);
    res.status(status).json({
      error: {
        code: error.code || (status >= 500 ? 'internal_error' : 'error'),
        message:
          status >= 500
            ? 'Внутренняя ошибка сервера. Попробуйте ещё раз.'
            : error.message || 'Запрос не выполнен',
        ...(error.fields ? { fields: error.fields } : {})
      }
    });
  });

  return { app, store, audit, secret };
}
