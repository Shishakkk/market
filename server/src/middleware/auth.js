import { getBearerToken, verifyToken } from '../utils/crypto.js';

export function createAuthMiddleware({ authService, auditService }) {
  async function attachAuth(req, res, next) {
    try {
      const token = getBearerToken(req);
      if (!token) return next();

      const resolved = await authService.authenticateAccessToken(token);
      if (resolved) {
        req.user = resolved.user;
        req.auth = resolved.payload;
      } else {
        req.authError = 'invalid_token';
      }
      next();
    } catch (error) {
      next(error);
    }
  }

  function requireAuth(req, res, next) {
    if (req.user) return next();
    res.locals.auditHandled = true;
    void auditService.log({
      level: 'security',
      action: 'access.denied',
      req,
      meta: { reason: req.authError || 'missing_token', endpoint: req.originalUrl },
      status: 401
    });
    return res.status(401).json({
      error: { code: 'unauthorized', message: 'Нужно войти в аккаунт' }
    });
  }

  return { attachAuth, requireAuth, verifyToken };
}
