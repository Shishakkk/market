import { Link } from 'react-router-dom';
import { useCart } from '../lib/cart';
import { formatPrice, plural } from '../lib/format';
import { usePageView } from '../lib/usePageView';
import { Icon } from '../components/Icon';
import { QuantityControl } from '../components/QuantityControl';

const FREE_DELIVERY = 5000;

export function CartPage() {
  const cart = useCart();
  usePageView('cart');

  const left = Math.max(FREE_DELIVERY - cart.subtotal, 0);
  const delivery = cart.subtotal >= FREE_DELIVERY ? 0 : 490;

  if (cart.items.length === 0) {
    return (
      <main className="shell section">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link to="/">Главная</Link>
          <Icon name="chevron-right" size={14} />
          <span>Корзина</span>
        </nav>
        <div className="empty-state empty-state--large">
          <span className="empty-icon">
            <Icon name="cart" size={36} />
          </span>
          <h1>В корзине пока пусто</h1>
          <p>Самое время найти технику, которая сделает день удобнее.</p>
          <Link to="/catalog" className="btn btn--primary btn--lg">
            Перейти в каталог <Icon name="arrow-right" size={18} />
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="shell section cart-page">
      <nav className="breadcrumbs" aria-label="Хлебные крошки">
        <Link to="/">Главная</Link>
        <Icon name="chevron-right" size={14} />
        <span>Корзина</span>
      </nav>

      <div className="page-heading">
        <div>
          <span className="eyebrow">Почти ваше</span>
          <h1>
            Корзина{' '}
            <span className="page-heading__count">
              {cart.count} {plural(cart.count, 'товар', 'товара', 'товаров')}
            </span>
          </h1>
        </div>
        <Link to="/catalog" className="link-arrow">
          Продолжить покупки <Icon name="arrow-right" size={17} />
        </Link>
      </div>

      <div className="cart-layout">
        <section className="cart-list" aria-label="Товары в корзине">
          <div className="cart-list__head">
            <span>Товар</span>
            <span>Количество</span>
            <span>Сумма</span>
          </div>
          {cart.items.map((item) => (
            <article key={item.productId} className="cart-row">
              <div className="cart-row__product">
                <Link to={`/product/${item.productId}`} className="cart-row__image">
                  <img src={item.image} alt={item.title} />
                </Link>
                <div>
                  <span className="cart-row__brand">{item.brand}</span>
                  <Link to={`/product/${item.productId}`} className="cart-row__title">
                    {item.title}
                  </Link>
                  <span className="cart-row__stock">
                    <Icon name="check" size={13} /> В наличии
                  </span>
                </div>
              </div>
              <div className="cart-row__qty">
                <QuantityControl
                  value={item.qty}
                  max={Math.min(item.stock, 10)}
                  onChange={(value) => cart.setQty(item.productId, value)}
                />
              </div>
              <div className="cart-row__sum">
                <strong>{formatPrice(item.price * item.qty)}</strong>
                <span>{formatPrice(item.price)} / шт.</span>
              </div>
              <button
                type="button"
                className="cart-row__remove"
                onClick={() => cart.remove(item.productId)}
                aria-label={`Удалить ${item.title}`}
              >
                <Icon name="trash" size={18} />
              </button>
            </article>
          ))}
          <button type="button" className="cart-list__clear" onClick={cart.clear}>
            <Icon name="trash" size={15} /> Очистить корзину
          </button>
        </section>

        <aside className="cart-summary">
          <h2>Ваш заказ</h2>
          <div className="summary-row">
            <span>
              {cart.count} {plural(cart.count, 'товар', 'товара', 'товаров')}
            </span>
            <span>{formatPrice(cart.subtotal)}</span>
          </div>
          <div className="summary-row">
            <span>Доставка</span>
            <span>{delivery === 0 ? 'Бесплатно' : formatPrice(delivery)}</span>
          </div>
          <div className="cart-summary__promo">
            <Icon name="sparkles" size={18} />
            <span>
              Промокод <strong>KT10</strong> даст −10% при оформлении
            </span>
          </div>
          <div className="summary-row summary-row--total">
            <span>Итого</span>
            <span>{formatPrice(cart.subtotal + delivery)}</span>
          </div>
          {left > 0 ? (
            <div className="cart-summary__shipping">
              <Icon name="truck" size={18} />
              <span>
                Добавьте ещё <strong>{formatPrice(left)}</strong> — и доставка станет бесплатной
              </span>
            </div>
          ) : (
            <div className="cart-summary__shipping is-free">
              <Icon name="truck" size={18} />
              <span>Доставка бесплатно</span>
            </div>
          )}
          <Link to="/checkout" className="btn btn--primary btn--wide btn--lg">
            Перейти к оформлению <Icon name="arrow-right" size={18} />
          </Link>
          <p className="cart-summary__note">
            <Icon name="shield" size={14} /> Безопасная оплата. Данные карты не хранятся.
          </p>
        </aside>
      </div>
    </main>
  );
}
