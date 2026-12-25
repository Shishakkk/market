import { Router } from 'express';
import { validateBody } from '../middleware/validate.js';
import {
  archiveProductSchema,
  createProductSchema,
  stockPatchSchema,
  updateProductSchema,
  userRolePatchSchema,
  userStatusPatchSchema
} from '../validators/schemas.js';

export function createAdminRouter({ controller, requireAuth, requirePermission }) {
  const router = Router();

  // Товары
  router.get('/products', requireAuth, requirePermission('products.read.admin'), controller.listProducts);
  router.post(
    '/products',
    requireAuth,
    requirePermission('products.write'),
    validateBody(createProductSchema),
    controller.createProduct
  );
  router.put(
    '/products/:id',
    requireAuth,
    requirePermission('products.write'),
    validateBody(updateProductSchema),
    controller.updateProduct
  );
  router.patch(
    '/products/:id/archive',
    requireAuth,
    requirePermission('products.write'),
    validateBody(archiveProductSchema),
    controller.archiveProduct
  );
  router.delete('/products/:id', requireAuth, requirePermission('products.write'), controller.deleteProduct);

  // Склады и карта доставки
  router.get('/warehouses', requireAuth, requirePermission('warehouses.read'), controller.listWarehouses);
  router.patch(
    '/warehouses/:warehouseId/stocks/:productId',
    requireAuth,
    requirePermission('warehouses.write'),
    validateBody(stockPatchSchema),
    controller.updateWarehouseStock
  );
  router.get('/delivery/map', requireAuth, requirePermission('delivery.map.read'), controller.deliveryMap);

  // Пользователи
  router.get('/users', requireAuth, requirePermission('users.read'), controller.listUsers);
  router.patch(
    '/users/:id/role',
    requireAuth,
    requirePermission('users.roles.write'),
    validateBody(userRolePatchSchema),
    controller.changeUserRole
  );
  router.patch(
    '/users/:id/status',
    requireAuth,
    requirePermission('users.status.write'),
    validateBody(userStatusPatchSchema),
    controller.changeUserStatus
  );

  // Аудит и аналитика
  router.get('/logs', requireAuth, requirePermission('logs.read'), controller.listLogs);
  router.get('/stats', requireAuth, requirePermission('stats.read'), controller.stats);

  return router;
}
