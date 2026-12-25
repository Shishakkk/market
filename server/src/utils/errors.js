export class AppError extends Error {
  constructor(status, code, message, { fields, meta } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    if (fields) this.fields = fields;
    if (meta) this.meta = meta;
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Проверьте корректность данных', fields) {
    super(422, 'validation_error', message, { fields });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Нужно войти в аккаунт', code = 'unauthorized') {
    super(401, code, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Недостаточно прав для этого действия', meta) {
    super(403, 'forbidden', message, { meta });
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Ресурс не найден', code = 'not_found') {
    super(404, code, message);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Конфликт состояния ресурса', code = 'conflict', opts = {}) {
    super(409, code, message, opts);
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Слишком много запросов. Попробуйте позже.') {
    super(429, 'rate_limited', message);
  }
}
