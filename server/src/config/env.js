import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(HERE, '..', '..');

function parseBool(value, fallback = false) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function resolveSecret(env) {
  if (env.AUTH_SECRET && env.AUTH_SECRET.length >= 24) return env.AUTH_SECRET;
  const dataDir = path.resolve(env.DATA_DIR || path.join(SERVER_ROOT, 'data'));
  const secretFile = path.join(dataDir, '.secret');
  try {
    const existing = fs.readFileSync(secretFile, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    // create below
  }
  const generated = crypto.randomBytes(48).toString('hex');
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
  } catch {
    // fallback to ephemeral secret in read-only environments
  }
  return generated;
}

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';

  return {
    nodeEnv,
    isProd,
    host: env.HOST || '127.0.0.1',
    port: Number(env.PORT) || 4000,
    corsOrigin: env.CORS_ORIGIN || '',
    trustProxy: parseBool(env.TRUST_PROXY, false),
    showDemoCredentials: parseBool(env.SHOW_DEMO_CREDENTIALS, false),
    auth: {
      secret: resolveSecret(env),
      accessTtlSeconds: Number(env.ACCESS_TOKEN_TTL_SEC) || 60 * 60 * 8,
      refreshTtlSeconds: Number(env.REFRESH_TOKEN_TTL_SEC) || 60 * 60 * 24 * 14
    },
    db: {
      server: env.DB_SERVER || 'localhost',
      port: Number(env.DB_PORT) || 1433,
      database: env.DB_NAME || 'KrasTechMarket',
      user: env.DB_USER || 'sa',
      password: env.DB_PASSWORD || '',
      options: {
        encrypt: parseBool(env.DB_ENCRYPT, false),
        trustServerCertificate: parseBool(env.DB_TRUST_CERT, true),
        enableArithAbort: true
      },
      pool: {
        max: Number(env.DB_POOL_MAX) || 15,
        min: Number(env.DB_POOL_MIN) || 1,
        idleTimeoutMillis: 30000
      },
      requestTimeout: Number(env.DB_REQUEST_TIMEOUT_MS) || 15000,
      connectionTimeout: Number(env.DB_CONNECT_TIMEOUT_MS) || 10000
    }
  };
}
