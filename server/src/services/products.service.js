import { ConflictError, NotFoundError, ValidationError } from '../utils/errors.js';

export function createProductsService({ productsRepo, auditService }) {
  return {
    listCategories() {
      return productsRepo.listCategoriesWithCounts();
    },

    async listCatalog(query) {
      const search = String(query.search || '').trim().toLowerCase().slice(0, 120);
      const categoryFilter = String(query.category || '')
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
      const brandFilter = String(query.brand || '')
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean);
      const min = query.minPrice !== undefined && query.minPrice !== '' ? Number(query.minPrice) : null;
      const max = query.maxPrice !== undefined && query.maxPrice !== '' ? Number(query.maxPrice) : null;
      const page = Math.max(Number(query.page) || 1, 1);
      const limit = Math.min(Math.max(Number(query.limit) || 12, 1), 48);
      const sort = query.sort || 'popular';

      const [allActive, categories] = await Promise.all([
        productsRepo.listAll({ includeInactive: false }),
        productsRepo.listCategoriesWithCounts()
      ]);

      let items = allActive;
      if (search) {
        items = items.filter((item) =>
          [item.title, item.brand, item.short, item.description]
            .join(' ')
            .toLowerCase()
            .includes(search)
        );
      }
      if (categoryFilter.length) items = items.filter((i) => categoryFilter.includes(i.category));
      if (brandFilter.length) items = items.filter((i) => brandFilter.includes(i.brand));
      if (Number.isFinite(min)) items = items.filter((i) => i.price >= min);
      if (Number.isFinite(max)) items = items.filter((i) => i.price <= max);

      const sorters = {
        popular: (a, b) => b.rating * b.reviews - a.rating * a.reviews,
        'price-asc': (a, b) => a.price - b.price,
        'price-desc': (a, b) => b.price - a.price,
        rating: (a, b) => b.rating - a.rating,
        new: (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
      };
      items = [...items].sort(sorters[sort] ?? sorters.popular);

      const total = items.length;
      const sliced = items.slice((page - 1) * limit, page * limit);

      return {
        items: sliced,
        total,
        page,
        limit,
        pages: Math.max(Math.ceil(total / limit), 1),
        sort,
        facets: {
          categories: categories.map(({ id, name, count }) => ({ id, name, count })),
          brands: [...new Set(allActive.map((item) => item.brand))].sort()
        }
      };
    },

    async getDetail(slug) {
      const product = await productsRepo.findBySlug(slug, { includeInactive: false });
      if (!product) throw new NotFoundError('Товар не найден', 'product_not_found');

      const [stockByWarehouse, allActive] = await Promise.all([
        productsRepo.stockBreakdown(product.id),
        productsRepo.listAll({ includeInactive: false })
      ]);

      const sameCat = allActive.filter((i) => i.category === product.category && i.id !== product.id);
      const fallback = allActive
        .filter((i) => i.category !== product.category && i.id !== product.id)
        .sort((a, b) => b.rating - a.rating);
      const related = [...sameCat, ...fallback].slice(0, 4);

      return {
        product: { ...product, stockByWarehouse },
        related
      };
    },

    async listAdmin() {
      const [items, categories] = await Promise.all([
        productsRepo.listAll({ includeInactive: true }),
        productsRepo.listCategoriesWithCounts()
      ]);
      return { items, categories };
    },

    async create(input, req) {
      const categories = await productsRepo.listCategoriesWithCounts();
      if (!categories.some((c) => c.id === input.category)) {
        throw new ValidationError('Выберите категорию', { category: 'Выберите категорию' });
      }
      if (input.id) {
        const exists = await productsRepo.findBySlug(input.id, { includeInactive: true });
        if (exists) throw new ConflictError('Товар с таким ID уже существует', 'product_exists');
      }
      const product = await productsRepo.create(input);
      await auditService.log({
        action: 'admin.product.create',
        req,
        status: 201,
        meta: { productId: product.id, title: product.title, price: product.price }
      });
      return product;
    },

    async update(slug, patch, req) {
      const existing = await productsRepo.findBySlug(slug, { includeInactive: true });
      if (!existing) throw new NotFoundError('Товар не найден', 'product_not_found');

      if (patch.category) {
        const categories = await productsRepo.listCategoriesWithCounts();
        if (!categories.some((c) => c.id === patch.category)) {
          throw new ValidationError('Выберите категорию', { category: 'Выберите категорию' });
        }
      }

      const nextPrice = patch.price ?? existing.price;
      if (patch.oldPrice !== undefined && patch.oldPrice !== null && patch.oldPrice <= nextPrice) {
        throw new ValidationError('Старая цена должна быть выше текущей', {
          oldPrice: 'Старая цена должна быть выше текущей'
        });
      }

      const changed = Object.keys(patch).filter(
        (key) => JSON.stringify(existing[key]) !== JSON.stringify(patch[key])
      );
      const product = await productsRepo.update(slug, patch);

      await auditService.log({
        action: 'admin.product.update',
        req,
        status: 200,
        meta: { productId: product.id, title: product.title, fields: changed }
      });
      return product;
    },

    async setActive(slug, active, req) {
      const existing = await productsRepo.findBySlug(slug, { includeInactive: true });
      if (!existing) throw new NotFoundError('Товар не найден', 'product_not_found');

      const product = await productsRepo.setActive(slug, active);
      await auditService.log({
        level: 'warn',
        action: active ? 'admin.product.restore' : 'admin.product.archive',
        req,
        status: 200,
        meta: { productId: product.id, title: product.title, active }
      });
      return product;
    },

    async remove(slug, req) {
      const existing = await productsRepo.findBySlug(slug, { includeInactive: true });
      if (!existing) throw new NotFoundError('Товар не найден', 'product_not_found');

      await auditService.log({
        level: 'warn',
        action: 'admin.product.delete',
        req,
        status: 200,
        meta: { productId: existing.id, title: existing.title }
      });
      await productsRepo.remove(slug);
    }
  };
}
