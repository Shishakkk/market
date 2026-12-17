import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSeedData } from './seed.js';
import {
  buildDeliveryQuote,
  buildInitialStocks,
  clonePickupPoints,
  cloneWarehouses,
  locationForUser,
  stockFor,
  stockQty,
  totalStock,
  warehouseById
} from './delivery.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_DIR = path.resolve(HERE, '..', 'data');

const slugify = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || `item-${crypto.randomBytes(3).toString('hex')}`;

const ORDER_STATUSES = ['new', 'processing', 'shipped', 'done', 'cancelled'];
const ORDER_TRANSITIONS = {
  new: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['done'],
  done: [],
  cancelled: []
};

export class Store {
  constructor({ dataDir = process.env.DATA_DIR || DEFAULT_DATA_DIR, reset = false } = {}) {
    this.dataDir = path.resolve(dataDir);
    this.file = path.join(this.dataDir, 'db.json');
    fs.mkdirSync(this.dataDir, { recursive: true });
    if (reset) {
      try {
        fs.rmSync(this.file, { force: true });
      } catch {
        // ignore
      }
    }
    this.data = this.load();
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (raw?.users && raw?.products && raw?.orders) {
        this.data = raw;
        const changed = this.migrate();
        if (changed) this.save();
        return this.data;
      }
    } catch {
      // seed below
    }
    const seeded = buildSeedData();
    this.data = seeded;
    this.save();
    return seeded;
  }

  /**
   * Мягкая миграция старого JSON-хранилища: добавляем склады, остатки,
   * карту и геолокации пользователей, не теряя существующие заказы.
   */
  migrate() {
    let changed = false;
    if (!Array.isArray(this.data.warehouses) || this.data.warehouses.length === 0) {
      this.data.warehouses = cloneWarehouses();
      changed = true;
    }
    if (!Array.isArray(this.data.pickupPoints) || this.data.pickupPoints.length === 0) {
      this.data.pickupPoints = clonePickupPoints();
      changed = true;
    }
    if (!Array.isArray(this.data.stocks)) {
      this.data.stocks = buildInitialStocks(this.data.products, this.data.warehouses);
      changed = true;
    }

    for (const product of this.data.products) {
      for (const warehouse of this.data.warehouses) {
        if (!stockFor(this.data.stocks, warehouse.id, product.id)) {
          this.data.stocks.push({
            warehouseId: warehouse.id,
            productId: product.id,
            qty: 0,
            reserved: 0,
            updatedAt: new Date().toISOString()
          });
          changed = true;
        }
      }
      const aggregate = totalStock(this.data.stocks, product.id);
      if (product.stock !== aggregate) {
        product.stock = aggregate;
        changed = true;
      }
    }

    for (const user of this.data.users) {
      if (!user.location || !Number.isFinite(Number(user.location.lat))) {
        const location = locationForUser(user);
        user.location = {
          lat: location.lat,
          lng: location.lng,
          label: location.label,
          precision: location.precision,
          city: user.city || location.city
        };
        if (!user.address && location.address) user.address = location.address;
        changed = true;
      }
      if (!user.address && user.location?.label) {
        user.address = user.location.label;
        changed = true;
      }
    }

    if (this.data.version !== 2) {
      this.data.version = 2;
      changed = true;
    }
    return changed;
  }

  save() {
    try {
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmp, this.file);
    } catch (error) {
      console.error('[store] cannot persist database:', error.message);
    }
  }

  get users() {
    return this.data.users;
  }

  get products() {
    return this.data.products;
  }

  get orders() {
    return this.data.orders;
  }

  get warehouses() {
    return this.data.warehouses;
  }

  get pickupPoints() {
    return this.data.pickupPoints;
  }

  get stocks() {
    return this.data.stocks;
  }

  findUserByEmail(email) {
    const needle = String(email || '').trim().toLowerCase();
    return this.users.find((user) => user.email.toLowerCase() === needle) ?? null;
  }

  findUserById(id) {
    return this.users.find((user) => user.id === id) ?? null;
  }

  createUser({ name, email, passwordHash, phone = '', city = '', address = '' }) {
    const base = {
      id: `u-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      passwordHash,
      role: 'customer',
      phone,
      city,
      address,
      status: 'active',
      createdAt: new Date().toISOString(),
      lastLoginAt: null
    };
    const location = locationForUser(base);
    if (!base.city) base.city = location.city;
    const user = {
      ...base,
      location: {
        lat: location.lat,
        lng: location.lng,
        label: location.label,
        precision: location.precision,
        city: base.city
      }
    };
    this.users.push(user);
    this.save();
    return user;
  }

  updateUser(user, patch) {
    Object.assign(user, patch, { updatedAt: new Date().toISOString() });
    this.save();
    return user;
  }

  activeProducts() {
    return this.products.filter((item) => item.active !== false);
  }

  findProduct(id) {
    return this.products.find((item) => item.id === id) ?? null;
  }

  createProduct(input) {
    const id = input.id ? slugify(input.id) : slugify(`${input.brand}-${input.title}`);
    if (this.findProduct(id)) {
      const error = new Error('Товар с таким ID уже существует');
      error.status = 409;
      error.code = 'product_exists';
      throw error;
    }
    const item = {
      id,
      title: input.title,
      brand: input.brand,
      category: input.category,
      price: Number(input.price),
      oldPrice: input.oldPrice ? Number(input.oldPrice) : null,
      rating: Number(input.rating ?? 4.5),
      reviews: Number(input.reviews ?? 0),
      stock: Number(input.stock ?? 0),
      badge: input.badge || null,
      isNew: Boolean(input.isNew),
      isHit: Boolean(input.isHit),
      color: input.color || '#f26a3d',
      colors: Array.isArray(input.colors) ? input.colors : [],
      short: input.short || '',
      description: input.description || '',
      specs: Array.isArray(input.specs) ? input.specs : [],
      image: input.image || '/media/products/placeholder.svg',
      active: true,
      createdAt: new Date().toISOString()
    };
    this.products.unshift(item);
    const primaryWarehouse = this.warehouses[0]?.id ?? 'wh-msk';
    for (const warehouse of this.warehouses) {
      this.data.stocks.push({
        warehouseId: warehouse.id,
        productId: item.id,
        qty: warehouse.id === primaryWarehouse ? item.stock : 0,
        reserved: 0,
        updatedAt: new Date().toISOString()
      });
    }
    this.save();
    return item;
  }

  updateProduct(product, patch) {
    const next = { ...patch };
    delete next.id;
    for (const key of ['price', 'oldPrice', 'rating', 'reviews', 'stock']) {
      if (key in next && next[key] !== null && next[key] !== '') next[key] = Number(next[key]);
    }
    if (next.oldPrice === '' || next.oldPrice === 0) next.oldPrice = null;
    if ('stock' in next) {
      this.distributeProductStock(product, Math.max(0, Math.trunc(next.stock)));
    }
    Object.assign(product, next, { updatedAt: new Date().toISOString() });
    product.stock = totalStock(this.data.stocks, product.id);
    this.save();
    return product;
  }

  /** Меняем общий остаток товара, раскладывая разницу по складам. */
  distributeProductStock(product, target) {
    const rows = this.warehouses
      .map((warehouse) => ({
        warehouseId: warehouse.id,
        stock: stockFor(this.data.stocks, warehouse.id, product.id),
        qty: stockQty(this.data.stocks, warehouse.id, product.id)
      }))
      .filter((row) => row.stock);
    if (!rows.length) return;
    let delta = Math.max(0, Math.trunc(target)) - rows.reduce((sum, row) => sum + row.qty, 0);
    if (delta > 0) {
      rows[0].stock.qty += delta;
      rows[0].stock.updatedAt = new Date().toISOString();
    } else if (delta < 0) {
      let left = -delta;
      for (const row of rows) {
        if (left <= 0) break;
        const take = Math.min(row.qty, left);
        row.stock.qty -= take;
        row.stock.updatedAt = new Date().toISOString();
        left -= take;
      }
    }
  }

  setWarehouseStock(warehouseId, productId, qty) {
    const warehouse = warehouseById(warehouseId, this.warehouses);
    if (!warehouse) {
      const error = new Error('Склад не найден');
      error.status = 404;
      error.code = 'warehouse_not_found';
      throw error;
    }
    const product = this.findProduct(productId);
    if (!product) {
      const error = new Error('Товар не найден');
      error.status = 404;
      error.code = 'product_not_found';
      throw error;
    }
    const stock = stockFor(this.data.stocks, warehouseId, productId);
    if (!stock) {
      const error = new Error('Остаток на складе не найден');
      error.status = 404;
      error.code = 'stock_not_found';
      throw error;
    }
    const next = Math.max(0, Math.min(100000, Math.trunc(Number(qty) || 0)));
    const before = stock.qty;
    stock.qty = next;
    stock.updatedAt = new Date().toISOString();
    product.stock = totalStock(this.data.stocks, product.id);
    product.updatedAt = new Date().toISOString();
    this.save();
    return { stock, product, warehouse, before, after: next };
  }

  stockBreakdown(productId) {
    return this.warehouses.map((warehouse) => ({
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      city: warehouse.city,
      qty: stockQty(this.data.stocks, warehouse.id, productId)
    }));
  }

  deleteProduct(product) {
    const index = this.products.findIndex((item) => item.id === product.id);
    if (index >= 0) this.products.splice(index, 1);
    this.data.stocks = this.data.stocks.filter((stock) => stock.productId !== product.id);
    this.save();
  }

  findOrder(id) {
    return this.orders.find((order) => order.id === id || order.number === id) ?? null;
  }

  ordersForUser(userId) {
    return this.orders
      .filter((order) => order.userId === userId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  allOrders() {
    return [...this.orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  nextOrderNumber() {
    const max = this.orders.reduce((value, order) => {
      const match = /(\d+)$/.exec(order.number || '');
      return Math.max(value, match ? Number(match[1]) : 10239);
    }, 10239);
    return `KT-${max + 1}`;
  }

  quoteFor({
    city,
    address,
    items = [],
    mode = 'courier',
    pointId = null,
    destination = null
  }) {
    return buildDeliveryQuote({
      products: this.products,
      stocks: this.stocks,
      warehouses: this.warehouses,
      pickupPoints: this.pickupPoints,
      city,
      address,
      items,
      mode,
      pointId,
      destination
    });
  }

  createOrder({
    userId,
    customer,
    items,
    delivery,
    payment,
    promo,
    deliveryPointId = null,
    quote = null
  }) {
    const number = this.nextOrderNumber();
    const quantities = new Map();
    for (const requested of items) {
      const qty = Math.min(Math.max(Number(requested.qty) || 1, 1), 10);
      quantities.set(requested.productId, (quantities.get(requested.productId) || 0) + qty);
    }
    const normalized = [...quantities].map(([productId, qty]) => ({ productId, qty }));
    const deliveryQuote =
      quote ??
      this.quoteFor({
        city: customer.city,
        address: customer.address,
        items: normalized,
        mode: delivery,
        pointId: deliveryPointId
      });

    if (!deliveryQuote.available) {
      const shortage = deliveryQuote.shortages[0];
      const error = new Error(
        shortage?.title
          ? `Недостаточно на складе: ${shortage.title}`
          : 'Товара не хватает на складе'
      );
      error.status = 409;
      error.code = 'out_of_stock';
      error.meta = {
        productId: shortage?.productId,
        left: shortage?.available ?? 0,
        shortages: deliveryQuote.shortages
      };
      throw error;
    }

    const lines = [];
    for (const [productId, qty] of quantities) {
      const product = this.findProduct(productId);
      if (!product || product.active === false) {
        const error = new Error(`Товар недоступен: ${productId}`);
        error.status = 400;
        error.code = 'product_unavailable';
        throw error;
      }
      const stockLine = deliveryQuote.stock.items.find((item) => item.productId === product.id);
      if (!stockLine || stockLine.available < qty) {
        const error = new Error(`Недостаточно на складе: ${product.title}`);
        error.status = 409;
        error.code = 'out_of_stock';
        error.meta = {
          productId: product.id,
          left: stockLine?.available ?? 0
        };
        throw error;
      }
      lines.push({
        productId: product.id,
        title: product.title,
        brand: product.brand,
        image: product.image,
        price: product.price,
        qty
      });
    }

    let point = delivery === 'pickup' ? deliveryQuote.selectedPoint : null;
    if (delivery === 'pickup') {
      if (!point) {
        const error = new Error('Выберите пункт выдачи');
        error.status = 422;
        error.code = 'pickup_point_required';
        throw error;
      }
      if (point.city !== customer.city) {
        const error = new Error('Пункт выдачи находится в другом городе');
        error.status = 422;
        error.code = 'pickup_city_mismatch';
        throw error;
      }
      if (deliveryPointId && point.id !== deliveryPointId) {
        const error = new Error('Выбранный пункт выдачи недоступен');
        error.status = 422;
        error.code = 'pickup_point_unavailable';
        throw error;
      }
    }

    const subtotal = lines.reduce((sum, line) => sum + line.price * line.qty, 0);
    const discount = promo === 'KT10' ? Math.round(subtotal * 0.1) : 0;
    const deliveryPrice = deliveryQuote.deliveryPrice;
    const total = subtotal - discount + deliveryPrice;
    const now = new Date().toISOString();
    const timing = delivery === 'pickup' ? deliveryQuote.pickup : deliveryQuote.courier;
    const order = {
      id: `ord-${crypto.randomUUID().slice(0, 8)}`,
      number,
      userId,
      customer,
      items: lines,
      subtotal,
      discount,
      deliveryPrice,
      total,
      promo: discount ? promo : null,
      delivery,
      payment,
      status: 'new',
      deliveryPoint: point
        ? {
            id: point.id,
            name: point.name,
            city: point.city,
            address: point.address,
            hours: point.hours,
            phone: point.phone
          }
        : null,
      deliveryEstimate: {
        mode: delivery,
        destination: deliveryQuote.destination,
        distanceKm: timing?.distanceKm ?? 0,
        etaMinutes: timing?.etaMinutes ?? 0,
        etaFrom: timing?.etaFrom ?? null,
        etaTo: timing?.etaTo ?? null,
        etaLabel: timing?.etaLabel ?? '',
        pointId: point?.id ?? null,
        pointName: point?.name ?? null,
        warehouseCount: deliveryQuote.fulfillment.warehouseCount,
        calculatedAt: deliveryQuote.calculatedAt
      },
      allocations: deliveryQuote.allocations.map((allocation) => ({
        warehouseId: allocation.warehouseId,
        warehouseName: allocation.warehouseName,
        city: allocation.city,
        units: allocation.units,
        items: allocation.items
      })),
      history: [{ status: 'new', ts: now, by: customer.email || 'customer' }],
      createdAt: now,
      updatedAt: now
    };

    for (const allocation of deliveryQuote.allocations) {
      for (const item of allocation.items) {
        const stock = stockFor(this.stocks, allocation.warehouseId, item.productId);
        if (stock) {
          stock.qty = Math.max(0, stock.qty - item.qty);
          stock.updatedAt = now;
        }
      }
    }
    for (const line of lines) {
      const product = this.findProduct(line.productId);
      if (product) product.stock = totalStock(this.stocks, product.id);
    }
    this.orders.unshift(order);
    this.save();
    return order;
  }

  restoreOrderStock(order) {
    let restored = 0;
    for (const allocation of order.allocations ?? []) {
      for (const item of allocation.items ?? []) {
        const stock = stockFor(this.stocks, allocation.warehouseId, item.productId);
        if (stock) {
          stock.qty += item.qty;
          stock.updatedAt = new Date().toISOString();
          restored += item.qty;
        }
      }
    }
    for (const item of order.items ?? []) {
      const product = this.findProduct(item.productId);
      if (product) product.stock = totalStock(this.stocks, product.id);
    }
    if (restored) order.stockRestoredAt = new Date().toISOString();
    return restored;
  }

  updateOrderStatus(order, status, actorEmail) {
    if (!ORDER_STATUSES.includes(status)) {
      const error = new Error('Неизвестный статус заказа');
      error.status = 400;
      error.code = 'invalid_status';
      throw error;
    }
    if (!ORDER_TRANSITIONS[order.status]?.includes(status)) {
      const error = new Error(`Нельзя перевести заказ из «${order.status}» в «${status}»`);
      error.status = 409;
      error.code = 'invalid_transition';
      throw error;
    }
    const restored = status === 'cancelled' ? this.restoreOrderStock(order) : 0;
    order.status = status;
    order.updatedAt = new Date().toISOString();
    order.history.push({ status, ts: order.updatedAt, by: actorEmail });
    if (restored) order.history[order.history.length - 1].restoredUnits = restored;
    this.save();
    return { order, restored };
  }

  stats() {
    const validOrders = this.orders.filter((order) => order.status !== 'cancelled');
    const revenue = validOrders.reduce((sum, order) => sum + order.total, 0);
    const averageOrder = validOrders.length ? Math.round(revenue / validOrders.length) : 0;
    const dayMs = 24 * 60 * 60 * 1000;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const salesByDay = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(start.getTime() - (6 - index) * dayMs);
      const key = date.toISOString().slice(0, 10);
      const dayOrders = validOrders.filter((order) => order.createdAt.slice(0, 10) === key);
      return {
        date: key,
        label: date.toLocaleDateString('ru-RU', { weekday: 'short' }),
        orders: dayOrders.length,
        revenue: dayOrders.reduce((sum, order) => sum + order.total, 0)
      };
    });

    const productSales = new Map();
    for (const order of validOrders) {
      for (const item of order.items) {
        const current = productSales.get(item.productId) || {
          productId: item.productId,
          title: item.title,
          qty: 0,
          revenue: 0
        };
        current.qty += item.qty;
        current.revenue += item.qty * item.price;
        productSales.set(item.productId, current);
      }
    }

    const byStatus = Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0]));
    for (const order of this.orders) byStatus[order.status] += 1;

    return {
      revenue,
      orders: this.orders.length,
      validOrders: validOrders.length,
      averageOrder,
      customers: this.users.filter((user) => user.role === 'customer').length,
      products: this.products.length,
      lowStock: this.activeProducts()
        .filter((item) => item.stock <= 6)
        .sort((a, b) => a.stock - b.stock)
        .slice(0, 6)
        .map(({ id, title, image, stock }) => ({ id, title, image, stock })),
      salesByDay,
      byStatus,
      topProducts: [...productSales.values()].sort((a, b) => b.qty - a.qty).slice(0, 5),
      recentOrders: this.allOrders().slice(0, 6),
      generatedAt: new Date().toISOString()
    };
  }
}
