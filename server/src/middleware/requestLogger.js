import crypto from 'node:crypto';

export function createRequestLogger({ auditService }) {
  return (req, res, next) => {
    const requestId = req.get('x-request-id') || crypto.randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    if (req.method === 'GET' || req.method === 'OPTIONS' || req.path === '/events') {
      return next();
    }

    const started = Date.now();
    res.on('finish', () => {
      if (res.locals.auditHandled) return;
      void auditService.log({
        level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
        action: `api.${req.method.toLowerCase()}`,
        req,
        status: res.statusCode,
        durationMs: Date.now() - started,
        meta: { route: req.originalUrl.split('?')[0], requestId }
      });
    });

    next();
  };
}
