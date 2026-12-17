import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Order, OrderStatus } from '../types';
import { api } from '../lib/api';
import {
  deliveryLabels,
  formatDate,
  formatPrice,
  orderStatusLabels,
  paymentLabels
} from '../lib/format';
import { usePageView } from '../lib/usePageView';
import { Icon } from '../components/Icon';
import { ProtectedRoute } from '../components/ProtectedRoute';

const filters: { id: OrderStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'new', label: 'Новые' },
  { id: 'processing', label: 'Собираются' },
  { id: 'shipped', label: 'В доставке' },
  { id: 'done', label: 'Получены' },
  { id: 'cancelled', label: 'Отменены' }
];

const flow: OrderStatus[] = ['new', 'processing', 'shipped', 'done'];

function OrdersContent() {
  const [params] = useSearchParams();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<OrderStatus | 'all'>('all');
  const newNumber = params.get('new');
  usePageView('orders');

  useEffect(() => {
    api
      .orders()
      .then((result) => setOrders(result.items))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(
    () => (filter === 'all' ? orders : orders.filter((order) => order.status === filter)),
    [orders, filter]
  );

  const successOrder = newNumber ? orders.find((order) => order.number === newNumber) : null;

  return (
    <main className="shell section orders-page">
      <nav className="breadcrumbs" aria-label="Хлебные крошки">
        <Link to="/">Главная</Link>
        <Icon name="chevron-right" size={14} />
        <Link to="/account">Кабинет</Link>
        <Icon name="chevron-right" size={14} />
        <span>Заказы</span>
      </nav>

      {newNumber && (
        <section className="order-success" aria-live="polite">
          <span className="order-success__icon">
            <Icon name="check" size={26} />
          </span>
          <div>
            <h2>Заказ {newNumber} оформлен!</h2>
            <p>
              Мы уже собираем его на складе. Статус и детали доступны ниже, а уведомления придут на
              email.
              {successOrder ? ` Сумма заказа — ${formatPrice(successOrder.total)}.` : ''}
            </p>
          </div>
          <Link to="/catalog" className="btn btn--outline btn--sm">
            Продолжить покупки
          </Link>
        </section>
      )}

      <div className="page-heading">
        <div>
          <span className="eyebrow">История покупок</span>
          <h1>Мои заказы</h1>
        </div>
        <Link to="/catalog" className="link-arrow">
          В каталог <Icon name="arrow-right" size={17} />
        </Link>
      </div>

      <div className="filter-tabs orders-tabs" role="tablist" aria-label="Фильтр заказов">
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            className={filter === item.id ? 'is-active' : ''}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
            <span className="filter-tabs__count">
              {item.id === 'all'
                ? orders.length
                : orders.filter((order) => order.status === item.id).length}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="account-empty">
          <span className="page-loader__spinner" /> Загружаем заказы…
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <span className="empty-icon">
            <Icon name="receipt" size={30} />
          </span>
          <h2>{orders.length ? 'В этой категории пусто' : 'Заказов пока нет'}</h2>
          <p>
            {orders.length
              ? 'Попробуйте выбрать другой статус.'
              : 'Самое время найти что-то, что сделает день удобнее.'}
          </p>
          <Link to="/catalog" className="btn btn--primary">
            Перейти в каталог
          </Link>
        </div>
      ) : (
        <div className="order-list">
          {filtered.map((order) => {
            const currentIndex = flow.indexOf(order.status);
            return (
              <article
                key={order.id}
                className={`order-card ${order.number === newNumber ? 'is-highlighted' : ''}`}
              >
                <div className="order-card__head">
                  <div className="order-card__id">
                    <span className="order-card__label">Заказ</span>
                    <strong>{order.number}</strong>
                    <span className="order-card__date">{formatDate(order.createdAt, true)}</span>
                  </div>
                  <span className={`order-status order-status--${order.status}`}>
                    {orderStatusLabels[order.status]}
                  </span>
                  <div className="order-card__total">
                    <span className="order-card__label">Сумма</span>
                    <strong>{formatPrice(order.total)}</strong>
                  </div>
                </div>

                {order.status === 'cancelled' ? (
                  <div className="order-cancelled">
                    <Icon name="close" size={16} /> Заказ отменён. Если списались деньги — вернём в
                    течение 3 дней.
                  </div>
                ) : (
                  <div className="order-progress" aria-label="Статус заказа">
                    {flow.map((status, index) => (
                      <div
                        key={status}
                        className={`order-progress__step ${
                          index <= currentIndex ? 'is-done' : ''
                        } ${index === currentIndex ? 'is-current' : ''}`}
                      >
                        <span className="order-progress__dot">
                          {index < currentIndex ? <Icon name="check" size={12} /> : index + 1}
                        </span>
                        <span>{orderStatusLabels[status]}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="order-card__body">
                  <div className="order-items">
                    {order.items.map((item) => (
                      <div key={item.productId} className="order-item">
                        <Link to={`/product/${item.productId}`} className="order-item__image">
                          <img src={item.image} alt={item.title} />
                        </Link>
                        <div>
                          <span>{item.brand}</span>
                          <Link to={`/product/${item.productId}`}>{item.title}</Link>
                          <small>
                            {item.qty} × {formatPrice(item.price)}
                          </small>
                        </div>
                        <strong>{formatPrice(item.price * item.qty)}</strong>
                      </div>
                    ))}
                  </div>

                  <div className="order-info">
                    <div>
                      <span>Доставка</span>
                      <strong>{deliveryLabels[order.delivery]}</strong>
                      <small>
                        {order.delivery === 'pickup'
                          ? order.deliveryPoint
                            ? `${order.deliveryPoint.name}, ${order.deliveryPoint.address}`
                            : 'Пункт выдачи'
                          : `${order.customer.city}, ${order.customer.address}`}
                      </small>
                      {order.deliveryEstimate?.etaLabel && (
                        <small className="order-info__eta">
                          <Icon name="clock" size={12} /> {order.deliveryEstimate.etaLabel}
                        </small>
                      )}
                    </div>
                    <div>
                      <span>Оплата</span>
                      <strong>{paymentLabels[order.payment]}</strong>
                      <small>{order.promo ? `Промокод ${order.promo}` : 'Без промокода'}</small>
                    </div>
                    <div>
                      <span>Получатель</span>
                      <strong>{order.customer.name}</strong>
                      <small>{order.customer.phone}</small>
                    </div>
                  </div>
                </div>

                <div className="order-card__foot">
                  <div className="order-card__money">
                    <span>Товары: {formatPrice(order.subtotal)}</span>
                    {order.discount > 0 && <span>Скидка: −{formatPrice(order.discount)}</span>}
                    <span>
                      Доставка:{' '}
                      {order.deliveryPrice === 0 ? 'бесплатно' : formatPrice(order.deliveryPrice)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => window.print()}
                  >
                    <Icon name="receipt" size={15} /> Распечатать
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}

export function Orders() {
  return (
    <ProtectedRoute>
      <OrdersContent />
    </ProtectedRoute>
  );
}
