import { Router } from 'express';
import { createAdminController } from '../controllers/admin.controller.js';
import { createAuthController } from '../controllers/auth.controller.js';
import { createCatalogController } from '../controllers/catalog.controller.js';
import { createDeliveryController } from '../controllers/delivery.controller.js';
import { createEventsController } from '../controllers/events.controller.js';
import { createFavoritesController } from '../controllers/favorites.controller.js';
import { createOrdersController } from '../controllers/orders.controller.js';
import { createAdminRouter } from './admin.routes.js';
import { createAuthRouter } from './auth.routes.js';
import { createCatalogRouter } from './catalog.routes.js';
import { createDeliveryRouter } from './delivery.routes.js';
import { createEventsRouter } from './events.routes.js';
import { createFavoritesRouter } from './favorites.routes.js';
import { createOrdersRouter } from './orders.routes.js';

export function createApiRouter({
  services,
  repos,
  dbHealthCheck,
  requireAuth,
  requirePermission,
  limiters
}) {
  const api = Router();

  api.get('/health', async (req, res) => {
    const [products, warehouses, pickupPoints, orders, dbStatus] = await Promise.all([
      repos.products.listAll({ includeInactive: false }),
      repos.warehouses.listWarehouses(),
      repos.delivery.listPickupPoints(),
      repos.orders.listAll(),
      dbHealthCheck ? dbHealthCheck().catch(() => ({ ok: 0 })) : Promise.resolve({ ok: 1 })
    ]);
    res.json({
      ok: Boolean(dbStatus?.ok ?? 1),
      service: 'krastech-api',
      database: 'mssql',
      time: new Date().toISOString(),
      products: products.length,
      warehouses: warehouses.length,
      pickupPoints: pickupPoints.length,
      orders: orders.length
    });
  });

  api.use(
    '/auth',
    createAuthRouter({
      controller: createAuthController(services.authService),
      requireAuth,
      requirePermission,
      limiters
    })
  );

  api.use(
    '/',
    createCatalogRouter({
      controller: createCatalogController(services.productsService)
    })
  );

  api.use(
    '/delivery',
    createDeliveryRouter({
      controller: createDeliveryController(services.deliveryService)
    })
  );

  api.use(
    '/orders',
    createOrdersRouter({
      controller: createOrdersController(services.ordersService),
      requireAuth,
      requirePermission
    })
  );

  api.use(
    '/favorites',
    createFavoritesRouter({
      controller: createFavoritesController(services.favoritesService),
      requireAuth
    })
  );

  api.use(
    '/events',
    createEventsRouter({
      controller: createEventsController(services.auditService),
      requireAuth,
      limiters
    })
  );

  api.use(
    '/admin',
    createAdminRouter({
      controller: createAdminController(services),
      requireAuth,
      requirePermission
    })
  );

  return api;
}
