import { ValidationError } from '../utils/errors.js';

function formatZodIssues(issues) {
  const fields = {};
  for (const issue of issues) {
    const key = issue.path.length ? issue.path[issue.path.length - 1] : '_form';
    if (!fields[key]) fields[key] = issue.message;
  }
  return fields;
}

export function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const fields = formatZodIssues(parsed.error.issues);
      const firstMessage = parsed.error.issues[0]?.message || 'Проверьте поля формы';
      return next(new ValidationError(firstMessage, fields));
    }
    req.validatedBody = parsed.data;
    next();
  };
}

export function validateQuery(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.query ?? {});
    if (!parsed.success) {
      const fields = formatZodIssues(parsed.error.issues);
      const firstMessage = parsed.error.issues[0]?.message || 'Проверьте параметры запроса';
      return next(new ValidationError(firstMessage, fields));
    }
    req.validatedQuery = parsed.data;
    next();
  };
}
