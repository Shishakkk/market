export function createDeliveryController(deliveryService) {
  return {
    async points(req, res) {
      res.json(await deliveryService.getPublicPoints());
    },

    async estimate(req, res) {
      res.json(await deliveryService.estimateFromQuery(req.query));
    }
  };
}
