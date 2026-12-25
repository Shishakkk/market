import { can } from '../utils/permissions.js';

export function createRbacMiddleware({ requireAuth, auditService }) {
  function requirePermission(permission) {
    return (req, res, next) => {
      if (!req.user) return requireAuth(req, res, next);
      if (can(req.user, permission)) return next();
      res.locals.auditHandled = true;
      void auditService.log({
        level: 'security',
        action: 'access.denied',
        req,
        meta: { required: permission, endpoint: req.originalUrl, role: req.user.role },
        status: 403
      });
      return res.status(403).json({
        error: {
          code: 'forbidden',
          message: 'Недостаточно прав для этого действия',
          required: permission
        }
      });
    };
  }

  function requireRole(...roles) {
    return (req, res, next) => {
      if (!req.user) return requireAuth(req, res, next);
      if (roles.includes(req.user.role)) return next();
      res.locals.auditHandled = true;
      void auditService.log({
        level: 'security',
        action: 'access.denied',
        req,
        meta: { requiredRoles: roles, endpoint: req.originalUrl, role: req.user.role },
        status: 403
      });
      return res.status(403).json({
        error: {
          code: 'forbidden',
          message: 'Недостаточно прав для этого действия'
        }
      });
    };
  }

  return { requirePermission, requireRole };
}
