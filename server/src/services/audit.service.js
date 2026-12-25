import crypto from 'node:crypto';

const SECRET_KEYS = /pass(word)?|token|authorization|secret|cookie|hash/i;
const LEVELS = new Set(['info', 'warn', 'security', 'error']);

function sanitizeValue(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (depth > 3) return '[object]';
  if (typeof value === 'string') return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  if (typeof value === 'object') {
    const result = {};
    for (const [key, item] of Object.entries(value).slice(0, 30)) {
      result[key] = SECRET_KEYS.test(key) ? '[redacted]' : sanitizeValue(item, depth + 1);
    }
    return result;
  }
  return String(value);
}

export function sanitizeMeta(meta) {
  const clean = sanitizeValue(meta ?? {});
  const json = JSON.stringify(clean);
  if (json.length <= 2400) return clean;
  return { truncated: true, preview: json.slice(0, 2200) };
}

export function createAuditService(auditRepo) {
  return {
    async log({
      level = 'info',
      action,
      req = null,
      actor = null,
      meta = {},
      method = null,
      path: routePath = null,
      status = null,
      durationMs = null,
      source = 'server'
    }) {
      const user = req?.user;
      const resolvedActor =
        actor ??
        (user
          ? { id: user.id, name: user.name, email: user.email, role: user.role }
          : null);

      const entry = {
        id: crypto.randomUUID(),
        ts: new Date().toISOString(),
        level: LEVELS.has(level) ? level : 'info',
        action: String(action || 'unknown').slice(0, 120),
        source,
        actorDbId: user?.dbId ?? null,
        actor: resolvedActor,
        method: method ?? req?.method ?? null,
        path: routePath ?? req?.originalUrl?.split('?')[0] ?? null,
        status,
        durationMs: typeof durationMs === 'number' ? Math.round(durationMs) : null,
        ip: req?.ip ?? null,
        userAgent: req?.get?.('user-agent')?.slice(0, 220) ?? null,
        meta: sanitizeMeta(meta)
      };

      try {
        await auditRepo.insert(entry);
      } catch (err) {
        console.error('[audit] insert failed:', err.message);
      }
      return entry;
    },

    list(filters) {
      return auditRepo.list(filters);
    },

    summary() {
      return auditRepo.summary();
    }
  };
}
