import crypto from 'node:crypto';
import { sql } from '../db/pool.js';

function parseJson(val, fallback) {
  try {
    return val ? JSON.parse(val) : fallback;
  } catch {
    return fallback;
  }
}

export function createAuditRepository(pool) {
  return {
    async insert(entry) {
      const eventUuid = entry.id || crypto.randomUUID();
      await pool
        .request()
        .input('event_uuid', sql.NVarChar(40), eventUuid)
        .input('level', sql.NVarChar(20), entry.level || 'info')
        .input('action', sql.NVarChar(120), entry.action || 'unknown')
        .input('source', sql.NVarChar(20), entry.source || 'server')
        .input('actor_user_id', sql.Int, entry.actorDbId ?? null)
        .input('actor_name', sql.NVarChar(100), entry.actor?.name ?? null)
        .input('actor_email', sql.NVarChar(160), entry.actor?.email ?? null)
        .input('actor_role', sql.NVarChar(30), entry.actor?.role ?? null)
        .input('http_method', sql.NVarChar(10), entry.method ?? null)
        .input('route_path', sql.NVarChar(255), entry.path ? String(entry.path).slice(0, 255) : null)
        .input('status_code', sql.SmallInt, entry.status ?? null)
        .input('duration_ms', sql.Int, entry.durationMs ?? null)
        .input('ip_address', sql.NVarChar(64), entry.ip ?? null)
        .input('user_agent', sql.NVarChar(255), entry.userAgent ? String(entry.userAgent).slice(0, 255) : null)
        .input('meta_json', sql.NVarChar(sql.MAX), entry.meta ? JSON.stringify(entry.meta) : null)
        .query(`
          INSERT INTO dbo.audit_logs (
            event_uuid, level, action, source, actor_user_id, actor_name, actor_email, actor_role,
            http_method, route_path, status_code, duration_ms, ip_address, user_agent, meta_json
          )
          VALUES (
            @event_uuid, @level, @action, @source, @actor_user_id, @actor_name, @actor_email, @actor_role,
            @http_method, @route_path, @status_code, @duration_ms, @ip_address, @user_agent, @meta_json
          )
        `);
    },

    async list({ level, action, q, actorId, limit = 60, offset = 0 } = {}) {
      const safeLimit = Math.min(Math.max(Number(limit) || 60, 1), 200);
      const safeOffset = Math.max(Number(offset) || 0, 0);
      const req = pool
        .request()
        .input('limit', sql.Int, safeLimit)
        .input('offset', sql.Int, safeOffset);

      const where = [];
      if (level && level !== 'all') {
        req.input('level', sql.NVarChar(20), level);
        where.push('level = @level');
      }
      if (action) {
        req.input('action', sql.NVarChar(120), `%${action}%`);
        where.push('action LIKE @action');
      }
      if (actorId) {
        req.input('actor_id', sql.NVarChar(40), actorId);
        where.push('actor_public_id = @actor_id');
      }
      if (q && String(q).trim()) {
        req.input('q', sql.NVarChar(200), `%${String(q).trim()}%`);
        where.push(
          '(action LIKE @q OR actor_name LIKE @q OR actor_email LIKE @q OR route_path LIKE @q OR meta_json LIKE @q)'
        );
      }

      const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const countRes = await req.query(`SELECT COUNT(*) AS total FROM dbo.vw_audit_feed ${whereClause}`);
      const total = Number(countRes.recordset[0]?.total ?? 0);

      const itemsRes = await req.query(`
        SELECT *
        FROM dbo.vw_audit_feed
        ${whereClause}
        ORDER BY created_at DESC, id DESC
        OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
      `);

      return {
        items: itemsRes.recordset.map((r) => ({
          id: r.event_uuid,
          ts: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
          level: r.level,
          action: r.action,
          source: r.source,
          actor: r.actor_email
            ? {
                id: r.actor_public_id || '',
                name: r.actor_name || '',
                email: r.actor_email,
                role: r.actor_role || 'customer'
              }
            : null,
          method: r.http_method,
          path: r.route_path,
          status: r.status_code,
          durationMs: r.duration_ms,
          ip: r.ip_address,
          userAgent: r.user_agent,
          meta: parseJson(r.meta_json, {})
        })),
        total,
        limit: safeLimit,
        offset: safeOffset
      };
    },

    async summary() {
      const res = await pool.request().query(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN created_at >= DATEADD(HOUR, -24, SYSUTCDATETIME()) THEN 1 ELSE 0 END) AS last24h,
          SUM(CASE WHEN created_at >= DATEADD(HOUR, -24, SYSUTCDATETIME()) AND level = N'warn' THEN 1 ELSE 0 END) AS warnings24h,
          SUM(CASE WHEN created_at >= DATEADD(HOUR, -24, SYSUTCDATETIME()) AND level = N'security' THEN 1 ELSE 0 END) AS security24h
        FROM dbo.audit_logs
      `);
      const r = res.recordset[0] ?? {};
      return {
        total: Number(r.total ?? 0),
        last24h: Number(r.last24h ?? 0),
        warnings24h: Number(r.warnings24h ?? 0),
        security24h: Number(r.security24h ?? 0)
      };
    }
  };
}
