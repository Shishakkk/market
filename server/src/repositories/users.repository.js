import crypto from 'node:crypto';
import { sql } from '../db/pool.js';
import { PERMISSIONS } from '../utils/permissions.js';

function mapUserRow(row) {
  if (!row) return null;
  return {
    dbId: row.id,
    id: row.public_id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role_code,
    phone: row.phone ?? '',
    city: row.city_name ?? '',
    address: row.address ?? '',
    location:
      row.lat !== null && row.lat !== undefined
        ? {
            lat: Number(row.lat),
            lng: Number(row.lng),
            label: row.location_label || row.address || row.city_name || '',
            precision: row.location_precision || 'city',
            city: row.city_name ?? ''
          }
        : undefined,
    status: row.status,
    tokenVersion: row.token_version ?? 1,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    lastLoginAt:
      row.last_login_at instanceof Date ? row.last_login_at.toISOString() : row.last_login_at ?? null,
    permissions: PERMISSIONS[row.role_code] ?? []
  };
}

const BASE_SELECT = `
  SELECT
    u.id, u.public_id, u.name, u.email, u.password_hash,
    r.code AS role_code, c.name AS city_name,
    u.phone, u.address, u.lat, u.lng, u.location_label, u.location_precision,
    u.status, u.token_version, u.last_login_at, u.created_at, u.updated_at
  FROM dbo.users u
  INNER JOIN dbo.roles r ON r.id = u.role_id
  LEFT JOIN dbo.cities c ON c.id = u.city_id
`;

