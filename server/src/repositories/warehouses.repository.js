import { sql } from '../db/pool.js';

export function createWarehousesRepository(pool) {
  return {
    async listWarehouses() {
      const res = await pool.request().query(`
        SELECT
          w.id AS db_id,
          w.code AS id,
          w.name,
          c.name AS city,
          w.address,
          w.lat,
          w.lng,
          w.handling_minutes AS handlingMinutes,
          w.cutoff_time AS cutoff,
          w.phone
        FROM dbo.warehouses w
        INNER JOIN dbo.cities c ON c.id = w.city_id
        WHERE w.is_active = 1
        ORDER BY w.id ASC
      `);
      return res.recordset.map((r) => ({
        dbId: r.db_id,
        id: r.id,
        name: r.name,
        city: r.city,
        address: r.address,
        lat: Number(r.lat),
        lng: Number(r.lng),
        handlingMinutes: Number(r.handlingMinutes),
        cutoff: r.cutoff,
        phone: r.phone
      }));
    },

    async listAllStocks() {
      const res = await pool.request().query(`
        SELECT
          w.code AS warehouseId,
          p.slug AS productId,
          ws.quantity AS qty,
          ws.reserved,
          ws.updated_at AS updatedAt
        FROM dbo.warehouse_stocks ws
        INNER JOIN dbo.warehouses w ON w.id = ws.warehouse_id
        INNER JOIN dbo.products p   ON p.id = ws.product_id
      `);
      return res.recordset.map((r) => ({
        warehouseId: r.warehouseId,
        productId: r.productId,
        qty: Number(r.qty),
        reserved: Number(r.reserved),
        updatedAt: r.updatedAt instanceof Date ? r.updatedAt.toISOString() : r.updatedAt
      }));
    },

    async setStock(warehouseCode, productSlug, qty) {
      const existing = await pool
        .request()
        .input('wh_code', sql.NVarChar(40), warehouseCode)
        .input('prod_slug', sql.NVarChar(80), productSlug)
        .query(`
          SELECT
            w.id AS warehouse_id, w.code AS warehouse_code, w.name AS warehouse_name,
            p.id AS product_id, p.slug AS product_slug, p.title AS product_title,
            ws.quantity AS before_qty
          FROM dbo.warehouses w
          INNER JOIN dbo.products p ON p.slug = @prod_slug
          LEFT JOIN dbo.warehouse_stocks ws ON ws.warehouse_id = w.id AND ws.product_id = p.id
          WHERE w.code = @wh_code
        `);

      const row = existing.recordset[0];
      if (!row) return null;

      await pool
        .request()
        .input('wid', sql.Int, row.warehouse_id)
        .input('pid', sql.Int, row.product_id)
        .input('qty', sql.Int, qty)
        .query(`
          MERGE dbo.warehouse_stocks AS target
          USING (SELECT @wid AS warehouse_id, @pid AS product_id) AS src
          ON target.warehouse_id = src.warehouse_id AND target.product_id = src.product_id
          WHEN MATCHED THEN
            UPDATE SET quantity = @qty, updated_at = SYSUTCDATETIME()
          WHEN NOT MATCHED THEN
            INSERT (warehouse_id, product_id, quantity, reserved) VALUES (@wid, @pid, @qty, 0);
        `);

      return {
        warehouse: { id: row.warehouse_code, name: row.warehouse_name },
        productSlug: row.product_slug,
        productTitle: row.product_title,
        before: Number(row.before_qty ?? 0),
        after: qty
      };
    }
  };
}
