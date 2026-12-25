export function createFavoritesController(favoritesService) {
  return {
    async list(req, res) {
      const items = await favoritesService.list(req.user);
      res.json({ items });
    },

    async add(req, res) {
      const items = await favoritesService.add(req.user, req.params.productId);
      res.status(201).json({ items });
    },

    async remove(req, res) {
      const items = await favoritesService.remove(req.user, req.params.productId);
      res.json({ items });
    }
  };
}
