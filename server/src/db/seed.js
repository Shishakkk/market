import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config/env.js';
import { products as catalogProducts } from '../catalog.js';
import {
  buildInitialStocks,
  DEMO_USER_LOCATIONS,
  resolveLocation,
  WAREHOUSES
} from '../delivery.js';
import { hashPassword } from '../utils/crypto.js';
import { closePool, getPool, sql } from './pool.js';
import { runMigrations } from './migrator.js';

export const DEMO_USERS = [
  {
    publicId: 'u-admin',
    name: 'Алексей Смирнов',
    email: 'admin@krastech.ru',
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin123!',
    role: 'admin',
    phone: '+7 999 000-01-01',
    city: 'Москва'
  },
  {
    publicId: 'u-manager',
    name: 'Марина Орлова',
    email: 'manager@krastech.ru',
    password: process.env.SEED_MANAGER_PASSWORD || 'Manager123!',
    role: 'manager',
    phone: '+7 999 000-02-02',
    city: 'Санкт-Петербург'
  },
  {
    publicId: 'u-anna',
    name: 'Анна Ковалёва',
    email: 'anna@example.com',
    password: process.env.SEED_USER_PASSWORD || 'User123!',
    role: 'customer',
    phone: '+7 916 441-19-20',
    city: 'Москва'
  },
  {
    publicId: 'u-dmitry',
    name: 'Дмитрий Волков',
    email: 'dmitry@example.com',
    password: process.env.SEED_USER_PASSWORD || 'User123!',
    role: 'customer',
    phone: '+7 921 304-88-11',
    city: 'Санкт-Петербург'
  },
  {
    publicId: 'u-sofia',
    name: 'София Белова',
    email: 'sofia@example.com',
    password: process.env.SEED_USER_PASSWORD || 'User123!',
    role: 'customer',
    phone: '+7 987 512-09-34',
    city: 'Казань'
  },
  {
    publicId: 'u-ilya',
    name: 'Илья Морозов',
    email: 'ilya@example.com',
    password: process.env.SEED_USER_PASSWORD || 'User123!',
    role: 'customer',
    phone: '+7 913 771-40-55',
    city: 'Новосибирск'
  },
  {
    publicId: 'u-ekaterina',
    name: 'Екатерина Сибирякова',
    email: 'ekaterina@example.com',
    password: process.env.SEED_USER_PASSWORD || 'User123!',
    role: 'customer',
    phone: '+7 391 215-40-12',
    city: 'Красноярск'
  }
];

