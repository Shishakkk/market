import { Router } from 'express';

export function createFavoritesRouter({ controller, requireAuth }) {
  const router = Router();
  router.get('/', requireAuth, controller.list);
  router.post('/:productId', requireAuth, controller.add);
  router.delete('/:productId', requireAuth, controller.remove);
  return router;
}
