import { sql } from '../db/pool.js';

export function createSessionsRepository(pool) {
  return {
    async create({ userDbId, jti, refreshTokenHash, ipAddress, userAgent, expiresAt }) {
      await pool
        .request()
        .input('user_id', sql.Int, userDbId)
        .input('jti', sql.NVarChar(64), jti)
        .input('refresh_token_hash', sql.NVarChar(128), refreshTokenHash)
        .input('ip_address', sql.NVarChar(64), ipAddress ?? null)
        .input('user_agent', sql.NVarChar(255), userAgent ? String(userAgent).slice(0, 255) : null)
        .input('expires_at', sql.DateTime2(0), expiresAt)
        .query(`
          INSERT INTO dbo.user_sessions (user_id, jti, refresh_token_hash, ip_address, user_agent, expires_at)
          VALUES (@user_id, @jti, @refresh_token_hash, @ip_address, @user_agent, @expires_at)
        `);
    },

    async findActiveByJti(jti) {
      const res = await pool
        .request()
        .input('jti', sql.NVarChar(64), jti)
        .query(`
          SELECT id, user_id, jti, refresh_token_hash, expires_at, revoked_at
          FROM dbo.user_sessions
          WHERE jti = @jti AND revoked_at IS NULL AND expires_at > SYSUTCDATETIME()
        `);
      return res.recordset[0] ?? null;
    },

    async findActiveByRefreshHash(refreshTokenHash) {
      const res = await pool
        .request()
        .input('hash', sql.NVarChar(128), refreshTokenHash)
        .query(`
          SELECT s.id, s.user_id, u.public_id AS user_public_id, s.jti, s.expires_at
          FROM dbo.user_sessions s
          INNER JOIN dbo.users u ON u.id = s.user_id
          WHERE s.refresh_token_hash = @hash
            AND s.revoked_at IS NULL
            AND s.expires_at > SYSUTCDATETIME()
        `);
      return res.recordset[0] ?? null;
    },

    async revokeByJti(jti) {
      await pool
        .request()
        .input('jti', sql.NVarChar(64), jti)
        .query(`
          UPDATE dbo.user_sessions
          SET revoked_at = SYSUTCDATETIME()
          WHERE jti = @jti AND revoked_at IS NULL
        `);
    },

    async revokeAllForUser(userDbId, exceptJti = null) {
      const req = pool.request().input('user_id', sql.Int, userDbId);
      if (exceptJti) {
        req.input('except_jti', sql.NVarChar(64), exceptJti);
        await req.query(`
          UPDATE dbo.user_sessions
          SET revoked_at = SYSUTCDATETIME()
          WHERE user_id = @user_id AND revoked_at IS NULL AND jti <> @except_jti
        `);
      } else {
        await req.query(`
          UPDATE dbo.user_sessions
          SET revoked_at = SYSUTCDATETIME()
          WHERE user_id = @user_id AND revoked_at IS NULL
        `);
      }
    }
  };
}