export async function seedDatabase(pool, { reset = false } = {}) {
  await runMigrations(pool);

  if (reset) {
    await pool.request().batch(`
      DELETE FROM dbo.audit_logs;
      DELETE FROM dbo.order_status_history;
      DELETE FROM dbo.payments;
      DELETE FROM dbo.order_items;
      DELETE FROM dbo.orders;
      DELETE FROM dbo.user_favorites;
      DELETE FROM dbo.warehouse_stocks;
      DELETE FROM dbo.user_sessions;
      DELETE FROM dbo.products;
      DELETE FROM dbo.users;
    `);
  }

  // 1. Seed demo users idempotently
  for (const user of DEMO_USERS) {
    const preset = DEMO_USER_LOCATIONS[user.email];
    const loc = preset
      ? { lat: preset.lat, lng: preset.lng, address: preset.address, precision: 'street' }
      : resolveLocation(user.city, '');

    await pool
      .request()
      .input('public_id', sql.NVarChar(40), user.publicId)
      .input('role_code', sql.NVarChar(30), user.role)
      .input('city_name', sql.NVarChar(100), user.city)
      .input('name', sql.NVarChar(100), user.name)
      .input('email', sql.NVarChar(160), user.email)
      .input('password_hash', sql.NVarChar(255), hashPassword(user.password))
      .input('phone', sql.NVarChar(32), user.phone)
      .input('address', sql.NVarChar(250), loc.address || '')
      .input('lat', sql.Decimal(9, 6), loc.lat)
      .input('lng', sql.Decimal(9, 6), loc.lng)
      .input('location_label', sql.NVarChar(250), loc.address || user.city)
      .input('location_precision', sql.NVarChar(20), loc.precision || 'street')
      .query(`
        IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE email = @email)
        BEGIN
            INSERT INTO dbo.users (
                public_id, role_id, city_id, name, email, password_hash,
                phone, address, lat, lng, location_label, location_precision, status
            )
            SELECT
                @public_id, r.id, c.id, @name, @email, @password_hash,
                @phone, @address, @lat, @lng, @location_label, @location_precision, N'active'
            FROM dbo.roles r
            LEFT JOIN dbo.cities c ON c.name = @city_name
            WHERE r.code = @role_code;
        END
      `);
  }

  // 2. Seed 16 catalog products idempotently
  for (let i = 0; i < catalogProducts.length; i += 1) {
    const p = catalogProducts[i];
    const sku = `KT-${String(1001 + i)}`;
    await pool
      .request()
      .input('slug', sql.NVarChar(80), p.id)
      .input('sku', sql.NVarChar(40), sku)
      .input('category_slug', sql.NVarChar(60), p.category)
      .input('title', sql.NVarChar(180), p.title)
      .input('brand', sql.NVarChar(80), p.brand)
      .input('price', sql.Decimal(12, 2), p.price)
      .input('old_price', sql.Decimal(12, 2), p.oldPrice ?? null)
      .input('rating', sql.Decimal(3, 2), p.rating ?? 4.5)
      .input('reviews_count', sql.Int, p.reviews ?? 0)
      .input('badge', sql.NVarChar(40), p.badge ?? null)
      .input('is_new', sql.Bit, p.isNew ? 1 : 0)
      .input('is_hit', sql.Bit, p.isHit ? 1 : 0)
      .input('color', sql.NVarChar(16), p.color || '#f26a3d')
      .input('colors_json', sql.NVarChar(300), JSON.stringify(p.colors || []))
      .input('short_description', sql.NVarChar(300), p.short || '')
      .input('description', sql.NVarChar(2000), p.description || '')
      .input('specs_json', sql.NVarChar(sql.MAX), JSON.stringify(p.specs || []))
      .input('image_url', sql.NVarChar(300), p.image || '/media/products/placeholder.svg')
      .query(`
        IF NOT EXISTS (SELECT 1 FROM dbo.products WHERE slug = @slug)
        BEGIN
            INSERT INTO dbo.products (
                slug, sku, category_id, title, brand, price, old_price,
                rating, reviews_count, badge, is_new, is_hit, color, colors_json,
                short_description, description, specs_json, image_url, warranty_months, is_active
            )
            SELECT
                @slug, @sku, c.id, @title, @brand, @price, @old_price,
                @rating, @reviews_count, @badge, @is_new, @is_hit, @color, @colors_json,
                @short_description, @description, @specs_json, @image_url, 12, 1
            FROM dbo.categories c
            WHERE c.slug = @category_slug;
        END
      `);
  }

  // 3. Seed warehouse stocks idempotently
  const initialStocks = buildInitialStocks(catalogProducts, WAREHOUSES);
  for (const row of initialStocks) {
    await pool
      .request()
      .input('wh_code', sql.NVarChar(40), row.warehouseId)
      .input('prod_slug', sql.NVarChar(80), row.productId)
      .input('qty', sql.Int, row.qty)
      .query(`
        MERGE dbo.warehouse_stocks AS target
        USING (
            SELECT w.id AS warehouse_id, p.id AS product_id
            FROM dbo.warehouses w
            CROSS JOIN dbo.products p
            WHERE w.code = @wh_code AND p.slug = @prod_slug
        ) AS src
        ON target.warehouse_id = src.warehouse_id AND target.product_id = src.product_id
        WHEN NOT MATCHED THEN
            INSERT (warehouse_id, product_id, quantity, reserved)
            VALUES (src.warehouse_id, src.product_id, @qty, 0);
      `);
  }

  return { users: DEMO_USERS.length, products: catalogProducts.length, stocks: initialStocks.length };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const reset = process.argv.includes('--reset');
  const config = loadConfig();
  getPool(config.db)
    .then((pool) => seedDatabase(pool, { reset }))
    .then((res) => {
      console.log(`[seed] Готово: пользователей=${res.users}, товаров=${res.products}, складских записей=${res.stocks}`);
    })
    .catch((err) => {
      console.error('[seed] Ошибка:', err.message);
      process.exitCode = 1;
    })
    .finally(() => closePool());
}
