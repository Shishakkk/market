export function createEventsController(auditService) {
  return {
    async track(req, res) {
      const { action, meta } = req.validatedBody;
      await auditService.log({
        level: 'info',
        action: `client.${action}`,
        req,
        source: 'client',
        status: 204,
        meta
      });
      res.status(204).end();
    }
  };
}
