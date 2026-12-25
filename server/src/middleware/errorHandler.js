import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';

function mapSqlError(error) {
  const num = error?.number ?? error?.originalError?.info?.number;
  if (!num) return null;

  // Уникальный ключ / индекс
  if (num === 2627 || num === 2601) {
    return { status: 409, code: 'duplicate_record', message: 'Запись с такими уникальными данными уже существует' };
  }
  // Нарушение FK или CHECK ограничения
  if (num === 547) {
    return { status: 409, code: 'constraint_violation', message: 'Операция нарушает целостность данных' };
  }
  // Пользовательские ошибки из хранимых процедур и триггеров (THROW 50001..50099)
  if (num >= 50000 && num < 50100) {
    const msg = error.message || 'Ошибка бизнес-логики БД';
    if (num === 50021) return { status: 404, code: 'order_not_found', message: msg };
    if (num === 50009) return { status: 409, code: 'out_of_stock', message: msg };
    if (num === 50010) return { status: 409, code: 'last_admin', message: msg };
    if (num === 50022) return { status: 409, code: 'invalid_transition', message: msg };
    return { status: 422, code: `db_error_${num}`, message: msg };
  }
  return null;
}

export function createErrorHandler({ auditService }) {
  // eslint-disable-next-line no-unused-vars
  return (error, req, res, next) => {
    let status = 500;
    let code = 'internal_error';
    let message = 'Внутренняя ошибка сервера. Попробуйте ещё раз.';
    let fields;

    if (error instanceof AppError) {
      status = error.status;
      code = error.code;
      message = error.message;
      fields = error.fields;
    } else if (error instanceof ZodError) {
      status = 422;
      code = 'validation_error';
      message = error.issues[0]?.message || 'Проверьте поля формы';
      fields = {};
      for (const issue of error.issues) {
        const key = issue.path.length ? issue.path[issue.path.length - 1] : '_form';
        if (!fields[key]) fields[key] = issue.message;
      }
    } else if (error?.type === 'entity.parse.failed') {
      status = 400;
      code = 'invalid_json';
      message = 'Некорректный JSON в теле запроса';
    } else {
      const mapped = mapSqlError(error);
      if (mapped) {
        status = mapped.status;
        code = mapped.code;
        message = mapped.message;
      } else if (error?.status && error.status < 500) {
        status = error.status;
        code = error.code || 'error';
        message = error.message || 'Запрос не выполнен';
        fields = error.fields;
      }
    }

    if (!res.locals.auditHandled && status >= 400) {
      res.locals.auditHandled = true;
      void auditService.log({
        level: status >= 500 ? 'error' : 'warn',
        action: status >= 500 ? 'server.error' : 'api.error',
        req,
        status,
        meta: { code, message: String(error?.message || message).slice(0, 300) }
      });
    }

    if (status >= 500) console.error('[api]', error);

    res.status(status).json({
      error: {
        code,
        message,
        ...(fields ? { fields } : {})
      }
    });
  };
}
