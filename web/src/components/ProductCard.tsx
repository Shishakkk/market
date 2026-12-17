import { Link } from 'react-router-dom';
import type { CSSProperties } from 'react';
import type { Product } from '../types';
import { discountPercent, formatPrice, plural } from '../lib/format';
import { useCart } from '../lib/cart';
import { useFavorites } from '../lib/favorites';
import { Icon } from './Icon';
import { Rating } from './Rating';

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const cart = useCart();
  const favorites = useFavorites();
  const discount = discountPercent(product.price, product.oldPrice);
  const outOfStock = product.stock <= 0;
  const inCart = cart.isInCart(product.id);

  return (
    <article
      className={`product-card ${outOfStock ? 'product-card--out' : ''}`}
      style={{ '--card-index': index } as CSSProperties}
    >
      <div className="product-card__visual" style={{ background: `${product.color}18` }}>
        <Link
          to={`/product/${product.id}`}
          className="product-card__image-link"
          aria-label={`Открыть ${product.title}`}
        >
          <img
            src={product.image}
            alt={`${product.brand} ${product.title}`}
            loading="eager"
            decoding="async"
            onError={(event) => {
              event.currentTarget.src = '/media/products/placeholder.svg';
            }}
          />
        </Link>
        <div className="product-card__badges">
          {product.badge && <span className="badge badge--accent">{product.badge}</span>}
          {!product.badge && product.isNew && <span className="badge">Новинка</span>}
          {discount && product.badge !== `−${discount}%` ? (
            <span className="badge badge--sale">−{discount}%</span>
          ) : null}
        </div>
        <button
          type="button"
          className={`icon-btn product-card__favorite ${favorites.has(product.id) ? 'is-active' : ''}`}
          onClick={() => favorites.toggle(product.id, product.title)}
          aria-label={favorites.has(product.id) ? 'Убрать из избранного' : 'В избранное'}
          aria-pressed={favorites.has(product.id)}
        >
          <Icon name="heart" size={18} filled={favorites.has(product.id)} />
        </button>
        {outOfStock && <span className="product-card__out">Нет в наличии</span>}
      </div>

      <div className="product-card__body">
        <div className="product-card__meta">
          <span className="product-card__brand">{product.brand}</span>
          <Rating value={product.rating} reviews={product.reviews} compact />
        </div>
        <h3 className="product-card__title">
          <Link to={`/product/${product.id}`}>{product.title}</Link>
        </h3>
        <p className="product-card__short">{product.short}</p>

        <div className="product-card__bottom">
          <div className="product-card__price-block">
            <span className="product-card__price">{formatPrice(product.price)}</span>
            {product.oldPrice ? (
              <span className="product-card__old">{formatPrice(product.oldPrice)}</span>
            ) : null}
            <span className={`product-card__stock ${product.stock <= 5 ? 'is-low' : ''}`}>
              {outOfStock
                ? 'Скоро снова'
                : product.stock <= 5
                  ? `Осталось ${product.stock} ${plural(product.stock, 'шт.', 'шт.', 'шт.')}`
                  : 'В наличии'}
            </span>
          </div>
          <button
            type="button"
            className={`product-card__add ${inCart ? 'is-added' : ''}`}
            onClick={() => cart.add(product)}
            disabled={outOfStock}
            aria-label={inCart ? 'Добавить ещё' : 'Добавить в корзину'}
          >
            <Icon name={inCart ? 'check' : 'plus'} size={20} />
          </button>
        </div>
      </div>
    </article>
  );
}
