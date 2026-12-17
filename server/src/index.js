import { createApp } from './app.js';

const port = Number(process.env.PORT) || 4000;
const { app, audit } = createApp({ dataDir: process.env.DATA_DIR });

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`\n  Красноярск Техника API  →  http://localhost:${port}`);
  console.log(`  Витрина    →  http://localhost:${port}/`);
  console.log(`  Админка    →  http://localhost:${port}/admin/`);
  console.log(`  Демо-вход  →  admin@krastech.ru / Admin123!`);
  console.log(`             →  manager@krastech.ru / Manager123!`);
  console.log(`             →  anna@example.com / User123!`);
  console.log(`             →  ekaterina@example.com / User123!\n`);
});

function shutdown(signal) {
  console.log(`\n[server] ${signal}: завершаем работу…`);
  audit.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
