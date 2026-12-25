import { z } from 'zod';
import { CITIES, getCity } from '../delivery.js';
import { MAX_PASSWORD_LENGTH } from '../utils/crypto.js';
import { ROLES } from '../utils/permissions.js';

export const ALLOWED_CITY_NAMES = CITIES.map((c) => c.name);
export const ALLOWED_CITIES_TEXT = `Доступны: ${ALLOWED_CITY_NAMES.join(', ')}`;

export const CLIENT_ACTIONS = new Set([
  'page.view',
  'product.view',
  'search',
  'cart.add',
  'cart.remove',
  'cart.clear',
  'checkout.start',
  'checkout.success',
  'favorite.toggle',
  'catalog.filter',
  'admin.open'
]);

const passwordSchema = z
  .string({ required_error: 'Укажите пароль' })
  .min(8, 'Пароль должен быть не короче 8 символов')
  .max(MAX_PASSWORD_LENGTH, `Пароль не должен превышать ${MAX_PASSWORD_LENGTH} символов`)
  .refine((v) => /[a-zа-яё]/i.test(v) && /\d/.test(v), {
    message: 'Добавьте в пароль хотя бы одну букву и цифру'
  });

const normalizePhone = (v) =>
  String(v ?? '')
    .trim()
    .slice(0, 30)
    .replace(/[^\d+()\-\s]/g, '');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Укажите имя (минимум 2 символа)').max(80),
  email: z.string().trim().toLowerCase().email('Проверьте адрес электронной почты').max(120),
  password: passwordSchema,
  phone: z.string().optional().default('').transform(normalizePhone),
  city: z
    .string()
    .trim()
    .max(80)
    .optional()
    .default('')
    .refine((v) => !v || Boolean(getCity(v)), { message: ALLOWED_CITIES_TEXT }),
  address: z.string().trim().max(220).optional().default('')
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Укажите email').max(120),
  password: z.string().min(1, 'Укажите пароль').max(MAX_PASSWORD_LENGTH)
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10, 'Некорректный refresh-токен').max(2048)
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Укажите текущий пароль').max(MAX_PASSWORD_LENGTH),
  newPassword: passwordSchema
});

export const profilePatchSchema = z.object({
  name: z.string().trim().min(2, 'Минимум 2 символа').max(80).optional(),
  phone: z.string().transform(normalizePhone).optional(),
  city: z
    .string()
    .trim()
    .max(80)
    .refine((v) => !v || Boolean(getCity(v)), { message: ALLOWED_CITIES_TEXT })
    .optional(),
  address: z.string().trim().max(220).optional()
});

const colorHex = z.string().regex(/^#[0-9a-f]{3,8}$/i, 'Некорректный HEX-цвет');

const productBaseFields = {
  id: z.string().trim().max(80).optional(),
  title: z.string().trim().min(2, 'Укажите название').max(180),
  brand: z.string().trim().min(1, 'Укажите бренд').max(80),
  category: z.string().trim().min(1, 'Выберите категорию').max(60),
  price: z.coerce.number().positive('Цена должна быть больше 0').max(100000000),
  oldPrice: z
    .union([z.literal(''), z.null(), z.coerce.number()])
    .optional()
    .transform((v) => (v === '' || v === null || v === undefined ? null : Number(v))),
  stock: z.coerce.number().int('Остаток — целое число ≥ 0').min(0).max(100000).optional(),
  rating: z.coerce.number().min(0, 'Рейтинг от 0 до 5').max(5, 'Рейтинг от 0 до 5').optional(),
  reviews: z.coerce.number().int().min(0).optional(),
  badge: z.string().trim().max(40).nullable().optional(),
  isNew: z.boolean().optional(),
  isHit: z.boolean().optional(),
  color: z.string().trim().max(16).optional(),
  colors: z.array(colorHex).max(6).optional(),
  short: z.string().trim().max(300).optional(),
  description: z.string().trim().max(2000).optional(),
  specs: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(60),
        value: z.string().trim().min(1).max(120)
      })
    )
    .max(15)
    .optional(),
  image: z
    .string()
    .trim()
    .max(300)
    .refine((v) => !v || v.startsWith('/') || /^https?:\/\//i.test(v), {
      message: 'URL изображения должен начинаться с / или http(s)://'
    })
    .optional(),
  warrantyMonths: z.coerce.number().int().min(0).max(120).optional()
};

export const createProductSchema = z.object(productBaseFields).superRefine((data, ctx) => {
  if (data.oldPrice !== null && data.oldPrice !== undefined && data.oldPrice <= data.price) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['oldPrice'],
      message: 'Старая цена должна быть выше текущей'
    });
  }
});

