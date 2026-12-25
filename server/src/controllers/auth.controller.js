import { publicUser } from '../utils/permissions.js';

export function createAuthController(authService) {
  return {
    async register(req, res) {
      res.locals.auditHandled = true;
      const session = await authService.register(req.validatedBody, req);
      res.status(201).json(session);
    },

    async login(req, res) {
      res.locals.auditHandled = true;
      const session = await authService.login(req.validatedBody, req);
      res.json(session);
    },

    async refresh(req, res) {
      res.locals.auditHandled = true;
      const session = await authService.refresh(req.validatedBody.refreshToken, req);
      res.json(session);
    },

    async logout(req, res) {
      res.locals.auditHandled = true;
      await authService.logout(req);
      res.status(204).end();
    },

    async logoutAll(req, res) {
      res.locals.auditHandled = true;
      await authService.logoutAll(req);
      res.json({ ok: true });
    },

    me(req, res) {
      res.json({ user: publicUser(req.user) });
    },

    async changePassword(req, res) {
      res.locals.auditHandled = true;
      const session = await authService.changePassword(req.validatedBody, req);
      res.json(session);
    },

    async updateProfile(req, res) {
      res.locals.auditHandled = true;
      const user = await authService.updateProfile(req.validatedBody, req);
      res.json({ user });
    }
  };
}
