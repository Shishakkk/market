import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const ROLES = ['customer', 'manager', 'admin'];

export const ROLE_LABELS = {
  customer: 'Покупатель',
  manager: 'Менеджер',
  admin: 'Администратор'
};

export const PERMISSIONS = {
  customer: ['profile.read', 'profile.write', 'orders.own', 'orders.create'],
  manager: [
    'profile.read',
    'profile.write',
    'orders.own',
    'orders.create',
    'orders.read.all',
    'orders.update',
    'products.read.admin',
    'delivery.map.read',
    'warehouses.read',
    'users.read',
    'logs.read',
    'stats.read'
  ],
  admin: [
    'profile.read',
    'profile.write',
    'orders.own',
    'orders.create',
    'orders.read.all',
    'orders.update',
    'products.read.admin',
    'products.write',
    'delivery.map.read',
    'warehouses.read',
    'warehouses.write',
    'users.read',
    'users.roles.write',
    'logs.read',
    'stats.read'
  ]
};

export function can(user, permission) {
  return Boolean(user && PERMISSIONS[user.role]?.includes(permission));
}

export function publicUser(user) {
  if (!user) return null;
  const { passwordHash, ...safe } = user;
  return {
    ...safe,
    permissions: PERMISSIONS[user.role] ?? []
  };
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export function verifyPassword(password, encoded) {
  try {
    const [scheme, saltB64, hashB64] = String(encoded).split('$');
    if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
    const expected = Buffer.from(hashB64, 'base64url');
    const actual = crypto.scryptSync(password, Buffer.from(saltB64, 'base64url'), expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

const b64url = (value) => Buffer.from(value).toString('base64url');

function sign(payload, secret) {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${head}.${body}`)
    .digest('base64url');
  return `${head}.${body}.${signature}`;
}

export function issueToken(user, secret, ttlSeconds = 60 * 60 * 8) {
  const now = Math.floor(Date.now() / 1000);
  return sign(
    {
      sub: user.id,
      role: user.role,
      iat: now,
      exp: now + ttlSeconds,
      jti: crypto.randomBytes(8).toString('hex')
    },
    secret
  );
}

export function verifyToken(token, secret) {
  try {
    const parts = String(token).split('.');
    if (parts.length !== 3) return null;
    const [head, body, signature] = parts;
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${head}.${body}`)
      .digest();
    const actual = Buffer.from(signature, 'base64url');
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload?.sub || !payload?.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function readSecret(dataDir, env = process.env) {
  if (env.AUTH_SECRET && env.AUTH_SECRET.length >= 24) return env.AUTH_SECRET;
  const file = path.join(dataDir, '.secret');
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    // create below
  }
  const secret = crypto.randomBytes(48).toString('hex');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(file, secret, { encoding: 'utf8', mode: 0o600 });
  return secret;
}

export function getBearer(req) {
  const header = req.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1] : null;
}
