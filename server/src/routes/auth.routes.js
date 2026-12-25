import { Router } from 'express';
import { validateBody } from '../middleware/validate.js';
import {
  changePasswordSchema,
  loginSchema,
  profilePatchSchema,
  refreshSchema,
  registerSchema
} from '../validators/schemas.js';

export function createAuthRouter({ controller, requireAuth, requirePermission, limiters }) {
  const router = Router();
  router.post('/register', limiters.register, validateBody(registerSchema), controller.register);
  router.post('/login', limiters.login, validateBody(loginSchema), controller.login);
  router.post('/refresh', limiters.login, validateBody(refreshSchema), controller.refresh);
  router.post('/logout', controller.logout);
  router.post('/logout-all', requireAuth, controller.logoutAll);
  router.get('/me', requireAuth, controller.me);
  router.post(
    '/change-password',
    requireAuth,
    validateBody(changePasswordSchema),
    controller.changePassword
  );
  router.patch(
    '/profile',
    requireAuth,
    requirePermission('profile.write'),
    validateBody(profilePatchSchema),
    controller.updateProfile
  );
  return router;
}
