import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import swaggerUi from 'swagger-ui-express';
import { loadConfig } from './config/env.js';
import { buildOpenApiSpec } from './docs/openapi.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createErrorHandler } from './middleware/errorHandler.js';
import { createRbacMiddleware } from './middleware/rbac.js';
import { createRequestLogger } from './middleware/requestLogger.js';
import { createRateLimiter, securityHeaders } from './middleware/security.js';
import { createRepositories } from './repositories/index.js';
import { createApiRouter } from './routes/index.js';
import { createServices } from './services/index.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(HERE, '..', '..');
const WEB_ROOT = path.join(PROJECT_ROOT, 'web');
const ADMIN_ROOT = path.join(PROJECT_ROOT, 'admin');

function findExisting(candidates) {
  for (const file of candidates) {
    if (fs.existsSync(file)) return file;
  }
  return null;
}

function webIndex() {
  return findExisting([path.join(WEB_ROOT, 'dist', 'index.html')]);
}

function adminIndex() {
  return findExisting([
    path.join(ADMIN_ROOT, 'dist', 'admin', 'browser', 'index.html'),
    path.join(ADMIN_ROOT, 'dist', 'admin', 'index.html')
  ]);
}

export function createApp({ config: inputConfig, pool, repos: injectedRepos, dbHealthCheck } = {}) {
  const config = inputConfig || loadConfig();
  const repos = injectedRepos || createRepositories(pool);
  const services = createServices(repos, config);

  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);

  app.use(securityHeaders({ corsOrigin: config.corsOrigin }));
  app.use(express.json({ limit: '256kb' }));

  const { attachAuth, requireAuth } = createAuthMiddleware({
    authService: services.authService,
    auditService: services.auditService
  });
  const { requirePermission } = createRbacMiddleware({
    requireAuth,
    auditService: services.auditService
  });

  app.use(attachAuth);
  app.use(createRequestLogger({ auditService: services.auditService }));

  const limiters = {
    login: createRateLimiter({
      windowMs: 60_000,
      max: 25,
      message: 'Слишком много попыток входа. Попробуйте через минуту.'
    }),
    register: createRateLimiter({
      windowMs: 60_000,
      max: 15,
      message: 'Слишком много попыток регистрации. Попробуйте позже.'
    }),
    events: createRateLimiter({
      windowMs: 60_000,
      max: 120,
      message: 'Превышен лимит отправки клиентских событий.'
    })
  };

  // OpenAPI 3.0 спецификация и интерактивный Swagger UI
  const openApiSpec = buildOpenApiSpec({
    serverUrl: `http://${config.host}:${config.port}`
  });
  app.get('/api/openapi.json', (req, res) => {
    res.json(openApiSpec);
  });
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(openApiSpec, {
      customSiteTitle: 'Красноярск Техника — API Docs'
    })
  );

  // REST API
  app.use(
    '/api',
    createApiRouter({
      services,
      repos,
      dbHealthCheck,
      requireAuth,
      requirePermission,
      limiters
    })
  );

  // Статика витрины и админки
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
    express.static(path.join(ADMIN_ROOT, 'dist', 'admin', 'browser'), { fallthrough: true }),
    express.static(path.join(ADMIN_ROOT, 'dist', 'admin'), { fallthrough: true })
  );

  app.use('/admin', (req, res, next) => {
    if (req.method !== 'GET') return next();
    const index = adminIndex();
    if (index) return res.sendFile(index);
    return next();
  });

  app.use(express.static(path.join(WEB_ROOT, 'dist'), { fallthrough: true }));

  app.get('/', (req, res) => {
    const index = webIndex();
    if (index) return res.sendFile(index);
    res.json({
      ok: true,
      service: 'krastech-api',
      docs: '/api/docs',
      openapi: '/api/openapi.json'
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

  app.use(createErrorHandler({ auditService: services.auditService }));

  function close() {
    limiters.login.stop();
    limiters.register.stop();
    limiters.events.stop();
  }

  return { app, config, repos, services, close };
}