export const updateProductSchema = z
  .object({
    title: productBaseFields.title.optional(),
    brand: productBaseFields.brand.optional(),
    category: productBaseFields.category.optional(),
    price: productBaseFields.price.optional(),
    oldPrice: productBaseFields.oldPrice,
    stock: productBaseFields.stock,
    rating: productBaseFields.rating,
    reviews: productBaseFields.reviews,
    badge: productBaseFields.badge,
    isNew: productBaseFields.isNew,
    isHit: productBaseFields.isHit,
    color: productBaseFields.color,
    colors: productBaseFields.colors,
    short: productBaseFields.short,
    description: productBaseFields.description,
    specs: productBaseFields.specs,
    image: productBaseFields.image,
    warrantyMonths: productBaseFields.warrantyMonths,
    active: z.boolean().optional()
  })
  .superRefine((data, ctx) => {
    if (
      data.oldPrice !== null &&
      data.oldPrice !== undefined &&
      data.price !== undefined &&
      data.oldPrice <= data.price
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['oldPrice'],
        message: 'Старая цена должна быть выше текущей'
      });
    }
  });

export const archiveProductSchema = z.object({
  active: z.boolean().optional().default(false)
});

export const createOrderSchema = z
  .object({
    items: z
      .array(
        z.object({
          productId: z.string().trim().min(1).max(80),
          qty: z.coerce.number().int().min(1, 'Количество — от 1 до 10 штук').max(10, 'Количество — от 1 до 10 штук')
        })
      )
      .min(1, 'Корзина пуста')
      .max(30, 'Слишком много позиций в заказе'),
    customer: z.object({
      name: z.string().trim().min(2, 'Укажите получателя').max(80),
      email: z.string().trim().toLowerCase().email('Проверьте email').max(120),
      phone: z
        .string()
        .transform(normalizePhone)
        .refine((v) => v.replace(/\D/g, '').length >= 10, { message: 'Проверьте телефон' }),
      city: z
        .string()
        .trim()
        .min(1, 'Укажите город')
        .max(80)
        .refine((v) => Boolean(getCity(v)), { message: ALLOWED_CITIES_TEXT }),
      address: z.string().trim().min(5, 'Укажите адрес, чтобы рассчитать доставку').max(220),
      comment: z.string().trim().max(500).optional().default('')
    }),
    delivery: z.enum(['courier', 'pickup']).default('courier'),
    payment: z.enum(['card', 'sbp', 'on_delivery'], {
      errorMap: () => ({ message: 'Выберите способ оплаты' })
    }),
    deliveryPointId: z.string().trim().max(80).nullable().optional().default(null),
    promo: z
      .string()
      .trim()
      .max(20)
      .nullable()
      .optional()
      .transform((v) => (v ? v.toUpperCase() : null))
      .refine((v) => !v || v === 'KT10', { message: 'Промокод не найден' })
  })
  .superRefine((data, ctx) => {
    // Агрегируем дублирующиеся productId и проверяем лимит 10 шт. на товар
    const totals = new Map();
    for (const item of data.items) {
      totals.set(item.productId, (totals.get(item.productId) || 0) + item.qty);
    }
    for (const [productId, totalQty] of totals) {
      if (totalQty > 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items'],
          message: `Количество товара ${productId} в заказе не может превышать 10 штук (передано ${totalQty})`
        });
      }
    }
  });

export const orderStatusSchema = z.object({
  status: z.enum(['new', 'processing', 'shipped', 'done', 'cancelled'], {
    errorMap: () => ({ message: 'Неизвестный статус' })
  })
});

export const stockPatchSchema = z.object({
  qty: z.coerce
    .number()
    .int('Введите целое число от 0')
    .min(0, 'Введите целое число от 0')
    .max(100000, 'Максимум 100 000 единиц')
});

export const userRolePatchSchema = z.object({
  role: z.enum(ROLES, { errorMap: () => ({ message: 'Неизвестная роль' }) })
});

export const userStatusPatchSchema = z.object({
  status: z.enum(['active', 'blocked'], {
    errorMap: () => ({ message: 'Статус должен быть active или blocked' })
  })
});

export const clientEventSchema = z.object({
  action: z
    .string()
    .trim()
    .max(80)
    .refine((v) => CLIENT_ACTIONS.has(v), { message: 'Неизвестное действие' }),
  meta: z
    .record(z.unknown())
    .optional()
    .default({})
    .refine((v) => JSON.stringify(v).length <= 2048, {
      message: 'Размер метаданных события превышает 2 КБ'
    })
});
