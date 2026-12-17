import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { adminUrl } from '../lib/api';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import {
  formatDate,
  formatPrice,
  initials,
  orderStatusLabels,
  plural,
  roleLabels
} from '../lib/format';
import { usePageView } from '../lib/usePageView';
import { useToast } from '../lib/toast';
import { Icon } from '../components/Icon';
import { ProtectedRoute } from '../components/ProtectedRoute';
import type { Order } from '../types';

function AccountContent() {
  const { user, logout, updateProfile } = useAuth();
  const toast = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: user?.name ?? '',
    phone: user?.phone ?? '',
    city: user?.city ?? '',
    address: user?.address ?? ''
  });
  usePageView('account');

  useEffect(() => {
    api
      .orders()
      .then((result) => setOrders(result.items))
      .catch(() => undefined)
      .finally(() => setLoadingOrders(false));
  }, []);

  if (!user) return null;

  const validOrders = orders.filter((order) => order.status !== 'cancelled');
  const totalSpent = validOrders.reduce((sum, order) => sum + order.total, 0);
  const activeOrders = orders.filter((order) => !['done', 'cancelled'].includes(order.status));

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    if (form.name.trim().length < 2) {
      toast.error('Имя должно быть не короче 2 символов');
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        name: form.name.trim(),
        phone: form.phone.trim(),
        city: form.city.trim(),
        address: form.address.trim()
      });
      toast.success('Профиль обновлён');
      setEditing(false);
    } catch {
      toast.error('Не удалось сохранить профиль');
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    await logout();
    toast.info('Вы вышли из аккаунта');
  }

  return (
    <main className="shell section account-page">
      <nav className="breadcrumbs" aria-label="Хлебные крошки">
        <Link to="/">Главная</Link>
        <Icon name="chevron-right" size={14} />
        <span>Личный кабинет</span>
      </nav>

      <div className="page-heading">
        <div>
          <span className="eyebrow">Личный кабинет</span>
          <h1>Привет, {user.name.split(' ')[0]}.</h1>
        </div>
        <button type="button" className="btn btn--ghost" onClick={handleLogout}>
          <Icon name="logout" size={17} /> Выйти
        </button>
      </div>

      <div className="account-layout">
        <aside className="account-side">
          <div className="account-card">
            <div className="account-card__top">
              <span className="avatar avatar--lg">{initials(user.name)}</span>
              <span className={`role-badge role-badge--${user.role}`}>{roleLabels[user.role]}</span>
            </div>
            <h2>{user.name}</h2>
            <span className="account-card__email">{user.email}</span>
            <div className="account-card__meta">
              <span>
                <Icon name="clock" size={15} /> С нами с {formatDate(user.createdAt)}
              </span>
              {user.city && (
                <span>
                  <Icon name="pin" size={15} /> {user.city}
                </span>
              )}
            </div>
          </div>

          <div className="account-stats">
            <div>
              <strong>{orders.length}</strong>
              <span>{plural(orders.length, 'заказ', 'заказа', 'заказов')}</span>
            </div>
            <div>
              <strong>{formatPrice(totalSpent)}</strong>
              <span>потрачено</span>
            </div>
          </div>

          <nav className="account-nav" aria-label="Разделы кабинета">
            <a href="#profile" className="is-active">
              <Icon name="user" size={18} /> Профиль
            </a>
            <a href="#orders">
              <Icon name="receipt" size={18} /> Заказы
              {activeOrders.length > 0 && <span className="pill">{activeOrders.length}</span>}
            </a>
            <button type="button" onClick={handleLogout}>
              <Icon name="logout" size={18} /> Выйти
            </button>
          </nav>

          {(user.role === 'admin' || user.role === 'manager') && (
            <div className="account-admin">
              <span className="account-admin__icon">
                <Icon name="chart" size={22} />
              </span>
              <div>
                <strong>Управление магазином</strong>
                <p>Заказы, товары и журнал действий — в Angular-панели.</p>
              </div>
              <a href={adminUrl()} className="btn btn--dark btn--sm">
                Открыть <Icon name="arrow-up-right" size={15} />
              </a>
            </div>
          )}
        </aside>

        <div className="account-main">
          <section className="account-section" id="profile">
            <div className="account-section__head">
              <div>
                <h2>Профиль</h2>
                <p>Контактные данные для доставки и уведомлений</p>
              </div>
              {!editing && (
                <button type="button" className="btn btn--outline btn--sm" onClick={() => setEditing(true)}>
                  <Icon name="settings" size={15} /> Изменить
                </button>
              )}
            </div>

            {editing ? (
              <form className="profile-form" onSubmit={saveProfile}>
                <label className="field">
                  <span>Имя и фамилия</span>
                  <input
                    value={form.name}
                    onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  />
                </label>
                <label className="field">
                  <span>Телефон</span>
                  <input
                    value={form.phone}
                    onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
                    placeholder="+7 999 000-00-00"
                  />
                </label>
                <label className="field">
                  <span>Город</span>
                  <input
                    value={form.city}
                    onChange={(event) => setForm((current) => ({ ...current, city: event.target.value }))}
                    placeholder="Москва"
                  />
                </label>
                <label className="field field--full">
                  <span>Адрес доставки</span>
                  <input
                    value={form.address}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, address: event.target.value }))
                    }
                    placeholder="Улица, дом, квартира"
                  />
                </label>
                <div className="profile-form__actions">
                  <button type="submit" className="btn btn--primary" disabled={saving}>
                    {saving ? 'Сохраняем…' : 'Сохранить'}
                  </button>
                  <button type="button" className="btn btn--ghost" onClick={() => setEditing(false)}>
                    Отмена
                  </button>
                </div>
              </form>
            ) : (
              <dl className="profile-data">
                <div>
                  <dt>Email</dt>
                  <dd>{user.email}</dd>
                </div>
                <div>
                  <dt>Телефон</dt>
                  <dd>{user.phone || 'Не указан'}</dd>
                </div>
                <div>
                  <dt>Город</dt>
                  <dd>{user.city || 'Не указан'}</dd>
                </div>
                <div>
                  <dt>Адрес доставки</dt>
                  <dd>{user.address || 'Не указан'}</dd>
                </div>
                <div>
                  <dt>Роль</dt>
                  <dd>
                    <span className={`role-badge role-badge--${user.role}`}>{roleLabels[user.role]}</span>
                  </dd>
                </div>
              </dl>
            )}
          </section>

          <section className="account-section" id="orders">
            <div className="account-section__head">
              <div>
                <h2>Последние заказы</h2>
                <p>Статус обновляется, как только заказ меняет этап</p>
              </div>
              <Link to="/orders" className="link-arrow">
                Все заказы <Icon name="arrow-right" size={16} />
              </Link>
            </div>

            {loadingOrders ? (
              <div className="account-empty">
                <span className="page-loader__spinner" /> Загружаем заказы…
              </div>
            ) : orders.length === 0 ? (
              <div className="account-empty">
                <Icon name="receipt" size={28} />
                <p>Здесь появятся ваши заказы.</p>
                <Link to="/catalog" className="btn btn--outline btn--sm">
                  В каталог
                </Link>
              </div>
            ) : (
              <div className="account-orders">
                {orders.slice(0, 3).map((order) => (
                  <Link key={order.id} to={`/orders?new=${order.number}`} className="account-order">
                    <span className={`order-status order-status--${order.status}`}>
                      {orderStatusLabels[order.status]}
                    </span>
                    <span className="account-order__num">{order.number}</span>
                    <span className="account-order__date">{formatDate(order.createdAt)}</span>
                    <span className="account-order__items">
                      {order.items.slice(0, 2).map((item) => (
                        <img key={item.productId} src={item.image} alt="" />
                      ))}
                      {order.items.length > 2 && <span>+{order.items.length - 2}</span>}
                    </span>
                    <strong>{formatPrice(order.total)}</strong>
                    <Icon name="chevron-right" size={17} />
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

export function Account() {
  return (
    <ProtectedRoute>
      <AccountContent />
    </ProtectedRoute>
  );
}
