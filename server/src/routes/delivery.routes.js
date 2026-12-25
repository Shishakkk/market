import { Router } from 'express';

export function createDeliveryRouter({ controller }) {
  const router = Router();
  router.get('/points', controller.points);
  router.get('/estimate', controller.estimate);
  return router;
}
