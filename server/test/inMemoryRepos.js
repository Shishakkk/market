import crypto from 'node:crypto';
import { categories as catalogCategories, products as catalogProducts } from '../src/catalog.js';
import {
  buildInitialStocks,
  CITIES,
  PICKUP_POINTS,
  resolveLocation,
  WAREHOUSES
} from '../src/delivery.js';
import { hashPassword } from '../src/utils/crypto.js';
import { ConflictError } from '../src/utils/errors.js';
import { PERMISSIONS } from '../src/utils/permissions.js';

const ALLOWED_TRANSITIONS = {
  new: new Set(['new', 'processing', 'shipped', 'done', 'cancelled']),
  processing: new Set(['processing', 'shipped', 'done', 'cancelled']),
  shipped: new Set(['shipped', 'done', 'cancelled']),
  done: new Set(['done']),
  cancelled: new Set(['cancelled'])
};

export function createInMemoryRepos() {
  let nextUserDbId = 1;
  let nextOrderSeq = 1000;
  let nextLogId = 1;

  const cities = CITIES.map((c) => ({ ...c }));
  const warehouses = WAREHOUSES.map((w) => ({ ...w }));
  const pickupPoints = PICKUP_POINTS.map((p) => ({ ...p }));
  const categories = catalogCategories.map((c) => ({ ...c }));

  const products = catalogProducts.map((p) => ({
    ...p,
    active: true,
    isActive: true
  }));

  // stockMap: warehouseId -> Map(productId -> qty)
  const initialStocks = buildInitialStocks(catalogProducts);
  const stockMap = new Map();
  for (const w of warehouses) {
    stockMap.set(w.id, new Map());
  }
  for (const row of initialStocks) {
    if (stockMap.has(row.warehouseId)) {
      stockMap.get(row.warehouseId).set(row.productId, row.qty);
    }
  }

  function totalStock(productId) {
    let sum = 0;
    for (const m of stockMap.values()) sum += m.get(productId) || 0;
    return sum;
  }

  function withStock(p) {
    return { ...p, stock: totalStock(p.id), isActive: p.active !== false };
  }

  function makeUser({ publicId, name, email, password, role, phone, city, address = '' }) {
    const loc = resolveLocation(city, address);
    const dbId = nextUserDbId++;
    return {
      dbId,
      id: publicId,
      name,
      email: email.toLowerCase(),
      passwordHash: hashPassword(password),
      role,
      phone,
      city,
      address: address || loc.label || '',
      location: loc,
      status: 'active',
      tokenVersion: 1,
      createdAt: new Date().toISOString(),
      lastLoginAt: null,
      permissions: PERMISSIONS[role] ?? []
    };
  }

  const users = [
    makeUser({
      publicId: 'u-admin',
      name: 'Алексей Волков',
      email: 'admin@krastech.ru',
      password: 'Admin123!',
      role: 'admin',
      phone: '+7 391 200-01-01',
      city: 'Красноярск',
      address: 'пр. Мира, 91'
    }),
    makeUser({
      publicId: 'u-manager',
      name: 'Мария Соколова',
      email: 'manager@krastech.ru',
      password: 'Manager123!',
      role: 'manager',
      phone: '+7 391 200-02-02',
      city: 'Красноярск',
      address: 'ул. Взлётная, 24'
    }),
    makeUser({
      publicId: 'u-anna',
      name: 'Анна Петрова',
      email: 'anna@example.com',
      password: 'User123!',
      role: 'customer',
      phone: '+7 913 771-40-55',
      city: 'Новосибирск',
      address: 'Красный пр., 42'
    }),
    makeUser({
      publicId: 'u-ekaterina',
      name: 'Екатерина Сибирякова',
      email: 'ekaterina@example.com',
      password: 'User123!',
      role: 'customer',
      phone: '+7 391 215-40-12',
      city: 'Красноярск',
      address: 'ул. Карла Маркса, 95'
    })
  ];

  const sessions = [];
  const orders = [];
  const favorites = new Map(); // userDbId -> Set(slug)
  const auditLogs = [];

  const usersRepo = {
    async findByEmail(email) {
      const e = String(email || '').trim().toLowerCase();
      const u = users.find((x) => x.email === e);
      return u ? { ...u, permissions: PERMISSIONS[u.role] ?? [] } : null;
    },
    async findByPublicId(publicId) {
      const u = users.find((x) => x.id === publicId);
      return u ? { ...u, permissions: PERMISSIONS[u.role] ?? [] } : null;
    },
    async listAllWithOrderStats() {
      return users.map((u) => {
        const uo = orders.filter((o) => o.userId === u.id);
        return {
          ...u,
          permissions: PERMISSIONS[u.role] ?? [],
          ordersCount: uo.length,
          totalSpent: uo.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + o.total, 0)
        };
      });
    },
    async countActiveAdmins() {
      return users.filter((u) => u.role === 'admin' && u.status === 'active').length;
    },
    async create({ name, email, passwordHash, phone = '', city = '', address = '', location }) {
      const norm = email.trim().toLowerCase();
      if (users.some((u) => u.email === norm)) {
        throw new ConflictError('Пользователь с таким email уже существует', 'email_exists');
      }
      const u = {
        dbId: nextUserDbId++,
        id: 'u-' + crypto.randomUUID().slice(0, 8),
        name,
        email: norm,
        passwordHash,
        role: 'customer',
        phone,
        city,
        address,
        location,
        status: 'active',
        tokenVersion: 1,
        createdAt: new Date().toISOString(),
        lastLoginAt: null,
        permissions: PERMISSIONS.customer
      };
      users.push(u);
      return { ...u };
    },
    async updateProfile(publicId, patch) {
      const u = users.find((x) => x.id === publicId);
      if (!u) return null;
      if (patch.name !== undefined) u.name = patch.name;
      if (patch.phone !== undefined) u.phone = patch.phone;
      if (patch.city !== undefined) u.city = patch.city;
      if (patch.address !== undefined) u.address = patch.address;
      if (patch.location !== undefined) u.location = patch.location;
      return { ...u, permissions: PERMISSIONS[u.role] ?? [] };
    },
    async touchLastLogin(publicId) {
      const u = users.find((x) => x.id === publicId);
      if (u) u.lastLoginAt = new Date().toISOString();
    },
    async updatePassword(publicId, passwordHash) {
      const u = users.find((x) => x.id === publicId);
      if (!u) return null;
      u.passwordHash = passwordHash;
      u.tokenVersion += 1;
      return { ...u, permissions: PERMISSIONS[u.role] ?? [] };
    },
    async updateRole(publicId, roleCode) {
      const u = users.find((x) => x.id === publicId);
      if (!u) return null;
      u.role = roleCode;
      u.tokenVersion += 1;
      u.permissions = PERMISSIONS[roleCode] ?? [];
      return { ...u };
    },
    async updateStatus(publicId, status) {
      const u = users.find((x) => x.id === publicId);
      if (!u) return null;
      u.status = status;
      u.tokenVersion += 1;
      return { ...u, permissions: PERMISSIONS[u.role] ?? [] };
    }
  };

  const sessionsRepo = {
    async create({ userDbId, jti, refreshTokenHash, ipAddress, userAgent, expiresAt }) {
      const s = {
        user_id: userDbId,
        jti,
        refresh_token_hash: refreshTokenHash,
        ip_address: ipAddress,
        user_agent: userAgent,
        expires_at: expiresAt,
        revoked_at: null
      };
      sessions.push(s);
      return s;
    },
    async findActiveByJti(jti) {
      const now = Date.now();
      return (
        sessions.find(
          (s) => s.jti === jti && !s.revoked_at && new Date(s.expires_at).getTime() > now
        ) || null
      );
    },
    async findActiveByRefreshHash(refreshTokenHash) {
      const now = Date.now();
      return (
        sessions.find(
          (s) =>
            s.refresh_token_hash === refreshTokenHash &&
            !s.revoked_at &&
            new Date(s.expires_at).getTime() > now
        ) || null
      );
    },
    async revokeByJti(jti) {
      for (const s of sessions) {
        if (s.jti === jti && !s.revoked_at) s.revoked_at = new Date().toISOString();
      }
    },
    async revokeAllForUser(userDbId, exceptJti = null) {
      for (const s of sessions) {
        if (s.user_id === userDbId && !s.revoked_at && s.jti !== exceptJti) {
          s.revoked_at = new Date().toISOString();
        }
      }
    }
  };

  const productsRepo = {
    async listCategoriesWithCounts() {
      return categories.map((c) => ({
        ...c,
        count: products.filter((p) => p.category === c.id && p.active !== false).length
      }));
    },
    async listAll({ includeInactive = false } = {}) {
      return products
        .filter((p) => includeInactive || p.active !== false)
        .map(withStock);
    },
    async findBySlug(slug, { includeInactive = false } = {}) {
      const p = products.find((x) => x.id === slug && (includeInactive || x.active !== false));
      return p ? withStock(p) : null;
    },
    async stockBreakdown(slug) {
      const out = {};
      for (const w of warehouses) {
        out[w.id] = stockMap.get(w.id)?.get(slug) || 0;
      }
      return out;
    },
    async create(input) {
      const slug =
        input.id ||
        'p-' +
          String(input.title)
            .toLowerCase()
            .replace(/[^a-zа-яё0-9]+/gi, '-')
            .slice(0, 30) +
          '-' +
          crypto.randomUUID().slice(0, 4);
      const p = {
        id: slug,
        title: input.title,
        brand: input.brand,
        category: input.category,
        price: Number(input.price),
        oldPrice: input.oldPrice ?? null,
        rating: input.rating ?? 4.8,
        reviews: input.reviews ?? 0,
        badge: input.badge ?? null,
        isNew: Boolean(input.isNew),
        isHit: Boolean(input.isHit),
        color: input.color ?? '#0f172a',
        colors: input.colors ?? ['#0f172a'],
        short: input.short ?? '',
        description: input.description ?? '',
        specs: input.specs ?? [],
        image: input.image ?? '/media/placeholder.jpg',
        warrantyMonths: input.warrantyMonths ?? 12,
        active: true
      };
      products.push(p);
      const initQty = Number.isInteger(input.stock) ? input.stock : 0;
      stockMap.get(warehouses[0].id).set(slug, initQty);
      return withStock(p);
    },
    async update(slug, patch) {
      const p = products.find((x) => x.id === slug);
      if (!p) return null;
      const { stock, ...rest } = patch;
      Object.assign(p, rest);
      if (stock !== undefined) {
        const diff = Number(stock) - totalStock(slug);
        const cur = stockMap.get(warehouses[0].id).get(slug) || 0;
        stockMap.get(warehouses[0].id).set(slug, Math.max(0, cur + diff));
      }
      return withStock(p);
    },
    async setActive(slug, active) {
      const p = products.find((x) => x.id === slug);
      if (!p) return null;
      p.active = Boolean(active);
      return withStock(p);
    },
    async remove(slug) {
      const idx = products.findIndex((x) => x.id === slug);
      if (idx === -1) return null;
      const hasOrders = orders.some((o) => o.items.some((i) => i.productId === slug));
      if (hasOrders) {
        products[idx].active = false;
        return { archived: true, product: withStock(products[idx]) };
      }
      const [removed] = products.splice(idx, 1);
      for (const m of stockMap.values()) m.delete(slug);
      return { archived: false, product: removed };
    }
  };

  const warehousesRepo = {
    async listWarehouses() {
      return warehouses.map((w) => ({ ...w }));
    },
    async listAllStocks() {
      const out = [];
      for (const [wid, m] of stockMap.entries()) {
        for (const [pid, qty] of m.entries()) {
          out.push({ warehouseId: wid, productId: pid, qty, reserved: 0, updatedAt: new Date().toISOString() });
        }
      }
      return out;
    },
    async setStock(warehouseCode, productSlug, qty) {
      const w = warehouses.find((x) => x.id === warehouseCode);
      const p = products.find((x) => x.id === productSlug);
      if (!w || !p) return null;
      const m = stockMap.get(w.id);
      const before = m.get(p.id) || 0;
      m.set(p.id, qty);
      return { warehouse: w, product: withStock(p), before, after: qty };
    }
  };

  const deliveryRepo = {
    async listCities() {
      return cities.map((c) => ({ ...c }));
    },
    async listPickupPoints() {
      return pickupPoints.map((p) => ({ ...p }));
    }
  };

  const ordersRepo = {
    async findByIdOrNumber(idOrNumber) {
      return orders.find((o) => o.id === idOrNumber || o.number === idOrNumber) || null;
    },
    async listAll() {
      return [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async listByUser(userPublicId) {
      return orders
        .filter((o) => o.userId === userPublicId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async createAtomic({
      userPublicId,
      customer,
      items,
      delivery,
      payment,
      promo,
      deliveryPointId,
      deliveryEstimate,
      quote
    }) {
      // Агрегируем и проверяем лимит 10 шт.
      const agg = new Map();
      for (const it of items) agg.set(it.productId, (agg.get(it.productId) || 0) + it.qty);
      for (const [pid, qty] of agg) {
        if (qty > 10) {
          throw new ConflictError('Максимум 10 штук одного товара', 'max_qty_exceeded');
        }
        if (totalStock(pid) < qty) {
          throw new ConflictError('Недостаточно остатков на складе', 'out_of_stock');
        }
      }

      // Приоритетный порядок складов: сначала город клиента
      const orderedWh = [
        ...warehouses.filter((w) => w.city === customer.city),
        ...warehouses.filter((w) => w.city !== customer.city)
      ];

      const allocations = [];
      const orderItems = [];
      let subtotal = 0;

      for (const [pid, qty] of agg) {
        const prod = products.find((p) => p.id === pid);
        let left = qty;
        for (const w of orderedWh) {
          if (left <= 0) break;
          const m = stockMap.get(w.id);
          const avail = m.get(pid) || 0;
          if (avail <= 0) continue;
          const take = Math.min(avail, left);
          m.set(pid, avail - take);
          left -= take;
          allocations.push({ warehouseId: w.id, warehouseName: w.name, productId: pid, qty: take });
        }
        subtotal += prod.price * qty;
        orderItems.push({
          productId: prod.id,
          title: prod.title,
          brand: prod.brand,
          image: prod.image,
          price: prod.price,
          qty
        });
      }

      const discount = promo === 'KT10' ? Math.round(subtotal * 0.1) : 0;
      const deliveryPrice =
        delivery === 'pickup' ? 0 : subtotal - discount >= 50000 ? 0 : quote?.courier?.price ?? 490;
      const total = subtotal - discount + deliveryPrice;
      const seq = ++nextOrderSeq;
      const now = new Date().toISOString();
      const point = deliveryPointId
        ? pickupPoints.find((p) => p.id === deliveryPointId) || null
        : null;

      const order = {
        id: 'ord-' + crypto.randomUUID().slice(0, 8),
        number: 'KT-' + seq,
        userId: userPublicId,
        customer,
        items: orderItems,
        subtotal,
        discount,
        deliveryPrice,
        total,
        promo: promo || null,
        delivery,
        payment,
        paymentStatus: payment === 'on_delivery' ? 'pending' : 'paid',
        status: 'new',
        deliveryPoint: point,
        deliveryEstimate,
        allocations,
        history: [{ status: 'new', ts: now, by: customer.email }],
        createdAt: now,
        updatedAt: now
      };
      orders.push(order);
      return order;
    },
    async updateStatusAtomic(orderKey, newStatus, actorEmail) {
      const order = orders.find((o) => o.id === orderKey || o.number === orderKey);
      if (!order) return null;
      const from = order.status;
      if (!ALLOWED_TRANSITIONS[from]?.has(newStatus)) {
        throw new ConflictError(
          `Недопустимый переход статуса заказа: ${from} → ${newStatus}`,
          'invalid_status_transition'
        );
      }
      let restored = 0;
      if (newStatus === 'cancelled' && from !== 'cancelled') {
        for (const a of order.allocations || []) {
          const m = stockMap.get(a.warehouseId);
          if (m) {
            m.set(a.productId, (m.get(a.productId) || 0) + a.qty);
            restored += a.qty;
          }
        }
      }
      const now = new Date().toISOString();
      order.status = newStatus;
      order.updatedAt = now;
      order.history.push({
        status: newStatus,
        ts: now,
        by: actorEmail,
        ...(restored > 0 ? { restoredUnits: restored } : {})
      });
      return { order, from, restored };
    }
  };

  const favoritesRepo = {
    async listSlugsForUser(userDbId) {
      return [...(favorites.get(userDbId) || [])];
    },
    async add(userDbId, productSlug) {
      const exists = products.some((p) => p.id === productSlug && p.active !== false);
      if (!exists) return false;
      if (!favorites.has(userDbId)) favorites.set(userDbId, new Set());
      favorites.get(userDbId).add(productSlug);
      return true;
    },
    async remove(userDbId, productSlug) {
      favorites.get(userDbId)?.delete(productSlug);
    }
  };

  const auditRepo = {
    async insert(entry) {
      auditLogs.unshift({
        id: nextLogId++,
        ts: new Date().toISOString(),
        ...entry
      });
    },
    async list({ level, action, q, actorId, limit = 60, offset = 0 } = {}) {
      let list = auditLogs;
      if (level) list = list.filter((e) => e.level === level);
      if (action) list = list.filter((e) => e.action === action);
      if (actorId) list = list.filter((e) => e.actor?.id === actorId);
      if (q) {
        const needle = String(q).toLowerCase();
        list = list.filter((e) => JSON.stringify(e).toLowerCase().includes(needle));
      }
      const lim = Math.min(Math.max(Number(limit) || 60, 1), 200);
      const off = Math.max(Number(offset) || 0, 0);
      return { total: list.length, items: list.slice(off, off + lim) };
    },
    async summary() {
      const cutoff = Date.now() - 24 * 3600 * 1000;
      const recent = auditLogs.filter((e) => new Date(e.ts).getTime() >= cutoff);
      return {
        total: auditLogs.length,
        last24h: recent.length,
        warnings24h: recent.filter((e) => e.level === 'warn').length,
        security24h: recent.filter((e) => e.level === 'security').length
      };
    }
  };

  const statsRepo = {
    async getDashboardStats() {
      const valid = orders.filter((o) => o.status !== 'cancelled');
      const revenue = valid.reduce((s, o) => s + o.total, 0);
      const byStatus = { new: 0, processing: 0, shipped: 0, done: 0, cancelled: 0 };
      for (const o of orders) {
        if (o.status in byStatus) byStatus[o.status] += 1;
      }

      // Группировка по дням в часовом поясе Красноярска (UTC+7)
      const krasOffsetMs = 7 * 3600 * 1000;
      const byDay = new Map();
      for (const o of valid) {
        const krasDate = new Date(new Date(o.createdAt).getTime() + krasOffsetMs);
        const key = krasDate.toISOString().slice(0, 10);
        const cur = byDay.get(key) || { orders: 0, revenue: 0 };
        cur.orders += 1;
        cur.revenue += o.total;
        byDay.set(key, cur);
      }

      const salesByDay = [...byDay.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, v]) => ({
          date,
          label: new Date(date + 'T00:00:00Z').toLocaleDateString('ru-RU', {
            weekday: 'short',
            timeZone: 'UTC'
          }),
          orders: v.orders,
          revenue: v.revenue
        }));

      const topMap = new Map();
      for (const o of valid) {
        for (const it of o.items) {
          const cur = topMap.get(it.productId) || {
            productId: it.productId,
            title: it.title,
            qty: 0,
            revenue: 0
          };
          cur.qty += it.qty;
          cur.revenue += it.price * it.qty;
          topMap.set(it.productId, cur);
        }
      }

      return {
        revenue,
        orders: orders.length,
        validOrders: valid.length,
        averageOrder: valid.length ? Math.round(revenue / valid.length) : 0,
        customers: users.filter((u) => u.role === 'customer').length,
        products: products.filter((p) => p.active !== false).length,
        lowStock: products
          .filter((p) => p.active !== false && totalStock(p.id) <= 5)
          .map((p) => ({ id: p.id, title: p.title, image: p.image, stock: totalStock(p.id) })),
        salesByDay,
        byStatus,
        topProducts: [...topMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
        recentOrders: (await ordersRepo.listAll()).slice(0, 6),
        generatedAt: new Date().toISOString()
      };
    }
  };

  return {
    users: usersRepo,
    sessions: sessionsRepo,
    products: productsRepo,
    warehouses: warehousesRepo,
    delivery: deliveryRepo,
    orders: ordersRepo,
    favorites: favoritesRepo,
    audit: auditRepo,
    stats: statsRepo,
    _raw: { users, orders, sessions, products, stockMap }
  };
}
