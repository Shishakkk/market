export function securityHeaders({ corsOrigin = '' } = {}) {
  return (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    // CSP с поддержкой Leaflet/OSM и Swagger UI
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org",
        "font-src 'self' data:",
        "connect-src 'self' https://nominatim.openstreetmap.org",
        "frame-ancestors 'self'"
      ].join('; ')
    );

    if (corsOrigin) {
      const allowed = corsOrigin.split(',').map((s) => s.trim()).filter(Boolean);
      const origin = req.get('origin');
      if (origin && (allowed.includes('*') || allowed.includes(origin))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Request-Id');
      }
      if (req.method === 'OPTIONS') return res.status(204).end();
    }

    next();
  };
}

/**
 * Ограниченный по памяти rate limiter с периодической очисткой просроченных бакетов.
 */
export function createRateLimiter({
  windowMs,
  max,
  maxBuckets = 10000,
  message = 'Слишком много запросов. Попробуйте позже.'
}) {
  const buckets = new Map();
  const cleanupMs = Math.max(Math.min(windowMs, 60_000), 5_000);
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
      if (bucket.reset <= now) buckets.delete(key);
    }
  }, cleanupMs);
  timer.unref?.();

  const middleware = (req, res, next) => {
    const now = Date.now();
    const key = `${req.ip}:${req.baseUrl}${req.path}`;
    const bucket = buckets.get(key);
    if (!bucket || bucket.reset <= now) {
      if (buckets.size >= maxBuckets) {
        const oldest = buckets.keys().next().value;
        if (oldest !== undefined) buckets.delete(oldest);
      }
      buckets.set(key, { count: 1, reset: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      res.set('Retry-After', String(Math.ceil((bucket.reset - now) / 1000)));
      return res.status(429).json({ error: { code: 'rate_limited', message } });
    }
    next();
  };

  middleware.stop = () => clearInterval(timer);
  middleware.size = () => buckets.size;
  return middleware;
}
