import { sql } from '../db/pool.js';

export function createFavoritesRepository(pool) {
  return {
    async listSlugsForUser(userDbId) {
      const res = await pool
        .request()
        .input('uid', sql.Int, userDbId)
        .query(`
          SELECT p.slug
          FROM dbo.user_favorites uf
          INNER JOIN dbo.products p ON p.id = uf.product_id AND p.is_active = 1
          WHERE uf.user_id = @uid
          ORDER BY uf.created_at DESC
        `);
      return res.recordset.map((r) => r.slug);
    },

    async add(userDbId, productSlug) {
      const res = await pool
        .request()
        .input('uid', sql.Int, userDbId)
        .input('slug', sql.NVarChar(80), productSlug)
        .query(`
          DECLARE @pid INT = (SELECT id FROM dbo.products WHERE slug = @slug AND is_active = 1);
          IF @pid IS NULL SELECT 0 AS found;
          ELSE
          BEGIN
            IF NOT EXISTS (SELECT 1 FROM dbo.user_favorites WHERE user_id = @uid AND product_id = @pid)
              INSERT INTO dbo.user_favorites (user_id, product_id) VALUES (@uid, @pid);
            SELECT 1 AS found;
          END
        `);
      return Boolean(res.recordset[0]?.found);
    },

    async remove(userDbId, productSlug) {
      await pool
        .request()
        .input('uid', sql.Int, userDbId)
        .input('slug', sql.NVarChar(80), productSlug)
        .query(`
          DELETE uf
          FROM dbo.user_favorites uf
          INNER JOIN dbo.products p ON p.id = uf.product_id
          WHERE uf.user_id = @uid AND p.slug = @slug
        `);
    }
  };
}
