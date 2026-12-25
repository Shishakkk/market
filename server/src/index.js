import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { runMigrations } from './db/migrator.js';
import { closePool, getPool, checkDbHealth } from './db/pool.js';

async function bootstrap() {
  const config = loadConfig();
  const pool = await getPool(config.db);

  if (['1', 'true', 'yes'].includes(String(process.env.AUTO_MIGRATE || '').toLowerCase())) {
    const res = await runMigrations(pool);
    console.log(`[migrate] Применено: ${res.applied.length}, пропущено: ${res.skipped}`);
  }

  const { app, close } = createApp({
    config,
    pool,
    dbHealthCheck: () => checkDbHealth(pool)
  });

  const server = app.listen(config.port, config.host, () => {
    const base = `http://${config.host}:${config.port}`;
    console.log(`\n  Красноярск Техника API (MS SQL Server)  →  ${base}`);
    console.log(`  Swagger UI  →  ${base}/api/docs`);
    console.log(`  Витрина     →  ${base}/`);
    console.log(`  Админка     →  ${base}/admin/`);
    if (config.showDemoCredentials) {
      console.log('  Демо-доступ →  admin@krastech.ru / manager@krastech.ru / anna@example.com');
    }
    console.log('');
  });

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n[server] ${signal}: корректное завершение работы…`);
    close();
    server.close(async () => {
      await closePool().catch(() => {});
      process.exit(0);
    });
    setTimeout(async () => {
      await closePool().catch(() => {});
      process.exit(0);
    }, 5000).unref();
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[server] Ошибка запуска:', err.message);
  process.exit(1);
});
