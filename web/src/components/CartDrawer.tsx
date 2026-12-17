import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../lib/cart';
import { formatPrice, plural } from '../lib/format';
import { Icon } from './Icon';
import { QuantityControl } from './QuantityControl';

const FREE_DELIVERY = 5000;

export function CartDrawer() {
  const cart = useCart();

  useEffect(() => {
    if (!cart.isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cart.closeCart();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [cart.isOpen, cart.closeCart]);

  if (!cart.isOpen) return null;

  const left = Math.max(FREE_DELIVERY - cart.subtotal, 0);
  const progress = Math.min((cart.subtotal / FREE_DELIVERY) * 100, 100);

  return (
    <div className="drawer-layer" role="presentation">
      <button
        type="button"
        className="drawer-layer__backdrop"
        onClick={cart.closeCart}
        aria-label="Закрыть корзину"
      />
      <aside className="cart-drawer" role="dialog" aria-modal="true" aria-label="Корзина">
        <div className="cart-drawer__head">
          <div>
            <span className="eyebrow">Ваш заказ</span>
            <h2>
              Корзина{' '}
              <span className="cart-drawer__count">
                {cart.count} {plural(cart.count, 'товар', 'товара', 'товаров')}
              </span>
            </h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={cart.closeCart}
            aria-label="Закрыть корзину"
          >
            <Icon name="close" size={22} />
          </button>
        </div>

        {cart.items.length === 0 ? (
          <div className="cart-drawer__empty">
            <span className="empty-icon">
              <Icon name="cart" size={34} />
            </span>
            <h3>Пока здесь пусто</h3>
            <p>Добавьте технику, которая давно в вишлисте.</p>
            <Link to="/catalog" className="btn btn--primary" onClick={cart.closeCart}>
              Перейти в каталог
            </Link>
          </div>
        ) : (
          <>
            <div className="cart-drawer__shipping">
              <div className="cart-drawer__shipping-text">
                {left > 0 ? (
                  <>
                    До бесплатной доставки <strong>{formatPrice(left)}</strong>
                  </>
                ) : (
                  <>
                    <Icon name="truck" size={17} /> Доставка бесплатно
                  </>
                )}
              </div>
              <div className="progress">
                <span style={{ width: `${progress}%` }} />
              </div>
            </div>

            <ul className="cart-drawer__items">
              {cart.items.map((item) => (
                <li key={item.productId} className="cart-line">
                  <Link
                    to={`/product/${item.productId}`}
                    className="cart-line__image"
                    onClick={cart.closeCart}
                  >
                    <img src={item.image} alt={item.title} />
                  </Link>
                  <div className="cart-line__body">
                    <span className="cart-line__brand">{item.brand}</span>
                    <Link
                      to={`/product/${item.productId}`}
                      className="cart-line__title"
                      onClick={cart.closeCart}
                    >
                      {item.title}
                    </Link>
                    <div className="cart-line__controls">
                      <QuantityControl
                        value={item.qty}
                        max={Math.min(item.stock, 10)}
                        compact
                        onChange={(value) => cart.setQty(item.productId, value)}
                      />
                      <span className="cart-line__price">{formatPrice(item.price * item.qty)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="cart-line__remove"
                    onClick={() => cart.remove(item.productId)}
                    aria-label={`Удалить ${item.title}`}
                  >
                    <Icon name="trash" size={17} />
                  </button>
                </li>
              ))}
            </ul>

            <div className="cart-drawer__footer">
              <div className="summary-row">
                <span>Товары</span>
                <span>{formatPrice(cart.subtotal)}</span>
              </div>
              <div className="summary-row summary-row--muted">
                <span>Доставка</span>
                <span>{cart.subtotal >= FREE_DELIVERY ? 'Бесплатно' : 'Рассчитаем при оформлении'}</span>
              </div>
              <div className="summary-row summary-row--total">
                <span>Итого</span>
                <span>{formatPrice(cart.subtotal)}</span>
              </div>
              <Link to="/checkout" className="btn btn--primary btn--wide" onClick={cart.closeCart}>
                Оформить заказ <Icon name="arrow-right" size={18} />
              </Link>
              <button type="button" className="cart-drawer__continue" onClick={cart.closeCart}>
                Продолжить покупки
              </button>
              <p className="cart-drawer__note">
                <Icon name="shield" size={14} /> Безопасная оплата и возврат в течение 30 дней
              </p>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
