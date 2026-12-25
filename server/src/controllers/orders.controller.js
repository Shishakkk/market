export function createOrdersController(ordersService) {
  return {
    async create(req, res) {
      res.locals.auditHandled = true;
      const order = await ordersService.createOrder(req.validatedBody, req);
      res.status(201).json({ order });
    },

    async list(req, res) {
      const all = req.query.all === '1';
      const items = await ordersService.listOrders(all, req);
      res.json({ items });
    },

    async detail(req, res) {
      const order = await ordersService.getOrderById(req.params.id, req);
      res.json({ order });
    },

    async updateStatus(req, res) {
      res.locals.auditHandled = true;
      const order = await ordersService.updateStatus(req.params.id, req.validatedBody.status, req);
      res.json({ order });
    },

    async cancelOwn(req, res) {
      res.locals.auditHandled = true;
      const order = await ordersService.cancelOwnOrder(req.params.id, req);
      res.json({ order });
    }
  };
}
