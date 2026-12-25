import { getCity, locationForUser } from '../delivery.js';
import {
  generateJti,
  hashPassword,
  hashToken,
  issueAccessToken,
  issueRefreshToken,
  verifyPassword,
  verifyToken
} from '../utils/crypto.js';
import { ConflictError, ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { geocodeAddress } from '../utils/geocoder.js';
import { publicUser } from '../utils/permissions.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createAuthService({ usersRepo, sessionsRepo, auditService, config }) {
  async function createSessionTokens(user, req) {
    const jti = generateJti();
    const access = issueAccessToken(user, config.auth.secret, {
      jti,
      ttlSeconds: config.auth.accessTtlSeconds
    });
    const refresh = issueRefreshToken(user, config.auth.secret, {
      jti,
      ttlSeconds: config.auth.refreshTtlSeconds
    });

    await sessionsRepo.create({
      userDbId: user.dbId,
      jti,
      refreshTokenHash: hashToken(refresh.token),
      ipAddress: req?.ip ?? null,
      userAgent: req?.get?.('user-agent') ?? null,
      expiresAt: refresh.expiresAt
    });

    return {
      token: access.token,
      refreshToken: refresh.token,
      expiresAt: access.expiresAt.toISOString(),
      user: publicUser(user)
    };
  }

  return {
    async register(input, req) {
      const existing = await usersRepo.findByEmail(input.email);
      if (existing) {
        throw new ConflictError('Аккаунт с таким email уже существует', 'email_exists', {
          fields: { email: 'Этот email уже занят' }
        });
      }

      const cityObj = input.city ? getCity(input.city) : null;
      const cityName = cityObj?.name || 'Красноярск';
      const baseLoc = locationForUser({ city: cityName, address: input.address });
      const user = await usersRepo.create({
        name: input.name,
        email: input.email,
        passwordHash: hashPassword(input.password),
        phone: input.phone || '',
        city: cityName,
        address: input.address || '',
        location: {
          lat: baseLoc.lat,
          lng: baseLoc.lng,
          label: baseLoc.label,
          precision: baseLoc.precision,
          city: cityName
        }
      });

      const session = await createSessionTokens(user, req);
      await auditService.log({
        action: 'auth.register',
        req,
        actor: { id: user.id, name: user.name, email: user.email, role: user.role },
        status: 201,
        meta: { role: user.role }
      });
      return session;
    },

    async login({ email, password }, req) {
      const user = await usersRepo.findByEmail(email);
      const valid = Boolean(user && verifyPassword(password, user.passwordHash));

      if (!valid) {
        await sleep(120);
        await auditService.log({
          level: 'warn',
          action: 'auth.login.failed',
          req,
          status: 401,
          meta: { email: email || '[empty]', reason: 'invalid_credentials' }
        });
        throw new UnauthorizedError('Неверный email или пароль', 'invalid_credentials');
      }

      if (user.status !== 'active') {
        await auditService.log({
          level: 'security',
          action: 'auth.login.blocked',
          req,
          actor: { id: user.id, name: user.name, email: user.email, role: user.role },
          status: 403,
          meta: { reason: 'user_inactive' }
        });
        throw new ForbiddenError('Аккаунт заблокирован', { reason: 'user_inactive' });
      }

      await usersRepo.touchLastLogin(user.id);
      const refreshed = (await usersRepo.findByPublicId(user.id)) ?? user;
      const session = await createSessionTokens(refreshed, req);

      await auditService.log({
        action: 'auth.login',
        req,
        actor: { id: refreshed.id, name: refreshed.name, email: refreshed.email, role: refreshed.role },
        status: 200,
        meta: { result: 'success' }
      });
      return session;
    },

    async authenticateAccessToken(token) {
      const payload = verifyToken(token, config.auth.secret, 'access');
      if (!payload) return null;

      const user = await usersRepo.findByPublicId(payload.sub);
      if (!user || user.status !== 'active') return null;
      if ((payload.tv ?? 1) !== (user.tokenVersion ?? 1)) return null;

      const session = await sessionsRepo.findActiveByJti(payload.jti);
      if (!session) return null;

      return { user, payload };
    },

    async refresh(refreshToken, req) {
      const payload = verifyToken(refreshToken, config.auth.secret, 'refresh');
      if (!payload) {
        throw new UnauthorizedError('Недействительный или истёкший refresh-токен', 'invalid_refresh_token');
      }

      const active = await sessionsRepo.findActiveByRefreshHash(hashToken(refreshToken));
      if (!active || active.jti !== payload.jti) {
        throw new UnauthorizedError('Сессия отозвана или не найдена', 'session_revoked');
      }

      const user = await usersRepo.findByPublicId(payload.sub);
      if (!user || user.status !== 'active' || (payload.tv ?? 1) !== (user.tokenVersion ?? 1)) {
        await sessionsRepo.revokeByJti(payload.jti);
        throw new UnauthorizedError('Сессия недействительна', 'session_revoked');
      }

      // Ротация refresh-токена: старую сессию отзываем, выдаём новую пару
      await sessionsRepo.revokeByJti(payload.jti);
      const nextSession = await createSessionTokens(user, req);

      await auditService.log({
        action: 'auth.refresh',
        req,
        actor: { id: user.id, name: user.name, email: user.email, role: user.role },
        status: 200,
        meta: { rotatedFromJti: payload.jti }
      });
      return nextSession;
    },

    async logout(req) {
      if (req.auth?.jti) {
        await sessionsRepo.revokeByJti(req.auth.jti);
      }
      if (req.user) {
        await auditService.log({ action: 'auth.logout', req, status: 204 });
      }
    },

    async logoutAll(req) {
      await sessionsRepo.revokeAllForUser(req.user.dbId);
      await auditService.log({
        level: 'security',
        action: 'auth.logout_all',
        req,
        status: 200,
        meta: { userId: req.user.id }
      });
    },

    async changePassword({ currentPassword, newPassword }, req) {
      const user = await usersRepo.findByPublicId(req.user.id);
      if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
        throw new UnauthorizedError('Текущий пароль указан неверно', 'invalid_current_password');
      }
      if (currentPassword === newPassword) {
        throw new ConflictError('Новый пароль должен отличаться от текущего', 'same_password');
      }

      const updated = await usersRepo.updatePassword(user.id, hashPassword(newPassword));
      await sessionsRepo.revokeAllForUser(user.dbId);
      const freshSession = await createSessionTokens(updated, req);

      await auditService.log({
        level: 'security',
        action: 'auth.password_changed',
        req,
        status: 200,
        meta: { userId: user.id, sessionsRevoked: true }
      });
      return freshSession;
    },

    async updateProfile(patch, req) {
      const next = { ...patch };
      if (next.city !== undefined) {
        next.city = getCity(next.city)?.name ?? next.city;
      }
      if (next.city !== undefined || next.address !== undefined) {
        const loc = await geocodeAddress(
          next.city ?? req.user.city ?? 'Красноярск',
          next.address ?? req.user.address ?? ''
        );
        next.location = {
          lat: loc.lat,
          lng: loc.lng,
          label: loc.label,
          precision: loc.precision,
          city: next.city ?? req.user.city ?? loc.city
        };
      }

      const updated = await usersRepo.updateProfile(req.user.id, next);
      await auditService.log({
        action: 'profile.update',
        req,
        status: 200,
        meta: { fields: Object.keys(next) }
      });
      return publicUser(updated);
    }
  };
}
