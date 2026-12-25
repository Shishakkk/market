import { Router } from 'express';

export function createCatalogRouter({ controller }) {
  const router = Router();
  router.get('/categories', controller.categories);
  router.get('/products', controller.list);
  router.get('/products/:id', controller.detail);
  return router;
}
