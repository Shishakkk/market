import { createAuditRepository } from './audit.repository.js';
import { createDeliveryRepository } from './delivery.repository.js';
import { createFavoritesRepository } from './favorites.repository.js';
import { createOrdersRepository } from './orders.repository.js';
import { createProductsRepository } from './products.repository.js';
import { createSessionsRepository } from './sessions.repository.js';
import { createStatsRepository } from './stats.repository.js';
import { createUsersRepository } from './users.repository.js';
import { createWarehousesRepository } from './warehouses.repository.js';

export function createRepositories(pool) {
  const users = createUsersRepository(pool);
  const sessions = createSessionsRepository(pool);
  const products = createProductsRepository(pool);
  const warehouses = createWarehousesRepository(pool);
  const orders = createOrdersRepository(pool);
  const delivery = createDeliveryRepository(pool);
  const audit = createAuditRepository(pool);
  const stats = createStatsRepository(pool, orders);
  const favorites = createFavoritesRepository(pool);

  return {
    users,
    sessions,
    products,
    warehouses,
    orders,
    delivery,
    audit,
    stats,
    favorites
  };
}
