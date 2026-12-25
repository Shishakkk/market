export function createStatsRepository(pool, ordersRepo) {
  return {
    async getDashboardStats() {
      const result = await pool.request().execute('dbo.sp_get_dashboard_stats');
      const [kpiSet = [], daysSet = [], statusSet = [], topSet = [], lowStockSet = []] =
        result.recordsets;

      const kpi = kpiSet[0] ?? {};
      const byStatus = { new: 0, processing: 0, shipped: 0, done: 0, cancelled: 0 };
      for (const row of statusSet) {
        if (row.status in byStatus) byStatus[row.status] = Number(row.cnt);
      }

      const salesByDay = daysSet.map((row) => {
        const d = row.sale_date instanceof Date ? row.sale_date : new Date(row.sale_date);
        const key = d.toISOString().slice(0, 10);
        return {
          date: key,
          label: d.toLocaleDateString('ru-RU', { weekday: 'short', timeZone: 'UTC' }),
          orders: Number(row.orders_count ?? 0),
          revenue: Number(row.revenue ?? 0)
        };
      });

      const recentOrders = (await ordersRepo.listAll()).slice(0, 6);

      return {
        revenue: Number(kpi.revenue ?? 0),
        orders: Number(kpi.orders_total ?? 0),
        validOrders: Number(kpi.valid_orders ?? 0),
        averageOrder: Number(kpi.average_order ?? 0),
        customers: Number(kpi.customers_count ?? 0),
        products: Number(kpi.products_count ?? 0),
        lowStock: lowStockSet.map((r) => ({
          id: r.id,
          title: r.title,
          image: r.image,
          stock: Number(r.stock)
        })),
        salesByDay,
        byStatus,
        topProducts: topSet.map((r) => ({
          productId: r.product_id,
          title: r.title,
          qty: Number(r.qty),
          revenue: Number(r.revenue)
        })),
        recentOrders,
        generatedAt: new Date().toISOString()
      };
    }
  };
}
