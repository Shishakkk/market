import crypto from 'node:crypto';
import { sql, withTransaction } from '../db/pool.js';

function parseJson(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function mapProductRow(row) {
  if (!row) return null;
  return {
    dbId: row.id,
    id: row.slug,
    sku: row.sku,
    title: row.title,
    brand: row.brand,
    category: row.category_slug,
    price: Number(row.price),
    oldPrice: row.old_price !== null && row.old_price !== undefined ? Number(row.old_price) : null,
    rating: Number(row.rating),
    reviews: Number(row.reviews_count),
    stock: Number(row.available_stock ?? row.total_stock ?? 0),
    badge: row.badge ?? null,
    isNew: Boolean(row.is_new),
    isHit: Boolean(row.is_hit),
    color: row.color || '#f26a3d',
    colors: parseJson(row.colors_json, []),
    short: row.short_description ?? '',
    description: row.description ?? '',
    specs: parseJson(row.specs_json, []),
    image: row.image_url || '/media/products/placeholder.svg',
    warrantyMonths: Number(row.warranty_months ?? 12),
    active: Boolean(row.is_active),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
  };
}

function slugify(value) {
  return (
    String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9а-яё]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || `item-${crypto.randomBytes(3).toString('hex')}`
  );
}

export function createProductsRepository(pool) {
  return {
    async listCategoriesWithCounts() {
      const res = await pool.request().query(`
        SELECT
          c.slug AS id,
          c.name,
          c.icon,
          COUNT(p.id) AS count
        FROM dbo.categories c
        LEFT JOIN dbo.products p ON p.category_id = c.id AND p.is_active = 1
        GROUP BY c.id, c.slug, c.name, c.icon
        ORDER BY c.id ASC
      `);
      return res.recordset.map((r) => ({ id: r.id, name: r.name, icon: r.icon, count: Number(r.count) }));
    },

    async listAll({ includeInactive = false } = {}) {
      const where = includeInactive ? '' : 'WHERE is_active = 1';
      const res = await pool.request().query(`
        SELECT * FROM dbo.vw_catalog_products ${where} ORDER BY created_at DESC, id ASC
      `);
      return res.recordset.map(mapProductRow);
    },

    async findBySlug(slug, { includeInactive = false } = {}) {
      const where = includeInactive ? 'WHERE slug = @slug' : 'WHERE slug = @slug AND is_active = 1';
      const res = await pool
        .request()
        .input('slug', sql.NVarChar(80), slug)
        .query(`SELECT * FROM dbo.vw_catalog_products ${where}`);
      return mapProductRow(res.recordset[0]);
    },

    async stockBreakdown(slug) {
      const res = await pool
        .request()
        .input('slug', sql.NVarChar(80), slug)
        .query(`
          SELECT
            w.code AS warehouseId,
            w.name AS warehouseName,
            c.name AS city,
            ISNULL(ws.quantity - ws.reserved, 0) AS qty
          FROM dbo.warehouses w
          INNER JOIN dbo.cities c ON c.id = w.city_id
          LEFT JOIN dbo.products p ON p.slug = @slug
          LEFT JOIN dbo.warehouse_stocks ws ON ws.warehouse_id = w.id AND ws.product_id = p.id
          WHERE w.is_active = 1
          ORDER BY w.id ASC
        `);
      return res.recordset.map((r) => ({
        warehouseId: r.warehouseId,
        warehouseName: r.warehouseName,
        city: r.city,
        qty: Number(r.qty)
      }));
    },

    async create(input) {
      const slug = input.id ? slugify(input.id) : slugify(`${input.brand}-${input.title}`);
      const sku = `KT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      return withTransaction(pool, async (tx) => {
        const inserted = await tx
          .request()
          .input('slug', sql.NVarChar(80), slug)
          .input('sku', sql.NVarChar(40), sku)
          .input('category_slug', sql.NVarChar(60), input.category)
          .input('title', sql.NVarChar(180), input.title)
          .input('brand', sql.NVarChar(80), input.brand)
          .input('price', sql.Decimal(12, 2), input.price)
          .input('old_price', sql.Decimal(12, 2), input.oldPrice ?? null)
          .input('rating', sql.Decimal(3, 2), input.rating ?? 4.5)
          .input('reviews_count', sql.Int, input.reviews ?? 0)
          .input('badge', sql.NVarChar(40), input.badge ?? null)
          .input('is_new', sql.Bit, input.isNew ? 1 : 0)
          .input('is_hit', sql.Bit, input.isHit ? 1 : 0)
          .input('color', sql.NVarChar(16), input.color || '#f26a3d')
          .input('colors_json', sql.NVarChar(300), JSON.stringify(input.colors || []))
          .input('short_description', sql.NVarChar(300), input.short || '')
          .input('description', sql.NVarChar(2000), input.description || '')
          .input('specs_json', sql.NVarChar(sql.MAX), JSON.stringify(input.specs || []))
          .input('image_url', sql.NVarChar(300), input.image || '/media/products/placeholder.svg')
          .input('warranty_months', sql.SmallInt, input.warrantyMonths ?? 12)
          .query(`
            INSERT INTO dbo.products (
              slug, sku, category_id, title, brand, price, old_price,
              rating, reviews_count, badge, is_new, is_hit, color, colors_json,
              short_description, description, specs_json, image_url, warranty_months, is_active
            )
            OUTPUT INSERTED.id, INSERTED.slug
            SELECT
              @slug, @sku, c.id, @title, @brand, @price, @old_price,
              @rating, @reviews_count, @badge, @is_new, @is_hit, @color, @colors_json,
              @short_description, @description, @specs_json, @image_url, @warranty_months, 1
            FROM dbo.categories c
            WHERE c.slug = @category_slug
          `);

        const productId = inserted.recordset[0]?.id;
        const initialStock = Math.max(0, Math.trunc(Number(input.stock ?? 0)));

        await tx
          .request()
          .input('product_id', sql.Int, productId)
          .input('initial_stock', sql.Int, initialStock)
          .query(`
            INSERT INTO dbo.warehouse_stocks (warehouse_id, product_id, quantity, reserved)
            SELECT
              w.id,
              @product_id,
              CASE WHEN w.id = (SELECT MIN(id) FROM dbo.warehouses) THEN @initial_stock ELSE 0 END,
              0
            FROM dbo.warehouses w
          `);

        return slug;
      }).then((createdSlug) => this.findBySlug(createdSlug, { includeInactive: true }));
    },

    async update(slug, patch) {
      return withTransaction(pool, async (tx) => {
        const req = tx.request().input('slug', sql.NVarChar(80), slug);
        const sets = [];
        const map = [
          ['title', 'title', sql.NVarChar(180)],
          ['brand', 'brand', sql.NVarChar(80)],
          ['price', 'price', sql.Decimal(12, 2)],
          ['oldPrice', 'old_price', sql.Decimal(12, 2)],
          ['rating', 'rating', sql.Decimal(3, 2)],
          ['reviews', 'reviews_count', sql.Int],
          ['badge', 'badge', sql.NVarChar(40)],
          ['color', 'color', sql.NVarChar(16)],
          ['short', 'short_description', sql.NVarChar(300)],
          ['description', 'description', sql.NVarChar(2000)],
          ['image', 'image_url', sql.NVarChar(300)],
          ['warrantyMonths', 'warranty_months', sql.SmallInt]
        ];
        for (const [jsKey, col, type] of map) {
          if (patch[jsKey] !== undefined) {
            req.input(col, type, patch[jsKey]);
            sets.push(`${col} = @${col}`);
          }
        }
        if (patch.category !== undefined) {
          req.input('category_slug', sql.NVarChar(60), patch.category);
          sets.push('category_id = (SELECT id FROM dbo.categories WHERE slug = @category_slug)');
        }
        if (patch.isNew !== undefined) {
          req.input('is_new', sql.Bit, patch.isNew ? 1 : 0);
          sets.push('is_new = @is_new');
        }
        if (patch.isHit !== undefined) {
          req.input('is_hit', sql.Bit, patch.isHit ? 1 : 0);
          sets.push('is_hit = @is_hit');
        }
        if (patch.active !== undefined) {
          req.input('is_active', sql.Bit, patch.active ? 1 : 0);
          sets.push('is_active = @is_active');
        }
        if (patch.colors !== undefined) {
          req.input('colors_json', sql.NVarChar(300), JSON.stringify(patch.colors));
          sets.push('colors_json = @colors_json');
        }
        if (patch.specs !== undefined) {
          req.input('specs_json', sql.NVarChar(sql.MAX), JSON.stringify(patch.specs));
          sets.push('specs_json = @specs_json');
        }

        if (sets.length) {
          await req.query(`UPDATE dbo.products SET ${sets.join(', ')} WHERE slug = @slug`);
        }

        if (patch.stock !== undefined) {
          const target = Math.max(0, Math.trunc(Number(patch.stock)));
          const rows = await tx
            .request()
            .input('slug', sql.NVarChar(80), slug)
            .query(`
              SELECT ws.warehouse_id, ws.product_id, ws.quantity
              FROM dbo.warehouse_stocks ws
              INNER JOIN dbo.products p ON p.id = ws.product_id
              WHERE p.slug = @slug
              ORDER BY ws.warehouse_id ASC
            `);
          const list = rows.recordset;
          if (list.length) {
            const currentTotal = list.reduce((s, r) => s + Number(r.quantity), 0);
            let delta = target - currentTotal;
            if (delta > 0) {
              await tx
                .request()
                .input('wid', sql.Int, list[0].warehouse_id)
                .input('pid', sql.Int, list[0].product_id)
                .input('delta', sql.Int, delta)
                .query('UPDATE dbo.warehouse_stocks SET quantity = quantity + @delta, updated_at = SYSUTCDATETIME() WHERE warehouse_id = @wid AND product_id = @pid');
            } else if (delta < 0) {
              let left = -delta;
              for (const row of list) {
                if (left <= 0) break;
                const take = Math.min(Number(row.quantity), left);
                if (take > 0) {
                  await tx
                    .request()
                    .input('wid', sql.Int, row.warehouse_id)
                    .input('pid', sql.Int, row.product_id)
                    .input('take', sql.Int, take)
                    .query('UPDATE dbo.warehouse_stocks SET quantity = quantity - @take, updated_at = SYSUTCDATETIME() WHERE warehouse_id = @wid AND product_id = @pid');
                  left -= take;
                }
              }
            }
          }
        }
      }).then(() => this.findBySlug(slug, { includeInactive: true }));
    },

    async setActive(slug, active) {
      await pool
        .request()
        .input('slug', sql.NVarChar(80), slug)
        .input('active', sql.Bit, active ? 1 : 0)
        .query('UPDATE dbo.products SET is_active = @active WHERE slug = @slug');
      return this.findBySlug(slug, { includeInactive: true });
    },

    async remove(slug) {
      const res = await pool
        .request()
        .input('slug', sql.NVarChar(80), slug)
        .query('DELETE FROM dbo.products WHERE slug = @slug');
      return (res.rowsAffected?.[0] ?? 0) > 0;
    }
  };
}
