import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config/env.js';
import { closePool, getPool, sql } from './pool.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.resolve(HERE, '..', '..', 'db', 'migrations');

/**
 * Разбивает T-SQL скрипт на отдельные батчи по директиве GO на отдельной строке.
 * Корректно игнорирует GO внутри строковых литералов и блочных комментариев.
 */
export function splitSqlBatches(sqlText) {
  const normalized = String(sqlText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const batches = [];
  let current = [];
  let inBlockComment = false;
  let inSingleQuote = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!inBlockComment && !inSingleQuote && /^GO(?:\s+--.*)?$/i.test(trimmed)) {
      const batch = current.join('\n').trim();
      if (batch) batches.push(batch);
      current = [];
      continue;
    }

    // Track state across lines so GO inside comments or multiline strings is not treated as separator
    let i = 0;
    while (i < line.length) {
      const ch = line[i];
      const next = line[i + 1];
      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          i += 2;
          continue;
        }
        i += 1;
        continue;
      }
      if (inSingleQuote) {
        if (ch === "'" && next === "'") {
          i += 2;
          continue;
        }
        if (ch === "'") inSingleQuote = false;
        i += 1;
        continue;
      }
      if (ch === '-' && next === '-') break;
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i += 2;
        continue;
      }
      if (ch === "'") {
        inSingleQuote = true;
      }
      i += 1;
    }
    current.push(line);
  }

  const tail = current.join('\n').trim();
  if (tail) batches.push(tail);
  return batches;
}

export async function runMigrations(pool, migrationsDir = MIGRATIONS_DIR) {
  await pool.request().batch(`
    IF OBJECT_ID(N'dbo.schema_migrations', N'U') IS NULL
    BEGIN
        CREATE TABLE dbo.schema_migrations (
            id         INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
            filename   NVARCHAR(200)     NOT NULL UNIQUE,
            applied_at DATETIME2(0)      NOT NULL DEFAULT (SYSUTCDATETIME())
        );
    END
  `);

  const appliedRes = await pool.request().query('SELECT filename FROM dbo.schema_migrations');
  const applied = new Set(appliedRes.recordset.map((row) => row.filename));

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const executed = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const fullPath = path.join(migrationsDir, file);
    const content = fs.readFileSync(fullPath, 'utf8');
    const batches = splitSqlBatches(content);

    for (const batch of batches) {
      await pool.request().batch(batch);
    }

    await pool
      .request()
      .input('filename', sql.NVarChar(200), file)
      .query('INSERT INTO dbo.schema_migrations (filename) VALUES (@filename)');

    executed.push(file);
  }

  return { applied: executed, skipped: files.length - executed.length };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const config = loadConfig();
  getPool(config.db)
    .then((pool) => runMigrations(pool))
    .then(({ applied, skipped }) => {
      console.log(`[migrate] Готово. Применено: ${applied.length}, пропущено: ${skipped}`);
      if (applied.length) console.log('  →', applied.join(', '));
    })
    .catch((err) => {
      console.error('[migrate] Ошибка:', err.message);
      process.exitCode = 1;
    })
    .finally(() => closePool());
}
