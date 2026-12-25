import { ConflictError, NotFoundError } from '../utils/errors.js';
import { publicUser, ROLE_LABELS, ROLES } from '../utils/permissions.js';

export function createUsersService({ usersRepo, sessionsRepo, auditService }) {
  return {
    async listAdminUsers() {
      const rows = await usersRepo.listAllWithOrderStats();
      return {
        items: rows.map((u) => ({
          ...publicUser(u),
          ordersCount: u.ordersCount,
          totalSpent: u.totalSpent
        })),
        roles: ROLES.map((role) => ({ id: role, label: ROLE_LABELS[role] }))
      };
    },

    async changeRole(targetId, role, req) {
      const target = await usersRepo.findByPublicId(targetId);
      if (!target) throw new NotFoundError('Пользователь не найден', 'user_not_found');

      if (target.id === req.user.id) {
        throw new ConflictError('Нельзя изменить собственную роль', 'self_role_change');
      }

      if (target.role === 'admin' && role !== 'admin') {
        const activeAdmins = await usersRepo.countActiveAdmins();
        if (activeAdmins <= 1) {
          throw new ConflictError('Нельзя оставить систему без администратора', 'last_admin');
        }
      }

      const from = target.role;
      const updated = await usersRepo.updateRole(target.id, role);
      await sessionsRepo.revokeAllForUser(target.dbId);

      await auditService.log({
        level: 'security',
        action: 'admin.user.role_change',
        req,
        status: 200,
        meta: { userId: target.id, email: target.email, from, to: role }
      });
      return publicUser(updated);
    },

    async changeStatus(targetId, status, req) {
      const target = await usersRepo.findByPublicId(targetId);
      if (!target) throw new NotFoundError('Пользователь не найден', 'user_not_found');

      if (target.id === req.user.id) {
        throw new ConflictError('Нельзя заблокировать собственный аккаунт', 'self_status_change');
      }

      if (target.role === 'admin' && status === 'blocked') {
        const activeAdmins = await usersRepo.countActiveAdmins();
        if (activeAdmins <= 1) {
          throw new ConflictError('Нельзя заблокировать последнего активного администратора', 'last_admin');
        }
      }

      const from = target.status;
      const updated = await usersRepo.updateStatus(target.id, status);
      if (status === 'blocked') {
        await sessionsRepo.revokeAllForUser(target.dbId);
      }

      await auditService.log({
        level: 'security',
        action: 'admin.user.status_change',
        req,
        status: 200,
        meta: { userId: target.id, email: target.email, from, to: status }
      });
      return publicUser(updated);
    }
  };
}
