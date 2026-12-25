import { Router } from 'express';
import { validateBody } from '../middleware/validate.js';
import { clientEventSchema } from '../validators/schemas.js';

export function createEventsRouter({ controller, requireAuth, limiters }) {
  const router = Router();
  router.post('/', requireAuth, limiters.events, validateBody(clientEventSchema), controller.track);
  return router;
}
