import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SECRET_KEYS = /pass(word)?|token|authorization|secret|cookie|hash/i;
const LEVELS = new Set(['info', 'warn', 'security', 'error']);

function sanitizeValue(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (depth > 3) return '[object]';
  if (typeof value === 'string') {
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const result = {};
    for (const [key, item] of Object.entries(value).slice(0, 30)) {
      if (SECRET_KEYS.test(key)) {
        result[key] = '[redacted]';
      } else {
        result[key] = sanitizeValue(item, depth + 1);
      }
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

export class AuditLogger {
  constructor({ file, max = 5000, seed = [] } = {}) {
    this.file = file;
    this.max = max;
    this.entries = [];
    this.timer = null;
    if (file) {
      try {
        const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (Array.isArray(stored)) this.entries = stored;
      } catch {
        this.entries = [];
      }
    }
    if (this.entries.length === 0 && seed.length) {
      this.entries = seed.slice(0, max);
      this.flush();
    }
  }

  actorOf(req) {
    const user = req?.user;
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    };
  }

  log({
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
    const entry = {
      id: crypto.randomUUID(),
      ts: new Date().toISOString(),
      level: LEVELS.has(level) ? level : 'info',
      action: String(action || 'unknown').slice(0, 120),
      source,
      actor: actor ?? this.actorOf(req),
      method: method ?? req?.method ?? null,
      path: routePath ?? req?.originalUrl?.split('?')[0] ?? null,
      status,
      durationMs: typeof durationMs === 'number' ? Math.round(durationMs) : null,
      ip: req?.ip ?? null,
      userAgent: req?.get?.('user-agent')?.slice(0, 220) ?? null,
      meta: sanitizeMeta(meta)
    };
    this.entries.unshift(entry);
    if (this.entries.length > this.max) this.entries.length = this.max;
    this.scheduleFlush();
    return entry;
  }

  scheduleFlush() {
    if (!this.file || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, 120);
    this.timer.unref?.();
  }

  flush() {
    if (!this.file) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.entries.slice(0, this.max)), 'utf8');
      fs.renameSync(tmp, this.file);
    } catch (error) {
      console.error('[audit] cannot persist log:', error.message);
    }
  }

  list({ level, action, q, actorId, limit = 60, offset = 0 } = {}) {
    const search = String(q || '').trim().toLowerCase();
    const filtered = this.entries.filter((entry) => {
      if (level && level !== 'all' && entry.level !== level) return false;
      if (action && !entry.action.toLowerCase().includes(String(action).toLowerCase())) return false;
      if (actorId && entry.actor?.id !== actorId) return false;
      if (!search) return true;
      const haystack = [
        entry.action,
        entry.actor?.name,
        entry.actor?.email,
        entry.path,
        JSON.stringify(entry.meta)
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(search);
    });
    const safeLimit = Math.min(Math.max(Number(limit) || 60, 1), 200);
    const safeOffset = Math.max(Number(offset) || 0, 0);
    return {
      items: filtered.slice(safeOffset, safeOffset + safeLimit),
      total: filtered.length,
      limit: safeLimit,
      offset: safeOffset
    };
  }

  summary() {
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const today = this.entries.filter((entry) => new Date(entry.ts).getTime() >= dayAgo);
    return {
      total: this.entries.length,
      last24h: today.length,
      warnings24h: today.filter((entry) => entry.level === 'warn').length,
      security24h: today.filter((entry) => entry.level === 'security').length
    };
  }

  close() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.flush();
  }
}
