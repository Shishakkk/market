export function createAdminController({
  productsService,
  warehousesService,
  deliveryService,
  usersService,
  auditService,
  statsService
}) {
  return {
    async listProducts(req, res) {
      res.json(await productsService.listAdmin());
    },

    async createProduct(req, res) {
      res.locals.auditHandled = true;
      const product = await productsService.create(req.validatedBody, req);
      res.status(201).json({ product });
    },

    async updateProduct(req, res) {
      res.locals.auditHandled = true;
      const product = await productsService.update(req.params.id, req.validatedBody, req);
      res.json({ product });
    },

    async archiveProduct(req, res) {
      res.locals.auditHandled = true;
      const product = await productsService.setActive(req.params.id, req.validatedBody.active, req);
      res.json({ product });
    },

    async deleteProduct(req, res) {
      res.locals.auditHandled = true;
      await productsService.remove(req.params.id, req);
      res.json({ ok: true });
    },

    async listWarehouses(req, res) {
      res.json(await warehousesService.listAdminWarehouses());
    },

    async updateWarehouseStock(req, res) {
      res.locals.auditHandled = true;
      const result = await warehousesService.updateStock(
        req.params.warehouseId,
        req.params.productId,
        req.validatedBody.qty,
        req
      );
      res.json(result);
    },

    async deliveryMap(req, res) {
      res.json(await deliveryService.getAdminMap());
    },

    async listUsers(req, res) {
      res.json(await usersService.listAdminUsers());
    },

    async changeUserRole(req, res) {
      res.locals.auditHandled = true;
      const user = await usersService.changeRole(req.params.id, req.validatedBody.role, req);
      res.json({ user });
    },

    async changeUserStatus(req, res) {
      res.locals.auditHandled = true;
      const user = await usersService.changeStatus(req.params.id, req.validatedBody.status, req);
      res.json({ user });
    },

    async listLogs(req, res) {
      res.json(
        await auditService.list({
          level: req.query.level,
          action: req.query.action,
          q: req.query.q,
          actorId: req.query.actorId,
          limit: req.query.limit,
          offset: req.query.offset
        })
      );
    },

    async stats(req, res) {
      res.json(await statsService.getAdminStats());
    }
  };
}
