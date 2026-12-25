import { Router } from 'express';
import { validateBody } from '../middleware/validate.js';
import { createOrderSchema, orderStatusSchema } from '../validators/schemas.js';

export function createOrdersRouter({ controller, requireAuth, requirePermission }) {
  const router = Router();
  router.post(
    '/',
    requireAuth,
    requirePermission('orders.create'),
    validateBody(createOrderSchema),
    controller.create
  );
  router.get('/', requireAuth, controller.list);
  router.get('/:id', requireAuth, controller.detail);
  router.post('/:id/cancel', requireAuth, controller.cancelOwn);
  router.patch(
    '/:id/status',
    requireAuth,
    requirePermission('orders.update'),
    validateBody(orderStatusSchema),
    controller.updateStatus
  );
  return router;
}
