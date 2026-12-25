import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { splitSqlBatches } from '../src/db/migrator.js';
import {
  hashPassword,
  hashToken,
  MAX_PASSWORD_LENGTH,
  issueAccessToken,
  issueRefreshToken,
  verifyPassword,
  verifyToken
} from '../src/utils/crypto.js';
import {
  ALLOWED_CITIES_TEXT,
  createOrderSchema,
  profilePatchSchema,
  registerSchema
} from '../src/validators/schemas.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DB_DIR = path.resolve(HERE, '..', 'db');

describe('T-SQL migrator GO-batch splitter', () => {
  it('разбивает скрипт по строкам GO (в любом регистре) и игнорирует пустые батчи', () => {
    const sqlText = [
      'CREATE TABLE dbo.a (id INT);',
      'GO',
      '',
      '  go  ',
      'CREATE VIEW dbo.v AS SELECT 1 AS x;',
      'GO -- комментарий',
      'SELECT * FROM dbo.v;'
    ].join('\n');
    const batches = splitSqlBatches(sqlText);
    assert.equal(batches.length, 3);
    assert.match(batches[0], /CREATE TABLE dbo.a/);
    assert.match(batches[1], /CREATE VIEW dbo.v/);
    assert.match(batches[2], /SELECT \* FROM dbo\.v/);
  });

  it('не рвёт батч, если GO встречается внутри идентификатора или строки', () => {
    const sqlText = "INSERT INTO dbo.t VALUES (N'GO ahead');\nSELECT * FROM dbo.category_go;";
    const batches = splitSqlBatches(sqlText);
    assert.equal(batches.length, 1);
  });
});

describe('Crypto & JWT utilities', () => {
  const secret = 'test-secret-key-at-least-32-characters-long-12345';

  it('хеширует и проверяет пароль через scrypt', () => {
    const hash = hashPassword('StrongPass1!');
    assert.ok(hash.startsWith('scrypt$'));
    assert.equal(verifyPassword('StrongPass1!', hash), true);
    assert.equal(verifyPassword('WrongPass1!', hash), false);
  });

  it('отклоняет слишком длинный пароль (> MAX_PASSWORD_LENGTH)', () => {
    const huge = 'A'.repeat(MAX_PASSWORD_LENGTH + 1) + '1';
    assert.throws(() => hashPassword(huge));
    const validHash = hashPassword('StrongPass1!');
    assert.equal(verifyPassword(huge, validHash), false);
  });

  it('подписывает и верифицирует access и refresh JWT с jti и tokenVersion', () => {
    const access = issueAccessToken(
      { id: 'u-1', role: 'admin', tokenVersion: 2 },
      secret,
      { jti: 'jti-1', ttlSeconds: 3600 }
    );
    const decoded = verifyToken(access.token, secret, 'access');
    assert.equal(decoded.sub, 'u-1');
    assert.equal(decoded.jti, 'jti-1');
    assert.equal(decoded.tv, 2);
    assert.equal(verifyToken(access.token, secret, 'refresh'), null);

    const refresh = issueRefreshToken(
      { id: 'u-1', role: 'admin', tokenVersion: 2 },
      secret,
      { jti: 'jti-1', ttlSeconds: 7200 }
    );
    assert.equal(verifyToken(refresh.token, secret, 'refresh')?.sub, 'u-1');
    assert.equal(verifyToken(refresh.token + 'tampered', secret, 'refresh'), null);
    assert.equal(hashToken(refresh.token).length, 64);
  });
});

describe('Zod validators', () => {
  it('поддерживает Красноярск в профиле и включает его в текст ошибки', () => {
    assert.match(ALLOWED_CITIES_TEXT, /Красноярск/);
    const ok = profilePatchSchema.safeParse({ city: 'Красноярск', name: 'Иван' });
    assert.equal(ok.success, true);

    const bad = profilePatchSchema.safeParse({ city: 'Владивосток' });
    assert.equal(bad.success, false);
    assert.match(bad.error.issues[0].message, /Красноярск/);
  });

  it('блокирует обход лимита 10 шт. через дублирующиеся productId', () => {
    const res = createOrderSchema.safeParse({
      items: [
        { productId: 'p-1', qty: 6 },
        { productId: 'p-1', qty: 5 }
      ],
      customer: {
        name: 'Тест Пользователь',
        email: 'test@example.com',
        phone: '+7 913 000-00-00',
        city: 'Красноярск',
        address: 'пр. Мира, 91'
      },
      delivery: 'courier',
      payment: 'card'
    });
    assert.equal(res.success, false);
    assert.match(res.error.issues[0].message, /10/);
  });

  it('требует пароль минимум 8 символов с буквой и цифрой', () => {
    assert.equal(
      registerSchema.safeParse({ name: 'Анна', email: 'a@b.ru', password: 'short' }).success,
      false
    );
    assert.equal(
      registerSchema.safeParse({ name: 'Анна', email: 'a@b.ru', password: 'Password1' }).success,
      true
    );
  });
});

describe('SQL migrations & SSMS script integrity', () => {
  it('содержит 5 миграций и цельный full_schema_ssms.sql со всеми объектами', () => {
    const migDir = path.join(DB_DIR, 'migrations');
    const files = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();
    assert.equal(files.length, 5);

    const ssms = fs.readFileSync(path.join(DB_DIR, 'full_schema_ssms.sql'), 'utf8');
    assert.match(ssms, /CREATE DATABASE [?KrasTechMarket]?/i);
    assert.match(ssms, /USE [?KrasTechMarket]?/i);
    assert.match(ssms, /vw_daily_sales_krasnoyarsk/);
    assert.match(ssms, /sp_create_order/);
    assert.match(ssms, /sp_update_order_status/);
    assert.match(ssms, /sp_get_dashboard_stats/);
    assert.match(ssms, /fn_product_available_stock/);
    assert.match(ssms, /trg_users_protect_last_admin/);
  });
});
