import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Product } from '../types';
import { api } from '../lib/api';
import { discountPercent, formatPrice, plural } from '../lib/format';
import { useCart } from '../lib/cart';
import { useFavorites } from '../lib/favorites';
import { usePageView } from '../lib/usePageView';
import { PageLoader } from '../components/Loader';
import { Icon } from '../components/Icon';
import { Rating } from '../components/Rating';
import { QuantityControl } from '../components/QuantityControl';
import { ProductCard } from '../components/ProductCard';

type Tab = 'description' | 'specs' | 'delivery';

const tabLabels: Record<Tab, string> = {
  description: 'Описание',
  specs: 'Характеристики',
  delivery: 'Доставка и возврат'
};

export function ProductPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const cart = useCart();
  const favorites = useFavorites();
  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [qty, setQty] = useState(1);
  const [color, setColor] = useState(0);
  const [tab, setTab] = useState<Tab>('description');

  usePageView('product', { productId: id ?? '' });

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    setQty(1);
    setColor(0);
    setTab('description');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    api
      .product(id)
      .then((result) => {
        if (cancelled) return;
        setProduct(result.product);
        setRelated(result.related);
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) return <PageLoader label="Загружаем товар" />;

  if (notFound || !product) {
    return (
      <main className="shell section">
        <div className="empty-state">
          <span className="empty-icon">
            <Icon name="search" size={30} />
          </span>
          <h1>Товар не найден</h1>
          <p>Возможно, он уже разошёлся или ссылка устарела.</p>
          <Link to="/catalog" className="btn btn--primary">
            Вернуться в каталог
          </Link>
        </div>
      </main>
    );
  }

  const discount = discountPercent(product.price, product.oldPrice);
  const outOfStock = product.stock <= 0;
  const maxQty = Math.min(product.stock, 10);
  const liked = favorites.has(product.id);

  function buyNow() {
    if (!product) return;
    cart.add(product, qty);
    cart.closeCart();
    navigate('/checkout');
  }

  return (
    <main className="product-page">
      <div className="shell">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link to="/">Главная</Link>
          <Icon name="chevron-right" size={14} />
          <Link to="/catalog">Каталог</Link>
          <Icon name="chevron-right" size={14} />
          <Link to={`/catalog?category=${product.category}`}>{product.brand}</Link>
          <Icon name="chevron-right" size={14} />
          <span>{product.title}</span>
        </nav>

        <div className="product-layout">
          <div className="product-gallery">
            <div className="product-gallery__main" style={{ background: `${product.color}16` }}>
              <div className="product-gallery__badges">
                {product.badge && <span className="badge badge--accent">{product.badge}</span>}
                {discount && product.badge !== `−${discount}%` ? (
                  <span className="badge badge--sale">−{discount}%</span>
                ) : null}
              </div>
              <button
                type="button"
                className={`icon-btn product-gallery__favorite ${liked ? 'is-active' : ''}`}
                onClick={() => favorites.toggle(product.id, product.title)}
                aria-label={liked ? 'Убрать из избранного' : 'В избранное'}
                aria-pressed={liked}
              >
                <Icon name="heart" size={20} filled={liked} />
              </button>
              <img
                src={product.image}
                alt={`${product.brand} ${product.title}`}
                onError={(event) => {
                  event.currentTarget.src = '/media/products/placeholder.svg';
                }}
              />
              <span className="product-gallery__index">01 / 01</span>
            </div>
            <div className="product-gallery__specs">
              <div>
                <Icon name="shield" size={20} />
                <span>Гарантия 2 года</span>
              </div>
              <div>
                <Icon name="truck" size={20} />
                <span>Доставка завтра</span>
              </div>
              <div>
                <Icon name="rotate" size={20} />
                <span>Возврат 30 дней</span>
              </div>
            </div>
          </div>

          <div className="product-info">
            <div className="product-info__top">
              <span className="product-info__brand">{product.brand}</span>
              <span className={`stock-badge ${outOfStock ? 'stock-badge--out' : ''}`}>
                <span /> {outOfStock ? 'Нет в наличии' : `В наличии · ${product.stock} шт.`}
              </span>
            </div>
            <h1>{product.title}</h1>
            <div className="product-info__rating">
              <Rating value={product.rating} reviews={product.reviews} />
              <span className="product-info__reviews">
                {product.reviews} {plural(product.reviews, 'отзыв', 'отзыва', 'отзывов')}
              </span>
              <span className="product-info__sku">Артикул: {product.id.toUpperCase()}</span>
            </div>
            <p className="product-info__short">{product.short}</p>

            {product.stockByWarehouse && product.stockByWarehouse.length > 0 && (
              <div className="warehouse-stock">
                <span className="warehouse-stock__label">
                  <Icon name="package" size={15} /> На складах
                </span>
                <div className="warehouse-stock__list">
                  {product.stockByWarehouse.map((row) => (
                    <span
                      key={row.warehouseId}
                      className={`warehouse-stock__item ${row.qty > 0 ? 'is-available' : ''}`}
                    >
                      <i />
                      {row.city}
                      <b>{row.qty} шт.</b>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {product.colors.length > 0 && (
              <div className="product-info__option">
                <span>Цвет:</span>
                <div className="swatches">
                  {product.colors.map((value, index) => (
                    <button
                      key={value}
                      type="button"
                      className={`swatch ${color === index ? 'is-active' : ''}`}
                      style={{ background: value }}
                      onClick={() => setColor(index)}
                      aria-label={`Цвет ${index + 1}`}
                      aria-pressed={color === index}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="product-info__price">
              <strong>{formatPrice(product.price)}</strong>
              {product.oldPrice ? <s>{formatPrice(product.oldPrice)}</s> : null}
              {discount ? <span className="product-info__save">Выгода {formatPrice(product.oldPrice! - product.price)}</span> : null}
            </div>

            <div className="product-info__buy">
              <QuantityControl value={qty} onChange={setQty} max={Math.max(maxQty, 1)} disabled={outOfStock} />
              <button
                type="button"
                className="btn btn--primary btn--lg product-info__add"
                onClick={() => cart.add(product, qty)}
                disabled={outOfStock}
              >
                <Icon name="cart" size={20} />
                {outOfStock ? 'Нет в наличии' : 'В корзину'}
              </button>
              <button
                type="button"
                className="btn btn--outline btn--lg"
                onClick={buyNow}
                disabled={outOfStock}
              >
                Купить сейчас
              </button>
            </div>

            <div className="product-info__promo">
              <Icon name="sparkles" size={18} />
              <span>
                Промокод <strong>KT10</strong> — скидка 10% на первый заказ
              </span>
            </div>

            <div className="product-info__delivery">
              <div>
                <Icon name="truck" size={22} />
                <div>
                  <strong>Доставка завтра</strong>
                  <span>Бесплатно при заказе от 5 000 ₽</span>
                </div>
              </div>
              <div>
                <Icon name="pin" size={22} />
                <div>
                  <strong>Самовывоз сегодня</strong>
                  <span>Из 15 шоурумов в пяти городах</span>
                </div>
              </div>
            </div>

            <div className="product-tabs">
              <div className="product-tabs__nav" role="tablist">
                {(Object.keys(tabLabels) as Tab[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={tab === key}
                    className={tab === key ? 'is-active' : ''}
                    onClick={() => setTab(key)}
                  >
                    {tabLabels[key]}
                  </button>
                ))}
              </div>
              <div className="product-tabs__body" role="tabpanel">
                {tab === 'description' && (
                  <div className="product-description">
                    <p>{product.description}</p>
                    <ul>
                      <li>
                        <Icon name="check" size={16} /> Официальная гарантия производителя
                      </li>
                      <li>
                        <Icon name="check" size={16} /> Проверка на заводские дефекты перед отправкой
                      </li>
                      <li>
                        <Icon name="check" size={16} /> Настройка и перенос данных в подарок
                      </li>
                    </ul>
                  </div>
                )}
                {tab === 'specs' && (
                  <dl className="spec-list">
                    {product.specs.map((spec) => (
                      <div key={spec.label}>
                        <dt>{spec.label}</dt>
                        <dd>{spec.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {tab === 'delivery' && (
                  <div className="delivery-info">
                    <p>
                      Курьером по Красноярску, Москве и Санкт-Петербургу — на следующий день. В Казань
                      и Новосибирск — от 2 до 5 дней. Бесплатно при заказе от 5 000 ₽.
                    </p>
                    <p>
                      Возврат в течение 30 дней, если товар не использовался и сохранил упаковку.
                      Деньги вернём на карту в течение 3 рабочих дней.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <section className="section related">
          <div className="section-head">
            <div>
              <span className="eyebrow">С этим часто берут</span>
              <h2>Похожие товары</h2>
            </div>
            <Link to={`/catalog?category=${product.category}`} className="link-arrow">
              Смотреть категорию <Icon name="arrow-right" size={17} />
            </Link>
          </div>
          <div className="product-grid product-grid--four">
            {related.map((item, index) => (
              <ProductCard key={item.id} product={item} index={index} />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
