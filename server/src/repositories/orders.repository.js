import crypto from 'node:crypto';
import { sql } from '../db/pool.js';

function parseJson(val, fallback) {
  try {
    return val ? JSON.parse(val) : fallback;
  } catch {
    return fallback;
  }
}

export function createOrdersRepository(pool) {
  async function hydrateOrders(orderRows) {
    if (!orderRows.length) return [];
    const ids = orderRows.map((o) => o.id);
    const idCsv = ids.join(',');

    const [itemsRes, histRes] = await Promise.all([
      pool.request().query(`
        SELECT order_id, product_slug, title, brand, image_url, unit_price, quantity
        FROM dbo.order_items
        WHERE order_id IN (${idCsv})
        ORDER BY id ASC
      `),
      pool.request().query(`
        SELECT order_id, to_status, changed_by, restored_units, created_at
        FROM dbo.order_status_history
        WHERE order_id IN (${idCsv})
        ORDER BY id ASC
      `)
    ]);

    const itemsByOrder = new Map();
    for (const r of itemsRes.recordset) {
      if (!itemsByOrder.has(r.order_id)) itemsByOrder.set(r.order_id, []);
      itemsByOrder.get(r.order_id).push({
        productId: r.product_slug,
        title: r.title,
        brand: r.brand,
        image: r.image_url,
        price: Number(r.unit_price),
        qty: Number(r.quantity)
      });
    }

    const histByOrder = new Map();
    for (const r of histRes.recordset) {
      if (!histByOrder.has(r.order_id)) histByOrder.set(r.order_id, []);
      histByOrder.get(r.order_id).push({
        status: r.to_status,
        ts: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
        by: r.changed_by,
        ...(r.restored_units > 0 ? { restoredUnits: Number(r.restored_units) } : {})
      });
    }

    return orderRows.map((o) => ({
      id: o.public_id,
      number: o.order_number,
      userId: o.user_public_id,
      customer: {
        name: o.customer_name,
        email: o.customer_email,
        phone: o.customer_phone,
        city: o.city_name,
        address: o.delivery_address,
        comment: o.customer_comment ?? ''
      },
      items: itemsByOrder.get(o.id) ?? [],
      subtotal: Number(o.subtotal),
      discount: Number(o.discount),
      deliveryPrice: Number(o.delivery_price),
      total: Number(o.total),
      promo: o.promo_code ?? null,
      delivery: o.delivery_mode,
      payment: o.payment_method,
      paymentStatus: o.payment_status ?? 'pending',
      status: o.status,
      deliveryPoint: o.pickup_point_code
        ? {
            id: o.pickup_point_code,
            name: o.pickup_point_name,
            city: o.city_name,
            address: o.pickup_point_address,
            hours: o.pickup_point_hours ?? '',
            phone: o.pickup_point_phone ?? ''
          }
        : null,
      deliveryEstimate: parseJson(o.delivery_estimate_json, null),
      allocations: parseJson(o.allocations_json, []),
      history: histByOrder.get(o.id) ?? [],
      createdAt: o.created_at instanceof Date ? o.created_at.toISOString() : o.created_at,
      updatedAt: o.updated_at instanceof Date ? o.updated_at.toISOString() : o.updated_at
    }));
  }

  const ORDER_SELECT = `
    SELECT
      o.id, o.public_id, o.order_number, u.public_id AS user_public_id,
      o.customer_name, o.customer_email, o.customer_phone,
      c.name AS city_name, o.delivery_address, o.customer_comment,
      o.delivery_mode, o.payment_method, o.status, o.promo_code,
      o.subtotal, o.discount, o.delivery_price, o.total,
      o.delivery_estimate_json, o.allocations_json,
      o.created_at, o.updated_at,
      pp.code AS pickup_point_code, pp.name AS pickup_point_name,
      pp.address AS pickup_point_address, pp.working_hours AS pickup_point_hours,
      pp.phone AS pickup_point_phone,
      pay.status AS payment_status
    FROM dbo.orders o
    INNER JOIN dbo.users u ON u.id = o.user_id
    INNER JOIN dbo.cities c ON c.id = o.city_id
    LEFT JOIN dbo.pickup_points pp ON pp.id = o.pickup_point_id
    LEFT JOIN dbo.payments pay ON pay.order_id = o.id
  `;

  return {
    async findByIdOrNumber(idOrNumber) {
      const res = await pool
        .request()
        .input('key', sql.NVarChar(40), idOrNumber)
        .query(`${ORDER_SELECT} WHERE o.public_id = @key OR o.order_number = @key`);
      const hydrated = await hydrateOrders(res.recordset);
      return hydrated[0] ?? null;
    },

    async listAll() {
      const res = await pool.request().query(`${ORDER_SELECT} ORDER BY o.created_at DESC`);
      return hydrateOrders(res.recordset);
    },

    async listByUser(userPublicId) {
      const res = await pool
        .request()
        .input('uid', sql.NVarChar(40), userPublicId)
        .query(`${ORDER_SELECT} WHERE u.public_id = @uid ORDER BY o.created_at DESC`);
      return hydrateOrders(res.recordset);
    },

    async createAtomic({
      userDbId,
      customer,
      items,
      delivery,
      payment,
      promo,
      deliveryPointId,
      deliveryEstimate
    }) {
      const publicId = `ord-${crypto.randomUUID().slice(0, 8)}`;
      const result = await pool
        .request()
        .input('public_id', sql.NVarChar(40), publicId)
        .input('user_id', sql.Int, userDbId)
        .input('city_name', sql.NVarChar(100), customer.city)
        .input('customer_name', sql.NVarChar(100), customer.name)
        .input('customer_email', sql.NVarChar(160), customer.email)
        .input('customer_phone', sql.NVarChar(32), customer.phone)
        .input('delivery_address', sql.NVarChar(250), customer.address)
        .input('customer_comment', sql.NVarChar(500), customer.comment || '')
        .input('delivery_mode', sql.NVarChar(20), delivery)
        .input('payment_method', sql.NVarChar(20), payment)
        .input('promo_code', sql.NVarChar(30), promo ?? null)
        .input('pickup_point_code', sql.NVarChar(60), deliveryPointId ?? null)
        .input('items_json', sql.NVarChar(sql.MAX), JSON.stringify(items))
        .input(
          'delivery_estimate_json',
          sql.NVarChar(sql.MAX),
          deliveryEstimate ? JSON.stringify(deliveryEstimate) : null
        )
        .execute('dbo.sp_create_order');

      const createdKey = result.recordset[0]?.public_id ?? publicId;
      return this.findByIdOrNumber(createdKey);
    },

    async updateStatusAtomic(orderKey, newStatus, actorEmail) {
      const result = await pool
        .request()
        .input('order_key', sql.NVarChar(40), orderKey)
        .input('new_status', sql.NVarChar(20), newStatus)
        .input('actor_email', sql.NVarChar(160), actorEmail)
        .execute('dbo.sp_update_order_status');

      const row = result.recordset[0];
      const order = await this.findByIdOrNumber(orderKey);
      return {
        order,
        from: row?.from_status,
        to: row?.to_status ?? newStatus,
        restored: Number(row?.restored_units ?? 0)
      };
    }
  };
}