export function createUsersRepository(pool) {
  return {
    async findByEmail(email) {
      const res = await pool
        .request()
        .input('email', sql.NVarChar(160), String(email || '').trim().toLowerCase())
        .query(`${BASE_SELECT} WHERE LOWER(u.email) = @email`);
      return mapUserRow(res.recordset[0]);
    },

    async findByPublicId(publicId) {
      const res = await pool
        .request()
        .input('public_id', sql.NVarChar(40), String(publicId || ''))
        .query(`${BASE_SELECT} WHERE u.public_id = @public_id`);
      return mapUserRow(res.recordset[0]);
    },

    async listAllWithOrderStats() {
      const res = await pool.request().query(`
        SELECT
          u.id, u.public_id, u.name, u.email, u.password_hash,
          r.code AS role_code, c.name AS city_name,
          u.phone, u.address, u.lat, u.lng, u.location_label, u.location_precision,
          u.status, u.token_version, u.last_login_at, u.created_at, u.updated_at,
          ISNULL(st.orders_count, 0) AS orders_count,
          ISNULL(st.total_spent, 0)  AS total_spent
        FROM dbo.users u
        INNER JOIN dbo.roles r ON r.id = u.role_id
        LEFT JOIN dbo.cities c ON c.id = u.city_id
        OUTER APPLY (
          SELECT
            COUNT(*) AS orders_count,
            SUM(CASE WHEN o.status <> N'cancelled' THEN o.total ELSE 0 END) AS total_spent
          FROM dbo.orders o
          WHERE o.user_id = u.id
        ) st
        ORDER BY u.created_at DESC
      `);
      return res.recordset.map((row) => ({
        ...mapUserRow(row),
        ordersCount: Number(row.orders_count),
        totalSpent: Number(row.total_spent)
      }));
    },

    async countActiveAdmins() {
      const res = await pool.request().query(`
        SELECT COUNT(*) AS cnt
        FROM dbo.users u
        INNER JOIN dbo.roles r ON r.id = u.role_id
        WHERE r.code = N'admin' AND u.status = N'active'
      `);
      return Number(res.recordset[0]?.cnt ?? 0);
    },

    async create({ name, email, passwordHash, phone = '', city = '', address = '', location }) {
      const publicId = `u-${crypto.randomUUID().slice(0, 8)}`;
      const res = await pool
        .request()
        .input('public_id', sql.NVarChar(40), publicId)
        .input('name', sql.NVarChar(100), name)
        .input('email', sql.NVarChar(160), email)
        .input('password_hash', sql.NVarChar(255), passwordHash)
        .input('phone', sql.NVarChar(32), phone)
        .input('city_name', sql.NVarChar(100), city || location?.city || 'Красноярск')
        .input('address', sql.NVarChar(250), address)
        .input('lat', sql.Decimal(9, 6), location?.lat ?? null)
        .input('lng', sql.Decimal(9, 6), location?.lng ?? null)
        .input('location_label', sql.NVarChar(250), location?.label ?? null)
        .input('location_precision', sql.NVarChar(20), location?.precision ?? null)
        .query(`
          INSERT INTO dbo.users (
            public_id, role_id, city_id, name, email, password_hash,
            phone, address, lat, lng, location_label, location_precision, status
          )
          OUTPUT INSERTED.public_id
          SELECT
            @public_id, r.id, c.id, @name, @email, @password_hash,
            @phone, @address, @lat, @lng, @location_label, @location_precision, N'active'
          FROM dbo.roles r
          LEFT JOIN dbo.cities c ON c.name = @city_name
          WHERE r.code = N'customer'
        `);
      return this.findByPublicId(res.recordset[0].public_id);
    },

    async updateProfile(publicId, patch) {
      const req = pool.request().input('public_id', sql.NVarChar(40), publicId);
      const sets = [];
      if (patch.name !== undefined) {
        req.input('name', sql.NVarChar(100), patch.name);
        sets.push('name = @name');
      }
      if (patch.phone !== undefined) {
        req.input('phone', sql.NVarChar(32), patch.phone);
        sets.push('phone = @phone');
      }
      if (patch.city !== undefined) {
        req.input('city_name', sql.NVarChar(100), patch.city);
        sets.push('city_id = (SELECT TOP (1) id FROM dbo.cities WHERE name = @city_name)');
      }
      if (patch.address !== undefined) {
        req.input('address', sql.NVarChar(250), patch.address);
        sets.push('address = @address');
      }
      if (patch.location) {
        req.input('lat', sql.Decimal(9, 6), patch.location.lat);
        req.input('lng', sql.Decimal(9, 6), patch.location.lng);
        req.input('location_label', sql.NVarChar(250), patch.location.label ?? null);
        req.input('location_precision', sql.NVarChar(20), patch.location.precision ?? null);
        sets.push('lat = @lat, lng = @lng, location_label = @location_label, location_precision = @location_precision');
      }
      if (sets.length) {
        await req.query(`UPDATE dbo.users SET ${sets.join(', ')} WHERE public_id = @public_id`);
      }
      return this.findByPublicId(publicId);
    },

    async touchLastLogin(publicId) {
      await pool
        .request()
        .input('public_id', sql.NVarChar(40), publicId)
        .query('UPDATE dbo.users SET last_login_at = SYSUTCDATETIME() WHERE public_id = @public_id');
    },

    async updatePassword(publicId, passwordHash) {
      await pool
        .request()
        .input('public_id', sql.NVarChar(40), publicId)
        .input('password_hash', sql.NVarChar(255), passwordHash)
        .query(`
          UPDATE dbo.users
          SET password_hash = @password_hash, token_version = token_version + 1
          WHERE public_id = @public_id
        `);
      return this.findByPublicId(publicId);
    },

    async updateRole(publicId, roleCode) {
      await pool
        .request()
        .input('public_id', sql.NVarChar(40), publicId)
        .input('role_code', sql.NVarChar(30), roleCode)
        .query(`
          UPDATE dbo.users
          SET role_id = (SELECT id FROM dbo.roles WHERE code = @role_code),
              token_version = token_version + 1
          WHERE public_id = @public_id
        `);
      return this.findByPublicId(publicId);
    },

    async updateStatus(publicId, status) {
      await pool
        .request()
        .input('public_id', sql.NVarChar(40), publicId)
        .input('status', sql.NVarChar(20), status)
        .query(`
          UPDATE dbo.users
          SET status = @status,
              token_version = CASE WHEN @status = N'blocked' THEN token_version + 1 ELSE token_version END
          WHERE public_id = @public_id
        `);
      return this.findByPublicId(publicId);
    }
  };
}
