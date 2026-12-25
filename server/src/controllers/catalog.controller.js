export function createCatalogController(productsService) {
  return {
    async categories(req, res) {
      const items = await productsService.listCategories();
      res.json({ items });
    },

    async list(req, res) {
      const result = await productsService.listCatalog(req.query);
      res.json(result);
    },

    async detail(req, res) {
      const result = await productsService.getDetail(req.params.id);
      res.json(result);
    }
  };
}
