import crypto from 'node:crypto';

export const MAX_PASSWORD_LENGTH = 128;

export function hashPassword(password) {
  const pwd = String(password ?? '');
  if (pwd.length > MAX_PASSWORD_LENGTH) {
    throw new Error('Password exceeds maximum length');
  }
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pwd, salt, 64);
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export function verifyPassword(password, encoded) {
  try {
    const pwd = String(password ?? '');
    if (pwd.length === 0 || pwd.length > MAX_PASSWORD_LENGTH) return false;
    const [scheme, saltB64, hashB64] = String(encoded).split('$');
    if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
    const expected = Buffer.from(hashB64, 'base64url');
    const actual = crypto.scryptSync(pwd, Buffer.from(saltB64, 'base64url'), expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function generateJti() {
  return crypto.randomBytes(16).toString('hex');
}

const b64url = (value) => Buffer.from(value).toString('base64url');

function signJwt(payload, secret) {
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${head}.${body}`)
    .digest('base64url');
  return `${head}.${body}.${signature}`;
}

export function issueAccessToken(user, secret, { jti, ttlSeconds = 60 * 60 * 8 } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const tokenJti = jti || generateJti();
  const token = signJwt(
    {
      sub: user.id,
      role: user.role,
      tv: user.tokenVersion ?? 1,
      typ: 'access',
      jti: tokenJti,
      iat: now,
      exp: now + ttlSeconds
    },
    secret
  );
  return { token, jti: tokenJti, expiresAt: new Date((now + ttlSeconds) * 1000) };
}

export function issueRefreshToken(user, secret, { jti, ttlSeconds = 60 * 60 * 24 * 14 } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const tokenJti = jti || generateJti();
  const token = signJwt(
    {
      sub: user.id,
      tv: user.tokenVersion ?? 1,
      typ: 'refresh',
      jti: tokenJti,
      iat: now,
      exp: now + ttlSeconds
    },
    secret
  );
  return { token, jti: tokenJti, expiresAt: new Date((now + ttlSeconds) * 1000) };
}

export function verifyToken(token, secret, expectedType = 'access') {
  try {
    const parts = String(token).split('.');
    if (parts.length !== 3) return null;
    const [head, body, signature] = parts;
    const header = JSON.parse(Buffer.from(head, 'base64url').toString('utf8'));
    if (header?.alg !== 'HS256') return null;

    const expected = crypto.createHmac('sha256', secret).update(`${head}.${body}`).digest();
    const actual = Buffer.from(signature, 'base64url');
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload?.sub || !payload?.exp || !payload?.jti) return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (expectedType && payload.typ && payload.typ !== expectedType) return null;
    return payload;
  } catch {
    return null;
  }
}

export function getBearerToken(req) {
  const header = req.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : null;
}
