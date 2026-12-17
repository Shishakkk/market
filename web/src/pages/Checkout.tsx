import { Suspense, lazy, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { DeliveryPointsResponse, DeliveryQuote } from '../types';
import { ApiError, api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useCart } from '../lib/cart';
import { deliveryCost, formatPrice, paymentLabels, plural, promoDiscount } from '../lib/format';
import { usePageView } from '../lib/usePageView';
import { useToast } from '../lib/toast';
import { Icon } from '../components/Icon';
import { ProtectedRoute } from '../components/ProtectedRoute';

// Leaflet грузится только на странице оформления, чтобы не утяжелять главную и каталог.
const DeliveryMap = lazy(() =>
  import('../components/DeliveryMap').then((module) => ({ default: module.DeliveryMap }))
);

function CheckoutContent() {
  const { user } = useAuth();
  const cart = useCart();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({
    name: user?.name ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    city: user?.city ?? '',
    address: user?.address ?? '',
    comment: ''
  });
  const [deliveryData, setDeliveryData] = useState<DeliveryPointsResponse | null>(null);
  const [delivery, setDelivery] = useState<'courier' | 'pickup'>('courier');
  const [payment, setPayment] = useState<'card' | 'sbp' | 'on_delivery'>('card');
  const [quote, setQuote] = useState<DeliveryQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [manualPoint, setManualPoint] = useState(false);
  const [promoInput, setPromoInput] = useState('');
  const [promo, setPromo] = useState('');
  const [promoError, setPromoError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [agree, setAgree] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  usePageView('checkout');

  useEffect(() => {
    if (cart.items.length > 0) {
      api.track('checkout.start', { items: cart.count, subtotal: cart.subtotal });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .deliveryPoints()
      .then((data) => {
        if (cancelled) return;
        setDeliveryData(data);
        setForm((current) => {
          const supported = data.cities.some((city) => city.name === current.city);
          return supported ? current : { ...current, city: data.cities[0]?.name ?? 'Красноярск' };
        });
      })
      .catch(() => {
        if (!cancelled) toast.error('Не удалось загрузить карту доставки');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const itemKey = cart.items.map((item) => `${item.productId}:${item.qty}`).join(',');

  useEffect(() => {
    if (!deliveryData || cart.items.length === 0) return;
    if (!form.city || form.address.trim().length < 5) {
      setQuote(null);
      setQuoteError('');
      setQuoteLoading(false);
      return;
    }
    let cancelled = false;
    setQuoteLoading(true);
    setQuoteError('');
    const timer = window.setTimeout(() => {
      api
        .deliveryEstimate({
          city: form.city,
          address: form.address.trim(),
          items: cart.items.map((item) => ({ productId: item.productId, qty: item.qty })),
          delivery,
          pointId: selectedPointId
        })
        .then((result) => {
          if (cancelled) return;
          setQuote(result.quote);
          const pointStillExists = result.quote.pickupPoints.some(
            (point) => point.id === selectedPointId
          );
          if (!manualPoint || !pointStillExists) {
            setSelectedPointId(result.quote.nearestPointId);
            setManualPoint(false);
          }
          if (!result.quote.available) {
            setQuoteError('Часть товаров закончилась на складе — уменьшите количество');
          }
        })
        .catch((error) => {
          if (cancelled) return;
          setQuote(null);
          const message =
            error instanceof ApiError ? error.message : 'Не удалось рассчитать доставку';
          setQuoteError(message);
          if (error instanceof ApiError && error.fields?.city) {
            setErrors((current) => ({ ...current, city: error.fields!.city }));
          }
        })
        .finally(() => {
          if (!cancelled) setQuoteLoading(false);
        });
    }, 420);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    deliveryData,
    form.city,
    form.address,
    delivery,
    selectedPointId,
    manualPoint,
    itemKey,
    cart.items
  ]);

  const discount = useMemo(() => promoDiscount(cart.subtotal, promo), [cart.subtotal, promo]);
  const shipping =
    delivery === 'pickup' ? 0 : quote?.deliveryPrice ?? deliveryCost(cart.subtotal, delivery);
  const total = Math.max(cart.subtotal - discount + shipping, 0);

  const mapPoints =
    quote?.pickupPoints ??
    deliveryData?.pickupPoints.filter((point) => point.city === form.city) ??
    [];
  const selectedPoint =
    quote?.pickupPoints.find((point) => point.id === selectedPointId) ??
    quote?.selectedPoint ??
    null;
  const destination =
    quote?.destination ??
    (user?.location && (!user.city || user.city === form.city) ? user.location : null);

  function setField(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: '' }));
  }

  function changeCity(value: string) {
    setForm((current) => ({ ...current, city: value }));
    setErrors((current) => ({ ...current, city: '' }));
    setSelectedPointId(null);
    setManualPoint(false);
    setQuote(null);
  }

  function choosePoint(id: string) {
    setSelectedPointId(id);
    setManualPoint(true);
    setErrors((current) => ({ ...current, deliveryPointId: '' }));
  }

  function choosePickup() {
    setDelivery('pickup');
    if (quote?.nearestPointId) setSelectedPointId(quote.nearestPointId);
    setManualPoint(false);
  }

  function applyPromo() {
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      setPromoError('Введите промокод');
      return;
    }
    if (code !== 'KT10') {
      setPromoError('Такого промокода нет. Попробуйте KT10');
      return;
    }
    setPromo(code);
    setPromoError('');
    toast.success('Промокод применён: −10%');
  }

  function validate() {
    const next: Record<string, string> = {};
    if (form.name.trim().length < 2) next.name = 'Укажите имя получателя';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email)) next.email = 'Проверьте email';
    if (form.phone.replace(/\D/g, '').length < 10) next.phone = 'Проверьте телефон';
    if (!form.city.trim()) next.city = 'Укажите город';
    if (form.address.trim().length < 5) next.address = 'Укажите улицу, дом и квартиру';
    if (delivery === 'pickup' && !selectedPointId) {
      next.deliveryPointId = 'Выберите пункт выдачи';
    }
    if (!quote) next.delivery = 'Дождитесь расчёта доставки';
    if (!agree) next.agree = 'Подтвердите согласие с условиями';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    if (cart.items.length === 0) {
      toast.error('Корзина пуста');
      return;
    }
    if (!validate()) {
      toast.error('Проверьте выделенные поля');
      return;
    }
    if (!quote?.available) {
      toast.error('Товара не хватает на складе');
      return;
    }
    setSubmitting(true);
    try {
      const result = await api.createOrder({
        items: cart.items.map((item) => ({ productId: item.productId, qty: item.qty })),
        customer: {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          city: form.city.trim(),
          address: form.address.trim(),
          comment: form.comment.trim()
        },
        delivery,
        payment,
        promo,
        deliveryPointId: delivery === 'pickup' ? selectedPointId : null
      });
      api.track('checkout.success', { orderId: result.order.id, total: result.order.total });
      cart.clear();
      toast.success(`Заказ ${result.order.number} оформлен`);
      navigate(`/orders?new=${encodeURIComponent(result.order.number)}`);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.fields) setErrors(error.fields);
        toast.error(error.message);
      } else {
        toast.error('Не удалось оформить заказ. Попробуйте ещё раз');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (cart.items.length === 0) {
    return (
      <main className="shell section">
        <div className="empty-state empty-state--large">
          <span className="empty-icon">
            <Icon name="cart" size={34} />
          </span>
          <h1>Корзина пуста</h1>
          <p>Добавьте товары — и мы подготовим заказ.</p>
          <Link to="/catalog" className="btn btn--primary">
            В каталог
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="shell section checkout-page">
      <nav className="breadcrumbs" aria-label="Хлебные крошки">
        <Link to="/">Главная</Link>
        <Icon name="chevron-right" size={14} />
        <Link to="/cart">Корзина</Link>
        <Icon name="chevron-right" size={14} />
        <span>Оформление</span>
      </nav>

      <div className="checkout-head">
        <div>
          <span className="eyebrow">Остался один шаг</span>
          <h1>Оформление заказа</h1>
        </div>
        <div className="checkout-steps" aria-label="Этапы оформления">
          <span className="is-done">
            <Icon name="check" size={13} /> Корзина
          </span>
          <span className="is-active">2</span>
          <span>Доставка и оплата</span>
        </div>
      </div>

      <form className="checkout-layout" onSubmit={submit} noValidate>
        <div className="checkout-form">
          <section className="form-card">
            <div className="form-card__head">
              <span className="form-card__num">01</span>
              <div>
                <h2>Получатель</h2>
                <p>Кому и куда доставить заказ</p>
              </div>
            </div>
            <div className="form-grid">
              <label className={`field field--full ${errors.name ? 'has-error' : ''}`}>
                <span>Имя и фамилия</span>
                <input
                  value={form.name}
                  onChange={(event) => setField('name', event.target.value)}
                  placeholder="Анна Лебедева"
                  autoComplete="name"
                />
                {errors.name && <em>{errors.name}</em>}
              </label>
              <label className={`field ${errors.email ? 'has-error' : ''}`}>
                <span>Email</span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => setField('email', event.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
                {errors.email && <em>{errors.email}</em>}
              </label>
              <label className={`field ${errors.phone ? 'has-error' : ''}`}>
                <span>Телефон</span>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(event) => setField('phone', event.target.value)}
                  placeholder="+7 999 000-00-00"
                  autoComplete="tel"
                />
                {errors.phone && <em>{errors.phone}</em>}
              </label>
            </div>
          </section>

          <section className="form-card form-card--delivery">
            <div className="form-card__head">
              <span className="form-card__num">02</span>
              <div>
                <h2>Доставка</h2>
                <p>Склады, пункты выдачи и точный срок по адресу</p>
              </div>
            </div>
            <div className="option-grid">
              <label className={`option-card ${delivery === 'courier' ? 'is-active' : ''}`}>
                <input
                  type="radio"
                  name="delivery"
                  checked={delivery === 'courier'}
                  onChange={() => setDelivery('courier')}
                />
                <span className="option-card__icon">
                  <Icon name="truck" size={22} />
                </span>
                <span className="option-card__body">
                  <strong>Курьером</strong>
                  <small>{quote?.courier.etaLabel ?? 'Рассчитаем по адресу'}</small>
                </span>
                <span className="option-card__price">
                  {shipping === 0 ? 'Бесплатно' : formatPrice(shipping)}
                </span>
              </label>
              <label className={`option-card ${delivery === 'pickup' ? 'is-active' : ''}`}>
                <input
                  type="radio"
                  name="delivery"
                  checked={delivery === 'pickup'}
                  onChange={choosePickup}
                />
                <span className="option-card__icon">
                  <Icon name="pin" size={22} />
                </span>
                <span className="option-card__body">
                  <strong>Самовывоз</strong>
                  <small>
                    {quote?.pickup
                      ? `Готов через ${quote.pickup.readyMinutes} мин`
                      : 'Выберите ближайший ПВЗ'}
                  </small>
                </span>
                <span className="option-card__price">Бесплатно</span>
              </label>
            </div>
            <div className="form-grid">
              <label className={`field ${errors.city ? 'has-error' : ''}`}>
                <span>Город получения</span>
                <select
                  value={form.city}
                  onChange={(event) => changeCity(event.target.value)}
                  disabled={!deliveryData}
                >
                  {!deliveryData && <option value="">Загружаем города…</option>}
                  {deliveryData?.cities.map((city) => (
                    <option key={city.id} value={city.name}>
                      {city.name}
                    </option>
                  ))}
                </select>
                {errors.city && <em>{errors.city}</em>}
              </label>
              <label className={`field ${errors.address ? 'has-error' : ''}`}>
                <span>{delivery === 'pickup' ? 'Ваш адрес' : 'Адрес доставки'}</span>
                <input
                  value={form.address}
                  onChange={(event) => setField('address', event.target.value)}
                  placeholder="Улица, дом, квартира"
                  autoComplete="street-address"
                />
                {errors.address && <em>{errors.address}</em>}
                <small className="field__hint">
                  {delivery === 'pickup'
                    ? 'От него посчитаем ближайший пункт и время в пути'
                    : 'Покажем ближайший ПВЗ и рассчитаем время курьера'}
                </small>
              </label>
            </div>
            {errors.deliveryPointId && <em className="field-error">{errors.deliveryPointId}</em>}

            <div className="delivery-calculator">
              <div className="delivery-calculator__map">
                <Suspense fallback={<div className="delivery-map__loading">Загружаем карту…</div>}>
                  <DeliveryMap
                    city={form.city}
                    points={mapPoints}
                    userLocation={destination}
                    selectedPointId={selectedPointId}
                    onSelectPoint={choosePoint}
                  />
                </Suspense>
              </div>

              <div className="delivery-calculator__side" aria-live="polite">
                {quoteLoading && (
                  <div className="delivery-calculator__loading">
                    <span className="spinner"></span>
                    Считаем расстояние и срок…
                  </div>
                )}

                {!quoteLoading && !quote && (
                  <div className="delivery-placeholder">
                    <span className="delivery-placeholder__icon">
                      <Icon name="pin" size={22} />
                    </span>
                    <strong>Укажите адрес — покажем карту</strong>
                    <p>
                      На условной карте отмечены пункты выдачи, склады и ваш дом. Ближайший ПВЗ
                      подсветится автоматически.
                    </p>
                  </div>
                )}

                {quote && (
                  <>
                    <div className={`delivery-eta ${delivery === 'pickup' ? 'is-pickup' : ''}`}>
                      <span className="delivery-eta__icon">
                        <Icon name={delivery === 'pickup' ? 'pin' : 'truck'} size={21} />
                      </span>
                      <div>
                        <span className="delivery-eta__label">
                          {delivery === 'pickup' ? 'Будет готово в ПВЗ' : 'Курьер привезёт'}
                        </span>
                        <strong>{delivery === 'pickup' ? quote.pickup?.etaLabel : quote.courier.etaLabel}</strong>
                        <small>
                          {delivery === 'pickup'
                            ? `${quote.pickup?.distanceKm ?? 0} км от вас · ${quote.pickup?.travelLabel ?? ''}`
                            : `${quote.courier.distanceKm} км от склада · ${quote.courier.etaMinutes} мин в пути`}
                        </small>
                      </div>
                      <span className="delivery-eta__badge">
                        {delivery === 'pickup' ? '0 ₽' : quote.courier.price === 0 ? '0 ₽' : formatPrice(quote.courier.price)}
                      </span>
                    </div>

                    {selectedPoint && (
                      <div className={`nearest-pickup ${delivery === 'pickup' ? 'is-selected' : ''}`}>
                        <div className="nearest-pickup__top">
                          <span className="nearest-pickup__badge">
                            <Icon name="pin" size={13} />
                            {selectedPoint.isNearest ? 'Ближайший пункт' : 'Выбранный пункт'}
                          </span>
                          <span className="nearest-pickup__distance">
                            {selectedPoint.distanceKm} км · {selectedPoint.travelLabel}
                          </span>
                        </div>
                        <strong>{selectedPoint.name}</strong>
                        <p>{selectedPoint.address}</p>
                        <div className="nearest-pickup__meta">
                          <span>
                            <Icon name="clock" size={13} /> {selectedPoint.hours}
                          </span>
                          <span>
                            <Icon name="package" size={13} /> готов {selectedPoint.etaLabel}
                          </span>
                        </div>
                        {delivery === 'courier' && (
                          <button type="button" className="nearest-pickup__switch" onClick={choosePickup}>
                            Забрать в этом пункте <Icon name="arrow-right" size={14} />
                          </button>
                        )}
                      </div>
                    )}

                    {delivery === 'pickup' && (
                      <div className="pickup-picker">
                        <div className="pickup-picker__head">
                          <strong>Пункты выдачи в городе</strong>
                          <span>{quote.pickupPoints.length} адресов</span>
                        </div>
                        <div className="pickup-picker__list">
                          {quote.pickupPoints.map((point) => (
                            <label
                              key={point.id}
                              className={`pickup-option ${selectedPointId === point.id ? 'is-active' : ''}`}
                            >
                              <input
                                type="radio"
                                name="pickupPoint"
                                checked={selectedPointId === point.id}
                                onChange={() => choosePoint(point.id)}
                              />
                              <span className="pickup-option__mark">
                                <Icon name="pin" size={16} />
                              </span>
                              <span className="pickup-option__body">
                                <span className="pickup-option__title">
                                  <strong>{point.name}</strong>
                                  {point.isNearest && <i>ближайший</i>}
                                </span>
                                <small>{point.address}</small>
                                <small>
                                  {point.distanceKm} км · {point.travelLabel} · готов {point.etaLabel}
                                </small>
                              </span>
                              <span className="pickup-option__check">
                                <Icon name="check" size={12} />
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {quoteError && (
                  <div className="delivery-calculator__error">
                    <Icon name="alert" size={17} />
                    <span>{quoteError}</span>
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="form-card">
            <div className="form-card__head">
              <span className="form-card__num">03</span>
              <div>
                <h2>Оплата</h2>
                <p>Данные карты защищены</p>
              </div>
            </div>
            <div className="payment-grid">
              {(Object.keys(paymentLabels) as (keyof typeof paymentLabels)[]).map((method) => (
                <label key={method} className={`payment-card ${payment === method ? 'is-active' : ''}`}>
                  <input
                    type="radio"
                    name="payment"
                    checked={payment === method}
                    onChange={() => setPayment(method)}
                  />
                  <span className="payment-card__mark">
                    <Icon
                      name={method === 'card' ? 'lock' : method === 'sbp' ? 'bolt' : 'package'}
                      size={19}
                    />
                  </span>
                  <span>
                    <strong>{paymentLabels[method]}</strong>
                    <small>
                      {method === 'card'
                        ? 'Visa, Mastercard, МИР'
                        : method === 'sbp'
                          ? 'Через приложение банка'
                          : 'Наличными или картой'}
                    </small>
                  </span>
                </label>
              ))}
            </div>
            <label className="field">
              <span>Комментарий к заказу</span>
              <textarea
                value={form.comment}
                onChange={(event) => setField('comment', event.target.value)}
                placeholder="Например, позвонить за час до доставки"
                rows={2}
              />
            </label>
          </section>

          <label className={`agree ${errors.agree ? 'has-error' : ''}`}>
            <input
              type="checkbox"
              checked={agree}
              onChange={(event) => {
                setAgree(event.target.checked);
                setErrors((current) => ({ ...current, agree: '' }));
              }}
            />
            <span className="check__box">
              <Icon name="check" size={12} />
            </span>
            <span>
              Согласен с <a href="#contacts">условиями обработки данных</a> и правилами магазина
            </span>
          </label>
          {errors.agree && <em className="agree__error">{errors.agree}</em>}
        </div>

        <aside className="checkout-summary">
          <div className="checkout-summary__head">
            <h2>Ваш заказ</h2>
            <span>
              {cart.count} {plural(cart.count, 'товар', 'товара', 'товаров')}
            </span>
          </div>
          <ul className="checkout-summary__items">
            {cart.items.map((item) => {
              const stockLine = quote?.stock.items.find(
                (stockItem) => stockItem.productId === item.productId
              );
              return (
                <li key={item.productId}>
                  <span className="checkout-summary__thumb">
                    <img src={item.image} alt="" />
                    <span>{item.qty}</span>
                  </span>
                  <span className="checkout-summary__name">
                    {item.title}
                    <small className={stockLine && !stockLine.enough ? 'is-short' : ''}>
                      {stockLine
                        ? `На складах: ${stockLine.available} шт.`
                        : `На складах: ${item.stock} шт.`}
                    </small>
                  </span>
                  <strong>{formatPrice(item.price * item.qty)}</strong>
                </li>
              );
            })}
          </ul>

          <div className="checkout-promo">
            <div className={`promo__field ${promoError ? 'has-error' : ''}`}>
              <Icon name="sparkles" size={17} />
              <input
                value={promoInput}
                onChange={(event) => {
                  setPromoInput(event.target.value.toUpperCase());
                  setPromoError('');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    applyPromo();
                  }
                }}
                placeholder="Промокод"
                aria-label="Промокод"
                disabled={Boolean(promo)}
              />
              {promo ? (
                <button type="button" onClick={() => { setPromo(''); setPromoInput(''); }}>
                  Убрать
                </button>
              ) : (
                <button type="button" onClick={applyPromo}>
                  Применить
                </button>
              )}
            </div>
            {promoError && <span className="promo__error">{promoError}</span>}
            {promo && <span className="promo__success">Промокод {promo} применён: −10%</span>}
          </div>

          <div className="summary-row">
            <span>Товары</span>
            <span>{formatPrice(cart.subtotal)}</span>
          </div>
          {discount > 0 && (
            <div className="summary-row summary-row--discount">
              <span>Скидка</span>
              <span>−{formatPrice(discount)}</span>
            </div>
          )}
          <div className="summary-row">
            <span>Доставка</span>
            <span>{shipping === 0 ? 'Бесплатно' : formatPrice(shipping)}</span>
          </div>
          <div className="summary-row summary-row--total">
            <span>Итого</span>
            <span>{formatPrice(total)}</span>
          </div>

          <div className="checkout-summary__eta">
            <span className="checkout-summary__eta-icon">
              <Icon name={delivery === 'pickup' ? 'pin' : 'truck'} size={19} />
            </span>
            <span>
              <strong>
                {quote
                  ? delivery === 'pickup'
                    ? quote.pickup?.etaLabel
                    : quote.courier.etaLabel
                  : 'Срок появится после адреса'}
              </strong>
              <small>
                {quote
                  ? delivery === 'pickup'
                    ? `${selectedPoint?.name ?? 'Пункт выдачи'} · ${selectedPoint?.distanceKm ?? 0} км`
                    : `${quote.courier.distanceKm} км · ${quote.fulfillment.warehouseCount} склад(а)`
                  : 'Укажите город и адрес на шаге доставки'}
              </small>
            </span>
          </div>

          <button
            type="submit"
            className="btn btn--primary btn--wide btn--lg"
            disabled={submitting || quoteLoading || !quote || !quote.available}
          >
            {submitting ? (
              'Оформляем…'
            ) : quoteLoading ? (
              'Считаем доставку…'
            ) : (
              <>
                Подтвердить заказ <Icon name="arrow-right" size={18} />
              </>
            )}
          </button>
          {errors.delivery && <em className="checkout-summary__error">{errors.delivery}</em>}
          <p className="checkout-summary__secure">
            <Icon name="shield" size={15} /> Оплата защищена. Мы не храним данные карт.
          </p>
        </aside>
      </form>
    </main>
  );
}

export function Checkout() {
  return (
    <ProtectedRoute>
      <CheckoutContent />
    </ProtectedRoute>
  );
}
