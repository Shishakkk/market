import { createAuditService } from './audit.service.js';
import { createAuthService } from './auth.service.js';
import { createDeliveryService } from './delivery.service.js';
import { createFavoritesService } from './favorites.service.js';
import { createOrdersService } from './orders.service.js';
import { createProductsService } from './products.service.js';
import { createStatsService } from './stats.service.js';
import { createUsersService } from './users.service.js';
import { createWarehousesService } from './warehouses.service.js';

export function createServices(repos, config) {
  const auditService = createAuditService(repos.audit);
  const authService = createAuthService({
    usersRepo: repos.users,
    sessionsRepo: repos.sessions,
    auditService,
    config
  });
  const productsService = createProductsService({
    productsRepo: repos.products,
    auditService
  });
  const deliveryService = createDeliveryService({
    deliveryRepo: repos.delivery,
    warehousesRepo: repos.warehouses,
    productsRepo: repos.products,
    usersRepo: repos.users
  });
  const ordersService = createOrdersService({
    ordersRepo: repos.orders,
    deliveryService,
    auditService
  });
  const warehousesService = createWarehousesService({
    warehousesRepo: repos.warehouses,
    productsRepo: repos.products,
    auditService
  });
  const usersService = createUsersService({
    usersRepo: repos.users,
    sessionsRepo: repos.sessions,
    auditService
  });
  const statsService = createStatsService({
    statsRepo: repos.stats,
    auditService
  });
  const favoritesService = createFavoritesService({
    favoritesRepo: repos.favorites
  });

  return {
    auditService,
    authService,
    productsService,
    deliveryService,
    ordersService,
    warehousesService,
    usersService,
    statsService,
    favoritesService
  };
}
