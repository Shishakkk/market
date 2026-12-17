import type { OrderStatus, Role } from '../types';

const priceFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 0
});

export function formatPrice(value: number) {
  return priceFormatter.format(value).replace(/\u00a0/g, ' ');
}

export function formatDate(value: string, withTime = false) {
  const date = new Date(value);
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {})
  }).format(date);
}

export function formatShortDate(value: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit'
  }).format(new Date(value));
}

export function discountPercent(price: number, oldPrice?: number | null) {
  if (!oldPrice || oldPrice <= price) return null;
  return Math.round((1 - price / oldPrice) * 100);
}

export function plural(count: number, one: string, few: string, many: string) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export const orderStatusLabels: Record<OrderStatus, string> = {
  new: 'Новый',
  processing: 'Собирается',
  shipped: 'В доставке',
  done: 'Получен',
  cancelled: 'Отменён'
};

export const roleLabels: Record<Role, string> = {
  customer: 'Покупатель',
  manager: 'Менеджер',
  admin: 'Администратор'
};

export const paymentLabels = {
  card: 'Банковская карта',
  sbp: 'СБП',
  on_delivery: 'При получении'
};

export const deliveryLabels = {
  courier: 'Курьером',
  pickup: 'Самовывоз'
};

export function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function promoDiscount(subtotal: number, promo: string) {
  return promo.trim().toUpperCase() === 'KT10' ? Math.round(subtotal * 0.1) : 0;
}

export function deliveryCost(subtotal: number, delivery: 'courier' | 'pickup') {
  if (delivery === 'pickup' || subtotal >= 5000) return 0;
  return 490;
}
