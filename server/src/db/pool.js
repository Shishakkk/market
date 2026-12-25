import sql from 'mssql';

let activePool = null;

export { sql };

export async function getPool(dbConfig) {
  if (activePool && activePool.connected) return activePool;
  activePool = await new sql.ConnectionPool(dbConfig).connect();
  activePool.on('error', (err) => {
    console.error('[mssql] pool error:', err.message);
  });
  return activePool;
}

export async function closePool() {
  if (activePool) {
    try {
      await activePool.close();
    } finally {
      activePool = null;
    }
  }
}

export async function checkDbHealth(pool) {
  const result = await pool.request().query('SELECT 1 AS ok, SYSUTCDATETIME() AS dbTime');
  return result.recordset[0] ?? { ok: 1 };
}

/**
 * Выполняет параметризованный T-SQL запрос через пул или активную транзакцию.
 * @param {sql.ConnectionPool | sql.Transaction} target
 * @param {string} sqlText
 * @param {Record<string, unknown | { type: unknown, value: unknown }>} params
 */
export async function query(target, sqlText, params = {}) {
  const request = target.request();
  for (const [name, entry] of Object.entries(params)) {
    if (entry && typeof entry === 'object' && 'type' in entry && 'value' in entry) {
      request.input(name, entry.type, entry.value);
    } else {
      request.input(name, entry);
    }
  }
  return request.query(sqlText);
}

/**
 * Запускает функцию внутри транзакции MS SQL Server с автоматическим COMMIT / ROLLBACK.
 */
export async function withTransaction(pool, fn, isolationLevel = sql.ISOLATION_LEVEL.READ_COMMITTED) {
  const transaction = new sql.Transaction(pool);
  await transaction.begin(isolationLevel);
  try {
    const result = await fn(transaction);
    await transaction.commit();
    return result;
  } catch (error) {
    try {
      await transaction.rollback();
    } catch {
      // ignore secondary rollback errors
    }
    throw error;
  }
}
