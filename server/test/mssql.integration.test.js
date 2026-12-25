import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { loadConfig } from '../src/config/env.js';
import { runMigrations } from '../src/db/migrator.js';
import { closePool, getPool, checkDbHealth, sql } from '../src/db/pool.js';
import { seedDatabase } from '../src/db/seed.js';

let pool = null;
let skipReason = null;

before(async () => {
  const config = loadConfig();
  if (!config.db.password) {
    skipReason = 'DB_PASSWORD не задан — пропуск live-тестов MS SQL Server';
    return;
  }
  try {
    pool = await getPool({ ...config.db, connectionTimeout: 3000 });
    await checkDbHealth(pool);
  } catch (err) {
    skipReason = `MS SQL Server недоступен (${err.message}) — пропуск live-тестов`;
    pool = null;
  }
});

after(async () => {
  if (pool) await closePool();
});

describe('MS SQL Server live integration', () => {
  it('применяет миграции, сиды и выполняет хранимые процедуры и функции', async (t) => {
    if (skipReason) {
      t.skip(skipReason);
      return;
    }

    await runMigrations(pool);
    await seedDatabase(pool, { reset: false });

    const fnRes = await pool
      .request()
      .query('SELECT TOP 1 id, dbo.fn_product_available_stock(id) AS avail FROM dbo.products');
    assert.ok(fnRes.recordset.length === 1);
    assert.ok(Number(fnRes.recordset[0].avail) >= 0);

    const statsRes = await pool.request().execute('dbo.sp_get_dashboard_stats');
    assert.equal(statsRes.recordsets.length, 5);

    const viewRes = await pool
      .request()
      .query('SELECT TOP 5 * FROM dbo.vw_catalog_products');
    assert.ok(viewRes.recordset.length >= 1);

    // Проверка параметризованного чтения таблицы пользователей
    const uRes = await pool
      .request()
      .input('email', sql.NVarChar(160), 'admin@krastech.ru')
      .query('SELECT public_id, status FROM dbo.users WHERE email = @email');
    assert.equal(uRes.recordset[0]?.public_id, 'u-admin');
  });
});
