export function createStatsService({ statsRepo, auditService }) {
  return {
    async getAdminStats() {
      const [stats, logs] = await Promise.all([
        statsRepo.getDashboardStats(),
        auditService.summary()
      ]);
      return { stats, logs };
    }
  };
}
