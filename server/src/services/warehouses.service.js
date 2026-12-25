import { NotFoundError } from '../utils/errors.js';

export function createWarehousesService({ warehousesRepo, productsRepo, auditService }) {
  return {
    async listAdminWarehouses() {
      const [warehouses, allProducts, allStocks] = await Promise.all([
        warehousesRepo.listWarehouses(),
        productsRepo.listAll({ includeInactive: true }),
        warehousesRepo.listAllStocks()
      ]);

      const stockMap = new Map();
      for (const s of allStocks) {
        stockMap.set(`${s.warehouseId}:${s.productId}`, s.qty);
      }

      const totals = Object.fromEntries(warehouses.map((w) => [w.id, 0]));
      const skuCounts = Object.fromEntries(warehouses.map((w) => [w.id, 0]));

      const products = allProducts.map((product) => {
        const stocks = {};
        for (const w of warehouses) {
          const qty = stockMap.get(`${w.id}:${product.id}`) ?? 0;
          stocks[w.id] = qty;
          totals[w.id] += qty;
          if (qty > 0) skuCounts[w.id] += 1;
        }
        return {
          id: product.id,
          title: product.title,
          brand: product.brand,
          category: product.category,
          image: product.image,
          price: product.price,
          stock: product.stock,
          active: product.active !== false,
          stocks
        };
      });

      return {
        warehouses: warehouses.map((w) => ({
          ...w,
          totalUnits: totals[w.id] ?? 0,
          skuCount: skuCounts[w.id] ?? 0
        })),
        products,
        updatedAt: new Date().toISOString()
      };
    },

    async updateStock(warehouseId, productId, qty, req) {
      const result = await warehousesRepo.setStock(warehouseId, productId, qty);
      if (!result) throw new NotFoundError('Склад или товар не найден', 'stock_not_found');

      const [product, stockByWarehouse] = await Promise.all([
        productsRepo.findBySlug(productId, { includeInactive: true }),
        productsRepo.stockBreakdown(productId)
      ]);

      await auditService.log({
        action: 'admin.stock.update',
        req,
        status: 200,
        meta: {
          warehouseId: result.warehouse.id,
          warehouseName: result.warehouse.name,
          productId: result.productSlug,
          productTitle: result.productTitle,
          before: result.before,
          after: result.after,
          total: product?.stock ?? result.after
        }
      });

      if (result.after <= 3 && result.before > result.after) {
        await auditService.log({
          level: 'warn',
          action: 'stock.low',
          req,
          status: 200,
          meta: {
            warehouseId: result.warehouse.id,
            productId: result.productSlug,
            title: result.productTitle,
            left: result.after
          }
        });
      }

      return {
        stock: { warehouseId: result.warehouse.id, productId: result.productSlug, qty: result.after },
        product: { ...product, stockByWarehouse }
      };
    }
  };
}
