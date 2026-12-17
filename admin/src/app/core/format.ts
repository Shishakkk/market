import { OrderStatus, Role } from './models';

const priceFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 0
});

export function formatPrice(value: number): string {
  return priceFormatter.format(value).replace(/\u00a0/g, ' ');
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('ru-RU').format(value);
}

export function formatDate(value: string, withTime = false): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {})
  }).format(new Date(value));
}

export function formatTime(value: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).format(new Date(value));
}

export function relativeTime(value: string): string {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'только что';
  if (minutes < 60) return `${minutes} мин назад`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ч назад`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} дн назад`;
  return formatDate(value);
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

export const levelLabels: Record<string, string> = {
  info: 'Событие',
  warn: 'Внимание',
  security: 'Безопасность',
  error: 'Ошибка'
};

export const paymentLabels: Record<string, string> = {
  card: 'Карта',
  sbp: 'СБП',
  on_delivery: 'При получении'
};

export const nextStatus: Record<OrderStatus, OrderStatus | null> = {
  new: 'processing',
  processing: 'shipped',
  shipped: 'done',
  done: null,
  cancelled: null
};

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
