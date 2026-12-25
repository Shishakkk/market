function parseJson(val, fallback) {
  try {
    return val ? JSON.parse(val) : fallback;
  } catch {
    return fallback;
  }
}

export function createDeliveryRepository(pool) {
  return {
    async listCities() {
      const res = await pool.request().query(`
        SELECT id AS db_id, code AS id, name, region, lat, lng, timezone_offset, delivery_base_days
        FROM dbo.cities
        ORDER BY id ASC
      `);
      return res.recordset.map((r) => ({
        id: r.id,
        name: r.name,
        region: r.region,
        center: { lat: Number(r.lat), lng: Number(r.lng) },
        timezoneOffset: Number(r.timezone_offset),
        deliveryBaseDays: Number(r.delivery_base_days)
      }));
    },

    async listPickupPoints() {
      const res = await pool.request().query(`
        SELECT
          pp.code AS id,
          pp.name,
          c.name AS city,
          pp.address,
          pp.lat,
          pp.lng,
          pp.working_hours AS hours,
          pp.phone,
          w.code AS warehouseId,
          pp.features_json
        FROM dbo.pickup_points pp
        INNER JOIN dbo.cities c ON c.id = pp.city_id
        INNER JOIN dbo.warehouses w ON w.id = pp.warehouse_id
        WHERE pp.is_active = 1
        ORDER BY pp.id ASC
      `);
      return res.recordset.map((r) => ({
        id: r.id,
        name: r.name,
        city: r.city,
        address: r.address,
        lat: Number(r.lat),
        lng: Number(r.lng),
        hours: r.hours,
        phone: r.phone,
        warehouseId: r.warehouseId,
        features: parseJson(r.features_json, [])
      }));
    }
  };
}
